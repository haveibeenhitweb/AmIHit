import { useState } from 'preact/hooks';
import { atLeast } from '../../shared/match.ts';
import { countryName, entityName } from '../../shared/registry.ts';
import { SEVERITIES, type IncidentType, type Severity } from '../../shared/types.ts';
import { feedState } from '../store.ts';
import { IncidentRow, Page } from '../ui.tsx';

/** Software flaws outnumber everything else, so they get their own tab. */
const FLAWS: IncidentType[] = ['exploited-flaw', 'advisory'];
const VIEWS: [string, string, (t: IncidentType) => boolean][] = [
  ['attacks', 'Attacks', (t) => !FLAWS.includes(t)],
  ['flaws', 'Software flaws', (t) => FLAWS.includes(t)],
  ['all', 'All', () => true],
];

export function Incidents() {
  const f = feedState.use();
  const [q, setQ] = useState('');
  const [view, setView] = useState('attacks');
  const [min, setMin] = useState<Severity>('low');
  const [n, setN] = useState(40);
  const all = f.kind === 'ready' ? f.feed.incidents : [];
  const needle = q.trim().toLowerCase();
  const match = all.filter((i) => atLeast(i.severity, min)
    && (!needle || `${i.title} ${i.summary} ${i.entities.map(entityName).join(' ')} ${i.countries.map(countryName).join(' ')}`.toLowerCase().includes(needle)));
  const fits = VIEWS.find(([id]) => id === view)![2];
  const list = match.filter((i) => fits(i.type));
  return (
    <Page title="Cyber attack news" lead={<p>What our sources reported in the last 90 days, newest first.</p>}>
      <div class="filters">
        <label>Search<input type="search" value={q} onInput={(e) => { setQ(e.currentTarget.value); setN(40); }} /></label>
        <label>Severity<select value={min} onChange={(e) => { setMin(e.currentTarget.value as Severity); setN(40); }}>{SEVERITIES.map((s) => <option key={s} value={s}>{s === 'low' ? 'Any' : s === 'critical' ? 'Critical only' : `${s[0]!.toUpperCase()}${s.slice(1)} and above`}</option>)}</select></label>
      </div>
      <div class="tabs" role="group" aria-label="Show">{VIEWS.map(([id, name, f]) => <button key={id} aria-pressed={view === id} onClick={() => { setView(id); setN(40); }}>{name}<span class="count">{match.filter((i) => f(i.type)).length}</span></button>)}</div>
      <p role="status" class="small">{f.kind === 'loading' ? 'Checking the feed\u2026' : list.length ? `${list.length} report${list.length === 1 ? '' : 's'}` : 'Nothing here matches. Try another tab or fewer filters.'}</p>
      {list.slice(0, n).map((i) => <IncidentRow key={i.id} i={i} level={2} />)}
      {list.length > n && <button class="btn" onClick={() => setN(n + 40)}>Show more</button>}
    </Page>
  );
}
