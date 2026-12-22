import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseIncident } from '../src/shared/schema.ts';
import type { Incident, SourceStatus } from '../src/shared/types.ts';
import { build, type Correction } from './incidents.ts';
import { loadLive } from './live.ts';
import { fetchText, SOURCES, type RawItem } from './sources.ts';
import { clean, isoSeconds } from './text.ts';

// Runs without secrets. Everything it reads from the internet is treated as hostile.
const now = Date.now();
const site = process.env.SITE_URL ?? '';
// Starting fresh is for the first run after a leaked key, when the old feed can no longer be trusted.
const live = site && process.env.START_FRESH !== 'true' ? await loadLive(site) : null;
const since = now - 90 * 864e5;

const results = await Promise.all(SOURCES.map(async (s): Promise<{ status: SourceStatus; items: RawItem[] }> => {
  const before = live?.sources.find((x) => x.id === s.id);
  const base = { id: s.id, name: s.name, checked: isoSeconds(now) };
  try {
    const headers = s.headers ? s.headers() : {};
    if (!headers) throw new Error('Not set up yet');
    const items = s.parse(await fetchText(s.url, s.hosts, headers), since);
    return { status: { ...base, ok: true, lastOk: isoSeconds(now), items: items.length }, items };
  } catch (e) {
    return { status: { ...base, ok: false, lastOk: before?.lastOk ?? null, items: 0, error: clean((e as Error).message, 150) || 'Unknown error' }, items: [] };
  }
}));

for (const { status: s } of results) console.log(`${s.ok ? 'ok  ' : 'FAIL'} ${s.name}: ${s.ok ? `${s.items} items` : s.error}`);
if (results.every((r) => !r.status.ok)) throw new Error('Every source failed, so nothing will be published');

const corrections = JSON.parse(readFileSync('registry/corrections.json', 'utf8')) as Correction[];
const incidents: Incident[] = [];
for (const i of build(live?.incidents ?? [], results.flatMap((r) => r.items), corrections, now)) {
  try { incidents.push(parseIncident(i)); } catch (e) { console.warn(`Dropped ${i.id}: ${(e as Error).message}`); }
}

const health = (x: SourceStatus[]) => x.map((s) => `${s.id}${s.ok}`).join();
const changed = !live || JSON.stringify(live.incidents) !== JSON.stringify(incidents) || health(live.sources) !== health(results.map((r) => r.status));
const stale = !live || now - Date.parse(live.created) > 50 * 60_000;
mkdirSync('out', { recursive: true });
writeFileSync('out/collected.json', JSON.stringify({ lastSeq: live?.seq ?? 0, sources: results.map((r) => r.status), incidents }));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `publish=${changed || stale}\n`);
console.log(`${incidents.length} incidents. Changed: ${changed}. Due a refresh: ${stale}.`);
