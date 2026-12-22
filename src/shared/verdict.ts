import { reasons, watchCount, type Watchlist } from './match.ts';
import type { Incident, IncidentType } from './types.ts';

export type Level = 'good' | 'near' | 'hit';
export interface Verdict { level: Level; hits: Incident[]; near: Incident[] }

const RECENT_DAYS = 30;
/** Reports that mean the named thing itself was attacked. Scams and malware often only borrow its name. */
const ATTACKED: IncidentType[] = ['data-breach', 'ransomware', 'outage', 'supply-chain', 'espionage'];

/**
 * Hit: in the last 30 days, a named thing you follow was itself attacked.
 * Near miss: anything else that touches your list, such as your country, a topic, an older attack,
 * an unconfirmed claim, a scam using its name, or a product flaw that an update fixes.
 * Good: nothing on your list appears in the feed.
 * It describes reports about things you use. It cannot know whether your own account was taken.
 */
export function verdict(list: Incident[], w: Watchlist, now = Date.now()): Verdict {
  const hits: Incident[] = [];
  let near: Incident[] = [];
  if (watchCount(w)) {
    const mine: Watchlist = { countries: [], sectors: [], interests: [], entities: w.entities, keywords: w.keywords };
    for (const i of list) {
      if (i.status === 'withdrawn' || !reasons(i, w).length) continue;
      const recent = now - Date.parse(i.updated) < RECENT_DAYS * 864e5;
      const attacked = ATTACKED.includes(i.type) && i.severity !== 'low';
      if (recent && attacked && i.confidence !== 'claimed' && reasons(i, mine).length) hits.push(i);
      else if (i.severity !== 'low' || reasons(i, mine).length) near.push(i);
    }
  }
  // Things you named come before countries and topics.
  const named = (i: Incident) => (reasons(i, { ...w, countries: [], sectors: [], interests: [] }).length ? 0 : 1);
  near = near.map((i) => [named(i), i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  return { level: hits.length ? 'hit' : near.length ? 'near' : 'good', hits, near };
}
