// Authored procedural models: sportbike + rider, traffic vehicles, street furniture.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V3 = THREE.Vector3;
const _c = new THREE.Color();

// geometry + flat vertex colour, normalised to non-indexed with position/normal/uv/color
export function G(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  _c.set(hex);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function merge(list) { const m = mergeGeometries(list, false); list.forEach((g) => g.dispose()); return m; }
// side-profile extrusion: pts in (u forward, v up) -> forward = -Z, width along X
export function ext(pts, width, bevel = 0.02) {
  const sh = new THREE.Shape();
  pts.forEach(([u, v], i) => (i ? sh.lineTo(u, v) : sh.moveTo(u, v)));
  sh.closePath();
  const d = Math.max(0.005, width - 2 * bevel);
  const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 1 });
  g.translate(0, 0, -d / 2);
  g.rotateY(Math.PI / 2);
  return g;
}
const P = (u, v, x = 0) => [x, v, -u];
// ROUND softens every box edge and HI raises segment counts: both are switched on only while building hero models.
let LOD = false, ROUND = false, HI = 1;
export function limb(a, b, r, seg = 6) {
  if (LOD) seg = Math.min(seg, 5); else seg = Math.round(seg * HI);
  const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), len = d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(0.01, len), LOD ? 1 : 2, seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()));
  g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  return g;
}
const box = (w, h, d, p, ry = 0, rx = 0) => { const g = ROUND && Math.min(w, h, d) > 0.02 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.32) : new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); g.translate(...p); return g; };
const cylX = (r, w, p, seg = 14) => { const g = new THREE.CylinderGeometry(r, r, w, seg); g.rotateZ(Math.PI / 2); g.translate(...p); return g; };
// limb that narrows from r0 at a to r1 at b, with rounded joints
function taper(a, b, r0, r1, seg = 8) {
  seg = Math.round(seg * HI); const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), len = Math.max(0.01, d.length());
  const c = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true); c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize())); c.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
  const s0 = new THREE.SphereGeometry(r0, seg, Math.max(4, seg - 2)).translate(A.x, A.y, A.z), s1 = new THREE.SphereGeometry(r1, seg, Math.max(4, seg - 2)).translate(B.x, B.y, B.z);
  return mergeGeometries([c, s0, s1].map((g) => g.toNonIndexed()), false);
}
const sph = (r, p, s = [1, 1, 1], seg = 10) => { if (LOD) seg = Math.max(5, Math.round(seg * 0.6)); else seg = Math.round(seg * HI); const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg - 3)); g.scale(...s); g.translate(...p); return g; };

/* ---------------- shared materials ---------------- */
export const MAT = {};
export function initMaterials() {
  MAT.gloss = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05, clearcoat: 0.85, clearcoatRoughness: 0.14 });
  MAT.matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.12 });
  MAT.carDetail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 });
  MAT.prop = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
  MAT.steel = new THREE.MeshStandardMaterial({ color: 0xc4cad0, roughness: 0.28, metalness: 0.95 });
  MAT.rival = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.12 });
  MAT.wood = new THREE.MeshStandardMaterial({ color: 0xb98a52, roughness: 0.7 });
  MAT.shock = new THREE.MeshStandardMaterial({ color: 0x15171c, emissive: 0x39c8ff, emissiveIntensity: 1.6, roughness: 0.4 });
  MAT.copRed = new THREE.MeshStandardMaterial({ color: 0x400808, emissive: 0xff2a1a, emissiveIntensity: 0.2 });
  MAT.copBlue = new THREE.MeshStandardMaterial({ color: 0x081040, emissive: 0x2a6bff, emissiveIntensity: 0.2 });
  MAT.tail = new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff1a10, emissiveIntensity: 0.9, roughness: 0.4 });
  for (const k of Object.keys(MAT)) MAT[k].userData.shared = true;
  MAT.paint = new Map();
}
export function paintMat(hex) {
  if (!MAT.paint.has(hex)) { const m = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.45, metalness: 0.15, clearcoat: 0.9, clearcoatRoughness: 0.12 }); m.userData.shared = true; MAT.paint.set(hex, m); }
  return MAT.paint.get(hex);
}

/* ---------------- SPORTBIKE + RIDER ---------------- */
const wheelCache = {};
function wheelGeos(lod) {
  const key = lod ? 'lo' : 'hi';
  if (wheelCache[key]) return wheelCache[key];
  const mk = (fat) => {
    const tire = new THREE.TorusGeometry(0.24, 0.07, lod ? 5 : 8, lod ? 12 : 20); tire.rotateY(Math.PI / 2); tire.scale(fat, 1, 1);
    const rim = cylX(0.19, 0.06 * fat, [0, 0, 0], lod ? 8 : 12);
    const parts = [G(tire, 0x0c0c0d), G(rim, 0x1d1d20)];
    if (!lod) { for (let i = 0; i < 5; i++) { const sp = box(0.065 * fat, 0.36, 0.035, [0, 0, 0]); sp.rotateX(i * Math.PI / 5); parts.push(G(sp, 0xb8963c)); } parts.push(G(cylX(0.14, 0.012, [0.07 * fat, 0, 0], 14), 0xa3a7ac)); }
    else parts.push(G(cylX(0.12, 0.07 * fat, [0, 0, 0], 6), 0xb8963c));
    return merge(parts);
  };
  return (wheelCache[key] = [mk(1), mk(1.55)]);
}
const DARK = 0x121214, GLASS = 0x0b1218;
export function makeBike(c, opts = {}) {
  const isPlayer = !!opts.player, lod = !!opts.lod;
  const glossM = opts.tint ? MAT.gloss.clone() : MAT.gloss, matteM = opts.tint ? MAT.matte.clone() : MAT.matte;
  LOD = lod; ROUND = !lod; HI = lod ? 1 : isPlayer ? 1.7 : 1.1;
  const [wheelGeoF, wheelGeoR] = wheelGeos(lod);
  const gloss = [], matte = [];
  const scooter = opts.style === 'scooter', cruiser = opts.style === 'cruiser' || scooter, bare = opts.style === 'naked' || opts.style === 'dirt', dirt = opts.style === 'dirt', CHR = 0xbfc5cb, GOLD = 0xb8963c, ENG = 0x2a2a2e;
  const FX = scooter ? 0.66 : cruiser ? 0.9 : dirt ? 0.78 : 0.72, RX = scooter ? -0.62 : -0.70; // axle positions along the bike
  const arc = (cx, cy, r0, r1, a0, a1, n = 7) => { const o = [], i2 = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cx + Math.cos(a) * r1, cy + Math.sin(a) * r1]); i2.unshift([cx + Math.cos(a) * r0, cy + Math.sin(a) * r0]); } return [...o, ...i2]; };
  let pose;
  if (!cruiser) {
    // --- superbike: pointed nose, humped tank, full fairing, upswept tail with twin under-seat cans
    if (!bare) gloss.push(G(ext([[1.0, 0.70], [0.93, 0.86], [0.74, 0.99], [0.52, 1.02], [0.42, 0.92], [0.46, 0.68], [0.78, 0.62]], 0.2, 0.05), c.paint)); // nose
    gloss.push(G(ext([[0.46, 0.90], [0.40, 1.05], [0.20, 1.10], [0.00, 1.04], [-0.13, 0.89], [-0.10, 0.70], [0.42, 0.70]], 0.19, 0.06), c.paint)); // tank
    if (!bare) gloss.push(G(ext([[0.20, 1.105], [0.00, 1.045], [-0.02, 1.05], [0.20, 1.115], [0.40, 1.058], [0.40, 1.05]], 0.05, 0.004), c.accent)); // tank stripe
    if (!bare) gloss.push(G(ext([[0.84, 0.64], [0.52, 0.70], [0.30, 0.70], [-0.12, 0.52], [-0.24, 0.30], [-0.02, 0.19], [0.44, 0.19], [0.70, 0.36]], 0.215, 0.03), c.paint)); // side fairing
    if (!bare) gloss.push(G(ext([[0.74, 0.50], [0.30, 0.58], [-0.10, 0.44], [-0.08, 0.40], [0.30, 0.52], [0.70, 0.44]], 0.222, 0.004), c.accent)); // fairing flash
    if (!bare) gloss.push(G(ext([[0.50, 0.24], [0.10, 0.17], [-0.26, 0.24], [-0.22, 0.30], [0.46, 0.30]], 0.19, 0.02), DARK)); // belly pan
    gloss.push(G(ext([[-0.10, 0.87], [-0.50, 0.89], [-1.02, 1.07], [-1.04, 1.0], [-0.62, 0.78], [-0.10, 0.70]], 0.16, 0.04), c.paint)); // tail
    gloss.push(G(ext([[-0.58, 0.905], [-1.0, 1.075], [-0.98, 1.09], [-0.56, 0.925]], 0.07, 0.004), c.accent)); // tail stripe
    if (!bare) gloss.push(G(ext([[0.88, 0.90], [0.70, 1.16], [0.60, 1.15], [0.66, 1.0]], 0.15, 0.01), GLASS)); // screen
    gloss.push(G(ext([[FX + 0.2, 0.56], [FX + 0.02, 0.665], [FX - 0.2, 0.60], [FX - 0.2, 0.57], [FX + 0.02, 0.635], [FX + 0.18, 0.54]], 0.085, 0.01), c.paint)); // front fender
    for (const sd of [-1, 1]) {
      if (!bare) gloss.push(G(box(0.1, 0.03, 0.1, P(0.955, 0.80, sd * 0.09), 0, -0.5), 0xf6f4ea)); // headlight slits
      gloss.push(G(box(0.12, 0.06, 0.03, P(0.66, 1.12, sd * 0.3)), c.paint)); matte.push(G(limb(P(0.62, 1.02, sd * 0.18), P(0.66, 1.11, sd * 0.28), 0.011, 5), DARK)); // mirrors
      matte.push(G(limb(P(FX, 0.31, sd * 0.105), P(0.54, 0.96, sd * 0.105), 0.03, 7), GOLD)); // forks
      matte.push(G(cylX(0.15, 0.012, P(FX, 0.31, sd * 0.075), 14), 0x9da1a6)); matte.push(G(box(0.03, 0.1, 0.07, P(FX - 0.13, 0.36, sd * 0.09)), GOLD)); // discs + calipers
      matte.push(G(box(0.09, 0.03, 0.12, P(-0.33, 0.40, sd * 0.2)), 0x8a8d92)); // pegs
      matte.push(G(limb(P(-0.62, 0.88, sd * 0.075), P(-0.98, 1.0, sd * 0.075), 0.05, 8), 0x8f9399)); matte.push(G(sph(0.036, P(-0.995, 1.004, sd * 0.075), [1, 1, 1], 6), 0x050505)); // under-seat cans
    }
    matte.push(G(ext([[-0.12, 0.875], [-0.50, 0.895], [-0.50, 0.94], [-0.12, 0.925]], 0.15, 0.015), DARK)); // seat
    matte.push(G(box(0.3, 0.32, 0.46, P(0.14, 0.44)), ENG)); matte.push(G(box(0.26, 0.2, 0.05, P(0.55, 0.5)), 0x1a1a1c)); // engine, radiator
    matte.push(G(limb(P(-0.05, 0.44, 0.12), P(RX, 0.31, 0.12), 0.045, 6), 0x9da1a6)); // single-sided swingarm
    matte.push(G(limb(P(-0.02, 0.40, -0.13), P(RX, 0.31, -0.13), 0.012, 4), 0x3a3a3e)); // chain
    matte.push(G(ext(arc(RX, 0.31, 0.335, 0.36, 40, 150, 6), 0.1, 0.005), DARK)); // hugger
    matte.push(G(limb(P(0.50, 0.99, -0.27), P(0.50, 0.99, 0.27), 0.017, 5), DARK)); // clip-ons
    matte.push(G(box(0.19, 0.12, 0.012, P(-1.07, 0.80), 0, 0.3), 0xf2f2ee)); matte.push(G(limb(P(-0.98, 0.98), P(-1.07, 0.82), 0.012, 4), DARK)); // plate
    if (!isPlayer) gloss.push(G(box(0.12, 0.035, 0.03, P(-1.04, 1.035)), 0xb01212));
    if (bare) { // naked / dirt: exposed frame, round headlight, wide upright bars
      gloss.push(G(sph(0.11, P(0.72, 0.95), [1, 1, 0.8], 10), 0x1a1a1c)); gloss.push(G(sph(0.085, P(0.79, 0.95), [1, 1, 0.4], 10), 0xfbf8ea));
      matte.push(G(limb(P(0.5, 0.96), P(0.05, 0.42), 0.03, 6), c.paint)); matte.push(G(limb(P(0.42, 0.9), P(-0.2, 0.74), 0.03, 6), c.paint));
      matte.push(G(limb(P(0.50, 1.02, -0.36), P(0.50, 1.02, 0.36), 0.017, 5), DARK)); gloss.push(G(ext([[0.44, 0.74], [0.2, 0.66], [0.2, 0.9], [0.42, 0.9]], 0.26, 0.03), c.paint));
      if (dirt) { gloss.push(G(ext([[FX + 0.3, 0.76], [FX - 0.25, 0.82], [FX - 0.25, 0.79], [FX + 0.3, 0.73]], 0.09, 0.01), c.paint)); gloss.push(G(box(0.26, 0.22, 0.02, P(0.83, 1.02), 0, -0.2), 0xf4f1e8)); matte.push(G(limb(P(-0.1, 0.62, 0.16), P(-0.8, 0.98, 0.17), 0.045, 7), 0x8f9399)); gloss.push(G(ext([[-0.5, 0.94], [-1.1, 1.0], [-1.1, 0.97], [-0.5, 0.9]], 0.09, 0.01), c.paint)); }
    }
    if (bare) pose = { hip: [-0.30, dirt ? 1.0 : 0.96], sh: [0.06, dirt ? 1.46 : 1.42], head: [0.2, dirt ? 1.7 : 1.66], knee: [0.12, 0.74, 0.25], foot: [-0.24, 0.44, 0.21], S: [0.05, 1.4, 0.22], E: [0.3, 1.18, 0.36], H: [0.50, 1.04, 0.34], tail: [-1.04, 1.035], visor: [0.285, 1.645], tw: 0.12 };
    else pose = { hip: [-0.30, 0.98], sh: [0.20, 1.36], head: [0.37, 1.53], knee: [0.12, 0.72, 0.25], foot: [-0.30, 0.44, 0.21], S: [0.18, 1.33, 0.22], E: [0.36, 1.13, 0.31], H: [0.50, 1.01, 0.27], tail: [-1.04, 1.035], visor: [0.455, 1.515], tw: 0.12 };
  } else {
    // --- cruiser: raked chrome forks, teardrop tank, V-twin, deep fenders, twin pipes, saddlebags
    if (scooter) {
      gloss.push(G(ext([[0.46, 0.28], [0.62, 0.52], [0.6, 0.92], [0.5, 1.02], [0.40, 0.98], [0.42, 0.5], [0.34, 0.28]], 0.42, 0.06), c.paint)); gloss.push(G(ext([[0.42, 0.24], [0.42, 0.33], [-0.12, 0.33], [-0.12, 0.24]], 0.38, 0.03), 0x1c1c1f));
      gloss.push(G(ext([[-0.10, 0.30], [-0.05, 0.64], [-0.2, 0.76], [-0.8, 0.75], [-0.96, 0.64], [-0.9, 0.42], [-0.5, 0.30]], 0.4, 0.075), c.paint)); matte.push(G(ext([[-0.08, 0.755], [-0.14, 0.83], [-0.72, 0.83], [-0.82, 0.765]], 0.34, 0.04), 0x16161a));
      gloss.push(G(ext(arc(FX, 0.31, 0.335, 0.365, 15, 165, 7), 0.085, 0.012), c.paint)); gloss.push(G(sph(0.1, P(0.62, 0.8), [1.2, 0.8, 0.5], 9), 0xfbf6e0)); gloss.push(G(sph(0.13, P(0.47, 1.04), [1.45, 0.7, 1], 9), c.paint));
      matte.push(G(limb(P(FX, 0.31), P(0.47, 0.98), 0.03, 7), CHR)); matte.push(G(limb(P(0.44, 1.06, -0.3), P(0.44, 1.06, 0.3), 0.018, 6), DARK)); matte.push(G(limb(P(-0.5, 0.4, 0.19), P(-0.92, 0.44, 0.2), 0.05, 8), CHR)); matte.push(G(box(0.2, 0.11, 0.012, P(-0.97, 0.5), 0, 0.2), 0xf2f2ee));
      pose = { hip: [-0.24, 0.9], sh: [-0.14, 1.42], head: [-0.07, 1.67], knee: [0.16, 0.8, 0.2], foot: [0.24, 0.42, 0.16], S: [-0.13, 1.4, 0.22], E: [0.1, 1.2, 0.3], H: [0.42, 1.08, 0.28], tail: [-0.96, 0.66], visor: [0.015, 1.655], tw: 0.1 };
    } else {
    gloss.push(G(ext([[0.46, 0.84], [0.40, 0.97], [0.16, 1.01], [-0.10, 0.92], [-0.16, 0.80], [0.38, 0.76]], 0.165, 0.07), c.paint)); // tank
    gloss.push(G(ext([[0.38, 0.985], [0.16, 1.02], [-0.08, 0.935], [-0.09, 0.945], [0.16, 1.03], [0.38, 0.995]], 0.04, 0.004), c.accent));
    gloss.push(G(ext(arc(RX, 0.31, 0.345, 0.385, 5, 165, 9), 0.13, 0.02), c.paint)); // rear fender
    gloss.push(G(ext(arc(FX, 0.31, 0.335, 0.365, 20, 150, 7), 0.085, 0.015), c.paint)); // front fender
    gloss.push(G(sph(0.11, P(0.66, 0.98), [1, 1, 1.25], 10), CHR)); gloss.push(G(sph(0.085, P(0.745, 0.98), [1, 1, 0.5], 10), 0xfbf8ea)); // headlight
    gloss.push(G(cylX(0.11, 0.05, P(0.12, 0.56, 0.2), 14), CHR)); // air cleaner
    for (const sd of [-1, 1]) {
      gloss.push(G(limb(P(FX, 0.31, sd * 0.1), P(0.46, 1.02, sd * 0.1), 0.028, 7), CHR)); // forks
      gloss.push(G(limb(P(0.46, 1.02, sd * 0.1), P(0.36, 1.2, sd * 0.2), 0.016, 6), CHR)); gloss.push(G(limb(P(0.36, 1.2, sd * 0.2), P(0.28, 1.19, sd * 0.37), 0.016, 6), CHR)); // pulled-back bars
      matte.push(G(limb(P(0.28, 1.19, sd * 0.37), P(0.24, 1.185, sd * 0.42), 0.022, 6), DARK));
      gloss.push(G(sph(0.045, P(0.34, 1.3, sd * 0.33), [1, 1, 0.4], 7), CHR)); // mirrors
      matte.push(G(box(0.16, 0.26, 0.4, P(-0.66, 0.58, sd * 0.24)), 0x2b1c12)); matte.push(G(box(0.165, 0.05, 0.42, P(-0.66, 0.70, sd * 0.24)), 0x1a110b)); gloss.push(G(box(0.17, 0.04, 0.04, P(-0.66, 0.60, sd * 0.24)), CHR)); // saddlebags
      matte.push(G(box(0.1, 0.03, 0.2, P(0.36, 0.36, sd * 0.24)), 0x8a8d92)); // forward footboards
      gloss.push(G(limb(P(-0.2, 0.58, sd * 0.1), P(RX, 0.31, sd * 0.1), 0.03, 6), 0x1c1c1f)); // swingarm
    }
    gloss.push(G(limb(P(0.30, 0.40, 0.18), P(-1.0, 0.33, 0.25), 0.045, 8), CHR)); gloss.push(G(limb(P(0.10, 0.50, 0.18), P(-1.02, 0.44, 0.25), 0.04, 8), CHR)); // twin pipes
    matte.push(G(sph(0.036, P(-1.0, 0.33, 0.25), [1, 1, 1], 6), 0x050505)); matte.push(G(sph(0.032, P(-1.02, 0.44, 0.25), [1, 1, 1], 6), 0x050505));
    matte.push(G(box(0.2, 0.3, 0.17, P(0.20, 0.60), 0, -0.4), ENG)); matte.push(G(box(0.2, 0.3, 0.17, P(-0.02, 0.60), 0, 0.4), ENG)); // V-twin
    gloss.push(G(box(0.22, 0.03, 0.19, P(0.265, 0.74), 0, -0.4), CHR)); gloss.push(G(box(0.22, 0.03, 0.19, P(-0.085, 0.74), 0, 0.4), CHR));
    matte.push(G(box(0.26, 0.2, 0.5, P(0.08, 0.38)), 0x1c1c1f)); gloss.push(G(cylX(0.1, 0.04, P(0.02, 0.38, -0.15), 12), CHR));
    matte.push(G(limb(P(0.50, 0.96), P(0.30, 0.30), 0.03, 6), 0x1c1c1f)); matte.push(G(limb(P(0.44, 0.9), P(-0.2, 0.74), 0.03, 6), 0x1c1c1f)); // frame
    matte.push(G(ext([[-0.14, 0.80], [-0.44, 0.74], [-0.62, 0.80], [-0.60, 0.86], [-0.42, 0.82], [-0.16, 0.88]], 0.15, 0.03), 0x1a110b)); // saddle
    matte.push(G(box(0.2, 0.2, 0.05, P(-0.72, 0.90), 0, 0.2), 0x1a110b)); gloss.push(G(limb(P(-0.78, 0.70, -0.11), P(-0.78, 1.02, -0.11), 0.012, 5), CHR)); gloss.push(G(limb(P(-0.78, 0.70, 0.11), P(-0.78, 1.02, 0.11), 0.012, 5), CHR)); // backrest
    matte.push(G(box(0.19, 0.12, 0.012, P(-1.1, 0.5), 0, 0.15), 0xf2f2ee));
    if (!isPlayer) gloss.push(G(box(0.1, 0.05, 0.04, P(-1.085, 0.62)), 0xb01212));
    pose = { hip: [-0.30, 0.86], sh: [-0.20, 1.38], head: [-0.13, 1.63], knee: [0.12, 0.80, 0.25], foot: [0.36, 0.42, 0.24], S: [-0.19, 1.36, 0.22], E: [0.02, 1.13, 0.36], H: [0.25, 1.2, 0.39], tail: [-1.085, 0.62], visor: [-0.045, 1.615], tw: 0.1 };
    }
  }
  // --- rider in race leathers (kept as separate meshes on the player's bike so the rider can come off it)
  const rG = isPlayer ? [] : gloss, rM = isPlayer ? [] : matte;
  const hp = pose.hip, sp = pose.sh, hd = pose.head, tx = sp[0] - hp[0], ty = sp[1] - hp[1], tl = Math.hypot(tx, ty), ux = tx / tl, uy = ty / tl, nx = -uy, ny = ux; // (ux,uy) up the spine, (nx,ny) out of the back
  const back = nx * 0 + ny > 0 ? 1 : -1, bx = nx * back, by = ny * back; // unit vector pointing out of the rider's back
  const along = (t, o = 0) => [hp[0] + tx * t + bx * o, hp[1] + ty * t + by * o];
  const torso = limb(P(...along(0)), P(...along(1)), 0.16); torso.scale(1.3, 1, 1);
  rM.push(G(torso, c.suit));
  rM.push(G(limb(P(...along(0.5, -0.02)), P(...along(0.98, -0.02)), 0.15, 8).scale(1.42, 1, 1), c.suit2)); // chest and shoulder yoke
  rM.push(G(sph(0.085, P(...along(0.88, 0.15)), [0.9, 0.7, 1.7]), c.hump)); // aero hump
  rM.push(G(box(0.2, 0.2, 0.012, P(...along(0.5, 0.168)), 0, Math.atan2(-by, -bx)), 0xf4f1e8)); rM.push(G(box(0.07, 0.13, 0.014, P(...along(0.5, 0.17)), 0, Math.atan2(-by, -bx)), c.suit2)); // back number patch
  rM.push(G(sph(0.17, P(hp[0] - 0.02, hp[1]), [1.25, 0.9, 1.1]), c.suit)); rM.push(G(box(0.4, 0.05, 0.3, P(...along(0.12))), DARK)); // seat of the suit, belt
  rM.push(G(limb(P(...along(1.0)), P(hd[0] - 0.02, hd[1] - 0.1), 0.065, 6), DARK)); // neck
  for (const sd of [-1, 1]) rM.push(G(sph(0.07, P(...along(0.99, 0.02), sd * 0.225), [0.9, 0.8, 1.2], 8), c.hump)); // shoulder sliders
  rG.push(G(sph(0.15, P(hd[0], hd[1]), [0.98, 1.02, 1.2], 14), c.helmet));
  rG.push(G(sph(0.11, P(...pose.visor), [1.14, 0.6, 0.9], 10), GLASS));
  rG.push(G(box(0.17, 0.07, 0.1, P(pose.visor[0] + 0.03, pose.visor[1] - 0.09)), c.helmet)); // chin bar
  rG.push(G(ext([[hd[0] - 0.15, hd[1] + 0.07], [hd[0] - 0.19, hd[1] + 0.13], [hd[0] - 0.03, hd[1] + 0.155], [hd[0] + 0.05, hd[1] + 0.145]], 0.05, 0.004), c.suit2)); // helmet spoiler
  rG.push(G(box(0.04, 0.012, 0.24, P(hd[0], hd[1] + 0.152)), c.suit2));
  const legParts = [];
  for (const s of [-1, 1]) {
    const K = pose.knee, F = pose.foot, kd = [K[0] - hp[0], K[1] - hp[1]], fd = [F[0] - K[0], F[1] - K[1]];
    const lp = [
      G(limb(P(hp[0], hp[1] - 0.03, s * 0.14), P(K[0], K[1], s * K[2]), 0.09), c.suit),
      G(limb(P(hp[0] + kd[0] * 0.35, hp[1] - 0.03 + kd[1] * 0.35, s * 0.2), P(hp[0] + kd[0] * 0.8, hp[1] + kd[1] * 0.8, s * 0.245), 0.093, 6), c.suit2), // thigh panel
      G(sph(0.058, P(K[0] + 0.03, K[1] - 0.01, s * (K[2] + 0.05)), [0.6, 1, 1], 7), c.hump), // knee slider
      G(limb(P(K[0], K[1], s * K[2]), P(F[0], F[1] + 0.02, s * F[2]), 0.072), c.suit),
      G(limb(P(K[0] + fd[0] * 0.5, K[1] + fd[1] * 0.5, s * (F[2] + 0.005)), P(F[0], F[1] + 0.03, s * F[2]), 0.08, 6), DARK), // boot shaft
      G(box(0.105, 0.1, 0.27, P(F[0] + 0.03, F[1] - 0.02, s * F[2])), DARK), G(box(0.11, 0.03, 0.1, P(F[0] + 0.1, F[1] + 0.03, s * F[2])), c.suit2), // boot + toe slider
    ];
    if (isPlayer) legParts.push([s, lp]); else matte.push(...lp);
  }
  const root = new THREE.Group(), roll = new THREE.Group(), riderParts = [], bodyParts = [];
  root.add(roll);
  let wF = null, wR = null;
  if (lod) {
    const f = wheelGeoF.clone().translate(0, 0.31, -FX), r = wheelGeoR.clone().translate(0, 0.31, -RX);
    const body = new THREE.Mesh(merge([...gloss, ...matte, f, r]), MAT.rival);
    roll.add(body);
  } else {
    const mGloss = new THREE.Mesh(merge(gloss), glossM), mMatte = new THREE.Mesh(merge(matte), matteM); bodyParts.push(mGloss, mMatte);
    mGloss.castShadow = mMatte.castShadow = true;
    roll.add(mGloss, mMatte);
    if (isPlayer) { const a = new THREE.Mesh(merge(rG), glossM), b = new THREE.Mesh(merge(rM), matteM); b.castShadow = true; roll.add(a, b); riderParts.push(a, b); }
    wF = new THREE.Mesh(wheelGeoF, MAT.matte); wR = new THREE.Mesh(wheelGeoR, MAT.matte);
    wF.position.set(0, 0.31, -FX); wR.position.set(0, 0.31, -RX); wR.castShadow = true; bodyParts.push(wF, wR);
    roll.add(wF, wR);
  }
  const arms = [], legs = [];
  for (const s of [-1, 1]) {
    const S = new V3(...P(pose.S[0], pose.S[1], s * pose.S[2])), E = new V3(...P(pose.E[0], pose.E[1], s * pose.E[2])), H = new V3(...P(pose.H[0], pose.H[1], s * pose.H[2]));
    const e = E.clone().sub(S), h = H.clone().sub(S);
    const cuff = e.clone().lerp(h, 0.72);
    const g = merge([G(limb([0, 0, 0], e.toArray(), 0.066), c.suit), G(limb(e.clone().multiplyScalar(0.25).toArray(), e.clone().multiplyScalar(0.7).toArray(), 0.07, 6), c.suit2), G(sph(0.066, e.toArray(), [1, 1, 1], 7), DARK), G(limb(e.toArray(), h.toArray(), 0.054), c.suit), G(limb(cuff.toArray(), h.toArray(), 0.06, 6), DARK), G(sph(0.068, h.toArray(), [1, 1, 1], 7), DARK)]);
    const m = new THREE.Mesh(g, lod ? MAT.rival : matteM);
    const grp = new THREE.Group(); grp.position.copy(S); grp.add(m); roll.add(grp);
    const qPunch = new THREE.Quaternion().setFromUnitVectors(h.clone().normalize(), new V3(s, 0.02, -0.12).normalize());
    let weapon = null;
    if (isPlayer) {
      const dir = h.clone().normalize();
      weapon = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 1, 7).translate(0, 0.5, 0), MAT.wood);
      weapon.quaternion.setFromUnitVectors(new V3(0, 1, 0), dir); weapon.position.copy(h); weapon.visible = false; grp.add(weapon);
    }
    arms.push({ grp, qPunch, weapon }); if (isPlayer) riderParts.push(grp);
  }
  for (const [s, lp] of legParts) {
    const Hp = new V3(...P(pose.hip[0], pose.hip[1] - 0.03, s * 0.14)), F = new V3(...P(pose.foot[0], pose.foot[1], s * pose.foot[2]));
    const g = merge(lp); g.translate(-Hp.x, -Hp.y, -Hp.z);
    const grp = new THREE.Group(); grp.position.copy(Hp); const m = new THREE.Mesh(g, MAT.matte); m.castShadow = true; grp.add(m); roll.add(grp);
    riderParts.push(grp);
    legs.push({ grp, qKick: new THREE.Quaternion().setFromUnitVectors(F.clone().sub(Hp).normalize(), new V3(s, -0.22, -0.12).normalize()) });
  }
  let tail = null;
  if (isPlayer) { tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.03), MAT.tail.clone()); tail.position.set(...P(...pose.tail)); roll.add(tail); }
  LOD = false; ROUND = false; HI = 1;
  return { root, roll, wF, wR, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], tail, glossM, matteM, riderParts, bodyParts, style: opts.style || 'sport' };
}

/* ---------------- TRAFFIC ---------------- */
const SPECS = {
  sedan: { L: 4.6, W: 1.8, sill: 0.3, belt: 0.98, roof: 1.45, cowl: 1.25, rear: 0.8, wr: 0.33 },
  taxi: { L: 4.6, W: 1.8, sill: 0.3, belt: 0.98, roof: 1.45, cowl: 1.25, rear: 0.8, wr: 0.33, taxi: true },
  police: { L: 4.7, W: 1.84, sill: 0.3, belt: 1.0, roof: 1.47, cowl: 1.25, rear: 0.8, wr: 0.34, police: true },
  hatch: { L: 3.95, W: 1.72, sill: 0.3, belt: 1.0, roof: 1.5, cowl: 1.05, rear: 0.22, wr: 0.31 },
  suv: { L: 4.75, W: 1.92, sill: 0.36, belt: 1.16, roof: 1.8, cowl: 1.25, rear: 0.28, wr: 0.38 },
  van: { L: 5.0, W: 1.9, sill: 0.34, belt: 1.2, roof: 2.0, cowl: 0.7, rear: 0.14, wr: 0.36 },
};
const geoCache = {};
function wheelsInto(detail, r, W, us, tw = 0.22) {
  for (const u of us) {
    for (const s of [-1, 1]) {
      detail.push(G(cylX(r, tw, P(u, r, s * (W / 2 - tw / 2 - 0.01))), 0x0e0e0f));
      detail.push(G(cylX(r * 0.56, tw + 0.02, P(u, r, s * (W / 2 - tw / 2 - 0.01)), 10), 0x9a9da2));
    }
    detail.push(G(cylX(r + 0.08, W + 0.012, P(u, r), 16), 0x0a0a0b));
  }
}
export function carGeometry(type) {
  if (geoCache[type]) return geoCache[type];
  const paint = [], detail = [];
  let out;
  if (type === 'bus') {
    const L = 10.5, W = 2.5;
    const YL = 0xf2b233, TE = 0x1f8f98;
    paint.push(ext([[-L / 2, 0.45], [-L / 2, 2.9], [-L / 2 + 0.25, 3.1], [L / 2 - 0.35, 3.1], [L / 2 - 0.02, 2.75], [L / 2, 0.45]], W, 0.1));
    // yellow sweep: full height at the tail, dipping along the flank, lifting over the front wheel
    detail.push(G(ext([[-L / 2 - 0.01, 0.45], [-L / 2 - 0.01, 2.95], [-L / 2 + 0.55, 2.95], [-L / 2 + 0.95, 1.95], [-L / 2 + 2.3, 1.22], [-0.6, 0.95], [1.4, 0.98], [2.5, 1.3], [3.5, 1.62], [4.3, 1.42], [L / 2 - 0.25, 1.0], [L / 2 + 0.01, 0.95], [L / 2 + 0.01, 0.45]], W + 0.03, 0.004), YL));
    detail.push(G(box(W + 0.04, 1.15, L - 1.5, [0, 2.2, 0.3]), GLASS)); // glazed band
    for (const u of [-3.6, -1.1, 1.4, 3.6]) detail.push(G(box(W + 0.05, 1.15, 0.07, P(u, 2.2)), 0x15181b));
    detail.push(G(box(W - 0.24, 1.5, 0.06, P(L / 2 + 0.03, 2.0)), GLASS)); detail.push(G(box(W - 0.7, 0.24, 0.07, P(L / 2 + 0.035, 2.9)), 0xffa531)); // windscreen, route display
    detail.push(G(box(W - 0.5, 1.0, 0.05, P(-L / 2 - 0.04, 2.3)), GLASS)); detail.push(G(box(W - 0.9, 0.5, 0.05, P(-L / 2 - 0.045, 1.2)), 0x1a1a1c));
    detail.push(G(box(0.46, 0.12, 0.03, P(-L / 2 - 0.07, 0.75)), 0xf2f2ee)); detail.push(G(box(W - 0.1, 0.18, 0.12, P(-L / 2 - 0.03, 0.52)), 0x161618)); detail.push(G(box(W - 0.1, 0.18, 0.12, P(L / 2 + 0.02, 0.52)), 0x161618));
    detail.push(G(box(1.5, 0.26, 3.2, [0, 3.2, 0.6]), TE)); detail.push(G(box(1.3, 0.05, 0.9, [0, 3.34, -0.2]), 0x15181b)); // roof air-con pod
    detail.push(G(box(0.9, 1.9, 0.03, [W / 2 + 0.022, 1.5, -L / 2 + 1.9]), 0x15181b)); detail.push(G(box(0.9, 1.9, 0.03, [W / 2 + 0.022, 1.5, 0.6]), 0x15181b)); // doors on the kerb side
    for (const sd of [-1, 1]) {
      detail.push(G(box(0.42, 0.22, 0.06, P(L / 2 + 0.05, 0.9, sd * 0.85)), 0xf6f3e6)); detail.push(G(box(0.26, 0.5, 0.06, P(-L / 2 - 0.05, 1.7, sd * 1.02)), 0xc01414));
      detail.push(G(box(0.1, 0.34, 0.2, P(L / 2 - 0.25, 2.3, sd * (W / 2 + 0.16))), 0x15181b)); // mirrors
      for (const [u, v, r] of [[-3.4, 1.55, 0.3], [-0.2, 1.42, 0.36], [3.9, 1.12, 0.22], [2.2, 0.82, 0.18]]) { // flower motifs
        const x = sd * (W / 2 + 0.03), mk = (rad, uu, vv, col, sx = 1) => { const c = new THREE.CircleGeometry(rad, 10); c.scale(sx, 1, 1); c.rotateY(sd * Math.PI / 2); c.translate(x + sd * 0.004 * (col === 0xe8873a ? 2 : 1), vv, -uu); detail.push(G(c, col)); };
        for (let k = 0; k < 10; k++) { const a2 = k / 10 * Math.PI * 2; mk(r * 0.42, u + Math.cos(a2) * r * 0.9, v + Math.sin(a2) * r * 0.9, 0xe9692c); }
        mk(r * 0.62, u, v, 0xe8873a);
      }
    }
    detail.push(G(box(W - 0.1, 0.3, L - 0.3, [0, 0.42, 0]), 0x151517));
    wheelsInto(detail, 0.5, W, [3.3, -3.0], 0.3);
    out = { halfLen: L / 2, halfW: W / 2, height: 3.1 };
  } else if (type === 'truck') {
    const L = 7.2, W = 2.25;
    paint.push(ext([[L / 2 - 1.9, 0.55], [L / 2 - 1.9, 2.45], [L / 2 - 0.55, 2.45], [L / 2 - 0.05, 1.5], [L / 2, 0.55]], W, 0.05));
    detail.push(G(ext([[L / 2 - 0.62, 2.36], [L / 2 - 0.14, 1.52], [L / 2 - 0.1, 1.52], [L / 2 - 0.56, 2.38]], W - 0.3, 0.004), GLASS));
    detail.push(G(box(W + 0.02, 0.6, 0.8, P(L / 2 - 1.2, 1.95)), GLASS));
    detail.push(G(box(W + 0.1, 2.35, L - 2.1, [0, 2.0, 1.0]), 0xd3d6d8));
    for (let i = 0; i < 6; i++) detail.push(G(box(W + 0.14, 2.35, 0.05, [0, 2.0, -1.4 + i * 0.95]), 0xb7babd));
    detail.push(G(box(W - 0.4, 0.3, L - 0.3, [0, 0.62, 0]), 0x151517));
    for (const s of [-1, 1]) { detail.push(G(box(0.36, 0.18, 0.08, P(L / 2 + 0.03, 0.9, s * 0.75)), 0xf2f0e4)); detail.push(G(box(0.28, 0.16, 0.06, P(-L / 2 + 0.02, 0.8, s * 0.85)), 0xb01818)); }
    detail.push(G(box(W + 0.12, 0.16, 0.1, P(-L / 2, 0.55)), 0xc9a21a)); detail.push(G(box(0.46, 0.12, 0.03, P(-L / 2 - 0.02, 0.95)), 0xf2f2ee)); detail.push(G(box(W - 0.3, 1.9, 0.04, P(-L / 2 + 0.04, 2.0)), 0xbfc3c6));
    wheelsInto(detail, 0.45, W, [2.45, -1.6, -2.6], 0.28);
    out = { halfLen: L / 2, halfW: W / 2 + 0.05, height: 3.2 };
  } else {
    const s = SPECS[type], { L, W, sill, belt, roof } = s;
    const cowlU = L / 2 - s.cowl, wsTopU = cowlU - (roof - belt) * 1.0, rearBaseU = -L / 2 + s.rear, rearTopU = rearBaseU + (roof - belt) * (s.rear > 0.5 ? 0.9 : 0.3);
    paint.push(ext([[-L / 2 + 0.08, sill], [-L / 2, sill + 0.2], [-L / 2 + 0.03, belt - 0.07], [-L / 2 + 0.12, belt], [cowlU, belt], [L / 2 - 0.14, belt - 0.2], [L / 2, sill + 0.26], [L / 2 - 0.08, sill]], W, 0.06));
    paint.push(ext([[rearTopU - 0.06, roof - 0.07], [rearTopU + 0.02, roof], [wsTopU - 0.02, roof], [wsTopU + 0.06, roof - 0.07]], W - 0.18, 0.02));
    detail.push(G(ext([[rearBaseU, belt - 0.02], [rearTopU, roof - 0.04], [wsTopU, roof - 0.04], [cowlU, belt - 0.02]], W - 0.24, 0.01), GLASS));
    const bU = (rearTopU + wsTopU) / 2 + 0.12;
    paint.push(box(W - 0.2, roof - belt, 0.1, P(bU, (belt + roof) / 2)));
    if (type === 'van' || type === 'suv') paint.push(box(W - 0.2, roof - belt, 0.1, P(rearTopU + 0.75, (belt + roof) / 2)));
    for (const sd of [-1, 1]) {
      const a = ext([[cowlU - 0.05, belt], [wsTopU - 0.05, roof - 0.03], [wsTopU + 0.03, roof - 0.03], [cowlU + 0.05, belt]], 0.06, 0.004); a.translate(sd * (W / 2 - 0.115), 0, 0); paint.push(a);
      const cp = ext([[rearBaseU - 0.04, belt], [rearTopU - 0.05, roof - 0.03], [rearTopU + 0.05, roof - 0.03], [rearBaseU + 0.08, belt]], 0.06, 0.004); cp.translate(sd * (W / 2 - 0.115), 0, 0); paint.push(cp);
      paint.push(box(0.12, 0.08, 0.16, P(cowlU - 0.12, belt + 0.07, sd * (W / 2 + 0.06))));
      detail.push(G(box(0.38, 0.13, 0.1, P(L / 2 - 0.035, belt - 0.3, sd * (W / 2 - 0.3))), 0xf2f0e4));
      detail.push(G(box(0.36, 0.13, 0.1, P(-L / 2 - 0.035, belt - 0.2, sd * (W / 2 - 0.28))), 0xc01414));
    }
    detail.push(G(box(W * 0.5, 0.15, 0.06, P(L / 2 + 0.045, sill + 0.3)), 0x0c0c0d));
    detail.push(G(box(W * 0.99, 0.13, 0.12, P(L / 2 - 0.0, sill + 0.05)), 0x161618));
    detail.push(G(box(W * 0.99, 0.13, 0.12, P(-L / 2 - 0.02, sill + 0.08)), 0x161618));
    detail.push(G(box(0.46, 0.12, 0.03, P(-L / 2 - 0.075, sill + 0.36)), 0xf2f2ee));
    detail.push(G(box(0.46, 0.12, 0.03, P(L / 2 + 0.06, sill + 0.14)), 0xf2f2ee));
    if (s.police) { detail.push(G(box(W + 0.035, belt - sill - 0.1, 1.5, [0, (sill + belt) / 2 + 0.03, 0.12]), 0xf4f4f2)); for (const sd of [-1, 1]) { detail.push(G(limb(P(L / 2 + 0.1, sill + 0.05, sd * 0.42), P(L / 2 + 0.1, belt - 0.12, sd * 0.42), 0.035, 6), 0x0c0c0d)); } detail.push(G(limb(P(L / 2 + 0.1, belt - 0.14, -0.5), P(L / 2 + 0.1, belt - 0.14, 0.5), 0.035, 6), 0x0c0c0d)); detail.push(G(box(1.2, 0.07, 0.34, P((rearTopU + wsTopU) / 2, roof + 0.035)), 0x101114)); detail.push(G(box(W * 0.6, 0.2, 0.3, P(L / 2 - 0.02, sill + 0.2)), 0x0c0c0d)); }
    if (s.taxi) detail.push(G(box(0.5, 0.15, 0.2, P((rearTopU + wsTopU) / 2, roof + 0.08)), 0xf2c230));
    wheelsInto(detail, s.wr, W, [L / 2 - 0.88, -(L / 2 - 0.82)]);
    out = { halfLen: L / 2, halfW: W / 2, height: roof, barU: (rearTopU + wsTopU) / 2 };
  }
  const pg = mergeGeometries(paint.map((g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); return n; }), false);
  out.paintGeo = pg; out.detailGeo = merge(detail);
  geoCache[type] = out;
  return out;
}

/* ---------------- STREET FURNITURE ---------------- */
export function lampGeo() {
  return merge([
    G(new THREE.CylinderGeometry(0.07, 0.12, 8, 8).translate(0, 4, 0), 0x596066),
    G(new THREE.CylinderGeometry(0.16, 0.18, 0.5, 8).translate(0, 0.25, 0), 0x4a5055),
    G(box(2.1, 0.09, 0.09, [1.0, 8.2, 0]).rotateZ(0.0), 0x596066),
    G(box(0.8, 0.13, 0.3, [2.15, 8.5, 0]), 0x7d848a),
    G(box(0.55, 0.03, 0.2, [2.15, 8.42, 0]), 0xfff6d8),
  ]);
}
export function treeGeo(rnd, lite = false) {
  const parts = [G(new THREE.CylinderGeometry(0.13, 0.2, 3.8, 7).translate(0, 1.9, 0), 0x5a4733)];
  const greens = [0x3d7533, 0x4a8a3b, 0x33682c, 0x578f3f];
  const blobs = [[0, 5.3, 0, 1.75], [1.15, 5.0, 0.4, 1.3], [-1.05, 4.9, -0.5, 1.35], [0.1, 4.9, 1.1, 1.2], [0.3, 6.3, -0.2, 1.15]];
  if (lite) blobs.splice(3);
  blobs.forEach(([x, y, z, r], i) => {
    if (lite) r *= 1.15;
    const g = new THREE.IcosahedronGeometry(r, 1); { const pa = g.attributes.position; for (let k = 0; k < pa.count; k++) { const h = Math.sin(pa.getX(k) * 12.9 + pa.getY(k) * 78.2 + pa.getZ(k) * 37.7 + i) * 43758.5; const j = 0.86 + 0.28 * (h - Math.floor(h)); pa.setXYZ(k, pa.getX(k) * j, pa.getY(k) * j, pa.getZ(k) * j); } } g.scale(1, 0.78, 1); g.translate(x, y, z); g.computeVertexNormals();
    const gg = G(g, greens[i % greens.length]);
    const pos = gg.attributes.position, col = gg.attributes.color;
    for (let k = 0; k < pos.count; k++) { const t = THREE.MathUtils.smoothstep(pos.getY(k), 3.8, 6.4); const f = 0.5 + 0.6 * t; col.setXYZ(k, col.getX(k) * f, col.getY(k) * f, col.getZ(k) * f); }
    parts.push(gg);
  });
  return merge(parts);
}
export function poleGeo() {
  return merge([
    G(new THREE.CylinderGeometry(0.12, 0.17, 9.2, 8).translate(0, 4.6, 0), 0x9a968d),
    G(box(0.1, 0.1, 1.9, [0, 8.5, 0]), 0x6f6b63), G(box(0.1, 0.1, 1.3, [0, 7.6, 0]), 0x6f6b63),
    G(box(0.5, 0.75, 0.55, [0.32, 6.3, 0]), 0x7b8288), G(box(0.3, 0.4, 0.2, [0.2, 5.2, 0.1]), 0x3c3f42),
    G(new THREE.TorusGeometry(0.22, 0.04, 5, 10).translate(-0.18, 6.9, 0), 0x18181a),
  ]);
}
export function trafficLightGeo() {
  return merge([
    G(new THREE.CylinderGeometry(0.07, 0.09, 3.8, 8).translate(0, 1.9, 0), 0x4b4f54),
    G(box(0.34, 0.95, 0.26, [0, 4.1, 0]), 0x1a1a1c),
    G(sph(0.1, [0, 4.4, 0.12], [1, 1, 0.5], 8), 0x5a1410), G(sph(0.1, [0, 4.1, 0.12], [1, 1, 0.5], 8), 0x6a5510), G(sph(0.1, [0, 3.8, 0.12], [1, 1, 0.5], 8), 0x38e06a),
    G(box(0.34, 0.95, 0.26, [0, 4.1, 0]).rotateY(Math.PI / 2).translate(0.32, -0.9, 0), 0x1a1a1c),
  ]);
}
export function signGeo(kind) {
  const face = kind === 0 ? 0x1657a8 : kind === 1 ? 0xc0221c : 0xf2c230;
  const parts = [G(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 6).translate(0, 1.45, 0), 0x9a9da2)];
  const d = new THREE.CylinderGeometry(0.34, 0.34, 0.03, kind === 2 ? 3 : 18); d.rotateX(Math.PI / 2); d.translate(0, 2.7, 0.04); parts.push(G(d, face));
  const d2 = new THREE.CylinderGeometry(0.22, 0.22, 0.035, kind === 2 ? 3 : 18); d2.rotateX(Math.PI / 2); d2.translate(0, 2.7, 0.045); parts.push(G(d2, kind === 1 ? 0xf4f4f0 : kind === 0 ? 0x1657a8 : 0xf2c230));
  if (kind === 0) parts.push(G(box(0.1, 0.34, 0.01, [0, 2.7, 0.07]), 0xf4f4f0), G(box(0.26, 0.1, 0.01, [0, 2.82, 0.07]), 0xf4f4f0));
  if (kind === 1) parts.push(G(box(0.36, 0.08, 0.01, [0, 2.7, 0.07]), 0xc0221c));
  return merge(parts);
}
export function potGeo() {
  const b1 = new THREE.IcosahedronGeometry(0.36, 0); b1.scale(1, 0.9, 1); b1.translate(0, 0.66, 0);
  const b2 = new THREE.IcosahedronGeometry(0.23, 0); b2.translate(0.15, 0.92, 0.1);
  return merge([G(new THREE.CylinderGeometry(0.24, 0.17, 0.4, 7).translate(0, 0.2, 0), 0x9c5a3c), G(b1, 0x3f7a35), G(b2, 0x4f8f3e)]);
}
export function scooterGeo() {
  const W = 0xf2f2f2;
  return merge([
    G(cylX(0.21, 0.1, [0, 0.21, -0.62], 8), 0x0e0e0f), G(cylX(0.21, 0.11, [0, 0.21, 0.6], 8), 0x0e0e0f),
    G(ext([[0.42, 0.3], [0.56, 0.92], [0.46, 0.98], [0.33, 0.34]], 0.36, 0), W),
    G(ext([[-0.80, 0.52], [-0.74, 0.80], [-0.08, 0.76], [0.02, 0.32], [-0.5, 0.3]], 0.34, 0), W),
    G(box(0.3, 0.06, 0.5, [0, 0.3, -0.18]), 0x2a2a2c),
    G(box(0.28, 0.07, 0.62, [0, 0.82, 0.36]), 0x161617),
    G(box(0.6, 0.04, 0.04, [0, 1.05, -0.46]), 0x1a1a1c),
    G(box(0.14, 0.1, 0.05, [0, 0.9, -0.57]), 0xf6f2dc),
    G(box(0.1, 0.06, 0.03, [0, 0.72, 0.8]), 0xb01818),
  ]);
}
export function balconyGeo() {
  // unit width (x scaled per instance), projects toward +Z
  return merge([
    G(box(1, 0.1, 0.9, [0, 0.05, 0.45]), 0xd9d9d9),
    G(box(1, 0.06, 0.05, [0, 0.98, 0.875]), 0x4a4a4c),
    ...[-0.3, 0, 0.3].map((x) => G(box(0.018, 0.9, 0.03, [x, 0.53, 0.875]), 0x4a4a4c)),
    G(box(1, 0.06, 0.04, [0, 0.52, 0.875]), 0x4a4a4c),
    G(box(0.02, 0.9, 0.86, [-0.49, 0.53, 0.45]), 0x4a4a4c), G(box(0.02, 0.9, 0.86, [0.49, 0.53, 0.45]), 0x4a4a4c),
  ]);
}
export function acGeo() {
  const fan = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12); fan.rotateX(Math.PI / 2); fan.translate(0.12, 0, 0.16);
  return merge([G(box(0.8, 0.55, 0.3, [0, 0, 0]), 0xe4e4e0), G(fan, 0x38383a), G(box(0.9, 0.04, 0.34, [0, -0.3, 0]), 0x7a7a7a)]);
}
export function tankGeo() {
  const parts = [G(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 12).translate(0, 1.5, 0), 0xffffff), G(sph(0.55, [0, 2.2, 0], [1, 0.3, 1], 10), 0xffffff)];
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) parts.push(G(box(0.06, 0.8, 0.06, [x, 0.4, z]), 0xffffff));
  return merge(parts);
}
export function gantryGeo(half) {
  const c = 0x8a8f95, parts = [];
  for (const s of [-1, 1]) {
    parts.push(G(new THREE.CylinderGeometry(0.12, 0.14, 7.2, 8).translate(s * half, 3.6, 0), c));
    parts.push(G(box(0.5, 0.3, 0.5, [s * half, 0.15, 0]), 0x55595e));
  }
  parts.push(G(box(half * 2 + 0.4, 0.1, 0.1, [0, 7.1, 0]), c), G(box(half * 2 + 0.4, 0.1, 0.1, [0, 5.7, 0]), c));
  for (let i = 0; i <= 12; i++) { const x = -half + (i / 12) * half * 2; parts.push(G(limb([x, 5.7, 0], [x + (i % 2 ? 1 : -1) * half / 12, 7.1, 0], 0.03, 4), c)); }
  return merge(parts);
}

/* ---------------- LOD bike (instanced far racers; white paint takes instanceColor) ---------------- */
export function bikeLodGeo() {
  const W = 0xffffff, D = 0x1a1a1c, parts = [];
  parts.push(G(ext([[0.84, 0.68], [0.80, 0.90], [0.60, 1.00], [0.05, 1.02], [-0.12, 0.86], [-0.10, 0.62], [0.40, 0.60]], 0.36, 0), W));
  parts.push(G(ext([[0.40, 0.62], [0.38, 0.27], [0.05, 0.19], [-0.28, 0.25], [-0.20, 0.50]], 0.40, 0), W));
  parts.push(G(ext([[-0.10, 0.86], [-0.50, 0.87], [-1.00, 1.04], [-0.94, 0.90], [-0.45, 0.70], [-0.10, 0.68]], 0.27, 0), 0xb0b0b0));
  parts.push(G(cylX(0.31, 0.12, [0, 0.31, -0.72], 8), 0x0c0c0d), G(cylX(0.31, 0.18, [0, 0.31, 0.70], 8), 0x0c0c0d));
  const torso = limb(P(-0.30, 1.00), P(0.20, 1.36), 0.16, 4); torso.scale(1.3, 1, 1); parts.push(G(torso, D));
  parts.push(G(sph(0.14, P(0.37, 1.53), [1, 1, 1.18], 6), W));
  for (const s of [-1, 1]) {
    parts.push(G(limb(P(0.18, 1.33, s * 0.22), P(0.50, 1.01, s * 0.27), 0.06, 4), D));
    parts.push(G(limb(P(-0.30, 0.95, s * 0.14), P(0.12, 0.72, s * 0.25), 0.088, 4), D));
    parts.push(G(limb(P(0.12, 0.72, s * 0.25), P(-0.30, 0.44, s * 0.21), 0.07, 4), W));
  }
  return merge(parts);
}
/* ---------------- police car ---------------- */
let policeTex = null;
export function makePolice() {
  const g = carGeometry('police'), grp = new THREE.Group();
  const paint = new THREE.Mesh(g.paintGeo, paintMat(0x0d0e11)); paint.castShadow = true;
  const det = new THREE.Mesh(g.detailGeo, MAT.carDetail);
  if (!policeTex) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f4f4f2'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#0d0e11'; x.font = '900 104px "Arial Black","Barlow Condensed",Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLICE', 256, 70, 480); policeTex = new THREE.CanvasTexture(c); policeTex.colorSpace = THREE.SRGBColorSpace; policeTex.anisotropy = 4; }
  const dm = new THREE.MeshStandardMaterial({ map: policeTex, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const sd of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.31), dm); d.rotation.y = sd * Math.PI / 2; d.position.set(sd * (g.halfW + 0.022), 0.78, 0.12); grp.add(d); }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.36), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.4, metalness: 0.5 })); bar.position.set(0, g.height + 0.05, 0.2); grp.add(bar);
  const mk = (hex, x) => { const m = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.17, 0.32, 2, 0.06), new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0, transparent: true, opacity: 0.92, roughness: 0.2 })); m.position.set(x, g.height + 0.16, 0.2); grp.add(m); return m; };
  const red = mk(0xff1a1a, -0.3), blue = mk(0x2a5cff, 0.3);
  grp.add(paint, det);
  return { grp, red, blue, halfLen: g.halfLen, halfW: g.halfW, top: g.height + 0.16 };
}
/* ---------------- pedestrians / dogs ---------------- */
let pedGeo = null;
export function makePed(tint, hat) {
  if (!pedGeo) {
    ROUND = true; HI = 1.5; const SK = 0xd9a47c;
    const body = [G(taper([0, 0.94, 0], [0, 1.36, 0], 0.15, 0.175, 9).scale(1.22, 1, 0.82), 0xffffff), G(limb([-0.17, 1.4, 0], [0.17, 1.4, 0], 0.085, 7), 0xffffff), G(box(0.34, 0.1, 0.22, [0, 0.93, 0]), 0x2a3140),
      G(taper([0, 1.44, 0], [0, 1.56, -0.01], 0.055, 0.05, 7), SK), G(sph(0.118, [0, 1.67, 0], [0.95, 1.1, 1], 10), SK), G(sph(0.124, [0, 1.71, 0.025], [0.98, 0.9, 0.98], 9), 0x1b1512), G(sph(0.02, [0, 1.66, -0.118], [1, 1, 1], 5), 0xc48f68),
      G(sph(0.014, [0.042, 1.69, -0.105], [1, 1, 0.6], 5), 0x1a1210), G(sph(0.014, [-0.042, 1.69, -0.105], [1, 1, 0.6], 5), 0x1a1210)];
    for (const sd of [-1, 1]) body.push(G(taper([sd * 0.235, 1.39, 0], [sd * 0.262, 1.14, 0.01], 0.062, 0.052, 7), 0xffffff), G(taper([sd * 0.262, 1.14, 0.01], [sd * 0.27, 0.9, -0.02], 0.045, 0.036, 7), SK), G(sph(0.045, [sd * 0.272, 0.85, -0.03], [0.8, 1.2, 1], 6), SK));
    pedGeo = { body: merge(body), leg: merge([G(taper([0, 0, 0], [0, -0.42, -0.01], 0.085, 0.062, 8), 0x2a3140), G(taper([0, -0.42, -0.01], [0, -0.8, 0.01], 0.058, 0.045, 8), 0x2a3140), G(box(0.1, 0.08, 0.25, [0, -0.865, -0.045]), 0x151515)]), hat: G(new THREE.ConeGeometry(0.34, 0.2, 16).translate(0, 1.86, 0), 0xe6d7a8) };
    ROUND = false; HI = 1;
  }
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, color: tint });
  const body = new THREE.Mesh(pedGeo.body, mat); body.castShadow = true; grp.add(body);
  const legs = [-1, 1].map((s) => { const l = new THREE.Mesh(pedGeo.leg, MAT.prop); l.position.set(s * 0.1, 0.9, 0); l.castShadow = true; grp.add(l); return l; });
  if (hat) grp.add(new THREE.Mesh(pedGeo.hat, MAT.prop));
  return { grp, legs, body };
}
let dogGeo = null;
export function makeDog(tint) {
  if (!dogGeo) {
    dogGeo = {
      body: merge([G(limb([0, 0.42, 0.28], [0, 0.45, -0.25], 0.13, 6), 0xffffff), G(sph(0.12, [0, 0.58, -0.42], [0.9, 0.9, 1.25], 6), 0xffffff), G(box(0.07, 0.07, 0.14, [0, 0.54, -0.56]), 0x222222),
        G(box(0.04, 0.1, 0.07, [0.07, 0.7, -0.38]), 0x8a6a4a), G(box(0.04, 0.1, 0.07, [-0.07, 0.7, -0.38]), 0x8a6a4a), G(limb([0, 0.5, 0.36], [0, 0.72, 0.5], 0.03, 4), 0xffffff)]),
      legs: merge([G(box(0.06, 0.34, 0.06, [0.09, -0.17, 0]), 0xeeeeee), G(box(0.06, 0.34, 0.06, [-0.09, -0.17, 0]), 0xeeeeee)]),
    };
  }
  const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, color: tint });
  const body = new THREE.Mesh(dogGeo.body, mat); body.castShadow = true; grp.add(body);
  const legs = [-0.22, 0.24].map((z) => { const l = new THREE.Mesh(dogGeo.legs, mat); l.position.set(0, 0.36, z); grp.add(l); return l; });
  return { grp, legs };
}
/* ---------------- road works kit ---------------- */
export function coneGeo() {
  return merge([G(new THREE.ConeGeometry(0.17, 0.62, 8).translate(0, 0.33, 0), 0xf26a1b), G(new THREE.CylinderGeometry(0.105, 0.135, 0.12, 8).translate(0, 0.34, 0), 0xf4f4f0), G(box(0.4, 0.03, 0.4, [0, 0.015, 0]), 0x1a1a1a)]);
}
// 2.2 m red/white barrier, long axis X
export function barrierGeo() {
  const parts = [];
  for (let i = 0; i < 6; i++) { parts.push(G(box(0.37, 0.22, 0.04, [-0.925 + i * 0.37, 0.9, 0]), i % 2 ? 0xf4f4f0 : 0xc8201a)); parts.push(G(box(0.37, 0.16, 0.04, [-0.925 + i * 0.37, 0.5, 0]), i % 2 ? 0xc8201a : 0xf4f4f0)); }
  for (const x of [-0.95, 0.95]) { parts.push(G(box(0.06, 1.05, 0.06, [x, 0.52, 0]), 0x6a6f75)); parts.push(G(box(0.1, 0.05, 0.6, [x, 0.03, 0]), 0x6a6f75)); }
  return merge(parts);
}
export function dirtGeo() {
  const g = new THREE.IcosahedronGeometry(1, 1), pa = g.attributes.position;
  for (let k = 0; k < pa.count; k++) { const h = Math.sin(pa.getX(k) * 31.7 + pa.getZ(k) * 17.3 + pa.getY(k) * 9.1) * 43758.5, j = 0.8 + 0.35 * (h - Math.floor(h)); pa.setXYZ(k, pa.getX(k) * j, Math.max(0, pa.getY(k)) * 0.55 * j, pa.getZ(k) * j); }
  g.computeVertexNormals();
  return G(g, 0x7a5a3c);
}
// road roller ("xe lu"), forward -Z
export function rollerGeo() {
  const Y = 0xe2a81c;
  return merge([
    G(cylX(0.62, 1.7, [0, 0.62, -1.25], 14), 0x55585c), G(cylX(0.55, 0.5, [0.62, 0.55, 1.1], 12), 0x121213), G(cylX(0.55, 0.5, [-0.62, 0.55, 1.1], 12), 0x121213),
    G(box(1.5, 0.7, 2.2, [0, 1.25, 0.35]), Y), G(box(1.9, 0.14, 0.5, [0, 1.25, -1.25]), Y), G(box(0.12, 0.5, 0.12, [0.85, 0.95, -1.25]), Y), G(box(0.12, 0.5, 0.12, [-0.85, 0.95, -1.25]), Y),
    G(box(1.3, 0.06, 1.4, [0, 2.75, 0.5]), Y), ...[[0.6, -0.15], [-0.6, -0.15], [0.6, 1.15], [-0.6, 1.15]].map(([x, z]) => G(box(0.07, 1.15, 0.07, [x, 2.17, z]), 0x2a2a2c)),
    G(box(0.6, 0.5, 0.5, [0, 1.85, 0.75]), 0x1c1c1e), G(box(1.52, 0.12, 2.22, [0, 0.95, 0.35]), 0x1c1c1e), G(box(0.22, 0.16, 0.22, [0, 2.86, 0.5]), 0xffb000),
  ]);
}
// maintenance truck ("xe sửa đường") with arrow board, forward -Z
export function workTruckGeo() {
  const Y = 0xe2a81c;
  const parts = [G(ext([[1.2, 0.5], [1.2, 2.2], [2.5, 2.2], [3.0, 1.4], [3.0, 0.5]], 2.1, 0.04), Y), G(box(2.12, 0.6, 0.8, P(1.9, 1.8)), GLASS), G(box(1.8, 0.75, 0.05, P(2.82, 1.78), 0, 0.5), GLASS),
    G(box(2.2, 0.16, 4.3, [0, 0.95, 0.95]), 0x3a3d41), G(box(2.2, 0.5, 0.08, [0, 1.25, 3.08]), Y), G(box(0.08, 0.5, 4.2, [1.08, 1.25, 0.95]), Y), G(box(0.08, 0.5, 4.2, [-1.08, 1.25, 0.95]), Y),
    G(box(1.9, 1.3, 0.1, [0, 2.6, 2.9]), 0x1a1a1c), G(box(0.1, 1.2, 0.1, [0.7, 1.7, 2.9]), 0x3a3d41), G(box(0.1, 1.2, 0.1, [-0.7, 1.7, 2.9]), 0x3a3d41), G(box(0.24, 0.16, 0.24, P(1.9, 2.3)), 0xffb000),
    G(box(2.0, 0.3, 5.8, [0, 0.6, 0.1]), 0x151517)];
  for (let i = 0; i < 5; i++) parts.push(G(box(0.16, 0.16, 0.03, [-0.5 + i * 0.25, 2.6 + (i < 3 ? (i - 0) * 0.2 - 0.2 : (4 - i) * 0.2 - 0.2), 2.96]), 0xffb000));
  for (const z of [-2.0, 1.6]) for (const sgn of [-1, 1]) { parts.push(G(cylX(0.45, 0.3, [sgn * 0.92, 0.45, z], 12), 0x0e0e0f)); }
  return merge(parts);
}
export function workSignGeo() {
  const tri = new THREE.CylinderGeometry(0.5, 0.5, 0.03, 3); tri.rotateX(Math.PI / 2); tri.translate(0, 1.25, 0.03);
  const tri2 = new THREE.CylinderGeometry(0.36, 0.36, 0.035, 3); tri2.rotateX(Math.PI / 2); tri2.translate(0, 1.25, 0.035);
  return merge([G(tri, 0xc8201a), G(tri2, 0xf2c230), G(box(0.05, 1.0, 0.05, [0, 0.5, 0]), 0x6a6f75), G(box(0.5, 0.04, 0.5, [0, 0.02, 0]), 0x6a6f75), G(box(0.06, 0.2, 0.01, [0, 1.25, 0.06]), 0x18181a)]);
}

/* ---------------- rider on foot ---------------- */
export function makeRunner(c) {
  // One jointed figure in racing leathers: every limb overlaps its neighbour at the joint so the silhouette reads as a single body.
  const grp = new THREE.Group(), tilt = new THREE.Group(); grp.add(tilt); ROUND = true; HI = 1.8;
  const DK = 0x121214, mesh = (geo, mat = MAT.matte) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; };
  const body = merge([
    G(limb([-0.085, 0.9, 0], [0.085, 0.9, 0], 0.115, 8), c.suit), // pelvis
    G(limb([0, 0.92, 0.005], [0, 1.2, 0.01], 0.15, 10), c.suit), // waist
    G(limb([0, 1.16, 0.005], [0, 1.37, 0.015], 0.172, 10), c.suit2), // chest
    G(limb([-0.165, 1.385, 0.01], [0.165, 1.385, 0.01], 0.1, 8), c.suit2), // shoulder line
    G(sph(0.13, [0, 1.3, 0.13], [1.05, 1.5, 0.62], 8), c.hump), // aero hump
    G(box(0.2, 0.05, 0.3, [0, 1.02, 0.0]), DK), // belt
    G(limb([0, 1.42, 0], [0, 1.56, -0.005], 0.07, 8), DK), // neck
  ]);
  const head = merge([
    G(sph(0.155, [0, 1.69, 0], [0.98, 1.04, 1.16], 14), c.helmet),
    G(sph(0.13, [0, 1.7, -0.075], [0.98, 0.5, 0.92], 12), 0x0b1218), // visor
    G(box(0.2, 0.07, 0.1, [0, 1.6, -0.12]), c.helmet), // chin bar
    G(box(0.05, 0.04, 0.2, [0, 1.845, 0.03]), c.suit2), // crest stripe
  ]);
  const torso = new THREE.Group(); torso.add(mesh(body), mesh(head, MAT.gloss)); tilt.add(torso);
  const thighG = merge([G(limb([0, 0.02, 0], [0, -0.43, 0], 0.095, 8), c.suit), G(sph(0.1, [0, -0.43, -0.02], [1, 1, 1.1], 7), c.suit2)]);
  const shinG = merge([G(limb([0, 0, 0], [0, -0.36, 0.01], 0.075, 8), c.suit), G(limb([0, -0.24, 0.01], [0, -0.42, 0.01], 0.082, 8), DK), G(box(0.12, 0.085, 0.28, [0, -0.445, -0.06]), DK)]);
  const upperG = merge([G(sph(0.092, [0, 0, 0], [1, 1, 1], 8), c.suit2), G(limb([0, 0, 0], [0, -0.28, 0], 0.066, 8), c.suit)]);
  const foreG = merge([G(limb([0, 0, 0], [0, -0.24, 0], 0.056, 8), c.suit), G(sph(0.066, [0, 0, 0], [1, 1, 1], 6), c.suit2), G(sph(0.066, [0, -0.29, 0], [0.9, 1.15, 1], 7), DK)]);
  const legs = [-1, 1].map((sd) => { const hip = new THREE.Group(), knee = new THREE.Group(); hip.position.set(sd * 0.1, 0.9, 0); knee.position.set(0, -0.43, 0); hip.add(mesh(thighG), knee); knee.add(mesh(shinG)); tilt.add(hip); return { hip, knee }; });
  const arms = [-1, 1].map((sd) => { const sh = new THREE.Group(), el = new THREE.Group(); sh.position.set(sd * 0.235, 1.385, 0.01); sh.rotation.z = sd * 0.1; el.position.set(0, -0.28, 0); sh.add(mesh(upperG), el); el.add(mesh(foreG)); torso.add(sh); return { sh, el }; });
  ROUND = false; HI = 1;
  return { grp, tilt, torso, legs, arms };
}

/* ---------- countryside vegetation ---------- */
export function palmGeo(lite = false) {
  const parts = [], H = 7.2, seg = 4;
  for (let i = 0; i < seg; i++) { const y0 = i * H / seg, x0 = Math.sin(i / seg * 1.2) * 0.9, x1 = Math.sin((i + 1) / seg * 1.2) * 0.9; parts.push(G(limb([x0, y0, 0], [x1, y0 + H / seg, 0], 0.17 - i * 0.02, 6), i % 2 ? 0x7a6448 : 0x6b573f)); }
  const top = [Math.sin(1.2) * 0.9, H, 0], n = lite ? 6 : 9;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, droop = 0.35 + (i % 3) * 0.12, L = 3.2 + (i % 2) * 0.5;
    const g = new THREE.PlaneGeometry(L, 0.95, 3, 1), pa = g.attributes.position;
    for (let k = 0; k < pa.count; k++) { const t = (pa.getX(k) + L / 2) / L; pa.setXYZ(k, t * L, -t * t * L * droop + Math.abs(pa.getY(k)) * -0.35 * (1 - t * 0.5), pa.getY(k) * (1 - t * 0.75)); }
    g.computeVertexNormals(); g.rotateY(a); g.translate(top[0], top[1] + 0.1, top[2]);
    parts.push(G(g, [0x3f8a3a, 0x4c9a40, 0x357a34][i % 3]));
  }
  parts.push(G(new THREE.SphereGeometry(0.32, 6, 5).translate(top[0], top[1] - 0.15, 0), 0x5a4a30));
  const out = merge(parts); return out;
}
export function pineGeo(lite = false) {
  const parts = [G(new THREE.CylinderGeometry(0.12, 0.2, 2.2, 6).translate(0, 1.1, 0), 0x4f3d2c)];
  const tiers = lite ? 3 : 4;
  for (let i = 0; i < tiers; i++) parts.push(G(new THREE.ConeGeometry(1.9 - i * 0.4, 2.6, 7).translate(0, 2.6 + i * 1.45, 0), [0x2f5f3a, 0x2a5534, 0x356b40, 0x3b7446][i]));
  return merge(parts);
}
export function rockGeo() {
  const g = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), pa = g.attributes.position;
  for (let i = 0; i < pa.count; i++) { const k = 0.8 + (Math.sin(pa.getX(i) * 12.9 + pa.getY(i) * 78.2 + pa.getZ(i) * 37.7) * 0.5 + 0.5) * 0.4; pa.setXYZ(i, pa.getX(i) * k, Math.max(-0.2, pa.getY(i) * k * 0.7), pa.getZ(i) * k); }
  g.computeVertexNormals(); return G(g, 0x8a857a);
}

/* ---------- cow (rural maps): rounded barrel body, neck, muzzle, horns, tapered legs ---------- */
let cowGeo = null;
export function makeCow(tint = 0xffffff) {
  if (!cowGeo) {
    ROUND = true; HI = 1.3;
    const B = 0xb98a5a, D = 0x5a3f2a, H = 0x2a2018, C = 0xefe6d6, parts = [
      G(sph(0.4, [0, 1.05, 0.05], [0.98, 0.95, 1.75], 12), B), G(sph(0.33, [0, 1.16, -0.5], [0.95, 1, 1], 10), B), G(sph(0.36, [0, 1.08, 0.62], [0.98, 0.98, 0.9], 10), B), // barrel, withers, rump
      G(sph(0.2, [0.18, 1.2, 0.2], [1, 0.5, 1.5], 8), D), G(sph(0.18, [-0.2, 1.02, -0.2], [0.6, 1.1, 1.3], 8), C), G(sph(0.17, [0.22, 0.98, 0.6], [0.5, 1.1, 1.1], 8), C), // coat patches
      G(taper([0, 1.14, -0.72], [0, 1.2, -1.08], 0.22, 0.16, 10), B), // neck
      G(taper([0, 1.2, -1.1], [0, 1.02, -1.42], 0.165, 0.11, 10), B), G(sph(0.1, [0, 0.99, -1.46], [1.15, 0.85, 0.9], 8), 0xd8b8a8), // head, muzzle
      G(sph(0.018, [0.045, 1.0, -1.545], [1, 1, 1], 5), H), G(sph(0.018, [-0.045, 1.0, -1.545], [1, 1, 1], 5), H), G(sph(0.028, [0.125, 1.2, -1.2], [0.6, 1, 1], 6), H), G(sph(0.028, [-0.125, 1.2, -1.2], [0.6, 1, 1], 6), H), // nostrils, eyes
      G(sph(0.07, [0.2, 1.24, -1.06], [1.5, 0.45, 0.9], 6), B), G(sph(0.07, [-0.2, 1.24, -1.06], [1.5, 0.45, 0.9], 6), B), // ears
      G(sph(0.14, [0, 0.72, 0.34], [1.1, 0.75, 1.1], 8), 0xe8b8b0), G(taper([0, 1.2, 0.92], [0, 0.6, 1.02], 0.03, 0.018, 5), D), G(sph(0.05, [0, 0.54, 1.03], [1, 1.6, 1], 6), H), // udder, tail, tuft
    ];
    for (const sd of [-1, 1]) parts.push(G(taper([sd * 0.11, 1.3, -1.1], [sd * 0.24, 1.38, -1.12], 0.035, 0.026, 6), 0xe9e2d0), G(taper([sd * 0.24, 1.38, -1.12], [sd * 0.27, 1.5, -1.16], 0.026, 0.008, 6), 0xe9e2d0)); // curved horns
    for (const [x, z, front] of [[0.2, -0.5, 1], [-0.2, -0.5, 1], [0.21, 0.58, 0], [-0.21, 0.58, 0]]) {
      parts.push(G(taper([x, 0.95, z], [x, 0.5, z + (front ? 0.02 : 0.08)], front ? 0.12 : 0.14, 0.07, 8), B), G(taper([x, 0.5, z + (front ? 0.02 : 0.08)], [x, 0.1, z + (front ? 0 : 0.02)], 0.062, 0.05, 8), B), G(sph(0.07, [x, 0.06, z - 0.01], [1, 0.85, 1.2], 7), H));
    }
    cowGeo = merge(parts); ROUND = false; HI = 1;
  }
  const grp = new THREE.Group(), m = new THREE.Mesh(cowGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, color: tint })); m.castShadow = true; grp.add(m);
  return { grp };
}

/* ---------- everyday two-wheelers: ride-hail scooters, delivery riders, kids on bicycles (forward = -Z) ---------- */
// Invented service marks (not real brands): one cell per service in a 4-cell atlas.
let logoTex = null;
export function logoAtlas() {
  if (logoTex) return logoTex;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d');
  const cell = (i, bg, name, draw) => { x.save(); x.translate(i * 256, 0); x.fillStyle = bg; x.beginPath(); x.roundRect(6, 6, 244, 244, 40); x.fill(); x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = 16; x.lineCap = 'round'; x.lineJoin = 'round'; draw(); x.font = '800 58px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; x.textAlign = 'center'; x.fillText(name, 128, 226); x.restore(); };
  cell(0, '#16a34a', 'VIVU', () => { x.beginPath(); x.moveTo(66, 58); x.lineTo(116, 104); x.lineTo(66, 150); x.moveTo(130, 58); x.lineTo(180, 104); x.lineTo(130, 150); x.stroke(); });
  cell(1, '#0fa3ab', 'SÓNG', () => { x.beginPath(); for (let k = 0; k < 2; k++) { x.moveTo(48, 78 + k * 48); x.bezierCurveTo(88, 38 + k * 48, 108, 118 + k * 48, 128, 78 + k * 48); x.bezierCurveTo(148, 38 + k * 48, 168, 118 + k * 48, 208, 78 + k * 48); } x.stroke(); });
  cell(2, '#f05a28', 'GIAO LẸ', () => { x.strokeRect(64, 62, 96, 86); x.beginPath(); x.moveTo(64, 92); x.lineTo(160, 92); x.moveTo(176, 105); x.lineTo(214, 105); x.moveTo(198, 86); x.lineTo(216, 105); x.lineTo(198, 124); x.stroke(); });
  cell(3, '#d92f2f', 'CƠM NÓNG', () => { x.beginPath(); x.arc(128, 108, 62, 0, Math.PI); x.closePath(); x.fill(); x.beginPath(); for (const dx of [-28, 0, 28]) { x.moveTo(128 + dx, 92); x.bezierCurveTo(112 + dx, 76, 144 + dx, 62, 128 + dx, 44); } x.lineWidth = 9; x.stroke(); });
  logoTex = new THREE.CanvasTexture(c); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 4; return logoTex;
}
const moverCache = {}, logoCache = {};
// Quads carrying the service mark: on the rider's back or the cargo box, and on the tail of the scooter.
export function moverLogoGeo(kind) {
  if (logoCache[kind] !== undefined) return logoCache[kind];
  const cellI = kind.startsWith('hailA') ? 0 : kind.startsWith('hailB') ? 1 : kind === 'ship' ? 2 : kind === 'food' ? 3 : -1;
  if (cellI < 0) return (logoCache[kind] = null);
  const quads = kind === 'ship' ? [[0, 1.08, 0.892, 0.4], [0.292, 1.08, 0.62, 0.36, 1], [-0.292, 1.08, 0.62, 0.36, -1]] : kind === 'food' ? [[0, 1.06, 0.872, 0.4], [0.262, 1.06, 0.6, 0.36, 1], [-0.262, 1.06, 0.6, 0.36, -1]] : kind.endsWith('2') ? [[0, 0.6, 0.955, 0.17]] : [[0, 1.1, 0.365, 0.2], [0, 0.6, 0.955, 0.17]];
  const gs = quads.map(([px, py, pz, sz, side]) => { const g = new THREE.PlaneGeometry(sz, sz); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (cellI + uv.getX(i)) / 4); if (side) g.rotateY(side * Math.PI / 2); g.translate(px, py, pz); return g; });
  return (logoCache[kind] = mergeGeometries(gs, false));
}
export function moverGeo(kind) {
  if (moverCache[kind]) return moverCache[kind];
  ROUND = true; HI = 1;
  const parts = [], SK = 0xd9a47e, DK = 0x1a1a1d, CH = 0xb9bec4;
  const wheel = (z, r, w = 0.055) => { const t = new THREE.TorusGeometry(r - w, w, 8, 18); t.rotateY(Math.PI / 2); t.translate(0, r, z); parts.push(G(t, 0x0c0c0d)); parts.push(G(cylX(r - w * 1.5, 0.05, [0, r, z], 12), 0x8f9399)); parts.push(G(cylX(0.04, 0.12, [0, r, z], 8), 0x3a3a3e)); };
  const arcP = (cu, cv, r0, r1, a0, a1, n = 8) => { const o = [], i2 = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cu + Math.cos(a) * r1, cv + Math.sin(a) * r1]); i2.unshift([cu + Math.cos(a) * r0, cv + Math.sin(a) * r0]); } return [...o, ...i2]; };
  // seated figure with tapered limbs; z is where the hips sit, hands/feet are given as [|x|, y, z]
  const person = (z, hipY, jacket, helmet, legs, k, hands, feet, opts = {}) => {
    const sh = [0, hipY + 0.5 * k, z - 0.09 * k], hd = [0, hipY + 0.74 * k, z - 0.12 * k];
    parts.push(G(taper([0, hipY, z], [0, sh[1] - 0.06 * k, sh[2]], 0.145 * k, 0.165 * k, 10).scale(1.2, 1, 1).translate(0, 0, 0), jacket)); // torso, wider than deep
    parts.push(G(limb([-0.16 * k, sh[1], sh[2]], [0.16 * k, sh[1], sh[2]], 0.085 * k, 8), jacket)); // shoulders
    parts.push(G(sph(0.16 * k, [0, hipY - 0.02, z], [1.25, 0.8, 1.15], 8), legs));
    parts.push(G(taper([0, sh[1] + 0.03 * k, sh[2]], [0, hd[1] - 0.1 * k, hd[2]], 0.055 * k, 0.05 * k, 7), SK)); // neck
    if (helmet != null) { // open-face helmet with a clear visor, chin strap, face showing
      parts.push(G(sph(0.118 * k, [0, hd[1] - 0.012 * k, hd[2] - 0.012 * k], [0.94, 1.02, 1], 10), SK));
      parts.push(G(new THREE.SphereGeometry(0.142 * k, Math.round(12 * HI), Math.round(8 * HI), 0, Math.PI * 2, 0, Math.PI * 0.56).translate(hd[0], hd[1], hd[2] + 0.012 * k), helmet));
      parts.push(G(box(0.2 * k, 0.03 * k, 0.1 * k, [0, hd[1] + 0.035 * k, hd[2] - 0.135 * k], 0, 0.25), DK)); parts.push(G(box(0.035 * k, 0.012 * k, 0.012 * k, [0.04 * k, hd[1], hd[2] - 0.125 * k]), DK)); parts.push(G(box(0.035 * k, 0.012 * k, 0.012 * k, [-0.04 * k, hd[1], hd[2] - 0.125 * k]), DK));
    } else { parts.push(G(sph(0.112 * k, hd, [0.95, 1.08, 1], 10), SK)); parts.push(G(sph(0.118 * k, [0, hd[1] + 0.035 * k, hd[2] + 0.022 * k], [1, 0.85, 1], 9), 0x1c1512)); parts.push(G(sph(0.014 * k, [0.04 * k, hd[1] + 0.01, hd[2] - 0.1 * k], [1, 1, 0.6], 5), DK)); parts.push(G(sph(0.014 * k, [-0.04 * k, hd[1] + 0.01, hd[2] - 0.1 * k], [1, 1, 0.6], 5), DK)); }
    for (const sd of [-1, 1]) {
      const H = [sd * hands[0], hands[1], hands[2]], F = [sd * feet[0], feet[1], feet[2]], S = [sd * 0.215 * k, sh[1] - 0.01, sh[2]];
      const E = [(S[0] + H[0]) / 2 + sd * 0.045, (S[1] + H[1]) / 2 - 0.07 * k, (S[2] + H[2]) / 2 + 0.05 * k], kn = [sd * 0.17 * k, hipY + 0.03 * k, (z + F[2]) / 2 - 0.2 * k];
      parts.push(G(taper(S, E, 0.062 * k, 0.05 * k, 7), jacket)); parts.push(G(taper(E, H, 0.046 * k, 0.038 * k, 7), opts.sleeve ? jacket : SK)); parts.push(G(sph(0.045 * k, H, [1, 0.9, 1.15], 6), opts.glove || SK));
      parts.push(G(taper([sd * 0.1 * k, hipY, z], kn, 0.09 * k, 0.066 * k, 8), legs)); parts.push(G(taper(kn, [F[0], F[1] + 0.05 * k, F[2]], 0.06 * k, 0.046 * k, 8), legs)); parts.push(G(box(0.095 * k, 0.075 * k, 0.24 * k, [F[0], F[1], F[2] - 0.05 * k]), opts.shoe || DK));
    }
  };
  if (kind === 'kid') {
    // child on a bicycle: white school shirt, red neckerchief, backpack
    wheel(-0.5, 0.3, 0.022); wheel(0.48, 0.3, 0.022);
    const fr = 0xd23a3a, tube = (a, b, r = 0.02, c = fr) => parts.push(G(limb(a, b, r, 6), c));
    tube([0, 0.3, 0.48], [0, 0.72, 0.16]); tube([0, 0.72, 0.16], [0, 0.78, -0.34]); tube([0, 0.3, 0.0], [0, 0.78, -0.34]); tube([0, 0.3, 0.0], [0, 0.72, 0.16]); tube([0, 0.3, 0.48], [0, 0.3, 0.0], 0.016);
    tube([0, 0.3, -0.5], [0, 0.92, -0.35], 0.018, CH); tube([-0.23, 0.92, -0.35], [0.23, 0.92, -0.35], 0.016, DK); tube([0, 0.72, 0.16], [0, 0.8, 0.18], 0.016, CH);
    parts.push(G(box(0.13, 0.05, 0.24, [0, 0.82, 0.2]), DK)); parts.push(G(cylX(0.09, 0.012, [0.06, 0.3, 0.0], 12), CH)); parts.push(G(box(0.26, 0.16, 0.2, [0, 0.82, -0.52]), 0x8a6a3a)); // saddle, chainring, basket
    parts.push(G(ext(arcP(-0.48, 0.3, 0.315, 0.33, 20, 150, 6), 0.03, 0.004), CH)); // rear mudguard
    person(0.2, 0.86, 0xf6f6f2, null, 0x23408a, 0.72, [0.22, 0.92, -0.35], [0.09, 0.32, 0.04], { shoe: 0xf2f2ee });
    parts.push(G(sph(0.06, [0, 1.19, 0.1], [1.5, 0.5, 1], 6), 0xd92222)); parts.push(G(box(0.25, 0.3, 0.13, [0, 1.07, 0.34]), 0x2f6fd0)); parts.push(G(box(0.2, 0.1, 0.03, [0, 1.02, 0.41]), 0x23408a));
  } else {
    wheel(-0.62, 0.24); wheel(0.6, 0.24);
    const body = { hailA: 0x2f3136, hailA2: 0xe4e4e0, hailB: 0x15b8c0, hailB2: 0x15b8c0, ship: 0x2a2c30, food: 0xc22a2a }[kind] || 0x2f3136;
    parts.push(G(ext([[0.46, 0.28], [0.60, 0.52], [0.585, 0.90], [0.50, 1.0], [0.40, 0.97], [0.42, 0.50], [0.34, 0.28]], 0.2, 0.06), body)); // curved leg shield
    parts.push(G(ext([[0.42, 0.24], [0.42, 0.33], [-0.12, 0.33], [-0.12, 0.24]], 0.185, 0.03), 0x1c1c1f)); // footboard
    parts.push(G(ext([[-0.10, 0.30], [-0.05, 0.62], [-0.2, 0.74], [-0.78, 0.73], [-0.94, 0.62], [-0.88, 0.42], [-0.5, 0.30]], 0.19, 0.075), body)); // rear body
    parts.push(G(ext([[-0.08, 0.735], [-0.14, 0.805], [-0.72, 0.805], [-0.82, 0.745]], 0.165, 0.04), 0x16161a)); // seat
    parts.push(G(ext(arcP(0.62, 0.24, 0.262, 0.29, 15, 165, 7), 0.075, 0.012), body)); parts.push(G(ext(arcP(-0.60, 0.24, 0.262, 0.285, 40, 150, 6), 0.08, 0.008), 0x1c1c1f)); // fenders
    parts.push(G(sph(0.1, [0, 0.78, -0.6], [1.2, 0.8, 0.5], 9), 0xfbf6e0)); parts.push(G(sph(0.13, [0, 1.0, -0.47], [1.45, 0.7, 1], 9), body)); // headlight, bar cowl
    parts.push(G(limb([0, 0.3, -0.62], [0, 0.96, -0.47], 0.03, 7), CH)); parts.push(G(limb([-0.28, 1.02, -0.44], [0.28, 1.02, -0.44], 0.018, 6), DK));
    for (const sd of [-1, 1]) { parts.push(G(limb([sd * 0.2, 1.04, -0.45], [sd * 0.27, 1.2, -0.44], 0.008, 4), DK)); parts.push(G(sph(0.045, [sd * 0.28, 1.22, -0.44], [1.3, 0.9, 0.3], 7), DK)); parts.push(G(sph(0.03, [sd * 0.15, 0.6, 0.93], [1.3, 0.8, 0.5], 6), 0xe8891c)); }
    parts.push(G(box(0.16, 0.07, 0.04, [0, 0.67, 0.93]), 0xc0201a)); parts.push(G(box(0.2, 0.11, 0.012, [0, 0.47, 0.95], 0, -0.2), 0xf2f2ee)); // tail light, plate
    parts.push(G(limb([0.17, 0.33, 0.1], [0.185, 0.36, 0.52], 0.022, 6), CH)); parts.push(G(limb([0.185, 0.37, 0.5], [0.19, 0.42, 0.9], 0.05, 9), CH)); parts.push(G(sph(0.03, [0.19, 0.425, 0.95], [1, 1, 1], 6), 0x050505)); // exhaust
    const pair = kind.endsWith('2'), cargo = kind === 'ship' || kind === 'food';
    const jacket = kind.startsWith('hailA') ? 0x16a34a : kind.startsWith('hailB') ? 0x0fa3ab : kind === 'ship' ? 0xf05a28 : 0xd92f2f;
    person(pair || cargo ? 0.1 : 0.2, 0.82, jacket, jacket, 0x23252b, 1, [0.26, 1.02, -0.44], [0.13, 0.37, -0.12], { sleeve: true, glove: DK });
    if (pair) person(0.5, 0.84, kind === 'hailA2' ? 0xe9d9c8 : 0x7a4fa0, jacket, 0x2c3e66, 0.95, [0.17, 1.0, 0.16], [0.21, 0.44, 0.36], { shoe: 0xf2f2ee });
    if (kind === 'ship') { parts.push(G(box(0.58, 0.52, 0.52, [0, 1.08, 0.62]), 0xf05a28)); parts.push(G(box(0.6, 0.05, 0.54, [0, 1.33, 0.62]), 0x2a2c30)); parts.push(G(box(0.44, 0.3, 0.4, [0, 1.52, 0.62]), 0xc79a5e)); parts.push(G(box(0.46, 0.03, 0.06, [0, 1.52, 0.62]), 0x8a6a3a)); parts.push(G(box(0.44, 0.26, 0.16, [0, 0.52, -0.2]), 0xc79a5e)); }
    if (kind === 'food') { parts.push(G(box(0.52, 0.52, 0.52, [0, 1.06, 0.6]), 0xd92f2f)); parts.push(G(box(0.54, 0.07, 0.54, [0, 1.31, 0.6]), 0x1c1c1f)); parts.push(G(limb([-0.2, 1.36, 0.6], [0.2, 1.36, 0.6], 0.012, 4), 0xb9bec4)); }
  }
  ROUND = false; HI = 1;
  return (moverCache[kind] = merge(parts));
}

/* ---------- more countryside greenery ---------- */
export function bambooGeo() {
  const parts = [];
  for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.25 + (i % 3) * 0.22, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6 + (i % 4) * 1.1, lx = x + Math.cos(a) * 0.9, lz = z + Math.sin(a) * 0.9; parts.push(G(limb([x, 0, z], [lx, h, lz], 0.055, 5), i % 2 ? 0x8aa646 : 0x7a983c)); parts.push(G(sph(0.75, [lx, h - 0.4, lz], [1, 0.55, 1], 6), [0x6f9a3a, 0x7fae42, 0x5c8f3c][i % 3])); parts.push(G(sph(0.5, [x + (lx - x) * 0.6, h * 0.62, z + (lz - z) * 0.6], [1, 0.5, 1], 5), 0x79a53e)); }
  return merge(parts);
}
export function bananaGeo() {
  const parts = [G(limb([0, 0, 0], [0.1, 2.1, 0], 0.16, 7), 0x8a9a4a)];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, L = 2.2, g = new THREE.PlaneGeometry(L, 0.75, 4, 1), pa = g.attributes.position; for (let k = 0; k < pa.count; k++) { const t = (pa.getX(k) + L / 2) / L; pa.setXYZ(k, t * L, 0.9 * t - t * t * 1.7 + Math.abs(pa.getY(k)) * -0.25, pa.getY(k) * (1 - t * 0.5)); } g.computeVertexNormals(); g.rotateY(a); g.translate(0.1, 2.0, 0); parts.push(G(g, [0x4f9a3c, 0x5fae46, 0x3f8a36][i % 3])); }
  return merge(parts);
}
export function tallTreeGeo() {
  const parts = [G(limb([0, 0, 0], [0.2, 9.5, 0.1], 0.16, 6), 0xb8b0a0)];
  for (const [x, y, z, r] of [[0.2, 9.8, 0.1, 1.5], [0.9, 8.6, 0.3, 1.1], [-0.6, 8.9, -0.4, 1.2], [0.1, 11, 0, 1.0], [0.3, 7.4, -0.5, 0.8]]) parts.push(G(sph(r, [x, y, z], [1, 0.8, 1], 6), [0x5b8f4a, 0x6a9a52, 0x4f8544][Math.round(r * 3) % 3]));
  return merge(parts);
}
export function bushGeo() { return merge([G(sph(0.8, [0, 0.5, 0], [1.2, 0.75, 1], 6), 0x4f8a3c), G(sph(0.6, [0.7, 0.4, 0.2], [1, 0.75, 1], 6), 0x5f9a44), G(sph(0.55, [-0.6, 0.38, -0.3], [1, 0.7, 1], 6), 0x457a36), G(sph(0.12, [0.3, 0.95, 0.2], [1, 1, 1], 4), 0xf2d24a), G(sph(0.1, [-0.2, 0.9, -0.1], [1, 1, 1], 4), 0xe85a8a)]); }
export function hayGeo() { return merge([G(new THREE.ConeGeometry(1.5, 2.4, 9).translate(0, 1.2, 0), 0xd9b85a), G(sph(1.5, [0, 0.5, 0], [1, 0.45, 1], 8), 0xcaa64e), G(limb([0, 2.2, 0], [0, 3.0, 0], 0.05, 4), 0x6b573f)]); }
/* ---------- the woman by the road at night ---------- */
export function makeGhost() {
  ROUND = true; HI = 1.3; const W = 0xf2f5ff, K = 0x08080a;
  const g = merge([G(new THREE.ConeGeometry(0.42, 1.25, 12, 1, true).translate(0, 0.62, 0), W), G(taper([0, 1.15, 0], [0, 1.5, 0], 0.17, 0.15, 8).scale(1.15, 1, 0.8), W), G(sph(0.115, [0, 1.68, 0], [0.95, 1.1, 1], 9), 0xe9edf5),
    G(sph(0.135, [0, 1.7, 0.03], [1, 1, 1], 9), K), G(taper([0, 1.72, -0.07], [0, 1.2, -0.11], 0.11, 0.06, 7).scale(1.25, 1, 1), K), G(taper([0, 1.7, 0.08], [0, 0.95, 0.12], 0.13, 0.07, 7).scale(1.3, 1, 1), K), // hair falling over the face and down the back
    G(taper([-0.2, 1.46, 0], [-0.24, 0.9, -0.02], 0.045, 0.03, 6), W), G(taper([0.2, 1.46, 0], [0.24, 0.9, -0.02], 0.045, 0.03, 6), W)]);
  ROUND = false; HI = 1;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xaec4ff, emissiveIntensity: 0.55, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; return m;
}
