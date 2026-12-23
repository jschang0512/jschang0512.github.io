/* human.js — 登入頁的 Cloudflare 機器人檢查（Turnstile）。只有登入頁載入，其他頁沒有外面的程式。
   這裡只負責拿到一張「通過了」的票；票是真是假由伺服器的 pt-login 去問 Cloudflare（見 scripts/edge-pt-login.ts）。
   SITE 是公開的，跟 Splitbill 登入同一組；密鑰只放在 Supabase 的 Edge Function 設定裡，不要寫進任何檔案。
   一張票只能用一次、5 分鐘有效（過期 Turnstile 會自己換新的）。 */
(function(){
  "use strict";
  const SITE = "0x4AAAAAAEQE4y-bR0R3tBgk", SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", WAIT = 20000, root = document.documentElement;
  let box = null, id = null, ticket = "", act = false, script = null, waiting = [];
  const settle = (why)=>{ const list = waiting; waiting = []; list.forEach((f)=> f(why)); };
  function load(){   // 載不到的話，下次按登入會再試一次
    return script || (script = new Promise((ok, no)=>{ const s = document.createElement("script"); s.src = SRC; s.onload = ()=> window.turnstile ? ok() : no(); s.onerror = no; document.head.append(s); }).catch(()=>{ script = null; settle("load"); throw new Error("load"); }));
  }
  function draw(){
    if(id !== null) window.turnstile.remove(id);
    ticket = ""; act = false;
    id = window.turnstile.render(box, { sitekey: SITE, action: "pt-login", language: "zh-tw", theme: root.dataset.theme === "dark" ? "dark" : "light", size: "flexible", "response-field": false,
      callback: (t)=>{ ticket = t; act = false; settle(""); }, "expired-callback": ()=>{ ticket = ""; }, "timeout-callback": ()=>{ ticket = ""; act = false; },
      "before-interactive-callback": ()=>{ act = true; settle("act"); }, "error-callback": ()=>{ ticket = ""; settle("fail"); return true; } });
  }
  const start = ()=> load().then(()=>{ if(id === null) draw(); });
  function mount(el){
    box = el; start().catch(()=>{});
    new MutationObserver(()=>{ if(id !== null) draw(); }).observe(root, { attributes: true, attributeFilter: ["data-theme"] });   // 換深淺色，小工具跟著換
  }
  // 拿一張票。拿不到就丟 load（載不出來）、act（要使用者自己按一下）、fail（沒過）
  async function take(){
    if(!ticket){
      if(act) throw new Error("act");
      const got = new Promise((ok, no)=>{ const t = setTimeout(()=> no(new Error("fail")), WAIT); waiting.push((why)=>{ clearTimeout(t); if(why) no(new Error(why)); else ok(); }); });
      start().catch(()=>{}); await got;
    }
    const t = ticket; ticket = ""; return t;
  }
  const again = ()=>{ ticket = ""; act = false; if(id !== null) window.turnstile.reset(id); };   // 票用掉了，換一張
  window.PtHuman = { mount, take, again };
})();
