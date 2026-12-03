/** Production UI checks. Uses an existing bundled Playwright, with no package install. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const base = process.argv.includes('--pages') ? '/taipei-feitsui-water-map/' : '/';
const url = `http://127.0.0.1:4292${base}`;
const output = 'docs/evidence/water-expansion';
const keys = ['sewer-connections', 'wastewater-statistics', 'groundwater-quality', 'leakage-rates'];
const snapshots = Object.fromEntries(await Promise.all(keys.map(async key => [key, JSON.parse(await readFile(`public/data/${key}/snapshot.json`, 'utf8'))])));
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4292', '--strictPort'], { env: { ...process.env, GITHUB_PAGES: base === '/' ? 'false' : 'true' }, stdio: 'ignore', windowsHide: true });
const checks = [], errors = [];
let browser;
async function check(name, run) { try { await run(); checks.push({ name, pass: true }); } catch (error) { checks.push({ name, pass: false, error: String(error) }); throw error; } }
async function context(language = 'en', width = 1440, workers = 'block') {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, serviceWorkers: workers, reducedMotion: 'reduce' });
  await ctx.addInitScript(lang => localStorage.setItem('language', lang), language);
  await ctx.route('https://**.tile.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8L0AAAAASUVORK5CYII=','base64') }));
  return ctx;
}
try {
  let ready = false;
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) { ready = true; break; } } catch {} await new Promise(resolve => setTimeout(resolve, 150)); }
  assert.ok(ready, 'preview ready');
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  for (const language of ['en', 'zh']) for (const width of [320, 390, 1440]) for (const key of keys) {
    const ctx = await context(language, width), page = await ctx.newPage(), requests = [];
    page.on('request', request => requests.push(request.url()));
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`${url}#${key}`, { waitUntil: 'networkidle' });
    const panel = page.locator(`[data-water-expansion="${key}"]`);
    await panel.waitFor();
    await check(`${language}/${width}/${key} direct entry, scoped loading and containment`, async () => {
      assert.equal(await panel.locator('h2').textContent(), snapshots[key].title[language]);
      assert.deepEqual(requests.filter(item => item.includes('/data/')).map(item => new URL(item).pathname), [`${base}data/${key}/snapshot.json`]);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      assert.equal(await panel.locator('.leaflet-container').count(), 0);
      assert.ok(await panel.locator('tbody tr').count());
      await panel.locator('.recharts-wrapper').first().waitFor({ state: 'visible' });
    });
    if (width === 1440 && language === 'en') {
      await check(`${key} filtering, pagination, CSV and language state`, async () => {
        const selects = panel.locator('select');
        const metric = await selects.nth(0).inputValue(), area = await selects.nth(1).inputValue();
        const expected = snapshots[key].records.filter(row => row.metric === metric && row.area === area);
        const [download] = await Promise.all([page.waitForEvent('download'), panel.getByRole('button', { name: 'Download filtered CSV', exact: true }).click()]);
        const csv = await readFile(await download.path(), 'utf8');
        assert.equal(csv.trim().split('\r\n').length, expected.length + 1);
        assert.ok(csv.includes(expected[0].sourceFile));
        assert.ok(csv.includes(snapshots[key].sources[0].sha256));
        if (expected.length > 20) {
          await panel.getByRole('button', { name: 'Next', exact: true }).click();
          assert.ok((await panel.locator('.pagination').textContent()).includes('2 /'));
        }
        const search = panel.locator('input[type="search"]');
        await search.fill('nonexistent-record-987');
        assert.equal(await panel.locator('tbody tr').count(), 0);
        assert.ok(await panel.getByText('No records match these filters.', { exact: true }).isVisible());
        await search.fill('');
        await page.getByRole('button', { name: '中文', exact: true }).click();
        assert.equal(await selects.nth(0).inputValue(), metric);
        assert.equal(await selects.nth(1).inputValue(), area);
        await page.getByRole('button', { name: 'English', exact: true }).click();
        assert.equal(requests.filter(item => item.includes('/data/')).length, 1);
        await page.screenshot({ path: `${output}/${key}-en-1440.png`, fullPage: true });
      });
    }
    await ctx.close();
  }
  const failure = await context(), failurePage = await failure.newPage();
  let fail = true;
  await failurePage.route(`**/data/leakage-rates/snapshot.json`, async route => fail ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.continue());
  await failurePage.goto(`${url}#leakage-rates`);
  await check('failed snapshot is visible and retry succeeds', async () => {
    await failurePage.getByRole('alert').waitFor(); fail = false;
    await failurePage.getByRole('button', { name: 'Retry', exact: true }).click();
    await failurePage.locator('[data-water-expansion="leakage-rates"]').waitFor();
  });
  await failure.close();
  const offline = await context('en', 390, 'allow'), offlinePage = await offline.newPage();
  await offlinePage.goto(`${url}#sewer-connections`, { waitUntil: 'networkidle' });
  await offlinePage.evaluate(() => navigator.serviceWorker.ready);
  await offlinePage.waitForFunction(async basePath => {
    const cache = await caches.match(new URL(`${basePath}data/groundwater-quality/snapshot.json`, location.origin));
    return Boolean(cache);
  }, base);
  await offlinePage.reload({ waitUntil: 'networkidle' });
  await offlinePage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await offline.setOffline(true);
  await check('previously unvisited new modules load offline', async () => {
    for (const key of keys) {
      await offlinePage.goto(`${url}#${key}`, { waitUntil: 'networkidle' });
      await offlinePage.reload({ waitUntil: 'networkidle' });
      await offlinePage.locator(`[data-water-expansion="${key}"]`).waitFor();
    }
  });
  await offline.close();
  await check('no unexpected browser errors', async () => assert.deepEqual(errors, []));
} finally {
  await browser?.close(); server.kill();
  await writeFile(`${output}/browser-results.json`, JSON.stringify({ base, scope: 'Local Edge production UI, en/zh at 320/390/1440px, direct local-only data loading, filters, downloads, retry and offline. No official data requests.', checks, errors }, null, 2) + '\n');
  console.log(JSON.stringify({ passed: checks.filter(check => check.pass).length, failed: checks.filter(check => !check.pass), errors }));
}
