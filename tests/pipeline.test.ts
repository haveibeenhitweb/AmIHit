import { describe, expect, it } from 'vitest';
import { build, productName, toIncident } from '../pipeline/incidents.ts';
import { fetchText, parseXml, rss, SOURCES, type RawItem } from '../pipeline/sources.ts';
import { clean } from '../pipeline/text.ts';
import { classify, findCountries, findEntities, peopleAffected } from '../pipeline/understand.ts';
import { parseIncident } from '../src/shared/schema.ts';
import { LIVE, REAL, TRICKY } from './headlines.ts';

const press = (title: string, at = '2026-12-20T10:00:00Z', source = 'BleepingComputer'): RawItem =>
  ({ source, official: false, kind: 'press', url: `https://example.com/${encodeURIComponent(title)}`, title, at });
const NOW = Date.parse('2026-12-22T00:00:00Z');

describe('headlines', () => {
  it('has at least 60 cases', () => expect(REAL.length + TRICKY.length).toBeGreaterThanOrEqual(60));
  it.each([...REAL, ...LIVE, ...TRICKY])('%s', (title, type, ents, places) => {
    const t = classify(title);
    expect({ type: t, entities: findEntities(title, t).sort(), countries: findCountries(title).sort() })
      .toEqual({ type, entities: [...ents].sort(), countries: [...places].sort() });
  });
});

describe('scoring', () => {
  it('reads counts of people', () => {
    expect(peopleAffected('breach of 2.45 million patients')).toBe(2_450_000);
    expect(peopleAffected('nearly 390,000 employees')).toBe(390_000);
    expect(peopleAffected('dating back to 2003')).toBe(0);
  });
  it('rates a large health breach high', () => expect(toIncident(press('Quest Diagnostics breach exposes health data of 2.45 million patients'))!.severity).toBe('high'));
  it('rates a scam against a named company high enough to notify its customers', () => expect(toIncident(press('LastPass warns of new phishing attacks targeting master passwords'))!.severity).toBe('medium'));
  it('never lets an unconfirmed claim go above medium', () => {
    const i = toIncident(press('Ransomware gang claims theft of 90 million bank records'))!;
    expect(i.confidence).toBe('claimed');
    expect(i.severity).toBe('medium');
  });
  it('gives a reason for every score', () => { for (const [t] of REAL) expect(toIncident(press(t))?.why.length ?? 1).toBeGreaterThan(0); });
});

describe('joining reports', () => {
  const run = (...items: RawItem[]) => build([], items, [], NOW);
  it('joins the same breach from two outlets', () => {
    const out = run(press('Quest Diagnostics breach exposes health data of 2.45 million patients'), press('Quest Diagnostics Data Breach Impacts 2.45 Million People', '2026-12-21T13:45:35Z', 'SecurityWeek'));
    expect(out).toHaveLength(1);
    expect(out[0]!.sources).toHaveLength(2);
    expect(out[0]!.why).toContain('Reported by 2 sources');
  });
  it('joins stories about organisations we do not list', () => {
    expect(run(press('British tax agency was hacked and never told 8.5 million people their data was stolen'), press('British Tax Agency Data Breach Impacts 8.5 Million'))).toHaveLength(1);
    expect(run(press('Polish energy giants hit by cyberattacks disrupting gas station sales'), press('Polish energy giants report cyberattacks, warn of service disruptions, possible data theft'))).toHaveLength(1);
  });
  it('keeps different events apart', () => {
    expect(run(press('Texas hospital hit by ransomware'), press('Ohio hospital hit by ransomware'))).toHaveLength(2);
    expect(run(press('Konami breach impacts up to 2.24 million accounts'), press('Guitar Center Data Breach Hits Nearly 4.4 Million People'))).toHaveLength(2);
    expect(run(press('Critical Microsoft Exchange flaw exploited'), press('Windows kernel zero-day exploited in the wild'))).toHaveLength(2);
  });
  it('keeps the same id and does not repeat items on the next run', () => {
    const items = [press('Eurostar discloses data breach'), press('Eurostar data breach exposes customers', '2026-12-21T00:00:00Z', 'SecurityWeek')];
    const first = run(...items);
    expect(build(first, items, [], NOW)).toEqual(first);
  });
  it('drops items after 90 days', () => expect(run(press('Eurostar discloses data breach', '2026-09-01T00:00:00Z'))).toHaveLength(0));
  it('applies corrections', () => {
    const item = press('Eurostar discloses data breach');
    const [i] = build([], [item], [{ match: item.url, status: 'withdrawn', note: 'The report was wrong.' }], NOW);
    expect(i).toMatchObject({ status: 'withdrawn', note: 'The report was wrong.' });
  });
  it('shows a ripple only with a source', () => {
    const [i] = run(press('Vodafone and Tesco hit in Salesforce supply-chain breach'));
    expect(i!.ripple).toEqual({ supplier: 'account:salesforce', affected: expect.arrayContaining([{ entity: 'account:vodafone', url: i!.sources[0]!.url }]) });
  });
});

describe('hostile input', () => {
  it('strips markup, however it is wrapped', () => {
    for (const s of ['<script>alert(1)</script>Hi', '&lt;img src=x onerror=alert(1)&gt;Hi', '&amp;lt;svg onload=1&amp;gt;Hi', '<<b>script>Hi', 'Hi\u202e\u0000']) {
      const out = clean(s);
      expect(out).toContain('Hi');
      expect(out).not.toMatch(/[<>\u0000\u202e]/);
    }
  });
  it('refuses XML entities', () => expect(() => parseXml('<!DOCTYPE x [<!ENTITY a "b">]><rss/>')).toThrow(/DOCTYPE/));
  it('drops links that are not https', () => {
    const feed = (link: string) => `<rss><channel><item><title>Data breach</title><link>${link}</link><pubDate>Sun, 20 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
    const read = rss('X', false);
    expect(read(feed('javascript:alert(1)'), 0)).toHaveLength(0);
    expect(read(feed('https://user:pw@evil.example/'), 0)).toHaveLength(0);
    expect(read(feed('https://ok.example/a'), 0)).toHaveLength(1);
  });
  it('will not follow a redirect to another host', async () => {
    const f = (async () => new Response(null, { status: 302, headers: { location: 'https://evil.example/' } })) as unknown as typeof fetch;
    await expect(fetchText('https://good.example/', ['good.example'], {}, f)).rejects.toThrow(/Unexpected host/);
  });
  it('stops reading oversized responses', async () => {
    const f = (async () => new Response(new Uint8Array(13 * 1024 * 1024))) as unknown as typeof fetch;
    await expect(fetchText('https://good.example/', ['good.example'], {}, f)).rejects.toThrow(/too large/);
  });
  it('schema rejects markup and unsafe links', () => {
    const ok = toIncident(press('Eurostar discloses data breach'))!;
    expect(parseIncident(ok)).toEqual(ok);
    expect(() => parseIncident({ ...ok, title: '<b>x</b>' })).toThrow();
    expect(() => parseIncident({ ...ok, sources: [{ ...ok.sources[0], url: 'javascript:1' }] })).toThrow();
    expect(() => parseIncident({ ...ok, sources: [] })).toThrow();
  });
});

describe('structured sources', () => {
  const by = (id: string) => SOURCES.find((s) => s.id === id)!;
  it('reads the CISA catalogue', () => {
    const [r] = by('cisa-kev').parse(JSON.stringify({ vulnerabilities: [{ cveID: 'CVE-2026-12345', vendorProject: 'Cisco', product: 'IOS XE', vulnerabilityName: 'Cisco IOS XE Flaw', dateAdded: '2026-12-18', knownRansomwareCampaignUse: 'Known' }] }), 0);
    expect(toIncident(r!)).toMatchObject({ severity: 'critical', confidence: 'official', entities: ['account:cisco'] });
  });
  it('reads Have I Been Pwned and skips fabricated breaches', () => {
    const row = { Name: 'Konami', Title: 'Konami', AddedDate: '2026-12-19T00:00:00Z', PwnCount: 2240000, DataClasses: ['Email addresses'], IsVerified: true, IsFabricated: false, IsSpamList: false };
    const out = by('hibp').parse(JSON.stringify([row, { ...row, Name: 'Fake', IsFabricated: true }]), 0);
    expect(out).toHaveLength(1);
    expect(toIncident(out[0]!)!.summary).toBe('Have I Been Pwned has added 2.2 million accounts from Konami. Exposed details include email addresses.');
  });
  it('keeps only Item 1.05 filings from the SEC', () => {
    const e = (item: string) => `<entry><title>8-K - ACME CORP (0001) (Filer)</title><link href="https://www.sec.gov/a"/><summary type="html">&lt;b&gt;Filed:&lt;/b&gt; Item ${item}: X</summary><updated>2026-12-18T10:00:00-05:00</updated></entry>`;
    const out = by('sec').parse(`<feed>${e('1.05')}${e('9.01')}</feed>`, 0);
    expect(out).toHaveLength(1);
    expect(out[0]!.title).toBe('ACME CORP reports a material cyber incident');
  });
  const flaw = (cve: string, product: string, dateAdded: string) => ({ cveID: cve, vendorProject: 'Mitel', product, vulnerabilityName: `Mitel ${product} OS Command Injection Vulnerability`, dateAdded, knownRansomwareCampaignUse: 'Unknown' });
  const flaws = (...v: object[]) => build([], by('cisa-kev').parse(JSON.stringify({ vulnerabilities: v }), 0), [], NOW);
  it('turns several flaws in one product into one plain item', () => {
    const out = flaws(flaw('CVE-2026-1001', 'MiCollab', '2026-12-10'), flaw('CVE-2026-1002', 'MiCollab', '2026-12-18'), flaw('CVE-2026-1003', 'MiVoice', '2026-12-18'));
    expect(out.map((i) => i.title).sort()).toEqual(['Update Mitel MiCollab: attackers are using 2 flaws', 'Update Mitel MiVoice: attackers are using a flaw']);
    expect(out.find((i) => i.title.includes('2 flaws'))!.sources.map((s) => s.title)[0]).toMatch(/^CVE-2026-1001: /);
  });
  it('keeps flaws in one product apart when they are far apart in time', () => expect(flaws(flaw('CVE-2026-1001', 'MiCollab', '2026-10-10'), flaw('CVE-2026-1002', 'MiCollab', '2026-12-18'))).toHaveLength(2));
  it.each([['Apple', 'Multiple Products', 'Apple products'], ['Drupal', 'Core', 'Drupal Core'], ['PHP Group', 'PHP', 'PHP'], ['Barracuda Networks', 'Email Security Gateway (ESG)', 'Barracuda Networks Email Security Gateway'], ['Acronis', 'Acronis Backup', 'Acronis Backup']])('names %s %s', (v, p, name) => expect(productName(v, p)).toBe(name));

  const leak = (x: object) => toIncident(by('hibp').parse(JSON.stringify([{ Name: 'X', Title: 'Acme', Domain: 'acme.com', BreachDate: '2026-12-01', AddedDate: '2026-12-19T00:00:00Z', PwnCount: 84944, DataClasses: ['Email addresses'], IsVerified: true, ...x }]), 0)[0]!)!;
  it('finds the country of a leak from its description, then its web address', () => {
    expect(leak({ Description: 'In December 2026, the French retailer <a href="https://x.example">Acme</a> was breached. German police helped.' }).countries).toEqual(['FR']);
    expect(leak({ Description: 'In December 2026, Acme was breached.', Domain: 'acme.co.uk' }).countries).toEqual(['GB']);
    expect(leak({ Description: 'In December 2026, the Russian-language forum Acme was breached.', Domain: 'acme.io' }).countries).toEqual([]);
  });
  it('only says to change a password when passwords leaked', () => {
    expect(leak({}).actions).toEqual(['check-email', 'watch-scams']);
    expect(leak({ DataClasses: ['Passwords'] }).actions).toContain('change-password');
  });
  it('says so when a leak is old', () => expect(leak({ BreachDate: '2013-05-01' }).title).toBe('Acme data breach from 2013 exposed 85,000 accounts'));
  it('joins a catalogue entry to the news story about it', () => {
    const [c] = by('hibp').parse(JSON.stringify([{ Name: 'Konami', Title: 'Konami', AddedDate: '2026-12-19T00:00:00Z', PwnCount: 2240000, DataClasses: ['Email addresses'], IsVerified: true }]), 0);
    const out = build([], [c!, press('Konami breach impacts up to 2.24 million accounts')], [], NOW);
    expect(out).toHaveLength(1);
    expect(out[0]!.title).toBe('Konami breach impacts up to 2.24 million accounts');
  });
});

describe('where it happened', () => {
  it('uses states and cities', () => expect(toIncident(press('City of Omaha confirms ransomware attack'))!.countries).toEqual(['US']));
  it('uses the company\u2019s home only when the headline names no place', () => {
    expect(toIncident(press('Nestlé discloses data breach'))!.countries).toEqual(['CH']);
    expect(toIncident(press('KFC Japan warns of data breach'))!.countries).toEqual(['JP']);
  });
  it('tells the two Fidelity companies apart', () => {
    expect(findEntities('Fidelity becomes latest UK investment platform to report data breach', 'data-breach')).toEqual(['bank:fidelity-international']);
    expect(findEntities('Fidelity Investments discloses data breach', 'data-breach')).toEqual(['bank:fidelity-investments']);
  });
  it('does not blame the company that found it', () => expect(findEntities('Google finds year-old backdoor affecting Debian', 'malware')).toEqual([]));
});
