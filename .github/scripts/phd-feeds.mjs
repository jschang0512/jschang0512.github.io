// Builds phd.json for /phd/ from Google Alerts RSS feeds.
// Feeds: PHD_FEEDS (one feed URL per line; kept in a repository secret because the URLs carry the Google
// account's alert ids) or FEED_FILES (local Atom files, one path per line, for tests).
// PREV is last run's phd.json (kept items keep their first-seen date); OUT is where the new one is written.
//   PHD_FEEDS="https://www.google.com/alerts/feeds/..." PREV=prev.json OUT=phd.json node .github/scripts/phd-feeds.mjs
// Each entry is kept only if it reads like a PhD / doctoral / studentship advert, gets its real link back from
// Google's redirect, is matched to the three topics, and has a deadline and institution read out when the text
// gives them. Entries are merged by link and by title, kept 120 days, and dropped once their deadline has passed.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const KEEP_DAYS = 120;

// ---------- text ----------
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export function decode(s) {
  return String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return NAMED[e.toLowerCase()] ?? m;
  });
}
// Google Alerts titles and snippets are HTML (with <b> around the matched words) escaped once more inside the XML
export const plain = (s) => decode(decode(String(s ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// ---------- Atom / RSS ----------
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? m[1] : ''; };
export function parseFeed(xml) {
  const alert = plain(tag(xml.replace(/<entry\b[\s\S]*$/i, ''), 'title')).replace(/^Google (Alert|快訊)\s*[-–:]\s*/i, '');
  const blocks = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  return blocks.map((b) => {
    const href = (b.match(/<link\b[^>]*href="([^"]+)"/i) || [])[1] || tag(b, 'link');
    return {
      alert,
      title: plain(tag(b, 'title')),
      url: realUrl(decode(href.trim())),
      text: plain(tag(b, 'content') || tag(b, 'summary') || tag(b, 'description')),
      date: (tag(b, 'published') || tag(b, 'updated') || tag(b, 'pubDate')).trim(),
    };
  }).filter((e) => e.title && /^https?:\/\//.test(e.url));
}
// https://www.google.com/url?rct=j&sa=t&url=REAL&ct=ga... → REAL, without tracking parameters
export function realUrl(u) {
  try {
    let url = new URL(u);
    if (/(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.pathname === '/url') url = new URL(url.searchParams.get('url') || url.searchParams.get('q'));
    for (const k of [...url.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) url.searchParams.delete(k);
    url.hash = '';
    return url.toString();
  } catch { return u; }
}

// ---------- reading the advert ----------
const PHD = /\b(ph\.?\s?d|d\.?phil|doctoral|doctorate|studentships?|research degree)\b|博士/i;
const NOT_PHD_TITLE = /\b(post-?doc(toral)?|lecturer|professor|research (fellow|associate|assistant|scientist)|faculty|tenure)\b/i;
const PHD_TITLE = /\b(ph\.?\s?d|d\.?phil|doctoral (candidate|student|researcher|position|fellow|programme|program)|studentships?)\b|博士/i;
const NEWS = /\b(defends?|defended|graduates?|awarded (his|her|their)|alumn|obituary|wins? (an? )?award|thesis defen[cs]e)\b/i;
export function isPhd(e) {
  const t = e.title, all = t + ' ' + e.text;
  if (!PHD.test(all)) return false;
  if (NOT_PHD_TITLE.test(t) && !PHD_TITLE.test(t)) return false;
  if (NEWS.test(t) && !/\b(studentship|position|vacanc|opportunit|apply|funded)\b/i.test(t)) return false;
  return true;
}

export const TOPICS = {
  pe: /pharmaco-?epidemiolog|pharmacovigilance|drug safety|medication safety|drug utili[sz]ation|prescri(bing|ption)|adverse drug|comparative effectiveness|real[- ]world evidence|\bRWE\b|target trial|pharmacoeconom|medicines? (use|safety|optimi)|vaccine safety|藥物流行病/i,
  ebm: /evidence[- ]based|evidence synthesis|systematic reviews?|meta-?analys|network meta|umbrella review|\bGRADE\b|guidelines?|health technology assessment|\bHTA\b|cochrane|living review|實證醫學/i,
  db: /electronic (health|medical|patient) records?|\bEHRs?\b|\bEMRs?\b|claims (data|database)|insurance (data|database|claims)|registr(y|ies)|routinely collected|real[- ]world data|\bRWD\b|data ?linkage|linked data|health data|population[- ]based|biobank|\bCPRD\b|\bOMOP\b|\bOHDSI\b|\bSAIL\b|\bNHIRD\b|big data|cohort stud|clinical (data|database)|資料庫/i,
};
export const topicsOf = (e) => Object.keys(TOPICS).filter((k) => TOPICS[k].test(e.alert + ' ' + e.title + ' ' + e.text));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y, m, d) => {
  if (!(y > 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCMonth() === m - 1 ? dt.toISOString().slice(0, 10) : null;
};
function dateIn(s) {
  let m;
  if ((m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]{3,9})\.?,?\s+(\d{4})\b/))) { const i = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()); if (i >= 0) return iso(+m[3], i + 1, +m[1]); }
  if ((m = s.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/))) { const i = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); if (i >= 0) return iso(+m[3], i + 1, +m[2]); }
  if ((m = s.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/))) return iso(+m[1], +m[2], +m[3]);
  if ((m = s.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/))) return iso(+m[3], +m[2], +m[1]); // day first, as UK and European adverts write it
  if ((m = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/))) return iso(+m[1], +m[2], +m[3]);
  return null;
}
export function deadlineOf(text) {
  const re = /(deadline|closing date|closes?( on)?|apply by|applications? (are )?due|due date|submission date|until|截止)[^.;]{0,60}/gi;
  let m;
  while ((m = re.exec(text))) { const d = dateIn(m[0]); if (d) return d; }
  return null;
}
const ORG = /\b(University of [A-Z][\w'’.-]*(?:\s+(?:of\s+|and\s+)?[A-Z][\w'’.-]*){0,3}|(?:[A-Z][\w'’.-]*\s+){1,3}(?:University|Universit[ée]|Universiteit|Universität|Institutet|Institute|College London|School of [A-Z][\w-]*(?:\s+[A-Z&][\w-]*){0,3}|Medical Center|Medical Centre|Hospital)|Imperial College London|King's College London|London School of Hygiene (?:&|and) Tropical Medicine|LSHTM|Karolinska Institutet|ETH Zurich|KU Leuven)\b/;
export function orgOf(e) {
  for (const s of [e.title, e.text]) { const m = s.match(ORG); if (m) return m[0].replace(/^(The|At|In|For|With|And)\s+/i, '').trim(); }
  return '';
}
export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const titleKey = (t) => t.toLowerCase().replace(/\s[-–|]\s[^-–|]*$/, '').replace(/[^a-z0-9一-鿿]+/g, '');
const urlKey = (u) => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '').toLowerCase();
const idOf = (u) => createHash('sha1').update(urlKey(u)).digest('hex').slice(0, 10);

// ---------- merging ----------
export function build(entries, prev, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const cutoff = new Date(now - KEEP_DAYS * 864e5).toISOString().slice(0, 10);
  const items = new Map(), byTitle = new Map();
  const put = (it) => { items.set(it.id, it); byTitle.set(titleKey(it.title), it.id); };
  for (const it of prev?.items || []) put({ ...it });
  const fresh = new Set();
  for (const e of entries) {
    if (!isPhd(e)) continue;
    const id = idOf(e.url), same = items.get(id) || items.get(byTitle.get(titleKey(e.title)));
    const topics = topicsOf(e), deadline = deadlineOf(e.title + ' ' + e.text), org = orgOf(e);
    if (same) {
      same.last = today;
      same.topics = [...new Set([...same.topics, ...topics])].sort();
      same.alerts = [...new Set([...(same.alerts || []), e.alert].filter(Boolean))];
      if (!same.deadline && deadline) same.deadline = deadline;
      if (!same.org && org) same.org = org;
      continue;
    }
    put({ id, title: e.title, url: e.url, host: hostOf(e.url), org, snippet: e.text.slice(0, 320), topics: topics.sort(), deadline, alerts: e.alert ? [e.alert] : [], first: today, last: today });
    fresh.add(id);
  }
  const kept = [...items.values()].filter((it) => it.first >= cutoff && !(it.deadline && it.deadline < today));
  kept.sort((a, b) => b.first.localeCompare(a.first) || a.title.localeCompare(b.title));
  return { added: kept.filter((it) => fresh.has(it.id)).length, items: kept };
}

// ---------- run ----------
async function main() {
  const lines = (s) => String(s || '').split(/\r?\n/).map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
  const urls = lines(process.env.PHD_FEEDS), files = lines(process.env.FEED_FILES);
  if (!urls.length && !files.length) { console.error('No feeds: set PHD_FEEDS (or FEED_FILES for a local test).'); process.exit(2); }
  const prev = process.env.PREV && existsSync(process.env.PREV) ? JSON.parse(readFileSync(process.env.PREV, 'utf8')) : null;
  const entries = [], failed = [];
  for (const f of files) entries.push(...parseFeed(readFileSync(f, 'utf8')));
  for (const [i, u] of urls.entries()) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': 'phd-feed-reader (GitHub Actions)' }, signal: AbortSignal.timeout(30000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const got = parseFeed(await r.text());
      console.log(`feed ${i + 1}: ${got.length} entries${got[0]?.alert ? ' (' + got[0].alert + ')' : ''}`);
      entries.push(...got);
    } catch (err) { failed.push(i + 1); console.log(`::warning::feed ${i + 1} could not be read: ${err.message}`); }
  }
  if (urls.length && failed.length === urls.length && !files.length) { console.error('No feed could be read; keeping the previous data.'); process.exit(3); }
  const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
  const { added, items } = build(entries, prev, now);
  const out = { updated: now.toISOString(), feeds: urls.length + files.length, failed: failed.length, added, items };
  writeFileSync(process.env.OUT || 'phd.json', JSON.stringify(out));
  console.log(`${entries.length} entries read, ${added} new PhD adverts, ${items.length} kept`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
