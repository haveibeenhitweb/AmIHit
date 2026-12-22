import publicKeys from '../../trust/public-keys.json';
import { parseFeed, parseHead } from '../shared/schema.ts';
import { checkBytes, checkFresh, FreshnessError, type PublicKeySet } from '../shared/trust.ts';
import { FEED_PURPOSE, HEAD_PURPOSE, type Feed } from '../shared/types.ts';
import { feedState } from './store.ts';

export const pinnedKeys = publicKeys as PublicKeySet[];
const CACHE = 'aih-verified';
const SEQ = 'aih.seq';
/** The exact bytes and signature last accepted. The home page uses them for its live signature demo. */
export let lastGood: { bytes: Uint8Array; sig: unknown } | null = null;

class TrustError extends Error {}
const dec = new TextDecoder('utf-8', { fatal: true });
const seq = () => { try { return Number(localStorage.getItem(SEQ)) || 0; } catch { return 0; } };

async function get(path: string): Promise<Uint8Array> {
  const r = await fetch(path, { cache: 'no-cache', credentials: 'same-origin' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}
const json = (b: Uint8Array): unknown => { try { return JSON.parse(dec.decode(b)); } catch { throw new TrustError('The feed could not be read'); } };

function accept(bytes: Uint8Array, sig: unknown): Feed {
  if (!checkBytes(bytes, FEED_PURPOSE, sig, pinnedKeys).ok) throw new TrustError('The latest feed failed its signature check');
  try { return parseFeed(json(bytes)); } catch { throw new TrustError('The latest feed is not in the expected format'); }
}

async function remember(bytes: Uint8Array, sig: Uint8Array) {
  try {
    const c = await caches.open(CACHE);
    await c.put('./verified/feed', new Response(bytes.slice()));
    await c.put('./verified/sig', new Response(sig.slice()));
  } catch { /* No offline copy in this browser. */ }
}

/** Shows the saved copy first. It is checked again, because device storage is not proof. */
export async function restore(): Promise<void> {
  try {
    const c = await caches.open(CACHE);
    const [f, s] = await Promise.all([c.match('./verified/feed'), c.match('./verified/sig')]);
    if (!f || !s) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    const sig = json(new Uint8Array(await s.arrayBuffer()));
    const feed = accept(bytes, sig);
    lastGood = { bytes, sig };
    feedState.set({ kind: 'ready', feed, checked: Date.parse(feed.created), expired: Date.parse(feed.expires) <= Date.now(), offline: true });
  } catch { /* Nothing usable is saved. */ }
}

/** Returns true when a newer feed was accepted. */
export async function refresh(): Promise<boolean> {
  const before = feedState.get();
  try {
    const [headBytes, headSig] = await Promise.all([get('./data/head.json'), get('./data/head.sig.json')]);
    if (!checkBytes(headBytes, HEAD_PURPOSE, json(headSig), pinnedKeys).ok) throw new TrustError('The latest update failed its signature check');
    let head;
    try { head = parseHead(json(headBytes)); } catch { throw new TrustError('The latest update is not in the expected format'); }
    checkFresh(head, seq());
    if (before.kind === 'ready' && before.feed.seq === head.seq) {
      feedState.set({ kind: 'ready', feed: before.feed, checked: Date.now(), expired: false, offline: false });
      return false;
    }
    // The number after ? is the same for every visitor. It only avoids an old cached copy.
    const [bytes, sigBytes] = await Promise.all([get(`./data/feed.json?${head.seq}`), get(`./data/feed.sig.json?${head.seq}`)]);
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice()))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const sig = json(sigBytes);
    const feed = accept(bytes, sig);
    checkFresh(feed, seq());
    if (digest !== head.feedSha256) throw new Error('An update is still being published');
    lastGood = { bytes, sig };
    try { localStorage.setItem(SEQ, String(feed.seq)); } catch { /* Private window. */ }
    await remember(bytes, sigBytes);
    feedState.set({ kind: 'ready', feed, checked: Date.now(), expired: false, offline: false });
    return true;
  } catch (e) {
    const untrusted = e instanceof TrustError || e instanceof FreshnessError;
    if (before.kind === 'ready') {
      feedState.set({ ...before, offline: !untrusted, expired: Date.parse(before.feed.expires) <= Date.now(), ...(untrusted ? { problem: (e as Error).message } : {}) });
    } else feedState.set({ kind: 'none', reason: untrusted ? (e as Error).message : 'The alert feed could not be reached' });
    return false;
  }
}

export const POLL_MS = 120_000;
export function startPolling(onNew: () => void): void {
  const tick = async () => { if (await refresh()) onNew(); };
  void restore().then(tick);
  setInterval(tick, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    const s = feedState.get();
    if (!document.hidden && (s.kind !== 'ready' || Date.now() - s.checked > 60_000)) void tick();
  });
  addEventListener('online', () => void tick());
}
