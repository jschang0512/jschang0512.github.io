/* ============================================================
   settings.js — 設定頁的行為。畫面在 settings-ui.js。
   window.SB_SETTINGS_PAGE：
     tabs：這頁有哪些分頁（Splitbill：["prefs"]；群組首頁：["group", "account"]）
     home：換群組、加入或建立群組之後要回去的頁面
     signIn()：沒登入時怎麼去登入
   ============================================================ */
const SETTINGS_PAGE = Object.assign({
  tabs: ["account", "group", "prefs"],
  home: "summary.html",
  signIn(){ SETTINGS_PAGE.signIn(); }
}, window.SB_SETTINGS_PAGE || {});
const SUPABASE_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";

let shownCurrencies = JSON.parse(localStorage.getItem("splitbill-shown-currencies") || "null") || ["TWD"];
let showLeftMembers = localStorage.getItem("splitbill-show-left-members") !== "0";

function renderNavLinks(){
  if(document.getElementById("navLinks")) renderSplitbillNav("navLinks", "SETTINGS", shownCurrencies);
}
renderNavLinks();

if(new URLSearchParams(location.search).get("editRecurring")){
  location.replace("recurring.html" + location.search.replace("tab=group&", ""));
}

const backBtn = document.getElementById("backBtn");
if(backBtn){
  backBtn.addEventListener("click", ()=>{
    if(history.length > 1) history.back();
    else location.href = "summary.html";
  });
}

(function(){
  if(SUPABASE_URL.startsWith("YOUR_") || SUPABASE_ANON_KEY.startsWith("YOUR_")){
    hidePwaSplash();
    document.getElementById("configWarning").classList.remove("hidden");
    return;
  }

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  window.sb = sb; // claim.js 要用

  function friendlyAuthErr(error){
    const msg = (error && error.message) || "";
    if(/captcha/i.test(msg)) return t("settings.msg.captchaFailed");
    if(/already linked|already exists/i.test(msg)) return t("msg.accountAlreadyLinked");
    return null;
  }

  // ---------- 所有 .msg 狀態訊息（成功/失敗提示）5 秒後自動消失 ----------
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

  // ---------- 說明按鈕、密碼小眼睛 ----------
  document.addEventListener("click", (e)=>{
    const btn = e.target.closest(".info-btn");
    if(!btn) return;
    const target = document.getElementById(btn.dataset.infoFor);
    if(target) target.classList.toggle("hidden");
  });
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
  let myMember = null;
  let memberRows = [];
  let memberById = {};
  let MEMBERS = [];

  function isRealEmail(email){
    return !!email && !email.endsWith("@splitbill.local");
  }
  // escapeHtml() / showToast() / enhanceSelect() 移到全站共用的 shared-ui.js 了。

  // 實際抓資料的邏輯統一放在 shared-ui.js 的 loadGroupMembers()，
  // summary.html/currency.html/settings.html 三邊共用同一份（這裡原本
  // 少了 my_group_id 抓不到時的復原機制，統一之後一起補上了），這裡
  // 只負責把結果存進這個檔案自己的變數。
  async function loadMembers(){
    const result = await loadGroupMembers(sb, currentUser, showLeftMembers);
    MEMBERS = result.MEMBERS;
    memberById = result.memberById;
    myMember = result.myMember;
    memberRows = result.memberRows;
  }

  // LOGIN_TIME_KEY/SESSION_DURATION_MS/isSessionExpired()/refreshLoginTime()
  // 移到全站共用的 shared-ui.js 了，這裡只留這頁自己導向邏輯不一樣的 forceLogout()。
  async function forceLogout(){
    try{ await sb.auth.signOut(); }catch(e){}
    localStorage.removeItem(LOGIN_TIME_KEY);
    SETTINGS_PAGE.signIn();
  }
  setInterval(()=>{ if(isSessionExpired()) forceLogout(); else refreshLoginTime(); }, 5 * 60 * 1000);

  // ---------- 分頁切換 ----------
  const SETTINGS_TAB_IDS = { account: "settingsTabAccount", group: "settingsTabGroup", prefs: "settingsTabPrefs" };
  function updateSettingsTabIndicator(){
    const tabsContainer = document.getElementById("settingsTabs");
    const indicator = document.getElementById("settingsTabIndicator");
    const activeBtn = tabsContainer ? tabsContainer.querySelector(".app-tab.active") : null;
    if(tabsContainer && indicator && activeBtn){
      const left = activeBtn.offsetLeft;
      const width = activeBtn.offsetWidth;
      indicator.style.transform = `translateX(${left}px)`;
      indicator.style.width = `${width}px`;
    }
  }
  function switchSettingsTab(tabKey){
    document.querySelectorAll('[data-settings-tab]').forEach(b=>b.classList.toggle("active", b.dataset.settingsTab === tabKey));
    Object.entries(SETTINGS_TAB_IDS).forEach(([key, id])=>{
      const panel = document.getElementById(id);
      if(panel) panel.classList.toggle("hidden", key !== tabKey);
    });
    updateSettingsTabIndicator();
  }
  document.querySelectorAll('[data-settings-tab]').forEach(btn=>{
    btn.addEventListener("click", ()=> switchSettingsTab(btn.dataset.settingsTab));
  });
  window.addEventListener("resize", updateSettingsTabIndicator);
  setTimeout(updateSettingsTabIndicator, 60);

  // 支援 settings.html?tab=group 這種深連結，讓其他頁面的「切換群組」
  // 按鈕可以直接跳到這裡並打開群組分頁，不用使用者自己再點一次分頁。
  const requestedTab = new URLSearchParams(location.search).get("tab");
  if(requestedTab && SETTINGS_TAB_IDS[requestedTab] && SETTINGS_PAGE.tabs.includes(requestedTab)){
    switchSettingsTab(requestedTab);
  }

  // ---------- 幣別偏好 ----------
  function updateCurrencyToggleSummary(){
    const summary = document.getElementById("currencyToggleSummary");
    // 列右邊只放目前的值：三種以內直接列代碼，再多就列前兩個加「+N」
    if(summary) summary.textContent = !shownCurrencies.length ? "—" : shownCurrencies.length <= 3 ? shownCurrencies.join(" · ") : shownCurrencies.slice(0, 2).join(" · ") + " +" + (shownCurrencies.length - 2);
  }
  const currencyModal = document.getElementById("currencyModal");
  const currencyModalOpenBtn = document.getElementById("currencyModalOpenBtn");
  const currencyModalCloseBtn = document.getElementById("currencyModalCloseBtn");
  if(currencyModalOpenBtn && currencyModal){
    currencyModalOpenBtn.addEventListener("click", ()=> currencyModal.classList.add("show"));
  }
  if(currencyModalCloseBtn && currencyModal){
    currencyModalCloseBtn.addEventListener("click", ()=> currencyModal.classList.remove("show"));
  }
  function renderSettingsCurrencyList(){
    const list = document.getElementById("settingsCurrencyList");
    if(!list) return;
    list.innerHTML = CURRENCIES.map(c=>{
      const checked = shownCurrencies.includes(c.code);
      return `<label class="check-pill${checked ? " checked" : ""}">
        <input type="checkbox" value="${c.code}"${checked ? " checked" : ""}>
        <span class="check-pill-name">${currencyFlagImgHTML(c.code)} ${c.label}</span>
      </label>`;
    }).join("");
    updateCurrencyToggleSummary();
    list.querySelectorAll("input[type=checkbox]").forEach(inp=>{
      inp.addEventListener("change", async ()=>{
        const prevShown = shownCurrencies;
        inp.closest(".check-pill").classList.toggle("checked", inp.checked);
        const nextShown = CURRENCIES
          .map(c => c.code)
          .filter(code => list.querySelector(`input[value="${code}"]`).checked);
        shownCurrencies = nextShown;
        localStorage.setItem("splitbill-shown-currencies", JSON.stringify(nextShown));
        updateCurrencyToggleSummary();
        renderNavLinks();
        const { error } = await sb.from("members").update({ shown_currencies: nextShown }).eq("id", myMember.id);
        if(error){
          // 存到伺服器失敗就把畫面跟本機快取都退回去，不然下次載入時會被
          // 伺服器端的舊值悄悄蓋回來，使用者卻完全不知道發生什麼事。
          console.error("儲存顯示幣別失敗：", error);
          shownCurrencies = prevShown;
          localStorage.setItem("splitbill-shown-currencies", JSON.stringify(prevShown));
          renderSettingsCurrencyList();
          renderNavLinks();
          await sbAlert(t("settings.msg.saveFailedRetry"), t("settings.errorTitle"));
        }
      });
    });
  }

  // ---------- 群組切換／邀請碼／退出／管理成員／刪除群組 ----------
  function friendlyGroupErr(msg){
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
    return msg;
  }
  let myGroups = [];
  async function renderSettingsGroupSection(){
    const sel = document.getElementById("settingsGroupSelect");
    const inviteInp = document.getElementById("settingsInviteCode");
    if(!sel || !myMember) return;
    const { data } = await sb.from("members").select("group_id, groups(name, invite_code, created_by)").eq("user_id", currentUser.id).is("left_at", null);
    myGroups = data || [];
    sel.innerHTML = myGroups.map(r =>
      `<option value="${r.group_id}"${r.group_id === myMember.group_id ? " selected" : ""}>${escapeHtml((r.groups && r.groups.name) || "?")}</option>`
    ).join("");
    enhanceSelect(sel);
    const activeRow = myGroups.find(r => r.group_id === myMember.group_id);
    if(inviteInp) inviteInp.value = (activeRow && activeRow.groups && activeRow.groups.invite_code) || "";
    const nameInp = document.getElementById("settingsGroupName");
    if(nameInp) nameInp.value = (activeRow && activeRow.groups && activeRow.groups.name) || "";

    const isCreator = !!(activeRow && activeRow.groups && activeRow.groups.created_by === currentUser.id);
    // 管理員（group_admins）也能管理成員；刪除群組還是只有建立者
    let isAdmin = isCreator;
    if(!isAdmin && myMember){
      const { data: adm } = await sb.from("group_admins").select("user_id").eq("group_id", myMember.group_id).eq("user_id", currentUser.id).maybeSingle();
      isAdmin = !!adm;
    }
    const manageSection = document.getElementById("groupManageSection");
    if(manageSection) manageSection.classList.toggle("hidden", !isAdmin);
    const deleteGroupRow = document.getElementById("deleteGroupBtn");
    if(deleteGroupRow) deleteGroupRow.classList.toggle("hidden", !isCreator);
    if(isAdmin) await renderGroupMemberManageList();
  }

  async function renderGroupMemberManageList(){
    const list = document.getElementById("groupMemberManageList");
    if(!list || !myMember) return;
    const { data } = await sb.from("members").select("id,name,avatar_url").eq("group_id", myMember.group_id).is("left_at", null).order("name");
    const others = (data || []).filter(m => m.id !== myMember.id);
    if(!others.length){
      list.innerHTML = `<p class="filter-hint">${t("settings.noOtherMembers")}</p>`;
      return;
    }
    list.innerHTML = others.map(m => `
      <div class="check-pill member-manage-pill">
        ${renderAvatarHTML(m, "avatar-xs")}
        <span class="check-pill-name" title="${escapeHtml(memberById[m.id] || m.name)}">${escapeHtml(memberById[m.id] || m.name)}</span>
        <button type="button" class="member-remove-btn" data-id="${m.id}" data-name="${escapeHtml(memberById[m.id] || m.name)}" title="${t("settings.delete")}">✕</button>
      </div>
    `).join("");
    list.querySelectorAll(".member-remove-btn").forEach(btn=>{
      btn.addEventListener("click", async ()=>{
        const msg = document.getElementById("groupMemberManageMsg");
        const ok = await sbConfirm(t("settings.removeMemberConfirm", { name: btn.dataset.name }));
        if(!ok) return;
        const { error } = await sb.rpc("remove_member", { p_member_id: btn.dataset.id });
        if(error){ msg.textContent = t("settings.msg.removeMemberFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return; }
        msg.textContent = t("settings.msg.memberRemoved"); msg.className = "msg ok";
        await renderGroupMemberManageList();
      });
    });
  }

  const settingsGroupSelect = document.getElementById("settingsGroupSelect");
  if(settingsGroupSelect){
    settingsGroupSelect.addEventListener("change", async ()=>{
      const msg = document.getElementById("settingsGroupMsg");
      const targetGroupId = settingsGroupSelect.value;
      const targetGroupName = settingsGroupSelect.selectedOptions[0] ? settingsGroupSelect.selectedOptions[0].textContent : "";
      msg.textContent = t("settings.msg.switching"); msg.className = "msg";
      const { error } = await sb.rpc("switch_active_group", { p_group_id: targetGroupId });
      if(error){ msg.textContent = t("settings.msg.switchFailed", { msg: error.message }); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.switched"); msg.className = "msg ok";
      showToast(t("settings.toast.groupSwitched"), targetGroupName);
      setTimeout(()=> location.href = SETTINGS_PAGE.home, 900);
    });
  }

  const saveGroupNameBtn = document.getElementById("saveGroupNameBtn");
  if(saveGroupNameBtn){
    saveGroupNameBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("groupNameMsg");
      const newName = document.getElementById("settingsGroupName").value.trim();
      if(!newName){ msg.textContent = t("settings.msg.groupNameRequired"); msg.className = "msg error"; return; }
      msg.textContent = t("common.saving"); msg.className = "msg";
      const { error } = await sb.rpc("rename_group", { p_group_id: myMember.group_id, p_new_name: newName });
      if(error){ msg.textContent = t("common.updateFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return; }
      msg.textContent = t("common.updated"); msg.className = "msg ok";
      await renderSettingsGroupSection();
    });
  }

  const copyInviteCodeBtn = document.getElementById("copyInviteCodeBtn");
  const inviteInp = document.getElementById("settingsInviteCode");
  async function doCopyInviteCode(){
    const msg = document.getElementById("copyInviteCodeMsg");
    if(!inviteInp || !inviteInp.value) return;
    try{
      await navigator.clipboard.writeText(inviteInp.value);
      msg.textContent = ""; msg.className = "msg";
      // 按鈕本身變成「✓ 已複製」一下，不另外多一行字
      if(copyInviteCodeBtn){
        clearTimeout(doCopyInviteCode.t);
        copyInviteCodeBtn.classList.add("is-done");
        copyInviteCodeBtn.innerHTML = sbIcon("check") + "<span>" + t("common.copiedShort") + "</span>";
        const live = document.getElementById("copyInviteCodeLive"); if(live) live.textContent = t("settings.msg.copiedInviteCode");
        doCopyInviteCode.t = setTimeout(()=>{ copyInviteCodeBtn.classList.remove("is-done"); copyInviteCodeBtn.textContent = t("common.copy"); }, 1800);
      }
    }catch(e){
      inviteInp.select();
      msg.textContent = t("settings.msg.copyFailedSelected"); msg.className = "msg error";
    }
  }
  if(copyInviteCodeBtn) copyInviteCodeBtn.addEventListener("click", doCopyInviteCode);
  if(inviteInp) inviteInp.addEventListener("click", doCopyInviteCode);
  // 整列點哪裡都複製（邀請碼本身也是）
  const inviteCodeRow = document.getElementById("inviteCodeRow");
  if(inviteCodeRow) inviteCodeRow.addEventListener("click", (e)=>{ if(!e.target.closest("button, .msg")) doCopyInviteCode(); });

  // ---------- 邀請碼 QR code：掃了直接開登入頁，帶著 ?join= 邀請碼，
  // 對方登入/註冊完、發現自己沒有群組時會自動幫他把邀請碼填好。----------
  const qrModal = document.getElementById("qrModal");
  const qrModalOpenBtn = document.getElementById("qrModalOpenBtn");
  const qrModalCloseBtn = document.getElementById("qrModalCloseBtn");
  let qrRendered = false;
  if(qrModalOpenBtn && qrModal){
    qrModalOpenBtn.addEventListener("click", ()=>{
      qrModal.classList.add("show");
      if(!qrRendered){
        const code = document.getElementById("settingsInviteCode").value;
        const container = document.getElementById("inviteQrCanvas");
        if(code && container && typeof QRCode !== "undefined"){
          // 掃了開群組首頁：還沒登入的人登入或註冊後，邀請碼已經填好
          const joinUrl = new URL("/group/index.html", location.origin).href + "?join=" + encodeURIComponent(code);
          new QRCode(container, { text: joinUrl, width: 180, height: 180, correctLevel: QRCode.CorrectLevel.M });
          qrRendered = true;
        }
      }
    });
  }
  if(qrModalCloseBtn && qrModal){
    qrModalCloseBtn.addEventListener("click", ()=> qrModal.classList.remove("show"));
  }

  const createGroupModal = document.getElementById("createGroupModal");
  const createGroupModalOpenBtn = document.getElementById("createGroupModalOpenBtn");
  const createGroupModalCloseBtn = document.getElementById("createGroupModalCloseBtn");
  if(createGroupModalOpenBtn && createGroupModal){
    createGroupModalOpenBtn.addEventListener("click", ()=> createGroupModal.classList.add("show"));
  }
  if(createGroupModalCloseBtn && createGroupModal){
    createGroupModalCloseBtn.addEventListener("click", ()=> createGroupModal.classList.remove("show"));
  }

  const settingsJoinGroupBtn = document.getElementById("settingsJoinGroupBtn");
  if(settingsJoinGroupBtn){
    settingsJoinGroupBtn.addEventListener("click", async ()=>{
      const codeInp = document.getElementById("settingsJoinCode");
      const msg = document.getElementById("settingsJoinGroupMsg");
      const code = codeInp.value.trim();
      if(!code){ msg.textContent = t("settings.msg.enterInviteCode"); msg.className = "msg error"; return; }
      settingsJoinGroupBtn.disabled = true;
      msg.textContent = t("settings.msg.joining"); msg.className = "msg";
      const { data: joinedGroupId, error } = await sb.rpc("join_group", { p_invite_code: code, p_member_name: myMember.accountName });
      if(!error && joinedGroupId){ try { localStorage.setItem("sb-claim-ask", joinedGroupId); } catch(e){} } // 首頁問「你是誰？」
      if(error){
        settingsJoinGroupBtn.disabled = false;
        msg.textContent = t("settings.msg.joinFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error";
        return;
      }
      msg.textContent = t("settings.msg.joinedSwitching"); msg.className = "msg ok";
      showToast(t("settings.toast.groupJoined"), t("settings.toast.switchingOver"));
      setTimeout(()=> location.href = SETTINGS_PAGE.home, 900);
    });
  }

  const settingsCreateGroupBtn = document.getElementById("settingsCreateGroupBtn");
  if(settingsCreateGroupBtn){
    settingsCreateGroupBtn.addEventListener("click", async ()=>{
      const groupName = document.getElementById("settingsCreateGroupName").value.trim();
      const code = document.getElementById("settingsCreateGroupCode").value.trim();
      const msg = document.getElementById("settingsCreateGroupMsg");
      if(!groupName || !code){ msg.textContent = t("settings.msg.fillAllFields"); msg.className = "msg error"; return; }
      settingsCreateGroupBtn.disabled = true;
      msg.textContent = t("settings.msg.creating"); msg.className = "msg";
      const { error } = await sb.rpc("create_group", { p_group_name: groupName, p_member_name: myMember.accountName, p_creation_code: code });
      if(error){
        settingsCreateGroupBtn.disabled = false;
        msg.textContent = t("settings.msg.createFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error";
        return;
      }
      msg.textContent = t("settings.msg.createdSwitching"); msg.className = "msg ok";
      showToast(t("settings.toast.groupCreated"), groupName);
      setTimeout(()=> location.href = SETTINGS_PAGE.home, 900);
    });
  }

  const leaveGroupBtn = document.getElementById("leaveGroupBtn");
  if(leaveGroupBtn){
    leaveGroupBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("leaveGroupMsg");
      const groupName = (myGroups.find(r => r.group_id === myMember.group_id) || {}).groups;
      const typed = prompt(t("settings.leaveGroupPrompt", { group: (groupName && groupName.name) || t("settings.leaveGroupDefaultName"), word: t("settings.leaveGroupConfirmWord") }));
      if(typed === null) return;
      if(typed !== t("settings.leaveGroupConfirmWord")){ msg.textContent = t("settings.msg.inputMismatchCancelled"); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.leaving"); msg.className = "msg";
      const { error } = await sb.rpc("leave_group", { p_group_id: myMember.group_id });
      if(error){ msg.textContent = t("settings.msg.leaveFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.left"); msg.className = "msg ok";
      location.reload();
    });
  }

  const deleteGroupBtn = document.getElementById("deleteGroupBtn");
  if(deleteGroupBtn){
    deleteGroupBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("deleteGroupMsg");
      const groupName = ((myGroups.find(r => r.group_id === myMember.group_id) || {}).groups || {}).name || t("settings.deleteGroupDefaultName");
      const typed = prompt(t("settings.deleteGroupPrompt", { group: groupName }));
      if(typed === null) return;
      if(typed !== groupName){ msg.textContent = t("settings.msg.nameMismatchCancelled"); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.deleting"); msg.className = "msg";
      const { error } = await sb.rpc("delete_group", { p_group_id: myMember.group_id });
      if(error){ msg.textContent = t("settings.msg.deleteFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.deleted"); msg.className = "msg ok";
      location.reload();
    });
  }

  // ---------- 連結其他登入方式（Google／Discord）----------
  let linkedIdentities = [];
  async function renderLinkedIdentities(){
    const { data } = await sb.auth.getUserIdentities();
    linkedIdentities = (data && data.identities) || [];
    [["google", "linkGoogleBtn"], ["discord", "linkDiscordBtn"]].forEach(([provider, btnId])=>{
      const btn = document.getElementById(btnId);
      if(!btn) return;
      const linked = linkedIdentities.find(i => i.provider === provider);
      btn.textContent = linked ? t("settings.unlink") : t("settings.link");
      btn.classList.toggle("sbs-btn-quiet", !!linked);
      // 已連結：名稱底下寫「已連結」，一眼看出現在可以用哪些方式登入
      const body = btn.closest(".sbs-row") && btn.closest(".sbs-row").querySelector(".sbs-body");
      if(body){
        let hint = body.querySelector(".sbs-linked");
        if(!hint){ hint = document.createElement("span"); hint.className = "sbs-hint sbs-linked"; body.appendChild(hint); }
        hint.textContent = linked ? t("settings.linked") + (linked.identity_data && linked.identity_data.email ? " · " + linked.identity_data.email : "") : "";
        hint.hidden = !linked;
      }
    });
  }
  function wireLinkIdentityBtn(provider, btnId){
    const btn = document.getElementById(btnId);
    if(!btn) return;
    btn.addEventListener("click", async ()=>{
      const msg = document.getElementById("linkIdentityMsg");
      const linked = linkedIdentities.find(i => i.provider === provider);
      if(linked){
        if(linkedIdentities.length <= 1){ msg.textContent = t("settings.msg.onlyLoginMethod"); msg.className = "msg error"; return; }
        const ok = await sbConfirm(t("settings.unlinkConfirm", { provider: provider === "google" ? "Google" : "Discord" }));
        if(!ok) return;
        msg.textContent = t("common.processing"); msg.className = "msg";
        const { error } = await sb.auth.unlinkIdentity(linked);
        if(error){ msg.textContent = friendlyAuthErr(error) || t("settings.msg.unlinkFailed", { msg: error.message }); msg.className = "msg error"; return; }
        msg.textContent = t("settings.msg.unlinked"); msg.className = "msg ok";
        await renderLinkedIdentities();
      } else {
        const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
        if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser){
          const { data, error } = await sb.auth.linkIdentity({
            provider,
            options: {
              redirectTo: "com.splitbill.app://auth",
              skipBrowserRedirect: true
            }
          });
          if(error){ msg.textContent = friendlyAuthErr(error) || t("settings.msg.linkFailed", { msg: error.message }); msg.className = "msg error"; return; }
          if(data && data.url){
            await window.Capacitor.Plugins.Browser.open({ url: data.url });
          }
        } else {
          const { error } = await sb.auth.linkIdentity({
            provider,
            // 回到 Splitbill 的設定頁（在 Supabase 允許的轉址清單裡），它再帶著結果轉回帳號設定
            options: { redirectTo: location.origin + "/splitbill/settings.html?tab=account" }
          });
          if(error){ msg.textContent = friendlyAuthErr(error) || t("settings.msg.linkFailed", { msg: error.message }); msg.className = "msg error"; }
        }
      }
    });
  }
  wireLinkIdentityBtn("google", "linkGoogleBtn");
  wireLinkIdentityBtn("discord", "linkDiscordBtn");

  if(typeof window.Capacitor !== "undefined" && window.Capacitor.Plugins && window.Capacitor.Plugins.App){
    window.Capacitor.Plugins.App.addListener("appUrlOpen", async ()=>{
      if(window.Capacitor.Plugins.Browser){
        try{ await window.Capacitor.Plugins.Browser.close(); }catch(e){}
      }
      await renderLinkedIdentities();
    });
  }

  // ---------- 網頁端備援：若在外部瀏覽器完成 OAuth 連結，且為 Android 行動裝置，自動觸發跳回 App ----------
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

  // linkIdentity() 是導去 Google/Discord 再導回來這頁，導回來當下失敗
  // （例如那個帳號已經連結別的 Splitbill 帳號了）沒辦法用一般的 try/catch
  // 接到——Supabase 是把錯誤塞在導回來的網址參數裡，這裡要自己撈出來顯示，
  // 不然使用者只會看到「什麼都沒發生」，完全不知道連結失敗了。
  function checkLinkIdentityRedirectError(){
    const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
    const searchParams = new URLSearchParams(location.search);
    const errorDesc = hashParams.get("error_description") || searchParams.get("error_description")
      || hashParams.get("error") || searchParams.get("error");
    if(!errorDesc) return;
    const msg = document.getElementById("linkIdentityMsg");
    if(msg){
      msg.textContent = friendlyAuthErr({ message: errorDesc }) || t("settings.msg.linkFailed", { msg: errorDesc });
      msg.className = "msg error";
    }
    history.replaceState(null, "", location.pathname);
  }

  // 刪除帳號的確認：App 自己的對話框，要打出確認字才按得下去（不用瀏覽器的 prompt，App 裡也正常）
  function confirmDeleteAccount(word){
    const esc = (s)=> String(s).replace(/[&<>"]/g, (c)=> ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" })[c]);
    const html = "<p class=\"sb-del-text\">" + esc(t("settings.deleteAccountPrompt")) + "</p>"
      + "<label class=\"sb-del-label\" for=\"sbDelWord\">" + esc(t("settings.deleteAccountTypeLabel", { word })) + "</label>"
      + "<input type=\"text\" id=\"sbDelWord\" class=\"sb-del-input\" autocomplete=\"off\" autocapitalize=\"off\" spellcheck=\"false\">";
    const p = showSbDialog({ title: t("settings.deleteAccountLabel"), html, confirmText: t("settings.deleteAccountGo"), cancelText: t("common.cancel") });
    const input = document.getElementById("sbDelWord");
    const go = document.querySelector("#sbDialogActions .sb-dialog-confirm");
    let typed = "";
    if(go){ go.classList.add("is-danger"); go.disabled = true; }
    if(input){
      input.addEventListener("input", ()=>{ typed = input.value.trim(); if(go) go.disabled = typed !== word; });
      input.addEventListener("keydown", (e)=>{ if(e.key === "Enter" && !e.isComposing && go && !go.disabled) go.click(); });
      setTimeout(()=> input.focus(), 60);
    }
    return p.then((ok)=>{ if(go){ go.disabled = false; go.classList.remove("is-danger"); } return ok && typed === word; });
  }

  // 登出（帳號分頁）：清掉這台裝置上群組首頁存的內容，回群組首頁
  const accountLogoutBtn = document.getElementById("accountLogoutBtn");
  if(accountLogoutBtn){
    accountLogoutBtn.addEventListener("click", async ()=>{
      accountLogoutBtn.disabled = true;
      try{ Object.keys(localStorage).forEach((k)=>{ if(k.startsWith("group-home:")) localStorage.removeItem(k); }); localStorage.removeItem("sb_login_time"); }catch(e){}
      try{ if(sb) await sb.auth.signOut(); }catch(e){}
      location.href = (window.SB_SETTINGS_PAGE && window.SB_SETTINGS_PAGE.home) || "/group/index.html";
    });
  }

  const deleteAccountBtn = document.getElementById("deleteAccountBtn");
  if(deleteAccountBtn){
    deleteAccountBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("deleteAccountMsg");
      const word = t("settings.deleteAccountConfirmWord");
      if(!(await confirmDeleteAccount(word))) return;
      msg.textContent = t("common.processing"); msg.className = "msg";
      const { error } = await sb.rpc("delete_account");
      if(error){ msg.textContent = t("settings.msg.deleteAccountFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return; }
      // 派派照片只有本人用得到：帳號刪掉就一起刪（隱私權政策有寫）。帳號刪成功才刪，免得還沒結清就先沒了照片；
      // 這時登入憑證還有效，刪得到自己的資料夾。舊版放在公開 avatars 的派派檔也一起清（大頭貼留給群組對帳）
      try {
        const uid = currentUser && currentUser.id;
        if(uid){
          const pai = sb.storage.from("pai");
          const { data: mine } = await pai.list(uid, { limit: 1000 });
          if(mine && mine.length) await pai.remove(mine.map(f => uid + "/" + f.name));
          const old = sb.storage.from("avatars");
          const { data: legacy } = await old.list(uid, { limit: 100, search: "pai" });
          const paiFiles = (legacy || []).map(f => f.name).filter(n => /^pai(\.json|-)/.test(n));
          if(paiFiles.length) await old.remove(paiFiles.map(n => uid + "/" + n));
        }
      } catch(e){ console.warn("派派照片沒刪乾淨：", e); }
      try { indexedDB.deleteDatabase("sb-pai"); } catch(e){}
      ["sb-pai-photos", "sb-pai-use-photos", "sb-pai-has-photos", "sb-pai-del", "sb-pai-on-dirty", "sb-pai-synced", "sb-pai-sync-at"].forEach(k => { try { localStorage.removeItem(k); } catch(e){} });
      await sb.auth.signOut();
      location.href = "/group/index.html";
    });
  }

  function getEffectiveAvatarUrl(){
    // 1. 若 DOM 中的大頭貼預覽有 img 元素且 src 有值，直接取該圖片的 src（保證與畫面上看到的 100% 絕對一致）
    const previewImg = document.querySelector("#settingsAvatarPreview img");
    if(previewImg && previewImg.src && !previewImg.src.includes("undefined") && !previewImg.src.includes("null")){
      return previewImg.src;
    }
    // 2. 優先從 Supabase members 資料庫的 avatar_url
    if(myMember && myMember.avatar_url) return myMember.avatar_url;
    if(window.myMember && window.myMember.avatar_url) return window.myMember.avatar_url;
    // 3. 從本地快取
    if(myMember && myMember.id){
      const cached = localStorage.getItem("sb_avatar_" + myMember.id);
      if(cached) return cached;
    }
    if(currentUser && currentUser.id){
      const cached = localStorage.getItem("sb_avatar_" + currentUser.id);
      if(cached) return cached;
    }
    const myAvatar = localStorage.getItem("sb_my_avatar");
    if(myAvatar) return myAvatar;
    // 4. 最後才是 user_metadata
    if(currentUser && currentUser.user_metadata && currentUser.user_metadata.avatar_url){
      return currentUser.user_metadata.avatar_url;
    }
    return "";
  }

  function renderSettingsAvatarPreview(){
    const previewEl = document.getElementById("settingsAvatarPreview");
    const removeBtn = document.getElementById("removeAvatarBtn");
    const zoomBtn = document.getElementById("avatarZoomBtn");
    if(!previewEl) return;
    const currentAvatar = (myMember && myMember.avatar_url) ||
                          (window.myMember && window.myMember.avatar_url) ||
                          (currentUser && currentUser.user_metadata && currentUser.user_metadata.avatar_url) ||
                          localStorage.getItem("sb_my_avatar") || "";
    const memberObj = myMember ? { ...myMember, avatar_url: currentAvatar } : { name: currentUser ? currentUser.email : "?", avatar_url: currentAvatar };
    previewEl.innerHTML = renderAvatarHTML(memberObj, "avatar-xl");
    const hasPhoto = Boolean(currentAvatar || previewEl.querySelector("img"));
    if(removeBtn) removeBtn.classList.toggle("hidden", !hasPhoto);
    if(zoomBtn) zoomBtn.classList.toggle("hidden", !hasPhoto);
  }

  function openAvatarModal(){
    const currentAvatar = getEffectiveAvatarUrl();
    if(!currentAvatar){
      // 還沒有相片：點頭像就直接選相片（不再跳「上傳後才能看大圖」的提示）
      const fileIn = document.getElementById("avatarFileInput");
      if(fileIn){ fileIn.value = ""; fileIn.click(); }
      return;
    }
    const modal = document.getElementById("avatarModal");
    const img = document.getElementById("avatarModalImg");
    if(modal && img){
      img.src = currentAvatar;
      modal.classList.add("show");
    }
  }

  const avatarZoomBtn = document.getElementById("avatarZoomBtn");
  if(avatarZoomBtn){
    avatarZoomBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      openAvatarModal();
    });
  }
  const settingsAvatarPreviewEl = document.getElementById("settingsAvatarPreview");
  if(settingsAvatarPreviewEl){
    settingsAvatarPreviewEl.addEventListener("click", openAvatarModal);
  }

  const avatarModal = document.getElementById("avatarModal");
  const avatarModalCloseBtn = document.getElementById("avatarModalCloseBtn");
  if(avatarModalCloseBtn && avatarModal){
    avatarModalCloseBtn.addEventListener("click", ()=> avatarModal.classList.remove("show"));
  }

  // 把裁切完的正方形 base64 圖片轉成檔案，上傳到 Supabase Storage（不再
  // 把整張圖片的 Base64 文字塞進資料庫欄位）——欄位裡只存一個網址字串，
  // 好處：(1) members 查詢一次抓全部人的頭像時，不用把每個人的完整圖片
  // 資料都傳一次，抓群組成員清單會快很多；(2) 網址是可以被瀏覽器正常
  // 快取的圖片資源，換頁不會重複下載同一張圖。上傳路徑用「自己的
  // user id」當資料夾名稱，Storage 那邊的權限規則只允許本人寫入自己
  // 的資料夾，同一個路徑用 upsert 覆蓋，網址後面加時間戳記讓瀏覽器在
  // 換頭貼之後不會繼續顯示快取住的舊圖。
  async function uploadAvatarBase64(base64, msg){
    if(!currentUser || !currentUser.id){
      if(msg){ msg.textContent = t("settings.msg.notLoggedInUpload"); msg.className = "msg error"; }
      return false;
    }

    let avatarUrl;
    try {
      const blob = await (await fetch(base64)).blob();
      const path = `${currentUser.id}/avatar.jpg`;
      const { error: uploadErr } = await sb.storage.from("avatars").upload(path, blob, {
        contentType: "image/jpeg",
        upsert: true
      });
      if(uploadErr) throw uploadErr;
      const { data: pub } = sb.storage.from("avatars").getPublicUrl(path);
      avatarUrl = pub.publicUrl + "?t=" + Date.now();
    } catch(uploadErr){
      console.error("avatar storage upload error:", uploadErr);
      if(msg){ msg.textContent = t("settings.msg.uploadFailed", { msg: uploadErr.message || t("common.tryAgainLater") }); msg.className = "msg error"; }
      return false;
    }

    const { data: updateRes, error: updateErr } = await sb.auth.updateUser({ data: { avatar_url: avatarUrl } });
    if(updateErr){
      console.error("auth updateUser error:", updateErr);
      if(msg){ msg.textContent = t("settings.msg.cloudSyncFailed", { msg: updateErr.message }); msg.className = "msg error"; }
      return false;
    }
    if(updateRes && updateRes.user){
      currentUser = updateRes.user;
      window.currentUser = updateRes.user;
    }

    // 同步寫入 members 資料庫表（跨群組觸發器會自動同步所有群組）。
    // Supabase 查詢失敗是回傳 {error}、不是丟例外，只包 try/catch
    // 接不到，要自己檢查 error 才會發現這裡其實沒寫進去。
    try {
      if(currentUser && currentUser.id){
        const { error: memberAvatarErr } = await sb.from("members").update({ avatar_url: avatarUrl }).eq("user_id", currentUser.id);
        if(memberAvatarErr) console.warn("members avatar_url database update error:", memberAvatarErr);
      }
    } catch(dbErr){
      console.warn("members avatar_url database update error:", dbErr);
    }

    if(myMember){
      myMember.avatar_url = avatarUrl;
      localStorage.setItem("sb_avatar_" + myMember.id, avatarUrl);
      if(myMember.user_id) localStorage.setItem("sb_avatar_" + myMember.user_id, avatarUrl);
    }
    if(currentUser){
      localStorage.setItem("sb_avatar_" + currentUser.id, avatarUrl);
      if(currentUser.user_metadata) currentUser.user_metadata.avatar_url = avatarUrl;
    }
    localStorage.setItem("sb_my_avatar", avatarUrl);
    if(window.myMember) window.myMember.avatar_url = avatarUrl;
    if(window.currentUser && window.currentUser.user_metadata) window.currentUser.user_metadata.avatar_url = avatarUrl;

    renderSettingsAvatarPreview();
    const whoamiAvatarEl = document.getElementById("whoamiAvatar");
    if(whoamiAvatarEl && myMember) whoamiAvatarEl.innerHTML = renderAvatarHTML(myMember, "avatar-md whoami-avatar");

    if(msg){ msg.textContent = t("settings.msg.avatarUpdated"); msg.className = "msg ok"; }
    return true;
  }

  // ---------- 大頭貼裁切彈窗：選好照片後先讓使用者拖曳、縮放挑選要保留的
  // 範圍，確認後才裁成正方形上傳——不再是選到照片就直接用置中裁切。----------
  const avatarCropModal = document.getElementById("avatarCropModal");
  const avatarCropStage = document.getElementById("avatarCropStage");
  const avatarCropImg = document.getElementById("avatarCropImg");
  const avatarCropZoom = document.getElementById("avatarCropZoom");
  const avatarCropCloseBtn = document.getElementById("avatarCropCloseBtn");
  const avatarCropRetakeBtn = document.getElementById("avatarCropRetakeBtn");
  const avatarCropConfirmBtn = document.getElementById("avatarCropConfirmBtn");

  let cropImgEl = null; // 目前載入、待裁切的原始圖片 Image 物件
  let cropBaseScale = 1; // 讓圖片短邊剛好等於裁切框邊長的基礎縮放
  let cropZoom = 1; // 使用者額外調整的縮放倍率（1 ~ 3）
  let cropOffsetX = 0, cropOffsetY = 0; // 額外的拖曳位移（裁切框像素）
  let cropDragging = false, cropDragStartX = 0, cropDragStartY = 0, cropDragStartOffX = 0, cropDragStartOffY = 0;
  const CROP_STAGE_SIZE = 240;
  const CROP_OUTPUT_SIZE = 320;

  function clampCropOffset(){
    const dispW = cropImgEl.naturalWidth * cropBaseScale * cropZoom;
    const dispH = cropImgEl.naturalHeight * cropBaseScale * cropZoom;
    const maxX = Math.max(0, (dispW - CROP_STAGE_SIZE) / 2);
    const maxY = Math.max(0, (dispH - CROP_STAGE_SIZE) / 2);
    cropOffsetX = Math.min(maxX, Math.max(-maxX, cropOffsetX));
    cropOffsetY = Math.min(maxY, Math.max(-maxY, cropOffsetY));
  }

  function applyCropTransform(){
    if(!cropImgEl) return;
    clampCropOffset();
    const totalScale = cropBaseScale * cropZoom;
    avatarCropImg.style.width = (cropImgEl.naturalWidth * totalScale) + "px";
    avatarCropImg.style.height = (cropImgEl.naturalHeight * totalScale) + "px";
    avatarCropImg.style.transform = `translate(-50%, -50%) translate(${cropOffsetX}px, ${cropOffsetY}px)`;
  }

  function openAvatarCropModal(img){
    cropImgEl = img;
    cropBaseScale = CROP_STAGE_SIZE / Math.min(img.naturalWidth, img.naturalHeight);
    cropZoom = 1;
    cropOffsetX = 0;
    cropOffsetY = 0;
    if(avatarCropZoom) avatarCropZoom.value = 100;
    avatarCropImg.src = img.src;
    applyCropTransform();
    if(avatarCropModal) avatarCropModal.classList.add("show");
  }

  function closeAvatarCropModal(){
    if(avatarCropModal) avatarCropModal.classList.remove("show");
    cropImgEl = null;
  }

  if(avatarCropStage){
    avatarCropStage.addEventListener("pointerdown", (e)=>{
      if(!cropImgEl) return;
      cropDragging = true;
      avatarCropStage.classList.add("dragging");
      avatarCropStage.setPointerCapture(e.pointerId);
      cropDragStartX = e.clientX;
      cropDragStartY = e.clientY;
      cropDragStartOffX = cropOffsetX;
      cropDragStartOffY = cropOffsetY;
    });
    avatarCropStage.addEventListener("pointermove", (e)=>{
      if(!cropDragging) return;
      cropOffsetX = cropDragStartOffX + (e.clientX - cropDragStartX);
      cropOffsetY = cropDragStartOffY + (e.clientY - cropDragStartY);
      applyCropTransform();
    });
    const endDrag = ()=>{
      cropDragging = false;
      avatarCropStage.classList.remove("dragging");
    };
    avatarCropStage.addEventListener("pointerup", endDrag);
    avatarCropStage.addEventListener("pointercancel", endDrag);
    avatarCropStage.addEventListener("wheel", (e)=>{
      if(!cropImgEl || !avatarCropZoom) return;
      e.preventDefault();
      const next = Math.min(300, Math.max(100, Number(avatarCropZoom.value) - Math.sign(e.deltaY) * 10));
      avatarCropZoom.value = next;
      cropZoom = next / 100;
      applyCropTransform();
    }, { passive:false });
  }

  if(avatarCropZoom){
    avatarCropZoom.addEventListener("input", ()=>{
      cropZoom = Number(avatarCropZoom.value) / 100;
      applyCropTransform();
    });
  }

  if(avatarCropCloseBtn) avatarCropCloseBtn.addEventListener("click", closeAvatarCropModal);
  if(avatarCropRetakeBtn){
    avatarCropRetakeBtn.addEventListener("click", ()=>{
      closeAvatarCropModal();
      const avatarFileInputEl = document.getElementById("avatarFileInput");
      if(avatarFileInputEl){ avatarFileInputEl.value = ""; avatarFileInputEl.click(); }
    });
  }
  if(avatarCropConfirmBtn){
    avatarCropConfirmBtn.addEventListener("click", async ()=>{
      if(!cropImgEl) return;
      const msg = document.getElementById("avatarMsg");
      avatarCropConfirmBtn.disabled = true;
      avatarCropConfirmBtn.textContent = t("common.processing");
      try {
        const totalScale = cropBaseScale * cropZoom;
        const dispW = cropImgEl.naturalWidth * totalScale;
        const dispH = cropImgEl.naturalHeight * totalScale;
        // 裁切框在「圖片顯示座標」裡的左上角位置，再換算回原圖的實際像素座標
        const srcX = (dispW / 2 - CROP_STAGE_SIZE / 2 - cropOffsetX) / totalScale;
        const srcY = (dispH / 2 - CROP_STAGE_SIZE / 2 - cropOffsetY) / totalScale;
        const srcSize = CROP_STAGE_SIZE / totalScale;

        const canvas = document.createElement("canvas");
        canvas.width = CROP_OUTPUT_SIZE;
        canvas.height = CROP_OUTPUT_SIZE;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(cropImgEl, srcX, srcY, srcSize, srcSize, 0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);
        const base64 = canvas.toDataURL("image/jpeg", 0.85);

        if(msg){ msg.textContent = t("settings.processingImage"); msg.className = "msg"; }
        closeAvatarCropModal();
        await uploadAvatarBase64(base64, msg);
      } finally {
        avatarCropConfirmBtn.disabled = false;
        avatarCropConfirmBtn.textContent = t("settings.useThisPhoto");
      }
    });
  }

  const avatarFileInput = document.getElementById("avatarFileInput");
  if(avatarFileInput){
    avatarFileInput.addEventListener("change", (e)=>{
      const file = e.target.files && e.target.files[0];
      if(!file) return;
      const msg = document.getElementById("avatarMsg");
      if(!file.type.startsWith("image/")){
        if(msg){ msg.textContent = t("settings.msg.selectImageFile"); msg.className = "msg error"; }
        return;
      }
      if(msg){ msg.textContent = ""; msg.className = "msg"; }
      const reader = new FileReader();
      reader.onload = (re) => {
        const img = new Image();
        img.onload = () => openAvatarCropModal(img);
        img.onerror = () => {
          if(msg){ msg.textContent = t("settings.msg.imageReadFailed"); msg.className = "msg error"; }
        };
        img.src = re.target.result;
      };
      reader.onerror = () => {
        if(msg){ msg.textContent = t("settings.msg.fileReadFailed"); msg.className = "msg error"; }
      };
      reader.readAsDataURL(file);
    });
  }

  const removeAvatarBtn = document.getElementById("removeAvatarBtn");
  if(removeAvatarBtn){
    removeAvatarBtn.addEventListener("click", async ()=>{
      const ok = await sbConfirm(t("settings.removeAvatarConfirm"));
      if(!ok) return;
      const msg = document.getElementById("avatarMsg");

      // 1. 清除所有本地快取與全域快取
      if(myMember){
        localStorage.removeItem("sb_avatar_" + myMember.id);
        if(myMember.user_id) localStorage.removeItem("sb_avatar_" + myMember.user_id);
      }
      if(currentUser){
        localStorage.removeItem("sb_avatar_" + currentUser.id);
      }
      localStorage.removeItem("sb_my_avatar");
      if(window.memberAvatars){
        if(myMember && myMember.id) delete window.memberAvatars[myMember.id];
        if(currentUser && currentUser.id) delete window.memberAvatars[currentUser.id];
      }

      // 2. 清除記憶體中對應的 avatar_url
      if(myMember) myMember.avatar_url = "";
      if(window.myMember) window.myMember.avatar_url = "";
      if(currentUser && currentUser.user_metadata) currentUser.user_metadata.avatar_url = "";
      if(window.currentUser && window.currentUser.user_metadata) window.currentUser.user_metadata.avatar_url = "";

      // 3. 立即重新渲染預覽與頂部登入頭像
      renderSettingsAvatarPreview();
      const whoamiAvatarEl = document.getElementById("whoamiAvatar");
      if(whoamiAvatarEl && myMember) whoamiAvatarEl.innerHTML = renderAvatarHTML(myMember, "avatar-md whoami-avatar");

      // 4. 同步更新至遠端 Supabase Auth 與 Members
      try {
        const { error: authAvatarErr } = await sb.auth.updateUser({ data: { avatar_url: "" } });
        if(authAvatarErr) console.warn("auth updateUser avatar_url error:", authAvatarErr);
      } catch(err){
        console.warn("auth updateUser avatar_url error:", err);
      }
      try {
        const { error: clearAvatarErr } = await sb.from("members").update({ avatar_url: null }).eq("user_id", currentUser.id);
        if(clearAvatarErr) console.warn("members avatar_url 清除失敗：", clearAvatarErr);
      } catch(e){
        console.warn("members avatar_url 清除異常：", e);
      }
      // 順手把 Storage 裡的檔案也刪掉，純粹清理，失敗也不影響移除頭像
      // 這個操作本身（畫面跟資料庫都已經清乾淨了）。
      try {
        await sb.storage.from("avatars").remove([`${currentUser.id}/avatar.jpg`]);
      } catch(e){
        console.warn("avatar storage 清除異常：", e);
      }

      if(msg){ msg.textContent = t("settings.msg.avatarRemoved"); msg.className = "msg ok"; }
    });
  }

  // 帳戶姓名已經跟全域使用者名稱合併成同一個欄位：全站唯一，登入頁「帳戶
  // 名稱或電子信箱」那個欄位可以直接打這個名字登入。members.name（每個
  // 群組各一筆、當作沒設定暱稱時的預設顯示名稱）不用在這裡另外手動更新
  // ——資料庫那邊有 trigger 會在 usernames 存檔後自動同步過去，也會在
  // members 被寫入時強制對齊 usernames，兩邊保證不會兜不起來，不用靠
  // 前端連續呼叫兩次 API 自己維護一致性。格式要求（中文/英文/數字/底線，
  // 2~20 字）要跟資料庫 usernames 表那條 check constraint 保持一致，
  // 不然使用者在這裡看不出哪裡錯、直接被資料庫擋下來才看到生硬的錯誤。
  const USERNAME_FORMAT_RE = /^[A-Za-z0-9_一-龥]{2,20}$/;
  const saveNameBtn = document.getElementById("saveNameBtn");
  if(saveNameBtn){
    saveNameBtn.addEventListener("click", async ()=>{
      const newName = document.getElementById("settingsName").value.trim();
      const msg = document.getElementById("nameMsg");
      if(!USERNAME_FORMAT_RE.test(newName)){
        msg.textContent = t("settings.msg.usernameFormatInvalid");
        msg.className = "msg error";
        return;
      }
      const { error } = await sb.from("usernames").upsert({ user_id: currentUser.id, username: newName });
      if(error){
        if(error.code === "23505"){ msg.textContent = t("settings.msg.usernameTakenRetry"); msg.className = "msg error"; return; }
        msg.textContent = t("common.updateFailed", { msg: error.message }); msg.className = "msg error"; return;
      }
      await loadMembers();
      msg.textContent = t("settings.msg.usernameUpdated"); msg.className = "msg ok";
    });
  }

  const saveNicknameBtn = document.getElementById("saveNicknameBtn");
  if(saveNicknameBtn){
    saveNicknameBtn.addEventListener("click", async ()=>{
      const newNickname = document.getElementById("settingsNickname").value.trim();
      const msg = document.getElementById("nicknameMsg");
      // 留空表示清掉這個群組的暱稱，改回顯示全域使用者名稱。這個群組裡
      // 「暱稱優先、沒設就用全域使用者名稱」這個有效顯示名稱不能跟同群組
      // 其他還在群組中的人重複，是資料庫那條 unique index 擋的
      // （members_group_active_display_name_unique），撞到會是 23505。
      const { error } = await sb.from("members").update({ nickname: newNickname || null }).eq("id", myMember.id);
      if(error){
        if(error.code === "23505"){ msg.textContent = t("settings.msg.nicknameTakenRetry"); msg.className = "msg error"; return; }
        msg.textContent = t("common.updateFailed", { msg: friendlyGroupErr(error.message) }); msg.className = "msg error"; return;
      }
      await loadMembers();
      msg.textContent = newNickname ? t("settings.msg.nicknameUpdated") : t("settings.msg.nicknameCleared"); msg.className = "msg ok";
    });
  }

  // ---------- 收款帳戶：可新增多筆，每筆是「銀行/行動支付 + 帳號」 ----------
  // 銀行選單原本用原生 <select>，但 select 的內容寬度沒辦法縮小，手機
  // 版一行塞不下文字會被裁切。改成藥丸按鈕（收合時只顯示代碼，例如
  // 「013」；行動支付/其他銀行沒有真代碼就顯示名稱前兩字）+ 點下去才
  // 彈出的完整清單，觸發按鈕本身可以做得很窄，帳號欄位就有足夠空間，
  // 不用再靠斷點拆行。
  function bankNameForCode(code){
    const b = (window.TAIWAN_BANKS || []).find(x => x.code === code);
    return b ? b.name : "";
  }
  function isWalletCode(code){
    const b = (window.TAIWAN_BANKS || []).find(x => x.code === code);
    return !!(b && b.category === "wallet");
  }
  function bankPopoverHtml(selectedCode){
    const all = window.TAIWAN_BANKS || [];
    const opt = b => `<button type="button" class="payment-bank-option${b.code === selectedCode ? " active" : ""}" data-code="${b.code}">${window.formatBankLabel ? window.formatBankLabel(b.code, b.name) : b.name}</button>`;
    const wallets = all.filter(b => b.category === "wallet");
    const banks = all.filter(b => b.category !== "wallet");
    return `
      <div class="payment-bank-popover hidden">
        <div class="payment-bank-group-label">${t("settings.bankGroupWallet")}</div>
        ${wallets.map(opt).join("")}
        <div class="payment-bank-group-label">${t("settings.bankGroupBank")}</div>
        ${banks.map(opt).join("")}
      </div>
    `;
  }
  function closeAllBankPopovers(){
    document.querySelectorAll(".payment-bank-popover").forEach(p => p.classList.add("hidden"));
  }
  document.addEventListener("click", (e)=>{
    if(!e.target.closest(".payment-bank-picker")) closeAllBankPopovers();
  });
  function wirePaymentAccountRow(rowEl){
    const pickerEl = rowEl.querySelector(".payment-bank-picker");
    const triggerEl = rowEl.querySelector(".payment-bank-trigger");
    const popoverEl = rowEl.querySelector(".payment-bank-popover");
    const numInp = rowEl.querySelector(".payment-account-num");
    if(triggerEl && popoverEl){
      triggerEl.addEventListener("click", (e)=>{
        e.stopPropagation();
        const willOpen = popoverEl.classList.contains("hidden");
        closeAllBankPopovers();
        popoverEl.classList.toggle("hidden", !willOpen);
      });
      popoverEl.querySelectorAll(".payment-bank-option").forEach(optBtn => {
        optBtn.addEventListener("click", ()=>{
          const code = optBtn.dataset.code;
          pickerEl.dataset.code = code;
          triggerEl.textContent = window.formatBankShortLabel ? window.formatBankShortLabel(code, bankNameForCode(code)) : code;
          popoverEl.querySelectorAll(".payment-bank-option").forEach(o => o.classList.toggle("active", o === optBtn));
          popoverEl.classList.add("hidden");
          if(numInp) numInp.placeholder = isWalletCode(code) ? t("settings.accountPlaceholderOptional") : t("settings.accountPlaceholder");
        });
      });
    }
    const copyBtn = rowEl.querySelector(".payment-account-copy");
    if(copyBtn){
      copyBtn.addEventListener("click", async ()=>{
        const num = rowEl.querySelector(".payment-account-num").value.trim();
        if(!num) return;
        try {
          await navigator.clipboard.writeText(num);
          copyBtn.textContent = "✓";
          setTimeout(()=>{ copyBtn.innerHTML = sbIcon("list"); }, 1200);
        } catch(e){}
      });
    }
    const delBtn = rowEl.querySelector(".payment-account-del");
    if(delBtn) delBtn.addEventListener("click", ()=> rowEl.remove());
  }
  function addPaymentAccountRow(acc){
    const wrap = document.getElementById("paymentAccountsList");
    if(!wrap) return;
    const row = document.createElement("div");
    row.className = "payment-account-row";
    // 新增空白列時預設選第一個行動支付選項（跟原本 <select> 的預設行為一致）
    const firstOption = (window.TAIWAN_BANKS || [])[0];
    const initialCode = (acc && acc.bankCode) || (firstOption ? firstOption.code : "");
    const initialShortLabel = window.formatBankShortLabel ? window.formatBankShortLabel(initialCode, bankNameForCode(initialCode)) : initialCode;
    row.innerHTML = `
      <button type="button" class="payment-account-drag-handle" title="${t("settings.dragToReorder")}" aria-label="${t("settings.dragToReorder")}">⠿</button>
      <div class="payment-bank-picker" data-code="${initialCode}">
        <button type="button" class="payment-bank-trigger">${escapeHtml(initialShortLabel)}</button>
        ${bankPopoverHtml(initialCode)}
      </div>
      <input type="text" class="payment-account-num" placeholder="${isWalletCode(initialCode) ? t("settings.accountPlaceholderOptional") : t("settings.accountPlaceholder")}" value="${escapeHtml((acc && acc.account) || "")}">
      <button type="button" class="payment-account-copy" title="${t("settings.copyAccount")}" aria-label="${t("settings.copyAccount")}"><span class="sb-ico" style="--ico:var(--ico-list)" aria-hidden="true"></span></button>
      <button type="button" class="payment-account-del" title="${t("settings.deleteThisAccount")}" aria-label="${t("settings.delete")}">✕</button>
    `;
    wrap.appendChild(row);
    wirePaymentAccountRow(row);
  }
  function renderPaymentAccountRows(accounts){
    const wrap = document.getElementById("paymentAccountsList");
    if(!wrap) return;
    wrap.innerHTML = "";
    (accounts || []).forEach(acc => addPaymentAccountRow(acc));
  }

  // 拖曳調整帳戶順序：拖曳中用 transform 讓其他列即時讓位（只是視覺上
  // 位移，DOM 順序不變），放開的那一刻才真的用 insertBefore 搬動 DOM
  // 節點一次——比「拖曳過程中不斷即時搬動 DOM」簡單很多，不用處理
  // 搬動後座標系整個變動、transform 要重新校正的問題。儲存時就是照
  // 目前 DOM 順序讀出每一列，所以排序完不用額外再存一個順序欄位。
  (function initPaymentAccountDragReorder(){
    const wrap = document.getElementById("paymentAccountsList");
    if(!wrap) return;
    wrap.addEventListener("pointerdown", (e)=>{
      const handle = e.target.closest(".payment-account-drag-handle");
      if(!handle) return;
      const row = handle.closest(".payment-account-row");
      if(!row) return;
      e.preventDefault();

      const rows = [...wrap.querySelectorAll(".payment-account-row")];
      const startIndex = rows.indexOf(row);
      const startY = e.clientY;
      const rowHeight = row.getBoundingClientRect().height + 3;
      let targetIndex = startIndex;

      row.classList.add("dragging");
      try { handle.setPointerCapture(e.pointerId); } catch(err){}

      function onMove(ev){
        const dy = ev.clientY - startY;
        row.style.transform = `translateY(${dy}px)`;
        const shift = Math.round(dy / rowHeight);
        targetIndex = Math.max(0, Math.min(rows.length - 1, startIndex + shift));
        rows.forEach((r, i) => {
          if(r === row) return;
          let visualIndex = i;
          if(i > startIndex && i <= targetIndex) visualIndex = i - 1;
          else if(i < startIndex && i >= targetIndex) visualIndex = i + 1;
          const offset = (visualIndex - i) * rowHeight;
          r.style.transform = offset ? `translateY(${offset}px)` : "";
        });
      }
      function onUp(ev){
        row.classList.remove("dragging");
        try { handle.releasePointerCapture(ev.pointerId); } catch(err){}
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        rows.forEach(r => { r.style.transform = ""; });
        if(targetIndex !== startIndex){
          const others = rows.filter(r => r !== row);
          const ref = others[targetIndex] || null;
          if(ref) wrap.insertBefore(row, ref);
          else wrap.appendChild(row);
        }
      }
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  })();

  const addPaymentAccountBtn = document.getElementById("addPaymentAccountBtn");
  if(addPaymentAccountBtn){
    addPaymentAccountBtn.addEventListener("click", ()=> addPaymentAccountRow(null));
  }

  const savePaymentInfoBtn = document.getElementById("savePaymentInfoBtn");
  if(savePaymentInfoBtn){
    savePaymentInfoBtn.addEventListener("click", async ()=>{
      const msg = document.getElementById("paymentInfoMsg");
      const rows = [...document.querySelectorAll("#paymentAccountsList .payment-account-row")];
      const accounts = rows.map(row => {
        const bankCode = row.querySelector(".payment-bank-picker").dataset.code || "";
        const account = row.querySelector(".payment-account-num").value.trim();
        const bankObj = (window.TAIWAN_BANKS || []).find(b => b.code === bankCode);
        return { bankCode, bankName: bankObj ? bankObj.name : "", account, isWallet: !!(bankObj && bankObj.category === "wallet") };
      // 行動支付不用填帳號也能存，銀行轉帳沒填帳號的列才略過不存。
      }).filter(a => a.account || a.isWallet)
        .map(({ isWallet, ...rest }) => rest);
      // 收款帳戶是「帳號」層級的設定、不分群組共用同一份，且內容已改成
      // 用 Supabase Vault 加密存放（見 set_payment_accounts RPC），不再
      // 是 members 表裡的明碼欄位，所以這裡改成呼叫 RPC 寫入，資料庫
      // 那邊自己決定要新建 secret 還是更新既有 secret。
      const { error } = await sb.rpc("set_payment_accounts", { p_accounts: accounts });
      if(error){ msg.textContent = t("common.updateFailed", { msg: error.message }); msg.className = "msg error"; return; }
      await loadMembers();
      renderPaymentAccountRows(accounts);
      msg.textContent = accounts.length ? t("settings.msg.paymentAccountsUpdated") : t("settings.msg.paymentAccountsCleared"); msg.className = "msg ok";
    });
  }

  // 收款帳戶本身是「帳號」層級、跨群組共用同一份資料（見上面 save 的
  // 註解），但「要不要在這個群組顯示」是每個群組各自獨立的選擇，所以
  // 這個開關存在每一列 members 各自的 payment_accounts_visible 欄位，
  // 不是跟 payment_accounts 一樣用 user_id 一次改全部。
  async function renderPaymentVisibilityList(){
    const list = document.getElementById("paymentVisibilityList");
    if(!list || !currentUser) return;
    const { data, error } = await sb.from("members")
      .select("id, group_id, payment_accounts_visible, groups(name)")
      .eq("user_id", currentUser.id).is("left_at", null);
    if(error || !data || !data.length){
      list.innerHTML = `<p class="filter-hint">${t("settings.noGroupsYet")}</p>`;
      return;
    }
    list.innerHTML = data.map(r => `
      <label class="sbs-row sbs-row-compact">
        <span class="sbs-body"><span class="sbs-title">${escapeHtml((r.groups && r.groups.name) || "?")}</span></span>
        <span class="sbs-ctl switch-toggle">
          <input type="checkbox" role="switch" class="payment-visibility-toggle" data-member-id="${r.id}"${r.payment_accounts_visible !== false ? " checked" : ""}>
          <span class="switch-slider"></span>
        </span>
      </label>
    `).join("");
    list.querySelectorAll(".payment-visibility-toggle").forEach(inp => {
      inp.addEventListener("change", async ()=>{
        const memberId = inp.dataset.memberId;
        const wantVisible = inp.checked;
        inp.disabled = true;
        const { error: updErr } = await sb.from("members").update({ payment_accounts_visible: wantVisible }).eq("id", memberId);
        inp.disabled = false;
        if(updErr){ inp.checked = !wantVisible; }
        else if(memberId === myMember.id){ myMember.payment_accounts_visible = wantVisible; }
      });
    });
  }

  const saveEmailBtn = document.getElementById("saveEmailBtn");
  if(saveEmailBtn){
    saveEmailBtn.addEventListener("click", async ()=>{
      const newEmail = document.getElementById("settingsEmail").value.trim();
      const msg = document.getElementById("emailMsg");
      if(!newEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)){
        msg.textContent = t("settings.msg.invalidEmailFormat"); msg.className = "msg error"; return;
      }
      if(currentUser && newEmail === currentUser.email){ msg.textContent = ""; msg.className = "msg"; return; }
      saveEmailBtn.disabled = true;
      const { error } = await sb.auth.updateUser({ email: newEmail });
      saveEmailBtn.disabled = false;
      if(error){ msg.textContent = friendlyAuthErr(error) || t("common.updateFailed", { msg: error.message }); msg.className = "msg error"; return; }
      msg.textContent = ""; msg.className = "msg";
      // 新信箱要等對方點確認連結才生效：欄位放回目前的信箱、收起來，列上改顯示「等待確認」和「重寄」
      const inp = document.getElementById("settingsEmail");
      inp.value = (currentUser && currentUser.email) || "";
      const row = inp.closest(".sbs-edit");
      if(row){ row.classList.remove("is-editing"); row.setAttribute("aria-expanded", "false"); }
      showEmailPending(newEmail);
    });
  }
  function showEmailPending(addr){
    const box = document.getElementById("emailPending");
    if(!box) return;
    box.hidden = !addr;
    const el = document.getElementById("emailPendingAddr");
    el.textContent = addr ? t("settings.pendingEmailShort", { email: addr }) : ""; el.dataset.addr = addr || "";
    const hint = document.getElementById("emailStatusHint");
    if(hint && addr){ hint.textContent = ""; hint.classList.remove("is-pending"); }
  }
  const resendEmailBtn = document.getElementById("resendEmailBtn");
  if(resendEmailBtn){
    resendEmailBtn.addEventListener("click", async (e)=>{
      e.stopPropagation();
      const msg = document.getElementById("emailMsg");
      const addr = (document.getElementById("emailPendingAddr").dataset.addr) || "";
      resendEmailBtn.disabled = true;
      const { data } = await sb.auth.getUser();
      const target = (data && data.user && data.user.new_email) || addr;
      const { error } = target ? await sb.auth.updateUser({ email: target }) : { error: { message: "no pending email" } };
      setTimeout(()=>{ resendEmailBtn.disabled = false; }, 20000);   // 別讓人一直按（Supabase 也有寄信頻率限制）
      if(error){ resendEmailBtn.disabled = false; msg.textContent = friendlyAuthErr(error) || t("common.updateFailed", { msg: error.message }); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.emailResent"); msg.className = "msg ok";
    });
  }

  const settingsThemeBtn = document.getElementById("settingsThemeBtn");
  const themeRowIcon = document.getElementById("themeRowIcon");
  const themeRow = document.getElementById("themeRow");
  const notifyRow = document.getElementById("notifyRow");
  const notifyBtn = document.getElementById("notifyBtn");

  function syncSettingsThemeIcon(){
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if(settingsThemeBtn){
      settingsThemeBtn.classList.toggle("active", isDark);
      settingsThemeBtn.setAttribute("aria-checked", isDark ? "true" : "false");
    }
    if(themeRowIcon) themeRowIcon.innerHTML = sbIcon(isDark ? "sun" : "moon");
  }
  if(settingsThemeBtn){
    syncSettingsThemeIcon();
    settingsThemeBtn.addEventListener("click", (e)=>{
      e.stopPropagation();
      // 深淺色現在只在設定頁管理，沒有浮動按鈕可以代打了，直接呼叫
      // theme.js 開放出來的切換函式。
      if(typeof window.splitbillToggleTheme === "function") window.splitbillToggleTheme();
      syncSettingsThemeIcon();
    });
  }
  window.addEventListener("splitbill-theme-change", syncSettingsThemeIcon);

  const holidayToggle = document.getElementById("holidayToggle");
  if(holidayToggle && window.splitbillHolidayEnabled){
    holidayToggle.checked = window.splitbillHolidayEnabled();
    holidayToggle.addEventListener("change", ()=> window.splitbillSetHolidayEnabled(holidayToggle.checked));
  }

  // 語言設定改到這裡管理，原本每一頁角落浮動的語言切換鈕拿掉了。
  // SUPPORTED_LANGS／LANG_LABELS 是 i18n.js 開放出來的全域清單，直接
  // 拿來組一個下拉選單，不用自己重複寫一份語言清單。用全站共用的
  // enhanceSelect() 包裝，跟其他設定項目的下拉選單樣式一致。
  const langSelectEl = document.getElementById("settingsLangSelect");
  if(langSelectEl && typeof window.SUPPORTED_LANGS !== "undefined"){
    const current = window.getLang ? window.getLang() : "zh-Hant";
    langSelectEl.innerHTML = window.SUPPORTED_LANGS.map(code => `
      <option value="${code}"${code === current ? " selected" : ""}>${window.LANG_LABELS[code] || code}</option>
    `).join("");
    if(typeof enhanceSelect === "function") enhanceSelect(langSelectEl);
    langSelectEl.addEventListener("change", () => {
      if(typeof window.setLang === "function") window.setLang(langSelectEl.value);
    });
  }
  if(themeRow){
    themeRow.addEventListener("click", ()=>{
      if(settingsThemeBtn) settingsThemeBtn.click();
    });
  }
  if(notifyRow && notifyBtn){
    notifyRow.addEventListener("click", (e)=>{
      if(e.target !== notifyBtn) notifyBtn.click();
    });
  }

  // ---------- 設定頁 v977 版面的小行為 ----------
  // 通知：原本的程式只切換 #notifyBtn 的 .active／.hidden，這裡把它轉成 switch 的狀態；
  // 這台裝置不支援推播時整列藏起來。
  if(notifyBtn){
    const syncNotifySwitch = ()=>{
      notifyBtn.setAttribute("aria-checked", notifyBtn.classList.contains("active") ? "true" : "false");
      if(notifyRow) notifyRow.classList.toggle("hidden", notifyBtn.classList.contains("hidden"));
      const blocked = [t("settings.notifyTitleSystemBlocked"), t("settings.notifyTitleBrowserBlocked")].includes(notifyBtn.title);
      if(notifyRow) notifyRow.classList.toggle("is-blocked", blocked);
    };
    new MutationObserver(syncNotifySwitch).observe(notifyBtn, { attributes: true, attributeFilter: ["class", "title"] });
    syncNotifySwitch();
  }

  // 文字欄位：平常只顯示目前的值，點整列才展開輸入框（說明也只在這時出現）。
  // 值改了才出現「儲存」；程式塞值（載入、存完重抓）走 value setter，當成新的基準，
  // 使用者打字不會。存成功（.msg.ok）更新基準並收起來；Esc 或再點一次整列就放棄修改。
  (function initEditRows(){
    const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    function mirror(id, v){
      document.querySelectorAll('[data-mirror="' + id + '"]').forEach(el => {
        const empty = !String(v || "").trim();
        el.textContent = empty ? (el.dataset.empty ? t(el.dataset.empty) : "") : v;
        el.classList.toggle("is-empty", empty);
      });
    }
    function watch(inp, onSet){
      Object.defineProperty(inp, "value", {
        configurable: true,
        get(){ return nativeValue.get.call(inp); },
        set(v){ nativeValue.set.call(inp, v); onSet(nativeValue.get.call(inp)); }
      });
    }
    window.__sbsMirror = mirror;
    document.addEventListener("splitbill-lang-changed", ()=>{
      document.querySelectorAll("[data-mirror]").forEach(el => {
        const src = document.getElementById(el.dataset.mirror);
        if(src && el.classList.contains("is-empty")) mirror(src.id, "");
      });
    });

    document.querySelectorAll(".sbs-field[data-dirty]").forEach(field => {
      const inp = field.querySelector("input");
      const btn = field.querySelector(".sbs-save");
      if(!inp || !btn) return;
      const row = field.closest(".sbs-edit");
      const nonEmptyMode = field.dataset.dirty === "nonempty";
      const cur = ()=> nativeValue.get.call(inp);
      let base = cur();
      const update = ()=> field.classList.toggle("is-dirty", nonEmptyMode ? cur().trim() !== "" : cur().trim() !== String(base).trim());
      watch(inp, (v)=>{ if(!nonEmptyMode){ base = v; mirror(inp.id, v); } update(); });

      function setOpen(open){
        if(!row) return;
        if(!open && !nonEmptyMode) nativeValue.set.call(inp, base);
        row.classList.toggle("is-editing", open);
        row.setAttribute("aria-expanded", open ? "true" : "false");
        update();
        if(open) setTimeout(()=>{
          inp.focus();
          const n = cur().length;
          try{ inp.setSelectionRange(n, n); }catch(e){}
        }, 40);
      }
      if(row){
        row.addEventListener("click", (e)=>{
          if(e.target.closest(".sbs-editor, .msg, .sbs-pending")) return;
          e.preventDefault();
          setOpen(!row.classList.contains("is-editing"));
        });
        row.addEventListener("keydown", (e)=>{
          if(e.target === row && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); setOpen(!row.classList.contains("is-editing")); }
        });
      }
      inp.addEventListener("input", update);
      inp.addEventListener("keydown", (e)=>{
        if(e.key === "Enter" && !e.isComposing && field.classList.contains("is-dirty")){ e.preventDefault(); btn.click(); }
        else if(e.key === "Escape" && row){ e.preventDefault(); e.stopPropagation(); setOpen(false); row.focus(); }
      });
      const msg = (row || field.parentElement).querySelector(".msg");
      if(msg) new MutationObserver(()=>{
        if(!msg.classList.contains("ok")) return;
        if(!nonEmptyMode){ base = cur(); mirror(inp.id, base); }
        update();
        if(row && !nonEmptyMode) setOpen(false);
      }).observe(msg, { attributes: true, attributeFilter: ["class"], childList: true });
      if(!nonEmptyMode) mirror(inp.id, base);
      update();
    });

    // 邀請碼：只顯示代碼，整列點了就複製
    const inviteInpEl = document.getElementById("settingsInviteCode");
    if(inviteInpEl) watch(inviteInpEl, v => mirror("settingsInviteCode", v));
    const inviteRow = document.getElementById("inviteCodeRow");
    if(inviteRow) inviteRow.addEventListener("click", (e)=>{
      if(e.target.closest("#copyInviteCodeBtn, .msg")) return;
      const copyBtn = document.getElementById("copyInviteCodeBtn");
      if(copyBtn) copyBtn.click();
    });

  // 收款帳戶：清單裡有任何變動（打字、換銀行、新增、刪除、拖曳）才出現儲存
    const bar = document.querySelector(".sbs-savebar[data-dirty]");
    const accList = document.getElementById("paymentAccountsList");
    const accMsg = document.getElementById("paymentInfoMsg");
    if(bar && accList){
      const mark = ()=> bar.classList.add("is-dirty");
      accList.addEventListener("input", mark);
      accList.addEventListener("click", (e)=>{ if(e.target.closest(".payment-account-del, .payment-bank-option")) mark(); });
      accList.addEventListener("pointerup", (e)=>{ if(e.target.closest(".payment-account-drag-handle")) mark(); });
      const addBtn = document.getElementById("addPaymentAccountBtn");
      if(addBtn) addBtn.addEventListener("click", mark);
      if(accMsg) new MutationObserver(()=>{ if(accMsg.classList.contains("ok")) bar.classList.remove("is-dirty"); })
        .observe(accMsg, { attributes: true, attributeFilter: ["class"], childList: true });
    }
  })();

  // 下拉選單那一列（目前群組、語言）：點整列任何地方都打開選單
  document.querySelectorAll(".sbs-select-row").forEach(row => {
    row.addEventListener("click", (e)=>{
      if(e.target.closest(".dd-select")) return;
      const btn = row.querySelector(".dd-btn");
      if(btn){ e.stopPropagation(); btn.click(); }
    });
  });

  const showLeftMembersToggle = document.getElementById("showLeftMembersToggle");
  if(showLeftMembersToggle){
    showLeftMembersToggle.addEventListener("change", ()=>{
      showLeftMembers = showLeftMembersToggle.checked;
      localStorage.setItem("splitbill-show-left-members", showLeftMembers ? "1" : "0");
    });
  }

  const savePwBtn = document.getElementById("savePwBtn");
  if(savePwBtn){
    savePwBtn.addEventListener("click", async ()=>{
      const pw = document.getElementById("newPassword").value;
      const pwConfirm = document.getElementById("newPasswordConfirm").value;
      const msg = document.getElementById("pwMsg");
      if(!pw || pw.length < 6){ msg.textContent = t("recovery.passwordTooShort"); msg.className="msg error"; return; }
      if(pw !== pwConfirm){ msg.textContent = t("recovery.passwordMismatch"); msg.className = "msg error"; return; }
      if(savePwBtn.disabled) return;
      const label = savePwBtn.textContent;
      savePwBtn.disabled = true; savePwBtn.textContent = t("common.processing"); msg.textContent = ""; msg.className = "msg";
      const { error } = await sb.auth.updateUser({ password: pw });
      savePwBtn.disabled = false; savePwBtn.textContent = label;
      if(error){ msg.textContent = friendlyAuthErr(error) || t("common.updateFailed", { msg: error.message }); msg.className = "msg error"; return; }
      msg.textContent = t("settings.msg.passwordUpdated"); msg.className = "msg ok";
      document.getElementById("newPassword").value = "";
      document.getElementById("newPasswordConfirm").value = "";
      // 改好了：過一下自動關掉視窗
      setTimeout(()=>{ const m = document.getElementById("pwChangeModal"); if(m) m.classList.remove("show"); msg.textContent = ""; msg.className = "msg"; }, 1400);
    });
  }

  const pwChangeModal = document.getElementById("pwChangeModal");
  const pwChangeModalOpenBtn = document.getElementById("pwChangeModalOpenBtn");
  const pwChangeModalCloseBtn = document.getElementById("pwChangeModalCloseBtn");
  if(pwChangeModalOpenBtn && pwChangeModal){
    pwChangeModalOpenBtn.addEventListener("click", ()=>{ pwChangeModal.classList.add("show"); setTimeout(()=>{ const i = document.getElementById("newPassword"); if(i) i.focus(); }, 60); });
    ["newPassword", "newPasswordConfirm"].forEach((id)=>{
      const el = document.getElementById(id);
      if(el) el.addEventListener("keydown", (e)=>{
        if(e.key !== "Enter" || e.isComposing) return;
        e.preventDefault();
        if(id === "newPassword") document.getElementById("newPasswordConfirm").focus(); else document.getElementById("savePwBtn").click();
      });
    });
  }
  if(pwChangeModalCloseBtn && pwChangeModal){
    pwChangeModalCloseBtn.addEventListener("click", ()=> pwChangeModal.classList.remove("show"));
  }

  // ---------- 通知開關（完整訂閱/取消訂閱邏輯，跟總覽頁登入時自動訂閱
  // 是同一套機制，這裡是使用者自己手動開關用的）----------
  const VAPID_PUBLIC_KEY = "BNR-GFJ6UxpQWVk6ghTFNUl9RYncDp_WX9W6XNA1vqsyWk9zQ4WC5ghAGiuBqqXQhluRiVB7KsAPGxTWNl27JW4";
  function urlBase64ToUint8Array(base64String){
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
  }
  const isCapacitor = typeof window.Capacitor !== "undefined" && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform();
  const pushSupported = isCapacitor || ("serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined");
  const notifyHint = document.getElementById("notifyHint");
  // 是不是「已安裝」的狀態（PWA 加到主畫面、或 Android APK）——這種情況下
  // 沒有瀏覽器選單可以按，關閉通知的入口在手機系統設定的 App 權限裡，
  // 跟一般瀏覽器分頁的關閉方式不一樣，提示文字要分開寫。
  const isStandaloneApp = isCapacitor || !!(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  function getNotifyHintDefault(){ return t("settings.notifyHintDefault"); }
  function getNotifyHintBlocked(){ return isStandaloneApp ? t("settings.notifyHintBlockedStandalone") : t("settings.notifyHintBlockedBrowser"); }

  async function updateNotifyBtnState(){
    if(!notifyBtn) return;
    if(!pushSupported){ notifyBtn.classList.add("hidden"); return; }
    notifyBtn.classList.remove("hidden");
    notifyBtn.disabled = false;

    // Capacitor Native Android Push
    if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications){
      try{
        const perm = await window.Capacitor.Plugins.PushNotifications.checkPermissions();
        if(perm.receive === "denied"){
          notifyBtn.innerHTML = sbIcon("belloff");
          notifyBtn.title = t("settings.notifyTitleSystemBlocked");
          notifyBtn.classList.remove("active");
          if(notifyHint) notifyHint.textContent = getNotifyHintBlocked();
          return;
        }
        if(notifyHint) notifyHint.textContent = getNotifyHintDefault();
        if(perm.receive === "granted"){
          notifyBtn.innerHTML = sbIcon("bell");
          notifyBtn.title = t("settings.notifyTitleOn");
          notifyBtn.classList.add("active");
          return;
        }
        notifyBtn.innerHTML = sbIcon("bell");
        notifyBtn.title = t("settings.notifyTitleClickToEnable");
        notifyBtn.classList.remove("active");
        return;
      }catch(err){
        console.warn("Capacitor push check error:", err);
      }
    }

    // Web Fallback
    if(typeof Notification !== "undefined" && Notification.permission === "denied"){
      notifyBtn.innerHTML = sbIcon("belloff");
      notifyBtn.title = t("settings.notifyTitleBrowserBlocked");
      notifyBtn.classList.remove("active");
      if(notifyHint) notifyHint.textContent = getNotifyHintBlocked();
      return;
    }
    if(notifyHint) notifyHint.textContent = getNotifyHintDefault();
    if(typeof Notification !== "undefined" && Notification.permission === "granted"){
      const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
      const sub = reg ? await reg.pushManager.getSubscription() : null;
      if(sub){
        notifyBtn.innerHTML = sbIcon("bell");
        notifyBtn.title = t("settings.notifyTitleOnClickOff");
        notifyBtn.classList.add("active");
        return;
      }
    }
    notifyBtn.innerHTML = sbIcon("bell");
    notifyBtn.title = t("settings.notifyTitleClickToEnable");
    notifyBtn.classList.remove("active");
  }

  async function ensurePushSubscribed(){
    if(!pushSupported || !currentUser) return;

    // Capacitor Native Android Push Registration
    if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications){
      try{
        let permStatus = await window.Capacitor.Plugins.PushNotifications.checkPermissions();
        if(permStatus.receive === "denied"){
          await sbAlert(getNotifyHintBlocked(), t("settings.notifyBlockedTitle"));
          return;
        }
        if(permStatus.receive !== "granted"){
          permStatus = await window.Capacitor.Plugins.PushNotifications.requestPermissions();
        }
        if(permStatus.receive === "granted"){
          await window.Capacitor.Plugins.PushNotifications.register();
          window.Capacitor.Plugins.PushNotifications.removeAllListeners();
          window.Capacitor.Plugins.PushNotifications.addListener("registration", async (token)=>{
            console.log("FCM Token registered:", token.value);
            if(myMember && myMember.id){
              const { error } = await sb.from("push_subscriptions").upsert({
                member_id: myMember.id,
                endpoint: "fcm:" + token.value,
                p256dh: "fcm",
                auth: "fcm"
              }, { onConflict: "endpoint" });
              if(error) console.error("FCM Token 寫入失敗：", error);
            }
            await updateNotifyBtnState();
          });
          window.Capacitor.Plugins.PushNotifications.addListener("registrationError", (err)=>{
            console.error("FCM 註冊失敗：", err);
          });
        }
      }catch(e){
        console.error("Capacitor 註冊推播異常：", e);
      }
      await updateNotifyBtnState();
      return;
    }

    // Web Push Registration
    if(Notification.permission === "denied"){ await updateNotifyBtnState(); return; }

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
        await sbAlert(t("settings.msg.enableNotifyFailed"), t("settings.errorTitle"));
      }
    }catch(e){
      console.error("推播訂閱失敗：", e);
    }
    await updateNotifyBtnState();
  }

  async function toggleNotify(){
    if(!pushSupported || !currentUser) return;

    if(isCapacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.PushNotifications){
      await ensurePushSubscribed();
      return;
    }

    if(Notification.permission === "denied"){ await sbAlert(getNotifyHintBlocked(), t("settings.notifyBlockedTitle")); return; }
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
    notifyBtn.addEventListener("click", toggleNotify);
  }



  // ---------- 主流程：確認登入狀態、載入資料、填入畫面 ----------
  async function onLoggedIn(user){
    if(isSessionExpired()){ await forceLogout(); return; }
    refreshLoginTime();

    // 關鍵：從伺服器獲取即時 User 資料（包含其他裝置上傳的最新 avatar_url）
    let freshUser = user;
    try {
      const { data: freshData, error: freshErr } = await sb.auth.getUser();
      if(!freshErr && freshData && freshData.user){
        freshUser = freshData.user;
      }
    } catch(e){}

    currentUser = freshUser;
    window.currentUser = freshUser;

    // 第一時間顯示畫面與關閉 Splash 遮罩，保證 100% 不卡死
    appScreen.style.display = "block";
    hidePwaSplash();
    // appScreen 顯示出來之前分頁膠囊量到的寬度/位置都是 0，必須等這裡畫面
    // 真的展開後再重新量一次，不然「帳號」分頁預設看起來會沒有滑動指示條。
    updateSettingsTabIndicator();

    try{
      await loadMembers();
      window.myMember = myMember;

      let myAvatar = "";
      if(myMember && myMember.avatar_url){
        myAvatar = myMember.avatar_url;
      } else if(currentUser && currentUser.user_metadata && currentUser.user_metadata.avatar_url){
        myAvatar = currentUser.user_metadata.avatar_url;
      }

      if(myMember){
        myMember.avatar_url = myAvatar;
        if(myAvatar){
          localStorage.setItem("sb_my_avatar", myAvatar);
          if(currentUser && currentUser.id) localStorage.setItem("sb_avatar_" + currentUser.id, myAvatar);
          localStorage.setItem("sb_avatar_" + myMember.id, myAvatar);
          if(myMember.user_id) localStorage.setItem("sb_avatar_" + myMember.user_id, myAvatar);
        } else {
          localStorage.removeItem("sb_avatar_" + myMember.id);
          if(myMember.user_id) localStorage.removeItem("sb_avatar_" + myMember.user_id);
          if(currentUser) localStorage.removeItem("sb_avatar_" + currentUser.id);
          localStorage.removeItem("sb_my_avatar");
        }
      }

      const whoamiAvatarEl = document.getElementById("whoamiAvatar");
      if(document.getElementById("whoamiWrap")) renderWhoamiGroupSwitcher(sb, currentUser, myMember, () => myMember ? (myMember.name || currentUser.email) : currentUser.email);
      if(whoamiAvatarEl && myMember){
        whoamiAvatarEl.innerHTML = renderAvatarHTML(myMember, "avatar-md whoami-avatar");
      }

      if(typeof initDesktopShortcuts === "function") initDesktopShortcuts();
      if(typeof initNotificationBell === "function") initNotificationBell(sb, myMember);
      if(typeof initOfflineBanner === "function") initOfflineBanner();
      if(typeof initLocationWeatherWidget === "function") initLocationWeatherWidget().catch(()=>{});

      renderSettingsAvatarPreview();

      const nameInp = document.getElementById("settingsName");
      if(nameInp && myMember) nameInp.value = myMember.accountName || "";
      const nicknameInp = document.getElementById("settingsNickname");
      if(nicknameInp && myMember) nicknameInp.value = myMember.nickname || "";
      // payment_accounts 已改存在 Supabase Vault 裡（不是 members 的明碼
      // 欄位了），myMember 上不會再有這個欄位，要另外呼叫 RPC 解密拿回來。
      if(myMember){
        sb.rpc("get_my_payment_accounts").then(({ data, error })=>{
          if(error){ console.error("讀取收款帳戶失敗：", error); return; }
          renderPaymentAccountRows(Array.isArray(data) ? data : []);
        });
      }
      renderPaymentVisibilityList();

      // 掃 QR code 邀請碼進來時，index.html 的 <head> 那段腳本已經把邀請碼
      // 存進 localStorage 了；但這裡是「已經有帳號、已經在某個群組裡」的
      // 人要加入另一個群組的入口（跟全新註冊、還沒有任何群組時走的
      // showGroupChoiceScreen() 是不同路徑），原本沒有接這段，掃了碼也
      // 不會自動帶進來，要自己回想邀請碼再手動打一次。這裡補上同樣的
      // 邏輯，用過一次就清掉，不要留著影響下次進來。
      const pendingInviteCode = localStorage.getItem("splitbill-pending-invite-code");
      if(pendingInviteCode){
        const joinCodeInp = document.getElementById("settingsJoinCode");
        if(joinCodeInp) joinCodeInp.value = pendingInviteCode;
        localStorage.removeItem("splitbill-pending-invite-code");
      }
      const emailInp = document.getElementById("settingsEmail");
      const currentEmail = isRealEmail(myMember && myMember.email) ? myMember.email : (isRealEmail(currentUser.email) ? currentUser.email : "");
      if(emailInp) emailInp.value = currentEmail;
      document.getElementById("pwChangeSection").classList.toggle("hidden", !currentEmail);
      document.getElementById("pwChangeLockedHint").classList.toggle("hidden", !!currentEmail);
      const showLeftInp = document.getElementById("showLeftMembersToggle");
      if(showLeftInp) showLeftInp.checked = showLeftMembers;

      const emailStatusHint = document.getElementById("emailStatusHint");
      if(emailStatusHint){
        emailStatusHint.textContent = currentEmail ? "" : t("settings.noEmailOnFile");
      }

      renderSettingsCurrencyList();
      sbRetirePush(sb); // 只用站內通知，取消這台裝置以前登記的推播

      // 其餘背景資料並行載入，不阻塞主畫面
      Promise.allSettled([
        renderSettingsGroupSection(),
        window.sbClaim ? window.sbClaim.renderSettings() : null,
        renderLinkedIdentities(),
        updateNotifyBtnState(),
        (async ()=>{
          // 全域使用者名稱存在獨立的 usernames 表，不會併在 loadMembers()
          // 裡，要另外查一次；這裡才是真正的權威資料，跟 members.name
          // 理論上應該一致，但保險起見還是以這裡查到的為準（例如萬一
          // 兩邊哪次沒同步成功，這裡看到的才是登入頁實際會用到的值）。
          const nameInp = document.getElementById("settingsName");
          if(!nameInp) return;
          const { data } = await sb.from("usernames").select("username").eq("user_id", currentUser.id).maybeSingle();
          if(data && data.username) nameInp.value = data.username;
        })(),
        (async ()=>{
          if(emailStatusHint){
            const { data } = await sb.auth.getUser();
            const u = data && data.user;
            if(u && u.new_email && u.new_email !== u.email) showEmailPending(u.new_email);
          }
        })()
      ]);
      checkLinkIdentityRedirectError();
    }catch(e){
      console.warn("Settings 資料載入部分異常：", e);
    }
  }

  const appScreen = document.getElementById("appScreen");

  (async function boot(){
    try {
      const { data:{ session } } = await sb.auth.getSession();
      if(session && session.user){
        await onLoggedIn(session.user);
      } else {
        localStorage.removeItem(LOGIN_TIME_KEY);
        hidePwaSplash();
        SETTINGS_PAGE.signIn();
      }
    } catch(e){
      hidePwaSplash();
      SETTINGS_PAGE.signIn();
    }
  })();
})();
