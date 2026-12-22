import { countries, groups, interests, sectors } from '../shared/registry.ts';
import type { Entity } from '../shared/types.ts';
import type { ListKey } from './store.ts';

export interface Item { id: string; name: string; hint?: string; key: ListKey; find: string }
export const plain = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const fromEntity = (e: Entity): Item => ({ id: e.id, name: e.name, hint: e.ticker, key: 'entities', find: plain([e.name, e.ticker, ...(e.aliases ?? [])].join(' ')) });
const kinds = (list: Entity[]) => [...new Set(list.map((e) => e.kind))].map((k) => ({ title: k, items: list.filter((e) => e.kind === k).map(fromEntity) }));

export const TABS = [
  { id: 'home', name: 'Where I live', parts: [
    { title: 'Local essentials', items: sectors.map((s): Item => ({ id: s.id, name: s.name, key: 'sectors', find: plain(s.name) })) },
    { title: 'Countries', items: countries.map((c): Item => ({ id: c.id, name: c.name, key: 'countries', find: plain(c.terms.concat(c.name).join(' ')) })) }] },
  { id: 'banks', name: 'Banks and payments', parts: kinds(groups.banks) },
  { id: 'accounts', name: 'My accounts', parts: kinds(groups.accounts) },
  { id: 'markets', name: 'Stocks and funds', parts: kinds(groups.markets) },
  { id: 'interests', name: 'Interests', parts: [{ title: 'Topics', items: interests.map((i): Item => ({ id: i.id, name: i.name, hint: i.hint, key: 'interests', find: plain(`${i.name} ${i.hint}`) })) }] },
];
export const everything = TABS.flatMap((t) => t.parts.flatMap((p) => p.items));
/** Names that start with the search come first. */
export function search(q: string, max: number): Item[] {
  const n = plain(q.trim());
  if (!n) return [];
  const score = (i: Item) => (plain(i.name).startsWith(n) ? 0 : i.find.split(' ').some((w) => w.startsWith(n)) ? 1 : 2);
  return everything.filter((i) => i.find.includes(n)).sort((a, b) => score(a) - score(b)).slice(0, max);
}
