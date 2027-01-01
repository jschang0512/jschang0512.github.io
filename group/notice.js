/* notice.js — 群組公告（/group/notice.html?g=群組）：要大家都看到的事貼在這裡，看到的人按「收到」。
   資料走 notice_list / notice_save / notice_update（資料庫檢查誰能改：貼的人和管理員）。
   ?new=1 直接打開表單；?open=公告 捲到那一則（通知點進來）。顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, avatar, ago, isoDay, linkText, dayLabel, notice } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main"), qs = new URLSearchParams(location.search), UUID = /^[0-9a-f-]{36}$/i;
  // editing："new" 或正在改的公告 id；form 是填到一半的表單，重畫時原封不動放回去
  const N = { gid: null, d: null, editing: null, form: null, who: new Set(), endedOpen: false, show: qs.get("open") };
  let sb = null, sayTimer = 0;

  function say(text){ const el = $("saved"); el.textContent = text; el.classList.add("is-on"); clearTimeout(sayTimer); sayTimer = setTimeout(()=>{ el.textContent = ""; el.classList.remove("is-on"); }, 2600); }
  function fail(key){ main.setAttribute("aria-busy", "false"); main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: T(key) }), h("a", { class: "btn secondary small", href: "/group/index.html", text: T("group.home") }))); }
  const btn = (cls, icon, text, go)=>{ const b = h("button", { type: "button", class: cls }, icon ? ico(icon) : null, h("span", { text })); b.addEventListener("click", go); return b; };
  const person = (id)=> N.d.members.find((m)=> m.id === id);
  const names = (ids)=> ids.map((id)=> (person(id) || {}).name || "?").join("、");

  function unreachable(){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("group.loadFailed"); }
  async function start(){
    if(!window.supabase){ fail("group.loadFailed"); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/notice.html" + location.search.replace(/[^?&=\w-]/g, "")); }catch(e){}
      location.replace("/group/index.html"); return;
    }
    N.gid = qs.get("g");
    if(!N.gid || !UUID.test(N.gid)){
      const r = await sb.rpc("my_group_id");
      if(r.error){ unreachable(); return; }
      N.gid = r.data;
    }
    if(!N.gid){ fail("poll.noGroup"); return; }
    if(qs.get("new")) N.editing = "new";
    if(!(await load())){ unreachable(); return; }
    window.sbRefresh = load;
    if(N.editing) focusForm();
    else if(N.show) reveal();
  }
  async function load(){
    const { data, error } = await sb.rpc("notice_list", { p_group_id: N.gid });
    if(error || !data) return false;
    N.d = data;
    main.setAttribute("aria-busy", "false");
    render();
    return true;
  }
  async function act(n, action){
    const { data, error } = await sb.rpc("notice_update", { p_notice: n.id, p_action: action });
    if(error || data === "FORBIDDEN" || data === "BAD") say(T("poll.saveFailed"));
    else if(data === "GONE" && action !== "remove") say(T("notice.gone"));
    await load();
  }

  /* ---------- 畫面 ---------- */
  function render(){
    const all = notice.order(N.d.notices), on = all.filter((n)=> !notice.ended(n)), past = all.filter(notice.ended);
    if(N.editing && N.editing !== "new" && !all.some((n)=> n.id === N.editing)){ N.editing = null; N.form = null; say(T("notice.gone")); }
    if(N.editing && !N.form) N.form = editor(N.editing === "new" ? null : all.find((n)=> n.id === N.editing));
    const add = btn("sbf-primary", "plus", T("notice.add"), ()=>{ N.form = null; N.editing = "new"; render(); focusForm(); });
    main.replaceChildren(...[
      N.editing === "new" ? N.form : h("div", { class: "sbf-toolbar" }, add),
      on.length ? h("div", { class: "n-list" }, on.map(card))
        : N.editing === "new" ? null : h("div", { class: "p-empty" }, h("p", { class: "p-empty-t", text: T("notice.emptyTitle") }), h("p", { text: T("notice.emptyText") })),
      past.length ? pastBox(past) : null].filter(Boolean));
  }
  function focusForm(){ const b = N.form && N.form.querySelector("textarea"); if(b){ b.focus({ preventScroll: true }); N.form.scrollIntoView({ block: "nearest" }); } }
  function closeForm(){ N.editing = null; N.form = null; render(); }
  function reveal(){
    const n = N.d.notices.find((x)=> x.id === N.show);
    if(!n){ say(T("notice.gone")); return; }
    if(notice.ended(n)){ N.endedOpen = true; render(); }
    const el = main.querySelector('[data-id="' + CSS.escape(n.id) + '"]');
    if(el){ el.scrollIntoView({ block: "center" }); el.classList.add("is-hit"); }
  }

  function card(n){
    if(N.editing === n.id) return N.form;
    const me = N.d.me, by = person(n.by), past = notice.ended(n), mine = n.by === me, got = n.got.includes(me), can = mine || N.d.admin || !n.by;
    const at = new Date(n.at).toLocaleString(document.documentElement.lang || "zh-Hant", { dateStyle: "medium", timeStyle: "short" });
    const tags = [n.pinned && !past ? h("span", { class: "n-tag is-pin", text: T("notice.pinned") }) : null,
      n.until ? h("span", { class: "n-tag", text: T("notice.until", { d: dayLabel(n.until) }) }) : null].filter(Boolean);

    const menu = can ? h("div", { class: "g-menu n-menu", hidden: "" },
      btn("sbs-btn", null, T("notice.edit"), ()=>{ N.form = null; N.editing = n.id; render(); focusForm(); }),
      past ? null : btn("sbs-btn", null, T(n.pinned ? "notice.unpin" : "notice.doPin"), ()=> act(n, n.pinned ? "unpin" : "pin")),
      removeBtn(n)) : null;
    const more = can ? h("button", { type: "button", class: "g-more", "aria-label": T("notice.more"), "aria-expanded": "false", text: "⋯" }) : null;
    if(more) more.addEventListener("click", ()=>{ menu.hidden = !menu.hidden; more.setAttribute("aria-expanded", String(!menu.hidden)); });

    const ok = mine || past ? null : h("button", { type: "button", class: "btn small n-got" + (got ? " secondary" : ""), "aria-pressed": String(got) }, got ? ico("check") : null, h("span", { text: T(got ? "notice.gotMine" : "notice.got") }));
    if(ok) ok.addEventListener("click", async ()=>{ ok.disabled = true; await act(n, got ? "ungot" : "got"); const again = main.querySelector('[data-id="' + CSS.escape(n.id) + '"] .n-got'); if(again) again.focus({ preventScroll: true }); });

    return h("article", { class: "n-card" + (notice.todo(n, me) ? " is-new" : "") + (past ? " is-past" : ""), "data-id": n.id },
      h("div", { class: "n-head" }, avatar(by, "sm"),
        h("div", { class: "n-who-at" }, h("b", { text: (by || {}).name || "?" }), h("time", { datetime: n.at, title: at, text: ago(n.at) + (n.edited ? " · " + T("notice.edited") : "") })),
        more),
      menu,
      tags.length ? h("div", { class: "n-tags" }, tags) : null,
      h("div", { class: "n-body" }, linkText(n.body)),
      h("div", { class: "n-foot" }, whoGot(n), ok),
      N.who.has(n.id) ? whoList(n) : null);
  }
  // 誰收到了：頭像和人數，點開列出名字（還沒按的也列）
  function whoGot(n){
    if(!n.got.length && n.by !== N.d.me) return h("span", { class: "n-none" });
    const on = N.who.has(n.id);
    const b = h("button", { type: "button", class: "n-who", "aria-expanded": String(on), title: T("notice.who") },
      n.got.length ? h("span", { class: "w-avs", "aria-hidden": "true" }, n.got.slice(0, 4).map((id)=> avatar(person(id), "xs"))) : null,
      h("span", { text: notice.gotText(n) || T("notice.noneGot") }));
    b.addEventListener("click", ()=>{ if(on) N.who.delete(n.id); else N.who.add(n.id); render(); const again = main.querySelector('[data-id="' + CSS.escape(n.id) + '"] .n-who'); if(again) again.focus({ preventScroll: true }); });
    return b;
  }
  function whoList(n){
    const not = N.d.members.filter((m)=> m.real && !m.left && m.id !== n.by && !n.got.includes(m.id)).map((m)=> m.id);
    return h("div", { class: "n-names" }, n.got.length ? h("p", { text: T("notice.whoGot", { list: names(n.got) }) }) : null, not.length ? h("p", { text: T("notice.whoNot", { list: names(not) }) }) : null);
  }
  function removeBtn(n){
    const b = h("button", { type: "button", class: "sbs-btn g-del", text: T("group.delete") });
    b.addEventListener("click", ()=>{
      if(!b.classList.contains("is-armed")){ b.classList.add("is-armed"); b.textContent = T("group.deleteConfirm"); setTimeout(()=>{ b.classList.remove("is-armed"); b.textContent = T("group.delete"); }, 4000); return; }
      b.disabled = true; act(n, "remove");
    });
    return b;
  }
  function pastBox(list){
    const det = h("details", { class: "w-done" }, h("summary", { class: "sbs-label", text: T("notice.ended", { n: list.length }) }), h("div", { class: "n-list" }, list.map(card)));
    det.open = N.endedOpen || list.some((n)=> n.id === N.editing);
    det.addEventListener("toggle", ()=>{ N.endedOpen = det.open; });
    return det;
  }

  /* ---------- 貼公告、改公告 ---------- */
  function editor(n){
    let keep = n && n.until ? "pick" : "always", sending = false;
    const body = h("textarea", { id: "nBody", maxlength: "1000", rows: "4", placeholder: T("notice.bodyPh") });
    body.value = n ? n.body : "";
    const date = h("input", { type: "date", id: "nUntil", min: isoDay(), value: n && n.until || isoDay(3), "aria-label": T("notice.pickDate") });
    const dateBox = h("div", { class: "n-date" }, date);
    const pin = h("input", { type: "checkbox", id: "nPin" }); pin.checked = !!(n && n.pinned);
    const again = h("input", { type: "checkbox", id: "nAgain" });
    const err = h("p", { class: "g-err", role: "alert" });
    const chips = h("div", { class: "w-chips", role: "radiogroup", "aria-label": T("notice.show") }, ["always", "today", "week", "pick"].map((k)=>{
      const b = h("button", { type: "button", class: "w-chip", role: "radio", "data-k": k, text: T("notice." + k) });
      b.addEventListener("click", ()=>{ keep = k; err.textContent = ""; paint(); });
      return b;
    }));
    const paint = ()=>{ chips.querySelectorAll("button").forEach((b)=> b.setAttribute("aria-checked", String(b.dataset.k === keep))); dateBox.hidden = keep !== "pick"; };
    // 框跟著內容長高，不用在小框裡捲
    const grow = ()=>{ body.style.height = "auto"; if(body.scrollHeight) body.style.height = Math.min(360, body.scrollHeight + 2) + "px"; };
    body.addEventListener("input", ()=>{ err.textContent = ""; grow(); });
    requestAnimationFrame(grow);
    paint();
    const go = h("button", { type: "submit", class: "btn small", text: T(n ? "notice.save" : "notice.post") });
    const cancel = h("button", { type: "button", class: "btn secondary small", text: T("common.cancel") });
    cancel.addEventListener("click", closeForm);
    const tick = (input, key)=> h("label", { class: "w-weigh", for: input.id }, input, h("span", { text: T(key) }));
    const form = h("form", { class: "sbs-list w-form n-form", novalidate: "" },
      h("label", { for: "nBody", text: T("notice.body") }), body,
      h("span", { class: "n-lab", "aria-hidden": "true", text: T("notice.show") }), chips, dateBox,
      tick(pin, "notice.pin"), n && !notice.ended(n) ? tick(again, "notice.again") : null,
      err, h("div", { class: "g-new-b" }, cancel, go));
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      if(sending) return;
      const text = body.value.trim();
      if(!text){ err.textContent = T("notice.needBody"); body.focus(); return; }
      const until = keep === "always" ? null : keep === "today" ? isoDay() : keep === "week" ? isoDay(7) : date.value;
      if(keep === "pick" && (!until || (until < isoDay() && !(n && until === n.until)))){ err.textContent = T("notice.needDate"); return; }
      sending = true; go.disabled = true;
      const { error } = await sb.rpc("notice_save", { p_group_id: N.gid, p_notice: n ? n.id : null, p_body: text, p_pinned: pin.checked, p_until: until, p_again: again.checked });
      sending = false; go.disabled = false;
      if(error){ err.textContent = T(/too_many/.test(error.message) ? "notice.tooMany" : /gone/.test(error.message) ? "notice.gone" : "poll.saveFailed"); return; }
      N.editing = null; N.form = null;
      say(T(!n ? "notice.posted" : again.checked ? "notice.savedAgain" : "notice.saved"));
      // 網址上的 ?new=1 拿掉，重新整理才不會又打開表單
      if(qs.get("new")) history.replaceState(null, "", "/group/notice.html?g=" + encodeURIComponent(N.gid));
      if(!(await load())) render();
      const first = main.querySelector(".sbf-primary"); if(first) first.focus({ preventScroll: true });
    });
    return form;
  }

  document.addEventListener("splitbill-lang-changed", ()=>{ if(N.d){ N.form = N.editing ? null : N.form; render(); } });
  // 切回來時重讀；正在填的表單、打開的選單不動
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && N.d && !N.editing && !main.querySelector(".n-menu:not([hidden])")) load(); });
  start().catch(()=> fail("group.loadFailed"));
})();
