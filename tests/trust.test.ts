import { describe, expect, it } from 'vitest';
import { checkBytes, checkFresh, fromB64, generateKeys, publicHalf, signBytes, toB64 } from '../src/shared/trust.ts';
import { FEED_PURPOSE, HEAD_PURPOSE } from '../src/shared/types.ts';

const a = generateKeys('a');
const b = generateKeys('b');
const msg = new TextEncoder().encode('{"seq":5}');
const sig = signBytes(msg, FEED_PURPOSE, a.secret);
const flip = (s: string) => { const x = fromB64(s); x[10]! ^= 1; return toB64(x); };

describe('signatures', () => {
  it('the public half can be worked out from the private key', () => {
    const k = generateKeys('x');
    expect(publicHalf(k.secret)).toEqual(k.pub);
  });
  it('accepts a genuine feed, from the current or next key', () => {
    expect(checkBytes(msg, FEED_PURPOSE, sig, [a.pub, b.pub])).toEqual({ ok: true, keyId: 'a', ed25519: true, mldsa65: true });
    expect(checkBytes(msg, FEED_PURPOSE, signBytes(msg, FEED_PURPOSE, b.secret), [a.pub, b.pub]).ok).toBe(true);
  });
  it('rejects a feed with one changed byte', () => {
    const bad = msg.slice(); bad[8] = 54;
    expect(checkBytes(bad, FEED_PURPOSE, sig, [a.pub])).toMatchObject({ ok: false, ed25519: false, mldsa65: false });
  });
  it('needs both signatures, not one', () => {
    expect(checkBytes(msg, FEED_PURPOSE, { ...sig, mldsa65: flip(sig.mldsa65) }, [a.pub])).toMatchObject({ ok: false, ed25519: true, mldsa65: false });
    expect(checkBytes(msg, FEED_PURPOSE, { ...sig, ed25519: flip(sig.ed25519) }, [a.pub])).toMatchObject({ ok: false, ed25519: false, mldsa65: true });
  });
  it('rejects the wrong key, an unknown key and nonsense', () => {
    expect(checkBytes(msg, FEED_PURPOSE, { ...signBytes(msg, FEED_PURPOSE, b.secret), keyId: 'a' }, [a.pub]).ok).toBe(false);
    expect(checkBytes(msg, FEED_PURPOSE, sig, [b.pub]).ok).toBe(false);
    for (const x of [null, 1, {}, { keyId: 'a' }, { keyId: 'a', ed25519: '!', mldsa65: '' }]) expect(checkBytes(msg, FEED_PURPOSE, x, [a.pub]).ok).toBe(false);
  });
  it('will not take a head signature for a feed', () => expect(checkBytes(msg, FEED_PURPOSE, signBytes(msg, HEAD_PURPOSE, a.secret), [a.pub]).ok).toBe(false));
});

describe('freshness', () => {
  const now = Date.parse('2026-12-22T10:00:00Z');
  const x = { seq: 5, created: '2026-12-22T09:00:00Z', expires: '2026-12-23T09:00:00Z' };
  it('accepts current data', () => expect(() => checkFresh(x, 5, now)).not.toThrow());
  it('rejects expired data', () => expect(() => checkFresh(x, 0, now + 864e5)).toThrow(/expired/));
  it('rejects a replayed older feed', () => expect(() => checkFresh(x, 6, now)).toThrow(/older/));
  it('rejects data from the future', () => expect(() => checkFresh({ ...x, created: '2026-12-22T11:00:00Z' }, 0, now)).toThrow(/future/));
});
