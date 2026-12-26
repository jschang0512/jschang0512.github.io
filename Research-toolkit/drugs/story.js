/* The spending report (its own page, ?view=spend): where the NHI's drug money goes. Five chapters; the words scroll, the chart beside them stays, its figures
   are in a table under it, and every filter changes all three. The figures are worked out beforehand for every mix of the filters
   (.github/scripts/tw-market.mjs). DrugStory.mount(box, {data, get, set, go}) builds it; the choices are kept by the page.
   After editing, change the ?v= in drugs.js (STORY_V). */
var DrugStory = (() => {
  'use strict';
  const T = (zh, en) => (RT.lang === 'en' ? en : zh), en = () => RT.lang === 'en';
  const ATC = { A: ['消化道與代謝', 'Digestive and metabolic'], B: ['血液', 'Blood'], C: ['心血管', 'Cardiovascular'], D: ['皮膚', 'Skin'], G: ['泌尿生殖與性荷爾蒙', 'Genito-urinary'], H: ['全身性荷爾蒙', 'Hormonal'], J: ['抗感染', 'Anti-infective'], L: ['抗腫瘤與免疫', 'Cancer and immune'], M: ['肌肉骨骼', 'Musculo-skeletal'], N: ['神經系統', 'Nervous system'], P: ['抗寄生蟲', 'Antiparasitic'], R: ['呼吸系統', 'Respiratory'], S: ['眼耳', 'Eye and ear'], V: ['其他', 'Other'] };
  const ROUTE = { o: ['口服', 'Oral'], i: ['注射', 'Injected'], x: ['外用與其他', 'Topical and other'] };
  const atcN = (a) => T(...ATC[a]), low1 = (s) => s[0].toLowerCase() + s.slice(1), routeN = (r) => T(...ROUTE[r]);
  const what = (m) => T(['藥費', '數量'][m], ['money', 'units'][m]), What = (m) => T(['藥費', '數量'][m], ['Money', 'Units'][m]);
  const KIND = () => [T('原廠藥', 'Originators'), T('學名藥', 'Generics'), T('生物相似藥', 'Biosimilars')];
  const DEF = { a: '', r: '', y: 0, m: 0 };
  const { esc, pct, ticks, table, wide: wordW, cut } = VZ;
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), wide = matchMedia('(min-width: 1000px)'), low = () => wide.matches && innerHeight < 760;
  let D = null, S = { ...DEF }, box = null, api = null;
  const $$ = (q) => box.querySelectorAll(q), $1 = (q) => box.querySelector(q);

  /* ---------- figures ---------- */
  const n = (s) => `<span class="n">${s}</span>`;
  const comma = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  // money comes in ten thousand dollars; both kinds of figure are read in 億 and 萬 (billions and millions in English)
  const big = (v) => (en() ? (v >= 1e9 ? [comma(v / 1e9, v >= 1e11 ? 0 : 1), 'billion'] : v >= 1e6 ? [comma(v / 1e6, v >= 1e8 ? 0 : 1), 'million'] : v >= 1e4 ? [comma(v / 1e3), 'thousand'] : [comma(v), ''])
    : v >= 1e8 ? [comma(v / 1e8, v >= 1e10 ? 0 : 1), '億'] : v >= 1e4 ? [comma(v / 1e4, v >= 1e6 ? 0 : 1), '萬'] : [comma(v), '']);
  const plain = (v, m) => { const [x, u] = big(m ? v : v * 1e4); return en() ? (m ? '' : 'NT$') + x + (u ? ' ' + u : '') : x + (u ? ' ' + u : '') + (m ? '' : u ? '元' : ' 元'); };
  const amt = (v, m) => { const [x, u] = big(m ? v : v * 1e4); return en() ? `${n((m ? '' : 'NT$') + x)}${u ? ' ' + u : ''}${m ? ' units' : ''}` : `${n(x)} ${u}${m ? '個單位' : '元'}`; };
  const unitOf = (v, m) => { const [a, b] = big(m ? v : v * 1e4), s = { billion: 'bn', million: 'm', thousand: 'k' }; return a.replace(/\.0$/, '') + (b ? (en() ? s[b] : ' ' + b) : ''); };
  const abs = (v) => n(Math.abs(100 * v).toFixed(1) + '%');
  const chg = (v) => (v >= 0 ? '+' : '−') + Math.abs(100 * v).toFixed(1) + '%';
  const flat = (v) => Math.abs(v) < 0.0005;
  const nm = (i) => D.names[i].replace(/ 等$/, T(' 等', ' and others')).replace('，', ', ');
  const use = (a) => `<span class="nb">${atcN(a)}</span>`; // a name that is not broken over two lines

  const cell = (a = S.a, r = S.r) => D.cells[`${a}|${r}`] || null;
  const yi = () => D.years.indexOf(S.y);
  const FILTERS = () => [
    ['a', T('用途', 'Use'), [['', T('全部用途', 'All uses')], ...Object.keys(ATC).map((a) => [a, atcN(a)])]],
    ['r', T('給藥方式', 'Route'), [['', T('全部方式', 'All routes')], ...Object.keys(ROUTE).map((r) => [r, routeN(r)])]],
    ['y', T('年份', 'Year'), D.years.map((y) => [y, String(y)])],
    ['m', T('指標', 'Measure'), [0, 1].map((i) => [i, What(i)])],
  ];
  // the scope in words: 口服的心血管用藥, oral cardiovascular drugs
  const scope = () => (en()
    ? [S.r ? (S.r === 'x' ? 'topical and other' : low1(routeN(S.r))) : '', S.a ? (S.a === 'V' ? 'unclassed' : low1(atcN(S.a))) : S.r ? '' : 'NHI', 'drugs'].filter(Boolean).join(' ')
    : S.a && S.a !== 'V' ? (S.r ? `${S.r === 'x' ? '外用與其他劑型' : routeN(S.r)}的` : '') + `${atcN(S.a)}用藥` : S.a === 'V' ? (S.r ? `${routeN(S.r)}的` : '') + '其他類用藥' : S.r === 'x' ? '外用與其他劑型的藥' : S.r ? `${routeN(S.r)}用藥` : '健保用藥');
  const Scope = () => { const s = scope(); return s[0].toUpperCase() + s.slice(1); };

  function drawFilters() {
    $1('.sy-fs').innerHTML = FILTERS().map(([k, name, list]) => `<div class="sy-f" data-f="${k}"><button type="button" aria-expanded="false" aria-controls="sy-${k}"><span>${name}</span><b></b></button>
      <fieldset class="sy-pop" id="sy-${k}" hidden><legend class="sr">${name}</legend>${list.map(([v, t]) => `<label><input type="radio" name="sy-${k}" value="${v}">${esc(t)}<span class="n" data-share="${k}:${v}"></span></label>`).join('')}</fieldset></div>`).join('');
  }
  function syncFilters() {
    const i = yi(), all = cell('', S.r) || cell('', '');
    FILTERS().forEach(([k, name, list]) => {
      const f = $1(`[data-f="${k}"]`), b = f.querySelector('button'), t = list.find(([v]) => v === S[k])[1];
      b.querySelector('b').textContent = t; b.setAttribute('aria-label', `${name}${T('：', ': ')}${t}`); f.classList.toggle('on', S[k] !== DEF[k]);
      f.querySelectorAll('input').forEach((x) => { x.checked = x.value === String(S[k]); });
    });
    // each choice says how much it is of the whole
    $$('[data-share]').forEach((el) => {
      const [k, v] = el.dataset.share.split(':'); if (!v || (k !== 'a' && k !== 'r')) return;
      const c = k === 'a' ? cell(v, S.r) : cell(S.a, v), t = k === 'a' ? cell('', S.r) : cell(S.a, '');
      el.textContent = c && t && t.y[i][S.m] ? pct(c.y[i][S.m] / t.y[i][S.m]) : '—';
    });
    $1('.sy-reset').hidden = Object.keys(DEF).every((k) => S[k] === DEF[k]);
    const tot = all.y[i][S.m];
    $1('.sy-strip').innerHTML = Object.keys(ATC).map((a) => [a, (cell(a, S.r) || { y: D.years.map(() => [0, 0]) }).y[i][S.m]]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1])
      .map(([a, v]) => `<i data-a="${a}" class="${!S.a || S.a === a ? 'on' : ''}" style="flex:${(v / tot).toFixed(5)} 1 0" data-tip="${atcN(a)}<br>${pct(v / tot)}"></i>`).join('');
    const me = cell(), whole = cell('', '').y[i][S.m];
    $1('.sy-share p').innerHTML = !S.a && !S.r ? T(`${n(S.y)} 年全部${what(S.m)}`, `All ${what(S.m)} in ${n(S.y)}`) : T(`占全部${what(S.m)} ${n(me ? pct(me.y[i][S.m] / whole) : '0%')}`, `${n(me ? pct(me.y[i][S.m] / whole) : '0%')} of all ${what(S.m)}`);
  }
  const shut = (focus) => $$('.sy-f > button[aria-expanded="true"]').forEach((b) => { b.setAttribute('aria-expanded', 'false'); b.nextElementSibling.hidden = true; if (focus) b.focus(); });
  function set(p) { S = { ...S, ...p }; api.set({ ...S }); update(); $1('.sy-live').textContent = T(`已更新：${scope()}，${S.y} 年，看${what(S.m)}`, `Updated: ${scope()}, ${S.y}, ${what(S.m)}`); }

  /* ---------- drawing ---------- */
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const { txt } = VZ, line = VZ.line;
  const hit = (x, y, w, h, tip) => `<rect class="vz-hit" x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" data-tip="${esc(tip)}"/>`;
  const tall = () => (low() ? 230 : wide.matches ? 280 : 220), shortY = (y, W) => (W < 520 ? '’' + String(y).slice(2) : y);
  const spec = (cap, head, rows, on = -1, over = null) => ({ cap, head, rows, on, over });

  /* Each chapter: nums = every figure the picture needs (so a change can glide from the old to the new), words, picture, table. */
  const CH = [{
    id: 'years', h: () => T('藥費一年比一年多嗎', 'Does spending grow every year'),
    nums: () => cell().y.map((y) => y[S.m]),
    words() {
      const c = cell(), i = yi(), y = c.y[i], prev = i ? c.y[i - 1] : null, A = c.y[0], B = c.y[c.y.length - 1], y0 = D.years[0], y1 = D.years[D.years.length - 1];
      const gv = B[0] / A[0] - 1, gq = B[1] / A[1] - 1, gu = (B[0] / B[1]) / (A[0] / A[1]) - 1, d = prev && prev[S.m] ? y[S.m] / prev[S.m] - 1 : null;
      const why = !A[0] || !A[1] || !B[0] ? T('這幾年的資料太少，看不出方向。', 'There is too little data in these years to show a direction.')
        : Math.abs(gv) < 0.02 ? T('用量和平均單價一來一往，藥費幾乎沒變。', 'Use and the average price moved against each other, so spending hardly changed.')
          : Math.abs(Math.log(1 + gq)) >= Math.abs(Math.log(1 + gu)) ? T(`藥費${gv > 0 ? '增加' : '減少'}，主要是因為用得比較${gq > 0 ? '多' : '少'}。`, `Spending ${gv > 0 ? 'rose' : 'fell'} mainly because ${gq > 0 ? 'more' : 'less'} was used.`)
            : T(`藥費${gv > 0 ? '增加' : '減少'}，主要是因為平均每單位變${gu > 0 ? '貴' : '便宜'}。`, `Spending ${gv > 0 ? 'rose' : 'fell'} mainly because the average unit became ${gu > 0 ? 'dearer' : 'cheaper'}.`);
      const step = (v, up, dn, upE, dnE) => (flat(v) ? T('一樣', 'stayed the same') : T(`${v > 0 ? up : dn} ${abs(v)}`, `${v > 0 ? upE : dnE} ${abs(v)}`));
      return [
        [T(`${n(S.y)} 年，${scope()}約 ${amt(y[S.m], S.m)}`, `${Scope()}: about ${amt(y[S.m], S.m)} in ${n(S.y)}`), `<p>${T(`用到 ${n(comma(y[2]))} 個健保代號。`, `${n(comma(y[2]))} NHI codes were used. `)}${d == null ? T('這是資料裡最早的一年。', 'This is the first year in the data.') : T(`${what(S.m)}比前一年${step(d, '多', '少')}。`, flat(d) ? 'That is the same as the year before.' : `That is ${abs(d)} ${d > 0 ? 'more' : 'less'} than the year before.`)}</p>`],
        [A[0] ? T(`從 ${n(y0)} 到 ${n(y1)} 年，藥費${step(gv, '多了', '少了')}`, `From ${n(y0)} to ${n(y1)}, spending ${step(gv, '', '', 'rose', 'fell')}`) : T('沒有更早的年份可以比', 'No earlier year to compare with'), `<p>${A[1] && B[1] ? T(`同一段時間，數量${step(gq, '多了', '少了')}，平均每單位藥費${step(gu, '貴了', '便宜了')}。`, `Over the same time, units ${step(gq, '', '', 'rose', 'fell')} and the average price of a unit ${step(gu, '', '', 'rose', 'fell')}. `) : ''}${why}</p><p class="aside">${T('平均單價會因為改用不同的藥而變，不等於藥價調整。藥價看最後一段。', 'The average also moves when people use different drugs; it is not the same as a price change. Prices are in the last chapter.')}</p>`],
      ];
    },
    key: () => `<b>${T(`每年${what(S.m)}`, `${What(S.m)} per year`)}</b>`, height: tall,
    draw(v, W, H, st) {
      const top = 26, bot = H - 24, Tk = ticks(Math.max(...v, 1), 3), mx = Tk[Tk.length - 1], unit = (x) => (x ? unitOf(x, S.m) : '0'), L = Math.max(...Tk.map((t) => wordW(unit(t), 13))) + 14, w = (W - L) / v.length, bw = Math.min(88, w * 0.6), y = (x) => bot - (x / mx) * (bot - top); let s = '';
      Tk.forEach((t) => { s += line(L, y(t), W, y(t)) + txt(L - 10, y(t) + 4, unit(t), 'n', 'end'); });
      v.forEach((x, i) => {
        const cx = L + w * (i + 0.5), on = D.years[i] === S.y, end = i === 0 || i === v.length - 1;
        s += VZ.col(cx - bw / 2, y(x), bw, bot - y(x), (st === 1 ? end : on) ? 'c5' : 'c2') + txt(cx, y(x) - 8, unit(x), `n ${on ? 'v' : ''}`, 'middle') + txt(cx, H - 5, D.years[i], `n ${on ? 'v' : ''}`, 'middle') + hit(L + w * i, 0, w, H, `${D.years[i]}<br>${plain(x, S.m)}`);
      });
      return s;
    },
    table() { const c = cell(); return spec(T(`${scope()}，每年`, `${Scope()}, by year`), [T('年', 'Year'), What(0), What(1), T('每單位', 'Per unit'), T('代號數', 'Codes'), T(`${what(S.m)}年增`, `${What(S.m)}, change`)], c.y.map((y, i) => [n(D.years[i]), plain(y[0], 0), plain(y[1], 1), y[1] ? T(comma((y[0] * 1e4) / y[1], 1) + ' 元', 'NT$' + comma((y[0] * 1e4) / y[1], 1)) : '—', comma(y[2]), i && c.y[i - 1][S.m] ? chg(y[S.m] / c.y[i - 1][S.m] - 1) : '—']), yi()); },
    say: () => T(`${scope()}每年${what(S.m)}的長條圖。`, `Bars: ${scope()}, ${what(S.m)} per year. `) + cell().y.map((y, i) => `${D.years[i]} ${plain(y[S.m], S.m)}`).join(T('，', ', ')),
  }, {
    id: 'uses', h: () => T('錢花在哪些用途', 'What the money is spent on'),
    // every use: its share of the money and of the units, among the chosen way of giving
    nums() { const i = yi(), t = cell('', S.r).y[i]; return Object.keys(ATC).flatMap((a) => { const c = cell(a, S.r); return c ? [c.y[i][0] / t[0], c.y[i][1] / t[1]] : [0, 0]; }); },
    rows() { const v = this.nums(); return Object.keys(ATC).map((a, i) => ({ a, s: [v[2 * i], v[2 * i + 1]] })).filter((x) => x.s[0] || x.s[1]).sort((x, y) => y.s[S.m] - x.s[S.m]); },
    words() {
      const R = this.rows(), m = S.m, tail = S.r ? T(`${S.r === 'x' ? '外用與其他劑型' : routeN(S.r)}裡，`, `Among ${S.r === 'x' ? 'topical and other' : low1(routeN(S.r))} drugs, `) : '', me = R.findIndex((x) => x.a === S.a), big3 = R.slice(0, 3).reduce((s, x) => s + x.s[m], 0), k = (x) => x.s[0] / x.s[1];
      const dear = R.filter((x) => x.s[0] >= 0.03 && x.s[1] > 0).sort((x, y) => k(y) - k(x))[0], cheap = R.filter((x) => x.s[1] >= 0.03).sort((x, y) => k(x) - k(y))[0], top = R.filter((x) => x.s[1] > 0).sort((x, y) => k(y) - k(x))[0];
      const lead = dear && top && dear.a !== top.a ? T('藥費占 3% 以上的用途裡，', 'Among uses with at least 3% of the money, ') : '', mine = S.a ? R[me] : null, fold = (v) => (v < 0.1 ? '<0.1' : v.toFixed(1));
      const all = cell(S.a, '').y[yi()], inj = cell(S.a, 'i'), iv = inj ? inj.y[yi()] : null, U = (a) => (en() ? `<span class="nb">${low1(atcN(a))}</span>` : use(a)), cap = (s) => s.replace(/^(<[^>]*>)?([a-z])/, (x, t, c) => (t || '') + c.toUpperCase());
      return [
        [T(`${tail}${use(R[0].a)}占${what(m)} ${n(pct(R[0].s[m]))}，排第一`, cap(`${tail}${U(R[0].a)} drugs come first, with ${n(pct(R[0].s[m]))} of the ${what(m)}`)), `<p>${T(`前三類是${R.slice(0, 3).map((x) => use(x.a)).join('、')}，合起來占 ${n(pct(big3))}。`, `The first three are ${R.slice(0, 3).map((x) => U(x.a)).join(', ')}, together ${n(pct(big3))}. `)}${me > 0 ? T(`你選的${atcN(S.a)}排第 ${n(me + 1)}，占 ${n(pct(R[me].s[m]))}。`, `Your choice, ${U(S.a)}, is number ${n(me + 1)} with ${n(pct(R[me].s[m]))}.`) : ''}</p>`],
        [mine ? T(`${use(S.a)}：錢占 ${n(pct(mine.s[0]))}，量占 ${n(pct(mine.s[1]))}`, `${use(S.a)}: ${n(pct(mine.s[0]))} of the money, ${n(pct(mine.s[1]))} of the units`) : dear && dear.s[0] > dear.s[1] ? T(`${lead}平均單價最高的是${use(dear.a)}：錢占 ${n(pct(dear.s[0]))}，量只占 ${n(pct(dear.s[1]))}`, cap(`${lead}${U(dear.a)} drugs cost the most per unit: ${n(pct(dear.s[0]))} of the money, only ${n(pct(dear.s[1]))} of the units`)) : T('錢和量的比例差不多', 'Money and units have about the same shares'),
          `<p>${mine && mine.s[1] ? T(`平均每單位的錢是${S.r ? '這種給藥方式' : '全部用藥'}的 ${n(fold(k(mine)))} 倍。`, `The average unit costs ${n(fold(k(mine)))} times that of ${S.r ? 'this route' : 'all drugs'}. `) + (dear && dear.a !== S.a && dear.s[0] > dear.s[1] ? T(`${lead}最高的是${use(dear.a)}，${n(fold(k(dear)))} 倍。`, cap(`${lead}${U(dear.a)} is the highest, ${n(fold(k(dear)))} times. `)) : '') : cheap && cheap.s[0] < cheap.s[1] ? T(`反過來，${use(cheap.a)}占了 ${n(pct(cheap.s[1]))} 的數量，藥費只占 ${n(pct(cheap.s[0]))}。`, `The other way round, ${U(cheap.a)} drugs are ${n(pct(cheap.s[1]))} of the units but ${n(pct(cheap.s[0]))} of the money. `) : ''}${T('圖上長條和圓點離得越遠，這一類的平均單價就離整體越遠。', 'The further the dot is from the end of its bar, the further that use is from the average price.')}</p>${!S.r && iv && all[0] && iv[0] ? `<p>${T(`給藥方式也一樣：${S.a ? `${atcN(S.a)}的` : ''}注射劑占數量 ${n(pct(iv[1] / all[1]))}，藥費占 ${n(pct(iv[0] / all[0]))}。`, `The same goes for the route: injections are ${n(pct(iv[1] / all[1]))} of the units and ${n(pct(iv[0] / all[0]))} of the money.`)}</p>` : ''}`],
      ];
    },
    key: () => `<b>${T(`${S.r ? (S.r === 'x' ? '外用與其他劑型' : routeN(S.r)) + '，' : ''}各用途占的比例`, `Share of each use${S.r ? ', ' + low1(routeN(S.r)) : ''}`)}</b><span class="vz-lg"><span class="c4">${What(S.m)}</span><span class="ring">${What(1 - S.m)}</span></span>`,
    height() { return this.rows().length * (low() ? 17 : wide.matches ? 21 : 19) + 42; },
    draw(v, W, H, st) {
      const ks = Object.keys(ATC), m = S.m, R = this.rows().map((x) => { const i = ks.indexOf(x.a); return { a: x.a, s: [v[2 * i], v[2 * i + 1]] }; }), narrow = W < 520;
      const L = Math.min(narrow ? 112 : 176, Math.max(...R.map((r) => wordW(atcN(r.a)))) + 14), right = narrow ? 58 : 124, cols = narrow ? [m] : [m, 1 - m], Tk = ticks(Math.max(...R.flatMap((x) => x.s), 0.05), narrow ? 3 : 4), M = Tk[Tk.length - 1], x = (p) => L + (p / M) * (W - L - right), y0 = 20, rh = (H - 22 - y0) / R.length, cx = (k) => W - (cols.length - 1 - k) * 58; let s = cols.map((w, k) => txt(cx(k), 11, What(w), k ? '' : 'w', 'end')).join('');
      Tk.forEach((t) => { s += line(x(t), y0, x(t), H - 20) + txt(x(t), H - 4, Math.round(t * 100) + '%', 'n', 'middle'); });
      R.forEach((r, i) => {
        const y = y0 + i * rh, on = !S.a || S.a === r.a, bh = Math.min(14, rh - 6), my = y + rh / 2, dx = x(r.s[1 - m]);
        s += txt(L - 10, my + 4, cut(atcN(r.a), L - 10), on ? 'w' : '', 'end') + `<rect x="${f1(x(0))}" y="${f1(my - bh / 2)}" width="${f1(Math.max(0, x(r.s[m]) - x(0)))}" height="${f1(bh)}" rx="2" class="${on ? (st === 1 ? 'c3' : S.a || i < 3 ? 'c5' : 'c3') : 'c2'}"/>`;
        if (st === 1 && on) s += `<line x1="${f1(Math.min(dx, x(r.s[m])))}" x2="${f1(Math.max(dx, x(r.s[m])))}" y1="${f1(my)}" y2="${f1(my)}" class="sy-gap"/>`;
        s += `<circle cx="${f1(dx)}" cy="${f1(my)}" r="${st === 1 ? 5 : 4}" class="sy-ring"${on ? '' : ' opacity=".35"'}/>`;
        cols.forEach((w, k) => { s += txt(cx(k), my + 4, pct(r.s[w]), `n ${on && !k ? 'v' : ''}`, 'end'); });
        s += `<rect class="vz-hit" x="0" y="${f1(y)}" width="${W}" height="${f1(rh)}" data-a="${r.a}" data-go1 data-tip="${esc(`${atcN(r.a)}<br>${What(0)} ${pct(r.s[0])}<br>${What(1)} ${pct(r.s[1])}`)}"/>`;
      });
      return s;
    },
    table() { const i = yi(), R = this.rows(); return spec(T(`${n(S.y)} 年${S.r ? `，${routeN(S.r)}` : ''}，各用途；點一類就只看它`, `By use in ${n(S.y)}${S.r ? ', ' + low1(routeN(S.r)) : ''}; press one to see only that`), [T('用途', 'Use'), What(0), T('藥費占比', 'Of the money'), T('數量占比', 'Of the units')], R.map((x) => [`<button type="button" data-a="${x.a}" aria-pressed="${S.a === x.a}">${atcN(x.a)}</button>`, plain(cell(x.a, S.r).y[i][0], 0), pct(x.s[0]), pct(x.s[1])]), S.a ? R.findIndex((x) => x.a === S.a) : -1); },
    say() { return T(`各用途占${what(S.m)}比例的橫條圖，圓點是${what(1 - S.m)}的比例。`, `Bars: each use's share of ${what(S.m)}; the dots are its share of ${what(1 - S.m)}. `) + this.rows().slice(0, 3).map((x) => `${atcN(x.a)} ${pct(x.s[S.m])}`).join(T('，', ', ')); },
  }, {
    id: 'few', h: () => T('錢集中在少數成分嗎', 'Do a few substances take most of it'),
    top: () => cell().top[yi()][S.m],
    nums() { return this.top().c; },
    words() {
      const t = this.top(), w = what(S.m), at10 = t.c[D.ranks.indexOf(10)]; if (!t.n) return [[T('這一年沒有資料', 'No data for this year'), ''], ['', '']];
      const k = Math.min(10, t.n);
      return [
        [T(`前 ${n(k)} 個成分占${w} ${n(pct(at10))}`, `The first ${n(k)} substance${k > 1 ? 's' : ''} take${k > 1 ? '' : 's'} ${n(pct(at10))} of the ${w}`), `<p>${T(`排第一的是 ${esc(nm(t.l[0][0]))}，約 ${amt(t.l[0][1], S.m)}${t.l[1] ? `；第二是 ${esc(nm(t.l[1][0]))}` : ''}。`, `First is ${esc(nm(t.l[0][0]))}, about ${amt(t.l[0][1], S.m)}${t.l[1] ? `; second is ${esc(nm(t.l[1][0]))}` : ''}. `)}${T('前十名在圖下面的表格，點名字就查那個成分。', 'The first ten are in the table under the chart; press a name to look it up.')}</p>`],
        [T(`${n(comma(t.half))} 個成分就占了一半`, `${n(comma(t.half))} substance${t.half > 1 ? 's' : ''} make${t.half > 1 ? '' : 's'} up half`), `<p>${T(`這一年${scope()}一共有 ${n(comma(t.n))} 個成分，也就是其中 ${n(pct(t.half / t.n))} 就占了一半的${w}。`, `${Scope()} had ${n(comma(t.n))} substance${t.n > 1 ? 's' : ''} this year, so ${n(pct(t.half / t.n))} of them take half of the ${w}.`)}</p>${t.n > 20 ? `<p class="aside">${T('曲線越快往上衝，代表越集中。', 'The faster the curve climbs, the more it is concentrated.')}</p>` : ''}`],
      ];
    },
    key: () => `<b>${T(`成分從大排到小，累計占${what(S.m)}的比例`, `Substances from the largest, running share of the ${what(S.m)}`)}</b>`, height: tall,
    draw(v, W, H, st) {
      const t = this.top(), L = 46, top = 14, bot = H - 40, X = (k) => L + 8 + (Math.log(k) / Math.log(500)) * (W - L - 24), Y = (p) => bot - p * (bot - top); let s = '';
      [0, 0.25, 0.5, 0.75, 1].forEach((p) => { s += line(L, Y(p), W, Y(p)) + txt(L - 8, Y(p) + 4, p * 100 + '%', 'n', 'end'); });
      const R = D.ranks.filter((k) => k <= Math.max(t.n, 1)), P = R.map((k) => [X(k), Y(v[D.ranks.indexOf(k)])]); if (t.n < 500 && t.n > R[R.length - 1]) P.push([X(t.n), Y(1)]);
      const d = P.map((p, i) => (i ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
      s += `<path d="${d}L${f1(P[P.length - 1][0])} ${bot}L${f1(P[0][0])} ${bot}Z" class="c1"/><path d="${d}" class="vz-l c5"/>`;
      (W < 520 ? [1, 5, 10, 50, 100, 500] : [1, 2, 5, 10, 20, 50, 100, 200, 500]).forEach((k) => { s += txt(X(k), bot + 18, k, 'n', 'middle'); });
      s += txt((L + W) / 2, H - 4, T('前幾個成分', 'how many substances'), '', 'middle');
      const mark = (x, y, a) => { const left = x > 170, ly = left ? Math.max(y - 10, 11) : Math.min(y + 20, bot - 6); return line(x, y, x, bot, 'vz-ax') + `<circle cx="${f1(x)}" cy="${f1(y)}" r="5" class="sy-dot"/>` + txt(x + (left ? -8 : 10), ly, a, 'v', left ? 'end' : 'start'); };
      if (st === 1 && t.half) s += mark(X(Math.min(500, t.half)), Y(t.n > 1 ? 0.5 : 1), T(`前 ${comma(t.half)} 個占一半`, `the first ${comma(t.half)} take half`));
      else if (t.n >= 10) s += mark(X(10), Y(v[D.ranks.indexOf(10)]), T(`前 10 個占 ${pct(v[D.ranks.indexOf(10)])}`, `the first 10 take ${pct(v[D.ranks.indexOf(10)])}`));
      R.forEach((k, i) => { const a = i ? (P[i - 1][0] + P[i][0]) / 2 : L, b = i < R.length - 1 ? (P[i][0] + P[i + 1][0]) / 2 : W; s += hit(a, 0, b - a, bot, T(`前 ${k} 個成分`, `first ${k}`) + `<br>${pct(v[D.ranks.indexOf(k)])}`); });
      return s;
    },
    table() { const t = this.top(); let run = 0; return spec(T(`${n(S.y)} 年${scope()}，${what(S.m)}最多的 ${n(t.l.length)} 個成分`, `${Scope()} in ${n(S.y)}, the ${n(t.l.length)} largest by ${what(S.m)}`), [T('成分', 'Substance'), What(S.m), T('占比', 'Share'), T('累計', 'Running')], t.l.map((x, i) => { run += x[2]; const name = D.names[x[0]]; return [`${n(i + 1)} <button type="button" data-find="${esc(name.replace(/ 等$/, '').replace('，', ' '))}">${esc(nm(x[0]))}</button>`, plain(x[1], S.m), pct(x[2]), pct(run)]; })); },
    say() { const t = this.top(); return T(`累計曲線。前 ${Math.min(10, t.n)} 個成分占 ${pct(t.c[D.ranks.indexOf(10)])}，${t.half} 個成分占一半，全部 ${t.n} 個。`, `Running share. The first ${Math.min(10, t.n)} substances take ${pct(t.c[D.ranks.indexOf(10)])}; ${t.half} take half, of ${t.n} in all.`); },
  }, {
    id: 'kinds', h: () => T('學名藥占多少', 'How much is generic'),
    // for each year the shares of the three kinds: of the units, then of the money
    nums: () => cell().mix.flatMap((ks) => [1, 0].flatMap((w) => { const t = ks.reduce((s, k) => s + k[w], 0) || 1; return ks.map((k) => k[w] / t); })),
    words() {
      const v = this.nums(), o = yi() * 6, q = v.slice(o, o + 3), m = v.slice(o + 3, o + 6), f = v.slice(0, 6);
      if (!(q[0] + q[1] + q[2])) return [[T('這個篩選沒有可以比較的品項', 'Nothing to compare with these filters'), ''], ['', '']];
      return [
        [T(`${n(S.y)} 年，學名藥占${S.a || S.r ? '這些藥' : ''}數量的 ${n(pct(q[1]))}`, `Generics were ${n(pct(q[1]))} of the units in ${n(S.y)}`), `<p>${T(`原廠藥占 ${n(pct(q[0]))}${q[2] >= 0.0005 ? `，生物相似藥占 ${n(pct(q[2]))}` : ''}。`, `Originators were ${n(pct(q[0]))}${q[2] >= 0.0005 ? ` and biosimilars ${n(pct(q[2]))}` : ''}. `)}${yi() > 0 ? T(`${n(D.years[0])} 年時學名藥占 ${n(pct(f[1]))}。`, `In ${n(D.years[0])} generics were ${n(pct(f[1]))}.`) : ''}</p>`],
        [T(`換成藥費，學名藥占 ${n(pct(m[1]))}`, `Of the money, generics take ${n(pct(m[1]))}`), `<p>${m[1] < q[1] - 0.02 ? T('量占比高、錢占比低，表示這裡的學名藥平均比原廠藥便宜，或是貴的藥還沒有學名藥。', 'A large share of the units and a small one of the money means that generics here cost less on average, or that the dear drugs have none yet. ') : m[1] > q[1] + 0.02 ? T('錢占比反而比量高，表示這裡用得多的原廠品項單價不高。', 'Their share of the money is even larger, so the originators used most here are not dear. ') : T('錢和量的占比差不多。', 'The two shares are about the same. ')}${T(`原廠藥占藥費 ${n(pct(m[0]))}。`, `Originators take ${n(pct(m[0]))} of the money.`)}</p><p class="aside">${T('「學名藥」含一般學名藥和 BA/BE 學名藥，包括點滴、維他命這類沒有原廠對照的老藥。', 'Generics include BA/BE and other generics, also old drugs with no originator left, such as infusions and vitamins.')}</p>`],
      ];
    },
    key: () => `<b>${T('各類藥占的比例', 'Shares by kind')}</b><span class="vz-lg">${KIND().map((k, i) => `<span class="${['c5', 'c3', 'c2'][i]}">${k}</span>`).join('')}</span>`, height: tall,
    draw(v, W, H, st) {
      const gap = W < 520 ? 18 : 40, pw = (W - gap) / 2, top = 26, bot = H - 22, Y = (p) => bot - p * (bot - top), k = D.years.length; let s = '';
      [0, 1].forEach((pn) => {
        const x0 = pn * (pw + gap), w = pw / k, bw = Math.min(64, w - 6), name = pn ? T('占藥費', 'Of the money') : T('占數量', 'Of the units');
        s += txt(x0, 12, name, st === pn ? 'v' : 'w');
        D.years.forEach((y, i) => {
          const on = y === S.y, x = x0 + w * i + (w - bw) / 2; let run = 0;
          ['c5', 'c3', 'c2'].forEach((c, j) => {
            const p = v[i * 6 + pn * 3 + j], h = Y(run) - Y(run + p); if (h > 0.4) s += `<rect x="${f1(x)}" y="${f1(Y(run + p) + 1)}" width="${f1(bw)}" height="${f1(Math.max(0, h - 2))}" class="${c}"/>`;
            if (on && h > 20 && bw > 34) s += txt(x + bw / 2, Y(run + p / 2) + 4, bw > 48 ? pct(p) : Math.round((100 * p).toFixed(1)) + '%', 'n in ' + c, 'middle'); run += p;
          });
          s += txt(x + bw / 2, H - 5, shortY(y, W), `n ${on ? 'v' : ''}`, 'middle') + hit(x0 + w * i, 0, w, H, `${y}, ${name}<br>` + KIND().map((q, c) => `${q} ${pct(v[i * 6 + pn * 3 + c])}`).join('<br>'));
        });
      });
      return s;
    },
    table() { const v = this.nums(); return spec(T(`${scope()}，三類藥的占比`, `${Scope()}, shares by kind`), [T('年', 'Year'), ...KIND(), ...KIND()], D.years.map((y, i) => [n(y), ...v.slice(i * 6, i * 6 + 6).map((p) => pct(p))]), yi(), [T('占數量', 'Of the units'), T('占藥費', 'Of the money')]); },
    say() { const v = this.nums(), o = yi() * 6; return T(`兩組堆疊長條圖。${S.y} 年學名藥占數量 ${pct(v[o + 1])}，占藥費 ${pct(v[o + 4])}。`, `Two sets of stacked bars. In ${S.y} generics were ${pct(v[o + 1])} of the units and ${pct(v[o + 4])} of the money.`); },
  }, {
    id: 'prices', h: () => T('同一批藥，十年來的價格', 'The same drugs, ten years of prices'),
    nums: () => (cell().rel ? cell().rel.p.flat() : null),
    words() {
      const r = cell().rel, y0 = D.pyears[0], y1 = D.pyears[D.pyears.length - 1]; if (!r) return [[T('這個篩選的品項太少', 'Too few items with these filters'), `<p>${T(`${n(y0)} 年到現在每年都在給付的不到 ${n(5)} 項，不畫圖。換一種用途或給藥方式看看。`, `Fewer than ${n(5)} items have been paid every year since ${n(y0)}, so there is no chart. Try another use or route.`)}</p>`], ['', '']];
      const [m, lo, hi] = r.p[r.p.length - 1], drop = (x) => n((100 - x).toFixed(1) + '%'), rise = (x) => n((x - 100).toFixed(1) + '%');
      return [
        [m < 99.95 ? T(`一半的品項比 ${n(y0)} 年便宜 ${drop(m)} 以上`, `Half the items are at least ${drop(m)} cheaper than in ${n(y0)}`) : m <= 100.05 ? T(`一般品項的價格和 ${n(y0)} 年一樣`, `The middle item costs the same as in ${n(y0)}`) : T(`一半的品項比 ${n(y0)} 年貴 ${rise(m)} 以上`, `Half the items are at least ${rise(m)} dearer than in ${n(y0)}`), `<p>${T(`這裡只看 ${n(y0)} 到 ${n(y1)} 年、每年 7 月 1 日都在給付的 ${n(comma(r.n))} 項，把 ${n(y0)} 年的價格當成 ${n(100)}，粗線是中間那一項。`, `These are the ${n(comma(r.n))} items paid on 1 July of every year from ${n(y0)} to ${n(y1)}, with the price in ${n(y0)} set to ${n(100)}. The line is the middle item.`)}</p>`],
        [lo < 99.95 ? T(`降最多的四分之一，至少降了 ${drop(lo)}`, `The quarter that fell most lost at least ${drop(lo)}`) : T('連最便宜的四分之一都沒有降', 'Not even the lowest quarter fell'), `<p>${hi >= 100.05 ? T(`另一頭有四分之一漲了 ${rise(hi)} 以上。`, `At the other end, a quarter rose by at least ${rise(hi)}. `) : hi >= 99.95 ? T('另一頭有四分之一以上完全沒降，或是漲價。', 'At the other end, more than a quarter did not fall at all, or rose. ') : T(`降最少的四分之一，也還是降了（最多降 ${drop(hi)}）。`, `Even the quarter that fell least did fall (by up to ${drop(hi)}). `)}${T('淺色的範圍是中間一半的品項。', 'The pale band is the middle half of the items.')}</p><p class="aside">${T('中途取消給付的藥不在裡面，那些藥的價格走勢可能不同。', 'Drugs delisted on the way are left out; their prices may have moved differently.')}</p>`],
      ];
    },
    key: () => `<b>${T(`支付價，${n(D.pyears[0])} 年 = ${n(100)}`, `NHI price, ${n(D.pyears[0])} = ${n(100)}`)}</b><span class="vz-lg"><span class="line c5">${T('中位數', 'Median')}</span><span class="c2">${T('中間一半的品項', 'Middle half')}</span></span>`, height: tall,
    draw(v, W, H, st) {
      if (!v) return '';
      const L = 38, R = 46, top = 12, bot = H - 24, K = D.pyears.length, lo = Math.floor(Math.min(...v, 95) / 10) * 10, hi = Math.ceil(Math.max(...v, 100) / 10) * 10 + (Math.max(...v) > 100 ? 0 : 5), X = (i) => L + 6 + (i * (W - L - R)) / (K - 1), Y = (p) => bot - ((p - lo) / (hi - lo)) * (bot - top), g = hi - lo > 60 ? 20 : 10; let s = '';
      for (let t = lo; t <= hi; t += g) s += line(L, Y(t), W - R + 6, Y(t)) + txt(L - 8, Y(t) + 4, t, 'n', 'end');
      const at = (j) => D.pyears.map((_, i) => [X(i), Y(v[i * 3 + j])]), path = (p) => p.map((q, i) => (i ? 'L' : 'M') + f1(q[0]) + ' ' + f1(q[1])).join('');
      s += `<path d="${path(at(2))}${path(at(1).reverse()).replace('M', 'L')}Z" class="${st === 1 ? 'c2' : 'c1'}"/>` + `<line x1="${L}" x2="${W - R + 6}" y1="${f1(Y(100))}" y2="${f1(Y(100))}" class="vz-ax" stroke-dasharray="4 4"/>` + `<path d="${path(at(0))}" class="vz-l c5"/>`;
      const e = K - 1, ys = [Y(v[e * 3 + 2]), Y(v[e * 3]), Y(v[e * 3 + 1])]; for (let k = 1; k < 3; k++) if (ys[k] - ys[k - 1] < 15) ys[k] = ys[k - 1] + 15;
      s += txt(X(e) + 9, ys[1] + 4, Math.round(v[e * 3]), 'n v') + (st === 1 ? txt(X(e) + 9, ys[0] + 4, Math.round(v[e * 3 + 2]), 'n') + txt(X(e) + 9, ys[2] + 4, Math.round(v[e * 3 + 1]), 'n') : '');
      D.pyears.forEach((y, i) => {
        const on = y === S.y; if (on || i === e) s += `<circle cx="${f1(X(i))}" cy="${f1(Y(v[i * 3]))}" r="4.5" class="c5 vz-dot"/>`;
        if ((i % 2 === 0 || on) && !(on && i % 2 && W < 520)) s += txt(X(i), H - 5, shortY(y, W), `n ${on ? 'v' : ''}`, 'middle');
        const a = i ? (X(i - 1) + X(i)) / 2 : L, b = i < e ? (X(i) + X(i + 1)) / 2 : W; s += hit(a, 0, b - a, H, `${y}<br>${T('中位數', 'Median')} ${v[i * 3].toFixed(1)}<br>${T('中間一半', 'Middle half')} ${v[i * 3 + 1].toFixed(1)}–${v[i * 3 + 2].toFixed(1)}`);
      });
      return s;
    },
    table() { const r = cell().rel; return r ? spec(T(`${scope()}，${n(comma(r.n))} 項一直在給付的品項`, `${Scope()}, ${n(comma(r.n))} items paid all along`), [T('年', 'Year'), T('中位數', 'Median'), T('較低的四分之一', 'Lower quarter'), T('較高的四分之一', 'Upper quarter')], r.p.map((p, i) => [n(D.pyears[i]), p[0].toFixed(1), p[1].toFixed(1), p[2].toFixed(1)]), D.pyears.indexOf(S.y)) : null; },
    say() { const r = cell().rel, z = D.pyears[D.pyears.length - 1]; return r ? T(`折線圖。${D.pyears[0]} 年的價格是 100，${z} 年中位數 ${r.p[r.p.length - 1][0].toFixed(1)}。`, `Line. Prices in ${D.pyears[0]} are 100; the median in ${z} is ${r.p[r.p.length - 1][0].toFixed(1)}.`) : T('品項太少，沒有圖。', 'Too few items for a chart.'); },
  }];

  /* ---------- the report ---------- */
  function build() {
    box.innerHTML = `<header class="sy-top"><h2>${T('健保藥費花在哪裡', 'Where the NHI’s drug money goes')}</h2>
        <p>${T('健保一年用掉兩百多億個單位的藥。這裡用健保署公開的用藥量和支付價，看錢流向哪些藥、哪些成分，以及藥價十年來怎麼變。選一種用途或給藥方式，下面的文字、圖和表格都會跟著換。', 'Taiwan’s National Health Insurance pays for more than twenty billion units of drugs a year. With its published claims and prices, this shows which drugs and substances the money goes to, and how prices moved over ten years. Choose a use or a route, and the words, charts and tables below follow.')}</p></header>
      <div class="sy-bar"><div class="sy-fs" role="group" aria-label="${T('篩選', 'Filters')}"></div><div class="sy-share"><div class="sy-strip" aria-hidden="true"></div><p></p><button type="button" class="sy-reset" hidden>${T('重設', 'Reset')}</button></div></div>
      <p class="sr sy-live" aria-live="polite"></p>
      ${CH.map((c) => `<section class="sy-ch" data-ch="${c.id}" aria-labelledby="sy-h-${c.id}"><h3 class="sy-h" id="sy-h-${c.id}">${c.h()}</h3>
        <div class="sy-steps">${[0, 1].map((i) => `<div class="sy-step${i ? '' : ' on'}" data-step="${i}"></div>`).join('')}</div>
        <div class="sy-fig vz"><div class="sy-plot"><div class="sy-k"></div><svg role="img"></svg><p class="sy-none" hidden>${T('這個篩選沒有足夠的資料。', 'There is not enough data for these filters.')}</p></div>
        <div class="vz-t" tabindex="0" role="region" aria-label="${c.h()}${T('：資料表', ': data table')}"></div></div></section>`).join('')}
      <details class="sy-about"><summary>${T('這些數字怎麼來的', 'Where these figures come from')}</summary>
        <p>${T('<b>藥費是估算。</b>每年申報的數量，乘上當年 7 月 1 日的健保支付價，不是健保署實際付出的金額：沒有扣掉藥品給付協議的返還，包裹支付裡的藥也照支付價算。', '<b>The money is an estimate:</b> the units claimed each year times the NHI price on 1 July. It is not what the NHI really paid: rebates from price agreements are not taken off, and drugs inside bundled payments are counted at their price.')}</p>
        <p>${T('<b>數量的單位不一樣。</b>一顆錠劑、一支針劑、一瓶藥水都算一個單位，適合看同一類藥的變化，不適合拿針劑直接比錠劑。', '<b>Units differ.</b> A tablet, a vial and a bottle each count as one, so compare a kind of drug over time, not injections with tablets.')}</p>
        <p>${T('<b>成分</b>依 ATC 第五層；一個代碼裡有好幾種成分時，列出金額最大的一種，後面加「等」。<b>原廠藥、學名藥、生物相似藥</b>依健保署的藥品分類，沒有分類的品項不列入那一張圖。', '<b>Substances</b> are ATC level 5; where one code covers several, the largest is named, with “and others”. <b>Originators, generics and biosimilars</b> follow the NHI’s own classes; items without one are left out of that chart.')}</p>
        <p>${T(`資料來源：健保署「健保用藥品項」與「健保藥品使用量」，資料日期 ${n(D.built)}。篩選只記在這台裝置的瀏覽器裡。`, `Sources: the NHIA drug list and drug usage data, as of ${n(D.built)}. Your choices are kept only in this browser.`)}</p></details>`;
    CH.forEach((c) => { c.el = $1(`[data-ch="${c.id}"]`); c.svg = c.el.querySelector('svg'); c.step = 0; c.now = null; });
  }
  const empty = (c) => !cell() || (c.id !== 'uses' && !cell().y[yi()][S.m] && c.id !== 'prices') || !c.nums();
  function paint(c, v) {
    const none = empty(c); c.el.querySelector('.sy-none').hidden = !none; c.svg.style.display = none ? 'none' : ''; if (none) return;
    const p = c.svg.parentElement, cs = getComputedStyle(p), W = Math.round(p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), H = c.height(); if (W < 50) return;
    c.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); c.svg.setAttribute('width', W); c.svg.setAttribute('height', H); c.svg.innerHTML = c.draw(v, W, H, c.step);
  }
  // from the figures on screen to the new ones; a different shape, or a reader who wants no motion, gets them at once
  function glide(c) {
    const to = empty(c) ? null : c.nums(), from = c.now; cancelAnimationFrame(c.raf); clearTimeout(c.end);
    if (!to || !from || from.length !== to.length || calm.matches || document.hidden) { c.now = to; paint(c, to); return; }
    const t0 = performance.now(), run = (t) => { const k = Math.min(1, (t - t0) / 380), e = 1 - (1 - k) ** 3; c.now = to.map((x, i) => from[i] + (x - from[i]) * e); paint(c, k < 1 ? c.now : to); if (k < 1) c.raf = requestAnimationFrame(run); };
    c.raf = requestAnimationFrame(run); c.end = setTimeout(() => { cancelAnimationFrame(c.raf); c.now = to; paint(c, to); }, 600);
  }
  function update() {
    syncFilters();
    CH.forEach((c) => {
      const has = !!cell(), w = has ? c.words() : [[T(`${scope()}沒有資料`, `No data for ${scope()}`), `<p>${T('換一種用途或給藥方式看看。', 'Try another use or route.')}</p>`], ['', '']];
      c.el.querySelectorAll('.sy-step').forEach((el, i) => { el.innerHTML = w[i][0] || w[i][1] ? `<h4>${w[i][0]}</h4>${w[i][1]}` : ''; el.hidden = !el.innerHTML; });
      const t = has ? c.table() : null, tw = c.el.querySelector('.vz-t'); c.el.querySelector('.sy-k').innerHTML = has ? c.key() : ''; tw.innerHTML = t ? table(t) : ''; tw.hidden = !t;
      c.svg.setAttribute('aria-label', has ? c.say() : T('沒有資料', 'No data')); glide(c);
    });
  }
  // the words in the middle of what is free (on a phone: under the chart) set what the chart points out
  let seen = null, sized = null, wasW = 0, wasLow = false;
  function watch() {
    if (seen) seen.disconnect(); if (sized) sized.disconnect();
    seen = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return; const c = CH.find((x) => x.el.contains(e.target)), s = +e.target.dataset.step; if (!c) return;
      c.el.querySelectorAll('.sy-step').forEach((x) => x.classList.toggle('on', x === e.target)); if (c.step !== s) { c.step = s; paint(c, c.now); }
    }), { rootMargin: wide.matches ? '-42% 0px -56% 0px' : '-62% 0px -36% 0px' });
    $$('.sy-step').forEach((s) => seen.observe(s));
    sized = new ResizeObserver(() => { const b = $1('.sy-bar'); if (!b || !b.offsetHeight) return; box.style.setProperty('--sy-bar', b.offsetHeight + 'px'); if (box.clientWidth !== wasW || low() !== wasLow) { wasW = box.clientWidth; wasLow = low(); CH.forEach((c) => paint(c, c.now)); } });
    sized.observe(box);
  }
  wide.addEventListener('change', () => { if (box && box.isConnected) watch(); });
  addEventListener('resize', () => { if (box && box.isConnected && low() !== wasLow) { wasLow = low(); CH.forEach((c) => paint(c, c.now)); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box) shut(true); });
  document.addEventListener('pointerdown', (e) => { if (box && !(e.target.closest && e.target.closest('.sy-f'))) shut(); });

  function wire() {
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.sy-f > button');
      if (b) { const was = b.getAttribute('aria-expanded') === 'true'; shut(); if (was) return; b.setAttribute('aria-expanded', 'true'); const p = b.nextElementSibling; p.hidden = false; const on = p.querySelector(':checked'); if (on) { on.focus({ preventScroll: true }); p.scrollTop = Math.max(0, on.closest('label').offsetTop - 120); } return; }
      // a press on a choice closes the list; the arrow keys only move through it (on the click: a list gone earlier takes no choice)
      if (e.detail && e.target.closest('.sy-pop label') && e.target.tagName !== 'INPUT') { setTimeout(() => shut(true), 0); return; }
      const a = e.target.closest('[data-a]'); if (a) { set({ a: S.a === a.dataset.a ? '' : a.dataset.a }); return; }
      const q = e.target.closest('[data-find]'); if (q) { api.go(q.dataset.find); return; }
      if (e.target.closest('.sy-reset')) { set({ ...DEF }); $1('.sy-f > button').focus(); }
    });
    box.addEventListener('change', (e) => { if (!/^sy-/.test(e.target.name || '')) return; const k = e.target.name.slice(3), v = e.target.value; set({ [k]: k === 'y' || k === 'm' ? +v : v }); });
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.sy-pop input')) { e.preventDefault(); shut(true); } });
  }
  return {
    mount(el, o) {
      box = el; api = o; D = o.data; DEF.y = D.years[D.years.length - 1];
      const v = o.get() || {}; S = { a: ATC[v.a] ? v.a : '', r: ROUTE[v.r] ? v.r : '', y: D.years.includes(v.y) ? v.y : DEF.y, m: v.m === 1 ? 1 : 0 };
      wasW = 0; build(); drawFilters(); wire(); watch(); update();
    },
  };
})();
