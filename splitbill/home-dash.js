// ============================================================
// 首頁帳務圖卡（home-dash.js）
//   1. 帳務狀態：淨額天平 + 跟每個人的欠款長條（左紅＝你欠他、右綠＝他欠你、長度＝金額、天數標籤＝放多久）
//   2. 這個月：半年趨勢 + 步調線（照目前速度月底大約花多少）+ 記帳日曆熱圖 + 類別長條（對照上月同期）+ 誰先墊錢
// 全部用首頁已經讀好的支出／還款算，不另外查資料庫。外幣用 convertToTWD 換成臺幣（約略）。
// ============================================================
(function(){
  "use strict";
  const T = (k, v) => typeof t === "function" ? t(k, v) : k;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const twd = (a, c) => typeof convertToTWD === "function" ? Number(convertToTWD(a, c || "TWD")) || 0 : Number(a) || 0;
  const meta = c => (typeof CURRENCIES !== "undefined" ? CURRENCIES.find(x => x.code === c) : null) || { code: c, symbol: c, flag: "" };
  const money = (a, c) => meta(c || "TWD").symbol + (typeof formatAmt === "function" ? formatAmt(Math.round(Math.abs(a))) : Math.round(Math.abs(a)).toLocaleString());
  const isoDay = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const realExp = e => e.category !== "xcur" && !/\[xcur:/.test(String(e.description || "") + String(e.note || ""));

  // ---------------- 1. 帳務狀態 ----------------
  function statusCard(el, o){
    // 派派的卡片可能被 summary.js 搬進某一列底下；整張重畫前先把它搬回原位，免得一起被清掉
    const nagHome = document.getElementById("nagCard");
    if(nagHome && el.contains(nagHome)) el.before(nagHome);
    const items = typeof sbNagItems === "function" ? sbNagItems(o.myId, o.expenses, o.repayments) : [];
    const people = {}, curs = {};
    let owe = 0, owed = 0, foreign = false;
    items.forEach(it => {
      const other = it.iOwe ? it.creditor : it.debtor;
      const v = twd(it.amount, it.currency);
      if(it.currency !== "TWD") foreign = true;
      const p = people[other] || (people[other] = { id: other, owe: 0, owed: 0, days: 0, score: 0, best: null, bestV: 0, paid: 0, total: 0, cur: {} });
      p.cur[it.currency || "TWD"] = 1; curs[it.currency || "TWD"] = 1;
      if(it.iOwe){ p.owe += v; owe += v; } else { p.owed += v; owed += v; }
      if(it.score > p.score){ p.score = it.score; p.days = it.days; }
      if(v > p.bestV){ p.bestV = v; p.best = it; }
      // 這一輪（從開始欠的那天起）已經還了多少
      const paidThisRound = (o.repayments || []).filter(r => (r.currency || "TWD") === it.currency && r.from_member === it.debtor && r.to_member === it.creditor && String(r.payment_date || "") >= it.since)
        .reduce((s, r) => s + (Number(r.amount) || 0), 0);
      p.paid += twd(paidThisRound, it.currency); p.total += twd(paidThisRound, it.currency) + v;
    });
    const list = Object.values(people).map(p => Object.assign(p, { net: p.owed - p.owe })).filter(p => Math.abs(p.net) >= 1)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
    const net = owed - owe;
    const pending = (o.repayments || []).filter(r => r.to_member === o.myId && r.confirm_status === "pending").length;
    // 金額裡有換算過的外幣就直接寫出來，才不會跟單一幣別的數字（派派、各幣別頁）對不起來
    const fxNote = cur => {
      const f = Object.keys(cur).filter(c => c !== "TWD");
      if(!f.length) return "";
      return `<span class="hd-fx">${esc(T(cur.TWD ? "dash.fxIncl" : "dash.fxOnly", { cur: f.length === 1 ? T("currencyName." + f[0]) : T("dash.fxMany") }))}</span>`;
    };
    const name = id => (o.memberById && o.memberById[id]) || "?";
    const member = id => (o.members || []).find(m => m.id === id) || { id, name: name(id) };

    if(!list.length){
      el.innerHTML = `<div class="hd-settled">
        <div class="hd-settled-ring"><span class="hd-check" aria-hidden="true"></span></div>
        <p class="hd-settled-title">${esc(T("dash.settled"))}</p>
        <p class="hd-settled-sub">${esc(T("dash.settledSub"))}</p></div>`;
      return;
    }
    const max = Math.max(owe, owed, 1);
    const needle = 50 + (net / max) * 50;
    const headline = Math.abs(net) < 1 ? T("dash.net.even") : net < 0 ? T("dash.net.owe", { amt: money(-net) }) : T("dash.net.owed", { amt: money(net) });
    let html = `<p class="hd-net ${net < -0.5 ? "neg" : net > 0.5 ? "pos" : ""}">${esc(headline)}${Math.abs(net) < 1 ? "" : fxNote(curs)}</p>
      <div class="hd-scale" role="img" aria-label="${esc(T("dash.owe", { amt: money(owe) }) + "，" + T("dash.owed", { amt: money(owed) }))}">
        <div class="hd-scale-track"></div>
        <div class="hd-scale-fill neg" style="--w:${(owe / max) * 50}%"></div>
        <div class="hd-scale-fill pos" style="--w:${(owed / max) * 50}%"></div>
        <div class="hd-scale-zero"></div>
        <div class="hd-scale-needle" style="--x:${needle}%"></div>
      </div>
      <div class="hd-scale-legend"><span class="neg">${esc(T("dash.owe", { amt: money(owe) }))}</span><span class="pos">${esc(T("dash.owed", { amt: money(owed) }))}</span></div>`;
    if(pending) html += `<a class="hd-pending" href="#todayCard">${esc(T("dash.pending", { n: pending }))}</a>`;

    // 誰欠誰：一人一列，左邊（紅）你欠他、右邊（綠）他欠你，長度＝金額，旁邊是欠了幾天
    const shown = list.slice(0, 6), extra = list.length - shown.length;
    const maxAmt = Math.max(...shown.map(p => Math.abs(p.net)), 1);
    // 派派今天已經唸過、縮成一行時：不再另外佔一行，改在那個人的列上放派派小臉（點標題的派派可以展開）
    const slim = window.__sbNagSlim;
    const paiRow = slim && shown.some(p => p.id === slim.other) ? slim.other : null;
    const nagEl = document.getElementById("nagCard");
    if(nagEl && nagEl.querySelector(".sb-nag-slim")) nagEl.hidden = !!paiRow;
    const rows = shown.map((p, i) => {
      const it = p.best, iOwe = p.net < 0;
      const url = it ? "currency.html?c=" + encodeURIComponent(it.currency) + (it.iOwe ? "&pay=" + encodeURIComponent(it.creditor) : "&nudge=" + encodeURIComponent(it.debtor)) : "";
      const prog = p.total > 0 ? Math.round(Math.min(1, p.paid / p.total) * 100) : 0;
      const lv = typeof sbNagLevel === "function" ? sbNagLevel(p.score) : 0;
      const amt = (iOwe ? "−" : "+") + money(Math.abs(p.net));
      const aria = name(p.id) + "，" + (iOwe ? T("dash.youOwe", { amt: money(-p.net) }) : T("dash.owesYou", { amt: money(p.net) })) + (p.days >= 1 ? "，" + T("dash.days", { n: p.days }) : "") + (prog ? "，" + T("dash.progress", { p: prog }) : "") + (p.id === paiRow ? "，" + T("dash.paiOn") : "");
      const w = Math.max(2, Math.abs(p.net) / maxAmt * 100).toFixed(1);
      const bar = `<i style="--w:${w}%"></i>`;
      return `<a class="hd-who" data-pid="${esc(p.id)}" ${url ? `href="${esc(url)}"` : ""} aria-label="${esc(aria)}" style="--d:${i * 70}ms">
        <span class="hd-who-p">${typeof renderAvatarHTML === "function" ? renderAvatarHTML(member(p.id), "avatar-sm") : ""}<span class="hd-who-name">${esc(name(p.id))}</span></span>
        <span class="hd-who-track" aria-hidden="true"><span class="hd-who-half neg">${iOwe ? bar : ""}</span><span class="hd-who-half pos">${iOwe ? "" : bar}</span></span>
        <span class="hd-who-v"><b class="${iOwe ? "neg" : "pos"}">${esc(amt)}</b>${fxNote(p.cur)}${p.days >= 1 ? `<span class="hd-age lv${Math.min(lv, 3)}${p.id === paiRow ? " has-pai" : ""}">${p.id === paiRow && typeof sbPieMascotSVG === "function" ? sbPieMascotSVG(slim.level, slim.mood) : ""}${esc(T("dash.days", { n: p.days }))}</span>` : ""}</span></a>`;
    }).join("");
    html += `<div class="hd-who-head" aria-hidden="true"><span></span><span class="hd-who-cols"><span>${esc(T("dash.colIOwe"))}</span><span>${esc(T("dash.colOwesMe"))}</span></span><span></span></div>
      <div class="hd-whos">${rows}</div>${extra > 0 ? `<p class="hd-more">${esc(T("dash.more", { n: extra }))}</p>` : ""}
      <p class="hd-hint">${esc(T("dash.listHint"))}${foreign ? "・" + esc(T("dash.approx")) : ""}</p>`;

    // 各幣別的淨額小籤（取代原本一行一行的列表，點了到那個幣別）
    const byCur = {};
    items.forEach(it => { byCur[it.currency] = (byCur[it.currency] || 0) + (it.iOwe ? -it.amount : it.amount); });
    const chips = Object.keys(byCur).filter(c => Math.abs(byCur[c]) >= 0.5).map(c => {
      const v = byCur[c];
      return `<a class="hd-cur ${v < 0 ? "neg" : "pos"}" href="currency.html?c=${encodeURIComponent(c)}"><span>${esc(meta(c).flag || "")} ${esc(meta(c).label || c)}</span><b>${v < 0 ? "−" : "+"}${esc(money(v, c))}</b></a>`;
    }).join("");
    if(chips) html += `<div class="hd-curs">${chips}</div>`;
    el.innerHTML = html;
    play(el);
  }

  // ---------------- 2. 這個月 ----------------
  // off：往回幾個月（0＝這個月）。點「最近半年」的某個月，整張卡換成那個月
  function monthCard(el, o, off){
    off = off || 0;
    const now = new Date();
    const base = new Date(now.getFullYear(), now.getMonth() - off, 1);
    const y = base.getFullYear(), m = base.getMonth(), isCur = off === 0;
    const dim = new Date(y, m + 1, 0).getDate(), pdim = new Date(y, m, 0).getDate();
    const today = isCur ? now.getDate() : dim;
    const ym = isoDay(base).slice(0, 7), pym = isoDay(new Date(y, m - 1, 1)).slice(0, 7);
    const all = (o.expenses || []).filter(realExp);
    const cur = all.filter(e => String(e.expense_date || "").startsWith(ym));
    const last = all.filter(e => String(e.expense_date || "").startsWith(pym));
    if(isCur && !cur.length && !last.length){ el.closest(".card").classList.add("hidden"); return; }
    el.closest(".card").classList.remove("hidden");
    el.dataset.cat = "";
    el.dataset.mark = isCur ? String(today) : "0";
    const title = document.getElementById("hdMonthTitle");
    if(title) title.textContent = T("dash.monthTitle", { m: m + 1, name: base.toLocaleDateString("en-US", { month: "long" }) + (y !== now.getFullYear() ? " " + y : "") });
    const v = e => twd(e.amount, e.currency);
    const dayOf = e => Number(String(e.expense_date).slice(8, 10));
    const total = cur.reduce((s, e) => s + v(e), 0);
    const lastSame = last.filter(e => dayOf(e) <= today).reduce((s, e) => s + v(e), 0);
    const lastTotal = last.reduce((s, e) => s + v(e), 0);
    const mine = k => cur.reduce((s, e) => s + (e[k] || []).filter(x => x.member_id === o.myId).reduce((a, x) => a + twd(x.amount, e.currency), 0), 0);
    const myShare = mine("shares"), myPaid = mine("payers");
    const pct = lastSame > 0 && (total > 0 || !isCur) ? Math.round((total - lastSame) / lastSame * 100) : null;
    const foreign = cur.some(e => (e.currency || "TWD") !== "TWD");
    const pctTxt = pct != null ? "・" + esc(T(isCur ? "dash.vsLast" : "dash.vsPrev", { p: (pct > 0 ? "+" : "") + pct + "%" })) : "";

    let html = `<div class="hd-month-head">
      <div class="hd-stat"><span class="hd-stat-lb">${esc(T("dash.groupSpend"))}</span><b class="hd-stat-v" data-count="${Math.round(total)}">${esc(money(total))}</b>
        <span class="hd-stat-sub">${esc(T("dash.bills", { n: cur.length }))}${pctTxt}</span></div>
      <div class="hd-stat"><span class="hd-stat-lb">${esc(T("dash.myShare"))}</span><b class="hd-stat-v" data-count="${Math.round(myShare)}">${esc(money(myShare))}</b>
        <span class="hd-stat-sub">${myPaid - myShare > 1 ? esc(T("dash.myFront", { amt: money(myPaid - myShare) })) : "&nbsp;"}</span></div></div>`;

    html += trendHtml(all, o.myId, now.getFullYear(), now.getMonth(), off);

    if(cur.length < 3){
      if(!cur.length){
        html += `<p class="hd-few">${esc(T(isCur ? "dash.noBillsYet" : "dash.noBillsPast"))}</p>`;
        el.innerHTML = html; wireTrend(el, o); play(el); return;
      }
      html += `<p class="hd-few">${esc(T(isCur ? "dash.fewBills" : "dash.fewBillsPast", { n: cur.length }))}</p>` + calendarHtml(cur, y, m, dim, today, null, Number(el.dataset.mark));
      el.innerHTML = html; wireCalendar(el, cur, y, m, dim, today, o); wireTrend(el, o); play(el); return;
    }

    // 步調線（過去的月份畫整個月，沒有預估）
    const cum = [], pcum = [];
    for(let d = 1, s = 0; d <= dim; d++){ s += cur.filter(e => dayOf(e) === d).reduce((a, e) => a + v(e), 0); cum.push(s); }
    for(let d = 1, s = 0; d <= pdim; d++){ s += last.filter(e => dayOf(e) === d).reduce((a, e) => a + v(e), 0); pcum.push(s); }
    const projection = isCur && today >= 7 && today < dim ? total / today * dim : null;
    const top = Math.max(projection || 0, lastTotal, total, 1) * 1.08;
    const PW = 320, PH = 118, L = 8, Rr = 8, TT = 14, B = 22;
    const X = d => L + (d - 1) / (dim - 1) * (PW - L - Rr), Xp = d => L + (d - 1) / (pdim - 1) * (PW - L - Rr), Y = val => PH - B - val / top * (PH - B - TT);
    const pts = (arr, upto, fx) => arr.slice(0, upto).map((val, i) => fx(i + 1).toFixed(1) + "," + Y(val).toFixed(1)).join(" ");
    const note = isCur ? (projection ? T("dash.pace", { amt: money(projection) }) : T("dash.paceEarly", { amt: money(lastTotal) })) : "";
    let pace = `<svg class="hd-pace" viewBox="0 0 ${PW} ${PH}" role="img" aria-label="${esc(note || T("dash.groupSpend") + " " + money(total))}">
      <line class="hd-pace-base" x1="${L}" y1="${PH - B}" x2="${PW - Rr}" y2="${PH - B}"/>
      ${lastTotal ? `<polyline class="hd-pace-last" points="${pts(pcum, pdim, Xp)}"/>` : ""}
      <polygon class="hd-pace-area" points="${X(1).toFixed(1)},${PH - B} ${pts(cum, today, X)} ${X(today).toFixed(1)},${PH - B}"/>
      <polyline class="hd-pace-now" points="${pts(cum, today, X)}" style="--len:600"/>
      ${projection ? `<line class="hd-pace-proj" x1="${X(today).toFixed(1)}" y1="${Y(total).toFixed(1)}" x2="${X(dim).toFixed(1)}" y2="${Y(projection).toFixed(1)}"/><circle class="hd-pace-end" cx="${X(dim).toFixed(1)}" cy="${Y(projection).toFixed(1)}" r="3.5"/>` : ""}
      <circle class="hd-pace-dot" cx="${X(today).toFixed(1)}" cy="${Y(total).toFixed(1)}" r="5"/>
      <text class="hd-pace-tx" x="${L}" y="${PH - 5}">1</text>${isCur ? `<text class="hd-pace-tx" x="${X(today).toFixed(1)}" y="${PH - 5}" text-anchor="middle">${esc(T("dash.today"))}</text>` : ""}<text class="hd-pace-tx" x="${PW - Rr}" y="${PH - 5}" text-anchor="end">${dim}</text>
    </svg>
    <div class="hd-pace-legend"><span class="now">${esc(isCur ? T("dash.thisMonth") : T("dash.monthTitle", { m: m + 1, name: base.toLocaleDateString("en-US", { month: "long" }) }))}</span>${lastTotal ? `<span class="last">${esc(T(isCur ? "dash.lastMonth" : "dash.prevMonth"))}</span>` : ""}</div>
`;
    // v1052：「月底大約多少」這句留在外面；本月累積的線圖收進下面的摺疊裡，首頁短一點
    if(note) html += `<p class="hd-pace-note">${esc(note)}</p>`;

    // 日曆、類別、誰先墊錢：手機上預設收起來（這張卡原本有好幾個螢幕高），電腦版預設展開；記住使用者的選擇
    let foldOpen = null;
    try{ foldOpen = localStorage.getItem("sb_fold_month"); }catch(err){}
    const isOpen = foldOpen === null ? window.matchMedia("(min-width: 1100px)").matches : foldOpen === "1";
    html += `<details class="hd-fold"${isOpen ? " open" : ""}><summary class="hd-fold-sum">${esc(T("dash.foldMore"))}</summary>`;
    html += `<div class="hd-sub-head">${esc(T("dash.paceHead"))}</div>` + pace;
    // 日曆＋類別長條
    html += `<div class="hd-month-grid"><div class="hd-cal-col">${calendarHtml(cur, y, m, dim, today, null, Number(el.dataset.mark))}</div><div class="hd-cat-col">${catHtml(cur, last.filter(e => dayOf(e) <= today), v, isCur)}</div></div>`;

    // 誰先墊錢
    const fr = {};
    cur.forEach(e => {
      (e.payers || []).forEach(x => fr[x.member_id] = (fr[x.member_id] || 0) + twd(x.amount, e.currency));
      (e.shares || []).forEach(x => fr[x.member_id] = (fr[x.member_id] || 0) - twd(x.amount, e.currency));
    });
    const frList = Object.keys(fr).map(id => ({ id, v: fr[id] })).filter(x => Math.abs(x.v) >= 1).sort((a, b) => b.v - a.v);
    if(frList.length >= 2){
      const fmax = Math.max(...frList.map(x => Math.abs(x.v)), 1);
      const name = id => id === o.myId ? T("dash.me") : ((o.memberById && o.memberById[id]) || "?");
      const rows = frList.slice(0, 4).map((x, i) => `<div class="hd-fr-row"><span class="hd-fr-name">${esc(name(x.id))}</span>
        <span class="hd-fr-track"><i class="hd-fr-bar ${x.v > 0 ? "front" : "back"}" style="--w:${(Math.abs(x.v) / fmax * 50).toFixed(1)}%;--d:${i * 70}ms"></i></span>
        <span class="hd-fr-amt">${x.v > 0 ? "+" : "−"}${esc(money(x.v))}</span></div>`).join("");
      html += `<div class="hd-sub-head">${esc(T("dash.who"))}</div><p class="hd-hint">${esc(T("dash.whoHint"))}</p><div class="hd-fr">${rows}</div>`;
    }
    html += `</details>`;
    if(foreign) html += `<p class="hd-hint">${esc(T("dash.approx"))}</p>`;
    el.innerHTML = html;
    const fold = el.querySelector(".hd-fold");
    if(fold) fold.addEventListener("toggle", () => { try{ localStorage.setItem("sb_fold_month", fold.open ? "1" : "0"); }catch(err){} });
    wireCalendar(el, cur, y, m, dim, today, o);
    wireCats(el, cur, y, m, dim, today, o);
    wireTrend(el, o);
    play(el);
  }

  // 最近半年：每月一組長條，淺色＝群組花費、深色＝你的分攤；這個月只算到今天（斜紋）。點一個月，整張卡換成那個月
  function trendHtml(all, myId, y, m, off){
    const lang = typeof getLang === "function" ? getLang() : "zh-Hant";
    const loc = lang === "ja" ? "ja-JP" : lang === "en" ? "en-US" : "zh-TW";
    const firstYm = all.reduce((a, e) => { const s = String(e.expense_date || "").slice(0, 7); return s && (!a || s < a) ? s : a; }, "");
    const months = [];
    for(let i = 5; i >= 0; i--){
      const d = new Date(y, m - i, 1), ym = isoDay(d).slice(0, 7);
      if(firstYm && ym < firstYm) continue;
      let g = 0, me = 0;
      all.forEach(e => {
        if(!String(e.expense_date || "").startsWith(ym)) return;
        g += twd(e.amount, e.currency);
        (e.shares || []).forEach(x => { if(x.member_id === myId) me += twd(x.amount, e.currency); });
      });
      months.push({ off: i, g, me, label: d.toLocaleDateString(loc, { month: "short" }) });
    }
    if(months.filter(x => x.g > 0).length < 2) return "";
    const max = Math.max(...months.map(x => x.g), 1);
    const cols = months.map((x, i) => {
      const tip = T(x.off === 0 ? "dash.trendTipNow" : "dash.trendTip", { m: x.label, g: money(x.g), me: money(x.me) });
      return `<button type="button" class="hd-tr-col${x.off === 0 ? " is-cur" : ""}${x.off === off ? " is-picked" : ""}" data-off="${x.off}" aria-label="${esc(tip)}" aria-pressed="${x.off === off}">
        <span class="hd-tr-bars"><i class="g" style="--h:${(x.g / max * 100).toFixed(1)}%;--d:${i * 60}ms"></i><i class="me" style="--h:${(x.me / max * 100).toFixed(1)}%;--d:${i * 60 + 30}ms"></i></span>
        <span class="hd-tr-lb">${esc(x.label)}</span></button>`;
    }).join("");
    return `<div class="hd-sub-head">${esc(T("dash.trend"))}</div>
      <div class="hd-tr">${cols}</div>
      <div class="hd-tr-foot">${off ? `<button type="button" class="hd-tr-back" data-off="0">${esc(T("dash.backToNow"))}</button>` : `<span class="hd-hint hd-hint-l">${esc(T("dash.trendHint"))}</span>`}<span class="hd-tr-leg"><span class="g">${esc(T("dash.groupSpend"))}</span><span class="me">${esc(T("dash.myShare"))}</span></span></div>`;
  }

  function wireTrend(el, o){
    el.querySelectorAll(".hd-tr-col, .hd-tr-back").forEach(b => b.addEventListener("click", () => {
      const k = Number(b.dataset.off) || 0;
      if(b.classList.contains("is-picked")) return;
      monthCard(el, o, k);
      const t = el.querySelector(".hd-tr-col.is-picked"); if(t) t.focus({ preventScroll: true });
    }));
  }

  function catOf(e){
    const c = typeof getCategoryMeta === "function" ? getCategoryMeta(e.description, e.note, e.category) : null;
    return c ? { key: c.type || "general", name: c.name, color: c.color } : { key: "general", name: T("dash.other"), color: "#868E96" };
  }

  function calendarHtml(cur, y, m, dim, today, cat, mark){
    const v = e => twd(e.amount, e.currency);
    const day = {};
    cur.filter(e => !cat || catOf(e).key === cat).forEach(e => { const d = Number(String(e.expense_date).slice(8, 10)); day[d] = (day[d] || 0) + v(e); });
    const vals = Object.values(day).sort((a, b) => a - b);
    const q = p => vals.length ? vals[Math.min(vals.length - 1, Math.floor(p * vals.length))] : 0;
    const cuts = [q(0.25), q(0.5), q(0.75)];
    const lvOf = val => !val ? 0 : val <= cuts[0] ? 1 : val <= cuts[1] ? 2 : val <= cuts[2] ? 3 : 4;
    const lang = typeof getLang === "function" ? getLang() : "zh-Hant";
    const wk = Array.from({ length: 7 }, (_, i) => new Date(2026, 1, 1 + i).toLocaleDateString(lang === "ja" ? "ja-JP" : lang === "en" ? "en-US" : "zh-TW", { weekday: "narrow" }));
    const first = new Date(y, m, 1).getDay();
    let cells = wk.map(w => `<span class="hd-cal-wk">${esc(w)}</span>`).join("") + "<span></span>".repeat(first);
    for(let d = 1; d <= dim; d++){
      const future = d > today, lv = lvOf(day[d]);
      cells += `<button type="button" class="hd-cal-d lv${lv}${d === (mark == null ? today : mark) ? " is-today" : ""}${future ? " is-future" : ""}" data-day="${d}" style="--d:${d * 14}ms" ${future ? "disabled" : ""} aria-label="${m + 1}/${d}${day[d] ? " " + esc(money(day[d])) : ""}">${d}</button>`;
    }
    // 點某天的明細緊接在日曆下面，手機上不用往下找
    return `<div class="hd-cal" role="group">${cells}</div><div class="hd-daylist" aria-live="polite"></div>`;
  }

  function wireCalendar(el, cur, y, m, dim, today, o){
    const box = el.querySelector(".hd-daylist");
    el.querySelectorAll(".hd-cal-d:not([disabled])").forEach(b => b.addEventListener("click", () => {
      const was = b.classList.contains("is-picked");
      el.querySelectorAll(".hd-cal-d.is-picked").forEach(x => x.classList.remove("is-picked"));
      if(!box) return;
      if(was){ box.innerHTML = ""; return; }
      b.classList.add("is-picked");
      const d = Number(b.dataset.day), cat = el.dataset.cat || "";
      const list = cur.filter(e => Number(String(e.expense_date).slice(8, 10)) === d && (!cat || catOf(e).key === cat));
      box.innerHTML = `<p class="hd-daylist-head">${m + 1}/${d}</p>` + (list.length ? list.map(e => `<a class="hd-dayrow" href="currency.html?c=${encodeURIComponent(e.currency || "TWD")}&openExpense=${encodeURIComponent(e.id)}">
        <i class="hd-dot" style="background:${catOf(e).color}"></i><span>${esc(String(e.description || "").split("\n")[0])}</span><b>${esc(money(e.amount, e.currency))}</b></a>`).join("") : `<p class="hd-hint">${esc(T("dash.dayEmpty"))}</p>`);
      // 明細超出畫面底部時捲到剛好看得到
      const r = box.getBoundingClientRect(), nav = document.querySelector(".sb-bottom-nav");
      const bottom = window.innerHeight - (nav ? nav.getBoundingClientRect().height : 0) - 12;
      if(r.bottom > bottom) window.scrollBy({ top: Math.min(r.bottom - bottom, r.top - 80), behavior: reduced() ? "auto" : "smooth" });
    }));
  }

  // 錢花去哪：每類一條長條（這個月），細黑線是上個月同一天為止花的，一眼看出比上月多還少
  function catHtml(cur, lastS, v, isCur){
    const sum = {}, prev = {}, info = {};
    cur.forEach(e => { const c = catOf(e); sum[c.key] = (sum[c.key] || 0) + v(e); info[c.key] = c; });
    lastS.forEach(e => { const c = catOf(e); prev[c.key] = (prev[c.key] || 0) + v(e); if(!info[c.key]) info[c.key] = c; });
    let keys = Object.keys(sum).sort((a, b) => sum[b] - sum[a]);
    const total = keys.reduce((s, k) => s + sum[k], 0) || 1;
    if(keys.length > 5){
      const rest = keys.slice(4);
      sum.__other = rest.reduce((s, k) => s + sum[k], 0);
      prev.__other = Object.keys(prev).filter(k => !keys.slice(0, 4).includes(k)).reduce((s, k) => s + prev[k], 0);
      info.__other = { key: "__other", name: T("dash.other"), color: "#B4B2A9" };
      keys = keys.slice(0, 4).concat("__other");
    }
    const max = Math.max(...keys.map(k => Math.max(sum[k], prev[k] || 0)), 1);
    const hasPrev = keys.some(k => prev[k] > 0);
    const rows = keys.map((k, i) => {
      const p = prev[k] || 0, d = p > 0 ? Math.round((sum[k] - p) / p * 100) : null;
      const aria = info[k].name + " " + money(sum[k]) + (d != null ? "，" + T("dash.vsLast", { p: (d > 0 ? "+" : "") + d + "%" }) : "");
      const inner = `<span class="hd-cat-name"><i style="background:${info[k].color}"></i>${esc(info[k].name)}</span>
        <span class="hd-cat-track" aria-hidden="true"><i class="hd-cat-bar" style="--w:${(sum[k] / max * 100).toFixed(1)}%;background:${info[k].color};--d:${i * 70}ms"></i>${p > 0 ? `<b class="hd-cat-prev" style="left:${(p / max * 100).toFixed(1)}%"></b>` : ""}</span>
        <span class="hd-cat-v"><b>${esc(money(sum[k]))}</b><span>${Math.round(sum[k] / total * 100)}%</span></span>`;
      return k === "__other" ? `<div class="hd-cat is-static" aria-label="${esc(aria)}">${inner}</div>`
        : `<button type="button" class="hd-cat" data-cat="${esc(k)}" aria-pressed="false" aria-label="${esc(aria)}">${inner}</button>`;
    }).join("");
    return `<div class="hd-sub-head">${esc(T("dash.where"))}</div>${hasPrev ? `<p class="hd-hint hd-hint-l">${esc(T(isCur === false ? "dash.catHintPast" : "dash.catHint"))}</p>` : ""}<div class="hd-cats">${rows}</div>`;
  }

  // 點類別：日曆只顯示那一類，再點一次取消
  function wireCats(el, cur, y, m, dim, today, o){
    const pick = k => {
      const now = el.dataset.cat === k ? "" : k;
      el.dataset.cat = now;
      el.querySelectorAll(".hd-cat").forEach(x => x.classList.toggle("is-dim", !!now && x.dataset.cat !== now));
      el.querySelectorAll(".hd-cat[data-cat]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.cat === now)));
      const col = el.querySelector(".hd-cal-col");
      if(col){ col.innerHTML = calendarHtml(cur, y, m, dim, today, now || null, Number(el.dataset.mark)); wireCalendar(el, cur, y, m, dim, today, o); }
    };
    el.querySelectorAll(".hd-cat[data-cat]").forEach(b => b.addEventListener("click", () => pick(b.dataset.cat)));
  }

  // 進場動畫：卡片捲進畫面才播一次
  function play(el){
    if(reduced()){ el.classList.add("hd-in"); return; }
    if(!("IntersectionObserver" in window)){ el.classList.add("hd-in"); return; }
    el.classList.remove("hd-in");
    const io = new IntersectionObserver(es => es.forEach(x => { if(x.isIntersecting){ requestAnimationFrame(() => el.classList.add("hd-in")); countUp(el); io.disconnect(); } }), { threshold: 0.2 });
    io.observe(el);
  }
  function countUp(el){
    el.querySelectorAll("[data-count]").forEach(b => {
      const to = Number(b.dataset.count) || 0, text = b.textContent, t0 = performance.now();
      const sym = text.replace(/[\d,.\s]+$/, "");
      const step = now => { const k = Math.min(1, (now - t0) / 700), e = 1 - Math.pow(1 - k, 3); b.textContent = sym + Math.round(to * e).toLocaleString(); if(k < 1) requestAnimationFrame(step); else b.textContent = text; };
      requestAnimationFrame(step);
    });
  }

  window.sbHomeDash = {
    render(o){
      const s = document.getElementById("hdStatus"), mo = document.getElementById("hdMonth");
      try { if(s) statusCard(s, o); } catch(e){ console.error("home dash status", e); }
      try { if(mo) monthCard(mo, o, 0); } catch(e){ console.error("home dash month", e); }
    }
  };
})();
