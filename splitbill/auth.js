/* ============================================================
   auth.js — 登入、註冊、忘記密碼、Google／Discord、選擇或建立群組、
   OAuth 新帳號確認：Splitbill 的登入頁（splitbill/index.html）和群組首頁
   （group/index.html）共用這一份。頁面放一個 <div id="authRoot"></div>，
   這支會把畫面放進去再接上所有行為。
   window.SB_AUTH_PAGE（可省略）：
     onSignedIn(user, { sb, member })：登入完成、而且沒有指定別的目的地時呼叫，
       頁面就地顯示登入後的內容（群組首頁用）；沒有的話照舊換頁到目的地。
   網址一律用從網站根目錄算起的路徑（/splitbill/…、/group/…），兩個資料夾都能用。
   ============================================================ */
const AUTH_PAGE = window.SB_AUTH_PAGE || {};
(function(){
  const root = document.getElementById("authRoot");
  if(!root) return;
  root.insertAdjacentHTML("beforebegin", "  <div id=\"loginScreen\">\n    <div class=\"login-form-panel\">\n    <div class=\"app-header\">\n      <div class=\"eyebrow\" id=\"loginEyebrow\">SPLIT BILL</div>\n      <div class=\"title-row\">\n        <svg class=\"app-logo\" viewBox=\"0 0 512 512\" aria-hidden=\"true\">\n          <path class=\"s1\" d=\"M256,238 L118.5,138.1 A170,170 0 0,1 393.5,138.1 Z\"/>\n          <path class=\"s2\" d=\"M271.6,265 L426.9,195.9 A170,170 0 0,1 289.4,434.1 Z\"/>\n          <path class=\"s3\" d=\"M240.4,265 L222.6,434.1 A170,170 0 0,1 85.1,195.9 Z\"/>\n        </svg>\n        <h1 id=\"loginAppTitle\" data-i18n=\"app.title\">帳務系統</h1>\n      </div>\n      <p class=\"login-shared-hint hidden\" id=\"loginSharedHint\" data-i18n=\"login.sharedHint\">群組首頁、分帳和旅遊行程用同一個帳號，登入後會回到剛才的頁面。</p>\n    </div>\n    <div class=\"login-mode-switcher\">\n      <button type=\"button\" class=\"login-mode-switch-btn active\" id=\"authModeSigninBtn\" data-i18n=\"common.login\">登入</button>\n      <button type=\"button\" class=\"login-mode-switch-btn\" id=\"authModeSignupBtn\" data-i18n=\"common.signup\">註冊</button>\n    </div>\n    <div class=\"login-card\">\n      <div class=\"login-card-title\" id=\"loginCardTitle\" data-i18n=\"login.welcomeTitle\">歡迎登入</div>\n\n      <div id=\"newAuthPane\">\n        <label id=\"authEmailLabel\" data-i18n=\"login.accountLabel\">登入帳號或電子信箱</label>\n        <input type=\"text\" id=\"authEmail\" data-i18n-placeholder=\"login.accountPlaceholder\" placeholder=\"登入帳號或 you@gmail.com\">\n        <label id=\"authNameLabel\" class=\"hidden\" data-i18n=\"login.usernameLabel\">登入帳號</label>\n        <input type=\"text\" id=\"authName\" class=\"hidden\" data-i18n-placeholder=\"login.usernamePlaceholder\" placeholder=\"中文、英文、數字、底線，2~20 個字\" maxlength=\"20\">\n        <label data-i18n=\"login.passwordLabel\">密碼</label>\n        <div class=\"pw-input-wrap\">\n          <input type=\"password\" id=\"authPassword\" data-i18n-placeholder=\"login.passwordPlaceholder\" placeholder=\"至少 6 碼\">\n          <button type=\"button\" class=\"pw-toggle-btn\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n        </div>\n        <label id=\"authPasswordConfirmLabel\" class=\"hidden\" data-i18n=\"login.passwordConfirmLabel\">再輸入一次密碼</label>\n        <div class=\"pw-input-wrap\">\n          <input type=\"password\" id=\"authPasswordConfirm\" class=\"hidden\" data-i18n-placeholder=\"login.passwordConfirmPlaceholder\" placeholder=\"再輸入一次密碼\">\n          <button type=\"button\" class=\"pw-toggle-btn hidden\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n        </div>\n        <label class=\"login-remember\" for=\"authRemember\">\n          <input type=\"checkbox\" id=\"authRemember\" checked>\n          <span data-i18n=\"login.rememberMe\">記住我（90 天內不用重新登入）</span>\n        </label>\n        <button class=\"btn\" id=\"authSubmitBtn\" data-i18n=\"common.login\">登入</button>\n        <button type=\"button\" class=\"link-btn\" id=\"authForgotPwBtn\" data-i18n=\"login.forgotPassword\">忘記密碼？</button>\n        <div class=\"msg\" id=\"authMsg\"></div>\n      </div>\n\n      <div class=\"login-divider\"><span data-i18n=\"login.quickLoginDivider\">快速登入／註冊</span></div>\n      <div class=\"oauth-icon-row\">\n        <button type=\"button\" class=\"oauth-btn\" id=\"googleLoginBtn\" data-i18n-title=\"login.googleAria\" title=\"使用 Google 登入\" aria-label=\"使用 Google 登入\">\n          <svg class=\"oauth-svg\" viewBox=\"0 0 48 48\" aria-hidden=\"true\">\n            <path fill=\"#FFC107\" d=\"M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z\"/>\n            <path fill=\"#FF3D00\" d=\"M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z\"/>\n            <path fill=\"#4CAF50\" d=\"M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z\"/>\n            <path fill=\"#1976D2\" d=\"M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z\"/>\n          </svg>\n          <span>Google</span>\n        </button>\n        <button type=\"button\" class=\"oauth-btn\" id=\"discordLoginBtn\" data-i18n-title=\"login.discordAria\" title=\"使用 Discord 登入\" aria-label=\"使用 Discord 登入\">\n          <svg class=\"oauth-svg\" viewBox=\"0 0 127.14 96.36\" aria-hidden=\"true\" fill=\"#5865F2\">\n            <path d=\"M107.7,8.07A105.15,105.15,0,0,0,81.47,0a72.06,72.06,0,0,0-3.36,6.83A97.68,97.68,0,0,0,49,6.83,72.37,72.37,0,0,0,45.64,0,105.89,105.89,0,0,0,19.39,8.09C2.79,32.65-1.71,56.6.54,80.21h0A105.73,105.73,0,0,0,32.71,96.36,77.7,77.7,0,0,0,39.6,85.25a68.42,68.42,0,0,1-10.85-5.18c.91-.66,1.8-1.34,2.66-2a75.57,75.57,0,0,0,64.32,0c.87.71,1.76,1.39,2.66,2a68.68,68.68,0,0,1-10.87,5.19,77,77,0,0,0,6.89,11.1A105.25,105.25,0,0,0,126.6,80.22h0C129.24,52.84,122.09,29.11,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53s5-12.74,11.43-12.74S54,46,53.89,53,48.84,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.25,60,73.25,53s5-12.74,11.44-12.74S96.23,46,96.12,53,91.08,65.69,84.69,65.69Z\"/>\n          </svg>\n          <span>Discord</span>\n        </button>\n      </div>\n      <div class=\"msg oauth-msg\" id=\"oauthMsg\"></div>\n\n      <div id=\"turnstileWidget\" class=\"turnstile-wrap\"></div>\n    </div>\n    <div class=\"login-page-footer\">\n      <div class=\"login-apk-wrap\">\n        <a href=\"/group/groups.apk\" download=\"groups.apk\" class=\"login-apk-download-link\" id=\"loginApkDownloadLink\">\n          <span data-i18n=\"nav.downloadApk\">下載 Android APP</span>\n        </a>\n      </div>\n      <a href=\"/splitbill/about.html\" data-i18n=\"nav.about\">關於系統</a>　·　<a href=\"/splitbill/privacy.html\" data-i18n=\"nav.privacy\">隱私權政策</a>　·　<a href=\"/splitbill/terms.html\" data-i18n=\"nav.terms\">服務條款</a>\n    </div>\n    </div>\n  </div>\n\n  <div id=\"groupChoiceScreen\" class=\"hidden\">\n    <div class=\"login-form-panel\">\n    <div class=\"app-header\">\n      <div class=\"eyebrow\">SPLIT BILL</div>\n      <div class=\"title-row\">\n        <svg class=\"app-logo\" viewBox=\"0 0 512 512\" aria-hidden=\"true\">\n          <path class=\"s1\" d=\"M256,238 L118.5,138.1 A170,170 0 0,1 393.5,138.1 Z\"/>\n          <path class=\"s2\" d=\"M271.6,265 L426.9,195.9 A170,170 0 0,1 289.4,434.1 Z\"/>\n          <path class=\"s3\" d=\"M240.4,265 L222.6,434.1 A170,170 0 0,1 85.1,195.9 Z\"/>\n        </svg>\n        <h1 data-i18n=\"app.title\">帳務系統</h1>\n      </div>\n    </div>\n    <div class=\"login-card\">\n      <h2 data-i18n=\"groupChoice.title\">選擇你的群組</h2>\n      <p class=\"settings-hint\" data-i18n=\"groupChoice.hint1\">你的帳號還沒有加入任何群組，選一個開始吧。這個群組的暱稱預設會用你註冊時填的姓名，之後可以在設定裡個別改。</p>\n      <p class=\"settings-hint\" data-i18n=\"groupChoice.hint2\">如果你已經有 Splitbill 帳號，卻看到這個畫面，代表這個信箱還沒連結到你原本的帳號——請按下面「登出」，改用原本的方式登入，再到設定裡把這個帳號連結上去。</p>\n\n      <div id=\"groupChoiceUsernameWrap\" class=\"hidden\">\n        <label data-i18n=\"login.usernameLabel\">登入帳號</label>\n        <p class=\"settings-hint\" data-i18n=\"groupChoice.usernameTakenHint\">這個名字剛好被別人搶走了，改一個再試一次。</p>\n        <input type=\"text\" id=\"groupChoiceUsername\" data-i18n-placeholder=\"login.usernamePlaceholder\" placeholder=\"中文、英文、數字、底線，2~20 個字\" maxlength=\"20\">\n      </div>\n\n      <span class=\"filter-type-toggle\">\n        <button type=\"button\" class=\"split-mode-btn active\" data-group-mode=\"join\" data-i18n=\"groupChoice.joinExisting\">加入現有群組</button>\n        <button type=\"button\" class=\"split-mode-btn\" data-group-mode=\"create\" data-i18n=\"groupChoice.createNew\">建立新群組</button>\n      </span>\n\n      <div id=\"joinGroupPane\">\n        <label data-i18n=\"groupChoice.inviteCodeLabel\">邀請碼</label>\n        <input type=\"text\" id=\"joinInviteCode\" data-i18n-placeholder=\"groupChoice.inviteCodePlaceholder\" placeholder=\"向該群組成員索取\">\n        <button class=\"btn\" id=\"joinGroupBtn\" data-i18n=\"common.join\">加入</button>\n        <div class=\"msg\" id=\"joinGroupMsg\"></div>\n      </div>\n\n      <div id=\"createGroupPane\" class=\"hidden\">\n        <label data-i18n=\"groupChoice.groupNameLabel\">群組名稱</label>\n        <input type=\"text\" id=\"createGroupName\" data-i18n-placeholder=\"groupChoice.groupNamePlaceholder\" placeholder=\"例如：日本旅遊團\">\n        <label data-i18n=\"groupChoice.creationCodeLabel\">建團授權碼</label>\n        <input type=\"text\" id=\"createGroupCode\" data-i18n-placeholder=\"groupChoice.creationCodePlaceholder\" placeholder=\"跟開發者索取\">\n        <button class=\"btn\" id=\"createGroupBtn\" data-i18n=\"common.create\">建立</button>\n        <div class=\"msg\" id=\"createGroupMsg\"></div>\n      </div>\n\n      <button type=\"button\" class=\"link-btn\" id=\"groupChoiceLogoutBtn\" data-i18n=\"common.logout\">登出</button>\n    </div>\n    </div>\n  </div>\n\n  <div id=\"oauthConfirmScreen\" class=\"hidden\">\n    <div class=\"login-form-panel\">\n    <div class=\"app-header\">\n      <div class=\"eyebrow\">SPLIT BILL</div>\n      <div class=\"title-row\">\n        <svg class=\"app-logo\" viewBox=\"0 0 512 512\" aria-hidden=\"true\">\n          <path class=\"s1\" d=\"M256,238 L118.5,138.1 A170,170 0 0,1 393.5,138.1 Z\"/>\n          <path class=\"s2\" d=\"M271.6,265 L426.9,195.9 A170,170 0 0,1 289.4,434.1 Z\"/>\n          <path class=\"s3\" d=\"M240.4,265 L222.6,434.1 A170,170 0 0,1 85.1,195.9 Z\"/>\n        </svg>\n        <h1 data-i18n=\"app.title\">帳務系統</h1>\n      </div>\n    </div>\n    <div class=\"login-card\">\n      <h2 data-i18n=\"oauthConfirm.title\">建立新帳號</h2>\n      <p class=\"settings-hint\" id=\"oauthConfirmCreatingText\"></p>\n      <p class=\"settings-hint\" data-i18n=\"oauthConfirm.warning\">如果你已經有 Splitbill 帳號，進入這個畫面代表你還沒連結這個 Google/Discord 帳號——請按下面「登出」，改用原本的方式登入，再到設定裡把這個 Google/Discord 帳號連結上去。</p>\n      <label data-i18n=\"login.usernameLabel\">登入帳號</label>\n      <input type=\"text\" id=\"oauthConfirmName\" data-i18n-placeholder=\"login.usernamePlaceholder\" placeholder=\"中文、英文、數字、底線，2~20 個字\" maxlength=\"20\">\n      <label data-i18n=\"oauthConfirm.setPasswordLabel\">設定一組密碼（以後也可以直接用密碼登入）</label>\n      <div class=\"pw-input-wrap\">\n        <input type=\"password\" id=\"oauthConfirmPassword\" data-i18n-placeholder=\"login.passwordPlaceholder\" placeholder=\"至少 6 碼\">\n        <button type=\"button\" class=\"pw-toggle-btn\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n      </div>\n      <div class=\"pw-input-wrap\">\n        <input type=\"password\" id=\"oauthConfirmPasswordConfirm\" data-i18n-placeholder=\"login.passwordConfirmPlaceholder\" placeholder=\"再輸入一次密碼\">\n        <button type=\"button\" class=\"pw-toggle-btn\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n      </div>\n      <button class=\"btn\" id=\"oauthConfirmContinueBtn\" data-i18n=\"oauthConfirm.continueBtn\">繼續，這是我的新帳號</button>\n      <button type=\"button\" class=\"link-btn\" id=\"oauthConfirmLogoutBtn\" data-i18n=\"oauthConfirm.cancelBtn\">取消註冊</button>\n      <div class=\"msg\" id=\"oauthConfirmMsg\"></div>\n    </div>\n    </div>\n  </div>\n\n  <div class=\"calc-modal\" id=\"recoveryModal\" data-sb-sticky>\n    <div class=\"settings-card card\">\n      <div class=\"calc-header\">\n        <span class=\"calc-header-name\" data-i18n=\"recovery.title\">設定新密碼</span>\n      </div>\n      <p class=\"settings-hint\" data-i18n=\"recovery.hint\">你點了忘記密碼寄來的連結，在這裡設定一個新密碼就完成了。</p>\n      <label data-i18n=\"recovery.newPasswordLabel\">新密碼（至少 6 碼）</label>\n      <div class=\"pw-input-wrap\">\n        <input type=\"password\" id=\"recoveryPassword\" data-i18n-placeholder=\"recovery.newPasswordPlaceholder\" placeholder=\"輸入新密碼\">\n        <button type=\"button\" class=\"pw-toggle-btn\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n      </div>\n      <label data-i18n=\"recovery.confirmLabel\">確認新密碼</label>\n      <div class=\"pw-input-wrap\">\n        <input type=\"password\" id=\"recoveryPasswordConfirm\" data-i18n-placeholder=\"recovery.confirmPlaceholder\" placeholder=\"再輸入一次新密碼\">\n        <button type=\"button\" class=\"pw-toggle-btn\" data-i18n-title=\"login.showPassword\" aria-label=\"顯示密碼\"><span class=\"sb-ico\" style=\"--ico:var(--ico-eye)\" aria-hidden=\"true\"></span></button>\n      </div>\n      <button class=\"btn secondary small\" id=\"recoverySaveBtn\" data-i18n=\"recovery.saveBtn\">儲存新密碼</button>\n      <div class=\"msg\" id=\"recoveryMsg\"></div>\n    </div>\n  </div>");
  root.remove();
  // 從群組首頁或旅遊行程來 Splitbill 登入頁的人：標題換成不分哪個功能的字樣
  try{
    const r = localStorage.getItem("splitbill-post-login-redirect") || "";
    if(AUTH_PAGE.shared || /^\.\.\/(group|trip)\//.test(r)){
      const eb = document.getElementById("loginEyebrow"), h1 = document.getElementById("loginAppTitle");
      eb.hidden = true;
      h1.setAttribute("data-i18n", "login.sharedTitle"); h1.textContent = "群組管理";
      const lg = h1.parentElement && h1.parentElement.querySelector(".app-logo");
      if(lg) lg.innerHTML = '<circle class="s1 g-dot" cx="256" cy="172" r="76"/><circle class="s2 g-dot" cx="337.4" cy="313" r="76"/><circle class="s3 g-dot" cx="174.6" cy="313" r="76"/>';
      if(!AUTH_PAGE.shared) document.getElementById("loginSharedHint").classList.remove("hidden");
    }
    // 群組首頁：選群組、OAuth 新帳號那兩個畫面的標題也不寫 Splitbill
    if(AUTH_PAGE.shared) ["groupChoiceScreen", "oauthConfirmScreen"].forEach((id)=>{
      const sc = document.getElementById(id);
      const eb = sc.querySelector(".eyebrow"), h1 = sc.querySelector("h1");
      eb.hidden = true;
      h1.setAttribute("data-i18n", "login.sharedTitle"); h1.textContent = "群組管理";
      const lg = h1.parentElement && h1.parentElement.querySelector(".app-logo");
      if(lg) lg.innerHTML = '<circle class="s1 g-dot" cx="256" cy="172" r="76"/><circle class="s2 g-dot" cx="337.4" cy="313" r="76"/><circle class="s3 g-dot" cx="174.6" cy="313" r="76"/>';
    });
  }catch(e){}
})();
const SUPABASE_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
// 去 https://dash.cloudflare.com/?to=/:account/turnstile 免費申請一組，把這裡換成你的 Site Key，
// 同時記得去 Supabase 後台 Authentication -> Attack Protection 貼上對應的 Secret Key。
// 沒換成真的值的話，登入頁就不會顯示 Turnstile 小工具（不影響其他功能）。
const TURNSTILE_SITE_KEY = "0x4AAAAAAEQE4y-bR0R3tBgk";

const REDIRECT_KEY = "splitbill-post-login-redirect";
// 登入完成後要去哪裡：優先用 <head> 存下來的原始目的地（例如分享的
// currency.html?c=JPY 連結），格式不合法（防止被塞外部網址做開放式重導向）
// 或根本沒有的話，先到群組首頁（分帳、旅遊行程都從那裡進）。
// 存的是相對 /splitbill/ 的路徑（例如 currency.html?c=JPY、../trip/…），這裡一律換成從網站根目錄算的
// 絕對路徑，群組首頁 /group/ 也載入這支，兩邊算出來的目的地才會一樣。
function resolveRedirectTarget(){
  const r = localStorage.getItem(REDIRECT_KEY);
  localStorage.removeItem(REDIRECT_KEY);
  if(r && /^[a-zA-Z0-9_.\-]+\.html(\?[^\s]*)?$/.test(r)) return "/splitbill/" + r;
  if(r && /^\.\.\/(group|trip)\/[a-zA-Z0-9_\-\/]*\.html([?#][^\s]*)?$/.test(r)) return r.slice(2);
  return "/group/index.html";
}
// 「記住我」勾選框：選擇存在這台裝置，帳密登入跟 Google／Discord 登入都照這個
(function(){
  function setup(){
    const box = document.getElementById("authRemember");
    if(!box) return;
    box.checked = localStorage.getItem("sb_remember") !== "0";
    box.addEventListener("change", ()=> localStorage.setItem("sb_remember", box.checked ? "1" : "0"));
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup); else setup();
})();
function removeFlashGuard(){
  const g = document.getElementById("flashGuard");
  if(g) g.remove();
}

(function(){
  if(SUPABASE_URL.startsWith("YOUR_") || SUPABASE_ANON_KEY.startsWith("YOUR_")){
    removeFlashGuard();
    hidePwaSplash();
    document.getElementById("configWarning").classList.remove("hidden");
    return;
  }

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.sb = sb; // 群組首頁、claim.js 用同一個連線

  // ---------- Cloudflare Turnstile（登入/註冊/忘記密碼防機器人）----------
  // Turnstile 預設 theme:"auto" 是跟著「作業系統」的深色/淺色設定走，
  // 不是跟著這個 App 自己的深色模式切換鈕——兩者對不起來的時候（例如
  // App 是淺色但系統是深色），小工具就會整塊變黑，跟卡片背景格格不入。
  // 改成明確指定 theme，並且監看 data-theme 屬性變化，App 內切換深色/
  // 淺色模式時重新渲染一次小工具，讓它一定跟著 App 自己的主題走。
  let turnstileToken = "";
  let turnstileWidgetId = null;
  function currentTurnstileTheme(){
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }
  function renderTurnstileWidget(){
    const el = document.getElementById("turnstileWidget");
    if(!el || typeof turnstile === "undefined") return;
    turnstileWidgetId = turnstile.render(el, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: currentTurnstileTheme(),
      callback: (token)=>{ turnstileToken = token; }
    });
  }
  window.onTurnstileLoad = function(){
    const el = document.getElementById("turnstileWidget");
    if(!el || TURNSTILE_SITE_KEY.startsWith("YOUR_") || typeof turnstile === "undefined") return;
    renderTurnstileWidget();
    new MutationObserver(()=>{
      if(turnstileWidgetId !== null){ turnstile.remove(turnstileWidgetId); turnstileWidgetId = null; }
      renderTurnstileWidget();
    }).observe(document.documentElement, { attributes:true, attributeFilter:["data-theme"] });
  };
  function resetTurnstile(){
    turnstileToken = "";
    if(turnstileWidgetId !== null && typeof turnstile !== "undefined") turnstile.reset(turnstileWidgetId);
  }
  // 帳密登入/註冊/忘記密碼/連結帳號失敗時，先判斷是不是幾種已知的常見情況，
  // 不然會顯示 Supabase 原始的英文錯誤，或被誤會成帳號密碼打錯。回傳 null
  // 代表不是這幾種情況，呼叫的地方應該照原本的訊息處理。
  function friendlyAuthErr(error){
    const msg = (error && error.message) || "";
    if(/captcha/i.test(msg)) return t("msg.captchaNotReady");
    if(/already linked|already exists/i.test(msg)) return t("msg.accountAlreadyLinked");
    return null;
  }

  // ---------- Google／Discord OAuth 登入 ----------
  // 標記「這次是從登入頁按 Google/Discord 進來的」，跟 Supabase 判斷這個信箱
  // 是全新帳號、還是自動接回既有帳號無關；純粹是我們自己拿來決定，如果最後
  // 落在「沒有任何群組」，要不要多跳一個「建立新帳號」確認畫面。
  const OAUTH_FLOW_KEY = "splitbill-oauth-flow";
  async function oauthLogin(provider){
    localStorage.setItem(OAUTH_FLOW_KEY, "1");
    const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();

    if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser){
      const { data, error } = await sb.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: "com.splitbill.app://auth",
          skipBrowserRedirect: true
        }
      });
      if(error){
        const msg = document.getElementById("authMsg");
        if(msg){ msg.textContent = friendlyAuthErr(error) || sbErrText(error); msg.className = "msg error"; }
        return;
      }
      if(data && data.url){
        await window.Capacitor.Plugins.Browser.open({ url: data.url });
      }
    } else {
      return sb.auth.signInWithOAuth({
        provider,
        // 回到 Splitbill 的登入頁完成登入（Supabase 允許的轉址清單裡有這頁），它再照目的地送回來
        options: { redirectTo: location.origin + "/splitbill/index.html" }
      });
    }
  }
  const googleLoginBtn = document.getElementById("googleLoginBtn");
  if(googleLoginBtn) googleLoginBtn.addEventListener("click", ()=> oauthLogin("google"));
  const discordLoginBtn = document.getElementById("discordLoginBtn");
  if(discordLoginBtn) discordLoginBtn.addEventListener("click", ()=> oauthLogin("discord"));

  // ---------- 處理 Capacitor Android App Deep Link (OAuth 登入完成跳回 App) ----------
  if(typeof window.Capacitor !== "undefined" && window.Capacitor.Plugins && window.Capacitor.Plugins.App){
    window.Capacitor.Plugins.App.addListener("appUrlOpen", async (event)=>{
      if(window.Capacitor.Plugins.Browser){
        try{ await window.Capacitor.Plugins.Browser.close(); }catch(e){}
      }
      if(event && event.url){
        const urlStr = event.url;
        if(urlStr.includes("access_token=")){
          const hashIndex = urlStr.indexOf("#");
          if(hashIndex !== -1){
            const hash = urlStr.substring(hashIndex + 1);
            const params = new URLSearchParams(hash);
            const access_token = params.get("access_token");
            const refresh_token = params.get("refresh_token");
            if(access_token && refresh_token){
              localStorage.setItem(OAUTH_FLOW_KEY, "1");
              const { data, error } = await sb.auth.setSession({ access_token, refresh_token });
              if(!error && data?.user){
                await onLoggedIn(data.user, true);
              }
            }
          }
        } else if(urlStr.includes("code=")){
          const qIndex = urlStr.indexOf("?");
          const hashIndex = urlStr.indexOf("#");
          const searchStr = qIndex !== -1 ? urlStr.substring(qIndex + 1) : (hashIndex !== -1 ? urlStr.substring(hashIndex + 1) : "");
          const params = new URLSearchParams(searchStr);
          const code = params.get("code");
          if(code){
            localStorage.setItem(OAUTH_FLOW_KEY, "1");
            const { data, error } = await sb.auth.exchangeCodeForSession(code);
            if(!error && data?.user){
              await onLoggedIn(data.user, true);
            }
          }
        }
      }
    });
  }

  // ---------- 網頁端備援：若在外部瀏覽器完成 OAuth 登入，且為 Android 行動裝置，自動觸發跳回 App ----------
  (function(){
    const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
    if(!isCapacitor && /Android/i.test(navigator.userAgent)){
      const hasHash = location.hash && (location.hash.includes("access_token=") || location.hash.includes("error="));
      const hasSearch = location.search && (location.search.includes("code=") || location.search.includes("error="));
      if(hasHash || hasSearch){
        const appUrl = "com.splitbill.app://auth" + location.search + location.hash;
        setTimeout(()=>{
          window.location.href = appUrl;
        }, 400);
      }
    }
  })();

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

  // ---------- 語言切換 ----------
  // 下拉選單本身開合/切換的通用邏輯已經搬進 i18n.js 的 initLangSwitcher()
  // 了（DOMContentLoaded 時會自動呼叫一次），這裡只留這頁自己才有的
  // 收尾：authNameLabel/authEmailLabel 等會被 setAuthMode() 動態覆蓋
  // 文字的欄位，切換語言時要重新套用一次目前的模式，不然 data-i18n
  // 套用完又被舊語言的動態文字蓋回去（因為那些欄位是用 JS 直接設
  // textContent，不是純靠 data-i18n）。
  document.addEventListener("splitbill-lang-changed", ()=>{
    setAuthMode(authMode);
    if(oauthConfirmLastEmail !== null) updateOauthConfirmText(oauthConfirmLastEmail);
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

  // ---------- 首頁「了解更多」：預設收起來，不讓登入卡片以外的東西
  // 把畫面拉長，但完整的功能說明還是在，點開就看得到。----------
  const loginAboutToggleHead = document.getElementById("loginAboutToggleHead");
  if(loginAboutToggleHead){
    loginAboutToggleHead.addEventListener("click", ()=>{
      const body = document.getElementById("loginAboutBody");
      const open = loginAboutToggleHead.classList.toggle("open");
      body.classList.toggle("open", open);
      body.style.maxHeight = open ? (body.scrollHeight + "px") : "0px";
    });
  }

  let currentUser = null;
  // myMember：目前登入的人在「目前啟用群組」裡對應的那一筆 members 資料。
  // members.id 不等於 auth 的 user id（一人可能同時屬於多個群組，每個群組各一筆
  // members 列），所有代表「我自己」的地方都要用 myMember.id，不能用 currentUser.id。
  let myMember = null;
  let memberRows = [];
  let memberById = {};

  // ---------- 忘記密碼：從 email 連結點回來時，Supabase 會觸發 PASSWORD_RECOVERY 事件
  // （不管連結是舊式的 hash token 還是新式的 PKCE code，這個事件都收得到，比自己解析網址可靠）----------
  // inRecoveryFlow：這個暫時性的 recovery session 也會被下面 boot() 的
  // getSession() 撈到、觸發 onLoggedIn()——如果不擋下來，使用者密碼都還沒
  // 設定完，就會被 onLoggedIn() 判定「已經有群組」直接導去別的頁面，
  // recoveryModal 根本來不及顯示。
  let inRecoveryFlow = false;
  {
    const recoveryModal = document.getElementById("recoveryModal");
    const recoveryPassword = document.getElementById("recoveryPassword");
    const recoveryPasswordConfirm = document.getElementById("recoveryPasswordConfirm");
    const recoverySaveBtn = document.getElementById("recoverySaveBtn");
    const recoveryMsg = document.getElementById("recoveryMsg");
    sb.auth.onAuthStateChange((event) => {
      if(event === "PASSWORD_RECOVERY" && recoveryModal){
        inRecoveryFlow = true;
        refreshLoginTime(); // 這也算一次新登入，設完密碼後 reload 走到 boot() 的滑動時效檢查才不會拿到舊時間戳
        removeFlashGuard();
        hidePwaSplash();
        recoveryModal.classList.add("show");
      }
    });
    if(recoverySaveBtn){
      recoverySaveBtn.addEventListener("click", async ()=>{
        const pw = recoveryPassword.value;
        if(!pw || pw.length < 6){ recoveryMsg.textContent = t("recovery.passwordTooShort"); recoveryMsg.className = "msg error"; return; }
        if(pw !== recoveryPasswordConfirm.value){ recoveryMsg.textContent = t("recovery.passwordMismatch"); recoveryMsg.className = "msg error"; return; }
        const { error } = await sb.auth.updateUser({ password: pw });
        if(error){ recoveryMsg.textContent = t("recovery.saveFailed", { msg: sbErrText(error) }); recoveryMsg.className = "msg error"; return; }
        recoveryMsg.textContent = t("recovery.saveSuccess"); recoveryMsg.className = "msg ok";
        setTimeout(()=>{ location.hash = ""; location.search = ""; location.reload(); }, 1200);
      });
    }
  }

  const loginScreen = document.getElementById("loginScreen");

  // ---------- 成員名單：直接從 Supabase members 表讀取，改人不用改程式碼 ----------
  // 這裡只在登入成功之後才會呼叫（見 onLoggedIn()），登入頁本身不用先
  // 讀取全部成員名單——以前「姓名/密碼 (美食殿堂)」那個下拉選單登入前
  // 就要抓全部成員的姓名/信箱，等於讓 members 表對訪客也開放讀取，是
  // 隱私風險；拿掉那個下拉選單、改用帳戶名稱登入之後就不需要了。
  let MEMBERS = [];
  // escapeHtml() / enhanceSelect() 移到全站共用的 shared-ui.js 了。
  function isRealEmail(email){
    return !!email && !email.endsWith("@splitbill.local");
  }
  async function loadMembers(guess){
    // 已登入時，先問清楚「目前啟用的群組是哪個」，查詢才只抓那個群組的
    // 名單。不然 RLS 為了讓設定頁的群組切換器能看到「自己在其他群組的
    // 那幾筆」，會連同其他群組、甚至已經退出的舊群組都一起回來，
    // 混進下拉選單/勾選清單裡變成憑空多出來的怪成員。
    // guess：這台裝置上次的群組。名單先照它一起問，確認真的是這個群組才採用（省一趟往返）
    const ask = (gid)=>{
      const q = sb.from("members").select("id,user_id,group_id,name,nickname,email,shown_currencies,left_at,account_deleted_at").order("name");
      return gid ? q.eq("group_id", gid) : q;
    };
    const early = currentUser && guess ? Promise.resolve(ask(guess)) : null;
    if(early) early.catch(()=>{});
    let activeGroupId = null;
    if(currentUser){
      const { data: gid, error: gidError } = await sb.rpc("my_group_id");
      // 查「目前群組」這步失敗的話，寧可名單暫時是空的，也不要往下用沒有
      // group_id 篩選條件的查詢——那樣 RLS 會把使用者所有群組（包含已退出
      // 的）的成員都撈出來，混進下拉選單/勾選清單裡，等於洩漏跨群組資料。
      if(gidError){
        // 也不能當成「這個人沒有群組」（v1060）：那會跳出「你還沒有加入任何群組」
        console.error("讀取目前群組失敗：", gidError);
        MEMBERS = [];
        memberById = {};
        myMember = null;
        memberRows = [];
        throw sbUnreachable(gidError);
      }
      activeGroupId = gid;
    }
    const { data, error } = await (early && activeGroupId === guess ? early : ask(activeGroupId));
    if(error){ console.error("讀取成員名單失敗：", error); throw sbUnreachable(error); }
    MEMBERS = data || [];
    // 已退出／帳號已銷毀的成員，nickname 已經由資料庫 trigger 直接補上
    // 「(退出)」「(銷毀)」小字標籤方便分辨；memberById 一律用完整名單
    // 建立，讓過去的支出/還款紀錄還是查得到名字。
    MEMBERS.forEach(m=>{
      m.accountName = m.name;
      if(m.nickname) m.name = m.nickname;
    });
    memberById = {};
    MEMBERS.forEach(m => memberById[m.id] = m.name);
    myMember = currentUser ? MEMBERS.find(m => m.user_id === currentUser.id && !m.left_at) : null;
    memberRows = MEMBERS.filter(m => !m.left_at);
  }

  // ---------- 帳戶名稱或電子信箱 -> 實際登入用的信箱 ----------
  // 輸入含 @ 就直接當信箱；不含就當使用者名稱，呼叫安全的 RPC 換成信箱
  // （這支 RPC 只回傳一個信箱字串或 null，不會把整張使用者名稱表洩漏出去）。
  // 查不到的話回傳 null，呼叫端要注意：不能因為「查不到使用者名稱」就
  // 顯示跟「帳號密碼登入失敗」不一樣的訊息，不然會變成可以拿來偵測
  // 「這個使用者名稱存不存在」的側管道。
  // 這支 RPC 本身在 Supabase 那邊已經用來源 IP 加上節流（10 分鐘內同一個
  // IP 最多查 5 次，超過直接回傳 null），避免有人繞過這個網頁、直接打
  // API 大量掃使用者名稱兜信箱；節流邏輯在資料庫那邊，這裡不用另外處理。
  async function resolveLoginIdentifier(input){
    const trimmed = (input || "").trim();
    if(!trimmed) return null;
    // 帳號名稱改由 auth-username 在伺服器端處理（email_for_username 已不開放給瀏覽器），
    // 這裡只處理直接輸入信箱的情況；帳號名稱走到這裡代表伺服器連不上，當作登入失敗。
    return trimmed.includes("@") ? trimmed : null;
  }

  // ---------- 帳號名稱登入／重設密碼：交給伺服器做（auth-username） ----------
  // 信箱只在伺服器那邊查、那邊用，不會傳回瀏覽器。回傳：
  //   { user }：登入成功；{ error: "LOGIN_FAILED" | "CAPTCHA" | "RATE_LIMITED" }：失敗；
  //   null：這支伺服器程式還沒部署或連不上，呼叫端退回舊的方式。
  async function usernameAuth(action, payload){
    try{
      const { data, error } = await sb.functions.invoke("auth-username", { body: Object.assign({ action }, payload) });
      if(error || !data) return null;
      if(action === "reset") return { ok: true };
      if(data.session){
        const { data: s, error: e2 } = await sb.auth.setSession(data.session);
        if(e2 || !s || !s.user) return { error: "LOGIN_FAILED" };
        return { user: s.user };
      }
      return { error: data.error || "LOGIN_FAILED" };
    }catch(e){
      return null;
    }
  }
  function usernameAuthMessage(code){
    if(code === "CAPTCHA") return friendlyAuthErr({ message: "captcha" }) || t("msg.loginFailed");
    if(code === "RATE_LIMITED") return t("msg.tooManyAttempts");
    return t("msg.loginFailed");
  }

  // ---------- 註冊／登入其他群組 ----------
  let authMode = "signin";
  // 註冊時填的名字要撐過「寄確認信 -> 使用者去信箱點連結 -> 瀏覽器重新整理回來」
  // 這一整趟流程，中間會整個重新載入頁面，單純的變數會被重置歸零，
  // 所以要先存進 localStorage，回來後再讀出來用，用完就清掉。
  const PENDING_NAME_KEY = "splitbill-pending-member-name";
  let pendingMemberName = localStorage.getItem(PENDING_NAME_KEY) || "";
  // 「姓名」欄位其實就是全域使用者名稱，格式要求要跟資料庫 usernames 表
  // 那條 check constraint、settings.html 那邊保持一致。
  const USERNAME_FORMAT_RE = /^[A-Za-z0-9_一-龥]{2,20}$/;
  // 真正把這個名字寫進 usernames 表（全站唯一），要在確定有 session 之後
  // 才能呼叫（RLS 限制只能寫自己那筆）。放在「加入/建立群組」按鈕按下去
  // 的當下才呼叫，因為不管是密碼註冊、email 確認信、還是 OAuth 建立新
  // 帳號，最後都會走到這裡，是唯一保證這時候已經登入的共同點。如果撞到
  // 別人已經用過的名稱，回傳 false，呼叫端要擋下來、不要繼續加入/建立
  // 群組（不然 members.name 会被 trigger 強制對齊 usernames，兩邊卻沒有
  // 真的寫入成功，變成邏輯上兜不起來）。
  async function ensureUsername(name, msgEl, onConflict){
    // 已經有全域使用者名稱的人（例如原本的帳號，只是離開所有群組後要
    // 重新加入/建立一個新的）不用再處理——這時候 pendingMemberName 很
    // 可能是空的或已經過期，不該拿它跟既有的使用者名稱比對格式/擋下來，
    // 交給資料庫的 trigger 對齊 members.name 就好。
    const { data: existing } = await sb.from("usernames").select("username").eq("user_id", currentUser.id).maybeSingle();
    if(existing && existing.username) return true;
    if(!USERNAME_FORMAT_RE.test(name || "")){
      msgEl.textContent = t("msg.usernameFormatInvalid");
      msgEl.className = "msg error";
      if(onConflict) onConflict();
      return false;
    }
    const { error } = await sb.from("usernames").upsert({ user_id: currentUser.id, username: name });
    if(error){
      if(error.code === "23505"){
        msgEl.textContent = t("msg.usernameTaken");
        msgEl.className = "msg error";
        if(onConflict) onConflict();
        return false;
      }
      msgEl.textContent = t("msg.updateFailed", { msg: sbErrText(error) }); msgEl.className = "msg error"; return false;
    }
    return true;
  }
  // 撞名（罕見的競速情況）時，把原本藏起來的名稱欄位打開讓使用者改，
  // join/create 兩個按鈕共用同一套復原邏輯。
  function revealGroupChoiceUsername(){
    const wrap = document.getElementById("groupChoiceUsernameWrap");
    const inp = document.getElementById("groupChoiceUsername");
    if(wrap) wrap.classList.remove("hidden");
    if(inp){ if(!inp.value) inp.value = pendingMemberName; inp.focus(); }
  }
  function currentGroupChoiceUsername(){
    const wrap = document.getElementById("groupChoiceUsernameWrap");
    const inp = document.getElementById("groupChoiceUsername");
    if(wrap && !wrap.classList.contains("hidden") && inp && inp.value.trim()) return inp.value.trim();
    return pendingMemberName;
  }
  // 註冊當下（還沒登入、還沒建立 auth 帳號）就先問一次這個名字有沒有人
  // 用過，避免使用者一路填完信箱驗證、密碼設定才在最後加入/建立群組時
  // 才被擋下來。查詢失敗（例如網路問題）就先放行，交給後面 ensureUsername
  // 的 upsert 23505 當最後一道防線。
  async function isUsernameTaken(name){
    const { data, error } = await sb.rpc("is_username_taken", { p_username: name });
    if(error) return false;
    return !!data;
  }
  const authModeSigninBtn = document.getElementById("authModeSigninBtn");
  const authModeSignupBtn = document.getElementById("authModeSignupBtn");
  function setAuthMode(mode){
    authMode = mode;
    const isSignup = mode === "signup";
    if(authModeSigninBtn) authModeSigninBtn.classList.toggle("active", !isSignup);
    if(authModeSignupBtn) authModeSignupBtn.classList.toggle("active", isSignup);
    document.getElementById("loginCardTitle").textContent = isSignup ? t("login.createAccountTitle") : t("login.welcomeTitle");
    document.getElementById("authNameLabel").classList.toggle("hidden", !isSignup);
    document.getElementById("authName").classList.toggle("hidden", !isSignup);
    document.getElementById("authPasswordConfirmLabel").classList.toggle("hidden", !isSignup);
    const confirmInput = document.getElementById("authPasswordConfirm");
    confirmInput.classList.toggle("hidden", !isSignup);
    confirmInput.closest(".pw-input-wrap").querySelector(".pw-toggle-btn").classList.toggle("hidden", !isSignup);
    document.getElementById("authSubmitBtn").textContent = isSignup ? t("common.signup") : t("common.login");
    // 忘記密碼只在登入模式有意義，註冊模式先藏起來。
    const forgotBtn = document.getElementById("authForgotPwBtn");
    if(forgotBtn) forgotBtn.classList.toggle("hidden", isSignup);
    // 註冊一定要真的信箱（Supabase 建帳號本來就需要），登入才能用帳戶
    // 名稱或信箱兩種都行，欄位標籤跟提示文字跟著模式換。
    const emailInp = document.getElementById("authEmail");
    document.getElementById("authEmailLabel").textContent = isSignup ? t("login.emailLabel") : t("login.accountLabel");
    emailInp.type = isSignup ? "email" : "text";
    emailInp.placeholder = isSignup ? t("login.emailPlaceholder") : t("login.accountPlaceholder");
    document.getElementById("authMsg").textContent = "";
  }
  if(authModeSigninBtn) authModeSigninBtn.addEventListener("click", ()=> setAuthMode("signin"));
  if(authModeSignupBtn) authModeSignupBtn.addEventListener("click", ()=> setAuthMode("signup"));

  const authForgotPwBtn = document.getElementById("authForgotPwBtn");
  if(authForgotPwBtn){
    authForgotPwBtn.addEventListener("click", async ()=>{
      const identifier = document.getElementById("authEmail").value.trim();
      const msg = document.getElementById("authMsg");
      if(!identifier){ msg.textContent = t("msg.enterAccountOrEmail"); msg.className = "msg error"; return; }
      msg.textContent = t("msg.sending"); msg.className = "msg";
      const redirectTo = new URL("/splitbill/index.html", location.origin).href;
      if(!identifier.includes("@")){
        const r = await usernameAuth("reset", { username: identifier, captchaToken: turnstileToken, redirectTo });
        if(r){
          resetTurnstile();
          msg.textContent = t("msg.resetEmailSent"); msg.className = "msg ok";
          return;
        }
      }
      const email = await resolveLoginIdentifier(identifier);
      // 查不到對應信箱時，還是顯示跟寄送成功一樣的訊息（呼應 Supabase
      // resetPasswordForEmail 本身「不管信箱存不存在都回傳成功」的防列舉
      // 設計），不要因為改用使用者名稱查詢就多一個側管道洩漏帳號存不存在。
      if(!email){ msg.textContent = t("msg.resetEmailSent"); msg.className = "msg ok"; return; }
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo, captchaToken: turnstileToken });
      resetTurnstile();
      if(error){ msg.textContent = friendlyAuthErr(error) || t("msg.sendFailed", { msg: sbErrText(error) }); msg.className = "msg error"; return; }
      msg.textContent = t("msg.resetEmailSent"); msg.className = "msg ok";
    });
  }

  const authSubmitBtn = document.getElementById("authSubmitBtn");
  const newAuthPane = document.getElementById("newAuthPane");
  if(newAuthPane && authSubmitBtn){
    newAuthPane.addEventListener("keydown", (e)=>{
      if(e.key === "Enter" && e.target.tagName === "INPUT") authSubmitBtn.click();
    });
  }
  if(authSubmitBtn){
    authSubmitBtn.addEventListener("click", async ()=>{
      const identifier = document.getElementById("authEmail").value.trim();
      const password = document.getElementById("authPassword").value;
      const msg = document.getElementById("authMsg");
      if(!identifier || !password){
        msg.textContent = authMode === "signup" ? t("msg.enterEmailAndPassword") : t("msg.enterAccountAndPassword");
        msg.className = "msg error";
        return;
      }

      if(authMode === "signup"){
        const email = identifier; // 註冊一定要真的信箱，不走使用者名稱解析
        const name = document.getElementById("authName").value.trim();
        if(!USERNAME_FORMAT_RE.test(name)){
          msg.textContent = t("msg.usernameFormatInvalid");
          msg.className = "msg error";
          return;
        }
        if(password.length < 6){ msg.textContent = t("msg.passwordTooShort"); msg.className = "msg error"; return; }
        const passwordConfirm = document.getElementById("authPasswordConfirm").value;
        if(password !== passwordConfirm){ msg.textContent = t("msg.passwordMismatch"); msg.className = "msg error"; return; }
        msg.textContent = t("msg.checkingUsername"); msg.className = "msg";
        if(await isUsernameTaken(name)){
          msg.textContent = t("msg.usernameTaken");
          msg.className = "msg error";
          return;
        }
        localStorage.setItem(PENDING_NAME_KEY, name);
        msg.textContent = t("msg.signingUp"); msg.className = "msg";
        // 明確算好、傳自己這個路徑當確認信連結的目的地，不要依賴 Supabase
        // 後台「Site URL」那個預設值——之前就出過這個預設值沒指到
        // /splitbill/ 這個子路徑，導致確認信連結跳轉錯地方的問題，
        // 跟忘記密碼（下面 resetPasswordForEmail）用同一套做法才不會兩邊
        // 又走岔開。
        const emailRedirectTo = new URL("/splitbill/index.html", location.origin).href;
        const { data, error } = await sb.auth.signUp({ email, password, options: { captchaToken: turnstileToken, emailRedirectTo } });
        resetTurnstile();
        if(error){ msg.textContent = friendlyAuthErr(error) || t("msg.signupFailed", { msg: sbErrText(error) }); msg.className = "msg error"; return; }
        if(!data.session){
          if(data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0){
            msg.textContent = t("msg.emailAlreadyRegistered");
            msg.className = "msg error";
            return;
          }
          msg.textContent = t("msg.confirmEmailSent");
          msg.className = "msg ok";
          return;
        }
        pendingMemberName = name;
        msg.textContent = "";
        await onLoggedIn(data.user, true);
      } else {
        msg.textContent = t("msg.signingIn"); msg.className = "msg";
        if(!identifier.includes("@")){
          const r = await usernameAuth("signin", { username: identifier, password, captchaToken: turnstileToken });
          if(r){
            resetTurnstile();
            if(r.error){ msg.textContent = usernameAuthMessage(r.error); msg.className = "msg error"; return; }
            msg.textContent = "";
            await onLoggedIn(r.user, true);
            return;
          }
        }
        const email = await resolveLoginIdentifier(identifier);
        // 查不到這個使用者名稱時，不要另外顯示「查無此帳號」之類的訊息，
        // 直接跟密碼錯誤顯示同一句話——不然會變成可以拿來偵測「這個
        // 使用者名稱存不存在」的側管道。
        if(!email){
          resetTurnstile();
          msg.textContent = t("msg.loginFailed"); msg.className = "msg error";
          return;
        }
        const { data, error } = await sb.auth.signInWithPassword({ email, password, options: { captchaToken: turnstileToken } });
        resetTurnstile();
        if(error){ msg.textContent = friendlyAuthErr(error) || t("msg.loginFailed"); msg.className = "msg error"; return; }
        msg.textContent = "";
        await onLoggedIn(data.user, true);
      }
    });
  }

  // ---------- 選擇/建立群組 ----------
  const PENDING_INVITE_KEY = "splitbill-pending-invite-code";
  function showGroupChoiceScreen(){
    removeFlashGuard();
    hidePwaSplash();
    loginScreen.style.display = "none";
    document.getElementById("oauthConfirmScreen").classList.add("hidden");
    const screen = document.getElementById("groupChoiceScreen");
    if(screen) screen.classList.remove("hidden");
    // 名字在註冊當下已經檢查過可以用了，這裡預設不用再讓使用者看一次、
    // 改一次——欄位先藏起來，值還是先存好；只有極少數的競速情況（兩個人
    // 剛好在註冊檢查完、到這一步之間搶到同一個名字）才會在下面 ensureUsername
    // 失敗時被打開讓使用者改。
    const usernameWrap = document.getElementById("groupChoiceUsernameWrap");
    const usernameInp = document.getElementById("groupChoiceUsername");
    if(usernameWrap) usernameWrap.classList.add("hidden");
    if(usernameInp) usernameInp.value = pendingMemberName;
    // 掃 QR code 進來的邀請碼，這裡幫忙填好（一定是「加入現有群組」這個
    // 分頁，本來就是預設分頁），用過一次就清掉，不要留著影響下次進來。
    const pendingInvite = localStorage.getItem(PENDING_INVITE_KEY);
    if(pendingInvite){
      const joinInput = document.getElementById("joinInviteCode");
      if(joinInput) joinInput.value = pendingInvite;
      localStorage.removeItem(PENDING_INVITE_KEY);
    }
  }

  // ---------- Google/Discord 登入後、確認是不是要建立新帳號 ----------
  // oauthConfirmLastEmail：切換語言時要重新套用「你正在用 X 建立...」這句
  // 翻譯，但這個畫面沒開過的話 email 是 null，不用做任何事。
  let oauthConfirmLastEmail = null;
  function updateOauthConfirmText(email){
    oauthConfirmLastEmail = email;
    const el = document.getElementById("oauthConfirmCreatingText");
    if(el) el.innerHTML = t("oauthConfirm.creatingWith", { email: escapeHtml(email || "") });
  }
  function showOauthConfirmScreen(user){
    removeFlashGuard();
    hidePwaSplash();
    loginScreen.style.display = "none";
    document.getElementById("groupChoiceScreen").classList.add("hidden");
    const screen = document.getElementById("oauthConfirmScreen");
    if(!screen) return;
    screen.classList.remove("hidden");
    updateOauthConfirmText(user.email || "");
    const nameInp = document.getElementById("oauthConfirmName");
    if(nameInp && !nameInp.value){
      nameInp.value = (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) || "";
    }
  }

  const oauthConfirmContinueBtn = document.getElementById("oauthConfirmContinueBtn");
  if(oauthConfirmContinueBtn){
    oauthConfirmContinueBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("oauthConfirmMsg");
      const name = document.getElementById("oauthConfirmName").value.trim();
      const password = document.getElementById("oauthConfirmPassword").value;
      const passwordConfirm = document.getElementById("oauthConfirmPasswordConfirm").value;
      if(!USERNAME_FORMAT_RE.test(name)){
        msg.textContent = t("msg.usernameFormatInvalid");
        msg.className = "msg error";
        return;
      }
      if(password.length < 6){ msg.textContent = t("msg.passwordTooShort"); msg.className = "msg error"; return; }
      if(password !== passwordConfirm){ msg.textContent = t("msg.passwordMismatch"); msg.className = "msg error"; return; }
      msg.textContent = t("msg.checkingUsername"); msg.className = "msg";
      if(await isUsernameTaken(name)){
        msg.textContent = t("msg.usernameTaken");
        msg.className = "msg error";
        return;
      }
      msg.textContent = t("msg.settingUp"); msg.className = "msg";
      const { error } = await sb.auth.updateUser({ password });
      if(error){ msg.textContent = t("msg.updateFailed", { msg: sbErrText(error) }); msg.className = "msg error"; return; }
      pendingMemberName = name;
      localStorage.setItem(PENDING_NAME_KEY, name);
      msg.textContent = "";
      showGroupChoiceScreen();
    });
  }

  const oauthConfirmLogoutBtn = document.getElementById("oauthConfirmLogoutBtn");
  if(oauthConfirmLogoutBtn){
    oauthConfirmLogoutBtn.addEventListener("click", async ()=>{
      localStorage.removeItem(LOGIN_TIME_KEY);
      await sb.auth.signOut();
      location.reload();
    });
  }

  document.querySelectorAll('[data-group-mode]').forEach(btn=>{
    btn.addEventListener("click", ()=>{
      document.querySelectorAll('[data-group-mode]').forEach(b=>b.classList.remove("active"));
      btn.classList.add("active");
      const isCreate = btn.dataset.groupMode === "create";
      document.getElementById("joinGroupPane").classList.toggle("hidden", isCreate);
      document.getElementById("createGroupPane").classList.toggle("hidden", !isCreate);
    });
  });

  function friendlyGroupErr(err){
    const msg = (err && err.message) || "";
    if(!msg) return t("groupErr.generic");
    if(msg.includes("unsettled balance")) return t("groupErr.unsettledBalance");
    if(msg.includes("invalid creation code")) return t("groupErr.invalidCreationCode");
    if(msg.includes("invalid invite code")) return t("groupErr.invalidInviteCode");
    if(msg.includes("invite link expired")) return t("groupErr.inviteLinkExpired");
    if(msg.includes("already in this group")) return t("groupErr.alreadyInGroup");
    if(msg.includes("only the group creator")) return t("groupErr.onlyCreator");
    if(msg.includes("duplicate name in group")) return t("groupErr.duplicateNameInGroup");
    if(msg.includes("group name already taken")) return t("groupErr.groupNameTaken");
    if(msg.includes("group name required")) return t("groupErr.groupNameRequired");
    return sbErrText(err);
  }

  const joinGroupBtn = document.getElementById("joinGroupBtn");
  if(joinGroupBtn){
    joinGroupBtn.addEventListener("click", async ()=>{
      const code = document.getElementById("joinInviteCode").value.trim();
      const msg = document.getElementById("joinGroupMsg");
      const name = currentGroupChoiceUsername();
      if(!code){ msg.textContent = t("msg.joinRequireCode"); msg.className = "msg error"; return; }
      msg.textContent = t("msg.joining"); msg.className = "msg";
      if(!(await ensureUsername(name, msg, revealGroupChoiceUsername))) return;
      pendingMemberName = name;
      const { data: joinedGroupId, error } = await sb.rpc("join_group", { p_invite_code: code, p_member_name: name });
      if(!error && joinedGroupId){ try { localStorage.setItem("sb-claim-ask", joinedGroupId); localStorage.removeItem(REDIRECT_KEY); } catch(e){} } // 加入後先回首頁問 // 首頁問「你是誰？」
      if(error){ msg.textContent = t("msg.joinFailed", { msg: friendlyGroupErr(error) }); msg.className = "msg error"; return; }
      localStorage.removeItem(PENDING_NAME_KEY);
      msg.textContent = t("msg.joinSuccess"); msg.className = "msg ok";
      location.reload();
    });
  }

  const createGroupBtn = document.getElementById("createGroupBtn");
  if(createGroupBtn){
    createGroupBtn.addEventListener("click", async ()=>{
      const groupName = document.getElementById("createGroupName").value.trim();
      const code = document.getElementById("createGroupCode").value.trim();
      const msg = document.getElementById("createGroupMsg");
      const name = currentGroupChoiceUsername();
      if(!groupName || !code){ msg.textContent = t("msg.fillAllFields"); msg.className = "msg error"; return; }
      msg.textContent = t("msg.creating"); msg.className = "msg";
      if(!(await ensureUsername(name, msg, revealGroupChoiceUsername))) return;
      pendingMemberName = name;
      const { error } = await sb.rpc("create_group", { p_group_name: groupName, p_member_name: name, p_creation_code: code });
      if(error){ msg.textContent = t("msg.createFailed", { msg: friendlyGroupErr(error) }); msg.className = "msg error"; return; }
      localStorage.removeItem(PENDING_NAME_KEY);
      msg.textContent = t("msg.createSuccess"); msg.className = "msg ok";
      location.reload();
    });
  }

  const groupChoiceLogoutBtn = document.getElementById("groupChoiceLogoutBtn");
  if(groupChoiceLogoutBtn){
    groupChoiceLogoutBtn.addEventListener("click", async ()=>{
      localStorage.removeItem(LOGIN_TIME_KEY);
      await sb.auth.signOut();
      location.reload();
    });
  }

  // LOGIN_TIME_KEY/SESSION_DURATION_MS/isSessionExpired()/refreshLoginTime()
  // 移到全站共用的 shared-ui.js 了，這裡只留這頁自己導向邏輯不一樣的 forceLogout()。
  async function forceLogout(){
    try{ await sb.auth.signOut(); }catch(e){}
    localStorage.removeItem(LOGIN_TIME_KEY);
    removeFlashGuard();
    location.reload();
  }

  // freshLogin=true 表示這次是使用者剛完成一次互動登入（輸入密碼／註冊／OAuth
  // 導回來第一次），這種情況一定要當成新 session 開始，不能拿 localStorage 裡
  // 可能是好幾天前、早就沒清掉的舊時間戳去判斷過期——不然剛輸對密碼卻馬上被
  // 判定「過期」重新登出，使用者會覺得帳密明明對卻登不進去。只有 boot() 用
  // 已存在的 Supabase session 還原畫面時（freshLogin=false）才需要檢查滑動時效。
  async function onLoggedIn(user, freshLogin){
    // OAuth 導回來也算「剛完成一次互動登入」，跟輸入密碼/註冊一樣不該被舊的
    // sb_login_time 卡住——這裡要在過期檢查之前就讀出來，不能等到檢查後面才讀。
    const cameFromOauthFlow = localStorage.getItem(OAUTH_FLOW_KEY) === "1";
    if(!freshLogin && !cameFromOauthFlow && isSessionExpired()){ await forceLogout(); return; }
    refreshLoginTime();
    currentUser = user;
    // 不管這次登入最後落在哪個分支，這個旗標只該管這一次 onLoggedIn() 的
    // 判斷，用完就清掉——不然已經有群組的人如果是用 OAuth 登入，旗標會
    // 留到下次任何人走到「沒有群組」的路徑（例如退出唯一的群組後重新整理），
    // 被誤判成剛用 OAuth 登入、錯誤跳出「建立新帳號」畫面。
    localStorage.removeItem(OAUTH_FLOW_KEY);

    try{
      await loadMembers(AUTH_PAGE.prefetch ? AUTH_PAGE.prefetch(user, sb) : null);

      // 這個人還沒有任何啟用中的群組（剛註冊、或還沒選群組）：
      // 導去選擇/建立群組的畫面，不能照舊往下跑進總覽頁。
      if(!myMember){
        // 用 Google/Discord 登入的全新帳號沒有走過「輸入顯示名稱」那一步，
        // 這裡試著從 OAuth 提供的個人資料撈名字，撈不到才落到伺服器端
        // 的備援邏輯（查過去群組名字 -> email 帳號名）。
        if(!pendingMemberName && user.user_metadata){
          pendingMemberName = user.user_metadata.full_name || user.user_metadata.name || "";
        }
        // 這次是從登入頁按 Google/Discord 進來、又剛好沒有任何群組：
        // 有可能是真的第一次用、也有可能是信箱對不上、誤建了新帳號。
        // 先跳一個「建立新帳號」確認畫面，強制設一組密碼、確認顯示名稱，
        // 順便給已經有帳號的人一個顯眼的「登出改用原本方式登入」出口。
        if(cameFromOauthFlow){
          showOauthConfirmScreen(user);
          return;
        }
        showGroupChoiceScreen();
        return;
      }

      // 已經有群組了：導去原本想去的地方（或預設的總覽頁）。
      // 除非現在其實是忘記密碼的流程——那就讓 recoveryModal 自己處理，
      // 不要在使用者密碼都還沒設定完之前就把他導走。
      if(inRecoveryFlow) return;
      // 群組首頁自己就是登入後的畫面：沒有指定別的目的地時，就地顯示，不用換頁
      if(AUTH_PAGE.onSignedIn){
        const want = localStorage.getItem(REDIRECT_KEY);
        if(!want || /^\.\.\/group\/index\.html$/.test(want)){
          localStorage.removeItem(REDIRECT_KEY);
          removeFlashGuard(); hidePwaSplash();
          loginScreen.style.display = "none";
          AUTH_PAGE.onSignedIn(user, { sb, member: myMember });
          return;
        }
      }
      location.href = resolveRedirectTarget();
    }catch(e){
      // 連不上：留在原畫面（這台裝置有上次的內容就看那份），不是登出，也不是「沒有群組」
      if(window.sbNet && sbNet.unreachable(e)){
        loginScreen.style.display = "none";
        if(!(AUTH_PAGE.onUnreachable && AUTH_PAGE.onUnreachable())) sbNet.screen();
        removeFlashGuard(); hidePwaSplash();
        return;
      }
      // 其他讀不到使用者/成員資料的情況就直接登出，不要卡在半載入的畫面上。
      await forceLogout();
    }
  }

  setInterval(()=>{
    if(!currentUser) return; // 還沒登入的訪客不該讓這支計時器憑空造出一個「session 開始」時間戳
    if(isSessionExpired()) forceLogout(); else refreshLoginTime();
  }, 5 * 60 * 1000);

  (async function boot(){
    try {
      const { data:{ session } } = await sb.auth.getSession();
      if(session && session.user){
        await onLoggedIn(session.user);
      } else {
        removeFlashGuard();
        hidePwaSplash();
        loginScreen.style.display = "flex";
        if(AUTH_PAGE.onSignedOut) AUTH_PAGE.onSignedOut();
      }
    } catch(e){
      removeFlashGuard();
      hidePwaSplash();
      loginScreen.style.display = "flex";
      if(AUTH_PAGE.onSignedOut) AUTH_PAGE.onSignedOut();
    }
  })();
})();
