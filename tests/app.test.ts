import { describe, expect, it } from 'vitest';
import { inQuiet, plan } from '../src/app/notify.ts';
import { defaultSettings, toWatchlist } from '../src/app/store.ts';
import { emptyWatchlist, reasons } from '../src/shared/match.ts';
import { countries, entities, entity, interests, packs, sectors } from '../src/shared/registry.ts';
import { verdict } from '../src/shared/verdict.ts';
import type { Incident } from '../src/shared/types.ts';

const inc = (id: string, x: Partial<Incident> = {}): Incident => ({
  id, title: 'Tesco breach in Leeds', summary: '', type: 'data-breach', severity: 'high', why: [], confidence: 'reported', firstSeen: '', updated: '',
  countries: ['GB'], sectors: ['retail'], tags: ['data-breach'], entities: ['account:tesco'], sources: [], actions: [], ...x,
});
const w = { ...emptyWatchlist(), entities: ['account:tesco'] };
const on = { ...defaultSettings, notify: true };
const seen = { ids: [], started: true, lastDaily: '', pending: [] };
const at = (h: number) => new Date(2026, 11, 22, h);

describe('matching on the device', () => {
  it('explains each match', () => {
    expect(reasons(inc('a'), w)).toEqual(['You follow Tesco']);
    expect(reasons(inc('a'), { ...emptyWatchlist(), keywords: ['leeds'], countries: ['GB'] })).toEqual(['Matches your keyword \u201cleeds\u201d', 'You follow United Kingdom']);
    expect(reasons(inc('a'), { ...emptyWatchlist(), keywords: ['lee', '.*'] })).toEqual([]);
  });
  it('ignores damaged saved data', () => expect(toWatchlist({ countries: ['GB', 3, null], entities: 'x' })).toEqual({ ...emptyWatchlist(), countries: ['GB'] }));
});

describe('when to notify', () => {
  it('stays silent on the first check', () => expect(plan([inc('a')], w, on, { ...seen, started: false }, at(12)).show).toHaveLength(0));
  it('shows a new match once', () => {
    const p = plan([inc('a')], w, on, seen, at(12));
    expect(p.show.map((i) => i.id)).toEqual(['a']);
    expect(plan([inc('a')], w, on, p.seen, at(13)).show).toHaveLength(0);
  });
  it('respects the minimum severity', () => expect(plan([inc('a', { severity: 'low' })], w, on, seen, at(12)).show).toHaveLength(0));
  it('holds alerts in quiet hours, then shows them', () => {
    const s = { ...on, quiet: true };
    const p = plan([inc('a')], w, s, seen, at(23));
    expect(p.show).toHaveLength(0);
    expect(plan([inc('a')], w, s, p.seen, at(8)).show).toHaveLength(1);
  });
  it('sends one daily summary', () => {
    const s = { ...on, mode: 'daily' as const };
    const p = plan([inc('a'), inc('b')], w, s, seen, at(7));
    expect(p.summary).toBe(0);
    const q = plan([inc('a'), inc('b')], w, s, p.seen, at(9));
    expect(q.summary).toBe(2);
    expect(plan([inc('a'), inc('b'), inc('c')], w, s, q.seen, at(20)).summary).toBe(0);
  });
  it('groups a burst into one', () => expect(plan(['a', 'b', 'c', 'd'].map((i) => inc(i)), w, on, seen, at(12))).toMatchObject({ show: [], summary: 4 }));
  it('handles quiet hours across midnight', () => {
    const s = { ...on, quiet: true };
    expect([21, 22, 3, 7].map((h) => inQuiet(s, h))).toEqual([false, true, true, false]);
  });
});

describe('registry', () => {
  it('has unique ids and known countries', () => {
    expect(new Set(entities.map((e) => e.id)).size).toBe(entities.length);
    expect(entities.length).toBeGreaterThanOrEqual(300);
    const known = new Set([...countries.map((c) => c.id), 'EU']);
    for (const e of entities) if (e.country) expect(known.has(e.country), e.name).toBe(true);
  });
  it('has packs that point at real entries', () => {
    for (const p of packs) {
      for (const e of p.entities) expect(entity(e), e).toBeDefined();
      for (const s of p.sectors) expect(sectors.some((x) => x.id === s)).toBe(true);
      for (const i of p.interests) expect(interests.some((x) => x.id === i)).toBe(true);
    }
  });
});

describe('am I hit?', () => {
  const now = Date.parse('2026-12-22T00:00:00Z');
  const recent = { updated: '2026-12-20T00:00:00Z' };
  const level = (x: Partial<Incident>, who = w) => verdict([inc('a', { ...recent, ...x })], who, now).level;
  it('hit: something you follow was attacked this month', () => expect(level({})).toBe('hit'));
  it('hit: a keyword of yours is named', () => expect(level({}, { ...emptyWatchlist(), keywords: ['Leeds'] })).toBe('hit'));
  it('near miss: only your country or topic matches', () => {
    expect(level({}, { ...emptyWatchlist(), countries: ['GB'] })).toBe('near');
    expect(level({}, { ...emptyWatchlist(), interests: ['data-breach'] })).toBe('near');
  });
  it('near miss: old, unconfirmed, or a flaw that an update fixes', () => {
    expect(level({ updated: '2026-10-20T00:00:00Z' })).toBe('near');
    expect(level({ confidence: 'claimed' })).toBe('near');
    expect(level({ type: 'scam' })).toBe('near');
    expect(level({ type: 'malware' })).toBe('near');
    expect(level({ type: 'exploited-flaw' })).toBe('near');
    expect(level({ type: 'exploited-flaw', severity: 'critical' })).toBe('near');
  });
  it('good: nothing matches, or the report was withdrawn', () => {
    expect(level({}, { ...emptyWatchlist(), entities: ['account:asda'] })).toBe('good');
    expect(level({ status: 'withdrawn' })).toBe('good');
  });
});
