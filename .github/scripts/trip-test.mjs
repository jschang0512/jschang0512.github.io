// Checks the trip schedule pages (trip/<name>/schedule.html, shared engine in trip/engine/) on a phone and a computer:
// every day opens on its own with no script errors and no sideways scroll, the heading clears the top bar, the trip
// title shows on the first day only, the day ends with a button to the next one, the day summary adds up the fares,
// and a card and its map pin find each other. With Supabase stubbed: the cloud copy of a trip shows (cleaned of
// anything risky), a group member edits a day and it saves (a clash with someone else's save is caught), others can't
// save, the other pages (flights, contacts, packing, name and dates) edit and save too, a trip made on the group home
// opens on the shared page, packing ticks move to the new keys, and the group home lists the groups and their trips.
// Run: serve the repository root (npx http-server . -p 8765), then
//   BASE=http://localhost:8765 node .github/scripts/trip-test.mjs
// CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's own Chromium.
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'http://localhost:8765').replace(/\/$/, '');
const TRIPS = (process.env.TRIPS || 'fukuoka,niigata').split(',');
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
// The database's live updates use a web socket, which ctx.route does not catch: answer it here, so that no test
// ever opens a connection to the real server.
const newContext = browser.newContext.bind(browser);
browser.newContext = async (o) => { const c = await newContext(o); await c.routeWebSocket((u) => !u.href.replace(/^ws/, 'http').startsWith(BASE), () => {}); return c; };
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

// PART=1/3、2/3、3/3：分成三份，本機可以同時跑（不設就全跑）
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number);
let nth = 0;
async function test(name, fn) {
  if (nth++ % parts !== part - 1) return;
  if (process.env.GREP && !name.includes(process.env.GREP)) return;   // 只跑名字含這段字的測試（本機除錯用）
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

/* ---------- cloud copy, editor and group home, with Supabase stubbed ---------- */
const SB = /ofevarwtqzvzrvhbanmf\.supabase\.co/;
const TOKEN_KEY = 'sb-ofevarwtqzvzrvhbanmf-auth-token';
function fakeSession(at = Date.now()) {
  const exp = Math.floor(at / 1000) + 3600;
  return JSON.stringify({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r',
    user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'member@example.test', app_metadata: {}, user_metadata: {} } });
}
// server: { trip: { version, data, can_edit }, saves: [], calls: [], groups, active, people, trips }
async function openStubbed(path, mobile, server, { signedIn = false, time = null, video = null, dark = false, errlog = false } = {}) {
  const ctx = await browser.newContext(Object.assign(mobile
    ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'block' }
    : { viewport: { width: 1280, height: 800 }, locale: 'zh-TW', serviceWorkers: 'block' },
    video ? { recordVideo: { dir: video, size: mobile ? { width: 750, height: 1624 } : { width: 1280, height: 800 } }, deviceScaleFactor: mobile ? 2 : 1 } : {},
    dark ? { colorScheme: 'dark' } : {}));
  if (dark) await ctx.addInitScript(() => { const d = () => document.documentElement.setAttribute('data-theme', 'dark'); d(); document.addEventListener('DOMContentLoaded', d); });
  await ctx.route((url) => !url.href.startsWith(BASE) && !/unpkg\.com|cdn\.jsdelivr\.net|open\.er-api\.com/.test(url.href), (r) => r.abort());
  await ctx.route(/open\.er-api\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rates: { TWD: 0.2 } }) }));
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route(SB, async (r) => {
    if (server.delay) await new Promise((z) => setTimeout(z, server.delay));
    const u = new URL(r.request().url()), body = r.request().postDataJSON?.() || null;
    server.calls.push(u.pathname + u.search);
    const rpcName = (u.pathname.match(/\/rpc\/(\w+)$/) || [])[1];
    const restName = (u.pathname.match(/\/rest\/v1\/(\w+)$/) || [])[1];
    if (restName && server.rest && server.rest[restName]) return json(r, server.rest[restName](u, body));
    if (rpcName && server.rpc && server.rpc[rpcName]) { const out = server.rpc[rpcName](body || {}); return out && out.__error ? json(r, { message: out.__error, code: 'P0001' }, 400) : json(r, out === undefined ? null : out); }
    const t = server.trip;
    if (u.pathname.endsWith('/rpc/get_trip')) return json(r, t ? [{ slug: body.p_slug, title: 'T', data: t.data, version: t.version + (server.bump || 0), updated_at: '2026-12-01T00:00:00Z', updated_by_name: t.by || null, can_edit: !!t.can_edit && signedIn, contacts_locked: !!t.locked }] : []);
    if (u.pathname.endsWith('/rpc/trip_version')) return json(r, t ? t.version + (server.bump || 0) : null);
    if (u.pathname.endsWith('/rpc/save_trip')) {
      if (body.p_version !== t.version) return json(r, { code: '40001', message: 'version_conflict', details: null, hint: null }, 400);
      t.version++; t.data = body.p_data; server.saves.push(body);
      return json(r, [{ version: t.version, updated_at: new Date().toISOString(), updated_by_name: '我' }]);
    }
    if (u.pathname.endsWith('/rpc/update_trip_meta')) { server.meta = body; return json(r, null); }
    if (u.pathname.endsWith('/rpc/create_trip')) { server.created = body; server.trip = { version: 1, data: body.p_data, can_edit: true }; return json(r, 'tnew123'); }
    if (u.pathname.endsWith('/rpc/my_group_id')) return json(r, server.active);
    if (u.pathname.endsWith('/rpc/member_balances')) return json(r, server.bal || []);
    if (u.pathname.endsWith('/rpc/archive_trip')) { server.archived = body; return json(r, null); }
    if (u.pathname.endsWith('/rpc/delete_trip')) { server.deleted = body; return json(r, null); }
    if (u.pathname.endsWith('/rpc/switch_active_group')) { server.active = body.p_group_id; return json(r, null); }
    if (u.pathname.endsWith('/members')) {
      if (u.searchParams.get('user_id')) return json(r, server.groups);
      return json(r, server.people[u.searchParams.get('group_id').replace('eq.', '')] || []);
    }
    if (u.pathname.endsWith('/trips')) return json(r, server.trips[(u.searchParams.get('group_id') || '').replace('eq.', '')] || []);
    return json(r, { message: 'not stubbed' }, 404);
  });
  if (server.weather) await ctx.route(/api\.open-meteo\.com/, (r) => { server.calls.push(r.request().url()); return server.weather === 'down' ? r.abort() : json(r, server.weather); });
  if (signedIn) await ctx.addInitScript(([k, v]) => { localStorage.setItem(k, v); if (!localStorage.getItem('sb_login_time')) localStorage.setItem('sb_login_time', String(Date.now())); }, [TOKEN_KEY, fakeSession(time ? +time : Date.now())]);
  if (errlog) await ctx.addInitScript(() => { window.__SB_ERRLOG_TEST = true; });
  if (time) await ctx.clock.install({ time });
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push(String(e.message || e)));
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 });
  return page;
}
const fresh = () => ({ trip: null, saves: [], calls: [], groups: [], active: null, people: {}, trips: {} });

await test('the cloud copy shows, cleaned; no edit button when signed out', async () => {
  const server = fresh();
  const day = { date: '<img src=x onerror="window.__pwn=1">8/18', theme: '雲端<b>標題</b><script>window.__pwn=2</script>', route: '', hotel: '',
    items: [{ type: 'activity', tag: 'sight', time: '09:00', map: '', text: '<a href="javascript:window.__pwn=3">壞</a><a href="https://example.com" onclick="window.__pwn=4">好</a>' }] };
  server.trip = { version: 7, data: { days: [day], INFO: { __proto__: { intro: 'x' } }, COORDS: { a: [33, 130], b: ['x', 1] } }, can_edit: true };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, server);
  try {
    await p.waitForSelector('#day-0.active', { timeout: 15000 });
    const st = await p.evaluate(() => ({ n: days.length, title: document.querySelector('#day-0 .dtitle').innerHTML, date: document.querySelector('#day-0 .ddate').innerHTML,
      links: [...document.querySelectorAll('#day-0 .tt a')].map((a) => a.getAttribute('href') + '|' + (a.getAttribute('onclick') || '')),
      pwn: window.__pwn, edit: document.querySelectorAll('.day-edit').length, b: COORDS.b }));
    ok(st.n === 1 && st.title === '雲端<b>標題</b>' && st.date === '8/18', 'cloud day: ' + JSON.stringify(st));
    ok(st.links.join() === 'https://example.com|', 'links: ' + st.links.join());
    ok(st.pwn === undefined && st.b === undefined, 'something risky got through');
    ok(st.edit === 0, 'edit buttons while signed out');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('a member edits a day: saves, catches a clash, shows it after 完成', async () => {
  const server = fresh();
  server.trip = { version: 3, data: {}, can_edit: true, by: '小王' };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open] .te-row', { timeout: 15000 });
    const first = await p.evaluate(() => [...document.querySelectorAll('.te-row')].findIndex((r) => r.classList.contains('t-activity')));
    await p.click(`.te-row[data-i="${first}"] .te-r-body`);
    await p.fill('.te-form [name="time"]', '06:15');
    await p.click('.te-form [type="submit"]');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存' && document.querySelectorAll('.te-row').length, null, { timeout: 8000 });
    ok(server.saves.length === 1 && server.saves[0].p_version === 3, 'first save: ' + JSON.stringify(server.saves.map((x) => x.p_version)));
    ok(server.saves[0].p_data.days[0].items[first].time === '06:15', 'the new time was not saved');
    ok(server.saves[0].p_data.days.length === (await p.evaluate(() => days.length)), 'the whole trip was not saved');
    // move a row down with the keyboard
    await p.focus(`.te-row[data-i="${first}"] .te-grip`);
    await p.keyboard.press('ArrowDown');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForTimeout(100);
    ok(server.saves.length === 2 && server.saves[1].p_data.days[0].items[first + 1].time === '06:15', 'the move was not saved');
    // someone else saves meanwhile: the next save is caught and the latest copy loads
    server.trip.version = 9; server.trip.data = JSON.parse(JSON.stringify(server.saves[1].p_data)); server.trip.data.days[0].theme = '別人改的';
    // the day's details are folded into one line until opened
    ok(!(await p.isVisible('.te-dayinfo [name="route"]')), 'the day details are open from the start');
    await p.click('.te-di summary');
    await p.fill('.te-dayinfo [name="route"]', '新的路線');
    await p.waitForFunction(() => /剛改了行程/.test(document.querySelector('.te-toast')?.textContent || ''), null, { timeout: 8000 });
    ok(await p.inputValue('.te-dayinfo [name="theme"]') === '別人改的', 'the latest copy did not load after the clash');
    await p.fill('.te-dayinfo [name="route"]', '再改一次');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    ok(server.trip.version === 10 && server.trip.data.days[0].route === '再改一次', 'the save after the clash: v' + server.trip.version);
    // 完成 reloads the page, which shows the saved copy
    await Promise.all([p.waitForNavigation({ timeout: 15000 }), p.click('.te-done')]);
    await p.waitForSelector('#day-0.active', { timeout: 15000 });
    const shown = await p.evaluate(() => [document.querySelector('#day-0 .dtitle').textContent, TRIP_CLOUD.source, TRIP_CLOUD.version, [...document.querySelectorAll('#day-0 .activity .time')].map((t) => t.textContent)]);
    ok(shown[0] === '別人改的' && shown[1] === 'cloud' && shown[2] === 10 && shown[3].includes('06:15'), 'after 完成: ' + JSON.stringify(shown));
    ok(!(await p.$('#cloudUpdate')), 'an update bar showed for our own save');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

// sixteen days from 5 August: a storm in the afternoon on the 18th, light rain at 40% on the 19th, snow at night on the 20th, sun on the others
const madeWeather = () => {
  const two = (n) => String(n).padStart(2, '0'), h = { time: [], temperature_2m: [], weather_code: [], precipitation_probability: [] };
  for (let d = 5; d < 21; d++) for (let i = 0; i < 24; i++) {
    const storm = d === 18 && i >= 12 && i < 18, rain = d === 19 && i < 12, snow = d === 20 && i >= 18;
    h.time.push(`2026-08-${two(d)}T${two(i)}:00`); h.temperature_2m.push(d === 20 ? -2 : 26); h.weather_code.push(storm ? 95 : rain ? 61 : snow ? 73 : 0); h.precipitation_probability.push(storm || snow ? 80 : rain ? 40 : 0);
  }
  return { utc_offset_seconds: 32400, current: { time: '2026-08-05T10:00', temperature_2m: 27.6, weather_code: 2, relative_humidity_2m: 70 }, hourly: h };
};
await test('weather: ten days drawn as skies, the same day in every city; a thin strip on the trip days the forecast reaches', async () => {
  const server = fresh(); server.weather = madeWeather();
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, server, { time: new Date('2026-08-05T09:00:00+08:00') });
  const strip = (i) => p.evaluate((i) => { const e = document.getElementById('wxd-' + i); return { h: e.offsetHeight, text: e.innerText.replace(/\s+/g, ' ') }; }, i);
  const go = async (hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(250); };
  try {
    await p.waitForSelector('#wxd-0 .wxd-row', { timeout: 15000 });
    let st = await strip(0);
    ok(st.h >= 60 && st.h <= 72, 'the strip is ' + st.h + 'px high');
    ok(/下午有雷雨，帶傘/.test(st.text) && /26° \/ 26°・降雨 80%/.test(st.text), 'the strip says: ' + st.text);
    await p.click('#wxd-0 .wxd-row');
    ok(await p.isVisible('#wxd-more-0 .wx-big svg') && (await strip(0)).h > 200 && (await p.locator('#wxd-more-0 .wx-parts > div').count()) === 3, 'a tap does not open the large picture');
    await p.click('#wxd-0 .wxd-row');
    ok((await strip(0)).h === st.h, 'a second tap does not fold it again');
    await go('#day-1'); await p.waitForSelector('#wxd-1 .wxd-row');
    ok(/上午可能有雨，帶把折傘/.test((await strip(1)).text), 'a 40% chance reads as certain: ' + (await strip(1)).text);
    await go('#day-2'); await p.waitForSelector('#wxd-2 .wxd-row');
    ok(/晚上會下雪/.test((await strip(2)).text), 'snow: ' + (await strip(2)).text);
    await go('#day-3');   // 8/21 is the 17th day
    ok((await strip(3)).h === 0, 'a strip on a day the forecast does not reach');
    // the weather page
    await go('#weather'); await p.waitForFunction(() => document.querySelectorAll('#page-weather .wx-d').length === WEATHER_CITIES.length * 10, null, { timeout: 8000 });
    const page = () => p.evaluate(() => ({ tips: [...document.querySelectorAll('.wx-tip')].map((e) => e.textContent), on: [...document.querySelectorAll('.wx-d[aria-pressed="true"]')].map((e) => e.dataset.iso), trip: [...document.querySelectorAll('.wx-city')][0].querySelectorAll('.wx-d.is-trip').length,
      now: document.querySelector('.wx-now').textContent, legend: document.getElementById('wxLegend').textContent, wide: document.documentElement.scrollWidth - innerWidth, n: WEATHER_CITIES.length }));
    let w = await page();
    ok(w.on.length === w.n && w.on.every((x) => x === '2026-08-18') && w.tips.every((t) => /^8\/18（二） 下午有雷雨，帶傘/.test(t)), 'does not start on the first day of the trip: ' + JSON.stringify(w));
    ok(w.trip === 3 && /有顏色的日期是行程的日子/.test(w.legend), 'trip days are not marked: ' + w.trip + ' ' + w.legend);
    ok(w.now === '現在 28°・多雲・濕度 70%', 'now: ' + w.now);
    ok(w.wide <= 0, 'the page scrolls sideways');
    await p.click('.wx-city:last-child .wx-d[data-iso="2026-08-20"]');
    w = await page();
    ok(w.on.every((x) => x === '2026-08-20') && w.tips.every((t) => /晚上會下雪，路滑慢慢走；最冷 -2°，穿厚外套/.test(t)), 'the other cities stay on another day: ' + JSON.stringify(w));
    const asked = server.calls.filter((u) => /open-meteo/.test(u));
    ok(new Set(asked).size === asked.length, 'the same place was asked for twice');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  // no forecast: the day page stays as it was, the weather page says so
  const off = fresh(); off.weather = 'down';
  const q = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, off, { time: new Date('2026-08-05T09:00:00+08:00') });
  try {
    await q.waitForFunction(() => document.getElementById('wxd-0')?.dataset.at === undefined && document.querySelector('#day-0.active'), null, { timeout: 15000 });
    await q.waitForTimeout(400);
    ok(await q.evaluate(() => document.getElementById('wxd-0').offsetHeight) === 0, 'an empty strip stays when there is no forecast');
    await q.evaluate(() => { location.hash = '#weather'; });
    await q.waitForFunction(() => document.querySelectorAll('#page-weather .wx-error').length === WEATHER_CITIES.length, null, { timeout: 8000 });
    ok(!q.errs.length, q.errs.join('; '));
  } finally { await q.context().close(); }
});

await test('someone outside the group cannot edit', async () => {
  const server = fresh();
  server.trip = { version: 2, data: {}, can_edit: false };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', false, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    await p.click('#day-0 .day-edit');
    await p.waitForFunction(() => /只能看不能改/.test(document.getElementById('appToast')?.textContent || ''), null, { timeout: 10000 });
    ok(!(await p.$('dialog.te[open]')), 'the editor opened');
    ok(!server.calls.some((c) => c.includes('save_trip')), 'it tried to save');
  } finally { await p.context().close(); }
});

await test('group home: its own sign-in; groups, balance, trips, archive and delete when signed in', async () => {
  const out = await openStubbed('/group/index.html', true, fresh());
  try {
    await out.waitForSelector('#loginScreen #authSubmitBtn', { state: 'visible', timeout: 15000 });
    const st = await out.evaluate(() => ({ home: getComputedStyle(document.getElementById('home')).display, title: document.getElementById('loginAppTitle').textContent }));
    ok(st.home === 'none' && st.title === '群組管理', 'signed out: ' + JSON.stringify(st));
  } finally { await out.context().close(); }
  const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const server = fresh();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }, { id: 'm9', group_id: 'g2', groups: { name: '測試群' } }];
  server.active = 'g1';
  server.people = { g1: [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }, { id: 'm2', group_id: 'g1', name: '乙', user_id: 'u2' }], g2: [{ id: 'm9', group_id: 'g2', name: '丙', user_id: 'u1' }] };
  server.bal = [{ member_id: 'm1', currency: 'TWD', balance: 1200 }, { member_id: 'm2', currency: 'TWD', balance: -1200 }];
  server.trips = { g1: [
    { slug: 'a', title: '去年的旅行', path: '/trip/fukuoka/schedule.html', start_date: iso(-40), end_date: iso(-33) },
    { slug: 'b', title: '下個月', path: '/trip/niigata/schedule.html', start_date: iso(20), end_date: iso(25) },
    { slug: 'c', title: '正在玩', path: 'javascript:alert(1)', start_date: iso(-1), end_date: iso(2) },
    { slug: 'd', title: '收起來的', path: '/trip/shared/schedule.html?t=d', start_date: iso(-90), end_date: iso(-88), archived_at: '2026-01-01T00:00:00Z' },
    { slug: 'e', title: '新建的', path: '/trip/shared/schedule.html?t=e', start_date: iso(60), end_date: iso(61) }], g2: [] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false' && document.querySelector('#trips .g-trip'), null, { timeout: 15000 });
    const st = await p.evaluate(() => ({ name: document.querySelector('.g-name').textContent, people: document.querySelectorAll('#people li').length,
      login: getComputedStyle(document.getElementById('loginScreen')).display, bal: document.getElementById('balance').textContent,
      trips: [...document.querySelectorAll('#trips .g-trip')].map((a) => a.querySelector('.sbs-title').textContent + '|' + (a.querySelector('.g-badge')?.textContent || '') + '|' + a.getAttribute('href')),
      archived: [...document.querySelectorAll('#archivedTrips .sbs-title')].map((x) => x.textContent), arTitle: document.getElementById('archivedTitle').textContent,
      feat: document.getElementById('featured').hidden ? '' : document.querySelector('.g-feat-title').textContent + '|' + document.getElementById('featured').getAttribute('href'),
      wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    ok(st.name === '美食殿堂' && st.people === 2 && st.login === 'none', 'group: ' + JSON.stringify(st));
    ok(/^你應收\s?NT\$\s?1,200$/.test(st.bal), 'balance: ' + st.bal);
    // the trip on now has a bad link, so the next one is shown large on top and not again in the list
    ok(st.feat === '下個月|/trip/niigata/schedule.html', 'featured: ' + st.feat);
    ok(st.trips.join() === '正在玩|旅途中 · 第 2 天|#,新建的|還有 60 天出發|/trip/shared/schedule.html?t=e,去年的旅行|已結束|/trip/fukuoka/schedule.html', 'trips: ' + st.trips.join());
    ok(st.archived.join() === '收起來的' && st.arTitle === '已封存（1）', 'archived: ' + JSON.stringify(st));
    ok(!st.wide, 'the page scrolls sideways');
    // a trip from the data files can be archived but not deleted
    await p.click('#trips .g-trip-row:nth-child(3) .g-more');
    ok(!(await p.$('#trips .g-trip-row:nth-child(3) .g-del')), 'a delete button on a trip from the data files');
    await p.click('#trips .g-trip-row:nth-child(3) [data-act="archive"]');
    await p.waitForFunction(() => document.querySelectorAll('#archivedTrips .g-trip').length === 2, null, { timeout: 8000 });
    ok(server.archived && server.archived.p_slug === 'a' && server.archived.p_archived === true, 'archive: ' + JSON.stringify(server.archived));
    // a trip made here: delete takes two taps
    await p.click('#trips .g-trip-row:nth-child(2) .g-more');
    await p.click('#trips .g-trip-row:nth-child(2) .g-del');
    ok(!server.deleted, 'deleted on the first tap');
    await p.click('#trips .g-trip-row:nth-child(2) .g-del');
    await p.waitForFunction(() => ![...document.querySelectorAll('#trips .sbs-title')].some((x) => x.textContent === '新建的'), null, { timeout: 8000 });
    ok(server.deleted && server.deleted.p_slug === 'e', 'delete: ' + JSON.stringify(server.deleted));
    // the next visit shows the saved copy at once, before the server answers
    const cached = await p.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('group-home:')));
    ok(cached, 'nothing kept for the next visit');
    // 記一筆：快速記帳蓋在群組首頁上，不換頁；關掉就收起來
    await p.click('#addExpense');
    const q = await p.evaluate(() => { const f = document.querySelector('.g-quick iframe'); return f && f.getAttribute('src'); });
    ok(q && /quick=1/.test(q) && /embed=1/.test(q) && /\/group\//.test(p.url()), 'quick entry should open over the group home: ' + q);
    await p.evaluate(() => window.postMessage({ sbQuick: 'close' }, location.origin));
    await p.waitForFunction(() => document.querySelector('.g-quick')?.hidden === true, null, { timeout: 5000 });
    // 切換群組的選單：目前的群組打勾，最後一列是建立或加入
    await p.click('.g-pick');
    const menu = await p.evaluate(() => ({ on: document.querySelector('.g-gopt.is-on')?.dataset.gid, add: !!document.querySelector('.g-gmenu .g-gadd') }));
    ok(menu.on && menu.add, 'group menu: ' + JSON.stringify(menu));
    await p.click('.g-gopt[data-gid="g2"]');
    await p.waitForFunction(() => /還沒有旅遊行程/.test(document.getElementById('trips').textContent), null, { timeout: 8000 });
    ok(server.active === 'g2' && (await p.textContent('.g-name')) === '測試群', 'switching groups');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('the other pages and the trip settings edit and save', async () => {
  const server = fresh();
  server.trip = { version: 1, data: {}, can_edit: true };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#flights', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#page-flights.active .day-edit', { timeout: 15000 });
    await p.click('#page-flights .day-edit');
    await p.waitForSelector('dialog.te[open] .te-cards', { timeout: 15000 });
    ok((await p.textContent('.te-view[aria-current="page"]')) === '航班', 'did not open on the flights');
    await p.fill('.te-nested .te-card [name="flight"] >> nth=0', 'ZZ999');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    ok(server.saves.at(-1).p_data.FLIGHTS[0].entries[0].flight === 'ZZ999', 'the flight was not saved');
    ok(server.saves.at(-1).p_data.days.length === (await p.evaluate(() => days.length)), 'the days were lost');
    // contacts: add one
    await p.click('.te-view >> text=住宿與聯絡');
    await p.click('.te-cards >> nth=0 >> .te-chip');
    await p.fill('.te-cards >> nth=0 >> .te-card >> nth=-1 >> [name="name"]', '測試人');
    await p.fill('.te-cards >> nth=0 >> .te-card >> nth=-1 >> [name="phone"]', '0900-000-000');
    // packing: Enter adds the next item
    await p.click('.te-view >> text=行李清單');
    const first = p.locator('.te-strings .te-rich').first();
    await first.click(); await p.keyboard.press('End'); await p.keyboard.press('Enter'); await p.keyboard.type('新項目');
    // settings: the name
    await p.click('.te-view >> text=行程設定');
    await p.fill('.te-card [name="title"]', '改過的名稱');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForTimeout(200);
    const last = server.saves.at(-1).p_data;
    ok(last.CONTACTS.at(-1).name === '測試人' && last.PACKING[0].items[1] === '新項目' && last.TRIP.title === '改過的名稱', 'saved: ' + JSON.stringify([last.CONTACTS.at(-1), last.PACKING[0].items.slice(0, 2), last.TRIP]));
    ok(server.meta && server.meta.p_title === '改過的名稱', 'the group home name was not updated');
    await Promise.all([p.waitForNavigation({ timeout: 15000 }), p.click('.te-done')]);
    await p.waitForSelector('.day-page.active', { timeout: 15000 });
    const shown = await p.evaluate(() => [document.querySelector('h1.title').textContent, document.querySelector('#page-flights .flight-no')?.textContent,
      [...document.querySelectorAll('#page-contacts .contact-name')].map((x) => x.textContent).includes('測試人'), [...document.querySelectorAll('#page-packing .pack-text')].map((x) => x.textContent).includes('新項目'), location.hash]);
    ok(shown[0] === '改過的名稱' && shown[1] === 'ZZ999' && shown[2] && shown[3] && shown[4] === '#day-0', 'after 完成: ' + JSON.stringify(shown));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('packing ticks move from positions to words', async () => {
  const server = fresh();
  const ctxP = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#packing', false, server);
  try {
    const p = ctxP;
    await p.waitForSelector('#page-packing.active', { timeout: 15000 });
    await p.evaluate(() => { localStorage.setItem(TRIP.key + '-packing-v1', JSON.stringify({ 'p-0-1': true })); location.reload(); });
    await p.waitForSelector('#page-packing.active', { timeout: 15000 });
    const st = await p.evaluate(() => ({ checked: [...document.querySelectorAll('#page-packing input')].map((b) => b.checked), saved: JSON.parse(localStorage.getItem(TRIP.key + '-packing-v1')), key: document.querySelector('#page-packing input[data-old="p-0-1"]').dataset.key }));
    ok(st.checked[1] && st.checked.filter(Boolean).length === 1, 'ticks: ' + st.checked.join());
    ok(st.saved[st.key] === true && !st.saved['p-0-1'] && st.saved.__v2 === 1, 'saved: ' + JSON.stringify(st.saved));
  } finally { await ctxP.context().close(); }
});

await test('a trip made on the group home opens on the shared page, on 行程設定', async () => {
  const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const server = fresh();
  server.groups = [{ group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1'; server.people = { g1: [{ name: '甲', user_id: 'u1' }] }; server.trips = { g1: [] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#tiles:not([hidden])', { timeout: 15000 });
    await p.click('#newTripBtn');
    await p.click('#ntGo');
    ok(/名稱/.test(await p.textContent('#ntErr')), 'an empty name went through');
    await p.fill('#ntTitle', '<b>沖繩</b>');
    await p.fill('#ntStart', iso(30));
    await p.fill('#ntEnd', iso(33));
    await Promise.all([p.waitForNavigation({ timeout: 15000 }), p.click('#ntGo')]);
    ok(server.created.p_group_id === 'g1' && server.created.p_data.days.length === 4 && server.created.p_data.TRIP.start === iso(30), 'create_trip: ' + JSON.stringify(server.created).slice(0, 200));
    ok(/\/trip\/shared\/schedule\.html\?t=tnew123/.test(p.url()), 'went to ' + p.url());
    await p.waitForSelector('dialog.te[open]', { timeout: 15000 });
    ok((await p.textContent('.te-view[aria-current="page"]')) === '行程設定', 'did not open on the settings');
    const st = await p.evaluate(() => ({ title: document.querySelector('h1.title').textContent, doc: document.title, n: document.querySelectorAll('.day-page[id^="day-"]').length, key: TRIP.key, wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    ok(st.title === '沖繩' && st.n === 4 && st.key === 'trip-tnew123' && !st.wide, 'shared page: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('the shared page says so when there is no trip', async () => {
  const a = await openStubbed('/trip/shared/schedule.html', true, fresh());
  try {
    await a.waitForSelector('.cloud-missing', { timeout: 15000 });
    ok(/行程代號/.test(await a.textContent('.cloud-missing')), 'no slug');
  } finally { await a.context().close(); }
  const b = await openStubbed('/trip/shared/schedule.html?t=tgone', true, fresh());
  try {
    await b.waitForSelector('.cloud-missing', { timeout: 15000 });
    ok(/找不到/.test(await b.textContent('.cloud-missing')), 'not found');
    ok(!b.errs.length, b.errs.join('; '));
  } finally { await b.context().close(); }
});

await test('text with links is edited as it looks, and links are added with two boxes', async () => {
  const server = fresh();
  const day = { date: '1/1（一）', theme: 'X', route: '', hotel: '', items: [{ type: 'activity', tag: 'sight', time: '10:00', text: '去 <a href="https://example.com">官網</a> 看', map: '' }] };
  server.trip = { version: 1, data: { days: [day], INFO: {}, COORDS: {} }, can_edit: true };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open] .te-row', { timeout: 15000 });
    await p.click('.te-row[data-i="0"] .te-r-body');
    const ed = p.locator('.te-form .te-rich').first();
    ok((await ed.innerText()).trim() === '去 官網 看', 'shown as: ' + (await ed.innerText()));
    // put the caret at the end and add a second link
    await ed.click(); await p.keyboard.press('End');
    await p.click('.te-form .te-tool >> text=連結');
    await p.fill('.te-link-row input[aria-label="連結文字"]', '地圖');
    await p.fill('.te-link-row input[aria-label="網址"]', 'maps.example.com/x');
    await p.click('.te-link-row .te-btn.primary');
    await p.click('.te-form [type="submit"]');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    const text = server.saves.at(-1).p_data.days[0].items[0].text;
    ok(/<a href="https:\/\/example\.com"[^>]*>官網<\/a>/.test(text) && /<a href="https:\/\/maps\.example\.com\/x"[^>]*>地圖<\/a>/.test(text), 'saved: ' + text);
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('an item opens for editing inside its own card, and the trip page leads back to the group home', async () => {
  const server = fresh();
  const day = { date: '1/1（一）', theme: 'X', route: '', hotel: '', items: [
    { type: 'activity', tag: 'sight', time: '10:00', text: '甲', map: '' },
    { type: 'note', text: '乙' }] };
  server.trip = { version: 1, data: { days: [day], INFO: {}, COORDS: {} }, can_edit: true };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#day-0', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    ok((await p.getAttribute('.sb-top .sb-home', 'href')) === '/group/index.html', 'no way back to the group home in the top bar');
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open] .te-row', { timeout: 15000 });
    const inPlace = await p.evaluate(() => ({ editing: document.documentElement.classList.contains('te-editing'), modal: document.querySelector('dialog.te').matches(':modal'), main: getComputedStyle(document.getElementById('main')).display, top: getComputedStyle(document.querySelector('.sb-top')).display }));
    ok(inPlace.editing && !inPlace.modal && inPlace.main === 'none' && inPlace.top === 'none', 'the page itself should turn into the editor: ' + JSON.stringify(inPlace));
    await p.click('.te-row[data-i="0"] .te-r-body');
    let st = await p.evaluate(() => ({ open: [...document.querySelectorAll('.te-row.is-open')].map((x) => x.dataset.i), form: !!document.querySelector('.te-row.is-open > form'), panel: document.querySelector('.te-panel').hidden, list: !document.querySelector('.te-scroll').hidden }));
    ok(st.open.join() === '0' && st.form && st.panel && st.list, 'opened in place: ' + JSON.stringify(st));
    // change it, then open the other card: the first closes and keeps the change
    await p.fill('.te-row.is-open input[name="time"]', '11:30');
    await p.click('.te-row[data-i="1"] .te-r-body');
    st = await p.evaluate(() => ({ open: [...document.querySelectorAll('.te-row.is-open')].map((x) => x.dataset.i), first: document.querySelector('.te-row[data-i="0"] .te-r-k').textContent }));
    ok(st.open.join() === '1' && /11:30/.test(st.first), 'switching cards: ' + JSON.stringify(st));
    await p.click('.te-row.is-open [type="submit"]');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存' && !document.querySelector('.te-row.is-open'), null, { timeout: 8000 });
    ok(server.saves.at(-1).p_data.days[0].items[0].time === '11:30', 'saved: ' + JSON.stringify(server.saves.at(-1)?.p_data.days[0].items[0]));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('contacts: held back for people outside the group, and dropped from a signed-out copy', async () => {
  const server = fresh();
  server.trip = { version: 2, data: {}, can_edit: false, locked: true };
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#contacts', true, server);
  try {
    await p.waitForSelector('#page-contacts.active', { timeout: 15000 });
    await p.waitForSelector('#contactsUnlock', { timeout: 15000 });
    ok(!(await p.$('#page-contacts .contact-name')), 'phone numbers shown');
    // a copy saved while signed in still holds the contacts: signed out, they are not shown
    await p.evaluate(() => localStorage.setItem(TRIP_CLOUD.cacheKey, JSON.stringify({ version: 2, data: { CONTACTS: [{ name: '甲', phone: '0900' }] } })));
    await p.reload(); await p.waitForSelector('#page-contacts.active', { timeout: 15000 });
    const st = await p.evaluate(() => ({ shown: document.querySelectorAll('#page-contacts .contact-name').length, kept: JSON.parse(localStorage.getItem(TRIP_CLOUD.cacheKey)).data.CONTACTS }));
    ok(st.shown === 0 && st.kept === undefined, 'signed-out copy: ' + JSON.stringify(st));
  } finally { await p.context().close(); }
});

await test('an empty day shows no map box, and an open page switches to a newer copy by itself', async () => {
  const server = fresh();
  server.trip = { version: 4, data: { days: [{ date: '1/1（一）', theme: '空', items: [] }, { date: '1/2（二）', theme: 'B', items: [] }], INFO: {}, COORDS: {} }, can_edit: false };
  const p = await openStubbed('/trip/shared/schedule.html?t=tempty#day-0', true, server);
  try {
    await p.waitForSelector('#day-0.active', { timeout: 15000 });
    const st = await p.evaluate(() => ({ map: !!document.getElementById('daymap-0'), empty: !!document.querySelector('#day-0 .day-empty') }));
    ok(!st.map && st.empty, 'empty day: ' + JSON.stringify(st));
    // 別人在第一天加了一個景點：頁面原地換成新內容（不重新載入），並說一聲是誰改的
    await p.evaluate(() => { window.__notReloaded = 1; });
    server.trip.data.days[0].items = [{ type: 'activity', tag: 'sight', time: '10:00', text: '新加的景點', map: '' }];
    server.trip.by = '小美';
    server.bump = 1;
    await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await p.waitForSelector('.cloud-update.is-note', { timeout: 10000 });
    const live = await p.evaluate(() => ({ kept: window.__notReloaded === 1, text: document.querySelector('#day-0 .timeline')?.textContent || '', note: document.querySelector('.cloud-update.is-note').textContent, active: document.getElementById('day-0').classList.contains('active') }));
    ok(live.kept && /新加的景點/.test(live.text) && /小美 剛更新了行程/.test(live.note) && live.active && /#day-0/.test(p.url()), 'live refresh in place: ' + JSON.stringify(live));
    ok(!(await p.$('#cloudUpdate')), 'no manual update bar');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('new dates: the editor offers to add days and write the dates again', async () => {
  const server = fresh();
  server.trip = { version: 1, can_edit: true, data: { days: [{ date: '3/1（一）', theme: 'A', items: [] }, { date: '3/2（二）', theme: 'B', items: [] }], INFO: {}, COORDS: {}, TRIP: { title: 'T', start: '2027-03-01', end: '2027-03-02' } } };
  const p = await openStubbed('/trip/shared/schedule.html?t=tdates#day-0', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open]', { timeout: 15000 });
    await p.click('.te-view >> text=行程設定');
    ok(!(await p.$('.te-fit button')), 'offered before anything changed');
    await p.fill('.te-card [name="end"]', '2027-03-04');
    await p.click('.te-fit button');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForTimeout(200);
    const d = server.saves.at(-1).p_data.days;
    ok(d.length === 4 && d[3].date === '3/4（四）' && d[0].theme === 'A', 'days: ' + JSON.stringify(d.map((x) => x.date)));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('editor pickers: designed dropdown, calendar and time picker instead of the native ones', async () => {
  const server = fresh();
  server.trip = { version: 1, can_edit: true, data: { days: [{ date: '3/1（一）', theme: 'A', items: [{ type: 'activity', time: '09:00', text: '散步', tag: 'sight' }] }, { date: '3/2（二）', theme: 'B', items: [] }], INFO: {}, COORDS: {}, TRIP: { title: 'T', start: '2027-03-01', end: '2027-03-02' } } };
  const p = await openStubbed('/trip/shared/schedule.html?t=tpick#day-0', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#day-0.active .day-edit', { timeout: 15000 });
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open] .te-row', { timeout: 15000 });
    await p.click('.te-row[data-i="0"] .te-r-body');
    // 類型：原生 select 藏起來，按鈕打開清單（手機從下方滑出），選「用餐」
    ok(await p.evaluate(() => { const s = document.querySelector('.te-form select[name="tag"]'); return s && s.classList.contains('tp-native') && s.getBoundingClientRect().width <= 1; }), 'the native select is still showing');
    ok((await p.textContent('.te-form .tp-sel .tp-val')) === '景點', 'the dropdown does not show the current type');
    await p.click('.te-form .tp-sel');
    await p.waitForSelector('dialog.te .tp-pop.is-sheet .tp-opt', { timeout: 5000 });
    ok(await p.evaluate(() => document.activeElement?.getAttribute('aria-selected') === 'true'), 'focus did not go to the chosen option');
    await p.click('.tp-pop .tp-opt >> text=用餐');
    ok(!(await p.$('.tp-pop')), 'the list did not close');
    ok((await p.textContent('.te-form .tp-sel .tp-val')) === '用餐' && (await p.inputValue('.te-form select[name="tag"]')) === 'meal', 'the pick did not reach the form');
    await p.click('.te-form [type="submit"]');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    ok(server.saves.at(-1).p_data.days[0].items[0].tag === 'meal', 'the new type was not saved');
    // 回程日：日曆從那個月打開，出發日有標記；Escape 只關日曆、不關編輯器
    await p.click('.te-view >> text=行程設定');
    const whens = await p.$$('.te-card .tp-when');
    ok(whens.length === 3, 'date/time buttons: ' + whens.length);
    ok((await p.textContent('.te-card .tp-when >> nth=1')).includes('2027/03/02（二）'), 'the return date button does not show the date');
    await p.click('.te-card .tp-when >> nth=1');
    await p.waitForSelector('.tp-cal .tp-day', { timeout: 5000 });
    ok((await p.textContent('.tp-cal-t')) === '2027 年 3 月', 'calendar month: ' + await p.textContent('.tp-cal-t'));
    ok(!!(await p.$('.tp-day.is-pair[data-iso="2027-03-01"]')), 'the start date is not marked');
    await p.keyboard.press('Escape');
    ok(!(await p.$('.tp-pop')) && await p.isVisible('dialog.te[open]'), 'Escape closed the editor too');
    await p.click('.te-card .tp-when >> nth=1');
    await p.waitForSelector('.tp-cal .tp-day', { timeout: 5000 });
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
    ok((await p.inputValue('.te-card [name="end"]')) === '2027-03-04', 'keyboard pick: ' + await p.inputValue('.te-card [name="end"]'));
    await p.click('.te-fit button');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForTimeout(200);
    ok(server.saves.at(-1).p_data.days.length === 4, 'days after the new return date: ' + server.saves.at(-1).p_data.days.length);
    // 起飛時間：先選時、再選分就存好
    await p.click('.te-card .tp-when >> nth=2');
    await p.waitForSelector('.tp-time .tp-opt', { timeout: 5000 });
    await p.click('.tp-col[data-k="h"] .tp-opt >> text=13');
    await p.click('.tp-col[data-k="m"] .tp-opt >> text=45');
    ok((await p.inputValue('.te-card [name="time"]')) === '13:45' && (await p.textContent('.te-card .tp-when >> nth=2')).includes('13:45'), 'time pick: ' + await p.inputValue('.te-card [name="time"]'));
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForTimeout(200);
    ok(/T13:45/.test(server.saves.at(-1).p_data.TRIP.departISO || ''), 'departure time: ' + server.saves.at(-1).p_data.TRIP.departISO);
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('holiday: the same picture-book header on the group pages and Splitbill', async () => {
  const server = fresh();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1';
  server.people = { g1: [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }] };
  const p = await openStubbed('/group/members.html?holiday=christmas', true, server, { signedIn: true, time: new Date('2026-07-15T10:00:00') })   /* an ordinary day: on a real holiday the scene stays after ?holiday=off */;
  try {
    for(const path of ['/group/members.html', '/group/settings.html', '/splitbill/settings.html']){
      if(path !== '/group/members.html') await p.goto(BASE + path);
      await p.waitForSelector('.sb-scene .bk-line', { state: 'attached', timeout: 15000 });
      const st = await p.evaluate(() => ({ chip: !!document.querySelector('.sb-holiday-greet'), defs: !!document.getElementById('bk-defs'), sky: document.querySelector('.sb-scene').style.getPropertyValue('--scene-sky'), wide: document.documentElement.scrollWidth > innerWidth + 1 }));
      ok(st.chip && st.defs && st.sky && !st.wide, path + ': ' + JSON.stringify(st));
    }
    // dark mode redraws with a light ink line
    await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await p.waitForFunction(() => document.querySelector('.sb-scene') && document.querySelector('.sb-scene').style.getPropertyValue('--scene-sky') === '#16261F', null, { timeout: 5000 });
    await p.goto(BASE + '/group/members.html?holiday=off');
    await p.waitForSelector('.app-header', { timeout: 15000 });
    await p.waitForTimeout(300);
    ok(!(await p.$('.sb-scene')), 'no scene after the preview is turned off');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('holiday: dressed from two days before until the day after, with the greeting and no countdown', async () => {
  const people = [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }], start = () => { const s = fresh(); s.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }]; s.active = 'g1'; s.people = { g1: people }; return s; };
  await Promise.all([[[2026, 11, 21], null, null, null], [[2026, 11, 22], '聖誕快樂', 'christmas', null], [[2026, 11, 26], '聖誕快樂', 'christmas', null], [[2027, 8, 14], '中秋節快樂', 'midautumn', null], [[2027, 8, 15], '中秋節快樂', 'midautumn', 'midautumn']].map(async ([d, text, dressed, today], i) => {
    const p = await openStubbed(i % 2 || d[0] > 2026 ? '/group/members.html' : '/splitbill/summary.html', true, start(), { signedIn: true, time: new Date(...d, 12) });   // Splitbill asks for a new sign-in months later, so 2027 uses the group page
    try {
      if (dressed) await p.waitForSelector('.sb-scene', { state: 'attached', timeout: 15000 }); else { await p.waitForSelector('.title-row', { state: 'attached', timeout: 15000 }); await p.waitForTimeout(800); }
      const st = await p.evaluate(() => ({ text: document.querySelector('.sb-holiday-greet')?.textContent ?? null, dressed: document.documentElement.getAttribute('data-holiday'), today: window.splitbillHolidayToday(), scene: !!document.querySelector('.sb-scene') }));
      ok(st.text === text && st.dressed === dressed && st.today === today && st.scene === !!dressed, d.join('/') + ' ' + JSON.stringify(st)); ok(!p.errs.length, p.errs.join('; '));
      if (process.env.SHOT_DIR) { await p.waitForTimeout(1200); await p.screenshot({ path: process.env.SHOT_DIR + '/hol-' + i + '.png', clip: { x: 0, y: 0, width: 375, height: 420 } }); }
    } finally { await p.context().close(); }
  }));
});

await test('New Year: a countdown under the title, at midnight Taipei 101 turns the year and the label shows it, once, and again on a tap', async () => {
  const people = [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }], start = () => { const s = fresh(); s.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }]; s.active = 'g1'; s.people = { g1: people }; return s; };
  const look = (p) => p.evaluate(() => { const seen = (q) => { const e = document.querySelector(q); return !!e && Number(getComputedStyle(e).opacity) > .5; }, chip = document.querySelector('.sb-holiday-greet'), c = document.querySelector('.sb-scene-c').getBoundingClientRect(), h = document.querySelector('.app-header').getBoundingClientRect();
    return { year: chip.textContent, tap: chip.tagName === 'BUTTON', old: seen('.ny-old'), now: seen('.ny-new'), above: Math.round(h.bottom - c.top), off: Math.round(Math.abs(h.left + h.width / 2 - c.left - c.width / 2)), wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
  const is = (s, year, tap, old, when) => ok((year.test ? year.test(s.year) : s.year === year) && s.tap === tap && s.old === old && s.now === !old && s.above <= 2 && s.off <= 1 && !s.wide, when + ': ' + JSON.stringify(s));
  const phase = (p, c) => p.waitForFunction((c) => document.querySelector('.sb-scene')?.classList.contains(c), c, { timeout: 15000 });
  const p = await openStubbed('/group/members.html', true, start(), { signedIn: true, time: new Date(2026, 11, 31, 23, 59, 47) });
  try {
    await phase(p, 'is-eve'); is(await look(p), /^新年倒數 0:(09|1[0-3])$/, false, true, 'the last evening');
    await phase(p, 'is-count'); await p.waitForTimeout(100); is(await look(p), /^新年倒數 0:0[5-8]$/, false, true, 'the last seconds');
    await phase(p, 'is-turn'); const at = await p.evaluate(() => Date.now() - new Date(2027, 0, 1).getTime()); ok(at >= 0 && at < 1500, 'the year turned ' + at + ' ms after midnight');
    await p.waitForTimeout(1300); is(await look(p), '2027年', true, false, 'after midnight');
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.sb-scene-c', { state: 'attached', timeout: 15000 }); await p.waitForTimeout(300);
    ok(!(await p.$('.sb-scene.is-count, .sb-scene.is-turn')), 'the next page plays it again'); is(await look(p), '2027年', true, false, 'the next page');
    await p.click('.sb-holiday-greet'); await phase(p, 'is-count'); await phase(p, 'is-turn');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  // the days before count to 1 January, the last day counts the hours
  for (const [time, text] of [[new Date(2026, 11, 27, 12), /^新年倒數 5 天$/], [new Date(2026, 11, 30, 12), /^新年倒數 2 天$/], [new Date(2026, 11, 31, 20, 47, 10), /^新年倒數 3:1[12]:\d\d$/]]) {
    const q = await openStubbed('/group/members.html', true, start(), { signedIn: true, time });
    try { await q.waitForSelector('.sb-holiday-greet', { state: 'attached', timeout: 15000 }); const t = await q.textContent('.sb-holiday-greet'); ok(text.test(t), time.toDateString() + ': ' + t); } finally { await q.context().close(); }
  }
  // opened on New Year's Day: plays by itself; with reduced motion the new year is simply there
  for (const calm of [false, true]) {
    const q = await openStubbed('/group/icon.svg', false, start(), { signedIn: true, time: new Date(2027, 0, 1, 9) });
    try {
      if (calm) await q.emulateMedia({ reducedMotion: 'reduce' });
      await q.goto(BASE + '/group/members.html'); await q.waitForSelector('.sb-scene-c', { state: 'attached', timeout: 15000 });
      if (!calm) { await phase(q, 'is-turn'); await q.waitForTimeout(1300); }
      ok(!calm || !(await q.$('.sb-scene.is-count, .sb-scene.is-turn')), 'moves although motion is reduced'); is(await look(q), '2027年', true, false, 'New Year\'s Day' + (calm ? ', reduced motion' : ''));
      ok(!q.errs.length, q.errs.join('; '));
    } finally { await q.context().close(); }
  }
});

await test('settings: group and account on the group home, preferences on Splitbill; both sign-in pages work', async () => {
  const server = fresh();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1';
  server.people = { g1: [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }] };
  const p = await openStubbed('/group/settings.html?tab=account', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#settingsTabAccount:not(.hidden) #deleteAccountBtn', { timeout: 15000 });
    const st = await p.evaluate(() => ({ tabs: [...document.querySelectorAll('#settingsTabs [data-settings-tab]')].map((b) => b.dataset.settingsTab).join(),
      prefs: document.getElementById('settingsTabPrefs').classList.contains('hidden'), wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    ok(st.tabs === 'group,account,general' && st.prefs && !st.wide, 'group settings: ' + JSON.stringify(st));
    // 一般: dark mode, language, holiday, app download and version are shared by every feature
    await p.click('[data-settings-tab="general"]');
    await p.waitForSelector('#settingsTabGeneral:not(.hidden) #settingsThemeBtn', { timeout: 5000 });
    const gen = await p.evaluate(() => ({ lang: !!document.querySelector('#settingsTabGeneral #settingsLangSelect'), hol: !!document.querySelector('#settingsTabGeneral #holidayToggle'), apk: !!document.querySelector('#settingsTabGeneral #apkDownloadRow'), pai: !!document.querySelector('#settingsTabGeneral .sb-nag-setting'), pie: !!document.querySelector('.g-set-head .title-row.has-pie .sb-title-pie'), ver: document.getElementById('settingsVerNum').textContent }));
    ok(gen.lang && gen.hol && gen.apk && gen.pai && gen.pie && /^v\d+/.test(gen.ver), 'general tab: ' + JSON.stringify(gen));
    await p.click('[data-settings-tab="group"]');
    await p.waitForSelector('#settingsTabGroup:not(.hidden) #leaveGroupBtn', { timeout: 5000 });
    ok(!p.errs.length, p.errs.join('; '));
    // Splitbill: preferences only; the old group / account links go to the group home
    await p.goto(BASE + '/splitbill/settings.html');
    await p.waitForSelector('#settingsTabPrefs:not(.hidden) #currencyModalOpenBtn', { timeout: 15000 });
    ok(!(await p.isVisible('#settingsThemeBtn')), 'dark mode moved out of Splitbill settings');
    ok(!(await p.$('#settingsTabPrefs .sb-nag-setting')), 'Pie settings moved to group settings');
    const sb = await p.evaluate(() => ({ bar: getComputedStyle(document.getElementById('settingsTabs')).display, moved: !!document.querySelector('.sbs-moved a[href="/group/settings.html"]') }));
    ok(sb.bar === 'none' && sb.moved, 'Splitbill settings: ' + JSON.stringify(sb));
    await p.goto(BASE + '/splitbill/settings.html?tab=group');
    await p.waitForURL(/\/group\/settings\.html\?tab=group$/, { timeout: 10000 });
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  // signed out: Splitbill's own sign-in page still works, and the group settings page sends you to the group sign-in
  const out = await openStubbed('/splitbill/index.html', true, fresh());
  try {
    await out.waitForSelector('#loginScreen #authSubmitBtn', { state: 'visible', timeout: 15000 });
    ok((await out.textContent('#loginAppTitle')) === '帳務系統', 'Splitbill sign-in title');
    await out.goto(BASE + '/group/settings.html?tab=group');
    await out.waitForURL(/\/group\/index\.html$/, { timeout: 10000 });
    ok((await out.evaluate(() => localStorage.getItem('splitbill-post-login-redirect'))) === '../group/settings.html?tab=group', 'the way back after sign-in');
    ok(!out.errs.length, out.errs.join('; '));
  } finally { await out.context().close(); }
});

await test('on the day: moves fold to one line, now is marked, stops get times, and the page speaks the chosen language', async () => {
  const server = fresh();
  const items = [
    { type: 'activity', tag: 'food', time: '07:30', text: '早餐', map: '' },
    { type: 'transit', mode: 'rail', from: '甲站', ft: '08:00', to: '乙站', tt: '08:30', line: 'L1', price: '¥300', transfer: '' },
    { type: 'transit', mode: 'bus', from: '乙站', ft: '08:40', to: '丙站', tt: '09:00', line: 'B2', price: '¥200', transfer: '' },
    { type: 'activity', tag: 'sight', time: '', text: '丙公園', map: '' },
    { type: 'transit', mode: 'rail', from: '丙站', ft: '11:00', to: '丁站', tt: '11:40', line: 'L3', price: '¥500', transfer: '' },
    { type: 'activity', tag: 'sight', time: '12:00', text: '丁城', map: '' }];
  server.trip = { version: 1, can_edit: true, data: { days: [{ date: '3/1（一）', theme: 'A', items }, { date: '3/2（二）', theme: 'B', items: [] }], INFO: {}, COORDS: {}, TRIP: { title: 'T', start: '2027-03-01', end: '2027-03-02', departISO: '2027-03-01T08:00:00+08:00' } } };
  const p = await openStubbed('/trip/shared/schedule.html?t=tday', true, server, { signedIn: true, time: new Date(2027, 2, 1, 10, 0) });
  try {
    await p.waitForSelector('#day-0.active .move-sum', { timeout: 15000 });
    let st = await p.evaluate(() => {
      const mv = [...document.querySelectorAll('#day-0 .move')];
      return { n: mv.length, title: mv[0].querySelector('.ms-title').textContent, meta: mv[0].querySelector('.ms-meta').textContent,
        folded: mv.map((m) => m.classList.contains('is-folded')), past: mv[0].classList.contains('is-past'), next: mv[1].classList.contains('is-next'),
        pill: !!mv[1].querySelector('.move-sum .next-pill'), now: document.querySelector('#day-0 .now-line')?.textContent,
        nowBefore: document.querySelector('#day-0 .now-line')?.nextElementSibling === mv[1], est: document.querySelectorAll('#day-0 .activity .time.est')[0]?.textContent,
        wide: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    ok(st.n === 2 && st.title === '移動：甲站 → 丙站' && /2 段/.test(st.meta) && /08:00–09:00/.test(st.meta) && /¥500/.test(st.meta), 'folded line: ' + JSON.stringify(st));
    ok(st.folded.join() === 'true,false' && st.past && st.next && st.pill, 'today: ' + JSON.stringify(st));
    ok(st.now === '現在 10:00' && st.nowBefore && st.est === '約 09:00' && !st.wide, 'now and times: ' + JSON.stringify(st));
    await p.locator('#day-0 .move .move-sum').first().click();
    ok(await p.$eval('#day-0 .move', (m) => !m.classList.contains('is-folded') && m.querySelector('.move-sum').getAttribute('aria-expanded') === 'true' && m.querySelectorAll('.row-transit').length === 2), 'tapping the line does not show the legs');

    // editor: insert a section under the first item; it offers a title from the legs after it
    await p.click('#day-0 .day-edit');
    await p.waitForSelector('dialog.te[open] .te-row', { timeout: 15000 });
    await p.click('.te-row[data-i="0"] .te-r-body');
    await p.click('.te-row.is-open .te-ins-b');
    await p.click('.te-row.is-open .te-ins .te-chip:nth-child(3)');
    st = await p.evaluate(() => ({ at: [...document.querySelectorAll('.te-list > .te-row')].findIndex((r) => r.classList.contains('is-new')), idea: document.querySelector('.te-row.is-new .te-idea')?.textContent }));
    ok(st.at === 1 && /移動：甲站 → 丙站/.test(st.idea || ''), 'insert below: ' + JSON.stringify(st));
    await p.click('.te-row.is-new .te-idea');
    await p.click('.te-row.is-new [type="submit"]');
    await p.waitForFunction(() => document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    const saved = server.saves.at(-1).p_data.days[0].items;
    ok(saved.length === 7 && saved[1].type === 'section' && saved[1].label === '移動：甲站 → 丙站' && saved[2].from === '甲站', 'saved: ' + JSON.stringify(saved.slice(0, 3)));
    // 先有分段再有行程：最下面只有「新增分段」，行程、交通、備註從每一段底部的「加到這一段」加，加在這一段最後面
    st = await p.evaluate(() => ({ bottom: [...document.querySelectorAll('.te-add-seg .te-chip')].map((b) => b.textContent), bars: [...document.querySelectorAll('.te-seg-add .te-seg-add-k')].map((b) => b.textContent) }));
    ok(st.bottom.join() === '＋ 新增分段' && st.bars.join() === '加在這裡,加到這一段', 'section first: ' + JSON.stringify(st));
    await p.click('.te-seg-add.in-seg .te-chip:nth-of-type(3)');
    await p.locator('.te-row.is-new [contenteditable]').first().fill('最後一筆');
    await p.click('.te-row.is-new [type="submit"]');
    await p.waitForFunction((n) => (window.__saves || 0) >= 0 && document.querySelector('.te-status')?.textContent === '已儲存', null, { timeout: 8000 });
    await p.waitForFunction(() => document.querySelectorAll('.te-list > .te-row').length === 8, null, { timeout: 8000 });
    await p.waitForTimeout(1200);
    const saved2 = server.saves.at(-1).p_data.days[0].items;
    ok(saved2.length === 8 && saved2[7].type === 'note' && /最後一筆/.test(saved2[7].text), 'added to the end of the section: ' + JSON.stringify(saved2.at(-1)));
    // 移到…：第一筆（還不在任何分段裡）移到「移動：甲站 → 丙站」那段的最後面，再按「復原」放回來
    const first = JSON.stringify(saved2[0]);
    const dayItems = () => p.evaluate(() => [...document.querySelectorAll('.te-list > .te-row')].map((r) => r.querySelector('.te-r-t')?.textContent));
    const before = await dayItems();
    await p.click('.te-row[data-i="0"] .te-r-body');
    await p.click('.te-row.is-open .te-move-b');
    await p.click('.te-row.is-open .te-moveto .te-chip');
    let after = await dayItems();
    ok(after.at(-1) === before[0] && after.length === before.length, 'move to section: ' + JSON.stringify({ before, after }));
    ok(/已移到「移動：甲站 → 丙站」/.test(await p.textContent('.te-toast')), 'move toast');
    await p.click('.te-toast button');
    after = await dayItems();
    ok(JSON.stringify(after) === JSON.stringify(before), 'undo move: ' + JSON.stringify(after));
    // 刪除後可以復原
    await p.click('.te-row[data-i="0"] .te-r-body');
    await p.click('.te-row.is-open .te-btn.danger');
    ok((await dayItems()).length === before.length - 1 && /已刪除/.test(await p.textContent('.te-toast')), 'delete shows undo');
    await p.click('.te-toast button');
    ok(JSON.stringify(await dayItems()) === JSON.stringify(before), 'undo delete');
    await p.waitForTimeout(1500);
    ok(JSON.stringify(server.saves.at(-1).p_data.days[0].items[0]) === first, 'after undo the saved trip is as before');
    // 拖曳：抓住第一筆的把手一路拖到最下面，要能跨過好幾列（被拖的那列不能被拿出來放回去，否則拖一格就停）
    const g = await p.locator('.te-row[data-i="0"] .te-grip').boundingBox();
    const lastRow = await p.locator('.te-list > .te-row').last().boundingBox();
    await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down();
    for (let k = 1; k <= 12; k++) await p.mouse.move(g.x + g.width / 2, g.y + (lastRow.y + lastRow.height + 4 - g.y) * k / 12, { steps: 2 });
    await p.mouse.up();
    after = await dayItems();
    ok(after.at(-1) === before[0], 'drag to the bottom: ' + JSON.stringify(after));
    ok(!p.errs.length, p.errs.join('; '));

    // English, as chosen in Splitbill or with the menu's language button
    await p.evaluate(() => localStorage.setItem('splitbill-lang', 'en'));
    await p.goto(BASE + '/trip/shared/schedule.html?t=tday', { waitUntil: 'load' });
    await p.waitForSelector('#day-0.active .move-sum', { timeout: 15000 });
    st = await p.evaluate(() => ({ home: document.querySelector('.sb-home-lbl').textContent, now: document.querySelector('#day-0 .now-line')?.textContent, lang: document.querySelector('[data-act="lang"] .lbl').textContent, menu: document.querySelector('.sb-menu-lbl').textContent }));
    ok(st.home === 'Group' && st.now === 'Now 10:00' && st.lang === 'English' && st.menu === 'Menu', 'English: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

/* ---------- group polls: a small stand-in for the poll RPCs (blind and anonymous are kept back the same way the database does) ---------- */
function pollEngine(me = 'm1') {
  const db = { me, polls: [], options: [], votes: [], vetoes: [], members: [{ id: 'm1', name: '甲' }, { id: 'm2', name: '乙' }, { id: 'm3', name: '丙' }], seq: 0, calls: [] };
  const id = (p) => (p === 'p' ? 'a' : 'b') + '0000000-0000-4000-8000-' + String(++db.seq).padStart(12, '0');
  const isOpen = (p) => !p.closed_at && (!p.closes_at || Date.parse(p.closes_at) > Date.now());
  const revealed = (p) => !p.blind || !isOpen(p);
  const elig = (p) => db.members.map((m) => m.id).filter((m) => !p || !p.voter_ids || p.voter_ids.includes(m));
  const opts = (pid) => db.options.filter((o) => o.poll_id === pid);
  const tally = (p) => opts(p.id).map((o) => { const v = db.votes.filter((x) => x.option_id === o.id);
    const out = db.vetoes.some((x) => x.option_id === o.id);
    if (p.ranked || p.bracket) return { o: o.id, yes: v.reduce((s, x) => s + (4 - x.value), 0), maybe: v.filter((x) => x.value === 1).length, no: 0, out };
    if (p.score) return { o: o.id, yes: v.length ? Math.round(v.reduce((s, x) => s + x.value, 0) / v.length * 100) : 0, maybe: v.length, no: 0, out };
    if (p.points) return { o: o.id, yes: v.reduce((s, x) => s + x.value, 0), maybe: v.length, no: 0, out };
    return { o: o.id, yes: v.filter((x) => x.value === 2 || (p.kind !== 'date' && x.value === 1)).length, maybe: p.kind === 'date' ? v.filter((x) => x.value === 1).length : 0, no: v.filter((x) => x.value === 0).length, out }; });
  const voters = (pid) => [...new Set(db.votes.filter((v) => v.poll_id === pid).map((v) => v.member_id))];
  db.vote = (pid, member, picks) => { db.votes = db.votes.filter((v) => !(v.poll_id === pid && v.member_id === member)); picks.forEach(([o, v, n]) => db.votes.push({ poll_id: pid, option_id: o, member_id: member, value: v, n: n ?? null }));
    const p = db.polls.find((x) => x.id === pid);
    if (p.threshold != null) { const need = p.threshold === 0 ? Math.floor(elig(p).length / 2) + 1 : p.threshold;
      if (tally(p).some((t) => !t.out && !(p.kind === 'yesno' && opts(p.id).find((o) => o.id === t.o).label === 'abstain') && t.yes >= need)) { p.closed_at = new Date().toISOString(); return; } }
    if (p.blind && elig(p).every((m) => voters(pid).includes(m))) p.closed_at = new Date().toISOString(); };
  const nums = (p) => p.kind === 'number' ? db.votes.filter((v) => v.poll_id === p.id && v.n != null).map((v) => v.n).sort((a, c) => a - c) : null;
  db.rpc = {
    my_group_id: () => 'g1',
    create_poll: (b) => { db.calls.push(['create', b]); const opt = ['choice', 'place'].includes(b.p_kind), plain = opt && !b.p_ranked && !b.p_swipe && !b.p_bracket && !b.p_score && !b.p_points;
      const p = { id: id('p'), group_id: b.p_group_id, created_by: db.me, kind: b.p_kind, title: b.p_title, note: b.p_note, multi: plain && !!b.p_multi, ranked: !!b.p_ranked, swipe: !!b.p_swipe, bracket: !!b.p_bracket, veto: plain && !!b.p_veto,
        score: opt && !!b.p_score, points: opt && !!b.p_points, threshold: b.p_threshold ?? null, voter_ids: b.p_voters || null, max_picks: b.p_max_picks ?? null, remind_before: !!b.p_remind, unit: b.p_unit || null,
        blind: b.p_blind, anonymous: b.p_anonymous, allow_add: b.p_allow_add, closes_at: b.p_closes_at, closed_at: null, reminded_at: null, tiebreak: null, event_id: null, created_at: new Date().toISOString() };
      db.polls.push(p);
      if (b.p_kind === 'yesno') ['yes', 'no'].concat(b.p_abstain ? ['abstain'] : []).forEach((l, i) => db.options.push({ id: id('o'), poll_id: p.id, label: l, day: null, sort: i }));
      if (b.p_kind === 'number') db.options.push({ id: id('o'), poll_id: p.id, label: 'value', day: null, sort: 0 });
      if (b.p_kind !== 'yesno' && b.p_kind !== 'number') (b.p_options || []).forEach((x, i) => db.options.push(b.p_kind === 'date' ? { id: id('o'), poll_id: p.id, day: x, label: null, sort: i } : typeof x === 'object' ? { id: id('o'), poll_id: p.id, label: x.label, lat: x.lat ?? null, lng: x.lng ?? null, address: x.address ?? null, image: x.image ?? null, url: x.url ?? null, day: null, sort: i } : { id: id('o'), poll_id: p.id, label: x, day: null, sort: i })); return p.id; },
    cast_veto: (b) => { db.calls.push(['veto', b]); const p = db.polls.find((x) => x.id === b.p_poll); if (!p.veto) return 'BAD'; db.vetoes = db.vetoes.filter((x) => !(x.poll_id === p.id && x.member_id === db.me));
      if (b.p_option) { db.votes = db.votes.filter((v) => !(v.option_id === b.p_option && v.member_id === db.me)); db.vetoes.push({ poll_id: p.id, option_id: b.p_option, member_id: db.me }); } return 'OK'; },
    cast_vote: (b) => { db.calls.push(['vote', b]); const p = db.polls.find((x) => x.id === b.p_poll); if (!elig(p).includes(db.me)) return 'FORBIDDEN'; if (!isOpen(p)) return 'CLOSED';
      const vs = b.p_votes; if (p.multi && p.max_picks && vs.length > p.max_picks) return 'BAD'; if (p.points && vs.reduce((a, x) => a + x.v, 0) > 10) return 'BAD';
      if (p.score && vs.some((x) => x.v < 1 || x.v > 5)) return 'BAD'; if (p.kind === 'number' && vs.some((x) => typeof x.n !== 'number')) return 'BAD';
      db.vote(p.id, db.me, vs.map((x) => [x.o, x.v, p.kind === 'number' ? x.n : null])); return 'OK'; },
    remind_poll: (b) => { db.calls.push(['remind', b]); return elig(db.polls.find((x) => x.id === b.p_poll)).filter((m) => m !== db.me && !voters(b.p_poll).includes(m)).length; },
    edit_poll: (b) => { db.calls.push(['edit', b]); const p = db.polls.find((x) => x.id === b.p_poll); if (!p) return 'GONE'; if (p.created_by !== db.me) return 'FORBIDDEN'; if (!isOpen(p)) return 'CLOSED';
      const m = b.p_more || {}, had = elig(p); const multi = p.kind !== 'date' && !p.ranked && !p.swipe && !p.bracket && (b.p_multi ?? p.multi);
      if (p.multi && !multi) { const n = {}; db.votes.filter((v) => v.poll_id === p.id).forEach((v) => { n[v.member_id] = (n[v.member_id] || 0) + 1; }); if (Object.values(n).some((x) => x > 1)) return 'MULTI_TAKEN'; }
      if (p.anonymous && b.p_anonymous === false) return 'ANON_LOCKED';
      if (b.p_set_close && b.p_closes_at && Date.parse(b.p_closes_at) <= Date.now() + 60e3) return 'BAD_CLOSE';
      const max = multi ? ('max_picks' in m ? m.max_picks : p.max_picks) : null, cnt = {}; db.votes.filter((v) => v.poll_id === p.id).forEach((v) => { cnt[v.member_id] = (cnt[v.member_id] || 0) + 1; });
      if (max && Object.values(cnt).some((x) => x > max)) return 'MAX_TAKEN';
      const vo = 'voters' in m ? m.voters : p.voter_ids; if (vo && had.some((e) => !vo.includes(e) && cnt[e])) return 'VOTER_VOTED';
      Object.assign(p, { max_picks: max, voter_ids: vo, threshold: 'threshold' in m ? m.threshold : p.threshold, unit: 'unit' in m ? m.unit || null : p.unit, remind_before: 'remind' in m ? m.remind : p.remind_before });
      Object.assign(p, { title: b.p_title.trim(), multi, blind: b.p_blind ?? p.blind, anonymous: p.anonymous || !!b.p_anonymous, closes_at: b.p_set_close ? b.p_closes_at : p.closes_at }); return 'OK'; },
    close_poll: (b) => { db.polls.find((x) => x.id === b.p_poll).closed_at = new Date().toISOString(); return 'OK'; },
    delete_poll: (b) => { db.polls = db.polls.filter((x) => x.id !== b.p_poll); return 'OK'; },
    // 平手擲骰子：測試裡固定挑並列的最後一個，看得出不是「本來就第一個」
    roll_tiebreak: (b) => { db.calls.push(['dice', b]); const p = db.polls.find((x) => x.id === b.p_poll); if (p.created_by !== db.me) return 'FORBIDDEN'; if (isOpen(p)) return 'OPEN'; if (p.tiebreak) return 'DONE';
      const t = tally(p), max = Math.max(...t.map((x) => x.yes)), tied = t.filter((x) => x.yes === max && max > 0); if (tied.length < 2) return 'NO_TIE'; p.tiebreak = tied[tied.length - 1].o; return 'OK'; },
    link_poll_event: (b) => { const p = db.polls.find((x) => x.id === b.p_poll); p.event_id = b.p_event; return 'OK'; },
    add_poll_option: (b) => { const pp = db.polls.find((x) => x.id === b.p_poll); if (!pp || !pp.allow_add) throw new Error('forbidden'); const o = { id: id('o'), poll_id: b.p_poll, label: b.p_label, day: null, sort: 99 }; db.options.push(o); return o.id; },
    poll_detail: (b) => { const p = db.polls.find((x) => x.id === b.p_poll); if (!p) return null; const rev = revealed(p);
      return { ...p, limited: !!p.voter_ids, me: db.me, open: isOpen(p), revealed: rev, nums: rev ? nums(p) : null, options: opts(p.id).map((o) => ({ id: o.id, label: o.label, day: o.day, by: db.me, lat: o.lat ?? null, lng: o.lng ?? null, address: o.address ?? null, image: o.image ?? null, url: o.url ?? null })),
        my_veto: (db.vetoes.find((x) => x.poll_id === p.id && x.member_id === db.me) || {}).option_id || null,
        vetoes: rev ? db.vetoes.filter((x) => x.poll_id === p.id).map((x) => ({ o: x.option_id, m: p.anonymous ? null : x.member_id })) : null, members: db.members, eligible: elig(p), voters: voters(p.id),
        mine: db.votes.filter((v) => v.poll_id === p.id && v.member_id === db.me).map((v) => ({ o: v.option_id, v: v.value, n: v.n ?? null })), tally: rev ? tally(p) : null,
        ballots: rev && !p.anonymous ? db.votes.filter((v) => v.poll_id === p.id).map((v) => ({ o: v.option_id, m: v.member_id, v: v.value, n: v.n ?? null })) : null }; },
    group_polls: (b) => db.polls.map((p) => ({ id: p.id, kind: p.kind, title: p.title, ranked: p.ranked, score: p.score, points: p.points, unit: p.unit, blind: p.blind, anonymous: p.anonymous, multi: p.multi, closes_at: p.closes_at, closed_at: p.closed_at, created_at: p.created_at,
      can_vote: elig(p).includes(db.me), nums: revealed(p) ? nums(p) : null,
      creator: '甲', open: isOpen(p), event_id: p.event_id, tiebreak: p.tiebreak ? (({ label, day }) => ({ label, day }))(opts(p.id).find((o) => o.id === p.tiebreak)) : null, revealed: revealed(p), eligible: elig(p).length, voted: voters(p.id).length, i_voted: voters(p.id).includes(db.me),
      top: revealed(p) ? tally(p).filter((t) => !(p.kind === 'yesno' && opts(p.id).find((o) => o.id === t.o).label === 'abstain')).map((t) => ({ ...t, label: opts(p.id).find((o) => o.id === t.o).label, day: opts(p.id).find((o) => o.id === t.o).day })).sort((a, c) => c.yes - a.yes || c.maybe - a.maybe) : null }))
  };
  return db;
}
function pollServer() {
  const server = fresh(), db = pollEngine();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1';
  server.people = { g1: [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }, { id: 'm2', group_id: 'g1', name: '乙', user_id: 'u2' }, { id: 'm3', group_id: 'g1', name: '丙', user_id: 'u3' }] };
  server.trips = { g1: [] };
  server.rpc = db.rpc; server.db = db;
  return server;
}

await test('events: the group home lists events with polls — join first, then yours; the old Splitbill address moves over', async () => {
  const server = pollServer();
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  server.rest = { events: () => [
    { id: 'e2', title: '夜景', event_date: day(9), location: '擎天崗', capacity: null, deadline: null, status: 'open', event_registrations: [{ member_id: 'm1', status: 'going' }, { member_id: 'm2', status: 'going' }] },
    { id: 'e1', title: '燒肉', event_date: day(12), location: '中山', capacity: 8, deadline: day(5), status: 'open', event_registrations: [{ member_id: 'm2', status: 'going' }] }] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#polls .p-row', { timeout: 15000 });
    const st = await p.evaluate(() => ({
      rows: [...document.querySelectorAll('#polls .p-row')].map((a) => [a.querySelector('.sbs-title').textContent, a.getAttribute('href'), (a.querySelector('.p-go, .g-ev-n, .p-ring') || {}).textContent]),
      badge: document.getElementById('pollTodo'), add: document.getElementById('newEventBtn').getAttribute('href'), empty: !document.getElementById('pollEmpty').hidden }));
    ok(st.rows.length === 2 && st.rows[0][0] === '燒肉' && st.rows[0][1] === '/group/events.html?open=e1' && st.rows[0][2] === '報名', 'the event waiting for me comes first: ' + JSON.stringify(st.rows));
    ok(st.rows[1][0] === '夜景' && st.rows[1][2] === '2 人', 'the event I joined shows how many go: ' + JSON.stringify(st.rows[1]));
    ok(st.badge === null && st.add === '/group/events.html?new=1' && !st.empty, 'no badge, + menu links: ' + JSON.stringify(st));
    await p.goto(BASE + '/splitbill/events.html?open=e1');
    await p.waitForURL(/\/group\/events\.html\?open=e1$/, { timeout: 15000 });
  } finally { await p.close(); }
});

await test('polls: a place poll ties, the starter rolls the dice, the result opens an event filled in, and the poll links to it', async () => {
  const server = pollServer(), db = server.db;
  const pid = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'place', p_title: '晚餐去哪家？', p_note: null, p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['一蘭', '屋台'] });
  const [o1, o2] = db.options.filter((o) => o.poll_id === pid);
  db.vote(pid, 'm2', [[o1.id, 1]]); db.vote(pid, 'm3', [[o2.id, 1]]); db.rpc.close_poll({ p_poll: pid });
  let insertedEvent = null;
  server.rest = { events: (u, body) => { if (body) { insertedEvent = Array.isArray(body) ? body[0] : body; return { id: 'e9' }; } return []; }, event_registrations: () => [] };
  const p = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-dice-btn', { timeout: 15000 });
    ok(await p.locator('.p-map').count() === 2, 'each place has a map button');
    ok(await p.locator('.p-evlink').count() === 0, 'no event button while it is still a tie');
    await p.click('.p-dice-btn');
    await p.waitForSelector('.p-result.is-dice', { timeout: 15000 });
    const st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, lead: document.querySelector('.p-opt.is-lead .p-opt-label').textContent, ev: document.querySelector('.p-evlink').getAttribute('href') }));
    ok(st.v === '屋台' && st.lead === '屋台', 'the dice result is shown and marked: ' + JSON.stringify(st));
    const q = new URLSearchParams(st.ev.split('?')[1]);
    ok(st.ev.startsWith('/group/events.html?') && q.get('location') === '屋台' && q.get('title') === '晚餐去哪家' && q.get('poll') === pid, 'make-an-event carries the place: ' + st.ev);
    await p.click('.p-evlink');
    await p.waitForSelector('#eventFormModal.show', { timeout: 15000 });
    const f = await p.evaluate(() => ({ t: document.getElementById('evTitle').value, l: document.getElementById('evLocation').value }));
    ok(f.t === '晚餐去哪家' && f.l === '屋台', 'the event form is filled in: ' + JSON.stringify(f));
    await p.fill('#evAmount', '500');
    await p.click('#eventFormSubmit');
    await p.waitForFunction(() => !document.querySelector('#eventFormModal.show'), null, { timeout: 15000 }).catch(async () => { throw new Error('form: ' + await p.textContent('#eventFormMsg') + ' / ' + server.calls.slice(-4).join(' ') + ' / ' + (p.errs || []).join(';')); });
    ok(insertedEvent && insertedEvent.location === '屋台', 'the event is saved with the place');
    ok(db.polls.find((x) => x.id === pid).event_id === 'e9', 'the poll now points at the event');
  } finally { await p.close(); }
});

// 共用清單的假資料庫：list_items / list_add / list_update
function listEngine(me = 'm1') {
  const items = [];
  let n = 0;
  return { items, rpc: {
    list_items: () => ({ me, members: [{ id: 'm1', name: '甲' }, { id: 'm2', name: '乙' }, { id: 'm3', name: '丙' }], items: items.map((x) => ({ ...x })) }),
    list_add: (b) => { const id = 'c' + (++n); items.push({ id, label: b.p_label, claimed_by: b.p_claim ? me : null, done: false, by: me, kind: b.p_kind, target: b.p_target }); return id; },
    list_update: (b) => { const i = items.find((x) => x.id === b.p_item); if (!i) return 'GONE';
      if (b.p_action === 'claim') { if (i.claimed_by && i.claimed_by !== me) return 'TAKEN'; i.claimed_by = me; }
      else if (b.p_action === 'unclaim') i.claimed_by = null; else if (b.p_action === 'done') i.done = true; else if (b.p_action === 'undone') i.done = false;
      else if (b.p_action === 'remove') items.splice(items.indexOf(i), 1); return 'OK'; } } };
}
const dayAhead = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

await test('group home: a first visit shows the page outline; an empty group gets buttons to start; the balance rolls to a new value', async () => {
  const server = pollServer();
  server.rest = { events: () => [] };
  server.rpc.group_activity = () => [];
  server.bal = [{ member_id: 'm1', currency: 'TWD', balance: 100 }];
  server.delay = 1200;
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#home.is-skel .g-skel-row', { timeout: 8000 });
    server.delay = 0;
    await p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false', null, { timeout: 15000 });
    const st = await p.evaluate(() => ({
      skel: document.querySelectorAll('.g-skel-row, .g-skel-bar').length + (document.getElementById('home').classList.contains('is-skel') ? 100 : 0),
      ev: document.getElementById('emptyEventBtn').offsetParent !== null, poll: document.getElementById('emptyPollBtn').getAttribute('href'),
      trip: (document.querySelector('#trips .g-empty .g-empty-btn') || {}).textContent, act: (document.querySelector('#actList .g-empty b') || {}).textContent }));
    ok(st.skel === 0, 'outline replaced by the real page: ' + st.skel);
    ok(st.ev && st.poll === '/group/poll.html?new=1&g=g1', 'empty events and polls offer both buttons: ' + JSON.stringify(st));
    ok(st.trip === '建立第一個行程' && /30 天/.test(st.act || ''), 'empty trips and activity explain themselves: ' + JSON.stringify(st));
    await p.click('#trips .g-empty .g-empty-btn');
    ok(!(await p.evaluate(() => document.getElementById('newTrip').hidden)), 'the trip button opens the new-trip form');
    // 記一筆存好之後（快速記帳回報 saved）：餘額重讀，數字從舊的滾到新的
    await p.waitForFunction(() => document.querySelector('.g-quick'), null, { timeout: 8000 });
    server.bal = [{ member_id: 'm1', currency: 'TWD', balance: 900 }];
    await p.evaluate(() => window.postMessage({ sbQuick: 'saved' }, location.origin));
    const mid = await p.waitForFunction(() => { const n = document.querySelector('#balance .g-amt-n'); const v = n && Number(n.textContent.replace(/[^0-9]/g, '')); return v > 100 && v < 900 ? v : false; }, null, { timeout: 4000, polling: 16 }).then((h) => h.jsonValue()).catch(() => null);
    await p.waitForFunction(() => /900/.test(document.getElementById('balance').textContent), null, { timeout: 4000 }).catch(async () => { throw new Error('balance: ' + await p.textContent('#balance') + ' mid=' + mid + ' calls=' + server.calls.filter((c) => /balances/.test(c)).length); });
    ok(mid != null, 'the number passed through values in between');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.close(); }
});

await test('members page: invite code, invite links, roles and creator-only actions', async () => {
  const server = pollServer();
  const calls = [];
  const links = [{ token: 'tok111111111', created_by_name: '乙', mine: false, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 3 * 86400000).toISOString(), max_uses: 1, uses: 0 }];
  const group = { id: 'g1', name: '美食殿堂', invite_code: 'ab12cd34', created_by: 'u1' };
  server.rest = {
    groups: () => group,
    members: () => [{ id: 'm1', name: '甲', user_id: 'u1', left_at: null, merged_into: null }, { id: 'm2', name: '乙', user_id: 'u2', left_at: null, merged_into: null },
      { id: 'm3', name: '丙', user_id: 'u3', left_at: null, merged_into: null }, { id: 'm4', name: '丁', user_id: null, left_at: null, merged_into: null },
      { id: 'm5', name: '戊', user_id: 'u5', left_at: '2026-01-01T00:00:00Z', merged_into: null }],
    group_admins: () => [{ user_id: 'u2' }],
    events: () => [], event_registrations: () => [],
    member_claims: () => [{ id: 'c1', placeholder_id: 'm4', claimant_id: 'm3', status: 'pending' }]
  };
  server.bal = [{ member_id: 'm3', currency: 'TWD', balance: -300 }];
  Object.assign(server.rpc, {
    list_invite_links: () => links,
    create_invite_link: (b) => { calls.push(['create', b]); links.unshift({ token: 'new222222222', created_by_name: '甲', mine: true, created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 86400000).toISOString(), max_uses: null, uses: 0 }); return 'new222222222'; },
    reset_invite_code: () => { calls.push(['reset']); return 'zz99yy88'; },
    remove_member: () => ({ __error: 'this member still has an unsettled balance' }),
    get_member_payment_accounts: () => [],
    decide_member_claim: (b) => { calls.push(['claim', b]); return null; }
  });
  const p = await openStubbed('/group/members.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.m-list .m-row', { timeout: 15000 });
    let st = await p.evaluate(() => ({
      code: document.querySelector('.m-code').textContent,
      rows: [...document.querySelectorAll('.m-list .m-name')].map((n) => n.textContent),
      links: document.querySelectorAll('.m-link').length,
      left: document.querySelector('.m-left summary').textContent,
      owes: document.querySelector('.m-sub .is-owes')?.textContent }));
    ok(st.code === 'AB12 CD34' && st.rows.length === 4 && /甲你建立者/.test(st.rows[0]) && /乙管理員/.test(st.rows[1]) && /丁還沒註冊有人認領/.test(st.rows[2]), 'members and roles: ' + JSON.stringify(st));
    ok(st.links === 1 && /1/.test(st.left) && /300/.test(st.owes || ''), 'links, left and balance: ' + JSON.stringify(st));
    // 開一條 1 天、只能用一次的連結
    await p.click('.m-link-toggle');
    await p.click('.m-days [role=radio]:first-child');
    await p.check('#mOnce');
    await p.click('.m-go');
    await p.waitForSelector('.m-made input');
    const made = await p.inputValue('.m-made input');
    ok(/\/group\/index\.html\?join=new222222222$/.test(made) && JSON.stringify(calls[0]) === JSON.stringify(['create', { p_group_id: 'g1', p_days: 1, p_once: true }]), 'link made: ' + made + ' ' + JSON.stringify(calls));
    // 建立者打開丙：設為管理員、轉讓建立者、移出群組；有欠款移不掉
    await p.click('.m-list .m-row:nth-child(4) .m-head');
    const acts = await p.evaluate(() => [...document.querySelectorAll('.m-row.is-open .m-act')].map((x) => x.textContent));
    ok(acts.join('|') === '設為管理員|轉讓建立者|移出群組', 'creator actions: ' + acts.join('|'));
    await p.click('.m-row.is-open .m-act.is-danger');
    await p.click('#sbDialogActions button:last-child');
    await p.waitForFunction(() => /結清/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    // 認領：管理員直接在成員頁同意
    await p.click('.m-list .m-row:nth-child(3) .m-head');
    await p.click('.m-claim .m-act.is-primary');
    await p.waitForFunction(() => document.getElementById('saved').textContent === '已更新', null, { timeout: 5000 });
    ok(calls.some((c) => c[0] === 'claim' && c[1].p_claim === 'c1' && c[1].p_approve === true), 'claim approved: ' + JSON.stringify(calls));
    // 連結撤銷收在「⋯」裡
    await p.click('.m-link .m-more');
    ok(await p.isVisible('.m-menu[data-open] .m-menu-item.is-danger'), 'revoke menu');
    await p.keyboard.press('Escape');
    // 重設邀請碼
    await p.click('[data-focus=reset]');
    await p.click('#sbDialogActions button:last-child');
    await p.waitForFunction(() => document.querySelector('.m-code').textContent === 'ZZ99 YY88', null, { timeout: 5000 });
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.close(); }
});

await test('members page: add someone not signed up, "this is me", delete, undo a claim', async () => {
  const server = pollServer();
  const calls = [];
  server.rest = {
    groups: () => ({ id: 'g1', name: '美食殿堂', invite_code: 'ab12cd34', created_by: 'u1' }),
    members: () => [{ id: 'm1', name: '甲', user_id: 'u1', left_at: null, merged_into: null }, { id: 'm2', name: '乙', user_id: 'u2', left_at: null, merged_into: null },
      { id: 'm4', name: '丁', user_id: null, left_at: null, merged_into: null }, { id: 'm6', name: '庚', user_id: null, left_at: null, merged_into: null },
      { id: 'm7', name: '阿七', user_id: null, left_at: null, merged_into: 'm2' }],
    group_admins: () => [], events: () => [], event_registrations: () => [],
    member_claims: () => [{ id: 'c9', placeholder_id: 'm7', claimant_id: 'm2', status: 'approved', decided_at: new Date(Date.now() - 3600000).toISOString() }]
  };
  server.bal = [{ member_id: 'm6', currency: 'TWD', balance: 120 }];
  Object.assign(server.rpc, {
    list_invite_links: () => [], get_member_payment_accounts: () => [],
    create_placeholder_member: (b) => { calls.push(['add', b]); return 'm9'; },
    remove_placeholder_member: (b) => { calls.push(['del', b]); return null; },
    request_member_claim: (b) => { calls.push(['me', b]); return 'approved'; },
    cancel_member_claim: (b) => { calls.push(['undo', b]); return 0; }
  });
  const p = await openStubbed('/group/members.html', true, server, { signedIn: true });
  const done = () => p.waitForFunction(() => /已/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
  try {
    await p.waitForSelector('.m-list .m-row', { timeout: 15000 });
    // 已生效的認領：清單上方可以取消
    ok(/乙 已經認領「阿七」/.test(await p.textContent('.m-undo')), 'undo note shown');
    await p.click('.m-undo .m-act');
    await p.click('#sbDialogActions button:last-child');
    await done();
    ok(calls.some((c) => c[0] === 'undo' && c[1].p_claim === 'c9'), 'undo sent: ' + JSON.stringify(calls));
    // 新增：按了才在原地打開輸入框，Enter 送出
    ok(!(await p.$('#mAddName')), 'add box starts closed');
    await p.click('.m-add-btn');
    ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'mAddName'), 'focus moves into the name field');
    await p.press('#mAddName', 'Enter');
    ok(/請輸入名字/.test(await p.textContent('.m-add-err')), 'empty name is caught');
    await p.fill('#mAddName', '小美');
    await p.press('#mAddName', 'Enter');
    await p.waitForFunction(() => /已新增「小美」/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    ok(calls.some((c) => c[0] === 'add' && c[1].p_name === '小美') && !(await p.$('#mAddName')), 'added and closed: ' + JSON.stringify(calls));
    // 還沒註冊、沒欠款：這是我＋刪除；有欠款的不能刪
    await p.locator('.m-row', { hasText: '庚' }).locator('.m-head').click();
    const geng = await p.evaluate(() => [...document.querySelectorAll('.m-row.is-open .m-act')].map((x) => x.textContent));
    ok(geng.join('|') === '這是我', 'unsettled placeholder can only be claimed: ' + geng.join('|'));
    await p.locator('.m-row', { hasText: '丁' }).locator('.m-head').click();
    const ding = await p.evaluate(() => [...document.querySelectorAll('.m-row.is-open .m-act')].map((x) => x.textContent));
    ok(ding.join('|') === '這是我|刪除這個成員', 'settled placeholder actions: ' + ding.join('|'));
    await p.click('.m-row.is-open .m-danger .m-act');
    await p.click('#sbDialogActions button:last-child');
    await done();
    ok(calls.some((c) => c[0] === 'del' && c[1].p_member === 'm4'), 'delete sent: ' + JSON.stringify(calls));
    if(!(await p.$('.m-row.is-open'))) await p.locator('.m-row', { hasText: '丁' }).locator('.m-head').click();
    await p.click('.m-row.is-open .m-acts .m-act');
    await p.click('#sbDialogActions button:last-child');
    for(let i = 0; i < 50 && !calls.some((c) => c[0] === 'me'); i++) await p.waitForTimeout(100);
    ok(calls.some((c) => c[0] === 'me' && c[1].p_placeholder === 'm4'), '"this is me" sent: ' + JSON.stringify(calls));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.close(); }
});

await test('group home: recent activity lists who did what', async () => {
  const server = pollServer();
  const now = new Date().setHours(12, 0, 0, 0);   // 固定在中午：半夜跑的時候「5 分鐘前」才不會變成昨天
  server.rpc.group_activity = () => [
    { t: 'expense', at: new Date(now - 5 * 60000).toISOString(), who: 'm2', title: '晚餐', amount: 1200, currency: 'TWD', id: 'x1' },
    { t: 'join', at: new Date(now - 3 * 3600000).toISOString(), who: 'm3', title: '燒肉', id: 'e1' },
    { t: 'poll', at: new Date(now - 2 * 86400000).toISOString(), who: 'm1', title: '吃哪家', id: 'p1' }];
  server.rest = { events: () => [] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true, time: now });
  try {
    await p.waitForSelector('#actList .g-act-row', { timeout: 15000 });
    const st = await p.evaluate(() => ({
      act: [...document.querySelectorAll('#actList .g-act-row')].map((a) => [a.querySelector('.g-act-txt').textContent, a.getAttribute('href'), a.querySelector('time').textContent]),
      days: [...document.querySelectorAll('#actList .g-act-day')].map((d) => d.textContent),
      amt: (document.querySelector('#actList .g-act-amt') || {}).textContent, more: document.getElementById('actMore').hidden, sec: document.getElementById('actSec').hidden }));
    ok(!st.sec && st.act.length === 3 && st.act[0][0] === '乙 記了「晚餐」' && st.act[0][1] === '/splitbill/currency.html?c=TWD&openExpense=x1' && st.act[0][2] === '5 分鐘前', 'expense line: ' + JSON.stringify(st.act[0]));
    ok(st.act[1][0] === '丙 報名「燒肉」' && /^(3 小時前|\d\d:\d\d)$/.test(st.act[1][2]) && st.act[2][0] === '甲 發起投票「吃哪家」' && st.act[2][1] === '/group/poll.html?id=p1' && /^\d\d:\d\d$/.test(st.act[2][2]), 'join and poll lines: ' + JSON.stringify(st.act));
    ok(st.days[0] === '今天' && st.days.length >= 2 && st.days.length <= 3 && !st.days.includes('今天', 1), 'grouped by day: ' + JSON.stringify(st.days));
    ok(/1,200/.test(st.amt || '') && st.more, 'amount shown, no "more" for three: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.close(); }
});

await test('events: each open event has a shared bring-list — add, claim, and the count shows on the card', async () => {
  const server = pollServer(), L = listEngine();
  Object.assign(server.rpc, L.rpc);
  server.rest = {
    events: () => [{ id: 'e5', group_id: 'g1', title: '烤肉', event_date: dayAhead(3), location: null, note: null, currency: 'TWD', fee_mode: 'per_person', fee_amount: 300, capacity: null, deadline: null, status: 'open', created_by: 'm1' }],
    event_registrations: () => [{ event_id: 'e5', member_id: 'm1', status: 'going' }] };
  const p = await openStubbed('/group/events.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.ev-card[data-id="e5"] .ev-listbox', { timeout: 15000 });
    await p.click('.ev-card[data-id="e5"] .ev-listbox > summary');
    await p.fill('.ev-card[data-id="e5"] .gl-in', '木炭');
    await p.press('.ev-card[data-id="e5"] .gl-in', 'Enter');
    await p.waitForSelector('.ev-card[data-id="e5"] .gl-item', { timeout: 8000 });
    await p.click('.ev-card[data-id="e5"] .gl-btn.is-claim');
    await p.waitForFunction(() => document.querySelector('.ev-card[data-id="e5"] .gl-who'), null, { timeout: 8000 });
    ok(await p.evaluate(() => !!document.querySelector('.ev-card[data-id="e5"] .gl-who.is-new') && document.activeElement && document.activeElement.textContent === '取消'), 'the claimer slides in and focus stays on the row');
    ok(L.items.length === 1 && L.items[0].label === '木炭' && L.items[0].kind === 'event' && L.items[0].target === 'e5' && L.items[0].claimed_by === 'm1', 'item added and claimed: ' + JSON.stringify(L.items));
    ok(/0 \/ 1/.test(await p.textContent('.ev-card[data-id="e5"] .ev-listbox-n')), 'count on the summary');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.close(); }
});

await test('trip page: signed-in members get a shared bring-list under the packing list', async () => {
  const server = fresh(), L = listEngine();
  server.trip = { version: 3, data: {}, can_edit: true };
  server.rpc = L.rpc;
  const p = await openStubbed('/trip/' + TRIPS[0] + '/schedule.html#packing', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#page-packing .gl', { timeout: 15000 });
    await p.fill('#page-packing .gl-in', '延長線');
    await p.click('#page-packing .gl-add .gl-btn');
    await p.waitForSelector('#page-packing .gl-item', { timeout: 8000 });
    await p.click('#page-packing .gl-check');
    await p.waitForSelector('#page-packing .gl-item.is-done.is-just-done', { timeout: 1000 });
    ok(L.items[0].kind === 'trip' && L.items[0].target === TRIPS[0] && L.items[0].done, 'trip item: ' + JSON.stringify(L.items));
    ok(/1 \/ 1/.test(await p.textContent('#page-packing .gl-prog')), 'progress');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: a ranked poll — tap in order, untap renumbers, points decide the winner', async () => {
  const server = pollServer(), db = server.db;
  const p = await openStubbed('/group/poll.html?new=1&g=g1', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    await p.fill('#pTitle', '尾牙吃什麼');
    const ins = p.locator('.p-optin input[type=text]:not(.p-url)');
    await ins.nth(0).fill('火鍋'); await ins.nth(0).press('Enter'); await ins.nth(1).fill('燒肉'); await ins.nth(1).press('Enter'); await ins.nth(2).fill('拉麵'); await ins.nth(2).press('Enter'); await ins.nth(3).fill('壽司');
    await p.click('label[for="pMulti"]');
    await p.click('.p-mode[data-m="ranked"]');
    ok(await p.locator('label[for="pMulti"]').isHidden(), 'ranked hides multi');
    // custom deadline: down to the minute; too soon is caught
    await p.click('.p-close[data-k="custom"]');
    const ymdT = (n) => { const x = new Date(Date.now() + n * 86400e3); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    ok(await p.isVisible('#pCloseDate') && await p.isVisible('#pCloseTime') && !(await p.$('.p-cday')), 'custom is one date and one time field');
    await p.fill('#pCloseDate', ymdT(0)); await p.fill('#pCloseTime', '00:01');
    ok(/5 分鐘以後/.test(await p.textContent('.p-csum')), 'a past deadline is caught');
    await p.fill('#pCloseDate', ymdT(1)); await p.fill('#pCloseTime', '21:00');
    ok(/21:00/.test(await p.textContent('.p-csum')) && /還有/.test(await p.textContent('.p-csum')), 'tomorrow 21:00 is spelled out');
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(300); await p.screenshot({ path: process.env.SHOT_DIR + '/poll-deadline.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await p.fill('#pCloseDate', '2030-01-02'); await p.fill('#pCloseTime', '21:35');
    ok(/1\/2（三） 21:35/.test(await p.textContent('.p-csum')), 'custom deadline spelled out: ' + await p.textContent('.p-csum'));
    await p.click('.p-submit');
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_ranked === true && made.p_multi === false, 'created ranked, not multi: ' + JSON.stringify(made));
    ok(made.p_closes_at === await p.evaluate(() => new Date('2030-01-02T21:35').toISOString()), 'custom deadline saved: ' + made.p_closes_at);
    ok(/排序/.test(await p.textContent('#chips')) && /最多排 3 名/.test(await p.textContent('.p-board-head')), 'ranked chip and hint');
    const pid = db.polls[0].id, o = db.options.filter((x) => x.poll_id === pid).map((x) => x.id);
    // tap 燒肉, 火鍋, 拉麵 → 1, 2, 3; a fourth tap is refused; untap 燒肉 → 火鍋 1, 拉麵 2
    await p.click('.p-opt >> nth=1'); await p.click('.p-opt >> nth=0'); await p.click('.p-opt >> nth=2');
    let marks = await p.evaluate(() => [...document.querySelectorAll('.p-opt .p-mark')].map((x) => x.textContent));
    ok(marks.join() === '2,1,3,', 'numbers in tap order: ' + marks);
    await p.click('.p-opt >> nth=3');
    ok(/最多排 3 名/.test(await p.textContent('#saved')), 'a fourth pick is refused');
    await p.click('.p-opt >> nth=1');
    marks = await p.evaluate(() => [...document.querySelectorAll('.p-opt .p-mark')].map((x) => x.textContent));
    ok(marks.join() === '1,,2,', 'untap renumbers: ' + marks);
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const mine = db.votes.filter((v) => v.member_id === 'm1').map((v) => [o.indexOf(v.option_id), v.value]).sort();
    ok(JSON.stringify(mine) === '[[0,1],[2,2]]', 'saved ranks: ' + JSON.stringify(mine));
    // 乙: 燒肉 > 火鍋 ; 丙: 燒肉 — 火鍋 3+2=5 (1 first), 燒肉 3+3=6 (2 firsts), 拉麵 2
    db.vote(pid, 'm2', [[o[1], 1], [o[0], 2]]); db.vote(pid, 'm3', [[o[1], 1]]);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    const st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent, counts: [...document.querySelectorAll('.p-count')].map((c) => c.textContent) }));
    ok(st.v === '燒肉' && /6 分/.test(st.s) && /2 人排第 1/.test(st.s) && st.counts.join() === '5 分,6 分,2 分,0 分', 'points: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: swipe cards, a veto knocks an option out, head-to-head crowns a champion', async () => {
  const server = pollServer(), db = server.db;
  const sw = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '週末去哪玩', p_note: null, p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['海邊', '山上', '市區'], p_swipe: true, p_veto: true });
  const so = db.options.filter((x) => x.poll_id === sw).map((x) => x.id);
  let p = await openStubbed('/group/poll.html?id=' + sw, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-card:not(.is-under)', { timeout: 15000 });
    ok(/1 \/ 3/.test(await p.textContent('.p-deck')) && /海邊/.test(await p.textContent('.p-card:not(.is-under)')), 'first card: ' + await p.textContent('.p-deck'));
    await p.click('.p-swipe-b.is-yes');
    await p.waitForFunction(() => /山上/.test(document.querySelector('.p-card:not(.is-under)')?.textContent || ''), null, { timeout: 5000 });
    await p.focus('.p-card:not(.is-under)'); await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => /市區/.test(document.querySelector('.p-card:not(.is-under)')?.textContent || ''), null, { timeout: 5000 });
    await p.click('.p-swipe-b.is-yes');
    await p.waitForSelector('.p-opts', { timeout: 5000 });
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const mine = () => db.votes.filter((v) => v.member_id === 'm1' && v.poll_id === sw).map((v) => [so.indexOf(v.option_id), v.value]).sort().join('|');
    ok(mine() === '0,1|1,0|2,1', 'swipes saved: ' + mine());
    ok(!db.polls.find((x) => x.id === sw).veto && !(await p.$('.p-veto')), 'swipe polls have no veto');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  // veto (plain polls only) 市區: my vote on it goes away, it is crossed out and out of the result
  const pv = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '週末去哪玩 2', p_note: null, p_multi: true, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['山上', '海邊', '市區'], p_veto: true });
  const vo = db.options.filter((x) => x.poll_id === pv).map((x) => x.id);
  p = await openStubbed('/group/poll.html?id=' + pv, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    await p.click('.p-opt >> nth=2'); await p.click('#voteBar .p-bar-go');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    db.vote(pv, 'm2', [[vo[1], 1]]); db.vote(pv, 'm3', [[vo[2], 1]]);
    const mine = () => db.votes.filter((v) => v.member_id === 'm1' && v.poll_id === pv).map((v) => vo.indexOf(v.option_id)).join('|');
    await p.click('.p-opt-wrap:nth-child(3) .p-veto');
    await p.waitForFunction(() => document.querySelectorAll('.p-opt.is-out').length === 1, null, { timeout: 5000 });
    ok(db.vetoes.length === 1 && db.vetoes[0].option_id === vo[2] && mine() === '', 'veto saved, own vote dropped: ' + mine());
    const st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v')?.textContent, out: document.querySelector('.p-count.is-out')?.textContent }));
    ok(st.v === '海邊' && /被否決/.test(st.out), 'vetoed option is out: ' + JSON.stringify(st));
    await p.click('.p-opt.is-out');
    ok(/先收回/.test(await p.textContent('#saved')), 'cannot vote for your own veto');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  // head-to-head: 4 options, always pick the left one; champion 1, runner-up 2, two semifinal losers 3
  const br = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '吉祥物', p_note: null, p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['貓', '狗', '兔', '熊'], p_bracket: true });
  p = await openStubbed('/group/poll.html?id=' + br, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-duel-go', { timeout: 15000 });
    await p.click('.p-duel-go');
    for (let i = 0; i < 3; i++) { await p.waitForSelector('.p-duel-pick:not(.is-win)', { timeout: 5000 }); await p.click('.p-duel-pick >> nth=0'); await p.waitForTimeout(400); }
    await p.waitForSelector('.p-duel-end', { timeout: 5000 });
    const champ = await p.textContent('.p-duel-end .p-duel-v');
    await p.click('.p-duel-end .btn');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const v = db.votes.filter((x) => x.poll_id === br && x.member_id === 'm1').map((x) => x.value).sort().join();
    const won = db.options.find((o) => o.id === db.votes.find((x) => x.poll_id === br && x.member_id === 'm1' && x.value === 1).option_id).label;
    ok(v === '1,2,3,3' && won === champ, 'bracket saved: ' + v + ' champ ' + champ + '/' + won);
    ok(/你的冠軍/.test(await p.textContent('.p-duel-card')) && (await p.textContent('.p-duel-card .p-duel-v')) === champ, 'champion shown on the page');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: start a blind poll, vote, the rest vote, and the result is revealed; the group home lists it', async () => {
  const server = pollServer(), db = server.db;
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false', null, { timeout: 15000 });
    let st = await p.evaluate(() => ({ empty: !document.getElementById('pollEmpty').hidden, list: document.getElementById('pollBox').hidden, href: document.getElementById('newPollBtn').getAttribute('href') }));
    ok(st.empty && st.list && st.href === '/group/poll.html?new=1&g=g1', 'no polls yet: ' + JSON.stringify(st));
    await p.click('#evpAdd > summary');
    await p.click('#newPollBtn');
    await p.waitForSelector('.p-form', { timeout: 15000 });
    // empty question and one option are caught on the page
    await p.click('.p-submit');
    ok(/先寫要問大家什麼/.test(await p.textContent('.p-form-err')), 'needs a question');
    await p.click('.p-sugg-b');
    ok((await p.inputValue('#pTitle')) === '晚餐吃哪間？', 'a suggestion fills the question');
    await p.fill('#pTitle', '<b>晚餐</b>吃哪間');
    const ins = p.locator('.p-optin input[type=text]:not(.p-url)');
    await ins.nth(0).fill('拉麵'); await ins.nth(0).press('Enter'); await ins.nth(1).fill('烏龍麵'); await ins.nth(1).press('Enter');
    ok((await ins.count()) === 3, 'Enter on the last option adds another');
    await ins.nth(2).fill('屋台');
    await p.click('label[for="pBlind"]');
    await p.click('.p-close[data-k="1d"]');
    ok(/截止，到時自動揭曉/.test(await p.textContent('.p-close-custom + .p-sub')), 'the deadline is spelled out');
    await p.click('.p-submit');
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_kind === 'choice' && made.p_blind && !made.p_multi && made.p_options.join() === '拉麵,烏龍麵,屋台' && made.p_closes_at && made.p_group_id === 'g1', 'created: ' + JSON.stringify(made));
    ok(!made.p_allow_add && !(await p.$('.p-board .p-add')), 'adding options is off: even the starter gets no add box');
    st = await p.evaluate(() => ({ q: document.querySelector('.p-q').textContent, html: document.querySelector('.p-q').innerHTML, chips: [...document.querySelectorAll('.p-chip')].map((c) => c.textContent).join('|'),
      counts: document.querySelectorAll('.p-count').length, people: document.querySelector('.p-people-t').textContent }));
    ok(st.q === '<b>晚餐</b>吃哪間' && !/<b>/.test(st.html.replace(/&lt;b&gt;/g, '')), 'the question is shown as text: ' + st.html);
    ok(/選一個/.test(st.chips) && /盲投/.test(st.chips) && /小時後截止/.test(st.chips) && st.counts === 0 && st.people === '已投 0 / 3 人', 'before voting: ' + JSON.stringify(st));
    // vote, then change the vote: one at a time. Tapping only picks; nothing is saved until 送出投票
    await p.click('.p-opt >> nth=0');
    await p.waitForTimeout(800);
    if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/poll-votebar.png' });
    ok(!db.calls.some((c) => c[0] === 'vote') && /還沒送出/.test(await p.textContent('#voteBar')) && (await p.textContent('#voteBar .p-bar-go')) === '送出投票', 'a tap alone does not vote');
    // 取消 puts it back
    await p.click('#voteBar .p-bar-undo');
    ok(!(await p.isVisible('#voteBar')) && (await p.locator('.p-opt.is-on').count()) === 0, 'cancel undoes the pick');
    await p.click('.p-opt >> nth=0');
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    await p.click('.p-opt >> nth=1');
    ok((await p.textContent('#voteBar .p-bar-go')) === '更新投票', 'changing a sent vote says update');
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent) && document.querySelectorAll('.p-opt.is-on').length === 1, null, { timeout: 5000 });
    const pid = db.polls[0].id, o = db.options.filter((x) => x.poll_id === pid);
    ok(db.votes.length === 1 && db.votes[0].option_id === o[1].id, 'changed vote: ' + JSON.stringify(db.votes));
    st = await p.evaluate(() => ({ counts: document.querySelectorAll('.p-count').length, people: document.querySelector('.p-people-t').textContent, remind: !!document.querySelector('.p-remind') }));
    ok(st.counts === 0 && st.people === '已投 1 / 3 人' && st.remind, 'blind: no counts yet: ' + JSON.stringify(st));
    await p.click('.p-remind');
    await p.waitForFunction(() => /已提醒 2 人/.test(document.querySelector('.p-remind').textContent), null, { timeout: 5000 });
    // the group home: waiting for the others
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#polls .p-row'), null, { timeout: 15000 });
    st = await p.evaluate(() => ({ row: document.querySelector('#polls .p-row').textContent, ring: document.querySelector('#polls .p-ring')?.textContent, todo: true }));
    ok(/你投了 · 投完才揭曉/.test(st.row) && st.ring === '1/3' && st.todo, 'home waits: ' + JSON.stringify(st));
    // the others vote: everyone has voted, so the blind poll closes and shows the result
    db.vote(pid, 'm2', [[o[1].id, 1]]); db.vote(pid, 'm3', [[o[0].id, 1]]);
    if (process.env.VIDEO_DIR) { const v = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true, video: process.env.VIDEO_DIR, dark: true }); await v.waitForSelector('.p-cover', { timeout: 15000 }); await v.waitForTimeout(1500); await v.click('.p-cover'); await v.waitForSelector('.p-result', { timeout: 15000 }); await v.waitForTimeout(4000); await v.context().close(); }
    // the home row does not spoil a blind result this device has not opened yet
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#polls .p-row.is-done'), null, { timeout: 15000 });
    ok(/結果出爐了/.test(await p.textContent('#polls .p-row')) && !/烏龍麵/.test(await p.textContent('#polls .p-row')), 'home keeps the result covered');
    await p.goto(BASE + '/group/poll.html?id=' + pid, { waitUntil: 'load' });
    // covered first: no result, no counts, no faces, no leader
    await p.waitForSelector('.p-cover', { timeout: 15000 });
    st = await p.evaluate(() => ({ result: !!document.querySelector('.p-result'), counts: [...document.querySelectorAll('.p-count, .p-faces')].filter((x) => getComputedStyle(x).visibility !== 'hidden').length, event: !!document.querySelector('.p-event-cta, .p-evlink') }));
    ok(!st.result && st.counts === 0, 'covered until tapped: ' + JSON.stringify(st));
    await p.click('.p-cover');
    await p.waitForSelector('.p-result', { timeout: 15000 });
    st = await p.evaluate(() => ({ k: document.querySelector('.p-result-k').textContent, v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent,
      reveal: document.getElementById('main').classList.contains('is-revealing'), counts: [...document.querySelectorAll('.p-count')].map((c) => c.textContent).join(), faces: document.querySelectorAll('.p-opt .p-av').length,
      lead: document.querySelector('.p-opt.is-lead .p-opt-label')?.textContent, disabled: document.querySelector('.p-opt').disabled, chip: [...document.querySelectorAll('.p-chip')].map((c) => c.textContent).join('|') }));
    ok(st.k === '結果揭曉' && st.v === '烏龍麵' && st.s === '2 / 3 人選這個' && st.reveal && st.counts === '1 票,2 票,0 票' && st.faces === 3 && st.lead === '烏龍麵' && st.disabled && /已結束/.test(st.chip), 'revealed: ' + JSON.stringify(st));
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); for (const [n, w] of [['1', 0], ['2', 500], ['3', 2200]]) { await p.waitForTimeout(w); await p.screenshot({ path: process.env.SHOT_DIR + '/poll-reveal-' + n + '.png' }); } await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    // the reveal plays once
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    ok(!(await p.$('.p-cover')) && !(await p.evaluate(() => document.getElementById('main').classList.contains('is-revealing'))), 'the reveal plays only once');
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#polls .p-row.is-done'), null, { timeout: 15000 });
    ok(/結果：烏龍麵（2 票）/.test(await p.textContent('#polls .p-row')), 'home shows the result');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: every setting on the new-poll form is saved and shows on the poll; voting does not replay the page entrance', async () => {
  const server = pollServer(), db = server.db;
  const p = await openStubbed('/group/poll.html?new=1&g=g1', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    await p.fill('#pTitle', '週末吃什麼');
    const ins = p.locator('.p-optin input[type=text]:not(.p-url)');
    await ins.nth(0).fill('火鍋'); await ins.nth(1).fill('燒肉'); await ins.nth(1).press('Enter'); await ins.nth(2).fill('壽司');
    await p.click('.p-mode[data-m="ranked"]');
    ok(!(await p.isVisible('label[for="pVeto"]')) && !(await p.isVisible('label[for="pMulti"]')), 'ranked polls have no veto or multi switch');
    for (const id of ['pAdd', 'pBlind', 'pAnon']) await p.click('label[for="' + id + '"]');
    const sw = await p.evaluate(() => Object.fromEntries(['pMulti', 'pVeto', 'pAdd', 'pBlind', 'pAnon'].map((id) => [id, document.getElementById(id).checked])));
    ok(!sw.pVeto && sw.pAdd && sw.pBlind && sw.pAnon && !sw.pMulti, 'switches turn on: ' + JSON.stringify(sw));
    await p.click('.p-close[data-k="3d"]');
    await p.click('.p-submit');
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_ranked && !made.p_swipe && !made.p_bracket && !made.p_multi && !made.p_veto && made.p_allow_add && made.p_blind && made.p_anonymous && made.p_closes_at, 'sent: ' + JSON.stringify(made));
    const chips = await p.evaluate(() => [...document.querySelectorAll('.p-chip')].map((c) => c.textContent).join('|'));
    ok(/排序/.test(chips) && !/否決/.test(chips) && /盲投/.test(chips) && /匿名/.test(chips) && /截止/.test(chips), 'chips: ' + chips);
    ok(!(await p.$('.p-veto')) && await p.isVisible('.p-board .p-add'), 'no veto buttons; the add-option box is there');
    // 投一票：頁面不能整個重新淡入（之前每點一下都會閃一次）
    await p.waitForTimeout(1200); // 第一次載入的淡入跑完
    await p.evaluate(() => { window.__anims = 0; document.addEventListener('animationstart', (e) => { if (e.target.parentElement && e.target.parentElement.id === 'main') window.__anims++, (window.__which = window.__which || []).push(e.target.className + ':' + e.animationName); }); });
    await p.locator('.p-opt').nth(0).click();
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存|saved/i.test(document.getElementById('saved').textContent), null, { timeout: 8000 });
    await p.waitForTimeout(900);
    const st = await p.evaluate(() => ({ anims: window.__anims, which: window.__which, rank: document.querySelector('.p-opt .p-mark').textContent }));
    ok(st.anims === 0 && st.rank === '1', 'voting keeps the page still: ' + JSON.stringify(st));
  } finally { await p.close(); }
});

await test('polls: the starter edits the title and settings; anonymous cannot be turned back off; others get no edit button', async () => {
  const server = pollServer(), db = server.db;
  const pid = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '吃什麼', p_note: null, p_multi: true, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['A', 'B', 'C'] });
  const oo = db.options.filter((x) => x.poll_id === pid).map((x) => x.id);
  db.vote(pid, 'm2', [[oo[0], 1], [oo[1], 1]]);
  let p = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-owner .p-edit', { timeout: 15000 });
    await p.click('.p-owner .p-edit');
    await p.waitForSelector('.p-edit-dlg[open]');
    ok((await p.inputValue('#peTitle')) === '吃什麼' && await p.isChecked('#peMulti') && !(await p.isChecked('#peAnon')), 'the dialog starts from the poll');
    await p.click('.p-edit-dlg .p-close[data-k="custom"]'); await p.evaluate(() => document.querySelector('.p-edit-dlg').scrollTop = 9999);
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(300); await p.screenshot({ path: process.env.SHOT_DIR + '/poll-edit.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    // the calendar opens on top of the dialog, not under it
    await p.evaluate(() => document.getElementById('pCloseDate')._dpBtn.click()); await p.waitForSelector('.dp-pop .dp-day'); await p.waitForTimeout(400);
    ok(await p.evaluate(() => { const d = [...document.querySelectorAll('.dp-pop .dp-day:not(:disabled):not(.is-out)')].pop(), r = d.getBoundingClientRect(); return d.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }), 'a day in the calendar can be pressed');
    await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('.dp-pop')); ok(await p.evaluate(() => document.querySelector('.p-edit-dlg').open), 'Escape closes the calendar only');
    await p.click('.p-edit-dlg .p-close[data-k="none"]');
    await p.fill('#peTitle', '晚餐吃什麼');
    await p.click('label[for="peMulti"]'); // someone already picked two: can't go back to single
    await p.click('.p-edit-dlg button[type=submit]');
    await p.waitForFunction(() => /不能改回單選/.test(document.querySelector('.p-edit-dlg .g-err')?.textContent || ''), null, { timeout: 5000 });
    await p.click('label[for="peMulti"]');
    await p.click('label[for="peAnon"]'); await p.click('label[for="peBlind"]');
    await p.click('.p-edit-dlg .p-close[data-k="3d"]');
    await p.click('.p-edit-dlg button[type=submit]');
    await p.waitForFunction(() => !document.querySelector('.p-edit-dlg') && /晚餐吃什麼/.test(document.querySelector('.p-q').textContent), null, { timeout: 5000 });
    const pp = db.polls.find((x) => x.id === pid);
    ok(pp.title === '晚餐吃什麼' && pp.multi && pp.anonymous && pp.blind && pp.closes_at, 'saved: ' + JSON.stringify(pp));
    const chips = await p.evaluate(() => [...document.querySelectorAll('.p-chip')].map((c) => c.textContent).join('|'));
    ok(/匿名/.test(chips) && /盲投/.test(chips) && /截止/.test(chips), 'chips follow: ' + chips);
    await p.click('.p-owner .p-edit');
    await p.waitForSelector('.p-edit-dlg[open]');
    ok(await p.isDisabled('#peAnon') && /不能關/.test(await p.textContent('label[for="peAnon"]')) && (await p.getAttribute('.p-edit-dlg .p-close[data-k="custom"]', 'aria-checked')) === 'true', 'anonymous is locked; the deadline opens on custom');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  db.me = 'm2';
  p = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    ok(!(await p.$('.p-edit')), 'others cannot edit');
  } finally { await p.context().close(); db.me = 'm1'; }
});

await test('polls: the starter edits the early end, who can vote, the pick limit, the reminder and the unit', async () => {
  const server = pollServer(), db = server.db;
  const base = { p_group_id: 'g1', p_note: null, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null };
  const pid = db.rpc.create_poll({ ...base, p_kind: 'choice', p_title: '買什麼', p_multi: true, p_options: ['A', 'B', 'C'], p_voters: ['m1', 'm2'], p_max_picks: 4 });
  const oo = db.options.filter((x) => x.poll_id === pid).map((x) => x.id);
  db.vote(pid, 'm2', oo.map((o) => [o, 1]));
  const p = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true });
  const dlg = '.p-edit-dlg ', open = async () => { await p.click('.p-owner .p-edit'); await p.waitForSelector(dlg + '.p-who-b', { state: 'attached' }); };
  const save = () => p.click(dlg + 'button[type=submit]'), shut = () => p.waitForFunction(() => !document.querySelector('.p-edit-dlg'), null, { timeout: 5000 });
  const err = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('.p-edit-dlg .g-err')?.textContent || ''), re, { timeout: 5000 });
  try {
    await p.waitForSelector('.p-owner .p-edit', { timeout: 15000 });
    await open();
    const st = await p.evaluate(() => ({ max: document.querySelector('.p-edit-dlg .p-maxpicks [aria-checked="true"]').dataset.v, thr: document.querySelector('.p-edit-dlg .p-thr [aria-checked="true"]').dataset.v, who: document.querySelector('.p-edit-dlg .p-who [aria-checked="true"]').dataset.v, on: [...document.querySelectorAll('.p-edit-dlg .p-who-b')].map((b) => b.dataset.m + b.getAttribute('aria-pressed') + b.disabled).join() }));
    ok(st.max === '4' && st.thr === '' && st.who === 'some' && st.on === 'm1truefalse,m2truetrue,m3falsefalse', 'starts from the poll, and a voter is locked: ' + JSON.stringify(st));
    ok(!(await p.isVisible(dlg + 'label[for="peRemind"]')), 'no reminder without a deadline');
    await p.click(dlg + '.p-maxpicks .p-close[data-v="2"]'); await save(); await err('超過這個上限');
    await p.click(dlg + '.p-maxpicks .p-close[data-v="3"]');
    ok((await p.textContent(dlg + '.g-err')) === '', 'the error clears on a new choice');
    await p.click(dlg + '.p-thr .p-close[data-v="3"]');
    ok(/直接結束並公布/.test(await p.textContent(dlg + '.p-thr + .p-sub')), 'warns that saving can end the poll');
    await p.click(dlg + '.p-who-b[data-m="m1"]'); await p.click(dlg + '.p-who-b[data-m="m3"]');
    await p.click(dlg + '.p-close[data-k="3d"]');
    ok(await p.isChecked('#peRemind'), 'reminder shows once there is a deadline');
    if (process.env.SHOT_DIR) { await p.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); document.querySelector('.p-edit-dlg').scrollTop = 0; }); await p.setViewportSize({ width: 375, height: 1500 }); await p.waitForTimeout(600); await p.screenshot({ path: process.env.SHOT_DIR + '/edit-more.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await save(); await shut();
    const x = db.polls.find((y) => y.id === pid);
    ok(x.max_picks === 3 && x.threshold === 3 && JSON.stringify(x.voter_ids) === '["m2","m3"]' && x.remind_before && x.closes_at, 'saved: ' + JSON.stringify(x));
    await open(); await p.fill('#peTitle', '要買什麼'); await save(); await shut();
    const last = db.calls.filter((c) => c[0] === 'edit').pop()[1];
    ok(last.p_set_close === false && last.p_more.remind === true, 'an untouched deadline is not sent again: ' + JSON.stringify(last));
    const nid = db.rpc.create_poll({ ...base, p_kind: 'number', p_title: '預算', p_multi: false, p_options: [], p_unit: '元' });
    await p.goto(BASE + '/group/poll.html?id=' + nid, { waitUntil: 'load' });
    await p.waitForSelector('.p-owner .p-edit', { timeout: 15000 });
    await open();
    ok((await p.inputValue('#peUnit')) === '元' && !(await p.$(dlg + '.p-thr')) && !(await p.$(dlg + '.p-maxpicks')), 'a number poll only offers its own settings');
    await p.fill('#peUnit', '美元'); await save(); await shut();
    await p.waitForFunction(() => document.querySelector('.p-num-u')?.textContent === '美元', null, { timeout: 5000 });
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('group home: opens from the saved page and asks for everything at once', async () => {
  const server = pollServer(); server.delay = 400;
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  const live = () => p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false', null, { timeout: 20000 });
  try {
    await live();
    const first = Date.now(), seen = [];
    p.on('request', (r) => { const m = r.url().match(/supabase\.co\/rest\/v1\/(.+?)(\?|$)/); if (m) seen.push([m[1], Date.now()]); });
    p.on('request', (r) => { if (/turnstile/.test(r.url())) seen.push(['turnstile', 0]); });
    await p.reload({ waitUntil: 'load' }); await live();
    const done = Date.now(), at = (n) => seen.find((x) => x[0] === n)?.[1], t0 = at('rpc/my_group_id');
    for (const n of ['members', 'trips', 'rpc/group_polls', 'events', 'rpc/member_balances', 'rpc/group_activity']) ok(at(n) && at(n) - t0 < 300, n + ' is asked together with my_group_id, not after it: ' + (at(n) - t0) + ' ms');
    ok(done - t0 < 1100, 'live after about one 400 ms round trip: ' + (done - t0) + ' ms');
    ok(!seen.some((x) => x[0] === 'turnstile'), 'signed in: no captcha script');
    // the group changed on another device: the guess is thrown away
    server.delay = 0; server.active = 'g2'; server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }, { id: 'm9', group_id: 'g2', groups: { name: '測試群' } }];
    server.people.g2 = [{ id: 'm9', group_id: 'g2', name: '甲', user_id: 'u1' }];
    await p.reload({ waitUntil: 'load' }); await live();
    ok(/測試群/.test(await p.textContent('#groupSwitch')), 'shows the group that is really active');
    ok(!p.errs.length, p.errs.join('; '));
    void first;
  } finally { await p.context().close(); }
});

await test('group home: the saved copy is not gray and can be tapped before the server answers', async () => {
  const server = pollServer();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }, { id: 'm9', group_id: 'g2', groups: { name: '測試群' } }];
  server.people.g2 = [{ id: 'm9', group_id: 'g2', name: '甲', user_id: 'u1' }];
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  const live = () => p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false', null, { timeout: 20000 });
  const busy = () => p.evaluate(() => document.getElementById('home').getAttribute('aria-busy') === 'true');
  try {
    await live();
    server.delay = 2500;
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => /美食殿堂/.test(document.getElementById('groupSwitch').textContent));
    const st = await p.evaluate(() => ({ op: getComputedStyle(document.querySelector('.g-body')).opacity, off: [...document.querySelectorAll('#home button')].filter((b) => b.disabled && b.offsetParent).length }));
    ok(st.op === '1' && st.off === 0, 'no gray, nothing locked: ' + JSON.stringify(st));
    await p.click('#addExpense');
    ok(await p.evaluate(() => !!document.querySelector('.g-quick:not([hidden]) iframe')) && await busy(), 'quick entry opens over the page while still loading');
    await p.evaluate(() => window.postMessage({ sbQuick: 'close' }, location.origin));
    await p.waitForFunction(() => document.querySelector('.g-quick')?.hidden === true);
    await p.click('.g-pick');
    ok(await p.evaluate(() => !document.querySelector('.g-gmenu').hidden) && await busy(), 'the group menu opens while still loading');
    await live();
    ok(await p.evaluate(() => !document.querySelector('.g-gmenu').hidden), 'and stays open when the same data arrives');
    server.delay = 2000;
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.click('.g-pick'); await p.click('.g-gopt[data-gid="g2"]');
    ok(await busy(), 'picked another group before the first load was done');
    await p.waitForFunction(() => /測試群/.test(document.querySelector('.g-pick').textContent) && !document.querySelector('.is-switching'), null, { timeout: 25000 });
    ok(server.active === 'g2' || server.switched === 'g2' || (await p.evaluate(() => JSON.parse(Object.entries(localStorage).find(([k]) => k.startsWith('group-home:'))[1]).active)) === 'g2', 'the switch is kept');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('group home: the year in review is above everything, in every layout', async () => {
  const server = pollServer();
  server.db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '晚餐', p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['A', 'B'] });
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#polls .p-row', { timeout: 15000 });
    ok(/去投票/.test(await p.textContent('#polls')) && !(await p.$('#nowSec')), 'the poll to answer is in its own section');
    for (const [w, hh] of [[375, 812], [800, 900], [1280, 900]]) {
      await p.setViewportSize({ width: w, height: hh });
      const x = await p.evaluate(() => { const e = document.getElementById('recapEntry'); e.classList.remove('hidden'); const a = e.getBoundingClientRect(), b = document.getElementById('tiles').getBoundingClientRect(), c = document.querySelector('.g-bill-card').getBoundingClientRect(); return { above: a.bottom <= b.top + 1, same: Math.abs(a.left - c.left) < 2 && Math.abs(a.right - c.right) < 2, over: document.documentElement.scrollWidth > innerWidth }; });
      ok(x.above && x.same && !x.over, w + ': ' + JSON.stringify(x));
      if (process.env.SHOT_DIR) { await p.waitForTimeout(2000); await p.screenshot({ path: process.env.SHOT_DIR + '/home-' + w + '.png', fullPage: true }); }
    }
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

function wishRpc(server) {
  const W = server.W = { wishes: [], draw: null, seq: 0, calls: [] }, id = () => '00000000-0000-4000-9000-' + String(++W.seq).padStart(12, '0');
  Object.assign(server.rpc, {
    wish_list: () => ({ me: 'm1', admin: false, members: [{ id: 'm1', name: '甲' }, { id: 'm2', name: '乙' }], wishes: W.wishes, draw: W.draw }),
    wish_add: (b) => { W.calls.push(['add', b]); if (W.wishes.some((w) => w.name === b.p_name)) return { __error: 'dup' }; const w = { id: id(), name: b.p_name, kind: b.p_kind, url: b.p_url, address: b.p_address, lat: b.p_lat, lng: b.p_lng, by: 'm1', at: new Date(Date.now() + W.seq).toISOString(), done_at: null, wants: ['m1'] }; W.wishes.unshift(w); return w.id; },
    wish_update: (b) => { W.calls.push(['upd', b]); const w = W.wishes.find((x) => x.id === b.p_wish); if (b.p_action === 'want') w.wants.push('m1'); if (b.p_action === 'unwant') w.wants = w.wants.filter((x) => x !== 'm1'); if (b.p_action === 'done') w.done_at = new Date().toISOString(); if (b.p_action === 'undone') w.done_at = null; if (b.p_action === 'remove') W.wishes = W.wishes.filter((x) => x !== w); return 'OK'; },
    wish_set_kind: (b) => { W.calls.push(['kind', b]); W.wishes.find((x) => x.id === b.p_wish).kind = b.p_kind; return 'OK'; },
    wish_draw: (b) => { W.calls.push(['draw', b]); if (b.p_what === 'member') { W.draw = { at: new Date().toISOString(), by: 'm1', wish: null, member: 'm2' }; return { id: 'm2', n: 2 }; } const l = W.wishes.filter((w) => !w.done_at && w.id !== b.p_skip); W.draw = { at: new Date().toISOString(), by: 'm1', wish: l[0].id, member: null }; return { id: l[0].id, n: l.length }; },
  });
  return W;
}
await test('wish list: add, want, draw a place or a person, take the top ones to a vote', async () => {
  const server = pollServer(), W = wishRpc(server), shot = async (n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/' + n + '.png', fullPage: !/draw/.test(n) }); };
  const p = await openStubbed('/group/wish.html?g=00000000-0000-4000-8000-0000000000aa', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-empty-t', { timeout: 15000 });
    await p.click('.sbf-primary');
    await p.click('.w-form button[type=submit]');
    ok(/地方名稱/.test(await p.textContent('.w-form .g-err')), 'needs a name');
    await p.fill('#wName', '<b>一蘭</b>'); await p.fill('#wUrl', 'javascript:alert(1)'); await p.click('.w-form button[type=submit]');
    ok(/http/.test(await p.textContent('.w-form .g-err')) && !W.calls.length, 'a script link is turned down');
    await p.fill('#wUrl', 'https://example.test/ramen'); await p.click('.w-form button[type=submit]');
    await p.waitForSelector('.w-row');
    ok((await p.textContent('.w-name')) === '<b>一蘭</b>' && (await p.inputValue('#wName')) === '', 'text stays text, and the form is ready for the next one');
    await p.click('.w-form [data-k=play]'); await p.fill('#wName', '溫泉'); await p.click('.w-form button[type=submit]');
    await p.waitForFunction(() => document.querySelectorAll('.w-row').length === 2);
    await p.click('.w-form .btn.secondary');
    W.wishes.find((w) => w.name === '溫泉').wants.push('m2');
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.w-row');
    ok((await p.textContent('.w-name')) === '溫泉', 'most wanted first');
    await p.click('.w-row:nth-child(2) .w-want');
    await p.waitForFunction(() => document.querySelector('.w-row:nth-child(2) .w-want').getAttribute('aria-pressed') === 'false');
    await p.waitForTimeout(200); ok(W.calls.at(-1)[1].p_action === 'unwant' && !(await p.$('.w-row:nth-child(2) .w-avs')), 'saved, and my face is gone from the row');
    await shot('wish-list');
    // draw
    await p.click('.w-draw'); await p.click('.w-go');
    await p.waitForSelector('.w-reel.is-hit', { timeout: 8000 });
    const first = await p.textContent('.w-reel');
    await shot('wish-draw');
    await p.click('.w-go'); await p.waitForFunction((f) => document.querySelector('.w-reel.is-hit') && document.querySelector('.w-reel').textContent !== f, first, { timeout: 8000 });
    ok(W.calls.at(-1)[1].p_skip, 'the second draw leaves out the first answer');
    ok(/new=1/.test(await p.getAttribute('.w-acts a', 'href')) && /events\.html/.test(await p.getAttribute('.w-acts a', 'href')), 'leads to an event');
    await p.click('.w-dlg [data-k=member]'); await p.click('.w-go'); await p.waitForSelector('.w-reel.is-hit', { timeout: 8000 });
    ok((await p.textContent('.w-reel')) === '乙', 'a member');
    await p.click('.p-duel-x'); await p.waitForSelector('.w-last');
    ok(/甲.*乙/.test(await p.textContent('.w-last')), 'everyone sees the last draw: ' + await p.textContent('.w-last'));
    // been there, and back
    await p.click('.w-row:nth-child(2) .g-more'); await p.click('.w-row:nth-child(2) .w-menu button:has-text("去過了")');
    await p.waitForSelector('.w-done'); await p.click('.w-done summary'); await p.click('.w-done .sbs-btn');
    await p.waitForFunction(() => !document.querySelector('.w-done') && document.querySelectorAll('.w-row').length === 2);
    ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll');
    // your own types
    await p.click('.sbf-primary'); await p.fill('#wName', '角落咖啡'); await p.click('.w-form [data-k=new]'); await p.click('.w-form button[type=submit]');
    ok(/類別名稱/.test(await p.textContent('.w-form .g-err')), 'a new type needs a name');
    await p.fill('.w-form .w-kind-in', '<i>咖啡廳'); ok(!(await p.textContent('.w-form .g-err')), 'typing clears the message'); await shot('wish-kind'); await p.click('.w-form button[type=submit]');
    await p.waitForFunction(() => document.querySelectorAll('.w-row').length === 3);
    await p.waitForSelector('.w-form [data-k^="c:"][aria-checked=true]');
    ok(W.wishes[0].kind === 'c:<i>咖啡廳', 'saved, and stays picked for the next place');
    await p.click('.w-form .btn.secondary');
    await p.click('.w-row:nth-child(1) .g-more'); await p.click('.w-row:nth-child(1) .w-menu button:has-text("改類別")');
    await p.click('.w-dlg [data-k=new]'); await p.fill('.w-dlg .w-kind-in', '<i>咖啡廳'); await p.click('.w-dlg .w-go');
    await p.waitForFunction(() => !document.querySelector('dialog') && [...document.querySelectorAll('.w-chip')].some((c) => c.textContent === '<i>咖啡廳 2'));
    await p.click('.w-chip:has-text("咖啡廳")'); ok((await p.$$('.w-row')).length === 2, 'filter by it');
    await p.click('.w-draw'); ok((await p.getAttribute('.w-dlg [data-k^="c:"]', 'aria-checked')) === 'true', 'and draw from it');
    await p.click('.w-go'); await p.waitForSelector('.w-reel.is-hit', { timeout: 8000 });
    ok(W.calls.at(-1)[1].p_what === 'c:<i>咖啡廳' && !(await p.$('main i, dialog i')), 'the type is sent, and stays plain text');
    await p.click('.p-duel-x'); await p.waitForFunction(() => !document.querySelector('dialog')); await p.click('.w-chip');
    await p.waitForTimeout(300); ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'still fits');
    await p.click('.w-topoll'); await p.waitForURL(/poll\.html/); await p.waitForFunction(() => document.querySelectorAll('.p-page input[type=text][maxlength="80"]').length >= 2, null, { timeout: 15000 });
    const opts = await p.evaluate(() => [...document.querySelectorAll('input[type=text][maxlength="80"]')].map((i) => i.value));
    ok(opts.includes('溫泉') && opts.includes('<b>一蘭</b>'), 'the poll form is filled in: ' + JSON.stringify(opts));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('trip memories: the days\' expenses come in by themselves; earlier ones can be added', async () => {
  const server = pollServer(), inn = new Set(['e1', 'e2']), one = (m, a) => [{ member_id: m, amount: a }];
  const ex = [['e0', '2025-11-20', '機票', 'flight', 'TWD', 9000, 'm2'], ['e1', '2025-12-01', '拉麵', 'food', 'JPY', 3000, 'm1'], ['e2', '2025-12-02', '門票<img src=x>', 'ticket', 'JPY', 12000, 'm2']];
  server.rpc.trip_memory = (b) => b.p_slug !== 'osaka' ? null : ({ me: 'm1', title: '大阪三天', path: '/trip/shared/schedule.html?t=osaka', start: '2025-12-01', end: '2025-12-03', members: [{ id: 'm1', name: '甲' }, { id: 'm2', name: '乙' }],
    days: [{ theme: '<b>道頓堀</b>', route: '' }, { theme: '環球影城' }, { theme: '回家' }],
    expenses: ex.map(([id, d, title, cat, cur, amount, who]) => ({ id, d, title, cat, cur, amount, payers: one(who, amount), shares: [...one('m1', amount / 2), ...one('m2', amount / 2)], in: inn.has(id) })) });
  server.rpc.trip_memory_mark = (b) => { if (b.p_in) inn.add(b.p_expense); else inn.delete(b.p_expense); return 'OK'; };
  const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  server.trips = { g1: [{ slug: 'osaka', title: '大阪三天', path: '/trip/shared/schedule.html?t=osaka', start_date: d(-6), end_date: d(-3), archived_at: null }] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#memCard:not([hidden])', { timeout: 15000 });
    ok(/剛回來/.test(await p.textContent('#memCard')), 'the home page shows it after the trip');
    await p.click('#memCard'); await p.waitForSelector('.mm-total', { timeout: 15000 });
    const txt = () => p.textContent('#main');
    let x = await txt();
    ok(/15,000/.test(x) && !/9,000[^]*調整/.test(x.split('每一天')[0]) && /道頓堀/.test(x) && !/<b>/.test(x) && /門票<img/.test(x), 'totals, days and plain text: ' + x.slice(0, 200));
    ok(/先付最多的人乙/.test(x) && /你的部分 ¥?7,500/.test(x.replace(/JP¥|¥/g, '¥')), 'who paid most, my share: ' + x.slice(0, 260));
    ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || !!document.querySelector('#main img[src="x"]'))), 'fits, nothing injected');
    if (process.env.SHOT_DIR) { await p.waitForTimeout(2000); await p.screenshot({ path: process.env.SHOT_DIR + '/memory.png', fullPage: true }); }
    await p.click('.mm-manage > summary'); await p.click('.mm-manage .sbs-btn');
    await p.waitForFunction(() => /9,000/.test(document.querySelector('.mm-total').textContent), null, { timeout: 8000 });
    ok(/出發前/.test(await p.textContent('.mm-days')), 'the flight is listed before day 1');
    await p.goto(BASE + '/group/memory.html?t=nope'); await p.waitForSelector('.p-empty');
    ok(/找不到/.test(await txt()), 'not a member, or no such trip');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('group app: saved pages open without the network, with the address kept, and Splitbill updates do not wipe them', async () => {
  const ctx = await browser.newContext({ locale: 'zh-TW' }), p = await ctx.newPage();
  try {
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(async () => { const r = await navigator.serviceWorker.ready; return r.active && r.active.state === 'activated' && (await (await caches.open('groups-assets')).keys()).length > 25; }, null, { timeout: 30000 });
    await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(1500);
    const names = await p.evaluate(() => caches.keys());
    ok(names.some((n) => /^groups-v/.test(n)), 'caches: ' + names);
    await ctx.setOffline(true);
    await p.goto(BASE + '/group/poll.html?id=abc', { waitUntil: 'load' });
    const off = await p.evaluate(async () => ({ url: location.pathname + location.search, v: typeof APP_VERSION, poll: !!window.GPoll, supa: !!window.supabase, ext: (await (await caches.open('groups-ext')).keys()).map((x) => x.url), want: localStorage.getItem('splitbill-post-login-redirect') }));
    ok(off.v === 'string' && off.poll && off.supa && off.want === '../group/poll.html?id=abc', 'poll page works offline from the saved files: ' + JSON.stringify(off));
    await p.goto(BASE + '/group/', { waitUntil: 'load' });
    ok(await p.evaluate(() => !!document.getElementById('home') && getComputedStyle(document.body).margin === '0px'), '/group/ opens too, with its styles');
    await ctx.setOffline(false);
    await p.goto(BASE + '/splitbill/about.html', { waitUntil: 'load' });
    await p.evaluate(() => navigator.serviceWorker.register('/splitbill/sw.js', { scope: '/splitbill/' }).then((r) => new Promise((ok) => { const w = r.installing || r.waiting || r.active; if (w.state === 'activated') ok(); w.addEventListener('statechange', () => { if (w.state === 'activated') ok(); }); })));
    const after = await p.evaluate(() => caches.keys());
    ok(after.some((n) => /^groups-v/.test(n)) && after.includes('groups-assets') && after.some((n) => /^splitbill-v/.test(n)), 'both apps keep their files: ' + after);
  } finally { await ctx.close(); }
});

await test('error log: crashes and refused requests are reported once, scrubbed, and only after signing in', async () => {
  const server = pollServer(), got = []; server.rpc = { ...server.rpc, log_client_error: (b) => { got.push(b); return null; } };
  const boom = () => { setTimeout(() => { throw new Error('boom for pat@example.com "dinner 500" 1234567'); }, 0); };
  let p = await openStubbed('/group/poll.html?g=g1', true, server, { signedIn: true, errlog: true });
  try {
    await p.waitForSelector('.sbf-toolbar', { timeout: 15000 });
    await p.evaluate(boom); await p.evaluate(boom);
    await p.evaluate(() => { Promise.reject(new TypeError('Failed to fetch')); Promise.reject(new Error('late one')); });
    await p.evaluate((u) => fetch(u + '/rest/v1/rpc/no_such_thing?secret=1', { method: 'POST', body: '{}' }).then((x) => x.status), 'https://ofevarwtqzvzrvhbanmf.supabase.co');
    for (let i = 0; i < 40 && got.length < 3; i++) await p.waitForTimeout(150);
    await p.waitForTimeout(1200);
    const m = got.map((x) => x.p_message);
    ok(got.length === 3, 'three different errors, once each, no network noise: ' + JSON.stringify(m));
    const b = got.find((x) => /boom/.test(x.p_message));
    ok(/\[email\] "…" #$/.test(b.p_message) && !/pat@|dinner|1234567/.test(JSON.stringify(b)), 'scrubbed: ' + JSON.stringify(b));
    ok(b.p_page === '/group/poll.html' && /^\d+$/.test(b.p_version) && b.p_stack, 'page without the query, version and stack: ' + b.p_page + ' ' + b.p_version);
    ok(m.some((x) => /^HTTP 404 rpc\/no_such_thing/.test(x)) && !/secret/.test(JSON.stringify(got)), 'a refused request is logged by name only');
  } finally { await p.context().close(); }
  got.length = 0;
  p = await openStubbed('/group/poll.html?g=g1', true, server, { errlog: true });
  try {
    await p.waitForTimeout(500); await p.evaluate(boom); await p.waitForTimeout(1500);
    ok(!got.length && await p.evaluate(() => JSON.parse(localStorage.getItem('sb-errlog') || '[]').length) >= 1, 'signed out: kept on the device, not sent');
  } finally { await p.context().close(); }
});

await test('the privacy, terms and about pages still show their text in all three languages', async () => {
  for (const [lang, want] of [['zh-Hant', '錯誤記錄'], ['ja', 'エラー記録'], ['en', 'Error records']]) {
    const ctx = await browser.newContext({ locale: 'zh-TW', serviceWorkers: 'block' });
    await ctx.addInitScript((l) => localStorage.setItem('splitbill-lang', l), lang);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    for (const h of ['privacy', 'terms', 'about']) {
      await p.goto(BASE + '/splitbill/' + h + '.html', { waitUntil: 'load' });
      const raw = await p.evaluate(() => [...document.querySelectorAll('[data-i18n],[data-i18n-html]')].map((e) => [e.dataset.i18n || e.dataset.i18nHtml, e.textContent]).filter(([k, t]) => t.trim() === k).map((x) => x[0]));
      ok(!raw.length, lang + ' ' + h + ' untranslated: ' + raw.slice(0, 5));
      if (h === 'privacy') ok((await p.textContent('[data-i18n-html="privacy.data.errorLog"]')).includes(want), lang + ' privacy text');
    }
    ok(!errs.length, errs.join('; '));
    await ctx.close();
  }
});

await test('polls: a yes/no poll with abstain ends as soon as a majority agrees; the home row says it passed', async () => {
  const server = pollServer(), db = server.db;
  let p = await openStubbed('/group/poll.html?new=1&g=g1', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    await p.click('#pKind');
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(600); await p.screenshot({ path: process.env.SHOT_DIR + '/new-kinds.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await p.click('.p-kind[data-k="yesno"]');
    ok(await p.isHidden('.p-kind-menu') && /是／否/.test(await p.textContent('#pKind')), 'menu closes and shows the pick');
    ok(!(await p.isVisible('.p-optin')) && !(await p.isVisible('.p-modes:not(.p-dmodes)')) && await p.isVisible('label[for="pAbstain"]'), 'yes/no hides options and modes');
    await p.fill('#pTitle', '這週六要聚嗎？');
    await p.click('label[for="pAbstain"]');
    await p.click('.p-thr .p-close[data-v="majority"]');
    ok(/過半數/.test(await p.textContent('.p-thr + .p-sub')), 'threshold hint');
    await p.click('.p-submit');
    await p.waitForSelector('.p-yn', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_kind === 'yesno' && made.p_abstain && made.p_threshold === 0 && !made.p_multi && !made.p_veto && !made.p_allow_add, 'sent: ' + JSON.stringify(made));
    const labels = await p.evaluate(() => [...document.querySelectorAll('.p-yn .p-yn-t')].map((x) => x.textContent).join('|'));
    ok(labels === '贊成|反對|棄權', 'buttons: ' + labels);
    ok(/過半數就定案/.test(await p.textContent('#chips')), 'threshold chip');
    await p.click('.p-yn.is-yes');
    await p.click('#voteBar .p-bar-go');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const pid = db.polls[0].id, yes = db.options.find((o) => o.poll_id === pid && o.label === 'yes').id;
    ok(db.polls[0].closed_at === null, 'one yes of three is not a majority yet');
    db.vote(pid, 'm2', [[yes, 1]]);
    ok(!!db.polls[0].closed_at, 'two of three closes it');
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    const st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent, lead: document.querySelector('.p-yn.is-lead .p-yn-t')?.textContent, bar: !!document.querySelector('.p-yn-bar') }));
    ok(st.v === '通過' && /贊成 2 · 反對 0/.test(st.s) && st.lead === '贊成' && st.bar, 'passed: ' + JSON.stringify(st));
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOT_DIR + '/new-yn.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    ok(await p.isVisible('.p-evlink'), 'a passed yes/no can open an event');
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#polls .p-row.is-done'), null, { timeout: 15000 });
    ok(/通過（贊成 2・反對 0）/.test(await p.textContent('#polls .p-row')), 'home: ' + await p.textContent('#polls .p-row'));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: a blind number poll takes one number each, then shows the median, range and who said what', async () => {
  const server = pollServer(), db = server.db;
  let p = await openStubbed('/group/poll.html?new=1&g=g1', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    await p.click('#pKind'); await p.click('.p-kind[data-k="number"]');
    await p.fill('#pTitle', '晚餐預算每人多少？');
    await p.fill('#pUnit', '元');
    ok(!(await p.isVisible('.p-thr')), 'no early end for numbers');
    await p.click('label[for="pBlind"]');
    await p.click('.p-submit');
    await p.waitForSelector('#pNum', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_kind === 'number' && made.p_unit === '元' && made.p_blind && made.p_threshold == null, 'sent: ' + JSON.stringify(made));
    ok((await p.textContent('.p-num-u')) === '元', 'unit after the box');
    await p.fill('#pNum', 'abc');
    ok(/0 以上/.test(await p.textContent('#pNumErr')) && await p.isDisabled('#voteBar .p-bar-go'), 'bad number is caught');
    await p.fill('#pNum', '1,500');
    await p.click('#voteBar .p-bar-go');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const sent = db.calls.filter((c) => c[0] === 'vote').pop()[1].p_votes;
    ok(sent.length === 1 && sent[0].n === 1500 && sent[0].v === 1, 'vote: ' + JSON.stringify(sent));
    await p.waitForFunction(() => document.getElementById('pNum').value === '1500', null, { timeout: 5000 });
    ok(!(await p.$('.p-numline')), 'blind: no numbers yet');
    const pid = db.polls[0].id, o = db.options.find((x) => x.poll_id === pid).id;
    db.vote(pid, 'm2', [[o, 1, 800]]); db.vote(pid, 'm3', [[o, 1, 2000]]);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-cover', { timeout: 15000 });
    ok(await p.evaluate(() => getComputedStyle(document.querySelector('.p-numline')).visibility === 'hidden'), 'covered hides the numbers');
    await p.click('.p-cover');
    await p.waitForSelector('.p-result', { timeout: 15000 });
    const st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent,
      dots: document.querySelectorAll('.p-numline-dot').length, rows: [...document.querySelectorAll('.p-numrow')].map((x) => x.querySelector('.p-numrow-n').textContent + x.querySelector('b').textContent).join('|') }));
    ok(st.v === '1,500 元' && /平均 1,433.33 元/.test(st.s) && /800～2,000 元/.test(st.s) && st.dots === 3 && st.rows === '丙2,000 元|甲1,500 元|乙800 元', 'revealed: ' + JSON.stringify(st));
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOT_DIR + '/new-num.png', fullPage: true }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await p.goto(BASE + '/group/poll.html?g=g1', { waitUntil: 'load' });
    await p.waitForSelector('.p-row', { timeout: 15000 });
    ok(/中位數 1,500 元/.test(await p.textContent('.p-row')), 'list: ' + await p.textContent('.p-row'));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: rate with stars and spread 10 points; averages and totals decide', async () => {
  const server = pollServer(), db = server.db;
  const sid = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '哪家好吃', p_note: null, p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['拉麵', '烏龍麵', '屋台'], p_score: true });
  const so = db.options.filter((x) => x.poll_id === sid).map((x) => x.id);
  let p = await openStubbed('/group/poll.html?id=' + sid, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-stars', { timeout: 15000 });
    ok(/評分/.test(await p.textContent('#chips')) && !(await p.$('.p-veto')), 'rating chip');
    await p.click('.p-opt[data-o="' + so[0] + '"] .p-star[data-k="5"]');
    await p.click('.p-opt[data-o="' + so[1] + '"] .p-star[data-k="2"]');
    ok(await p.evaluate((id) => document.activeElement && document.activeElement.dataset.k === '2' && document.activeElement.dataset.o === id, so[1]), 'focus stays on the star');
    await p.click('.p-opt[data-o="' + so[1] + '"] .p-star[data-k="2"]'); // tap again clears
    await p.click('.p-opt[data-o="' + so[1] + '"] .p-star[data-k="3"]');
    await p.click('#voteBar .p-bar-go');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const sent = db.calls.filter((c) => c[0] === 'vote').pop()[1].p_votes.map((x) => so.indexOf(x.o) + ':' + x.v).sort().join(',');
    ok(sent === '0:5,1:3', 'stars sent: ' + sent);
    db.vote(sid, 'm2', [[so[0], 4], [so[2], 5]]);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    let st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent, sub: [...document.querySelectorAll('.p-rate .p-opt-sub')].map((x) => x.textContent).join('|') }));
    ok(st.v === '屋台' && /平均 5.0 顆星 · 1 人評/.test(st.s) && /平均 4.5 ★ · 2 人評/.test(st.sub), 'score result: ' + JSON.stringify(st));
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOT_DIR + '/new-score.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  const pid = db.rpc.create_poll({ p_group_id: 'g1', p_kind: 'choice', p_title: '經費怎麼分', p_note: null, p_multi: false, p_blind: false, p_anonymous: false, p_allow_add: false, p_closes_at: null, p_options: ['住宿', '吃', '玩'], p_points: true });
  const po = db.options.filter((x) => x.poll_id === pid).map((x) => x.id);
  p = await openStubbed('/group/poll.html?id=' + pid, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-step', { timeout: 15000 });
    ok(/還剩 10 點/.test(await p.textContent('.p-left')), 'starts with 10');
    const plus = (k) => p.click('.p-opt[data-o="' + po[k] + '"] .p-step-b[data-k="+"]');
    for (let i = 0; i < 7; i++) await plus(0);
    for (let i = 0; i < 3; i++) await plus(1);
    let st = await p.evaluate((ids) => ({ left: document.querySelector('.p-left').textContent, a: document.querySelector('.p-opt[data-o="' + ids[0] + '"] .p-step-n').textContent,
      full: [...document.querySelectorAll('.p-step-b[data-k="+"]')].every((b) => b.disabled) }), po);
    ok(/10 點都分好了/.test(st.left) && st.a === '7' && st.full, 'all 10 placed: ' + JSON.stringify(st));
    await p.click('.p-opt[data-o="' + po[0] + '"] .p-step-b[data-k="-"]');
    ok(/還剩 1 點/.test(await p.textContent('.p-left')), 'minus gives one back');
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOT_DIR + '/new-points.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await plus(2);
    await p.click('#voteBar .p-bar-go');
    await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 5000 });
    const sent = db.calls.filter((c) => c[0] === 'vote').pop()[1].p_votes.map((x) => po.indexOf(x.o) + ':' + x.v).sort().join(',');
    ok(sent === '0:6,1:3,2:1', 'points sent: ' + sent);
    db.vote(pid, 'm2', [[po[1], 10]]);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    st = await p.evaluate(() => ({ v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent }));
    ok(st.v === '吃' && /13 點 · 2 人給/.test(st.s), 'points result: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('polls: up to N picks, chosen voters, option links and a deadline reminder are saved and enforced', async () => {
  const server = pollServer(), db = server.db;
  let p = await openStubbed('/group/poll.html?new=1&g=g1', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    await p.fill('#pTitle', '要買哪些');
    const ins = p.locator('.p-optin input[type=text]:not(.p-url)');
    await ins.nth(0).fill('麵包'); await ins.nth(1).fill('牛奶'); await ins.nth(1).press('Enter'); await ins.nth(2).fill('蛋');
    await p.locator('.p-optin .p-addx').nth(0).click();
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(600); await p.screenshot({ path: process.env.SHOT_DIR + '/new-more.png' }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await p.locator('.p-optin .p-lnk').nth(0).click();
    await p.locator('.p-optin .p-url').nth(0).fill('javascript:alert(1)');
    ok(!(await p.isVisible('.p-maxpicks')), 'max picks waits for multi');
    await p.click('label[for="pMulti"]');
    await p.click('.p-maxpicks .p-close[data-v="2"]');
    await p.click('.p-who .p-close[data-v="some"]');
    await p.waitForSelector('.p-who-b');
    ok((await p.locator('.p-who-b[aria-pressed="true"]').count()) === 3, 'everyone starts picked');
    await p.click('.p-who-b[data-m="m3"]');
    ok(/2 人可以投/.test(await p.textContent('.p-who-list + .p-sub')), 'who hint');
    ok(!(await p.isVisible('label[for="pRemind"]')), 'no reminder without a deadline');
    await p.click('.p-close[data-k="1d"]');
    ok(await p.isVisible('label[for="pRemind"]') && await p.isChecked('#pRemind'), 'reminder on by default with a deadline');
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.waitForTimeout(1300); await p.screenshot({ path: process.env.SHOT_DIR + '/new-form.png', fullPage: true }); await p.evaluate(() => document.documentElement.removeAttribute('data-theme')); }
    await p.click('.p-submit');
    await p.waitForFunction(() => /https/.test(document.querySelector('.p-form-err')?.textContent || ''), null, { timeout: 5000 });
    await p.locator('.p-optin .p-url').nth(0).fill('https://example.com/bread');
    await p.click('.p-submit');
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    const made = db.calls.find((c) => c[0] === 'create')[1];
    ok(made.p_multi && made.p_max_picks === 2 && JSON.stringify(made.p_voters) === '["m1","m2"]' && made.p_remind && made.p_options[0].url === 'https://example.com/bread', 'sent: ' + JSON.stringify(made));
    ok(/最多選 2 個/.test(await p.textContent('#chips')) && /指定 2 人投/.test(await p.textContent('#chips')), 'chips');
    const link = await p.getAttribute('.p-link', 'href');
    ok(link === 'https://example.com/bread' && (await p.getAttribute('.p-link', 'rel')).includes('noopener'), 'link: ' + link);
    for (let i = 0; i < 3; i++) await p.locator('.p-opts > .p-opt, .p-opt-wrap > .p-opt').nth(i).click();
    ok(/最多選 2 個/.test(await p.textContent('#saved')) && (await p.locator('.p-opt.is-on').count()) === 2, 'a third pick is refused');
    ok(/1 \/ 2|已投 0 \/ 2/.test(await p.textContent('.p-people-t')), 'progress counts only chosen voters: ' + await p.textContent('.p-people-t'));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
  db.me = 'm3';
  p = await openStubbed('/group/poll.html?id=' + db.polls[0].id, true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-opt', { timeout: 15000 });
    ok(/只有指定的人能投/.test(await p.textContent('.p-board-head')) && await p.locator('.p-opt').first().isDisabled(), 'not chosen: watch only');
    await p.goto(BASE + '/group/index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => document.querySelector('#polls .p-row'), null, { timeout: 15000 });
    ok(/不用你投/.test(await p.textContent('#polls .p-row')) && !(await p.$('#polls .p-go')), 'home does not ask them to vote');
  } finally { await p.context().close(); db.me = 'm1'; }
});

await test('polls: pick dates — tap cycles yes, maybe, no; the best days are found; anonymous hides who', async () => {
  const server = pollServer(), db = server.db;
  const p = await openStubbed('/group/poll.html?new=1&g=g1&kind=date', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.p-form', { timeout: 15000 });
    ok(await p.isHidden('.p-optin') && await p.isVisible('#pFrom'), 'date poll shows the date range');
    const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    await p.fill('#pTitle', '哪天聚餐');
    await p.fill('#pFrom', iso(10)); await p.dispatchEvent('#pFrom', 'change');
    await p.fill('#pTo', iso(14)); await p.dispatchEvent('#pTo', 'change');
    ok(/共 5 天/.test(await p.textContent('.p-daterange .p-sub')), 'counts the days');
    // weekdays only, then pick days on the calendar, then back to every day
    const wd = [10, 11, 12, 13, 14].filter((d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getDay() % 6 !== 0; }).length;
    await p.click('.p-mode[data-dm="weekday"]');
    ok(new RegExp('共 ' + wd + ' 天').test(await p.textContent('.p-daterange .p-sub')), 'weekdays only: ' + wd);
    await p.click('.p-mode[data-dm="custom"]');
    await p.waitForSelector('dialog.p-cal', { timeout: 3000 });
    for (const d of [20, 22]) { for (let k = 0; k < 3 && !(await p.$('.p-cal-d[data-d="' + iso(d) + '"]')); k++) await p.click('.p-cal-nav >> nth=1'); await p.click('.p-cal-d[data-d="' + iso(d) + '"]'); }
    ok(/共 2 天/.test(await p.textContent('.p-cal-count')), 'two days picked in the calendar');
    await p.click('.p-cal-done'); await p.waitForSelector('.p-picked-chip', { timeout: 3000 });
    ok((await p.locator('.p-picked-chip').count()) === 2 && /共 2 天/.test(await p.textContent('.p-daterange > .p-sub')), 'picked days listed');
    await p.click('.p-mode[data-dm="all"]');
    ok(/共 5 天/.test(await p.textContent('.p-daterange > .p-sub')), 'back to every day');
    await p.click('label[for="pAnon"]');
    await p.click('.p-submit');
    await p.waitForSelector('.p-day[data-o]', { timeout: 15000 });
    const pid = db.polls[0].id, o = db.options.filter((x) => x.poll_id === pid);
    ok(db.polls[0].anonymous && o.length === 5 && o[0].day === iso(10), 'made: ' + JSON.stringify(db.polls[0]));
    const day = p.locator('.p-day[data-o]').first();
    await day.click(); await day.click();
    ok(await day.evaluate((b) => b.classList.contains('v-maybe')), 'two taps = maybe');
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent), null, { timeout: 6000 });
    ok(db.votes.length === 1 && db.votes[0].value === 1 && db.votes[0].option_id === o[0].id, 'saved maybe: ' + JSON.stringify(db.votes));
    await p.click('.p-quick .sbs-btn >> nth=0');
    await p.click('#voteBar .p-bar-go'); await p.waitForFunction(() => /已存好/.test(document.getElementById('saved').textContent) && document.querySelectorAll('.p-day.v-yes').length === 5, null, { timeout: 6000 });
    // the others: days 2–4 suit everyone; not blind, so the heat and the best run show as votes come in
    db.vote(pid, 'm2', [[o[1].id, 2], [o[2].id, 2], [o[3].id, 1], [o[4].id, 0]]); db.vote(pid, 'm3', [[o[0].id, 0], [o[1].id, 2], [o[2].id, 2], [o[3].id, 2]]);
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.p-result', { timeout: 15000 });
    const st = await p.evaluate(() => ({ k: document.querySelector('.p-result-k').textContent, v: document.querySelector('.p-result-v').textContent, s: document.querySelector('.p-result-s').textContent,
      best: document.querySelectorAll('.p-day.is-best').length, heat: [...document.querySelectorAll('.p-dheat')].map((x) => x.textContent).join(), faces: document.querySelectorAll('.p-opt .p-av, .p-day .p-av').length }));
    ok(st.k === '目前最多人可以' && /–/.test(st.v) && st.s === '3 / 3 人可以（有人勉強）' && st.best === 3 && st.heat === '1,3,3,3,1' && st.faces === 0, 'dates: ' + JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

/* ---------- v1045：檢查後修的東西 ---------- */
function twoGroups() {
  const server = pollServer();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: 'Alpha' } }, { id: 'm9', group_id: 'g2', groups: { name: 'Beta' } }];
  server.people.g2 = [{ id: 'm9', group_id: 'g2', name: 'Solo', user_id: 'u1' }];
  server.bal = [{ member_id: 'm1', currency: 'TWD', balance: -500 }, { member_id: 'm9', currency: 'TWD', balance: 900 }];
  const trip = (slug, title) => ({ slug, title, path: '/trip/shared/schedule.html?t=' + slug, start_date: dayAhead(40), end_date: dayAhead(42), archived_at: null });
  server.trips = { g1: [trip('a1', 'AlphaTrip')], g2: [trip('b1', 'BetaTrip')] };
  server.rest = { events: () => [], notifications: () => [] };
  return server;
}
const homeState = (p) => p.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith('group-home:')), c = k && JSON.parse(localStorage[k]);
  return { name: document.querySelector('.g-name').textContent, people: document.querySelectorAll('#people li').length, bal: document.getElementById('balance').textContent,
    trips: document.getElementById('featured').textContent + document.getElementById('trips').textContent, saved: c && [c.active, c.people.length, c.trips && c.trips.length, c.bal && c.bal.length].join() };
});
const wakeUp = (p) => p.evaluate(() => { const o = Date.now; Date.now = () => o() + 25000; document.dispatchEvent(new Event('visibilitychange')); });

await test('group home: losing the connection keeps what was on screen and what was saved', async () => {
  const p = await openStubbed('/group/index.html', true, twoGroups(), { signedIn: true });
  try {
    await p.waitForFunction(() => /500/.test(document.getElementById('balance').textContent), null, { timeout: 15000 });
    await p.waitForTimeout(1200);
    const before = await homeState(p);
    ok(before.people === 3 && /AlphaTrip/.test(before.trips) && before.saved === 'g1,3,1,1', 'loaded: ' + JSON.stringify(before));
    let tried = 0;
    await p.context().route(SB, (r) => { tried++; return r.abort(); });
    await wakeUp(p);
    await p.waitForTimeout(12000);   // supabase-js 會先自己重試約 7 秒
    ok(tried > 5, 'it did try to refresh: ' + tried);
    const after = await homeState(p);
    ok(JSON.stringify(after) === JSON.stringify(before), 'changed: ' + JSON.stringify(after));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('group home: a slow refresh of the old group never ends up in the new one', async () => {
  const p = await openStubbed('/group/index.html', true, twoGroups(), { signedIn: true });
  try {
    await p.waitForFunction(() => /500/.test(document.getElementById('balance').textContent), null, { timeout: 15000 });
    await p.waitForTimeout(1200);
    await p.context().route((u) => SB.test(u.href) && /eq\.g1/.test(u.href), async (r) => { await new Promise((z) => setTimeout(z, 2500)); await r.fallback(); });
    await wakeUp(p); await p.waitForTimeout(100);
    await p.click('.g-pick'); await p.click('.g-gopt[data-gid="g2"]');
    await p.waitForFunction(() => /BetaTrip/.test(document.getElementById('home').textContent), null, { timeout: 8000 });
    await p.waitForTimeout(4000);
    await p.evaluate(() => document.dispatchEvent(new CustomEvent('splitbill-lang-changed')));
    const st = await homeState(p);
    ok(st.name.includes('Beta') && st.people === 1 && /900/.test(st.bal) && /BetaTrip/.test(st.trips) && !/Alpha/.test(st.trips) && st.saved === 'g2,1,1,1', JSON.stringify(st));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('members page: a balance that could not be read is not shown as settled, and nobody can be removed on it', async () => {
  for (const fail of [true, false]) {
    const server = twoGroups();
    Object.assign(server.rest, { groups: () => ({ id: 'g1', name: 'Alpha', invite_code: 'abcd1234', created_by: 'u1' }), group_admins: () => [], member_claims: () => [],
      members: () => [{ id: 'm1', name: '甲', user_id: 'u1', left_at: null, merged_into: null }, { id: 'm4', name: '丁', user_id: null, left_at: null, merged_into: null }] });
    server.rpc.list_invite_links = () => [];
    server.rpc.member_balances = () => fail ? { __error: 'boom' } : [];
    const p = await openStubbed('/group/members.html', true, server, { signedIn: true });
    try {
      await p.waitForSelector('[data-focus="m-m4"]', { timeout: 15000 });
      await p.click('[data-focus="m-m4"]');
      const st = await p.evaluate(() => ({ sub: [...document.querySelectorAll('.m-sub')].map((x) => x.textContent).join('|'), remove: document.querySelectorAll('.m-danger .m-act').length }));
      ok(fail ? st.sub === '讀不到金額|讀不到金額' && st.remove === 0 : st.sub === '沒有欠款|沒有欠款' && st.remove === 1, 'fail=' + fail + ': ' + JSON.stringify(st));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('trip page: a sign-in from two hours ago is renewed, so the shared bring-list still shows', async () => {
  for (const good of [true, false]) {
    const server = fresh(), L = listEngine();
    server.trip = { version: 3, data: {}, can_edit: true };
    server.rpc = L.rpc;
    const p = await openStubbed('/group/icon.svg', true, server);
    try {
      let asked = 0; const auth = [];
      await p.context().route(/\/auth\/v1\/token/, (r) => { asked++; return good ? r.fulfill({ status: 200, contentType: 'application/json', body: fakeSession().replace('a.b.c', 'new.b.c') }) : r.fulfill({ status: 400, contentType: 'application/json', body: '{"code":"refresh_token_not_found","message":"x"}' }); });
      p.on('request', (r) => { if (/rpc\/list_items/.test(r.url())) auth.push(r.headers().authorization); });
      await p.context().addInitScript(([k, v]) => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem(k, v); } }, [TOKEN_KEY, fakeSession(Date.now() - 2 * 3600000)]);
      await p.goto(BASE + '/trip/' + TRIPS[0] + '/schedule.html#packing', { waitUntil: 'load' });
      await p.waitForSelector('#page-packing', { state: 'attached', timeout: 15000 });
      if (good) await p.waitForSelector('#page-packing .gl:not([hidden])', { timeout: 15000 }); else await p.waitForTimeout(5000);
      ok(asked >= 1, 'the sign-in was renewed');
      if (good) ok(auth[0] === 'Bearer new.b.c', 'the new sign-in is used: ' + auth);
      else ok(!(await p.locator('#page-packing .gl:not([hidden])').count()) && !auth.length && (await p.locator('#page-packing').textContent()).length > 20, 'really signed out: no list, the trip still shows');
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

function noticeRpc(server, { admin = false } = {}) {
  const N = server.N = { list: [], calls: [], seq: 0 };
  N.add = (body, o = {}) => { const n = { id: '00000000-0000-4000-a000-' + String(++N.seq).padStart(12, '0'), body, pinned: false, until: null, by: 'm2', at: new Date(Date.now() - 3600000 + N.seq * 1000).toISOString(), edited: null, got: [], ...o }; N.list.unshift(n); return n; };
  Object.assign(server.rpc, {
    notice_list: () => ({ me: 'm1', admin, members: [{ id: 'm1', name: '小張', real: true }, { id: 'm2', name: '阿明', real: true }, { id: 'm3', name: '佩佩', real: true }, { id: 'm4', name: '阿德', real: false }], notices: N.list }),
    notice_save: (b) => { N.calls.push(['save', b]); const n = N.list.find((x) => x.id === b.p_notice); if (!n) return N.add(b.p_body, { by: 'm1', pinned: b.p_pinned, until: b.p_until, at: new Date().toISOString() }).id; if (n.body !== b.p_body) n.edited = new Date().toISOString(); Object.assign(n, { body: b.p_body, pinned: b.p_pinned, until: b.p_until }); if (b.p_again) n.got = []; return n.id; },
    notice_update: (b) => { N.calls.push(['upd', b]); const n = N.list.find((x) => x.id === b.p_notice); if (!n) return 'GONE'; if (b.p_action === 'got') n.got.push('m1'); if (b.p_action === 'ungot') n.got = n.got.filter((x) => x !== 'm1'); if (/pin/.test(b.p_action)) n.pinned = b.p_action === 'pin'; if (b.p_action === 'remove') N.list = N.list.filter((x) => x !== n); return 'OK'; },
  });
  return N;
}
const noteShot = async (p, n, full = true) => { if (process.env.SHOT_DIR) { await p.waitForTimeout(700); await p.screenshot({ path: process.env.SHOT_DIR + '/' + n + '.png', fullPage: full }); } };
await test('notices on the group home: new ones open, read ones one line, nothing to read one quiet row', async () => {
  const server = pollServer(), N = noticeRpc(server);
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  const home = () => p.evaluate(() => ({ sec: !document.getElementById('noteSec').hidden, line: !document.getElementById('noteLine').hidden && document.getElementById('noteLine').textContent.trim(), href: document.getElementById('noteLine').getAttribute('href'),
    big: [...document.querySelectorAll('#notes .n-card .n-body')].map((x) => x.textContent), rows: [...document.querySelectorAll('#notes .p-row .sbs-title')].map((x) => x.textContent), all: !document.getElementById('notesAll').hidden && document.getElementById('notesAll').textContent, wide: document.documentElement.scrollWidth > innerWidth }));
  const again = async () => { await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false', null, { timeout: 15000 }); await p.waitForTimeout(150); };
  try {
    await p.waitForSelector('#noteLine:not([hidden])', { timeout: 15000 }); await p.waitForFunction(() => document.getElementById('home').getAttribute('aria-busy') === 'false');
    let s = await home(); ok(!s.sec && /貼公告/.test(s.line) && /new=1/.test(s.href), 'no notices: ' + JSON.stringify(s)); await noteShot(p, 'note-home-none');
    const day = 86400000;
    N.add('很久以前的公告', { at: new Date(Date.now() - 20 * day).toISOString(), got: ['m1'] });
    N.add('過期的集合時間', { until: '2020-01-01' });
    N.add('這個月的聚餐改到月底', { at: new Date(Date.now() - 2 * day).toISOString(), got: ['m1', 'm3'] });
    const long = N.add('<b>週六</b>早上 9 點，台北車站東三門集合\n報名表：https://example.test/form?a=1&b=2。\n1. 帶身分證\n2. 帶雨衣\n3. 帶水壺\n4. 帶零錢\n5. 不要遲到');
    await again(); s = await home();
    ok(s.sec && !s.line && s.big.length === 1 && s.big[0].startsWith('<b>週六</b>') && s.rows.join() === '這個月的聚餐改到月底' && /4/.test(s.all) && !s.wide, 'one new, one read: ' + JSON.stringify(s));
    ok(await p.evaluate(() => { const a = document.querySelector('#notes .n-body a'); return a.href === 'https://example.test/form?a=1&b=2' && a.rel.includes('noopener') && !document.querySelector('#notes .n-full').hidden; }), 'the address is a link without the full stop, a long one offers the rest');
    await noteShot(p, 'note-home-new');
    await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await noteShot(p, 'note-home-dark'); await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await p.click('#notes .n-got'); await p.waitForFunction(() => !document.querySelector('#notes .n-card'));
    s = await home(); ok(s.rows.length === 2 && N.calls.at(-1)[1].p_action === 'got' && N.calls.at(-1)[1].p_notice === long.id, 'pressed: it folds to one line ' + JSON.stringify(s)); ok(await p.evaluate(() => [...document.querySelectorAll('#notes .sbs-title')].every((x) => x.getBoundingClientRect().width > 150)), 'the titles have room'); await noteShot(p, 'note-home-read'); if (process.env.SHOT_DIR) { await p.setViewportSize({ width: 1280, height: 900 }); await noteShot(p, 'note-home-wide', false); await p.setViewportSize({ width: 375, height: 812 }); }
    N.list = N.list.filter((n) => /很久|過期/.test(n.body)); await again();
    s = await home(); ok(!s.sec && /2 則/.test(s.line) && !/new=1/.test(s.href), 'only old ones: one row that leads to them ' + JSON.stringify(s));
    N.list = []; N.add('置頂的老公告', { pinned: true, got: ['m1'], at: new Date(Date.now() - 90 * day).toISOString() }); await again();
    s = await home(); ok(s.rows.join() === '置頂的老公告', 'a pinned one stays: ' + JSON.stringify(s));
    ok(!p.errs.length, p.errs.join('; '));
    // the database does not know notices yet, or the call fails: the home looks as before
    server.rpc.notice_list = () => ({ __error: 'x' }); await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('group-home:')).forEach((k) => localStorage.removeItem(k))); await again();
    s = await home(); ok(!s.sec && !s.line, 'hidden when it cannot be read: ' + JSON.stringify(s));
  } finally { await p.context().close(); }
});
await test('notices page: post, pin, set an end date, confirm, edit and ask again, delete', async () => {
  const server = pollServer(), N = noticeRpc(server), old = N.add('民宿門鎖密碼在群組訊息裡', { got: ['m3'] });
  const p = await openStubbed('/group/notice.html?g=00000000-0000-4000-8000-0000000000aa&new=1', true, server, { signedIn: true });
  const card = (id) => '[data-id="' + id + '"] ';
  try {
    await p.waitForSelector('.n-form', { timeout: 15000 });
    await p.click('.n-form [type=submit]'); ok(/請填/.test(await p.textContent('.n-form .g-err')) && !N.calls.length, 'needs words');
    await p.fill('#nBody', '  週六 9:00 集合\n\n<img src=x onerror=alert(1)>  '); await p.click('.n-form [data-k=pick]');
    await p.waitForSelector('.n-date:not([hidden])'); ok(await p.evaluate(() => !!document.querySelector('.n-date .dp-btn, .n-date button')), 'the date field is the designed one'); await noteShot(p, 'note-form');
    await p.click('.n-form [data-k=week]'); await p.check('#nPin'); await p.click('.n-form [type=submit]');
    await p.waitForFunction(() => !document.querySelector('.n-form') && document.querySelectorAll('.n-card').length === 2);
    const sent = N.calls.at(-1)[1], mine = N.list[0];
    ok(sent.p_body === '週六 9:00 集合\n\n<img src=x onerror=alert(1)>' && sent.p_pinned === true && sent.p_notice === null && (Date.parse(sent.p_until) - Date.now()) / 86400000 > 5, 'sent: ' + JSON.stringify(sent));
    ok(!(await p.$('.n-body img')) && !/new=1/.test(p.url()) && await p.evaluate((id) => document.querySelector('.n-card').dataset.id === id, mine.id), 'text stays text, pinned first, and a reload does not open the form again');
    ok(!(await p.$(card(mine.id) + '.n-got')) && /還沒有人/.test(await p.textContent(card(mine.id) + '.n-who')), 'nothing to confirm on my own');
    // someone else's: confirm, see who, take it back; no menu
    ok(!(await p.$(card(old.id) + '.g-more')), 'not mine, not an admin: no menu');
    await p.click(card(old.id) + '.n-got'); await p.waitForSelector(card(old.id) + '.n-got[aria-pressed=true]'); ok(/2 人收到/.test(await p.textContent(card(old.id) + '.n-who')), 'counted');
    await p.click(card(mine.id) + '.n-who'); const names = await p.textContent(card(mine.id) + '.n-names'); ok(/還沒：/.test(names) && /阿明/.test(names) && /佩佩/.test(names) && !/阿德|小張/.test(names), 'who has not: ' + names);
    await noteShot(p, 'note-page'); await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await noteShot(p, 'note-page-dark'); await p.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await p.click(card(old.id) + '.n-got'); await p.waitForSelector(card(old.id) + '.n-got[aria-pressed=false]');
    // edit in place, ask everyone again
    mine.got = ['m2']; await p.click(card(mine.id) + '.g-more'); await noteShot(p, 'note-menu'); await p.click(card(mine.id) + '.n-menu button:has-text("編輯")');
    ok(/週六 9:00/.test(await p.inputValue('#nBody')) && await p.isChecked('#nPin') && (await p.getAttribute('.n-form [data-k=pick]', 'aria-checked')) === 'true', 'the form is filled in'); await noteShot(p, 'note-edit');
    await p.fill('#nBody', '週六改 10:00 集合'); await p.click('.n-form [data-k=always]'); await p.check('#nAgain'); await p.click('.n-form [type=submit]');
    await p.waitForFunction(() => !document.querySelector('.n-form')); const ed = N.calls.at(-1)[1];
    ok(ed.p_again === true && ed.p_until === null && ed.p_notice === mine.id && /改過/.test(await p.textContent(card(mine.id) + 'time')) && /還沒有人/.test(await p.textContent(card(mine.id) + '.n-who')), 'saved and asked again');
    // a half-written form survives a refresh
    await p.click('.sbf-primary'); await p.fill('#nBody', '寫到一半'); await p.evaluate(() => window.sbRefresh()); await p.waitForTimeout(200); ok((await p.inputValue('#nBody')) === '寫到一半', 'kept'); await p.click('.n-form .btn.secondary');
    // past ones are folded away; a link from a notification opens them
    mine.until = '2020-01-01'; await p.evaluate(() => window.sbRefresh()); await p.waitForSelector('.w-done'); ok(await p.evaluate(() => !document.querySelector('.w-done').open), 'folded');
    await p.goto(BASE + '/group/notice.html?g=00000000-0000-4000-8000-0000000000aa&open=' + mine.id, { waitUntil: 'load' }); await p.waitForSelector('.w-done[open] .n-card.is-hit', { timeout: 15000 });
    await p.click(card(mine.id) + '.g-more'); await p.click(card(mine.id) + '.g-del'); ok(N.list.length === 2, 'asks first'); await p.click(card(mine.id) + '.g-del'); await p.waitForFunction(() => document.querySelectorAll('.n-card').length === 1);
    for (const w of [320, 1280]) { await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(150); ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'no sideways scroll at ' + w); if (w > 1000) await noteShot(p, 'note-page-wide'); }
    for (const lang of ['ja', 'en']) { await p.evaluate((l) => localStorage.setItem('splitbill-lang', l), lang); await p.setViewportSize({ width: 320, height: 800 }); await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.n-card', { timeout: 15000 }); await p.click('.sbf-primary'); await p.waitForTimeout(200); const x = await p.evaluate(() => ({ t: document.getElementById('main').textContent, w: document.documentElement.scrollWidth })); ok(!/notice\.|公告/.test(x.t) && x.w <= 320, lang + ': ' + JSON.stringify(x)); await noteShot(p, 'note-' + lang); }
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('group home: two even columns on a computer, one ordered column on a phone; long titles and big amounts fit a 320 px screen', async () => {
  const server = twoGroups();
  server.bal = [{ member_id: 'm1', currency: 'TWD', balance: -1234567 }];
  const p = await openStubbed('/group/index.html', false, server, { signedIn: true });
  try {
    await p.waitForFunction(() => /1,234,567/.test(document.getElementById('balance').textContent), null, { timeout: 15000 });
    const box = () => p.evaluate(() => Object.fromEntries(['.g-bill', '.g-polls', '.g-trips', '.g-wish', '.g-set', '.g-amt-n', '#splitbillTile .g-go'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }]; })));
    const d = await box();
    ok(d['.g-polls'].x === d['.g-wish'].x && d['.g-trips'].x > d['.g-polls'].r && d['.g-wish'].y - d['.g-polls'].b < 60, 'desktop: ' + JSON.stringify(d));
    await p.setViewportSize({ width: 320, height: 700 });
    await p.waitForTimeout(900);
    const m = await box();
    ok(m['.g-bill'].y < m['.g-polls'].y && m['.g-polls'].y < m['.g-trips'].y && m['.g-trips'].y < m['.g-wish'].y && m['.g-wish'].y < m['.g-set'].y, 'phone order: ' + JSON.stringify(m));
    ok(m['.g-amt-n'].r <= m['#splitbillTile .g-go'].x, 'the amount stays clear of the arrow: ' + JSON.stringify(m));
    await p.evaluate(() => localStorage.setItem('splitbill-lang', 'en'));
    for (const path of ['/group/settings.html', '/group/memory.html']) {
      await p.goto(BASE + path, { waitUntil: 'load' });
      await p.waitForSelector('.sb-title-pie', { timeout: 15000 });
      await p.waitForTimeout(500);
      const t = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { back: r('.g-back').right, pie: r('.sb-title-pie').left, pieR: r('.sb-title-pie').right, h: r('.g-set-title').left, hr: r('.g-set-title').right, w: document.documentElement.scrollWidth }; });
      ok(t.back <= t.pie + 4 && t.pieR <= t.h + 8 && t.hr <= 320 && t.w <= 320, path + ': ' + JSON.stringify(t));
    }
    ok(await p.evaluate(() => t('poll.nVotes', { n: 1 }) === '1 vote' && t('poll.nVotes', { n: 2 }) === '2 votes'), 'singular and plural');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('search: one box finds everything in the group; late answers lose, hits open the right place', async () => {
  const server = pollServer(), G = '00000000-0000-4000-8000-0000000000aa', asked = [];
  const shot = async (p, n) => { if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/' + n + '.png' }); };
  const y = new Date().getFullYear(), ex = (i) => ({ t: 'expense', n: 47, id: 'x' + i, title: i ? '拉麵 ' + i : '<img src=x onerror="window.__pwn=1">拉麵', day: (y - 1) + '-08-19', amount: 1200, currency: 'JPY', who: '甲', note: '', comment: i === 1 ? '這間拉麵排很久' : null });
  server.rpc.group_search = (b) => { asked.push(b); if (b.p_q === '壞') return { __error: 'boom' }; if (b.p_q !== '拉麵') return [];
    return [...Array(7).keys()].map(ex).concat([
      { t: 'repay', n: 1, id: 'r1', from: '甲', to: '乙', day: y + '-03-01', amount: 500, currency: 'TWD', note: '拉麵錢' },
      { t: 'event', n: 1, id: 'e1', title: '吃拉麵', day: y + '-04-01', place: '中山', status: 'cancelled' },
      { t: 'poll', n: 1, id: 'p1', title: '晚餐', at: y + '-05-01T10:00:00Z', options: '拉麵、壽司', ended: true },
      { t: 'wish', n: 1, id: 'w1', title: '拉麵店', place: '', done: false },
      { t: 'trip', n: 2, slug: 'fukuoka', title: '九州', path: '/trip/fukuoka/schedule.html', day_no: 2, theme: '市區', day: '2026-08-18', spot: '午餐 拉麵' },
      { t: 'trip', n: 2, slug: 'z', title: '壞路徑拉麵', path: 'javascript:alert(1)', day_no: null, day: '2026-08-18' }]); };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#tiles:not([hidden])', { timeout: 15000 });
    await p.waitForFunction(() => /g=/.test(document.getElementById('findBtn').href));
    const b = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { find: r('#findBtn'), bill: r('.g-bill'), head: r('.g-head'), w: document.documentElement.scrollWidth }; });
    ok(b.find.top >= b.head.bottom && b.find.bottom <= b.bill.top && b.find.height >= 44 && b.w <= 375, 'the search bar sits above the bill: ' + JSON.stringify(b));
    await p.waitForTimeout(1200); await shot(p, 'search-home');
    if (process.env.SHOT_DIR) { await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark')); await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(500); await shot(p, 'search-home-wide'); await p.setViewportSize({ width: 375, height: 812 }); }
    await p.goto(BASE + '/group/search.html?g=' + G, { waitUntil: 'load' });
    await p.waitForSelector('.p-empty');
    ok(!asked.length, 'nothing is asked before typing');
    await p.fill('#q', '沒有'); await p.waitForSelector('.p-empty-t');
    await p.fill('#q', '壞'); await p.waitForFunction(() => /讀不到/.test(document.getElementById('main').textContent));
    await p.fill('#q', '拉麵'); await p.waitForSelector('.s-list');
    ok(asked.at(-1).p_group_id === G && asked.at(-1).p_q === '拉麵', 'asked: ' + JSON.stringify(asked.at(-1)));
    const st = await p.evaluate(() => ({ heads: [...document.querySelectorAll('#main h2')].map((x) => x.textContent), vis: [...document.querySelectorAll('#main section:first-child li')].filter((l) => l.offsetHeight).length,
      href: [...document.querySelectorAll('#main a')].map((a) => a.getAttribute('href')), t: document.querySelector('#main .sbs-title').textContent, sub: document.querySelectorAll('#main .sbs-hint')[1].textContent, amt: document.querySelector('.s-amt').textContent,
      mark: document.querySelector('#main mark').textContent, pwn: window.__pwn, wide: document.documentElement.scrollWidth > innerWidth, say: document.getElementById('qStatus').textContent, url: location.search }));
    ok(st.heads.join() === '帳目 47,活動 1,投票 1,想去清單 1,行程 2,還款 1' && st.vis === 5, 'sections: ' + st.heads.join() + ' shown ' + st.vis);
    ok(st.t.startsWith('<img') && !st.pwn && st.mark === '拉麵' && !st.href.some((h) => /javascript/.test(h)), 'text stays text, and a bad path is left out');
    ok(st.sub.includes((y - 1) + '/8/19') && st.sub.includes('留言：這間拉麵') && /¥1,200/.test(st.amt), 'the line under it: ' + st.sub + ' ' + st.amt);
    ok(st.href.includes('/trip/fukuoka/schedule.html#day-2') && st.href.includes('/group/poll.html?id=p1') && st.href.some((h) => /openRepayment=r1/.test(h)) && st.href.some((h) => /openExpense=x1/.test(h)), 'links: ' + st.href.join(' '));
    ok(/53/.test(st.say), 'says how many: ' + st.say);
    ok(!st.wide && !/拉麵|%E6/.test(st.url), 'fits, and the words stay out of the address');
    await shot(p, 'search-list');
    await p.click('.g-act-more');
    ok((await p.evaluate(() => [...document.querySelectorAll('#main section:first-child li')].filter((l) => l.offsetHeight).length)) === 7 && /只列出最近的 7 筆/.test(await p.textContent('.s-more-note')), 'show all, and say the rest are not listed');
    await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.s-list');
    ok((await p.inputValue('#q')) === '拉麵', 'coming back keeps the words');
    // a slow old answer must not replace a newer one
    server.delay = 900; await p.fill('#q', '沒有'); await p.waitForTimeout(400); server.delay = 0; await p.fill('#q', '拉麵'); await p.waitForTimeout(1300);
    ok(!!(await p.$('.s-list')), 'the late answer was dropped');
    await p.click('#qClear'); await p.waitForSelector('.p-empty'); ok((await p.inputValue('#q')) === '' && await p.isHidden('#qClear'), 'cleared');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('trip on a phone: the day map starts small, grows on a tap and folds back with the whole route in view', async () => {
  const p = await open(TRIPS[0], true);
  try {
    const day = await p.evaluate(() => [...document.querySelectorAll('.day-page[id^="day-"]')].findIndex((d) => d.querySelector('.daymap-grow')));
    ok(day >= 0, 'no day with a map'); await p.evaluate((i) => { location.hash = '#day-' + i; }, day); await p.waitForSelector('#day-' + day + ' .daypin', { timeout: 15000 });
    const st = () => p.evaluate((i) => { const box = document.querySelector('#daymap-' + i).getBoundingClientRect(), b = document.querySelector('#day-' + i + ' .daymap-grow');
      return { h: Math.round(box.height), open: b.getAttribute('aria-expanded'), out: [...document.querySelectorAll('#daymap-' + i + ' .daypin')].filter((x) => { const r = x.getBoundingClientRect(); return r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1; }).length }; }, day);
    const a = await st(); ok(a.h < 120 && a.open === 'false' && !a.out, 'at first: ' + JSON.stringify(a));
    await p.click('#day-' + day + ' .daymap-grow'); await p.waitForTimeout(500);
    const b = await st(); ok(b.h > 250 && b.open === 'true' && !b.out, 'opened: ' + JSON.stringify(b));
    await p.click('#day-' + day + ' .daymap-grow'); await p.waitForTimeout(500);
    const c = await st(); ok(c.h === a.h && c.open === 'false' && !c.out, 'folded again: ' + JSON.stringify(c));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('copy a trip: new dates, same plans; old flights, tickets and contacts stay behind', async () => {
  const server = fresh();
  server.groups = [{ group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1'; server.people = { g1: [{ name: '甲', user_id: 'u1' }] };
  server.trips = { g1: [{ slug: 'old1', title: '九州', path: '/trip/shared/schedule.html?t=old1', start_date: '2025-12-30', end_date: '2025-12-31', archived_at: null }] };
  const day = (date, theme) => ({ date, theme, route: '', hotel: '博多飯店', items: [{ type: 'transit', mode: 'air', from: '桃園', to: '福岡', ft: '06:55', tt: '10:35', line: 'IT246', price: 'NT$1', transfer: '' }, { type: 'activity', tag: 'sight', text: '太宰府', time: '13:00', map: '太宰府' }] });
  server.trip = { version: 4, can_edit: true, data: { days: [day('12/30（二）', '抵達'), day('12/31（三）', '市區')], INFO: { 太宰府: { intro: '神社', coupon: '九折券' } }, COORDS: { 太宰府: [33.5, 130.5] }, PACKING: [{ cat: '文件', items: ['護照'] }],
    FLIGHTS: [{ date: '12/30（二）', note: '去程', entries: [{ flight: 'IT246' }] }], CONTACTS: [{ name: '小王', phone: '0900' }], LODGING: [], WEATHER_CITIES: [], TRIP: { title: '九州', dests: ['福岡'], start: '2025-12-30', end: '2025-12-31', dateRange: 'x', departISO: '2025-12-30T06:55:00+08:00' } } };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('.g-trip-row', { timeout: 15000 });
    const y = new Date().getFullYear() + 2;
    await p.click('.g-trip-row .g-more');
    if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/copy-menu.png' });
    await p.click('[data-act=copy]'); await p.waitForSelector('#newTrip:not([hidden]) #ntCopy:not([hidden])');
    ok((await p.inputValue('#ntTitle')) === '九州（複製）' && await p.isDisabled('#ntEnd') && /2 天/.test(await p.textContent('#ntCopy')), 'the form says what is copied');
    await p.click('#ntGo'); ok(/出發/.test(await p.textContent('#ntErr')) && !server.created, 'needs a start date');
    await p.fill('#ntStart', y + '-02-28'); await p.dispatchEvent('#ntStart', 'change');
    const end = y % 4 === 0 ? y + '-02-29' : y + '-03-01';
    ok((await p.inputValue('#ntEnd')) === end, 'the return date: ' + await p.inputValue('#ntEnd'));
    if (process.env.SHOT_DIR) await p.screenshot({ path: process.env.SHOT_DIR + '/copy-form.png' });
    // cancel forgets the copy
    await p.click('#ntCancel'); await p.click('#newTripBtn'); ok(await p.isHidden('#ntCopy') && !(await p.isDisabled('#ntEnd')) && (await p.inputValue('#ntTitle')) === '', 'a plain new trip is plain again');
    await p.click('#ntCancel'); await p.click('.g-trip-row .g-more'); await p.click('[data-act=copy]'); await p.waitForSelector('#ntCopy:not([hidden])');
    await p.fill('#ntTitle', '九州二訪'); await p.fill('#ntStart', y + '-02-28');
    await Promise.all([p.waitForNavigation({ timeout: 15000 }), p.click('#ntGo')]);
    const c = server.created, d = c.p_data, raw = JSON.stringify(d);
    ok(c.p_title === '九州二訪' && c.p_start === y + '-02-28' && c.p_end === end && d.days[0].date.startsWith('2/28（') && d.TRIP.start === c.p_start && d.TRIP.title === '九州二訪' && d.TRIP.dests[0] === '福岡', 'dates: ' + raw.slice(0, 200));
    ok(!/IT246|06:55|10:35|0900|九折券|12\/3/.test(raw), 'something old came along: ' + raw);
    ok(d.days[1].theme === '市區' && d.days[0].items[1].time === '13:00' && d.days[0].items[0].from === '桃園' && d.PACKING[0].items[0] === '護照' && d.COORDS.太宰府 && d.INFO.太宰府.intro === '神社', 'the plans came along');
    await p.waitForSelector('dialog.te[open]', { timeout: 15000 });
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('Splitbill: an old expense and repayment open in the same Add form; changing only the words keeps the split', async () => {
  // shares that no equal/ratio split could give: they must come back exactly as they were unless the money changes
  const ex = { id: 'x1', group_id: 'g1', amount: 900, description: '晚餐', note: '續攤', expense_date: dayAhead(-1), created_at: dayAhead(-1) + 'T12:00:00Z', created_by: 'm1', currency: 'TWD', category: 'food',
    payers: [{ member_id: 'm1', amount: 900 }], shares: [{ member_id: 'm1', amount: 100 }, { member_id: 'm2', amount: 300 }, { member_id: 'm3', amount: 500 }] };
  const even = Object.assign({}, ex, { id: 'x2', description: '計程車', note: null, category: 'transport', shares: ['m1', 'm2', 'm3'].map((m) => ({ member_id: m, amount: 300 })) });
  const rp = { id: 'r1', group_id: 'g1', from_member: 'm2', to_member: 'm1', amount: 500, note: null, payment_date: dayAhead(-1), created_at: dayAhead(-1) + 'T13:00:00Z', created_by: 'm1', currency: 'TWD', confirm_status: 'confirmed' };
  const run = async (mobile, act) => {
    const server = pollServer(), writes = [];
    const table = (name, rows) => (u, body) => { if (body) { writes.push({ t: name, q: u.search, body }); return []; } const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : rows; };
    server.rest = { expenses: table('expenses', [ex, even]), repayments: table('repayments', [rp]), notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [] };
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, server, { signedIn: true });
    try {
      // the tabs work once the page has signed in and loaded; keep pressing 紀錄 until it opens
      await p.waitForFunction(() => { const t = document.querySelector('.app-tab[data-tab="history"]'); if (window.memberRows) t.click(); return t.classList.contains('active'); }, null, { timeout: 15000, polling: 300 });
      await p.waitForSelector('#expenseHistory .exp-item[data-id="x1"]', { timeout: 15000 });
      await act(p, writes);
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  };
  const form = (p) => p.evaluate(() => { const r = document.querySelector('.af-backdrop.open'); return r && { title: r.querySelector('.af-title').textContent.trim(), tabs: !!r.querySelector('.af-seg'),
    amt: (r.querySelector('.af-amt-in') || {}).value, desc: (r.querySelector('.af-desc') || {}).value, go: r.querySelector('.af-go').textContent.trim(),
    from: (r.querySelector('[data-k="rFrom"]') || {}).value, to: (r.querySelector('[data-k="rTo"]') || {}).value, rAmt: (r.querySelector('[data-k="rAmt"]') || {}).value }; });
  const openExpense = async (p, id) => { await p.click('#expenseHistory .exp-item[data-id="' + id + '"]'); await p.click('#expDebtModalEditBtn'); await p.waitForSelector('.af-backdrop.open .af-desc', { timeout: 8000 }); await p.waitForTimeout(300); };

  // 1) only the name changes: the same payers and the same uneven shares go back, to the same row
  await run(true, async (p, writes) => {
    await openExpense(p, 'x1');
    const f = await form(p);
    ok(f && f.title === '編輯支出' && !f.tabs && f.amt === '900' && f.desc === '晚餐' && f.go === '儲存修改', 'the form: ' + JSON.stringify(f));
    await p.fill('.af-desc', '宵夜'); await p.click('.af-go');
    await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    const w = writes.filter((x) => x.t === 'expenses');
    ok(w.length === 1 && /id=eq\.x1/.test(w[0].q) && w[0].body.description === '宵夜' && w[0].body.amount === 900 && w[0].body.note === '續攤', 'saved: ' + JSON.stringify(w));
    ok(w.length && JSON.stringify(w[0].body.shares) === JSON.stringify(ex.shares) && JSON.stringify(w[0].body.payers) === JSON.stringify(ex.payers), 'the split changed: ' + JSON.stringify(w[0] && w[0].body.shares));
  });
  // 2) an even split whose amount changes: the split is worked out again and adds up to the new amount
  //    (an uneven split that was typed in by hand asks for the new amounts instead)
  await run(true, async (p, writes) => {
    await openExpense(p, 'x2');
    await p.fill('.af-amt-in', '1200'); await p.click('.af-go');
    await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    const w = writes.filter((x) => x.t === 'expenses'), b = w[0] && w[0].body;
    ok(b && /id=eq\.x2/.test(w[0].q) && b.amount === 1200 && b.shares.length === 3 && b.shares.every((x) => x.amount === 400) && b.payers[0].amount === 1200, 'saved: ' + JSON.stringify(b));
  });
  // 3) a repayment, on a computer: from, to and amount come back; saving updates that row
  await run(false, async (p, writes) => {
    await p.click('.hist-kind-btn[data-kind="repay"]');
    await p.click('#expenseHistory .exp-item[data-rid]');
    await p.waitForSelector('#repayDetailModal .rd-acts button');
    const btns = await p.$$('#repayDetailModal .rd-acts button');
    for (const b of btns) if ((await b.textContent()).includes('編輯')) { await b.click(); break; }
    await p.waitForSelector('.af-backdrop.open [data-k="rAmt"]', { timeout: 8000 }); await p.waitForTimeout(300);
    const f = await form(p);
    ok(f && f.title === '編輯還款' && !f.tabs && f.from === 'm2' && f.to === 'm1' && f.rAmt === '500', 'the form: ' + JSON.stringify(f));
    await p.fill('[data-k="rAmt"]', '650'); await p.click('.af-go');
    await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    const w = writes.filter((x) => x.t === 'repayments');
    ok(w.length === 1 && /id=eq\.r1/.test(w[0].q) && w[0].body.amount === 650 && w[0].body.from_member === 'm2' && w[0].body.to_member === 'm1', 'saved: ' + JSON.stringify(w));
  });
  // nothing changed: a tap on the dark area closes it straight away, without a page error (v1052 threw here on phones)
  await run(true, async (p, writes) => {
    await openExpense(p, 'x2');
    await p.mouse.click(180, 20);
    await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    ok(!writes.length, 'nothing saved: ' + JSON.stringify(writes));
  });
});

await test('Splitbill: edits and deletions are listed with before and after, and a deleted item is put back by the database', async () => {
  const D = dayAhead(-1), eq = (ids, n) => ids.map((m) => ({ member_id: m, amount: n })), at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const ex = { id: 'x1', group_id: 'g1', amount: 900, description: '燒肉', note: null, expense_date: D, created_at: D + 'T12:00:00Z', created_by: 'm1', currency: 'TWD', category: 'food', payers: eq(['m1'], 900), shares: eq(['m1', 'm2', 'm3'], 300), edited_at: at(1) };
  const old = { ...ex, description: '晚餐', amount: 600, payers: eq(['m2'], 600), shares: eq(['m1', 'm2'], 300), edited_at: null };
  const plain = { ...ex, id: 'x2', description: '計程車', edited_at: null }, gone = { ...ex, id: 'gone', description: '飲料', created_by: 'm2' };
  const other = { ...gone, id: 'theirs', description: '別人的', payers: eq(['m2'], 90), shares: eq(['m2', 'm3'], 45) }, xc = { ...gone, id: 'xc', description: '轉入 [xcur:11111111-1111-4111-8111-111111111111]' };
  const off = (id, f, t) => ({ id, group_id: 'g1', from_member: f, to_member: t, amount: 200, note: null, payment_date: D, created_by: 'm2', currency: 'TWD', offset_group: 'og' });
  const rp = { id: 'r1', group_id: 'g1', from_member: 'm2', to_member: 'm1', amount: 500, note: null, payment_date: D, created_at: D + 'T13:00:00Z', created_by: 'm1', currency: 'TWD', confirm_status: 'confirmed' };
  for (const mobile of [true, false]) {
    const server = pollServer(), rows = [ex, plain], calls = [], T = at(30), H = (id, kind, row_id, op, actor, before, after, when) => ({ id, kind, row_id, op, actor, before, after, at: when });
    let broken = false;
    const hist = [H(9, 'expense', 'x1', 'edit', 'm2', old, ex, at(1)), H(8, 'expense', 'gone', 'delete', 'm3', gone, null, at(2)), H(7, 'expense', 'theirs', 'delete', 'm3', other, null, at(3)), H(6, 'expense', 'xc', 'delete', 'm1', xc, null, at(4)),
      H(5, 'repayment', 'o2', 'delete', 'm2', off('o2', 'm1', 'm2'), null, T), H(4, 'repayment', 'o1', 'delete', 'm2', off('o1', 'm2', 'm1'), null, T)];
    const table = (list) => (u) => { const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : list; };
    server.rest = { expenses: table(rows), repayments: table([rp]), notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [],
      ledger_history: (u) => { if (broken) return null; const q = u.searchParams, ids = (q.get('row_id') || '').replace(/^in\.\(|\)$/g, ''), op = q.get('op'); calls.push(u.search); return hist.filter((h) => (!ids || ids.split(',').includes(h.row_id)) && (!op || (op === 'eq.edit') === (h.op === 'edit'))); } };
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, server, { signedIn: true }), back = [];
    await p.route(/\/rpc\/restore_ledger_rows/, (r) => { if (r.request().method() === 'OPTIONS') return r.fallback(); const b = r.request().postDataJSON(); back.push(b); const h = hist.find((x) => x.row_id === b.p_ids[0]); if (h) { rows.push(h.before); hist.unshift(H(20 + back.length, h.kind, h.row_id, 'restore', 'm1', null, h.before, at(0))); } return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '1' }); });
    const text = (q) => p.$eval(q, (e) => e.innerText.replace(/\s+/g, ' ').trim());
    try {
      await p.waitForFunction(() => { const t = document.querySelector('.app-tab[data-tab="history"]'); if (window.memberRows) t.click(); return t.classList.contains('active'); }, null, { timeout: 15000, polling: 300 });
      await p.waitForSelector('#expenseHistory .exp-item[data-id="x1"]', { timeout: 15000 });
      ok(await p.$$eval('.exp-edited', (l) => l.map((e) => e.closest('.exp-item').dataset.id + e.textContent).join()) === 'x1改過', 'only the edited item says so');
      // the detail: one line that opens to what changed, ending with who added it
      await p.click('#expenseHistory .exp-item[data-id="x1"]', { position: { x: 8, y: 8 } }); await p.waitForSelector('#xdHistory .lh-car', { timeout: 8000 });
      ok(/^修改紀錄 改過 1 次，最後是/.test(await text('#xdHistory .lh-sum')) && await p.$eval('#xdHistory .lh-list', (e) => e.hidden), 'the line: ' + await text('#xdHistory .lh-sum'));
      await p.click('#xdHistory .lh-sum');
      const d = await text('#xdHistory .lh-list'), names = await p.evaluate(() => ['m1', 'm2', 'm3'].map((i) => window.memberRows.find((m) => m.id === i)).map((m) => m.nickname || m.name));
      ok(d.includes('項目 晚餐→燒肉') && d.includes('金額 NT$600→NT$900') && d.includes('付款人 ' + names[1] + '→' + names[0]) && d.includes('分攤 ' + names[2] + ' 加入，NT$300') && d.includes(names[0] + ' 新增'), 'what changed: ' + d);
      await p.click('#expDebtModalCloseBtn'); await p.waitForTimeout(300);
      // an item nobody touched, and a repayment
      await p.click('#expenseHistory .exp-item[data-id="x2"]', { position: { x: 8, y: 8 } }); await p.waitForFunction(() => /沒有紀錄/.test(document.querySelector('#xdHistory')?.innerText || ''), null, { timeout: 8000 });
      await p.click('#expDebtModalCloseBtn'); await p.waitForTimeout(300);
      // the list: an offset pair is one entry; only what I had a part in, and no currency move, can be put back
      await p.click('#histLogBtn'); await p.waitForSelector('#ledgerHistoryModal .lh-i', { timeout: 8000 });
      const list = await p.$$eval('#ledgerHistoryModal .lh-i', (l) => l.map((e) => e.dataset.h + (e.querySelector('.lh-back') ? '+' : '') + (e.querySelector('.lh-open') ? 'o' : '')).join());
      ok(list === '9o,8+,7,6,5+', 'the list: ' + list);
      ok(calls.some((q) => /currencies=cs\./.test(decodeURIComponent(q)) && /group_id=eq\.g1/.test(q)), 'asked for this currency only: ' + calls.at(-1));
      const fit = await p.evaluate(() => { const c = document.querySelector('.lh-card').getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth; }); ok(fit, 'the window fits the screen');
      await p.click('#ledgerHistoryModal [data-h="8"] .lh-back'); await p.waitForFunction(() => document.querySelector('#ledgerHistoryModal .lh-i.is-restore'), null, { timeout: 8000 });
      ok(back.length === 1 && back[0].p_kind === 'expense' && back[0].p_ids.join() === 'gone' && !await p.$('#ledgerHistoryModal [data-h="8"] .lh-back'), 'put back once: ' + JSON.stringify(back));
      await p.click('#ledgerHistoryModal [data-lh="edit"]'); await p.waitForFunction(() => document.querySelectorAll('#ledgerHistoryModal .lh-i').length === 1, null, { timeout: 8000 });
      await p.click('#ledgerHistoryModal .lh-open'); await p.waitForSelector('#expenseDebtModal.show', { timeout: 8000 }); ok(!await p.$('#ledgerHistoryModal.show'), 'one window at a time');
      // deleting and then 復原 on the message: asks the database, does not add a new row
      await p.click('#expDebtModalDeleteBtn'); await p.waitForFunction(() => [...document.querySelectorAll('button')].some((b) => /^復原( \(|$)/.test(b.textContent.trim()) && b.checkVisibility()), null, { timeout: 8000 });
      await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^復原( \(|$)/.test(b.textContent.trim()) && b.checkVisibility()).click()); await p.waitForTimeout(400);
      ok(back.length === 2 && back[1].p_ids.join() === 'x1', 'undo: ' + JSON.stringify(back));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('the category is picked from what the group recorded before: adding, copying, fixed costs and receipts', async () => {
  const posts = [], taughtPosts = [], row = (id, description, category) => ({ id, group_id: 'g1', description, category, amount: 100, currency: 'TWD', note: null, expense_date: '2026-12-01', created_at: '2026-12-01T04:00:00Z', created_by: 'm1', payers: [{ member_id: 'm1', amount: 100 }], shares: [{ member_id: 'm1', amount: 50 }, { member_id: 'm2', amount: 50 }] });
  const make = () => { const server = pollServer(), old = [row('o1', '藍鯨七號', 'food'), row('o2', '極光屋頂', 'ticket')];
    server.rest = { expenses: (u, body) => { if (body) { const b = Array.isArray(body) ? body[0] : body; posts.push(b); return { id: 'new', ...b }; } return old; }, category_learning: (u, body) => { if (body) { taughtPosts.push(Array.isArray(body) ? body[0] : body); return []; } return [{ keyword: '北極星', category: 'drink' }]; },
      repayments: () => [], notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], receipts: () => [] };
    return server; };
  const cat = (p) => p.evaluate(() => document.querySelector('.af-cat-ico + span').textContent);
  const form = async () => {
    const p = await openStubbed('/splitbill/currency.html?c=TWD', true, make(), { signedIn: true });
    try {
      await p.waitForFunction(() => window.memberRows && window.sbAddForm, null, { timeout: 15000 });
      await p.evaluate(() => window.sbAddForm.open({ currency: 'TWD' })); await p.waitForSelector('.af-backdrop.open .af-desc'); await p.evaluate(() => window.sbCategory.ready());
      const seen = []; for (const n of ['藍鯨七號信義店', '北極星 第二杯', '北極星 停車費', '呼嚕呼嚕', '薯條']) { await p.fill('.af-desc', n); if (n === '呼嚕呼嚕') await p.waitForTimeout(750); seen.push(await cat(p)); }
      ok(seen.join() === '美食餐飲,飲料甜點,租車用油,一般支出,美食餐飲', 'typing a name: ' + seen);
      // the second word list is there; a name that says nothing takes its clue from the note
      ok(await p.evaluate(() => !!window.SB_CATEGORY_MORE), 'category-more.js is not loaded'); await p.fill('.af-desc', '串カツ田中'); ok(await cat(p) === '美食餐飲', 'a chain: ' + await cat(p));
      await p.fill('.af-desc', '呼嚕呼嚕'); await p.waitForTimeout(750); if (!await p.$('[data-k="note"]')) await p.evaluate(() => [...document.querySelectorAll('.af-backdrop button')].find((b) => /備註/.test(b.textContent))?.click());
      await p.fill('[data-k="note"]', '停車費 三小時'); await p.waitForTimeout(750); ok(await cat(p) === '租車用油', 'from the note: ' + await cat(p)); await p.fill('[data-k="note"]', '');
      // nothing was chosen by hand: the record keeps its category, and nothing is written down as taught
      await p.fill('.af-desc', '藍鯨七號'); await p.fill('.af-amt-in', '90'); await p.click('.af-go'); await p.waitForFunction(() => !document.querySelector('.af-backdrop'));
      ok(posts[0].category === 'food' && !taughtPosts.length, 'saved: ' + JSON.stringify([posts[0], taughtPosts]));
      // a copy of a record that was "general" is picked again; one chosen by hand is remembered at once
      await p.evaluate(() => { document.querySelector('.sb-record-overlay')?.remove(); return window.sbAddForm.open({ currency: 'TWD', copy: { desc: '薯條', amount: 80, cat: 'general' } }); }); await p.waitForSelector('.af-backdrop.open .af-desc'); await p.waitForTimeout(300);
      ok(await cat(p) === '美食餐飲', 'a copy: ' + await cat(p));
      await p.fill('.af-desc', '呼嚕呼嚕'); await p.click('.af-cat'); await p.locator('.af-pop button, .af-pop [role=option]', { hasText: '門票' }).first().click(); await p.click('.af-go'); await p.waitForFunction(() => !document.querySelector('.af-backdrop'));
      ok(taughtPosts.length === 1 && taughtPosts[0].keyword === '呼嚕呼嚕' && taughtPosts[0].category === 'ticket', 'taught: ' + JSON.stringify(taughtPosts));
      await p.evaluate(() => { document.querySelector('.sb-record-overlay')?.remove(); return window.sbAddForm.open({ currency: 'TWD' }); }); await p.waitForSelector('.af-backdrop.open .af-desc'); await p.fill('.af-desc', '呼嚕呼嚕'); ok(await cat(p) === '門票娛樂', 'next time: ' + await cat(p));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  };
  const fixed = async () => {
    const p = await openStubbed('/splitbill/recurring.html', true, make(), { signedIn: true });
    try {
      await p.waitForFunction(() => window.myMember && window.sbCategory, null, { timeout: 15000 }); await p.click('#recurringTemplateAddBtn'); await p.waitForSelector('#recurTmplDesc', { state: 'visible' });
      for (const [n, want] of [['電費', 'bills'], ['極光屋頂', 'ticket']]) { await p.fill('#recurTmplDesc', n); await p.waitForFunction((w) => document.getElementById('recurTmplCategory').value === w, want, { timeout: 5000 }); }
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  };
  const receipt = async () => {
    const p = await openStubbed('/splitbill/currency.html?c=TWD', true, make(), { signedIn: true });
    try {
      await p.route(/functions\/v1\/gemini-receipt-proxy/, (r) => r.request().method() === 'OPTIONS' ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
        : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ data: { docType: 'receipt', storeName: '銀河九號', currencyCode: 'TWD', date: '2026-12-01', totalAmount: 480, items: [{ name: '拿鐵', price: 120, qty: 1 }, { name: '牛肉麵', price: 180, qty: 2 }] } }) }));
      await p.waitForFunction(() => window.memberRows && window.sbCategory && window.sbLoadAiReceipt, null, { timeout: 15000 }); await p.evaluate(() => window.sbLoadAiReceipt());
      const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 500; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 300, 500); x.fillStyle = '#000'; x.fillText('receipt', 50, 80); return c.toDataURL('image/png').split(',')[1]; });
      await p.setInputFiles('#aiReceiptFileInput', { name: 'r.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
      await p.waitForFunction(() => { const b = document.getElementById('aiCropConfirmBtn'); return b && b.checkVisibility(); }, null, { timeout: 8000 }); await p.evaluate(() => document.getElementById('aiCropConfirmBtn').click());
      await p.waitForFunction(() => document.getElementById('aiCategorySelect').checkVisibility() || document.getElementById('aiCategorySelect').closest('.select-wrap,.ai-tax-row,div')?.checkVisibility(), null, { timeout: 15000 }); await p.waitForTimeout(500);
      ok(await p.evaluate(() => document.getElementById('aiCategorySelect').value) === 'food', 'an unknown shop with noodles: ' + await p.evaluate(() => document.getElementById('aiCategorySelect').value));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  };
  await Promise.all([form(), fixed(), receipt()]);
});

await test('Splitbill: the item name is the first field of the Add form and has to be filled in', async () => {
  for (const mobile of [true, false]) {
    const server = pollServer(), posts = [];
    server.rest = { expenses: (u, body) => { if (body) { const b = Array.isArray(body) ? body[0] : body; posts.push(b); return { id: 'new', ...b }; } return []; }, repayments: () => [], notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [] };
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, server, { signedIn: true });
    const focused = () => p.evaluate(() => document.activeElement.className.split(' ')[0]);
    const message = () => p.evaluate(() => document.querySelector('.af-msg.err')?.textContent || '');
    try {
      await p.waitForFunction(() => window.memberRows && window.sbAddForm, null, { timeout: 15000 });
      await p.evaluate(() => window.sbAddForm.open({ currency: 'TWD' }));
      await p.waitForSelector('.af-backdrop.open .af-desc', { timeout: 8000 }); await p.waitForTimeout(300);
      ok(await p.evaluate(() => document.querySelector('.af-body input').matches('.af-desc')) && await focused() === 'af-desc', 'the name is not first: ' + await focused());
      // an amount alone is not enough; blanks do not count as a name
      await p.fill('.af-amt-in', '300'); await p.fill('.af-desc', '  '); await p.focus('.af-amt-in'); await p.click('.af-go'); await p.waitForTimeout(300);
      ok(await message() === '先填項目或店名' && await focused() === 'af-desc' && !posts.length, 'no name: ' + [await message(), await focused(), posts.length]);
      // the Enter that picks a word while typing Chinese stays in the field; the next one goes on to the amount
      await p.type('.af-desc', '晚餐');
      ok(await message() === '', 'the message stays after typing');
      await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true })));
      ok(await focused() === 'af-desc', 'picking a word left the field');
      await p.keyboard.press('Enter');
      ok(await focused() === 'af-amt-in', 'Enter goes to ' + await focused());
      // a name alone is not enough either
      await p.fill('.af-amt-in', ''); await p.click('.af-go'); await p.waitForTimeout(300);
      ok(await message() === '先填金額' && await focused() === 'af-amt-in' && !posts.length, 'no amount: ' + [await message(), await focused(), posts.length]);
      await p.fill('.af-amt-in', '300'); await p.click('.af-go');
      await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
      ok(posts.length === 1 && posts[0].description === '晚餐' && posts[0].amount === 300, 'saved: ' + JSON.stringify(posts));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('Splitbill: tap the faces to choose who shares, one tap for people who often share; own items keep their names; an odd date is asked about once', async () => {
  const D = dayAhead(-3), row = (id, ids) => ({ id, group_id: 'g1', amount: 600, description: '午餐', note: null, expense_date: D, created_at: D + 'T12:00:00Z', created_by: 'm1', currency: 'TWD', category: 'food', payers: [{ member_id: 'm1', amount: 600 }], shares: ids.map((m) => ({ member_id: m, amount: 600 / ids.length })) });
  const rows = [row('a', ['m1', 'm2']), row('b', ['m2', 'm1']), row('c', ['m1', 'm2', 'm3']), row('d', ['m1', 'm3'])];
  for (const mobile of [true, false]) {
    const server = pollServer(), posts = [];
    server.rest = { expenses: (u, body) => { if (body) { const b = Array.isArray(body) ? body[0] : body; posts.push(b); return { id: 'new', ...b }; } const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : rows; }, repayments: () => [], notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [] };
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, server, { signedIn: true });
    const open = async () => { await p.evaluate(() => window.sbAddForm.open({ currency: 'TWD' })); await p.waitForSelector('.af-backdrop.open .af-whos', { timeout: 8000 }); await p.waitForTimeout(300); };
    const on = () => p.$$eval('.af-whos .af-pills .af-pill', (l) => l.map((e) => +e.classList.contains('on')).join(''));
    const closed = () => p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    try {
      await p.waitForFunction(() => window.memberRows && window.sbAddForm, null, { timeout: 15000 });
      await open();
      await p.fill('.af-desc', '居酒屋'); await p.fill('.af-amt-in', '900');
      ok(await on() === '111', 'everyone to begin with: ' + await on());
      // only the pair that shared twice is offered; "everyone" has its own button
      await p.waitForSelector('.af-combo', { timeout: 8000 });
      ok(await p.$$eval('.af-combo', (l) => l.map((e) => e.dataset.combo).join('|')) === 'm1,m2', 'the group on offer: ' + await p.$$eval('.af-combo', (l) => l.map((e) => e.dataset.combo).join('|')));
      await p.click('.af-combo'); ok(await on() === '110' && /450/.test(await p.textContent('.af-whos-h')), 'one tap: ' + await on() + await p.textContent('.af-whos-h'));
      await p.click('.af-whos .af-pill >> nth=2'); ok(await on() === '111' && await p.$('.af-combo:not(.on)'), 'a face adds the person: ' + await on());
      // an item only one person had, by name
      await p.click('.af-body .af-more'); await p.click('[data-act="own-add"]');
      await p.fill('[data-own="0"] .af-it-name', '生啤酒'); await p.fill('[data-own="0"] .af-it-amt', '150'); await p.click('[data-own="0"] [data-who="m2"]'); await p.waitForTimeout(200);
      // a date eight years back: said under the field, and the first press asks instead of saving
      await p.click('.af-chip[data-panel="date"]');
      await p.evaluate(() => { const d = document.querySelector('.af-date'); d.value = '2018-08-10'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
      ok(/2018/.test(await p.textContent('.af-body .af-odd')) && /2018/.test(await p.textContent('.af-chip[data-panel="date"]')), 'the date is not remarked on');
      await p.click('.af-go'); await p.waitForTimeout(400); ok(!posts.length && await p.textContent('.af-go') === '日期沒錯，記這天', 'saved without asking: ' + await p.textContent('.af-go'));
      await p.click('.af-go'); await closed();
      const s = posts[0], me = (m) => s.shares.find((x) => x.member_id === m);
      ok(posts.length === 1 && s.expense_date === '2018-08-10' && s.amount === 900 && me('m1').amount === 250 && me('m2').amount === 400 && me('m3').amount === 250, 'saved: ' + JSON.stringify(posts));
      ok(me('m2').own && me('m2').own[0].name === '生啤酒' && me('m2').own[0].amount === 150 && !me('m1').own, 'the name is lost: ' + JSON.stringify(s.shares));
      // yesterday is not odd
      await p.evaluate(() => document.querySelector('.sb-record-overlay')?.remove()); await open(); await p.fill('.af-desc', '早餐'); await p.fill('.af-amt-in', '90');
      await p.click('.af-chip[data-panel="date"]'); await p.evaluate((d) => { const e = document.querySelector('.af-date'); e.value = d; e.dispatchEvent(new Event('change', { bubbles: true })); }, dayAhead(-1)); await p.click('.af-go'); await closed();
      ok(posts.length === 2, 'yesterday was asked about');
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('Splitbill receipts: a date read from a receipt that is years off is said under the field and asked about before saving', async () => {
  const D = dayAhead(-1), eq = (ids, n) => ids.map((m) => ({ member_id: m, amount: n })), meta = { storeName: '麵店', currencyCode: 'TWD', subtotal: 300, date: D, payerMode: 'single', payers: eq(['m1'], 300), items: [{ id: 'i1', name: '拉麵', price: 300, qty: 1, claimedMemberIds: ['m1', 'm2'], memberQty: {}, qtyMode: false }] };
  const ex = { id: 'x1', group_id: 'g1', amount: 300, description: '麵店', note: '明細\n<!--AI_RECEIPT_DATA:' + encodeURIComponent(JSON.stringify(meta)) + '-->', expense_date: D, created_at: D + 'T12:00:00Z', created_by: 'm1', currency: 'TWD', category: 'food', payers: eq(['m1'], 300), shares: eq(['m1', 'm2'], 150) };
  const server = pollServer(), writes = [];
  server.rest = { expenses: (u, body) => { if (body) { writes.push(body); return []; } const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : [ex]; }, repayments: () => [], notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [], ledger_history: () => [] };
  const p = await openStubbed('/splitbill/currency.html?c=TWD', true, server, { signedIn: true });
  const setDate = (d) => p.evaluate((v) => { const e = document.getElementById('aiExpenseDate'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); return document.getElementById('aiDateOdd').hidden ? '' : document.getElementById('aiDateOdd').textContent; }, d);
  const dialog = () => p.evaluate(() => { const d = [...document.querySelectorAll('.sb-dialog-modal')].find((e) => e.checkVisibility()); return d ? d.innerText : ''; });
  try {
    await p.waitForFunction(() => { const t = document.querySelector('.app-tab[data-tab="history"]'); if (window.memberRows) t.click(); return t.classList.contains('active'); }, null, { timeout: 15000, polling: 300 });
    await p.click('#expenseHistory .exp-item[data-id="x1"]', { position: { x: 8, y: 8 } }); await p.click('#expDebtModalEditBtn');
    await p.waitForFunction((d) => document.getElementById('aiExpenseDate')?.value === d, D, { timeout: 10000 });
    ok(await setDate(D) === '' && /2018/.test(await setDate('2018-08-10')), 'the line under the date');
    await p.evaluate(() => document.getElementById('aiReceiptDirectSaveBtn').click()); await p.waitForFunction(() => [...document.querySelectorAll('.sb-dialog-modal')].some((e) => e.checkVisibility()), null, { timeout: 8000 });
    ok(/2018\/8\/10/.test(await dialog()) && !writes.length, 'asked before saving: ' + await dialog());
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('Splitbill records: own items by name in the detail, one filter for who, the year on old dates, short repayment rows', async () => {
  const D = dayAhead(-1), Y = (new Date().getFullYear() - 2) + '-01-08', eq = (ids, n) => ids.map((m) => ({ member_id: m, amount: n }));
  const E = (id, o) => ({ id, group_id: 'g1', amount: 900, description: id, note: null, expense_date: D, created_at: D + 'T12:00:00Z', created_by: 'm1', currency: 'TWD', category: 'food', payers: eq(['m1'], 900), shares: eq(['m1', 'm2', 'm3'], 300), ...o });
  const rows = [E('izakaya', { shares: [{ member_id: 'm1', amount: 250, calc: '平分250' }, { member_id: 'm2', amount: 400, calc: '平分250+自付150', own: [{ i: 0, name: '生啤酒', amount: 150 }] }, { member_id: 'm3', amount: 250, calc: '平分250' }] }),
    E('taxi', { payers: eq(['m2'], 900), shares: eq(['m1', 'm3'], 450) }), E('old', { expense_date: Y, created_at: Y + 'T12:00:00Z', payers: eq(['m3'], 900), shares: eq(['m1', 'm3'], 450) })];
  const R = (id, o) => ({ id, group_id: 'g1', from_member: 'm2', to_member: 'm1', amount: 500, note: null, payment_date: D, created_at: D + 'T13:00:00Z', created_by: 'm2', currency: 'TWD', confirm_status: 'pending', ...o });
  const reps = [R('r1'), R('r2', { from_member: 'm3', note: '匯到台新', confirm_status: 'confirmed', confirmed_at: D + 'T14:00:00Z' })];
  for (const mobile of [true, false]) {
    const server = pollServer(), table = (l) => (u) => { const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : l; };
    server.rest = { expenses: table(rows), repayments: table(reps), notifications: () => [], expense_comments: () => [], recurring_expenses: () => [], feedback: () => [], category_learning: () => [], receipts: () => [], ledger_history: () => [] };
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, server, { signedIn: true });
    const shown = () => p.$$eval('#expenseHistory .exp-item', (l) => l.map((e) => e.dataset.id || e.dataset.rid.trim()).sort().join());
    try {
      await p.waitForFunction(() => { const t = document.querySelector('.app-tab[data-tab="history"]'); if (window.memberRows) t.click(); return t.classList.contains('active'); }, null, { timeout: 15000, polling: 300 });
      await p.waitForSelector('#expenseHistory .exp-item[data-id="izakaya"]', { timeout: 15000 });
      // the year is written once, above the first day of that year; the days themselves stay on one line
      const heads = await p.$$eval('#expenseHistory .exp-year, #expenseHistory .exp-date-group-title', (l) => l.map((e) => (e.className === 'exp-year' ? 'Y:' : '') + e.innerText.trim()));
      const wantY = D.slice(0, 4) === String(new Date().getFullYear()) ? 1 : 2;
      ok(heads.at(-2) === 'Y:' + Y.slice(0, 4) + '年' && heads.at(-1).startsWith('1/8（') && heads.filter((x) => x.startsWith('Y:')).length === wantY, 'the year: ' + heads.join(' | '));
      // repayments: no date again, no made-up title for a missing note; waiting ones say so, confirmed ones have a tick
      const rep = await p.evaluate(() => ['r1', 'r2'].map((i) => { const e = document.querySelector('.exp-item[data-rid="' + i + '"]'); return e.innerText.replace(/\s+/g, ' ') + (e.querySelector('.rc-ok') ? '✓' : '') + ' ' + [...e.querySelectorAll('.exp-meta > *')].length; }));
      ok(!/支出項目|\d-\d\d/.test(rep.join()) && /等你確認/.test(rep[0]) && / 1$/.test(rep[0]) && /匯到台新/.test(rep[1]) && /✓ 2$/.test(rep[1]), 'the rows: ' + JSON.stringify(rep));
      // the detail names what somebody had alone, and nothing shows below its buttons
      await p.click('#expenseHistory .exp-item[data-id="izakaya"]', { position: { x: 8, y: 8 } }); await p.waitForSelector('#expenseDebtModal.show .ed-acts', { timeout: 8000 }); await p.waitForTimeout(500);
      const det = await p.evaluate(() => { const c = document.querySelector('#expenseDebtModal .calc-card'), a = c.querySelector('.ed-acts'), B = (e) => e.getBoundingClientRect(); c.scrollTop = 40; const mid = (b) => { const r = document.createRange(); r.selectNodeContents(b); const t = B(r), q = B(b); return Math.abs((t.top + t.bottom) - (q.top + q.bottom)); }; return { txt: c.innerText, gap: B(c).bottom - B(a).bottom, off: Math.max(...[...a.querySelectorAll('button')].filter((b) => b.offsetWidth).map(mid)) }; });
      ok(/生啤酒 150/.test(det.txt) && !/個人項目 150/.test(det.txt), 'the item name: ' + det.txt.replace(/\s+/g, ' ').slice(0, 300));
      ok(det.gap < 1.6 && det.off <= 2, 'the buttons: ' + det.gap + ' ' + det.off);
      await p.click('#expDebtModalCloseBtn'); await p.waitForTimeout(300);
      // one "who" filter: anyone with a part, only who paid, only who owes
      await p.click('#historyFilterOpenBtn'); await p.waitForSelector('#filterWho [data-who="m2"]', { timeout: 8000 }); ok(await p.$$eval('#filterWho [data-who]', (l) => l.length) === 3, 'three people to choose');
      await p.click('#filterWho [data-who="m2"]'); await p.waitForTimeout(400); const any = await shown();
      await p.click('#filterWho [data-role="paid"]'); await p.waitForTimeout(400); const paid = await shown();
      await p.click('#filterWho [data-role="owes"]'); await p.waitForTimeout(400); const owes = await shown();
      ok(any === 'izakaya,r1,taxi' && paid === 'r1,taxi' && owes === 'izakaya', 'who: ' + [any, paid, owes].join(' / '));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('Splitbill fixed costs: the database records them, the app only asks; the home card shows my share, and messages come before the long month card on a computer', async () => {
  const T = dayAhead(0), F = (id, o) => ({ id, group_id: 'g1', description: id, category: 'general', amount: 9000, currency: 'TWD', payers: [{ member_id: 'm1', amount: 9000 }], shares: ['m1', 'm2', 'm3'].map((m) => ({ member_id: m, amount: 3000 })), interval_unit: 'monthly', interval_day: 1, next_due_date: dayAhead(3), active: true, created_by: 'm1', schedule_rev: 1, generated_count: 0, ...o });
  const rec = [F('房租'), F('打掃', { amount: 1200, interval_unit: 'weekly', shares: [{ member_id: 'm1', amount: 300 }, { member_id: 'm2', amount: 900 }] }), F('網路費', { amount: 900, shares: [{ member_id: 'm2', amount: 900 }], payers: [{ member_id: 'm1', amount: 900 }], last_generated_date: T, next_due_date: dayAhead(20) })];
  const made = { id: 'auto1', group_id: 'g1', amount: 900, description: '網路費', note: '[recurring:網路費]', expense_date: T, created_at: new Date().toISOString(), created_by: 'm1', currency: 'TWD', category: 'general', payers: [{ member_id: 'm1', amount: 900 }], shares: [{ member_id: 'm2', amount: 900 }] };
  for (const mobile of [true, false]) {
    const server = pollServer(), posts = []; let asked = 0;
    server.rpc = { ...server.rpc, record_due_recurring: () => { asked++; return []; } };
    server.rest = { expenses: (u, body) => { if (body) { posts.push(body); return []; } const c = u.searchParams.get('currency'); return c && c !== 'eq.TWD' ? [] : [made]; }, repayments: () => [], notifications: () => [], expense_comments: () => [], recurring_expenses: (u, body) => { if (body) posts.push(body); return rec; }, feedback: () => [], category_learning: () => [], receipts: () => [] };
    const p = await openStubbed('/splitbill/summary.html', mobile, server, { signedIn: true });
    try {
      await p.waitForFunction(() => document.querySelector('#recurringOverviewCard')?.checkVisibility() && /房租/.test(document.querySelector('#recurringOverviewCard').innerText), null, { timeout: 15000 });
      const card = (await p.textContent('#recurringOverviewCard')).replace(/\s+/g, ' ');
      // 3,000 a month and 300 a week (52 weeks / 12): 4,300 of mine, not the 14,200 the group pays
      ok(/我的固定支出/.test(card) && /4,300/.test(card) && /你 NT\$3,000/.test(card) && !/9,000/.test(card), 'the card: ' + card);
      ok(/網路費/.test(await p.textContent('#todayCard')) && /今天已自動記錄/.test(await p.textContent('#todayCard')), 'today: ' + await p.textContent('#todayCard'));
      const at = await p.evaluate(() => Object.fromEntries([['bal', '#balanceCard'], ['month', '#hdMonthCard'], ['fix', '#recurringOverviewCard'], ['msg', '#feedbackCard']].map(([k, q]) => { const r = document.querySelector(q).getBoundingClientRect(); return [k, [Math.round(r.left), Math.round(r.top + scrollY)]]; })));
      ok(mobile ? at.bal[1] < at.month[1] && at.month[1] < at.fix[1] && at.fix[1] < at.msg[1] : at.fix[0] === at.bal[0] && at.msg[0] === at.bal[0] && at.month[0] > at.bal[0] && at.fix[1] < at.msg[1], 'the order: ' + JSON.stringify(at));
      await p.goto(BASE + '/splitbill/currency.html?c=TWD', { waitUntil: 'load' });
      await p.waitForFunction(() => /網路費/.test(document.querySelector('#recurringAutoBanner')?.innerText || ''), null, { timeout: 15000 });
      ok(asked >= 1 && !posts.length, 'the app wrote it itself: ' + asked + JSON.stringify(posts));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('settings: with 派派 reminders off, the collection, wardrobe and my photos still show; turning them back on brings 派派 back without a reload', async () => {
  const server = fresh();
  server.groups = [{ id: 'm1', group_id: 'g1', groups: { name: '美食殿堂' } }];
  server.active = 'g1';
  server.people = { g1: [{ id: 'm1', group_id: 'g1', name: '甲', user_id: 'u1' }] };
  const p = await openStubbed('/group/settings.html?tab=general', true, server, { signedIn: true });
  try {
    await p.evaluate(() => localStorage.setItem('sb-nag-mode', 'off'));
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('#settingsTabGeneral:not(.hidden) #nagModeSeg', { timeout: 15000 });
    // v1053 drew nothing below the reminder row when it was off, so people thought their photos were gone
    await p.waitForSelector('#paiDex', { state: 'visible', timeout: 8000 });
    await p.waitForSelector('#paiPhotos [data-look="photo"]', { state: 'visible', timeout: 8000 });
    const off = await p.evaluate(() => ({ on: (document.querySelector('#nagModeSeg .is-on') || {}).dataset.mode, pie: !!document.querySelector('.sb-title-pie') }));
    ok(off.on === 'off' && !off.pie, 'off: ' + JSON.stringify(off));
    await p.click('#nagModeSeg [data-mode="gentle"]');
    await p.waitForSelector('.sb-title-pie', { timeout: 5000 });
    ok(await p.evaluate(() => document.querySelectorAll('#paiDex').length === 1 && document.querySelectorAll('#paiPhotos').length === 1), 'the rows are not drawn twice');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

// v1060: one server for the no-network tests; down() cuts the line, up() gives it back
const netServer = () => {
  const server = twoGroups(); server.half = 450; const ids = ['m1', 'm2', 'm3'].map((id) => server.people.g1.find((m) => m.id === id) || server.people.g1[0]);
  server.bal = [{ member_id: 'm1', currency: 'TWD', balance: 450 }, { member_id: ids[1].id, currency: 'TWD', balance: -450 }];
  Object.assign(server.rest, { groups: () => ({ id: 'g1', name: 'Alpha', invite_code: 'abcd1234', created_by: 'u1' }), group_admins: () => [], member_claims: () => [], feedback: () => [], expense_comments: () => [], category_learning: () => [], recurring_expenses: () => [], payment_accounts: () => [],
    members: () => server.people.g1.map((m) => ({ left_at: null, merged_into: null, shown_currencies: ['TWD'], groups: { name: 'Alpha' }, ...m })),
    repayments: () => [], expenses: () => [{ id: 'e1', group_id: 'g1', amount: server.half * 2, currency: 'TWD', description: '燒肉', note: null, category: 'food', expense_date: '2026-12-10', created_at: '2026-12-10T10:00:00Z', created_by: 'm1', payers: [{ member_id: 'm1', amount: server.half * 2 }], shares: [{ member_id: 'm1', amount: server.half }, { member_id: ids[1].id, amount: server.half }] }] });
  return server;
};
const net = async (p) => { let cut = false; await p.context().route(SB, (r) => cut ? r.abort('internetdisconnected') : r.fallback()); return { down: () => { cut = true; }, up: async () => { cut = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); } }; };
const seen = (p) => p.evaluate(() => ({ path: location.pathname, bar: document.querySelector('.sb-netbar-t')?.textContent || '', blank: !!document.querySelector('.sb-netpage'), login: !!document.getElementById('loginScreen')?.checkVisibility(), pick: !!document.getElementById('groupChoiceScreen')?.checkVisibility(), text: document.body.innerText }));

await test('no network: pages show what was there last time and from when, and update when it is back', async () => {
  for (const [path, want] of [['/splitbill/summary.html', /NT\$450/], ['/splitbill/currency.html?c=TWD', /NT\$450/], ['/group/index.html', /NT\$450/], ['/group/members.html', /NT\$450/]]) {
    const server = netServer(), p = await openStubbed(path, true, server, { signedIn: true });
    try {
      const line = await net(p), ready = () => p.waitForFunction((re) => new RegExp(re).test(document.body.innerText), want.source, { timeout: 15000 });
      await ready(); await p.waitForTimeout(500);
      line.down();
      await p.reload({ waitUntil: 'load' }); await ready(); await p.waitForSelector('.sb-netbar', { timeout: 8000 });
      const off = await seen(p);
      ok(/^連不上，這是今天 \d\d:\d\d 的內容$/.test(off.bar) && !off.blank && !off.login && !off.pick && off.path === path.split('?')[0], path + ' offline: ' + JSON.stringify({ ...off, text: '' }));
      server.bal = [{ member_id: 'm1', currency: 'TWD', balance: 777 }]; server.half = 777;
      await line.up();
      await p.waitForFunction(() => !document.querySelector('.sb-netbar') && /777/.test(document.body.innerText), null, { timeout: 15000 });
      ok(!p.errs.length, path + ' ' + p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('no network and nothing kept: a page that says so, with a way back; it reopens by itself', async () => {
  const p = await openStubbed('/splitbill/currency.html?c=TWD', true, netServer(), { signedIn: true });
  try {
    const line = await net(p);
    await p.waitForFunction(() => /450/.test(document.body.innerText), null, { timeout: 15000 }); await p.waitForTimeout(400);
    await p.evaluate(() => caches.delete('sb-saved-v1'));
    line.down(); await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('.sb-netpage a[href="/group/index.html"]', { timeout: 8000 });
    ok(/currency/.test((await seen(p)).path), 'left the page');
    await line.up();
    await p.waitForFunction(() => document.body && !document.querySelector('.sb-netpage') && /450/.test(document.body.innerText), null, { timeout: 15000 });
  } finally { await p.context().close(); }
});

await test('one failed answer, or an old sign-in without a network, is not "no group" and not signed out', async () => {
  for (const kind of ['one 503', 'old sign-in']) {
    const p = await openStubbed('/group/index.html', true, netServer(), { signedIn: true });
    try {
      await p.waitForFunction(() => /450/.test(document.getElementById('balance').textContent), null, { timeout: 15000 }); await p.waitForTimeout(800);
      if (kind === 'one 503') await p.context().route(/rpc\/my_group_id/, (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"busy"}' }));
      else {
        await p.context().route(SB, (r) => r.abort('internetdisconnected'));
        await p.context().addInitScript(([k, v]) => localStorage.setItem(k, v), [TOKEN_KEY, fakeSession(Date.now() - 2 * 3600000)]);
      }
      await p.evaluate(() => caches.delete('sb-saved-v1'));       // the worst case: only the home's own copy is left
      await p.reload({ waitUntil: 'load' }); await p.waitForTimeout(5000);
      const s = await seen(p);
      ok(!s.login && !s.pick && !s.blank && /450/.test(s.text) && /連不上/.test(s.bar), kind + ': ' + JSON.stringify({ ...s, text: s.text.slice(0, 80) }));
      ok(await p.evaluate((k) => !!localStorage.getItem(k), TOKEN_KEY), kind + ': the sign-in was thrown away');
    } finally { await p.context().close(); }
  }
});

await test('Splitbill: a half-filled Add form comes back after the page is closed; a failed save says why in plain words', async () => {
  const server = netServer(), posts = [], rows = server.rest.expenses;
  server.rest.expenses = (u, body) => { if (body) { const b = Array.isArray(body) ? body[0] : body; posts.push(b); return { id: 'new', ...b }; } return rows(); };
  const p = await openStubbed('/splitbill/currency.html?c=TWD', true, server, { signedIn: true });
  const open = async () => { await p.waitForFunction(() => window.myMember && window.sbAddForm, null, { timeout: 15000 }); await p.evaluate(() => window.sbAddForm.open({})); await p.waitForSelector('.af-backdrop.open .af-desc', { timeout: 8000 }); await p.waitForTimeout(300); };
  const form = () => p.evaluate(() => [document.querySelector('.af-desc').value, document.querySelector('.af-amt-in').value, document.querySelector('.af-draft span')?.textContent || ''].join('|'));
  const drafts = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('sb-form-draft:')).length);
  try {
    await open(); await p.fill('.af-desc', '晚餐'); await p.fill('.af-amt-in', '300');
    await p.reload({ waitUntil: 'load' }); await open();
    ok(await form() === '晚餐|300|這是上次還沒記完的', 'after closing: ' + await form());
    await p.click('.af-draft-clear'); await p.waitForTimeout(200);
    ok(await form() === '||' && await drafts() === 0, 'start over: ' + await form());
    await p.fill('.af-desc', '晚餐'); await p.fill('.af-amt-in', '300');
    let fail = true;
    await p.context().route(/\/rest\/v1\/expenses/, (r) => r.request().method() === 'POST' && fail ? r.abort('internetdisconnected') : r.fallback());
    await p.click('.af-go'); await p.waitForFunction(() => document.querySelector('.af-msg.err'), null, { timeout: 8000 });
    ok(await p.evaluate(() => document.querySelector('.af-msg').textContent) === '記帳失敗：連不上網路，請再試一次', 'message: ' + await p.evaluate(() => document.querySelector('.af-msg').textContent));
    await p.reload({ waitUntil: 'load' }); await open();
    ok(/^晚餐\|300\|上次按了儲存/.test(await form()), 'after a save with no answer: ' + await form());
    fail = false; await p.click('.af-go'); await p.waitForFunction(() => !document.querySelector('.af-backdrop.open'), null, { timeout: 8000 });
    ok(posts.length === 1 && posts[0].amount === 300 && await drafts() === 0, 'saved once and the copy is gone: ' + posts.length + ' ' + await drafts());
    await open(); ok(await form() === '||', 'the next one starts empty: ' + await form());
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('派派 never covers an amount with the speech bubble', async () => {
  for (const [mobile, bar] of [[true, false], [true, true], [false, false]]) {
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, netServer(), { signedIn: true });
    try {
      await p.waitForFunction(() => /450/.test(document.getElementById('myBalanceAmt').textContent) && window.sbPai && document.querySelector('.sb-title-pie'), null, { timeout: 15000 });
      await p.waitForTimeout(400);
      ok(await p.evaluate((bar) => { if (bar) document.querySelector('.app-header').insertAdjacentHTML('afterend', '<div class="sb-netbar"><span class="sb-netbar-t">x</span><button class="sb-netbar-go">y</button></div>'); window.sbPai.say('臺幣這邊還有 2 個人欠你，加起來 NT$450', { force: true }); const b = document.querySelector('.sb-pai-bubble'); if (!b) return 'no bubble'; const a = b.getBoundingClientRect(), m = document.getElementById('myBalanceAmt').getBoundingClientRect(); return a.left < m.right && a.right > m.left && a.top < m.bottom && a.bottom > m.top ? 'covers it' : 'ok'; }, bar) === 'ok', (mobile ? 'phone' : 'computer') + (bar ? ' with the notice' : '') + ': the bubble is missing or covers the amount');
    } finally { await p.context().close(); }
  }
});

// The charts of Splitbill's home and currency pages (v1061). Four members; 'now' is 2026-12-18 noon.
const chartServer = (expenses, repayments = [], cur = 'TWD') => {
  const server = netServer(), names = [['m1', '小張'], ['m2', '阿明'], ['m3', '佩佩'], ['m4', '阿德']];
  server.rest.members = () => names.map(([id, name], i) => ({ id, name, user_id: 'u' + (i + 1), group_id: 'g1', nickname: null, email: null, avatar_url: null, left_at: null, merged_into: null, shown_currencies: ['TWD', 'JPY'], groups: { name: 'Alpha' } }));
  server.rest.expenses = () => expenses.map((x, i) => { const ids = x.who || ['m1', 'm2'], at = x.at || '12:30'; return { id: 'x' + i, group_id: 'g1', amount: x.amt, currency: cur, description: x.name || '午餐' + i, note: null, category: x.cat || 'food', expense_date: x.d, created_at: x.d + 'T' + at + ':00+08:00', created_by: 'm1', payers: [{ member_id: x.by || 'm1', amount: x.amt }], shares: ids.map((m) => ({ member_id: m, amount: x.amt / ids.length })) }; });
  server.rest.repayments = () => repayments.map((x, i) => ({ id: 'r' + i, group_id: 'g1', currency: cur, confirm_status: 'confirmed', note: null, created_at: x.payment_date + 'T10:00:00+08:00', ...x }));
  return server;
};
const NOW = '2026-12-18T12:00:00+08:00';
const order = (p, sel) => p.evaluate((list) => list.map((s) => { const e = document.querySelector(s), r = e && e.checkVisibility() ? e.getBoundingClientRect() : null; return r ? [s, Math.round(r.left), Math.round(r.top + scrollY)] : [s, null, null]; }), sel);

await test('Splitbill home charts: everyone by name with bars in proportion, where it went before the months, no month-end guess', async () => {
  const bills = [{ d: '2026-10-05', amt: 3000 }, { d: '2026-11-08', amt: 2000 }, { d: '2026-12-02', amt: 900, name: '燒肉' }, { d: '2026-12-09', amt: 400, name: '拉麵' }, { d: '2026-12-12', amt: 2600, name: '旅館', cat: 'stay' }];
  const server = chartServer(bills);
  server.bal = [['m1', 7864], ['m2', 8158], ['m3', -941], ['m4', -15081]].map(([member_id, balance]) => ({ member_id, currency: 'TWD', balance }));
  for (const mobile of [true, false]) {
    const p = await openStubbed('/splitbill/summary.html', mobile, server, { signedIn: true, time: NOW });
    try {
      await p.waitForSelector('#hdMonth .hd-cat', { timeout: 15000 });
      await p.waitForSelector('.bal-row');
      const net = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.bal-row')].map((r) => [r.querySelector('.hd-who-name').textContent, [Math.round(r.querySelector('.bal-track i').getBoundingClientRect().width * 100) / 100, r.querySelector('.bal-amt').textContent]])));
      ok(net['阿德'][1] === '−NT$15,081' && net['你'][1] === '+NT$7,864' && net['阿明'] && net['佩佩'], 'names and amounts: ' + JSON.stringify(net));
      const ratio = net['阿德'][0] / net['你'][0]; ok(ratio > 1.85 && ratio < 1.99, 'the bar of 15,081 is 1.92 times that of 7,864: ' + ratio);
      const at = await order(p, ['#balanceCard', '#hdMonthCard', '.hd-cats', '.hd-tr']), [b, c, d, e] = at;
      ok(d[2] < e[2] && (mobile ? b[2] < c[2] : c[1] > b[1] + 200) && !(await p.$('#myAmtCard')), 'order: ' + JSON.stringify(at));
      const txt = await p.evaluate(() => document.getElementById('appScreen').innerText); ok(!/月底大約|誰先墊錢/.test(txt), 'no guess and no second net chart');
      ok(!(await p.evaluate(() => document.querySelector('.hd-pace-proj'))), 'no line into the future');
      ok(await p.evaluate(() => { const t = document.querySelector('.hd-tr').getBoundingClientRect(), l = [...document.querySelectorAll('.hd-tr-col')].pop().getBoundingClientRect(); return document.querySelectorAll('.hd-tr-col').length === 3 && t.right - l.right < 2; }), 'three months fill the whole width');
      ok(await p.evaluate(() => getComputedStyle(document.querySelector('.hd-tr-col.is-picked .hd-tr-v')).opacity === '1' && document.querySelector('.hd-tr-col.is-picked .hd-tr-v').textContent === '3,900'), 'the chosen month says its amount');
      await p.locator('.hd-cat', { hasText: '美食' }).click();
      ok((await p.evaluate(() => [...document.querySelectorAll('.hd-catlist .hd-dayrow')].map((r) => r.innerText.replace(/\s+/g, ' ')).join('|'))) === '12/2 燒肉 NT$900|12/9 拉麵 NT$400', 'a kind lists its bills, biggest first: ' + await p.evaluate(() => document.querySelector('.hd-catlist').innerText));
      const y = () => p.evaluate(() => Math.round(document.querySelector('.hd-tr').getBoundingClientRect().top));
      await p.evaluate(() => document.querySelector('.hd-tr').scrollIntoView({ block: 'center' })); const was = await y();
      await p.locator('.hd-tr-col').first().click(); await p.waitForTimeout(200);
      ok(/10/.test(await p.evaluate(() => document.getElementById('hdMonthTitle').textContent)) && Math.abs(await y() - was) < 3, 'the months stay under the finger: ' + was + ' → ' + await y());
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('notifications: one entry for records by one person in a row; opening it shows each one and marks them read', async () => {
  const server = chartServer([{ d: '2026-12-18', amt: 600 }]), at = (h) => '2026-12-18T' + h + ':00+08:00';
  const note = (id, type, params, t) => ({ id, member_id: 'm1', group_id: 'g1', type, title: '', body: '', params, is_read: false, created_at: at(t), related_table: null, related_id: null });
  let list = [note('n1', 'expenses_insert', { actor: '阿明', desc: '晚餐', amount: 1200, share: 600, currency: 'TWD' }, '11:30'), note('n2', 'expenses_insert', { actor: '阿明', desc: '計程車', amount: 520, share: 260, currency: 'TWD' }, '11:00'), note('n3', 'expenses_insert', { actor: '佩佩', desc: '早餐', amount: 160, share: 80, currency: 'TWD' }, '09:00')];
  server.rest.notifications = (u) => (u.searchParams.get('is_read') === 'eq.false' ? list.filter((n) => !n.is_read) : list);
  const p = await openStubbed('/splitbill/summary.html', true, server, { signedIn: true, time: NOW });
  try {
    await p.waitForFunction(() => document.getElementById('notifBadge')?.textContent === '2', null, { timeout: 15000 });   // entries, not records
    ok(/阿明記了 2 筆支出/.test(await p.innerText('#unreadNotifAlert')), 'the card on the home: ' + await p.innerText('#unreadNotifAlert'));
    await p.evaluate(() => window.__sbBell.open()); await p.waitForSelector('.notif-many');
    const top = () => p.evaluate(() => [...document.querySelectorAll('#notifPanelList .notif-item')].filter((e) => e.checkVisibility()).map((e) => e.querySelector('.notif-item-title').textContent.trim()));
    ok((await top()).join('|') === '阿明記了 2 筆支出|佩佩記了一筆支出', 'closed: ' + await top());
    ok(/你共分攤 NT\$860/.test(await p.innerText('.notif-many')) && /晚餐、計程車/.test(await p.innerText('.notif-many')), 'sum and names: ' + await p.innerText('.notif-many'));
    server.calls.length = 0; await p.click('.notif-many .notif-item-main'); await p.waitForTimeout(400);
    ok((await top()).length === 4, 'open: ' + await top());
    ok(server.calls.some((c) => c.endsWith('/notifications?id=in.' + encodeURIComponent('(n1,n2)').replace('(', '%28').replace(')', '%29'))), 'both are marked read, the other is not: ' + server.calls);
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('Splitbill home on the 1st: last month is shown until somebody records something this month', async () => {
  const old = [{ d: '2026-11-08', amt: 2000 }, { d: '2026-12-09', amt: 400, name: '拉麵' }, { d: '2026-12-30', amt: 900, name: '燒肉' }], first = '2027-01-01T09:30:00+08:00';
  const see = async (bills) => {
    const p = await openStubbed('/splitbill/summary.html', true, chartServer(bills), { signedIn: true, time: first });
    try { await p.waitForSelector('#hdMonth .hd-tr-col', { timeout: 15000 }); await p.waitForTimeout(500);
      ok(!p.errs.length, p.errs.join('; '));
      return await p.evaluate(() => ({ title: document.getElementById('hdMonthTitle').textContent.trim(), line: document.querySelector('.hd-new-month')?.textContent || '', card: document.getElementById('hdMonth').innerText.replace(/\s+/g, ' ') }));
    } finally { await p.context().close(); }
  };
  const [empty, begun] = await Promise.all([see(old), see([...old, { d: '2027-01-01', amt: 150, name: '早餐' }])]);
  ok(/12/.test(empty.title) && empty.line && /NT\$1,300/.test(empty.card), 'nothing yet: ' + JSON.stringify(empty));
  ok(/^1 ?月/.test(begun.title) && !begun.line && /NT\$150/.test(begun.card), 'one record: ' + JSON.stringify(begun));
});

await test('more than 1000 records: every one counts (the database answers 1000 at a time)', async () => {
  const bills = Array.from({ length: 1240 }, (_, i) => ({ d: '2026-' + String(1 + i % 11).padStart(2, '0') + '-' + String(1 + i % 28).padStart(2, '0'), amt: 20 }));
  const server = chartServer(bills), all = server.rest.expenses; let asked = 0;
  server.rest.expenses = (u) => { const o = Number(u.searchParams.get('offset') || 0); asked = Math.max(asked, o); return all().slice(o, o + 1000); };
  const p = await openStubbed('/splitbill/currency.html?c=TWD', true, server, { signedIn: true, time: NOW });
  try {
    await p.waitForSelector('td.matrix-cell.has-debt', { timeout: 20000 }); await p.waitForTimeout(500);
    const debt = await p.evaluate(() => [...document.querySelectorAll('td.matrix-cell.has-debt')].map((e) => e.innerText.trim()).join('|'));
    ok(asked === 1000 && /^12,400\b/.test(debt), '1240 bills of 20, half each = 12,400: ' + debt + ' (asked up to ' + asked + ')');
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('Splitbill home: the balance of everyone per currency, a button to that page, and 派派 under your own row', async () => {
  const server = chartServer([]), bill = (id, cur, d, by, who, amt) => ({ id, group_id: 'g1', amount: amt, currency: cur, description: id, note: null, category: 'food', expense_date: d, created_at: d + 'T04:00:00Z', created_by: by, payers: [{ member_id: by, amount: amt }], shares: who.map((m) => ({ member_id: m, amount: amt / who.length })) });
  server.rest.expenses = () => [bill('a', 'TWD', '2026-10-01', 'm1', ['m1', 'm2'], 200), bill('b', 'TWD', '2026-12-08', 'm1', ['m1', 'm2'], 600), bill('c', 'JPY', '2026-08-20', 'm2', ['m1', 'm2'], 8000), bill('d', 'JPY', '2026-11-18', 'm2', ['m2', 'm3'], 2000)];
  server.rest.repayments = () => [{ id: 'r', group_id: 'g1', currency: 'TWD', from_member: 'm2', to_member: 'm1', amount: 100, payment_date: '2026-10-05', created_at: '2026-10-05T04:00:00Z', confirm_status: 'confirmed', note: null }];
  server.bal = [['m1', 'TWD', 300], ['m2', 'TWD', -300], ['m1', 'JPY', -4000], ['m2', 'JPY', 5000], ['m3', 'JPY', -1000]].map(([member_id, currency, balance]) => ({ member_id, currency, balance }));
  const p = await openStubbed('/splitbill/summary.html', true, server, { signedIn: true, time: NOW });
  try {
    const rows = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('.bal-row')].map((r) => [r.querySelector('.hd-who-name').textContent, r.querySelector('.bal-amt').textContent])));
    await p.waitForSelector('.bal-row.is-me', { timeout: 15000 }); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    ok(JSON.stringify(await rows()) === JSON.stringify({ 阿明: '−NT$300', 佩佩: '已結清', 阿德: '已結清', 你: '+NT$300' }), 'TWD: ' + JSON.stringify(await rows()));
    ok(await p.evaluate(() => document.getElementById('balanceOpen').getAttribute('href')) === 'currency.html?c=TWD', 'opens the TWD page');
    const nag = () => p.evaluate(() => { const n = document.getElementById('nagCard'); return n.hidden ? 'hidden' : (n.previousElementSibling?.classList.contains('is-me') ? 'under me: ' : 'elsewhere: ') + n.innerText.replace(/\s+/g, ' '); });
    ok(/^under me: .*(4,000|阿明)/.test(await nag()), '派派: ' + await nag());
    await p.click('#balanceTabs [data-code="JPY"]');
    ok(JSON.stringify(await rows()) === JSON.stringify({ 你: '−¥4,000', 佩佩: '−¥1,000', 阿德: '已結清', 阿明: '+¥5,000' }), 'JPY: ' + JSON.stringify(await rows()));
    ok(/^under me: /.test(await nag()) && await p.evaluate(() => document.querySelectorAll('#nagCard .sb-nag').length) === 1, '派派 came along: ' + await nag());
    ok(await p.evaluate(() => { const a = document.getElementById('balanceOpen'); return a.textContent + ' ' + a.getAttribute('href'); }) === '打開日幣頁 currency.html?c=JPY', 'the button follows the currency');
    await p.click('#nagCard .sb-nag-later'); await p.waitForTimeout(700);
    ok(await nag() === 'hidden' && (await rows())['你'] === '−¥4,000', 'tomorrow: 派派 goes, the row stays: ' + await nag());
    await p.click('#balanceOpen'); await p.waitForURL(/currency\.html\?c=JPY/);
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await test('Splitbill pages opened again: every block is drawn from the saved copy, none keeps loading, with and without a network', async () => {
  const bills = [{ d: '2026-11-08', amt: 2000 }, { d: '2026-12-02', amt: 900 }, { d: '2026-12-09', amt: 400 }, { d: '2026-12-12', amt: 2600 }];
  for (const [path, sel] of [['/splitbill/summary.html', ['.bal-row.is-me', '#hdMonth .hd-stat']], ['/splitbill/currency.html?c=TWD', ['#debtMatrix td', '#categoryDonutWrap .cat-bar-row', '.net-chart']]]) {
    const server = chartServer(bills); server.bal = [['m1', 2950], ['m2', -2950]].map(([member_id, balance]) => ({ member_id, currency: 'TWD', balance }));
    const p = await openStubbed(path, true, server, { signedIn: true, time: NOW });
    try {
      const line = await net(p), state = () => p.evaluate((list) => ({ missing: list.filter((s) => !document.querySelector(s)?.checkVisibility()), loading: [...document.querySelectorAll('.sb-home-main .sb-skel-bars, .sb-home-side .sb-skel-bars, #panelSummary .sb-skel-bars, #appScreen .sb-pai-loading')].filter((e) => e.checkVisibility()).length }), sel);
      for (const how of ['first', 'again, slow network', 'no network']) {
        server.delay = how === 'again, slow network' ? 700 : 0;      // slow enough for the saved copy to be drawn before the answers
        if (how === 'no network') line.down();
        if (how !== 'first') await p.reload({ waitUntil: 'load' });
        await p.waitForTimeout(server.delay ? 6000 : 3500);
        const s = await state(); ok(!s.missing.length && !s.loading, path + ' ' + how + ': ' + JSON.stringify(s));
      }
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('Splitbill currency charts: cards in order, the trend runs from the first bill to today and reads any day', async () => {
  const bills = Array.from({ length: 27 }, (_, i) => ({ d: new Date(Date.UTC(2026, 8, 1 + i * 4)).toISOString().slice(0, 10), amt: 200, at: i % 2 ? '19:10' : '12:30', who: i % 3 ? ['m1', 'm2'] : ['m1', 'm3', 'm4'] }));
  for (const mobile of [true, false]) {
    const p = await openStubbed('/splitbill/currency.html?c=TWD', mobile, chartServer(bills), { signedIn: true, time: NOW });
    try {
      await p.waitForSelector('.net-chart', { timeout: 15000 }); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);   // drawn again when the fresh data is in
      const at = await order(p, ['#myBalance', '#panelSummary > .card-wide', '#catCard', '#trendCard']), [a, b, c, d] = at;
      ok(a[2] < b[2] && b[2] < d[2] && (mobile ? b[2] < c[2] && c[2] < d[2] : c[1] > b[1] + 200 && d[1] === b[1]), 'order: ' + JSON.stringify(at));
      const head = () => p.evaluate(() => [...document.querySelector('.net-head').children].map((e) => e.textContent).join('|'));
      const first = await head(); ok(/^別人共欠你 NT\$[\d,]+\|9\/1 – 今天$/.test(first), 'from the first bill: ' + first);
      ok(await p.evaluate(() => document.getElementById('chartRangeNav').checkVisibility()) === false, 'no arrows while everything is shown');
      const box = await p.evaluate(() => { const s = document.querySelector('.net-chart'); s.scrollIntoView({ block: 'center' }); const r = s.getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width]; });
      if (mobile) await p.touchscreen.tap(box[0] + box[2] * 0.3, box[1]); else await p.mouse.move(box[0] + box[2] * 0.3, box[1]);
      const mid = await head(); ok(/\|(9|10)\/\d+・(沒有變動|前一天：)/.test(mid) && mid !== first, 'a day on the line: ' + mid);
      if (mobile) await p.locator('#trendCard h2').tap(); else await p.mouse.move(5, 5);
      ok(await head() === first, 'back to now: ' + await head());
      await p.focus('.net-chart'); await p.keyboard.press('ArrowLeft'); ok(/\|12\/17・/.test(await head()), 'the left key goes a day back: ' + await head()); await p.keyboard.press('Escape');
      await p.click('#chartGranBtn'); await p.click('#chartGranMenu [data-value="week"]');
      ok(await p.evaluate(() => document.getElementById('chartRangeNav').checkVisibility() && /11\/23/.test(document.getElementById('chartRangeLabel').textContent)), 'four weeks at a time is still there');
      await p.evaluate(() => { document.getElementById('habitFold').open = true; });
      const h = await p.evaluate(() => ({ t: document.getElementById('habitWrap').innerText, sums: document.querySelectorAll('.tod-sum').length, cells: document.querySelectorAll('.tod-c').length, days: document.querySelectorAll('.dy-col').length, pairs: [...document.querySelectorAll('.pr-row')].map((r) => r.innerText.replace(/\s+/g, ' ')) }));
      ok(h.sums === 7 && h.cells === 35 && !h.days && /什麼時候花錢/.test(h.t), 'weekdays and times of day in one chart: ' + JSON.stringify({ ...h, t: '' }));
      ok(h.pairs.length === 4 && h.pairs[0] === '你和阿明 18 筆' && h.pairs[1].endsWith(' 9 筆'), 'who splits together most: ' + JSON.stringify(h.pairs));
      ok(!p.errs.length, p.errs.join('; '));
    } finally { await p.context().close(); }
  }
});

await test('Splitbill currency charts: a one-week trip shows each day, and a trend that stopped says since when', async () => {
  const days = [18, 19, 20, 21, 22, 23, 24], bills = days.flatMap((n, i) => [{ d: '2026-08-' + n, amt: 1000 * (i + 1) }, { d: '2026-08-' + n, amt: 500, who: ['m1', 'm3'] }]);
  const p = await openStubbed('/splitbill/currency.html?c=JPY', true, chartServer(bills, [{ from_member: 'm2', to_member: 'm1', amount: 14000, payment_date: '2026-10-26' }], 'JPY'), { signedIn: true, time: NOW });
  try {
    await p.waitForSelector('.net-chart', { timeout: 15000 });
    const head = await p.evaluate(() => [...document.querySelector('.net-head').children].map((e) => e.textContent).join('|'));
    ok(head === '別人共欠你 ¥1,750|10/26 之後沒有變動', 'trend: ' + head);
    await p.evaluate(() => { document.getElementById('habitFold').open = true; });
    const h = await p.evaluate(() => ({ n: document.querySelectorAll('.dy-col').length, grid: !!document.querySelector('.tod-grid'), say: document.querySelector('.dy-say').textContent, lb: [...document.querySelectorAll('.dy-d')].map((e) => e.textContent).join(' ') }));
    ok(h.n === 7 && !h.grid && /8\/24.*¥7,500，2 筆/.test(h.say) && h.lb === '8/18 8/19 8/20 8/21 8/22 8/23 8/24', 'one bar a day: ' + JSON.stringify(h));
    await p.locator('.dy-col').nth(1).tap(); ok(/8\/19.*¥2,500，2 筆/.test(await p.evaluate(() => document.querySelector('.dy-say').textContent)), 'a tapped day says its amount');
    await p.click('#donutScopeTabs [data-scope="my"]'); ok(/¥3,750，2 筆/.test(await p.evaluate(() => document.querySelector('.dy-say').textContent)), 'my share only: ' + await p.evaluate(() => document.querySelector('.dy-say').textContent));
    ok(!p.errs.length, p.errs.join('; '));
  } finally { await p.context().close(); }
});

await browser.close();
console.log(failed ? `${failed} trip test(s) failed.` : 'All trip tests passed.');
process.exit(failed ? 1 : 0);
