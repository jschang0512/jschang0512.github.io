// ============================================================
// 派派常駐（2026-11）：標題旁永遠有派派，沒事時打瞌睡、眨眼；
// 有話要說時從她旁邊冒出一個小泡泡（幾秒後自己收起來）。
//
// · sbPai.say(text, opts)     冒泡泡。opts：{ mood, level, action:{label, fn}, auto }
//                             auto＝不是使用者自己點的，這種一天最多 3 次，打字中、有提示訊息時不冒
// · sbPai.moments(ctx)        首頁載入完呼叫：挑今天最值得講的一件事（有人還你錢、活動、固定支出、
//                             月初、節日、很久沒記帳、打招呼），一次開頁最多講一件
// · sbPai.recordLine(info)    記帳成功畫面的那一句（大筆支出嚇一跳、這個月第幾筆）
// · sbPai.tap(btn, onClick)   標題旁的派派被點：第 1 下照原本的事做，連點會不耐煩，點 7 下會裂開
// · 往下拖派派會彈回去；網路斷了會哭、回來會開心；首頁載入超過 2 秒會出來轉圈
//
// 派派提醒設成「關閉」時這裡全部不做；「溫和」時不會不耐煩、不會裂開。
// 用到的東西都在 shared-ui.js（sbNagMode、sbNagSetLogo、sbPieMascotSVG、sbNagMoney…），要在它後面載入。
// ============================================================
(function(){
  const store = {
    get(k, d){ try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch(e){ return d; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
  };
  const today = () => sbIsoDay(new Date());
  const dayNum = iso => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);
  const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return sbIsoDay(d); };
  const mode = () => (typeof sbNagMode === "function" ? sbNagMode() : "normal");
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const has = k => t(k) !== k;
  // 同一組台詞（key1、key2…）每天換一句
  function pick(prefix, vars){
    const keys = [];
    for(let i = 1; i <= 9; i++) if(has(prefix + i)) keys.push(prefix + i);
    if(!keys.length) return has(prefix) ? t(prefix, vars) : "";
    return t(keys[(Math.round(Date.now() / 86400000) + prefix.length) % keys.length], vars);
  }

  // ---------- 沒事時的派派：半夜睡覺，其他時間微笑（CSS 讓她偶爾眨眼） ----------
  function idleMood(){
    const h = new Date().getHours();
    if(!navigator.onLine) return "cry";
    return h >= 1 && h < 6 ? "sleep" : "smile";
  }
  function idleLogo(){
    if(mode() === "off" || typeof sbNagSetLogo !== "function") return;
    sbNagSetLogo(0, idleMood(), () => poke(), true);
  }

  // ---------- 泡泡 ----------
  let bubbleEl = null, bubbleTimer = null;
  function headerPie(){ const row = typeof sbMainTitleRow === "function" ? sbMainTitleRow() : null; return row ? row.querySelector(".sb-title-pie") : document.querySelector(".app-header .title-row .sb-title-pie"); }
  function blocked(){
    const a = document.activeElement;
    if(a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)) return true;
    const toasts = document.getElementById("sbToastContainer");
    if(toasts && toasts.children.length) return true;
    if(document.querySelector(".sb-record-overlay, .modal-overlay:not(.hidden), .calc-modal.show, dialog[open]")) return true;
    return false;
  }
  function autoLeft(){
    const c = store.get("sb-pai-auto", null);
    return !c || c.day !== today() ? 3 : 3 - c.n;
  }
  function countAuto(){
    const c = store.get("sb-pai-auto", null);
    store.set("sb-pai-auto", { day: today(), n: (c && c.day === today() ? c.n : 0) + 1 });
  }
  // 更新公告這類自己跳出來的對話框：派派正在講的話先收起來，對話框關掉後再講一次
  let lastSaid = null;
  document.addEventListener("sb-modal-open", () => {
    if(!bubbleEl || !lastSaid) return;
    const again = lastSaid;
    hide();
    let tries = 0;
    (function wait(){
      if(blocked()){ if(++tries < 40) setTimeout(wait, 1500); return; }
      say(again.text, Object.assign({}, again.opts, { auto: false, _cb: null, onShown: null }));
    })();
  });
  function hide(){
    clearTimeout(bubbleTimer);
    if(!bubbleEl) return;
    const el = bubbleEl; bubbleEl = null;
    el.classList.add("is-out");
    setTimeout(() => el.remove(), 200);
  }
  // 自動冒的泡泡：被擋住（打字中、有提示）就等一下再試，最多試 3 次
  function say(text, opts = {}, tries = 0){
    if(opts.auto && opts.onShown && tries === 0){ const cb = opts.onShown; opts = Object.assign({}, opts, { onShown: null, _cb: cb }); }
    if(!text || mode() === "off") return false;
    const btn = headerPie();
    if(!btn){ idleLogo(); if(!headerPie()) return false; return say(text, opts, tries); }
    if(opts.auto){
      if(autoLeft() <= 0) return false;
      const r = btn.getBoundingClientRect();
      if(blocked() || document.hidden || r.bottom < 0 || r.top > innerHeight){
        // 被擋住就每 3 秒再試，最多等 30 秒（例如更新公告還開著）
        if(tries < 10) setTimeout(() => say(text, opts, tries + 1), 3000);
        return false;
      }
      countAuto();
      if(opts._cb) opts._cb();
    }
    hide();
    if(opts.mood) setMood(opts.mood, opts.level, opts.hold);
    const el = document.createElement("div");
    el.className = "sb-pai-bubble";
    el.setAttribute("role", "status");
    const p = document.createElement("p");
    p.textContent = text;
    el.appendChild(p);
    if(opts.action){
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sb-pai-bubble-act";
      b.textContent = opts.action.label;
      b.addEventListener("click", ev => { ev.stopPropagation(); hide(); opts.action.fn(); });
      el.appendChild(b);
    }
    el.addEventListener("click", hide);
    document.body.appendChild(el);
    place(el, btn);
    bubbleEl = el;
    lastSaid = { text, opts };
    bubbleTimer = setTimeout(hide, opts.action ? 8000 : Math.min(7000, 3200 + text.length * 70));
    return true;
  }
  // 畫面上看得到的金額，還有它在哪張卡片上
  function moneyOnScreen(not){
    const out = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
    for(let n; (n = walk.nextNode());){
      const p = n.parentElement;
      if(!/\d/.test(n.data) || !p || not.contains(p) || !(/[$¥€£₩฿₫]\s?\d/.test(n.data) || p.closest(".my-balance-amt"))) continue;
      if(p.checkVisibility && !p.checkVisibility()) continue;
      range.selectNodeContents(n);
      const at = range.getBoundingClientRect();
      if(!at.width || at.bottom < 0 || at.top > innerHeight) continue;
      out.push({ at, card: (p.closest(".my-balance, .card, .sbs-list, li") || p).getBoundingClientRect() });
    }
    // 「連不上」那一行也不要蓋住
    const bar = document.querySelector(".sb-netbar");
    if(bar){ const at = bar.getBoundingClientRect(); out.push({ at, card: at }); }
    return out;
  }
  // 泡泡放在派派旁邊，箭頭對著她。v1051：先試正下方、左邊、右邊，
  // 挑一個蓋到最少按鈕的位置（以前在群組首頁會蓋住成員頭像那一排，點下去只是關泡泡）
  function place(el, btn){
    const r = btn.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight, gutter = 12;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const belowLeft = Math.max(gutter, Math.min(innerWidth - w - gutter, cx - w / 2));
    const spots = [
      { cls: "", left: belowLeft, top: r.bottom + 8 },
      { cls: "is-side", left: r.left - w - 12, top: cy - h / 2 },
      { cls: "is-side-r", left: r.right + 12, top: cy - h / 2 }
    ];
    // v1060：標題右邊空著的話也可以（電腦版）；正下方有金額的話，移到那張卡的下面
    const title = btn.parentElement && btn.parentElement.querySelector("h1");
    if(title) spots.push({ cls: "is-side-r", left: title.getBoundingClientRect().right + 12, top: cy - h / 2 });
    const sums = moneyOnScreen(el);
    sums.forEach(m => { if(m.card.bottom > r.bottom && m.card.top < r.bottom + 160 && m.card.bottom + 8 + h < innerHeight - 80) spots.push({ cls: "", left: belowLeft, top: m.card.bottom + 8 }); });
    const fits = spots.filter(s => s.left >= gutter && s.left + w <= innerWidth - gutter && s.top >= 4);
    const taps = Array.from(document.querySelectorAll("a[href], button, input, select, textarea, [role='button'], label"))
      .filter(n => n !== btn && !btn.contains(n) && !el.contains(n) && n.checkVisibility && n.checkVisibility())
      .map(n => n.getBoundingClientRect()).filter(b => b.width > 0 && b.height > 0);
    const hits = (s, b) => b.left < s.left + w && b.right > s.left && b.top < s.top + h && b.bottom > s.top;
    const covered = s => taps.filter(b => hits(s, b)).length + sums.filter(m => hits(s, m.at)).length * 100 + Math.max(0, s.top - r.bottom) / 1000;   // 一樣好就選離她近的
    let best = fits[0] || { cls: "", left: belowLeft, top: r.bottom + 8 }, bestN = Infinity;
    fits.forEach(s => { const n = covered(s); if(n < bestN){ best = s; bestN = n; } });
    if(best.cls) el.classList.add(best.cls);
    el.style.left = (best.left + scrollX) + "px";
    el.style.top = (best.top + scrollY) + "px";
    if(!best.cls) el.style.setProperty("--arrow", Math.round(cx - best.left) + "px");
  }
  addEventListener("resize", hide);
  // 點到別的地方（例如打開通知、選單）就把泡泡收起來，不要蓋在彈窗上面
  document.addEventListener("pointerdown", e => { if(bubbleEl && !bubbleEl.contains(e.target) && !e.target.closest(".sb-title-pie")) hide(); }, true);

  // 暫時換表情（泡泡收起來後換回原本的）
  let moodTimer = null;
  function setMood(mood, level, hold){
    const btn = headerPie();
    if(!btn) return;
    if(btn.dataset.baseMood == null){
      btn.dataset.baseMood = btn.dataset.mood || "smile";
      btn.dataset.baseLevel = btn.dataset.level || "0";
    }
    btn.innerHTML = sbPieMascotSVG(level || 0, mood, false, { weather: true });
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => restoreMood(btn), hold || 4500);
  }
  function restoreMood(btn){
    if(!btn || btn.dataset.baseMood == null) return;
    btn.innerHTML = sbPieMascotSVG(Number(btn.dataset.baseLevel) || 0, btn.dataset.baseMood, true, { weather: true });
    delete btn.dataset.baseMood; delete btn.dataset.baseLevel;
  }

  // ---------- 點她 ----------
  function hourKey(){
    const h = new Date().getHours();
    return h >= 5 && h < 11 ? "morning" : h >= 11 && h < 14 ? "noon" : h >= 14 && h < 18 ? "afternoon" : h >= 18 && h < 23 ? "evening" : "late";
  }
  // 沒事時點她：講一句跟現在有關的話（不算在一天 3 次裡）
  function poke(){
    const s = window.__sbPaiStats || {};
    const pool = [pick("pai.hi." + hourKey())];
    if(s.monthCount) pool.push(t("pai.poke.month", { n: s.monthCount }));
    if(s.streak >= 3) pool.push(t("nag.streakTitle", { n: s.streak }));
    if(!navigator.onLine) pool.push(t("pai.offline"));
    for(let i = 1; i <= 6; i++) if(has("pai.poke" + i)) pool.push(t("pai.poke" + i));
    const n = store.get("sb-pai-poke", 0);
    store.set("sb-pai-poke", n + 1);
    say(pool[n % pool.length], { mood: n % 3 === 2 ? "sweet" : undefined });
  }
  let taps = 0, tapTimer = null, cracked = false;
  function tap(btn, onClick){
    if(btn.dataset.dragged){ delete btn.dataset.dragged; return; }
    if(cracked) return;
    taps++;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { taps = 0; }, 900);
    if(taps === 1){ if(onClick) onClick(); return; }
    const gentle = mode() === "gentle";
    if(taps === 3) say(pick(gentle ? "pai.tapSoft" : "pai.tap"), { mood: gentle ? "sweet" : "sideeye" });
    else if(taps === 5 && !gentle) say(pick("pai.tapMore"), { mood: "angry", level: 2 });
    else if(taps === 7 && !gentle){
      cracked = true;
      buzz([30, 50, 30]);
      hide();
      btn.classList.add("is-cracked");
      say(pick("pai.cracked"), { mood: "dead", level: 4, hold: 2600 });
      setTimeout(() => {
        btn.classList.remove("is-cracked");
        restoreMood(btn);
        cracked = false; taps = 0;
        say(pick("pai.fixed"), { mood: "smirk" });
      }, 2600);
    }
  }

  // ---------- 往下拖：拉到一個程度放手會彈回去 ----------
  function enableDrag(btn){
    if(btn.dataset.drag) return;
    btn.dataset.drag = "1";
    let y0 = null, id = null, dy = 0;
    btn.addEventListener("pointerdown", e => { if(e.button) return; y0 = e.clientY; id = e.pointerId; dy = 0; btn.classList.remove("is-spring"); });
    btn.addEventListener("pointermove", e => {
      if(e.pointerId !== id || y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      if(dy > 6){
        btn.setPointerCapture(id);
        btn.style.transform = "translateY(" + Math.round(Math.min(56, dy * .55)) + "px) rotate(" + Math.round(Math.min(12, dy * .15)) + "deg)";
      }
    });
    const end = e => {
      if(e.pointerId !== id) return;
      id = null; y0 = null;
      if(dy > 6){
        btn.dataset.dragged = "1";
        setTimeout(() => delete btn.dataset.dragged, 400);
        btn.classList.add("is-spring");
        btn.style.transform = "";
        buzz(12);
        if(dy > 40 && mode() !== "off") say(pick("pai.drag"), { mood: "shock" });
      }
      dy = 0;
    };
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
  }

  // ---------- 首頁的大小事：一次開頁只講一件 ----------
  // ctx：{ myId, expenses, repayments, events, recurring, notifications, memberName(id) }
  function moments(ctx){
    if(mode() === "off" || !ctx) return;
    const T = today(), tomorrow = addDays(1);
    const once = (key, every) => { const d = store.get("sb-pai-m-" + key, null); return !d || (every ? dayNum(T) - dayNum(d) >= every : false); };
    const mark = key => store.set("sb-pai-m-" + key, T);
    const nagShown = () => { const c = document.getElementById("nagCard"); return c && !c.hidden && c.querySelector(".sb-nag"); };
    const list = [];

    // 1. 有人還你錢（通知裡還沒看過的那幾筆）
    (ctx.notifications || []).forEach(n => {
      const p = n.params || {};
      if(n.type === "repayments_insert" && p.role === "to" && once("repaid-" + n.id))
        list.push({ key: "repaid-" + n.id, mood: "joy", text: t("pai.repaid", { name: p.from || p.actor || "?", amount: sbNagMoney(p.amount, p.currency) }), strong: true, buzz: true });
    });
    // 活動的提醒（活動結束去結算、明天有活動）在 v1022 跟著活動搬到群組首頁，派派不再講
    // 4. 明天要繳的固定支出
    (ctx.recurring || []).forEach(r => {
      if(r.active !== false && r.next_due_date === tomorrow && once("rec-" + r.id + "-" + r.next_due_date))
        list.push({ key: "rec-" + r.id + "-" + r.next_due_date, mood: "stare", text: t("pai.recurringTomorrow", { title: r.description, amount: sbNagMoney(r.amount, r.currency) }) });
    });
    // 5. 月初（1～3 號）：上個月我分到多少
    const now = new Date();
    if(now.getDate() <= 3){
      const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const ym = lm.getFullYear() + "-" + String(lm.getMonth() + 1).padStart(2, "0");
      let total = 0, n = 0;
      (ctx.expenses || []).forEach(e => {
        if(!String(e.expense_date || "").startsWith(ym)) return;
        const s = (e.shares || []).find(x => x.member_id === ctx.myId);
        if(!s) return;
        n++;
        total += typeof convertToTWD === "function" ? Number(convertToTWD(s.amount, e.currency || "TWD")) || 0 : Number(s.amount) || 0;
      });
      if(n && once("month-" + ym)) list.push({ key: "month-" + ym, mood: "smile", text: t("pai.lastMonth", { month: lm.getMonth() + 1, amount: sbNagMoney(Math.round(total), "TWD"), n }) });
    }
    // 6. 節日當天
    const hol = window.splitbillHolidayToday ? window.splitbillHolidayToday() : null;
    if(hol && has("pai.holiday." + hol) && once("hol-" + hol + "-" + T)) list.push({ key: "hol-" + hol + "-" + T, mood: "sweet", text: t("pai.holiday." + hol) });
    // 6.5 天氣：下雨、很熱、很冷，一天講一次
    const wx = typeof sbPaiWeatherKind === "function" ? sbPaiWeatherKind() : "";
    if(wx && has("pai.weather." + wx) && once("wx-" + T)) list.push({ key: "wx-" + T, mood: wx === "hot" ? "shock" : wx === "cold" ? "cry" : "stare", text: t("pai.weather." + wx) });
    // 7. 群組 7 天以上沒有新帳（三天問一次）
    const last = (ctx.expenses || []).reduce((m, e) => (e.expense_date || "") > m ? e.expense_date : m, "");
    if(last && dayNum(T) - dayNum(last) >= 7 && once("idle", 3)) list.push({ key: "idle", mood: "stare", text: t("pai.noRecord", { days: dayNum(T) - dayNum(last) }) });
    // 8. 每天第一次打開：依時段打招呼
    if(once("hi-" + T)) list.push({ key: "hi-" + T, mood: hourKey() === "late" ? "sleep" : "sweet", text: pick("pai.hi." + hourKey()) });

    // 派派的欠款卡片這次正完整出現的話，只講真正要緊的（有人還錢、活動結算）
    const item = list.find(x => !nagShown() || x.strong);
    if(!item) return;
    setTimeout(() => say(item.text, { mood: item.mood, action: item.action, auto: true, onShown: () => { mark(item.key); if(item.buzz) buzz([20, 60, 20]); } }), 900);
  }

  // ---------- 記帳成功畫面的那一句 ----------
  // info：{ id, amount, currency, myId, expenses }（expenses 是這個幣別或全部的支出，可能還沒有剛記的這筆）
  function recordLine(info){
    if(mode() === "off" || !info) return null;
    const toTWD = (a, c) => typeof convertToTWD === "function" ? Number(convertToTWD(a, c || "TWD")) || Number(a) || 0 : Number(a) || 0;
    const mine = (info.expenses || []).filter(e => e.id !== info.id && ((e.shares || []).some(s => s.member_id === info.myId) || (e.payers || []).some(p => p.member_id === info.myId)));
    // 大筆：換成台幣 3,000 以上，而且是最近 30 筆中位數的 3 倍以上
    const amt = toTWD(info.amount, info.currency);
    const recent = mine.slice().sort((a, b) => String(b.expense_date).localeCompare(String(a.expense_date))).slice(0, 30).map(e => toTWD(e.amount, e.currency)).sort((a, b) => a - b);
    const median = recent.length >= 5 ? recent[Math.floor(recent.length / 2)] : 0;
    if(amt >= 3000 && median && amt >= median * 3) return { mood: "shock", level: 0, line: t("pai.bigSpend", { amount: sbNagMoney(info.amount, info.currency), x: Math.round(amt / median) }) };
    // 這個月第幾筆：一天最多誇兩次
    const c = store.get("sb-pai-praise", null);
    if(c && c.day === today() && c.n >= 2) return null;
    const ym = today().slice(0, 7);
    const d = new Date(); const lmDate = new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), 28));
    const lmYm = sbIsoDay(lmDate).slice(0, 7), lmCut = sbIsoDay(lmDate);
    const n = mine.filter(e => String(e.expense_date || "").startsWith(ym)).length + 1;
    const lastN = mine.filter(e => String(e.expense_date || "").startsWith(lmYm) && e.expense_date <= lmCut).length;
    store.set("sb-pai-praise", { day: today(), n: (c && c.day === today() ? c.n : 0) + 1 });
    window.__sbPaiStats = Object.assign(window.__sbPaiStats || {}, { monthCount: n });
    return { mood: "sweet", level: 0, line: n > lastN && lastN > 0 ? t("pai.recordMore", { n, last: lastN }) : n === 1 ? t("pai.recordFirst") : t("pai.recordN", { n }) };
  }

  // ---------- 載入超過 2 秒：派派在骨架上轉圈 ----------
  function watchLoading(){
    setTimeout(() => {
      if(mode() === "off") return;
      const box = document.getElementById("balanceChartWrap");
      if(!box || !box.querySelector(".sb-skel-bars") || box.querySelector(".sb-pai-loading")) return;
      box.insertAdjacentHTML("afterbegin", '<div class="sb-pai-loading" role="status">' + sbPieMascotSVG(0, "smile", true) + '<span>' + escapeHtml(t("pai.loading")) + '</span></div>');
    }, 2000);
  }

  // ---------- 網路斷了／回來了 ----------
  addEventListener("offline", () => { if(mode() === "off") return; idleLogo(); say(t("pai.offline"), { mood: "cry" }); });
  addEventListener("online", () => { if(mode() === "off") return; say(t("pai.online"), { mood: "joy" }); setTimeout(idleLogo, 4600); });

  // ---------- 天氣：沿用首頁定位存下的經緯度，一小時查一次 Open-Meteo ----------
  // 下雨撐傘、30 度以上流汗、12 度以下或下雪戴毛帽（配件畫在 shared-ui.js 的 sbPieWeatherSVG）
  const WX_RAIN = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99];
  const WX_SNOW = [71, 73, 75, 77, 85, 86];
  async function loadWeather(){
    const old = store.get("sb-pai-weather", null);
    if(old && Date.now() - old.ts < 3600 * 1000) return;
    const loc = store.get("sb_location_weather_cache", null);
    const info = loc && loc.info;
    if(!info || info.lat == null || info.lon == null || !navigator.onLine) return;
    try {
      const ctrl = new AbortController();
      setTimeout(() => ctrl.abort(), 5000);
      const lat = Number(info.lat).toFixed(2), lon = Number(info.lon).toFixed(2);
      const r = await fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,weather_code&timezone=auto", { signal: ctrl.signal });
      if(!r.ok) return;
      const d = await r.json();
      const c = d && d.current;
      if(!c || c.temperature_2m == null) return;
      const code = Number(c.weather_code), temp = Number(c.temperature_2m);
      const kind = WX_RAIN.includes(code) ? "rain" : WX_SNOW.includes(code) || temp <= 12 ? "cold" : temp >= 30 ? "hot" : "";
      store.set("sb-pai-weather", { ts: Date.now(), kind, temp: Math.round(temp), code });
      if(kind !== ((old && Date.now() - old.ts < 3 * 3600 * 1000) ? old.kind : "")) refreshHeader();
    } catch(e){}
  }
  // 標題旁的派派重畫一次（沒在講話時）
  function refreshHeader(){
    const btn = headerPie();
    if(!btn || btn.dataset.baseMood != null) return;
    btn.innerHTML = sbPieMascotSVG(Number(btn.dataset.level) || 0, btn.dataset.mood || "smile", true, { weather: true });
  }

  // ---------- 衣櫃：看過的表情夠了就解鎖新衣服，解鎖時講一聲 ----------
  function checkUnlock(){
    if(typeof SB_PIE_OUTFITS === "undefined") return;
    const n = sbPaiSeenCount();
    const open = SB_PIE_OUTFITS.filter(o => n >= o.need);
    const known = store.get("sb-pai-unlocked", null);
    if(known == null){ store.set("sb-pai-unlocked", open.length); return; } // 第一次：不補講以前的
    if(open.length <= known) return;
    store.set("sb-pai-unlocked", open.length);
    const o = open[open.length - 1];
    say(t("pai.outfitUnlocked", { item: t("pai.outfit." + o.id) }), { mood: "joy", hold: 6000,
      action: document.getElementById("paiDex") ? null : { label: t("pai.outfitGo"), fn: () => { location.href = "/group/settings.html?tab=general#paiDex"; } } });
  }

  let booted = false;
  function boot(){
    // 提醒關掉時派派不出現，但設定頁的圖鑑、衣櫃和「我的照片」照樣要看得到、照樣同步——
    // 以前整段直接 return，關掉提醒的人就找不到自己的照片了
    if(mode() === "off"){ mountDex(); return; }
    if(booted) return;
    booted = true;
    if(!headerPie()) idleLogo();
    loadWeather();
    setTimeout(checkUnlock, 2500);
    watchLoading();
    // 活動頁沒有活動時，空白頁的圖示換成派派
    const ee = document.querySelector("#eventEmpty > .sb-ico");
    if(ee) ee.outerHTML = '<span class="sb-empty-pie" aria-hidden="true">' + sbPieMascotSVG(0, "sweet", true) + '</span>';
    mountDex();
    setTimeout(syncLater, 3000);
    // 照片從 IndexedDB 讀好、或別台同步過來：標題旁的派派換成照片
    document.addEventListener("sb-pai-photos-changed", refreshHeader);
  }

  // ---------- 設定頁的派派圖鑑：看過的表情才顯示，沒看過的是問號 ----------
  // ---------- 衣櫃：「不穿」＋五件衣服，沒解鎖的顯示還差幾種表情（圖鑑和「我的照片」都有一份）----------
  // 預覽用 sbPieMascotSVG 畫，選了「我的照片」時就是自己的照片戴上衣服
  function wardrobeHTML(got){
    const cur = sbPaiOutfit() || "none";
    const items = [{ id: "none", need: 0 }].concat(SB_PIE_OUTFITS);
    return '<p class="sb-pai-wd-title">' + escapeHtml(t("pai.wardrobe")) + '</p><div class="sb-pai-wd" role="radiogroup" aria-label="' + escapeHtml(t("pai.wardrobe")) + '">'
      + items.map(o => {
        const locked = got < o.need;
        const label = t(o.id === "none" ? "pai.outfitNone" : "pai.outfit." + o.id);
        return '<button type="button" role="radio" class="sb-pai-wd-item' + (locked ? " is-locked" : "") + '" data-outfit="' + o.id + '" aria-checked="' + (cur === o.id) + '"' + (locked ? ' disabled' : '') + '>'
          + (locked ? '<span class="sb-pai-dex-q" aria-hidden="true">?</span>' : sbPieMascotSVG(0, "smile", true, { outfit: o.id }))
          + '<span>' + escapeHtml(locked ? t("pai.outfitNeed", { n: o.need - got }) : label) + '</span></button>';
      }).join("") + '</div>';
  }
  function wardrobeClick(e){
    const b = e.target.closest(".sb-pai-wd-item");
    if(!b || b.disabled) return;
    const id = b.dataset.outfit;
    try { if(id === "none") localStorage.removeItem("sb-pai-outfit"); else localStorage.setItem("sb-pai-outfit", id); } catch(err){}
    document.dispatchEvent(new Event("sb-pai-outfit-changed"));
    idleLogo();
    say(t(id === "none" ? "pai.outfitOff" : "pai.outfitOn", { item: t("pai.outfit." + id) }), { mood: id === "none" ? "smile" : "joy" });
  }

  function mountDex(){
    const row = document.querySelector(".sb-nag-setting");
    if(!row || document.getElementById("paiDex")) return;
    const wrap = document.createElement("details");
    wrap.className = "sbs-row sb-pai-dex";
    wrap.id = "paiDex";
    row.after(wrap);
    const render = () => {
      let seen = [];
      try { seen = JSON.parse(localStorage.getItem("sb-pai-seen") || "[]"); } catch(e){}
      const all = SB_PIE_MOODS;
      const got = all.filter(m => seen.includes(m)).length;
      const open = wrap.open;
      wrap.innerHTML = '<summary><span class="sbs-body"><span class="sbs-title">' + escapeHtml(t("pai.dexTitle")) + '</span>'
        + '<span class="sbs-hint">' + escapeHtml(t("pai.dexHint", { n: got, left: all.length - got })) + '</span></span>'
        + '<span class="sbs-ctl"><span class="sbs-val">' + got + ' / ' + all.length + '</span></span></summary>'
        + '<ul class="sb-pai-dex-grid">' + all.map(m => seen.includes(m)
          ? '<li title="' + escapeHtml(t("pai.mood." + m)) + '">' + sbPieMascotSVG(m === "dead" ? 4 : m === "sob" ? 3 : 0, m, true, { outfit: "none", drawn: true }) + '<span>' + escapeHtml(t("pai.mood." + m)) + '</span></li>'
          : '<li class="is-locked"><span class="sb-pai-dex-q" aria-hidden="true">?</span><span>' + escapeHtml(t("pai.dexLocked")) + '</span></li>').join("") + '</ul>'
        + wardrobeHTML(got);
      wrap.open = open;
    };
    wrap.addEventListener("click", wardrobeClick);
    document.addEventListener("sb-pai-outfit-changed", () => { if(wrap.open) render(); });
    // 從泡泡的「去換」過來：切到偏好設定分頁、打開圖鑑
    if(location.hash === "#paiDex"){
      wrap.open = true;
      setTimeout(() => {
        const tab = document.querySelector('[data-settings-tab="prefs"]');
        if(tab) tab.click();
        wrap.scrollIntoView({ block: "center" });
      }, 300);
    }
    render();
    document.addEventListener("splitbill-lang-changed", render);
    wrap.addEventListener("toggle", () => { if(wrap.open) render(); });
    photosModule().then(m => m && m.mountPhotos(wrap));
  }

  // ---------- 派派照片（同步、裁切、去背、設定畫面）在 pai-photos.js ----------
  // 設定頁直接載入；其他頁只有要同步時才載（五分鐘最多一次），平常不用下載這一大段
  window.__sbPaiCore = { store, reduced, has, pick, say, refreshHeader, wardrobeHTML, wardrobeClick };
  let photosP = null;
  function photosModule(){
    if(window.sbPaiPhotosModule) return Promise.resolve(window.sbPaiPhotosModule);
    if(!photosP){
      photosP = new Promise(done => {
        const el = document.createElement("script");
        el.src = typeof sbAssetUrl === "function" ? sbAssetUrl("pai-photos.js") : "pai-photos.js";
        el.onload = () => done(window.sbPaiPhotosModule || null);
        el.onerror = () => { photosP = null; done(null); };
        document.head.appendChild(el);
      });
    }
    return photosP;
  }
  function syncLater(){
    if(Date.now() - store.get("sb-pai-sync-at", 0) < 5 * 60 * 1000) return;
    photosModule().then(m => m && m.syncPull(false));
  }


  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  // 設定頁從「關閉」改回溫和／正常：不用重新整理，派派馬上回來
  document.addEventListener("sb-nag-mode-changed", boot);


  // ---------- 幣別頁：跟這個幣別有關的一件事 ----------
  // ctx：{ currency, label, myId, expenses, repayments }（都是這個幣別的）
  function curMoments(ctx){
    if(mode() === "off" || !ctx || !(ctx.expenses || []).length) return;
    const T = today(), code = ctx.currency;
    const once = (key, every) => { const d = store.get("sb-pai-m-" + key, null); return !d || dayNum(T) - dayNum(d) >= every; };
    const mark = key => store.set("sb-pai-m-" + key, T);
    const nag = document.querySelector("#settleReminderBanner .sb-nag");
    if(nag) return; // 欠款卡片正完整出現，就不另外講
    const items = typeof sbNagItems === "function" ? sbNagItems(ctx.myId, ctx.expenses, ctx.repayments) : [];
    const list = [];
    // 這個幣別跟大家都兩清（一週講一次）
    if(!items.length) list.push({ key: "cur-settled-" + code, every: 7, mood: "joy", text: t("pai.curSettled", { cur: ctx.label }) });
    // 別人欠你的加起來（三天講一次）
    const owed = items.filter(x => !x.iOwe).reduce((s, x) => s + x.amount, 0);
    if(owed > 0) list.push({ key: "cur-owed-" + code, every: 3, mood: "smirk", text: t("pai.curOwed", { cur: ctx.label, amount: sbNagMoney(owed, code), n: items.filter(x => !x.iOwe).length }) });
    // 這個月這個幣別你分到多少（一天講一次）
    const ym = T.slice(0, 7);
    let mine = 0, n = 0;
    ctx.expenses.forEach(e => {
      if(!String(e.expense_date || "").startsWith(ym)) return;
      const s = (e.shares || []).find(x => x.member_id === ctx.myId);
      if(s){ mine += Number(s.amount) || 0; n++; }
    });
    if(n) list.push({ key: "cur-month-" + code, every: 1, mood: "sweet", text: t("pai.curMonth", { cur: ctx.label, amount: sbNagMoney(mine, code), n }) });
    const item = list.find(x => once(x.key, x.every));
    if(item) setTimeout(() => say(item.text, { mood: item.mood, auto: true, onShown: () => mark(item.key) }), 1200);
  }

  // ---------- 群組首頁：旅遊、投票、活動挑一件講 ----------
  // ctx：{ trip:{ title, live, day, left }, pollsTodo, pollTitle, eventTodo:{ title } }
  function groupMoments(ctx){
    if(mode() === "off" || !ctx) return;
    const T = today();
    const once = (key, every) => { const d = store.get("sb-pai-m-" + key, null); return !d || dayNum(T) - dayNum(d) >= every; };
    const mark = key => store.set("sb-pai-m-" + key, T);
    const list = [];
    const tr = ctx.trip;
    if(tr && tr.live) list.push({ key: "g-trip-live", every: 1, mood: "joy", text: t("pai.gTripLive", { trip: tr.title, n: tr.day }) });
    if(ctx.pollsTodo) list.push({ key: "g-polls", every: 1, mood: "stare", text: ctx.pollsTodo === 1 ? t("pai.gPoll", { title: ctx.pollTitle }) : t("pai.gPolls", { n: ctx.pollsTodo }) });
    if(ctx.eventTodo) list.push({ key: "g-event", every: 2, mood: "sideeye", text: t("pai.gEvent", { title: ctx.eventTodo.title }) });
    if(tr && !tr.live && tr.left != null && tr.left <= 7) list.push({ key: "g-trip-soon", every: 1, mood: "sweet", text: tr.left === 1 ? t("pai.gTripTomorrow", { trip: tr.title }) : t("pai.gTripSoon", { trip: tr.title, n: tr.left }) });
    const item = list.find(x => once(x.key, x.every));
    if(item) setTimeout(() => say(item.text, { mood: item.mood, auto: true, onShown: () => mark(item.key) }), 1200);
  }

  // ---------- 震動：App 和支援的 Android 瀏覽器才會震，減少動態時不震 ----------
  function buzz(pattern){
    // 使用者還沒點過頁面時瀏覽器不准震動（還會在主控台報錯），直接略過
    const ua = navigator.userActivation;
    if(ua && !ua.hasBeenActive) return;
    try { if(!reduced() && navigator.vibrate) navigator.vibrate(pattern); } catch(e){}
  }

  window.sbPai = { say, moments, curMoments, groupMoments, recordLine, tap, enableDrag, idleLogo, idleMood, hide, buzz };
})();
