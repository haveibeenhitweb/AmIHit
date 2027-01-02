import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ready = (p: Page) => expect(p.getByText(/^Feed verified|^Last checked/).first()).toBeVisible();

test('no choice ever appears in a network request', async ({ page, context }) => {
  const seen: string[] = [];
  context.on('request', (r) => seen.push(`${r.method()} ${r.url()} ${JSON.stringify(r.headers())} ${r.postData() ?? ''}`));
  await page.goto('/#/watchlist');
  await page.getByRole('button', { name: 'UK household' }).click();
  await page.getByRole('button', { name: 'Banks and payments' }).click();
  await page.getByRole('button', { name: 'Revolut' }).click();
  await page.getByRole('searchbox').fill('Citadel');
  await page.getByRole('button', { name: /^Citadel/ }).click();
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: 'Interests' }).click();
  await page.getByLabel('Keyword', { exact: true }).fill('Zanzibar Bakery');
  await page.getByRole('button', { name: 'Add keyword' }).click();
  for (const r of ['alerts', 'incidents', 'check']) { await page.goto(`/#/${r}`); await page.waitForTimeout(300); }
  await page.reload();
  await page.goto('/#/watchlist');
  await expect(page.getByText(/You are watching \d+ things/)).toBeVisible();
  expect(seen.length).toBeGreaterThan(5);
  for (const s of seen) {
    expect(new URL(s.split(' ')[1]!).hostname).toBe('localhost');
    expect(s).not.toMatch(/revolut|barclays|hsbc|monzo|tesco|citadel|zanzibar|household|account:|bank:|market:/i);
  }
});

test('an altered feed is rejected, the last good one stays, and it says so', async ({ page }) => {
  await page.goto('/#/alerts');
  await page.goto('/#/incidents');
  await expect(page.locator('.row').first()).toBeVisible();
  const title = await page.locator('.row-title').first().innerText();
  // A newer head that was not signed by us.
  await page.route('**/data/head.json*', async (r) => {
    const h = JSON.parse(await (await r.fetch()).text()) as { seq: number };
    await r.fulfill({ json: { ...h, seq: h.seq + 1 } });
  });
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('failed its signature check');
  await expect(page.locator('.row-title').first()).toHaveText(title);
});

test('with no trusted copy, an altered feed shows nothing', async ({ page }) => {
  await page.route('**/data/feed.json*', async (r) => r.fulfill({ body: (await (await r.fetch()).text()).replace('Eurostar', 'Eurostal') }));
  await page.goto('/#/incidents');
  await expect(page.getByRole('alert')).toContainText('failed its signature check');
  await expect(page.locator('.row')).toHaveCount(0);
});

test('a replayed older feed is rejected', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('aih.seq', '99999999999'));
  await page.goto('/#/incidents');
  await expect(page.getByRole('alert')).toContainText('older than one already seen');
});

test('works offline with the saved feed', async ({ page, context }) => {
  await page.goto('/#/incidents');
  await expect(page.locator('.row').first()).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator('.row').first()).toBeVisible();
  await page.waitForTimeout(300);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.row').first()).toBeVisible();
});

test('the fake-it demo runs the real check', async ({ page }) => {
  await page.goto('/#/check');
  await ready(page);
  await expect(page.locator('.verdict')).toContainText('Genuine');
  await page.getByRole('button', { name: 'Change one character for me' }).click();
  await expect(page.locator('.checks .fail')).toHaveCount(2);
  await page.getByRole('button', { name: 'Put it back' }).click();
  await expect(page.locator('.checks .pass')).toHaveCount(2);
});

test('backup opens only with its passphrase, and delete clears the device', async ({ page }) => {
  await page.goto('/#/watchlist');
  await page.getByRole('button', { name: 'Gamer' }).click();
  await page.getByLabel('Passphrase').fill('correct horse battery');
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save encrypted backup' }).click();
  const path = await (await wait).path();
  await page.getByRole('button', { name: 'Delete everything on this device' }).click();
  await page.getByRole('button', { name: 'Yes, delete it all' }).click();
  await expect(page.getByText('Deleted. Nothing you chose')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('aih.watch'))).toBeNull();
  await page.getByLabel('Passphrase').fill('wrong passphrase');
  await page.getByLabel('Open a backup').setInputFiles(path);
  await expect(page.getByText('That did not open')).toBeVisible();
  await page.getByLabel('Passphrase').fill('correct horse battery');
  await page.getByLabel('Open a backup').setInputFiles(path);
  await expect(page.getByText('Watchlist restored')).toBeVisible();
});

const CASES = [['good', 'You\u2019re good', ['bank:citadel-none']], ['near', 'Near miss', ['account:barracuda']], ['hit', 'Hit', ['account:eurostar']]] as const;
for (const [mood, words, entities] of CASES) {
  test(`am I hit? answers "${words}" on opening, and passes the accessibility check`, async ({ page }) => {
    await page.addInitScript((e) => localStorage.setItem('aih.watch', JSON.stringify({ entities: e })), [...entities]);
    await page.goto('/');
    await expect(page.locator('.is-scan')).toBeVisible();
    await expect(page.locator('h1')).toContainText(words);
    await expect(page.locator('html')).toHaveAttribute('data-mood', mood);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  });
}

test('pick something, press the button, get an answer', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'Am I hit?' }).click();
  await expect(page.getByRole('alert')).toContainText('Add at least one thing');
  await page.getByRole('searchbox').fill('eurost');
  await page.getByRole('searchbox').press('Enter');
  await page.getByRole('button', { name: 'Am I hit?' }).click();
  await expect(page.locator('h1')).toContainText('Hit');
  await page.getByRole('button', { name: 'Change my list' }).click();
  await expect(page.getByRole('button', { name: 'Eurostar' })).toHaveAttribute('aria-pressed', 'true');
});

for (const [typed, checked] of [['Steam', 'Steam'], ['eurost', 'Eurostar'], ['Zanzibar Bakery', 'Zanzibar Bakery']] as const) {
  test(`typing "${typed}" and pressing the button checks it`, async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await page.getByRole('searchbox').fill(typed);
    await page.getByRole('button', { name: 'Am I hit?' }).click();
    await expect(page.getByText(`Checked: ${checked}`)).toBeVisible();
  });
}

test('typing something that fits several things asks which one', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.getByRole('searchbox').fill('ban');
  await page.getByRole('button', { name: 'Am I hit?' }).click();
  await expect(page.getByRole('alert')).toContainText('Which one');
});

test('out-of-date reports never say you are good', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.evaluate(() => localStorage.setItem('aih.watch', JSON.stringify({ entities: ['bank:citadel-none'] })));
  await page.addInitScript(() => { const real = Date.now; Date.now = () => real() + 3 * 864e5; });
  await page.reload();
  await expect(page.locator('h1')).toContainText('say yet');
});

test('accessible and no sideways scroll', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#/watchlist');
  await page.getByRole('button', { name: 'UK household' }).click();
  for (const r of ['check', 'alerts', 'incidents', 'watchlist', 'sources', 'protected']) {
    await page.goto(`/#/${r}`);
    await expect(page.locator('h1')).toBeVisible();
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), r).toBe(true);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${r}: ${v.id} ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  }
});

test('news opens on attacks, with software flaws in their own tab', async ({ page }) => {
  await page.goto('/#/incidents');
  await expect(page.locator('.row').first()).toBeVisible();
  await expect(page.locator('.meta', { hasText: 'Flaw under attack' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Software flaws/ }).click();
  await expect(page.locator('.meta', { hasText: 'Flaw under attack' }).first()).toBeVisible();
  await expect(page.locator('.meta', { hasText: 'Data leak' })).toHaveCount(0);
});

test('the menu fits without scrolling, and every page can be reached', async ({ page }) => {
  await page.goto('/');
  expect(await page.locator('.top nav').evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
  await page.getByRole('navigation', { name: 'More' }).getByRole('link', { name: 'Sources' }).click();
  await expect(page.locator('h1')).toHaveText('Sources and status');
});

test('the full country list opens on request', async ({ page }) => {
  await page.goto('/#/watchlist');
  await expect(page.getByRole('button', { name: 'Zimbabwe' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Show all/ }).click();
  await page.getByRole('button', { name: 'Zimbabwe' }).click();
  await expect(page.getByText('You are watching 1 thing.')).toBeVisible();
});

test('a list with only a country asks for the things you use', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'United Kingdom' }).click();
  await page.getByRole('button', { name: 'Am I hit?' }).click();
  await expect(page.locator('.is-near .lead')).toContainText('Add your bank');
});

test('the protection page links to the feed check instead of printing keys', async ({ page }) => {
  await page.goto('/#/protected');
  await expect(page.getByRole('link', { name: 'Verify our feed' })).toHaveAttribute('href', /github\.com\/haveibeenhitweb\/AmIHit#check-the-feed-yourself$/);
  await expect(page.locator('main')).not.toContainText('npm run');
});
