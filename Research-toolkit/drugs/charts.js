/* The drug lookup's charts, in one manner: a title, an SVG drawn at the width it has, and the figures in a table under it.
   VZ.hold(spec) gives a place to put in any HTML string; it is filled as soon as it is on the page, drawn again when its
   width changes, and when a chart with the same id comes back with other figures it glides from the old ones to the new.
   After editing, change the ?v= on its <script> tag in index.html. */
var VZ = (() => {
  'use strict';
  const T = (zh, en) => (window.RT && RT.lang === 'en' ? en : zh);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const specs = new Map(), was = new Map();          // what a place will hold; the figures a chart id showed last
  let seq = 0;

  /* ---------- small parts ---------- */
  const f1 = (v) => (Math.round(v * 10) / 10).toString();
  const txt = (x, y, s, c = '', a = 'start', more = '') => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${a}" class="${c}"${more}>${esc(s)}</text>`;
  const rect = (x, y, w, h, c, more = '') => `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" class="${c}"${more}/>`;
  const hit = (x, y, w, h, tip, more = '') => `<rect class="vz-hit" x="${f1(x)}" y="${f1(y)}" width="${f1(Math.max(0, w))}" height="${f1(Math.max(0, h))}" data-tip="${esc(tip)}"${more}/>`;
  const line = (x1, y1, x2, y2, c = 'vz-g') => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" class="${c}"/>`;
  // a bar with its two far corners rounded, standing on the axis
  const col = (x, y, w, h, c, more = '') => { const r = Math.min(3, h, w / 2); return h <= 0 ? '' : `<path d="M${f1(x)} ${f1(y + h)}V${f1(y + r)}q0 ${-r} ${r} ${-r}H${f1(x + w - r)}q${r} 0 ${r} ${r}V${f1(y + h)}Z" class="${c}"${more}/>`; };
  // how wide a word is, near enough to know whether it fits
  const wide = (s, px = 13) => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 1 : 0.58), 0) * px;
  const cut = (s, room, px = 13) => { s = String(s); if (wide(s, px) <= room) return s; let t = ''; for (const c of s) { if (wide(t + c + '…', px) > room) break; t += c; } return t + '…'; };
  function ticks(max, k = 3) { if (!(max > 0)) return [0, 1]; const raw = max / k, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((x) => x * p >= raw - 1e-9) * p, out = []; for (let v = 0; v < max + s * 0.999; v += s) out.push(+v.toPrecision(10)); return out; }
  // every how many labels there is room for
  const thin = (xs, w) => Math.max(1, Math.ceil((Math.max(...xs.map((x) => wide(x, 13))) + 6) / w));
  const pct = (v, d = 1) => (v > 0 && v < 0.0005 ? '<0.1' : (100 * v).toFixed(d)) + '%';
  // {cap, head, rows, on, over}: the first cell of a row names it; cells may hold HTML (buttons that filter or open)
  const table = ({ cap, head, rows, on = -1, over = null, cls = '' }) => `<table class="${cls}${over ? ' two' : ''}"><caption>${cap}</caption><thead>${over ? `<tr><td></td>${over.map((h) => `<th scope="colgroup" colspan="${(head.length - 1) / over.length}">${h}</th>`).join('')}</tr>` : ''}<tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr${on === i ? ' class="on"' : ''}><th scope="row">${r[0]}</th>${r.slice(1).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

  /* ---------- pictures: each gives {nums, h, draw(v, W, H)} ---------- */
  // columns over years or months. parts: [[a, b], …] stacks them in the classes of keys; soft marks a year that is not over
  function bars({ xs, v, parts = null, keys = null, on = -1, soft = [], fmt = String, axis = fmt, cls = 'c3', h = 210, labels = true, tips = null, data = null, edges = null, k = 3 }) {
    const K = parts ? parts[0].length : 1;
    return { nums: parts ? parts.flat() : v, h, draw(a, W, H) {
      const top = 22, bot = H - 22, sum = (i) => { let s = 0; for (let j = 0; j < K; j++) s += a[i * K + j]; return s; };
      const Tk = ticks(Math.max(...xs.map((_, i) => sum(i)), 0), k), mx = Tk[Tk.length - 1], L = Math.max(...Tk.map((t) => wide(axis(t), 13))) + 12, w = (W - L - (edges ? 14 : 0)) / xs.length, bw = edges ? w - 2 : Math.min(64, Math.max(2, w * 0.66)), Y = (n) => bot - (n / mx) * (bot - top), every = thin(edges || xs, w); let s = '';
      if (edges) edges.forEach((x, i) => { if (i % every === 0) s += txt(L + w * i, H - 5, x, 'n', 'middle'); });
      Tk.forEach((t) => { s += line(L, Y(t), W, Y(t)) + txt(L - 8, Y(t) + 4, axis(t), 'n', 'end'); });
      xs.forEach((x, i) => {
        const cx = L + w * (i + 0.5), t = sum(i), dim = soft[i] ? ' vz-soft' : '', hot = on === i; let y = bot;
        for (let j = 0; j < K; j++) { const hh = bot - Y(a[i * K + j]); if (hh > 0.3) { y -= hh; const c = (keys ? keys[j] : hot ? 'c5' : cls) + dim; s += j === K - 1 || !a.slice(i * K + j + 1, i * K + K).some((n) => n > 0) ? col(cx - bw / 2, y, bw, hh - (j ? 1 : 0), c) : rect(cx - bw / 2, y, bw, hh - (j ? 1 : 0), c); } }
        const lab = fmt(t); if (labels && t > 0 && wide(lab, 12.5) < w + 6) s += txt(cx, Y(t) - 7, lab, 'n' + (hot ? ' v' : ''), 'middle');
        if (!edges && i % every === 0) s += txt(cx, H - 5, x, 'n' + (hot ? ' v' : ''), 'middle');
        s += hit(L + w * i, 0, w, H, tips ? tips[i] : `${x}<br>${fmt(v ? v[i] : t)}`, data && data[i] ? ' ' + data[i] + ' data-go1' : '');
      });
      return s;
    } };
  }
  // rows, longest first as given: a name, a bar, a figure. data = attributes for a press on the row
  function hbars({ rows, max = 0, rh = 26, name = 0.4 }) {
    return { nums: rows.map((r) => r.v), h: rows.length * rh + 4, draw(a, W) {
      const L = Math.min(W * name, Math.max(...rows.map((r) => wide(r.name)), 30) + 12), R = Math.max(...rows.map((r) => wide(r.txt, 13)), 30) + 10, mx = max || Math.max(...a, 1e-9);
      return rows.map((r, i) => { const y = i * rh, m = y + rh / 2, w = (a[i] / mx) * (W - L - R); return `<g${r.data ? ' ' + r.data + ' class="vz-row"' : ''}>${rect(0, y, W, rh, 'vz-rowbg')}${txt(0, m + 4.5, cut(r.name, L - 10), r.on ? 'v' : 'w')}${rect(L, m - 6, Math.max(w, a[i] > 0 ? 1.5 : 0), 12, r.cls || (r.on ? 'c5' : 'c3'), ' rx="2"')}${txt(W, m + 4.5, r.txt, 'n' + (r.on ? ' v' : ' w'), 'end')}${r.tip ? hit(0, y, W, rh, r.tip) : ''}</g>`; }).join('');
    } };
  }
  // shares of a whole per year, one column each; the figures stand in the last full year (or the one given)
  function stack({ xs, v, keys, on = -1, soft = [], h = 210, tips = null }) {
    const K = keys.length;
    return { nums: v.flat(), h, draw(a, W, H) {
      const L = 44, top = 8, bot = H - 22, w = (W - L) / xs.length, bw = Math.min(72, w * 0.68), Y = (p) => bot - p * (bot - top); let s = '';
      [0, 0.5, 1].forEach((t) => { s += line(L, Y(t), W, Y(t)) + txt(L - 8, Y(t) + 4, t * 100 + '%', 'n', 'end'); });
      xs.forEach((x, i) => {
        const cx = L + w * (i + 0.5); let run = 0;
        for (let j = 0; j < K; j++) { const p = a[i * K + j], y = Y(run + p), hh = Y(run) - y; if (hh > 0.4) s += rect(cx - bw / 2, y + 1, bw, Math.max(0.6, hh - 2), keys[j].cls + (soft[i] ? ' vz-soft' : '')); if (on === i && hh > 18 && bw > 34) s += txt(cx, y + hh / 2 + 4.5, Math.round(100 * p) + '%', 'n in ' + keys[j].cls, 'middle'); run += p; }
        s += txt(cx, H - 5, x, 'n' + (on === i ? ' v' : ''), 'middle') + hit(L + w * i, 0, w, H, tips ? tips[i] : `${x}<br>` + keys.map((k, j) => `${k.name} ${pct(v[i][j])}`).join('<br>'));
      });
      return s;
    } };
  }
  // prices as steps in time. series: [{name, cls, pts: [[ms, price]]}]; a price of 0 is a gap
  function steps({ series, fmt, h = 220, from0 = false, end = Date.now() }) {
    return { nums: null, h, draw(_, W, H) {
      const all = series.flatMap((s) => s.pts), ps = all.map((p) => p[1]).filter((p) => p > 0); if (!ps.length) return '';
      const hi = Math.max(...ps), lo = Math.min(...ps), y0 = from0 || lo < hi * 0.35 || lo === hi ? 0 : Math.max(0, lo - (hi - lo) * 0.25), y1 = hi + (hi - y0) * 0.1, t0 = Math.min(...all.map((p) => p[0])), t1 = Math.max(end, t0 + 3e10);
      const L = Math.max(...[y0, hi].map((p) => wide(fmt(p), 12.5))) + 12, R = 12, top = 12, bot = H - 24, X = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R), Y = (p) => bot - ((p - y0) / (y1 - y0)) * (bot - top); let s = '';
      [y0, (y0 + hi) / 2, hi].forEach((p) => { s += line(L, Y(p), W - R, Y(p)) + txt(L - 8, Y(p) + 4, fmt(+p.toPrecision(3)), 'n', 'end'); });
      const a = new Date(t0).getFullYear(), b = new Date(t1).getFullYear(), st = Math.max(1, Math.ceil((b - a) / Math.max(3, Math.floor((W - L) / 74)))); for (let y = Math.ceil(a / st) * st; y <= b; y += st) { const x = X(Date.UTC(y, 0, 1)); if (x >= L - 2) s += txt(x, H - 5, y, 'n', 'middle'); }
      series.forEach((q) => {
        let d = '', open = false; q.pts.forEach(([t, p]) => { const x = f1(X(t)); if (p > 0) { d += open ? `H${x}V${f1(Y(p))}` : `M${x} ${f1(Y(p))}`; open = true; } else if (open) { d += `H${x}`; open = false; } }); if (open) d += `H${f1(X(t1))}`;
        s += `<path d="${d}" class="vz-l ${q.cls}"/>`; q.pts.forEach(([t, p]) => { if (p > 0) s += `<circle cx="${f1(X(t))}" cy="${f1(Y(p))}" r="9" class="vz-hit" data-tip="${esc(`${q.name ? q.name + '<br>' : ''}${new Date(t).toISOString().slice(0, 10)}<br>${fmt(p)}`)}"/>`; });
      });
      return s;
    } };
  }
  // one dot per item, piled up over its price. tiers: [{p, xs: [{cls, me, sq, tip, data}]}]
  function dots({ tiers, fmt, me = null }) {
    const most = Math.max(...tiers.map((t) => t.xs.length));
    return { nums: null, h: (W) => { const r = most > 60 ? 3 : 4.5, per = Math.max(1, Math.floor(Math.min(64, (W - 60) / Math.max(1, tiers.length)) / (r * 2 + 2))); return Math.max(84, Math.ceil(most / per) * (r * 2 + 2) + 46); }, draw(_, W, H) {
      const lo = tiers[0].p, hi = tiers[tiers.length - 1].p, r = most > 60 ? 3 : 4.5, g = r * 2 + 2, bot = H - 26, slot = Math.min(64, (W - 60) / Math.max(1, tiers.length)), per = Math.max(1, Math.floor(slot / g)), pad = Math.max(26, slot / 2);
      // prices keep their distances, but no pile stands on its neighbour
      const raw = tiers.map((t) => (hi > lo ? pad + ((t.p - lo) / (hi - lo)) * (W - 2 * pad) : W / 2)), xs = raw.slice(); for (let i = 1; i < xs.length; i++) xs[i] = Math.max(xs[i], xs[i - 1] + per * g + 2); const over = xs[xs.length - 1] - (W - pad); if (over > 0) for (let i = xs.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], i === xs.length - 1 ? W - pad : xs[i + 1] - per * g - 2);
      let s = line(0, bot + 1, W, bot + 1, 'vz-ax'), last = -99;
      tiers.forEach((t, i) => {
        const n = t.xs.length, cols = Math.min(per, n), x0 = xs[i] - ((cols - 1) * g) / 2;
        t.xs.forEach((q, k) => { const x = x0 + (k % per) * g, y = bot - r - 3 - Math.floor(k / per) * g, c = `${q.cls}${q.me ? ' me' : ''} vz-dot`; s += q.sq ? rect(x - r, y - r, 2 * r, 2 * r, c, ` data-tip="${esc(q.tip)}"${q.data ? ' ' + q.data : ''}`) : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" class="${c}" data-tip="${esc(q.tip)}"${q.data ? ' ' + q.data : ''}/>`; });
        const lab = fmt(t.p), w = wide(lab, 12.5), mine = me != null && t.p === me, x = Math.min(W - w / 2, Math.max(w / 2, xs[i])); if (mine || (x - w / 2 > last + 8 && !(me != null && t.p < me && x + w / 2 > xs[tiers.findIndex((q) => q.p === me)] - w / 2 - 6))) { s += txt(x, H - 7, lab, 'n' + (mine ? ' v' : ''), 'middle'); last = x + w / 2; }
      });
      return s;
    } };
  }
  // several short rows of columns over the same months or years, each with its own height
  function rows({ xs, sets, rh = 54, soft = [] }) {
    return { nums: sets.flatMap((q) => q.v), h: sets.length * rh + 22, draw(a, W, H) {
      const n = xs.length, L = Math.min(W * 0.34, Math.max(...sets.map((q) => wide(q.name))) + 12), R = Math.max(...sets.map((q) => wide(q.last, 13)), 24) + 10, w = (W - L - R) / n, bw = Math.max(2, Math.min(34, w * 0.66)), every = thin(xs, w); let s = '';
      sets.forEach((q, j) => {
        const v = a.slice(j * n, j * n + n), y1 = (j + 1) * rh - 8, hh = rh - 18, vals = v.filter((x) => x != null && x > 0), mx = Math.max(...vals, 1e-9), lo = q.line && vals.length && Math.min(...vals) > mx * 0.4 ? Math.min(...vals) * 0.9 : 0;
        s += txt(0, y1 - hh / 2 + 4.5, cut(q.name, L - 8), 'w') + line(L, y1, W - R, y1) + txt(W, y1 - hh / 2 + 4.5, q.last, 'n v', 'end');
        if (q.line) s += `<path class="vz-l ${q.cls || 'c5'}" d="${v.map((x, i) => (x > 0 ? `${i && v[i - 1] > 0 ? 'L' : 'M'}${f1(L + w * (i + 0.5))} ${f1(y1 - ((x - lo) / (mx - lo || 1)) * hh)}` : '')).join('')}"/>`;
        else v.forEach((x, i) => { if (x > 0) s += col(L + w * (i + 0.5) - bw / 2, y1 - Math.max(1.5, (x / mx) * hh), bw, Math.max(1.5, (x / mx) * hh), (q.cls || 'c3') + (soft[i] ? ' vz-soft' : '')); });
        xs.forEach((x, i) => { if (q.v[i] != null) s += hit(L + w * i, y1 - hh - 6, w, hh + 8, `${x}<br>${q.name} ${q.tips ? q.tips[i] : q.v[i]}`); });
      });
      xs.forEach((x, i) => { if ((n - 1 - i) % every === 0) s += txt(L + w * (i + 0.5), H - 5, x, 'n', 'middle'); });
      return s;
    } };
  }

  function heat({ days, n, cls = 'c', on = '', months, data, tip }) {
    const weeks = Math.ceil(days.length / 7);
    return { nums: null, h: (W) => Math.min(15, (W - 22) / weeks) * 7 + 20, draw(_, W) {
      const g = Math.min(15, (W - 22) / weeks), mx = Math.max(1, ...n); let s = '';
      months.forEach(([w, t], i) => { if (!i || w - months[i - 1][0] > 2) s += txt(22 + w * g, 11, t, 'n'); });
      days.forEach((d, i) => { const lv = n[i] ? 2 + Math.min(3, Math.floor((n[i] / mx) * 4)) : 1, sel = on && String(d).startsWith(on); s += rect(22 + Math.floor(i / 7) * g, 18 + (i % 7) * g, g - 1.5, g - 1.5, cls + lv + (sel ? ' vz-sel' : ''), ' rx="1.5" data-tip="' + esc(tip(d, n[i])) + '"' + (n[i] ? ' ' + data(d) + ' data-go1' : '')); });
      [[1, T('一', 'M')], [3, T('三', 'W')], [5, T('五', 'F')]].forEach(([k, t]) => { s += txt(0, 18 + k * g + g * 0.8, t); });
      return s;
    } };
  }
  // dots of several rows on one price axis (powers of ten when the prices are far apart); equal prices pile up
  function strips({ rows, fmt }) {
    const all = rows.flatMap((r) => r.xs.map((x) => x.p)), lo = Math.min(...all), hi = Math.max(...all), log = hi / lo > 12, r0 = 4.5, g = 10.5;
    const lay = (W) => { const L = W < 520 ? 0 : Math.min(W * 0.34, Math.max(...rows.map((r) => wide(r.name))) + 16), a = L + 12, X = (p) => (hi === lo ? (a + W - 12) / 2 : a + ((log ? Math.log(p / lo) / Math.log(hi / lo) : (p - lo) / (hi - lo)) * (W - 12 - a))); let y = 4;
      const out = rows.map((r) => { const cols = new Map(); r.xs.forEach((q) => { const c = Math.round(X(q.p) / g); if (!cols.has(c)) cols.set(c, []); cols.get(c).push(q); }); const deep = Math.min(9, Math.max(...[...cols.values()].map((c) => c.length))), head = L ? 0 : 20, hh = Math.max(26, deep * g + 10) + head, o = { r, cols, y, hh, head, deep }; y += hh; return o; }); return { L, a, X, out, H: y + 24 }; };
    return { nums: null, h: (W) => lay(W).H, draw(_, W, H) {
      const { L, a, X, out } = lay(W); let s = '';
      const T1 = log ? [1, 2, 5].flatMap((k) => [0.1, 1, 10, 100, 1e3, 1e4, 1e5, 1e6].map((d) => k * d)).filter((v) => v >= lo && v <= hi).sort((p, q) => p - q) : ticks(hi - lo, 4).map((v) => +(Math.ceil(lo / (ticks(hi - lo, 4)[1] || 1)) * (ticks(hi - lo, 4)[1] || 1) + v).toPrecision(8)).filter((v) => v <= hi); let last = -99;
      (hi === lo ? [lo] : T1).forEach((v) => { const x = X(v), w = wide(fmt(v), 12.5) / 2; if (x - w < last + 10 || x + w > W + 6) return; s += line(x, 2, x, H - 22) + txt(x, H - 6, fmt(v), 'n', 'middle'); last = x + w; });
      out.forEach((o) => {
        const base = o.y + o.hh - 5; s += line(a - 12, base, W, base, 'vz-g'); s += txt(0, L ? o.y + o.hh / 2 + 4.5 : o.y + 14, cut(o.r.name, L ? L - 10 : W), 'w');
        o.cols.forEach((qs) => qs.forEach((q, k) => { if (k >= 9 && k < qs.length - 1) return; const x = X(q.p), y = base - r0 - 2 - Math.min(k, 8) * g, m = k >= 9 ? ` data-more="${qs.length - 9}"` : ''; s += q.sq ? rect(x - r0, y - r0, r0 * 2, r0 * 2, q.cls + ' vz-dot', ` data-tip="${esc(q.tip)}" ${q.data}${m}`) : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r0}" class="${q.cls} vz-dot" data-tip="${esc(q.tip)}" ${q.data}${m}/>`; }));
      });
      return s;
    } };
  }

  /* ---------- the frame ---------- */
  // spec: {id, title (or name, when the box around it shows it), sub, legend: [{name, cls, line}], label, pic, table, note, cls}
  // a table just too tall is shown whole; one that scrolls can be reached with the keyboard
  const roomy = (t, name) => { const over = t.scrollHeight - t.clientHeight; if (over > 1 && over < 72) t.style.maxHeight = 'none'; else if (over > 1) { t.tabIndex = 0; t.setAttribute('role', 'region'); t.setAttribute('aria-label', T('資料表', 'Data table') + (name ? T('：', ': ') + name : '')); } };
  // inside an open drug and beside the list the figures are folded under their chart: the chart is read first. Which ones stay open is kept
  const kept = () => (typeof S === 'object' && S && Array.isArray(S.figs) ? S.figs : []);
  const fold = (html, cap, key) => `<details class="vz-f" data-fig="${key}"${kept().includes(key) ? ' open' : ''}><summary><b>${T('看數字', 'Figures')}</b><span>${cap}</span></summary><div class="vz-t">${html}</div></details>`;
  document.addEventListener('click', (e) => { const s = e.target.closest && e.target.closest('.vz-f > summary'); if (!s) return; const d = s.parentElement, k = d.dataset.fig, on = !d.open; S.figs = [...kept().filter((x) => x !== k), ...(on ? [k] : [])]; save(); });
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.matches && d.matches('.vz-f[open]')) roomy(d.querySelector('.vz-t'), d.querySelector('summary span').textContent); }, true);
  const hold = (spec) => { const k = 'v' + ++seq; specs.set(k, spec); return `<figure class="vz ${spec.cls || ''}" data-vz="${k}"></figure>`; };
  const heightOf = (p, W) => (typeof p.h === 'function' ? p.h(W) : p.h);
  function paint(el, v) { const s = el._vz, W = Math.round(el.clientWidth); if (!s || W < 40) return; const H = Math.round(heightOf(s.pic, W)); s.svg.setAttribute('viewBox', `0 0 ${W} ${H}`); s.svg.setAttribute('width', W); s.svg.setAttribute('height', H); s.svg.innerHTML = s.pic.draw(v || s.pic.nums, W, H); s.W = W; }
  function fill(el) {
    const s = specs.get(el.dataset.vz); if (!s || el._vz) return; specs.delete(el.dataset.vz);
    el.innerHTML = `${s.title || s.legend ? `<figcaption>${s.title ? `<b>${s.title}</b>` : ''}${s.sub ? `<small>${s.sub}</small>` : ''}${s.legend ? `<span class="vz-lg">${s.legend.map((k) => `<span class="${k.cls}${k.line ? ' line' : ''}">${esc(k.name)}</span>`).join('')}</span>` : ''}</figcaption>` : ''}<svg role="img" aria-label="${esc(String(s.label || '').replace(/<[^>]*>/g, ''))}"></svg>${s.table ? (el.closest('.detail, #ov') ? fold(table(s.table), s.table.cap, s.fold || s.id || 'x') : `<div class="vz-t">${table(s.table)}</div>`) : ''}${s.note ? `<p class="note">${s.note}</p>` : ''}`;
    el._vz = { ...s, svg: el.querySelector('svg') }; const t = el.querySelector('.vz-t'), to = s.pic.nums, from = s.id ? was.get(s.id) : null; if (s.id) was.set(s.id, to);
    seen.observe(el);
    if (t) requestAnimationFrame(() => roomy(t, String(s.title || s.name || '').replace(/<[^>]*>/g, '')));
    if (!from || !to || from.length !== to.length || calm.matches || document.hidden || !from.some((x, i) => x !== to[i])) { paint(el); return; }
    const t0 = performance.now(), run = (now) => { if (!el.isConnected) return; const k = Math.min(1, (now - t0) / 360), e = 1 - (1 - k) ** 3; paint(el, k < 1 ? to.map((x, i) => (from[i] || 0) + ((x || 0) - (from[i] || 0)) * e) : to); if (k < 1) requestAnimationFrame(run); };
    paint(el, from); requestAnimationFrame(run); setTimeout(() => { if (el.isConnected) paint(el); }, 600);
  }
  const seen = new ResizeObserver((es) => es.forEach((e) => { const s = e.target._vz; if (s && Math.round(e.target.clientWidth) !== s.W) paint(e.target); }));
  new MutationObserver((ms) => { if (specs.size) document.querySelectorAll('[data-vz]').forEach((el) => { if (!el._vz) fill(el); }); if (specs.size > 400) specs.clear(); }).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- the figure under the pointer, or under a tap ---------- */
  let tipEl = null;
  const num = (s) => s.replace(/<(?=\d)/g, '&lt;').replace(/[$+−-]?\d[\d.,:/-]*%?/g, (x) => `<span class="n">${x}</span>`);
  const tip = (e) => {
    const h = e.target.closest && e.target.closest('[data-tip]'); if (!h) { if (tipEl) tipEl.hidden = true; return; }
    const home = h.closest('dialog[open]') || document.body; if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'vz-tip'; } if (tipEl.parentNode !== home) home.append(tipEl);
    if (tipEl._for !== h) { tipEl.innerHTML = h.dataset.tip.split('<br>').map((x) => num(x)).join('<br>'); tipEl._for = h; } tipEl.hidden = false; const r = tipEl.getBoundingClientRect();
    tipEl.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX + 14)) + 'px'; tipEl.style.top = (e.clientY - r.height - 12 < 8 ? e.clientY + 18 : e.clientY - r.height - 12) + 'px';
  };
  document.addEventListener('pointermove', tip, { passive: true }); document.addEventListener('pointerdown', tip, { passive: true });
  addEventListener('scroll', () => { if (tipEl) tipEl.hidden = true; }, { passive: true, capture: true });

  return { esc, hold, fold, bars, hbars, stack, steps, dots, rows, heat, strips, table, ticks, txt, rect, hit, line, col, wide, cut, pct, f1 };
})();
