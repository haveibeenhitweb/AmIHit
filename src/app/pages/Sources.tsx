import { useState } from 'preact/hooks';
import { countries, sectors } from '../../shared/registry.ts';
import { feedState } from '../store.ts';
import { ago, Page } from '../ui.tsx';

export function Sources() {
  const f = feedState.use();
  const [pick, setPick] = useState('all');
  const [copied, setCopied] = useState('');
  const url = new URL(`./feeds/${pick}.xml`, location.href.split('#')[0]).href;
  return (
    <Page title="Sources and status" lead={<p>We read these sources about every 10 minutes. GitHub sometimes runs late, so check the times below.</p>}>
      {f.kind === 'ready' && <table class="status"><thead><tr><th scope="col">Source</th><th scope="col">Status</th><th scope="col">Last worked</th></tr></thead>
        <tbody>{f.feed.sources.map((s) => <tr key={s.id}><th scope="row">{s.name}</th><td class={s.ok ? 'ok' : 'down'}>{s.ok ? 'Working' : s.error === 'Not set up yet' ? 'Not set up yet' : 'Not responding'}</td><td>{s.lastOk ? ago(s.lastOk) : 'Never'}</td></tr>)}</tbody></table>}
      <section class="block"><h2>Alerts while this site is closed</h2>
        <p>Paste one of these addresses into any feed reader. They cover a whole country or sector. There is no feed for a single bank or company, because asking for one would reveal your choice.</p>
        <div class="add"><label class="sr" for="feed">Feed</label><select id="feed" value={pick} onChange={(e) => { setPick(e.currentTarget.value); setCopied(''); }}>
          <option value="all">Everything</option>
          <optgroup label="Sectors">{sectors.map((s) => <option key={s.id} value={`sector-${s.id}`}>{s.name}</option>)}</optgroup>
          <optgroup label="Countries">{countries.map((c) => <option key={c.id} value={`country-${c.id.toLowerCase()}`}>{c.name}</option>)}</optgroup>
        </select><button class="btn" onClick={() => navigator.clipboard.writeText(url).then(() => setCopied('Address copied.'), () => setCopied('Select the address below and copy it.'))}>Copy address</button></div>
        <p class="mono url">{url}</p><p role="status" class="small">{copied}</p>
        <p class="small">Feed readers do not check our signatures. Open the source link in an item before you act on it.</p>
      </section>
      <section class="block"><h2>What each label means</h2>
        <p><strong>Official</strong> comes from a government agency, regulator or the organisation itself. <strong>Reported</strong> comes from credible press or researchers. <strong>Claimed</strong> means only the attacker or an unconfirmed report says so, and is never rated above medium.</p>
        <p>Software sorts and scores these items without a person checking each one, so mistakes happen. Every item links to its source.</p>
      </section>
    </Page>
  );
}
