import { argon2idAsync } from '@noble/hashes/argon2.js';
import { emptyWatchlist } from '../shared/match.ts';
import { fromB64, toB64 } from '../shared/trust.ts';
import { defaultSettings, settings, toWatchlist, watchlist } from './store.ts';

const COST = { t: 2, m: 19_456, p: 1 };
const LABEL = new TextEncoder().encode('am-i-hit/backup/1');

async function keyFrom(pass: string, salt: Uint8Array): Promise<CryptoKey> {
  const raw = await argon2idAsync(new TextEncoder().encode(pass.normalize('NFKC')), salt, { ...COST, dkLen: 32 });
  return crypto.subtle.importKey('raw', raw.slice(), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function makeBackup(pass: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new TextEncoder().encode(JSON.stringify(watchlist.get()));
  const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: LABEL }, await keyFrom(pass, salt), body);
  return JSON.stringify({ app: 'am-i-hit', v: 1, kdf: 'argon2id', salt: toB64(salt), iv: toB64(iv), box: toB64(new Uint8Array(box)) });
}

export async function openBackup(text: string, pass: string): Promise<void> {
  const o = JSON.parse(text) as Record<string, unknown>;
  if (o.app !== 'am-i-hit' || o.v !== 1 || typeof o.salt !== 'string' || typeof o.iv !== 'string' || typeof o.box !== 'string') throw new Error('Not one of our backups');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(o.iv).slice(), additionalData: LABEL }, await keyFrom(pass, fromB64(o.salt)), fromB64(o.box).slice());
  watchlist.set(toWatchlist(JSON.parse(new TextDecoder().decode(plain))));
}

export async function deleteEverything(): Promise<void> {
  watchlist.set(emptyWatchlist());
  settings.set(defaultSettings);
  // Only this site's own keys: another site may share this address.
  for (const k of Object.keys(localStorage)) if (k.startsWith('aih.')) localStorage.removeItem(k);
  if ('caches' in window) for (const k of await caches.keys()) if (k.startsWith('aih-')) await caches.delete(k);
  const reg = await navigator.serviceWorker?.getRegistration();
  await reg?.unregister();
}

/** Sends the first 5 characters of a SHA-1 hash and compares the replies here. The password never leaves the device. */
export async function timesLeaked(password: string): Promise<number> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(password)));
  const hex = [...digest].map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  const res = await fetch(`https://api.pwnedpasswords.com/range/${hex.slice(0, 5)}`, { headers: { 'Add-Padding': 'true' }, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  for (const line of (await res.text()).split('\n')) {
    const [suffix, count] = line.trim().split(':');
    if (suffix === hex.slice(5)) return Number(count) || 0;
  }
  return 0;
}
