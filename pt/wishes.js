/* wishes.js — 預排班表的規則，畫面在 schedule.js。平日可以選白班、夜診，週六選週六班，週日沒有。
   一個月的選擇是一串代號：日期加班別，例如 05d、05n、09s。 */
(function(root, make){ const api = make(); if(typeof module === "object" && module.exports) module.exports = api; else root.PtWishes = api; })(this, function(){
  "use strict";
  const NAME = { d: "白班", n: "夜診", s: "週六班" }, p2 = (n)=> String(n).padStart(2, "0");
  const dow = (ym, d)=> new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1, d)).getUTCDay(), daysIn = (ym)=> new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate();
  const addMonths = (ym, n)=>{ const t = +ym.slice(0, 4) * 12 + +ym.slice(5) - 1 + n; return Math.floor(t / 12) + "-" + p2(t % 12 + 1); };
  const kindsOn = (ym, d)=>{ const w = dow(ym, d); return w === 0 ? [] : w === 6 ? ["s"] : ["d", "n"]; };
  const code = (d, k)=> p2(d) + k;
  const clean = (ym, list)=> [...new Set(Array.isArray(list) ? list : [])].filter((c)=> /^\d\d[dns]$/.test(c) && +c.slice(0, 2) >= 1 && +c.slice(0, 2) <= daysIn(ym) && kindsOn(ym, +c.slice(0, 2)).includes(c[2])).sort();
  // 一整排：這個月某個星期幾的同一種班；from 以前的不算（過去的日子不能選）
  const column = (ym, w, k, from)=> Array.from({ length: daysIn(ym) }, (_, i)=> i + 1).filter((d)=> dow(ym, d) === w && kindsOn(ym, d).includes(k) && ym + "-" + p2(d) >= (from || "")).map((d)=> code(d, k));
  // 備註：每種班一句，沒寫就是「全排」（選的日子都可以排）
  const ALL = "全排", cleanNotes = (o)=> Object.fromEntries(["n", "d", "s"].map((k)=> [k, String(o && typeof o[k] === "string" ? o[k] : "").replace(/\s+/g, " ").trim().slice(0, 80) || ALL]));
  // 圖片上要寫哪幾種的備註：有選那種班，或自己改過備註
  const notesFor = (picks, notes)=> ["n", "d", "s"].filter((k)=> notes[k] !== ALL || picks.some((c)=> c[2] === k));
  // 「白班 2、夜診 3」
  const words = (picks)=> Object.keys(NAME).map((k)=> [NAME[k], picks.filter((c)=> c[2] === k).length]).filter(([, n])=> n).map(([t, n])=> t + " " + n).join("、");

  /* ---------- 國定假日和補假 ----------
     農曆的日子逐年列：初一、端午、中秋、清明。用新月和太陽位置核對過；不能用瀏覽器內建的農曆，2027 和 2030 年的初一會差一天。 */
  const LUNAR = { 2026: "0217 0619 0925 0405", 2027: "0206 0609 0915 0405", 2028: "0126 0528 1003 0404", 2029: "0213 0616 0922 0404", 2030: "0203 0605 0912 0405", 2031: "0123 0624 1001 0405",
    2032: "0211 0612 0919 0404", 2033: "0131 0601 0908 0404", 2034: "0219 0620 0927 0405", 2035: "0208 0610 0916 0405", 2036: "0128 0530 1004 0404" };
  const LAST = Math.max(...Object.keys(LUNAR)) + "-12", made = new Map();   // 月曆最遠到這個月
  // 一年的假日：{ 第幾天: { name, short } }。逢週六補前一個上班日、逢週日補後一個上班日；春節都往後補；兒童節和清明同一天，改放前一天（週四則後一天）
  function year(y){
    if(made.has(y)) return made.get(y);
    const day = (md)=> Date.UTC(y, +md.slice(0, 2) - 1, +md.slice(2)) / 864e5, wd = (n)=> (n + 4) % 7, out = new Map(), base = [], [ny, dragon, moon, tomb] = LUNAR[y] ? LUNAR[y].split(" ").map(day) : [];
    const add = (n, name, short)=>{ base.push([n, name]); out.set(n, { name, short: short || name }); };
    add(day("0101"), "元旦"); add(day("0228"), "和平紀念日", "228"); add(day("0501"), "勞動節"); add(day("0928"), "教師節"); add(day("1010"), "國慶日"); add(day("1025"), "臺灣光復節", "光復節"); add(day("1225"), "行憲紀念日", "行憲日");
    const same = tomb === day("0404"); if(!same) add(day("0404"), "兒童節");
    if(ny){ add(dragon, "端午節"); add(moon, "中秋節"); add(tomb, "清明節"); if(same) out.set(tomb, { name: "兒童節、清明節", short: "清明節" }); }
    const free = (n, step)=>{ while(wd(n) === 0 || wd(n) === 6 || out.has(n)) n += step; return n; }, extra = (n, name)=> out.set(n, { name: name + "補假", short: "補假" });
    if(ny){ ["小年夜", "除夕", "春節初一", "春節初二", "春節初三"].forEach((name, i)=> out.set(ny - 2 + i, { name, short: name.slice(-3).replace("節", "") })); for(let n = ny - 2; n <= ny + 2; n++) if(wd(n) === 0 || wd(n) === 6) extra(free(ny + 3, 1), "春節"); }
    for(const [n, name] of base) if(wd(n) === 6) extra(free(n, -1), name); else if(wd(n) === 0) extra(free(n, 1), name);
    if(same){ const n = tomb + (wd(tomb) === 4 ? 1 : -1); extra(free(n, wd(n) === 0 ? 1 : -1), "兒童節"); }
    const next = Date.UTC(y + 1, 0, 1) / 864e5; if(wd(next) === 6) extra(next - 1, "元旦");
    made.set(y, out); return out;
  }
  const holiday = (ym, d)=> year(+ym.slice(0, 4)).get(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1, d) / 864e5) || null;
  return { LAST, holiday, NAME, dow, daysIn, addMonths, kindsOn, code, column, clean, words, ALL, cleanNotes, notesFor };
});
