// ============================================================
// 首頁花費圖卡（home-dash.js）
//   這個月：類別長條（對照上月同期）+ 每個月花費 + 收起來的日曆熱圖和本月累積
//   （「帳務狀態」在 v1061 拿掉：誰欠多少看 summary.js 的全組每個人的淨額）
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

  // ---------------- 這個月 ----------------
  // off：往回幾個月（0＝這個月）。點「每個月花費」的某個月，整張卡換成那個月
  function monthCard(el, o, off, early){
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

    let html = (early ? `<p class="hd-new-month">${esc(T("dash.newMonth"))}</p>` : "") + `<div class="hd-month-head">
      <div class="hd-stat"><span class="hd-stat-lb">${esc(T("dash.groupSpend"))}</span><b class="hd-stat-v" data-count="${Math.round(total)}">${esc(money(total))}</b>
        <span class="hd-stat-sub">${esc(T("dash.bills", { n: cur.length }))}${pctTxt}</span></div>
      <div class="hd-stat"><span class="hd-stat-lb">${esc(T("dash.myShare"))}</span><b class="hd-stat-v" data-count="${Math.round(myShare)}">${esc(money(myShare))}</b>
        <span class="hd-stat-sub">${myPaid - myShare > 1 ? esc(T("dash.myFront", { amt: money(myPaid - myShare) })) : "&nbsp;"}</span></div></div>`;

    if(cur.length >= 3) html += catHtml(cur, last.filter(e => dayOf(e) <= today), v, isCur) + `<div class="hd-daylist hd-catlist" aria-live="polite"></div>`;
    html += trendHtml(all, o.myId, now.getFullYear(), now.getMonth(), off);

    if(cur.length < 3){
      if(!cur.length){
        html += `<p class="hd-few">${esc(T(isCur ? "dash.noBillsYet" : "dash.noBillsPast"))}</p>`;
        el.innerHTML = html; wireTrend(el, o); play(el); return;
      }
      html += `<p class="hd-few">${esc(T(isCur ? "dash.fewBills" : "dash.fewBillsPast", { n: cur.length }))}</p>` + calendarHtml(cur, y, m, dim, today, null, Number(el.dataset.mark));
      el.innerHTML = html; wireCalendar(el, cur, y, m, dim, today, o); wireTrend(el, o); play(el); return;
    }

    // 累積線：本月和上月各一條（過去的月份畫整個月）。不預估月底：一筆大的就會差一倍（v1061 拿掉）
    const cum = [], pcum = [];
    for(let d = 1, s = 0; d <= dim; d++){ s += cur.filter(e => dayOf(e) === d).reduce((a, e) => a + v(e), 0); cum.push(s); }
    for(let d = 1, s = 0; d <= pdim; d++){ s += last.filter(e => dayOf(e) === d).reduce((a, e) => a + v(e), 0); pcum.push(s); }
    const top = Math.max(lastTotal, total, 1) * 1.08;
    const PW = 320, PH = 118, L = 8, Rr = 8, TT = 14, B = 22;
    const X = d => L + (d - 1) / (dim - 1) * (PW - L - Rr), Xp = d => L + (d - 1) / (pdim - 1) * (PW - L - Rr), Y = val => PH - B - val / top * (PH - B - TT);
    const pts = (arr, upto, fx) => arr.slice(0, upto).map((val, i) => fx(i + 1).toFixed(1) + "," + Y(val).toFixed(1)).join(" ");
    let pace = `<svg class="hd-pace" viewBox="0 0 ${PW} ${PH}" role="img" aria-label="${esc(T("dash.groupSpend") + " " + money(total))}">
      <line class="hd-pace-base" x1="${L}" y1="${PH - B}" x2="${PW - Rr}" y2="${PH - B}"/>
      ${lastTotal ? `<polyline class="hd-pace-last" points="${pts(pcum, pdim, Xp)}"/>` : ""}
      <polygon class="hd-pace-area" points="${X(1).toFixed(1)},${PH - B} ${pts(cum, today, X)} ${X(today).toFixed(1)},${PH - B}"/>
      <polyline class="hd-pace-now" points="${pts(cum, today, X)}" style="--len:600"/>
      <circle class="hd-pace-dot" cx="${X(today).toFixed(1)}" cy="${Y(total).toFixed(1)}" r="5"/>
      ${!isCur || today > 3 ? `<text class="hd-pace-tx" x="${L}" y="${PH - 5}">1</text>` : ""}${isCur ? `<text class="hd-pace-tx" x="${X(today).toFixed(1)}" y="${PH - 5}" text-anchor="${today < 3 ? "start" : today > dim - 2 ? "end" : "middle"}">${esc(T("dash.today"))}</text>` : ""}${!isCur || today < dim - 3 ? `<text class="hd-pace-tx" x="${PW - Rr}" y="${PH - 5}" text-anchor="end">${dim}</text>` : ""}
    </svg>
    <div class="hd-pace-legend"><span class="now">${esc(isCur ? T("dash.thisMonth") : T("dash.monthTitle", { m: m + 1, name: base.toLocaleDateString("en-US", { month: "long" }) }))}</span>${lastTotal ? `<span class="last">${esc(T(isCur ? "dash.lastMonth" : "dash.prevMonth"))}</span>` : ""}</div>
`;
    // 日曆、累積線：手機上預設收起來（這張卡原本有好幾個螢幕高），電腦版預設展開；記住使用者的選擇
    let foldOpen = null;
    try{ foldOpen = localStorage.getItem("sb_fold_month"); }catch(err){}
    const isOpen = foldOpen === null ? window.matchMedia("(min-width: 1100px)").matches : foldOpen === "1";
    html += `<details class="hd-fold"${isOpen ? " open" : ""}><summary class="hd-fold-sum">${esc(T("dash.foldMore"))}</summary>`;
    html += `<div class="hd-sub-head">${esc(T("dash.dailyHead"))}</div><div class="hd-cal-col">${calendarHtml(cur, y, m, dim, today, null, Number(el.dataset.mark))}</div>`;
    html += `<div class="hd-sub-head">${esc(T(isCur ? "dash.paceHead" : "dash.paceHeadPast"))}</div>` + pace;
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

  // 每個月花費（最多半年）：每月一組長條，淺色＝群組花費、深色＝你的分攤；這個月只算到今天（斜紋）。
  // 有幾個月就分幾欄，排滿整個寬度；選到的那個月標出群組花費。點一個月，整張卡換成那個月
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
      const amt = typeof formatAmt === "function" ? formatAmt(Math.round(x.g)) : Math.round(x.g).toLocaleString();
      return `<button type="button" title="${esc(tip)}" class="hd-tr-col${x.off === 0 ? " is-cur" : ""}${x.off === off ? " is-picked" : ""}" data-off="${x.off}" aria-label="${esc(tip)}" aria-pressed="${x.off === off}">
        <span class="hd-tr-bars" style="--h:${(x.g / max * 100).toFixed(1)}%"><b class="hd-tr-v">${esc(amt)}</b><i class="g" style="--h:${(x.g / max * 100).toFixed(1)}%;--d:${i * 60}ms"></i><i class="me" style="--h:${(x.me / max * 100).toFixed(1)}%;--d:${i * 60 + 30}ms"></i></span>
        <span class="hd-tr-lb">${esc(x.label)}</span></button>`;
    }).join("");
    return `<div class="hd-sub-head">${esc(T("dash.trend"))}</div>
      <div class="hd-tr" style="--n:${months.length}">${cols}</div>
      <div class="hd-tr-foot">${off ? `<button type="button" class="hd-tr-back" data-off="0">${esc(T("dash.backToNow"))}</button>` : `<span class="hd-hint hd-hint-l">${esc(T("dash.trendHint"))}</span>`}<span class="hd-tr-leg"><span class="g">${esc(T("dash.groupSpend"))}</span><span class="me">${esc(T("dash.myShare"))}</span></span></div>`;
  }

  function wireTrend(el, o){
    el.querySelectorAll(".hd-tr-col, .hd-tr-back").forEach(b => b.addEventListener("click", () => {
      const k = Number(b.dataset.off) || 0;
      if(b.classList.contains("is-picked")) return;
      const top = () => el.querySelector(".hd-tr").getBoundingClientRect().top, at = top();
      monthCard(el, o, k);
      const t = el.querySelector(".hd-tr-col.is-picked"); if(!t) return;
      t.focus({ preventScroll: true });
      // 上面的類別長條每個月數量不同：畫面跟著移，手指下的長條留在原位
      const d = top() - at;
      if(Math.abs(d) > 1) window.scrollBy({ top: d, behavior: "instant" });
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

  function billRow(e, tag){
    return `<a class="hd-dayrow" href="currency.html?c=${encodeURIComponent(e.currency || "TWD")}&openExpense=${encodeURIComponent(e.id)}">
        ${tag}<span>${esc(String(e.description || "").split("\n")[0])}</span><b>${esc(money(e.amount, e.currency))}</b></a>`;
  }

  function wireCalendar(el, cur, y, m, dim, today, o){
    const box = el.querySelector(".hd-cal + .hd-daylist");
    el.querySelectorAll(".hd-cal-d:not([disabled])").forEach(b => b.addEventListener("click", () => {
      const was = b.classList.contains("is-picked");
      el.querySelectorAll(".hd-cal-d.is-picked").forEach(x => x.classList.remove("is-picked"));
      if(!box) return;
      if(was){ box.innerHTML = ""; return; }
      b.classList.add("is-picked");
      const d = Number(b.dataset.day), cat = el.dataset.cat || "";
      const list = cur.filter(e => Number(String(e.expense_date).slice(8, 10)) === d && (!cat || catOf(e).key === cat));
      box.innerHTML = `<p class="hd-daylist-head">${m + 1}/${d}</p>` + (list.length ? list.map(e => billRow(e, `<i class="hd-dot" style="background:${catOf(e).color}"></i>`)).join("") : `<p class="hd-hint">${esc(T("dash.dayEmpty"))}</p>`);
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

  // 點類別：下面列出那一類的帳（金額大的在前），日曆也只顯示那一類；再點一次取消
  function wireCats(el, cur, y, m, dim, today, o){
    const pick = k => {
      const now = el.dataset.cat === k ? "" : k;
      el.dataset.cat = now;
      el.querySelectorAll(".hd-cat").forEach(x => x.classList.toggle("is-dim", !!now && x.dataset.cat !== now));
      el.querySelectorAll(".hd-cat[data-cat]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.cat === now)));
      const box = el.querySelector(".hd-catlist");
      if(box){
        const list = cur.filter(e => now && catOf(e).key === now).sort((a, b) => twd(b.amount, b.currency) - twd(a.amount, a.currency));
        box.innerHTML = list.length ? `<p class="hd-daylist-head">${esc(catOf(list[0]).name)}・${esc(T("dash.bills", { n: list.length }))}</p>` + list.slice(0, 6).map(e => billRow(e, `<em>${m + 1}/${Number(String(e.expense_date).slice(8, 10))}</em>`)).join("") + (list.length > 6 ? `<p class="hd-more">${esc(T("dash.moreBills", { n: list.length - 6 }))}</p>` : "") : "";
      }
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

  // 月初還沒有人記帳：先看上個月，不要整張卡都是 0；記了第一筆就換回這個月
  function newMonth(o){
    const now = new Date(), ym = isoDay(now).slice(0, 7), pym = isoDay(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7);
    const has = m => (o.expenses || []).some(e => realExp(e) && String(e.expense_date || "").startsWith(m));
    return !has(ym) && has(pym);
  }
  window.sbHomeDash = {
    render(o){
      const mo = document.getElementById("hdMonth");
      try { if(mo){ const early = newMonth(o); monthCard(mo, o, early ? 1 : 0, early); } } catch(e){ console.error("home dash month", e); }
    }
  };
})();
