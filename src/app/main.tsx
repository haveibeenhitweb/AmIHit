import { render } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useEffect, useRef, useState } from 'preact/hooks';
import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '@fontsource-variable/mona-sans/wdth.css';
import './styles.css';
import { watchCount } from '../shared/match.ts';
import { Check } from './check/Check.tsx';
import { field, startField } from './field.ts';
import { pinnedKeys, startPolling } from './feed.ts';
import { check } from './notify.ts';
import { Alerts } from './pages/Alerts.tsx';
import { Detail } from './pages/Detail.tsx';
import { Incidents } from './pages/Incidents.tsx';
import { Protected } from './pages/Protected.tsx';
import { Sources } from './pages/Sources.tsx';
import { Watch } from './pages/Watch.tsx';
import { feedState, watchlist } from './store.ts';
import { ago, Share } from './ui.tsx';

const Story = lazy(() => import('./story/Story.tsx'));
const parse = () => {
  const [page = '', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { page: page || 'check', arg };
};
const NAV = [['check', 'Check'], ['alerts', 'My alerts'], ['incidents', 'News'], ['watchlist', 'Watchlist'], ['sources', 'Sources'], ['protected', 'How it\u2019s protected']] as const;
/** On a phone these sit in the footer, so the menu never needs scrolling. */
const QUIET = ['sources', 'protected'];

function Notice() {
  const f = feedState.use();
  if (f.kind === 'ready' && f.problem) return <div class="notice notice-bad" role="alert"><strong>{f.problem}.</strong> Showing the last alerts that passed, from {ago(f.feed.created)}. Notifications are paused.</div>;
  if (f.kind === 'ready' && f.expired) return <div class="notice" role="status"><strong>These alerts are out of date.</strong> They were last updated {ago(f.feed.created)}. Newer attacks may be missing.</div>;
  if (f.kind === 'none') return <div class="notice notice-bad" role="alert"><strong>{f.reason}.</strong> No alerts are shown because none could be verified. This page keeps trying every 2 minutes.</div>;
  return null;
}

function App() {
  const [route, setRoute] = useState(parse);
  const n = watchCount(watchlist.use());
  useEffect(() => {
    const go = () => {
      document.documentElement.dataset.moved = '1';
      setRoute(parse());
      scrollTo(0, 0);
    };
    document.documentElement.dataset.page = route.page === 'check' ? 'check' : 'read';
    addEventListener('hashchange', go);
    // The address may have changed before this was listening.
    if (parse().page !== route.page) go();
    return () => removeEventListener('hashchange', go);
  }, [route.page]);
  const { page, arg } = route;
  const canvas = useRef<HTMLCanvasElement>(null);
  const l = field.use();
  useEffect(() => { void startField(canvas.current!); }, []);
  // Behind a page of text the background sits far back.
  useEffect(() => { l?.set(page === 'check' ? { scene: 0, dim: 1 } : { scene: 0, broken: 0, dim: 0.22 }); }, [page, l]);
  return (
    <>
      <canvas ref={canvas} class="lattice" aria-hidden="true" />
      <div class="glow" aria-hidden="true" />
      <a class="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
      <header class="top">
        <a class="brand" href="#/check"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /><path class="lit" d="m21.5 2.5-9.5 9.5" fill="none" stroke-width="2.4" stroke-linecap="round" /><circle class="lit-dot" cx="12" cy="12" r="3.2" /></svg>Am I Hit?</a>
        <nav aria-label="Main">
          {NAV.map(([id, label]) => <a key={id} class={QUIET.includes(id) ? 'wide-only' : undefined} href={`#/${id}`} aria-current={page === id ? 'page' : undefined}>{label}{id === 'watchlist' && n > 0 && <span class="count">{n}</span>}</a>)}
        </nav>
      </header>
      {pinnedKeys.some((k) => k.preview) && <p class="preview-bar">{import.meta.env.VITE_PREVIEW_NOTE || 'Preview build, signed with a temporary key.'}</p>}
      <Notice />
      <main id="main" tabIndex={-1}>
        {page === 'alerts' ? <Alerts /> : page === 'incidents' ? <Incidents /> : page === 'incident' ? <Detail key={arg} id={arg} /> : page === 'watchlist' ? <Watch />
          : page === 'sources' ? <Sources /> : page === 'protected' ? <Protected /> : <><div class="check-wrap"><Check /></div><Suspense fallback={<div class="page" aria-busy="true" />}><Story /></Suspense></>}
      </main>
      <footer class="foot">
        <nav aria-label="More">{NAV.filter(([id]) => QUIET.includes(id)).map(([id, label]) => <a key={id} href={`#/${id}`}>{label}</a>)}<Share /></nav>
        <p>Information, not financial or legal advice. No alert does not mean you are safe.</p>
        <p>Breach data from <a href="https://haveibeenpwned.com" target="_blank" rel="noopener noreferrer">Have I Been Pwned</a>, used under CC BY 4.0. GitHub hosts this site and can see visitors&rsquo; IP addresses.</p>
      </footer>
    </>
  );
}

render(<App />, document.getElementById('app')!);
startPolling(() => check());
setInterval(() => check(), 60_000);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  // Trusted Types: the only script address this page may ever register.
  const tt = (window as unknown as { trustedTypes?: { createPolicy(n: string, r: { createScriptURL(u: string): string }): { createScriptURL(u: string): string } } }).trustedTypes;
  const url = tt ? tt.createPolicy('aih-sw', { createScriptURL: (u) => { if (u !== './sw.js') throw new TypeError('Refused'); return u; } }).createScriptURL('./sw.js') : './sw.js';
  const quiet = () => { /* The site still works without offline support. */ };
  // Some embedded pages refuse even to look at navigator.serviceWorker.
  try { navigator.serviceWorker.register(url).catch(quiet); } catch { quiet(); }
}
