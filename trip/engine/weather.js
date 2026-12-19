/* ============================================================
   weather.js — the weather drawn as a day you can look at. trip.js loads it when it is first needed
   (the weather page, or a day of the trip that the forecast already reaches).
   · TripWx.load(lat, lng)   the next 16 days for one place, asked once and shared by both pages
   · TripWx.scene(day)       one sky from left (morning) to right (night): rain falls in the part of the day
                             it is forecast for, and 派派 stands under it dressed for the temperature
   · TripWx.advice(day)      what to bring, in words
   Motion is in modern.css (.wx-live) and only runs while the picture is on screen.
   ============================================================ */
(function(){
  "use strict";
  Object.assign(TRIP_WORDS, {
    "晴朗": ["快晴", "Clear"], "晴時多雲": ["晴れ時々くもり", "Mostly clear"], "多雲": ["くもり時々晴れ", "Partly cloudy"], "陰天": ["くもり", "Overcast"],
    "有霧": ["霧", "Fog"], "毛毛雨": ["霧雨", "Drizzle"], "小雨": ["小雨", "Light rain"], "中雨": ["雨", "Rain"], "大雨": ["大雨", "Heavy rain"], "凍雨": ["着氷性の雨", "Freezing rain"],
    "小雪": ["小雪", "Light snow"], "中雪": ["雪", "Snow"], "大雪": ["大雪", "Heavy snow"], "陣雨": ["にわか雨", "Showers"], "強陣雨": ["強いにわか雨", "Heavy showers"], "陣雪": ["にわか雪", "Snow showers"], "雷雨": ["雷雨", "Thunderstorm"],
    "現在 {0}°": ["現在 {0}°", "Now {0}°"], "{0} 時 {1}°": ["{0}時 {1}°", "{1}° at {0}:00"], "濕度 {0}%": ["湿度 {0}%", "humidity {0}%"],
    "降雨 {0}%": ["降水 {0}%", "rain {0}%"], "最高 {0}°，最低 {1}°": ["最高 {0}°、最低 {1}°", "high {0}°, low {1}°"],
    "{0}有雷雨，帶傘": ["{0}は雷雨、傘を持って", "Thunderstorms {0}; bring an umbrella"],
    "{0}會下雨、{1}有雷雨，帶傘": ["{0}は雨、{1}は雷雨、傘を持って", "Rain {0}, storms {1}; bring an umbrella"],
    "{0}會下雨，帶傘": ["{0}は雨、傘を持って", "Rain {0}; bring an umbrella"],
    "{0}可能有雨，帶把折傘": ["{0}は雨かも、折りたたみ傘を", "Maybe rain {0}; pack a small umbrella"],
    "{0}會下雪，路滑慢慢走": ["{0}は雪、足元に注意", "Snow {0}; watch your step"],
    "可能有陣雨，帶把折傘": ["にわか雨の可能性、折りたたみ傘を", "A shower is possible; pack a small umbrella"],
    "{0}有霧，看不遠": ["{0}は霧、見通しが悪い", "Fog {0}; views may be hidden"],
    "整天晴朗": ["一日中晴れ", "Clear all day"], "有太陽，不太會下雨": ["晴れ間あり、雨の心配は少なめ", "Some sun, rain is unlikely"], "多雲，不太會下雨": ["くもり、雨の心配は少なめ", "Cloudy, rain is unlikely"],
    "最冷 {0}°，穿厚外套、戴手套": ["最低 {0}°、厚手の上着と手袋を", "Down to {0}°: heavy coat and gloves"], "最冷 {0}°，要穿厚外套": ["最低 {0}°、厚手の上着を", "Down to {0}°: wear a heavy coat"],
    "最冷 {0}°，帶件外套": ["最低 {0}°、上着を一枚", "Down to {0}°: bring a jacket"], "最熱 {0}°，多喝水": ["最高 {0}°、水分をこまめに", "Up to {0}°: drink plenty of water"], "最熱 {0}°，記得防曬": ["最高 {0}°、日焼け止めを", "Up to {0}°: wear sunscreen"],
  });
  const NAME = { 0: "晴朗", 1: "晴時多雲", 2: "多雲", 3: "陰天", 45: "有霧", 48: "有霧", 51: "毛毛雨", 53: "毛毛雨", 55: "毛毛雨", 56: "凍雨", 57: "凍雨", 61: "小雨", 63: "中雨", 65: "大雨", 66: "凍雨", 67: "凍雨",
    71: "小雪", 73: "中雪", 75: "大雪", 77: "小雪", 80: "陣雨", 81: "陣雨", 82: "強陣雨", 85: "陣雪", 86: "陣雪", 95: "雷雨", 96: "雷雨", 99: "雷雨" };
  const kind = (c)=> c >= 95 ? "storm" : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : c >= 51 ? "rain" : c >= 45 ? "fog" : c === 3 ? "cloud" : c === 2 ? "partly" : "clear";
  const isWet = (c)=> c >= 51;
  const RANK = { storm: 3, snow: 2, rain: 1 };
  const worst = (codes)=> codes.slice().sort((a, b)=> (RANK[kind(b)] || 0) - (RANK[kind(a)] || 0) || b - a)[0];
  const name = (c)=> NAME[c] ? tl(NAME[c]) : "—";

  /* ---------- the forecast ---------- */
  const PARTS = [["上午", 6, 11], ["下午", 12, 17], ["晚上", 18, 23]];
  // one part of a day. A single damp hour with a low chance of rain is not drawn as rain, so the picture,
  // the percentage and the advice always say the same thing
  function readPart(h, at, from, to){
    const t = [], pop = [], code = [];
    for(let i = at + from; i <= at + to; i++){
      if(h.temperature_2m[i] == null || h.weather_code[i] == null) continue;
      t.push(h.temperature_2m[i]); code.push(h.weather_code[i]);
      if(h.precipitation_probability[i] != null) pop.push(h.precipitation_probability[i]);
    }
    if(!t.length) return null;
    const avg = t.reduce((a, b)=> a + b, 0) / t.length, chance = pop.length ? Math.max(...pop) : null;
    const wet = code.filter(isWet), dry = code.filter((c)=> !isWet(c));
    const most = (a)=>{ const n = {}; a.forEach((c)=>{ n[c] = (n[c] || 0) + 1; }); return Number(Object.keys(n).sort((x, y)=> n[y] - n[x] || y - x)[0]); };
    const c = wet.length && (chance == null || chance >= 30) ? worst(wet) : !wet.length && chance >= 60 ? (avg <= 1 ? 71 : 61) : dry.length ? most(dry) : 3;
    return { t: Math.round(avg), hi: Math.round(Math.max(...t)), lo: Math.round(Math.min(...t)), pop: chance, code: c };
  }
  const two = (n)=> String(n).padStart(2, "0");
  const isoOf = (d)=> `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  function read(data){
    const h = data.hourly, out = [], today = isoOf(new Date());
    for(let at = 0; at < h.time.length; at += 24){
      const iso = h.time[at].slice(0, 10);
      if(iso < today) continue;   // an answer kept from an earlier day (no connection)
      const parts = PARTS.map(([, a, b])=> readPart(h, at, a, b)), have = parts.filter(Boolean);
      if(!have.length) continue;
      const all = h.temperature_2m.slice(at, at + 24).filter((x)=> x != null), codes = have.map((p)=> p.code), pops = have.map((p)=> p.pop).filter((x)=> x != null);
      const [y, m, d] = iso.split("-").map(Number);
      out.push({ iso, date: new Date(y, m - 1, d), parts, hi: Math.round(Math.max(...all)), lo: Math.round(Math.min(...all)), pop: pops.length ? Math.max(...pops) : null,
        code: codes.some(isWet) ? worst(codes) : (parts[1] || have[0]).code });
    }
    if(!out.length) throw new Error("no days");
    const c = data.current || null;
    // how old the "now" reading is, in hours (the times are the place's own)
    const age = c && c.time ? (Date.now() + (data.utc_offset_seconds || 0) * 1000 - Date.parse(c.time + "Z")) / 36e5 : 0;
    return { current: c, fresh: Math.abs(age) < 3, days: out };
  }
  const asked = {};
  function load(lat, lng){
    const key = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
    if(asked[key] && Date.now() - asked[key].at < 18e5) return asked[key].job;
    const [a, b] = key.split(",");
    const job = fetch(`https://api.open-meteo.com/v1/forecast?latitude=${a}&longitude=${b}&current=temperature_2m,weather_code,relative_humidity_2m&hourly=temperature_2m,weather_code,precipitation_probability&timezone=auto&forecast_days=16`,
      AbortSignal.timeout ? { signal: AbortSignal.timeout(12000) } : {}).then((r)=>{ if(!r.ok) throw new Error("weather " + r.status); return r.json(); }).then(read);
    asked[key] = { at: Date.now(), job };
    job.catch(()=>{ delete asked[key]; });   // the next look asks again
    return job;
  }

  /* ---------- in words ---------- */
  const WHEN = { "zh-Hant": ["上午", "下午", "晚上", "整天", "和"], ja: ["午前", "午後", "夜", "一日中", "と"], en: ["in the morning", "in the afternoon", "in the evening", "all day", " and "] }[TRIP_LANG];
  const when = (list)=> list.length === 3 ? WHEN[3] : list.map((i)=> WHEN[i]).join(WHEN[4]);
  // [what the sky does, what the temperature asks for]; the short strip on a day page shows only the first
  function advice(d){
    const at = (...k)=> d.parts.map((p, i)=> p && k.includes(kind(p.code)) ? i : -1).filter((i)=> i >= 0);
    const storm = at("storm"), rain = at("rain"), snow = at("snow"), fog = at("fog"), day = d.parts.slice(0, 2).filter(Boolean), say = [];
    if(snow.length) say.push(tl("{0}會下雪，路滑慢慢走", when(snow)));
    if(storm.length && rain.length) say.push(tl("{0}會下雨、{1}有雷雨，帶傘", when(rain), when(storm)));
    else if(storm.length) say.push(tl("{0}有雷雨，帶傘", when(storm)));
    else if(rain.length) say.push(tl(rain.some((i)=> d.parts[i].pop == null || d.parts[i].pop >= 50) ? "{0}會下雨，帶傘" : "{0}可能有雨，帶把折傘", when(rain)));
    if(!say.length){
      if(d.pop >= 30) say.push(tl("可能有陣雨，帶把折傘"));
      else if(fog.length) say.push(tl("{0}有霧，看不遠", when(fog)));
      else if(at("clear").length === d.parts.filter(Boolean).length) say.push(tl("整天晴朗"));
      else say.push(tl(day.some((p)=> p.code <= 2) ? "有太陽，不太會下雨" : "多雲，不太會下雨"));
    }
    const have = d.parts.filter(Boolean), cold = Math.min(...have.map((p)=> p.lo)), hot = Math.max(...have.map((p)=> p.hi));
    if(cold <= 0) say.push(tl("最冷 {0}°，穿厚外套、戴手套", cold));
    else if(cold <= 8) say.push(tl("最冷 {0}°，要穿厚外套", cold));
    else if(cold <= 15) say.push(tl("最冷 {0}°，帶件外套", cold));
    else if(hot >= 33) say.push(tl("最熱 {0}°，多喝水", hot));
    else if(hot >= 28 && day.some((p)=> p.code <= 2)) say.push(tl("最熱 {0}°，記得防曬", hot));
    return say;
  }
  const join = (list)=> list.join({ "zh-Hant": "；", ja: "。", en: ". " }[TRIP_LANG]);
  const WEEK = { "zh-Hant": "日一二三四五六", ja: "日月火水木金土" }[TRIP_LANG];
  const dateName = (d)=> WEEK ? `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）` : `${d.toLocaleDateString("en", { weekday: "short" })} ${d.getMonth() + 1}/${d.getDate()}`;

  /* ---------- the picture ---------- */
  const SKY = [   // morning, afternoon, night: [top, near the ground]
    { clear: ["#A9D8F6", "#FFE7C2"], partly: ["#AFD3EC", "#F3E6CF"], cloud: ["#B9C8D6", "#E6E8EA"], rain: ["#93A6B9", "#C6D0D9"], snow: ["#BECBDB", "#EEF2F6"] },
    { clear: ["#5FB0EC", "#C4E6FB"], partly: ["#7DB9E6", "#D3E8F5"], cloud: ["#A3B7C9", "#DCE4EA"], rain: ["#71879E", "#B0BECA"], snow: ["#A9B9CD", "#E6ECF3"] },
    { clear: ["#18214A", "#4C5899"], partly: ["#1E2850", "#505B93"], cloud: ["#29314F", "#59638A"], rain: ["#232B42", "#4A556F"], snow: ["#28325A", "#7C8BB0"] },
  ];
  const sky = (i, c)=>{ const k = kind(c); return SKY[i][k === "storm" ? "rain" : k === "fog" ? "cloud" : k]; };
  let uid = 0;
  const f1 = (n)=> Number(n.toFixed(1));
  const rnd = (i, n)=>{ const x = Math.sin(i * 91.7 + n * 13.3) * 43758.5; return x - Math.floor(x); };   // the same "random" every time
  const cloud = (x, y, s, fill)=> `<path transform="translate(${f1(x)} ${f1(y)}) scale(${s})" d="M-26 10a11 11 0 0 1 2-21 16 16 0 0 1 30-4 13 13 0 0 1 20 11 8 8 0 0 1-2 14z" fill="${fill}"/>`;

  // 派派 (the same three slices as in Splitbill), wearing what that part of the day asks for
  function pie(x, y, s, p, night){
    const k = kind(p.code), snow = k === "snow", wet = k === "rain" || k === "storm", cold = snow || p.t <= 8, cool = p.t <= 15, sun = !night && p.t >= 28 && p.code <= 2;
    const face = sun ? '<rect x="16.5" y="26.5" width="13.5" height="9" rx="3.6" fill="#1E1B3A"/><rect x="34" y="26.5" width="13.5" height="9" rx="3.6" fill="#1E1B3A"/><path d="M30 29.5Q32 28 34 29.5" stroke="#1E1B3A" stroke-width="1.6" fill="none"/>'
      : '<circle cx="24" cy="31" r="4.6" fill="#fff"/><circle cx="24" cy="31.6" r="2.4" fill="#1E1B3A"/><circle cx="40" cy="31" r="4.6" fill="#fff"/><circle cx="40" cy="31.6" r="2.4" fill="#1E1B3A"/>';
    const wear = (wet ? '<path d="M30 6Q44-14 62 2 58 0 55 3 52 0 48.5 3.4 45 .8 41.5 4.6 37.5 2.6 34.5 6.8 32.5 5 30 6Z" transform="translate(-34 -9) scale(1.45)" fill="#E8607F"/><path d="M32-8V14" stroke="#4A3B2A" stroke-width="2.4" stroke-linecap="round"/>'
      : cold ? '<path d="M10 17Q11-2 32-2 53-2 54 17Z" fill="#E0533F"/><rect x="8.5" y="13" width="47" height="6.5" rx="3.2" fill="#B8392C"/><circle cx="32" cy="-3.5" r="5" fill="#fff"/>' : "")
      + (cool || cold ? '<path d="M12 47Q32 58 52 47L54 52Q32 64 10 52Z" fill="#E0533F"/><path d="M44 53L48 66 54 63 49 51.5Z" fill="#B8392C"/>' : "");
    return `<ellipse cx="${f1(x)}" cy="${y + 1}" rx="${f1(18 * s)}" ry="${f1(3.5 * s)}" fill="#000" opacity=".16"/><g transform="translate(${f1(x - 32 * s)} ${f1(y - 60 * s)}) scale(${s})"><path d="M32 33L9.48 20A26 26 0 0 1 54.52 20Z" fill="#A9AFE0"/><path d="M32 33L54.52 20A26 26 0 0 1 32 59Z" fill="#8188CC"/><path d="M32 33L32 59A26 26 0 0 1 9.48 20Z" fill="#646AB4"/>${face}<path d="${p.t <= 2 ? "M27 43h10" : "M25 40Q32 46 39 40"}" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round"/>${wear}</g>`;
  }
  // what is in the sky over one part of the day (x is its middle)
  function aloft(x, p, night, H, id){
    const k = kind(p.code), top = H * .3; let o = "";
    if(k === "clear" || k === "partly") o += night
      ? [[-30, -8], [-12, 14], [40, 18], [-40, 20], [36, -14]].map(([a, b], i)=> `<circle class="wx-star" style="animation-delay:${-i * .9}s" cx="${f1(x + a)}" cy="${f1(top + b)}" r="${1 + i % 2 * .6}" fill="#fff"/>`).join("") + `<path transform="translate(${f1(x + 14)} ${f1(top)})" d="M4-13A13 13 0 1 0 13 5 11 11 0 0 1 4-13z" fill="#FFF3CF"/>`
      : `<circle class="wx-glow" cx="${f1(x)}" cy="${f1(top)}" r="26" fill="#FFD86B" opacity=".25"/><circle cx="${f1(x)}" cy="${f1(top)}" r="15" fill="#FFC93C"/>`;
    const drift = (d, s)=> `<g class="wx-drift" style="animation-duration:${d}s">${s}</g>`;
    if(k === "partly") o += drift(9, cloud(x + 16, top + 14, .85, night ? "#8A93B8" : "#fff"));
    if(k === "cloud" || k === "fog") o += drift(11, cloud(x - 14, top - 4, .9, night ? "#6C769C" : "#F2F5F8")) + drift(8, cloud(x + 16, top + 10, 1.05, night ? "#8A93B8" : "#fff"));
    if(k === "fog") o += [0, 1, 2].map((i)=> `<rect class="wx-drift" style="animation-duration:${7 + i * 2}s" x="${f1(x - 46 + i * 6)}" y="${f1(H * .52 + i * 11)}" width="${84 - i * 8}" height="5" rx="2.5" fill="#fff" opacity="${night ? .3 : .65}"/>`).join("");
    if(RANK[k]){
      // drops are drawn on a tile that repeats, so falling is one movement and not thirty
      const snow = k === "snow", y0 = top + 10, h = f1(H - 14 - y0), heavy = [65, 82, 75, 86].includes(p.code) ? 8 : 0, n = Math.round(6 + (p.pop == null ? 60 : p.pop) / 100 * (snow ? 14 : 16)) + heavy; let one = "";
      for(let i = 0; i < n; i++){ const a = f1(x - 46 + rnd(i, 1) * 96), b = f1(rnd(i, 2) * h); one += snow ? `<circle cx="${a}" cy="${b}" r="${f1(1.2 + rnd(i, 3))}" fill="#fff"/>` : `<path d="M${a} ${b}l-2.5 9"/>`; }
      o += `<clipPath id="${id}"><rect x="${f1(x - 60)}" y="${f1(y0)}" width="120" height="${h + 14}"/></clipPath><g clip-path="url(#${id})"><g transform="translate(0 ${f1(y0)})"><g class="${snow ? "wx-snow" : "wx-rain"}" style="--h:${h}px" ${snow ? "" : 'stroke="#E6F2FF" stroke-width="1.7" stroke-linecap="round" opacity=".85"'}>${one}<g transform="translate(0 ${-h})">${one}</g></g></g></g>`;
      o += drift(10, cloud(x - 20, top - 8, 1, night ? "#59637F" : "#CBD5DF")) + cloud(x + 14, top, 1.25, night ? "#717C9A" : snow ? "#F4F7FA" : "#E4EAF0");
      if(k === "storm") o += `<path class="wx-bolt" d="M${f1(x + 4)} ${f1(top + 12)}l-9 17h8l-5 15 15-20h-8l6-12z" fill="#FFD23F"/>`;
    }
    return o;
  }
  // one day as one picture. small: the version for the strip on a day page
  function scene(d, small){
    const spare = d.parts.find(Boolean), P = d.parts.map((p)=> p || spare), W = small ? 240 : 330, H = small ? 112 : 150, id = "wx" + (++uid), z = W / 3, snow = P.some((p)=> kind(p.code) === "snow"), y = H - 18;
    const grad = P.map((p, i)=>{ const [a, b] = sky(i, p.code); return `<linearGradient id="${id}s${i}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`; }).join("")
      + [1, 2].map((i)=> `<linearGradient id="${id}f${i}"><stop offset="${(i / 3 - .09).toFixed(3)}" stop-color="#000"/><stop offset="${(i / 3 + .09).toFixed(3)}" stop-color="#fff"/></linearGradient><mask id="${id}m${i}"><rect width="${W}" height="${H}" fill="url(#${id}f${i})"/></mask>`).join("")
      + `<linearGradient id="${id}n"><stop offset=".6" stop-color="#101838" stop-opacity="0"/><stop offset=".82" stop-color="#101838" stop-opacity=".5"/></linearGradient>`;
    const hill = `M0 ${y}C${f1(W * .18)} ${y - 12} ${f1(W * .3)} ${y + 6} ${W * .5} ${y - 4}S${f1(W * .84)} ${y - 12} ${W} ${y}V${H}H0z`, far = `M0 ${y - 6}C${f1(W * .12)} ${y - 28} ${f1(W * .22)} ${y - 10} ${f1(W * .36)} ${y - 20}S${f1(W * .62)} ${y - 30} ${f1(W * .74)} ${y - 14}S${f1(W * .92)} ${y - 26} ${W} ${y - 12}V${H}H0z`;
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><defs>${grad}</defs><rect width="${W}" height="${H}" fill="url(#${id}s0)"/>${[1, 2].map((i)=> `<rect width="${W}" height="${H}" fill="url(#${id}s${i})" mask="url(#${id}m${i})"/>`).join("")}`
      + `<path d="${far}" fill="${snow ? "#DCE5F0" : "#9CC7A4"}"/><path d="${far}" fill="url(#${id}n)" opacity=".7"/>${P.map((p, i)=> aloft(z * (i + .5), p, i === 2, H, id + "c" + i)).join("")}`
      + `<path d="${hill}" fill="${snow ? "#F7FAFD" : "#74AE86"}"/><path d="${hill}" fill="url(#${id}n)"/>${P.map((p, i)=> pie(z * (i + .5) - 4, H - 10, .62, p, i === 2)).join("")}</svg>`;
  }
  // a small window for one day in the row of ten
  function pane(d){
    const c = d.code, k = kind(c), [a, b] = sky(1, c), id = "wp" + (++uid), n = RANK[k] ? Math.max(3, Math.round((d.pop == null ? 60 : d.pop) / 14)) : 0;
    let o = k === "clear" ? '<circle cx="14" cy="17" r="7" fill="#FFC93C"/>' : k === "partly" ? '<circle cx="11" cy="14" r="6" fill="#FFC93C"/>' + cloud(16, 22, .36, "#fff") : cloud(11, 13, .34, RANK[k] ? "#CBD5DF" : "#F2F5F8") + cloud(16, 18, .42, "#fff");
    if(k === "fog") o += '<path d="M5 29h18M8 34h14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>';
    for(let i = 0; i < n; i++){ const x = f1(4 + rnd(i, 4) * 20), y = f1(25 + rnd(i, 5) * 13); o += k === "snow" ? `<circle cx="${x}" cy="${y}" r="1.4" fill="#fff"/>` : `<path d="M${x} ${y}l-1.3 5" stroke="#E6F2FF" stroke-width="1.4" stroke-linecap="round"/>`; }
    if(k === "storm") o += '<path d="M15 22l-4 8h4l-2 7 7-10h-4l3-5z" fill="#FFD23F"/>';
    return `<svg viewBox="0 0 28 46" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="28" height="46" fill="url(#${id})"/>${o}</svg>`;
  }
  const DROP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c4 5 6.5 8.5 6.5 12a6.5 6.5 0 0 1-13 0C5.5 11.5 8 8 12 3z" fill="currentColor"/></svg>';
  // the picture with its three temperatures underneath
  const big = (d)=> `<div class="wx-big">${scene(d)}</div><div class="wx-parts">${d.parts.map((p, i)=> `<div><span>${tl(PARTS[i][0])}</span><b>${p ? p.t + "°" : "—"}</b>${p && p.pop != null ? `<span class="wx-pop" role="img" aria-label="${tl("降雨 {0}%", p.pop)}">${DROP}${p.pop}%</span>` : ""}</div>`).join("")}</div>`;

  // pictures move only while they can be seen
  const eye = "IntersectionObserver" in window ? new IntersectionObserver((list)=> list.forEach((e)=> e.target.classList.toggle("wx-live", e.isIntersecting))) : null;
  const watch = (root)=> root.querySelectorAll(".wx-big").forEach((el)=>{ if(eye) eye.observe(el); });

  window.TripWx = { load, advice, join, scene, pane, big, watch, name, dateName, isoOf };
})();
