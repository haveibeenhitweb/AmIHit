import { ed25519 } from '@noble/curves/ed25519.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';

/**
 * Both signatures must pass. The algorithms are fixed here and are never read from the
 * signature file, so whoever supplies that file cannot choose a weaker check.
 */
export interface PublicKeySet { id: string; ed25519: string; mldsa65: string; preview?: boolean }
export interface SignatureFile { keyId: string; ed25519: string; mldsa65: string }
export interface CheckResult { ok: boolean; keyId: string | null; ed25519: boolean; mldsa65: boolean }

const utf8 = new TextEncoder();
/** Binds a signature to its purpose, so a signed head file can never pass as a feed. */
const frame = (purpose: string, bytes: Uint8Array): Uint8Array => {
  const tag = utf8.encode(purpose);
  const out = new Uint8Array(1 + tag.length + bytes.length);
  out[0] = tag.length;
  out.set(tag, 1);
  out.set(bytes, 1 + tag.length);
  return out;
};

export const toB64 = (b: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};
export const fromB64 = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export interface SecretKeySet { id: string; ed25519: string; mldsa65: string }

export function generateKeys(id: string): { secret: SecretKeySet; pub: PublicKeySet } {
  const ed = ed25519.keygen();
  const ml = ml_dsa65.keygen();
  return {
    secret: { id, ed25519: toB64(ed.secretKey), mldsa65: toB64(ml.secretKey) },
    pub: { id, ed25519: toB64(ed.publicKey), mldsa65: toB64(ml.publicKey) },
  };
}

/** The public half of a private key. Safe to print or share. */
export function publicHalf(s: SecretKeySet): PublicKeySet {
  return { id: s.id, ed25519: toB64(ed25519.getPublicKey(fromB64(s.ed25519))), mldsa65: toB64(ml_dsa65.getPublicKey(fromB64(s.mldsa65))) };
}

export function signBytes(bytes: Uint8Array, purpose: string, key: SecretKeySet): SignatureFile {
  const msg = frame(purpose, bytes);
  return {
    keyId: key.id,
    ed25519: toB64(ed25519.sign(msg, fromB64(key.ed25519))),
    mldsa65: toB64(ml_dsa65.sign(msg, fromB64(key.mldsa65))),
  };
}

const attempt = (f: () => boolean): boolean => { try { return f(); } catch { return false; } };

export function checkBytes(bytes: Uint8Array, purpose: string, sig: unknown, keys: readonly PublicKeySet[]): CheckResult {
  const none: CheckResult = { ok: false, keyId: null, ed25519: false, mldsa65: false };
  if (!sig || typeof sig !== 'object') return none;
  const s = sig as Partial<SignatureFile>;
  const key = keys.find((k) => k.id === s.keyId);
  if (!key || typeof s.ed25519 !== 'string' || typeof s.mldsa65 !== 'string') return none;
  const msg = frame(purpose, bytes);
  const ed = attempt(() => ed25519.verify(fromB64(s.ed25519!), msg, fromB64(key.ed25519)));
  const ml = attempt(() => ml_dsa65.verify(fromB64(s.mldsa65!), msg, fromB64(key.mldsa65)));
  return { ok: ed && ml, keyId: key.id, ed25519: ed, mldsa65: ml };
}

export class FreshnessError extends Error {}
/** Rejects expired, future-dated and replayed data. */
export function checkFresh(x: { seq: number; created: string; expires: string }, lastSeq: number, now = Date.now()): void {
  if (Date.parse(x.expires) <= now) throw new FreshnessError('This feed has expired');
  if (Date.parse(x.created) > now + 10 * 60_000) throw new FreshnessError('This feed is dated in the future');
  if (x.seq < lastSeq) throw new FreshnessError('This feed is older than one already seen');
}
