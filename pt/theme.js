/* theme.js — 深色、淺色。沒按過就跟著裝置；按過的記在自己的瀏覽器（localStorage "salary-theme"）。放在 <head> 先跑，畫面才不會閃一下。 */
(function(){
  "use strict";
  const KEY = "salary-theme", root = document.documentElement, dark = matchMedia("(prefers-color-scheme: dark)"), sys = ()=> dark.matches ? "dark" : "light";
  let own = ""; try{ own = localStorage.getItem(KEY) || ""; }catch(e){}
  if(own !== "dark" && own !== "light") own = "";
  function show(){
    const now = own || sys(), b = document.getElementById("theme"); root.dataset.theme = now;
    if(b){ const t = now === "dark" ? "換成淺色" : "換成深色"; b.setAttribute("aria-label", t); b.title = t; }
    // 手機最上面那一條跟著換色
    const m = document.querySelector("meta[name=theme-color]"), cap = window.Capacitor; if(m) m.content = now === "dark" ? "#13161d" : "#eef0f3";
    if(cap && cap.isNativePlatform && cap.isNativePlatform()) cap.nativePromise("SystemBars", "setStyle", { style: now === "dark" ? "DARK" : "LIGHT" }).catch(()=>{});
  }
  show(); dark.addEventListener("change", show);
  addEventListener("DOMContentLoaded", ()=>{
    show(); const b = document.getElementById("theme"); if(!b) return;
    b.addEventListener("click", ()=>{
      own = root.dataset.theme === "dark" ? "light" : "dark"; if(own === sys()) own = "";   // 換回跟裝置一樣，就繼續跟著裝置
      try{ if(own) localStorage.setItem(KEY, own); else localStorage.removeItem(KEY); }catch(e){}
      show(); if(window.PtApp) window.PtApp.play(b, "turn");
    });
  });
})();
