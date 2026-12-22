import { readFileSync } from 'node:fs';
import { parseFeed } from '../src/shared/schema.ts';
import { checkBytes, checkFresh, type PublicKeySet } from '../src/shared/trust.ts';
import { FEED_PURPOSE } from '../src/shared/types.ts';

// Usage: npm run verify-feed -- https://name.github.io path/to/public-keys.json
const [site, keyFile] = process.argv.slice(2);
if (!site || !keyFile) { console.error('Usage: npm run verify-feed -- <site address> <public key file you trust>'); process.exit(2); }
const keys = JSON.parse(readFileSync(keyFile, 'utf8')) as PublicKeySet[];
const base = site.endsWith('/') ? site : `${site}/`;
const get = async (f: string) => { const r = await fetch(new URL(`data/${f}`, base), { cache: 'no-store' }); if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const bytes = await get('feed.json');
const r = checkBytes(bytes, FEED_PURPOSE, JSON.parse(new TextDecoder().decode(await get('feed.sig.json'))), keys);
console.log(`Key        ${r.keyId ?? 'unknown'}\nML-DSA-65  ${r.mldsa65 ? 'pass' : 'FAIL'}\nEd25519    ${r.ed25519 ? 'pass' : 'FAIL'}`);
if (!r.ok) process.exit(1);
const feed = parseFeed(JSON.parse(new TextDecoder().decode(bytes)));
checkFresh(feed, 0);
console.log(`Feed #${feed.seq}, made ${feed.created}, ${feed.incidents.length} incidents. Genuine and current.`);
