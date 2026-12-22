import { useEffect, useRef, useState } from 'preact/hooks';
import { atLeast, reasons, watchCount } from '../../shared/match.ts';
import { SEVERITIES, type Severity } from '../../shared/types.ts';
import { turnOn, type Permission } from '../notify.ts';
import { feedState, settings, watchlist } from '../store.ts';
import { ago, IncidentRow, Page } from '../ui.tsx';

const REPLY: Record<Permission, string> = {
  on: 'Alerts are on. You will see one when something new matches while this site is open.',
  blocked: 'Your browser is blocking notifications for this site. Allow them in the browser\u2019s site settings, then try again.',
  dismissed: 'Alerts are still off, because the browser did not get a yes.',
  'install-first': 'On iPhone and iPad, tap Share, then Add to Home Screen. Open Am I Hit? from there and turn alerts on.',
  unsupported: 'This browser cannot show notifications.',
};
const hours = Array.from({ length: 24 }, (_, h) => h);
const Hour = ({ id, v, set, label }: { id: string; v: number; set: (n: number) => void; label: string }) => (
  <label class="inline" for={id}>{label} <select id={id} value={v} onChange={(e) => set(Number(e.currentTarget.value))}>{hours.map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}</select></label>
);

function AlertSettings() {
  const s = settings.use();
  const [reply, setReply] = useState('');
  const put = (x: Partial<typeof s>) => settings.set({ ...settings.get(), ...x });
  return (
    <section class="panel" aria-labelledby="set-h">
      <h2 id="set-h">Notifications</h2>
      {s.notify ? <button class="btn" onClick={() => { put({ notify: false }); setReply('Alerts are off.'); }}>Turn off alerts</button>
        : <button class="btn btn-main" onClick={async () => setReply(REPLY[await turnOn()])}>Turn on alerts</button>}
      <p role="status" class="small">{reply}</p>
      {s.notify && <div class="fields">
        <label class="inline" for="min">Tell me about <select id="min" value={s.min} onChange={(e) => put({ min: e.currentTarget.value as Severity })}>{SEVERITIES.map((x) => <option key={x} value={x}>{x === 'low' ? 'everything' : x === 'critical' ? 'critical only' : `${x} and above`}</option>)}</select></label>
        <label class="inline" for="mode">Send <select id="mode" value={s.mode} onChange={(e) => put({ mode: e.currentTarget.value as 'each' | 'daily' })}><option value="each">each alert</option><option value="daily">one daily summary</option></select></label>
        {s.mode === 'daily' && <Hour id="daily" label="After" v={s.dailyAt} set={(dailyAt) => put({ dailyAt })} />}
        <label class="tick"><input type="checkbox" checked={s.quiet} onChange={(e) => put({ quiet: e.currentTarget.checked })} /> Quiet hours</label>
        {s.quiet && <><Hour id="qf" label="From" v={s.quietFrom} set={(quietFrom) => put({ quietFrom })} /><Hour id="qt" label="Until" v={s.quietTo} set={(quietTo) => put({ quietTo })} /></>}
      </div>}
      <p class="small">Alerts usually arrive within minutes to an hour of a source publishing. They do not arrive while this site is closed. For that, follow a <a href="#/sources">feed for your country</a> in any feed reader.</p>
    </section>
  );
}

export function Alerts() {
  const f = feedState.use();
  const w = watchlist.use();
  const s = settings.use();
  const [all, setAll] = useState(false);
  const last = useRef(-1);
  const [spoken, setSpoken] = useState('');
  const list = f.kind === 'ready' ? f.feed.incidents.filter((i) => i.status !== 'withdrawn' && reasons(i, w).length) : [];
  const shown = all ? list : list.filter((i) => atLeast(i.severity, s.min));
  useEffect(() => {
    if (f.kind !== 'ready') return;
    if (last.current >= 0 && list.length > last.current) setSpoken(`${list.length - last.current} new alerts. The latest is: ${list[0]!.title}`);
    last.current = list.length;
  }, [f]);
  const week = shown.filter((i) => Date.now() - Date.parse(i.updated) < 7 * 864e5).length;

  if (!watchCount(w)) return (
    <Page title="My alerts" lead={<p>You are not watching anything yet, so there is nothing to match. Pick a few things and your alerts appear here.</p>}>
      <a class="btn btn-main" href="#/watchlist">Choose what to watch</a>
    </Page>
  );
  return (
    <Page title={f.kind !== 'ready' ? 'My alerts' : week ? `${week} alert${week === 1 ? '' : 's'} for you this week` : 'Nothing new for you this week'}
      lead={f.kind === 'ready' && <p>Last checked {ago(f.checked)}{f.offline ? ', from the copy saved on this device' : ''}. {week ? '' : 'No alert does not mean you are safe, only that our sources have not reported anything you follow.'}</p>}>
      <p class="sr" role="status">{spoken}</p>
      <div class="split">
        <section aria-label="Alerts">
          {f.kind === 'loading' && <p>Checking the feed&hellip;</p>}
          {shown.map((i) => <IncidentRow key={i.id} i={i} mine level={2} />)}
          {f.kind === 'ready' && !shown.length && <p class="empty">No matching incidents in the last 90 days{list.length ? ` at ${s.min} severity or above` : ''}.</p>}
          {!all && list.length > shown.length && <button class="btn" onClick={() => setAll(true)}>Show {list.length - shown.length} less serious</button>}
        </section>
        <AlertSettings />
      </div>
    </Page>
  );
}
