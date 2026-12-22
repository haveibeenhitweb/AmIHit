import {
  CONFIDENCES, FEED_PURPOSE, HEAD_PURPOSE, INCIDENT_TYPES, SCHEMA_VERSION, SEVERITIES,
  type Feed, type Head, type Incident,
} from './types.ts';

/** Small hand-written validator. Anything unexpected throws, so a malformed feed is never signed or shown. */
type Rec = Record<string, unknown>;
const fail = (path: string, want: string): never => { throw new Error(`Invalid ${path}: expected ${want}`); };

const rec = (v: unknown, p: string): Rec => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : fail(p, 'object'));
const str = (v: unknown, p: string, max = 400, min = 1): string =>
  (typeof v === 'string' && v.length >= min && v.length <= max ? v : fail(p, `text of ${min}-${max} characters`));
const plain = (v: unknown, p: string, max?: number): string =>
  (/[<>\u0000-\u0008\u000b-\u001f\u202a-\u202e\u2066-\u2069]/.test(str(v, p, max)) ? fail(p, 'plain text') : (v as string));
const iso = (v: unknown, p: string): string =>
  (/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(str(v, p, 30)) && !Number.isNaN(Date.parse(v as string)) ? (v as string) : fail(p, 'UTC time'));
const arr = <T>(v: unknown, p: string, max: number, f: (x: unknown, p: string) => T): T[] =>
  (Array.isArray(v) && v.length <= max ? v.map((x, i) => f(x, `${p}[${i}]`)) : fail(p, `list of at most ${max}`));
const oneOf = <T extends string>(v: unknown, p: string, set: readonly T[]): T => (set.includes(v as T) ? (v as T) : fail(p, set.join('|')));
const bool = (v: unknown, p: string): boolean => (typeof v === 'boolean' ? v : fail(p, 'true or false'));
const int = (v: unknown, p: string): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : fail(p, 'whole number'));
const id = (v: unknown, p: string): string => (/^[\w:.-]{1,90}$/.test(str(v, p, 90)) ? (v as string) : fail(p, 'id'));

export const httpsUrl = (v: unknown, p = 'url'): string => {
  const s = str(v, p, 600);
  let u: URL;
  try { u = new URL(s); } catch { return fail(p, 'https link'); }
  return u.protocol === 'https:' && !u.username && !u.password ? s : fail(p, 'https link');
};

export function parseIncident(v: unknown, p = 'incident'): Incident {
  const o = rec(v, p);
  const out: Incident = {
    id: id(o.id, `${p}.id`),
    title: plain(o.title, `${p}.title`, 220),
    summary: plain(o.summary, `${p}.summary`, 600),
    type: oneOf(o.type, `${p}.type`, INCIDENT_TYPES),
    severity: oneOf(o.severity, `${p}.severity`, SEVERITIES),
    why: arr(o.why, `${p}.why`, 10, (x, q) => plain(x, q, 200)),
    confidence: oneOf(o.confidence, `${p}.confidence`, CONFIDENCES),
    firstSeen: iso(o.firstSeen, `${p}.firstSeen`),
    updated: iso(o.updated, `${p}.updated`),
    countries: arr(o.countries, `${p}.countries`, 60, id),
    sectors: arr(o.sectors, `${p}.sectors`, 12, id),
    tags: arr(o.tags, `${p}.tags`, 12, id),
    entities: arr(o.entities, `${p}.entities`, 30, id),
    sources: arr(o.sources, `${p}.sources`, 20, (x, q) => {
      const s = rec(x, q);
      return {
        name: plain(s.name, `${q}.name`, 80), url: httpsUrl(s.url, `${q}.url`), title: plain(s.title, `${q}.title`, 220),
        at: iso(s.at, `${q}.at`), official: bool(s.official, `${q}.official`),
      };
    }),
    actions: arr(o.actions, `${p}.actions`, 8, id),
  };
  if (out.sources.length === 0) fail(`${p}.sources`, 'at least one source');
  if (o.status !== undefined) out.status = oneOf(o.status, `${p}.status`, ['corrected', 'withdrawn'] as const);
  if (o.note !== undefined) out.note = plain(o.note, `${p}.note`, 400);
  if (o.ripple !== undefined) {
    const r = rec(o.ripple, `${p}.ripple`);
    out.ripple = {
      supplier: id(r.supplier, `${p}.ripple.supplier`),
      affected: arr(r.affected, `${p}.ripple.affected`, 30, (x, q) => {
        const a = rec(x, q);
        return { entity: id(a.entity, `${q}.entity`), url: httpsUrl(a.url, `${q}.url`) };
      }),
    };
  }
  return out;
}

function envelope(o: Rec, purpose: string) {
  if (o.purpose !== purpose) fail('purpose', purpose);
  if (o.v !== SCHEMA_VERSION) fail('version', String(SCHEMA_VERSION));
  return { v: SCHEMA_VERSION, seq: int(o.seq, 'seq'), created: iso(o.created, 'created'), expires: iso(o.expires, 'expires') };
}

export function parseFeed(v: unknown): Feed {
  const o = rec(v, 'feed');
  return {
    purpose: FEED_PURPOSE, ...envelope(o, FEED_PURPOSE),
    sources: arr(o.sources, 'sources', 40, (x, q) => {
      const s = rec(x, q);
      return {
        id: id(s.id, `${q}.id`), name: plain(s.name, `${q}.name`, 80), ok: bool(s.ok, `${q}.ok`), checked: iso(s.checked, `${q}.checked`),
        lastOk: s.lastOk === null ? null : iso(s.lastOk, `${q}.lastOk`), items: int(s.items, `${q}.items`),
        ...(s.error === undefined ? {} : { error: plain(s.error, `${q}.error`, 160) }),
      };
    }),
    incidents: arr(o.incidents, 'incidents', 2000, parseIncident),
  };
}

export function parseHead(v: unknown): Head {
  const o = rec(v, 'head');
  const h = str(o.feedSha256, 'feedSha256', 64, 64);
  if (!/^[0-9a-f]{64}$/.test(h)) fail('feedSha256', 'SHA-256');
  return { purpose: HEAD_PURPOSE, ...envelope(o, HEAD_PURPOSE), feedSha256: h };
}
