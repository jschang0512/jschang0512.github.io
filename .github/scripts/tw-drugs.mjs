// Builds the Taiwan drug data used by Research-toolkit/drugs/ and Research-toolkit/codelist/.
// Sources (Open Government Data License, Taiwan, v1.0; attribution is shown on both pages):
//   NHI  健保用藥品項       https://info.nhi.gov.tw/api/iode0000s01/Dataset?rId=A21030000I-E41001-001  (CSV, ~95 MB)
//   TFDA 全部藥品許可證資料集 https://data.fda.gov.tw/data/opendata/export/36/csv                         (zipped CSV)
// Usage: node .github/scripts/tw-drugs.mjs <nhi.csv> <fda.csv> [outDir] [appearance.csv] [leaflets.csv]
// Any input can instead be the previous week's JSON (nhi.json, fda.json, extra.json from the tw-drugs-data branch):
// a source that could not be downloaded then keeps last week's data while the others are refreshed.
// Output (outDir, default Research-toolkit/data/tw-drugs/):
//   nhi-paid.json  NHI drug codes reimbursed now, and the delisted ones with a price announced for a later date
//                  (loaded first: most searches need only these)
//   nhi-rest.json  the other NHI drug codes, no longer reimbursed (price 0), loaded when someone asks for them
//   fda.json       licences that are still valid, plus cancelled ones that an NHI code still points to (short fields)
//   fda-more.json  indication and package text per licence (loaded when a drug is opened)
//   fda-paid.json / fda-rest.json, fda-more-paid.json / fda-more-rest.json  the same, split into the licences
//                  that reimbursed NHI codes point to (loaded first) and all the others (on request)
//   hist.json  price history per NHI code (loaded only when someone opens it)
//   extra.json appearance (shape, colour, markings, photo) and leaflet / carton links per licence, from
//              TFDA 藥品外觀資料集 (export/42) and 藥品仿單外盒資料集 (export/39); loaded when a drug is opened
//   meta.json  build date, row counts and column names
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [nhiFile, fdaFile, outArg, looksFile, leafletFile] = process.argv.slice(2);
if (!nhiFile || !fdaFile) { console.error('usage: tw-drugs.mjs <nhi.csv> <fda.csv> [outDir] [appearance.csv] [leaflets.csv]'); process.exit(1); }
const OUT = outArg || 'Research-toolkit/data/tw-drugs';

function parseCSV(s) {
  s = s.replace(/^﻿/, '');
  const rows = []; let r = [], f = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { r.push(f); f = ''; }
    else if (c === '\n') { r.push(f.replace(/\r$/, '')); rows.push(r); r = []; f = ''; }
    else f += c;
  }
  if (f || r.length) { r.push(f); rows.push(r); }
  const head = rows[0].map((h) => h.trim());
  return { head, rows: rows.slice(1).filter((x) => x.length >= head.length - 2) };
}
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
// ROC dates: '  960901' → 2007-09-01, '1040201' → 2015-02-01, 9991231 → '' (open-ended)
const roc = (v) => {
  const t = String(v || '').trim();
  if (!/^\d{6,7}$/.test(t) || t === '9991231') return '';
  const y = +t.slice(0, -4) + 1911;
  return `${y}-${t.slice(-4, -2)}-${t.slice(-2)}`;
};
const ymd = (v) => { const m = String(v || '').trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/); return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : ''; };
const num = (v) => { const n = parseFloat(String(v).trim()); return Number.isFinite(n) ? n : 0; };

const isJson = (p) => /\.json$/i.test(String(p || ''));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const reused = [];
const NHI_COLS = ['code', 'en', 'zh', 'ingredient', 'price', 'priceSince', 'firstListed', 'lastPaidPrice', 'lastPaidSince', 'vendor', 'maker', 'form', 'class', 'group', 'atc', 'ruleChapters', 'ruleFiles', 'licId', 'single', 'strength', 'next'];
const FDA_COLS = ['licence', 'status', 'cancelDate', 'cancelReason', 'validUntil', 'issued', 'zh', 'en', 'indication', 'form', 'package', 'category', 'controlled', 'ingredients', 'applicant', 'maker', 'country', 'licId'];
// the long text fields go to fda-more.json, read only when a drug is opened
const FDA_MORE = ['indication', 'package'];
// bump when the files change shape, so the next run publishes even if the content did not change
const FORMAT = 5;

/* ---------- NHI ---------- */
let nhi = [], hist = {};
if (isJson(nhiFile)) {
  const dir = path.dirname(nhiFile), paid = path.join(dir, 'nhi-paid.json'), rest = path.join(dir, 'nhi-rest.json');
  const parts = fs.existsSync(paid) ? [readJson(paid), fs.existsSync(rest) ? readJson(rest) : { cols: NHI_COLS, rows: [] }] : [readJson(nhiFile)];
  // last week's rows may lack a column added since; any other difference would put values in the wrong place
  parts.forEach((p) => { if (JSON.stringify(p.cols) !== JSON.stringify(NHI_COLS.slice(0, p.cols.length)) || p.cols.length < 20) throw new Error('previous NHI data has other columns'); });
  nhi = parts.flatMap((p) => p.rows).map((r) => { const x = r.slice(0, NHI_COLS.length); while (x.length < NHI_COLS.length) x.push(''); return x; }).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const h = path.join(path.dirname(nhiFile), 'hist.json'); if (fs.existsSync(h)) hist = readJson(h).hist || {};
  reused.push('nhi');
} else {
const N = parseCSV(fs.readFileSync(nhiFile, 'utf8'));
const ni = (k) => { const i = N.head.indexOf(k); if (i < 0) throw new Error('NHI column missing: ' + k); return i; };
const C = { code: ni('藥品代號'), en: ni('藥品英文名稱'), zh: ni('藥品中文名稱'), ing: ni('成分'), amt: ni('規格量'), unit: ni('規格單位'), mix: ni('單複方'), price: ni('支付價'),
  from: ni('有效起日'), to: ni('有效迄日'), vendor: ni('藥商'), maker: ni('製造廠名稱'), form: ni('劑型'), cls: ni('藥品分類'), grp: ni('分類分組名稱'), atc: ni('ATC代碼'),
  rule: ni('給付規定章節'), link: ni('藥品代碼超連結'), ruleLink: ni('給付規定章節連結') };

const byCode = new Map();
for (const r of N.rows) {
  const code = clean(r[C.code]); if (!code) continue;
  let e = byCode.get(code); if (!e) byCode.set(code, (e = { rows: [] }));
  e.rows.push(r);
}
for (const [code, e] of byCode) {
  const rs = e.rows.map((r) => ({ r, from: roc(r[C.from]), open: String(r[C.to]).trim() === '9991231', price: num(r[C.price]) }))
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const cur = rs.find((x) => x.open) || rs[rs.length - 1];
  const r = cur.r;
  const paid = rs.filter((x) => x.price > 0);
  const lastPaid = paid.length ? paid[paid.length - 1] : null;
  const lic = (String(r[C.link]).match(/licId=(\d{8})/) || [])[1] || '';
  const ruleFiles = String(r[C.ruleLink] || '').split(',').map((u) => (u.match(/DurgFileName=([^&,]+)/) || [])[1] || '').filter(Boolean).join(',');
  const amt = clean(r[C.amt]), unit = clean(r[C.unit]);
  nhi.push([
    code, clean(r[C.en]), clean(r[C.zh]), clean(r[C.ing]),
    cur.price, cur.from, rs[0].from,
    cur.price > 0 || !lastPaid ? 0 : lastPaid.price, cur.price > 0 || !lastPaid ? '' : lastPaid.from,
    clean(r[C.vendor]), clean(r[C.maker]), clean(r[C.form]), clean(r[C.cls]), clean(r[C.grp]), clean(r[C.atc]).toUpperCase(),
    clean(r[C.rule]), ruleFiles, lic, clean(r[C.mix]), amt ? (amt + (unit ? ' ' + unit : '')) : '', '',
  ]);
  // keep only the rows where the price changed
  const h = []; let last = null;
  for (const x of rs) { if (x.price !== last) { h.push((x.from || '').replace(/-/g, '') + ':' + x.price); last = x.price; } }
  if (h.length > 1) hist[code] = h.join(';');
}
nhi.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
/* The NHI list announces prices before they start: the row that is open-ended may begin next month. 'price' is the price in effect on the
   day of the build, and 'next' the first change still to come ("2027-02-01:8733"; a price of 0 is a delisting). An item with no price in
   effect yet (newly listed from a later date) keeps its announced price and date. Done for reused rows as well, so a date that has come
   takes effect even in a week the list could not be downloaded. */
{
  const today = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10), iso = (d) => (d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '');
  const K = Object.fromEntries(NHI_COLS.map((c, i) => [c, i])); let ahead = 0;
  for (const r of nhi) {
    r[K.next] = '';
    const h = (hist[r[K.code]] || '').split(';').filter(Boolean).map((x) => ({ date: iso(x.slice(0, x.indexOf(':'))), price: +x.slice(x.indexOf(':') + 1) }));
    const later = h.filter((x) => x.date > today), past = h.filter((x) => x.date <= today);
    if (!h.length || !past.length || (!later.length && r[K.priceSince] <= today)) continue;
    const cur = past[past.length - 1], paid = past.filter((x) => x.price > 0).pop();
    if (later.length) { r[K.next] = later[0].date + ':' + later[0].price; ahead++; }
    r[K.price] = cur.price; r[K.priceSince] = cur.date;
    r[K.lastPaidPrice] = cur.price > 0 || !paid ? 0 : paid.price; r[K.lastPaidSince] = cur.price > 0 || !paid ? '' : paid.date;
  }
  console.log('prices announced for a later date:', ahead);
}

/* ---------- TFDA licences ---------- */
let fda = [], typeMap = {};
if (isJson(fdaFile)) {
  const p = readJson(fdaFile), more = path.join(path.dirname(fdaFile), 'fda-more.json');
  if (JSON.stringify(p.cols) === JSON.stringify(FDA_COLS)) fda = p.rows;   // first version: everything in one file
  else {
    // split version: put the long fields back where FDA_COLS has them
    const m = fs.existsSync(more) ? readJson(more) : { cols: FDA_MORE, more: {} };
    fda = p.rows.map((r) => { const o = {}; p.cols.forEach((c, i) => (o[c] = r[i])); const x = m.more[o.licence] || []; m.cols.forEach((c, i) => (o[c] = x[i] || '')); return FDA_COLS.map((c) => o[c] ?? ''); });
  }
  const m = path.join(path.dirname(fdaFile), 'meta.json'); if (fs.existsSync(m)) typeMap = readJson(m).licTypes || {};
  reused.push('fda');
} else {
const F = parseCSV(fs.readFileSync(fdaFile, 'utf8'));
const fi = (k) => { const i = F.head.indexOf(k); if (i < 0) throw new Error('TFDA column missing: ' + k); return i; };
const D = { no: fi('許可證字號'), st: fi('註銷狀態'), cd: fi('註銷日期'), cr: fi('註銷理由'), valid: fi('有效日期'), issue: fi('發證日期'), zh: fi('中文品名'), en: fi('英文品名'),
  ind: fi('適應症'), form: fi('劑型'), pack: fi('包裝'), cat: fi('藥品類別'), ctrl: fi('管制藥品分類級別'), ing: fi('主成分略述'), app: fi('申請商名稱'), maker: fi('製造商名稱'), country: fi('製造廠國別') };
const lic = F.rows.map((r) => {
  const m = clean(r[D.no]).match(/^(.*?)字第0*(\d+)號$/);
  return m ? { r, pre: m[1], num: +m[2] } : null;
}).filter(Boolean);
// the two-digit type in NHI's licId (01 = 衛署藥製, 02 = 衛署藥輸, ...) is learnt from codes whose names match
const byNum = new Map(); lic.forEach((x) => { const a = byNum.get(x.num) || []; a.push(x); byNum.set(x.num, a); });
const vote = {};
const squash = (s) => String(s || '').replace(/[\s"「」]/g, '');
for (const row of nhi) {
  if (!row[17]) continue;
  const t = row[17].slice(0, 2), n = +row[17].slice(2);
  const zh = squash(row[2]);
  for (const x of byNum.get(n) || []) {
    const fz = squash(x.r[D.zh]);
    if (zh && fz && (zh.includes(fz) || fz.includes(zh) || zh.slice(-6) === fz.slice(-6))) { const k = t + '\t' + x.pre; vote[k] = (vote[k] || 0) + 1; }
  }
}
Object.entries(vote).sort((a, b) => b[1] - a[1]).forEach(([k, n]) => { const [t, pre] = k.split('\t'); if (!typeMap[t] && n >= 3) typeMap[t] = pre; });
const preToType = {}; Object.entries(typeMap).forEach(([t, pre]) => { if (!preToType[pre]) preToType[pre] = t; });
const licKey = (pre, n) => pre + '|' + n;
const licByKey = new Map(lic.map((x) => [licKey(x.pre, x.num), x]));
const wanted = new Set();
for (const row of nhi) {
  if (!row[17]) continue;
  const pre = typeMap[row[17].slice(0, 2)]; const x = pre && licByKey.get(licKey(pre, +row[17].slice(2)));
  if (x) wanted.add(x);
}
fda = lic.filter((x) => !clean(x.r[D.st]) || wanted.has(x)).map((x) => {
  const r = x.r; const t = preToType[x.pre];
  return [clean(r[D.no]), clean(r[D.st]), ymd(r[D.cd]), clean(r[D.cr]), ymd(r[D.valid]), ymd(r[D.issue]), clean(r[D.zh]), clean(r[D.en]), clean(r[D.ind]),
    clean(r[D.form]), clean(r[D.pack]), clean(r[D.cat]), clean(r[D.ctrl]), clean(r[D.ing]).replace(/;;/g, '; '), clean(r[D.app]), clean(r[D.maker]), clean(r[D.country]),
    t ? t + String(x.num).padStart(6, '0') : ''];
});
}

/* ---------- TFDA appearance and leaflets (optional inputs) ---------- */
const keepLic = new Set(fda.map((r) => r[0]));
const MCP = 'https://mcp.fda.gov.tw/';
const short = (u) => String(u || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => (x.startsWith(MCP) ? x.slice(MCP.length) : x));
let looks = {}, leaflets = {};
if (isJson(looksFile) && fs.existsSync(looksFile)) { looks = readJson(looksFile).looks || {}; reused.push('appearance'); }
else if (looksFile && fs.existsSync(looksFile)) {
  const L = parseCSV(fs.readFileSync(looksFile, 'utf8'));
  const li = (k) => { const i = L.head.indexOf(k); if (i < 0) throw new Error('appearance column missing: ' + k); return i; };
  const c = ['許可證字號', '形狀', '特殊劑型', '顏色', '特殊氣味', '刻痕', '外觀尺寸', '標註一', '標註二', '外觀圖檔連結'].map(li);
  for (const r of L.rows) {
    const no = clean(r[c[0]]); if (!keepLic.has(no)) continue;
    (looks[no] = looks[no] || []).push([...c.slice(1, 9).map((i) => clean(r[i])), short(r[c[9]])[0] || '']);
  }
}
if (isJson(leafletFile) && fs.existsSync(leafletFile)) { leaflets = readJson(leafletFile).leaflets || {}; reused.push('leaflets'); }
else if (leafletFile && fs.existsSync(leafletFile)) {
  const L = parseCSV(fs.readFileSync(leafletFile, 'utf8'));
  const li = (k) => { const i = L.head.indexOf(k); if (i < 0) throw new Error('leaflet column missing: ' + k); return i; };
  const [cn, ci, cb] = ['許可證字號', '仿單圖檔連結', '外盒圖檔連結'].map(li);
  for (const r of L.rows) {
    const no = clean(r[cn]); if (!keepLic.has(no)) continue;
    const ins = short(r[ci]), box = short(r[cb]);
    if (ins.length || box.length) leaflets[no] = [ins, box];
  }
}
const LOOK_COLS = ['shape', 'special', 'colour', 'smell', 'score', 'size', 'mark1', 'mark2', 'photo'];

/* ---------- write ---------- */
fs.mkdirSync(OUT, { recursive: true });
const w = (f, o) => { const s = JSON.stringify(o); fs.writeFileSync(path.join(OUT, f), s); return (s.length / 1e6).toFixed(1) + ' MB'; };
const meta = {
  built: new Date().toISOString().slice(0, 10),
  counts: { nhiCodes: nhi.length, nhiPaid: nhi.filter((r) => r[4] > 0).length, licences: fda.length, licencesValid: fda.filter((r) => !r[1]).length },
  licTypes: typeMap,
  nhiCols: NHI_COLS, fdaCols: FDA_COLS,
  reused,   // sources that could not be downloaded this time and kept last week's data
};
// the version follows the content, so an unchanged week leaves the data files byte-identical
const v = crypto.createHash('sha1').update(JSON.stringify([FORMAT, nhi, fda, looks, leaflets])).digest('hex').slice(0, 10);
meta.v = v; meta.format = FORMAT;
const iPrice = NHI_COLS.indexOf('price'), iNext = NHI_COLS.indexOf('next');
// A delisted item with a price announced goes into the first file too: its day may come before the next build, and a normal search
// reads only that file. The page puts the price into effect on its day (inEffect in twdrugs.js); until then it is 0 and is not listed
const inFirst = (r) => r[iPrice] > 0 || +String(r[iNext]).slice(11) > 0;
console.log('nhi-paid.json', w('nhi-paid.json', { v, cols: NHI_COLS, rows: nhi.filter(inFirst) }));
console.log('nhi-rest.json', w('nhi-rest.json', { v, cols: NHI_COLS, rows: nhi.filter((r) => !inFirst(r)) }));
const coreCols = FDA_COLS.filter((c) => !FDA_MORE.includes(c)), coreIdx = coreCols.map((c) => FDA_COLS.indexOf(c)), moreIdx = FDA_MORE.map((c) => FDA_COLS.indexOf(c));
const more = {}; fda.forEach((r) => { const x = moreIdx.map((i) => r[i]); if (x.some(Boolean)) more[r[0]] = x; });
console.log('fda.json', w('fda.json', { v, cols: coreCols, rows: fda.map((r) => coreIdx.map((i) => r[i])) }));
console.log('fda-more.json', w('fda-more.json', { v, cols: FDA_MORE, more }));
// licences behind the codes of the first file come first; the full files above stay for older pages and as next week's fallback
const iLic = NHI_COLS.indexOf('licId'), fLic = FDA_COLS.indexOf('licId');
const paidIds = new Set(nhi.filter((r) => inFirst(r) && r[iLic]).map((r) => r[iLic]));
const isPaidLic = (r) => r[fLic] && paidIds.has(r[fLic]);
const pick = (keep) => { const o = {}; fda.forEach((r) => { if (keep(r) && more[r[0]]) o[r[0]] = more[r[0]]; }); return o; };
console.log('fda-paid.json', w('fda-paid.json', { v, cols: coreCols, rows: fda.filter(isPaidLic).map((r) => coreIdx.map((i) => r[i])) }));
console.log('fda-rest.json', w('fda-rest.json', { v, cols: coreCols, rows: fda.filter((r) => !isPaidLic(r)).map((r) => coreIdx.map((i) => r[i])) }));
console.log('fda-more-paid.json', w('fda-more-paid.json', { v, cols: FDA_MORE, more: pick(isPaidLic) }));
console.log('fda-more-rest.json', w('fda-more-rest.json', { v, cols: FDA_MORE, more: pick((r) => !isPaidLic(r)) }));
meta.counts.licencesPaid = fda.filter(isPaidLic).length;
meta.fdaCols = coreCols;
console.log('hist.json', w('hist.json', { v, hist }));
console.log('extra.json', w('extra.json', { v, base: MCP, lookCols: LOOK_COLS, looks, leaflets }));   // kept for pages cached before the split
// the same in two parts: appearance (small, read for the photos in the result list) and the leaflet and carton
// links (most of the size, read only when an item's licence tab is opened)
console.log('looks.json', w('looks.json', { v, base: MCP, lookCols: LOOK_COLS, looks }));
console.log('leaflets.json', w('leaflets.json', { v, base: MCP, leaflets }));
meta.counts.looks = Object.keys(looks).length; meta.counts.leaflets = Object.keys(leaflets).length; meta.counts.lookParts = 1;
w('meta.json', meta);  // written last: meta.v names the data version the pages load
console.log(JSON.stringify(meta.counts), 'licence types', Object.keys(typeMap).length, reused.length ? 'reused: ' + reused.join(', ') : 'all sources fresh');
