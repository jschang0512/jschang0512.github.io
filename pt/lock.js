/* lock.js — /pt/ 的登入。網站是公開的，所以空白薪資單和時刻表不直接放上來，只放加密後的 vault.json；
   沒有金鑰就解不開，不是只把畫面遮住。金鑰和密碼（雜湊過的）在 Splitbill 資料庫的 app_config，外面讀不到：
   登入時送到伺服器的 pt-login（scripts/edge-pt-login.ts）：先過 Cloudflare 的機器人檢查，再核對密碼，對了才給金鑰，猜錯 10 次要等 10 分鐘。密碼不要寫進任何檔案。
   登入後記的是金鑰：預設關掉分頁就沒了，勾「記住這台裝置」才留著。加密用 pt/scripts/lock.mjs。
   登入頁叫 login()，其他頁叫 unlock()：沒登入就回登入頁，登入後再回到原本那一頁。 */
(function(root, make){ const api = make(); if(typeof module === "object" && module.exports) module.exports = api; else root.SalaryLock = api; })(this, function(){
  "use strict";
  const LOGIN = "https://ofevarwtqzvzrvhbanmf.supabase.co/functions/v1/pt-login", KEEP = "salary-key", WORK = "pt-work", PAGES = ["home", "salary", "positions", "schedule"];
  const b64 = (u8)=>{ let s = ""; for(let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s); };
  const un64 = (s)=> Uint8Array.from(atob(s), (c)=> c.charCodeAt(0));
  const aes = (key, use)=> crypto.subtle.importKey("raw", un64(key), "AES-GCM", false, [use]), aad = (id)=> new TextEncoder().encode("salary-vault-2 " + id);
  // files：{ 檔名: Uint8Array }；key：256 位元的金鑰（base64），id：這把金鑰的代號
  async function seal(files, id, key){
    const iv = crypto.getRandomValues(new Uint8Array(12)), plain = new TextEncoder().encode(JSON.stringify(Object.fromEntries(Object.entries(files).map(([k, v])=> [k, b64(v)]))));
    return { v: 2, id, iv: b64(iv), data: b64(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(id) }, await aes(key, "encrypt"), plain))) };
  }
  async function open(vault, key){   // 金鑰不對或內容被改過都會丟錯
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: un64(vault.iv), additionalData: aad(vault.id) }, await aes(key, "decrypt"), un64(vault.data));
    return Object.fromEntries(Object.entries(JSON.parse(new TextDecoder().decode(plain))).map(([k, v])=> [k, un64(v)]));
  }
  // { ok, id, key } 或 { ok: false, wait }、{ ok: false, human: false }
  async function check(password, token){
    const r = await fetch(LOGIN, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password, token }) });
    if(!r.ok) throw new Error("login " + r.status);
    return r.json();
  }

  /* ---------- 畫面 ---------- */
  const store = (name, fn)=>{ try{ return fn(window[name]); }catch(e){ return null; } };
  const both = (fn)=> ["sessionStorage", "localStorage"].map((n)=> store(n, fn));
  const forget = ()=> both((s)=> s.removeItem(KEEP));
  const kept = ()=> !!store("localStorage", (s)=> s.getItem(KEEP));   // 有沒有勾「記住這台裝置」
  function lock(){ forget(); store("localStorage", (s)=> s.removeItem(WORK)); location.replace("./"); }   // 薪資單做到一半的也清掉
  const has = ()=> both((s)=> s.getItem(KEEP)).some(Boolean);
  async function saved(vault){
    for(const v of both((s)=> s.getItem(KEEP))){
      const [id, key] = String(v || "").split(" ");
      if(key && id === vault.id) try{ return await open(vault, key); }catch(e){}
    }
    return null;
  }
  function el(tag, props, ...kids){ const e = document.createElement(tag); for(const k in props){ if(k === "text") e.textContent = props[k]; else if(k.startsWith("on")) e.addEventListener(k.slice(2), props[k]); else e.setAttribute(k, props[k]); } e.append(...kids); return e; }
  const heading = ()=> el("h1", null, el("img", { class: "logo", src: document.querySelector("link[rel=icon]").href.replace("icon.svg", matchMedia("(prefers-reduced-motion: reduce)").matches ? "icon.svg" : "logo.svg"), width: "72", height: "72", alt: "" }), el("span", { text: "北醫兼職藥師" }), " ", el("span", { text: "輔助工具" }));   // 固定，不跟著頁面換（使用者指定）
  function ask(gate, vault){
    return new Promise((resolve)=>{
      const err = el("p", { class: "gate-err", id: "gate-err", role: "alert" });
      const pw = el("input", { id: "gate-pw", type: "password", autocomplete: "current-password", autocapitalize: "none", spellcheck: "false", maxlength: "100", "aria-describedby": "gate-err", oninput: ()=>{ err.textContent = ""; pw.removeAttribute("aria-invalid"); } });
      const eye = el("button", { type: "button", class: "link", text: "顯示", "aria-pressed": "false", onclick: ()=>{ const on = pw.type === "password"; pw.type = on ? "text" : "password"; eye.textContent = on ? "隱藏" : "顯示"; eye.setAttribute("aria-pressed", String(on)); pw.focus(); } });
      const keep = el("input", { type: "checkbox", id: "gate-keep" }), btn = el("button", { type: "submit", class: "btn", text: "登入" });
      keep.checked = !!(window.PtApp && window.PtApp.installed);   // 裝在自己手機上的，先幫忙勾好；不勾的話每次打開都要登入
      const stay = (text)=>{ err.textContent = text; btn.disabled = false; btn.textContent = "登入"; }, bad = (text)=>{ stay(text); pw.setAttribute("aria-invalid", "true"); pw.focus(); pw.select(); };   // stay：密碼沒有錯，不要標紅
      const human = el("div", { class: "gate-human" });
      gate.replaceChildren(heading(), el("form", { onsubmit: async (e)=>{
        e.preventDefault(); if(btn.disabled) return;
        if(!pw.value.trim()){ bad("還沒輸入密碼。"); return; }
        btn.disabled = true; btn.textContent = "登入中…";
        let got, token;
        try{ token = await window.PtHuman.take(); }catch(x){ stay(x.message === "act" ? "請先完成下面的確認，再按登入。" : x.message === "load" ? "機器人檢查載不出來，檢查網路或關掉擋廣告的工具，再試一次。" : "機器人檢查沒過，再試一次。"); if(x.message === "fail") window.PtHuman.again(); return; }
        try{ got = await check(pw.value, token); }catch(x){ window.PtHuman.again(); stay("連不上，檢查網路後再試一次。"); return; }
        if(!got.ok) window.PtHuman.again();   // 票用過了，換一張
        if(got.human === false){ stay("機器人檢查沒過，再試一次。"); return; }
        if(!got.ok){ bad(got.wait ? "試太多次了，10 分鐘後再試。" : "密碼不對，再試一次。"); return; }
        try{ await open(vault, got.key); }catch(x){ bad("內容剛更新過，重新整理再試一次。"); return; }
        forget(); store(keep.checked ? "localStorage" : "sessionStorage", (s)=> s.setItem(KEEP, vault.id + " " + got.key));
        resolve();
      } }, el("label", { for: "gate-pw", text: "密碼" }), el("div", { class: "gate-pw" }, pw, eye), err,
        el("label", { class: "gate-keep" }, keep, el("span", { text: "記住這台裝置" }), el("small", { text: "自己的手機或電腦才勾" })), human, btn));
      window.PtHuman.mount(human); pw.focus();
    });
  }
  const stop = (gate, text)=> new Promise(()=>{ const app = document.getElementById("app"); if(app) app.hidden = true; gate.replaceChildren(heading(), el("p", { role: "alert", text }), el("button", { type: "button", class: "btn", text: "再試一次", onclick: ()=> location.reload() })); });
  // 讀不到就停在說明，不會往下走。cache："default" 用瀏覽器剛存好的（最多 10 分鐘前），"no-cache" 一定問過網站
  async function getVault(gate, cache){
    try{ const r = await fetch("vault.json", { cache }); if(r.status === 404) return stop(gate, "內容還沒放上來。"); if(!r.ok) throw 0; return await r.json(); }
    catch(e){ return stop(gate, "內容讀不到，檢查網路後再試一次。"); }
  }
  // 登入頁：登入過就直接進去。?to= 只認自己的頁面
  async function login(){
    const gate = document.getElementById("gate"), vault = await getVault(gate, "no-cache"), to = new URLSearchParams(location.search).get("to");
    if(!await saved(vault)){ forget(); await ask(gate, vault); }
    location.replace((PAGES.includes(to) ? to : "home") + ".html" + location.hash);
  }
  // 其他頁：登入過才會繼續，給 { 檔名: Uint8Array }。light：首頁用的，不等內容，有登入過就先開，換過金鑰才請人重新登入
  async function unlock(light){
    const page = location.pathname.split("/").pop().replace(/\.html$/, ""), out = ()=>{ forget(); location.replace("./" + (page === "home" || !PAGES.includes(page) ? "" : "?to=" + page) + location.hash); return new Promise(()=>{}); };
    document.getElementById("lock").addEventListener("click", lock);
    addEventListener("pageshow", (e)=>{ if(e.persisted && !has()) location.reload(); });   // 登出後按上一頁，不要再看到內容
    if(!has()) return out();
    const gate = document.getElementById("gate"); document.getElementById("app").hidden = false;
    if(light){ gate.remove(); fetch("vault.json", { cache: "no-cache" }).then((r)=> r.ok ? r.json() : null).then((v)=>{ if(v && !both((s)=> s.getItem(KEEP)).some((k)=> String(k || "").split(" ")[0] === v.id)) out(); }).catch(()=>{}); return {}; }
    const files = await saved(await getVault(gate, "default")) || await saved(await getVault(gate, "no-cache")); if(!files) return out();
    gate.remove(); return files;
  }
  return { seal, open, login, unlock, kept, b64, un64 };
});
