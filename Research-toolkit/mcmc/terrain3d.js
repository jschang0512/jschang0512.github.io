// Part 3's 3D terrain: three posterior shapes an NMA runs into, drawn as a landscape (height = posterior density over
// two parameters), with a random-walk Metropolis or HMC sampler walking on it. Loaded when the section comes near
// the screen; three.js comes from the page's import map.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const $ = (id) => document.getElementById(id);
let SHAPE = 'corr', ALGO = 'rw', K = 3, PARAM = 'c', RHO = 0, playing = true;
const R = 3.2;                      // the map covers x, y in [-R, R]
// made-up log HRs for the "effect and τ" terrain (the first K are used), each with SE 0.18
const YS = [-0.35, -0.05, -0.6, 0.1, -0.25, -0.45, -0.15, 0.05, -0.3, -0.55, -0.2, 0.0], SE = 0.18;
// each terrain: log density in map coordinates, how tall to draw it (1 = as is; less flattens a spike), steps
const TER = {
  corr: { f: (x, y) => { const r = RHO, d = 1 - r * r; return -(x * x - 2 * r * x * y + y * y) / (2 * d); }, temper: 1, step: 0.9, eps: 0.14, L: 22, start: [2.4, -2.4],
    axes: '左右：<b>d<sub>BA</sub></b>（B 對 A 的 log HR）　前後：<b>d<sub>CA</sub></b>（C 對 A 的 log HR）',
    label: '兩個治療效果的後驗地形' },
  trumpet: { // x → d (log HR), y → τ; the front edge is τ = 0
    d: (x) => x * 0.32 - 0.25, tau: (y) => (y + R) * 0.16, start: [2.2, 2.4],
    f(x, y) { const d = this.d(x), t = this.tau(y), t2 = t * t; let l = -(d * d) / 2 - t2 / (2 * 0.5 * 0.5); for (let i = 0; i < K; i++) { const v = SE * SE + t2; l += -0.5 * Math.log(v) - ((YS[i] - d) ** 2) / (2 * v); } return l; },
    temper: 1, step: 0.8, eps: 0.12, L: 22,
    axes: '左右：<b>d</b>（整體 log HR）　前後：<b>τ</b>（研究間異質性，最前面是 τ = 0）',
    note: () => `研究只有兩三篇時，資料幾乎無法告訴你 τ 有多大：後驗沿著 τ 拖著一條長尾巴，而且 τ 越大，d 的不確定性越寬，整體像一支斜放的喇叭。把研究篇數調到 12，喇叭會收成一座靠近 τ 很小、比較圓的山。這也是研究少時 τ 的先驗影響很大、一定要做敏感度分析的原因。（目前 ${K} 篇，每篇 SE 0.18；先驗 d ~ N(0, 1)、τ ~ 半常態(0, 0.5)。）`,
    label: '整體效果與異質性 τ 的後驗地形' },
  funnel: { temper: 0.32, step: 0.6, eps: 0.22, L: 22, start: [1.2, 1.6],
    f: (x, y) => (PARAM === 'c'
      ? -(y * y) / (2 * 1.5 * 1.5) - (x * x) / (2 * Math.exp(2 * y * 0.9)) - y * 0.9    // δ ~ N(0, τ²), log τ ~ N(0, 1.5²)
      : -(y * y) / (2 * 1.5 * 1.5) - (x * x) / 2),                                        // δ = τ·z, z ~ N(0, 1): the same model, other coordinates
    label: '隨機效應與 τ 的後驗地形' },
};
const CORR_NOTE = {
  0: '很多網絡裡，新藥之間沒有直接比較，B 和 C 都只跟對照組 A 比。兩個效果各自由不同的研究決定，後驗幾乎不相關：山是正的（兩個方向的寬度可以不同，但不會歪）。只是共用同一個對照組 A，並不會讓它們相關。',
  0.5: '加入 B 對 C 的研究後，資料直接告訴你「C 比 B 好多少」（d_CA − d_BA）。這個「差」被限制得比較準，「兩個效果一起變大或變小」的方向比較鬆，所以兩者正相關，山開始斜向對角線。三種比較的證據一樣多時，相關係數約 0.5。',
  0.85: 'B 對 C 的研究比另外兩種多很多時，「差」幾乎被釘死，兩個效果只能沿著對角線一起移動：山變成一道斜的窄脊。隨機漫步隨便往一個方向試，常掉出窄脊被拒絕，只能慢慢挪；HMC 順著坡度滾，一次就能滑過一大段，ESS 高得多。A、B、C 三臂試驗也會造成類似的正相關（兩個比較共用同一組 A 的病人）。',
};
const FUN = {
  c: { axes: '左右：<b>δ</b>（某篇研究的隨機效應）　前後：<b>log τ</b>（越往後 τ 越小）　高度有壓縮，免得頸部的尖峰蓋過其他地方',
    note: '隨機效應模型、每個比較只有一兩篇研究時，δ 與 τ 會形成漏斗：τ 越小，δ 被擠得越窄、坡越陡。選 HMC 看看：軌跡衝進頸部時積分失控，就是 divergent transition（紅點），頸部因此探索不足、後驗有偏。再點「non-centered」，看同一個模型換一種寫法。' },
  nc: { axes: '左右：<b>z</b>（標準化的隨機效應，δ = τ × z）　前後：<b>log τ</b>',
    note: '同一個模型，改寫成 δ = τ × z、讓 z 服從標準常態：在 (z, log τ) 這組座標裡，漏斗被攤平成一座圓山，HMC 走起來很順，發散消失。這就是 non-centered 寫法。multinma（隨機效應寫成 τ 乘上一個標準常態的 u）和 brms 內部都已經這樣寫，用它們時不必自己改；自己寫 Stan 或 JAGS 模型時才要注意。用 multinma 仍出現發散，多半是研究太少、τ 本身難估：先提高 adapt_delta（multinma 的隨機效應模型預設已是 0.95），再檢查 τ 的先驗合不合理。' },
};
const cfg = () => TER[SHAPE];
let PEAK = 0;
const lp = (x, y) => cfg().f(x, y);
const H = (x, y) => Math.exp(cfg().temper * (lp(x, y) - PEAK));
const HSCALE = 3;
function findPeak() { let m = -Infinity; for (let i = 0; i <= 160; i++) for (let j = 0; j <= 160; j++) { const v = lp(-R + (2 * R * i) / 160, -R + (2 * R * j) / 160); if (v > m) m = v; } PEAK = m; }
const grad = (x, y) => { const h = 1e-4; return [(lp(x + h, y) - lp(x - h, y)) / (2 * h), (lp(x, y + h) - lp(x, y - h)) / (2 * h)]; };
// effective sample size of one chain: n / (1 + 2 Σ ρ_t), summing autocorrelations in pairs until a pair turns
// negative (Geyer's initial positive sequence); the first 10% is dropped as warmup
function essOf(a0) {
  const a = a0.slice(Math.floor(a0.length * 0.1)), n = a.length; if (n < 30) return null;
  let m = 0; for (const v of a) m += v; m /= n;
  let v0 = 0; for (const v of a) v0 += (v - m) * (v - m); v0 /= n; if (v0 < 1e-12) return 1;
  const rho = (t) => { let s = 0; for (let i = 0; i + t < n; i++) s += (a[i] - m) * (a[i + t] - m); return s / n / v0; };
  let sum = 0; for (let t = 1; t < Math.min(n - 1, 600); t += 2) { const p = rho(t) + rho(t + 1); if (p < 0) break; sum += p; }
  return Math.max(1, Math.min(n, n / (1 + 2 * sum - 0)));
}
// is the canvas drawn over a dark background? (the first ancestor with a background decides)
function darkBehind(el) {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    c.clearRect(0, 0, 1, 1); c.fillStyle = getComputedStyle(e).backgroundColor; c.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
    if (a > 200) return 0.299 * r + 0.587 * g + 0.114 * b < 128;
  }
  return false;
}

export function init() {
  const canvas = $('t3-c');
  const ren = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(2, devicePixelRatio));
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(40, 1, 0.1, 100); cam.position.set(7.8, 5.2, 2.2);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.enablePan = false; ctl.target.set(0, 0.6, 0); ctl.minDistance = 4; ctl.maxDistance = 20;
  // on a touch screen a finger on the terrain would turn it instead of scrolling the page: it stays still (and the
  // page scrolls) until 轉動地形 is pressed
  const grab = $('t3-grab');
  if (matchMedia('(pointer: coarse)').matches) {
    const setGrab = (on) => { ctl.enabled = on; canvas.style.touchAction = on ? 'none' : 'pan-y'; grab.setAttribute('aria-pressed', String(on)); grab.textContent = on ? '轉好了' : '轉動地形'; };
    grab.hidden = false; grab.addEventListener('click', () => setGrab(!ctl.enabled)); setGrab(false);
  }
  sc.add(new THREE.HemisphereLight(0xffffff, 0x9aa7b4, 1.4));
  const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(4, 8, 3); sc.add(dl);
  const dark = darkBehind(canvas);
  const wire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.PlaneGeometry(2 * R, 2 * R, 16, 16)), new THREE.LineBasicMaterial({ color: dark ? 0x3d4650 : 0xd5dde6 }));
  wire.rotation.x = -Math.PI / 2; wire.position.y = -0.005; sc.add(wire);
  let surf = null;
  function buildSurface() {
    findPeak();
    if (surf) { sc.remove(surf); surf.geometry.dispose(); surf.material.dispose(); }
    const N = 150, geo = new THREE.PlaneGeometry(2 * R, 2 * R, N, N); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = H(x, -z);
      pos.setY(i, h * HSCALE);
      c.setHSL(0.58 - 0.42 * h, 0.55, 0.88 - 0.42 * h); col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    surf = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }));
    sc.add(surf);
  }
  const P = (x, y, lift = 0.04) => new THREE.Vector3(x, H(x, y) * HSCALE + lift, -y);
  const walker = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), new THREE.MeshStandardMaterial({ color: '#1d9e75' })); sc.add(walker);
  const MAXP = 3000, fpGeo = new THREE.BufferGeometry(), fpPos = new Float32Array(MAXP * 3); fpGeo.setAttribute('position', new THREE.BufferAttribute(fpPos, 3)); fpGeo.setDrawRange(0, 0);
  sc.add(new THREE.Points(fpGeo, new THREE.PointsMaterial({ color: '#0f7a5a', size: 0.07, transparent: true, opacity: 0.8 })));
  const trajLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#d85a30' })); sc.add(trajLine);
  const propDot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshStandardMaterial({ color: '#d85a30' })); sc.add(propDot);
  const divG = new THREE.Group(), divGeo = new THREE.SphereGeometry(0.07, 10, 8), divMat = new THREE.MeshBasicMaterial({ color: '#e24b4a' }); sc.add(divG);

  const randn = () => { const u = Math.random() + 1e-12, v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const inside = (x, y) => Math.abs(x) < R && Math.abs(y) < R;
  let S;
  function reset() {
    const st = cfg().start;
    S = { x: st[0], y: st[1], n: 0, acc: 0, fp: 0, anim: null, t: 0, xs: [], ys: [], ess: null };
    fpGeo.setDrawRange(0, 0); trajLine.geometry.setFromPoints([]); propDot.visible = false; divG.clear();
    const ax = SHAPE === 'funnel' ? FUN[PARAM] : cfg();
    $('t3-axes').innerHTML = ax.axes;
    $('t3-note').textContent = SHAPE === 'corr' ? CORR_NOTE[RHO] : SHAPE === 'funnel' ? FUN[PARAM].note : cfg().note();
    $('t3-optB').hidden = SHAPE !== 'corr'; $('t3-optK').hidden = SHAPE !== 'trumpet'; $('t3-optP').hidden = SHAPE !== 'funnel';
    canvas.setAttribute('aria-label', cfg().label + '（可拖曳轉動）');
    paint();
  }
  function record() { S.xs.push(S.x); S.ys.push(S.y); if (S.n % 25 === 0) { const ex = essOf(S.xs), ey = essOf(S.ys); S.ess = ex && ey ? Math.min(ex, ey) : null; } if (S.fp < MAXP) { const v = P(S.x, S.y, 0.02); fpPos.set([v.x, v.y, v.z], S.fp * 3); S.fp++; fpGeo.setDrawRange(0, S.fp); fpGeo.attributes.position.needsUpdate = true; } }
  function stepRW() {
    const st = cfg().step, x2 = S.x + st * randn(), y2 = S.y + st * randn();
    return { path: [[S.x, S.y], [x2, y2]], end: [x2, y2], ok: inside(x2, y2) && Math.log(Math.random()) < lp(x2, y2) - lp(S.x, S.y), div: false };
  }
  function stepHMC() {
    const { eps, L } = cfg(), U = (x, y) => -lp(x, y);
    let x = S.x, y = S.y, px = randn(), py = randn(); const H0 = U(x, y) + (px * px + py * py) / 2, path = [[x, y]];
    let g = grad(x, y), div = false, out = false;
    for (let l = 0; l < L; l++) {
      px += 0.5 * eps * g[0]; py += 0.5 * eps * g[1]; x += eps * px; y += eps * py;
      if (!inside(x, y)) { out = true; break; }
      g = grad(x, y); px += 0.5 * eps * g[0]; py += 0.5 * eps * g[1];
      path.push([x, y]);
      const Hn = U(x, y) + (px * px + py * py) / 2;
      if (!isFinite(Hn) || Hn - H0 > 30) { div = true; break; }    // the energy blew up: a divergent transition
    }
    const ok = !div && !out && Math.log(Math.random()) < H0 - (U(x, y) + (px * px + py * py) / 2);
    return { path, end: [x, y], ok, div };
  }
  const clampR = (v) => Math.max(-R, Math.min(R, v));
  function begin() { S.anim = ALGO === 'rw' ? stepRW() : stepHMC(); S.t = 0; trajLine.geometry.setFromPoints(S.anim.path.map(([a, b]) => P(clampR(a), clampR(b), 0.05))); }
  function finish() {
    const a = S.anim; S.n++;
    if (a.div) { const d = new THREE.Mesh(divGeo, divMat); const e = a.path[a.path.length - 1]; d.position.copy(P(clampR(e[0]), clampR(e[1]), 0.06)); divG.add(d); }
    else if (a.ok) { S.x = a.end[0]; S.y = a.end[1]; S.acc++; }
    record(); S.anim = null; propDot.visible = false;
  }
  function paint() {
    $('t3-n').textContent = S.n; $('t3-acc').textContent = S.n ? Math.round((S.acc / S.n) * 100) + '%' : '-';
    $('t3-div').textContent = divG.children.length;
    const kept = S.xs.length - Math.floor(S.xs.length * 0.1);
    $('t3-ess').textContent = S.ess ? Math.round(S.ess) : '-';
    $('t3-ess-s').textContent = S.ess ? `每 100 步約 ${Math.max(1, Math.round((S.ess / kept) * 100))} 個獨立樣本` : '走滿 30 步後開始算';
  }
  let seen = false, last = performance.now();
  new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; last = performance.now(); }).observe(canvas);
  function loop(now) {
    requestAnimationFrame(loop);
    if (!seen) return;
    const dt = Math.min(60, now - last); last = now;
    if (playing && S.n < 2000) {
      if (!S.anim) begin();
      S.t += dt / (ALGO === 'rw' ? 140 : 700);
      const k = Math.min(S.anim.path.length, Math.max(1, Math.ceil(S.t * S.anim.path.length)));
      trajLine.geometry.setDrawRange(0, k);
      const e = S.anim.path[k - 1]; propDot.visible = true; propDot.position.copy(P(clampR(e[0]), clampR(e[1]), 0.05));
      if (S.t >= 1) finish();
      paint();
    }
    walker.position.copy(P(S.x, S.y, 0.09));
    ctl.update(); ren.render(sc, cam);
  }
  // a narrow canvas (phones) moves the camera back so the whole map stays in view, until someone turns it by hand
  const HOME = cam.position.clone(); let touched = false;
  canvas.addEventListener('pointerdown', () => (touched = true)); canvas.addEventListener('wheel', () => (touched = true), { passive: true });
  function fit() { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (!touched) cam.position.copy(HOME).sub(ctl.target).multiplyScalar(Math.max(1, 1.5 / cam.aspect)).add(ctl.target); }
  new ResizeObserver(fit).observe(canvas); fit();
  const seg = (id, fn) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; $(id).querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); fn(b.dataset.v); });
  seg('t3-shape', (v) => { SHAPE = v; buildSurface(); reset(); });
  seg('t3-algo', (v) => { ALGO = v; reset(); });
  seg('t3-bc', (v) => { RHO = +v; buildSurface(); reset(); });
  seg('t3-k', (v) => { K = +v; buildSurface(); reset(); });
  seg('t3-param', (v) => { PARAM = v; buildSurface(); reset(); });
  $('t3-reset').addEventListener('click', reset);
  $('t3-play').addEventListener('click', function () { playing = !playing; this.textContent = playing ? '暫停' : '播放'; });
  // still mode: the walk waits for a press of 播放
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { playing = false; $('t3-play').textContent = '播放'; }
  buildSurface(); reset(); requestAnimationFrame(loop);
  $('t3-wrap').classList.add('ready');
}
