/* The figures behind the report on the first page of Research-toolkit/drugs/ (story.js): NHI drug use added up for every mix of
   its filters, so the page loads one small file instead of the whole drug list.
     node .github/scripts/tw-market.mjs <folder with nhi-paid, nhi-rest, hist, usage, meta .json> [out.json]
   Without an out.json it writes market.json into the folder and notes it in meta.json (the weekly job).
   Spending is an estimate: units claimed in a year × the NHI price in effect on 1 July of that year. */
import { readFileSync, writeFileSync } from 'node:fs';
const [dir, own] = process.argv.slice(2), out = own || `${dir}/market.json`;
if (!dir) { console.error('usage: tw-market.mjs <data folder> [out.json]'); process.exit(1); }
const load = (f) => JSON.parse(readFileSync(`${dir}/${f}.json`, 'utf8'));
const usage = load('usage'), hist = load('hist').hist, paid = load('nhi-paid'), rest = load('nhi-rest'), meta = load('meta');
const N = Object.fromEntries(paid.cols.map((c, i) => [c, i]));
const items = new Map([...paid.rows, ...rest.rows].map((r) => [r[N.code], r]));
const years = usage.years.filter((y) => !y.partial).map((y) => y.year), yi = years.map((y) => usage.years.findIndex((x) => x.year === y));

// price changes of one code, oldest first; a code without a history has the one price it is listed with
const steps = (code) => (hist[code] ? hist[code].split(';').map((e) => { const [d, p] = e.split(':'); return [d, +p]; }) : null);
function priceOn(code, ymd) {
  const s = steps(code);
  if (!s) { const r = items.get(code); return r ? (r[N.price] > 0 ? r[N.price] : r[N.lastPaidPrice] || 0) : 0; }
  let p = 0; for (const [d, v] of s) { if (d > ymd) break; p = v; }
  return p;
}
// claims can come after a delisting within the year: then the last price that was paid
const priceFor = (code, y) => priceOn(code, `${y}0701`) || (steps(code) || []).filter((x) => x[1] > 0 && x[0] <= `${y}1231`).map((x) => x[1]).pop() || (steps(code) || []).map((x) => x[1]).find((v) => v > 0) || 0;

const routeOf = (form) => (/注射|輸注|點滴|注入/.test(form) ? 'i' : /陰道|栓|眼|耳|鼻|吸入|外用|口內|直腸|舌下噴|透析|灌洗|洗|貼|乳膏|軟膏|凝膠|藥膠布|噴/.test(form) ? 'x' : /錠|膠囊|顆粒|糖漿|內服|口服|散|粉|丸|懸液|液劑|酏|滴劑|膜/.test(form) ? 'o' : 'x');
const kindOf = (c) => (/^(研發廠|BE對照品)/.test(c) ? 0 : /學名藥/.test(c) ? 1 : /生物相似/.test(c) ? 2 : -1);
// the substance as the list writes it, without strength, salt in brackets and synonyms
const SALT = /\b(hcl|hbr|\dhcl|hydrochloride|hydrobromide|sodium|potassium|calcium|magnesium|maleate|besylate|mesylate|tartrate|bitartrate|succinate|fumarate|hemifumarate|citrate|acetate|sulfate|phosphate|tromethamine|dihydrate|monohydrate|trihydrate|sesquihydrate|anhydrous|hydrous|dimaleate|ethanesulfonate|medoxomil|dipropionate|propionate)\b/gi;
const unsalt = (s) => { const t = s.replace(SALT, ' ').replace(/\s+/g, ' ').trim(); return t.length > 3 && !/^(chloride|lactate|bicarbonate|gluconate|carbonate|oxide|hydroxide)$/i.test(t) ? t : s; };
// brackets go first, the inner ones before the outer ones: some hold a + of their own
const bare = (s) => { let t = s, u; do { u = t; t = t.replace(/\([^()]*\)/g, ' '); } while (t !== u); return t; };
const nameOf = (ing) => bare(String(ing || '').replace(/ A\+B\b/i, ' A/B')).split('+').map((p) => unsalt(p.replace(/\(.*$/, ' ').replace(/\s\.?\d.*$/, '').replace(/ as .*$/i, '').replace(/ [,=].*$/, '')).replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean).slice(0, 3).join(' + ');

const ATC = ['', ...'ABCDGHJLMNPRSV'], ROUTE = ['', 'o', 'i', 'x'], PY0 = 2016, pyears = [];
for (let y = PY0; `${y}-07-01` <= meta.built; y++) pyears.push(y);
const cube = new Map(); // key "A|o" → what is added up for it
const cell = (k) => { if (!cube.has(k)) cube.set(k, { y: years.map(() => [0, 0, 0]), mix: years.map(() => [[0, 0], [0, 0], [0, 0]]), sub: years.map(() => new Map()), rel: pyears.map(() => []) }); return cube.get(k); };
const label = new Map(); let noPrice = 0; // substance code → its names, each with the money behind it
for (const [code, q] of Object.entries(usage.q)) {
  const r = items.get(code); if (!r) continue;
  const atc = r[N.atc] || '', a = atc[0] || 'V', ro = routeOf(r[N.form] || ''), kd = kindOf(r[N.class] || ''), sub = atc.length >= 7 ? atc.slice(0, 7) : `?${nameOf(r[N.ingredient])}`;
  yi.forEach((ui, i) => {
    const n = (q[ui] || [0])[0]; if (!n) return;
    const p = priceFor(code, years[i]); if (!p) noPrice += n;
    const v = n * p, L = label.get(sub) || new Map(), nm = nameOf(r[N.ingredient]); L.set(nm, (L.get(nm) || 0) + v); label.set(sub, L);
    for (const k of [`|`, `${a}|`, `|${ro}`, `${a}|${ro}`]) {
      const c = cell(k); c.y[i][0] += v; c.y[i][1] += n; c.y[i][2]++;
      if (kd >= 0) { c.mix[i][kd][0] += v; c.mix[i][kd][1] += n; }
      const s = c.sub[i].get(sub) || [0, 0]; s[0] += v; s[1] += n; c.sub[i].set(sub, s);
    }
  });
}
// the same items through the years: on the list on 1 July of the first year and of every later one, first price = 100
for (const r of paid.rows) {
  if (!(r[N.price] > 0) || !hist[r[N.code]]) continue;
  const ps = pyears.map((y) => priceOn(r[N.code], `${y}0701`)); if (ps.some((p) => !(p > 0))) continue;
  const a = (r[N.atc] || 'V')[0], ro = routeOf(r[N.form] || '');
  for (const k of [`|`, `${a}|`, `|${ro}`, `${a}|${ro}`]) { const c = cell(k); ps.forEach((p, i) => c.rel[i].push((100 * p) / ps[0])); }
}
const q = (xs, f) => { const s = [...xs].sort((a, b) => a - b), i = (s.length - 1) * f, l = Math.floor(i); return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l); };
const names = [], nameIx = new Map(), ix = (s) => { const L = [...(label.get(s) || [[s, 1]])].sort((a, b) => b[1] - a[1]), t = L.reduce((a, b) => a + b[1], 0), n = L[0][0] + (L[0][1] < 0.9 * t ? ' 等' : ''); // several substances share the code: said so
  if (!nameIx.has(n)) { nameIx.set(n, names.length); names.push(n); } return nameIx.get(n); };
const RANKS = [1, 2, 3, 5, 10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500];
const r3 = (x) => +x.toFixed(4), cells = {};
for (const a of ATC) for (const ro of ROUTE) {
  const c = cube.get(`${a}|${ro}`); if (!c || !c.y.some((x) => x[0] > 0)) continue;
  cells[`${a}|${ro}`] = {
    y: c.y.map(([v, n, k]) => [Math.round(v / 1e4), Math.round(n), k]), // in ten thousand dollars, units, codes
    mix: c.mix.map((ks) => ks.map(([v, n]) => [Math.round(v / 1e4), Math.round(n)])),
    // by money, then by units: how many substances, the ten largest, and the share the first n of them hold
    top: c.sub.map((m) => [0, 1].map((w) => { const s = [...m].filter((x) => x[1][w] > 0).sort((x, y) => y[1][w] - x[1][w]), t = s.reduce((x, y) => x + y[1][w], 0); let run = 0, half = 0; const cum = s.map((x, i) => { run += x[1][w]; if (!half && run >= t / 2) half = i + 1; return run / t; }); return { n: s.length, half, l: s.slice(0, 10).map((x) => [ix(x[0]), w ? Math.round(x[1][1]) : Math.round(x[1][0] / 1e4), r3(x[1][w] / t)]), c: RANKS.map((k) => (k <= s.length ? r3(cum[k - 1]) : 1)) }; })),
    rel: c.rel[0].length >= 5 ? { n: c.rel[0].length, p: c.rel.map((xs) => [r3(q(xs, 0.5)), r3(q(xs, 0.25)), r3(q(xs, 0.75))]) } : null,
  };
}
const res = { built: meta.built, years, pyears, ranks: RANKS, names, cells };
writeFileSync(out, JSON.stringify(res));
if (!own) { meta.counts = { ...meta.counts, market: 1 }; writeFileSync(`${dir}/meta.json`, JSON.stringify(meta)); }
const all = cells['|'];
console.log(`${out}: ${(JSON.stringify(res).length / 1024).toFixed(0)} KB, ${Object.keys(cells).length} filter mixes; estimate ${years.map((y, i) => `${y} ${(all.y[i][0] / 1e4).toFixed(0)}`).join(', ')} (hundred million); units without a price ${noPrice}`);
