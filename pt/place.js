/* place.js — 時刻表上的一個位置：薪資申請單（點班表上的位置）和時刻表頁共用。
   內容在加密的 vault.json（原檔 private/positions.json），這個檔案是公開的，不能寫進任何位置的工作。 */
(function(root, make){ const api = make(); if(typeof module === "object" && module.exports) module.exports = api; else root.PtPlace = api; })(this, function(){
  "use strict";
  const from = (p)=> p.blocks[0][0], to = (p)=> p.blocks[p.blocks.length - 1][1], hours = (p)=> p.shift || from(p) + "–" + to(p);
  const at = (p, t)=> p.blocks.find((b)=> b[0] <= t && t < b[1]), off = (b)=> b[2].length === 1 && b[2][0] === "休息";
  const min = (t)=> Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  // 班表寫「窗1」，時刻表寫「窗一」（假的名稱）
  const same = (s)=> String(s).normalize("NFKC").replace(/\s/g, "").replace(/[1-9]/g, (c)=> "一二三四五六七八九"[c - 1]);
  const dayKey = (x)=> x.kind === "H" ? "國定假日" : x.w === 0 ? "週日" : x.w === 6 ? "週六" : "平日";
  /* 班表上的位置對到時刻表的哪一個。名字一樣還不夠，時間也要有一半以上對得上：
     夜診也有同名的位置，但時刻表只到下班，那是另一種工作，不能給錯的。x 是 calc.js 的一天 */
  function find(D, x, name){
    const d = D && D.days.find((q)=> q.key === dayKey(x)), p = d && name && d.list.find((q)=> same(q.name) === same(name)); if(!p) return null;
    const a = min(from(p)), b = min(to(p)), all = x.plan.reduce((n, r)=> n + r[1] - r[0], 0), both = x.plan.reduce((n, r)=> n + Math.max(0, Math.min(r[1], b) - Math.max(r[0], a)), 0);
    return all && both * 2 >= all ? { p, day: d.key } : null;
  }

  function el(tag, cls, ...kids){ const e = document.createElement(tag); if(cls) e.className = cls; e.append(...kids.filter((k)=> k !== null)); return e; }
  function doList(items){
    const numbered = items.some((x)=> /^\d\. /.test(x));
    return el("ul", "do", ...items.map((x)=>{ const m = /^(\d\.) (.*)$/.exec(x); return m ? el("li", "", el("i", "", m[1]), el("span", "", m[2])) : el("li", numbered && /^(若|請)/.test(x) ? "sub" : "", el("span", "", x)); }));
  }
  // 整天的時段；now：現在幾點，標出正在做的那一段。不是今天就不給
  const plan = (p, now)=> [el("ol", "plan", ...p.blocks.map((b)=>{ const on = !!now && b[0] <= now && now < b[1]; return el("li", [off(b) ? "off" : "", on ? "is-now" : ""].join(" ").trim(), el("span", "when", b[0] + "–" + b[1], on ? el("b", "", "現在") : null), doList(b[2])); })),
    p.more ? el("div", "more", el("h3", "", p.more.title), doList(p.more.items)) : null].filter(Boolean);
  return { from, to, hours, at, off, find, doList, plan };
});
