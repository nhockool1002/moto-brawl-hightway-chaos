// Static street world: road, sidewalks, shophouses, street furniture, sky, lighting.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as T from './track.js';
import * as TX from './textures.js';
import * as M from './models.js';
import { makeCrowd } from './crowd.js';
import { TREE_META, TREE_IMG } from './treeimg.js';

const RH = T.ROAD_HALF, SW = T.SIDEWALK;
export const THEMES = {
  noon: { sun: [0.58, 0.6, 0.44], sunCol: 0xfff0d6, sunInt: 2.7, hemi: [0xcfe2ff, 0x9a917f, 1.25], fog: [0xc4d3de, 150, 1100], env: 1.0, exposure: 1.0,
    sky: [[0, '#1f5db4'], [0.28, '#3f86d6'], [0.43, '#6fabe4'], [0.495, '#b4d2ec']], glow: '255,246,220', glowA: 1, cloud: '255,255,255', cloudA: 1, haze: '214,228,238' },
  sunset: { sun: [0.78, 0.27, 0.36], sunCol: 0xffb777, sunInt: 2.5, hemi: [0xf5cfc0, 0x6f6258, 0.95], fog: [0xe6bfa2, 120, 950], env: 0.9, exposure: 1.03,
    sky: [[0, '#27418f'], [0.25, '#5b6cb8'], [0.40, '#d98f8a'], [0.47, '#f7b77a'], [0.495, '#ffd9a0']], glow: '255,214,150', glowA: 1, cloud: '255,196,170', cloudA: 1.2, haze: '250,205,160' },
  overcast: { sun: [0.35, 0.8, 0.3], sunCol: 0xf2f4f8, sunInt: 1.5, hemi: [0xe4ecf4, 0x8f8f8c, 1.9], fog: [0xb8c1c8, 90, 760], env: 1.1, exposure: 1.0,
    sky: [[0, '#8794a3'], [0.3, '#a3aeb9'], [0.45, '#bfc8cf'], [0.495, '#cdd4d8']], glow: '240,242,246', glowA: 0.55, cloud: '226,230,236', cloudA: 1.6, haze: '200,208,214' },
};
THEMES.night = { sun: [-0.42, 0.7, 0.32], sunCol: 0x8fa8ff, sunInt: 0.8, hemi: [0x6272a8, 0x2c2c34, 0.95], fog: [0x141a28, 70, 620], env: 0.3, exposure: 1.02, night: true, stars: true,
  sky: [[0, '#05070f'], [0.3, '#0a1022'], [0.45, '#16203a'], [0.495, '#2a3350']], ground: ['#15171c', '#0b0c0f'], glow: '225,232,255', glowA: 0.8, glowR: 150, cloud: '70,80,110', cloudA: 0.5, haze: '70,80,120' };
THEMES.dawn = { sun: [0.82, 0.2, -0.3], sunCol: 0xffd2b0, sunInt: 2.4, hemi: [0xd9d4e8, 0x7d7a80, 1.25], fog: [0xd8cfd8, 80, 820], env: 0.85, exposure: 1.06,
  sky: [[0, '#3d5a9c'], [0.26, '#7f95c8'], [0.41, '#e3b9c2'], [0.47, '#f9d2b0'], [0.495, '#fde6cc']], glow: '255,226,190', glowA: 0.9, cloud: '255,222,214', cloudA: 1.1, haze: '238,218,214' };
/* the desert map's own late afternoon: the sun sits higher than at sunset so the cliffs do not throw the whole road into shadow, and the sky gives more fill light */
THEMES.canyon = { ...THEMES.sunset, sun: [0.6, 0.55, 0.4], sunInt: 2.7, hemi: [0xf8dcc8, 0x9a7460, 1.55], env: 1.05 };
THEMES.neon = { ...THEMES.night, sunCol: 0xc09cff, hemi: [0x8a6cd8, 0x2a2238, 1.05], fog: [0x1c1230, 70, 640], sky: [[0, '#07040f'], [0.3, '#150a2a'], [0.45, '#3a1650'], [0.495, '#7a2a6a']], glow: '255,170,240', cloud: '110,70,140', haze: '150,70,150' };
const CACHE = {};
const cached = (k, fn) => (CACHE[k] ??= fn());

// Snow lying on the ground: one shared amount, mixed into the surface colour of the materials that opt in.
export const SNOW = { value: 0 }, CROWD = { value: 0 };
function snowy(mat, k) {
  mat.onBeforeCompile = (sh) => { sh.uniforms.uSnow = SNOW; sh.fragmentShader = 'uniform float uSnow;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.99), uSnow * ' + k.toFixed(2) + ');'); };
  mat.customProgramCacheKey = () => 'snow' + k; return mat;
}
const br0 = (map) => [0xc8322b, 0x2f6fb5, 0xe8e6e0, 0xd98a1f][(map.id || 'a').length % 4]; // bridge steel colour, varied by map
export function buildWorld(scene, renderer, mobile, map) {
  const rnd = TX.mulberry(map.seed);
  const th = THEMES[map.theme] || THEMES.noon, night = !!th.night;
  const SUN_DIR = new THREE.Vector3(...th.sun).normalize();
  const root = new THREE.Group(); scene.add(root);
  const R = (a, b) => a + rnd() * (b - a);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const aniso = Math.min(mobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy());
  const f = T.makeFrame();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler();
  const Y = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  /* ---------- biomes: city, rural, pass (mountain), coast; a map may chain several along its length ---------- */
  const SEGS = map._segs || (Array.isArray(map.biome) ? map.biome : [[0, map.biome || 'city']]);
  const bio = (s) => { const t = (((s % T.LENGTH) + T.LENGTH) % T.LENGTH) / T.LENGTH; let b = SEGS[0][1]; for (const [a, n] of SEGS) if (t >= a) b = n; return b; };
  const isCity = (s) => bio(s) === 'city';
  const isBr = (s) => bio(s) === 'bridge';
  const anyCity = SEGS.some((g) => g[1] === 'city'), cityShare = SEGS.reduce((a, g, i) => a + (g[1] === 'city' ? (i + 1 < SEGS.length ? SEGS[i + 1][0] : 1) - g[0] : 0), 0);
  const EDGE = RH + SW;
  const coarse = []; for (let s = 0; s < T.LENGTH; s += 30) { T.frame(s, f); coarse.push([f.pos.x, f.pos.z, f.right.x, f.right.z, s]); }
  const near = (x, z, c0 = -1) => { let bd = 1e18, bi = 0; const a0 = T.OPEN && c0 >= 0 ? Math.max(0, c0 - 70) : 0, a1 = T.OPEN && c0 >= 0 ? Math.min(coarse.length, c0 + 70) : coarse.length; for (let i = a0; i < a1; i++) { const dx = coarse[i][0] - x, dz = coarse[i][1] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } } return [Math.sqrt(bd), coarse[bi]]; };
  // How far a lateral line from the road stays "ours" before another part of the circuit is closer.
  const reach = (s, side, want, step = 14) => { T.frame(s, f); const px = f.pos.x, pz = f.pos.z, rx = f.right.x * side, rz = f.right.z * side; let ok = step; for (let lat = step; lat <= want + 0.01; lat += step) { if (near(px + rx * lat, pz + rz * lat, Math.round((((s % T.LENGTH) + T.LENGTH) % T.LENGTH) / 30))[0] < lat - 4) break; ok = lat; } return Math.min(ok, want); };
  let outSum = 0; for (let i = 0; i < 8; i++) outSum += reach(i * T.LENGTH / 8, 1, 700, 50) - reach(i * T.LENGTH / 8, -1, 700, 50);
  const OUT = outSum >= 0 ? 1 : -1; // outer side of the circuit: sea on the coast, valley on the pass

  /* ---------- sky + image-based light ---------- */
  const skyOf = (name) => cached('sky:' + name, () => { const t0 = THEMES[name], d = new THREE.Vector3(...t0.sun).normalize(), theta = Math.acos(d.y), phi = Math.atan2(d.z, -d.x); return TX.skyTexture([((phi / (Math.PI * 2)) % 1 + 1) % 1, 1 - theta / Math.PI], t0); });
  const skyTex = skyOf(map.theme);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  const envOf = (name) => cached('env:' + name, () => {
    const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(sky.geometry, new THREE.MeshBasicMaterial({ map: skyOf(name), side: THREE.BackSide, fog: false })));
    const pm = new THREE.PMREMGenerator(renderer); const t = pm.fromScene(envScene, 0.02).texture; pm.dispose(); return t;
  });
  scene.environment = envOf(map.theme);
  // second dome used to cross-fade the sky when the time of day moves on
  const skyB = new THREE.Mesh(sky.geometry, new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 })); skyB.frustumCulled = false; skyB.renderOrder = -9.6; skyB.visible = false; root.add(skyB);
  const nightMats = [], nightObjs = [];
  scene.environmentIntensity = th.env;
  root.add(sky);
  const FOG_FAR = Math.min(th.fog[2], mobile ? 520 : 780);
  scene.fog = new THREE.Fog(th.fog[0], Math.min(th.fog[1], FOG_FAR * 0.3), FOG_FAR);
  const hemi = new THREE.HemisphereLight(...th.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(th.sunCol, th.sunInt);
  sun.castShadow = true;
  const SM = mobile ? 1024 : 2048, SR = mobile ? 55 : 80;
  sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -SR, right: SR, top: SR, bottom: -SR, near: 10, far: 420 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
  root.add(sun, sun.target);

  /* ---------- cross streets ---------- */
  const crosses = [];
  for (let s = 110; s < T.LENGTH - 70 && crosses.length < Math.max(6, T.LENGTH / 320); s += 10) {
    if (crosses.length && s - crosses[crosses.length - 1].s < 165) continue;
    let straight = true;
    for (let d = -32; d <= 32; d += 4) if (Math.abs(T.frame(s + d, f).k) > 1e-4) straight = false;
    if (!straight || !isCity(s) || !isCity(s - 60) || !isCity(s + 60)) continue;
    T.frame(s, f);
    const sides = [];
    for (const side of [1, -1]) {
      let ok = true;
      for (const lat of [25, 45, 70, 95, 115]) if (T.distToTrack(f.pos.x + f.right.x * side * lat, f.pos.z + f.right.z * side * lat) < lat - 0.6) ok = false;
      if (ok) sides.push(side);
    }
    if (sides.length) crosses.push({ s, sides });
  }
  const inGap = (s, side, half = 6) => crosses.some((c) => c.sides.includes(side) && Math.abs(s - c.s) < half);

  /* ---------- ribbons ---------- */
  function ribbon(latA, latB, yA, yB, uA, uB, vScale, skip) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= T.N; i++) {
      T.frame(i * T.DS, f);
      pos.push(f.pos.x + f.right.x * latA, f.pos.y + yA, f.pos.z + f.right.z * latA, f.pos.x + f.right.x * latB, f.pos.y + yB, f.pos.z + f.right.z * latB);
      uv.push(uA, i * T.DS * vScale, uB, i * T.DS * vScale);
    }
    for (let i = 0; i < T.N; i++) {
      if ((skip && skip((i + 0.5) * T.DS)) || (T.OPEN && i >= T.N - 1)) continue;
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const roadTex = cached('road', () => TX.roadTexture(aniso));
  const roadMat = snowy(new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.88, metalness: 0.0 }), 0.42);
  const vRoad = Math.round(T.LENGTH / 24) / T.LENGTH;
  const road = new THREE.Mesh(ribbon(-RH, RH, 0, 0, 0, 1, vRoad), roadMat);
  road.receiveShadow = true; root.add(road);

  const swTex = cached('sw', () => TX.sidewalkTexture(aniso));
  const swMat = new THREE.MeshStandardMaterial({ map: swTex, roughness: 0.92, side: THREE.DoubleSide }); snowy(swMat, 0.7);
  const vSw = Math.round(T.LENGTH / 3.8) / T.LENGTH;
  const swGeos = [];
  for (const side of [1, -1]) {
    const skip = (s) => inGap(s, side, 5.4) || !isCity(s);
    if (side === 1) { swGeos.push(ribbon(RH, RH + SW, T.CURB_H, T.CURB_H, 0, 1, vSw, skip), ribbon(RH, RH, 0, T.CURB_H, 0.0, 0.05, vSw, skip)); }
    else { swGeos.push(ribbon(-RH - SW, -RH, T.CURB_H, T.CURB_H, 1, 0, vSw, skip), ribbon(-RH, -RH, T.CURB_H, 0, 0.05, 0.0, vSw, skip)); }
  }
  const sidewalks = new THREE.Mesh(mergeGeometries(swGeos), swMat);
  sidewalks.receiveShadow = true; root.add(sidewalks);

  const natural = cityShare < 0.5;
  const gTex = map.desert ? cached('g:sand', () => TX.landTexture('sand', aniso)) : natural ? cached('g:grass', () => TX.landTexture('grass', aniso)) : cached('ground', () => TX.groundTexture(aniso)); const GS = Math.max(T.BOUNDS.x1 - T.BOUNDS.x0, T.BOUNDS.z1 - T.BOUNDS.z0) + 2600; gTex.repeat.set(GS / (natural ? 22 : 7.2), GS / (natural ? 22 : 7.2));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS), snowy(new THREE.MeshStandardMaterial({ map: gTex, color: map.desert ? 0xf2c494 : 0xffffff, roughness: 0.95 }), 0.92));
  ground.rotation.x = -Math.PI / 2; ground.position.set(T.BOUNDS.cx, -0.03, T.BOUNDS.cz); ground.receiveShadow = true; root.add(ground);

  /* ---------- natural terrain strips ---------- */
  const land = (kind, tile) => { if (map.desert) kind = kind === 'scrub' || kind === 'grass' ? 'sand' : kind; const t = cached('land:' + kind, () => TX.landTexture(kind, aniso)); t.repeat.set(1 / tile, 1 / tile); return snowy(new THREE.MeshStandardMaterial({ map: t, color: map.desert ? (kind === 'rock' ? 0xffa27a : 0xffd8ae) : 0xffffff, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 0.9); };
  // lats/ys: cross-section measured from the pavement edge; beyond the first column the section is squeezed to fit `reach`.
  function terrain(name, side, lats, ys, mat, step = 14, shadow = true) {
    const STEP = 12, n = Math.ceil(T.LENGTH / STEP), C = lats.length, want = lats[C - 1], rs = [], pos = [], uv = [], idx = [];
    let any = false; for (let i = 0; i < n; i++) if (bio((i + 0.5) * STEP) === name) { any = true; break; }
    if (!any) return () => 0;
    for (let i = 0; i <= n; i++) rs.push(bio(i * STEP) === name || bio((i - 1) * STEP) === name || bio((i + 1) * STEP) === name ? reach(i * STEP, side, want, step) : want);
    const kAt = (i) => { const r = Math.min(rs[(i - 1 + n) % n], rs[i % n], rs[(i + 1) % n]); return Math.max(0.02, Math.min(1, (r - lats[0]) / (want - lats[0]))); };
    for (let i = 0; i <= n; i++) {
      const k = kAt(i); T.frame(i * STEP, f);
      for (let j = 0; j < C; j++) { const lat = (EDGE + lats[0] + (lats[j] - lats[0]) * k) * side, y = ys[0] + (ys[j] - ys[0]) * k; pos.push(f.pos.x + f.right.x * lat, f.pos.y + y, f.pos.z + f.right.z * lat); uv.push(lat, i * STEP); }
    }
    for (let i = 0; i < n; i++) { if (bio((i + 0.5) * STEP) !== name || (T.OPEN && i >= n - 2)) continue; for (let j = 0; j < C - 1; j++) { const a = i * C + j, b2 = a + 1, c = a + C, d = c + 1; if (side > 0) idx.push(a, c, b2, b2, c, d); else idx.push(a, b2, c, b2, d, c); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = shadow; m.frustumCulled = false; root.add(m);
    return (s2, lat) => { const i = Math.round((((s2 % T.LENGTH) + T.LENGTH) % T.LENGTH) / STEP), k = kAt(i), d = lats[0] + (lats[C - 1] - lats[0]) * k; let t = Math.max(0, Math.min(1, (lat - lats[0]) / Math.max(1e-3, d - lats[0]))) * (lats[C - 1] - lats[0]) + lats[0]; for (let j = 0; j < C - 1; j++) if (t <= lats[j + 1]) return ys[0] + (ys[j] + (ys[j + 1] - ys[j]) * (t - lats[j]) / (lats[j + 1] - lats[j]) - ys[0]) * k; return ys[0] + (ys[C - 1] - ys[0]) * k; };
  }
  let water = null;
  const hCliff = terrain('pass', -OUT, [0.6, 3, 9, 24, 52, 110], [0.02, 1.2, 9, 30, 58, 96], land('rock', 26));
  const hValley = terrain('pass', OUT, [1.2, 40, 320], [0.02, 0.02, 26], land('scrub', 30), 40);
  terrain('rural', 1, [1.2, 320], [0.02, 0.02], land(map.wild ? 'grass' : 'paddy', 90), 40); terrain('rural', -1, [1.2, 320], [0.02, 0.02], land(map.wild ? 'grass' : 'paddy', 90), 40);
  terrain('coast', -OUT, [1.2, 60, 320], [0.02, 0.02, 14], land('grass', 24), 40);
  terrain('coast', OUT, [1.2, 22], [0.05, 0.03], land('sand', 18));
  if (SEGS.some((g) => g[1] === 'coast')) {
    const wn = cached('waterN', () => TX.waterNormalTexture()); wn.repeat.set(1 / 26, 1 / 26);
    const wm = new THREE.MeshStandardMaterial({ color: night ? 0x0b2536 : th === THEMES.sunset || th === THEMES.dawn ? 0x2f6f8f : 0x1f7f9c, roughness: 0.12, metalness: 0.25, normalMap: wn, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    terrain('coast', OUT, [22, 1500], [0.025, 0.025], wm, 50, false); water = wn;
    terrain('coast', OUT, [20.5, 23.5], [0.034, 0.034], new THREE.MeshStandardMaterial({ color: 0xf4fbff, roughness: 0.6, transparent: true, opacity: 0.75, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 14, false);
  }
  { // soft shoulder where there is no pavement, and crash barriers on the pass and along the sea
    const vm = land('dirt', 9); const geos = [];
    for (const side of [1, -1]) geos.push(side > 0 ? ribbon(RH, EDGE + 1.4, 0.035, 0.035, 0, 1, 1 / 9, (s) => isCity(s) || isBr(s)) : ribbon(-EDGE - 1.4, -RH, 0.035, 0.035, 1, 0, 1 / 9, (s) => isCity(s) || isBr(s)));
    const vg = mergeGeometries(geos); if (vg.index.count) { vm.map = cached('land:dirt2', () => TX.landTexture('dirt', aniso)); const m = new THREE.Mesh(vg, vm); m.receiveShadow = true; root.add(m); }
    const rail = [];
    for (const side of [1, -1]) { const need = (s) => { const b = bio(s); return !(b === 'pass' || b === 'bridge' || (b === 'coast' && side === OUT)); }; const lat = side * (RH + 0.7); rail.push(ribbon(lat, lat, 0.46, 0.8, 0, 1, 0.25, need), ribbon(lat, lat, 0.0, 0.46, 0, 0.1, 0.25, (s) => need(s) || Math.floor(s / 2) % 2 === 0)); }
    const rg = mergeGeometries(rail); if (rg.index.count) { const m = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.35, metalness: 0.8, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; root.add(m); }
  }

  /* ---------- bridges: a river laid across the land, the deck humped over it, piers below; the long one is cable-stayed, the short one has steel arches ---------- */
  if (T.BRIDGES.length) {
    const conc = [], steel = [], WK = 1.9, v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), nb = (s) => !isBr(s);
    for (const sd of [1, -1]) { const a = sd * RH, b = sd * (RH + WK); conc.push(ribbon(Math.min(a, b), Math.max(a, b), 0.14, 0.14, 0, 1, 0.2, nb), ribbon(a, a, 0, 0.14, 0, 0.1, 0.2, nb), ribbon(b, b, 0.14, -1.5, 0, 1, 0.2, nb), ribbon(b - sd * 0.25, b - sd * 0.25, 0.14, 0.62, 0, 1, 0.2, nb), ribbon(b, b, 0.62, 0.14, 0, 1, 0.2, nb), ribbon(Math.min(b, b - sd * 0.25), Math.max(b, b - sd * 0.25), 0.62, 0.62, 0, 1, 0.2, nb)); }
    conc.push(ribbon(-RH - WK, RH + WK, -1.5, -1.5, 0, 1, 0.2, nb));
    const pt = (s, lat, y, out) => { T.frame(s, f); return out.set(f.pos.x + f.right.x * lat, y, f.pos.z + f.right.z * lat); };
    const beam = (list, A, B, th) => { const d = new THREE.Vector3().subVectors(B, A), L = d.length(); if (L < 0.01) return; const g = new THREE.BoxGeometry(th, L, th); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, d.normalize())); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); list.push(g); };
    const wpos = [], wuv = [], widx = [], bpos = [], bidx = [];
    for (const br of T.BRIDGES) { const L = br.s1 - br.s0, mid = (br.s0 + br.s1) / 2, y0 = Math.min(T.frame(br.s0, f).pos.y, T.frame(br.s1, f).pos.y), yw = y0 + 0.07;
      // the river: as wide as the span, running out to each side until it would meet another part of the road
      const a = br.s0 + L * (br.big ? 0.1 : 0.14), b = br.s1 - L * (br.big ? 0.1 : 0.14), n = Math.max(2, Math.round((b - a) / 12)); let rL = 280, rR = 280;
      for (let i = 0; i <= n; i++) { const sx = a + (b - a) * i / n; rR = Math.min(rR, reach(sx, 1, 700, 20) - 40); rL = Math.min(rL, reach(sx, -1, 700, 20) - 40); } rL = Math.max(30, rL); rR = Math.max(30, rR);
      const o = wpos.length / 3; for (let i = 0; i <= n; i++) { const sx = a + (b - a) * i / n; pt(sx, -rL, yw, v1); pt(sx, rR, yw, v2); wpos.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z); wuv.push(-rL, sx, rR, sx); if (i < n) { const q = o + i * 2; widx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
      for (const [sa, sb] of [[a - 5, a], [b + 5, b]]) { const q = bpos.length / 3; pt(sa, -rL - 5, yw - 0.02, v1); bpos.push(v1.x, v1.y, v1.z); pt(sa, rR + 5, yw - 0.02, v1); bpos.push(v1.x, v1.y, v1.z); pt(sb, -rL - 5, yw - 0.02, v1); bpos.push(v1.x, v1.y, v1.z); pt(sb, rR + 5, yw - 0.02, v1); bpos.push(v1.x, v1.y, v1.z); bidx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      // piers
      const np = br.big ? 6 : 2; for (let i = 0; i < np; i++) { const sx = a + (b - a) * (i + 0.5) / np; T.frame(sx, f); const top = f.pos.y - 1.5, h = top - yw + 1; if (h < 0.6) continue; const g = new THREE.BoxGeometry(2 * RH + 1.2, h, 2.2); g.rotateY(-f.h); g.translate(f.pos.x, top - h / 2, f.pos.z); conc.push(g); }
      if (br.big) { // two H-towers with fans of stays to both edges of the deck
        for (const tf of [0.3, 0.7]) { const sx = br.s0 + L * tf; T.frame(sx, f); const dk = f.pos.y, top = dk + 30;
          for (const sd of [1, -1]) { beam(conc, pt(sx, sd * (RH + WK + 0.9), yw - 1, new THREE.Vector3()), pt(sx, sd * (RH + WK + 0.9), top, new THREE.Vector3()), 2.0);
            for (let j = 1; j <= 7; j++) for (const dir of [1, -1]) { const sj = sx + dir * j * L * 0.027; if (sj < br.s0 + 6 || sj > br.s1 - 6) continue; const d = T.frame(sj, f).pos.y; beam(steel, pt(sx, sd * (RH + WK + 0.9), top - 1.5 - (7 - j) * 1.6, new THREE.Vector3()), pt(sj, sd * (RH + WK - 0.1), d + 0.6, new THREE.Vector3()), 0.16); } }
          beam(conc, pt(sx, -(RH + WK + 0.9), top - 1, new THREE.Vector3()), pt(sx, RH + WK + 0.9, top - 1, new THREE.Vector3()), 1.6); beam(conc, pt(sx, -(RH + WK + 0.9), dk + 13, new THREE.Vector3()), pt(sx, RH + WK + 0.9, dk + 13, new THREE.Vector3()), 1.3); }
      } else { // a steel arch along each parapet with hangers
        const K = 14; for (const sd of [1, -1]) { let prev = null; for (let i = 0; i <= K; i++) { const t = i / K, sx = br.s0 + L * (0.1 + 0.8 * t), d = T.frame(sx, f).pos.y, P = pt(sx, sd * (RH + WK - 0.12), d + 0.62 + 5.2 * Math.sin(Math.PI * t), new THREE.Vector3()); if (prev) beam(steel, prev, P, 0.34); if (i > 0 && i < K) beam(steel, P, pt(sx, sd * (RH + WK - 0.12), d + 0.62, new THREE.Vector3()), 0.14); prev = P; } }
        for (const t of [0.35, 0.5, 0.65]) { const sx = br.s0 + L * (0.1 + 0.8 * t), d = T.frame(sx, f).pos.y, y = d + 0.62 + 5.2 * Math.sin(Math.PI * t); beam(steel, pt(sx, -(RH + WK - 0.12), y, new THREE.Vector3()), pt(sx, RH + WK - 0.12, y, new THREE.Vector3()), 0.22); } }
    }
    const cm = new THREE.Mesh(mergeGeometries(conc.map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); q.computeVertexNormals(); return q; })), new THREE.MeshStandardMaterial({ color: 0xb9b6ad, roughness: 0.9, side: THREE.DoubleSide })); cm.name = 'brC'; cm.castShadow = true; cm.receiveShadow = true; cm.frustumCulled = false; root.add(cm);
    if (steel.length) { const sm = new THREE.Mesh(mergeGeometries(steel.map((g) => { const q = g.toNonIndexed(); q.deleteAttribute('uv'); return q; })), new THREE.MeshStandardMaterial({ color: br0(map), roughness: 0.45, metalness: 0.5 })); sm.name = 'brS'; sm.castShadow = true; sm.frustumCulled = false; root.add(sm); }
    const wn = cached('waterN', () => TX.waterNormalTexture()); wn.repeat.set(1 / 26, 1 / 26); if (!water) water = wn;
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wpos, 3)); wg.setAttribute('uv', new THREE.Float32BufferAttribute(wuv, 2)); wg.setIndex(widx); wg.computeVertexNormals();
    const wmesh = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: night ? 0x0b2536 : 0x2d7f8f, roughness: 0.14, metalness: 0.25, normalMap: wn, normalScale: new THREE.Vector2(0.5, 0.5), envMapIntensity: 1.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); wmesh.name = 'brW'; wmesh.frustumCulled = false; wmesh.receiveShadow = true; root.add(wmesh);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3)); bg.setIndex(bidx); { const nn = new Float32Array(bpos.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; bg.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); } const bm = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0xc9b98f, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); bm.name = 'brB'; bm.frustumCulled = false; bm.receiveShadow = true; root.add(bm);
  }
  /* ---------- buildings ---------- */
  const TINTS = ['#f4e3a6', '#d4e8d6', '#d3e0f0', '#f0d6d0', '#f2efe6', '#e9dcc0', '#dcd9d2', '#f3cfa8', '#cfe3e6', '#e8e2a8', '#f6f3ec', '#e5d0b8'];
  const BASE = cached('variants', () => {
    const r2 = TX.mulberry(99), list = [];
    for (let i = 0; i < 20; i++) { const floors = [2, 3, 3, 4, 4, 5][i % 6]; list.push({ kind: 'shop', floors, w: 4.6 + r2() * 1.6, d: 12 + r2() * 4, h: floors * 3.4 + 0.81, tex: TX.shophouseTexture(i + 1, floors, aniso) }); }
    for (let i = 0; i < 4; i++) { const floors = 7 + Math.floor(r2() * 6); list.push({ kind: 'mid', floors, w: 15 + r2() * 5, d: 16, h: floors * 3.3 + 2.6, tex: TX.midriseTexture(i + 1, floors, aniso) }); }
    return list;
  });
  const variants = BASE.filter((b, i) => !mobile || (b.kind === 'shop' ? i < 10 : i < 22)).map((b) => ({ ...b, mats: [], cols: [] }));
  const shops = variants.filter((b) => b.kind === 'shop'), mids = variants.filter((b) => b.kind === 'mid');
  const shell = { mats: [], cols: [] }, awn = { mats: [], cols: [] }, balc = { mats: [], cols: [] }, acs = { mats: [], cols: [] }, blades = { mats: [], cols: [] }, tanks = { mats: [], cols: [] };
  const obbs = [];
  const push = (bucket, mat, c) => { bucket.mats.push(mat.clone()); bucket.cols.push(c); };
  const compose = (base, tx, ty, tz, sx, sy, sz, rx = 0) => {
    e.set(rx, 0, 0); q.setFromEuler(e); v.set(tx, ty, tz); sc.set(sx, sy, sz);
    return new THREE.Matrix4().compose(v, q, sc).premultiply(base);
  };
  function corners(cx, cz, yaw, w, d, shrink = 0.08) {
    const c = Math.cos(yaw), s = Math.sin(yaw), hw = w / 2 - shrink, hd = d / 2 - shrink, out = [];
    for (const [lx, lz] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) out.push([cx + lx * c + lz * s, cz - lx * s + lz * c]);
    return out;
  }
  function overlap(A, B) {
    for (const P of [A, B]) for (let i = 0; i < 2; i++) {
      const ax = P[i + 1][0] - P[i][0], az = P[i + 1][1] - P[i][1];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const p of A) { const t = p[0] * ax + p[1] * az; a0 = Math.min(a0, t); a1 = Math.max(a1, t); }
      for (const p of B) { const t = p[0] * ax + p[1] * az; b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
      if (a1 <= b0 || b1 <= a0) return false;
    }
    return true;
  }
  function place(vr, cx, cz, nx, nz) {
    const yaw = Math.atan2(nx, nz), { w, d, h } = vr;
    const cs = corners(cx, cz, yaw, w, d);
    for (const p of [...cs, [cx, cz], [cx + nx * d / 2, cz + nz * d / 2]]) if (T.distToTrack(p[0], p[1]) < RH + SW - 0.15) return false;
    const rad = Math.hypot(w, d) / 2;
    for (const o of obbs) { if (Math.hypot(o.cx - cx, o.cz - cz) > rad + o.rad) continue; if (overlap(cs, o.cs)) return false; }
    obbs.push({ cx, cz, rad, cs });
    const base = new THREE.Matrix4().compose(v.set(cx, 0, cz), q.setFromAxisAngle(Y, yaw), sc.set(1, 1, 1));
    const tint = new THREE.Color(vr.kind === 'shop' ? pick(TINTS) : pick(['#f2f2ee', '#e4e6e8', '#efe9dc', '#dfe6ea']));
    push(shell, compose(base, 0, h / 2, 0, w, h, d), tint.clone().multiplyScalar(0.9));
    push(vr, compose(base, 0, h / 2, d / 2 + 0.03, w, h, 1), tint);
    if (vr.kind === 'shop') {
      const balcony1 = rnd() < 0.45;
      for (let k = 1; k < vr.floors; k++) {
        if ((k === 1 ? balcony1 : rnd() < 0.5)) push(balc, compose(base, 0, 3.4 * k, d / 2, w - 0.3, 1, 1), tint.clone().multiplyScalar(0.95));
        if (rnd() < 0.4) push(acs, compose(base, (rnd() - 0.5) * (w - 1.4), 3.4 * k + 0.5 + rnd() * 0.4, d / 2 + 0.2, 1, 1, 1), col.set(0xffffff).clone());
      }
      if (!balcony1 && rnd() < 0.8) push(awn, compose(base, 0, 3.2, d / 2 + 0.8, w - 0.2, 0.06, 1.7, 0.2), new THREE.Color(pick([0xa82a22, 0x1f5fa8, 0x2f7d4f, 0xe2ddd0, 0xd09a1a, 0x6f757c, 0xc8551c])));
      if (rnd() < 0.4) push(blades, compose(base, (rnd() < 0.5 ? -1 : 1) * (w / 2 - 0.1), 5.2 + rnd() * 2.2, d / 2 + 0.45, 1, 0.8 + rnd() * 0.5, 1), new THREE.Color(pick([0xc0221c, 0x1657a8, 0xf2c230, 0x0b6b3a, 0xf4f1e8, 0xd9581c])));
      if (rnd() < 0.45) push(tanks, compose(base, (rnd() - 0.5) * (w - 1.8), h, -rnd() * d * 0.3, 0.9, 0.9 + rnd() * 0.3, 0.9), new THREE.Color(1, 1, 1));
      if (rnd() < 0.45) push(shell, compose(base, (rnd() - 0.5) * 1, h + 1.2, -d * 0.22, w * 0.7, 2.4, d * 0.32), tint.clone().multiplyScalar(0.82));
    } else {
      push(shell, compose(base, 0, h + 1.3, -1, w * 0.5, 2.6, d * 0.4), tint.clone().multiplyScalar(0.75));
      push(awn, compose(base, 0, 3.5, d / 2 + 1.3, w * 0.45, 0.18, 2.6), new THREE.Color(0x8d9399));
    }
    return true;
  }
  const stopS = (map.stops || []).map((st) => st[0] * T.LENGTH);
  // side-street blocks first, so the main rows wrap around them
  const stubs = [];
  for (const c of crosses) for (const side of c.sides) {
    T.frame(c.s, f);
    const px = f.pos.x, pz = f.pos.z, rx = f.right.x * side, rz = f.right.z * side, fx = f.fwd.x, fz = f.fwd.z;
    stubs.push({ px, pz, rx, rz, fx, fz });
    for (const dir of [1, -1]) {
      let lat = RH + SW + 17;
      while (lat < RH + SW + 100) {
        const vr = rnd() < (map.mid ?? 0.1) * 2 ? pick(mids) : pick(shops);
        const off = 4.2 + 1.7 + vr.d / 2;
        place(vr, px + rx * (lat + vr.w / 2) + fx * dir * off, pz + rz * (lat + vr.w / 2) + fz * dir * off, -fx * dir, -fz * dir);
        lat += vr.w + 0.02;
      }
    }
    const cap = pick(mids);
    place(cap, px + rx * (RH + SW + 104 + cap.d / 2), pz + rz * (RH + SW + 104 + cap.d / 2), -rx, -rz);
  }
  for (const side of [1, -1]) {
    let s = 1 + rnd() * 3, guard = 0;
    while (s < T.LENGTH - 4 && guard++ < 4000) {
      const gap = crosses.find((c) => c.sides.includes(side) && s > c.s - 13 && s < c.s + 6);
      if (gap) { s = gap.s + 6; continue; }
      if (side === 1 && stopS.some((q) => Math.abs(q - s - 3) < 19)) { s += 3; continue; } // keep the lot clear for a fuel station / eatery
      const bz = bio(s);
      if (bz !== 'city') {
        // scattered farmhouses / beach houses set back from the road; nothing on the pass or on the sea side
        if (bz === 'pass' || bz === 'bridge' || isBr(s + 30) || isBr(s - 30) || (bz === 'coast' && side === OUT) || rnd() > (bz === 'rural' ? 0.3 : 0.2)) { s += 26 + rnd() * 30; continue; }
        const hv = shops[Math.floor(rnd() * Math.min(3, shops.length))]; T.frame(s, f);
        const lat2 = side * (EDGE + 5 + rnd() * 14 + hv.d / 2);
        if (Math.abs(f.k) < 0.002) place(hv, f.pos.x + f.right.x * lat2, f.pos.z + f.right.z * lat2, -f.right.x * side, -f.right.z * side);
        s += 30 + rnd() * 50; continue;
      }
      let vr = rnd() < (map.mid ?? 0.1) ? pick(mids) : pick(shops);
      const next = crosses.find((c) => c.sides.includes(side) && c.s - 6 > s && c.s - 6 < s + vr.w);
      if (next) { vr = shops.reduce((a, b) => (Math.abs(b.w - (next.s - 6 - s)) < Math.abs(a.w - (next.s - 6 - s)) ? b : a)); if (vr.w > next.s - 6 - s + 0.4) { s = next.s + 6; continue; } }
      T.frame(s + vr.w / 2, f);
      if (Math.abs(f.k) > 0.012 && f.k * side > 0) { s += 2.5; continue; }
      const lat = side * (RH + SW + 0.25 + vr.d / 2);
      if (place(vr, f.pos.x + f.right.x * lat, f.pos.z + f.right.z * lat, -f.right.x * side, -f.right.z * side)) s += vr.w + (rnd() < 0.06 ? 1.2 : 0.02);
      else s += 1.5;
    }
  }
  // Instances are split into spatial cells so three can frustum-cull them and we can distance-cull beyond the fog.
  const chunks = [];
  function inst(geo, mat, bucket, shadow = true, receive = true, cell = 260, far = 1e9) {
    if (!bucket.mats.length) return null;
    const groups = new Map();
    bucket.mats.forEach((mm, i) => { const k = Math.floor(mm.elements[12] / cell) + ',' + Math.floor(mm.elements[14] / cell); let a = groups.get(k); if (!a) groups.set(k, a = []); a.push(i); });
    for (const idx of groups.values()) {
      const im = new THREE.InstancedMesh(geo, mat, idx.length);
      idx.forEach((i, j) => { im.setMatrixAt(j, bucket.mats[i]); if (bucket.cols[i]) im.setColorAt(j, bucket.cols[i]); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = shadow; im.receiveShadow = receive; im.computeBoundingSphere(); im.userData.far = far;
      root.add(im); chunks.push(im);
    }
    return null;
  }
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.92, map: cached('plaster', () => TX.plasterTexture(aniso)) }), shell, true, true, 320);
  const planeG = new THREE.PlaneGeometry(1, 1);
  for (const vr of variants) inst(planeG, (() => { const mm = new THREE.MeshStandardMaterial({ map: vr.tex, roughness: 0.82, emissive: 0xffe2b0, emissiveMap: vr.tex, emissiveIntensity: night ? 0.3 : 0 }); nightMats.push([mm, 0, 0.3]); return mm; })(), vr, false, true, 1e9);
  inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), awn, !mobile, true, 320, 520);
  inst(M.balconyGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), balc, !mobile, true, 260, 420);
  inst(M.acGeo(), M.MAT.prop, acs, false, true, 260, 300);
  inst(new THREE.BoxGeometry(0.14, 1.9, 0.8), new THREE.MeshStandardMaterial({ roughness: 0.5, emissive: 0x222222 }), blades, false, true, 1e9);
  inst(M.tankGeo(), M.MAT.steel, tanks, false, true, 260, 420);

  // far backdrop: skyline behind city stretches, hills and peaks elsewhere (one merged draw each)
  {
    const geos = [], hills = [];
    let tries = 0;
    const LK = Math.min(3.2, Math.max(1, T.LENGTH / 9000)), WANT = anyCity ? Math.round(110 * LK * Math.max(0.3, cityShare)) : 0, HWANT = SEGS.some((g) => g[1] !== 'city') ? Math.round(150 * LK) : 0;
    while ((geos.length < WANT || hills.length < HWANT) && tries++ < 5000 * LK) {
      const x = T.BOUNDS.x0 - 560 + rnd() * (T.BOUNDS.x1 - T.BOUNDS.x0 + 1120), z = T.BOUNDS.z0 - 560 + rnd() * (T.BOUNDS.z1 - T.BOUNDS.z0 + 1120);
      const [dT, cs] = near(x, z); if (dT < 120 || dT > 600) continue;
      const bz = bio(cs[4]); if (bz === 'bridge') continue;
      if (bz === 'city') {
        if (dT < 150 || dT > 520 || geos.length >= WANT) continue;
        const w = 22 + rnd() * 26, d = 22 + rnd() * 24, h = 45 + rnd() * 120;
        const g = new THREE.BoxGeometry(w, h, d);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 12), uv.getY(i) * (h / 12));
        g.rotateY(rnd() * 0.6); g.translate(x, h / 2, z);
        geos.push(g);
      } else {
        if (hills.length >= HWANT) continue;
        const sd = (x - cs[0]) * cs[2] + (z - cs[1]) * cs[3] >= 0 ? 1 : -1;
        if (bz === 'coast' && sd === OUT) continue;
        const peak = bz === 'pass', r = Math.min(dT - 50, peak ? 120 + rnd() * 200 : 70 + rnd() * 150); if (r < 50) continue;
        const h = peak ? r * (0.7 + rnd() * 0.7) : r * (0.16 + rnd() * 0.22);
        const g = new THREE.ConeGeometry(r, h, 9, 3), pa = g.attributes.position;
        for (let i = 0; i < pa.count; i++) { const yy = pa.getY(i); if (yy < h / 2 - 0.01) { const j = 1 + (rnd() - 0.5) * 0.34; pa.setXYZ(i, pa.getX(i) * j, yy + (rnd() - 0.5) * h * 0.08, pa.getZ(i) * j); } }
        g.rotateY(rnd() * 6.28); g.translate(x, h / 2 - 1.5, z);
        const c1 = new THREE.Color(peak ? 0x6f7466 : 0x5f8a45).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08);
        hills.push(M.G(g.toNonIndexed(), c1.getHex()));
      }
    }
    if (geos.length) {
      const towers = new THREE.Mesh(mergeGeometries(geos), (() => { const mm = new THREE.MeshStandardMaterial({ map: cached('tower', () => TX.towerTexture()), roughness: 0.5, metalness: 0.2, emissive: 0xbfd0ff, emissiveMap: cached('tower', () => TX.towerTexture()), emissiveIntensity: night ? 0.35 : 0 }); nightMats.push([mm, 0, 0.35]); return mm; })());
      root.add(towers);
    }
    if (hills.length) { const hg = mergeGeometries(hills); hg.computeVertexNormals(); root.add(new THREE.Mesh(hg, snowy(new THREE.MeshStandardMaterial({ vertexColors: true, color: map.desert ? 0xffaa7c : 0xffffff, roughness: 1, flatShading: true }), 0.85))); }
  }

  /* ---------- side streets + decals ---------- */
  const quadGeo = (list) => {
    const pos = [], uv = [], idx = [];
    list.forEach((qd, i) => { pos.push(...qd.p); uv.push(0, 0, 1, 0, 1, 1, 0, 1); const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  // quad centred at (s, lat), u across (+right), v along (+fwd)
  const dq = (s, lat, hw, hl, y, flip = false) => {
    T.frame(s, f); y += f.pos.y;
    const k = flip ? -1 : 1, c = [f.pos.x + f.right.x * lat, f.pos.z + f.right.z * lat];
    const pt = (a, b) => [c[0] + f.right.x * a * k + f.fwd.x * b * k, y, c[1] + f.right.z * a * k + f.fwd.z * b * k];
    return { p: [...pt(-hw, -hl), ...pt(hw, -hl), ...pt(hw, hl), ...pt(-hw, hl)] };
  };
  const decalMat = (map) => new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const addDecal = (list, map, order = 1) => { if (!list.length) return; const m = new THREE.Mesh(quadGeo(list), decalMat(map)); m.receiveShadow = true; m.renderOrder = order; root.add(m); };
  {
    const srTex = cached('sroad', () => TX.sideRoadTexture(aniso));
    const pos = [], uv = [], idx = [];
    stubs.forEach((st, i) => {
      const a = RH - 0.02, b = RH + SW + 104, hw = 4.2;
      const P = (lat, along) => [st.px + st.rx * lat + st.fx * along, 0.006, st.pz + st.rz * lat + st.fz * along];
      const pts = [P(a, -hw), P(a, hw), P(b, hw), P(b, -hw)];
      // keep +Y winding regardless of side
      const n = (pts[1][0] - pts[0][0]) * (pts[2][2] - pts[0][2]) - (pts[1][2] - pts[0][2]) * (pts[2][0] - pts[0][0]);
      const ord = n < 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
      const uvs = [[0, 0], [1, 0], [1, 14], [0, 14]], uvo = n < 0 ? uvs : [uvs[0], uvs[3], uvs[2], uvs[1]];
      ord.forEach((k, j) => { pos.push(...pts[k]); uv.push(...uvo[j]); });
      const bI = i * 4; idx.push(bI, bI + 1, bI + 2, bI, bI + 2, bI + 3);
    });
    if (pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: srTex, roughness: 0.9, side: THREE.DoubleSide })); m.receiveShadow = true; root.add(m);
    }
    const zebra = [], arrows = [], holes = [];
    for (const c of crosses) {
      zebra.push(dq(c.s - 7.6, 0, RH - 0.7, 1.5, 0.012), dq(c.s + 7.6, 0, RH - 0.7, 1.5, 0.012));
      for (const lat of [1.7, 5.1]) { arrows.push(dq(c.s - 24, lat, 0.45, 1.7, 0.012)); arrows.push(dq(c.s + 24, -lat, 0.45, 1.7, 0.012, true)); }
    }
    for (let i = 0; i < 26; i++) holes.push(dq(rnd() * T.LENGTH, pick([-5.9, -2.6, 0.9, 2.5, 6.0]), 0.42, 0.42, 0.011));
    addDecal(zebra, cached('zebra', () => TX.zebraTexture())); addDecal(arrows, cached('arrow', () => TX.arrowTexture())); addDecal(holes, cached('hole', () => TX.manholeTexture()));
    addDecal([dq(0, 0, RH - 0.3, 0.55, 0.013)], cached('checker', () => TX.checkerTexture()), 2);
  }

  /* ---------- street furniture ---------- */
  // The uploaded tree models stand in for every built-in tree. Each kind is three crossed cards carrying its rendered views.
  // Conifers (pine, snowy pine, the decorated one) are city trees only; the countryside, coast and passes get the broadleaf kinds.
  const TR = {}; for (const t of TREE_META) TR[t.id] = { mats: [], cols: [] };
  const trRnd = TX.mulberry((map.seed || 1) * 31 + 7);
  /* the northern map is conifers everywhere: snow-laden pines with a few bare birches */
  const NORD = ['snowy', 'snowy', 'pine', 'snowy', 'birch'], DES = ['baobab', 'autumn', 'baobab'];
  const mixed = (cityList, wildList) => { let last = null; return { mats: { push(m) { const e = m.elements, d = T.distToTrack(e[12], e[14]); const list = map.nordic ? NORD : map.desert ? DES : d < 60 && bio(lastS) === 'city' ? cityList : wildList; last = TR[list[Math.floor(trRnd() * list.length)]]; last.mats.push(m); } }, cols: { push(c) { if (last) last.cols.push(c); } } }; };
  let lastS = 0;
  const trees = mixed(['pine', 'snowy', 'workshop', 'pine'], ['apple', 'autumn', 'apple']);
  const lamps = { mats: [], cols: [] }, poles = { mats: [], cols: [] }, scoots = { mats: [], cols: [] }, pots = { mats: [], cols: [] }, tl = { mats: [], cols: [] };
  const signs = [{ mats: [], cols: [] }, { mats: [], cols: [] }, { mats: [], cols: [] }];
  // everything stood on the verge is remembered, so a bike that leaves the road can run into it
  const obst = []; let obstSorted = false;
  const at = (s, lat, y, yaw, sx = 1, sy = 1, sz = 1, rz = 0) => {
    lastS = s;
    if (y < 1 && Math.abs(lat) > RH - 0.5 && Math.abs(lat) < RH + SW + 0.6) obst.push([T.OPEN ? s : ((s % T.LENGTH) + T.LENGTH) % T.LENGTH, lat]);
    T.frame(s, f); e.set(0, yaw, rz, 'YXZ'); q.setFromEuler(e);
    return new THREE.Matrix4().compose(v.set(f.pos.x + f.right.x * lat, f.pos.y + y, f.pos.z + f.right.z * lat), q, sc.set(sx, sy, sz));
  };
  const yawTo = (nx, nz) => Math.atan2(nx, nz);
  const lampS = [];
  let k = 0;
  for (let s = 14; s < T.LENGTH - 8; s += 31, k++) {
    const side = k % 2 ? 1 : -1;
    if (inGap(s, side, 9) || (!isCity(s) && k % 3) || isBr(s)) continue;
    T.frame(s, f); lampS.push([s, side]);
    lamps.mats.push(at(s, side * (RH + 0.75), T.CURB_H, Math.atan2(-(-side * f.right.z), -side * f.right.x)));
  }
  for (const side of [1, -1]) for (let s = 6 + (side > 0 ? 0 : 8); s < T.LENGTH - 4; s += 15 + rnd() * 6) {
    if (inGap(s, side, 9) || rnd() < 0.18 || !isCity(s)) continue;
    if (lampS.some(([ls, sd]) => sd === side && Math.abs(ls - s) < 4)) continue;
    T.frame(s, f); if (Math.abs(f.k) > 0.004 && f.k * side > 0) continue;
    const scl = 0.8 + rnd() * 0.5;
    trees.mats.push(at(s, side * (RH + 1.25), T.CURB_H, rnd() * 6.28, scl, 0.85 + rnd() * 0.35, scl));
    trees.cols.push(new THREE.Color().setHSL(0, 0, 0.85 + rnd() * 0.15));
  }
  // pocket parks on the inside of corners
  for (const side of [1, -1]) for (let s = 0; s < T.LENGTH; s += 5.5) {
    T.frame(s, f); if (!(Math.abs(f.k) > 0.006 && f.k * side > 0) || bio(s) === 'pass' || bio(s) === 'coast' || isBr(s)) continue;
    for (const lat of [RH + SW + 2.5, RH + SW + 9, RH + SW + 16]) {
      if (lat > 1 / Math.abs(f.k) - 6 || rnd() < 0.6) continue;
      const scl = 0.9 + rnd() * 0.6;
      if (rnd() < 0.75) { trees.mats.push(at(s + rnd() * 3, side * (lat + rnd() * 3), 0, rnd() * 6.28, scl, 0.9 + rnd() * 0.4, scl)); trees.cols.push(new THREE.Color().setHSL(0, 0, 0.8 + rnd() * 0.2)); }
      else pots.mats.push(at(s + rnd() * 3, side * (lat + rnd() * 3), 0, rnd() * 6, 1.6, 1.5, 1.6));
    }
  }
  // power poles (left side) + tangled wires
  const polePts = [];
  for (let s = 22; s < T.LENGTH - 6; s += 36) {
    if (inGap(s, -1, 9) || bio(s) === 'pass' || bio(s) === 'coast' || isBr(s) || isBr(s + 36) || isBr(s - 36)) continue;
    T.frame(s, f); if (Math.abs(f.k) > 0.004 && f.k < 0) continue;
    const lat = -(RH + SW - 0.45);
    poles.mats.push(at(s, lat, T.CURB_H, yawTo(f.right.x, f.right.z)));
    polePts.push({ s, x: f.pos.x + f.right.x * lat, z: f.pos.z + f.right.z * lat, rx: f.right.x, rz: f.right.z, fx: f.fwd.x, fz: f.fwd.z });
  }
  {
    const wp = [];
    const wire = (a, b, sag, seg = 8) => { for (let i = 0; i < seg; i++) { const t0 = i / seg, t1 = (i + 1) / seg; for (const t of [t0, t1]) wp.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t); } };
    for (let i = 0; i < polePts.length; i++) {
      const A = polePts[i], B = polePts[(i + 1) % polePts.length];
      const gap = ((B.s - A.s) + T.LENGTH) % T.LENGTH;
      if (gap < 80) {
        for (const o of [-0.85, -0.3, 0.3, 0.85]) wire([A.x + A.rx * o, 8.72, A.z + A.rz * o], [B.x + B.rx * o, 8.72, B.z + B.rz * o], 0.5 + rnd() * 0.5);
        for (const o of [-0.55, 0.55]) wire([A.x + A.rx * o, 7.82, A.z + A.rz * o], [B.x + B.rx * o, 7.82, B.z + B.rz * o], 0.6 + rnd() * 0.5);
        for (let j = 0; j < 6; j++) wire([A.x, 6.7 + j * 0.07, A.z], [B.x, 6.75 + j * 0.06, B.z], 0.9 + rnd() * 0.9);
      }
      for (let j = 0; j < 3; j++) { const al = (rnd() - 0.5) * 22, hh = 4.5 + rnd() * 5; wire([A.x, 6.9, A.z], [A.x - A.rx * 0.75 + A.fx * al, hh, A.z - A.rz * 0.75 + A.fz * al], 0.3 + rnd() * 0.5, 5); }
      if (rnd() < 0.5) wire([A.x, 7.3, A.z], [A.x + A.rx * (2 * RH + 2 * SW - 0.6) + A.fx * (rnd() - 0.5) * 8, 6 + rnd() * 3, A.z + A.rz * (2 * RH + 2 * SW - 0.6) + A.fz * (rnd() - 0.5) * 8], 1.2 + rnd(), 10);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x111113 })); lines.frustumCulled = false; root.add(lines);
  }
  const SC = [0xd8d8d8, 0x26262a, 0xb22020, 0x2c5fa5, 0xe8e2d0, 0x6f8f6a, 0xc9a21a, 0xf0f0f0, 0x8a2a2a];
  for (const side of [1, -1]) for (let s = 3; s < T.LENGTH - 3; s += 2.6) {
    if (inGap(s, side, 8) || !isCity(s)) continue;
    T.frame(s, f); if (Math.abs(f.k) > 0.004 && f.k * side > 0) continue;
    if (rnd() < 0.13) {
      const n = 1 + Math.floor(rnd() * 4), away = rnd() < 0.5;
      for (let j = 0; j < n; j++) {
        T.frame(s + j * 0.78, f);
        const nx = f.right.x * side * (away ? 1 : -1), nz = f.right.z * side * (away ? 1 : -1);
        scoots.mats.push(at(s + j * 0.78, side * (RH + SW - 1.25 + rnd() * 0.2), T.CURB_H, Math.atan2(-nx, -nz) + (rnd() - 0.5) * 0.3, 1, 1, 1, 0.14));
        scoots.cols.push(new THREE.Color(pick(SC)));
      }
      s += n * 0.78;
    } else if (rnd() < 0.1) { pots.mats.push(at(s, side * (RH + SW - 0.3), T.CURB_H, rnd() * 6, 0.9 + rnd() * 0.5, 0.9 + rnd() * 0.6, 0.9 + rnd() * 0.5)); }
  }
  for (const c of crosses) {
    T.frame(c.s, f);
    tl.mats.push(at(c.s - 6.6, RH + 0.55, T.CURB_H, yawTo(-f.fwd.x, -f.fwd.z)), at(c.s + 6.6, -(RH + 0.55), T.CURB_H, yawTo(f.fwd.x, f.fwd.z)));
  }
  // countryside vegetation: broadleaf + palms in the fields, palms on the beach, pines on the pass
  const palms = mixed(['pine'], ['baobab', 'jungle']), pines = mixed(['pine'], ['jungle', 'autumn', 'birch']), rocks = { mats: [], cols: [] };
  const talls = mixed(['snowy'], ['birch', 'jungle']), bamboos = { mats: [], cols: [] }, bananas = { mats: [], cols: [] }, bushes = { mats: [], cols: [] }, hays = { mats: [], cols: [] };
  const grey = () => new THREE.Color().setHSL(0, 0, 0.8 + rnd() * 0.2);
  for (const side of [1, -1]) for (let s = 4; s < T.LENGTH - 4; s += mobile ? 9 : 6) {
    const bz = bio(s); if (bz === 'city' || bz === 'bridge') continue;
    const sea = bz === 'coast' && side === OUT, cliff = bz === 'pass' && side === -OUT;
    const span = sea ? 15 : cliff ? 60 : 75, lat = 2.5 + rnd() * rnd() * span;
    if (lat + 6 > reach(s, side, span + 10, 12)) continue;
    const sc2 = 0.85 + rnd() * 0.6, y = cliff ? hCliff(s, lat) : bz === 'pass' ? hValley(s, lat) : 0.02;
    const mm = at(s + rnd() * 4, side * (EDGE + lat), y - 0.1, rnd() * 6.28, sc2, 0.85 + rnd() * 0.5, sc2);
    if (bz === 'pass') { if (rnd() < 0.2) { rocks.mats.push(at(s, side * (EDGE + lat), y - 0.3, rnd() * 6, 1 + rnd() * 2.2, 0.8 + rnd() * 1.6, 1 + rnd() * 2)); rocks.cols.push(grey()); } else { pines.mats.push(mm); pines.cols.push(grey()); } }
    else if (bz === 'coast') { if (sea || rnd() < 0.6) { palms.mats.push(mm); palms.cols.push(grey()); } else { trees.mats.push(mm); trees.cols.push(grey()); } }
    else { // countryside: a mix of trees so the fields do not look bare
      /* the wild map alternates open savanna (a few big trees, scrub) with thick jungle */
      const jung = map.wild && Math.sin(s / 240 + 1) > -0.15;
      const q = rnd(); const B = map.wild ? (jung ? (q < 0.3 ? trees : q < 0.55 ? talls : q < 0.72 ? bananas : q < 0.86 ? bamboos : bushes) : (q < 0.45 ? palms : q < 0.6 ? trees : bushes)) : q < 0.26 ? trees : q < 0.42 ? talls : q < 0.56 ? bamboos : q < 0.7 ? bananas : q < 0.8 ? palms : q < 0.95 ? bushes : hays; if (!map.wild || jung || rnd() < 0.45) { B.mats.push(mm); B.cols.push(grey()); }
      if (map.wild) { for (let e = 0; e < (jung ? (mobile ? 3 : 6) : 1); e++) { const lat2 = 3 + rnd() * (jung ? 70 : 140), s2 = s + rnd() * 6; if (lat2 + 6 > reach(s2, side, 150, 14)) continue; const q2 = rnd(), sc3 = (jung ? 0.9 : 0.8) + rnd() * 0.9, B2 = jung ? (q2 < 0.35 ? trees : q2 < 0.6 ? talls : q2 < 0.75 ? bananas : q2 < 0.88 ? bamboos : bushes) : (q2 < 0.5 ? palms : bushes); B2.mats.push(at(s2, side * (EDGE + lat2), -0.08, rnd() * 6.28, sc3, 0.85 + rnd() * 0.6, sc3)); B2.cols.push(grey()); } continue; }
      for (let e = 0; e < (mobile ? 1 : 2); e++) { const lat2 = 8 + rnd() * 130, s2 = s + rnd() * 6; if (lat2 + 6 > reach(s2, side, 150, 14)) continue; const q2 = rnd(), sc3 = 0.8 + rnd() * 0.7, B2 = q2 < 0.3 ? trees : q2 < 0.5 ? talls : q2 < 0.65 ? bamboos : q2 < 0.78 ? bananas : q2 < 0.9 ? bushes : hays; B2.mats.push(at(s2, side * (EDGE + lat2), -0.08, rnd() * 6.28, sc3, 0.85 + rnd() * 0.5, sc3)); B2.cols.push(grey()); }
    }
  }
  inst(M.lampGeo(), M.MAT.prop, lamps, !mobile, false);
  const treeMat = snowy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 0.5);
  {
    const tex = cached('treeSheet', () => { const t = new THREE.TextureLoader().load(TREE_IMG); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(4, aniso || 4); return t; });
    const cardMat = snowy(new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: night ? 0.04 : 0.3 }), 0.35); nightMats.push([cardMat, 0.3, 0.04]);
    const TALL = { pine: 7.5, snowy: 7.5, workshop: 5.2, apple: 5.4, autumn: 6.6, birch: 7.2, jungle: 9.5, baobab: 7.4 };
    TREE_META.forEach((t, i) => {
      const k = (TALL[t.id] || 6.5) / t.H, R = t.R * k, pos = [], uv = [], nor = [], idx = [];
      for (let j = 0; j < 3; j++) { const a = j * Math.PI / 3, cx = Math.cos(a) * R, cz = -Math.sin(a) * R, o = j * 4, v0 = 1 - (j + 1) / 3, v1 = 1 - j / 3; pos.push(-cx, 0, -cz, cx, 0, cz, cx, 2.5 * R, cz, -cx, 2.5 * R, -cz); uv.push(i / 8, v0, (i + 1) / 8, v0, (i + 1) / 8, v1, i / 8, v1); for (let q = 0; q < 4; q++) nor.push(0, 1, 0); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
      inst(g, cardMat, TR[t.id], !mobile, false, 260, 700);
    });
  }
  inst(M.bambooGeo(), treeMat, bamboos, true, false, 260, 520); inst(M.bananaGeo(), treeMat, bananas, !mobile, false, 260, 420); inst(M.bushGeo(), treeMat, bushes, false, false, 260, 320); inst(M.hayGeo(), treeMat, hays, true, false, 260, 500);
  inst(M.rockGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), rocks, true, true, 260, 500);
  inst(M.poleGeo(), M.MAT.prop, poles, !mobile, false);
  inst(M.scooterGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.15 }), scoots, !mobile, false, 260, 300);
  inst(M.potGeo(), M.MAT.prop, pots, false, false, 260, 260);
  inst(M.trafficLightGeo(), M.MAT.prop, tl, true, false, 260, 420);
  signs.forEach((b, i) => inst(M.signGeo(i), M.MAT.prop, b, false, false, 520, 320));

  /* ---------- Vietnamese road signs: one textured mesh for all faces, one for the posts ---------- */
  const stops = [];
  {
    const SG = TX.SIGN, fp = [], fuv = [], fidx = [], posts = [];
    const add = (cell, s, side = 1, size = 0.8, y = 2.5, lat = RH + 0.85) => {
      T.frame(s, f); const y0 = f.pos.y; y += y0; const cx = f.pos.x + f.right.x * side * lat, cz = f.pos.z + f.right.z * side * lat, ux = f.right.x * side, uz = f.right.z * side, h = size / 2, b = fp.length / 3;
      const nx = -f.fwd.x * side * 0.03, nz = -f.fwd.z * side * 0.03; // face sits just in front of the post
      fp.push(cx - ux * h + nx, y - h, cz - uz * h + nz, cx + ux * h + nx, y - h, cz + uz * h + nz, cx + ux * h + nx, y + h, cz + uz * h + nz, cx - ux * h + nx, y + h, cz - uz * h + nz);
      const u0 = (cell % 6) / 6, v1 = 1 - Math.floor(cell / 6) / 3; fuv.push(u0, v1 - 1 / 3, u0 + 1 / 6, v1 - 1 / 3, u0 + 1 / 6, v1, u0, v1); fidx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      posts.push(new THREE.BoxGeometry(0.07, y - y0 + size / 2, 0.07).translate(cx, y0 + (y - y0 + size / 2) / 2, cz));
    };
    const both = (cell, s) => { add(cell, s, 1); add(cell, s + 8, -1); };
    const limitOf = { city: SG.v50, rural: SG.v80, coast: SG.v80, pass: SG.v60 };
    let prevB = null, lastCurve = -1e9, k2 = 0;
    for (let s = 40; s < T.LENGTH - 20; s += 20) {
      const bz = bio(s); T.frame(s, f); const kk = f.k, ahead = T.frame(s + 70, f).k;
      if (bz !== prevB || k2 % 45 === 0) { both(limitOf[bz] || limitOf.rural, s + 6); if (bz === 'pass') { add(SG.noPass, s + 30, 1); add(SG.steep, s + 55, 1); } } // speed limit at each change of area and every ~900 m
      prevB = bz; k2++;
      if (Math.abs(kk) < 0.004 && Math.abs(ahead) > 0.007 && s - lastCurve > 130) { // a bend starts ~70 m ahead
        let flips = 0, sg = Math.sign(ahead); for (let d = 90; d < 330; d += 30) { const k3 = T.frame(s + d, f).k; if (Math.abs(k3) > 0.006 && Math.sign(k3) !== sg) { flips++; sg = Math.sign(k3); } }
        add(flips >= 2 ? SG.winding : ahead > 0 ? SG.curveR : SG.curveL, s, 1); lastCurve = s;
      }
      if (k2 % 38 === 19) add(bz === 'rural' ? SG.cattle : bz === 'pass' ? SG.slip : bz === 'city' ? SG.kids : SG.ped, s, 1);
      if (bz === 'city' && k2 % 52 === 30) add(SG.noPark, s, 1, 0.7);
    }
    for (const c of crosses) { add(SG.cross, c.s - 75, 1); add(SG.ped, c.s - 48, 1); add(SG.zebra, c.s - 9.5, 1, 0.75); add(SG.cross, c.s + 75, -1); add(SG.ped, c.s + 48, -1); add(SG.zebra, c.s + 9.5, -1, 0.75); }
    // touring: fuel stations and roadside eateries on the right, each announced by a blue service sign
    for (const st of map.stops || []) {
      const s0 = st[0] * T.LENGTH, fuel = st[1] === 'fuel', rest = st[1] === 'rest', photo = st[1] === 'photo'; if (!photo) { add(fuel ? SG.fuel : SG.food, s0 - 160, 1, 1.0, 2.8); add(fuel ? SG.fuel : SG.food, s0 - 40, 1, 1.0, 2.8); }
      T.frame(s0, f); const g = new THREE.Group(), lat = EDGE + 7; g.position.copy(f.pos).addScaledVector(f.right, lat); g.rotation.y = -f.h;
      const bx = (w, h, d, x, y, z, col, em = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7, emissive: em ? col : 0x000000, emissiveIntensity: em })); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); };
      bx(13, 0.12, 22, -1, 0.08, 0, 0x8d8f92); // forecourt
      if (fuel) { bx(9, 0.4, 14, 0, 5.2, 0, 0xf4f4f2); bx(9.1, 0.5, 14.1, 0, 4.85, 0, 0xd7261e); for (const [x, z] of [[-3, -5], [3, -5], [-3, 5], [3, 5]]) bx(0.35, 4.8, 0.35, x, 2.4, z, 0xdadde0); for (const z of [-3.2, 3.2]) { bx(0.7, 1.7, 1.1, 0, 0.95, z, 0xd7261e); bx(0.72, 0.5, 1.12, 0, 1.45, z, 0xf4f4f2); } bx(6, 3.4, 5, 7, 1.7, 0, 0xeae6da); bx(0.5, 7, 1.6, -6.5, 3.5, -9, 0xd7261e); bx(0.55, 1.6, 1.7, -6.5, 6.2, -9, 0xffe14a, night ? 1.2 : 0.15); }
      else if (rest) { bx(9, 6.4, 12, 4, 3.2, 0, 0xf0e6d2); bx(9.6, 0.3, 12.6, 4, 6.5, 0, 0x2f5f9a); bx(9.2, 0.25, 12.2, 4, 3.25, 0, 0x2f5f9a); for (const z of [-4, 0, 4]) for (const y of [1.6, 4.8]) bx(0.1, 1.5, 2.2, -0.52, y, z, 0x2a3140, night ? 0.5 : 0); bx(0.3, 1.3, 6, -1, 7.6, 0, 0x4aa8ff, night ? 1.2 : 0.2); bx(0.14, 2.9, 0.14, -3.6, 1.45, -5, 0x5a4a3a); bx(4, 0.12, 3, -2, 2.9, -5, 0x2f5f9a); bx(1.6, 0.5, 0.7, -2.6, 0.3, 0, 0x8a5a36); }
      else if (photo) { bx(6, 0.3, 8, 0, 0.2, 0, 0x8a6a4a); for (const z of [-4, 4]) bx(6, 0.1, 0.1, 0, 1.2, z, 0xe9e2d0); bx(0.1, 0.1, 8, 3, 1.2, 0, 0xe9e2d0); for (const [x, z] of [[3, -4], [3, 4], [3, 0], [-3, -4], [-3, 4]]) bx(0.14, 1.1, 0.14, x, 0.75, z, 0xe9e2d0); bx(0.12, 5, 0.12, 2.6, 2.6, -3.4, 0xdadde0); bx(0.04, 0.9, 1.5, 2.6, 4.6, -2.6, 0xd7261e); bx(2.4, 1.3, 0.14, 0.4, 1.9, 3.7, 0x1657a8); bx(2.0, 0.9, 0.16, 0.4, 1.9, 3.69, 0xf4f1e8); }
      else { bx(8, 3.2, 9, 3, 1.6, 0, 0xf2dfb4); bx(9, 0.25, 10.5, 3, 3.4, 0, 0xa8442a); bx(4.5, 0.12, 9.5, -2.4, 2.9, 0, 0xd9581c); for (const z of [-4.5, 4.5]) bx(0.14, 2.9, 0.14, -4.5, 1.45, z, 0x5a4a3a); for (const z of [-3, 0, 3]) { bx(1.1, 0.08, 1.1, -2.6, 0.78, z, 0x8a5a36); bx(0.12, 0.7, 0.12, -2.6, 0.42, z, 0x5a4a3a); for (const dz of [-0.85, 0.85]) bx(0.42, 0.45, 0.42, -2.6, 0.3, z + dz, 0xc23a2a); } bx(0.3, 1.1, 5, -0.9, 4.2, 0, 0xffe14a, night ? 1.0 : 0.12); }
      root.add(g); stops.push({ s: s0, kind: st[1], name: st[2] || '' });
    }
    if (fidx.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(fuv, 2)); g.setIndex(fidx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: cached('signs', () => TX.signAtlas()), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.55, emissive: 0xffffff, emissiveMap: cached('signs', () => TX.signAtlas()), emissiveIntensity: night ? 0.35 : 0.06 })); m.frustumCulled = false; root.add(m); nightMats.push([m.material, 0.06, 0.35]);
      const pm = new THREE.Mesh(mergeGeometries(posts), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.6 })); pm.frustumCulled = false; root.add(pm);
    }
  }
  // Christmas trees along every road (the model itself is loaded and drawn by the game)
  const xmas = [];
  {
    const rx = TX.mulberry(2512); let side = 1;
    for (let s = 40; s < T.LENGTH - 30; s += (bio(s) === 'city' ? 70 : 105) * (0.8 + rx() * 0.4)) {
      if (crosses.some((c) => Math.abs(T.wrap(c.s - s)) < 10) || stopS.some((q) => Math.abs(q - s) < 50)) continue;
      const b = bio(s); if (b !== 'city') continue; // conifers belong to the city streets
      const lat = side * (b === 'city' ? RH + SW - 0.95 : RH + 3.4 + rx() * 1.2), sc2 = 2.3 + rx() * 1.1;
      xmas.push({ s, m: at(s, lat, b === 'city' ? T.CURB_H : 0, rx() * 6.28, sc2, sc2, sc2) }); side = -side;
    }
    const sF = T.OPEN ? T.LENGTH - 170 : 4; if (bio(sF) === 'city') for (const sd of [-1, 1]) xmas.push({ s: sF + 42, m: at(sF + 42, sd * (RH + SW - 0.4), bio(sF) === 'city' ? T.CURB_H : 0, 0, 4.6, 4.6, 4.6) });
    xmas.sort((a, b) => a.s - b.s);
  }
  // a cheering crowd either side of the finish line
  let crowd = null;
  {
    const sC = T.OPEN ? T.LENGTH - 170 : 4, rc = TX.mulberry(4242), mats = [], city = bio(sC) === 'city';
    for (const side of [-1, 1]) for (let row = 0; row < 2; row++) for (let i = 0; i < (mobile ? 13 : 20); i++) {
      const s = sC - 30 + i * (mobile ? 5 : 3.3) + rc() * 1.6 + row * 0.9, lat = side * (RH + 0.8 + row * 1.0 + rc() * 0.3); T.frame(s, f);
      const sc2 = (0.9 + rc() * 0.18) * (row ? 1.03 : 1); mats.push(at(s, lat, city ? T.CURB_H : 0.02, Math.atan2(-side * f.right.x, -side * f.right.z) + (rc() - 0.5) * 0.5, sc2, sc2, sc2));
    }
    crowd = makeCrowd(root, mats, mobile, rc); crowd.tick(0);
  }
  // start/finish gantry
  {
    T.frame(4, f);
    const yaw = Math.atan2(f.right.z * -1, f.right.x); // local +X -> right
    const g = new THREE.Mesh(M.gantryGeo(RH + 0.9), M.MAT.prop);
    g.position.copy(f.pos); g.rotation.y = -Math.atan2(f.right.z, f.right.x); g.castShadow = true; root.add(g);
    const bt = cached('banner', () => TX.bannerTexture());
    for (const sgn of [1, -1]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2 * RH + 1.2, 1.3), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.6 }));
      b.position.copy(f.pos).addScaledVector(f.fwd, -0.08 * sgn); b.position.y += 6.4;
      b.rotation.y = Math.atan2(-f.fwd.x * sgn, -f.fwd.z * sgn); root.add(b);
    }
    void yaw;
  }

  /* ---------- road works (construction zones) ---------- */
  const zones = [];
  {
    const cones = { mats: [], cols: [] }, bars = { mats: [], cols: [] }, dirt = { mats: [], cols: [] }, wsigns = { mats: [], cols: [] }, pits = [];
    let sgn = 1, lastS = -1e9;
    for (let s = 150; s < T.LENGTH - 90 && zones.length < Math.round((map.works || 0) * T.LENGTH / 1500); s += 10) {
      const len = 22 + rnd() * 16;
      if (s - lastS < (map.works >= 4 ? 55 : 95) || crosses.some((c) => Math.abs(c.s - (s + len / 2)) < len / 2 + 26)) continue;
      let straight = true;
      for (let d = -30; d <= len + 30; d += 5) if (Math.abs(T.frame(s + d, f).k) > 0.0035) straight = false;
      if (!straight || rnd() < 0.12) continue;
      const s0 = s, s1 = s + len, xc = sgn * 5.25, z = { s0, s1, xc, hw: 1.85, sgn, beacon: new THREE.Vector3() };
      T.frame(s0, f);
      const yawF = Math.atan2(-f.fwd.z, f.fwd.x), yawR = Math.atan2(-f.right.z, f.right.x);
      const faceBack = yawTo(-f.fwd.x, -f.fwd.z), faceFwd = yawTo(f.fwd.x, f.fwd.z);
      for (let d = 1.2; d < len; d += 2.4) bars.mats.push(at(s0 + d, sgn * 3.42, 0, yawF));
      for (const se of [s0, s1]) for (const lat of [4.5, 6.2]) bars.mats.push(at(se, sgn * lat, 0, yawR));
      for (let i = 0; i < 7; i++) { cones.mats.push(at(s0 - 14 + i * 2.1, sgn * (6.9 - i * 0.55), 0, 0)); cones.mats.push(at(s1 + 14 - i * 2.1, sgn * (6.9 - i * 0.55), 0, 0)); }
      for (let i = 0; i < 2; i++) { const sc2 = 1.1 + rnd() * 0.7; dirt.mats.push(at(s0 + 3 + rnd() * (len * 0.35), sgn * (4.6 + rnd() * 1.6), 0, rnd() * 6, sc2, sc2 * (0.8 + rnd() * 0.5), sc2)); }
      pits.push(dq(s0 + len / 2, xc, 1.55, len / 2 - 0.8, 0.014));
      const veh = new THREE.Mesh(zones.length % 2 ? M.rollerGeo() : M.workTruckGeo(), M.MAT.prop);
      T.frame(s0 + len * 0.66, f);
      veh.position.copy(f.pos).addScaledVector(f.right, xc); veh.rotation.y = -f.h + (sgn < 0 ? Math.PI : 0); veh.castShadow = true; root.add(veh); z.veh = veh;
      z.beacon.copy(veh.position); z.beacon.y += zones.length % 2 ? 3.05 : 2.55;
      wsigns.mats.push(at(sgn > 0 ? s0 - 34 : s1 + 34, sgn * (RH + 0.55), T.CURB_H, sgn > 0 ? faceBack : faceFwd));
      wsigns.mats.push(at(sgn > 0 ? s0 - 15.5 : s1 + 15.5, sgn * 6.4, 0, sgn > 0 ? faceBack : faceFwd));
      zones.push(z); lastS = s1; sgn = -sgn;
    }
    inst(M.coneGeo(), M.MAT.prop, cones, !mobile, false, 260, 360);
    inst(M.barrierGeo(), M.MAT.prop, bars, true, false);
    inst(M.dirtGeo(), M.MAT.prop, dirt, true, false);
    inst(M.workSignGeo(), M.MAT.prop, wsigns, false, false, 520, 360);
    if (pits.length) { const m = new THREE.Mesh(quadGeo(pits), new THREE.MeshStandardMaterial({ color: 0x4f4034, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.receiveShadow = true; root.add(m); }
  }
  /* ---------- night: lamp glows and light pools ---------- */
  {
    const dot = cached('dot', () => TX.dotTexture());
    const gp = [], pools = [];
    for (const [ls, side] of lampS) {
      T.frame(ls, f);
      const lat = side * (RH + 0.75 - 2.15);
      gp.push(f.pos.x + f.right.x * lat, f.pos.y + 8.35, f.pos.z + f.right.z * lat);
      pools.push(dq(ls, lat, 9, 9, 0.02));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 1.9, color: 0xc9a56a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pts.frustumCulled = false; root.add(pts); pts.visible = night; nightObjs.push(pts);
    const pm2 = new THREE.Mesh(quadGeo(pools), new THREE.MeshBasicMaterial({ map: dot, color: 0xffc070, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    pm2.renderOrder = 2; root.add(pm2); pm2.visible = night; nightObjs.push(pm2);
  }

  const live = { sunInt: th.sunInt, hemi: [0, 0, th.hemi[2]], env: th.env, exposure: th.exposure, fog: [th.fog[0], Math.min(th.fog[1], FOG_FAR * 0.3), FOG_FAR], fogC: new THREE.Color(th.fog[0]), sunCol: th.sunCol, night };
  let curT = th, curName = map.theme, nxtT = null, nxtName = '', blend = 0, envDone = false; const c1 = new THREE.Color(), c2 = new THREE.Color(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3();
  const applyTheme = (A, B, k) => {
    live.sunInt = A.sunInt + (B.sunInt - A.sunInt) * k; live.hemi[2] = A.hemi[2] + (B.hemi[2] - A.hemi[2]) * k; live.env = A.env + (B.env - A.env) * k; live.exposure = A.exposure + (B.exposure - A.exposure) * k;
    live.fogC.copy(c1.set(A.fog[0])).lerp(c2.set(B.fog[0]), k); live.fog[1] = Math.min(A.fog[1] + (B.fog[1] - A.fog[1]) * k, FOG_FAR * 0.3);
    sun.color.copy(c1.set(A.sunCol)).lerp(c2.set(B.sunCol), k); hemi.color.copy(c1.set(A.hemi[0])).lerp(c2.set(B.hemi[0]), k); hemi.groundColor.copy(c1.set(A.hemi[1])).lerp(c2.set(B.hemi[1]), k);
    SUN_DIR.copy(d1.set(...A.sun).normalize()).lerp(d2.set(...B.sun).normalize(), k).normalize();
    const nk = (A.night ? 1 : 0) + ((B.night ? 1 : 0) - (A.night ? 1 : 0)) * k; api.night = live.night = nk > 0.5; for (const [mm, lo, hi] of nightMats) mm.emissiveIntensity = lo + (hi - lo) * nk; for (const o of nightObjs) o.visible = nk > 0.5;
  };
  const shared = new Set([...Object.values(M.MAT).filter((m) => m && m.isMaterial), ...M.MAT.paint.values()]);
  const api = {
    finishS: T.OPEN ? T.LENGTH - 170 : 4, crowd, xmas,
    // which side, if any, drops away here: the sea on a coast road, the valley on a pass
    dropSide(s) { const b = bio(s); return b === 'bridge' ? (isBr(s - 14) && isBr(s + 14) ? 2 : 0) : b === 'coast' || b === 'pass' ? OUT : 0; }, alleyLen: SW + 100, alleyHalf: 4.2,
    // is there something standing on the verge at this spot?
    addObst(s, lat) { obst.push([T.OPEN ? s : ((s % T.LENGTH) + T.LENGTH) % T.LENGTH, lat]); obstSorted = false; },
    hitObst(s, x) {
      if (!obstSorted) { obst.sort((a, b) => a[0] - b[0]); obstSorted = true; }
      const sm = T.OPEN ? s : ((s % T.LENGTH) + T.LENGTH) % T.LENGTH; let lo = 0, hi = obst.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (obst[mid][0] < sm - 0.9) lo = mid + 1; else hi = mid; }
      for (; lo < obst.length && obst[lo][0] < sm + 0.9; lo++) if (Math.abs(obst[lo][1] - x) < 0.62) return true;
      return false;
    },
    stops, root, sun, sky, hemi, roadMat, fogFar: FOG_FAR, biomeAt: bio, crosses, zones, night, theme: live, sunDir: SUN_DIR,
    get timeName() { return nxtT ? nxtName : curName; },
    // move to another time of day over `secs` seconds (0 = at once): lights, fog, sun position, sky and lit windows all follow
    timeTo(name, secs = 24) { if (!THEMES[name] || name === (nxtT ? nxtName : curName)) return; if (nxtT) { curT = nxtT; curName = nxtName; sky.material.map = skyB.material.map; } if (secs <= 0) { curT = THEMES[name]; curName = name; nxtT = null; sky.material.map = skyOf(name); sky.material.needsUpdate = true; skyB.visible = false; scene.environment = envOf(name); applyTheme(curT, curT, 0); return; } nxtT = THEMES[name]; nxtName = name; blend = 0; envDone = false; api.blendSecs = secs; skyB.material.map = skyOf(name); skyB.material.needsUpdate = true; skyB.material.opacity = 0; skyB.visible = true; },
    tick(dt) { if (!nxtT) return; blend = Math.min(1, blend + dt / api.blendSecs); const k = blend * blend * (3 - 2 * blend); applyTheme(curT, nxtT, k); skyB.material.opacity = k; skyB.material.color.copy(sky.material.color); if (!envDone && k > 0.5) { envDone = true; scene.environment = envOf(nxtName); } if (blend >= 1) { sky.material.map = skyB.material.map; sky.material.needsUpdate = true; skyB.visible = false; curT = nxtT; curName = nxtName; nxtT = null; } },
    buildingCount: obbs.length,
    warm(render) { const was = chunks.map((c) => [c.visible, c.frustumCulled]); for (const c of chunks) { c.visible = true; c.frustumCulled = false; } try { render(); } finally { chunks.forEach((c, i) => { c.visible = was[i][0]; c.frustumCulled = was[i][1]; }); } },
    follow(camPos, focus) {
      sky.position.copy(camPos); skyB.position.copy(camPos); if (water) { const t = performance.now() * 0.001; water.offset.set(t * 0.012, t * 0.02); }
      for (const c of chunks) { const bs = c.boundingSphere, dx = bs.center.x - camPos.x, dz = bs.center.z - camPos.z, lim = Math.min(FOG_FAR, c.userData.far * (mobile ? 0.8 : 1)) + bs.radius; c.visible = dx * dx + dz * dz < lim * lim; }
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(SUN_DIR, 200);
    },
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.isInstancedMesh) o.dispose();
        const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        ms.forEach((m) => { if (!shared.has(m)) m.dispose(); });
      });
      sun.shadow.map?.dispose();
    },
  };
  return api;
}
