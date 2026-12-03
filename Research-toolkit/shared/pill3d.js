// A 3D pill drawn from the TFDA appearance record: outline, colour, size, score line and imprint.
// Tablets are built as a mesh whose imprint and score line are cut into the face; capsules are two shells with the
// imprint printed on them. Loaded on demand (three.js comes from the page's import map), so pages that never open a
// 3D view never download it.
//   const v = view(canvas, { shape, cols: ['白', '藍'], score: 'line' | 'cross' | '', size: 8, m1: 'VC', m2: '25' });
//   v.flip(); v.set(otherSpec); v.dispose();   // a view whose canvas leaves the page cleans itself up
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const COL = { 白: '#f2efe8', 黃: '#f2d35b', 粉: '#f3b6c4', 橘: '#f29a4a', 藍: '#6c98de', 綠: '#7cbf8a', 棕: '#9a6a44', 紅: '#d9534f', 紫: '#9b7fd1', 灰: '#a8adb3', 黑: '#3a3a3a', 透明: '#dfeaf2' };
const FONT = '"Segoe UI", Arial, "Noto Sans TC", "Microsoft JhengHei", sans-serif';

/* ---------- the outline, drawn on a canvas: the pill seen from above ---------- */
const RES = 200;                                   // grid points across the longest side
function outlinePath(g, shape, s) {                // s = canvas size; the pill fills 90% of it
  const c = s / 2, r = s * 0.45; g.beginPath();
  const poly = (n, rot) => { for (let i = 0; i < n; i++) { const a = rot + (i * 2 * Math.PI) / n; g.lineTo(c + r * Math.cos(a), c + r * Math.sin(a)); } g.closePath(); };
  if (shape === '橢圓形') g.ellipse(c, c, r, r * 0.48, 0, 0, 7);
  else if (shape === '四邊形') g.roundRect(c - r, c - r * 0.62, 2 * r, r * 1.24, r * 0.2);
  else if (shape === '三角形') poly(3, -Math.PI / 2);
  else if (shape === '五邊形') poly(5, -Math.PI / 2);
  else if (shape === '六邊形') poly(6, 0);
  else if (shape === '八邊形') poly(8, Math.PI / 8);
  else if (shape === '水滴形') { g.moveTo(c, c - r); g.bezierCurveTo(c + r * 0.55, c - r * 0.35, c + r * 0.62, c + r * 0.2, c, c + r * 0.62); g.bezierCurveTo(c - r * 0.62, c + r * 0.2, c - r * 0.55, c - r * 0.35, c, c - r); }
  else if (shape === '雙圓形') { g.arc(c + r * 0.42, c, r * 0.58, 0, 7); g.moveTo(c - r * 0.42 + r * 0.58, c); g.arc(c - r * 0.42, c, r * 0.58, 0, 7); }
  else g.arc(c, c, r, 0, 7);
  g.fill();
}
// mask → signed distance to the outline, in grid cells (positive inside), smoothed so the rim has no steps
function distanceField(shape) {
  const n = RES, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = '#fff'; outlinePath(g, shape, n);
  const px = g.getImageData(0, 0, n, n).data;
  const cham = (inside) => {               // two-pass chamfer distance to the nearest pixel of the other kind
    const D = new Float32Array(n * n), BIG = 1e9;
    for (let i = 0; i < n * n; i++) D[i] = (px[i * 4] > 127) === inside ? BIG : 0;
    const A = 1, B = Math.SQRT2, at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? (inside ? 0 : BIG) : D[y * n + x]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (!D[i]) continue; D[i] = Math.min(D[i], at(x - 1, y) + A, at(x, y - 1) + A, at(x - 1, y - 1) + B, at(x + 1, y - 1) + B); }
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; if (!D[i]) continue; D[i] = Math.min(D[i], at(x + 1, y) + A, at(x, y + 1) + A, at(x + 1, y + 1) + B, at(x - 1, y + 1) + B); }
    return D;
  };
  const Din = cham(true), Dout = cham(false), S = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) S[i] = Din[i] > 0 ? Din[i] - 0.5 : -(Dout[i] - 0.5);
  for (let pass = 0; pass < 3; pass++) {
    const E = S.slice();
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { let s = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) s += S[(y + dy) * n + x + dx]; E[y * n + x] = s / 9; }
    S.set(E);
  }
  // the middle of the shape (where rays start), and the deepest point (where a teardrop's imprint goes)
  let mx = 0, ax = n / 2, ay = n / 2, cx = 0, cy = 0, cn = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = S[y * n + x]; if (v > 0) { cx += x; cy += y; cn++; } if (v > mx) { mx = v; ax = x; ay = y; } }
  return { S, mx, n, cx: cx / cn, cy: cy / cn, ax, ay };
}
// width of the shape along a row or down a column through a point, in cells
function chord(df, x, y, across) {
  const { S, n } = df; let a = 0, b = 0;
  const at = (k) => (across ? S[Math.round(y) * n + k] : S[k * n + Math.round(x)]);
  const from = Math.round(across ? x : y);
  for (a = from; a > 0 && at(a - 1) > 0; a--);
  for (b = from; b < n - 1 && at(b + 1) > 0; b++);
  return b - a;
}
// what is cut into one face: score line(s) and the imprint, white = deepest; blurred so the cut has sloped walls.
// The imprint is fitted inside the face, away from the rounded edge.
function engraving(text, score, shape, df) {
  const n = RES, cv = document.createElement('canvas'); cv.width = cv.height = n;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  g.filter = 'blur(1.2px)'; g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  const tear = shape === '水滴形', x0 = tear ? df.ax : df.cx, y0 = tear ? df.ay : df.cy;
  const W = chord(df, x0, y0, true), H = chord(df, x0, y0, false);
  if (score) {
    g.lineWidth = n * 0.022; g.beginPath(); g.moveTo(x0, y0 - H / 2 - 2); g.lineTo(x0, y0 + H / 2 + 2); g.stroke();
    if (score === 'cross') { g.beginPath(); g.moveTo(x0 - W / 2 - 2, y0); g.lineTo(x0 + W / 2 + 2, y0); g.stroke(); }
  }
  text = String(text || '').trim();
  if (text) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // biggest bold font whose text fits in maxW × maxH
    const fit = (s, maxW, maxH) => { let fs = maxH; g.font = `bold ${fs}px ${FONT}`; const w = g.measureText(s).width; if (w > maxW) fs *= maxW / w; g.font = `bold ${Math.max(6, fs)}px ${FONT}`; };
    const split = score === 'line' && text.length > 1;
    if (split) {
      const h = Math.ceil(text.length / 2), a = text.slice(0, h).trim(), b = text.slice(h).trim();
      fit(a.length > b.length ? a : b, W * 0.3, H * 0.42);
      g.fillText(a, x0 - W * 0.23, y0); g.fillText(b, x0 + W * 0.23, y0);
    } else if (score === 'line') { fit(text, W * 0.3, H * 0.42); g.fillText(text, x0 - W * 0.23, y0); }   // one letter: beside the line
    else if (score === 'cross') { fit(text, W * 0.26, H * 0.22); g.fillText(text, x0 - W * 0.19, y0 - H * 0.18); }
    else if (shape === '三角形') { fit(text, W * 0.5, H * 0.28); g.fillText(text, x0, y0 + H * 0.06); }   // narrows upward
    else { fit(text, W * (tear ? 0.6 : 0.68), H * (tear ? 0.38 : 0.42)); g.fillText(text, x0, y0); }
  }
  return g.getImageData(0, 0, n, n).data;
}

/* ---------- tablets: rings from the centre out to the outline, the last ring exactly on it ---------- */
function tablet(shape, L, thick, marks, score, mats) {
  const df = distanceField(shape), { S, mx, n, cx, cy } = df, cell = (L / 0.9) / n;   // mm per grid cell
  const edge = Math.min(mx, (thick * 0.45) / cell);                                  // rounded edge width, in cells
  const half = thick / 2, dome = thick * 0.14, depth = Math.min(0.3, thick * 0.09);
  // the score line is on the top face only; the other face carries the second imprint
  const top = marks[0] || score ? engraving(marks[0], score, shape, df) : null, bottom = marks[1] ? engraving(marks[1], '', shape, df) : null;
  const bil = (A, x, y, stride = 1) => {                               // bilinear sample of a field on the grid
    x = Math.max(0, Math.min(n - 1.001, x)); y = Math.max(0, Math.min(n - 1.001, y));
    const xa = Math.floor(x), ya = Math.floor(y), fx = x - xa, fy = y - ya, at = (xx, yy) => A[(yy * n + xx) * stride];
    return (at(xa, ya) * (1 - fx) + at(xa + 1, ya) * fx) * (1 - fy) + (at(xa, ya + 1) * (1 - fx) + at(xa + 1, ya + 1) * fx) * fy;
  };
  // along each ray, where the outline is (S = 0)
  const M = 360, K = 120, rho = new Float32Array(M);
  for (let j = 0; j < M; j++) {
    const a = (j / M) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a); let r = 0, prev = bil(S, cx, cy);
    while (r < n) { const s = bil(S, cx + dx * (r + 0.25), cy + dy * (r + 0.25)); if (s <= 0) { rho[j] = r + 0.25 * (prev / (prev - s)); break; } prev = s; r += 0.25; }
  }
  const ring = (k) => 1 - Math.pow(1 - k / K, 2.4);                     // rings crowd towards the rim, where the edge turns
  const cutFrom = edge * 0.55;                                          // nothing is cut into the rounded edge itself
  const group = new THREE.Group();
  [[top, 1, mats[0]], [bottom, -1, mats[1]]].forEach(([eng, sgn, mat]) => {
    const pos = new Float32Array(M * (K + 1) * 3), idx = [];
    for (let j = 0; j < M; j++) {
      const a = (j / M) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      for (let k = 0; k <= K; k++) {
        const u = ring(k), gx = cx + dx * u * rho[j], gy = cy + dy * u * rho[j];
        const d = k === K ? 0 : Math.max(0, bil(S, gx, gy));
        const t = Math.min(1, d / edge), rim = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
        let h = half * rim + dome * Math.min(1, d / mx) ** 0.8 * rim;
        // the back's lettering is mirrored, so it reads right after a flip about the x axis
        if (eng && d > cutFrom) h -= depth * Math.min(1, (d - cutFrom) / 3) * (bil(eng, gx, sgn > 0 ? gy : n - 1 - gy, 4) / 255);
        pos.set([(gx - n / 2) * cell, sgn * Math.max(0, h), (gy - n / 2) * cell], (j * (K + 1) + k) * 3);
      }
    }
    const v = (j, k) => (j % M) * (K + 1) + k;
    for (let j = 0; j < M; j++) for (let k = 0; k < K; k++) {
      const a = v(j, k), b = v(j + 1, k), c2 = v(j, k + 1), d2 = v(j + 1, k + 1);
      if (sgn > 0) idx.push(a, b, c2, b, d2, c2); else idx.push(a, c2, b, b, c2, d2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    // which way the triangles face depends on the axes: check one near the centre and turn them all if it points inward
    const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), tri = idx.slice(30, 33);
    const nrm = new THREE.Vector3().subVectors(P(tri[1]), P(tri[0])).cross(new THREE.Vector3().subVectors(P(tri[2]), P(tri[0])));
    if (nrm.y * sgn < 0) { for (let i = 0; i < idx.length; i += 3) { const s = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = s; } geo.setIndex(idx); }
    geo.computeVertexNormals();
    // on the rim both faces meet upright: their normals face straight out, the same on both, so the seam does not show
    const nr = geo.attributes.normal, ox0 = (cx - n / 2) * cell, oz0 = (cy - n / 2) * cell;
    for (let j = 0; j < M; j++) {
      const p = (jj) => [pos[v(jj, K) * 3], pos[v(jj, K) * 3 + 2]], A = p((j + M - 1) % M), B = p((j + 1) % M), Q = p(j);
      let nx = B[1] - A[1], nz = -(B[0] - A[0]);
      if (nx * (Q[0] - ox0) + nz * (Q[1] - oz0) < 0) { nx = -nx; nz = -nz; }
      const l = Math.hypot(nx, nz) || 1; nr.setXYZ(v(j, K), nx / l, 0, nz / l);
    }
    nr.needsUpdate = true;
    group.add(new THREE.Mesh(geo, mat));
  });
  return group;
}

/* ---------- capsules: two shells, the imprint printed on the top of each ---------- */
function printTex(text, ink, base, H, vy) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = H;
  const g = cv.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 1024, H);
  text = String(text || '').trim();
  if (text) {
    // u runs around the shell (u = 0.25 faces up once the capsule lies along x, 0.75 down), v along it; the text is
    // written along the capsule at height vy, on the top and again on the underside
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 70; g.font = `bold ${fs}px ${FONT}`; const w = g.measureText(text).width; if (w > H * 0.34) fs *= (H * 0.34) / w; g.font = `bold ${fs}px ${FONT}`;
    [256, 768].forEach((u, i) => { g.save(); g.translate(u, vy); g.rotate(i ? -Math.PI / 2 : Math.PI / 2); g.fillText(text, 0, 0); g.restore(); });
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function capsule(L, cols, m1, m2) {
  const r = L * 0.18, len = L - 2 * r, g = new THREE.Group();
  const shell = (rad, col, text, keepRight) => {
    const geo = new THREE.CapsuleGeometry(rad, len, 16, 48), P = geo.attributes.position, UV = geo.attributes.uv, tot = len + 2 * rad;
    // three.js gives the straight part almost none of v: spread v evenly along the capsule instead, and make the
    // canvas as tall as the capsule is long (in texture pixels) so the letters keep their shape
    for (let i = 0; i < P.count; i++) UV.setY(i, (P.getY(i) + tot / 2) / tot);
    const H = Math.round((1024 * tot) / (2 * Math.PI * rad));
    // the shell's own y runs along the capsule and +y ends up on the left: centre the text on the half that shows
    const vy = (1 - (0.5 + (keepRight ? -1 : 1) * 0.3)) * H;
    const ink = ['白', '黃', '粉', '透明', '灰'].includes(col) ? '#2f3540' : '#f7f7f2';
    const m = new THREE.MeshStandardMaterial({ map: printTex(text, ink, COL[col] || COL['白'], H, vy), roughness: 0.35, side: THREE.DoubleSide });
    m.clippingPlanes = [new THREE.Plane(new THREE.Vector3(keepRight ? 1 : -1, 0, 0), keepRight ? L * 0.02 : L * 0.08)];
    const mesh = new THREE.Mesh(geo, m); mesh.rotation.z = Math.PI / 2; return mesh;
  };
  g.add(shell(r * 1.035, cols[0], m1, true), shell(r, cols[1] || cols[0], m2, false));
  return g;
}

function build(sp) {
  const L = sp.size;
  if (sp.shape === '膠囊') return { g: capsule(L, sp.cols, sp.m1, sp.m2), L, h: L * 0.36, capsule: true };
  const thick = Math.min(L * (sp.shape === '橢圓形' ? 0.3 : 0.42), 5.5);
  const mat = (c) => new THREE.MeshStandardMaterial({ color: COL[c] || COL['白'], roughness: 0.6 });
  const m0 = mat(sp.cols[0]), m1 = sp.cols[1] && sp.cols[1] !== sp.cols[0] ? mat(sp.cols[1]) : m0;
  return { g: tablet(sp.shape, L, thick, [sp.m1, sp.m2], sp.score, [m0, m1]), L, h: thick };
}
function disposeTree(o) {
  o.traverse((x) => {
    if (x.geometry) x.geometry.dispose();
    [].concat(x.material || []).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
  });
}
// is the canvas drawn over a dark background? The first ancestor with a background decides; its colour is read
// through a 1×1 canvas so any CSS colour works (oklch included)
function darkBehind(el) {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    c.clearRect(0, 0, 1, 1); c.fillStyle = getComputedStyle(e).backgroundColor; c.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
    if (a > 200) return 0.299 * r + 0.587 * g + 0.114 * b < 128;
  }
  return false;
}

export function view(canvas, spec) {
  const ren = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  ren.localClippingEnabled = true; ren.setPixelRatio(Math.min(2, devicePixelRatio));
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xffffff, 0xaab4c0, 1.3));
  const key = new THREE.DirectionalLight(0xffffff, 2.0), fill = new THREE.DirectionalLight(0xffffff, 0.5), under = new THREE.DirectionalLight(0xffffff, 1.2);
  sc.add(key, fill, under);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
  const ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.enablePan = false;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let home = null, cur = null, grid = null, flipTo = 0, seen = true, dirty = true, raf = 0, dead = false;
  const stop = () => { ctl.autoRotate = false; };
  canvas.addEventListener('pointerdown', stop); canvas.addEventListener('wheel', stop, { passive: true });
  ctl.addEventListener('change', () => (dirty = true));

  function set(sp) {
    if (cur) { sc.remove(cur.g); disposeTree(cur.g); }
    if (grid) { sc.remove(grid); disposeTree(grid); }
    cur = build(sp); sc.add(cur.g); flipTo = 0; cur.g.rotation.x = 0;
    const L = cur.L, dark = darkBehind(canvas), sz = Math.ceil(L * 1.6);
    grid = new THREE.GridHelper(sz, sz, dark ? 0x56606c : 0xc9d1db, dark ? 0x3a424c : 0xe3e8ee); grid.position.y = -cur.h * 0.5 - 0.3; sc.add(grid);
    key.position.set(-L * 0.8, L * 2, L * 0.6); fill.position.set(L, L * 0.6, -L); under.position.set(L * 0.6, -L * 2, L * 0.4);   // a low side light shows the cuts
    home = new THREE.Vector3(L * 0.55, L * 1.5, L * 1.25); frame(); ctl.target.set(0, 0, 0); ctl.minDistance = L * 0.8; ctl.maxDistance = L * 5;
    ctl.autoRotate = !still; ctl.autoRotateSpeed = 1.0; ctl.update(); dirty = true;
  }
  // a narrow canvas moves the camera back so the whole pill stays in view
  const frame = () => { if (home) cam.position.copy(home).multiplyScalar(Math.max(1, 1.25 / cam.aspect)); };
  let touched = false; canvas.addEventListener('pointerdown', () => (touched = true)); canvas.addEventListener('wheel', () => (touched = true), { passive: true });
  const fit = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (!touched) frame(); dirty = true; };
  const ro = new ResizeObserver(fit); ro.observe(canvas);
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; }); io.observe(canvas);
  function loop() {
    if (dead) return;
    if (!canvas.isConnected) return dispose();
    raf = requestAnimationFrame(loop);
    if (!seen || !cur) return;
    const dr = flipTo - cur.g.rotation.x;
    if (Math.abs(dr) > 1e-3) { cur.g.rotation.x += dr * (still ? 1 : 0.12); dirty = true; }
    if (ctl.update()) dirty = true;
    if (dirty) { ren.render(sc, cam); dirty = false; }
  }
  function dispose() {
    if (dead) return; dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); ctl.dispose();
    disposeTree(sc); ren.dispose(); ren.forceContextLoss();
  }
  set(spec); fit(); loop();
  return {
    set,
    flip() { if (!cur || cur.capsule) return false; flipTo = flipTo ? 0 : Math.PI; stop(); return !!flipTo; },
    dispose,
  };
}
