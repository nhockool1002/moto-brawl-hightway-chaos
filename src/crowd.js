// A crowd of jointed spectators. Each body part is one instanced mesh; a small skeleton is posed per person every frame
// and its joint transforms are copied into the instances, so a hundred people cost about fifteen draw calls.
import * as THREE from 'three';

const SKIN = [0xf1c9a5, 0xe0ac69, 0xc68642, 0xd9a47a, 0xf3d2b3];
const HAIR = [0x16110d, 0x2b1d12, 0x101010, 0x4a3020, 0x1c1c22];
const PANTS = [0x2b3140, 0x3a3f47, 0x1f2a44, 0x5b4a3a, 0x24262b, 0x4a5568];
const SHIRT = [0xe63946, 0xf5b800, 0x28a745, 0x00c2ff, 0xf8f9fa, 0xff8a3d, 0x9b6bff, 0x2c6fd6, 0xff6fa8, 0x20b2a0];

function white(g) { const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
function tint(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// a limb hanging down from its joint
const limb = (r0, r1, len, seg) => white(new THREE.CapsuleGeometry((r0 + r1) / 2, len - r0 - r1, 2, seg).translate(0, -len / 2, 0));

function signTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 144; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 256, 144); x.strokeStyle = fg; x.lineWidth = 8; x.strokeRect(6, 6, 244, 132);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; let px = 78; x.font = `900 ${px}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;
  while (x.measureText(text).width > 220 && px > 30) { px -= 4; x.font = `900 ${px}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`; }
  x.fillText(text, 128, 76); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeCrowd(parent, bases, mobile, rnd) {
  const N = bases.length, seg = mobile ? 5 : 7;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  // skeleton (metres, a person about 1.7 tall)
  const J = (p, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); if (p) p.add(o); return o; };
  const root = new THREE.Object3D(); root.matrixAutoUpdate = false;
  const hips = J(root, 0, 0.92, 0), chest = J(hips, 0, 0.06, 0), head = J(chest, 0, 0.6, 0);
  const sh = [J(chest, -0.21, 0.46, 0), J(chest, 0.21, 0.46, 0)], el = [J(sh[0], 0, -0.28, 0), J(sh[1], 0, -0.28, 0)];
  const hip = [J(hips, -0.095, 0, 0), J(hips, 0.095, 0, 0)], knee = [J(hip[0], 0, -0.44, 0), J(hip[1], 0, -0.44, 0)];
  const handR = J(el[1], 0, -0.27, 0.03), over = J(chest, 0, 1.12, 0.06);
  // body parts
  const shinG = (() => { const a = limb(0.062, 0.05, 0.46, seg), b = tint(new THREE.BoxGeometry(0.1, 0.07, 0.24).translate(0, -0.455, 0.05), 0x2a2a2e); return merge([a, b]); })();
  const headG = white(new THREE.SphereGeometry(0.118, seg + 2, seg).scale(0.92, 1.08, 1).translate(0, 0.1, 0));
  const hairG = white(new THREE.SphereGeometry(0.126, seg + 2, seg, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.95, 1.08, 1.02).rotateX(-0.35).translate(0, 0.108, -0.014));
  const torsoG = merge([white(new THREE.CylinderGeometry(0.185, 0.15, 0.5, seg + 1).scale(1, 1, 0.62).translate(0, 0.27, 0)), white(new THREE.SphereGeometry(0.185, seg + 1, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 0.62).translate(0, 0.52, 0)), tint(new THREE.CylinderGeometry(0.05, 0.055, 0.08, seg).translate(0, 0.6, 0), 0xd9a47a)]);
  const pelvisG = white(new THREE.CylinderGeometry(0.15, 0.165, 0.2, seg + 1).scale(1, 1, 0.66).translate(0, -0.02, 0));
  const foreG = merge([limb(0.042, 0.036, 0.26, seg), white(new THREE.SphereGeometry(0.046, seg, 4).translate(0, -0.28, 0))]);
  const defs = [
    ['pelvis', pelvisG, hips, 'pants'], ['torso', torsoG, chest, 'shirt'], ['head', headG, head, 'skin'], ['hair', hairG, head, 'hair'],
    ['uaL', limb(0.055, 0.045, 0.3, seg), sh[0], 'shirt'], ['uaR', limb(0.055, 0.045, 0.3, seg), sh[1], 'shirt'], ['faL', foreG, el[0], 'skin'], ['faR', foreG, el[1], 'skin'],
    ['thL', limb(0.085, 0.066, 0.46, seg), hip[0], 'pants'], ['thR', limb(0.085, 0.066, 0.46, seg), hip[1], 'pants'], ['shL', shinG, knee[0], 'pants'], ['shR', shinG, knee[1], 'pants'],
  ];
  const parts = defs.map(([, g, node, key]) => { const m = new THREE.InstancedMesh(g, mat, N); m.frustumCulled = false; m.castShadow = !mobile; parent.add(m); return { m, node, key }; });
  // things people hold
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const prop = (g, material, node) => { const m = new THREE.InstancedMesh(g, material, N); m.frustumCulled = false; for (let i = 0; i < N; i++) m.setMatrixAt(i, ZERO); parent.add(m); return { m, node }; };
  const cup = prop(merge([tint(new THREE.CylinderGeometry(0.04, 0.03, 0.12, 8).translate(0, 0.02, 0), 0xf8f9fa), tint(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 4).translate(0.01, 0.12, 0), 0xe63946)]), mat, handR);
  const food = prop(merge([tint(new THREE.CapsuleGeometry(0.035, 0.14, 2, 6).rotateZ(0.3), 0xd9a55a), tint(new THREE.BoxGeometry(0.075, 0.07, 0.075).translate(0, -0.05, 0), 0xf8f9fa)]), mat, handR);
  const phone = prop(tint(new THREE.BoxGeometry(0.075, 0.15, 0.012).translate(0, 0.03, 0), 0x15171a), mat, handR);
  const SIGNS = [['CỐ LÊN!', '#F8F9FA', '#E63946'], ['VÔ ĐỊCH!', '#F5B800', '#18191C'], ['SỐ 1', '#E63946', '#F8F9FA'], ['MOTO BRAWL', '#18191C', '#F5B800']];
  const signG = new THREE.BoxGeometry(0.92, 0.52, 0.025);
  const signs = SIGNS.map(([t, bg, fg]) => prop(signG, new THREE.MeshStandardMaterial({ map: signTexture(t, bg, fg), roughness: 0.8 }), over));
  // people
  const P = [], col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = rnd(), type = r < 0.34 ? 0 : r < 0.5 ? 1 : r < 0.62 ? 2 : r < 0.72 ? 3 : r < 0.88 ? 4 : 5;
    const q = { type, ph: rnd() * 6.28, sp: 0.8 + rnd() * 0.5, sign: Math.floor(rnd() * signs.length), base: bases[i] };
    const pal = { skin: SKIN[Math.floor(rnd() * SKIN.length)], hair: HAIR[Math.floor(rnd() * HAIR.length)], pants: PANTS[Math.floor(rnd() * PANTS.length)], shirt: SHIRT[Math.floor(rnd() * SHIRT.length)] };
    for (const p of parts) p.m.setColorAt(i, col.set(pal[p.key]));
    P.push(q);
  }
  for (const p of parts) p.m.instanceColor.needsUpdate = true;
  const sm = (k) => k * k * (3 - 2 * k);
  let frame = 0;
  return {
    count: N, bases, hide() { for (const p of parts) p.m.visible = false; for (const q of [cup, food, phone, ...signs]) q.m.visible = false; this.hidden = true; },
    tick(t) {
      if (this.hidden) return;
      if (mobile && (frame++ & 1)) return;
      for (let i = 0; i < N; i++) {
        const q = P[i], w = t * q.sp, a = w * 6 + q.ph;
        let jump = 0, lean = 0, bend = 0;
        for (let k = 0; k < 2; k++) { sh[k].rotation.set(0, 0, 0); el[k].rotation.set(0, 0, 0); hip[k].rotation.set(0, 0, 0); knee[k].rotation.set(0, 0, 0); }
        head.rotation.set(0, Math.sin(w * 0.7 + q.ph) * 0.35, 0); chest.rotation.set(0, 0, 0);
        if (q.type === 0) { // jumping with both arms in the air
          jump = Math.max(0, Math.sin(a)) * 0.2; bend = Math.max(0, -Math.sin(a)) * 0.5;
          for (let k = 0; k < 2; k++) { const sd = k ? 1 : -1; sh[k].rotation.z = sd * (2.75 + Math.sin(a * 1.3 + k) * 0.25); el[k].rotation.z = sd * 0.25; }
        } else if (q.type === 1) { // clapping
          const c = 0.5 + 0.5 * Math.sin(a * 1.6); lean = Math.sin(a * 0.4) * 0.05;
          for (let k = 0; k < 2; k++) { const sd = k ? 1 : -1; sh[k].rotation.set(-1.15, 0, -sd * (0.1 + 0.3 * c)); el[k].rotation.x = -0.95; }
        } else if (q.type === 2 || q.type === 3) { // a drink or a snack: the hand comes up to the mouth every few seconds
          const cyc = (w * 0.35 + q.ph) % 1, s = cyc < 0.35 ? sm(Math.sin(cyc / 0.35 * Math.PI)) : 0; lean = Math.sin(a * 0.25) * 0.04;
          sh[1].rotation.x = -0.45 - 0.75 * s; el[1].rotation.x = -1.25 - 0.95 * s; sh[1].rotation.z = -0.12 * s; head.rotation.x = -0.18 * s;
          sh[0].rotation.z = -(0.12 + (cyc > 0.5 ? Math.max(0, Math.sin((cyc - 0.5) * 12.56)) * 2.4 : 0)); // the free hand punches the air now and then
        } else if (q.type === 4) { // holding a sign overhead
          lean = Math.sin(a * 0.5) * 0.09; jump = Math.max(0, Math.sin(a * 0.5)) * 0.06;
          for (let k = 0; k < 2; k++) { const sd = k ? 1 : -1; sh[k].rotation.set(-2.75, 0, sd * 0.28); el[k].rotation.x = -0.25; }
        } else { // filming on a phone, the other fist pumping
          sh[1].rotation.x = -1.5; el[1].rotation.x = -0.75; sh[1].rotation.z = -0.15;
          sh[0].rotation.z = -(2.5 + Math.sin(a) * 0.3); el[0].rotation.z = -0.5 - 0.4 * Math.sin(a);
        }
        hips.position.y = 0.92 + jump - bend * 0.09; chest.rotation.z = lean;
        for (let k = 0; k < 2; k++) { hip[k].rotation.x = -bend * 0.55; knee[k].rotation.x = bend * 1.1; }
        root.matrix.copy(q.base); root.matrixWorld.copy(q.base);
        for (const c of root.children) c.updateMatrixWorld(true);
        for (const p of parts) p.m.setMatrixAt(i, p.node.matrixWorld);
        if (q.type === 2) cup.m.setMatrixAt(i, handR.matrixWorld); else if (q.type === 3) food.m.setMatrixAt(i, handR.matrixWorld);
        else if (q.type === 5) phone.m.setMatrixAt(i, handR.matrixWorld); else if (q.type === 4) signs[q.sign].m.setMatrixAt(i, over.matrixWorld);
      }
      for (const p of parts) p.m.instanceMatrix.needsUpdate = true;
      cup.m.instanceMatrix.needsUpdate = food.m.instanceMatrix.needsUpdate = phone.m.instanceMatrix.needsUpdate = true; for (const s of signs) s.m.instanceMatrix.needsUpdate = true;
    },
  };
}

// merge a few small geometries that all carry position / normal / uv / colour
function merge(list) {
  let n = 0, ni = 0; const gs = list.map((g) => (g.index ? g : g)); for (const g of gs) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), colr = new Float32Array(n * 3), idx = new Uint16Array(ni); let o = 0, oi = 0;
  for (const g of gs) {
    const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (g.attributes.color) colr.set(g.attributes.color.array, o * 3); else colr.fill(1, o * 3, (o + c) * 3);
    if (g.index) { for (let k = 0; k < g.index.count; k++) idx[oi + k] = g.index.array[k] + o; oi += g.index.count; } else { for (let k = 0; k < c; k++) idx[oi + k] = o + k; oi += c; }
    o += c;
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setAttribute('color', new THREE.BufferAttribute(colr, 3)); out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}
