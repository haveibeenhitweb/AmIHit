import { ACTION_LINK, ACTIONS } from '../../shared/actions.ts';
import { reasons } from '../../shared/match.ts';
import { countryName, entityName, sectorName } from '../../shared/registry.ts';
import { feedState, toggle, watchlist } from '../store.ts';
import { CONFIDENCE, day, External, Page, SeverityMark, TYPE } from '../ui.tsx';

export function Detail({ id }: { id: string }) {
  const f = feedState.use();
  const w = watchlist.use();
  if (f.kind !== 'ready') return <Page title="Incident"><p>{f.kind === 'loading' ? 'Checking the feed\u2026' : 'This incident cannot be shown until the feed is verified.'}</p></Page>;
  const i = f.feed.incidents.find((x) => x.id === id);
  if (!i) return <Page title="Incident not found" lead={<p>It may be more than 90 days old, or joined with another report.</p>}><a class="btn" href="#/incidents">See all incidents</a></Page>;
  const why = reasons(i, w);
  return (
    <Page title={i.title} lead={<p>{i.summary}</p>}>
      {i.status && <div class={`notice${i.status === 'withdrawn' ? ' notice-bad' : ''}`}><strong>{i.status === 'withdrawn' ? 'We have withdrawn this item.' : 'We have corrected this item.'}</strong> {i.note}</div>}
      <dl class="facts">
        <div><dt>Severity</dt><dd><SeverityMark s={i.severity} /></dd></div>
        <div><dt>How sure we are</dt><dd>{CONFIDENCE[i.confidence][0]}<small>{CONFIDENCE[i.confidence][1]}</small></dd></div>
        <div><dt>Type</dt><dd>{TYPE[i.type]}</dd></div>
        <div><dt>First seen</dt><dd>{day(i.firstSeen)}</dd></div>
      </dl>
      <div class="split">
        <div>
          <section class="block"><h2>Does this affect me?</h2>
            {why.length ? <ul class="plain">{why.map((r) => <li key={r} class="why-me">{r}</li>)}</ul> : <p>It does not match your watchlist.{i.entities.length > 0 && ' Tap a name to follow it.'}</p>}
            {i.entities.length > 0 && <div class="chips">{i.entities.map((e) => <button key={e} class="chip" aria-pressed={w.entities.includes(e)} onClick={() => toggle('entities', e)}>{entityName(e)}</button>)}</div>}
            {(i.countries.length > 0 || i.sectors.length > 0) && <p class="small">Also tagged: {[...i.countries.map(countryName), ...i.sectors.map(sectorName)].join(', ')}</p>}
          </section>
          <section class="block"><h2>What to do now</h2>
            <p class="small">If you use it or have an account there:</p>
            <ol class="steps">{i.actions.map((a) => ACTIONS[a] && <li key={a}><span>{ACTIONS[a]}{ACTION_LINK[a] && <> <External href={ACTION_LINK[a][1]}>{ACTION_LINK[a][0]}</External></>}</span></li>)}</ol>
          </section>
          {i.ripple && <section class="block"><h2>Who else is hit</h2>
            <p>Reports link these organisations to {entityName(i.ripple.supplier)}:</p>
            <ul class="ripple">{i.ripple.affected.map((a) => <li key={a.entity}><span>{entityName(a.entity)}</span> <External href={a.url}>Source</External></li>)}</ul>
          </section>}
        </div>
        <div>
          <section class="panel"><h2>Sources</h2>
            <ul class="timeline">{i.sources.map((s) => <li key={s.url}><time dateTime={s.at}>{day(s.at)}</time><External href={s.url}>{s.title}</External><small>{s.name}</small></li>)}</ul>
          </section>
          <section class="panel"><h2>Why {i.severity}</h2><ul class="dots">{i.why.map((r) => <li key={r}>{r}</li>)}</ul></section>
        </div>
      </div>
    </Page>
  );
}
