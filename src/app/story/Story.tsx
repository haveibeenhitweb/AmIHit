import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { checkBytes, type CheckResult } from '../../shared/trust.ts';
import { FEED_PURPOSE, SEVERITIES, type Feed, type Incident } from '../../shared/types.ts';
import { lastGood, pinnedKeys } from '../feed.ts';
import { DeleteAll } from '../pages/Watch.tsx';
import type { Level } from '../../shared/verdict.ts';
import { SAY } from '../check/Check.tsx';
import { field, showMood } from '../field.ts';
import { feedState } from '../store.ts';
import { TYPE } from '../ui.tsx';

gsap.registerPlugin(ScrollTrigger);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const frac = (id: string, at: number) => parseInt(id.slice(at, at + 4), 16) / 65535 || 0;

/** Columns by type when there is enough variety, otherwise by severity. */
function sortNoise(list: Incident[], per: number): { name: string; items: Incident[] }[] {
  const group = (key: (i: Incident) => string) => {
    const m = new Map<string, Incident[]>();
    for (const i of list) m.set(key(i), [...(m.get(key(i)) ?? []), i]);
    return [...m].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
  };
  const byType = group((i) => TYPE[i.type]);
  const cols = byType.length >= 3 ? byType : group((i) => i.severity).sort((a, b) => SEVERITIES.indexOf(b[0] as never) - SEVERITIES.indexOf(a[0] as never)).map(([k, v]) => [`${k[0]!.toUpperCase()}${k.slice(1)}`, v] as [string, Incident[]]);
  return cols.map(([name, items]) => ({ name, items: items.slice(0, per) }));
}

function Tamper({ feed, onState }: { feed: Feed; onState: (broken: boolean) => void }) {
  const first = feed.incidents.find((i) => i.title.length < 90) ?? feed.incidents[0]!;
  const [text, setText] = useState(first.title);
  const [r, setR] = useState<CheckResult | null>(null);
  useEffect(() => setText(first.title), [first.id]);
  useEffect(() => {
    const id = setTimeout(() => {
      if (!lastGood) return;
      // Put the edited headline into a copy of the real feed and run the same check every update goes through.
      const raw = new TextDecoder().decode(lastGood.bytes);
      const copy = raw.replace(JSON.stringify(first.title), () => JSON.stringify(text));
      const result = checkBytes(new TextEncoder().encode(copy), FEED_PURPOSE, lastGood.sig, pinnedKeys);
      setR(result);
      onState(!result.ok);
    }, 120);
    return () => clearTimeout(id);
  }, [text, first.id]);
  const line = (name: string, ok?: boolean) => <li class={ok ? 'pass' : 'fail'}><span class="mono">{name}</span><strong>{r ? (ok ? 'Pass' : 'Fail') : '\u2026'}</strong></li>;
  const edited = text !== first.title;
  return (
    <div class="tamper">
      <label for="fake">A real headline from the feed. Change any character.</label>
      <textarea id="fake" rows={3} value={text} maxLength={200} spellcheck={false} onInput={(e) => setText(e.currentTarget.value)} />
      <ul class="checks">{line('ML-DSA-65', r?.mldsa65)}{line('Ed25519', r?.ed25519)}</ul>
      <p role="status" class="verdict">{!r ? 'Checking\u2026' : r.ok ? 'Genuine. Your browser would show this feed.' : 'Altered. Your browser would throw this feed away and keep the last good one.'}</p>
      <button class="btn" onClick={() => setText(edited ? first.title : `${first.title.slice(0, -1)}${first.title.endsWith('e') ? 'a' : 'e'}`)}>{edited ? 'Put it back' : 'Change one character for me'}</button>
    </div>
  );
}

const ANSWERS: [Level, string][] = [
  ['good', 'Nothing on your list appears in the last 90 days of reports.'],
  ['near', 'Something came close: an attack in your country, an older one, a scam using a name you know, or a flaw that an update fixes.'],
  ['hit', 'Something you named was attacked in the last 30 days. You get the steps to take, most urgent first.'],
];

/** The page below the check. Scrolling moves the background from one arrangement to the next. */
export default function Story() {
  const f = feedState.use();
  const l = field.use();
  const root = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(!reduced());
  const [answer, setAnswer] = useState(0);
  const feed = f.kind === 'ready' ? f.feed : null;
  const list = feed?.incidents.filter((i) => i.status !== 'withdrawn') ?? [];
  const cols = useMemo(() => sortNoise(list, innerWidth < 720 ? 2 : 5), [feed?.seq]);
  const inAnswers = useRef(false);
  const pick = (n: number) => { setAnswer(n); showMood(ANSWERS[n]![0]); };

  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => setMoving(!mq.matches);
    mq.addEventListener('change', on);
    return () => { mq.removeEventListener('change', on); showMood(); field.get()?.set({ scene: 0, broken: 0 }); };
  }, []);
  useEffect(() => {
    l?.ripples(list.slice(0, 5).map((i) => ({ u: 0.12 + frac(i.id, 0) * 0.76, v: 0.05 + frac(i.id, 4) * 0.45, strength: i.severity === 'critical' ? 1 : i.severity === 'high' ? 0.85 : 0.6 })));
    l?.set({ columns: Math.max(2, cols.length) });
  }, [l, feed?.seq]);

  useEffect(() => {
    const el = root.current!;
    const scenes = [...el.querySelectorAll<HTMLElement>('.scene')];
    if (!moving) {
      // Still pictures: no scrubbing, just the finished arrangement for whichever scene is in view.
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) l?.set({ scene: Number((e.target as HTMLElement).dataset.scene) }); }, { rootMargin: '-50% 0px -50% 0px' });
      scenes.forEach((s) => io.observe(s));
      return () => io.disconnect();
    }
    const ctx = gsap.context(() => {
      scenes.forEach((s) => {
        const n = Number(s.dataset.scene);
        if (n) ScrollTrigger.create({ trigger: s, start: 'top 85%', end: 'top 5%', onUpdate: (t) => l?.set({ scene: n - 1 + t.progress }) });
      });
      let last = -1;
      ScrollTrigger.create({ trigger: '.scene-answers', start: 'top 45%', end: 'bottom 70%',
        onToggle: (t) => { inAnswers.current = t.isActive; last = -1; if (!t.isActive) showMood(); },
        onUpdate: (t) => { const n = Math.min(2, Math.floor(t.progress * 3)); if (t.isActive && n !== last) { last = n; pick(n); } } });
      const cards = gsap.utils.toArray<HTMLElement>('.noise li');
      const grid = el.querySelector('.noise');
      if (grid && cards.length) {
        const tl = gsap.timeline({ scrollTrigger: { trigger: '.scene-noise', start: 'top 70%', end: 'bottom bottom', scrub: 0.6 } });
        cards.forEach((c, n) => {
          const r = c.dataset.r!;
          const box = c.getBoundingClientRect();
          const area = grid.getBoundingClientRect();
          // Scatter evenly over the screen, wherever the card ends up.
          const x = (0.08 + frac(r, 0) * 0.84) * innerWidth - (box.left + box.width / 2);
          const y = (frac(r, 4) * 1.1 - 0.45) * innerHeight * 0.8 - (box.top - area.top);
          tl.from(c, { x, y, rotation: (frac(r, 8) - 0.5) * 12, opacity: 0.6, duration: 1, ease: 'power2.inOut' }, 0.12 + (n % 7) * 0.05);
        });
        tl.from('.noise h3', { opacity: 0, y: 12, duration: 0.3, stagger: 0.05 }, 0.95);
      }
      gsap.from('.nothing', { opacity: 0, scale: 0.94, ease: 'none', scrollTrigger: { trigger: '.scene-empty', start: 'top 70%', end: 'top 15%', scrub: 0.5 } });
    }, el);
    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [moving, feed?.seq, l]);

  // The check above grows and shrinks as it answers, which moves every scroll position below it.
  useEffect(() => { const ro = new ResizeObserver(() => ScrollTrigger.refresh()); const c = document.querySelector('.check-wrap'); if (c) ro.observe(c); return () => ro.disconnect(); }, []);

  return (
    <div class={`story${moving ? '' : ' is-still'}`} ref={root}>
      <section class="scene scene-answers" data-scene="0"><div class="hold">
        <h2>Three possible answers.</h2>
        <div class="answers" onMouseLeave={() => { if (!inAnswers.current) showMood(); }}>{ANSWERS.map(([id, what], n) => <button key={id} class={`answer answer-${id}`} aria-pressed={answer === n} onClick={() => pick(n)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') pick(n); }}><span>{SAY[id]}</span><small>{what}</small></button>)}</div>
      </div></section>

      {feed && list.length > 0 && <>
        <section class="scene scene-noise" data-scene="1"><div class="hold">
          <h2>{list.length} reports in 90 days. Most are not about you.</h2>
          <div class={`noise cols-${cols.length}`}>{cols.map((c) => <div key={c.name}><h3>{c.name}</h3><ul>{c.items.map((i) => <li key={i.id} data-r={i.id}><a href={`#/incident/${i.id}`}>{i.title}</a></li>)}</ul></div>)}</div>
        </div></section>

        <section class="scene scene-fake" data-scene="2"><div class="hold">
          <div><h2>Now try to fake one.</h2>
            <p class="lead">Every update carries two signatures, one of them built to withstand quantum computers. Change a single character and both stop matching.</p></div>
          <Tamper feed={feed} onState={(b) => field.get()?.set({ broken: b ? 1 : 0 })} />
        </div></section>
      </>}

      <section class="scene scene-empty" data-scene="3"><div class="hold">
        <h2 class="small-h">What we know about you</h2>
        <p class="nothing">Nothing.</p>
        <p class="lead">This device keeps your list, your alert settings, which alerts you have seen, and the last verified feed. We cannot read any of it. GitHub hosts the site and sees your IP address, as any web host does.</p>
        <DeleteAll />
        <p><a href="#/protected">How this is protected, and where it stops</a></p>
      </div></section>
    </div>
  );
}
