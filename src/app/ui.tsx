import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { reasons } from '../shared/match.ts';
import type { Confidence, Incident, IncidentType, Severity } from '../shared/types.ts';
import { watchlist } from './store.ts';

export const TYPE: Record<IncidentType, string> = {
  ransomware: 'Ransomware', 'data-breach': 'Data leak', 'exploited-flaw': 'Flaw under attack', 'supply-chain': 'Supplier attack', outage: 'Cyber attack',
  scam: 'Scam', malware: 'Malware', espionage: 'Spying', advisory: 'Warning',
};
export const CONFIDENCE: Record<Confidence, [string, string]> = {
  official: ['Official', 'A government agency, regulator or the organisation itself says so.'],
  reported: ['Reported', 'Credible press or researchers report it.'],
  claimed: ['Claimed', 'Only the attacker or an unconfirmed report says so.'],
};
const SHAPE: Record<Severity, preact.JSX.Element> = {
  low: <circle cx="8" cy="8" r="5.2" fill="none" stroke="currentColor" stroke-width="1.8" />,
  medium: <path d="M8 1.8 14.2 8 8 14.2 1.8 8z" fill="none" stroke="currentColor" stroke-width="1.8" />,
  high: <path d="M8 1.6 15 14H1z" fill="currentColor" />,
  critical: <path d="M4.9 1h6.2L15 4.9v6.2L11.1 15H4.9L1 11.1V4.9z" fill="currentColor" />,
};
export const SeverityMark = ({ s }: { s: Severity }) => (
  <span class={`sev sev-${s}`}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">{SHAPE[s]}</svg>{s[0]!.toUpperCase() + s.slice(1)}</span>
);

const rel = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' });
export function ago(t: string | number): string {
  const m = Math.round(((typeof t === 'string' ? Date.parse(t) : t) - Date.now()) / 60_000);
  if (Math.abs(m) < 1) return 'just now';
  if (Math.abs(m) < 60) return rel.format(m, 'minute');
  if (Math.abs(m) < 1440) return rel.format(Math.round(m / 60), 'hour');
  return rel.format(Math.round(m / 1440), 'day');
}
export const day = (t: string) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function IncidentRow({ i, mine, level = 3 }: { i: Incident; mine?: boolean; level?: 2 | 3 }) {
  const w = watchlist.use();
  const why = reasons(i, w);
  const H = `h${level}` as 'h3';
  return (
    <article class={`row row-${i.severity}${i.status === 'withdrawn' ? ' is-withdrawn' : ''}`}>
      <div class="row-side"><SeverityMark s={i.severity} /><time dateTime={i.updated}>{ago(i.updated)}</time></div>
      <div class="row-main">
        <H class="row-title"><a href={`#/incident/${i.id}`}>{i.title}</a></H>
        {(mine || why.length > 0) && why.length > 0 && <p class="why-me">{why.slice(0, 2).join('. ')}{why.length > 2 ? `, and ${why.length - 2} more` : ''}</p>}
        <p class="meta">{i.status && <strong>{i.status === 'withdrawn' ? 'Withdrawn. ' : 'Corrected. '}</strong>}{TYPE[i.type]}. {CONFIDENCE[i.confidence][0]}, from {i.sources[0]!.name}{i.sources.length > 1 ? ` and ${i.sources.length - 1} more` : ''}</p>
      </div>
    </article>
  );
}

export function Page({ title, lead, children }: { title: string; lead?: ComponentChildren; children: ComponentChildren }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { document.title = `${title} | Am I Hit?`; }, [title]);
  useEffect(() => { if (document.documentElement.dataset.moved) h.current?.focus({ preventScroll: true }); }, []);
  return <div class="page"><header class="page-head"><h1 ref={h} tabIndex={-1}>{title}</h1>{lead && <div class="lead">{lead}</div>}</header>{children}</div>;
}
/** Shares the address of the site and nothing else, never your list or your answer. */
export function Share() {
  const [said, setSaid] = useState('');
  const share = async () => {
    const url = location.href.split('#')[0]!;
    try {
      if (navigator.share) await navigator.share({ title: 'Am I Hit?', text: 'Check whether a recent cyber attack touched the things you use.', url });
      else { await navigator.clipboard.writeText(url); setSaid('Link copied'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setSaid(url); }
  };
  return <><button class="link" onClick={share}>Share this site</button><span role="status">{said}</span></>;
}
export const External = ({ href, children }: { href: string; children: ComponentChildren }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
