import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import * as T from './track.js';
import * as TX from './textures.js';
import * as M from './models.js';
import { SNOW, CROWD, buildWorld } from './world.js';
import { XMAS_IMG } from './xmasimg.js';
import { LANGS, setLang, getLang, tr, watch, retranslate, protect } from './i18n.js';
import { MDLV } from './mdlv.js';
import { MAPS, WEAPONS, UPGRADES, PAINTS, TIMES, WEATHERS, THEME_CARS, BIKES, MOVERS, ROUTE, SUITS, CHARS, TOUR_KM, TOUR_STAGES, tourStage, setRoute, ROUTES, DASHES, CUPS, CUP_PTS, RIDERS, KINDS, BOSSES, GEAR, SUPPLIES } from './maps.js';
import { makeWeather } from './weather.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { API, api } from './api.js';
import { CREDITS } from './credits.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const damp = (cur, target, rate, dt) => lerp(cur, target, 1 - Math.exp(-rate * dt));

const DEBUG = /debug/.test(location.search) || location.hash === '#debug';
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (TOUCH) { document.body.classList.add('touch'); $('howKeys').hidden = true; $('howTouch').hidden = false; }

/* ================= renderer ================= */
let GFX = 'hd'; try { GFX = (JSON.parse(localStorage.getItem('motobrawl.v2') || '{}').gfx) || 'hd'; } catch (e) { /* storage unavailable */ }
/* Every 3D model goes through here so the loading screen can wait for them all.
   On a computer with HD graphics the detailed set in hd/ is used; phones and Standard graphics get the light set. */
const HDA = !TOUCH && GFX !== 'std'; let asAll = 0, asDone = 0, asSkip = false;
// The page host refuses fetch() on data: addresses, which is how the model loader reads embedded geometry and textures; decode those here instead.
let dataOk = false;
{ const f0 = self.fetch.bind(self); f0('data:application/octet-stream;base64,AA==').then((r) => r.arrayBuffer()).then((b) => { dataOk = b.byteLength === 1; }, () => { dataOk = false; });
  const blobs = new Map(), mk = URL.createObjectURL.bind(URL), rv = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (b) => { const u = mk(b); if (b instanceof Blob) blobs.set(u, b); return u; };
  URL.revokeObjectURL = (u) => { blobs.delete(u); rv(u); };
  self.fetch = (u, o) => { const url = typeof u === 'string' ? u : (u && u.url) || '';
    if (url.slice(0, 5) === 'blob:') { const b = blobs.get(url); return b ? Promise.resolve(new Response(b, { status: 200 })) : f0(u, o); }
    if (url.slice(0, 5) !== 'data:') return f0(u, o);
    /* where the host allows it, the browser decodes embedded data itself, off the main thread; the hand decoder below is only for hosts that refuse */
    if (dataOk && url.length > 4096) return f0(url).catch(() => { dataOk = false; return self.fetch(url); });
    try { const c = url.indexOf(','), head = url.slice(5, c), body = url.slice(c + 1); let bytes;
      if (/;base64/i.test(head)) { const bin = atob(body); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); } else bytes = new TextEncoder().encode(decodeURIComponent(body));
      return Promise.resolve(new Response(new Blob([bytes], { type: head.split(';')[0] || 'application/octet-stream' }), { status: 200 }));
    } catch (e) { return Promise.reject(e); } }; }
let asFail = 0;
// Two classes of model. The first few (the player's bike and rider, the rivals, one vehicle of each kind) hold the loading screen. Everything else is "background": queued, fetched two at a time once the menu is up, and simply appears in the world when it lands.
let bgAll = 0, bgDone = 0, bgLive = 0, bgOpen = false; const bgQ = [];
// background order: lowest number first — police and people, then vehicles, the heaviest files last
/* Unpacking a model blocks the page for a moment, which shows as a hitch in the middle of a race.
   So the queue runs freely on the menu, pause and result screens, and during a race only the few models the race is missing
   (police, people) come in, one at a time with a long gap; phones wait longer than computers. */
let bgLast = 0;
function bgPump() {
  while (bgOpen && bgQ.length) {
    const racing = state === 'play' || state === 'countdown';
    if (bgLive >= (racing ? 1 : 2)) return;
    if (racing && hiSpeed()) return; // nothing is unpacked while the rider is on nitro or Sayain: every spare millisecond goes to the road
    let bi = 0; for (let i = 1; i < bgQ.length; i++) if (bgQ[i].pr < bgQ[bi].pr) bi = i;
    if (racing && (bgQ[bi].pr > (TOUCH ? 2 : 4) || performance.now() - bgLast < (TOUCH ? 9000 : 2500))) return;
    bgLive++; const t = bgQ.splice(bi, 1)[0];
    glRun(t.url, t.ok, t.bad, () => { bgLive--; bgDone++; bgLast = performance.now(); bgPump(); });
  }
}
setInterval(bgPump, 1200);
function bgStart() { if (bgOpen) return; bgOpen = true; bgPump(); }
function glRun(url, ok, bad, fin, lite) {
  // Models ship as small script files that hand over their data, because a script tag is the one kind of request every host of this page allows.
  const base = url.replace(/\.json$/, ''), keys = [...(HDA && !lite && /^(v_|p\d)/.test(base) && MDLV['hd/' + base] ? ['hd/' + base] : []), base]; // the first-screen models always come in their light form
  const next = (k, e) => { if (k + 1 < keys.length) tryK(k + 1); else { asFail++; window.__mdlErr = base + ': ' + String(e && (e.message || e) || 'không tải được'); try { if (bad) bad(e); } catch (x) { /* ignore */ } fin(); } };
  const tryK = (k) => { const key = keys[k], sEl = document.createElement('script'); sEl.async = true; sEl.src = key + '.js?v=' + (MDLV[key] || BUILD_ID);
    sEl.onerror = () => { sEl.remove(); next(k, 'script'); };
    sEl.onload = () => { sEl.remove(); const d = self.__MDL && self.__MDL[key]; if (!d) { next(k, 'empty'); return; } self.__MDL[key] = null;
      /* the data is already an object: hand it to the loader as it is instead of turning megabytes into text and back again.
         The loader only accepts text, so for the one synchronous call it makes, JSON.parse answers this token with the object. */
      const TOK = '{"asset":{"version":"2.0"},"__mdl":1}', jp = JSON.parse; JSON.parse = function (x, r) { return x === TOK ? d : jp.call(JSON, x, r); };
      try { new GLTFLoader().parse(TOK, '', (g) => { try { ok(g); } catch (e) { window.__mdlErr = base + ': ' + (e && e.message); } fin(); }, (e) => next(k, e)); } catch (e) { next(k, e); } finally { JSON.parse = jp; } };
    document.head.appendChild(sEl); };
  tryK(0);
}
const GL = { load(url, ok, _progress, bad, bg) { if (bg) { bgAll++; bgQ.push({ url, ok, bad, pr: bg === true ? 3 : bg }); bgPump(); return; } asAll++; glRun(url, ok, bad, () => { asDone++; }, true); } };
const HD = GFX === 'hd', USE_POST = !TOUCH || HD;
const renderer = new THREE.WebGLRenderer({ antialias: !USE_POST, powerPreference: 'high-performance', preserveDrawingBuffer: DEBUG });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = HD ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
let DPR = Math.min(window.devicePixelRatio || 1, HD ? 2 : TOUCH ? 1.25 : 1.5);
renderer.setPixelRatio(DPR);
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 2600);
M.initMaterials();
const weather = makeWeather(scene, TOUCH);

let composer = null, bloom = null;
if (USE_POST) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: TOUCH ? 2 : 4 });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(DPR);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.35, 0.98);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uStrength: { value: 0.28 }, uSize: { value: 0.82 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float uStrength, uSize; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb = mix(vec3(l), c.rgb, 1.12); c.rgb = (c.rgb - 0.5) * 1.05 + 0.5; float d = distance(vUv, vec2(0.5)); c.rgb *= mix(1.0, smoothstep(uSize, uSize - 0.45, d), uStrength); gl_FragColor = c; }',
  }));
}
let portrait = false;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; portrait = camera.aspect < 0.85;
  camera.updateProjectionMatrix();
  if (composer) { composer.setSize(w, h); bloom.resolution.set(w, h); }
}
window.addEventListener('resize', resize); resize();

/* ================= audio (procedural WebAudio: engine, nitro, SFX, music) ================= */
const audio = {
  ctx: null, muted: false, sfxOn: true, musicOn: true, mNext: 0, mStep: 0, mode: 'menu',
  // A looping silent media element moves iOS into the "playback" audio session so the ring/silent switch does not mute WebAudio.
  media() {
    try {
      if (!this.el) {
        const n = 4000, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
        w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true); b.fill(128, 44);
        let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
        const a = this.el = document.createElement('audio'); a.loop = true; a.setAttribute('playsinline', ''); a.src = 'data:audio/wav;base64,' + btoa(bin);
      }
      if (this.el.paused && !this.muted && state !== 'paused') { const pr = this.el.play(); if (pr && pr.catch) pr.catch(() => {}); }
    } catch (e) { /* media element refused */ }
  },
  get ok() { return !!this.ctx && this.ctx.state === 'running'; },
  start() {
    this.tried = true; this.media();
    if (this.ctx) { if (this.ctx.state !== 'running' && state !== 'paused') { const pr = this.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; const c = this.ctx = new C();
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.9;
      const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 1 : 0; this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.gain.value = this.musicOn ? 0.8 : 0; this.mus.connect(this.master);
      // engine: three oscillators through a soft clipper so the growl carries on small phone speakers
      const shaper = c.createWaveShaper(), curve = new Float32Array(257);
      for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 1.8); }
      shaper.curve = curve;
      // engine: a few crank cycles of exhaust pulses rendered into a loop, then pitched with rpm.
      // inline four = four even pulses per cycle (smooth howl); V-twin = two uneven pulses (loping thump).
      const SR = c.sampleRate, mkEng = (pulses, decay, res, cycles) => {
        const cl = Math.round(SR / 50), n = cl * cycles, bufE = c.createBuffer(1, n, SR), d = bufE.getChannelData(0);
        for (let cy = 0; cy < cycles; cy++) for (const [pos, amp] of pulses) {
          const st = Math.round((cy + pos) * cl), a = amp * (0.9 + Math.random() * 0.2), ph = Math.random() * 0.4, m = Math.round(SR * 0.05);
          for (let i = 0; i < m; i++) { const tt = i / SR, att = Math.min(1, i / (SR * 0.0006)), e = Math.exp(-tt * decay) * att; d[(st + i) % n] += a * e * (Math.sin(2 * Math.PI * res * tt + ph) + 0.45 * Math.sin(2 * Math.PI * res * 2.7 * tt) + 0.3 * Math.sin(2 * Math.PI * res * 0.5 * tt)) + a * (Math.random() * 2 - 1) * Math.exp(-tt * decay * 3.2) * 0.3 * att; }
        }
        let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= 0.85 / pk;
        return bufE;
      };
      this.engBuf = { sport: mkEng([[0, 1], [0.25, 0.94], [0.5, 1], [0.75, 0.9]], 210, 330, 12), cruiser: mkEng([[0, 1], [0.4375, 0.82]], 95, 120, 12) };
      this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.frequency.value = 900; this.ef.Q.value = 0.9;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55;
      this.eg = c.createGain(); this.eg.gain.value = 0;
      this.ein = c.createGain(); this.ein.gain.value = 1.6;
      this.ein.connect(shaper); shaper.connect(hp); hp.connect(this.ef); this.ef.connect(this.eg); this.eg.connect(this.sfx);
      this.rpm = 0.2; this.gear = 0; this.shiftT = 0;
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      const loop = (type, f, q) => { const src = c.createBufferSource(); src.buffer = buf; src.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; src.connect(fl); fl.connect(g); g.connect(this.sfx); src.start(); return [fl, g]; };
      [this.wf, this.wg] = loop('bandpass', 500, 0.6);      // wind
      [this.nf, this.ng] = loop('bandpass', 1100, 0.9);     // nitro jet
      [this.rf, this.rg] = loop('highpass', 2600, 0.4);     // rain
      [this.gf, this.gg] = loop('lowpass', 320, 0.8);       // weather wind
      this.so = c.createOscillator(); this.so.type = 'sawtooth'; this.sg = c.createGain(); this.sg.gain.value = 0;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; this.so.connect(lp); lp.connect(this.sg); this.sg.connect(this.sfx); this.so.start();
      /* the ambulance has its own voice: a slow rising and falling wail, unlike the police two-tone */
      this.ao = c.createOscillator(); this.ao.type = 'square'; this.ag = c.createGain(); this.ag.gain.value = 0; const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 1800; this.ao.connect(lp2); lp2.connect(this.ag); this.ag.connect(this.sfx); this.ao.start();
      setInterval(() => this.musicTick(this.mode), 50);
      if (c.state !== 'running') { const pr = c.resume(); if (pr && pr.catch) pr.catch(() => {}); }
    } catch (e) { this.ctx = null; }
  },
  apply() { if (!this.ctx) return; const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, t, 0.03); this.sfx.gain.setTargetAtTime(this.sfxOn ? 1 : 0, t, 0.03); this.mus.gain.setTargetAtTime(this.musicOn ? 0.8 : 0, t, 0.05); },
  setMuted(m) { this.muted = m; this.apply(); },
  engine(pct, on, boost) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const style = save.style === 'cruiser' ? 'cruiser' : 'sport';
    if (this.engStyle !== style) { // (re)start the loop for the bike being ridden
      try { if (this.es) this.es.stop(); } catch (e) { /* already stopped */ }
      this.es = this.ctx.createBufferSource(); this.es.buffer = this.engBuf[style]; this.es.loop = true; this.es.connect(this.ein); this.es.start(); this.engStyle = style;
    }
    const gears = [0, 0.17, 0.33, 0.5, 0.68, 0.86, 1.4]; let g = 0; while (g < 5 && pct > gears[g + 1]) g++;
    if (g !== this.gear) { this.shiftT = t + 0.16; this.gear = g; } // brief lift of the throttle on each shift
    const fr = clamp((pct - gears[g]) / (gears[g + 1] - gears[g]), 0, 1);
    const rpmT = !on || pct < 0.015 ? 0.14 : (g === 0 ? 0.2 + 0.8 * fr : 0.5 + 0.5 * fr) * (boost ? 1.06 : 1);
    this.rpm += (rpmT - this.rpm) * (rpmT > this.rpm ? 0.12 : 0.3);
    const sport = style === 'sport', rate = sport ? 0.24 + this.rpm * 1.95 : 0.3 + this.rpm * 1.15, lift = t < this.shiftT ? 0.45 : 1;
    this.es.playbackRate.setTargetAtTime(rate, t, 0.03);
    this.ef.frequency.setTargetAtTime((sport ? 700 : 450) + this.rpm * (sport ? 5200 : 2600) * lift, t, 0.05);
    this.eg.gain.setTargetAtTime(on ? (0.16 + this.rpm * 0.16) * lift : 0, t, 0.05);
    this.rg.gain.setTargetAtTime((this.rainAmt || 0) * 0.13, t, 0.4); this.gg.gain.setTargetAtTime(Math.min(0.5, (this.windAmt || 0) * 0.12), t, 0.5);
    this.wg.gain.setTargetAtTime(on ? pct * pct * 0.2 : 0, t, 0.15); this.wf.frequency.setTargetAtTime(400 + pct * 900, t, 0.2);
    this.ng.gain.setTargetAtTime(on && boost ? 0.5 : 0, t, 0.06); this.nf.frequency.setTargetAtTime(boost ? 1500 : 800, t, 0.3);
  },
  burst(dur, f0, f1, gain, type = 'lowpass', q = 1, bus = null, when = 0) {
    if (!this.ctx) return; const c = this.ctx, t = when || c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(bus || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  tone(f0, f1, dur, gain, type = 'sine', delay = 0, bus = null, when = 0, lp = 0) {
    if (!this.ctx) return; const c = this.ctx, t = (when || c.currentTime) + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); fl.connect(g); } else o.connect(g);
    g.connect(bus || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  },
  thunder() { this.burst(2.2, 220, 40, 1.0, 'lowpass', 0.8); this.burst(0.5, 900, 120, 0.5, 'lowpass', 0.7); },
  punch() { this.burst(0.12, 2400, 400, 0.9); this.tone(220, 70, 0.16, 0.9, 'triangle'); },
  whiff() { this.burst(0.14, 900, 2600, 0.25, 'bandpass', 2); },
  crash() { this.burst(0.7, 3600, 150, 1.1); this.tone(160, 45, 0.45, 0.9, 'triangle'); this.burst(0.25, 6000, 2500, 0.4, 'bandpass', 3); },
  scrape() { this.burst(0.1, 4200, 2600, 0.2, 'bandpass', 3); },
  near() { this.burst(0.3, 500, 2400, 0.4, 'bandpass', 1.4); },
  horn() { this.tone(415, 410, 0.42, 0.2, 'square', 0, null, 0, 2500); this.tone(520, 515, 0.42, 0.17, 'square', 0, null, 0, 2500); },
  lap() { this.tone(660, 660, 0.12, 0.3, 'triangle'); this.tone(990, 990, 0.25, 0.3, 'triangle', 0.12); },
  crowd(k) { // a steady roar that swells as you near the stands
    if (!this.ctx) return; const c = this.ctx;
    if (!this.cg) {
      const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let v = 0;
      for (let i = 0; i < d.length; i++) { v = v * 0.86 + (Math.random() * 2 - 1) * 0.14; const tt = i / c.sampleRate; d[i] = v * 3 * (0.7 + 0.3 * Math.sin(tt * 2.1) * Math.sin(tt * 5.3)); }
      const src = c.createBufferSource(); src.buffer = b; src.loop = true; const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 950; f1.Q.value = 0.55; const f2 = c.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 2300; f2.gain.value = 7;
      this.cg = c.createGain(); this.cg.gain.value = 0; src.connect(f1); f1.connect(f2); f2.connect(this.cg); this.cg.connect(this.sfx); src.start();
    }
    this.cg.gain.setTargetAtTime(Math.max(0, k) * 0.55, c.currentTime, 0.25);
  },
  beep(hi) { this.tone(hi ? 1040 : 520, hi ? 1040 : 520, hi ? 0.5 : 0.14, 0.3, 'square', 0, null, 0, 3000); },
  hurt() { this.burst(0.16, 1500, 300, 0.7); this.tone(180, 80, 0.14, 0.6, 'triangle'); },
  kick() { this.burst(0.1, 1200, 250, 0.9); this.tone(190, 60, 0.2, 1.0, 'triangle'); },
  coin() { this.tone(1320, 1320, 0.08, 0.22, 'square', 0, null, 0, 4000); this.tone(1760, 1760, 0.22, 0.22, 'square', 0.08, null, 0, 4000); },
  click() { this.tone(880, 660, 0.05, 0.18, 'triangle'); },
  nitroOn() { this.burst(0.5, 300, 4000, 0.7, 'bandpass', 1.2); this.tone(200, 900, 0.35, 0.3, 'sawtooth', 0, null, 0, 3000); },
  nitroEmpty() { this.tone(300, 140, 0.18, 0.25, 'square', 0, null, 0, 1500); },
  amb(on, vol) {
    if (!this.ctx || !this.ao) return; const t = this.ctx.currentTime, u = (t * 0.42) % 1, tri = u < 0.5 ? u * 2 : 2 - u * 2;
    this.ao.frequency.setTargetAtTime(640 + 720 * tri, t, 0.05);
    this.ag.gain.setTargetAtTime(on ? 0.11 * vol : 0, t, 0.12);
  },
  siren(on, vol) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.so.frequency.setTargetAtTime(Math.floor(t * 2.2) % 2 ? 660 : 880, t, 0.04);
    this.sg.gain.setTargetAtTime(on ? 0.16 * vol : 0, t, 0.1);
  },
  // --- music: 4-bar loop, scheduled a little ahead of the audio clock
  musicTick(mode) {
    if (!this.ctx || !this.musicOn || this.muted || this.ctx.state !== 'running') return;
    const c = this.ctx, t = c.currentTime, race = mode === 'race', stepDur = 60 / (race ? 132 : 104) / 4;
    if (this.mNext < t) this.mNext = t + 0.06;
    const ROOT = [110, 87.31, 130.81, 98], THIRD = [1.1892, 1.26, 1.26, 1.26], M = this.mus;
    while (this.mNext < t + 0.3) {
      const i = this.mStep, bar = (i >> 4) & 3, s = i & 15, w = this.mNext, r = ROOT[bar], tones = [1, THIRD[bar], 1.4983, 2];
      if (race) {
        if (s % 4 === 0) this.tone(160, 42, 0.2, 0.9, 'sine', 0, M, w);
        if (s === 4 || s === 12) { this.burst(0.13, 2600, 1200, 0.42, 'bandpass', 0.8, M, w); this.tone(210, 150, 0.08, 0.3, 'triangle', 0, M, w); }
        if (s % 2 === 1) this.burst(0.035, 9000, 7000, 0.16, 'highpass', 0.7, M, w);
        if (s % 2 === 0) this.tone(r * (s % 8 === 6 ? 2 : 1), r * (s % 8 === 6 ? 2 : 1), stepDur * 1.7, 0.42, 'sawtooth', 0, M, w, 520);
        this.tone(r * 4 * tones[(s * 3 + bar) % 4], r * 4 * tones[(s * 3 + bar) % 4], stepDur * 0.9, 0.11, 'square', 0, M, w, 2600);
        if (s === 0 || s === 6 || s === 10) this.tone(r * 8 * tones[(bar + s) % 3], r * 8 * tones[(bar + s) % 3], stepDur * 3, 0.07, 'sawtooth', 0, M, w, 3200);
      } else {
        if (s === 0 || s === 8) this.tone(120, 45, 0.22, 0.5, 'sine', 0, M, w);
        if (s % 4 === 2) this.burst(0.03, 9000, 7000, 0.08, 'highpass', 0.7, M, w);
        if (s % 4 === 0) this.tone(r, r, stepDur * 3.6, 0.3, 'sawtooth', 0, M, w, 420);
        if (s % 2 === 0) this.tone(r * 4 * tones[(s / 2 + bar) % 4], r * 4 * tones[(s / 2 + bar) % 4], stepDur * 1.8, 0.09, 'triangle', 0, M, w, 2200);
      }
      this.mNext += stepDur; this.mStep = (i + 1) % 64;
    }
  },
};

/* ================= save (per-browser; falls back to memory) ================= */
// Accounts are local to this browser until a server exists: each has its own save, and a guest keeps the original one.
const USER = (() => { try { return localStorage.getItem('motobrawl.user') || ''; } catch (e) { return ''; } })();
const SAVE_KEY = USER ? 'motobrawl.v2:u:' + USER : 'motobrawl.v2';
const save = { lang: 'vi', cupId: 'dong', cup: null, cups: {}, laps: {}, dash: 'gp', dashes: { gp: true }, perf: false, tutDone: false, route: 'dalat', tourBy: {}, badges: {}, gear: {}, items: {}, rec: {}, stats: { ko: 0, wheelie: 0, races: 0, wins: 0, escapes: 0, km: 0 }, grudge: {}, boss: {}, touch: { scale: 0.85, pos: {}, tilt: false }, unlockAll: false, mode: 'race', style: 'm_moped', bikes: {}, tod: 'auto', wx: 'auto', gfx: 'hd', coins: 0, owned: { fist: true }, equip: 'fist', armor: 0, engine: 0, tires: 0, nitro: 0, paints: { red: true }, paint: 'red', best: {}, racers: 10, map: MAPS[0].id };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { /* storage unavailable */ }
/* bikes taken out of the game (Sport GP, Naked, Cruiser V-Twin): drop them from old saves and put the rider back on the starter bike */
const GONE_BIKES = ['sport', 'naked', 'cruiser']; const dropGone = () => { for (const k of GONE_BIKES) if (save.bikes) delete save.bikes[k]; if (GONE_BIKES.includes(save.style)) save.style = 'm_moped'; }; dropGone();
save.suits = save.suits || {}; save.suit = save.suit || 'stock'; save.chars = save.chars || {}; save.char = CHARS.some((q) => q.id === save.char) ? save.char : 'marine'; save.items = save.items || {}; if (save.gear && save.gear.sayain) { save.items.sayain = Math.max(save.items.sayain | 0, 3); delete save.gear.sayain; } // Sayain used to be bought once: old owners get three charges
// Everyone now starts on the 50cc; the scooter and dirt bike left the shop, so their price is handed back and a rider still on a removed or unbought bike moves to the starter.
if (!save.mig41) { save.mig41 = true; save.bikes = save.bikes || {}; if (save.bikes.scooter) { save.coins = (save.coins | 0) + 900; delete save.bikes.scooter; } if (save.bikes.dirt) { save.coins = (save.coins | 0) + 1800; delete save.bikes.dirt; }
  if (save.style === 'scooter' || save.style === 'dirt' || (save.style === 'sport' && !save.bikes.sport)) save.style = 'm_moped'; }
protect([...MAPS.map((m) => m.name), ...RIDERS, ...BOSSES, ...Object.values(ROUTES).flatMap((r) => r.rt.map((q) => q[0]))]);
setLang(save.lang); document.documentElement.lang = save.lang; watch();
let onPersist = null;
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } if (onPersist) onPersist(); };
if (!MAPS.some((m) => m.id === save.map)) save.map = MAPS[0].id;
save.racers = clamp(save.racers | 0, 4, 30);
const weapon = () => WEAPONS.find((w) => w.id === save.equip) || WEAPONS[0];
audio.sfxOn = save.sfx !== false; audio.musicOn = save.music !== false;
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, () => audio.start(), { capture: true, passive: true });
document.addEventListener('click', (ev) => { if (ev.target.closest('button')) audio.click(); }, true);

/* ================= entities ================= */
const BASE_V = 58, HALF = T.ROAD_HALF - 0.45, RH = T.ROAD_HALF, MAXR = 29;
// A map as it will be raced: the chosen time of day swaps the lighting theme and scales traffic.
const EFF = {};
setRoute(save.route);
const tourMap = () => tourStage(save.tour ? save.tour.stage | 0 : 0);
const destName = () => ROUTE[ROUTE.length - 1].name.replace('TP. ', '');
const trackOf = (m) => { if (m.path) T.setPath(m.path, m.wig); else T.setTrack(m.V, m.R, 30, m.wig); const S = T.planBridges(Array.isArray(m.biome) ? m.biome : [[0, m.biome || 'city']], (m.stops || []).map((q) => q[0] * T.LENGTH)); m._segs = S; T.setHeights((t) => { let b = S[0][1]; for (const q of S) if (t >= q[0]) b = q[1]; return b; }); };
function effMap(id) { const m = (id ? (id === 'phuot' ? tourMap() : MAPS.find((q) => q.id === id)) : save.mode === 'tour' ? tourMap() : save.mode === 'cup' ? MAPS.find((q) => q.id === cupDef().maps[cupState().i]) : MAPS.find((q) => q.id === save.map)) || MAPS[0], t = TIMES.find((q) => q.id === save.tod), theme = t && t.theme ? t.theme : m.theme; return (EFF[(m.key || m.id) + ':' + theme] ??= { ...m, theme, cars: m.cars * (THEME_CARS[theme] || 1) / (THEME_CARS[m.theme] || 1) }); }
const wxDef = () => WEATHERS.find((w) => w.id === (save.wx && save.wx !== 'auto' ? save.wx : map.weather || 'clear')) || WEATHERS[1];
function applyWeather() { if (!world) return; if (HD) { world.sun.shadow.mapSize.set(2048, 2048); } weather.set(world, wxDef()); }
weather.onThunder = (d) => setTimeout(() => audio.thunder(), d * 1000);
let VMAX = BASE_V, LAPS = 3, map = effMap(), world = null, nR = 9, maxLives = 5, maxHp = 100;
const f0 = T.makeFrame(), f1 = T.makeFrame(), f2 = T.makeFrame(), f3 = T.makeFrame();
const PCOL = { paint: 0xc8161d, accent: 0xf2f0ea, suit: 0x1a1a1d, suit2: 0xc8161d, helmet: 0xf2f0ea, hump: 0xf2f0ea };
function setPaintCols() { const pt = PAINTS.find((q) => q.id === save.paint) || PAINTS[0], light = pt.id === 'white' || pt.id === 'yellow'; Object.assign(PCOL, { paint: pt.hex, suit2: pt.id === 'black' ? 0x8a8d92 : pt.hex, accent: light ? 0x1a1a1d : 0xf2f0ea, hump: light ? 0x1a1a1d : 0xf2f0ea, helmet: pt.id === 'white' ? 0xc8161d : 0xf2f0ea }); if (save.char3d) Object.assign(PCOL, { suit: 0x15161a, suit2: 0x1e78e6, helmet: 0xe8eef6, hump: 0x1e78e6 }); /* the seated rider wears the uploaded character's colours */ }
setPaintCols();
const WCOL = { paint: 0xffffff, accent: 0x8f8f8f, suit: 0x1a1a1d, suit2: 0xffffff, helmet: 0xffffff, hump: 0x8f8f8f };
const RHEX = [0x2f6fe0, 0x23a35a, 0xf08a1c, 0x8a3fc0, 0xe8e6e0, 0xf2c230, 0x18b6c9, 0xd94a8c, 0x3a3a40, 0x8fd14f, 0xb5651d, 0x5f7fff];
const player = { s: 0, x: 3.4, v: 0, xv: 0, lean: 0, hp: 100, mode: 'ride', modeT: 0, bs: 0, bx: 0, bv: 0, bxv: 0, byaw: 0, bspin: 0, blean: 0, ry: 0, rvy: 0, rvs: 0, rvx: 0, tum: 0, wob: 0, scrapeT: 0, runPh: 0, runDir: 1, falls: 0, invuln: 0, atkT: -1, atkKind: 'hit', atkSide: 1, atkDone: false, cool: 0, kcool: 0, ko: 0, lap: 1, combo: 0, comboT: 0, yaw: 0, escapes: 0, nitro: 0.5, boost: false, bike: M.makeBike(PCOL, { player: true, tint: true, style: isGlb(save.style) ? 'sport' : save.style }) };
scene.add(player.bike.root);
let runner = M.makeRunner(PCOL); runner.grp.visible = false; scene.add(runner.grp);
// Uploaded 3D models: two bike bodies and a character. Each is fitted to the game's scale and heading once it has loaded.
const GLB2_YAW = Math.PI, CHAR_YAW = Math.PI; // which way each model faces in its file
const GLB = { glb: { url: 'bike.json', yaw: Math.PI, len: 2.08 }, glb2: { url: 'bike2.json', yaw: GLB2_YAW, len: 2.08 },
  m_moped: { url: 'b_moped.json', yaw: Math.PI, len: 1.86 }, m_kx: { url: 'b_kx.json', yaw: Math.PI, len: 1.82 }, m_ebike: { url: 'b_ebike.json', yaw: Math.PI, len: 1.9 },
  m_moto: { url: 'b_moto.json', yaw: Math.PI, len: 2.12 }, m_sport1: { url: 'b_sport1.json', yaw: Math.PI, len: 2.04 }, m_sport2: { url: 'b_sport2.json', yaw: 0, len: 2.08 }, m_r15: { url: 'b_r15.json', yaw: Math.PI, len: 1.98 }, m_r6: { url: 'b_r6.json', yaw: 0, len: 2.04 }, m_ex: { url: 'b_ex.json', yaw: 0, len: 1.96 }, m_sr: { url: 'b_sr.json', yaw: 0, len: 2.05 } }, glbScenes = {}, glbWait = {};
// Shop bikes are fetched the first time they are looked at or ridden, so the opening load stays the same size.
function needGlb(id, cb) { if (!GLB[id]) return; if (glbScenes[id]) { if (cb) cb(); return; } if (glbWait[id]) { if (cb) glbWait[id].push(cb); return; } glbWait[id] = cb ? [cb] : [];
  GL.load(GLB[id].url, (g) => { glbScenes[id] = fitModel(g, GLB[id].len, GLB[id].yaw, false); const q = glbWait[id]; glbWait[id] = null; if (save.style === id) applyPaint(); for (const f of q) f(); }, undefined, (e) => { glbWait[id] = null; window.__glbErr = String(e && (e.message || e)); }); }
let charScene = null;
// Some uploaded vehicles are rigged (bones for wheels and forks). A plain clone of a skinned mesh keeps pointing at the first copy's bones and so draws at the wrong place, so a vehicle's skin is frozen into ordinary geometry once, in its rest pose.
function bakeSkins(root) { root.updateMatrixWorld(true); const list = []; root.traverse((o) => { if (o.isSkinnedMesh) list.push(o); }); const v = new THREE.Vector3();
  for (const sk of list) { try { sk.skeleton.update(); const src = sk.geometry.attributes.position, out = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { v.fromBufferAttribute(src, i); sk.applyBoneTransform(i, v); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); if (sk.geometry.attributes.uv) geo.setAttribute('uv', sk.geometry.attributes.uv); if (sk.geometry.index) geo.setIndex(sk.geometry.index); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, sk.material); m.name = sk.name; m.position.copy(sk.position); m.quaternion.copy(sk.quaternion); m.scale.copy(sk.scale); sk.parent.add(m); sk.parent.remove(sk); } catch (e) { /* leave it as it was */ } }
  root.updateMatrixWorld(true); }
// Road vehicles arrive in dozens or hundreds of separate parts. Everything sharing a material is welded into one mesh, so a vehicle costs a handful of draw calls instead.
function mergeByMaterial(root) { root.updateMatrixWorld(true); const groups = new Map(), old = []; root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.geometry && o.geometry.attributes.position && !Array.isArray(o.material)) { old.push(o); const k = o.material.uuid; if (!groups.has(k)) groups.set(k, { mat: o.material, list: [] }); groups.get(k).list.push(o); } });
  if (!old.length) return; const made = []; // rebuilt even when nothing merges: files that share one vertex pool between parts otherwise keep every part's points in each mesh's bounds
  for (const { mat, list } of groups.values()) { const anyUv = list.some((o) => o.geometry.attributes.uv), geos = [];
    for (const o of list) { const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, sp = src.attributes.position, n = sp.count, P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = sp.getX(i); P[i * 3 + 1] = sp.getY(i); P[i * 3 + 2] = sp.getZ(i); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(P, 3)); if (anyUv) { const U = new Float32Array(n * 2), su = src.attributes.uv; if (su) for (let i = 0; i < n; i++) { U[i * 2] = su.getX(i); U[i * 2 + 1] = su.getY(i); } g2.setAttribute('uv', new THREE.BufferAttribute(U, 2)); }
      g2.applyMatrix4(o.matrixWorld); geos.push(g2); }
    const mg = mergeGeometries(geos, false); if (!mg) return; mg.computeVertexNormals(); const m = new THREE.Mesh(mg, mat); mat.flatShading = false; made.push(m); }
  for (const o of old) if (o.parent) o.parent.remove(o); for (const m of made) root.add(m); root.updateMatrixWorld(true); }
function fitModel(g, size, yaw, tall) {
  const m = g.scene; if (!tall) bakeSkins(m); m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()), k = size / (tall ? sz.y : Math.max(sz.x, sz.z)), wrap = new THREE.Group(), turn = new THREE.Group();
  m.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); turn.add(m); turn.scale.setScalar(k); if (!tall && sz.x > sz.z) turn.rotation.y = Math.PI / 2; turn.rotation.y += yaw; wrap.add(turn);
  m.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (!o.geometry.attributes.normal) { o.geometry.computeVertexNormals(); if (o.material) { o.material = o.material.clone(); o.material.flatShading = false; } } if (o.material) { o.material.envMapIntensity = 1.2; o.material.userData.base = o.material.color.clone(); } } });
  return wrap;
}
for (const id of ['m_moped', save.style]) needGlb(id, () => dressAll());
/* Christmas trees: one small model, drawn only where the rider can see it */
const XM_N = TOUCH ? 16 : 28; let xmasMesh = null, xmT = 0;
{ // three crossed cards carrying the three rendered views of the uploaded tree: looks like the model, costs six triangles
  const pos = [], uv = [], nor = [], idx = [];
  for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3, cx = Math.cos(a) * 0.75, cz = -Math.sin(a) * 0.75, o = i * 4; pos.push(-cx, -0.15, -cz, cx, -0.15, cz, cx, 2.1, cz, -cx, 2.1, -cz); uv.push(i / 3, 0, (i + 1) / 3, 0, (i + 1) / 3, 1, i / 3, 1); for (let k = 0; k < 4; k++) nor.push(Math.sin(a) * 0.5, 0.86, Math.cos(a) * 0.5); idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
  new THREE.TextureLoader().load(XMAS_IMG, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 }); xmasMesh = new THREE.InstancedMesh(geo, mat, XM_N); xmasMesh.count = 0; xmasMesh.frustumCulled = false; scene.add(xmasMesh); });
}
function updateXmas(dt) {
  if (!xmasMesh || !world || !world.xmas) return; xmT -= dt; if (xmT > 0) return; xmT = 0.3;
  const list = world.xmas, ps = player.s; let n = 0; const near = [];
  for (const q of list) { const d = T.OPEN ? q.s - ps : T.wrap(q.s - ps); if (d > -70 && d < 420) near.push([Math.abs(d), q]); }
  near.sort((a, b) => a[0] - b[0]); for (const [, q] of near) { if (n >= XM_N) break; xmasMesh.setMatrixAt(n++, q.m); }
  xmasMesh.count = n; xmasMesh.instanceMatrix.needsUpdate = true; xmasMesh.material.emissiveIntensity = world.night ? 0.5 : 0.42; // the picture already carries its own shading
}
/* Rigged riders: the player's and the rivals' characters, seated on the bike by aiming their bones at the seat, bars and pegs */
const RID = {}, RPOSE = { def: { seat: [0.8, 0.3], bar: [0.95, -0.5, 0.26], peg: [0.38, 0.22], lean: 0.7 }, m_ex: { seat: [0.77, 0.2], bar: [1.0, -0.45, 0.28], peg: [0.3, 0.06], lean: 0.25 }, m_moped: { seat: [0.74, 0.2], bar: [1.0, -0.42, 0.26], peg: [0.3, -0.08], lean: 0.12 }, m_kx: { seat: [0.86, 0.12], bar: [1.1, -0.42, 0.3], peg: [0.36, 0.06], lean: 0.2 }, m_ebike: { seat: [0.84, 0.12], bar: [1.08, -0.42, 0.3], peg: [0.36, 0.06], lean: 0.2 }, m_moto: { seat: [0.78, 0.22], bar: [1.02, -0.4, 0.3], peg: [0.32, 0], lean: 0.16 }, cruiser: { seat: [0.7, 0.3], bar: [1.0, -0.4, 0.32], peg: [0.34, -0.2], lean: 0.05 }, naked: { seat: [0.8, 0.26], bar: [1.0, -0.45, 0.3], peg: [0.36, 0.15], lean: 0.4 } };
const _ra = new THREE.Quaternion(), _rb = new THREE.Quaternion(), _rl = new THREE.Quaternion(), _rv = new THREE.Vector3(), _rw = new THREE.Vector3(), _rt = new THREE.Vector3(), _re = new THREE.Vector3(), _rs = new THREE.Vector3(), XAX = new THREE.Vector3(1, 0, 0);
function makeRig(def) {
  const o = SkeletonUtils.clone(def.scene); o.scale.multiplyScalar(def.k); o.position.y -= def.y0 * def.k; o.rotation.y = Math.PI; const mats = [];
  o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = !TOUCH; m.material = m.material.clone(); mats.push(m.material); } });
  const holder = new THREE.Group(); holder.add(o); holder.updateMatrixWorld(true); const B = {}, rq = {}, rp = {};
  for (const n of ['Hips', 'Spine02', 'neck', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot']) { const b = o.getObjectByName(n); if (!b) return null; B[n] = b; rq[n] = b.getWorldQuaternion(new THREE.Quaternion()); rp[n] = b.getWorldPosition(new THREE.Vector3()); }
  const sides = ['Left', 'Right'].map((sn) => ({ sn, sd: rp[sn + 'Arm'].x < 0 ? -1 : 1, a1: rp[sn + 'ForeArm'].distanceTo(rp[sn + 'Arm']), a2: rp[sn + 'Hand'].distanceTo(rp[sn + 'ForeArm']), l1: rp[sn + 'Leg'].distanceTo(rp[sn + 'UpLeg']), l2: rp[sn + 'Foot'].distanceTo(rp[sn + 'Leg']),
    dA: rp[sn + 'ForeArm'].clone().sub(rp[sn + 'Arm']).normalize(), dF: rp[sn + 'Hand'].clone().sub(rp[sn + 'ForeArm']).normalize(), dU: rp[sn + 'Leg'].clone().sub(rp[sn + 'UpLeg']).normalize(), dL: rp[sn + 'Foot'].clone().sub(rp[sn + 'Leg']).normalize() }));
  const mixer = new THREE.AnimationMixer(o), aR = mixer.clipAction(def.run);
  return { holder, o, B, rq, rp, sides, mats, mixer, aR, dur: def.run.duration || 1, on: false };
}
// turn a bone so that, in the rider's own frame, it carries the rotation R on top of its rest attitude
function rigSet(g, n, R) { const b = g.B[n]; _ra.identity(); for (let q = b.parent; q && q !== g.holder; q = q.parent) _ra.premultiply(q.quaternion); b.quaternion.copy(_ra.invert()).multiply(R).multiply(g.rq[n]); }
// two-bone reach from S to T: returns the middle joint in _re (bend pushed toward pole)
function rigBend(S, T, l1, l2, pole) { _rv.copy(T).sub(S); let d = _rv.length(); const mx = (l1 + l2) * 0.995; if (d > mx) { _rv.multiplyScalar(mx / d); d = mx; T.copy(S).add(_rv); } _rv.normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); _rw.copy(pole).addScaledVector(_rv, -pole.dot(_rv)); if (_rw.lengthSq() < 1e-6) _rw.set(0, 1, 0); _rw.normalize(); _re.copy(S).addScaledVector(_rv, a).addScaledVector(_rw, h); }
const _pole = new THREE.Vector3(), _S = new THREE.Vector3(), _T = new THREE.Vector3(), _d = new THREE.Vector3(), _d0 = new THREE.Vector3();
function poseRig(g, P, atkSide, atkK, raise, kickSide, kickK) {
  const rp = g.rp, hy = P.seat[0] - rp.Hips.y, hz = P.seat[1] - rp.Hips.z; g.holder.position.set(0, hy, hz);
  _rl.setFromAxisAngle(XAX, -P.lean); rigSet(g, 'Spine02', _rl); _rb.setFromAxisAngle(XAX, -P.lean * 0.3); rigSet(g, 'neck', _rb);
  for (const sd of g.sides) { const sn = sd.sn, s = sd.sd;
    // arm: shoulder follows the leaning chest, hand goes to the bar (or out for a punch, or up)
    _S.copy(rp[sn + 'Arm']).sub(rp.Spine02).applyQuaternion(_rl).add(rp.Spine02); _T.set(s * P.bar[2], P.bar[0] - hy, P.bar[1] - hz);
    const pk = (s === atkSide || atkSide === 2) ? atkK : 0; if (pk > 0) { _d.set(s * 0.62, 0.06, -0.14).add(_S); _T.lerp(_d, pk); } if (s === raise) { _d.set(s * 0.2, 0.55, -0.1).add(_S); _T.copy(_d); }
    rigBend(_S, _T, sd.a1, sd.a2, _pole.set(s * 0.6, -1, 0.35));
    _d.copy(_re).sub(_S).normalize(); _d0.copy(sd.dA).applyQuaternion(_rl); _rb.setFromUnitVectors(_d0, _d).multiply(_rl); rigSet(g, sn + 'Arm', _rb);
    _d.copy(_T).sub(_re).normalize(); _d0.copy(sd.dF).applyQuaternion(_rl); _rb.setFromUnitVectors(_d0, _d).multiply(_rl); rigSet(g, sn + 'ForeArm', _rb);
    // leg: hip stays on the seat, foot goes to the peg (or out for a kick)
    _S.copy(rp[sn + 'UpLeg']); _T.set(s * 0.2, P.peg[0] + 0.09 - hy, P.peg[1] - hz); const kk = s === kickSide ? kickK : 0; if (kk > 0) { _d.set(s * 0.72, -0.05, -0.18).add(_S); _T.lerp(_d, kk); }
    rigBend(_S, _T, sd.l1, sd.l2, _pole.set(s * 0.45, 0.35, -1));
    _d.copy(_re).sub(_S).normalize(); _rb.setFromUnitVectors(sd.dU, _d); rigSet(g, sn + 'UpLeg', _rb);
    _d.copy(_T).sub(_re).normalize(); _rb.setFromUnitVectors(sd.dL, _d); rigSet(g, sn + 'Leg', _rb); rigSet(g, sn + 'Foot', _rb.identity());
  }
}
// Recolouring a textured model: mode 0 dyes the dark cloth (rival riders), mode 1 dyes the lit paint and armour and leaves black parts alone (player's suit and bike). k = 0 switches it off.
function tintMat(m, col, mode, k) { if (!m.userData.tint) { const u = m.userData.tint = { c: { value: new THREE.Color() }, m: { value: 0 }, k: { value: 0 } };
    m.onBeforeCompile = (sh) => { sh.uniforms.uTint = u.c; sh.uniforms.uTintM = u.m; sh.uniforms.uTintK = u.k; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint; uniform float uTintM; uniform float uTintK;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float lm = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); vec3 dk = uTint * (0.32 + lm * 2.0); vec3 lt = uTint * (0.25 + lm * 1.15); float w = mix(1.0 - smoothstep(0.05, 0.22, lm), smoothstep(0.06, 0.2, lm), uTintM); diffuseColor.rgb = mix(diffuseColor.rgb, mix(dk, lt, uTintM), w * uTintK); }'); };
    m.customProgramCacheKey = () => 'tint2'; m.needsUpdate = true; }
  const u = m.userData.tint; u.c.value.copy(col); u.m.value = mode; u.k.value = k; }
// aim a two-bone limb: first bone along d1, second along d2 (rider's own frame); an end bone can follow the second
const _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _v5 = new THREE.Vector3();
function rigAim2(g, n1, n2, n3, r1, r2, d1, d2) { _q3.setFromUnitVectors(r1, d1); rigSet(g, n1, _q3); _v5.copy(r2).applyQuaternion(_q3); _q4.setFromUnitVectors(_v5, d2).multiply(_q3); rigSet(g, n2, _q4); if (n3) rigSet(g, n3, _q4); }
function rigTint(g, col, mode = 0, k = 1) { for (const m of g.mats) tintMat(m, col, mode, k); }
// seat a rigged rider on a bike in place of the built-in figure; the built-in arms stay as invisible carriers for the weapon
function dressRider(b, id, style) { const def = RID[id]; if (!def || b.man) return; const g = makeRig(def); if (!g) return; b.man = g; b.rp = RPOSE[style] || RPOSE.def; b.roll.add(g.holder);
  for (const q of b.riderParts) q.visible = false; for (const A of [b.armL, b.armR]) if (A) { if (A.weapon) { for (const ch of A.grp.children) if (ch !== A.weapon) ch.visible = false; } else A.grp.visible = false; } }
function dressRunner(r, id) { const def = RID[id]; if (!def || r.man) return; const g = makeRig(def); if (!g) return; for (const o of r.tilt.children) o.visible = false; r.man = g; r.tilt.add(g.holder); }
function riderShow(b, on) { if (b.man) { b.man.holder.visible = on; for (const A of [b.armL, b.armR]) if (A && A.weapon) A.grp.visible = on; } else for (const q of b.riderParts) q.visible = on; }
// rivals ride the 50cc too: its model goes over the built-in rival bike once it has loaded
function dressRigBike(g) { const sc = glbScenes.m_moped; if (!sc || g.mop) return; for (const o of g.bike.bodyParts) o.visible = false; const c = sc.clone(true); g.mopMats = []; c.traverse((o) => { if (o.isMesh) { const m0 = o.material; o.material = m0.clone(); o.material.userData.base = m0.color.clone(); g.mopMats.push(o.material); } }); g.bike.roll.add(c); g.mop = c; if (g.r) rigColor(g); }
function rigColor(g) { const col = g.r.col; if (g.mopMats) for (const m of g.mopMats) m.color.copy(m.userData.base).lerp(_rc.copy(m.userData.base).multiply(col), 0.8); if (g.bike.man) rigTint(g.bike.man, col); if (g.run.man) rigTint(g.run.man, col); }
const _rc = new THREE.Color(); let RIGS = null;
function paintPlayer() { const su = SUITS.find((q) => q.id === save.suit) || SUITS[0], k = su.id === 'stock' ? 0 : 0.85; _rc.set(su.hex); if (player.bike.man) rigTint(player.bike.man, _rc, 1, k); if (runner.man) rigTint(runner.man, _rc, 1, k);
  const pt = PAINTS.find((q) => q.id === save.paint); if (player.bike.glb) { _rc.set(pt ? pt.hex : 0xffffff); player.bike.glb.traverse((o) => { if (o.isMesh) tintMat(o.material, _rc, 1, pt && !bikeDef().noPaint ? 0.8 : 0); }); } warmN = 4; }
let warmN = 4;
function dressAll() { dressRider(player.bike, myChar(), save.style); dressRunner(runner, myChar()); paintPlayer(); if (RIGS) for (const g of RIGS) { dressRider(g.bike, 'cyber', 'm_moped'); dressRunner(g.run, 'cyber'); dressRigBike(g); if (g.r) rigColor(g); } }
const ridWait = {};
// Riders load on first need. Each is scaled so the head joint sits at the same height: hats, horns and helmets then do not shrink the body under them.
function needRid(id, cb) { if (RID[id]) return; if (ridWait[id]) { if (cb) ridWait[id].push(cb); return; } ridWait[id] = cb ? [cb] : [];
  GL.load('r_' + id + '.json', (g) => { const sc = g.scene; sc.updateMatrixWorld(true); const box = new THREE.Box3(); sc.traverse((m) => { if (m.isSkinnedMesh) { if (!m.geometry.attributes.normal) { m.geometry.computeVertexNormals(); m.material.flatShading = false; m.material.needsUpdate = true; } m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
    const h = Math.max(1e-4, box.max.y - box.min.y), hb = sc.getObjectByName('Head'), hy = hb ? hb.getWorldPosition(new THREE.Vector3()).y - box.min.y : h * 0.87; let k = 1.5 / Math.max(1e-4, hy); if (h * k > 2.1) k = 2.1 / h; if (h * k < 1.5) k = 1.5 / h;
    RID[id] = { scene: sc, run: g.animations.find((a) => a.name === 'run') || g.animations[0], k, y0: box.min.y }; const q = ridWait[id]; ridWait[id] = null; if (id === save.char && id !== 'marine') applyPaint(); else dressAll(); for (const f of q) f();
  }, undefined, () => { ridWait[id] = null; }); }
const myChar = () => (RID[save.char] ? save.char : 'marine');
needRid('marine'); needRid('cyber'); needRid(save.char);
function isGlb(st) { return st === 'glb' || st === 'glb2' || String(st).slice(0, 2) === 'm_'; }
function dressGlb(b) { const sc = glbScenes[save.style]; if (!isGlb(save.style) || !sc) return; for (const o of b.bodyParts) o.visible = false; const c = sc.clone(true); c.traverse((o) => { if (o.isMesh) { const m0 = o.material; o.material = m0.clone(); o.material.userData.base = m0.color.clone(); } }); b.roll.add(c); b.glb = c; if (b.tail) b.tail.scale.setScalar(0.001); }
// On foot the uploaded character replaces the built-in figure. It has no skeleton, so it keeps its pose and only leans, bobs and turns.
function dressChar(r) { if (!save.char3d || !charScene) return; for (const o of r.tilt.children) o.visible = false; const c = charScene.clone(true); r.tilt.add(c); r.char = c; }
const lv = (id) => { const n = save[id] | 0; return n <= 3 ? n : 3 + (n - 3) * 0.5; };
const cupDef = () => CUPS.find((c) => c.id === save.cupId) || CUPS[0];
const cupState = () => { const c = cupDef(); if (!save.cup || save.cup.id !== c.id || save.cup.i >= c.maps.length) save.cup = { id: c.id, i: 0, me: 0, pts: [] }; return save.cup; };
const inCup = () => save.mode === 'cup' && map && !map.mode;
const lapsOf = (m) => (m.mode ? 1 : save.mode === 'cup' ? m.laps : clamp(save.laps[m.id] | 0 || m.laps, 1, m.laps * 2));
const bikeDef = () => BIKES.find((q) => q.id === save.style) || BIKES[0];
function applyPaint() { needGlb(save.style); needRid(save.char); setTimeout(() => { if (cheat.ghost && window.__ghostOn) window.__ghostOn(); }, 0); setPaintCols(); scene.remove(player.bike.root, runner.grp); player.bike = M.makeBike(PCOL, { player: true, tint: true, style: isGlb(save.style) ? 'sport' : save.style }); dressGlb(player.bike); scene.add(player.bike.root); runner = M.makeRunner(PCOL); dressAll(); runner.grp.visible = false; scene.add(runner.grp); }
const rivals = [];
for (let i = 0; i < MAXR; i++) rivals.push({ i, s: 0, x: 0, v: 0, base: 0, tx: 0, pref: 0, state: 'off', t: 0, hp: 2, aggro: 0, adj: 0, wind: -1, atkCool: 0, lean: 0, think: 0, spin: 0, fin: false, dmg: 0, col: new THREE.Color(RHEX[i % RHEX.length]).offsetHSL((i / RHEX.length | 0) * 0.04, 0, 0), rig: null });
const RIG_N = TOUCH ? 3 : 6;
const rigs = [];
for (let i = 0; i < RIG_N; i++) { const b = M.makeBike(WCOL, { tint: true, style: i % 3 === 1 ? 'cruiser' : 'sport' }); b.root.visible = false; scene.add(b.root); const rn = M.makeRunner(WCOL); rn.grp.visible = false; scene.add(rn.grp); rigs.push({ bike: b, r: null, run: rn, jets: null }); }
RIGS = rigs; dressAll();
const lod = new THREE.InstancedMesh(M.bikeLodGeo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.1 }), MAXR);
lod.castShadow = !TOUCH; lod.frustumCulled = false; scene.add(lod);
rivals.forEach((r) => lod.setColorAt(r.i, r.col));

// every car on the road is one of the uploaded models now; only the bus and the plank lorry keep the built-in shapes
const CAR_TYPES = ['sedan', 'sedan', 'hatch', 'hatch', 'taxi', 'taxi', 'suv', 'suv', 'van', 'van', 'bus', 'truck', 'truck'];
const CAR_COLS = { default: [0xf1f1ee, 0xb9bcc0, 0x1c1c1f, 0x6b6f75, 0x8f1b1b, 0x1f4b8f, 0xd7d2c4, 0x2f3e36], taxi: [0xf1f1ee, 0x2a9d6a, 0xe0b020], bus: [0x1f8f98], truck: [0x1f4b8f, 0xf1f1ee, 0xb3261e, 0x3d7a4a] };
const NCMAX = TOUCH ? 16 : 26, NCBASE = TOUCH ? 9 : 15;
let NC = NCBASE;
const cars = [];
for (let i = 0; i < NCMAX; i++) {
  const grp = new THREE.Group(), paint = new THREE.Mesh(undefined, undefined), detail = new THREE.Mesh(undefined, M.MAT.carDetail);
  paint.castShadow = !TOUCH; grp.add(paint, detail); grp.visible = false; scene.add(grp);
  cars.push({ on: false, s: 0, x: 0, lane: 0, v: 0, vv: 0, dir: i % 2 ? -1 : 1, grp, paint, detail, halfLen: 2.3, halfW: 0.9, prevDs: 0, honked: false });
}
// The airport stairs truck: ride up the steps from the back and launch off the platform over its cab.
// Shape in metres along the truck (rel = distance ahead of its centre): steps from the tail up to RT, then a flat platform to the nose.
const RAMP = { HL: 3.39, HW: 1.23, H: 3.55, R0: -3.75, RT: 1.15, VMIN: 6, VYMAX: 9.5 };
/* uploaded vehicle models, used in place of the built-in shapes; several models share one kind of traffic */
const VEH = { taxi: ['v_tx1', 'v_tx2', 'v_tx3'], sedan: ['v_atomic'], hatch: ['v_sport', 'v_gt3'], tuk: ['v_tuk'], suv: ['v_suv1', 'v_suv2', 'v_suv3', 'v_suv4', 'v_suv5', 'v_suv6', 'v_rapr'], van: ['v_van1', 'v_van2', 'v_van3', 'v_van4', 'v_van5'], truck: ['v_trk1', 'v_trk2', 'v_trk3', 'v_trk4', 'v_trk5', 'v_semi'], amb: ['v_am1', 'v_am2', 'v_am3', 'v_am4'], bus: ['v_bus1', 'v_bus2', 'v_bus3', 'v_bus4'] }, vehScenes = {};
let stairsScene = null;
const FITL = { v_am1: -5.4, v_am2: -5.0, v_am3: 6.4, v_am4: -6.0, v_tx1: 4.8, v_tx2: 4.6, v_tx3: -4.4, v_gt3: 4.7, v_rapr: -5.9, v_pol1: 4.7, v_pol2: 4.4, v_pol3: 4.8, v_suv1: 4.6, v_suv2: 4.7, v_suv3: 4.4, v_suv4: 4.5, v_suv5: -4.5, v_suv6: 4.7, v_van1: 4.4, v_van2: -4.7, v_van3: 5.5, v_van4: 4.8, v_van5: 4.4, v_bus1: 10.5, v_bus2: -10.5, v_bus3: 7, v_bus4: 11.5, v_trk1: 8.6, v_trk2: 8.3, v_trk3: 7.4, v_trk4: 9.5, v_trk5: 8.5 }; // models that do not come in metres are sized to a real length
// bounds of what is actually drawn: stray helper lines and empties in a file must not size or lift the model
function meshBox(root) { root.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); root.traverse((o) => { if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } }); return b; }
function prepModel(g, len) { let sc = g.scene; bakeSkins(sc); if (!sc.parent) { sc.position.set(0, 0, 0); sc.rotation.set(0, 0, 0); sc.scale.set(1, 1, 1); } mergeByMaterial(sc); if (len) { sc.updateMatrixWorld(true); const b0 = meshBox(sc), s0 = b0.getSize(new THREE.Vector3()), k = Math.abs(len) / Math.max(s0.x, s0.z, 1e-6), w = new THREE.Group(); sc.position.set(-(b0.min.x + b0.max.x) / 2, -b0.min.y, -(b0.min.z + b0.max.z) / 2); const t = new THREE.Group(); t.add(sc); t.scale.setScalar(k); if (s0.x > s0.z) t.rotation.y = Math.PI / 2; if (len < 0) t.rotation.y += Math.PI; w.add(t); w.updateMatrixWorld(true); sc = w; }
  const box = meshBox(sc), sz = box.getSize(new THREE.Vector3()); sc.rotation.y = Math.PI; /* the models face +z, the game drives towards -z */ sc.traverse((o) => { if (o.isMesh) { o.castShadow = !TOUCH; o.frustumCulled = false; if (!o.geometry.attributes.normal) { o.geometry.computeVertexNormals(); if (o.material) { o.material.flatShading = false; o.material.needsUpdate = true; } } if (o.material) o.material.envMapIntensity = 0.6; } }); const holder = new THREE.Group(); holder.add(sc); return { scene: holder, halfLen: sz.z / 2, halfW: sz.x / 2, top: sz.y }; }
const VEH_FIRST = ['v_tx2', 'v_atomic', 'v_sport', 'v_suv1', 'v_van5', 'v_bus1', 'v_trk3']; // the lightest of each kind: enough to fill the road while the rest arrive
for (const t of Object.keys(VEH)) for (const f of VEH[t]) GL.load(f + '.json', (g) => { { const vs = prepModel(g, FITL[f]); vs.f = f; (vehScenes[t] || (vehScenes[t] = [])).push(vs); } if ((t === 'tuk' || t === 'amb') && !CAR_TYPES.includes(t)) CAR_TYPES.push(t); for (const c of cars) if (c.type === t && !c.ramp && !c.model) wearModel(c); if (t === 'truck') dressZones(); if (t === 'taxi' || t === 'bus') placeStops(); }, undefined, (e) => { window.__vehErr = t + ': ' + String(e && (e.stack || e.message || e)).slice(0, 300); }, VEH_FIRST.includes(f) ? 0 : ['v_gt3', 'v_rapr', 'v_bus4', 'v_suv5', 'v_bus3', 'v_trk4', 'v_trk5'].includes(f) ? 6 : 4);
GL.load('v_stairs.json', (g) => { stairsScene = prepModel(g); }, undefined, () => {}, 2);
let ambNearG = 1e9;
/* which ambulance suits where: the wartime one out in the country and on the passes, the boxy van and the modern one in town, the long white one by the sea */
const AMB_BY = { rural: ['v_am1'], pass: ['v_am1', 'v_am4'], coast: ['v_am4', 'v_am2'], city: ['v_am2', 'v_am3'], bridge: ['v_am3', 'v_am4'] };
/* flat out on nitro or Sayain the road goes by several times faster, so traffic is recycled several times as often: keep the work per recycled car small */
const hiSpeed = () => { try { return player.say > 0 || player.boost || player.v > 75; } catch (e) { return false; } };
function wearModel(c) { let list = !c.ramp && vehScenes[c.type]; if (list && c.type === 'amb' && world) { const want = AMB_BY[world.biomeAt(player.s + 250)] || [], fit = list.filter((q) => want.includes(q.f)); if (fit.length) list = fit; } let vs = list && list.length ? pick(list) : null; if (vs && c.model && c.modelF && hiSpeed()) { const same = list.find((q) => q.f === c.modelF); if (same) { c.paint.visible = c.detail.visible = false; c.halfLen = same.halfLen; c.halfW = same.halfW; c.top = same.top; return; } } if (c.model) { c.grp.remove(c.model); c.model = null; c.modelF = null; } if (!vs) return; c.model = vs.scene.clone(true); c.modelF = vs.f; c.grp.add(c.model); c.paint.visible = c.detail.visible = false; c.halfLen = vs.halfLen; c.halfW = vs.halfW; c.top = vs.top; }
function dressCar(c, forced) {
  const ramp = !forced && !!stairsScene && c.dir > 0 && Math.random() < 0.17 && !cars.some((o) => o !== c && o.ramp && o.on);
  c.ramp = ramp; c.told = false; c.paint.visible = c.detail.visible = !ramp; if (c.rampG) c.rampG.visible = ramp;
  if (ramp) { if (!c.rampG) { c.rampG = stairsScene.scene.clone(true); c.grp.add(c.rampG); } c.type = 'ramp'; c.halfLen = RAMP.HL; c.halfW = RAMP.HW; c.lane = pick([1.7, 5.1]); c.x = c.lane; c.v = c.vv = rand(9.5, 12.5); wearModel(c); return; }
  let type = forced || (c.model && c.modelF && c.type && !c.amb && hiSpeed() ? c.type : pick(CAR_TYPES));
  /* an ambulance is an event, not ordinary traffic: one at a time, and only now and then */
  if (!forced && type === 'amb' && (cars.some((o) => o !== c && o.on && o.amb) || Math.random() > 0.4)) type = pick(CAR_TYPES.filter((t) => t !== 'amb'));
  if (!forced && VEH[type] && !vehScenes[type]) { const ready = Object.keys(vehScenes); if (ready.length) type = pick(ready); } // never fall back to the old shape once any model is in
  const g = M.carGeometry(type === 'tuk' ? 'hatch' : type === 'amb' ? 'van' : type);
  c.type = type; c.halfLen = g.halfLen; c.halfW = g.halfW;
  c.top = type === 'bus' || type === 'truck' ? 3.1 : 1.5;
  c.paint.geometry = g.paintGeo; c.detail.geometry = g.detailGeo;
  c.paint.material = M.paintMat(pick(CAR_COLS[type] || CAR_COLS.default));
  const big = type === 'bus' || type === 'truck' || type === 'amb';
  c.lane = c.dir * (big ? 5.1 : pick([1.7, 5.1])); c.x = c.lane + rand(-0.2, 0.2);
  c.v = c.vv = big ? rand(11, 15) : rand(13, 21);
  if (type === 'tuk') { c.lane = c.dir * 5.1; c.x = c.lane + rand(-0.2, 0.2); c.v = c.vv = rand(8.5, 11.5); }
  c.amb = type === 'amb'; if (c.amb) { c.lane = c.dir * pick([1.7, 5.1]); c.x = c.lane; c.v = c.vv = rand(31, 37); c.ambT = rand(1.5, 4); c.top = 2.6; }
  wearModel(c);
}
const inZone = (s, x, pad = 0) => { if (!world) return null; const sm = ((s % T.LENGTH) + T.LENGTH) % T.LENGTH; for (const z of world.zones) if (sm > z.s0 - pad && sm < z.s1 + pad && Math.abs(x - z.xc) < z.hw + 0.3) return z; return null; };
function spawnCar(c, a, b) {
  dressCar(c);
  for (let tries = 0; tries < 14; tries++) {
    c.s = player.s + rand(a, b);
    if (!inZone(c.s, c.x, 20) && !cars.some((o) => o !== c && o.on && Math.abs(o.x - c.x) < 2 && Math.abs(o.s - c.s) < 22)) break;
  }
  c.prevDs = c.s - player.s; c.honked = false;
  // surprises, all rare: a drunk driver, a car that will turn at the next junction, a sudden stop to let someone cross
  c.drunk = !c.amb && Math.random() < 0.045; c.ph = Math.random() * 6.28; c.warned = false; c.wantTurn = !c.drunk && !c.amb && c.type !== 'bus' && Math.random() < 0.09 ? (Math.random() < 0.5 ? 1 : -1) : 0; c.turn = 0; c.yawX = 0; c.ram = null; c.wreckT = 0; c.unw = false; c.wy = 0; c.stopT = 0; c.evT = rand(8, 30); c.blink = 0; c.braking = false;
}
const copCar = M.makePolice();
const copMoto = (() => {
  const b = M.makeBike({ paint: 0xf4f4f2, accent: 0x1d57b8, suit: 0x1b2742, suit2: 0x1d57b8, helmet: 0xf4f4f2, hump: 0xf2c230 }, { style: 'cruiser' }), grp = new THREE.Group(); grp.add(b.root);
  const mk = (hex, x) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.13), new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0 })); m.position.set(x, 1.1, 0.8); grp.add(m); return m; };
  return { grp, red: mk(0xff2020, -0.13), blue: mk(0x2a50ff, 0.13), halfLen: 1.1, halfW: 0.42, top: 1.15, bike: b };
})();
const cop = { on: false, state: 'off', kind: 'car', tg: -1, s: 0, x: 0, v: 0, hp: 4, t: 0, dur: 30, ram: 0, yaw: 0, chit: 0, rhit: 0, near: 0, o: copCar };
let patrolT = 40;
for (const o of [copCar, copMoto]) { o.grp.visible = false; scene.add(o.grp); }
/* ---- nitro: twin flame jets with shock diamonds, a white-hot core, nozzle bloom, a blue wash on the road and an ignition ring ---- */
let nitroPow = 0, nitroBurst = 0, nitroRing = 9;
const nitro = (() => {
  const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.visible = false; scene.add(grp);
  const mkMat = (core) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { uT: { value: 0 }, uP: { value: 0 }, uCore: { value: core ? 1 : 0 } },
    vertexShader: `uniform float uT, uP; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; float v = 1.0 - uv.y; float w = 1.0 + 0.16 * sin(uT * 34.0 + v * 15.0) * v + 0.1 * sin(uT * 61.0 + v * 31.0) * v; p.xy *= w * (0.55 + 0.45 * uP); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uT, uP, uCore; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float v = clamp(1.0 - vUv.y, 0.0, 1.0);                  // 0 at the nozzle, 1 at the tip
        float fl = n(vec2(vUv.x * 9.0, v * 7.0 - uT * 16.0));     // streaks racing down the jet
        float dia = pow(max(0.0, sin(v * 21.0 - 0.6)), 7.0) * (1.0 - v) * (1.0 - v); // shock diamonds
        vec3 hot = vec3(0.95, 0.98, 1.0), blue = vec3(0.16, 0.55, 1.0), vio = vec3(0.5, 0.2, 1.0), amber = vec3(1.0, 0.55, 0.15);
        vec3 c = mix(mix(hot, blue, smoothstep(0.0, 0.28, v)), vio, smoothstep(0.45, 1.0, v));
        c = mix(c, amber, smoothstep(0.8, 1.0, v) * 0.55 * fl) + hot * dia * 1.6;
        vec3 rb = 0.5 + 0.5 * cos(6.2832 * (v * 1.5 - uT * 1.6 + vUv.x) + vec3(0.0, 2.094, 4.188)); // rainbow bands racing down the jet
        c = mix(c, rb * 1.25, smoothstep(0.06, 0.3, v) * 0.85) + hot * dia;
        c = mix(c, hot, uCore);
        float a = pow(1.0 - v, mix(1.25, 0.8, uCore)) * (0.55 + 0.6 * fl) * smoothstep(0.0, 0.05, v + 0.03) + dia;
        gl_FragColor = vec4(max(c, vec3(0.0)) * (1.3 + uCore), clamp(a * uP, 0.0, 1.0));
      }`,
  });
  const cone = (r) => new THREE.ConeGeometry(r, 1, 18, 10, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const jets = [], mo = mkMat(false), mc = mkMat(true), dot = TX.dotTexture();
  for (let i = 0; i < 2; i++) { const o = new THREE.Mesh(cone(0.17), mo), c = new THREE.Mesh(cone(0.045), mc), g = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0x66b8ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); o.frustumCulled = c.frustumCulled = false; o.renderOrder = c.renderOrder = 5; grp.add(o, c, g); jets.push({ o, c, g }); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 40), new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); ring.frustumCulled = false; grp.add(ring);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: dot, color: 0x2f8cff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); pool.frustumCulled = false; pool.visible = false; scene.add(pool);
  return { grp, jets, ring, pool, mo, mc };
})();
const rivalJet = nitro.mo.clone(); rivalJet.uniforms.uP.value = 1;
// where the exhausts end on each bike, in the bike's own frame: [side, height, back]
const NOZ = { sport: [[-0.075, 1.0, 1.0], [0.075, 1.0, 1.0]], naked: [[-0.075, 1.0, 1.0], [0.075, 1.0, 1.0]], dirt: [[0.17, 0.98, 0.8], [0.17, 0.98, 0.8]], cruiser: [[0.25, 0.33, 1.0], [0.25, 0.44, 1.02]], scooter: [[0.2, 0.44, 0.92], [0.2, 0.44, 0.92]], glb: [[-0.12, 0.62, 0.95], [0.12, 0.62, 0.95]], glb2: [[-0.1, 0.5, 0.9], [0.1, 0.5, 0.9]] };
let bfN = 0, bfT = 0, bfWas = false, bfF = 0, bfSide = 0;
/* the backfire flame itself: a short tongue of fire out of the pipe, orange outside and white-yellow inside, that flashes for a few frames per pop */
const bfire = (() => { const grp = new THREE.Group(); grp.matrixAutoUpdate = false; grp.visible = false; scene.add(grp);
  const mk = (r, hex) => { const g = new THREE.ConeGeometry(r, 1, 10, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.frustumCulled = false; grp.add(m); return m; };
  const o = mk(0.075, 0xff5a10), c = mk(0.04, 0xfff0a0), ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); ball.frustumCulled = false; grp.add(ball);
  return { grp, o, c, ball }; })();
function updateNitroFx(dt, t) {
  rivalJet.uniforms.uT.value = t;
  if (state === 'countdown') warmT += dt; else warmT = 0;
  const p = player, on = (p.boost && p.mode === 'ride' && state === 'play') || (state === 'countdown' && warmT > 0.25 && warmT < 1.3);
  if (on && nitroPow < 0.05) { nitroRing = 0; nitroBurst = 1; for (let i = 0; i < 3; i++) sparkAt(p.s - 1.2, p.x, 0.8, 14, i ? 0x7cc8ff : 0xffffff, 9, 0.45, p.v * 0.5); }
  if (!on && nitroPow > 0.6) { sparkAt(p.s - 1.2, p.x, 0.8, 10, 0xffa040, 5, 0.3, p.v * 0.6); audio.burst(0.12, 900, 200, 0.5, 'lowpass', 1); } // after-burn pop
  /* backfire: shut the throttle and brake hard at speed and unburnt fuel pops in the pipe - a few flame bursts with a crack each, more of them the faster the bike was going */
  { const hard = state === 'play' && p.mode === 'ride' && key.down && !p.boost;
    if (hard && !bfWas && p.v > 27) { bfN = 2 + Math.min(4, Math.floor((p.v - 27) / 9)) + (Math.random() < 0.5 ? 1 : 0); bfT = 0.05; }
    bfWas = hard; if (!hard || p.v < 12) bfN = 0;
    if (bfN > 0) { bfT -= dt; if (bfT <= 0) { bfN--; bfT = rand(0.07, 0.22); const big = Math.random() < 0.4, sd = Math.random() < 0.5 ? -0.14 : 0.14, back = p.v * 0.55;
      sparkAt(p.s - 1.25, p.x + sd, 0.62, big ? 16 : 9, 0xff7a18, big ? 5 : 3.2, big ? 0.3 : 0.2, back); sparkAt(p.s - 1.15, p.x + sd, 0.62, big ? 9 : 5, 0xffe27a, 2.2, 0.16, back); sparkAt(p.s - 1.1, p.x + sd, 0.62, 3, 0x9fd0ff, 1.4, 0.1, back);
      bfF = big ? 1 : 0.7; bfSide = Math.random() < 0.5 ? 0 : 1;
      audio.burst(big ? 0.09 : 0.06, big ? 2600 : 3400, 260, big ? 0.85 : 0.55, 'lowpass', 1); audio.tone(big ? 150 : 190, 60, 0.09, big ? 0.5 : 0.3, 'triangle'); trauma = Math.max(trauma, big ? 0.16 : 0.08); } } }
  bfF = Math.max(0, bfF - dt * 7); bfire.grp.visible = bfF > 0.02 && p.mode === 'ride';
  if (bfire.grp.visible) { p.bike.roll.updateWorldMatrix(true, false); bfire.grp.matrix.copy(p.bike.roll.matrixWorld); bfire.grp.matrixWorldNeedsUpdate = true; const nz = NOZ[save.style] || NOZ.sport, q = nz[bfSide] || nz[0], L = (0.35 + 0.75 * bfF) * (0.85 + 0.3 * Math.random());
    bfire.o.position.set(q[0], q[1], q[2]); bfire.c.position.set(q[0], q[1], q[2]); bfire.ball.position.set(q[0], q[1], q[2] + 0.1); bfire.o.scale.set(1 + 0.5 * bfF, 1 + 0.5 * bfF, L); bfire.c.scale.set(1, 1, L * 0.6); bfire.ball.scale.setScalar(0.6 + 0.9 * bfF); bfire.o.material.opacity = Math.min(1, bfF * 1.6); bfire.c.material.opacity = Math.min(1, bfF * 2); bfire.ball.material.opacity = bfF * 0.8; }
  nitroPow = damp(nitroPow, on ? 1 : 0, on ? 14 : 7, dt); nitroBurst = Math.max(0, nitroBurst - dt * 2.2); nitroRing += dt;
  const vis = nitroPow > 0.01 || nitroRing < 0.45; nitro.grp.visible = vis; nitro.pool.visible = nitroPow > 0.01;
  document.body.classList.toggle('nitro', on);
  if (!vis) return;
  p.bike.roll.updateWorldMatrix(true, false); nitro.grp.matrix.copy(p.bike.roll.matrixWorld); nitro.grp.matrixWorldNeedsUpdate = true;
  nitro.mo.uniforms.uT.value = nitro.mc.uniforms.uT.value = t; nitro.mo.uniforms.uP.value = nitro.mc.uniforms.uP.value = nitroPow;
  const noz = NOZ[save.style] || NOZ.sport, L = (1.7 + 1.5 * (p.v / VMAX) + 1.4 * nitroBurst) * (0.9 + 0.1 * Math.sin(t * 47));
  nitro.jets.forEach((j, i) => { const q = noz[i]; j.o.position.set(q[0], q[1], q[2]); j.c.position.set(q[0], q[1], q[2]); j.o.scale.set(1 + nitroBurst, 1 + nitroBurst, L); j.c.scale.set(1, 1, L * 0.42); j.g.position.set(q[0], q[1], q[2] + 0.05); j.g.scale.setScalar((0.55 + 0.25 * Math.sin(t * 53 + i) + 0.9 * nitroBurst) * nitroPow + 0.001); j.g.material.opacity = nitroPow; });
  { const hu = (t * 0.9) % 1; nitro.jets.forEach((j, i) => j.g.material.color.setHSL((hu + i * 0.5) % 1, 1, 0.62)); nitro.ring.material.color.setHSL((hu + 0.3) % 1, 1, 0.7); nitro.pool.material.color.setHSL(hu, 1, 0.55); if (on && Math.random() < dt * 60) sparkAt(p.s - 1.6, p.x + rand(-0.25, 0.25), 0.7, 1, pc.setHSL(Math.random(), 1, 0.6).getHex(), 2.5, 0.5, p.v * 0.75); }
  const rk = clamp(nitroRing / 0.45, 0, 1), q0 = noz[0]; nitro.ring.position.set(0, q0[1], q0[2] + 0.2 + rk * 1.4); nitro.ring.scale.setScalar(0.25 + rk * 2.6); nitro.ring.material.opacity = (1 - rk) * 0.9;
  T.frame(p.s - 2.6, f1); nitro.pool.position.copy(f1.pos).addScaledVector(f1.right, p.x); nitro.pool.position.y = f1.pos.y + 0.03; nitro.pool.rotation.y = -f1.h; nitro.pool.scale.set(4.2, 1, 7 + 3 * nitroBurst); nitro.pool.material.opacity = 0.42 * nitroPow * (0.85 + 0.15 * Math.sin(t * 40));
}
const copPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.dotTexture(), color: 0xff2020, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
copPool.scale.set(15, 1, 15); copPool.visible = false; copPool.renderOrder = 4; scene.add(copPool);
const PED_N = TOUCH ? 4 : 5, DOG_N = 2;
const SHIRTS = [0xf2f2f2, 0xe8b4b4, 0xb7d3ef, 0xf3e3a0, 0xbfe3c4, 0xd9c2ef, 0xf0c9a0];
const peds = [], dogs = [], cows = [], BUF_YAW = Math.PI / 2;
/* everyday two-wheelers sharing the road: ride-hail scooters (alone or with a passenger), delivery riders, kids on bicycles */
const logoMat = new THREE.MeshStandardMaterial({ map: M.logoAtlas(), roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const MOV_N = TOUCH ? 7 : 11, movers = [], moverMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.08 });
for (let i = 0; i < MOV_N; i++) { const mesh = new THREE.Mesh(M.moverGeo('hailA'), moverMat); mesh.castShadow = !TOUCH; mesh.visible = false; scene.add(mesh); const logo = new THREE.Mesh(M.moverLogoGeo('hailA'), logoMat); mesh.add(logo); movers.push({ logo, on: false, s: 0, x: 0, v: 10, vv: 10, dir: 1, kind: 'hailA', ph: 0, down: 0, lean: 0, mesh }); }
function spawnMover(q, a, b) {
  q.on = false; q.mesh.visible = false; q.wait = 0;
  for (let t = 0; t < 5; t++) {
    const dir = Math.random() < 0.72 ? 1 : -1, s0 = player.s + (dir > 0 ? rand(a, b) : rand(Math.max(a, 200), b + 250)), bz = world.biomeAt(s0), cfg = MOVERS[bz] || MOVERS.city;
    // density follows the stretch of road and the hour: quiet on the pass and late at night
    let act = 0; for (const o of movers) if (o.on) act++;
    if (act >= Math.max(1, Math.round(MOV_N * cfg.dens * (bioK() + 0.15) * (map.theme === 'night' ? 0.5 : map.theme === 'dawn' ? 0.8 : 1)))) break;
    let tot = 0; for (const m of cfg.mix) tot += m[1]; let r = Math.random() * tot, kind = cfg.mix[0][0]; for (const m of cfg.mix) { r -= m[1]; if (r <= 0) { kind = m[0]; break; } }
    if (kind === 'kid' && (map.theme === 'night' || dir < 0)) kind = 'hailA';
    const x = dir * (HALF - (kind === 'kid' ? 0.6 : rand(0.7, 1.5)));
    if (inZone(s0, x, 14) || movers.some((o) => o !== q && o.on && Math.abs(o.s - s0) < 9 && o.dir === dir)) continue;
    Object.assign(q, { on: true, s: s0, x, lane: x, dir, kind, vv: kind === 'kid' ? rand(3.6, 5.2) : kind === 'ship' ? rand(8.5, 11) : rand(10, 14.5), ph: Math.random() * 6.28, down: 0, lean: 0, hitT: 0 });
    q.v = q.vv; q.mesh.geometry = M.moverGeo(kind); const lg = M.moverLogoGeo(kind); q.logo.visible = !!lg; if (lg) q.logo.geometry = lg; q.mesh.visible = true; return;
  }
  q.wait = rand(1.5, 4); // nothing this time: try again shortly
}
function updateMovers(dt) {
  const p = player, playing = state === 'play';
  for (const q of movers) {
    if (!q.on) { q.wait = (q.wait || 0) - dt; if (q.wait <= 0 && state !== 'menu') spawnMover(q, 150, 520); continue; }
    const ds = q.s - p.s;
    if (q.down > 0) { q.down += dt; q.v = Math.max(0, q.v - 14 * dt); q.s += q.dir * q.v * dt; q.lean = damp(q.lean, 1.45 * q.fall, 9, dt); if (q.down > 6 || ds < -50) spawnMover(q, 200, 520); continue; }
    let vT = q.vv, tx = q.lane + Math.sin(raceTime * (q.kind === 'kid' ? 1.9 : 0.6) + q.ph) * (q.kind === 'kid' ? 0.45 : 0.25);
    const z = inZone(q.s + q.dir * 8, q.x, 10); if (z) tx = z.xc - z.sgn * (z.hw + 1.1);
    for (let j = 0; j < NC; j++) { const o = cars[j]; if (o.dir !== q.dir) continue; const d = (o.s - q.s) * q.dir; if (d > 0 && d < o.halfLen + 6 && Math.abs(o.x - q.x) < o.halfW + 0.5) vT = Math.min(vT, o.v); }

    for (const w of peds) if (w.on) { const d = (w.s - q.s) * q.dir; if (d > 0 && d < 8 && Math.abs(w.x - q.x) < 1.6) vT = 0; }
    q.v = damp(q.v, vT, 2, dt); const px = q.x; q.x = damp(q.x, clamp(tx, -HALF + 0.45, HALF - 0.45), 1.6, dt); q.lean = damp(q.lean, -(q.x - px) / Math.max(dt, 1e-3) * 0.12 * q.dir, 6, dt);
    q.s += q.dir * q.v * dt; q.hitT = Math.max(0, q.hitT - dt);
    const dx = q.x - p.x;
    if (playing && p.mode === 'ride' && p.invuln <= 0 && Math.abs(ds) < 1.15 && Math.abs(dx) < 0.72) {
      const E = Math.abs(p.v - q.v * q.dir) * (q.kind === 'kid' ? 0.6 : 0.8), away = dx <= 0 ? 1 : -1;
      if (E > 12) { q.down = 0.01; q.fall = -away; } else q.x -= away * 0.5;
      impact(E, q.dir > 0 ? 1 : -1, away, [q.kind === 'kid' ? 'QUẸT XE ĐẠP!' : 'QUẸT XE MÁY!', q.kind === 'kid' ? 'TÔNG XE ĐẠP - TÉ!' : 'TÔNG XE MÁY - TÉ!', 'TÔNG XE MÁY - VĂNG XE!'], Math.max(0, q.v * q.dir) + 3);
      if (map.police > 0 && !cop.on) heat += q.kind === 'kid' ? 1.6 : 0.8;
    }
    for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state !== 'alive' || Math.abs(r.s - q.s) > 1.2 || Math.abs(r.x - q.x) > 0.75) continue; const sg = r.x >= q.x ? 1 : -1; if (q.hitT <= 0) { q.hitT = 1; if (Math.abs(r.v - q.v * q.dir) > 22 && Math.random() < 0.5) { r.state = 'fall'; r.t = 0; r.spin = sg; r.wind = -1; r.dmg += 14; q.down = 0.01; q.fall = -sg; } else { r.x = clamp(r.x + sg * 0.9, -HALF, HALF); r.v *= 0.9; } } }
    if (ds < -55 || ds > 800) spawnMover(q, 200, 520);
  }
}
for (let i = 0; i < 3; i++) { const o = M.makeCow([0xffffff, 0xd8c8b0, 0x8a8078][i]); o.grp.visible = false; scene.add(o.grp); cows.push({ on: false, s: 0, x: 0, dir: 1, v: 0.7, ph: 0, stun: 0, o }); }
let cowT = 12;
for (let i = 0; i < PED_N; i++) { const o = M.makePed(SHIRTS[i % SHIRTS.length], i % 2 === 0); o.grp.visible = false; scene.add(o.grp); peds.push({ on: false, s: 0, x: 0, dir: 1, v: 2, ph: 0, stun: 0, o }); }
for (let i = 0; i < DOG_N; i++) { const o = M.makeDog([0xc9a26b, 0x4a3a2c][i]); o.grp.visible = false; scene.add(o.grp); dogs.push({ on: false, s: 0, x: 0, dir: 1, v: 5, ph: 0, o }); }
let jogT = 8, accT = 30; let pedT = 6, dogT = 10, heat = 0, bustT = 0, finished = 0;

const NBLOB = 2 + MAXR + NCMAX + PED_N + DOG_N;
const blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TX.blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), NBLOB);
blobs.frustumCulled = false; blobs.renderOrder = 3; scene.add(blobs);
const bm = new THREE.Matrix4(), bq = new THREE.Quaternion(), bv = new THREE.Vector3(), bs = new THREE.Vector3(), be = new THREE.Euler(), Yax = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
let blobI = 0;
function addBlob(pos, yaw, w, l) { if (blobI >= NBLOB) return; bq.setFromAxisAngle(Yax, yaw); bm.compose(bv.set(pos.x, pos.y + 0.02, pos.z), bq, bs.set(w, 1, l)); blobs.setMatrixAt(blobI++, bm); }

/* glow points: police flashers, work beacons, vehicle lamps at night */
const NG = 110, gPos = new Float32Array(NG * 3), gCol = new Float32Array(NG * 3), gGeo = new THREE.BufferGeometry();
gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3)); gGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3));
const glows = new THREE.Points(gGeo, new THREE.PointsMaterial({ size: 1.15, map: TX.dotTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
glows.frustumCulled = false; scene.add(glows);
let gI = 0;
function glow(x, y, z, r, g, b, abs) { if (gI >= NG) return; gPos[gI * 3] = x; gPos[gI * 3 + 1] = abs ? y : y + f1.pos.y; gPos[gI * 3 + 2] = z; gCol[gI * 3] = r; gCol[gI * 3 + 1] = g; gCol[gI * 3 + 2] = b; gI++; }
const headlight = new THREE.SpotLight(0xfff2d0, 26, 110, 0.5, 0.85, 0.5);

/* ================= sparks ================= */
const NP = TOUCH ? 300 : 460;
const pPos = new Float32Array(NP * 3), pCol = new Float32Array(NP * 3), pVel = new Float32Array(NP * 3), pLife = new Float32Array(NP), pMax = new Float32Array(NP), pBase = new Float32Array(NP * 3);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.2, map: TX.dotTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
points.frustumCulled = false; scene.add(points);
let pNext = 0; const pc = new THREE.Color();
function sparks(pos, n, hex, speed, life, up = 1, drift = null) {
  pc.set(hex);
  for (let k = 0; k < n; k++) {
    const i = pNext; pNext = (pNext + 1) % NP;
    pPos[i * 3] = pos.x; pPos[i * 3 + 1] = pos.y; pPos[i * 3 + 2] = pos.z;
    pVel[i * 3] = (Math.random() - 0.5) * speed + (drift ? drift.x : 0); pVel[i * 3 + 1] = Math.random() * speed * 0.7 * up; pVel[i * 3 + 2] = (Math.random() - 0.5) * speed + (drift ? drift.z : 0);
    pBase[i * 3] = pc.r * 3; pBase[i * 3 + 1] = pc.g * 3; pBase[i * 3 + 2] = pc.b * 3;
    pLife[i] = pMax[i] = life * (0.5 + Math.random() * 0.7);
  }
}
function updateSparks(dt) {
  for (let i = 0; i < NP; i++) {
    if (pLife[i] <= 0) { pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
    pLife[i] -= dt; pVel[i * 3 + 1] -= 14 * dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    if (pPos[i * 3 + 1] < 0.03) { pPos[i * 3 + 1] = 0.03; pVel[i * 3 + 1] *= -0.35; }
    const a = Math.max(0, pLife[i] / pMax[i]);
    pCol[i * 3] = pBase[i * 3] * a; pCol[i * 3 + 1] = pBase[i * 3 + 1] * a; pCol[i * 3 + 2] = pBase[i * 3 + 2] * a;
  }
  pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
}
const sparkAt = (s, x, y, n, hex, speed, life, v = 0) => { T.frame(s, f3); bv.copy(f3.pos).addScaledVector(f3.right, x); bv.y += y; sparks(bv, n, hex, speed, life, 1, { x: f3.fwd.x * v, z: f3.fwd.z * v }); };

/* ================= input ================= */
const key = { left: false, right: false, up: false, down: false, nitro: false, wheelie: false, say: false };
let hitQueued = false, kickQueued = false, sayQ = false, capQ = false, warmT = 0, swipeSteer = 0;
const KEYMAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'nitro', ShiftRight: 'nitro', KeyN: 'nitro', KeyC: 'wheelie', KeyQ: 'wheelie', KeyV: 'say', KeyF: 'say', KeyK: 'side' };
window.addEventListener('keydown', (ev) => {
  if (ev.target && /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName || '')) return; // typing in a form field is not driving
  if (window.__cheatOpen && window.__cheatOpen()) return;
  if (KEYMAP[ev.code]) { key[KEYMAP[ev.code]] = true; ev.preventDefault(); }
  else if (ev.key === 'g' || ev.key === 'G') capQ = true;
  else if (ev.key === 'v' || ev.key === 'V' || ev.key === 'f' || ev.key === 'F') sayQ = true; // some input methods hide the physical key code
  else if (ev.code === 'Slash' || ev.key === '/' || ev.code === 'KeyJ') { if (!ev.repeat) hitQueued = true; ev.preventDefault(); } // the / key beside right Shift: punch / weapon
  else if (ev.code === 'Space' || ev.code === 'KeyX') { if (!ev.repeat) kickQueued = true; ev.preventDefault(); } // space: kick
  else if (ev.code === 'Escape' || ev.code === 'KeyP') togglePause();
});
window.addEventListener('keyup', (ev) => { if (KEYMAP[ev.code]) key[KEYMAP[ev.code]] = false; });
function hold(el, on, off) {
  const up = (ev) => { el.classList.remove('down'); off(); if (ev && ev.pointerId != null) { try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* not captured */ } } };
  el.addEventListener('pointerdown', (ev) => { ev.preventDefault(); try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } el.classList.add('down'); on(); });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, up);
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
}
hold($('tL'), () => (key.left = true), () => (key.left = false));
hold($('tR'), () => (key.right = true), () => (key.right = false));
hold($('tB'), () => (key.down = true), () => (key.down = false));
hold($('tP'), () => (hitQueued = true), () => {});
hold($('tK'), () => (kickQueued = true), () => {});
hold($('tN'), () => (key.nitro = true), () => (key.nitro = false));
hold($('tW'), () => (key.wheelie = true), () => (key.wheelie = false));
const clearKeys = () => { key.left = key.right = key.up = key.down = key.nitro = key.wheelie = false; document.querySelectorAll('.tb.down').forEach((n) => n.classList.remove('down')); };
window.addEventListener('blur', clearKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearKeys(); if (state === 'play' || state === 'countdown') togglePause(); } });

/* ================= HUD ================= */
const ui = {}; for (const k of ['pos', 'posN', 'lap', 'lapN', 'lapBar', 'ko', 'time', 'heat', 'cop', 'bust', 'coins', 'mini', 'wpn', 'kmh', 'arc', 'hp', 'banner', 'count', 'flash', 'nitro']) ui[k] = $(k);
const nitroBar = ui.nitro.querySelector('i');
const stars = [...ui.heat.querySelectorAll('svg')], bustBar = ui.bust.querySelector('i'), mctx = ui.mini.getContext('2d');
const cache = {};
function setText(k, v) { if (cache[k] !== v) { cache[k] = v; ui[k].textContent = v; } }
const fmtT = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
let bannerT = 0;
function banner(text, cls = '', dur = 0.9) { ui.banner.textContent = text; ui.banner.className = 'on ' + cls; bannerT = dur; }
function flash() { ui.flash.style.transition = 'none'; ui.flash.style.opacity = 1; requestAnimationFrame(() => { ui.flash.style.transition = 'opacity .5s'; ui.flash.style.opacity = 0; }); }
const HPICON = ui.hp.innerHTML;
let hpN = 0, miniPath = null, miniK = [1, 0, 0], miniTick = 0;
function hudSetup() {
  if (hpN !== maxLives) { hpN = maxLives; ui.hp.innerHTML = HPICON + '<i></i>'.repeat(maxLives); }
  ui.posN.textContent = nR + 1; ui.lapN.textContent = LAPS;
  ui.wpn.textContent = 'VŨ KHÍ: ' + weapon().name.toUpperCase();
  const B = T.BOUNDS, sc = 160 / Math.max(B.x1 - B.x0, B.z1 - B.z0);
  miniK = [sc, 96 - (B.x0 + B.x1) / 2 * sc, 96 - (B.z0 + B.z1) / 2 * sc];
  miniPath = new Path2D();
  for (let i = 0; i <= T.N; i += 2) { const j = i % T.N, X = T.PX[j] * sc + miniK[1], Y = T.PZ[j] * sc + miniK[2]; if (i) miniPath.lineTo(X, Y); else miniPath.moveTo(X, Y); }
  miniPath.closePath();
}
// Touring: heading-up navigation map, like a phone sat-nav: route in blue, passed road in grey, stops and police marked, next manoeuvre on top.
function drawNav() {
  const c = mctx, p = player, K = 0.15, CX = 96, CY = 146;
  T.frame(p.s, f3); const ox = f3.pos.x, oz = f3.pos.z, rx = f3.right.x, rz = f3.right.z, fx = f3.fwd.x, fz = f3.fwd.z;
  const pt = (s, lat = 0) => { T.frame(Math.max(0, Math.min(T.LENGTH - 2, s)), f1); const dx = f1.pos.x + f1.right.x * lat - ox, dz = f1.pos.z + f1.right.z * lat - oz; return [CX + (dx * rx + dz * rz) * K, CY - (dx * fx + dz * fz) * K]; };
  c.save(); c.clearRect(0, 0, 192, 192); c.beginPath(); c.roundRect(0, 0, 192, 192, 18); c.clip();
  const bz = world.biomeAt(p.s); c.fillStyle = world.night ? '#1c2733' : bz === 'city' ? '#eceef0' : bz === 'pass' ? '#cfe0c4' : '#d9ead0'; c.fillRect(0, 0, 192, 192);
  c.lineJoin = c.lineCap = 'round';
  const line = (a, b, w, col, lat = 0) => { c.beginPath(); for (let s = a; s <= b; s += 14) { const q = pt(s, lat); if (s === a) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); } c.lineWidth = w; c.strokeStyle = col; c.stroke(); };
  for (const cr of world.crosses) { const d = cr.s - p.s; if (d > -300 && d < 1100) for (const sd of cr.sides) { const a = pt(cr.s, sd * 8), b = pt(cr.s, sd * 400); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineWidth = 6; c.strokeStyle = world.night ? '#38414e' : '#ffffff'; c.stroke(); } }
  line(p.s - 320, p.s + 1150, 15, world.night ? '#38414e' : '#ffffff'); line(p.s - 320, p.s, 9, '#9aa3ad'); line(p.s, p.s + 1150, 9, '#1a73e8');
  const mark = (s, col, ch) => { const d = s - p.s; if (d < -200 || d > 1100) return; const q = pt(s, 26); c.fillStyle = col; c.beginPath(); c.arc(q[0], q[1], 11, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = '#fff'; c.font = '800 13px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, q[0], q[1] + 1); };
  for (const st of world.stops) mark(st.s, { fuel: '#f08a1c', food: '#2f9e5a', rest: '#2f6fd0', photo: '#c2389a' }[st.kind], { fuel: 'X', food: 'Ă', rest: 'N', photo: '★' }[st.kind]);
  for (const z of world.zones) { const d = z.s0 - p.s; if (d > -100 && d < 1100) { const q = pt((z.s0 + z.s1) / 2, z.xc); c.fillStyle = '#E63946'; c.beginPath(); c.arc(q[0], q[1], 5, 0, 7); c.fill(); } }
  if (cop.on) { const q = pt(cop.s, cop.x); c.fillStyle = (raceTime * 6 | 0) % 2 ? '#2a6cff' : '#ff3030'; c.beginPath(); c.arc(q[0], q[1], 7, 0, 7); c.fill(); }
  c.fillStyle = '#1a73e8'; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(CX, CY - 15); c.lineTo(CX + 11, CY + 11); c.lineTo(CX, CY + 5); c.lineTo(CX - 11, CY + 11); c.closePath(); c.fill(); c.stroke();
  let turn = 0, td = 0; for (let d = 40; d < 700; d += 20) { const k = T.frame(p.s + d, f1).k; if (Math.abs(k) > 0.0075) { turn = Math.sign(k); td = d; break; } }
  c.fillStyle = '#0b8043'; c.fillRect(0, 0, 192, 40); c.fillStyle = '#fff'; c.font = '800 17px Arial'; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText((turn ? (turn > 0 ? '↱ ' : '↰ ') + Math.round(td / 10) * 10 + ' m' : tr('↑ Đi thẳng')), 10, 21); c.textAlign = 'right'; c.font = '800 13px Arial'; c.fillText(map.route === 'nhatrang' ? 'QL27C' : map.stage < 2 ? 'QL1A' : 'QL20', 184, 21);
  c.restore();
}
function miniDot(s, col, r) { T.frame(s, f3); mctx.fillStyle = col; mctx.beginPath(); mctx.arc(f3.pos.x * miniK[0] + miniK[1], f3.pos.z * miniK[0] + miniK[2], r, 0, 7); mctx.fill(); }
function position() { let p = 1; for (let i = 0; i < nR; i++) if (rivals[i].s > player.s) p++; return p; }
const earned = () => player.ko * 15 + player.escapes * 60 + (player.stunt | 0) * 3;
const outCount = () => { let n = 0; for (let i = 0; i < nR; i++) if (rivals[i].state === 'out') n++; return n; };
function hud() {
  setText('pos', String(raceResult ? raceResult.pos : position()));
  setText('lap', String(Math.min(player.lap, LAPS)));
  if (state === 'paused' && missions.length) { const h = '<h4>NHIỆM VỤ</h4>' + msnHtml(false); if ($('pauseMsn').dataset.h !== h) { $('pauseMsn').dataset.h = h; $('pauseMsn').innerHTML = h; } }
  { let best = null, bd = 14; for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state !== 'alive') continue; const d = Math.abs(r.s - player.s) + Math.abs(r.x - player.x); if (d < bd) { bd = d; best = r; } } setText2('rivalTag', best && state === 'play' ? best.name.toUpperCase() + ' · ' + best.kindVN + (save.grudge[best.name] ? ' ×' + save.grudge[best.name] : '') : ''); $('rivalTag').classList.toggle('boss', !!(best && best.boss)); }
  const tour = map.mode === 'tour' && (state === 'play' || state === 'countdown' || state === 'paused'); $('tourHud').hidden = !tour;
  if (tour) { $('tFuel').style.width = (player.fuel * 100).toFixed(0) + '%'; $('tFuel').classList.toggle('low', player.fuel < 0.2); $('tStam').style.width = (player.stam * 100).toFixed(0) + '%'; $('tStam').classList.toggle('low', player.stam < 0.25); setText2('tKm', destName() + ' ' + kmLeft() + ' KM'); const n = tourNear && !tourNear.done ? tourNear : null; setText2('tNext', n ? ({ fuel: 'TRẠM XĂNG ', food: 'QUÁN ĂN ', rest: 'NHÀ NGHỈ ', photo: 'CHECK-IN ' }[n.kind]) + Math.max(0, Math.round(n.s - player.s)) + ' M' : ''); }
  setText('ko', String(player.ko));
  setText('time', fmtT(raceTime));
  setText('coins', '+' + earned());
  setText('kmh', String(Math.round(player.v * 3.6)));
  { const pct = clamp(player.v / VMAX, 0, 1.3), G = gearOf(pct); drawDash(dashCtx, 380, 220, save.dash, { kmh: Math.round(player.v * 3.6), rpm: state === 'play' || state === 'countdown' ? G.rpm : 0.1, gear: player.v < 1 ? 0 : G.g + 1, boost: player.boost, max: Math.round(VMAX * 3.6 * 1.24 / 20) * 20 }); }
  ui.arc.style.strokeDashoffset = (242 * (1 - clamp(player.v / VMAX, 0, 1))).toFixed(1);
  nitroBar.style.width = (player.nitro * 100).toFixed(0) + '%'; ui.nitro.classList.toggle('on', player.boost); ui.nitro.classList.toggle('ready', player.nitro > 0.08);
  $('tN').classList.toggle('empty', player.nitro <= 0.08);
  ui.lapBar.style.width = (map.mode === 'tour' ? clamp(100 * player.s / (T.LENGTH - 170), 0, 100) : 100 * (((player.s % T.LENGTH) + T.LENGTH) % T.LENGTH) / T.LENGTH).toFixed(1) + '%';
  const bars = ui.hp.querySelectorAll('i'); for (let i = 0; i < bars.length; i++) bars[i].classList.toggle('lost', i >= Math.ceil(player.hp / 30 - 0.01));
  stars.forEach((n, i) => n.classList.toggle('on', heat > i + 0.01 || cop.on));
  ui.cop.classList.toggle('on', cop.on && (cop.state === 'chase' || cop.state === 'oncoming' || cop.state === 'uturn'));
  if (cop.on) setText('cop', cop.state === 'oncoming' ? 'CẢNH SÁT PHÍA TRƯỚC · ' + Math.max(0, Math.round(cop.s - player.s)) + 'm' : cop.state === 'uturn' ? 'CẢNH SÁT ĐANG QUAY ĐẦU!' : cop.tg < 0 ? (cop.kind === 'moto' ? 'MÔ TÔ CẢNH SÁT · ' : 'CẢNH SÁT TRUY ĐUỔI · ') + Math.max(0, Math.round(player.s - cop.s)) + 'm' : 'CẢNH SÁT ĐANG ĐUỔI ĐỐI THỦ');
  ui.bust.classList.toggle('on', bustT > 0.05); bustBar.style.width = clamp(bustT / 1.3, 0, 1) * 100 + '%';
  if (map.mode === 'tour') { if ((miniTick++ % 2) === 0) drawNav(); }
  else if (miniPath && (miniTick++ % 3) === 0) {
    mctx.clearRect(0, 0, 192, 192); mctx.lineJoin = 'round';
    mctx.strokeStyle = 'rgba(244,241,232,.9)'; mctx.lineWidth = 7; mctx.stroke(miniPath); mctx.strokeStyle = '#3a3b40'; mctx.lineWidth = 4; mctx.stroke(miniPath);
    for (const z of world.zones) miniDot((z.s0 + z.s1) / 2, '#f08a1c', 4);
    for (let i = 0; i < nR; i++) miniDot(rivals[i].s, '#F8F9FA', 3.2);
    if (cop.on) miniDot(cop.s, (raceTime * 6 | 0) % 2 ? '#2a6cff' : '#ff3030', 5.5);
    miniDot(player.s, '#F5B800', 6);
    if (player.wrong && player.mode === 'ride') { // which way is the race? an arrow from your dot, flashing
      T.frame(player.s, f3); const al = Math.abs(player.x) > HALF + 3, sg = al ? -Math.sign(player.x) : 1, dx = (al ? f3.right.x : f3.fwd.x) * sg, dz = (al ? f3.right.z : f3.fwd.z) * sg;
      const x0 = f3.pos.x * miniK[0] + miniK[1], y0 = f3.pos.z * miniK[0] + miniK[2], L = 46, x1 = x0 + dx * L, y1 = y0 + dz * L, px = -dz, pz = dx, on = (performance.now() / 220 | 0) % 2;
      for (const [col, w] of [['#18191C', 11], [on ? '#3dff8a' : '#F8F9FA', 6]]) { mctx.strokeStyle = mctx.fillStyle = col; mctx.lineWidth = w; mctx.lineCap = 'round'; mctx.beginPath(); mctx.moveTo(x0 + dx * 9, y0 + dz * 9); mctx.lineTo(x1 - dx * 8, y1 - dz * 8); mctx.stroke(); const h = w > 8 ? 17 : 13; mctx.beginPath(); mctx.moveTo(x1 + dx * 4, y1 + dz * 4); mctx.lineTo(x1 - dx * h + px * h * 0.8, y1 - dz * h + pz * h * 0.8); mctx.lineTo(x1 - dx * h - px * h * 0.8, y1 - dz * h - pz * h * 0.8); mctx.closePath(); mctx.fill(); }
    }
  }
}

/* ================= map loading ================= */
const TIPS = ['<b>Đá</b> đẩy đối thủ sang làn xe ngược chiều. <b>Đấm</b> gây sát thương nhanh hơn.', 'Va chạm càng mạnh xe càng hỏng nặng. Nâng <b>Khung gia cố</b> để xe trâu hơn.', 'Bị văng xe? <b>Chạy bộ về</b> và dựng xe lên để đua tiếp.', 'Giữ <b>Nitro</b> cho đoạn đường thẳng, nhả ra trước khúc cua gắt.', 'Đánh nhau nhiều sẽ bị <b>cảnh sát</b> truy đuổi. Cắt đuôi để nhận thêm coin.', 'Về hạng càng cao, map càng khó thì thưởng <b>coin</b> càng nhiều.', 'Coi chừng <b>công trường</b>, người và chó băng qua đường.', 'Vào <b>Cửa hàng</b> để mua vũ khí, nâng cấp, đổi kiểu xe và màu xe.', 'Trời <b>mưa</b> đường trơn: bẻ lái chậm hơn và dễ trượt ở khúc cua.', '<b>Gió lớn</b> và <b>bão</b> đẩy xe lệch làn. Giữ giữa đường khi có gió giật.', 'Đổi <b>thời điểm</b> và <b>thời tiết</b> ở menu: tan tầm đông xe, đêm khuya vắng xe.', 'Giữ nút <b>bốc đầu</b> để nhấc bánh trước lấy thêm coin và nitro. Giữ quá lâu là lật xe!', 'Trong phố coi chừng xe <b>dừng đèn đỏ</b>, xe <b>rẽ ngang</b> và xe <b>chạy ẩu</b> lạng lách.', 'Cảnh sát có thể <b>chặn đầu</b> từ làn ngược chiều rồi quay lại đuổi theo.', 'Xe ôm công nghệ, shipper và <b>trẻ em đi xe đạp</b> chạy chậm sát lề. Tông trúng là bị cảnh sát để ý.', 'Chế độ <b>Phượt</b>: canh xăng và thể lực, tấp vào lề phải rồi dừng hẳn ở <b>trạm xăng</b> hoặc <b>quán ăn</b>.'];
let tipI = Math.random() * TIPS.length | 0, firstLoad = true, loading = false, queued = null;
function ldSet(pct, stage) { $('ldFill').style.width = pct + '%'; $('ldPct').textContent = Math.round(pct) + '%'; if (stage) $('ldStage').textContent = stage; }
// Two frames so the bar repaints before the next blocking build step.
const paint = () => new Promise((res) => { if (DEBUG) setTimeout(res, 0); else requestAnimationFrame(() => requestAnimationFrame(res)); });
async function loadMap(m, done) {
  if (loading) { queued = [m, done]; return; } loading = true;
  const el = $('load'), t0 = performance.now();
  clearInterval(window.__ld);
  $('ldMap').textContent = m.name.toUpperCase() + ' · ' + m.sub;
  $('ldTip').innerHTML = TIPS[tipI++ % TIPS.length];
  el.hidden = false; el.classList.remove('out');
  ldSet(firstLoad ? 35 : 8, 'CHUẨN BỊ ĐƯỜNG ĐUA…'); await paint();
  if (world) world.dispose();
  map = m; trackOf(m);
  ldSet(50, 'DỰNG ĐƯỜNG PHỐ…'); await paint();
  world = buildWorld(scene, renderer, TOUCH, m); dressZones(); applyWeather(); placeWild(); placeStops();
  renderer.toneMappingExposure = world.theme.exposure;
  if (world.night) scene.add(headlight, headlight.target); else scene.remove(headlight, headlight.target);
  LAPS = lapsOf(m);
  if (firstLoad) { // only the essentials hold the first screen; the rest of the models load behind the menu and the race
    const t1 = performance.now(), skip = () => { asSkip = true; }; el.addEventListener('pointerdown', skip);
    while (asDone < asAll && !asSkip && performance.now() - t1 < 90000) { ldSet(50 + 28 * asDone / Math.max(1, asAll), 'TẢI MÔ HÌNH 3D… ' + asDone + '/' + asAll + (performance.now() - t1 > 8000 ? ' · CHẠM ĐỂ BỎ QUA' : '')); await new Promise((r) => setTimeout(r, 150)); }
    el.removeEventListener('pointerdown', skip); bgStart();
  }
  ldSet(78, 'XẾP XE VÀ TAY ĐUA…'); await paint();
  attract();
  ldSet(90, 'NẠP HÌNH ẢNH…'); await paint();
  try { renderer.compile(scene, camera); updateCamera(0.016, true); draw(); } catch (e) { /* warm-up is optional */ }
  warmWorld();
  ldSet(100, 'SẴN SÀNG!');
  const wait = DEBUG || !firstLoad ? 0 : Math.max(250, 900 - (performance.now() - t0));
  setTimeout(() => {
    firstLoad = false; loading = false;
    if (queued) { const q = queued; queued = null; if (q[0] !== map) { loadMap(q[0], q[1]); return; } done = q[1] || done; }
    el.classList.add('out'); setTimeout(() => { if (!loading) el.hidden = true; }, DEBUG ? 0 : 460);
    if (done) done();
  }, wait);
}
/* taxi ranks and bus stops on city streets: a shelter or sign on the pavement and one to three vehicles waiting in a lay-by beside the kerb */
const stopG = new THREE.Group(); scene.add(stopG); const stopScenes = {}; let stopAsked = false, taxiStandG = null;
function taxiStand() {
  if (taxiStandG) return taxiStandG.clone(true);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = '#F5B700'; c.fillRect(0, 0, 256, 96); c.fillStyle = '#18191C'; c.fillRect(0, 0, 256, 10); c.fillRect(0, 86, 256, 10); c.font = '800 62px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', 128, 50);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.6 }), yel = new THREE.MeshStandardMaterial({ color: 0xF5B700, roughness: 0.6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.1, 8), dark); pole.position.y = 1.55; g.add(pole);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 1.6), [new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), yel, yel, yel, yel]); board.position.y = 2.75; g.add(board);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 3.4), yel); roof.position.set(0.5, 2.35, 0); g.add(roof);
  for (const z of [-1.5, 1.5]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.35, 6), dark); leg.position.set(1.1, 1.17, z); g.add(leg); }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 2.4), dark); bench.position.set(0.9, 0.5, 0); g.add(bench);
  g.traverse((m) => { if (m.isMesh) m.castShadow = !TOUCH; }); taxiStandG = g; return g.clone(true);
}
function placeStops() {
  stopG.clear(); if (!world || !map) return;
  if (!stopAsked) { stopAsked = true; for (const k of ['s_bs1', 's_bs2']) GL.load(k + '.json', (g) => { stopScenes[k] = prepModel(g, k === 's_bs1' ? 5.6 : 4.6); placeStops(); }, undefined, () => {}, 2); }
  let sd0 = ((map.seed || 1) * 9301 + 49297) & 0x7fffffff; const rnd = () => (sd0 = (sd0 * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const f = T.makeFrame(), bayMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2f, roughness: 0.95 }), lineMat = new THREE.MeshStandardMaterial({ color: 0xF5B700, roughness: 0.8 }), first = !world._stops; world._stops = true;
  world._stopList = [];
  let side = 1, kind = 0, last = -1e9;
  for (let s = 140; s < T.LENGTH - 140; s += 20) {
    if (s - last < 300 || world.biomeAt(s) !== 'city' || world.biomeAt(s - 60) !== 'city' || world.biomeAt(s + 60) !== 'city') continue;
    let ok = true; for (let d = -40; d <= 40; d += 10) if (Math.abs(T.frame(s + d, f).k) > 0.003) ok = false;
    if (!ok || world.crosses.some((c) => Math.abs(T.wrap(c.s - s)) < 60) || inZone(s, side * 5.2, 45)) continue;
    const taxi = kind % 2 === 0, n = 1 + Math.floor(rnd() * 3), hl = taxi ? 2.4 : 5.4, hw = taxi ? 0.95 : 1.3, gap = hl * 2 + 1.2, list = taxi ? vehScenes.taxi : vehScenes.bus;
    const put = (o, ss, lat, yaw) => { T.frame(ss, f); o.position.copy(f.pos).addScaledVector(f.right, lat); o.position.y = f.pos.y + T.CURB_H; o.rotation.y = -f.h + yaw; stopG.add(o); };
    const sh = taxi ? taxiStand() : (stopScenes[kind % 4 === 1 ? 's_bs1' : 's_bs2'] || stopScenes.s_bs1 || stopScenes.s_bs2 || {}).scene; if (sh) put(taxi ? sh : sh.clone(true), s + side * 3, side * (RH + 4.1), taxi ? (side > 0 ? Math.PI : 0) : (side > 0 ? STOP_YAW : STOP_YAW + Math.PI));
    const L = n * gap + 1.5, bay = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.7, 0.03, L), bayMat); bay.receiveShadow = true; put(bay, s - side * (L / 2 - hl - 1), side * (RH + 0.45 + hw), 0);
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, L), lineMat); put(ln, s - side * (L / 2 - hl - 1), side * (RH + 0.85 + hw * 2), 0);
    for (let i = 0; i < n; i++) { const ss = s - side * i * gap; if (list && list.length) { const fit = taxi ? list : list.filter((q) => q.halfLen < 6), vs = (fit.length ? fit : list)[(i + kind) % (fit.length || list.length)]; put(vs.scene.clone(true), ss, side * (RH + 0.45 + hw), side < 0 ? Math.PI : 0); }
      if (first && world.addObst) for (let d = -hl; d <= hl; d += 1) for (const w of [-hw * 0.6, hw * 0.6]) world.addObst(ss + d, side * (RH + 0.45 + hw) + w); }
    (world._stopList || (world._stopList = [])).push([s, side, taxi, n]);
    last = s; side = -side; kind++;
  }
}
const STOP_YAW = 0;
/* the wild map's landmark: giant elephant statues standing over the road */
let eleScene = null, eleAsked = false; const wildG = new THREE.Group(); scene.add(wildG);
function placeWild() {
  wildG.clear(); makeWild(); if (!map || !map.wild) return;
  needBeasts(); placeFences();
  if (!eleScene) { if (!eleAsked) { eleAsked = true; GL.load('a_ele.json', (g) => { const sc = g.scene; sc.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(sc), sz = b.getSize(new THREE.Vector3()); sc.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); const w = new THREE.Group(); w.add(sc); w.scale.setScalar(1 / Math.max(1e-4, sz.y)); eleScene = w; placeWild(); }, undefined, () => {}); } return; }
  /* a pair of statues, one on each side, at the start and then about every 900 m all round the lap; sizes vary so they do not look copied */
  const f = T.makeFrame(); let n = 0;
  for (let s = 150; s < T.LENGTH - 60; s += 900, n++) for (const sd of [1, -1]) {
    const H = n === 0 ? 30 : 18 + ((n * 7 + (sd > 0 ? 3 : 0)) % 5) * 3.5, ss = s + (sd > 0 ? 0 : 55); T.frame(ss, f);
    const o = eleScene.clone(true); o.scale.multiplyScalar(H); o.position.copy(f.pos).addScaledVector(f.right, sd * (HALF + 13 + H * 0.38)); o.position.y = f.pos.y - 0.4;
    T.frame(ss - 40, f); o.lookAt(f.pos.x, o.position.y, f.pos.z); o.traverse((m) => { if (m.isMesh) { m.castShadow = !TOUCH && n % 2 === 0; } }); wildG.add(o);
  }
}
/* send the whole map's scenery to the graphics card once, while the map is being set up, so that nothing has to be uploaded the first time it comes into view at 500 km/h */
function warmWorld() { try { if (world && world.warm) world.warm(() => renderer.render(scene, camera)); } catch (e) { /* optional */ } }
function loadMapNow(m) { if (world) world.dispose(); map = m; trackOf(m); world = buildWorld(scene, renderer, TOUCH, m); dressZones(); applyWeather(); placeWild(); placeStops(); warmWorld(); renderer.toneMappingExposure = world.theme.exposure; if (world.night) scene.add(headlight, headlight.target); else scene.remove(headlight, headlight.target); LAPS = m.laps; }

/* ================= game flow ================= */
let state = 'menu';
const setState = (v) => { state = v; document.body.dataset.state = v; };
setState('menu');
let prevState = 'play', countT = 0, countN = 0, hitstop = 0, trauma = 0, fovKick = 0, raceTime = 0, raceResult = null;
function resetRace() {
  VMAX = BASE_V + 2.5 * lv('engine') + 2 * lv('cc') + bikeDef().v; maxHp = 120 + 30 * lv('armor') + bikeDef().hp; used = {}; headlight.intensity = save.gear.led ? 46 : 26; headlight.distance = save.gear.led ? 160 : 110; maxLives = Math.round(maxHp / 30); nR = save.racers - 1; LAPS = lapsOf(map);
  Object.assign(player, { rampC: null, say: 0, sayUsed: false, hd: 0, wrong: false, by: 0, jy: 0, jvy: 0, air: 0, jp: 0, jTop: 0, cheerOn: false, s: 2, x: 3.4, v: 0, xv: 0, lean: 0, hp: maxHp, mode: 'ride', modeT: 0, bv: 0, bxv: 0, blean: 0, ry: 0, wob: 0, wa: 0, stunt: 0, stuntT: 0, near: 0, whT: 0, whBest: 0, fuel: 1, stam: 1, scrapeT: 0, falls: 0, invuln: 0, atkT: -1, cool: 0, kcool: 0, ko: 0, lap: 1, combo: 0, comboT: 0, yaw: 0, escapes: 0, nitro: 0.5, boost: false });
  const order = [...Array(nR).keys()].sort(() => Math.random() - 0.5);
  rivals.forEach((r, i) => {
    r.nz = 0; r.nzAt = 0.5 + i * 0.4; r.o = null;
    if (i >= nR) { r.state = 'off'; r.s = -1e6; return; }
    const skill = nR > 1 ? order[i] / (nR - 1) : 0.5;
    Object.assign(r, { s: 7 + Math.floor(i / 2) * 4.4, x: i % 2 ? 5.1 : 1.7, v: 0, base: lerp(0.84, 0.99, skill) * map.rival * BASE_V, state: 'alive', t: 0, hp: map.diff >= 4 ? 3 : 2, aggro: Math.random() * (0.6 + map.diff * 0.12), adj: 0, wind: -1, atkCool: 3, lean: 0, think: Math.random() * 0.3, spin: 0, fin: false, dmg: 0 });
    { const kd = KINDS[i % 4], g = save.grudge[RIDERS[i]] | 0; r.name = RIDERS[i]; r.kind = kd[0]; r.kindVN = kd[1]; r.boss = false; r.aggro = kd[0] === 'hung' ? 0.95 : kd[0] === 'clean' ? 0 : kd[0] === 'sneak' ? 0.7 : Math.min(1, 0.45 + 0.2 * g); if (kd[0] === 'grudge' && g) r.base *= 1 + 0.012 * Math.min(g, 4);
      if (i === 0 && isBossMap(map)) { r.boss = true; r.name = BOSSES[(MAPS.findIndex((q) => q.id === map.id) / 4 | 0) % BOSSES.length]; r.kindVN = 'TRÙM'; r.kind = 'hung'; r.aggro = 1; r.base = map.rival * BASE_V * 1.03; r.hp = 6; } }
    r.pref = r.tx = r.x;
  });
  NC = clamp(Math.round(NCBASE * map.cars * bioK()), 2, NCMAX);
  cars.forEach((c, i) => { c.on = i < NC; c.grp.visible = c.on; if (c.on) spawnCar(c, 95 + i * 30, 125 + i * 30); else c.s = -1e6; });
  Object.assign(cop, { on: false, state: 'off', tg: -1 }); copCar.grp.visible = copMoto.grp.visible = false; copPool.visible = false; patrolT = rand(25, 45) / Math.max(0.4, map.police || 1);
  peds.forEach((p) => { p.on = false; p.o.grp.visible = false; }); dogs.forEach((d) => { d.on = false; d.o.grp.visible = false; });
  for (const q of cows) { q.on = false; q.o.grp.visible = false; q.w = null; } for (const a of WILD) a.q = null; dragonOff(); cowT = rand(6, 14);
  rollMissions(); player.copKo = 0; ghStart();
  for (const q of movers) spawnMover(q, 60, 520);
  world.timeTo(map.theme, 0); applyWeather(); todT = rand(110, 180); wxT = rand(28, 55); envChip();
  if (map.mode === 'tour') { nR = 0; const c = save.tour; if (c && c.stage === map.stage && c.fuel != null) { Object.assign(player, { fuel: c.fuel, stam: c.stam, hp: Math.max(20, c.hp), ko: c.ko | 0, escapes: c.escapes | 0, stunt: c.stunt | 0, falls: c.falls | 0 }); raceTime = c.time || 0; } }
  if (map.mode === 'tour') player.s = 40;
  tourI = 0; tourCap = 999; serveT = 0; flatT = rand(200, 420); patchT = 0; player.flat = false; for (const st of world.stops) { st.done = false; st.told = false; } for (let i = nR; i < MAXR; i++) rivals[i].state = 'off';
  document.body.dataset.mode = map.mode || 'race';
  pedT = 5; dogT = 9; heat = 0; bustT = 0; finished = 0; raceTime = 0; trauma = 0; hitstop = 0; raceResult = null;
  camX = player.x;
}
function attract() { resetRace(); player.s = 60; rivals.forEach((r, i) => { if (i < nR) { r.s = player.s + 8 + i * 7; r.v = 13; } }); setState('menu'); }
function startRace() { setTimeout(() => { if (state !== 'countdown' && state !== 'play') return; const el = $('msnPanel'); el.innerHTML = (rivals[0].boss && nR ? `<div class="boss">TRÙM: ${rivals[0].name.toUpperCase()}</div>` : '') + (missions.length ? '<h4>NHIỆM VỤ</h4>' + msnHtml(false) : ''); el.hidden = !el.innerHTML; setTimeout(() => { el.hidden = true; }, 6500); }, 300); setTimeout(() => {  }, 400);
  audio.start();
  resetRace(); hudSetup();
  for (const id of ['ovMenu', 'ovEnd', 'ovPause', 'ovShop']) $(id).hidden = true;
  $('hud').hidden = false;
  endCere(true); fwT = 0; placeFlagman(); warmT = 0; warmN = 6; setTimeout(() => { if (state === 'countdown') audio.nitroOn(); }, 260); $('wrong').hidden = true; $('mini').classList.remove('bad'); for (const b of backs) { b.on = false; b.o.grp.visible = false; b.cool = 0; } backN = -1;
  setState('countdown'); countT = 0; countN = 3; showCount('3'); audio.beep(false);
}
function showCount(t) {
  ui.count.textContent = t; ui.count.style.transition = 'none'; ui.count.style.opacity = 1; ui.count.style.transform = 'translate(-50%,-50%) scale(1.25)';
  requestAnimationFrame(() => { ui.count.style.transition = 'opacity .7s, transform .7s'; ui.count.style.opacity = 0; ui.count.style.transform = 'translate(-50%,-50%) scale(.8)'; });
}
function togglePause() {
  if (state === 'play' || state === 'countdown') { prevState = state; setState('paused'); $('ovPause').hidden = false; clearKeys(); if (audio.ctx) audio.ctx.suspend(); }
  else if (state === 'paused') { setState(prevState); $('ovPause').hidden = true; if (audio.ctx) audio.ctx.resume(); }
}
function toMenu() {
  endCere(true);
  if (audio.ctx) audio.ctx.resume();
  for (const id of ['ovEnd', 'ovPause', 'ovShop']) $(id).hidden = true;
  $('hud').hidden = true; $('ovMenu').hidden = false; attract(); renderMenu();
}
function reward(pos, n) {
  const fr = n > 1 ? (n - pos) / (n - 1) : 1;
  let c = (150 + 800 * Math.pow(fr, 1.6)) * (0.7 + 0.15 * map.diff) * (0.55 + 0.45 * n / 30);
  if (pos === 1) c += 200;
  return Math.round(c / 5) * 5;
}
/* ---- career: maps open in order, every fourth one is guarded by a boss ---- */
const isBossMap = (m) => !m.mode && MAPS.findIndex((q) => q.id === m.id) % 4 === 3;
const unlocked = (i) => save.unlockAll || i < 2 || !!MAPS[i].open || (save.best[MAPS[i - 1].id] | 0) > 0 && save.best[MAPS[i - 1].id] <= 3;
/* ---- missions: three per race, paid out at the flag ---- */
let missions = [];
function rollMissions() {
  const p = player, n = nR, pool = [
    () => { const k = n >= 12 ? 5 : 3; return { txt: `Hạ gục ${k} đối thủ`, val: () => p.ko, need: k, coin: k * 45 }; },
    () => ({ txt: 'Cắt đuôi cảnh sát 1 lần', val: () => p.escapes, need: 1, coin: 180 }),
    () => ({ txt: 'Về đích không té lần nào', val: () => (p.falls === 0 ? 1 : 0), need: 1, coin: 220, end: true }),
    () => ({ txt: 'Về đích trong top 3', val: () => (raceResult && raceResult.kind === 'win' && raceResult.pos <= 3 ? 1 : 0), need: 1, coin: 250, end: true }),
    () => ({ txt: 'Bốc đầu tổng cộng 5 giây', val: () => p.stunt, need: 5, coin: 160 }),
    () => ({ txt: 'Suýt chạm xe 6 lần', val: () => p.near | 0, need: 6, coin: 150 }),
    () => ({ txt: 'Xô ngã cả cảnh sát', val: () => p.copKo | 0, need: 1, coin: 260 }),
  ];
  missions = map.mode === 'tour' ? [] : pool.map((f) => [Math.random(), f]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1]());
  if (map.police <= 0) missions = missions.filter((m) => !/cảnh sát/.test(m.txt));
}
const msnDone = (m) => m.val() >= m.need;
function msnHtml(final) { return missions.map((m) => { const ok = msnDone(m), v = Math.min(m.need, m.val()); return `<div class="${ok ? 'ok' : final ? 'no' : ''}"><span>${ok ? '✓' : final ? '✗' : '•'} ${m.txt}${m.need > 1 ? ` (${v}/${m.need})` : ''}</span><b>+${m.coin}</b></div>`; }).join(''); }
const fmtRec = (t) => (t ? fmtT(t) : '—');
function renderRecords() {
  NET.board();
  const st = save.stats; let h = `<div class="rs"><div><b>${st.races | 0}</b>cuộc đua</div><div><b>${st.wins | 0}</b>lần về nhất</div><div><b>${st.ko | 0}</b>hạ gục</div><div><b>${(st.wheelie || 0).toFixed(1)}s</b>bốc đầu dài nhất</div><div><b>${st.escapes | 0}</b>cắt đuôi</div><div><b>${Math.round(st.km || 0)}</b>km đã chạy</div></div><table><tr><th>Map</th><th>Hạng tốt nhất</th><th>Thời gian</th><th>Hạ gục</th></tr>`;
  MAPS.forEach((m, i) => { const r = save.rec[m.id]; h += `<tr class="${unlocked(i) ? '' : 'lk'}"><td>${isBossMap(m) ? '★ ' : ''}${m.name}</td><td>${save.best[m.id] ? save.best[m.id] : '—'}</td><td>${fmtRec(r && r.t)}</td><td>${r && r.ko ? r.ko : '—'}</td></tr>`; });
  $('recBody').innerHTML = '<p style="margin:0 0 8px;font-weight:700">Giải đấu: ' + CUPS.map((q) => { const md = MEDAL[save.cups[q.id]]; return q.name + ' — ' + (md ? `<b style="color:${md[1]}">huy chương ${md[0].toLowerCase()}</b>` : 'chưa có'); }).join(' · ') + '</p>' + h + '</table>';
}
/* ---- at night, now and then, a pale woman stands at the roadside and is gone as you pass ---- */
const ghost = { on: false, s: 0, x: 0, a: 0, t: 40, mesh: M.makeGhost() }; scene.add(ghost.mesh);
/* the verge beside the road: you can ride on it, but it is slow and littered with things to hit */
function shoulderW(s) { const b = world.biomeAt(s); return b === 'bridge' ? 1.5 : b === 'city' ? 3.9 : b === 'pass' ? 1.1 : b === 'coast' ? 3.2 : 4.7; }
const DEB_N = TOUCH ? 10 : 16, debris = [], debHit = new Set();
const DEB_G = [new THREE.BoxGeometry(0.95, 0.4, 0.6).translate(0, 0.2, 0), new THREE.ConeGeometry(0.75, 0.5, 9).translate(0, 0.25, 0), new THREE.BoxGeometry(0.62, 0.62, 0.62).translate(0, 0.31, 0), new THREE.DodecahedronGeometry(0.42).translate(0, 0.3, 0), new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.75, 1).translate(0, 0.3, 0)];
const DEB_M = [0xa8553a, 0xcbb489, 0x9a7446, 0x8a8d90, 0x23262b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true }));
for (let i = 0; i < DEB_N; i++) { const m = new THREE.Mesh(DEB_G[0], DEB_M[0]); m.visible = false; m.castShadow = !TOUCH; scene.add(m); debris.push(m); }
const hash1 = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function updateDebris() {
  const p = player; let n = 0; const k0 = Math.floor((p.s - 26) / 11);
  if (debHit.size > 300) debHit.clear();
  for (let k = k0; k < k0 + 14 && n < DEB_N; k++) for (let sd = -1; sd <= 1 && n < DEB_N; sd += 2) {
    const key = k * 2 + (sd > 0 ? 1 : 0); if (hash1(key) > 0.46 || debHit.has(key)) continue;
    const s = k * 11 + hash1(key + 0.31) * 8, W = shoulderW(s); if (W < 1.5 || s < 30) continue;
    if (world.stops.some((st) => Math.abs(st.s - s) < 48)) continue;
    const x = sd * (HALF + 0.6 + hash1(key + 0.73) * (W - 1.1)), ty = Math.floor(hash1(key + 0.17) * 5), m = debris[n++];
    T.frame(s, f3); m.geometry = DEB_G[ty]; m.material = DEB_M[ty]; m.position.copy(f3.pos).addScaledVector(f3.right, x); m.rotation.y = hash1(key + 0.5) * 6.28; m.visible = true;
    if (p.mode === 'ride' && p.invuln <= 0 && p.v > 5 && (p.jy || 0) < 0.5 && Math.abs(s - p.s) < 0.95 && Math.abs(x - p.x) < 0.7) {
      debHit.add(key); m.visible = false; sparkAt(s, x, 0.3, 18, [0xa8553a, 0xcbb489, 0x9a7446, 0x8a8d90, 0x555a60][ty], 7, 0.6, p.v * 0.5);
      impact(8 + p.v * 0.72, 1, -sd, ['VẤP VẬT CẢN TRÊN LỀ!', 'VẤP VẬT CẢN - TÉ XE!', 'VẤP VẬT CẢN - VĂNG XE!'], p.v * 0.6);
    }
  }
  for (; n < DEB_N; n++) debris[n].visible = false;
}
function updateGhost(dt) {
  const g = ghost, p = player;
  if (!g.on) { if (world.night && state === 'play') { g.t -= dt; if (g.t <= 0) { g.t = rand(45, 110); const sd = Math.random() < 0.5 ? 1 : -1, s0 = p.s + rand(150, 200); if (!inZone(s0, sd * HALF, 20) && s0 < T.LENGTH * (T.OPEN ? 0.98 : 99)) { g.on = true; g.s = s0; g.x = sd * (HALF + 1.5); g.a = 0; g.seen = false; } } } g.mesh.visible = false; return; }
  const d = g.s - p.s; g.a = clamp(g.a + (d > 13 && world.night ? 0.9 : -3.2) * dt, 0, 0.88);
  if (d < 13 && !g.seen) { g.seen = true; save.stats.ghost = (save.stats.ghost | 0) + 1; audio.tone(190, 120, 1.6, 0.25, 'sine'); audio.tone(285, 180, 1.6, 0.16, 'sine'); trauma = Math.max(trauma, 0.25); }
  if (d < -25 || (g.a <= 0 && g.seen) || !world.night) { g.on = false; g.mesh.visible = false; return; }
  T.frame(g.s, f1); g.mesh.visible = true; g.mesh.position.copy(f1.pos).addScaledVector(f1.right, g.x); g.mesh.position.y += T.CURB_H + Math.sin(raceTime * 1.3) * 0.04; g.mesh.rotation.y = -f1.h + (g.x > 0 ? Math.PI / 2 : -Math.PI / 2); g.mesh.material.opacity = g.a;
}
/* ---- living sky: the weather you start with does not last, and the day moves on from morning to night during a run ---- */
let todT = 150, wxT = 40;
const TOD_SEQ = ['dawn', 'noon', 'sunset', 'night'], WX_W = { clear: 3, cloudy: 3, wind: 2, fog: 1.5, drizzle: 2, shower: 2.2, heavy: 1.6, storm: 1, snow: 0.6 };
function envChip() { const el = $('envChip'); if (el) el.textContent = (THEME_VN[world.timeName] || '') + ' · ' + weather.state.name; }
// how busy the road is where the player is now: towns have traffic, the countryside, coast and passes far less
const bioK = () => { const b = world ? world.biomeAt(player.s) : 'city'; return b === 'city' ? 0.72 : b === 'coast' ? 0.42 : 0.3; };
let trafT = 0;
function trafficTick(dt) { // ease towards the right number of cars one at a time, only ever removing one that is out of sight
  trafT -= dt; if (trafT > 0) return; trafT = 0.7;
  const want = clamp(Math.round(NCBASE * map.cars * bioK() * (THEME_CARS[world.timeName] || 1) / (THEME_CARS[map.theme] || 1)), 2, NCMAX);
  if (NC < want) { const c = cars[NC]; c.on = true; c.grp.visible = true; spawnCar(c, 300, 560); NC++; }
  else if (NC > want) { let j = -1; for (let i = NC - 1; i >= 0; i--) if (Math.abs(cars[i].s - player.s) > 240 && !cars[i].ramp) { j = i; break; } if (j < 0) return; const c = cars[j]; cars[j] = cars[NC - 1]; cars[NC - 1] = c; c.on = false; c.grp.visible = false; c.s = -1e6; NC--; }
}
function setTraffic(theme) {
  const n = clamp(Math.round(NCBASE * map.cars * bioK() * (THEME_CARS[theme] || 1) / (THEME_CARS[map.theme] || 1)), 2, NCMAX);
  for (let i = Math.min(n, NC); i < Math.max(n, NC); i++) { const c = cars[i]; c.on = i < n; c.grp.visible = c.on; if (c.on) spawnCar(c, 260, 560); else c.s = -1e6; }
  NC = n;
}
function nextWeather(force) {
  const list = WEATHERS.filter((w) => w.id !== 'auto' && w.id !== weather.state.id); let tot = 0; for (const w of list) tot += WX_W[w.id] || 1; let r = Math.random() * tot, def = list[0]; for (const w of list) { r -= WX_W[w.id] || 1; if (r <= 0) { def = w; break; } }
  if (force) def = force; weather.change(def); return def;
}
function updateEnv(dt) {
  wxT -= dt; todT -= dt;
  if (wxT <= 0) { wxT = rand(35, 85); nextWeather(); }
  if (todT <= 0) { todT = rand(150, 230); const cur = world.timeName, nx = TOD_SEQ[(TOD_SEQ.indexOf(cur === 'overcast' ? 'noon' : cur) + 1) % 4]; world.timeTo(nx, 26); setTraffic(nx); }
}
/* ---- touring: fuel, stamina, towns along the way, roadside stops ---- */
let tourI = 0, tourCap = 999, serveT = 0;
const kmLeft = () => Math.max(0, Math.round(TOUR_KM - map.km0 - (map.km1 - map.km0) * clamp(player.s / (T.LENGTH - 170), 0, 1)));
// End of a stage: bank the progress (fuel, stamina, damage, time) and roll straight into the next stretch of road.
function stageDone() {
  const p = player;
  if (map.stage >= TOUR_STAGES - 1) { save.tour = { stage: 0 }; persist(); endRace('win'); return; }
  save.coins += 120; save.tour = { stage: map.stage + 1, fuel: p.fuel, stam: p.stam, hp: p.hp, time: raceTime, ko: p.ko, escapes: p.escapes, stunt: p.stunt, falls: p.falls }; persist();
  setState('countdown'); clearKeys(); $('hud').hidden = true;
  loadMap(effMap('phuot'), () => { startRace(); banner('TỚI ' + tourStage(map.stage - 1).to + '  +120 COIN · ' + map.name.toUpperCase(), 'good', 2.6); });
}
function updateTour(dt) {
  const p = player, fr = p.s / T.LENGTH, pct = p.v / VMAX;
  while (tourI < map.towns.length && fr >= map.towns[tourI][0]) { banner(map.towns[tourI][1] + (tourI ? ' · CÒN ' + kmLeft() + ' KM' : ' · CÒN ' + kmLeft() + ' KM TỚI ' + destName()), 'good', 2.4); if (tourI) audio.lap(); tourI++; }
  if (p.mode === 'ride') {
    const f0 = p.fuel; p.fuel = Math.max(0, p.fuel - p.v * dt / 105000 * (0.8 + 0.5 * pct * pct + (p.boost ? 0.7 : 0)) * (save.gear.tank ? 0.65 : 1) - dt * 0.00004); // a tank is good for roughly 90-110 km
    if (f0 > 0.2 && p.fuel <= 0.2) { banner('SẮP HẾT XĂNG - TÌM TRẠM XĂNG!', 'bad', 1.8); audio.nitroEmpty(); }
  }
  const s0 = p.stam; p.stam = Math.max(0, p.stam - dt / 2100 * (1 + weather.state.rain * 0.6 + (world.night ? 0.25 : 0) + (p.mode !== 'ride' && p.mode !== 'serve' ? 2 : 0)));
  if (s0 > 0.25 && p.stam <= 0.25) { if (useItem('snack')) { p.stam = 1; banner('ĂN CƠM HỘP MANG THEO: ĐẦY THỂ LỰC', 'good', 1.8); } else banner('MỆT VÀ ĐÓI - TÌM QUÁN ĂN!', 'bad', 1.8); }
  // dry tank: the engine dies and the bike coasts to a stop; a paid rescue brings a little fuel, otherwise the trip is over
  if (p.fuel <= 0) { tourCap = Math.max(0, Math.min(tourCap, p.v) - 7 * dt); p.v = Math.min(p.v, tourCap); p.boost = false; if (p.v < 0.6 && p.mode === 'ride') { if (save.coins >= 150) { save.coins -= 150; persist(); p.fuel = 0.4; tourCap = 999; banner('GỌI CỨU HỘ TIẾP XĂNG  -150 COIN', 'bad', 2); } else { endRace('fuel'); return; } } } else tourCap = 999;
  // exhaustion: heavy arms and a wandering line, then a hard cap on speed
  if (p.stam < 0.25 && p.mode === 'ride') { const k = (0.25 - p.stam) / 0.25; p.xv += Math.sin(raceTime * 1.3) * 5 * k * dt; if (p.stam <= 0) p.v = Math.min(p.v, VMAX * 0.55); }
  $('tired').style.opacity = clamp((0.3 - p.stam) / 0.3, 0, 1).toFixed(2);
  // a puncture now and then: the bike wallows and slows until you stop to patch it (or reach a fuel station / guesthouse)
  if (p.mode === 'ride' && !p.flat) { flatT -= dt; if (flatT <= 0) { flatT = rand(300, 560); if (p.v > 15) { p.flat = true; p.wob = 1.5; banner('THỦNG LỐP! DỪNG HẲN LẠI ĐỂ VÁ (50 COIN)', 'bad', 2.6); audio.hurt(); } } }
  if (p.flat && p.mode === 'ride') { p.v = Math.min(p.v, VMAX * 0.42); p.xv += Math.sin(raceTime * 9) * 2.2 * dt * clamp(p.v / 10, 0, 1); if (p.v < 2.5) { patchT += dt; if (patchT > 2.4) { patchT = 0; if (save.coins >= 50) { save.coins -= 50; persist(); p.flat = false; banner('ĐÃ VÁ LỐP  -50 COIN', 'good', 1.6); audio.coin(); } else banner('KHÔNG ĐỦ 50 COIN VÁ LỐP - RÁNG LẾT TỚI TRẠM XĂNG', 'bad', 2); } } else patchT = 0; }
  let near = null; for (const st of world.stops) { const d = st.s - p.s; if (d > -18 && d < 260) { near = st; break; } }
  tourNear = near;
  if (near && !near.done) {
    const d = near.s - p.s, kind = near.kind, fuel = kind === 'fuel', LBL = { fuel: 'TRẠM XĂNG', food: 'QUÁN ĂN', rest: 'NHÀ NGHỈ', photo: 'ĐIỂM CHECK-IN ' + (near.name || '') };
    if (!near.told && d < 240) { near.told = true; banner(LBL[kind] + ' PHÍA TRƯỚC · TẤP VÀO LỀ PHẢI VÀ DỪNG LẠI', '', 2.4); }
    if (Math.abs(d) < 18 && p.v < 6 && p.x > 1.2 && p.mode === 'ride') {
      serveT += dt;
      if (serveT > 0.6 && !(cop.on && cop.tg < 0)) {
        serveT = 0; near.done = true;
        let ok = false, f1 = p.fuel;
        if (fuel) { const need = 1 - p.fuel, cost = Math.min(save.coins, Math.ceil(need * 120 / 5) * 5); if (cost <= 0 && need > 0.02) banner('KHÔNG ĐỦ COIN ĐỔ XĂNG', 'bad', 1.6); else { f1 = cost >= need * 120 - 5 ? 1 : Math.min(1, p.fuel + cost / 120); save.coins -= cost; persist(); p.srvCost = cost; ok = true; } }
        else if (kind === 'photo') { p.srvCost = 0; ok = true; }
        else if (kind === 'rest') { if (save.coins < 100) banner('KHÔNG ĐỦ 100 COIN THUÊ PHÒNG', 'bad', 1.6); else { save.coins -= 100; persist(); p.srvCost = 100; ok = true; } }
        else if (save.coins < 60) banner('KHÔNG ĐỦ 60 COIN ĐỂ ĂN', 'bad', 1.6);
        else { save.coins -= 60; persist(); p.srvCost = 60; ok = true; }
        if (ok) { Object.assign(p, { mode: 'serve', modeT: 0, seat: true, walk: false, sit: false, srv: near, s0: p.s, x0: p.x, f0: p.fuel, f1, m0: p.stam, v: 0, xv: 0, lean: 0, boost: false, wa: 0, invuln: 99, srvStep: -1 }); clearKeys(); }
      }
    } else serveT = 0;
  }
}
let tourNear = null, flatT = 240, patchT = 0;
// Roadside service cut-scene: ride onto the forecourt, get off, fill up at the pump (or walk to a table and eat), then ride back out.
const EDGEX = HALF + T.SIDEWALK + 0.4;
function updateServe(dt) {
  const p = player, st = p.srv, kind = st.kind, fuel = kind === 'fuel' || kind === 'photo', t = p.modeT, sm = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const PX = fuel ? EDGEX + 5.6 : EDGEX + 1.6, PS = st.s + (fuel ? 3.2 : -1), TIN = 1.6, T1 = TIN + 0.5, WALK = fuel ? 0 : 1.3, T2 = T1 + WALK, USE = fuel ? 2.8 : 3.2, T3 = T2 + USE, T4 = T3 + WALK, T5 = T4 + 0.5, TOUT = 1.5;
  const say = (i, msg, cls = '') => { if (p.srvStep < i) { p.srvStep = i; if (msg) banner(msg, cls, 1.6); } };
  p.invuln = 99; p.walk = false; p.sit = false;
  if (t < TIN) { const k = sm(t / TIN); p.seat = true; p.s = lerp(p.s0, PS, k); p.x = lerp(p.x0, PX, k); p.v = 6 * (1 - k); p.lean = 0; say(0, fuel ? 'GHÉ TRẠM XĂNG' : 'GHÉ QUÁN ĂN'); }
  else if (t < T1) { if (p.seat) { p.seat = false; p.bs = PS; p.bx = PX; p.bv = 0; p.bxv = 0; p.blean = 0; p.byaw = 0; p.ry = 0; p.s = PS; p.x = PX + 0.75; p.face = fuel ? Math.PI / 2 : Math.PI / 2; audio.click(); } p.v = 0; }
  else if (t < T2) { const k = (t - T1) / WALK; p.walk = true; p.runPh += dt * 9; p.s = lerp(PS, st.s, k); p.x = lerp(PX + 0.75, EDGEX + 3.4, k); p.face = Math.atan2(EDGEX + 3.4 - PX, st.s - PS + 0.01); } // walk to a table
  else if (t < T3) {
    const k = (t - T2) / USE;
    if (kind === 'photo') { p.face = -Math.PI / 2; say(1, 'CHỤP ẢNH CHECK-IN…'); if (k > 0.5 && p.srvStep < 1.5) { p.srvStep = 1.5; flash(); audio.click(); } }
    else if (fuel) { p.fuel = lerp(p.f0, p.f1, sm(k)); p.face = Math.PI / 2; say(1, 'ĐANG ĐỔ XĂNG…'); if (Math.floor(t * 5) !== Math.floor((t - dt) * 5)) audio.click(); }
    else if (kind === 'rest') { p.sit = true; p.x = EDGEX + 3.4; p.s = st.s; $('tired').style.opacity = String(Math.min(1, Math.sin(Math.PI * k) * 2.2)); say(1, 'NGHỈ QUA ĐÊM…'); if (k > 0.5 && p.srvStep < 1.5) { p.srvStep = 1.5; world.timeTo('dawn', 0); todT = rand(150, 230); envChip(); } }
    else { p.sit = true; p.x = EDGEX + 3.4; p.s = st.s; p.face = Math.PI / 2; p.stam = lerp(p.m0, 1, sm(k)); say(1, 'ĐANG ĂN, NGHỈ MỆT…'); }
  }
  else if (t < T4) { const k = (t - T3) / WALK; p.walk = true; p.runPh += dt * 9; p.s = lerp(st.s, PS, k); p.x = lerp(EDGEX + 3.4, PX + 0.75, k); p.face = Math.atan2(PX - EDGEX - 3.4, PS - st.s - 0.01); }
  else if (t < T5) { if (!p.seat) { p.seat = true; p.s = PS; p.x = PX; if (kind === 'photo') { const first = !save.badges[st.name]; save.badges[st.name] = true; if (first) save.coins += 100; persist(); say(2, 'CHECK-IN ' + st.name + (first ? '  +100 COIN' : ' (ĐÃ CÓ)'), 'good'); } else if (kind === 'rest') { p.stam = 1; p.hp = maxHp; p.flat = false; say(2, 'NGỦ MỘT ĐÊM: XE VÀ NGƯỜI NHƯ MỚI  -100 COIN', 'good'); } else if (fuel) { p.fuel = p.f1; p.flat = false; say(2, 'ĐỔ XĂNG XONG' + (p.srvCost ? '  -' + p.srvCost + ' COIN' : ''), 'good'); } else { p.stam = 1; p.hp = Math.min(maxHp, p.hp + 15); say(2, 'ĂN NO, NGHỈ KHỎE  -' + p.srvCost + ' COIN', 'good'); } audio.coin(); } }
  else if (t < T5 + TOUT) { const k = sm((t - T5) / TOUT); p.seat = true; p.s = lerp(PS, PS + 16, k); p.x = lerp(PX, HALF - 1.4, k); p.v = 3 + 9 * k; }
  else { p.mode = 'ride'; p.v = 12; p.xv = 0; p.invuln = 2.5; p.srv = null; }
}
const t2 = {}; function setText2(id, v) { if (t2[id] !== v) { t2[id] = v; $(id).textContent = v; } }
/* ================= ghost of your best run =================
   While you race, where the bike is gets written down eight times a second. A win that beats the stored run for this map and lap count replaces it.
   Next time on the same map a pale ghost bike rides that run again beside you. Kept in this browser only, one ghost per map and lap count. */
const GH = { rec: [], acc: 0, run: null, bike: null, beat: false, DT: 0.125 };
const ghKey = () => SAVE_KEY + ':ghost:' + map.id + ':' + LAPS;
function ghStart() { GH.rec = []; GH.acc = 0; GH.run = null; GH.beat = false; if (GH.bike) GH.bike.root.visible = false; if (map.mode || inCup()) return;
  try { const g = JSON.parse(localStorage.getItem(ghKey()) || 'null'); if (g && g.t > 0 && Array.isArray(g.d) && g.d.length > 30) GH.run = g; } catch (e) { /* no ghost */ }
  if (GH.run && !GH.bike) { const b = M.makeBike({ paint: 0x9fe8ff, accent: 0x9fe8ff, suit: 0x9fe8ff, suit2: 0x9fe8ff, helmet: 0xffffff, hump: 0x9fe8ff }, { style: 'sport' }), mt = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.3, depthWrite: false });
    b.root.traverse((o) => { if (o.isMesh) { o.material = mt; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; } }); b.root.visible = false; scene.add(b.root); GH.bike = b; }
  if (GH.run) setTimeout(() => { if (state === 'play' || state === 'countdown') banner(tr('BÓNG MA KỶ LỤC') + ' ' + fmtT(GH.run.t) + ' — ' + tr('VƯỢT QUA NÓ!'), 'good', 2.4); }, 3600); }
function ghRecord(dt) { if (map.mode || GH.rec.length > 30000) return; GH.acc += dt; while (GH.acc >= GH.DT) { GH.acc -= GH.DT; const p = player, off = p.mode !== 'ride'; GH.rec.push(Math.round((off ? p.bs : p.s) * 10), Math.round((off ? p.bx : p.x) * 100), Math.round((off ? 0 : p.lean) * 100)); } }
function ghSave(win) { GH.beat = false; if (!win || map.mode || inCup() || GH.rec.length < 90) return; if (GH.run && raceTime >= GH.run.t) return; GH.beat = !!GH.run;
  try { localStorage.setItem(ghKey(), JSON.stringify({ t: +raceTime.toFixed(2), d: GH.rec })); } catch (e) { /* storage full: the ghost is simply not kept */ } }
function ghDraw() { const g = GH.run, b = GH.bike; if (!b) return; if (!g || (state !== 'play' && state !== 'countdown')) { b.root.visible = false; return; }
  const n = g.d.length / 3, f = Math.max(0, raceTime) / GH.DT, i = Math.min(n - 2, Math.floor(f)), k = clamp(f - i, 0, 1); if (f >= n - 1) { b.root.visible = false; return; }
  const a = i * 3, s0 = g.d[a] / 10, s1 = g.d[a + 3] / 10, s = lerp(s0, s1, k), x = lerp(g.d[a + 1], g.d[a + 4], k) / 100, ln = lerp(g.d[a + 2], g.d[a + 5], k) / 100;
  /* fade out when it sits right on top of the player, so it never hides the road ahead */
  const d = Math.hypot((T.OPEN ? s - player.s : T.wrap(s - player.s)), x - player.x); b.root.visible = d > 2.2; if (b.root.visible) poseBike(b, { s, x, v: (s1 - s0) / GH.DT }, ln, 0, 0, 0, 0, 0); }

/* ================= result screen: stars pop, numbers count up, coins fly to the wallet, career bar moves ================= */
let endSeq = 0;
const careerN = () => MAPS.filter((m) => !m.open && (save.best[m.id] | 0) > 0 && save.best[m.id] <= 3).length, careerAll = MAPS.filter((m) => !m.open).length;
function endJuice(o) { const my = ++endSeq, live = () => my === endSeq && state === 'end', at = (ms, fn) => setTimeout(() => { if (live()) fn(); }, REDUCED ? 0 : ms);
  const stars = [...$('endStars').children], wal = $('endWalletN'), bar = $('endProg').querySelector('i');
  stars.forEach((s) => { s.classList.remove('on', 'pop'); }); $('endStars').hidden = !o.win;
  const count = (el, from, to, ms, fmt, tick) => { const t0 = performance.now(); const step = () => { if (!live()) return; const k = REDUCED ? 1 : clamp((performance.now() - t0) / ms, 0, 1), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e; el.textContent = fmt(v); if (k < 1) requestAnimationFrame(step); }; step(); if (tick && !REDUCED) for (let i = 0; i < 8; i++) at(i * ms / 8, () => audio.tone(900 + i * 70, 900 + i * 70, 0.04, 0.12, 'square', 0, null, 0, 4000)); };
  wal.textContent = o.wallet0.toLocaleString(); $('ePos').textContent = o.posTxt; $('eKo').textContent = '0'; $('eTime').textContent = '0:00'; $('eCoin').textContent = '+0';
  bar.style.transition = 'none'; bar.style.width = (100 * o.car0 / careerAll) + '%'; $('endProgT').textContent = tr('SỰ NGHIỆP') + ' · ' + o.car0 + '/' + careerAll + ' ' + tr('MAP LÊN BỤC');
  for (let i = 0; i < o.stars; i++) at(260 + i * 340, () => { stars[i].classList.add('on', 'pop'); audio.tone(660 + i * 220, 660 + i * 220, 0.16, 0.3, 'triangle'); if (i === 2) { flash(); audio.coin(); } });
  const t1 = o.win ? 260 + o.stars * 340 + 120 : 200;
  at(t1, () => count($('eKo'), 0, o.ko, 350, (v) => String(Math.round(v))));
  at(t1 + 250, () => count($('eTime'), 0, o.time, 600, (v) => fmtT(v)));
  at(t1 + 700, () => count($('eCoin'), 0, o.gain, 800, (v) => '+' + Math.round(v).toLocaleString(), true));
  at(t1 + 1500, () => { /* coins leave the COIN box and land in the wallet */
    const a = $('eCoin').getBoundingClientRect(), b = $('endWallet').getBoundingClientRect(), host = $('ovEnd'), N = REDUCED || o.gain <= 0 ? 0 : 12;
    for (let i = 0; i < N; i++) { const c = document.createElement('i'); c.className = 'flyc'; c.style.left = (a.left + a.width / 2 - 9 + (Math.random() - 0.5) * 40) + 'px'; c.style.top = (a.top + a.height / 2 - 9 + (Math.random() - 0.5) * 16) + 'px'; host.appendChild(c);
      setTimeout(() => { c.style.transform = `translate(${b.left + 12 - parseFloat(c.style.left)}px, ${b.top + b.height / 2 - 9 - parseFloat(c.style.top)}px) scale(.6)`; c.style.opacity = '0.9'; }, 30 + i * 45);
      setTimeout(() => { c.remove(); if (live()) { audio.tone(1500 + (i % 4) * 120, 1500 + (i % 4) * 120, 0.05, 0.14, 'square', 0, null, 0, 4000); $('endWallet').classList.remove('bump'); void $('endWallet').offsetWidth; $('endWallet').classList.add('bump'); } }, 30 + i * 45 + 560); }
    at(REDUCED ? 0 : 420, () => count(wal, o.wallet0, save.coins, 900, (v) => Math.round(v).toLocaleString()));
    /* the server may still correct the wallet after its own sums: show whatever the save holds once everything has settled */
    at(2600, () => { wal.textContent = save.coins.toLocaleString(); }); });
  at(t1 + 1900, () => { const c1 = careerN(); bar.style.transition = 'width .9s cubic-bezier(.2,.8,.2,1)'; bar.style.width = (100 * c1 / careerAll) + '%'; $('endProgT').textContent = tr('SỰ NGHIỆP') + ' · ' + c1 + '/' + careerAll + ' ' + tr('MAP LÊN BỤC') + (o.unlocked ? ' · ' + tr('MỞ KHOÁ') + ': ' + tr(o.unlocked) : ''); if (c1 > o.car0 || o.unlocked) { audio.lap(); $('endProg').classList.add('up'); } else $('endProg').classList.remove('up'); });
}
function endRace(kind) {
  const n = nR + 1, win = kind === 'win', wallet0 = save.coins, car0 = careerN(), mi0 = MAPS.indexOf(MAPS.find((q) => q.id === map.id)), next0 = mi0 >= 0 && MAPS[mi0 + 1] && !MAPS[mi0 + 1].open && !unlocked(mi0 + 1) ? MAPS[mi0 + 1] : null;
  ghSave(win);
  const pos = win ? 1 + finished : n;
  const base = win ? Math.round(reward(pos, n) * clamp(LAPS / map.laps, 0.25, 2)) : 60, bonus = earned(), total = base + bonus;
  raceResult = { kind, pos, total };
  // everyone in finishing order: those already home, then the player, then the rest by how far round they are
  const order = []; { const done = [], rest = []; for (let i = 0; i < nR; i++) (rivals[i].fin ? done : rest).push(i); done.sort((a, b) => rivals[a].finN - rivals[b].finN); rest.sort((a, b) => rivals[b].s - rivals[a].s); for (const i of done) order.push({ i, name: rivals[i].name, col: rivals[i].col.getHex() }); const me = { me: true, name: 'BẠN' }; if (win) order.push(me); for (const i of rest) order.push({ i, name: rivals[i].name, col: rivals[i].col.getHex() }); if (!win) order.push(me); }
  let cupHtml = '', podium = order.slice(0, 3), cupDone = null;
  if (inCup()) {
    const c = cupDef(), st = cupState(); order.forEach((o, k) => { const pt = (o.me && !win) ? 0 : CUP_PTS[k] | 0; if (o.me) st.me += pt; else st.pts[o.i] = (st.pts[o.i] | 0) + pt; });
    st.i++; const tb = cupTable(), rank = tb.findIndex((r) => r.me) + 1, last = st.i >= c.maps.length;
    cupHtml = `<div class="ok"><span>${last ? 'KẾT QUẢ CHUNG CUỘC' : 'BẢNG ĐIỂM SAU CHẶNG ' + st.i + '/' + c.maps.length} · BẠN HẠNG ${rank}</span><b></b></div>` + tb.slice(0, 5).map((r, k) => `<div class="${r.me ? 'ok' : ''}"><span>${k + 1}. ${r.name}</span><b>${r.pts} đ</b></div>`).join('');
    if (last) {
      const md = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null, lv = { gold: 3, silver: 2, bronze: 1 };
      if (md) { if ((lv[md] | 0) > (lv[save.cups[c.id]] | 0)) save.cups[c.id] = md; const prize = Math.round(c.prize * (rank === 1 ? 1 : rank === 2 ? 0.5 : 0.25)); save.coins += prize; cupHtml = `<div class="ok"><span>★ HUY CHƯƠNG ${MEDAL[md][0]} · ${c.name.toUpperCase()}</span><b>+${prize}</b></div>` + cupHtml; }
      cupDone = { name: c.name, md, rank }; podium = tb.slice(0, 3).map((r) => (r.me ? { me: true, name: 'BẠN' } : { i: r.i, name: r.name, col: rivals[r.i] ? rivals[r.i].col.getHex() : 0xffffff })); save.cup = null;
    }
    $('btnRetry').textContent = last ? 'ĐUA GIẢI LẠI' : 'CHẶNG TIẾP';
  } else $('btnRetry').textContent = 'ĐUA LẠI';
  let mc = 0; for (const m of missions) if (msnDone(m) && !(m.end && !win)) mc += m.coin; else if (m.end && !win) m.need = 1e9;
  if (save.gear.sponsor) mc += Math.round(total * 0.25);
  raceResult.total += mc; save.coins += mc;
  { const st = save.stats, p = player; st.races = (st.races | 0) + 1; if (win && pos === 1) st.wins = (st.wins | 0) + 1; st.ko = (st.ko | 0) + p.ko; st.escapes = (st.escapes | 0) + p.escapes; st.wheelie = Math.max(st.wheelie || 0, p.whBest || 0); st.km = (st.km || 0) + Math.max(0, p.s) / 1000;
    if (!map.mode) { const r = save.rec[map.id] || (save.rec[map.id] = {}); r.newT = win && (!r.t || raceTime < r.t); if (r.newT) r.t = raceTime; r.ko = Math.max(r.ko | 0, p.ko); if (win && isBossMap(map) && rivals[0].boss && !rivals[0].fin) save.boss[map.id] = true; } }
  $('endMsn').innerHTML = cupHtml + msnHtml(true) + (!map.mode && save.rec[map.id] && save.rec[map.id].newT ? '<div class="ok"><span>★ KỶ LỤC MỚI: ' + fmtT(raceTime) + '</span><b></b></div>' : '') + (win && isBossMap(map) && save.boss[map.id] ? '<div class="ok"><span>★ ĐÃ HẠ TRÙM ' + rivals[0].name.toUpperCase() + '</span><b></b></div>' : '') + (GH.beat ? '<div class="ok"><span>★ ' + tr('ĐÃ VƯỢT BÓNG MA CỦA CHÍNH MÌNH') + '</span><b></b></div>' : '');
  save.coins += total;
  if (win && (!save.best[map.id] || pos < save.best[map.id])) save.best[map.id] = pos;
  persist();
  NET.finish({ win, pos, racers: n, time: raceTime, kos: player.ko, missions: missions.filter((m) => msnDone(m)).map((m) => String(m.txt).slice(0, 40)) });
  setState('end'); $('wrong').hidden = true; $('mini').classList.remove('bad');
  $('endTitle').textContent = map.mode === 'tour' ? (win ? 'ĐÃ TỚI ' + destName() + '!' : kind === 'fuel' ? 'HẾT XĂNG GIỮA ĐƯỜNG' : kind === 'bust' ? 'BỊ CẢNH SÁT BẮT' : (kind === 'sea' ? 'RƠI XUỐNG BIỂN!' : kind === 'cliff' ? 'RƠI XUỐNG VỰC!' : 'XE HỎNG NẶNG')) : win ? (pos === 1 ? 'VỀ NHẤT!' : 'VỀ ĐÍCH') : kind === 'bust' ? 'BỊ CẢNH SÁT BẮT' : (kind === 'sea' ? 'RƠI XUỐNG BIỂN!' : kind === 'cliff' ? 'RƠI XUỐNG VỰC!' : 'XE HỎNG NẶNG');
  $('endTitle').className = 'ttl ' + (win && pos <= 3 ? 'win' : win ? '' : 'lose');
  $('endSub').textContent = (win ? `Thưởng hạng ${base}` : `An ủi ${base}`) + ` · hạ gục ${player.ko * 15}` + (player.escapes ? ` · cắt đuôi ${player.escapes * 60}` : '') + ` · tổng ví ${save.coins}`;
  $('ePos').textContent = win ? pos + '/' + n : 'DNF'; $('eKo').textContent = player.ko; $('eTime').textContent = fmtT(raceTime); $('eCoin').textContent = '+' + raceResult.total;
  if (win) audio.lap();
  endJuice({ win, stars: !win ? 0 : pos === 1 ? 3 : pos <= 3 ? 2 : 1, posTxt: win ? pos + '/' + n : 'DNF', ko: player.ko, time: raceTime, gain: Math.max(0, save.coins - wallet0), wallet0, car0, unlocked: next0 && unlocked(mi0 + 1) ? next0.name : '' });
  cop.state = cop.on ? 'leave' : cop.state;
  if (win) fwT = map.mode === 'tour' ? 9 : 14;
  if (win && !map.mode && world) setTimeout(() => { if (state === 'end') startCere(podium, cupDone); }, 900);
  else setTimeout(() => { if (state === 'end') $('ovEnd').hidden = false; }, 1200);
  player.boost = false;
}

/* ================= simulation ================= */
const LANES = [5.1, 1.7, 3.4, -1.7];
function lanePick(e, pref, oncomingCost = 6) {
  let best = pref, bc = 1e9;
  const sm = ((e.s % T.LENGTH) + T.LENGTH) % T.LENGTH;
  for (const L of LANES) {
    let cost = Math.abs(L - pref) * 0.3 + Math.abs(L - e.x) * 0.15 + (L < 0 ? oncomingCost : 0);
    for (let i = 0; i < NC; i++) { const c = cars[i], ds = c.s - e.s; if (Math.abs(c.x - L) < 2.0 && ds > -4 && ds < (c.dir < 0 ? 95 : 30)) cost += c.dir < 0 ? 50 : 10 - ds * 0.1; }
    for (const z of world.zones) { const d0 = T.wrap(z.s0 - sm), d1 = T.wrap(z.s1 - sm); if (d0 < 50 && d1 > -3 && Math.abs(L - z.xc) < z.hw + 0.9) cost += 80; }
    for (const p of peds) if (p.on) { const ds = p.s - e.s; if (ds > 1 && ds < 28 && Math.abs(p.x - L) < 1.7) cost += 30; }
    for (const p of cows) if (p.on) { const ds = p.s - e.s; if (ds > 1 && ds < 40 && Math.abs(p.x - L) < (p.hl || 0) + 2.4) cost += 60; }
    for (const p of movers) if (p.on && !p.down) { const ds = p.s - e.s; if (ds > -2 && ds < (p.dir < 0 ? 70 : 26) && Math.abs(p.x - L) < 1.5) cost += p.dir < 0 ? 40 : 14; }
    if (cost < bc) { bc = cost; best = L; }
  }
  return best;
}
function updatePlayer(dt) {
  const p = player, pct = p.v / VMAX;
  T.frame(p.s, f0);
  const throttle = !key.down && (key.up || TOUCH);
  const NL = lv('nitro'), was = p.boost;
  p.boost = key.nitro && !key.down && p.nitro > (was ? 0 : 0.08) && p.v > 6;
  if (p.boost && !was) { audio.nitroOn(); fovKick = 6; trauma = Math.max(trauma, 0.3); }
  if (!p.boost && key.nitro && !was && p.nitro <= 0.08 && !p.nitroBeep) { audio.nitroEmpty(); p.nitroBeep = true; }
  if (!key.nitro) p.nitroBeep = false;
  if (p.boost && p.nitro < 0.05 && useItem('nos')) { p.nitro = 1; banner('BÌNH NITRO PHỤ: NẠP ĐẦY!', 'good', 1.2); nitroBurst = 1; }
  if (p.boost) p.nitro = Math.max(0, p.nitro - dt / (2.4 + 0.9 * NL)); else p.nitro = Math.min(1, p.nitro + dt * (0.011 + 0.004 * NL)); // a full tank takes about 90 s stock, 30 s fully upgraded
  if (key.say) sayQ = true;
  if (sayQ && !(save.items.sayain > 0) && !(p.say > 0)) banner('HẾT SAYAIN - MUA THÊM Ở CỬA HÀNG › PHỤ KIỆN', '', 1.4);
  if (sayQ && save.items.sayain > 0 && !(p.say > 0) && p.mode === 'ride') { save.items.sayain--; persist(); p.sayUsed = true; p.say = 10; banner('SAYAIN! SỨC MẠNH BÙNG NỔ', 'good', 1.8); flash(); trauma = 1; fovKick = 10; audio.burst(1.4, 200, 2400, 0.7, 'bandpass', 1.2); audio.tone(110, 880, 1.2, 0.3, 'sawtooth'); sparkAt(p.s, p.x, 1, 60, 0xffc030, 14, 0.9, p.v); }
  sayQ = false; if (p.say > 0) { p.say -= dt; if (p.say <= 0) banner('SAYAIN ĐÃ HẾT', '', 1.2); }
  /* Sayain always lifts the bike above what it can do alone: 425 km/h for ordinary bikes, +30% for one already faster than that */
  const sayOn = p.say > 0, vTop = sayOn ? Math.max(118, VMAX * 1.3) : VMAX * (p.boost ? 1.24 : 1);
  if (sayOn && !key.down) { p.v += 36 * (1 - Math.pow(p.v / vTop, 3)) * dt; trauma = Math.max(trauma, 0.2); }
  else if (key.down) p.v -= 36 * dt;
  else if (p.boost) p.v += 30 * (1 - Math.pow(p.v / vTop, 2.2)) * dt;
  else if (p.v > VMAX) p.v -= 9 * dt;
  else if (throttle) p.v += 17 * (1 - Math.pow(pct, 1.7)) * dt + (p.v < 12 ? 6 * dt : 0);
  else p.v -= (3 + p.v * 0.12) * dt;
  p.v -= 9.8 * 0.6 * (f0.g || 0) * dt; // climbing costs speed, descending gives it back
  p.v = clamp(p.v, 0, vTop);
  if (p.boost) { trauma = Math.max(trauma, 0.16); if (Math.random() < dt * 40) sparkAt(p.s - 2.2, p.x + rand(-0.15, 0.15), 0.7, 1, Math.random() < 0.7 ? 0x7cc8ff : 0xffc070, 3.5, 0.5, p.v * 0.35); }
  const steer = clamp((key.right ? 1 : 0) - (key.left ? 1 : 0) + (save.touch.tilt ? tiltSteer : 0) + swipeSteer, -1, 1);
  const grip = clamp(p.v / 9, 0, 1);
  // At walking pace the bars swing the whole bike round, so you can turn back or duck into a side street.
  // Brake and steer together to start the turn; once the bike is across the road it stays slow until it is straight again.
  p.hd = p.hd || 0; const al = alleyAt(p.s, p.x), across = Math.abs(Math.sin(p.hd)) > 0.3, turnK = al ? 0.85 : (key.down || across) ? clamp((10 - p.v) / 4, 0, 1) : 0;
  if (turnK > 0) p.hd += steer * 1.9 * turnK * dt;
  if (p.hd > Math.PI) p.hd -= Math.PI * 2; else if (p.hd < -Math.PI) p.hd += Math.PI * 2;
  if (!al && !across && !key.down) { const tgt = Math.cos(p.hd) >= 0 ? 0 : (p.hd >= 0 ? Math.PI : -Math.PI); p.hd = damp(p.hd, tgt, 3.5, dt); }
  if (al || across) p.v = Math.min(p.v, al ? 10 : 8);
  const hc = Math.cos(p.hd), hs = Math.sin(p.hd), hsg = hc >= 0 ? 1 : -1;
  p.wrong = hc < -0.2 || (al && Math.abs(p.x) > HALF + 3);
  const TL = lv('tires');
  const BD = bikeDef(), WG = Math.min(1, weather.state.grip + (save.gear.rain && weather.state.grip < 1 ? 0.14 : 0) + BD.rough * (weather.state.grip < 1 || world.biomeAt(p.s) !== 'city' ? 1 : 0));
  if (cheat.ghost) p.invuln = Math.max(p.invuln, 0.5);
  // wheelie: hold to lift the front, ease off to balance; go past the balance point and the bike loops over backwards
  if (key.wheelie && p.v > 8 && p.v < VMAX * 0.94) p.wa += dt * (1.1 + (p.boost ? 0.45 : 0)) * (1 - p.wa * 0.2); else p.wa -= dt * (key.wheelie ? 0.5 : 2.8);
  p.wa = Math.max(0, p.wa);
  if (p.wa > 1.22) { p.wa = 0; spill(1, 1, p.x >= 0 ? -1 : 1, 'BỐC ĐẦU QUÁ CAO - LẬT XE!', p.v * 0.5); return; }
  if (p.wa > 0.3) { p.whT += dt; p.whBest = Math.max(p.whBest, p.whT); } else p.whT = 0;
  if (p.wa > 0.3) { p.stuntT += dt; if (p.stuntT >= 1) { p.stuntT -= 1; p.stunt++; p.nitro = Math.min(1, p.nitro + 0.035); banner('BỐC ĐẦU!  +3', 'good', 0.5); } } else p.stuntT = 0;
  p.xv = damp(p.xv, steer * hsg * (5.2 + 4.6 * pct) * grip * (1 + 0.07 * TL) * BD.steer * (1 - Math.min(0.7, p.wa)), (7 + TL) * WG * WG, dt);
  p.x += p.xv * dt - 0.082 * (1 - 0.13 * TL) / WG * f0.k * p.v * p.v * hc * dt + weather.state.push * 0.5 * clamp(p.v / 25, 0, 1) * dt + p.v * hs * dt;
  if (Math.abs(p.x) > HALF && !al) { // off the asphalt: rough ground drags the bike down and shakes it
    const cap = VMAX * 0.5, k = clamp(p.v / 25, 0, 1); if (p.v > cap) p.v -= (12 + (p.v - cap) * 1.1) * dt; p.boost = false;
    trauma = Math.max(trauma, 0.16 * k); p.xv += Math.sin(raceTime * 33) * 2.4 * dt * k; if (Math.random() < dt * 14 * k) sparkAt(p.s - 0.9, p.x, 0.12, 2, 0xb9a27a, 3, 0.45, p.v * 0.4);
    if (!p.onSh) { p.onSh = true; if (p.v > 12) banner('CHẠY LÊN LỀ - CHẬM VÀ NHIỀU VẬT CẢN!', 'bad', 1.2); }
  } else p.onSh = false;
  if (p.onSh && p.invuln <= 0 && (p.jy || 0) < 0.5 && p.v > 3 && world.hitObst(p.s, p.x)) {
    const sd = Math.sign(p.x); sparkAt(p.s, p.x, 0.5, 14, 0xd9c9a0, 6, 0.5, p.v * 0.4);
    if (impact(12 + p.v * 0.8, 1, -sd, ['VA VẬT CẢN TRÊN LỀ!', 'TÔNG VẬT CẢN TRÊN LỀ - TÉ XE!', 'TÔNG VẬT CẢN TRÊN LỀ - VĂNG XE!'], p.v * 0.35) > 1) return;
  }
  if (al && Math.abs(p.x) > HALF + 1.2) { const ds = T.wrap(p.s - al.s), lim = world.alleyHalf - 0.8; if (Math.abs(ds) > lim) { p.s += (clamp(ds, -lim, lim) - ds); if (p.v > 4) { p.v *= 0.93; trauma = Math.max(trauma, 0.2); if (Math.random() < dt * 20) sparkAt(p.s, p.x, 0.4, 2, 0xffb24a, 3, 0.3); } } }
  const drop0 = world.dropSide(p.s), drop = drop0 === 2 ? Math.sign(p.x) : drop0;
  const LIM = al ? HALF + world.alleyLen : HALF + shoulderW(p.s);
  if (Math.abs(p.x) > LIM) {
    if (drop && Math.sign(p.x) === drop && p.v > 22 && p.invuln <= 0 && !cheat.ghost && (p.xv * drop > 2.5 || hs * drop > 0.25)) { goOver(drop); return; }
    p.x = Math.sign(p.x) * LIM;
    if (p.v > 40 && Math.abs(p.xv) > 7.5 && p.invuln <= 0) { impact(Math.abs(p.xv) * 2.6, 1, -Math.sign(p.x), ['TÔNG LỀ!', 'TÔNG LỀ - TÉ XE!', 'TÔNG LỀ - TÉ XE!'], p.v * 0.8); if (p.mode !== 'ride') return; }
    if (p.v > 14) { p.v -= 20 * dt; trauma = Math.max(trauma, 0.22); hurtBike(dt * 2); sparkAt(p.s, p.x + Math.sign(p.x) * 0.4, 0.2, 2, 0xffb24a, 4, 0.35, p.v * 0.5); if (Math.random() < dt * 9) audio.scrape(); }
    p.xv = 0;
  }
  p.wob = Math.max(0, p.wob - dt * 1.6); p.scrapeT = Math.max(0, p.scrapeT - dt);
  if (p.wob > 0) p.xv += Math.sin(raceTime * 21) * p.wob * 9 * dt;
  p.hp = Math.min(maxHp, p.hp + 0.3 * dt);
  p.lean = damp(p.lean, clamp(-p.xv * 0.052 - f0.k * p.v * 0.36, -0.72, 0.72) + Math.sin(raceTime * 21) * p.wob * 0.22, 9, dt);
  p.yaw = damp(p.yaw, -Math.atan2(p.xv * hsg, Math.max(p.v, 10)) * 0.9, 10, dt);
  p.s += p.v * hc * dt;
  jumpStep(dt); if (p.mode !== 'ride') return;
  if (map.mode === 'tour') { if (p.s >= T.LENGTH - 170) { stageDone(); return; } }
  else if (p.s >= T.LENGTH * p.lap) {
    p.lap++;
    if (p.lap > LAPS) { endRace('win'); return; }
    banner(p.lap === LAPS ? 'VÒNG CUỐI!' : 'VÒNG ' + p.lap, 'good', 1.3); audio.lap();
  }
  p.invuln = Math.max(0, p.invuln - dt); p.cool = Math.max(0, p.cool - dt); p.kcool = Math.max(0, p.kcool - dt);
  if (p.comboT > 0) { p.comboT -= dt; if (p.comboT <= 0) p.combo = 0; }
  if (map.police > 0 && !cop.on) { if (p.v < 25) heat = Math.max(0, heat - 0.03 * dt); else if (p.v > 38) heat += 0.04 * map.police * dt; if (p.x < -0.4 && p.v > 20) heat += 0.12 * map.police * dt; if (heat >= 3) spawnCop(); else if (state === 'play') { patrolT -= dt; if (patrolT <= 0) { patrolT = rand(45, 80) / Math.max(0.4, map.police); let pick = -1; for (let i = 0; i < nR; i++) { const r = rivals[i], d = r.s - p.s; if (r.state === 'alive' && !r.fin && d > 15 && d < 150 && (pick < 0 || Math.random() < 0.4)) pick = i; } if (Math.random() < 0.35) spawnCop(-1, true); else if (pick >= 0) spawnCop(pick); } } }
  // attacks
  const W = weapon();
  if ((hitQueued && p.cool <= 0) || (kickQueued && p.kcool <= 0 && p.atkT < 0)) {
    const kick = !(hitQueued && p.cool <= 0), reach = kick ? 2.6 : W.reach;
    let best = null, bd = 1e9;
    const consider = (e) => { const ds = e.s - p.s, dx = e.x - p.x, d = Math.abs(dx) + Math.abs(ds) * 0.3; if (Math.abs(ds) < 3.4 && Math.abs(dx) < reach + 0.3 && d < bd) { bd = d; best = e; } };
    for (let i = 0; i < nR; i++) if (rivals[i].state === 'alive') consider(rivals[i]);
    if (cop.on && cop.state === 'chase') consider(cop);
    for (const q of movers) if (q.on && !q.down) consider(q);
    p.atkSide = best ? (best.x > p.x ? 1 : -1) : (steer || p.atkSide);
    p.atkKind = kick ? 'kick' : 'hit'; p.atkT = 0; p.atkDone = false;
    if (kick) p.kcool = 0.62; else p.cool = W.cd;
  }
  hitQueued = kickQueued = false;
  if (p.atkT >= 0) {
    p.atkT += dt;
    if (!p.atkDone && p.atkT > 0.07) {
      p.atkDone = true;
      const kick = p.atkKind === 'kick', reach = kick ? 2.6 : W.reach, dmg = kick ? 1 : W.dmg, both = !kick && W.all;
      let any = false;
      const test = (e, len) => { const ds = e.s - p.s, dx = (e.x - p.x) * p.atkSide; return Math.abs(ds) < len && (both ? Math.abs(dx) > 0.2 && Math.abs(dx) < reach : dx > 0.2 && dx < reach); };
      for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive' && test(r, 3.0)) { hitRival(r, dmg, kick); any = true; if (!both) break; } }
      if ((!any || both) && cop.on && cop.state === 'chase' && test(cop, 3.6)) { hitCop(dmg, kick); any = true; }
      if (!any || both) for (const q of movers) if (q.on && !q.down && test(q, 3.0)) { // shoving ordinary road users works, and gets you noticed
        const sd = q.x >= p.x ? 1 : -1; any = true; q.down = 0.01; q.fall = sd; q.x = clamp(q.x + sd * (kick ? 1.2 : 0.5), -HALF, HALF); sparkAt(q.s, (q.x + p.x) / 2, 1.0, 12, 0xffe0a0, 6, 0.35, p.v * 0.6); audio.punch(); trauma = Math.max(trauma, 0.3); hitstop = 0.05; p.ko++; banner(q.kind === 'kid' ? 'XÔ NGÃ XE ĐẠP!' : 'XÔ NGÃ XE MÁY!', '', 0.6); if (map.police > 0 && !cop.on) heat += q.kind === 'kid' ? 1.6 : 1.0; if (!both) break; }
      if (!any) audio.whiff();
    }
    if (p.atkT > 0.32) p.atkT = -1;
  }
}
const cheat = { ghost: false, freeze: false, onehit: false };
function hitRival(r, dmg, kick) {
  const p = player, side = r.x >= p.x ? 1 : -1;
  if (cheat.onehit) { dmg = 99; r.far = true; r.x = clamp(r.x + side * 5, -HALF, HALF); r.v += 22; sparkAt(r.s, r.x, 1, 50, 0xfff0a0, 14, 0.8); trauma = 1; hitstop = 0.14; flash(); banner('ONE HIT! VĂNG XA!', 'good', 0.9); }
  r.hp -= dmg; r.dmg += dmg * 7; r.wind = -1; r.atkCool = 1.5;
  sparkAt(r.s, (r.x + p.x) / 2, 1.2, kick ? 8 : 12, 0xfff0b0, 6, 0.3, p.v * 0.7);
  let ko = r.hp <= 0;
  if (kick) {
    r.x = clamp(r.x + side * 2.6, -HALF, HALF); r.v *= 0.86; r.lean = -side * 0.5;
    if (Math.abs(r.x) >= HALF - 0.05 || inZone(r.s, r.x, 1)) ko = true;
    for (let i = 0; i < NC && !ko; i++) { const c = cars[i]; if (Math.abs(c.s - r.s) < c.halfLen + 1.2 && Math.abs(c.x - r.x) < c.halfW + 0.7) ko = true; }
    audio.kick();
  } else audio.punch();
  if (ko) knockOut(r, kick);
  else { r.v *= 0.82; r.x = clamp(r.x + side * 0.7, -HALF, HALF); hitstop = 0.04; trauma = Math.max(trauma, 0.25); banner(kick ? 'ĐÁ TRÚNG!' : 'TRÚNG ĐÒN!', '', 0.5); }
}
function knockOut(r, kick) {
  const p = player;
  r.state = 'fall'; r.t = 0; r.spin = (r.x > p.x ? 1 : -1); r.wind = -1; r.dmg += 16 + r.v * 0.25;
  p.ko++; p.combo++; p.comboT = 4; p.v += 3; p.nitro = Math.min(1, p.nitro + 0.25);
  if (map.police > 0 && !cop.on) heat += 1.1 * map.police;
  banner((p.combo > 1 ? `HẠ GỤC ×${p.combo} ` : kick ? 'ĐÁ VĂNG ' : 'HẠ GỤC ') + (r.name || '').toUpperCase() + '  +15', 'good', 1.1);
  if (r.kind === 'grudge' && r.name) save.grudge[r.name] = Math.min(6, (save.grudge[r.name] | 0) + 1); // this one will remember
  hitstop = 0.075; trauma = Math.max(trauma, 0.42); fovKick = 4;
  if (navigator.vibrate) navigator.vibrate(30);
}
function hitCop(dmg, kick) {
  if (cop.tg >= 0) { cop.tg = -1; cop.t = 0; heat = 3; banner('CẢNH SÁT QUAY SANG BẠN!', 'bad', 1.2); }
  if (cheat.onehit) dmg = 99;
  cop.hp -= dmg; cop.v *= 0.9; cop.x = clamp(cop.x + (cop.x >= player.x ? 1 : -1) * (kick ? 1.4 : 0.5), -HALF, HALF); cop.ram = 1.2;
  sparkAt(cop.s, (cop.x + player.x) / 2, 1.1, 14, 0xffe0a0, 7, 0.35, player.v * 0.7); audio.punch(); trauma = Math.max(trauma, 0.3); hitstop = 0.05;
  if (cop.hp <= 0) { player.copKo = (player.copKo | 0) + 1; copWreck('HẠ XE CẢNH SÁT!'); }
  else banner('ĐÁNH XE CẢNH SÁT!', '', 0.5);
}
/* ---- graded collisions: scrape -> bump -> fall -> thrown clear of the bike ---- */
let used = {};
const useItem = (id) => { if (used[id] || !(save.items[id] > 0)) return false; used[id] = true; save.items[id]--; persist(); return true; };
function hurtBike(d) {
  const p = player; p.hp = Math.max(0, p.hp - d * (1 - 0.08 * lv('armor')) * (save.gear.guard ? 0.8 : 1));
  if (p.hp < maxHp * 0.25 && p.hp > 0 && useItem('kit')) { p.hp = Math.min(maxHp, p.hp + maxHp * 0.5); banner('BỘ SỬA XE NHANH: +50% ĐỘ BỀN', 'good', 1.6); audio.coin(); flash(); }
}
function scrape(away, msg = 'QUẸT XE!') {
  const p = player; if (p.scrapeT > 0) return;
  p.scrapeT = 0.4; p.v *= 0.9; p.xv = away * 4.5; p.wob = 1; hurtBike(1.5);
  sparkAt(p.s, p.x - away * 0.4, 0.7, 12, 0xffc060, 6, 0.35, p.v * 0.6);
  trauma = Math.max(trauma, 0.4); audio.scrape(); audio.hurt(); banner(msg, 'bad', 0.55);
  if (p.hp <= 0) spill(1, 1, away);
}
function bump(vTo, away, msg = 'TÔNG NHẸ!') {
  const p = player; if (p.scrapeT > 0) return;
  p.scrapeT = 0.5; p.v = Math.min(p.v, Math.max(0, vTo)); p.xv = away * 4; p.wob = 0.8; hurtBike(2.5);
  sparkAt(p.s, p.x, 0.7, 10, 0xffd090, 5, 0.3); trauma = Math.max(trauma, 0.55); hitstop = 0.05; audio.hurt(); banner(msg, 'bad', 0.6);
  if (p.hp <= 0) spill(1, 1, away);
}
// Closing speed E (m/s) decides the outcome: < 16 jolt, < 34 hard jolt (still riding), < 50 fall beside the bike, above that thrown clear.
function impact(E, dir, away, msg, vTo = 0) {
  const p = player; if (p.mode !== 'ride') return 0;
  if (E >= 50) { spill(2, dir, away, msg && msg[2], E); return 3; }
  if (E >= 34) { spill(1, dir, away, msg && msg[1], E); return 2; }
  const hard = E >= 16;
  p.v = Math.min(p.v, Math.max(0, vTo), hard ? p.v * 0.45 : p.v * 0.75); p.xv = away * (hard ? 6 : 4); p.wob = hard ? 1.5 : 0.8; p.scrapeT = 0.5; p.invuln = Math.max(p.invuln, hard ? 0.7 : 0.4); p.boost = false;
  hurtBike(1 + E * 0.16);
  sparkAt(p.s, p.x, 0.7, hard ? 18 : 10, 0xffd090, hard ? 7 : 5, 0.35); trauma = Math.max(trauma, hard ? 0.8 : 0.5); hitstop = hard ? 0.08 : 0.05; audio.hurt(); if (hard) audio.scrape();
  if (navigator.vibrate) navigator.vibrate(hard ? 60 : 25);
  banner((msg && msg[0]) || (hard ? 'TÔNG MẠNH - KHỰNG XE!' : 'TÔNG NHẸ!'), 'bad', 0.7);
  if (p.hp <= 0) spill(1, 1, away);
  return 1;
}
// sev 1 = fall beside the bike, sev 2 = rider and bike thrown far apart. dir: +1 carried forward, -1 stopped dead (head-on / wall).
function spill(sev, dir, away, msg, E = 40) {
  const p = player; if (p.mode !== 'ride') return;
  if (pkShield > 0) { pkShield--; if (p.hp <= 0) p.hp = maxHp * 0.15; p.v *= 0.7; p.xv = (away || 0) * 5; p.wob = 1.2; p.invuln = 1.5; banner('KHIÊN ĐỠ ĐÒN!  CÒN ' + pkShield, 'good', 1.0); flash(); audio.coin(); return; }
  if (p.hp > 0 && useItem('shield')) { p.v *= 0.6; p.xv = away * 5; p.wob = 1.5; p.invuln = 1.5; banner('KHIÊN CHỐNG TÉ ĐÃ CỨU BẠN!', 'good', 1.5); flash(); audio.coin(); return; }
  const v = p.v;
  p.mode = 'air'; p.modeT = 0; p.boost = false; p.atkT = -1; p.combo = 0; p.falls++;
  p.bs = p.s; p.bx = p.x; p.ry = 1.0; p.tum = 0; p.byaw = 0;
  if (sev >= 2) {
    p.bv = dir > 0 ? Math.max(18, v * 0.9) : -rand(7, 13); p.bxv = away * rand(3, 8); p.bspin = rand(5, 9) * (Math.random() < 0.5 ? -1 : 1);
    p.rvs = dir > 0 ? v * 0.5 : v * 0.28; p.rvy = rand(7.5, 10); p.rvx = away * rand(1, 4); hurtBike(9 + E * 0.12);
  } else {
    p.bv = dir > 0 ? v * 0.55 : -3; p.bxv = away * rand(1, 3); p.bspin = rand(1.5, 3) * (Math.random() < 0.5 ? -1 : 1);
    p.rvs = dir > 0 ? v * 0.4 : 3; p.rvy = 3.2; p.rvx = away * 2; hurtBike(4 + E * 0.1);
  }
  p.v = 0; p.xv = 0; p.invuln = 99; p.wob = 0;
  hitstop = sev >= 2 ? 0.16 : 0.1; trauma = 1; flash();
  sparkAt(p.s, p.x, 0.8, sev >= 2 ? 40 : 24, 0xffa040, 11, 0.7); sparkAt(p.s, p.x, 0.8, 12, 0xffffff, 6, 0.4);
  audio.crash(); if (navigator.vibrate) navigator.vibrate(sev >= 2 ? 180 : 100);
  if (map.police > 0 && !cop.on) heat += 0.4 * map.police;
  banner(msg || (sev >= 2 ? 'VĂNG XE!' : 'TÉ XE!'), 'bad', 1.2);
  if (p.hp <= 0) endRace('wreck');
}
function updateOffBike(dt) {
  const p = player;
  p.modeT += dt;
  if (p.mode === 'gone') { updateGone(dt); return; }
  if (p.mode === 'serve') { updateServe(dt); return; }
  // the bike slides to rest on its side
  if (Math.abs(p.bv) > 0.1 || Math.abs(p.bxv) > 0.1) {
    p.bs += p.bv * dt; p.bx += p.bxv * dt;
    if (Math.abs(p.bx) > HALF - 0.3) { p.bx = Math.sign(p.bx) * (HALF - 0.3); p.bxv *= -0.4; }
    const z = inZone(p.bs, p.bx, 1); if (z) { p.bx = z.xc - z.sgn * (z.hw + 1.1); p.bv *= 0.5; }
    const dec = 15 * dt; p.bv = Math.abs(p.bv) <= dec ? 0 : p.bv - Math.sign(p.bv) * dec; p.bxv = damp(p.bxv, 0, 2.5, dt);
    p.byaw += p.bspin * dt * clamp(Math.abs(p.bv) / 12, 0.1, 1);
    if (Math.abs(p.bv) > 4 && Math.random() < dt * 40) sparkAt(p.bs, p.bx, 0.12, 2, 0xffb24a, 3, 0.4, p.bv * 0.5);
  }
  if (p.mode !== 'lift') p.blean = damp(p.blean, 1.45 * (p.bspin >= 0 ? 1 : -1), 10, dt);
  if (p.mode === 'air') {
    p.ry += p.rvy * dt; p.rvy -= 22 * dt; p.s += p.rvs * dt; p.x = clamp(p.x + p.rvx * dt, -HALF, HALF);
    if (p.ry <= 0) {
      if (p.rvy < -5) { p.rvy *= -0.3; trauma = Math.max(trauma, 0.4); audio.hurt(); } else p.rvy = 0;
      p.ry = 0; const dec = 17 * dt; p.rvs = Math.abs(p.rvs) <= dec ? 0 : p.rvs - Math.sign(p.rvs) * dec; p.rvx = damp(p.rvx, 0, 5, dt);
      p.tum = damp(p.tum, Math.round(p.tum / (Math.PI * 2)) * Math.PI * 2 - Math.PI / 2, 8, dt);
      if (Math.abs(p.rvs) < 0.3 && p.rvy === 0) { p.rest = (p.rest || 0) + dt; if (p.rest > 0.55) { p.mode = 'run'; p.rest = 0; p.modeT = 0; p.face = Math.atan2(p.bx - p.x, p.bs - p.s); banner(save.items.dash > 0 ? 'CHẠY LẠI DỰNG XE!  SHIFT: SIÊU TỐC ×' + save.items.dash : 'CHẠY LẠI DỰNG XE!', '', 1.4); } }
    } else p.tum += dt * (4 + Math.abs(p.rvs) * 0.25);
  } else if (p.mode === 'run') {
    // on foot the rider is steered with the arrows / WASD; with no key held he heads for the bike by himself
    const ds = p.bs - p.s, dx = p.bx - p.x, d = Math.hypot(ds, dx); let sp = 8.2;
    const ix = clamp((key.right ? 1 : 0) - (key.left ? 1 : 0) + (Math.abs(swipeSteer) > 0.2 ? swipeSteer : 0), -1, 1), iz = (key.up ? 1 : 0) - (key.down ? 1 : 0), manual = ix !== 0 || iz !== 0;
    let mx = d > 1e-3 ? dx / d : 0, mz = d > 1e-3 ? ds / d : 1; if (manual) { const n = Math.hypot(ix, iz); mx = ix / n; mz = iz / n; }
    // "Siêu tốc": a long burst of speed, one charge a go, three seconds between goes
    p.dashCd = Math.max(0, (p.dashCd || 0) - dt);
    const dk = key.nitro || dashQ; dashQ = false;
    if (dk && !p.dashKey && p.dashCd <= 0 && !(p.dashT > 0)) { if (save.items.dash > 0) { save.items.dash--; persist(); p.dashT = 1.2; p.dashCd = 3; p.dashX = mx; p.dashZ = mz; p.footSafe = 1.6; banner('SIÊU TỐC!  CÒN ' + save.items.dash, 'good', 0.8); flash(); fovKick = 8; if (audio.nitroOn) audio.nitroOn(); } else banner('HẾT SIÊU TỐC - MUA Ở CỬA HÀNG › PHỤ KIỆN', '', 1.2); }
    p.dashKey = dk; const dashing = p.dashT > 0;
    if (dashing) { p.dashT -= dt; sp = 66; mx = p.dashX; mz = p.dashZ; sparkAt(p.s, p.x, 0.9, 3, 0xffe066, 4, 0.35); sparkAt(p.s, p.x, 0.5, 2, 0x66d0ff, 3, 0.3); }
    if (manual || dashing || d > 1.0 || Math.abs(p.bv) > 0.5) { const step = manual || dashing ? sp * dt : Math.min(sp * dt, d); p.s += mz * step; p.x = clamp(p.x + mx * step, -HALF - 1.5, HALF + 1.5); p.runPh += dt * (dashing ? 30 : 15); p.face = Math.atan2(mx, mz); p.runDir = mz >= 0 ? 1 : -1; }
    /* the long dash ends at the bike instead of flying past it */
    if (dashing && Math.hypot(p.bs - p.s, p.bx - p.x) <= 1.8) { p.dashT = 0; p.s = p.bs; p.x = clamp(p.bx, -HALF - 1.5, HALF + 1.5); }
    if (!dashing && Math.hypot(p.bs - p.s, p.bx - p.x) <= 1.1 && Math.abs(p.bv) <= 0.5) { p.mode = 'lift'; p.modeT = 0; audio.click(); }
    if (!dashing) footBlock(); footHit(dt);
  } else if (p.mode === 'lift') {
    footHit(dt); if (p.mode !== 'lift') return;
    p.blean = damp(p.blean, 0, 4.5, dt); p.byaw = damp(p.byaw, Math.round(p.byaw / (Math.PI * 2)) * Math.PI * 2, 6, dt);
    if (p.modeT > 0.9) { p.mode = 'ride'; p.s = p.bs; p.x = clamp(p.bx, -HALF, HALF); p.hd = 0; p.v = 0; p.xv = 0; p.lean = 0; p.yaw = 0; p.invuln = 1.6; p.blean = 0; banner('TIẾP TỤC!', 'good', 0.7); }
  }
}
// Height above the road: planks leaning on a flatbed lift the bike, and how far it flies depends on how much faster than the lorry it was going.
function jumpStep(dt) {
  const p = player; let floor = 0, slope = 0, on = null; p.jy = p.jy || 0; p.jvy = p.jvy || 0;
  for (let j = 0; j < NC; j++) {
    const c = cars[j]; if (!c.ramp || !c.on) continue; const rel = p.s - c.s;
    if (!c.told && rel > -150 && rel < -30 && state === 'play') { c.told = true; banner('XE THANG PHÍA TRƯỚC - LEO THANG ĐỂ BAY QUA!', '', 1.8); }
    const fast = p.v - c.v >= RAMP.VMIN, adx = Math.abs(p.x - c.x);
    /* lining up: a bike coming up behind fast enough is eased onto the steps, and once it is on them it is held to the middle */
    if (p.mode === 'ride' && fast && rel > -16 && rel < RAMP.RT && adx < 1.9 && (rel > RAMP.R0 || !(key.left || key.right))) { const k = rel > RAMP.R0 ? 5 : 2.2 * (1 - Math.max(0, -rel - 4) / 12); p.x = damp(p.x, c.x, k, dt); p.xv = damp(p.xv, 0, k, dt); }
    if (Math.abs(p.x - c.x) > (p.rampC === c ? 1.45 : 1.3) || !fast && p.jy < 0.3) continue;
    if (rel > RAMP.R0 && rel <= RAMP.RT) { const u = (rel - RAMP.R0) / (RAMP.RT - RAMP.R0), e = 0.22;
      /* the foot of the steps is rounded off so the front wheel rolls up rather than snapping to the slope */
      const f = u < e ? u * u / (2 * e) : u - e / 2, df = u < e ? u / e : 1, n = 1 - e / 2; floor = RAMP.H * f / n; slope = RAMP.H * df / n / (RAMP.RT - RAMP.R0); on = c; }
    else if (rel > RAMP.RT && rel < RAMP.HL) { floor = RAMP.H; on = c; }
  }
  const vrel = on ? p.v - on.v : 0, surfV = Math.min(RAMP.VYMAX, slope * Math.max(0, vrel) * 0.42);
  p.jy = p.jy || 0; p.jvy = p.jvy || 0; p.air = p.air || 0; p.jTop = p.jTop || 0;
  if (on && floor - p.jy > 0.9) { on = null; floor = 0; slope = 0; } // came at it from the side: no way up from here
  p.rampC = on;
  if (p.jy > floor + 0.03 || p.jvy > surfV + 0.5) {
    p.jvy -= 17 * dt; p.jy += p.jvy * dt; p.air += dt; if (p.jy > p.jTop) p.jTop = p.jy;
    if (p.jy <= floor) {
      const hit = -p.jvy, far = p.air; p.jy = floor; p.jvy = 0; p.air = 0;
      if (far > 0.25) {
        trauma = Math.max(trauma, clamp(hit / 14, 0.3, 1)); sparkAt(p.s, p.x, 0.1, 16, 0xffd090, 6, 0.4, p.v * 0.6); audio.scrape(); if (navigator.vibrate) navigator.vibrate(50);
        if (hit > 15) { hurtBike(4 + (hit - 15) * 1.2); p.wob = 1.2; banner('TIẾP ĐẤT QUÁ MẠNH!', 'bad', 0.9); }
        if (floor === 0 && far > 0.45) { p.invuln = Math.max(p.invuln, 0.9); p.xv *= 0.4; const n = Math.round(4 + far * 6); p.stunt += n; p.nitro = Math.min(1, p.nitro + 0.3); banner('BAY QUA XE THANG!  ' + (p.jTop || 0).toFixed(1) + ' M  +' + n * 3, 'good', 1.4); audio.coin(); }
      }
      p.jTop = 0;
    }
  } else { if (slope > 0 && p.jy === 0 && floor > 0) p.jTop = 0; p.jy = floor; p.jvy = surfV; p.air = 0; }
  p.jp = damp(p.jp || 0, p.air > 0 ? clamp(0.1 + Math.atan2(p.jvy, 16) * 0.85, -0.22, 0.55) : Math.atan(slope), p.air > 0 ? 4 : 9, dt); // in the air the nose stays up and only levels out for the landing, rear wheel first
}
// is the bike in (or at the mouth of) a side street?
function alleyAt(s, x) { if (Math.abs(x) < HALF - 0.5 || T.OPEN) return null; const sd = Math.sign(x); for (const cr of world.crosses) if (Math.abs(T.wrap(s - cr.s)) < world.alleyHalf + (Math.abs(x) > HALF + 1.2 ? 2 : -0.6) && cr.sides.includes(sd)) return cr; return null; }
// over the edge: into the sea on a coast road, down the valley on a pass. That ends the race.
function goOver(drop) {
  const p = player, river = world.biomeAt(p.s) === 'bridge', sea = river || world.biomeAt(p.s) === 'coast';
  Object.assign(p, { mode: 'gone', modeT: 0, goneKind: sea ? 'sea' : 'cliff', bs: p.s, bx: p.x, bv: p.v * 0.8, gx: drop * Math.max(7, Math.abs(p.xv) + 5), by: 0, gvy: 5.5, byaw: 0, bspin: 4, ry: 1, tum: 0, boost: false, splash: false, invuln: 99 });
  trauma = 1; flash(); audio.crash(); if (navigator.vibrate) navigator.vibrate(200); banner(river ? 'LAO XUỐNG SÔNG!' : sea ? 'LAO XUỐNG BIỂN!' : 'LAO XUỐNG VỰC!', 'bad', 1.8);
  sparkAt(p.s, p.x, 0.6, 30, 0xffa040, 10, 0.6, p.v * 0.5);
}
function updateGone(dt) {
  const p = player; p.bs += p.bv * dt; p.bv *= 1 - 0.4 * dt; p.bx += p.gx * dt; p.gvy -= 20 * dt; p.by += p.gvy * dt; p.byaw += p.bspin * dt; p.blean = damp(p.blean, 1.2, 4, dt);
  p.s = p.bs + 1.2; p.x = p.bx + Math.sign(p.gx) * 0.8; p.ry = p.by + 1.6; p.tum += dt * 6;
  if (p.goneKind === 'sea' && !p.splash && p.by < -3.5) { p.splash = true; sparkAt(p.bs, p.bx, -3, 46, 0xdff4ff, 9, 0.9); sparkAt(p.bs, p.bx, -3, 24, 0x7cc8ff, 6, 1.1); audio.burst(0.9, 1800, 300, 0.6, 'lowpass', 0.6); }
  if (p.modeT > 2.1) { p.hp = 0; endRace(p.goneKind); }
}
/* extra patrol cars: once a chase is on, one or two more may join it */
const backs = [0, 1].map(() => { const o = M.makePolice(); o.grp.visible = false; scene.add(o.grp); return { o, on: false, s: 0, x: 0, v: 0, yaw: 0, spin: 0, cool: 0 }; });
let backN = -1;
function updateBackup(dt) {
  const p = player, chase = cop.on && cop.tg < 0 && (cop.state === 'chase' || cop.state === 'uturn') && state === 'play';
  if (!cop.on) { backN = -1; }
  else if (chase && backN < 0) { const r = Math.random(); backN = r < 0.4 ? 0 : r < 0.75 ? 1 : 2; if (backN) { banner('CẢNH SÁT GỌI THÊM ' + backN + ' XE CHI VIỆN!', 'bad', 1.8); for (const b of backs) b.cool = 0; } }
  backs.forEach((b, i) => {
    if (!b.on) { if (chase && i < backN && b.cool >= 0 && (b.cool += dt) > 1.5 + i * 2.5) { Object.assign(b, { on: true, s: p.s - 75 - i * 20, x: i ? 1.7 : 5.1, v: p.v + 10, yaw: 0, spin: 0 }); wearPolice(b.o); b.o.grp.visible = true; audio.siren && audio.siren(); } return; }
    const off = () => { b.on = false; b.o.grp.visible = false; };
    if (b.spin > 0) { b.spin -= dt; b.v = Math.max(0, b.v - 28 * dt); b.yaw += 7 * dt * clamp(b.v / 15, 0.15, 1); b.s += b.v * dt; if (b.spin <= 0 && Math.abs(b.s - p.s) > 90) { off(); b.cool = -1; } return; }
    const gap = p.s - b.s;
    if (!chase || Math.abs(gap) > 260) { b.v = damp(b.v, 0, 1.2, dt); b.s += b.v * dt; if (Math.abs(gap) > 130 || b.v < 1.5) { off(); b.cool = chase ? 0 : -1; } return; }
    const want = i ? 8 : -1.5, vT = clamp(p.v * Math.cos(p.hd || 0) + (gap - want) * 0.9, 0, VMAX * 1.1); b.v = damp(b.v, vT, 1.5, dt); b.s += b.v * dt;
    const side = Math.abs(gap) < 5.5, tx = clamp(side ? p.x : p.x + (i ? 0 : 2.4 * Math.sign(b.x - p.x || 1)), -HALF + 1, HALF - 1), dxT = clamp(tx - b.x, -1, 1);
    b.x += dxT * 3.4 * dt; b.yaw = damp(b.yaw, -dxT * 0.14, 6, dt);
    for (let j = 0; j < NC; j++) { const c = cars[j]; if (Math.abs(c.s - b.s) < c.halfLen + 2.2 && Math.abs(c.x - b.x) < c.halfW + 0.95) { b.spin = 2.2; c.v *= 0.5; sparkAt(b.s, b.x, 0.8, 30, 0xffa040, 9, 0.6); audio.crash(); if (Math.abs(gap) < 120) banner('XE CHI VIỆN GẶP TAI NẠN!', 'good', 1.3); break; } }
    if (p.mode === 'ride' && p.invuln <= 0 && Math.abs(gap) < 2.7 && Math.abs(p.x - b.x) < 1.3 && (p.jy || 0) < 1.6) { impact(22 + Math.abs(b.v - p.v) * 1.1, 1, p.x >= b.x ? 1 : -1, ['CẢNH SÁT ÉP XE!', 'CẢNH SÁT TÔNG - TÉ XE!', 'CẢNH SÁT TÔNG - VĂNG XE!'], p.v * 0.7); b.v *= 0.85; }
    if (p.mode !== 'ride' && Math.abs(gap) < 14) b.v = damp(b.v, 0, 4, dt);
  });
}
function renderBackup() {
  const ph = Math.floor(performance.now() / 140) % 2;
  for (const b of backs) if (b.on) { T.frame(b.s, f1); const g = b.o; g.grp.position.copy(f1.pos).addScaledVector(f1.right, b.x); g.grp.rotation.y = -f1.h + b.yaw; const live = b.spin <= 0; g.red.material.emissiveIntensity = live && ph ? 6 : 0; g.blue.material.emissiveIntensity = live && !ph ? 6 : 0; addBlob(g.grp.position, -f1.h, g.halfW * 2 + 0.9, g.halfLen * 2 + 1); }
}
// Patrol cars: three uploaded models. Each unit picks one afresh every time it comes out, so a chase can mix them.
const polScenes = [];
function wearPolice(o) { if (!polScenes.length) return; const vs = pick(polScenes); if (o.pm) o.grp.remove(o.pm); for (const ch of [...o.grp.children]) if (ch !== o.red && ch !== o.blue) ch.visible = false; o.pm = vs.scene.clone(true); o.grp.add(o.pm); o.grp.add(o.red, o.blue); o.red.visible = o.blue.visible = true; o.red.scale.set(0.7, 0.7, 0.7); o.blue.scale.set(0.7, 0.7, 0.7); o.red.position.set(-0.26, vs.top - 0.02, 0.18); o.blue.position.set(0.26, vs.top - 0.02, 0.18); o.halfLen = vs.halfLen; o.halfW = vs.halfW; o.top = vs.top + 0.05; }
for (const f of ['v_pol1', 'v_pol2', 'v_pol3']) GL.load(f + '.json', (g) => { polScenes.push(prepModel(g, FITL[f])); for (const o of [copCar, ...backs.map((b) => b.o)]) if (!o.pm) wearPolice(o); }, undefined, () => {}, 1);
// Flyovers: two uploaded aircraft, one picked afresh for each pass
const PLANES = [['v_plj', 34, null], ['v_plw', 30, [0, 0, 0]], ['v_pl15', 34, null], ['v_plf', 28, [Math.PI, 0, 0]]]; // [file, size in metres, rotation that puts the nose along +z, or null to lay the long axis that way]
const planeKinds = []; let planeWas = false;
let planesAsked = false;
function needPlanes() { if (planesAsked) return; planesAsked = true; for (const [f, len, rot] of PLANES) GL.load(f + '.json', (g) => { const pl = weather.plane; if (!pl) return; const sc = g.scene; bakeSkins(sc); mergeByMaterial(sc); sc.updateMatrixWorld(true);
  const b0 = meshBox(sc), s0 = b0.getSize(new THREE.Vector3()), k = len / Math.max(s0.x, s0.y, s0.z, 1e-6), t = new THREE.Group(); sc.position.set(-(b0.min.x + b0.max.x) / 2, -(b0.min.y + b0.max.y) / 2, -(b0.min.z + b0.max.z) / 2); t.add(sc); t.scale.setScalar(k); if (rot) t.rotation.set(rot[0], rot[1], rot[2]); else if (s0.x > s0.z) t.rotation.y = Math.PI / 2;
  sc.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.material.fog = false; } }); const lamps = pl.userData.lamps || []; for (const ch of [...pl.children]) if (!lamps.includes(ch) && !planeKinds.includes(ch)) ch.visible = false; t.visible = !planeKinds.length; t.name = f; pl.add(t); planeKinds.push(t); }, undefined, () => {}, true); }
/* The wild map's animals, from the uploaded models. They live all round the lap (no waves): each has a home spot, lies or grazes there, wanders,
   and goes for whatever comes near - the player, rivals, people on foot, the police and animals of other kinds. Only those near the player are simulated and drawn. */
const SP = {
  buf: { len: 3.3, hw: 0.8, walk: 2.5, run: 13, sight: 40, pow: 3, aggr: 1, msg: ['TRÂU HÚC!', 'TRÂU HÚC - TÉ XE!', 'TRÂU HÚC - VĂNG XE!'] },
  cro: { file: 'a_cro', len: 6.5, hw: 0.9, walk: 1.3, run: 6.5, sight: 20, pow: 4, aggr: 1, lazy: 1, msg: ['CÁ SẤU CẮN!', 'CÁ SẤU ĐỚP - TÉ XE!', 'CÁ SẤU QUẬT - VĂNG XE!'] },
  ana: { file: 'a_ana', len: 15, hw: 0.8, walk: 1.2, run: 3.2, sight: 16, pow: 5, aggr: 1, lazy: 1, msg: ['ĐỤNG TRĂN KHỔNG LỒ!', 'CÁN TRĂN - TÉ XE!', 'TRĂN QUẬT - VĂNG XE!'] },
  elp: { file: 'a_elp', len: 6.5, hw: 1.3, walk: 2, run: 9, sight: 26, pow: 6, aggr: 1, msg: ['VOI QUẬT!', 'VOI HÚC - TÉ XE!', 'VOI HẤT - VĂNG XE!'] },
  coy: { file: 'a_coy', len: 1.8, hw: 0.4, walk: 3, run: 15, sight: 42, pow: 1, aggr: 1, msg: ['SÓI ĐỒNG CỎ CẮN!', 'SÓI VỒ - TÉ XE!', 'SÓI VỒ - VĂNG XE!'] },
  der: { file: 'a_der', tall: 2.1, len: 2, hw: 0.5, walk: 0, run: 14, sight: 28, pow: 0, flee: 1, still: 1, msg: ['ĐỤNG HƯƠU!', 'TÔNG HƯƠU - TÉ XE!', 'TÔNG HƯƠU - VĂNG XE!'] },
  bra: { file: 'a_bra', len: 26, hl: 4.5, hw: 2.1, walk: 1.5, run: 1.5, sight: 0, pow: 9, still: 1, msg: ['ĐỤNG KHỦNG LONG!', 'TÔNG KHỦNG LONG - TÉ XE!', 'KHỦNG LONG GIẪM - VĂNG XE!'] },
};
const WILD = [], FENCE = { 1: [], [-1]: [] }, FX = HALF + 1.75; let beastAsked = false, wildT = 0, fenDef = null, fenAsked = false;
const fenced = (s, sd) => { const L = FENCE[sd >= 0 ? 1 : -1]; for (let i = 0; i < L.length; i++) if (s > L[i][0] && s < L[i][1]) return true; return false; };
/* stretches of fence along the edge of the wild map's road, with open gaps between them: one instanced batch per stretch, so stretches out of view cost nothing */
function placeFences() {
  if (!map || !map.wild) return;
  if (!fenDef) { if (!fenAsked) { fenAsked = true; GL.load('a_fen.json', (g) => { const sc = g.scene; mergeByMaterial(sc); sc.updateMatrixWorld(true); const b = meshBox(sc), sz = b.getSize(new THREE.Vector3()), PL = 3.6, k = PL / Math.max(sz.x, sz.z, 1e-4), parts = [];
      const fix = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)); if (sz.x > sz.z) fix.premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2));
      sc.traverse((m) => { if (m.isMesh) { const geo = m.geometry.clone(); geo.applyMatrix4(m.matrixWorld); geo.applyMatrix4(fix); geo.computeVertexNormals(); const mat = m.material; mat.transparent = false; mat.alphaTest = 0.4; mat.depthWrite = true; mat.side = THREE.DoubleSide; parts.push([geo, mat]); } });
      fenDef = { parts, PL }; placeFences(); }, undefined, () => {}); } return; }
  const f = T.makeFrame(), mm = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), PL = fenDef.PL;
  for (const sd of [1, -1]) for (const [s0, s1] of FENCE[sd]) { const n = Math.max(1, Math.floor((s1 - s0) / PL));
    for (const [geo, mat] of fenDef.parts) { const im = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) { T.frame(s0 + (i + 0.5) * PL, f); v.copy(f.pos).addScaledVector(f.right, sd * (FX + 0.35)); v.y = f.pos.y; q.setFromAxisAngle(up, -f.h); mm.compose(v, q, one); im.setMatrixAt(i, mm); }
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; wildG.add(im); } }
}
for (const q of cows) q.kind = 'buf';
{ const n = TOUCH ? { cro: 2, ana: 1, elp: 1, coy: 3, der: 2, bra: 1 } : { cro: 3, ana: 2, elp: 2, coy: 4, der: 3, bra: 2 };
  for (const k of Object.keys(n)) for (let i = 0; i < n[k]; i++) { const grp = new THREE.Group(); grp.visible = false; scene.add(grp); cows.push({ on: false, s: 0, x: 0, dir: 1, v: 0, ph: 0, stun: 0, o: { grp }, beast: k, kind: k, hl: SP[k].hl || SP[k].len / 2 }); } }
function dressAnimal(q) {
  if (q.kind === 'buf') { dressCow(q); return; }
  const def = SP[q.kind]; if (!def.scene || q.rig) return; const h = new THREE.Group(); h.rotation.y = def.yaw;
  if (def.still) { const o = def.scene.clone(true); o.scale.multiplyScalar(def.k); o.position.y -= def.y0 * def.k; o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = !TOUCH; } }); h.add(o); q.rig = { h }; }
  else { const o = SkeletonUtils.clone(def.scene); o.scale.multiplyScalar(def.k); o.position.y -= def.y0 * def.k; o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = !TOUCH; } }); h.add(o);
    const mixer = new THREE.AnimationMixer(o), aM = mixer.clipAction(def.move), aB = def.bite ? mixer.clipAction(def.bite) : null, aI = def.idle ? mixer.clipAction(def.idle) : null; aM.play(); q.rig = { h, mixer, aM, aB, aI, cur: aM }; }
  q.o.grp.add(h);
}
function needBeasts() {
  if (beastAsked) return; beastAsked = true;
  for (const k of Object.keys(SP)) if (SP[k].file) GL.load(SP[k].file + '.json', (g) => {
    const sc = g.scene, def = SP[k]; sc.updateMatrixWorld(true); let box;
    if (def.still) { bakeSkins(sc); sc.updateMatrixWorld(true); box = meshBox(sc); }
    else { box = new THREE.Box3(); sc.traverse((m) => { if (m.isSkinnedMesh) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); } }); }
    const sz = box.getSize(new THREE.Vector3()); def.scene = sc; def.k = def.tall ? def.tall / Math.max(sz.y, 1e-4) : def.len / Math.max(sz.x, sz.z, 1e-4); def.y0 = box.min.y; def.yaw = sz.x > sz.z ? Math.PI / 2 : Math.PI;
    def.move = g.animations.find((a) => /Run/i.test(a.name)) || g.animations[0]; def.bite = g.animations.find((a) => /Bite|Strike|Attack/i.test(a.name)); def.idle = g.animations.find((a) => /Idle/i.test(a.name));
    for (const q of cows) if (q.kind === k && q.on) dressAnimal(q);
  }, undefined, () => {});
}
function makeWild() {
  for (const a of WILD) if (a.q) { a.q.on = false; a.q.o.grp.visible = false; a.q.w = null; } WILD.length = 0; if (!map || !map.wild) return;
  let sd0 = ((map.seed || 1) * 7919 + 13) & 0x7fffffff; const rnd = () => (sd0 = (sd0 * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const mk = (k, s, x) => WILD.push({ mean: rnd() < 0.22, k, s, x, hs: s, hx: x, st: 'idle', t: k === 'bra' ? 15 + rnd() * 60 : rnd() * 10, vs: 0, vx: 0, yaw: rnd() * 6.28, ds_: 0, dx_: 1, stun: 0, cd: 0, bite: 0, ft: 0, ph: rnd() * 6, out: false, q: null });
  let lastBra = -400; FENCE[1].length = 0; FENCE[-1].length = 0;
  for (const sd of [1, -1]) for (let s = 170 + rnd() * 120; s < T.LENGTH - 260;) { const len = 110 + rnd() * 260; FENCE[sd].push([s, Math.min(s + len, T.LENGTH - 130)]); s += len + 70 + rnd() * 220; }
  for (let s = 200; s < T.LENGTH - 120; s += 28 + rnd() * 40) {
    const r = rnd(), sd = rnd() < 0.5 ? 1 : -1, k = r < 0.2 ? 'cro' : r < 0.32 ? 'ana' : r < 0.48 ? 'buf' : r < 0.6 ? 'elp' : r < 0.72 ? 'coy' : r < 0.94 || s - lastBra < 1400 ? 'der' : 'bra'; if (k === 'bra') lastBra = s;
    if (k === 'coy') { for (let i = 0; i < 3; i++) mk(k, s + i * 3, sd * (HALF + 3 + rnd() * 8)); }
    else if (k === 'bra') mk(k, s, sd * (HALF + 6 + rnd() * 3));
    else if (k === 'cro' || k === 'ana') mk(k, s, rnd() < 0.07 && !fenced(s, 1) && !fenced(s, -1) ? (rnd() * 2 - 1) * (HALF - 1) : sd * (HALF + 2.6 + rnd() * 6));
    else mk(k, s, sd * (HALF + 3 + rnd() * 9));
  }
}
function wildStep(dt, playing) {
  const p = player, wd = (d) => (T.OPEN ? d : T.wrap(d));
  wildT -= dt; if (wildT <= 0) { wildT = 0.35; for (const a of WILD) { const ds = wd(a.s - p.s);
    if (a.q) { if (ds < -110 || ds > 470) { a.q.on = false; a.q.o.grp.visible = false; a.q.w = null; a.q = null; } }
    else if (ds > -80 && ds < 430) { const q = cows.find((e) => e.kind === a.k && !e.on); if (q) { a.q = q; q.w = a; q.on = true; q.stun = 0; dressAnimal(q); q.o.grp.visible = true; } } } }
  const act = WILD.filter((a) => a.q);
  for (const a of act) {
    const D = SP[a.k], q = a.q; a.t -= dt; if (a.cd > 0) a.cd -= dt; if (a.bite > 0) a.bite -= dt;
    let ws = 0, wx = 0, got = null, bd = D.sight, ts = 0, tx = 0, dist = 1;
    /* m scales how far it notices that kind of target: other animals from well off, people only close by */
    const see = (s2, x2, lead, who, m) => { const d = wd(s2 - a.s) + lead, dd = Math.hypot(d, x2 - a.x); if (dd / m < bd) { bd = dd / m; dist = dd; ts = d; tx = x2 - a.x; got = who; } };
    if (a.stun > 0) a.stun -= dt;
    else {
      if (D.aggr || D.flee) {
        /* most animals leave people alone; the few bad-tempered ones (and anything a person rides right up to) go for them. Deer bolt from everyone. */
        const hm = D.flee ? 1 : a.mean ? 0.7 : 0.16;
        if (playing && (p.mode === 'ride' || p.mode === 'run')) see(p.s, p.x, p.mode === 'ride' ? p.v * 0.3 * hm : 0, 'p', hm);
        for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive') see(r.s, r.x, r.v * 0.3 * hm, 'r', hm); }
        if (cop.on) see(cop.s, cop.x, 0, 'c', hm);
        for (const w of peds) if (w.on && !(w.fall > 0) && Math.abs(w.x) < RH + 2) see(w.s, w.x, 0, 'w', hm);
        for (const b of act) if (b !== a && b.k !== a.k) { const Db = SP[b.k]; if (D.flee ? Db.aggr : (Db.pow < 9 && D.pow >= Db.pow - 2 && !(a.cd > 0))) see(b.s, b.x, 0, b, 1.7); }
      }
      if (a.ft > 0) { a.ft -= dt; ws = a.fs; wx = a.fx; if (Math.abs(a.x) > HALF + 14 && a.fx * a.x > 0) wx = 0; }
      else if (got && D.flee) { const n = dist || 1; a.fs = -ts / n * D.run; a.fx = -tx / n * D.run; if (Math.abs(a.x) > HALF + 12) a.fx = -Math.sign(a.x) * D.run; a.ft = 1.2; ws = a.fs; wx = a.fx; }
      else if (got) { const n = Math.hypot(ts, tx) || 1; ws = ts / n * D.run; wx = tx / n * D.run; a.st = 'hunt'; a.t = 2; }
      else if (a.st === 'go') { const d = wd(a.gs - a.s), e = a.gx - a.x, n = Math.hypot(d, e); if (n < 1.2 || a.t <= 0) { a.st = 'idle'; a.t = a.k === 'bra' ? (a.out ? rand(4, 9) : rand(40, 90)) : rand(5, 14) * (D.lazy ? 2.5 : 1); } else { ws = d / n * D.walk; wx = e / n * D.walk; } }
      else if (a.t <= 0) {
        /* time to move: out onto the road, or back to its own spot */
        if (D.walk > 0) { a.st = 'go'; a.t = 45; a.out = !a.out && Math.random() < (a.k === 'bra' ? 0.6 : 0.22) && !fenced(a.hs, a.hx); a.gs = a.hs + rand(-16, 16); a.gx = a.out ? rand(-HALF + 1, HALF - 1) * (a.k === 'bra' ? 0.5 : 1) : a.hx + rand(-3, 3); } else { a.st = 'idle'; a.t = rand(5, 12); }
      }
    }
    a.vs = damp(a.vs, ws, 3, dt); a.vx = damp(a.vx, wx, 3, dt); a.s += a.vs * dt; a.x = clamp(a.x + a.vx * dt, -HALF - 18, HALF + 18); if (!T.OPEN) a.s = T.wrap(a.s);
    /* a fence keeps it on whichever side it is on */
    { const sx = a.x >= 0 ? 1 : -1; if (fenced(a.s, sx)) { const ax = Math.abs(a.x); if (Math.abs(a.px == null ? a.x : a.px) >= FX) a.x = sx * Math.max(ax, FX + 0.5 + D.hw); else a.x = sx * Math.min(ax, FX - 0.6 - D.hw * 0.5); } a.px = a.x; }
    const sp = Math.hypot(a.vs, a.vx); if (sp > 0.5) { a.yaw = -Math.atan2(a.vx, a.vs); a.ds_ = a.vs / sp; a.dx_ = a.vx / sp; }
    const g = q.rig; if (g && g.mixer) { let want = a.bite > 0 && g.aB ? g.aB : sp > 0.4 ? g.aM : g.aI, rate = want === g.aM ? clamp(sp / (D.run * 0.75), 0.35, 1.6) : 1; if (!want) { want = g.aM; rate = 0; } if (want && g.cur !== want) { if (g.cur) g.cur.stop(); want.reset().play(); g.cur = want; } g.mixer.update(dt * rate); }
    a.ph += dt * (a.k === 'der' ? 10 : 2.2); q.hop = D.still && sp > 0.8 ? Math.abs(Math.sin(a.ph)) * (a.k === 'der' ? 0.55 : 0.22) : 0;
    q.s = a.s; q.x = a.x; q.yaw = a.yaw;
    if (a.stun > 0) continue;
    const hit = (s2, x2, pad) => { const d = wd(s2 - a.s), e = x2 - a.x, al = d * a.ds_ + e * a.dx_, pe = -d * a.dx_ + e * a.ds_; return Math.abs(al) < q.hl + pad && Math.abs(pe) < D.hw + pad; };
    if (playing && p.mode === 'ride' && p.invuln <= 0 && hit(p.s, p.x, 0.5 + p.v * dt * 0.5)) { a.stun = 1.2; a.bite = 1; audio.tone(110, 60, 0.9, 0.5, 'sawtooth'); impact(p.v + 6, -1, a.x - p.x <= 0 ? 1 : -1, D.msg, 2); }
    for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive' && hit(r.s, r.x, 0.5 + r.v * dt * 0.5)) { r.state = 'fall'; r.t = 0; r.spin = r.x >= a.x ? 1 : -1; r.wind = -1; r.dmg += 16 + r.v * 0.3; a.stun = 1; a.bite = 1; } }
    for (const w of peds) if (w.on && !(w.fall > 0) && hit(w.s, w.x, 0.4)) { knockJog(w); a.bite = 1; }
    if (cop.on && D.pow >= 3 && cop.state !== 'off' && hit(cop.s, cop.x, 1.3)) { a.stun = 2; a.bite = 1.2; copWreck('CẢNH SÁT BỊ THÚ DỮ TẤN CÔNG - CẮT ĐUÔI!'); }
    if (got && typeof got === 'object' && !(a.cd > 0) && hit(got.s, got.x, SP[got.k].hw + 0.4)) {
      /* two animals of different kinds meet: they go at each other, and the weaker one is driven off */
      const b = got, Db = SP[b.k], lose = D.pow === Db.pow ? (Math.random() < 0.5 ? a : b) : D.pow < Db.pow ? a : b, win = lose === a ? b : a, Dl = SP[lose.k];
      a.bite = b.bite = 1.4; a.cd = b.cd = 6; win.stun = 1.3; lose.stun = 0.7; lose.ft = 5; lose.fs = (wd(lose.s - win.s) >= 0 ? 1 : -1) * Math.max(Dl.run, 3) * 0.6; lose.fx = (lose.x >= win.x ? 1 : -1) * Math.max(Dl.run, 3) * 0.6;
      sparkAt(a.s, a.x, 0.8, 10, 0xffe0c0, 4, 0.4);
    }
  }
}
/* The fire dragon, from the uploaded animated model. Out of town (and all the time on the wild map) it appears out of nowhere, wheels about the sky ahead, and is gone again;
   on some passes it drops low and breathes fire onto one half of the road, which burns for a few seconds and has to be ridden round. */
const drg = { asked: false, g: null, mixer: null, on: false, t: 5, life: 0, T: 1, ph: 0, side: 1, fireAt: -1, plan: false, fire: 0, burn: 0, fs: 0, fx: 0, pos: new THREE.Vector3(), tp: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0), d: new THREE.Vector3() };
function needDragon() {
  if (drg.asked) return; drg.asked = true;
  GL.load('a_drg.json', (g) => {
    const o = g.scene; o.updateMatrixWorld(true); const box = new THREE.Box3(); o.traverse((m) => { if (m.isSkinnedMesh) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); m.frustumCulled = false; m.castShadow = false; } });
    const sz = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), k = 46 / Math.max(sz.x, sz.z, 1e-4); o.scale.multiplyScalar(k); o.position.sub(c.multiplyScalar(k));
    const h = new THREE.Group(); h.add(o); h.rotation.y = sz.x > sz.z ? -Math.PI / 2 : 0; drg.g = new THREE.Group(); drg.g.add(h); drg.g.visible = false; scene.add(drg.g);
    if (g.animations[0]) { drg.mixer = new THREE.AnimationMixer(o); drg.mixer.clipAction(g.animations[0]).play(); }
  }, undefined, () => {}, map && map.wild ? undefined : 6);
}
function dragonOff() { drg.on = false; drg.fire = 0; drg.burn = 0; drg.t = rand(4, 9); if (drg.g) drg.g.visible = false; }
function dragonStep(dt, playing) {
  const p = player, bz = world.biomeAt(p.s), wild = !!map.wild, okZone = !wild && (bz === 'rural' || bz === 'pass'), wd = (d) => (T.OPEN ? d : T.wrap(d));
  if (drg.burn > 0) {
    /* the patch of road it set alight */
    drg.burn -= dt; for (let i = 0; i < 3; i++) sparkAt(drg.fs + rand(-8, 8), drg.fx + rand(-HALF / 2, HALF / 2), rand(0.1, 1.2), 2, Math.random() < 0.5 ? 0xff6a00 : 0xffd040, 4, 0.5);
    const hw = HALF / 2 + 0.4;
    if (playing && p.mode === 'ride' && p.invuln <= 0 && Math.abs(wd(p.s - drg.fs)) < 8.5 && Math.abs(p.x - drg.fx) < hw) impact(p.v + 8, 1, p.x >= drg.fx ? 1 : -1, ['BỎNG LỬA RỒNG!', 'LỬA RỒNG - TÉ XE!', 'LỬA RỒNG - VĂNG XE!'], 2);
    for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive' && Math.abs(wd(r.s - drg.fs)) < 8.5 && Math.abs(r.x - drg.fx) < hw) { r.state = 'fall'; r.t = 0; r.spin = r.x >= drg.fx ? 1 : -1; r.wind = -1; r.dmg += 20; } }
  }
  if (!drg.g) { if (okZone && playing) needDragon(); return; }
  if (!drg.on) {
    drg.t -= dt; if (!(drg.t <= 0 && okZone && playing)) return;
    drg.on = true; drg.life = drg.T = rand(11, 17); drg.ph = rand(0, 6.28); drg.side = Math.random() < 0.5 ? 1 : -1; drg.plan = false; drg.fire = 0;
    drg.fireAt = Math.random() < (wild ? 0.7 : 0.5) ? rand(4, drg.T - 5) : -1; drg.g.visible = true; drg.first = true;
  }
  drg.life -= dt; const el = drg.T - drg.life, u = el / drg.T;
  let low = false;
  if (drg.fireAt > 0 && el > drg.fireAt - 2.2 && !drg.plan) { drg.plan = true; drg.fs = p.s + clamp(p.v * 5, 110, 300); drg.fx = (Math.random() < 0.5 ? -1 : 1) * HALF / 2; if (world.biomeAt(drg.fs) === 'city' || world.biomeAt(drg.fs) === 'bridge') drg.fireAt = -1; }
  if (drg.fireAt > 0 && drg.plan && el > drg.fireAt - 2.2 && el < drg.fireAt + 3.4) {
    low = true; T.frame(drg.fs - 24, f3); drg.tp.copy(f3.pos).addScaledVector(f3.right, drg.fx * 0.6); drg.tp.y += 13;
    if (el > drg.fireAt && drg.fire <= 0 && drg.burn <= 0 && el < drg.fireAt + 0.5) { drg.fire = 2.8; drg.burn = 7; if (playing) banner('RỒNG PHUN LỬA - NÉ SANG BÊN!', 'bad', 1.6); audio.tone(70, 40, 1.4, 0.6, 'sawtooth'); }
  } else { T.frame(p.s + 95 + 50 * Math.sin(u * 3.1 + drg.ph), f3); drg.tp.copy(f3.pos).addScaledVector(f3.right, drg.side * 55 * Math.cos(u * 6.3 + drg.ph)); drg.tp.y += 24 + 8 * Math.sin(u * 9 + drg.ph); }
  if (drg.first) { drg.pos.copy(drg.tp); drg.first = false; }
  drg.d.copy(drg.tp).sub(drg.pos); drg.pos.addScaledVector(drg.d, 1 - Math.exp(-(low ? 1.6 : 1.1) * dt));
  /* nose along the way it is going; down at the road while it breathes fire */
  if (drg.fire > 0) { T.frame(drg.fs, f3); drg.d.copy(f3.pos).sub(drg.pos); }
  if (drg.d.lengthSq() > 0.01) { drg.m.lookAt(drg.d.set(drg.pos.x + drg.d.x, drg.pos.y + drg.d.y * (drg.fire > 0 ? 1 : 0.25), drg.pos.z + drg.d.z), drg.pos, drg.up); drg.q.setFromRotationMatrix(drg.m); drg.g.quaternion.slerp(drg.q, 1 - Math.exp(-3 * dt)); }
  drg.g.position.copy(drg.pos); drg.g.scale.setScalar(clamp(Math.min(el * 2.5, drg.life * 2.5), 0.02, 1)); if (drg.mixer) drg.mixer.update(dt);
  if (drg.fire > 0) {
    /* the jet: sparks strung from its head down to the road */
    drg.fire -= dt; T.frame(drg.fs, f3);
    for (let i = 0; i < 6; i++) { const k = Math.random(); bv.copy(drg.pos).lerp(f3.pos, k); bv.addScaledVector(f3.right, drg.fx * k + rand(-1, 1) * (1 + 3 * k)); sparks(bv, 2, k < 0.5 ? 0xffe070 : 0xff6a00, 5, 0.45, 1, { x: 0, z: 0 }); }
  }
  if (drg.life <= 0) { drg.on = false; drg.g.visible = false; drg.t = wild ? rand(4, 9) : rand(25, 60); }
}
/* buffalo: the uploaded animated model, cloned for each of the three animals of a stampede */
let BUF = null;
function dressCow(q) {
  if (!BUF || q.rig || q.beast) return; for (const ch of q.o.grp.children) ch.visible = false;
  const o = SkeletonUtils.clone(BUF.scene); o.scale.multiplyScalar(BUF.k); o.position.y -= BUF.y0 * BUF.k; o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = !TOUCH; } });
  const h = new THREE.Group(); h.add(o); h.rotation.y = BUF.yaw; const mixer = new THREE.AnimationMixer(o), aM = mixer.clipAction(BUF.run); aM.play(); q.rig = { h, mixer, aM, cur: aM }; q.o.grp.add(h);
}
GL.load('a_buf.json', (g) => {
  const sc = g.scene; sc.updateMatrixWorld(true); const box = new THREE.Box3(); sc.traverse((m) => { if (m.isSkinnedMesh) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
  const sz = box.getSize(new THREE.Vector3()); BUF = { scene: sc, run: g.animations[0], k: 1.8 / Math.max(1e-4, sz.y), y0: box.min.y, yaw: BUF_YAW }; for (const q of cows) dressCow(q);
}, undefined, () => {}, 1);
/* the uploaded rigged characters: people walking, running and crossing the road, and the crowd at the finish */
const PEOPLE = [];
for (let i = 0; i < 12; i++) GL.load('p' + i + '.json', (g) => {
  const sc = g.scene; sc.updateMatrixWorld(true); const box = new THREE.Box3(); sc.traverse((m) => { if (m.isSkinnedMesh) { m.computeBoundingBox(); box.union(m.boundingBox.clone().applyMatrix4(m.matrixWorld)); } });
  const h = Math.max(1e-4, box.max.y - box.min.y); PEOPLE.push({ scene: sc, walk: g.animations.find((a) => a.name === 'walk') || g.animations[0], run: g.animations.find((a) => a.name === 'run') || g.animations[0], k: 1.7 / h, y0: box.min.y });
}, undefined, () => {}, 2);
function makePerson(def, faceZ) {
  const o = SkeletonUtils.clone(def.scene), k = def.k * rand(0.94, 1.05); o.scale.multiplyScalar(k); o.position.y -= def.y0 * k; if (!faceZ) o.rotation.y = Math.PI;
  o.traverse((m) => { if (m.isMesh) { m.frustumCulled = false; m.castShadow = !TOUCH; } });
  const holder = new THREE.Group(); holder.add(o); const mixer = new THREE.AnimationMixer(o), aW = mixer.clipAction(def.walk), aR = mixer.clipAction(def.run);
  return { holder, o, mixer, aW, aR, cur: null };
}
function personGait(m, run) { const a = run ? m.aR : m.aW; if (m.cur === a) return; if (m.cur) m.cur.stop(); a.reset().play(); m.cur = a; }
// give a pedestrian slot one of the models (a fresh pick every time it sets off)
function dressPed(q) { if (!PEOPLE.length) return; if (q.man) q.o.grp.remove(q.man.holder); for (const ch of q.o.grp.children) ch.visible = false; q.man = makePerson(pick(PEOPLE), false); q.o.grp.add(q.man.holder); q.run = Math.random() < 0.3; if (q.run) q.v = rand(3.2, 4.4); personGait(q.man, q.run); q.man.mixer.setTime(Math.random()); }
/* crowd of the same characters, arms in the air */
let cheerWorld = null; const cheerers = [], _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
function buildCheerers() {
  for (const c of cheerers) scene.remove(c.m.holder); cheerers.length = 0; cheerWorld = world;
  const bases = world.crowd && world.crowd.bases; if (!bases || !PEOPLE.length) return; world.crowd.hide();
  const want = Math.min(bases.length, TOUCH ? 14 : 28), step = bases.length / want;
  for (let i = 0; i < want; i++) {
    const base = bases[Math.floor(i * step)], def = PEOPLE[i % PEOPLE.length], m = makePerson(def, true); m.holder.matrixAutoUpdate = false; m.holder.matrix.copy(base); scene.add(m.holder); m.mixer.clipAction(def.walk).play(); m.mixer.setTime(0.5); m.mixer.stopAllAction(); // a neutral standing frame
    m.holder.updateMatrixWorld(true); const arms = [];
    for (const side of ['Left', 'Right']) { const a = m.o.getObjectByName(side + 'Arm'), f = m.o.getObjectByName(side + 'ForeArm'); if (!a || !f) continue; const pw = a.parent.getWorldQuaternion(new THREE.Quaternion()), d0 = f.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize(); arms.push({ a, rest: a.quaternion.clone(), pw, pwi: pw.clone().invert(), d0, sd: side === 'Left' ? 1 : -1 }); }
    const e = base.elements, up = new THREE.Vector3(e[4], e[5], e[6]).normalize(), rt = new THREE.Vector3(e[0], e[1], e[2]).normalize(), fw = new THREE.Vector3(e[8], e[9], e[10]).normalize();
    cheerers.push({ m, arms, y: e[13], ph: Math.random() * 6.28, sp: rand(0.8, 1.3), kind: i % 4, up, rt, fw });
  }
}
function updateCheerers(t, near) {
  if (world !== cheerWorld || (PEOPLE.length && !cheerers.length && world.crowd && !world.crowd.hidden) || (cheerers.length && cheerers.length < (TOUCH ? 14 : 28) && PEOPLE.length >= 12 && !cheerDone)) { buildCheerers(); cheerDone = PEOPLE.length >= 12; }
  for (const c of cheerers) { c.m.holder.visible = near; if (!near) continue;
    const w = t * c.sp * 6 + c.ph, jump = c.kind === 3 ? 0 : Math.max(0, Math.sin(w)) * 0.16; c.m.holder.matrix.elements[13] = c.y + jump;
    for (const A of c.arms) { // point each upper arm where the pose wants it, whatever the rig's own axes are
      let lift = 1, out = 0.25 + 0.2 * Math.sin(w * 1.3 + A.sd), fwd = 0.15;
      if (c.kind === 1 && A.sd < 0) { lift = -0.9; out = 0.15; fwd = 0; } // one arm waving, the other down
      else if (c.kind === 3) { lift = 0.25; out = -0.1 - 0.25 * (0.5 + 0.5 * Math.sin(w * 1.6)); fwd = 1; } // clapping in front
      _v1.copy(c.up).multiplyScalar(lift).addScaledVector(c.rt, -A.sd * out).addScaledVector(c.fw, fwd).normalize();
      _q1.setFromUnitVectors(A.d0, _v1); _q2.copy(A.pwi).multiply(_q1).multiply(A.pw).multiply(A.rest); A.a.quaternion.copy(_q2);
    }
  }
}
let cheerDone = false;
/* fireworks over the finish */
let fwT = 0, fwNext = 0, camHd = 0;
let dashQ = false;
for (const ev of ['pointerdown', 'touchstart']) $('btnDash').addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); dashQ = true; }, { passive: false });
for (const ev of ['pointerdown', 'click', 'touchstart']) $('btnCap').addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); capQ = true; }, { passive: false });
for (const ev of ['pointerdown', 'click', 'touchstart']) $('btnSay').addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); sayQ = true; }, { passive: false });
/* Sayain: a golden aura round rider and bike */
const aura = (() => {
  const g = new THREE.Group(); g.visible = false; scene.add(g); const dot = TX.dotTexture();
  const sp = (c, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: o, fog: false })); g.add(m); return m; };
  const core = sp(0x7a4a08, 0.5), halo = sp(0x4a2400, 0.3), flames = []; for (let i = 0; i < 9; i++) flames.push({ m: sp(i % 2 ? 0x8a6a18 : 0x8a4406, 0.6), ph: i / 9, a: i * 2.4 });
  const light = new THREE.PointLight(0xffa020, 0, 18, 1.8); g.add(light);
  return { g, core, halo, flames, light, on: false };
})();
function renderAura(t) {
  const p = player, real = p.say > 0 && p.mode === 'ride' && state === 'play', warm = state === 'countdown' && warmT > 0 && warmT < 1.5 && save.items.sayain > 0, on = real || warm;
  if (on !== aura.on) { aura.on = on; aura.g.visible = on; for (const m of [p.bike.glossM, p.bike.matteM]) if (m && m.emissive) { m.emissive.setHex(on ? 0xff8a00 : 0x000000); m.emissiveIntensity = on ? 0.3 : 0; } }
  document.body.classList.toggle('say', real);
  { const b = $('btnDash'), show = TOUCH && state === 'play' && p.mode === 'run', tx = '»' + (save.items.dash | 0); if (b.hidden === show) b.hidden = !show; if (show) { if (b.textContent !== tx) b.textContent = tx; b.classList.toggle('cd', p.dashCd > 0 || !(save.items.dash > 0)); } }
  { const b = $('btnSay'), show = state === 'play' && (save.items.sayain > 0 || real); if (b.hidden === show) b.hidden = !show; if (show) { b.classList.toggle('on', on); const tx = real ? String(Math.ceil(p.say)) : '✦' + (save.items.sayain | 0); if (b.textContent !== tx) b.textContent = tx; } }
  if (!on) return;
  T.frame(p.s, f3); const c = v3a.copy(f3.pos).addScaledVector(f3.right, p.x); c.y += p.jy || 0; const k = 0.9 + 0.1 * Math.sin(t * 31), fade = real ? clamp(p.say / 0.6, 0, 1) : clamp(Math.min(warmT, 1.5 - warmT) / 0.3, 0, 1);
  aura.core.position.set(c.x, c.y + 1.1, c.z); aura.core.scale.set(2.4 * k, 3.6 * k, 1); aura.core.material.opacity = 0.5 * fade;
  aura.halo.position.copy(aura.core.position); aura.halo.scale.set(4.6 * k, 6 * k, 1); aura.halo.material.opacity = 0.3 * fade;
  for (const f of aura.flames) { const u = (t * 1.7 + f.ph) % 1, r = 0.75 * (1 - u * 0.5); f.m.position.set(c.x + Math.cos(f.a + t * 3) * r, c.y + 0.2 + u * 3.6, c.z + Math.sin(f.a + t * 3) * r); const s = (1.5 - u) * 0.8; f.m.scale.set(s * 0.7, s * 1.9, 1); f.m.material.opacity = (1 - u) * 0.6 * fade; }
  aura.light.position.set(c.x, c.y + 1.5, c.z); aura.light.intensity = 9 * fade * k;
  if (real && Math.random() < 0.35) sparkAt(p.s + rand(-1.2, 0.6), p.x + rand(-0.7, 0.7), rand(0.2, 2.2), 1, Math.random() < 0.5 ? 0xffe060 : 0xff9a10, 3, 0.6, p.v * 0.92);
}
function updateFireworks(dt) {
  if (fwT <= 0) return; fwT -= dt; fwNext -= dt; if (fwNext > 0) return; fwNext = rand(0.22, 0.5);
  const s0 = (cere ? cere.s : world.finishS) + rand(-6, 34); T.frame(s0, f3); bv.copy(f3.pos).addScaledVector(f3.right, rand(-16, 16)); bv.y += rand(11, 24);
  const hue = Math.random(), n = TOUCH ? 22 : 34; sparks(bv, n, pc.setHSL(hue, 1, 0.6).getHex(), rand(7, 11), rand(0.9, 1.5), 0.25); sparks(bv, 8, 0xffffff, 4, 0.7, 0.2);
  if (Math.random() < 0.5) sparks(bv, n >> 1, pc.setHSL((hue + 0.33) % 1, 1, 0.65).getHex(), rand(4, 6), 1.1, 0.25);
  audio.burst(0.45, 500, 70, 0.4, 'lowpass', 0.8); audio.burst(0.5, 5200, 2600, 0.07, 'bandpass', 1.5, null, 0.12);
}
/* prize-giving: the top three on a podium by the finish line, camera circling, skippable */
let cere = null; const podG = new THREE.Group(); podG.visible = false; scene.add(podG);
{ const mk = (w, h, x, c, n) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1.3), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.35 })); b.position.set(x, h / 2, 0); b.castShadow = true; podG.add(b); const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x2 = cv.getContext('2d'); x2.fillStyle = '#18191C'; x2.font = '900 54px Arial'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(n, 32, 36); const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true })); pl.position.set(x, h / 2, -0.66); pl.rotation.y = Math.PI; podG.add(pl); };
  mk(1.5, 1.0, 0, 0xf5b800, '1'); mk(1.5, 0.7, -1.5, 0xc9ced6, '2'); mk(1.5, 0.45, 1.5, 0xc77b3a, '3');
  const gold = new THREE.MeshStandardMaterial({ color: 0xf5b800, roughness: 0.25, metalness: 0.9 }), cup = new THREE.Group(); cup.position.set(0, 0, -1.5);
  const a = (g, y) => { const q = new THREE.Mesh(g, gold); q.position.y = y; cup.add(q); }; a(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 14), 0.06); a(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 8), 0.27); a(new THREE.CylinderGeometry(0.24, 0.07, 0.34, 16, 1, true), 0.59); a(new THREE.TorusGeometry(0.13, 0.025, 6, 14, Math.PI).rotateZ(-Math.PI / 2).translate(0.24, 0, 0), 0.6); a(new THREE.TorusGeometry(0.13, 0.025, 6, 14, Math.PI).rotateZ(Math.PI / 2).translate(-0.24, 0, 0), 0.6);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x18191c, roughness: 0.6 })); stand.position.set(0, 0.25, -1.5); podG.add(stand); cup.position.y = 0.5; podG.add(cup); podG.userData.cup = cup;
  /* the uploaded trophy replaces the built one as soon as it has loaded */
  GL.load('s_trophy.json', (g) => { const m = g.scene; m.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(m), h = Math.max(1e-3, bx.max.y - bx.min.y), k = 0.95 / h; m.scale.multiplyScalar(k); m.position.y = -bx.min.y * k;
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; const mt = o.material; if (mt && mt.color && mt.color.r > 0.9 && mt.color.b < 0.1) { mt.color.setHex(0xffc81e); mt.metalness = 0.55; mt.roughness = 0.28; mt.emissive.setHex(0x6a4300); mt.emissiveIntensity = 0.55; } else if (mt) { mt.metalness = 0.3; mt.roughness = 0.3; } } });
    for (const o of cup.children) o.visible = false; cup.add(m); }, undefined, () => {}, 1); }
const POD_X = [0, -1.5, 1.5], POD_H = [1.0, 0.7, 0.45];
function startCere(list, cupDone) {
  const s = world.finishS + 16; T.frame(s, f3);
  cere = { t: 0, s, list, figs: [] }; podG.position.copy(f3.pos); podG.rotation.y = -f3.h; podG.visible = true;
  list.forEach((o, k) => { const g = M.makeRunner(o.me ? PCOL : { ...WCOL, suit2: o.col, helmet: o.col, paint: o.col }); dressRunner(g, o.me ? myChar() : 'cyber'); if (g.man) { if (o.me) { const su = SUITS.find((q) => q.id === save.suit) || SUITS[0]; rigTint(g.man, _rc.set(su.hex), 1, su.id === 'stock' ? 0 : 0.85); } else rigTint(g.man, _rc.set(o.col), 0, 1); } scene.add(g.grp); cere.figs.push(g); });
  $('hud').hidden = true; $('cere').hidden = false; $('cereTitle').textContent = cupDone ? (cupDone.md ? 'CÚP ' + MEDAL[cupDone.md][0] + '!' : 'TRAO CÚP') : 'LỄ TRAO GIẢI'; $('cereSub').textContent = cupDone ? cupDone.name.toUpperCase() : map.name.toUpperCase();
  $('cereNames').innerHTML = list.map((o, k) => `<div class="g${k + 1}${o.me ? ' me' : ''}"><small>HẠNG ${k + 1}</small>${o.name}</div>`).join('');
  fwT = Math.max(fwT, 12); audio.lap();
}
function endCere(silent) {
  if (!cere) return; for (const g of cere.figs) scene.remove(g.grp); cere = null; podG.visible = false; $('cere').hidden = true; cars.forEach((c) => { c.grp.visible = c.on; });
  if (!silent && state === 'end') $('ovEnd').hidden = false;
}
$('cereSkip').addEventListener('click', () => endCere(false));
function poseStand(g, pos, yaw, kind, t) { // kind 0: both arms up, 1: waving, 2: clapping, 3: flag raised, 4: flag down
  g.grp.visible = true; g.grp.position.copy(pos); g.grp.rotation.y = yaw; g.tilt.rotation.x = -0.04; g.tilt.position.y = kind === 0 ? Math.max(0, Math.sin(t * 7)) * 0.08 : 0; g.torso.rotation.y = Math.sin(t * 2) * 0.08;
  for (let i = 0; i < 2; i++) { const L = g.legs[i], A = g.arms[i], sd = i ? 1 : -1; L.hip.rotation.x = 0.04; L.knee.rotation.x = -0.06;
    if (kind === 0) { A.sh.rotation.x = 2.85 + Math.sin(t * 7 + i) * 0.12; A.el.rotation.x = 0.25; A.sh.rotation.z = sd * 0.35; }
    else if (kind === 1) { A.sh.rotation.x = i ? 2.7 : 0.1; A.el.rotation.x = i ? 0.5 + Math.sin(t * 8) * 0.4 : 0.15; A.sh.rotation.z = sd * (i ? 0.5 + Math.sin(t * 8) * 0.2 : 0.12); }
    else if (kind === 2) { A.sh.rotation.x = 1.15; A.el.rotation.x = 1.0; A.sh.rotation.z = -sd * (0.1 + 0.25 * (0.5 + 0.5 * Math.sin(t * 11))); }
    else { const up = kind === 3; A.sh.rotation.x = i ? (up ? 2.9 + Math.sin(t * 5) * 0.12 : 0.55) : 0.1; A.el.rotation.x = i ? 0.15 : 0.15; A.sh.rotation.z = sd * (i ? (up ? 0.25 + Math.sin(t * 5) * 0.18 : 0.5) : 0.12); } }
  if (g.man) for (const sd of g.man.sides) { const s = sd.sd, w = Math.sin(t * 8); // the same gestures on the rigged character
    if (kind === 0) { _d.set(s * 0.3, 1, -0.1 + 0.1 * Math.sin(t * 7 + s)).normalize(); _d0.set(s * 0.15, 1, -0.05).normalize(); }
    else if (kind === 1 && s > 0) { _d.set(s * 0.5, 0.85, 0).normalize(); _d0.set(s * (0.15 + 0.45 * w), 1, 0).normalize(); }
    else if (kind === 2) { const c = 0.5 + 0.5 * Math.sin(t * 11); _d.set(s * 0.35, -0.55, -0.7).normalize(); _d0.set(-s * (0.35 + 0.35 * c), 0.35, -0.8).normalize(); }
    else if (kind === 3 && s > 0) { _d.set(s * (0.25 + 0.15 * Math.sin(t * 5)), 1, 0).normalize(); _d0.copy(_d); }
    else { _d.set(s * 0.16, -1, 0.05).normalize(); _d0.copy(_d); }
    rigAim2(g.man, sd.sn + 'Arm', sd.sn + 'ForeArm', null, sd.dA, sd.dF, _d, _d0); }
}
function renderCere(dt) {
  const c = cere; c.t += dt; T.frame(c.s, f3);
  c.figs.forEach((g, k) => { v3a.copy(f3.pos).addScaledVector(f3.right, POD_X[k]); v3a.y += POD_H[k]; poseStand(g, v3a, -f3.h, k, c.t + k); });
  podG.userData.cup.rotation.y = c.t * 1.4; for (const q of cars) q.grp.visible = false;
  const d = lerp(12, 6.5, clamp(c.t / 8, 0, 1)), sx = Math.sin(c.t * 0.3) * 3.2; T.frame(c.s + d, f0);
  camera.position.copy(f0.pos).addScaledVector(f0.right, sx); camera.position.y += 2.1; v3a.copy(f3.pos); v3a.y += 1.55; camera.lookAt(v3a);
  if (c.t > 10) endCere(false);
}
/* the marshal who flags the start */
const flagman = (() => {
  const g = M.makeRunner({ paint: 0xf8f9fa, accent: 0x18191c, suit: 0x18191c, suit2: 0xf5b800, helmet: 0xe63946, hump: 0x18191c }); g.grp.visible = false; scene.add(g.grp);
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 64; const x = cv.getContext('2d'); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) & 1 ? '#111' : '#fff'; x.fillRect(i * 16, j * 16, 16, 16); }
  const tex = new THREE.CanvasTexture(cv); tex.magFilter = THREE.NearestFilter; const hold = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a3a })); pole.position.y = -0.95; hold.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6, 6, 1), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); flag.position.set(0.47, -1.38, 0); hold.add(flag);
  hold.position.y = -0.25; g.arms[1].el.add(hold);
  return { g, flag, on: false, s: 0, x: 0, t: 0, face: Math.PI, runPh: 0, modeT: 9, ry: 0, tum: 0 };
})();
/* the uploaded fairy takes over the flag once she has loaded: she hovers in front of the grid waving it, drops it at the green light and flies off to the side */
const fairy = (() => { const grp = new THREE.Group(); grp.visible = false; scene.add(grp); const hold = new THREE.Group(); const o = { grp, hold, ready: false, flag: null };
  GL.load('s_fairy.json', (g) => { const m = g.scene; m.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(m), h = Math.max(1e-3, bx.max.y - bx.min.y), k = 1.72 / h; m.scale.multiplyScalar(k); m.position.y = -bx.min.y * k; m.traverse((q) => { if (q.isMesh) { q.castShadow = true; q.frustumCulled = false; } }); grp.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.5, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a3a })); pole.position.y = 0.6; hold.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6, 6, 1), flagman.flag.material); flag.position.set(-0.47, 1.03, 0); hold.add(flag); o.flag = flag;
    hold.position.set(-0.41 * k, (0.02 - bx.min.y) * k, 0.06); grp.add(hold); o.ready = true; }, undefined, () => {}, 1);
  return o; })();
function fairyPose(pos, yaw, lift, swing, t) { const F = fairy; flagman.g.grp.visible = false; F.grp.visible = true; F.grp.position.copy(pos); F.grp.position.y += 0.22 + lift + Math.sin(t * 2.6) * 0.07; F.grp.rotation.set(Math.sin(t * 1.7) * 0.04, yaw, Math.sin(t * 2.1) * 0.03); F.hold.rotation.z = swing;
  const wav = F.flag.geometry.attributes.position; for (let i = 0; i < wav.count; i++) wav.setZ(i, Math.sin(t * 9 - wav.getX(i) * 6) * 0.07 * (0.45 - wav.getX(i))); wav.needsUpdate = true; }
function placeFlagman() { let fs = player.s; for (let i = 0; i < nR; i++) fs = Math.max(fs, rivals[i].s); Object.assign(flagman, { on: map.mode !== 'tour', s: fs + 7, x: 0, t: 0, face: Math.PI, modeT: 9, runPh: 0 }); }
function renderFlagman(dt, t) {
  const F = flagman; if (!F.on || state === 'menu') { F.g.grp.visible = false; fairy.grp.visible = false; return; }
  if (fairy.ready) { T.frame(F.s, f3);
    if (state === 'countdown') { v3a.copy(f3.pos).addScaledVector(f3.right, F.x = 0); fairyPose(v3a, -f3.h - Math.PI, 0, 0.55 + Math.sin(t * 7) * 0.5, t); F.t = 0; return; }
    F.t += dt; const k = clamp((F.t - 0.35) / 1.1, 0, 1), e = k * k * (3 - 2 * k); v3a.copy(f3.pos).addScaledVector(f3.right, -e * (HALF + 1.6));
    fairyPose(v3a, -f3.h - Math.PI + e * Math.PI / 2, e * 1.3, F.t < 0.35 ? lerp(0.9, -1.5, F.t / 0.35) : lerp(-1.5, 0.4, e), t); if (player.s - F.s > 80 || F.t > 30) F.on = false; return; }
  const wav = F.flag.geometry.attributes.position; for (let i = 0; i < wav.count; i++) wav.setZ(i, Math.sin(t * 9 + wav.getX(i) * 6) * 0.07 * (wav.getX(i) + 0.45)); wav.needsUpdate = true;
  if (state === 'countdown') { T.frame(F.s, f3); v3a.copy(f3.pos).addScaledVector(f3.right, F.x); poseStand(F.g, v3a, -f3.h - Math.PI, 3, t); F.t = 0; return; }
  F.t += dt;
  if (F.t < 0.3) { T.frame(F.s, f3); v3a.copy(f3.pos).addScaledVector(f3.right, F.x); poseStand(F.g, v3a, -f3.h - Math.PI, 4, t); F.g.arms[1].sh.rotation.x = lerp(2.9, 0.55, F.t / 0.3); }
  else if (F.t < 1.25) { const k = (F.t - 0.3) / 0.95; F.x = -k * (HALF + 1.6); F.face = -Math.PI / 2; F.runPh += dt * 16; F.modeT = 9; F.g.grp.visible = true; poseRunner(F.g, F, false, true, false, false); }
  else { T.frame(F.s, f3); v3a.copy(f3.pos).addScaledVector(f3.right, -(HALF + 1.6)); poseStand(F.g, v3a, -f3.h + Math.PI / 2, 1, t); if (player.s - F.s > 80 || F.t > 30) F.on = false; }
}
// On foot you are solid: anything that drives into you knocks you down again.
// On foot nothing is passed through: slow or standing vehicles are solid, so the runner is pushed to the nearer side and goes round them.
/* Things lying on the road. Blue nitro is the common one (a quarter of a tank). Rarer: gold nitro (a full tank), a shield (the next three crashes do not throw the rider),
   and, very rarely, armour (eight seconds as a ghost: straight through traffic, people and barriers). */
const PK_N = 4, pks = [], PK_KIND = { nitro: { hex: 0x2f8cff, em: 0x1a6dff, ring: 0x4fb0ff }, gold: { hex: 0xffc21a, em: 0xff9a00, ring: 0xffd24a }, shield: { hex: 0x35e08a, em: 0x10b060, ring: 0x6dffb0 }, armor: { hex: 0xc070ff, em: 0x8a30ff, ring: 0xd9a8ff } };
let pkShield = 0, pkGhost = 0, pkGhostOwn = false, pkCap = false, pkBuffTxt = '';
{ const g = new THREE.CylinderGeometry(0.2, 0.2, 0.62, 10), cap = new THREE.CylinderGeometry(0.09, 0.14, 0.14, 8).translate(0, 0.38, 0), m2 = new THREE.MeshStandardMaterial({ color: 0xe8ecf2, roughness: 0.4, metalness: 0.7 }),
    shG = new THREE.CylinderGeometry(0.36, 0.2, 0.12, 6).rotateX(Math.PI / 2), arG = new THREE.OctahedronGeometry(0.36, 0), rg = new THREE.RingGeometry(0.55, 0.72, 20).rotateX(-Math.PI / 2);
  for (let i = 0; i < PK_N; i++) { const o = new THREE.Group(), can = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x2f8cff, emissive: 0x1a6dff, emissiveIntensity: 1.6, roughness: 0.3, metalness: 0.5 }), ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0x4fb0ff, transparent: true, opacity: 0.55, depthWrite: false }));
    const body = new THREE.Mesh(g, m), top = new THREE.Mesh(cap, m2), sh = new THREE.Mesh(shG, m), ar = new THREE.Mesh(arG, m); can.add(body, top, sh, ar); can.rotation.z = 0.35; can.position.y = 0.75; ring.position.y = 0.05; o.add(can, ring); o.visible = false; scene.add(o); pks.push({ o, can, m, ring, body, top, sh, ar, kind: 'nitro', on: false, s: 0, x: 0, t: i * 4 + 6 }); } }
function pkLook(q, kind) { const K = PK_KIND[kind]; q.kind = kind; q.m.color.setHex(K.hex); q.m.emissive.setHex(K.em); q.ring.material.color.setHex(K.ring); const can = kind === 'nitro' || kind === 'gold'; q.body.visible = q.top.visible = can; q.sh.visible = kind === 'shield'; q.ar.visible = kind === 'armor'; q.can.rotation.z = can ? 0.35 : 0; q.o.scale.setScalar(kind === 'nitro' ? 1 : 1.25); }
function pkGhostEnd() { pkGhost = 0; if (pkGhostOwn) { pkGhostOwn = false; cheat.ghost = false; applyPaint(); player.invuln = Math.max(player.invuln, 1.2); } }
function updatePickups(dt) { const p = player, playing = state === 'play', t = performance.now() * 0.001;
  { const pl = weather.plane; if (pl && pl.visible) needPlanes(); if (pl && planeKinds.length) { if (pl.visible && !planeWas) { const k = Math.floor(Math.random() * planeKinds.length); planeKinds.forEach((q, i) => { q.visible = i === k; }); } planeWas = pl.visible; } }
  if (state === 'menu' || state === 'loading' || state === 'countdown') { pkShield = 0; pkCap = false; if (pkGhost > 0) pkGhostEnd(); }
  /* the event capsule: fifteen seconds as a ghost, and the police lose the trail */
  { const n = save.items.vientanghinh | 0, b = $('btnCap'), show = playing && n > 0; if (b.hidden === show) b.hidden = !show; if (show) { const tx = '💊' + n; if (b.textContent !== tx) b.textContent = tx; }
    if (capQ && playing && p.mode === 'ride' && n > 0 && !(pkGhost > 0)) { save.items.vientanghinh = n - 1; persist(); pkGhost = 15; pkCap = true; if (!cheat.ghost) { pkGhostOwn = true; cheat.ghost = true; if (window.__ghostOn) window.__ghostOn(); } flash(); audio.coin(); banner('VIÊN NHỘNG TÀNG HÌNH: 15 GIÂY', 'good', 1.5); }
    capQ = false;
    if (pkCap && pkGhost > 0) { heat = 0; bustT = 0; if (cop.on && cop.state === 'chase' && cop.tg < 0) { cop.state = 'leave'; cop.t = 0; banner('CẢNH SÁT MẤT DẤU!', 'good', 1.2); } } else pkCap = false; }
  if (playing && pkGhost > 0) { pkGhost -= dt; if (pkGhost <= 0) { pkGhostEnd(); banner('HẾT TÀNG HÌNH', 'bad', 0.9); } }
  { const txt = (pkShield > 0 ? '⛨ ' + tr('KHIÊN') + ' ×' + pkShield : '') + (pkShield > 0 && pkGhost > 0 ? '   ' : '') + (pkGhost > 0 ? '◈ ' + tr('TÀNG HÌNH') + ' ' + Math.ceil(pkGhost) + 's' : ''); if (txt !== pkBuffTxt) { pkBuffTxt = txt; const e = $('buffs'); e.textContent = txt; e.style.opacity = txt ? 1 : 0; } }
  for (const q of pks) {
    if (!playing || !world) { if (state === 'menu' || state === 'loading') { q.on = false; q.o.visible = false; } continue; }
    const ds = q.on ? (T.OPEN ? q.s - p.s : T.wrap(q.s - p.s)) : 0;
    if (!q.on || ds < -40 || ds > 900) { q.on = false; q.o.visible = false; q.t -= dt; if (q.t > 0) continue; q.t = rand(9, 22); const s = p.s + rand(240, 560); if (T.OPEN && s > T.LENGTH - 120) continue; const x = rand(-HALF + 1.2, HALF - 1.2); if (inZone(s, x, 6)) continue; q.s = s; q.x = x; q.on = true; q.o.visible = true; T.frame(s, f3); q.o.position.copy(f3.pos).addScaledVector(f3.right, x);
      /* out of 100 canisters: about 84 blue, 9 gold, 5 shields, 2 armour */
      const r = Math.random(); pkLook(q, r < 0.02 ? 'armor' : r < 0.07 ? 'shield' : r < 0.16 ? 'gold' : 'nitro'); continue; }
    q.can.rotation.y = t * 2.4; q.can.position.y = 0.75 + Math.sin(t * 3 + q.s) * 0.1;
    if (p.mode === 'ride' && Math.abs(ds) < 1.7 + Math.max(0, p.v - 60) * 0.02 && Math.abs(q.x - p.x) < 1.15 && (p.jy || 0) < 1.2) { q.on = false; q.o.visible = false; q.t = rand(9, 22); const K = PK_KIND[q.kind]; audio.coin(); sparkAt(q.s, q.x, 0.8, q.kind === 'nitro' ? 16 : 30, K.ring, 6, 0.5, p.v * 0.6);
      if (q.kind === 'nitro') { p.nitro = Math.min(1, p.nitro + 0.25); banner('+NITRO', 'good', 0.6); }
      else if (q.kind === 'gold') { p.nitro = 1; nitroBurst = 1; flash(); banner('NITRO VÀNG: ĐẦY BÌNH!', 'good', 1.2); }
      else if (q.kind === 'shield') { pkShield = 3; flash(); banner('KHIÊN: 3 LẦN VA CHẠM KHÔNG TÉ', 'good', 1.4); }
      else { pkGhost = 8; if (!cheat.ghost) { pkGhostOwn = true; cheat.ghost = true; if (window.__ghostOn) window.__ghostOn(); } flash(); banner('GIÁP TÀNG HÌNH: 8 GIÂY XUYÊN MỌI THỨ', 'good', 1.4); } }
  } }
// roadworks: the parked machine becomes one of the uploaded lorries once those have loaded
function dressZones() { const list = vehScenes.truck; if (!world || !list || !list.length) return; world.zones.forEach((z, i) => { if (!z.veh || z.vm) return; const fit = list.filter((q) => q.halfLen < 5.5); if (!fit.length) return; const vs = fit[i % fit.length], m = vs.scene.clone(true); m.position.copy(z.veh.position); m.rotation.y = z.veh.rotation.y; z.veh.visible = false; world.root.add(m); z.vm = m; z.beacon.y = z.veh.position.y + vs.top + 0.25; }); }
// a tail lamp for the player's bike that works on every model: dim while riding, bright under braking
let _brkT = null; function brakeTex() { if (_brkT) return _brkT; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); _brkT = new THREE.CanvasTexture(c); return _brkT; }
function brakeLamp(b, on) { if (!b.brk) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2a1a })), gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: brakeTex(), color: 0xff3020, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 })); const rp = b.rp || RPOSE.def; m.position.set(0, rp.seat[0] + 0.02, rp.seat[1] + 0.72); gl.position.copy(m.position); gl.position.z += 0.06; gl.scale.setScalar(0.7); b.roll.add(m, gl); b.brk = { m, gl }; }
  b.brk.m.material.color.setHex(on ? 0xff3a22 : 0x5a0d08); b.brk.gl.material.opacity = damp(b.brk.gl.material.opacity, on ? 0.9 : 0, 14, frameDt); if (b.tail) b.tail.visible = false; }
// a jogger who is hit goes down and stays down for a few seconds before getting back up
function knockJog(q) { q.fall = 4.5; q.stun = 4.5; q.crossing = false; sparkAt(q.s, q.x, 0.9, 10, 0xffe0c0, 5, 0.4); const d = Math.abs(T.OPEN ? q.s - player.s : T.wrap(q.s - player.s)); if (d < 120) audio.hurt(); }
function footBlock() { const p = player; if (cheat.ghost) return;
  const out = (cs, cx, hl, hw) => { const ds = p.s - cs, dx = p.x - cx; if (Math.abs(ds) >= hl || Math.abs(dx) >= hw) return; const sx = hw - Math.abs(dx), ss = hl - Math.abs(ds); if (sx < ss * 1.6) { const sd = dx !== 0 ? Math.sign(dx) : (p.bx >= cx ? 1 : -1); p.x = clamp(cx + sd * hw, -HALF - 1.5, HALF + 1.5); } else p.s = cs + (ds >= 0 ? 1 : -1) * hl; };
  for (let j = 0; j < NC; j++) { const c = cars[j]; if (c.on !== false && Math.abs(c.s - p.s) < 12) out(c.s, c.x, c.halfLen + 0.4, c.halfW + 0.4); }
  for (const q of movers) if (q.on && Math.abs(q.s - p.s) < 4) out(q.s, q.x, 1.15, 0.6);
  for (let j = 0; j < nR; j++) { const r = rivals[j]; if (Math.abs(r.s - p.s) < 4) out(r.s, r.x, 1.2, 0.6); }
  if (cop.on) out(cop.s, cop.x, 2.5, 1.25); }
function footHit(dt) {
  const p = player; p.footSafe = Math.max(0, (p.footSafe || 0) - dt); if (p.footSafe > 0 || cheat.ghost) return;
  let hv = 0, hx = 0, who = '';
  for (let j = 0; j < NC && !who; j++) { const c = cars[j]; if (Math.abs(c.v) > 2.5 && Math.abs(c.s - p.s) < c.halfLen + 0.45 && Math.abs(c.x - p.x) < c.halfW + 0.35) { hv = c.v * c.dir; hx = c.x; who = 'Ô TÔ'; c.v *= 0.35; } }
  for (let j = 0; j < movers.length && !who; j++) { const q = movers[j]; if (q.on && !q.down && Math.abs(q.v) > 2.5 && Math.abs(q.s - p.s) < 1.1 && Math.abs(q.x - p.x) < 0.7) { hv = q.v * (q.dir || 1); hx = q.x; who = 'XE MÁY'; q.v *= 0.4; } }
  for (let j = 0; j < nR && !who; j++) { const r = rivals[j]; if (r.state === 'alive' && r.v > 6 && Math.abs(r.s - p.s) < 1.2 && Math.abs(r.x - p.x) < 0.75) { hv = r.v; hx = r.x; who = 'ĐỐI THỦ'; if (r.v > 14) { r.state = 'fall'; r.t = 0; r.spin = r.x >= p.x ? 1 : -1; r.wind = -1; r.dmg += 12 + r.v * 0.3; } else r.v *= 0.6; } }
  if (cop.on && !who && Math.abs(cop.v || 0) > 3 && Math.abs(cop.s - p.s) < 2.4 && Math.abs(cop.x - p.x) < 1.2) { hv = cop.v; hx = cop.x; who = 'XE CẢNH SÁT'; }
  if (!who) return;
  const sg = p.x >= hx ? 1 : -1, hard = Math.abs(hv) > 14;
  Object.assign(p, { mode: 'air', modeT: 0, rest: 0, ry: 0.35, rvy: hard ? 7.5 : 4.5, rvs: hv * 0.55, rvx: sg * rand(2, 4.5), tum: 0, footSafe: 1.5 });
  hurtBike(hard ? 12 : 6); trauma = 1; hitstop = 0.1; flash(); audio.crash(); if (navigator.vibrate) navigator.vibrate(120);
  sparkAt(p.s, p.x, 0.9, 14, 0xffffff, 6, 0.4); banner('BỊ ' + who + ' TÔNG!', 'bad', 1.1);
  if (p.hp <= 0) endRace('wreck');
}
// A fallen rival is thrown clear, gets up, runs back to the bike and lifts it - the same routine the player goes through.
function riderOff(r, dt) {
  const o = r.o; if (!o) return; o.modeT += dt;
  if (o.mode === 'air') {
    o.ry += o.vy * dt; o.vy -= 22 * dt; o.s += o.vs * dt; o.x = clamp(o.x + o.vx * dt, -HALF, HALF);
    if (o.ry <= 0) {
      o.ry = 0; o.vy = o.vy < -5 ? o.vy * -0.3 : 0; const dec = 17 * dt; o.vs = Math.abs(o.vs) <= dec ? 0 : o.vs - Math.sign(o.vs) * dec; o.vx = damp(o.vx, 0, 5, dt);
      o.tum = damp(o.tum, Math.round(o.tum / (Math.PI * 2)) * Math.PI * 2 - Math.PI / 2, 8, dt);
      if (o.vs === 0 && o.vy === 0 && r.state === 'down') { o.rest += dt; if (o.rest > 0.7 + o.wait) { o.mode = 'run'; o.modeT = 0; } }
    } else o.tum += dt * (4 + Math.abs(o.vs) * 0.25);
  } else if (o.mode === 'run') {
    const ds = r.s - o.s, dx = r.x - o.x, d = Math.hypot(ds, dx); if (d > 0.3) o.face = Math.atan2(dx, ds);
    if (d > 1) { const k = Math.min(1, 7.6 * dt / d); o.s += ds * k; o.x += dx * k; o.runPh += dt * 15; } else { o.mode = 'lift'; o.modeT = 0; }
  }
}
function updateRivals(dt) {
  const p = player, playing = state === 'play', goal = T.LENGTH * LAPS;
  for (let i = 0; i < nR; i++) {
    const r = rivals[i];
    if (r.state === 'alive') {
      T.frame(r.s, f1);
      r.think -= dt;
      if (r.think <= 0) { r.think = 0.25 + Math.random() * 0.15; r.tx = lanePick(r, r.pref); }
      let vT = r.base * (1 - Math.min(0.42, Math.abs(f1.k) * 13)) * (0.84 + 0.16 * weather.state.grip) * (1 - clamp((f1.g || 0) * 1.6, -0.08, 0.14));
      const gap = r.s - p.s;
      if (gap > 700) vT *= 0.84; else if (gap > 280) vT *= 0.92; else if (gap < -600) vT = Math.min(BASE_V * 1.08, vT * 1.16); else if (gap < -220) vT = Math.min(BASE_V * 1.03, vT * 1.08);
      if (r.nzAt >= 0 && raceTime > r.nzAt && state === 'play') { r.nz = 1.4; r.nzAt = raceTime + rand(22, 55); if (Math.abs(r.s - p.s) < 120) sparkAt(r.s - 1.2, r.x, 0.8, 10, 0x7cc8ff, 8, 0.4, r.v * 0.5); }
      if (r.nz > 0) { r.nz -= dt; vT *= 1.2; }
      if (r.fin) vT *= 0.6;
      for (let j = 0; j < NC; j++) { const c = cars[j]; if (c.dir > 0) { const ds = c.s - r.s; if (ds > 0 && ds < 9 + c.halfLen && Math.abs(c.x - r.x) < 1.5) vT = Math.min(vT, c.v); } }
      for (let j = 0; j < NC; j++) { const c = cars[j]; if (Math.abs(c.s - r.s) < c.halfLen + 0.6 && Math.abs(c.x - r.x) < c.halfW + 0.25) { r.state = 'fall'; r.t = 0; r.spin = r.x >= c.x ? 1 : -1; r.wind = -1; r.dmg += 14 + Math.abs(r.v - c.v * c.dir) * 0.55; if (Math.abs(r.s - p.s) < 60) { sparkAt(r.s, r.x, 0.8, 16, 0xffa040, 8, 0.5); if (Math.abs(r.s - p.s) < 30) audio.crash(); } break; } }
      if (r.state !== 'alive') continue;
      r.v = damp(r.v, vT, r.v < vT ? 0.9 : 3, dt);
      const dxT = clamp(r.tx - r.x, -1, 1) * 4.2 * clamp(r.v / 10, 0, 1);
      r.x = clamp(r.x + dxT * dt - 0.03 * f1.k * r.v * r.v * dt, -HALF, HALF);
      const z = inZone(r.s, r.x, 0.5); if (z) r.x = z.xc - z.sgn * (z.hw + 0.6);
      r.lean = damp(r.lean, clamp(-dxT * 0.07 - f1.k * r.v * 0.36, -0.7, 0.7), 8, dt);
      r.s += r.v * dt;
      if (!r.fin && r.s >= goal) { r.fin = true; finished++; r.finN = finished; }
      if (r.dmg > 55 && Math.abs(r.s - p.s) < 70 && Math.random() < dt * 10) sparkAt(r.s - 0.4, r.x, 0.75, 1, 0x666666, 1.2, 1.0, r.v * 0.7);
      const ds = r.s - p.s, dx = r.x - p.x;
      if (Math.abs(ds) > 12) { r.wind = -1; r.adj = 0; continue; }
      if (playing && !cheat.ghost && p.mode === 'ride' && Math.abs(ds) < 1.7 && Math.abs(dx) < 0.62) { const sg = dx >= 0 ? 1 : -1; r.x += sg * 0.25; p.xv -= sg * 3; p.v *= 0.985; trauma = Math.max(trauma, 0.18); }
      r.atkCool = Math.max(0, r.atkCool - dt);
      const adjacent = Math.abs(ds) < 2.4 && Math.abs(dx) > 0.3 && Math.abs(dx) < 1.9;
      if (playing && r.wind < 0 && adjacent && r.aggro > 0.4 && (r.kind !== 'sneak' || ds < 0.4) && r.atkCool <= 0 && p.invuln <= 0) { r.adj += dt; if (r.adj > 0.55) { r.wind = 0; r.adj = 0; } } else if (!adjacent) r.adj = 0;
      if (r.wind >= 0) {
        r.wind += dt;
        if (r.wind > 0.5) {
          r.wind = -1; r.atkCool = 2.5;
          if (adjacent && playing && p.mode === 'ride') { p.wob = 0.9; p.v *= 0.72; p.xv -= Math.sign(dx) * 6; p.combo = 0; trauma = Math.max(trauma, 0.55); banner('BỊ ĐÁNH!', 'bad', 0.8); audio.hurt(); sparkAt(p.s, p.x + dx * 0.4, 1.2, 8, 0xffe0c0, 5, 0.3); }
        }
      }
    } else if (r.state === 'fall') {
      if (r.t === 0) r.o = { s: r.s, x: r.x, ry: 0.9, vy: r.v > 24 ? 7.5 : 3.6, vs: r.v * 0.5, vx: r.spin * rand(1, 3), tum: 0, face: 0, modeT: 0, runPh: 0, mode: 'air', rest: 0, wait: 0 };
      riderOff(r, dt);
      r.t += dt; r.v = Math.max(0, r.v - 24 * dt); r.s += r.v * dt; r.x = clamp(r.x + r.spin * 2.2 * dt * (r.v / 20), -HALF, HALF);
      r.lean = Math.min(1.5, r.t * 5) * -r.spin;
      if (r.v > 4 && Math.random() < dt * 40) sparkAt(r.s, r.x, 0.12, 2, 0xffb24a, 3, 0.4, r.v * 0.6);
      if (r.v <= 0.5 && r.t > 1.2) {
        if (r.dmg >= 100) { r.state = 'out'; r.lean = -1.45 * r.spin; if (Math.abs(r.s - p.s) < 90 && playing) { banner('XE ĐỐI THỦ HỎNG - BỊ LOẠI!', 'good', 1.2); } }
        else { r.state = 'down'; if (r.o) r.o.wait = Math.random() * 0.8 + r.dmg * 0.015 + (r.far ? 12 : 0); r.far = false; }
      }
    } else if (r.state === 'out') {
      riderOff(r, dt);
      r.x = damp(r.x, Math.sign(r.x || 1) * (HALF - 0.2), 0.8, dt);
      if (Math.abs(r.s - p.s) < 80 && Math.random() < dt * 5) sparkAt(r.s, r.x, 0.5, 1, 0xff7030, 1.5, 0.6);
    } else if (r.state === 'down') {
      riderOff(r, dt); const o = r.o, up = !o || o.mode === 'lift';
      if (up) r.lean = damp(r.lean, 0, 4.5, dt); // the bike only comes upright once its rider is back and heaving on it
      if (!o || (up && o.modeT > 0.9)) { r.o = null; r.state = 'alive'; r.hp = map.diff >= 4 ? 3 : 2; r.v = 0; r.lean = 0; r.x = clamp(r.x, -HALF + 1, HALF - 1); r.think = 0; }
    }
  }
}
const redLight = (cr) => (Math.floor(cr.s * 0.731) % 5 < 2) && ((raceTime + cr.s * 0.37) % 36) > 27; // only some junctions cycle to red, briefly
function updateCars(dt) {
  const p = player, playing = state === 'play';
  accT -= dt; if (playing && accT <= 0) { accT = rand(22, 50); let A = null, B = null; for (let i = 0; i < NC && !A; i++) { const a = cars[i]; if (!a.on || a.ramp || a.turn || a.wreckT > 0 || a.drunk) continue; const da = (T.OPEN ? a.s - p.s : T.wrap(a.s - p.s)); if (da < 70 || da > 260) continue; for (let j = 0; j < NC; j++) { const b = cars[j]; if (j === i || !b.on || b.ramp || b.turn || b.dir !== a.dir || b.wreckT > 0) continue; const g = (T.OPEN ? b.s - a.s : T.wrap(b.s - a.s)) * a.dir; if (g > 4 && g < 45) { A = a; B = b; break; } } } if (A) A.ram = B; else accT = 6; }
  for (let i = 0; i < NC; i++) {
    const c = cars[i];
    // lane discipline: merge around works, follow, brake for crossers
    let tx = c.lane, vT = c.vv;
    if (c.ram) { const b = c.ram, gap = (T.OPEN ? b.s - c.s : T.wrap(b.s - c.s)) * c.dir - c.halfLen - b.halfLen; if (!b.on || gap < -4 || gap > 70 || c.turn || b.turn) c.ram = null; else { c.lane = b.x; vT = b.v + 9; if (gap < 0.4 && Math.abs(c.x - b.x) < c.halfW + b.halfW - 0.2) { c.ram = null; const sg = c.x >= b.x ? 1 : -1; c.wreckT = rand(5, 8); b.wreckT = c.wreckT; c.wy = sg * rand(0.35, 0.7); b.wy = -sg * rand(0.2, 0.5); c.v = 0; b.v *= 0.2; sparkAt(c.s + c.dir * c.halfLen, (c.x + b.x) / 2, 0.7, 30, 0xffa040, 9, 0.7); const dp = Math.abs(T.OPEN ? c.s - p.s : T.wrap(c.s - p.s)); if (dp < 220) { audio.crash(); if (playing) banner('TAI NẠN PHÍA TRƯỚC!', 'bad', 1.3); } } } }
    if (c.wreckT > 0) { c.wreckT -= dt; c.v = damp(c.v, 0, 6, dt); c.yawX = damp(c.yawX || 0, c.wy, 5, dt); if (c.wreckT <= 0) c.unw = true; vT = 0; tx = c.x; }
    if (c.unw) { c.yawX = damp(c.yawX, 0, 2.5, dt); if (Math.abs(c.yawX) < 0.02) { c.yawX = 0; c.unw = false; } }
    if (p.mode !== 'ride' && p.mode !== 'serve' && !c.drunk) { const d = (p.s - c.s) * c.dir; if (d > 0 && d < 30 && Math.abs(p.x - c.x) < c.halfW + 0.9) vT = Math.min(vT, Math.max(0, d - 7) * 0.45); }
    const sm = ((c.s % T.LENGTH) + T.LENGTH) % T.LENGTH;
    c.blink = 0;
    if (c.turn) { // leaving the road into a side street
      c.v = damp(c.v, 0, 5, dt); c.s += c.dir * c.v * dt; c.x += c.turn * 5.2 * dt; c.yawX = damp(c.yawX, -c.turn * c.dir * Math.PI / 2, 2.6, dt); c.blink = c.turn;
      if (Math.abs(c.x) > HALF + 9) { spawnCar(c, 260, 560); continue; }
    } else {
      for (const cr of world.crosses) {
        const d = T.wrap(cr.s - sm) * c.dir; if (d < -2 || d > 60) continue;
        if (!c.drunk && !c.amb && redLight(cr) && d > 7 && d < 42) vT = Math.min(vT, Math.max(0, d - 9.5) * 0.9); // stop at the line on red
        if (c.wantTurn) { const side = c.wantTurn * c.dir; if (cr.sides.includes(side)) { c.blink = side; vT = Math.min(vT, 5 + d * 0.35); if (d < 1.6) { c.turn = side; c.wantTurn = 0; } } }
      }
      if (c.stopT > 0) { c.stopT -= dt; vT = 0; }
      else if (playing && c.dir > 0 && !c.drunk && !c.amb) { const d = c.s - p.s; if (d > 25 && d < 150 && world.biomeAt(c.s) === 'city') { c.evT = (c.evT ?? rand(8, 30)) - dt; if (c.evT <= 0) { c.evT = rand(14, 40); if (Math.random() < 0.4) c.stopT = rand(2.2, 4); } } }
      if (c.drunk) { tx = clamp(c.lane + Math.sin(raceTime * 0.85 + c.ph) * 2.5 + Math.sin(raceTime * 0.33 + c.ph * 2) * 1.7, -HALF + 1.2, HALF - 1.2); vT *= 0.9 + 0.35 * Math.sin(raceTime * 0.5 + c.ph); const d = (c.s - p.s); if (playing && !c.warned && d > 0 && d < 75) { c.warned = true; banner('XE CHẠY ẨU PHÍA TRƯỚC!', 'bad', 1.1); audio.horn(); } }
    }
    if (c.amb && !c.turn && !(c.wreckT > 0)) {
      /* ambulance: flat out, straight through red lights, and it will not sit behind anyone - it swings into whichever lane is clear, the oncoming one included, without warning */
      c.ambT -= dt; const own = [c.dir * 1.7, c.dir * 5.1], all = own.concat([-c.dir * 1.7]);
      const blocked = (lane) => { for (let j = 0; j < NC; j++) { const o = cars[j]; if (o === c || !o.on) continue; const g = (T.OPEN ? o.s - c.s : T.wrap(o.s - c.s)) * c.dir; if (Math.abs(o.x - lane) < 1.9 && g > -6 && g < (o.dir === c.dir ? 38 : 95)) return true; } return false; };
      if (blocked(c.lane)) { const free = all.filter((l) => l !== c.lane && !blocked(l)); if (free.length) { c.lane = free[0]; c.ambT = rand(1.2, 2.5); } else vT = Math.min(vT, 14); }
      else if (c.ambT <= 0) { c.ambT = rand(2.5, 6); const opts = (Math.random() < 0.25 ? all : own).filter((l) => l !== c.lane && !blocked(l)); if (opts.length) c.lane = pick(opts); }
      if (c.lane * c.dir < 0 && (c.ambT <= 0 || blocked(c.lane))) { const back = own.filter((l) => !blocked(l)); if (back.length) c.lane = back[0]; }
      tx = c.lane; vT = Math.max(vT, blocked(c.lane) ? 14 : c.vv);
    }
    for (const q of cows) if (q.on) { const d = (q.s - c.s) * c.dir; if (d > 0 && d < c.halfLen + 22 && Math.abs(q.x - c.x) < (q.hl || 0) + 2.6) { vT = Math.min(vT, q.hl > 5 ? 0 : 8); tx = clamp(q.x + (c.x >= q.x ? 1 : -1) * ((q.hl || 0) + 3.2), -HALF + 1.2, HALF - 1.2); } } // traffic eases round the tiger
    for (const q of movers) if (q.on && q.dir === c.dir) { const d = (q.s - c.s) * c.dir; if (d > -c.halfLen - 2 && d < c.halfLen + 14 && Math.abs(q.x - c.x) < c.halfW + 0.9) { tx -= c.dir * 0.9; if (d > 0 && d < c.halfLen + 4 && Math.abs(q.x - c.x) < c.halfW + 0.35) vT = Math.min(vT, q.v); } }
    c.braking = vT < c.v - 1.5;
    for (const z of world.zones) { const a = T.wrap(z.s0 - sm) * c.dir, b = T.wrap(z.s1 - sm) * c.dir, near = Math.min(a, b), far = Math.max(a, b); if (near < 55 && far > -8 && Math.abs(c.lane - z.xc) < 2.6) tx = c.dir * 1.7; }
    for (let j = 0; j < NC; j++) { const o = cars[j]; if (o === c || o.dir !== c.dir) continue; const d = (o.s - c.s) * c.dir; if (d > 0 && d < c.halfLen + o.halfLen + 7 && Math.abs(o.x - c.x) < 1.7) vT = Math.min(vT, o.v * 0.95); }
    for (const q of peds) if (q.on && q.jog) { const d = (T.OPEN ? q.s - c.s : T.wrap(q.s - c.s)) * c.dir, dxj = q.x - c.x; // drivers give a jogger room; one who is clipped goes down and the driver stops
      if (!q.crossing && d > 0 && d < c.halfLen + 24 && Math.abs(dxj) < c.halfW + 1.3) { tx = clamp(q.x - Math.sign(q.x || 1) * (c.halfW + 1.9), -HALF + 1.2, HALF - 1.2); vT = Math.min(vT, 9); }
      if (!(q.fall > 0) && Math.abs(c.v) > 3 && Math.abs(d) < c.halfLen + 0.4 && Math.abs(dxj) < c.halfW + 0.35) { knockJog(q); c.stopT = Math.max(c.stopT || 0, rand(3, 5)); c.v *= 0.3; } }
    for (const q of peds) if (q.on && (!q.jog || q.crossing)) { const d = (q.s - c.s) * c.dir; if (d > 0 && d < c.halfLen + 13 && Math.abs(q.x - c.x) < 2.4) vT = 0; }
    if (p.mode !== 'ride') { for (const [qs, qx] of [[p.s, p.x], [p.bs, p.bx]]) { const d = (qs - c.s) * c.dir; if (d > -c.halfLen - 1 && d < c.halfLen + 16 && Math.abs(qx - c.x) < 2.3) vT = 0; } }
    for (const q of dogs) if (q.on) { const d = (q.s - c.s) * c.dir; if (d > 0 && d < c.halfLen + 9 && Math.abs(q.x - c.x) < 2.0) vT = Math.min(vT, 4); }
    if (!c.turn) { c.v = damp(c.v, vT, vT < c.v ? 2.6 : c.amb ? 1.7 : 0.8, dt); c.x = damp(c.x, tx, c.drunk ? 0.9 : c.amb ? 2.6 : 1.3, dt); c.s += c.dir * c.v * dt; }
    const ds = c.s - p.s, dx = c.x - p.x;
    if (playing) {
      if (p.mode === 'ride' && p.invuln <= 0 && Math.abs(ds) < c.halfLen + 0.85 && Math.abs(dx) < c.halfW + 0.36 && c !== p.rampC && (p.jy || 0) < (c.ramp ? 0.7 : (c.top || 1.5) + 0.1)) {
        const away = dx <= 0 ? 1 : -1, dv = Math.abs(p.v * Math.cos(p.hd || 0) - c.v * c.dir), big = c.type === 'bus' || c.type === 'truck';
        const alongside = Math.abs(ds) < c.halfLen - 0.25;
        if (alongside) {
          // side contact: what matters is how hard the bike is pushed into the vehicle, plus a share of the closing speed for oncoming traffic
          const E = Math.abs(p.xv) * 1.6 + (c.dir > 0 ? dv * 0.12 : dv * 0.5);
          p.x = c.x + away * (c.halfW + 0.45);
          if (E < 12) scrape(away); else impact(E, 1, away, ['QUẸT MẠNH!', 'QUẸT XE - TÉ!', 'VĂNG XE!'], p.v);
        } else {
          const E = dv * (big ? 1.15 : 1), same = c.dir > 0, r = impact(E, same && ds > 0 ? 1 : -1, away, [same ? 'TÔNG ĐUÔI!' : 'TÔNG XE!', 'TÔNG XE - TÉ!', same ? 'VĂNG XE!' : 'ĐỐI ĐẦU - VĂNG XE!'], same ? c.v * 0.85 : 0);
          if (r === 1 && !same) p.x = clamp(c.x + away * (c.halfW + 0.5), -HALF, HALF);
        }
      }
      else if (c.prevDs > 0 && ds <= 0 && Math.abs(dx) < c.halfW + 1.25 && p.invuln <= 0 && p.v > 20) { p.near = (p.near | 0) + 1; banner('SUÝT CHẠM!  +NITRO', '', 0.6); audio.near(); fovKick = 2; p.nitro = Math.min(1, p.nitro + 0.1); }
      if (c.dir < 0 && !c.honked && ds > 0 && ds < 55 && Math.abs(dx) < c.halfW + 0.9) { c.honked = true; audio.horn(); }
    }
    c.prevDs = ds;
    if (ds < -55 || ds > 600) spawnCar(c, 260, 560);
  }
}
/* ---- police ---- */
function spawnCop(tg = -1, patrol = false) {
  // patrol car by day, more motorbike units early and late
  const moto = false, T0 = tg < 0 ? player : rivals[tg];
  copCar.grp.visible = copMoto.grp.visible = false; wearPolice(copCar);
  Object.assign(cop, { on: true, state: 'chase', kind: moto ? 'moto' : 'car', o: moto ? copMoto : copCar, tg, s: T0.s - 58, x: 1.7, v: Math.max(T0.v, 20), hp: moto ? 2.5 : 4, t: 0, dur: (24 + 7 * map.police) * (save.gear.radar ? 0.7 : 1), ram: 2, yaw: 0, chit: 0, rhit: 0, near: 0 });
  cop.patrol = patrol;
  if (tg < 0 && (patrol || Math.random() < 0.4)) { // comes the other way in the oncoming lanes, then swings round after you pass
    Object.assign(cop, { state: 'oncoming', s: player.s + 340, x: -pick([1.7, 5.1]), v: 24, yaw: Math.PI });
    cop.o.grp.visible = true; bustT = 0; if (!patrol) heat = 3;
    banner(patrol ? 'CẢNH SÁT TUẦN TRA PHÍA TRƯỚC!' : 'CẢNH SÁT CHẶN ĐẦU!', 'bad', 1.5); return;
  }
  cop.o.grp.visible = true; bustT = 0; if (tg < 0) heat = 3;
  banner(tg < 0 ? (moto ? 'MÔ TÔ CẢNH SÁT TRUY ĐUỔI!' : 'CẢNH SÁT TRUY ĐUỔI!') : 'CẢNH SÁT ĐUỔI ĐỐI THỦ!', tg < 0 ? 'bad' : '', 1.5);
}
// The police vehicle is wrecked (crash or beaten): the chase is over.
function copWreck(msg) {
  const c = cop; if (c.state !== 'chase') return;
  c.state = 'spin'; c.t = 0; c.hp = 0; sparkAt(c.s, c.x, 0.8, 30, 0xffa040, 10, 0.6);
  const nearP = Math.abs(c.s - player.s) < 160; if (nearP) audio.crash();
  if (c.tg < 0) { player.escapes++; heat = 0; bustT = 0; banner(msg + '  +60', 'good', 1.6); audio.coin(); } else if (nearP) banner(msg, 'good', 1.3);
}
function copRetarget() {
  const c = cop;
  if (heat >= 1.5 && Math.abs(player.s - c.s) < 260) { c.tg = -1; c.t = 0; c.near = 0; heat = 3; banner('CẢNH SÁT QUAY SANG BẠN!', 'bad', 1.3); return true; }
  let best = -1, bd = 1e9; for (let i = 0; i < nR; i++) { const r = rivals[i], d = r.s - c.s; if (r.state === 'alive' && !r.fin && d > -15 && d < 220 && d < bd) { bd = d; best = i; } }
  if (best >= 0) { c.tg = best; c.t = 0; c.near = 0; return true; }
  return false;
}
function updateCop(dt) {
  const p = player, c = cop;
  if (!c.on) return;
  c.t += dt;
  if (c.state === 'oncoming' || c.state === 'pass') {
    let vT = 24; for (let j = 0; j < NC; j++) { const o = cars[j]; if (o.dir > 0) continue; const d = c.s - o.s; if (d > 0 && d < o.halfLen + 10 && Math.abs(o.x - c.x) < 1.9) vT = Math.min(vT, o.v); }
    c.v = damp(c.v, vT, 2, dt); c.s -= c.v * dt; c.yaw = Math.PI;
    const ds = c.s - p.s, dx = c.x - p.x;
    if (c.state === 'pass') { if (ds < -150) { c.on = false; c.state = 'off'; c.o.grp.visible = false; } return; }
    if (state === 'play' && p.mode === 'ride' && p.invuln <= 0 && Math.abs(ds) < c.o.halfLen + 0.85 && Math.abs(dx) < c.o.halfW + 0.4) { impact(p.v + c.v, -1, dx <= 0 ? 1 : -1, ['TÔNG XE CẢNH SÁT!', 'TÔNG XE CẢNH SÁT - TÉ!', 'ĐỐI ĐẦU CẢNH SÁT - VĂNG XE!'], 0); c.patrol = false; }
    if (ds < -10) {
      // a patrol only turns round for someone who is wanted, speeding or on the wrong side of the road
      if (!c.patrol || heat >= 1.2 || p.v > 47 || p.x < -0.4) { c.state = 'uturn'; c.t = 0; heat = 3; if (state === 'play') banner('CẢNH SÁT QUAY ĐẦU ĐUỔI THEO!', 'bad', 1.4); }
      else c.state = 'pass';
    }
    return;
  }
  if (c.state === 'uturn') {
    const k = clamp(c.t / 1.9, 0, 1), e = k * k * (3 - 2 * k);
    c.v = damp(c.v, 5, 3, dt); c.s += (e - 0.5) * 2 * c.v * dt; c.yaw = Math.PI * (1 - e); c.x = damp(c.x, 1.7, 1.6, dt);
    if (k >= 1) { c.state = 'chase'; c.t = 0; c.ram = 2; c.v = 16; c.yaw = 0; c.tg = -1; }
    return;
  }
  if (c.state === 'chase') {
    const moto = c.kind === 'moto', own = c.tg < 0;
    if (!own) { const r = rivals[c.tg]; if (r.state !== 'alive' || r.fin) { if (!copRetarget()) { c.state = 'leave'; c.t = 0; } return; } }
    const tg = own ? p : rivals[c.tg];
    const gap = tg.s - c.s;
    let vT = gap > 14 ? Math.min(BASE_V * (moto ? 1.14 : 1.1), tg.v + (moto ? 16 : 13)) : gap > 3.5 ? tg.v + 3 : gap < -6 ? tg.v - 8 : tg.v - 0.5;
    vT = Math.max(vT, 12);
    c.ram = Math.max(0, c.ram - dt); c.chit = Math.max(0, c.chit - dt); c.rhit = Math.max(0, c.rhit - dt);
    let tx;
    if (Math.abs(gap) > 9) tx = lanePick(c, tg.x > 0 ? (tg.x > 3.4 ? 5.1 : 1.7) : -1.7, 2);
    else { const side = c.x >= tg.x ? 1 : -1; tx = own && c.ram <= 0 && Math.abs(gap) < 2.6 ? tg.x : clamp(tg.x + side * 2.3, -HALF + 0.6, HALF - 0.6); }
    for (let j = 0; j < NC; j++) {
      const o = cars[j], ds = o.s - c.s, dxo = o.x - c.x;
      if (Math.abs(ds) < o.halfLen + c.o.halfLen && Math.abs(dxo) < o.halfW + c.o.halfW - 0.1) {
        // police can crash too: damage grows with closing speed, and a hard enough hit ends the chase
        const sg = dxo >= 0 ? -1 : 1; c.x = clamp(c.x + sg * dt * 9, -HALF + 0.5, HALF - 0.5);
        if (c.chit <= 0) { const dv = Math.abs(c.v - o.v * o.dir); c.chit = 1; c.hp -= dv / (moto ? 16 : 26); c.v *= 0.45; sparkAt(c.s, c.x, 0.8, 18, 0xffa040, 8, 0.5); if (Math.abs(c.s - p.s) < 80) audio.scrape(); if (c.hp <= 0) { copWreck('CẢNH SÁT GẶP TAI NẠN - CẮT ĐUÔI!'); return; } }
      } else if (ds > 0 && Math.abs(dxo) < 1.9) {
        if (o.dir > 0) { if (ds < o.halfLen + 9) vT = Math.min(vT, o.v); }
        else if (ds < 46) { tx = clamp(o.x + (c.x >= o.x ? 1 : -1) * (o.halfW + 1.7), -HALF + 0.6, HALF - 0.6); vT = Math.min(vT, c.v * 0.9 + 4); }
      }
    }
    const z = inZone(c.s + 6, c.x, 4); if (z) tx = z.xc - z.sgn * (z.hw + 1.4);
    if (inZone(c.s, c.x, 0.2) && c.v > 12) { copWreck('CẢNH SÁT LAO VÀO CÔNG TRƯỜNG - CẮT ĐUÔI!'); return; }
    // other racers are solid to the police: they get shoved or knocked down, and the police unit takes damage
    for (let i = 0; i < nR; i++) {
      const r = rivals[i]; if (r.state !== 'alive') continue;
      const ds = r.s - c.s, dxr = r.x - c.x; if (Math.abs(ds) > c.o.halfLen + 1.0 || Math.abs(dxr) > c.o.halfW + 0.5) continue;
      const sg = dxr >= 0 ? 1 : -1; r.x = clamp(r.x + sg * dt * 7, -HALF, HALF);
      if (c.rhit <= 0) {
        c.rhit = 0.9; c.hp -= moto ? 0.3 : 0.12; c.v *= 0.9; sparkAt(r.s, (r.x + c.x) / 2, 0.8, 14, 0xffd0a0, 7, 0.4, r.v * 0.6); if (Math.abs(c.s - p.s) < 60) audio.punch();
        if (Math.random() < (moto ? 0.4 : 0.6)) { r.state = 'fall'; r.t = 0; r.spin = sg; r.wind = -1; r.dmg += 18 + Math.abs(c.v - r.v) * 0.5; } else r.x = clamp(r.x + sg * 1.1, -HALF, HALF);
        if (c.hp <= 0) { copWreck('CẢNH SÁT TÔNG XE ĐUA - HỎNG XE!'); return; }
      }
    }
    c.v = damp(c.v, vT, c.v < vT ? 1.3 : 3.5, dt);
    const dxT = clamp(tx - c.x, -1, 1) * (moto ? 6 : 5);
    c.x = clamp(c.x + dxT * dt, -HALF + 0.5, HALF - 0.5); c.yaw = damp(c.yaw, -dxT * 0.03, 6, dt);
    c.s += c.v * dt;
    const ds = c.s - p.s, dx = c.x - p.x;
    if (!own) {
      const r = rivals[c.tg];
      if (Math.abs(gap) < 7 && Math.abs(r.x - c.x) < 3.2) c.near += dt; else c.near = Math.max(0, c.near - dt * 0.5);
      if (c.near > 2.4) { r.state = 'fall'; r.t = 0; r.spin = r.x >= c.x ? 1 : -1; r.wind = -1; r.dmg = 200; if (Math.abs(ds) < 160) banner('CẢNH SÁT TÓM MỘT ĐỐI THỦ!', 'good', 1.3); if (!copRetarget()) { c.state = 'leave'; c.t = 0; } return; }
      if (c.t > c.dur + 10) { if (!copRetarget()) { c.state = 'leave'; c.t = 0; } return; }
    }
    if (state === 'play') {
      if (p.mode === 'ride' && Math.abs(ds) < c.o.halfLen + 0.9 && Math.abs(dx) < c.o.halfW + 0.45 && c.ram <= 0 && !cheat.ghost) {
        const sg = dx >= 0 ? -1 : 1; p.xv += sg * (moto ? 6 : 8); p.v *= moto ? 0.86 : 0.78; p.wob = 1; hurtBike(moto ? 2.5 : 4); c.ram = 1.7; c.x -= sg * 0.6; trauma = Math.max(trauma, 0.65); banner('BỊ ÉP XE!', 'bad', 0.8); audio.hurt(); sparkAt(p.s, p.x - sg * 0.5, 0.8, 14, 0xffd0a0, 7, 0.4, p.v * 0.6);
      }
      if (own) {
        if (Math.abs(ds) < 8 && Math.abs(dx) < 3.6 && p.v < 7) bustT += dt * (p.mode === 'ride' ? 1 : 0.2); else bustT = Math.max(0, bustT - dt * 0.7);
        if (bustT >= 1.3) { endRace('bust'); return; }
        if (c.t > c.dur || gap > 240) { heat = 0; if (copRetarget() && c.tg >= 0) { player.escapes++; heat = 0; bustT = 0; banner('CẮT ĐUÔI! CẢNH SÁT ĐUỔI XE KHÁC  +60', 'good', 1.5); audio.coin(); } else { c.tg = -1; c.state = 'leave'; c.t = 0; heat = 0; bustT = 0; player.escapes++; banner('CẮT ĐUÔI CẢNH SÁT!  +60', 'good', 1.4); audio.coin(); } }
      }
    }
  } else if (c.state === 'spin') {
    c.v = Math.max(0, c.v - 26 * dt); c.s += c.v * dt; c.yaw += dt * 5 * (c.v / 20 + 0.2) * (c.t < 1.2 ? 1 : 0);
    if (c.v > 3 && Math.random() < dt * 30) sparkAt(c.s, c.x, 0.2, 3, 0xffb24a, 4, 0.4, c.v * 0.5);
    if (c.t > 4 || p.s - c.s > 90) { c.on = false; c.state = 'off'; c.o.grp.visible = false; }
  } else if (c.state === 'leave') {
    c.v = Math.max(0, c.v - 12 * dt); c.s += c.v * dt; c.x = damp(c.x, HALF - 1.2, 1, dt);
    if (p.s - c.s > 110 || c.t > 8) { c.on = false; c.state = 'off'; c.o.grp.visible = false; }
  }
}
/* ---- pedestrians and dogs ---- */
function crossSpot() {
  const sm = ((player.s % T.LENGTH) + T.LENGTH) % T.LENGTH;
  for (const c of world.crosses) { const d = T.wrap(c.s - sm); if (d > 95 && d < 230) return player.s + d + (Math.random() < 0.5 ? -7.6 : 7.6); }
  for (let t = 0; t < 6; t++) { const s = player.s + rand(110, 190); if (!inZone(s, 5.2, 22) && !inZone(s, -5.2, 22) && Math.abs(T.frame(s, f3).k) < 0.004) return s; }
  return null;
}
function updateCrossers(dt) {
  const p = player, playing = state === 'play';
  if (playing) {
    pedT -= dt; dogT -= dt;
    if (map.ped > 0 && pedT <= 0) { pedT = map.ped * rand(0.6, 1.4); const q = peds.find((e) => !e.on), s = q && crossSpot(); if (s != null) { const n = 1; q.on = true; q.s = s; q.dir = Math.random() < 0.5 ? 1 : -1; q.jog = false; q.fall = 0; q.x = -q.dir * (RH + 0.7); q.v = rand(1.5, 2.3); q.stun = 0; q.ph = Math.random() * 6; dressPed(q); q.o.grp.visible = true; void n; } }
    if (map.dog > 0 && dogT <= 0) { dogT = map.dog * rand(0.6, 1.4); const q = dogs.find((e) => !e.on), s = q && crossSpot(); if (s != null) { q.on = true; q.s = s + rand(-20, 20); q.dir = Math.random() < 0.5 ? 1 : -1; q.x = -q.dir * (RH + 0.7); q.v = rand(4.5, 6.5); q.ph = 0; q.o.grp.visible = true; } }
  }
  if (playing) {
    cowT -= dt;
    if (cowT <= 0 && !map.wild && !map.nordic && !map.desert) {
      /* countryside only: now and then two or three buffalo break loose and run wild on the road */
      cowT = map.wild ? rand(9, 20) : rand(20, 44); const s0 = p.s + rand(170, 260);
      if (world.biomeAt(s0) === 'rural' && !(T.OPEN && s0 > T.LENGTH - 150) && !inZone(s0, 0, 30) && !cows.some((e) => e.on && !e.beast)) {
        const n = Math.random() < 0.5 ? 2 : 3, sd = Math.random() < 0.5 ? 1 : -1;
        for (let i = 0; i < n; i++) { const q = cows[i]; Object.assign(q, { on: true, s: s0 + i * rand(4, 8), x: sd * (HALF + 2 + i * 1.6), vs: 0, vx: 0, yaw: 0, stun: 0, life: rand(22, 34), wt: 0, tx: rand(-HALF + 1, HALF - 1), tv: rand(-6, 6) }); dressCow(q); q.o.grp.visible = true; }
        banner('TRÂU ĐIÊN CHẠY LOẠN!', 'bad', 1.4); audio.tone(90, 60, 0.7, 0.5, 'sawtooth');
      }
    }
  }
  if (map.wild) wildStep(dt, playing);
  dragonStep(dt, playing);
  for (const q of cows) {
    if (!q.on) continue;
    if (q.beast || map.wild) continue;
    const ds = T.OPEN ? q.s - p.s : T.wrap(q.s - p.s), dx = q.x - p.x; q.life -= dt;
    let ws = 0, wx = 0;
    if (q.stun > 0) q.stun -= dt;
    else if (q.life <= 0 || world.biomeAt(q.s) !== 'rural') { wx = Math.sign(q.x || 1) * 9; ws = 4; }
    else {
      /* it goes for whoever is nearest on the road: the player, a rival or someone on foot; with no one near it just charges about */
      let bd = 46, ts = 0, tx = 0, got = false;
      const see = (s2, x2, lead) => { const d = (T.OPEN ? s2 - q.s : T.wrap(s2 - q.s)) + lead, dd = Math.hypot(d, x2 - q.x); if (dd < bd) { bd = dd; ts = d; tx = x2 - q.x; got = true; } };
      if (playing && (p.mode === 'ride' || p.mode === 'run')) see(p.s, p.x, p.mode === 'ride' ? p.v * 0.35 : 0);
      for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive') see(r.s, r.x, r.v * 0.35); }
      for (const w of peds) if (w.on && !(w.fall > 0) && Math.abs(w.x) < RH) see(w.s, w.x, 0);
      if (got) { const n = Math.hypot(ts, tx) || 1; ws = ts / n * 13; wx = tx / n * 13; }
      else { q.wt -= dt; if (q.wt <= 0) { q.wt = rand(1.2, 2.8); q.tx = rand(-HALF + 1, HALF - 1); q.tv = rand(-9, 9); } ws = q.tv; wx = clamp((q.tx - q.x) * 1.5, -7, 7); }
    }
    q.vs = damp(q.vs, ws, 3, dt); q.vx = damp(q.vx, wx, 3, dt); q.s += q.vs * dt; q.x += q.vx * dt; if (!T.OPEN) q.s = T.wrap(q.s);
    const sp = Math.hypot(q.vs, q.vx); if (sp > 0.8) q.yaw = -Math.atan2(q.vx, q.vs); if (q.rig) q.rig.mixer.update(dt * clamp(sp / 9, 0.25, 1.6));
    if (q.stun <= 0) {
      if (playing && p.mode === 'ride' && p.invuln <= 0 && Math.abs(ds) < 1.7 && Math.abs(dx) < 1.05) { q.stun = 1.2; q.vs *= 0.3; q.vx *= 0.3; audio.tone(120, 70, 0.9, 0.5, 'sawtooth'); impact(p.v + 10, -1, dx <= 0 ? 1 : -1, ['TRÂU HÚC!', 'TRÂU HÚC - TÉ XE!', 'TRÂU HÚC - VĂNG XE!'], 2); }
      for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state !== 'alive') continue; const dr = T.OPEN ? r.s - q.s : T.wrap(r.s - q.s); if (Math.abs(dr) < 1.7 + r.v * dt && Math.abs(r.x - q.x) < 1.05) { r.state = 'fall'; r.t = 0; r.spin = r.x >= q.x ? 1 : -1; r.wind = -1; r.dmg += 18 + r.v * 0.3; q.stun = 1; } }
      for (const w of peds) if (w.on && !(w.fall > 0) && Math.abs(w.x) < RH + 1) { const dw = T.OPEN ? w.s - q.s : T.wrap(w.s - q.s); if (Math.abs(dw) < 1.6 && Math.abs(w.x - q.x) < 1) knockJog(w); }
    }
    if (ds < -70 || ds > 600 || Math.abs(q.x) > HALF + 14) { q.on = false; q.o.grp.visible = false; }
  }
  // joggers keep to the edge of the road and now and then cut across it
  jogT -= dt; if (playing && jogT <= 0) { jogT = rand(7, 15); const q = peds.filter((e) => e.on && e.jog).length < 3 ? peds.find((e) => !e.on) : null, s0 = p.s + rand(140, 300); if (q && !(T.OPEN && s0 > T.LENGTH - 80) && world.biomeAt(s0) !== 'pass') { const sd = Math.random() < 0.5 ? 1 : -1; Object.assign(q, { on: true, jog: true, fall: 0, crossing: false, s: s0, x: sd * (RH - 0.9), dir: -sd, js: (Math.random() < 0.6 ? 1 : -1) * rand(3, 3.8), v: 3.4, stun: 0, ph: 0, ct: rand(3, 9) }); dressPed(q); q.run = true; q.v = 3.4; if (q.man) personGait(q.man, true); q.o.grp.visible = true; } }
  for (const q of peds) {
    if (!q.on) continue;
    if (q.fall > 0) { q.fall -= dt; q.stun = 0.2; }
    /* any rider who runs into someone on foot pays for it: a spill at speed, a hard check when slow; the reach grows with speed so a fast bike cannot skip past between two frames */
    if (!(q.fall > 0) && Math.abs(q.x) < RH) for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state !== 'alive' || r.v <= 3) continue; const dr = T.OPEN ? r.s - q.s : T.wrap(r.s - q.s); if (Math.abs(dr) < 0.9 + r.v * dt && Math.abs(r.x - q.x) < 0.8) { if (r.v > 7) { r.state = 'fall'; r.t = 0; r.spin = r.x >= q.x ? 1 : -1; r.wind = -1; r.dmg += 15 + r.v * 0.3; } else r.v *= 0.4; knockJog(q); break; } }
    if (q.jog) { if (q.stun > 0) q.stun -= dt; else if (q.crossing) { q.x += q.dir * q.v * dt; if (q.x * q.dir >= RH - 0.9) { q.x = q.dir * (RH - 0.9); q.crossing = false; q.dir = -q.dir; q.ct = rand(6, 14); } } else { q.s += q.js * dt; q.ct -= dt; if (q.ct <= 0) { if (Math.random() < 0.45 && !inZone(q.s, 0, 8)) q.crossing = true; else q.ct = rand(4, 9); } } q.ph += dt * 14;
      const ds = T.OPEN ? q.s - p.s : T.wrap(q.s - p.s), dx = q.x - p.x;
      if (playing && p.mode === 'ride' && p.invuln <= 0 && !(q.fall > 0) && p.v > 3 && Math.abs(ds) < 0.9 && Math.abs(dx) < 0.75) { knockJog(q); if (p.v > 7) spill(p.v > 30 ? 2 : 1, 1, dx <= 0 ? 1 : -1, 'ĐÂM NGƯỜI CHẠY BỘ - TÉ XE!', p.v * 0.6); else { p.v *= 0.4; p.wob = 1; p.invuln = 0.8; banner('ĐỤNG NGƯỜI CHẠY BỘ!', 'bad', 0.9); audio.hurt(); } if (map.police > 0 && !cop.on) heat += 1.2; }
      if (ds < -45 || ds > 420) { q.on = false; q.jog = false; q.o.grp.visible = false; } continue; }
    if (q.stun > 0) q.stun -= dt; else { q.x += q.dir * q.v * dt; q.ph += dt * q.v * 4.2; }
    const ds = q.s - p.s, dx = q.x - p.x;
    if (playing && p.invuln <= 0 && !(q.fall > 0) && Math.abs(ds) < 0.9 && Math.abs(dx) < 0.75 && Math.abs(q.x) < RH) { if (p.mode === 'ride' && p.v > 7) knockJog(q); else q.stun = 1.4; const aw = dx <= 0 ? 1 : -1; impact(p.v * 0.8, 1, aw, ['ĐỤNG NGƯỜI ĐI BỘ!', 'ĐÂM NGƯỜI ĐI BỘ!', 'ĐÂM NGƯỜI ĐI BỘ!'], p.v * 0.5); if (map.police > 0 && !cop.on) heat += 1.2; }
    if (Math.abs(q.x) > RH + 1 && q.x * q.dir > 0 || ds < -45) { q.on = false; q.o.grp.visible = false; }
  }
  for (const q of dogs) {
    if (!q.on) continue;
    q.x += q.dir * q.v * dt; q.ph += dt * q.v * 3.2;
    const ds = q.s - p.s, dx = q.x - p.x;
    if (playing && p.invuln <= 0 && Math.abs(ds) < 1.0 && Math.abs(dx) < 0.7) { q.v *= 1.5; if (p.v > 52) spill(1, 1, dx >= 0 ? -1 : 1, 'VẤP CHÓ - TÉ XE!', p.v * 0.6); else { p.v *= 0.6; p.xv += (dx >= 0 ? -1 : 1) * 5; p.wob = 1; p.invuln = 0.8; hurtBike(2); trauma = Math.max(trauma, 0.7); banner('CHÓ CHẠY QUA ĐƯỜNG!', 'bad', 0.9); audio.hurt(); } }
    if (Math.abs(q.x) > RH + 1 && q.x * q.dir > 0 || ds < -45) { q.on = false; q.o.grp.visible = false; }
  }
}
function updateHazards() {
  const p = player; if (p.invuln > 0 || state !== 'play') return;
  const z = inZone(p.s, p.x, 1.1);
  if (z && p.mode === 'ride') {
    const out = z.xc - z.sgn * (z.hw + 1.0), away = -z.sgn, v = p.v; p.x = out;
    if (impact(v, -1, away, ['CHẠM RÀO CHẮN!', 'ĐÂM CÔNG TRƯỜNG!', 'VĂNG KHỎI CÔNG TRƯỜNG!'], v < 16 ? 4 : 2) >= 2) { p.bs = p.s - 1; p.bx = out; }
  }
  // downed bikes lying in the road
  if (p.mode === 'ride' && p.v > 12) for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state !== 'alive' && r.state !== 'off' && Math.abs(r.s - p.s) < 1.3 && Math.abs(r.x - p.x) < 0.95) { impact(p.v * 0.72, 1, p.x >= r.x ? 1 : -1, ['VẤP XE ĐỔ!', 'VẤP XE ĐỔ - TÉ!', 'VẤP XE ĐỔ - TÉ!'], p.v * 0.6); break; } }
}

/* ================= presentation ================= */
const qId = new THREE.Quaternion();
let camX = 0, camFov = 60, shakeT = 0, frameDt = 0.016;
function poseRunner(g, p, lying, run, lift, sit) {
  T.frame(p.s, f3);
    g.grp.position.copy(f3.pos).addScaledVector(f3.right, p.x); g.grp.position.y = f3.pos.y + p.ry;
  const down = lying && p.ry <= 0;
    g.yaw = lying ? 0 : (g.yaw || 0) + Math.atan2(Math.sin((p.face || 0) - (g.yaw || 0)), Math.cos((p.face || 0) - (g.yaw || 0))) * 0.3;
    g.grp.rotation.y = -f3.h - g.yaw;
    const up = run ? clamp(p.modeT / 0.4, 0, 1) : 1, ph = p.runPh, lk = lift ? 1 - clamp(p.modeT / 0.9, 0, 1) ** 2 : sit ? 0.5 : 0; // lk: crouch that unwinds as the bike comes upright
    g.tilt.rotation.x = lying ? p.tum : run ? lerp(-Math.PI / 2, -0.26, up * up * (3 - 2 * up)) : -0.2 - 0.75 * lk;
    g.tilt.position.y = down ? 0.22 : run ? 0.22 * (1 - up) + Math.abs(Math.sin(ph)) * 0.05 * up : -0.34 * lk;
    g.torso.rotation.y = run ? Math.sin(ph) * 0.14 : 0;
    for (let i = 0; i < 2; i++) {
      const f = ph + i * Math.PI, L = g.legs[i], A = g.arms[i], sd = i ? 1 : -1;
      if (lying) { const fl = down ? 0 : Math.sin(p.tum * 2 + i * 2); L.hip.rotation.x = down ? 0.25 + i * 0.5 : 0.5 + fl * 0.6; L.knee.rotation.x = down ? -0.5 - i * 0.6 : -0.9; A.sh.rotation.x = down ? 2.2 - i * 1.1 : 1.2 + fl; A.el.rotation.x = 0.5; A.sh.rotation.z = sd * (down ? 0.7 : 0.5); }
      else if (run) { const k = up; L.hip.rotation.x = Math.sin(f) * 0.95 * k + 0.12; L.knee.rotation.x = -(0.18 + Math.max(0, Math.cos(f)) * 1.25) * k; A.sh.rotation.x = -Math.sin(f) * 0.95 * k; A.el.rotation.x = 1.35 * k; A.sh.rotation.z = sd * 0.12; }
      else { L.hip.rotation.x = 1.25 * lk + 0.05; L.knee.rotation.x = -1.75 * lk; A.sh.rotation.x = 0.75 + 0.5 * lk; A.el.rotation.x = 0.35; A.sh.rotation.z = sd * 0.2; }
    }
  if (g.man) { const m = g.man, H = m.holder;
    if (lying) { if (m.on) { m.mixer.stopAllAction(); m.on = false; } if (!m.wasLy) { m.fs = Math.random(); m.dn = 0; m.wasLy = true; }
      // a loose tumble: the body rolls and twists about its own axes while the limbs trail, then it settles into one of three sprawls
      const fs = m.fs, sg = fs > 0.5 ? 1 : -1, vr = Math.floor(fs * 3), tm = p.tum; m.dn += ((down ? 1 : 0) - m.dn) * 0.18; const dn = m.dn, fr = 1 - dn;
      g.tilt.rotation.z = Math.sin(tm * 0.6 + fs * 6) * 0.75 * fr; g.tilt.rotation.y = Math.sin(tm * 0.45 + fs * 4) * 0.9 * fr;
      const roll = down ? [0, Math.PI, sg * 1.45][vr] : tm * 0.55 * sg; H.rotation.y += Math.atan2(Math.sin(roll - H.rotation.y), Math.cos(roll - H.rotation.y)) * (down ? 0.16 : 1);
      _rb.setFromAxisAngle(XAX, 0.35 * Math.sin(tm * 1.4 + fs) * fr + (vr === 2 ? -0.5 * dn : 0)); rigSet(m, 'Spine02', _rb);
      for (const sd of m.sides) { const s = sd.sd, a = tm * 1.7 + fs * 9 + s, lead = (s * sg > 0) ? 1 : 0;
        const R = [[[s * 0.8, 0.55, -0.1], [s * 0.15, 1, -0.1], [s * (0.15 + 0.4 * lead), -1, 0], [-s * 0.3 * lead, -1, 0.05]], [[s, 0.1, 0], [s * 0.7, -0.6, 0.1], [s * 0.25, -1, -0.3 * lead], [0, -0.75, 0.6 * lead + 0.1]], [[s * 0.2, 0.2, -0.9], [0, 0.85, -0.5], [s * 0.1, -0.6, -0.8], [0, -0.7, 0.7]]][vr];
        _d.set(s * (0.7 + 0.3 * Math.sin(a)), 0.55 * Math.sin(tm * 1.3 + s * 1.1 + fs * 5), 0.45 * Math.cos(tm * 1.9 + s)).multiplyScalar(fr).add(_rv.fromArray(R[0]).multiplyScalar(dn)).normalize();
        _d0.set(s * 0.5, 0.6 * Math.sin(tm * 1.3 + s * 1.1 + fs * 5 + 0.9), -0.5).multiplyScalar(fr).add(_rv.fromArray(R[1]).multiplyScalar(dn)).normalize(); rigAim2(m, sd.sn + 'Arm', sd.sn + 'ForeArm', null, sd.dA, sd.dF, _d, _d0);
        const sw = Math.sin(tm * 1.2 + s * 1.7 + fs * 3);
        _d.set(s * 0.3, -0.8 + 0.3 * Math.sin(tm * 1.5 + s * 2), -0.6 * sw).multiplyScalar(fr).add(_rv.fromArray(R[2]).multiplyScalar(dn)).normalize();
        _d0.set(s * 0.15, -0.6, 0.75 * (0.5 + 0.5 * Math.sin(tm * 2 + s)) - 0.3 * sw).multiplyScalar(fr).add(_rv.fromArray(R[3]).multiplyScalar(dn)).normalize(); rigAim2(m, sd.sn + 'UpLeg', sd.sn + 'Leg', sd.sn + 'Foot', sd.dU, sd.dL, _d, _d0); }
    } else { if (m.wasLy) { m.wasLy = false; g.tilt.rotation.z = 0; g.tilt.rotation.y = 0; rigSet(m, 'Spine02', _rb.identity()); for (const sd of m.sides) for (const n of ['UpLeg', 'Leg', 'Foot']) rigSet(m, sd.sn + n, _rb.identity()); }
      H.rotation.y += Math.atan2(Math.sin(-H.rotation.y), Math.cos(-H.rotation.y)) * 0.2;
      if (run) { if (!m.on) { m.aR.reset().play(); m.on = true; } m.mixer.setTime((((ph / 6.2832) % 1) + 1) % 1 * m.dur); }
      else { if (m.on) { m.mixer.stopAllAction(); m.on = false; }
        // seated at a stop: thighs level, shins down, hands on the knees; lifting the bike: a crouch that straightens as it comes up
        const cr = sit ? 1 : lk; if (sit) { g.tilt.rotation.x = 0; g.tilt.position.y = -(m.rp.Hips.y - 0.52); } else if (lift) { g.tilt.rotation.x = -0.3 * lk; g.tilt.position.y = -0.32 * lk; } else g.tilt.rotation.x = -0.04;
        for (const sd of m.sides) { const s = sd.sd;
          if (sit) { _d.set(s * 0.12, -0.08, -1).normalize(); _d0.set(0, -1, 0.04).normalize(); } else { _d.set(s * 0.14 * cr, -1 + 0.45 * cr, -0.75 * cr).normalize(); _d0.set(0, -1, 0.75 * cr).normalize(); }
          rigAim2(m, sd.sn + 'UpLeg', sd.sn + 'Leg', sd.sn + 'Foot', sd.dU, sd.dL, _d, _d0); m.wasLy = cr > 0.01 || m.wasLy;
          if (sit) { _d.set(s * 0.1, -0.75, -0.6).normalize(); _d0.set(-s * 0.1, -0.5, -0.85).normalize(); } else if (lift) { _d.set(s * 0.2, -0.8, -0.6 * cr - 0.05).normalize(); _d0.copy(_d); } else { _d.set(s * 0.16, -1, 0.05).normalize(); _d0.copy(_d); }
          rigAim2(m, sd.sn + 'Arm', sd.sn + 'ForeArm', null, sd.dA, sd.dF, _d, _d0); } } } }
  addBlob(g.grp.position, 0, 0.8, lying ? 1.6 : 0.8);
}
function poseBike(b, e, lean, yaw, atkSide, atkK, raise, kickSide, kickK = 0) {
  T.frame(e.s, f1);
  b.root.position.copy(f1.pos).addScaledVector(f1.right, e.x);
  b.root.rotation.set(0, -f1.h + yaw, 0);
  b.roll.rotation.z = lean;
  const spin = -e.v * frameDt / 0.31;
  b.wF.rotation.x += spin; b.wR.rotation.x += spin;
  for (const [arm, side] of [[b.armL, -1], [b.armR, 1]]) {
    const k = (side === atkSide || atkSide === 2) ? atkK : 0;
    arm.grp.quaternion.copy(qId).slerp(arm.qPunch, k);
    arm.grp.scale.setScalar(1 + k * 0.18);
    if (side === raise) arm.grp.rotation.x += 0.9;
  }
  if (b.legL) for (const [leg, side] of [[b.legL, -1], [b.legR, 1]]) leg.grp.quaternion.copy(qId).slerp(leg.qKick, side === kickSide ? kickK : 0);
  if (b.man) poseRig(b.man, b.rp, atkSide, atkK, raise, kickSide, kickK);
  return f1;
}
const look = new THREE.Vector3(), camPos = new THREE.Vector3();
let srvCam = 0, sideCam = 0, camTog = false, hlOn = null; const v3a = new THREE.Vector3();
function updateCamera(dt, snap) {
  const p = player, pct = p.v / VMAX;
  const back = (portrait ? 7.4 : 6.3) + pct * 1.3, height = (portrait ? 3.0 : 2.45) + pct * 0.25;
  camX = snap ? p.x : damp(camX, p.x, 6, dt);
  { const hd = p.mode === 'ride' ? p.hd || 0 : 0, d = Math.atan2(Math.sin(hd - camHd), Math.cos(hd - camHd)); camHd = snap ? hd : camHd + d * Math.min(1, dt * 3.2); }
  const cc = Math.cos(camHd), cs = Math.sin(camHd), sa = Math.abs(cs);
  T.frame(p.s - back * cc, f0);
  camPos.copy(f0.pos).addScaledVector(f0.right, lerp(camX * 0.88, p.x, sa) - back * cs); camPos.y = f0.pos.y + height;
  T.frame(p.s + 11 * cc, f2);
  look.copy(f2.pos).addScaledVector(f2.right, lerp(p.x * 0.62, p.x, sa) + 11 * cs); look.y = f2.pos.y + 1.25;
  // roadside service: swing round to a three-quarter view from the road so the bike, rider and pump / table are all in frame
  srvCam = snap ? 0 : damp(srvCam, p.mode === 'serve' ? 1 : 0, 2.2, dt);
  if (srvCam > 0.002) { T.frame(p.s - 6.5, f0); v3a.copy(f0.pos).addScaledVector(f0.right, p.x - 6.5); v3a.y = f0.pos.y + 2.5; camPos.lerp(v3a, srvCam); T.frame(p.s + 0.5, f0); v3a.copy(f0.pos).addScaledVector(f0.right, p.x - 0.3); v3a.y = f0.pos.y + 1.05; look.lerp(v3a, srvCam); }
  // side view while K is held (or toggled with the camera button on a phone)
  sideCam = snap ? 0 : damp(sideCam, (key.side || camTog) && p.mode !== 'serve' && !cere ? 1 : 0, 7, dt);
  if (sideCam > 0.002) { const sg = p.x > 0 ? -1 : 1; T.frame(p.s + 1.2, f0); v3a.copy(f0.pos).addScaledVector(f0.right, p.x + sg * 8.5); v3a.y = f0.pos.y + 1.7; camPos.lerp(v3a, sideCam); T.frame(p.s + 0.6, f0); v3a.copy(f0.pos).addScaledVector(f0.right, p.x); v3a.y = f0.pos.y + 0.95; look.lerp(v3a, sideCam); }
  if (p.mode === 'ride' && p.jy) { camPos.y += p.jy * 0.55; look.y += p.jy * 0.85; }
  const t2 = trauma * trauma * (REDUCED ? 0.25 : 1);
  shakeT += dt * 38;
  camPos.x += Math.sin(shakeT * 1.3) * 0.32 * t2; camPos.y += Math.sin(shakeT * 1.7 + 2) * 0.26 * t2 + Math.sin(shakeT * 0.9) * 0.012 * pct;
  camera.position.copy(camPos); camera.lookAt(look);
  updateXmas(dt); if (cere) renderCere(dt); renderFlagman(dt, performance.now() * 0.001); renderAura(performance.now() * 0.001);
  { const d = Math.abs(T.OPEN ? world.finishS - p.s : T.wrap(world.finishS - p.s)), k = state === 'menu' || state === 'loading' ? 0 : cere ? 1 : clamp(1 - (d - 25) / 110, 0, 1); if (world.crowd && (k > 0 || cere)) world.crowd.tick(performance.now() * 0.001); updateCheerers(performance.now() * 0.001, k > 0 || !!cere); audio.crowd(state === 'paused' ? 0 : k * (state === 'end' ? 1 : 0.75)); }
  updatePickups(dt);
  camera.rotateZ(-p.lean * 0.1 * (1 - sideCam) + Math.sin(shakeT * 1.1 + 1) * 0.045 * t2);
  const fovT = (portrait ? 74 : 58) + 13 * Math.min(1.6, pct * pct) + fovKick + (p.boost ? 5 : 0);
  camFov = snap ? fovT : damp(camFov, fovT, 5, dt);
  if (Math.abs(camera.fov - camFov) > 0.02) { camera.fov = camFov; camera.updateProjectionMatrix(); }
  fovKick = damp(fovKick, 0, 6, dt);
  trauma = Math.max(0, trauma - 1.5 * dt);
}
const nearList = [];
function present(dt) {
  const p = player, W = weapon();
  blobI = 0; gI = 0;
  const ak = p.atkT >= 0 ? Math.min(1, Math.sin(Math.min(1, p.atkT / 0.3) * Math.PI) * 1.4) : 0;
  const hitting = p.atkT >= 0 && p.atkKind === 'hit', kicking = p.atkT >= 0 && p.atkKind === 'kick';
  const blink = !cheat.ghost && p.mode === 'ride' && p.invuln > 0 && state === 'play' && Math.floor(p.invuln * 12) % 2 === 0;
  p.bike.root.visible = !blink;
  const off = p.mode !== 'ride' && !(p.mode === 'serve' && p.seat);
  riderShow(p.bike, !off);
  brakeLamp(p.bike, state === 'play' && p.mode === 'ride' && key.down && p.v > 0.5);
  runner.grp.visible = off || warmN > 0; if (warmN > 0) { warmN--; if (!off) runner.grp.position.copy(p.bike.root.position).setY(p.bike.root.position.y - 30); } // shown out of sight for a few frames so the first fall does not stall on uploads
  ghDraw();
  let fr = off ? poseBike(p.bike, { s: p.bs, x: p.bx, v: p.bv }, p.blean, p.byaw, 0, 0, 0, 0) : poseBike(p.bike, p, (p.lean + (kicking ? -p.atkSide * 0.16 * ak : 0)) * (Math.cos(p.hd || 0) >= 0 ? 1 : -1), p.yaw - (p.hd || 0), hitting ? (W.all ? 2 : p.atkSide) : 0, hitting ? ak : 0, 0, kicking ? p.atkSide : 0, kicking ? ak : 0);
  for (const [arm, side] of [[p.bike.armL, -1], [p.bike.armR, 1]]) { const w = arm.weapon; w.visible = hitting && W.id !== 'fist' && (W.all || side === p.atkSide); if (w.visible) { w.material = W.id === 'bat' ? M.MAT.wood : W.id === 'chain' ? M.MAT.steel : M.MAT.shock; const t = W.id === 'bat' ? 1.7 : W.id === 'chain' ? 0.8 : 1.3; w.scale.set(t, W.id === 'bat' ? 0.85 : W.id === 'chain' ? 1.5 : 0.75, t); } }
  { const a = (off ? 0 : (p.wa || 0)) + Math.atan(T.frame(off ? p.bs : p.s, f3).g || 0); p.bike.roll.rotation.x = a + (off ? 0 : (p.jp || 0)); if (!off) p.bike.root.position.y += p.jy || 0; p.bike.roll.position.set(0, 0.7 * Math.sin(a), 0.7 * (1 - Math.cos(a))); }
  { // visible damage: paint dulls and scuffs, the tail lamp dies, then smoke and finally flames from the engine
    const dk = clamp(1 - p.hp / maxHp, 0, 1); if (!cheat.ghost) { p.bike.glossM.color.setScalar(1 - 0.5 * dk * dk); p.bike.glossM.roughness = 0.42 + 0.45 * dk; if (p.bike.glossM.clearcoat != null) p.bike.glossM.clearcoat = 0.85 * (1 - dk); }
    if (p.bike.tail && dk > 0.6) p.bike.tail.material.emissiveIntensity = 0;
    if (p.bike.glb) p.bike.glb.traverse((o) => { if (o.isMesh && o.material && o.material.userData.base) o.material.color.copy(o.material.userData.base).multiplyScalar(1 - 0.5 * dk * dk); });
    if (dk > 0.5 && state === 'play' && Math.random() < frameDt * (6 + 30 * (dk - 0.5))) { const bs = off ? p.bs : p.s, bx = off ? p.bx : p.x; sparkAt(bs - 0.3, bx, 0.75, 1, dk > 0.8 ? 0x2a2a2a : 0x6a6a6a, 1.2, 1.1, p.v * 0.7); if (dk > 0.8 && Math.random() < 0.5) sparkAt(bs, bx, 0.6, 2, 0xff7a20, 2.5, 0.35, p.v * 0.8); }
  }
  if (off) p.bike.root.position.y += p.blean * 0.06;
  addBlob(p.bike.root.position, -fr.h, off ? 2.2 : 1.1, 2.6);
  if (off) {
    if (p.mode === 'gone') p.bike.root.position.y += p.by;
    poseRunner(runner, p, p.mode === 'air' || p.mode === 'gone', p.mode === 'run' || (p.mode === 'serve' && p.walk), p.mode === 'lift', p.mode === 'serve' && p.sit);
  }
  updateNitroFx(Math.min(0.05, wxDt || 0.016), performance.now() * 0.001);
  if (p.bike.tail) p.bike.tail.material.emissiveIntensity = key.down && state === 'play' ? 5 : (world.night ? 2.2 : 0.9);
  if (world.night) { headlight.position.copy(p.bike.root.position).addScaledVector(fr.fwd, -1.5); headlight.position.y += 3.2; headlight.target.position.copy(p.bike.root.position).addScaledVector(fr.fwd, 34); headlight.target.position.y = 0; }
  // racers: nearest get full rigs, the rest are instanced
  nearList.length = 0;
  for (let i = 0; i < nR; i++) { const r = rivals[i]; if (Math.abs(r.s - p.s) < 75) nearList.push(r); }
  nearList.sort((a, b) => Math.abs(a.s - p.s) - Math.abs(b.s - p.s)); nearList.length = Math.min(nearList.length, RIG_N);
  for (const g of rigs) if (g.r && !nearList.includes(g.r)) { g.r.rig = null; g.r = null; g.bike.root.visible = false; }
  for (const g of rigs) if (!g.r) g.run.grp.visible = false;
  for (const r of nearList) if (!r.rig) { const g = rigs.find((q) => !q.r); if (!g) break; g.r = r; r.rig = g; g.bike.glossM.color.copy(r.col); g.bike.matteM.color.copy(r.col).lerp(pc.set(0xffffff), 0.25); g.bike.root.visible = true; rigColor(g); }
  for (let i = 0; i < MAXR; i++) {
    const r = rivals[i];
    if (i >= nR) { lod.setMatrixAt(i, ZERO); continue; }
    const yaw = r.state === 'fall' ? r.t * r.spin * 1.2 : 0;
    if (r.rig) {
      const side = r.x > p.x ? -1 : 1, raise = r.wind >= 0 ? side : 0, k = r.wind > 0.38 ? Math.sin((r.wind - 0.38) / 0.12 * Math.PI) : 0;
      fr = poseBike(r.rig.bike, r, r.lean, yaw, side, k, raise, 0);
      if (r.state !== 'alive') r.rig.bike.root.position.y += 0.08;
      { const g = r.rig; if (!g.jets) { const nz = NOZ[g.bike.style] || NOZ.sport; g.jets = nz.map((q) => { const m = new THREE.Mesh(nitro.jets[0].o.geometry, rivalJet); m.position.set(q[0], q[1], q[2]); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; g.bike.roll.add(m); return m; }); }
        const k = r.state === 'alive' ? clamp((r.nz || 0) / 0.25, 0, 1) : 0; for (const m of g.jets) { m.visible = k > 0.02; m.scale.set(k, k, 2.2 * k * (0.9 + 0.1 * Math.sin(performance.now() * 0.05))); } }
      { const o = r.state !== 'alive' ? r.o : null; riderShow(r.rig.bike, !o); r.rig.run.grp.visible = !!o || warmN > 0; if (o) poseRunner(r.rig.run, o, o.mode === 'air', o.mode === 'run', o.mode === 'lift', false); }
      addBlob(r.rig.bike.root.position, -fr.h, r.state === 'alive' ? 1.1 : 2.2, 2.6);
      lod.setMatrixAt(i, ZERO);
    } else {
      T.frame(r.s, f1); bv.copy(f1.pos).addScaledVector(f1.right, r.x); if (r.state !== 'alive') bv.y += 0.08;
      be.set(0, -f1.h + yaw, r.lean, 'YXZ'); bq.setFromEuler(be); bm.compose(bv, bq, bs.set(1, 1, 1)); lod.setMatrixAt(i, bm);
      if (Math.abs(r.s - p.s) < 160) addBlob(bv, -f1.h, 1.1, 2.6);
    }
  }
  lod.instanceMatrix.needsUpdate = true;
  const night = world.night; ambNearG = 1e9;
  for (let i = 0; i < NC; i++) {
    const c = cars[i];
    T.frame(c.s, f1);
    c.grp.position.copy(f1.pos).addScaledVector(f1.right, c.x);
    c.grp.rotation.y = -f1.h + (c.dir < 0 ? Math.PI : 0) + (c.yawX || 0);
    if (c.amb && c.on) { const ph = Math.floor(performance.now() / 140) % 4, px = c.grp.position.x, pz = c.grp.position.z, y = (c.top || 2.4) + 0.25, k = night ? 1 : 1.6;
      if (ph < 2) glow(px + f1.right.x * 0.55, y, pz + f1.right.z * 0.55, 2.6 * k, 0.1, 0.1); else glow(px - f1.right.x * 0.55, y, pz - f1.right.z * 0.55, 0.15, 0.3, 2.8 * k);
      if (ph % 2 === 0) { const L = c.halfLen * c.dir; glow(px + f1.fwd.x * L, 1.0, pz + f1.fwd.z * L, 1.6 * k, 1.6 * k, 1.8 * k); }
      const dA = Math.abs(T.OPEN ? c.s - player.s : T.wrap(c.s - player.s)); if (dA < ambNearG) ambNearG = dA; }
    if (c.braking || c.blink) for (const sd of [-0.62, 0.62]) {
      const fx = c.grp.position.x + f1.right.x * sd, fz = c.grp.position.z + f1.right.z * sd, L = c.halfLen * c.dir;
      if (c.braking) glow(fx - f1.fwd.x * L, 0.9, fz - f1.fwd.z * L, 1.5, 0.06, 0.04);
      if (c.blink && sd * c.blink > 0 && Math.floor(performance.now() / 320) % 2) { glow(fx - f1.fwd.x * L, 0.95, fz - f1.fwd.z * L, 1.6, 0.9, 0.05); glow(fx + f1.fwd.x * L, 0.8, fz + f1.fwd.z * L, 1.6, 0.9, 0.05); }
    }
    addBlob(c.grp.position, -f1.h, c.halfW * 2 + 0.9, c.halfLen * 2 + 1.0);
    if (night) for (const sd of [-0.62, 0.62]) {
      const fx = c.grp.position.x + f1.right.x * sd, fz = c.grp.position.z + f1.right.z * sd, L = c.halfLen * c.dir;
      glow(fx + f1.fwd.x * L, 0.75, fz + f1.fwd.z * L, 0.55, 0.52, 0.42); glow(fx - f1.fwd.x * L, 0.85, fz - f1.fwd.z * L, 0.6, 0.04, 0.03);
    }
  }
  { const pm = ((player.s % T.LENGTH) + T.LENGTH) % T.LENGTH;
    for (const cr of world.crosses) { const d = T.wrap(cr.s - pm); if (d < -30 || d > 260) continue; const red = redLight(cr); for (const sg of [1, -1]) { T.frame(cr.s - sg * 6.45, f1); glow(f1.pos.x + f1.right.x * sg * (RH + 0.55), red ? 4.4 : 3.8, f1.pos.z + f1.right.z * sg * (RH + 0.55), red ? 2.2 : 0.1, red ? 0.1 : 1.8, red ? 0.08 : 0.4); } } }
  for (const q of movers) if (q.on) { T.frame(q.s, f1); q.mesh.position.copy(f1.pos).addScaledVector(f1.right, q.x); q.mesh.rotation.set(0, -f1.h + (q.dir < 0 ? Math.PI : 0), q.lean, 'YXZ'); if (q.down > 0) q.mesh.position.y += 0.12; addBlob(q.mesh.position, -f1.h, 0.9, 2.0); if (night && !q.down) glow(q.mesh.position.x - f1.fwd.x * 0.8 * q.dir, 0.65, q.mesh.position.z - f1.fwd.z * 0.8 * q.dir, 0.5, 0.03, 0.02); }
  for (const q of cows) if (q.on) { T.frame(q.s, f1); q.o.grp.position.copy(f1.pos).addScaledVector(f1.right, q.x); q.o.grp.position.y = f1.pos.y + (q.hop || 0); q.o.grp.rotation.y = -f1.h + (q.yaw || 0); addBlob(q.o.grp.position, -f1.h, 1.5, 2.2); }
  renderBackup();
  if (!cop.on) copPool.visible = false;
  if (cop.on) {
    T.frame(cop.s, f1); const g = cop.o;
    g.grp.position.copy(f1.pos).addScaledVector(f1.right, cop.x); g.grp.rotation.y = -f1.h + cop.yaw;
    const ph = Math.floor(performance.now() / 140) % 2, live = cop.state !== 'spin' || cop.t < 2;
    g.red.material.emissiveIntensity = live && ph ? 6 : 0; g.blue.material.emissiveIntensity = live && !ph ? 6 : 0;
    copPool.visible = live; copPool.position.copy(g.grp.position); copPool.position.y = g.grp.position.y + 0.03; copPool.material.color.setHex(ph ? 0xff2020 : 0x2a50ff); copPool.material.opacity = night ? 0.75 : 0.4;
    if (live) { const o = ph ? -0.34 : 0.34; glow(g.grp.position.x + f1.right.x * o, g.top + 0.1, g.grp.position.z + f1.right.z * o, ph ? 3 : 0.3, 0.2, ph ? 0.2 : 3); }
    addBlob(g.grp.position, -f1.h, g.halfW * 2 + 0.9, g.halfLen * 2 + 1);
  }
  for (const q of peds) if (q.on) {
    T.frame(q.s, f1); const o = q.o;
    o.grp.position.copy(f1.pos).addScaledVector(f1.right, q.x); o.grp.position.y = f1.pos.y + (Math.abs(q.x) > RH ? T.CURB_H : 0);
    o.grp.rotation.y = q.jog && !q.crossing ? -f1.h + (q.js > 0 ? 0 : Math.PI) : -f1.h + (q.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    { const dn = q.fall > 0 ? Math.min(1, (4.5 - q.fall) * 4, q.fall * 2.5) : 0; o.grp.rotation.x = -1.45 * dn; o.grp.position.y += 0.22 * dn; }
    if (q.man) q.man.mixer.update(q.stun > 0 ? 0 : frameDt * (q.run ? q.v / 3.6 : q.v / 1.5));
    const sw = q.stun > 0 ? 0 : Math.sin(q.ph) * 0.6; o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw; o.body.rotation.x = q.stun > 0 ? -0.25 : 0.04;
    addBlob(o.grp.position, 0, 0.8, 0.8);
  }
  for (const q of dogs) if (q.on) {
    T.frame(q.s, f1); const o = q.o;
    o.grp.position.copy(f1.pos).addScaledVector(f1.right, q.x); o.grp.position.y = f1.pos.y + (Math.abs(q.x) > RH ? T.CURB_H : 0) + Math.abs(Math.sin(q.ph)) * 0.06;
    o.grp.rotation.y = q.jog && !q.crossing ? -f1.h + (q.js > 0 ? 0 : Math.PI) : -f1.h + (q.dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    { const dn = q.fall > 0 ? Math.min(1, (4.5 - q.fall) * 4, q.fall * 2.5) : 0; o.grp.rotation.x = -1.45 * dn; o.grp.position.y += 0.22 * dn; }
    const sw = Math.sin(q.ph) * 0.7; o.legs[0].rotation.x = sw; o.legs[1].rotation.x = -sw;
    addBlob(o.grp.position, 0, 0.6, 0.9);
  }
  const amber = Math.floor(performance.now() / 320) % 2;
  for (const z of world.zones) if (amber) glow(z.beacon.x, z.beacon.y, z.beacon.z, 3, 1.6, 0.1, true);
  for (let i = blobI; i < NBLOB; i++) blobs.setMatrixAt(i, ZERO);
  blobs.instanceMatrix.needsUpdate = true;
  for (let i = gI; i < NG; i++) { gCol[i * 3] = gCol[i * 3 + 1] = gCol[i * 3 + 2] = 0; }
  gGeo.attributes.position.needsUpdate = true; gGeo.attributes.color.needsUpdate = true;
  updateSparks(dt);
  T.frame(p.s + 22, f2);
  world.follow(camera.position, f2.pos);
  world.tick(wxDt); if (world.night !== hlOn) { hlOn = world.night; if (hlOn) scene.add(headlight, headlight.target); else scene.remove(headlight, headlight.target); }
  weather.update(wxDt, camera.position, f2.right); SNOW.value = weather.state.cover; CROWD.value = performance.now() * 0.001; if (weather.state.planeSnd) { weather.state.planeSnd = false; if (state === 'play') { audio.burst(7, 420, 90, 0.5, 'lowpass', 0.7); audio.burst(5, 1600, 500, 0.12, 'bandpass', 2); } } wxDt = DEBUG ? 0.016 : 0;
  renderer.toneMappingExposure = world.theme.exposure * (1 + weather.state.dark * 0.1) + weather.state.flash * (world.night ? 0.25 : 0.5);
  if (bloom) { bloom.strength = world.night ? 0.1 : 0.14; bloom.threshold = world.night ? 1.25 : 1.12; }
  glows.material.size = world.night ? 0.8 : 1.15;
}

/* ================= loop ================= */
let last = performance.now(), fpsAcc = 0, fpsN = 0, fps = 0;
function step(real) {
  let dt = real;
  if (state === 'paused') dt = 0;
  if (hitstop > 0) { hitstop -= real; dt *= 0.06; }
  frameDt = dt;
  if (state === 'menu') {
    player.v = 13; player.s += player.v * dt; player.x = damp(player.x, 3.4, 2, dt); if (cheat.freeze) dt = 0;
    for (let i = 0; i < nR; i++) { const r = rivals[i]; r.v = damp(r.v, 13.5, 1, dt); r.s += r.v * dt; if (r.s - player.s > 70) r.s -= 85; }
    updateCars(dt);
  } else if (state === 'countdown') {
    countT += dt;
    if (countT > 0.85) { countT = 0; countN--; if (countN > 0) { showCount(String(countN)); audio.beep(false); } else { showCount('ĐI!'); audio.beep(true); setState('play'); } }
    updateCars(cheat.freeze ? 0 : dt);
  } else if (state === 'play') {
    raceTime += dt; ghRecord(dt);
    if (player.mode === 'ride') updatePlayer(dt); else { updateOffBike(dt); hitQueued = kickQueued = false; }
    const fd = cheat.freeze ? 0 : dt; // MADUNGYEN: everything on the road except the racers holds still
    updateEnv(dt); trafficTick(dt); updateGhost(dt); updateDebris(); updateBackup(fd);
    { const w = player.mode === 'ride' && player.wrong, el = $('wrong'); if (el.hidden === w) { el.hidden = !w; $('mini').classList.toggle('bad', w); } if (w) $('wrongTip').textContent = alleyAt(player.s, player.x) && Math.abs(player.x) > HALF + 3 ? 'RA KHỎI HẺM · VỀ LẠI ĐƯỜNG ĐUA' : 'QUAY ĐẦU LẠI · GIẢM TỐC RỒI BẺ LÁI'; }
    { const p = player, d = T.OPEN ? world.finishS - p.s : T.wrap(world.finishS - p.s), near = d < 70 && d > -25; if (near && !p.cheerOn && p.v > 8) { for (let i = 0; i < 5; i++) audio.tone(900 + Math.random() * 700, 1300 + Math.random() * 600, 0.35, 0.05, 'sine', 0.2 + i * 0.28); } p.cheerOn = near; }
    if (state === 'play' && map.mode === 'tour') updateTour(dt);
    if (state === 'play') updateRivals(dt);
    if (state === 'play') updateCars(fd);
    if (state === 'play') updateCop(fd);
    if (state === 'play') updateCrossers(fd); updateMovers(fd);
    if (state === 'play') updateHazards();
  } else if (state === 'end') {
    player.v = damp(player.v, 0, 1.2, dt); player.s += player.v * dt; player.xv = damp(player.xv, 0, 4, dt); player.x = clamp(player.x + player.xv * dt, -HALF, HALF);
    player.lean = damp(player.lean, 0, 4, dt);
    updateRivals(dt); updateCars(dt); updateCop(dt); updateCrossers(dt); updateMovers(dt);
  }
  if (world && state !== 'menu') updateFireworks(dt);
  if (bannerT > 0) { bannerT -= real; if (bannerT <= 0) ui.banner.className = ''; }
  updateCamera(real, false);
  present(dt);
}
function draw() {
  if (state !== 'menu') hud();
  pvTick();
  if (composer) composer.render(); else renderer.render(scene, camera);
}
let manual = false, frozen = false;
let wxDt = 0, slowT = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const real = Math.min(0.05, (now - last) / 1000); last = now; wxDt = state === "paused" ? 0 : real;
  if (!world) return;
  if ((fpsN & 31) === 0) $('audHint').hidden = !audio.tried || audio.ok || audio.muted;
  if (!DEBUG) fpsN++;
  if (frozen) { draw(); return; }
  if (manual) return;
  step(real); perfTick(real);
  audio.rainAmt = weather.state.rain; audio.windAmt = weather.state.wind;
  // HD falls back by itself on devices that cannot hold a playable frame rate
  if (HD && TOUCH && state === 'play' && !DEBUG) { slowT = real > 0.042 ? slowT + real : Math.max(0, slowT - real * 2); if (slowT > 4 && DPR > 1.25) { slowT = 0; DPR = Math.max(1.25, DPR - 0.5); renderer.setPixelRatio(DPR); if (composer) composer.setPixelRatio(DPR); resize(); if (DPR <= 1.25) { save.gfx = 'std'; persist(); } banner('GIẢM ĐỘ PHÂN GIẢI CHO MƯỢT', '', 1.4); } }
  audio.engine(player.v / VMAX, state === 'play' || state === 'countdown', player.boost && state === 'play');
  audio.mode = state === 'play' || state === 'countdown' ? 'race' : 'menu';
  audio.amb(ambNearG < 240 && state === 'play', clamp(1 - ambNearG / 240, 0.08, 1));
  audio.siren(cop.on && (cop.state === 'chase' || cop.state === 'oncoming' || cop.state === 'uturn') && (state === 'play'), clamp(1 - Math.abs(player.s - cop.s) / 120, 0.15, 1));
  draw();
  if (DEBUG) {
    fpsAcc += real; fpsN++;
    if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; const i = renderer.info; $('dbg').hidden = false; $('dbg').textContent = `fps ${fps.toFixed(0)}  calls ${i.render.calls}  tris ${i.render.triangles}\ngeo ${i.memory.geometries}  tex ${i.memory.textures}  bld ${world.buildingCount}`; }
  }
}
renderer.info.autoReset = !USE_POST;
if (USE_POST) { const r0 = composer.render.bind(composer); composer.render = () => { renderer.info.reset(); r0(); }; }

/* ================= garage menu + shop ================= */
const THEME_VN = { dawn: 'Sáng sớm', noon: 'Ban ngày', sunset: 'Hoàng hôn', overcast: 'U ám', night: 'Ban đêm', neon: 'Đêm neon', canyon: 'Hoàng hôn' };
const mapLen = (m) => { let L = 0; const n = m.V.length; for (let i = 0; i < n; i++) { const a = m.V[i], b = m.V[(i + 1) % n]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return Math.round(L - n * 2 * m.R + n * Math.PI * m.R / 2); };
// Outline of every circuit as it is really driven (S-curves included), measured once.
const SHAPES = {};
function shapes() {
  if (SHAPES.done) return; SHAPES.done = true;
  for (const m of MAPS) { T.setTrack(m.V, m.R, 30, m.wig); const pts = []; for (let i = 0; i < T.N; i += 6) pts.push([T.PX[i], T.PZ[i]]); SHAPES[m.id] = { pts, len: T.LENGTH, b: { ...T.BOUNDS } }; }
  trackOf(map);
}
function mapSvg(m) {
  shapes(); const { pts: P0, b } = SHAPES[m.id];
  const k = Math.min(140 / (b.x1 - b.x0), 50 / (b.z1 - b.z0)), ox = 79 - b.cx * k, oz = 31 - b.cz * k;
  const pts = P0.map((p) => (p[0] * k + ox).toFixed(1) + ',' + (p[1] * k + oz).toFixed(1)).join(' ');
  return `<svg viewBox="0 0 158 62"><polygon points="${pts}" fill="none" stroke="#f4f1e8" stroke-width="4.4" stroke-linejoin="round"/><polygon points="${pts}" fill="none" stroke="#3a3b40" stroke-width="2" stroke-linejoin="round"/><circle cx="${(P0[0][0] * k + ox).toFixed(1)}" cy="${(P0[0][1] * k + oz).toFixed(1)}" r="3.5" fill="#f2c230"/></svg>`;
}
let loadTimer = 0;
function selectMap(id, scroll) {
  save.map = id; persist(); setTimeout(() => syncLaps(), 0);
  document.querySelectorAll('.map').forEach((n) => { const on = n.dataset.id === id; n.classList.toggle('sel', on); n.setAttribute('aria-pressed', on); if (on && scroll) n.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); });
  clearTimeout(loadTimer); try { renderMenu(); } catch (e) { /* menu not built yet */ }
}
function renderMenu() {
  $('mCoins').textContent = save.coins; $('sCoins').textContent = save.coins;
  $('racers').value = save.racers; $('racersVal').textContent = save.racers;
  const box = $('maps');
  const card = (m) => `<button class="map" data-id="${m.id}"><h3>${m.name}</h3>${mapSvg(m)}<div class="pips">${[1, 2, 3, 4, 5].map((d) => `<i class="${d <= m.diff ? 'on' + (m.diff >= 4 ? ' hot' : '') : ''}"></i>`).join('')}</div><div class="meta"><span>${(mapLen(m) * m.laps / 1000).toFixed(0)} km · ${m.laps} vòng</span><span>${THEME_VN[m.theme]}</span></div><div class="best"></div></button>`;
  if (!box.children.length) {
    /* every map, grouped: the five ranks of the career first, then the special maps that are always open */
    const career = MAPS.filter((m) => !m.open), special = MAPS.filter((m) => m.open), groups = [];
    for (let i = 0; i < career.length; i += 4) groups.push(['HẠNG ' + (i / 4 + 1), career.slice(i, i + 4)]);
    if (special.length) groups.push(['ĐẶC BIỆT · LUÔN MỞ', special]);
    box.innerHTML = groups.map(([ttl, list]) => `<h4 class="sec">${ttl}</h4>` + list.map(card).join('')).join('');
    box.addEventListener('click', (ev) => { const b = ev.target.closest('.map'); if (!b) return; selectMap(b.dataset.id, false); if (!b.classList.contains('locked')) $('ovMaps').hidden = true; });
    $('mapCur').addEventListener('click', openMaps); $('mapAll').addEventListener('click', openMaps); $('mapsClose').addEventListener('click', () => { $('ovMaps').hidden = true; });
  }
  const tierOf = (m, mi, lk) => (m.open ? 'ĐẶC BIỆT' : 'HẠNG ' + ((mi / 4 | 0) + 1) + (mi % 4 === 3 ? ' · TRÙM' : '')) + (lk ? ' · KHÓA' : '');
  const dress = (n) => { const m = MAPS.find((q) => q.id === n.dataset.id), mi = MAPS.indexOf(m), lk = !unlocked(mi), b = save.best[m.id]; n.classList.toggle('locked', lk); n.dataset.tier = tierOf(m, mi, lk); n.querySelector('.best').textContent = b ? 'Tốt nhất: hạng ' + b : m.sub; n.classList.toggle('sel', m.id === save.map); };
  box.querySelectorAll('.map').forEach(dress);
  { const m = MAPS.find((q) => q.id === save.map) || MAPS[0], cur = $('mapCur'); cur.innerHTML = card(m); const n = cur.firstChild; n.classList.add('cur'); n.tabIndex = -1; dress(n); n.classList.remove('sel'); $('mapAll').textContent = tr('TẤT CẢ MAP') + ' · ' + MAPS.length; }
}
function openMaps() { $('ovMaps').hidden = false; const sel = document.querySelector('#maps .map.sel'); if (sel) sel.scrollIntoView({ block: 'center' }); }
const ICON = {
  fist: '<path d="M10 20c0-3 2-5 5-5 1 0 2 .4 3 1 .6-2 2.400-3.500 4.600-3.500 2 0 3.500.9 4.400 2.400.9-1 2.200-1.700 3.700-1.700 2.900 0 4.900 2.200 4.900 5v.7c.7-.4 1.500-.7 2.400-.7 2.900 0 5.300 2.200 5.300 5.500v7.300C43.300 38.200 37.800 43 30 43h-6.600C15 43 10 38 10 31z" fill="#f4f1e8"/>',
  bat: '<path d="M8 40l4 4 24-26c3-3 5-8 3-10s-7 0-10 3z" fill="#c9995a"/><circle cx="9" cy="43" r="3.500" fill="#3a2a1a"/>',
  chain: '<g fill="none" stroke="#b9c0c6" stroke-width="3.500"><ellipse cx="12" cy="38" rx="6" ry="4" transform="rotate(-45 12 38)"/><ellipse cx="20" cy="30" rx="6" ry="4" transform="rotate(-45 20 30)"/><ellipse cx="28" cy="22" rx="6" ry="4" transform="rotate(-45 28 22)"/><ellipse cx="36" cy="14" rx="6" ry="4" transform="rotate(-45 36 14)"/></g>',
  baton: '<path d="M9 41l5 5 22-22-5-5z" fill="#26262a"/><path d="M31 19l5 5 6-6-5-5z" fill="#66ccff"/><path d="M40 8l2 5 5 1-4 3 1 5-4-3" fill="none" stroke="#ffe680" stroke-width="2"/>',
  cc: '<rect x="14" y="8" width="24" height="26" rx="3" fill="#8f979e" stroke="#f4f1e8" stroke-width="2.5"/><path d="M14 15h24M14 21h24M14 27h24" stroke="#f4f1e8" stroke-width="2"/><rect x="20" y="34" width="12" height="10" fill="#F5B700"/>',
  armor: '<path d="M26 5l17 6v13c0 11-7 19-17 23C16 43 9 35 9 24V11z" fill="#8f979e" stroke="#f4f1e8" stroke-width="2.500"/><path d="M26 13v26" stroke="#f4f1e8" stroke-width="2.500"/>',
  tires: '<circle cx="26" cy="26" r="18" fill="#1c1c1f" stroke="#f4f1e8" stroke-width="2.5"/><circle cx="26" cy="26" r="8" fill="#8f979e"/><path d="M26 8v8M26 36v8M8 26h8M36 26h8" stroke="#f4f1e8" stroke-width="3"/>',
  nitro: '<rect x="17" y="14" width="18" height="32" rx="7" fill="#2a6cff" stroke="#f4f1e8" stroke-width="2.5"/><rect x="22" y="6" width="8" height="8" fill="#b9c0c6"/><path d="M26 22l-5 9h4l-2 8 7-11h-4z" fill="#ffe680"/>',
  engine: '<circle cx="26" cy="27" r="17" fill="none" stroke="#f4f1e8" stroke-width="4"/><path d="M26 27l10-10" stroke="#d2281f" stroke-width="4" stroke-linecap="round"/><circle cx="26" cy="27" r="3.500" fill="#f4f1e8"/>',
};
const GEARS = [0, 0.17, 0.33, 0.5, 0.68, 0.86, 1.4];
function gearOf(pct) { let g = 0; while (g < 5 && pct > GEARS[g + 1]) g++; const fr = clamp((pct - GEARS[g]) / (GEARS[g + 1] - GEARS[g]), 0, 1); return { g, rpm: g === 0 ? 0.2 + 0.8 * fr : 0.5 + 0.5 * fr }; }
const dashCtx = $('dash').getContext('2d');
// Six speedometer faces drawn on a canvas, shared by the HUD and the shop previews.
function drawDash(c, W, H, style, d) {
  c.clearRect(0, 0, W, H); c.save(); c.scale(W / 380, H / 220); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineCap = 'butt';
  const F = '"Barlow Condensed","Arial Narrow",Arial,sans-serif', v = String(d.kmh), rpm = clamp(d.rpm, 0, 1), red = rpm > 0.9, gear = d.gear ? String(d.gear) : 'N';
  const panel = (col) => { c.fillStyle = col; c.beginPath(); c.roundRect(8, 8, 364, 204, 18); c.fill(); };
  if (style === 'analog') {
    c.fillStyle = 'rgba(16,17,20,.82)'; c.beginPath(); c.arc(190, 196, 176, Math.PI, 0); c.closePath(); c.fill(); c.strokeStyle = '#F8F9FA'; c.lineWidth = 3; c.beginPath(); c.arc(190, 196, 168, Math.PI, 0); c.stroke();
    for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI, x = Math.cos(a), y = Math.sin(a), big = i % 2 === 0; c.strokeStyle = i >= 10 ? '#E63946' : '#F8F9FA'; c.lineWidth = big ? 5 : 2; c.beginPath(); c.moveTo(190 + x * 164, 196 + y * 164); c.lineTo(190 + x * (big ? 140 : 150), 196 + y * (big ? 140 : 150)); c.stroke(); if (big) { c.fillStyle = '#F8F9FA'; c.font = '700 20px ' + F; c.fillText(String(Math.round(d.max * i / 12 / 10) * 10), 190 + x * 118, 204 + y * 118); } }
    const a = Math.PI + clamp(d.kmh / d.max, 0, 1) * Math.PI; c.strokeStyle = '#E63946'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(190 - Math.cos(a) * 18, 196 - Math.sin(a) * 18); c.lineTo(190 + Math.cos(a) * 150, 196 + Math.sin(a) * 150); c.stroke(); c.fillStyle = '#1c1c1f'; c.beginPath(); c.arc(190, 196, 16, 0, 7); c.fill();
    c.fillStyle = '#F8F9FA'; c.font = '800 44px ' + F; c.fillText(v, 190, 150); c.font = '700 15px ' + F; c.fillStyle = '#B0B5BD'; c.fillText(tr('KM/H · SỐ') + ' ' + gear, 190, 170);
  } else if (style === 'lcd') {
    panel('#2a2416'); c.strokeStyle = '#6b5a2a'; c.lineWidth = 3; c.beginPath(); c.roundRect(8, 8, 364, 204, 18); c.stroke();
    c.font = '800 118px ui-monospace,Menlo,Consolas,monospace'; c.textAlign = 'right'; c.fillStyle = 'rgba(255,176,32,.1)'; c.fillText('888', 300, 150); c.fillStyle = red ? '#ff5a2a' : '#ffb020'; c.shadowColor = '#ffb020'; c.shadowBlur = 14; c.fillText(v, 300, 150); c.shadowBlur = 0;
    c.textAlign = 'left'; c.font = '800 22px ui-monospace,Menlo,monospace'; c.fillStyle = '#ffb020'; c.fillText('KM/H', 304, 148); c.font = '800 44px ui-monospace,Menlo,monospace'; c.fillText(gear, 314, 100);
    for (let i = 0; i < 24; i++) { c.fillStyle = i / 24 < rpm ? (i >= 20 ? '#ff5a2a' : '#ffb020') : 'rgba(255,176,32,.13)'; c.fillRect(28 + i * 13.6, 172, 10, 22); }
  } else if (style === 'neon') {
    const arc = (r, k, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.shadowColor = col; c.shadowBlur = 18; c.beginPath(); c.arc(190, 190, r, Math.PI * 0.95, Math.PI * (0.95 + 1.1 * k)); c.stroke(); c.shadowBlur = 0; };
    c.fillStyle = 'rgba(8,10,20,.7)'; c.beginPath(); c.arc(190, 190, 178, Math.PI * 0.93, Math.PI * 2.07); c.closePath(); c.fill();
    arc(160, 1, 'rgba(60,220,255,.16)', 10); arc(160, clamp(d.kmh / d.max, 0, 1), d.boost ? '#ff3df0' : '#3cdcff', 10); arc(138, 1, 'rgba(255,61,240,.14)', 5); arc(138, rpm, red ? '#ff4040' : '#ff3df0', 5);
    c.fillStyle = '#eaffff'; c.shadowColor = '#3cdcff'; c.shadowBlur = 16; c.font = 'italic 800 96px ' + F; c.fillText(v, 190, 178); c.shadowBlur = 0; c.font = '700 17px ' + F; c.fillStyle = '#3cdcff'; c.fillText('KM/H', 190, 200); c.fillStyle = '#ff3df0'; c.font = '800 34px ' + F; c.fillText(gear, 318, 196);
  } else if (style === 'carbon') {
    panel('rgba(14,14,16,.86)'); c.save(); c.beginPath(); c.roundRect(8, 8, 364, 204, 18); c.clip(); c.strokeStyle = 'rgba(255,255,255,.035)'; c.lineWidth = 3; for (let i = -220; i < 380; i += 9) { c.beginPath(); c.moveTo(i, 212); c.lineTo(i + 204, 8); c.stroke(); } c.restore();
    const ring = (cx, k, col) => { c.lineWidth = 12; c.strokeStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.arc(cx, 120, 62, Math.PI * 0.75, Math.PI * 2.25); c.stroke(); c.strokeStyle = col; c.beginPath(); c.arc(cx, 120, 62, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * k)); c.stroke(); };
    ring(104, clamp(d.kmh / d.max, 0, 1), '#F8F9FA'); ring(276, rpm, red ? '#E63946' : '#F5B800');
    c.fillStyle = '#F8F9FA'; c.font = 'italic 800 56px ' + F; c.fillText(v, 104, 138); c.font = '700 13px ' + F; c.fillStyle = '#B0B5BD'; c.fillText('KM/H', 104, 158); c.fillStyle = red ? '#E63946' : '#F5B800'; c.font = 'italic 800 60px ' + F; c.fillText(gear, 276, 140); c.font = '700 13px ' + F; c.fillStyle = '#B0B5BD'; c.fillText(tr('SỐ · RPM'), 276, 158);
  } else if (style === 'mini') {
    c.fillStyle = '#F8F9FA'; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 8; c.font = 'italic 800 120px ' + F; c.textAlign = 'right'; c.fillText(v, 300, 150); c.textAlign = 'left'; c.font = '800 24px ' + F; c.fillText('KM/H', 306, 150); c.font = '800 46px ' + F; c.fillStyle = '#F5B800'; c.fillText(gear, 308, 104); c.shadowBlur = 0;
    c.fillStyle = 'rgba(244,241,232,.25)'; c.fillRect(40, 172, 300, 6); c.fillStyle = red ? '#E63946' : '#F8F9FA'; c.fillRect(40, 172, 300 * rpm, 6);
  } else { // gp: racing dash with a rev bar, shift lights and a big gear digit
    panel('rgba(13,14,17,.88)'); c.strokeStyle = '#3a3b40'; c.lineWidth = 2; c.beginPath(); c.roundRect(8, 8, 364, 204, 18); c.stroke();
    const N = 28; for (let i = 0; i < N; i++) { const k = i / N, on = k < rpm; c.fillStyle = on ? (k > 0.86 ? '#E63946' : k > 0.68 ? '#F5B800' : '#28A745') : 'rgba(255,255,255,.09)'; const h = 16 + k * 26; c.fillRect(26 + i * 11.8, 70 - h, 8.6, h); }
    for (let i = 0; i < 5; i++) { const on = rpm > 0.78 + i * 0.045; c.fillStyle = on ? (i < 2 ? '#28A745' : i < 4 ? '#F5B800' : '#E63946') : '#2a2b30'; if (red && on && Math.floor(performance.now() / 70) % 2) c.fillStyle = '#fff'; c.beginPath(); c.arc(150 + i * 20, 22, 6, 0, 7); c.fill(); }
    c.fillStyle = '#1d1e22'; c.beginPath(); c.roundRect(24, 84, 92, 112, 10); c.fill(); c.fillStyle = red ? '#E63946' : '#F5B800'; c.font = 'italic 800 96px ' + F; c.fillText(gear, 68, 174); c.fillStyle = '#8f8b82'; c.font = '700 12px ' + F; c.fillText(tr('SỐ'), 68, 190);
    c.fillStyle = d.boost ? '#7cc8ff' : '#F8F9FA'; c.font = 'italic 800 112px ' + F; c.textAlign = 'right'; c.fillText(v, 318, 178); c.textAlign = 'left'; c.font = '800 20px ' + F; c.fillStyle = '#B0B5BD'; c.fillText('KM/H', 322, 176); c.font = '700 13px ' + F; c.fillText('x1000', 322, 60); c.fillStyle = '#F8F9FA'; c.font = '800 22px ' + F; c.fillText((1.5 + rpm * 12).toFixed(1), 322, 44);
  }
  c.restore();
}
let shopTab = 'bike';
/* pictures of the bikes and riders for the shop and inventory cards: one small script of ready-made images, fetched the first time either screen opens */
const TH_BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='; let thAsked = false;
const thSrc = (k) => (self.__TH && self.__TH[k]) || TH_BLANK;
function needThumbs() { if (thAsked) return; thAsked = true; const sc = document.createElement('script'); sc.src = 'th.js?v=' + (MDLV.th || BUILD_ID); sc.onload = () => { if (!$('ovShop').hidden) renderShop(); }; document.head.appendChild(sc); }
function renderShop() {
  $('sCoins').textContent = save.coins; $('mCoins').textContent = save.coins;
  const coin = (n) => `<span class="coin"></span>${n}`, can = (n) => (save.coins < n ? 'disabled' : '');
  document.querySelectorAll('#shopTabs button').forEach((t) => t.classList.toggle('on', t.dataset.tab === shopTab));
  let h = '';
  if (shopTab === 'bike') {
    const bar = (lbl, v) => `<div class="st"><span>${lbl}</span><i><b style="width:${clamp(v, 8, 100).toFixed(0)}%"></b></i></div>`;
    h += '<h4 class="sec">KIỂU XE</h4><div class="cards">' + BIKES.map((q) => { const own = !!save.bikes[q.id] || q.price === 0, eq = save.style === q.id;
      return `<button class="card ${eq ? 'eq' : own ? 'own' : ''}" data-bike="${q.id}" ><img class="th" src="${thSrc('b_' + q.id)}" alt="" width="360" height="214"><h3>${q.name}</h3><p>${q.desc}</p>${bar('Tốc độ', 78 + q.v * 5)}${bar('Độ bền', 55 + q.hp * 1.4)}${bar('Bẻ lái', q.steer * 68)}${bar('Đường xấu', 30 + q.rough * 450)}<em>${eq ? '✓ ĐANG DÙNG' : own ? 'CHỌN' : coin(q.price)}</em></button>`; }).join('') + '</div>';
    h += '<h4 class="sec">MÀU XE</h4><div class="sws">' + `<button class="sw stk ${save.paint === 'stock' ? 'eq' : 'own'}" data-paint="stock" title="Màu gốc" aria-label="Màu gốc">${save.paint === 'stock' ? '✓' : 'GỐC'}</button>` + PAINTS.map((q) => { const own = !!save.paints[q.id], eq = save.paint === q.id; return `<button class="sw ${eq ? 'eq' : own ? 'own' : ''}" data-paint="${q.id}" title="${q.name}" aria-label="${q.name}" style="background:#${q.hex.toString(16).padStart(6, '0')}" ${!own && save.coins < q.price ? 'disabled' : ''}>${own ? (eq ? '✓' : '') : q.price}</button>`; }).join('') + '</div><p class="hint">Màu gốc giữ nguyên màu của mô hình xe. Sport R150, Sport R600 và Côn tay EX 150 luôn dùng màu gốc.</p>';
    h += '<h4 class="sec">MÀU ÁO GIÁP TAY ĐUA</h4><div class="sws">' + SUITS.map((q) => { const own = !!save.suits[q.id] || q.price === 0, eq = (save.suit || 'stock') === q.id; return `<button class="sw ${q.id === 'stock' ? 'stk ' : ''}${eq ? 'eq' : own ? 'own' : ''}" data-suit="${q.id}" title="${q.name}" aria-label="${q.name}" style="background:#${q.hex.toString(16).padStart(6, '0')}" ${!own && save.coins < q.price ? 'disabled' : ''}>${own ? (eq ? '✓' : q.id === 'stock' ? 'GỐC' : '') : q.price}</button>`; }).join('') + '</div>';
    h += '<h4 class="sec">ĐỒNG HỒ TỐC ĐỘ</h4><div class="cards">' + DASHES.map((q) => { const own = !!save.dashes[q.id] || q.price === 0, eq = save.dash === q.id; return `<button class="card dz ${eq ? 'eq' : own ? 'own' : ''}" data-dash="${q.id}" ${!own && save.coins < q.price ? 'disabled' : ''}><canvas width="304" height="176" data-prev="${q.id}"></canvas><h3>${q.name}</h3><em>${eq ? '✓ ĐANG DÙNG' : own ? 'CHỌN' : coin(q.price)}</em></button>`; }).join('') + '</div>';
  } else if (shopTab === 'char') {
    h += '<h4 class="sec">NHÂN VẬT · MUA MỘT LẦN, CHỌN LÀM TAY ĐUA CHÍNH</h4><div class="cards">' + CHARS.map((q) => { const own = !!save.chars[q.id] || q.price === 0, eq = save.char === q.id;
      return `<button class="card ${eq ? 'eq' : own ? 'own' : ''}" data-chr="${q.id}"><img class="th" src="${thSrc('c_' + q.id)}" alt="" width="360" height="214"><h3>${q.name}</h3><em>${eq ? '✓ ĐANG DÙNG' : own ? 'CHỌN' : coin(q.price)}</em></button>`; }).join('') + '</div><p class="hint">Mỗi nhân vật có vóc dáng riêng: tư thế ngồi được tính lại theo chiều dài tay chân của từng người trên từng mẫu xe.</p>';
  } else if (shopTab === 'inv') {
    h += invHtml(coin);
  } else if (shopTab === 'gear') {
    h += '<h4 class="sec">TRANG BỊ · MUA MỘT LẦN, LUÔN BẬT</h4><div class="cards two">' + GEAR.map((g) => { const own = !!save.gear[g.id]; return `<button class="card up ${own ? 'eq' : ''}" data-gear="${g.id}" ${own || save.coins < g.price ? 'disabled' : ''}><span class="gi">${g.ic}</span><h3>${g.name}</h3><p>${g.desc}</p><em>${own ? '✓ ĐÃ CÓ' : coin(g.price)}</em></button>`; }).join('') + '</div>';
    h += '<h4 class="sec">VẬT PHẨM · DÙNG HẾT LÀ MẤT (SAYAIN BẤM TAY, CÒN LẠI TỰ KÍCH HOẠT 1 CÁI MỖI CUỘC ĐUA)</h4><div class="cards two">' + SUPPLIES.map((g) => { const n = save.items[g.id] | 0; if (g.gift) return `<button class="card up ${n ? 'own' : ''}" disabled><span class="gi">${g.ic}</span><h3>${g.name} <small>×${n}</small></h3><p>${g.desc}</p><em>CHỈ NHẬN QUA SỰ KIỆN</em></button>`; return `<button class="card up ${n ? 'own' : ''}" data-item="${g.id}" ${n >= 999 || save.coins < g.price ? 'disabled' : ''}><span class="gi">${g.ic}</span><h3>${g.name} <small>×${n}</small></h3><p>${g.desc}</p><em>${n >= 999 ? 'ĐỦ 999 CÁI' : coin(g.price)}</em></button>`; }).join('') + '</div>';
  } else if (shopTab === 'up') {
    h += '<div class="cards two">' + UPGRADES.map((u) => { const lvl = save[u.id] | 0, maxed = lvl >= u.max, price = u.prices[lvl]; let pips = ''; for (let i = 0; i < u.max; i++) pips += `<i class="${i < lvl ? 'on' : ''}"></i>`;
      return `<button class="card up ${maxed ? 'eq' : lvl ? 'own' : ''}" data-up="${u.id}" ${maxed || save.coins < price ? 'disabled' : ''}><svg viewBox="0 0 52 52">${ICON[u.id]}</svg><h3>${u.name} <small>cấp ${lvl}/${u.max}</small></h3><p>${u.desc}${lvl >= 3 && !maxed ? ' (cấp 4–6 tăng bằng nửa)' : ''}</p><div class="pips">${pips}</div><em>${maxed ? 'TỐI ĐA' : coin(price)}</em></button>`; }).join('') + '</div>';
  } else {
    h += '<div class="cards two">' + WEAPONS.map((w) => { const own = !!save.owned[w.id], eq = save.equip === w.id;
      return `<button class="card up ${eq ? 'eq' : own ? 'own' : ''}" ${own ? `data-eq="${w.id}"` : `data-buy="${w.id}" ${can(w.price)}`}><svg viewBox="0 0 52 52">${ICON[w.id]}</svg><h3>${w.name}</h3><p>${w.desc}</p><p class="num2">Sát thương ${w.dmg} · tầm ${w.reach.toFixed(1)} m</p><em>${eq ? '✓ ĐANG DÙNG' : own ? 'TRANG BỊ' : coin(w.price)}</em></button>`; }).join('') + '</div>';
  }
  $('items').innerHTML = h;
  if ($('bikePrev').hidden) pv.cv = null;
  $('shopTtl').textContent = tr(shopTab === 'inv' ? 'KHO ĐỒ' : 'CỬA HÀNG'); $('shopTabs').hidden = shopTab === 'inv';
  document.querySelectorAll('#items canvas[data-prev]').forEach((cv) => drawDash(cv.getContext('2d'), 304, 176, cv.dataset.prev, { kmh: 187, rpm: 0.82, gear: 4, boost: false, max: 300 }));
}
/* 3D preview of a bike or a rider: one turntable scene drawn with the game's own renderer and copied onto whichever small canvas is showing it (the buy window, or the inventory) */
const pv = { sc: null, cam: null, hold: null, id: null, ang: 0.6, drag: null, cv: null, g: null, lookY: 0.5, dist: 4.3, last: 0, pr: 1 };
function pvItem(id) { if (!id) return null; if (id.slice(0, 2) === 'c:') { const q = CHARS.find((z) => z.id === id.slice(2)); return q ? { ch: true, q, own: !!save.chars[q.id] || q.price === 0, eq: save.char === q.id } : null; } const q = BIKES.find((z) => z.id === id); return q ? { ch: false, q, own: !!save.bikes[q.id] || q.price === 0, eq: save.style === q.id } : null; }
function pvShow() { const it = pvItem(pv.id); if (!it || !pv.sc) return; pv.hold.clear(); let o = null; const q = it.q;
  if (it.ch) { const def = RID[q.id]; if (def) { const g = makeRig(def); if (g) { for (const sd of g.sides) { _d.set(sd.sd * 0.16, -1, 0.05).normalize(); rigAim2(g, sd.sn + 'Arm', sd.sn + 'ForeArm', null, sd.dA, sd.dF, _d, _d); } g.holder.rotation.y = Math.PI; o = g.holder; } } pv.lookY = 0.95; pv.dist = 5.6; }
  else { if (GLB[q.id]) { if (glbScenes[q.id]) o = glbScenes[q.id].clone(true); } else { const b = M.makeBike(PCOL, { player: true, tint: true, style: q.id }); for (const r of b.riderParts) r.visible = false; o = b.root; o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); } pv.lookY = 0.5; pv.dist = 4.3; }
  if (o) pv.hold.add(o); pv.ready = !!o; if (pv.cv === $('pvCv')) $('pvLoad').hidden = !!o; }
function pvStart(id, cv) { pv.id = id; pv.cv = cv; if (!cv || !pvItem(id)) { pv.cv = null; return; } pv.g = cv.getContext('2d'); pv.pr = Math.min(2, window.devicePixelRatio || 1);
  if (!pv.sc) { pv.sc = new THREE.Scene(); pv.sc.background = new THREE.Color(0x26282d); pv.cam = new THREE.PerspectiveCamera(32, 1.6, 0.1, 50); pv.hold = new THREE.Group(); pv.sc.add(pv.hold);
    pv.sc.add(new THREE.HemisphereLight(0xffffff, 0x50545c, 2.2)); const d1 = new THREE.DirectionalLight(0xffffff, 3); d1.position.set(3, 5, 4); pv.sc.add(d1); const d2 = new THREE.DirectionalLight(0xbfd4ff, 1.4); d2.position.set(-4, 2, -3); pv.sc.add(d2);
    const fl = new THREE.Mesh(new THREE.CircleGeometry(1.7, 40), new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; pv.sc.add(fl); }
  if (!cv._pv) { cv._pv = true; cv.addEventListener('pointerdown', (ev) => { pv.drag = { x: ev.clientX, a: pv.ang }; try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } }); cv.addEventListener('pointermove', (ev) => { if (pv.drag) pv.ang = pv.drag.a - (ev.clientX - pv.drag.x) * 0.012; }); const up = () => { pv.drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); }
  pvShow(); const it = pvItem(id); if (it.ch) { if (!RID[it.q.id]) needRid(it.q.id, () => { if (pv.id === id) pvShow(); }); } else if (GLB[id] && !glbScenes[id]) needGlb(id, () => { if (pv.id === id) pvShow(); }); }
// called at the top of every frame, before the game draws: the preview is rendered, copied out, and the game's own picture then goes over it
function pvTick() { const cv = pv.cv; if (!cv || !pv.id || !pv.sc) return; if (!cv.isConnected || cv.offsetParent === null) return; const now = performance.now(), dt = Math.min(0.05, (now - (pv.last || now)) / 1000); pv.last = now; if (!pv.drag) pv.ang += dt * 0.6;
  const w = Math.round(cv.clientWidth * pv.pr), hh = Math.round(cv.clientHeight * pv.pr), src = renderer.domElement; if (!w || !hh || !src.width) return; if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
  pv.cam.aspect = src.width / src.height; pv.cam.updateProjectionMatrix(); pv.cam.position.set(Math.sin(pv.ang) * pv.dist, pv.lookY + 1, Math.cos(pv.ang) * pv.dist); pv.cam.lookAt(0, pv.lookY, 0);
  const rt = renderer.getRenderTarget(); renderer.setRenderTarget(null); renderer.render(pv.sc, pv.cam); renderer.setRenderTarget(rt);
  const k = Math.min(src.width / w, src.height / hh) * 0.95, sw = w * k, sh = hh * k; pv.g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2 - src.height * 0.02, sw, sh, 0, 0, w, hh); }
function pvBtn() { const it = pvItem(pv.id); if (!it) return; const q = it.q, b = $('pvBuy');
  b.disabled = it.eq || (!it.own && save.coins < q.price); b.innerHTML = it.eq ? '✓ ĐANG DÙNG' : it.own ? 'CHỌN' : save.coins < q.price ? 'CHƯA ĐỦ XU · <span class="coin"></span>' + q.price : 'MUA · <span class="coin"></span>' + q.price; }
function openPrev(id) { const it = pvItem(id); if (!it) return; $('pvName').textContent = it.q.name; $('pvDesc').textContent = it.q.desc || ''; $('bikePrev').hidden = false; pvStart(id, $('pvCv')); pvBtn(); }
function closePrev() { $('bikePrev').hidden = true; pv.cv = null; pv.id = null; if (shopTab === 'inv') renderShop(); }
{ const b = $('btnCam'); if (b) b.addEventListener('click', () => { camTog = !camTog; b.classList.toggle('on', camTog); }); }
/* Online play. With the backend configured and a player signed in, the server owns coins, items and what is equipped:
   a shop click still changes the local save at once (so the screen answers immediately), then the difference is sent as buy / sell / upgrade / equip calls;
   if the server refuses, the save is put back and the reason shown. Used consumables and the race result go up when a race ends, and the wallet is then set to what the server says.
   Progress and settings ride along as one document. Signed out, or with no backend, everything stays local exactly as before. */
const NET = (() => {
  const KIND = { bikes: 'bike', chars: 'char', owned: 'weapon', gear: 'gear', dashes: 'dash', paints: 'paint', suits: 'suit' }, UPS = ['armor', 'engine', 'cc', 'tires', 'nitro'];
  const LISTS = { bike: BIKES, char: CHARS, weapon: WEAPONS, gear: GEAR, supply: SUPPLIES, paint: PAINTS, suit: SUITS, dash: DASHES };
  const sv = (t, id) => (t === 'suit' ? 'suit_' + id : id), lc = (t, code) => (t === 'suit' ? String(code).replace(/^suit_/, '') : code);
  let cat = null, ready = false, chain = Promise.resolve(), raceEco = null, progVer = 0, progSent = '', progT = 0, msgT = 0;
  const live = () => API.on && API.signedIn && ready;
  const say = (t, bad) => { const e = $('netMsg'); e.textContent = tr(t); e.className = bad ? 'bad' : ''; e.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { e.hidden = true; }, bad ? 4200 : 2600); };
  const copy = (o) => Object.assign({}, o || {});
  const eco = () => ({ coins: save.coins | 0, bikes: copy(save.bikes), chars: copy(save.chars), owned: copy(save.owned), gear: copy(save.gear), dashes: copy(save.dashes), paints: copy(save.paints), suits: copy(save.suits), items: copy(save.items),
    up: Object.fromEntries(UPS.map((k) => [k, save[k] | 0])), eq: { bike: save.style, char: save.char, weapon: save.equip, paint: save.paint, suit: save.suit, dash: save.dash } });
  const putEco = (e) => { save.coins = e.coins; for (const k of Object.keys(KIND)) save[k] = copy(e[k]); save.items = copy(e.items); for (const k of UPS) save[k] = e.up[k]; save.style = e.eq.bike; save.char = e.eq.char; save.equip = e.eq.weapon; save.paint = e.eq.paint; save.suit = e.eq.suit; save.dash = e.eq.dash; };
  const redraw = () => { try { applyPaint(); } catch (e) { /* not built yet */ } try { renderMenu(); } catch (e) { /* menu not shown */ } try { if (!$('ovShop').hidden) renderShop(); } catch (e) { /* shop closed */ } };
  /* the server's catalogue sets the prices the shop shows */
  const useCatalog = (items) => { cat = {}; for (const it of items || []) { cat[it.item_code] = it; const L = LISTS[it.type], q = L && L.find((z) => z.id === lc(it.type, it.item_code)); if (q && it.price != null) q.price = it.price; if (it.type === 'upgrade') { const u = UPGRADES.find((z) => z.id === it.item_code); if (u && Array.isArray(it.level_prices) && it.level_prices.length) { u.prices = it.level_prices.slice(); u.max = it.max_level || u.prices.length; } } } };
  const useInventory = (inv) => {
    if (!inv) return; const e = eco(); e.coins = inv.coins | 0; for (const k of Object.keys(KIND)) e[k] = {}; e.items = {}; for (const k of UPS) e.up[k] = 0;
    e.owned.fist = true; e.paints.red = true; e.dashes.gp = true;
    for (const it of inv.items || []) { const t = it.type, id = lc(t, it.item_code); if (t === 'supply') { if (it.qty > 0) e.items[id] = it.qty | 0; } else if (t === 'upgrade') { if (UPS.includes(id)) e.up[id] = it.level | 0; } else { const k = Object.keys(KIND).find((z) => KIND[z] === t); if (k && it.qty !== 0) e[k][id] = true; } }
    const q = inv.equipped || {}; if (q.bike && BIKES.some((z) => z.id === q.bike)) e.eq.bike = q.bike; if (q.char && CHARS.some((z) => z.id === q.char)) e.eq.char = q.char; if (q.weapon && WEAPONS.some((z) => z.id === q.weapon)) e.eq.weapon = q.weapon;
    if (q.paint) e.eq.paint = q.paint; if (q.suit) e.eq.suit = lc('suit', q.suit); if (q.dash && DASHES.some((z) => z.id === q.dash)) e.eq.dash = q.dash;
    putEco(e); dropGone(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (err) { /* ignore */ } redraw();
  };
  const pull = () => api.inventory().then(useInventory);
  /* send the difference between the save before a click and the save now */
  const sync = (before, ctx) => { const after = eco(), ops = [], sells = [];
    for (const k of Object.keys(KIND)) { const t = KIND[k]; for (const id in after[k]) if (after[k][id] && !before[k][id]) ops.push(() => api.buy(sv(t, id), 1)); for (const id in before[k]) if (before[k][id] && !after[k][id]) sells.push(() => api.sell(sv(t, id), 1)); }
    const ids = new Set([...Object.keys(before.items), ...Object.keys(after.items)]), used = [];
    for (const id of ids) { const d = (after.items[id] | 0) - (before.items[id] | 0); if (d > 0) ops.push(() => api.buy(id, d)); else if (d < 0) { if (ctx === 'race') used.push({ item_code: id, qty: -d }); else sells.push(() => api.sell(id, -d)); } }
    if (used.length) ops.push(() => api.useItems(used));
    for (const k of UPS) for (let i = before.up[k]; i < after.up[k]; i++) ops.push(() => api.upgrade(k));
    const eqs = []; for (const slot of Object.keys(after.eq)) if (after.eq[slot] !== before.eq[slot]) { const code = sv(slot, after.eq[slot]); if (!cat || cat[code]) eqs.push(async () => {
      /* a free default the server has not handed out yet (stock suit, first dial): take it for nothing, then put it on */
      try { await api.equip(slot, code); } catch (e) { if (e.code === 'MOTO_INV_NOT_OWNED' && cat && cat[code] && !cat[code].price) { await api.buy(code, 1); await api.equip(slot, code); } else throw e; } }); }
    if (!ops.length && !eqs.length && !sells.length) return chain;
    chain = chain.then(async () => {
      try { let coins = null; for (const f of ops) { const d = await f(); if (d && d.coins != null) coins = d.coins; } for (const f of eqs) await f(); for (const f of sells) { const d = await f(); if (d && d.coins != null) coins = d.coins; } if (coins != null && ctx !== 'race') { save.coins = coins; persist(); redraw(); } }
      catch (e) { if (ctx !== 'race') { putEco(before); persist(); } say(e.message || 'Lỗi máy chủ.', true); try { await pull(); } catch (e2) { redraw(); } }
    });
    return chain;
  };
  /* progress and settings: one document, written a few seconds after the last change */
  const progData = () => ({ best: save.best, rec: save.rec, cups: save.cups, stats: save.stats, badges: save.badges, boss: save.boss, laps: save.laps, tourBy: save.tourBy, grudge: save.grudge, tutDone: save.tutDone,
    settings: { lang: save.lang, gfx: save.gfx, tod: save.tod, wx: save.wx, racers: save.racers, mode: save.mode, map: save.map, route: save.route, perf: save.perf, touch: save.touch } });
  const useProgress = (d) => { if (!d) return; for (const k of ['best', 'rec', 'cups', 'stats', 'badges', 'boss', 'laps', 'tourBy', 'grudge']) if (d[k] && typeof d[k] === 'object') save[k] = d[k]; if (d.tutDone) save.tutDone = true;
    const st = d.settings || {}; for (const k of ['gfx', 'tod', 'wx', 'racers', 'mode', 'map', 'route', 'perf', 'touch']) if (st[k] != null) save[k] = st[k]; save.stats = Object.assign({ ko: 0, wheelie: 0, races: 0, wins: 0, escapes: 0, km: 0 }, save.stats); if (!MAPS.some((m) => m.id === save.map)) save.map = MAPS[0].id; };
  const pushProgress = async () => { const data = progData(), txt = JSON.stringify(data); if (txt === progSent) return;
    try { const d = await api.putProgress(data, progVer); progVer = d.version; progSent = txt; }
    catch (e) { if (e.code === 'MOTO_PROGRESS_CONFLICT') { const sv2 = e.data && (e.data.version != null ? e.data : e.data.data); try { const g = sv2 && sv2.version != null ? sv2 : await api.getProgress(); progVer = g.version | 0; const d = await api.putProgress(data, progVer); progVer = d.version; progSent = txt; } catch (e2) { /* next change tries again */ } } } };
  onPersist = () => { if (!live()) return; clearTimeout(progT); progT = setTimeout(() => { chain = chain.then(pushProgress); }, 4000); };
  /* a race: note what the rider had at the start; at the end report what was used, then the result */
  const raceStart = () => { if (live() && !raceEco) raceEco = eco(); };
  const raceFlush = () => { if (!raceEco) return chain; const b = raceEco; raceEco = null; return live() ? sync(b, 'race') : chain; };
  const finish = (r) => { if (!live()) { raceEco = null; return; } raceFlush();
    chain = chain.then(async () => {
      try { let d = null; if (r.win && !map.mode) d = await api.submitResult({ map_id: map.id, laps: LAPS, racers: r.racers, rank: r.pos, time_ms: Math.max(1, Math.round(r.time * 1000)), kos: r.kos | 0, missions_done: r.missions.slice(0, 3), bike_id: save.style, build: BUILD_TAG });
        if (d) { save.coins = d.coins; const el = $('endMsn'); if (el) el.insertAdjacentHTML('beforeend', '<div class="ok"><span>' + tr('Máy chủ ghi nhận') + ': +' + (d.coins_earned | 0) + ' xu' + (d.position ? ' · #' + d.position + ' ' + tr('bảng xếp hạng') : '') + '</span><b></b></div>'); persist(); redraw(); }
        else await pull(); }
      catch (e) { if (e.code !== 'MOTO_RACE_MAP_NOT_FOUND') say(e.message || 'Không gửi được kết quả.', true); try { await pull(); } catch (e2) { /* stays as it is */ } }
    }); };
  /* the leaderboard of the selected map, on the records screen */
  const board = () => { const el = $('recLb'); if (!API.on || API.features.leaderboard === false) { el.hidden = true; return; } const m = MAPS.find((z) => z.id === save.map) || MAPS[0]; el.hidden = false;
    el.innerHTML = '<h3>' + tr('BẢNG XẾP HẠNG') + ' · ' + m.name + '</h3><p>…</p>';
    api.leaderboard(m.id, lapsOf(m), 20).then((d) => { const L = (d && d.entries) || []; el.innerHTML = '<h3>' + tr('BẢNG XẾP HẠNG') + ' · ' + m.name + (d && d.laps ? ' · ' + d.laps + ' ' + tr('vòng') : '') + '</h3>' + (L.length ? '<ol>' + L.map((q) => '<li><b>' + q.position + '</b><span>' + String(q.display_name || '').replace(/[&<>"]/g, '') + '</span><i>' + fmtT(q.time_ms / 1000) + '</i></li>').join('') + '</ol>' : '<p>' + tr('Chưa có ai lập thành tích trên map này.') + '</p>'); })
      .catch((e) => { el.innerHTML = '<h3>' + tr('BẢNG XẾP HẠNG') + '</h3><p>' + (e.code === 'NET' ? tr('Không kết nối được máy chủ.') : (e.message || '')) + '</p>'; }); };
  const openShop = () => { if (!API.on) return; api.catalog().then((d) => { useCatalog(d && d.items); if (!$('ovShop').hidden) renderShop(); }).catch(() => {}); if (live()) chain = chain.then(() => pull().catch(() => {})); };
  /* test tools: off for everyone when the server says so, except an account the server itself marks as admin (profile: role 'admin', is_admin, or can_cheat) */
  const isAdmin = () => { const u = API.signedIn && API.user; return !!(u && ((u.features && u.features.cheat === true) || u.is_admin === true || u.can_cheat === true || u.role === 'admin' || (Array.isArray(u.roles) && u.roles.includes('admin')))); };
  const noCheat = () => API.on && API.features.cheat === false && !isAdmin();
  /* connection light beside the account button: green = the server answered quickly, yellow = checking or slow, red = no answer */
  let pingMs = -1, pingAt = 0, pingBusy = false, pingRedo = false;
  const dot = (cls, tip) => { for (const id of ['netDot', 'netDotH']) { const e = $(id); e.hidden = false; e.className = cls; e.title = tip; } };
  const ping = async (loud) => { if (!API.on || pingBusy) return; pingBusy = true; if (pingMs < 0) dot('wait', tr('Đang kiểm tra kết nối…')); const t0 = performance.now();
    try { await api.ping(); pingMs = Math.round(performance.now() - t0);
      /* the browser's own timing of that request leaves out time this page spent busy drawing, so prefer it when it is there */
      try { const en = performance.getEntriesByType('resource').filter((q) => q.startTime >= t0 - 5 && /ping/.test(q.name)).pop(); if (en && en.duration > 0) pingMs = Math.round(en.duration); } catch (e2) { /* keep the plain measure */ }
      const slow = pingMs > 1200; const tip = tr(slow ? 'Kết nối chậm' : 'Đã kết nối máy chủ') + ' · ' + pingMs + ' ms'; dot(slow ? '' : 'ok', tip); if (loud) { const e = $('netMsg'); e.textContent = tip; e.className = ''; e.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => { e.hidden = true; }, 2600); }
      /* the first check runs while the game is still loading, which makes it look slow: measure again once things settle */
      if (slow && !loud && !pingRedo) { pingRedo = true; setTimeout(() => ping(false), 6000); } }
    catch (e) { pingMs = -2; const lim = e.code === 'RATE_LIMIT_EXCEEDED'; dot(lim ? '' : 'bad', tr(lim ? 'Máy chủ đang giới hạn tần suất' : 'Mất kết nối máy chủ')); if (loud) say(lim ? 'Máy chủ đang giới hạn tần suất' : 'Mất kết nối máy chủ', !lim); }
    pingAt = performance.now(); pingBusy = false; };
  if (API.on) { $('netDot').addEventListener('click', () => ping(true)); setInterval(() => { if (document.hidden) return; const racing = state === 'play' || state === 'countdown'; if (performance.now() - pingAt > (racing ? 90000 : 30000)) ping(false); }, 5000); window.addEventListener('online', () => ping(false)); window.addEventListener('offline', () => { pingMs = -2; dot('bad', tr('Mất kết nối máy chủ')); }); }
  /* Mailbox: gifts from the admin side wait here until the player takes them. The badge is the count of letters not yet taken. */
  let mails = [], mailN = 0, mailAt = 0, mailBusy = null;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const itemName = (code) => { for (const t in LISTS) { const q = LISTS[t].find((z) => sv(t, z.id) === code); if (q) return (t === 'paint' ? tr('Sơn xe') + ': ' : t === 'suit' ? tr('Áo') + ': ' : '') + tr(q.name); } const u = UPGRADES.find((z) => z.id === code); return u ? tr(u.name) : (cat && cat[code] && cat[code].name) || code; };
  const mailBadge = () => { const b = $('btnMail'); b.hidden = !(API.on && API.signedIn); const n = $('mailN'); n.hidden = !(mailN > 0); n.textContent = mailN > 99 ? '99+' : mailN; };
  const mailCheck = () => { if (!API.on || !API.signedIn) { mailN = 0; mailBadge(); return Promise.resolve(); } mailAt = performance.now(); return api.mailbox('unclaimed').then((d) => { mailN = (d && d.unclaimed) | 0; mailBadge(); }).catch(() => {}); };
  const mailDraw = (note) => { const el = $('mailBody'), day = (t) => { const d = new Date(t); return isNaN(d) ? '' : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
    const open = mails.filter((m) => !m.claimed).length; $('mailAll').hidden = open < 2;
    el.innerHTML = (note ? '<p class="note">' + esc(note) + '</p>' : '') + (mails.length ? mails.map((m) => { const gifts = []; if (m.coins > 0) gifts.push('<span class="g"><span class="coin"></span>' + (m.coins | 0).toLocaleString() + '</span>'); for (const it of m.items || []) gifts.push('<span class="g">' + esc(itemName(it.item_code)) + ((it.qty | 0) > 1 ? ' ×' + (it.qty | 0) : '') + '</span>');
      return '<div class="mail' + (m.claimed ? ' done' : '') + '"><h3>' + esc(m.title) + '</h3>' + (m.body ? '<p>' + esc(m.body) + '</p>' : '') + (gifts.length ? '<div class="gs">' + gifts.join('') + '</div>' : '') + '<div class="ft"><small>' + day(m.created_at) + (m.expires_at && !m.claimed ? ' · ' + tr('Hạn nhận') + ' ' + day(m.expires_at) : '') + '</small>' + (m.claimed ? '<span class="ib on">✓ ' + tr('ĐÃ NHẬN') + '</span>' : '<button class="ib" data-mail="' + esc(m.mail_id) + '"' + (mailBusy ? ' disabled' : '') + '>' + tr(mailBusy === m.mail_id ? 'ĐANG NHẬN…' : 'NHẬN') + '</button>') + '</div></div>'; }).join('') : '<p class="note">' + tr('Hộp thư trống.') + '</p>'); };
  const mailLoad = () => api.mailbox('all').then((d) => { mails = (d && d.mails) || []; mailN = mails.filter((m) => !m.claimed).length; mailBadge(); mailDraw(); }).catch((e) => { mails = []; mailDraw(e.code === 'NET' ? tr('Không kết nối được máy chủ.') : (e.message || tr('Lỗi máy chủ.'))); });
  const mailOpen = () => { $('ovMail').hidden = false; $('mailBody').innerHTML = '<p class="note">…</p>'; $('mailAll').hidden = true; mailLoad(); };
  /* take one letter: the server adds the coins and things, then the inventory is read again so the game shows exactly what the server holds */
  const mailTake = async (id) => { const m = mails.find((z) => z.mail_id === id); if (!m || m.claimed) return true; mailBusy = id; mailDraw();
    try { const d = await api.claimMail(id); m.claimed = true; if (d && d.coins != null) save.coins = d.coins; }
    catch (e) { if (e.code === 'MOTO_MAIL_ALREADY_CLAIMED') m.claimed = true; else { mailBusy = null; if (e.code === 'MOTO_MAIL_EXPIRED' || e.code === 'MOTO_MAIL_NOT_FOUND') mails = mails.filter((z) => z !== m); mailN = mails.filter((z) => !z.claimed).length; mailBadge(); mailDraw(e.code === 'NET' ? tr('Không kết nối được máy chủ.') : (e.message || tr('Lỗi máy chủ.'))); return false; } }
    mailBusy = null; mailN = mails.filter((z) => !z.claimed).length; mailBadge(); return true; };
  const mailDone = async () => { try { audio.coin(); } catch (e) { /* no sound yet */ } mailDraw(tr('Đã nhận quà vào kho đồ.')); if (ready) { chain = chain.then(() => pull().catch(() => {})); await chain; } else { persist(); redraw(); } };
  if (API.on) { $('btnMail').addEventListener('click', mailOpen); $('mailClose').addEventListener('click', () => { $('ovMail').hidden = true; });
    $('mailBody').addEventListener('click', async (ev) => { const b = ev.target.closest('[data-mail]'); if (!b || mailBusy) return; if (await mailTake(b.dataset.mail)) await mailDone(); });
    $('mailAll').addEventListener('click', async () => { if (mailBusy) return; let got = 0; for (const m of mails.filter((z) => !z.claimed)) { if (!(await mailTake(m.mail_id))) break; got++; } if (got) await mailDone(); });
    setInterval(() => { mailBadge(); if (document.hidden || !API.signedIn || state !== 'menu' || !$('ovMail').hidden) return; if (performance.now() - mailAt > 60000) mailCheck(); }, 3000); }
  /* start-up: settings from the server, then the signed-in player's things */
  const boot = async () => {
    if (!API.on) return;
    ping(false);
    try { const c = await api.getConfig(); const need = parseInt(String(c.min_build || '').replace(/\D/g, ''), 10), have = parseInt(BUILD_TAG.replace(/\D/g, ''), 10); if (need && have && have < need) say('Bản game này đã cũ, hãy tải lại trang để cập nhật.', true); else if (c.notice && c.notice.text) say(c.notice.text); $('authFpBtn').hidden = !(c.features && c.features.forgot_password); } catch (e) { /* offline: carry on locally */ }
    try { const d = await api.catalog(); useCatalog(d && d.items); } catch (e) { /* local prices */ }
    if (!API.signedIn) return;
    try { await api.profile(); const inv = await api.inventory(); ready = true; useInventory(inv);
      const g = await api.getProgress(); progVer = g.version | 0; if (g.data) { useProgress(g.data); progSent = JSON.stringify(progData()); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } redraw(); } else await pushProgress();
      say('Đã đồng bộ với máy chủ.'); mailCheck(); }
    catch (e) { if (e.code === 'NET') say('Không kết nối được máy chủ, đang chơi với dữ liệu trên máy.', true); }
  };
  new MutationObserver(() => { const st = document.body.dataset.state; if (st === 'countdown' || st === 'play') raceStart(); else if (st === 'menu') raceFlush(); }).observe(document.body, { attributes: true, attributeFilter: ['data-state'] });
  return { live, eco, sync, finish, board, openShop, noCheat, boot, say, get ready() { return ready; }, get chain() { return chain; } };
})();
const BUILD_TAG = 'v95';
/* Sign in / sign up. No server yet, so accounts live in this browser only: the name and a salted hash of the password, never the password itself. */
{ const accs = () => { try { return JSON.parse(localStorage.getItem('motobrawl.accounts') || '{}'); } catch (e) { return {}; } }, putAccs = (a) => { try { localStorage.setItem('motobrawl.accounts', JSON.stringify(a)); return true; } catch (e) { return false; } };
  const hash = async (txt) => { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); } catch (e) { let h = 5381; for (let i = 0; i < txt.length; i++) h = ((h << 5) + h + txt.charCodeAt(i)) | 0; return 'd' + (h >>> 0).toString(16); } };
  const M0 = $('authM'), msg = (t, ok) => { const e = $('authMsg'); e.textContent = t || ''; e.className = ok ? 'ok' : ''; }; let tab = 'in';
  const show = () => { $('authIn').hidden = !!USER; $('authOut').hidden = !USER; $('authWho').textContent = USER; document.querySelectorAll('#authTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab)); $('authP2Row').hidden = tab !== 'up'; $('authERow').hidden = !(API.on && tab === 'up'); $('authU').maxLength = API.on && tab === 'in' ? 120 : 20; $('authCp').hidden = !(API.on && API.signedIn); $('authFp').hidden = true; if (!USER) $('authF').hidden = false; $('authGo').textContent = tab === 'up' ? 'ĐĂNG KÝ' : 'ĐĂNG NHẬP'; $('authNote').textContent = API.on ? (tab === 'up' ? 'Xu và vật phẩm của tài khoản được lưu trên máy chủ.' : 'Đăng nhập bằng tên đăng nhập hoặc email.') : tab === 'up' ? 'Tài khoản mới bắt đầu từ đầu, không mang theo đồ của khách.' : 'Mỗi tài khoản có tiến trình riêng.'; msg(''); };
  /* a new account starts from nothing: only the device settings carry over, never the guest's coins, bikes or records */
  const newAcc = () => { const o = {}; for (const k of ['lang', 'gfx', 'perf', 'touch', 'tutDone']) if (save[k] != null) o[k] = save[k]; return o; };
  const setBtn = () => { const b = $('btnAcc'); b.textContent = USER ? '● ' + USER : 'ĐĂNG NHẬP'; b.classList.toggle('in', !!USER); };
  const go = (name) => { persist(); try { if (name) localStorage.setItem('motobrawl.user', name); else localStorage.removeItem('motobrawl.user'); } catch (e) { msg('Trình duyệt không cho lưu dữ liệu.'); return; } msg(name ? 'Thành công. Đang tải lại…' : 'Đã đăng xuất. Đang tải lại…', true); setTimeout(() => { try { location.reload(); } catch (e) { msg('Hãy tải lại trang để hoàn tất.', true); } }, 500); };
  $('btnAcc').addEventListener('click', () => { M0.hidden = false; show(); if (!USER) setTimeout(() => $('authU').focus(), 50); });
  $('authX').addEventListener('click', () => { M0.hidden = true; }); M0.addEventListener('click', (ev) => { if (ev.target === M0) M0.hidden = true; });
  $('authTabs').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; tab = b.dataset.t; show(); });
  $('authOutBtn').addEventListener('click', () => { if (API.on && API.signedIn) { msg('Đang đăng xuất…', true); api.logout().then(() => go('')); } else go(''); });
  /* with the backend: accounts live on the server */
  const busy = (on) => { for (const id of ['authGo', 'fpSend', 'fpGo', 'cpGo']) $(id).disabled = on; };
  const viaServer = async (u, pw) => {
    if (tab === 'up') { const em = $('authE').value.trim(); if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) { msg('Tên đăng nhập 3–20 ký tự: chữ không dấu, số, dấu _'); return; } if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { msg('Email chưa đúng.'); return; } if (pw !== $('authP2').value) { msg('Hai mật khẩu chưa khớp.'); return; } }
    else if (u.length < 3) { msg('Nhập tên đăng nhập hoặc email.'); return; }
    busy(true); msg('Đang kết nối…', true);
    try { const usr = tab === 'up' ? await api.register(u, $('authE').value.trim(), pw) : await api.login(u, pw); try { if (tab === 'up') localStorage.setItem('motobrawl.v2:u:' + usr.username, JSON.stringify(newAcc())); } catch (e) { /* starts fresh */ } go(usr.username); }
    catch (e) { msg(tr(e.message || 'Lỗi máy chủ.')); } finally { busy(false); }
  };
  $('authFpBtn').addEventListener('click', () => { $('authF').hidden = true; $('authFp').hidden = false; msg(''); });
  $('fpBack').addEventListener('click', () => { $('authFp').hidden = true; $('authF').hidden = false; msg(''); });
  $('fpSend').addEventListener('click', async () => { const em = $('fpE').value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { msg('Email chưa đúng.'); return; } busy(true); try { await api.forgotPassword(em); msg('Nếu email đã đăng ký, mã đặt lại đã được gửi.', true); } catch (e) { msg(tr(e.message || 'Lỗi máy chủ.')); } finally { busy(false); } });
  $('fpGo').addEventListener('click', async () => { const em = $('fpE').value.trim(), cd = $('fpC').value.trim(), np = $('fpP').value; if (!/^\d{6}$/.test(cd)) { msg('Mã gồm 6 chữ số.'); return; } if (np.length < 6) { msg('Mật khẩu cần ít nhất 6 ký tự.'); return; } busy(true); try { await api.resetPassword(em, cd, np); msg('Đã đặt lại mật khẩu. Hãy đăng nhập.', true); $('authFp').hidden = true; $('authF').hidden = false; } catch (e) { msg(tr(e.message || 'Lỗi máy chủ.')); } finally { busy(false); } });
  $('cpGo').addEventListener('click', async () => { const o = $('cpO').value, n2 = $('cpN').value; if (o.length < 6 || n2.length < 6) { msg('Mật khẩu cần ít nhất 6 ký tự.'); return; } busy(true); try { await api.changePassword(o, n2); $('cpO').value = ''; $('cpN').value = ''; msg('Đã đổi mật khẩu.', true); } catch (e) { msg(tr(e.message || 'Lỗi máy chủ.')); } finally { busy(false); } });
  API.onSignOut = () => { try { localStorage.removeItem('motobrawl.user'); } catch (e) { /* ignore */ } NET.say('Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.', true); };
  $('authF').addEventListener('submit', async (ev) => { ev.preventDefault(); const u = $('authU').value.trim(), pw = $('authP').value, a = accs(), key = u.toLowerCase();
    if (API.on) { if (pw.length < 6) { msg('Mật khẩu cần ít nhất 6 ký tự.'); return; } await viaServer(u, pw); return; }
    if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(u)) { msg('Tên đăng nhập 3–20 ký tự: chữ, số, dấu _ . -'); return; }
    if (pw.length < 6) { msg('Mật khẩu cần ít nhất 6 ký tự.'); return; }
    if (tab === 'up') { if (pw !== $('authP2').value) { msg('Hai mật khẩu chưa khớp.'); return; } if (a[key]) { msg('Tên này đã có người dùng trên máy này.'); return; }
      const salt = Math.random().toString(36).slice(2) + Date.now().toString(36); a[key] = { name: u, salt, h: await hash(salt + pw) }; if (!putAccs(a)) { msg('Trình duyệt không cho lưu dữ liệu.'); return; }
      try { localStorage.setItem('motobrawl.v2:u:' + u, JSON.stringify(newAcc())); } catch (e) { /* starts fresh */ } go(u); }
    else { const r = a[key]; if (!r || r.h !== await hash(r.salt + pw)) { msg('Sai tên đăng nhập hoặc mật khẩu.'); return; } go(r.name); } });
  setBtn(); NET.boot(); }
$('pvClose').addEventListener('click', closePrev); $('bikePrev').addEventListener('click', (ev) => { if (ev.target === $('bikePrev')) closePrev(); });
$('pvBuy').addEventListener('click', () => { const b4 = NET.live() ? NET.eco() : null; pvBuyClick(); if (b4) NET.sync(b4, 'shop'); });
function pvBuyClick() { const it = pvItem(pv.id); if (!it) return; const q = it.q; if (!it.own) { if (save.coins < q.price) return; save.coins -= q.price; (it.ch ? save.chars : save.bikes)[q.id] = true; audio.coin(); } if (it.ch) save.char = q.id; else save.style = q.id; applyPaint(); persist(); renderShop(); pvBtn(); }
/* Inventory: everything owned, in one place, to look at, put on, or sell back at half price */
let invSel = null, invAsk = null;
const sellOf = (n) => Math.round(n * 0.5);
let invPick = null;
/* Inventory as a wall of square tiles, one block per kind of thing. Tapping a tile picks it; what can be done with it shows in the bar pinned to the bottom. */
function invHtml(coin) {
  const hex = (q) => '#' + q.hex.toString(16).padStart(6, '0');
  const secs = [
    ['XE', BIKES.filter((q) => save.bikes[q.id] || q.price === 0).map((q) => ({ k: 'b:' + q.id, n: q.name, pic: `<img src="${thSrc('b_' + q.id)}" alt="">`, eq: save.style === q.id, use: 1, price: q.price }))],
    ['NHÂN VẬT', CHARS.filter((q) => save.chars[q.id] || q.price === 0).map((q) => ({ k: 'c:' + q.id, n: q.name, pic: `<img src="${thSrc('c_' + q.id)}" alt="">`, eq: save.char === q.id, use: 1, price: q.price }))],
    ['VŨ KHÍ', WEAPONS.filter((w) => save.owned[w.id] || w.price === 0).map((w) => ({ k: 'w:' + w.id, n: w.name, pic: `<svg viewBox="0 0 52 52">${ICON[w.id]}</svg>`, eq: save.equip === w.id, use: 1, price: w.price }))],
    ['TRANG BỊ', GEAR.filter((g) => save.gear[g.id]).map((g) => ({ k: 'g:' + g.id, n: g.name, pic: `<b class="em">${g.ic}</b>`, eq: true, price: g.price, d: g.desc }))],
    ['VẬT PHẨM', SUPPLIES.filter((g) => save.items[g.id] > 0).map((g) => ({ k: 'i:' + g.id, n: g.name, pic: `<b class="em">${g.ic}</b>`, cnt: save.items[g.id], price: g.gift ? 0 : g.price, gift: g.gift, d: g.desc }))],
    ['MÀU SƠN', PAINTS.filter((q) => save.paints[q.id] && q.price > 0).map((q) => ({ k: 'p:' + q.id, n: q.name, pic: `<i class="sw" style="background:${hex(q)}"></i>`, eq: save.paint === q.id, price: q.price }))],
    ['MÀU ÁO', SUITS.filter((q) => save.suits[q.id] && q.price > 0).map((q) => ({ k: 's:' + q.id, n: q.name, pic: `<i class="sw" style="background:${hex(q)}"></i>`, eq: save.suit === q.id, price: q.price }))],
  ];
  let h = '', cur = null;
  for (const [ttl, list] of secs) { if (!list.length) continue;
    h += `<h4 class="sec">${ttl}<small>${list.length}</small></h4><div class="inv">` + list.map((t) => { if (t.k === invPick) cur = t; return `<button class="tile${t.eq ? ' eq' : ''}${t.k === invPick ? ' sel' : ''}" data-view="${t.k}">${t.pic}${t.cnt ? `<u>×${t.cnt}</u>` : ''}${t.eq ? '<s>✓</s>' : ''}<span>${t.n}</span></button>`; }).join('') + '</div>'; }
  if (cur) h += `<div class="invBar"><span class="nm">${cur.n}${cur.cnt ? ' <small>×' + cur.cnt + '</small>' : ''}${cur.d ? '<em>' + cur.d + '</em>' : ''}</span><span class="bt">${cur.use ? (cur.eq ? '<span class="ib on">✓ ĐANG DÙNG</span>' : `<button class="ib" data-use="${cur.k}">DÙNG</button>`) : ''}${cur.price > 0 ? `<button class="ib sell" data-sell="${cur.k}">${invAsk === cur.k ? 'CHẮC CHẮN?' : 'BÁN ' + coin(sellOf(cur.price))}</button>` : `<span class="ib off">${cur.gift ? 'QUÀ SỰ KIỆN' : 'MẶC ĐỊNH'}</span>`}</span></div>`;
  else { invPick = null; h += '<p class="hint">Chạm vào một ô để dùng hoặc bán. Bán lại được một nửa giá mua. Nâng cấp không bán được.</p>'; }
  return h;
}
function invAct(b) {
  if (b.dataset.view) { invPick = invPick === b.dataset.view ? null : b.dataset.view; invAsk = null; return true; }
  if (b.dataset.use) { const [k, id] = b.dataset.use.split(':'); invAsk = null; if (k === 'b') { save.style = id; invSel = id; applyPaint(); } else if (k === 'c') { save.char = id; invSel = 'c:' + id; applyPaint(); } else if (k === 'w') save.equip = id; return true; }
  if (b.dataset.sell) { const key = b.dataset.sell; if (invAsk !== key) { invAsk = key; return true; } invAsk = null; const [k, id] = key.split(':'); let price = 0;
    if (k === 'b') { const q = BIKES.find((z) => z.id === id); if (!q || !save.bikes[id]) return true; price = q.price; delete save.bikes[id]; if (save.style === id) { save.style = 'm_moped'; applyPaint(); } }
    else if (k === 'c') { const q = CHARS.find((z) => z.id === id); if (!q || !save.chars[id]) return true; price = q.price; delete save.chars[id]; if (save.char === id) { save.char = 'marine'; applyPaint(); } }
    else if (k === 'w') { const q = WEAPONS.find((z) => z.id === id); if (!q || !save.owned[id]) return true; price = q.price; delete save.owned[id]; if (save.equip === id) save.equip = 'fist'; }
    else if (k === 'g') { const q = GEAR.find((z) => z.id === id); if (!q || !save.gear[id]) return true; price = q.price; delete save.gear[id]; }
    else if (k === 'i') { const q = SUPPLIES.find((z) => z.id === id); if (!q || !(save.items[id] > 0)) return true; price = q.price; save.items[id]--; }
    else if (k === 'p') { const q = PAINTS.find((z) => z.id === id); if (!q || !save.paints[id]) return true; price = q.price; delete save.paints[id]; if (save.paint === id) { save.paint = 'stock'; applyPaint(); } }
    else if (k === 's') { const q = SUITS.find((z) => z.id === id); if (!q || !save.suits[id]) return true; price = q.price; delete save.suits[id]; if (save.suit === id) { save.suit = 'stock'; paintPlayer(); } }
    save.coins += sellOf(price); audio.coin(); return true; }
  return false;
}
$('shopTabs').addEventListener('click', (ev) => { const t = ev.target.closest('button'); if (!t) return; shopTab = t.dataset.tab; renderShop(); $('items').scrollTop = 0; });
$('items').addEventListener('click', (ev) => { const b4 = NET.live() ? NET.eco() : null; shopClick(ev); if (b4) NET.sync(b4, 'shop'); });
function shopClick(ev) {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  if (shopTab === 'inv') { if (invAct(b)) { persist(); renderShop(); } return; }
  if (b.dataset.chr) { const q = CHARS.find((z) => z.id === b.dataset.chr); if (ev.target.closest('.pv') || (!save.chars[q.id] && q.price > 0)) { openPrev('c:' + q.id); return; } save.char = q.id; applyPaint(); persist(); renderShop(); return; }
  if (b.dataset.buy) { const w = WEAPONS.find((q) => q.id === b.dataset.buy); if (save.coins >= w.price) { save.coins -= w.price; save.owned[w.id] = true; save.equip = w.id; audio.start(); audio.coin(); } }
  else if (b.dataset.eq) save.equip = b.dataset.eq;
  else if (b.dataset.dash) { const q = DASHES.find((z) => z.id === b.dataset.dash); if (!save.dashes[q.id] && q.price) { if (save.coins < q.price) return; save.coins -= q.price; audio.coin(); } save.dashes[q.id] = true; save.dash = q.id; }
  else if (b.dataset.gear) { const g = GEAR.find((z) => z.id === b.dataset.gear); if (save.coins < g.price || save.gear[g.id]) return; save.coins -= g.price; save.gear[g.id] = true; audio.coin(); }
  else if (b.dataset.item) { const g = SUPPLIES.find((z) => z.id === b.dataset.item); if (g.gift) return; if (save.coins < g.price) return; save.coins -= g.price; save.items[g.id] = (save.items[g.id] | 0) + 1; audio.coin(); }
  else if (b.dataset.char != null) { save.char3d = b.dataset.char === '1'; applyPaint(); }
  else if (b.dataset.bike) { const q = BIKES.find((z) => z.id === b.dataset.bike); if (ev.target.closest('.pv') || (!save.bikes[q.id] && q.price > 0)) { openPrev(q.id); return; } save.style = q.id; applyPaint(); }
  else if (b.dataset.paint === 'stock') { save.paint = 'stock'; applyPaint(); }
  else if (b.dataset.suit) { const q = SUITS.find((z) => z.id === b.dataset.suit); if (!save.suits[q.id] && q.price) { if (save.coins < q.price) return; save.coins -= q.price; save.suits[q.id] = true; audio.coin(); } save.suit = q.id; paintPlayer(); }
  else if (b.dataset.paint) { const q = PAINTS.find((z) => z.id === b.dataset.paint); if (!save.paints[q.id]) { if (save.coins < q.price) return; save.coins -= q.price; save.paints[q.id] = true; audio.coin(); } save.paint = q.id; applyPaint(); }
  else if (b.dataset.up) { const u = UPGRADES.find((q) => q.id === b.dataset.up), lv = save[u.id] | 0; if (lv < u.max && save.coins >= u.prices[lv]) { save.coins -= u.prices[lv]; save[u.id] = lv + 1; audio.start(); audio.coin(); } }
  persist(); renderShop();
}
const openShop = () => { needThumbs(); if (shopTab === 'inv') shopTab = 'bike'; renderShop(); $('ovShop').hidden = false; $('items').scrollTop = 0; NET.openShop(); };
const openInv = () => { needThumbs(); shopTab = 'inv'; renderShop(); $('ovShop').hidden = false; $('items').scrollTop = 0; NET.openShop(); };
$('btnInv').addEventListener('click', openInv);
$('btnShop').addEventListener('click', openShop); $('btnShop2').addEventListener('click', openShop);
$('btnShopClose').addEventListener('click', () => { $('ovShop').hidden = true; renderMenu(); });
const setRacers = (v) => { save.racers = clamp(v | 0, 4, 30); $('racers').value = save.racers; $('racersVal').textContent = save.racers; persist(); if (state === 'menu' && world) attract(); };
$('racers').addEventListener('input', (ev) => setRacers(+ev.target.value));
$('rMinus').addEventListener('click', () => setRacers(save.racers - 1)); $('rPlus').addEventListener('click', () => setRacers(save.racers + 1));
const stepMap = (d) => { const i = MAPS.findIndex((m) => m.id === save.map); selectMap(MAPS[(i + d + MAPS.length) % MAPS.length].id, true); };
$('mapPrev').addEventListener('click', () => stepMap(-1)); $('mapNext').addEventListener('click', () => stepMap(1));
$('btnStart').addEventListener('click', () => { clearTimeout(loadTimer); const m = effMap(); if (!m.mode && save.mode !== 'cup' && !unlocked(MAPS.findIndex((q) => q.id === m.id))) { const b = $('btnStart'); b.textContent = 'CHƯA MỞ: VỀ TOP 3 MAP TRƯỚC'; setTimeout(() => { b.textContent = 'XUẤT PHÁT'; }, 1800); return; } if (m !== map || !world) loadMap(m, startRace); else startRace(); });
$('btnRetry').addEventListener('click', () => { endCere(true); if (save.mode === 'cup') { const m = effMap(); if (m !== map) { loadMap(m, startRace); return; } } startRace(); }); $('btnRestart').addEventListener('click', () => { if (audio.ctx) audio.ctx.resume(); startRace(); });
$('btnResume').addEventListener('click', togglePause); $('btnPause').addEventListener('click', togglePause);
$('btnQuit').addEventListener('click', toMenu); $('btnMenu').addEventListener('click', toMenu);
$('btnSound').addEventListener('click', () => { audio.setMuted(!audio.muted); $('btnSound').classList.toggle('off', audio.muted); $('sndWaves').style.display = audio.muted ? 'none' : ''; });
const cyc = (list, cur, d = 1) => list[(Math.max(0, list.findIndex((q) => q.id === cur)) + d + list.length) % list.length];
function renderTour() {
  const st = tourMap(), xs = ROUTE.map((q) => q.x), zs = ROUTE.map((q) => q.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), k = Math.min(296 / (x1 - x0), 100 / (z1 - z0));
  const X = (q) => (12 + (q.x - x0) * k).toFixed(1), Y = (q) => (16 + (q.z - z0) * k).toFixed(1), pts = ROUTE.map((q) => X(q) + ',' + Y(q)).join(' '); let done = X(ROUTE[0]) + ',' + Y(ROUTE[0]) + ' ', n = 0;
  if (st.stage > 0) for (let i = 1; i < ROUTE.length; i++) { done += X(ROUTE[i]) + ',' + Y(ROUTE[i]) + ' '; if (ROUTE[i].stageEnd && ++n >= st.stage) break; }
  $('tourMap').innerHTML = `<svg viewBox="0 0 320 132"><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/><polyline points="${pts}" fill="none" stroke="#1a73e8" stroke-width="3.2" stroke-linejoin="round"/><polyline points="${done}" fill="none" stroke="#9aa3ad" stroke-width="3.2" stroke-linejoin="round"/>` + ROUTE.filter((q, i) => q.stageEnd || i === 0).map((q, i) => `<circle cx="${X(q)}" cy="${Y(q)}" r="4" fill="#f2c230" stroke="#111" stroke-width="1.2"/><text x="${X(q)}" y="${(+Y(q) + (i % 2 ? -7 : 13)).toFixed(1)}" font-size="7.5" font-weight="700" fill="#f4f1e8" text-anchor="middle">${q.name.replace('TP. ', '').replace('NGÃ TƯ ', '')}</text>`).join('') + '</svg>';
  $('tourTitle').textContent = 'PHƯỢT · ' + ROUTES[save.route].name.toUpperCase() + ' · ' + TOUR_KM + ' KM'; $('tourRoute').textContent = 'ĐỔI CUNG ĐƯỜNG'; $('tourDesc').textContent = save.route === 'nhatrang' ? 'Đi theo QL27C qua Thái Phiên, Lạc Dương, Đạ Sar, Đạ Chais, đỉnh Hòn Giao, đèo Khánh Lê, Khánh Vĩnh, Diên Khánh. Có trạm xăng, quán ăn, nhà nghỉ và điểm check-in dọc đường.' : 'Đi theo QL1A và QL20 qua Biên Hòa, Dầu Giây, Định Quán, đèo Chuối, Madagui, đèo Bảo Lộc, Di Linh, Đức Trọng, đèo Prenn. Có trạm xăng, quán ăn, nhà nghỉ và điểm check-in dọc đường.';
  $('tourInfo').textContent = `${st.name}: ${st.sub} · còn ${TOUR_KM - st.km0} km tới ${destName()} · check-in: ${Object.keys(save.badges).length}`; $('tourReset').hidden = st.stage === 0;
}
const TUT = [
  ['LÁI XE', 'Xe tự chạy theo đường. Bạn bẻ lái trái phải để né xe và giữ làn; ga để tăng tốc, phanh để giảm. Giữ phanh rồi bẻ lái để quay đầu hoặc rẽ vào hẻm; đi sai đường sẽ có cảnh báo.', '← → lái · ↑ ga · ↓ phanh', 'Hai nút xanh dương: lái · xe tự lên ga · nút đỏ: phanh'],
  ['ĐÁNH NHAU', 'Áp sát đối thủ rồi đấm hoặc đá cho họ ngã. Đá đẩy xa hơn, vũ khí mua ở Cửa hàng đánh mạnh hơn. Mỗi lần hạ gục được coin và nitro.', 'Phím / (hoặc J) đấm / vũ khí · SPACE đá', 'Nút vàng: đấm / vũ khí · nút trắng: đá'],
  ['NITRO VÀ BỐC ĐẦU', 'Nitro cho tốc độ vượt trội trong vài giây rồi tự nạp lại. Bốc đầu kiếm thêm coin và nitro, nhưng giữ quá lâu là lật xe.', 'SHIFT nitro · C bốc đầu', 'Nút xanh tia chớp: nitro · nút cam: bốc đầu'],
  ['VA CHẠM', 'Tông nhẹ chỉ khựng lại, tông mạnh thì té, rất mạnh thì văng xe và phải chạy bộ về dựng xe. Xe có độ bền: hỏng hết là thua.', '', ''],
  ['CẢNH SÁT', 'Đánh nhau và tông người nhiều sẽ bị truy đuổi. Chạy thoát đủ lâu, hoặc để xe cảnh sát gặp tai nạn, là cắt đuôi. Đứng yên cạnh cảnh sát là bị bắt.', '', ''],
  ['COIN VÀ CỬA HÀNG', 'Về hạng cao và làm nhiệm vụ để lấy coin. Dùng coin mua xe, nâng cấp, vũ khí, phụ kiện. Về top 3 để mở map kế tiếp.', '', ''],
  ['CHẾ ĐỘ PHƯỢT', 'Đi đường dài qua nhiều chặng. Canh xăng và thể lực: tấp vào lề phải rồi dừng hẳn ở trạm xăng, quán ăn, nhà nghỉ hay điểm check-in.', '', ''],
];
let tutI = 0;
function showTut(i) { tutI = i; const t = TUT[i], k = TOUCH ? t[3] : t[2]; $('tutN').textContent = (i + 1) + ' / ' + TUT.length; $('tutT').textContent = t[0]; $('tutP').textContent = t[1]; $('tutK').textContent = k; $('tutK').hidden = !k; $('tutNext').textContent = i === TUT.length - 1 ? 'BẮT ĐẦU CHƠI' : 'TIẾP'; $('ovTut').hidden = false; }
const endTut = () => { $('ovTut').hidden = true; save.tutDone = true; persist(); };
$('tutNext').addEventListener('click', () => { if (tutI >= TUT.length - 1) endTut(); else showTut(tutI + 1); });
$('tutSkip').addEventListener('click', endTut); $('optTut').addEventListener('click', () => showTut(0));
if (!save.tutDone && !DEBUG) { const iv = setInterval(() => { if (!$('load').hidden) return; clearInterval(iv); if (state === 'menu') showTut(0); }, 400); } // wait for the loading screen to clear
const syncLaps = () => { const m = MAPS.find((q) => q.id === save.map) || MAPS[0], n = lapsOf(m); $('lapSet').textContent = n + ' vòng · ' + Math.round(mapLen(m) * n / 1000) + ' km' + (n === m.laps ? ' (mặc định)' : ''); };
for (const [id, d] of [['lapMinus', -1], ['lapPlus', 1]]) $(id).addEventListener('click', () => { const m = MAPS.find((q) => q.id === save.map) || MAPS[0]; save.laps[m.id] = clamp(lapsOf(m) + d, 1, m.laps * 2); persist(); syncLaps(); });
let perfT = 0, perfN = 0, perfMs = 0;
function perfTick(real) { if (!save.perf) return; perfT += real; perfN++; perfMs = Math.max(perfMs, real * 1000); if (perfT < 0.5) return; const i = renderer.info.render; $('perf').textContent = `${Math.round(perfN / perfT)} FPS · ${perfMs.toFixed(0)} ms · ${i.calls} lệnh vẽ · ${(i.triangles / 1000).toFixed(0)}k tam giác · ${renderer.getPixelRatio().toFixed(2)}x · ${innerWidth}×${innerHeight}`; perfT = 0; perfN = 0; perfMs = 0; }
$('optPerf').addEventListener('click', () => { save.perf = !save.perf; persist(); syncOpts(); });
const MEDAL = { gold: ['VÀNG', '#F5B800'], silver: ['BẠC', '#c9ced6'], bronze: ['ĐỒNG', '#c77b3a'] };
// the table so far: [{ name, pts, me }], best first
function cupTable() { const st = cupState(), rows = [{ name: 'BẠN', pts: st.me, me: true }]; for (let i = 0; i < save.racers - 1; i++) rows.push({ name: RIDERS[i], pts: st.pts[i] | 0, i }); return rows.sort((a, b) => b.pts - a.pts || (a.me ? -1 : 1)); }
function renderCup() {
  const c = cupDef(), st = cupState(), m = MAPS.find((q) => q.id === c.maps[st.i]) || MAPS[0];
  $('cupTitle').textContent = 'GIẢI ĐẤU · ' + c.name.toUpperCase(); $('cupInfo').textContent = `Chặng ${st.i + 1}/${c.maps.length}: ${m.name} · ${m.laps} vòng · điểm theo hạng: ${CUP_PTS.slice(0, 5).join(', ')}…`;
  $('cupTable').innerHTML = st.i ? cupTable().slice(0, 6).map((r, k) => `<span class="${r.me ? 'me' : ''}">${k + 1}. ${r.name}<b>${r.pts}</b></span>`).join('') : '';
  $('cupMedals').innerHTML = 'Thành tích: ' + CUPS.map((q) => { const md = MEDAL[save.cups[q.id]]; return q.name + ' — ' + (md ? `<b style="color:${md[1]}">HUY CHƯƠNG ${md[0]}</b>` : 'chưa có'); }).join(' · ') + `. Thưởng vô địch ${c.prize} coin.`;
  $('cupReset').hidden = !st.i;
}
const applyLang = () => { setLang(save.lang); document.documentElement.lang = save.lang; retranslate(); };
$('optLang').addEventListener('click', () => { const i = LANGS.findIndex((l) => l[0] === save.lang); save.lang = LANGS[(i + 1) % LANGS.length][0]; persist(); applyLang(); syncOpts(); });
setInterval(() => { const b = $('btnCheat'), free = $('ovShop').hidden && $('ovRec').hidden && $('ovAbout').hidden && $('ovMail').hidden && $('ovMaps').hidden; if (b) b.hidden = !(state === 'menu' || state === 'paused') || !free || NET.noCheat(); $('btnAbout').hidden = state !== 'menu' || !free; }, 300);
/* About: what the game is, and who made the models it uses */
{ const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const render = () => {
    $('aboutBody').innerHTML = `<p><b>MOTO BRAWL 3D</b> · ${esc($('buildTag') ? $('buildTag').textContent.split(' · ').slice(0, 2).join(' · ') : '')}</p><p>${tr('Game đua mô tô đường phố: đua gắt, đánh rát, phượt tới bến.')}</p><p>${tr('Bản thử nghiệm, chưa phát hành thương mại.')}</p>`
      + `<h3>${tr('MÔ HÌNH 3D · TÁC GIẢ VÀ GIẤY PHÉP')}</h3><p>${tr('Các mô hình dưới đây thuộc về tác giả của chúng và được dùng theo giấy phép ghi kèm; đã được giảm chi tiết để chạy trên web.')}</p><ul>`
      + CREDITS.map(([t, a, l, u]) => `<li><b>${esc(t)}</b><span class="lic ${/NC|Standard/i.test(l) ? 'nc' : ''}">${esc(l)}</span><br><span>${esc(a)}${u ? ` · <a href="${esc(u)}" target="_blank" rel="noopener">Sketchfab</a>` : ''}</span></li>`).join('') + '</ul>'
      + `<h3>${tr('CÒN THIẾU')}</h3><p>${tr('Một số mô hình (nhân vật, vài xe máy, người đi đường, vài xe và máy bay) không ghi tác giả trong file nên chưa có trong danh sách này.')}</p>`
      + `<h3>${tr('CÔNG NGHỆ')}</h3><p>three.js (MIT)</p>`; };
  $('btnAbout').addEventListener('click', () => { render(); $('ovAbout').hidden = false; });
  $('aboutClose').addEventListener('click', () => { $('ovAbout').hidden = true; }); } // the test button shows on the menu and the pause screen only
setTimeout(bgStart, 20000); // safety: never leave the queue shut if the first screen is bypassed
setInterval(() => { const v = $('buildTag'); if (v) v.textContent = BUILD_TAG + ' · ' + BUILD_ID + (HDA ? ' · HD' : ' · nhẹ') + ' · mô hình ' + (asDone + bgDone - asFail) + '/' + (asAll + bgAll) + (bgDone < bgAll ? ' (đang tải nền)' : '') + (asFail ? ' · LỖI ' + asFail + ': ' + (window.__mdlErr || '') : ''); }, 1000);
const syncOpts = () => { $('optLang').innerHTML = 'NGÔN NGỮ<b>' + (LANGS.find((l) => l[0] === save.lang) || LANGS[0])[1] + '</b>'; renderTour(); syncLaps(); $('optPerf').innerHTML = 'THÔNG SỐ<b>' + (save.perf ? 'Bật' : 'Tắt') + '</b>'; $('perf').hidden = !save.perf; $('optMode').innerHTML = 'CHẾ ĐỘ<b>' + (save.mode === 'tour' ? 'Phượt' : save.mode === 'cup' ? 'Giải đấu' : 'Đua') + '</b>'; $('ovMenu').classList.toggle('tour', save.mode === 'tour'); $('ovMenu').classList.toggle('cup', save.mode === 'cup'); renderCup(); $('optTime').innerHTML = 'THỜI ĐIỂM<b>' + (TIMES.find((q) => q.id === save.tod) || TIMES[0]).name + '</b>'; $('optWx').innerHTML = 'THỜI TIẾT<b>' + (WEATHERS.find((q) => q.id === save.wx) || WEATHERS[0]).name + '</b>'; $('optGfx').innerHTML = 'ĐỒ HỌA<b>' + (save.gfx === 'std' ? 'Thường' : 'HD') + '</b>'; };
$('optTime').addEventListener('click', () => { save.tod = cyc(TIMES, save.tod).id; persist(); syncOpts(); });
$('optMode').addEventListener('click', () => { save.mode = save.mode === 'race' ? 'cup' : save.mode === 'cup' ? 'tour' : 'race'; persist(); syncOpts(); });
$('cupNext').addEventListener('click', () => { save.cupId = CUPS[(CUPS.findIndex((c) => c.id === save.cupId) + 1) % CUPS.length].id; persist(); renderCup(); });
$('cupReset').addEventListener('click', () => { save.cup = null; persist(); renderCup(); });
$('tourRoute').addEventListener('click', () => { const ids = Object.keys(ROUTES), nx = ids[(ids.indexOf(save.route) + 1) % ids.length]; save.tourBy[save.route] = save.tour || { stage: 0 }; save.route = nx; setRoute(nx); save.tour = save.tourBy[nx] || { stage: 0 }; persist(); renderTour(); });
$('tourReset').addEventListener('click', () => { save.tour = { stage: 0 }; persist(); renderTour(); });
$('optWx').addEventListener('click', () => { save.wx = cyc(WEATHERS, save.wx).id; persist(); syncOpts(); applyWeather(); });
$('optGfx').addEventListener('click', () => { save.gfx = save.gfx === 'std' ? 'hd' : 'std'; persist(); syncOpts(); $('optGfx').innerHTML = 'ĐANG TẢI LẠI…'; setTimeout(() => location.reload(), 150); });
syncOpts();
const syncAudioBtns = () => { $('optMusic').classList.toggle('off', !audio.musicOn); $('optSfx').classList.toggle('off', !audio.sfxOn); $('optMusic').setAttribute('aria-pressed', audio.musicOn); $('optSfx').setAttribute('aria-pressed', audio.sfxOn); };
$('optMusic').addEventListener('click', () => { audio.musicOn = !audio.musicOn; save.music = audio.musicOn; persist(); audio.apply(); syncAudioBtns(); });
$('optSfx').addEventListener('click', () => { audio.sfxOn = !audio.sfxOn; save.sfx = audio.sfxOn; persist(); audio.apply(); syncAudioBtns(); });
syncAudioBtns();

/* ================= boot ================= */
renderMenu();
requestAnimationFrame(tick);
loadMap(map, () => { updateCamera(0.016, true); const sel = document.querySelector('.map.sel'); if (sel) sel.scrollIntoView({ inline: 'center', block: 'nearest' }); });

if (DEBUG) {
  // QA hooks (threejs-qa-release contract). Only present with ?debug / #debug.
  const diag = { renderer: { calls: 0, triangles: 0, geometries: 0, textures: 0 }, dpr: DPR, post: USE_POST };
  window.__THREE_GAME_DIAGNOSTICS__ = diag;
  const sync = () => { const i = renderer.info; Object.assign(diag.renderer, { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }); };
  const bf = T.makeFrame();
  const bot = (chase) => {
    const p = player; if (state !== 'play') { key.left = key.right = false; return; }
    T.frame(p.s + 30, bf);
    let target = 3.4, best = 1e9;
    const sm = ((p.s % T.LENGTH) + T.LENGTH) % T.LENGTH;
    for (const L of [5.1, 1.7, 3.4, 6.2, 0.4, -1.7]) {
      let c = Math.abs(L - p.x) * 0.2 + (L < 0 ? 5 : 0);
      for (let i = 0; i < NC; i++) { const car = cars[i], ds = car.s - p.s; if (ds > -3 && ds < (car.dir < 0 ? 75 : 40) && Math.abs(car.x - L) < car.halfW + 1.2) c += 100 - ds; }
      for (const z of world.zones) { const d0 = T.wrap(z.s0 - sm), d1 = T.wrap(z.s1 - sm); if (d0 < 60 && d1 > -3 && Math.abs(L - z.xc) < z.hw + 1.3) c += 200; }
      for (const q of [...peds, ...dogs]) if (q.on) { const ds = q.s - p.s; if (ds > 0 && ds < 45 && Math.abs(q.x + q.dir * q.v * ds / Math.max(p.v, 5) - L) < 1.8) c += 120; }
      if (cop.on) { const ds = cop.s - p.s; if (Math.abs(ds) < 8 && Math.abs(cop.x - L) < 2.6) c += 40; }
      if (chase) for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive') { const ds = r.s - p.s; if (ds > -2 && ds < 40) c -= Math.max(0, 8 - Math.abs(L - (r.x - 1.1))); } }
      if (c < best) { best = c; target = L; }
    }
    const err = target - p.x - p.xv * 0.12 + bf.k * 60;
    key.right = err > 0.25; key.left = err < -0.25; key.up = true; key.down = Math.abs(bf.k) > 0.012 && p.v > 40; key.nitro = chase === 'nitro' && Math.abs(bf.k) < 0.002 && best < 20;
    if (chase) for (let i = 0; i < nR; i++) { const r = rivals[i]; if (r.state === 'alive' && Math.abs(r.s - p.s) < 2.6 && Math.abs(r.x - p.x) < 2.1 && Math.abs(r.x - p.x) > 0.3) { if (chase === 'kick') kickQueued = true; else hitQueued = true; } }
  };
  const run = (sec, chase = false, until = null) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { bot(chase); step(1 / 60); if (until && until()) break; } clearKeys(); };
  const setMap = (id) => { const m = effMap(id); if (m && (m !== map || !world)) { loadMapNow(m); $('load').hidden = true; } };
  const begin = (id) => { clearTimeout(loadTimer); if (id) setMap(id); if (state === 'paused') togglePause(); startRace(); run(3.4); };
  const putRival = (i, ds, dx) => { const r = rivals[i]; Object.assign(r, { state: 'alive', s: player.s + ds, x: clamp(player.x + dx, -HALF, HALF), v: player.v, hp: 2, wind: -1 }); r.tx = r.pref = r.x; return r; };
  const STATES = {
    menu: () => { clearTimeout(loadTimer); toMenu(); run(0.5); },
    shop: () => { STATES.menu(); save.coins = Math.max(save.coins, 700); openShop(); },
    'active-play': () => { begin('trungtam'); run(9); const c = cars[0]; c.dir = -1; dressCar(c, 'bus'); c.s = player.s + 70; const d = cars[2]; d.dir = 1; dressCar(d, 'taxi'); d.s = player.s + 26; d.x = d.lane = 1.7; putRival(0, 9, -1.6); run(0.3); },
    corner: () => { begin('trungtam'); run(30, false, () => { T.frame(player.s + 12, bf); return Math.abs(bf.k) > 0.02 && player.s > 100; }); run(0.6); },
    knockout: () => { begin('trungtam'); run(5); putRival(1, 0.4, 1.2).hp = 1; hitQueued = true; key.up = true; for (let i = 0; i < 20; i++) step(1 / 60); hitstop = 0; for (let i = 0; i < 16; i++) step(1 / 60); },
    kick: () => { begin('cho'); run(5); putRival(1, 0.5, -1.5); kickQueued = true; key.up = true; for (let i = 0; i < 9; i++) step(1 / 60); hitstop = 0; step(1 / 60); },
    weapon: () => { save.owned.bat = true; save.equip = 'bat'; begin('cho'); run(5); putRival(1, 0.5, 1.6); hitQueued = true; key.up = true; for (let i = 0; i < 9; i++) step(1 / 60); hitstop = 0; step(1 / 60); },
    police: () => { begin('dailo'); run(6); spawnCop(); cop.s = player.s + 5; cop.x = clamp(player.x - 2.6, -HALF, HALF); cop.v = player.v; cop.ram = 3; for (let i = 0; i < 20; i++) { key.up = true; step(1 / 60); } },
    busted: () => { STATES.police(); key.up = false; key.down = true; for (let i = 0; i < 400 && state === 'play'; i++) step(1 / 60); clearKeys(); for (let i = 0; i < 80; i++) step(1 / 60); $('ovEnd').hidden = false; },
    works: () => { begin('congtruong'); const z = world.zones[0]; player.s = z.s0 - 30; player.x = 1.7; player.v = 24; camX = player.x; for (let i = 0; i < nR; i++) rivals[i].s = player.s + 40 + i * 6; cars.forEach((c, i) => { if (c.on) spawnCar(c, 120 + i * 30, 140 + i * 30); }); for (let i = 0; i < 25; i++) { key.up = true; step(1 / 60); } },
    pedestrian: () => { begin('cho'); run(4); const q = peds[0]; Object.assign(q, { on: true, s: player.s + 24, dir: 1, x: -1.5, v: 1.8, stun: 0, ph: 1 }); q.o.grp.visible = true; const d = dogs[0]; Object.assign(d, { on: true, s: player.s + 15, dir: -1, x: 5.6, v: 5, ph: 1 }); d.o.grp.visible = true; player.x = 3.4; for (let i = 0; i < 12; i++) step(1 / 60); },
    night: () => { begin('phodem'); run(8, 'hit'); },
    sunset: () => { begin('tantam'); run(8); },
    thrown: () => { begin('trungtam'); run(6); const c = cars[1]; c.dir = -1; dressCar(c, 'bus'); c.s = player.s + 4; c.x = c.lane = player.x; step(1 / 60); hitstop = 0; for (let i = 0; i < 26; i++) step(1 / 60); },
    running: () => { STATES.thrown(); for (let i = 0; i < 600 && player.mode !== 'run'; i++) { hitstop = 0; step(1 / 60); } for (let i = 0; i < 40; i++) step(1 / 60); },
    scrape: () => { begin('trungtam'); run(6); const c = cars[1]; c.dir = 1; dressCar(c, 'sedan'); c.s = player.s + 0.5; c.v = c.vv = player.v; c.x = c.lane = player.x + 1.3; key.up = true; for (let i = 0; i < 6; i++) step(1 / 60); },
    nitro: () => { begin('dailo'); run(5); player.nitro = 1; for (let i = 0; i < 70; i++) { key.up = true; key.nitro = true; step(1 / 60); } },
    grid30: () => { save.racers = 30; begin('dailo'); run(2.2); },
    crash: () => { begin('trungtam'); run(6); const c = cars[1]; c.dir = 1; dressCar(c, 'suv'); c.s = player.s + 2.5; c.x = c.lane = player.x; c.v = c.vv = 15; step(1 / 60); hitstop = 0; for (let i = 0; i < 14; i++) step(1 / 60); },
    wrecked: () => { begin('trungtam'); run(6); player.hp = 5; const c = cars[1]; c.dir = -1; dressCar(c, 'truck'); c.s = player.s + 3; c.x = c.lane = player.x; step(1 / 60); hitstop = 0; for (let i = 0; i < 80; i++) step(1 / 60); $('ovEnd').hidden = false; },
    finish: () => { begin('hem'); run(4); player.lap = LAPS; player.s = T.LENGTH * LAPS - 60; player.ko = 7; for (let i = 0; i < nR; i++) { rivals[i].s = player.s - 20 - i * 15; } rivals[0].s = player.s + 30; rivals[0].v = 50; cars.forEach((c, i) => { if (c.on) spawnCar(c, 90 + i * 30, 110 + i * 30); }); run(6, false, () => state === 'end'); for (let i = 0; i < 70; i++) step(1 / 60); $('ovEnd').hidden = false; },
    paused: () => { STATES['active-play'](); togglePause(); },
  };
  window.__THREE_GAME_TEST_HOOKS__ = {
    seed: (n) => { Math.random = TX.mulberry(n); return { seed: n }; },
    setPausedForScreenshot: (p) => { frozen = !!p; if (frozen && world) { draw(); sync(); } return { paused: frozen }; },
    setState: (name) => { if (!STATES[name]) throw new Error('unknown state ' + name); if (!world) loadMapNow(map); $('load').hidden = true; STATES[name](); draw(); sync(); return { state: name }; },
  };
  window.__moto = {
    player, rivals, cars, cop, peds, dogs, key, T, renderer, scene, camera, save, MAPS, audio,
    get state() { return state; }, get world() { return world; }, get result() { return raceResult; }, get heat() { return heat; },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, buildings: world.buildingCount, zones: world.zones.length, crosses: world.crosses.length, len: Math.round(T.LENGTH) }),
    manual: (m) => { manual = m; }, bf: () => [bfN, +bfT.toFixed(2), bfWas, pNext], GH, endRace, podG, pks, pkLook, pk: () => [pkShield, +pkGhost.toFixed(1), cheat.ghost], spill, setMap, begin, run, position, step, stops: () => world._stopList, wild: () => WILD, drg, NET, api, API,
    get runner() { return runner; }, PEOPLE, peds, cheerers, vehScenes, backs, get world() { return world; }, HALF, pv, openPrev, pvStart, glbScenes, needRid, RID, rigs, get bridges() { return T.BRIDGES; }, load: () => [asDone, asAll, bgDone, bgAll, bgOpen], planeKinds, polScenes, wearPolice, copCar, cam0: () => [camera.position.toArray().map((v) => +v.toFixed(1)), renderer.toneMappingExposure, scene.fog && scene.fog.far, scene.environmentIntensity], cam: (sx, lat, y, tx, tl, ty) => { frozen = true; const f = T.makeFrame(); T.frame(sx, f); camera.position.copy(f.pos).addScaledVector(f.right, lat); camera.position.y += y; T.frame(tx, f); const q = f.pos.clone().addScaledVector(f.right, tl); camera.lookAt(q.x, q.y + ty, q.z); renderer.setRenderTarget(null); renderer.render(scene, camera); }, paintPlayer, spill, get frozen() { return frozen; }, set frozen(v) { frozen = v; }, side: (o, dx, dy, dz) => { frozen = true; const q = o.root.position; camera.position.set(q.x, q.y, q.z).add(new THREE.Vector3(dx, dy, dz).applyQuaternion(o.root.quaternion)); camera.lookAt(q.x, q.y + 0.8, q.z); renderer.setRenderTarget(null); renderer.render(scene, camera); }, win: () => endRace('win'), get cere() { return cere; }, flagman, ghost, glb: () => [Object.keys(glbScenes), !!charScene, window.__glbErr || ""], envTest: () => { todT = 0; wxT = 0; }, worldTime: () => world.timeName, nc: () => NC, tourStops: () => (map.stops || []), dressCar, copCar, cows, movers, moverGeo: M.moverGeo, moverLogoGeo: M.moverLogoGeo, spawnCop, weather, applyPaint, advance: (sec, chase) => { run(sec, chase); draw(); },
  };
}

/* ================= test console (cheat codes) — remove before production ================= */
{
  const el = $('cheat'), inp = $('cheatIn'), logEl = $('cheatLog'); let paused = false;
  const say = (t, ok = true) => { const d = document.createElement('div'); d.textContent = t; d.className = ok ? 'ok' : 'err'; logEl.appendChild(d); logEl.scrollTop = 1e6; };
  /* a cloned material loses the live colour objects its tint shader reads (they are flattened to numbers), which blacked the whole frame: carry them and the shader hook over by hand */
  const ghostMat = (old) => { if (!old || old.userData.ghost) return old; const m = old.clone(); m.userData = Object.assign({}, old.userData, { ghost: true }); m.onBeforeCompile = old.onBeforeCompile; m.customProgramCacheKey = old.customProgramCacheKey; m.transparent = true; m.opacity = 0.28; m.depthWrite = false; if (m.emissive) { m.emissive.set(0x3aa0ff); m.emissiveIntensity = 0.6; } return m; };
  const ghostOn = () => { for (const root of [player.bike.root, runner && runner.grp]) if (root) root.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(ghostMat) : ghostMat(o.material); }); };
  window.__ghostOn = ghostOn;
  const setGhost = (on) => { cheat.ghost = on; if (on) ghostOn(); else { applyPaint(); player.invuln = 0; } };
  const pend = []; // what to announce on screen once the console is closed
  const badge = () => { const a = []; if (cheat.ghost) a.push('TÀNG HÌNH'); if (cheat.freeze) a.push('ĐỨNG YÊN'); if (cheat.onehit) a.push('ONE HIT'); $('cheatBadge').textContent = a.length ? 'CHEAT · ' + a.join(' · ') : ''; $('cheatBadge').hidden = !a.length; };
  const fx = (msg, cls = 'good') => { pend.push([msg, cls]); badge(); };
  const CODES = {
    MATANGHINH: () => { setGhost(!cheat.ghost); fx('TÀNG HÌNH ' + (cheat.ghost ? 'BẬT' : 'TẮT')); return 'Tàng hình: ' + (cheat.ghost ? 'BẬT — xe mờ đi, xuyên qua mọi xe (thấy rõ khi đang đua)' : 'TẮT'); },
    MACONGCOIN: () => { save.coins += 9999; persist(); renderMenu(); fx('+9999 COIN · VÍ ' + save.coins); return '+9999 coin. Tổng ví: ' + save.coins + ' (xem ở menu / cửa hàng)'; },
    MADUNGYEN: () => { cheat.freeze = !cheat.freeze; fx('XE TRÊN ĐƯỜNG ĐỨNG YÊN ' + (cheat.freeze ? 'BẬT' : 'TẮT')); return 'Đứng yên: ' + (cheat.freeze ? 'BẬT — ô tô, xe máy, cảnh sát, người, bò dừng; xe đua vẫn chạy' : 'TẮT'); },
    MATHOITIET: () => { const order = ['heavy', 'fog', 'storm', 'clear', 'shower', 'drizzle', 'wind', 'cloudy'], i = order.indexOf(weather.state.id), w = WEATHERS.find((q) => q.id === order[(i + 1) % order.length]); weather.set(world, w); wxT = 90; envChip(); fx('THỜI TIẾT: ' + w.name.toUpperCase(), ''); return 'Thời tiết đổi ngay sang: ' + w.name + ' (nhập lại để đổi tiếp)'; },
    MAHOIPHUC: () => { const racing = state === 'play' || state === 'paused' || state === 'countdown'; player.hp = maxHp; if (map.mode === 'tour') { player.fuel = 1; player.stam = 1; } fx('XE HỒI PHỤC 100%'); return racing ? 'Xe đã hồi phục 100%' + (map.mode === 'tour' ? ', đầy xăng và thể lực' : '') : 'Xe đã hồi phục (mã này chỉ có ý nghĩa khi đang đua)'; },
    MAMOKHOA: () => { save.unlockAll = !save.unlockAll; persist(); renderMenu(); fx('MỞ KHÓA TẤT CẢ MAP ' + (save.unlockAll ? 'BẬT' : 'TẮT')); return 'Mở khóa mọi map: ' + (save.unlockAll ? 'BẬT' : 'TẮT'); },
    MAGIVESR1000: () => { save.bikes.m_sr = true; persist(); try { renderShop(); } catch (e) { /* shop not open */ } fx('ĐÃ NHẬN SPORT SR1000'); return 'Sport SR1000 đã vào kho đồ: mở Cửa hàng › Xe để chọn.'; },
    MAGIVEEX: () => { save.bikes.m_ex = true; persist(); try { renderShop(); } catch (e) { /* shop not open */ } fx('ĐÃ NHẬN CÔN TAY EX 150'); return 'Côn tay EX 150 đã vào kho đồ: mở Cửa hàng › KHO ĐỒ để dùng.'; },
    MAALLMAP: () => { save.unlockAll = true; persist(); renderMenu(); fx('ĐÃ MỞ TẤT CẢ MAP'); return 'Đã mở khoá toàn bộ map (kể cả map trùm).'; },
    MAONEHIT: () => { cheat.onehit = !cheat.onehit; fx('ONE HIT ' + (cheat.onehit ? 'BẬT' : 'TẮT')); return 'One hit: ' + (cheat.onehit ? 'BẬT — đấm/đá trúng là đối thủ văng xa' : 'TẮT'); },
  };
  // phone test panel: the same codes as buttons (test builds only)
  { const NAMES = { MATANGHINH: 'Tàng hình', MACONGCOIN: '+9999 xu', MADUNGYEN: 'Xe đứng yên', MATHOITIET: 'Đổi thời tiết', MAHOIPHUC: 'Hồi phục xe', MAMOKHOA: 'Khoá / mở map', MAGIVEEX: 'Nhận EX 150', MAGIVESR1000: 'Nhận SR1000', MAALLMAP: 'Mở tất cả map', MAONEHIT: 'One hit' }, M1 = $('cheatM'), L = $('cheatList'); let paused1 = false;
    const isOn = (c) => (c === 'MATANGHINH' ? cheat.ghost : c === 'MADUNGYEN' ? cheat.freeze : c === 'MAONEHIT' ? cheat.onehit : c === 'MAMOKHOA' ? !!save.unlockAll : false);
    const draw1 = () => { L.innerHTML = Object.keys(CODES).map((c) => `<button type="button" data-c="${c}" class="${isOn(c) ? 'on' : ''}">${NAMES[c] || c}</button>`).join(''); };
    $('btnCheat').addEventListener('click', () => { M1.hidden = false; $('cheatOut').textContent = ''; draw1(); if (state === 'play') { togglePause(); paused1 = true; } clearKeys(); });
    L.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; let r = ''; try { r = CODES[b.dataset.c]() || ''; } catch (e) { r = 'Lỗi: ' + (e && e.message); } $('cheatOut').textContent = r; draw1(); });
    const shut = () => { M1.hidden = true; if (paused1 && state === 'paused') togglePause(); paused1 = false; pend.splice(0).forEach(([m2, c2], i) => setTimeout(() => { banner(m2, c2, 1.5); if (i === 0) { flash(); audio.coin(); } }, 150 + i * 1300)); };
    $('cheatMX').addEventListener('click', shut); M1.addEventListener('click', (ev) => { if (ev.target === M1) shut(); }); }
  const open = () => { if (!el.hidden) return; el.hidden = false; if (state === 'play') { togglePause(); paused = true; } clearKeys(); if (!logEl.children.length) say('MOTO BRAWL TEST CONSOLE — mã: ' + Object.keys(CODES).join(', ') + ' · gõ EXIT để đóng'); setTimeout(() => inp.focus(), 50); };
  const close = () => { el.hidden = true; inp.blur(); if (paused && state === 'paused') togglePause(); paused = false; pend.splice(0).forEach(([m2, c2], i) => setTimeout(() => { banner(m2, c2, 1.5); if (i === 0) { flash(); audio.coin(); } }, 150 + i * 1300)); };
  window.__cheatOpen = () => !$('cheatM').hidden;
  inp.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape') { close(); return; }
    if (ev.key !== 'Enter') return;
    const code = inp.value.trim().toUpperCase().replace(/\s+/g, ''); inp.value = ''; if (!code) return;
    say('> ' + code);
    if (code === 'EXIT' || code === 'CLOSE') { close(); return; }
    if (CODES[code]) say(CODES[code]()); else say('Mã không hợp lệ', false);
  });
  $('cheatClose').addEventListener('click', close);
  let xs = [], taps = [];
  window.addEventListener('keydown', (ev) => { if (ev.code === 'F2' || ev.code === 'Backquote') { ev.preventDefault(); if (NET.noCheat()) return; $('cheatM').hidden ? $('btnCheat').click() : $('cheatMX').click(); return; } if (ev.code === 'Escape' && !$('cheatM').hidden) { ev.preventDefault(); ev.stopPropagation(); $('cheatMX').click(); } }, true);
  void open; void xs;
  window.addEventListener('touchstart', (ev) => { if (ev.touches.length !== 3) return; const t = performance.now(); taps = taps.filter((q) => t - q < 2200); taps.push(t); if (taps.length >= 3) { taps = []; if ($('cheatM').hidden && !NET.noCheat()) $('btnCheat').click(); } }, { passive: true, capture: true });
  if (DEBUG) window.__moto.cheat = (c) => CODES[c] && CODES[c]();
}

/* ================= touch layout: drag buttons, resize, tilt to steer ================= */
let tiltSteer = 0;
/* Swipe steering on phones: put a finger anywhere on the road and slide it sideways. How far the finger is from where it went down is how hard the bike turns;
   lift the finger and the bike straightens. The arrow buttons keep working and both can be used together. */
{ let sid = null, x0 = 0; const cv = renderer.domElement; cv.style.touchAction = 'none';
  const end = (e) => { if (e.pointerId === sid) { sid = null; swipeSteer = 0; } };
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || sid !== null || (state !== 'play' && state !== 'countdown')) return; sid = e.pointerId; x0 = e.clientX; swipeSteer = 0; });
  window.addEventListener('pointermove', (e) => { if (e.pointerId !== sid) return; const dead = 8, full = Math.max(46, Math.min(innerWidth, innerHeight) * 0.13), dx = e.clientX - x0, a = Math.abs(dx);
    swipeSteer = a < dead ? 0 : clamp((dx - Math.sign(dx) * dead) / full, -1, 1);
    /* past full lock the anchor follows the finger, so sliding back the other way answers at once */
    if (a > full + dead) x0 = e.clientX - Math.sign(dx) * (full + dead); }, { passive: true });
  window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  window.addEventListener('blur', () => { sid = null; swipeSteer = 0; });
  if (TOUCH) setInterval(() => { if (state === 'play' && !save.swipeTip) { save.swipeTip = 1; persist(); banner('VUỐT TRÁI / PHẢI TRÊN MÀN HÌNH ĐỂ LÁI', 'good', 2.6); } }, 1500); }
{
  const ids = ['tL', 'tR', 'tB', 'tN', 'tW', 'tK', 'tP'], T0 = save.touch = Object.assign({ scale: 0.85, pos: {}, tilt: false }, save.touch || {});
  if (!T0.v2) { T0.v2 = 1; if (T0.scale >= 1) T0.scale = 0.85; }
  const apply = () => { for (const id of ids) { const el = $(id), q = T0.pos[id]; el.style.transform = `scale(${T0.scale})`; if (q) { el.style.left = (q[0] * innerWidth) + 'px'; el.style.top = (q[1] * innerHeight) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; } else { el.style.left = el.style.top = el.style.right = el.style.bottom = ''; } } $('tcScale').value = T0.scale; $('tcTilt').textContent = 'LÁI NGHIÊNG MÁY: ' + (T0.tilt ? 'BẬT' : 'TẮT'); document.body.classList.toggle('tilt', !!T0.tilt); };
  let drag = null;
  const edit = (on) => { document.body.classList.toggle('editing', on); $('touchCfg').hidden = !on; if (on) { $('ovMenu').hidden = true; $('ovPause').hidden = true; } else { persist(); if (state === 'menu') $('ovMenu').hidden = false; else if (state === 'paused') $('ovPause').hidden = false; } };
  $('touch').addEventListener('pointerdown', (ev) => { if (!document.body.classList.contains('editing')) return; const b = ev.target.closest('.tb'); ev.preventDefault(); ev.stopImmediatePropagation(); if (!b) return; const r = b.getBoundingClientRect(); drag = { b, dx: ev.clientX - r.left, dy: ev.clientY - r.top, w: r.width / T0.scale, h: r.height / T0.scale }; }, true);
  window.addEventListener('pointermove', (ev) => { if (!drag) return; const x = clamp(ev.clientX - drag.dx + (drag.w * (T0.scale - 1)) / 2, 0, innerWidth - drag.w), y = clamp(ev.clientY - drag.dy + (drag.h * (T0.scale - 1)) / 2, 0, innerHeight - drag.h); T0.pos[drag.b.id] = [x / innerWidth, y / innerHeight]; apply(); }, true);
  window.addEventListener('pointerup', () => { drag = null; }, true);
  $('tcScale').addEventListener('input', () => { T0.scale = +$('tcScale').value; apply(); });
  $('tcReset').addEventListener('click', () => { T0.pos = {}; T0.scale = 1; apply(); });
  $('tcDone').addEventListener('click', () => edit(false));
  $('tcTilt').addEventListener('click', async () => { if (!T0.tilt) { try { if (window.DeviceOrientationEvent && DeviceOrientationEvent.requestPermission) { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { $('tcTilt').textContent = 'MÁY TỪ CHỐI CẢM BIẾN NGHIÊNG'; return; } } } catch (e) { $('tcTilt').textContent = 'KHÔNG DÙNG ĐƯỢC CẢM BIẾN NGHIÊNG'; return; } } T0.tilt = !T0.tilt; apply(); persist(); });
  for (const id of ['optTouch', 'optTouch2']) $(id).addEventListener('click', () => edit(true));
  window.addEventListener('deviceorientation', (ev) => { if (!T0.tilt || ev.gamma == null) return; const land = Math.abs(window.orientation || 0) === 90, a = land ? (ev.beta || 0) * (window.orientation === 90 ? 1 : -1) : ev.gamma; tiltSteer = clamp((Math.abs(a) < 4 ? 0 : a - Math.sign(a) * 4) / 18, -1, 1); });
  window.addEventListener('resize', apply); apply();
  $('btnRec').addEventListener('click', () => { renderRecords(); $('ovRec').hidden = false; }); $('recClose').addEventListener('click', () => { $('ovRec').hidden = true; });
}
