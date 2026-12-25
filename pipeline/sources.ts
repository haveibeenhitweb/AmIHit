import { XMLParser } from 'fast-xml-parser';
import { httpsUrl } from '../src/shared/schema.ts';
import { clean, isoSeconds } from './text.ts';

export interface RawItem {
  source: string; official: boolean; url: string; title: string; at: string;
  /** Extra text used only for matching. Never published. */
  context?: string;
  /** Fields a structured source gives us directly. */
  subject?: string; vendor?: string; product?: string; cve?: string; people?: number; ransomwareUse?: boolean; exposed?: string[]; verified?: boolean; domain?: string; breached?: string;
  kind: 'press' | 'official' | 'kev' | 'hibp' | 'sec';
}
export interface Source { id: string; name: string; url: string; hosts: string[]; headers?: () => Record<string, string> | null; parse: (body: string, since: number) => RawItem[] }

const UA = 'AmIHit/0.1 (open-source cyber news reader)';
const MAX_BYTES = 12 * 1024 * 1024;

/** Follows at most three redirects, only over https and only to hosts listed for that source. */
export async function fetchText(url: string, hosts: string[], headers: Record<string, string> = {}, doFetch: typeof fetch = fetch): Promise<string> {
  let next = url;
  for (let hop = 0; hop <= 3; hop++) {
    const u = new URL(httpsUrl(next));
    if (!hosts.includes(u.hostname)) throw new Error(`Unexpected host ${u.hostname}`);
    const res = await doFetch(u, { redirect: 'manual', signal: AbortSignal.timeout(25_000), headers: { 'user-agent': UA, accept: '*/*', ...headers } });
    if (res.status >= 300 && res.status < 400) {
      const to = res.headers.get('location');
      if (!to) throw new Error('Redirect without a location');
      next = new URL(to, u).href;
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error('Response is too large');
      parts.push(chunk);
    }
    return Buffer.concat(parts).toString('utf8');
  }
  throw new Error('Too many redirects');
}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', processEntities: false, htmlEntities: false, parseTagValue: false, trimValues: true });
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v : v ? [v] : []) as Record<string, unknown>[];
const val = (v: unknown): string => (typeof v === 'string' ? v : v && typeof v === 'object' && '#text' in v ? String((v as Record<string, unknown>)['#text']) : '');

export function parseXml(body: string): Record<string, any> {
  if (/<!(DOCTYPE|ENTITY)/i.test(body)) throw new Error('XML with a DOCTYPE is refused');
  return xml.parse(body) as Record<string, any>;
}

const safeLink = (raw: string): string | null => {
  try { return httpsUrl(clean(raw, 600).replace(/^http:/, 'https:')); } catch { return null; }
};
const when = (raw: unknown): number => Date.parse(typeof raw === 'string' ? raw : '');

export function rss(name: string, official: boolean) {
  return (body: string, since: number): RawItem[] => {
    const doc = parseXml(body);
    const items = list(doc.rss?.channel?.item);
    if (!doc.rss?.channel) throw new Error('Not an RSS feed');
    return items.slice(0, 200).flatMap((it): RawItem[] => {
      const url = safeLink(val(it.link));
      const at = when(val(it.pubDate));
      const title = clean(val(it.title), 200);
      if (!url || !title || !(at > since) || at > Date.now() + 3_600_000) return [];
      return [{ source: name, official, url, title, at: isoSeconds(at), context: clean(val(it.description), 700), kind: official ? 'official' : 'press' }];
    });
  };
}

const parseKev = (body: string, since: number): RawItem[] => {
  const rows = list((JSON.parse(body) as { vulnerabilities?: unknown }).vulnerabilities);
  if (!rows.length) throw new Error('Empty catalogue');
  return rows.flatMap((r): RawItem[] => {
    const at = when(`${String(r.dateAdded)}T12:00:00Z`);
    const cve = String(r.cveID);
    if (!(at > since) || !/^CVE-\d{4}-\d{4,}$/.test(cve)) return [];
    return [{
      source: 'CISA', official: true, kind: 'kev', cve, at: isoSeconds(Math.min(at, Date.now())),
      url: `https://nvd.nist.gov/vuln/detail/${cve}`, title: clean(r.vulnerabilityName, 200),
      vendor: clean(r.vendorProject, 80), product: clean(r.product, 80), ransomwareUse: r.knownRansomwareCampaignUse === 'Known',
    }];
  });
};

const parseHibp = (body: string, since: number): RawItem[] => list(JSON.parse(body)).flatMap((b): RawItem[] => {
  const at = when(b.AddedDate);
  const slug = String(b.Name);
  if (!(at > since) || b.IsFabricated === true || b.IsSpamList === true || !/^[\w.-]{1,80}$/.test(slug)) return [];
  const name = clean(b.Title, 80).replace(/ \(20\d\d\)$/, '');
  return [{
    source: 'Have I Been Pwned', official: false, kind: 'hibp', at: isoSeconds(at), url: `https://haveibeenpwned.com/Breach/${slug}`,
    title: `${name} data breach`, subject: name, people: Number(b.PwnCount) || 0, verified: b.IsVerified === true,
    exposed: list(b.DataClasses).map((x) => clean(x as unknown, 40)).slice(0, 40),
    context: clean(b.Description, 2000).replace(/ ([.,;:)])/g, '$1'), domain: /^[\w.-]{3,120}$/.test(String(b.Domain)) ? String(b.Domain).toLowerCase() : '', breached: /^\d{4}/.test(String(b.BreachDate)) ? String(b.BreachDate) : '',
  }];
});

const parseSec = (body: string, since: number): RawItem[] => {
  const doc = parseXml(body);
  if (!doc.feed) throw new Error('Not an Atom feed');
  return list(doc.feed.entry).flatMap((e): RawItem[] => {
    const text = clean(val(e.summary), 900);
    const at = when(val(e.updated));
    const link = safeLink(String(list(e.link)[0]?.['@href'] ?? ''));
    if (!/Item 1\.05/i.test(text) || !link || !(at > since)) return [];
    const company = clean(val(e.title), 160).replace(/^8-K(\/A)?\s*-\s*/, '').replace(/\s*\(\d+\).*$/, '');
    return [{ source: 'SEC', official: true, kind: 'sec', url: link, title: `${company} reports a material cyber incident`, subject: company, at: isoSeconds(at) }];
  });
};

export const SOURCES: Source[] = [
  { id: 'cisa-kev', name: 'CISA exploited flaws', url: 'https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json', hosts: ['raw.githubusercontent.com'], parse: parseKev },
  { id: 'cisa', name: 'CISA advisories', url: 'https://www.cisa.gov/cybersecurity-advisories/all.xml', hosts: ['www.cisa.gov'], parse: rss('CISA', true) },
  { id: 'ncsc-uk', name: 'UK NCSC', url: 'https://www.ncsc.gov.uk/api/1/services/v1/all-rss-feed.xml', hosts: ['www.ncsc.gov.uk'], parse: rss('UK NCSC', true) },
  { id: 'hibp', name: 'Have I Been Pwned', url: 'https://haveibeenpwned.com/api/v3/breaches', hosts: ['haveibeenpwned.com'], parse: parseHibp },
  {
    id: 'sec', name: 'SEC company filings', url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&owner=include&count=100&output=atom', hosts: ['www.sec.gov'], parse: parseSec,
    // The SEC asks automated clients to name a contact. Without a project mailbox this source stays off.
    headers: () => (process.env.SEC_CONTACT ? { 'user-agent': `AmIHit ${process.env.SEC_CONTACT}` } : null),
  },
  { id: 'bleepingcomputer', name: 'BleepingComputer', url: 'https://www.bleepingcomputer.com/feed/', hosts: ['www.bleepingcomputer.com'], parse: rss('BleepingComputer', false) },
  { id: 'therecord', name: 'The Record', url: 'https://therecord.media/feed', hosts: ['therecord.media'], parse: rss('The Record', false) },
  { id: 'securityweek', name: 'SecurityWeek', url: 'https://www.securityweek.com/feed/', hosts: ['www.securityweek.com'], parse: rss('SecurityWeek', false) },
  { id: 'krebs', name: 'Krebs on Security', url: 'https://krebsonsecurity.com/feed/', hosts: ['krebsonsecurity.com'], parse: rss('Krebs on Security', false) },
];
