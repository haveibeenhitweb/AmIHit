import { mkdirSync, writeFileSync } from 'node:fs';
import { entityName } from '../src/shared/registry.ts';
import { loadLive } from './live.ts';

// Writes a short record of last month, taken from the verified live feed.
const owner = (process.env.OWNER ?? '').toLowerCase();
const repo = process.env.REPO ?? '';
const site = process.env.CUSTOM || (repo.toLowerCase() === `${owner}.github.io` ? `https://${owner}.github.io/` : `https://${owner}.github.io/${repo}/`);
const feed = await loadLive(site);
if (!feed) throw new Error('Nothing has been published yet');
const now = new Date();
const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
const list = feed.incidents.filter((i) => i.firstSeen.startsWith(month) && i.status !== 'withdrawn');
const count = (keys: string[]) => [...keys.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 10);
const lines = (rows: [string, number][]) => rows.map(([k, n]) => `- ${k}: ${n}`).join('\n') || '- None';
mkdirSync('archive', { recursive: true });
writeFileSync(`archive/${month}.md`, `# ${month}\n\n${list.length} incidents.\n\n## By type\n\n${lines(count(list.map((i) => i.type)))}\n\n## By severity\n\n${lines(count(list.map((i) => i.severity)))}\n\n## Most named\n\n${lines(count(list.flatMap((i) => i.entities.map(entityName))))}\n`);
console.log(`Wrote archive/${month}.md`);
