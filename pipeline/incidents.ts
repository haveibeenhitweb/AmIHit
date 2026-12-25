import { countries as allCountries, entity, entityName, sectors as allSectors } from '../src/shared/registry.ts';
import type { Entity, Incident, IncidentType } from '../src/shared/types.ts';
import { CONFIDENCES, SEVERITIES } from '../src/shared/types.ts';
import type { RawItem } from './sources.ts';
import { clean, hash } from './text.ts';
import { actionsFor, classify, confidenceFor, findCountries, findEntities, findSectors, isDisruption, isZeroDay, peopleAffected, score, tagsFor } from './understand.ts';

const countryIds = new Set(allCountries.map((c) => c.id));
const uniq = <T>(a: T[]): T[] => [...new Set(a)];
const listNames = (ids: string[]): string => {
  const n = ids.slice(0, 3).map(entityName);
  return n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`;
};
const PHRASE: Record<IncidentType, string> = {
  ransomware: 'a ransomware attack', 'data-breach': 'a data breach', 'exploited-flaw': 'attacks using a software flaw', 'supply-chain': 'an attack that spread through a supplier',
  outage: 'a cyber attack', scam: 'a scam', malware: 'malicious software being spread', espionage: 'suspected spying', advisory: 'a security warning or fix',
};
/** 84,944 reads as 85,000 and 4,571,203 as 4.6 million. */
const compact = (n: number) => new Intl.NumberFormat('en', { maximumSignificantDigits: 2, ...(n >= 1e6 ? { notation: 'compact', compactDisplay: 'long' } : {}) }).format(n);

/** What people call the product: "Core" from Drupal is Drupal Core, and "Multiple Products" from Apple is Apple products. */
export function productName(vendor = '', product = ''): string {
  const tidy = (s: string) => s.replace(/\s*\([^)]*\)/g, '').replace(/^Multiple Products$/i, 'products').replace(/^Multiple /i, '').trim();
  const v = tidy(vendor);
  const p = tidy(product);
  const same = v && (p.toLowerCase().includes(v.split(' ')[0]!.toLowerCase()) || v.toLowerCase().startsWith(p.toLowerCase()));
  if (p === 'Chromium') return 'Chrome and other Chromium browsers';
  return clean(!v || same ? p || v : `${v} ${p}`, 110);
}
const flawTitle = (product: string, n: number) => `Update ${product}: attackers are using ${n === 1 ? 'a flaw' : `${n} flaws`}`;
const flawSummary = (product: string, n: number, cve = '') => `Attackers are using ${n === 1 ? 'a flaw' : `${n} flaws`} in ${product}. The US cyber agency CISA has added ${n === 1 ? cve : 'them'} to its list of flaws under active attack.`;
const FLAW_TITLE = /^Update (.+): attackers are using (?:a flaw|\d+ flaws)$/;
const RANSOM = ' It has been used in ransomware attacks.';

/** Whole sentences from the start of a text, up to a length. */
function opening(text: string, max: number): string {
  let out = '';
  for (const s of text.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) { if ((out + s).length > max) break; out += `${out ? ' ' : ''}${s}`; }
  return out;
}

/** Our own wording. Article text is never copied. Have I Been Pwned's descriptions are CC BY 4.0, so those may be quoted with credit. */
function summarise(r: RawItem, type: IncidentType, ents: string[]): string {
  if (r.kind === 'kev') return `${flawSummary(productName(r.vendor, r.product), 1, r.cve)}${r.ransomwareUse ? RANSOM : ''}`;
  if (r.kind === 'hibp') {
    const about = opening(r.context ?? '', 330);
    const n = r.exposed?.length ?? 0;
    return `${about ? `${about} Described by Have I Been Pwned.` : `Have I Been Pwned has added ${compact(r.people ?? 0)} accounts from ${r.subject}.`}${n ? ` Exposed details include ${r.exposed!.slice(0, 6).join(', ').toLowerCase()}${n > 6 ? ' and more' : ''}.` : ''}`;
  }
  if (r.kind === 'sec') return `${r.subject} has told US regulators about a cyber incident it considers important to investors.`;
  return `${r.source} ${r.official ? 'has published a notice about' : 'reports'} ${PHRASE[type]}${ents.length ? ` involving ${listNames(ents)}` : ''}. Open the source for the full details.`;
}

/** Endings that mean a country, not a fashionable web address such as .io or .tv. */
const DOMAIN_COUNTRY: Record<string, string> = { uk: 'GB', gov: 'US', edu: 'US', mil: 'US' };
const FASHION = new Set(['io', 'ai', 'co', 'me', 'tv', 'gg', 'cc', 'to', 'st', 'fm', 'ly', 'sh', 'ws', 'la', 'gl', 'is', 'im', 'vc', 'sc', 'nu', 'pw', 'su', 'so', 'ag', 'bz', 'tk', 'ml', 'ga', 'cf', 'gq', 'mn', 'gd', 'ms', 'vg', 'as', 'cx', 'pm', 'id']);
const domainCountry = (d = ''): string[] => { const end = d.split('.').at(-1)!; return FASHION.has(end) ? [] : [DOMAIN_COUNTRY[end] ?? end.toUpperCase()]; };
/** Attacks where being in the same country matters. A flaw or a scam reaches everyone. */
const LOCAL = new Set<IncidentType>(['data-breach', 'ransomware', 'outage']);

/** The headline decides. Failing that, the opening sentence, the web address, then where the company is based. */
function whereIs(r: RawItem, type: IncidentType, ents: Entity[]): string[] {
  if (r.kind === 'kev') return [];
  const said = findCountries(r.title);
  if (r.kind === 'sec') said.push('US');
  if (said.length || !LOCAL.has(type)) return said;
  const first = opening(r.context ?? '', 500).split(/(?<=[.!?])\s+(?=\p{Lu})/u)[0] ?? '';
  const more = [...findCountries(first), ...domainCountry(r.domain)].filter((c) => countryIds.has(c));
  return more.length ? more : ents.flatMap((e) => e.country ?? []);
}

export function toIncident(r: RawItem): Incident | null {
  const type: IncidentType | null = r.kind === 'kev' ? 'exploited-flaw' : r.kind === 'hibp' ? 'data-breach' : r.kind === 'sec' ? 'outage' : classify(r.title);
  if (!type) return null;
  if (r.kind === 'official' && /known exploited vulnerabilit(y|ies) (to|catalog)|adds .* known exploited/i.test(r.title)) return null; // Covered by the catalogue itself.
  if (/ncsc\.gov\.uk\/(blogs?|guidance|reports?|collection)\//.test(r.url)) return null; // Advice and essays, not alerts.
  // The headline decides who is affected. Descriptions mention too many bystanders to be trusted for that.
  const who = r.kind === 'kev' ? `${r.vendor} ${r.product} ${r.title}` : r.title;
  const entities = findEntities(who, type);
  const text = `${r.title} ${r.kind === 'press' ? '' : (r.context ?? '')}`;
  const known = entities.flatMap((e) => entity(e) ?? []);
  const countries = uniq(whereIs(r, type, known)).filter((c) => countryIds.has(c));
  const kindSector = entities.some((e) => e.startsWith('bank:')) ? ['finance'] : [];
  const sectors = r.kind === 'kev' ? ['technology'] : uniq([...findSectors(r.title), ...kindSector]);
  const confidence = r.kind === 'hibp' ? (r.verified ? 'reported' : 'claimed') : confidenceFor(r.title, r.official);
  const { severity, why } = score({
    type, confidence, sectors, entities, people: r.people ?? peopleAffected(r.title),
    disruption: isDisruption(r.title), zeroDay: isZeroDay(r.title), ransomwareUse: r.ransomwareUse,
  });
  const old = r.breached && Date.parse(r.at) - Date.parse(r.breached) > 400 * 864e5 ? ` from ${r.breached.slice(0, 4)}` : '';
  const title = r.kind === 'kev' ? flawTitle(productName(r.vendor, r.product), 1)
    : r.kind === 'hibp' && r.people ? `${r.subject} data breach${old} exposed ${compact(r.people)} accounts` : r.title;
  if (old) why.push(`The breach happened in ${r.breached!.slice(0, 4)}, but the data has only now been catalogued`);
  return {
    id: hash(r.url), title, summary: clean(summarise(r, type, entities), 600), type, severity, why, confidence,
    firstSeen: r.at, updated: r.at, countries, sectors, tags: tagsFor(type, text, sectors), entities,
    sources: [{ name: r.source, url: r.url, title: r.kind === 'kev' ? clean(`${r.cve}: ${r.title}`, 200) : r.title, at: r.at, official: r.official }],
    actions: actionsFor(type, entities, sectors, r.kind === 'hibp' && r.exposed?.length ? r.exposed : undefined),
  };
}

/* ---------- Joining reports of the same event ---------- */

const STOP = new Set('the a an of in on at to for and or by with from after as is was were be its it their they has have had that this over more than up into about new now says warns data breach breaches breached attack attacks attacked cyberattack cyberattacks cyber incident hacked hackers hacker hack security million billion thousand people accounts account customers users records impacts impact impacted affects affected may exposed exposes information info stolen hits hit report reports reported discloses confirms flaw vulnerability critical exploited update attackers using a flaws'.split(' '));
const GENERIC = new Set([...allCountries.flatMap((c) => c.terms), ...allSectors.flatMap((s) => s.terms)].map((t) => t.toLowerCase()));
const CATALOGUE = / data breach(?: from \d{4})?(?: exposed [\d.,]+(?: [mb]illion)? accounts)?$/;
const tokens = (s: string) => new Set((s.replace(CATALOGUE, '').toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.]*[\p{L}\p{N}]|\p{N}/gu) ?? []).filter((t) => !STOP.has(t)));
const cves = (i: Incident) => new Set([i.title, i.summary, ...i.sources.map((s) => s.title)].join(' ').match(/CVE-\d{4}-\d{4,}/g) ?? []);
const EVENT = new Set<IncidentType>(['data-breach', 'outage', 'ransomware', 'supply-chain']);

export function sameEvent(a: Incident, b: Incident): boolean {
  const days = Math.abs(Date.parse(a.firstSeen) - Date.parse(b.firstSeen)) / 864e5;
  // Several flaws in one product, listed within three weeks, are one job for the reader: update it.
  const pa = FLAW_TITLE.exec(a.title)?.[1];
  if (pa && pa === FLAW_TITLE.exec(b.title)?.[1]) return Math.min(days, Math.abs(Date.parse(a.updated) - Date.parse(b.firstSeen)) / 864e5) <= 21;
  // The breach catalogue lists each breach once, so two entries are two breaches.
  const listed = (i: Incident) => i.sources.some((s) => s.url.startsWith('https://haveibeenpwned.com/'));
  if (listed(a) && listed(b)) return false;
  const ca = cves(a);
  const cb = cves(b);
  if (ca.size && cb.size) return [...ca].some((c) => cb.has(c));
  if (days > 10) return false;
  const bothEvents = EVENT.has(a.type) && EVENT.has(b.type);
  if (!bothEvents && a.type !== b.type) return false;
  if (bothEvents && a.entities.some((e) => b.entities.includes(e))) return true;
  const ta = tokens(a.title);
  const tb = tokens(b.title);
  const shared = [...ta].filter((t) => tb.has(t));
  const named = shared.filter((t) => !GENERIC.has(t));
  const overlap = shared.length / Math.max(1, Math.min(ta.size, tb.size));
  if (overlap >= 0.6 && (named.length >= 2 || shared.length >= 3)) return true;
  // "Polish energy giants hit by…" and "Polish energy giants report…" open with the same subject.
  if (bothEvents && days <= 4 && [...ta].slice(0, 3).join() === [...tb].slice(0, 3).join() && Math.min(ta.size, tb.size) >= 3) return true;
  // A breach catalogue entry names only the company.
  return bothEvents && overlap === 1 && named.length === 1 && Math.min(ta.size, tb.size) === 1 && named[0]!.length >= 5;
}

const rank = <T extends string>(set: readonly T[], a: T, b: T): T => (set.indexOf(a) >= set.indexOf(b) ? a : b);

export function merge(a: Incident, b: Incident): Incident {
  const [first, second] = a.firstSeen <= b.firstSeen ? [a, b] : [b, a];
  const known = new Set(a.sources.map((s) => s.url));
  const sources = [...a.sources, ...b.sources.filter((s) => !known.has(s.url))].sort((x, y) => x.at.localeCompare(y.at)).slice(0, 20);
  const names = uniq(sources.map((s) => s.name));
  const confidence = rank(CONFIDENCES, a.confidence, b.confidence);
  const lead = CONFIDENCES.indexOf(second.confidence) > CONFIDENCES.indexOf(first.confidence) ? second : first;
  const type = lead.type === 'outage' && second.type !== 'advisory' && first.type !== 'outage' ? first.type : lead.type;
  const why = uniq([...a.why, ...b.why].filter((w) => !w.startsWith('Reported by ') && !(confidence !== 'claimed' && w.startsWith('Held at')))).slice(0, 8);
  if (names.length > 1) why.push(`Reported by ${names.length} sources`);
  // "Nestlé data breach" from a catalogue says less than a news headline does.
  const product = FLAW_TITLE.exec(lead.title)?.[1];
  const flaws = cves({ ...lead, sources });
  const title = product ? flawTitle(product, flaws.size) : CATALOGUE.test(lead.title) ? [first, second].reduce((x, y) => (y.title.length > x.title.length ? y : x)).title : lead.title;
  return {
    ...lead, id: a.id, title, summary: product ? `${flawSummary(product, flaws.size, [...flaws][0])}${[a, b].some((i) => i.summary.endsWith(RANSOM)) ? RANSOM : ''}` : lead.summary, type, confidence, severity: rank(SEVERITIES, a.severity, b.severity), why, sources,
    firstSeen: first.firstSeen, updated: a.updated >= b.updated ? a.updated : b.updated,
    countries: uniq([...a.countries, ...b.countries]), sectors: uniq([...a.sectors, ...b.sectors]), tags: uniq([...a.tags, ...b.tags]),
    entities: uniq([...a.entities, ...b.entities]), actions: uniq([...lead.actions, ...a.actions, ...b.actions]).slice(0, 5),
  };
}

const SUPPLIER_KINDS = new Set(['Email and cloud', 'Password and security']);
const SUPPLIERS = new Set(['market:moveit-progress-software', 'market:solarwinds', 'market:kaseya', 'market:snowflake', 'market:oracle', 'market:accenture', 'market:capita', 'market:sap', 'market:workday', 'market:servicenow']);
const isSupplier = (id: string) => SUPPLIERS.has(id) || SUPPLIER_KINDS.has(entity(id)?.kind ?? '');

/** Links organisations to a supplier only when a source headline names them. */
export function withRipple(i: Incident): Incident {
  const { ripple: _old, ...rest } = i;
  if (!i.tags.includes('supply-chain') && i.type !== 'supply-chain') return rest;
  const supplier = i.entities.find(isSupplier);
  if (!supplier) return rest;
  const affected = i.entities.filter((e) => e !== supplier).flatMap((e) => {
    const s = i.sources.find((x) => findEntities(x.title, null).includes(e));
    return s ? [{ entity: e, url: s.url }] : [];
  });
  return affected.length ? { ...rest, ripple: { supplier, affected } } : rest;
}

export interface Correction { match: string; status: 'corrected' | 'withdrawn'; note: string }

export function build(previous: Incident[], raw: RawItem[], corrections: Correction[], now = Date.now(), days = 90): Incident[] {
  const out = [...previous];
  const seen = new Set(previous.flatMap((i) => i.sources.map((s) => s.url)));
  for (const r of [...raw].sort((a, b) => a.at.localeCompare(b.at))) {
    if (seen.has(r.url)) continue;
    seen.add(r.url);
    const next = toIncident(r);
    if (!next) continue;
    const at = out.findIndex((x) => sameEvent(x, next));
    if (at >= 0) out[at] = merge(out[at]!, next);
    else out.push(next);
  }
  const cutoff = now - days * 864e5;
  return out
    .filter((i) => Date.parse(i.updated) > cutoff)
    .map(withRipple)
    .map((i) => {
      const c = corrections.find((x) => x.match === i.id || i.sources.some((s) => s.url === x.match));
      const { status: _s, note: _n, ...rest } = i;
      return c ? { ...rest, status: c.status, note: clean(c.note, 400) } : rest;
    })
    .sort((a, b) => b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id));
}
