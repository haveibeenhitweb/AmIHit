import { countries, sectors } from '../src/shared/registry.ts';
import type { Feed, Incident } from '../src/shared/types.ts';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function atom(id: string, title: string, list: Incident[], site: string, updated: string): string {
  const entries = list.slice(0, 40).map((i) => `<entry><id>${esc(`${site}#/incident/${i.id}`)}</id><title>${esc(`[${i.severity}, ${i.confidence}] ${i.title}`)}</title><updated>${i.updated}</updated><link href="${esc(i.sources[0]!.url)}"/><summary>${esc(i.summary)}</summary></entry>`);
  return `<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom"><id>${esc(`${site}feeds/${id}.xml`)}</id><title>${esc(`Am I Hit? ${title}`)}</title><updated>${updated}</updated><author><name>Am I Hit?</name></author><link rel="self" href="${esc(`${site}feeds/${id}.xml`)}"/>${entries.join('')}</feed>\n`;
}

/** Broad feeds only. There is no feed per bank or company, because fetching one would reveal the reader's choice. */
export function atomFeeds(feed: Feed, site: string): Map<string, string> {
  const live = feed.incidents.filter((i) => i.status !== 'withdrawn');
  const out = new Map<string, string>([['all', atom('all', 'everything', live, site, feed.created)]]);
  for (const c of countries) out.set(`country-${c.id.toLowerCase()}`, atom(`country-${c.id.toLowerCase()}`, c.name, live.filter((i) => i.countries.includes(c.id)), site, feed.created));
  for (const s of sectors) out.set(`sector-${s.id}`, atom(`sector-${s.id}`, s.name, live.filter((i) => i.sectors.includes(s.id)), site, feed.created));
  return out;
}
