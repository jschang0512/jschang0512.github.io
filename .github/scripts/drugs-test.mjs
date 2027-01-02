// Feature tests for the Taiwan drug lookup (Research-toolkit/drugs/), run against the fixed copy of the data in
// .github/fixtures/tw-drugs/ (built by tw-drugs-fixture.mjs) so the results do not move with the weekly data.
// Run: serve the repository root (npx http-server . -p 8765), then
//   BASE=http://localhost:8765 node .github/scripts/drugs-test.mjs
// CHANNEL=msedge (or chrome) uses an installed browser instead of Playwright's own Chromium.
// PART=2/3 runs the second third of the tests (every third one), so three can run side by side.
// FIX=<dir> reads the data from another folder (the default is .github/fixtures/tw-drugs/).
import { readFileSync, existsSync, writeFileSync, copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = (process.env.BASE || 'http://localhost:8765').replace(/\/$/, '');
const FIX = process.env.FIX || join(dirname(fileURLToPath(import.meta.url)), '../fixtures/tw-drugs');
// the weekly build script; ROOT is given when this file is run from a copy elsewhere (test-local.mjs)
const BUILD = join(process.env.ROOT ? join(process.env.ROOT, '../.github/scripts') : dirname(fileURLToPath(import.meta.url)), 'tw-drugs.mjs');
const URL0 = `${BASE}/Research-toolkit/drugs/`;
// the pages follow the browser's language; the checks are written for the Chinese one
const LOCALE = process.env.LOCALE || 'zh-TW';
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {});
const results = [];

// swap: { 'file.json': (data) => data } changes a fixture file on its way to the page; size: another window
async function open(path = '', mobile = false, locale = LOCALE, { swap = {}, size = null } = {}) {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale }
    : { viewport: size || { width: 1280, height: 900 }, serviceWorkers: 'block', locale });
  // the data come from the fixture; outside images are not needed
  await ctx.route('**/Research-toolkit/data/tw-drugs/**', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop();
    const f = join(FIX, name);
    return existsSync(f) ? route.fulfill({ status: 200, contentType: 'application/json', body: swap[name] ? JSON.stringify(swap[name](JSON.parse(readFileSync(f)))) : readFileSync(f) }) : route.fulfill({ status: 404, body: '' });
  });
  await ctx.route(/^https:\/\/(mcp\.fda\.gov\.tw|cdn\.jsdelivr\.net\/gh|raw\.githubusercontent\.com)\//, (route) => route.abort());
  const page = await ctx.newPage();
  page.errs = [];
  page.on('pageerror', (e) => page.errs.push('script error: ' + (e.message || e)));
  page.on('dialog', (d) => d.accept());
  await page.goto(URL0 + path, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('#out .home, #out ul.res, #out .detail, #out .empty-state, #vPill .pill-f, #vBatch .batch, #vAlerts > *, #vChanges > *'), null, { timeout: 20000 }).catch(() => {});
  // the start page is drawn before its data: wait for them too, or a slow machine tests a page that is still empty
  await page.waitForFunction(() => nhiD || !document.querySelector('#out .home'), null, { timeout: 20000 }).catch(() => {});
  return page;
}
const [part, parts] = (process.env.PART || '1/1').split('/').map(Number);
let nth = 0;
async function test(name, fn) {
  if (nth++ % parts !== part - 1) return;
  let page = null;
  try {
    page = await fn();
    const errs = page && page.errs ? page.errs : [];
    if (errs.length) throw new Error(errs.join('; '));
    results.push([name, true]); console.log('✓ ' + name);
  } catch (e) {
    results.push([name, false]); console.log('✗ ' + name + '\n    ' + String(e.message || e).split('\n')[0]);
  } finally { if (page) await page.context().close(); }
}
const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
// other weekly changes than the fixture's: the copy this browser keeps of the first is dropped
const setWeeks = async (p, weeks) => {
  await p.context().route('**/data/tw-drugs/changes.json*', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ v: 'x', weeks }) }));
  await p.evaluate(() => TW.changes().catch(() => {})); await p.waitForTimeout(200);
  await p.evaluate(() => new Promise((ok2) => { const q = indexedDB.open('rt-twdrugs', 1); q.onerror = () => ok2(); q.onsuccess = () => { const d = q.result, s = [...d.objectStoreNames]; if (!s.length) { ok2(); return; } const t = d.transaction(s, 'readwrite'); s.forEach((x) => t.objectStore(x).clear()); t.oncomplete = t.onerror = () => { d.close(); ok2(); }; }; }));
};
const type = async (page, q) => { await page.fill('#q', q); await page.waitForTimeout(600); };

await test('start page shows the four tasks', async () => {
  const p = await open('?view=search');
  ok(await p.locator('#out .task').count() === 4, 'expected four task buttons');
  return p;
});
await test('search lists results, each with its price against the lowest of its group', async () => {
  const p = await open('?view=search');
  await type(p, 'metformin');
  ok(await p.locator('#out li[data-code]').count() > 10, 'too few results');
  ok(await p.locator('#out .row .gp').count() > 0, 'no price against the group');
  ok(/筆健保品項|NHI items/.test(await p.locator('#status').innerText()), 'no summary line');
  return p;
});
await test('a misspelt name is corrected', async () => {
  const p = await open('?view=search');
  await type(p, 'metformine');
  ok(await p.locator('#out .fix-note').count() === 1, 'no correction note');
  ok(await p.locator('#out li[data-code]').count() > 0, 'no results after correction');
  return p;
});
await test('an indication finds drugs', async () => {
  const p = await open('?view=search');
  await type(p, '糖尿病');
  await p.waitForSelector('#out .ind-hit', { timeout: 10000 });
  return p;
});
await test('everyday words: a class name or a Chinese ingredient name finds its drugs, and can be taken word for word', async () => {
  const page = await open();
  const ings = () => page.evaluate(() => { let h = ''; return [...document.querySelectorAll('#out ul.res > li')].flatMap((li) => { if (li.matches('.by-st')) { h = li.textContent; return []; } const m = li.querySelector('.meta'); return m ? [(m.querySelector('.igs, .ln .fm') ? '' : h + ' ') + m.textContent] : []; }).map((x) => x.toUpperCase()); });
  await type(page, '痛風藥');   // M04: colchicine is the one in the fixture
  let a = await ings();
  ok(a.length > 1 && a.every((x) => /COLCHICINE/.test(x)), 'gout drugs: ' + a.slice(0, 3).join(' | '));
  ok(/痛風藥.*M04/.test(await page.textContent('.fix-note')), 'no note says how it was searched');
  await page.click('[data-literal="1"]');
  ok(/只找/.test(await page.textContent('.fix-note')), 'word for word is not said');
  await page.click('[data-literal=""]');
  ok((await ings()).length === a.length, 'going back to the class');
  // no ingredient on record is not a match (a class the fixture has nothing of, among everything)
  await page.selectOption('#scope', 'every'); await type(page, '安眠藥'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => last.rows.every((r) => r[N.atc].startsWith('N05C') || r[N.zh].includes('安眠藥')) && last.lic.every((f) => licAtc(f).startsWith('N05C') || String(f[F.zh]).includes('安眠藥'))), 'something outside the class was listed');
  ok(await page.evaluate(() => !termHit(TERM_IX.get('安眠藥'), '', '')), 'an entry with no ATC code and no ingredient counts as a hit');
  await page.selectOption('#scope', 'paid');
  await type(page, '秋水仙鹼');
  a = await ings(); ok(a.length && a.every((x) => /COLCHICINE/.test(x)), 'colchicine in Chinese: ' + a[0]);
  await type(page, '二甲雙胍');
  a = await ings(); ok(a.length && a.every((x) => /METFORMIN/.test(x)), 'metformin in Chinese: ' + a[0]);
  await type(page, 'zzqqxx'); await page.waitForSelector('#out .empty-state', { timeout: 10000 });
  ok(!(await page.$('#out .loading')), 'still looking for something that is not there');
  return page;
});

await test('class names as people type them, raw materials last, and a word on self-paid drugs', async () => {
  const page = await open();
  // with a hyphen, with 抑制劑 after a space, without the last character; a disease stays a search of the indications
  const got = await page.evaluate(() => ['pd-1', 'PD-L1 抑制劑', 'CDK4/6', '降血壓', '抗凝血', 'z-drug', '糖尿病', '氣喘'].map((q) => { const a = plan(TW.fold(q).split(' ')); return a.length + ':' + (a[0].c ? a[0].c.atc[0] || a[0].c.ing : '-'); }));
  ok(got.join(' ') === '1:L01FF 1:L01FF 1:*ciclib 1:C02 1:B01AA 1:N05CF 1:- 1:-', 'class names: ' + got.join(' '));
  // a class the NHI pays little for: the self-paid ones follow at once, raw materials left out; the scope stays as it was
  await type(page, '避孕藥'); await type(page, '攝護腺藥');          // finasteride: ten in the fixture
  await page.waitForSelector('#out .fix-note.self', { timeout: 10000 });
  ok(await page.evaluate(() => S.scope === 'paid' && last.rows.every((r) => r[N.price] > 0) && last.lic.length > 0 && !last.lic.some(isRaw)) && await page.locator('#out li[data-lic]').count() > 0, 'the self-paid ones are not listed');
  // a plain name: a button says how many
  await type(page, 'finasteride'); await page.waitForSelector('#out .self-pay [data-scope="every"]', { timeout: 10000 });
  ok(/另有 \d+ 張/.test(await page.innerText('#out .self-pay')), 'no number of self-paid ones');
  await page.click('#out .self-pay [data-scope="every"]'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => S.scope) === 'every' && !(await page.$('#out .self-pay')), 'the button did not widen the search');
  await type(page, 'colchicine'); await page.waitForFunction(() => last.lic.some(isRaw), null, { timeout: 15000 });
  ok(await page.evaluate(() => { const k = last.lic.map(isRaw); return k.some((x) => !x) && k.indexOf(true) > k.lastIndexOf(false); }), 'a raw material comes before a medicine');
  await page.selectOption('#scope', 'paid');
  return page;
});
await test('Chinese names typed wrong, dosage forms and strengths', async () => {
  const p = await open('?view=search'), all = async (q) => { await type(p, q); await p.waitForFunction(() => settled() && !document.querySelector('#out .loading'), null, { timeout: 20000 }); await p.waitForTimeout(150); };
  // the same first sound: corrected, and said so; another sound: only offered
  await all('微福錠');
  ok(/微福錠.*威福錠/.test(await p.innerText('#out .fix-note')) && await p.evaluate(() => last.rows.length > 0 && last.rows.every((r) => /FINASTERIDE/.test(r[N.ingredient]))), 'a name typed by its sound was not corrected');
  await all('馬福錠');
  ok(await p.evaluate(() => !last.rows.length) && (await p.locator('#out .near [data-fixq]').allInnerTexts()).includes('威福錠'), 'a different name was put in without asking, or not offered');
  await p.click('#out .near [data-fixq="威福錠"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => last.rows.length > 0), 'the offered name finds nothing');
  // an indication with a form; without a space; and one that nothing has
  await all('糖尿病 緩釋');
  const n = await p.evaluate(() => [last.rows.length, last.rows.every((r) => /持續|長效|緩釋/.test(r[N.form] + r[N.zh]))]);
  ok(n[0] > 5 && n[1], 'form word: ' + n);
  await all('糖尿病緩釋'); ok(await p.evaluate(() => last.rows.length) === n[0], 'words run together were not parted');
  await all('糖尿病 栓劑');
  ok(/栓劑.*糖尿病/.test(await p.innerText('#out .fix-note.drop')) && await p.evaluate(() => last.rows.length > 20), 'no result without the word nothing has');
  const st = await p.evaluate(() => ['20公絲/公撮|20mg', '20 MG|20mg', '20毫克|20mg', '120MG|20mg', '2.5MG|5mg', '5.0 mg|5mg', '500MCG|500mg'].map((x) => { const [a, b] = x.split('|'); return +hasWord(TW.fold(a), b); }).join('') + ' ' + plan(['立普妥', '20', 'mg']).map((x) => x.t).join('/'));
  ok(st === '1110010 立普妥/20mg', 'strengths: ' + st);
  return p;
});
await test('the indexes are built in small pieces and end up the same', async () => {
  const p = await open('?view=search');
  const r = await p.evaluate(async () => {
    await Promise.all([loadAll(), loadFdaAll()]); await loadMore(); await warm();
    const col = new Intl.Collator('zh-Hant'), nm = nhiD.rows.map((x) => String(x[N.zh] || '').replace(/^[^\p{L}\p{N}]+/u, '')), by = [...rank.keys()].sort((a, b) => rank[a] - rank[b]);
    return [settled(), hay.length === nhiD.rows.length, new Set(rank).size === nhiD.rows.length, by.every((x, i) => !i || col.compare(nm[by[i - 1]], nm[x]) <= 0), licHay.length === licOnly.length && licInd.length === licOnly.length, nhiD.rows.every((x, i) => { const f = licOf(x); return !f || hay[i].includes(TW.fold(f[F.licence])); })];
  });
  ok(r.every(Boolean), 'indexes: ' + r);
  return p;
});
await test('a question about using a drug finds the drug and points at its leaflet', async () => {
  const p = await open('?view=search');
  await type(p, 'colchicine 交互作用'); await p.waitForSelector('#out .fix-note.ask', { timeout: 10000 });
  ok(/交互作用.*仿單/.test(await p.innerText('#out .fix-note.ask')) && await p.evaluate(() => last.rows.length > 5 && last.rows.every((r) => /COLCHICINE/i.test(r[N.ingredient]))), 'the drug was not looked up without the question');
  await type(p, '可以磨粉'); await p.waitForSelector('#out .empty-state.ask', { timeout: 10000 });
  ok(/先打藥名/.test(await p.innerText('#out .empty-state.ask')), 'no word on what to do');
  const rest = await p.evaluate(() => ['孕婦可以吃的止痛藥', 'warfarin交互作用', 'metformin 腎功能不好', 'amlodipine side effects', 'metformin'].map((q) => { const a = askOf(q); return a ? a.rest : null; }));
  ok(JSON.stringify(rest) === '["止痛藥","warfarin","metformin","amlodipine",null]', 'what is left to look up: ' + JSON.stringify(rest));
  return p;
});
await test('leaflet button on an open drug, and small photos until the original is asked for', async () => {
  const p = await open('?view=search');
  const want = await p.evaluate(async () => { await loadFda(); await loadExtra(); const r = nhiD.rows.find((x) => x[N.price] > 0 && photoOf(x) && !licOf(x)[F.status]); return [r[N.code], licOf(r)[F.licence], photoOf(r)]; });
  ok(/\/shapeImg\/[^?]+$/.test(want[2]), 'the list asks for the original photo: ' + want[2]);
  await type(p, want[0]); await p.waitForSelector('#out .detail .leaf', { timeout: 10000 });
  ok(await p.getAttribute('#out .detail .leaf', 'href') === 'https://mcp.fda.gov.tw/im_detail_1/' + encodeURIComponent(want[1]), 'the leaflet link is wrong');
  ok(await p.evaluate(() => { const gone = [...licOf(nhiD.rows.find(licOf))]; gone[F.status] = '已註銷'; return leafRow(gone) === '' && leafRow(null) === ''; }), 'a cancelled licence has a leaflet button');
  await p.click('#out .d-pic .zoom');
  const ph = await p.evaluate(() => [document.getElementById('phImg').src, document.getElementById('phLink').href]);
  ok(ph[0] === want[2] && ph[1] === want[2] + '?c=o', 'photo viewer: ' + ph.join(' '));
  return p;
});
await test('news about the drugs on the medication card', async () => {
  const p = await open('?view=search');
  const iso = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const c = await p.evaluate(async () => { await loadFda(); const a = nhiD.rows.filter((r) => r[N.price] > 0 && licOf(r)); const l = new Set(), out = []; a.forEach((r) => { const k = licOf(r)[F.licence]; if (!l.has(k) && !lastRecall(licOf(r)) && out.length < 4) { l.add(k); out.push([r[N.code], k]); } }); S.mcard = null; mcAdd(out.slice(0, 3).map((x) => x[0])); return out; });
  // last week: the first drug fell in price, the fourth (not on the card) too; three weeks ago: the second left the shortage list; long ago: the third
  const none = { added: [], up: [], down: [], delisted: [], relisted: [], rules: [], newShort: [], resolved: [], newRecalls: [] };
  const weeks = [{ from: iso(9), to: iso(2), ...none, down: [[c[0][0], 5, 4], [c[3][0], 9, 8]] }, { from: iso(28), to: iso(21), ...none, resolved: [c[1][1]], down: [[c[0][0], 6, 5]] }, { from: iso(90), to: iso(83), ...none, up: [[c[2][0], 1, 2]] }];
  await setWeeks(p, weeks);
  await p.goto(URL0, { waitUntil: 'load' }); await p.waitForSelector('#out .cnews', { timeout: 15000 });
  const li = await p.$$eval('#out .cnews .cn', (a) => a.map((x) => x.dataset.go + ' ' + x.innerText.replace(/\s+/g, ' ')));
  ok(li.length === 2 && li[0].startsWith(c[0][0]) && /調降.*\$6\.00 → \$4\.00/.test(li[0]) && li[1].startsWith(c[1][0]) && /恢復供應/.test(li[1]), 'news: ' + li.join(' | '));
  await p.click('#out [data-cnseen]');
  ok(!(await p.locator('#out .cnews').count()), 'still there after Got it');
  await p.goto(URL0 + '?view=card', { waitUntil: 'load' }); await p.waitForSelector('#vCard .mc-list li', { timeout: 15000 }); await p.waitForTimeout(800);
  ok(!(await p.locator('#vCard .cnews').count()), 'it came back');
  // one more drug with news: only that one shows, and a tap opens it
  await p.evaluate((k) => { mcAdd([k]); renderCard(); }, c[3][0]); await p.waitForSelector('#vCard .cnews .cn', { timeout: 10000 });
  ok(await p.locator('#vCard .cnews .cn').count() === 1, 'expected only the new one');
  await p.click('#vCard .cnews .cn'); await p.waitForSelector('#d-' + c[3][0], { timeout: 10000 });
  return p;
});

await test('nothing reimbursed has the name: delisted codes and licences are searched, and it says so', async () => {
  const page = await open();
  // a word that only the delisted list has
  const P = JSON.parse(readFileSync(join(FIX, 'nhi-paid.json'))), D = JSON.parse(readFileSync(join(FIX, 'nhi-rest.json')));
  const paid = JSON.stringify(P.rows).toLowerCase(), word = (JSON.stringify(D.rows.map((r) => r[D.cols.indexOf('en')])).toLowerCase().match(/[a-z]{6,}/g) || []).find((w) => !paid.includes(w));
  ok(word, 'the fixture has no such word');
  await type(page, word); await page.waitForTimeout(1500);
  const b = await page.$('.fix-note [data-scope=every]');   // a near miss was shown instead: the way on is a button
  if (b) { await b.click(); await page.waitForTimeout(1500); } else await page.waitForSelector('.fix-note.wide', { timeout: 15000 });
  ok((await page.$$('#out ul.res > li')).length > 0, 'nothing for ' + word);
  return page;
});

await test('phone: the filters stay on one line and the first drug is in sight', async () => {
  const page = await open('', true);
  await type(page, 'metformin'); await page.waitForTimeout(800);
  const st = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { s: r('#scope').top, f: r('#fSort').top, row: r('#out ul.res > li').top, wide: document.documentElement.scrollWidth > innerWidth, v: document.querySelector('.vmode button').getAttribute('aria-label') }; });
  ok(Math.abs(st.s - st.f) < 4 && !st.wide && st.v === '清單', 'layout: ' + JSON.stringify(st));
  ok(st.row < 812, 'the first drug is below the screen: ' + st.row);
  const pk = await page.evaluate(() => { const b = document.querySelector('.rxp'), r = b.getBoundingClientRect(); return [r.height, b.querySelectorAll('[data-pick]').length, b.scrollWidth > b.clientWidth]; });
  ok(pk[0] < 60 && pk[1] > 4 && pk[2], 'the strengths are not one row to swipe: ' + pk.join());
  await page.click('#views [data-view=card]'); await page.waitForSelector('#mcAddQ');
  ok((await page.$eval('#mcAddQ', (e) => e.getBoundingClientRect().height)) >= 44, 'the box for adding a medicine is too small to tap');
  return page;
});

await test('table and card views', async () => {
  const p = await open('?view=search');
  await type(p, 'metformin');
  await p.click('[data-rview="table"]'); ok(await p.locator('#out ul.res.tbl li[data-code]').count() > 0, 'no table rows');
  await p.click('[data-rview="cards"]'); ok(await p.locator('#out ul.res.cards li[data-code]').count() > 0, 'no cards');
  await p.click('[data-rview="list"]');
  return p;
});
await test('a full NHI code opens the drug with its key numbers and chart', async () => {
  const p = await open('?view=search');
  await type(p, 'AC57265100');
  await p.waitForSelector('#out .detail .kpis', { timeout: 10000 });
  ok(await p.locator('#out .detail .kpis .kv').count() === 1 && await p.locator('#out .detail .kpis .kg').count() === 1, 'the price tile is not whole');
  ok((await p.$$eval('#out .detail .tabs [data-tab]', (a) => a.map((x) => x.dataset.tab).filter((x) => x !== 'rules').join())) === 'sum,same,calc,price', 'the pages of a drug');
  // one page at a time, the price page with its chart and the same figures in a table
  ok(await p.locator('#out .detail .tabp').count() === 1 && await p.locator('#out .detail .tabp[data-panel="sum"]').count() === 1, 'more than one page is open');
  await p.click('#out .detail .tabs [data-tab="price"]');
  await p.waitForSelector('#out .detail .tl svg', { timeout: 10000 });
  ok(await p.locator('#out .detail .tabp').count() === 1 && !(await p.locator('#out .detail .d-ind').count()), 'the first page is still there');
  ok(await p.locator('#out .detail .tl table tbody tr').count() > 0, 'no table under the timeline');
  return p;
});
await test('what a quantity costs: with the dose for tablets, on its own for what lasts a while; the per-DDD box is gone', async () => {
  const p = await open('?q=AC57265100&code=AC57265100');
  await p.waitForSelector('#out .detail', { timeout: 10000 });
  await p.click('#out .detail [data-tab="calc"]');
  await p.fill('#out .rxc [data-rc="n"]', '2'); await p.fill('#out .rxc [data-rc="days"]', '30');
  const v = await p.evaluate(() => ({ say: document.querySelector('#out .rxc [data-rcout]').innerText, price: nhiD.byCode.get('AC57265100')[N.price], boxes: document.querySelectorAll('#out .detail .bx').length, ddd: document.querySelectorAll('[data-ddd]').length }));
  ok(v.say.replace(/,/g, '').includes('30 天約 $' + Math.round(v.price * 60)) && v.boxes === 1 && !v.ddd, 'the cost beside the dose: ' + JSON.stringify(v));
  const w = await p.evaluate(() => { const r = nhiD.byCode.get('AC57265100').slice(); r[N.form] = '軟膏劑'; r[N.strength] = '15 GM'; return [rxCosts(r), /data-cq/.test(tabHTML(r, 'calc'))]; }); ok(!w[0] && w[1], 'a drug that lasts a while has no cost box');
  return p;
});
await test('ingredient overview', async () => {
  const p = await open('?q=AC57265100&code=AC57265100');
  await p.waitForSelector('#out .detail .tabs', { timeout: 10000 }); await p.click('#out .detail [data-tab="same"]');
  await p.click('#out .detail [data-act="ing"]');
  await p.waitForSelector('#ingBody table tbody tr', { timeout: 15000 });
  ok(await p.evaluate(() => document.getElementById('ingDlg').open), 'dialog not open');
  return p;
});
await test('the spending report is gone: no button, and an old link to it opens the search', async () => {
  const p = await open('?view=spend');
  ok(await p.locator('#vSearch').isVisible() && !(await p.locator('[data-view="spend"]').count()) && await p.locator('#views [data-view]').count() === 5, 'something of it is left');
  return p;
});
await test('safety notice on colchicine', async () => {
  const p = await open('?q=A005225100&code=A005225100');
  await p.waitForSelector('#out .detail .banner.safe', { timeout: 10000 });
  return p;
});
await test('compare two drugs', async () => {
  const p = await open('?q=AC57265100&code=AC57265100');
  await p.waitForSelector('#out .detail [data-act="cmp"]', { timeout: 10000 });
  await p.click('#out .detail [data-act="cmp"]');
  await type(p, 'A036349100');
  await p.waitForSelector('#out .detail [data-act="cmp"]', { timeout: 10000 });
  await p.click('#out .detail [data-act="cmp"]');
  await p.click('#cmpGo');
  ok(await p.locator('#cmpBody tr').count() >= 10, 'comparison table too short');
  return p;
});
await test('filters show as removable chips', async () => {
  const p = await open('?view=search');
  await type(p, 'metformin');
  await p.click('#btnAdv');
  await p.fill('#aPmax', '1.6'); await p.waitForTimeout(400);
  ok(/1\.6/.test(await p.locator('#chips').innerText()), 'no chip for the price filter');
  await p.click('#chips [data-advk]'); await p.waitForTimeout(300);
  ok(!(await p.locator('#chips [data-advk]').count()), 'chip did not clear');
  return p;
});
await test('licences without an NHI code', async () => {
  const p = await open('?view=search');
  await p.selectOption('#scope', 'every');
  await type(p, 'finasteride');
  await p.waitForSelector('#out .lic-sec li[data-lic] .row', { timeout: 15000 });
  await p.locator('#out .lic-sec li[data-lic] .row').first().click();
  await p.waitForSelector('#out .detail[data-lic]', { timeout: 10000 });
  return p;
});
await test('pill finder', async () => {
  const p = await open('?view=pill');
  await p.waitForSelector('#vPill [data-pcol]', { timeout: 15000 });
  await p.waitForSelector('#pOut .empty-state, #pOut .res', { timeout: 15000 });
  await p.click('#vPill [data-pcol="白"]');
  await p.click('#vPill [data-pshape="橢圓形"]');
  await p.waitForSelector('#pOut .res li', { timeout: 10000 });
  return p;
});
await test('batch lookup', async () => {
  const p = await open('?view=batch');
  await p.waitForSelector('#bq', { timeout: 10000 });
  await p.fill('#bq', 'AC57265100\nA10BA02\nNOTREAL123');
  await p.click('#bGo');
  await p.waitForSelector('.batch-sum', { timeout: 15000 });
  ok(/找不到|not found/.test(await p.locator('.batch-sum').innerText()), 'no summary');
  ok(await p.locator('.batch-tbl tr.miss').count() === 1, 'expected one item not found');
  return p;
});
await test('batch lookup: lists as they are pasted', async () => {
  const p = await open('?view=batch'); await p.waitForSelector('#bq', { timeout: 10000 });
  const got = await p.evaluate(async () => {
    await Promise.all([loadAll(), loadFdaAll()]); await warm();
    const say = (t) => batchItems(t).map((e) => { const m = batchMatch(e); return m.kind + ':' + (m.rows.length + m.lic.length > 1 ? 'many' : m.rows.length ? m.rows[0][N.code] : '-') + (m.sig ? ':' + m.sig : ''); }).join(' ; ');
    return ['A0384981G0 1# QD x28', '1. AC57265100 1# BID PC x7', '(2) metformin 500 BID', 'AC57265100\t某某錠\t28', 'AC57265100、A0384981G0', '3) 威福錠 1# QD, 28', '- metformin', 'metformin 28', 'AC99999100 1# QD'].map(say);
  });
  const want = ['code:A0384981G0:1# QD x28', 'code:AC57265100:1# BID PC x7', 'name:many:BID', 'code:AC57265100', 'code:AC57265100 ; code:A0384981G0', 'name:many:1# QD 28', 'name:many', 'name:many', 'code:-'];
  want.forEach((w, i) => ok(got[i] === w, `line ${i + 1}: ${got[i]}, expected ${w}`));
  // the correction replaces the name and leaves the Sig
  await p.fill('#bq', '微福錠 1# QD x28'); await p.click('#bGo'); await p.waitForSelector('[data-bfix]', { timeout: 15000 });
  await p.click('[data-bfix="威福錠"]'); await p.waitForTimeout(500);
  ok(await p.inputValue('#bq') === '威福錠 1# QD x28', 'after the correction: ' + await p.inputValue('#bq'));
  return p;
});
await test('batch filters and the medication card', async () => {
  const p = await open('?view=batch');
  await p.waitForSelector('#bq', { timeout: 10000 });
  await p.fill('#bq', 'AC57265100\nA10BA02');
  await p.click('#bGo');
  await p.waitForSelector('#bfSt', { timeout: 15000 });
  await p.selectOption('#bfSt', 'paid');
  ok(/篩選後|after filtering/.test(await p.locator('#bfN').innerText()), 'no filtered count');
  await p.click('#bMc');
  await p.click('[data-view="card"]');
  await p.waitForSelector('#mcard .mc-b', { timeout: 15000 });
  ok(await p.locator('#mcard .mc-b').count() === 2, 'expected two drugs on the card');
  // one drug at a time: open the first and write its Sig
  await p.click('[data-mcopen="0"]');
  await p.waitForSelector('[data-mcuse="0"]');
  await p.fill('[data-mcuse="0"]', 'one a day');
  ok(/one a day/.test(await p.locator('#mcard').innerText()), 'the note did not reach the card');
  await p.fill('#mcSig-0', '1 QDAM + 2 QDPM PC x7');
  ok(await p.locator('[data-mcml="pc"][data-i="0"]').isChecked(), 'the Sig did not set the meal pick');
  ok(/早上 1 \S+、晚上 2 \S+（飯後） · 共 7 天/.test(await p.locator('#mcSigZh-0').innerText()), 'the Sig was not read out in words');
  await p.fill('#mcSig-0', '1 QDAM + 2 QDPM PC x7 STAT');
  ok(/STAT/.test(await p.locator('#mcSigZh-0 .mc-bad').innerText()), 'a word it does not know was not named');
  await p.fill('#mcSig-0', '1 QDAM + 2 QDPM PC x7');
  await p.fill('[data-mcf="pu"][data-i="0"]', '降血壓');
  await p.fill('[data-mcse="0"]', '可能頭暈');
  const use = await p.locator('#mcard .mc-b:first-child .c-use').innerText(), eff = await p.locator('#mcard .mc-b:first-child .c-eff').innerText(), pu = await p.locator('#mcard .mc-b:first-child .mc-inf li.pu').innerText();
  // the person's card is the Sig in words: 1 tab QDAM + 2 tab QDPM PC x 7d
  ok(/每天早上 1 \S+、晚上 2 \S+（飯後）/.test(use) && !/BID|QDAM/.test(use) && /共 7 天/.test(use), 'the how-to-take column is wrong: ' + use);
  ok(pu.trim() === '用途：降血壓' && /【注意】可能頭暈/.test(eff), 'purpose or side effects did not reach the card: ' + pu + eff);
  ok(/每天早上 1 \S+、晚上 2 \S+（飯後）/.test(await p.locator('#vCard .mc-list li[data-i="0"] .mc-sum').innerText()), 'the summary line did not follow');
  // the clinicians' card writes the same dosing as a Sig
  await p.click('[data-mcver="pro"]');
  await p.waitForSelector('#mcard.pro');
  const sig = await p.locator('#mcard .mc-b:first-child .c-use b.sig').innerText();
  ok(/QDAM \+ 2 \w+ QDPM PC x 7d$/.test(sig.trim()), 'the Sig is wrong: ' + sig);
  // one block per drug: the ingredient and strength first, then the English and the Chinese brand name
  ok(/\d ?(mg|MG)/.test(await p.locator('#mcard .mc-b:first-child .c-info > b').innerText()) && await p.locator('#mcard .mc-b:first-child .mc-inf li.en').count() === 1, 'the ingredient does not lead on the clinicians\' card');
  ok(await p.locator('#mcard .mc-b:first-child .mc-inf li.zh').count() === 1, 'the Chinese name is not under the English one');
  ok(/^Sig$/.test((await p.locator('#mcard .mc-b:first-child .c-use h4').innerText()).trim()), 'the Sig heading is not English');
  // a pick rewrites the Sig
  await p.check('[data-mcfq="Q8H"][data-i="0"]', { force: true });
  await p.waitForFunction(() => /Q8H/.test(document.querySelector('#mcard .mc-b:first-child .c-use')?.innerText || ''));
  ok(/^\S+ \S+ PO Q8H PC x 7d$/.test(await p.inputValue('#mcSig-0')), 'the pick did not rewrite the Sig: ' + await p.inputValue('#mcSig-0'));
  await p.click('[data-mcver="pub"]');
  await p.waitForSelector('#mcard.pub');
  ok(/每 8 小時/.test(await p.locator('#mcard .mc-b:first-child .c-use').innerText()), 'the pick did not reach the person\'s card');
  await p.click('[data-mcopen="1"]');
  await p.check('[data-mcprn][data-i="1"]', { force: true });
  await p.waitForSelector('[data-mcp="pi"][data-i="1"]');
  await p.fill('[data-mcp="pi"][data-i="1"]', '6');
  ok(/間隔至少 6 小時/.test(await p.locator('#mcard').innerText()), 'as-needed with an interval did not reach the card');
  const size = await p.evaluate(async () => { const c = await mcCanvas(); return [c.width, c.height]; });
  ok(size[0] === 1080 && size[1] > 400, 'the picture was not drawn');
  // the shorthand names which times, and keeps bedtime apart from the meal
  const sigs = await p.evaluate(() => {
    const b = { route: '口服', unit: '顆', qty: '1', meal: 'pc', days: '7', fm: 'day', wd: [], evN: '', evU: 'h', pi: '', pm: '' };
    const sg = (o) => { const u = { ...b, ...o }; return mcSig(u, mcSlots(u)); };
    return [sg({ sl: { m: '1', b: '1' } }), sg({ sl: { e: '1' } }), sg({ sl: { m: '1', n: '1', e: '1', b: '1' } }), sg({ sl: { m: '1', b: '2' } }), sg({ fm: 'week', wd: ['1', '4'], sl: { m: '1' } }), mcDefUnit('鼻用懸液劑')];
  });
  ok(sigs[0] === '1 tab PO QDAM PC & HS x 7d' && sigs[1] === '1 tab PO QDPM PC x 7d' && sigs[2] === '1 tab PO TID PC & HS x 7d' && sigs[3] === 'PO 1 tab QDAM PC + 2 tab HS x 7d' && sigs[4] === '1 tab PO BIW (Mon/Thu) AM PC x 7d' && sigs[5] === '噴', 'Sig: ' + sigs.join(' | '));
  // typed Sigs, the way they are written on prescriptions
  const typed = await p.evaluate(() => ['1# BID PC x28', '0.5 tab QD', 'Q6H PRN max 4', '1 gtt OU QID', '1 PO HS + 2 QAM', '1 tab QD fasting'].map((t) => { const it = { rt: '口服', un: '顆', n: '1', ...mcParseSig(t).p }, u = mcUseOf(it, '錠劑'); return mcSig(u, mcSlots(u)); }));
  ok(typed.join(' | ') === '1 tab PO BID PC x 28d | 1/2 tab PO QD | 1 tab PO Q6H PRN (max 4/day) | 1 gtt OU QID | PO 2 tab QDAM + 1 tab HS | 1 tab PO QD fasting', 'typed Sigs: ' + typed.join(' | '));
  const phone = await p.evaluate(async () => (await mcCanvas(true)).width);
  ok(phone === 900, 'the phone picture was not drawn');
  // Microsoft Print to PDF cuts whatever touches the edge of the text area: the QR code and the borders stay inside it, on A4 and Letter
  await p.evaluate(() => { window.print = () => { window.__printed = 1; }; mcPdf(); }); await p.waitForFunction(() => window.__printed, null, { timeout: 8000 }); await p.emulateMedia({ media: 'print' });
  const vp = p.viewportSize(), edge = [];
  for (const w of [703, 725]) { await p.setViewportSize({ width: w, height: 1000 }); edge.push(await p.evaluate(() => { const W = document.documentElement.clientWidth, c = document.querySelector('#mcPrint .mcard'), q = c.querySelector('.mc-qrc'), s = q && q.querySelector('svg');
    return [[...c.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > W - 3 || r.left < 3); }).length, !s || s.getBoundingClientRect().right <= q.getBoundingClientRect().right].join(); })); }
  await p.emulateMedia({ media: null }); await p.setViewportSize(vp); await p.evaluate(() => dispatchEvent(new Event('afterprint')));
  ok(edge.join('|') === '0,true|0,true' && !await p.$('#mcPrint'), 'the print reaches past the page: ' + edge.join('|'));
  const keys = await p.evaluate(() => [mcIngKeys('AMLODIPINE BESYLATE 5 MG').join(), mcIngKeys('ATORVASTATIN (CALCIUM) 20 MG').join(), mcIngKeys('AMLODIPINE 5 MG;VALSARTAN 80 MG').join()]);
  ok(keys[0] === 'AMLODIPINE' && keys[1] === 'ATORVASTATIN' && keys[2] === 'AMLODIPINE,VALSARTAN', 'ingredient keys: ' + keys.join(' | '));
  // how much in all, the last day, ears, and a bare number at the end taken as days
  const more = await p.evaluate(() => {
    const b = { route: '口服', unit: '顆', qty: '1', meal: '', days: '28', fm: 'day', wd: [], evN: '', evU: 'h', pi: '', pm: '' };
    const tot = (o) => { const u = { ...b, ...o }; const t = mcTotal(u, mcSlots(u), '2026-12-09'); return t ? t.n : '-'; };
    const sig = (t) => { const it = { rt: '口服', un: '顆', n: '1', ...mcParseSig(t).p }; const u = mcUseOf(it, '錠劑'); return mcSig(u, mcSlots(u)) + (mcParseSig(t).bad.length ? ' BAD' : ''); };
    return [tot({ sl: { m: '1', e: '2' } }), tot({ fm: 'every', evN: '8', evU: 'h' }), tot({ fm: 'every', evN: '2', evU: 'd' }), tot({ fm: 'week', wd: ['1', '4'], sl: { m: '1' } }), tot({ fm: 'prn', pm: '4' }), tot({ pr: true, sl: { b: '1' } }), tot({ fm: 'prn', pm: '4', tq: '20' }), tot({ fm: 'prn', pm: '4', tq: '20', days: '' }), tot({ qty: '適量', sl: { m: '適量' } }),
      mcEnd({ days: '28' }, '2026-12-09'), mcEnd({ fm: 'prn', days: '28' }, '2026-12-09') || 'no end', JSON.stringify(mcFat(['BC22890100', 0, 1, '1', '', '', '28', 'prn', '', '', '6', '4', '-', 'x', 'y', '1'])) === JSON.stringify({ c: 'BC22890100', rt: MC_ROUTE[0][0], un: MC_UNIT[1][0], n: '1', d: '28', fm: 'prn', pi: '6', pm: '4', pu: '', se: 'x', u: 'y', pr: '1' }) ? 'old link' : 'OLD LINK BROKEN', sig('1 tab QD 28'), sig('2 gtt AU TID'), sig('1 tab BID 1 2')];
  });
  ok(more.join(' | ') === '84 | 84 | 14 | 8 | - | - | 20 | 20 | - | 2027/1/5 | no end | old link | 1 tab PO QD x 28d | 2 gtt AU TID | 1 tab PO BID BAD', 'totals and Sig reading: ' + more.join(' | '));
  // the card travels in a link and comes back the same; a Sig after a code in Batch lookup stays with it
  const trip = await p.evaluate(async () => {
    const link = await mcLink(), back = await mcUnpack(link.split('#mc=')[1]);
    const strip = (xs) => JSON.stringify(xs.map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== '' && v != null && !(typeof v === 'object' && !Object.keys(v).length)).sort())));
    mc().tpl = 'list'; const styled = (await mcUnpack((await mcLink()).split('#mc=')[1])).tpl; mc().tpl = 'std';
    return [strip(back.items) === strip(mc().items) && styled === 'list', batchItems('BC22890100 1# BID PC x28\nAC58401100\t1 tab QD 28\nA, B').map((x) => x.s).join('|'), batchMatch('BC22890100 立普妥').sig || 'none'];
  });
  ok(trip[0] && trip[1] === 'BC22890100 1# BID PC x28|AC58401100 1 tab QD 28|A|B' && trip[2] === 'none', 'card link or batch Sig: ' + JSON.stringify(trip));
  // a removed drug and a cleared card both come back with Undo
  const undo = await p.evaluate(async () => {
    const before = mc().items.map((x) => x.c).join(','), tick = () => new Promise((r) => setTimeout(r, 100));
    document.querySelector('#vCard [data-mcdel="0"]').click(); await tick(); const one = mc().items.length;
    document.querySelector('#vCard [data-mcundo="1"]').click(); await tick(); const back1 = mc().items.map((x) => x.c).join(',') === before;
    document.getElementById('mcClear').click(); await tick(); const none = mc().items.length;
    document.querySelector('#vCard [data-mcundo="1"]').click(); await tick();
    return [one, back1, none, mc().items.map((x) => x.c).join(',') === before, /.png$/.test(mcFile(true))];
  });
  ok(JSON.stringify(undo) === JSON.stringify([undo[0], true, 0, true, true]) && undo[0] >= 0, 'undo: ' + JSON.stringify(undo));
  return p;
});
await test('medication card: adding from the card, the three styles and the page hint', async () => {
  const p = await open('?view=card');
  await p.waitForSelector('#mcAddQ', { timeout: 15000 });
  // a code typed on the card itself is offered and added
  await p.fill('#mcAddQ', 'AC57265100');
  await p.waitForSelector('#mcSug [data-mcpick="AC57265100"]', { timeout: 10000 });
  await p.press('#mcAddQ', 'Enter');
  await p.waitForSelector('#mcard .mc-b', { timeout: 10000 });
  await p.fill('#mcAddQ', 'A10BA02');
  await p.waitForSelector('#mcSug [data-mcpick]', { timeout: 10000 });
  await p.click('#mcSug [data-mcpick]:not([disabled])');
  await p.waitForFunction(() => document.querySelectorAll('#mcard .mc-b').length === 2);
  // each style draws its own blocks, on screen and as a picture
  const styles = await p.evaluate(async () => {
    const out = {};
    for (const [t, sel] of [['std', '.mc-b'], ['list', '.mc-ls tbody tr'], ['band', '.mc-bd']]) {
      mc().tpl = t; save(); await renderCard();
      const c = await mcCanvas(false), ph = await mcCanvas(true);
      out[t] = [document.querySelectorAll('#mcard ' + sel).length, document.getElementById('mcard').classList.contains('t-' + t), c.width, ph.width, c.height > 400];
    }
    mc().tpl = 'std'; save(); await renderCard();
    return out;
  });
  for (const [t, v] of Object.entries(styles)) ok(JSON.stringify(v) === JSON.stringify([2, true, 1080, 900, true]), `style ${t}: ${JSON.stringify(v)}`);
  // the footer names the data and says something different on each version; the date is not repeated there
  const foot = await p.evaluate(async () => {
    const pub = document.querySelector('#mcard .mc-foot').innerText;
    mc().ver = 'pro'; save(); await renderCard();
    const pro = document.querySelector('#mcard .mc-foot').innerText; mc().ver = 'pub'; save(); await renderCard();
    return [pub, pro];
  });
  ok(foot[0] !== foot[1] && !/製表|Made /.test(foot[0]) && /台灣藥品速查|Taiwan drug lookup/.test(foot[0]), 'card footer: ' + JSON.stringify(foot));
  // a long card in the framed style suggests the compact list, and the button switches to it
  const fit = await p.evaluate(() => [mcLong(5), mcLong(6), (mc().tpl = 'list', mcLong(40)), (mc().tpl = 'std', true)]);
  ok(JSON.stringify(fit) === '[false,true,false,true]', 'page hint: ' + JSON.stringify(fit));
  return p;
});

await test('medication card: nothing is guessed, and what is open is said', async () => {
  const p = await open('?view=card');
  await p.waitForSelector('#mcAddQ', { timeout: 15000 });
  const r = await p.evaluate(async () => {
    await loadAll(); await loadExtra(); const pick = (atc, form) => nhiD.rows.find((x) => x[N.atc] === atc && form.test(x[N.form] || '')), a = pick('C08CA01', /錠/) || nhiD.rows.find((x) => /錠/.test(x[N.form])), out = {};
    const say = (t, form = '錠劑') => { const it = { rt: '口服', un: mcDefUnit(form), n: '1', ...mcParseSig(t, form).p }, u = mcUseOf(it, form), st = mcSlots(u), w = mcSigWords(u, st); return [w.main, mcLimit(u), mcSig(u, st)].filter(Boolean).join('/'); };
    out.say = ['1# HS PRN', '1# TID PRN', '6# QW', '1# QW1', '1# BIW', '1# QOD'].map((t) => say(t)); out.cap = say('1# BID', '膠囊劑');
    out.blank = (() => { const u = mcUseOf({ c: 'x', rt: '口服', un: '顆', n: '1' }, '錠劑'); return mcBlank(u, mcSlots(u)); })();
    mc().items = []; mc().date = ''; mc().ver = 'pub'; mcAdd([a[N.code]]); out.date = mc().date === todayISO(); save(); mcOpen = -1; await renderCard();
    out.use = document.querySelector('#mcard .c-use').innerText; out.chk = document.querySelector('#vCard .mc-chk').innerText;
    // a tablet of methotrexate every day, then once a week without its day, then on Mondays
    const row = (it) => mcRow({ c: a[N.code], rt: '口服', un: '顆', n: '6', ...it }), keep = a[N.atc]; a[N.atc] = 'L04AX03';
    out.mtx = row({ fm: 'day', sl: { m: '6' } }).al.join(); out.wk = row(mcParseSig('6# QW', '錠劑').p).al.join(); out.mon = row(mcParseSig('6# QW1', '錠劑').p).al.join(); out.ask = row({}).ask; a[N.atc] = keep;
    out.auto = [rxFor('A10BA02').auto, rxFor('L04AX03').auto, rxFor('N06AB06').auto, rxFor('J04AC01').auto];
    out.again = ['6# QW1 AM', '6 tab PO QW (Mon) AM', '1# BIW HS', '1# W135 AM PC', 'PO QW (Wed) 1 tab AM + 2 tab HS', '1# HS PRN', '1# TIDPC PRN', '1# Q8H PRN'].map((t) => { const one = (x) => { const it = { rt: '口服', un: '顆', n: '1', ...mcParseSig(x, '錠劑').p }, u = mcUseOf(it, '錠劑'); return mcSig(u, mcSlots(u)); }, a = one(t); return [a, one(a)]; });
    out.miss = RX_FOR.flatMap((x) => x.slice(2)).filter((v) => !RX_PU[v] && !MC_PURPOSE.some((m) => m[0] === v));
    // over the card: what has a time stands under it, the rest under Other
    mc().items = [{ c: a[N.code], rt: '口服', un: '顆', n: '1', fm: 'day', sl: { m: '1' } }, { c: a[N.code], rt: '口服', un: '顆', n: '1' }]; await renderCard(); out.tm = [...document.querySelectorAll('#mcard .mc-tm > div')].map((d) => d.querySelectorAll('li').length).join();
    return out;
  });
  ok(r.say.join(' | ') === '需要時，睡前 1 顆/1 tab PO HS PRN | 需要時，每次 1 顆/每天最多 3 次/1 tab PO TID PRN | 每週 1 次，每次 6 顆/6 tab PO QW | 每週一，每次 1 顆/1 tab PO QW (Mon) | 每週 2 次，每次 1 顆/1 tab PO BIW | 隔天 1 次，每次 1 顆/1 tab PO QOD', 'the words: ' + r.say.join(' | '));
  ok(/粒/.test(r.cap) && /cap/.test(r.cap), 'a capsule: ' + r.cap);
  ok(r.blank && /用法還沒填，請照藥袋/.test(r.use) && /還沒填/.test(r.chk) && r.date, 'a drug without dosing: ' + JSON.stringify([r.blank, r.use, r.chk, r.date]));
  ok(/多半一週只吃一次/.test(r.mtx) && /星期＿＿/.test(r.wk) && /不要每天吃/.test(r.wk) && !/星期＿＿|多半/.test(r.mon) && r.ask, 'weekly: ' + JSON.stringify([r.mtx, r.wk, r.mon, r.ask]));
  ok(r.auto.join() === '降血糖,,,' && !r.miss.length, 'purposes: ' + JSON.stringify([r.auto, r.miss]));
  ok(r.again.every(([a, b]) => a === b) && !r.again.slice(0, 5).some(([a]) => /QD/.test(a)) && r.again[0][0] === '6 tab PO QW (Mon) AM', 'read back: ' + JSON.stringify(r.again));
  ok(r.tm === '1,0,0,0,1', 'the timetable: ' + r.tm);
  return p;
});

await test('phone: the card editor folds rare picks behind More, and the compact list stacks', async () => {
  const p = await open('?view=card', true);
  await p.waitForSelector('#mcAddQ', { timeout: 15000 });
  await p.evaluate(async () => { mc().items = [{ c: 'AC57265100' }]; save(); await renderCard(); });
  await p.click('[data-mcopen="0"]');
  await p.waitForSelector('[data-mcmo="fp"]');
  const seen = () => p.evaluate(() => [...document.querySelectorAll('#vCard [data-mcrow="fp"] label.mc-chip')].filter((e) => e.offsetParent).length);
  const before = await seen();
  await p.click('[data-mcmo="fp"]');
  const after = await seen();
  // the person's card picks times of day on a row of their own; here is every other frequency, and "only when needed"
  ok(before < after && after === await p.evaluate(() => MC_FQ.filter((a) => a[2].fm !== 'day').length + 1), `More: ${before} then ${after}`);
  // a rare pick, once chosen, stays in sight with the row folded again
  await p.check('[data-mcfq="Q8H"][data-i="0"]', { force: true });
  await p.waitForFunction(() => /每 8 小時/.test(document.getElementById('mcSigZh-0')?.innerText || ''));
  await p.click('[data-mcmo="fp"]');
  ok(await p.evaluate(() => !!document.querySelector('[data-mcfq="Q8H"][data-i="0"]').closest('label').offsetParent), 'the chosen rare pick was hidden');
  // the compact list on a narrow card: no header row, one block per drug
  await p.evaluate(async () => { mc().tpl = 'list'; save(); await renderCard(); });
  await p.click('[data-mcpane="pv"]');
  const list = await p.evaluate(async () => { const t = document.querySelector('#mcard .mc-ls'); return [getComputedStyle(t.querySelector('thead')).display, getComputedStyle(t.querySelector('tbody tr')).display, document.documentElement.scrollWidth <= innerWidth]; });
  ok(JSON.stringify(list) === '["none","grid",true]', 'narrow list: ' + JSON.stringify(list));
  return p;
});

await test('medication card in English, and links in the older format', async () => {
  const p = await open('?view=card', false, 'en-US');
  await p.waitForSelector('#mcAddQ', { timeout: 15000 });
  await p.evaluate(async () => { mc().items = [{ c: 'AC57265100' }, { c: 'BC22890100' }]; save(); await renderCard(); });
  const en = await p.evaluate(async () => {
    const out = [];
    for (const ver of ['pub', 'pro']) for (const tpl of ['std', 'list', 'band']) {
      mc().ver = ver; mc().tpl = tpl; save(); await renderCard();
      const card = document.getElementById('mcard'), w = mcRow(mc().items[0]);
      out.push([ver + '-' + tpl, !!w.en && card.innerText.includes(w.en) && card.innerText.includes(w.name), /[一-鿿]/.test(card.querySelector('.mc-top').innerText + card.querySelector('.mc-foot').innerText)]);
    }
    return out;
  });
  ok(en.every(([, both, zh]) => both && !zh), 'English card: ' + JSON.stringify(en));
  // a card shared before the shorter links still opens the same
  const old = await p.evaluate(async () => {
    const raw = new TextEncoder().encode(JSON.stringify({ t: 'x', d: '2026-12-01', v: 'pro', s: 'list', i: [{ c: 'AC57265100', rt: '口服', un: '顆', n: '1', d: '7', fm: 'day', sl: { m: '1' } }] }));
    const z = await mcUnpack('z' + b64u(await mcPipe(raw, new CompressionStream('deflate-raw')))), j = await mcUnpack('j' + b64u(raw));
    return [z.ver, z.tpl, z.items[0].sl.m, JSON.stringify(z) === JSON.stringify(j)];
  });
  ok(JSON.stringify(old) === '["pro","list","1",true]', 'older link: ' + JSON.stringify(old));
  return p;
});

await test('a drug in short supply lists what else there is; the shortage page puts the list first', async () => {
  const p = await open('?view=search');
  // two colchicine licences are made short: the open one must not be offered, nor the other
  const c = await p.evaluate(async () => {
    await Promise.all([loadAll(), loadFdaAll(), loadAlerts(), loadAlertIdx()]);
    const g = new Map(); nhiD.rows.forEach((r) => { if (r[N.price] > 0 && /COLCHICINE/.test(r[N.ingredient]) && licOf(r)) { const a = g.get(r[N.group]) || []; a.push(r); g.set(r[N.group], a); } });
    const rs = [...g.values()].sort((a, b) => b.length - a.length)[0], ls = [...new Set(rs.map((r) => licOf(r)[F.licence]))];
    ls.slice(0, 2).forEach((l) => { alertIdx.short.add(l); alertsD.short[l] = ['2026-12-01', '測試錠 ' + l, '原料延遲，預計一個月後恢復。', 1]; });
    goCode(rs[0][N.code]); return { code: rs[0][N.code], left: ls.length - 2, bad: rs.filter((r) => ls.slice(0, 2).includes(licOf(r)[F.licence])).map((r) => r[N.code]), l: ls[0] };
  });
  await p.waitForSelector('.detail .kin .same [data-go]', { timeout: 10000 });
  const kin = await p.$$eval('.detail .kin [data-go]', (a) => a.map((x) => x.dataset.go));
  ok(kin.length === Math.min(5, c.left) && !kin.some((k) => c.bad.includes(k)), 'the others in the group: ' + kin.join(' '));
  ok(new RegExp('\\b' + c.left + ' 種').test(await p.innerText('.detail .kin h3')) && /醫師或藥師判斷/.test(await p.innerText('.detail .kin')), 'no count, or no word that it is not a recommendation');
  await p.evaluate(() => setView('alerts')); await p.waitForSelector('#aList li', { timeout: 15000 });
  ok(await p.evaluate(() => !!(document.getElementById('aList').compareDocumentPosition(document.querySelector('.al-ch')) & 4) && document.querySelector('.al-ch').open), 'the charts come before the list, or are folded on a wide screen');
  await p.evaluate(() => { document.querySelector('.al-ch').dataset.same = '1'; });
  await p.click('#aq'); await p.keyboard.type('colchicine'); await p.waitForTimeout(400);
  ok(await p.locator('#aList li').count() === 2 && await p.evaluate(() => document.activeElement.id === 'aq' && !!document.querySelector('.al-ch[data-same]')), 'the search by ingredient, or the whole page was drawn again');
  await p.click('#aList [data-kin] summary'); await p.waitForSelector('#aList .kin [data-go]', { timeout: 10000 });
  await p.fill('#aq', ''); await p.waitForTimeout(300); await p.selectOption('#alAtc', 'M'); await p.waitForTimeout(400);
  ok(await p.locator('#aList li').count() === 2 && !(await p.locator('#vAlerts select:not(.dd-n)').count()), 'the ATC menu');
  await p.click('#aList .kin [data-go]').catch(() => {}); return p;
});
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
await test('an announced price waits for its day, and one whose day has come is used', async () => {
  const codes = [], p = await open('?view=search', false, LOCALE, { swap: { 'nhi-paid.json': (d) => {
    const c = Object.fromEntries(d.cols.map((k, i) => [k, i])); d.cols.push('next'); const rs = d.rows.filter((r) => r[c.price] > 0).slice(0, 4);
    d.rows.forEach((r) => r.push('')); const nx = d.cols.length - 1; rs.forEach((r) => codes.push(r[c.code]));
    rs[0][nx] = day(60) + ':7.77'; rs[1][nx] = day(-1) + ':8.88'; rs[2][nx] = day(60) + ':0'; rs[3][c.priceSince] = day(60); return d; } } });
  const v = await p.evaluate((cs) => cs.map((c) => { const r = nhiD.byCode.get(c); return [r[N.price], r[N.next] || '', nextText(r)]; }), codes);
  ok(v[0][0] !== 7.77 && /起改為 \$7\.77/.test(v[0][2]) && v[1][0] === 8.88 && !v[1][2] && v[2][0] > 0 && /起取消給付/.test(v[2][2]), 'prices: ' + JSON.stringify(v));
  await p.evaluate((c) => goCode(c), codes[0]); await p.waitForSelector('.detail .k-next'); ok(/7\.77/.test(await p.innerText('.detail .k-next')), 'not shown on the drug');
  await p.evaluate((c) => goCode(c), codes[3]); await p.waitForSelector('#d-' + codes[3]); ok(/公告的支付價.*才生效/s.test(await p.innerText('.detail .kpis')), 'a price not yet in effect looks like the current one');
  return p;
});
await test('a delisted item with an announced price comes in the first file: left out until its day, listed from then on, never twice', async () => {
  const load = (d, f) => JSON.parse(readFileSync(join(d, f + '.json'))), P = load(FIX, 'nhi-paid'), D = load(FIX, 'nhi-rest'), H = load(FIX, 'hist'), fp = load(FIX, 'fda-paid'), fr = load(FIX, 'fda-rest');
  const c = Object.fromEntries(P.cols.map((k, i) => [k, i])), lic = fp.cols.indexOf('licId'), has = (d, id) => d.rows.some((x) => x[lic] === id), twin = (r) => [...P.rows, ...D.rows].some((x) => x !== r && x[c.code].slice(0, 8) === r[c.code].slice(0, 8));
  // delisted, no other pack of it, and its licence is not among those of the reimbursed items
  const it = D.rows.find((r) => /METFORMIN/i.test(r[c.ingredient]) && /:0$/.test(H.hist[r[c.code]] || '') && r[c.priceSince] < day(-30) && has(fr, r[c.licId]) && !twin(r));
  ok(it, 'the fixture has no such item');
  const code = it[c.code], dir = mkdtempSync(join(tmpdir(), 'tw-drugs-test-')); let paid, rest, licPaid, meta;
  try {
    // last week's data, with a price announced for the item: the build then works from these files
    for (const f of ['meta', 'nhi-paid', 'nhi-rest']) copyFileSync(join(FIX, f + '.json'), join(dir, f + '.json'));
    H.hist[code] += ';' + day(5).replace(/-/g, '') + ':9.99'; writeFileSync(join(dir, 'hist.json'), JSON.stringify(H));
    writeFileSync(join(dir, 'fda.json'), JSON.stringify({ ...fp, rows: [...fp.rows, ...fr.rows] }));
    const b = spawnSync(process.execPath, [BUILD, join(dir, 'nhi-paid.json'), join(dir, 'fda.json'), join(dir, 'out')], { encoding: 'utf8' }); ok(b.status === 0, 'the build stopped: ' + b.stderr);
    [paid, rest, licPaid, meta] = ['nhi-paid', 'nhi-rest', 'fda-paid', 'meta'].map((f) => load(join(dir, 'out'), f));
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const n = Object.fromEntries(paid.cols.map((k, i) => [k, i])), mine = paid.rows.find((r) => r[n.code] === code);
  ok(mine && !(mine[n.price] > 0) && mine[n.next] === day(5) + ':9.99', 'not in the first file: ' + JSON.stringify(mine));
  ok(!rest.rows.some((r) => r[n.code] === code) && paid.rows.length + rest.rows.length === P.rows.length + D.rows.length, 'an item is in both files, or in neither');
  ok(has(licPaid, it[c.licId]), 'its licence is not in the first licence file');
  ok(meta.counts.nhiPaid === paid.rows.filter((r) => r[n.price] > 0).length && meta.counts.nhiPaid < paid.rows.length, 'counted as reimbursed: ' + meta.counts.nhiPaid);
  // what a normal search lists while the second file has not been asked for
  const look = (p) => p.evaluate((x) => { const l = last.rows.filter((r) => r[N.code] === x); return { done: nhiD.complete, n: l.length, price: l[0] && l[0][N.price], all: last.rows.length, paid: last.rows.filter((r) => r[N.price] > 0).length }; }, code);
  let p = await open('?view=search', false, LOCALE, { swap: { 'nhi-paid.json': () => paid, 'nhi-rest.json': () => rest } });
  await type(p, 'metformin'); let v = await look(p);
  ok(!v.done && v.n === 0 && v.all > 10 && v.paid === v.all, 'before its day: ' + JSON.stringify(v));
  ok(p.errs.length === 0, p.errs.join('; ')); await p.context().close();
  // its day has come since the build; the second file is an older one that still has the item, as delisted
  mine[n.next] = day(-1) + ':9.99';
  p = await open('?view=search', false, LOCALE, { swap: { 'nhi-paid.json': () => paid, 'nhi-rest.json': () => D } });
  await type(p, 'metformin'); v = await look(p);
  ok(!v.done && v.n === 1 && v.price === 9.99, 'from its day on: ' + JSON.stringify(v));
  const w = await p.evaluate(async (x) => { await loadAll(); return { done: nhiD.complete, n: nhiD.rows.filter((r) => r[N.code] === x).length, price: nhiD.byCode.get(x)[N.price], rows: nhiD.rows.length, codes: nhiD.byCode.size }; }, code);
  ok(w.done && w.n === 1 && w.price === 9.99 && w.rows === w.codes, 'with every item loaded: ' + JSON.stringify(w));
  return p;
});
await test('a shortage says whether it ends, and names the alternatives of the notice', async () => {
  let ls = [], alt = null;
  const y = new Date().getFullYear(), paid = JSON.parse(readFileSync(join(FIX, 'nhi-paid.json'))), fda = JSON.parse(readFileSync(join(FIX, 'fda-paid.json')));
  { const li = paid.cols.indexOf('licId'), F1 = Object.fromEntries(fda.cols.map((k, i) => [k, i])), withCode = fda.rows.filter((r) => !r[F1.status] && /字第0\d{5}號/.test(r[F1.licence])); ls = withCode.slice(0, 3).map((r) => r[F1.licence]); alt = withCode.slice(3).map((r) => r[F1.licence]).find((l) => l.replace(/\D/g, '')); ok(li >= 0 && alt, 'the fixture has too few licences'); }
  const p = await open('?view=alerts', false, LOCALE, { swap: {
    'alerts.json': (d) => ({ ...d, short: { [ls[0]]: ['2026-12-01', '甲錠', '1.藥廠表示本品項已停止供應。', 1], [ls[1]]: ['2026-11-01', '乙錠', `1.因原料問題，預計${y - 1911 - 1}年3月恢復供應。`, 1], [ls[2]]: ['2026-10-01', '丙錠', `1.因原料問題，預計${y - 1911 + 1}年第二季恢復供應。 2.建議以同成分藥品替代，如：某錠 (${alt})。`, 1] } }),
    'alerts-index.json': (d) => ({ ...d, short: ls }) } });
  await p.waitForSelector('#aList li', { timeout: 15000 }); const t = (await p.locator('#aList li .t').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok(t.length === 3 && /廠商停止供應/.test(t[0]) && /已過/.test(t[1]) && /預計 \d+ 年第 2 季恢復/.test(t[2]), 'tags: ' + t.join(' | '));
  await p.selectOption('#alSup', 'late'); await p.waitForTimeout(300); ok(await p.locator('#aList li').count() === 1 && /乙錠/.test(await p.innerText('#aList')), 'the supply menu'); await p.selectOption('#alSup', '');
  const named = await p.evaluate((l) => { const f = licIdx().byNo.get(l), a = altsHTML(f); return [namedAlts(f).map((g) => g[F.licence]), /公告提到的替代藥/.test(a.html)]; }, ls[2]);
  ok(named[0].length === 1 && named[0][0] === alt && named[1], 'alternatives: ' + JSON.stringify(named));
  // off the list is "back" only when the TFDA has a newer recovery notice
  const left = await p.evaluate(() => { const w = (t) => ({ from: '2026-12-01', left: { x: ['2026-12-01', 'x', t] } }), a = [leftHow('x', w('藥廠表示已停止供應')).k, leftHow('x', w('預計本月恢復供應')).k]; alertsD.recovered.x = ['2026-12-20', 'x', '已恢復供應']; return a.concat(leftHow('x', w('預計本月恢復供應')).k).join(); });
  ok(left === 'stop,gone,back', 'leaving the list: ' + left);
  return p;
});
await test('foreign names, abbreviations and everyday words; an English name is only put right when that is safe', async () => {
  const p = await open('?view=search'), said = async (q) => { await type(p, q); await p.waitForTimeout(500); return (await p.locator('#out .fix-note, #out .empty-state').allInnerTexts()).join(' ').replace(/\s+/g, ' '); };
  const all = (re) => p.evaluate((s) => last.rows.length > 0 && last.rows.every((r) => new RegExp(s, 'i').test(r[N.ingredient])), re.source);
  ok(/國外的商品名.*dapagliflozin/.test(await said('Farxiga')) && await all(/dapagliflozin/), 'Farxiga'); ok(/動暈症/.test(await said('暈車藥')) && await all(/dimenhydrinate/), '暈車藥');
  const c = await said('Claritin'); ok(/loratadine/.test(c) && !(await p.locator('#out li[data-code]').count()), 'Claritin: ' + c);
  ok(/metformin/.test(await said('metformine')) && await all(/metformin/), 'metformine');
  const w = await p.evaluate(() => { const v = vocabulary(); return v.words.map((x) => x[0]).filter((x) => /^[a-z]{7,}$/.test(x) && !v.ing.has(x)).map((x) => x.slice(0, 3) + (x[3] === 'q' ? 'z' : 'q') + x.slice(4)).map((x) => fuzzyFix(x)).filter(Boolean).filter((x) => x.sure && !v.ing.has(x.pairs[0][1])).length; });
  ok(w === 0, 'a brand name was put right without asking'); ok(await p.evaluate(() => ['tmp-smx', 't-pa', 'ntg', 'mmf', '6-mp', 'epo', 'ismn'].every((t) => plan([t])[0].c)), 'an abbreviation is not known');
  return p;
});
await test('pill finder: either side first, look-alike letters, and which condition to drop', async () => {
  const p = await open('?view=pill'); await p.waitForSelector('#vPill [data-pcol]', { timeout: 15000 }); await p.waitForSelector('#pOut .empty-state', { timeout: 15000 });
  const m = await p.evaluate(() => { const I = pillIndex().items, x = I.find((i) => i.sides[0].length > 1 && i.sides[1].length > 1 && i.sides[0] !== i.sides[1]) || null, o = I.find((i) => /[0O]/.test(i.sides[0])); const at = (q, i) => pillSearch({ ...PILL_DEF, mark: q }).includes(i); return { two: x ? at(x.sides[1] + ' ' + x.sides[0], x) : true, o: o ? at(o.sides[0].replace(/[0O]/g, (c) => (c === '0' ? 'O' : '0')), o) : true, mark: I.find((i) => i.mark.length > 2 && !i.col.includes('紫')).mark, none: pillSearch({ ...PILL_DEF, mark: 'QQXXQQ' }).length }; });
  ok(m.two && m.o && !m.none, 'imprints: ' + JSON.stringify(m));
  await p.fill('#pMark', m.mark); await p.waitForSelector('#pOut .res li', { timeout: 10000 }); await p.click('#vPill [data-pcol="紫"]'); await p.waitForSelector('#pOut [data-pdrop="col"]', { timeout: 10000 });
  await p.click('#pOut [data-pdrop="col"]'); await p.waitForSelector('#pOut .res li', { timeout: 10000 }); ok(await p.locator('#vPill [data-pcol][aria-pressed="true"]').count() === 0 && await p.inputValue('#pMark') === m.mark, 'the colour stayed, or the letters went');
  return p;
});
await test('rule texts: searched in full, the latest passages shaded, typing not cut off', async () => {
  const p = await open('?view=rules'); await p.waitForSelector('#rvList .al-n', { timeout: 15000 });
  const s = await p.evaluate(() => { const t = '1.1.甲藥（114/1/1、115/8/1）\n  1.限成人。(114/1/1)\n  2.需事前審查。(114/1/1、115/8/1)3.其他。', n = ruleNew(t, '1.1._20260801.pdf'), o = ruleNew(t, '1.1._20261201.pdf'); return [n.spans.map(([a, b]) => t.slice(a, b)), n.date, /沒有標出/.test(o.say), ruleHead('附表\n「藥品給付規定」修訂對照表\n1.3.6.Modafinil(如 Provigil) 1.3.6.Modafinil', '1.3.6._20230301.pdf').title, wordsRe(['類風濕性關節炎']).test('類風 濕關節炎')]; });
  ok(JSON.stringify(s) === JSON.stringify([['2.需事前審查。(114/1/1、115/8/1)'], '2026-08-01', true, 'Modafinil(如 Provigil)', true]), 'passages: ' + JSON.stringify(s));
  const word = await p.evaluate(() => { const e = ruleIndex().list.find((x) => x.text.length > x.from + 40), m = /[\u4e00-\u9fff]{4}/.exec(e.text.slice(e.from)); return [m[0], e.c]; });
  await p.evaluate(() => { document.getElementById('rq').dataset.same = '1'; }); await p.click('#rq'); await p.keyboard.type(word[0]); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.activeElement.id === 'rq' && document.activeElement.dataset.same === '1'), 'the box was drawn again while typing');
  ok((await p.$$eval('#rvList .rv', (a) => a.map((x) => x.dataset.c))).includes(word[1]) && await p.locator('#rvList .rv-s mark').count() > 0, 'not found, or no words around it: ' + word.join(' '));
  await p.locator('#rvList .rv summary').first().click(); await p.waitForSelector('#rvList .rv[open] .txt mark', { timeout: 5000 });
  return p;
});
await test('the open drug on a small laptop: its text shows, a tab starts under the bars and stays there', async () => {
  const p = await open('?q=AC57265100&code=AC57265100', false, LOCALE, { size: { width: 1366, height: 657 } }); await p.waitForSelector('.detail .tabs'); await p.waitForTimeout(1500);
  const see = () => p.evaluate(() => { const d = document.querySelector('.detail'), t = d.querySelector('.tabs').getBoundingClientRect(), q = d.querySelector('.tabp').getBoundingClientRect(); return [Math.round(d.getBoundingClientRect().bottom - t.bottom), Math.round(q.top - t.bottom)]; });
  const a = await see(); ok(a[0] >= 120, 'only ' + a[0] + ' px of the drug show');
  await p.click('.detail .tabs [data-tab="price"]'); await p.waitForTimeout(400); const b = await see(); await p.evaluate(() => render()); const c = await see();
  ok(b[0] > 300 && Math.abs(b[1]) <= 2 && Math.abs(c[1] - b[1]) <= 2, 'after a tab: ' + JSON.stringify([b, c]));
  return p;
});
await test('phones: a shared link opens the drug, another one opens from it, Back closes it, and no web font for Chinese', async () => {
  const p = await open('?q=AC57265100&code=AC57265100', true); await p.waitForTimeout(1500); const now = () => p.$$eval('.detail', (a) => a.map((x) => x.dataset.code).join());
  ok(await now() === 'AC57265100', 'open: ' + await now()); const to = await p.evaluate(() => nhiD.rows.find((r) => r[N.price] > 0 && r[N.code] !== 'AC57265100')[N.code]);
  await p.evaluate((c) => goCode(c), to); await p.waitForTimeout(900); ok(await now() === to, 'the second: ' + await now());
  await p.goBack(); await p.waitForTimeout(700); ok(await now() === '', 'still open after Back: ' + await now());
  const fonts = (q) => q.evaluate(() => performance.getEntriesByType('resource').map((x) => x.name).filter((x) => /Noto\+Sans\+TC/.test(x)).length); ok(await fonts(p) === 0, 'the web font was loaded');
  return p;
});
await test('the number on the news tab is the latest week, until it is seen', async () => {
  const p = await open('?view=search'), iso = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const none = { added: [], up: [], down: [], delisted: [], relisted: [], rules: [], newShort: [], resolved: [], newRecalls: [] };
  await setWeeks(p, [{ from: iso(9), to: iso(2), ...none, down: [['AC57265100', 5, 4]], resolved: ['a', 'b'] }]);
  await p.goto(URL0, { waitUntil: 'load' }); await p.waitForFunction(() => document.getElementById('nAlerts').textContent === '3', null, { timeout: 10000 });
  await p.click('#views [data-view="news"]'); await p.waitForSelector('#vChanges .cards', { timeout: 15000 });
  ok(await p.textContent('#nAlerts') === '', 'the number stayed'); await p.goto(URL0, { waitUntil: 'load' }); await p.waitForTimeout(2500);
  ok(await p.textContent('#nAlerts') === '', 'the number came back');
  return p;
});
await test('watched drugs: the star, the first page, their news and the list', async () => {
  const p = await open('?view=search'), iso = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const c = await p.evaluate(async () => { await loadAll(); const a = nhiD.rows.filter((r) => r[N.price] > 0 && r[N.ruleFiles]); return { a: a[0][N.code], rule: a[0][N.ruleFiles].split(',')[0], off: nhiD.rows.find((r) => !(r[N.price] > 0))[N.code] }; });
  await p.evaluate((k) => goCode(k), c.a); await p.waitForSelector('.detail [data-act="watch"]'); await p.click('.detail [data-act="watch"]');
  ok(await p.getAttribute('.detail [data-act="watch"]', 'aria-pressed') === 'true' && await p.evaluate(() => JSON.parse(JSON.stringify(S.watch)).length) === 1, 'the star was not set');
  await p.evaluate((k) => watchToggle(k), c.off);
  const none = { added: [], up: [], down: [], delisted: [], relisted: [], rules: [], newShort: [], resolved: [], newRecalls: [] };
  await setWeeks(p, [{ from: iso(9), to: iso(2), ...none, rules: [c.rule] }]);
  await p.goto(URL0, { waitUntil: 'load' }); await p.waitForSelector('#out .watch .rc', { timeout: 15000 }); await p.waitForSelector('#out .cnews .cn', { timeout: 15000 });
  await p.waitForFunction(() => document.querySelectorAll('#out .watch .rc').length === 2, null, { timeout: 15000 });
  ok(/關注/.test(await p.innerText('#out .cnews header')) && /規定修訂/.test(await p.innerText('#out .cnews .cn')), 'the revised rule is not in the news');
  // the medication card has news of its own drugs only
  ok(await p.evaluate(() => cardNews(true).length) === 0, 'watched drugs are on the card page');
  await p.click('#out [data-watchall]'); await p.waitForFunction(() => last.rows.length === 2, null, { timeout: 10000 });
  ok(/關注的藥/.test(await p.innerText('#chips')), 'no condition shown'); await p.click('#chips [data-chip]'); await p.waitForTimeout(300);
  await p.evaluate((k) => goCode(k), c.a); await p.waitForSelector('.detail [data-act="watch"][aria-pressed="true"]'); await p.click('.detail [data-act="watch"]');
  ok(await p.evaluate(() => S.watch.length) === 1, 'the star was not taken off');
  return p;
});
await test('news views and help', async () => {
  const p = await open('?view=alerts');
  ok(!(await p.locator('#newsBar').isHidden()), 'news bar hidden');
  await p.click('#newsBar [data-view="changes"]');
  await p.click('#btnHelp');
  ok(await p.evaluate(() => document.getElementById('helpDlg').open), 'help did not open');
  return p;
});
await test('phone: a drug opens as a full-screen sheet and closes', async () => {
  const p = await open('?view=search', true);
  await type(p, 'metformin');
  await p.locator('#out li[data-code] .row').first().click();
  await p.waitForSelector('#out .detail', { timeout: 10000 });
  ok(await p.evaluate(() => document.body.classList.contains('sheet-open')), 'sheet not open');
  await p.locator('#out .detail .d-back [data-act="close"]').click();
  await p.waitForTimeout(800);
  ok(!(await p.evaluate(() => document.body.classList.contains('sheet-open'))), 'sheet did not close');
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 375), 'page scrolls sideways');
  return p;
});

await test('licences without an NHI code carry the TFDA ATC code and follow the ATC filter', async () => {
  const p = await open('?view=search');
  await p.selectOption('#scope', 'every');
  await type(p, 'finasteride');
  await p.waitForSelector('#out .lic-sec li[data-lic] .row', { timeout: 15000 });
  await p.waitForFunction(() => /ATC/.test(document.querySelector('#out .lic-sec .meta')?.innerText || ''), null, { timeout: 10000 });
  await p.fill('#q', ''); await p.waitForTimeout(300);
  await p.click('#btnAdv');
  await p.fill('#aAtc', 'D11AX'); await p.waitForTimeout(800);
  ok(await p.locator('#out .lic-sec li[data-lic]').count() > 0, 'the ATC filter left out the licences');
  return p;
});

await test('a wide screen shows the open drug beside the list, one at a time', async () => {
  const p = await open('?view=search');
  await type(p, 'metformin');
  await p.waitForSelector('#split.on #ovWrap .side .ov', { timeout: 10000 });
  const row = p.locator('#out ul.res > li .row');
  await row.nth(0).click(); await row.nth(1).click(); await p.waitForTimeout(300);
  ok(await p.locator('#out li.open').count() === 1, 'more than one drug open beside the list');
  const at = await p.evaluate(() => { const l = document.querySelector('#out li.open .row').getBoundingClientRect(), d = document.querySelector('#out li.open .detail').getBoundingClientRect(); return [l.right, d.left, d.bottom, innerHeight]; });
  ok(at[0] < at[1] && at[2] <= at[3], 'the drug is not beside the list: ' + at.map(Math.round));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(!(await p.locator('#out li.open').count()), 'Escape left the drug open');
  await p.click('[data-rview="table"]'); await p.waitForTimeout(400);
  ok(!(await p.locator('#split.on').count()), 'the table shares the width');
  return p;
});

await test('menus and months are drawn by the page and work from the keyboard', async () => {
  const p = await open('?view=search');
  await type(p, 'metformin');
  await p.focus('.dd:has(#fSort) .dd-b');
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  ok(await p.inputValue('#fSort') === 'pa', 'the sort did not follow the menu');
  await p.click('#btnAdv');
  await p.click('.dd:has(#aFrom) .dd-b'); await p.locator('.cal-pop .cp-g button').nth(2).click(); await p.waitForTimeout(400);
  ok(/^\d{4}-03$/.test(await p.inputValue('#aFrom')), 'the month was not set');
  ok(!(await p.$$eval('main select, main input[type="month"], main input[type="date"]', (a) => a.filter((e) => !e.classList.contains('dd-n')).length)), 'a menu in the browser\'s own style');
  return p;
});

await test('names are shown with the maker apart and ordinary letters, and copied as filed', async () => {
  const p = await open('?view=search');
  const got = await p.evaluate(() => [zhParts('"黃氏" 鹽酸麻黃鹼錠２５毫克'), zhParts('賜康寧注射劑１公克（施華黴素）〝榮民〞'), zhParts("''嘉林''安美諾錠100毫克"), enTidy('ACUPAINLEX INJECTION 20MG/ML'), enTidy('SAUA F.C. Tablets 5mg'), ingTidy('EPHEDRINE HCL 25 MG'), ingTidy('FENTANYL (CITRATE) .05 MG/ML')]);
  const want = [['鹽酸麻黃鹼錠25毫克', '黃氏'], ['賜康寧注射劑1公克（施華黴素）', '榮民'], ['安美諾錠100毫克', '嘉林'], 'Acupainlex Injection 20mg/mL', 'Saua F.C. Tablets 5mg', 'Ephedrine HCl 25 mg', 'Fentanyl (citrate) 0.05 mg/mL'];
  got.forEach((g, i) => ok(JSON.stringify(g) === JSON.stringify(want[i]), JSON.stringify(g) + ' instead of ' + JSON.stringify(want[i])));
  return p;
});

await test('an open drug: every page is boxed, and the cost question follows the form', async () => {
  const p = await open('?q=AC57265100&code=AC57265100');
  await p.waitForSelector('#out .detail .tabs', { timeout: 10000 });
  for (const t of ['same', 'calc', 'price', 'sum']) {
    const b = p.locator(`#out .detail [data-tab="${t}"]`); if (!await b.count()) continue;
    await b.click(); await p.waitForSelector('#out .detail .bx > h3', { timeout: 8000 });
    ok(await p.evaluate(() => [...document.querySelectorAll('#out .detail .bx')].filter((x) => x.offsetParent).every((x) => x.querySelector('h3') && getComputedStyle(x).backgroundColor !== 'rgba(0, 0, 0, 0)')), t + ': a block without a heading or a frame');
  }
  const k = await p.evaluate(() => {
    const r0 = nhiD.byCode.get('AC57265100'), mk = (form, strength, code = 'AC57265100', price = 100) => { const r = [...r0]; r[N.form] = form; r[N.strength] = strength; r[N.code] = code; r[N.price] = price; return costKind(r); };
    return [mk('錠劑', '500 MG'), mk('點眼液劑', '5 ML'), mk('注射劑', '10 ML'), mk('口腔吸入劑', '120 DOSE'), mk('子宮內避孕器', '52 MG'), mk('軟膏劑', '15 GM')].map((x) => (x ? x.k + ' ' + (x.w ? x.w[1] : '') : 'none'));
  });
  ok(/^day tablet/.test(k[0]) && /^last bottle/.test(k[1]) && /^last/.test(k[2]) && /^last/.test(k[3]) && k[4] === 'none' && /^last tube/.test(k[5]), 'kinds of question: ' + k.join(' | '));
  return p;
});
await test('a licence past its date is not called valid', async () => {
  const p = await open('?q=AC57265100&code=AC57265100', false, LOCALE, { swap: { 'fda-paid.json': (d) => { const i = d.cols.indexOf('validUntil'); d.rows.forEach((r) => { r[i] = '2020-01-31'; }); return d; } } });
  await p.waitForSelector('#out .detail .tag.late', { timeout: 10000 });
  ok(/效期已過/.test(await p.locator('#out .detail .tag.late').first().innerText()) && await p.locator('#out .detail .tag.ok', { hasText: '許可證有效' }).count() === 0, 'a licence past its date is still called valid');
  ok(await p.evaluate(() => { const f = fdaD.rows.find((x) => !x[F.status]); return licWord(f) === '效期已過' && !!document.querySelector('#aLic option[value="past"]'); }), 'no word or filter for a passed date');
  return p;
});
await test('illnesses, control levels and names from elsewhere as people type them', async () => {
  const p = await open('?view=search', false, LOCALE, { swap: { 'fda-paid.json': (d) => { const c = d.cols.indexOf('controlled'), g = d.cols.indexOf('ingredients'); d.rows.forEach((r) => { if (/COLCHICINE/.test(r[g])) r[c] = '第四級管制藥品'; }); return d; } } });
  const first = () => p.evaluate(() => { const r = document.querySelector('#out li[data-code]'); return r ? nhiD.byCode.get(r.dataset.code)[N.atc] : ''; });
  await type(p, '痛風的藥'); await p.waitForFunction(() => document.querySelector('#out li[data-code]'), null, { timeout: 8000 });
  ok(/^M04/.test(await first()), 'an illness word: ' + await first());
  await type(p, '暈車'); ok(/^R06/.test(await first()), 'motion sickness: ' + await first());
  await type(p, '管四'); await p.waitForFunction(() => document.querySelector('#out li[data-code]'), null, { timeout: 8000 });
  ok(await p.evaluate(() => { const l = [...document.querySelectorAll('#out li[data-code]')]; return l.length > 3 && l.every((x) => nhiD.byCode.get(x.dataset.code)[N.atc] === 'M04AC01'); }) && /第四級管制藥品/.test(await p.locator('#out').innerText()), 'a control level finds other drugs');
  const w = await p.evaluate(() => {
    const nm = (k) => { const i = illOf(TW.fold(k)); return i ? i.zh : ''; };
    return { ill: ['便祕', '溼疹', '皮蛇', '愛滋', '高血壓用藥'].map(nm), ctl: ['一級管制', '第二級管制藥品', '管四', 'schedule iv', '普拿疼'].map((x) => { const c = ctlOf(TW.fold(x)); return c || 0; }), cn: [!!TERM_IX.get('達菲')?.cn, TW.fold('溼疹') === TW.fold('濕疹'), TW.fold('便祕') === TW.fold('便秘')],
      bands: [[1.5, 1.6, 1.7, 1.8, 1.9, 2], [0.99, 1, 1.5], [2, 2], [0.5, 900]].map((x) => { try { const o = priceBands(x); return o.e.length === o.n.length + 1 && o.n.reduce((a, b) => a + b, 0) === x.length && o.n.every(Number.isFinite); } catch (e) { return String(e.message); } }) };
  });
  ok(w.ill.every(Boolean), 'illness words not known: ' + w.ill.join(','));
  ok(JSON.stringify(w.ctl) === JSON.stringify([1, 2, 4, 4, 0]), 'control levels: ' + w.ctl.join(','));
  ok(w.cn.every(Boolean), 'a name from elsewhere or a variant character: ' + w.cn.join(','));
  ok(w.bands.every((x) => x === true), 'price bands: ' + w.bands.join(','));
  // a licence found by its name is not said to be found by its indication
  await type(p, 'dimenhydrinate'); await p.selectOption('#scope', 'lic'); await p.waitForSelector('#out li[data-lic]', { timeout: 8000 });
  ok(await p.evaluate(() => [...document.querySelectorAll('#out .ind-hit')].every((x) => x.textContent.replace(/^\s*適應症\s*/, '').trim())), 'an empty indication line');
  return p;
});
await test('medication card: Chinese dosing is read, what is not understood is shown, and drugs of the same kind are pointed out', async () => {
  const p = await open('?view=batch');
  await p.waitForFunction(() => typeof nhiD !== 'undefined' && !!nhiD, null, { timeout: 15000 });
  const s = await p.evaluate(() => {
    const read = (t) => { const o = mcParseSig(t), it = { rt: '口服', un: '顆', n: '1', ...o.p }, u = mcUseOf(it, '錠劑'); return mcSig(u, mcSlots(u)) + (o.bad.length ? ' BAD' : ''); };
    return ['早晚飯後各一顆', '早1顆晚2顆', '每週一三五 1顆', '睡前半顆', '三餐飯前1顆', 'TIDPC', '1# QN', '需要時吃1顆 最多4次', '一天1-2次 每次一顆', '每天三次 每次一顆 配果汁', '30顆 早晚各一顆'].map(read);
  });
  ok(s.join(' | ') === '1 tab PO BID PC | PO 1 tab QDAM + 2 tab QDPM | 1 tab PO TIW (Mon/Wed/Fri) | 1/2 tab PO HS | 1 tab PO TID AC | 1 tab PO TID PC | 1 tab PO QDPM | 1 tab PO PRN (max 4/day) | 1 tab PO BAD | 1 tab PO TID BAD | 1 tab PO BID BAD', 'readings: ' + s.join(' | '));
  const k = await p.evaluate(() => { const f = (a, i) => mcKinds(a, mcIngKeys(i)).map((x) => x.key).join(); return [f('C09AA02', 'ENALAPRIL MALEATE 5 MG'), f('C09CA03', 'VALSARTAN 80 MG'), f('C10BA05', 'ATORVASTATIN 10 MG;EZETIMIBE 10 MG'), f('C10AA05', 'ATORVASTATIN 10 MG'), f('M02AA15', 'DICLOFENAC 10 MG'), f('N02BE01', 'ACETAMINOPHEN 500 MG'), f('A10BX02', 'REPAGLINIDE 1 MG'), f('C03CA01', 'FUROSEMIDE 40 MG')]; });
  ok(k[0] === k[1] && k[0] && k[2].includes(k[3]) && k[3] && k[4] === 'M02AA' && !k[5] && !k[6] && k[7] === 'C03CA', 'kinds: ' + k.join(' | '));
  // two motion-sickness drugs of the same kind but not the same ingredient
  const r = await p.evaluate(async () => {
    const rs = nhiD.rows.filter((x) => x[N.price] > 0), a = rs.find((x) => x[N.atc] === 'R06AA02'), ka = mcIngKeys(a[N.ingredient]); let b = rs.find((x) => x[N.atc].startsWith('R06') && !mcIngKeys(x[N.ingredient]).some((y) => ka.includes(y)));
    if (!b) { b = rs.find((x) => x[N.atc] === 'M04AC01'); b[N.atc] = 'R06AE07'; }
    const out = mcAdd([a[N.code], b[N.code]], { [a[N.code]]: '早晚飯後各一顆 配果汁', [b[N.code]]: '睡前1顆' }); return [out.unread, out.dosed, mcDupMsg(out.dups)];
  });
  ok(r[0] === 1 && r[1] === 2 && /同類藥：抗組織胺/.test(r[2]), 'what adding says: ' + JSON.stringify(r));
  await p.click('[data-view="card"]'); await p.waitForSelector('#vCard .mc-list li', { timeout: 10000 });
  ok(/看不懂：配果汁/.test(await p.locator('#vCard .mc-list li[data-i="0"] .mc-sum').innerText()), 'the unread part is not in the list');
  await p.waitForSelector('#mcard .mc-b'); ok(/與第 2 項是同類藥：抗組織胺/.test(await p.locator('#mcard').innerText()), 'the same kind is not on the card');
  // what it is for: the page's own list, with the keyboard
  ok(await p.locator('datalist').count() === 0, 'a browser list is left');
  await p.click('[data-mcopen="0"]'); await p.click('.mc-w-pu');
  ok(await p.locator('.mc-pu-w li').count() > 5, 'no list under the purpose'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  ok(await p.inputValue('.mc-w-pu') === '降血壓' && await p.evaluate(() => mc().items[0].pu) === '降血壓' && !await p.locator('.mc-pu-w ul').isVisible(), 'the pick did not take');
  await p.fill('#mcSig-0', '1# BID'); ok(await p.evaluate(() => !mc().items[0].bad) && !/看不懂/.test(await p.locator('#mcSigZh-0').innerText()), 'the unread part stayed after a new Sig');
  // a capsule whose looks are not on record still draws
  ok(await p.evaluate(() => /<svg/.test(mcPillSVG(null, '膠囊劑', 44))), 'no picture for a capsule without looks');
  return p;
});
await test('English: the form, category and control level are in English on screen, as filed in a copy', async () => {
  const p = await open('?q=metformin', false, 'en-US');
  await p.waitForSelector('#out li[data-code] .row', { timeout: 10000 });
  const o = await p.evaluate(() => ({ rows: [...document.querySelectorAll('#out li[data-code] .fm, #out .c-form')].map((x) => x.textContent).filter((x) => /[\u4e00-\u9fff]/.test(x)).length, forms: [...new Set([...nhiD.rows.map((r) => r[N.form]), ...fdaD.rows.map((f) => f[F.form])])].filter((v) => v && /[\u4e00-\u9fff]/.test(fmN(v))), ctl: ctlN('第三級管制藥品'), grp: grpTidy('METFORMIN , 一般錠劑膠囊劑 , 500.00 MG'), csv: csvRow(nhiD.rows[0]).join('|') }));
  ok(!o.rows && !o.forms.length, 'forms still in Chinese: ' + o.rows + ' ' + o.forms.join(','));
  ok(o.ctl === 'Schedule III controlled drug' && /Tablets and capsules/.test(o.grp) && /錠/.test(o.csv), 'level, group or copy: ' + o.ctl + ' | ' + o.grp);
  return p;
});
await test('phone: what is pressed is big enough, and no folding block has the browser\'s triangle', async () => {
  const p = await open('?view=alerts', true);
  await p.waitForSelector('#vAlerts ul.wl li', { timeout: 10000 }); await p.waitForTimeout(400);
  const small = () => p.evaluate(() => [...document.querySelectorAll('button, summary, .ext a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 0 && r.height < 32 && getComputedStyle(e).visibility !== 'hidden'; }).map((e) => e.className + ' ' + e.textContent.trim().slice(0, 12) + ' ' + Math.round(e.getBoundingClientRect().height)));
  ok(!(await small()).length, 'too small to press: ' + (await small()).slice(0, 5).join(' | '));
  ok(await p.evaluate(() => [...document.querySelectorAll('summary')].every((s) => getComputedStyle(s).display !== 'list-item')), 'a browser triangle is left');
  return p;
});
await test('coming from another tool: the rail is not stretched, and nothing moves when the data arrive', async () => {
  const p = await open('?view=batch');
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('.topbar')).viewTransitionName) === 'none', 'the rail shares its name with the bar of the other pages');
  await p.context().route('**/data/tw-drugs/nhi-*.json*', async (r) => { await new Promise((k) => setTimeout(k, 1500)); return r.fallback(); });
  await p.evaluate(() => new Promise((k) => { const q = indexedDB.deleteDatabase('rt-twdrugs'); q.onsuccess = q.onerror = q.onblocked = () => k(); }));
  await p.goto(URL0 + '?view=search', { waitUntil: 'domcontentloaded' }); await p.waitForSelector('#out .home');
  const at = () => p.evaluate(() => [!!nhiD, ...['.tasks', '.dash', '#tm', '#rxShort'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return Math.round(r.top + scrollY); }), document.querySelectorAll('#tm .tc.gh').length, document.querySelector('#fSort').closest('.dd')?.offsetHeight || 0]);
  const a = await at(); ok(!a[0] && a[5] === 14 && !a[6], 'the page before its data: ' + a.join());
  await p.waitForFunction(() => nhiD && document.querySelector('#tm button.tc'), null, { timeout: 15000 }); const z = await at();
  ok(a.slice(1, 5).join() === z.slice(1, 5).join() && !z[5], 'moved: ' + a.join() + ' → ' + z.join());
  return p;
});
// a few reimbursed rows changed on their way to the page: [code, { column: value }]
const paidWith = (sets) => ({ 'nhi-paid.json': (d) => { sets.forEach(([code, o]) => { const r = d.rows.find((x) => x[0] === code); if (!r) throw new Error('no ' + code); Object.entries(o).forEach(([k, v]) => { r[d.cols.indexOf(k)] = v; }); }); return d; } });
const names = (p) => p.evaluate(() => [...document.querySelectorAll('#out li[data-code]')].map((x) => x.dataset.code));
await test('a pack size tells items of the same name apart, in the list, the table and the comparison', async () => {
  const p = await open('?q=' + encodeURIComponent('克暈注射液')); await p.waitForSelector('#out .tag.sz');
  const l = await p.evaluate(() => [...document.querySelectorAll('#out li[data-code]')].map((x) => x.querySelector('.tag.sz')?.textContent)); ok(l.includes('1 mL') && l.includes('5 mL'), 'sizes: ' + l);
  const cs = await names(p), c = await p.evaluate((cs) => { S.cmp = cs.slice(0, 2); return cs.slice(0, 2).map((x) => cmpName(nhiD.byCode.get(x))); }, cs); ok(c[0] !== c[1] && / mL$/.test(c[0]), 'compare: ' + c);
  await p.click('[data-rview="table"]'); ok(await p.locator('#out .row.t .tag.sz').count() === l.length, 'table without sizes');
  ok(await p.evaluate(() => { const r = [...nhiD.rows.find((x) => x[N.price] > 0)], at = (zh, s) => { r[N.zh] = zh; r[N.strength] = s; return sizeTag(r).replace(/<[^>]+>/g, ''); }; return [at('甲藥膏5公克', '5 GM'), at('甲藥膏5毫克/公克', '5 GM'), at('甲注射液100毫克/5毫升', '5 ML'), at('甲', '500 MCL'), at('甲', '2 x10^13 VG/ML'), at('甲', '1 L (LITER)')].join('|'); }) === '|5 g|5 mL|0.5 mL||1 L', 'a size is read wrong');
  return p;
});
await test('one very dear drug among the results does not stop the page', async () => {
  const p = await open('', false, LOCALE, { swap: paidWith([['A036349100', { price: 99990000 }]]) });
  await p.fill('#q', 'metformin'); await p.waitForSelector('#ov [data-ovprice]'); ok((await names(p)).length > 10, 'no list'); return p;
});
await test('a child’s word puts what a child can swallow first and sends to the leaflet', async () => {
  const p = await open('', false, LOCALE, { swap: paidWith([['A036349100', { form: '內服液劑' }], ['A039546100', { form: '注射用懸液劑' }]]) });
  await p.fill('#q', '兒童 metformin'); await p.waitForSelector('#out .fix-note'); await p.waitForFunction(() => document.querySelector('#out li[data-code]'));
  ok((await names(p))[0] === 'A036349100', 'first is ' + (await names(p))[0]); const n = await p.locator('#out .fix-note').first().innerText(); ok(/口服液.*排在前面/.test(n) && /看仿單/.test(n), n);
  await p.fill('#q', '兒童 注射液'); await p.waitForTimeout(500); ok(!/排在前面/.test(await p.locator('#out').innerText()), 'a named form should win'); return p;
});
await test('a rule chapter, rare diseases, dearest and cheapest, and Chinese medicines are understood', async () => {
  const p = await open('', false, LOCALE, { swap: { 'fda-paid.json': (d) => { d.rows[0][0] = '衛部罕藥輸字第000001號'; return d; } } });
  const go = async (q) => { await p.evaluate((q) => { $('q').value = Q = q; render(); }, q); await p.waitForTimeout(150); return names(p); };
  const per = await p.evaluate(() => nhiD.rows.filter((r) => r[N.price] > 0 && r[N.ruleChapters].split(',').some((c) => c.startsWith('5.2.2.1.'))).map((r) => r[N.code]).sort().join());
  for (const q of ['5.2.2.1', '5.2.2.1.', '給付規定 5.2.2.1', '給付規定5.2.2.1']) { const g = await p.evaluate((q) => { Q = q; return search().rows.length; }, q); ok(per && g > 0, q + ': ' + g); }
  await go('5.2.2.1'); await p.click('[data-rulesq]'); ok(await p.locator('#rq').inputValue() === '5.2.2.1', 'the rule is not opened'); await p.evaluate(() => setView('search'));
  const one = await p.evaluate(() => [ruleOf('0.9'), ruleOf('8.2'), ruleOf('8.2', '給付規定'), ruleOf('8.2.'), ruleOf('第2.6.1節')].join('|')); ok(one === '||8.2.|8.2.|2.6.1.', one);
  await p.evaluate(() => loadFda()); ok(await p.evaluate(() => { Q = '孤兒藥'; const a = plan(tokens())[0]; return !!a.rare && isRare(['衛部罕藥輸字第000001號']) && !isRare(['衛部藥輸字第000001號']); }), 'rare diseases');
  const prices = (l) => p.evaluate((l) => l.map((c) => nhiD.byCode.get(c)[N.price]), l), up = await prices(await go('最便宜的 metformin')), down = await prices(await go('metformin 最貴'));
  ok(up.length > 5 && up.every((v, i) => !i || v >= up[i - 1]) && down.every((v, i) => !i || v <= down[i - 1]) && down[0] > down[down.length - 1], up.slice(0, 5) + ' / ' + down.slice(0, 5));
  ok((await go('藥價最貴')).length > 20 && !await p.locator('#vSearch.is-home').count(), 'the dearest of all');
  await go('中藥'); ok(/沒有收中藥/.test(await p.locator('#out').innerText()) && await p.locator('#out a[href*="mohw.gov.tw"]').count() === 1, 'Chinese medicines'); return p;
});
await test('Tab reaches the list before the figures, and a redraw keeps the focus', async () => {
  const p = await open('?q=metformin', false, LOCALE, { size: { width: 1366, height: 860 } }); await p.waitForSelector('#split.on #out li[data-code]'); await p.focus('#q');
  let n = 0; for (; n < 30; n++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => !!document.activeElement.closest('#out li[data-code]'))) break; } ok(n < 11, n + 1 + ' presses to the first drug');
  const id = await p.evaluate(() => { const c = document.activeElement.closest('li').dataset.code; render(); return [c, document.activeElement.closest('li')?.dataset.code]; }); ok(id[0] === id[1], 'focus lost: ' + id);
  await p.setViewportSize({ width: 900, height: 860 }); await p.evaluate(() => render()); ok(await p.evaluate(() => $('ovWrap').nextElementSibling === $('out')), 'the figures go above the list on a narrow page'); return p;
});
await test('on a phone the first screen is drawn first, then every row; the filter arrows can be seen', async () => {
  const p = await open('', true); await p.evaluate(async () => { await warm(); });
  const n = await p.evaluate(async () => { $('q').value = Q = 'metformin'; render(); const a = document.querySelectorAll('#out li[data-code]').length; await new Promise((k) => setTimeout(k, 400)); return [a, document.querySelectorAll('#out li[data-code]').length, Math.min(50, last.rows.length), new Set([...document.querySelectorAll('#out li[data-code]')].map((x) => x.dataset.code)).size]; }); ok(n[0] === 12 && n[1] === n[2] && n[3] === n[2], 'rows ' + n);
  await p.click('#ov > summary'); await p.waitForSelector('#ov .ov-g .vz'); await p.evaluate(() => showAdv(true)); await p.waitForTimeout(300);
  const c = await p.evaluate(() => { const lum = (s) => { const m = s.match(/[\d.]+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; }, b = document.querySelector('.adv .dd-b'); return [getComputedStyle(b.querySelector('.dd-c')).color, getComputedStyle(b).backgroundColor].map((x) => (x.startsWith('rgb') ? lum(x) : x)); }); ok(typeof c[0] !== 'number' || Math.abs(c[0] - c[1]) > 60, 'arrow on its ground: ' + c); return p;
});
await test('SQL over the data in the browser', async () => {
  const p = await open('?view=batch');
  await p.waitForSelector('[data-bmode="sql"]', { timeout: 10000 });
  await p.click('[data-bmode="sql"]');
  await p.click('[data-sqm="write"]');
  await p.fill('#sqlQ', 'SELECT count(*) AS n FROM nhi');
  await p.click('#sqlGo', { timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('#sqlOut .sql-err') || (document.querySelector('#sqlOut th') || {}).textContent === 'n', null, { timeout: 90000 });
  ok(!(await p.locator('#sqlOut .sql-err').count()), await p.locator('#sqlOut').innerText());
  const n = Number((await p.locator('#sqlOut tbody td').first().innerText()).replace(/,/g, ''));
  const want = JSON.parse(readFileSync(join(FIX, 'nhi-paid.json'))).rows.length + JSON.parse(readFileSync(join(FIX, 'nhi-rest.json'))).rows.length;
  ok(n === want, `count(*) gave ${n}, expected ${want}`);
  await p.fill('#sqlQ', 'SELECT 藥品名 FROM 健保藥品');
  await p.click('#sqlGo');
  await p.waitForSelector('#sqlOut .sql-err', { timeout: 20000 });
  ok(/找不到欄位「藥品名」/.test(await p.locator('#sqlOut .sql-err').innerText()), 'a wrong column name is not explained');
  await p.locator('[data-sqfix]', { hasText: '藥名' }).first().click();
  await p.waitForSelector('#sqlOut table', { timeout: 20000 });
  ok(/SELECT 藥名 FROM/.test(await p.inputValue('#sqlQ')), 'the suggested name was not put in');
  await p.fill('#sqlQ', '');
  await p.locator('#sqlQ').pressSequentially('SELECT 藥名 FROM 健保藥品 WHERE 支');
  ok((await p.locator('.sq-ac b').allInnerTexts()).includes('支付價'), 'no names suggested while typing');
  return p;
});

await test('the query form: every table and column is explained and works, and the answer follows the form', async () => {
  const p = await open('?view=batch');
  await p.click('[data-bmode="sql"]');
  await p.waitForSelector('#sqlOut table, #sqlOut .sql-err, #sqlOut .empty-state', { timeout: 90000 });
  const bad = await p.evaluate(async () => {
    const { conn } = await sqlEngine(() => {}), out = [], q = async (s) => { try { return (await conn.query(s)).numRows; } catch (e) { out.push(s + ': ' + String(e.message).slice(0, 160)); return -1; } };
    for (const t of SQ_T) {
      t.cols.forEach((c) => { if (!c.mean[0] || !c.mean[1] || (!sqEx(c) && !sqValues(t.id, c).length)) out.push(t.id + '.' + c.id + ' is not explained'); });
      await q(`SELECT ${t.cols.map((c) => c.zh).join(', ')} FROM ${t.zh} LIMIT 1`); await q(`SELECT ${t.cols.map((c) => c.id).join(', ')} FROM ${t.id} LIMIT 1`);
      for (const c of t.cols) for (const [op] of SQ_OPS[c.k]) await q(sqBuild(sqFresh(t.id, { conds: [[c.id, op, c.k === 'd' ? '2025-01-01' : c.k === 'n' ? '1' : c.id === 'year' ? '2025' : "a_b'%"]], limit: 1 })));
      for (const c of t.cols.filter((x) => x.g)) await q(sqBuild(sqFresh(t.id, { m: 'count', by: c.id, metric: ['n', ''], limit: 1 })));
    }
    for (const [zh, , f] of SQ_ASK) { const a = f(); await q(typeof a === 'string' ? a : sqBuild(sqFresh(a.t, a))); }
    return out;
  });
  ok(!bad.length, bad.slice(0, 4).join(' | '));
  const word = await p.evaluate(() => { const m = {}; nhiD.rows.forEach((r) => { if (r[N.price] > 0) { const w = String(r[N.ingredient]).split(' ')[0]; if (/^[A-Z]{6,}$/.test(w)) m[w] = 1; } }); return Object.keys(m)[0]; });
  await p.fill('#sqv0', word.toLowerCase());
  const want = await p.evaluate((w) => Math.min(100, nhiD.rows.filter((r) => r[N.price] > 0 && r[N.ingredient].includes(w)).length), word);
  await p.waitForFunction((n) => document.querySelectorAll('#sqlOut tbody tr').length === n, want, { timeout: 20000 }).catch(() => ok(false, `the form did not give ${want} rows for ${word}`));
  ok((await p.locator('#sqlOut th').allInnerTexts()).includes('支付價'), 'the headers are not in Chinese');
  await p.click('#sqSee');
  ok(/FROM 健保藥品/.test(await p.locator('#sqSql pre').innerText()), 'the SQL behind the form is not shown');
  return p;
});

await test('a drug opens on what to look at before dispensing: control level, form, class, and the law behind it', async () => {
  const p = await open('?view=search', false, LOCALE, { swap: { 'fda-paid.json': (d) => { const c = d.cols.indexOf('controlled'); d.rows.forEach((r) => { if (/0*47532/.test(r[0])) r[c] = '第二級管制藥品'; }); return d; } } });
  const c = await p.evaluate(async () => { await loadFda(); const r = nhiD.rows.find((x) => x[N.price] > 0 && /緩釋/.test(x[N.form]) && licOf(x) && +TW.ctrlLevel(licOf(x)[F.controlled]) === 2) || nhiD.rows.find((x) => x[N.price] > 0 && /緩釋/.test(x[N.form]) && licOf(x)); licOf(r)[F.controlled] = '第二級管制藥品'; goCode(r[N.code]); return r[N.code]; });
  await p.waitForSelector('#d-' + c + ' .rxb', { timeout: 10000 }); const t = await p.innerText('.detail .rxb');
  ok(/第二級管制/.test(t) && /緩釋/.test(t) && /一次為限/.test(t) && await p.locator('.detail .rxb a[href*="L0030010"]').count() === 1, 'what to look at: ' + t);
  ok(await p.evaluate(() => { const b = document.querySelector('.detail .tabp'); return b.querySelector('.bx').classList.contains('rxb'); }), 'it does not come first');
  ok(/Metformin.*500 mg/i.test(await p.innerText('.detail .d-ing')) && /緩釋/.test(await p.innerText('.detail .d-ing')), 'what it is: ' + await p.innerText('.detail .d-ing'));
  const say = await p.evaluate(() => [rxHA('A10AB01', '注射劑', 'INSULIN'), rxHA('A10BB12', '錠劑', 'GLIMEPIRIDE 2 MG'), rxHA('L01BA01', '錠劑', 'METHOTREXATE 2.5 MG'), rxHA('A10BA02', '錠劑', 'METFORMIN HCL 500 MG'), rxHA('D07AC01', '乳膏劑', 'BETAMETHASONE')].map(Boolean).join());
  ok(say === 'true,true,true,false,false', 'high-alert classes: ' + say);
  await p.click('.d-more > summary'); await p.keyboard.press('Escape'); ok(!(await p.locator('.d-more[open]').count()) && await p.locator('.detail').count() === 1, 'Escape closed the drug, not its menu');
  return p;
});
await test('the same drug from other makers: same strength and form, never dearer first, with the rule for substituting', async () => {
  const p = await open('?q=A036349100&code=A036349100'); await p.waitForSelector('.detail .tabs'); await p.click('.detail [data-tab="same"]'); await p.waitForSelector('.detail ul.rxs li');
  const r = await p.evaluate(() => { const me = nhiD.byCode.get('A036349100'); return [...document.querySelector('.detail .tabp .bx').querySelectorAll('ul.rxs [data-go]')].map((b) => { const x = nhiD.byCode.get(b.dataset.go); return x[N.ingredient] === me[N.ingredient] && x[N.price] <= me[N.price] && !rxRel(x[N.form], x[N.zh]); }); });
  ok(r.length > 1 && r.every(Boolean), 'a dearer or a different one is among them: ' + r.join());
  ok(await p.locator('.detail a[href*="L0060009"]').count() >= 1 && /告知病人/.test(await p.innerText('.detail .tabp')) && await p.locator('.detail .rxo [data-chipgroup]').count() >= 3, 'the rule, or the other strengths');
  return p;
});
await test('one ingredient: the strength and form are chosen first, and a price group that names another drug does not bring it in', async () => {
  const p = await open('?view=search', false, LOCALE, { swap: { 'nhi-paid.json': (d) => { const c = Object.fromEntries(d.cols.map((k, i) => [k, i])); d.rows.filter((r) => /^COLCHICINE/.test(r[c.ingredient])).forEach((r) => { r[c.group] = 'COLCHICINE 0.5MG + METFORMIN 0-500MG, 一般錠劑膠囊劑'; }); return d; } } });
  await type(p, 'metformin'); const at = () => p.evaluate(() => [last.rows.length, last.rows.filter((r) => /COLCHICINE/.test(r[N.ingredient])).length, last.rows.every((r) => rxStr(r[N.ingredient]) && rxStr(r[N.ingredient]).v === 500 && /緩釋|持續/.test(r[N.form]))]);
  const a = await at(); ok(a[0] > 100 && a[1] === 0, 'all of them: ' + a.join());
  const pick = await p.$$eval('.rxp [data-pick]', (b) => b.map((x) => x.textContent)), i = pick.findIndex((x) => /^500 mg.*緩釋/.test(x)); ok(i >= 0 && pick.some((x) => /複方/.test(x)), 'the choices: ' + pick.join(' / '));
  await p.locator('.rxp [data-pick]').nth(i).click(); await p.waitForTimeout(400); const b = await at(); ok(b[0] > 3 && b[0] < a[0] && b[2], 'after choosing: ' + b.join());
  await p.locator('.rxp [aria-pressed="true"]').click(); await p.waitForTimeout(400); ok((await at())[0] === a[0], 'pressing it again does not bring all back');
  const line = await p.evaluate(() => { const s = document.querySelector('#out .by-st .gn'); return [s.textContent, s.scrollWidth <= s.clientWidth + 1]; }); ok(/mg/.test(line[0]) && line[1], 'the strength in the list: ' + line.join());
  return p;
});
await test('one ingredient: gathered under strength and form, each fact written once, and an order that was asked for is kept', async () => {
  const p = await open('?view=search'); await type(p, 'metformin');
  const v = await p.evaluate(() => { const li = [...document.querySelectorAll('#out ul.res > li')], h = li.filter((x) => x.matches('.by-st')).map((x) => x.querySelector('.gn').textContent), one = li.filter((x) => x.dataset.code && rxShared(nhiD.byCode.get(x.dataset.code))); return { h, uniq: new Set(h).size, rows: one.length, rep: one.filter((x) => x.querySelector('.meta .fm, .meta .igs')).length, same: /同組同價/.test(document.querySelector('#out').innerText), marked: h.some((x) => /metformin/i.test(x)) }; });
  ok(v.h.length > 1 && v.uniq === v.h.length && v.rows > 10 && v.rep === 0 && !v.same && !v.marked, 'the headings: ' + JSON.stringify(v));
  await type(p, '痛風藥'); ok(/Colchicine 0\.5 mg/.test(await p.locator('#out .by-st .gn').first().textContent()), 'an ingredient that was not typed is not named: ' + await p.locator('#out .by-st .gn').first().textContent());
  await type(p, 'metformin 最便宜'); const pr = await p.evaluate(() => [document.querySelectorAll('#out .by-st').length, last.rows.map((r) => r[N.price])]); ok(pr[0] === 0 && pr[1].every((x, i, a) => !i || a[i - 1] <= x), 'cheapest first: ' + pr[1].slice(0, 8).join());
  return p;
});
await test('an open drug: the figures under a chart are folded and stay as they were left, and normal states are not tagged', async () => {
  const p = await open('?q=A036349100&code=A036349100'); await p.waitForSelector('.detail .tabs');
  ok((await p.$$eval('.detail .tabs [data-tab]', (b) => b.map((x) => x.textContent.replace(/[\s\d]/g, '')))).join() === '重點,同成分,給付規定,計算,價格', 'the pages');
  ok(!/給付中|許可證有效/.test(await p.innerText('.detail .d-title')), 'a normal state is tagged: ' + await p.innerText('.detail .d-title'));
  await p.click('.detail [data-tab="price"]'); await p.waitForSelector('.detail .vz-f'); ok(await p.locator('.detail .vz-f[open]').count() === 0 && await p.locator('.detail .vz-f table').count() > 0, 'the figures are not folded');
  const k = await p.locator('.detail .vz-f').first().getAttribute('data-fig'); await p.locator('.detail .vz-f > summary').first().click(); await p.waitForTimeout(150);
  await p.click('.detail .tabs [data-tab="same"]'); await p.click('.detail [data-tab="price"]'); await p.waitForSelector('.detail .vz-f'); ok(await p.locator(`.detail .vz-f[data-fig="${k}"][open]`).count() === 1, 'the open figures were not remembered');
  return p;
});
await test('the weekly build keeps last week\'s claims, recalls and shortages when a site answers with its maintenance page', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tw-drugs-test-')), load = (d, f) => JSON.parse(readFileSync(join(d, f + '.json'))), page = '\n   <html lang="zh-Hant-TW"><head><title>網站維護中</title></head><body>網站維護中</body></html>\n'.repeat(12);
  try {
    for (const f of ['meta', 'nhi-paid', 'nhi-rest']) copyFileSync(join(FIX, f + '.json'), join(dir, f + '.json'));
    mkdirSync(join(dir, 'usage')); for (const n of ['001', '002']) writeFileSync(join(dir, 'usage', 'E41005-' + n + '.csv'), page); writeFileSync(join(dir, 'page.csv'), page);
    const b = spawnSync(process.execPath, [join(dirname(BUILD), 'tw-drug-watch.mjs'), dir, FIX, '--usage', join(dir, 'usage'), '--recall', join(dir, 'page.csv'), '--short', join(dir, 'page.csv')], { encoding: 'utf8' }); ok(b.status === 0, 'the build stopped: ' + b.stderr);
    const same = (f, k) => JSON.stringify(load(dir, f)[k]) === JSON.stringify(load(FIX, f)[k]); ok(same('usage', 'years') && same('usage', 'q') && same('alerts', 'recalls'), 'last week\'s data were not kept');
    ok(Object.keys(load(FIX, 'usage').q).length > 0 && ['usage', 'recalls', 'shortages'].every((x) => load(dir, 'meta').reused.includes(x)), 'not said to be last week\'s: ' + load(dir, 'meta').reused);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
await test('on a phone the pages of an open drug stay in one row, and 給付規定 opens the text of the rule', async () => {
  const p = await open('?q=A036349100&code=A036349100', true); await p.setViewportSize({ width: 360, height: 740 }); await p.waitForSelector('.detail .tabs [data-tab="rules"]'); await p.waitForTimeout(400);
  const v = await p.evaluate(() => { const b = [...document.querySelectorAll('.detail .tabs [data-tab]')].map((x) => [x.textContent, x.getBoundingClientRect(), x.scrollWidth > x.clientWidth + 1]); return { n: b.length, rows: new Set(b.map((x) => Math.round(x[1].top))).size, right: Math.max(...b.map((x) => x[1].right)), cut: b.filter((x) => x[2]).map((x) => x[0]), name: document.querySelector('.detail .tabs [data-tab="rules"]').textContent.trim() }; });
  ok(v.n === 5 && v.rows === 1 && v.right <= 360 && !v.cut.length && v.name === '給付規定', JSON.stringify(v));
  await p.click('.detail .tabs [data-tab="rules"]'); await p.waitForSelector('.detail [data-rulebox] .rules-txt .txt'); ok((await p.innerText('.detail [data-rulebox] .rules-txt .txt')).length > 40, 'the rule has no text');
  return p;
});
await test('an open drug says each fact once: the licence with the key points, the way to the group in its own box, no code-list entry', async () => {
  const p = await open('?q=A036349100&code=A036349100'); await p.waitForSelector('.detail .facts');
  const v = await p.evaluate(() => { const r = nhiD.byCode.get('A036349100'), f = licOf(r), t = document.querySelector('.detail .facts').innerText, n = (s, x) => s.split(x).length - 1; return { lic: n(t, f[F.licence]), until: n(t, f[F.validUntil]), issued: n(t, f[F.issued]), atc: n(t, r[N.atc] + '\n') + n(t, r[N.atc] + ' '), dt: [...document.querySelectorAll('.detail .facts dt')].map((x) => x.textContent), more: document.querySelector('.d-more').textContent }; });
  ok(v.lic === 1 && v.until === 1 && v.issued === 1 && v.atc === 1 && new Set(v.dt).size === v.dt.length && v.dt.length >= 8 && !/代碼清單/.test(v.more), JSON.stringify(v));
  const n = +(await p.locator('.detail .facts [data-act="atc"]').innerText()).replace(/\D/g, ''); await p.locator('.detail .facts [data-act="atc"]').click(); await p.waitForTimeout(500); const rows = await p.evaluate(() => last.rows.length); ok(n > 1 && rows === n, 'the count and the list differ: ' + n + ' / ' + rows);
  return p;
});
await test('makers: one line when the vendor, the applicant and the plant are the same, more only where they differ', async () => {
  const p = await open('?view=search'); await p.waitForFunction(() => typeof whoRows === 'function' && nhiD && fdaD);
  const v = await p.evaluate(() => { const r = nhiD.rows.find((x) => licOf(x)).slice(), f = licOf(r).slice(), at = (a, b, c, d) => { r[N.vendor] = a; r[N.maker] = b; f[F.applicant] = c; f[F.maker] = d; f[F.country] = 'TW'; return whoRows(r, f).map((x) => x[0] + ':' + x[1].replace(/<[^>]*>/g, '')).join('/'); };
    return [at('甲藥廠股份有限公司', '甲藥廠股份有限公司二廠', '甲藥廠股份有限公司', '甲藥廠股份有限公司二廠'), at('台灣?乙製藥', '台灣?乙製藥', '台灣塩乙製藥', '台灣塩乙製藥'), at('丙公司', '丁廠', '戊公司', '己廠')]; });
  ok(!v[0].includes('/') && /^廠商/.test(v[0]) && !v[1].includes('/') && v[2].split('/').length === 4 && ['丙公司', '丁廠', '戊公司', '己廠'].every((x) => v[2].includes(x)), JSON.stringify(v));
  return p;
});
await test('what is new uses a wide window: the pages reach the right edge, the rules in two columns, one on a phone', async () => {
  const p = await open('?view=rules'); await p.setViewportSize({ width: 1900, height: 900 }); await p.waitForSelector('#rmonths', { state: 'attached' }); await p.evaluate(() => { S.rmonths = 'all'; drawRules(); }); await p.waitForSelector('#rvList .rv');
  const at = () => p.evaluate(() => { const v = document.querySelector('#vRules').getBoundingClientRect(), c = [...document.querySelectorAll('#rvList .two > div')].map((x) => Math.round(x.getBoundingClientRect().left)); return { right: innerWidth - v.right, cols: new Set(c).size, blocks: c.length, over: document.documentElement.scrollWidth > innerWidth + 1 }; });
  const a = await at(); ok(a.right < 60 && a.cols === a.blocks && !a.over, 'wide: ' + JSON.stringify(a)); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); const b = await at(); ok(b.cols === 1 && !b.over, 'narrow: ' + JSON.stringify(b));
  return p;
});
await test('on a phone an open drug can be swiped to its end', async () => {
  const p = await open('?q=A036349100&code=A036349100', true); await p.waitForSelector('.detail .facts'); await p.waitForTimeout(400);
  const at = () => p.evaluate(() => { const d = document.querySelector('.detail'); return { top: d.scrollTop, room: d.scrollHeight - d.clientHeight, how: getComputedStyle(d).overflowY }; });
  const a = await at(), s = await p.context().newCDPSession(p); const finger = (type, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 180, y }] });
  await finger('touchStart', 700); for (let i = 1; i <= 8; i++) { await finger('touchMove', 700 - i * 50); await p.waitForTimeout(16); } await finger('touchEnd'); await p.waitForTimeout(400); const b = await at();
  ok(a.room > 40 && a.top === 0 && b.top > 30, 'a swipe does not move it: ' + JSON.stringify([a, b]));
  return p;
});
await test('enteric and slow-release words, and acid-sensitive drugs whose name says nothing', async () => {
  const p = await open('?view=search'); await p.waitForFunction(() => typeof rxRel === 'function' && nhiD);
  const v = await p.evaluate(() => { const at = (form, zh, en, atc) => { const r = nhiD.byCode.get('A036349100').slice(); r[N.form] = form; r[N.zh] = zh; r[N.en] = en; r[N.atc] = atc; const n = rxNotes(r, licOf(r)); return [rxRel(form, zh + ' ' + en), n.care.map((x) => x[0]).join('/'), n.ok.join('/')]; };
    return { efc: at('膜衣錠', '某腸衣錠50毫克', 'X E.F.C. TABLET 50MG', 'M01AB05'), gr: at('錠劑', '某錠40毫克', 'X 40mg Gastro Resistant Tablets', 'A02BC05'), ppi: at('錠劑', '某錠40公絲', 'X TABLETS 40MG', 'A02BC05'), pcab: at('膜衣錠', '某膜衣錠20毫克', 'X F.C. Tablets 20mg', 'A02BC08'), gut: at('膜衣錠', '某腸安膜衣錠', 'X F.C. TABLETS', 'A03AA04') }; });
  ok(v.efc[0] === 'ec' && v.gr[0] === 'ec' && /可能是腸溶/.test(v.ppi[1]) && !/腸溶/.test(v.ppi[2]) && !v.pcab[0] && !/腸溶/.test(v.pcab[1]) && !v.gut[0], JSON.stringify(v));
  ok(!/不是緩釋/.test(v.gut[2]) && /沒有寫緩釋或腸溶/.test(v.gut[2]), 'claims more than the lists say: ' + v.gut[2]);
  return p;
});
await test('from a dose to tablets or millilitres, by weight too, with a word where a tablet should not be split', async () => {
  const p = await open('?q=A036349100&code=A036349100'); await p.waitForSelector('.detail .tabs'); await p.click('.detail [data-tab="calc"]'); const say = () => p.innerText('.detail [data-rcout]');
  await p.fill('.detail [data-rc="d"]', '750'); await p.fill('.detail [data-rc="n"]', '2'); await p.fill('.detail [data-rc="days"]', '30');
  ok(/每次 1\.5 顆，一天 3 顆，30 天共 90 顆/.test(await say()) && /不提供建議劑量/.test(await say()), 'tablets: ' + await say());
  await p.click('.detail [data-rcby="kgd"]'); await p.fill('.detail [data-rc="d"]', '50'); await p.fill('.detail [data-rc="kg"]', '20'); ok(/每次 1 顆/.test(await say()), 'by weight: ' + await say());
  ok(await p.evaluate(() => !/"kg":|20/.test(JSON.stringify(S.calc).replace(/"by":"kgd"/g, ''))), 'the weight was kept on the device');
  const sr = await p.evaluate(() => { const r = nhiD.rows.find((x) => /緩釋/.test(x[N.form]) && rxOne(x)), k = rxCalcKind(r); return rxCalcOut(r, k, { d: String(k.s.v / 2), u: k.s.u, by: '', n: '1', days: '7' }); }); ok(/緩釋劑型/.test(sr), 'half a slow-release tablet: ' + sr);
  const inj = await p.evaluate(() => { const r = nhiD.rows.find((x) => /^DIMENHYDRINATE 50 MG\/ML$/.test(x[N.ingredient])), k = rxCalcKind(r); return [k.liq, rxCalcOut(r, k, { d: '25', u: 'mg', by: '', n: '1', days: '1' })]; }); ok(inj[0] && /<b>0\.5<\/b> mL/.test(inj[1]), 'an injection: ' + inj[1]);
  ok(await p.evaluate(() => rxCalcKind(nhiD.rows.find((x) => /\+/.test(x[N.ingredient]))) === null), 'a combination is worked out');
  return p;
});
await test('a prescription: repeated ingredients first, one strength where it is written, and what could not be compared', async () => {
  const p = await open('?view=batch'); await p.waitForSelector('#bq');
  await p.fill('#bq', 'metformin 500mg 1# BID PC x28\nAB58071100 1# QD x28\ncolchicine 0.5mg 1# BID\ndimenhydrinate 50mg\nzzqqxx 5mg'); await p.click('#bGo'); await p.waitForSelector('.rxk', { timeout: 15000 }); const t = (await p.innerText('.rxk')).replace(/\s+/g, ' ');
  ok(/同成分 Metformin 1/.test(t) && /2/.test(t.split('同成分 Metformin 1')[1].slice(0, 60)) && /找不到 5/.test(t) && /沒有檢查交互作用/.test(t), 'the whole list: ' + t);
  ok(!/沒有重複/.test(t), 'says that nothing is repeated');
  ok(await p.evaluate(() => { const m = nhiD.rows.filter((r) => /METFORMIN/i.test(r[N.ingredient])), x = rxNarrow('metformin 500mg', m); return x.fit && x.mix > 0 && x.rows.every((r) => rxOne(r) && rxStr(r[N.ingredient]).v === 500); }), 'other strengths or combinations are among the matches');
  ok(await p.evaluate(() => [['ASPIRIN 100 MG', 'ACETYLSALICYLIC ACID 100 MG'], ['WARFARIN SODIUM CLATHRATE 5 MG', 'WARFARIN SODIUM 1 MG'], ['ZOLPIDEM HEMITARTRATE 10 MG', 'ZOLPIDEM TARTRATE 10 MG']].every(([a, b]) => mcIngKeys(a).join() === mcIngKeys(b).join()) && mcIngKeys('CALCIUM CARBONATE 500 MG').join() !== mcIngKeys('MAGNESIUM CARBONATE 500 MG').join() && mcIngKeys('POTASSIUM CHLORIDE 600 MG').length === 1), 'names of one ingredient');
  await p.fill('#bq', 'colchicine 0.5mg\ndimenhydrinate 50mg'); await p.click('#bGo'); await p.waitForFunction(() => /沒有重複/.test((document.querySelector('.rxk') || {}).innerText || ''), null, { timeout: 8000 });
  return p;
});
await test('refill dates: the last ten days, a late collection, days off, and the holidays', async () => {
  const p = await open('?view=batch'); await p.waitForSelector('[data-bmode="date"]'); await p.click('[data-bmode="date"]'); await p.waitForSelector('.rxd .rxw article');
  const v = await p.evaluate(() => { const d = (s) => rxNo(s), f = (a) => a.map((x) => [rxIso(x.from), rxIso(x.to), rxIso(x.s), rxIso(x.e)].join(' ')); return { a: f(rxFills(d('2026-11-02'), 28, 3)), b: f(rxFills(d('2026-11-02'), 28, 3, [d('2026-12-05')])), w: ['2026-10-10', '2027-02-04', '2027-01-01', '2026-12-28', '2028-04-04'].map((s) => rxIso(rxWork(d(s)))) }; });
  ok(v.a[1] === '2026-11-20 2026-11-29 2026-11-30 2026-12-27' && v.a[2] === '2026-12-18 2026-12-27 2026-12-28 2027-01-24', 'the windows: ' + v.a.join(' | '));
  ok(v.b[1].endsWith('2026-12-05 2027-01-01'), 'a late collection: ' + v.b.join(' | '));
  ok(v.w.join() === '2026-10-12,2027-02-11,2027-01-04,2026-12-28,2028-04-05', 'the next working day: ' + v.w.join());
  ok(await p.locator('.rxd input[type="date"].dd-n').count() === 3 && /還沒領/.test(await p.innerText('.rxd')) && await p.locator('.rxd a[href*="L0060009"]').count() === 3, 'raw date boxes, or no source');
  await p.click('[data-rxk="plain"]'); await p.waitForTimeout(200); ok(/最後領藥日/.test(await p.innerText('.rxd')), 'an ordinary prescription');
  return p;
});
await test('a name with a lost character is mended from the licence, and the start page lists what is short', async () => {
  const p = await open('', false, LOCALE, { swap: { 'nhi-paid.json': (d) => { const c = Object.fromEntries(d.cols.map((k, i) => [k, i])), r = d.rows.find((x) => x[c.code] === 'A036349100'); r[c.zh] = r[c.zh].replace(/[\u4e00-\u9fff]/, '?'); return d; } } });
  await p.evaluate(() => loadFda()); await p.waitForTimeout(300); const z = await p.evaluate(() => { const r = nhiD.byCode.get('A036349100'); return [r[N.zh], licOf(r)[F.zh]]; }); ok(!/\?/.test(z[0]), 'still broken: ' + z.join(' / '));
  await p.waitForFunction(() => { const b = document.getElementById('rxShort'); return b && !b.querySelector('.gh') && b.textContent.trim(); }, null, { timeout: 15000 });
  await p.click('[data-home="batch:date"]'); await p.waitForSelector('.rxd', { timeout: 8000 }); ok(await p.locator('[data-bmode="date"][aria-pressed="true"], [data-bmode="date"][aria-selected="true"], [data-bmode="date"].on').count() === 1, 'the button for refill dates opens another page');
  return p;
});
await browser.close();
const bad = results.filter(([, v]) => !v);
if (!results.length) { console.log('No test ran.'); process.exit(1); }
if (bad.length) { console.log(`\n${bad.length} of ${results.length} drug-lookup tests failed.`); process.exit(1); }
console.log(`\nAll ${results.length} drug-lookup tests passed.`);
