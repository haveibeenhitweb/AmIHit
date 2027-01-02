import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from '../pipeline/incidents.ts';
import { generateKeys } from '../src/shared/trust.ts';
import { REAL } from '../tests/headlines.ts';

/** Builds a site in out/e2e with a feed made from the test headlines. Test data only: its links are placeholders. */
const now = Date.now();
const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3600_000).toISOString();
const collected = existsSync('out/collected.json')
  ? (JSON.parse(readFileSync('out/collected.json', 'utf8')) as { sources: unknown[]; incidents: { sources: unknown[] }[] })
  : { sources: [{ id: 'test', name: 'Test source', ok: true, checked: iso(0), lastOk: iso(0), items: 1 }], incidents: [] };
const raw = REAL.map(([title], n) => ({ kind: 'press' as const, official: false, source: ['BleepingComputer', 'SecurityWeek', 'The Record'][n % 3]!, url: `https://example.com/test/${n}`, title, at: iso(2 + n * 3) }));
const incidents = build([], raw, [], now).concat(collected.incidents.slice(0, 40) as never);
mkdirSync('out/e2e-in/out', { recursive: true });
writeFileSync('out/e2e-in/out/collected.json', JSON.stringify({ lastSeq: 0, sources: collected.sources, incidents }));
// The live site trusts only the real key, so this builds a copy that trusts a throwaway key made here instead, then puts the real one back.
const FILE = 'trust/public-keys.json';
const real = readFileSync(FILE, 'utf8');
const [current, next] = [generateKeys('preview-test-current'), generateKeys('preview-test-next')];
const trusted = JSON.stringify([current, next].map((k) => ({ ...k.pub, preview: true })));
const key = JSON.stringify(current.secret);
try {
  writeFileSync(FILE, trusted);
  execFileSync('npx', ['vite', 'build', '--outDir', 'out/e2e', '--emptyOutDir'], { stdio: 'inherit' });
  execFileSync('npx', ['tsx', '../../pipeline/sign.ts'], { cwd: 'out/e2e-in', env: { ...process.env, AIH_SIGNING_KEY: key, OUT_DIR: '../e2e' }, stdio: 'inherit' });
} finally { writeFileSync(FILE, real); }
