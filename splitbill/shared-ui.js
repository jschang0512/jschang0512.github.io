// ============================================================
// 全站共用的小工具，給 index.html / settings.html / summary.html /
// currency.html（透過 app.js）一起載入使用。
//
// 這幾個原本是四個地方各自複製一份維護的（escapeHtml、自訂下拉選單、
// 滑動式登入過期判斷），改一邊常常忘了改另一邊——例如「複製精簡版/完整版」
// 那次的 cleanNote/copyToClipboard 就是這種複製貼上沒同步造成的 bug。
// 抽成這份共用檔案後，四個地方永遠是同一份程式碼、同一個行為。
//
// forceLogout() 沒有放進來：每個頁面 session 失效後要導去的網址不一樣
// （例如 currency.html 要帶著 ?c=幣別、?redirect= 這些各自的參數），
// 硬塞進共用檔案反而要多繞一層參數傳遞，維持各頁面自己定義、呼叫這裡的
// isSessionExpired()/refreshLoginTime() 就好，是比較單純的做法。
// ============================================================

function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}


// ---------- Topbar「姓名 (群組)」：如果這個帳號同時在一個以上的群組裡，
// 把群組名稱換成跟全站其他下拉選單同一套外觀的小圓角選單（用 enhanceSelect
// 套上去，不是原生 <select> 那種瀏覽器預設樣式），選別的群組就直接呼叫
// switch_active_group 切換過去並跳到 summary.html，不用特地跑一趟設定頁的
// 「群組」分頁。只有一個群組時沒有切換的必要，維持原本純文字顯示。----------
// eyebrowElId：currency.html 這頁把切換器從頂欄搬到標題上方那排小字
// （原本顯示 TWD/JPY 這種目前幣別代碼，跟下面「臺幣/日幣」分頁按鈕重複，
// 騰出來放更有用的群組切換），這種情況下傳這個容器的 id 進來；其他頁面
// （summary.html/settings.html）不傳，維持切換器長在頂欄姓名旁邊的原本行為。
async function renderWhoamiGroupSwitcher(sb, currentUser, myMember, getDisplayName, eyebrowElId){
  const nameEl = document.getElementById("whoamiName");
  const textWrap = document.getElementById("whoamiText");
  if(!nameEl || !currentUser) return;
  const displayName = (typeof getDisplayName === "function" ? getDisplayName() : null) || (myMember && myMember.name) || currentUser.email;
  const currentGroupName = (myMember && myMember.groups && myMember.groups.name) || "";
  const eyebrowEl = eyebrowElId ? document.getElementById(eyebrowElId) : null;
  const mountEl = eyebrowEl || textWrap || nameEl.parentNode;

  const oldSwitcher = mountEl && mountEl.querySelector(".whoami-group-switcher");
  if(oldSwitcher) oldSwitcher.remove();

  let groups = [];
  try {
    const { data } = await sb.from("members")
      .select("group_id, groups(name)")
      .eq("user_id", currentUser.id)
      .is("left_at", null);
    groups = data || [];
  } catch(e){}

  nameEl.textContent = displayName;

  if(!myMember || groups.length <= 1){
    if(eyebrowEl){
      eyebrowEl.textContent = currentGroupName || eyebrowEl.textContent;
    } else if(currentGroupName){
      nameEl.textContent = displayName + ` (${currentGroupName})`;
    }
    return;
  }

  const sel = document.createElement("select");
  sel.title = t("shared.switchGroupTitle");
  groups.forEach(g=>{
    const opt = document.createElement("option");
    opt.value = g.group_id;
    opt.textContent = (g.groups && g.groups.name) || "?";
    if(g.group_id === myMember.group_id) opt.selected = true;
    sel.appendChild(opt);
  });

  const wrap = document.createElement("span");
  wrap.className = "whoami-group-switcher";
  wrap.appendChild(sel);
  if(eyebrowEl) eyebrowEl.textContent = "";
  mountEl.appendChild(wrap);
  enhanceSelect(sel);

  sel.addEventListener("change", async ()=>{
    const targetId = sel.value;
    if(!targetId || targetId === myMember.group_id) return;
    const prevValue = myMember.group_id;
    sel.disabled = true;
    enhanceSelect(sel);
    const { error } = await sb.rpc("switch_active_group", { p_group_id: targetId });
    if(error){
      if(typeof sbAlert === "function") await sbAlert(t("shared.switchGroupFailed", {error: sbErrText(error)}), t("settings.errorTitle"));
      sel.disabled = false;
      sel.value = prevValue;
      enhanceSelect(sel);
      return;
    }
    location.href = "summary.html";
  });
}

// ---------- 滑動式登入過期判斷：只要在 14 天內有繼續使用（換頁、或這頁
// 還開著撐過一次 5 分鐘的檢查），時間就往後推，不會單純因為帳號用得久就
// 被踢出；真的超過 14 天完全沒有任何動作才會被登出。----------
const LOGIN_TIME_KEY = "sb_login_time";
const SESSION_DURATION_MS = 90 * 24 * 60 * 60 * 1000;
// 「記住我」：存在這台裝置。沒設定過（舊用戶）當作有勾。
// 沒勾的人靠一個不設期限的 cookie（sb_alive）判斷：瀏覽器／App 關掉就消失，下次打開要重新登入。
// index.html <head> 的快速跳轉也照同一套規則判斷，改這裡要一起改那邊。
function sbRememberMe(){
  try{ return localStorage.getItem("sb_remember") !== "0"; }catch(e){ return true; }
}
function sbSessionAlive(){
  return /(?:^|;\s*)sb_alive=1/.test(document.cookie || "");
}
function isSessionExpired(){
  const loginTime = Number(localStorage.getItem(LOGIN_TIME_KEY));
  if(!loginTime) return false;
  if(!sbRememberMe() && !sbSessionAlive()) return true;
  return (Date.now() - loginTime > SESSION_DURATION_MS);
}
// 2026-11 起只用站內通知（鈴鐺＋未讀橫幅），不再發系統推播：有些機器設定不了推播權限。
// 這台裝置以前登記過的推播（瀏覽器的 Web Push、APK 的 Firebase）在這裡取消，只做一次。
async function sbRetirePush(sb){
  try{
    if(localStorage.getItem("sb-push-retired") === "1") return;
    const cap = window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
    const P = cap && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications;
    if(P){
      try{ if(P.removeAllListeners) await P.removeAllListeners(); await P.unregister(); }catch(e){}
    }
    if("serviceWorker" in navigator){
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
      if(sub){
        try{ if(sb) await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint); }catch(e){}
        await sub.unsubscribe();
      }
    }
    localStorage.setItem("sb-push-retired", "1");
  }catch(e){}
}
window.sbRetirePush = sbRetirePush;
function refreshLoginTime(){
  localStorage.setItem(LOGIN_TIME_KEY, String(Date.now()));
  try{ document.cookie = "sb_alive=1; path=/; SameSite=Lax" + (location.protocol === "https:" ? "; Secure" : ""); }catch(e){}
}

// ---------- 成員名單：summary.html / currency.html(app.js) / settings.html
// 原本各自維護一份幾乎一樣的「抓目前群組成員」邏輯，三邊分開改很容易
// 漏掉其中一邊（settings.html 那份就曾經漏了 my_group_id 抓不到時的
// 復原機制）。統一成這一份共用函式，各頁的 loadMembers() 只留自己要
// 把結果存進哪些變數的那幾行。
//
// 回傳 { MEMBERS, memberById, myMember, memberRows }：
// - MEMBERS：目前群組（或這個帳號能看到）的完整成員陣列，name 欄位
//   已經套用暱稱覆蓋、accountName 保留原始帳號姓名。
// - memberById：{ 成員id: 顯示名稱 } 查詢表。
// - myMember：目前登入帳號在這批成員裡對應的那一筆（優先找還在群組
//   內的，找不到才退而求其次抓已退出的那筆），沒登入或找不到則 null。
// - memberRows：依 showLeftMembers 決定要不要把已退出成員也算進去。
// v1056：這台裝置上次用的群組。開頁時先照它把資料一起問，等「我在哪個群組」回來、確認是同一個才採用；
// 不是同一個（在別台換了群組）就整批丟掉、照新的群組重問。只記代號，跟著帳號分開記。
const SB_LAST_GROUP_KEY = "sb_last_group";
function sbLastGroup(userId){
  try {
    const v = JSON.parse(localStorage.getItem(SB_LAST_GROUP_KEY) || "null");
    return v && userId && v.u === userId && /^[\w-]{2,64}$/.test(v.g || "") ? v.g : null;
  } catch(e){ return null; }
}
function sbRememberGroup(userId, gid){
  if(!userId || !gid) return;
  try { localStorage.setItem(SB_LAST_GROUP_KEY, JSON.stringify({ u: userId, g: gid })); } catch(e){}
}
// supabase 的查詢要有人等它才會送出去，而且每等一次就重送一次；包成一般的 Promise 就是馬上送、只送一次
const sbSend = (query) => Promise.resolve(query).then(r => r);
window.sbSend = sbSend;
// 開頁要的資料先照上次的群組全部送出去。make 收群組代號，回傳 { 名字: 查詢 }。
// 之後用 take(名字, 確認過的群組, 重問的函式) 拿；群組不一樣或那次沒問成功就重問。
function sbEarly(userId, make){
  const guess = sbLastGroup(userId);
  const sent = {};
  if(guess){
    const q = make(guess);
    Object.keys(q).forEach(k => { sent[k] = sbSend(q[k]); sent[k].catch(() => {}); });
  }
  return {
    take(name, gid, again){
      const p = gid && gid === guess ? sent[name] : null;
      delete sent[name];
      if(!p) return sbSend(again());
      return p.then(r => (r && r.error ? sbSend(again()) : r), () => sbSend(again()));
    }
  };
}
window.sbEarly = sbEarly;

// 資料庫一次最多回 1000 筆，超過的不會報錯、只是少給。要拿來算錢的清單都走這裡：一頁一頁問到底。
// make 每次回傳一個新的查詢；其中一頁沒問成功就整份算沒問到，不拿半份來算。
const SB_ROWS = 1000;
function sbAll(make){
  const walk = async (ask) => {
    const rows = [], seen = new Set();
    let at = null;
    for(let from = 0; ; from += SB_ROWS){
      const q = make().order("id", { ascending: true });   // 同一天同一秒的也要有固定順序，換頁才不會漏
      const r = await ask(from ? q.range(from, from + SB_ROWS - 1) : q);
      if(!r || r.error) return r;
      const got = r.data || [], before = rows.length;
      got.forEach(x => { if(x && x.id != null){ if(seen.has(x.id)) return; seen.add(x.id); } rows.push(x); });
      if(r.at) at = at ? Math.min(at, r.at) : r.at;
      if(got.length < SB_ROWS || rows.length === before) return Object.assign({}, r, { data: rows }, at ? { at } : {});
    }
  };
  return { then: (ok, no) => walk(q => q).then(ok, no), saved: walk };
}
window.sbAll = sbAll;

// 系統回來的錯誤（英文、代碼）換成看得懂的一句話，原文只寫進 console。
// 認得的情況說原因和怎麼辦，認不得的就說「沒有成功，請再試一次」，不把英文原文丟給人看。
// 各頁自己認得的代碼（poll、wish、邀請碼…）先自己處理，剩下的才交給這裡。
const SB_ERR_RULES = [
  [/failed to fetch|load failed|networkerror|network ?error|fetch failed|failed to send a request|timed? ?out|err_(internet|network|connection)|dynamically imported module/i, "err.offline"],
  [/jwt|pgrst30[123]|refresh.?token|session (missing|not found)|auth session|not authenticated|unauthorized/i, "err.signin"],
  [/quota|resource_exhausted|insufficient credits|credit balance/i, "err.aiQuota"],
  [/api[ _]?key|permission_denied/i, "err.aiKey"],
  [/rate limit|too many requests|only request this after|over_(email|request)/i, "err.tooOften"],
  [/already (been )?registered|email_exists|user_already_exists/i, "err.emailUsed"],
  [/different from the old|same_password/i, "err.samePw"],
  [/weak_password|password should|password is/i, "err.weakPw"],
  [/email_address_(invalid|not_authorized)|(validate|invalid).*email|email.*invalid/i, "err.emailBad"],
  [/payload too large|maximum allowed size|entitytoolarge|too large/i, "err.tooBig"],
  [/row-level security|permission denied|not allowed|not a member|not an active member|only (the )?group|forbidden/i, "err.denied"],
  [/duplicate key|already exists|23505/i, "err.dup"],
  [/not found|no rows|pgrst116|23503/i, "err.gone"],
  [/overloaded|unavailable|service busy|bad gateway|gateway time/i, "err.busy"]
];
function sbErrText(err){
  if(err && err.sbText) return err.message;             // 我們自己寫好的句子
  const raw = [err && err.code, err && err.error_code, typeof err === "string" ? err : err && err.message].filter(Boolean).join(" ");
  const st = Number(err && (err.status || err.statusCode || (err.context && err.context.status))) || Number((/HTTP (\d{3})/.exec(raw) || [])[1]) || 0;
  console.warn("error shown to the user:", raw || err);
  if(/[\u3040-\u30ff\u4e00-\u9fff]/.test(raw)) return String(typeof err === "string" ? err : err.message);
  const rule = SB_ERR_RULES.find(r => r[0].test(raw));
  if(rule) return t(rule[1]);
  return t(st === 401 ? "err.signin" : st === 403 ? "err.denied" : st === 413 ? "err.tooBig" : st === 429 ? "err.tooOften" : st >= 500 ? "err.busy" : "err.plain");
}
window.sbErrText = sbErrText;

// 「讀不到」跟「真的沒有」要分開：讀不到就丟這種錯誤，各頁顯示「目前連不上」，不會導去加入群組、也不會登出
function sbUnreachable(err){
  const e = new Error((err && err.message) || "unreachable");
  e.sbUnreachable = true;
  return e;
}
window.sbUnreachable = sbUnreachable;

// opts.saved：只看這台裝置上次存的名單（不上網），沒有存過就回傳 null
async function loadGroupMembers(sb, currentUser, showLeftMembers, opts){
  let activeGroupId = null, failed = null;
  const COLS = "id,user_id,group_id,name,nickname,email,avatar_url,payment_accounts_visible,shown_currencies,left_at,account_deleted_at,merged_into,groups(name)";
  const askMembers = (gid) => {
    const q = sb.from("members").select(COLS).order("name");
    return gid ? q.eq("group_id", gid) : q;
  };
  const guess = currentUser ? sbLastGroup(currentUser.id) : null;
  if(opts && opts.saved){
    if(!guess || !window.sbNet) return null;
    // 存著的「目前的群組」要跟這個名單是同一組，餘額才會是這一組的
    const [kept, at] = await Promise.all([sbNet.peek(askMembers(guess)), sbNet.peek(sb.rpc("my_group_id"))]);
    if(!at || at.data !== guess) return null;
    return kept && Array.isArray(kept.data) && kept.data.length ? shape(kept.data.filter(m => !m.merged_into), guess) : null;
  }
  const early = guess ? sbSend(askMembers(guess)) : null;
  if(early) early.catch(() => {});
  if(currentUser){
    try {
      const { data: gid, error: gidError } = await sb.rpc("my_group_id");
      if(!gidError && gid) activeGroupId = gid;
      if(gidError) failed = gidError;
    } catch(e){ failed = e; }

    // 如果 my_group_id 沒抓到，從 members 表查出此 user_id 的第一筆啟用群組，
    // 順便把這次查到的結果存回去給下次用（不用等它回來，等了只是白白多卡
    // 一趟網路來回）。
    if(!activeGroupId){
      try {
        const { data: userMembers, error: userError } = await sb.from("members")
          .select("id,user_id,group_id,name,nickname,email,shown_currencies,left_at,account_deleted_at,groups(name)")
          .eq("user_id", currentUser.id)
          .is("left_at", null)
          .limit(1);
        failed = userError || null;   // 這次有問到，就以這次的答案為準
        if(userMembers && userMembers.length > 0){
          activeGroupId = userMembers[0].group_id;
          sb.rpc("set_active_group", { p_group_id: activeGroupId }).catch(()=>{});
        }
      } catch(e){ failed = e; }
    }
  }

  let MEMBERS = [];
  try {
    const { data, error } = await (early && activeGroupId === guess ? early : askMembers(activeGroupId));
    if(error){
      console.error("讀取群組成員失敗：", error);
      const { data: fallbackData, error: fallbackError } = await sb.from("members").select("id,user_id,group_id,name,nickname,email,avatar_url,payment_accounts_visible,shown_currencies,left_at,account_deleted_at,groups(name)").order("name");
      if(fallbackError) failed = fallbackError;
      MEMBERS = fallbackData || [];
    } else {
      MEMBERS = data || [];
    }
    // 被認領合併掉的「還沒註冊的成員」：帳都搬走了，不用再出現在任何清單
    MEMBERS = MEMBERS.filter(m => !m.merged_into);
  } catch(e){
    console.error("讀取 members 異常：", e);
    failed = e;
    MEMBERS = [];
  }
  if(failed && currentUser && !MEMBERS.some(m => m.user_id === currentUser.id)) throw sbUnreachable(failed);
  return shape(MEMBERS, activeGroupId);

  // 名單整理成各頁要用的樣子（上次存的和剛讀到的走同一段）
  function shape(MEMBERS, activeGroupId){
  MEMBERS.forEach(m=>{
    if(m.avatar_url){
      localStorage.setItem("sb_avatar_" + m.id, m.avatar_url);
      if(m.user_id) localStorage.setItem("sb_avatar_" + m.user_id, m.avatar_url);
    } else {
      localStorage.removeItem("sb_avatar_" + m.id);
      if(m.user_id) localStorage.removeItem("sb_avatar_" + m.user_id);
    }
    m.accountName = m.name; // 保留帳號原始姓名（不含暱稱/標籤），設定頁「姓名」欄位要用
    if(m.nickname) m.name = m.nickname; // 這個群組如果有另外設定暱稱，畫面上一律優先顯示暱稱
    // 退出/銷毀的「(退出)」「(銷毀)」後綴現在由資料庫 trigger 直接寫進 nickname，
    // 這裡不用再疊加一次，不然會變成「(銷毀) (銷毀)」。
  });

  const memberById = {};
  MEMBERS.forEach(m => memberById[m.id] = m.name);
  const myMember = currentUser
    ? (MEMBERS.find(m => m.user_id === currentUser.id && !m.left_at) || MEMBERS.find(m => m.user_id === currentUser.id))
    : null;
  const memberRows = showLeftMembers ? MEMBERS : MEMBERS.filter(m => !m.left_at);
  if(currentUser && myMember && myMember.group_id === activeGroupId) sbRememberGroup(currentUser.id, activeGroupId);

  // 舊帳號的頭貼還是存整張圖片的 Base64 文字（v680 以前的做法，塞在
  // avatar_url 欄位裡，每次抓成員清單都要整包一起傳）——這裡偷偷在背景
  // 把它搬去 Storage，只存一個網址回去，不擋畫面渲染，也不用另外跑一次
  // 遷移指令碼：每個人下次登入自己就會被治好，失敗也沒關係，下次登入
  // 再試一次就好。
  if(myMember && myMember.avatar_url && myMember.avatar_url.startsWith("data:") && currentUser){
    if(!(opts && opts.saved)) migrateLegacyBase64Avatar(sb, currentUser, myMember).catch(()=>{});
  }

  return { MEMBERS, memberById, myMember, memberRows };
  }
}

async function migrateLegacyBase64Avatar(sb, currentUser, myMember){
  const blob = await (await fetch(myMember.avatar_url)).blob();
  const path = `${currentUser.id}/avatar.jpg`;
  const { error: uploadErr } = await sb.storage.from("avatars").upload(path, blob, {
    contentType: "image/jpeg",
    upsert: true
  });
  if(uploadErr) throw uploadErr;
  const { data: pub } = sb.storage.from("avatars").getPublicUrl(path);
  const avatarUrl = pub.publicUrl + "?t=" + Date.now();

  const { error: memberErr } = await sb.from("members").update({ avatar_url: avatarUrl }).eq("user_id", currentUser.id);
  if(memberErr) throw memberErr;
  sb.auth.updateUser({ data: { avatar_url: avatarUrl } }).catch(()=>{});

  myMember.avatar_url = avatarUrl;
  localStorage.setItem("sb_avatar_" + myMember.id, avatarUrl);
  if(myMember.user_id) localStorage.setItem("sb_avatar_" + myMember.user_id, avatarUrl);
  localStorage.setItem("sb_my_avatar", avatarUrl);
}

// ---------- 全站統一的自訂下拉選單：外觀跟債務趨勢圖的日/週/月/年選單一致。
// 把真正的 <select> 包一層視覺隱藏起來當資料來源，.value/innerHTML/dataset
// 這些既有邏輯完全不用改；每次選項或值有變動，呼叫 enhanceSelect(選到的
// select) 讓畫面上顯示的按鈕/選單重新同步一次即可（第一次呼叫時才會真的
// 建立包裝）。----------
// 類別下拉：選項前面放該類別的線條圖示（其他下拉維持純文字）
function ddOptionHTML(selectEl, o){
  const meta = (typeof CATEGORY_MAP !== "undefined" && /categor/i.test(selectEl.id || "")) ? CATEGORY_MAP[o.value] : null;
  return (meta && meta.icon ? meta.icon : "") + escapeHtml(o.textContent);
}

// 讓某個元素的屬性被程式設定時，順便叫一個函式（原本的行為不變）
function sbHookSetter(el, proto, prop, after){
  const d = Object.getOwnPropertyDescriptor(proto, prop);
  if(!d || !d.set) return;
  Object.defineProperty(el, prop, { configurable: true, enumerable: d.enumerable, get(){ return d.get.call(this); }, set(v){ d.set.call(this, v); after(); } });
}
// 同一時間只開一個下拉；點外面就全部收起來（全站一個監聽，不是每個選單各掛一個）
function sbCloseOtherDropdowns(keep){
  document.querySelectorAll(".dd-select").forEach(w => { if(w !== keep && w._ddClose) w._ddClose(); });
}
document.addEventListener("click", (e) => {
  document.querySelectorAll(".dd-menu:not(.hidden)").forEach(m => { const w = m.parentNode; if(w && !w.contains(e.target) && w._ddClose) w._ddClose(); });
});

function enhanceSelect(selectEl){
  if(!selectEl) return;
  if(!selectEl._ddSync){
    const wrap = document.createElement("div");
    wrap.className = "dd-select";
    selectEl.parentNode.insertBefore(wrap, selectEl);
    wrap.appendChild(selectEl);
    selectEl.tabIndex = -1; // 視覺隱藏的原生 select 不該再佔用 Tab 鍵順序，交給下面的 .dd-btn
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dd-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.innerHTML = '<span class="dd-btn-text"></span><span class="dd-caret">▾</span>';
    const textEl = btn.querySelector(".dd-btn-text");
    const menu = document.createElement("div");
    menu.className = "dd-menu hidden";
    wrap.appendChild(btn);
    wrap.appendChild(menu);

    const closeMenu = () => { menu.classList.add("hidden"); btn.classList.remove("open"); };
    const openMenu = () => { menu.classList.remove("hidden"); btn.classList.add("open"); };
    btn.addEventListener("click", (e)=>{
      e.stopPropagation();
      if(selectEl.disabled) return;
      if(menu.classList.contains("hidden")){ sbCloseOtherDropdowns(wrap); openMenu(); } else closeMenu();
    });
    wrap._ddClose = closeMenu;
    // v1052：程式直接改 .value / .selectedIndex、或換掉選項（innerHTML、appendChild）時，
    // 按鈕上的字自己跟著更新，不用每個地方都記得再叫一次 enhanceSelect()
    let ddQueued = false;
    const ddLater = () => { if(ddQueued) return; ddQueued = true; queueMicrotask(() => { ddQueued = false; if(selectEl._ddSync) selectEl._ddSync(); }); };
    sbHookSetter(selectEl, HTMLSelectElement.prototype, "value", ddLater);
    sbHookSetter(selectEl, HTMLSelectElement.prototype, "selectedIndex", ddLater);
    new MutationObserver(ddLater).observe(selectEl, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });

    selectEl._ddSync = function(){
      menu.innerHTML = "";
      Array.from(selectEl.options).forEach((o, i)=>{
        const optBtn = document.createElement("button");
        optBtn.type = "button";
        optBtn.className = "dd-option" + (o.selected ? " active" : "");
        optBtn.innerHTML = ddOptionHTML(selectEl, o);
        optBtn.disabled = o.disabled;
        optBtn.addEventListener("click", ()=>{
          selectEl.selectedIndex = i;
          closeMenu();
          selectEl._ddSync();
          selectEl.dispatchEvent(new Event("change", { bubbles:true }));
        });
        menu.appendChild(optBtn);
      });
      const cur = selectEl.selectedOptions[0];
      textEl.innerHTML = cur ? ddOptionHTML(selectEl, cur) : "";
      // 讀螢幕的人聽得到這是哪個欄位：「誰還錢：你」
      const lb = selectEl.getAttribute("aria-labelledby");
      const name = selectEl.getAttribute("aria-label") || (lb && document.getElementById(lb) ? document.getElementById(lb).textContent.trim() : "") || (selectEl.labels && selectEl.labels[0] ? selectEl.labels[0].textContent.trim() : "");
      if(name) btn.setAttribute("aria-label", name + "：" + (cur ? cur.textContent.trim() : ""));
      btn.classList.toggle("disabled", !!selectEl.disabled);
      closeMenu();
    };
  }
  selectEl._ddSync();
}

// ---------- 日期／時間選擇器（v1052）：全站的 <input type="date|time"> 都換成自己畫的 ----------
// 跟 enhanceSelect 一樣：真正的 <input> 留著當資料來源（.value、required、表單送出都照舊），
// 視覺上藏起來，旁邊放一顆按鈕；點了跳出月曆（日期）或時、分兩欄（時間）。
// 程式直接改 input.value 時按鈕上的字會自己更新。不想換的欄位加 data-native。
// 投票頁沒載 currencies.js（sbIcon 在那裡），圖示自己畫
const sbDpIco = (n) => '<span class="sb-ico" style="--ico:var(--ico-' + n + ')" aria-hidden="true"></span>';
const SB_DP = { pop: null, scrim: null, input: null, btn: null, view: null, onKey: null };
function sbDpLang(){
  const l = (typeof currentLang !== "undefined" && currentLang) || document.documentElement.lang || "zh-Hant";
  return l === "zh-Hant" ? "zh-TW" : l;
}
function sbDpParse(s){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
function sbDpIso(d){ return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
// 整個 App 的日期都這樣寫：12/30（週三）；不是今年的才寫年份 2025/12/30（週二）。
// how：不給＝日期和星期；"short"＝句子裡只寫 12/30；"noYear"＝年份別處已經寫了
function sbDay(v, how){
  const d = sbDpParse(String(v || "").slice(0, 10));
  if(!d) return String(v || "");
  const o = { month: "numeric", day: "numeric" };
  if(how !== "short") o.weekday = "short";
  if(how !== "noYear" && d.getFullYear() !== new Date().getFullYear()) o.year = "numeric";
  return new Intl.DateTimeFormat(sbDpLang(), o).format(d);
}
window.sbDay = sbDay;
// 日期後面接時間：12/30（週三）18:00。全形括號後面不用再空一格
function sbDayTime(v, time){
  const d = sbDay(v);
  return !time ? d : d + (/）$/.test(d) ? "" : " ") + time;
}
window.sbDayTime = sbDayTime;
function sbDpLabel(input){
  return input.type === "time" ? (input.value || "").slice(0, 5) : sbDay(input.value);
}
function sbDpName(input){
  const lab = (input.labels && input.labels[0]) ? input.labels[0].textContent.trim() : "";
  return input.getAttribute("aria-label") || lab || "";
}
function sbDpSync(input){
  const btn = input._dpBtn;
  if(!btn) return;
  const txt = sbDpLabel(input);
  btn.querySelector(".dp-text").textContent = txt || (input.placeholder || t(input.type === "time" ? "dp.pickTime" : "dp.pick"));
  btn.classList.toggle("is-empty", !txt);
  btn.disabled = !!input.disabled;
  const name = sbDpName(input);
  btn.setAttribute("aria-label", (name ? name + "：" : "") + (txt || t(input.type === "time" ? "dp.pickTime" : "dp.pick")));
}
function sbEnhanceDate(input){
  if(!input || input._dpBtn || input.hasAttribute("data-native") || !input.parentNode) return;
  const wrap = document.createElement("span");
  wrap.className = "dp-wrap";
  input.parentNode.insertBefore(wrap, input);
  wrap.appendChild(input);
  input.classList.add("dp-native");
  input.tabIndex = -1;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dp-btn";
  btn.setAttribute("aria-haspopup", "dialog");
  btn.innerHTML = `<span class="dp-ico" aria-hidden="true">${sbDpIco(input.type === "time" ? "clock" : "calendar")}</span><span class="dp-text"></span>`;
  wrap.appendChild(btn);
  input._dpBtn = btn;
  btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if(SB_DP.input === input) sbDpClose(); else sbDpOpen(input); });
  // 點欄位名稱（<label for>）會點到藏起來的 input：一樣打開
  input.addEventListener("click", (e) => { e.preventDefault(); if(SB_DP.input !== input) sbDpOpen(input); });
  input.addEventListener("focus", () => btn.focus());
  input.addEventListener("invalid", () => { btn.classList.add("is-invalid"); });
  ["input", "change"].forEach(ev => input.addEventListener(ev, () => { btn.classList.remove("is-invalid"); sbDpSync(input); }));
  let q = false;
  const later = () => { if(q) return; q = true; queueMicrotask(() => { q = false; sbDpSync(input); }); };
  sbHookSetter(input, HTMLInputElement.prototype, "value", later);
  new MutationObserver(later).observe(input, { attributes: true, attributeFilter: ["disabled", "min", "max", "required", "placeholder", "aria-label"] });
  sbDpSync(input);
}
window.sbEnhanceDate = sbEnhanceDate;

function sbDpSet(input, v){
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  d.set.call(input, v);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
  sbDpSync(input);
}
function sbDpClose(refocus){
  const { pop, scrim, input, onKey } = SB_DP;
  if(!pop) return;
  pop.remove();
  if(scrim) scrim.remove();
  document.removeEventListener("keydown", onKey, true);
  document.removeEventListener("pointerdown", SB_DP.onDown, true);
  window.removeEventListener("resize", SB_DP.onResize);
  window.removeEventListener("scroll", SB_DP.onScroll, true);
  if(input && input._dpBtn) input._dpBtn.setAttribute("aria-expanded", "false");
  Object.assign(SB_DP, { pop: null, scrim: null, input: null, view: null });
  if(refocus && input && input._dpBtn) input._dpBtn.focus({ preventScroll: true });
}
function sbDpOpen(input){
  sbDpClose();
  if(input.disabled) return;
  const btn = input._dpBtn;
  const sheet = window.matchMedia("(max-width: 599px)").matches;
  const host = btn.closest("dialog[open]") || document.body;   // 在對話框裡要放進對話框，不然會被它蓋住、點不到
  const pop = document.createElement("div");
  pop.className = "dp-pop" + (sheet ? " is-sheet" : "");
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", sbDpName(input) || t(input.type === "time" ? "dp.pickTime" : "dp.pick"));
  if(sheet){
    const scrim = document.createElement("div");
    scrim.className = "dp-scrim";
    host.appendChild(scrim);
    SB_DP.scrim = scrim;
  }
  host.appendChild(pop);
  Object.assign(SB_DP, { pop, input, btn });
  btn.setAttribute("aria-expanded", "true");
  if(input.type === "time") sbDpRenderTime(); else {
    const cur = sbDpParse(input.value) || sbDpParse(input.min && new Date() < sbDpParse(input.min) ? input.min : "") || new Date();
    SB_DP.view = new Date(cur.getFullYear(), cur.getMonth(), 1);
    sbDpRenderCal(sbDpIso(cur));
  }
  sbDpPlace();
  SB_DP.onKey = (e) => {
    if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); sbDpClose(true); }
    else if(e.key === "Tab" && SB_DP.pop){
      const f = Array.from(SB_DP.pop.querySelectorAll("button:not(:disabled)")).filter(b => b.tabIndex !== -1);
      if(!f.length) return;
      if(e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
      else if(!e.shiftKey && document.activeElement === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
    }
  };
  SB_DP.onDown = (e) => { if(SB_DP.pop && !SB_DP.pop.contains(e.target) && !btn.contains(e.target)) sbDpClose(); };
  SB_DP.onResize = () => sbDpClose();
  SB_DP.onScroll = (e) => { if(SB_DP.pop && !SB_DP.pop.contains(e.target) && !sheet) sbDpPlace(); };
  document.addEventListener("keydown", SB_DP.onKey, true);
  document.addEventListener("pointerdown", SB_DP.onDown, true);
  window.addEventListener("resize", SB_DP.onResize);
  window.addEventListener("scroll", SB_DP.onScroll, true);
  // 照順序找：選好的那天 → 今天 → 這個月第一個能選的（querySelector 只看文件順序，所以一個一個試）
  const first = [".dp-day.is-sel", ".dp-day.is-today:not(:disabled)", ".dp-day:not(.is-out):not(:disabled)", ".dp-opt.is-sel", ".dp-opt"].map(q => pop.querySelector(q)).find(Boolean);
  if(first) first.focus({ preventScroll: true });
}
// 電腦：貼著按鈕下面（下面放不下就放上面）；手機：從底部滑出
function sbDpPlace(){
  const { pop, btn } = SB_DP;
  if(!pop || pop.classList.contains("is-sheet")) return;
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, g = 8;
  const left = Math.max(g, Math.min(innerWidth - w - g, r.left));
  const top = (r.bottom + g + h <= innerHeight - g || r.top - g - h < g) ? r.bottom + g : r.top - g - h;
  pop.style.left = left + "px";
  pop.style.top = Math.max(g, top) + "px";
}
function sbDpRenderCal(focusIso){
  const { pop, input, view } = SB_DP;
  const lang = sbDpLang();
  const min = sbDpParse(input.min), max = sbDpParse(input.max), sel = input.value, today = sbDpIso(new Date());
  const y = view.getFullYear(), m = view.getMonth();
  const title = new Intl.DateTimeFormat(lang, { year: "numeric", month: "long" }).format(view);
  const wkFmt = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  const heads = Array.from({ length: 7 }, (_, i) => `<span class="dp-wk" aria-hidden="true">${escapeHtml(wkFmt.format(new Date(2026, 1, 1 + i)))}</span>`).join("");   // 2026-02-01 是星期日
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  const full = new Intl.DateTimeFormat(lang, { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  let days = "";
  for(let i = 0; i < 42; i++){
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const iso = sbDpIso(d);
    const out = d.getMonth() !== m;
    const off = (min && d < min) || (max && d > max);
    days += `<button type="button" class="dp-day${out ? " is-out" : ""}${iso === sel ? " is-sel" : ""}${iso === today ? " is-today" : ""}" data-iso="${iso}" tabindex="${iso === focusIso ? 0 : -1}"${off ? " disabled" : ""} aria-label="${escapeHtml(full.format(d))}"${iso === sel ? ' aria-pressed="true"' : ""}${iso === today ? ' aria-current="date"' : ""}>${d.getDate()}</button>`;
  }
  const prevOff = min && new Date(y, m, 0) < min, nextOff = max && new Date(y, m + 1, 1) > max;
  const todayOff = (min && sbDpParse(today) < min) || (max && sbDpParse(today) > max);
  pop.innerHTML = `
    <div class="dp-head">
      <button type="button" class="dp-nav" data-dp="prev" aria-label="${escapeHtml(t("dp.prevMonth"))}"${prevOff ? " disabled" : ""}>${sbDpIco("chevron")}</button>
      <b class="dp-title" aria-live="polite">${escapeHtml(title)}</b>
      <button type="button" class="dp-nav dp-next" data-dp="next" aria-label="${escapeHtml(t("dp.nextMonth"))}"${nextOff ? " disabled" : ""}>${sbDpIco("chevron")}</button>
    </div>
    <div class="dp-grid">${heads}${days}</div>
    <div class="dp-foot">
      ${input.required ? "" : `<button type="button" class="dp-link" data-dp="clear">${escapeHtml(t("dp.clear"))}</button>`}
      <button type="button" class="dp-link dp-today" data-dp="today"${todayOff ? " disabled" : ""}>${escapeHtml(t("dp.today"))}</button>
    </div>`;
  pop.onclick = (e) => {
    const b = e.target.closest("button");
    if(!b || b.disabled) return;
    if(b.dataset.iso){ sbDpSet(input, b.dataset.iso); sbDpClose(true); return; }
    const a = b.dataset.dp;
    if(a === "prev" || a === "next"){
      SB_DP.view = new Date(y, m + (a === "next" ? 1 : -1), 1);
      sbDpRenderCal(sbDpIso(SB_DP.view));
      const nb = SB_DP.pop.querySelector(`[data-dp="${a}"]`);
      const target = nb && !nb.disabled ? nb : SB_DP.pop.querySelector(".dp-day:not(:disabled)");
      if(target) target.focus();
    } else if(a === "today"){ sbDpSet(input, today); sbDpClose(true); }
    else if(a === "clear"){ sbDpSet(input, ""); sbDpClose(true); }
  };
  pop.onkeydown = (e) => {
    const b = e.target.closest(".dp-day");
    if(!b) return;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    const d = sbDpParse(b.dataset.iso);
    let nd = null;
    if(step) nd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + step);
    else if(e.key === "PageUp" || e.key === "PageDown") nd = new Date(d.getFullYear(), d.getMonth() + (e.key === "PageDown" ? 1 : -1), d.getDate());
    else if(e.key === "Home") nd = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
    else if(e.key === "End") nd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6 - d.getDay());
    if(!nd) return;
    e.preventDefault();
    const iso = sbDpIso(nd);
    const there = SB_DP.pop.querySelector(`.dp-day[data-iso="${iso}"]:not(.is-out)`);
    if(!there){ SB_DP.view = new Date(nd.getFullYear(), nd.getMonth(), 1); sbDpRenderCal(iso); }
    const f = SB_DP.pop.querySelector(`.dp-day[data-iso="${iso}"]`);
    if(f){ SB_DP.pop.querySelectorAll(".dp-day").forEach(x => x.tabIndex = -1); f.tabIndex = 0; f.focus(); }
  };
}
// 時間：左邊「時」、右邊「分」（分以 5 分鐘一格；原本的值不在格子上也會列出來）
function sbDpRenderTime(){
  const { pop, input } = SB_DP;
  const [hh, mm] = (input.value || "").split(":");
  const mins = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
  if(mm && !mins.includes(mm)) mins.push(mm), mins.sort();
  const col = (kind, list, cur, label) => `<div class="dp-col" role="listbox" aria-label="${escapeHtml(label)}">${list.map(v => `<button type="button" class="dp-opt${v === cur ? " is-sel" : ""}" role="option" aria-selected="${v === cur}" data-${kind}="${v}">${v}</button>`).join("")}</div>`;
  pop.innerHTML = `
    <div class="dp-head"><b class="dp-title">${escapeHtml(input.value ? input.value.slice(0, 5) : t("dp.pickTime"))}</b></div>
    <div class="dp-time">${col("h", Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0")), hh, t("dp.hour"))}${col("m", mins, mm, t("dp.minute"))}</div>
    <div class="dp-foot">${input.required ? "" : `<button type="button" class="dp-link" data-dp="clear">${escapeHtml(t("dp.clear"))}</button>`}<button type="button" class="dp-link dp-today" data-dp="done">${escapeHtml(t("dp.done"))}</button></div>`;
  pop.querySelectorAll(".dp-col").forEach(c => { const s = c.querySelector(".is-sel"); if(s) c.scrollTop = s.offsetTop - c.clientHeight / 2 + s.offsetHeight / 2; });
  pop.onclick = (e) => {
    const b = e.target.closest("button");
    if(!b) return;
    const [h0, m0] = (input.value || "").split(":");
    if(b.dataset.h){ sbDpSet(input, b.dataset.h + ":" + (m0 || "00")); sbDpRenderTime(); const f = SB_DP.pop.querySelector(`[data-h="${b.dataset.h}"]`); if(f) f.focus(); }
    else if(b.dataset.m){ sbDpSet(input, (h0 || "12") + ":" + b.dataset.m); sbDpClose(true); }
    else if(b.dataset.dp === "clear"){ sbDpSet(input, ""); sbDpClose(true); }
    else if(b.dataset.dp === "done") sbDpClose(true);
  };
  pop.onkeydown = (e) => {
    const b = e.target.closest(".dp-opt");
    if(!b || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const n = e.key === "ArrowDown" ? b.nextElementSibling : b.previousElementSibling;
    if(n) n.focus();
  };
}

// 頁面上所有的下拉和日期／時間欄位（包括之後才畫出來的）都自動換成自己畫的樣子
function sbEnhanceAllFields(){
  document.querySelectorAll("select:not([multiple]):not([data-native])").forEach(s => { if(!s._ddSync && s.parentNode) enhanceSelect(s); });
  document.querySelectorAll("input[type=date]:not([data-native]), input[type=time]:not([data-native])").forEach(sbEnhanceDate);
}
(function(){
  let queued = false;
  const run = () => { queued = false; sbEnhanceAllFields(); };
  const start = () => {
    run();
    new MutationObserver(() => { if(!queued){ queued = true; requestAnimationFrame(run); } }).observe(document.body, { childList: true, subtree: true });
  };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

// ---------- 帳務更動的即時通知小提示卡，跟 app.js 的即時同步共用同一套
// 元件；settings.html 也拿來當切換/建立/加入群組成功的明顯回饋。
// actionLabel/actionFn 是選填的操作按鈕（例如刪除紀錄後的「復原」），
// 按下去會取消自動消失的倒數、立刻關掉 toast 並執行 actionFn。----------
function showToast(title, body, actionLabel, actionFn){
  let container = document.getElementById("sbToastContainer");
  if(!container){
    container = document.createElement("div");
    container.id = "sbToastContainer";
    container.className = "sb-toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = "sb-toast";
  const textEl = document.createElement("div");
  textEl.className = "sb-toast-text";
  textEl.innerHTML = body ? `<b>${escapeHtml(title)}</b><span>${escapeHtml(body)}</span>` : `<b>${escapeHtml(title)}</b>`;
  toast.appendChild(textEl);

  let autoDismissTimer = null;
  let countdownTimer = null;

  const dismiss = () => {
    if(autoDismissTimer) clearTimeout(autoDismissTimer);
    if(countdownTimer) clearInterval(countdownTimer);
    toast.classList.add("sb-toast-out");
    setTimeout(()=> toast.remove(), 250);
  };

  if(actionLabel && actionFn){
    let remaining = 5;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sb-toast-action";
    btn.textContent = `${actionLabel} (${remaining}s)`;
    btn.addEventListener("click", ()=>{
      dismiss();
      actionFn();
    });
    toast.appendChild(btn);

    const progress = document.createElement("div");
    progress.className = "sb-toast-progress";
    toast.appendChild(progress);

    countdownTimer = setInterval(()=>{
      remaining--;
      if(remaining > 0){
        btn.textContent = `${actionLabel} (${remaining}s)`;
      } else {
        clearInterval(countdownTimer);
      }
    }, 1000);
  }

  container.appendChild(toast);
  autoDismissTimer = setTimeout(dismiss, actionLabel ? 5000 : 4000);
}

// ============================================================
// 全站頭貼點擊 → 直接開啟成員個人資料彈窗 (Avatar Click → Member Profile Modal)
// 原本這裡是先跳一張 2.6 秒後自動消失的懸浮小卡片、要再點一次小卡片才會
// 打開完整資料彈窗，使用者反映多這一層沒必要，改成點一下頭像就直接開
// 完整彈窗。
// ============================================================
(function initAvatarProfileClick(){
  document.addEventListener("click", (e)=>{
    // 設定頁面與設定相關彈窗/編輯元件（大頭貼裁切/上傳等）不觸發
    if(location.pathname.endsWith("settings.html") ||
       location.href.includes("settings.html") ||
       e.target.closest(".settings-card, #avatarCropModal, .avatar-crop-modal, .avatar-preview-wrap, .avatar-editor-modal, .profile-avatar-wrap, .member-manage-pill, .member-manage-row, .settings-section")){
      return;
    }

    // 嚴格排除所有類別相關與圖表元素
    if(e.target.closest(".cat-bar-row, .donut-slice, .donut-legend-item, .exp-cat-badge, .exp-cat-chip, .category-detail-modal-title, #catModalTitleWrap, .cat-modal-icon, .donut-center-info, .donut-svg-wrap, #donutScopeTabs, .exp-cat-dot")) return;

    const avatar = e.target.closest(".sb-avatar, .cat-exp-avatar-bubble, .mem-avatar, .avatar-wrap");
    if(!avatar) return;

    // 分攤人勾選、共同品項自付人勾選、多選篩選下拉選單裡的頭像維持原本
    // 「點了切換勾選/篩選」的行為，不搶走點擊去開個人資料彈窗。
    if(e.target.closest("label.check-pill, .sb-ms-item")) return;

    const memberId = avatar.dataset.memberId || "";
    if(memberId && typeof window.showMemberProfileModal === "function"){
      window.showMemberProfileModal(memberId);
    }
  }, { passive: true });
})();

// ============================================================
// 👤 成員個人資料彈窗（點浮動小卡片本身觸發，見上面 initFloatingAvatarTooltip）
// 不用另外寫一套 initXXX(deps) 在每個頁面手動呼叫初始化——直接讀
// window.cachedExpenses/cachedRepayments/allGroupExpenses/allGroupRepayments/
// memberRows/myMember 這些頁面本來就會設定好的全域變數，跟其他共用函式
// 自己讀取全域變數的既有寫法一致。currency.html、summary.html 只要各自
// 有 #memberProfileModal 這個彈窗骨架就會動，不用額外接線。
// ============================================================
async function showMemberProfileModal(memberId){
  const modal = document.getElementById("memberProfileModal");
  if(!modal || !memberId) return;

  const myMember = window.myMember;
  // 首頁本來就有全部幣別的資料；幣別頁只抓自己那個幣別，這裡要跨幣別總額就自己抓一份（超過 20 秒就重抓）
  const stale = window.__sbAllGroupAt && Date.now() - window.__sbAllGroupAt > 20000;
  if(myMember && myMember.group_id && (!window.allGroupExpenses || !window.allGroupExpenses.length || stale)){
    try {
      const sb = window.sb;
      const [allExpRes, allRepRes] = await Promise.all([
        sbAll(() => sb.from("expenses").select("*").eq("group_id", myMember.group_id).order("created_at", { ascending:false })),
        sbAll(() => sb.from("repayments").select("*").eq("group_id", myMember.group_id).order("created_at", { ascending:false }))
      ]);
      if(allExpRes.data) window.allGroupExpenses = allExpRes.data;
      if(allExpRes.data) window.__sbAllGroupAt = Date.now();
      if(allRepRes.data) window.allGroupRepayments = allRepRes.data;
    } catch(e){}
  }

  const expenses = window.allGroupExpenses || window.cachedExpenses || [];
  const repayments = window.allGroupRepayments || window.cachedRepayments || [];
  const memberRows = window.memberRows || [];
  const member = memberRows.find(m => m.id === memberId) || { id: memberId, name: memberId };

  const avatarWrap = document.getElementById("memberProfileAvatarWrap");
  if(avatarWrap) avatarWrap.innerHTML = window.renderAvatarHTML ? window.renderAvatarHTML(member, "avatar-xl") : "";

  const nameEl = document.getElementById("memberProfileName");
  if(nameEl) nameEl.textContent = member.name || "?";

  const balanceEl = document.getElementById("memberProfileBalance");
  if(balanceEl && typeof window.computeMemberNetBalanceTWD === "function"){
    const netTWD = window.computeMemberNetBalanceTWD(memberId, expenses, repayments);
    const cls = netTWD > 0.5 ? "pos" : netTWD < -0.5 ? "neg" : "zero";
    const label = netTWD > 0.5 ? t("shared.owedAmountTWD", {amount: "NT$" + Math.round(netTWD).toLocaleString()})
      : netTWD < -0.5 ? t("shared.oweAmountTWD", {amount: "NT$" + Math.round(Math.abs(netTWD)).toLocaleString()})
      : t("summary.settledCheer");
    balanceEl.textContent = label;
    balanceEl.className = "member-profile-balance " + cls;
  }

  // 跟「我」的關係：只有在看別人的資料卡時才顯示（自己不會欠自己），
  // 逐幣別分開列出、不跨幣別合併，才看得出來是哪個幣別區欠的。
  const relationEl = document.getElementById("memberProfileRelation");
  if(relationEl){
    const viewerId = window.myMember && window.myMember.id;
    if(viewerId && viewerId !== memberId && typeof window.computePairNetBalanceByCurrency === "function"){
      const byCurrency = window.computePairNetBalanceByCurrency(viewerId, memberId, expenses, repayments);
      const allCurrencies = (typeof CURRENCIES !== "undefined" && CURRENCIES) || [];
      const rows = [];
      Object.keys(byCurrency).forEach(cur => {
        const curObj = allCurrencies.find(c => c.code === cur);
        const sym = curObj ? curObj.symbol : cur;
        const curLabel = curObj ? curObj.label : cur;
        const round = v => window.roundToCurrency ? window.roundToCurrency(v, cur) : v;
        const owesYou = round(byCurrency[cur].owesYou);
        const youOwe = round(byCurrency[cur].youOwe);
        // 一般情況下同一個幣別只會有一個方向非零；但跟「逐筆債務表」一樣，
        // 兩個方向同時有欠款時不自動互相沖銷合併，各自誠實列一行。
        if(owesYou > 0.5){
          const amtText = window.formatAmt ? window.formatAmt(owesYou) : Math.round(owesYou);
          rows.push(`<div class="member-profile-relation-row pos"><span class="member-profile-relation-currency-tag">${escapeHtml(curLabel)}</span>${t("shared.owesYouSuffix", {amount: sym+amtText})}</div>`);
        }
        if(youOwe > 0.5){
          const amtText = window.formatAmt ? window.formatAmt(youOwe) : Math.round(youOwe);
          rows.push(`<div class="member-profile-relation-row neg"><span class="member-profile-relation-currency-tag">${escapeHtml(curLabel)}</span>${t("shared.youOweSuffix", {amount: sym+amtText})}</div>`);
        }
      });
      relationEl.innerHTML = rows.length ? rows.join("") : `<div class="member-profile-relation-row zero">${t("shared.noMutualDebt")}</div>`;
      relationEl.classList.remove("hidden");
    } else {
      relationEl.classList.add("hidden");
    }
  }

  const paymentInfoEl = document.getElementById("memberProfilePaymentInfo");
  if(paymentInfoEl){
    // 收款帳戶已改存在 Supabase Vault，member 物件上不會再直接帶明碼的
    // payment_accounts 了，這裡開彈窗當下才呼叫 RPC 現查現解密——RPC
    // 內部自己會重新檢查「顯示開關有沒有開」「呼叫者跟目標是不是同一個
    // 還在的群組成員」，不符合就回傳空陣列，前端不用再自己判斷一次。
    paymentInfoEl.classList.add("hidden");
    paymentInfoEl.innerHTML = "";
    let accounts = [];
    try {
      const sbClient = window.sb;
      if(sbClient){
        const { data, error } = await sbClient.rpc("get_member_payment_accounts", { p_member_id: memberId });
        if(error) console.error("讀取收款帳戶失敗：", error);
        else accounts = Array.isArray(data) ? data.filter(a => a && (a.bankName || a.account)) : [];
      }
    } catch(e){ console.error("讀取收款帳戶異常：", e); }
    if(accounts.length){
      paymentInfoEl.innerHTML = `<span class="member-profile-payment-label">${t("shared.paymentAccountsLabel")}</span>` +
        accounts.map((acc, idx) => {
          const label = window.formatBankLabel ? window.formatBankLabel(acc.bankCode, acc.bankName) : (acc.bankName || "");
          const valueText = acc.account ? `${label} ${acc.account}` : label;
          const copyBtn = acc.account ? `<button type="button" class="member-profile-payment-copy" data-account="${escapeHtml(acc.account)}" title="${t("shared.copyAccountTitle")}"><span class="sb-ico" style="--ico:var(--ico-list)" aria-hidden="true"></span></button>` : "";
          return `
          <div class="member-profile-payment-row">
            <span class="member-profile-payment-index">${idx + 1}</span>
            <span class="member-profile-payment-value">${escapeHtml(valueText)}</span>
            ${copyBtn}
          </div>
        `;
        }).join("");
      paymentInfoEl.classList.remove("hidden");
      paymentInfoEl.querySelectorAll(".member-profile-payment-copy").forEach(btn => {
        btn.addEventListener("click", async ()=>{
          const num = btn.dataset.account;
          if(!num) return;
          try {
            await navigator.clipboard.writeText(num);
            btn.textContent = "✓";
            setTimeout(()=>{ btn.innerHTML = sbIcon("list"); }, 1200);
          } catch(e){}
        });
      });
    } else {
      paymentInfoEl.classList.add("hidden");
    }
  }

  modal.classList.remove("hidden");
  modal.classList.add("show");

  const closeBtn = document.getElementById("memberProfileCloseBtn");
  if(closeBtn){
    closeBtn.onclick = ()=>{
      modal.classList.remove("show");
      setTimeout(()=> modal.classList.add("hidden"), 200);
    };
  }
  modal.onclick = (e)=>{
    if(e.target === modal){
      modal.classList.remove("show");
      setTimeout(()=> modal.classList.add("hidden"), 200);
    }
  };
}
window.showMemberProfileModal = showMemberProfileModal;

// ============================================================
// App 已安裝、正在執行時，掃到邀請 QR code（App Links 驗證通過後系統會
// 直接把 https://.../splitbill/index.html?join=代碼 這個網址交給 App，
// 不會另外開系統瀏覽器）——不管使用者這時候人在 index/settings/summary/
// currency 哪一頁，都先把邀請碼存起來；如果已經登入，直接導去設定頁的
// 「用邀請碼加入」，讓使用者接著完成；還沒登入的話不用多做什麼，登入完成
// 後既有流程（showGroupChoiceScreen）本來就會自己讀出這個值來用。
// ============================================================
(function(){
  if(typeof window.Capacitor === "undefined" || !window.Capacitor.Plugins || !window.Capacitor.Plugins.App) return;
  window.Capacitor.Plugins.App.addListener("appUrlOpen", (event)=>{
    if(!event || !event.url) return;
    let joinCode = "";
    try{ joinCode = new URL(event.url).searchParams.get("join") || ""; }catch(e){}
    if(!joinCode) return;
    localStorage.setItem("splitbill-pending-invite-code", joinCode);
    if(window.currentUser){
      location.href = "settings.html";
    }
  });
})();

// ============================================================
// 🔔 站內通知夾：取代原本要靠瀏覽器/系統推播權限才會動的通知機制。
// ============================================================
// Capacitor（原生 App）用 Google Firebase、網頁版用 Supabase 各自
// 要另外處理推播權限，使用者常常沒開，通知等於白做——改成新增支出/
// 還款、催款提醒都直接寫進 notifications 這張表，不管有沒有開任何
// 系統權限都看得到。三個頁面（summary/currency/settings）登入後都呼叫
// initNotificationBell(sb, myMember)，把小鈴鐺按鈕跟未讀數字掛到頁面
// 上原本 topbar-actions 裡的 #notificationBellContainer。
// ============================================================
async function initNotificationBell(sb, myMember){
  const container = document.getElementById("notificationBellContainer");
  if(!container || !myMember) return;
  // 同一頁只裝一次：之後再呼叫（例如自動記了固定支出）只更新未讀數字，
  // 不要重畫鈴鐺、更不要再開一條即時連線（以前會越開越多條）
  if(window.__sbBell && window.__sbBell.memberId === myMember.id){ window.__sbBell.refresh(); return; }

  container.innerHTML = `
    <div class="notif-bell-wrap" id="notifBellWrap">
      <button type="button" class="icon-btn notif-bell-btn" id="notifBellBtn" title="${t("shared.notifLabel")}" aria-label="${t("shared.notifLabel")}">
        <span class="notif-badge hidden" id="notifBadge">0</span>
      </button>
    </div>
  `;
  // 通知清單是一般的彈出視窗（.calc-modal）：手機從底部滑上來、電腦置中，
  // 返回鍵／點旁邊／Esc 關閉都交給全站彈窗管理。掛在 body 底下，不受頁首的層疊影響。
  document.getElementById("notifModal")?.remove();
  const panel = document.createElement("div");
  panel.className = "calc-modal notif-modal";
  panel.id = "notifModal";
  panel.innerHTML = `
    <div class="calc-card card notif-card" role="dialog" aria-modal="true" aria-labelledby="notifModalTitle">
      <div class="calc-header notif-card-head">
        <span class="calc-header-name" id="notifModalTitle">${t("shared.notifLabel")}</span>
        <button type="button" class="link-btn" id="notifMarkAllReadBtn">${t("shared.markAllRead")}</button>
        <button type="button" class="link-btn notif-del-all" id="notifDeleteAllBtn">${t("shared.deleteAllNotif")}</button>
        <button type="button" class="calc-close" id="notifCloseBtn" aria-label="${t("common.close")}">✕</button>
      </div>
      <div class="notif-panel-list" id="notifPanelList"></div>
    </div>`;
  document.body.appendChild(panel);
  const isOpen = () => panel.classList.contains("show");

  const bellBtn = document.getElementById("notifBellBtn");
  const badge = document.getElementById("notifBadge");
  const listEl = document.getElementById("notifPanelList");
  const markAllBtn = document.getElementById("notifMarkAllReadBtn");
  const delAllBtn = document.getElementById("notifDeleteAllBtn");

  function notifTimeAgo(iso){
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if(mins < 1) return t("shared.justNow");
    if(mins < 60) return t("shared.minutesAgo", {mins});
    const hrs = Math.floor(mins / 60);
    if(hrs < 24) return t("shared.hoursAgo", {hrs});
    const days = Math.floor(hrs / 24);
    if(days < 7) return t("shared.daysAgo", {days});
    return sbDay(sbIsoDay(new Date(iso)), "short");
  }

  // 「看過」跟「已讀」分開：打開通知清單就算看過，鈴鐺紅點和首頁橫幅清掉；
  // 還沒點開的那幾則在清單裡照樣留著未讀的藍點。看過的時間記在這台裝置。
  const SEEN_KEY = "sb-notif-seen-" + myMember.id;
  const getSeen = () => { try{ return localStorage.getItem(SEEN_KEY) || ""; }catch(e){ return ""; } };
  const markSeen = () => { try{ localStorage.setItem(SEEN_KEY, new Date().toISOString()); }catch(e){} };

  // 角標算到的那幾則未讀的 id：別人刪通知的即時事件也會送到這裡（DELETE 沒辦法用 member_id 篩），
  // 只有刪到這幾則才需要重算，不然每個人刪通知，線上所有人都要重查一次
  let badgeIds = new Set();
  async function refreshBadge(){
    let q = sb.from("notifications")
      .select("id,type,title,body,params,created_at", { count: "exact" })
      .eq("member_id", myMember.id)
      .eq("is_read", false)
      .order("created_at", { ascending: false })
      .limit(100);
    const seen = getSeen();
    if(seen) q = q.gt("created_at", seen);
    const { data, count, error } = await q;
    if(error){
      // 故意不要把「查詢失敗」悄悄當成「0 則通知」處理掉——不然這張表
      // 建錯、RLS 設錯之類的真問題，畫面上永遠只會顯示正常的 0，完全
      // 看不出來哪裡壞了。
      console.error("讀取通知數量失敗：", error);
      return;
    }
    const units = splitbillNotifGroups(data || []);
    const n = (count || 0) > 100 ? count : units.length;   // 清單上合成一則的，角標也算一則
    badgeIds = new Set((data || []).map(x => x.id));
    if(badge){
      badge.textContent = n > 99 ? "99+" : String(n);
      badge.classList.toggle("hidden", n === 0);
    }
    // 🔢 加到主畫面的 App 圖示右上角也顯示未讀數（Badging API）。不會跳通知，
    // 只更新圖示上的數字；不支援的瀏覽器（iPhone 舊版、Capacitor 的 WebView）就什麼都不做。
    try {
      if(n && navigator.setAppBadge) navigator.setAppBadge(n).catch(()=>{});
      else if(!n && navigator.clearAppBadge) navigator.clearAppBadge().catch(()=>{});
    } catch(e){}
    renderUnreadAlert(n, units[0]);
    sbPlace.free("homeAlertSlot"); sbPlace.free("curAlertSlot");
  }

  // 首頁／幣別頁上方的未讀提示：直接顯示最新那一則的內容，後面標「還有幾則」。
  // 點一下捲回頂端、打開通知清單；沒有新的就整條拿掉。
  function renderUnreadAlert(n, latest){
    const balance = document.getElementById("myBalance");
    const slot = document.getElementById("homeAlertSlot") || document.getElementById("curAlertSlot"); // 首頁／幣別頁專門留的位置
    if(!balance && !slot) return;
    let el = document.getElementById("unreadNotifAlert");
    if(!n){ if(el) el.remove(); return; }
    if(!el){
      el = document.createElement("button");
      el.type = "button";
      el.id = "unreadNotifAlert";
      el.className = "unread-notif-alert";
      el.addEventListener("click", (e)=>{
        e.stopPropagation(); // 不然冒泡到 document 的「點外面就關面板」會馬上又關掉
        openPanel();
      });
      if(slot) slot.appendChild(el);
      else balance.after(el);
    }
    if(latest){
      const txt = unitText(latest);
      el.classList.add("has-preview");
      el.innerHTML = `<span class="una-text"><b>${escapeHtml(txt.title)}</b><small>${escapeHtml(txt.body || txt.names || "")}</small></span>`
        + (n > 1 ? `<span class="una-more">${escapeHtml(t("shared.unreadMore", { n: n - 1 > 98 ? "99+" : n - 1 }))}</span>` : "");
      el.setAttribute("aria-label", n === 1 ? t("shared.unreadNotifAlertOne") : t("shared.unreadNotifAlert", { n: n > 99 ? "99+" : n }));
    } else {
      el.classList.remove("has-preview");
      el.textContent = n === 1 ? t("shared.unreadNotifAlertOne") : t("shared.unreadNotifAlert", { n: n > 99 ? "99+" : n });
    }
  }

  // 新通知（2026-10 起）帶 params：文字交給 notif-text.js 依目前語言組。
  // 沒有 params 的舊通知照資料庫存的 title/body 顯示，只把「TWD 1250」這種寫法換成「NT$1,250」。
  function notifText(n){
    const txt = splitbillNotifText(n.type, n.params, getLang());
    if(txt) return txt;
    const body = String(n.body || "").replace(/\b([A-Z]{3}) (-?\d+(?:\.\d+)?)\b/g, (m, code, num) => splitbillNotifMoney(num, code));
    return { title: String(n.title || "").replace(/^\p{Extended_Pictographic}\s*/u, ""), body };
  }
  const unitText = g => g.length > 1 ? splitbillNotifMerged(g, getLang()) : notifText(g[0]);
  const NOTIF_KIND = { expenses_insert: "add", expenses_update: "edit", recurring_generated: "repeat",
    repayments_insert: "repay", repayments_update: "repay", debt_reminder: "remind", event_created: "add",
    recurring_upcoming: "repeat", recurring_need_amount: "repeat", expense_comment: "comment", repayment_disputed: "remind",
    group_role: "claim", member_claim_request: "claim", member_claim_approved: "claim", member_claim_rejected: "claim", member_claim_done: "claim", member_claim_undone: "claim", notice_created: "notice", poll_created: "poll", poll_reminder: "remind", poll_closing: "remind", poll_dice: "poll", event_tomorrow: "add", event_deadline: "remind" };
  const NOTIF_ICON = { notice: "megaphone", poll: "list", add: "receipt", edit: "pencil", repeat: "repeat", repay: "swap", remind: "bell", comment: "message", claim: "users", other: "bell" };
  // 別人替我記的還款，通知上直接放「收到了／還沒收到」（還款 id → 目前狀態）
  let notifRepayStatus = {};

  // 點通知：跳到對應的那一筆（支出、還款、固定支出、活動、催款的那個人）
  async function openNotif(n){
    const table = n.related_table, id = n.related_id;
    const enc = encodeURIComponent;
    if(table === "expenses" && id){
      const { data: exp } = await sb.from("expenses").select("currency").eq("id", id).maybeSingle();
      if(exp && exp.currency) location.href = `/splitbill/currency.html?c=${enc(exp.currency)}&openExpense=${enc(id)}${n.type === "expense_comment" ? "&comments=1" : ""}`;
      else if(window.showToast) showToast(t("shared.notifTargetGone"));
    } else if(table === "repayments" && id){
      const { data: rep } = await sb.from("repayments").select("currency").eq("id", id).maybeSingle();
      if(rep && rep.currency) location.href = `/splitbill/currency.html?c=${enc(rep.currency)}&openRepayment=${enc(id)}`;
      else if(window.showToast) showToast(t("shared.notifTargetGone"));
    } else if(table === "recurring_expenses" && id){
      location.href = `/splitbill/recurring.html?${n.type === "recurring_need_amount" ? "fill" : "show"}=${enc(id)}`;
    } else if(table === "member_claims"){
      location.href = "/group/members.html" + (id ? "?claim=" + enc(id) : "");
    } else if(table === "groups"){
      location.href = "/group/members.html";
    } else if(table === "group_notices" && id){
      location.href = "/group/notice.html?open=" + enc(id) + (myMember.group_id ? "&g=" + enc(myMember.group_id) : "");
    } else if(table === "polls" && id){
      location.href = "/group/poll.html?id=" + enc(id);
    } else if(table === "events"){
      location.href = "/group/events.html" + (id ? "?open=" + enc(id) : "");
    } else if(n.type === "debt_reminder" && id && n.params && n.params.currency){
      location.href = `/splitbill/currency.html?c=${enc(n.params.currency)}&pay=${enc(id)}`;
    }
  }
  async function markRead(id){
    await sb.from("notifications").update({ is_read: true }).eq("id", id);
  }

  // 通知清單：依「今天／昨天／這週／更早」分段，一次 30 則，捲到底可以載入更多
  const PAGE = 30;
  let rows = [];
  let hasMore = false;
  function dayBucket(iso){
    const d = new Date(iso), now = new Date();
    const start = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(now) - start(d)) / 86400000);
    if(diff <= 0) return "today";
    if(diff === 1) return "yesterday";
    if(diff < 7) return "week";
    return "earlier";
  }
  const BUCKET_KEY = { today: "shared.notifToday", yesterday: "shared.notifYesterday", week: "shared.notifThisWeek", earlier: "shared.notifEarlier" };
  function itemHTML(n){
    const txt = notifText(n);
    const kind = NOTIF_KIND[n.type] || "other";
    return `<div class="notif-item notif-kind-${kind}${n.is_read ? "" : " unread"}${n.related_table && n.related_id ? " notif-item-linked" : ""}" data-id="${n.id}">
        <span class="notif-item-ico" aria-hidden="true">${sbIcon(NOTIF_ICON[kind] || "bell")}</span>
        <div class="notif-item-main" role="button" tabindex="0">
          <div class="notif-item-title">${n.is_read ? "" : '<span class="notif-unread-dot"></span>'}${escapeHtml(txt.title)}</div>
          <div class="notif-item-body">${escapeHtml(txt.body)}</div>
          <div class="notif-item-time">${notifTimeAgo(n.created_at)}</div>
          ${n.related_table === "repayments" && notifRepayStatus[n.related_id] === "pending" && n.params && n.params.role === "to" ? `<div class="notif-rc">
            <button type="button" class="notif-rc-btn is-yes" data-rid="${n.related_id}" data-v="confirmed">${escapeHtml(t("rc.gotIt"))}</button>
            <button type="button" class="notif-rc-btn" data-rid="${n.related_id}" data-v="disputed">${escapeHtml(t("rc.notYet"))}</button>
          </div>` : ""}
        </div>
        <button type="button" class="notif-item-del" data-id="${n.id}" title="${t("shared.deleteNotifTitle")}" aria-label="${t("settings.delete")}">✕</button>
      </div>`;
  }
  // 合成一則的：點開就在原地列出每一筆，每一筆都可以點過去
  const openUnits = new Set();
  function unitHTML(g){
    const txt = unitText(g), kind = NOTIF_KIND[g[0].type] || "other", open = g.some(n => openUnits.has(n.id)), ids = g.map(n => n.id).join(",");
    return `<div class="notif-item notif-many notif-kind-${kind}${g.some(n => !n.is_read) ? " unread" : ""}${open ? " is-open" : ""}" data-ids="${ids}">
        <span class="notif-item-ico" aria-hidden="true">${sbIcon(NOTIF_ICON[kind] || "bell")}</span>
        <div class="notif-item-main" role="button" tabindex="0" aria-expanded="${open}">
          <div class="notif-item-title">${g.some(n => !n.is_read) ? '<span class="notif-unread-dot"></span>' : ""}${escapeHtml(txt.title)}</div>
          ${txt.body ? `<div class="notif-item-body">${escapeHtml(txt.body)}</div>` : ""}
          <div class="notif-item-body notif-many-names">${escapeHtml(txt.names)}</div>
          <div class="notif-item-time">${notifTimeAgo(g[0].created_at)}</div>
        </div>
        <button type="button" class="notif-item-del" title="${escapeHtml(t("shared.deleteNotifMany", { n: g.length }))}" aria-label="${escapeHtml(t("shared.deleteNotifMany", { n: g.length }))}">✕</button>
      </div>${open ? `<div class="notif-sub">${g.map(itemHTML).join("")}</div>` : ""}`;
  }
  function renderList(){
    if(!rows.length){
      // 沒有通知：派派打瞌睡（派派提醒關掉時照舊一行字）
      listEl.innerHTML = window.sbNagMode && sbNagMode() !== "off"
        ? `<div class="sb-notif-empty">${sbPieMascotSVG(0, "sleep")}<p>${escapeHtml(t("pai.notifEmpty"))}</p></div>`
        : `<p class="filter-hint">${t("shared.noNotifications")}</p>`;
      markAllBtn.classList.add("hidden");
      delAllBtn.classList.add("hidden");
      return;
    }
    markAllBtn.classList.toggle("hidden", !rows.some(n => !n.is_read));
    delAllBtn.classList.remove("hidden");
    let last = "", html = "";
    splitbillNotifGroups(rows).forEach(g => {
      const b = dayBucket(g[0].created_at);
      if(b !== last){ html += `<div class="notif-group-label">${escapeHtml(t(BUCKET_KEY[b]))}</div>`; last = b; }
      html += g.length > 1 ? unitHTML(g) : itemHTML(g[0]);
    });
    if(hasMore) html += `<button type="button" class="notif-load-more" id="notifLoadMore">${escapeHtml(t("shared.notifLoadMore"))}</button>`;
    listEl.innerHTML = html;
  }
  async function loadList(more){
    if(!more){ rows = []; listEl.innerHTML = `<p class="filter-hint">${t("common.loading")}</p>`; }
    const { data, error } = await sb
      .from("notifications")
      .select("id,type,title,body,params,is_read,created_at,related_table,related_id")
      .eq("member_id", myMember.id)
      .order("created_at", { ascending: false })
      .range(rows.length, rows.length + PAGE - 1);
    if(error){
      console.error("讀取通知清單失敗：", error);
      if(!more) listEl.innerHTML = `<p class="filter-hint">${t("shared.notifLoadFailed")}</p>`;
      return;
    }
    rows = rows.concat(data || []);
    hasMore = (data || []).length === PAGE;
    const repIds = (data || []).filter(n => n.related_table === "repayments" && n.related_id && n.params && n.params.role === "to").map(n => n.related_id);
    if(repIds.length){
      const { data: reps, error: repErr } = await sb.from("repayments").select("id,confirm_status").in("id", [...new Set(repIds)]);
      if(!repErr) (reps || []).forEach(r => { notifRepayStatus[r.id] = r.confirm_status; });
    }
    renderList();
  }

  // 清單裡的點擊統一在這裡處理（清單會重畫，不用每次重綁）
  listEl.addEventListener("click", async (e)=>{
    if(e.target.closest("#notifLoadMore")){ e.target.closest("#notifLoadMore").disabled = true; await loadList(true); return; }
    const rcBtn = e.target.closest(".notif-rc-btn");
    if(rcBtn){
      e.stopPropagation();
      rcBtn.parentElement.querySelectorAll("button").forEach(b => { b.disabled = true; });
      const { data: upd, error: rcErr } = await sb.from("repayments").update({ confirm_status: rcBtn.dataset.v }).eq("id", rcBtn.dataset.rid).select("id,confirm_status").maybeSingle();
      if(rcErr || !upd || upd.confirm_status !== rcBtn.dataset.v){
        rcBtn.parentElement.querySelectorAll("button").forEach(b => { b.disabled = false; });
        if(window.showToast) showToast(t("rc.failed"));
        return;
      }
      notifRepayStatus[upd.id] = upd.confirm_status;
      if(window.showToast) showToast(t(upd.confirm_status === "confirmed" ? "rc.doneOk" : "rc.doneNo"));
      renderList();
      return;
    }
    const del = e.target.closest(".notif-item-del");
    const item = e.target.closest(".notif-item");
    if(!item) return;
    if(item.dataset.ids){
      const ids = item.dataset.ids.split(","), g = rows.filter(r => ids.includes(String(r.id))), fresh = g.filter(r => !r.is_read);
      if(del){
        e.stopPropagation();
        const sub = item.nextElementSibling;
        if(sub && sub.classList.contains("notif-sub")) sub.remove();
        if(window.sbCollapseEl) await window.sbCollapseEl(item);
        rows = rows.filter(r => !g.includes(r));
        await sb.from("notifications").delete().in("id", g.map(r => r.id));
        renderList();
        if(fresh.length) refreshBadge();
        return;
      }
      if(!e.target.closest(".notif-item-main")) return;
      const open = !item.classList.contains("is-open");
      g.forEach(r => { r.is_read = r.is_read || open; if(open) openUnits.add(r.id); else openUnits.delete(r.id); });
      renderList();
      const again = [...listEl.querySelectorAll(".notif-many")].find(x => x.dataset.ids === item.dataset.ids);
      if(again) again.querySelector(".notif-item-main").focus({ preventScroll: true });
      if(open && fresh.length){ await sb.from("notifications").update({ is_read: true }).in("id", fresh.map(r => r.id)); refreshBadge(); }
      return;
    }
    const n = rows.find(r => String(r.id) === item.dataset.id);
    if(del){
      e.stopPropagation();
      if(window.sbCollapseEl) await window.sbCollapseEl(item);
      rows = rows.filter(r => r !== n);
      await sb.from("notifications").delete().eq("id", del.dataset.id);
      renderList();
      if(n && !n.is_read) refreshBadge();
      return;
    }
    if(!e.target.closest(".notif-item-main") || !n) return;
    if(!n.is_read){
      n.is_read = true;
      item.classList.remove("unread");
      item.querySelector(".notif-unread-dot")?.remove();
      await markRead(n.id);
      refreshBadge();
    }
    openNotif(n);
  });
  listEl.addEventListener("keydown", (e)=>{
    if((e.key === "Enter" || e.key === " ") && e.target.classList.contains("notif-item-main")){ e.preventDefault(); e.target.click(); }
  });

  function openPanel(){
    panel.classList.add("show");
    markSeen();
    refreshBadge();
    loadList(false);
  }
  if(bellBtn){
    bellBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      openPanel();
    });
  }
  document.getElementById("notifCloseBtn").addEventListener("click", ()=> panel.classList.remove("show"));
  markAllBtn.addEventListener("click", async ()=>{
    await sb.from("notifications").update({ is_read: true }).eq("member_id", myMember.id).eq("is_read", false);
    rows.forEach(n => { n.is_read = true; });
    renderList();
    refreshBadge();
  });
  delAllBtn.addEventListener("click", async ()=>{
    const ok = await sbConfirm(t("shared.deleteAllNotifConfirm"));
    if(!ok) return;
    const { error } = await sb.from("notifications").delete().eq("member_id", myMember.id);
    if(error){ console.error("刪除通知失敗：", error); return; }
    rows = []; hasMore = false;
    renderList();
    refreshBadge();
  });

  // App 開著時有新通知：從上方滑出一則提示，點了直接打開那一筆，幾秒後自己收起來
  function showNotifToast(n){
    if(isOpen()) return;
    document.getElementById("sbNotifToast")?.remove();
    const txt = notifText(n);
    const kind = NOTIF_KIND[n.type] || "other";
    const el = document.createElement("div");
    el.id = "sbNotifToast";
    el.className = "sb-notif-toast notif-kind-" + kind;
    el.setAttribute("role", "status");
    el.innerHTML = `<button type="button" class="sb-notif-toast-main">
        <span class="notif-item-ico" aria-hidden="true">${sbIcon(NOTIF_ICON[kind] || "bell")}</span>
        <span class="sb-notif-toast-text"><b>${escapeHtml(txt.title)}</b><small>${escapeHtml(txt.body)}</small></span>
      </button>
      <button type="button" class="sb-notif-toast-x" aria-label="${escapeHtml(t("common.close"))}">✕</button>`;
    document.body.appendChild(el);
    let timer = null;
    const hide = () => { clearTimeout(timer); el.classList.add("is-leaving"); setTimeout(()=> el.remove(), 260); };
    const arm = () => { clearTimeout(timer); timer = setTimeout(hide, 6000); };
    el.addEventListener("pointerenter", ()=> clearTimeout(timer));
    el.addEventListener("pointerleave", arm);
    el.querySelector(".sb-notif-toast-x").addEventListener("click", hide);
    el.querySelector(".sb-notif-toast-main").addEventListener("click", async ()=>{
      hide();
      await markRead(n.id);
      refreshBadge();
      if(n.related_table || n.type === "debt_reminder") openNotif(n); else openPanel();
    });
    arm();
  }

  refreshBadge();
  window.__sbBell = { memberId: myMember.id, refresh: refreshBadge, open: openPanel, toast: showNotifToast };

  // 即時更新：新通知跳提示、更新角標；別台裝置標已讀／刪掉時這裡的數字也跟著變
  sb.channel("notif-" + myMember.id)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `member_id=eq.${myMember.id}` }, (payload) => {
      refreshBadge();
      if(isOpen()) loadList(false);
      else if(payload && payload.new) showNotifToast(payload.new);
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "notifications", filter: `member_id=eq.${myMember.id}` }, () => refreshBadge())
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "notifications" }, (payload) => {
      const id = payload && payload.old && payload.old.id;
      if(!id){ refreshBadge(); return; }
      if(badgeIds.has(id) || badgeIds.size >= 100) refreshBadge(); // 超過 100 則未讀時清單不完整，保守一點照樣重算
      if(isOpen() && rows.some(x => x.id === id)){ rows = rows.filter(x => x.id !== id); renderList(); }
    })
    .subscribe();
}

// ============================================================
// 📍 城市／🌤️ 天氣小徽章：summary.html／currency.html／settings.html
// 共用，畫面上 app-header 標題正上方那兩顆小膠囊（城市在左、天氣在右，
// 分別對應 #locationCard/#locationText 與 #weatherCard/#weatherText 這幾個
// id，頁面上要有這些容器才會顯示）。定位優先用瀏覽器 GPS + OpenStreetMap
// Nominatim 反查城市/行政區，被拒絕或裝置不支援時退回用 IP 概略定位，兩條
// 路徑都會盡量連帶查出行政區（例如「新北市」+「樹林區」），查不到就只顯示
// 城市。天氣用 Open-Meteo，跟定位共用同一組經緯度、不用另外要權限。
// ============================================================
const WEATHER_ICON_MAP = {
  0:"☀️", 1:"🌤️", 2:"⛅", 3:"☁️",
  45:"🌫️", 48:"🌫️",
  51:"🌦️", 53:"🌦️", 55:"🌦️", 56:"🌧️", 57:"🌧️",
  61:"🌧️", 63:"🌧️", 65:"🌧️", 66:"🌧️", 67:"🌧️",
  71:"🌨️", 73:"🌨️", 75:"🌨️", 77:"🌨️",
  80:"🌦️", 81:"🌧️", 82:"⛈️", 85:"🌨️", 86:"🌨️",
  95:"⛈️", 96:"⛈️", 99:"⛈️"
};

async function fetchOpenMeteoWeather(lat, lon){
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 4000);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
    const r = await fetch(url, { signal: ctrl.signal });
    if(!r.ok) return null;
    const d = await r.json();
    if(!d.current || d.current.temperature_2m === undefined) return null;
    return { temp: Math.round(d.current.temperature_2m), icon: WEATHER_ICON_MAP[d.current.weather_code] || "🌡️" };
  } catch(e){ return null; }
}

// IP 定位備援：GPS 沒開權限、使用者拒絕、裝置不支援，或反查失敗時才會用到。
// 原本試過 freeipapi.com，實測瀏覽器直接呼叫會被 CORS 擋掉（沒有回
// Access-Control-Allow-Origin，這種問題只有真的在瀏覽器裡測才測得出來，
// 文件看不出來）。改用 BigDataCloud 的免費 client-side reverse-geocode
// API——沒帶經緯度參數呼叫的話，它會自動退回用「這次請求的來源 IP」查
// 位置（lookupSource 會回傳 "ip geolocation"），瀏覽器端直接 fetch 測過
// 沒有 CORS 問題，一樣免費、不用金鑰。準確度只到城市/行政區等級，比 GPS
// 粗略，但總比完全沒有備援、直接放棄自動偵測好。
async function getIpBasedLocation(){
  try {
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=zh", { signal: ctrl.signal });
    if(!r.ok) return null;
    const d = await r.json();
    const cc = (d.countryCode || "").toLowerCase();
    if(!cc) return null;
    const city = d.city || d.locality || "";
    const district = (d.locality && d.locality !== city) ? d.locality : "";
    return { countryCode: cc, city, district, countryName: d.countryName || "", lat: d.latitude, lon: d.longitude };
  } catch(e){ return null; }
}

function composeLocationLabel(city, district){
  if(city && district && district !== city) return city + district;
  return city || district || "";
}

function renderLocationBadge(locationLabel){
  const card = document.getElementById("locationCard");
  const textEl = document.getElementById("locationText");
  if(!card || !textEl) return;
  if(!locationLabel){ card.classList.add("hidden"); return; }
  textEl.textContent = locationLabel;
  card.title = locationLabel;
  card.classList.remove("hidden");
}

function renderWeatherBadge(weather){
  const card = document.getElementById("weatherCard");
  const textEl = document.getElementById("weatherText");
  if(!card || !textEl) return;
  if(!weather){ card.classList.add("hidden"); return; }
  const full = `${weather.icon} ${weather.temp}°C`;
  textEl.textContent = full;
  card.title = full;
  card.classList.remove("hidden");
}

// 城市/天氣結果快取：20 分鐘內在總覽/幣別頁/設定頁之間切來切去，直接沿用
// 同一份結果，不用每切一次頁就重打一次 GPS 定位＋Nominatim 反查＋Open-
// Meteo（使用者反映切頁會一直重抓，體感也比較耗電/耗流量）。20 分鐘夠
// 涵蓋「開 App 逛一輪」的正常使用情境，真的移動到別的城市時也不會等太久
// 才更新。存在 localStorage（不是 sessionStorage）是因為就算把分頁關掉、
// 過一下子重開，只要還在這 20 分鐘內，人通常還在原地，一樣不用重抓。
const LOCATION_WEATHER_CACHE_KEY = "sb_location_weather_cache";
const LOCATION_WEATHER_CACHE_MS = 20 * 60 * 1000;

// onDetected(info)：選用 callback，帶回 {lat, lon, countryCode, city,
// district, countryName}，讓 summary.html 這類需要額外邏輯（例如切換國家
// 時跳出「建議切換幣別」提示）的頁面自己接著處理；currency.html/
// settings.html 只需要顯示這兩顆徽章，不用傳這個參數。沒有 #locationCard/
// #weatherCard 容器的頁面（不在 summary/currency/settings 範圍內）呼叫這
// 支函式也不會出錯，只是徽章不會顯示（renderXxxBadge 內部會做 null 檢查）。
// 系統權限視窗一台裝置只主動跳一次：使用者關掉或沒回應，之後就不再自己跳，
// 要開的話自己去設定按。第一次呼叫回傳 true，之後都是 false。
function sbAskOnce(key){
  try{
    if(localStorage.getItem(key)) return false;
    localStorage.setItem(key, "1");
  }catch(e){ return false; }
  return true;
}
window.sbAskOnce = sbAskOnce;

// 這次可不可以呼叫 GPS。已經授權就直接用；還沒決定的話只問一次，之後改用
// IP 定位（到城市等級，顯示所在地和判斷幣別都夠用），不會每次開 App 都跳視窗。
async function sbCanUseGps(){
  if(!navigator.geolocation) return false;
  let state = "";
  try{
    const native = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Geolocation;
    if(native && native.checkPermissions){
      const p = await native.checkPermissions();
      state = p.location || "";
    } else if(navigator.permissions && navigator.permissions.query){
      state = (await navigator.permissions.query({ name: "geolocation" })).state;
    }
  }catch(e){}
  if(state === "granted") return true;
  if(state === "denied") return false;
  return sbAskOnce("splitbill-gps-asked");
}
window.sbCanUseGps = sbCanUseGps;

async function initLocationWeatherWidget(onDetected){
  try {
    const cachedRaw = localStorage.getItem(LOCATION_WEATHER_CACHE_KEY);
    if(cachedRaw){
      const cached = JSON.parse(cachedRaw);
      if(cached && cached.ts && (Date.now() - cached.ts < LOCATION_WEATHER_CACHE_MS) && cached.info){
        renderLocationBadge(composeLocationLabel(cached.info.city, cached.info.district));
        renderWeatherBadge(cached.weather || null);
        if(typeof onDetected === "function") onDetected(cached.info);
        return cached.info;
      }
    }
  } catch(e){}

  let lat, lon, countryCode = '', city = '', district = '', countryName = '';
  try {
    if(!(await sbCanUseGps())) throw new Error("gps not allowed");
    const pos = await new Promise((res, rej) => {
      navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
    });
    lat = pos.coords.latitude; lon = pos.coords.longitude;
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=16&addressdetails=1&accept-language=zh-TW,zh,en`;
    const r = await fetch(url, { headers: { 'Accept': 'application/json' } }).catch(() => null);
    if(!r || !r.ok) throw new Error("reverse geocode failed");
    const d = await r.json();
    const addr = d.address || {};
    countryCode = (addr.country_code || '').toLowerCase();
    city = addr.city || addr.county || addr.state || '';
    district = addr.suburb || addr.city_district || addr.town || addr.village || '';
    countryName = addr.country || '';
  } catch(e){
    const ipLoc = await getIpBasedLocation();
    if(!ipLoc) return null;
    lat = ipLoc.lat; lon = ipLoc.lon;
    countryCode = ipLoc.countryCode; city = ipLoc.city; district = ipLoc.district; countryName = ipLoc.countryName;
  }
  if(!countryCode) return null;

  renderLocationBadge(composeLocationLabel(city, district));
  const weather = null; // 天氣徽章已移除（2026-10），不再查 Open-Meteo

  const info = { lat, lon, countryCode, city, district, countryName };
  try {
    localStorage.setItem(LOCATION_WEATHER_CACHE_KEY, JSON.stringify({ ts: Date.now(), weather, info }));
  } catch(e){}

  if(typeof onDetected === "function") onDetected(info);
  return info;
}
window.initLocationWeatherWidget = initLocationWeatherWidget;
window.initNotificationBell = initNotificationBell;

// ============================================================
// 💹 金額跳動：餘額數字從舊值滾到新值（記一筆、還款、即時同步之後）。
// 純顯示效果——只在畫面已經寫好新數字之後，暫時把那段數字文字從舊值補間
// 到新值，結束時一定停在原本寫進去的文字，不讀也不改任何資料。
// 使用者開啟「減少動態效果」時完全不跑。
// ============================================================
(function initAmountTween(){
  if(typeof window === "undefined" || !window.MutationObserver) return;
  if(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const SEL = ".my-balance-amt";
  const NUM_RE = /-?\d[\d,]*(?:\.\d+)?/;
  const lastValue = new Map();   // key -> number last shown
  const running = new WeakSet();

  function keyOf(el){
    return "#" + el.id;
  }
  function numberNode(el){
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while((n = walker.nextNode())){ if(NUM_RE.test(n.nodeValue)) return n; }
    return null;
  }
  function tween(node, from, to, finalText, match){
    const decimals = (match.split(".")[1] || "").length;
    const fmt = (v) => v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    const t0 = performance.now(), dur = 480;
    running.add(node);
    function step(now){
      if(!node.isConnected || document.hidden){ node.nodeValue = finalText; running.delete(node); return; }
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      if(p < 1){
        node.nodeValue = finalText.replace(NUM_RE, fmt(from + (to - from) * e));
        requestAnimationFrame(step);
      } else {
        node.nodeValue = finalText;
        running.delete(node);
      }
    }
    requestAnimationFrame(step);
  }
  function check(el){
    const node = numberNode(el);
    if(!node || running.has(node)) return;
    const text = node.nodeValue;
    const match = text.match(NUM_RE)[0];
    const value = parseFloat(match.replace(/,/g, ""));
    if(!isFinite(value)) return;
    const key = keyOf(el);
    const prev = lastValue.get(key);
    lastValue.set(key, value);
    if(prev === undefined || prev === value || document.hidden) return;
    tween(node, prev, value, text, match);
  }
  let queued = false;
  const pending = new Set();
  const observer = new MutationObserver((records) => {
    for(const r of records){
      const target = r.target.nodeType === 3 ? r.target.parentElement : r.target;
      if(!target) continue;
      const hit = target.closest ? target.closest(SEL) : null;
      if(hit) pending.add(hit);
      if(target.querySelectorAll) target.querySelectorAll(SEL).forEach(el => pending.add(el));
    }
    if(!queued && pending.size){
      queued = true;
      setTimeout(() => { queued = false; pending.forEach(check); pending.clear(); }, 0);
    }
  });
  function start(){ observer.observe(document.body, { childList: true, subtree: true, characterData: true }); document.querySelectorAll(SEL).forEach(check); }
  if(document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();


// ============================================================
// 手機版底部導覽（2026-11）
// ============================================================
// 幣別面板（v1051）：從右下角的幣別鈕滑出，只列幣別，最後一列「新增或隱藏幣別」去設定。
// current：目前這頁的幣別代碼（不在幣別頁時傳 null）；tabParam：換幣別時要保留的分頁（"&tab=history"）
let sbSheetEl = null;
let sbSheetOpener = null;
function sbCloseCurrencySheet(){
  if(!sbSheetEl) return;
  const el = sbSheetEl;
  sbSheetEl = null;
  el.classList.remove("open");
  setTimeout(() => el.remove(), 260);
  if(sbSheetOpener) sbSheetOpener.focus({ preventScroll: true });
}
function sbOpenCurrencySheet(opener, current, tabParam){
  if(sbSheetEl) return;
  sbSheetOpener = opener || null;
  let shown = null;
  try { shown = JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null"); } catch(e){}
  shown = shown || ["TWD"];
  const list = CURRENCIES.filter(c => shown.includes(c.code) || c.code === current);
  const title = escapeHtml(t("currency.switchCurrencyTitle"));
  const el = document.createElement("div");
  el.className = "sb-sheet-backdrop";
  el.innerHTML = `
    <div class="sb-sheet" role="dialog" aria-modal="true" aria-label="${title}">
      <div class="sb-sheet-handle" aria-hidden="true"></div>
      <div class="sb-sheet-title">${title}</div>
      ${list.map(c => `<a class="sb-sheet-item${c.code === current ? " is-current" : ""}" href="currency.html?c=${c.code}${tabParam || ""}"${c.code === current ? ' aria-current="page"' : ""}>
          <span class="sb-sheet-item-ico">${currencyFlagImgHTML(c.code) || sbIcon("globe")}</span>
          <span class="sb-sheet-item-label">${escapeHtml(c.label)}</span>
          <span class="sb-sheet-item-code">${c.code}</span>
          ${c.code === current ? sbIcon("check") : ""}
        </a>`).join("")}
      <div class="sb-sheet-sep" aria-hidden="true"></div>
      <a class="sb-sheet-item sb-sheet-manage" href="settings.html?open=currencies"><span class="sb-sheet-item-ico">${sbIcon("plus")}</span><span class="sb-sheet-item-label">${escapeHtml(t("nav.manageCurrencies"))}</span></a>
    </div>`;
  document.body.appendChild(el);
  sbSheetEl = el;
  requestAnimationFrame(() => el.classList.add("open"));
  el.addEventListener("click", (e) => {
    if(e.target === el){ sbCloseCurrencySheet(); return; }
    if(e.target.closest(".sb-sheet-item.is-current")){ e.preventDefault(); sbCloseCurrencySheet(); }
  });
  const first = el.querySelector(".sb-sheet-item");
  if(first) first.focus({ preventScroll: true });
}
document.addEventListener("keydown", (e) => { if(e.key === "Escape") sbCloseCurrencySheet(); });
window.sbOpenCurrencySheet = sbOpenCurrencySheet;

// 鍵盤打開時收起底部導覽列，不擋住輸入中的表單
let sbKbBound = false;
function sbBindKeyboardHide(){
  if(sbKbBound) return;
  sbKbBound = true;
  const isTyping = (el) => el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && !/^(checkbox|radio|button|submit|range|color|file)$/i.test(el.type)));
  document.addEventListener("focusin", (e) => { if(isTyping(e.target)) document.body.classList.add("kb-open"); });
  document.addEventListener("focusout", () => { setTimeout(() => { if(!isTyping(document.activeElement)) document.body.classList.remove("kb-open"); }, 80); });
}
window.sbBindKeyboardHide = sbBindKeyboardHide;

// 底部導覽（v1051）：每一頁都一樣——首頁 · 總表 · ＋記一筆 · 紀錄 · 幣別▾。
// 總表和紀錄是「右下角那個幣別」的；在幣別頁就是這一頁的幣別，其他頁是上次用的幣別。
// 換幣別在右下角，大拇指按得到。幣別頁的分頁切換也只有這一份（點了就按頁面上對應的分頁）。
function sbNavCurrency(){
  if(typeof CURRENCY !== "undefined" && CURRENCY) return CURRENCY;
  // 幣別頁提早畫底部列時，CURRENCY 還沒定義，先看網址（?c=，沒寫就是臺幣，跟 currency.html 一樣）
  if(/\/currency\.html$/i.test(location.pathname)){
    const c = (new URLSearchParams(location.search).get("c") || "TWD").toUpperCase();
    return typeof CURRENCIES === "undefined" || CURRENCIES.some(x => x.code === c) ? c : CURRENCIES[0].code;
  }
  let shown = null;
  try { shown = JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null"); } catch(e){}
  shown = (shown && shown.length) ? shown : ["TWD"];
  const last = localStorage.getItem("sb_last_active_currency");
  return last && shown.includes(last) ? last : shown[0];
}
window.sbNavCurrency = sbNavCurrency;
function sbOpenAddForm(opts){
  if(window.sbAddForm) window.sbAddForm.open(opts || {});
  else location.href = "summary.html?quick=1";
}
window.sbOpenAddForm = sbOpenAddForm;
function sbBuildPageNav(){
  const page = /\/splitbill\//.test(location.pathname) ? (location.pathname.split("/").pop() || "").toLowerCase() : "";   // 只認 Splitbill 自己的頁面（群組首頁也有 settings.html）
  const current = page === "summary.html" ? "SUMMARY" : page === "settings.html" ? "SETTINGS" : page === "currency.html" ? "CURRENCY" : (page === "recurring.html" || page === "events.html") ? "TOOL" : null;
  if(!current || document.querySelector(".sb-bottom-nav")) return;
  const onCur = current === "CURRENCY";
  const code = sbNavCurrency();
  const meta = (typeof CURRENCIES !== "undefined" && CURRENCIES.find(c => c.code === code)) || { code, label: code };
  const item = (key, icon, label) => `<button type="button" data-nav="${key}"><span class="sb-nav-ico">${icon}</span><span>${escapeHtml(label)}</span></button>`;
  const nav = document.createElement("nav");
  nav.className = "sb-bottom-nav sb-nav-v2";
  nav.setAttribute("aria-label", t("nav.mainLabel"));
  nav.innerHTML = item("home", sbIcon("grid"), t("common.overview"))
    + item("summary", sbIcon("chart"), t("currency.tab.summary"))
    + `<button type="button" data-nav="add" class="sb-nav-add" aria-haspopup="dialog"><span class="sb-nav-ico">${sbIcon("plus")}</span><span>${escapeHtml(t("nav.add"))}</span></button>`
    + item("history", sbIcon("list"), t("currency.tab.history"))
    + `<button type="button" data-nav="currency" class="sb-nav-currency" aria-haspopup="dialog" aria-label="${escapeHtml(t("nav.currencyBtnAria", { label: meta.label }))}"><span class="sb-nav-ico">${(typeof currencyFlagImgHTML === "function" && currencyFlagImgHTML(code)) || sbIcon("globe")}</span><span>${escapeHtml(code)} ▾</span></button>`;
  document.body.appendChild(nav);
  document.body.classList.add("has-bottom-nav");
  const activeTab = () => { const a = document.querySelector("#mainAppTabs .app-tab.active"); return a ? a.dataset.tab : null; };
  const sync = () => {
    const tab = onCur ? activeTab() : null;
    nav.querySelectorAll("button[data-nav]").forEach(b => {
      const k = b.dataset.nav;
      const on = (k === "home" && current === "SUMMARY") || (onCur && (k === "summary" || k === "history") && tab === k);
      b.classList.toggle("active", on);
      if(on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
  };
  const goTab = (tab) => {
    const btn = document.querySelector(`#mainAppTabs .app-tab[data-tab="${tab}"]`);
    if(btn) btn.click();
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  nav.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-nav]");
    if(!b) return;
    const k = b.dataset.nav;
    if(k === "home"){ if(current === "SUMMARY") window.scrollTo({ top: 0, behavior: "smooth" }); else location.href = "summary.html"; }
    else if(k === "summary" || k === "history"){
      if(onCur) goTab(k);
      else location.href = "currency.html?c=" + encodeURIComponent(code) + (k === "history" ? "&tab=history" : "");
    }
    else if(k === "add"){ sbOpenAddForm(); }
    else if(k === "currency"){
      const tab = onCur ? activeTab() : null;
      sbOpenCurrencySheet(b, onCur ? code : null, tab === "history" ? "&tab=history" : "");
    }
  });
  if(onCur){
    document.querySelectorAll("#mainAppTabs .app-tab").forEach(tab => new MutationObserver(sync).observe(tab, { attributes: true, attributeFilter: ["class"] }));
  }
  sync();
  sbBindKeyboardHide();
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", sbBuildPageNav);
else sbBuildPageNav();


// 名字那一列的深淺色切換（2026-11，取代原本的設定按鈕）：淺色時顯示月亮、深色時顯示太陽；
// 跟設定頁「深色模式」那一列、其他頁的角落按鈕同步
function sbSyncThemeButtons(){
  const dark = (window.splitbillGetTheme ? window.splitbillGetTheme() : document.documentElement.getAttribute("data-theme")) === "dark";
  document.querySelectorAll(".sb-theme-btn .sb-ico, #settingsThemeBtn .sb-ico, #themeRowIcon .sb-ico").forEach(ic => ic.style.setProperty("--ico", "var(--ico-" + (dark ? "sun" : "moon") + ")"));
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".sb-theme-btn");
  if(!b || typeof window.splitbillToggleTheme !== "function") return;
  window.splitbillToggleTheme();
});
window.addEventListener("splitbill-theme-change", sbSyncThemeButtons);
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", sbSyncThemeButtons); else sbSyncThemeButtons();

// 年度回顧在跨年前後開放（12/15–1/15），回傳這段期間要回顧的年份，其他時間回傳 null。
function recapYearFor(date){
  const m = date.getMonth(), d = date.getDate();
  if(m === 11 && d >= 15) return date.getFullYear();
  if(m === 0 && d <= 15) return date.getFullYear() - 1;
  return null;
}

// 底部視窗的拖曳把手：往下拉超過 90px 放開就關閉，沒拉到彈回原位。
// 關閉時直接按視窗自己的 ✕，各視窗原本的收尾邏輯才不用寫兩份。
(function initSheetDragHandles(){
  let card = null, startY = 0, deltaY = 0;
  document.addEventListener("touchstart", e => {
    const handle = e.target.closest && e.target.closest(".sb-drag-handle");
    if(!handle) return;
    card = handle.closest(".calc-card");
    startY = e.touches[0].clientY;
    deltaY = 0;
    if(card) card.style.transition = "none";
  }, { passive:true });
  document.addEventListener("touchmove", e => {
    if(!card) return;
    deltaY = Math.max(0, e.touches[0].clientY - startY);
    card.style.transform = `translateY(${deltaY}px)`;
  }, { passive:true });
  function release(){
    if(!card) return;
    const c = card;
    card = null;
    c.style.transition = "transform 0.24s cubic-bezier(0.16, 1, 0.3, 1)";
    if(deltaY > 90){
      const closeBtn = c.querySelector(".calc-close");
      c.style.transform = "translateY(100%)";
      setTimeout(() => {
        if(closeBtn) closeBtn.click();
        setTimeout(() => { c.style.transform = ""; c.style.transition = ""; }, 240);
      }, 200);
    } else {
      c.style.transform = "";
    }
  }
  document.addEventListener("touchend", release);
  document.addEventListener("touchcancel", release);
})();

// 支出名稱裡可能夾帶 [xcur:...]／[recurring:...]／<!--CAT:...--> 這類隱藏標記，
// 要顯示給人看之前先拿掉
function sbCleanExpenseTitle(desc){
  return String(desc || "").replace(/<!--[\s\S]*?-->/g, "").replace(/\[[a-z]+:[^\]]*\]/gi, "").replace(/AI_RECEIPT_DATA[\s\S]*$/, "").trim();
}
window.sbCleanExpenseTitle = sbCleanExpenseTitle;

// 下拉重新整理：頁面在最頂端時往下拉超過門檻就重抓資料。頁面呼叫
// sbEnablePullToRefresh(非同步函式) 才會啟用，有視窗開著或從可橫向捲動的表格開始拉都不算。
function sbEnablePullToRefresh(refresh){
  const THRESHOLD = 64;
  document.documentElement.classList.add("sb-ptr-on");
  const dot = document.createElement("div");
  dot.className = "sb-ptr";
  dot.setAttribute("aria-hidden", "true");
  dot.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M20 3v5h-5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(dot);

  let startX = 0, startY = 0, pull = 0, tracking = false, busy = false;
  const place = () => { dot.style.transform = `translate(-50%, ${pull - 44}px) rotate(${pull * 4}deg)`; dot.style.opacity = Math.min(1, pull / THRESHOLD); };
  function blocked(target){
    return window.scrollY > 0 || busy
      || document.querySelector(".calc-modal.show, .sb-record-overlay, .sb-sheet-backdrop, .sb-moment")
      || (target.closest && target.closest("input, textarea, select, .matrix-scroll, .sb-drag-handle"));
  }
  document.addEventListener("touchstart", e => {
    tracking = !blocked(e.target);
    if(!tracking) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    pull = 0;
    dot.classList.remove("is-settling");
  }, { passive:true });
  document.addEventListener("touchmove", e => {
    if(!tracking) return;
    const dx = e.touches[0].clientX - startX, dy = e.touches[0].clientY - startY;
    if(dy <= 0 || Math.abs(dx) > dy){ pull = 0; place(); return; }
    pull = Math.min(dy * .5, 96);
    place();
  }, { passive:true });
  async function release(){
    if(!tracking) return;
    tracking = false;
    dot.classList.add("is-settling");
    if(pull < THRESHOLD){ pull = 0; place(); return; }
    busy = true;
    pull = THRESHOLD;
    dot.classList.add("is-busy");
    dot.style.transform = `translate(-50%, ${pull - 44}px)`;
    dot.style.opacity = 1;
    try{ await refresh(); }catch(e){ console.error("重新整理失敗：", e); }
    busy = false;
    dot.classList.remove("is-busy");
    pull = 0;
    place();
  }
  document.addEventListener("touchend", release);
  document.addEventListener("touchcancel", release);
}
window.sbEnablePullToRefresh = sbEnablePullToRefresh;

// ---------- 固定支出共用：固定支出頁跟幣別頁的自動記帳都用這幾個，規則只寫一份 ----------
function sbIsoDay(dt){
  return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
}
// 從某一期往後推一期
function sbRecurNextDate(tmpl, fromIso){
  const [y, m, d] = fromIso.split("-").map(Number);
  if(tmpl.interval_unit === "weekly") return sbIsoDay(new Date(y, m - 1, d + 7));
  if(tmpl.interval_unit === "yearly") return sbIsoDay(new Date(y + 1, (tmpl.interval_month || m) - 1, tmpl.interval_day));
  return sbIsoDay(new Date(y, m, tmpl.interval_day));
}
// 新建或改了排程時的第一期：今天之後最近的那一天（今天本身不算，避免一建立就馬上記帳）
function sbRecurFirstDate(unit, day, month, todayIso){
  const [y, m, d] = todayIso.split("-").map(Number);
  if(unit === "weekly"){
    const base = new Date(y, m - 1, d);
    const diff = ((day - base.getDay() + 7) % 7) || 7;
    return sbIsoDay(new Date(y, m - 1, d + diff));
  }
  if(unit === "yearly"){
    const thisYear = sbIsoDay(new Date(y, month - 1, day));
    return thisYear > todayIso ? thisYear : sbIsoDay(new Date(y + 1, month - 1, day));
  }
  const thisMonth = sbIsoDay(new Date(y, m - 1, day));
  return thisMonth > todayIso ? thisMonth : sbIsoDay(new Date(y, m, day));
}
// 這一期要記的金額：排了漲價而且已經到了，就用新金額
function sbRecurAmount(tmpl){
  return tmpl.next_amount && tmpl.next_amount_from && tmpl.next_amount_from <= tmpl.next_due_date
    ? Number(tmpl.next_amount) : Number(tmpl.amount);
}
// 一年 52 週、每年一次，換算成每月大約多少，才加得起來
const sbRecurPerMonth = tmpl => tmpl.interval_unit === "weekly" ? 52 / 12 : tmpl.interval_unit === "yearly" ? 1 / 12 : 1;
// 這筆固定支出我要負擔多少（一期）；沒有我的份是 0
const sbRecurMine = (tmpl, memberId) => Number(((tmpl.shares || []).find(s => s.member_id === memberId) || {}).amount) || 0;
window.sbRecurPerMonth = sbRecurPerMonth;
window.sbRecurMine = sbRecurMine;
// 依權重分錢，捨入的零頭給小數部分最大的人，總和一定等於 total
function sbSplitByWeights(total, weights, currency){
  const c = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(x => x.code === currency);
  const unit = Math.pow(10, c ? c.decimals : 2);
  const units = Math.round(Number(total) * unit);
  const sum = weights.reduce((s, w) => s + Number(w.weight), 0) || 1;
  const rows = weights.map(w => {
    const exact = units * Number(w.weight) / sum;
    return { member_id: w.member_id, u: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  let rest = units - rows.reduce((s, r) => s + r.u, 0);
  rows.slice().sort((a, b) => b.frac - a.frac).forEach(r => { if(rest > 0){ r.u++; rest--; } });
  return rows.map(r => ({ member_id: r.member_id, amount: r.u / unit }));
}
// 金額變了，分攤跟付款照原本的比例重算（比例模式用設定的份數）
function sbRecurShares(tmpl, amount){
  if(Number(amount) === Number(tmpl.amount)) return tmpl.shares;
  const weights = tmpl.split_mode === "ratio" && Array.isArray(tmpl.split_weights) && tmpl.split_weights.length
    ? tmpl.split_weights
    : (tmpl.shares || []).map(s => ({ member_id: s.member_id, weight: Number(s.amount) }));
  return sbSplitByWeights(amount, weights, tmpl.currency);
}
function sbRecurPayers(tmpl, amount){
  if(Number(amount) === Number(tmpl.amount)) return tmpl.payers;
  return sbSplitByWeights(amount, (tmpl.payers || []).map(p => ({ member_id: p.member_id, weight: Number(p.amount) || 1 })), tmpl.currency);
}
// 往下一期推：記了帳（generated）或跳過這期都走這裡。回傳要寫回範本的欄位。
// schedule_rev 一定要加一，資料庫靠它分辨是新版 App 在動排程。
function sbRecurAdvance(tmpl, { generated, amount, todayIso }){
  const next = sbRecurNextDate(tmpl, tmpl.next_due_date);
  const upd = { next_due_date: next, schedule_rev: (tmpl.schedule_rev || 0) + 1 };
  const amt = amount != null ? Number(amount) : sbRecurAmount(tmpl);
  if(amt !== Number(tmpl.amount)){
    upd.amount = amt;
    upd.shares = sbRecurShares(tmpl, amt);
    upd.payers = sbRecurPayers(tmpl, amt);
  }
  if(tmpl.next_amount_from && tmpl.next_amount_from <= tmpl.next_due_date){
    upd.next_amount = null;
    upd.next_amount_from = null;
  }
  if(generated){
    upd.generated_count = (tmpl.generated_count || 0) + 1;
    upd.last_generated_date = todayIso;
  }
  if((tmpl.total_count && generated && upd.generated_count >= tmpl.total_count) || (tmpl.end_date && next > tmpl.end_date)){
    upd.active = false;
  }
  return upd;
}
// 記帳日期看起來不對（在未來、或是三個月以前）：回傳一句提醒，正常就是空字串。只提醒，不擋
function sbOddDate(iso){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if(!m) return "";
  const today = sbIsoDay(new Date()), date = Number(m[1]) + "/" + Number(m[2]) + "/" + Number(m[3]);
  if(iso > today) return t("af.dateFuture", { date });
  const days = Math.round((new Date(today + "T00:00:00") - new Date(iso + "T00:00:00")) / 86400000);
  if(days <= 92) return "";
  return days >= 365 ? t("af.dateOldY", { date, n: Math.floor(days / 365.25) || 1 }) : t("af.dateOldM", { date, n: Math.round(days / 30.4) });
}
window.sbOddDate = sbOddDate;
window.sbIsoDay = sbIsoDay;
window.sbRecurNextDate = sbRecurNextDate;
window.sbRecurFirstDate = sbRecurFirstDate;
window.sbRecurAmount = sbRecurAmount;
window.sbSplitByWeights = sbSplitByWeights;
window.sbRecurShares = sbRecurShares;
window.sbRecurPayers = sbRecurPayers;
window.sbRecurAdvance = sbRecurAdvance;

// ============================================================
// 全站彈窗：返回鍵、點背景、Esc 都能關（2026-11）
//
// 各頁的彈窗都是 .calc-modal，加上 .show（或 .open）就顯示。這裡不改各頁怎麼開關，
// 只在旁邊看著：有彈窗打開時多推一筆瀏覽紀錄，所以 Android 返回鍵是「關彈窗」
// 而不是離開整頁；點背景、按 Esc 也一樣。關的時候按彈窗自己的關閉鈕，各頁原本
// 的收尾邏輯照跑。使用者在彈窗裡打過字的話，用這三種「不小心」的方式關之前先問一句；
// 按 ✕ 是明確要關，就不問。
// 不適合誤觸就關的彈窗（從信件點進來的重設密碼）加 data-sb-sticky。
// ============================================================
(function initSbModalManager(){
  const OPEN_SEL = ".calc-modal.show, .calc-modal.open";
  let order = [];          // 打開的順序，最後一個在最上面
  let armed = false;       // 瀏覽紀錄裡有沒有我們推的那一筆
  let ignorePop = 0;       // 自己呼叫 history.back() 造成的 popstate 不處理
  const usesHidden = new WeakSet();
  const dirty = new WeakSet();

  const isOpen = m => m.matches(OPEN_SEL);
  const top = () => order[order.length - 1] || null;

  function closeBtnOf(m){
    return m.querySelector(".calc-close, [id$='CloseBtn'], [id$='Close'], [data-sb-close]");
  }
  function forceClose(m){
    const btn = closeBtnOf(m);
    if(btn && !btn.disabled){ btn.click(); }
    if(isOpen(m)){
      m.classList.remove("show", "open");
      if(usesHidden.has(m)) setTimeout(() => { if(!isOpen(m)) m.classList.add("hidden"); }, 200);
    }
  }
  async function requestClose(m){
    if(!m || m.hasAttribute("data-sb-sticky")) return false;
    if(dirty.has(m)){
      const msg = typeof t === "function" ? t("shared.discardChanges") : "還沒儲存的內容會不見，確定要關閉嗎？";
      const ok = typeof window.sbConfirm === "function" ? await window.sbConfirm(msg) : window.confirm(msg);
      if(!ok) return false;
    }
    forceClose(m);
    return true;
  }

  function sync(){
    const now = Array.from(document.querySelectorAll(OPEN_SEL));
    order = order.filter(m => now.includes(m));
    now.forEach(m => { if(!order.includes(m)){ order.push(m); dirty.delete(m); const c = m.querySelector(".calc-card"); if(c) c.scrollTop = 0; } });
    if(order.length && !armed){
      history.pushState(Object.assign({}, history.state, { sbModal: true }), "");
      armed = true;
    } else if(!order.length && armed){
      armed = false;
      if(history.state && history.state.sbModal){ ignorePop++; history.back(); }
    }
  }

  new MutationObserver(muts => {
    muts.forEach(mu => {
      const m = mu.target;
      if(m.classList && m.classList.contains("calc-modal") && isOpen(m) && /\bhidden\b/.test(mu.oldValue || "")) usesHidden.add(m);
    });
    sync();
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true, childList: false });

  window.addEventListener("popstate", () => {
    if(ignorePop){ ignorePop--; return; }
    armed = false;
    const m = top();
    if(!m) return;
    // 先把那一筆補回去：彈窗沒關成（使用者選了不關、或還有下一層），再按返回一樣是關彈窗
    history.pushState(Object.assign({}, history.state, { sbModal: true }), "");
    armed = true;
    requestClose(m);
  });

  document.addEventListener("keydown", e => {
    if(e.key !== "Escape" || e.defaultPrevented) return;
    const m = top();
    if(m){ e.preventDefault(); e.stopPropagation(); requestClose(m); }
  });

  // 按下跟放開都在背景上才算（從卡片裡拖選文字拖到外面不算）
  let downOnBackdrop = null;
  document.addEventListener("pointerdown", e => {
    downOnBackdrop = e.target.classList && e.target.classList.contains("calc-modal") && isOpen(e.target) ? e.target : null;
  }, true);
  document.addEventListener("click", e => {
    const m = e.target;
    if(m === downOnBackdrop && m === top()) requestClose(m);
    downOnBackdrop = null;
  });

  const markDirty = e => {
    if(!e.isTrusted) return;
    const m = e.target.closest && e.target.closest(".calc-modal");
    // 只算打字的欄位；勾選、下拉這類一點就生效的不算（篩選視窗之類的關掉也不會掉東西）
    if(m && !m.classList.contains("sb-dialog-modal") && !m.hasAttribute("data-sb-nodirty")
      && e.target.matches("textarea, input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=search])")) dirty.add(m);
  };
  document.addEventListener("input", markDirty, true);
  document.addEventListener("change", markDirty, true);

  window.sbModalTop = top;
  window.sbModalRequestClose = requestClose;
})();

// ============================================================
// 更新內容（2026-12）：只在設定頁「最新更新項目」顯示，不再跳出通知（使用者要求）。
// ============================================================
function sbLoadReleaseNotes(){
  if(window.SB_RELEASE_NOTES) return Promise.resolve(window.SB_RELEASE_NOTES);
  return new Promise(resolve => {
    const s = document.createElement("script");
    s.src = typeof sbAssetUrl === "function" ? sbAssetUrl("release-notes.js") : "release-notes.js";
    s.onload = () => resolve(window.SB_RELEASE_NOTES || []);
    s.onerror = () => resolve([]);
    document.head.appendChild(s);
  });
}
function sbNoteItems(note){
  const lang = typeof getLang === "function" ? getLang() : "zh-Hant";
  return note[lang] || note["zh-Hant"] || [];
}
// 設定頁「最新更新項目」：顯示最新一則
async function sbRenderLatestNotes(headerEl, listEl){
  const notes = await sbLoadReleaseNotes();
  const latest = notes.find(n => Number(n.version) <= Number(APP_VERSION));
  if(!latest || !listEl) return;
  if(headerEl) headerEl.textContent = t("settings.changelogHeader", { ver: latest.version });
  listEl.innerHTML = sbNoteItems(latest).map(x => `<li>${escapeHtml(x)}</li>`).join("");
}
window.sbRenderLatestNotes = sbRenderLatestNotes;

// App 裡按「下載 APK」：App 的 WebView 不會處理下載，交給 Chrome（Browser 外掛開 Custom Tab）去下載。
// 一般瀏覽器照連結本身的 download 屬性下載，不用管。
document.addEventListener("click", e => {
  const a = e.target.closest && e.target.closest('a[href$=".apk"], a[href*=".apk?"]');
  if(!a) return;
  const cap = window.Capacitor;
  if(!(cap && cap.isNativePlatform && cap.isNativePlatform())) return;
  e.preventDefault();
  const url = new URL(a.getAttribute("href"), location.href).href;
  const browser = cap.Plugins && cap.Plugins.Browser;
  if(browser && browser.open) browser.open({ url }).catch(() => { location.href = url; });
  else window.open(url, "_blank");
});

// ============================================================
// 手機底部視窗往下拖就關（2026-11）
// 只有從底部滑上來的那幾種（不含確認框、重設密碼、看大圖、裁頭貼；快速記帳、
// 成員資料有自己的拖曳）。視窗內容已經捲到最上面、手指往下拉才算拖曳，
// 不會跟捲動內容搶。拖超過 110px（或快速往下甩）就關；打過字的話照樣先問，
// 選了不關就彈回原位。
// ============================================================
(function initSheetSwipe(){
  // v983 起手機彈出視窗改成置中，不再從底部滑上來，往下拖關閉也一起停用
  if(true) return;
  const mq = window.matchMedia("(max-width: 767px)");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const EXCLUDE = ".sb-bottom-sheet, .sb-dialog-modal, #recoveryModal, #receiptLightboxModal, #avatarCropModal";
  const isSheet = m => m && m.classList.contains("calc-modal") && !m.matches(EXCLUDE);

  // 標記可拖的視窗，CSS 用它畫頂端的小橫條
  function mark(){
    document.querySelectorAll(".calc-modal").forEach(m => m.classList.toggle("sb-swipe-sheet", mq.matches && isSheet(m)));
  }
  new MutationObserver(mark).observe(document.body || document.documentElement, { childList: true });
  if(mq.addEventListener) mq.addEventListener("change", mark);
  document.addEventListener("DOMContentLoaded", mark);
  mark();

  let drag = null;
  document.addEventListener("touchstart", e => {
    if(!mq.matches || e.touches.length !== 1) return;
    const card = e.target.closest && e.target.closest(".calc-modal.sb-swipe-sheet.show > .calc-card");
    if(!card) return;
    if(e.target.closest("input[type=range], .no-swipe, canvas")) return;
    // 手指底下到卡片之間，任何一層捲動區（例如通知清單）還沒捲到頂，就是要捲內容不是要拖
    for(let el = e.target; el && el !== card.parentElement; el = el.parentElement){
      if(el.scrollTop > 0) return;
    }
    drag = { card, modal: card.parentElement, y0: e.touches[0].clientY, x0: e.touches[0].clientX, t0: Date.now(), dy: 0, active: false };
  }, { passive: true });

  document.addEventListener("touchmove", e => {
    if(!drag) return;
    const dy = e.touches[0].clientY - drag.y0;
    const dx = e.touches[0].clientX - drag.x0;
    if(!drag.active){
      // 內容還沒捲到頂、往上滑、或比較像左右滑：交給原本的捲動
      if(dy < -4 || (Math.abs(dx) > 8 && Math.abs(dx) > dy)){ drag = null; return; }
      if(dy < 8) return;
      drag.active = true;
      drag.card.style.transition = "none";
    }
    e.preventDefault();
    drag.dy = Math.max(0, dy);
    drag.card.style.transform = `translateY(${drag.dy}px)`;
  }, { passive: false });

  async function end(){
    if(!drag) return;
    const d = drag; drag = null;
    if(!d.active) return;
    const speed = d.dy / Math.max(1, Date.now() - d.t0);
    const ease = reduce.matches ? "none" : "transform .22s cubic-bezier(.16,1,.3,1)";
    if(d.dy > 110 || (d.dy > 60 && speed > 0.8)){
      d.card.style.transition = ease;
      d.card.style.transform = "translateY(100%)";
      const closed = window.sbModalRequestClose ? await window.sbModalRequestClose(d.modal) : false;
      if(closed){
        setTimeout(() => { d.card.style.transition = ""; d.card.style.transform = ""; }, 260);
        return;
      }
    }
    d.card.style.transition = ease;
    d.card.style.transform = "";
    setTimeout(() => { d.card.style.transition = ""; }, 240);
  }
  document.addEventListener("touchend", end);
  document.addEventListener("touchcancel", end);
})();

// ============================================================
// 電腦版左側選單（2026-11）：寬度 ≥ 1100px 時出現，取代上方「首頁／臺幣／日幣」
// 那排膠囊和首頁的「固定支出／活動」按鈕，一眼看到所有地方。手機、平板不出現，
// 照舊用底部導覽列和上方膠囊。幣別清單跟上方膠囊同一份（設定裡勾選顯示的幣別）。
// ============================================================
(function initSideNav(){
  const page = /\/splitbill\//.test(location.pathname) ? (location.pathname.split("/").pop() || "").toLowerCase() : "";   // 只認 Splitbill 自己的頁面（群組首頁也有 settings.html）
  const params = new URLSearchParams(location.search);
  const here = page === "summary.html" ? "home"
    : page === "currency.html" ? "cur:" + (params.get("c") || "TWD")
    : page === "settings.html" ? "settings"
    : page === "recurring.html" ? "recurring"
    : page === "events.html" ? "events" : null;
  if(!here) return;

  // 頭像、名字、群組切換：有這組的頁面（首頁、幣別、設定）在電腦版把它整組搬進選單，
  // 縮回平板／手機寬度時搬回原位（搬的是同一組元素，群組切換照常能用）。
  // 固定支出、活動頁沒有這組，就用上次在別頁看到的頭像、名字、群組畫一份靜態的。
  const PROFILE_KEY = "splitbill-side-profile";
  const desktop = window.matchMedia("(min-width: 1100px)");
  function saveProfile(){
    const av = document.getElementById("whoamiAvatar");
    const name = document.getElementById("whoamiName");
    if(!av || !name || !name.textContent.trim()) return;
    const grp = document.querySelector("#whoamiWrap .whoami-group-switcher .dd-btn-text");
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify({ avatar: av.innerHTML, name: name.textContent.trim(), group: grp ? grp.textContent.trim() : "" })); } catch(e){}
  }
  // 把頁面上的一組元素在電腦版搬進選單、縮窄時搬回原位（搬的是同一組元素，事件照常）
  function dock(el, slot){
    if(!el || !slot) return;
    const home = document.createComment("sb-dock");
    el.parentNode.insertBefore(home, el);
    const move = () => { if(desktop.matches){ if(el.parentNode !== slot) slot.appendChild(el); } else if(home.parentNode && el.parentNode === slot){ home.parentNode.insertBefore(el, home.nextSibling); } };
    move();
    if(desktop.addEventListener) desktop.addEventListener("change", move);
  }
  function placeProfile(slot){
    const who = document.getElementById("whoamiWrap");
    if(!who){
      let p = null;
      try { p = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null"); } catch(e){}
      if(p) slot.innerHTML = `<a class="sb-side-me" href="settings.html"><span class="sb-side-me-av">${p.avatar}</span><span class="sb-side-me-text"><b>${escapeHtml(p.name)}</b>${p.group ? `<small>${escapeHtml(p.group)}</small>` : ""}</span></a>`;
      return;
    }
    dock(who, slot);
    new MutationObserver(saveProfile).observe(who, { childList: true, subtree: true, characterData: true });
    saveProfile();
  }

  // 每個幣別旁邊顯示「我在這個幣別」的淨額：別人欠我是綠色 +，我欠別人是紅色 −，結清就不顯示。
  // 跟「我的款項」用同一支 member_balances；記帳、還款後畫面上的款項一變就重新抓一次。
  async function loadSideBalances(nav){
    const me = window.myMember;
    if(!window.sb || !me || !desktop.matches) return;
    // 頁面正在查同一份就等它；剛查過（5 秒內）就直接用，不再多打一次資料庫
    if(window.__sbBalReq){ try { await window.__sbBalReq; } catch(e){} }
    let rows = window.__sbBalRows && Date.now() - window.__sbBalRows.at < 5000 ? window.__sbBalRows.rows : null;
    if(!rows){
      try { const { data, error } = await window.sb.rpc("member_balances", { p_since: null }); if(!error){ rows = data || []; window.__sbBalRows = { at: Date.now(), rows }; } } catch(e){}
    }
    if(!rows) return;
    nav.querySelectorAll(".sb-side-bal").forEach(el => {
      const code = el.dataset.bal;
      const row = rows.find(r => r.member_id === me.id && r.currency === code);
      const v = row ? Number(row.balance) : 0;
      const c = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(x => x.code === code);
      // 臺幣（和其他沒有小數的幣別）只顯示到元（v1052）
      const whole = code === "TWD" || (c && c.decimals === 0);
      const tiny = Math.abs(v) < (whole ? 0.5 : 0.005);
      const av = whole ? Math.round(Math.abs(v)) : Math.abs(v);
      el.textContent = tiny ? "" : (v > 0 ? "+" : "−") + (c ? c.symbol : "") + (typeof formatAmt === "function" ? formatAmt(av) : av.toFixed(0));
      el.classList.toggle("is-pos", !tiny && v > 0);
      el.classList.toggle("is-neg", !tiny && v < 0);
    });
  }
  function watchSideBalances(nav){
    let timer = null;
    const later = (ms) => { clearTimeout(timer); timer = setTimeout(() => loadSideBalances(nav), ms); };
    // 等登入、成員資料好了再抓
    let tries = 0;
    (function wait(){ if(window.myMember && window.sb) loadSideBalances(nav); else if(++tries < 40) setTimeout(wait, 500); })();
    ["myBalanceAmt", "balanceChartWrap"].forEach(id => {
      const el = document.getElementById(id);
      if(el) new MutationObserver(() => later(800)).observe(el, { childList: true, subtree: true, characterData: true });
    });
    document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible") later(300); });
    if(desktop.addEventListener) desktop.addEventListener("change", () => { if(desktop.matches) later(0); });
  }

  function build(){
    if(document.querySelector(".sb-side-nav") || typeof sbIcon !== "function") return;
    const readShown = () => { try { return JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null") || ["TWD"]; } catch(e){ return ["TWD"]; } };
    const curCode = here.startsWith("cur:") ? here.slice(4) : null;
    const listFor = shown => (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).filter(c => shown.includes(c.code) || c.code === curCode);
    const link = (href, key, iconHtml, label, extra) =>
      `<a href="${href}" title="${escapeHtml(label)}" data-key="${key}"${key === here ? ' class="is-current" aria-current="page"' : ""}><span class="sb-side-ico">${iconHtml}</span><span class="sb-side-text">${escapeHtml(label)}</span>${extra || ""}</a>`;
    // 幣別頁：目前幣別底下列出「總表、紀錄」（電腦版取代頁面上那排分頁；支出、還款在「＋ 記一筆」）
    const subTabs = curCode ? Array.from(document.querySelectorAll("#mainAppTabs .app-tab:not(.app-tab-hidden)")) : [];
    const subHTML = subTabs.length ? `<div class="sb-side-sub">${subTabs.map((tab, i) => `<button type="button" data-tab="${tab.dataset.tab}" title="${escapeHtml(tab.dataset.i18n ? t(tab.dataset.i18n) : tab.textContent.trim())}"><span>${escapeHtml(tab.dataset.i18n ? t(tab.dataset.i18n) : tab.textContent.trim())}</span><kbd>${i + 1}</kbd></button>`).join("")}</div>` : "";
    const cursHTML = shown => listFor(shown).map(c => link("currency.html?c=" + encodeURIComponent(c.code), "cur:" + c.code,
      (typeof currencyFlagImgHTML === "function" && currencyFlagImgHTML(c.code)) || sbIcon("globe"), c.label, `<span class="sb-side-bal" data-bal="${c.code}"></span>`) + (c.code === curCode ? subHTML : "")).join("");
    const nav = document.createElement("nav");
    nav.className = "sb-side-nav";
    nav.setAttribute("aria-label", t("nav.mainLabel"));
    nav.innerHTML = `
      <a class="sb-side-brand" href="summary.html">
        <svg class="app-logo" viewBox="0 0 512 512" aria-hidden="true"><path class="s1" d="M256,238 L118.5,138.1 A170,170 0 0,1 393.5,138.1 Z"/><path class="s2" d="M271.6,265 L426.9,195.9 A170,170 0 0,1 289.4,434.1 Z"/><path class="s3" d="M240.4,265 L222.6,434.1 A170,170 0 0,1 85.1,195.9 Z"/></svg>
        <span>Splitbill</span>
      </a>
      ${link("../group/index.html", "group", sbIcon("users"), t("nav.group"))}
      <button type="button" class="sb-side-quick" title="${escapeHtml(t("summary.quickExpFabText"))} (N)"><span class="sb-side-ico">${sbIcon("plus")}</span><span class="sb-side-text">${escapeHtml(t("summary.quickExpFabText"))}</span><kbd>N</kbd></button>
      ${link("summary.html", "home", sbIcon("grid"), t("common.overview"), "<kbd>H</kbd>")}
      <p class="sb-side-label">${escapeHtml(t("nav.currencies"))}</p>
      <div class="sb-side-curs">${cursHTML(readShown())}</div>
      <p class="sb-side-label">${escapeHtml(t("nav.tools"))}</p>
      ${link("recurring.html", "recurring", sbIcon("repeat"), t("recurring.title"))}
      <div class="sb-side-profile"><div class="sb-side-profile-me"></div></div>
      <button type="button" class="sb-side-notif" hidden><span class="sb-side-ico">${sbIcon("bell")}</span><span class="sb-side-text">${escapeHtml(t("shared.notifLabel"))}</span><span class="sb-side-badge" hidden></span></button>
      <div class="sb-side-foot">
        ${link("settings.html", "settings", sbIcon("gear"), t("common.settings"))}
        <button type="button" class="sb-theme-btn sb-side-theme" title="${escapeHtml(t("shared.themeToggleAria"))}" aria-label="${escapeHtml(t("shared.themeToggleAria"))}"><span class="sb-ico" style="--ico:var(--ico-${document.documentElement.getAttribute("data-theme") === "dark" ? "sun" : "moon"})" aria-hidden="true"></span></button>
      </div>
      <button type="button" class="sb-side-logout"><span class="sb-side-ico"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg></span><span class="sb-side-text">${escapeHtml(t("common.logout"))}</span></button>
      <button type="button" class="sb-side-keys">${escapeHtml(t("shortcuts.title"))} <kbd>?</kbd></button>`;
    document.body.appendChild(nav);
    document.body.classList.add("has-side-nav");
    placeProfile(nav.querySelector(".sb-side-profile-me"));
    nav.querySelector(".sb-side-quick").addEventListener("click", sbStartQuickExpense);
    nav.querySelector(".sb-side-keys").addEventListener("click", () => window.sbShowShortcuts && window.sbShowShortcuts());
    // 幣別分頁子項目：點了等於點頁面上的分頁；目前在哪一頁跟著反白
    if(subTabs.length){
      const syncSub = () => {
        const active = document.querySelector("#mainAppTabs .app-tab.active");
        nav.querySelectorAll(".sb-side-sub button").forEach(b => {
          const on = !!active && b.dataset.tab === active.dataset.tab;
          b.classList.toggle("is-current", on);
          if(on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
        });
      };
      nav.addEventListener("click", e => {
        const b = e.target.closest(".sb-side-sub button[data-tab]");
        const tab = b && document.querySelector(`#mainAppTabs .app-tab[data-tab="${b.dataset.tab}"]`);
        if(!tab) return;
        tab.click();
        window.scrollTo({ top: 0, behavior: "auto" });
      });
      subTabs.forEach(tab => new MutationObserver(syncSub).observe(tab, { attributes: true, attributeFilter: ["class"] }));
      syncSub();
      nav._syncSub = syncSub;
    }
    watchSideBalances(nav);
    // 顯示哪些幣別是登入後才從帳號讀到的（換新裝置第一次打開時本機還沒有），
    // 讀到後各頁會呼叫 renderSplitbillNav，那時把這一段重畫，不用等重新整理。
    let lastShown = JSON.stringify(listFor(readShown()).map(c => c.code));
    window.sbSideNavRefresh = () => {
      const codes = JSON.stringify(listFor(readShown()).map(c => c.code));
      if(codes === lastShown) return;
      lastShown = codes;
      nav.querySelector(".sb-side-curs").innerHTML = cursHTML(readShown());
      if(nav._syncSub) nav._syncSub();
      loadSideBalances(nav);
    };
    addEventListener("storage", e => { if(e.key === "splitbill-shown-currencies") window.sbSideNavRefresh(); });
    // 通知：設定上面獨立一列，點了打開跟鈴鐺同一個通知視窗；未讀數字照抄鈴鐺上的。
    // 鈴鐺是登入後才裝上去的，所以等它出現再接上；電腦版頁首的鈴鐺由 CSS 藏起來。
    const notifRow = nav.querySelector(".sb-side-notif");
    const bellHost = document.getElementById("notificationBellContainer");
    if(bellHost){
      const hook = () => {
        const bell = document.getElementById("notifBellBtn");
        const src = document.getElementById("notifBadge");
        if(!bell || notifRow.dataset.ready) return;
        notifRow.dataset.ready = "1";
        notifRow.hidden = false;
        notifRow.addEventListener("click", e => { e.stopPropagation(); bell.click(); });
        const badge = notifRow.querySelector(".sb-side-badge");
        const sync = () => { badge.textContent = src ? src.textContent : ""; badge.hidden = !src || src.classList.contains("hidden") || !src.textContent.trim(); };
        if(src) new MutationObserver(sync).observe(src, { attributes: true, childList: true, characterData: true, subtree: true });
        sync();
      };
      hook();
      if(!notifRow.dataset.ready) new MutationObserver((m, obs) => { hook(); if(notifRow.dataset.ready) obs.disconnect(); }).observe(bellHost, { childList: true, subtree: true });
    }
    nav.querySelector(".sb-side-logout").addEventListener("click", async () => {
      const own = document.getElementById("logoutBtn");
      if(own){ own.click(); return; }
      try { localStorage.removeItem(LOGIN_TIME_KEY); } catch(e){}
      try { if(window.sb) await window.sb.auth.signOut(); } catch(e){}
      location.href = "index.html";
    });
    // 首頁上「活動」捷徑的未看數字，選單上也顯示一份
    const src = document.getElementById("homeEventsBadge");
    const evLink = nav.querySelector('a[href="/group/events.html"]');
    if(src && evLink){
      const badge = document.createElement("span");
      badge.className = "sb-side-badge";
      evLink.appendChild(badge);
      const sync = () => { badge.textContent = src.textContent; badge.hidden = src.classList.contains("hidden") || !src.textContent.trim(); };
      new MutationObserver(sync).observe(src, { attributes: true, childList: true, characterData: true, subtree: true });
      sync();
    }
  }
  window.sbBuildSideNav = build;
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build();
})();

// ============================================================
// 開頁先把位置留好（v1056）：記住上次這幾塊畫好之後各有多高，下次開頁、資料還沒到之前就先佔住，
// 下面的東西才不會一直被往下推（手快會按錯）。資料畫上去的那一刻放掉，內容多高就多高。
// sbPlace.hold(清單)：頁面裡、那幾塊的後面馬上呼叫；sbPlace.free(id)：那一塊的內容畫好時呼叫。
// ============================================================
window.sbPlace = (function(){
  const page = (location.pathname.split("/").pop() || "").toLowerCase();
  const key = "sb_place:" + page + ":" + (page === "currency.html" ? sbNavCurrency() : "");
  const group = () => { try { return (JSON.parse(localStorage.getItem(SB_LAST_GROUP_KEY) || "null") || {}).g || ""; } catch(e){ return ""; } };
  let ids = [];
  const held = new Set(), wasHidden = new Set();
  function read(){
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null");
      // 換了群組、換了螢幕寬度（轉橫向、換電腦視窗大小）、換了語言，高度就不準了
      return v && v.g === group() && Math.abs(v.w - window.innerWidth) < 2 && v.l === getLang() ? v.h : null;
    } catch(e){ return null; }
  }
  function hold(list){
    if(document.documentElement.classList.contains("sb-embed")) return held;   // 嵌在群組首頁的「記一筆」：內容看不到
    ids = list;
    const h = read();
    if(h) list.forEach(id => {
      const el = document.getElementById(id), n = Number(h[id]) || 0;
      if(!el || n < 8 || n > 2400) return;
      held.add(id);
      if(el.classList.contains("hidden")) wasHidden.add(id);
      el.style.minHeight = n + "px";
      el.classList.add("sb-held");
      el.classList.remove("hidden");
    });
    // 過一陣子還沒畫上來（離線、讀不到）就不要一直空著
    if(held.size) setTimeout(() => Array.from(held).forEach(id => { free(id); if(wasHidden.has(id)) document.getElementById(id).classList.add("hidden"); }), 8000);
    const later = () => setTimeout(save, 5000);
    if(document.readyState === "complete") later(); else window.addEventListener("load", later);
    window.addEventListener("pagehide", save);
    return held;
  }
  function free(id){
    if(!held.has(id)) return;
    held.delete(id);
    const el = document.getElementById(id);
    if(!el) return;
    el.style.minHeight = "";
    el.classList.remove("sb-held");
  }
  function save(){
    // 還有沒畫好的（這次沒讀到資料）：不要把不準的高度記下來
    if(!ids.length || held.size || !window.myMember) return;
    const h = {}, old = read() || {};
    ids.forEach(id => {
      const el = document.getElementById(id);
      if(!el) return;
      const n = el.closest(".app-panel:not(.active)") ? old[id] : el.offsetHeight;   // 在沒打開的分頁裡：沿用上次的
      if(n) h[id] = n;
    });
    if(!Object.keys(h).length) return;
    try { localStorage.setItem(key, JSON.stringify({ g: group(), w: window.innerWidth, l: getLang(), h })); } catch(e){}
  }
  return { hold, free, save, isHeld: id => held.has(id) };
})();
// 頁面內容後面馬上呼叫（大支的程式還沒下載完）：第一個畫面就有底部列／側邊選單、派派、選好的語言和留好的位子
window.sbFirstPaint = function(keep){
  const step = (fn) => { try { fn(); } catch(e){ console.error("first paint", e); } };
  if(getLang() !== "zh-Hant" && window.applyI18n) step(() => window.applyI18n());
  step(sbBuildPageNav);
  step(() => window.sbBuildSideNav && window.sbBuildSideNav());
  step(() => { if(window.sbPai) window.sbPai.idleLogo(); });
  if(keep) step(() => window.sbPlace.hold(keep));
};

// ============================================================
// 記一筆：首頁開快速記帳視窗、幣別頁切到「支出」表單，其他頁回首頁直接打開快速記帳。
// 側邊選單的「記一筆」和鍵盤 N 都用這個。
// ============================================================
function sbStartQuickExpense(){
  sbOpenAddForm();
}
window.sbStartQuickExpense = sbStartQuickExpense;

// ============================================================
// 鍵盤快捷鍵（電腦）：N 記一筆、H 回首頁、幣別頁 1–4 切分頁、/ 搜尋紀錄、? 看說明。
// 正在打字、按著 Ctrl/⌘/Alt、或有彈窗開著的時候不作用（? 除外的都是）。
// ============================================================
(function initShortcuts(){
  const page = /\/splitbill\//.test(location.pathname) ? (location.pathname.split("/").pop() || "").toLowerCase() : "";   // 只認 Splitbill 自己的頁面（群組首頁也有 settings.html）
  if(!["summary.html", "currency.html", "settings.html", "recurring.html", "events.html"].includes(page)) return;
  const typing = el => el && (el.isContentEditable || /^(input|textarea|select)$/i.test(el.tagName));

  function showHelp(){
    let m = document.getElementById("sbKeysModal");
    if(!m){
      const row = (keys, label) => `<li><span>${keys.map(k => `<kbd>${escapeHtml(k)}</kbd>`).join(" ")}</span><span>${escapeHtml(label)}</span></li>`;
      m = document.createElement("div");
      m.className = "calc-modal sb-keys-modal";
      m.id = "sbKeysModal";
      m.innerHTML = `<div class="calc-card card sb-keys-card" role="dialog" aria-modal="true" aria-labelledby="sbKeysTitle">
        <div class="calc-header"><span class="calc-header-name" id="sbKeysTitle">${escapeHtml(t("shortcuts.title"))}</span><button type="button" class="calc-close" id="sbKeysCloseBtn" aria-label="${escapeHtml(t("common.close"))}">✕</button></div>
        <ul class="sb-keys-list">
          ${row(["N"], t("shortcuts.quick"))}
          ${row(["H"], t("shortcuts.home"))}
          ${row(["1", "2"], t("shortcuts.tabs"))}
          ${row(["/"], t("shortcuts.search"))}
          ${row(["Esc"], t("shortcuts.close"))}
          ${row(["?"], t("shortcuts.help"))}
        </ul>
      </div>`;
      document.body.appendChild(m);
      m.querySelector("#sbKeysCloseBtn").addEventListener("click", () => m.classList.remove("show"));
    }
    m.classList.add("show");
  }
  window.sbShowShortcuts = showHelp;

  document.addEventListener("keydown", e => {
    if(e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || typing(e.target)) return;
    if(e.key === "?"){ e.preventDefault(); showHelp(); return; }
    if(document.querySelector(".calc-modal.show, .calc-modal.open, .af-backdrop")) return;
    const k = e.key.toLowerCase();
    if(k === "n"){ e.preventDefault(); sbStartQuickExpense(); return; }
    if(k === "h"){ if(page !== "summary.html"){ e.preventDefault(); location.href = "summary.html"; } return; }
    if(page === "currency.html" && /^[1-2]$/.test(e.key)){
      const tab = document.querySelectorAll("#mainAppTabs .app-tab:not(.app-tab-hidden)")[Number(e.key) - 1];
      if(tab){ e.preventDefault(); tab.click(); window.scrollTo({ top: 0, behavior: "auto" }); }
      return;
    }
    if(e.key === "/" && page === "currency.html"){
      const hist = document.querySelector('#mainAppTabs .app-tab[data-tab="history"]');
      const inp = document.getElementById("historyLiveSearch");
      if(hist && inp){
        e.preventDefault();
        if(!hist.classList.contains("active")) hist.click();
        setTimeout(() => { inp.focus(); inp.select(); }, 60);
      }
    }
  });
})();

// ============================================================
// 派派：太久沒還錢就開始情勒的吉祥物（2026-11）
//
// 欠款天數 = 你欠某人的錢「從哪天開始一直沒還清」（buildDebtMatrix 記的 __since），
// 跟欠款表是同一套計算。取最久的那筆，依天數分四級：
//   14 天開始出現 → 30 天 → 60 天 出現裂痕 → 90 天 裂開掉一片（表情跟著當天那句台詞）
// 台詞每天換一句。「明天再說」：今天先不出現，但隔天會記仇；拖越多次越酸。
// 沒有欠人、只有別人欠你很久（30 天以上）時，派派問要不要幫你催——按了才會去，不會自動催。
// ============================================================
const SB_NAG_LEVELS = [14, 30, 60, 90];
function sbNagLevel(days){ let lv = 0; SB_NAG_LEVELS.forEach((d, i) => { if(days >= d) lv = i + 1; }); return lv; }
// 嚴重程度 = 天數 × 金額權重。金額先換成台幣，NT$1,000 權重 1（門檻就是 14／30／60／90 天）；
// 越多越快升級（最多 2 倍：NT$4,000 以上 7 天就出現），越少越慢（最少 0.5 倍：NT$250 以下要 28 天）。
function sbNagWeight(amount, currency){
  const twd = typeof convertToTWD === "function" ? Number(convertToTWD(amount, currency)) || amount : amount;
  return Math.min(2, Math.max(0.5, Math.sqrt(Math.max(0, twd) / 1000)));
}

// 一整顆派長出臉。level 決定派本身（3 = 出現裂痕、4 = 裂開掉一片），mood 決定表情（跟著台詞走）。
// 線條類的五官都是「白線＋深色描邊」，淺色、深色模式的派上都看得清楚。
const SB_PIE_MOODS = ["smile", "sweet", "sideeye", "stare", "smirk", "angry", "furious", "shock", "cry", "sob", "sinister", "dead", "joy", "sleep"];
// 看過哪些表情（設定頁的派派圖鑑用）。preview＝設定頁、圖鑑自己畫的，不算看過
function sbPaiMarkSeen(mood){
  try {
    const seen = JSON.parse(localStorage.getItem("sb-pai-seen") || "[]");
    if(!seen.includes(mood)){ seen.push(mood); localStorage.setItem("sb-pai-seen", JSON.stringify(seen)); }
  } catch(e){}
}
// 派派的衣櫃：看過幾種表情就解鎖一件，選了之後到處都戴著
const SB_PIE_OUTFITS = [
  { id: "bow", need: 0 }, { id: "shades", need: 4 }, { id: "scarf", need: 7 }, { id: "beret", need: 10 }, { id: "crown", need: 14 }
];
function sbPaiSeenCount(){
  try { return JSON.parse(localStorage.getItem("sb-pai-seen") || "[]").filter(m => SB_PIE_MOODS.includes(m)).length; } catch(e){ return 0; }
}
// 目前穿的那件（還沒解鎖或沒選就是空的）
function sbPaiOutfit(){
  let id = "";
  try { id = localStorage.getItem("sb-pai-outfit") || ""; } catch(e){}
  const o = SB_PIE_OUTFITS.find(x => x.id === id);
  return o && sbPaiSeenCount() >= o.need ? id : "";
}
// 墨鏡在這幾個表情戴在眼睛上，其他表情推到頭頂，表情才看得到
const SB_PIE_SHADES_ON = ["smile", "sweet", "smirk", "sinister", "joy"];
function sbPieOutfitSVG(id, mood){
  const g = body => '<g class="sb-pie-acc sb-pie-outfit" aria-hidden="true">' + body + '</g>';
  const lens = 'fill="#1E1B3A" stroke="#0E0C22" stroke-width=".8"';
  switch(id){
    case "bow": return g('<path d="M45 9 L39 4.5 Q37.5 9 39 13.5 Z M45 9 L51 4.5 Q52.5 9 51 13.5 Z" fill="#E4466F"/><circle cx="45" cy="9" r="2.3" fill="#C42E57"/>');
    case "shades": return SB_PIE_SHADES_ON.includes(mood)
      ? g('<rect x="16.5" y="26.5" width="13.5" height="9" rx="3.6" ' + lens + '/><rect x="34" y="26.5" width="13.5" height="9" rx="3.6" ' + lens + '/><path d="M30 29.5 Q32 28 34 29.5" stroke="#0E0C22" stroke-width="1.4" fill="none"/><path d="M18.5 28.5 l3 0 M36 28.5 l3 0" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>')
      : g('<g transform="translate(0 -18) rotate(-6 32 30)"><rect x="18" y="27" width="12" height="7.5" rx="3.2" ' + lens + '/><rect x="34" y="27" width="12" height="7.5" rx="3.2" ' + lens + '/><path d="M30 29.8 Q32 28.6 34 29.8" stroke="#0E0C22" stroke-width="1.3" fill="none"/></g>');
    case "scarf": return g('<path d="M12 47 Q32 58 52 47 L54 52 Q32 64 10 52 Z" fill="#E0442E"/><path d="M16 49.5 l1.5 4.6 M22 51.8 l1 4.8 M28 52.8 l.4 5 M34 52.8 l-.4 5 M40 51.8 l-1 4.8 M46 49.5 l-1.5 4.6" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/><path d="M44 53 L48 64 L53 62 L49 51.5 Z" fill="#C7352A"/>');
    case "beret": return g('<path d="M12 13 Q14 1 34 1 Q52 2 50 12 Q34 9 12 13 Z" fill="#3B3F86"/><path d="M12 13 Q34 9 50 12" stroke="#2A2D66" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M32 1 L33 -3" stroke="#3B3F86" stroke-width="2.2" stroke-linecap="round"/>');
    case "crown": return g('<path d="M20 12 L19 -1 L25.5 5 L32 -4 L38.5 5 L45 -1 L44 12 Z" fill="#F2C94C" stroke="#C99A1E" stroke-width=".9" stroke-linejoin="round"/><circle cx="32" cy="7" r="1.9" fill="#E24B4A"/><circle cx="24.5" cy="8.4" r="1.3" fill="#5BA7E0"/><circle cx="39.5" cy="8.4" r="1.3" fill="#5BA7E0"/>');
    default: return "";
  }
}
// 天氣配件（只有標題旁那顆派派戴）：sb-pai-weather 由 paipai.js 一小時查一次，超過三小時就當作不知道
function sbPaiWeatherKind(){
  try {
    const w = JSON.parse(localStorage.getItem("sb-pai-weather") || "null");
    return w && Date.now() - w.ts < 3 * 3600 * 1000 ? (w.kind || "") : "";
  } catch(e){ return ""; }
}
function sbPieWeatherSVG(kind){
  const g = body => '<g class="sb-pie-acc sb-pie-wx is-' + kind + '" aria-hidden="true">' + body + '</g>';
  switch(kind){
    case "rain": return g('<path d="M30 6 Q44 -14 62 2 Q58 0 55 3 Q52 0 48.5 3.4 Q45 .8 41.5 4.6 Q37.5 2.6 34.5 6.8 Q32.5 5 30 6 Z" fill="#5BA7E0" stroke="#3E7FB8" stroke-width=".8" stroke-linejoin="round"/><path d="M46 -4 L57 40 Q58 44 61 43" stroke="#4A3B2A" stroke-width="1.7" fill="none" stroke-linecap="round"/><path class="sb-pie-drop" d="M8 16 q-1.6 3 0 3.6 q1.6 -.6 0 -3.6 Z M4 30 q-1.6 3 0 3.6 q1.6 -.6 0 -3.6 Z" fill="#7FB2EA"/>');
    case "hot": return g('<path class="sb-pie-drop" d="M49.5 15 q-3 5.4 0 6.6 q3 -1.2 0 -6.6 Z M54.5 22 q-2.2 4 0 4.8 q2.2 -.8 0 -4.8 Z" fill="#7FB2EA" stroke="#fff" stroke-width=".6"/><circle cx="57" cy="4" r="4.4" fill="#F2B544"/><path d="M57 -3 v2.2 M57 9 v2.2 M50 4 h2.2 M61.8 4 h2.2 M52 -1 l1.5 1.5 M60.5 7.5 l1.5 1.5 M62 -1 l-1.5 1.5 M53.5 7.5 l-1.5 1.5" stroke="#F2B544" stroke-width="1.2" stroke-linecap="round"/>');
    case "cold": return g('<path d="M10 17 Q11 -2 32 -2 Q53 -2 54 17 Z" fill="#5A7FD6"/><rect x="8.5" y="13" width="47" height="6.5" rx="3.2" fill="#3F5FB4"/><path d="M14 14.2 v4 M19 14.2 v4 M24 14.2 v4 M29 14.2 v4 M34 14.2 v4 M39 14.2 v4 M44 14.2 v4 M49 14.2 v4" stroke="#fff" stroke-opacity=".35" stroke-width="1"/><circle cx="32" cy="-3.5" r="4.4" fill="#F6F2FA" stroke="#C9C2DA" stroke-width=".8"/>');
    default: return "";
  }
}
// 配件只戴一件：節日 → 天氣（只有標題旁）→ 衣櫃。opts.outfit 指定時（衣櫃預覽）就照指定的畫
function sbPieAccessory(mood, opts){
  opts = opts || {};
  const hol = sbPieHolidaySVG();
  if(hol && opts.outfit == null) return hol;
  if(opts.weather){ const w = sbPieWeatherSVG(sbPaiWeatherKind()); if(w) return w; }
  const outfit = opts.outfit != null ? opts.outfit : sbPaiOutfit();
  return outfit && outfit !== "none" ? sbPieOutfitSVG(outfit, mood) : "";
}
// 節日期間派派頭上的小配件（跟著 holiday.js 掛在 <html> 的 data-holiday）
function sbPieHolidaySVG(){
  const id = document.documentElement.getAttribute("data-holiday");
  const g = body => '<g class="sb-pie-acc" aria-hidden="true">' + body + '</g>';
  switch(id){
    case "christmas": return g('<path d="M19 12 Q30 -3 46 8 L50 14 Q34 6 19 12 Z" fill="#D8343A"/><rect x="17" y="10" width="31" height="5" rx="2.5" fill="#fff" stroke="#D9D6E8" stroke-width=".6"/><circle cx="51" cy="15" r="3.2" fill="#fff" stroke="#D9D6E8" stroke-width=".6"/>');
    case "newyear": return g('<path d="M25 11 L32 -6 L39 11 Z" fill="#E3C675"/><path d="M27.5 5 L36.5 5 M29.5 0 L34.5 0" stroke="#8C6A12" stroke-width="1.6"/><circle cx="32" cy="-6" r="2.4" fill="#C0272D"/>');
    case "lunar": return g('<rect x="25" y="-2" width="14" height="14" rx="1.5" transform="rotate(45 32 5)" fill="#C0272D"/><path d="M29 5 H35 M32 2 V8" stroke="#E0A526" stroke-width="1.6" stroke-linecap="round"/>');
    case "lantern": return g('<path d="M32 -4 V1" stroke="#7A3A12" stroke-width="1.2"/><ellipse cx="32" cy="6" rx="7" ry="6" fill="#E0442E"/><path d="M28 1.6 H36 M28 10.4 H36" stroke="#E0A526" stroke-width="1.6"/><path d="M32 12 V15" stroke="#E0A526" stroke-width="1.2"/>');
    case "valentine": return g('<path d="M44 12 C40 7 44 2 48 5 C52 2 56 7 52 12 L48 16 Z" fill="#E4466F"/>');
    case "dragonboat": return g('<path d="M9 18 Q32 4 55 18" stroke="#D8343A" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M53 17 l6 3 M53 17 l5 -2" stroke="#D8343A" stroke-width="2" stroke-linecap="round"/>');
    case "qixi": return g('<path d="M47 3 l1.8 4 l4.2 .6 l-3 3 l.8 4.2 l-3.8 -2 l-3.8 2 l.8 -4.2 l-3 -3 l4.2 -.6 Z" fill="#F2C94C"/><circle cx="15" cy="8" r="1.4" fill="#F2C94C"/>');
    case "midautumn": return g('<path d="M22 12 Q18 -2 23 -3 Q27 -2 27 11 Z M37 11 Q37 -2 41 -3 Q46 -2 42 12 Z" fill="#F6F2FA" stroke="#C9C2DA" stroke-width=".8"/><path d="M23.4 9 Q22 2 23.4 0 M40.6 9 Q42 2 40.6 0" stroke="#F4A7C0" stroke-width="1.6" stroke-linecap="round" fill="none"/>');
    case "halloween": return g('<path d="M12 13 Q32 7 52 13 Q32 15 12 13 Z" fill="#2E2340"/><path d="M22 12 L33 -7 L42 11 Z" fill="#2E2340"/><path d="M23.5 9 Q33 6 41 8.5" stroke="#F08A24" stroke-width="2" fill="none"/>');
    default: return "";
  }
}
// 使用者自己的派派照片（2026-12）：每種表情可以各放一張，只存在這台裝置（localStorage sb-pai-photos）。
// 存的是 { mood: { src: dataURL, free: true＝去背圖不裁圓 } }。
// 主要是微笑那張：沒放的表情就借微笑的照片（沒有微笑才借同一類的、再沒有就隨便一張），
// 借來的照片右下角貼一個小表情，看得出派派現在的心情。
const SB_PAI_PHOTO_KEY = "sb-pai-photos";
const SB_PAI_MOOD_GROUPS = [
  ["smile", "sweet", "joy", "sleep"],
  ["sideeye", "stare", "smirk", "sinister"],
  ["angry", "furious"],
  ["shock", "cry", "sob", "dead"]
];
const SB_PAI_MOOD_EMOJI = { smile: "🙂", sweet: "☺️", sideeye: "😒", stare: "😐", smirk: "😏", angry: "😠", furious: "🤬",
  shock: "😱", cry: "😢", sob: "😭", sinister: "😈", dead: "😵", joy: "🥳", sleep: "😴" };
// 照片存在 IndexedDB（v1012 起；之前放 localStorage，會跟記帳資料搶那 5 MB）。
// 畫派派要同步拿得到，所以整份放在記憶體（sbPaiPhotoCache），開頁時從 IndexedDB 讀進來，
// 讀好之前 sbPaiPhotosReady() 還沒完成、sbPaiPhotos() 是空的；改的時候先改記憶體、再排隊寫回去。
// 讀好時發 "sb-pai-photos-changed"，畫好的派派（標題旁、圖鑑）會重畫成照片。
// sb-pai-has-photos：這台有照片的記號（同步讀得到），讀好之前標題旁先畫一個空的圓，不會先閃一下派派。
const SB_PAI_DB = "sb-pai", SB_PAI_STORE = "kv";
let sbPaiPhotoCache = {}, sbPaiPhotoLoaded = false, sbPaiDbP = null, sbPaiWriteChain = Promise.resolve();
function sbPaiDb(){
  if(!sbPaiDbP){
    sbPaiDbP = new Promise((ok, bad) => {
      if(!window.indexedDB) return bad(new Error("no indexedDB"));
      const req = indexedDB.open(SB_PAI_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(SB_PAI_STORE);
      req.onsuccess = () => ok(req.result);
      req.onerror = () => bad(req.error);
      req.onblocked = () => bad(new Error("blocked"));
    });
    sbPaiDbP.catch(() => {});
  }
  return sbPaiDbP;
}
function sbPaiDbDo(mode, fn){
  return sbPaiDb().then(db => new Promise((ok, bad) => {
    const tx = db.transaction(SB_PAI_STORE, mode);
    const out = fn(tx.objectStore(SB_PAI_STORE));
    tx.oncomplete = () => ok(out && "result" in out ? out.result : undefined);
    tx.onerror = () => bad(tx.error);
    tx.onabort = () => bad(tx.error || new Error("abort"));
  }));
}
const sbPaiHasMark = on => { try { if(on) localStorage.setItem("sb-pai-has-photos", "1"); else localStorage.removeItem("sb-pai-has-photos"); } catch(e){} };
const sbPaiLegacy = () => { try { return JSON.parse(localStorage.getItem(SB_PAI_PHOTO_KEY) || "null"); } catch(e){ return null; } };
let sbPaiUseLS = false; // 沒有 IndexedDB（少數瀏覽器的無痕模式）：退回 localStorage
const sbPaiReadyP = (async () => {
  let v = null;
  try {
    v = await sbPaiDbDo("readonly", st => st.get("photos"));
    const old = sbPaiLegacy();
    if(old && Object.keys(old).length){
      // 舊版放在 localStorage：搬進 IndexedDB（兩邊都有就以 IndexedDB 為準），寫好才刪
      if(!v || !Object.keys(v).length){ v = old; await sbPaiDbDo("readwrite", st => st.put(v, "photos")); }
      try { localStorage.removeItem(SB_PAI_PHOTO_KEY); } catch(e){}
    }
  } catch(e){
    console.warn("派派照片改用 localStorage（IndexedDB 不能用）：", e);
    sbPaiUseLS = true;
    v = sbPaiLegacy();
  }
  // 讀的時候已經有人改過（極少數：讀好之前就存了照片）：以記憶體為準
  if(!sbPaiPhotoLoaded) sbPaiPhotoCache = Object.assign({}, v || {}, sbPaiPhotoCache);
  sbPaiPhotoLoaded = true;
  sbPaiHasMark(Object.keys(sbPaiPhotoCache).length > 0);
  if(Object.keys(sbPaiPhotoCache).length || localStorage.getItem("sb-pai-use-photos") === "1"){
    const fire = () => {
      // 讀好之前畫的占位圓：照原本的表情、選項重畫一次
      document.querySelectorAll("svg.sb-pie-photo-wait").forEach(el => {
        let o = {};
        try { o = JSON.parse(el.getAttribute("data-opts") || "{}") || {}; } catch(e){}
        const tmp = document.createElement("div");
        tmp.innerHTML = sbPieMascotSVG(Number(el.getAttribute("data-level")) || 0, el.getAttribute("data-mood") || "smile", true, o);
        if(tmp.firstElementChild) el.replaceWith(tmp.firstElementChild);
      });
      document.dispatchEvent(new Event("sb-pai-photos-changed"));
    };
    if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", fire); else fire();
  }
})();
function sbPaiPhotosReady(){ return sbPaiReadyP; }
function sbPaiPhotos(){ return sbPaiPhotoCache; }
// 存一張（photo＝null 就刪掉）。記憶體馬上改好；寫進 IndexedDB 排隊做，寫失敗（空間滿了）會發 "sb-pai-photos-save-failed"
function sbPaiSetPhoto(mood, photo){
  const all = Object.assign({}, sbPaiPhotoCache);
  if(photo) all[mood] = photo; else delete all[mood];
  if(sbPaiUseLS){
    try {
      if(Object.keys(all).length) localStorage.setItem(SB_PAI_PHOTO_KEY, JSON.stringify(all));
      else localStorage.removeItem(SB_PAI_PHOTO_KEY);
    } catch(e){ return false; }
  } else {
    const snap = all;
    sbPaiWriteChain = sbPaiWriteChain.then(() => sbPaiReadyP).then(() => sbPaiDbDo("readwrite", st => st.put(snap, "photos")))
      .catch(e => { console.warn("派派照片存不進去：", e); document.dispatchEvent(new Event("sb-pai-photos-save-failed")); });
  }
  sbPaiPhotoCache = all;
  sbPaiHasMark(Object.keys(all).length > 0);
  return true;
}
// 照片還在讀、但這台有照片：先畫空的圓占位置
function sbPaiPhotoPending(){
  if(sbPaiPhotoLoaded) return false;
  try { return localStorage.getItem("sb-pai-has-photos") === "1" && localStorage.getItem("sb-pai-use-photos") === "1"; } catch(e){ return false; }
}
// 設定頁「派派的樣子」：派派（預設）／我的照片。切回派派時照片留著，隨時可以再切回來
function sbPaiUsePhotos(){
  try { return localStorage.getItem("sb-pai-use-photos") === "1"; } catch(e){ return false; }
}
// 這個表情要用的照片：{ src, free, borrowed }；沒選「我的照片」或一張都沒放就是 null（照畫原本的派派）
function sbPaiPhotoFor(mood){
  if(!sbPaiUsePhotos()) return null;
  const all = sbPaiPhotos();
  if(all[mood]) return Object.assign({ borrowed: false }, all[mood]);
  const keys = Object.keys(all).filter(k => all[k] && all[k].src);
  if(!keys.length) return null;
  // 大部分人只放微笑那張：沒放的表情先用微笑；沒有微笑才借同一類的，再沒有就隨便一張
  const group = SB_PAI_MOOD_GROUPS.find(g => g.includes(mood)) || [];
  const k = all.smile ? "smile" : (group.find(m => all[m]) || keys[0]);
  return Object.assign({ borrowed: true }, all[k]);
}
// 配件位置（照片的頭大小、位置都不一樣）：{ x, y 位移（64 格座標）, s 大小倍率, r 旋轉角度 }
// 每張照片各自存在 sb-pai-photos[mood].fit；借別人照片的表情就用那張的。這裡是沒調過時的預設（舊版存的整體設定）
function sbPaiAccFit(){
  try {
    const f = JSON.parse(localStorage.getItem("sb-pai-acc-fit") || "null");
    if(f && isFinite(f.x) && isFinite(f.y) && isFinite(f.s)) return { x: f.x, y: f.y, s: f.s, r: isFinite(f.r) ? f.r : 0 };
  } catch(e){}
  return { x: 0, y: 0, s: 1, r: 0 };
}
// 所有配件包一層 transform：以派的中心（32, 33）旋轉、縮放再位移。fit 有給就用（調整時的即時預覽）
function sbPaiFitAcc(acc, fit){
  if(!acc) return "";
  const f = fit || sbPaiAccFit();
  const rot = f.r || 0;
  if(!isFinite(f.x) || !isFinite(f.y) || !isFinite(f.s)) return acc;
  if(!f.x && !f.y && f.s === 1 && !rot) return acc;
  return '<g transform="translate(' + (32 + f.x) + " " + (33 + f.y) + ") rotate(" + rot + ") scale(" + f.s + ') translate(-32 -33)">' + acc + "</g>";
}
// 照片版派派：同樣 64×64，配件、裂痕照樣疊上去
let sbPiePhotoSeq = 0;
function sbPiePhotoSVG(level, mood, ph, opts){
  const id = "sbPiePh" + (++sbPiePhotoSeq);
  const img = ph.free
    ? '<image href="' + ph.src + '" x="5" y="6" width="54" height="54" preserveAspectRatio="xMidYMid meet"/>'
    : '<clipPath id="' + id + '"><circle cx="32" cy="33" r="26"/></clipPath><image href="' + ph.src + '" x="6" y="7" width="52" height="52" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + id + ')"/>'
      + '<circle cx="32" cy="33" r="26" fill="none" stroke="var(--logo-1)" stroke-width="1.6"/>';
  const crack = level >= 3 ? '<path class="sb-pie-crack" d="M32 7 L30 17 L34 24 L31 33 L33 41 L31 50 L32 59"/>' : "";
  const crack2 = level >= 4 ? '<path class="sb-pie-crack" d="M31 33 L22 36 L15 34 M33 41 L42 45 L50 44"/>' : "";
  const badge = ph.borrowed && SB_PAI_MOOD_EMOJI[mood]
    ? '<g class="sb-pie-badge"><circle cx="53" cy="53" r="9" fill="var(--card, #fff)" stroke="var(--logo-1)" stroke-width="1"/><text x="53" y="53" text-anchor="middle" dominant-baseline="central" font-size="11">' + SB_PAI_MOOD_EMOJI[mood] + '</text></g>'
    : "";
  return '<svg class="sb-pie sb-pie-photo lv-' + level + ' mood-' + mood + '" viewBox="0 0 64 64" aria-hidden="true">' + img + crack + crack2
    + sbPaiFitAcc(sbPieAccessory(mood, opts), (opts && opts.fit) || ph.fit) + badge + '</svg>';
}
window.sbPaiPhotos = sbPaiPhotos;
window.sbPaiSetPhoto = sbPaiSetPhoto;
window.sbPaiPhotosReady = sbPaiPhotosReady;
window.sbPaiPhotoFor = sbPaiPhotoFor;
window.sbPaiUsePhotos = sbPaiUsePhotos;
window.sbPaiAccFit = sbPaiAccFit;
window.SB_PAI_MOOD_EMOJI = SB_PAI_MOOD_EMOJI;
// opts：{ weather:true 戴天氣配件（標題旁那顆）, outfit:"bow"… 指定衣服、"none" 不穿, drawn:true 一定畫原本的派派 }
function sbPieMascotSVG(level, mood, preview, opts){
  if(!SB_PIE_MOODS.includes(mood)) mood = ["smile", "smile", "sideeye", "cry", "dead"][Math.min(4, Math.max(0, level))];
  if(!preview) sbPaiMarkSeen(mood);
  if(!(opts && opts.drawn)){
    const ph = sbPaiPhotoFor(mood);
    if(ph) return sbPiePhotoSVG(level, mood, ph, opts);
    if(sbPaiPhotoPending()){
      let o = "";
      try { o = JSON.stringify(opts || {}); } catch(e){}
      return '<svg class="sb-pie sb-pie-photo sb-pie-photo-wait" viewBox="0 0 64 64" aria-hidden="true" data-level="' + (Number(level) || 0) + '" data-mood="' + mood + '" data-opts="' + escapeHtml(o) + '"><circle cx="32" cy="33" r="26" fill="none" stroke="var(--logo-1)" stroke-width="2" opacity=".35"/></svg>';
    }
  }
  const top ='<path d="M32 33 L9.48 20 A26 26 0 0 1 54.52 20 Z" fill="var(--logo-3)"/>';
  const right = '<path d="M32 33 L54.52 20 A26 26 0 0 1 32 59 Z" fill="var(--logo-2)"/>';
  const leftPath = '<path d="M32 33 L32 59 A26 26 0 0 1 9.48 20 Z" fill="var(--logo-1)"/>';
  const left = level >= 4 ? '<g class="sb-pie-fallen" transform="translate(-5 4) rotate(-12 20 40)">' + leftPath + '</g>' : leftPath;
  const seams = level >= 4 ? '<path d="M32 33 L54.52 20"/>'
    : level >= 3 ? '<path d="M32 33 L9.48 20 M32 33 L54.52 20"/>'
    : '<path d="M32 33 L9.48 20 M32 33 L54.52 20 M32 33 L32 59"/>';
  const crack = level === 3 ? '<path class="sb-pie-crack" d="M32 33 L31 41 L33 47 L31 53 L32 59"/>' : "";

  // ---- 零件 ----
  const ln = d => '<path class="sb-pie-mouth-o" d="' + d + '"/><path class="sb-pie-mouth" d="' + d + '"/>';
  const eyeRound = (cx, dx, dy, r, pr) => '<circle class="sb-pie-white" cx="' + cx + '" cy="31" r="' + (r || 4.6) + '"/><circle class="sb-pie-ink" cx="' + (cx + (dx || 0)) + '" cy="' + (31 + (dy || 0)) + '" r="' + (pr || 2.4) + '"/>';
  const eyesRound = (dx, dy, r, pr) => eyeRound(24, dx, dy, r, pr) + eyeRound(40, dx, dy, r, pr);
  // 半閉眼：只畫下半個眼白，上面一條眼皮線
  const eyeHalf = (cx, dx) => '<path class="sb-pie-white" d="M' + (cx - 4.6) + ' 30.5 A4.6 4.6 0 0 0 ' + (cx + 4.6) + ' 30.5 Z"/><circle class="sb-pie-ink" cx="' + (cx + dx) + '" cy="32.6" r="2"/>' + ln("M" + (cx - 5) + " 30.5 L" + (cx + 5) + " 30.5");
  const eyesHalf = dx => eyeHalf(24, dx) + eyeHalf(40, dx);
  const eyesDots = '<circle class="sb-pie-ink sb-pie-ring" cx="24" cy="31" r="2.2"/><circle class="sb-pie-ink sb-pie-ring" cx="40" cy="31" r="2.2"/>';
  const eyesHappy = ln("M20 32 Q24 27 28 32 M36 32 Q40 27 44 32");
  const eyesSadClosed = ln("M20 30 Q24 34 28 30 M36 30 Q40 34 44 30");
  const eyesX = ln("M20.5 27.5 l7 7 m0 -7 l-7 7 M36.5 27.5 l7 7 m0 -7 l-7 7");
  const browsAngry = '<path class="sb-pie-brow" d="M18 23.5 L28.5 27.5 M46 23.5 L35.5 27.5"/>';
  const browsSad = '<path class="sb-pie-brow" d="M18 27.5 L28 24.5 M46 27.5 L36 24.5"/>';
  const vein = '<path class="sb-pie-vein" d="M46 15 l2 3 l3 -1 m-3 1 l-1 3 m1 -3 l3 2"/>';
  const cheeks = '<ellipse class="sb-pie-cheek" cx="18.5" cy="38" rx="3.4" ry="2"/><ellipse class="sb-pie-cheek" cx="45.5" cy="38" rx="3.4" ry="2"/>';
  const blush = '<ellipse class="sb-pie-blush" cx="18.5" cy="37.5" rx="3.2" ry="1.8"/><ellipse class="sb-pie-blush" cx="45.5" cy="37.5" rx="3.2" ry="1.8"/>';
  const tear = '<path class="sb-pie-tear" d="M21.5 36.5 q-2.4 4.6 0 5.8 q2.4 -1.2 0 -5.8"/>';
  const streams = '<path class="sb-pie-tear" d="M21 33 q-1.6 8 0.4 16 l2.6 0 q-1.4 -8 0 -16 Z M43 33 q1.6 8 -0.4 16 l-2.6 0 q1.4 -8 0 -16 Z"/>';
  const sweat = '<path class="sb-pie-tear" d="M48.5 21 q-2.6 4.8 0 6.2 q2.6 -1.4 0 -6.2"/>';
  const mouthO = (rx, ry) => '<ellipse class="sb-pie-ink sb-pie-ring" cx="32" cy="43" rx="' + rx + '" ry="' + ry + '"/>';
  const grit = '<rect class="sb-pie-white" x="24.5" y="39" width="15" height="6.4" rx="2"/><path class="sb-pie-teeth" d="M29.5 39 V45.4 M34.5 39 V45.4 M24.5 42.2 H39.5"/>';
  const grin = '<path class="sb-pie-white" d="M22.5 38 Q32 49 41.5 38 Z"/><path class="sb-pie-teeth" d="M27 38.6 V42.6 M32 38.6 V44.4 M37 38.6 V42.6"/>';

  const faces = {
    smile:    eyesRound(0, 0.6) + ln("M25 40 Q32 46 39 40"),
    sweet:    eyesHappy + blush + ln("M25 40 Q32 46 39 40"),
    sideeye:  eyesHalf(2.3) + ln("M26.5 42 L37.5 42"),
    stare:    eyesDots + ln("M27 42 L37 42"),
    smirk:    eyesHalf(0) + ln("M26 42.5 Q33 44 39 39"),
    angry:    browsAngry + eyesRound(0, 1.2) + vein + ln("M25 45 Q32 39.5 39 45"),
    furious:  browsAngry + eyesRound(0, 0.8, 4.6, 1.6) + vein + cheeks + grit,
    shock:    eyesRound(0, 0, 5.6, 1.5) + sweat + mouthO(3.4, 4),
    cry:      browsSad + eyesRound(0, 1.4) + tear + ln("M25 45 Q32 39 39 45"),
    sob:      browsSad + eyesSadClosed + streams + ln("M24 44 q2 -2 4 0 t4 0 t4 0 t4 0"),
    sinister: browsAngry + eyesHappy + grin,
    dead:     eyesX + mouthO(4.4, 3.4),
    sleep:    ln("M20 31.5 Q24 34 28 31.5 M36 31.5 Q40 34 44 31.5") + ln("M28.5 42 Q32 44 35.5 42") + '<g class="sb-pie-zz">' + ln("M46 8 h5 l-5 6 h5 M53 1 h3.4 l-3.4 4 h3.4") + '</g>',
    joy:      eyesHappy + blush + '<path class="sb-pie-white" d="M23.5 38 Q32 49 40.5 38 Z"/>' + '<path class="sb-pie-spark" d="M11 14 l1.4 3 l3 1.4 l-3 1.4 l-1.4 3 l-1.4 -3 l-3 -1.4 l3 -1.4 Z M53 10 l1 2.2 l2.2 1 l-2.2 1 l-1 2.2 l-1 -2.2 l-2.2 -1 l2.2 -1 Z"/>'
  };
  return '<svg class="sb-pie lv-' + level + ' mood-' + mood + '" viewBox="0 0 64 64" aria-hidden="true">' + top + right + left
    + '<g class="sb-pie-seam">' + seams + '</g>' + crack + '<g class="sb-pie-face">' + faces[mood] + '</g>' + sbPieAccessory(mood, opts) + '</svg>';
}
window.sbPieMascotSVG = sbPieMascotSVG;
// 派派畫成一張獨立的 SVG（不靠網頁的 CSS），給 canvas 畫分享圖用。顏色用淺色主題的三色。
function sbPieStandaloneSVG(level, mood){
  const logo = { "--logo-1": "#636AB1", "--logo-2": "#8E95D6", "--logo-3": "#C7CAF0" };
  try {
    const cs = getComputedStyle(document.documentElement);
    Object.keys(logo).forEach(k => { const v = cs.getPropertyValue(k).trim(); if(v && !document.documentElement.matches('[data-theme="dark"]')) logo[k] = v; });
  } catch(e){}
  const css = ".sb-pie-seam path{stroke:#fff;stroke-opacity:.3;stroke-width:1;fill:none}.sb-pie-crack{stroke:#26215C;stroke-opacity:.55;stroke-width:1.4;fill:none}"
    + ".sb-pie-white{fill:#fff;stroke:#26215C;stroke-width:.8}.sb-pie-ink{fill:#26215C}.sb-pie-brow{stroke:#26215C;stroke-width:2;stroke-linecap:round;fill:none}"
    + ".sb-pie-tear{fill:#7FB2EA}.sb-pie-mouth-o{stroke:#26215C;stroke-width:4.2;stroke-linecap:round;fill:none}.sb-pie-mouth{stroke:#fff;stroke-width:2.4;stroke-linecap:round;fill:none}"
    + ".sb-pie-ring{stroke:#fff;stroke-width:.9}.sb-pie-teeth{stroke:#26215C;stroke-width:1;fill:none}.sb-pie-vein{stroke:#E24B4A;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;fill:none}"
    + ".sb-pie-cheek{fill:#E24B4A;opacity:.55}.sb-pie-blush{fill:#F4A7C0;opacity:.75}.sb-pie-spark{fill:#EF9F27}";
  return sbPieMascotSVG(level, mood, true)
    .replace(/var\((--logo-[123])\)/g, (m, k) => logo[k])
    .replace(/var\(--card, (#\w+)\)/g, "$1")
    .replace('<svg class="', '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" class="')
    .replace('aria-hidden="true">', 'aria-hidden="true" overflow="visible"><style>' + css + '</style>');
}
window.sbPieStandaloneSVG = sbPieStandaloneSVG;
window.SB_PIE_OUTFITS = SB_PIE_OUTFITS;
window.sbPaiOutfit = sbPaiOutfit;
window.sbPaiSeenCount = sbPaiSeenCount;
window.sbPieWeatherSVG = sbPieWeatherSVG;

// 每一句台詞配的表情（各語言共用）
const SB_NAG_MOOD = {
  "nag.l1_1": "sweet",    "nag.l1_2": "stare",   "nag.l1_3": "smile",   "nag.l1_4": "sideeye", "nag.l1_5": "smirk",   "nag.l1_6": "sweet",
  "nag.l2_1": "stare",    "nag.l2_2": "smirk",   "nag.l2_3": "angry",   "nag.l2_4": "sideeye", "nag.l2_5": "cry",     "nag.l2_6": "angry",
  "nag.l3_1": "sinister", "nag.l3_2": "angry",   "nag.l3_3": "cry",     "nag.l3_4": "furious", "nag.l3_5": "stare",   "nag.l3_6": "smirk",
  "nag.l4_1": "dead",     "nag.l4_2": "shock",   "nag.l4_3": "stare",   "nag.l4_4": "sob",     "nag.l4_5": "sinister","nag.l4_6": "furious",
  "nag.snoozedOnce": "angry", "nag.snoozedAgain": "smirk", "nag.snoozedMany": "furious",
  "nag.creditor1": "sinister", "nag.creditor2": "angry", "nag.creditor3": "smirk", "nag.creditor4": "sinister",
  "nag.roast1": "smirk", "nag.roast2": "sideeye", "nag.roast3": "stare", "nag.roast4": "angry",
  "nag.peek1": "stare", "nag.peek2": "sideeye", "nag.peek3": "smirk",
  "nag.yay1": "joy", "nag.yay2": "joy", "nag.yay3": "joy", "nag.yayOwed1": "joy", "nag.yayOwed2": "joy",
  "nag.yayNudged": "joy", "nag.progress1": "sweet", "nag.progress2": "smile", "nag.progress3": "sweet"
};

// 使用者自己選的派派模式：off 關閉／gentle 溫和／normal 正常（預設）。只存在這台裝置。
function sbNagMode(){
  try { const m = localStorage.getItem("sb-nag-mode"); return m === "off" || m === "gentle" ? m : "normal"; } catch(e){ return "normal"; }
}
window.sbNagMode = sbNagMode;
// 溫和模式只用這些表情的台詞，派也不會裂開
const SB_NAG_GENTLE_MOODS = ["smile", "sweet", "stare", "sideeye", "smirk"];
const sbNagStore = {
  get(k, d){ try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} }
};
const sbNagToday = () => sbIsoDay(new Date());
const sbNagDayNum = iso => Math.round(Date.parse(iso + "T00:00:00Z") / 86400000);

// 我跟每個人之間、每個幣別的欠款，各自從哪天開始欠、加權後多嚴重。expenses / repayments 可以是多個幣別。
function sbNagItems(myId, expenses, repayments){
  if(!myId || typeof buildDebtMatrix !== "function") return [];
  const today = sbNagToday();
  const byCur = {};
  (expenses || []).forEach(e => { const c = e.currency || "TWD"; (byCur[c] || (byCur[c] = { e: [], r: [] })).e.push(e); });
  (repayments || []).forEach(r => { const c = r.currency || "TWD"; (byCur[c] || (byCur[c] = { e: [], r: [] })).r.push(r); });
  const items = [];
  Object.keys(byCur).forEach(code => {
    const owed = buildDebtMatrix(byCur[code].e, byCur[code].r);
    const since = owed.__since || {};
    const meta = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(c => c.code === code);
    const tiny = meta && meta.decimals === 0 ? 0.5 : 0.01;
    Object.keys(owed).forEach(creditor => Object.keys(owed[creditor]).forEach(debtor => {
      if(creditor !== myId && debtor !== myId) return;
      const net = (owed[creditor][debtor] || 0) - ((owed[debtor] && owed[debtor][creditor]) || 0);
      if(net <= tiny) return;
      const from = since[creditor] && since[creditor][debtor];
      if(!from) return;
      const days = sbNagDayNum(today) - sbNagDayNum(from);
      items.push({ key: code + "-" + creditor + "-" + debtor, currency: code, creditor, debtor, amount: net, since: from, days,
        score: days * sbNagWeight(net, code), iOwe: debtor === myId });
    }));
  });
  return items;
}
window.sbNagItems = sbNagItems;

// 挑今天要講的那一筆：先看你欠人的；沒有才看別人欠你的（同一個人一週最多問一次「要不要幫你催」）
function sbNagFind(myId, expenses, repayments, items){
  items = items || sbNagItems(myId, expenses, repayments);
  const today = sbNagToday();
  const snoozed = it => { const s = sbNagStore.get("sb-nag-" + it.key, null); return s && s.until > today; };
  const askedThisWeek = it => { const d = sbNagStore.get("sb-nag-asked-" + it.key, null); return d && sbNagDayNum(today) - sbNagDayNum(d) < 7; };
  const pick = list => list.filter(it => !snoozed(it)).sort((a, b) => b.score - a.score)[0] || null;
  return pick(items.filter(it => it.iOwe && it.score >= SB_NAG_LEVELS[0]))
    || pick(items.filter(it => !it.iOwe && it.score >= SB_NAG_LEVELS[1] && !askedThisWeek(it)));
}
window.sbNagFind = sbNagFind;

// 從今天輪替的台詞裡挑一句；溫和模式只挑客氣表情的那幾句
function sbNagPickKey(prefixes, gentle){
  const all = [];
  prefixes.forEach(prefix => { for(let i = 1; i <= 9; i++){ const k = prefix + i; if(t(k) !== k && (!gentle || SB_NAG_GENTLE_MOODS.includes(SB_NAG_MOOD[k]))) all.push(k); } });
  return all.length ? all[Math.round(Date.now() / 86400000) % all.length] : null;
}

function sbNagMoney(amount, currency){
  // 照幣別的小數位：臺幣、日幣這類不顯示小數，美金、港幣最多兩位
  const meta = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(c => c.code === currency);
  const digits = meta && typeof meta.decimals === "number" ? meta.decimals : 2;
  const num = Number(amount) || 0;
  const txt = (digits === 0 ? Math.round(num) : num).toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: digits });
  return (meta ? meta.symbol : currency + " ") + txt;
}

// 標題旁的 logo：派派有話要說時變成帶表情的派派，點了展開那張卡片；沒事時恢復成一般 logo
// 派派提醒沒關的話，沒事時也不會變回一般 logo，而是打瞌睡／微笑的派派（paipai.js）
// 主畫面頁首的標題列（群組首頁的登入畫面也有 .app-header，不能抓到那個）
function sbMainTitleRow(){
  return document.querySelector(".app-header.g-head > .title-row, .app-header:has(> .header-utility-row) > .title-row") || document.querySelector(".app-header .title-row");
}
window.sbMainTitleRow = sbMainTitleRow;
// 視窗打開過一次就標 .sb-woke（shared.css 只停放沒打開過的視窗；關的時候要照樣淡出，不能一關就把內容收掉）。
// 有些視窗一建立就帶著 .show，所以關的時候看舊的 class 也算。
(function(){
  const open = c => /(^|\s)(show|open)(\s|$)/.test(c || "");
  new MutationObserver(recs => {
    for(const r of recs){
      const el = r.target;
      if(el.classList && el.classList.contains("calc-modal") && !el.classList.contains("sb-woke") && (open(el.className) || open(r.oldValue))) el.classList.add("sb-woke");
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["class"], attributeOldValue: true });
})();

function sbNagSetLogo(level, mood, onClick, idle){
  const row = sbMainTitleRow();
  const logo = row && row.querySelector(".app-logo");
  if(!row || !logo) return;
  let btn = row.querySelector(".sb-title-pie");
  if(level == null && sbNagMode() !== "off" && window.sbPai){ window.sbPai.idleLogo(); return; }
  if(level == null){ row.classList.remove("has-pie"); if(btn) btn.remove(); return; }
  if(!btn){
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sb-title-pie";
    logo.parentNode.insertBefore(btn, logo);
  }
  const label = t(idle ? "pai.logoAria" : "nag.logoAria");
  btn.setAttribute("aria-label", label);
  btn.title = label;
  btn.innerHTML = sbPieMascotSVG(level, mood, false, { weather: true });
  btn.dataset.mood = mood || "";
  btn.dataset.level = String(level);
  delete btn.dataset.baseMood; delete btn.dataset.baseLevel;
  btn.classList.toggle("is-idle", !!idle);
  btn.onclick = window.sbPai ? () => window.sbPai.tap(btn, onClick) : onClick;
  if(window.sbPai) window.sbPai.enableDrag(btn);
  row.classList.add("has-pie");
}

// 「我」催過誰幾次（my_debt_reminder_stats）：同一次開頁只查一次，催完款會清掉重查。
// 資料庫還沒有這支程式時回傳空的，派派就只是不顯示次數。
function sbNagLoadNudgeStats(sb){
  if(!sb) return Promise.resolve({});
  if(!window.__sbNudgeStatsReq){
    window.__sbNudgeStatsReq = sb.rpc("my_debt_reminder_stats").then(({ data, error }) => {
      const map = {};
      if(!error) (data || []).forEach(r => { map[r.debtor_member_id + "|" + r.currency] = r; });
      return map;
    }).catch(() => ({}));
  }
  return window.__sbNudgeStatsReq;
}
window.sbNagLoadNudgeStats = sbNagLoadNudgeStats;

// 標題旁的「零欠款第 N 天」小標籤（少於 3 天不顯示）
function sbNagSetStreak(n){
  const row = sbMainTitleRow();
  if(!row) return;
  let chip = row.querySelector(".sb-title-streak");
  if(!(n >= 3)){ if(chip) chip.remove(); return; }
  if(!chip){
    chip = document.createElement("span");
    chip.className = "sb-title-streak";
    const h1 = row.querySelector("h1");
    if(h1) h1.after(chip); else row.appendChild(chip);
  }
  chip.textContent = t("nag.streak", { n });
  chip.title = t("nag.streakTitle", { n });
}

// 把派派畫進 el。opts：{ myId, expenses, repayments, nameOf(id), onPay(item), onNudge(item), sb,
//   surface（"home" 或 "cur:TWD"，一天各自只完整出現一次）, scope（幣別頁傳 "TWD"；首頁不傳＝全部幣別）, expand, pickKey }
function sbRenderNag(el, opts){
  if(!el) return;
  const mode = sbNagMode();
  const clear = () => { el.innerHTML = ""; el.hidden = true; };
  if(mode === "off"){ clear(); sbNagSetLogo(null); sbNagSetStreak(0); window.__sbNagCurrent = null; window.__sbNagItems = []; return; }
  const gentle = mode === "gentle";
  const today = sbNagToday();
  const items = sbNagItems(opts.myId, opts.expenses, opts.repayments);
  window.__sbNagItems = items;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tinyFor = code => { const meta = (typeof CURRENCIES !== "undefined" ? CURRENCIES : []).find(c => c.code === code); return meta && meta.decimals === 0 ? 0.5 : 0.01; };

  // ---- 零欠款連續天數：只有你欠人的、拖到派派會出來唸的才算破功 ----
  // 只在看得到全部幣別的首頁更新；幣別頁只讀，這個幣別有拖欠就先不顯示
  const overdue = items.filter(x => x.iOwe && x.score >= SB_NAG_LEVELS[0]);
  if(!opts.scope && (opts.expenses || []).length){
    if(overdue.length) sbNagStore.set("sb-nag-clean-since", null);
    else if(!sbNagStore.get("sb-nag-clean-since", null)) sbNagStore.set("sb-nag-clean-since", today);
  }
  const cleanSince = sbNagStore.get("sb-nag-clean-since", null);
  const streakDays = !overdue.length && cleanSince ? sbNagDayNum(today) - sbNagDayNum(cleanSince) : 0;
  sbNagSetStreak(streakDays);
  // 沒有派派要講的話：連續天數夠的話 logo 換成開心的派派，否則恢復一般 logo
  const restingLogo = () => {
    if(streakDays >= 3) sbNagSetLogo(0, "joy", () => { if(window.showToast) showToast(t("nag.streakTitle", { n: streakDays })); });
    else sbNagSetLogo(null);
  };

  // ---- 還清了：派派唸過的那筆不見了，就開心一次 ----
  // 只檢查這次資料涵蓋的幣別（幣別頁只有自己那個幣別）；資料是空的（可能讀取失敗）就不判斷，免得誤報
  const tracked = sbNagStore.get("sb-nag-track", {});
  if((opts.expenses || []).length){
    const cleared = Object.keys(tracked).filter(k => {
      const tr = tracked[k];
      if(opts.scope && tr.currency !== opts.scope) return false;
      return !items.some(it => it.key === k && it.since === tr.since);
    });
    if(cleared.length){
      const tr = tracked[cleared[0]];
      cleared.forEach(k => { delete tracked[k]; try { localStorage.removeItem("sb-nag-" + k); } catch(e){} });
      sbNagStore.set("sb-nag-track", tracked);
      // 催過的錢回來了：講出催了幾次
      const lineKey = !tr.iOwe && tr.nudged > 0 ? "nag.yayNudged" : sbNagPickKey([tr.iOwe ? "nag.yay" : "nag.yayOwed"], false);
      el.hidden = false;
      el.innerHTML = '<div class="card sb-nag is-yay" role="status">'
        + '<div class="sb-nag-pie">' + sbPieMascotSVG(0, "joy") + '</div>'
        + '<div class="sb-nag-body"><p class="sb-nag-line">' + escapeHtml(t(lineKey, { name: tr.name, amount: tr.amountText, n: tr.nudged || 0 })) + '</p>'
        + '<div class="sb-nag-actions"><button type="button" class="sbf-primary sb-nag-ok">' + escapeHtml(t("nag.yayOk")) + '</button></div></div></div>';
      sbNagSetLogo(0, "joy", () => el.scrollIntoView({ behavior: "smooth", block: "center" }));
      el.querySelector(".sb-nag-ok").addEventListener("click", () => {
        el.querySelector(".sb-nag").classList.add("is-leaving");
        setTimeout(() => sbRenderNag(el, Object.assign({}, opts, { expand: false })), 220);
      });
      return;
    }
  }

  // ---- 還了一部分：比上次派派看到的少，但還沒還清 ----
  // 每一筆記著派派看過的最高金額（peak）跟上一次的金額（last）；變少了就鼓勵一次（一天最多一次）
  const progressShown = window.__sbNagProgress || (window.__sbNagProgress = {});
  let progress = null;
  items.forEach(x => {
    const tr = tracked[x.key];
    if(!x.iOwe || !tr || tr.since !== x.since) return;
    const last = typeof tr.last === "number" ? tr.last : x.amount;
    const peak = Math.max(typeof tr.peak === "number" ? tr.peak : last, x.amount);
    if(!progress && x.amount < last - tinyFor(x.currency) && (progressShown[x.key] || sbNagStore.get("sb-nag-progress-" + x.key, null) !== today)){
      progress = { it: x, peak, name: tr.name };
    }
    tr.last = x.amount;
    tr.peak = peak;
  });
  if(!progress){
    const keep = Object.keys(progressShown).find(k => items.some(x => x.key === k));
    if(keep){ const x = items.find(y => y.key === keep); const tr = tracked[keep]; if(tr) progress = { it: x, peak: tr.peak, name: tr.name }; }
  }
  sbNagStore.set("sb-nag-track", tracked);
  if(progress && !opts.pickKey){
    const x = progress.it;
    progressShown[x.key] = true;
    sbNagStore.set("sb-nag-progress-" + x.key, today);
    const paid = Math.max(0, progress.peak - x.amount);
    const vars = { name: progress.name || opts.nameOf(x.creditor) || "?", left: sbNagMoney(x.amount, x.currency), paid: sbNagMoney(paid, x.currency), total: sbNagMoney(progress.peak, x.currency) };
    const lineKey = sbNagPickKey(["nag.progress"], false);
    const mood = SB_NAG_MOOD[lineKey] || "sweet";
    const pct = progress.peak > 0 ? Math.round(paid / progress.peak * 100) : 0;
    el.hidden = false;
    el.innerHTML = '<div class="card sb-nag is-progress" role="status" data-other="' + escapeHtml(x.creditor) + '" data-cur="' + escapeHtml(x.currency) + '">'
      + '<div class="sb-nag-pie">' + sbPieMascotSVG(Math.min(sbNagLevel(x.score), 1), mood) + '</div>'
      + '<div class="sb-nag-body"><p class="sb-nag-line">' + escapeHtml(t(lineKey, vars)) + '</p>'
      + '<div class="sb-nag-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>'
      + '<p class="sb-nag-sub">' + escapeHtml(t("nag.progressSub", vars)) + '</p>'
      + '<div class="sb-nag-actions">'
      + '<button type="button" class="sbf-primary sb-nag-go">' + escapeHtml(t("nag.progressPay")) + '</button>'
      + '<button type="button" class="sb-nag-later">' + escapeHtml(t("nag.progressOk")) + '</button>'
      + '</div></div></div>';
    sbNagSetLogo(Math.min(sbNagLevel(x.score), 1), mood, () => el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }));
    el.querySelector(".sb-nag-go").addEventListener("click", () => opts.onPay(x));
    el.querySelector(".sb-nag-later").addEventListener("click", () => {
      delete progressShown[x.key];
      el.querySelector(".sb-nag").classList.add("is-leaving");
      setTimeout(() => sbRenderNag(el, Object.assign({}, opts, { expand: false })), 220);
    });
    return;
  }

  let it = opts.pickKey ? items.find(x => x.key === opts.pickKey) || null : null;
  if(!it) it = sbNagFind(opts.myId, opts.expenses, opts.repayments, items);
  window.__sbNagCurrent = it && it.iOwe ? it : null;
  // 欠的錢都按了「明天再說」：今天不再跳出來，但還沒還，logo 維持派派（斜眼瞪你），點了再叫出來
  let held = false;
  if(!it){
    const owed = overdue.slice().sort((a, b) => b.score - a.score)[0];
    if(!owed){ clear(); restingLogo(); return; }
    if(!opts.peekSnoozed){
      clear();
      const heldLevel = gentle ? Math.min(sbNagLevel(owed.score), 2) : sbNagLevel(owed.score);
      sbNagSetLogo(heldLevel, "sideeye", () => {
        sbRenderNag(el, Object.assign({}, opts, { expand: true, peekSnoozed: true }));
        setTimeout(() => el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }), 30);
      });
      return;
    }
    it = owed;
    held = true;
  }

  const amount = sbNagMoney(it.amount, it.currency);
  const other = it.iOwe ? it.creditor : it.debtor;
  const name = opts.nameOf(other) || "?";
  // 記下派派唸過哪一筆，之後還清了才知道要開心；還了一部分也看得出來
  const prevTr = tracked[it.key] && tracked[it.key].since === it.since ? tracked[it.key] : {};
  tracked[it.key] = Object.assign({}, prevTr, { since: it.since, currency: it.currency, iOwe: it.iOwe, name, amountText: amount,
    last: it.amount, peak: Math.max(prevTr.peak || 0, it.amount) });
  if(it.iOwe) window.__sbNagCurrent = Object.assign({}, it, { name });
  sbNagStore.set("sb-nag-track", tracked);

  const snoozeInfo = sbNagStore.get("sb-nag-" + it.key, null);
  // 記仇只記這一筆：還清後又欠的新債（開始日期不同）重新算
  const count = snoozeInfo && snoozeInfo.since === it.since ? snoozeInfo.count || 0 : 0;
  const vars = { name, amount, days: it.days, n: count };
  let level = it.iOwe ? sbNagLevel(it.score) : 0;
  if(gentle) level = Math.min(level, 2);
  let lineKey;
  if(!it.iOwe) lineKey = sbNagPickKey(["nag.creditor"], gentle);
  else if(!gentle && count >= 4) lineKey = "nag.snoozedMany";
  else if(!gentle && count >= 2) lineKey = "nag.snoozedAgain";
  else if(!gentle && count === 1) lineKey = "nag.snoozedOnce";
  else lineKey = sbNagPickKey(gentle ? ["nag.l1_", "nag.l2_"] : ["nag.l" + level + "_"], gentle);
  const line = lineKey ? t(lineKey, vars) : "";
  const mood = SB_NAG_MOOD[lineKey];

  // 外幣在灰字補上「約 NT$…」；只有真的有匯率（即時或內建表）才換算
  const rate = it.currency !== "TWD" && ((window.cachedExchangeRates || {})[it.currency] || (window.DEFAULT_RATES_TO_TWD || {})[it.currency]);
  const approx = rate ? t("nag.approx", { twd: sbNagMoney(Math.round(it.amount * rate), "TWD") }) : "";
  const sub = t(it.iOwe ? "nag.subOwe" : "nag.subOwed", Object.assign({}, vars, { amount: amount + approx }));

  // 同時欠好幾個人：卡片底下說還有幾筆，點了換下一筆（依嚴重程度）
  const queue = it.iOwe ? overdue.filter(x => { const s = sbNagStore.get("sb-nag-" + x.key, null); return x.key === it.key || !(s && s.until > today); }).sort((a, b) => b.score - a.score) : [];
  const moreCount = queue.length > 1 ? queue.length - 1 : 0;

  // 一天只完整出現一次（每個頁面各自算）；其餘時間縮在標題旁的 logo，點了才展開
  const seenKey = "sb-nag-seen-" + (opts.surface || "home");
  const expand = () => { sbRenderNag(el, Object.assign({}, opts, { expand: true })); setTimeout(() => el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }), 30); };
  sbNagSetLogo(level, mood, expand);
  // 這次開頁已經完整出現過的，頁面重畫（資料更新、即時同步）時維持展開，不要自己縮回去
  const shownThisVisit = window.__sbNagFullShown || (window.__sbNagFullShown = {});
  const surfaceId = opts.surface || "home";
  // 今天已經完整看過了：不再整張出現，縮成一行（派派小圖＋一句話），點了再展開
  if(!opts.expand && !shownThisVisit[surfaceId] && sbNagStore.get(seenKey, null) === today){
    el.hidden = false;
    el.innerHTML = '<button type="button" class="sb-nag-slim lv-' + level + (it.iOwe ? "" : " is-creditor") + '" aria-expanded="false">'
      + sbPieMascotSVG(Math.min(level, 3), mood)
      + '<span class="sb-nag-slim-text">' + escapeHtml(t(it.iOwe ? "pai.slimOwe" : "pai.slimOwed", vars)) + '</span>'
      + '<span class="sb-nag-slim-chev" aria-hidden="true">›</span></button>';
    el.querySelector(".sb-nag-slim").addEventListener("click", () => sbRenderNag(el, Object.assign({}, opts, { expand: true })));
    return;
  }
  shownThisVisit[surfaceId] = true;
  sbNagStore.set(seenKey, today);
  if(!it.iOwe) sbNagStore.set("sb-nag-asked-" + it.key, today);

  el.hidden = false;
  el.innerHTML = '<div class="card sb-nag lv-' + level + (it.iOwe ? "" : " is-creditor") + '" role="status" data-key="' + escapeHtml(it.key) + '" data-other="' + escapeHtml(other) + '" data-cur="' + escapeHtml(it.currency) + '">'
    + '<div class="sb-nag-pie" title="' + escapeHtml(t("nag.mascotName")) + '">' + sbPieMascotSVG(level, mood) + '</div>'
    + '<div class="sb-nag-body">'
    + '<p class="sb-nag-line">' + escapeHtml(line) + '</p>'
    // 台詞已經講了金額，下面那行灰字就不重複（外幣例外，要看換算）
    + (line.includes(amount) && !approx ? '' : '<p class="sb-nag-sub">' + escapeHtml(sub) + '</p>')
    + (it.iOwe ? '' : '<p class="sb-nag-sub sb-nag-nudged" hidden></p>')
    + '<div class="sb-nag-actions">'
    + '<button type="button" class="sbf-primary sb-nag-go">' + escapeHtml(t(it.iOwe ? "nag.pay" : "nag.nudge")) + '</button>'
    + '<button type="button" class="sb-nag-later">' + escapeHtml(t(it.iOwe ? "nag.snooze" : "nag.later")) + '</button>'
    + '</div>'
    + (moreCount ? '<button type="button" class="sb-nag-more">' + escapeHtml(t("nag.moreDebts", { n: moreCount })) + '</button>' : '')
    + '</div></div>';
  el.querySelector(".sb-nag-go").addEventListener("click", () => (it.iOwe ? opts.onPay : opts.onNudge)(it));
  el.querySelector(".sb-nag-later").addEventListener("click", () => {
    if(it.iOwe && !held){
      // 欠人的：明天再出現，而且記一次
      const d = new Date(); d.setDate(d.getDate() + 1);
      sbNagStore.set("sb-nag-" + it.key, { until: sbIsoDay(d), count: count + 1, since: it.since });
    }
    el.querySelector(".sb-nag").classList.add("is-leaving");
    setTimeout(() => sbRenderNag(el, Object.assign({}, opts, { expand: false, peekSnoozed: false, pickKey: null })), 220);
  });
  const moreBtn = el.querySelector(".sb-nag-more");
  if(moreBtn) moreBtn.addEventListener("click", () => {
    const idx = queue.findIndex(x => x.key === it.key);
    const next = queue[(idx + 1) % queue.length];
    sbRenderNag(el, Object.assign({}, opts, { expand: true, pickKey: next.key }));
  });

  // 別人欠你的：顯示已經幫你催了幾次（從資料庫的催款紀錄算），也記下來，錢回來時派派會提
  if(!it.iOwe && opts.sb){
    sbNagLoadNudgeStats(opts.sb).then(map => {
      const r = map[it.debtor + "|" + it.currency];
      const p = el.querySelector('.sb-nag[data-key="' + it.key + '"] .sb-nag-nudged');
      if(!r || !p || !r.sent_at) return;
      const lastDay = sbIsoDay(new Date(r.sent_at));
      if(lastDay < it.since) return; // 上一輪欠款催的，不算
      const ago = sbNagDayNum(today) - sbNagDayNum(lastDay);
      const when = ago <= 0 ? t("nag.whenToday") : t("nag.whenDaysAgo", { n: ago });
      const counted = r.sent_count && r.first_sent_at && sbIsoDay(new Date(r.first_sent_at)) >= it.since;
      p.textContent = counted ? t("nag.nudgedCount", { n: r.sent_count, when }) : t("nag.nudgedLast", { when });
      p.hidden = false;
      if(counted){
        const tr2 = sbNagStore.get("sb-nag-track", {});
        if(tr2[it.key]){ tr2[it.key].nudged = r.sent_count; sbNagStore.set("sb-nag-track", tr2); }
      }
    });
  }
}
window.sbRenderNag = sbRenderNag;

// 記帳成功畫面裡的吐槽：你還欠人錢（第 2 級以上）卻又記了一筆帳。一天最多一次，只在「正常」模式。
function sbNagRoast(){
  const it = window.__sbNagCurrent;
  if(sbNagMode() !== "normal" || !it || !it.iOwe || sbNagLevel(it.score) < 2) return null;
  const today = sbNagToday();
  if(sbNagStore.get("sb-nag-roast", null) === today) return null;
  sbNagStore.set("sb-nag-roast", today);
  const lineKey = sbNagPickKey(["nag.roast"], false);
  const name = it.name || "?";
  return { level: Math.min(sbNagLevel(it.score), 3), mood: SB_NAG_MOOD[lineKey], line: t(lineKey, { name, amount: sbNagMoney(it.amount, it.currency), days: it.days }) };
}
window.sbNagRoast = sbNagRoast;

// 往來明細裡探頭：打開「你欠他錢」的那個人時派派補一句；打開「他欠你錢」的那個人時也會幫你說話
Object.assign(SB_NAG_MOOD, { "nag.peekOwed1": "smirk", "nag.peekOwed2": "sideeye", "nag.peekOwed3": "sweet" });
function sbNagPeekHTML(otherId, currency, name, theyOwe){
  if(sbNagMode() === "off") return "";
  const it = (window.__sbNagItems || []).find(x => (theyOwe ? !x.iOwe && x.debtor === otherId : x.iOwe && x.creditor === otherId) && x.currency === currency && x.score >= SB_NAG_LEVELS[0]);
  if(!it) return "";
  const gentle = sbNagMode() === "gentle";
  const lineKey = sbNagPickKey([theyOwe ? "nag.peekOwed" : "nag.peek"], gentle);
  if(!lineKey) return "";
  const level = theyOwe ? 0 : gentle ? Math.min(sbNagLevel(it.score), 2) : sbNagLevel(it.score);
  return '<div class="sb-pair-peek' + (theyOwe ? " is-creditor" : "") + '">' + sbPieMascotSVG(Math.min(level, 2), SB_NAG_MOOD[lineKey])
    + '<p>' + escapeHtml(t(lineKey, { name, amount: sbNagMoney(it.amount, it.currency), days: it.days })) + '</p></div>';
}
window.sbNagPeekHTML = sbNagPeekHTML;


// 設定頁「派派提醒」：關閉／溫和／正常（存在這台裝置）
(function initNagModeSetting(){
  function setup(){
    const seg = document.getElementById("nagModeSeg");
    if(!seg) return;
    const icon = document.getElementById("nagModeIcon");
    const hint = document.getElementById("nagModeHint");
    const sync = () => {
      const mode = sbNagMode();
      seg.querySelectorAll("[data-mode]").forEach(b => {
        const on = b.dataset.mode === mode;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-checked", String(on));
      });
      if(icon) icon.innerHTML = sbPieMascotSVG(mode === "normal" ? 2 : 1, mode === "off" ? "stare" : mode === "gentle" ? "sweet" : "smirk", true);
      if(hint) hint.textContent = t(mode === "off" ? "nag.settingHintOff" : mode === "gentle" ? "nag.settingHintGentle" : "nag.settingHint");
    };
    seg.addEventListener("click", e => {
      const b = e.target.closest("[data-mode]");
      if(!b) return;
      try { localStorage.setItem("sb-nag-mode", b.dataset.mode); } catch(err){}
      sync();
      document.dispatchEvent(new Event("sb-nag-mode-changed"));
    });
    document.addEventListener("splitbill-lang-changed", sync);
    sync();
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup); else setup();
})();

// 🔢 登出時一併清掉 App 圖示上的未讀數字（Badging API），免得下一個登入的人看到上一個人的數字。
(function(){
  function hook(){
    try {
      if(hook.done || !window.sb || !window.sb.auth || !navigator.clearAppBadge) return;
      hook.done = true;
      window.sb.auth.onAuthStateChange((ev)=>{ if(ev === "SIGNED_OUT") navigator.clearAppBadge().catch(()=>{}); });
    } catch(e){}
  }
  hook();
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", hook); else setTimeout(hook, 0);
})();

// ---------- 左右滑換分頁（群組頁：「活動｜投票」「群組｜帳號」）----------
// 手指在頁面上明顯往左／往右滑（不是在捲動、不是在輸入框或能左右捲的一排東西上、沒有開著視窗）
// 就切到隔壁的分頁。離螢幕左右邊緣太近的不算，留給手機系統的「返回」手勢。
function sbInitTabSwipe(){
  if(!document.body || !document.body.classList.contains("g-page")) return;
  const EDGE = 24, MIN_X = 70, MAX_Y = 45, MAX_MS = 700;
  let sx = 0, sy = 0, st = 0, on = false;
  function tabsNow(){
    const nav = [...document.querySelectorAll(".g-tabs, .app-tabs")].find((n)=> n.offsetParent !== null);
    if(!nav) return null;
    const items = [...nav.querySelectorAll(":scope > a, :scope > button")].filter((x)=> x.offsetParent !== null);
    const cur = items.findIndex((x)=> x.getAttribute("aria-current") === "page" || x.classList.contains("active") || x.getAttribute("aria-selected") === "true");
    return items.length > 1 && cur >= 0 ? { items, cur } : null;
  }
  function scrollsSideways(el){
    for(let n = el; n && n !== document.body; n = n.parentElement){
      if(n.scrollWidth > n.clientWidth + 2){ const o = getComputedStyle(n).overflowX; if(o === "auto" || o === "scroll") return true; }
    }
    return false;
  }
  document.addEventListener("touchstart", (e)=>{
    on = false;
    if(e.touches.length !== 1) return;
    const t = e.touches[0], tg = e.target;
    if(t.clientX < EDGE || t.clientX > innerWidth - EDGE) return;
    if(tg.closest && tg.closest("input, textarea, select, [contenteditable], .calc-modal.show, .sb-sheet-backdrop, .g-menu, dialog")) return;
    if(document.querySelector(".calc-modal.show, dialog[open]")) return;
    if(scrollsSideways(tg)) return;
    sx = t.clientX; sy = t.clientY; st = Date.now(); on = true;
  }, { passive: true });
  document.addEventListener("touchend", (e)=>{
    if(!on) return;
    on = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if(Date.now() - st > MAX_MS || Math.abs(dx) < MIN_X || Math.abs(dy) > MAX_Y || Math.abs(dx) < Math.abs(dy) * 2) return;
    if(String(getSelection && getSelection()).length) return;
    const tabs = tabsNow();
    if(!tabs) return;
    const next = tabs.items[tabs.cur + (dx < 0 ? 1 : -1)];
    if(next) next.click();
  }, { passive: true });
  document.addEventListener("touchcancel", ()=>{ on = false; }, { passive: true });
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", sbInitTabSwipe); else sbInitTabSwipe();

// 群組頁左上角的返回鍵（.g-back）：從站內別的頁面點進來的，就回到上一頁（例如設定 → 成員 → 返回設定）；
// 直接打開的（通知、書籤、主畫面捷徑、新分頁）沒有上一頁，才照 href 去群組首頁。
// 能回上一頁時，按鈕的名稱也改成「返回」，不會說是「群組首頁」卻回到別的地方。
(function initGroupBack(){
  function canGoBack(){
    try{
      if(history.length < 2 || !document.referrer) return false;
      const r = new URL(document.referrer);
      return r.origin === location.origin && (r.pathname + r.search) !== (location.pathname + location.search);
    }catch(e){ return false; }
  }
  function relabel(){
    if(!canGoBack()) return;
    document.querySelectorAll("a.g-back").forEach((a)=>{
      a.setAttribute("data-i18n", "common.back");
      if(typeof t === "function") a.textContent = t("common.back");
    });
  }
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", relabel); else relabel();
  document.addEventListener("click", (e)=>{
    const a = e.target.closest && e.target.closest("a.g-back");
    if(!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !canGoBack()) return;
    e.preventDefault();
    history.back();
  });
})();
