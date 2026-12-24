/* calc.js — /pt/salary.html 的計算：讀班表、讀人資打卡紀錄、算每天的時數和倍率。全部是純函式，不碰畫面也不上網。
   檢查：node --test pt/tests/salary-test.mjs
   這個檔案是公開的：不要把姓名、員編、時薪或任何人的班寫在這裡。

   時間一律用「從 0 點起的分鐘」；一段班是 [開始, 結束]。
   一天的種類：W 工作日、T 休息日、O 例假日、H 國定假日。 */
(function(root, make){
  if(typeof module === "object" && module.exports) module.exports = make(); else root.SalaryCalc = make();
})(typeof self !== "undefined" ? self : this, function(){
  "use strict";
  const WEEK = "日一二三四五六";
  const pad = (n)=> String(n).padStart(2, "0");
  const isoOf = (y, m, d)=> y + "-" + pad(m) + "-" + pad(d);
  const dow = (y, m, d)=> new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const daysIn = (y, m)=> new Date(Date.UTC(y, m, 0)).getUTCDate();
  const round2 = (n)=> Math.round(n * 100) / 100;

  /* ---------- 文字 ---------- */
  // 全形數字和符號換成半形，奇怪的空白換成一般空白（保留 tab 和換行）
  function clean(text){
    return String(text || "").replace(/\r\n?/g, "\n")
      .replace(/[０-９]/g, (c)=> String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/（/g, "(").replace(/）/g, ")").replace(/：/g, ":").replace(/／/g, "/")
      .replace(/[\u00a0\u2002-\u200a\u3000]/g, " ").replace(/[\u200b\ufeff]/g, "");
  }
  const hm = (t)=> pad(Math.floor(t / 60)) + pad(t % 60);
  const clock = (t)=> pad(Math.floor(t / 60)) + ":" + pad(t % 60);
  const rangeText = (list, glue = "/")=> list.map(([a, b])=> hm(a) + "-" + hm(b)).join(glue);

  // 「18:00–22:00」「1800-2200」「0830-1300/1830-2230」→ [[1080, 1320], …]
  function parseRanges(text){
    const out = [];
    for(const m of clean(text).matchAll(/(?<!\d)(\d{1,2}):?(\d{2})\s*[-–—−~～至]\s*(\d{1,2}):?(\d{2})(?!\d)/g)){
      const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
      if(+m[2] < 60 && +m[4] < 60 && a < b && b <= 1440) out.push([a, b]);
    }
    return out.sort((x, y)=> x[0] - y[0]);
  }
  // 打卡的時間：「1818,2231」→ [1098, 1351]
  function parsePunches(text){
    const out = new Set();
    for(const m of clean(text).matchAll(/(?<!\d)([01]\d|2[0-3]):?([0-5]\d)(?!\d)/g)) out.add(+m[1] * 60 + +m[2]);
    return [...out].sort((a, b)=> a - b);
  }

  /* ---------- 班表 ---------- */
  // 一列一天：12/01（二）	夜診/假日	發1	18:00–22:00	✓	換班。沒有年份，用星期幾對出來。
  function parseRoster(text, year){
    const s = clean(text), hits = [...s.matchAll(/(?:^|\n)[ \t]*(?:(\d{2,4})[\/.\-年])?(\d{1,2})[\/月](\d{1,2})日?[ \t]*(?:\([ ]*([日一二三四五六])[ ]*\))?(?=\s|$)/g)];
    const rows = hits.map((m, i)=>{
      const rest = s.slice(m.index + m[0].length, i + 1 < hits.length ? hits[i + 1].index : s.length);
      const cut = rest.search(/\d{1,2}:?\d{2}\s*[-–—−~～至]\s*\d/), before = (cut < 0 ? rest : rest.slice(0, cut)).split(/\t|\n| {2,}/).map((x)=> x.trim()).filter(Boolean);
      return { y: m[1] ? +m[1] : 0, m: +m[2], d: +m[3], w: m[4] || "", ranges: parseRanges(rest), kind: before[0] || "", place: before[1] || "" };
    }).filter((r)=> r.m >= 1 && r.m <= 12 && r.d >= 1 && r.d <= 31);
    if(!rows.length) return [];
    const fits = (y)=> rows.every((r)=> r.d <= daysIn(y, r.m) && (!r.w || WEEK[dow(y, r.m, r.d)] === r.w));
    const base = year || new Date().getFullYear(), y = [base, base + 1, base - 1].find(fits) || base;
    const days = new Map();
    for(const r of rows){
      const yy = r.y ? (r.y < 1000 ? r.y + 1911 : r.y) : y;
      if(r.d > daysIn(yy, r.m)) continue;
      const iso = isoOf(yy, r.m, r.d), old = days.get(iso);
      if(old){   // 同一天第二筆：時間錯開是兩段班，重疊就是改過的班，用後面這筆
        const stay = old.ranges.filter((a)=> !r.ranges.some((b)=> a[0] < b[1] && b[0] < a[1]));
        old.place = stay.length || !r.ranges.length ? [...new Set([old.place, r.place])].filter(Boolean).join("、") : r.place;
        old.ranges = stay.concat(r.ranges).sort((a, b)=> a[0] - b[0]);
      }
      else days.set(iso, { iso, ranges: r.ranges, place: r.place, kind: r.kind });
    }
    return [...days.values()].sort((a, b)=> a.iso < b.iso ? -1 : 1);
  }

  /* ---------- 人資系統 ---------- */
  const kindOf = (shift)=> /正常班/.test(shift) ? "W" : /^O(?=\s|$)|例假/.test(shift) ? "O" : /^T(?=\s|$)|休息日/.test(shift) ? "T" : /^H(?=\s|$)|國定/.test(shift) ? "H" : "W";
  // 一筆：…姓名	115/11/02(一)	班別	刷卡	出卡	異常	請假	加班	刷卡資料	補刷卡。前面的單位、員編、姓名都不讀。
  function parseHR(text){
    const s = clean(text), hits = [...s.matchAll(/(?<!\d)(\d{2,4})\/(\d{1,2})\/(\d{1,2})\s*\(\s*([日一二三四五六])\s*\)/g)], days = new Map();
    hits.forEach((m, i)=>{
      const y = +m[1] < 1000 ? +m[1] + 1911 : +m[1], mo = +m[2], d = +m[3];
      if(mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return;
      const rest = s.slice(m.index + m[0].length, i + 1 < hits.length ? hits[i + 1].index : s.length);
      const line = rest.split("\n").find((x)=> x.trim()) || "";
      let shift, punches, leave = "";
      if((line.match(/\t/g) || []).length >= 3){
        const c = line.replace(/^ *\t/, "").split("\t").map((x)=> x.trim());
        shift = c[0]; leave = c[4] || ""; punches = parsePunches([c[1], c[2], c[6], c[7]].join(" "));
      } else {   // 貼過來沒有 tab：第一段是班別，後面的四位數都當成打卡
        shift = line.trim().split(/ {2,}|\s(?=\d{4}(?!\d))/)[0]; punches = parsePunches(rest.slice(rest.indexOf(shift) + shift.length));
      }
      const iso = isoOf(y, mo, d), old = days.get(iso);
      if(old) old.punches = [...new Set(old.punches.concat(punches))].sort((a, b)=> a - b);
      else days.set(iso, { iso, shift, kind: kindOf(shift), punches, leave });
    });
    return [...days.values()].sort((a, b)=> a.iso < b.iso ? -1 : 1);
  }
  // 貼上來的是哪一種
  // 考勤彙總表每一列的日期前面是「部門、員工編號、姓名」。只有一個人才算數，好幾個人的表不猜。給 { no, name } 或 null
  function whoIn(text){
    const s = clean(text), found = new Map(); let from = 0;
    for(const m of s.matchAll(/(?<!\d)\d{2,4}\/\d{1,2}\/\d{1,2}\s*\(\s*[日一二三四五六]\s*\)/g)){
      const w = /(?:^|\s)([A-Za-z]{0,2}\d{4,10})\s+([^\s\d][^\d\t\n]{0,39}?)\s*$/.exec(s.slice(from, m.index)); from = m.index + m[0].length;
      if(w) found.set(w[1] + " " + w[2], { no: w[1], name: w[2] });
    }
    return found.size === 1 ? [...found.values()][0] : null;
  }
  const guessType = (text)=> parseHR(text).length ? "hr" : parseRoster(text).length ? "roster" : "";

  /* ---------- 休息和時數 ---------- */
  // 門診的時刻表每個位置都對過：休多久只看班多長、平日還是假日（六、日、國定假日）。known 是時刻表上真的有的長度。
  function breakOf([a, b], off){
    const len = (b - a) / 60;
    if(len <= 5) return { min: 0, known: true };
    if(off) return { min: len >= 12 ? 60 : 30, known: len === 8 || len === 9 || len === 12 };
    return { min: len >= 9 ? 60 : 30, known: len === 8 || len === 9 };
  }
  const span = (list)=> list.reduce((n, [a, b])=> n + b - a, 0);
  // 每一段班各扣了幾分鐘休息。自己改過總數的，從最長的那一段開始扣
  function cutsOf(plan, mins, rest){
    if(mins.reduce((n, x)=> n + x, 0) === rest) return mins;
    const out = plan.map(()=> 0), len = (i)=> plan[i][1] - plan[i][0]; let left = rest;
    for(const i of plan.map((_, i)=> i).sort((a, b)=> len(b) - len(a))){ out[i] = Math.min(left, len(i)); left -= out[i]; }
    return out;
  }
  // 8 小時內最小單位是 0.5 小時，滿 8 小時以後才照分鐘算。對不上只用紅色提醒，時數照實際的，不幫人改（使用者指定）
  // 這一格倍率是不是 8 小時內的：工作日 1 倍、國定假日 2 倍、休息日 1.34 和 1.67
  const TIMES = { n: "1", g: "1.34", h: "1.67", i: "2.67", j: "2" }, inEight = (kind, c)=> c === "n" || c === "j" || (kind === "T" && c !== "i");
  // 倍率照「加班費計算標準」：工作日第 9、10 小時 1.34，第 11、12 小時 1.67；
  // 休息日不到 4／8／12 小時算 4／8／12，前 2 小時 1.34、第 3 到 8 小時 1.67、第 9 小時起 2.67；國定假日 2 倍，不到 8 小時算 8。
  function split(kind, h){
    const o = { n: 0, g: 0, h: 0, i: 0, j: 0 };
    if(h <= 0) return o;
    if(kind === "T"){ const up = h <= 4 ? 4 : h <= 8 ? 8 : 12; o.g = 2; o.h = Math.min(6, up - 2); o.i = up - 8 > 0 ? up - 8 : 0; return o; }
    if(kind === "H") o.j = 8; else o.n = Math.min(8, h);
    o.g = round2(Math.min(2, Math.max(0, h - 8))); o.h = round2(Math.max(0, h - 10));
    return o;
  }

  /* ---------- 對打卡 ---------- */
  // 每一次打卡算給最近的上班或下班時間；一段班的上班取最早、下班取最晚。
  // 兩段班中間沒有打卡，但頭尾都有，就當作一直都在。
  function match(plan, punches){
    const ins = plan.map(()=> null), outs = plan.map(()=> null);
    for(const p of punches){
      let best = null;
      plan.forEach(([a, b], i)=>{ for(const [side, t] of [["in", a], ["out", b]]){ const d = Math.abs(p - t); if(!best || d < best.d) best = { d, i, side }; } });
      if(best.side === "in") ins[best.i] = ins[best.i] === null ? p : Math.min(ins[best.i], p);
      else outs[best.i] = outs[best.i] === null ? p : Math.max(outs[best.i], p);
    }
    for(let i = 0; i + 1 < plan.length; i++) if(outs[i] === null && ins[i + 1] === null && ins[i] !== null){ outs[i] = plan[i][1]; ins[i + 1] = plan[i + 1][0]; }
    return plan.map((r, i)=> ({ plan: r, in: ins[i], out: outs[i] }));
  }
  const upTo = (t)=> Math.ceil(t / 30) * 30, downTo = (t)=> Math.floor(t / 30) * 30;
  // 只有打卡、沒有班表：兩次一段，往內取半小時
  function guessPlan(punches){
    const out = [];
    for(let i = 0; i + 1 < punches.length; i += 2){ const a = upTo(punches[i]), b = downTo(punches[i + 1]); if(b - a >= 60) out.push([a, b]); }
    return out;
  }

  // 日期固定的國定假日，遇到星期日補在星期一。農曆的（春節、端午、中秋）和清明看人資紀錄。
  const FIXED = { "1-1": "元旦", "2-28": "和平紀念日", "4-4": "兒童節", "5-1": "勞動節", "9-28": "教師節", "10-10": "國慶日", "10-25": "臺灣光復節", "12-25": "行憲紀念日" };
  function holiday(y, m, d){
    if(FIXED[m + "-" + d]) return dow(y, m, d) === 0 ? "" : FIXED[m + "-" + d];
    if(dow(y, m, d) !== 1) return "";
    const p = new Date(Date.UTC(y, m - 1, d - 1)), name = FIXED[(p.getUTCMonth() + 1) + "-" + p.getUTCDate()];
    return name ? name + "補假" : "";
  }

  /* ---------- 整個月 ---------- */
  // months：貼上來的資料裡有哪些月份
  function months(roster, hr){
    const set = new Set([...roster, ...hr].map((x)=> x.iso.slice(0, 7)));
    return [...set].sort();
  }
  /* opt = { ym:"2026-12", roster:[], hr:[], today:"2026-12-23", edits:{ iso:{ kind, plan, act, rest, job, k } } }
     edits 的 k 是自己填的各倍率時數 { n, g, h, i, j }，有填就不照規則分
     回傳 { y, m, days:[…], sum, notes:[…] }；每一天的 notes 是 { level:"bad"|"warn", text, fix } */
  function build(opt){
    const y = +opt.ym.slice(0, 4), m = +opt.ym.slice(5, 7), edits = opt.edits || {}, today = opt.today;
    const R = new Map(opt.roster.map((x)=> [x.iso, x])), P = new Map(opt.hr.map((x)=> [x.iso, x]));
    const hasRoster = opt.roster.some((x)=> x.iso.slice(0, 7) === opt.ym), hasHR = opt.hr.some((x)=> x.iso.slice(0, 7) === opt.ym);
    const days = [], notes = [];
    for(let d = 1; d <= daysIn(y, m); d++){
      const iso = isoOf(y, m, d), w = dow(y, m, d), r = R.get(iso), p = P.get(iso), e = edits[iso] || {}, say = [], fest = holiday(y, m, d), punches = p ? p.punches : [];
      // 預排
      let plan = r ? r.ranges : [], guessed = false;
      if(!e.plan && !e.act && !plan.length && punches.length){
        const g = guessPlan(punches);
        if(!hasRoster && g.length){ plan = g; guessed = true; say.push({ level: "warn", text: "沒有班表，先照打卡推成 " + rangeText(g) + "。" }); }
        else say.push({ level: "bad", text: "有打卡 " + punches.map(clock).join("、") + "，但班表沒有這天的班，請確認。", fix: g.length ? { text: "加上 " + rangeText(g), set: { plan: g, act: g } } : null });
      }
      // 實際上班時段一定跟預排一樣，只有預排能改（使用者指定）。edits 的 act 只用來記「沒問題，確認過了」
      const base = plan; if(e.plan) plan = e.plan; else if(e.act) plan = e.act;
      // 種類
      let kind = "W";
      if(e.kind) kind = e.kind;
      else if(p && p.kind !== "W") kind = p.kind;
      else if(fest && !plan.length){ kind = "H"; if(p) say.push({ level: "warn", text: fest + "，人資紀錄沒有標，先填 H。" }); }
      else if(fest) say.push({ level: "warn", text: fest + "有班，人資紀錄沒有標國定假日，先當一般工作日。", fix: { text: "改成國定假日（2 倍）", set: { kind: "H" } } });
      else if(!p && w === 0 && !plan.length) kind = "O";
      const off = w === 0 || w === 6 || kind === "H";
      if(plan.length && !e.kind){
        if(kind === "T") say.push({ level: "warn", text: "休息日有班，照表單規則算休息日加班。", fix: { text: "改成工作日", set: { kind: "W" } } });
        if(kind === "O") say.push({ level: "bad", text: "例假日有班，表單沒有這種算法，請確認。", fix: { text: "改成工作日", set: { kind: "W" } } });
      }
      // 實際。打卡跟班表對不上時不替人決定：時段照班表不動，不扣、不補、不歸零，只說要確認（使用者指定）
      let act = [], state = "none";
      const sure = { text: "沒問題", set: { act: plan } };
      if(e.act){ act = plan; state = "edit"; }
      else if(plan.length && guessed){ act = plan; state = "guess"; }
      else if(plan.length && !hasHR){ act = plan; state = "plan"; }
      else if(plan.length && !punches.length && iso >= today){ act = plan; state = "plan"; }
      else if(plan.length && !punches.length){
        state = "miss"; act = plan;
        say.push({ level: "bad", text: (p ? "這天沒有打卡" + (p.leave ? "，請假欄寫「" + p.leave + "」" : "") : "人資紀錄沒有貼到這天") + "，請確認。", fix: sure });
      }
      else if(plan.length){
        state = "ok";
        for(const x of match(plan, punches)){
          const [a, b] = x.plan, late = x.in !== null && x.in > a, early = x.out !== null && x.out < b;
          if(x.in === null || x.out === null){
            if(iso >= today && x.out === null && x.in !== null){ act.push(x.plan); state = "plan"; continue; }   // 今天還沒下班
            state = "miss"; act.push(x.plan);
            say.push({ level: "bad", text: (x.in === null && x.out === null ? hm(a) + "-" + hm(b) + " 沒有打卡" : x.in === null ? "少了上班的打卡" : "少了下班的打卡") + "，請確認。", fix: sure });
          } else if(late || early){
            state = "late"; act.push(x.plan);
            say.push({ level: "bad", text: [late ? clock(x.in) + " 才上班打卡，晚了 " + (x.in - a) + " 分鐘" : "", early ? clock(x.out) + " 就下班打卡，早了 " + (b - x.out) + " 分鐘" : ""].filter(Boolean).join("；") + "，請確認。", fix: sure });
          } else act.push(x.plan);
        }
      }
      // 休息：改短了沿用班表那一段原本的休息，縮到 5 小時以下就不扣；改長了照新的長度，但不會比原本少
      const restOf = (x)=>{
        const own = breakOf(x, off), was = base.find(([a, b])=> x[0] < b && a < x[1]); if(!was || x[1] - x[0] <= 300) return own;
        const old = breakOf(was, off); if(x[0] >= was[0] && x[1] <= was[1]) return old;
        const min = Math.max(old.min, own.min); return { min, known: old.known && min === old.min };
      };
      const rests = plan.map(restOf), rest = typeof e.rest === "number" ? e.rest : rests.reduce((n, x)=> n + x.min, 0);
      if(typeof e.rest !== "number" && rests.some((x)=> !x.known)) say.push({ level: "warn", text: "時刻表沒有這麼長的班，先扣 " + rest + " 分鐘休息，請確認。" });
      const mins = Math.max(0, span(plan) - rest), planH = round2(mins / 60), actH = planH;
      const type = kind === "O" ? "W" : kind, rule = split(type, actH), k = e.k ? Object.assign({ n: 0, g: 0, h: 0, i: 0, j: 0 }, e.k) : rule;
      const odd = e.k ? Object.keys(k).filter((c)=> inEight(type, c) && k[c] * 2 % 1).map((c)=> "×" + TIMES[c] + " 是 " + k[c] + " 小時").join("、") : type !== "H" && mins < 480 && mins % 30 ? "現在是 " + (mins < 60 ? "" : Math.floor(mins / 60) + " 小時 ") + mins % 60 + " 分" : "";
      if(odd) say.push({ level: "bad", red: true, text: "8 小時內最小單位是 0.5 小時，" + odd + "，請確認。" });
      const all = (o)=> round2(o.n + o.g + o.h + o.i + o.j);
      if(e.k && all(k) !== all(rule)) say.push({ level: "warn", text: "各倍率加起來是 " + all(k) + " 小時，照規則是 " + all(rule) + " 小時，請確認。", fix: { text: "照規則算", set: { k: null } } });
      days.push({ d, iso, w, kind, fest, plan, act, rest, cuts: cutsOf(plan, rests.map((x)=> x.min), rest), planH, actH, k, punches, place: r ? r.place : "", job: (e.job || "").trim(), shift: p ? p.shift : "", state, edited: !!edits[iso], same: Object.keys(e).join() === "act" && rangeText(plan) === rangeText(base), own: !!e.k, known: !!p, notes: say });
    }
    // 表單規定每七天要有 T 和 O：完整的一週（日到六）少了就提醒
    if(hasHR) for(let i = 0; i + 6 < days.length; i++) if(days[i].w === 0){
      const wk = days.slice(i, i + 7), lack = ["T", "O"].filter((c)=> !wk.some((x)=> x.kind === c));
      if(lack.length && wk.every((x)=> x.known)) notes.push({ level: "warn", text: m + "/" + wk[0].d + "–" + m + "/" + wk[6].d + " 這週沒有 " + lack.join("、") + "。" });
    }
    const gone = hasHR ? days.filter((x)=> !x.known) : [];
    if(gone.length) notes.push({ level: "warn", text: "人資紀錄少了 " + gone.map((x)=> m + "/" + x.d).join("、") + "，這幾天的 T、O、H 可能沒填到。" });
    const sum = days.reduce((s, x)=>{ s.plan += x.planH; for(const c in x.k) s[c] += x.k[c]; return s; }, { plan: 0, n: 0, g: 0, h: 0, i: 0, j: 0 });
    for(const c in sum) sum[c] = round2(sum[c]);
    return { y, m, days, sum, notes, hasRoster, hasHR };
  }

  /* ---------- 統計 ---------- */
  // 一段班是哪一種：白班、夜診、週六班跟預排班表同一套，星期日和國定假日算假日班。下午 5 點以後開始的是夜診
  const sortOf = (x, a)=> x.kind === "H" || x.w === 0 ? "off" : x.w === 6 ? "sat" : a >= 1020 ? "night" : "day";
  /* 只整理 build 算好的結果，不另外判斷。時數是上班時數（扣掉休息），不是計薪時數。
     回傳 { days, ahead, hours, paid, rest, streak, sorts:[{ key, times, hours }], weeks:[{ from, to, days, hours, by:{ day, night, sat, off } }], places:[[位置, 天數]] } */
  function stats(book, today){
    const s = { days: 0, ahead: 0, hours: book.sum.plan, paid: round2(book.sum.n + book.sum.g + book.sum.h + book.sum.i + book.sum.j), rest: 0, streak: 0, weeks: [] };
    const sorts = new Map(["day", "night", "sat", "off"].map((key)=> [key, { key, times: 0, hours: 0 }])), places = new Map(); let run = 0;
    for(const x of book.days){
      if(!s.weeks.length || x.w === 0) s.weeks.push({ from: x.d, to: x.d, days: 0, hours: 0, by: { day: 0, night: 0, sat: 0, off: 0 } });
      const wk = s.weeks[s.weeks.length - 1]; wk.to = x.d;
      if(!x.plan.length){ run = 0; continue; }
      s.days++; s.streak = Math.max(s.streak, ++run); s.rest += x.cuts.reduce((n, c)=> n + c, 0); wk.days++; wk.hours = round2(wk.hours + x.planH);
      if(x.iso > today || (x.iso === today && x.state === "plan")) s.ahead++;
      let left = x.planH;   // 最後一段拿剩下的，各種加起來才會剛好等於總時數
      x.plan.forEach(([a, b], i)=>{ const o = sorts.get(sortOf(x, a)), n = i === x.plan.length - 1 ? left : round2((b - a - x.cuts[i]) / 60); left = round2(left - n); o.times++; o.hours = round2(o.hours + n); wk.by[o.key] = round2(wk.by[o.key] + n); });
      for(const name of new Set(x.place.split("、").filter(Boolean))) places.set(name, (places.get(name) || 0) + 1);
    }
    s.sorts = [...sorts.values()].filter((o)=> o.times); s.places = [...places].sort((a, b)=> b[1] - a[1]);
    return s;
  }

  // 跟表單的公式一樣，每一欄各自四捨五入。form = { wage, bonus1, bonus2 }
  function pay(sum, form){
    const r = (x)=> Math.round(x + 1e-6), w = form.wage;
    const n = r(sum.n * w), g = r(sum.g * w * 1.34), h = r(sum.h * w * 1.67), i = r(sum.i * w * 2.67), j = r(sum.j * w * 2), work = n + g + h + i + j;
    return { n, g, h, i, j, work, total: work + form.bonus1 + form.bonus2 };
  }

  // 表單上每一天要填的格子
  function cells(day, job){
    const has = day.plan.length > 0, mark = day.kind === "W" ? "" : day.kind, v = (n)=> n || null, t = (list)=> rangeText(list, "/\n");
    return {
      B: has ? (mark && mark !== "O" ? mark + " " : "") + t(day.plan) : mark || null, C: v(day.planH), D: has || day.act.length ? day.job || job || null : null,
      E: day.act.length ? t(day.act) : null, F: v(day.k.n), G: v(day.k.g), H: v(day.k.h), I: v(day.k.i), J: v(day.k.j)
    };
  }

  return { WEEK, clean, hm, clock, rangeText, parseRanges, parsePunches, parseRoster, parseHR, whoIn, guessType, breakOf, split, match, guessPlan, holiday, months, build, stats, pay, cells, daysIn, round2 };
});
