import { atLeast, reasons, type Watchlist } from '../shared/match.ts';
import type { Incident } from '../shared/types.ts';
import { feedState, read, settings, watchlist, write, type Settings } from './store.ts';

interface Seen { ids: string[]; started: boolean; lastDaily: string; pending: string[] }
const KEY = 'aih.seen';
const blank: Seen = { ids: [], started: false, lastDaily: '', pending: [] };

export const inQuiet = (s: Settings, hour: number): boolean =>
  s.quiet && s.quietFrom !== s.quietTo && (s.quietFrom < s.quietTo ? hour >= s.quietFrom && hour < s.quietTo : hour >= s.quietFrom || hour < s.quietTo);

export interface Plan { show: Incident[]; summary: number; seen: Seen }

/** Decides what to show. Held alerts wait for the end of quiet hours or for the daily summary. */
export function plan(list: Incident[], w: Watchlist, s: Settings, seen: Seen, now: Date): Plan {
  const mine = list.filter((i) => i.status !== 'withdrawn' && atLeast(i.severity, s.min) && reasons(i, w).length);
  const ids = list.map((i) => i.id);
  // The first check, and any check with alerts off, sets a baseline and stays silent.
  if (!seen.started || !s.notify) return { show: [], summary: 0, seen: { ids, started: true, lastDaily: seen.lastDaily, pending: [] } };
  const known = new Set(seen.ids);
  const pending = [...new Set([...seen.pending, ...mine.filter((i) => !known.has(i.id)).map((i) => i.id)])].filter((id) => mine.some((i) => i.id === id));
  const next: Seen = { ...seen, ids };
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (inQuiet(s, now.getHours())) return { show: [], summary: 0, seen: { ...next, pending } };
  if (s.mode === 'daily') {
    if (now.getHours() < s.dailyAt || seen.lastDaily === today) return { show: [], summary: 0, seen: { ...next, pending } };
    return { show: [], summary: pending.length, seen: { ...next, pending: [], lastDaily: today } };
  }
  const show = mine.filter((i) => pending.includes(i.id));
  return show.length > 3 ? { show: [], summary: show.length, seen: { ...next, pending: [] } } : { show, summary: 0, seen: { ...next, pending: [] } };
}

async function send(title: string, body: string, data: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  const opts = { body, data, tag: data, icon: './icon-192.png' };
  if (reg) await reg.showNotification(title, opts);
  else new Notification(title, opts);
}

export function check(now = new Date()): void {
  const f = feedState.get();
  if (f.kind !== 'ready' || f.problem || f.expired) return;
  const w = watchlist.get();
  const p = plan(f.feed.incidents, w, settings.get(), read(KEY, blank), now);
  write(KEY, p.seen);
  for (const i of p.show) void send(i.title, `${reasons(i, w)[0]}. ${i.severity[0]!.toUpperCase()}${i.severity.slice(1)}, ${i.confidence}.`, i.id);
  if (p.summary) void send(`${p.summary} new alert${p.summary === 1 ? '' : 's'} for you`, 'Open the site to read them.', 'summary');
}

export type Permission = 'on' | 'blocked' | 'dismissed' | 'install-first' | 'unsupported';
export async function turnOn(): Promise<Permission> {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!('Notification' in window)) return ios ? 'install-first' : 'unsupported';
  const p = await Notification.requestPermission();
  if (p !== 'granted') return p === 'denied' ? 'blocked' : 'dismissed';
  settings.set({ ...settings.get(), notify: true });
  check();
  return 'on';
}
