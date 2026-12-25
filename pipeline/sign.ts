import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseFeed, parseHead } from '../src/shared/schema.ts';
import { checkBytes, publicHalf, signBytes, type SecretKeySet } from '../src/shared/trust.ts';
import { FEED_PURPOSE, HEAD_PURPOSE, SCHEMA_VERSION, type Feed, type Head } from '../src/shared/types.ts';
import { atomFeeds } from './atom.ts';
import { pinnedKeys } from './live.ts';
import { isoSeconds } from './text.ts';

// The only step that holds the key. It makes no network requests.
const raw = process.env.AIH_SIGNING_KEY;
const report = (ready: boolean) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ready=${ready}\n`); };
if (!raw && process.env.GITHUB_ACTIONS && pinnedKeys.every((k) => k.preview)) {
  // Before the first real key exists there is nothing to publish, and nothing has gone wrong.
  console.log('::notice title=Not live yet::Add the secret KEY to the AIH_SIGNING_KEY environment to publish. See SETUP.md.');
  report(false);
  process.exit(0);
}
if (!raw) throw new Error('AIH_SIGNING_KEY is not set. Run "npm run keygen" and follow SETUP.md.');
let key: SecretKeySet;
try { key = JSON.parse(raw) as SecretKeySet; } catch { throw new Error('AIH_SIGNING_KEY is not valid JSON'); }
const mine = publicHalf(key);
if (!pinnedKeys.some((k) => k.id === mine.id && k.ed25519 === mine.ed25519 && k.mldsa65 === mine.mldsa65)) {
  console.log(`::error title=Public key to put in trust/public-keys.json::${JSON.stringify(mine)}`);
  throw new Error('The signing key does not match trust/public-keys.json, so visitors would reject this feed. The public half to add is printed above. It is safe to share.');
}
const outDir = process.env.OUT_DIR ?? 'out/site';
const site = (process.env.SITE_URL ?? 'https://example.github.io').replace(/\/?$/, '/');

const collected = JSON.parse(readFileSync('out/collected.json', 'utf8')) as { lastSeq: number; sources: unknown; incidents: unknown };
const now = Date.now();
const envelope = { v: SCHEMA_VERSION, seq: Math.max(Math.floor(now / 1000), collected.lastSeq + 1), created: isoSeconds(now), expires: isoSeconds(now + 24 * 3600_000) };
const encode = (x: unknown) => new TextEncoder().encode(JSON.stringify(x));

const feed: Feed = parseFeed({ purpose: FEED_PURPOSE, ...envelope, sources: collected.sources, incidents: collected.incidents });
const feedBytes = encode(feed);
const head: Head = parseHead({ purpose: HEAD_PURPOSE, ...envelope, feedSha256: createHash('sha256').update(feedBytes).digest('hex') });
const headBytes = encode(head);

const size = gzipSync(feedBytes).length;
if (size > 150 * 1024) console.warn(`::warning::feed.json is ${Math.round(size / 1024)} KB compressed, over the 150 KB budget`);

mkdirSync(join(outDir, 'data'), { recursive: true });
mkdirSync(join(outDir, 'feeds'), { recursive: true });
for (const [name, bytes, purpose] of [['feed', feedBytes, FEED_PURPOSE], ['head', headBytes, HEAD_PURPOSE]] as const) {
  const sig = signBytes(bytes, purpose, key);
  if (!checkBytes(bytes, purpose, sig, pinnedKeys).ok) throw new Error('The signing key does not match trust/public-keys.json, so visitors would reject this feed');
  writeFileSync(join(outDir, 'data', `${name}.json`), bytes);
  writeFileSync(join(outDir, 'data', `${name}.sig.json`), JSON.stringify(sig));
}
for (const [name, xml] of atomFeeds(feed, site)) writeFileSync(join(outDir, 'feeds', `${name}.xml`), xml);
console.log(`Signed ${feed.incidents.length} incidents as #${feed.seq} (${Math.round(size / 1024)} KB compressed).`);
report(true);
