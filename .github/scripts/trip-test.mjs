// Checks the trip schedule pages (trip/<name>/schedule.html, shared engine in trip/engine/) on a phone and a computer:
// every day opens on its own with no script errors and no sideways scroll, the heading clears the top bar, the trip
// title shows on the first day only, the day ends with a button to the next one, the day summary adds up the fares,
// and a card and its map pin find each other.
// Run: serve the repository root (npx http-server . -p 8765), then
//   BASE=http://localhost:8765 node .github/scripts/trip-test.mjs
// CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's own Chromium.
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'http://localhost:8765').replace(/\/$/, '');
const TRIPS = (process.env.TRIPS || 'fukuoka,niigata').split(',');
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
let failed = 0;
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };

async function open(trip, mobile) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'block' }
    : { viewport: { width: 1280, height: 800 }, locale: 'zh-TW', serviceWorkers: 'block' });
  // Leaflet comes from unpkg; map tiles, fonts and the live APIs are left out, and the rate is a fixed one
  await ctx.route(/open\.er-api\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rates: { TWD: 0.2 } }) }));
  await ctx.route((url) => !url.href.startsWith(BASE) && !/unpkg\.com|open\.er-api\.com/.test(url.href), (r) => r.abort());
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(String(e.message || e)));
  await page.goto(`${BASE}/trip/${trip}/schedule.html#day-0`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('#day-0.active', { timeout: 15000 });
  return page;
}

async function test(name, fn) {
  try { await fn(); console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + '\n    ' + String(e.message || e).split('\n')[0]); }
}

for (const trip of TRIPS) for (const mobile of [true, false]) {
  await test(`${trip} · ${mobile ? 'phone' : 'computer'}: every day on its own`, async () => {
    const p = await open(trip, mobile);
    try {
      const n = await p.evaluate(() => document.querySelectorAll('main > .day-page[id^="day-"]').length);
      ok(n > 1, 'no days');
      for (let i = 0; i < n; i++) {
        await p.evaluate((i) => { location.hash = '#day-' + i; }, i);
        await p.waitForSelector(`#day-${i}.active`, { timeout: 5000 });
        await p.waitForTimeout(150);
        const st = await p.evaluate((i) => ({
          shown: [...document.querySelectorAll('main > .day-page')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.id),
          wide: document.documentElement.scrollWidth > innerWidth + 1,
          hero: getComputedStyle(document.querySelector('header.hero')).display !== 'none',
          next: document.querySelector(`#day-${i} .day-end .de-next`)?.dataset.goto ?? null,
          last: !!document.querySelector(`#day-${i} .day-end .de-last`),
        }), i);
        ok(st.shown.length === 1 && st.shown[0] === `day-${i}`, `day ${i + 1}: pages shown ${st.shown.join(',')}`);
        ok(!st.wide, `day ${i + 1}: the page scrolls sideways`);
        ok(st.hero === (i === 0), `day ${i + 1}: the trip title ${st.hero ? 'shows' : 'is hidden'}`);
        ok(i < n - 1 ? st.next === String(i + 1) : st.last, `day ${i + 1}: the end of the day is wrong (${st.next})`);
      }
      // the next-day button moves on, and the heading lands under the bar
      await p.evaluate(() => { location.hash = '#day-0'; });
      await p.waitForSelector('#day-0.active');
      await p.click('#day-0 .de-next');
      await p.waitForSelector('#day-1.active', { timeout: 5000 });
      await p.waitForTimeout(900);
      const top = await p.evaluate(() => [document.querySelector('#day-1 .day-head').getBoundingClientRect().top, document.querySelector('.sb-top').offsetHeight]);
      ok(top[0] >= top[1] - 2, `the day heading is under the top bar (${top[0]} < ${top[1]})`);
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  });
}

await test('fares add up, with the rate in NT$', async () => {
  const p = await open(TRIPS[0], false);
  try {
    const r = await p.evaluate(() => [fareYen('¥600'), fareYen('850円'), fareYen('410-470円'), fareYen('約¥6,000-8,000/趟'), fareYen('約50分'), fareYen('')]);
    ok(JSON.stringify(r) === '[[600,600],[850,850],[410,470],[6000,8000],null,null]', 'fares: ' + JSON.stringify(r));
    await p.waitForFunction(() => document.querySelector('#day-0 .ds-twd')?.textContent, null, { timeout: 8000 });
    const sum = await p.evaluate(() => {
      const el = document.querySelector('#day-0 .ds-yen'), lo = Number(el.dataset.lo);
      const want = days[0].items.filter((x) => x.type === 'transit').reduce((t, x) => t + ((fareYen(x.price) || [0])[0]), 0);
      return [lo, want, el.querySelector('.ds-twd').textContent];
    });
    ok(sum[0] === sum[1] && sum[2] === `≈ NT$${Math.round(sum[0] * 0.2).toLocaleString('en-US')}`, 'day summary: ' + JSON.stringify(sum));
  } finally { await p.context().close(); }
});

await test('a card lights its pin, and a pin finds its card', async () => {
  const p = await open(TRIPS[0], false);
  try {
    await p.waitForFunction(() => document.querySelector('#day-0 .activity[data-pin]'), null, { timeout: 10000 });
    const pin = await p.evaluate(() => { const c = document.querySelector('#day-0 .activity[data-pin]'); c.querySelector('.tt').click(); return c.dataset.pin; });
    await p.waitForTimeout(200);
    const hot = await p.evaluate(() => [...document.querySelectorAll('#daymap-0 .daypin')].findIndex((d) => d.classList.contains('hot')));
    ok(String(hot) === pin, `card for pin ${pin} lit pin ${hot}`);
    const flashed = await p.evaluate((pin) => { document.querySelectorAll('#daymap-0 .leaflet-marker-icon[title]')[Number(pin)].click(); return new Promise((r) => setTimeout(() => r(document.querySelector(`#day-0 .activity[data-pin="${pin}"]`).classList.contains('flash')), 300)); }, pin);
    ok(flashed, 'the pin did not find its card');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await browser.close();
console.log(failed ? `${failed} trip test(s) failed.` : 'All trip tests passed.');
process.exit(failed ? 1 : 0);
