// Small pre-computed summary for the drug lookup's home screen, so a first visit does not have to download the
// 3.5 MB price history and the shortage file just to draw two cards.
//   summary.json  { v, end, months, act: {add, down, up, off, short, back}, claims: {year, atc: {ATC code: claims}} }
//     act     per month for the 12 months up to the build: items newly listed (or relisted), price cuts, price
//             rises, delistings (from hist.json), shortage notices still open and recoveries (from alerts.json)
//     claims  NHI claims in the latest full year, added up per ATC code of the reimbursed items (from usage.json)
// Usage: node .github/scripts/tw-drug-summary.mjs <dataDir>
// Run last, after tw-drug-rules.mjs: it reads the finished files and does not change the data version, since
// everything in it follows from files the version already covers.
import fs from 'node:fs';
import path from 'node:path';

const [dir] = process.argv.slice(2);
if (!dir) { console.error('usage: tw-drug-summary.mjs <dataDir>'); process.exit(1); }
const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
const meta = read('meta.json');
if (!meta) { console.error('no meta.json in ' + dir); process.exit(1); }

// the 12 months ending with the month of the build
const end = String(meta.built).slice(0, 7);
const months = []; { let [y, m] = end.split('-').map(Number); for (let i = 0; i < 12; i++) { months.unshift(`${y}-${String(m).padStart(2, '0')}`); m--; if (!m) { m = 12; y--; } } }
const idx = new Map(months.map((m, i) => [m, i])), zero = () => months.map(() => 0);
const act = { add: zero(), down: zero(), up: zero(), off: zero(), short: zero(), back: zero() };

// prices: "YYYYMMDD:price;…" per NHI code, oldest first (the same reading as the page's own fallback)
const hist = read('hist.json');
if (hist) {
  const first = months[0].replace('-', '');
  for (const s of Object.values(hist.hist)) {
    const lastDate = s.slice(s.lastIndexOf(';') + 1, s.lastIndexOf(';') + 7);
    if (lastDate < first) continue;
    let prev = null;
    for (const x of s.split(';')) {
      const t = x.slice(0, 8), p = +x.slice(9), i = idx.get(`${t.slice(0, 4)}-${t.slice(4, 6)}`);
      if (i != null) {
        if (prev == null || (prev === 0 && p > 0)) act.add[i]++;
        else if (p === 0 && prev > 0) act.off[i]++;
        else if (p < prev) act.down[i]++;
        else if (p > prev) act.up[i]++;
      }
      prev = p;
    }
  }
}
const alerts = read('alerts.json');
if (alerts) {
  for (const s of Object.values(alerts.short || {})) { const i = idx.get(String(s[0]).slice(0, 7)); if (i != null) act.short[i]++; }
  for (const s of Object.values(alerts.recovered || {})) { const i = idx.get(String(s[0]).slice(0, 7)); if (i != null) act.back[i]++; }
}

// claims per ATC code, latest full year, reimbursed items only (what the treemap shows)
let claims = null;
const usage = read('usage.json'), nhi = read('nhi-paid.json') || read('nhi.json');
if (usage && nhi && usage.years && usage.years.length) {
  const yi = usage.years.map((y, i) => (y.partial ? -1 : i)).filter((i) => i >= 0).pop();
  if (yi != null) {
    const c = {}; nhi.cols.forEach((k, i) => (c[k] = i));
    const atc = {};
    for (const r of nhi.rows) {
      if (!(r[c.price] > 0)) continue;
      const q = ((usage.q[r[c.code]] || [])[yi] || [0])[0] || 0;
      if (!q) continue;
      const k = r[c.atc] || '';
      atc[k] = (atc[k] || 0) + q;
    }
    claims = { year: usage.years[yi].year, atc };
  }
}

const out = { v: meta.v, end, months, act, hasAlerts: !!alerts, claims };
const s = JSON.stringify(out);
fs.writeFileSync(path.join(dir, 'summary.json'), s);
meta.counts.summary = 1;
fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify(meta));
console.log(`summary.json ${(s.length / 1024).toFixed(1)} KB: ${months[0]}…${end}, claims ${claims ? claims.year + ' on ' + Object.keys(claims.atc).length + ' ATC codes' : 'none'}`);
