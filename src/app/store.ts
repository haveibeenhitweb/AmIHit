import { useEffect, useState } from 'preact/hooks';
import { emptyWatchlist, type Watchlist } from '../shared/match.ts';
import type { Feed, Severity } from '../shared/types.ts';

export function createStore<T>(initial: T) {
  let value = initial;
  const subs = new Set<(v: T) => void>();
  return {
    get: () => value,
    set(next: T) { value = next; for (const f of subs) f(value); },
    subscribe(f: (v: T) => void) { subs.add(f); return () => { subs.delete(f); }; },
    use(): T {
      const [v, set] = useState(value);
      useEffect(() => { set(value); return this.subscribe(set); }, []);
      return v;
    },
  };
}

export const read = <T>(key: string, fallback: T): T => {
  try { const s = localStorage.getItem(key); return s ? { ...fallback, ...(JSON.parse(s) as T) } : fallback; } catch { return fallback; }
};
export const write = (key: string, v: unknown): void => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* Private windows may refuse storage. */ } };

const strings = (v: unknown, max = 600): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= 90))].slice(0, max) : []);
export function toWatchlist(v: unknown): Watchlist {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  return { countries: strings(o.countries), sectors: strings(o.sectors), entities: strings(o.entities), interests: strings(o.interests), keywords: strings(o.keywords, 40) };
}

export interface Settings { notify: boolean; min: Severity; mode: 'each' | 'daily'; dailyAt: number; quiet: boolean; quietFrom: number; quietTo: number }
export const defaultSettings: Settings = { notify: false, min: 'medium', mode: 'each', dailyAt: 9, quiet: false, quietFrom: 22, quietTo: 7 };

export const watchlist = createStore<Watchlist>(toWatchlist(read('aih.watch', emptyWatchlist())));
watchlist.subscribe((w) => write('aih.watch', w));
export const settings = createStore<Settings>(read('aih.settings', defaultSettings));
settings.subscribe((s) => write('aih.settings', s));

export type ListKey = Exclude<keyof Watchlist, never>;
export function toggle(key: ListKey, id: string, on?: boolean): void {
  const w = watchlist.get();
  const has = w[key].includes(id);
  const want = on ?? !has;
  if (want !== has) watchlist.set({ ...w, [key]: want ? [...w[key], id] : w[key].filter((x) => x !== id) });
}
export function addMany(add: Partial<Watchlist>): void {
  const w = watchlist.get();
  const join = (k: ListKey) => [...new Set([...w[k], ...(add[k] ?? [])])];
  watchlist.set({ countries: join('countries'), sectors: join('sectors'), entities: join('entities'), interests: join('interests'), keywords: join('keywords') });
}

export type FeedState =
  | { kind: 'loading' }
  | { kind: 'none'; reason: string }
  /** `problem` is set when we are showing the last good copy because a newer one failed its check. */
  | { kind: 'ready'; feed: Feed; checked: number; expired: boolean; offline: boolean; problem?: string };
export const feedState = createStore<FeedState>({ kind: 'loading' });
