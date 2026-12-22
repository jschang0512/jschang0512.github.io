/* home.js — /pt/home.html：沒登入就回登入頁；還沒裝到手機的，下面多一個安裝的按鈕 */
(function(){
  "use strict";
  const A = window.PtApp, el = (tag, props, ...kids)=>{ const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  function steps(){
    const li = (text)=> el("li", { textContent: text }), d = A.sheet("加到 iPhone 主畫面", el("h2", { textContent: "加到 iPhone 主畫面" }),
      el("ol", { className: "steps" }, li("用 Safari 打開這一頁"), li("按分享（方框加向上箭頭）；新版要先按「⋯」"), li("選「加入主畫面」，再按「加入」")),
      el("p", { textContent: "第一次從主畫面打開，要再登入一次。" }), el("div", { className: "shot-b" }, el("button", { type: "button", className: "btn", textContent: "知道了", onclick: ()=> d.leave() })));
  }
  window.SalaryLock.unlock().then(()=>{
    if(A.installed) return;
    const get = document.getElementById("get");
    if(!A.ios) get.append(el("a", { className: "btn line", href: "pt.apk" + (A.inApp ? "?openExternalBrowser=1" : ""), textContent: "下載 Android App" }));   // LINE 看到這個參數會改用外面的瀏覽器開
    if(!A.android) get.append(el("button", { type: "button", className: "btn line", textContent: "加到 iPhone 主畫面", onclick: steps }));
    get.hidden = false;
  });
})();
