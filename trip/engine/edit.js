/* ============================================================
   edit.js — the trip editor, loaded by cloud.js when a signed-in visitor
   presses 編輯 on a day (or on the flights, contacts or packing page; 行程設定
   holds the name, dates and weather cities). Only members of the trip's group can save
   (checked again by the database). Every change is saved on its own
   (save_trip, with the version it started from); 完成 reloads the page,
   which then shows the saved copy at once. Others editing the same trip show
   at the top (Realtime presence), and their saves load in (postgres_changes).
   Strings shown here go in with textContent or form values, never as HTML.
   ============================================================ */
(function(){
  const C = window.TRIP_CLOUD;
  const SUPABASE_JS = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0";
  const TAG_LABEL = { meal: "用餐", sight: "景點", shop: "購物", view: "風景", onsen: "溫泉", hotel: "住宿", fire: "花火" };
  const TYPE_LABEL = { activity: "行程", transit: "交通", section: "分段標題", note: "備註" };
  const clone = (o)=> JSON.parse(JSON.stringify(o));
  const pad = (n)=> String(n).padStart(2, "0");
  const plain = (s)=> s ? new DOMParser().parseFromString("<body>" + s, "text/html").body.textContent : "";
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) Object.entries(attrs).forEach(([k, v])=>{
      if(v == null || v === false) return;
      if(k === "text") el.textContent = v;
      else if(k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    kids.flat().forEach((k)=>{ if(k != null && k !== false) el.append(k); });
    return el;
  }
  const loadScript = (src)=> new Promise((ok, fail)=>{ const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });

  // view: a day number, or "flights", "contacts", "packing", "settings"
  let sb = null, rec = null, data = null, version = 0, dayIdx = 0, view = 0, uid = null;
  let dlg, timer = null, saving = false, again = false, everSaved = false, state = "saved", metaDirty = false;
  const PAGES = { flights: "航班", contacts: "住宿與聯絡", packing: "行李清單", settings: "行程設定" };
  const LISTS = ["FLIGHTS", "CONTACTS", "LODGING", "PACKING", "WEATHER_CITIES"];

  async function client(){
    if(sb) return sb;
    if(!window.supabase) await loadScript(SUPABASE_JS);
    sb = window.supabase.createClient(C.url, C.key);
    return sb;
  }
  const hasDays = (d)=> d && Array.isArray(d.days) && d.days.length > 0;
  async function fetchLatest(){
    const { data: rows, error } = await sb.rpc("get_trip", { p_slug: C.slug });
    if(error) throw error;
    return rows && rows[0];
  }
  // what the page itself holds for the other pages (data.js's, unless the cloud copy already had them)
  const pageLists = ()=>({
    FLIGHTS: typeof FLIGHTS !== "undefined" ? FLIGHTS : [], CONTACTS: typeof CONTACTS !== "undefined" ? CONTACTS : [],
    LODGING: typeof LODGING !== "undefined" ? LODGING : [], PACKING: typeof PACKING !== "undefined" ? PACKING : [],
    WEATHER_CITIES: typeof WEATHER_CITIES !== "undefined" ? WEATHER_CITIES : []
  });
  const g = (name)=> clone(pageLists()[name] || []);
  // the trip as written in data.js (the page itself may already show the cloud copy)
  async function originalData(){
    try{
      const src = await (await fetch("data.js", { cache: "no-cache" })).text();
      const make = new Function("T", "A", "N", "S", src + "\n;return { days, INFO, COORDS, " +
        LISTS.map((k)=> `${k}: typeof ${k} !== "undefined" ? ${k} : []`).join(", ") + " };");
      return clone(make(T, A, N, S));
    }catch(e){ return Object.assign({ days: clone(days), INFO: clone(INFO), COORDS: clone(COORDS) }, ...LISTS.map((k)=> ({ [k]: g(k) }))); }
  }
  async function useRecord(r){
    rec = r;
    version = r.version;
    data = hasDays(r.data) ? clone(r.data) : await originalData();
    // contacts are kept apart in the cloud (members only), so they can be there before any day was saved
    if(!hasDays(r.data) && r.data && Array.isArray(r.data.CONTACTS)) data.CONTACTS = clone(r.data.CONTACTS);
    if(!data.INFO || typeof data.INFO !== "object") data.INFO = {};
    if(!data.COORDS || typeof data.COORDS !== "object") data.COORDS = {};
    LISTS.forEach((k)=>{ if(!Array.isArray(data[k])) data[k] = g(k); });
    dayIdx = Math.max(0, Math.min(dayIdx, data.days.length - 1));
  }

  async function open(target){
    if(typeof target === "number"){ dayIdx = target; view = target; } else view = PAGES[target] ? target : 0;
    try{ await client(); }catch(e){ pageToast("編輯工具載入失敗，請檢查網路"); return; }
    const { data: { session } } = await sb.auth.getSession();
    if(!session){ askSignIn(); return; }
    uid = session.user.id;
    let r;
    try{ r = await fetchLatest(); }catch(e){ pageToast("讀不到雲端行程，請稍後再試"); return; }
    if(!r){ pageToast("這個行程還沒放上雲端"); return; }
    if(!r.can_edit){ pageToast("你不在這個行程的群組裡，只能看不能改"); return; }
    await useRecord(r);
    if(typeof view === "number") view = dayIdx;
    build();
    render();
    setState("saved");
    document.documentElement.classList.add("te-editing");
    dlg.show();
    toTop();
    listen(r.my_name);
  }
  function pageToast(msg){ if(typeof showToast === "function") showToast(msg); else alert(msg); }
  const hashFor = (v)=> typeof v === "number" ? "#day-" + v : (v === "settings" ? "#day-0" : "#" + v);
  function askSignIn(){
    const back = "../trip/" + location.pathname.split("/trip/")[1] + location.search + hashFor(view);
    const d = h("dialog", { class: "te-ask" },
      h("p", { class: "te-ask-t", text: "登入後才能編輯" }),
      h("p", { class: "te-ask-d", text: "用群組帳號（跟 Splitbill 同一個）登入，登入後會回到這一頁。" }),
      h("div", { class: "te-ask-b" },
        h("button", { type: "button", class: "te-btn", text: "取消", onclick: ()=>{ d.close(); d.remove(); } }),
        h("button", { type: "button", class: "te-btn primary", text: "去登入", onclick: ()=>{
          try{ localStorage.setItem("splitbill-post-login-redirect", back); }catch(e){}
          location.href = "/group/index.html";
        } })));
    document.body.appendChild(d);
    d.addEventListener("close", ()=> d.remove());
    d.showModal();
  }

  /* ---------- saving ---------- */
  function setState(s, msg){
    state = s;
    if(!dlg) return;
    const el = dlg.querySelector(".te-status");
    el.dataset.s = s;
    el.textContent = msg || { saved: "已儲存", pending: "未儲存", saving: "儲存中…", error: "沒存到 · 重試" }[s];
    el.disabled = s !== "error";
  }
  function changed(){
    setState("pending");
    clearTimeout(timer);
    timer = setTimeout(save, 700);
  }
  async function save(){
    clearTimeout(timer); timer = null;
    if(saving){ again = true; return; }
    saving = true;
    setState("saving");
    const sent = clone(data);
    const { data: rows, error } = await sb.rpc("save_trip", { p_slug: C.slug, p_data: sent, p_version: version });
    if(!error && metaDirty){
      // the name and dates the group home shows
      const t = sent.TRIP || {};
      const meta = await sb.rpc("update_trip_meta", { p_slug: C.slug, p_title: t.title || rec.title, p_start: t.start || rec.start_date || null, p_end: t.end || rec.end_date || null });
      if(!meta.error) metaDirty = false;
    }
    saving = false;
    if(error){
      if(/version_conflict/.test(error.message || "")) return conflict();
      setState("error");
      toast(/not_member/.test(error.message || "") ? "你已經不在這個群組，不能再修改" : "沒存到，請檢查網路後按右上角重試");
      return;
    }
    const r = rows && rows[0];
    version = r.version;
    C.latest = version;   // the page's once-a-minute check shouldn't offer our own save
    everSaved = true;
    C.saveCache({ version, updated_at: r.updated_at, data: sent });
    if(again){ again = false; return save(); }
    if(!timer) setState("saved");
  }
  async function reloadLatest(){
    const r = await fetchLatest();
    await useRecord(r);
    if(typeof view === "number") view = dayIdx;
    closePanel();
    card.at = null; card.commit = null;
    render();
    setState("saved");
    return r;
  }
  async function conflict(){
    try{
      const r = await reloadLatest();
      toast((r.updated_by_name ? r.updated_by_name + " " : "有人") + "剛改了行程，已換成最新的內容。你最後一個修改沒存到，請再改一次。", 9000);
    }catch(e){ setState("error"); }
  }
  async function done(){
    commitOpen();
    if(timer || state === "error") await save();
    if(state === "error" && !confirm("還有修改沒存到，仍要關閉嗎？")) return;
    dlg.close();
    document.documentElement.classList.remove("te-editing");
    stopListening();
    if(everSaved){
      location.hash = hashFor(view);
      location.reload();
    }
  }

  /* ---------- others editing at the same time (Supabase Realtime) ---------- */
  let channel = null;
  function listen(myName){
    if(channel || !sb.channel) return;
    channel = sb.channel("trip-edit-" + C.slug, { config: { presence: { key: uid } } });
    channel.on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: "slug=eq." + C.slug }, (p)=>{
      const n = p.new || {};
      if(n.updated_by === uid || !(n.version > version)) return;
      const who = (n.updated_by_name || "有人") + " ";
      // a change of ours still waiting: its save meets the version check, which loads theirs
      if(timer || saving || !dlg.querySelector(".te-panel").hidden || card.at !== null){ toast(who + "剛更新了行程。你下一次儲存時會換成最新的內容。", 7000); return; }
      reloadLatest().then(()=> toast(who + "剛更新了行程，已換成最新的內容", 6000)).catch(()=>{});
    });
    channel.on("presence", { event: "sync" }, ()=>{
      const st = channel.presenceState();
      const names = Object.keys(st).filter((k)=> k !== uid).map((k)=> (st[k][0] && st[k][0].name) || "有人");
      const el = dlg.querySelector(".te-who");
      el.textContent = names.length ? names.slice(0, 3).join("、") + (names.length > 3 ? " 等 " + names.length + " 人" : "") + " 也在編輯" : "";
      el.hidden = !names.length;
    });
    channel.subscribe((s)=>{ if(s === "SUBSCRIBED") channel.track({ name: myName || "有人" }); });
  }
  function stopListening(){ if(channel){ sb.removeChannel(channel); channel = null; } }

  /* ---------- the sheet ---------- */
  function build(){
    if(dlg) return;
    dlg = h("dialog", { class: "te", "aria-label": "編輯行程" },
      h("div", { class: "te-top" },
        h("button", { type: "button", class: "te-btn primary te-done", text: "完成", onclick: done }),
        h("div", { class: "te-h" },
          h("button", { type: "button", class: "te-step", "data-step": "-1", "aria-label": "前一天", text: "‹" }),
          h("b", { class: "te-dayname" }),
          h("button", { type: "button", class: "te-step", "data-step": "1", "aria-label": "後一天", text: "›" })),
        h("button", { type: "button", class: "te-status", onclick: ()=> save() }),
        h("p", { class: "te-who", hidden: true, role: "status" })),
      h("nav", { class: "te-views", "aria-label": "要編輯的頁面" }),
      h("div", { class: "te-scroll" }),
      h("div", { class: "te-panel", hidden: true }),
      h("div", { class: "te-toast", role: "status" }));
    const back = ()=>{ if(!dlg.querySelector(".te-panel").hidden) closePanel(); else if(card.at !== null) closeItem(); else done(); };
    dlg.addEventListener("cancel", (e)=>{ e.preventDefault(); back(); });
    document.addEventListener("keydown", (e)=>{
      if(e.key !== "Escape" || !dlg.open || document.querySelector("dialog.te-ask[open]")) return;
      if(tpOpen){ e.preventDefault(); tpClose(true); return; }
      e.preventDefault(); back();
    });
    dlg.querySelectorAll(".te-step").forEach((b)=> b.addEventListener("click", ()=>{
      const n = dayIdx + Number(b.dataset.step);
      if(n < 0 || n >= data.days.length) return;
      commitOpen();
      dayIdx = view = n; render();
      toTop();
    }));
    document.body.appendChild(dlg);
  }
  let toastTimer;
  function toast(msg, ms, undo){
    const el = dlg.querySelector(".te-toast");
    el.replaceChildren(h("span", { text: msg }));
    if(undo) el.append(h("button", { type: "button", text: "復原", onclick: ()=>{ undo(); el.classList.remove("show"); } }));
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=> el.classList.remove("show"), ms || 5000);
  }

  /* text that may hold bold words and links: edited as it looks (no tags), with 粗體 / 連結 / 移除連結.
     The value (cleaned HTML, the same rules as cloud.js) sits in a hidden input named like the field,
     so forms read it as before. opts.single: one line (Enter is handled by the caller); opts.pack: links get class pack-link. */
  const safeLink = (u)=>{ const v = String(u || "").trim(); if(!v) return ""; const w = /^[a-z]+:/i.test(v) ? v : "https://" + v; return /^(https?:\/\/|mailto:|tel:)/i.test(w) ? w : ""; };
  // one listener for all of them: show 移除連結 only while the caret is inside a link
  document.addEventListener("selectionchange", ()=>{ const ed = document.activeElement; if(ed && ed.teCaret) ed.teCaret(); });
  function richInput(id, name, value, opts = {}){
    const hidden = h("input", { type: "hidden", name });
    hidden.value = value || "";
    const ed = h("div", { class: "te-rich" + (opts.single ? " single" : ""), id, contenteditable: "true", role: "textbox", "aria-multiline": opts.single ? "false" : "true",
      "aria-label": opts.label || null, "data-placeholder": opts.placeholder || "", spellcheck: "false" });
    ed.innerHTML = C.cleanHtml(value || "");   // cleaned: only b/strong/i/em/u/s/small/br/a[http] stay
    const sync = ()=>{
      let html = ed.innerHTML.replace(/<div>/gi, "<br>").replace(/<\/div>/gi, "").replace(/<p>/gi, "").replace(/<\/p>/gi, "<br>");
      html = C.cleanHtml(html).replace(/^(\s|<br>)+|(\s|<br>)+$/g, "").replace(/&nbsp;/g, " ");
      if(!ed.textContent.trim()) html = "";
      ed.classList.toggle("empty", !html);
      if(hidden.value === html) return;
      hidden.value = html;
      hidden.dispatchEvent(new Event("input", { bubbles: true }));
      if(opts.onChange) opts.onChange(html);
    };
    ed.classList.toggle("empty", !hidden.value);
    ed.addEventListener("input", sync);
    ed.addEventListener("paste", (e)=>{
      e.preventDefault();
      const t = (e.clipboardData || window.clipboardData).getData("text/plain") || "";
      document.execCommand("insertText", false, opts.single ? t.replace(/\s*\n\s*/g, " ") : t);
    });
    ed.addEventListener("keydown", (e)=>{
      if(e.key !== "Enter" || e.isComposing) return;
      e.preventDefault();
      if(opts.single){ if(opts.onEnter) opts.onEnter(); return; }
      document.execCommand("insertLineBreak") || document.execCommand("insertHTML", false, "<br><br>");
    });
    // the link being edited, if the caret is inside one
    const linkAt = ()=>{
      const sel = getSelection();
      if(!sel.rangeCount || !ed.contains(sel.anchorNode)) return null;
      let n = sel.anchorNode; while(n && n !== ed){ if(n.nodeName === "A") return n; n = n.parentNode; }
      return null;
    };
    let saved = null;
    const keep = ()=>{ const sel = getSelection(); saved = sel.rangeCount && ed.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null; };
    const row = h("div", { class: "te-link-row", hidden: true });
    const tb = h("div", { class: "te-rich-tools", role: "toolbar", "aria-label": "文字格式" });
    const tool = (text, label, fn)=>{ const b = h("button", { type: "button", class: "te-tool", "aria-label": label, title: label, text }); b.addEventListener("mousedown", (e)=> e.preventDefault()); b.addEventListener("click", fn); return b; };
    const unlinkBtn = tool("移除連結", "移除連結", ()=>{ const a = linkAt(); if(!a) return; a.replaceWith(...a.childNodes); sync(); unlinkBtn.hidden = true; });
    unlinkBtn.hidden = true;
    tb.append(
      tool("B", "粗體", ()=>{ ed.focus(); document.execCommand("bold"); sync(); }),
      tool("🔗 連結", "加上連結", ()=>{
        keep();
        const a = linkAt();
        const sel = saved ? saved.toString() : "";
        const textIn = h("input", { type: "text", placeholder: "連結文字", "aria-label": "連結文字", autocomplete: "off" });
        const urlIn = h("input", { type: "url", placeholder: "https://…", "aria-label": "網址", autocomplete: "off", inputmode: "url" });
        textIn.value = a ? a.textContent : sel; urlIn.value = a ? a.getAttribute("href") : "";
        const done = ()=>{
          const url = safeLink(urlIn.value);
          if(!url){ urlIn.focus(); urlIn.setCustomValidity("請填 http 開頭的網址"); urlIn.reportValidity(); return; }
          const label = textIn.value.trim() || url.replace(/^https?:\/\//, "").replace(/\/$/, "");
          if(a){ a.setAttribute("href", url); a.textContent = label; }
          else {
            const link = document.createElement("a");
            link.href = url; link.textContent = label;
            if(opts.pack) link.className = "pack-link";
            if(saved){ saved.deleteContents(); saved.insertNode(link); } else { ed.append(" ", link); }
          }
          row.hidden = true; sync(); ed.focus();
        };
        urlIn.addEventListener("input", ()=> urlIn.setCustomValidity(""));
        [textIn, urlIn].forEach((x)=> x.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); done(); } if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); row.hidden = true; ed.focus(); } }));
        row.replaceChildren(textIn, urlIn,
          h("button", { type: "button", class: "te-btn small primary", text: a ? "更新" : "加上", onclick: done }),
          h("button", { type: "button", class: "te-btn small", text: "取消", onclick: ()=>{ row.hidden = true; ed.focus(); } }));
        row.hidden = false;
        (textIn.value ? urlIn : textIn).focus();
      }),
      unlinkBtn);
    ed.teCaret = ()=>{ unlinkBtn.hidden = !linkAt(); };
    // links can't be followed while editing; a tap puts the caret in them instead
    ed.addEventListener("click", (e)=>{ if(e.target.closest("a")) e.preventDefault(); });
    // 工具列在輸入時才出現；離開時晚一點才收，免得按旁邊的按鈕時版面先跳、按到別的地方
    const wrap = h("div", { class: "te-rich-wrap" + (opts.single ? " single" : "") }, ed, tb, row, hidden);
    let hideT = 0;
    wrap.addEventListener("focusin", ()=>{ clearTimeout(hideT); wrap.classList.add("is-active"); });
    wrap.addEventListener("focusout", ()=>{ clearTimeout(hideT); hideT = setTimeout(()=>{ if(!wrap.contains(document.activeElement)) wrap.classList.remove("is-active"); }, 600); });
    return wrap;
  }

  function field(label, name, value, opts = {}){
    const id = "te-f-" + name + "-" + Math.random().toString(36).slice(2, 7);
    let input;
    if(opts.options){
      input = pickSelect(h("select", { id: id + "-n", name },
        opts.options.map(([v, l])=> h("option", { value: v, selected: v === value, text: l }))), id, label);
    } else if(opts.rich){
      input = richInput(id, name, value, opts);
    } else if(opts.area){
      input = h("textarea", { id, name, rows: opts.rows || 3, placeholder: opts.placeholder || "" });
      input.value = value || "";
    } else {
      input = h("input", { id, name, type: opts.type || "text", placeholder: opts.placeholder || "", inputmode: opts.inputmode, autocomplete: "off" });
      input.value = value == null ? "" : value;
      if(opts.type === "date" || opts.type === "time"){ input.id = id + "-n"; input = pickWhen(input, id, label, opts.type); }
    }
    const lab = opts.rich ? h("label", { id: id + "-l", text: label, onclick: ()=> document.getElementById(id)?.focus() }) : h("label", { for: id, text: label });
    if(opts.rich) input.querySelector(".te-rich").setAttribute("aria-labelledby", id + "-l");
    return h("div", { class: "te-field" + (opts.wide ? " wide" : "") },
      lab, input,
      opts.hint ? h("p", { class: "te-hint", text: opts.hint }) : null);
  }

  // ---------- 下拉選單、日期、時間：自己畫的樣子，不用瀏覽器原生的 ----------
  // 原生的 select／input 還留在表單裡（藏起來）負責存值；按鈕和彈出的清單、日曆只是外觀。
  // 選好就寫回原生欄位、發 input／change 事件，原本讀值和存檔的程式都不用改。
  // 窄螢幕從下方滑出；寬螢幕貼在按鈕下面（下面放不下就放上面）。都放在編輯器的 dialog 裡（才會在最上層）。
  const WEEKDAY = "日一二三四五六";
  const tpPad = (n)=> String(n).padStart(2, "0");
  const tpIso = (d)=> d.getFullYear() + "-" + tpPad(d.getMonth() + 1) + "-" + tpPad(d.getDate());
  const tpParse = (s)=>{ const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
  const tpDateText = (s)=>{ const d = tpParse(s); return d ? d.getFullYear() + "/" + tpPad(d.getMonth() + 1) + "/" + tpPad(d.getDate()) + "（" + WEEKDAY[d.getDay()] + "）" : ""; };
  const tpLong = (d)=> d.getFullYear() + " 年 " + (d.getMonth() + 1) + " 月 " + d.getDate() + " 日 星期" + WEEKDAY[d.getDay()];
  function tpSet(native, v){
    if(native.value === v) return;
    native.value = v;
    native.dispatchEvent(new Event("input", { bubbles: true }));
    native.dispatchEvent(new Event("change", { bubbles: true }));
  }
  let tpOpen = null;
  function tpClose(refocus){
    if(!tpOpen) return;
    const o = tpOpen; tpOpen = null;
    o.pop.remove();
    if(o.scrim) o.scrim.remove();
    document.removeEventListener("pointerdown", o.outside, true);
    window.removeEventListener("resize", o.away);
    if(o.scroller) o.scroller.removeEventListener("scroll", o.away);
    o.btn.setAttribute("aria-expanded", "false");
    if(refocus) o.btn.focus({ preventScroll: true });
  }
  function tpShow(btn, pop, title){
    tpClose(false);
    const host = btn.closest("dialog") || document.body;
    const sheet = matchMedia("(max-width: 599px)").matches;
    let scrim = null;
    if(sheet){
      scrim = h("div", { class: "tp-scrim" });
      pop.classList.add("is-sheet");
      pop.prepend(h("div", { class: "tp-sheet-head" }, h("span", { class: "tp-grab", "aria-hidden": "true" }), h("p", { class: "tp-sheet-t", text: title })));
      host.append(scrim);
    }
    host.append(pop);
    if(!sheet){
      const r = btn.getBoundingClientRect(), ph = pop.offsetHeight, pw = Math.max(r.width, pop.offsetWidth);
      const below = innerHeight - r.bottom - 8 >= ph || r.top < ph + 8;
      pop.style.minWidth = r.width + "px";
      pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pw - 8)) + "px";
      pop.style.top = Math.max(8, below ? r.bottom + 6 : r.top - ph - 6) + "px";
    }
    const outside = (e)=>{ if(!pop.contains(e.target) && !btn.contains(e.target)) tpClose(e.target === scrim); };
    const away = ()=> tpClose(false);
    const scroller = sheet ? null : btn.closest(".te-scroll, .te-panel");
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("resize", away);
    if(scroller) scroller.addEventListener("scroll", away, { passive: true });
    pop.addEventListener("keydown", (e)=>{
      if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); tpClose(true); return; }
      if(e.key !== "Tab" || pop.classList.contains("tp-pop-list")) return;
      // 日曆、時間：Tab 在裡面繞，不跑出去
      const f = [...pop.querySelectorAll("button, [tabindex='0']")].filter((x)=> !x.disabled && x.offsetParent !== null);
      if(!f.length) return;
      const i = f.indexOf(document.activeElement);
      if(e.shiftKey && i <= 0){ e.preventDefault(); f[f.length - 1].focus(); }
      else if(!e.shiftKey && i === f.length - 1){ e.preventDefault(); f[0].focus(); }
    });
    btn.setAttribute("aria-expanded", "true");
    tpOpen = { pop, scrim, btn, outside, away, scroller };
  }
  // 清單（role=listbox）：上下鍵移動、Enter 選、打字跳到那個字開頭的選項、Tab 關掉往下走
  function tpListKeys(list, pick, e){
    const items = [...list.querySelectorAll(".tp-opt")];
    let i = items.indexOf(document.activeElement);
    if(e.key === "ArrowDown") i = Math.min(items.length - 1, i + 1);
    else if(e.key === "ArrowUp") i = Math.max(0, i - 1);
    else if(e.key === "Home") i = 0;
    else if(e.key === "End") i = items.length - 1;
    else if(e.key === "Enter" || e.key === " "){ e.preventDefault(); if(i >= 0) pick(items[i]); return; }
    else if(e.key.length === 1 && !e.ctrlKey && !e.metaKey){
      const k = e.key.toLowerCase();
      const n = items.findIndex((x, j)=> j > i && x.textContent.trim().toLowerCase().startsWith(k));
      const m = n >= 0 ? n : items.findIndex((x)=> x.textContent.trim().toLowerCase().startsWith(k));
      if(m < 0) return;
      i = m;
    } else return;
    e.preventDefault();
    if(items[i]){ items[i].focus({ preventScroll: true }); items[i].scrollIntoView({ block: "nearest" }); }
  }
  function tpHide(native){
    native.classList.add("tp-native");
    native.tabIndex = -1;
    native.setAttribute("aria-hidden", "true");
  }
  function pickSelect(native, id, label){
    tpHide(native);
    const val = h("span", { class: "tp-val" });
    const btn = h("button", { type: "button", id, class: "tp-btn tp-sel", "aria-haspopup": "listbox", "aria-expanded": "false" },
      val, h("span", { class: "tp-chev", "aria-hidden": "true" }));
    const paint = ()=>{
      const o = native.selectedOptions[0];
      val.textContent = o ? o.textContent : "請選擇";
      btn.setAttribute("aria-label", label + "：" + val.textContent);
    };
    paint();
    native.addEventListener("change", paint);
    const open = ()=>{
      const list = h("div", { class: "tp-list", role: "listbox", "aria-label": label },
        [...native.options].map((o, i)=> h("div", { class: "tp-opt", role: "option", tabindex: "-1", "aria-selected": o.selected ? "true" : "false", "data-i": i, text: o.textContent })));
      const pick = (el)=>{
        const i = Number(el.dataset.i);
        if(native.selectedIndex !== i){ native.selectedIndex = i; native.dispatchEvent(new Event("input", { bubbles: true })); native.dispatchEvent(new Event("change", { bubbles: true })); }
        tpClose(true);
      };
      list.addEventListener("click", (e)=>{ const o = e.target.closest(".tp-opt"); if(o) pick(o); });
      list.addEventListener("keydown", (e)=>{ if(e.key === "Tab"){ tpClose(true); return; } tpListKeys(list, pick, e); });
      tpShow(btn, h("div", { class: "tp-pop tp-pop-list" }, list), label);
      const cur = list.children[Math.max(0, native.selectedIndex)];
      if(cur){ cur.focus({ preventScroll: true }); cur.scrollIntoView({ block: "nearest" }); }
    };
    btn.addEventListener("click", ()=>{ if(tpOpen && tpOpen.btn === btn) tpClose(true); else open(); });
    btn.addEventListener("keydown", (e)=>{ if(e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); open(); } });
    return h("div", { class: "tp-wrap" }, native, btn);
  }
  function pickWhen(native, id, label, kind){
    tpHide(native);
    const val = h("span", { class: "tp-val" });
    const btn = h("button", { type: "button", id, class: "tp-btn tp-when", "aria-haspopup": "dialog", "aria-expanded": "false" },
      h("span", { class: "tp-ico " + (kind === "time" ? "is-time" : "is-date"), "aria-hidden": "true" }), val);
    const paint = ()=>{
      const v = native.value;
      val.textContent = v ? (kind === "time" ? v : tpDateText(v) || v) : (kind === "time" ? "選時間" : "選日期");
      btn.classList.toggle("is-empty", !v);
      btn.setAttribute("aria-label", label + "：" + val.textContent);
    };
    paint();
    native.addEventListener("input", paint);
    native.addEventListener("change", paint);
    // 同一張卡片裡另一個日期（出發日／回程日）：沒填時從那個月開始，日曆上標出這段期間
    const pairOf = ()=> [...(btn.closest(".te-card, form") || document).querySelectorAll('input.tp-native[type="date"]')].find((x)=> x !== native && x.value);
    const openCal = ()=>{
      const body = h("div", { class: "tp-body" });
      const pop = h("div", { class: "tp-pop tp-cal", role: "dialog", "aria-label": label }, body);
      const today = tpIso(new Date());
      const draw = (focusIso)=>{
        const f = tpParse(focusIso) || new Date();
        const y = f.getFullYear(), m = f.getMonth();
        const sel = native.value, pair = pairOf(), pv = pair ? pair.value : "";
        const lo = sel && pv ? (sel < pv ? sel : pv) : "", hi = sel && pv ? (sel < pv ? pv : sel) : "";
        const first = new Date(y, m, 1);
        const days = [];
        for(let i = 0; i < 42; i++){
          const d = new Date(y, m, 1 - first.getDay() + i), iso = tpIso(d);
          const cls = ["tp-day"];
          if(d.getMonth() !== m) cls.push("is-out");
          if(iso === today) cls.push("is-today");
          if(lo && iso > lo && iso < hi) cls.push("is-range");
          if(iso === pv) cls.push("is-pair");
          if(iso === sel) cls.push("is-sel");
          days.push(h("button", { type: "button", class: cls.join(" "), "data-iso": iso, tabindex: iso === tpIso(f) ? "0" : "-1",
            "aria-label": tpLong(d) + (iso === today ? "（今天）" : ""), "aria-pressed": iso === sel ? "true" : "false", text: String(d.getDate()) }));
        }
        const step = (n)=>{ const d = new Date(y, m + n, 1); draw(tpIso(new Date(d.getFullYear(), d.getMonth(), Math.min(f.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())))); };
        body.replaceChildren(
          h("div", { class: "tp-cal-head" },
            h("button", { type: "button", class: "tp-nav", "aria-label": "上個月", text: "‹", onclick: ()=>{ step(-1); body.querySelector(".tp-nav").focus(); } }),
            h("p", { class: "tp-cal-t", "aria-live": "polite", text: y + " 年 " + (m + 1) + " 月" }),
            h("button", { type: "button", class: "tp-nav", "aria-label": "下個月", text: "›", onclick: ()=>{ step(1); body.querySelectorAll(".tp-nav")[1].focus(); } })),
          h("div", { class: "tp-wk", "aria-hidden": "true" }, [...WEEKDAY].map((w)=> h("span", { text: w }))),
          h("div", { class: "tp-grid" }, days),
          h("div", { class: "tp-foot" },
            h("button", { type: "button", class: "tp-link", text: "清除", onclick: ()=>{ tpSet(native, ""); tpClose(true); } }),
            h("button", { type: "button", class: "tp-link is-acc", text: "今天", onclick: ()=>{ tpSet(native, today); tpClose(true); } })));
      };
      body.addEventListener("click", (e)=>{ const d = e.target.closest(".tp-day"); if(d){ tpSet(native, d.dataset.iso); tpClose(true); } });
      body.addEventListener("keydown", (e)=>{
        const d = e.target.closest(".tp-day");
        if(!d) return;
        const cur = tpParse(d.dataset.iso);
        const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        let next = null;
        if(move) next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + move);
        else if(e.key === "PageUp" || e.key === "PageDown"){ const n = e.key === "PageUp" ? -1 : 1; const last = new Date(cur.getFullYear(), cur.getMonth() + n + 1, 0).getDate(); next = new Date(cur.getFullYear(), cur.getMonth() + n, Math.min(cur.getDate(), last)); }
        else if(e.key === "Home") next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() - cur.getDay());
        else if(e.key === "End") next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 6 - cur.getDay());
        if(!next) return;
        e.preventDefault();
        const iso = tpIso(next);
        let b = body.querySelector('.tp-day[data-iso="' + iso + '"]:not(.is-out)');
        if(!b){ draw(iso); b = body.querySelector('.tp-day[data-iso="' + iso + '"]:not(.is-out)'); }
        body.querySelectorAll(".tp-day").forEach((x)=>{ x.tabIndex = x === b ? 0 : -1; });
        if(b) b.focus();
      });
      const pair = pairOf();
      draw(native.value || (pair && pair.value) || today);
      tpShow(btn, pop, label);
      const first = body.querySelector(".tp-day.is-sel:not(.is-out)") || body.querySelector('.tp-day[tabindex="0"]');
      if(first) first.focus({ preventScroll: true });
    };
    const openTime = ()=>{
      const m0 = /^(\d\d):(\d\d)/.exec(native.value || "") || [null, "08", "00"];
      let hh = m0[1], mm = m0[2];
      const mins = []; for(let i = 0; i < 60; i += 5) mins.push(tpPad(i));
      if(!mins.includes(mm)){ mins.push(mm); mins.sort(); }
      const now = h("p", { class: "tp-time-now", "aria-live": "polite" });
      const col = (title, vals, cur, key)=> h("div", { class: "tp-colwrap" }, h("p", { class: "tp-col-t", text: title }),
        h("div", { class: "tp-col tp-list", role: "listbox", "aria-label": title, "data-k": key },
          vals.map((v)=> h("div", { class: "tp-opt", role: "option", tabindex: "-1", "aria-selected": v === cur ? "true" : "false", "data-v": v, text: v }))));
      const hours = []; for(let i = 0; i < 24; i++) hours.push(tpPad(i));
      const body = h("div", { class: "tp-body" }, now, h("div", { class: "tp-cols" }, col("時", hours, hh, "h"), col("分", mins, mm, "m")),
        h("div", { class: "tp-foot" },
          h("button", { type: "button", class: "tp-link", text: "取消", onclick: ()=> tpClose(true) }),
          h("button", { type: "button", class: "tp-link is-acc", text: "好了", onclick: ()=>{ tpSet(native, hh + ":" + mm); tpClose(true); } })));
      const paintNow = ()=>{ now.textContent = hh + ":" + mm; };
      paintNow();
      const pick = (el)=>{
        const list = el.closest(".tp-col");
        list.querySelectorAll(".tp-opt").forEach((x)=> x.setAttribute("aria-selected", x === el ? "true" : "false"));
        if(list.dataset.k === "h"){ hh = el.dataset.v; paintNow(); const mc = body.querySelector('.tp-col[data-k="m"] [aria-selected="true"]'); if(mc) mc.focus(); }
        else { mm = el.dataset.v; tpSet(native, hh + ":" + mm); tpClose(true); }
      };
      body.addEventListener("click", (e)=>{ const o = e.target.closest(".tp-opt"); if(o) pick(o); });
      body.querySelectorAll(".tp-col").forEach((list)=> list.addEventListener("keydown", (e)=>{ if(e.key !== "Tab") tpListKeys(list, pick, e); }));
      tpShow(btn, h("div", { class: "tp-pop tp-time", role: "dialog", "aria-label": label }, body), label);
      body.querySelectorAll(".tp-col").forEach((list)=>{ const s = list.querySelector('[aria-selected="true"]'); if(s) list.scrollTop += s.getBoundingClientRect().top - list.getBoundingClientRect().top - (list.clientHeight - s.offsetHeight) / 2; });
      const hs = body.querySelector('.tp-col[data-k="h"] [aria-selected="true"]');
      if(hs) hs.focus({ preventScroll: true });
    };
    btn.addEventListener("click", ()=>{ if(tpOpen && tpOpen.btn === btn) tpClose(true); else if(kind === "time") openTime(); else openCal(); });
    btn.addEventListener("keydown", (e)=>{ if(e.key === "ArrowDown"){ e.preventDefault(); btn.click(); } });
    return h("div", { class: "tp-wrap" }, native, btn);
  }

  // 表單分成幾個小區塊（出發、到達、地點…），每塊一個小標，看起來比較有條理
  function group(title, ...kids){
    return h("fieldset", { class: "te-group" }, h("legend", { class: "te-group-t", text: title }), ...kids.filter(Boolean));
  }

  function render(){
    const nav = dlg.querySelector(".te-views");
    const views = [["days", "每日行程"]].concat(Object.entries(PAGES));
    nav.replaceChildren(...views.map(([k, l])=> h("button", { type: "button", class: "te-view", "aria-current": (k === "days" ? typeof view === "number" : view === k) ? "page" : null,
      text: l, onclick: ()=>{ closePanel(); commitOpen(); view = k === "days" ? dayIdx : k; render(); toTop(); } })));
    const isDay = typeof view === "number";
    dlg.querySelectorAll(".te-step").forEach((b)=>{ b.hidden = !isDay; });
    if(!isDay){
      dlg.querySelector(".te-dayname").textContent = PAGES[view];
      dlg.querySelector(".te-scroll").replaceChildren(...({ flights: flightsView, contacts: contactsView, packing: packingView, settings: settingsView })[view]());
      return;
    }
    renderDay();
  }
  let dayInfoOpen = false;   // 打開過就保持打開（換天、存檔重畫時不要一直收起來）
  function renderDay(){
    const day = data.days[dayIdx];
    dlg.querySelector(".te-dayname").textContent = "DAY " + pad(dayIdx + 1);
    dlg.querySelector('[data-step="-1"]').disabled = dayIdx <= 0;
    dlg.querySelector('[data-step="1"]').disabled = dayIdx >= data.days.length - 1;
    const info = h("section", { class: "te-card te-dayinfo" },
      field("日期", "date", day.date, { placeholder: "8/18（二）" }),
      field("標題", "theme", day.theme, { placeholder: "福岡市區" }),
      field("路線", "route", day.route, { placeholder: "博多 → 天神", wide: true }),
      field("住宿", "hotel", day.hotel, { placeholder: "飯店名稱", wide: true }));
    // 手機上四個欄位會佔滿第一個畫面：平常收成一行摘要，點開才改；新的一天（沒日期或還是「待安排」）直接打開
    const sumT = h("span", { class: "te-di-t" }), sumD = h("span", { class: "te-di-d" });
    const paint = ()=>{
      sumT.textContent = [day.date, day.theme].filter(Boolean).join(" · ") || "這一天的資訊";
      sumD.textContent = [day.route, day.hotel && "住 " + day.hotel].filter(Boolean).join("　") || "日期、標題、路線、住宿";
    };
    paint();
    const infoBox = h("details", { class: "te-card te-di" },
      h("summary", {}, h("span", { class: "te-di-s" }, sumT, sumD), h("span", { class: "te-di-more", text: "修改" })),
      info);
    if(!day.date || !day.theme || day.theme === "待安排" || dayInfoOpen) infoBox.open = true;
    infoBox.addEventListener("toggle", ()=>{ dayInfoOpen = infoBox.open; });
    info.addEventListener("input", (e)=>{
      if(!e.target.name) return;
      day[e.target.name] = e.target.value;
      paint();
      changed();
    });
    const list = h("ol", { class: "te-list" });
    const insAt = card.at === "new" && card.fresh ? Math.min(card.insertAt ?? day.items.length, day.items.length) : -1;
    day.items.forEach((it, i)=>{ if(i === insAt) list.append(rowFor(card.fresh, -1)); list.append(rowFor(it, i)); });
    if(insAt >= 0 && insAt >= day.items.length) list.append(rowFor(card.fresh, -1));
    else if(insAt < 0 && !day.items.length) list.append(h("li", { class: "te-empty", text: "這一天還沒有行程。先新增一個分段（例如「上午：市區」），再把行程和交通加進去。" }));
    if(card.at !== "new") addSegButtons(list);
    markSegments(list);
    // 先有分段，再有行程和交通：最下面只放「新增分段」；行程、交通、備註從每一段底部加
    const add = h("div", { class: "te-add te-add-seg" },
      h("button", { type: "button", class: "te-chip te-new-seg", onclick: ()=> addItem("section") }, "＋ 新增分段"));
    const ops = h("section", { class: "te-ops" },
      h("p", { class: "te-sub", text: "這一天" }),
      h("div", { class: "te-ops-b" },
        h("button", { type: "button", class: "te-btn", text: "前面加一天", onclick: ()=> addDay(0) }),
        h("button", { type: "button", class: "te-btn", text: "後面加一天", onclick: ()=> addDay(1) }),
        h("button", { type: "button", class: "te-btn", text: "往前移", disabled: dayIdx <= 0, onclick: ()=> moveDay(-1) }),
        h("button", { type: "button", class: "te-btn", text: "往後移", disabled: dayIdx >= data.days.length - 1, onclick: ()=> moveDay(1) }),
        h("button", { type: "button", class: "te-btn danger", text: "刪除這一天", onclick: (e)=> deleteDay(e.currentTarget) })),
      h("button", { type: "button", class: "te-btn te-hist", text: "修改紀錄", onclick: openHistory }));
    dlg.querySelector(".te-scroll").replaceChildren(infoBox, h("p", { class: "te-sub", text: "行程" }), list, add, ops);
  }

  // 每一段的最後放一排「＋ 行程／交通／備註」，加的東西就在這一段的最後面
  function addSegButtons(list){
    const rows = [...list.children].filter((li)=> li.classList.contains("te-row"));
    const groups = [];
    rows.forEach((li)=>{ if(li.classList.contains("t-section") || !groups.length) groups.push([]); groups[groups.length - 1].push(li); });
    groups.forEach((g)=>{
      const last = g[g.length - 1], at = Number(last.dataset.i) + 1;
      const isSeg = g[0].classList.contains("t-section");
      const bar = h("li", { class: "te-seg-add" },
        h("span", { class: "te-seg-add-k", text: isSeg ? "加到這一段" : "加在這裡" }),
        ["activity", "transit", "note"].map((t)=> h("button", { type: "button", class: "te-chip", onclick: ()=> addItem(t, at) }, "＋ " + TYPE_LABEL[t])));
      last.after(bar);
    });
  }

  // 分段：分段標題和它後面的行程（到下一個分段標題之前）畫成同一塊底板，編輯時一眼看出是哪一大段
  function markSegments(list){
    const rows = [...list.children].filter((li)=> li.classList.contains("te-row") || li.classList.contains("te-seg-add"));
    let inSeg = false, seg = -1;
    rows.forEach((li, k)=>{
      li.classList.remove("seg-head", "in-seg", "seg-end");
      if(li.classList.contains("t-section")){ inSeg = true; seg++; li.classList.add("seg-head"); }
      if(inSeg) li.dataset.seg = String(seg % 5); else delete li.dataset.seg;
      if(inSeg && !li.classList.contains("t-section")) li.classList.add("in-seg");
      const next = rows[k + 1];
      if(inSeg && (!next || next.classList.contains("t-section"))) li.classList.add("seg-end");
    });
  }

  function summary(it){
    if(it.type === "activity"){
      const missing = it.map && !data.COORDS[it.map];
      return [h("span", { class: "te-r-k" }, it.time ? h("b", { text: it.time }) : null, (TAG_LABEL[it.tag] || "行程") + (missing ? " · 地圖沒有位置" : "")),
        h("span", { class: "te-r-t", text: plain(it.text) || "（還沒有名稱）" })];
    }
    if(it.type === "transit"){
      const m = (typeof MODE !== "undefined" && MODE[it.mode]) ? MODE[it.mode].label : "交通";
      return [h("span", { class: "te-r-k", text: [m, plain(it.line), plain(it.price)].filter(Boolean).join(" · ") }),
        h("span", { class: "te-r-t", text: `${plain(it.from) || "？"} ${it.ft || ""} → ${plain(it.to) || "？"} ${it.tt || ""}`.replace(/\s+/g, " ").trim() })];
    }
    if(it.type === "section") return [h("span", { class: "te-r-k", text: TYPE_LABEL.section }), h("span", { class: "te-r-t strong", text: plain(it.label) || "（空白）" })];
    return [h("span", { class: "te-r-k", text: "備註" }), h("span", { class: "te-r-t", text: plain(it.text) || "（空白）" })];
  }
  // 一筆行程＝一張卡片：點卡片就在原地展開成表單，再點一次（或點別張）就收起來並套用修改；
  // 左邊的把手拖曳可以排序。新增的那一筆先出現在清單最後面、已經展開。
  function rowFor(it, i){
    const isNew = i < 0, isOpen = isNew ? card.at === "new" : card.at === i;
    const grip = h("button", { type: "button", class: "te-grip", "aria-label": "拖曳排序", disabled: isNew || null },
      h("span", { "aria-hidden": "true", text: "⋮⋮" }));
    const head = h("button", { type: "button", class: "te-r-body", "aria-expanded": String(isOpen), onclick: ()=> isOpen ? closeItem() : openItem(i) },
      isNew ? [h("span", { class: "te-r-k", text: "新增" + TYPE_LABEL[it.type] }), h("span", { class: "te-r-t", text: "填好後按「完成」" })] : summary(it));
    const chev = h("button", { type: "button", class: "te-r-edit", "aria-label": isOpen ? "收起" : "展開編輯", "aria-expanded": String(isOpen), onclick: ()=> isOpen ? closeItem() : openItem(i) },
      h("span", { class: "te-chev", "aria-hidden": "true" }));
    const li = h("li", { class: "te-row t-" + it.type + (isOpen ? " is-open" : "") + (isNew ? " is-new" : ""), "data-i": i }, grip, head, chev);
    if(isOpen) li.append(buildForm(it, i));
    if(!isNew) dragHandle(grip, li);
    return li;
  }

  /* drag to reorder: the grip follows the pointer, rows move out of the way */
  function dragHandle(grip, li){
    grip.addEventListener("pointerdown", (e)=>{
      if(e.button !== 0) return;
      e.preventDefault();
      const list = li.parentElement;
      const before = Array.from(list.children).map((x)=> x.dataset.i).join(",");
      grip.setPointerCapture(e.pointerId);
      li.classList.add("dragging");
      let lastY = e.clientY, raf = 0;
      const place = ()=>{
        let next = null;
        for(const s of list.children){
          if(s === li) continue;
          const r = s.getBoundingClientRect();
          if(lastY < r.top + r.height / 2){ next = s; break; }
        }
        // 被拖的那一列不能拿出來再放回去（瀏覽器會放掉手指／滑鼠的「抓住」，後面就拖不動了），
        // 所以改成搬它周圍的列
        if(next !== li.nextElementSibling){
          const kids = [...list.children], at = kids.indexOf(li), to = next ? kids.indexOf(next) : kids.length;
          if(to < at) li.after(...kids.slice(to, at));
          else li.before(...kids.slice(at + 1, to));
          markSegments(list);
        }
        if(lastY < barBottom() + 60) window.scrollBy(0, -12);
        else if(lastY > innerHeight - 60) window.scrollBy(0, 12);
        raf = 0;
      };
      const move = (ev)=>{ lastY = ev.clientY; if(!raf) raf = requestAnimationFrame(place); };
      const up = ()=>{
        grip.removeEventListener("pointermove", move);
        grip.removeEventListener("pointerup", up);
        grip.removeEventListener("pointercancel", up);
        li.classList.remove("dragging");
        const order = Array.from(list.children).map((x)=> x.dataset.i).filter((k)=> k !== undefined && k !== "-1");
        if(order.join(",") === before.split(",").filter((k)=> k && k !== "-1").join(",")) return;
        if(card.commit) card.commit(true);
        const items = data.days[dayIdx].items;
        data.days[dayIdx].items = order.map((k)=> items[Number(k)]);
        if(typeof card.at === "number") card.at = order.indexOf(String(card.at));
        render();
        changed();
      };
      grip.addEventListener("pointermove", move);
      grip.addEventListener("pointerup", up);
      grip.addEventListener("pointercancel", up);
    });
    grip.addEventListener("keydown", (e)=>{
      if(e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const i = Number(li.dataset.i), j = i + (e.key === "ArrowUp" ? -1 : 1);
      if(moveItem(i, j)) dlg.querySelector(`.te-row[data-i="${j}"] .te-grip`)?.focus();
    });
  }
  function moveItem(i, j){
    const items = data.days[dayIdx].items;
    if(j < 0 || j >= items.length) return false;
    if(card.commit) card.commit(true);
    [items[i], items[j]] = [items[j], items[i]];
    if(card.at === i) card.at = j; else if(card.at === j) card.at = i;
    render(); changed();
    return true;
  }

  /* ---------- one item ---------- */
  function addItem(type, at){
    const blank = { activity: { type, tag: "sight", text: "", time: "", map: "" },
      transit: { type, mode: "rail", from: "", ft: "", to: "", tt: "", line: "", price: "", transfer: "" },
      section: { type, label: "" }, note: { type, text: "" } }[type];
    commitOpen();
    card.at = "new"; card.fresh = blank; card.insertAt = typeof at === "number" ? at : null;
    render();
    const li = dlg.querySelector(".te-row.is-new");
    if(li) reveal(li, true);
    li?.querySelector("form input, form textarea, form [contenteditable]")?.focus({ preventScroll: true });
  }
  /* 目前展開的卡片：at = 第幾筆、"new"（新增中）或 null；commit 把表單內容寫回資料 */
  const card = { at: null, fresh: null, commit: null, insertAt: null };
  function commitOpen(){ if(card.commit) card.commit(); card.at = null; card.fresh = null; card.commit = null; card.insertAt = null; }
  function openItem(i){
    commitOpen();
    card.at = i;
    render();
    const li = dlg.querySelector(".te-row.is-open");
    if(li){
      reveal(li);
      li.querySelector(".te-r-body")?.focus({ preventScroll: true });
    }
  }
  // 只捲動編輯視窗裡的清單，不要動到後面的頁面
  function reveal(li, always){
    const top = barBottom(), r = li.getBoundingClientRect();
    if(always || r.top < top || r.top > innerHeight - 120) window.scrollTo({ top: scrollY + r.top - top - 8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function barBottom(){ const b = dlg && dlg.querySelector(".te-top"); return b ? b.getBoundingClientRect().bottom : 0; }
  function toTop(){ window.scrollTo({ top: 0, behavior: "auto" }); }
  function closeItem(){
    const at = card.at;
    commitOpen();
    render();
    const li = typeof at === "number" ? dlg.querySelector(`.te-row[data-i="${at}"]`) : null;
    li?.querySelector(".te-r-body")?.focus({ preventScroll: true });
  }
  function closePanel(){
    const p = dlg.querySelector(".te-panel");
    p.hidden = true; p.replaceChildren();
    dlg.querySelector(".te-scroll").hidden = false;
  }
  function buildForm(it, i){
    const items = data.days[dayIdx].items;
    const form = h("form", { class: "te-form", novalidate: true });
    const locs = [];
    if(it.type === "activity"){
      const inf = (it.map && data.INFO[it.map]) || {};
      const tags = Object.keys(typeof TAG !== "undefined" ? TAG : TAG_LABEL).map((k)=> [k, TAG_LABEL[k] || k]);
      form.append(
        h("div", { class: "te-grid" },
          field("時間", "time", it.time, { placeholder: "09:30", inputmode: "numeric" }),
          field("類型", "tag", it.tag, { options: tags })),
        field("名稱", "text", it.text, { rich: true, placeholder: "博多車站 寄放行李＋吃午餐" }));
      const place = group("地點", field("地圖上的名稱", "map", it.map, { placeholder: "博多駅", hint: "用來找地圖和畫路線" }));
      form.append(place);
      locs.push(locWidget(form, "map", place));
      // 介紹、推薦、伴手禮不常改：收在「更多」裡，有內容時才先打開
      const more = h("details", { class: "te-more" },
        h("summary", { text: "介紹、推薦、伴手禮（點開行程卡片時顯示，可留空）" }),
        h("div", { class: "te-form" },
          field("介紹", "intro", inf.intro, { rich: true }),
          field("推薦", "tip", inf.tip, { rich: true }),
          field("伴手禮", "souvenir", inf.souvenir, { rich: true })));
      if(inf.intro || inf.tip || inf.souvenir) more.open = true;
      form.append(more);
    } else if(it.type === "transit"){
      const modes = Object.keys(typeof MODE !== "undefined" ? MODE : { rail: 1 }).map((k)=> [k, MODE[k].label]);
      const dep = group("出發", h("div", { class: "te-grid te-grid-st" },
        field("車站", "from", it.from, { placeholder: "博多車站" }),
        field("時間", "ft", it.ft, { placeholder: "08:08", inputmode: "numeric" })));
      const arr = group("到達", h("div", { class: "te-grid te-grid-st" },
        field("車站", "to", it.to, { placeholder: "福工大前" }),
        field("時間", "tt", it.tt, { placeholder: "08:26", inputmode: "numeric" })));
      form.append(
        group("搭什麼",
          field("交通方式", "mode", it.mode, { options: modes }),
          field("路線或交通方式", "line", it.line, { placeholder: "JR 鹿兒島本線 區間快速" })),
        dep, arr,
        group("其他（可留空）", h("div", { class: "te-grid" },
          field("票價", "price", it.price, { placeholder: "¥340" }),
          field("轉乘或月台", "transfer", it.transfer, { placeholder: "月台 3→1" }))));
      locs.push(locWidget(form, "from", dep));
      locs.push(locWidget(form, "to", arr));
    } else if(it.type === "section"){
      const from = i < 0 ? Math.min(card.insertAt ?? items.length, items.length) : i + 1;
      const legs = [];
      for(let k = from; k < items.length && items[k].type === "transit"; k++) legs.push(items[k]);
      const idea = legs.length && plain(legs[0].from) && plain(legs[legs.length - 1].to) ? `移動：${plain(legs[0].from)} → ${plain(legs[legs.length - 1].to)}` : "";
      form.append(field("分段標題", "label", it.label, { placeholder: idea || "上午：市區", hint: "顯示在一段行程最上面的小標題，例如「上午：市區」" }));
      if(idea && plain(it.label) !== idea){
        form.append(h("button", { type: "button", class: "te-chip te-idea", "aria-label": "用建議的標題：" + idea, onclick: (e)=>{
          form.elements.label.value = idea; e.currentTarget.remove(); form.elements.label.focus(); } },
          h("span", { class: "te-idea-k", text: "依後面的交通建議" }), h("span", { class: "te-idea-v", text: idea }), h("span", { class: "te-idea-go", text: "套用" })));
      }
    } else {
      form.append(field("備註", "text", it.text, { rich: true }));
    }
    const isNew = i < 0;
    const foot = h("div", { class: "te-foot" },
      isNew ? h("button", { type: "button", class: "te-btn", text: "取消", onclick: ()=>{ card.commit = null; card.at = null; card.fresh = null; render(); } })
        : h("button", { type: "button", class: "te-btn danger", text: "刪除", onclick: ()=>{ card.commit = null; card.at = null; removeItem(i); } }),
      isNew ? null : h("button", { type: "button", class: "te-btn te-ins-b", text: "＋ 插入", "aria-label": "在下面插入", "aria-expanded": "false", onclick: (e)=>{
        const b = e.currentTarget, row = form.querySelector(".te-ins");
        const mv = form.querySelector(".te-moveto"); if(mv) mv.hidden = true;
        row.hidden = !row.hidden; b.setAttribute("aria-expanded", String(!row.hidden));
        if(!row.hidden) row.querySelector("button")?.focus();
      } }),
      isNew || it.type === "section" || !segTargets(i).length ? null : h("button", { type: "button", class: "te-btn te-move-b", text: "移到…", "aria-expanded": "false", onclick: (e)=>{
        const b = e.currentTarget, row = form.querySelector(".te-moveto");
        row.hidden = !row.hidden; b.setAttribute("aria-expanded", String(!row.hidden));
        if(!row.hidden){ form.querySelector(".te-ins").hidden = true; row.querySelector("button")?.focus(); }
      } }),
      h("span", { class: "te-gap" }),
      h("button", { type: "submit", class: "te-btn primary", text: isNew ? "加入" : "完成" }));
    form.append(foot);
    // 移到別的分段：列出其他分段，按了就放到那一段的最後面（手機上不用長距離拖曳）
    if(!isNew && it.type !== "section" && segTargets(i).length) form.append(h("div", { class: "te-moveto", hidden: true },
      h("span", { class: "te-seg-add-k", text: "移到哪一段" }),
      segTargets(i).map((t)=> h("button", { type: "button", class: "te-chip", onclick: ()=> moveToSegment(i, t.at) }, t.label))));
    if(!isNew) form.append(h("div", { class: "te-ins te-add", hidden: true },
      ["activity", "transit", "section", "note"].map((t)=> h("button", { type: "button", class: "te-chip", onclick: ()=> addItem(t, i + 1) }, "＋ " + TYPE_LABEL[t]))));
    // 把表單內容寫回資料；keep＝還要繼續展開（拖曳、上下移時）
    let done = false;
    const commit = (keep)=>{
      if(done) return;
      const v = (n)=> (form.elements[n] ? form.elements[n].value.trim() : "");
      const out = { type: it.type };
      ({ activity: ["tag", "text", "time", "map"], transit: ["mode", "from", "ft", "to", "tt", "line", "price", "transfer"], section: ["label"], note: ["text"] })[it.type]
        .forEach((k)=>{ out[k] = v(k); });
      if(it.type === "activity"){
        const extra = { intro: v("intro"), tip: v("tip"), souvenir: v("souvenir") };
        if(out.map && (extra.intro || extra.tip || extra.souvenir)){
          const keep = data.INFO[out.map] || (it.map && data.INFO[it.map]) || {};
          const o = Object.assign({}, keep, { intro: extra.intro, tip: extra.tip });
          if(extra.souvenir) o.souvenir = extra.souvenir; else delete o.souvenir;
          data.INFO[out.map] = o;
        } else if(out.map && data.INFO[out.map] && !extra.intro && !extra.tip && !extra.souvenir){
          delete data.INFO[out.map];
        }
      }
      locs.forEach((l)=> l.commit());
      if(isNew){
        if(keep) return;
        done = true;
        if(!Object.keys(out).some((k)=> k !== "type" && k !== "tag" && k !== "mode" && out[k])) return;
        const at = Math.min(card.insertAt ?? items.length, items.length);
        items.splice(at, 0, out);
        card.placed = at;
        changed();
        return;
      }
      const next = Object.assign({}, items[i], out);
      if(JSON.stringify(next) !== JSON.stringify(items[i]) || keep === undefined){ items[i] = next; changed(); }
      if(!keep) done = true;
    };
    card.commit = commit;
    form.addEventListener("submit", (e)=>{
      e.preventDefault();
      const wasNew = isNew;
      card.placed = null;
      commitOpen(); render();
      const li = wasNew ? (card.placed != null ? dlg.querySelector(`.te-row[data-i="${card.placed}"]`) : [...dlg.querySelectorAll(".te-list .te-row")].pop()) : dlg.querySelector(`.te-row[data-i="${i}"]`);
      if(li) reveal(li);
      li?.querySelector(".te-r-body")?.focus({ preventScroll: true });
    });
    return form;
  }
  // 別的分段：每段的標題和「放到這段最後面」的位置（不含這一筆現在所在的那段）
  function segTargets(i){
    const items = data.days[dayIdx].items, out = [];
    let cur = -1;
    for(let k = 0; k < items.length; k++){
      if(items[k].type !== "section") continue;
      let end = k + 1; while(end < items.length && items[end].type !== "section") end++;
      if(i > k && i < end){ cur = k; continue; }
      out.push({ label: plain(items[k].label) || "（未命名分段）", at: end });
    }
    return out;
  }
  function moveToSegment(i, at){
    if(card.commit) card.commit(true);
    const items = data.days[dayIdx].items;
    const [it] = items.splice(i, 1);
    const to = at > i ? at - 1 : at;
    items.splice(to, 0, it);
    card.at = null; card.fresh = null; card.commit = null;
    render(); changed();
    const li = dlg.querySelector(`.te-row[data-i="${to}"]`);
    if(li){ reveal(li); li.classList.add("te-flash"); setTimeout(()=> li.classList.remove("te-flash"), 1200); }
    toast("已移到「" + plain((items.slice(0, to).reverse().find((x)=> x.type === "section") || {}).label) + "」", 6000, ()=>{
      items.splice(to, 1); items.splice(i, 0, it); render(); changed();
    });
  }

  function removeItem(i){
    const items = data.days[dayIdx].items;
    const [gone] = items.splice(i, 1);
    card.at = null; card.fresh = null; card.commit = null;
    render(); changed();
    toast("已刪除「" + (plain(gone.text || gone.label || gone.from) || TYPE_LABEL[gone.type]) + "」", 7000, ()=>{
      items.splice(i, 0, gone); render(); changed();
    });
  }

  /* where a place is: search by name (OpenStreetMap) or drag the pin */
  function locWidget(form, name, into = form){
    const input = () => form.elements[name];
    let pos = null, map = null, marker = null;
    const status = h("span", { class: "te-loc-s" });
    const results = h("div", { class: "te-loc-res" });
    const mapEl = h("div", { class: "te-loc-map", hidden: true });
    const refresh = ()=>{
      const key = input().value.trim();
      const p = pos || data.COORDS[key];
      status.textContent = !key ? "填了名稱才能設定位置" : p ? "📍 已有位置" : "還沒有位置";
      status.dataset.ok = p ? "1" : "";
    };
    const showMap = (p)=>{
      mapEl.hidden = false;
      const center = p || data.COORDS[input().value.trim()] || firstCoord();
      if(!map){
        map = L.map(mapEl, { zoomControl: true, attributionControl: false }).setView(center, p ? 16 : 12);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { subdomains: "abc", maxZoom: 19, crossOrigin: "" }).addTo(map);
        marker = L.marker(center, { draggable: true }).addTo(map);
        marker.on("dragend", ()=>{ const ll = marker.getLatLng(); pos = [round(ll.lat), round(ll.lng)]; refresh(); });
        map.on("click", (e)=>{ marker.setLatLng(e.latlng); pos = [round(e.latlng.lat), round(e.latlng.lng)]; refresh(); });
      } else { map.setView(center, 16); marker.setLatLng(center); }
      setTimeout(()=> map.invalidateSize(), 50);
    };
    const search = async ()=>{
      const q = input().value.trim();
      if(!q){ input().focus(); return; }
      results.replaceChildren(h("p", { class: "te-hint", text: "搜尋中…" }));
      try{
        const res = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-TW,ja,en&q=" + encodeURIComponent(q));
        const list = await res.json();
        if(!list.length){ results.replaceChildren(h("p", { class: "te-hint", text: "找不到，換個寫法（例如日文名稱），或直接在地圖上點位置。" })); return; }
        results.replaceChildren(...list.map((r)=> h("button", { type: "button", class: "te-loc-pick", text: r.display_name, onclick: ()=>{
          pos = [round(Number(r.lat)), round(Number(r.lon))];
          results.replaceChildren(); refresh(); showMap(pos);
        } })));
      }catch(e){ results.replaceChildren(h("p", { class: "te-hint", text: "搜尋失敗，請檢查網路，或直接在地圖上點位置。" })); }
    };
    const box = h("div", { class: "te-loc" },
      h("div", { class: "te-loc-row" }, status,
        h("button", { type: "button", class: "te-btn small", text: "搜尋位置", onclick: search }),
        h("button", { type: "button", class: "te-btn small", text: "在地圖上選", onclick: ()=> showMap(pos) })),
      results, mapEl);
    into.append(box);
    setTimeout(()=>{ input().addEventListener("input", refresh); refresh(); });
    return { commit(){ const key = input().value.trim(); if(key && pos) data.COORDS[key] = pos; } };
  }
  const round = (n)=> Math.round(n * 1e6) / 1e6;
  function firstCoord(){
    const day = data.days[dayIdx];
    for(const it of day.items){
      const k = it.type === "activity" ? it.map : it.from;
      if(k && data.COORDS[k]) return data.COORDS[k];
    }
    const any = Object.values(data.COORDS)[0];
    return any || [35.68, 139.76];
  }

  /* ---------- whole days ---------- */
  function addDay(after){
    commitOpen();
    const at = dayIdx + after;
    data.days.splice(at, 0, { date: "", theme: "新的一天", route: "", hotel: "", items: [] });
    dayIdx = view = at; render(); changed();
    const box = dlg.querySelector(".te-di"); if(box) box.open = true;
    dlg.querySelector('.te-dayinfo [name="date"]').focus();
  }
  function moveDay(step){
    commitOpen();
    const j = dayIdx + step;
    if(j < 0 || j >= data.days.length) return;
    [data.days[dayIdx], data.days[j]] = [data.days[j], data.days[dayIdx]];
    dayIdx = view = j; render(); changed();
    toast("已移到 DAY " + pad(j + 1) + "，記得確認日期");
  }
  function deleteDay(btn){
    commitOpen();
    if(data.days.length <= 1){ toast("至少要留一天"); return; }
    if(!btn.dataset.armed){
      btn.dataset.armed = "1"; btn.textContent = "再按一次刪除";
      setTimeout(()=>{ if(btn.isConnected){ delete btn.dataset.armed; btn.textContent = "刪除這一天"; } }, 4000);
      return;
    }
    const at = dayIdx, [gone] = data.days.splice(at, 1);
    dayIdx = view = Math.min(at, data.days.length - 1);
    render(); changed();
    toast("已刪除 DAY " + pad(at + 1) + "「" + plain(gone.theme) + "」", 8000, ()=>{
      data.days.splice(at, 0, gone); dayIdx = view = at; render(); changed();
    });
  }

  /* ---------- history ---------- */
  async function openHistory(){
    const p = dlg.querySelector(".te-panel");
    const body = h("div", { class: "te-hist-list" }, h("p", { class: "te-hint", text: "讀取中…" }));
    p.replaceChildren(
      h("div", { class: "te-panel-top" }, h("button", { type: "button", class: "te-back", onclick: closePanel }, "‹ 返回"), h("b", { text: "修改紀錄" })),
      h("p", { class: "te-hint", text: "每次有人儲存前會留一份舊版（同一個人 10 分鐘內連續的修改只留一份），最多 100 份。還原也會先留一份現在的版本。" }),
      body);
    dlg.querySelector(".te-scroll").hidden = true;
    p.hidden = false;
    const { data: trip } = await sb.from("trips").select("id").eq("slug", C.slug).maybeSingle();
    const { data: rows, error } = trip ? await sb.from("trip_history").select("id,version,saved_by_name,saved_at").eq("trip_id", trip.id).order("id", { ascending: false }).limit(100) : { data: [] };
    if(error){ body.replaceChildren(h("p", { class: "te-hint", text: "讀不到修改紀錄" })); return; }
    const fmt = (t)=> new Date(t).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
    const items = (rows || []).map((r)=> h("li", { class: "te-hist-row" },
      h("span", {}, h("b", { text: fmt(r.saved_at) }), h("span", { class: "te-hint", text: " " + (r.saved_by_name || (r.version === 1 ? "原本的行程" : "")) + " · 第 " + r.version + " 版" })),
      h("button", { type: "button", class: "te-btn small", text: "還原", onclick: (e)=> restore(r, e.currentTarget) })));
    body.replaceChildren(items.length ? h("ol", { class: "te-hist-ol" }, items) : h("p", { class: "te-hint", text: "還沒有舊版本。" }));
  }
  async function restore(r, btn){
    if(!btn.dataset.armed){ btn.dataset.armed = "1"; btn.textContent = "確定還原"; return; }
    btn.disabled = true;
    const { data: row, error } = await sb.from("trip_history").select("data").eq("id", r.id).maybeSingle();
    if(error || !row){ toast("讀不到這個版本"); btn.disabled = false; return; }
    if(!hasDays(row.data)){
      if(r.version !== 1){ toast("這個版本是空的，不能還原"); btn.disabled = false; return; }
      row.data = await originalData();
    }
    data = clone(row.data);
    if(!data.INFO) data.INFO = {};
    if(!data.COORDS) data.COORDS = {};
    LISTS.forEach((k)=>{ if(!Array.isArray(data[k])) data[k] = g(k); });
    if(typeof view === "number") view = Math.min(view, data.days.length - 1);
    dayIdx = Math.min(dayIdx, data.days.length - 1);
    closePanel(); render();
    await save();
    toast("已還原到 " + new Date(r.saved_at).toLocaleString("zh-TW", { hour12: false }) + " 的版本");
  }

  /* ---------- the other pages: cards edited in place ---------- */
  // spec: { item, blank(), fields: [[key, label, placeholder, opts]], title(obj), children: {key, spec}, strings: {key, label, placeholder} }
  function listEditor(list, spec){
    const box = h("div", { class: "te-cards" });
    const draw = ()=>{
      box.replaceChildren(...list.map((obj, i)=> cardFor(obj, i)),
        list.length ? null : h("p", { class: "te-empty", text: "還沒有" + spec.item + "。" }),
        h("button", { type: "button", class: "te-chip", onclick: ()=>{
          list.push(spec.blank()); draw(); changed();
          const last = box.querySelectorAll(":scope > .te-card");
          const inp = last[last.length - 1]?.querySelector("input, textarea");
          if(inp){ inp.scrollIntoView({ block: "center" }); inp.focus(); }
        } }, "＋ " + spec.item));
    };
    const cardFor = (obj, i)=>{
      const title = h("b", { class: "te-card-t", text: spec.title(obj) || spec.item });
      const head = h("div", { class: "te-card-head" }, title,
        h("button", { type: "button", class: "te-btn icon small", "aria-label": "往上移", disabled: i <= 0, text: "↑", onclick: ()=>{ [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); changed(); } }),
        h("button", { type: "button", class: "te-btn icon small", "aria-label": "往下移", disabled: i >= list.length - 1, text: "↓", onclick: ()=>{ [list[i + 1], list[i]] = [list[i], list[i + 1]]; draw(); changed(); } }),
        h("button", { type: "button", class: "te-btn small danger", text: "刪除", onclick: ()=>{
          const [gone] = list.splice(i, 1); draw(); changed();
          toast("已刪除" + (spec.title(gone) ? "「" + spec.title(gone) + "」" : spec.item), 7000, ()=>{ list.splice(i, 0, gone); draw(); changed(); });
        } }));
      const grid = h("div", { class: "te-grid" }, spec.fields.map(([k, label, ph, o = {}])=> field(label, k, obj[k], Object.assign({ placeholder: ph }, o))));
      grid.addEventListener("input", (e)=>{
        const k = e.target.name, f = spec.fields.find((x)=> x[0] === k);
        if(!f) return;
        const v = e.target.value;
        if(f[3] && f[3].num){ if(v.trim() === "") delete obj[k]; else if(/^\d+$/.test(v.trim())) obj[k] = Number(v); else return; }
        else if(f[3] && f[3].optional && !v.trim()) delete obj[k];
        else obj[k] = v;
        title.textContent = spec.title(obj) || spec.item;
        changed();
      });
      const card = h("section", { class: "te-card" }, head, grid);
      if(spec.children){
        if(!Array.isArray(obj[spec.children.key])) obj[spec.children.key] = [];
        card.append(h("div", { class: "te-nested" }, listEditor(obj[spec.children.key], spec.children.spec)));
      }
      if(spec.strings) card.append(stringsEditor(obj, spec.strings));
      return card;
    };
    draw();
    return box;
  }
  // a plain list of words (packing items): one input each, remove, add
  function stringsEditor(obj, sp){
    if(!Array.isArray(obj[sp.key])) obj[sp.key] = [];
    const items = obj[sp.key];
    const ol = h("ol", { class: "te-strings" });
    const draw = (focusLast)=>{
      ol.replaceChildren(...items.map((v, i)=>{
        const inp = richInput("te-s-" + Math.random().toString(36).slice(2, 7), "item", v, { single: true, pack: true, label: sp.label + " " + (i + 1),
          onChange: (html)=>{ items[i] = html; changed(); },
          onEnter: ()=>{ items.splice(i + 1, 0, ""); draw(); changed(); ol.children[i + 1]?.querySelector(".te-rich").focus(); } });
        return h("li", {}, inp, h("button", { type: "button", class: "te-x", "aria-label": "刪除 " + (plain(v) || sp.label), text: "✕", onclick: ()=>{
          const [gone] = items.splice(i, 1); draw(); changed();
          toast("已刪除「" + (plain(gone) || sp.label) + "」", 6000, ()=>{ items.splice(i, 0, gone); draw(); changed(); });
        } }));
      }));
      if(focusLast) ol.lastElementChild?.querySelector(".te-rich").focus();
    };
    draw();
    return h("div", { class: "te-strings-wrap" }, ol,
      h("button", { type: "button", class: "te-chip small", onclick: ()=>{ items.push(""); draw(true); changed(); } }, "＋ " + sp.label));
  }
  const note = (t)=> h("p", { class: "te-hint te-page-hint", text: t });

  function flightsView(){
    const entry = { item: "航班", blank: ()=> ({ flight: "", airline: "", aircraft: "", from: "", to: "", dep: "", depTz: "UTC+8", arr: "", arrTz: "UTC+9", link: "" }),
      title: (e)=> [plain(e.flight), plain(e.from) && plain(e.to) ? plain(e.from).split(/[・\s]/)[0] + " → " + plain(e.to).split(/[・\s]/)[0] : ""].filter(Boolean).join("　"),
      fields: [["flight", "航班號碼", "IT246"], ["airline", "航空公司", "台灣虎航"], ["aircraft", "機型", "Airbus A320"], ["pax", "人數", "4", { num: true, inputmode: "numeric", optional: true }],
        ["from", "出發機場", "桃園國際機場 TPE"], ["to", "抵達機場", "佐賀國際機場 HSG"],
        ["dep", "起飛", "06:55", { inputmode: "numeric" }], ["depTz", "起飛時區", "UTC+8"], ["arr", "抵達", "10:35", { inputmode: "numeric" }], ["arrTz", "抵達時區", "UTC+9"],
        ["link", "航班動態網址", "https://…", { wide: true, type: "url" }]] };
    return [note("每天一張卡片，裡面放那天的航班。還沒訂票時，空著航班、在「還沒訂時顯示」寫說明。"),
      listEditor(data.FLIGHTS, { item: "日期", blank: ()=> ({ date: "", note: "", entries: [] }),
        title: (d)=> [plain(d.date), plain(d.note)].filter(Boolean).join("　"),
        fields: [["date", "日期", "8/18（二）"], ["note", "說明", "抵達日"], ["pending", "還沒訂時顯示", "尚未訂票", { wide: true, optional: true }]],
        children: { key: "entries", spec: entry } })];
  }
  function contactsView(){
    return [h("p", { class: "te-sub", text: "團員聯絡方式" }),
      listEditor(data.CONTACTS, { item: "聯絡人", blank: ()=> ({ name: "", phone: "", fb: "" }), title: (c)=> plain(c.name),
        fields: [["name", "名字", "王小明"], ["phone", "電話", "0912-345-678", { inputmode: "tel" }], ["fb", "Facebook 網址", "https://www.facebook.com/…", { wide: true, type: "url" }]] }),
      note("聯絡方式跟行程一樣，有連結的人都看得到" + (TRIP.contactsGate ? "（頁面上有一道問答擋著，但不是密碼保護）" : "") + "。"),
      h("p", { class: "te-sub", text: "住宿" }),
      listEditor(data.LODGING, { item: "住宿", blank: ()=> ({ city: "", name: "", addr: "" }), title: (l)=> plain(l.name) || plain(l.city),
        fields: [["city", "地點", "福岡住宿地"], ["name", "名稱", "Elif Hakata"], ["addr", "地址", "地址（用來開地圖）", { wide: true }],
          ["addrJa", "給司機看的日文地址", "可留空", { wide: true, optional: true }], ["checkin", "入住", "15:00", { optional: true }], ["checkout", "退房", "10:00", { optional: true }],
          ["tel", "電話", "+81 …", { optional: true, inputmode: "tel" }]] })];
  }
  function packingView(){
    return [note("每個分類一張卡片，在項目上按 Enter 可以接著加下一項。大家打的勾只存在自己的手機裡，改名或搬移項目不會影響別人的勾。"),
      listEditor(data.PACKING, { item: "分類", blank: ()=> ({ cat: "", items: [""] }), title: (c)=> plain(c.cat),
        fields: [["cat", "分類名稱", "證件與金錢", { wide: true }]], strings: { key: "items", label: "項目" } })];
  }

  /* trip name, dates and weather cities */
  function settingsView(){
    const t = data.TRIP || {};
    const title = t.title || rec.title || (document.querySelector("h1.title")?.textContent || "").trim();
    const dests = Array.isArray(t.dests) ? t.dests : TRIP.dests;
    const start = t.start || rec.start_date || "", end = t.end || rec.end_date || "";
    const iso = t.departISO || TRIP.departISO || "";
    const time = (iso.match(/T(\d\d:\d\d)/) || [])[1] || "08:00";
    const card = h("section", { class: "te-card te-grid" },
      field("行程名稱", "title", title, { wide: true, placeholder: "九州行程表" }),
      field("目的地（用、分開）", "dests", (dests || []).map(plain).join("、"), { wide: true, placeholder: "福岡、北九州、太宰府" }),
      field("出發日", "start", start, { type: "date" }),
      field("回程日", "end", end, { type: "date" }),
      field("起飛時間（台灣時間，倒數用）", "time", time, { type: "time" }));
    card.addEventListener("input", ()=>{
      const v = (n)=> card.querySelector(`[name="${n}"]`).value.trim();
      const s = v("start"), e = v("end");
      const o = Object.assign({}, data.TRIP || {});
      o.title = v("title") || rec.title;
      o.dests = v("dests").split(/[、,，]/).map((x)=> x.trim()).filter(Boolean);
      if(/^\d{4}-\d\d-\d\d$/.test(s)){
        o.start = s;
        o.departISO = s + "T" + (v("time") || "08:00") + ":00+08:00";
      }
      if(/^\d{4}-\d\d-\d\d$/.test(e)) o.end = e;
      if(o.start && o.end && o.end < o.start){ toast("回程日比出發日早，請再確認"); return; }
      const ymd = (d)=> d.replace(/^(\d{4})-(\d\d)-(\d\d)$/, "$1年$2月$3日");
      if(o.start) o.dateRange = ymd(o.start) + (o.end && o.end !== o.start ? "～" + ymd(o.end) : "");
      data.TRIP = o;
      metaDirty = true;
      changed();
      fit();
    });
    /* the dates and the days: when they don't agree, offer to add or drop days at the end
       and to write each day's date again (M/D（週）) */
    const WEEK = "日一二三四五六";
    const label = (d)=> (d.getMonth() + 1) + "/" + d.getDate() + "（" + WEEK[d.getDay()] + "）";
    const adj = h("div", { class: "te-fit", role: "status" });
    let armed = false;
    function fit(){
      const t2 = data.TRIP || {};
      const s0 = t2.start || rec.start_date, e0 = t2.end || rec.end_date;
      adj.replaceChildren(); armed = false;
      if(!/^\d{4}-\d\d-\d\d$/.test(s0 || "") || !/^\d{4}-\d\d-\d\d$/.test(e0 || "") || e0 < s0) return;
      const first = new Date(s0 + "T00:00:00");
      const span = Math.round((new Date(e0 + "T00:00:00") - first) / 86400000) + 1;
      if(span > 60) return;
      const n = data.days.length;
      const want = Array.from({ length: span }, (_, i)=>{ const d = new Date(first); d.setDate(d.getDate() + i); return label(d); });
      const relabel = data.days.slice(0, Math.min(n, span)).some((d, i)=> plain(d.date).replace(/\s/g, "") !== want[i]);
      if(span === n && !relabel) return;
      const lost = span < n ? data.days.slice(span).reduce((a, d)=> a + d.items.length, 0) : 0;
      const what = span > n ? "在最後補 " + (span - n) + " 天" : span < n ? "刪掉最後 " + (n - span) + " 天" + (lost ? "（裡面有 " + lost + " 個行程）" : "") : "";
      const go = h("button", { type: "button", class: "te-btn small" + (lost ? " danger" : " primary"), text: what ? what + "，並更新每天的日期" : "更新每天的日期" });
      go.addEventListener("click", ()=>{
        if(lost && !armed){ armed = true; go.textContent = "再按一次確定刪除"; return; }
        const before = clone(data.days);
        if(span > n) for(let i = n; i < span; i++) data.days.push({ date: "", theme: "待安排", route: "", hotel: "", items: [] });
        if(span < n) data.days.splice(span);
        data.days.forEach((d, i)=>{ d.date = want[i]; });
        dayIdx = Math.min(dayIdx, data.days.length - 1);
        changed(); fit();
        toast("已照新日期調整為 " + span + " 天", 8000, ()=>{ data.days = before; dayIdx = Math.min(dayIdx, data.days.length - 1); changed(); fit(); });
      });
      adj.append(h("p", { text: "新日期是 " + span + " 天，行程現在有 " + n + " 天" + (span === n ? "，但每天的日期還是舊的。" : "。") }), go);
    }
    fit();
    return [note("名稱和日期也會更新群組首頁上的行程。"), card, adj,
      h("p", { class: "te-sub", text: "天氣預報的城市" }),
      weatherEditor()];
  }
  function weatherEditor(){
    const list = data.WEATHER_CITIES;
    const box = h("div", { class: "te-cards" });
    const draw = ()=>{
      box.replaceChildren(...list.map((c, i)=>{
        const status = h("span", { class: "te-loc-s", "data-ok": c.lat ? "1" : "", text: c.lat ? "📍 " + c.lat.toFixed(3) + ", " + c.lng.toFixed(3) : "還沒有位置，天氣不會顯示" });
        const results = h("div", { class: "te-loc-res" });
        const name = h("input", { type: "text", "aria-label": "城市名稱", placeholder: "福岡", autocomplete: "off" });
        name.value = c.name || "";
        name.addEventListener("input", ()=>{ c.name = name.value; changed(); });
        const search = async ()=>{
          const q = name.value.trim();
          if(!q){ name.focus(); return; }
          results.replaceChildren(h("p", { class: "te-hint", text: "搜尋中…" }));
          try{
            const res = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=zh-TW,ja,en&q=" + encodeURIComponent(q));
            const found = await res.json();
            results.replaceChildren(...(found.length ? found.map((r)=> h("button", { type: "button", class: "te-loc-pick", text: r.display_name, onclick: ()=>{
              c.lat = round(Number(r.lat)); c.lng = round(Number(r.lon)); if(!c.key) c.key = "c" + Date.now().toString(36);
              draw(); changed();
            } })) : [h("p", { class: "te-hint", text: "找不到，換個寫法試試。" })]));
          }catch(e){ results.replaceChildren(h("p", { class: "te-hint", text: "搜尋失敗，請檢查網路。" })); }
        };
        return h("section", { class: "te-card" },
          h("div", { class: "te-loc-row" }, name,
            h("button", { type: "button", class: "te-btn small", text: "搜尋位置", onclick: search }),
            h("button", { type: "button", class: "te-btn small danger", text: "刪除", onclick: ()=>{
              const [gone] = list.splice(i, 1); draw(); changed();
              toast("已刪除「" + (gone.name || "城市") + "」", 6000, ()=>{ list.splice(i, 0, gone); draw(); changed(); });
            } })),
          status, results);
      }), h("button", { type: "button", class: "te-chip", onclick: ()=>{ list.push({ key: "c" + Date.now().toString(36), name: "" }); draw(); box.querySelector(".te-card:last-of-type input")?.focus(); } }, "＋ 城市"));
    };
    draw();
    return box;
  }

  window.TripEditor = { open };
})();
