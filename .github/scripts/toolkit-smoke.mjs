// Smoke test for the Research Toolkit: opens the home page and every tool, fails on script errors or on files
// of this site that do not load, and on pages with an Example button loads the example and checks a figure is drawn.
// Run: serve the repository root (npx http-server . -p 8765), then
//   BASE=http://localhost:8765 node .github/scripts/toolkit-smoke.mjs
// CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's own Chromium.
import { readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'http://localhost:8765').replace(/\/$/, '');
const root = process.env.ROOT || join(dirname(fileURLToPath(import.meta.url)), '../../Research-toolkit');
const tools = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, d.name, 'index.html')))
  .map((d) => d.name);
const pages = ['', ...tools];

const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
const failures = [];
for (const p of pages) {
  const url = `${BASE}/Research-toolkit/${p ? p + '/' : ''}`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('script error: ' + (e.message || e)));
  // on localhost the drug pages look for a local copy of the drug data first (gitignored) and fall back to the
  // published data, so a missing data/tw-drugs/ file is expected
  const ours = (u) => u.startsWith(BASE) && !u.startsWith(BASE + '/Research-toolkit/data/tw-drugs/');
  page.on('response', (r) => { if (ours(r.url()) && r.status() >= 400) errs.push(`HTTP ${r.status()}: ${r.url().slice(BASE.length)}`); });
  page.on('requestfailed', (r) => { if (ours(r.url())) errs.push(`failed: ${r.url().slice(BASE.length)} (${r.failure()?.errorText})`); });
  page.on('dialog', (d) => d.accept());
  let note = '';
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(1500);
    if (await page.$('#btnExample')) {
      await page.evaluate(() => document.getElementById('btnExample').click());
      await page.waitForTimeout(1500);
      if (await page.$('#preview')) {
        const drawn = await page.evaluate(() => {
          const el = document.querySelector('#preview svg, #preview canvas');
          if (!el) return 0;
          const b = el.getBoundingClientRect();
          return el.tagName.toLowerCase() === 'svg' ? (b.width > 50 && b.height > 50 ? el.querySelectorAll('*').length : 0) : b.width * b.height;
        });
        if (!drawn) errs.push('example loaded but no figure was drawn in #preview');
        note = 'example drawn';
      } else note = 'example loaded';
    }
    // sections that load only when scrolled to (the MCMC page's 3D terrain): bring them on screen and check they draw
    if (await page.$('#sec-3d')) {
      await page.evaluate(() => document.getElementById('t3-wrap').scrollIntoView({ block: 'center' }));
      const ok = await page.waitForSelector('#t3-wrap.ready', { timeout: 20000 }).then(() => true, () => false);
      if (!ok) errs.push('3D terrain did not load: ' + (await page.textContent('#t3-load').catch(() => '')));
      else {
        await page.waitForTimeout(3000);
        const n = +(await page.textContent('#t3-n'));
        if (!(n > 0)) errs.push('3D terrain loaded but the sampler did not move');
        note = `3D terrain drawn, ${n} steps`;
      }
    }
  } catch (e) { errs.push('could not open: ' + (e.message || e).split('\n')[0]); }
  console.log(`${errs.length ? '✗' : '✓'} ${p || '(home)'}${note ? ' · ' + note : ''}`);
  errs.forEach((e) => console.log('    ' + e));
  if (errs.length) failures.push(p || '(home)');
  await ctx.close();
}
await browser.close();
if (failures.length) { console.log(`\n${failures.length} page(s) failed: ${failures.join(', ')}`); process.exit(1); }
console.log(`\nAll ${pages.length} pages passed.`);
