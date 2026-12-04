// Closed street circuit from a rectilinear polygon with filleted corners (flat, y = 0). Rebuilt per map.
import * as THREE from 'three';

export const LANE = 3.4;
export const ROAD_HALF = 7.1;
export const SIDEWALK = 5.3; // kerb to building line: a walking lane wider than before
export const CURB_H = 0.16;
export let LENGTH = 1, N = 1, DS = 1, PX, PZ, PH, PK, PY = null, BOUNDS, OPEN = false;
let segs = [], R = 40, START = 30;
const norm = (v) => { const l = Math.hypot(v[0], v[1]); return [v[0] / l, v[1] / l]; };

// V: [[x,z],...] (x east, z south), first edge is the start straight. wig = [amplitude, wavelength] bends the straights into S-curves.
export function setTrack(V, r = 40, start = 30, wig = null) {
  R = r; START = start; segs = [];
  const n = V.length;
  for (let k = 1; k <= n; k++) {
    const a = V[(k - 1) % n], b = V[k % n], c = V[(k + 1) % n];
    const e = norm([b[0] - a[0], b[1] - a[1]]), e2 = norm([c[0] - b[0], c[1] - b[1]]);
    const h = Math.atan2(e[0], -e[1]);
    segs.push({ type: 'line', a: [a[0] + e[0] * R, a[1] + e[1] * R], e, h, len: Math.hypot(b[0] - a[0], b[1] - a[1]) - 2 * R });
    const sign = Math.sign(e[0] * e2[1] - e[1] * e2[0]);
    const B = [b[0] - e[0] * R, b[1] - e[1] * R];
    segs.push({ type: 'arc', c: [B[0] + sign * R * Math.cos(h), B[1] + sign * R * Math.sin(h)], h0: h, sign, len: R * Math.PI / 2 });
  }
  LENGTH = segs.reduce((s, g) => s + g.len, 0);
  // 1) dense raw polyline, with the straights bent sideways
  const M0 = Math.round(LENGTH / 2), d0 = LENGTH / M0; let rx = new Float64Array(M0), rz = new Float64Array(M0);
  { let i = 0, acc = 0, gi = 0;
    for (const g of segs) {
      let m0 = 0, use = 0, cyc = 0, amp = 0;
      if (wig && g.type === 'line' && !(wig[2] && (n === 4 ? gi === 0 : (gi / 2) % 2 === 0))) { m0 = gi === 0 ? START + 230 : 45; use = g.len - m0 - 45; cyc = Math.round(use / wig[1]); amp = cyc >= 1 ? wig[0] * Math.min(1, use / (cyc * wig[1])) * (gi % 4 === 0 ? 1 : -1) : 0; }
      for (; i < M0 && i * d0 < acc + g.len; i++) {
        const s = i * d0 - acc;
        if (g.type === 'line') {
          let off = 0;
          if (amp) { const t = (s - m0) / use; if (t > 0 && t < 1) { const w = Math.min(1, t / 0.14, (1 - t) / 0.14), ws = w * w * (3 - 2 * w); off = amp * ws * Math.sin(Math.PI * 2 * cyc * t); } }
          rx[i] = g.a[0] + g.e[0] * s + Math.cos(g.h) * off; rz[i] = g.a[1] + g.e[1] * s + Math.sin(g.h) * off;
        } else { const h = g.h0 + g.sign * (s / R); rx[i] = g.c[0] - g.sign * R * Math.cos(h); rz[i] = g.c[1] - g.sign * R * Math.sin(h); }
      }
      acc += g.len; gi++;
    }
  }
  OPEN = false; PY = null; finish(rx, rz, M0, START);
}
// Open point-to-point road through waypoints [x, z, bendAmplitude]: a spline through the points with S-curves laid over it.
export function setPath(pts, wig = [1, 340]) {
  OPEN = true; START = 0; PY = null;
  const n = pts.length, G = (i) => pts[Math.max(0, Math.min(n - 1, i))], bx = [], bz = [], ba = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = G(i - 1), p1 = G(i), p2 = G(i + 1), p3 = G(i + 2), steps = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 2));
    for (let k = 0; k < steps; k++) { const t = k / steps, t2 = t * t, t3 = t2 * t; bx.push(0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)); bz.push(0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)); ba.push(p1[2] + (p2[2] - p1[2]) * t); }
  }
  bx.push(pts[n - 1][0]); bz.push(pts[n - 1][1]); ba.push(pts[n - 1][2]);
  const M0 = bx.length, rx = new Float64Array(M0), rz = new Float64Array(M0); let d = 0;
  for (let i = 0; i < M0; i++) {
    const a = Math.max(0, i - 1), b = Math.min(M0 - 1, i + 1), tx = bx[b] - bx[a], tz = bz[b] - bz[a], tl = Math.hypot(tx, tz) || 1; if (i) d += Math.hypot(bx[i] - bx[i - 1], bz[i] - bz[i - 1]);
    const w = Math.min(1, d / 260, Math.max(0, (M0 - 1 - i) * 2 / 260)), ws = w * w * (3 - 2 * w), lam = wig[1];
    const off = ba[i] * wig[0] * ws * (Math.sin(Math.PI * 2 * d / lam) * 0.8 + Math.sin(Math.PI * 2 * d / (lam * 2.63) + 1.3) * 0.5 + Math.sin(Math.PI * 2 * d / (lam * 6.1) + 0.4) * 0.9);
    rx[i] = bx[i] + (-tz / tl) * off; rz[i] = bz[i] + (tx / tl) * off;
  }
  finish(rx, rz, M0, 0);
}
function finish(rx, rz, M0, START0) {
  const open = OPEN, ix = (i) => (open ? Math.max(0, Math.min(M0 - 1, i)) : (i + M0) % M0);
  // 2) smooth so curvature ramps in and out of every bend instead of stepping
  for (let pass = 0; pass < 3; pass++) { const W = 9, ax = new Float64Array(M0), az = new Float64Array(M0); for (let i = 0; i < M0; i++) { let sx = 0, sz = 0; if (open && (i < W || i > M0 - 1 - W)) { ax[i] = rx[i]; az[i] = rz[i]; continue; } for (let j = -W; j <= W; j++) { sx += rx[ix(i + j)]; sz += rz[ix(i + j)]; } ax[i] = sx / (2 * W + 1); az[i] = sz / (2 * W + 1); } rx = ax; rz = az; }
  // 3) resample at uniform arc length
  const segs2 = open ? M0 - 1 : M0, cum = new Float64Array(segs2 + 1); for (let i = 0; i < segs2; i++) { const j = (i + 1) % M0; cum[i + 1] = cum[i] + Math.hypot(rx[j] - rx[i], rz[j] - rz[i]); }
  LENGTH = cum[segs2]; N = Math.round(LENGTH / 2); DS = LENGTH / N;
  PX = new Float32Array(N); PZ = new Float32Array(N); PH = new Float32Array(N); PK = new Float32Array(N);
  { let j = 0; for (let i = 0; i < N; i++) { const s = (i * DS + START0) % LENGTH; if (i > 0 && s < ((i - 1) * DS + START0) % LENGTH) j = 0; while (j < segs2 - 1 && cum[j + 1] < s) j++; const t = (s - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]), k = (j + 1) % M0; PX[i] = rx[j] + (rx[k] - rx[j]) * t; PZ[i] = rz[j] + (rz[k] - rz[j]) * t; } }
  const nx = (i) => (open ? Math.max(0, Math.min(N - 1, i)) : (i + N) % N);
  for (let i = 0; i < N; i++) { const a = nx(i - 1), b = nx(i + 1); PH[i] = Math.atan2(PX[b] - PX[a], -(PZ[b] - PZ[a])); }
  const rawK = new Float32Array(N);
  for (let i = 0; i < N; i++) { let dh = PH[nx(i + 1)] - PH[nx(i - 1)]; while (dh > Math.PI) dh -= Math.PI * 2; while (dh < -Math.PI) dh += Math.PI * 2; rawK[i] = dh / (2 * DS); }
  const W = 4;
  for (let i = 0; i < N; i++) { let sum = 0; for (let j = -W; j <= W; j++) sum += rawK[nx(i + j)]; PK[i] = Math.abs(sum / (2 * W + 1)) < 2e-5 ? 0 : sum / (2 * W + 1); }
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); z0 = Math.min(z0, PZ[i]); z1 = Math.max(z1, PZ[i]); }
  BOUNDS = { x0, x1, z0, z1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
  buildGrid();
}
// Real gradients: every mountain-pass stretch climbs to a summit and comes back down; bioAt(t) names the terrain at fraction t of the road.
// Bridges: found once per track on its straights (one long, one short where they fit) and written into the biome list as 'bridge' stretches.
export let BRIDGES = [];
export function planBridges(S, avoid = []) {
  const bioT = (t) => { let b = S[0][1]; for (const q of S) if (t >= q[0]) b = q[1]; return b; }; let best = [];
  for (const thr of [0.0012, 0.004, 0.009]) { const list = planWith(bioT, avoid, thr); if (list.length > best.length) best = list; if (best.length >= 2) break; }
  const list = best; BRIDGES = list; if (!list.length) return S;
  const out = [];
  const cuts = [...S.map((q) => [q[0], q[1]]), ...list.flatMap((b) => [[b.s0 / LENGTH, 'bridge'], [b.s1 / LENGTH, bioT(b.s1 / LENGTH)]])].sort((p, q) => p[0] - q[0]);
  for (const c of cuts) { const inside = list.some((b) => c[1] !== 'bridge' && c[0] > b.s0 / LENGTH + 1e-9 && c[0] < b.s1 / LENGTH - 1e-9); if (!inside) out.push(c); }
  return out;
}
function planWith(bioT, avoid, thr) { const runs = []; let a0 = -1;
  const ok = (i) => { const sx = i * DS; return Math.abs(PK[i]) < thr && sx > 260 && sx < LENGTH - 300 && bioT(i / N) !== 'pass' && !avoid.some((q) => Math.abs(q - sx) < 110); };
  for (let i = 0; i <= N; i++) { const g = i < N && ok(i); if (g && a0 < 0) a0 = i; if (!g && a0 >= 0) { let b0 = a0; for (let j = a0 + 1; j <= i; j++) if (j === i || bioT(j / N) !== bioT(b0 / N)) { if ((j - b0) * DS > 150) runs.push([b0 * DS, (j - 1) * DS]); b0 = j; } a0 = -1; } }
  runs.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0])); const list = [];
  if (runs.length) { const [r0, r1] = runs[0], len = Math.min(320, r1 - r0 - 90); if (len >= 170) { const c = (r0 + r1) / 2; list.push({ s0: c - len / 2, s1: c + len / 2, big: true }); } }
  for (const [r0, r1] of runs) { const c = (r0 + r1) / 2; if (list.some((b) => Math.abs(c - (b.s0 + b.s1) / 2) < 520 && !(list.length === 1 && !list[0].big))) continue; const len = Math.min(90, r1 - r0 - 70); if (len < 70) continue; list.push({ s0: c - len / 2, s1: c + len / 2, big: false }); break; }
  list.sort((p, q) => p.s0 - q.s0); return list;
}
export function setHeights(bioAt) {
  PY = new Float32Array(N); let any = false;
  for (const b of BRIDGES) { const i0 = Math.round(b.s0 / DS), i1 = Math.round(b.s1 / DS), H = b.big ? 12 : 4.2; any = true; for (let k = i0; k <= i1 && k < N; k++) { const t = (k - i0) / (i1 - i0), e = Math.min(1, Math.min(t, 1 - t) / (b.big ? 0.22 : 0.3)); PY[k] = H * e * e * (3 - 2 * e); } }
  for (let i = 0; i < N;) {
    if (bioAt(i / N) !== 'pass') { i++; continue; }
    let j = i; while (j < N && bioAt(j / N) === 'pass') j++;
    const len = (j - i) * DS, H = Math.min(85, len * 0.032); any = true;
    for (let k = i; k < j; k++) { const t = (k - i) / (j - i), sn = Math.sin(Math.PI * t); PY[k] = H * sn * sn + 2.2 * Math.sin(k * DS / 70) * sn + 1.3 * Math.sin(k * DS / 31 + 1) * sn; }
    i = j;
  }
  if (!any) { PY = null; return; }
  for (let pass = 0; pass < 2; pass++) { const W = 14, a = new Float32Array(N); for (let i = 0; i < N; i++) { let sum = 0; for (let k = -W; k <= W; k++) sum += PY[OPEN ? Math.max(0, Math.min(N - 1, i + k)) : (i + k + N) % N]; a[i] = sum / (2 * W + 1); } PY = a; }
}
export function makeFrame() { return { pos: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), h: 0, k: 0 }; }
export function frame(s, out) {
  if (OPEN && (s < 0 || s > LENGTH - DS)) { // an open road does not wrap: carry straight on past either end
    const i = s < 0 ? 0 : N - 1, d = s < 0 ? s : s - (N - 1) * DS, h = PH[i];
    out.h = h; out.k = 0; out.fwd.set(Math.sin(h), 0, -Math.cos(h)); out.right.set(Math.cos(h), 0, Math.sin(h)); out.pos.set(PX[i] + Math.sin(h) * d, PY ? PY[i] : 0, PZ[i] - Math.cos(h) * d); out.g = 0; return out;
  }
  const t = (((s % LENGTH) + LENGTH) % LENGTH) / DS;
  const i0 = Math.floor(t) % N, i1 = OPEN ? Math.min(N - 1, i0 + 1) : (i0 + 1) % N, p = t - Math.floor(t);
  let dh = PH[i1] - PH[i0];
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const h = PH[i0] + dh * p;
  out.h = h; out.k = PK[i0] + (PK[i1] - PK[i0]) * p;
  out.pos.set(PX[i0] + (PX[i1] - PX[i0]) * p, PY ? PY[i0] + (PY[i1] - PY[i0]) * p : 0, PZ[i0] + (PZ[i1] - PZ[i0]) * p); out.g = PY ? (PY[i1] - PY[i0]) / DS : 0;
  out.fwd.set(Math.sin(h), 0, -Math.cos(h)); out.right.set(Math.cos(h), 0, Math.sin(h));
  return out;
}
const CELL = 128; let grid = new Map();
function buildGrid() { grid = new Map(); for (let i = 0; i < N; i++) { const k = Math.floor(PX[i] / CELL) + ',' + Math.floor(PZ[i] / CELL); let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); } }
// Distance from (x,z) to the centreline; exact up to maxD, otherwise returns a value > maxD.
export function distToTrack(x, z, maxD = 128) {
  const r = Math.ceil(maxD / CELL), cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let best = 1e12;
  for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) {
    const a = grid.get(i + ',' + j); if (!a) continue;
    for (const n of a) { const dx = PX[n] - x, dz = PZ[n] - z, d = dx * dx + dz * dz; if (d < best) best = d; }
  }
  return Math.sqrt(best);
}
export const wrap = (d) => { const L = LENGTH; return ((d % L) + L + L / 2) % L - L / 2; };

