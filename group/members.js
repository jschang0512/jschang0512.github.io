/* members.js — 群組成員頁（/group/members.html）
     邀請：邀請碼（複製）、有期限／一次性的邀請連結（建立、分享、撤銷）、重設邀請碼（管理員）
     成員：每個人在群組裡的應收應付、參加過幾次活動、收款帳戶；建立者可以設定管理員、轉讓建立者，
           管理員可以移出一般成員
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
  const S = { group: null, members: [], admins: new Set(), bal: {}, events: {}, links: [], open: null, linkDays: 7, linkOnce: false, made: null, linkFormOpen: false };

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

  /* ---------- 開始 ---------- */
  async function start(){
    if(!window.supabase){ fail("poll.loadFailed"); return; }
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
    if(!gid){ fail("poll.noGroup"); return; }
    if(!(await load())){ fail("poll.loadFailed"); return; }
    render();
    document.addEventListener("splitbill-lang-changed", render);
    document.addEventListener("visibilitychange", async ()=>{ if(document.visibilityState === "visible" && !main.querySelector(":focus-within input")){ if(await load()) render(); } });
  }

  async function load(){
    const [g, mem, adm, bal, links, evs] = await Promise.all([
      sb.from("groups").select("id,name,invite_code,created_by").eq("id", gid).maybeSingle(),
      sb.from("members").select("id,name,nickname,user_id,avatar_url,left_at,account_deleted_at,merged_into,created_at").eq("group_id", gid),
      sb.from("group_admins").select("user_id").eq("group_id", gid),
      sb.rpc("member_balances"),
      sb.rpc("list_invite_links", { p_group_id: gid }),
      sb.from("events").select("id,status").eq("group_id", gid)
    ]);
    if(g.error || !g.data || mem.error) return false;
    S.group = g.data;
    S.members = (mem.data || []).filter((m)=> !m.merged_into);
    S.admins = new Set((adm.data || []).map((a)=> a.user_id));
    S.bal = {};
    (bal.data || []).forEach((b)=>{ if(Math.abs(Number(b.balance)) >= 0.01) (S.bal[b.member_id] = S.bal[b.member_id] || []).push({ cur: b.currency, amt: Number(b.balance) }); });
    S.links = links.data || [];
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
      (b.user_id === uid) - (a.user_id === uid) || isOwner(b) - isOwner(a) || isAdmin(b) - isAdmin(a) || (!!b.user_id) - (!!a.user_id) || nameOf(a).localeCompare(nameOf(b)));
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
    const codeRow = row("ticket", "green", h("span", { class: "sbs-title", text: T("members.code") }), h("span", { class: "m-code", text: code }), copyBtn);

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
      h("div", { class: "sbs-list" }, codeRow, linkToggle, form, ...linkRows, reset),
      h("p", { class: "sbs-foot", text: T("members.foot") }));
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
    const rev = h("button", { type: "button", class: "sbs-btn sbs-btn-quiet m-revoke", "data-focus": "rev-" + l.token, text: T("members.revoke") });
    rev.addEventListener("click", async ()=>{
      rev.disabled = true;
      const { error } = await sb.rpc("revoke_invite_link", { p_token: l.token });
      if(error){ rev.disabled = false; say(errText(error), true); return; }
      if(S.made === l.token) S.made = null;
      say(T("members.revoked"));
      await load(); render();
      const t2 = main.querySelector(".m-link-toggle"); if(t2) t2.focus();
    });
    return row("clock", "gray", h("span", { class: "sbs-title", text: left }), h("span", { class: "sbs-hint", text: bits.join(" · ") }), h("span", { class: "m-btns" }, copyB, rev), { class: "sbs-row m-link" });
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
      h("ol", { class: "sbs-list m-list" }, ...list.map((m)=> memberRow(m, mine))),
      h("p", { class: "sbs-foot", text: T("members.roleHint") }));
  }

  function balText(m){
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
      !m.user_id ? h("span", { class: "m-badge is-ph", text: T("members.unregistered") }) : null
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

  function panel(m, mine, id){
    const box = h("div", { class: "m-panel", id });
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

    const acts = [];
    const ownerMe = mine && isOwner(mine), adminMe = mine && isAdmin(mine);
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
    if(!self && adminMe && !isOwner(m) && (ownerMe || !isAdmin(m))){
      acts.push(act("members.remove", "x", async ()=>{
        if(!(await confirmBox(T("members.removeConfirm", { name: nameOf(m) })))) return false;
        return sb.rpc("remove_member", { p_member_id: m.id });
      }, true));
    }
    if(acts.length) box.append(h("div", { class: "m-acts" }, ...acts));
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

  start();
})();
