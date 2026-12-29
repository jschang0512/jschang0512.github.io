/* summary.js — Splitbill 首頁（summary.html）的程式；原本寫在頁面裡，搬出來讓瀏覽器可以快取。 */
const SUPABASE_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";

let shownCurrencies = JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null") || ["TWD"];
let showLeftMembers = localStorage.getItem("splitbill-show-left-members") !== "0";
function renderNavLinks(){
  renderSplitbillNav("navLinks", "SUMMARY", shownCurrencies);
}
renderNavLinks();

(function(){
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

  // 帳密連結/解除連結 Google／Discord 失敗時的常見情況翻譯（登入本身已經搬去 index.html）。
  function friendlyAuthErr(error){
    const msg = (error && error.message) || "";
    if(/captcha/i.test(msg)) return t("summary.authErrCaptcha");
    if(/already linked|already exists/i.test(msg)) return t("summary.authErrAlreadyLinked");
    return null;
  }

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
  // members 列），所有代表「我自己」的地方都要用 myMember.id，不能用 currentUser.id。
  let myMember = null;
  let memberRows = [];
  let memberById = {};

  function formatAmt(v){
    if(v === undefined || v === null || isNaN(v) || Math.abs(v) < 0.001) return "0";
    return Number(v).toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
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

  // LOGIN_TIME_KEY/SESSION_DURATION_MS/isSessionExpired()/refreshLoginTime()
  // 移到全站共用的 shared-ui.js 了。登入畫面已經搬去 index.html，
  // 這裡只留這頁自己導向邏輯不一樣的 forceLogout()。
  async function forceLogout(){
    try{ await sb.auth.signOut(); }catch(e){}
    localStorage.removeItem(LOGIN_TIME_KEY);
    location.href = "index.html?redirect=summary.html";
  }
  setInterval(()=>{ if(isSessionExpired()) forceLogout(); else refreshLoginTime(); }, 5 * 60 * 1000);

  // 登出在群組設定（v1051 頁首只留「‹ 群組」和鈴鐺）；電腦版左側選單的登出也走這裡
  const logoutBtnEl = document.getElementById("logoutBtn");
  if(logoutBtnEl) logoutBtnEl.addEventListener("click", async ()=>{
    localStorage.removeItem(LOGIN_TIME_KEY);
    await sb.auth.signOut();
    location.href = "index.html";
  });

  // escapeHtml() 移到全站共用的 shared-ui.js 了。

  // ---------- 群組留言：只有同一個群組的人看得到，只能刪自己寫的 ----------
  function formatFeedbackTime(iso){
    const d = new Date(iso);
    if(isNaN(d.getTime())) return "";
    return d.toLocaleString("zh-TW", { year:"numeric", month:"2-digit", day:"2-digit", hour:"2-digit", minute:"2-digit", hour12:false });
  }

  function paginationHTML(page, totalPages){
    if(totalPages <= 1) return "";
    return `<div class="pagination">
      <button type="button" class="btn secondary small pagination-prev" ${page <= 0 ? "disabled" : ""}>${t("common.paginationPrev")}</button>
      <span class="pagination-info">${t("common.paginationInfo", {page: page + 1, total: totalPages})}</span>
      <button type="button" class="btn secondary small pagination-next" ${page >= totalPages - 1 ? "disabled" : ""}>${t("common.paginationNext")}</button>
    </div>`;
  }

  const FEEDBACK_PAGE_SIZE = 5;
  let cachedFeedback = [];
  let feedbackPage = 0;
  let editingFeedbackId = null;

  // 展開狀態下，留言內容高度會變（分頁、進入/離開編輯模式都會），
  // 每次重繪後都要重新量一次 #feedbackBody 的 max-height，
  // 不然編輯用的文字框跟儲存按鈕會被舊的高度裁掉、也沒辦法滑動看到。
  function syncFeedbackBodyHeight(){
    const body = document.getElementById("feedbackBody");
    if(body && body.classList.contains("open")){
      body.style.maxHeight = body.scrollHeight + "px";
    }
  }

  function renderFeedbackList(){
    const el = document.getElementById("feedbackList");
    const head = document.getElementById("feedbackToggleHead");
    if(!el) return;
    if(head) head.querySelector("span").textContent = t("summary.feedbackViewToggleCount", {count: cachedFeedback.length});
    if(!cachedFeedback.length){
      el.innerHTML = `<p class="filter-hint">${t("summary.feedbackEmpty")}</p>`;
      syncFeedbackBodyHeight();
      return;
    }
    const totalPages = Math.ceil(cachedFeedback.length / FEEDBACK_PAGE_SIZE);
    if(feedbackPage >= totalPages) feedbackPage = totalPages - 1;
    if(feedbackPage < 0) feedbackPage = 0;
    const pageItems = cachedFeedback.slice(feedbackPage * FEEDBACK_PAGE_SIZE, (feedbackPage + 1) * FEEDBACK_PAGE_SIZE);

    el.innerHTML = pageItems.map(f=>{
      const canEdit = myMember && f.created_by === myMember.id;

      if(editingFeedbackId === f.id){
        return `<div class="exp-item">
          <div class="exp-main">
            <textarea class="fb-edit-input" rows="3">${escapeHtml(f.content)}</textarea>
            <div class="exp-actions fb-edit-actions">
              <button type="button" class="btn secondary small fb-save" data-id="${f.id}">${t("common.save")}</button>
              <button type="button" class="btn secondary small fb-cancel">${t("common.cancel")}</button>
            </div>
          </div>
        </div>`;
      }

      return `<div class="exp-item">
        <div class="exp-main">
          <div class="exp-desc">${escapeHtml(f.content)}</div>
          <div class="exp-meta">${escapeHtml(memberById[f.created_by] || "?")} ・ ${formatFeedbackTime(f.created_at)}</div>
        </div>
        ${canEdit ? `<div class="exp-right"><div class="exp-actions"><button class="exp-edit fb-edit" data-id="${f.id}" title="${t("common.edit")}">✎</button><button class="exp-del fb-del" data-id="${f.id}" title="${t("settings.delete")}">✕</button></div></div>` : ""}
      </div>`;
    }).join("") + paginationHTML(feedbackPage, totalPages);

    el.querySelectorAll(".fb-edit").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        editingFeedbackId = btn.dataset.id;
        renderFeedbackList();
      });
    });
    el.querySelectorAll(".fb-cancel").forEach(btn=>{
      btn.addEventListener("click", ()=>{
        editingFeedbackId = null;
        renderFeedbackList();
      });
    });
    el.querySelectorAll(".fb-save").forEach(btn=>{
      btn.addEventListener("click", async ()=>{
        const wrap = btn.closest(".exp-item");
        const newContent = wrap.querySelector(".fb-edit-input").value.trim();
        if(!newContent) return;
        const { error } = await sb.from("feedback").update({ content: newContent }).eq("id", btn.dataset.id);
        if(error){ await sbAlert(t("summary.feedbackSaveFailed", {error: sbErrText(error)}), t("settings.errorTitle")); return; }
        editingFeedbackId = null;
        await loadFeedback();
      });
    });
    el.querySelectorAll(".fb-del").forEach(btn=>{
      btn.addEventListener("click", async ()=>{
        // 直接刪、通知裡可以復原，不先跳確認框
        const row = (cachedFeedback || []).find(x => x.id === btn.dataset.id);
        const { error } = await sb.from("feedback").delete().eq("id", btn.dataset.id);
        if(error){ await sbAlert(t("summary.feedbackDeleteFailed", {error: sbErrText(error)}), t("settings.errorTitle")); return; }
        await loadFeedback();
        if(row) showToast(t("currency.deletedToastTitle"), String(row.content || "").slice(0, 40), t("currency.undoLabel"), async ()=>{
          const { error: insErr } = await sb.from("feedback").insert(row);
          if(insErr){ await sbAlert(t("currency.undoFailed") + sbErrText(insErr), t("settings.errorTitle")); return; }
          await loadFeedback();
        });
      });
    });
    const prevBtn = el.querySelector(".pagination-prev");
    if(prevBtn) prevBtn.addEventListener("click", ()=>{ feedbackPage--; renderFeedbackList(); });
    const nextBtn = el.querySelector(".pagination-next");
    if(nextBtn) nextBtn.addEventListener("click", ()=>{ feedbackPage++; renderFeedbackList(); });

    syncFeedbackBodyHeight();
  }

  async function loadFeedback(sent){
    if(!myMember) return;
    const { data } = await (sent || sb.from("feedback").select("*").eq("group_id", myMember.group_id).order("created_at", { ascending:false }));
    cachedFeedback = data || [];
    renderFeedbackList();
  }

  const feedbackToggleHead = document.getElementById("feedbackToggleHead");
  if(feedbackToggleHead){
    feedbackToggleHead.addEventListener("click", ()=>{
      const body = document.getElementById("feedbackBody");
      const open = feedbackToggleHead.classList.toggle("open");
      body.classList.toggle("open", open);
      body.style.maxHeight = open ? (body.scrollHeight + "px") : "0px";
    });
  }

  const feedbackSubmitBtn = document.getElementById("feedbackSubmitBtn");
  if(feedbackSubmitBtn){
    feedbackSubmitBtn.addEventListener("click", async ()=>{
      const input = document.getElementById("feedbackInput");
      const msg = document.getElementById("feedbackMsg");
      const content = input.value.trim();
      if(!content){ msg.textContent = t("summary.feedbackContentRequired"); msg.className = "msg error"; return; }
      const { error } = await sb.from("feedback").insert({ content, created_by: myMember.id, group_id: myMember.group_id });
      if(error){ msg.textContent = t("summary.feedbackSubmitFailed", {error: sbErrText(error)}); msg.className = "msg error"; return; }
      input.value = "";
      msg.textContent = t("summary.feedbackSubmitted"); msg.className = "msg ok";
      feedbackPage = 0;
      await loadFeedback();
      const body = document.getElementById("feedbackBody");
      if(body){
        feedbackToggleHead.classList.add("open");
        body.classList.add("open");
        body.style.maxHeight = body.scrollHeight + "px";
      }
    });
  }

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
  const pushSupported = "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";

  const notifyHint = document.getElementById("notifyHint");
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
        console.error("推播訂閱寫入失敗：", error);
        await sub.unsubscribe();
        await sbAlert(t("summary.pushSubFailed"), t("settings.errorTitle"));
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
      await sbAlert(NOTIFY_HINT_BLOCKED_FN(), t("summary.notifyBrowserSettingsTitle"));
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

    if(typeof Notification !== "undefined" && Notification.permission === "granted"){
      try{ new Notification(title, { body, icon: "icon.svg" }); }catch(e){}
    }
  }

  // ---------- 設定入口：設定已經搬到獨立的 settings.html，這裡只留信箱
  // 提醒卡片的「去設定」按鈕，改成導頁而不是開彈窗。 ----------
  const emailReminderBtn = document.getElementById("emailReminderBtn");
  if(emailReminderBtn) emailReminderBtn.addEventListener("click", ()=>{ location.href = "settings.html"; });

  // 每人淨餘額改成呼叫資料庫的 member_balances() 函式算，跟各幣別頁
  // 共用同一份邏輯，不會有算法不一致的風險。傳 sinceDate 可以只算某天之後的。
  // balances 的形狀： { 幣別代碼: { 成員id: 淨餘額 } }，幣別完全依 RPC 實際
  // 回傳的資料決定 ── 沒用過的幣別根本不會出現，畫面上也不用列出來。
  async function loadBalances(sinceDate, sent){
    const req = sent || sbSend(sb.rpc("member_balances", { p_since: sinceDate || null }));
    if(!sinceDate) window.__sbBalReq = req;
    const { data, error } = await req;
    if(window.__sbBalReq === req) window.__sbBalReq = null;
    if(!error && !sinceDate) window.__sbBalRows = { at: Date.now(), rows: data || [] };
    if(error){
      // 讀取失敗不能回傳空物件——下面 renderBalanceChart() 會把「查無資料」
      // 跟「這個人真的每個幣別都結清了」當成同一件事，顯示假的「已結清 🎉」，
      // 回傳 null 讓呼叫端知道這次是讀取失敗、不要拿去畫面。
      console.error("讀取餘額失敗：", error);
      return null;
    }
    return balancesFrom(data);
  }
  function balancesFrom(rows){
    const balances = {};
    (rows || []).forEach(row=>{
      if(!balances[row.currency]) balances[row.currency] = {};
      balances[row.currency][row.member_id] = Number(row.balance);
    });
    return balances;
  }

  function currencyMeta(code){
    return CURRENCIES.find(c => c.code === code) || { code, symbol: code, label: code, flag: "" };
  }

  // 依 CURRENCIES 設定的順序，只列出使用者在設定裡選擇要顯示的幣別，
  // 跟這個幣別有沒有交易紀錄無關 —— 選了就顯示（沒紀錄就顯示 0／已結清）。
  function activeCurrencyCodes(){
    return CURRENCIES.map(c => c.code).filter(code => shownCurrencies.includes(code));
  }

  // ---------- 全組每個人的淨額：頭貼＋名字、長條、金額。不同幣別數字不能混在一起比，一次看一種。
  let balanceChartCode = null;
  let balanceChartData = null; // 存最新一次的 balances，切換幣別時不用重算

  // 幣別切換；沒選過就先看第一個還有人沒結清的幣別
  function renderBalanceTabs(){
    const box = document.getElementById("balanceTabs"), codes = activeCurrencyCodes();
    if(!box) return;
    const open = code => Object.values((balanceChartData || {})[code] || {}).some(v => Math.abs(v) > 0.05);
    if(!codes.includes(balanceChartCode)) balanceChartCode = codes.find(open) || codes[0] || null;
    box.hidden = codes.length < 2;
    box.innerHTML = codes.map(c => `<button type="button" data-code="${c}" aria-pressed="${c === balanceChartCode}">${escapeHtml(currencyMeta(c).label)}</button>`).join("");
    const link = document.getElementById("balanceOpen");
    link.hidden = !balanceChartCode;
    if(!balanceChartCode) return;
    link.href = "currency.html?c=" + encodeURIComponent(balanceChartCode);
    link.textContent = t("summary.openCurrency", { cur: currencyMeta(balanceChartCode).label });
  }
  document.getElementById("balanceTabs").addEventListener("click", e => {
    const b = e.target.closest("[data-code]");
    if(!b || b.dataset.code === balanceChartCode) return;
    balanceChartCode = b.dataset.code;
    renderBalanceTabs();
    renderBalanceChart();
    document.querySelector('#balanceTabs [aria-pressed="true"]').focus({ preventScroll: true });
  });

  function renderBalanceChart(){
    const wrap = document.getElementById("balanceChartWrap"), nag = document.getElementById("nagCard");
    if(!wrap || !balanceChartData) return;
    if(wrap.contains(nag)) wrap.before(nag);   // 重畫前先把派派搬出來，免得一起被清掉
    if(!balanceChartCode){
      wrap.innerHTML = `<p class="filter-hint">${t("summary.selectShownCurrenciesHint")}</p>`;
      return;
    }
    const meta = currencyMeta(balanceChartCode);
    const rows = memberRows.map(m => ({
      member: m,
      name: m.name,
      amt: (balanceChartData[balanceChartCode] && balanceChartData[balanceChartCode][m.id]) || 0
    })).sort((a, b) => a.amt - b.amt);

    if(!rows.length){
      wrap.innerHTML = `<p class="filter-hint">${t("summary.noGroupMembersHint")}</p>`;
      return;
    }
    if(!rows.some(r => Math.abs(r.amt) > 0.05)){
      const pie = window.sbPieMascotSVG && window.sbNagMode && window.sbNagMode() !== "off" ? `<span class="sb-empty-pie" aria-hidden="true">${window.sbPieMascotSVG(0, "joy")}</span>` : "";
      wrap.innerHTML = `<div class="bal-settled">${pie}${escapeHtml(t("summary.allSettledHint", {currency: meta.label}))}</div>`;
      return;
    }

    const max = Math.max(1, ...rows.map(r => Math.abs(r.amt)));
    // 一人一列：頭貼＋名字、長條、金額。中間是零線，左紅＝該付、右綠＝該收，長度照比例（v1061：以前手機上會被擠短）
    const shownAmt = v => meta.code === "TWD" ? Math.round(v) : v;   // 臺幣只顯示到元（v1052）
    const rowsHtml = rows.map(r => {
      const cls = r.amt > 0.05 ? "pos" : r.amt < -0.05 ? "neg" : "zero";
      const amtLabel = cls === "zero" ? t("summary.settledShort") : (cls === "pos" ? "+" : "−") + meta.symbol + formatAmt(shownAmt(Math.abs(r.amt)));
      const me = myMember && r.member.id === myMember.id, name = me ? t("dash.me") : r.name;
      return `<div class="bal-row${me ? " is-me" : ""}"><span class="hd-who-p">${renderAvatarHTML(r.member, "avatar-sm")}<span class="hd-who-name">${escapeHtml(name)}</span></span>
        <span class="bal-track" aria-hidden="true">${cls === "zero" ? "" : `<i class="${cls}" style="--w:${(Math.abs(r.amt) / max * 50).toFixed(1)}%"></i>`}</span>
        <b class="bal-amt ${cls}">${escapeHtml(amtLabel)}</b></div>`;
    }).join("");
    wrap.innerHTML = `<div class="bal-rows"><div class="bal-head" aria-hidden="true"><span></span><span class="hd-who-cols"><span>${escapeHtml(t("summary.balPay"))}</span><span>${escapeHtml(t("summary.balGet"))}</span></span><span></span></div>${rowsHtml}</div>`;
    placeNag();
  }

  // 換上新的餘額：幣別按鈕和長條圖一定一起畫（v1061 有一條路漏了畫圖，第二次打開就一直停在載入中）
  function showBalances(balances){
    balanceChartData = balances;
    renderBalanceTabs();
    renderBalanceChart();
  }

  // 開頁要的資料
  const ASK = {
    bal: () => sb.rpc("member_balances", { p_since: null }),
    exp: (g) => sb.from("expenses").select("*").eq("group_id", g).order("created_at", { ascending:false }),
    rep: (g) => sb.from("repayments").select("*").eq("group_id", g).order("created_at", { ascending:false }),
    fb: (g) => sb.from("feedback").select("*").eq("group_id", g).order("created_at", { ascending:false }),
    rec: (g) => sb.from("recurring_expenses").select("*").eq("group_id", g).eq("active", true)
  };
  function showScreen(){
    if(appScreen){
      appScreen.style.display = "block";
      appScreen.classList.add("sb-fade-in");
    }
    if(typeof hidePwaSplash === "function") hidePwaSplash();
  }
  // v1060：先畫上次存在這台裝置的數字，不等網路；讀到新的再換上去，一樣的話就不重畫
  let drawnBal = null, drawn = null, answered = false;
  const printOf = (...x) => JSON.stringify(x);
  async function drawSaved(user){
    if(!user || !window.sbNet || isSessionExpired() || document.documentElement.classList.contains("sb-embed")) return;
    const result = await loadGroupMembers(sb, user, showLeftMembers, { saved: true });
    if(!result || !result.myMember) return;
    const g = result.myMember.group_id;
    const [bal, exp, rep] = await Promise.all(["bal", "exp", "rep"].map(k => sbNet.peek(ASK[k](g))));
    if(!bal || !exp || !rep || answered) return;
    currentUser = user;
    ({ MEMBERS, memberById, myMember, memberRows } = result);
    shownCurrencies = myMember.shown_currencies || shownCurrencies;
    showScreen();
    const balances = balancesFrom(bal.data);
    showBalances(balances);
    window.allGroupExpenses = window.cachedExpenses = exp.data || [];
    window.allGroupRepayments = window.cachedRepayments = rep.data || [];
    renderNag();
    renderHomeDash();
    sbPlace.free("balanceCard");
    drawnBal = printOf(balances);
    drawn = printOf(exp.data, rep.data, MEMBERS);
  }

  // ---------- 主流程：確認登入狀態、沒有群組就導去 index.html ----------
  async function onLoggedIn(user){
    showScreen();
    if(isSessionExpired()){ await forceLogout(); return; }
    refreshLoginTime();
    currentUser = user;
    window.currentUser = user;

    // v1056：先照上次的群組把整頁的資料一次全部送出去，不用等「在哪個群組」「有哪些成員」兩趟來回
    const early = sbEarly(user.id, (g) => Object.fromEntries(Object.keys(ASK).map(k => [k, ASK[k](g)])));
    const take = (k) => early.take(k, myMember.group_id, () => ASK[k](myMember.group_id));

    // 背景非阻塞獲取即時 User 資料（包含其他裝置上傳的最新 avatar_url）
    sb.auth.getUser().then(({ data: freshData, error: freshErr })=>{
      if(!freshErr && freshData && freshData.user){
        currentUser = freshData.user;
        window.currentUser = freshData.user;
      }
    }).catch(()=>{});

    try{
      await loadMembers();
      answered = true;

      // 沒有任何啟用中的群組（例如在別的分頁退出了最後一個群組）：
      // 選擇/建立群組的畫面只做在 index.html，這裡直接導過去，
      // 帶著 redirect 記住回來要到總覽頁。
      if(!myMember){
        location.href = "index.html?redirect=summary.html";
        return;
      }

      if(!myMember.name && !isRealEmail(myMember.email)){
        // 讀得到成員資料列，但名字跟信箱都是空的——代表資料異常，
        // 與其卡在畫面上一堆轉圈圈，不如直接登出讓使用者重新登入。
        throw new Error("member data incomplete");
      }

      window.myMember = myMember;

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

      {
        const whoamiAvatarEl = document.getElementById("whoamiAvatar");
        renderWhoamiGroupSwitcher(sb, user, myMember, () => myMember.name || user.email);
        if(whoamiAvatarEl && myMember){
          whoamiAvatarEl.innerHTML = renderAvatarHTML(myMember, "avatar-md whoami-avatar");
        }
      }

      const myLatestRow = myMember;

      const emailReminderCard = document.getElementById("emailReminderCard");
      if(emailReminderCard){
        emailReminderCard.classList.toggle("hidden", !!(myLatestRow && isRealEmail(myLatestRow.email)));
        sbPlace.free("emailReminderCard");
      }

      shownCurrencies = (myLatestRow && myLatestRow.shown_currencies) || ["TWD"];
      localStorage.setItem("splitbill-shown-currencies", JSON.stringify(shownCurrencies));
      renderNavLinks();

      if(typeof initDesktopShortcuts === "function") initDesktopShortcuts();
      if(typeof initNotificationBell === "function") initNotificationBell(sb, myMember);

      window.memberRows = memberRows;
      initQuickExpenseModal();

      // 同時並行讀取餘額、支出與還款紀錄。餘額最小、最先回來，先畫出來，
      // 不用等整份支出紀錄下載完；不靠支出的活動、留言板、固定支出也一起先發出去。
      const balReq = loadBalances(null, take("bal")).then(allTime => {
        if(allTime && printOf(allTime) !== drawnBal){
          showBalances(allTime);
        }
      });
      const expReq = take("exp");
      repaymentsReq = take("rep");
      loadFeedback(take("fb")).catch(e => console.error("loadFeedback error:", e));
      // 派派的大小事要用到固定支出和支出，兩個都讀完再講
      const recurringReq = renderRecurringOverview(take("rec")).catch(e => console.error("renderRecurringOverview error:", e));
      const [, expRes, repRes] = await Promise.all([balReq, expReq, repaymentsReq]);

      const bad = expRes.error || repRes.error;
      // 連不上，這台裝置也沒有上次的內容：說連不上，不要畫成「這個群組還沒有帳」
      if(bad && !drawn && window.sbNet && sbNet.lost()){ sbNet.screen(); return; }
      if(!bad || !drawn){
        window.cachedExpenses = window.allGroupExpenses = expRes.data || [];
        window.cachedRepayments = window.allGroupRepayments = repRes.data || [];
      }
      // 讀不到帳：派派哭著問要不要重試
      if(bad && window.sbPai){
        window.sbPai.say(t("pai.loadFail"), { mood: "cry", action: { label: t("pai.retry"), fn: () => refreshSummary() } });
      }
      const same = !bad && printOf(expRes.data, repRes.data, MEMBERS) === drawn;
      window.sbRefresh = refreshSummary;

      renderRecapEntry();
      renderOnThisDay();
      settleToday("memory");
      if(!same){ renderNag(); renderHomeDash(); }
      sbPlace.free("balanceCard");
      if(!bad) renderOnboarding();
      if(window.sbClaim) window.sbClaim.prompt().catch(e => console.error("claim prompt error:", e)); // 剛加入群組：你是誰？
      sbEnablePullToRefresh(refreshSummary);

      recurringReq.finally(() => renderPaiMoments());
      subscribeRealtime();
      sbRetirePush(sb); // 只用站內通知，取消這台裝置以前登記的推播
      // 背景偵測城市/國家變化
      detectAndNotifyLocationChange().catch(() => {});
    }catch(e){
      console.error("總覽頁載入異常：", e);
      // 連不上不是登出
      if(window.sbNet && sbNet.unreachable(e)){ if(!drawn) sbNet.screen(); return; }
      if(!myMember){
        await forceLogout();
      }
    }
  }

  // 新手引導：群組還沒有任何帳時顯示，記了第一筆或按關閉就不再出現。
  function renderOnboarding(){
    const card = document.getElementById("onboardCard");
    if(!card || !myMember) return;
    const key = "splitbill-onboard-closed-" + myMember.group_id;
    let closed = false;
    try{ closed = !!localStorage.getItem(key); }catch(e){}
    const show = !closed && !(window.allGroupExpenses || []).length;
    card.classList.toggle("hidden", !show);
    if(!show) return;
    const hasFriends = (memberRows || []).filter(m => !m.left_at).length > 1;
    document.getElementById("onboardStepInvite").classList.toggle("is-done", hasFriends);
    document.getElementById("onboardExpenseBtn").onclick = () => sbOpenAddForm();
    document.getElementById("onboardClose").onclick = () => {
      card.classList.add("hidden");
      try{ localStorage.setItem(key, "1"); }catch(e){}
    };
  }

  // 下拉重新整理：跟登入時載入的是同一批資料
  async function refreshSummary(){
    repaymentsReq = sbSend(sb.from("repayments").select("*").eq("group_id", myMember.group_id).order("created_at", { ascending:false }));
    const [expRes, repRes] = await Promise.all([
      sb.from("expenses").select("*").eq("group_id", myMember.group_id).order("created_at", { ascending:false }),
      repaymentsReq
    ]);
    if(expRes.data){ window.cachedExpenses = expRes.data; window.allGroupExpenses = expRes.data; }
    if(repRes.data){ window.cachedRepayments = repRes.data; window.allGroupRepayments = repRes.data; }
    // 讀不到帳：派派哭著問要不要重試
    if((expRes.error || repRes.error) && window.sbPai){
      window.sbPai.say(t("pai.loadFail"), { mood: "cry", action: { label: t("pai.retry"), fn: () => refreshSummary() } });
    }
    await Promise.all([loadAndRenderAllBalances(), loadFeedback(), renderRecurringOverview()]);
    renderNag();
    renderHomeDash();
    renderOnboarding();
    renderPaiMoments();
  }

  // 派派的大小事（paipai.js）：有人還你錢、明天的固定支出、月初、節日、很久沒記帳、打招呼。
  // 一次開頁最多講一件，同一件事不重複講。
  let paiMomentsDone = false;
  async function renderPaiMoments(){
    if(paiMomentsDone || !window.sbPai || !myMember) return;
    paiMomentsDone = true;
    const since = new Date(Date.now() - 7 * 86400000).toISOString();
    const [nRes] = await Promise.all([
      sb.from("notifications").select("id,type,params,created_at").eq("member_id", myMember.id)
        .eq("type", "repayments_insert").eq("is_read", false).gt("created_at", since).order("created_at", { ascending: false }).limit(5)
    ]).catch(() => [{}]);
    const expenses = window.allGroupExpenses || [];
    const mine = expenses.filter(e => (e.shares || []).some(x => x.member_id === myMember.id));
    const ym = sbIsoDay(new Date()).slice(0, 7);
    window.__sbPaiStats = Object.assign(window.__sbPaiStats || {}, { monthCount: mine.filter(e => String(e.expense_date || "").startsWith(ym)).length });
    window.sbPai.moments({
      myId: myMember.id, expenses,
      recurring: window.__sbMyRecurring || [],
      notifications: (nRes && nRes.data) || []
    });
  }

  // 支出、還款讀到了：畫「這個月」
  function renderHomeDash(){
    if(!window.sbHomeDash || !myMember) return;
    placeNag();
    window.sbHomeDash.render({ myId: myMember.id, expenses: window.allGroupExpenses || [], repayments: window.allGroupRepayments || [] });
    sbPlace.free("hdMonthCard");
  }

  // 派派的卡片接在全組淨額裡你自己那一列下面（v1061：帳務狀態拿掉了）；沒有那一列就放在圖的上面
  function placeNag(){
    const nag = document.getElementById("nagCard"), wrap = document.getElementById("balanceChartWrap");
    const row = nag.hidden ? null : wrap.querySelector(".bal-row.is-me");
    nag.classList.toggle("is-inrow", !!row);
    if(row){ if(row.nextElementSibling !== nag) row.after(nag); }
    else if(wrap.contains(nag)) wrap.before(nag);
  }
  (function watchNag(){
    const nag = document.getElementById("nagCard");
    if(!nag || !window.MutationObserver) return;
    let q = 0;
    new MutationObserver(() => { cancelAnimationFrame(q); q = requestAnimationFrame(placeNag); }).observe(nag, { childList: true, attributes: true, attributeFilter: ["hidden"] });
  })();

  // 派派：所有幣別一起看，挑你欠最久的那筆；按「現在去還」跳到那個幣別、直接打開兩人的往來明細
  function renderNag(){
    if(typeof sbRenderNag !== "function" || !myMember) return;
    sbRenderNag(document.getElementById("nagCard"), {
      myId: myMember.id,
      expenses: window.allGroupExpenses || [],
      repayments: window.allGroupRepayments || [],
      nameOf: id => memberById[id], sb,
      surface: "home",
      onPay: it => { location.href = "currency.html?c=" + encodeURIComponent(it.currency) + "&pay=" + encodeURIComponent(it.creditor); },
      onNudge: it => { location.href = "currency.html?c=" + encodeURIComponent(it.currency) + "&nudge=" + encodeURIComponent(it.debtor); }
    });
  }

  // 首頁這次載入的整份還款紀錄（「今天」卡片的待確認還款從這裡挑，不用再查一次）
  let repaymentsReq = null;




  // 去年的今天：找以前同月同日、我有參與的帳，年份越近越優先，同一天挑最多人一起的那筆。
  // 自動產生的固定支出（房租之類）和跨幣別轉移不算回憶，跳過。關掉後當天不再出現。
  function renderOnThisDay(){
    const box = document.getElementById("onThisDay");
    if(!box || !myMember) return;
    const now = new Date();
    const pad = n => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const DISMISS_KEY = "splitbill-on-this-day-closed";
    try{ if(localStorage.getItem(DISMISS_KEY) === today) return; }catch(e){}

    const monthDay = today.slice(4);
    const matches = (window.allGroupExpenses || []).filter(e => {
      const date = String(e.expense_date || "");
      if(!date.endsWith(monthDay) || date >= today) return false;
      if(/\[(recurring|xcur):/i.test(String(e.description || "") + String(e.note || ""))) return false;
      return (e.shares || []).some(x => x.member_id === myMember.id && Number(x.amount) > 0);
    }).sort((a, b) => b.expense_date.localeCompare(a.expense_date)
      || (b.shares || []).length - (a.shares || []).length
      || Number(b.amount) - Number(a.amount));
    const pick = matches[0];
    if(!pick) return;

    const years = now.getFullYear() - Number(pick.expense_date.slice(0, 4));
    const meta = getCategoryMeta(pick.description, pick.note, pick.category);
    const cur = CURRENCIES.find(c => c.code === pick.currency);
    const amount = (cur ? cur.symbol : pick.currency + " ") + formatAmt(pick.amount);
    const people = (pick.shares || []).filter(x => Number(x.amount) > 0).length;
    document.getElementById("onThisDayTitle").textContent = years === 1 ? t("summary.onThisDayOneYear") : t("summary.onThisDayYears", { n: years });
    document.getElementById("onThisDayName").textContent = sbCleanExpenseTitle(pick.description) || meta.name;
    document.getElementById("onThisDayDetail").textContent = people > 1 ? t("summary.onThisDayPeople", { count: people, amount }) : amount;
    document.getElementById("onThisDayLink").href = `currency.html?c=${encodeURIComponent(pick.currency)}&openExpense=${encodeURIComponent(pick.id)}`;
    document.getElementById("onThisDayClose").onclick = () => {
      box.classList.add("hidden");
      try{ localStorage.setItem(DISMISS_KEY, today); }catch(e){}
      syncTodayCard();
    };
    box.classList.remove("hidden");
    syncTodayCard();
  }

  // 年度回顧入口：只在跨年前後一週出現，而且那一年至少要有三筆跟我有關的帳。
  function renderRecapEntry(){
    const entry = document.getElementById("recapEntry");
    if(!entry) return;
    const year = recapYearFor(new Date());
    if(!year) return;
    const mine = (window.allGroupExpenses || []).filter(e => String(e.expense_date || "").startsWith(String(year))
      && (e.shares || []).some(s => s.member_id === myMember.id && Number(s.amount) > 0));
    if(mine.length < 3) return;
    document.getElementById("recapEntryTitle").textContent = t("summary.recapCardTitle", { year });
    entry.classList.remove("hidden");
  }

  // 🔁 固定支出總覽：純粹用 recurring_expenses 現有資料算出來（依幣別加總金額、
  // 列出最近幾筆快到期的），不用等自動記錄真的跑過才看得到。資料表可能還沒建
  // （使用者尚未執行 scripts/recurring_expenses.sql）就整張卡藏起來，不影響其他功能。
  // 到期日用相對天數講（今天／明天／X 天後），比原始日期直覺；超過一週就
  // 改回原始日期，不然「13 天後」這種講法反而比看日期更難換算。
  function formatRelativeDueDate(dateStr, todayStr){
    const diffDays = Math.round((new Date(dateStr) - new Date(todayStr)) / 86400000);
    if(diffDays === 0) return t("summary.dueToday");
    if(diffDays === 1) return t("summary.dueTomorrow");
    if(diffDays > 1 && diffDays <= 6) return t("summary.dueInDays", { days: diffDays });
    return dateStr;
  }

  // 「今天」卡片：今天要處理或今天發生的事集中在一起——等你填金額的固定支出、今天會自動記的、
  // 今天的活動、今天截止報名而你還沒報的。沒有就整張不出現。
  async function renderTodayCard(myRecurring){
    const card = document.getElementById("todayCard");
    const list = document.getElementById("todayList");
    if(!card || !myMember) return;
    const today = sbIsoDay(new Date());
    const money = (code, amount) => {
      const c = CURRENCIES.find(x => x.code === code);
      return (c ? c.symbol : code + " ") + formatAmt(amount);
    };
    const row = (href, icon, title, sub, act, urgent) => `<li><a class="sb-today-row${urgent ? " is-urgent" : ""}" href="${href}">
        <span class="sb-today-ico"><span class="sb-ico" style="--ico:var(--ico-${icon})" aria-hidden="true"></span></span>
        <span class="sb-today-text"><b>${escapeHtml(title)}</b>${sub ? `<small>${escapeHtml(sub)}</small>` : ""}</span>
        <span class="sb-today-act">${escapeHtml(act)} ›</span>
      </a></li>`;
    const rows = [];
    (myRecurring || []).filter(x => x.variable_amount && x.next_due_date <= today).forEach(x => {
      rows.push(row("recurring.html?fill=" + encodeURIComponent(x.id), "repeat", x.description || "", t("recurring.fillPending", { date: x.next_due_date }), t("recurring.fillBtn"), true));
    });
    (myRecurring || []).filter(x => !x.variable_amount && x.next_due_date === today).forEach(x => {
      rows.push(row("recurring.html?show=" + encodeURIComponent(x.id), "repeat", x.description || "", t("summary.todayAutoRecord", { amount: money(x.currency, sbRecurAmount(x)) }), t("summary.todayView"), false));
    });
    // 每天 00:05 資料庫會自己記（v1073），白天打開看到的多半是已經記好的
    (myRecurring || []).filter(x => !x.variable_amount && x.last_generated_date === today).forEach(x => {
      rows.push(row("recurring.html?show=" + encodeURIComponent(x.id), "repeat", x.description || "", t("summary.todayAutoDone", { amount: money(x.currency, x.amount) }), t("summary.todayView"), false));
    });
    // 今天的活動、今天截止報名：在群組首頁的「活動與投票」
    // 別人替我記的還款，等我確認收到（資料庫還沒有這個欄位時查不到，略過）
    try{
      const { data: allRep, error: pendErr } = await (repaymentsReq || sb.from("repayments").select("*").eq("group_id", myMember.group_id));
      const pend = (allRep || []).filter(r => r.to_member === myMember.id && r.confirm_status === "pending")
        .sort((a, b) => String(b.payment_date || "").localeCompare(String(a.payment_date || ""))).slice(0, 5);
      // 直接在這裡按「收到了／還沒收到」；點文字才跳到那筆還款
      if(!pendErr) (pend || []).slice().reverse().forEach(r => {
        rows.unshift(`<li class="sb-today-rc" data-rid="${escapeHtml(r.id)}"><div class="sb-today-row is-urgent">
          <span class="sb-today-ico"><span class="sb-ico" style="--ico:var(--ico-wallet)" aria-hidden="true"></span></span>
          <a class="sb-today-text" href="currency.html?c=${encodeURIComponent(r.currency)}&openRepayment=${encodeURIComponent(r.id)}">
            <b>${escapeHtml(t("rc.todayTitle", { name: memberById[r.from_member] || "?", amount: money(r.currency, r.amount) }))}</b>
            <small>${escapeHtml(r.payment_date || "")}</small>
          </a>
          <span class="sb-today-rc-acts">
            <button type="button" class="rc-btn is-yes" data-v="confirmed"><span class="sb-ico" style="--ico:var(--ico-check)" aria-hidden="true"></span>${escapeHtml(t("rc.gotIt"))}</button>
            <button type="button" class="rc-btn" data-v="disputed">${escapeHtml(t("rc.notYet"))}</button>
          </span>
        </div></li>`);
      });
    }catch(e){}
    list.innerHTML = rows.join("");
    settleToday("rows");
  }
  // 「今天」卡片有兩個來源（待辦、一年前的今天），開頁時兩個都到了才決定要不要收起來，位子才不會先收再撐開
  const todayGot = new Set();
  function settleToday(part){
    todayGot.add(part);
    if(todayGot.size === 2) sbPlace.free("todayCard");
    syncTodayCard();
  }
  // 今天卡片上的收款確認按鈕（清單會重畫，事件綁在清單上一次就好）
  (function bindTodayConfirm(){
    const list = document.getElementById("todayList");
    if(!list) return;
    list.addEventListener("click", async (e)=>{
      const btn = e.target.closest(".sb-today-rc .rc-btn");
      if(!btn) return;
      const li = btn.closest(".sb-today-rc");
      li.querySelectorAll(".rc-btn").forEach(b => { b.disabled = true; });
      const { data, error } = await sb.from("repayments").update({ confirm_status: btn.dataset.v })
        .eq("id", li.dataset.rid).select("id,confirm_status").maybeSingle();
      if(error || !data || data.confirm_status !== btn.dataset.v){
        li.querySelectorAll(".rc-btn").forEach(b => { b.disabled = false; });
        if(window.showToast) showToast(t("rc.failed"));
        return;
      }
      if(window.showToast) showToast(t(btn.dataset.v === "confirmed" ? "rc.doneOk" : "rc.doneNo"));
      if(window.sbCollapseEl) await window.sbCollapseEl(li);
      li.remove();
      syncTodayCard();
    });
  })();
  function syncTodayCard(){
    const card = document.getElementById("todayCard");
    const list = document.getElementById("todayList");
    const otd = document.getElementById("onThisDay");
    if(!card) return;
    const hasRows = !!(list && list.children.length);
    const hasMemory = !!(otd && !otd.classList.contains("hidden"));
    card.classList.toggle("hidden", !hasRows && !hasMemory && !sbPlace.isHeld("todayCard"));
    card.classList.toggle("is-memory-only", !hasRows && hasMemory);
  }

  async function renderRecurringOverview(sent){
    const card = document.getElementById("recurringOverviewCard");
    const totalsEl = document.getElementById("recurringOverviewTotals");
    const upcomingEl = document.getElementById("recurringOverviewUpcoming");
    if(!card || !myMember || !myMember.group_id) return;

    const { data: allData, error } = await (sent || sb.from("recurring_expenses")
      .select("*")
      .eq("group_id", myMember.group_id)
      .eq("active", true));
    sbPlace.free("recurringOverviewCard");
    if(error){
      console.warn("讀取固定支出總覽失敗（可能尚未建立 recurring_expenses 資料表）：", error);
      card.classList.add("hidden");
      renderTodayCard([]);
      return;
    }

    // 標題是「我的固定支出」，只算「我自己有份」的範本（我是付款人或分攤人
    // 之一）——不是這個群組全部的固定支出，跟別人設的、與我無關的範本不該
    // 混在一起算給我看。
    const data = (allData || []).filter(tmpl =>
      (tmpl.payers || []).some(p => p.member_id === myMember.id) ||
      (tmpl.shares || []).some(s => s.member_id === myMember.id)
    );
    renderTodayCard(data);
    window.__sbMyRecurring = data;
    if(!data.length){
      card.classList.add("hidden");
      return;
    }

    const todayStr = sbIsoDay(new Date());

    // 每個月我要負擔多少：只算我的份，每週、每年的換算成一個月，跟固定支出頁最上面那個數字一樣。
    // 只有一筆的話跟下面那一列重複，不寫
    if(totalsEl){
      const mineBy = {};
      data.forEach(tmpl => { const v = sbRecurMine(tmpl, myMember.id) * sbRecurPerMonth(tmpl); if(v > 0) mineBy[tmpl.currency] = (mineBy[tmpl.currency] || 0) + v; });
      totalsEl.innerHTML = data.length < 2 ? "" : Object.keys(mineBy).map(code => {
        const curObj = CURRENCIES.find(c => c.code === code);
        return `<div class="recurring-overview-total-row">
            <span>${escapeHtml(t("summary.recurringMine"))}</span>
            <span class="recurring-overview-total-amt">${curObj ? curObj.symbol : code + " "}${formatAmt(roundToCurrency(mineBy[code], code))}</span>
          </div>`;
      }).join("");
    }

    if(upcomingEl){
      // 已經過期、還沒被自動記錄處理到的範本（例如很久沒開任何幣別頁）不算
      // 「即將到期」，硬列出來反而誤導；這種會在下次真的打開那個幣別頁時
      // 自動補上，這裡先跳過就好。
      const upcoming = data
        .filter(tmpl => tmpl.next_due_date >= todayStr)
        .sort((a, b) => a.next_due_date < b.next_due_date ? -1 : 1)
        .slice(0, 3);
      // 有我的份就寫我的份；我只是先付錢的人就寫整筆
      const mineTxt = (tmpl, sym) => {
        const mine = sbRecurMine(tmpl, myMember.id), amt = (tmpl.variable_amount ? t("recurring.about") : "") + sym + formatAmt(mine > 0 ? mine : tmpl.amount);
        return escapeHtml(mine > 0 ? t("recurring.myShare", { amount: amt }) : amt);
      };
      // 等人填金額的那幾筆放在上面「今天」卡片，這裡只列即將到期
      if(upcoming.length){
        upcomingEl.innerHTML = (upcoming.length ? `<div class="recurring-overview-upcoming-label">${t("summary.recurringUpcomingLabel")}</div>` : "") +
          upcoming.map(tmpl => {
            const curObj = CURRENCIES.find(c => c.code === tmpl.currency);
            const sym = curObj ? curObj.symbol : tmpl.currency;
            return `<div class="recurring-overview-upcoming-row">
              <span class="recurring-overview-upcoming-desc"><span class="sb-ico" style="--ico:var(--ico-repeat)" aria-hidden="true"></span> ${escapeHtml(tmpl.description || "")}</span>
              <span class="recurring-overview-upcoming-meta">${mineTxt(tmpl, sym)} · ${formatRelativeDueDate(tmpl.next_due_date, todayStr)}</span>
            </div>`;
          }).join("");
      } else {
        upcomingEl.innerHTML = "";
      }
    }

    // 兩塊都沒東西可顯示的話（例如唯一一筆範本剛好逾期、還沒被任何幣別頁
    // 處理過），整張卡先藏起來，不要只留一個空盪盪的標題。
    const hasContent = (totalsEl && totalsEl.innerHTML.trim()) || (upcomingEl && upcomingEl.innerHTML.trim());
    card.classList.toggle("hidden", !hasContent);
  }

  async function loadAndRenderAllBalances(){
    const allTime = await loadBalances(null);
    if(!allTime) return; // 讀取失敗，維持畫面上一次成功的內容，不要蓋成假的「已結清」
    showBalances(allTime);
  }

  // ---------- 即時同步：別人新增/編輯/刪除支出或還款時，自動重新整理 ----------
  // 需要先在 Supabase 後台的 Database > Replication 把 expenses、repayments
  // 這兩張表加進 supabase_realtime publication，這段程式碼才收得到變動通知。
  let realtimeSubscribed = false;
  function subscribeRealtime(){
    if(realtimeSubscribed) return;
    realtimeSubscribed = true;

    let refreshTimer = null;
    function scheduleRefresh(){
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(()=>{ loadAndRenderAllBalances(); }, 400);
    }

    // filter 一定要帶 group_id，不然即時同步會把「所有群組」的異動都廣播過來，
    // 雖然畫面上會被 splitbillNotifParams() 擋掉不顯示，但資料還是會傳到瀏覽器裡，
    // 等於別的群組的支出內容在網路層/記憶體裡洩漏出來，不是真的隔離。
    sb.channel("splitbill-overview")
      .on("postgres_changes", { event: "*", schema: "public", table: "expenses", filter: `group_id=eq.${myMember.group_id}` }, (payload)=>{
        notifyRelevantChange("expenses", payload);
        scheduleRefresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "repayments", filter: `group_id=eq.${myMember.group_id}` }, (payload)=>{
        notifyRelevantChange("repayments", payload);
        scheduleRefresh();
      })
      .subscribe();
  }

  // ============================================================
  // 🌏 GPS 城市/國家變化偵測（GPS 拿不到時退而求其次用免費 IP 定位）
  // 城市/天氣兩顆徽章的偵測與渲染邏輯搬到 shared-ui.js 的
  // initLocationWeatherWidget() 共用給 summary/currency/settings 三頁；
  // 這裡只留這頁專屬的「切換國家時提示切換幣別」邏輯，透過 callback 接手。
  // ============================================================
  async function detectAndNotifyLocationChange(){
    const CC_MAP = { jp:'JPY', kr:'KRW', th:'THB', sg:'SGD', hk:'HKD', cn:'CNY', gb:'GBP', us:'USD', au:'AUD', vn:'VND', tw:'TWD', fr:'EUR', de:'EUR', it:'EUR', es:'EUR', nl:'EUR', be:'EUR', at:'EUR', pl:'EUR', se:'EUR', my:'MYR', id:'IDR', ph:'PHP', in:'INR' };
    if(typeof initLocationWeatherWidget !== "function") return;
    await initLocationWeatherWidget((info) => {
      const { countryCode, city, countryName } = info;
      if(!countryCode) return;
      const detectedCurrency = CC_MAP[countryCode] || null;
      const lastCountry = localStorage.getItem('sb_last_country_code');
      localStorage.setItem('sb_last_country_code', countryCode);
      if(city) localStorage.setItem('sb_last_city', city);
      if(lastCountry && lastCountry !== countryCode && detectedCurrency){
        const avail = (shownCurrencies && shownCurrencies.length) ? shownCurrencies : ['TWD'];
        const curOk = avail.includes(detectedCurrency);
        const cnLabel = countryName || countryCode.toUpperCase();
        const cityStr = city ? ` ${city}` : '';
        if(typeof showToast === 'function'){
          showToast(t("summary.detectedLocation", {location: cnLabel + cityStr}), curOk ? t("summary.quickAddWillPreselect", {currency: detectedCurrency}) : t("summary.currencyNotEnabledReminder", {currency: detectedCurrency}), 6000);
        }
      }
    });
  }

  // ============================================================
  // ⚡ 總覽頁一鍵快速記帳 (Quick Expense Modal)
  // ============================================================
  function initQuickExpenseModal(){
    const fabBtn = document.getElementById("openQuickExpenseBtn");
    if(!fabBtn) return;
    const embedded = document.documentElement.classList.contains("sb-embed");
    // 嵌在群組首頁時：關掉就通知群組首頁收起來；存好了等成功動畫播完再通知
    const tellParent = (what) => { try{ window.parent.postMessage({ sbQuick: what }, location.origin); }catch(e){} };

    // v1051：記一筆用每一頁共用的面板（add-form.js），上面切支出／還款
    fabBtn.addEventListener("click", () => sbOpenAddForm());
    // 從別頁的「記一筆」過來（summary.html?quick=1）：直接打開
    const qs = new URLSearchParams(location.search);
    if(embedded){
      // 群組首頁先在背景載好這頁（preload=1），按「記一筆」時才叫它打開；同一頁可以重複開。
      document.addEventListener("sb-add-form-closed", (e) => {
        if(e.detail && e.detail.saved) setTimeout(() => tellParent("saved"), 1300);
        else setTimeout(() => tellParent("close"), 200);
      });
      window.addEventListener("message", (e) => {
        if(e.origin !== location.origin || !e.data || !e.data.sbQuickOpen) return;
        sbOpenAddForm(); tellParent("ready");
      });
      tellParent("loaded");
    }
    if(qs.get("quick") === "1" && qs.get("preload") !== "1"){
      history.replaceState(null, "", location.pathname);
      setTimeout(() => { sbOpenAddForm(); if(embedded) tellParent("ready"); }, embedded ? 50 : 300);
    }
    // 記好一筆就重抓首頁的數字（面板在別的幣別記的也一樣）
    document.addEventListener("sb-record-saved", () => { loadAndRenderAllBalances(); });
  }

  (async function boot(){
    if(window.sbNet) drawSaved(sbNet.keptUser()).catch(e => console.error("drawSaved error:", e));
    try {
      const { data:{ session } } = await sb.auth.getSession();
      if(session && session.user){
        await onLoggedIn(session.user);
      } else {
        localStorage.removeItem(LOGIN_TIME_KEY);
        location.href = "index.html?redirect=summary.html";
      }
    } catch(e){
      location.href = "index.html?redirect=summary.html";
    }
  })();
})();
