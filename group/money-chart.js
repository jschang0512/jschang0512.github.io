/* money-chart.js — /group/money.html 的圖：時間線（過去 → 現在 → 之後）、錢在哪裡的方塊圖、每次買股票的價格。
   圖是自己組的 SVG，裡面只放數字、日期和固定的字；使用者打的名字一律用 textContent。
   hide 是「隱藏金額」：圖形照畫，但不寫任何金額。 */
(function(){
  const C = window.MoneyCalc;
  const fmt = (n, d = 0)=> (n < 0 && Math.abs(n) >= .5 ? "−" : "") + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  // 圖上的金額：1 萬以上用萬
  const yText = (v)=> Math.abs(v) < 1e4 ? fmt(v) : fmt(v / 1e4, Number.isInteger(v / 1e4) || Math.abs(v) >= 1e6 ? 0 : 1) + " 萬";
  const n1 = (x)=> Number(x).toFixed(1);
  function svgEl(w, h, label, inner, cls){
    const box = document.createElement("div");
    box.innerHTML = `<svg class="m-chart ${cls || ""}" viewBox="0 0 ${w} ${h}" style="height:${h}px" role="img">${inner}</svg>`;
    box.firstChild.setAttribute("aria-label", label);
    return box.firstChild;
  }
  // 點、拖、滑過：回傳在圖裡的座標
  function track(svg, w, move){
    const at = (e)=>{ const r = svg.getBoundingClientRect(), k = w / r.width; move((e.clientX - r.left) * k, (e.clientY - r.top) * k); };
    svg.addEventListener("pointerdown", (e)=>{ at(e); if(svg.setPointerCapture) try{ svg.setPointerCapture(e.pointerId); }catch(x){} });
    svg.addEventListener("pointermove", (e)=>{ if(e.pointerType === "mouse" ? e.buttons : true) at(e); });
  }

  /* 時間線。pts 由左到右：{ t 第幾個月（可以有小數）, v, when: "past" | "now" | "next" }
     alt：試算的另一條線；goal：目標金額；marks：有變化的點（pts 的位置）；點上有 lo、hi 就畫出範圍；thin：點太多時只拿哪些來畫線（還是每一點都選得到）；leap：PageUp 一次跳幾點；axis：左邊要不要寫刻度 */
  function timeline({ w, h, pts, alt, goal, marks = [], axis, hide, label, at, pick, text, thin, leap = 12 }){
    const T = 26, B = 28, R = 18, vals = pts.concat(alt || []).flatMap((p)=> p.lo == null ? [p.v] : [p.v, p.lo, p.hi]).concat(goal && goal <= Math.max(...pts.map((p)=> p.hi == null ? p.v : p.hi)) * 1.6 ? [goal] : []);
    const tk = C.ticks(Math.min(0, ...vals), Math.max(1, ...vals), axis ? 4 : 3), lo = tk[0], hi = axis ? tk[tk.length - 1] : Math.max(...vals, 1) * 1.02;
    const L = axis && !hide ? 14 + 6.6 * Math.max(...tk.map((v)=> yText(v).replace(/ ?萬/, "萬萬").length)) : 18;
    const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + .5), X = (t)=> L + (t - t0) / (t1 - t0) * (w - L - R), Y = (v)=> T + (hi - v) / (hi - lo) * (h - T - B), zero = Y(0);
    const few = (list)=> thin ? list.filter((p, i)=> !i || i === list.length - 1 || thin(p)) : list, path = (list)=> "M" + list.map((p)=> n1(X(p.t)) + " " + n1(Y(p.v))).join("L");
    const area = (list)=> path(list) + `L${n1(X(list[list.length - 1].t))} ${n1(zero)}L${n1(X(list[0].t))} ${n1(zero)}Z`;
    const band = (list)=> { const x = few(list.filter((p)=> p.when !== "past")).map((p)=> p.lo == null ? { t: p.t, lo: p.v, hi: p.v } : p); return x.length > 1 ? path(x.map((p)=> ({ t: p.t, v: p.hi })).concat(x.reverse().map((p)=> ({ t: p.t, v: p.lo })))) + "Z" : ""; }, wide = pts.concat(alt || []).some((p)=> p.lo != null);
    const now = Math.max(0, pts.findIndex((p)=> p.when === "now")), past = pts.slice(0, now + 1), next = few(pts.slice(now)), nx = X(pts[now].t);
    // 月份的字：一年內每 3 個月、三年內每半年、再長就只寫年
    const span = t1 - t0, step = span <= 7 ? 1 : span <= 16 ? 3 : span <= 40 ? 6 : span <= 110 ? 12 : 24, xs = [];
    for(let t = Math.ceil(t0 / step) * step; t <= t1; t += step) if(X(t) > L + 8 && X(t) < w - R - 4) xs.push(t);
    const xLab = (t)=> t % 12 ? (t % 12 + 1) + " 月" : Math.floor(t / 12) + (step >= 12 && span > 60 ? "" : " 年");
    const lastP = next[next.length - 1], gy = goal && goal <= hi ? Y(goal) : null;
    const svg = svgEl(w, h, label,
      (axis ? tk.map((v)=> `<line class="ln" x1="${L}" x2="${w}" y1="${n1(Y(v))}" y2="${n1(Y(v))}"/>` + (hide ? "" : `<text x="${L - 7}" y="${n1(Y(v) + 4)}" text-anchor="end">${yText(v)}</text>`)).join("") : `<line class="ln" x1="0" x2="${w}" y1="${n1(zero)}" y2="${n1(zero)}"/>`)
      + (wide ? `<path class="t-band${alt ? " is-alt" : ""}" d="${band(alt || pts)}"/>` : next.length > 1 ? `<path class="t-area is-next" d="${area(next)}"/>` : "") + (past.length > 1 ? `<path class="t-area" d="${area(past)}"/>` : "")
      + (gy != null ? `<line class="t-goal" x1="${L}" x2="${w}" y1="${n1(gy)}" y2="${n1(gy)}"/><text class="t-goal-t" x="${axis ? L + 8 : w - R}" y="${n1(gy - 6)}"${axis ? "" : ' text-anchor="end"'}>目標</text>` : "")
      + xs.map((t)=> `<text x="${n1(X(t))}" y="${h - 8}" text-anchor="middle">${xLab(t)}</text>`).join("")
      + `<line class="now" x1="${n1(nx)}" x2="${n1(nx)}" y1="${T - 6}" y2="${n1(zero)}"/><text class="is-strong" x="${n1(Math.max(nx, 18))}" y="${T - 11}" text-anchor="${nx < 40 ? "start" : "middle"}">今天</text>`
      + (next.length > 1 ? `<path class="t-line is-next" d="${path(next)}"/>` : "") + (past.length > 1 ? `<path class="t-line" d="${path(past)}"/>` : "")
      + (alt && alt.length > 1 ? `<path class="t-alt" d="${path(few(alt))}"/>` : "")
      + marks.map((i)=> `<circle class="t-mark" cx="${n1(X(pts[i].t))}" cy="${n1(Y(pts[i].v))}" r="3.5"/>`).join("")
      + (!axis && !hide && next.length > 1 && X(lastP.t) - nx > 120 ? `<text class="is-strong" x="${w - R}" y="${n1(Math.max(14, Y(lastP.v) - 12))}" text-anchor="end">${yText(Math.round(lastP.v / 1000) * 1000)}</text>` : "")
      + `<line class="pick" y1="${T - 6}" y2="${n1(zero)}"/><circle class="t-dot" r="6"/>`, "is-time");
    const pl = svg.querySelector(".pick"), pd = svg.querySelector(".t-dot");
    let cur = -1;
    svg.setAttribute("role", "slider"); svg.tabIndex = 0; svg.setAttribute("aria-valuemin", "0"); svg.setAttribute("aria-valuemax", String(pts.length - 1));
    const show = (i)=>{
      cur = Math.max(0, Math.min(pts.length - 1, i)); const p = (alt || pts)[cur], x = n1(X(p.t));
      pl.setAttribute("x1", x); pl.setAttribute("x2", x); pd.setAttribute("cx", x); pd.setAttribute("cy", n1(Y(p.v))); pl.style.visibility = cur === now ? "hidden" : "visible";
      svg.setAttribute("aria-valuenow", String(cur)); svg.setAttribute("aria-valuetext", text ? text(cur) : "");
    };
    const go = (i)=>{ const was = cur; show(i); if(cur !== was) pick(cur); };
    show(at == null ? now : at);
    track(svg, w, (x)=>{ let best = 0; pts.forEach((p, i)=>{ if(Math.abs(X(p.t) - x) < Math.abs(X(pts[best].t) - x)) best = i; }); go(best); });
    svg.addEventListener("keydown", (e)=>{ const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: leap, PageDown: -leap }[e.key]; if(d){ e.preventDefault(); go(cur + d); } else if(e.key === "Home" || e.key === "End"){ e.preventDefault(); go(e.key === "Home" ? 0 : pts.length - 1); } });
    return { el: svg, show, now };
  }

  /* 錢在哪裡：每一塊的面積就是金額。list：{ name, value, kind: "cash" | "stock" | "more", go } */
  // 每個月平常花多少：以前一段一段的（寬是幾個月、高是平均一個月），右邊是之後半年會落在哪裡。虛線是計畫寫的
  function spending({ w, h, segs, now, level, lo, hi, plan, label, hide }){
    const R_ = 4, T = 16, B = 20, L = hide ? 4 : 44, mi = (m)=> Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1, a = Math.min(mi(now) - 2, ...segs.map((s)=> mi(s.from))), z = mi(now) + 7, top = Math.max(plan, hi, ...segs.filter((s)=> !s.off).map((s)=> s.spent / s.n)) * 1.1, X = (i)=> L + (i - a) / (z - a) * (w - L - R_), Y = (v)=> h - B - v / top * (h - T - B);
    const step = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000].find((s)=> top / s <= 4) || top, g = [], n0 = X(mi(now) + 1); for(let v = 0; v <= top; v += step) g.push(v);
    let last = -1; const bars = segs.map((s)=>{ const x0 = Math.max(X(mi(s.from)), last), x1 = X(mi(s.to) + 1); last = x1; if(s.off) return ""; const y = Y(s.spent / s.n); return `<rect class="s-bar" x="${(x0 + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(2, x1 - x0 - 2).toFixed(1)}" height="${(h - B - y).toFixed(1)}" rx="3"/>`; }).join("");
    const every = z - a > 14 ? 3 : 2, ticks = []; for(let i = a; i < z; i++) if((i - mi(now)) % every === 0) ticks.push(`<text class="t-x" x="${((X(i) + X(i + 1)) / 2).toFixed(1)}" y="${h - 5}" text-anchor="middle">${i % 12 + 1} 月</text>`);
    return svgEl(w, h, label, g.map((v)=> `<line class="ln" x1="${L}" x2="${w - R_}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/>` + (hide ? "" : `<text class="t-y" x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${yText(v)}</text>`)).join("") + bars
      + `<rect class="t-band" x="${n0.toFixed(1)}" width="${(w - R_ - n0).toFixed(1)}" y="${Y(hi).toFixed(1)}" height="${(Y(lo) - Y(hi)).toFixed(1)}"/><line class="t-line" x1="${n0.toFixed(1)}" x2="${w - R_}" y1="${Y(level).toFixed(1)}" y2="${Y(level).toFixed(1)}"/><line class="s-plan" x1="${L}" x2="${w - R_}" y1="${Y(plan).toFixed(1)}" y2="${Y(plan).toFixed(1)}"/>` + ticks.join(""));
  }
  function tiles({ w, h, list, money }){
    const box = document.createElement("div");
    box.className = "m-tiles"; box.style.height = h + "px";
    C.treemap(list, w, h).forEach((r)=>{
      const b = document.createElement("button"), big = r.w >= 62 && r.h >= 46, some = r.w >= 30 && r.h >= 22, name = document.createElement("span"), v = document.createElement("b");
      b.type = "button"; b.className = "m-tile is-" + r.kind + (r.w > 130 && r.h > 90 ? " is-big" : !big ? " is-small" : "");
      b.style.cssText = `left:${r.x / w * 100}%;top:${r.y / h * 100}%;width:${r.w / w * 100}%;height:${r.h / h * 100}%`;
      b.setAttribute("aria-label", r.name + "，" + money(r.value)); b.title = r.name;
      name.textContent = r.name; v.textContent = money(r.value);
      const inn = document.createElement("span"); inn.className = "m-tile-in"; if(some) inn.append(name); if(big) inn.append(v);
      b.append(inn); b.addEventListener("click", r.go); box.append(b);
    });
    return box;
  }

  /* 每次買賣的價格：橫軸是日期，圓的大小是股數 */
  function trades({ w, s, today, hide, pick }){
    const H = 208, L = 34, R = 34, T = 12, B = 26, list = s.trades, ps = list.map((t)=> Number(t.price)).concat(s.price, s.avg);
    const tk = C.ticks(Math.min(...ps), Math.max(...ps)), lo = tk[0], hi = tk[tk.length - 1];
    const t0 = Date.parse(list[0].traded_on) - 6 * 864e5, t1 = Math.max(Date.parse(today), t0 + 30 * 864e5) + 6 * 864e5;
    const X = (d)=> L + (Date.parse(d) - t0) / (t1 - t0) * (w - L - R), Y = (p)=> T + (hi - p) / (hi - lo) * (H - T - B);
    const big = Math.max(...list.map((t)=> Number(t.shares))), months = [];
    for(let m = C.addMonth(list[0].traded_on.slice(0, 7), 1); Date.parse(m + "-01") < t1; m = C.addMonth(m, 1)) months.push(m);
    const step = Math.max(1, Math.ceil(months.length / 6));
    let a = Y(s.price), v = Y(s.avg);   // 兩條線太近時，把旁邊的字推開
    if(Math.abs(a - v) < 13){ const mid = (a + v) / 2, up = a <= v ? -1 : 1; a = mid + up * 6.5; v = mid - up * 6.5; }
    const svg = svgEl(w, H, `${s.symbol} 的買賣價格，現價 ${fmt(s.price, 2)}，均價 ${fmt(s.avg, 2)}`,
      tk.map((p)=> `<line class="ln" x1="${L}" x2="${w - R}" y1="${Y(p)}" y2="${Y(p)}"/><text x="${L - 6}" y="${Y(p) + 4}" text-anchor="end">${fmt(p, Number.isInteger(p) ? 0 : 1)}</text>`).join("")
      + months.filter((_, i)=> i % step === 0).map((m)=> `<text x="${X(m + "-01")}" y="${H - 6}" text-anchor="middle">${Number(m.slice(5)) === 1 ? m.slice(0, 4) + " 年" : Number(m.slice(5)) + " 月"}</text>`).join("")
      + `<line class="avg" x1="${L}" x2="${w - R}" y1="${Y(s.avg)}" y2="${Y(s.avg)}"/><line class="price" x1="${L}" x2="${w - R}" y1="${Y(s.price)}" y2="${Y(s.price)}"/>`
      + `<text class="is-strong" x="${w - R + 5}" y="${a + 4}">現價</text><text x="${w - R + 5}" y="${v + 4}">均價</text>`
      + list.map((t)=> `<circle class="${t.side === "sell" ? "sell" : "buy"}" cx="${X(t.traded_on).toFixed(1)}" cy="${Y(Number(t.price)).toFixed(1)}" r="${(hide ? 5 : 4 + Math.sqrt(Number(t.shares) / big) * 4).toFixed(1)}"/>`).join(""));
    const dots = [...svg.querySelectorAll("circle")];
    track(svg, w, (x, y)=>{
      let best = -1, d = 900;
      dots.forEach((c, i)=>{ const q = (c.cx.baseVal.value - x) ** 2 + (c.cy.baseVal.value - y) ** 2; if(q < d){ d = q; best = i; } });
      if(best < 0) return;
      dots.forEach((c, i)=> c.classList.toggle("is-on", i === best));
      svg.append(dots[best]);   // 選到的那顆放最上面，才不會被旁邊的蓋住
      pick(list[best]);
    });
    return svg;
  }

  window.MoneyChart = { timeline, spending, tiles, trades, yText };
})();
