/* wish.js — 想去清單（/group/wish.html?g=群組）：大家把想去的地方丟進來、按「想去」，需要決定時抽一個或拿去投票。
   資料走 wish_list / wish_add / wish_update / wish_draw。抽籤由資料庫抽，最後一次抽到什麼大家都看得到。
   顯示的文字一律用 textContent。 */
(function(){
  const SB_URL = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const SB_KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const { h, ico, avatar, findPlaces } = window.GPoll;
  const T = (k, v)=> (typeof t === "function" ? t(k, v) : k);
  const $ = (id)=> document.getElementById(id);
  const main = $("main"), qs = new URLSearchParams(location.search), UUID = /^[0-9a-f-]{36}$/i;
  const REDUCED = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const KINDS = { eat: ["utensils", "orange"], play: ["ticket", "blue"], other: ["pin", "gray"] };
  // 自訂類別存成 "c:名稱"；顏色照名稱固定挑一個，大家看到的一樣
  const CUSTOM = ["teal", "pink", "indigo", "green", "red"];
  const kindLook = (k)=> KINDS[k] || (/^c:/.test(k) ? ["tag", CUSTOM[[...k].reduce((a, c)=> a + c.codePointAt(0), 0) % CUSTOM.length]] : KINDS.other);
  const kindName = (k)=> /^c:/.test(k) ? k.slice(2) : T("wish.k_" + k);
  const kindsOf = (list)=> ["eat", "play", "other"].concat([...new Set(list.map((w)=> w.kind).filter((k)=> /^c:/.test(k)))].sort((a, b)=> a.localeCompare(b)));
  const W = { gid: null, d: null, filter: "all", adding: false, menu: null, doneOpen: false };
  let sb = null, sayTimer = 0;

  function say(text){ const el = $("saved"); el.textContent = text; el.classList.add("is-on"); clearTimeout(sayTimer); sayTimer = setTimeout(()=>{ el.textContent = ""; el.classList.remove("is-on"); }, 2400); }
  function fail(key){ main.setAttribute("aria-busy", "false"); main.replaceChildren(h("div", { class: "p-empty" }, h("p", { text: T(key) }), h("a", { class: "btn secondary small", href: "/group/index.html", text: T("group.home") }))); }
  const btn = (cls, icon, text, go)=>{ const b = h("button", { type: "button", class: cls }, icon ? ico(icon) : null, h("span", { text })); b.addEventListener("click", go); return b; };
  const person = (id)=> (W.d.members || []).find((m)=> m.id === id);
  const open = ()=> W.d.wishes.filter((w)=> !w.done_at);
  const inKind = (list, k)=> k === "all" ? list : list.filter((w)=> w.kind === k);
  const byWant = (list)=> list.slice().sort((a, b)=> b.wants.length - a.wants.length || Date.parse(b.at) - Date.parse(a.at));
  const mapUrl = (w)=> "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(w.lat != null ? w.name + " " + (w.address || w.lat + "," + w.lng) : w.name);

  function unreachable(){ if(window.sbNet && sbNet.lost()) sbNet.screen(); else fail("group.loadFailed"); }
  async function start(){
    if(!window.supabase){ fail("group.loadFailed"); return; }
    sb = window.supabase.createClient(SB_URL, SB_KEY);
    const { data } = await sb.auth.getSession();
    if(!data || !data.session){
      try{ localStorage.setItem("splitbill-post-login-redirect", "../group/wish.html" + location.search.replace(/[^?&=\w-]/g, "")); }catch(e){}
      location.replace("/group/index.html"); return;
    }
    W.gid = qs.get("g");
    if(!W.gid || !UUID.test(W.gid)){
      const r = await sb.rpc("my_group_id");
      if(r.error){ unreachable(); return; }
      W.gid = r.data;
    }
    if(!W.gid){ fail("poll.noGroup"); return; }
    if(!(await load())){ unreachable(); return; }
    window.sbRefresh = load;
    if(qs.get("draw") && open().length > 1) drawDialog();
  }
  async function load(){
    const { data, error } = await sb.rpc("wish_list", { p_group_id: W.gid });
    if(error || !data) return false;
    W.d = data;
    main.setAttribute("aria-busy", "false");
    render();
    return true;
  }
  async function act(w, action, done){
    const { data, error } = await sb.rpc("wish_update", { p_wish: w.id, p_action: action });
    if(error || (data !== "OK" && data !== "GONE")){ say(T("poll.saveFailed")); await load(); return; }
    if(done) say(done);
    await load();
  }

  /* ---------- 畫面 ---------- */
  function render(){
    const list = open(), done = W.d.wishes.filter((w)=> w.done_at).sort((a, b)=> Date.parse(b.done_at) - Date.parse(a.done_at));
    if(W.filter !== "all" && !inKind(list, W.filter).length) W.filter = "all";
    const shown = byWant(inKind(list, W.filter));
    const form = main.querySelector(".w-form");   // 正在填的表單不重畫
    const add = btn("sbf-primary", "plus", T("wish.add"), ()=>{ W.adding = !W.adding; render(); const i = main.querySelector(".w-form input"); if(i) i.focus(); });
    add.setAttribute("aria-expanded", String(W.adding));
    const kinds = ["all"].concat(kindsOf(list)).filter((k)=> k === "all" || inKind(list, k).length);
    main.replaceChildren(...[
      h("div", { class: "sbf-toolbar w-bar" }, add,
        list.length > 1 ? btn("btn secondary small w-draw", "sparkle", T("wish.drawOne"), drawDialog) : null),
      W.adding ? form || addForm() : null,
      lastDraw(),
      kinds.length > 2 ? h("div", { class: "w-chips", role: "group", "aria-label": T("wish.filter") }, kinds.map((k)=>{
        const b = h("button", { type: "button", class: "w-chip", "aria-pressed": String(W.filter === k), text: kindName(k) + " " + inKind(list, k).length });
        b.addEventListener("click", ()=>{ W.filter = k; render(); });
        return b;
      })) : null,
      shown.length ? h("div", { class: "sbs-list" }, h("ol", { class: "p-list w-list" }, shown.map(row)))
        : W.adding ? null : h("div", { class: "p-empty" }, h("p", { class: "p-empty-t", text: T("wish.emptyTitle") }), h("p", { text: T("wish.emptyText") })),
      shown.length > 1 ? btn("w-topoll", "list", T("wish.toPoll", { n: Math.min(5, shown.length) }), ()=> toPoll(shown.slice(0, 5))) : null,
      done.length ? doneBox(done) : null].filter(Boolean));
  }
  function lastDraw(){
    const d = W.d.draw;
    if(!d || Date.now() - Date.parse(d.at) > 86400000) return null;
    const what = d.wish ? (W.d.wishes.find((w)=> w.id === d.wish) || {}).name : (person(d.member) || {}).name;
    if(!what) return null;
    const at = new Date(d.at), who = person(d.by);
    return h("p", { class: "w-last" }, ico("sparkle"), h("span", { text: T("wish.lastDraw", { who: who ? who.name : "?", what, at: String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0") }) }));
  }
  function row(w){
    const mine = w.wants.includes(W.d.me), [icon, color] = kindLook(w.kind), by = person(w.by);
    const want = h("button", { type: "button", class: "w-want", "aria-pressed": String(mine), "aria-label": T("wish.want") + "：" + w.name + "，" + T("wish.nWant", { n: w.wants.length }) }, ico("thumb"), h("b", { text: String(w.wants.length) }));
    want.addEventListener("click", ()=>{
      // 先變再送；失敗時重讀
      w.wants = mine ? w.wants.filter((x)=> x !== W.d.me) : w.wants.concat(W.d.me);
      const fresh = row(w);
      want.closest(".w-row").replaceWith(fresh);
      fresh.querySelector(".w-want").focus();
      sb.rpc("wish_update", { p_wish: w.id, p_action: mine ? "unwant" : "want" }).then(({ data, error })=>{ if(error || data !== "OK"){ say(T("poll.saveFailed")); load(); } });
    });
    const menu = h("div", { class: "g-menu w-menu", hidden: W.menu === w.id ? null : "" },
      w.url ? h("a", { class: "sbs-btn", href: w.url, target: "_blank", rel: "noopener noreferrer", text: T("wish.openLink") }) : null,
      h("a", { class: "sbs-btn", href: mapUrl(w), target: "_blank", rel: "noopener noreferrer", text: T("wish.map") }),
      h("a", { class: "sbs-btn", href: eventUrl(w), text: T("events.add") }),
      btn("sbs-btn", null, T("wish.setKind"), ()=> kindDialog(w)),
      btn("sbs-btn", null, T("wish.done"), ()=> act(w, "done", T("wish.doneSaid"))),
      w.by === W.d.me || W.d.admin || !w.by ? removeBtn(w) : null);
    const more = h("button", { type: "button", class: "g-more", "aria-label": T("wish.more") + "：" + w.name, "aria-expanded": String(W.menu === w.id), text: "⋯" });
    more.addEventListener("click", ()=>{
      const on = menu.hidden;
      main.querySelectorAll(".w-menu").forEach((m)=>{ m.hidden = true; m.parentElement.querySelector(".g-more").setAttribute("aria-expanded", "false"); });
      menu.hidden = !on; more.setAttribute("aria-expanded", String(on)); W.menu = on ? w.id : null;
    });
    return h("li", { class: "w-row" },
      h("div", { class: "w-main" },
        h("span", { class: "sbs-ico", "data-c": color, "aria-hidden": "true" }, ico(icon)),
        h("div", { class: "w-body" }, h("span", { class: "w-name", text: w.name }),
          h("span", { class: "w-sub" }, w.wants.length ? h("span", { class: "w-avs", "aria-hidden": "true" }, w.wants.slice(0, 4).map((id)=> avatar(person(id), "xs"))) : null,
            h("span", { text: w.address || (by ? T("wish.by", { name: by.name }) : "") }))),
        want, more), menu);
  }
  function removeBtn(w){
    const b = h("button", { type: "button", class: "sbs-btn g-del", text: T("group.delete") });
    b.addEventListener("click", ()=>{
      if(!b.classList.contains("is-armed")){ b.classList.add("is-armed"); b.textContent = T("group.deleteConfirm"); setTimeout(()=>{ b.classList.remove("is-armed"); b.textContent = T("group.delete"); }, 4000); return; }
      act(w, "remove");
    });
    return b;
  }
  function doneBox(list){
    const det = h("details", { class: "w-done" }, h("summary", { class: "sbs-label", text: T("wish.doneN", { n: list.length }) }),
      h("div", { class: "sbs-list" }, h("ol", { class: "p-list" }, list.map((w)=> h("li", { class: "w-row is-done" }, h("div", { class: "w-main" },
        h("span", { class: "sbs-ico", "data-c": "green", "aria-hidden": "true" }, ico("check")),
        h("div", { class: "w-body" }, h("span", { class: "w-name", text: w.name }), h("span", { class: "w-sub", text: new Date(w.done_at).toLocaleDateString(document.documentElement.lang || "zh-Hant") })),
        btn("sbs-btn", null, T("wish.undone"), ()=> act(w, "undone"))))))));
    det.open = W.doneOpen;
    det.addEventListener("toggle", ()=>{ W.doneOpen = det.open; });
    return det;
  }

  /* ---------- 類別 ---------- */
  // 選類別：內建三種、群組用過的自訂類別、「新類別」（點了出現輸入框）。value() 沒填名稱時回 null
  function kindPicker(first){
    let kind = first, fresh = false;
    const chips = h("div", { class: "w-chips", role: "radiogroup", "aria-label": T("wish.kind") });
    const name = h("input", { type: "text", class: "w-kind-in", maxlength: "12", autocomplete: "off", "aria-label": T("wish.newKind"), placeholder: T("wish.newKindPh"), hidden: "" });
    const paint = ()=>{
      const list = kindsOf(W.d.wishes);
      if(!list.includes(kind)) list.push(kind);
      const chip = (k, on, text, go)=>{ const b = h("button", { type: "button", class: "w-chip", role: "radio", "aria-checked": String(on), "data-k": k, text }); b.addEventListener("click", go); return b; };
      chips.replaceChildren(...list.map((k)=> chip(k, !fresh && k === kind, kindName(k), ()=>{ kind = k; fresh = false; paint(); chips.querySelector('[aria-checked="true"]').focus(); })),
        chip("new", fresh, "＋ " + T("wish.newKind"), ()=>{ fresh = true; paint(); name.focus(); }));
      name.hidden = !fresh;
    };
    paint();
    return { els: [chips, name], input: name,
      value(){
        if(!fresh) return kind;
        const v = name.value.replace(/\s+/g, " ").trim();
        if(!v) return null;
        // 打的就是現有的類別，就用現有的
        return kindsOf(W.d.wishes).find((k)=> kindName(k).toLowerCase() === v.toLowerCase()) || "c:" + v;
      },
      pick(k){ kind = k; fresh = false; name.value = ""; paint(); } };
  }
  function kindDialog(w){
    const pick = kindPicker(w.kind), err = h("p", { class: "g-err", role: "alert" });
    const go = h("button", { type: "submit", class: "btn w-go", text: T("common.save") });
    const x = h("button", { type: "button", class: "p-duel-x", "aria-label": T("common.close") }, ico("x"));
    pick.input.addEventListener("input", ()=>{ err.textContent = ""; });
    const form = h("form", { class: "w-kind-f", novalidate: "" }, ...pick.els, err, go);
    const dlg = h("dialog", { class: "p-duel w-dlg", "aria-labelledby": "wKindT" }, h("h2", { id: "wKindT", class: "w-dlg-t", text: w.name }), x, form);
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const k = pick.value();
      if(!k){ err.textContent = T("wish.needKind"); pick.input.focus(); return; }
      if(k === w.kind){ dlg.close(); return; }
      go.disabled = true;
      const { data, error } = await sb.rpc("wish_set_kind", { p_wish: w.id, p_kind: k });
      go.disabled = false;
      if(error || (data !== "OK" && data !== "GONE")){ err.textContent = T("poll.saveFailed"); return; }
      W.menu = null; dlg.close();
      if(data === "OK") say(T("wish.kindSaid", { name: kindName(k) }));
      await load();
    });
    x.addEventListener("click", ()=> dlg.close());
    dlg.addEventListener("close", ()=> dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
  }

  /* ---------- 加入地點 ---------- */
  function addForm(){
    const pick = kindPicker(W.filter === "all" ? "eat" : W.filter);
    let place = null, seq = 0, tm = 0;
    const name = h("input", { type: "text", id: "wName", maxlength: "80", autocomplete: "off", placeholder: T("wish.namePh") });
    const url = h("input", { type: "text", id: "wUrl", maxlength: "500", inputmode: "url", autocomplete: "off", placeholder: "https://…" });
    const err = h("p", { class: "g-err", role: "alert" }), geo = h("div", { class: "p-geo" });
    const picked = h("p", { class: "w-picked", hidden: "" });
    const paintPlace = ()=>{ picked.hidden = !place; picked.replaceChildren(...(place ? [ico("pin"), h("span", { text: place.addr || place.name })] : [])); };
    name.addEventListener("input", ()=>{
      err.textContent = "";
      if(place && name.value.trim() !== place.name){ place = null; paintPlace(); }
      clearTimeout(tm); seq++;
      const q = name.value.trim();
      if(q.length < 2){ geo.replaceChildren(); return; }
      tm = setTimeout(async ()=>{
        const n = ++seq; let list = [];
        try{ list = await findPlaces(q); }catch(e){}
        if(n !== seq) return;
        geo.replaceChildren(...list.slice(0, 4).map((r)=>{
          const b = h("button", { type: "button", class: "p-geo-b" }, ico("pin"), h("span", { class: "p-geo-t" }, h("b", { text: r.name }), r.addr ? h("small", { text: r.addr }) : null));
          b.addEventListener("click", ()=>{ name.value = r.name.slice(0, 80); place = Object.assign(r, { name: name.value }); geo.replaceChildren(); paintPlace(); name.focus(); });
          return b;
        }));
      }, 400);
    });
    [url, pick.input].forEach((x)=> x.addEventListener("input", ()=>{ err.textContent = ""; }));
    const go = h("button", { type: "submit", class: "btn small", text: T("wish.addGo") });
    const cancel = h("button", { type: "button", class: "btn secondary small", text: T("common.cancel") });
    cancel.addEventListener("click", ()=>{ W.adding = false; render(); });
    const form = h("form", { class: "sbs-list w-form", novalidate: "" },
      h("label", { for: "wName", text: T("wish.name") }), name, geo, picked, ...pick.els,
      h("label", { for: "wUrl", text: T("wish.link") }), url, err, h("div", { class: "g-new-b" }, cancel, go));
    form.addEventListener("submit", async (e)=>{
      e.preventDefault();
      const n = name.value.trim(), u = url.value.trim();
      if(!n){ err.textContent = T("wish.needName"); name.focus(); return; }
      if(u && !/^https?:\/\/\S+$/i.test(u)){ err.textContent = T("poll.badUrl"); url.focus(); return; }
      const kind = pick.value();
      if(!kind){ err.textContent = T("wish.needKind"); pick.input.focus(); return; }
      clearTimeout(tm); seq++;
      go.disabled = true;
      const { error } = await sb.rpc("wish_add", { p_group_id: W.gid, p_name: n, p_kind: kind, p_url: u || null, p_address: place ? place.addr || null : null, p_lat: place ? place.lat : null, p_lng: place ? place.lng : null });
      go.disabled = false;
      if(error){ err.textContent = T(/dup/.test(error.message) ? "wish.dup" : /too_many/.test(error.message) ? "wish.tooMany" : "poll.saveFailed"); return; }
      // 表單留著，可以接著加下一個
      name.value = ""; url.value = ""; place = null; paintPlace(); geo.replaceChildren();
      W.filter = "all";
      say(T("wish.added", { name: n }));
      await load();
      pick.pick(kind);
      name.focus();
    });
    return form;
  }

  /* ---------- 接到活動、投票 ---------- */
  const eventUrl = (w)=> "/group/events.html?" + new URLSearchParams({ new: "1", title: w.name, location: (w.lat != null && w.address ? w.name + " " + w.address : w.name).slice(0, 120) });
  function toPoll(list){
    try{ sessionStorage.setItem("wish-poll", JSON.stringify(list.map(({ name, url, address, lat, lng })=> ({ name, url, address, lat, lng })))); }catch(e){}
    location.href = "/group/poll.html?" + new URLSearchParams({ new: "1", kind: "place", wish: "1", g: W.gid, title: T("wish.pollTitle") });
  }

  /* ---------- 抽籤 ---------- */
  function drawDialog(){
    const list = open(), people = W.d.members.filter((m)=> !m.left);
    const whats = ["all"].concat(kindsOf(list)).filter((k)=> k === "all" ? list.length : inKind(list, k).length);
    if(people.length > 1) whats.push("member");
    let what = whats.includes(W.filter) ? W.filter : whats[0], last = null, busy = false;
    const reel = h("p", { class: "w-reel", role: "status", "aria-live": "polite" }), sub = h("p", { class: "w-reel-sub" });
    const acts = h("div", { class: "w-acts" });
    const go = h("button", { type: "button", class: "btn w-go" });
    const weigh = h("input", { type: "checkbox", id: "wWeigh" }); weigh.checked = true;
    const weighBox = h("label", { class: "w-weigh", for: "wWeigh" }, weigh, h("span", { text: T("wish.weighted") }));
    const pool = ()=> what === "member" ? people.map((m)=> m.name) : inKind(list, what).map((w)=> w.name);
    const seg = h("div", { class: "w-chips", role: "radiogroup", "aria-label": T("wish.drawFrom") }, whats.map((k)=>{
      const b = h("button", { type: "button", class: "w-chip", role: "radio", "data-k": k, text: kindName(k) });
      b.addEventListener("click", ()=>{ if(busy) return; what = k; last = null; idle(); });
      return b;
    }));
    function idle(){
      seg.querySelectorAll("button").forEach((x)=> x.setAttribute("aria-checked", String(x.dataset.k === what)));
      weighBox.hidden = what === "member" || pool().length < 2;
      reel.textContent = "?"; reel.className = "w-reel is-idle"; sub.textContent = T(what === "member" ? "wish.poolPeople" : "wish.poolN", { n: pool().length });
      acts.replaceChildren(); go.textContent = T("wish.drawGo");
    }
    async function draw(){
      if(busy) return; busy = true; go.disabled = true; acts.replaceChildren(); sub.textContent = "";
      const names = pool();
      reel.className = "w-reel is-rolling"; reel.setAttribute("aria-live", "off");
      let i = 0;
      const spin = REDUCED ? 0 : setInterval(()=>{ reel.textContent = names[i++ % names.length]; }, 80);
      const wait = new Promise((r)=> setTimeout(r, REDUCED ? 0 : 1300));
      let res;
      try{ [res] = await Promise.all([sb.rpc("wish_draw", { p_group_id: W.gid, p_what: what, p_weighted: weigh.checked, p_skip: what === "member" ? null : last }), wait]); }catch(e){ res = { error: e }; }
      clearInterval(spin);
      busy = false; go.disabled = false;
      const id = res && !res.error && res.data && res.data.id;
      if(id && what !== "member" && !list.some((w)=> w.id === id)){ await load(); }   // 別人剛加的
      const hit = id && (what === "member" ? person(id) : W.d.wishes.find((w)=> w.id === id));
      reel.setAttribute("aria-live", "polite");
      if(!hit){ reel.textContent = "?"; reel.className = "w-reel is-idle"; sub.textContent = T("wish.drawFailed"); go.textContent = T("wish.drawGo"); return; }
      last = id; reel.className = "w-reel is-hit"; reel.textContent = hit.name;
      sub.textContent = what === "member" ? T("wish.hitPerson") : hit.address || T("wish.nWant", { n: hit.wants.length });
      if(what !== "member") acts.replaceChildren(h("a", { class: "btn small", href: eventUrl(hit), text: T("events.add") }), h("a", { class: "btn secondary small", href: mapUrl(hit), target: "_blank", rel: "noopener noreferrer", text: T("wish.map") }));
      go.textContent = T("wish.again");
    }
    go.addEventListener("click", draw);
    const x = h("button", { type: "button", class: "p-duel-x", "aria-label": T("common.close") }, ico("x"));
    const dlg = h("dialog", { class: "p-duel w-dlg", "aria-labelledby": "wDrawT" }, h("h2", { id: "wDrawT", class: "w-dlg-t", text: T("wish.drawTitle") }), x, seg, h("div", { class: "w-stage" }, reel, sub), acts, weighBox, go, h("p", { class: "w-note", text: T("wish.drawNote") }));
    x.addEventListener("click", ()=> dlg.close());
    dlg.addEventListener("close", ()=>{ dlg.remove(); load(); });
    document.body.append(dlg);
    idle();
    dlg.showModal();
    go.focus();
  }

  document.addEventListener("splitbill-lang-changed", ()=>{ if(W.d) render(); });
  document.addEventListener("visibilitychange", ()=>{ if(document.visibilityState === "visible" && W.d && !document.querySelector("dialog[open]")) load(); });
  start().catch(()=> fail("group.loadFailed"));
})();
