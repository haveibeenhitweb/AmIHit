import type { Incident, Severity } from './types.ts';
import { SEVERITIES } from './types.ts';
import { countryName, entityName, interests, sectorName } from './registry.ts';

export interface Watchlist { countries: string[]; sectors: string[]; entities: string[]; interests: string[]; keywords: string[] }
export const emptyWatchlist = (): Watchlist => ({ countries: [], sectors: [], entities: [], interests: [], keywords: [] });
export const watchCount = (w: Watchlist): number =>
  w.countries.length + w.sectors.length + w.entities.length + w.interests.length + w.keywords.length;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Runs only on the device. Returns why an incident matters to this person, most specific first. */
export function reasons(i: Incident, w: Watchlist): string[] {
  const out: string[] = [];
  for (const e of i.entities) if (w.entities.includes(e)) out.push(`You follow ${entityName(e)}`);
  // Headlines only. Descriptions mention too many bystanders.
  const names = [i.title, ...i.sources.map((s) => s.title)].join(' \n ');
  for (const k of w.keywords) {
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(k)}(?![\\p{L}\\p{N}])`, 'iu').test(names)) out.push(`Matches your keyword \u201c${k}\u201d`);
  }
  for (const c of i.countries) if (w.countries.includes(c)) out.push(`You follow ${countryName(c)}`);
  for (const s of i.sectors) if (w.sectors.includes(s)) out.push(`You follow ${sectorName(s).toLowerCase()}`);
  for (const t of i.tags) if (w.interests.includes(t)) out.push(`You follow ${(interests.find((x) => x.id === t)?.name ?? t).toLowerCase()}`);
  return out;
}

export const atLeast = (s: Severity, min: Severity): boolean => SEVERITIES.indexOf(s) >= SEVERITIES.indexOf(min);
