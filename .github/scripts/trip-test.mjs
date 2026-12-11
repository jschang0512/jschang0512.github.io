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

/* ---------- cloud copy, editor and group home, with Supabase stubbed ---------- */
const SB = /ofevarwtqzvzrvhbanmf\.supabase\.co/;
const TOKEN_KEY = 'sb-ofevarwtqzvzrvhbanmf-auth-token';
function fakeSession() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return JSON.stringify({ access_token: 'a.b.c', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'r',
    user: { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'member@example.test', app_metadata: {}, user_metadata: {} } });
}
// server: { trip: { version, data, can_edit }, saves: [], calls: [], groups, active, people, trips }
async function openStubbed(path, mobile, server, { signedIn = false } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: 'zh-TW', serviceWorkers: 'block' }
    : { viewport: { width: 1280, height: 800 }, locale: 'zh-TW', serviceWorkers: 'block' });
  await ctx.route((url) => !url.href.startsWith(BASE) && !/unpkg\.com|cdn\.jsdelivr\.net|open\.er-api\.com/.test(url.href), (r) => r.abort());
  await ctx.route(/open\.er-api\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rates: { TWD: 0.2 } }) }));
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await ctx.route(SB, async (r) => {
    const u = new URL(r.request().url()), body = r.request().postDataJSON?.() || null;
    server.calls.push(u.pathname + u.search);
    const t = server.trip;
    if (u.pathname.endsWith('/rpc/get_trip')) return json(r, t ? [{ slug: body.p_slug, title: 'T', data: t.data, version: t.version, updated_at: '2026-12-01T00:00:00Z', updated_by_name: t.by || null, can_edit: !!t.can_edit && signedIn }] : []);
    if (u.pathname.endsWith('/rpc/save_trip')) {
      if (body.p_version !== t.version) return json(r, { code: '40001', message: 'version_conflict', details: null, hint: null }, 400);
      t.version++; t.data = body.p_data; server.saves.push(body);
      return json(r, [{ version: t.version, updated_at: new Date().toISOString(), updated_by_name: '我' }]);
    }
    if (u.pathname.endsWith('/rpc/update_trip_meta')) { server.meta = body; return json(r, null); }
    if (u.pathname.endsWith('/rpc/create_trip')) { server.created = body; server.trip = { version: 1, data: body.p_data, can_edit: true }; return json(r, 'tnew123'); }
    if (u.pathname.endsWith('/rpc/my_group_id')) return json(r, server.active);
    if (u.pathname.endsWith('/rpc/switch_active_group')) { server.active = body.p_group_id; return json(r, null); }
    if (u.pathname.endsWith('/members')) {
      if (u.searchParams.get('user_id')) return json(r, server.groups);
      return json(r, server.people[u.searchParams.get('group_id').replace('eq.', '')] || []);
    }
    if (u.pathname.endsWith('/trips')) return json(r, server.trips[(u.searchParams.get('group_id') || '').replace('eq.', '')] || []);
    return json(r, { message: 'not stubbed' }, 404);
  });
  if (signedIn) await ctx.addInitScript(([k, v]) => { localStorage.setItem(k, v); }, [TOKEN_KEY, fakeSession()]);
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

await test('group home: sign-in when signed out; groups, trips and switching when signed in', async () => {
  const out = await openStubbed('/group/index.html', true, fresh());
  try {
    await out.waitForSelector('#signin:not([hidden])', { timeout: 15000 });
    ok(await out.evaluate(() => document.getElementById('tiles').hidden), 'tiles show while signed out');
  } finally { await out.context().close(); }
  const iso = (d) => { const x = new Date(); x.setDate(x.getDate() + d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const server = fresh();
  server.groups = [{ group_id: 'g1', groups: { name: '美食殿堂' } }, { group_id: 'g2', groups: { name: '測試群' } }];
  server.active = 'g1';
  server.people = { g1: [{ name: '甲', user_id: 'u1' }, { name: '乙', user_id: 'u2' }], g2: [{ name: '丙', user_id: 'u1' }] };
  server.trips = { g1: [
    { slug: 'a', title: '去年的旅行', path: '/trip/fukuoka/schedule.html', start_date: iso(-40), end_date: iso(-33) },
    { slug: 'b', title: '下個月', path: '/trip/niigata/schedule.html', start_date: iso(20), end_date: iso(25) },
    { slug: 'c', title: '正在玩', path: 'javascript:alert(1)', start_date: iso(-1), end_date: iso(2) }], g2: [] };
  const p = await openStubbed('/group/index.html', true, server, { signedIn: true });
  try {
    await p.waitForSelector('#tiles:not([hidden]) .g-trip', { timeout: 15000 });
    const st = await p.evaluate(() => ({ name: document.querySelector('.g-name').textContent, people: document.querySelectorAll('#people li').length,
      trips: [...document.querySelectorAll('.g-trip')].map((a) => a.querySelector('b').textContent + '|' + a.querySelector('.g-badge').textContent + '|' + a.getAttribute('href')),
      wide: document.documentElement.scrollWidth > innerWidth + 1 }));
    ok(st.name === '美食殿堂' && st.people === 2, 'group: ' + JSON.stringify(st));
    ok(st.trips.join() === '正在玩|旅途中 · 第 2 天|#,下個月|還有 20 天出發|/trip/niigata/schedule.html,去年的旅行|已結束|/trip/fukuoka/schedule.html', 'trips: ' + st.trips.join());
    ok(!st.wide, 'the page scrolls sideways');
    await p.selectOption('.g-pick select', 'g2');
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
    await p.click('.te-view >> text=待辦清單');
    const first = p.locator('.te-strings input').first();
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

await browser.close();
console.log(failed ? `${failed} trip test(s) failed.` : 'All trip tests passed.');
process.exit(failed ? 1 : 0);
