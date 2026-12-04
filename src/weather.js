// Weather: drifting cloud deck, rain / wind streaks, fog, light loss under cloud, wet asphalt, gusts and lightning.
import * as THREE from 'three';
import { mulberry } from './textures.js';

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function noiseTexture() {
  // tileable fbm value noise
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d'), img = x.createImageData(N, N), rnd = mulberry(4242);
  const out = new Float32Array(N * N);
  for (let o = 0, amp = 0.5, cells = 4; o < 5; o++, amp *= 0.5, cells *= 2) {
    const g = new Float32Array(cells * cells); for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N * cells, v = j / N * cells, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
      const su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv), a = g[(iv % cells) * cells + iu % cells], b = g[(iv % cells) * cells + (iu + 1) % cells], c2 = g[((iv + 1) % cells) * cells + iu % cells], d = g[((iv + 1) % cells) * cells + (iu + 1) % cells];
      out[j * N + i] += amp * (a + (b - a) * su + (c2 - a) * sv + (a - b - c2 + d) * su * sv);
    }
  }
  for (let i = 0; i < N * N; i++) { const v = clamp(out[i] / 0.97, 0, 1) * 255; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}

function streaks(count, box, height) {
  const pos = new Float32Array(count * 6), end = new Float32Array(count * 2), rn = new Float32Array(count * 2), rnd = mulberry(77);
  for (let i = 0; i < count; i++) {
    const x = rnd() * box, y = rnd() * height, z = rnd() * box, r = rnd();
    pos.set([x, y, z, x, y, z], i * 6); end[i * 2] = 0; end[i * 2 + 1] = 1; rn[i * 2] = rn[i * 2 + 1] = r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(rn, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -24, 0) }, uCamVel: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uLen: { value: 1 }, uBox: { value: new THREE.Vector2(box, height) }, uCol: { value: new THREE.Color(0xcfd8e6) }, uAlpha: { value: 0.5 } },
    vertexShader: `attribute float aEnd, aRnd; uniform float uT, uAmt, uLen; uniform vec3 uCam, uVel, uCamVel; uniform vec2 uBox; varying float vA;
      void main(){
        vec3 p = position + uVel * uT * (0.75 + aRnd * 0.5);
        p.xz = uCam.xz + mod(p.xz - uCam.xz, uBox.x) - uBox.x * 0.5;
        p.y = uCam.y - uBox.y * 0.35 + mod(p.y, uBox.y);
        vec3 rel = uVel * (0.75 + aRnd * 0.5) - uCamVel;
        p -= normalize(rel) * aEnd * uLen * (0.6 + 0.02 * length(rel));
        vA = aRnd < uAmt ? (1.0 - aEnd * 0.7) : 0.0;
        gl_Position = aRnd < uAmt ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'uniform vec3 uCol; uniform float uAlpha; varying float vA; void main(){ gl_FragColor = vec4(uCol, uAlpha * vA); }',
  });
  const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 6; return m;
}

function flakes(count, box, height) {
  const pos = new Float32Array(count * 3), rn = new Float32Array(count), rnd = mulberry(91);
  for (let i = 0; i < count; i++) { pos.set([rnd() * box, rnd() * height, rnd() * box], i * 3); rn[i] = rnd(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(rn, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPush: { value: new THREE.Vector2() }, uAmt: { value: 0 }, uBox: { value: new THREE.Vector2(box, height) }, uSize: { value: 1 }, uAlpha: { value: 0.9 } },
    vertexShader: `attribute float aRnd; uniform float uT, uAmt, uSize; uniform vec3 uCam; uniform vec2 uBox, uPush; varying float vA;
      void main(){
        vec3 p = position; float f = 1.5 + aRnd * 1.7;
        p.y -= uT * f; p.x += sin(uT * 0.9 + aRnd * 40.0) * 0.7 + uPush.x * uT; p.z += cos(uT * 0.7 + aRnd * 31.0) * 0.7 + uPush.y * uT;
        p.xz = uCam.xz + mod(p.xz - uCam.xz, uBox.x) - uBox.x * 0.5;
        p.y = uCam.y - uBox.y * 0.35 + mod(p.y, uBox.y);
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vA = aRnd < uAmt ? 1.0 : 0.0;
        gl_PointSize = clamp(uSize * (0.6 + aRnd * 0.9) * 34.0 / max(0.5, -mv.z), 1.5, 9.0 * uSize);
        gl_Position = aRnd < uAmt ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: 'uniform float uAlpha; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(1.0, 1.0, 1.0, uAlpha * vA * smoothstep(0.5, 0.15, d)); }',
  });
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 6; m.visible = false; return m;
}
// A generic twin-engine airliner seen from the ground: white body, red and orange tail, no markings.
function makePlane() {
  const g = new THREE.Group(), mat = (c) => new THREE.MeshLambertMaterial({ color: c, fog: false });
  const W = mat(0xf2f4f7), R = mat(0xd3352b), O = mat(0xf08a1c), E = mat(0xd9dde2), K = mat(0x22262c);
  const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.frustumCulled = false; g.add(q); return q; };
  add(new THREE.CylinderGeometry(2.8, 2.8, 40, 14), W, 0, 0, 0, Math.PI / 2);
  const nose = add(new THREE.SphereGeometry(2.8, 14, 10), W, 0, 0, 20); nose.scale.set(1, 1, 2.2);
  add(new THREE.BoxGeometry(3.6, 0.9, 2.4), K, 0, 1.0, 23.2);
  add(new THREE.ConeGeometry(2.8, 13, 14), R, 0, 0.5, -26.4, -Math.PI / 2 + 0.08);
  for (const sd of [-1, 1]) {
    add(new THREE.BoxGeometry(27, 0.55, 7.5), W, sd * 14, -0.6, -2.5, 0, sd * 0.5, sd * 0.07);
    add(new THREE.BoxGeometry(0.5, 2.6, 2.6), R, sd * 26.4, 1.5, -9.6, 0, sd * 0.5, sd * -0.3);
    add(new THREE.BoxGeometry(10.5, 0.4, 4), W, sd * 5.6, 1.0, -27.6, 0, sd * 0.55, sd * 0.08);
    add(new THREE.CylinderGeometry(1.55, 1.3, 6, 12), E, sd * 9.4, -2.7, 1.2, Math.PI / 2);
    add(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 12), K, sd * 9.4, -2.7, 4.25, Math.PI / 2);
  }
  add(new THREE.BoxGeometry(0.6, 11, 7.5), R, 0, 6.6, -28.2, -0.62);
  add(new THREE.BoxGeometry(0.66, 5, 4.5), O, 0, 5.2, -27.2, -0.62);
  const lamp = (c, x, y, z) => { const q = new THREE.Mesh(new THREE.SphereGeometry(0.9, 6, 5), new THREE.MeshBasicMaterial({ color: c, fog: false })); q.position.set(x, y, z); g.add(q); return q; };
  g.userData.lamps = [lamp(0xff3030, -27, 0.6, -10), lamp(0x30ff60, 27, 0.6, -10), lamp(0xffffff, 0, -3.2, 0), lamp(0xffffff, 0, 12.4, -31)];
  g.visible = false; return g;
}
export function makeWeather(scene, mobile) {
  const noise = noiseTexture();
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uN: { value: noise }, uOff: { value: new THREE.Vector2() }, uCover: { value: 0.3 }, uLit: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.6, 0.63, 0.68) }, uFogC: { value: new THREE.Color(0.8, 0.85, 0.9) } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uN; uniform vec2 uOff; uniform float uCover; uniform vec3 uLit, uShade, uFogC; varying vec2 vP;
      void main(){
        vec2 w = vP * 5.0;
        float n = texture2D(uN, w * 0.55 + uOff).r * 0.62 + texture2D(uN, w * 1.7 + uOff * 2.3).r * 0.38;
        float d = smoothstep(1.0 - uCover * 1.02, 1.0 - uCover * 1.02 + 0.3, n + uCover * 0.42);
        float thick = smoothstep(0.0, 1.0, (n - (1.0 - uCover)) * 2.2 + uCover * 0.6);
        float r = length(vP) * 2.0, edge = 1.0 - smoothstep(0.42, 0.98, r);
        vec3 c = mix(uLit, uShade, clamp(thick, 0.0, 1.0));
        c = mix(uFogC, c, edge);
        gl_FragColor = vec4(c, d * (0.25 + 0.75 * edge) * step(r, 1.0));
      }`,
  }));
  deck.rotation.x = Math.PI / 2; deck.scale.set(9000, 9000, 1); deck.frustumCulled = false; deck.renderOrder = -8;
  const rain = streaks(mobile ? 1100 : 2600, 46, 30), dust = streaks(mobile ? 160 : 320, 60, 14);
  dust.material.uniforms.uCol.value.set(0xf2ecdc); dust.material.uniforms.uAlpha.value = 0.22;
  const boltG = new THREE.BufferGeometry(); boltG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 6), 3));
  const bolt = new THREE.LineSegments(boltG, new THREE.LineBasicMaterial({ color: 0xeaf0ff, fog: false, transparent: true, opacity: 0 })); bolt.frustumCulled = false; bolt.renderOrder = -7;
  const sunDot = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.12, 'rgba(255,250,235,0.9)'); g.addColorStop(0.35, 'rgba(255,236,200,0.22)'); g.addColorStop(1, 'rgba(255,230,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const sunSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunDot, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true })); sunSp.renderOrder = -9;
  // rainbow: half ring opposite the sun, shown for a while after rain in daylight
  const bow = new THREE.Mesh(new THREE.RingGeometry(0.84, 1, 72, 1, 0, Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uA; varying vec2 vP; void main(){ float t = clamp((length(vP) - 0.84) / 0.16, 0.0, 1.0); vec3 c = clamp(abs(mod((1.0 - t) * 4.6 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); float ground = smoothstep(0.0, 0.16, vP.y); gl_FragColor = vec4(c, sin(3.14159 * t) * uA * ground); }' }));
  bow.frustumCulled = false; bow.renderOrder = -7; bow.visible = false;
  // a small flock that wheels overhead in fair weather
  const birds = new THREE.Group(), birdMat = new THREE.MeshBasicMaterial({ color: 0x1a1c20, side: THREE.DoubleSide }), flock = [];
  for (let i = 0; i < 9; i++) { const b = new THREE.Group(), wl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34).translate(0.55, 0, 0).rotateX(-Math.PI / 2), birdMat), wr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.34).translate(-0.55, 0, 0).rotateX(-Math.PI / 2), birdMat), body = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.7, 5).rotateX(Math.PI / 2), birdMat); wl.frustumCulled = wr.frustumCulled = body.frustumCulled = false; b.add(wl, wr, body); const row = Math.ceil(i / 2), sd = i % 2 ? 1 : -1; b.userData = { ox: sd * row * 2.3, oz: row * 2.1, oy: (i % 3) * 0.5, ph: i * 1.7, wl, wr }; birds.add(b); flock.push(b); }
  let bowT = 0, rained = 0, birdA = Math.random() * 6;
  const snow = flakes(mobile ? 1400 : 3200, 44, 26), plane = makePlane(); let sn = 0, planeT = 12 + Math.random() * 30, planeK = 0; const pl = { x: 0, z: 0, dx: 1, dz: 0, alt: 300 };
  const grp = new THREE.Group(); grp.add(deck, rain, dust, bolt, sunSp, bow, birds, snow, plane); scene.add(grp);

  const right = new THREE.Vector3(1, 0, 0);
  const KEYS = ['rain', 'fog', 'dark', 'cloud', 'wind', 'grip'], C = { rain: 0, fog: 1, dark: 0, cloud: 0.2, wind: 0.3, grip: 1 }, du0 = deck.material.uniforms;
  const st = { rain: 0, wind: 0, push: 0, grip: 1, wet: 0, flash: 0, dark: 0, fog: 1, id: 'clear', name: '', snow: 0, cover: 0, planeSnd: false };
  let W = null, world = null, t = 0, boltT = 0, nextBolt = 6, gustPh = 0, windDir = 1, fogBase = new THREE.Color(), storm = new THREE.Color(0x59616c), tmp = new THREE.Color(), camPrev = new THREE.Vector3(), camVel = new THREE.Vector3(), first = true;
  const api = {
    state: st, onThunder: null,
    set(w, def) {
      world = w; W = def; for (const key of KEYS) C[key] = def[key]; sn = def.snow || 0; st.cover = sn ? 0.85 : 0; first = true; t = 0; st.id = def.id; st.name = def.name; st.wet = def.rain > 0 ? 0.7 : 0; nextBolt = 3 + Math.random() * 5; windDir = Math.random() < 0.5 ? -1 : 1;
      fogBase.set(w.theme.fog[0]);
      const night = !!w.night;
      deck.material.uniforms.uLit.value.set(night ? 0x3a4258 : 0xffffff).lerp(new THREE.Color(w.theme.sunCol), night ? 0 : 0.25);
      sunSp.visible = !night; sunSp.material.color.set(w.theme.sunCol);
      api.update(0.001, new THREE.Vector3(), right);
    },
    update(dt, camPos, rightVec) {
      if (rightVec.isVector3) right.copy(rightVec);
      if (!W || !world) return;
      t += dt;
      { const k = clamp(dt * 0.3, 0, 1); for (const key of KEYS) C[key] += (W[key] - C[key]) * k; } // drift towards the weather that is coming in
      if (first) { camPrev.copy(camPos); first = false; }
      camVel.copy(camPos).sub(camPrev).divideScalar(Math.max(dt, 1e-3)); camPrev.copy(camPos); if (camVel.length() > 120) camVel.set(0, 0, 0);
      // intensity over time: showers come and go, storms pulse, gusts swing the wind
      let rainK = C.rain; if (W.gusty) rainK *= clamp(0.55 + 0.6 * Math.sin(t * 0.11) + 0.25 * Math.sin(t * 0.37 + 1), 0.08, 1); if (W.storm) rainK *= 0.82 + 0.18 * Math.sin(t * 0.5);
      st.rain = lerp(st.rain, rainK, clamp(dt * 0.6, 0, 1)); if (st.rain < 0.004) st.rain = 0;
      gustPh += dt; if (Math.sin(gustPh * 0.05) < -0.97) windDir = -windDir;
      const gust = 0.55 + 0.45 * Math.sin(gustPh * 0.42) + 0.3 * Math.sin(gustPh * 1.3 + 2) + (W.storm ? 0.35 * Math.sin(gustPh * 2.7) : 0);
      st.wind = C.wind * Math.max(0.1, gust); st.push = st.wind * windDir;
      st.wet = clamp(st.wet + (st.rain > 0.05 ? st.rain * 0.12 : -0.02) * dt, 0, 1);
      st.grip = C.grip;
      // lightning
      st.flash = Math.max(0, st.flash - dt * 3.2);
      if (W.storm) { nextBolt -= dt; if (nextBolt <= 0) { nextBolt = 4 + Math.random() * 9; st.flash = 1; boltT = 0.22; strike(camPos); if (api.onThunder) api.onThunder(0.3 + Math.random() * 1.6); } }
      boltT = Math.max(0, boltT - dt); bolt.material.opacity = boltT > 0 ? 0.6 + 0.4 * Math.random() : 0; bolt.visible = boltT > 0;
      const th = world.theme, dark = C.dark * (0.85 + 0.15 * st.rain / Math.max(0.01, C.rain || 1)); st.dark = dark;
      // light and fog
      world.sun.intensity = th.sunInt * (1 - dark * 0.88) + st.flash * 2.5;
      world.hemi.intensity = th.hemi[2] * (1 - dark * 0.42) + st.flash * 2.2;
      scene.environmentIntensity = th.env * (1 - dark * 0.45);
      const vis = C.fog * (1 - 0.25 * st.rain * 1); st.fog = vis;
      scene.fog.far = world.fogFar * vis; scene.fog.near = Math.min(th.fog[1], scene.fog.far * 0.3) * clamp(vis * 1.2, 0.04, 1);
      tmp.copy(world.theme.fogC || fogBase).lerp(storm, world.night ? 0 : clamp(dark * 1.15, 0, 0.9)); if (world.night) tmp.multiplyScalar(1 - dark * 0.4); tmp.addScalar(st.flash * 0.25); scene.fog.color.copy(tmp);
      world.sky.material.color.setScalar(1 - dark * 0.78 + st.flash * 0.5);
      // wet asphalt: darker, glossy, picks up the sky
      const wet = st.wet; world.roadMat.roughness = lerp(0.88, 0.2, wet); world.roadMat.color.setScalar(lerp(1, 0.66, wet)); world.roadMat.envMapIntensity = lerp(1, 2.4, wet); world.roadMat.metalness = lerp(0, 0.25, wet);
      // clouds
      du0.uLit.value.set(world.night ? 0x3a4258 : 0xffffff); sunSp.visible = !world.night;
      const du = deck.material.uniforms; du.uCover.value = lerp(du.uCover.value, C.cloud, clamp(dt * 0.5, 0, 1)); du.uOff.value.x += dt * (0.002 + st.wind * 0.0035) * windDir; du.uOff.value.y += dt * 0.0012;
      du.uShade.value.setRGB(0.66, 0.69, 0.74).multiplyScalar((world.night ? 0.22 : 1) * (1 - dark * 0.62)).addScalar(st.flash * 0.4); du.uFogC.value.copy(scene.fog.color);
      deck.position.set(camPos.x, 380, camPos.z);
      sunSp.position.copy(camPos).addScaledVector(world.sunDir, 1200); const sv = clamp(1 - C.cloud * 1.15, 0, 1) * (1 - dark); sunSp.scale.setScalar(260 * (0.6 + 0.4 * sv)); sunSp.material.opacity = sv * 0.55; // a soft disc, not a floodlight
      // rainbow once the rain has passed, if the sun is up
      if (st.rain > 0.3) rained = 1; else if (st.rain < 0.04 && rained) { rained = 0; if (!world.night && Math.random() < 0.6) bowT = 55; }
      bowT = Math.max(0, bowT - dt); st.rainbow = bowT > 0;
      { const a = Math.min(1, bowT / 6, (55 - bowT) / 6) * 0.6 * (1 - dark) * (world.night ? 0 : 1); bow.visible = a > 0.01; if (bow.visible) { const dx = -world.sunDir.x, dz = -world.sunDir.z, dl = Math.hypot(dx, dz) || 1; bow.position.set(camPos.x + dx / dl * 900, camPos.y - 60, camPos.z + dz / dl * 900); bow.scale.setScalar(640); bow.lookAt(camPos.x, camPos.y - 60, camPos.z); bow.material.uniforms.uA.value = a; } }
      // birds circle high up when it is dry and light
      birds.visible = !world.night && st.rain < 0.15 && C.fog > 0.5; if (birds.visible) { birdA += dt * 0.11; const R = 150, cx = camPos.x + Math.cos(birdA) * R, cz = camPos.z + Math.sin(birdA) * R, hx = -Math.sin(birdA), hz = Math.cos(birdA), yaw = Math.atan2(hx, hz); for (const b of flock) { const u = b.userData; b.position.set(cx - hx * u.oz + hz * u.ox, camPos.y + 46 + u.oy + Math.sin(t * 0.7 + u.ph) * 1.2, cz - hz * u.oz - hx * u.ox); b.rotation.y = yaw; const f = Math.sin(t * 7.5 + u.ph) * 0.75; u.wl.rotation.z = f; u.wr.rotation.z = -f; } }
      // snow: flakes drift down and settle on the ground, then melt once it stops
      sn += ((W.snow || 0) - sn) * clamp(dt * 0.3, 0, 1); st.snow = sn; st.cover = clamp(st.cover + (sn > 0.25 ? 0.07 : -0.035) * dt, 0, 1);
      snow.visible = sn > 0.02; if (snow.visible) { const su = snow.material.uniforms; su.uT.value = t; su.uCam.value.copy(camPos); su.uAmt.value = sn; su.uPush.value.set(right.x * st.push * 1.5, right.z * st.push * 1.5); su.uSize.value = mobile ? 1.3 : 1; su.uAlpha.value = world.night ? 0.6 : 0.92; }
      // now and then an airliner crosses the sky
      if (!plane.visible) { planeT -= dt; if (planeT <= 0 && C.fog > 0.35) { const a = Math.random() * 6.283, off = (Math.random() - 0.5) * 900; pl.dx = Math.cos(a); pl.dz = Math.sin(a); const cv = Math.hypot(camVel.x, camVel.z), ax = cv > 5 ? camVel.x / cv * 900 : 0, az = cv > 5 ? camVel.z / cv * 900 : 0; /* cross the sky ahead of the rider, where it can be seen */ pl.x = camPos.x + ax - pl.dz * off * 0.5 - pl.dx * 1900; pl.z = camPos.z + az + pl.dx * off * 0.5 - pl.dz * 1900; pl.alt = 170 + Math.random() * 100; planeK = 0; plane.visible = true; plane.rotation.set(0, Math.atan2(pl.dx, pl.dz), (Math.random() - 0.5) * 0.12); } }
      else { const k0 = planeK; planeK += dt * 125; plane.position.set(pl.x + pl.dx * planeK, pl.alt, pl.z + pl.dz * planeK); if (k0 < 1500 && planeK >= 1500) st.planeSnd = true; const L = plane.userData.lamps, bl = (t * 1.1) % 1 < 0.08; L[2].visible = bl; L[3].visible = (t * 1.1 + 0.5) % 1 < 0.08; L[0].visible = L[1].visible = world.night || bl; if (planeK > 3800) { plane.visible = false; planeT = 40 + Math.random() * 90; } }
      // precipitation and wind streaks
      const ru = rain.material.uniforms; ru.uT.value = t; ru.uCam.value.copy(camPos); ru.uCamVel.value.copy(camVel); ru.uAmt.value = clamp(st.rain * (st.rain < 0.3 ? 0.55 : 1), 0, 1);
      ru.uVel.value.set(right.x * st.push * 3.2, -(st.rain < 0.3 ? 13 : 25), right.z * st.push * 3.2); ru.uLen.value = st.rain < 0.3 ? 0.35 : 0.9; ru.uAlpha.value = (st.rain < 0.3 ? 0.3 : 0.42) * (world.night ? 0.7 : 1);
      rain.visible = st.rain > 0.02;
      const dm = dust.material.uniforms; dm.uT.value = t; dm.uCam.value.copy(camPos); dm.uCamVel.value.copy(camVel); dm.uAmt.value = clamp((st.wind - 1.2) / 2.2, 0, 1); dm.uVel.value.set(right.x * st.push * 7, -0.6, right.z * st.push * 7); dm.uLen.value = 1.6; dust.visible = dm.uAmt.value > 0.02 && st.rain < 0.3;
    },
    // a new weather type rolls in: values cross-fade over a few seconds, nothing snaps
    rainbowNow() { bowT = 55; }, planeNow(o) { planeT = 0; plane.visible = false; if (o) { Object.assign(pl, o); planeK = 0; plane.visible = true; plane.rotation.set(0, Math.atan2(pl.dx, pl.dz), 0.05); } }, get plane() { return plane; },
    change(def) { W = def; st.id = def.id; st.name = def.name; if (def.storm) nextBolt = 2 + Math.random() * 3; },
    dispose() { scene.remove(grp); },
  };
  function strike(camPos) {
    const a = boltG.attributes.position.array, ang = Math.random() * 6.28, d = 500 + Math.random() * 500; let x = camPos.x + Math.cos(ang) * d, z = camPos.z + Math.sin(ang) * d, y = 370, k = 0;
    while (y > 0 && k < 40) { const nx = x + (Math.random() - 0.5) * 60, nz = z + (Math.random() - 0.5) * 60, ny = y - 12 - Math.random() * 26; a.set([x, y, z, nx, Math.max(0, ny), nz], k * 6); x = nx; y = ny; z = nz; k++; }
    for (; k < 40; k++) a.set([x, 0, z, x, 0, z], k * 6);
    boltG.attributes.position.needsUpdate = true;
  }
  return api;
}
