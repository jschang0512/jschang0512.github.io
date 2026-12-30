// ============================================================
// 記一筆（2026-12，v1051）：支出和還款共用同一個面板，每個頁面、每個幣別都長一樣。
//
// 手機從底部滑出，平板和電腦在畫面中間。上面切「支出｜還款」；支出是一整頁：
// 項目（必填，第一個填）、大大的金額、「誰付／怎麼分／日期」三顆小卡，其餘（服務費、稅、
// 不是大家一起的、備註）收在一個摺疊裡。還款上面有「一鍵帶入」，資料跟
// 債務關係表同一份（buildDebtMatrix）。
//
// 存進資料庫的東西跟以前的「快速記帳」一模一樣：
//   expenses   { amount, description, note, expense_date, created_by, payers, shares, currency, category }
//   repayments { from_member, to_member, amount, note, payment_date, created_by, currency }
// 每人分多少用 expense-form-shared.js（以前兩份表單共用的那套算法）算。
// 平分時多出來的零頭是隨機給的，所以「每人要付」算好一次就記住，存的就是畫面上那份。
//
// 用法：sbAddForm.open({ mode: "expense" | "repay", currency, repay: { from, to, amount, note } })
// 編輯舊的紀錄（v1053）也用這個面板：
//   open({ currency, edit: { record, title, note, meta, cat, lockCurrency } })   支出
//   open({ currency, mode: "repay", editRepay: { record, lockCurrency } })       還款
// 「不是大家一起的」每一項的品名和金額，存在那個人那份的 own 裡（v1073）：
//   shares: [{ member_id, amount, calc, own: [{ i, name, amount, total?, expr? }] }]
//   i 是第幾項（同一項好幾個人分的話 i 一樣，total 是整項的價錢）
// 編輯時從每人份額的算式（「平分300+自付200+服務費50」…）和 own 把服務費、個人自付、怎麼分還原回來；
// 會影響分攤的東西都沒動的話，存回去的就是原本那份 payers／shares（零頭不會換人）。
// 存好之後發出 document 事件 "sb-record-saved"（detail: { kind, currency, record, edited }），各頁自己重抓。
// ============================================================
(function(){
  "use strict";
  const CAT_ORDER = ["general", "food", "drink", "transit", "car", "flight", "hotel", "ticket", "shopping", "medical", "network", "bills"];
  const FEE_PCTS = [10, 5, 8];
  const esc = s => (typeof escapeHtml === "function" ? escapeHtml(String(s == null ? "" : s)) : String(s == null ? "" : s));
  const curMeta = code => (typeof CURRENCIES !== "undefined" ? CURRENCIES.find(c => c.code === code) : null) || { code, symbol: "$", label: code };
  const decimalsOf = code => (typeof getCurrencyDecimals === "function" ? getCurrencyDecimals(code) : 0);
  const money = (v, code) => curMeta(code).symbol + (typeof formatAmt === "function" ? formatAmt(v) : String(v));
  const today = () => (typeof sbIsoDay === "function" ? sbIsoDay(new Date()) : new Date().toISOString().slice(0, 10));
  const near = (a, b) => Math.abs(a - b) < 0.005;
  const isDesktopish = () => window.matchMedia("(min-width: 768px)").matches;

  // ---------- 金額欄可以打算式：120+60、(300-20)/2 ----------
  function parseAmt(raw){
    const s = String(raw == null ? "" : raw).trim()
      .replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0))
      .replace(/[＋]/g, "+").replace(/[－−]/g, "-").replace(/[×＊xX]/g, "*").replace(/[÷／]/g, "/")
      .replace(/[（]/g, "(").replace(/[）]/g, ")").replace(/[．。]/g, ".").replace(/[,，\s]/g, "");
    if(!s) return { v: 0, empty: true, expr: null };
    if(!/^[\d.+\-*/()]+$/.test(s)) return { v: NaN, expr: null };
    let i = 0;
    const peek = () => s[i];
    function num(){
      const m = s.slice(i).match(/^\d*\.?\d+|^\d+\.?/);
      if(!m) throw 0;
      i += m[0].length;
      return parseFloat(m[0]);
    }
    function factor(){
      if(peek() === "-"){ i++; return -factor(); }
      if(peek() === "("){ i++; const v = expr(); if(peek() !== ")") throw 0; i++; return v; }
      return num();
    }
    function term(){
      let v = factor();
      while(peek() === "*" || peek() === "/"){ const op = s[i++]; const r = factor(); v = op === "*" ? v * r : v / r; }
      return v;
    }
    function expr(){
      let v = term();
      while(peek() === "+" || peek() === "-"){ const op = s[i++]; const r = term(); v = op === "+" ? v + r : v - r; }
      return v;
    }
    try {
      const v = expr();
      if(i !== s.length || !Number.isFinite(v)) return { v: NaN, expr: null };
      const hasOp = /[+\-*/()]/.test(s.replace(/^-/, ""));
      return { v, expr: hasOp ? s : null };
    } catch(e){ return { v: NaN, expr: null }; }
  }
  const roundTo = (v, code) => { const f = Math.pow(10, decimalsOf(code)); return Math.round(v * f) / f; };

  // ---------- 成員 ----------
  let memberCache = null;
  async function loadMembers(){
    let list = (window.memberRows && window.memberRows.length) ? window.memberRows : null;
    if(!list && memberCache) list = memberCache;
    if(!list && window.sb && window.myMember){
      try {
        const { data } = await window.sb.from("members").select("id,user_id,group_id,name,nickname,avatar_url,left_at,account_deleted_at,merged_into").eq("group_id", window.myMember.group_id).order("name");
        list = memberCache = (data || []).filter(m => !m.merged_into);
      } catch(e){ list = []; }
    }
    return (list || []).filter(m => !m.left_at && !m.account_deleted_at);
  }
  const avatar = (m, size) => (typeof renderAvatarHTML === "function" ? renderAvatarHTML(m, size || "avatar-xs") : "");

  // ---------- 類別：記得這個群組以前怎麼分（手動改過的 category_learning，加上以前的紀錄） ----------
  let mem = null, memGroup = null, memWait = null, taughtRows = [], pastRows = [];
  const remember = () => { if(typeof buildCatMemory === "function") mem = buildCatMemory(taughtRows, pastRows); };
  function loadMemory(){
    const gid = window.myMember && window.myMember.group_id;
    if(!gid || !window.sb) return Promise.resolve();
    if(memWait && memGroup === gid) return memWait;
    memGroup = gid; taughtRows = []; pastRows = []; mem = null;
    memWait = Promise.all([
      window.sb.from("category_learning").select("keyword, category").eq("group_id", gid),
      typeof sbAll === "function" ? sbAll(() => window.sb.from("expenses").select("id,description,category").eq("group_id", gid)) : { data: [] }
    ]).then(([a, b]) => { if(memGroup !== gid) return; taughtRows = taughtRows.concat(a.data || []); pastRows = pastRows.concat(b.data || []); remember(); if(a.error || b.error) memWait = null; }, () => { memWait = null; });
    return memWait;
  }
  // 剛記的這一筆馬上算進去；手動選的還要存起來，全群組以後都照這個分
  function learn(desc, cat, taught){
    const me = window.myMember;
    pastRows.push({ description: desc, category: cat });
    if(taught && me && me.group_id){
      const kw = desc.toLowerCase();
      taughtRows = taughtRows.filter(r => r.keyword !== kw).concat({ keyword: kw, category: cat });
      window.sb.from("category_learning").upsert({ group_id: me.group_id, keyword: kw, category: cat, updated_by: me.id, updated_at: new Date().toISOString() }, { onConflict: "group_id,keyword" }).then(() => {}, () => {});
    }
    remember();
  }
  function guessCategory(desc, items, quick){
    const c = typeof pickCategory === "function" ? pickCategory(desc, mem, items, quick) : "general";
    return CAT_ORDER.includes(c) ? c : "general";
  }
  // 名稱看不出來時的線索：個人品項的名稱、備註
  const clues = () => (st.own || []).filter(o => o.name).map(o => ({ name: o.name, price: parseAmt(o.raw).v || 0 })).concat(String(st.note || "").split(/[\n、,，;；]/).slice(0, 20).filter(x => x.trim()).map(name => ({ name })));
  // 固定支出、拍收據也用同一套：ready() 載好辭庫和以前的紀錄，pick(名稱, 品項, quick) 選類別。
  // quick 不用「這個群組的習慣」猜：還在打字時、固定支出（不是店名）用
  window.sbCategory = { ready: () => Promise.all([loadCategoryWords(), loadMemory()]), pick: guessCategory, learn };

  // ---------- 狀態 ----------
  let st = null, root = null, members = [], FS = null, sharesCache = { key: "", shares: null }, closing = false, lastFocus = null;
  function freshState(opts){
    const me = window.myMember ? window.myMember.id : null;
    return {
      mode: opts.mode === "repay" ? "repay" : "expense",
      cur: opts.currency || defaultCurrency(),
      amt: "", desc: "", cat: "general", catManual: false,
      payerMode: "single", payer: me, payerAmts: {},
      splitMode: "equal", parts: null, custom: {}, ratio: {},
      date: today(),
      fee: "none", feePct: 10, feeOwn: "", feeSplit: "ratio",
      own: [], note: "",
      panel: null, extra: false,
      rFrom: me, rTo: null, rAmt: "", rDate: today(), rNote: "", rSug: null, rSugCur: null,
      edit: null, editRepay: null, orig: null, lockCur: false, catTouched: false,
      busy: false, dirty: false
    };
  }
  function shownCodes(){
    let shown = null;
    try { shown = JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null"); } catch(e){}
    return (shown && shown.length) ? shown : ["TWD"];
  }
  function defaultCurrency(){
    if(typeof CURRENCY !== "undefined" && CURRENCY) return CURRENCY;
    const last = localStorage.getItem("sb_last_active_currency");
    const shown = shownCodes();
    return last && shown.includes(last) ? last : shown[0] || "TWD";
  }
  const memberName = id => { const m = members.find(x => x.id === id) || (window.memberRows || []).find(x => x.id === id); return m ? (m.name || m.nickname || "?") : "?"; };
  const meId = () => window.myMember && window.myMember.id;
  const nameOrYou = id => id === meId() ? t("af.me") : memberName(id);

  // ---------- 算錢 ----------
  function feeLabel(){ return st.fee === "service" ? "服務費" : st.fee === "tax" ? "稅金" : "稅額"; }
  function totals(){
    const a = parseAmt(st.amt);
    const total = a.v > 0 ? roundTo(a.v, st.cur) : 0;
    let fee = 0;
    if(st.fee !== "none" && total > 0){
      if(st.fee !== "both" && st.feePct !== "own") fee = roundTo(total - total / (1 + st.feePct / 100), st.cur);   // 美金這種有小數的幣別也算到分
      else { const f = parseAmt(st.feeOwn); fee = f.v > 0 ? roundTo(f.v, st.cur) : 0; }
    }
    return { total, fee, subtotal: Math.max(0, roundTo(total - fee, st.cur)), amtExpr: a.expr, bad: Number.isNaN(a.v) };
  }
  function ownLines(){
    const U = Math.pow(10, decimalsOf(st.cur)), out = [];
    st.own.forEach((row, i) => {
      const p = parseAmt(row.raw), who = members.filter(m => row.who.includes(m.id)).map(m => m.id);
      if(!(p.v > 0) || !who.length) return;
      const n = who.length, price = Math.round(p.v * U), base = Math.floor(price / n), rem = price - base * n;
      who.forEach((id, idx) => {
        const amt = (base + (idx < rem ? 1 : 0)) / U;
        if(amt > 0) out.push({ i, id, n, amt, price: price / U, expr: p.expr, name: row.name.trim() });
      });
    });
    return out;
  }
  // 品名（和同一項有幾個人分）跟著每個人的份額一起存；沒寫品名又只有一個人的，算式裡已經有了
  function withOwn(shares){
    const own = {};
    if(st.splitMode !== "custom") ownLines().forEach(x => {
      if(!x.name && x.n < 2) return;
      const o = { i: x.i, name: x.name, amount: x.amt };
      if(x.n > 1) o.total = x.price;
      if(x.expr) o.expr = x.expr;
      (own[x.id] = own[x.id] || []).push(o);
    });
    return shares.map(s => { const o = Object.assign({}, s); delete o.own; if(own[s.member_id]) o.own = own[s.member_id]; return o; });
  }
  function ownAddons(){
    const items = {}, parts = {};
    ownLines().forEach(x => {
      items[x.id] = roundTo((items[x.id] || 0) + x.amt, st.cur);
      (parts[x.id] = parts[x.id] || []).push(x.n === 1 && x.expr ? "(" + x.expr + ")" : String(x.amt));
    });
    // 算式只在真的有 + − × ÷ 的時候才寫進明細（例如「自付180[120+60]」）
    const calcs = {};
    Object.keys(parts).forEach(id => { const e = parts[id].join("+").replace(/^\((.*)\)$/, "$1"); if(/[+\-*/]/.test(e)) calcs[id] = e; });
    const totalOwn = Object.values(items).reduce((s, v) => s + v, 0);
    return { items, calcs, totalOwn };
  }
  function orderedParts(){ return members.map(m => m.id).filter(id => st.parts.has(id)); }
  function payersOf(tt){
    if(st.payerMode === "single"){
      const p = { member_id: st.payer, amount: tt.total };
      if(tt.amtExpr) p.calc = tt.amtExpr;
      return st.payer ? [p] : [];
    }
    const out = [];
    members.forEach(m => {
      const p = parseAmt(st.payerAmts[m.id]);
      if(p.v > 0){ const row = { member_id: m.id, amount: roundTo(p.v, st.cur) }; if(p.expr) row.calc = p.expr; out.push(row); }
    });
    return out;
  }
  // 回傳 { tt, payers, shares, error }；shares 在輸入沒變的情況下沿用上一次的結果
  // 編輯時用來比對「影響分攤的東西有沒有動過」
  function editKey(){
    const tt = totals();
    return JSON.stringify([st.splitMode, tt, payersOf(tt), st.parts ? orderedParts() : [], ownAddons(), st.custom, st.ratio, st.feeSplit, st.fee, st.feePct, st.feeOwn, st.cur]);
  }
  function compute(){
    const tt = totals();
    if(st.orig && editKey() === st.orig.key) return { tt, payers: st.orig.payers, shares: st.orig.shares, error: "" };
    const payers = payersOf(tt);
    const res = { tt, payers, shares: null, error: "" };
    if(tt.bad || !(tt.total > 0)){ res.error = t("af.errAmount"); return res; }
    if(tt.fee >= tt.total){ res.error = t("af.errFee"); return res; }
    if(!payers.length){ res.error = t("af.errAmount"); return res; }
    if(st.payerMode === "multi"){
      const sum = payers.reduce((s, p) => s + p.amount, 0);
      if(!near(sum, tt.total)){ res.error = t("af.errPayerSum", { total: money(tt.total, st.cur) }); return res; }
    }
    if(!FS) return res;
    const own = ownAddons();
    const common = { subtotal: tt.subtotal, taxAmount: tt.fee, taxSplitMode: st.feeSplit, taxLabel: feeLabel(), decimals: decimalsOf(st.cur) };
    const key = JSON.stringify([st.splitMode, tt, payers.map(p => p.member_id), orderedParts(), own, st.custom, st.ratio, st.feeSplit, st.fee, st.cur]);
    if(sharesCache.key === key){ res.shares = sharesCache.shares; return res; }
    let shares = null;
    if(st.splitMode === "equal"){
      const ids = orderedParts();
      if(!ids.length){ res.error = t("af.errNobody"); return res; }
      if(own.totalOwn > tt.subtotal + 0.005){ res.error = t("af.errOwnTooMuch"); return res; }
      shares = FS.computeEqualSplitShares(Object.assign({}, common, { participantIds: ids, payerIds: payers.map(p => p.member_id), addonAmounts: own.items, addonCalcs: own.calcs }));
    } else if(st.splitMode === "ratio"){
      const rows = orderedParts().map(id => ({ member_id: id, weight: parseAmt(st.ratio[id] == null ? "1" : st.ratio[id]).v })).filter(r => r.weight > 0);
      if(!rows.length){ res.error = t("af.errRatio"); return res; }
      if(own.totalOwn > tt.subtotal + 0.005){ res.error = t("af.errOwnTooMuch"); return res; }
      shares = FS.computeRatioSplitShares(Object.assign({}, common, { rows, payerIds: payers.map(p => p.member_id), addonAmounts: own.items, addonCalcs: own.calcs }));
    } else {
      const rows = [];
      members.forEach(m => { const p = parseAmt(st.custom[m.id]); if(p.v > 0){ const r = { member_id: m.id, amount: roundTo(p.v, st.cur) }; if(p.expr) r.calc = p.expr; rows.push(r); } });
      if(!rows.length){ res.error = t("af.errNobody"); return res; }
      const sum = rows.reduce((s, r) => s + r.amount, 0);
      if(!near(sum, tt.subtotal)){ res.error = t("af.errSplitSum", { total: money(tt.subtotal, st.cur) }); return res; }
      shares = FS.computeCustomSplitShares(Object.assign({}, common, { rows }));
    }
    sharesCache = { key, shares };
    res.shares = shares;
    return res;
  }

  // ---------- 畫面 ----------
  const ICO = {
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    caret: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>'
  };
  function dateLabel(d){
    if(d === today()) return t("af.today");
    const y = new Date(); y.setDate(y.getDate() - 1);
    if(typeof sbIsoDay === "function" && d === sbIsoDay(y)) return t("af.yesterday");
    return typeof sbDay === "function" ? sbDay(d, "short") : d;
  }
  // 日期看起來不對就提醒一句（在卡片下面）；按儲存時再問一次，確定就照記。改舊紀錄時原本的日期不問
  const theDate = () => st.mode === "repay" ? st.rDate : st.date;
  function oddDate(){
    const d = theDate(), old = st.edit ? st.edit.record.expense_date : st.editRepay ? st.editRepay.record.payment_date : null;
    return d === old || typeof sbOddDate !== "function" ? "" : sbOddDate(d);
  }
  const oddLine = () => { const x = oddDate(); return `<p class="af-odd" role="status"${x ? "" : " hidden"}>${esc(x)}</p>`; };
  function askDate(){
    const x = oddDate();
    if(!x || st.dateOk === theDate()) return false;
    st.dateOk = theDate();
    const msg = root.querySelector(".af-msg");
    msg.textContent = x; msg.className = "af-msg odd";
    root.querySelector(".af-go").textContent = t("af.dateYes");
    return true;
  }
  function payerChip(){
    if(st.payerMode === "multi"){ const n = members.filter(m => parseAmt(st.payerAmts[m.id]).v > 0).length; return t("af.payerMany", { n: n || "?" }); }
    return st.payer ? nameOrYou(st.payer) : "?";
  }
  function splitChip(){
    const n = st.parts ? st.parts.size : 0;
    const k = st.own.filter(r => parseAmt(r.raw).v > 0 && r.who.length).length;
    if(st.splitMode === "custom") return t("af.splitCustom");
    if(st.splitMode === "ratio") return k ? t("af.splitRatioPlus", { k }) : t("af.splitRatio");
    if(n === members.length && n > 0) return k ? t("af.splitEqualPlus", { k }) : t("af.splitEqual", { n });
    return k ? t("af.splitEqualPlus", { k }) : t("af.splitEqual", { n });
  }
  function moreSummary(){
    const bits = [];
    if(st.fee !== "none"){
      const name = st.fee === "service" ? t("af.feeService") : st.fee === "tax" ? t("af.feeTax") : t("af.feeBoth");
      const tt = totals();
      bits.push(st.fee !== "both" && st.feePct !== "own" ? name + " " + st.feePct + "%" : name + " " + money(tt.fee, st.cur));
    }
    const k = st.own.filter(r => parseAmt(r.raw).v > 0 && r.who.length).length;
    if(k && st.splitMode !== "custom") bits.push(t("af.sumOwn", { n: k }));
    if(st.note.trim()) bits.push(t("af.sumNote"));
    return bits.join(" · ");
  }

  function shell(){
    const el = document.createElement("div");
    el.className = "af-backdrop";
    const editing = !!(st.edit || st.editRepay);
    el.innerHTML = `
      <section class="af-sheet" role="dialog" aria-modal="true" aria-labelledby="afTitle">
        <div class="af-handle" aria-hidden="true"></div>
        <div class="af-top">
          <h2 class="af-title" id="afTitle">${esc(editing ? t(st.edit ? "af.editExpense" : "af.editRepay") : t("af.title"))}</h2>
          ${editing ? "" : `<div class="af-seg" role="tablist" aria-label="${esc(t("af.title"))}">
            <button type="button" role="tab" data-mode="expense">${esc(t("af.expense"))}</button>
            <button type="button" role="tab" data-mode="repay">${esc(t("af.repay"))}</button>
          </div>`}
          <button type="button" class="af-close" aria-label="${esc(t("common.close"))}">${ICO.x}</button>
        </div>
        <div class="af-body"></div>
        <div class="af-foot">
          <p class="af-msg" role="status" aria-live="polite"></p>
          <button type="button" class="af-go"></button>
        </div>
      </section>`;
    if(editing) el.querySelector(".af-sheet").classList.add("is-edit");
    return el;
  }

  function curChip(){
    return `<button type="button" class="af-cur" ${st.lockCur ? "disabled" : ""} aria-haspopup="listbox" aria-label="${esc(t("af.curTitle"))}: ${esc(curMeta(st.cur).label)}"><span>${esc(curMeta(st.cur).symbol)}</span><b>${esc(st.cur)}</b>${ICO.caret}</button>`;
  }
  function amountRow(key, aria){
    return `<div class="af-amt">
      ${curChip()}
      <input class="af-amt-in" data-k="${key}" inputmode="decimal" enterkeyhint="${key === "amt" ? "done" : "next"}" autocomplete="off" placeholder="0" aria-label="${esc(aria)}" value="${esc(st[key])}">
      <span class="af-amt-hint" aria-live="polite"></span>
    </div>`;
  }

  function renderExpense(){
    const cm = (window.CATEGORY_MAP || {})[st.cat] || {};
    return `
      <div class="af-item">
        <input class="af-desc" data-k="desc" enterkeyhint="next" autocomplete="off" maxlength="80" aria-required="true" placeholder="${esc(t("af.descPh"))}" aria-label="${esc(t("af.descAria"))}" value="${esc(st.desc)}">
        <button type="button" class="af-cat" aria-haspopup="listbox" style="--cat:${esc(cm.color || "#868E96")}"><span class="af-cat-ico" aria-hidden="true">${cm.icon || ""}</span><span>${esc(cm.name || "")}</span>${ICO.caret}</button>
      </div>
      ${amountRow("amt", t("af.amountAria"))}
      <div class="af-chips">
        <button type="button" class="af-chip" data-panel="payer" aria-expanded="${st.panel === "payer"}"><small>${esc(t("af.payer"))}</small><b>${esc(payerChip())}</b></button>
        <button type="button" class="af-chip" data-panel="split" aria-expanded="${st.panel === "split"}"><small>${esc(t("af.split"))}</small><b>${esc(splitChip())}</b></button>
        <button type="button" class="af-chip" data-panel="date" aria-expanded="${st.panel === "date"}"><small>${esc(t("af.date"))}</small><b>${esc(dateLabel(st.date))}</b></button>
      </div>
      <div class="af-panel" ${st.panel ? "" : "hidden"}>${st.panel ? renderPanel(st.panel) : ""}</div>
      ${oddLine()}
      ${st.splitMode === "custom" ? "" : renderWho()}
      ${st.extra ? "" : (moreSummary() ? `<button type="button" class="af-sum"><span>${esc(moreSummary())}</span><em>${esc(t("af.edit"))} ›</em></button>` : "")}
      <div class="af-more-row">
        <button type="button" class="af-more" aria-expanded="${st.extra}">${st.extra ? "－ " + esc(t("af.less")) : "＋ " + esc(t("af.more"))}</button>
        ${st.edit ? "" : `<button type="button" class="af-cam">${ICO.cam}<span>${esc(t("af.camera"))}</span></button>`}
      </div>
      ${st.extra ? renderExtra() : ""}`;
  }

  // 誰要分：直接點頭像；下面是這個群組最常一起分的幾種組合，點一下就選好
  function renderWho(){
    const all = st.parts.size === members.length;
    return `<section class="af-whos" aria-label="${esc(t("af.whoTitle"))}">
      <div class="af-whos-h"><b>${esc(t("af.whoTitle"))}</b><span data-out="whoEach"></span><button type="button" class="af-link" data-act="${all ? "none" : "all"}">${esc(all ? t("af.selectNone") : t("af.selectAll"))}</button></div>
      <div class="af-pills">${members.map(m => memberPill(m, st.parts.has(m.id), "part")).join("")}</div>
      <div class="af-combos">${combosHTML()}</div>
    </section>`;
  }
  let comboRows = null, comboGroup = null;
  // 最近半年的支出裡，同一組人一起分過兩次以上的；自己記的比較算數。全部人一起的有「全選」，不用列
  function combos(){
    const src = (window.allGroupExpenses && window.allGroupExpenses.length ? window.allGroupExpenses : comboRows) || [];
    const here = new Set(members.map(m => m.id)), me = meId(), seen = {};
    const from = new Date(); from.setDate(from.getDate() - 183);
    const since = typeof sbIsoDay === "function" ? sbIsoDay(from) : "";
    src.forEach(e => {
      if(String(e.expense_date || "") < since) return;
      const ids = [...new Set((e.shares || []).filter(s => Number(s.amount) > 0).map(s => s.member_id))];
      if(!ids.length || ids.length >= members.length || !ids.every(id => here.has(id))) return;
      const key = ids.sort().join(","), c = seen[key] = seen[key] || { ids, n: 0, w: 0 };
      c.n++; c.w += e.created_by === me ? 2 : 1;
    });
    return Object.values(seen).filter(c => c.n > 1).sort((a, b) => b.w - a.w).slice(0, 4);
  }
  function combosHTML(){
    const list = combos(), sep = typeof getLang === "function" && getLang() === "en" ? ", " : "、";
    if(!list.length) return "";
    const order = members.map(m => m.id), me = meId();
    return `<small>${esc(t("af.comboTitle"))}</small>${list.map(c => {
      const ids = order.filter(id => c.ids.includes(id)).sort((a, b) => (b === me) - (a === me));
      const on = ids.length === st.parts.size && ids.every(id => st.parts.has(id));
      const label = ids.length === 1 && ids[0] === me ? t("af.comboMe") : ids.slice(0, 3).map(nameOrYou).join(sep) + (ids.length > 3 ? " +" + (ids.length - 3) : "");
      return `<button type="button" class="af-combo${on ? " on" : ""}" data-combo="${esc(ids.join(","))}" aria-pressed="${on}" title="${esc(ids.map(nameOrYou).join(sep))}">${esc(label)}</button>`;
    }).join("")}`;
  }
  // 這頁沒有整個群組的支出（活動頁、設定頁…）就抓最近的來算
  async function loadCombos(){
    const gid = window.myMember && window.myMember.group_id;
    if(!gid || !window.sb || (window.allGroupExpenses && window.allGroupExpenses.length) || (comboRows && comboGroup === gid)) return;
    try {
      const { data } = await window.sb.from("expenses").select("shares, created_by, expense_date").eq("group_id", gid).order("created_at", { ascending: false }).limit(150);
      comboRows = data || []; comboGroup = gid;
    } catch(e){ return; }
    const box = root && root.querySelector(".af-combos");
    if(box) box.innerHTML = combosHTML();
  }

  function memberPill(m, on, kind){
    return `<button type="button" class="af-pill${on ? " on" : ""}" data-${kind}="${esc(m.id)}" aria-pressed="${on}">${avatar(m)}<span>${esc(m.id === meId() ? t("af.me") : (m.name || "?"))}</span></button>`;
  }
  function numInput(attr, id, val, ph){
    return `<input class="af-num" ${attr}="${esc(id)}" inputmode="decimal" autocomplete="off" placeholder="${esc(ph || "0")}" value="${esc(val == null ? "" : val)}">`;
  }
  function renderPanel(p){
    if(p === "payer"){
      if(st.payerMode === "single"){
        return `<div class="af-pills" role="radiogroup" aria-label="${esc(t("af.payer"))}">${members.map(m => memberPill(m, m.id === st.payer, "payer")).join("")}</div>
          <button type="button" class="af-link" data-act="payer-multi">${esc(t("af.multiPayer"))}</button>`;
      }
      return `<div class="af-rows">${members.map(m => `<label class="af-row">${avatar(m)}<span>${esc(m.id === meId() ? t("af.me") : m.name)}</span>${numInput("data-pay", m.id, st.payerAmts[m.id])}</label>`).join("")}</div>
        <p class="af-check" data-check="payer"></p>
        <button type="button" class="af-link" data-act="payer-single">${esc(t("af.singlePayer"))}</button>`;
    }
    if(p === "split"){
      const modes = [["equal", t("af.splitModeEqual")], ["custom", t("af.splitModeCustom")], ["ratio", t("af.splitModeRatio")]];
      const seg = `<div class="af-tg" role="group" aria-label="${esc(t("af.split"))}">${modes.map(([k, l]) => `<button type="button" data-split="${k}" aria-pressed="${st.splitMode === k}" class="${st.splitMode === k ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
      if(st.splitMode === "custom"){
        return seg + `<div class="af-rows">${members.map(m => `<label class="af-row">${avatar(m)}<span>${esc(m.id === meId() ? t("af.me") : m.name)}</span>${numInput("data-custom", m.id, st.custom[m.id])}</label>`).join("")}</div><p class="af-check" data-check="custom"></p>`;
      }
      if(st.splitMode === "ratio"){
        return seg + `<p class="af-tip">${esc(t("af.ratioTip"))}</p><div class="af-rows">${members.filter(m => st.parts.has(m.id)).map(m => `<label class="af-row">${avatar(m)}<span>${esc(m.id === meId() ? t("af.me") : m.name)}</span>${numInput("data-ratio", m.id, st.ratio[m.id] == null ? "1" : st.ratio[m.id], "1")}<small>${esc(t("af.ratioUnit"))}</small></label>`).join("")}</div>`;
      }
      return seg + `<p class="af-tip">${esc(t("af.splitEqualTip"))}</p>`;
    }
    if(p === "date"){
      const y = new Date(); y.setDate(y.getDate() - 1);
      const yd = typeof sbIsoDay === "function" ? sbIsoDay(y) : "";
      return `<div class="af-pills">
        <button type="button" class="af-pill${st.date === today() ? " on" : ""}" data-date="${today()}" aria-pressed="${st.date === today()}">${esc(t("af.today"))}</button>
        <button type="button" class="af-pill${st.date === yd ? " on" : ""}" data-date="${yd}" aria-pressed="${st.date === yd}">${esc(t("af.yesterday"))}</button>
        <label class="af-datefield"><span class="sr-only">${esc(t("af.dateOther"))}</span><input type="date" class="af-date" value="${esc(st.date)}" max="${today()}"></label>
      </div>`;
    }
    return "";
  }

  function renderExtra(){
    const tt = totals();
    const feeKinds = [["none", t("af.feeNone")], ["service", t("af.feeService")], ["tax", t("af.feeTax")], ["both", t("af.feeBoth")]];
    const pctRow = st.fee === "none" ? "" : `
      <div class="af-pct">
        ${st.fee === "both" ? "" : FEE_PCTS.map(p => `<button type="button" data-pct="${p}" class="${st.feePct === p ? "on" : ""}" aria-pressed="${st.feePct === p}">${p}%</button>`).join("") + `<button type="button" data-pct="own" class="${st.feePct === "own" ? "on" : ""}" aria-pressed="${st.feePct === "own"}">${esc(t("af.feeOwn"))}</button>`}
        ${st.fee === "both" || st.feePct === "own" ? numInput("data-k", "feeOwn", st.feeOwn, t("af.feeAmountPh")) : ""}
        <span class="af-pct-eq" data-out="fee">＝ ${esc(money(tt.fee, st.cur))}</span>
      </div>
      <p class="af-tip" data-out="feeTip">${esc(t("af.feeIncluded", { total: money(tt.total, st.cur) }))}</p>
      <div class="af-tg af-tg-sm" role="group">
        <button type="button" data-feesplit="ratio" class="${st.feeSplit === "ratio" ? "on" : ""}" aria-pressed="${st.feeSplit === "ratio"}">${esc(t("af.feeByRatio"))}</button>
        <button type="button" data-feesplit="equal" class="${st.feeSplit === "equal" ? "on" : ""}" aria-pressed="${st.feeSplit === "equal"}">${esc(t("af.feeEqual"))}</button>
      </div>`;
    const ownSec = st.splitMode === "custom" ? "" : `
      <section class="af-sec">
        <h3>${esc(t("af.ownTitle"))} <small>${esc(t("af.ownHint"))}</small></h3>
        ${st.own.map((row, i) => `<div class="af-it" data-own="${i}">
          <div class="af-it-top">
            <input class="af-it-name" data-ownk="name" maxlength="40" autocomplete="off" placeholder="${esc(t("af.ownItemPh"))}" value="${esc(row.name)}">
            <input class="af-num af-it-amt" data-ownk="raw" inputmode="decimal" autocomplete="off" placeholder="${esc(t("af.feeAmountPh"))}" value="${esc(row.raw)}">
            <button type="button" class="af-it-del" data-act="own-del" aria-label="${esc(t("af.ownDel"))}">${ICO.x}</button>
          </div>
          <div class="af-pills af-pills-sm" aria-label="${esc(t("af.ownWhose"))}">${members.map(m => memberPill(m, row.who.includes(m.id), "who")).join("")}</div>
        </div>`).join("")}
        <button type="button" class="af-link af-add" data-act="own-add">${esc(t("af.ownAdd"))}</button>
      </section>`;
    return `<div class="af-extra">
      <section class="af-sec">
        <h3>${esc(t("af.feeTitle"))}</h3>
        <div class="af-tg af-tg-4" role="group" aria-label="${esc(t("af.feeTitle"))}">${feeKinds.map(([k, l]) => `<button type="button" data-fee="${k}" class="${st.fee === k ? "on" : ""}" aria-pressed="${st.fee === k}">${esc(l)}</button>`).join("")}</div>
        ${pctRow}
      </section>
      ${ownSec}
      <section class="af-sec">
        <h3>${esc(t("af.eachTitle"))} <small>${esc(t("af.eachHint"))}</small></h3>
        <div class="af-res" data-out="each"></div>
      </section>
      <section class="af-sec">
        <h3>${esc(t("af.noteTitle"))} <small>${esc(t("af.optional"))}</small></h3>
        <input class="af-note" data-k="note" maxlength="200" autocomplete="off" placeholder="${esc(t("af.notePh"))}" value="${esc(st.note)}">
      </section>
    </div>`;
  }

  function renderRepay(){
    const opts = sel => members.map(m => `<option value="${esc(m.id)}"${m.id === sel ? " selected" : ""}>${esc(m.id === meId() ? t("af.me") + "（" + m.name + "）" : m.name)}</option>`).join("");
    const sug = st.rSug && st.rSugCur === st.cur ? st.rSug : null;
    const chips = !sug ? `<p class="af-tip">${esc(t("af.suggestLoading"))}</p>`
      : !sug.length ? `<p class="af-tip">${esc(t("af.suggestNone"))}</p>`
      : `<div class="af-sug">${sug.map((x, i) => {
          const on = x.from === st.rFrom && x.to === st.rTo && near(parseAmt(st.rAmt).v, x.amt);
          return `<button type="button" class="${on ? "on" : ""}" data-sug="${i}" aria-pressed="${on}">${esc(t("af.sugLine", { from: nameOrYou(x.from), to: nameOrYou(x.to) }))} <b>${esc(money(x.amt, st.cur))}</b></button>`;
        }).join("")}</div>`;
    return `
      ${st.editRepay ? "" : `<p class="af-label">${esc(t("af.suggest"))}</p>${chips}`}
      <div class="af-ft">
        <div class="af-sel"><small id="afFromLbl">${esc(t("af.from"))}</small><select data-k="rFrom" aria-labelledby="afFromLbl">${opts(st.rFrom)}</select></div>
        <span class="af-ft-arrow" aria-hidden="true">${ICO.arrow}</span>
        <div class="af-sel"><small id="afToLbl">${esc(t("af.to"))}</small><select data-k="rTo" aria-labelledby="afToLbl"><option value=""${st.rTo ? "" : " selected"} disabled>${esc(t("af.pickPerson"))}</option>${opts(st.rTo)}</select></div>
      </div>
      ${amountRow("rAmt", t("af.amountAria"))}
      <div class="af-chips af-chips-2">
        <label class="af-chip af-chip-field"><small>${esc(t("af.date"))}</small><input type="date" data-k="rDate" value="${esc(st.rDate)}" max="${today()}"></label>
        <label class="af-chip af-chip-field"><small>${esc(t("af.noteTitle"))}</small><input data-k="rNote" maxlength="200" autocomplete="off" placeholder="${esc(t("af.optional"))}" value="${esc(st.rNote)}"></label>
      </div>
      ${oddLine()}`;
  }

  function render(focusSel){
    if(!root) return;
    const body = root.querySelector(".af-body");
    const keepScroll = body.scrollTop;
    root.querySelectorAll(".af-seg button").forEach(b => { const on = b.dataset.mode === st.mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    body.innerHTML = draftLine() + (st.mode === "repay" ? renderRepay() : renderExpense());
    body.scrollTop = keepScroll;
    refresh();
    if(focusSel){ const f = body.querySelector(focusSel); if(f) f.focus({ preventScroll: false }); }
  }

  // 不重畫整個面板，只更新算出來的數字（打字時游標才不會跑掉）
  function refresh(){
    if(!root) return;
    const go = root.querySelector(".af-go"), msg = root.querySelector(".af-msg");
    msg.textContent = ""; msg.className = "af-msg";
    if(st.mode === "repay"){
      const p = parseAmt(st.rAmt);
      root.querySelector(".af-amt-hint").textContent = twdHint(p.v) || (p.expr && p.v > 0 ? "＝ " + money(roundTo(p.v, st.cur), st.cur) : "");
      go.textContent = st.editRepay ? t("af.saveEdit") : p.v > 0 ? t("af.saveRepay", { amount: money(roundTo(p.v, st.cur), st.cur) }) : t("af.saveRepayEmpty");
      return;
    }
    const r = compute();
    const hint = root.querySelector(".af-amt-hint");
    if(hint) hint.textContent = (r.tt.amtExpr && r.tt.total > 0 ? "＝ " + money(r.tt.total, st.cur) + "  " : "") + (twdHint(r.tt.total) || (r.tt.total > 0 ? "" : t("af.receiptTotal")));
    go.textContent = st.edit ? t("af.saveEdit") : r.tt.total > 0 ? t("af.save", { amount: money(r.tt.total, st.cur) }) : t("af.saveEmpty");
    const chips = root.querySelectorAll(".af-chip b");
    if(chips[0]) chips[0].textContent = payerChip();
    if(chips[1]) chips[1].textContent = splitChip();
    const we = root.querySelector('[data-out="whoEach"]');
    if(we){
      const a = (r.shares || []).map(x => Number(x.amount)), same = a.length > 1 && spread(a) <= Math.pow(10, -decimalsOf(st.cur)) * 1.01;
      we.textContent = same ? t(spread(a) > 0 ? "af.whoAbout" : "af.whoEach", { amount: money(Math.max(...a), st.cur) }) : "";
    }
    const fee = root.querySelector('[data-out="fee"]');
    if(fee) fee.textContent = "＝ " + money(r.tt.fee, st.cur);
    const tip = root.querySelector('[data-out="feeTip"]');
    if(tip) tip.textContent = t("af.feeIncluded", { total: money(r.tt.total, st.cur) });
    // 多人付款／自訂金額的加總檢查
    const pc = root.querySelector('[data-check="payer"]');
    if(pc){
      const sum = members.reduce((s, m) => s + (parseAmt(st.payerAmts[m.id]).v || 0), 0);
      pc.textContent = near(sum, r.tt.total) ? t("af.sumOk", { sum: money(sum, st.cur) }) : t("af.sumOff", { sum: money(sum, st.cur), diff: money(roundTo(r.tt.total - sum, st.cur), st.cur) });
      pc.classList.toggle("ok", near(sum, r.tt.total) && sum > 0);
    }
    const cc = root.querySelector('[data-check="custom"]');
    if(cc){
      const sum = members.reduce((s, m) => s + (parseAmt(st.custom[m.id]).v || 0), 0);
      cc.textContent = near(sum, r.tt.subtotal) ? t("af.sumOk", { sum: money(sum, st.cur) }) : t("af.sumOff", { sum: money(sum, st.cur), diff: money(roundTo(r.tt.subtotal - sum, st.cur), st.cur) });
      cc.classList.toggle("ok", near(sum, r.tt.subtotal) && sum > 0);
    }
    const each = root.querySelector('[data-out="each"]');
    if(each){
      if(!r.shares){ each.innerHTML = `<p class="af-tip">${esc(r.error || t("af.eachWaiting"))}</p>`; }
      else {
        const sum = r.shares.reduce((s, x) => s + Number(x.amount || 0), 0);
        each.innerHTML = `<div class="af-res-grid">${r.shares.map(x => { const m = members.find(mm => mm.id === x.member_id) || { id: x.member_id, name: memberName(x.member_id) }; return `<div>${avatar(m)}<span>${esc(nameOrYou(x.member_id))}</span><b>${esc(money(x.amount, st.cur))}</b></div>`; }).join("")}</div>
          <p class="af-ok${near(sum, r.tt.total) ? "" : " off"}">${esc(near(sum, r.tt.total) ? t("af.eachOk", { total: money(sum, st.cur) }) : t("af.eachOff", { sum: money(sum, st.cur), diff: money(roundTo(r.tt.total - sum, st.cur), st.cur) }))}</p>`;
      }
    }
  }
  function twdHint(v){
    if(!(v > 0) || st.cur === "TWD" || typeof convertToTWD !== "function") return "";
    const twd = Number(convertToTWD(v, st.cur));
    return twd > 0 ? "≈NT$" + Math.round(twd).toLocaleString() : "";
  }

  // ---------- 一鍵帶入：跟債務關係表同一份資料 ----------
  async function loadSuggestions(){
    const cur = st.cur;
    if(st.rSugCur === cur && st.rSug) return;
    st.rSug = null; st.rSugCur = cur;
    let tx = null;
    if(window.sbRepaySuggest && window.sbRepaySuggest.currency === cur) tx = window.sbRepaySuggest.tx;
    else if(window.sb && window.myMember && typeof buildDebtMatrix === "function"){
      try {
        const gid = window.myMember.group_id;
        const [e, r] = await Promise.all([
          sbAll(() => window.sb.from("expenses").select("*").eq("group_id", gid).eq("currency", cur)),
          sbAll(() => window.sb.from("repayments").select("*").eq("group_id", gid).eq("currency", cur))
        ]);
        if(e.error || r.error) throw e.error || r.error;   // 只讀到一半的帳算出來是錯的，寧可不建議
        const owed = buildDebtMatrix(e.data || [], r.data || []);
        tx = [];
        Object.keys(owed).forEach(c => Object.keys(owed[c]).forEach(d => { const a = owed[c][d]; if(a > 0.05) tx.push({ from: d, to: c, amt: roundTo(a, cur) }); }));
      } catch(err){ tx = []; }
    }
    if(!st || st.rSugCur !== cur) return;
    const me = meId();
    st.rSug = (tx || []).filter(x => x.from === me || x.to === me).concat((tx || []).filter(x => x.from !== me && x.to !== me))
      .sort((a, b) => ((b.from === me) - (a.from === me)) || ((b.to === me) - (a.to === me)) || (b.amt - a.amt)).slice(0, 8);
    if(st.mode === "repay" && root) render();
  }

  // ---------- 小選單（幣別、類別） ----------
  function popover(anchor, items, onPick){
    closePopover();
    const pop = document.createElement("div");
    pop.className = "af-pop";
    pop.setAttribute("role", "listbox");
    pop.innerHTML = items.map(it => `<button type="button" role="option" data-v="${esc(it.v)}" aria-selected="${!!it.on}" class="${it.on ? "on" : ""}">${it.html}</button>`).join("");
    root.querySelector(".af-sheet").appendChild(pop);
    const a = anchor.getBoundingClientRect(), s = root.querySelector(".af-sheet").getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(a.left - s.left, s.width - pop.offsetWidth - 8)) + "px";
    const below = a.bottom - s.top + 6;
    pop.style.top = (below + pop.offsetHeight > s.height - 8 ? Math.max(8, a.top - s.top - pop.offsetHeight - 6) : below) + "px";
    pop.addEventListener("click", e => { const b = e.target.closest("button[data-v]"); if(!b) return; closePopover(); onPick(b.dataset.v); });
    const first = pop.querySelector(".on") || pop.querySelector("button");
    if(first) first.focus();
  }
  function closePopover(){ if(root){ const p = root.querySelector(".af-pop"); if(p) p.remove(); } }

  // 先填項目；項目已經有了（再記一筆一樣的、切去還款又切回來）就直接到金額
  const firstField = () => st.desc.trim() ? ".af-amt-in" : ".af-desc";

  // ---------- 事件 ----------
  function bind(){
    const sheet = root.querySelector(".af-sheet");
    // 用這個面板自己（currentTarget），不用 root：沒填東西時點暗處會馬上關，root 已經變成 null（v1052 手機上的錯誤）
    root.addEventListener("mousedown", e => { if(e.target === e.currentTarget) e.currentTarget.dataset.down = "1"; });
    root.addEventListener("click", e => { const el = e.currentTarget, down = e.target === el && el.dataset.down; el.dataset.down = ""; if(down) requestClose(); });
    root.querySelector(".af-close").addEventListener("click", requestClose);
    root.querySelectorAll(".af-seg button").forEach(b => b.addEventListener("click", () => {
      if(st.mode === b.dataset.mode) return;
      st.mode = b.dataset.mode;
      render(st.mode === "repay" ? null : firstField());
      if(st.mode === "repay") loadSuggestions();
    }));
    root.querySelector(".af-go").addEventListener("click", save);
    sheet.addEventListener("keydown", e => {
      if(e.key === "Escape"){ e.stopPropagation(); if(root.querySelector(".af-pop")) closePopover(); else requestClose(); }
      if(e.key === "Tab") trapFocus(e);
      // 注音、拼音選字時按的 Enter 不算（isComposing；舊瀏覽器是 keyCode 229）
      if(e.key === "Enter" && e.target.matches(".af-desc") && !e.isComposing && e.keyCode !== 229){ e.preventDefault(); const a = root.querySelector(".af-amt-in"); if(a) a.focus(); }
    });
    const body = root.querySelector(".af-body");
    const later = () => { clearTimeout(draftTimer); draftTimer = setTimeout(keepDraft, 400); };
    ["input", "change", "click"].forEach(ev => body.addEventListener(ev, later));
    body.addEventListener("input", onInput);
    body.addEventListener("change", onChange);
    body.addEventListener("click", onClick);
    // 手機往下拉把手關掉
    let y0 = null, dy = 0;
    const handle = root.querySelector(".af-handle"), top = root.querySelector(".af-top");
    const start = e => { if(isDesktopish()) return; y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = "none"; };
    const move = e => { if(y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sheet.style.transform = `translateY(${dy}px)`; };
    const end = () => { if(y0 == null) return; y0 = null; sheet.style.transition = ""; sheet.style.transform = ""; if(dy > 90) requestClose(); };
    [handle, top].forEach(el => { el.addEventListener("touchstart", start, { passive: true }); el.addEventListener("touchmove", move, { passive: true }); el.addEventListener("touchend", end); el.addEventListener("touchcancel", end); });
  }
  function trapFocus(e){
    const f = Array.from(root.querySelectorAll("button, input, select, textarea, [tabindex]")).filter(x => !x.disabled && x.offsetParent !== null && x.tabIndex >= 0);
    if(!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
  }
  function onInput(e){
    const el = e.target;
    st.dirty = true;
    if(el.dataset.k){
      st[el.dataset.k] = el.value;
      // 認得的馬上換；認不得的等停下來再決定，打到一半類別才不會跳來跳去
      if(el.dataset.k === "desc" && !st.catManual){
        const g = guessCategory(el.value, clues(), true);
        if(g !== "general" && g !== st.cat){ st.cat = g; updateCatChip(); }
        settleSoon();
      }
      if(el.dataset.k === "note" && !st.edit) settleSoon();
      if(el.dataset.k === "rAmt") { /* 手動改金額就不算一鍵帶入 */ root.querySelectorAll(".af-sug button").forEach(b => { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); }); }
    } else if(el.dataset.pay) st.payerAmts[el.dataset.pay] = el.value;
    else if(el.dataset.custom) st.custom[el.dataset.custom] = el.value;
    else if(el.dataset.ratio) st.ratio[el.dataset.ratio] = el.value;
    else if(el.dataset.ownk){ const i = Number(el.closest("[data-own]").dataset.own); st.own[i][el.dataset.ownk] = el.value; if(!st.edit) settleSoon(); }
    refresh();
  }
  function onChange(e){
    const el = e.target;
    if(el.matches(".af-date")){ if(el.value){ st.date = el.value; st.dirty = true; st.panel = null; render(); } return; }
    if(el.dataset.k === "rFrom" || el.dataset.k === "rTo" || el.dataset.k === "rDate"){ st[el.dataset.k] = el.value; st.dirty = true; if(el.dataset.k !== "rDate") render(); else { const o = root.querySelector(".af-odd"), x = oddDate(); if(o){ o.textContent = x; o.hidden = !x; } refresh(); } }
  }
  function updateCatChip(){
    const b = root.querySelector(".af-cat");
    if(!b) return;
    const cm = (window.CATEGORY_MAP || {})[st.cat] || {};
    b.style.setProperty("--cat", cm.color || "#868E96");
    b.querySelector(".af-cat-ico").innerHTML = cm.icon || "";
    b.querySelector(".af-cat-ico + span").textContent = cm.name || "";
  }
  function onClick(e){
    const b = e.target.closest("button");
    if(!b) return;
    if(b.matches(".af-cur")){
      if(st.lockCur) return;
      const codes = shownCodes(); if(!codes.includes(st.cur)) codes.unshift(st.cur);
      popover(b, codes.map(code => ({ v: code, on: code === st.cur, html: `<span class="af-pop-flag">${typeof currencyFlagImgHTML === "function" ? currencyFlagImgHTML(code) : ""}</span><span>${esc(curMeta(code).label)}</span><small>${esc(code)}</small>` })), v => {
        st.cur = v; st.dirty = true; sharesCache.key = "";
        if(st.mode === "repay"){ st.rSug = null; render(); loadSuggestions(); } else render(".af-amt-in");
      });
      return;
    }
    if(b.matches(".af-cat")){
      popover(b, CAT_ORDER.map(k => { const cm = (window.CATEGORY_MAP || {})[k] || {}; return { v: k, on: k === st.cat, html: `<span class="af-pop-ico" style="--cat:${esc(cm.color || "#868E96")}">${cm.icon || ""}</span><span>${esc(cm.name || k)}</span>` }; }), v => { st.cat = v; st.catManual = true; st.catTouched = true; st.dirty = true; updateCatChip(); });
      return;
    }
    if(b.dataset.panel){ st.panel = st.panel === b.dataset.panel ? null : b.dataset.panel; render(); return; }
    if(b.dataset.payer){ st.payer = b.dataset.payer; st.dirty = true; render(); return; }
    if(b.dataset.part){ const id = b.dataset.part; if(st.parts.has(id)) st.parts.delete(id); else st.parts.add(id); st.dirty = true; render(); return; }
    if(b.dataset.combo){ st.parts = new Set(b.dataset.combo.split(",").filter(id => members.some(m => m.id === id))); st.dirty = true; render(); return; }
    if(b.dataset.who){ const i = Number(b.closest("[data-own]").dataset.own), id = b.dataset.who, w = st.own[i].who; const k = w.indexOf(id); if(k >= 0) w.splice(k, 1); else w.push(id); st.dirty = true; render(); return; }
    if(b.dataset.date){ st.date = b.dataset.date; st.dirty = true; st.panel = null; render(); return; }
    if(b.dataset.split){ st.splitMode = b.dataset.split; st.dirty = true; render(); return; }
    if(b.dataset.fee){ st.fee = b.dataset.fee; if(st.fee === "both") st.feePct = "own"; else if(st.feePct === "own" && !st.feeOwn) st.feePct = 10; st.dirty = true; render(st.fee === "both" ? '[data-k="feeOwn"]' : null); return; }
    if(b.dataset.pct){ st.feePct = b.dataset.pct === "own" ? "own" : Number(b.dataset.pct); st.dirty = true; render(st.feePct === "own" ? '[data-k="feeOwn"]' : null); return; }
    if(b.dataset.feesplit){ st.feeSplit = b.dataset.feesplit; st.dirty = true; render(); return; }
    if(b.dataset.sug != null){
      const x = st.rSug[Number(b.dataset.sug)];
      st.rFrom = x.from; st.rTo = x.to; st.rAmt = String(x.amt); st.dirty = true; render();
      return;
    }
    const act = b.dataset.act;
    if(act === "draft-clear"){ startOver(); return; }
    if(act === "payer-multi"){ st.payerMode = "multi"; render('[data-pay]'); return; }
    if(act === "payer-single"){ st.payerMode = "single"; render(); return; }
    if(act === "all"){ st.parts = new Set(members.map(m => m.id)); st.dirty = true; render(); return; }
    if(act === "none"){ st.parts = new Set(); st.dirty = true; render(); return; }
    if(act === "own-add"){ st.own.push({ name: "", raw: "", who: [] }); render('[data-own="' + (st.own.length - 1) + '"] .af-it-name'); return; }
    if(act === "own-del"){ st.own.splice(Number(b.closest("[data-own]").dataset.own), 1); render(); return; }
    if(b.matches(".af-more")){ st.extra = !st.extra; render(); return; }
    if(b.matches(".af-sum")){ st.extra = true; render(); return; }
    if(b.matches(".af-cam")){ openCamera(); return; }
  }

  // 拍收據：沿用幣別頁那套照片拆單（在幣別頁就直接打開，其他頁跳過去）
  function openCamera(){
    const cur = st.cur;
    dropDraft();
    const aiBtn = document.getElementById("aiReceiptBtn");
    if(typeof CURRENCY !== "undefined" && CURRENCY === cur && aiBtn){ close(true); setTimeout(() => aiBtn.click(), 120); return; }
    close(true);
    // 嵌在群組首頁裡的話整頁跳過去，不要只換掉那個小框
    const target = "/splitbill/currency.html?c=" + encodeURIComponent(cur) + "&ai=1";
    if(document.documentElement.classList.contains("sb-embed") && window.top !== window){ try { window.top.location.href = target; return; } catch(e){} }
    location.href = target;
  }

  // ---------- 存檔 ----------
  // field：哪一格沒填好，游標直接過去
  function showError(text, field){
    const msg = root.querySelector(".af-msg");
    msg.textContent = text; msg.className = "af-msg err";
    const f = field && root.querySelector(field);
    if(f) f.focus();
  }
  async function save(){
    if(st.busy) return;
    const sb = window.sb, me = window.myMember;
    if(!sb || !me){ showError(t("af.errNotReady")); return; }
    const go = root.querySelector(".af-go");
    if(st.mode === "repay"){
      const p = parseAmt(st.rAmt);
      if(!(p.v > 0)){ showError(t("af.errAmount")); return; }
      if(!st.rFrom || !st.rTo || st.rFrom === st.rTo){ showError(t("af.errSame")); return; }
      if(askDate()) return;
      const amount = roundTo(p.v, st.cur);
      const payload = { from_member: st.rFrom, to_member: st.rTo, amount, note: st.rNote.trim() || null, payment_date: st.rDate || today(), created_by: me.id, currency: st.cur };
      st.busy = true; go.disabled = true; go.textContent = t("summary.savingEllipsis");
      if(st.editRepay){
        // 送出的 created_by 是改的人，但資料庫會留住原本的記帳者，誰改的另外記在修改紀錄（v1072）
        const id = st.editRepay.record.id;
        try {
          const { error } = await sb.from("repayments").update(payload).eq("id", id);
          if(error) throw error;
          const cur = st.cur;
          close("saved");
          if(typeof window.showToast === "function") showToast(t("currency.updatedDone"));
          document.dispatchEvent(new CustomEvent("sb-record-saved", { detail: { kind: "repay", currency: cur, edited: true, record: Object.assign({ id }, payload), title: memberName(payload.from_member) + " → " + memberName(payload.to_member) } }));
        } catch(err){
          st.busy = false; go.disabled = false; refresh();
          showError(t("currency.updateFailed") + sbErrText(err));
        }
        return;
      }
      keepDraft(true);
      try {
        const { data, error } = await sb.from("repayments").insert(payload).select().single();
        if(error) throw error;
        localStorage.setItem("sb_last_active_currency", st.cur);
        const rec = data || payload, cur = st.cur;
        close("saved");
        if(typeof window.showRecordSuccess === "function") window.showRecordSuccess({
          title: t("record.repaymentTitle"),
          headline: `${memberName(rec.from_member)} → ${memberName(rec.to_member)}`,
          amount: money(amount, cur),
          rows: [{ label: t("record.date"), value: sbDay(rec.payment_date) }].concat(rec.note ? [{ label: t("record.note"), value: rec.note }] : []),
          onEdit: data ? () => open({ mode: "repay", currency: cur, editRepay: { record: data } }) : null
        });
        document.dispatchEvent(new CustomEvent("sb-record-saved", { detail: { kind: "repay", currency: cur, record: rec } }));
      } catch(err){
        st.busy = false; go.disabled = false; refresh(); st.unsure = !!(window.sbNet && sbNet.unreachable(err)); keepDraft();
        showError(t("summary.saveFailedPrefix") + sbErrText(err));
      }
      return;
    }
    if(!st.desc.trim()){ showError(t("af.errDesc"), ".af-desc"); return; }
    if(!FS){ try { FS = await import("./" + sbAsset("expense-form-shared.js")); } catch(e){ showError(t("summary.networkErrorFallback")); return; } }
    const r = compute();
    if(r.error || !r.shares){ showError(r.error || t("af.errAmount"), r.tt.total > 0 ? null : ".af-amt-in"); return; }
    const sum = r.shares.reduce((s, x) => s + Number(x.amount || 0), 0);
    if(!near(sum, r.tt.total)){ showError(t("af.eachOff", { sum: money(sum, st.cur), diff: money(roundTo(r.tt.total - sum, st.cur), st.cur) })); return; }
    if(askDate()) return;
    if(settle){ clearTimeout(settle); settle = 0; regain(); }   // 剛打完名稱就按儲存
    const desc = st.desc.trim(), note = st.note.trim(), cur = st.cur;
    // 編輯：原本描述裡藏的標記（固定支出、跨幣別…）要黏回去，不然會弄丟
    const meta = st.edit && st.edit.meta ? " " + st.edit.meta : "";
    const row = {
      amount: r.tt.total, description: desc + meta, note: note || null,
      expense_date: st.date || today(), created_by: me.id,
      payers: r.payers, shares: withOwn(r.shares), currency: cur, category: st.cat || "general"
    };
    st.busy = true; go.disabled = true; go.textContent = t("summary.savingEllipsis");
    if(st.edit){
      const id = st.edit.record.id;
      try {
        const { error } = await sb.from("expenses").update(row).eq("id", id);
        if(error) throw error;
        learn(desc, st.cat, st.catTouched);
        close("saved");
        if(typeof window.showToast === "function") showToast(t("currency.updatedDone"));
        document.dispatchEvent(new CustomEvent("sb-record-saved", { detail: { kind: "expense", currency: cur, edited: true, record: Object.assign({ id }, row), title: desc } }));
      } catch(err){
        st.busy = false; go.disabled = false; refresh();
        showError(t("currency.updateFailed") + sbErrText(err));
      }
      return;
    }
    keepDraft(true);
    try {
      const { data: saved, error } = await sb.from("expenses").insert(row).select().single();
      if(error) throw error;
      localStorage.setItem("sb_last_active_currency", cur);
      // 手動改過類別就記起來，下次同樣的品項直接猜對
      learn(desc, st.cat, st.catTouched);
      const catMeta = (typeof getCategoryMeta === "function" && getCategoryMeta(desc, note, row.category)) || {};
      const mine = r.shares.find(x => x.member_id === me.id);
      close("saved");
      if(typeof window.showRecordSuccess === "function") window.showRecordSuccess({
        nag: true,
        pai: { id: saved && saved.id, amount: r.tt.total, currency: cur, myId: me.id, expenses: window.allGroupExpenses || [] },
        title: t("record.expenseTitle"),
        headline: desc,
        amount: money(r.tt.total, cur),
        rows: [
          { label: t("record.category"), value: catMeta.name || "" },
          { label: t("record.payer"), value: r.payers.map(x => memberName(x.member_id)).join("、") },
          { label: t("record.split"), value: r.shares.length > 1 ? t("receipt.splitAmong", { count: r.shares.length }) : t("receipt.personalOnly"), people: r.shares.map(x => members.find(m => m.id === x.member_id) || { id: x.member_id, name: memberName(x.member_id) }) }
        ].concat(mine ? [{ label: t("record.myShare"), value: money(mine.amount, cur) }] : [])
          .concat([{ label: t("record.date"), value: sbDay(row.expense_date) }])
          .concat(note ? [{ label: t("record.note"), value: note }] : []),
        onEdit: saved ? () => open({ currency: cur, edit: { record: saved, title: desc, note, meta: "", cat: row.category } }) : null
      });
      document.dispatchEvent(new CustomEvent("sb-record-saved", { detail: { kind: "expense", currency: cur, record: saved || row } }));
    } catch(err){
      st.busy = false; go.disabled = false; refresh(); st.unsure = !!(window.sbNet && sbNet.unreachable(err)); keepDraft();
      showError(t("summary.saveFailedPrefix") + sbErrText(err));
    }
  }

  // ---------- 填到一半的（v1060） ----------
  // 手機把頁面收掉、不小心離開時，內容留在這台裝置，下次打開表單接著填。一天後不留；
  // 存好、自己按「放棄」、登出（saved-data.js）都會刪掉。改舊紀錄的不留。
  const DRAFT = "sb-form-draft:", DRAFT_MS = 24 * 3600 * 1000;
  const DRAFT_KEYS = ["mode", "cur", "amt", "desc", "cat", "catManual", "catTouched", "payerMode", "payer", "payerAmts", "splitMode", "custom", "ratio", "date", "fee", "feePct", "feeOwn", "feeSplit", "own", "note", "extra", "rFrom", "rTo", "rAmt", "rDate", "rNote"];
  const draftKey = () => window.myMember ? DRAFT + window.myMember.group_id + ":" + window.myMember.id : null;
  let draftTimer = 0;
  function keepDraft(sending){
    clearTimeout(draftTimer);
    const key = draftKey();
    if(!key || !st || !root || !st.parts || st.edit || st.editRepay || !st.dirty) return;
    const any = st.mode === "repay" ? st.rAmt || st.rNote : st.desc.trim() || st.amt || st.note.trim() || st.own.some(o => o.raw || o.name);
    try {
      if(!any){ localStorage.removeItem(key); return; }
      if(sending) st.unsure = true;   // 送出過、不知道有沒有存成：之後再存草稿也要記得
      const d = { at: Date.now(), sending: !!st.unsure, parts: [...st.parts] };
      DRAFT_KEYS.forEach(k => { d[k] = st[k]; });
      localStorage.setItem(key, JSON.stringify(d));
    } catch(e){}
  }
  function readDraft(){
    try {
      const d = JSON.parse(localStorage.getItem(draftKey()) || "null");
      return d && Date.now() - d.at < DRAFT_MS ? d : null;
    } catch(e){ return null; }
  }
  function dropDraft(){ clearTimeout(draftTimer); const key = draftKey(); if(key) try { localStorage.removeItem(key); } catch(e){} }
  function useDraft(d){
    DRAFT_KEYS.forEach(k => { if(d[k] !== undefined) st[k] = d[k]; });
    // 這段時間有人退出了：把他從名單裡拿掉，其他照舊
    const here = id => members.some(m => m.id === id);
    st.parts = new Set((d.parts || []).filter(here));
    st.own = (st.own || []).map(o => Object.assign({}, o, { who: (o.who || []).filter(here) }));
    ["custom", "ratio", "payerAmts"].forEach(k => { st[k] = Object.fromEntries(Object.entries(st[k] || {}).filter(([id]) => here(id))); });
    st.dirty = true;
    st.draft = d.sending ? "sending" : "kept";
    st.unsure = !!d.sending;
  }
  function draftLine(){
    return st.draft ? `<div class="af-draft" role="status"><span>${esc(t(st.draft === "sending" ? "af.draftSending" : "af.draftKept"))}</span><button type="button" class="af-draft-clear" data-act="draft-clear">${esc(t("af.draftClear"))}</button></div>` : "";
  }
  function startOver(){
    dropDraft();
    st = freshState({ mode: st.mode });
    ready();
    render(st.mode === "expense" ? firstField() : null);
    if(st.mode === "repay") loadSuggestions();
  }
  let leaving = false;
  function keepWhenLeaving(){
    if(leaving) return;
    leaving = true;
    window.addEventListener("pagehide", () => keepDraft());
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "hidden") keepDraft(); });
  }

  // ---------- 開、關 ----------
  async function requestClose(){
    if(!root || closing) return;
    if(st && st.dirty && !st.busy){
      const ok = typeof sbConfirm === "function" ? await sbConfirm(t("af.discardQ"), t("af.discardTitle")) : confirm(t("af.discardQ"));
      if(!ok) return;
    }
    if(st && st.dirty && !st.busy && !st.edit && !st.editRepay) dropDraft();
    close(true);
  }
  function close(saved){
    if(!root || closing) return;
    closing = true;
    clearTimeout(draftTimer);
    if(saved === "saved" && st && !st.edit && !st.editRepay) dropDraft();
    const el = root;
    document.dispatchEvent(new CustomEvent("sb-add-form-closed", { detail: { saved: saved === "saved" } }));
    el.classList.remove("open");
    document.documentElement.classList.remove("af-lock");
    setTimeout(() => { el.remove(); closing = false; }, 240);
    root = null; st = null;
    if(lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }
  // 照抄一筆舊支出的付款人和分攤：每人一樣（差不到一個最小單位）就用「平分」給那幾個人，
  // 不一樣就用「自訂金額」，把每個人當時的份額填回去（服務費、個人自付都已經算在裡面）
  function applyCopy(c){
    const ids = new Set(members.map(m => m.id));
    const pay = (c.payers || []).filter(p => ids.has(p.member_id) && Number(p.amount) > 0);
    if(pay.length === 1) st.payer = pay[0].member_id;
    else if(pay.length > 1){ st.payerMode = "multi"; pay.forEach(p => { st.payerAmts[p.member_id] = String(p.amount); }); }
    const sh = (c.shares || []).filter(s => ids.has(s.member_id) && Number(s.amount) > 0);
    if(!sh.length) return;
    const vals = sh.map(s => Number(s.amount));
    const unit = Math.pow(10, -decimalsOf(st.cur));
    if(Math.max(...vals) - Math.min(...vals) <= unit * 1.01){ st.splitMode = "equal"; st.parts = new Set(sh.map(s => s.member_id)); }
    else { st.splitMode = "custom"; sh.forEach(s => { st.custom[s.member_id] = String(s.amount); }); }
  }
  // ---------- 編輯：從存好的紀錄還原表單 ----------
  const isExpr = c => !!c && /^[\d.+\-*/()]+$/.test(c) && /[+\-*/()]/.test(c);
  // 每人份額的算式（expense-form-shared.js 寫的）拆回本金、個人自付、稅費
  function parseShareCalc(calc, amount){
    const s = String(calc || "");
    const tm = s.match(/(稅額|稅金|服務費)(\d+(?:\.\d+)?)/);
    const am = s.match(/自付(\d+(?:\.\d+)?)(?:\[([^\]]*)\])?/);
    const rm = s.match(/^比例(\d+(?:\.\d+)?)份(\d+(?:\.\d+)?)/);
    const em = s.match(/^平分(\d+(?:\.\d+)?)/);
    const cm = s.match(/^自訂(\d+(?:\.\d+)?)(?:\[([^\]]*)\])?/);
    const out = { tax: tm ? parseFloat(tm[2]) : 0, taxLabel: tm ? tm[1] : "", add: am ? parseFloat(am[1]) : 0, addCalc: (am && am[2]) || "", base: 0, kind: "plain", weight: null, baseCalc: "" };
    if(rm){ out.kind = "ratio"; out.weight = parseFloat(rm[1]); out.base = parseFloat(rm[2]); }
    else if(em){ out.kind = "equal"; out.base = parseFloat(em[1]); }
    else if(cm){ out.kind = "custom"; out.base = parseFloat(cm[1]); out.baseCalc = cm[2] || ""; }
    else if(/^自付/.test(s)) out.kind = "addonOnly";
    else { out.base = Number(amount) || 0; out.baseCalc = isExpr(s) ? s : ""; }
    return out;
  }
  const spread = vals => vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  function restoreExpense(e){
    const cur = st.cur, unit = Math.pow(10, -decimalsOf(cur)), total = Number(e.amount) || 0;
    // 誰付
    const pay = (e.payers || []).filter(p => Number(p.amount) > 0);
    if(pay.length <= 1){
      st.payerMode = "single";
      if(pay[0]) st.payer = pay[0].member_id;
      const c = pay[0] && pay[0].calc;
      st.amt = isExpr(c) && near(parseAmt(c).v, total) ? c : String(total);
    } else {
      st.payerMode = "multi";
      pay.forEach(p => { st.payerAmts[p.member_id] = isExpr(p.calc) && near(parseAmt(p.calc).v, Number(p.amount)) ? p.calc : String(p.amount); });
      st.amt = String(total);
    }
    // 服務費／稅
    const ps = (e.shares || []).map(s => Object.assign({ id: s.member_id, amount: Number(s.amount) || 0 }, parseShareCalc(s.calc, s.amount)));
    const fee = roundTo(ps.reduce((a, p) => a + p.tax, 0), cur);
    if(fee > 0 && fee < total){
      const labels = ps.map(p => p.taxLabel).join(" ");
      st.fee = labels.includes("服務費") ? "service" : labels.includes("稅金") ? "tax" : "both";
      const pct = st.fee === "both" ? null : FEE_PCTS.find(p => near(roundTo(total - total / (1 + p / 100), cur), fee));
      if(pct) st.feePct = pct; else { st.feePct = "own"; st.feeOwn = String(fee); }
      // 每人稅費一樣、本金卻不一樣，當初選的是「全員平分」
      const taxed = ps.filter(p => p.tax > 0), based = ps.filter(p => p.kind !== "addonOnly");
      st.feeSplit = taxed.length > 1 && spread(taxed.map(p => p.tax)) <= unit * 1.01 && spread(based.map(p => p.base + p.add)) > unit * 1.01 ? "equal" : "ratio";
    }
    // 個人自付：有存品名的一項一列（好幾個人分的合回同一列），以前記的沒有品名，一人一列
    const byItem = {}, plainOwn = [];
    ps.filter(p => p.add > 0).forEach(p => {
      const s = (e.shares || []).find(x => x.member_id === p.id) || {}, items = Array.isArray(s.own) ? s.own : [];
      items.forEach(o => { const row = byItem[o.i] = byItem[o.i] || { name: o.name || "", raw: isExpr(o.expr) ? o.expr : String(o.total || o.amount), who: [] }; row.who.push(p.id); });
      const rest = roundTo(p.add - items.reduce((a, o) => a + (Number(o.amount) || 0), 0), cur);
      if(rest > 0) plainOwn.push({ name: "", raw: !items.length && isExpr(p.addCalc) ? p.addCalc : String(rest), who: [p.id] });
    });
    const own = Object.keys(byItem).sort((a, b) => a - b).map(k => byItem[k]).concat(plainOwn);
    const ratio = ps.filter(p => p.kind === "ratio");
    const based = ps.filter(p => p.kind !== "addonOnly");
    if(ratio.length){
      st.splitMode = "ratio";
      st.parts = new Set(ratio.map(p => p.id));
      ratio.forEach(p => { st.ratio[p.id] = String(p.weight); });
      st.own = own;
    } else if(ps.some(p => p.kind === "custom")){
      st.splitMode = "custom";
      ps.forEach(p => { if(p.base > 0) st.custom[p.id] = isExpr(p.baseCalc) ? p.baseCalc : String(p.base); });
    } else if(based.length && spread(based.map(p => p.base)) <= unit * 1.01 + 1e-9){
      st.splitMode = "equal";
      st.parts = new Set(based.map(p => p.id));
      st.own = own;
    } else {
      st.splitMode = "custom";
      ps.forEach(p => { const v = roundTo(p.base + p.add, cur); if(v > 0) st.custom[p.id] = isExpr(p.baseCalc) && !p.add ? p.baseCalc : String(v); });
    }
  }
  // 紀錄裡有已經退出的成員：編輯時還是要看得到他，名單裡補上
  function addMissingMembers(ids){
    const pool = (window.memberRows || []).concat(memberCache || []);
    ids.forEach(id => {
      if(!id || members.some(m => m.id === id)) return;
      const m = pool.find(x => x.id === id);
      members.push(m ? Object.assign({}, m) : { id, name: "?" });
    });
  }

  // 自動選類別的辭庫：基本的（category-words.js）列支出的頁面已經載了，菜名、連鎖店、景點（category-more.js）第一次用到時才載
  function loadCategoryWords(){
    if(typeof sbAssetUrl !== "function") return Promise.resolve();
    const get = (name, have) => have ? null : new Promise(done => {
      const s = document.createElement("script");
      s.src = sbAssetUrl(name);
      s.onload = done;
      s.onerror = () => { loadCategoryWords.p = null; s.remove(); done(); };
      document.head.appendChild(s);
    });
    return loadCategoryWords.p || (loadCategoryWords.p = Promise.all([get("category-words.js", window.SB_CATEGORY_KEYWORDS), get("category-more.js", window.SB_CATEGORY_MORE)]).then(remember));
  }
  // 辭庫和以前的紀錄載好之後，照目前打的名稱再選一次
  function regain(){
    if(!st || !root || st.catManual) return;
    const g = guessCategory(st.desc, clues());
    if(g !== st.cat){ st.cat = g; updateCatChip(); }
  }
  let settle = 0;
  function settleSoon(){ clearTimeout(settle); settle = setTimeout(() => { settle = 0; regain(); }, 600); }
  // 付款人、還款人還沒選（或已經退出）就先放第一個人
  function ready(){
    if(!st.parts) st.parts = new Set(members.map(m => m.id));
    if(!st.payer || !members.some(m => m.id === st.payer)) st.payer = members[0] && members[0].id;
    if(!st.rFrom || !members.some(m => m.id === st.rFrom)) st.rFrom = members[0] && members[0].id;
  }
  async function open(opts){
    opts = opts || {};
    loadCategoryWords().then(() => { if(st && !st.edit) regain(); });
    keepWhenLeaving();
    clearTimeout(settle); settle = 0;
    if(root){ if(opts.mode && st.mode !== opts.mode && !st.edit && !st.editRepay){ st.mode = opts.mode; render(); } return; }
    lastFocus = document.activeElement;
    st = freshState(opts);
    if(opts.edit && opts.edit.record){
      const ed = opts.edit, e = ed.record;
      st.mode = "expense";
      st.edit = { record: e, meta: ed.meta || "" };
      st.cur = e.currency || st.cur;
      st.lockCur = !!ed.lockCurrency;
      st.desc = ed.title != null ? ed.title : (e.description || "");
      st.note = ed.note || "";
      st.date = e.expense_date || st.date;
      st.cat = ed.cat || e.category || "general";
      st.catManual = st.cat !== "general";   // 改說明時不要換掉原本的類別；原本是「一般」（當時沒選到）的才跟著名稱選
    }
    if(opts.editRepay && opts.editRepay.record){
      const r = opts.editRepay.record;
      st.mode = "repay";
      st.editRepay = { record: r };
      st.cur = r.currency || st.cur;
      st.lockCur = !!opts.editRepay.lockCurrency;
      st.rFrom = r.from_member; st.rTo = r.to_member;
      st.rAmt = String(r.amount); st.rDate = r.payment_date || st.rDate; st.rNote = r.note || "";
    }
    if(opts.repay){
      const p = opts.repay;
      if(p.from) st.rFrom = p.from;
      if(p.to) st.rTo = p.to;
      if(p.amount) st.rAmt = String(p.amount);
      if(p.note) st.rNote = p.note;
      st.mode = "repay";
    }
    // 「再記一筆一樣的」：說明、金額、類別照抄，日期是今天；誰付、怎麼分等成員載入後再套
    if(opts.copy){
      const c = opts.copy;
      st.mode = "expense";
      st.desc = c.desc || "";
      if(Number(c.amount) > 0) st.amt = String(c.amount);
      if(c.cat && c.cat !== "general"){ st.cat = c.cat; st.catManual = true; }
    }
    root = shell();
    document.body.appendChild(root);
    document.documentElement.classList.add("af-lock");
    root.querySelector(".af-body").innerHTML = `<p class="af-tip af-loading">${esc(t("common.loading"))}</p>`;
    bind();
    requestAnimationFrame(() => root && root.classList.add("open"));
    for(let i = 0; i < 60 && !window.myMember && root; i++) await new Promise(r => setTimeout(r, 250));
    members = (await loadMembers()).slice();
    if(!root) return;
    if(st.edit){
      const e = st.edit.record;
      addMissingMembers([].concat((e.payers || []).map(p => p.member_id), (e.shares || []).map(s => s.member_id)));
    }
    if(st.editRepay) addMissingMembers([st.rFrom, st.rTo]);
    st.parts = new Set(members.map(m => m.id));
    if(opts.copy) applyCopy(opts.copy);
    if(st.edit) restoreExpense(st.edit.record);
    // 直接打開的才接著上次沒填完的；從某一筆帶進來的照那一筆
    const kept = opts.copy || opts.repay || opts.edit || opts.editRepay || st.dirty ? null : readDraft();
    if(kept && (!opts.mode || opts.mode === kept.mode)) useDraft(kept);
    ready();
    try { FS = FS || await import("./" + sbAsset("expense-form-shared.js")); } catch(e){}
    loadMemory().then(() => { if(!st || !st.edit) regain(); });
    if(!root) return;
    loadCombos();
    if(st.edit){
      const e = st.edit.record;
      st.orig = { key: editKey(), payers: e.payers || [], shares: e.shares || [] };
    }
    const editing = !!(st.edit || st.editRepay);
    render(st.mode === "expense" && !editing && !matchMedia("(pointer: coarse)").matches ? firstField() : null);
    if(editing){ const c = root.querySelector(".af-close"); if(c) c.focus({ preventScroll: true }); return; }
    if(st.mode === "repay") loadSuggestions();
    // 手機上直接跳出鍵盤（點 ＋ 本身就是使用者手勢，焦點可以直接給）
    if(st.mode === "expense" && matchMedia("(pointer: coarse)").matches){ const a = root.querySelector(firstField()); if(a) a.focus({ preventScroll: true }); }
  }
  window.sbAddForm = { open, close: () => close(true), isOpen: () => !!root, _parseAmt: parseAmt, _parseShareCalc: parseShareCalc, _dateLabel: dateLabel };
})();
