import places from '../registry/places.json' with { type: 'json' };
import { countries, entities, sectors } from '../src/shared/registry.ts';
import type { Confidence, Entity, IncidentType, Severity } from '../src/shared/types.ts';
import { escapeRe } from './text.ts';

const word = (t: string, flags = 'u') => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(t)}(?![\\p{L}\\p{N}])`, flags);
const any = (list: string[], flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...list].sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, flags);

/* ---------- What kind of event is it? ---------- */

/** Stories about cyber crime that are not a current incident. */
const NOT_INCIDENT = /\b(sentenced|arrest(s|ed)?|charged with|pleads?|pleaded|extradit\w+|jailed|indict\w+|convicted|webinar|podcast|round-?up|week in review|in other news|acquires?|acquisition|raises \$|funding|appoints?|nominee|lawsuit|settle(s|ment)|fined|bug bounty|how to|best practices|interview with|defending against)\b|^(why|how|what|when|where|introducing|inside|\d+ (ways|things|tips|steps|lessons))\b/i;

const RULES: [IncidentType, RegExp][] = [
  ['ransomware', /\b(ransomware|extort(ion|ed|s)?|double extortion)\b/i],
  ['supply-chain', /\b(supply[- ]chain|third[- ]party (breach|vendor|provider)|malicious (npm|pypi|packages?|extensions?)|compromised (npm|package|update)s?)\b/i],
  ['exploited-flaw', /\b(zero[- ]days?|0-days?|actively exploited|exploited in|exploit(ed|ing|s|ation)|under attack|targeted in attacks)\b/i],
  ['scam', /\b(phishing|smishing|vishing|scams?|scammers?|fraudsters?|impersonat\w+|spoof\w*)\b/i],
  ['malware', /\b(malware|infostealers?|info-stealers?|stealer|botnets?|trojans?|backdoors?|spyware|wipers?|rootkit|worm|cryptominers?)\b/i],
  ['espionage', /\b(espionage|cyberspies|spying|state-(sponsored|backed)|nation-state|APT\d+)\b/i],
  ['data-breach', /\b(breach(es|ed)?|data (leak|theft|stolen|exposed)|leak(s|ed)|stolen|stole|hacked|expos(es|ed)|records)\b/i],
  ['outage', /\b(cyber[- ]?attacks?|cyber incident|security (incident|threat)|ddos|knocked offline|offline|outages?|disrupt\w*)\b/i],
  ['advisory', /\b(vulnerabilit(y|ies)|flaws?|patch(es|ed)?|side-channel|bugs?|security (update|issue)s?|CVE-\d{4}-\d+)\b/i],
];
/** "could leak", "may allow": a risk that has not happened yet. */
const HYPOTHETICAL = /\b(could|may|might|can) (?!affect|impact)(be |let |allow |leak |expose |enable )/i;
const DISRUPTION = /\b(disrupt\w*|offline|outages?|shut ?down|halts?|cancel\w*|knocked|suspend\w*|unavailable|delays?|ddos)\b/i;

export function classify(text: string): IncidentType | null {
  if (NOT_INCIDENT.test(text)) return null;
  const hit = RULES.find(([, re]) => re.test(text))?.[0] ?? null;
  return hit && hit !== 'advisory' && HYPOTHETICAL.test(text) ? 'advisory' : hit;
}

export function tagsFor(type: IncidentType, text: string, sectorIds: string[]): string[] {
  const t = new Set<string>();
  if (['ransomware', 'data-breach', 'scam', 'exploited-flaw', 'supply-chain'].includes(type)) t.add(type);
  if (type === 'espionage') t.add('state-backed');
  if (DISRUPTION.test(text)) t.add('outage');
  if (/\b(data breach|data (theft|leak)|stolen data|data was stolen)\b/i.test(text)) t.add('data-breach');
  if (/\b(AI|LLMs?|ChatGPT|chatbots?|deepfakes?|Codex|Claude)\b/.test(text)) t.add('ai');
  if (/\b(spyware|surveillance|tracking|location data|privacy)\b/i.test(text)) t.add('privacy');
  if (/(state-(sponsored|backed)|nation-state|\bAPT\d*|(Russia|China|Iran|North Korea|Chinese|Russian|Iranian|North Korean)n?[- ](linked|backed|nexus|aligned|state|hackers|spies|government))/i.test(text)) t.add('state-backed');
  if (type !== 'advisory' && type !== 'exploited-flaw' && sectorIds.some((s) => ['energy', 'water', 'health', 'telecoms', 'transport'].includes(s))) t.add('critical-infrastructure');
  if (/\b(zero[- ]day|actively exploited|exploited)\b/i.test(text)) t.add('exploited-flaw');
  return [...t];
}

/* ---------- Who and where? ---------- */

interface Term { e: Entity; re: RegExp; gate: RegExp | null }
const TERMS: Term[] = entities.flatMap((e) => {
  const gate = e.needs?.length ? any(e.needs) : null;
  return [e.name, ...(e.aliases ?? [])].map((t) => ({ e, re: word(t, 'gu'), gate: gate && !/[ .&]/.test(t) ? gate : null }));
});
/** "Microsoft warns of phishing" is about someone else, so the speaker is not tagged as affected. */
const SPEAKER = /^(?: and \p{Lu}\p{L}+)?(?:['\u2019]s)?(?::| (?:warns?|says?|links?|attributes?|disrupts?|seizes?|sues?|uncovers?|exposes?|tracks?|finds?|discovers?|spots?|blocks?|researchers?|threat intelligence|takes down)\b)/iu;
const SPEAKER_TYPES = new Set<IncidentType>(['scam', 'malware', 'espionage', 'supply-chain', 'ransomware']);
/** "LastPass warns of phishing" is about LastPass customers. These companies mostly warn about other people’s. */
const WATCHERS = new Set(['account:microsoft', 'account:google', 'account:cisco', 'account:cloudflare', 'account:crowdstrike', 'account:palo-alto-networks', 'account:fortinet', 'account:okta', 'account:amazon', 'account:amazon-web-services', 'account:github', 'account:openai', 'account:anthropic', 'account:facebook', 'account:mcafee', 'account:nortonlifelock', 'market:ibm', 'bank:visa', 'bank:mastercard']);
const OWN = /\b(its|our|own|internal|customer)\b/i;

export function findEntities(text: string, type: IncidentType | null): string[] {
  const out = new Set<string>();
  for (const { e, re, gate } of TERMS) {
    if (out.has(e.id) || (gate && !gate.test(text))) continue;
    for (const m of text.matchAll(re)) {
      const after = text.slice(m.index + m[0].length);
      if (type && SPEAKER_TYPES.has(type) && WATCHERS.has(e.id) && SPEAKER.test(after) && !OWN.test(after)) continue;
      out.add(e.id);
      break;
    }
  }
  // Two separate companies share the name Fidelity.
  if (out.has('bank:fidelity-international') && !/Fidelity Investments/.test(text)) out.delete('bank:fidelity-investments');
  return [...out];
}

/** Country names, plus states and large cities whose names mean only one place in a headline. */
const COUNTRY_TERMS = [...countries.map((c) => [c.id, c.terms] as const), ...Object.entries(places)].flatMap(([id, terms]) => terms.map((t) => ({ id, t }))).sort((a, b) => b.t.length - a.t.length);
const COUNTRY_RE = new RegExp(`(?<![\\p{L}\\p{N}.])(${COUNTRY_TERMS.map((x) => escapeRe(x.t)).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
const COUNTRY_BY = new Map(COUNTRY_TERMS.map((x) => [x.t, x.id]));
/** Attackers' origin, not the place that was hit. */
const ORIGIN = /^(?:[- ](?:linked|backed|nexus|aligned|speaking|language|sponsored|affiliated|made)\b| (?:state|government)?[- ]?(?:hackers?|hacking|spies|cyberspies|threat|APT|nationals?|man|woman|espionage|gangs?|groups?|cybercriminals?|ransomware|intelligence|actors?|crime)\b)/i;

export function findCountries(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(COUNTRY_RE)) {
    if (ORIGIN.test(text.slice(m.index + m[0].length))) continue;
    const id = COUNTRY_BY.get(m[1]!);
    if (id) out.add(id);
  }
  return [...out];
}

const SECTOR_RE = sectors.map((s) => ({ id: s.id, re: new RegExp(s.terms.map((t) => (/^[A-Z]{2,}$/.test(t) ? word(t).source : any([t]).source)).join('|'), 'iu') }));
export const findSectors = (text: string): string[] => SECTOR_RE.filter((s) => s.re.test(text)).map((s) => s.id);

/* ---------- How bad is it, and how sure are we? ---------- */

export const confidenceFor = (text: string, official: boolean): Confidence =>
  official ? 'official' : /\b(claims?|claimed|alleged(ly)?|purported(ly)?)\b/i.test(text) ? 'claimed' : 'reported';

export function peopleAffected(text: string): number {
  let max = 0;
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(billion|million|[mbk]\b)?\+?\s*((?:\p{L}+[- ]){0,3}?)(people|accounts?|customers|patients|users|records|employees|individuals|members)?/giu)) {
    if (!m[2] && !m[4]) continue;
    const unit = { billion: 1e9, b: 1e9, million: 1e6, m: 1e6, k: 1e3 }[m[2]?.toLowerCase() ?? ''] ?? 1;
    max = Math.max(max, Number(m[1]!.replace(/,/g, '')) * unit);
  }
  return max;
}

const BASE: Record<IncidentType, [number, string]> = {
  'supply-chain': [45, 'Attacks through a supplier can reach many organisations'],
  ransomware: [40, 'Ransomware can stop services and leak data'],
  'exploited-flaw': [35, 'Attackers are already using this flaw'],
  outage: [35, 'An attack on a live service'],
  espionage: [30, 'Linked to spying'],
  'data-breach': [30, 'Personal or company data may be exposed'],
  malware: [30, 'Malicious software is being spread'],
  scam: [25, 'A scam aimed at people or staff'],
  advisory: [15, 'A warning or fix, with no attack reported'],
};
const VITAL = ['energy', 'water', 'health', 'telecoms', 'transport', 'finance', 'government'];

export interface ScoreInput { type: IncidentType; confidence: Confidence; sectors: string[]; entities: string[]; people: number; disruption: boolean; ransomwareUse?: boolean; zeroDay: boolean }

export function score(x: ScoreInput): { severity: Severity; why: string[] } {
  let [n, first] = BASE[x.type];
  const why = [first];
  const add = (points: number, reason: string) => { n += points; why.push(reason); };
  if (x.confidence === 'official') add(10, 'Confirmed by an official source');
  if (x.people >= 1e7) add(35, 'More than 10 million people or records');
  else if (x.people >= 1e6) add(25, 'A million or more people or records');
  else if (x.people >= 1e5) add(10, 'More than 100,000 people or records');
  if (x.ransomwareUse) add(20, 'Known to be used in ransomware attacks');
  if (x.zeroDay) add(10, 'Attacks began before a fix was available');
  if (x.disruption) add(10, 'Services are disrupted');
  if (x.type !== 'advisory' && x.type !== 'exploited-flaw' && x.sectors.some((s) => VITAL.includes(s))) add(15, 'Affects an essential service');
  if (x.type === 'exploited-flaw' && x.entities.length) add(10, 'The product is widely used');
  if (x.type === 'scam' && x.entities.length) add(10, 'Aimed at customers of a named company');
  let severity: Severity = n >= 75 ? 'critical' : n >= 50 ? 'high' : n >= 30 ? 'medium' : 'low';
  if (x.confidence === 'claimed' && (severity === 'high' || severity === 'critical')) {
    severity = 'medium';
    why.push('Held at medium because only the attacker or an unconfirmed report says so');
  }
  return { severity, why };
}

export const isDisruption = (t: string) => DISRUPTION.test(t);
export const isZeroDay = (t: string) => /\b(zero|0)[- ]days?\b/i.test(t);

/** `exposed` is the exact list of leaked details, when a source gives one. Advice then covers only what leaked. */
export function actionsFor(type: IncidentType, entityIds: string[], sectorIds: string[], exposed?: string[]): string[] {
  const bank = entityIds.some((e) => e.startsWith('bank:')) || sectorIds.includes('finance');
  if (exposed) {
    const has = (re: RegExp) => exposed.some((x) => re.test(x));
    return ['check-email', ...(has(/password/i) ? ['change-password', 'two-step'] : []), ...(has(/bank|card|payment/i) ? ['check-bank'] : []),
      ...(has(/government|passport|licen[cs]e|social security|tax/i) ? ['freeze-credit'] : []), 'watch-scams'];
  }
  // A council or tax office leak is about records it holds, not a login you can change.
  const records = !entityIds.length && sectorIds.some((s) => ['health', 'government'].includes(s));
  switch (type) {
    case 'data-breach': return [...(bank ? ['check-bank'] : []), ...(records ? [] : ['change-password', 'two-step']), 'watch-scams', ...(sectorIds.some((s) => ['health', 'government', 'finance'].includes(s)) ? ['freeze-credit'] : [])];
    case 'ransomware': return ['expect-disruption', ...(bank ? ['check-bank'] : []), 'watch-scams'];
    case 'outage': return ['expect-disruption', ...(bank ? ['check-bank'] : []), 'watch-scams'];
    case 'exploited-flaw': return ['update-now', 'avoid-download'];
    case 'supply-chain': return ['tell-it', 'update-now', 'watch-scams'];
    case 'scam': return ['watch-scams', ...(bank ? ['check-bank'] : []), 'two-step'];
    case 'malware': return ['avoid-download', 'update-now'];
    case 'espionage': return ['read-official', 'update-now'];
    case 'advisory': return ['update-now'];
  }
}
