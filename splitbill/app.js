// ============================================================
// Split Bill — shared app logic, used by currency.html (?c=TWD/JPY/USD/...).
// ============================================================
(function(){
  // 檢查 Supabase SDK 是否成功載入 (防止 CDN 被阻擋導致全頁空白)
  if(typeof window.supabase === "undefined"){
    if(typeof hidePwaSplash === "function") hidePwaSplash();
    const warn = document.getElementById("configWarning");
    if(warn){
      warn.innerHTML = "<h2>" + t("summary.configLoadFailTitle") + "</h2><p class='config-warning-text'>" + t("summary.configLoadFailText") + "</p>";
      warn.classList.remove("hidden");
    }
    return;
  }

  if(!SUPABASE_URL || SUPABASE_URL.startsWith("YOUR_") || !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY.startsWith("YOUR_")){
    if(typeof hidePwaSplash === "function") hidePwaSplash();
    const warn = document.getElementById("configWarning");
    if(warn) warn.classList.remove("hidden");
    return;
  }

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.sb = sb;
  const SYM = CURRENCY_SYMBOL;

  // 帳密登入/註冊/忘記密碼/連結帳號失敗時，先判斷是不是幾種已知的常見情況，
  // 不然會顯示 Supabase 原始的英文錯誤，或被誤會成帳號密碼打錯。回傳 null
  // 代表不是這幾種情況，呼叫的地方應該照原本的訊息處理。
  // （登入/註冊本身已經搬去 index.html，這裡只有連結 Google/Discord 帳號會用到。）
  function friendlyAuthErr(error){
    const msg = (error && error.message) || "";
    if(/captcha/i.test(msg)) return t("currency.authErrCaptcha");
    if(/already linked|already exists/i.test(msg)) return t("summary.authErrAlreadyLinked");
    return null;
  }

  // ---------- 全站統一優雅自訂彈窗 (取代瀏覽器原生 alert / confirm) ----------
  function showSbDialog({ title = t("common.notifyDialogTitle"), message = "", confirmText = t("common.confirm"), cancelText = null }){
    return new Promise(resolve => {
      let modal = document.getElementById("sbDialogModal");
      if(!modal){
        modal = document.createElement("div");
        modal.id = "sbDialogModal";
        modal.className = "calc-modal sb-dialog-modal";
        modal.innerHTML = `
          <div class="calc-card card sb-dialog-card">
            <div class="sb-dialog-header">
              <div class="sb-dialog-title" id="sbDialogTitle">${t("common.notifyDialogTitle")}</div>
              <button type="button" class="calc-close" id="sbDialogCloseBtn">✕</button>
            </div>
            <div class="sb-dialog-body" id="sbDialogBody"></div>
            <div class="sb-dialog-actions" id="sbDialogActions"></div>
          </div>
        `;
        document.body.appendChild(modal);
      }

      const titleEl = document.getElementById("sbDialogTitle");
      const bodyEl = document.getElementById("sbDialogBody");
      const actionsEl = document.getElementById("sbDialogActions");
      const closeBtn = document.getElementById("sbDialogCloseBtn");

      if(titleEl) titleEl.textContent = title;
      if(bodyEl) bodyEl.innerHTML = escapeHtml(message).replace(/\n/g, "<br>");

      actionsEl.innerHTML = "";
      if(cancelText){
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn secondary small sb-dialog-cancel";
        cancelBtn.textContent = cancelText;
        cancelBtn.onclick = () => {
          modal.classList.remove("show");
          resolve(false);
        };
        actionsEl.appendChild(cancelBtn);
      }

      const confirmBtn = document.createElement("button");
      confirmBtn.type = "button";
      confirmBtn.className = "btn small sb-dialog-confirm";
      confirmBtn.textContent = confirmText;
      confirmBtn.onclick = () => {
        modal.classList.remove("show");
        resolve(true);
      };
      actionsEl.appendChild(confirmBtn);

      closeBtn.onclick = () => {
        modal.classList.remove("show");
        resolve(false);
      };

      modal.classList.add("show");
    });
  }

  function sbAlert(message, title = t("common.notifyDialogTitle")){
    return showSbDialog({ title, message, confirmText: t("common.confirm") });
  }

  function sbConfirm(message, title = t("common.confirmDialogTitle")){
    return showSbDialog({ title, message, confirmText: t("common.confirm"), cancelText: t("common.cancel") });
  }

  window.sbAlert = sbAlert;
  window.sbConfirm = sbConfirm;

  // ---------- 所有 .msg 狀態訊息（成功/失敗提示）5 秒後自動消失 ----------
  // 用 MutationObserver 統一處理，不用每個 msg.textContent = "..." 的地方都手動加 setTimeout。
  (function(){
    const timers = new WeakMap();
    function scheduleClear(el){
      if(!el.textContent) return;
      if(timers.has(el)) clearTimeout(timers.get(el));
      timers.set(el, setTimeout(()=>{ el.textContent = ""; timers.delete(el); }, 5000));
    }
    new MutationObserver(muts=>{
      const seen = new Set();
      muts.forEach(m=>{
        let el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        while(el && el !== document.body){
          if(el.classList && el.classList.contains("msg")){
            if(!seen.has(el)){ seen.add(el); scheduleClear(el); }
            break;
          }
          el = el.parentElement;
        }
      });
    }).observe(document.body, { childList: true, characterData: true, subtree: true });
  })();

  // ---------- 設定頁裡的 ⓘ 說明按鈕：點了才展開對應的說明文字 ----------
  document.addEventListener("click", (e)=>{
    const btn = e.target.closest(".info-btn");
    if(!btn) return;
    const target = document.getElementById(btn.dataset.infoFor);
    if(target) target.classList.toggle("hidden");
  });

  // ---------- 密碼欄位的小眼睛（顯示/隱藏密碼） ----------
  document.querySelectorAll(".pw-toggle-btn").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const input = btn.closest(".pw-input-wrap").querySelector("input");
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.innerHTML = sbIcon(show ? "eyeoff" : "eye");
      btn.setAttribute("aria-label", show ? t("login.hidePassword") : t("login.showPassword"));
    });
  });

  let currentUser = null;
  // myMember：目前登入的人在「目前啟用群組」裡對應的那一筆 members 資料。
  // members.id 不等於 auth 的 user id（一人可能同時屬於多個群組，每個群組各一筆
  // members 列），所有支出/還款/留言裡代表「我自己」的地方都要用 myMember.id，
  // 不能直接用 currentUser.id。
  let myMember = null;
  let memberRows = [];
  let memberById = {};
  // 是否在債務表／成員清單等畫面顯示已退出或帳號已銷毀的成員（純個人裝置端偏好）
  let showLeftMembers = localStorage.getItem("splitbill-show-left-members") !== "0";
  // 債務關係表是否只顯示跟我相關的欠款（人數多的群組完整矩陣格子太多、
  // 大部分是空格，先只看自己相關的比較好找重點）。使用者只要手動點過
  // 一次按鈕，就記住這個選擇（存在 localStorage，純個人裝置端偏好，
  // 跟 showLeftMembers 是同一套做法），下次打開不用再點一次；還沒點過
  // 的話，才用「群組人數多寡」自動決定預設值，見 onLoggedIn() 裡的設定。
  const MATRIX_SHOW_ONLY_MINE_KEY = "splitbill-matrix-show-only-mine";
  let matrixShowOnlyMine = localStorage.getItem(MATRIX_SHOW_ONLY_MINE_KEY) === "1";

  // 金額格式化：不進行整數四捨五入，保留精確位數（最多2位小數）
  function formatAmt(v){
    if(v === undefined || v === null || isNaN(v) || Math.abs(v) < 0.001) return "0";
    const num = Number(v);
    return num.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  // ---------- optional currency-conversion hint（適用任何幣別，不是只有日幣） ----------
  let conversionRate = null;
  function fetchConversionRate(){
    if(!SHOW_CONVERSION) return Promise.resolve(null);
    const lc = CURRENCY.toLowerCase();
    const sources = [
      { url:`https://open.er-api.com/v6/latest/${CURRENCY}`, parse:d => d && d.rates && d.rates.TWD },
      { url:`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${lc}.json`, parse:d => d && d[lc] && d[lc].twd },
      { url:`https://latest.currency-api.pages.dev/v1/currencies/${lc}.json`, parse:d => d && d[lc] && d[lc].twd }
    ];
    function tryFetch(i){
      if(i >= sources.length) return Promise.resolve(null);
      return fetch(sources[i].url)
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(data => {
          const rate = sources[i].parse(data);
          if(!rate) throw new Error("no rate");
          conversionRate = rate;
          updateExchangeRateHint();
          if(currentUser && myMember) refreshExpenses();   // 還沒登入完就不用，等一下那次就會用到這個匯率
          return rate;
        })
        .catch(()=> tryFetch(i+1));
    }
    return tryFetch(0);
  }
  // 跟 fetchConversionRate() 同一套來源，但可以指定任意幣別代碼——用在
  // 「編輯匯率」這類彈窗上，該筆紀錄的原始幣別不一定等於目前頁面本身的
  // CURRENCY（例如在臺幣分頁點開「日幣債務轉入」時，頁面本身是臺幣）。
  function fetchRateForCurrencyCode(code){
    if(!code) return Promise.resolve(null);
    const lc = code.toLowerCase();
    const sources = [
      { url:`https://open.er-api.com/v6/latest/${code}`, parse:d => d && d.rates && d.rates.TWD },
      { url:`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/${lc}.json`, parse:d => d && d[lc] && d[lc].twd },
      { url:`https://latest.currency-api.pages.dev/v1/currencies/${lc}.json`, parse:d => d && d[lc] && d[lc].twd }
    ];
    function tryFetch(i){
      if(i >= sources.length) return Promise.resolve(null);
      return fetch(sources[i].url)
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(data => {
          const rate = sources[i].parse(data);
          if(!rate) throw new Error("no rate");
          return rate;
        })
        .catch(()=> tryFetch(i+1));
    }
    return tryFetch(0);
  }
  // 幣別頁最上面秀一行「即時匯率」小字，讓人一眼看到匯率本身，不用
  // 特地去點某一筆支出才看得到換算後的臺幣提示。
  function updateExchangeRateHint(){
    const el = document.getElementById("exchangeRateHint");
    if(!el || !SHOW_CONVERSION || !conversionRate) return;
    const rateText = conversionRate >= 1
      ? conversionRate.toLocaleString("zh-TW", { maximumFractionDigits: 2 })
      : conversionRate.toLocaleString("zh-TW", { maximumFractionDigits: 4 });
    // v1051：放在綠色卡片裡——「匯率 ¥1 ≈ NT$0.2　看匯率走勢 ›」
    el.innerHTML = `<span>${escapeHtml(t("currency.rateInCard", {rate: CURRENCY_SYMBOL + "1 ≈ NT$" + rateText}))}</span><span class="rate-link">${escapeHtml(t("currency.rateTrendLink"))} ›</span>`;
    el.classList.remove("hidden");
  }
  fetchConversionRate();

  // 📈 匯率走勢：點「即時匯率」那行文字跳出走勢圖（週/月/年可切換）。歷史匯率用
  // fawazahmed0/currency-api（本來就是 fetchConversionRate() 的備援來源之一，
  // 免費、不用 API Key、支援指定日期查詢：把版本號從 "latest" 換成
  // "YYYY-MM-DD" 就能查那天的匯率）——open.er-api.com 那個主要來源沒有
  // 免費的歷史查詢，所以走勢圖這裡只用得到後面這兩個 CDN 來源。
  function fetchHistoricalRate(code, dateStr){
    const lc = code.toLowerCase();
    const sources = [
      `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${dateStr}/v1/currencies/${lc}.json`,
      `https://${dateStr}.currency-api.pages.dev/v1/currencies/${lc}.json`
    ];
    function tryFetch(i){
      if(i >= sources.length) return Promise.resolve(null);
      return fetch(sources[i])
        .then(r => r.ok ? r.json() : Promise.reject())
        .then(data => {
          const rate = data && data[lc] && data[lc].twd;
          return (rate === undefined || rate === null) ? null : rate;
        })
        .catch(()=> tryFetch(i+1));
    }
    return tryFetch(0);
  }
  // sampleEvery：年區間如果每天都查會是 365 支平行請求，改成每隔幾天抽一筆
  // （年＝每 7 天一筆，約 52 個點），畫趨勢線夠用、也不用真的發那麼多請求。
  async function fetchRateHistory(code, days, sampleEvery){
    sampleEvery = sampleEvery || 1;
    const dates = [];
    const now = new Date();
    for(let i = days - 1; i >= 0; i -= sampleEvery){
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      dates.push(d.toISOString().slice(0, 10));
    }
    const results = await Promise.all(dates.map(dateStr =>
      fetchHistoricalRate(code, dateStr).then(rate => ({ date: dateStr, rate }))
    ));
    // 抓不到的那天（例如太久以前這個服務還沒開始記錄）直接跳過，不強湊假資料。
    return results.filter(r => r.rate !== null && r.rate !== undefined && r.rate > 0);
  }

  const RATE_TREND_RANGE_CONFIG = {
    week:  { days: 7,   sampleEvery: 1 },
    month: { days: 30,  sampleEvery: 1 },
    year:  { days: 365, sampleEvery: 7 }
  };
  let rateTrendRange = "month";
  let rateTrendPoints = []; // 目前畫在圖上的點（含 x/y/date/rate），滑鼠/手指移動時查最近的點用

  function formatTrendDate(dateStr){
    return dateStr.slice(5).replace("-", "/");
  }

  function renderRateTrendChart(history){
    const bodyEl = document.getElementById("exchangeRateTrendBody");
    if(!bodyEl) return;
    if(!history.length){
      bodyEl.innerHTML = `<p class="filter-hint">${t("currency.rateTrendFailed")}</p>`;
      return;
    }

    const rateLabel = v => v >= 1
      ? v.toLocaleString("zh-TW", { maximumFractionDigits: 2 })
      : v.toLocaleString("zh-TW", { maximumFractionDigits: 4 });

    const rates = history.map(h => h.rate);
    const min = Math.min(...rates);
    const max = Math.max(...rates);
    const range = (max - min) || (max * 0.02) || 1; // min===max（例如只抓到 1 筆）時避免除以零

    const w = 320, h = 140, padX = 6, padTop = 18, padBottom = 24;
    const plotW = w - padX * 2;
    const plotH = h - padTop - padBottom;
    const n = history.length;

    rateTrendPoints = history.map((pt, i) => ({
      x: n === 1 ? padX + plotW / 2 : padX + (i / (n - 1)) * plotW,
      y: padTop + plotH - ((pt.rate - min) / range) * plotH,
      ...pt
    }));
    const pathD = rateTrendPoints.map((p, i) => (i === 0 ? "M" : "L") + p.x.toFixed(1) + "," + p.y.toFixed(1)).join(" ");
    const first = rateTrendPoints[0];
    const last = rateTrendPoints[rateTrendPoints.length - 1];

    const svg = `<svg viewBox="0 0 ${w} ${h}" class="rate-trend-chart" id="rateTrendSvg" role="img" aria-label="${t("currency.rateTrendAriaLabel")}">
      <path d="${pathD}" class="rate-trend-line" fill="none"/>
      <circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.5" class="rate-trend-dot"/>
      <line id="rateTrendHoverLine" x1="0" y1="${padTop}" x2="0" y2="${padTop + plotH}" class="rate-trend-hover-line" opacity="0"/>
      <circle id="rateTrendHoverDot" cx="0" cy="0" r="4" class="rate-trend-hover-dot" opacity="0"/>
      <text x="${first.x.toFixed(1)}" y="${h - 6}" text-anchor="start" class="rate-trend-date-label">${formatTrendDate(first.date)}</text>
      <text x="${last.x.toFixed(1)}" y="${h - 6}" text-anchor="end" class="rate-trend-date-label">${formatTrendDate(last.date)}</text>
      <rect id="rateTrendHoverArea" x="0" y="0" width="${w}" height="${h}" fill="transparent"/>
    </svg>`;

    bodyEl.innerHTML = `
      <div class="rate-trend-summary">
        <span class="rate-trend-current" id="rateTrendCurrentLabel">${t("currency.rateTrendCurrent", { rate: rateLabel(last.rate) })}</span>
        <span class="rate-trend-range">${t("currency.rateTrendRange", { min: rateLabel(min), max: rateLabel(max) })}</span>
      </div>
      <div class="rate-trend-chart-wrap">
        ${svg}
        <div class="rate-trend-tooltip hidden" id="rateTrendTooltip"></div>
      </div>
      <p class="rate-trend-note">${t("currency.rateTrendSourceNote")}</p>
    `;

    wireRateTrendHover(w, h, rateLabel, last);
  }

  // 手指拖動／滑鼠移到圖表上，找最接近的資料點，顯示那個點的日期跟匯率——
  // 用 pointermove（滑鼠、觸控共用同一套事件）即時抓最近點，不用重畫整張
  // SVG，只更新輔助線/圓點的座標跟提示文字，滑動起來才會滑順。
  function wireRateTrendHover(viewBoxW, viewBoxH, rateLabel, lastPoint){
    const svgEl = document.getElementById("rateTrendSvg");
    const hoverArea = document.getElementById("rateTrendHoverArea");
    const hoverLine = document.getElementById("rateTrendHoverLine");
    const hoverDot = document.getElementById("rateTrendHoverDot");
    const tooltip = document.getElementById("rateTrendTooltip");
    const currentLabel = document.getElementById("rateTrendCurrentLabel");
    if(!svgEl || !hoverArea) return;

    function pickNearestPoint(clientX){
      const rect = svgEl.getBoundingClientRect();
      const relX = ((clientX - rect.left) / rect.width) * viewBoxW;
      let nearest = rateTrendPoints[0];
      let minDist = Infinity;
      rateTrendPoints.forEach(p => {
        const dist = Math.abs(p.x - relX);
        if(dist < minDist){ minDist = dist; nearest = p; }
      });
      return nearest;
    }

    function showPoint(p){
      hoverLine.setAttribute("x1", p.x.toFixed(1));
      hoverLine.setAttribute("x2", p.x.toFixed(1));
      hoverLine.setAttribute("opacity", "1");
      hoverDot.setAttribute("cx", p.x.toFixed(1));
      hoverDot.setAttribute("cy", p.y.toFixed(1));
      hoverDot.setAttribute("opacity", "1");
      if(currentLabel) currentLabel.textContent = t("currency.rateTrendHoverLabel", { date: formatTrendDate(p.date), rate: rateLabel(p.rate) });
      if(tooltip){
        tooltip.textContent = `${formatTrendDate(p.date)} · NT$${rateLabel(p.rate)}`;
        tooltip.classList.remove("hidden");
        const rect = svgEl.getBoundingClientRect();
        const pxX = (p.x / viewBoxW) * rect.width;
        const pxY = (p.y / viewBoxH) * rect.height;
        tooltip.style.left = pxX + "px";
        tooltip.style.top = pxY + "px";
      }
    }

    function resetToLast(){
      hoverLine.setAttribute("opacity", "0");
      hoverDot.setAttribute("opacity", "0");
      if(tooltip) tooltip.classList.add("hidden");
      if(currentLabel) currentLabel.textContent = t("currency.rateTrendCurrent", { rate: rateLabel(lastPoint.rate) });
    }

    hoverArea.addEventListener("pointermove", (e)=> showPoint(pickNearestPoint(e.clientX)));
    hoverArea.addEventListener("pointerdown", (e)=> showPoint(pickNearestPoint(e.clientX)));
    hoverArea.addEventListener("pointerleave", resetToLast);
    // 手機放開手指後，隔一下再自動回到「今日」的資訊，不要讓使用者以為
    // 剛剛滑到的那個過去日期的匯率變成現在的即時匯率。
    hoverArea.addEventListener("pointerup", ()=> setTimeout(resetToLast, 1500));
  }

  async function loadAndRenderRateTrend(){
    const bodyEl = document.getElementById("exchangeRateTrendBody");
    if(bodyEl) bodyEl.innerHTML = `<p class="filter-hint">${t("common.loading")}</p>`;
    const cfg = RATE_TREND_RANGE_CONFIG[rateTrendRange] || RATE_TREND_RANGE_CONFIG.month;
    try {
      const history = await fetchRateHistory(CURRENCY, cfg.days, cfg.sampleEvery);
      renderRateTrendChart(history);
    } catch(err){
      console.error("讀取歷史匯率失敗：", err);
      if(bodyEl) bodyEl.innerHTML = `<p class="filter-hint">${t("currency.rateTrendFailed")}</p>`;
    }
  }

  const exchangeRateHintBtn = document.getElementById("exchangeRateHint");
  const exchangeRateTrendModal = document.getElementById("exchangeRateTrendModal");
  const exchangeRateTrendCloseBtn = document.getElementById("exchangeRateTrendCloseBtn");
  const rateTrendRangeTabs = document.getElementById("rateTrendRangeTabs");
  if(exchangeRateHintBtn && exchangeRateTrendModal){
    exchangeRateHintBtn.addEventListener("click", ()=>{
      exchangeRateTrendModal.classList.add("show");
      const titleEl = document.getElementById("exchangeRateTrendTitle");
      if(titleEl) titleEl.textContent = t("currency.rateTrendTitleWithCode", { code: CURRENCY });
      loadAndRenderRateTrend();
    });
  }
  if(exchangeRateTrendCloseBtn && exchangeRateTrendModal){
    exchangeRateTrendCloseBtn.addEventListener("click", ()=> exchangeRateTrendModal.classList.remove("show"));
  }
  if(rateTrendRangeTabs){
    rateTrendRangeTabs.querySelectorAll(".donut-scope-tab").forEach(tab => {
      tab.addEventListener("click", ()=>{
        rateTrendRangeTabs.querySelectorAll(".donut-scope-tab").forEach(t2 => t2.classList.remove("active"));
        tab.classList.add("active");
        rateTrendRange = tab.dataset.range || "month";
        loadAndRenderRateTrend();
      });
    });
  }

  function conversionHintText(amount){
    if(!SHOW_CONVERSION || !conversionRate) return "";
    const converted = (amount * conversionRate).toFixed(0);
    return `≈NT$${Number(converted).toLocaleString()}`;
  }
  function conversionHint(amount){
    const text = conversionHintText(amount);
    return text ? `<span class="twd-hint">${text}</span>` : "";
  }

  const appScreen = document.getElementById("appScreen");

  // ---------- 成員名單：直接從 Supabase members 表讀取，改人不用改程式碼 ----------
  let MEMBERS = [];
  function isRealEmail(email){
    return !!email && !email.endsWith("@splitbill.local");
  }
  // 實際抓資料的邏輯統一放在 shared-ui.js 的 loadGroupMembers()，
  // summary.html/currency.html/settings.html 三邊共用同一份，這裡只
  // 負責把結果存進這個檔案自己的變數。
  async function loadMembers(){
    const result = await loadGroupMembers(sb, currentUser, showLeftMembers);
    MEMBERS = result.MEMBERS;
    memberById = result.memberById;
    myMember = result.myMember;
    memberRows = result.memberRows;
  }

  function emailToName(email){
    const m = MEMBERS.find(x=>x.email === email);
    return m ? m.name : email;
  }

  // LOGIN_TIME_KEY/SESSION_DURATION_MS/isSessionExpired()/refreshLoginTime()
  // 移到全站共用的 shared-ui.js 了。登入畫面已經搬去 index.html，這裡
  // session 一失效就直接導過去，帶著 redirect 記住目前這個幣別頁，
  // 登入完成後才回得來——這段導向邏輯是這頁專屬的，所以 forceLogout()
  // 還是留在這裡自己定義。
  async function forceLogout(){
    try{ await sb.auth.signOut(); }catch(e){}
    localStorage.removeItem(LOGIN_TIME_KEY);
    location.href = "index.html?redirect=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
  }
  setInterval(()=>{ if(isSessionExpired()) forceLogout(); else refreshLoginTime(); }, 5 * 60 * 1000);

  const logoutBtn = document.getElementById("logoutBtn");
  if(logoutBtn){
    logoutBtn.addEventListener("click", async ()=>{
      localStorage.removeItem(LOGIN_TIME_KEY);
      await sb.auth.signOut();
      location.href = "index.html";
    });
  }

  const tabIndicator = document.querySelector(".app-tabs .tab-indicator");
  // 分頁底下的滑動條：下一個畫面才量（開頁時不要逼瀏覽器先排一次版）
  let tabRaf = 0;
  function moveTabIndicator(activeTab){
    if(!tabIndicator || !activeTab) return;
    cancelAnimationFrame(tabRaf);
    tabRaf = requestAnimationFrame(() => {
      if(!activeTab.isConnected) return;
      tabIndicator.style.width = activeTab.offsetWidth + "px";
      tabIndicator.style.transform = `translateX(${activeTab.offsetLeft}px)`;
    });
  }
  document.querySelectorAll(".app-tab").forEach(tab=>{
    tab.addEventListener("click", ()=>{
      document.querySelectorAll(".app-tab").forEach(t=>t.classList.remove("active"));
      document.querySelectorAll(".app-panel").forEach(p=>p.classList.remove("active"));
      tab.classList.add("active");
      moveTabIndicator(tab);
      const panelId = "panel" + tab.dataset.tab.charAt(0).toUpperCase() + tab.dataset.tab.slice(1);
      const panel = document.getElementById(panelId);
      if(panel) panel.classList.add("active");
    });
  });
  window.addEventListener("resize", ()=>{
    moveTabIndicator(document.querySelector(".app-tab.active"));
  });

  // 手機版底部導覽列改成每頁共用一份（shared-ui.js 的 sbBuildPageNav，v1051）：首頁 · 總表 · ＋ · 紀錄 · 幣別
  const appTabs = Array.from(document.querySelectorAll("#mainAppTabs .app-tab"));
  if(appTabs.length){
    // 目前在哪個分頁記在 body 上，CSS 用來決定哪些提醒要收起來
    const syncTabAttr = () => {
      const active = document.querySelector("#mainAppTabs .app-tab.active");
      document.body.dataset.curTab = active ? active.dataset.tab : "summary";
    };
    appTabs.forEach(tab => tab.addEventListener("click", syncTabAttr));
    syncTabAttr();

    // 幣別切換面板：從底部滑出，第一項是「總覽」，接著是要顯示的幣別；
    // 換到別的幣別時停在目前的分頁（在「支出」切到臺幣，就直接是臺幣的支出表單）
    const currentTabParam = () => {
      const active = document.querySelector("#mainAppTabs .app-tab.active");
      return active && active.dataset.tab !== "summary" ? "&tab=" + encodeURIComponent(active.dataset.tab) : "";
    };
    // 頂部的幣別按鈕也保留目前分頁
    const navLinksEl = document.getElementById("navLinks");
    if(navLinksEl){
      navLinksEl.addEventListener("click", (e) => {
        const a = e.target.closest('a[href^="currency.html?c="]');
        const tabParam = currentTabParam();
        if(!a || !tabParam || a.classList.contains("current")) return;
        e.preventDefault();
        location.href = a.getAttribute("href") + tabParam;
      });
    }

    sbBindKeyboardHide();
  }

  // 浮動「記一筆」：切到「支出」分頁、捲到表單、游標放進第一欄；已經在「支出」分頁時收起來
  const addExpenseFab = document.getElementById("currencyAddExpenseFab");
  if(addExpenseFab){
    const syncAddFab = () => {
      const active = document.querySelector(".app-tab.active");
      addExpenseFab.classList.toggle("is-hidden", !!active && active.dataset.tab === "expense");
    };
    // v1051：記一筆改成跟每一頁同一個面板（add-form.js），上面可以切支出／還款
    addExpenseFab.addEventListener("click", ()=> sbOpenAddForm({ currency: CURRENCY }));
    document.querySelectorAll(".app-tab").forEach(tab => tab.addEventListener("click", syncAddFab));
    syncAddFab();
  }

  // 「進階篩選」原本是卡片內展開/收合的區塊，改成彈出視窗，觸發按鈕
  // 移到「與我相關」旁邊的小 chip，篩選邏輯/欄位本身完全沒變，只是
  // 換了個地方顯示。
  const historyFilterModal = document.getElementById("historyFilterModal");
  const historyFilterOpenBtn = document.getElementById("historyFilterOpenBtn");
  const historyFilterCloseBtn = document.getElementById("historyFilterCloseBtn");
  if(historyFilterOpenBtn && historyFilterModal){
    historyFilterOpenBtn.addEventListener("click", ()=>{
      historyFilterModal.classList.add("show");
    });
  }
  if(historyFilterCloseBtn && historyFilterModal){
    historyFilterCloseBtn.addEventListener("click", ()=>{
      historyFilterModal.classList.remove("show");
    });
  }

  // (篩選器切換與歷史紀錄切換統一由 switchHistoryTab 處理)

  // showToast() 移到全站共用的 shared-ui.js 了。

  // Web Push 公鑰（可公開，用來讓瀏覽器跟推播服務建立訂閱）
  const VAPID_PUBLIC_KEY = "BNR-GFJ6UxpQWVk6ghTFNUl9RYncDp_WX9W6XNA1vqsyWk9zQ4WC5ghAGiuBqqXQhluRiVB7KsAPGxTWNl27JW4";

  function urlBase64ToUint8Array(base64String){
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
  }

  const notifyBtn = document.getElementById("notifyBtn");
  const notifyHint = document.getElementById("notifyHint");
  const pushSupported = "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";
  function NOTIFY_HINT_DEFAULT_FN(){ return t("settings.notifyHintDefault"); }
  function NOTIFY_HINT_BLOCKED_FN(){ return t("settings.notifyHintBlockedBrowser"); }

  async function updateNotifyBtnState(){
    if(!notifyBtn) return;
    if(!pushSupported){
      notifyBtn.classList.add("hidden");
      return;
    }
    notifyBtn.classList.remove("hidden");
    notifyBtn.disabled = false;
    if(Notification.permission === "denied"){
      notifyBtn.innerHTML = sbIcon("belloff");
      notifyBtn.title = t("summary.notifyBlockedTitle");
      notifyBtn.classList.remove("active");
      if(notifyHint) notifyHint.textContent = NOTIFY_HINT_BLOCKED_FN();
      return;
    }
    if(notifyHint) notifyHint.textContent = NOTIFY_HINT_DEFAULT_FN();
    if(Notification.permission === "granted"){
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if(sub){
        notifyBtn.innerHTML = sbIcon("bell");
        notifyBtn.title = t("summary.notifyOnTitle");
        notifyBtn.classList.add("active");
        return;
      }
    }
    notifyBtn.innerHTML = sbIcon("bell");
    notifyBtn.title = t("summary.notifyOffTitle");
    notifyBtn.classList.remove("active");
  }

  // 登入後自動嘗試訂閱（預設開啟）；如果瀏覽器已經封鎖或使用者已關閉過，
  // 這裡什麼都不會發生，不會硬跳出來吵。
  async function ensurePushSubscribed(auto){
    if(!pushSupported || !currentUser) return;
    if(Notification.permission === "denied"){ await updateNotifyBtnState(); return; }
    // 開 App 時自動跑的這條路，還沒授權的話只問一次；按鈴鐺才會再問
    if(auto && Notification.permission !== "granted" && !sbAskOnce("splitbill-notify-asked")){ await updateNotifyBtnState(); return; }

    const permission = await Notification.requestPermission();
    if(permission !== "granted"){ await updateNotifyBtnState(); return; }

    try{
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if(!sub){
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }
      const subJson = sub.toJSON();
      const { error } = await sb.from("push_subscriptions").upsert({
        member_id: myMember.id,
        endpoint: subJson.endpoint,
        p256dh: subJson.keys.p256dh,
        auth: subJson.keys.auth
      }, { onConflict: "endpoint" });
      if(error){
        // 伺服器沒存到訂閱資料的話，瀏覽器端的訂閱也要一起撤銷，不然按鈕
        // 會顯示「已開啟」但其實永遠收不到通知，使用者完全不會發現。
        console.error("推播訂閱寫入失敗：", error);
        await sub.unsubscribe();
        await sbAlert(t("summary.pushSubFailed"));
      }
    }catch(e){
      console.error("推播訂閱失敗：", e);
    }
    await updateNotifyBtnState();
  }

  // 按鈕點擊：目前開著就關掉，目前關著就打開
  async function toggleNotify(){
    if(!pushSupported || !currentUser) return;

    if(Notification.permission === "denied"){
      await sbAlert(NOTIFY_HINT_BLOCKED_FN());
      return;
    }

    if(Notification.permission === "granted"){
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if(sub){
        const { error } = await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        if(error) console.error("取消推播訂閱寫入失敗：", error);
        await sub.unsubscribe();
        await updateNotifyBtnState();
        return;
      }
    }

    await ensurePushSubscribed();
  }

  if(notifyBtn){
    updateNotifyBtnState();
    notifyBtn.addEventListener("click", toggleNotify);
  }

  function notifyRelevantChange(table, payload){
    if(!myMember || payload.eventType === "DELETE") return; // 刪除先不通知，避免太吵
    // 跟我無關、我自己記的、或只改了不重要的欄位（例如補收據照片）都不提示；
    // 文字跟通知清單、推播共用 notif-text.js，寫出「我」分攤多少、要付給誰。
    const res = splitbillNotifParams(table, payload.eventType, payload.new, payload.old, myMember.id, (id) => memberById[id]);
    if(!res) return;
    const { title, body } = splitbillNotifText(res.kind, res.params, getLang());

    showToast(title, body);
    shakeNotifyBtn();

    if(typeof Notification !== "undefined" && Notification.permission === "granted"){
      try{ new Notification(title, { body, icon: "icon.svg" }); }catch(e){}
    }
  }

  function shakeNotifyBtn(){
    if(!notifyBtn || notifyBtn.classList.contains("hidden")) return;
    notifyBtn.classList.remove("notify-shake");
    void notifyBtn.offsetWidth; // 重新觸發動畫
    notifyBtn.classList.add("notify-shake");
  }

  // ---------- 設定入口：設定已經搬到獨立的 settings.html，這裡只留信箱
  // 提醒卡片的「去設定」按鈕，改成導頁而不是開彈窗。 ----------
  const emailReminderBtn = document.getElementById("emailReminderBtn");
  if(emailReminderBtn) emailReminderBtn.addEventListener("click", ()=>{ location.href = "settings.html"; });

  // ---------- main app ----------
  async function onLoggedIn(user){
    if(isSessionExpired()){ await forceLogout(); return; }
    refreshLoginTime();

    currentUser = user;
    window.currentUser = user;

    // v1056：先照上次的群組把這個幣別的帳一次送出去，不用等「在哪個群組」「有哪些成員」兩趟來回
    ledgerEarly = sbEarly(user.id, ledgerQueries);

    // 背景非阻塞獲取即時 User 資料（包含其他裝置上傳的最新 avatar_url）
    sb.auth.getUser().then(({ data: freshData, error: freshErr })=>{
      if(!freshErr && freshData && freshData.user){
        currentUser = freshData.user;
        window.currentUser = freshData.user;
      }
    }).catch(()=>{});

    showScreen();

    try{
      await loadMembers();
    }catch(e){
      // 連不上不是登出：畫面上有上次的內容就留著，沒有就說連不上
      if(window.sbNet && sbNet.unreachable(e)){ if(!ledgerExp) sbNet.screen(); return; }
      // 讀不到成員資料就直接登出，不要卡在半載入的畫面上。
      await forceLogout();
      return;
    }
    await startPage(user);
  }

  // v1060：先畫上次存在這台裝置的這個幣別，不等網路；讀到新的再換上去，一樣的話就不重畫
  let ledgerDrawn = null;
  async function drawSaved(user){
    if(!user || !window.sbNet || isSessionExpired()) return;
    const result = await loadGroupMembers(sb, user, showLeftMembers, { saved: true });
    if(!result || !result.myMember) return;
    const q = ledgerQueries(result.myMember.group_id);
    const [exp, rep, bal, cmt] = await Promise.all(["exp", "rep", "bal", "cmt"].map(k => sbNet.peek(q[k])));
    if(!exp || !rep || !bal || !cmt || ledgerExp || window.myMember) return;
    currentUser = user;
    ({ MEMBERS, memberById, myMember, memberRows } = result);
    if(localStorage.getItem(MATRIX_SHOW_ONLY_MINE_KEY) === null) matrixShowOnlyMine = memberRows.length > 8;
    showScreen();
    initFilterMultiSelects(memberRows);
    countComments(cmt.data);
    ledgerDrawn = JSON.stringify([exp.data, rep.data, bal.data, cmt.data, MEMBERS]);
    await applyLedger(exp.data || [], rep.data || [], { data: bal.data, error: null });
  }

  let screenShown = false;
  function showScreen(){
    if(appScreen && !screenShown){
      screenShown = true;
      appScreen.style.display = "block";
      if(typeof hidePwaSplash === "function") hidePwaSplash();
      appScreen.classList.add("sb-fade-in");
      requestAnimationFrame(()=>{
        // ?ai=1（從「快速記帳」跳過來要直接開照片拆單）這裡先不處理——
        // aiReceiptBtn 的點擊事件要等 setupAiReceiptModal() 跑過才會綁上
        // 去，這裡（onLoggedIn 剛開始、還在 await loadMembers() 之前）綁
        // 定根本還沒生效，點了也沒反應。改到 setupAiReceiptModal() 之後
        // 處理，詳見下面。
        const requestedTab = new URLSearchParams(location.search).get("tab");
        // 舊連結的 ?tab=expense／?tab=repay：支出、還款不再是分頁，直接打開「記一筆」面板
        if(requestedTab === "expense" || requestedTab === "repay"){
          moveTabIndicator(document.querySelector(".app-tab.active"));
          setTimeout(() => sbOpenAddForm({ currency: CURRENCY, mode: requestedTab }), 400);
          return;
        }
        const tabBtn = requestedTab && document.querySelector(`.app-tab[data-tab="${requestedTab}"]`);
        if(tabBtn) tabBtn.click();
        else moveTabIndicator(document.querySelector(".app-tab.active"));
      });
    }
  }

  async function startPage(user){
    // 這個人還沒有任何啟用中的群組（剛註冊、或還沒選群組）：
    // 選擇/建立群組的畫面只做在 index.html，這裡直接導過去，
    // 帶著 redirect 記住這一頁，選完群組後才回得來。
    if(!myMember){
      location.href = "index.html?redirect=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
      return;
    }

    if(!myMember.name && !isRealEmail(myMember.email)){
      // 讀得到成員資料列，但名字跟信箱都是空的——代表資料異常，
      // 與其卡在畫面上一堆轉圈圈，不如直接登出讓使用者重新登入。
      await forceLogout();
      return;
    }

    window.currentUser = user;
    window.myMember = myMember;

    // 群組人數多的時候，債務關係表預設先只顯示跟我相關的部分，不然一
    // 打開就是一大片空格子的完整矩陣，很難找到重點；人少的話完整矩陣
    // 本來就一覽無遺，維持預設顯示全部。但使用者只要手動點過一次按鈕，
    // 那個選擇就會一直記住（存在 localStorage），這裡的自動判斷只在
    // 「從來沒手動選過」的情況下才生效，不會蓋掉使用者自己選的結果。
    if(localStorage.getItem(MATRIX_SHOW_ONLY_MINE_KEY) === null){
      matrixShowOnlyMine = memberRows.length > 8;
    }

    // 類別學習清單已經併進 refreshExpenses() 那一批平行查詢裡了（跟支出/
    // 還款/餘額一起發），這裡不用再額外呼叫一次，省一趟多餘的網路來回。

    let myAvatar = "";
    if(myMember && myMember.avatar_url){
      myAvatar = myMember.avatar_url;
    } else if(user && user.user_metadata && user.user_metadata.avatar_url){
      myAvatar = user.user_metadata.avatar_url;
    }

    if(myMember){
      myMember.avatar_url = myAvatar;
      if(myAvatar){
        localStorage.setItem("sb_my_avatar", myAvatar);
        if(user && user.id) localStorage.setItem("sb_avatar_" + user.id, myAvatar);
        localStorage.setItem("sb_avatar_" + myMember.id, myAvatar);
        if(myMember.user_id) localStorage.setItem("sb_avatar_" + myMember.user_id, myAvatar);
      } else {
        localStorage.removeItem("sb_avatar_" + myMember.id);
        if(myMember.user_id) localStorage.removeItem("sb_avatar_" + myMember.user_id);
        if(user) localStorage.removeItem("sb_avatar_" + user.id);
        localStorage.removeItem("sb_my_avatar");
      }
    }

    const whoamiAvatarEl = document.getElementById("whoamiAvatar");
    renderWhoamiGroupSwitcher(sb, user, myMember, () => myMember.name || emailToName(user.email));
    if(whoamiAvatarEl && myMember){
      whoamiAvatarEl.innerHTML = renderAvatarHTML(myMember, "avatar-md whoami-avatar");
    }

    const myLatestRow = myMember;

    const emailReminderCard = document.getElementById("emailReminderCard");
    if(emailReminderCard){
      // v1051：沒填 Email 的提醒只放在首頁，幣別頁不再重複
      emailReminderCard.classList.add("hidden");
    }

    if(typeof window.renderNavLinks === "function"){
      window.shownCurrencies = (myLatestRow && myLatestRow.shown_currencies) || ["TWD"];
      localStorage.setItem("splitbill-shown-currencies", JSON.stringify(window.shownCurrencies));
      window.renderNavLinks();
    }

    if(typeof initDesktopShortcuts === "function") initDesktopShortcuts();
    if(typeof initNotificationBell === "function") initNotificationBell(sb, myMember);

    window.memberRows = memberRows;
    initFilterMultiSelects(memberRows);

    // AI 拍照拆單已經拆成獨立的 ES module（ai-receipt.js），用動態 import
    // 載入。這裡一定要 await 到載入完成才能繼續，不能發完 import() 就不管
    // ——setupAiReceiptModal() 裡面才會真正把 aiReceiptBtn 的點擊事件綁上
    // 去，如果沒等到就先跑下面「?ai=1 自動點按鈕」的邏輯，會點了沒反應
    // （這正是先前修過的那個時序 bug，換成模組載入之後一樣要小心）。
    const aiReceiptDeps = {
      sb, CURRENCY, CURRENCY_SYMBOL, CURRENCIES, showLeftMembers, refreshExpenses,
      emailToName, getFirstLineDesc, formatTime, formatAmt,
      getState: () => ({ myMember, MEMBERS, memberById }),
      // 重複支出偵測用：手動新增支出表單本來就會比對 cachedExpenses（見
      // 下面 addExpBtn 那段的「防手滑」邏輯），AI 拆單直接存檔原本沒有
      // 做同一件事，兩邊行為不一致——這裡傳個 getter 進去（不是傳當下
      // 那份陣列快照，因為 aiReceiptDeps 在登入流程一開始就建立好了，
      // 這時 cachedExpenses 可能還是空的；用 getter 確保 ai-receipt.js
      // 拿到的永遠是「呼叫當下」最新的那份）。
      getCachedExpenses: () => cachedExpenses
    };
    const expensesReady = refreshExpenses();

    // AI 拆單模組（120KB）等真的要用才載：第一次按「AI 拆單」時才下載、裝好再替使用者按一次。
    // 手指移上去或按下去的瞬間就先開始下載，真的點下去時通常已經好了。
    // 例外：從快速記帳跳過來（?ai=1）、或從手機相簿分享照片進來（?shared=1，模組一裝好就會
    // 自己把那張照片撈出來），這兩種一開頁就要用，直接載。
    let aiReady = null;
    // 視窗的樣式（ai-receipt.css）也是這時才載：跟程式一起下載，兩個都好了才開視窗，不會先閃一下沒樣式的畫面
    const loadAiCss = () => new Promise((done, fail) => {
      if(document.getElementById("aiReceiptCss")) return done();
      const l = document.createElement("link");
      l.rel = "stylesheet"; l.id = "aiReceiptCss"; l.href = sbAsset("ai-receipt.css");
      l.onload = () => done();
      l.onerror = () => { l.remove(); fail(new Error("ai-receipt.css")); };
      document.head.appendChild(l);
    });
    const loadAi = () => aiReady || (aiReady = Promise.all([import("./" + sbAsset("ai-receipt.js")), loadAiCss()]).then(([m]) => { m.setupAiReceiptModal(aiReceiptDeps); }));
    const aiBtnEl = document.getElementById("aiReceiptBtn");
    // 編輯 AI 拆單的紀錄時也要先載模組（還沒按過「AI 拆單」的話模組根本還沒載）
    window.sbLoadAiReceipt = () => loadAi().then(() => { if(aiBtnEl) aiBtnEl.dataset.aiReady = "1"; });
    if(aiBtnEl){
      const warm = () => { loadAi().catch(() => { aiReady = null; }); };
      aiBtnEl.addEventListener("pointerenter", warm, { once: true });
      aiBtnEl.addEventListener("touchstart", warm, { once: true, passive: true });
      aiBtnEl.addEventListener("click", async (e) => {
        if(aiBtnEl.dataset.aiReady) return;   // 模組已經接手，照常
        e.preventDefault();
        e.stopImmediatePropagation();
        aiBtnEl.disabled = true;
        try { await loadAi(); aiBtnEl.dataset.aiReady = "1"; }
        catch(err){ aiReady = null; console.error("載入 AI 拆單失敗：", err); await sbAlert(t("settings.msg.saveFailedRetry"), t("settings.errorTitle")); return; }
        finally { aiBtnEl.disabled = false; }
        aiBtnEl.click();
      }, true);
    }
    const aiParams = new URLSearchParams(location.search);
    if(aiParams.get("ai") === "1" || aiParams.get("shared") === "1"){
      await loadAi();
      if(aiBtnEl) aiBtnEl.dataset.aiReady = "1";
      // 從總表頁「快速記帳」按了「改用照片自動拆單」跳過來的（?ai=1），直接開拍照拆單看板
      if(aiParams.get("ai") === "1" && aiBtnEl) aiBtnEl.click();
    }

    await expensesReady;
    // 從首頁派派過來的：?pay=對方（我欠他）或 ?nudge=對方（他欠我），直接打開兩人的往來明細
    {
      const p = new URLSearchParams(location.search);
      if(p.get("pay") && myMember) openPairFromNag(myMember.id, p.get("pay"));
      else if(p.get("nudge") && myMember) openPairFromNag(p.get("nudge"), myMember.id);
    }
    recordDueRecurring();
    subscribeRealtime();
    sbEnablePullToRefresh(refreshExpenses);
    window.sbRefresh = async () => { await refreshExpenses(); recordDueRecurring(); };
    sbRetirePush(sb); // 只用站內通知，取消這台裝置以前登記的推播
    if(typeof initLocationWeatherWidget === "function") initLocationWeatherWidget().catch(()=>{});

    // 從通知夾點「固定支出已自動記錄」跳過來的（?openExpense=支出id），
    // 資料載入完直接幫忙開好那筆的明細視窗，不用使用者自己在紀錄裡找。
    const openExpenseId = new URLSearchParams(location.search).get("openExpense");
    if(openExpenseId){
      const targetExp = cachedExpenses.find(e => e.id === openExpenseId);
      window.__sbCmtFocus = new URLSearchParams(location.search).get("comments") === "1";
      if(targetExp) showExpenseDebtDetail(targetExp);
    }

    // 從通知點還款跳過來的（?openRepayment=還款id）
    const openRepaymentId = new URLSearchParams(location.search).get("openRepayment");
    if(openRepaymentId){
      const histTab = document.querySelector('.app-tab[data-tab="history"]');
      if(histTab) histTab.click();
      switchHistoryTab("repay");
      setTimeout(()=>{
        const row = revealInTimeline(x => (x.dataset.rid || "").split(" ").includes(openRepaymentId));
        if(row){
          row.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          row.classList.add("sb-flash");
          setTimeout(()=> row.classList.remove("sb-flash"), 2400);
        }
      }, 350);
    }

    // 首頁快速記帳成功後按「編輯」跳過來的（?editExpense=支出id）
    const editExpenseId = new URLSearchParams(location.search).get("editExpense");
    if(editExpenseId){
      const targetExp = cachedExpenses.find(e => e.id === editExpenseId);
      if(targetExp) startEditExpense(targetExp);
    }

    // 債務關係表熱圖的顏色是算好直接寫進 inline style，不是純 CSS 變數，
    // 使用者切換深淺模式時 theme.js 會發這個事件，這裡收到後用現有快取
    // 的資料重畫一次（不用重打 API），顏色才會馬上跟著換。
    window.addEventListener("splitbill-theme-change", ()=>{
      if(cachedExpenses && cachedRepayments) renderDebtMatrix(cachedExpenses, cachedRepayments);
    });

    // 處理從外幣「以臺幣結算」跳轉過來的自動填寫
    const urlParams = new URLSearchParams(location.search);
    const prefillFrom = urlParams.get("from");
    const prefillTo = urlParams.get("to");
    const prefillAmt = urlParams.get("amt");
    const prefillNote = urlParams.get("note");
    if(prefillFrom && prefillTo && prefillAmt && window.sbAddForm){
      // v1051：以臺幣結算等跳過來的，直接打開「記一筆」面板的還款
      sbOpenAddForm({ mode: "repay", currency: CURRENCY, repay: { from: prefillFrom, to: prefillTo, amount: prefillAmt, note: prefillNote || "" } });
      history.replaceState(null, "", location.pathname + "?c=" + encodeURIComponent(CURRENCY));   // 重新整理不要再跳一次
    }
  }

  // ---------- AI Receipt Data Extraction & Serialization ----------
  function extractAiReceiptData(descriptionOrExp, members = []){
    let text = "";
    if(typeof descriptionOrExp === "object" && descriptionOrExp !== null){
      text = ((descriptionOrExp.description || "") + "\n" + (descriptionOrExp.note || ""));
    } else {
      text = String(descriptionOrExp || "");
    }
    if(!text) return null;

    // 1. 嘗試解析 JSON 標籤 (支援各類包含/跨行/帶空格變體)
    // 結尾的 --> 不能是可有可無的：非貪婪 + 可有可無的結尾會永遠抓到空字串，JSON 一直沒被讀到
    const match = text.match(/<!--?\s*AI_RECEIPT_DATA:\s*([\s\S]*?)(?:-->|$)/i);
    if(match && match[1]){
      let raw = match[1].trim();
      if(raw.endsWith("-->")) raw = raw.slice(0, -3).trim();
      try {
        return JSON.parse(decodeURIComponent(raw));
      } catch(err){
        try {
          return JSON.parse(raw);
        } catch(e){
          try {
            return JSON.parse(unescape(raw));
          } catch(e2){}
        }
      }
    }

    // 2. 嘗試解析純文字排版收據明細
    if(text.includes("(AI自動拆單)") || text.includes("📋 品項明細") || text.includes("🏪 店家：") || text.includes("➔") || text.match(/\d+\.\s*.*➔/)){
      return parseLegacyAiDescription(text, members);
    }
    return null;
  }

  // 支出明細（showExpenseDebtDetail）在這個區塊外面，要從 window 拿
  window.extractAiReceiptData = extractAiReceiptData;

  function parseLegacyAiDescription(description, members = []){
    const clean = (description || "").replace(/<!--AI_RECEIPT_DATA:[\s\S]*?-->/gi, "").trim();
    const lines = clean.split("\n").map(l => l.trim()).filter(Boolean);
    let storeName = "聚餐收據";
    let subtotal = 0;
    let serviceCharge = 0;
    let taxType = "exclusive";
    const items = [];

    const storeLine = lines.find(l => l.startsWith("🏪 店家："));
    if(storeLine){
      storeName = storeLine.replace("🏪 店家：", "").trim();
    } else if(lines[0]){
      storeName = lines[0].replace(/\(AI自動拆單\)/g, "").trim();
    }

    const totalLine = lines.find(l => l.startsWith("💰 總額："));
    if(totalLine){
      if(totalLine.includes("已內含稅") || totalLine.includes("免外加")){
        taxType = "inclusive";
      }
      const subMatch = totalLine.match(/小計\s*[^\d]*([\d,]+)/);
      if(subMatch) subtotal = Number(subMatch[1].replace(/,/g, "")) || 0;
      const srvMatch = totalLine.match(/服務費\/稅\s*[^\d]*([\d,]+)/);
      if(srvMatch) serviceCharge = Number(srvMatch[1].replace(/,/g, "")) || 0;
    }

    const memberNameToId = {};
    (members || []).forEach(m => {
      if(m.name) memberNameToId[m.name] = m.id;
      if(m.email) memberNameToId[emailToName(m.email)] = m.id;
    });

    let currentItem = null;
    lines.forEach((l, idx) => {
      const numMatch = l.match(/^(\d+)\.\s*(.*)$/);
      if(numMatch){
        if(currentItem && currentItem.name){
          items.push(currentItem);
        }
        let rawContent = numMatch[2].trim();
        rawContent = rawContent.replace(/^品項\s*[:：]\s*/, '').trim();
        const arrowIdx = rawContent.indexOf("➔");
        if(arrowIdx !== -1){
          const left = rawContent.slice(0, arrowIdx).trim();
          let claimPart = rawContent.slice(arrowIdx + 1).trim();
          const priceMatch = left.match(/^(.*?)\s+([^0-9\s]*\s*[\d,]+(?:\.\d+)?)$/);
          const name = priceMatch ? priceMatch[1].trim() : left;
          const price = priceMatch ? Number(priceMatch[2].replace(/[^\d.]/g, "")) || 0 : 0;
          
          claimPart = claimPart.replace(/\s*\(每人[^\)]*\)/g, "").trim();
          let claimedMemberIds = [];
          if(claimPart.includes("全員") || claimPart.includes("所有人") || claimPart.includes("全體")){
            claimedMemberIds = (members || []).map(m => m.id);
          } else {
            const names = claimPart.split(/[、,]/).map(n => n.trim()).filter(Boolean);
            names.forEach(n => {
              if(memberNameToId[n]) claimedMemberIds.push(memberNameToId[n]);
            });
          }
          items.push({
            id: "item_" + items.length + "_" + Date.now(),
            name,
            price,
            qty: 1,
            claimedMemberIds
          });
          currentItem = null;
        } else {
          const priceMatch = rawContent.match(/^(.*?)\s+([^0-9\s]*\s*[\d,]+(?:\.\d+)?)$/);
          if(priceMatch){
            currentItem = {
              id: "item_" + items.length + "_" + Date.now(),
              name: priceMatch[1].trim(),
              price: Number(priceMatch[2].replace(/[^\d.]/g, "")) || 0,
              qty: 1,
              claimedMemberIds: []
            };
          } else {
            currentItem = {
              id: "item_" + items.length + "_" + Date.now(),
              name: rawContent,
              price: 0,
              qty: 1,
              claimedMemberIds: []
            };
          }
        }
        return;
      }

      if(currentItem){
        if(l.includes("原文:") || l.includes("原文：")){
          const origText = l.replace(/^.*?原文\s*[:：]\s*/, '').trim();
          if(origText){
            currentItem.name += " (" + origText + ")";
          }
          return;
        }

        if(l.includes("價格:") || l.includes("價格：")){
          const pMatch = l.match(/價格\s*[:：]\s*[^\d]*([\d,]+(?:\.\d+)?)/);
          if(pMatch){
            currentItem.price = Number(pMatch[1].replace(/,/g, "")) || 0;
          }
          const unitMatch = l.match(/單價\s*[^\d]*([\d,]+(?:\.\d+)?)/);
          if(unitMatch){
            currentItem.price = Number(unitMatch[1].replace(/,/g, "")) || currentItem.price;
          }
          const qtyMatch = l.match(/×\s*(\d+)/);
          if(qtyMatch){
            currentItem.qty = Number(qtyMatch[1]) || 1;
          }
          return;
        }

        if(l.includes("分攤:") || l.includes("分攤：") || l.includes("➔")){
          let claimPart = l.includes("➔") ? l.slice(l.indexOf("➔") + 1).trim() : l.replace(/^.*?分攤\s*[:：]\s*/, '').trim();
          claimPart = claimPart.replace(/\s*\(每人[^\)]*\)/g, "").trim();
          let claimedMemberIds = [];
          if(claimPart.includes("全員") || claimPart.includes("所有人") || claimPart.includes("全體")){
            claimedMemberIds = (members || []).map(m => m.id);
          } else {
            const names = claimPart.split(/[、,]/).map(n => n.trim()).filter(Boolean);
            names.forEach(n => {
              if(memberNameToId[n]) claimedMemberIds.push(memberNameToId[n]);
            });
          }
          currentItem.claimedMemberIds = claimedMemberIds;
          items.push(currentItem);
          currentItem = null;
          return;
        }

        const priceMatch = l.match(/([^0-9\s]*\s*[\d,]+(?:\.\d+)?)$/);
        if(priceMatch && currentItem.price === 0){
          const p = Number(priceMatch[1].replace(/[^\d.]/g, "")) || 0;
          if(p > 0) currentItem.price = p;
          if(l.startsWith("(") && l.includes(")")){
            const origMatch = l.match(/^\(([\s\S]*?)\)/);
            if(origMatch && origMatch[1]){
              currentItem.name += " (" + origMatch[1] + ")";
            }
          }
          return;
        }
      }
    });

    if(currentItem && currentItem.name){
      items.push(currentItem);
    }

    if(subtotal === 0 && items.length > 0){
      subtotal = items.reduce((acc, it) => acc + (it.price || 0), 0);
    }

    return {
      storeName,
      subtotal,
      serviceCharge,
      tax: 0,
      discount: 0,
      taxSplitMode: "ratio",
      taxType,
      items
    };
  }

  // ---------- edit expense ----------
  // 🔁 固定支出自動產生的那一筆，編輯前先問清楚範圍：「只改這一筆」直接照
  // 平常的編輯流程走；「這筆以後都改」是要調整範本本身（影響以後每一期），
  // 範本編輯表單獨立在設定頁（見使用者需求：跟一般支出的建立/編輯入口分開），
  // 這裡只負責導過去、帶著範本 id。
  function openRecurringEditScopeChoice(e, templateId){
    const modal = document.getElementById("recurringEditScopeModal");
    if(!modal){ startEditExpenseDirect(e); return; }
    const bodyEl = document.getElementById("recurringEditScopeBody");
    const onlyThisBtn = document.getElementById("recurringEditScopeOnlyThisBtn");
    const templateBtn = document.getElementById("recurringEditScopeTemplateBtn");
    const closeBtn = document.getElementById("recurringEditScopeCloseBtn");
    const { title } = splitExpenseTitleAndNote(e.description || "", e.note || "");
    if(bodyEl) bodyEl.textContent = t("currency.recurringEditScopeBody", { title: title || e.description || t("currency.expenseDetailFallback") });
    if(onlyThisBtn){
      onlyThisBtn.onclick = () => {
        modal.classList.remove("show");
        startEditExpenseDirect(e);
      };
    }
    if(templateBtn){
      templateBtn.onclick = () => {
        modal.classList.remove("show");
        location.href = "recurring.html?editRecurring=" + encodeURIComponent(templateId);
      };
    }
    if(closeBtn) closeBtn.onclick = () => modal.classList.remove("show");
    modal.classList.add("show");
  }

  function startEditExpense(e){
    const recurringTemplateId = isRecurringGeneratedStr(e.description) ? extractRecurringTemplateId(e.description)
      : (isRecurringGeneratedStr(e.note) ? extractRecurringTemplateId(e.note) : null);
    if(recurringTemplateId){
      openRecurringEditScopeChoice(e, recurringTemplateId);
      return;
    }
    startEditExpenseDirect(e);
  }

  function startEditExpenseDirect(e){
    // 🌟 若為 AI 自動拆單產生的紀錄，直接開啟 AI 拆單編輯看板 (Step 3) 讓使用者自由修改品項與金額！
    let aiData = extractAiReceiptData(e, memberRows || MEMBERS || []);

    const isAiRecord = Boolean(
      (e.description && (e.description.includes("<!--AI_RECEIPT_DATA:") || e.description.includes("AI_RECEIPT_DATA:") || e.description.includes("(AI自動拆單)") || e.description.includes("📋 品項明細"))) ||
      (e.note && (e.note.includes("<!--AI_RECEIPT_DATA:") || e.note.includes("AI_RECEIPT_DATA:") || e.note.includes("🏪 店家：") || e.note.includes("🏪") || e.note.includes("📋 品項明細")))
    );

    if(aiData || isAiRecord){
      if(!aiData){
        const { title } = splitExpenseTitleAndNote(e.description, e.note);
        aiData = {
          storeName: title || t("currency.aiStoreDefaultValue"),
          subtotal: Number(e.amount) || 0,
          taxType: "inclusive",
          taxSplitMode: "ratio",
          items: [{
            id: "item_0_" + Date.now(),
            name: title || t("currency.genericItemFallback"),
            price: Number(e.amount) || 0,
            qty: 1,
            claimedMemberIds: (e.shares || []).map(s => s.member_id)
          }]
        };
      }

      if(typeof window.openAiReceiptEditMode === "function"){
        window.openAiReceiptEditMode(e, aiData);
        return; // 🌟 100% 停留在 AI 拆單編輯看板，絕不跳轉到一般支出分頁！
      }
      if(typeof window.sbLoadAiReceipt === "function"){
        const data = aiData;
        window.sbLoadAiReceipt().then(() => {
          if(typeof window.openAiReceiptEditMode === "function") window.openAiReceiptEditMode(e, data);
        }).catch(async err => {
          console.error("載入 AI 拆單失敗：", err);
          await sbAlert(t("settings.msg.saveFailedRetry"), t("settings.errorTitle"));
        });
        return;
      }
    }

    // 一般支出（v1053）：用跟「記一筆」同一個面板編輯（add-form.js）
    if(window.sbAddForm){
      const { title, note, meta } = splitExpenseTitleAndNote(e.description || "", e.note || "");
      const cleanMeta = (meta || "").replace(/<!--?\s*(CAT|LOC):[^-]*-->?/gi, "").trim();
      const catMeta = window.getCategoryMeta ? window.getCategoryMeta(e.description, e.note, e.category) : null;
      window.sbAddForm.open({ currency: e.currency || CURRENCY, edit: {
        record: e, title, note, meta: cleanMeta,
        cat: (catMeta && catMeta.type) || e.category || "general",
        lockCurrency: isXcurStr(e.description) || isXcurStr(e.note)
      } });
    }
  }

  // 在「記一筆」面板改好舊紀錄：重抓；改了幣別的話問要不要切過去（跟舊表單一樣）
  document.addEventListener("sb-record-saved", async (ev)=>{
    const d = (ev && ev.detail) || {};
    if(!d.edited) return;
    if(d.currency && d.currency !== CURRENCY){
      const label = (CURRENCIES.find(c => c.code === d.currency) || {}).label || d.currency;
      const ok = await sbConfirm(t("currency.updateSuccessSwitchPrompt", { title: d.title || "", label }), t("currency.updateSuccessTitle"));
      if(ok){ location.href = "currency.html?c=" + encodeURIComponent(d.currency); return; }
    }
    await refreshExpenses();
  });

  // ---------- edit repayment：用「記一筆」面板 ----------
  function startEditRepayment(r){
    if(!window.sbAddForm) return;
    window.sbAddForm.open({ mode: "repay", currency: r.currency || CURRENCY, editRepay: { record: r, lockCurrency: isXcurStr(r.note) || isXcurStr(r.offset_group) } });
  }

  let cachedExpenses = [];
  let cachedRepayments = [];

  // 這個幣別要的四份：支出、還款、餘額、留言
  let ledgerEarly = null;
  function ledgerQueries(gid){
    let expQuery = sb.from("expenses").select("*").order("expense_date", { ascending:false }).order("created_at", { ascending:false });
    let repQuery = sb.from("repayments").select("*").order("payment_date", { ascending:false }).order("created_at", { ascending:false });

    // 只抓這個幣別：這頁畫的、算的全是這個幣別。以前會把整個群組所有幣別都抓下來再篩，
    // 用越多種幣別的群組浪費越多。（成員資料卡要跨幣別的總額，它自己會另外抓。）
    if(gid){
      expQuery = expQuery.eq("group_id", gid);
      repQuery = repQuery.eq("group_id", gid);
    }
    expQuery = expQuery.eq("currency", CURRENCY);
    repQuery = repQuery.eq("currency", CURRENCY);

    // member_balances 這個 RPC、留言，跟支出/還款查詢彼此獨立
    // （都是各自從資料庫現況算出來的），一起打出去平行等，不用等前一個
    // 回來才發下一個請求——省下好幾趟往返的時間，畫面才不會一直卡在
    // 「載入中」。
    const balQuery = sb.rpc("member_balances", { p_since: null });
    const cmtQuery = gid
      ? sb.from("expense_comments").select("expense_id,member_id,content,kind,created_at").eq("group_id", gid).order("created_at", { ascending: true })
      : Promise.resolve({ data: [], error: null });
    return { exp: expQuery, rep: repQuery, bal: balQuery, cmt: cmtQuery };
  }

  function countComments(rows){
    window.__sbCommentCounts = {};
    window.__sbComments = {};
    (rows || []).forEach(c => {
      window.__sbCommentCounts[c.expense_id] = (window.__sbCommentCounts[c.expense_id] || 0) + 1;
      (window.__sbComments[c.expense_id] || (window.__sbComments[c.expense_id] = [])).push(c);
    });
  }
  async function refreshExpenses(){
    const gid = (myMember && myMember.group_id) || (MEMBERS[0] && MEMBERS[0].group_id);
    // 開頁那一次用先送出去的；之後（記帳、下拉更新、即時同步）都重新問
    const early = ledgerEarly, q = early ? null : ledgerQueries(gid);
    ledgerEarly = null;
    const ask = (k) => early ? early.take(k, gid, () => ledgerQueries(gid)[k]) : sbSend(q[k]);
    const balReq = window.__sbBalReq = ask("bal");
    const [
      { data: allExp, error: expError },
      { data: allRep, error: repError },
      { data: balRows, error: balError },
      { data: cmtRows, error: cmtError }
    ] = await Promise.all([ask("exp"), ask("rep"), balReq, ask("cmt")]);
    if(window.__sbBalReq === balReq) window.__sbBalReq = null;
    // 單筆支出的留言數（資料表還沒建時就當作都沒有留言）
    countComments(cmtError ? [] : cmtRows);
    // 側邊選單的各幣別款項直接用這次查到的，不用再查一次
    if(!balError) window.__sbBalRows = { at: Date.now(), rows: balRows || [] };

    if(expError || repError){
      console.error("讀取支出/還款失敗：", expError || repError);
      if(!ledgerExp && window.sbNet && sbNet.lost()) sbNet.screen();
      return;
    }

    // 跟開頁先畫的那份一模一樣就不重畫（成員名單也要一樣：有人改名、換頭貼就要重畫）
    const same = !!ledgerDrawn && ledgerDrawn === JSON.stringify([allExp, allRep, balRows, cmtRows, MEMBERS]);
    ledgerDrawn = null;
    if(same) return;
    await applyLedger(allExp || [], allRep || [], { data: balRows, error: balError });
  }

  // 這個幣別的支出／還款套到畫面上。完整重新整理和「別人改了一筆、只更新那一筆」
  // 兩條路都走這裡，畫面怎麼畫只有一份。
  // 注意：這裡只有這個幣別的資料，不能放進 window.allGroupExpenses（那個名字代表
  // 「整個群組、所有幣別」，成員資料卡會拿它算跨幣別總額，沒有就會自己去抓完整的）。
  let ledgerExp = null, ledgerRep = null;
  async function applyLedger(allExp, allRep, balResult){
    const balRows = balResult.data, balError = balResult.error;
    ledgerExp = allExp;
    ledgerRep = allRep;

    const expenses = allExp.filter(e => e.currency === CURRENCY);
    const repayments = allRep.filter(r => r.currency === CURRENCY);

    cachedExpenses = expenses;
    cachedRepayments = repayments;
    window.cachedExpenses = cachedExpenses;
    window.cachedRepayments = cachedRepayments;

    // 即時同步（Realtime）觸發的重新整理跟頁面初始載入是各自獨立的兩條路徑，
    // 理論上不該同時發生，但偶爾會在 loadMembers() 還沒跑完、myMember
    // 還是 null 時就先被 Realtime callback 觸發——這裡的畫面渲染大量
    // 沒防呆直接讀 myMember.id，硬讀會直接整個 crash 掉。myMember 還沒
    // 準備好就先跳過這次渲染，之後 Realtime 或使用者操作還會再觸發一次。
    if(myMember){
      applyFiltersAndRenderBoth();
    }
    await renderBalances(expenses, repayments, { data: balRows, error: balError });
    renderSettleReminder(expenses, repayments);
    ["myBalance", "matrixScroll", "catCard", "spendChartWrap"].forEach(id => sbPlace.free(id));   // 開頁留的位子

    // 如果「往來紀錄」視窗目前開著（例如別人在同一時間新增/編輯了帳目），
    // 用最新資料重新畫一次，數字才不會停在剛打開當下那一刻的舊快照。
    const openPairEl = document.getElementById("matrixDetail");
    if(currentPairDetail && openPairEl && openPairEl.style.display === "block"){
      showPairDetail(currentPairDetail.debtorId, currentPairDetail.creditorId, expenses, repayments);
    }
  }

  // ---------- 固定支出：到期自動記錄 ----------
  // 下一期日期、這期金額、分攤怎麼算都在 shared-ui.js 的 sbRecur*，固定支出頁也用同一份。

  function renderRecurringAutoBanner(items){
    const banner = document.getElementById("recurringAutoBanner");
    if(!banner) return;
    const labelOf = expense => {
      const { title } = splitExpenseTitleAndNote(expense.description || "", expense.note || "");
      return title || expense.description || t("currency.expenseDetailFallback");
    };
    const closeBtn = `<button type="button" class="recurring-auto-banner-close" aria-label="${t("common.close")}">✕</button>`;
    if(items.length === 1){
      const { expense } = items[0];
      banner.innerHTML = `<div class="card recurring-auto-banner-item" data-expense-id="${expense.id}">
        <span class="recurring-auto-banner-text">${t("currency.recurringAutoBannerText", { title: escapeHtml(labelOf(expense)), amount: SYM + formatAmt(expense.amount) })}</span>
        <span class="recurring-auto-banner-actions">
          <button type="button" class="link-btn recurring-auto-banner-view" data-expense-id="${expense.id}">${t("currency.recurringAutoBannerViewBtn")}</button>
          ${closeBtn}
        </span>
      </div>`;
    } else if(items.length > 1){
      // 一次記了好幾筆就合成一張，點開再看每一筆，不要一張張疊滿畫面
      const total = items.reduce((sum, { expense }) => sum + Number(expense.amount || 0), 0);
      banner.innerHTML = `<div class="card recurring-auto-banner-item is-group">
        <span class="recurring-auto-banner-text">${t("currency.recurringAutoBannerMany", { n: items.length, amount: SYM + formatAmt(total) })}</span>
        <span class="recurring-auto-banner-actions">
          <button type="button" class="link-btn recurring-auto-banner-toggle" aria-expanded="false">${t("currency.recurringAutoBannerShow")}</button>
          ${closeBtn}
        </span>
        <ul class="recurring-auto-banner-list" hidden>${items.map(({ expense }) => `<li><button type="button" class="recurring-auto-banner-view" data-expense-id="${expense.id}"><span>${escapeHtml(labelOf(expense))}</span><b>${SYM + formatAmt(expense.amount)}</b><span aria-hidden="true">›</span></button></li>`).join("")}</ul>
      </div>`;
      const toggle = banner.querySelector(".recurring-auto-banner-toggle");
      const list = banner.querySelector(".recurring-auto-banner-list");
      toggle.addEventListener("click", () => {
        const open = list.hidden;
        list.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        toggle.textContent = t(open ? "currency.recurringAutoBannerHide" : "currency.recurringAutoBannerShow");
      });
    } else {
      banner.innerHTML = "";
    }

    banner.querySelectorAll(".recurring-auto-banner-view").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        const exp = cachedExpenses.find(e => e.id === btn.dataset.expenseId);
        markRecurSeen([btn.dataset.expenseId]);
        if(exp) showExpenseDebtDetail(exp);
      });
    });
    banner.querySelectorAll(".recurring-auto-banner-close").forEach(btn=>{
      btn.addEventListener("click", ()=>{ markRecurSeen(items.map(x => x.expense.id)); btn.closest(".recurring-auto-banner-item").remove(); });
    });
  }

  // 固定支出由資料庫每天 00:05 自己記（scripts/2026-12-recurring-daily.sql，v1073），沒人打開 App 也會記。
  // 開頁時再請資料庫補一次：今天剛設好的、或排程剛好沒跑到的。每一期只會記一筆，重複呼叫沒關係。
  async function recordDueRecurring(){
    if(!myMember || !myMember.group_id) return;
    const { data, error } = await sb.rpc("record_due_recurring");
    if(error){ console.warn("固定支出補記失敗：", error); }
    else if(data && data.length) await refreshExpenses();
    showRecurringAutoBanner();
  }
  // 最近三天自動記的、跟我有關的，在最上面提醒一次；按掉或看過就不再出現
  const RECUR_SEEN = "sb-recur-seen";
  const recurSeen = () => { try { return JSON.parse(localStorage.getItem(RECUR_SEEN) || "[]"); } catch(e){ return []; } };
  function markRecurSeen(ids){ try { localStorage.setItem(RECUR_SEEN, JSON.stringify([...new Set(recurSeen().concat(ids))].slice(-60))); } catch(e){} }
  function showRecurringAutoBanner(){
    const seen = recurSeen(), since = Date.now() - 3 * 86400000, me = myMember.id;
    renderRecurringAutoBanner((cachedExpenses || []).filter(e => isRecurringGeneratedStr(e.note) && new Date(e.created_at).getTime() > since && !seen.includes(e.id)
      && [].concat(e.payers || [], e.shares || []).some(x => x.member_id === me)).map(expense => ({ expense })));
  }

  // ---------- 即時同步：別人新增/編輯/刪除支出或還款時，自動重新整理 ----------
  // 需要先在 Supabase 後台的 Database > Replication 把 expenses、repayments
  // 這兩張表加進 supabase_realtime publication，這段程式碼才收得到變動通知。
  let realtimeSubscribed = false;
  function subscribeRealtime(){
    if(realtimeSubscribed) return;
    realtimeSubscribed = true;

    // 別人改了帳：不再整包重抓全部歷史帳目，而是把收到的那幾筆直接改進手上的清單，
    // 只重抓一次餘額（一個小查詢）。0.4 秒內來的多筆一起處理。收到的資料不完整、
    // 或手上還沒有清單時，退回原本的完整重新整理。
    let refreshTimer = null;
    const pendingChanges = [];
    const byDateDesc = (dateKey) => (a, b) =>
      String(b[dateKey] || "").localeCompare(String(a[dateKey] || "")) || String(b.created_at || "").localeCompare(String(a.created_at || ""));
    function scheduleRefresh(table, payload){
      pendingChanges.push({ table, payload });
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(applyPendingChanges, 400);
    }
    async function applyPendingChanges(){
      const batch = pendingChanges.splice(0);
      if(!batch.length) return;
      if(!Array.isArray(ledgerExp) || !Array.isArray(ledgerRep)) return refreshExpenses();
      const lists = { expenses: ledgerExp.slice(), repayments: ledgerRep.slice() };
      for(const { table, payload } of batch){
        const list = lists[table];
        if(!list) return refreshExpenses();
        if(payload.eventType === "DELETE"){
          const id = payload.old && payload.old.id;
          if(!id) return refreshExpenses();
          const i = list.findIndex(r => r.id === id);
          if(i >= 0) list.splice(i, 1);
        } else {
          const row = payload.new;
          if(!row || !row.id || row.group_id !== myMember.group_id) return refreshExpenses();
          if(row.currency !== CURRENCY){
            // 改成別的幣別了：從這個幣別的清單拿掉
            const j = list.findIndex(r => r.id === row.id);
            if(j >= 0) list.splice(j, 1);
            continue;
          }
          if(row.amount != null) row.amount = Number(row.amount);
          const i = list.findIndex(r => r.id === row.id);
          if(i >= 0) list[i] = row; else list.push(row);
        }
      }
      lists.expenses.sort(byDateDesc("expense_date"));
      lists.repayments.sort(byDateDesc("payment_date"));
      const bal = await sb.rpc("member_balances", { p_since: null });
      if(bal.error) return refreshExpenses();
      window.__sbBalRows = { at: Date.now(), rows: bal.data || [] };
      await applyLedger(lists.expenses, lists.repayments, bal);
    }
    window.__sbApplyRealtime = (table, payload) => scheduleRefresh(table, payload);

    // filter 一定要帶 group_id，不然即時同步會把「所有群組」的異動都廣播過來，
    // 雖然畫面上會被 splitbillNotifParams() 擋掉不顯示，但資料還是會傳到瀏覽器裡，
    // 等於別的群組的支出內容在網路層/記憶體裡洩漏出來，不是真的隔離。
    // 幣別的篩選改成在收到資料後自己判斷（Realtime 的 filter 一次只能帶一個欄位）。
    sb.channel("splitbill-" + CURRENCY)
      .on("postgres_changes", { event: "*", schema: "public", table: "expenses", filter: `group_id=eq.${myMember.group_id}` }, (payload)=>{
        const row = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old;
        const sameCurrency = !row || row.currency === CURRENCY;
        // 別的幣別的不管；但「從這個幣別改成別的幣別」的修改要收，才能把它從這頁拿掉
        if(!sameCurrency && payload.eventType !== "UPDATE") return;
        if(sameCurrency) notifyRelevantChange("expenses", payload);
        scheduleRefresh("expenses", payload);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "repayments", filter: `group_id=eq.${myMember.group_id}` }, (payload)=>{
        const row = (payload.new && Object.keys(payload.new).length) ? payload.new : payload.old;
        const sameCurrency = !row || row.currency === CURRENCY;
        // 別的幣別的不管；但「從這個幣別改成別的幣別」的修改要收，才能把它從這頁拿掉
        if(!sameCurrency && payload.eventType !== "UPDATE") return;
        if(sameCurrency) notifyRelevantChange("repayments", payload);
        scheduleRefresh("repayments", payload);
      })
      .subscribe();
  }

  // ---------- 多選型下拉式選單狀態與元件 (Multi-Select Dropdown Component) ----------
  const multiSelectStates = {
    filterCategoryDropdown: []
  };
  // 篩選「誰」：選幾個人都可以（其中一個符合就算）。any＝有份的都算；paid＝他付的（付了支出、還了錢）；
  // owes＝要他付的（分到支出、收到還款）
  const filterWho = { ids: new Set(), role: "any" };
  const whoHit = (paidIds, oweIds) => !filterWho.ids.size || (filterWho.role === "paid" ? paidIds : filterWho.role === "owes" ? oweIds : paidIds.concat(oweIds)).some(id => filterWho.ids.has(id));
  function renderFilterWho(){
    const box = document.getElementById("filterWho");
    if(!box) return;
    const me = myMember && myMember.id, people = (cachedFilterMembers || []).slice().sort((a, b) => (b.id === me) - (a.id === me));
    box.innerHTML = `<div class="af-pills">${people.map(m => { const on = filterWho.ids.has(m.id); return `<button type="button" class="af-pill${on ? " on" : ""}" data-who="${escapeHtml(m.id)}" aria-pressed="${on}">${renderAvatarHTML(m, "avatar-xs")}<span>${escapeHtml(m.id === me ? t("dash.me") : m.name)}</span></button>`; }).join("")}</div>`
      + (filterWho.ids.size ? `<div class="af-tg filter-role" role="group" aria-label="${escapeHtml(t("currency.whoFilterLabel"))}">${[["any", "currency.whoAny"], ["paid", "currency.whoPaid"], ["owes", "currency.whoOwes"]].map(([k, l]) => `<button type="button" data-role="${k}" class="${filterWho.role === k ? "on" : ""}" aria-pressed="${filterWho.role === k}">${escapeHtml(t(l))}</button>`).join("")}</div>` : "");
  }
  document.getElementById("filterWho")?.addEventListener("click", ev => {
    const b = ev.target.closest("button");
    if(!b) return;
    if(b.dataset.who){ const id = b.dataset.who; if(filterWho.ids.has(id)) filterWho.ids.delete(id); else filterWho.ids.add(id); if(!filterWho.ids.size) filterWho.role = "any"; }
    else if(b.dataset.role) filterWho.role = b.dataset.role;
    const key = b.dataset.who ? `[data-who="${b.dataset.who}"]` : `[data-role="${b.dataset.role}"]`;
    renderFilterWho();
    const again = document.querySelector("#filterWho " + key);
    if(again) again.focus({ preventScroll: true });
    applyFiltersAndRenderBoth();
  });

  let cachedFilterMembers = [];

  function setupMultiSelectDropdown({ containerId, defaultLabel, options, onChange }){
    const container = document.getElementById(containerId);
    if(!container) return;

    if(!multiSelectStates[containerId]){
      multiSelectStates[containerId] = [];
    }

    function renderUI(){
      const selected = multiSelectStates[containerId] || [];
      let summaryText = defaultLabel || t("currency.filterAllDefault");
      let badgeHtml = "";

      if(selected.length > 0){
        const selectedItems = options.filter(o => selected.includes(o.value));
        if(selectedItems.length === 1){
          summaryText = selectedItems[0].shortLabel || selectedItems[0].label;
        } else if(selectedItems.length === 2){
          summaryText = `${selectedItems[0].shortLabel || selectedItems[0].label}、${selectedItems[1].shortLabel || selectedItems[1].label}`;
        } else if(selectedItems.length > 2){
          summaryText = t("currency.andNMore", {label: selectedItems[0].shortLabel || selectedItems[0].label, count: selectedItems.length});
        }
        badgeHtml = `<span class="sb-ms-count-badge">${selected.length}</span>`;
      }

      const isOpen = container.classList.contains("open");

      container.innerHTML = `
        <button type="button" class="sb-ms-trigger ${selected.length ? 'has-selection' : ''}">
          <span class="sb-ms-trigger-text">${escapeHtml(summaryText)}</span>
          <div class="sb-ms-trigger-right">
            ${badgeHtml}
            <span class="sb-ms-caret">▾</span>
          </div>
        </button>
        <div class="sb-ms-popover ${isOpen ? 'show' : ''}">
          <div class="sb-ms-header">
            <button type="button" class="sb-ms-action-btn select-all-btn">${t("summary.selectAll")}</button>
            <span class="sb-ms-header-sep">|</span>
            <button type="button" class="sb-ms-action-btn clear-all-btn">${t("common.clear")}</button>
          </div>
          <div class="sb-ms-list">
            ${options.map(opt => {
              const isChecked = selected.includes(opt.value);
              return `
                <label class="sb-ms-item ${isChecked ? 'checked' : ''}">
                  <input type="checkbox" value="${opt.value}" ${isChecked ? 'checked' : ''}>
                  <div class="sb-ms-item-content">
                    ${opt.iconHtml || ''}
                    <span class="sb-ms-item-label">${escapeHtml(opt.label)}</span>
                  </div>
                </label>
              `;
            }).join("")}
          </div>
        </div>
      `;

      // 綁定事件
      const trigger = container.querySelector(".sb-ms-trigger");
      const popover = container.querySelector(".sb-ms-popover");

      trigger.addEventListener("click", (e)=>{
        e.stopPropagation();
        // 關閉其他開啟中的多選下拉選單
        document.querySelectorAll(".sb-multi-select.open").forEach(ms => {
          if(ms !== container){
            ms.classList.remove("open");
            const p = ms.querySelector(".sb-ms-popover");
            if(p) p.classList.remove("show");
          }
        });

        const willOpen = !container.classList.contains("open");
        container.classList.toggle("open", willOpen);
        if(popover) popover.classList.toggle("show", willOpen);
      });

      popover.addEventListener("click", (e)=>{
        e.stopPropagation();
      });

      const selectAllBtn = popover.querySelector(".select-all-btn");
      if(selectAllBtn){
        selectAllBtn.addEventListener("click", ()=>{
          multiSelectStates[containerId] = options.map(o => o.value);
          renderUI();
          if(onChange) onChange(multiSelectStates[containerId]);
        });
      }

      const clearAllBtn = popover.querySelector(".clear-all-btn");
      if(clearAllBtn){
        clearAllBtn.addEventListener("click", ()=>{
          multiSelectStates[containerId] = [];
          renderUI();
          if(onChange) onChange(multiSelectStates[containerId]);
        });
      }

      popover.querySelectorAll(".sb-ms-item input").forEach(inp => {
        inp.addEventListener("change", ()=>{
          const val = inp.value;
          if(inp.checked){
            if(!multiSelectStates[containerId].includes(val)){
              multiSelectStates[containerId].push(val);
            }
          } else {
            multiSelectStates[containerId] = multiSelectStates[containerId].filter(v => v !== val);
          }
          renderUI();
          if(onChange) onChange(multiSelectStates[containerId]);
        });
      });
    }

    renderUI();
  }

  // 全域點擊關閉所有 multi-select popover
  document.addEventListener("click", (e)=>{
    if(!e.target.closest(".sb-multi-select")){
      document.querySelectorAll(".sb-multi-select.open").forEach(ms => {
        ms.classList.remove("open");
        const p = ms.querySelector(".sb-ms-popover");
        if(p) p.classList.remove("show");
      });
    }
  });

  function initFilterMultiSelects(rows){
    if(rows) cachedFilterMembers = rows;
    // shortLabel 以前用 .slice(0, 2) 硬切前兩個字，中文類別名稱大多剛好
    //兩三個字還看得懂，但日文/英文名稱一截就變成不成意義的字根（例如
    // 「レンタカー」被切成「レン」）。這裡的收合按鈕本來就有 CSS
    // text-overflow:ellipsis，直接用完整名稱、交給 CSS 處理真正超出寬度
    // 的情況就好，不用自己再手動截字串。
    const categoryOptions = Object.keys(CATEGORY_MAP || {}).filter(k => k !== "xcur").map(k => ({
      value: k,
      label: CATEGORY_MAP[k].name,
      shortLabel: CATEGORY_MAP[k].name
    }));

    setupMultiSelectDropdown({
      containerId: "filterCategoryDropdown",
      defaultLabel: t("currency.filterAllCategories"),
      options: categoryOptions,
      onChange: () => {
        applyFiltersAndRenderHistory();
      }
    });

    renderFilterWho();
  }

  function getEffectiveFrom(){
    const fromEl = document.getElementById("filterFrom");
    return fromEl ? fromEl.value : "";
  }

  function highlightSearchMatch(text, query){
    if(!text) return "";
    const safe = escapeHtml(String(text));
    if(!query || !query.trim()) return safe;
    const q = query.trim();
    const escapedQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp(`(${escapedQ})`, 'gi');
    return safe.replace(reg, '<mark class="sb-search-match">$1</mark>');
  }

  let liveSearchKeyword = "";
  const activeMultiFilters = new Set();
  let filterMinAmountVal = null;
  let filterMaxAmountVal = null;

  function passesFilter(e){
    const from = getEffectiveFrom();
    const toEl = document.getElementById("filterTo");
    const to = toEl ? toEl.value : "";
    const kwEl = document.getElementById("filterKeyword");
    const keyword = kwEl ? kwEl.value.trim().toLowerCase() : "";

    const selectedCats = multiSelectStates.filterCategoryDropdown || [];

    if(from && e.expense_date < from) return false;
    if(to && e.expense_date > to) return false;

    // 全文檢索（包含：說明、備註、金額、付款人、分攤人）
    const searchTarget = [
      e.description || "",
      e.note || "",
      String(e.amount || ""),
      (e.payers || []).map(p => memberById[p.member_id] || "").join(" "),
      (e.shares || []).map(s => (memberById[s.member_id] || "") + " " + (s.own || []).map(o => o.name).join(" ")).join(" "),
      ((window.__sbComments || {})[e.id] || []).map(c => (memberById[c.member_id] || "") + " " + c.content).join(" ")
    ].join(" ").toLowerCase();

    if(keyword && !searchTarget.includes(keyword)) return false;
    if(liveSearchKeyword && !searchTarget.includes(liveSearchKeyword)) return false;

    // 類別多選篩選
    if(selectedCats.length > 0){
      const catMeta = (window.getCategoryMeta && window.getCategoryMeta(e.description, e.note, e.category)) || { type: "general" };
      if(!selectedCats.includes(catMeta.type)) return false;
    }

    if(!whoHit((e.payers || []).map(p => p.member_id), (e.shares || []).map(s => s.member_id))) return false;

    // 🎛️ 多維度快捷篩選 (Multi-dimensional Quick Filters)
    const myId = myMember && myMember.id;
    if(activeMultiFilters.has("involved") && myId){
      if(!(e.shares || []).some(s => s.member_id === myId)) return false;
    }
    if(activeMultiFilters.has("payer_me") && myId){
      if(!(e.payers || []).some(p => p.member_id === myId)) return false;
    }
    if(activeMultiFilters.has("addons")){
      const hasAddons = (e.shares || []).some(s => s.own || /自付/.test(s.calc || "")) || Boolean(
        (e.description && (e.description.includes("自付") || e.description.includes("加點") || e.description.includes("共同品項") || e.description.includes("<!--AI_RECEIPT_DATA:"))) ||
        (e.note && (e.note.includes("自付") || e.note.includes("加點") || e.note.includes("共同品項")))
      );
      if(!hasAddons) return false;
    }
    if(activeMultiFilters.has("recurring")){
      if(!(isRecurringGeneratedStr(e.description) || isRecurringGeneratedStr(e.note))) return false;
    }
    if(activeMultiFilters.has("asking") && !expenseHasOpenQuestion(e.id)) return false;

    // 💰 金額區間篩選
    const amt = Number(e.amount) || 0;
    if(filterMinAmountVal !== null && !isNaN(filterMinAmountVal) && amt < filterMinAmountVal) return false;
    if(filterMaxAmountVal !== null && !isNaN(filterMaxAmountVal) && amt > filterMaxAmountVal) return false;

    return true;
  }

  function passesRepayFilter(r){
    const from = getEffectiveFrom();
    const toEl = document.getElementById("filterTo");
    const to = toEl ? toEl.value : "";
    const kwEl = document.getElementById("filterKeyword");
    const keyword = kwEl ? kwEl.value.trim().toLowerCase() : "";

    if(from && r.payment_date < from) return false;
    if(to && r.payment_date > to) return false;

    const searchTarget = [
      r.note || "",
      String(r.amount || ""),
      memberById[r.from_member] || "",
      memberById[r.to_member] || ""
    ].join(" ").toLowerCase();

    if(keyword && !searchTarget.includes(keyword)) return false;
    if(liveSearchKeyword && !searchTarget.includes(liveSearchKeyword)) return false;
    if(!whoHit([r.from_member], [r.to_member])) return false;

    const myId = myMember && myMember.id;
    if(activeMultiFilters.has("involved") && myId){
      if(r.from_member !== myId && r.to_member !== myId) return false;
    }
    if(activeMultiFilters.has("payer_me") && myId){
      if(r.from_member !== myId) return false;
    }

    const amt = Number(r.amount) || 0;
    if(filterMinAmountVal !== null && !isNaN(filterMinAmountVal) && amt < filterMinAmountVal) return false;
    if(filterMaxAmountVal !== null && !isNaN(filterMaxAmountVal) && amt > filterMaxAmountVal) return false;

    return true;
  }

  function updateHistoryFilterStats(filteredItems, isExp){
    let activeFilterCount = 0;
    const fromEl = document.getElementById("filterFrom");
    if(fromEl && fromEl.value) activeFilterCount++;
    const toEl = document.getElementById("filterTo");
    if(toEl && toEl.value) activeFilterCount++;
    const kwEl = document.getElementById("filterKeyword");
    if(kwEl && kwEl.value.trim()) activeFilterCount++;
    if(liveSearchKeyword) activeFilterCount++;
    if(activeMultiFilters.size > 0) activeFilterCount += activeMultiFilters.size;
    if(filterMinAmountVal !== null || filterMaxAmountVal !== null) activeFilterCount++;

    if(filterWho.ids.size) activeFilterCount++;
    Object.values(multiSelectStates).forEach(arr => {
      if(arr && arr.length) activeFilterCount += arr.length;
    });

    const badge = document.getElementById("filterCountBadge");
    if(badge){
      if(activeFilterCount > 0){
        badge.textContent = activeFilterCount;
        badge.classList.remove("hidden");
      } else {
        badge.classList.add("hidden");
      }
    }

    // 「找到幾筆」那行改由 renderTimeline() 寫（它才知道目前是全部、支出還是還款）
    histFilterCount = activeFilterCount;
  }
  let histFilterCount = 0;

  function applyFiltersAndRenderHistory(){
    const filtered = cachedExpenses.filter(passesFilter);
    updateHistoryFilterStats(filtered, true);
    renderHistory(filtered);
  }
  function applyFiltersAndRenderRepayments(){
    const filtered = cachedRepayments.filter(passesRepayFilter);
    updateHistoryFilterStats(filtered, false);
    renderRepaymentHistory(filtered);
  }

  ["filterFrom","filterTo","filterKeyword"].forEach(id=>{
    const el = document.getElementById(id);
    if(el){
      el.addEventListener("input", ()=>{
        applyFiltersAndRenderBoth();
      });
    }
  });

  // 金額區間輸入
  const minAmtInp = document.getElementById("filterMinAmount");
  const maxAmtInp = document.getElementById("filterMaxAmount");
  if(minAmtInp){
    minAmtInp.addEventListener("input", ()=>{
      filterMinAmountVal = minAmtInp.value ? Number(minAmtInp.value) : null;
      document.querySelectorAll("#filterAmtPresets .amt-preset-btn").forEach(b => b.classList.toggle("active", b.dataset.range === "all" && !minAmtInp.value && !maxAmtInp.value));
      applyFiltersAndRenderBoth();
    });
  }
  if(maxAmtInp){
    maxAmtInp.addEventListener("input", ()=>{
      filterMaxAmountVal = maxAmtInp.value ? Number(maxAmtInp.value) : null;
      document.querySelectorAll("#filterAmtPresets .amt-preset-btn").forEach(b => b.classList.toggle("active", b.dataset.range === "all" && !minAmtInp.value && !maxAmtInp.value));
      applyFiltersAndRenderBoth();
    });
  }

  // 金額快捷級距按鈕
  document.querySelectorAll("#filterAmtPresets .amt-preset-btn").forEach(btn => {
    btn.addEventListener("click", ()=>{
      document.querySelectorAll("#filterAmtPresets .amt-preset-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      const range = btn.dataset.range;
      if(range === "all"){
        filterMinAmountVal = null;
        filterMaxAmountVal = null;
        if(minAmtInp) minAmtInp.value = "";
        if(maxAmtInp) maxAmtInp.value = "";
      } else if(range === "small"){
        filterMinAmountVal = null;
        filterMaxAmountVal = 500;
        if(minAmtInp) minAmtInp.value = "";
        if(maxAmtInp) maxAmtInp.value = "500";
      } else if(range === "medium"){
        filterMinAmountVal = 500;
        filterMaxAmountVal = 2000;
        if(minAmtInp) minAmtInp.value = "500";
        if(maxAmtInp) maxAmtInp.value = "2000";
      } else if(range === "large"){
        filterMinAmountVal = 2000;
        filterMaxAmountVal = null;
        if(minAmtInp) minAmtInp.value = "2000";
        if(maxAmtInp) maxAmtInp.value = "";
      }
      applyFiltersAndRenderBoth();
    });
  });

  // 兩邊清單都要重算，但共用的統計列文字最後會被「後執行的那個函式」蓋
  // 過去——所以統一由這個函式決定順序，讓目前看得到的那個 tab 排在最後
  // 執行，畫面上的統計列文字才會跟目前顯示的清單一致。
  function applyFiltersAndRenderBoth(){
    applyFiltersAndRenderHistory();
    applyFiltersAndRenderRepayments();
  }

  // 🎛️ 多維度快捷 Chips 事件綁定（常駐區的「與我相關」+ 進階篩選區的其餘 Chips）
  // 一定要限定 [data-quick] 才綁——「🔍 篩選」「📷 收據牆」這幾顆按鈕純粹是外觀
  // 借用同一顆 .multi-chip 樣式，本身不是快捷篩選 chip，之前沒加這個限定條件，
  // 點「🔍 篩選」開進階篩選視窗時會被這裡誤判成「切換一個 data-quick 是
  // undefined 的篩選」，把它也算進 activeMultiFilters 裡，篩選數量 / 結果統計列
  // 因此無緣無故顯示「已篩選」，即使使用者根本沒設定任何條件。
  document.querySelectorAll(".multi-chip[data-quick]").forEach(chip => {
    chip.addEventListener("click", ()=>{
      const quick = chip.dataset.quick;
      if(activeMultiFilters.has(quick)){
        activeMultiFilters.delete(quick);
        chip.classList.remove("active");
      } else {
        activeMultiFilters.add(quick);
        chip.classList.add("active");
      }
      applyFiltersAndRenderBoth();
    });
  });

  // 即時搜尋與分類 Chips 事件綁定
  const liveSearchInp = document.getElementById("historyLiveSearch");
  const liveSearchClear = document.getElementById("historyLiveSearchClear");
  if(liveSearchInp){
    // 加防抖動：紀錄一多，每打一個字就整批重新過濾、重畫列表會感覺到卡，
    // 停手 200ms 後才真的重新整理，打字當下只是單純的輸入框反應。
    let liveSearchDebounceTimer = null;
    liveSearchInp.addEventListener("input", ()=>{
      liveSearchKeyword = liveSearchInp.value.trim().toLowerCase();
      if(liveSearchClear) liveSearchClear.classList.toggle("hidden", !liveSearchKeyword);
      clearTimeout(liveSearchDebounceTimer);
      liveSearchDebounceTimer = setTimeout(()=>{ applyFiltersAndRenderBoth(); }, 200);
    });
  }
  if(liveSearchClear){
    liveSearchClear.addEventListener("click", ()=>{
      if(liveSearchInp) liveSearchInp.value = "";
      liveSearchKeyword = "";
      liveSearchClear.classList.add("hidden");
      applyFiltersAndRenderBoth();
    });
  }
  function resetAllHistoryFilters(){
    document.getElementById("filterFrom").value = "";
    document.getElementById("filterTo").value = "";
    document.getElementById("filterKeyword").value = "";
    if(liveSearchInp) liveSearchInp.value = "";
    if(liveSearchClear) liveSearchClear.classList.add("hidden");
    liveSearchKeyword = "";
    activeMultiFilters.clear();
    filterMinAmountVal = null;
    filterMaxAmountVal = null;
    if(minAmtInp) minAmtInp.value = "";
    if(maxAmtInp) maxAmtInp.value = "";
    document.querySelectorAll("#filterAmtPresets .amt-preset-btn").forEach(c => c.classList.toggle("active", c.dataset.range === "all"));
    document.querySelectorAll(".multi-chip").forEach(c => c.classList.remove("active"));
    Object.keys(multiSelectStates).forEach(k => {
      multiSelectStates[k] = [];
    });
    filterWho.ids.clear(); filterWho.role = "any";
    initFilterMultiSelects();
    applyFiltersAndRenderBoth();
  }

  const filterClearBtn = document.getElementById("filterClearBtn");
  if(filterClearBtn) filterClearBtn.addEventListener("click", resetAllHistoryFilters);

  const statsResetBtn = document.getElementById("historyStatsResetBtn");
  if(statsResetBtn) statsResetBtn.addEventListener("click", resetAllHistoryFilters);

  // ---------- 紀錄：全部・支出・還款（同一條時間軸） ----------
  // type："all" | "expense" | "repay"。篩選視窗只露出跟目前種類有關的欄位。
  function switchHistoryTab(type){
    histKind = type === "expense" || type === "repay" ? type : "all";
    document.querySelectorAll(".hist-kind-btn").forEach(b => {
      const on = b.dataset.kind === histKind;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
    });
    const expFields = document.getElementById("filterExpenseFields");
    if(expFields) expFields.classList.toggle("hidden", histKind === "repay");
    queueTimeline();
  }
  document.querySelectorAll(".hist-kind-btn").forEach(btn => {
    btn.addEventListener("click", (e) => { e.preventDefault(); switchHistoryTab(btn.dataset.kind); });
  });
  const histKindGroup = document.querySelector(".hist-kind");
  if(histKindGroup){
    histKindGroup.setAttribute("aria-label", t("currency.histKindAria"));
    histKindGroup.addEventListener("keydown", (e) => {
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key)) return;
      const btns = [...histKindGroup.querySelectorAll(".hist-kind-btn")];
      let i = btns.findIndex(b => b.classList.contains("active"));
      i = e.key === "Home" ? 0 : e.key === "End" ? btns.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length;
      e.preventDefault();
      switchHistoryTab(btns[i].dataset.kind);
      btns[i].focus();
    });
  }

  // escapeHtml() / enhanceSelect() 移到全站共用的 shared-ui.js 了。
  // pie：沒帳、沒還款、沒收據這種「還沒開始」的空白頁換成派派（派派提醒關掉時照舊用圖示）
  function emptyStateHTML(icon, title, text, pie){
    const usePie = pie && typeof window.sbPieMascotSVG === "function" && (!window.sbNagMode || window.sbNagMode() !== "off");
    return `<div class="debt-empty-state${usePie ? " has-pie" : ""}">
      <div class="debt-empty-icon">${usePie ? window.sbPieMascotSVG(0, pie) : icon}</div>
      <div class="debt-empty-title">${title}</div>
      <div class="debt-empty-text">${text}</div>
    </div>`;
  }

  // ---------- 收據圖片總覽牆 ----------
  // 資料直接重用 cachedExpenses（已經是「目前這個幣別」的支出清單，且已按日期新到舊排序），
  // 不用另外打一次 API；縮圖網址是 receipts 這個私有 bucket 的簽名網址，一次簽 300 秒，
  // 開牆時才批次簽、簽過的存 receiptGallerySignedUrlCache 快取，避免縮圖跟燈箱重複簽兩次。
  const RECEIPT_GALLERY_PAGE_SIZE = 20;
  let receiptGalleryItems = [];
  let receiptGalleryShown = 0;
  let receiptGallerySignedUrlCache = {};

  function renderReceiptGalleryEmpty(){
    const grid = document.getElementById("receiptGalleryGrid");
    const loadMoreBtn = document.getElementById("receiptGalleryLoadMoreBtn");
    if(grid) grid.innerHTML = emptyStateHTML(sbIcon("camera"), t("currency.receiptGalleryEmpty"), t("currency.receiptGalleryEmptyDesc"), "sleep");
    if(loadMoreBtn) loadMoreBtn.classList.add("hidden");
  }

  async function loadReceiptGalleryPage(){
    const grid = document.getElementById("receiptGalleryGrid");
    const loadMoreBtn = document.getElementById("receiptGalleryLoadMoreBtn");
    if(!grid) return;
    const batch = receiptGalleryItems.slice(receiptGalleryShown, receiptGalleryShown + RECEIPT_GALLERY_PAGE_SIZE);
    if(!batch.length) return;

    batch.forEach(e => {
      const thumb = document.createElement("div");
      thumb.className = "receipt-gallery-thumb";
      thumb.dataset.expenseId = e.id;
      thumb.innerHTML = `<span class="receipt-gallery-thumb-loading"><span class="sb-ico" style="--ico:var(--ico-clock)" aria-hidden="true"></span></span>`;
      thumb.addEventListener("click", () => openReceiptLightbox(e.id));
      grid.appendChild(thumb);
    });
    receiptGalleryShown += batch.length;
    if(loadMoreBtn){
      if(receiptGalleryShown < receiptGalleryItems.length) loadMoreBtn.classList.remove("hidden");
      else loadMoreBtn.classList.add("hidden");
    }

    await Promise.all(batch.map(async e => {
      const thumb = grid.querySelector(`.receipt-gallery-thumb[data-expense-id="${e.id}"]`);
      try {
        let signedUrl = receiptGallerySignedUrlCache[e.id];
        if(!signedUrl){
          const { data, error } = await sb.storage.from("receipts").createSignedUrl(e.receipt_image_path, 300);
          if(error || !data || !data.signedUrl) throw error || new Error("receipt image not found");
          signedUrl = data.signedUrl;
          receiptGallerySignedUrlCache[e.id] = signedUrl;
        }
        if(thumb){
          const { title } = splitExpenseTitleAndNote(e.description || "", e.note || "");
          thumb.innerHTML = `<img src="${signedUrl}" alt="${escapeHtml(title || e.description || "")}"><div class="receipt-gallery-thumb-amt">${SYM}${formatAmt(e.amount)}</div>`;
        }
      } catch(err){
        console.error("載入收據縮圖失敗：", err);
        if(thumb) thumb.innerHTML = `<span class="receipt-gallery-thumb-loading" style="animation:none;opacity:.35;"><span class="sb-ico" style="--ico:var(--ico-ban)" aria-hidden="true"></span></span>`;
      }
    }));
  }

  function openReceiptGallery(){
    const modal = document.getElementById("receiptGalleryModal");
    const grid = document.getElementById("receiptGalleryGrid");
    if(!modal || !grid) return;
    grid.innerHTML = "";
    receiptGalleryShown = 0;
    receiptGalleryItems = cachedExpenses.filter(e => e.receipt_image_path);
    modal.classList.add("show");
    if(!receiptGalleryItems.length){
      renderReceiptGalleryEmpty();
      return;
    }
    loadReceiptGalleryPage();
  }

  // 共用的收據燈箱——收據牆縮圖、AI 拆單編輯看板的「查看收據原圖」都走這裡，
  // 兩個地方點開收據照片的體驗（原地放大看、不是跳新分頁）才會一致。
  // onView 沒給的話（例如從 AI 拆單編輯看板開的，本來就已經在編輯這筆帳了，
  // 沒有「查看支出明細」的必要）就把那顆按鈕藏起來。
  window.showReceiptLightbox = function({ imgUrl, title, meta, onView }){
    const modal = document.getElementById("receiptLightboxModal");
    const img = document.getElementById("receiptLightboxImg");
    const descEl = document.getElementById("receiptLightboxDesc");
    const metaEl = document.getElementById("receiptLightboxMeta");
    const viewBtn = document.getElementById("receiptLightboxViewBtn");
    if(!modal || !img) return;
    img.src = imgUrl || "";
    if(descEl) descEl.textContent = title || "";
    if(metaEl) metaEl.textContent = meta || "";
    if(viewBtn){
      if(typeof onView === "function"){
        viewBtn.classList.remove("hidden");
        viewBtn.onclick = () => { modal.classList.remove("show"); onView(); };
      } else {
        viewBtn.classList.add("hidden");
        viewBtn.onclick = null;
      }
    }
    modal.classList.add("show");
  };

  function openReceiptLightbox(expenseId){
    const e = cachedExpenses.find(x => x.id === expenseId);
    if(!e) return;
    const { title } = splitExpenseTitleAndNote(e.description || "", e.note || "");
    window.showReceiptLightbox({
      imgUrl: receiptGallerySignedUrlCache[e.id] || "",
      title: title || e.description || t("currency.expenseDetailFallback"),
      meta: `${e.expense_date || ""}　${SYM}${formatAmt(e.amount)}`,
      onView: () => {
        const galleryModal = document.getElementById("receiptGalleryModal");
        if(galleryModal) galleryModal.classList.remove("show");
        showExpenseDebtDetail(e);
      }
    });
  }

  const receiptGalleryOpenBtn = document.getElementById("receiptGalleryOpenBtn");
  const receiptGalleryModal = document.getElementById("receiptGalleryModal");
  const receiptGalleryCloseBtn = document.getElementById("receiptGalleryCloseBtn");
  const receiptGalleryLoadMoreBtn = document.getElementById("receiptGalleryLoadMoreBtn");
  const receiptLightboxModal = document.getElementById("receiptLightboxModal");
  const receiptLightboxCloseBtn = document.getElementById("receiptLightboxCloseBtn");
  if(receiptGalleryOpenBtn){
    receiptGalleryOpenBtn.addEventListener("click", () => {
      const fm = document.getElementById("historyFilterModal");
      if(fm) fm.classList.remove("show");
      openReceiptGallery();
    });
  }
  if(receiptGalleryCloseBtn && receiptGalleryModal){
    receiptGalleryCloseBtn.addEventListener("click", ()=> receiptGalleryModal.classList.remove("show"));
  }
  if(receiptGalleryLoadMoreBtn){
    receiptGalleryLoadMoreBtn.addEventListener("click", loadReceiptGalleryPage);
  }
  if(receiptLightboxCloseBtn && receiptLightboxModal){
    receiptLightboxCloseBtn.addEventListener("click", ()=> receiptLightboxModal.classList.remove("show"));
  }

  // 誰能編輯／刪除：改成「這筆帳的債務關係人」都能動，不再限定當初新增的人。
  // 支出：付款人或分攤人都算；還款：付錢方或收錢方都算。
  function isExpenseParty(e, userId){
    return (e.payers || []).some(p => p.member_id === userId) || (e.shares || []).some(s => s.member_id === userId);
  }
  function isRepaymentParty(r, userId){
    return r.from_member === userId || r.to_member === userId;
  }
  function formatTime(createdAt, entryDate){
    if(!createdAt) return "";
    const d = new Date(createdAt);
    if(isNaN(d.getTime())) return "";
    // 只有「記錄當下的日期」跟「這筆款項的日期」是同一天，才顯示時間
    // （例如補記昨天的支出，就只顯示日期；記錄當下這筆的話，時間會永久保留，
    // 不會因為之後過了幾天再回來看就不見）。
    const createdDate = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    if(entryDate !== createdDate) return "";
    return d.toLocaleTimeString("zh-TW", { hour:"2-digit", minute:"2-digit", hour12:false });
  }

  // ---------- 跨幣別轉移輔助函式 ----------
  function generateUUID(){
    if(typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"){
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      const v = c === "x" ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  function isXcurStr(str){
    return Boolean(str && String(str).includes("xcur"));
  }

  // 跨幣別轉移的識別碼統一用 [xcur:UUID] 這種標記塞進 description/note 裡
  // （見下面產生轉入紀錄那段），這裡從文字裡把它撈出來；舊資料可能是沒有
  // 中括號、直接裸露 UUID 或 xcur_ 開頭的舊格式，所以還是留著備援比對。
  function extractXcurId(str){
    if(!str) return null;
    const bracketMatch = String(str).match(/\[xcur[:_]([^\]]+)\]/i);
    if(bracketMatch) return bracketMatch[1];
    const uuidMatch = String(str).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if(uuidMatch) return uuidMatch[0];
    const legacyMatch = String(str).match(/xcur_[a-zA-Z0-9_-]+/);
    return legacyMatch ? legacyMatch[0] : null;
  }

  // 固定支出自動產生的那一筆，用 [recurring:範本id] 這種標記塞進 description/note
  // 裡（資料庫的 _sb_record_due 寫的），跟 xcur 是同一套「隱藏標記」做法——
  // 標記本身會被 splitExpenseTitleAndNote() 從顯示用的標題/備註裡拿掉，編輯存檔時
  // 又會自動黏回新的 description 後面，所以編輯這筆帳不會不小心弄丟這個標記。
  function isRecurringGeneratedStr(str){
    return Boolean(str && String(str).includes("[recurring:"));
  }
  function extractRecurringTemplateId(str){
    if(!str) return null;
    const m = String(str).match(/\[recurring:([^\]]+)\]/i);
    return m ? m[1] : null;
  }

  // noName：項目名稱是空的時候要寫什麼（還款的備註沒有就是沒有，不能寫成「支出項目」）
  function splitExpenseTitleAndNote(fullDesc, explicitNote, noName = t("summary.notifExpenseItemFallback")){
    const metaMatches = [];
    const extractMeta = (s) => {
      if(!s) return "";
      return String(s)
        .replace(/<!--[\s\S]*?-->/gi, (m) => { metaMatches.push(m); return ""; })
        .replace(/AI_RECEIPT_DATA:[\s\S]*/gi, "")
        .replace(/\s*\[xcur[:_][^\]]+\]/gi, (m) => { metaMatches.push(m.trim()); return ""; })
        .replace(/\s*\[recurring:[^\]]+\]/gi, (m) => { metaMatches.push(m.trim()); return ""; })
        .trim();
    };

    let cleanedDesc = extractMeta(fullDesc);
    let cleanedExplicitNote = extractMeta(explicitNote);

    let title = "";
    let note = "";

    if(cleanedExplicitNote){
      title = cleanedDesc.replace(/\(AI自動拆單\)/g, "").trim() || noName;
      note = cleanedExplicitNote;
    } else {
      const lines = cleanedDesc.split("\n").map(l => l.trim()).filter(Boolean);
      let firstLine = lines[0] || "";
      let noteLines = lines.slice(1);

      // 針對舊版跨幣別格式特殊處理："日幣債務轉入 (¥5,987 匯率 0.199893)"
      const xcurMatch = firstLine.match(/^(.*債務轉入)\s*\(([^\)]+)\)$/);
      if(xcurMatch){
        firstLine = xcurMatch[1].trim();
        noteLines.unshift(xcurMatch[2].trim());
      }

      title = firstLine.replace(/\(AI自動拆單\)/g, "").trim() || noName;
      note = noteLines.join("\n").trim();
    }

    const meta = metaMatches.join(" ").trim();
    return { title, note, meta };
  }

  function cleanXcurText(str, explicitNote){
    const { title, note } = splitExpenseTitleAndNote(str, explicitNote, "");
    return title && note ? `${title}\n${note}` : title || note;
  }

  function getFirstLineDesc(str, explicitNote){
    return splitExpenseTitleAndNote(str, explicitNote).title;
  }

  async function handleCrossCurrencyDelete(textOrGroup, fallbackFn){
    const uuidMatch = (textOrGroup || "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    const legacyMatch = (textOrGroup || "").match(/xcur_[a-zA-Z0-9_-]+/);
    const match = uuidMatch || legacyMatch;
    if(!match){
      return fallbackFn();
    }
    const xcurKey = match[0];
    const ok = await sbConfirm(
      t("currency.xcurRestoreConfirm"),
      t("currency.xcurRestoreTitle")
    );
    if(!ok) return;

    // 雙向刪除：在外幣 repayments 與臺幣 expenses (比對 description 與 note)
    const promises = [
      sb.from("repayments").delete().ilike("note", `%${xcurKey}%`),
      sb.from("expenses").delete().ilike("description", `%${xcurKey}%`),
      sb.from("expenses").delete().ilike("note", `%${xcurKey}%`)
    ];
    if(uuidMatch){
      promises.push(sb.from("repayments").delete().eq("offset_group", xcurKey));
    }

    const results = await Promise.all(promises);
    const err = results.find(r => r && r.error);
    if(err && err.error){
      await sbAlert(t("currency.restoreFailed") + sbErrText(err.error), t("settings.errorTitle"));
      return;
    }
    await sbAlert(t("currency.xcurRestoreSuccess"), t("common.notifyDialogTitle"));
    await refreshExpenses();
  }

  // ---------- 復原刪除：直接刪除（不是延遲後才真的執行），跳出可復原的
  // toast；按「復原」由資料庫從修改紀錄放回原樣（restore_ledger_rows，連留言和原本的記帳者；
  // 以前是從這裡重新新增，別人記的帳會被規則擋下、救不回來）。故意不用「倒數完才
  // 真的刪除」的做法——如果使用者在倒數期間就切頁或關分頁，計時器會被
  // 中斷、刪除永遠不會發生，資料庫反而卡在「應刪未刪」的曖昧狀態；先
  // 刪除、復原時用暫存資料重新 insert 回去，不管使用者何時離開，資料庫
  // 狀態永遠是確定、乾淨的——這也是為什麼倒數期間離開頁面等同放棄復原。
  async function deleteRowsWithUndo(table, rows, refreshFn, label){
    const list = Array.isArray(rows) ? rows : [rows];
    const ids = list.map(r => r.id);
    // 那一列先收合（跟刪除請求同時進行），失敗的話重畫把它找回來
    const collapsing = window.sbCollapseRows ? window.sbCollapseRows(ids) : Promise.resolve();
    const { error } = await sb.from(table).delete().in("id", ids);
    await collapsing;
    if(error){ await sbAlert(t("currency.deleteFailed") + sbErrText(error), t("settings.errorTitle")); await refreshFn(); return; }
    await refreshFn();
    showToast(t("currency.deletedToastTitle"), label || "", t("currency.undoLabel"), async ()=>{
      const { error: restoreErr } = await sb.rpc("restore_ledger_rows", { p_kind: table === "expenses" ? "expense" : "repayment", p_ids: ids });
      if(restoreErr){ await sbAlert(t("currency.undoFailed") + sbErrText(restoreErr), t("settings.errorTitle")); return; }
      await refreshFn();
    });
  }

  // ---------- 修改紀錄（v1072）：打開明細或按「修改紀錄」時才載入 ----------
  let lhReady = null;
  const ledgerHistory = () => lhReady || (lhReady = import("./" + sbAsset("ledger-history.js")).then(m => m.setupLedgerHistory({
    sb, t, esc: escapeHtml, formatAmt, currency: CURRENCY,
    nameOf: id => memberById[id], myId: () => myMember && myMember.id, groupId: () => myMember && myMember.group_id,
    symbolOf: code => { const c = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(x => x.code === code); return c ? c.symbol : code === CURRENCY ? SYM : code + " "; },
    split: splitExpenseTitleAndNote, cleanNote: cleanXcurText, timeText: cmtTimeText, icon: sbIcon,
    catMeta: (title, note, cat) => window.getCategoryMeta ? window.getCategoryMeta(title, note, cat) : null,
    avatar: (id, name) => renderAvatarHTML({ id, name }, "avatar-sm"),
    exists: (kind, id) => (kind === "expense" ? cachedExpenses : cachedRepayments).some(x => x.id === id),
    open: (kind, id) => {
      if(kind === "expense"){ const e = cachedExpenses.find(x => x.id === id); if(e) showExpenseDebtDetail(e); return; }
      const u = groupRepayments(cachedRepayments).find(x => x.items.some(r => r.id === id)); if(u) showRepayDetail(u);
    },
    refresh: refreshExpenses, toast: (title, body) => showToast(title, body), errText: sbErrText,
    alert: msg => sbAlert(msg, t("settings.errorTitle"))
  })).catch(err => { lhReady = null; throw err; }));
  const mountLedgerHistory = (host, kind, ids, row) => ledgerHistory().then(h => h.mountRow(host, kind, ids, row)).catch(() => { if(host) host.remove(); });
  document.getElementById("histLogBtn")?.addEventListener("click", () => {
    ledgerHistory().then(h => h.openSheet()).catch(() => sbAlert(t("lh.loadFailed"), t("settings.errorTitle")));
  });
  const editedTag = r => r.edited_at ? `<span class="exp-edited">${sbIcon("pencil")}${escapeHtml(t("lh.edited"))}</span>` : "";

  let expenseById = {};
  let lastFilteredExpenses = [];

  // ---------- 紀錄（v1052）：支出和還款排在同一條時間軸上，上面用「全部・支出・還款」切。
  // 每一列不再有 ✎／✕：點一下打開明細，編輯、刪除（可以復原）都在明細裡。
  // 不分頁：先畫 30 筆，滑到底自己再接 30 筆。上面的每日長條圖拿掉了。
  const HIST_STEP = 30;
  let histKind = "all";
  let histShown = HIST_STEP;
  let histIO = null;
  let histQueued = false;
  let lastFilteredRepayments = [];
  let repaymentById = {};
  let repayUnitById = {};
  // 臺幣在清單和小計裡只顯示到元（明細裡才看得到角分）；存的數字不變
  function fmtList(v){ return CURRENCY === "TWD" ? formatAmt(Math.round(Number(v) || 0)) : formatAmt(v); }

  function expenseRowHTML(e, searchKw, myId){
      const { title, note } = splitExpenseTitleAndNote(e.description, e.note);
      const isXcur = isXcurStr(e.description) || isXcurStr(e.note);
      const xcurId = isXcur ? (extractXcurId(e.description) || extractXcurId(e.note)) : null;
      const isRecurringGenerated = isRecurringGeneratedStr(e.description) || isRecurringGeneratedStr(e.note);
      const isAiSplit = Boolean((e.description && (e.description.includes("<!--AI_RECEIPT_DATA:") || e.description.includes("(AI自動拆單)") || e.description.includes("📋 品項明細"))) || (e.note && e.note.includes("<!--AI_RECEIPT_DATA:")));
      const catMeta = (window.getCategoryMeta && window.getCategoryMeta(title || e.description, e.note, e.category)) || { icon: sbIcon("receipt"), type: "general", name: t("currency.categoryGeneralFallback") };
      const icon = catMeta.icon;
      const firstLineNote = note ? note.split("\n")[0].trim() : "";
      // 頭像列：付錢的人有外框，名字跟搜尋字相符的會標出來；完整名單留給讀螢幕的人和滑鼠提示
      const payIds = new Set((e.payers || []).map(p => p.member_id));
      const shareIds = new Set((e.shares || []).map(x => x.member_id));
      const whoIds = [...payIds].concat([...shareIds].filter(id => !payIds.has(id)));
      const plainWho = t("currency.paymentPrefix") + ((e.payers || []).map(p => memberById[p.member_id] || "?").join("、") || "—") + "；" + t("currency.owePrefix") + ((e.shares || []).map(x => memberById[x.member_id] || "?").join("、") || "—");
      const hitName = id => searchKw && String(memberById[id] || "").toLowerCase().includes(searchKw);
      const WMAX = 7;
      const whoAv = whoIds.slice(0, WMAX).map(id => `<span class="exp-av${payIds.has(id) ? " is-payer" : ""}${shareIds.has(id) ? "" : " no-share"}${hitName(id) ? " is-hit" : ""}">${renderAvatarHTML({ id, name: memberById[id] }, "avatar-xs")}</span>`).join("")
        + (whoIds.length > WMAX ? `<span class="exp-av-more">+${whoIds.length - WMAX}</span>` : "");
      const tm = formatTime(e.created_at, e.expense_date);
      const whoHtml = `<span class="exp-who" title="${escapeHtml(plainWho)}"><span class="exp-avs" aria-hidden="true">${whoAv}</span><span class="exp-who-by">${t("currency.recordedBy", { name: highlightSearchMatch(memberById[e.created_by] || "?", searchKw) })}${tm ? " " + tm : ""}</span>${editedTag(e)}<span class="exp-sr">${escapeHtml(plainWho)}</span></span>`;
      // C：這筆對你的影響（你付的 − 你的份）
      const myPaidE = (e.payers || []).filter(p => p.member_id === myId).reduce((a, p) => a + (Number(p.amount) || 0), 0);
      const myShareE = (e.shares || []).filter(x => x.member_id === myId).reduce((a, x) => a + (Number(x.amount) || 0), 0);
      const myNetE = myPaidE - myShareE;
      const mineHtml = !payIds.has(myId) && !shareIds.has(myId) ? `<div class="exp-mine none">${t("currency.rowNone")}</div>`
        : myNetE > 0.004 ? `<div class="exp-mine pos">${t("currency.rowFront", { amt: SYM + fmtList(myNetE) })}</div>`
        : myNetE < -0.004 ? `<div class="exp-mine neg">${t("currency.rowOwe", { amt: SYM + fmtList(-myNetE) })}</div>`
        : `<div class="exp-mine">${t("currency.rowEven")}</div>`;
      const highlightedTitle = highlightSearchMatch(title, searchKw);
      const highlightedNote = highlightSearchMatch(firstLineNote.length > 40 ? firstLineNote.slice(0, 38) + "…" : firstLineNote, searchKw);
      const highlightedAmt = highlightSearchMatch(fmtList(e.amount), searchKw);
      return `<div class="exp-item" data-id="${e.id}" role="button" tabindex="0" title="${t("currency.clickToViewDebtDetail")}">
        <div class="exp-cat-badge exp-cat-${catMeta.type}" title="${catMeta.name}"${catMeta.color ? ` style="--cat:${catMeta.color}"` : ""}>${icon}</div>
        <div class="exp-main">
          <div class="exp-desc">${highlightedTitle}${isAiSplit ? `<span class="ai-split-badge" style="font-size:12px;font-weight:700;padding:1px 6px;border-radius:6px;background:color-mix(in srgb, var(--btn-primary) 14%, var(--paper));color:var(--btn-primary);margin-left:5px;">${t("currency.aiSplitBadge")}</span>` : ""}${isXcur ? `<span class="xcur-badge">${t("currency.xcurBadge")}</span>` : ""}${isRecurringGenerated ? `<span class="recurring-badge">${t("currency.recurringBadge")}</span>` : ""}${cmtBadgeHTML(e.id)}</div>
          <div class="exp-meta">
            ${firstLineNote ? `<span class="exp-meta-line exp-note">${highlightedNote}</span>` : ""}
            ${whoHtml}
            ${commentHitHTML(e.id, searchKw)}
          </div>
        </div>
        <div class="exp-right">
          <div class="exp-amt">${SYM}${highlightedAmt}${conversionHint(e.amount)}</div>
          ${mineHtml}
        </div>
      </div>`;
  }
  const byLine = (r, kw) => {
    const tm = formatTime(r.created_at, r.payment_date);
    return `<span class="exp-who-by">${t("currency.recordedBy", { name: highlightSearchMatch(memberById[r.created_by] || "?", kw) })}${tm ? " " + tm : ""}</span>`;
  };
  function repayUnitHTML(u, searchKw, myId){
      if(u.type === "offset"){
        const [a, b] = u.items;
        const isXcur = isXcurStr(a.offset_group) || isXcurStr(a.note);
        const xcurId = isXcur ? (a.offset_group || extractXcurId(a.note)) : null;
        return `<div class="exp-item" data-rid="${a.id} ${b ? b.id : ""}" role="button" tabindex="0">
          <div class="exp-cat-badge" style="background:color-mix(in srgb, #5C7CFA 12%, var(--card));"><span class="sb-ico" style="--ico:var(--ico-swap)" aria-hidden="true"></span></div>
          <div class="exp-main">
            <div class="exp-desc">${highlightSearchMatch(memberById[a.from_member] || "?", searchKw)} ↔ ${highlightSearchMatch(memberById[a.to_member] || "?", searchKw)} ${t("currency.mutualOffset")}${isXcur ? `<span class="xcur-badge">${t("currency.convertedToTwd")}</span>` : ""}</div>
            <div class="exp-meta"><span class="exp-who">${byLine(a, searchKw)}</span></div>
          </div>
          <div class="exp-right">
            <div class="exp-amt">${SYM}${highlightSearchMatch(fmtList(a.amount), searchKw)}${conversionHint(a.amount)}</div>
          </div>
        </div>`;
      }
      const r = u.items[0];
      const isXcur = isXcurStr(r.note) || isXcurStr(r.offset_group);
      const xcurId = isXcur ? (r.offset_group || extractXcurId(r.note)) : null;
      const cleanNote = cleanXcurText(r.note);
      // 還沒確認、說沒收到的：狀態放在金額下面那一行（手機上放標題後面會多佔一行）；確認過的只留一個勾，完整的字在明細裡
      const rc = repayConfirmBits(r), waiting = rc.pill && r.confirm_status !== "confirmed";
      const okMark = rc.pill && !waiting ? `<span class="rc-ok" role="img" aria-label="${escapeHtml(t("rc.confirmed", { name: memberById[r.to_member] || "?" }))}" title="${escapeHtml(t("rc.confirmed", { name: memberById[r.to_member] || "?" }))}">${sbIcon("check")}</span>` : "";
      const amtR = Number(r.amount) || 0;
      const mineHtml = r.from_member === myId ? `<div class="exp-mine neg">${t("currency.rowPaidOut", { amt: SYM + fmtList(amtR) })}</div>`
        : r.to_member === myId ? `<div class="exp-mine pos">${t("currency.rowGotBack", { amt: SYM + fmtList(amtR) })}</div>`
        : `<div class="exp-mine none">${t("currency.rowNone")}</div>`;
      return `<div class="exp-item" data-rid="${r.id}" role="button" tabindex="0">
        <div class="exp-cat-badge" style="background:color-mix(in srgb, #40C057 12%, var(--card));"><span class="sb-ico" style="--ico:var(--ico-wallet)" aria-hidden="true"></span></div>
        <div class="exp-main">
          <div class="exp-desc">${t("currency.repayFromTo", {from: highlightSearchMatch(memberById[r.from_member] || "?", searchKw), to: highlightSearchMatch(memberById[r.to_member] || "?", searchKw)})}${isXcur ? `<span class="xcur-badge">${t("currency.convertedToTwd")}</span>` : ""}${okMark}</div>
          <div class="exp-meta">${cleanNote ? `<span class="exp-meta-line exp-note">${highlightSearchMatch(cleanNote.split("\n")[0], searchKw)}</span>` : ""}<span class="exp-who">${byLine(r, searchKw)}${editedTag(r)}</span></div>
        </div>
        <div class="exp-right">
          <div class="exp-amt">${SYM}${highlightSearchMatch(fmtList(r.amount), searchKw)}${conversionHint(r.amount)}</div>
          ${waiting ? `<div class="exp-mine">${rc.pill}</div>` : mineHtml}
        </div>
      </div>`;
  }

  function renderHistory(expenses){
    lastFilteredExpenses = expenses || [];
    expenseById = {};
    lastFilteredExpenses.forEach(e => { expenseById[e.id] = e; });
    queueTimeline();
  }
  function renderRepaymentHistory(repayments){
    lastFilteredRepayments = repayments || [];
    repaymentById = {};
    lastFilteredRepayments.forEach(r => { repaymentById[r.id] = r; });
    queueTimeline();
  }
  // 篩選一改，支出和還款會各叫一次，合成一次重畫
  function queueTimeline(resetCount){
    if(resetCount !== false) histShown = HIST_STEP;
    if(histQueued) return;
    histQueued = true;
    queueMicrotask(() => { histQueued = false; renderTimeline(); });
  }

  // 把「一鍵抵銷」產生的兩筆方向相反的還款（同一個 offset_group）
  // 合併成一個顯示單位，避免歷史紀錄裡拆成兩筆讓人誤刪一半。
  // 如果篩選條件只留下其中一筆（例如只篩其中一個人），就當一般單筆處理。
  function groupRepayments(repayments){
    const grouped = new Set();
    const units = [];
    repayments.forEach(r=>{
      if(grouped.has(r.id)) return;
      if(r.offset_group){
        const pair = repayments.filter(x => x.offset_group === r.offset_group);
        if(pair.length >= 2){
          pair.forEach(p => grouped.add(p.id));
          units.push({ type:"offset", items: pair });
          return;
        }
      }
      grouped.add(r.id);
      units.push({ type:"single", items:[r] });
    });
    return units;
  }

  function renderTimeline(){
    const el = document.getElementById("expenseHistory");
    if(!el) return;
    const repEl = document.getElementById("repaymentHistory");
    if(repEl){ repEl.innerHTML = ""; repEl.classList.add("hidden"); }
    el.classList.remove("hidden");
    const myId = myMember && myMember.id;
    const searchKw = liveSearchKeyword || (document.getElementById("filterKeyword") ? document.getElementById("filterKeyword").value.trim().toLowerCase() : "");
    const exps = histKind === "repay" ? [] : lastFilteredExpenses;
    const units = histKind === "expense" ? [] : groupRepayments(lastFilteredRepayments);
    repayUnitById = {};
    units.forEach(u => u.items.forEach(r => { repayUnitById[r.id] = u; }));
    const rows = exps.map(e => ({ e, date: e.expense_date || "", at: e.created_at || "" }))
      .concat(units.map(u => ({ u, date: u.items[0].payment_date || "", at: u.items[0].created_at || "" })))
      .sort((a, b) => a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    if(histIO){ histIO.disconnect(); histIO = null; }
    const statsWrap = document.getElementById("historyResultStats");
    const statsText = document.getElementById("historyResultStatsText");
    if(statsWrap && statsText){
      if(histFilterCount > 0){
        const spend = exps.reduce((a, e) => a + (Number(e.amount) || 0), 0);
        const repaid = units.reduce((a, u) => a + (Number(u.items[0].amount) || 0), 0);
        statsText.innerHTML = histKind === "repay"
          ? t("currency.historyStatsFound", { count: rows.length, type: t("common.repayment"), total: SYM + fmtList(repaid) })
          : histKind === "expense"
          ? t("currency.historyStatsFound", { count: rows.length, type: t("common.expense"), total: SYM + fmtList(spend) })
          : t("currency.historyStatsAll", { count: rows.length, total: SYM + fmtList(spend) });
        statsWrap.classList.remove("hidden");
      } else statsWrap.classList.add("hidden");
    }
    if(!rows.length){
      const anyData = (histKind !== "repay" && cachedExpenses.length) || (histKind !== "expense" && cachedRepayments.length);
      el.innerHTML = anyData ? emptyStateHTML(sbIcon("search"), t("currency.noFilterMatchTitle"), t("currency.noFilterMatchDesc"))
        : histKind === "repay" ? emptyStateHTML(sbIcon("wallet"), t("currency.noRepaymentsTitle"), t("currency.noRepaymentsDesc"), "smile")
        : emptyStateHTML(sbIcon("receipt"), t("currency.noExpensesTitle"), t("currency.noExpensesDesc"), "sweet");
      return;
    }
    // 每天的筆數和小計用全部的資料算（不是只算畫出來的那幾筆）
    const dayTot = {};
    rows.forEach(x => {
      const s = dayTot[x.date] || (dayTot[x.date] = { n: 0, spend: 0, repaid: 0 });
      s.n++;
      if(x.e) s.spend += Number(x.e.amount) || 0; else s.repaid += Number(x.u.items[0].amount) || 0;
    });
    const groups = [];
    rows.slice(0, histShown).forEach(x => {
      let g = groups[groups.length - 1];
      if(!g || g.date !== x.date){ g = { date: x.date, rows: [] }; groups.push(g); }
      g.rows.push(x);
    });
    el.innerHTML = groups.map(g => {
      const s = dayTot[g.date];
      const sum = s.spend > 0 ? s.spend : histKind === "repay" ? s.repaid : 0;
      return `
        <div class="exp-date-group" data-date="${escapeHtml(g.date)}">
          <div class="exp-date-group-header">
            <div class="exp-date-group-title">${sbIcon("calendar")} ${g.date ? formatDateGroupTitle(g.date) : t("currency.unspecifiedDate")}</div>
            <div class="exp-date-group-badge">
              <span class="badge-count">${t("common.countUnit", { count: s.n })}</span>
              ${sum > 0 ? ` <span class="badge-sep">·</span> <span class="badge-subtotal">${t("currency.dailySubtotal")} <b>${SYM}${fmtList(sum)}</b></span>` : ""}
            </div>
          </div>
          ${g.rows.map(x => x.e ? expenseRowHTML(x.e, searchKw, myId) : repayUnitHTML(x.u, searchKw, myId)).join("")}
        </div>`;
    }).join("") + (rows.length > histShown
      ? `<div class="hist-more"><button type="button" class="btn secondary small hist-more-btn">${escapeHtml(t("currency.histMoreLeft", { n: rows.length - histShown }))}</button></div>`
      : rows.length > HIST_STEP ? `<p class="hist-end">${escapeHtml(t("currency.histEnd", { n: rows.length }))}</p>` : "");
    const more = el.querySelector(".hist-more");
    if(more && "IntersectionObserver" in window){
      histIO = new IntersectionObserver(ents => {
        if(!ents.some(x => x.isIntersecting)) return;
        histIO.disconnect(); histIO = null;
        histShown += HIST_STEP;
        renderTimeline();
      }, { rootMargin: "600px 0px" });
      histIO.observe(more);
    }
  }
  // 確保某一筆有畫出來（從通知跳過來時用）
  function revealInTimeline(pred){
    for(let i = 0; i < 40; i++){
      const row = [...document.querySelectorAll("#expenseHistory .exp-item")].find(pred);
      if(row) return row;
      const total = (histKind === "repay" ? 0 : lastFilteredExpenses.length) + (histKind === "expense" ? 0 : groupRepayments(lastFilteredRepayments).length);
      if(histShown >= total) return null;
      histShown += HIST_STEP;
      renderTimeline();
    }
    return null;
  }
  (function bindTimeline(){
    const el = document.getElementById("expenseHistory");
    if(!el) return;
    const openRow = (row) => {
      if(row.dataset.id){ const e = expenseById[row.dataset.id]; if(e) showExpenseDebtDetail(e); }
      else if(row.dataset.rid){ const u = repayUnitById[row.dataset.rid.split(" ")[0]]; if(u) showRepayDetail(u); }
    };
    el.addEventListener("click", (ev) => {
      if(ev.target.closest(".hist-more-btn")){ histShown += HIST_STEP; renderTimeline(); return; }
      if(ev.target.closest("button, a, input, select, textarea")) return;   // 還款列上的「收到了」這種按鈕自己處理
      const row = ev.target.closest(".exp-item");
      if(row) openRow(row);
    });
    el.addEventListener("keydown", (ev) => {
      if(ev.key !== "Enter" && ev.key !== " ") return;
      const row = ev.target.closest(".exp-item");
      if(!row || ev.target !== row) return;
      ev.preventDefault();
      openRow(row);
    });
  })();

  // 還款明細（v1052）：以前每一列有 ✎／✕，現在點一下打開這裡，編輯、刪除都在這裡
  function showRepayDetail(u){
    const myId = myMember && myMember.id;
    const a = u.items[0], b = u.items[1];
    const isOffset = u.type === "offset";
    const isXcur = isOffset ? (isXcurStr(a.offset_group) || isXcurStr(a.note)) : (isXcurStr(a.note) || isXcurStr(a.offset_group));
    const xcurId = isXcur ? (a.offset_group || extractXcurId(a.note)) : null;
    const canEdit = isOffset ? isRepaymentParty(a, myId) : (isRepaymentParty(a, myId) || a.created_by === myId);
    const title = isOffset ? `${escapeHtml(memberById[a.from_member] || "?")} ↔ ${escapeHtml(memberById[a.to_member] || "?")} ${t("currency.mutualOffset")}`
      : t("currency.repayFromTo", { from: escapeHtml(memberById[a.from_member] || "?"), to: escapeHtml(memberById[a.to_member] || "?") });
    const rc = isOffset ? { pill: "", acts: "" } : repayConfirmBits(a);
    const note = cleanXcurText(a.note);
    const tm = formatTime(a.created_at, a.payment_date);
    const row = (k, v) => `<div class="rd-row"><span>${escapeHtml(k)}</span><b>${v}</b></div>`;
    const old = document.getElementById("repayDetailModal");
    if(old) old.remove();
    const m = document.createElement("div");
    m.className = "calc-modal";
    m.id = "repayDetailModal";
    m.innerHTML = `
      <div class="calc-card card rd-card" role="dialog" aria-modal="true" aria-labelledby="rdTitle">
        <div class="calc-header">
          <span class="calc-header-name" id="rdTitle">${sbIcon(isOffset ? "swap" : "wallet")} ${title}</span>
          <button type="button" class="calc-close" data-rd="close" aria-label="${escapeHtml(t("common.close"))}">✕</button>
        </div>
        <div class="rd-amt">${SYM}${formatAmt(a.amount)}${conversionHint(a.amount)}</div>
        ${rc.pill ? `<div class="rd-pill">${rc.pill}</div>` : ""}
        <div class="rd-rows">
          ${row(t("af.date"), escapeHtml(a.payment_date || "—"))}
          ${row(t("currency.recordedByLabel"), escapeHtml(memberById[a.created_by] || "?") + (tm ? " · " + escapeHtml(tm) : ""))}
          ${note ? row(t("af.noteTitle"), escapeHtml(note)) : ""}
          ${isXcur ? row(t("currency.xcurBadge"), escapeHtml(t("currency.convertedToTwd"))) : ""}
        </div>
        <section class="lh" id="rdHistory"></section>
        ${rc.acts}
        ${canEdit ? `<div class="rd-acts">
          ${isXcur ? (xcurId ? `<button type="button" class="btn secondary" data-rd="rate">${escapeHtml(t("currency.editRateBtn"))}</button>` : "") + `<button type="button" class="btn secondary rd-danger" data-rd="restore">${escapeHtml(t("currency.restoreXcur"))}</button>`
            : (isOffset ? "" : `<button type="button" class="btn secondary" data-rd="edit">${escapeHtml(t("currency.editShort"))}</button>`) + `<button type="button" class="btn secondary rd-danger" data-rd="delete">${escapeHtml(t("settings.delete"))}</button>`}
        </div>` : ""}
      </div>`;
    const opener = document.activeElement;
    document.body.appendChild(m);
    m.classList.add("show");
    mountLedgerHistory(m.querySelector("#rdHistory"), "repayment", u.items.map(r => r.id), a);
    const close = () => {
      m.classList.remove("show");
      setTimeout(() => m.remove(), 200);
      if(opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
    m.addEventListener("click", async (ev) => {
      if(ev.target === m){ close(); return; }
      const btn = ev.target.closest("[data-rd]");
      if(!btn) return;
      const act = btn.dataset.rd;
      if(act === "close"){ close(); return; }
      close();
      if(act === "edit") startEditRepayment(a);
      else if(act === "rate"){ if(typeof openXcurRateEditModal === "function") openXcurRateEditModal(xcurId); }
      else if(act === "restore"){
        const key = isOffset ? a.offset_group : (a.note || a.offset_group);
        handleCrossCurrencyDelete(isOffset ? (a.offset_group || a.note) : key, async () => {
          const q = isOffset ? sb.from("repayments").delete().eq("offset_group", a.offset_group) : sb.from("repayments").delete().eq("id", a.id);
          const { error } = await q;
          if(error){ await sbAlert(t("currency.deleteFailed") + sbErrText(error), t("settings.errorTitle")); return; }
          await refreshExpenses();
        });
      } else if(act === "delete"){
        if(isOffset){
          const items = cachedRepayments.filter(r => r.offset_group === a.offset_group);
          await deleteRowsWithUndo("repayments", items.length ? items : u.items, refreshExpenses, t("currency.oneClickOffsetRecord"));
        } else {
          await deleteRowsWithUndo("repayments", a, refreshExpenses, t("currency.repayFromTo", { from: memberById[a.from_member] || t("summary.someone"), to: memberById[a.to_member] || t("summary.someone") }));
        }
      }
    });
    m.addEventListener("keydown", (ev) => {
      if(ev.key === "Escape"){ ev.stopPropagation(); close(); return; }
      if(ev.key !== "Tab") return;   // 焦點留在視窗裡
      const f = [...m.querySelectorAll("button:not([disabled])")].filter(b => b.checkVisibility ? b.checkVisibility() : true);
      if(!f.length) return;
      const i = f.indexOf(document.activeElement);
      if(ev.shiftKey && i <= 0){ ev.preventDefault(); f[f.length - 1].focus(); }
      else if(!ev.shiftKey && i === f.length - 1){ ev.preventDefault(); f[0].focus(); }
    });
    const first = m.querySelector(".calc-close");
    if(first) first.focus({ preventScroll: true });
  }

  function formatDateGroupTitle(dateStr){
    if(!dateStr) return "";
    try{
      const parts = dateStr.split("-");
      if(parts.length === 3){
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const weekdays = t("currency.weekdays").split(",");
        const weekday = weekdays[d.getDay()] || "";
        return t(Number(parts[0]) === new Date().getFullYear() ? "currency.dateGroupTitle" : "currency.dateGroupTitleY", {year: Number(parts[0]), month: Number(parts[1]), day: Number(parts[2]), weekday});
      }
    }catch(e){}
    return dateStr;
  }

  function fireConfetti(){
    const colors = ["#D0283F", getComputedStyle(document.documentElement).getPropertyValue("--btn-primary").trim() || "#636AB1", "#07843B", "#E4E4EA"];
    const container = document.createElement("div");
    container.className = "sb-confetti";
    for(let i=0;i<26;i++){
      const bit = document.createElement("span");
      bit.style.left = (45 + Math.random()*10) + "%";
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = (Math.random()*0.15) + "s";
      bit.style.setProperty("--dx", (Math.random()*220-110) + "px");
      bit.style.setProperty("--rot", (Math.random()*520-260) + "deg");
      container.appendChild(bit);
    }
    document.body.appendChild(container);
    setTimeout(()=>{ container.remove(); }, 1600);
  }
  let lastBalanceCls = null;

  // ---------- 跟我有關的債務趨勢：預設從第一筆畫到今天；也可以選日／週／月／年，一次看 4 格、往前翻。
  // 畫我的淨額走勢（別人欠我 − 我欠別人），見 renderFlowChart。
  let chartGranularity = "all"; // all | day | week | month | year
  let chartOffset = 0; // 以「4 格」為單位，0=目前這組，負數=往回翻
  let chartExpensesCache = [];
  let chartRepaymentsCache = [];

  function toDateStr(d){
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function startOfWeek(d){
    const day = d.getDay();
    const diff = (day === 0 ? -6 : 1) - day;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
  }

  // 依目前的粒度（日/週/月/年），算出這一組 4 格各自的起始日。
  function getBucketStarts(granularity, offset){
    const starts = [];
    if(granularity === "day"){
      const anchor = new Date();
      anchor.setHours(0, 0, 0, 0);
      anchor.setDate(anchor.getDate() + offset * 4);
      for(let i = 3; i >= 0; i--) starts.push(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i));
    } else if(granularity === "week"){
      const anchor = startOfWeek(new Date());
      anchor.setDate(anchor.getDate() + offset * 4 * 7);
      for(let i = 3; i >= 0; i--) starts.push(new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i * 7));
    } else if(granularity === "month"){
      const now = new Date();
      const anchorIndex = now.getMonth() + offset * 4;
      for(let i = 3; i >= 0; i--) starts.push(new Date(now.getFullYear(), anchorIndex - i, 1));
    } else {
      const now = new Date();
      const anchorYear = now.getFullYear() + offset * 4;
      for(let i = 3; i >= 0; i--) starts.push(new Date(anchorYear - i, 0, 1));
    }
    return starts;
  }
  function bucketEnd(granularity, start){
    if(granularity === "day") return start;
    if(granularity === "week") return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
    if(granularity === "month") return new Date(start.getFullYear(), start.getMonth() + 1, 0);
    return new Date(start.getFullYear(), 11, 31);
  }
  function bucketLabel(granularity, start){
    if(granularity === "day" || granularity === "week") return `${start.getMonth() + 1}/${start.getDate()}`;
    if(granularity === "month") return t("currency.monthUnit", {month: start.getMonth() + 1});
    return `${start.getFullYear()}`;
  }

  // 我的淨額走勢：每天結束時「別人欠我的 − 我欠別人的」連成一條線（往上＝別人欠你、往下＝你欠別人）。
  // 每個人的淨額＝付的 − 分攤的 ＋ 還出去的 − 收到的；兩兩沖銷不會改變總和，所以跟債務關係表加起來一致。
  // 今天之後不畫
  function myNetSeries(expenses, repayments, from, to){
    const myId = myMember && myMember.id;
    const delta = {};
    let before = 0;
    const add = (d, v) => { if(!d || !v) return; if(d < from) before += v; else if(d <= to) delta[d] = (delta[d] || 0) + v; };
    (expenses || []).forEach(e => {
      let v = 0;
      (e.payers || []).forEach(p => { if(p.member_id === myId) v += Number(p.amount) || 0; });
      (e.shares || []).forEach(s => { if(s.member_id === myId) v -= Number(s.amount) || 0; });
      add(e.expense_date || "", v);
    });
    (repayments || []).forEach(r => {
      const amt = Number(r.amount) || 0;
      if(r.from_member === myId) add(r.payment_date || "", amt);
      else if(r.to_member === myId) add(r.payment_date || "", -amt);
    });
    const pts = [];
    let cur = before;
    const start = new Date(from + "T00:00:00"), end = new Date(to + "T00:00:00");
    for(let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)){
      const k = toDateStr(d);
      cur += delta[k] || 0;
      pts.push({ date: k, v: Math.round(cur * 100) / 100 });
    }
    return { before: Math.round(before * 100) / 100, pts };
  }

  // 「全部」：從我的淨額第一次有變動那天到今天
  function flowAllRange(){
    const myId = myMember && myMember.id, today = toDateStr(new Date());
    let first = "";
    const see = d => { if(d && d <= today && (!first || d < first)) first = d; };
    (chartExpensesCache || []).forEach(e => { if((e.payers || []).concat(e.shares || []).some(x => x.member_id === myId && Number(x.amount))) see(e.expense_date); });
    (chartRepaymentsCache || []).forEach(r => { if(r.from_member === myId || r.to_member === myId) see(r.payment_date); });
    return { from: first || today, to: today };
  }
  // 日期短寫：同一年只寫月/日，跨年才加年份
  const flowDay = (d, long) => { const [y, m, n] = d.split("-").map(Number); return (long ? y + "/" : "") + m + "/" + n; };
  let flowReset = null;   // 點圖以外的地方：回到「現在」
  document.addEventListener("pointerdown", e => { if(flowReset && !(e.target.closest && e.target.closest(".net-chart"))) flowReset(); });

  // range：{ from, to（格子的最後一天，可以在今天之後）, ticks:[{ d, label }], all }
  function renderFlowChart(range){
    const wrap = document.getElementById("spendChartWrap");
    if(!wrap) return;
    flowReset = null;
    const none = () => { wrap.innerHTML = `<p class="filter-hint">${t("currency.noFlowChartData")}</p>`; };
    const todayStr = toDateStr(new Date()), from = range.from;
    const to = range.to > todayStr ? todayStr : range.to;
    if(from > to) return none();
    const { before, pts } = myNetSeries(chartExpensesCache, chartRepaymentsCache, from, to);
    if(!pts.length || pts.every(p => Math.abs(p.v) < 0.005) && Math.abs(before) < 0.005) return none();
    const dayMs = 86400000, t0 = Date.parse(from + "T00:00:00"), span = Math.max(1, Math.round((Date.parse(range.to + "T00:00:00") - t0) / dayMs) + (range.all ? 1 : 0));
    const vals = [before].concat(pts.map(p => p.v));
    let hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
    if(hi - lo < 1){ hi += 1; lo -= 1; }
    const W = 320, H = 138, L = 6, R = 6, T = 12, B = 24, step = (W - L - R) / span;
    const X = d => L + Math.round((Date.parse(d + "T00:00:00") - t0) / dayMs) * step;
    const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const zero = Y(0);
    let path = `M${L},${Y(before).toFixed(1)}`;
    pts.forEach(p => { path += `H${X(p.date).toFixed(1)}V${Y(p.v).toFixed(1)}`; });
    const endX = Math.min(W - R, X(pts[pts.length - 1].date) + step);
    path += `H${endX.toFixed(1)}`;
    const area = `${path}V${zero.toFixed(1)}H${L}Z`;
    const end = pts[pts.length - 1].v, years = from.slice(0, 4) !== to.slice(0, 4);
    const amt = v => SYM + formatAmt(CURRENCY === "TWD" ? Math.round(v) : v);   // 臺幣只顯示到元，跟上面的「我的款項」一致
    const netTxt = v => Math.abs(v) < 0.5 ? t("currency.netEven") : v > 0 ? t("currency.netOwedYou", { amt: amt(v) }) : t("currency.netYouOwe", { amt: amt(-v) });
    const cls = v => v > 0.5 ? "pos" : v < -0.5 ? "neg" : "";
    // 副標：一段時間沒變動就說從哪天起沒變；選了某一段就寫那段開始時是多少（比「+/− 多少」好懂，正負號在這裡容易看反）
    const prev = i => i ? pts[i - 1].v : before;
    let lastMove = -1;
    pts.forEach((p, i) => { if(Math.abs(p.v - prev(i)) > 0.004) lastMove = i; });
    const sub = range.all ? (lastMove >= 0 && pts.length - 1 - lastMove > 14 ? t("currency.netQuiet", { d: flowDay(pts[lastMove].date, years) }) : t("currency.rangeLabel", { from: flowDay(from, years), to: t("dash.today") }))
      : Math.abs(end - before) < 0.5 ? t("currency.netSame") : t("currency.netStart", { d: flowDay(from, years), txt: netTxt(before) });
    const ticks = range.ticks.map(k => { const x = X(k.d), at = k.end ? "end" : k.mid ? "middle" : "start"; return `<text x="${(k.end ? W - R : x).toFixed(1)}" y="${H - 6}" class="spend-bar-label" text-anchor="${at}">${escapeHtml(k.label)}</text>${k.end ? "" : `<line x1="${x.toFixed(1)}" y1="${T - 4}" x2="${x.toFixed(1)}" y2="${H - B}" class="net-grid"/>`}`; }).join("");
    const id = "netClip" + Math.random().toString(36).slice(2, 7);
    const head = (v, s) => `<b class="${cls(v)}">${escapeHtml(netTxt(v))}</b><span>${escapeHtml(s)}</span>`;
    wrap.innerHTML = `<div class="net-head" aria-live="polite">${head(end, sub)}</div>
    <svg viewBox="0 0 ${W} ${H}" class="spend-chart net-chart" tabindex="0" role="img" aria-label="${escapeHtml(t("currency.flowChartAriaLabel") + "：" + netTxt(end) + "，" + sub)}">
      <defs><clipPath id="${id}a"><rect x="0" y="0" width="${W}" height="${zero.toFixed(1)}"/></clipPath><clipPath id="${id}b"><rect x="0" y="${zero.toFixed(1)}" width="${W}" height="${(H - zero).toFixed(1)}"/></clipPath></defs>
      <rect x="0" y="0" width="${W}" height="${H}" class="net-hit"/>
      ${ticks}
      <path d="${area}" class="net-area pos" clip-path="url(#${id}a)"/>
      <path d="${area}" class="net-area neg" clip-path="url(#${id}b)"/>
      <line x1="${L}" y1="${zero.toFixed(1)}" x2="${W - R}" y2="${zero.toFixed(1)}" class="flow-zero-line"/>
      <path d="${path}" class="net-line"/>
      <line y1="${T - 4}" y2="${H - B}" class="net-cur" visibility="hidden"/>
      <circle cx="${endX.toFixed(1)}" cy="${Y(end).toFixed(1)}" r="4.5" class="net-end"/>
    </svg>
    <div class="flow-chart-legend net-legend">${vals.some(v => v > 0.5) ? `<span class="legend-down">${t("currency.netAbove")}</span>` : ""}${vals.some(v => v < -0.5) ? `<span class="legend-up">${t("currency.netBelow")}</span>` : ""}</div>`;

    // 點或滑過線上：那一天是多少、前一天是多少。鍵盤左右鍵也可以
    const svg = wrap.querySelector(".net-chart"), headEl = wrap.querySelector(".net-head"), cur = svg.querySelector(".net-cur"), dot = svg.querySelector(".net-end");
    let at = -1;
    const show = i => {
      i = Math.max(0, Math.min(pts.length - 1, i));
      if(i === at) return;
      at = i;
      const p = pts[i], x = Math.min(endX, X(p.date) + step / 2).toFixed(1);
      cur.setAttribute("x1", x); cur.setAttribute("x2", x); cur.setAttribute("visibility", "visible");
      dot.setAttribute("cx", x); dot.setAttribute("cy", Y(p.v).toFixed(1));
      headEl.innerHTML = head(p.v, flowDay(p.date, years) + "・" + (Math.abs(p.v - prev(i)) < 0.005 ? t("currency.netSame") : t("currency.netPrevDay", { txt: netTxt(prev(i)) })));
    };
    const reset = () => {
      if(at < 0) return;
      at = -1;
      cur.setAttribute("visibility", "hidden");
      dot.setAttribute("cx", endX.toFixed(1)); dot.setAttribute("cy", Y(end).toFixed(1));
      headEl.innerHTML = head(end, sub);
    };
    const pick = e => { const r = svg.getBoundingClientRect(); show(Math.floor(((e.clientX - r.left) / r.width * W - L) / step)); };
    svg.addEventListener("pointerdown", pick);
    svg.addEventListener("pointermove", pick);
    svg.addEventListener("pointerleave", e => { if(e.pointerType === "mouse") reset(); });
    svg.addEventListener("blur", reset);
    svg.addEventListener("keydown", e => {
      if(e.key === "Escape") return reset();
      const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if(!d) return;
      e.preventDefault();
      show((at < 0 ? pts.length - 1 : at) + d);
    });
    flowReset = reset;
  }

  function updateChartRangeLabel(bucketStarts){
    const label = document.getElementById("chartRangeLabel");
    if(!label) return;
    const fromLabel = bucketLabel(chartGranularity, bucketStarts[0]);
    const toLabel = chartGranularity === "week"
      ? bucketLabel(chartGranularity, bucketEnd(chartGranularity, bucketStarts[3]))
      : bucketLabel(chartGranularity, bucketStarts[3]);
    label.textContent = chartGranularity === "year" ? t("currency.yearRangeLabel", {from: fromLabel, to: toLabel}) : t("currency.rangeLabel", {from: fromLabel, to: toLabel});
    const nextBtn = document.getElementById("chartNextBtn");
    if(nextBtn) nextBtn.disabled = chartOffset >= 0;
  }

  function updateSpendChart(){
    if(!myMember) return;
    const all = chartGranularity === "all", nav = document.getElementById("chartRangeNav");
    if(nav) nav.classList.toggle("hidden", all);
    if(all){
      const { from, to } = flowAllRange();
      const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000), n = Math.min(3, days), long = from.slice(0, 4) !== to.slice(0, 4);
      const ticks = Array.from({ length: n + 1 }, (_, i) => {
        const d = new Date(from + "T00:00:00"); d.setDate(d.getDate() + Math.round(days * i / Math.max(1, n)));
        const k = toDateStr(d);
        return i === n && n ? { d: k, label: t("dash.today"), end: true } : { d: k, label: flowDay(k, long), mid: i > 0 };
      });
      renderFlowChart({ from, to, ticks, all: true });
      return;
    }
    const bucketStarts = getBucketStarts(chartGranularity, chartOffset);
    updateChartRangeLabel(bucketStarts);
    renderFlowChart({ from: toDateStr(bucketStarts[0]), to: toDateStr(bucketEnd(chartGranularity, bucketStarts[bucketStarts.length - 1])), ticks: bucketStarts.map(s => ({ d: toDateStr(s), label: bucketLabel(chartGranularity, s) })) });
  }

  const chartPrevBtn = document.getElementById("chartPrevBtn");
  const chartNextBtn = document.getElementById("chartNextBtn");
  if(chartPrevBtn) chartPrevBtn.addEventListener("click", ()=>{
    chartOffset -= 1;
    updateSpendChart();
  });
  if(chartNextBtn) chartNextBtn.addEventListener("click", ()=>{
    if(chartOffset >= 0) return;
    chartOffset += 1;
    updateSpendChart();
  });
  const chartGranBtn = document.getElementById("chartGranBtn");
  const chartGranMenu = document.getElementById("chartGranMenu");
  const chartGranText = document.getElementById("chartGranText");
  if(chartGranBtn && chartGranMenu){
    chartGranBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      const willOpen = chartGranMenu.classList.contains("hidden");
      chartGranMenu.classList.toggle("hidden", !willOpen);
      chartGranBtn.classList.toggle("open", willOpen);
    });
    chartGranMenu.querySelectorAll(".chart-gran-option").forEach(opt=>{
      opt.addEventListener("click", ()=>{
        chartGranularity = opt.dataset.value;
        chartGranText.textContent = opt.textContent;
        chartGranMenu.querySelectorAll(".chart-gran-option").forEach(o => o.classList.remove("active"));
        opt.classList.add("active");
        chartGranMenu.classList.add("hidden");
        chartGranBtn.classList.remove("open");
        chartOffset = 0;
        updateSpendChart();
      });
    });
    document.addEventListener("click", (e)=>{
      if(!chartGranMenu.classList.contains("hidden") && !chartGranMenu.contains(e.target) && e.target !== chartGranBtn){
        chartGranMenu.classList.add("hidden");
        chartGranBtn.classList.remove("open");
      }
    });
  }

  // ==========================================================
  // 催款提醒：呼叫 send_debt_reminder 這支資料庫 RPC，直接寫一筆進
  // notifications 表給欠錢的人看（節流判斷交給後端 RPC，同一組人同一個
  // 幣別 24 小時內只能提醒一次）。矩陣明細彈窗的「提醒對方」按鈕
  // （見 showPairDetail 的 canRemind）用的是這份邏輯。
  // ==========================================================
  async function sendDebtReminderFromBtn(btn){
    const debtorId = btn.dataset.debtor;
    const creditorId = btn.dataset.creditor;
    const amt = Number(btn.dataset.amt) || 0;

    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = t("currency.sendingEllipsis");

    const nagItem = (window.__sbNagItems || []).find(x => x.creditor === creditorId && x.debtor === debtorId && x.currency === CURRENCY);
    const baseArgs = { p_debtor_member_id: debtorId, p_amount: amt, p_currency: CURRENCY };
    let { data, error } = await sb.rpc("send_debt_reminder", nagItem ? Object.assign({ p_since: nagItem.since }, baseArgs) : baseArgs);
    if(error && nagItem && (error.code === "PGRST202" || /p_since|function/i.test(error.message || ""))){
      ({ data, error } = await sb.rpc("send_debt_reminder", baseArgs));
    }
    if(!error && data === "OK") window.__sbNudgeStatsReq = null; // 派派的「催了幾次」重新查

    btn.disabled = false;
    btn.textContent = originalText;

    if(error){
      console.error("提醒發送失敗：", error);
      await sbAlert(t("currency.reminderSendFailed"), t("settings.errorTitle"));
      return;
    }
    if(data === "THROTTLED"){
      await sbAlert(t("currency.reminderThrottled"), t("currency.reminderThrottledTitle"));
      return;
    }
    if(data === "FORBIDDEN"){
      await sbAlert(t("currency.reminderSendFailed"), t("settings.errorTitle"));
      return;
    }

    // 站內通知已經由上面的 RPC 寫進去了；2026-11 起只用站內通知，不再另外發推播。

    await sbAlert(t("currency.reminderSentSuccess", {name: memberById[debtorId] || t("currency.counterpartFallback")}), t("common.notifyDialogTitle"));
  }


  // 每人淨餘額改成呼叫資料庫的 member_balances() 函式算，不在前端重算，
  // 跟總覽頁共用同一份邏輯，不會有算法不一致的風險。
  let lastMyBalanceCls = null;
  let lastRepaymentCount = null;
  async function renderBalances(expenses, repayments, preFetchedBalances){
    const { data: balRows, error: balError } = preFetchedBalances || await sb.rpc("member_balances", { p_since: null });
    // 讀不到餘額就先不要動畫面——不然全部人會被算成 0，顯示「已結清 🎉」，
    // 看起來像帳都結清了，其實只是這次查詢失敗。
    if(balError){
      console.error("讀取餘額失敗：", balError);
      return;
    }
    const balance = {};
    memberRows.forEach(m => balance[m.id] = 0);
    (balRows || []).forEach(row=>{
      if(row.currency === CURRENCY) balance[row.member_id] = Number(row.balance);
    });

    const balEl = document.getElementById("balanceList");
    if(balEl){
      balEl.innerHTML = memberRows.map(m=>{
        const amt = balance[m.id] || 0;
        const cls = amt > 0.05 ? "pos" : amt < -0.05 ? "neg" : "zero";
        const label = amt > 0.05 ? t("summary.owedLabel", {amount: SYM+formatAmt(amt)+conversionHint(amt)}) : amt < -0.05 ? t("summary.oweLabel", {amount: SYM+formatAmt(Math.abs(amt))+conversionHint(Math.abs(amt))}) : t("summary.settledShort");
        return `<div class="balance-row"><span>${escapeHtml(m.name)}</span><span class="amt ${cls}">${label}</span></div>`;
      }).join("");
    }

    // myMember 偶爾會在 loadMembers() 還沒跑完時就先被 Realtime 觸發的
    // refreshExpenses() 呼叫到這裡，這幾行「我自己」相關的畫面沒防呆
    // 直接讀 myMember.id 會整個 crash 掉，先跳過、等 myMember 準備好
    // 之後下一次渲染自然會補上。
    if(myMember){
      const myAmt = balance[myMember.id] || 0;
      // 臺幣的總額只顯示到元（v1052），差不到 0.5 元就當作兩清
      const tinyBal = CURRENCY === "TWD" ? 0.5 : 0.05;
      const myCls = myAmt > tinyBal ? "pos" : myAmt < -tinyBal ? "neg" : "zero";
      // 節日彩蛋：只在這次畫面更新是因為多了一筆還款、讓我從有欠款變成結清時才播
      const justSettled = myCls === "zero" && lastMyBalanceCls && lastMyBalanceCls !== "zero"
        && lastRepaymentCount !== null && (repayments || []).length > lastRepaymentCount;
      if(justSettled && window.splitbillHolidayCelebrate) window.splitbillHolidayCelebrate();
      lastMyBalanceCls = myCls;
      lastRepaymentCount = (repayments || []).length;
      const myAbs = Math.abs(myAmt);
      const myBalanceAmtEl = document.getElementById("myBalanceAmt");
      if(myBalanceAmtEl){
        if(myCls === "zero"){
          myBalanceAmtEl.innerHTML = t("summary.settledCheer");
        } else {
          myBalanceAmtEl.innerHTML = myCls === "pos"
            ? t("summary.owedLabel", {amount: SYM+fmtList(myAbs)+conversionHint(myAbs)})
            : t("summary.oweLabel", {amount: SYM+fmtList(myAbs)+conversionHint(myAbs)});
        }
        myBalanceAmtEl.className = "my-balance-amt " + myCls;
        // 金額文字（例如「精算済み🎉」）是這裡非同步渲染出來的，比頁面
        // 一開始設定標題文字晚很多；旁邊 myBalanceLabel 那時候量測可用
        // 寬度用的還是還沒放大金額文字前的舊寬度，這裡金額確定之後要
        // 再校正一次，不然日文幣別名稱較長時還是可能撞在一起或跳行。
        if(typeof window.fitTextToOneLine === "function"){
          const balanceLabelEl = document.getElementById("myBalanceLabel");
          if(balanceLabelEl) window.fitTextToOneLine(balanceLabelEl, 11);
        }
      }

      const myBalanceEl = document.getElementById("myBalance");
      if(myBalanceEl){
        myBalanceEl.className = "my-balance " + myCls;
        void myBalanceEl.offsetWidth;
        myBalanceEl.classList.add("pulse");
      }

      if(myCls === "zero" && lastBalanceCls !== null && lastBalanceCls !== "zero"){
        fireConfetti();
      }
      lastBalanceCls = myCls;
    }

    chartExpensesCache = expenses;
    chartRepaymentsCache = repayments;
    updateSpendChart();
    renderCategoryDonutChart(expenses);

    // 這兩個畫面用的是同一份債務資料，算一次共用，不用各自重算一遍
    // buildDebtMatrix()（要重新掃過全部支出/還款，資料一多會是浪費）。
    const owedForRender = buildDebtMatrix(expenses, repayments);
    renderSettlement(expenses, repayments, owedForRender);
    renderDebtMatrix(expenses, repayments, owedForRender);
  }

  // 派派（shared-ui.js 的 sbRenderNag）：你欠某人太久就出來情勒；別人欠你太久就問要不要幫你催。
  // 取代以前「上次結清是 N 天前」那條只看還款日期、跟你欠誰無關的提醒。
  function renderSettleReminder(expenses, repayments){
    // v1052：派派的「該還錢了」卡片只放在分帳首頁（全組淨額裡你那一列），幣別頁不再出現
    const banner = document.getElementById("settleReminderBanner");
    if(banner){ banner.innerHTML = ""; banner.classList.add("hidden"); }
    if(!myMember) return;
    // 派派在這個幣別講一件事（兩清了、別人欠你多少、這個月分到多少）；一次開頁只講一次
    if(!paiCurDone && window.sbPai){
      paiCurDone = true;
      window.sbPai.curMoments({ currency: CURRENCY, label: CURRENCY_LABEL, myId: myMember.id, expenses, repayments });
    }
  }
  let paiCurDone = false;
  // 打開兩個人之間的往來明細（裡面有記錄還款、複製轉帳資訊、提醒對方），並捲過去
  function openPairFromNag(debtorId, creditorId){
    const summaryTab = document.querySelector('#mainAppTabs .app-tab[data-tab="summary"]');
    if(summaryTab && !summaryTab.classList.contains("active")) summaryTab.click();
    showPairDetail(debtorId, creditorId, cachedExpenses, cachedRepayments);
    const detail = document.getElementById("matrixDetail");
    // 等圖表、清單畫完再捲（太早捲的話，後面畫出來的內容會把明細往下推）
    // 直接捲到「記錄還款／複製轉帳資訊／提醒對方」那排按鈕（往來紀錄可能很長，按鈕在最下面）
    if(detail) setTimeout(() => requestAnimationFrame(() => {
      const target = detail.querySelector(".debt-repay-action-wrap") || detail;
      target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: target === detail ? "start" : "center" });
    }), 450);
  }

  // ==========================================================
  // 錢花去哪（類別長條）和收在下面的花錢習慣
  // ==========================================================
  let donutScope = "all"; // "all" | "my"
  let donutTimeRange = "all"; // "all" | "week" | "month" | "year" | "custom"

  // 依「近一週/近一月/近一年」算出 YYYY-MM-DD 起始日；自訂區間則讀兩個
  // date input 的值。跟支出歷史篩選（filterFrom/filterTo）用同一套字串
  // 比對方式（expense_date 本來就是 YYYY-MM-DD，字串排序＝時間排序）。
  function getDonutDateBounds(){
    const todayStr = sbIsoDay(new Date());
    if(donutTimeRange === "week"){
      const d = new Date(); d.setDate(d.getDate() - 7);
      return { from: sbIsoDay(d), to: todayStr };
    }
    if(donutTimeRange === "month"){
      const d = new Date(); d.setMonth(d.getMonth() - 1);
      return { from: sbIsoDay(d), to: todayStr };
    }
    if(donutTimeRange === "year"){
      const d = new Date(); d.setFullYear(d.getFullYear() - 1);
      return { from: sbIsoDay(d), to: todayStr };
    }
    if(donutTimeRange === "custom"){
      const fromEl = document.getElementById("donutCustomFrom");
      const toEl = document.getElementById("donutCustomTo");
      return { from: fromEl ? fromEl.value : "", to: toEl ? toEl.value : "" };
    }
    return { from: "", to: "" }; // all
  }

  // 這一筆算多少：全團＝整筆，我的＝我分攤的
  function scopeAmt(e){
    if(donutScope !== "my") return Number(e.amount) || 0;
    const x = (e.shares || []).find(s => s.member_id === (myMember && myMember.id));
    return x ? (Number(x.amount) || 0) : 0;
  }
  const uiLocale = () => ({ "zh-Hant": "zh-TW", ja: "ja-JP", en: "en-US" }[typeof getLang === "function" ? getLang() : "zh-Hant"] || "zh-TW");
  const habitBlock = (title, unit, body, hint) => `<div class="wd-block"><div class="cat-bar-head wd-head"><span>${escapeHtml(title)}</span>${unit ? `<span class="wd-unit">${escapeHtml(unit)}</span>` : ""}</div>${body}${hint ? `<p class="cat-bar-hint">${escapeHtml(hint)}</p>` : ""}</div>`;
  const isoToDate = d => new Date(d + "T00:00:00");
  const wkOf = d => (isoToDate(d).getDay() + 6) % 7;   // 0＝週一

  // 花錢習慣：每天或星期幾、常一起分帳的人、常記的品項。list 是類別長條用的同一批帳
  (function(){
    const fold = document.getElementById("habitFold");
    if(!fold) return;
    let saved = null;
    try{ saved = localStorage.getItem("sb_fold_habit"); }catch(e){}
    fold.open = saved === null ? window.matchMedia("(min-width: 1100px)").matches : saved === "1";
    fold.addEventListener("toggle", () => { try{ localStorage.setItem("sb_fold_habit", fold.open ? "1" : "0"); }catch(e){} });
  })();
  function renderHabits(list){
    const fold = document.getElementById("habitFold"), box = document.getElementById("habitWrap");
    if(!fold || !box) return;
    const use = (list || []).filter(e => e.expense_date && scopeAmt(e) > 0.01);
    const days = use.map(e => e.expense_date).sort();
    const span = days.length ? Math.round((isoToDate(days[days.length - 1]) - isoToDate(days[0])) / 86400000) + 1 : 0;
    // 三週以內（一趟旅行、近一週）：每個星期幾最多出現三次，看不出習慣，改畫每天花多少
    box.innerHTML = (span && span <= 21 ? perDayHtml(use, days[0], span) : weekdayHtml(use)) + pairsHtml(list || []) + topItemsHtml(list || []);
    fold.hidden = !box.innerHTML;
    wirePerDay(box);
  }

  function perDayHtml(list, first, span){
    const sum = {}, n = {};
    list.forEach(e => { sum[e.expense_date] = (sum[e.expense_date] || 0) + scopeAmt(e); n[e.expense_date] = (n[e.expense_date] || 0) + 1; });
    if(Object.keys(sum).length < 2) return "";
    const fmt = new Intl.DateTimeFormat(uiLocale(), { month: "numeric", day: "numeric", weekday: "short" });
    const all = Array.from({ length: span }, (_, i) => { const d = isoToDate(first); d.setDate(d.getDate() + i); const k = toDateStr(d); return { k, d, v: sum[k] || 0, n: n[k] || 0 }; });
    const max = Math.max(...all.map(x => x.v), 1), top = all.findIndex(x => x.v === max), every = Math.ceil(span / 7);
    const say = (x, key) => t(key, { d: fmt.format(x.d), amt: SYM + formatAmt(Math.round(x.v)), n: x.n });
    const cols = all.map((x, i) => `<button type="button" class="dy-col${i === top ? " is-picked" : ""}" aria-pressed="${i === top}" data-say="${escapeHtml(say(x, "currency.wdAria"))}" aria-label="${escapeHtml(say(x, "currency.wdAria"))}" title="${escapeHtml(say(x, "currency.wdAria"))}"><span class="dy-bar"><i style="height:${(x.v / max * 100).toFixed(1)}%"></i></span><span class="dy-d">${i % every ? "" : flowDay(x.k)}</span></button>`).join("");
    return habitBlock(t("currency.dyTitle"), "", `<p class="dy-say" aria-live="polite">${escapeHtml(say(all[top], "currency.dyTop"))}</p><div class="dy-row" style="--n:${span}">${cols}</div>`);
  }
  function wirePerDay(box){
    const say = box.querySelector(".dy-say"), cols = [...box.querySelectorAll(".dy-col")];
    cols.forEach(b => b.addEventListener("click", () => {
      cols.forEach(x => { x.classList.toggle("is-picked", x === b); x.setAttribute("aria-pressed", String(x === b)); });
      say.textContent = b.dataset.say;
    }));
  }

  // 星期 × 時段：第一列是每個星期幾的合計（用帳上的日期）；下面的時段只看得到記帳時間，所以只算當天記的帳
  function weekdayHtml(list){
    const wd = [0, 0, 0, 0, 0, 0, 0], wdN = [0, 0, 0, 0, 0, 0, 0];
    const grid = Array.from({ length: 5 }, () => new Array(7).fill(0)), gn = Array.from({ length: 5 }, () => new Array(7).fill(0));
    const bandOf = h => h >= 5 && h < 11 ? 0 : h < 14 && h >= 11 ? 1 : h >= 14 && h < 17 ? 2 : h >= 17 && h < 22 ? 3 : 4;
    let used = 0;
    list.forEach(e => {
      const amt = scopeAmt(e), w = wkOf(e.expense_date);
      wd[w] += amt; wdN[w]++;
      const c = e.created_at ? new Date(e.created_at) : null;
      if(!c || isNaN(c)) return;
      const h = c.getHours();
      let same = sbIsoDay(c) === e.expense_date;
      // 凌晨記、帳上寫前一天的宵夜也算
      if(!same && h < 5){ const p = new Date(c); p.setDate(p.getDate() - 1); same = sbIsoDay(p) === e.expense_date; }
      if(!same) return;
      grid[bandOf(h)][w] += amt; gn[bandOf(h)][w]++; used++;
    });
    if(list.length < 5 || wdN.filter(n => n > 0).length < 2) return "";
    const wkName = i => t("currency.wd" + i), top = wd.indexOf(Math.max(...wd)), all = wd.reduce((a, b) => a + b, 0);
    // 格子很窄（手機一格約 38px）：不放貨幣符號，一萬以上縮寫（1.2萬／12K）；完整金額在 title／aria
    const short = v => v >= 10000 ? new Intl.NumberFormat(uiLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(v) : Math.round(v).toLocaleString(uiLocale());
    const say = i => escapeHtml(t("currency.wdAria", { d: wkName(i), amt: SYM + formatAmt(Math.round(wd[i])), n: wdN[i] }));
    let cells = `<span></span>` + wd.map((v, i) => `<span class="tod-wd">${escapeHtml(wkName(i))}</span>`).join("")
      + `<span class="tod-b">${escapeHtml(t("currency.wdAll"))}</span>` + wd.map((v, i) => `<b class="tod-sum${i === top ? " is-top" : ""}" role="img" aria-label="${say(i)}" title="${say(i)}">${v > 0 ? short(v) : "—"}</b>`).join("");
    const withBands = used >= 8;
    if(withBands){
      const max = Math.max(...grid.flat(), 1);
      const bands = t("currency.todBands").split(","), bandsL = t("currency.todBandsLong").split(",");
      grid.forEach((r, b) => {
        cells += `<span class="tod-b">${escapeHtml(bands[b] || "")}</span>` + r.map((v, w) => {
          const aria = escapeHtml(t("currency.todAria", { d: wkName(w), band: bandsL[b] || "", amt: SYM + formatAmt(Math.round(v)), n: gn[b][w] }));
          return `<i class="tod-c" role="img" aria-label="${aria}" title="${aria}" style="--a:${v > 0 ? (0.12 + Math.sqrt(v / max) * 0.88).toFixed(2) : 0}"></i>`;
        }).join("");
      });
    }
    return habitBlock(t("currency.todTitle"), SYM.trim(), `<div class="tod-grid">${cells}</div>`,
      t("currency.wdSummary", { d: wkName(top), p: Math.round((wd[5] + wd[6]) / all * 100) + "%" }) + (withBands ? "・" + t("currency.todHint") : ""));
  }

  // 最常一起分帳：同一筆裡都有份就算一次，前 5 組。每一組都一樣多（每筆都是大家一起分）就不畫
  function pairsHtml(list){
    const cnt = {}, myId = myMember && myMember.id;
    list.forEach(e => {
      const ids = [...new Set((e.shares || []).filter(s => (Number(s.amount) || 0) > 0.004).map(s => s.member_id))].sort();
      for(let i = 0; i < ids.length; i++) for(let j = i + 1; j < ids.length; j++){ const k = ids[i] + "|" + ids[j]; cnt[k] = (cnt[k] || 0) + 1; }
    });
    const rows = Object.entries(cnt).map(([k, n]) => { const [a, b] = k.split("|"); return b === myId ? { a: b, b: a, n } : { a, b, n }; }).sort((x, y) => y.n - x.n);
    if(rows.length < 3 || rows[0].n === rows[rows.length - 1].n) return "";
    const nm = id => id === myId ? t("dash.me") : (memberById[id] || "?");
    return habitBlock(t("currency.pairTitle"), "", `<div class="pr-rows">${rows.slice(0, 5).map(x => `<div class="pr-row"><span class="pr-n">${escapeHtml(t("currency.pairNames", { a: nm(x.a), b: nm(x.b) }))}</span><span class="cat-bar-track" aria-hidden="true"><i style="width:${(x.n / rows[0].n * 100).toFixed(1)}%"></i></span><span class="pr-v">${escapeHtml(t("dash.bills", { n: x.n }))}</span></div>`).join("")}</div>`);
  }

  function topItemsHtml(list){
    const n = {};
    list.forEach(e => { const k = (splitExpenseTitleAndNote(e.description || "", e.note || "").title || "").trim(); if(k) n[k] = (n[k] || 0) + 1; });
    const top = Object.entries(n).filter(x => x[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return top.length ? `<div class="spending-insight-row spending-insight-row-top">
      <span class="spending-insight-label">${t("currency.insightTopItemsLabel")}</span>
      <span class="spending-insight-top-list">${top.map(([title, count]) => `<span class="spending-insight-top-chip">${escapeHtml(title)} ×${count}</span>`).join("")}</span>
    </div>` : "";
  }

  function renderCategoryDonutChart(expenses){
    const wrap = document.getElementById("categoryDonutWrap");
    if(!wrap) return;
    renderHabits([]);
    let expList = expenses || chartExpensesCache || [];
    const { from, to } = getDonutDateBounds();
    if(from) expList = expList.filter(e => e.expense_date >= from);
    if(to) expList = expList.filter(e => e.expense_date <= to);
    if(!expList.length){
      wrap.innerHTML = `<p class="filter-hint">${t("currency.noExpensesInPeriod")}</p>`;
      return;
    }

    const myId = myMember && myMember.id;
    const filteredExp = donutScope === "my"
      ? expList.filter(e => (e.shares || []).some(s => s.member_id === myId))
      : expList;

    if(!filteredExp.length){
      wrap.innerHTML = `<p class="filter-hint">${donutScope === "my" ? t("currency.noRelatedExpenses") : t("currency.noExpenseRecords")}</p>`;
      return;
    }

    const catMap = {};
    let totalAmt = 0;

    filteredExp.forEach(e => {
      const meta = (window.getCategoryMeta && window.getCategoryMeta(e.description, e.note, e.category)) || { icon: sbIcon("receipt"), name: t("currency.generalExpenseFallback"), type: "general", color: "#868E96" };
      let amt = 0;
      if(donutScope === "my"){
        const myShare = (e.shares || []).find(s => s.member_id === myId);
        amt = myShare ? (Number(myShare.amount) || 0) : 0;
      } else {
        amt = Number(e.amount) || 0;
      }
      if(amt > 0.01){
        totalAmt += amt;
        if(!catMap[meta.type]){
          catMap[meta.type] = {
            type: meta.type,
            name: meta.name,
            icon: meta.icon,
            color: meta.color || "#868E96",
            amount: 0,
            count: 0
          };
        }
        catMap[meta.type].amount += amt;
        catMap[meta.type].count += 1;
      }
    });

    const catList = Object.values(catMap).sort((a, b) => b.amount - a.amount);
    if(!catList.length || totalAmt <= 0.01){
      wrap.innerHTML = `<p class="filter-hint">${t("currency.noValidExpenseAmount")}</p>`;
      return;
    }

    // 類別長條（跟首頁同一種圖）：長度＝金額；細線＝前一段同樣長度的期間，看得出比之前多還少
    // 「全部」或沒有起日的自訂期間沒有「前一段」，就不畫細線
    const prevCat = {};
    let hasPrev = false;
    if(from && to){
      const dayMs = 86400000, f = Date.parse(from), tt = Date.parse(to);
      if(!isNaN(f) && !isNaN(tt) && tt >= f){
        const len = Math.round((tt - f) / dayMs) + 1;
        const pFrom = sbIsoDay(new Date(f - len * dayMs)), pTo = sbIsoDay(new Date(f - dayMs));
        (expenses || chartExpensesCache || []).filter(e => e.expense_date >= pFrom && e.expense_date <= pTo).forEach(e => {
          let amt = 0;
          if(donutScope === "my"){ const s = (e.shares || []).find(x => x.member_id === myId); amt = s ? (Number(s.amount) || 0) : 0; }
          else amt = Number(e.amount) || 0;
          if(amt <= 0.01) return;
          const meta = (window.getCategoryMeta && window.getCategoryMeta(e.description, e.note, e.category)) || { type: "general" };
          prevCat[meta.type] = (prevCat[meta.type] || 0) + amt;
          hasPrev = true;
        });
      }
    }
    const barMax = Math.max(1, ...catList.map(c => Math.max(c.amount, prevCat[c.type] || 0)));
    const rowsHtml = catList.map((cat, idx) => {
      const pct = ((cat.amount / totalAmt) * 100).toFixed(1);
      const prev = prevCat[cat.type] || 0;
      const diff = prev > 0 ? Math.round((cat.amount - prev) / prev * 100) : null;
      const aria = `${cat.name} ${SYM}${formatAmt(cat.amount)}，${pct}%` + (diff != null ? "，" + t("currency.catVsPrev", { p: (diff > 0 ? "+" : "") + diff + "%" }) : "");
      return `<button type="button" class="cat-bar-row" data-type="${cat.type}" aria-label="${escapeHtml(aria)}" style="--d:${idx * 50}ms">
          <span class="cat-bar-name"><span class="donut-legend-dot" style="background:${cat.color};"></span><span class="donut-legend-icon">${cat.icon}</span><span class="cat-bar-label">${escapeHtml(cat.name)}</span></span>
          <span class="cat-bar-track" aria-hidden="true"><i style="width:${(cat.amount / barMax * 100).toFixed(1)}%;background:${cat.color}"></i>${prev > 0 ? `<b style="left:${(prev / barMax * 100).toFixed(1)}%"></b>` : ""}</span>
          <span class="cat-bar-v"><b>${SYM}${formatAmt(cat.amount)}</b><span>${pct}%</span></span>
        </button>`;
    }).join("");

    wrap.innerHTML = `
      <div class="cat-bar-head"><span>${donutScope === "my" ? t("currency.myExpenseLabel") : t("currency.groupTotalLabel")}</span><b>${SYM}${formatAmt(totalAmt)}</b><span>${t("currency.categoryCountUnit", {count: catList.length})}</span></div>
      ${hasPrev ? `<p class="cat-bar-hint">${escapeHtml(t("currency.catPrevHint"))}</p>` : ""}
      <div class="cat-bars">${rowsHtml}</div>
    `;
    renderHabits(filteredExp);

    // 點一類：打開這一類的支出明細
    wrap.querySelectorAll(".cat-bar-row").forEach(item => {
      const cat = catList.find(c => c.type === item.dataset.type);
      if(!cat) return;
      item.addEventListener("click", () => showCategoryExpensesModal(cat.type, cat.name, cat.icon, cat.color));
    });
  }

  // ---------- 類別支出明細視窗 (Category Detail Modal) ----------
  function showCategoryExpensesModal(catType, catName, catIcon, catColor){
    const modal = document.getElementById("categoryExpensesModal");
    if(!modal) return;

    const myId = myMember && myMember.id;
    let expList = (cachedExpenses && cachedExpenses.length) ? cachedExpenses : (chartExpensesCache || []);
    const { from: catFrom, to: catTo } = getDonutDateBounds();
    if(catFrom) expList = expList.filter(e => e.expense_date >= catFrom);
    if(catTo) expList = expList.filter(e => e.expense_date <= catTo);
    const isMyScope = donutScope === "my";

    // 篩選出該類別的支出紀錄（依日期新到舊排序）
    const matchingExpenses = expList.filter(e => {
      const meta = (window.getCategoryMeta && window.getCategoryMeta(e.description, e.note, e.category)) || { type: "general" };
      if(meta.type !== catType) return false;
      if(isMyScope){
        return (e.shares || []).some(s => s.member_id === myId);
      }
      return true;
    }).sort((a, b) => (b.expense_date || "").localeCompare(a.expense_date || "") || (b.created_at || "").localeCompare(a.created_at || ""));

    // 計算該類別總額
    let catTotal = 0;
    matchingExpenses.forEach(e => {
      if(isMyScope){
        const myShare = (e.shares || []).find(s => s.member_id === myId);
        catTotal += myShare ? (Number(myShare.amount) || 0) : 0;
      } else {
        catTotal += Number(e.amount) || 0;
      }
    });

    // 更新 Header
    const iconEl = document.getElementById("catModalIcon");
    const nameEl = document.getElementById("catModalName");
    const subEl = document.getElementById("catModalSub");
    if(iconEl) iconEl.innerHTML = catIcon || sbIcon("receipt");
    if(nameEl) nameEl.textContent = catName || t("currency.categoryExpenseFallback");
    if(subEl) subEl.textContent = t("currency.categoryModalSubtitle", {scope: isMyScope ? t("currency.myExpenseScope") : t("currency.groupExpenseScope"), count: matchingExpenses.length, total: SYM+formatAmt(catTotal)});

    const listEl = document.getElementById("catModalList");
    if(listEl){
      if(!matchingExpenses.length){
        listEl.innerHTML = emptyStateHTML(sbIcon("inbox"), t("currency.noExpensesShort"), t("currency.categoryNoExpensesDesc"));
      } else {
        listEl.innerHTML = matchingExpenses.map(e => {
          const { title, note } = splitExpenseTitleAndNote(e.description, e.note);
          const formattedTime = formatTime(e.created_at, e.expense_date);
          const dateStr = e.expense_date + (formattedTime ? " " + formattedTime : "");

          const payers = e.payers || [];
          const shares = e.shares || [];

          // 付款人：只出現氣泡頭貼
          const payersAvatarsHtml = payers.map(p => {
            const m = (memberRows || activeMembers || []).find(mem => mem.id === p.member_id) || { id: p.member_id, name: (memberById && memberById[p.member_id]) || t("common.memberFallback") };
            return `<span class="cat-exp-avatar-bubble" title="${escapeHtml(t("currency.payerTooltip", {name: m.name, extra: payers.length > 1 ? ` (${SYM}${formatAmt(p.amount)})` : ''}))}">${renderAvatarHTML(m, "avatar-xs")}</span>`;
          }).join("");

          // 應付人：只出現氣泡頭貼
          const sharesAvatarsHtml = shares.map(s => {
            const m = (memberRows || activeMembers || []).find(mem => mem.id === s.member_id) || { id: s.member_id, name: (memberById && memberById[s.member_id]) || t("common.memberFallback") };
            const isMe = s.member_id === myId;
            const extra = (isMe ? t("common.meSuffix") : '') + (shares.length > 1 ? ` (${SYM}${formatAmt(s.amount)})` : '');
            return `<span class="cat-exp-avatar-bubble ${isMe ? 'is-me' : ''}" title="${escapeHtml(t("currency.shareTooltip", {name: m.name, extra}))}">${renderAvatarHTML(m, "avatar-xs")}</span>`;
          }).join("");

          let myShareBadge = "";
          const myShare = shares.find(s => s.member_id === myId);
          if(myShare && Number(myShare.amount) > 0){
            myShareBadge = `<div class="cat-exp-my-share">${t("currency.myShareLabel", {amount: SYM+formatAmt(myShare.amount)})}</div>`;
          }

          return `
            <div class="cat-exp-card" data-id="${e.id}">
              <div class="cat-exp-card-top">
                <div class="cat-exp-info-col">
                  <div class="cat-exp-date"><span class="cat-exp-date-icon"><span class="sb-ico" style="--ico:var(--ico-calendar)" aria-hidden="true"></span></span> ${dateStr}</div>
                  <div class="cat-exp-title">${escapeHtml(title)}</div>
                </div>
                <div class="cat-exp-amt-col">
                  <div class="cat-exp-total-amt">${SYM}${formatAmt(e.amount)}</div>
                  ${myShareBadge}
                </div>
              </div>
              <div class="cat-exp-card-bottom">
                <div class="cat-exp-avatar-row">
                  <span class="cat-exp-row-label">${t("currency.paymentRowLabel")}</span>
                  <div class="cat-exp-avatar-stack">${payersAvatarsHtml || "—"}</div>
                </div>
                <div class="cat-exp-avatar-row">
                  <span class="cat-exp-row-label">${t("currency.oweRowLabel")}</span>
                  <div class="cat-exp-avatar-stack">${sharesAvatarsHtml || "—"}</div>
                </div>
              </div>
            </div>
          `;
        }).join("");
      }
    }

    // 關閉其他可能開啟中的彈窗
    document.querySelectorAll(".calc-modal.show, .modal.show").forEach(m => {
      if(m !== modal) m.classList.remove("show");
    });

    modal.classList.add("show");
  }

  const catModalCloseBtn = document.getElementById("catModalCloseBtn");
  if(catModalCloseBtn){
    catModalCloseBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      const modal = document.getElementById("categoryExpensesModal");
      if(modal) modal.classList.remove("show");
    });
  }
  const donutScopeTabs = document.getElementById("donutScopeTabs");
  if(donutScopeTabs){
    donutScopeTabs.querySelectorAll(".donut-scope-tab").forEach(tab => {
      tab.addEventListener("click", ()=>{
        donutScopeTabs.querySelectorAll(".donut-scope-tab").forEach(t => t.classList.remove("active"));
        tab.classList.add("active");
        donutScope = tab.dataset.scope || "all";
        renderCategoryDonutChart(chartExpensesCache);
      });
    });
  }

  // ---- 錢花去哪：時間區間篩選（全部/近一週/近一月/近一年/自訂）----
  const donutTimeRangeBtn = document.getElementById("donutTimeRangeBtn");
  const donutTimeRangeMenu = document.getElementById("donutTimeRangeMenu");
  const donutTimeRangeText = document.getElementById("donutTimeRangeText");
  const donutCustomRangeRow = document.getElementById("donutCustomRangeRow");
  const donutCustomFrom = document.getElementById("donutCustomFrom");
  const donutCustomTo = document.getElementById("donutCustomTo");
  if(donutTimeRangeBtn && donutTimeRangeMenu){
    donutTimeRangeBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      const willOpen = donutTimeRangeMenu.classList.contains("hidden");
      donutTimeRangeMenu.classList.toggle("hidden", !willOpen);
      donutTimeRangeBtn.classList.toggle("open", willOpen);
    });
    donutTimeRangeMenu.querySelectorAll(".chart-gran-option").forEach(opt=>{
      opt.addEventListener("click", ()=>{
        donutTimeRange = opt.dataset.value;
        donutTimeRangeText.textContent = opt.textContent;
        donutTimeRangeMenu.querySelectorAll(".chart-gran-option").forEach(o => o.classList.remove("active"));
        opt.classList.add("active");
        donutTimeRangeMenu.classList.add("hidden");
        donutTimeRangeBtn.classList.remove("open");
        if(donutCustomRangeRow) donutCustomRangeRow.classList.toggle("hidden", donutTimeRange !== "custom");
        renderCategoryDonutChart(chartExpensesCache);
      });
    });
    document.addEventListener("click", (e)=>{
      if(!donutTimeRangeMenu.classList.contains("hidden") && !donutTimeRangeMenu.contains(e.target) && e.target !== donutTimeRangeBtn){
        donutTimeRangeMenu.classList.add("hidden");
        donutTimeRangeBtn.classList.remove("open");
      }
    });
  }
  if(donutCustomFrom) donutCustomFrom.addEventListener("change", () => renderCategoryDonutChart(chartExpensesCache));
  if(donutCustomTo) donutCustomTo.addEventListener("change", () => renderCategoryDonutChart(chartExpensesCache));

  function renderSettlement(expenses, repayments, owed){
    // 跟債務關係表用同一份資料（buildDebtMatrix），
    // 「建議還款方式」的數字才會跟表格上的一致。呼叫端通常已經算好一份
    // 共用傳進來（見下面呼叫處），這裡就不用把所有支出/還款再重算一次；
    // 沒傳的話（保留給其他呼叫方式相容）才自己算。
    owed = owed || buildDebtMatrix(expenses, repayments);
    let tx = [];
    Object.keys(owed).forEach(creditorId=>{
      Object.keys(owed[creditorId]).forEach(debtorId=>{
        const amt = owed[creditorId][debtorId];
        if(amt > 0.05) tx.push({ from: debtorId, to: creditorId, amt });
      });
    });
    // 登入者自己該還的款項排在最上面；同一個還款人的項目也排在一起，
    // 群組之間照該還款人的欠款總額由大到小排序，群組內照金額由大到小排序
    const myId = myMember && myMember.id;
    const groups = {};
    tx.forEach(t => { (groups[t.from] = groups[t.from] || []).push(t); });
    Object.values(groups).forEach(g => g.sort((a,b) => b.amt - a.amt));
    const fromIds = Object.keys(groups).sort((a,b) => {
      const aMine = a === myId ? 1 : 0;
      const bMine = b === myId ? 1 : 0;
      if(aMine !== bMine) return bMine - aMine;
      const aTotal = groups[a].reduce((s,t) => s + t.amt, 0);
      const bTotal = groups[b].reduce((s,t) => s + t.amt, 0);
      return bTotal - aTotal;
    });
    tx = fromIds.flatMap(id => groups[id]);
    // 「記一筆」面板的還款「一鍵帶入」用同一份（不用再抓一次資料）
    window.sbRepaySuggest = { currency: CURRENCY, tx: tx.map(x => ({ from: x.from, to: x.to, amt: roundToCurrency(x.amt, CURRENCY) })) };
  }

  // ---------- debt matrix (債權人 rows × 債務人 columns) ----------

// ============================================================
// 債務計算
// ============================================================
//
// 規則：
// 1. 付款人自己應負擔的部分，不會變成自己欠別人的錢，
//    也不會變成欠別人錢的債務人。
// 2. 多人付款時，先算每個人的「多付 / 少付」，不同筆支出、
//    不同方向的債務彼此不互相抵銷。
// 3. 債務人盡量只還給少數債權人。
// 4. 「建議還款方式」跟「債務關係表」共用同一份 buildDebtMatrix()
//    結果，兩邊數字保證一致。
// ============================================================

// ============================================================
// 債務關係表資料
// ============================================================
//
// 每筆支出 → 個別建立債務
// 還款 → 只沖掉同一對債務
//
// 不會出現：
// A 欠 B
// B 欠 C
// 最後表格卻變成 A 欠 C
// ============================================================

// ============================================================
// 單筆支出的淨額拆算 + 事件時間軸債務矩陣
// ============================================================
// computeExpenseNets() / computeExpenseDebts() / buildDebtMatrix() 搬到
// currencies.js 了（currency.html 跟 summary.html 都會載入），這樣個人
// 資料卡的「跟你的關係」才能跟這裡的「逐筆債務表」呼叫同一套演算法、
// 保證數字一致。這幾個名字在這支檔案裡還是可以直接當全域函式呼叫
// （currencies.js 比 app.js 先載入），下面所有呼叫端都不用改。
// ============================================================

// ============================================================
// 債務關係表
// ============================================================

// 表頭/表身的姓名格子最多顯示 5 個字，超過就留前 4 個字加一個 * 代表
// 還有被截掉的部分，格子才不會被長名字撐得忽大忽小。
function truncateNameChars(name, max){
  if(!name) return name;
  return name.length > max ? name.slice(0, max - 1) + "*" : name;
}

// 網頁上的債務關係表（renderDebtMatrix）跟「匯出矩陣圖」（
// renderSettlementImageCanvas）曾經各自算一次「這張表要顯示哪些人、
// 排列順序」，導致自己排第一個、以及「只看跟我相關」篩選這兩件事只有
// 網頁版有做，匯出的圖沒有跟著做，兩邊看起來不一樣。抽出來共用同一個
// 函式，兩邊呼叫都保證排序/篩選結果一致。
function computeDebtMatrixIds(owed){
  const allIds = memberRows.map(m => m.id);

  // 自己排在第一個，一打開就先看到跟自己有關的那一行/列。
  // 「顯示已退出／已銷毀成員」偏好關掉時，memberRows 可能把自己這筆
  // （若剛好也標了已退出）濾掉，所以自己一定要強制留著，owed 本身不受
  // memberRows 篩選影響，補回來一樣抓得到正確金額。
  if(myMember && myMember.id){
    const meIdx = allIds.indexOf(myMember.id);
    if(meIdx === -1){
      allIds.unshift(myMember.id);
    } else if(meIdx > 0){
      allIds.splice(meIdx, 1);
      allIds.unshift(myMember.id);
    }
  }

  // 「只看跟我相關」：把矩陣縮到只剩我自己，以及跟我之間有欠款往來
  // （不管我欠他還是他欠我）的人，人數多的群組不用面對一大片空格子。
  let ids = allIds;
  if(matrixShowOnlyMine && myMember && myMember.id){
    const relatedIds = new Set([myMember.id]);
    allIds.forEach(otherId => {
      if(otherId === myMember.id) return;
      const oweMe = (owed[myMember.id] && owed[myMember.id][otherId]) || 0;
      const iOwe = (owed[otherId] && owed[otherId][myMember.id]) || 0;
      if(oweMe > 0.05 || iOwe > 0.05) relatedIds.add(otherId);
    });
    ids = allIds.filter(id => relatedIds.has(id));
  }

  return { allIds, ids };
}

function renderDebtMatrix(
  expenses,
  repayments,
  owed
){

  const table =
    document.getElementById(
      "debtMatrix"
    );

  if(!table){
    console.warn(
      "找不到 #debtMatrix，無法顯示債務表"
    );
    return;
  }


  // ----------------------------------------------------------
  // 取得債務資料（呼叫端通常已經算好一份共用傳進來，跟 renderSettlement()
  // 是同一份資料，不用每次重新整理都把所有支出/還款再算一次；沒傳的話
  // 才自己算，保留給其他呼叫方式相容）
  // ----------------------------------------------------------

  owed = owed || buildDebtMatrix(
    expenses,
    repayments
  );


  const { allIds, ids } = computeDebtMatrixIds(owed);

  // 統計逐筆債務表中的總欠款筆數與個人欠款/被欠概況
  let totalActiveDebts = 0;
  let myMatrixIOweTotal = 0;
  let myMatrixIOweCount = 0;
  let myMatrixOwedMeTotal = 0;
  let myMatrixOwedMeCount = 0;
  const myCurrentId = myMember && myMember.id;

  allIds.forEach(c => {
    allIds.forEach(d => {
      if(c === d) return;
      const amt = (owed[c] && owed[c][d]) || 0;
      if(amt > 0.05){
        totalActiveDebts++;
        if(myCurrentId && d === myCurrentId){
          myMatrixIOweTotal += amt;
          myMatrixIOweCount++;
        }
        if(myCurrentId && c === myCurrentId){
          myMatrixOwedMeTotal += amt;
          myMatrixOwedMeCount++;
        }
      }
    });
  });
  window.cachedDetailedDebtCount = totalActiveDebts;

  // 熱圖用：找出整張表裡金額最大的一格，其他格子的顏色都相對這個最大值
  // 算比例，才能做出「越紅欠越多」這種連續漸層，而不是只有幾檔固定深淺。
  let maxDebtAmount = 0;
  ids.forEach(c => {
    ids.forEach(d => {
      if(c === d) return;
      const amt = (owed[c] && owed[c][d]) || 0;
      if(amt > maxDebtAmount) maxDebtAmount = amt;
    });
  });
  // 單一玫瑰紅色系（跟 app 其他地方「欠款=紅/粉紅」的既定配色語言一致，
  // 例如 balance-chip.is-owe、刪除按鈕 hover），只用深淺表示金額比例，不
  // 摻黃色。文字不跟著底色深淺算同一色相，統一用白字或深紅字兩檔，跟
  // 色塊深淺分開處理，數字才會一直清楚。參數算法抽到 debtHeatParams()，
  // 跟匯出圖片（renderSettlementImageCanvas）共用同一份，兩邊顏色才會
  // 永遠對得起來。
  // 跟我有關的格子改用方向色（跟匯出圖片同一套）：別人欠我＝綠、我欠別人＝紅，
  // 深淺以「跟我有關的格子」裡最大的一筆為基準；別人之間的帳淺灰。
  // 沒有登入成員時（理論上不會）退回原本的玫瑰紅熱圖。
  const meId = myMember && myMember.id;
  let maxMineAmount = 0;
  if(meId) ids.forEach(id => {
    maxMineAmount = Math.max(maxMineAmount, (owed[meId] && owed[meId][id]) || 0, (owed[id] && owed[id][meId]) || 0);
  });
  function debtCellKind(creditorId, debtorId){
    if(!meId) return "";
    return creditorId === meId ? "is-owes-me" : debtorId === meId ? "is-i-owe" : "is-other";
  }
  function debtHeatStyle(amount, creditorId, debtorId){
    const kind = debtCellKind(creditorId, debtorId);
    if(kind){
      const C = getSettlementImageColors(isSettlementDarkTheme());
      if(kind === "is-other") return `background:${C.otherCell};color:${C.otherText};font-weight:500;`;
      const ratio = maxMineAmount > 0 ? Math.min(1, amount / maxMineAmount) : 0;
      const fill = kind === "is-owes-me" ? C.positiveFill : C.negativeFill;
      const strong = ratio > 0.45;
      return `background:color-mix(in srgb, ${fill} ${Math.round(18 + ratio * 72)}%, var(--card));` +
        `color:${strong ? "#FFFFFF" : (kind === "is-owes-me" ? C.positive : C.negative)};font-weight:${strong ? 700 : 600};`;
    }
    const p = debtHeatParams(amount, maxDebtAmount, isSettlementDarkTheme());
    const bg = `color-mix(in srgb, hsl(${p.hue}, 82%, ${p.bgLightness}%) ${p.bgPct.toFixed(0)}%, var(--card))`;
    return `background:${bg};color:${p.fg};font-weight:${p.fontWeight};`;
  }


  // ----------------------------------------------------------
  // 表頭
  // ----------------------------------------------------------

  let thead =
    "<thead>" +
      "<tr>" +
        '<th class="matrix-corner" colspan="2" rowspan="2"></th>' +
        '<th class="matrix-side-label matrix-top-label" colspan="' +
          ids.length +
        '">' +
          t("currency.debtorHeader") +
        "</th>" +
        '<th rowspan="2">' + t("currency.receivableHeader") + '</th>' +
      "</tr>" +
      "<tr>";

  ids.forEach(id=>{
    const fullName = memberById[id] || "?";
    thead +=
      '<th class="matrix-col-name" title="' +
      escapeHtml(fullName) +
      '">' +
      escapeHtml(
        truncateNameChars(fullName, 5)
      ) +
      "</th>";
  });

  thead +=
    "</tr>" +
    "</thead>";

  // ----------------------------------------------------------
  // 表身
  // ----------------------------------------------------------

  let tbody =
    "<tbody>";

  ids.forEach(
    (creditorId, rowIndex)=>{
      tbody += "<tr>";

      // 左側「債權人」
      if(rowIndex === 0){
        tbody +=
          '<th class="matrix-side-label matrix-left-label" rowspan="' +
          ids.length +
          '">' +
          t("currency.creditorHeader") +
          "</th>";
      }

      // 債權人姓名
      const creditorFullName = memberById[creditorId] || "?";
      tbody +=
        '<th class="matrix-row-name" title="' +
        escapeHtml(creditorFullName) +
        '">' +
        escapeHtml(
          truncateNameChars(creditorFullName, 5)
        ) +
        "</th>";


      let rowTotal = 0;


      // ------------------------------------------------------
      // 每個債務人
      // ------------------------------------------------------

      ids.forEach(
        debtorId=>{

          // 自己對自己
          if(
            debtorId === creditorId
          ){

            tbody +=
              '<td class="matrix-cell matrix-self">' +
              "-" +
              "</td>";

            return;
          }


          const amount =
            (
              owed[creditorId] &&
              owed[creditorId][debtorId]
            ) || 0;

          const debtorFullName = memberById[debtorId] || "?";

          if(amount > 0.05){

            rowTotal += amount;

            tbody +=
              '<td class="matrix-cell has-debt ' + debtCellKind(creditorId, debtorId) + '"' +
                ' style="' + debtHeatStyle(amount, creditorId, debtorId) + '"' +
                ' data-creditor="' +
                creditorId +
                '"' +
                ' data-debtor="' +
                debtorId +
                '"' +
                ' title="' +
                escapeHtml(t("currency.owesTooltip", {debtor: debtorFullName, creditor: creditorFullName, amount: SYM+formatAmt(amount)})) +
                '"' +
              ">" +
                formatAmt(amount) +
                conversionHint(amount) +
              "</td>";

          }
          else{

            // 沒有欠款不代表這兩人之間從來沒有往來——已結清的舊紀錄還是
            // 看得到，所以這格還是要能點開查看，只是不顯示數字而已。
            tbody +=
              '<td class="matrix-cell matrix-cell-settled ' + debtCellKind(creditorId, debtorId) + '"' +
                ' data-creditor="' +
                creditorId +
                '"' +
                ' data-debtor="' +
                debtorId +
                '"' +
                ' title="' +
                escapeHtml(t("currency.settledTooltip", {debtor: debtorFullName, creditor: creditorFullName})) +
                '"' +
              '></td>';

          }

        }
      );


      // ------------------------------------------------------
      // 每一列最後的「應收款」
      // ------------------------------------------------------

      tbody +=
        '<td class="matrix-total">' +

          (
            rowTotal > 0.05
              ? formatAmt(rowTotal) +
                conversionHint(rowTotal)
              : "0"
          ) +

        "</td>";


      tbody +=
        "</tr>";

    }
  );


  tbody +=
    "</tbody>";


  // ----------------------------------------------------------
  // 最下面的「應付款」
  // ----------------------------------------------------------

  let tfoot =
    "<tfoot>" +

      "<tr>" +

        '<th class="matrix-foot-label" colspan="2">' + t("currency.payableFooter") + '</th>';


  ids.forEach(
    debtorId=>{

      let colTotal = 0;


      ids.forEach(
        creditorId=>{

          if(
            creditorId === debtorId
          ){
            return;
          }


          colTotal +=
            (
              owed[creditorId] &&
              owed[creditorId][debtorId]
            ) || 0;

        }
      );


      tfoot +=
        '<td class="matrix-total">' +

          (
            colTotal > 0.05
              ? formatAmt(colTotal) +
                conversionHint(colTotal)
              : "0"
          ) +

        "</td>";

    }
  );


  tfoot +=
    '<td class="matrix-total"></td>' +

    "</tr>" +

    "</tfoot>";


  // ----------------------------------------------------------
  // 寫入 table
  // ----------------------------------------------------------

  table.innerHTML =
    thead +
    tbody +
    tfoot;

  if(typeof syncMatrixFilterMeBtn === "function") syncMatrixFilterMeBtn();


  // ----------------------------------------------------------
  // 滑動表格時固定「債權人」欄（左側前兩欄）
  // ----------------------------------------------------------

  const col1Cell = table.querySelector("tbody .matrix-side-label");
  if(col1Cell){
    const syncCol1Width = () => {
      table.style.setProperty("--matrix-col1-width", col1Cell.getBoundingClientRect().width + "px");
    };
    syncCol1Width();
    // 中文字型是非同步載入的，如果量測時字型還沒載完，寬度會跟字型換好之後的
    // 實際寬度對不上，導致固定欄跟旁邊的欄位中間出現一道縫。單次補量（字型
    // 載完後再量一次）遇到表格當下還隱藏在未顯示的分頁/區塊裡（量到 0 或
    // 舊值）時還是會量不準，改用 ResizeObserver 持續監看這一格的實際寬度，
    // 不管是字型換裝、分頁切換顯示、視窗縮放，寬度一變就重新同步，才不會
    // 卡在錯的寬度上一直到下次重新渲染整張表。
    if(window.ResizeObserver){
      if(col1Cell._matrixCol1Observer) col1Cell._matrixCol1Observer.disconnect();
      const ro = new ResizeObserver(syncCol1Width);
      ro.observe(col1Cell);
      col1Cell._matrixCol1Observer = ro;
    } else if(document.fonts && document.fonts.ready){
      document.fonts.ready.then(syncCol1Width);
    }
  }


  // ----------------------------------------------------------
  // 十字高亮 (Crosshair Hover)
  // ----------------------------------------------------------
  const colHeaders = Array.from(table.querySelectorAll("thead tr:nth-child(2) th.matrix-col-name"));
  table.querySelectorAll("tbody tr").forEach(row => {
    const cells = Array.from(row.querySelectorAll("td.matrix-cell"));
    cells.forEach((cell, idx) => {
      cell.addEventListener("mouseenter", () => {
        row.classList.add("matrix-row-hover");
        if(colHeaders[idx]) colHeaders[idx].classList.add("matrix-col-hover");
      });
      cell.addEventListener("mouseleave", () => {
        row.classList.remove("matrix-row-hover");
        if(colHeaders[idx]) colHeaders[idx].classList.remove("matrix-col-hover");
      });
    });
  });

  // ----------------------------------------------------------
  // 點擊債務格 → 顯示相關紀錄
  // ----------------------------------------------------------

  table
    .querySelectorAll(
      ".has-debt, .matrix-cell-settled"
    )
    .forEach(cell=>{

      cell.addEventListener(
        "click",
        ()=>{

          showPairDetail(
            cell.dataset.debtor,
            cell.dataset.creditor,
            expenses,
            repayments,
            owed
          );

        }
      );

    });

}

// ==========================================================
// 債務關係表：只看跟我相關 / 完整矩陣 切換
// ==========================================================
const matrixFilterMeBtn = document.getElementById("matrixFilterMeBtn");
if(matrixFilterMeBtn){
  matrixFilterMeBtn.addEventListener("click", ()=>{
    matrixShowOnlyMine = !matrixShowOnlyMine;
    localStorage.setItem(MATRIX_SHOW_ONLY_MINE_KEY, matrixShowOnlyMine ? "1" : "0");
    if(cachedExpenses && cachedRepayments) renderDebtMatrix(cachedExpenses, cachedRepayments);
  });
}
function syncMatrixFilterMeBtn(){
  if(!matrixFilterMeBtn) return;
  const textEl = document.getElementById("matrixFilterMeBtnText");
  matrixFilterMeBtn.classList.toggle("active", matrixShowOnlyMine);
  if(textEl) textEl.textContent = matrixShowOnlyMine ? t("currency.fullMatrixLabel") : t("currency.matrixFilterMe");
}

// ==========================================================
// 一鍵複製 LINE 結算文字
// ==========================================================
const copySettlementBtn = document.getElementById("copySettlementBtn");
if(copySettlementBtn){
  copySettlementBtn.addEventListener("click", async ()=>{
    const owed = buildDebtMatrix(cachedExpenses, cachedRepayments);
    const { ids } = computeDebtMatrixIds(owed);
    const groupName = (myMember && myMember.groups && myMember.groups.name) || t("currency.groupNameFallback");
    const localeMap = { "zh-Hant": "zh-TW", ja: "ja-JP", en: "en-US" };
    const nowStr = new Date().toLocaleString(localeMap[getLang()] || "zh-TW", { hour12: false });
    let text = "";

    // 欠款人（debtor）排外層，同一個人要付給不同人的幾筆才會排在一起，
    // 一次轉帳就能把自己那幾筆一起處理完，不用在清單裡跳來跳去找。
    const activeDebts = [];
    ids.forEach(debtorId => {
      ids.forEach(creditorId => {
        if(creditorId === debtorId) return;
        const amt = owed[creditorId] && owed[creditorId][debtorId];
        if(amt && amt > 0.05){
          activeDebts.push({
            debtor: memberById[debtorId] || t("currency.memberFallbackAlt"),
            creditor: memberById[creditorId] || t("currency.memberFallbackAlt"),
            amount: amt
          });
        }
      });
    });

    if(activeDebts.length === 0){
      text = t("currency.allSettledClipboard", {group: groupName, currency: CURRENCY_LABEL, code: CURRENCY, time: nowStr});
    } else {
      const debtLines = activeDebts.map(d => t("currency.debtLineItem", {debtor: d.debtor, creditor: d.creditor, amount: SYM+formatAmt(d.amount)})).join("\n");
      text = t("currency.debtSettlementClipboard", {group: groupName, currency: CURRENCY_LABEL, code: CURRENCY, time: nowStr, count: activeDebts.length, lines: debtLines});
    }

    try {
      if(navigator.clipboard && navigator.clipboard.writeText){
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }

      const originalHtml = copySettlementBtn.innerHTML;
      copySettlementBtn.innerHTML = t("currency.copiedSettlementText");
      setTimeout(()=>{ copySettlementBtn.innerHTML = originalHtml; }, 2500);

      await sbAlert(t("currency.copySuccessBody"), t("currency.copySuccessTitle"));
    } catch(err){
      await sbAlert(t("currency.copyFailedPrefix"), t("currency.copyFailedTitle"));
    }
  });
}

// ==========================================================
// 匯出結算清單圖片——用 Canvas 直接畫一張好看的卡片，不用截圖，
// 方便直接分享到 LINE / 訊息軟體。固定用深紫色漸層（跟登入頁同一套
// 視覺語言），不受檢視者當下淺色/深色模式影響，分享出去的圖永遠一致。
// ==========================================================
function settlementCanvasRoundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function settlementCanvasTruncate(ctx, text, maxWidth){
  if(ctx.measureText(text).width <= maxWidth) return text;
  for(let len = text.length - 1; len > 0; len--){
    const candidate = text.slice(0, len) + "…";
    if(ctx.measureText(candidate).width <= maxWidth) return candidate;
  }
  return "…";
}

// 匯出圖片要不要用暗色卡片，跟著目前實際套用的深色/淺色模式走（theme.js
// 設在 <html data-theme="dark|light">），不要固定死用某一種，不然淺色模式
// 底下產生出來的圖片顏色會跟使用者當下看到的畫面不一致。
function isSettlementDarkTheme(){
  const attr = document.documentElement.getAttribute("data-theme");
  if(attr === "dark") return true;
  if(attr === "light") return false;
  return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
}

// 債務關係表熱圖顏色公式（網頁版 debtHeatStyle 用）
function debtHeatParams(amount, maxDebtAmount, isDark){
  const ratio = maxDebtAmount > 0 ? Math.min(1, amount / maxDebtAmount) : 0;
  const hue = 345; // 玫瑰紅，跟 app 既有「欠款=紅」的色系一致
  const bgPct = 22 + ratio * 58;
  const bgLightness = isDark ? 42 : 55;
  const useWhiteText = isDark || ratio > 0.35;
  return {
    ratio, hue, bgPct, bgLightness,
    fg: useWhiteText ? "#FFFFFF" : "#7A1030",
    fontWeight: ratio > 0.4 ? 700 : 600
  };
}

// 匯出圖片的配色：對照 theme.css 的 token（--bg-canvas、--card、--card-border、
// --line、--ink、--ink-soft、--btn-primary、--tint、--positive-text、
// --negative-text），淺色／深色各一組，跟使用者當下看到的畫面一致。
function getSettlementImageColors(dark){
  const base = getSettlementImageColorsBase(dark);
  // 節日主題開著時，品牌色、底色跟著換（跟畫面一致）
  if(document.documentElement.hasAttribute("data-holiday")){
    const cs = getComputedStyle(document.documentElement);
    const v = k => cs.getPropertyValue(k).trim();
    if(v(dark ? "--gold" : "--btn-primary")) base.brand = v(dark ? "--gold" : "--btn-primary");
    if(v("--tint")) base.tint = v("--tint");
    if(v("--bg-canvas")) base.canvas = v("--bg-canvas");
  }
  return base;
}
function getSettlementImageColorsBase(dark){
  return dark ? {
    canvas: "#111115", card: "#1B1B21", border: "#2B2B34", line: "#2A2A32", tint: "#22222B",
    ink: "#F2F2F5", muted: "#A6A5B1", faint: "#55545F", brand: "#8F95D6",
    positive: "#6FD988", negative: "#FA8087",
    positiveFill: "#2FA35A", negativeFill: "#D9465B", otherCell: "#202027", otherText: "#5C5B66"
  } : {
    canvas: "#F4F5F7", card: "#FFFFFF", border: "#E4E4EA", line: "#ECECF1", tint: "#EFF0F8",
    ink: "#1C1B22", muted: "#5E5D6A", faint: "#C4C3CC", brand: "#636AB1",
    positive: "#07843B", negative: "#D0283F",
    positiveFill: "#12924A", negativeFill: "#D9324A", otherCell: "#F0F0F3", otherText: "#A6A5B0"
  };
}

// 「債權人」／「債務人」直排文字：每個字各自置中、由上往下疊，不是把整串字
// 橫著轉 90 度（那樣字會變成橫躺、要側著頭看）。
function drawSettlementVerticalLabel(ctx, text, cx, zoneTop, zoneH, font){
  ctx.save();
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = Array.from(text);
  const lineH = 16;
  let y = zoneTop + zoneH / 2 - chars.length * lineH / 2 + lineH / 2;
  chars.forEach(ch => { ctx.fillText(ch, cx, y); y += lineH; });
  ctx.restore();
}

// 兩個 "#rrggbb" 色碼依比例混色（t=1 全取 a），canvas 沒有 color-mix() 可用
function settlementMixHex(a, b, t){
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return "rgb(" + A.map((v, i) => Math.round(v * t + B[i] * (1 - t))).join(",") + ")";
}

// 匯出「與我相關」的債務關係表：跟網頁上按下「與我相關」後的表格一樣——
// 只留下我自己，以及跟我之間有欠款往來的人；這些人彼此之間的金額照樣顯示（淺灰）。
// 跟我有關的格子：別人欠我綠、我欠別人紅，依金額深淺。
// 表格下方列出要還給我的款項。
function renderSettlementImageCanvas(){
  const owed = buildDebtMatrix(cachedExpenses, cachedRepayments);
  const { allIds } = computeDebtMatrixIds(owed);
  const myId = myMember && myMember.id;
  const amtOf = (creditor, debtor) => {
    const v = (creditor !== debtor && owed[creditor] && owed[creditor][debtor]) || 0;
    return v > 0.05 ? v : 0;
  };
  // 同 computeDebtMatrixIds 的「只看跟我相關」規則，但不管網頁上那顆按鈕目前開或關
  const ids = myId
    ? allIds.filter(id => id === myId || amtOf(myId, id) || amtOf(id, myId))
    : allIds;
  const n = ids.length;
  const dark = isSettlementDarkTheme();
  const C = getSettlementImageColors(dark);
  const FONT = "'Noto Sans TC', sans-serif";

  let maxMineAmount = 0;
  ids.forEach(id => { maxMineAmount = Math.max(maxMineAmount, amtOf(myId, id), amtOf(id, myId)); });

  const myName = (myId && memberById[myId]) || "?";
  const owedToMe = ids
    .filter(d => d !== myId)
    .map(d => ({ from: d, amt: amtOf(myId, d) }))
    .filter(x => x.amt)
    .sort((a, b) => b.amt - a.amt);
  const totalOwesMe = owedToMe.reduce((s, x) => s + x.amt, 0);

  const groupName = (myMember && myMember.groups && myMember.groups.name) || t("currency.groupNameFallback");
  const canvasLocaleMap = { "zh-Hant": "zh-TW", ja: "ja-JP", en: "en-US" };
  const nowStr = new Date().toLocaleString(canvasLocaleMap[getLang()] || "zh-TW", { year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const money = v => `${SYM}${formatAmt(Math.abs(v))}`;

  // ---------- 尺寸 ----------
  const PAD = 24;
  const labelColW = 22, nameColW = 64, cellColW = 62, totalColW = 72;
  const headerRowH = 30, dataRowH = 36, footRowH = 34;
  const tableW = labelColW + nameColW + cellColW * n + totalColW;
  const tableH = headerRowH * 2 + dataRowH * n + footRowH;
  const W = Math.max(tableW + PAD * 2, 440);
  const innerW = W - PAD * 2;
  const headerH = 104;
  const listHeadH = 34;
  const listRowH = 42;
  const listH = listHeadH + Math.max(owedToMe.length, 1) * listRowH;
  const tableY = headerH;
  const legendH = 20;
  const listY = tableY + tableH + 12 + legendH + 20;
  const H = listY + listH + PAD;

  // 至少 3 倍解析度：圖會被傳到聊天軟體再放大看，2 倍在手機上字會糊
  const dpr = Math.max(window.devicePixelRatio || 1, 3);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);

  // 背景鋪滿整張圖、不做圓角：PNG 的透明角落在 LINE 等聊天軟體裡會變成缺角
  ctx.fillStyle = C.canvas;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.brand;
  ctx.fillRect(0, 0, W, 4);

  // ---------- 標題 ----------
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = C.brand;
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText("SPLITBILL", PAD, 34);
  ctx.fillStyle = C.ink;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(settlementCanvasTruncate(ctx, t("currency.settlementImageTitle", {name: myName}), innerW), PAD, 62);
  ctx.fillStyle = C.muted;
  ctx.font = `500 13px ${FONT}`;
  ctx.fillText(settlementCanvasTruncate(ctx, t("currency.settlementImageSubtitle", {group: groupName, currency: CURRENCY_LABEL, code: CURRENCY, time: nowStr}), innerW), PAD, 84);

  // ---------- 債務關係表（同網頁 .debt-matrix） ----------
  const tableX = (W - tableW) / 2;
  const colX = i => tableX + labelColW + nameColW + i * cellColW;
  const rowY = i => tableY + headerRowH * 2 + i * dataRowH;
  const totalColX = tableX + labelColW + nameColW + cellColW * n;
  const footY = rowY(n);

  ctx.save();
  settlementCanvasRoundRect(ctx, tableX, tableY, tableW, tableH, 12);
  ctx.clip();
  ctx.fillStyle = C.card;
  ctx.fillRect(tableX, tableY, tableW, tableH);
  // 表頭（上兩列）、左側姓名欄、應收款欄、應付款列：淡紫底
  ctx.fillStyle = C.tint;
  ctx.fillRect(tableX, tableY, tableW, headerRowH * 2);
  ctx.fillRect(tableX, tableY + headerRowH * 2, labelColW + nameColW, dataRowH * n);
  ctx.fillRect(totalColX, tableY + headerRowH * 2, totalColW, dataRowH * n);
  ctx.fillRect(tableX, footY, tableW, footRowH);

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = C.muted;
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText(t("currency.debtorHeader"), colX(0) + cellColW * n / 2, tableY + headerRowH / 2 + 1);
  ctx.fillText(t("currency.receivableHeader"), totalColX + totalColW / 2, tableY + headerRowH);
  drawSettlementVerticalLabel(ctx, t("currency.creditorHeader"), tableX + labelColW / 2, tableY + headerRowH * 2, dataRowH * n, `700 11px ${FONT}`);

  ctx.fillStyle = C.ink;
  ctx.font = `700 12px ${FONT}`;
  ids.forEach((id, i) => {
    const name = truncateNameChars(memberById[id] || "?", 5);
    ctx.fillText(name, colX(i) + cellColW / 2, tableY + headerRowH * 1.5 + 1);
    ctx.fillText(name, tableX + labelColW + nameColW / 2, rowY(i) + dataRowH / 2 + 1);
  });

  ids.forEach((c, r) => {
    const y = rowY(r), cy = y + dataRowH / 2;
    let rowTotal = 0;
    ids.forEach((d, k) => {
      const x = colX(k), cx = x + cellColW / 2;
      if(c === d){
        ctx.fillStyle = C.canvas;
        ctx.fillRect(x, y, cellColW, dataRowH);
        ctx.fillStyle = C.faint;
        ctx.font = `500 12px ${FONT}`;
        ctx.fillText("－", cx, cy + 1);
        return;
      }
      const v = amtOf(c, d);
      const isMine = c === myId || d === myId;
      // 跟我無關的格子（別人之間的帳）：整格淺灰，金額也用灰字
      if(!isMine){
        ctx.fillStyle = C.otherCell;
        ctx.fillRect(x, y, cellColW, dataRowH);
      }
      if(!v) return;
      rowTotal += v;
      if(!isMine){
        ctx.fillStyle = C.otherText;
        ctx.font = `500 12px ${FONT}`;
        ctx.fillText(settlementCanvasTruncate(ctx, formatAmt(v), cellColW - 8), cx, cy + 1);
        return;
      }
      // 別人欠我＝綠、我欠別人＝紅，金額越大顏色越深（以跟我有關的格子裡最大的一筆為基準）
      const ratio = maxMineAmount > 0 ? Math.min(1, v / maxMineAmount) : 0;
      const hex = c === myId ? C.positiveFill : C.negativeFill;
      const strong = ratio > 0.45;
      ctx.fillStyle = settlementMixHex(hex, C.card, 0.18 + ratio * 0.72);
      ctx.fillRect(x, y, cellColW, dataRowH);
      ctx.fillStyle = strong ? "#FFFFFF" : (c === myId ? C.positive : C.negative);
      ctx.font = `${strong ? 700 : 600} 12px ${FONT}`;
      ctx.fillText(settlementCanvasTruncate(ctx, formatAmt(v), cellColW - 8), cx, cy + 1);
    });
    ctx.fillStyle = C.ink;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(rowTotal ? formatAmt(rowTotal) : "0", totalColX + totalColW / 2, cy + 1);
  });

  ctx.fillStyle = C.muted;
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText(t("currency.payableFooter"), tableX + (labelColW + nameColW) / 2, footY + footRowH / 2 + 1);
  ctx.fillStyle = C.ink;
  ctx.font = `700 12px ${FONT}`;
  ids.forEach((d, k) => {
    const colTotal = ids.reduce((s, c) => s + amtOf(c, d), 0);
    ctx.fillText(colTotal ? formatAmt(colTotal) : "0", colX(k) + cellColW / 2, footY + footRowH / 2 + 1);
  });

  // 格線：合併儲存格（債務人、債權人、應收款、應付款、左上角）內部不畫線
  ctx.strokeStyle = C.line;
  ctx.lineWidth = 1;
  for(let c = 1; c <= n + 2; c++){
    const x = c === 1 ? tableX + labelColW : c <= n + 1 ? colX(c - 2) : totalColX;
    let y0 = tableY, y1 = tableY + tableH;
    if(c === 1){ y0 = tableY + headerRowH * 2; y1 = footY; }
    else if(c >= 3 && c <= n + 1) y0 = tableY + headerRowH;
    ctx.beginPath(); ctx.moveTo(x + 0.5, y0); ctx.lineTo(x + 0.5, y1); ctx.stroke();
  }
  for(let r = 1; r <= n + 2; r++){
    const y = r === 1 ? tableY + headerRowH : r <= n + 1 ? rowY(r - 2) : footY;
    let x0 = tableX, x1 = tableX + tableW;
    if(r === 1){ x0 = colX(0); x1 = totalColX; }
    else if(r >= 3 && r <= n + 1) x0 = tableX + labelColW;
    ctx.beginPath(); ctx.moveTo(x0, y + 0.5); ctx.lineTo(x1, y + 0.5); ctx.stroke();
  }
  ctx.restore();
  settlementCanvasRoundRect(ctx, tableX + 0.5, tableY + 0.5, tableW - 1, tableH - 1, 12);
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 1;
  ctx.stroke();

  // ---------- 圖例（同網頁 .matrix-legend）：淺→深漸層色塊，整排置中 ----------
  const legendY = tableY + tableH + 12 + legendH / 2;
  const legendItems = [
    { label: t("currency.matrixLegendOwesMe"), fill: C.positiveFill },
    { label: t("currency.matrixLegendIOwe"), fill: C.negativeFill },
    { label: t("currency.matrixLegendOther"), fill: null }
  ];
  const swW = 20, swH = 11, swGap = 5, itemGap = 14;
  ctx.font = `500 11.5px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const itemsW = legendItems.reduce((s, it) => s + swW + swGap + ctx.measureText(it.label).width, 0) + itemGap * (legendItems.length - 1);
  let lx = Math.max(PAD, (W - itemsW) / 2);
  legendItems.forEach(it => {
    settlementCanvasRoundRect(ctx, lx, legendY - swH / 2, swW, swH, 3);
    if(it.fill){
      const g = ctx.createLinearGradient(lx, 0, lx + swW, 0);
      g.addColorStop(0, settlementMixHex(it.fill, C.card, 0.18));
      g.addColorStop(1, it.fill);
      ctx.fillStyle = g;
      ctx.fill();
    } else {
      ctx.fillStyle = C.otherCell;
      ctx.fill();
      ctx.strokeStyle = C.border;
      ctx.stroke();
    }
    lx += swW + swGap;
    ctx.fillStyle = C.muted;
    ctx.fillText(it.label, lx, legendY + 1);
    lx += ctx.measureText(it.label).width + itemGap;
  });

  // ---------- 要還給我的款項 ----------
  ctx.textBaseline = "middle";
  let totalText = "";
  if(owedToMe.length){
    ctx.textAlign = "right";
    ctx.fillStyle = C.positive;
    ctx.font = `700 13px ${FONT}`;
    totalText = t("currency.settlementImageOwedTotal", {amount: money(totalOwesMe)});
    ctx.fillText(totalText, PAD + innerW, listY + listHeadH / 2 - 4);
  }
  ctx.textAlign = "left";
  ctx.fillStyle = C.ink;
  ctx.font = `700 14px ${FONT}`;
  const totalW = totalText ? ctx.measureText(totalText).width + 16 : 0;
  ctx.fillText(settlementCanvasTruncate(ctx, t("currency.settlementImageTransfers", {name: myName}), innerW - totalW), PAD, listY + listHeadH / 2 - 4);

  const panelY = listY + listHeadH;
  settlementCanvasRoundRect(ctx, PAD, panelY, innerW, Math.max(owedToMe.length, 1) * listRowH, 14);
  ctx.fillStyle = C.card; ctx.fill();
  ctx.strokeStyle = C.border; ctx.lineWidth = 1; ctx.stroke();
  if(!owedToMe.length){
    ctx.textAlign = "center";
    ctx.fillStyle = C.muted;
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText(settlementCanvasTruncate(ctx, t("currency.settlementImageNobodyOwes", {name: myName}), innerW - 24), W / 2, panelY + listRowH / 2);
  }
  owedToMe.forEach((x, i) => {
    const y = panelY + i * listRowH, cy = y + listRowH / 2;
    if(i > 0){
      ctx.strokeStyle = C.line;
      ctx.beginPath(); ctx.moveTo(PAD + 14, y + 0.5); ctx.lineTo(PAD + innerW - 14, y + 0.5); ctx.stroke();
    }
    const name = memberById[x.from] || "?";
    // 頭像：跟網頁上同一個名字的頭像同色（getAvatarColor 的漸層），中間放第一個字
    const av = 24, avX = PAD + 14;
    const stops = getAvatarColor(name).match(/#[0-9A-Fa-f]{6}/g) || [C.brand];
    const grad = ctx.createLinearGradient(avX, cy - av / 2, avX + av, cy + av / 2);
    grad.addColorStop(0, stops[0]); grad.addColorStop(1, stops[1] || stops[0]);
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(avX + av / 2, cy, av / 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(Array.from(name)[0] || "?", avX + av / 2, cy + 1);

    ctx.font = `700 14px ${FONT}`;
    const amtText = money(x.amt);
    const amtW = ctx.measureText(amtText).width;
    ctx.textAlign = "right";
    ctx.fillStyle = C.positive;
    ctx.fillText(amtText, PAD + innerW - 14, cy + 1);
    ctx.textAlign = "left";
    ctx.fillStyle = C.ink;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(settlementCanvasTruncate(ctx, name, innerW - 28 - av - 10 - amtW - 16), avX + av + 10, cy + 1);
  });

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  return canvas;
}

let currentSettlementImgUrl = null;

const settlementImgModal = document.getElementById("settlementImgModal");
const settlementImgCloseBtn = document.getElementById("settlementImgCloseBtn");

function closeSettlementImgModal(){
  if(settlementImgModal) settlementImgModal.classList.remove("show");
  if(currentSettlementImgUrl){
    URL.revokeObjectURL(currentSettlementImgUrl);
    currentSettlementImgUrl = null;
  }
}
if(settlementImgCloseBtn) settlementImgCloseBtn.addEventListener("click", closeSettlementImgModal);

const exportSettlementImgBtn = document.getElementById("exportSettlementImgBtn");
if(exportSettlementImgBtn){
  exportSettlementImgBtn.addEventListener("click", async ()=>{
    const originalHtml = exportSettlementImgBtn.innerHTML;
    exportSettlementImgBtn.disabled = true;
    exportSettlementImgBtn.innerHTML = t("currency.generatingEllipsis");
    try {
      const canvas = renderSettlementImageCanvas();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
      if(!blob){
        await sbAlert(t("currency.imageGenFailed"), t("settings.errorTitle"));
        return;
      }

      if(currentSettlementImgUrl) URL.revokeObjectURL(currentSettlementImgUrl);
      currentSettlementImgUrl = URL.createObjectURL(blob);
      const dataUrl = canvas.toDataURL("image/png");

      const img = document.getElementById("settlementImgPreview");
      if(img) img.src = dataUrl || currentSettlementImgUrl;
      if(settlementImgModal) settlementImgModal.classList.add("show");

      const groupName = (myMember && myMember.groups && myMember.groups.name) || t("currency.groupNameFallback");
      const filename = `${t("currency.settlementFilePrefix")}_${groupName}_${CURRENCY}_${sbIsoDay(new Date())}.png`;
      const file = new File([blob], filename, { type: "image/png" });
      const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const isMobile = isCapacitor || isIOS || /Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1);

      async function handleMobileShareOrSave(){
        // 1. Capacitor 原生 Share / Filesystem 外掛支援
        if(isCapacitor && window.Capacitor && window.Capacitor.Plugins){
          try {
            if(window.Capacitor.Plugins.Filesystem && window.Capacitor.Plugins.Share){
              const base64Data = (dataUrl || "").split(",")[1];
              if(base64Data){
                const saved = await window.Capacitor.Plugins.Filesystem.writeFile({
                  path: filename,
                  data: base64Data,
                  directory: "CACHE"
                });
                if(saved && saved.uri){
                  await window.Capacitor.Plugins.Share.share({
                    title: t("currency.shareTitle", {group: groupName}),
                    text: t("currency.shareText", {group: groupName}),
                    url: saved.uri,
                    dialogTitle: t("currency.shareDialogTitle")
                  });
                  return true;
                }
              }
            } else if(window.Capacitor.Plugins.Share){
              await window.Capacitor.Plugins.Share.share({
                title: t("currency.shareTitle", {group: groupName}),
                text: t("currency.shareText", {group: groupName}),
                url: dataUrl || currentSettlementImgUrl,
                dialogTitle: t("currency.shareDialogTitle")
              });
              return true;
            }
          } catch(e){
            console.warn("Capacitor Share Plugin error:", e);
          }
        }

        // 2. 現代瀏覽器 Web Share API
        if(navigator.share){
          try {
            if(navigator.canShare && navigator.canShare({ files: [file] })){
              await navigator.share({
                files: [file],
                title: t("currency.shareTitle", {group: groupName}),
                text: t("currency.shareText", {group: groupName})
              });
              return true;
            } else {
              await navigator.share({
                title: t("currency.shareTitle", {group: groupName}),
                text: t("currency.shareText", {group: groupName}),
                url: location.href
              });
              return true;
            }
          } catch(e){
            if(e && e.name === "AbortError") return true; // 使用者主動取消
          }
        }
        return false;
      }

      async function handleCopyImage(){
        if(navigator.clipboard && typeof ClipboardItem !== "undefined"){
          try {
            await navigator.clipboard.write([
              new ClipboardItem({ [blob.type || "image/png"]: blob })
            ]);
            const copyBtn = document.getElementById("settlementImgCopyBtn");
            if(copyBtn){
              const old = copyBtn.innerHTML;
              copyBtn.innerHTML = t("currency.copiedCheckmark");
              setTimeout(()=>{ copyBtn.innerHTML = old; }, 2000);
            }
            showToast(t("currency.imageCopiedToastTitle"), t("currency.imageCopiedToastBody"));
            return true;
          } catch(e){
            console.warn("ClipboardItem write error:", e);
          }
        }
        return false;
      }

      async function handleDirectDownload(){
        // 1. Capacitor 原生儲存檔案
        if(isCapacitor && window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem){
          try {
            const base64Data = (dataUrl || "").split(",")[1];
            if(base64Data){
              await window.Capacitor.Plugins.Filesystem.writeFile({
                path: filename,
                data: base64Data,
                directory: "DOCUMENTS"
              });
              showToast(t("currency.imageSavedToastTitle"), t("currency.imageSavedToastBody", {filename}));
              return;
            }
          } catch(e){
            console.warn("Capacitor Filesystem write error:", e);
          }
        }

        if(isMobile){
          try {
            const a = document.createElement("a");
            a.href = currentSettlementImgUrl || dataUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => a.remove(), 250);
          } catch(e){}

          // 提示手機長按儲存相簿
          sbAlert(t("currency.mobileSaveInstructions"), t("currency.saveToAlbumTitle"));
          return;
        }

        // 電腦版 Web 直接觸發下載
        try {
          const a = document.createElement("a");
          a.href = currentSettlementImgUrl || dataUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => a.remove(), 250);
        } catch(e){
          window.open(currentSettlementImgUrl || dataUrl, "_blank");
        }
      }

      const copyBtn = document.getElementById("settlementImgCopyBtn");
      if(copyBtn){
        copyBtn.onclick = async () => {
          const ok = await handleCopyImage();
          if(!ok){
            await sbAlert(t("currency.clipboardUnsupported"), t("currency.copyHintTitle"));
          }
        };
      }

      const dlBtn = document.getElementById("settlementImgDownloadBtn");
      if(dlBtn){
        dlBtn.onclick = async () => {
          await handleDirectDownload();
        };
      }

      const shareBtn = document.getElementById("settlementImgShareBtn");
      if(shareBtn){
        shareBtn.onclick = async () => {
          const shared = await handleMobileShareOrSave();
          if(!shared){
            const copied = await handleCopyImage();
            if(!copied){
              await handleDirectDownload();
            }
          }
        };
      }
    } catch(err){
      console.error("匯出結算圖片失敗：", err);
      await sbAlert(t("currency.exportImageFailed") + sbErrText(err), t("settings.errorTitle"));
    } finally {
      exportSettlementImgBtn.disabled = false;
      exportSettlementImgBtn.innerHTML = originalHtml;
    }
  });
}

// ============================================================
// ============================================================
// 顯示單筆支出的「項目債務明細」
// - 1 個付款人 + 多個應付人：使用「債務清單」（不用債務關係表）
// - 多個付款人 + 多個應付人：使用「債務關係表」（不用債務清單）
// - 計算機算式記錄在最上面的「應付人」（不用「應付分攤人」）
// ============================================================
// AI 收據拆單那邊有一份一模一樣的 copyToClipboard()，但那份是定義在
// 另一個函式裡面、只有那個閉包看得到，這裡（showExpenseDebtDetail 是
// 頂層函式）呼叫不到，所以另外放一份在頂層讓這裡也能用。
async function copyToClipboard(text){
  if(navigator.clipboard && navigator.clipboard.writeText){
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch(e){}
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand("copy");
    ta.remove();
    return true;
  } catch(e){
    ta.remove();
    return false;
  }
}
// ---------- 支出明細（點開一筆）：新版排法 ----------
// 上：金額、日期・誰記的・類別、這筆對你的影響、（有的話）服務費／稅／加點的組成
// 中：誰付、誰分合成一張表——一人一列，付多少、份多少、淨額；有算式的直接寫在下面（翻成看得懂的話）
// 下：誰要還誰（箭頭）；多人付款時矩陣收在「看矩陣」裡；AI 拆單的品項表；備註原文；留言

// 把算式拆成一段一段：平分／自訂／比例 N 份／個人項目（自付）／服務費／稅／稅或服務費；
// 金額後面的 [..] 是計算機算式（例如 自付180[120+60]）；
// AI 拆單前面沒有標籤的那一串是品項（1280/2+450），計算機打的整串也是沒有標籤的
function parseCalcParts(calc){
  const s = String(calc || "").replace(/\s+/g, "");
  if(!s) return [];
  const re = /(平分|自訂|比例(\d+(?:\.\d+)?)份|自付|稅額|稅金|服務費)(-?\d+(?:\.\d+)?)(?:\[([^\]]*)\])?/g;
  const parts = [];
  let m, firstIdx = -1;
  while((m = re.exec(s))){
    if(firstIdx < 0) firstIdx = m.index;
    const kind = m[1].startsWith("比例") ? "ratio" : ({ "平分": "even", "自訂": "custom", "自付": "addon", "稅額": "fee", "稅金": "tax", "服務費": "svc" })[m[1]];
    parts.push({ kind, amt: Number(m[3]) || 0, n: m[2] || "", expr: m[4] || "" });
  }
  const head = firstIdx < 0 ? s : s.slice(0, firstIdx).replace(/\+$/, "");
  if(head) parts.unshift({ kind: firstIdx < 0 ? "expr" : "items", expr: head });
  return parts;
}
function calcPartLabel(p){
  switch(p.kind){
    case "even": return t("currency.partEven");
    case "custom": return t("currency.calcCustomLabel");
    case "ratio": return t("currency.calcRatioLabel", { n: p.n });
    case "addon": return t("currency.partAddon");
    case "svc": return t("currency.calcServiceLabel");
    case "tax": return t("currency.calcTaxOnlyLabel");
    case "fee": return t("currency.calcTaxLabel");
    default: return "";
  }
}
const prettyExpr = x => String(x).replace(/\*/g, "×").replace(/\//g, "÷").replace(/([+\-×÷])/g, " $1 ").replace(/\s+/g, " ").trim();
// 個人自付的品名（v1073 起存在 shares[].own）：[{ text, amount }]；同一項好幾個人分的寫明幾個人分、整項多少。
// 沒寫品名的合成一項「個人項目」；以前記的沒有 own，整段就是一項
function ownItems(share, all, addon){
  const own = (Array.isArray(share && share.own) ? share.own : []).filter(o => Number(o.amount) > 0);
  const out = own.filter(o => o.name || o.total).map(o => {
    const n = o.total ? (all || []).filter(s => (s.own || []).some(x => x.i === o.i)).length : 0;
    return { text: (o.name || t("currency.partAddon")) + " " + formatAmt(o.amount) + (n > 1 ? t("currency.ownShared", { n, total: formatAmt(o.total) }) : o.expr ? " = " + prettyExpr(o.expr) : ""), name: o.name || "", amount: Number(o.amount) };
  });
  const rest = Math.round((addon - out.reduce((a, x) => a + x.amount, 0)) * 100) / 100;
  if(out.length && rest > 0) out.push({ text: t("currency.partAddon") + " " + formatAmt(rest), name: "", amount: rest });
  return out;
}
// 算式翻成看得懂的一串（複製文字用）：共同項目 1,200 + 個人項目 180（120 + 60）+ 服務費 140
function readableCalc(calc, share, all){
  return parseCalcParts(calc).map(p => {
    const own = p.kind === "addon" ? ownItems(share, all, p.amt) : [];
    if(own.length) return own.map(x => x.text).join(" + ");
    if(p.kind === "expr") return prettyExpr(p.expr);
    if(p.kind === "items") return t("currency.partItems") + " " + prettyExpr(p.expr);
    if(p.kind === "ratio") return calcPartLabel(p) + " " + formatAmt(p.amt);
    return calcPartLabel(p) + " " + formatAmt(p.amt) + (p.expr ? "（" + prettyExpr(p.expr) + "）" : "");
  }).join(" + ");
}
// 只有數字和運算子的算式才算（計算機存的那種），算不出來回傳 null
function evalCalcExpr(expr){
  const x = String(expr || "").replace(/\s+/g, "");
  if(!x || !/^[\d.+\-*/()]+$/.test(x)) return null;
  try{ const v = Function('"use strict";return (' + x + ")")(); return Number.isFinite(v) ? v : null; }catch(err){ return null; }
}
// 一行算式：「預付 = 2000 + 1000」「份額 = 280 + 130」
const xdFormula = (label, expr) => `<div class="xd-f"><span class="xd-f-k">${escapeHtml(label)}</span>= ${escapeHtml(prettyExpr(expr))}</div>`;

// AI 收據：一格一個品項，寬度＝價錢、顏色＝誰點的；好幾個人分的品項加斜線，沒人認領的是灰的
function xdItemGridHTML(items, name){
  const me = (typeof myMember !== "undefined" && myMember) || window.myMember;
  const myId = me && me.id;
  const tiles = [], tot = {};
  items.forEach(it => {
    const qty = Number(it.qty) || 1, price = (Number(it.price) || 0) * qty;
    if(price <= 0) return;
    let who = [];
    if(it.qtyMode){
      const mq = it.memberQty || {};
      const ids = Object.keys(mq).filter(id => Number(mq[id]) > 0);
      const q = ids.reduce((a, id) => a + Number(mq[id]), 0) || 1;
      ids.forEach(id => { tot[id] = (tot[id] || 0) + price * Number(mq[id]) / q; });
      who = ids;
    } else {
      who = (it.claimedMemberIds || []).filter(Boolean);
      who.forEach(id => { tot[id] = (tot[id] || 0) + price / who.length; });
    }
    tiles.push({ name: it.name || "—", price, who });
  });
  if(tiles.length < 2 || !Object.keys(tot).length) return "";
  // 顏色：你用主色，其他人照吃的多少排 c1..c5，超過的併成 c6
  const order = Object.keys(tot).sort((a, b) => ((b === myId) - (a === myId)) || (tot[b] - tot[a]));
  const cls = {};
  let k = 0;
  order.forEach(id => { cls[id] = id === myId ? "me" : "c" + Math.min(6, ++k); });
  const tileHtml = tiles.map(x => {
    const c = x.who.length ? cls[x.who[0]] : "none";
    const whoTxt = x.who.length ? x.who.map(name).join("、") : t("currency.xdUnclaimed");
    const aria = `${x.name} ${SYM}${formatAmt(x.price)}：${whoTxt}`;
    return `<div class="xg-t ${c}${x.who.length > 1 ? " is-shared" : ""}" style="flex-grow:${x.price.toFixed(2)}" title="${escapeHtml(aria)}"><b>${escapeHtml(x.name)}</b><small>${escapeHtml(whoTxt)}</small></div>`;
  }).join("");
  const leg = order.map(id => `<span><i class="${cls[id]}"></i>${escapeHtml(name(id))} <b>${SYM}${formatAmt(Math.round(tot[id] * 100) / 100)}</b></span>`).join("")
    + (tiles.some(x => !x.who.length) ? `<span><i class="none"></i>${escapeHtml(t("currency.xdUnclaimed"))}</span>` : "");
  const aria = order.map(id => `${name(id)} ${SYM}${formatAmt(Math.round(tot[id]))}`).join("、");
  return `<div class="xg" role="img" aria-label="${escapeHtml(t("currency.xdGridTitle") + "：" + aria)}">
      <div class="xg-tiles" aria-hidden="true">${tileHtml}</div>
      <div class="xg-leg" aria-hidden="true">${leg}</div>
      <p class="xg-hint">${escapeHtml(t("currency.xdGridHint"))}</p>
    </div>`;
}
function expDetailBodyHTML(e, ctx){
  const me = (typeof myMember !== "undefined" && myMember) || window.myMember;
  const myId = me && me.id;
  const name = id => id === myId ? t("dash.me") : (memberById[id] || "?");
  const av = id => renderAvatarHTML({ id, name: memberById[id] }, "avatar-xs");
  const meta = (window.getCategoryMeta && window.getCategoryMeta(e.description, e.note, e.category)) || null;
  const tm = formatTime(e.created_at, e.expense_date);

  // 一人一列：付、份、淨額
  const rows = {};
  const row = id => rows[id] || (rows[id] = { id, paid: 0, share: 0, payCalc: "", shareCalc: "" });
  (e.payers || []).forEach(p => { const r = row(p.member_id); r.paid += Number(p.amount) || 0; if(p.calc) r.payCalc = p.calc; });
  (e.shares || []).forEach(s => { const r = row(s.member_id); r.share += Number(s.amount) || 0; if(s.calc) r.shareCalc = s.calc; if(s.own) r.own = s; });
  const list = Object.values(rows).filter(r => r.paid > 0.004 || r.share > 0.004)
    .sort((a, b) => ((b.id === myId) - (a.id === myId)) || (b.paid - a.paid) || (b.share - a.share));

  // 這筆對你
  const mine = rows[myId];
  const myNet = mine ? mine.paid - mine.share : 0;
  const mineHtml = !mine ? `<div class="xd-mine none">${t("currency.rowNone")}</div>`
    : myNet > 0.004 ? `<div class="xd-mine pos">${t("currency.rowFront", { amt: SYM + formatAmt(myNet) })}</div>`
    : myNet < -0.004 ? `<div class="xd-mine neg">${t("currency.rowOwe", { amt: SYM + formatAmt(-myNet) })}</div>`
    : `<div class="xd-mine">${t("currency.rowEven")}</div>`;

  // AI 拆單的資料（下面品項表用）
  const ai = ctx.aiData && Array.isArray(ctx.aiData.items) ? ctx.aiData : null;

  const head = `<div class="xd-head">
      <div class="xd-total">${SYM}${formatAmt(e.amount)}${conversionHint(e.amount)}</div>
      <div class="xd-meta"><span>${escapeHtml(e.expense_date || "")}${tm ? " " + tm : ""}</span><span>${escapeHtml(t("currency.recordedBy", { name: memberById[e.created_by] || "?" }).replace(/<[^>]*>/g, ""))}</span>${meta ? `<span class="xd-cat"${meta.color ? ` style="--cat:${meta.color}"` : ""}>${escapeHtml(meta.name || "")}</span>` : ""}</div>
      ${mineHtml}
    </div>`;

  // 怎麼分的：共同的部分只寫一次，每列只列跟別人不一樣的（個人項目、服務費／稅、計算機算式）
  const shareList = list.filter(r => r.share > 0.004);
  const partsOf = {};
  shareList.forEach(r => { partsOf[r.id] = parseCalcParts(r.shareCalc); });
  const all = shareList.map(r => partsOf[r.id]);
  const has = k => all.some(ps => ps.some(p => p.kind === k));
  const baseKinds = ["even", "custom", "ratio"];
  let baseHtml = "";
  const evenRows = shareList.filter(r => partsOf[r.id].some(p => p.kind === "even"));
  const extrasKinds = [];
  if(has("addon")) extrasKinds.push(t("currency.partAddon"));
  if(has("svc")) extrasKinds.push(t("currency.calcServiceLabel"));
  if(has("tax")) extrasKinds.push(t("currency.calcTaxOnlyLabel"));
  if(has("fee")) extrasKinds.push(t("currency.calcTaxLabel"));
  const extraLine = extrasKinds.length ? `<span class="xd-base-sub">${escapeHtml(t("currency.xdBaseExtra", { list: extrasKinds.join("、") }))}</span>` : "";
  const shareAmts = shareList.map(r => r.share);
  const allSame = shareAmts.length > 1 && Math.max(...shareAmts) - Math.min(...shareAmts) <= 1.0001;
  if(ai){
    baseHtml = t("currency.xdBaseItems");
  } else if(evenRows.length >= 2 && !has("custom") && !has("ratio")){
    const evenAmts = evenRows.map(r => partsOf[r.id].find(p => p.kind === "even").amt);
    const tot = evenAmts.reduce((a, b) => a + b, 0);
    const same = Math.max(...evenAmts) - Math.min(...evenAmts) < 0.005;
    baseHtml = t(same ? "currency.xdBaseEven" : "currency.xdBaseEvenApprox", { total: SYM + formatAmt(tot), n: evenRows.length, each: formatAmt(same ? evenAmts[0] : Math.round(tot / evenRows.length)) }) + extraLine;
  } else if(has("ratio")){
    const ratioTxt = shareList.map(r => { const p = partsOf[r.id].find(x => x.kind === "ratio"); return p ? p.n : null; }).filter(Boolean).join(" : ");
    baseHtml = t("currency.xdBaseRatio", { ratio: ratioTxt }) + extraLine;
  } else if(has("custom") || shareList.some(r => partsOf[r.id].some(p => p.kind === "expr"))){
    baseHtml = t("currency.xdBaseCustom") + extraLine;
  } else if(allSame && !all.some(ps => ps.length)){
    baseHtml = t("currency.xdBaseEqual", { n: shareList.length, each: formatAmt(shareAmts[0]) });
  }
  ctx.baseText = baseHtml.replace(/<span class="xd-base-sub">/g, "；").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  const showBars = shareList.length > 1 && !allSame;
  const shareSum = shareAmts.reduce((a, b) => a + b, 0) || 1;

  const tableRows = list.map(r => {
    const net = r.paid - r.share;
    const netCls = net > 0.004 ? "pos" : net < -0.004 ? "neg" : "zero";
    const ps = partsOf[r.id] || [];
    const lines = [];
    // 預付的計算機算式
    const payParts = parseCalcParts(r.payCalc);
    if(payParts.length === 1 && payParts[0].kind === "expr"){
      const v = evalCalcExpr(payParts[0].expr);
      // 有另外加服務費／稅時，計算機算的是加之前的小計，不能寫成「預付 =」
      lines.push(xdFormula(v !== null && Math.abs(v - r.paid) > 0.5 ? t("currency.xdSubLabel") : t("currency.colPaid"), payParts[0].expr));
    }
    // 份額：自訂金額的算式、AI 品項算式
    ps.forEach(p => {
      if(p.kind === "expr") lines.push(xdFormula(t("currency.colShare"), p.expr));
      else if(p.kind === "custom" && p.expr) lines.push(xdFormula(t("currency.colShare"), p.expr));
      else if(p.kind === "items") lines.push(xdFormula(t("currency.partItems"), p.expr));
    });
    // 跟別人不一樣的部分：個人項目、服務費／稅，比例分攤的份數
    const chips = ps.filter(p => !["even", "custom", "expr", "items"].includes(p.kind)).map(p => {
      const own = p.kind === "addon" && r.own ? ownItems(r.own, e.shares, p.amt) : [];
      if(own.length) return own.map(x => `<span class="xd-part addon">${escapeHtml(x.text)}</span>`).join("");
      const label = p.kind === "ratio" ? t("currency.calcRatioLabel", { n: p.n }) : calcPartLabel(p);
      // 比例只寫份數（金額就是右邊的份額，不重複）
      if(p.kind === "ratio") return `<span class="xd-part ratio">${escapeHtml(label)}</span>`;
      const tail = p.expr ? ` = ${prettyExpr(p.expr)}` : "";
      return `<span class="xd-part ${p.kind}">${escapeHtml(label)} ${formatAmt(p.amt)}${escapeHtml(tail)}</span>`;
    });
    return `<div class="xd-row${r.id === myId ? " is-me" : ""}">
        <div class="xd-row-main">
          <span class="xd-who">${av(r.id)}<span>${escapeHtml(name(r.id))}</span></span>
          <span class="xd-num pay${r.paid > 0.004 ? "" : " none"}">${r.paid > 0.004 ? formatAmt(r.paid) : "—"}</span>
          <span class="xd-num share">${r.share > 0.004 ? formatAmt(r.share) : "—"}</span>
          <span class="xd-num net ${netCls}">${netCls === "zero" ? "±0" : (net > 0 ? "+" : "−") + formatAmt(Math.abs(net))}</span>
        </div>
        ${showBars && r.share > 0.004 ? `<div class="xd-bar" aria-hidden="true"><i style="width:${(r.share / shareSum * 100).toFixed(1)}%"></i></div>` : ""}
        ${lines.join("")}
        ${chips.length ? `<div class="xd-ex">${chips.join("")}</div>` : ""}
      </div>`;
  }).join("");
  const whoSec = `<section class="xd-sec">
      <h3 class="xd-h">${escapeHtml(t("currency.xdWhoTitle"))}</h3>
      ${baseHtml ? `<div class="xd-base">${baseHtml}</div>` : ""}
      <div class="xd-table" role="table" aria-label="${escapeHtml(t("currency.xdWhoTitle"))}">
        <div class="xd-thead" aria-hidden="true"><span></span><span>${escapeHtml(t("currency.colPaid"))}</span><span>${escapeHtml(t("currency.colShare"))}</span><span>${escapeHtml(t("currency.colNet"))}</span></div>
        ${tableRows}
      </div>
    </section>`;

  // 誰要還誰
  const flows = (ctx.flowItems || []).slice().sort((a, b) => ((b.debtorId === myId || b.creditorId === myId) - (a.debtorId === myId || a.creditorId === myId)) || (b.amount - a.amount));
  const flowHtml = flows.length ? flows.map(f => {
    const meIn = f.debtorId === myId || f.creditorId === myId;
    return `<div class="xd-flow${meIn ? " is-me" : ""}">
        <span class="xd-who">${av(f.debtorId)}<span>${escapeHtml(name(f.debtorId))}</span></span>
        <span class="xd-arrow" aria-label="${escapeHtml(t("currency.owesTooltip", { debtor: name(f.debtorId), creditor: name(f.creditorId), amount: SYM + formatAmt(f.amount) }))}"><b>${SYM}${formatAmt(f.amount)}</b></span>
        <span class="xd-who">${av(f.creditorId)}<span>${escapeHtml(name(f.creditorId))}</span></span>
      </div>`;
  }).join("") : `<p class="xd-empty">${t("currency.noDebtRelation")}</p>`;
  const flowSec = `<section class="xd-sec">
      <h3 class="xd-h">${escapeHtml(t("currency.xdFlowTitle"))}</h3>
      <div class="xd-flows">${flowHtml}</div>
      ${ctx.matrixHtml ? `<details class="xd-more"><summary>${escapeHtml(t("currency.xdShowMatrix"))}</summary><div class="exp-debt-table-wrap">${ctx.matrixHtml}</div></details>` : ""}
    </section>`;

  // AI 拆單的品項
  let itemsSec = "";
  if(ai && ai.items.length){
    const rowsI = ai.items.map(it => {
      const qty = Number(it.qty) || 1, price = Number(it.price) || 0;
      let who = "";
      if(it.qtyMode){
        who = Object.keys(it.memberQty || {}).filter(id => Number(it.memberQty[id]) > 0).map(id => name(id) + " ×" + it.memberQty[id]).join("、");
      } else {
        who = (it.claimedMemberIds || []).map(name).join("、");
      }
      return `<div class="xd-item"><span class="xd-item-n">${escapeHtml(it.name || "—")}${qty > 1 ? ` <small>×${qty}</small>` : ""}</span><span class="xd-item-p">${formatAmt(price * qty)}</span><span class="xd-item-w${who ? "" : " none"}">${escapeHtml(who || t("currency.xdUnclaimed"))}</span></div>`;
    }).join("");
    itemsSec = `<section class="xd-sec"><h3 class="xd-h">${escapeHtml(t("currency.xdItemsTitle"))}</h3>${xdItemGridHTML(ai.items, name)}<div class="xd-items">${rowsI}</div></section>`;
  }

  // 備註：AI 拆單的備註是系統產生的分攤說明，收起來；手動寫的備註直接顯示
  let noteSec = "";
  const copyBtns = `<div class="ai-copy-btn-group">
        <button type="button" class="ai-btn-copy-compact" id="expDebtCopyCompactBtn" title="${t("currency.copyCompactTitleFull")}">${t("currency.aiCopyCompact")}</button>
        <button type="button" class="ai-btn-copy-full" id="expDebtCopyFullBtn" title="${t("currency.aiCopyFullTitle")}">${t("currency.aiCopyFull")}</button>
      </div>`;
  // 沒有備註也能複製這筆的分攤給大家
  if(!ctx.cleanBodyText) noteSec = `<section class="xd-sec xd-copy-only">${copyBtns}</section>`;
  if(ctx.cleanBodyText){
    noteSec = ai
      ? `<section class="xd-sec"><details class="xd-more"><summary>${escapeHtml(t("currency.xdNoteRaw"))}</summary><div class="exp-debt-breakdown-content">${escapeHtml(ctx.cleanBodyText)}</div></details>${copyBtns}</section>`
      : `<section class="xd-sec"><div class="xd-h-row"><h3 class="xd-h">${escapeHtml(t("currency.noteBreakdownTitle"))}</h3>${copyBtns}</div><div class="exp-debt-breakdown-content">${escapeHtml(ctx.cleanBodyText)}</div></section>`;
  }

  return head + whoSec + flowSec + itemsSec + noteSec;
}

function showExpenseDebtDetail(e){
  const modal = document.getElementById("expenseDebtModal");
  const titleName = document.getElementById("expDebtModalName");
  const iconEl = document.getElementById("expDebtModalIcon");
  const body = document.getElementById("expDebtModalBody");
  if(!modal || !body) return;

  const { title, note } = splitExpenseTitleAndNote(e.description || "", e.note || "");
  const cleanTitle = title || t("currency.expenseDetailFallback");
  const cleanBodyText = note || "";

  const icon = getCategoryIcon(title || e.description || "", e.category);
  if(iconEl) iconEl.innerHTML = icon;
  if(titleName){
    const isRecurringGenerated = isRecurringGeneratedStr(e.description) || isRecurringGeneratedStr(e.note);
    titleName.innerHTML = escapeHtml(cleanTitle) + (isRecurringGenerated ? `<span class="recurring-badge">${t("currency.recurringBadge")}</span>` : "");
  }

  const debts = computeExpenseDebts(e);

  // 判斷是否為多位付款人
  const activePayers = (e.payers || []).filter(p => Number(p.amount) > 0.005);
  const isMultiPayer = activePayers.length > 1;

  // 收集所有相關成員（僅付款人、分攤人、以及產生債權債務者，不相干的人不出現在表格中）
  const involvedSet = new Set();
  (e.payers || []).forEach(p => { if(Number(p.amount) > 0.005) involvedSet.add(p.member_id); });
  (e.shares || []).forEach(s => { if(Number(s.amount) > 0.005) involvedSet.add(s.member_id); });
  Object.keys(debts).forEach(cId => {
    involvedSet.add(cId);
    Object.keys(debts[cId] || {}).forEach(dId => {
      if((debts[cId][dId] || 0) > 0.005) involvedSet.add(dId);
    });
  });

  // 依成員原始順序排列相關成員
  let relevantMembers = (memberRows || []).filter(m => involvedSet.has(m.id));
  if(relevantMembers.length === 0){
    involvedSet.forEach(id => {
      relevantMembers.push({ id, name: memberById[id] || "?" });
    });
  }

  // 構建債務流向列表（單付款人使用）
  const flowItems = [];
  Object.keys(debts).forEach(cId => {
    Object.keys(debts[cId] || {}).forEach(dId => {
      const amt = debts[cId][dId] || 0;
      if(amt > 0.005){
        flowItems.push({ creditorId: cId, debtorId: dId, amount: amt });
      }
    });
  });

  // 找出有實質債權的成員（列：應收款 > 0）與有實質債務的成員（欄：應付款 > 0）
  // 消除空白列與空白欄
  const creditorIds = [];
  const debtorIds = [];

  (memberRows || []).forEach(m => {
    const hasReceivable = Object.values(debts[m.id] || {}).some(amt => amt > 0.005);
    if(hasReceivable) creditorIds.push(m.id);

    const hasPayable = Object.keys(debts).some(cId => (debts[cId][m.id] || 0) > 0.005);
    if(hasPayable) debtorIds.push(m.id);
  });

  // 補齊未在 memberRows 中的其他成員
  Object.keys(debts).forEach(cId => {
    if(!creditorIds.includes(cId) && Object.values(debts[cId] || {}).some(amt => amt > 0.005)){
      creditorIds.push(cId);
    }
    Object.keys(debts[cId] || {}).forEach(dId => {
      if(!debtorIds.includes(dId) && (debts[cId][dId] || 0) > 0.005){
        debtorIds.push(dId);
      }
    });
  });

  // 構建與總表一致的精簡債務關係表（無任何空白行與空白欄）
  const theadHtml = `
    <thead>
      <tr>
        <th class="matrix-corner" colspan="2" rowspan="2"></th>
        <th class="matrix-side-label matrix-top-label" colspan="${debtorIds.length}">${t("currency.debtorHeader")}</th>
        <th rowspan="2">${t("currency.receivableHeader")}</th>
      </tr>
      <tr>
        ${debtorIds.map(dId => `<th class="matrix-col-name" title="${escapeHtml(memberById[dId] || "?")}">${escapeHtml(truncateNameChars(memberById[dId] || "?", 5))}</th>`).join("")}
      </tr>
    </thead>
  `;

  let grandTotal = 0;
  const tbodyHtml = `
    <tbody>
      ${creditorIds.map((cId, rIdx) => {
        let rowTotal = 0;
        const cells = debtorIds.map(dId => {
          if(cId === dId){
            return `<td class="matrix-cell matrix-self">-</td>`;
          }
          const amt = (debts[cId] && debts[cId][dId]) || 0;
          if(amt > 0.005){
            rowTotal += amt;
            grandTotal += amt;
            return `<td class="matrix-cell has-debt" title="${escapeHtml(t("currency.owesTooltip", {debtor: memberById[dId] || "?", creditor: memberById[cId] || "?", amount: SYM+formatAmt(amt)}))}">${formatAmt(amt)}${conversionHint(amt)}</td>`;
          }
          return `<td class="matrix-cell"></td>`;
        }).join("");

        return `
          <tr>
            ${rIdx === 0 ? `<th class="matrix-side-label matrix-left-label" rowspan="${creditorIds.length}">${t("currency.creditorHeader")}</th>` : ""}
            <th class="matrix-row-name" title="${escapeHtml(memberById[cId] || "?")}">${escapeHtml(truncateNameChars(memberById[cId] || "?", 5))}</th>
            ${cells}
            <td class="matrix-total">${rowTotal > 0.005 ? formatAmt(rowTotal) + conversionHint(rowTotal) : "0"}</td>
          </tr>
        `;
      }).join("")}
    </tbody>
  `;

  const tfootHtml = `
    <tfoot>
      <tr>
        <th class="matrix-foot-label" colspan="2">${t("currency.payableFooter")}</th>
        ${debtorIds.map(dId => {
          let colTotal = 0;
          creditorIds.forEach(cId => {
            if(cId !== dId){
              colTotal += ((debts[cId] && debts[cId][dId]) || 0);
            }
          });
          return `<td class="matrix-total">${colTotal > 0.005 ? formatAmt(colTotal) + conversionHint(colTotal) : "0"}</td>`;
        }).join("")}
        <td class="matrix-total">${grandTotal > 0.005 ? formatAmt(grandTotal) + conversionHint(grandTotal) : "0"}</td>
      </tr>
    </tfoot>
  `;

  // 多人付款才有的這筆矩陣：收在「看矩陣」裡，主要看上面的箭頭
  const matrixHtml = (isMultiPayer && creditorIds.length > 0 && debtorIds.length > 0) ? `<table class="debt-matrix">${theadHtml}${tbodyHtml}${tfootHtml}</table>` : "";
  let aiDataForDetail = null;
  try{ aiDataForDetail = extractAiReceiptData(e, memberRows || MEMBERS || []); }catch(err){ aiDataForDetail = null; }
  const xdCtx = { flowItems, matrixHtml, cleanBodyText, aiData: aiDataForDetail };
  body.innerHTML = expDetailBodyHTML(e, xdCtx)
    + `<section class="lh" id="xdHistory"></section><section class="exp-cmt" id="expCmtSection" aria-label="${escapeHtml(t("cmt.title"))}"></section>`;
  mountLedgerHistory(body.querySelector("#xdHistory"), "expense", [e.id], e);
  renderExpenseComments(e, body.querySelector("#expCmtSection"), !!window.__sbCmtFocus);
  window.__sbCmtFocus = false;

  // 複製文字最後加上「誰要還誰」，貼到群組大家直接知道要轉給誰
  const copyFlowLines = (arr, sym) => {
    if(!flowItems || !flowItems.length) return;
    arr.push("", t("currency.copyFlowHeader"));
    flowItems.forEach(f => arr.push(t("currency.copyFlowLine", { from: memberById[f.debtorId] || "?", to: memberById[f.creditorId] || "?", amount: sym + formatAmt(f.amount) })));
  };
  // 綁定明細複製按鈕事件
  const expDebtCopyCompactBtn = body.querySelector("#expDebtCopyCompactBtn");
  const expDebtCopyFullBtn = body.querySelector("#expDebtCopyFullBtn");

  if(expDebtCopyCompactBtn){
    expDebtCopyCompactBtn.addEventListener("click", async (ev)=>{
      ev.stopPropagation();
      const aiData = extractAiReceiptData(e, memberRows || MEMBERS || []);
      const store = (aiData && aiData.storeName) || cleanTitle || t("summary.notifExpenseItemFallback");
      const curCode = e.currency || (aiData && aiData.currencyCode) || CURRENCY;
      const curObj = (CURRENCIES || []).find(c => c.code === curCode);
      const curSym = (curObj && curObj.symbol) || CURRENCY_SYMBOL || "$";
      const totalAmt = Number(e.amount) || 0;

      const lines = [];
      lines.push(t("currency.storeItemLine", {store}));
      if(aiData && aiData.taxType === "inclusive"){
        lines.push(t("currency.totalInclusiveLine", {amount: curSym+formatAmt(totalAmt)}));
      } else if(aiData && (aiData.serviceCharge || aiData.tax)){
        lines.push(t("currency.totalWithTaxLine", {amount: curSym+formatAmt(totalAmt), tax: curSym+formatAmt((aiData.serviceCharge || 0) + (aiData.tax || 0))}));
      } else {
        lines.push(t("currency.totalLine", {amount: curSym+formatAmt(totalAmt)}));
      }
      lines.push(t("currency.memberAmountsHeader"));
      if(e.shares && e.shares.length > 0){
        e.shares.forEach(s => {
          const name = memberById[s.member_id] || "?";
          lines.push(t("currency.memberAmountLine", {name, amount: curSym+formatAmt(s.amount)}));
        });
      } else {
        lines.push(t("currency.equalSplitNote"));
      }
      copyFlowLines(lines, curSym);

      await copyToClipboard(lines.join("\n"));
      expDebtCopyCompactBtn.textContent = t("currency.copiedCompact");
      setTimeout(()=>{ expDebtCopyCompactBtn.textContent = t("currency.aiCopyCompact"); }, 1500);
    });
  }

  if(expDebtCopyFullBtn){
    expDebtCopyFullBtn.addEventListener("click", async (ev)=>{
      ev.stopPropagation();
      const aiData = extractAiReceiptData(e, memberRows || MEMBERS || []);
      const store = (aiData && aiData.storeName) || cleanTitle || t("summary.notifExpenseItemFallback");
      const curCode = e.currency || (aiData && aiData.currencyCode) || CURRENCY;
      const curObj = (CURRENCIES || []).find(c => c.code === curCode);
      const curSym = (curObj && curObj.symbol) || CURRENCY_SYMBOL || "$";
      const totalAmt = Number(e.amount) || 0;

      let fullText = "";
      if(cleanBodyText && (cleanBodyText.includes("📋 品項明細") || cleanBodyText.includes("🏪 店家："))){
        fullText = cleanBodyText;
      } else {
        const fullLines = [];
        fullLines.push(t("currency.storeItemLine", {store}));
        fullLines.push(t("currency.totalLine", {amount: curSym+formatAmt(totalAmt)}));
        fullLines.push(t("currency.dateLine", {date: e.expense_date || ""}));
        const payerNames = (e.payers || []).map(p => `${memberById[p.member_id] || "?"} (${curSym}${formatAmt(p.amount)}${p.calc && evalCalcExpr(p.calc) !== null ? " = " + prettyExpr(p.calc) : ""})`).join("、");
        if(payerNames) fullLines.push(t("currency.payerLine", {names: payerNames}));
        fullLines.push(t("currency.shareBreakdownHeader"));
        if(xdCtx.baseText) fullLines.push("  " + xdCtx.baseText);
        (e.shares || []).forEach(s => {
          const name = memberById[s.member_id] || "?";
          const calc = s.calc ? `（${readableCalc(s.calc, s, e.shares)}）` : "";
          fullLines.push(t("currency.memberAmountLine", {name, amount: curSym+formatAmt(s.amount)+calc}));
        });
        copyFlowLines(fullLines, curSym);
        if(cleanBodyText) fullLines.push(t("currency.noteLine", {note: cleanBodyText}));
        fullText = fullLines.join("\n");
      }

      await copyToClipboard(fullText);
      expDebtCopyFullBtn.textContent = t("currency.copiedFull");
      setTimeout(()=>{ expDebtCopyFullBtn.textContent = t("currency.aiCopyFull"); }, 1500);
    });
  }

  const expDebtModalEditBtn = document.getElementById("expDebtModalEditBtn");
  const expDebtModalRestoreBtn = document.getElementById("expDebtModalRestoreBtn");
  const expDebtModalCopyBtn = document.getElementById("expDebtModalCopyBtn");
  const expDebtModalDeleteBtn = document.getElementById("expDebtModalDeleteBtn");
  const isExpXcurDetail = isXcurStr(e.description);
  const expXcurIdDetail = isExpXcurDetail ? extractXcurId(e.description) : null;
  const myId = myMember && myMember.id;
  if(expDebtModalEditBtn){
    const canEdit = isExpenseParty(e, myId) || e.created_by === myId;
    if(!canEdit){
      expDebtModalEditBtn.style.display = "none";
    } else if(isExpXcurDetail){
      expDebtModalEditBtn.style.display = expXcurIdDetail ? "inline-flex" : "none";
      expDebtModalEditBtn.textContent = t("currency.editRateBtn");
      expDebtModalEditBtn.title = t("currency.editRateTitle");
      expDebtModalEditBtn.onclick = () => {
        modal.classList.remove("show");
        if(typeof openXcurRateEditModal === "function") openXcurRateEditModal(expXcurIdDetail);
      };
    } else {
      expDebtModalEditBtn.style.display = "inline-flex";
      expDebtModalEditBtn.textContent = t("currency.editShort");
      expDebtModalEditBtn.title = t("currency.editThisExpenseTitle");
      expDebtModalEditBtn.onclick = () => {
        modal.classList.remove("show");
        startEditExpense(e);
      };
    }
  }
  if(expDebtModalRestoreBtn){
    const canEdit = isExpenseParty(e, myId) || e.created_by === myId;
    if(canEdit && isExpXcurDetail){
      expDebtModalRestoreBtn.style.display = "inline-flex";
      expDebtModalRestoreBtn.onclick = () => {
        modal.classList.remove("show");
        handleCrossCurrencyDelete(e.description, async ()=>{
          const { error } = await sb.from("expenses").delete().eq("id", e.id);
          if(error){ await sbAlert(t("currency.deleteFailed") + sbErrText(error), t("settings.errorTitle")); return; }
          await refreshExpenses();
        });
      };
    } else {
      expDebtModalRestoreBtn.style.display = "none";
    }
  }
  // 再記一筆一樣的：跨幣別轉移那種不給抄
  if(expDebtModalCopyBtn){
    expDebtModalCopyBtn.style.display = isExpXcurDetail ? "none" : "";
    expDebtModalCopyBtn.onclick = () => {
      modal.classList.remove("show");
      const { title: cTitle } = splitExpenseTitleAndNote(e.description || "", e.note || "");
      const meta = window.getCategoryMeta ? window.getCategoryMeta(cTitle || e.description, e.note, e.category) : null;
      if(typeof window.sbOpenAddForm === "function") window.sbOpenAddForm({ currency: CURRENCY, copy: {
        desc: cTitle || "", amount: Number(e.amount) || 0, cat: e.category || (meta && meta.type) || "",
        payers: (e.payers || []).map(p => ({ member_id: p.member_id, amount: Number(p.amount) || 0 })),
        shares: (e.shares || []).map(s => ({ member_id: s.member_id, amount: Number(s.amount) || 0 }))
      } });
    };
  }
  // 刪除（可以復原）；跨幣別轉移用上面的「還原」
  if(expDebtModalDeleteBtn){
    const canDel = (isExpenseParty(e, myId) || e.created_by === myId) && !isExpXcurDetail;
    expDebtModalDeleteBtn.style.display = canDel ? "" : "none";
    expDebtModalDeleteBtn.onclick = async () => {
      modal.classList.remove("show");
      await deleteRowsWithUndo("expenses", e, refreshExpenses, getFirstLineDesc(e.description, e.note));
    };
  }

  // receipts bucket 不公開，一定要透過 createSignedUrl() 換一次性短效
  // 網址才能打開，跟「紀錄」側邊欄那顆按鈕同一套邏輯。
  const expDebtModalViewReceiptBtn = document.getElementById("expDebtModalViewReceiptBtn");
  if(expDebtModalViewReceiptBtn){
    if(!e.receipt_image_path){
      expDebtModalViewReceiptBtn.classList.add("hidden");
      expDebtModalViewReceiptBtn.onclick = null;
    } else {
      expDebtModalViewReceiptBtn.classList.remove("hidden");
      expDebtModalViewReceiptBtn.onclick = async () => {
        expDebtModalViewReceiptBtn.disabled = true;
        const originalText = expDebtModalViewReceiptBtn.textContent;
        expDebtModalViewReceiptBtn.textContent = t("currency.loadingWithHourglass");
        try {
          const { data, error } = await sb.storage.from("receipts").createSignedUrl(e.receipt_image_path, 300);
          if(error || !data || !data.signedUrl) throw error || new Error("receipt image not found");
          const { title: receiptTitle } = splitExpenseTitleAndNote(e.description || "", e.note || "");
          window.showReceiptLightbox({
            imgUrl: data.signedUrl,
            title: receiptTitle || e.description || t("currency.expenseDetailFallback"),
            meta: `${e.expense_date || ""}　${SYM}${formatAmt(e.amount)}`
          });
        } catch(err){
          console.error("開啟收據原圖失敗：", err);
          await sbAlert(t("currency.receiptImgExpired"), t("currency.cannotOpenTitle"));
        } finally {
          expDebtModalViewReceiptBtn.disabled = false;
          expDebtModalViewReceiptBtn.textContent = originalText;
        }
      };
    }
  }

  modal.classList.add("show");
}

const expDebtModal = document.getElementById("expenseDebtModal");
const expDebtModalCloseBtn = document.getElementById("expDebtModalCloseBtn");
if(expDebtModalCloseBtn && expDebtModal){
  expDebtModalCloseBtn.addEventListener("click", ()=> expDebtModal.classList.remove("show"));
}

// ============================================================
// 顯示「債務組成」
// ============================================================
let ledgerSortAsc = true; // false = 新到舊，true = 舊到新（預設）
let currentPairDetail = null; // 目前開啟中的往來紀錄視窗是哪一對，null = 沒開
// 「上一輪／下一輪」目前翻到第幾輪已結清的舊週期，改成每一對人各自記一份
// （用 "debtorId|creditorId" 當 key），關掉視窗再打開同一對人，會留在原本
// 看到的那一輪，不用重新按好幾次「上一輪」。
let pairOlderCyclePageMap = {};
// 往來紀錄一次只顯示最近幾筆（每對人、每一輪各自記），按「顯示更早」再多 10 筆
const LEDGER_PAGE = 10;
let pairLedgerShowMap = {};

// ==========================================================
// 編輯「跨幣別債務轉入」當初換算用的匯率——歷史紀錄裡帶 [xcur:UUID]
// 標記的支出/還款，旁邊的 ✎ 按鈕會呼叫這裡。這種轉入紀錄一次會產生
// 兩筆連動的紀錄（外幣帳本一筆還款結清、臺幣帳本一筆對應支出），
// 兩筆用同一個 xcurId 串起來（臺幣支出的 offset_group 沒有這個欄位，
// 是塞進 description 的 [xcur:xxx] 標記；外幣還款則是存在 offset_group
// 欄位），外幣原始金額不變，只重新計算、寫回臺幣那一筆的應付金額。
// 放在這裡（跟 showPairDetail 平行的共用範圍）而不是塞進 showPairDetail
// 內部，是因為歷史紀錄列表（renderHistory/renderRepaymentHistory）跟
// showPairDetail 彈窗上的 ✎ 按鈕都要呼叫到它——原本誤放在 showPairDetail
// 內部時，只有從債務明細彈窗點的那顆會動，歷史紀錄列表那顆因為呼叫端
// 看不到這個函式（不同的閉包範圍）而完全沒反應，且不會有任何錯誤訊息。
// ==========================================================
async function openXcurRateEditModal(xcurId){
  if(!xcurId) return;
  const modal = document.getElementById("xcurRateEditModal");
  if(!modal) return;

  const [{ data: expRows, error: expErr }, { data: repRows, error: repErr }] = await Promise.all([
    sb.from("expenses").select("*").ilike("description", `%[xcur:${xcurId}]%`).limit(1),
    sb.from("repayments").select("*").eq("offset_group", xcurId).limit(1)
  ]);

  if(expErr || repErr || !expRows || !expRows.length || !repRows || !repRows.length){
    await sbAlert(t("currency.xcurFullRecordNotFound"), t("settings.errorTitle"));
    return;
  }

  const expRow = expRows[0];
  const repRow = repRows[0];
  const foreignCurrency = CURRENCIES.find(c => c.code === repRow.currency) || CURRENCIES[0];
  const foreignAmt = Number(repRow.amount) || 0;
  const debtorName = memberById[repRow.from_member] || "?";
  const creditorName = memberById[repRow.to_member] || "?";
  const existingRate = foreignAmt > 0 ? (Number(expRow.amount) || 0) / foreignAmt : 0;

  const routeEl = document.getElementById("xcurRateEditRoute");
  const origAmtEl = document.getElementById("xcurRateEditOrigAmt");
  const ratePrefix = document.getElementById("xcurRateEditPrefix");
  const rateInput = document.getElementById("xcurRateEditInput");
  const resultAmtEl = document.getElementById("xcurRateEditResultAmt");
  const fetchRateBtn = document.getElementById("xcurRateEditFetchRateBtn");
  const saveBtn = document.getElementById("xcurRateEditSaveBtn");
  const closeBtn = document.getElementById("xcurRateEditCloseBtn");

  if(routeEl) routeEl.innerHTML = `<b>${escapeHtml(debtorName)}</b> <span>${t("currency.owesInline")}</span> <b>${escapeHtml(creditorName)}</b>`;
  if(origAmtEl) origAmtEl.textContent = `${foreignCurrency.symbol}${formatAmt(foreignAmt)} ${foreignCurrency.label}`;
  if(ratePrefix) ratePrefix.textContent = `1 ${foreignCurrency.code} = NT$`;
  if(rateInput) rateInput.value = existingRate > 0 ? existingRate : 1;

  function updateCalculation(){
    const r = parseFloat(rateInput.value) || 0;
    const twdAmt = Math.round(foreignAmt * r);
    if(resultAmtEl) resultAmtEl.textContent = `NT$ ${twdAmt.toLocaleString()}`;
  }
  updateCalculation();

  if(rateInput) rateInput.oninput = updateCalculation;

  if(fetchRateBtn){
    fetchRateBtn.onclick = async ()=>{
      const originalText = fetchRateBtn.textContent;
      fetchRateBtn.disabled = true;
      fetchRateBtn.textContent = t("currency.fetchingEllipsis");
      const rate = await fetchRateForCurrencyCode(foreignCurrency.code);
      fetchRateBtn.disabled = false;
      fetchRateBtn.textContent = originalText;
      if(rate){
        rateInput.value = rate;
        updateCalculation();
      } else {
        await sbAlert(t("currency.fetchRateFailed"), t("common.notifyDialogTitle"));
      }
    };
  }

  if(closeBtn){
    closeBtn.onclick = ()=>{ modal.classList.remove("show"); };
  }

  if(saveBtn){
    saveBtn.onclick = async ()=>{
      const r = parseFloat(rateInput.value) || 0;
      if(r <= 0){
        await sbAlert(t("currency.rateMustBePositive"), t("common.notifyDialogTitle"));
        return;
      }
      const newTwdAmt = Math.round(foreignAmt * r);
      if(newTwdAmt <= 0){
        await sbAlert(t("currency.convertedAmountMustBePositive"), t("common.notifyDialogTitle"));
        return;
      }

      saveBtn.disabled = true;
      saveBtn.textContent = t("currency.savingEllipsisPlain");

      const newPayers = (expRow.payers || []).map(p => ({ ...p, amount: newTwdAmt }));
      const newShares = (expRow.shares || []).map(s => ({ ...s, amount: newTwdAmt }));

      const { error: updateExpErr } = await sb.from("expenses").update({
        amount: newTwdAmt,
        note: t("currency.xcurNoteTemplate", {amount: foreignCurrency.symbol+formatAmt(foreignAmt), rate: r}),
        payers: newPayers,
        shares: newShares
      }).eq("id", expRow.id);

      if(updateExpErr){
        await sbAlert(t("currency.updateTwdLedgerFailed") + sbErrText(updateExpErr), t("settings.errorTitle"));
        saveBtn.disabled = false;
        saveBtn.textContent = t("currency.saveNewRate");
        return;
      }

      const { error: updateRepErr } = await sb.from("repayments").update({
        note: t("currency.xcurRepayNoteTemplate", {amount: newTwdAmt.toLocaleString(), rate: r, id: xcurId})
      }).eq("id", repRow.id);

      saveBtn.disabled = false;
      saveBtn.textContent = t("currency.saveNewRate");

      if(updateRepErr){
        await sbAlert(t("currency.xcurNoteSyncFailed", {error: sbErrText(updateRepErr)}), t("common.notifyDialogTitle"));
      }

      modal.classList.remove("show");
      await refreshExpenses();
      await sbAlert(t("currency.rateUpdateSuccess", {rate: r, amount: newTwdAmt.toLocaleString()}), t("common.notifyDialogTitle"));
    };
  }

  modal.classList.add("show");
}

function showPairDetail(
  debtorId,
  creditorId,
  expenses,
  repayments,
  owedMatrix
){

  // ==========================================================
  // 建立 / 取得詳細紀錄容器
  // ==========================================================

  currentPairDetail = { debtorId, creditorId };
  const pairKey = debtorId + "|" + creditorId;
  let olderCyclePage = pairOlderCyclePageMap[pairKey] || 0;

  let el = document.getElementById("matrixDetail");

  if(!el){

    el = document.createElement("div");

    el.id = "matrixDetail";

    const table =
      document.getElementById("debtMatrix");

    if(table && table.parentElement){
      table.parentElement.appendChild(el);
    }else{
      document.body.appendChild(el);
    }
  }


  // ==========================================================
  // 「往來紀錄」：不再嘗試把某筆還款歸因給某筆支出（那本來就是件模糊、
  // 沒有唯一正確答案的事），改成單純照時間順序列出這兩人之間所有支出跟
  // 還款，每一筆都顯示自己原本、真實的金額，後面附上「累計到這裡，誰欠
  // 誰多少」。這個累計餘額用跟 buildDebtMatrix 完全相同的規則（雙方各自
  // 累計、還款先沖同方向、沖不完的溢出才轉向）逐筆重演，所以走到最後一筆
  // 得到的數字，保證跟上面權威總表算出來的一致。
  // ==========================================================

  // 先建立「每一筆單獨事件」的完整清單（手動抵銷的兩筆還款也各自分開，
  // 不先合併）——這一步一定要含兩邊，不然雙變數重演會漏算其中一邊，導致
  // 算出來的餘額跟權威總表（buildDebtMatrix，兩邊都會處理）對不起來。
  // 合併成一張卡片是「畫面呈現」的事，晚一點再做。
  const timelineEvents = [];

  expenses.forEach(e => {
    const pairDebts = computeExpenseDebts(e);
    const forward = (pairDebts[creditorId] && pairDebts[creditorId][debtorId]) || 0; // debtorId 欠 creditorId
    const reverse = (pairDebts[debtorId] && pairDebts[debtorId][creditorId]) || 0; // creditorId 欠 debtorId
    if(forward > 0.005){
      timelineEvents.push({ type: "expense", expense: e, amount: forward, direction: "forward", date: e.expense_date || "", createdAt: e.created_at || "" });
    } else if(reverse > 0.005){
      timelineEvents.push({ type: "expense", expense: e, amount: reverse, direction: "reverse", date: e.expense_date || "", createdAt: e.created_at || "" });
    }
  });

  repayments.forEach(r => {
    const amount = Number(r.amount) || 0;
    if(amount <= 0.005) return;
    if(r.from_member === debtorId && r.to_member === creditorId){
      timelineEvents.push({ type: "repayment", repayment: r, amount, direction: "forward", date: r.payment_date || "", createdAt: r.created_at || "" });
    } else if(r.from_member === creditorId && r.to_member === debtorId){
      timelineEvents.push({ type: "repayment", repayment: r, amount, direction: "reverse", date: r.payment_date || "", createdAt: r.created_at || "" });
    }
  });

  // 按實際發生時間正序排列（舊到新；同一天同時刻時，支出先於還款發生）
  timelineEvents.sort((a, b) => {
    const timeA = a.createdAt || (a.date ? a.date + "T00:00:00.000Z" : "");
    const timeB = b.createdAt || (b.date ? b.date + "T00:00:00.000Z" : "");
    if(timeA && timeB && timeA !== timeB) return timeA.localeCompare(timeB);
    const dA = a.date || "", dB = b.date || "";
    if(dA !== dB) return dA.localeCompare(dB);
    const aIsExp = a.type === "expense" ? 0 : 1;
    const bIsExp = b.type === "expense" ? 0 : 1;
    return aIsExp - bIsExp;
  });
  // 記錄每筆事件在排序後陣列裡的實際位置——判斷「兩筆事件誰先誰後」要用
  // 這個位置，不能只比對時間字串。時間字串完全相同時（例如同一次「一鍵
  // 抵銷」建立的兩筆還款常常是同一秒），排序結果還是會有固定的先後順序，
  // 但比字串看不出來、會兩邊平手，用位置才抓得到真正誰在陣列裡排在後面。
  timelineEvents.forEach((ev, i) => { ev.orderIndex = i; });

  // 雙變數逐筆重演：forwardBal（debtorId 欠 creditorId）、
  // reverseBal（creditorId 欠 debtorId）各自獨立累計，還款只沖同方向的
  // 餘額，沖不完的部分才轉向溢出到另一邊——這跟 buildDebtMatrix 對還款
  // 的處理規則完全一樣，只是這裡逐筆記錄下每一步的結果。
  let forwardBal = 0, reverseBal = 0;
  timelineEvents.forEach(ev => {
    const beforeForward = forwardBal;
    const beforeReverse = reverseBal;
    if(ev.type === "expense"){
      if(ev.direction === "forward") forwardBal += ev.amount;
      else reverseBal += ev.amount;
    } else if(ev.direction === "forward"){
      const paid = Math.min(forwardBal, ev.amount);
      forwardBal -= paid;
      reverseBal += (ev.amount - paid);
    } else {
      const paid = Math.min(reverseBal, ev.amount);
      reverseBal -= paid;
      forwardBal += (ev.amount - paid);
    }
    ev.balanceForward = Math.round(forwardBal * 100) / 100;
    ev.balanceReverse = Math.round(reverseBal * 100) / 100;
    // debtorId 這個人自己實際欠款有沒有變化，才是決定顏色的依據——例如
    // 反方向的還款如果被反方向既有欠款完全吸收掉，debtorId 自己的欠款
    // 根本沒被動到，就不該染成紅色或綠色，維持中性。
    ev.forwardDelta = Math.round((forwardBal - beforeForward) * 100) / 100;
    ev.reverseDelta = Math.round((reverseBal - beforeReverse) * 100) / 100;
  });

  // 現在才把手動互相抵銷的兩筆還款合併成「一張卡片」方便閱讀——兩邊都已
  // 經在上面正確算進餘額了，這裡只挑其中一筆（先發生的那筆，方向固定是
  // 「debtorId 還 creditorId」）代表整組，並且直接沿用「兩筆都套用完之後」
  // 的餘額快照（也就是兩筆之中比較晚發生那筆的 balanceForward/Reverse），
  // 這樣小計才會是「這組抵銷結束後」的正確結果，不會漏算另一半。
  const offsetPairsByGroup = {};
  timelineEvents.forEach(ev => {
    if(ev.type !== "repayment" || !ev.repayment.offset_group) return;
    const group = offsetPairsByGroup[ev.repayment.offset_group] || (offsetPairsByGroup[ev.repayment.offset_group] = {});
    if(ev.direction === "forward") group.toCreditor = ev;
    else group.toDebtor = ev;
  });
  const skipIds = new Set();
  const mergedCardByGroup = {};
  Object.values(offsetPairsByGroup).forEach(pair => {
    if(!pair.toCreditor || !pair.toDebtor) return;
    const later = pair.toCreditor.orderIndex >= pair.toDebtor.orderIndex ? pair.toCreditor : pair.toDebtor;
    skipIds.add(pair.toCreditor.repayment.id);
    skipIds.add(pair.toDebtor.repayment.id);
    mergedCardByGroup[pair.toCreditor.repayment.offset_group] = {
      type: "repayment",
      repayment: pair.toCreditor.repayment,
      amount: pair.toCreditor.amount,
      direction: "forward",
      date: later.date,
      createdAt: later.createdAt,
      balanceForward: later.balanceForward,
      balanceReverse: later.balanceReverse,
      forwardDelta: Math.round((pair.toCreditor.forwardDelta + pair.toDebtor.forwardDelta) * 100) / 100,
      reverseDelta: Math.round((pair.toCreditor.reverseDelta + pair.toDebtor.reverseDelta) * 100) / 100
    };
  });
  const displayEvents = timelineEvents
    .filter(ev => !(ev.type === "repayment" && skipIds.has(ev.repayment.id)))
    .concat(Object.values(mergedCardByGroup))
    .sort((a, b) => {
      const timeA = a.createdAt || (a.date ? a.date + "T00:00:00.000Z" : "");
      const timeB = b.createdAt || (b.date ? b.date + "T00:00:00.000Z" : "");
      return timeA.localeCompare(timeB);
    });

  // ==========================================================
  // 金額統計（呼叫端／debt矩陣渲染時通常已經算好一份共用傳進來，
  // 不用再把全部支出/還款重新掃一次；沒傳的話才自己算）——這是畫面上方
  // 摘要、下方「一鍵抵銷」「記錄還款」按鈕實際使用的權威數字。
  // ==========================================================
  const owed = owedMatrix || buildDebtMatrix(expenses, repayments);
  const remainingDebt = (owed[creditorId] && owed[creditorId][debtorId]) || 0;
  const reverseDebt = (owed[debtorId] && owed[debtorId][creditorId]) || 0;
  const offsetAmt = Math.min(remainingDebt, reverseDebt);

  // 小計改成短小的色塊（不用完整句子）。顏色以「登入者本人」的角度為準，
  // 不是固定看 debtorId：我欠對方＝紅色（顯眼），對方欠我＝灰色（不顯眼，
  // 沒什麼好緊張的）；如果本人剛好不是這兩人之一（純粹查看別人的帳），才
  // 退回原本「debtorId 欠人用紅、被欠用灰」的預設判斷。
  const debtorName = escapeHtml(memberById[debtorId] || "?");
  const creditorName = escapeHtml(memberById[creditorId] || "?");
  // 顏色一律以「這個頁面的 debtorId（應付方 A）」為準：
  // 在 A 欠 B 的頁面中，只有「A 欠 B」會依增減動態變色：
  // 欠款增加（支出）用紅色（is-owe）、欠款減少（還款/沖銷）用綠色（is-repay）、歸零用灰色（is-owed）。
  // 而反向的「B 欠 A」在此頁面永遠維持中性灰色（is-owed），聚焦主體。
  const balanceText = (fwd, rev, fwdDelta = 0) => {
    if(fwd <= 0.01 && rev <= 0.01){
      return `<div class="ledger-row-balance"><span class="balance-chip is-clear">${t("currency.bothSettledNow")}</span></div>`;
    }
    const fwdCls = fwd <= 0.01 ? "is-owed" : (fwdDelta < -0.01 ? "is-repay" : "is-owe");

    return `<div class="ledger-row-balance">`
      + `<span class="balance-chip ${fwdCls}"><span class="chip-names">${t("currency.debtorOwesCreditor", {debtor: debtorName, creditor: creditorName})}</span> <span class="chip-amt">${SYM}${formatAmt(fwd)}</span></span>`
      + `<span class="balance-chip is-owed"><span class="chip-names">${t("currency.debtorOwesCreditor", {debtor: creditorName, creditor: debtorName})}</span> <span class="chip-amt">${SYM}${formatAmt(rev)}</span></span>`
      + `</div>`;
  };
  // 單筆事件金額前面的正負號/顏色，改成看這筆事件實際有沒有讓 debtorId
  // 自己的欠款（forwardBal）變動——例如反方向的還款如果被既有的反方向欠款
  // 完全吸收掉，debtorId 自己的欠款根本沒被動到，就不該染紅或染綠，維持
  // 中性色。forwardDelta > 0：debtorId 欠更多了（紅）；< 0：debtorId 欠
  // 變少了（綠，還款專用）；約等於 0：沒影響到 debtorId 自己那筆（中性）。
  const rowColor = (ev) => {
    if(ev.forwardDelta > 0.01) return { cls: "is-debit", sign: "+" };
    if(ev.forwardDelta < -0.01) return { cls: "is-repay", sign: "−" };
    return { cls: "is-credit", sign: ev.type === "expense" ? "+" : "−" };
  };
  // 卡片整體背景色的 class：有真的影響到 debtorId 欠款的卡片才加淺色底，
  // 完全沒影響的維持中性、淡化處理。
  const rowWrapClass = (ev) => {
    const cls = rowColor(ev).cls;
    if(cls === "is-debit") return "is-debit-row";
    if(cls === "is-repay") return "is-repay-row";
    return "is-neutral-row";
  };

  // 兩個方向的支出/還款都顯示在同一條時間軸裡，不再只挑單一方向——這樣
  // 才看得到完整的往來過程，數字也一定跟上面的權威總表一致。
  //
  // 把整條時間軸依「應付人（debtorId）自己的欠款歸零」的每一個時間點切
  // 成一段一段：最新一段（從上一次歸零到現在）永遠直接顯示；再更早的每
  // 一段都收在各自的「查看更早的紀錄」按鈕後面，一次只往前展開一段（回
  // 溯到再前一次歸零），不是一次全部倒出來。如果歸零點剛好就是最後一
  // 筆，至少保留那一筆讓人看到「怎麼結清的」。
  // 連續好幾筆都停在 0（例如結清後又發生幾筆跟這個方向無關的紀錄）算同一次
  // 歸零，只取這一段連續 0 的「最後一筆」當切點，不要每一筆 0 都各自切一
  // 段，否則會冒出好幾個沒有任何事件的空段。如果一開始（時間軸上第一筆
  // 事件）就已經是 0，那只是起始狀態，還沒有真的還清過什麼，不算一次
  // 歸零、不當作切點。
  const zeroIndices = [];
  {
    let i = 0;
    while(i < timelineEvents.length){
      if(timelineEvents[i].balanceForward <= 0.01){
        const runStart = i;
        while(i < timelineEvents.length && timelineEvents[i].balanceForward <= 0.01) i++;
        if(runStart > 0) zeroIndices.push(i - 1);
      } else {
        i++;
      }
    }
  }
  // cutoffTimes：由新到舊排列的切點時間，cutoffTimes[0] 是「最近一次歸零」、
  // cutoffTimes[1] 是「再前一次歸零」……如果整段歷史從未歸零過，退回原本
  // 的預設行為：只有一個切點（第一筆事件本身），代表全部都算「最新」。
  //
  // 如果最近一次歸零剛好就是最後一筆（現在已經結清、後面沒有新動作），
  // 不該把那筆結清事件硬留在「目前」區塊充當還沒結清的樣子——這裡改用一
  // 個比任何真實時間都大的哨兵值當切點，讓「目前」直接淨空、改顯示已結
  // 清；那筆結清事件連同它前面的歷史，一起收進「上一輪」可以回頭查看。
  const FUTURE_SENTINEL = "9999-12-31T23:59:59.999Z";
  const cutoffIndices = zeroIndices.length ? zeroIndices.slice().reverse().map(zi => zi + 1) : [0];
  const cutoffTimes = [];
  cutoffIndices.forEach(idx => {
    const t = idx >= timelineEvents.length
      ? FUTURE_SENTINEL
      : (timelineEvents[idx] ? (timelineEvents[idx].createdAt || (timelineEvents[idx].date ? timelineEvents[idx].date + "T00:00:00.000Z" : "")) : null);
    if(t === null) return;
    if(cutoffTimes[cutoffTimes.length - 1] !== t) cutoffTimes.push(t);
  });

  // 用「切點那一筆的實際發生時間」分段，套用到合併過的顯示清單上（合併
  // 後的清單筆數、順序都跟原始清單不一樣，不能再直接比 index）。
  function segmentIndexForTime(t){
    for(let m = 0; m < cutoffTimes.length; m++){
      if(t >= cutoffTimes[m]) return m;
    }
    return cutoffTimes.length;
  }
  const allEventsDisplayAsc = displayEvents.map(ev => {
    const t = ev.createdAt || (ev.date ? ev.date + "T00:00:00.000Z" : "");
    return { ev, segment: segmentIndexForTime(t) };
  });
  // 預設「新到舊」；使用者可按排序按鈕切換成「舊到新」，狀態存在 ledgerSortAsc。
  const allEventsDisplay = ledgerSortAsc ? allEventsDisplayAsc : allEventsDisplayAsc.slice().reverse();
  window.__sbPairStmt = { debtorId, creditorId, items: allEventsDisplayAsc };

  const maxSegment = cutoffTimes.length; // 0 = 最新一段，數字愈大代表愈早
  const visibleEvents = allEventsDisplay.filter(x => x.segment === 0).map(x => x.ev);
  // 把每一輪「已經結清的舊週期」各自收成一頁，過濾掉沒有任何事件的「虛擬」
  // 分段（例如這對人之間從來沒有真的歸零過，也不該多出一輪空白的紀錄）。
  // historicalCycles[0] 是離現在最近的一輪，數字愈大愈早。
  const historicalCycles = [];
  for(let s = 1; s <= maxSegment; s++){
    const evs = allEventsDisplay.filter(x => x.segment === s).map(x => x.ev);
    if(evs.length) historicalCycles.push(evs);
  }
  const totalCyclePages = historicalCycles.length;
  if(olderCyclePage > totalCyclePages) olderCyclePage = totalCyclePages;
  pairOlderCyclePageMap[pairKey] = olderCyclePage;
  const olderEvents = olderCyclePage > 0 ? historicalCycles[olderCyclePage - 1] : [];
  // 畫面上顯示的輪數跟內部索引方向相反：內部 olderCyclePage=1 是「離現在
  // 最近的一輪」，但使用者往前（上一輪）翻應該要看到數字愈翻愈小，翻到
  // 最早那一輪剛好是「第 1 輪」，所以顯示用的輪數要反過來算。
  const displayRound = olderCyclePage > 0 ? (totalCyclePages - olderCyclePage + 1) : 0;

  // ==========================================================
  // 建立詳細紀錄
  // ==========================================================
  let html = `
    <div class="debt-detail-panel">

      <!-- 頂部列：左邊大標題，右邊獨立關閉按鈕 -->
      <div class="debt-detail-top-bar">
        <div class="debt-detail-title-main">
          <span class="debt-detail-title-icon"><span class="sb-ico" style="--ico:var(--ico-chart)" aria-hidden="true"></span></span>
          <span>${t("currency.debtDetailTitle")}</span>
        </div>
        <button type="button" id="matrixStatementBtn" class="debt-detail-stmt-btn">${sbIcon("list")}<span>${t("stmt.btn")}</span></button>
        <button type="button" id="matrixDetailClose" class="debt-detail-close" aria-label="${t("common.close")}">✕</button>
      </div>

      <!-- 頂部動態金流傳送條（獨立滿版置中） -->
      <div class="debt-detail-header">
        <div class="debt-flow-header-card ${remainingDebt <= 0.01 ? 'is-settled' : ''}">
          <!-- 應付方 -->
          <div class="debt-flow-party debtor">
            <div class="debt-flow-avatar-wrap">
              ${renderAvatarHTML({ id: debtorId, name: memberById[debtorId] }, "avatar-md")}
              <span class="debt-flow-role-badge debtor">${t("currency.payerRoleBadge")}</span>
            </div>
            <span class="debt-flow-name" title="${escapeHtml(memberById[debtorId] || "")}">${escapeHtml(memberById[debtorId] || "?")}</span>
          </div>

          <!-- 中央金流與金額 -->
          <div class="debt-flow-center">
            <div class="debt-flow-arrow-track">
              <span class="debt-flow-arrow">➔</span>
            </div>
            <div class="debt-flow-amount-pill ${remainingDebt <= 0.01 ? 'settled' : ''}">
              ${remainingDebt > 0.01 ? t("currency.owesAmountPill", {amount: SYM+formatAmt(remainingDebt)}) : t("currency.settledCheckSimple")}
            </div>
          </div>

          <!-- 收款方 -->
          <div class="debt-flow-party creditor">
            <div class="debt-flow-avatar-wrap">
              ${renderAvatarHTML({ id: creditorId, name: memberById[creditorId] }, "avatar-md")}
              <span class="debt-flow-role-badge creditor">${t("currency.receiverRoleBadge")}</span>
            </div>
            <span class="debt-flow-name" title="${escapeHtml(memberById[creditorId] || "")}">${escapeHtml(memberById[creditorId] || "?")}</span>
          </div>
        </div>
      </div>

      <!-- 往來分頁切換器（有歷史結清存檔時顯示） -->
      ${totalCyclePages > 0 ? `
        <div class="debt-cycle-tabs">
          <button type="button" class="debt-cycle-tab ${olderCyclePage === 0 ? 'active' : ''}" id="matrixActiveCycleTab">
            ${t("currency.activeTab", {count: visibleEvents.length})}
          </button>
          <button type="button" class="debt-cycle-tab ${olderCyclePage > 0 ? 'active' : ''}" id="matrixHistoryCycleTab">
            ${t("currency.settledRecordsTab", {count: totalCyclePages})}
          </button>
        </div>
      ` : ""}

      <!-- 往來紀錄主體 -->
      <div class="debt-detail-section">
        <div class="debt-section-title">
          <span class="debt-section-icon">${sbIcon(olderCyclePage > 0 ? "clock" : "list")}</span>
          <span>${olderCyclePage > 0 ? t("currency.settledRecordsTitle") : t("currency.transactionHistoryTitle")}</span>
          <span class="debt-section-count">${t("common.countUnit", {count: olderCyclePage > 0 ? olderEvents.length : visibleEvents.length})}</span>
          <button type="button" class="ledger-sort-toggle-btn" id="matrixLedgerSortBtn" title="${t("currency.toggleSortDirection")}" aria-label="${t("currency.toggleSortDirection")}">
            ${ledgerSortAsc ? t("currency.sortOldToNew") : t("currency.sortNewToOld")}
          </button>
        </div>

        ${olderCyclePage > 0 ? `
          <!-- 歷史存檔步進卡片 -->
          <div class="debt-archive-stepper-card">
            <button type="button" class="archive-step-btn" id="matrixCyclePrevBtn" ${olderCyclePage >= totalCyclePages ? "disabled" : ""}>${t("currency.prevRound")}</button>
            <div class="archive-step-info">
              <span class="archive-step-title">${t("currency.roundLabel", {round: displayRound, total: totalCyclePages})}</span>
              <span class="archive-step-sub">${t("currency.settledCheckSuffix")}</span>
            </div>
            <button type="button" class="archive-step-btn" id="matrixCycleNextBtn" ${olderCyclePage <= 1 ? "disabled" : ""}>${t("currency.nextRound")}</button>
          </div>
        ` : ""}

        <div class="debt-expense-list ${((olderCyclePage > 0 ? olderEvents.length : visibleEvents.length) > 0) ? '' : 'is-empty'}">
  `;

  // ==========================================================
  // 往來紀錄：支出、還款依實際時間排列，每一筆都顯示自己原本的真實金額，
  // 後面附上「小計：走到這裡誰欠誰多少」——不做任何歸因或調整，最後一筆
  // 的小計保證跟上面權威欠款總表一致。
  // ==========================================================
  const renderTimelineCard = (ev) => {
    if(ev.type === "expense"){
      const e = ev.expense;
      const myId = myMember && myMember.id;
      const canEditExpense = isExpenseParty(e, myId) || e.created_by === myId;
      const firstLine = getFirstLineDesc(e.description || t("summary.untitledExpense"));
      const isAiSplit = Boolean(e.description && (e.description.includes("<!--AI_RECEIPT_DATA:") || e.description.includes("(AI自動拆單)") || e.description.includes("📋 品項明細")));
      const isExpXcur = isXcurStr(e.description);
      const expXcurId = isExpXcur ? extractXcurId(e.description) : null;
      const catMeta = (window.getCategoryMeta && window.getCategoryMeta(firstLine, e.note, e.category)) || { icon: sbIcon("receipt") };

      return `
        <div class="ledger-row-wrap ${rowWrapClass(ev)}" data-id="${e.id}">
          <div class="ledger-timeline-node is-expense"${catMeta.color ? ` style="--cat:${catMeta.color}"` : ""} title="${t("currency.expenseIconTitle", {icon: catMeta.name || ""})}">${catMeta.icon || sbIcon("receipt")}</div>
          <div class="ledger-row ledger-row-open-expense" data-id="${e.id}">
            <div class="ledger-row-header">
              <div class="ledger-row-name">
                ${escapeHtml(firstLine)}${isAiSplit ? `<span class="ai-split-badge" style="font-size:10px;font-weight:700;padding:1px 5px;border-radius:6px;background:color-mix(in srgb, var(--btn-primary) 14%, var(--paper));color:var(--btn-primary);margin-left:5px;">${t("currency.aiShortBadge")}</span>` : ""}${isExpXcur ? `<span class="xcur-badge">${t("currency.xcurBadge")}</span>` : ""}${cmtBadgeHTML(e.id)}
              </div>
              <div class="ledger-row-amount ${rowColor(ev).cls}">${rowColor(ev).sign}${SYM}${formatAmt(ev.amount)}</div>
            </div>
            <div class="ledger-row-sub">
              <div class="ledger-row-date">
                ${escapeHtml(e.expense_date || "")}${formatTime(e.created_at, e.expense_date) ? " " + formatTime(e.created_at, e.expense_date) : ""}
              </div>
              ${canEditExpense ? `
                <div class="ledger-row-quick-actions">
                  ${isExpXcur ? `
                    ${expXcurId ? `<button type="button" class="exp-xcur-editrate" data-xcur="${expXcurId}" title="${t("currency.editRateTitle")}" aria-label="${t("currency.editRateTitle")}">✎</button>` : ""}
                    <button type="button" class="exp-del debt-exp-del exp-xcur-restore" data-id="${e.id}" title="${t("currency.restoreThisTransferTitle")}" aria-label="${t("currency.restoreAria")}">↺</button>
                  ` : `
                    <button type="button" class="exp-edit debt-exp-edit" data-id="${e.id}" title="${t("common.edit")}" aria-label="${t("common.edit")}">✎</button>
                    <button type="button" class="exp-del debt-exp-del" data-id="${e.id}" title="${t("settings.delete")}" aria-label="${t("settings.delete")}">✕</button>
                  `}
                </div>
              ` : ""}
            </div>
            ${balanceText(ev.balanceForward, ev.balanceReverse, ev.forwardDelta, ev.reverseDelta)}
          </div>
        </div>
      `;
    }

    const r = ev.repayment;
    const amount = ev.amount;
    const myId = myMember && myMember.id;
    const canEditRepay = r.offset_group
      ? isRepaymentParty(r, myId)
      : (isRepaymentParty(r, myId) || r.created_by === myId);
    const isRepXcur = isXcurStr(r.note) || isXcurStr(r.offset_group);
    const repXcurId = isRepXcur ? (r.offset_group || extractXcurId(r.note)) : null;
    const rc = repayConfirmBits(r);
    return `
      <div class="ledger-row-wrap ${rowWrapClass(ev)}" data-id="${r.id}">
        <div class="ledger-timeline-node is-repay" title="${t("currency.repaymentIconTitle")}"><span class="sb-ico" style="--ico:var(--ico-wallet)" aria-hidden="true"></span></div>
        <div class="ledger-row" onclick="if(!event.target.closest('button')){this.closest('.ledger-row-wrap').classList.toggle('is-expanded')}">
          <div class="ledger-row-header">
            <div class="ledger-row-name">
              ${(r.offset_group && !isXcurStr(r.offset_group)) ? `<span class="champion-tag">${t("currency.offsetTag")}</span> ` : ""}${t("currency.repayFromTo", {from: escapeHtml(memberById[r.from_member] || "?"), to: escapeHtml(memberById[r.to_member] || "?")})}${(isXcurStr(r.note) || isXcurStr(r.offset_group)) ? `<span class="xcur-badge">${t("currency.convertedToTwd")}</span>` : ""}${rc.pill}
            </div>
            <div class="ledger-row-amount ${rowColor(ev).cls}">${rowColor(ev).sign}${SYM}${formatAmt(amount)}</div>
          </div>
          <div class="ledger-row-sub">
            <div class="ledger-row-date">
              ${escapeHtml(r.payment_date || "")}${formatTime(r.created_at, r.payment_date) ? " " + formatTime(r.created_at, r.payment_date) : ""}
            </div>
            ${canEditRepay ? `
              <div class="ledger-row-quick-actions">
                ${isRepXcur ? `
                  ${repXcurId ? `<button class="exp-xcur-editrate" data-xcur="${repXcurId}" title="${t("currency.editRateTitle")}" aria-label="${t("currency.editRateTitle")}">✎</button>` : ""}
                  <button class="exp-del ${r.offset_group ? "debt-repay-del-group" : "debt-repay-del"} exp-xcur-restore" data-id="${r.id}" data-group="${r.offset_group || ""}" title="${t("currency.restoreThisTransferTitle")}" aria-label="${t("currency.restoreAria")}">↺</button>
                ` : `
                  ${!r.offset_group ? `<button class="exp-edit debt-repay-edit" data-id="${r.id}" title="${t("common.edit")}" aria-label="${t("common.edit")}">✎</button>` : ""}
                  <button class="exp-del ${r.offset_group ? "debt-repay-del-group" : "debt-repay-del"}" data-id="${r.id}" data-group="${r.offset_group || ""}" title="${t("settings.delete")}" aria-label="${t("settings.delete")}">✕</button>
                `}
              </div>
            ` : ""}
          </div>
          ${balanceText(ev.balanceForward, ev.balanceReverse, ev.forwardDelta, ev.reverseDelta)}
          ${rc.acts}
        </div>
        <div class="ledger-row-detail">
          <div class="debt-info-row">
            <span class="debt-info-label">${t("currency.recordedByLabel")}</span>
            <div class="debt-info-value">${escapeHtml(memberById[r.created_by] || "?")}</div>
          </div>
          ${cleanXcurText(r.note) ? `
            <div class="debt-info-row">
              <span class="debt-info-label">${t("currency.noteLabel")}</span>
              <div class="debt-info-value">${escapeHtml(cleanXcurText(r.note))}</div>
            </div>
          ` : ""}
        </div>
      </div>
    `;
  };

  const ledgerShowKey = pairKey + "|" + olderCyclePage;
  const renderLimited = (list) => {
    const limit = pairLedgerShowMap[ledgerShowKey] || LEDGER_PAGE;
    const hidden = Math.max(0, list.length - limit);
    const moreBtn = hidden ? `<button type="button" class="ledger-more-btn" id="matrixLedgerMoreBtn">${t("currency.ledgerShowMore", { n: hidden })}</button>` : "";
    // 新到舊：最新的在最上面，取前面 N 筆；舊到新：最新的在最下面，取最後 N 筆
    const shown = ledgerSortAsc ? list.slice(hidden) : list.slice(0, limit);
    if(ledgerSortAsc) html += moreBtn;
    shown.forEach(ev => { html += renderTimelineCard(ev); });
    if(!ledgerSortAsc) html += moreBtn;
  };
  if(olderCyclePage > 0){
    // 正在瀏覽歷史已結清存檔
    if(olderEvents.length) renderLimited(olderEvents);
  } else if(visibleEvents.length){
    // 正在瀏覽進行中
    renderLimited(visibleEvents);
  } else if(remainingDebt > 0.01){
    // 目前這個方向沒有直接的支出/還款紀錄，但金額卻不是 0——代表這筆欠款
    // 是從對方那邊的多還／溢付轉過來的，不是憑空冒出來的錯誤。
    html += `
      <div class="debt-empty-state">
        <div class="debt-empty-icon"><span class="sb-ico" style="--ico:var(--ico-wallet)" aria-hidden="true"></span></div>
        <div class="debt-empty-title">
          ${t("currency.pendingSettleAmount", {amount: SYM+formatAmt(remainingDebt)})}
        </div>
        <div class="debt-empty-text">
          ${t("currency.overpaidExplanation", {name: escapeHtml(memberById[creditorId] || t("currency.counterpartFallback"))})}
        </div>
      </div>
    `;
  } else {
    // 進行中目前已全數結清
    html += `
      <div class="debt-empty-state">
        <div class="debt-settled-stamp-wrap">
          <div class="debt-settled-stamp">
            <div class="stamp-inner">
              <span class="stamp-check">✓</span>
              <span class="stamp-text">ALL CLEARED</span>
              <span class="stamp-sub">${t("currency.allClearedSubtext")}</span>
            </div>
          </div>
        </div>
        ${totalCyclePages > 0 ? `
          <button type="button" class="btn secondary small" id="matrixViewHistoryArchiveBtn" style="margin:10px auto 4px;display:block;white-space:nowrap;">
            ${t("currency.settledRecordsRoundsBtn", {count: totalCyclePages})}
          </button>
        ` : ""}
      </div>
    `;
  }

  html += `
        </div>
      </div>
  `;

  // ==========================================================
  // 底部狀態與操作列
  // ==========================================================
  if(olderCyclePage > 0){
    // 歷史存檔底部
    html += `
      <div class="debt-archive-footer-card">
        <div class="archive-settled-text">${t("currency.roundFullySettled")}</div>
        <button type="button" class="btn secondary small" id="matrixBackToActiveBtn">${t("currency.backToActive")}</button>
      </div>
    `;
  } else {
    // 進行中底部
    if(offsetAmt > 0.01){
      const canOffset = myMember && (debtorId === myMember.id || creditorId === myMember.id);
      html += `
        <div class="debt-offset-card">
          <div class="debt-offset-text">
            ${t("currency.mutualOffsetExplanation", {creditor: escapeHtml(memberById[creditorId] || "?"), debtor: escapeHtml(memberById[debtorId] || "?"), reverseAmount: SYM+formatAmt(reverseDebt), offsetAmount: SYM+formatAmt(offsetAmt)})}
          </div>
          ${canOffset ? `<button type="button" id="matrixDetailOffsetBtn" class="btn secondary small">
            ${t("currency.oneClickOffsetBtn", {amount: SYM+formatAmt(offsetAmt)})}
          </button>` : ""}
        </div>
      `;
    }

    if(remainingDebt <= 0.01 && visibleEvents.length > 0){
      html += `
        <div class="debt-cleared">
          <span class="debt-cleared-icon">✓</span>
          <span>${t("currency.debtFullyCleared")}</span>
        </div>
      `;
    }

    if(remainingDebt > 0.01){
      const debtorRow = MEMBERS.find(m => m.id === debtorId);
      const canRemind = myMember && creditorId === myMember.id && debtorId !== myMember.id && !(debtorRow && !debtorRow.user_id);
      html += `
        <div class="debt-repay-action-wrap" style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" class="btn btn-repay-direct" id="matrixDetailRepayBtn" data-debtor="${debtorId}" data-creditor="${creditorId}" data-amt="${remainingDebt}">
            ${t("currency.recordRepaymentBtn", {debtor: escapeHtml(memberById[debtorId] || "?"), creditor: escapeHtml(memberById[creditorId] || "?"), amount: SYM+formatAmt(remainingDebt)})}
          </button>
          ${CURRENCY !== "TWD" ? `
            <button type="button" class="btn secondary btn-twd-settle" id="matrixDetailTwdSettleBtn" data-debtor="${debtorId}" data-creditor="${creditorId}" data-amt="${remainingDebt}">
              ${t("currency.twdSettleBtn")}
            </button>
          ` : ""}
          ${canRemind ? `
            <button type="button" class="btn-remind-direct" id="matrixDetailRemindBtn" data-debtor="${debtorId}" data-creditor="${creditorId}" data-amt="${remainingDebt}">
              ${t("currency.remindCounterpartBtn")}
            </button>
          ` : ""}
        </div>
      `;
    }
  }

  html += `

    </div>

  `;


  // ==========================================================
  // 寫入畫面
  // ==========================================================

  el.innerHTML = html;

  // 打開「你欠他錢」或「他欠你錢」的那個人時，派派在明細上方探頭補一句
  if(myMember && (debtorId === myMember.id || creditorId === myMember.id) && typeof window.sbNagPeekHTML === "function"){
    const theyOwe = creditorId === myMember.id;
    const other = theyOwe ? debtorId : creditorId;
    const peek = window.sbNagPeekHTML(other, CURRENCY, memberById[other] || "?", theyOwe);
    const hdr = el.querySelector(".debt-detail-header");
    if(peek && hdr) hdr.insertAdjacentHTML("afterend", peek);
  }

  el.style.display = "block";

  // ==========================================================
  // 關閉
  // ==========================================================

  const closeBtn =
    document.getElementById(
      "matrixDetailClose"
    );


  if(closeBtn){
    closeBtn.onclick = ()=>{
      el.style.display = "none";
      currentPairDetail = null;
    };
  }
  const stmtBtn = document.getElementById("matrixStatementBtn");
  if(stmtBtn) stmtBtn.onclick = openPairStatement;

  // ==========================================================
  // 往來紀錄排序方向切換（新到舊 / 舊到新）
  // ==========================================================
  const ledgerMoreBtn = document.getElementById("matrixLedgerMoreBtn");
  if(ledgerMoreBtn){
    ledgerMoreBtn.addEventListener("click", ()=>{
      const anchor = ledgerSortAsc ? ledgerMoreBtn.nextElementSibling : null;
      const anchorId = anchor && anchor.dataset.id;
      const before = anchor ? anchor.getBoundingClientRect().top : 0;
      pairLedgerShowMap[ledgerShowKey] = (pairLedgerShowMap[ledgerShowKey] || LEDGER_PAGE) + LEDGER_PAGE;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
      if(anchorId){
        const again = document.querySelector('#matrixDetail .ledger-row-wrap[data-id="' + CSS.escape(anchorId) + '"]');
        if(again) window.scrollBy(0, again.getBoundingClientRect().top - before);
      }
    });
  }
  const ledgerSortBtn = document.getElementById("matrixLedgerSortBtn");
  if(ledgerSortBtn){
    ledgerSortBtn.addEventListener("click", ()=>{
      ledgerSortAsc = !ledgerSortAsc;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }

  // ==========================================================
  // 進行中 vs 歷史存檔 分頁切換
  // ==========================================================
  const activeCycleTab = document.getElementById("matrixActiveCycleTab");
  if(activeCycleTab){
    activeCycleTab.addEventListener("click", ()=>{
      pairOlderCyclePageMap[pairKey] = 0;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }
  const historyCycleTab = document.getElementById("matrixHistoryCycleTab");
  if(historyCycleTab){
    historyCycleTab.addEventListener("click", ()=>{
      pairOlderCyclePageMap[pairKey] = 1;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }
  const viewHistoryArchiveBtn = document.getElementById("matrixViewHistoryArchiveBtn");
  if(viewHistoryArchiveBtn){
    viewHistoryArchiveBtn.addEventListener("click", ()=>{
      pairOlderCyclePageMap[pairKey] = 1;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }
  const backToActiveBtn = document.getElementById("matrixBackToActiveBtn");
  if(backToActiveBtn){
    backToActiveBtn.addEventListener("click", ()=>{
      pairOlderCyclePageMap[pairKey] = 0;
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }

  // ==========================================================
  // 已結清的舊週期：上一輪／下一輪
  // ==========================================================
  const cyclePrevBtn = document.getElementById("matrixCyclePrevBtn");
  if(cyclePrevBtn){
    cyclePrevBtn.addEventListener("click", ()=>{
      if(olderCyclePage < totalCyclePages) pairOlderCyclePageMap[pairKey] = olderCyclePage + 1; // 上一輪 = 更早的一輪
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }
  const cycleNextBtn = document.getElementById("matrixCycleNextBtn");
  if(cycleNextBtn){
    cycleNextBtn.addEventListener("click", ()=>{
      if(olderCyclePage > 1) pairOlderCyclePageMap[pairKey] = olderCyclePage - 1; // 下一輪 = 更接近現在的一輪
      showPairDetail(debtorId, creditorId, expenses, repayments, owedMatrix);
    });
  }

  // ==========================================================
  // 前往記錄還款（自動帶入資訊並切換至還款頁）
  // ==========================================================
  const repayDirectBtn = document.getElementById("matrixDetailRepayBtn");
  if(repayDirectBtn){
    repayDirectBtn.onclick = ()=>{
      const fromId = repayDirectBtn.dataset.debtor;
      const toId = repayDirectBtn.dataset.creditor;
      const amt = repayDirectBtn.dataset.amt;

      // 1. 關閉明細
      el.style.display = "none";

      // 2. v1051：打開「記一筆」面板的還款，帶好誰還誰、多少
      if(window.sbAddForm){ sbOpenAddForm({ mode: "repay", currency: CURRENCY, repay: { from: fromId, to: toId, amount: amt } }); }
    };
  }

  // ==========================================================
  // 以臺幣結算（換算匯率並前往臺幣帳本記錄）
  // ==========================================================
  const twdSettleBtn = document.getElementById("matrixDetailTwdSettleBtn");
  const twdSettleModal = document.getElementById("twdSettleModal");
  if(twdSettleBtn && twdSettleModal){
    twdSettleBtn.onclick = ()=>{
      const fromId = twdSettleBtn.dataset.debtor;
      const toId = twdSettleBtn.dataset.creditor;
      const amt = Number(twdSettleBtn.dataset.amt) || 0;
      const debtorName = memberById[fromId] || "?";
      const creditorName = memberById[toId] || "?";

      // 關閉明細
      el.style.display = "none";

      const routeEl = document.getElementById("twdSettleRoute");
      const origAmtEl = document.getElementById("twdSettleOrigAmt");
      const ratePrefix = document.getElementById("twdSettleRatePrefix");
      const rateInput = document.getElementById("twdSettleRateInput");
      const resultAmtEl = document.getElementById("twdSettleResultAmt");
      const resultFormulaEl = document.getElementById("twdSettleResultFormula");
      const fetchRateBtn = document.getElementById("twdSettleFetchRateBtn");
      const goTwdBtn = document.getElementById("twdSettleGoTwdBtn");
      const closeTwdBtn = document.getElementById("twdSettleCloseBtn");

      if(routeEl) routeEl.innerHTML = `<b>${escapeHtml(debtorName)}</b> <span>${t("currency.owesInline")}</span> <b>${escapeHtml(creditorName)}</b>`;
      if(origAmtEl) origAmtEl.textContent = `${SYM}${formatAmt(amt)} ${CURRENCY_LABEL}`;
      if(ratePrefix) ratePrefix.textContent = `1 ${CURRENCY} = NT$`;

      let currentRate = conversionRate || 1;
      if(rateInput) rateInput.value = currentRate;

      function updateCalculation(){
        const r = parseFloat(rateInput.value) || 0;
        const twdAmt = Math.round(amt * r);
        if(resultAmtEl) resultAmtEl.textContent = `NT$ ${twdAmt.toLocaleString()}`;
        if(resultFormulaEl) resultFormulaEl.textContent = `${SYM}${formatAmt(amt)} × ${r} = NT$${twdAmt.toLocaleString()}`;
      }

      if(rateInput){
        rateInput.oninput = updateCalculation;
      }
      if(fetchRateBtn){
        fetchRateBtn.onclick = async ()=>{
          if(conversionRate){
            rateInput.value = conversionRate;
            updateCalculation();
            return;
          }
          const originalText = fetchRateBtn.textContent;
          fetchRateBtn.disabled = true;
          fetchRateBtn.textContent = t("currency.fetchingEllipsis");
          const rate = await fetchConversionRate();
          fetchRateBtn.disabled = false;
          fetchRateBtn.textContent = originalText;
          rateInput.value = rate || conversionRate || 1;
          updateCalculation();
        };
      }

      updateCalculation();

      const directClearBtn = document.getElementById("twdSettleDirectClearBtn");
      if(directClearBtn){
        directClearBtn.disabled = false;
        directClearBtn.textContent = t("currency.oneClickSettleHereBtn", {currency: CURRENCY_LABEL});
        directClearBtn.onclick = async ()=>{
          const r = parseFloat(rateInput.value) || (conversionRate || 1);
          const twdAmt = Math.round(amt * r);
          const note = t("currency.directClearNote", {amount: twdAmt.toLocaleString(), rate: r});
          const today = sbIsoDay(new Date());

          directClearBtn.disabled = true;
          directClearBtn.textContent = t("currency.settlingEllipsis");

          const { error } = await sb.from("repayments").insert({
            from_member: fromId,
            to_member: toId,
            amount: amt,
            note: note,
            payment_date: today,
            created_by: myMember.id,
            currency: CURRENCY
          });

          if(error){
            await sbAlert(t("currency.settleFailed") + sbErrText(error), t("settings.errorTitle"));
            directClearBtn.disabled = false;
            directClearBtn.textContent = t("currency.oneClickSettleHereBtn", {currency: CURRENCY_LABEL});
            return;
          }

          twdSettleModal.classList.remove("show");
          await refreshExpenses();
        };
      }

      if(goTwdBtn){
        goTwdBtn.textContent = t("currency.convertToTwdDebtBtn");
        goTwdBtn.onclick = async ()=>{
          const r = parseFloat(rateInput.value) || (conversionRate || 1);
          const twdAmt = Math.round(amt * r);
          if(twdAmt <= 0){
            await sbAlert(t("currency.convertedAmountMustBePositive"), t("common.notifyDialogTitle"));
            return;
          }

          const xcurId = generateUUID();
          const today = sbIsoDay(new Date());

          goTwdBtn.disabled = true;
          goTwdBtn.textContent = t("currency.transferringEllipsis");

          // 1. 在外幣帳本建立還款 (結清外幣欠款)
          const { data: repData, error: repErr } = await sb.from("repayments").insert({
            from_member: fromId,
            to_member: toId,
            amount: amt,
            note: t("currency.xcurRepayNoteTemplate", {amount: twdAmt.toLocaleString(), rate: r, id: xcurId}),
            payment_date: today,
            created_by: myMember.id,
            currency: CURRENCY,
            offset_group: xcurId
          }).select();

          if(repErr){
            await sbAlert(t("currency.transferFailed") + sbErrText(repErr), t("settings.errorTitle"));
            goTwdBtn.disabled = false;
            goTwdBtn.textContent = t("currency.convertToTwdDebtBtn");
            return;
          }

          // 2. 在臺幣 (TWD) 帳本建立支出 (使債權人墊付，債務人產生應負擔之欠款)
          const descTitle = t("currency.xcurDebtTransferTitle", {currency: CURRENCY_LABEL, id: xcurId});
          const descNote = t("currency.xcurNoteTemplate", {amount: SYM+formatAmt(amt), rate: r});

          const { error: expErr } = await sb.from("expenses").insert({
            description: descTitle,
            note: descNote,
            amount: twdAmt,
            expense_date: today,
            created_by: myMember.id,
            currency: "TWD",
            category: "xcur",
            payers: [{ member_id: toId, amount: twdAmt }],
            shares: [{ member_id: fromId, amount: twdAmt }]
          });

          if(expErr){
            if(repData && repData[0]){
              await sb.from("repayments").delete().eq("id", repData[0].id);
            }
            await sbAlert(t("currency.writeTwdLedgerFailed") + sbErrText(expErr), t("settings.errorTitle"));
            goTwdBtn.disabled = false;
            goTwdBtn.textContent = t("currency.convertToTwdDebtBtn");
            return;
          }

          twdSettleModal.classList.remove("show");
          await refreshExpenses();
          if(typeof fireConfetti === "function") fireConfetti();
          await sbAlert(
            t("currency.xcurTransferSuccessMsg", {
              currency: CURRENCY_LABEL, amount: SYM+formatAmt(amt), twdAmount: twdAmt.toLocaleString(),
              debtor: memberById[fromId] || t("currency.debtorHeader"), creditor: memberById[toId] || t("currency.creditorHeader")
            }),
            t("common.notifyDialogTitle")
          );
        };
      }

      if(closeTwdBtn){
        closeTwdBtn.onclick = ()=>{
          twdSettleModal.classList.remove("show");
        };
      }
      twdSettleModal.classList.add("show");
    };
  }

  // 催款提醒：只有債權人（欠款表裡的「該收」那一方）自己看得到這顆
  // 按鈕，實際發送邏輯是 sendDebtReminderFromBtn()。
  const remindBtn = document.getElementById("matrixDetailRemindBtn");
  if(remindBtn){
    remindBtn.onclick = () => sendDebtReminderFromBtn(remindBtn);
  }

  // ==========================================================
  // 點支出列（編輯/刪除按鈕以外的地方）直接開啟完整的支出明細彈出視窗。
  // 這裡要用 addEventListener 綁在這個閉包裡呼叫 showExpenseDebtDetail，
  // 不能用 inline onclick——app.js 整份包在最外層的 IIFE 裡，inline
  // onclick 是在全域作用域執行，看不到閉包內部的函式，之前就是這樣點了
  // 沒反應。
  // ==========================================================
  el.querySelectorAll(".ledger-row-open-expense").forEach(rowEl=>{
    rowEl.addEventListener("click", (evt)=>{
      if(evt.target.closest("button")) return;
      const e = expenses.find(x => x.id === rowEl.dataset.id);
      if(e) showExpenseDebtDetail(e);
    });
  });

  // ==========================================================
  // 支出／還款的編輯、刪除（權限跟「記錄」分頁一致，只有本人能動）
  // ==========================================================

  el.querySelectorAll(".debt-exp-edit").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const e = expenses.find(x => x.id === btn.dataset.id);
      if(!e) return;
      el.style.display = "none";
      startEditExpense(e);
    });
  });

  el.querySelectorAll(".debt-exp-del").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const e = expenses.find(x => x.id === btn.dataset.id);
      const rawDesc = (e && e.description) || "";
      if(isXcurStr(rawDesc)){
        el.style.display = "none";
        return handleCrossCurrencyDelete(rawDesc, async ()=>{
          const { error } = await sb.from("expenses").delete().eq("id", btn.dataset.id);
          if(error){ await sbAlert(t("currency.deleteFailed") + sbErrText(error), t("settings.errorTitle")); return; }
          await refreshExpenses();
        });
      }
      if(!e) return;
      el.style.display = "none";
      await deleteRowsWithUndo("expenses", e, refreshExpenses, getFirstLineDesc(e.description, e.note));
    });
  });

  el.querySelectorAll(".debt-repay-edit").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const r = repayments.find(x => x.id === btn.dataset.id);
      if(!r) return;
      el.style.display = "none";
      startEditRepayment(r);
    });
  });

  el.querySelectorAll(".exp-xcur-editrate").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      el.style.display = "none";
      if(typeof openXcurRateEditModal === "function") openXcurRateEditModal(btn.dataset.xcur);
    });
  });

  el.querySelectorAll(".debt-repay-del, .debt-repay-del-group").forEach(btn=>{
    btn.addEventListener("click", async ()=>{
      const r = repayments.find(x => x.id === btn.dataset.id);
      const rawNote = (r && r.note) || "";
      const rawGroup = (r && r.offset_group) || btn.dataset.group || "";
      if(isXcurStr(rawNote) || isXcurStr(rawGroup)){
        el.style.display = "none";
        return handleCrossCurrencyDelete(rawNote || rawGroup, async ()=>{
          const { error } = await sb.from("repayments").delete().eq("id", btn.dataset.id);
          if(error){ await sbAlert(t("currency.deleteFailed") + sbErrText(error), t("settings.errorTitle")); return; }
          await refreshExpenses();
        });
      }
      if(btn.classList.contains("debt-repay-del-group")){
        const groupRows = cachedRepayments.filter(x => x.offset_group === btn.dataset.group);
        if(!groupRows.length) return;
        el.style.display = "none";
        await deleteRowsWithUndo("repayments", groupRows, refreshExpenses, t("currency.offsetRecordLabel"));
      } else {
        if(!r) return;
        const label = t("currency.repayArrowLabel", {from: memberById[r.from_member] || "?", to: memberById[r.to_member] || "?"});
        el.style.display = "none";
        await deleteRowsWithUndo("repayments", r, refreshExpenses, label);
      }
    });
  });


  // ==========================================================
  // 一鍵抵銷
  // ==========================================================

  const offsetBtn =
    document.getElementById(
      "matrixDetailOffsetBtn"
    );

  if(offsetBtn){

    offsetBtn.onclick = async ()=>{

      const ok = await sbConfirm(t("currency.confirmOffsetAmount", {amount: SYM+formatAmt(offsetAmt)}));
      if(!ok) return;

      offsetBtn.disabled = true;

      const today = sbIsoDay(new Date());
      const note = t("currency.manualOffsetNote");
      // 用同一個 offset_group 把這兩筆方向相反的還款綁在一起，
      // 歷史紀錄裡才能合併顯示、一起刪除，不會被單獨改掉一半。
      const offsetGroup = crypto.randomUUID();

      const { error } = await sb.from("repayments").insert([
        { from_member: debtorId, to_member: creditorId, amount: offsetAmt, note, payment_date: today, created_by: myMember.id, currency: CURRENCY, offset_group: offsetGroup },
        { from_member: creditorId, to_member: debtorId, amount: offsetAmt, note, payment_date: today, created_by: myMember.id, currency: CURRENCY, offset_group: offsetGroup }
      ]);

      if(error){
        await sbAlert(t("currency.offsetFailed") + sbErrText(error), t("settings.errorTitle"));
        offsetBtn.disabled = false;
        return;
      }

      el.style.display = "none";
      await refreshExpenses();

    };

  }


  // ==========================================================
  // 自動捲到詳細紀錄
  // ==========================================================

  setTimeout(()=>{

    el.scrollIntoView({
      behavior:"smooth",
      block:"nearest"
    });

  },50);

}



  function toCSVField(v){
    let s = String(v ?? "");
    // 開頭是 =/+/-/@ 的話，Excel/Sheets 開啟時可能當公式執行（CSV injection），
    // 前面補一個單引號讓它變回純文字，不影響 Excel 顯示。
    if(/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSVRow(fields){
    return fields.map(toCSVField).join(",");
  }

  const exportBtn = document.getElementById("exportCsvBtn");
  if(exportBtn){
    exportBtn.addEventListener("click", ()=>{
      const expenses = cachedExpenses.filter(passesFilter);
      const repayments = cachedRepayments.filter(passesRepayFilter);
      const lines = [];

      lines.push(t("currency.csvExpenseSection"));
      lines.push(toCSVRow(t("currency.csvExpenseHeaders", {sym: SYM}).split(",")));
      expenses.forEach(e=>{
        // e.description 可能夾帶 [xcur:...]／[recurring:...]／AI_RECEIPT_DATA 這類隱藏標記
        // （尤其編輯過的固定支出，標記會被搬進 description，見 splitExpenseTitleAndNote()
        // 的說明）——匯出用乾淨過的標題，不要讓這些內部標記露在使用者看得到的 CSV 裡。
        const { title: cleanTitle } = splitExpenseTitleAndNote(e.description, e.note);
        const payerText = (e.payers || []).map(p => `${memberById[p.member_id] || "?"}${SYM}${p.amount}${p.calc ? `(${p.calc})` : ""}`).join("；");
        const shareText = (e.shares || []).map(s => { const own = (s.own || []).filter(o => o.name).map(o => o.name + o.amount).join("、"); return `${memberById[s.member_id] || "?"}${SYM}${s.amount}${s.calc ? `(${s.calc}${own ? "：" + own : ""})` : ""}`; }).join("；");
        lines.push(toCSVRow([e.expense_date, cleanTitle || e.description, e.amount, payerText, shareText, memberById[e.created_by] || "?"]));
      });

      lines.push("");
      lines.push(t("currency.csvRepaymentSection"));
      lines.push(toCSVRow(t("currency.csvRepaymentHeaders", {sym: SYM}).split(",")));
      repayments.forEach(r=>{
        lines.push(toCSVRow([r.payment_date, memberById[r.from_member] || "?", memberById[r.to_member] || "?", r.amount, r.note || ""]));
      });

      const csv = "\uFEFF" + lines.join("\r\n");
      const blob = new Blob([csv], { type:"text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${t("currency.csvFilenamePrefix")}_${CURRENCY}_${sbIsoDay(new Date())}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }


  // ---------- boot: check for an existing session ----------
  (async function boot(){
    const goToLogin = () => {
      location.href = "index.html?redirect=" + encodeURIComponent(location.pathname.split("/").pop() + location.search);
    };
    if(window.sbNet) drawSaved(sbNet.keptUser()).catch(e => console.error("drawSaved error:", e));
    try {
      const { data:{ session } } = await sb.auth.getSession();
      if(session && session.user){
        await onLoggedIn(session.user);
      } else {
        goToLogin();
      }
    } catch(e) {
      console.error("Boot error:", e);
      goToLogin();
    }
  })();

// ============================================================
// v988：單筆支出留言（expense_comments）
// ============================================================
// 留言數存在 window.__sbCommentCounts（refreshExpenses 一起抓）；列表上的小標記
// 用 data-cmt-for 找，留言送出/刪除後就地更新，不用整頁重畫。資料表還沒建時
// 整段留言區不出現，其他功能照常。
const CMT_KINDS = { not_involved: "cmt.kindNotInvolved", wrong_amount: "cmt.kindWrongAmount", ok: "cmt.kindOk" };
// 「有疑問」：最近一則有標記的留言是「這筆我沒參與」或「金額好像不對」；之後有人按
// 「確認沒問題」就算解決了。
function expenseHasOpenQuestion(expenseId){
  const list = (window.__sbComments || {})[expenseId] || [];
  for(let i = list.length - 1; i >= 0; i--){
    const k = list[i].kind;
    if(k === "ok") return false;
    if(k === "not_involved" || k === "wrong_amount") return true;
  }
  return false;
}
function cmtBadgeHTML(expenseId){
  const n = (window.__sbCommentCounts || {})[expenseId] || 0;
  const ask = expenseHasOpenQuestion(expenseId);
  return `<span class="cmt-badge${ask ? " is-ask" : ""}" data-cmt-for="${expenseId}" title="${escapeHtml(t(ask ? "cmt.badgeAskTitle" : "cmt.badgeTitle", { n }))}"${n ? "" : " hidden"}>${sbIcon("message")}<b>${n}</b></span>`;
}
// 搜尋關鍵字出現在留言裡：列出第一則，關鍵字前後各留一點字
function commentHitHTML(expenseId, kw){
  kw = String(kw || "").trim().toLowerCase();
  if(!kw) return "";
  const c = ((window.__sbComments || {})[expenseId] || []).find(x => String(x.content).toLowerCase().includes(kw) || String(memberById[x.member_id] || "").toLowerCase().includes(kw));
  if(!c) return "";
  const text = String(c.content);
  const at = text.toLowerCase().indexOf(kw);
  let snip = text;
  if(text.length > 44){
    const start = Math.max(0, (at < 0 ? 0 : at) - 16);
    snip = (start > 0 ? "…" : "") + text.slice(start, start + 44) + (start + 44 < text.length ? "…" : "");
  }
  const esc = s => escapeHtml(s);
  const mark = (s) => {
    const i = s.toLowerCase().indexOf(kw);
    return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark class="sb-search-match">' + esc(s.slice(i, i + kw.length)) + "</mark>" + esc(s.slice(i + kw.length));
  };
  return `<span class="exp-meta-line exp-cmt-hit">${sbIcon("message")}<span>${mark(memberById[c.member_id] || "?")}：${mark(snip)}</span></span>`;
}
function setCommentCount(expenseId, n){
  const counts = window.__sbCommentCounts || (window.__sbCommentCounts = {});
  counts[expenseId] = Math.max(0, n);
  const ask = expenseHasOpenQuestion(expenseId);
  document.querySelectorAll(`.cmt-badge[data-cmt-for="${CSS.escape(expenseId)}"]`).forEach(b => {
    b.hidden = !counts[expenseId];
    b.classList.toggle("is-ask", ask);
    const num = b.querySelector("b");
    if(num) num.textContent = counts[expenseId];
    b.title = t(ask ? "cmt.badgeAskTitle" : "cmt.badgeTitle", { n: counts[expenseId] });
  });
}
function cmtTimeText(iso){
  const d = new Date(iso), now = new Date();
  const hm = d.toLocaleTimeString(getLang() === "en" ? "en-US" : getLang() === "ja" ? "ja-JP" : "zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false });
  const day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if(diff <= 0) return t("cmt.today", { time: hm });
  if(diff === 1) return t("cmt.yesterday", { time: hm });
  return `${d.getMonth() + 1}/${d.getDate()} ${hm}`;
}
async function renderExpenseComments(e, host, focus){
  if(!host || !e || !myMember) return;
  const myId = myMember.id;
  host.innerHTML = `
    <div class="exp-cmt-head">${sbIcon("message")}<span>${escapeHtml(t("cmt.title"))}</span><span class="exp-cmt-count"></span></div>
    <div class="exp-cmt-list" aria-live="polite"><p class="exp-cmt-empty">${escapeHtml(t("common.loading"))}</p></div>
    <div class="exp-cmt-quick">
      ${Object.keys(CMT_KINDS).map(k => `<button type="button" class="exp-cmt-chip" data-kind="${k}">${escapeHtml(t(CMT_KINDS[k]))}</button>`).join("")}
    </div>
    <form class="exp-cmt-form" autocomplete="off">
      <input type="text" class="exp-cmt-input" maxlength="500" placeholder="${escapeHtml(t("cmt.placeholder"))}" aria-label="${escapeHtml(t("cmt.placeholder"))}">
      <button type="submit" class="exp-cmt-send" aria-label="${escapeHtml(t("cmt.send"))}" title="${escapeHtml(t("cmt.send"))}">${sbIcon("upload")}</button>
    </form>`;
  const listEl = host.querySelector(".exp-cmt-list");
  const countEl = host.querySelector(".exp-cmt-count");
  const input = host.querySelector(".exp-cmt-input");

  const { data, error } = await sb.from("expense_comments")
    .select("id,member_id,content,kind,created_at")
    .eq("expense_id", e.id)
    .order("created_at", { ascending: true });
  if(error){ host.remove(); return; } // 資料表還沒建好：不顯示留言區
  let rows = data || [];

  function draw(){
    countEl.textContent = rows.length ? rows.length : "";
    if(!rows.length){
      listEl.innerHTML = `<p class="exp-cmt-empty">${escapeHtml(t("cmt.empty"))}</p>`;
      return;
    }
    listEl.innerHTML = rows.map(c => {
      const tag = c.kind === "not_involved" || c.kind === "wrong_amount"
        ? `<span class="exp-cmt-tag is-ask">${escapeHtml(t("cmt.askTag"))}</span>`
        : c.kind === "ok" ? `<span class="exp-cmt-tag is-ok">${escapeHtml(t("cmt.okTag"))}</span>` : "";
      return `<div class="exp-cmt-item" data-id="${c.id}">
        ${renderAvatarHTML({ id: c.member_id, name: memberById[c.member_id] }, "avatar-sm")}
        <div class="exp-cmt-main">
          <div class="exp-cmt-meta"><b>${escapeHtml(memberById[c.member_id] || "?")}</b><time>${escapeHtml(cmtTimeText(c.created_at))}</time>
            ${c.member_id === myId ? `<button type="button" class="exp-cmt-del" data-id="${c.id}" aria-label="${escapeHtml(t("cmt.delete"))}" title="${escapeHtml(t("cmt.delete"))}">✕</button>` : ""}</div>
          <div class="exp-cmt-text">${tag}${escapeHtml(c.content)}</div>
        </div>
      </div>`;
    }).join("");
  }
  draw();
  (window.__sbComments || (window.__sbComments = {}))[e.id] = rows.slice();
  setCommentCount(e.id, rows.length);
  if(focus){
    setTimeout(()=>{
      host.scrollIntoView({ block: "end", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      if(!matchMedia("(pointer: coarse)").matches) input.focus();
    }, 250);
  }

  let busy = false;
  async function send(content, kind){
    content = String(content || "").trim();
    if(!content || busy) return;
    busy = true;
    host.classList.add("is-sending");
    const { data: row, error: insErr } = await sb.from("expense_comments")
      .insert({ expense_id: e.id, group_id: e.group_id || myMember.group_id, member_id: myId, content: content.slice(0, 500), kind: kind || null })
      .select("id,member_id,content,kind,created_at").single();
    busy = false;
    host.classList.remove("is-sending");
    if(insErr || !row){
      console.error("留言失敗：", insErr);
      if(window.showToast) showToast(t("cmt.sendFailed"));
      return;
    }
    rows.push(row);
    draw();
    (window.__sbComments || (window.__sbComments = {}))[e.id] = rows.slice();
  setCommentCount(e.id, rows.length);
    listEl.lastElementChild && listEl.lastElementChild.scrollIntoView({ block: "nearest" });
  }
  host.querySelector(".exp-cmt-form").addEventListener("submit", async (ev)=>{
    ev.preventDefault();
    const v = input.value;
    if(!v.trim()) return;
    input.value = "";
    await send(v, null);
  });
  host.querySelectorAll(".exp-cmt-chip").forEach(chip => {
    chip.addEventListener("click", ()=>{
      const extra = input.value.trim();
      input.value = "";
      send(t(CMT_KINDS[chip.dataset.kind]) + (extra ? "：" + extra : ""), chip.dataset.kind);
    });
  });
  listEl.addEventListener("click", async (ev)=>{
    const del = ev.target.closest(".exp-cmt-del");
    if(!del) return;
    if(!(await sbConfirm(t("cmt.deleteConfirm")))) return;
    const { error: delErr } = await sb.from("expense_comments").delete().eq("id", del.dataset.id);
    if(delErr){ if(window.showToast) showToast(t("cmt.sendFailed")); return; }
    rows = rows.filter(c => c.id !== del.dataset.id);
    draw();
    (window.__sbComments || (window.__sbComments = {}))[e.id] = rows.slice();
  setCommentCount(e.id, rows.length);
  });
}

// ============================================================
// v988：收款確認（repayments.confirm_status）
// ============================================================
// 別人替收款人記的還款是「待確認」；收款人按「收到了／還沒收到」。欠款照常扣
// （待確認只是標記），所以這裡只負責標籤和按鈕。資料庫還沒更新時沒有這個欄位，
// 一律當作已確認，什麼都不顯示。
function repayConfirmBits(r){
  const st = r && r.confirm_status;
  if(!st || (st === "confirmed" && !r.confirmed_at)) return { pill: "", acts: "" };
  const myId = myMember && myMember.id;
  const mine = r.to_member === myId;
  const toName = escapeHtml(memberById[r.to_member] || "?");
  let pill = "";
  if(st === "pending") pill = `<span class="rc-pill is-pending">${escapeHtml(t(mine ? "rc.pendingMine" : "rc.pending"))}</span>`;
  else if(st === "disputed") pill = `<span class="rc-pill is-disputed">${t("rc.disputed", { name: toName })}</span>`;
  else pill = `<span class="rc-pill is-ok">${sbIcon("check")}${t("rc.confirmed", { name: toName })}</span>`;
  const acts = mine && st !== "confirmed"
    ? `<div class="rc-acts">
        <button type="button" class="rc-btn is-yes" data-rc="${r.id}" data-v="confirmed">${sbIcon("check")}${escapeHtml(t("rc.gotIt"))}</button>
        ${st === "pending" ? `<button type="button" class="rc-btn is-no" data-rc="${r.id}" data-v="disputed">${escapeHtml(t("rc.notYet"))}</button>` : ""}
      </div>`
    : "";
  return { pill, acts };
}
document.addEventListener("click", async (ev)=>{
  const btn = ev.target.closest && ev.target.closest(".rc-btn[data-rc]");
  if(!btn) return;
  ev.preventDefault();
  ev.stopPropagation();
  const id = btn.dataset.rc, v = btn.dataset.v;
  btn.closest(".rc-acts")?.querySelectorAll("button").forEach(b => { b.disabled = true; });
  const { data, error } = await sb.from("repayments").update({ confirm_status: v }).eq("id", id).select("id,confirm_status").maybeSingle();
  if(error || !data || data.confirm_status !== v){
    console.error("收款確認失敗：", error);
    btn.closest(".rc-acts")?.querySelectorAll("button").forEach(b => { b.disabled = false; });
    if(window.showToast) showToast(t("rc.failed"));
    return;
  }
  const local = (cachedRepayments || []).find(r => r.id === id);
  if(local){ local.confirm_status = v; local.confirmed_at = new Date().toISOString(); }
  if(window.showToast) showToast(t(v === "confirmed" ? "rc.doneOk" : "rc.doneNo"));
  // 在還款明細裡按的：確認完就關掉明細
  const rdm = btn.closest("#repayDetailModal");
  if(rdm){ rdm.classList.remove("show"); setTimeout(() => rdm.remove(), 200); }
  await refreshExpenses();
}, true);

// ============================================================
// v988：兩人對帳單
// ============================================================
// showPairDetail 每次畫完會把這一對的完整時間軸（含每筆讓兩邊各多欠/少欠多少）
// 放在 window.__sbPairStmt。對帳單三欄：日期・品項／A 欠 B／B 欠 A；最下面合計
// 與結算（兩欄相減）。期間開始時如果兩邊本來就有欠款，會多一列「期初」。
let pairStmtRange = "round";
function pairStmtData(){
  const S = window.__sbPairStmt;
  if(!S) return null;
  const all = S.items || [];
  let list;
  if(pairStmtRange === "all"){
    list = all;
  } else if(pairStmtRange === "custom"){
    const from = (document.getElementById("pairStmtFrom") || {}).value || "";
    const to = (document.getElementById("pairStmtTo") || {}).value || "";
    list = all.filter(x => (!from || x.ev.date >= from) && (!to || x.ev.date <= to));
  } else {
    list = all.filter(x => x.segment === 0);
    if(!list.length){
      // 現在剛好結清：「這一輪」改看剛結清的那一輪
      const segs = all.map(x => x.segment).filter(s => s > 0);
      if(segs.length){ const m = Math.min(...segs); list = all.filter(x => x.segment === m); }
    }
  }
  const evs = list.map(x => x.ev);
  const A = memberById[S.debtorId] || "?", B = memberById[S.creditorId] || "?";
  const r2 = v => Math.round(v * 100) / 100;
  if(!evs.length) return { A, B, rows: [], empty: true };
  const first = evs[0], last = evs[evs.length - 1];
  const openA = r2(first.balanceForward - first.forwardDelta);
  const openB = r2(first.balanceReverse - first.reverseDelta);
  // 每一列的金額取「這一列之後的結餘 − 前一列的結餘」（結餘本來就算到分），
  // 各列加起來一定剛好等於合計，不會差 0.01
  let prevA = openA, prevB = openB;
  const rows = evs.map(ev => {
    const a = r2(ev.balanceForward - prevA), b = r2(ev.balanceReverse - prevB);
    prevA = ev.balanceForward; prevB = ev.balanceReverse;
    let name, sub, flag = "", flagKind = "";
    if(ev.type === "expense"){
      const e = ev.expense;
      name = getFirstLineDesc(e.description || t("summary.untitledExpense"));
      // 寫這兩人之間的份額：誰替對方墊了多少（不是整筆支出的總額）
      const share = Number(ev.amount) || 0;
      sub = t("stmt.advanced", { name: ev.direction === "forward" ? B : A, amt: formatAmt(share), money: SYM + formatAmt(share) });
    } else {
      const r = ev.repayment;
      const offset = r.offset_group && !isXcurStr(r.offset_group);
      name = t(offset ? "stmt.offset" : "stmt.repay");
      const money = { amt: formatAmt(ev.amount), money: SYM + formatAmt(ev.amount) };
      sub = offset
        ? t("stmt.offsetLine", money)
        : t("stmt.repaidLine", Object.assign({ from: memberById[r.from_member] || "?", to: memberById[r.to_member] || "?" }, money));
      if(r.confirm_status === "pending"){ flag = t("stmt.pendingMark"); flagKind = "pending"; }
      else if(r.confirm_status === "disputed"){ flag = t("stmt.disputedMark"); flagKind = "disputed"; }
    }
    return { type: ev.type, date: ev.date || "", name, sub, flag, flagKind, a, b, balA: r2(ev.balanceForward), balB: r2(ev.balanceReverse) };
  });
  const endA = last.balanceForward, endB = last.balanceReverse;
  const dates = evs.map(ev => ev.date).filter(Boolean).sort();
  return { A, B, rows, openA, openB, endA, endB, net: r2(endA - endB), from: dates[0] || "", to: dates[dates.length - 1] || "" };
}
// 對帳單上方的累計欠款走勢：每一筆之後「誰欠誰多少」連成階梯線。
// 零線以上＝A 欠 B、以下＝B 欠 A；線掉回零線就是結清了（打一個點）。橫軸按筆數排，不按日期，擠在同一天的帳也看得清楚
function pairStmtChart(d){
  const pts = [Math.round((d.openA - d.openB) * 100) / 100].concat(d.rows.map(r => Math.round((r.balA - r.balB) * 100) / 100));
  if(pts.length < 3) return "";
  const hi = Math.max(0, ...pts), lo = Math.min(0, ...pts);
  if(hi - lo < 0.005) return "";
  const W = 320, H = 104, L = 4, R = 4, T = 16, B = 20;
  const X = i => L + i / (pts.length - 1) * (W - L - R);
  const Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  let path = `M${X(0).toFixed(1)},${Y(pts[0]).toFixed(1)}`;
  for(let i = 1; i < pts.length; i++) path += `H${X(i).toFixed(1)}V${Y(pts[i]).toFixed(1)}`;
  const zero = Y(0);
  const clears = pts.map((v, i) => i > 0 && Math.abs(v) < 0.005 && Math.abs(pts[i - 1]) >= 0.005 ? i : -1).filter(i => i > 0);
  const end = pts[pts.length - 1];
  const endTxt = Math.abs(end) < 0.005 ? t("stmt.chartClear") : (end > 0 ? t("stmt.chartOwes", { a: d.A, b: d.B }) : t("stmt.chartOwes", { a: d.B, b: d.A })) + " " + SYM + formatAmt(Math.abs(end));
  const lastRow = d.rows[d.rows.length - 1] || {};
  const firstDate = d.from ? pairStmtDate(d.from, false) : "", lastDate = lastRow.date ? pairStmtDate(lastRow.date, false) : "";
  const aria = t("stmt.chartAria", { n: clears.length }) + "；" + endTxt;
  return `<div class="pair-stmt-chart">
    <div class="pair-stmt-chart-lb">${hi > 0.005 ? `<span>↑ ${escapeHtml(t("stmt.chartOwes", { a: d.A, b: d.B }))}</span>` : "<span></span>"}<b>${escapeHtml(endTxt)}</b></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(aria)}">
      <line class="pair-stmt-chart-zero" x1="${L}" y1="${zero.toFixed(1)}" x2="${W - R}" y2="${zero.toFixed(1)}"/>
      <path class="pair-stmt-chart-line" d="${path}"/>
      ${clears.map(i => `<circle class="pair-stmt-chart-clear" cx="${X(i).toFixed(1)}" cy="${zero.toFixed(1)}" r="4"/>`).join("")}
      <circle class="pair-stmt-chart-end" cx="${X(pts.length - 1).toFixed(1)}" cy="${Y(end).toFixed(1)}" r="4.5"/>
      <text class="pair-stmt-chart-tx" x="${L}" y="${H - 4}">${escapeHtml(firstDate)}</text>
      <text class="pair-stmt-chart-tx" x="${W - R}" y="${H - 4}" text-anchor="end">${escapeHtml(lastDate)}</text>
    </svg>
    <div class="pair-stmt-chart-lb is-bottom">${lo < -0.005 ? `<span>↓ ${escapeHtml(t("stmt.chartOwes", { a: d.B, b: d.A }))}</span>` : "<span></span>"}${clears.length ? `<span class="pair-stmt-chart-key">${escapeHtml(t("stmt.chartClearKey"))}</span>` : ""}</div>
  </div>`;
}
function pairStmtDate(d, withYear){
  if(!d) return "";
  const [y, m, day] = d.split("-");
  return withYear ? `${y}/${m}/${day}` : `${m}/${day}`;
}
function pairStmtCell(v){
  if(Math.abs(v) < 0.005) return { txt: "0", cls: "is-zero" };
  return { txt: (v < 0 ? "−" : "") + formatAmt(Math.abs(v)), cls: v < 0 ? "is-minus" : "" };
}
function pairStmtSettle(d){
  if(Math.abs(d.net) < 0.005) return t("stmt.settled");
  return d.net > 0
    ? t("stmt.settleLine", { a: d.A, b: d.B, amount: SYM + formatAmt(d.net) })
    : t("stmt.settleLine", { a: d.B, b: d.A, amount: SYM + formatAmt(-d.net) });
}
// 欄名「王小美欠Bruce」：名字本身不拆行，太窄時只在名字和「欠」之間換行
function pairStmtOwesHead(a, b){
  return escapeHtml(t("stmt.colOwes", { a: "", b: "" }))
    .replace("", `<span class="pair-stmt-nw">${escapeHtml(a)}</span>`)
    .replace("", `<span class="pair-stmt-nw">${escapeHtml(b)}</span>`);
}
function renderPairStatement(){
  const body = document.getElementById("pairStmtBody");
  if(!body) return;
  document.querySelectorAll("#pairStatementModal .pair-stmt-chip").forEach(c => {
    const on = c.dataset.range === pairStmtRange;
    c.classList.toggle("is-on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  });
  const customBox = document.getElementById("pairStmtCustom");
  if(customBox) customBox.hidden = pairStmtRange !== "custom";
  const d = pairStmtData();
  const actions = document.querySelectorAll("#pairStmtPdfBtn, #pairStmtImgBtn");
  if(!d || d.empty){
    body.innerHTML = `<p class="pair-stmt-empty">${escapeHtml(t("stmt.empty"))}</p>`;
    actions.forEach(b => { b.disabled = true; });
    return;
  }
  actions.forEach(b => { b.disabled = false; });
  const withYear = d.from.slice(0, 4) !== d.to.slice(0, 4) || d.from.slice(0, 4) !== String(new Date().getFullYear());
  // 兩欄寫累計欠款；這一筆讓欠款變多→紅字、變少→綠字、沒動到→淡灰
  const cellTd = (v, delta) => {
    const c = pairStmtCell(v);
    const dir = delta === true ? "" : delta > 0.004 ? " is-up" : delta < -0.004 ? " is-down" : " is-same";
    return `<td class="${c.cls}${dir}">${c.txt}</td>`;
  };
  const hasOpen = Math.abs(d.openA) >= 0.005 || Math.abs(d.openB) >= 0.005;
  const rangeLabel = t(pairStmtRange === "all" ? "stmt.all" : pairStmtRange === "custom" ? "stmt.custom" : "stmt.round");
  body.innerHTML = `
    <div class="pair-stmt-sheet">
      <div class="pair-stmt-head">
        <b>${escapeHtml(t("stmt.heading", { a: d.A, b: d.B }))}</b><span>${escapeHtml(CURRENCY)}</span>
      </div>
      <div class="pair-stmt-period">${escapeHtml(pairStmtDate(d.from, true))} – ${escapeHtml(pairStmtDate(d.to, true))} · ${escapeHtml(rangeLabel)} · ${escapeHtml(t("stmt.count", { n: d.rows.length }))}</div>
      ${pairStmtChart(d)}
      <div class="pair-stmt-cumnote">${escapeHtml(t("stmt.cumNote") + t("stmt.colorNote"))}</div>
      <table class="pair-stmt-table">
        <colgroup><col class="c-item"><col class="c-amt"><col class="c-amt"></colgroup>
        <thead><tr><th scope="col">${escapeHtml(t("stmt.colItem"))}</th><th scope="col">${pairStmtOwesHead(d.A, d.B)}</th><th scope="col">${pairStmtOwesHead(d.B, d.A)}</th></tr></thead>
        <tbody>
          ${hasOpen ? `<tr class="is-open"><td>${escapeHtml(t("stmt.opening"))}</td>${cellTd(d.openA, true)}${cellTd(d.openB, true)}</tr>` : ""}
          ${d.rows.map(r => `<tr><td><span class="pair-stmt-name"><span class="pair-stmt-date">${escapeHtml(pairStmtDate(r.date, withYear))}</span> ${escapeHtml(r.name)}</span>${r.sub || r.flag ? `<small>${escapeHtml(r.sub)}${r.flag ? ` <em class="pair-stmt-flag">${escapeHtml(r.flag)}</em>` : ""}</small>` : ""}</td>${cellTd(r.balA, r.a)}${cellTd(r.balB, r.b)}</tr>`).join("")}
        </tbody>
        <tfoot><tr><th scope="row">${escapeHtml(t("stmt.endBal"))}</th><td>${formatAmt(d.endA)}</td><td>${formatAmt(d.endB)}</td></tr></tfoot>
      </table>
      <div class="pair-stmt-settle${Math.abs(d.net) < 0.005 ? " is-clear" : ""}"><span>${escapeHtml(t("stmt.settle"))}</span><b>${escapeHtml(pairStmtSettle(d))}</b></div>
    </div>`;
}
// 圖片：跟結算圖片同一套配色，3 倍解析度，背景鋪滿（聊天軟體裡不會缺角）
function pairStatementCanvas(){
  const d = pairStmtData();
  if(!d || d.empty) return null;
  const dark = isSettlementDarkTheme();
  const C = getSettlementImageColors(dark);
  const FONT = "'Noto Sans TC', sans-serif";
  const withYear = d.from.slice(0, 4) !== d.to.slice(0, 4) || d.from.slice(0, 4) !== String(new Date().getFullYear());
  const hasOpen = Math.abs(d.openA) >= 0.005 || Math.abs(d.openB) >= 0.005;
  const W = 560, PAD = 24, innerW = W - PAD * 2;
  const colAmt = 128, colItem = innerW - colAmt * 2;
  const headH = 104, theadH = 36, rowH = 50, openH = 36, footH = 40, settleH = 56;
  const tableH = theadH + (hasOpen ? openH : 0) + d.rows.length * rowH + footH;
  const H = headH + tableH + 14 + settleH + PAD;
  const dpr = Math.max(window.devicePixelRatio || 1, 3);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.fillStyle = C.canvas; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.brand; ctx.fillRect(0, 0, W, 4);
  const fit = (text, maxW) => {
    let s = String(text);
    if(ctx.measureText(s).width <= maxW) return s;
    while(s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  };
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = C.ink; ctx.font = `700 20px ${FONT}`;
  ctx.fillText(fit(t("stmt.heading", { a: d.A, b: d.B }), innerW - 60), PAD, 40);
  ctx.textAlign = "right"; ctx.fillStyle = C.muted; ctx.font = `600 13px ${FONT}`;
  ctx.fillText(CURRENCY, W - PAD, 40);
  ctx.textAlign = "left";
  ctx.fillText(`${pairStmtDate(d.from, true)} – ${pairStmtDate(d.to, true)} · ${t("stmt.count", { n: d.rows.length })}`, PAD, 64);
  ctx.font = `500 12px ${FONT}`;
  ctx.fillText(fit(t("stmt.cumNote"), innerW), PAD, 84);

  // 表格卡片
  const tx = PAD, ty = headH;
  ctx.fillStyle = C.card; ctx.strokeStyle = C.border; ctx.lineWidth = 1;
  ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(tx, ty, innerW, tableH, 12); else ctx.rect(tx, ty, innerW, tableH);
  ctx.fill(); ctx.stroke();
  const xAmtA = tx + colItem + colAmt - 14, xAmtB = tx + innerW - 14;
  let y = ty;
  ctx.font = `600 12.5px ${FONT}`; ctx.fillStyle = C.muted;
  ctx.textAlign = "left"; ctx.fillText(t("stmt.colItem"), tx + 14, y + 23);
  ctx.textAlign = "right";
  ctx.fillText(fit(t("stmt.colOwes", { a: d.A, b: d.B }), colAmt - 18), xAmtA, y + 23);
  ctx.fillText(fit(t("stmt.colOwes", { a: d.B, b: d.A }), colAmt - 18), xAmtB, y + 23);
  y += theadH;
  const hr = () => { ctx.fillStyle = C.line; ctx.fillRect(tx + 1, y, innerW - 2, 1); };
  const amt = (v, x, yy, bold, delta) => {
    const c = pairStmtCell(v);
    const same = delta !== undefined && Math.abs(delta) < 0.005;
    ctx.textAlign = "right";
    ctx.font = `${bold ? 700 : same ? 500 : 600} 14px ${FONT}`;
    ctx.fillStyle = delta > 0.004 ? C.negative : delta < -0.004 ? C.positive : c.cls === "is-zero" ? C.faint : same ? C.muted : C.ink;
    ctx.fillText(c.txt, x, yy);
  };
  if(hasOpen){
    hr();
    ctx.textAlign = "left"; ctx.font = `600 13px ${FONT}`; ctx.fillStyle = C.muted;
    ctx.fillText(t("stmt.opening"), tx + 14, y + 23);
    amt(d.openA, xAmtA, y + 23); amt(d.openB, xAmtB, y + 23);
    y += openH;
  }
  d.rows.forEach(r => {
    hr();
    ctx.textAlign = "left"; ctx.font = `600 14px ${FONT}`; ctx.fillStyle = C.ink;
    ctx.fillText(fit(`${pairStmtDate(r.date, withYear)} ${r.name}`, colItem - 20), tx + 14, y + 22);
    const sub = [r.sub, r.flag].filter(Boolean).join("・");
    if(sub){
      ctx.font = `500 12px ${FONT}`; ctx.fillStyle = r.flag ? C.negative : C.muted;
      ctx.fillText(fit(sub, colItem - 20), tx + 14, y + 40);
    }
    amt(r.balA, xAmtA, y + 29, false, r.a); amt(r.balB, xAmtB, y + 29, false, r.b);
    y += rowH;
  });
  ctx.fillStyle = C.tint; ctx.fillRect(tx + 1, y, innerW - 2, footH - 1);
  hr();
  ctx.textAlign = "left"; ctx.font = `700 14px ${FONT}`; ctx.fillStyle = C.ink;
  ctx.fillText(t("stmt.endBal"), tx + 14, y + 26);
  ctx.textAlign = "right";
  ctx.fillText(formatAmt(d.endA), xAmtA, y + 26);
  ctx.fillText(formatAmt(d.endB), xAmtB, y + 26);

  // 結算
  const sy = ty + tableH + 14;
  const clear = Math.abs(d.net) < 0.005;
  ctx.fillStyle = clear ? C.tint : (dark ? "#173322" : "#E3F4E9");
  ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(PAD, sy, innerW, settleH, 12); else ctx.rect(PAD, sy, innerW, settleH);
  ctx.fill();
  ctx.textAlign = "left"; ctx.font = `600 14px ${FONT}`; ctx.fillStyle = clear ? C.muted : C.positive;
  ctx.fillText(t("stmt.settle"), PAD + 16, sy + 34);
  ctx.textAlign = "right"; ctx.font = `700 17px ${FONT}`;
  ctx.fillText(fit(pairStmtSettle(d), innerW - 90), W - PAD - 16, sy + 35);
  return canvas;
}
// 下載檔案：APP 裡存到「文件」資料夾，瀏覽器直接下載
async function sbDownloadBlob(blob, filename){
  const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
  if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem){
    try{
      const dataUrl = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      await window.Capacitor.Plugins.Filesystem.writeFile({ path: filename, data: String(dataUrl).split(",")[1], directory: "DOCUMENTS" });
      if(window.showToast) showToast(t("stmt.savedTitle"), t("stmt.savedBody", { filename }));
      return;
    }catch(e){ console.warn("Capacitor save failed:", e); }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ a.remove(); URL.revokeObjectURL(url); }, 4000);
}
// PDF：A4 直式，每一頁自己排版（不是把圖片切開）。字級用 pt：大標題 16、小標題 14、
// 內文 12、小備註 10；中文微軟正黑體、英文 Arial（裝置上沒有時用系統字型）。
// 版面：抬頭（標題、群組；右邊對帳期間、幣別、輸出時間）→ 摘要（期初、本期代墊、本期還款、
// 期末）與結算 → 往來明細（序號、日期、項目・說明、兩欄金額；跨頁時「小計（轉下頁）」／
// 「承上頁」，每頁重畫表頭）→ 註記；頁尾右下角「第 n 頁／共 N 頁」。黑白灰為主，列印清楚。
function pairStatementPdfPages(){
  const d = pairStmtData();
  if(!d || d.empty) return [];
  const PW = 595.28, PH = 841.89, M = 42, S = 3;
  const FONT = `Arial, "Microsoft JhengHei", "微軟正黑體", "PingFang TC", "Noto Sans TC", sans-serif`;
  const C = { ink: "#1C1B22", muted: "#6B6A75", faint: "#B4B3BC", rule: "#E3E2E9", box: "#D9D8E0",
    head: "#F1F2F6", zebra: "#FAFAFC", up: "#C62838", down: "#07843B", amberBg: "#FAEEDA", amber: "#633806", redBg: "#FCEBEB", red: "#A32D2D" };
  const W = PW - M * 2;
  const cNo = 24, cDate = 74, cAmt = 104, cDesc = W - cNo - cDate - cAmt * 2;
  const xNo = M + 6, xDate = M + cNo, xDesc = xDate + cDate, xA = M + W - cAmt - 8, xB = M + W - 8;
  const bottom = PH - 58;
  const r2 = v => Math.round(v * 100) / 100;
  const now = new Date(), p2 = n => String(n).padStart(2, "0");
  const exportStr = `${now.getFullYear()}/${p2(now.getMonth() + 1)}/${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
  const curMeta = (CURRENCIES || []).find(c => c.code === CURRENCY);
  const curLabel = curMeta && curMeta.label && curMeta.label !== CURRENCY ? `${curMeta.label}（${CURRENCY}）` : CURRENCY;
  const groupName = (myMember && myMember.groups && myMember.groups.name) || "";
  const title = t("stmt.heading", { a: d.A, b: d.B });

  // 摘要：期初＋本期代墊＋本期還款＝期末
  const sum = (type, key) => r2(d.rows.filter(r => r.type === type).reduce((s, r) => s + r[key], 0));
  const summ = {
    advA: sum("expense", "a"), advB: sum("expense", "b"),
    repA: sum("repayment", "a"), repB: sum("repayment", "b")
  };
  // 同一欄只要有小數，整欄都顯示兩位
  // 臺幣這類本來不顯示小數，但分攤後真的有小數時照實寫，各列加起來才會等於合計
  const hasFrac = list => list.some(v => Math.abs(v - Math.round(v)) > 0.004);
  const decA = hasFrac([d.openA, d.endA, summ.advA, summ.repA].concat(d.rows.map(r => r.balA))) ? 2 : 0;
  const decB = hasFrac([d.openB, d.endB, summ.advB, summ.repB].concat(d.rows.map(r => r.balB))) ? 2 : 0;
  const fmt = (v, dec) => {
    if(Math.abs(v) < 0.005) return "0";
    return (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  };

  const pages = [];
  let ctx, y;
  const newPage = () => {
    const c = document.createElement("canvas");
    c.width = Math.round(PW * S); c.height = Math.round(PH * S);
    ctx = c.getContext("2d");
    ctx.scale(S, S);
    ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, PW, PH);
    pages.push(c);
    y = M;
  };
  const fit = (s, max) => {
    s = String(s);
    if(!max || ctx.measureText(s).width <= max) return s;
    while(s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
    return s + "…";
  };
  const text = (s, x, yy, o) => {
    o = o || {};
    ctx.font = `${o.w || 400} ${o.pt || 12}px ${FONT}`;
    ctx.fillStyle = o.color || C.ink;
    ctx.textAlign = o.align || "left";
    ctx.textBaseline = "alphabetic";
    const str = fit(s, o.max);
    ctx.fillText(str, x, yy);
    return ctx.measureText(str).width;
  };
  const rule = (yy, color, h) => { ctx.fillStyle = color || C.rule; ctx.fillRect(M, yy, W, h || 0.6); };
  const num = (v, x, yy, dec, bold, delta) => {
    const same = delta !== undefined && Math.abs(delta) < 0.005;
    const color = delta > 0.004 ? C.up : delta < -0.004 ? C.down : Math.abs(v) < 0.005 ? C.faint : same ? C.muted : C.ink;
    return text(fmt(v, dec), x, yy, { pt: 12, w: bold || (delta !== undefined && !same) ? 700 : 400, align: "right", color });
  };
  const tag = (label, x, yy, bg, fg) => {
    ctx.font = `700 10px ${FONT}`;
    const w = ctx.measureText(label).width + 8;
    ctx.fillStyle = bg; ctx.beginPath();
    if(ctx.roundRect) ctx.roundRect(x, yy - 10, w, 13, 3); else ctx.rect(x, yy - 10, w, 13);
    ctx.fill();
    text(label, x + 4, yy, { pt: 10, w: 700, color: fg });
    return w;
  };

  // ---------- 抬頭 ----------
  newPage();
  text(title, M, y + 15, { pt: 16, w: 700, max: W - 200 });
  if(groupName) text(groupName, M, y + 33, { pt: 10, color: C.muted, max: W - 200 });
  const meta = [
    [t("stmt.metaPeriod"), `${pairStmtDate(d.from, true)} – ${pairStmtDate(d.to, true)}`],
    [t("stmt.metaCur"), curLabel],
    [t("stmt.metaTime"), exportStr]
  ];
  ctx.font = `400 10px ${FONT}`;
  const xVal = M + W - Math.max(...meta.map(([, v]) => ctx.measureText(v).width));
  meta.forEach(([k, v], i) => {
    text(k, xVal - 10, y + 10 + i * 14, { pt: 10, color: C.muted, align: "right" });
    text(v, xVal, y + 10 + i * 14, { pt: 10 });
  });
  y += 48;
  rule(y, C.ink, 1.4);
  y += 22;

  // ---------- 摘要 ----------
  const sx = M + W - cAmt - 8; // 跟明細表的金額欄對齊
  text(t("stmt.summary"), M, y + 12, { pt: 14, w: 700 });
  y += 22;
  text(t("stmt.colItem2"), M, y + 13, { pt: 12, w: 700, color: C.muted });
  text(t("stmt.colOwes", { a: d.A, b: d.B }), sx, y + 13, { pt: 12, w: 700, color: C.muted, align: "right", max: cAmt - 10 });
  text(t("stmt.colOwes", { a: d.B, b: d.A }), xB, y + 13, { pt: 12, w: 700, color: C.muted, align: "right", max: cAmt - 10 });
  y += 20; rule(y, C.ink, 0.8);
  [[t("stmt.openBal"), d.openA, d.openB], [t("stmt.periodAdv"), summ.advA, summ.advB], [t("stmt.periodRepay"), summ.repA, summ.repB]].forEach(([label, a, b]) => {
    text(label, M, y + 16, { pt: 12 });
    num(a, sx, y + 16, decA); num(b, xB, y + 16, decB);
    y += 22; rule(y);
  });
  text(t("stmt.endBal"), M, y + 17, { pt: 12, w: 700 });
  num(d.endA, sx, y + 17, decA, true); num(d.endB, xB, y + 17, decB, true);
  y += 24; rule(y, C.ink, 1.4);
  y += 12;
  // 結算方框
  const clear = Math.abs(d.net) < 0.005;
  ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
  ctx.strokeRect(M + 0.5, y + 0.5, W - 1, 32);
  const payer = d.net > 0 ? d.A : d.B, payee = d.net > 0 ? d.B : d.A;
  text(clear ? t("stmt.settleClear") : t("stmt.settleTo", { a: payer, b: payee }), M + 12, y + 21, { pt: 12, w: 700, max: W - 160 });
  text(SYM + fmt(Math.abs(d.net), Math.max(decA, decB)), M + W - 12, y + 21, { pt: 14, w: 700, align: "right" });
  y += 32 + 26;

  // ---------- 往來明細 ----------
  const drawHead = () => {
    ctx.fillStyle = C.head; ctx.fillRect(M, y, W, 24);
    const o = { pt: 12, w: 700, color: C.muted };
    text("#", xNo, y + 16, o);
    text(t("stmt.colDate"), xDate, y + 16, o);
    text(t("stmt.colDesc"), xDesc, y + 16, o);
    text(t("stmt.colOwes", { a: d.A, b: d.B }), xA, y + 16, Object.assign({ align: "right", max: cAmt - 10 }, o));
    text(t("stmt.colOwes", { a: d.B, b: d.A }), xB, y + 16, Object.assign({ align: "right", max: cAmt - 10 }, o));
    y += 24;
  };
  text(t("stmt.detailHeading"), M, y + 12, { pt: 14, w: 700 });
  y += 22;
  drawHead();
  let zebra = false, anyFlag = false;
  const rowsAll = [];
  if(Math.abs(d.openA) >= 0.005 || Math.abs(d.openB) >= 0.005) rowsAll.push({ opening: true, a: d.openA, b: d.openB });
  d.rows.forEach(r => rowsAll.push(r));
  rowsAll.forEach((r, i) => {
    const two = !r.opening && !!r.sub;
    const h = two ? 34 : 24;
    // 兩欄本來就是累計，換頁時只要重畫表頭
    if(y + h > bottom){
      newPage();
      drawHead();
      zebra = false;
    }
    if(zebra){ ctx.fillStyle = C.zebra; ctx.fillRect(M, y, W, h); }
    zebra = !zebra;
    if(r.opening){
      text(t("stmt.opening"), xDesc, y + 16, { pt: 12, color: C.muted });
      // 期初已含在累計裡，不再加
    } else {
      const n = rowsAll.filter(x => !x.opening).indexOf(r) + 1;
      text(String(n), xNo, y + 16, { pt: 10, color: C.muted });
      text(pairStmtDate(r.date, true), xDate, y + 16, { pt: 12 });
      let nameMax = cDesc - 10 - (r.flag ? 70 : 0);
      const w = text(r.name, xDesc, y + 16, { pt: 12, max: nameMax });
      if(r.flag){
        anyFlag = true;
        const pending = r.flagKind === "pending";
        tag((pending ? r.flag + "＊" : r.flag), xDesc + w + 6, y + 15.5, pending ? C.amberBg : C.redBg, pending ? C.amber : C.red);
      }
      if(two) text(r.sub, xDesc, y + 29, { pt: 10, color: C.muted, max: cDesc - 10 });
    }
    const ny = y + (two ? 21 : 16);
    if(r.opening){ num(r.a, xA, ny, decA); num(r.b, xB, ny, decB); }
    else { num(r.balA, xA, ny, decA, false, r.a); num(r.balB, xB, ny, decB, false, r.b); }
    y += h;
    if(i < rowsAll.length - 1) rule(y);
  });
  // 合計
  if(y + 26 > bottom){ newPage(); drawHead(); }
  rule(y, C.ink, 0.8);
  text(t("stmt.endBal"), xDesc, y + 17, { pt: 12, w: 700 });
  num(d.endA, xA, y + 17, decA, true); num(d.endB, xB, y + 17, decB, true);
  y += 25;
  rule(y, C.ink, 1.4);
  y += 16;

  // ---------- 註記 ----------
  const notes = [];
  if(anyFlag) notes.push(t("stmt.noteFlag"));
  notes.push(t("stmt.cumNote") + t("stmt.colorNote"));
  notes.push(t("stmt.noteBasis"));
  if(y + notes.length * 14 + 6 > bottom) newPage();
  notes.forEach((n, i) => text((i === 0 ? t("stmt.notePrefix") : "　　") + n, M, y + 10 + i * 14, { pt: 10, color: C.muted, max: W }));

  // ---------- 頁尾 ----------
  pages.forEach((c, i) => {
    ctx = c.getContext("2d");
    ctx.fillStyle = C.box; ctx.fillRect(M, PH - 40, W, 0.6);
    text(`Splitbill・${title}`, M, PH - 25, { pt: 10, color: C.muted, max: W - 140 });
    text(t("stmt.pageOf", { n: i + 1, total: pages.length }), PW - M, PH - 25, { pt: 10, color: C.muted, align: "right" });
  });
  return pages;
}
// 把整頁畫布包成 PDF（每頁一張 JPEG，鋪滿 A4）
function buildJpegPdf(canvases){
  const PW = 595.28, PH = 841.89;
  const enc = s => { const u = new Uint8Array(s.length); for(let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 255; return u; };
  const parts = []; let len = 0; const offsets = [];
  const push = u => { parts.push(u); len += u.length; };
  const obj = (id, chunks) => {
    offsets[id] = len;
    push(enc(id + " 0 obj\n"));
    (Array.isArray(chunks) ? chunks : [enc(chunks)]).forEach(push);
    push(enc("\nendobj\n"));
  };
  push(enc("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${canvases.map((_, i) => (3 + 3 * i) + " 0 R").join(" ")}] /Count ${canvases.length} >>`);
  canvases.forEach((c, i) => {
    const pid = 3 + 3 * i, cid = 4 + 3 * i, iid = 5 + 3 * i;
    const jpg = enc(atob(c.toDataURL("image/jpeg", 0.92).split(",")[1]));
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    const cs = `q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
    obj(cid, `<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`);
    obj(iid, [enc(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`), jpg, enc("\nendstream")]);
  });
  const xref = len, size = 3 + 3 * canvases.length;
  let tail = `xref\n0 ${size}\n0000000000 65535 f \n`;
  for(let id = 1; id < size; id++) tail += String(offsets[id]).padStart(10, "0") + " 00000 n \n";
  push(enc(tail + `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`));
  return new Blob(parts, { type: "application/pdf" });
}
function pairStmtFileBase(){
  const S = window.__sbPairStmt;
  const title = t("stmt.heading", { a: memberById[S.debtorId] || "?", b: memberById[S.creditorId] || "?" });
  return `${title}_${CURRENCY}_${sbIsoDay(new Date())}`.replace(/[\\/:*?"<>|\s]+/g, "_");
}
function openPairStatement(){
  const modal = document.getElementById("pairStatementModal");
  if(!modal || !window.__sbPairStmt) return;
  const fromEl = document.getElementById("pairStmtFrom"), toEl = document.getElementById("pairStmtTo");
  const items = window.__sbPairStmt.items || [];
  if(fromEl && toEl && items.length){
    if(!fromEl.value) fromEl.value = items[0].ev.date || "";
    if(!toEl.value) toEl.value = sbIsoDay(new Date());
  }
  renderPairStatement();
  modal.classList.add("show");
}
(function initPairStatement(){
  const modal = document.getElementById("pairStatementModal");
  if(!modal) return;
  document.getElementById("pairStmtCloseBtn")?.addEventListener("click", ()=> modal.classList.remove("show"));
  modal.querySelectorAll(".pair-stmt-chip").forEach(c => c.addEventListener("click", ()=>{
    pairStmtRange = c.dataset.range;
    renderPairStatement();
  }));
  ["pairStmtFrom", "pairStmtTo"].forEach(id => document.getElementById(id)?.addEventListener("change", renderPairStatement));
  const pdfBtn = document.getElementById("pairStmtPdfBtn");
  pdfBtn?.addEventListener("click", async ()=>{
    const pages = pairStatementPdfPages();
    if(!pages.length) return;
    pdfBtn.disabled = true;
    try{
      await sbDownloadBlob(buildJpegPdf(pages), pairStmtFileBase() + ".pdf");
    }catch(e){
      console.error("對帳單 PDF 產生失敗：", e);
      await sbAlert(t("stmt.pdfFailed"), t("settings.errorTitle"));
    } finally {
      pdfBtn.disabled = false;
    }
  });
  const imgBtn = document.getElementById("pairStmtImgBtn");
  imgBtn?.addEventListener("click", async ()=>{
    const canvas = pairStatementCanvas();
    if(!canvas) return;
    imgBtn.disabled = true;
    try{
      const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
      if(!blob){ await sbAlert(t("currency.imageGenFailed"), t("settings.errorTitle")); return; }
      await sbDownloadBlob(blob, pairStmtFileBase() + ".png");
    } finally {
      imgBtn.disabled = false;
    }
  });
})();

})();
