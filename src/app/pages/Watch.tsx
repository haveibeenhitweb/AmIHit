import { useEffect, useState } from 'preact/hooks';
import { packs } from '../../shared/registry.ts';
import { deleteEverything, makeBackup, openBackup, timesLeaked } from '../device.ts';
import { everything, search, TABS, type Item } from '../items.ts';
import { addMany, toggle, watchlist } from '../store.ts';
import { Page } from '../ui.tsx';

const FIRST = ['GB', 'US', 'IE', 'CA', 'AU', 'NZ', 'IN', 'FR', 'DE', 'ES', 'IT', 'NL', 'PL', 'JP', 'SG', 'ZA'];
/** Long lists open with the common choices and anything already picked. */
function Chips({ items, max = Infinity }: { items: Item[]; max?: number }) {
  const w = watchlist.use();
  const [all, setAll] = useState(false);
  const cut = !all && items.length > max;
  const shown = cut ? items.filter((i) => FIRST.includes(i.id) || w[i.key].includes(i.id)) : items;
  return <div class="chips">{shown.map((i) => <button key={i.id} class="chip" aria-pressed={w[i.key].includes(i.id)} onClick={() => toggle(i.key, i.id)}>{i.name}{i.hint && i.key === 'entities' && <span class="ticker">{i.hint}</span>}</button>)}{cut && <button class="chip chip-more" onClick={() => setAll(true)}>Show all {items.length}</button>}</div>;
}

function Keywords() {
  const w = watchlist.use();
  const [v, setV] = useState('');
  const add = () => { const k = v.trim().replace(/\s+/g, ' ').slice(0, 60); if (k.length >= 2) toggle('keywords', k, true); setV(''); };
  return (
    <section class="part"><h2>My own keywords</h2>
      <p class="small">Your town, employer or anything we do not list. Matched on this device only.</p>
      <div class="add"><label class="sr" for="kw">Keyword</label><input id="kw" value={v} maxLength={60} autocomplete="off" onInput={(e) => setV(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') add(); }} /><button class="btn" onClick={add}>Add keyword</button></div>
      <div class="chips">{w.keywords.map((k) => <button key={k} class="chip" aria-pressed="true" aria-label={`Remove ${k}`} onClick={() => toggle('keywords', k, false)}>{k}<span aria-hidden="true">&times;</span></button>)}</div>
    </section>
  );
}

function Backup() {
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const save = async () => {
    if (pass.length < 10) return setMsg('Use a passphrase of at least 10 characters.');
    setMsg('Encrypting\u2026');
    const url = URL.createObjectURL(new Blob([await makeBackup(pass)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'am-i-hit-backup.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    setMsg('Backup saved to your downloads. It cannot be opened without this passphrase.');
  };
  const load = async (file?: File) => {
    if (!file) return;
    if (!pass) return setMsg('Type the passphrase first, then choose the file.');
    if (file.size > 500_000) return setMsg('That file is too large to be a backup.');
    setMsg('Opening\u2026');
    try { await openBackup(await file.text(), pass); setMsg('Watchlist restored.'); } catch { setMsg('That did not open. Check the passphrase and the file.'); }
  };
  return (
    <section class="panel"><h2>Move to another device</h2>
      <label for="pass">Passphrase</label><input id="pass" type="password" autocomplete="off" value={pass} onInput={(e) => setPass(e.currentTarget.value)} />
      <div class="btns"><button class="btn" onClick={save}>Save encrypted backup</button><label class="btn file">Open a backup<input type="file" accept="application/json,.json" onChange={(e) => { void load(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} /></label></div>
      <p role="status" class="small">{msg}</p>
    </section>
  );
}

function PasswordCheck() {
  const [v, setV] = useState('');
  const [msg, setMsg] = useState('');
  const run = async () => {
    if (!v) return setMsg('Type a password to check.');
    setMsg('Checking\u2026');
    try { const n = await timesLeaked(v); setMsg(n ? `Found in known leaks ${n.toLocaleString('en-GB')} times. Stop using it everywhere.` : 'Not found in known leaks. That does not make it strong.'); } catch { setMsg('The check could not be completed. Try again later.'); }
    setV('');
  };
  return (
    <section class="panel"><h2>Has this password leaked?</h2>
      <label for="pw">Password</label><input id="pw" type="password" autocomplete="off" value={v} onInput={(e) => setV(e.currentTarget.value)} />
      <button class="btn" onClick={run}>Check password</button>
      <p role="status" class="small">{msg}</p>
      <p class="small">Your password stays here. Pressing Check sends Have I Been Pwned the first 5 characters of a scrambled version (a hash), which many passwords share. They will also see your IP address.</p>
    </section>
  );
}

export function DeleteAll() {
  const [step, setStep] = useState<'idle' | 'sure' | 'done'>('idle');
  if (step === 'done') return <p role="status">Deleted. Nothing you chose is left on this device.</p>;
  return step === 'idle' ? <button class="btn btn-bad" onClick={() => setStep('sure')}>Delete everything on this device</button>
    : <div class="btns" role="group" aria-label="Confirm"><button class="btn btn-bad" onClick={async () => { await deleteEverything(); setStep('done'); }}>Yes, delete it all</button><button class="btn" onClick={() => setStep('idle')}>Keep it</button></div>;
}

export function Watch() {
  const [tab, setTab] = useState('home');
  const [q, setQ] = useState('');
  const w = watchlist.use();
  const needle = q.trim();
  const hits = search(q, 80);
  const current = TABS.find((t) => t.id === tab)!;
  const n = Object.values(w).reduce((a, b) => a + b.length, 0);
  useEffect(() => setQ(''), [tab]);
  const all = (items: Item[], on: boolean) => { if (on) addMany({ [items[0]!.key]: items.map((i) => i.id) }); else for (const i of items) toggle(i.key, i.id, false); };
  return (
    <Page title="Watchlist" lead={<p>{n ? `You are watching ${n} thing${n === 1 ? '' : 's'}.` : 'Tick what matters to you.'} Your choices are saved on this device and sent nowhere.</p>}>
      <section aria-labelledby="packs-h"><h2 id="packs-h" class="sr">Starter packs</h2>
        <div class="packs">{packs.map((p) => {
          const on = p.entities.every((e) => w.entities.includes(e)) && p.countries.every((c) => w.countries.includes(c));
          return <button key={p.id} class="pack" disabled={on} onClick={() => addMany(p)}><strong>{p.name}</strong><span>{on ? 'Added' : p.hint}</span></button>;
        })}</div>
      </section>
      <label class="search">Search {everything.length} places, companies and topics<input type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
      {needle ? <section class="part" aria-label="Search results">{hits.length ? <Chips items={hits} /> : <p>No match. Add it as a keyword under Interests.</p>}</section> : <>
        <div class="tabs" role="group" aria-label="Category">{TABS.map((t) => <button key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.name}</button>)}</div>
        {current.parts.map((p) => {
          const full = p.items.every((i) => w[i.key].includes(i.id));
          return <section class="part" key={p.title}><div class="part-head"><h2>{p.title}</h2>{p.title !== 'Countries' && <button class="link" onClick={() => all(p.items, !full)} aria-label={`${full ? 'Clear' : 'Select all'}: ${p.title}`}>{full ? 'Clear' : 'Select all'}</button>}</div>
            {p.title === 'Hedge funds' && <p class="small">Hedge funds rarely disclose attacks, so this depends on press reports.</p>}
            <Chips items={p.items} max={100} /></section>;
        })}
        {tab === 'interests' && <Keywords />}
      </>}
      <div class="tools"><Backup /><PasswordCheck /></div>
      <DeleteAll />
    </Page>
  );
}
