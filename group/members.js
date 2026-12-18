/* members.js — 群組成員頁（/group/members.html）
     邀請：邀請碼（複製）、有期限／一次性的邀請連結（建立、分享、撤銷）、重設邀請碼（管理員）
     成員：每個人在群組裡的應收應付、參加過幾次活動、收款帳戶；建立者可以設定管理員、轉讓建立者，
           管理員可以移出一般成員
     還沒註冊的成員：新增、「這是我」認領／撤回、同意或拒絕認領、72 小時內取消認領、沒欠款的可以刪除
       （原本在設定頁「群組」分頁，v1030 搬過來；加入群組後的「你是誰？」彈窗還是在 splitbill/claim.js）
   權限都由資料庫的 RPC 把關（reset_invite_code、create_invite_link、set_group_admin、
   transfer_group_owner、remove_member…），這裡只決定按鈕要不要出現。顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, avatar } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main");
  let sb = null, uid = null, gid = null;
  const S = { group: null, members: [], admins: new Set(), bal: {}, events: {}, links: [], open: null, linkDays: 7, linkOnce: false, made: null, linkFormOpen: false, claims: [], all: [], addOpen: false };
  const UNDO_MS = 72 * 3600 * 1000;

  let sayTimer = 0;
  function say(text, bad){
    const el = $("saved");
    el.textContent = text || ""; el.classList.toggle("is-bad", !!bad); el.classList.toggle("is-on", !!text);
    clearTimeout(sayTimer); if(text) sayTimer = setTimeout(()=> say(""), 2600);
  }
  function fail(key){
    main.setAttribute("aria-busy", "false");
    main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: T(key) }), h("a", { class: "btn secondary small", href: "/group/index.html", text: T("group.home") })));
  }
  function errText(e){
    const m = String((e && e.message) || e || "");
    if(/unsettled balance/.test(m)) return T("members.err.balance");
    if(/too many admins/.test(m)) return T("members.err.tooMany");
    if(/too many active invite links/.test(m)) return T("members.err.tooManyLinks");
    // 還沒註冊的成員、認領（訊息跟 splitbill/claim.js 一樣）
    const claimErr = [["duplicate name", "dupName"], ["already requested", "taken"], ["pending claim", "mine"], ["undo window", "window"],
      ["repayments between", "between"], ["not available", "gone"], ["claim not pending", "stale"], ["claimant not active", "stale"],
      ["claim not active", "stale"], ["claim not found", "stale"], ["name required", "nameRequired"], ["name too long", "nameLong"]];
    const hit = claimErr.find(([k])=> m.includes(k));
    if(hit) return T("claim.err." + hit[1]);
    return T("members.err.generic");
  }
  const nameOf = (m)=> (m && (m.nickname || m.name)) || "?";
  const confirmBox = (msg)=> typeof window.sbConfirm === "function" ? window.sbConfirm(msg) : Promise.resolve(window.confirm(msg));
  function money(amount, code){
    const c = typeof CURRENCIES !== "undefined" ? CURRENCIES.find((x)=> x.code === code) : null;
    return (c ? c.symbol : (code || "") + " ") + (typeof formatAmt === "function" ? formatAmt(Math.abs(Number(amount) || 0)) : String(Math.abs(amount)));
  }
  async function copy(text){
    try{ await navigator.clipboard.writeText(text); return true; }catch(e){ return false; }
  }
  const linkUrl = (token)=> location.origin + "/group/index.html?join=" + encodeURIComponent(token);

  // 邀請碼大寫、每 4 個字一段比較好唸（輸入時大小寫、空格都不影響）
  const showCode = (c)=>{ const s = String(c || "").toUpperCase(); return s.length === 8 ? s.slice(0, 4) + " " + s.slice(4) : s; };
  let qrDlg = null;
  function openQr(code){
    if(!qrDlg){
      qrDlg = h("dialog", { class: "m-qr", "aria-labelledby": "mQrTitle" });
      qrDlg.addEventListener("click", (e)=>{ if(e.target === qrDlg) qrDlg.close(); });
      document.body.append(qrDlg);
    }
    const box = h("div", { class: "m-qr-img", role: "img", "aria-label": T("members.qr") });
    const close = h("button", { type: "button", class: "sbs-btn", text: T("common.close") });
    close.addEventListener("click", ()=> qrDlg.close());
    qrDlg.replaceChildren(h("h2", { id: "mQrTitle", text: S.group.name }), box,
      h("p", { class: "m-qr-code", text: showCode(code) }), h("p", { class: "m-qr-hint", text: T("members.qrHint") }), close);
    const url = location.origin + "/group/index.html?join=" + encodeURIComponent(code);
    if(typeof QRCode !== "undefined") new QRCode(box, { text: url, width: 200, height: 200, correctLevel: QRCode.CorrectLevel.M });
    else box.append(h("p", { class: "m-qr-hint", text: url }));
    qrDlg.showModal();
    close.focus();
  }
  // 「⋯」選單：一次只開一個；點外面或按 Esc 收起來
  function closeMenus(except){ main.querySelectorAll(".m-menu[data-open]").forEach((m)=>{ if(m !== except){ m.removeAttribute("data-open"); m.querySelector(".m-more").setAttribute("aria-expanded", "false"); } }); }
  document.addEventListener("click", (e)=>{ if(!e.target.closest(".m-menu")) closeMenus(); });
  document.addEventListener("keydown", (e)=>{ if(e.key === "Escape"){ const open = main.querySelector(".m-menu[data-open]"); if(open){ closeMenus(); open.querySelector(".m-more").focus(); } } });
  function menu(label, items){
    const btn = h("button", { type: "button", class: "m-more", "aria-haspopup": "true", "aria-expanded": "false", "aria-label": label }, ico("more"));
    const list = h("div", { class: "m-menu-list", role: "menu" }, ...items);
    const wrap = h("div", { class: "m-menu" }, btn, list);
    btn.addEventListener("click", ()=>{
      const on = !wrap.hasAttribute("data-open");
      closeMenus(wrap);
      wrap.toggleAttribute("data-open", on);
      btn.setAttribute("aria-expanded", String(on));
      if(on){ const f = list.querySelector("button"); if(f) f.focus(); }
    });
    return wrap;
  }

  /* ---------- 開始 ---------- */
  function unreachable(){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("group.loadFailed"); }
  async function start(){
    if(!window.supabase){ fail("group.loadFailed"); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    window.sb = sb;
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/members.html"); }catch(e){}
      location.replace("/group/index.html");
      return;
    }
    uid = data.session.user.id;
    const r = await sb.rpc("my_group_id");
    gid = r.data;
    if(r.error){ unreachable(); return; }
    if(!gid){ fail("poll.noGroup"); return; }
    if(!(await load())){ unreachable(); return; }
    window.sbRefresh = async ()=>{ if(await load()) render(); };
    // 從認領通知點進來：打開那位還沒註冊的成員
    const want = new URLSearchParams(location.search).get("claim");
    if(want){
      const c = S.claims.find((x)=> x.id === want || x.placeholder_id === want);
      if(c && c.status === "pending") S.open = c.placeholder_id;
    }
    render();
    if(want){ const el = main.querySelector(S.open ? ".m-row.is-open" : ".m-undo"); if(el) el.scrollIntoView({ block: "center" }); }
    document.addEventListener("splitbill-lang-changed", render);
    document.addEventListener("visibilitychange", async ()=>{ if(document.visibilityState === "visible" && !main.querySelector(":focus-within input")){ if(await load()) render(); } });
  }

  async function load(){
    const [g, mem, adm, bal, links, evs, cl] = await Promise.all([
      sb.from("groups").select("id,name,invite_code,created_by").eq("id", gid).maybeSingle(),
      sb.from("members").select("id,name,nickname,user_id,avatar_url,left_at,account_deleted_at,merged_into,created_at").eq("group_id", gid),
      sb.from("group_admins").select("user_id").eq("group_id", gid),
      sb.rpc("member_balances"),
      sb.rpc("list_invite_links", { p_group_id: gid }),
      sb.from("events").select("id,status").eq("group_id", gid),
      sb.from("member_claims").select("id,placeholder_id,claimant_id,status,decided_at").eq("group_id", gid).in("status", ["pending", "approved"])
    ]);
    if(g.error || !g.data || mem.error) return false;
    S.group = g.data;
    S.all = mem.data || [];
    S.members = S.all.filter((m)=> !m.merged_into);
    S.admins = new Set((adm.data || []).map((a)=> a.user_id));
    S.balFail = !!bal.error || !Array.isArray(bal.data);   // 沒讀到不等於沒欠款
    S.bal = {};
    (bal.data || []).forEach((b)=>{ if(Math.abs(Number(b.balance)) >= 0.01) (S.bal[b.member_id] = S.bal[b.member_id] || []).push({ cur: b.currency, amt: Number(b.balance) }); });
    S.links = links.data || [];
    // 等確認的，和 72 小時內還能取消的
    const now = Date.now();
    S.claims = ((cl && cl.data) || []).filter((c)=> c.status === "pending" || (c.decided_at && now - new Date(c.decided_at).getTime() < UNDO_MS));
    S.events = {};
    const ids = (evs.data || []).filter((e)=> e.status !== "cancelled").map((e)=> e.id);
    if(ids.length){
      const regs = await sb.from("event_registrations").select("member_id,event_id").in("event_id", ids).eq("status", "going");
      (regs.data || []).forEach((r)=>{ S.events[r.member_id] = (S.events[r.member_id] || 0) + 1; });
    }
    return true;
  }

  const isOwner = (m)=> !!(m && m.user_id && S.group && m.user_id === S.group.created_by);
  const isAdmin = (m)=> !!(m && m.user_id && (isOwner(m) || S.admins.has(m.user_id)));
  const me = ()=> S.members.find((m)=> m.user_id === uid && !m.left_at);
  const gone = (m)=> !!(m.left_at || m.account_deleted_at);

  /* ---------- 畫面 ---------- */
  function render(){
    document.title = T("members.title");
    main.setAttribute("aria-busy", "false");
    const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.focus : null;
    const active = S.members.filter((m)=> !gone(m)).sort((a, b)=>
      (b.user_id === uid) - (a.user_id === uid) || isOwner(b) - isOwner(a) || isAdmin(b) - isAdmin(a) || (!!claimFor(b)) - (!!claimFor(a)) || (!!b.user_id) - (!!a.user_id) || nameOf(a).localeCompare(nameOf(b)));
    const left = S.members.filter(gone);
    main.replaceChildren(...[inviteSection(), membersSection(active), left.length ? leftSection(left) : null].filter(Boolean));
    if(focusKey){ const el = main.querySelector(`[data-focus="${CSS.escape(focusKey)}"]`); if(el) el.focus(); }
  }

  function row(icon, color, title, sub, ctl, extra){
    return h("div", Object.assign({ class: "sbs-row" }, extra || {}),
      h("span", { class: "sbs-ico", "data-c": color, "aria-hidden": "true" }, ico(icon)),
      h("div", { class: "sbs-body" }, title, sub || null),
      h("div", { class: "sbs-ctl" }, ctl || null));
  }

  function inviteSection(){
    const mine = me();
    const code = S.group.invite_code || "";
    const copyBtn = h("button", { type: "button", class: "sbs-btn", "data-focus": "copy-code", text: T("common.copy") });
    copyBtn.addEventListener("click", async ()=>{
      if(await copy(code)){ copyBtn.replaceChildren(ico("check"), T("common.copiedShort")); copyBtn.classList.add("is-done"); say(T("common.copiedShort")); setTimeout(()=>{ copyBtn.textContent = T("common.copy"); copyBtn.classList.remove("is-done"); }, 1800); }
    });
    const qrBtn = h("button", { type: "button", class: "sbs-btn m-qr-btn", "data-focus": "qr", "aria-label": T("members.qr") }, ico("qr"), h("span", { text: "QR" }));
    qrBtn.addEventListener("click", ()=> openQr(code));
    const codeRow = row("ticket", "green", h("span", { class: "sbs-title", text: T("members.code") }), h("span", { class: "m-code", "aria-label": code.split("").join(" "), text: showCode(code) }), h("span", { class: "m-btns" }, qrBtn, copyBtn));

    // 邀請連結：按了展開選項（期限、只能用一次）→ 建立 → 出現連結可以複製或分享
    const linkToggle = h("button", { type: "button", class: "sbs-row sbs-nav m-link-toggle", "aria-expanded": String(S.linkFormOpen), "data-focus": "link-toggle" },
      h("span", { class: "sbs-ico", "data-c": "indigo", "aria-hidden": "true" }, ico("share")),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: T("members.link") }), h("span", { class: "sbs-hint", text: T("members.linkHint") })),
      h("span", { class: "sbs-ctl" }));
    linkToggle.addEventListener("click", ()=>{ S.linkFormOpen = !S.linkFormOpen; render(); });
    const form = S.linkFormOpen ? linkForm() : null;

    const linkRows = S.links.filter((l)=> !(S.linkFormOpen && l.token === S.made)).map((l)=> linkRow(l));
    const reset = mine && isAdmin(mine) ? resetRow() : null;
    return h("section", { "aria-labelledby": "mInvite" },
      h("h2", { class: "sbs-label", id: "mInvite", text: T("members.invite") }),
      h("div", { class: "sbs-list" }, codeRow, linkToggle, form, ...linkRows, reset));
  }

  function linkForm(){
    const seg = h("div", { class: "sb-seg m-days", role: "radiogroup", "aria-label": T("members.linkDuration") },
      ...[1, 7, 30].map((d)=>{
        const b = h("button", { type: "button", role: "radio", "aria-checked": String(S.linkDays === d), class: S.linkDays === d ? "is-on" : "", "data-focus": "days-" + d, text: T("members.days", { n: d }) });
        b.addEventListener("click", ()=>{ S.linkDays = d; render(); });
        return b;
      }));
    const once = h("input", { type: "checkbox", id: "mOnce" });
    once.checked = S.linkOnce;
    once.addEventListener("change", ()=>{ S.linkOnce = once.checked; });
    const go = h("button", { type: "button", class: "sbf-primary m-go", "data-focus": "link-go" }, ico("plus"), h("span", { text: T("members.create") }));
    go.addEventListener("click", async ()=>{
      go.disabled = true;
      const { data, error } = await sb.rpc("create_invite_link", { p_group_id: gid, p_days: S.linkDays, p_once: S.linkOnce });
      go.disabled = false;
      if(error){ say(errText(error), true); return; }
      S.made = data;
      await load(); render();
      const out = main.querySelector(".m-made input");
      if(out){ out.focus(); out.select(); }
    });
    const made = S.made ? madeBox(S.made) : null;
    return h("div", { class: "sbs-block m-form" },
      h("div", { class: "m-form-row" }, h("span", { class: "m-form-k", text: T("members.linkDuration") }), seg),
      h("label", { class: "m-once", for: "mOnce" }, once, h("span", { text: T("members.once") })),
      go, made);
  }

  function madeBox(token){
    const url = linkUrl(token);
    const inp = h("input", { type: "text", readonly: "", value: url, "aria-label": T("members.link") });
    inp.addEventListener("focus", ()=> inp.select());
    const c = h("button", { type: "button", class: "sbs-btn", text: T("common.copy") });
    c.addEventListener("click", async ()=>{ if(await copy(url)){ c.replaceChildren(ico("check"), T("common.copiedShort")); c.classList.add("is-done"); say(T("common.copiedShort")); } });
    const btns = [c];
    if(navigator.share){
      const s = h("button", { type: "button", class: "sbs-btn" }, ico("share"), T("events.share"));
      s.addEventListener("click", ()=> navigator.share({ title: S.group.name, text: T("members.shareText", { group: S.group.name }), url }).catch(()=>{}));
      btns.push(s);
    }
    return h("div", { class: "m-made" }, inp, h("div", { class: "m-made-btns" }, ...btns));
  }

  function linkRow(l){
    const ms = Date.parse(l.expires_at) - Date.now();
    const left = ms > 86400000 ? T("members.linkDays", { n: Math.ceil(ms / 86400000) }) : T("members.linkHours", { n: Math.max(1, Math.ceil(ms / 3600000)) });
    // 網址前面都一樣，列表上直接寫期限和用了幾次比較好認
    const bits = [l.max_uses ? T("members.linkOnce") : (l.uses ? T("members.linkUses", { n: l.uses }) : T("members.linkUnused")), l.mine ? "" : T("members.linkBy", { name: l.created_by_name || "?" })].filter(Boolean);
    const url = linkUrl(l.token);
    const copyB = h("button", { type: "button", class: "sbs-btn", "aria-label": T("common.copy") + "：" + url, text: T("common.copy") });
    copyB.addEventListener("click", async ()=>{ if(await copy(url)){ copyB.replaceChildren(ico("check"), T("common.copiedShort")); copyB.classList.add("is-done"); say(T("common.copiedShort")); } });
    const rev = h("button", { type: "button", role: "menuitem", class: "m-menu-item is-danger", text: T("members.revoke") });
    rev.addEventListener("click", async ()=>{
      rev.disabled = true;
      const { error } = await sb.rpc("revoke_invite_link", { p_token: l.token });
      if(error){ rev.disabled = false; say(errText(error), true); return; }
      if(S.made === l.token) S.made = null;
      say(T("members.revoked"));
      await load(); render();
      const t2 = main.querySelector(".m-link-toggle"); if(t2) t2.focus();
    });
    return row("clock", "gray", h("span", { class: "sbs-title", text: left }), h("span", { class: "sbs-hint", text: bits.join(" · ") }), h("span", { class: "m-btns" }, copyB, menu(T("members.linkMenu"), [rev])), { class: "sbs-row m-link" });
  }

  function resetRow(){
    const b = h("button", { type: "button", class: "sbs-row sbs-nav", "data-focus": "reset" },
      h("span", { class: "sbs-ico", "data-c": "orange", "aria-hidden": "true" }, ico("rotate")),
      h("span", { class: "sbs-body" }, h("span", { class: "sbs-title", text: T("members.reset") }), h("span", { class: "sbs-hint", text: T("members.resetHint") })),
      h("span", { class: "sbs-ctl" }));
    b.addEventListener("click", async ()=>{
      if(!(await confirmBox(T("members.resetConfirm")))) return;
      const { data, error } = await sb.rpc("reset_invite_code", { p_group_id: gid });
      if(error){ say(errText(error), true); return; }
      S.group.invite_code = data;
      render();
      say(T("members.resetDone", { code: data }));
    });
    return b;
  }

  /* ---------- 成員清單 ---------- */
  function membersSection(list){
    const mine = me();
    return h("section", { "aria-labelledby": "mList" },
      h("h2", { class: "sbs-label", id: "mList", text: T("members.list", { n: list.length }) }),
      ...undoNotes(mine),
      h("ol", { class: "sbs-list m-list" }, ...list.map((m)=> memberRow(m, mine))),
      addBox(),
      h("p", { class: "sbs-foot", text: T("members.roleHint") }));
  }

  // 已經生效的認領，本人或管理員 72 小時內可以取消
  function undoNotes(mine){
    const adminMe = mine && isAdmin(mine);
    const loc = { en: "en-US", ja: "ja-JP" }[typeof getLang === "function" ? getLang() : ""] || "zh-TW";
    return S.claims.filter((c)=> c.status === "approved" && mine && (adminMe || c.claimant_id === mine.id)).map((c)=>{
      const ph = byId(c.placeholder_id), cl = byId(c.claimant_id);
      if(!ph || !cl) return null;
      const name = nameOf(ph), who = nameOf(cl);
      const until = new Date(new Date(c.decided_at).getTime() + UNDO_MS).toLocaleString(loc, { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
      const undo = act("claim.undo", "rotate", async ()=>{
        if(!(await confirmBox(T("claim.undoConfirm", { name })))) return false;
        return sb.rpc("cancel_member_claim", { p_claim: c.id });
      });
      return h("div", { class: "m-claim m-undo", role: "group" },
        h("p", { text: T(c.claimant_id === mine.id ? "claim.myDone" : "claim.otherDone", { who, name }) }),
        h("p", { class: "m-claim-hint", text: T("claim.undoUntil", { time: until }) }),
        h("div", { class: "m-acts" }, undo));
    }).filter(Boolean);
  }

  // 新增還沒註冊的成員：按了才在原地打開輸入框
  function addBox(){
    if(!S.addOpen){
      const b = h("button", { type: "button", class: "m-add-btn", "data-focus": "add-open" }, ico("plus"), h("span", { text: T("members.addPh") }));
      b.addEventListener("click", ()=>{ S.addOpen = true; render(); const i = main.querySelector("#mAddName"); if(i) i.focus(); });
      return b;
    }
    const inp = h("input", { type: "text", id: "mAddName", maxlength: "30", autocomplete: "off", placeholder: T("claim.addPlaceholder"), "aria-describedby": "mAddHint" });
    const err = h("p", { class: "m-add-err", role: "alert" });
    const save = h("button", { type: "button", class: "sbs-btn sbs-save", text: T("claim.add") });
    const cancel = h("button", { type: "button", class: "sbs-btn sbs-btn-quiet", "data-focus": "add-cancel", text: T("common.cancel") });
    const close = ()=>{ S.addOpen = false; render(); const o = main.querySelector('[data-focus="add-open"]'); if(o) o.focus(); };
    cancel.addEventListener("click", close);
    async function submit(){
      const name = inp.value.trim();
      if(!name){ err.textContent = T("claim.err.nameRequired"); inp.focus(); return; }
      save.disabled = true; err.textContent = "";
      const { error } = await sb.rpc("create_placeholder_member", { p_name: name });
      if(error){ save.disabled = false; err.textContent = errText(error); inp.focus(); return; }
      S.addOpen = false;
      await load(); render();
      say(T("claim.addedToast", { name }));
    }
    save.addEventListener("click", submit);
    inp.addEventListener("keydown", (e)=>{
      if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); submit(); }
      else if(e.key === "Escape"){ e.preventDefault(); close(); }
    });
    return h("div", { class: "m-add", role: "group", "aria-label": T("members.addPh") },
      h("label", { class: "m-add-label", for: "mAddName", text: T("members.addPh") }),
      h("p", { class: "m-add-hint", id: "mAddHint", text: T("claim.addHint") }),
      h("div", { class: "m-add-row" }, inp, save, cancel),
      err);
  }

  function balText(m){
    if(S.balFail) return T("members.balFail");
    const list = S.bal[m.id];
    if(!list || !list.length) return T("members.settled");
    const owed = list.filter((x)=> x.amt > 0).map((x)=> money(x.amt, x.cur));
    const owes = list.filter((x)=> x.amt < 0).map((x)=> money(x.amt, x.cur));
    return [owed.length ? T("members.owed", { amount: owed.join("・") }) : "", owes.length ? T("members.owes", { amount: owes.join("・") }) : ""].filter(Boolean).join(" · ");
  }

  function memberRow(m, mine){
    const self = m.user_id === uid;
    const badges = [
      self ? h("span", { class: "m-badge is-you", text: T("members.you") }) : null,
      isOwner(m) ? h("span", { class: "m-badge is-owner", text: T("members.owner") }) : isAdmin(m) ? h("span", { class: "m-badge is-admin", text: T("members.admin") }) : null,
      !m.user_id ? h("span", { class: "m-badge is-ph", text: T("members.unregistered") }) : null,
      claimFor(m) ? h("span", { class: "m-badge is-claim", text: T("members.claimBadge") }) : null
    ].filter(Boolean);
    const bal = S.bal[m.id] || [];
    const evN = S.events[m.id] ? T("members.events", { n: S.events[m.id] }) : "";
    const open = S.open === m.id;
    const panelId = "mp-" + m.id;
    const head = h("button", { type: "button", class: "m-head", "aria-expanded": String(open), "aria-controls": panelId, "data-focus": "m-" + m.id },
      avatar({ id: m.id, name: nameOf(m), avatar: m.avatar_url }, ""),
      h("span", { class: "m-body" },
        h("span", { class: "m-name" }, h("b", { text: nameOf(m) }), ...badges),
        h("span", { class: "m-sub" },
          h("span", { class: bal.some((x)=> x.amt < 0) ? "is-owes" : bal.some((x)=> x.amt > 0) ? "is-owed" : "", text: balText(m) }),
          evN ? " · " + evN : null)),
      h("span", { class: "m-chev", "aria-hidden": "true" }, ico("chevron")));
    head.addEventListener("click", ()=>{ S.open = open ? null : m.id; render(); });
    const li = h("li", { class: "m-row" + (open ? " is-open" : "") }, head);
    if(open) li.append(panel(m, mine, panelId));
    return li;
  }

  const claimFor = (m)=> !m.user_id && S.claims.find((c)=> c.status === "pending" && c.placeholder_id === m.id);
  const byId = (id)=> S.all.find((x)=> x.id === id);

  // 有人申請認領這位還沒註冊的成員：管理員可以直接在這裡同意或拒絕
  function claimBlock(m, c, adminMe, mine){
    const who = nameOf(byId(c.claimant_id));
    const mineClaim = mine && c.claimant_id === mine.id;
    const box = h("div", { class: "m-claim", role: "group", "aria-label": T("members.claimBadge") },
      h("p", { text: mineClaim ? T("members.claimMine", { name: nameOf(m) }) : T("members.claimBy", { who, name: nameOf(m) }) }));
    if(adminMe && !mineClaim){
      const yes = act("members.claimApprove", "check", ()=> sb.rpc("decide_member_claim", { p_claim: c.id, p_approve: true }));
      yes.classList.add("is-primary");
      const no = act("members.claimReject", "x", async ()=>{
        if(!(await confirmBox(T("members.claimRejectConfirm", { who, name: nameOf(m) })))) return false;
        return sb.rpc("decide_member_claim", { p_claim: c.id, p_approve: false });
      });
      box.append(h("div", { class: "m-acts" }, yes, no), h("p", { class: "m-claim-hint", text: T("members.claimHint", { who, name: nameOf(m) }) }));
    } else if(!mineClaim){
      box.append(h("p", { class: "m-claim-hint", text: T("members.claimWait") }));
    } else {
      box.append(h("div", { class: "m-acts" }, act("claim.withdraw", "rotate", async ()=>{
        if(!(await confirmBox(T("claim.withdrawConfirm", { name: nameOf(m) })))) return false;
        return sb.rpc("cancel_member_claim", { p_claim: c.id });
      })));
    }
    return box;
  }

  function panel(m, mine, id){
    const box = h("div", { class: "m-panel", id });
    const ownerMe0 = mine && isOwner(mine), adminMe0 = mine && isAdmin(mine);
    const pend = claimFor(m);
    if(pend) box.append(claimBlock(m, pend, adminMe0, mine));
    // 收款帳戶：打開才問（資料庫那邊會檢查對方有沒有開放給這個群組看）
    const pay = h("div", { class: "m-pay" }, h("span", { class: "m-pay-k", text: T("members.payment") }), h("span", { class: "m-pay-v is-wait", text: "…" }));
    box.append(pay);
    if(m.user_id) sb.rpc("get_member_payment_accounts", { p_member_id: m.id }).then(({ data })=>{
      const acc = Array.isArray(data) ? data.filter((a)=> a && (a.bankName || a.account)) : [];
      const v = pay.querySelector(".m-pay-v");
      if(!v) return;
      if(!acc.length){ v.textContent = T("members.noPayment"); v.classList.remove("is-wait"); return; }
      v.replaceWith(h("ul", { class: "m-pay-list" }, ...acc.map((a)=>{
        const label = window.formatBankLabel ? window.formatBankLabel(a.bankCode, a.bankName) : (a.bankName || "");
        const c = a.account ? h("button", { type: "button", class: "sbs-btn sbs-btn-quiet", "aria-label": T("common.copy") + "：" + a.account, text: T("common.copy") }) : null;
        if(c) c.addEventListener("click", async ()=>{ if(await copy(a.account)){ c.textContent = T("common.copiedShort"); say(T("common.copiedShort")); } });
        return h("li", null, h("span", { text: [label, a.account].filter(Boolean).join(" ") }), c);
      })));
    });
    else pay.remove();

    const acts = [], danger = [];
    const ownerMe = ownerMe0, adminMe = adminMe0;
    const self = m.user_id === uid;
    if(!self && ownerMe && m.user_id){
      acts.push(act(S.admins.has(m.user_id) ? "members.unAdmin" : "members.makeAdmin", "users", async ()=>{
        const on = !S.admins.has(m.user_id);
        if(on && !(await confirmBox(T("members.adminConfirm", { name: nameOf(m) })))) return false;
        return sb.rpc("set_group_admin", { p_group_id: gid, p_member_id: m.id, p_on: on });
      }));
      acts.push(act("members.transfer", "swap", async ()=>{
        if(!(await confirmBox(T("members.transferConfirm", { name: nameOf(m), group: S.group.name })))) return false;
        return sb.rpc("transfer_group_owner", { p_group_id: gid, p_member_id: m.id });
      }));
    }
    // 還沒註冊的成員：自己認領；沒欠款、沒人在認領的，誰都可以刪
    if(!m.user_id && mine){
      const myPending = S.claims.some((c)=> c.status === "pending" && c.claimant_id === mine.id);
      if(!pend && !myPending) acts.push(act("claim.thisIsMe", "check", async ()=>{
        const direct = adminMe || !S.group.created_by;
        if(!(await confirmBox(T(direct ? "claim.confirmDirect" : "claim.confirm", { name: nameOf(m) })))) return false;
        return sb.rpc("request_member_claim", { p_placeholder: m.id });
      }));
      if(!pend && !S.balFail && !S.bal[m.id]) danger.push(act("members.removePh", "trash", async ()=>{
        if(!(await confirmBox(T("claim.removeConfirm", { name: nameOf(m) })))) return false;
        return sb.rpc("remove_placeholder_member", { p_member: m.id });
      }, true));
    }
    else if(!self && adminMe && !isOwner(m) && (ownerMe || !isAdmin(m))){
      danger.push(act("members.remove", "x", async ()=>{
        if(!(await confirmBox(T("members.removeConfirm", { name: nameOf(m) })))) return false;
        return sb.rpc("remove_member", { p_member_id: m.id });
      }, true));
    }
    if(acts.length) box.append(h("div", { class: "m-acts" }, ...acts));
    // 移出群組放最下面，跟其他動作隔開
    if(danger.length) box.append(h("div", { class: "m-danger" }, ...danger));
    return box;
  }

  function act(key, icon, run, danger){
    const b = h("button", { type: "button", class: "m-act" + (danger ? " is-danger" : "") }, ico(icon), h("span", { text: T(key) }));
    b.addEventListener("click", async ()=>{
      b.disabled = true;
      const res = await run();
      if(res === false){ b.disabled = false; return; }
      if(res && res.error){ b.disabled = false; say(errText(res.error), true); return; }
      say(T("members.saved"));
      await load(); render();
    });
    return b;
  }

  function leftSection(list){
    return h("details", { class: "m-left" },
      h("summary", { class: "sbs-label", text: T("members.left", { n: list.length }) }),
      h("ul", { class: "sbs-list m-left-list" }, ...list.map((m)=> h("li", null, avatar({ id: m.id, name: nameOf(m), avatar: m.avatar_url }, "sm"), h("span", { text: nameOf(m) })))));
  }

  start().catch(()=> fail("group.loadFailed"));
})();
