import { useState } from 'preact/hooks';
import { atLeast } from '../../shared/match.ts';
import { countryName, entityName } from '../../shared/registry.ts';
import { INCIDENT_TYPES, SEVERITIES, type IncidentType, type Severity } from '../../shared/types.ts';
import { feedState } from '../store.ts';
import { IncidentRow, Page, TYPE } from '../ui.tsx';

export function Incidents() {
  const f = feedState.use();
  const [q, setQ] = useState('');
  const [type, setType] = useState<IncidentType | ''>('');
  const [min, setMin] = useState<Severity>('low');
  const [n, setN] = useState(40);
  const all = f.kind === 'ready' ? f.feed.incidents : [];
  const needle = q.trim().toLowerCase();
  const list = all.filter((i) => (!type || i.type === type) && atLeast(i.severity, min)
    && (!needle || `${i.title} ${i.summary} ${i.entities.map(entityName).join(' ')} ${i.countries.map(countryName).join(' ')}`.toLowerCase().includes(needle)));
  const types = INCIDENT_TYPES.filter((t) => all.some((i) => i.type === t));
  return (
    <Page title="All incidents" lead={<p>Everything our sources have reported in the last 90 days.</p>}>
      <div class="filters">
        <label>Search<input type="search" value={q} onInput={(e) => { setQ(e.currentTarget.value); setN(40); }} /></label>
        <label>Type<select value={type} onChange={(e) => { setType(e.currentTarget.value as IncidentType | ''); setN(40); }}><option value="">All types</option>{types.map((t) => <option key={t} value={t}>{TYPE[t]}</option>)}</select></label>
        <label>Severity<select value={min} onChange={(e) => { setMin(e.currentTarget.value as Severity); setN(40); }}>{SEVERITIES.map((s) => <option key={s} value={s}>{s === 'low' ? 'Any' : s === 'critical' ? 'Critical only' : `${s[0]!.toUpperCase()}${s.slice(1)} and above`}</option>)}</select></label>
      </div>
      <p role="status" class="small">{f.kind === 'loading' ? 'Checking the feed\u2026' : `${list.length} incident${list.length === 1 ? '' : 's'}`}</p>
      {list.slice(0, n).map((i) => <IncidentRow key={i.id} i={i} level={2} />)}
      {list.length > n && <button class="btn" onClick={() => setN(n + 40)}>Show more</button>}
    </Page>
  );
}
