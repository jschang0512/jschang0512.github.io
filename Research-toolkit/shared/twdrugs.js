/* Taiwan drug data (NHI drug list + TFDA licences) shared by drugs/ and codelist/.
 * Built weekly by .github/workflows/tw-drugs.yml into the branch "tw-drugs-data", with a git tag per version.
 * meta.json is read fresh from raw.githubusercontent.com; the data files come through jsDelivr at that version's
 * tag (a fixed, compressed, cached address), falling back to raw.githubusercontent.com. On a local server
 * everything is read from Research-toolkit/data/tw-drugs/.
 * Files: nhi-paid (reimbursed now, loaded first) + nhi-rest (no longer reimbursed, on request); fda (short
 * licence fields) + fda-more (indication and package, on request); hist, extra, rules (on request).
 * Format 3 splits the licence files the same way: fda-paid / fda-more-paid hold the licences that reimbursed codes
 * point to, fda-rest / fda-more-rest the others; alerts-index says which licences are short or recalled.
 * Each file, once parsed, is kept in IndexedDB under its version, so a second visit skips download and parsing. */
(() => {
  const RT = window.RT;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const REPO = 'jschang0512/jschang0512.github.io';
  const BASE = local ? '/Research-toolkit/data/tw-drugs/' : `https://raw.githubusercontent.com/${REPO}/tw-drugs-data/`;
  const CDN = (tag) => `https://cdn.jsdelivr.net/gh/${REPO}@${tag}/`;
  const NHI_URL = 'https://info.nhi.gov.tw/api/INAE3000/INAE3000S01/getPDF?DurgFileName=';
  const LIC_URL = 'https://lmspiq.fda.gov.tw/web/DRPIQ/DRPIQ1000Result?licId=';
  const memo = {};

  // parsed files kept in IndexedDB, keyed by name and checked against the data version; any failure just means "not cached"
  let dbP = null, dbH = null;
  function db() {
    if (!dbP) dbP = new Promise((res) => {
      try {
        const q = indexedDB.open('rt-twdrugs', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('files');
        q.onsuccess = () => { dbH = q.result; dbH.onversionchange = () => { dbH.close(); dbH = null; }; res(dbH); };
        q.onerror = q.onblocked = () => res(null);
        setTimeout(() => res(null), 1500);          // a database held up elsewhere must not hold up the page
      } catch (e) { res(null); }
    });
    return dbP;
  }
  async function idbGet(name, v) {
    const d = await db(); if (!d) return null;
    return new Promise((res) => {
      try { const g = d.transaction('files').objectStore('files').get(name); g.onsuccess = () => res(g.result && g.result.v === v ? g.result.data : null); g.onerror = () => res(null); } catch (e) { res(null); }
    });
  }
  // synchronous on purpose: put() copies the object right away, before the page adds its own indexes to it
  function idbPut(name, v, data) {
    if (!dbH) return;
    try { dbH.transaction('files', 'readwrite').objectStore('files').put({ v, data }, name); } catch (e) { /* quota or private mode */ }
  }

  // column positions, filled from the files themselves
  const N = {}, F = {};
  const colIndex = (cols, into) => cols.forEach((c, i) => (into[c] = i));

  // The version this browser used last is taken at once, so a repeat visit does not wait for a round trip to GitHub
  // before reading its stored copy; the fresh meta.json is fetched alongside, and when the data has moved on the
  // page is told (event "twdrugs-newer") and the next visit uses it. A copy older than 8 days is not trusted: the
  // data is rebuilt weekly, so then the page waits for the fresh one as before.
  let freshP = null;
  function fetchMeta() {
    if (!freshP) freshP = fetch(BASE + 'meta.json', { cache: 'no-cache' }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((m) => { try { localStorage.setItem('rt:twdrugs:meta', JSON.stringify(m)); localStorage.setItem('rt:twdrugs:metaAt', String(Date.now())); } catch (e) { /* ignore */ } return m; });
    return freshP;
  }
  async function meta() {
    if (memo.meta) return memo.meta;
    memo.meta = (async () => {
      let kept = null, at = 0;
      try { kept = JSON.parse(localStorage.getItem('rt:twdrugs:meta') || 'null'); at = +localStorage.getItem('rt:twdrugs:metaAt') || 0; } catch (x) { kept = null; }
      if (kept && kept.v && !local && Date.now() - at < 8 * 864e5) {
        fetchMeta().then((m) => { if (m.v !== kept.v) window.dispatchEvent(new CustomEvent('twdrugs-newer', { detail: m })); }).catch(() => { /* offline: keep using it */ });
        return kept;
      }
      try { return await fetchMeta(); } catch (e) {
        freshP = null;
        // offline: the last version this browser saw is still in the service-worker cache
        if (kept) return kept;
        memo.meta = null;
        throw new Error(RT.t('無法取得藥品資料（請確認網路連線）', 'Could not load the drug data (check your connection)'));
      }
    })();
    return memo.meta;
  }
  async function file(name) {
    if (memo[name]) return memo[name];
    memo[name] = (async () => {
      const m = await meta();
      const kept = await idbGet(name, m.v);
      if (kept) return kept;
      const urls = [];
      if (!local && m.tag) urls.push(CDN(m.tag) + name + '.json');       // fixed address per version
      urls.push(BASE + name + '.json?v=' + m.v);
      let last = null;
      for (const u of urls) {
        try {
          const r = await fetch(u);
          if (r.ok) { const d = await r.json(); idbPut(name, m.v, d); return d; }   // stored before the page adds its indexes
          last = new Error(name + '.json HTTP ' + r.status);
        } catch (e) { last = e; }
      }
      memo[name] = null;
      throw last;
    })();
    return memo[name];
  }
  const split = async () => ((await meta()).format || 1) >= 2;
  const split3 = async () => ((await meta()).format || 1) >= 3;
  /* The price in effect today. The list announces changes ahead of time: next = "2027-02-01:8733" (a price of 0 = no longer paid for).
     A date that has come since the build takes effect here. Files built before that column existed put an announced delisting in the
     price itself, with the price still being paid beside it (lastPaidPrice): that one is put back until its day comes. */
  function inEffect(d) {
    if (!d.cols.includes('next')) d.cols.push('next');
    N.next = d.cols.indexOf('next');
    const day = new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);
    d.rows.forEach((r) => {
      if (r[N.next] == null) {
        r[N.next] = '';
        if (r[N.priceSince] > day && !(r[N.price] > 0) && r[N.lastPaidPrice] > 0) { r[N.next] = r[N.priceSince] + ':0'; r[N.price] = r[N.lastPaidPrice]; r[N.priceSince] = r[N.lastPaidSince]; r[N.lastPaidPrice] = 0; r[N.lastPaidSince] = ''; }
      }
      const at = String(r[N.next]).slice(0, 10);
      if (at && at <= day) {
        const p = +String(r[N.next]).slice(11) || 0;
        if (!(p > 0) && r[N.price] > 0) { r[N.lastPaidPrice] = r[N.price]; r[N.lastPaidSince] = r[N.priceSince]; } else if (p > 0) { r[N.lastPaidPrice] = 0; r[N.lastPaidSince] = ''; }
        r[N.price] = p; r[N.priceSince] = at; r[N.next] = '';
      }
    });
    return d;
  }
  // NHI items reimbursed now: enough for most searches, about a third of the codes
  async function nhi() {
    if (memo.nhiD) return memo.nhiD;
    memo.nhiD = (async () => {
      const d = await file((await split()) ? 'nhi-paid' : 'nhi');
      if (!d._ready) {
        colIndex(d.cols, N); inEffect(d);
        d.byCode = new Map(d.rows.map((r) => [r[N.code], r]));
        d.complete = !(await split());
        d._ready = true;
      }
      return d;
    })();
    memo.nhiD.catch(() => { memo.nhiD = null; });
    return memo.nhiD;
  }
  // every NHI code ever listed: adds the ones no longer reimbursed to the same object
  async function nhiAll() {
    const d = await nhi();
    if (d.complete) return d;
    if (!memo.rest) memo.rest = file('nhi-rest').then((rest) => {
      if (!d.complete) { inEffect(rest).rows.forEach((r) => { d.rows.push(r); d.byCode.set(r[N.code], r); }); d.complete = true; }
      return d;
    }).catch((e) => { memo.rest = null; throw e; });
    return memo.rest;
  }
  // licences: those behind the reimbursed codes first (format 3); fdaAll() adds the rest to the same object
  async function fda() {
    if (memo.fdaD) return memo.fdaD;
    memo.fdaD = (async () => {
      const three = await split3();
      const d = await file(three ? 'fda-paid' : 'fda');
      if (!d._ready) {
        colIndex(d.cols, F);
        d.byLicId = new Map(d.rows.filter((r) => r[F.licId]).map((r) => [r[F.licId], r]));
        d.complete = !three;
        d._ready = true;
      }
      return d;
    })();
    memo.fdaD.catch(() => { memo.fdaD = null; });
    return memo.fdaD;
  }
  async function fdaAll() {
    const d = await fda();
    if (d.complete) return d;
    if (!memo.fdaRest) memo.fdaRest = file('fda-rest').then((rest) => {
      if (!d.complete) { rest.rows.forEach((r) => { d.rows.push(r); if (r[F.licId]) d.byLicId.set(r[F.licId], r); }); d.complete = true; }
      return d;
    }).catch((e) => { memo.fdaRest = null; throw e; });
    return memo.fdaRest;
  }
  // indication and package text, kept apart from the short licence fields; all = also the licences of codes no longer reimbursed
  let moreD = null;
  async function fdaMore(all) {
    if (F.indication != null) return null;          // first-version data: already in fda.json
    if (!memo.more) memo.more = (async () => {
      if (!(await split3())) { const m = await file('fda-more'); return { cols: m.cols, more: m.more, complete: true }; }
      const m = await file('fda-more-paid'); return { cols: m.cols, more: { ...m.more }, complete: false };
    })().catch((e) => { memo.more = null; throw e; });
    moreD = await memo.more;
    if (all && !moreD.complete) {
      if (!memo.moreRest) memo.moreRest = file('fda-more-rest').then((r) => { Object.assign(moreD.more, r.more); moreD.complete = true; }).catch((e) => { memo.moreRest = null; throw e; });
      await memo.moreRest;
    }
    return moreD;
  }
  function licText(f) {
    if (!f) return null;
    if (F.indication != null) return { indication: f[F.indication] || '', package: f[F.package] || '' };
    if (!moreD) return null;
    if (!moreD.more[f[F.licence]] && !moreD.complete) return null;   // in the part not loaded yet
    const x = moreD.more[f[F.licence]] || [];
    const o = {}; moreD.cols.forEach((c, i) => (o[c] = x[i] || ''));
    return o;
  }
  async function hist(code) {
    const d = await file('hist');
    const s = d.hist[code];
    const rows = s ? s.split(';').map((x) => { const [t, p] = x.split(':'); return { date: t ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}` : '', price: +p }; }) : [];
    return rows;
  }
  // appearance (photo, shape, colour, markings) and leaflet / carton links, keyed by licence number
  // appearance first; the leaflet and carton links (most of the bytes) only when asked for with leaflets()
  async function extra() {
    if (!((await meta()).counts || {}).lookParts) return file('extra');
    const d = await file('looks');
    if (!('leaflets' in d)) d.leaflets = null;
    return d;
  }
  async function leaflets() {
    const d = await extra();
    if (!d.leaflets) { const l = await file('leaflets'); d.leaflets = l.leaflets || {}; }
    return d.leaflets;
  }
  // home-screen figures worked out when the data were built (null for data built before they existed)
  async function summary() { return ((await meta()).counts || {}).summary ? file('summary') : null; }
  // the first page's spending report, added up for every mix of its filters (null for data built before it existed)
  async function market() { return ((await meta()).counts || {}).market ? file('market') : null; }
  // every data file into this browser, for use without a connection; onStep(done, total, name) after each
  async function fetchAll(onStep) {
    const m = await meta(), c = m.counts || {}, f3 = (m.format || 1) >= 3, f2 = (m.format || 1) >= 2;
    const names = [...(f2 ? ['nhi-paid', 'nhi-rest'] : ['nhi']), ...(f3 ? ['fda-paid', 'fda-rest', 'fda-more-paid', 'fda-more-rest', 'alerts-index'] : ['fda', 'fda-more']),
      ...(c.lookParts ? ['looks', 'leaflets'] : ['extra']), 'hist', 'rules',
      ...(c.recalls != null ? ['alerts'] : []), ...(c.usageYears ? ['usage', 'changes'] : []), ...(c.safety != null ? ['safety'] : []), ...(c.fdaAtc != null ? ['fda-atc'] : []), ...(c.summary ? ['summary'] : []), ...(c.market ? ['market'] : [])];
    try { if (navigator.storage && navigator.storage.persist) await navigator.storage.persist(); } catch (e) { /* the browser decides */ }
    let done = 0; const failed = [];
    for (const n of names) {
      try { await file(n); } catch (e) { failed.push(n); }
      done++; if (onStep) onStep(done, names.length, n);
    }
    if (!failed.length) try { localStorage.setItem('rt:twdrugs:offline', m.v); } catch (e) { /* ignore */ }
    return { v: m.v, failed };
  }
  async function offlineReady() { try { const m = await meta(); return localStorage.getItem('rt:twdrugs:offline') === m.v; } catch (e) { return false; } }
  // full text of the NHI reimbursement rules, keyed by PDF file name
  async function rules() { return file('rules'); }
  // recalls (per licence), shortages and recoveries (per licence); an empty set for data built before they existed
  // which licences are short now and when each was last recalled: {short:Set, recall:Map(licence → [date, count])}
  async function alertIndex() {
    if (memo.aidx) return memo.aidx;
    memo.aidx = (async () => {
      if (await split3()) { const d = await file('alerts-index'); return { short: new Set(d.short), noAlt: new Set(d.noAlt || []), recall: new Map(Object.entries(d.recall)) }; }
      const a = await alerts();
      return { short: new Set(Object.keys(a.short)), noAlt: new Set(a.noAlt || []), recall: new Map(Object.entries(a.recalls).map(([l, x]) => [l, [x.map((y) => y[0]).sort().pop() || '', x.length]])) };
    })();
    memo.aidx.catch(() => { memo.aidx = null; });
    return memo.aidx;
  }
  // TFDA ATC codes for licences that no NHI code points to (built by tw-drug-atc.mjs)
  async function fdaAtc() { return ((await meta()).counts || {}).fdaAtc != null ? file('fda-atc') : { atc: {} }; }
  // TFDA safety communications and risk-management-plan licences (built by tw-drug-safety.mjs)
  async function safety() { return ((await meta()).counts || {}).safety != null ? file('safety') : { comms: [], rmp: [] }; }
  async function alerts() { return ((await meta()).counts || {}).recalls != null ? file('alerts') : { recallCols: [], supplyCols: [], recalls: {}, short: {}, recovered: {} }; }
  // NHI usage per code and year: {years:[{year, from, to, partial}], q:{code:[[total, male], …]}}
  async function usage() { return ((await meta()).counts || {}).usageYears ? file('usage') : { years: [], q: {} }; }
  // what changed week by week: {weeks:[{from, to, added, up, down, delisted, relisted, rules, newShort, resolved, newRecalls}]}
  async function changes() { return ((await meta()).counts || {}).usageYears != null ? file('changes') : { weeks: [] }; }
  // the date in a rule PDF's name: 5.1._20250601.pdf → 2025-06-01
  const ruleDate = (f) => { const m = String(f || '').match(/_(\d{4})(\d{2})(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };
  // two ways to write one character (溼疹/濕疹, 便祕/便秘, 疱疹/皰疹): both appear in the lists, so they are read as one
  const VAR = { 溼: '濕', 祕: '秘', 疱: '皰', 痲: '麻', 癎: '癇', 臺: '台', 菸: '煙', 週: '周', 粘: '黏', 痠: '酸', 裏: '裡', 痒: '癢' };
  const FOLD_RE = new RegExp('[！-～　' + Object.keys(VAR).join('') + ']', 'g');
  // full-width letters and digits → half-width, lower case. Length and positions stay the same: the highlighting counts on it
  const fold = (s) => String(s || '').replace(FOLD_RE, (c) => VAR[c] || (c === '　' ? ' ' : String.fromCharCode(c.charCodeAt(0) - 0xfee0))).toLowerCase();

  RT.twDrugs = {
    BASE, N, F, meta, nhi, nhiAll, fda, fdaAll, fdaMore, licText, hist, histAll: () => file('hist'), extra, leaflets, summary, market, fetchAll, offlineReady, rules, alertIndex, alerts, safety, fdaAtc, usage, changes, ruleDate, fold, VAR,
    /** 第一級…第四級管制藥品 (not 取消管制藥品註記, which marks a schedule that was lifted) */
    ctrlLevel: (v) => { const m = String(v || '').match(/^第(.)級管制藥品$/); return m ? '一二三四'.indexOf(m[1]) + 1 : 0; },
    /** NHI codes ending in G0 are the foil-packed (PTP) version of the same product; worked out from the data, not an NHIA definition */
    isFoil: (code) => /G0$/.test(code),
    ruleUrl: (f) => NHI_URL + encodeURIComponent(f),
    licUrl: (id) => LIC_URL + encodeURIComponent(id),
    /** NHI codes whose ATC code starts with the given prefix (A10BA → metformin, phenformin...), delisted ones included */
    async byAtc(prefix) {
      const d = await nhiAll(); const p = String(prefix || '').toUpperCase().trim();
      return p ? d.rows.filter((r) => r[N.atc].startsWith(p)) : [];
    },
    sourceNote: () => RT.t(
      '藥品資料：衛生福利部中央健康保險署「健保用藥品項」與藥品給付規定，衛生福利部食品藥物管理署「全部藥品許可證資料集」「藥品外觀資料集」「藥品仿單外盒資料集」，依政府資料開放授權條款第 1 版使用，每週自動更新。內容僅供參考，給付與許可證狀態以兩署公告為準。',
      'Drug data: National Health Insurance Administration “NHI drug list” and reimbursement rules; Taiwan FDA “All drug licences”, “Drug appearance” and “Leaflets and cartons” datasets; used under the Open Government Data License, Taiwan v1.0, refreshed weekly. For reference only: reimbursement and licence status are as published by the two agencies.'),
  };
})();
