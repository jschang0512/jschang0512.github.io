/* lists.js — 共用清單（「要帶什麼」「誰負責什麼」），掛在活動或行程底下。
   GList.mount(容器, { kind: "event" | "trip", target: 活動 id 或行程代號, title?, hint? })
   · 群組成員才看得到：資料全部走資料庫函式 list_items / list_add / list_update，不是成員就回 null，元件就不畫
   · 不靠 supabase-js（行程頁沒有載它）：直接用這台裝置上 Splitbill 的登入 token 呼叫
   · 可以新增、認領（我來）、取消認領、打勾完成、刪掉；開著的時候每 30 秒、切回這頁時重新讀一次
   · 顯示的文字一律用 textContent；樣式自己帶（行程頁和群組頁的 CSS 不一樣） */
(function(){
  const URL_ = "https://ofevarwtqzvzrvhbanmf.supabase.co";
  const KEY = "sb_publishable_pWT6foelsonrb1sLMXhnCw_oA3ytvaX";
  const TOKEN_KEY = "sb-ofevarwtqzvzrvhbanmf-auth-token";
  const TXT = {
    "zh-Hant": { title: "大家一起帶", hint: "誰要帶什麼，認領了大家都看得到", add: "加入", ph: "例如 烤肉架、延長線", mine: "我來帶", claim: "我來", unclaim: "取消", taken: "{n} 帶", done: "完成", remove: "刪掉 {x}", empty: "還沒有東西，加第一個吧", progress: "{d} / {n} 已準備", fail: "沒存到，再試一次", takenMsg: "已經有人認領了" },
    "ja": { title: "みんなで持っていくもの", hint: "誰が何を持っていくか、担当がみんなに見えます", add: "追加", ph: "例：BBQコンロ、延長コード", mine: "自分が持っていく", claim: "担当する", unclaim: "やめる", taken: "{n}", done: "準備OK", remove: "{x} を削除", empty: "まだ何もありません", progress: "{d} / {n} 準備OK", fail: "保存できませんでした", takenMsg: "もう担当者がいます" },
    "en": { title: "Who brings what", hint: "Claim something and everyone can see it", add: "Add", ph: "e.g. grill, extension cord", mine: "I’ll bring it", claim: "I’ll do it", unclaim: "Undo", taken: "{n}", done: "Ready", remove: "Remove {x}", empty: "Nothing yet — add the first thing", progress: "{d} / {n} ready", fail: "Couldn’t save, try again", takenMsg: "Someone already took it" }
  };
  const lang = ()=>{ try{ return typeof getLang === "function" ? getLang() : (localStorage.getItem("splitbill-lang") || "zh-Hant"); }catch(e){ return "zh-Hant"; } };
  const T = (k, v)=>{ const d = TXT[lang()] || TXT["zh-Hant"]; return String(d[k] || TXT["zh-Hant"][k] || k).replace(/\{(\w+)\}/g, (m, x)=> v && x in v ? v[x] : m); };
  function token(){ try{ const s = JSON.parse(localStorage.getItem(TOKEN_KEY) || "null"); return s && s.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now()) ? s.access_token : null; }catch(e){ return null; } }
  // 登入超過一小時、這一頁又沒有 supabase-js 幫忙換新的：自己換一次。換不到（沒網路、真的登出了）就回 null
  const stored = ()=>{ try{ return !!localStorage.getItem(TOKEN_KEY); }catch(e){ return false; } };
  let renewing = null;
  function renew(){
    if(token()) return Promise.resolve(token());
    if(!stored()) return Promise.resolve(null);
    if(typeof window.TRIP_RENEW === "function") return window.TRIP_RENEW();   // 行程頁自己有一份
    if(!window.sb || !window.sb.auth) return Promise.resolve(null);
    return renewing || (renewing = window.sb.auth.getSession().then(()=> token(), ()=> null).finally(()=>{ renewing = null; }));
  }
  async function rpc(name, args){
    const tk = token() || await renew();
    if(!tk) return { error: "signed_out" };
    try{
      const r = await fetch(URL_ + "/rest/v1/rpc/" + name, { method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + tk, "Content-Type": "application/json" }, body: JSON.stringify(args) });
      const body = await r.json().catch(()=> null);
      return r.ok ? { data: body } : { error: (body && body.message) || String(r.status) };
    }catch(e){ return { error: "network" }; }
  }
  function h(tag, attrs, ...kids){
    const el = document.createElement(tag);
    if(attrs) Object.entries(attrs).forEach(([k, v])=>{ if(v == null || v === false) return; if(k === "text") el.textContent = v; else el.setAttribute(k, v); });
    kids.flat().forEach((k)=>{ if(k != null && k !== false) el.append(k); });
    return el;
  }
  const initials = (nm)=>{ const s = String(nm || "?").trim(); if(/^[A-Za-z]/.test(s)){ const w = s.split(/\s+/); return (w.length > 1 ? w[0][0] + w[1][0] : s.slice(0, 2)).toUpperCase(); } return Array.from(s)[0] || "?"; };

  let styled = false;
  function style(){
    if(styled) return; styled = true;
    const css = `
.gl{ --gl-acc:var(--btn-primary, var(--accent, #5B62B3)); --gl-line:var(--card-border, var(--line, rgba(0,0,0,.12))); margin:14px 0 0; padding:14px 16px 12px; border:1px solid var(--gl-line); border-radius:18px; background:var(--card, #fff); color:var(--ink, #1c1c22); }
.gl-head{ display:flex; align-items:baseline; justify-content:space-between; gap:10px; }
.gl-title{ margin:0; font-size:16px; font-weight:700; }
.gl-prog{ font-size:12.5px; font-weight:600; color:var(--ink-soft, #6b6b76); font-variant-numeric:tabular-nums; white-space:nowrap; }
.gl-hint{ margin:2px 0 8px; font-size:12.5px; color:var(--ink-soft, #6b6b76); }
.gl-list{ list-style:none; margin:0; padding:0; }
.gl-item{ display:flex; align-items:center; gap:10px; min-height:46px; border-top:1px solid color-mix(in srgb, var(--gl-line) 70%, transparent); }
.gl-item:first-child{ border-top:0; }
.gl-check{ flex:none; width:22px; height:22px; margin:0; accent-color:var(--gl-acc); cursor:pointer; }
.gl-label{ flex:1; min-width:0; font-size:15px; line-height:1.35; overflow-wrap:anywhere; }
.gl-txt{ background:linear-gradient(currentColor, currentColor) 0 58% / 0 1.5px no-repeat; -webkit-box-decoration-break:clone; box-decoration-break:clone; transition:color .2s ease; }
.gl-item.is-done .gl-label{ color:var(--ink-soft, #6b6b76); }
.gl-item.is-done .gl-txt{ background-size:100% 1.5px; }
@media (prefers-reduced-motion: no-preference){
  .gl-item.is-just-done .gl-txt{ animation:glStrike .38s cubic-bezier(.16, 1, .3, 1) both; }
  @keyframes glStrike{ from{ background-size:0 1.5px; } }
  .gl-who.is-new .gl-av{ animation:glAv .42s cubic-bezier(.16, 1, .3, 1) both; }
  .gl-who.is-new > span:last-child, .gl-who.is-new > .gl-btn{ animation:glFade .3s ease .08s both; }
  @keyframes glAv{ from{ opacity:0; transform:translateX(14px) scale(.6); } }
  @keyframes glFade{ from{ opacity:0; } }
  .gl-item.is-new{ animation:glIn .32s cubic-bezier(.16, 1, .3, 1) both; }
  @keyframes glIn{ from{ opacity:0; transform:translateY(-4px); } }
  .gl-btn{ transition:background-color .15s ease, transform .12s ease; }
  .gl-btn:active{ transform:scale(.95); }
}
.gl-who{ flex:none; display:inline-flex; align-items:center; gap:6px; max-width:44%; font-size:13px; font-weight:600; color:var(--ink-soft, #6b6b76); }
.gl-who span:last-child{ overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.gl-av{ flex:none; display:grid; place-items:center; width:24px; height:24px; border-radius:50%; overflow:hidden; background:color-mix(in srgb, var(--gl-acc) 16%, transparent); color:var(--gl-acc); font-size:11px; font-weight:800; }
.gl-av img{ width:100%; height:100%; object-fit:cover; }
.gl-btn{ flex:none; min-height:32px; margin:0; padding:0 12px; border:1px solid var(--gl-line); border-radius:999px; background:transparent; color:var(--ink, #1c1c22); font:inherit; font-size:13px; font-weight:700; cursor:pointer; white-space:nowrap; }
.gl-btn.is-claim{ border-color:var(--gl-acc); color:var(--gl-acc); }
.gl-btn:hover{ background:color-mix(in srgb, var(--gl-acc) 8%, transparent); }
.gl-btn:focus-visible, .gl-x:focus-visible, .gl-check:focus-visible, .gl-in:focus-visible{ outline:2px solid var(--gl-acc); outline-offset:2px; }
.gl-x{ flex:none; display:grid; place-items:center; width:30px; height:30px; margin:0 -6px 0 0; padding:0; border:0; border-radius:50%; background:transparent; color:var(--ink-soft, #6b6b76); font-size:18px; line-height:1; cursor:pointer; }
.gl-x:hover{ background:color-mix(in srgb, currentColor 10%, transparent); }
.gl-empty{ margin:6px 0 10px; font-size:13.5px; color:var(--ink-soft, #6b6b76); }
.gl-add{ display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-top:10px; }
.gl-in{ flex:1 1 160px; min-width:0; min-height:40px; margin:0; padding:0 12px; box-sizing:border-box; border:1px solid var(--gl-line); border-radius:12px; background:transparent; color:inherit; font:inherit; font-size:16px; }
.gl-add .gl-btn{ min-height:40px; background:var(--gl-acc); border-color:var(--gl-acc); color:#fff; }
.gl-mine{ display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:600; color:var(--ink-soft, #6b6b76); cursor:pointer; }
.gl-mine input{ width:18px; height:18px; margin:0; accent-color:var(--gl-acc); }
.gl-msg{ min-height:1lh; margin:6px 0 0; font-size:12.5px; color:#C2410C; }
.gl-msg:empty{ min-height:0; }
.gl-compact{ margin:0; padding:2px 0 0; border:0; border-radius:0; background:transparent; }`;
    document.head.append(h("style", { id: "gl-style", text: css }));
  }

  function mount(box, opts){
    if(!box || !opts || !opts.kind || !opts.target || !(token() || stored())) return null;
    style();
    const S = { data: null, busy: false, drawn: null };
    const root = h("section", { class: "gl" + (opts.compact ? " gl-compact" : ""), "aria-label": opts.title || T("title") });
    const prog = h("span", { class: "gl-prog", "aria-live": "polite" });
    const list = h("ul", { class: "gl-list" });
    const empty = h("p", { class: "gl-empty", text: T("empty") });
    const input = h("input", { class: "gl-in", type: "text", maxlength: "80", placeholder: T("ph"), "aria-label": opts.title || T("title"), enterkeyhint: "done" });
    const mineBox = h("input", { type: "checkbox" });
    const addBtn = h("button", { type: "button", class: "gl-btn", text: T("add") });
    const msg = h("p", { class: "gl-msg", role: "status" });
    root.append(...[
      opts.compact ? null : h("div", { class: "gl-head" }, h("h3", { class: "gl-title", text: opts.title || T("title") }), prog),
      opts.compact ? null : h("p", { class: "gl-hint", text: opts.hint || T("hint") }),
      list, empty,
      h("div", { class: "gl-add" }, input, addBtn, h("label", { class: "gl-mine" }, mineBox, h("span", { text: T("mine") }))),
      msg].filter(Boolean));

    function avatar(m){
      const url = m && typeof m.avatar === "string" && /^https:\/\//.test(m.avatar) ? m.avatar : "";
      return h("span", { class: "gl-av", "aria-hidden": "true" }, url ? h("img", { src: url, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }) : (m ? initials(m.name) : "?"));
    }
    function draw(){
      const d = S.data;
      if(!d){ root.hidden = true; return; }
      root.hidden = false;
      const mm = new Map((d.members || []).map((m)=> [m.id, m]));
      const items = d.items || [];
      // 跟畫面上一模一樣（例如先改了畫面、伺服器回來的結果相同）：不要重畫，剛開始的動畫才不會被打斷
      const sig = lang() + JSON.stringify([d.me, items.map((it)=> [it.id, it.label, it.claimed_by, !!it.done]), (d.members || []).map((m)=> [m.id, m.name, m.avatar])]);
      if(sig === S.sig) return;
      S.sig = sig;
      const before = S.drawn;   // 上次畫的樣子：用來判斷哪一列是剛新增、剛認領、剛打勾（才播動畫）
      const fe = document.activeElement, fli = fe && list.contains(fe) ? fe.closest("li") : null;
      const keep = fli ? { id: fli.dataset.id, cls: fe.classList[0] } : null;   // 重畫後把焦點放回同一列的同一顆
      S.drawn = new Map(items.map((it)=> [it.id, { c: it.claimed_by || null, d: !!it.done }]));
      list.replaceChildren(...items.map((it)=>{
        const who = it.claimed_by ? mm.get(it.claimed_by) : null;
        const mine = it.claimed_by === d.me;
        const check = h("input", { type: "checkbox", class: "gl-check", "aria-label": T("done") + "：" + it.label });
        check.checked = !!it.done;
        check.addEventListener("change", ()=> act(it.id, check.checked ? "done" : "undone"));
        let side;
        if(!it.claimed_by){ side = h("button", { type: "button", class: "gl-btn is-claim", text: T("claim") }); side.addEventListener("click", ()=> act(it.id, "claim")); }
        else if(mine){ side = h("span", { class: "gl-who" }, avatar(who), h("button", { type: "button", class: "gl-btn", text: T("unclaim"), "aria-label": T("unclaim") + "：" + it.label })); side.querySelector("button").addEventListener("click", ()=> act(it.id, "unclaim")); }
        else side = h("span", { class: "gl-who", title: who ? who.name : "" }, avatar(who), h("span", { text: who ? who.name : "?" }));
        const was = before && before.get(it.id);
        if(was && it.claimed_by && was.c !== it.claimed_by) side.classList.add("is-new");
        const x = h("button", { type: "button", class: "gl-x", "aria-label": T("remove", { x: it.label }), title: T("remove", { x: it.label }), text: "×" });
        x.addEventListener("click", ()=>{ if(x.dataset.armed){ act(it.id, "remove"); return; } x.dataset.armed = "1"; x.textContent = "?"; setTimeout(()=>{ if(x.isConnected){ delete x.dataset.armed; x.textContent = "×"; } }, 3000); });
        const cls = "gl-item" + (it.done ? " is-done" : "") + (was && it.done && !was.d ? " is-just-done" : "") + (before && !was ? " is-new" : "");
        return h("li", { class: cls, "data-id": it.id }, check, h("span", { class: "gl-label" }, h("span", { class: "gl-txt", text: it.label })), side, x);
      }));
      if(keep){ const li = [...list.children].find((x)=> x.dataset.id === keep.id); const el = li && keep.cls && li.querySelector("." + keep.cls); if(el) el.focus({ preventScroll: true }); }
      empty.hidden = !!items.length;
      prog.textContent = items.length ? T("progress", { d: items.filter((x)=> x.done).length, n: items.length }) : "";
      if(opts.onCount) opts.onCount(items.length, items.filter((x)=> x.done).length);
    }
    async function load(){
      const { data, error } = await rpc("list_items", { p_kind: opts.kind, p_target: String(opts.target) });
      if(error && !S.data){ root.hidden = true; return; }
      if(!error){ S.data = data; draw(); }
    }
    async function act(id, action){
      msg.textContent = "";
      // 先在畫面上改好（不用等伺服器），存不到再由 load() 換回來
      const it = S.data && (S.data.items || []).find((x)=> x.id === id);
      if(it){
        if(action === "done" || action === "undone") it.done = action === "done";
        else if(action === "claim" && !it.claimed_by) it.claimed_by = S.data.me;
        else if(action === "unclaim") it.claimed_by = null;
        else if(action === "remove") S.data.items = S.data.items.filter((x)=> x !== it);
        draw();
      }
      const { data, error } = await rpc("list_update", { p_item: id, p_action: action });
      if(error || (data !== "OK" && data !== "GONE")) msg.textContent = data === "TAKEN" ? T("takenMsg") : T("fail");
      await load();
    }
    async function add(){
      const label = input.value.trim();
      if(!label || S.busy) return;
      S.busy = true; addBtn.disabled = true; msg.textContent = "";
      const { error } = await rpc("list_add", { p_kind: opts.kind, p_target: String(opts.target), p_label: label, p_claim: mineBox.checked });
      S.busy = false; addBtn.disabled = false;
      if(error){ msg.textContent = T("fail"); return; }
      input.value = ""; mineBox.checked = false; input.focus();
      await load();
    }
    addBtn.addEventListener("click", add);
    input.addEventListener("keydown", (e)=>{ if(e.key === "Enter" && !e.isComposing){ e.preventDefault(); add(); } });
    root.hidden = true;
    box.replaceChildren(root);
    load();
    // 別人認領或新增：開著的時候定時重讀（不另外開即時連線，行程頁沒有 supabase-js）
    const tick = setInterval(()=>{ if(!root.isConnected){ clearInterval(tick); return; } if(document.visibilityState === "visible" && document.activeElement !== input) load(); }, 30000);
    document.addEventListener("visibilitychange", ()=>{ if(root.isConnected && document.visibilityState === "visible") load(); });
    return { reload: load, el: root };
  }

  window.GList = { mount };
})();
