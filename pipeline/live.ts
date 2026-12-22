import publicKeys from '../trust/public-keys.json' with { type: 'json' };
import previousKey from '../trust/previous-key.json' with { type: 'json' };
import { parseFeed } from '../src/shared/schema.ts';
import { checkBytes, type PublicKeySet } from '../src/shared/trust.ts';
import { FEED_PURPOSE, type Feed } from '../src/shared/types.ts';

export const pinnedKeys = publicKeys as PublicKeySet[];

/** Returns null only when nothing has been published yet. A feed that fails its check throws, which stops the run. */
export async function loadLive(site: string, keys: readonly PublicKeySet[] = [...pinnedKeys, ...(previousKey as PublicKeySet[])]): Promise<Feed | null> {
  const base = site.endsWith('/') ? site : `${site}/`;
  const bust = `?t=${Math.floor(Date.now() / 1000)}`;
  const get = (f: string) => fetch(new URL(`data/${f}${bust}`, base), { signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  const [feed, sig] = await Promise.all([get('feed.json'), get('feed.sig.json')]);
  if (feed.status === 404 && sig.status === 404) return null;
  if (!feed.ok || !sig.ok) throw new Error(`Live feed returned HTTP ${feed.status}/${sig.status}`);
  const bytes = new Uint8Array(await feed.arrayBuffer());
  const check = checkBytes(bytes, FEED_PURPOSE, await sig.json(), keys);
  if (!check.ok) throw new Error(`Live feed failed verification (ML-DSA-65 ${check.mldsa65}, Ed25519 ${check.ed25519}). Refusing to overwrite it.`);
  return parseFeed(JSON.parse(new TextDecoder().decode(bytes)));
}
