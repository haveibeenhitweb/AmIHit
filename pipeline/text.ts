import { createHash } from 'node:crypto';

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d', hellip: '\u2026', eacute: '\u00e9' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e: string) => {
  if (e[0] === '#') {
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '';
  }
  return NAMED[e.toLowerCase()] ?? m;
});

/** Turns hostile markup into plain text with no angle brackets, control characters or direction overrides. */
export function clean(input: unknown, max = 200): string {
  let s = typeof input === 'string' || typeof input === 'number' ? String(input).slice(0, 20_000) : '';
  for (let i = 0; i < 3; i++) s = decode(s).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^>]*>/g, ' ');
  s = s.replace(/[<>]/g, ' ').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max * 0.6)).trimEnd()}\u2026`;
}

export const hash = (s: string, n = 12): string => createHash('sha256').update(s).digest('hex').slice(0, n);
export const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const isoSeconds = (d: Date | number): string => new Date(d).toISOString().replace(/\.\d+Z$/, 'Z');
