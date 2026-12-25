import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ACTIONS } from '../../shared/actions.ts';
import { atLeast, reasons, watchCount } from '../../shared/match.ts';
import type { Incident } from '../../shared/types.ts';
import { verdict, type Level } from '../../shared/verdict.ts';
import { field, setMood } from '../field.ts';
import { everything, plain, search, type Item } from '../items.ts';
import { feedState, toggle, watchlist } from '../store.ts';
import { ago, SeverityMark } from '../ui.tsx';
import { Word } from './Word.tsx';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SCAN_MS = 2400;
const POPULAR = ['GB', 'US', 'account:google', 'account:whatsapp', 'account:instagram', 'account:amazon', 'account:netflix', 'account:steam', 'bank:paypal', 'bank:revolut', 'account:spotify', 'market:coinbase'];
const popular = POPULAR.map((id) => everything.find((i) => i.id === id)).filter((i): i is Item => !!i);
const byId = new Map(everything.map((i) => [i.key + i.id, i]));

export const SAY: Record<Level, string> = { good: 'You\u2019re good', near: 'Near miss', hit: 'Hit' };
type Phase = 'pick' | 'scan' | 'done';
/** Stays answered while you look at other pages. Opening the site again with a saved list checks again by itself. */
let phaseNow: Phase = 'pick';
let ranOnce = false;

function Picker({ onCheck, blocked }: { onCheck: () => void; blocked: string }) {
  const w = watchlist.use();
  const [q, setQ] = useState('');
  const [nudge, setNudge] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const n = watchCount(w);
  const text = q.trim().replace(/\s+/g, ' ');
  const found = search(q, 6);
  const mine = (['entities', 'countries', 'sectors', 'interests', 'keywords'] as const).flatMap((k) => w[k].map((id) => byId.get(k + id) ?? { id, name: id, key: k, find: '' }));
  const add = (i: Item) => { toggle(i.key, i.id, true); setQ(''); setNudge(''); };
  const addWord = () => { if (text.length >= 2) toggle('keywords', text.slice(0, 60), true); setQ(''); setNudge(''); };
  /** Typed text counts, even if its suggestion was never tapped. Only asks when it could mean several things. */
  const press = () => {
    const ask = (m: string) => { setNudge(m); input.current?.focus(); };
    if (text) {
      const t = plain(text);
      const starts = found.filter((i) => ` ${i.find}`.includes(` ${t}`));
      const one = found.find((i) => plain(i.name) === t) ?? (starts.length === 1 ? starts[0] : undefined);
      if (one) add(one);
      else if (found.length) return ask('Which one do you mean? Tap it below.');
      else if (text.length >= 2) addWord();
      else return ask('Type a little more, so there is something to check.');
    } else if (!n) return ask('Add at least one thing first, so there is something to check.');
    onCheck();
  };
  return (
    <div class="picker">
      <label for="add">Add a bank, app, company, fund or country</label>
      <div class="ask">
        <input id="add" ref={input} type="search" value={q} placeholder="Try Monzo, Steam or France" autocomplete="off" maxLength={60} onInput={(e) => { setQ(e.currentTarget.value); setNudge(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { if (found[0]) add(found[0]); else if (text) addWord(); else if (n && !blocked) onCheck(); } }} />
        <button class="btn btn-main go" disabled={!!blocked} onClick={press}>Am I hit?</button>
      </div>
      {nudge && <p role="alert" class="nudge">{nudge}</p>}
      <div class="chips" aria-label={text ? 'Matches' : 'Your list'} role="group">
        {text ? <>{found.map((i) => <button key={i.key + i.id} class="chip" onClick={() => add(i)}><span aria-hidden="true">+</span>{i.name}</button>)}
          {!found.length && text.length >= 2 && <button class="chip" onClick={addWord}><span aria-hidden="true">+</span>Watch for the word {'\u201c'}{text}{'\u201d'}</button>}</>
          : <>{mine.slice(0, 14).map((i) => <button key={i.key + i.id} class="chip" aria-pressed="true" onClick={() => toggle(i.key, i.id, false)}>{i.name}<span aria-hidden="true">&times;</span></button>)}
            {n > 14 && <a class="chip" href="#/watchlist">{n - 14} more</a>}
            {popular.filter((i) => !w[i.key].includes(i.id)).slice(0, Math.max(0, 10 - n)).map((i) => <button key={i.key + i.id} class="chip" aria-pressed="false" onClick={() => add(i)}>{i.name}</button>)}</>}
      </div>
      <p class="small">{blocked || <>Your list stays on this device. <a href="#/watchlist">Browse everything you can add</a></>}</p>
    </div>
  );
}

/** Runs through the real reports. The match shown beside each one is the same check used for the answer. */
function Scan({ list, onDone }: { list: Incident[]; onDone: () => void }) {
  const w = watchlist.use();
  const matched = useMemo(() => list.map((i) => reasons(i, w)[0] ?? ''), []);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = requestAnimationFrame(function step(t) {
      const p = Math.min(1, Math.max(0, (t - start) / SCAN_MS));
      setAt(Math.round(p * p * (3 - 2 * p) * list.length));
      if (p < 1) raf = requestAnimationFrame(step); else onDone();
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  const caught = matched.slice(0, at).filter(Boolean).length;
  return (
    <div class="scan">
      <p class="sr" role="status">Checking {list.length} reports</p>
      <div aria-hidden="true">
        <p class="scan-n">{String(at).padStart(3, '0')}<small>of {list.length} reports read</small></p>
        <ol class="reel">{list.slice(Math.max(0, at - 5), Math.max(1, at)).map((i, n) => { const k = Math.max(0, at - 5) + n; return <li key={i.id} class={matched[k] ? 'caught' : ''}><span>{i.title}</span></li>; })}</ol>
        <p class="scan-c">{caught} on your list</p>
      </div>
      <button class="link" onClick={onDone}>Skip</button>
    </div>
  );
}

const andMore = (names: string[]) => { const u = [...new Set(names)]; return u.length > 3 ? `${u.slice(0, 3).join(', ')} and ${u.length - 3} more` : u.length > 1 ? `${u.slice(0, -1).join(', ')} and ${u.at(-1)}` : u[0] ?? ''; };

export function Check() {
  const f = feedState.use();
  const w = watchlist.use();
  const [phase, setPhaseState] = useState<Phase>(phaseNow);
  const setPhase = (p: Phase) => { phaseNow = p; setPhaseState(p); };
  const head = useRef<HTMLHeadingElement>(null);
  const feed = f.kind === 'ready' ? f.feed : null;
  const list = useMemo(() => feed?.incidents.filter((i) => i.status !== 'withdrawn') ?? [], [feed?.seq]);
  const v = useMemo(() => verdict(list, w), [list, w]);
  const n = watchCount(w);
  const latest = list.find((i) => atLeast(i.severity, 'high') && i.type !== 'exploited-flaw');
  // An old or unverified copy may be missing the attack that matters, so it can warn but never clear anyone.
  const stale = f.kind === 'ready' && (f.expired || !!f.problem);
  const unsure = stale && v.level !== 'hit';
  const blocked = f.kind === 'loading' ? 'Checking the feed\u2026' : f.kind === 'none' ? 'We cannot check anything until the feed is verified.' : '';

  const start = () => { ranOnce = true; scrollTo({ top: 0 }); setPhase(still() ? 'done' : 'scan'); };
  useEffect(() => { document.title = 'Am I Hit?'; }, []);
  useEffect(() => { if (feed && n && !ranOnce) start(); }, [!!feed]);
  useEffect(() => { if (phase === 'done' && !n) setPhase('pick'); }, [n]);
  useEffect(() => {
    setMood(phase === 'scan' ? 'scan' : phase === 'done' && !unsure ? v.level : 'idle');
    if (phase === 'done') head.current?.focus({ preventScroll: true });
  }, [phase, v.level, unsure]);
  useEffect(() => { field.get()?.set({ scene: 0, dim: 1 }); }, []);

  if (phase === 'scan') return <section class="check is-scan"><Scan list={list} onDone={() => setPhase('done')} /></section>;
  if (phase === 'done' && n) {
    const show = v.level === 'hit' ? v.hits : v.near;
    const names = andMore(v.hits.map((i) => (reasons(i, { ...w, countries: [], sectors: [], interests: [] })[0] ?? '').replace(/^You follow |^Matches your keyword /, '')));
    return (
      <section class={`check is-done is-${unsure ? 'unsure' : v.level}`}>
        <h1 ref={head} tabIndex={-1}>{unsure ? <Word text="Can’t say yet" /> : <Word key={v.level} text={SAY[v.level]} />}</h1>
        <p class="lead">{unsure ? 'The reports on this device are out of date or could not be verified, so a newer attack may be missing.'
          : v.level === 'hit' ? <>In the last 30 days there {v.hits.length === 1 ? 'was a report of an attack' : `were ${v.hits.length} reports of attacks`} involving <strong>{names}</strong>. Your own data may not be affected, but act as if it is.</>
          : v.level === 'near' && !w.entities.length && !w.keywords.length ? <>{v.near.length === 1 ? 'One report touches' : `${v.near.length} reports touch`} the places or topics on your list. Add your bank and the apps you use to find out if any of them was attacked.</>
          : v.level === 'near' ? <>No confirmed attack on anything you named in the last 30 days. {v.near.length === 1 ? 'One report comes' : `${v.near.length} reports come`} close, such as a scam using a name you know, a flaw to update or an older attack.</>
          : <>None of the {list.length} reports from the last 90 days match your list. That is not proof your accounts are safe, so check back or turn on alerts.</>}</p>
        <p class="small">Checked: {andMore((['entities', 'keywords', 'countries', 'sectors', 'interests'] as const).flatMap((k) => w[k].map((id) => byId.get(k + id)?.name ?? id)))}</p>
        {show.length > 0 && <ul class="cards">{show.slice(0, 3).map((i) => <li key={i.id}><a href={`#/incident/${i.id}`}>
          <span class="card-top"><SeverityMark s={i.severity} /><time dateTime={i.updated}>{ago(i.updated)}</time></span>
          <strong>{i.title}</strong><span class="why-me">{reasons(i, w)[0]}</span>
          {ACTIONS[i.actions[0] ?? ''] && <span class="card-do">{ACTIONS[i.actions[0]!]}</span>}</a></li>)}</ul>}
        <div class="btns"><a class="btn btn-main" href="#/alerts">{show.length > 3 ? `See all ${v.hits.length + v.near.length} matches` : v.level === 'good' ? 'Turn on alerts' : 'Open my alerts'}</a>
          <button class="btn" onClick={() => setPhase('pick')}>Change my list</button><button class="btn" onClick={start}>Check again</button></div>
      </section>
    );
  }
  return (
    <section class="check is-pick">
      <h1><Word text="Am I hit?" /></h1>
      <p class="lead">Find out if a recent cyber attack touched the things you use. Free, with no account.</p>
      <Picker onCheck={start} blocked={blocked} />
      <p class="live" role="status">{f.kind === 'ready' ? <><span class="dot" />Feed verified, checked {ago(f.checked)}</> : f.kind === 'loading' ? 'Checking the feed\u2026' : `${f.reason}.`}</p>
      {latest && <p class="latest"><span>Latest, {ago(latest.updated)}</span> <a href={`#/incident/${latest.id}`}>{latest.title}</a></p>}
    </section>
  );
}
