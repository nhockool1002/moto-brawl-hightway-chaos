// Procedural canvas textures: asphalt, pavers, shophouse facades, sky, decals.
import * as THREE from 'three';

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
export function tex(canvas, { repeat = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
function grain(ctx, w, h, amt, rnd) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}
function blotches(ctx, w, h, n, rnd, dark = true, maxR = 120, alpha = 0.08) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * maxR;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = dark ? '0,0,0' : '255,255,255';
    g.addColorStop(0, `rgba(${c},${alpha * (0.4 + rnd() * 0.6)})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/* ---------------- ROAD ---------------- */
// 14.2 m wide x 24 m long tile.
export function roadTexture(aniso) {
  const W = 1024, H = 1024, rnd = mulberry(11);
  const [c, x] = cv(W, H);
  const mx = W / 14.2, my = H / 24;
  x.fillStyle = '#5e5e60'; x.fillRect(0, 0, W, H);
  // wheel-path polish (lighter) and oil line (darker) per lane
  for (const lane of [1.85, 5.25, 8.95, 12.35]) {
    for (const off of [-0.8, 0.8]) {
      const g = x.createLinearGradient((lane + off - 0.45) * mx, 0, (lane + off + 0.45) * mx, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.045)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect((lane + off - 0.45) * mx, 0, 0.9 * mx, H);
    }
    const g = x.createLinearGradient((lane - 0.3) * mx, 0, (lane + 0.3) * mx, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect((lane - 0.3) * mx, 0, 0.6 * mx, H);
  }
  blotches(x, W, H, 26, rnd, true, 150, 0.10);
  blotches(x, W, H, 16, rnd, false, 110, 0.05);
  // repair patches
  for (let i = 0; i < 5; i++) {
    x.fillStyle = `rgba(${rnd() < 0.5 ? '20,20,22' : '110,110,112'},${0.18 + rnd() * 0.15})`;
    const pw = 60 + rnd() * 160, ph = 40 + rnd() * 120;
    x.fillRect(rnd() * (W - pw), rnd() * (H - ph), pw, ph);
  }
  // cracks
  x.strokeStyle = 'rgba(18,18,20,0.55)'; x.lineWidth = 1.4;
  for (let i = 0; i < 16; i++) {
    let px = rnd() * W, py = rnd() * H;
    x.beginPath(); x.moveTo(px, py);
    for (let j = 0; j < 9; j++) { px += (rnd() - 0.5) * 60; py += (rnd() - 0.3) * 50; x.lineTo(px, py); }
    x.stroke();
  }
  grain(x, W, H, 26, rnd);
  // markings
  const line = (cxm, wm, y0, y1, col) => { x.fillStyle = col; x.fillRect((cxm - wm / 2) * mx, y0 * my, wm * mx, (y1 - y0) * my); };
  x.globalAlpha = 0.86;
  line(0.42, 0.15, 0, 24, '#e9e9e4'); line(13.78, 0.15, 0, 24, '#e9e9e4');
  line(7.1 - 0.16, 0.13, 0, 24, '#e2b820'); line(7.1 + 0.16, 0.13, 0, 24, '#e2b820');
  for (const lx of [3.7, 10.5]) for (const y0 of [1.5, 13.5]) line(lx, 0.14, y0, y0 + 3.2, '#e9e9e4');
  x.globalAlpha = 1;
  // paint wear
  for (let i = 0; i < 2600; i++) {
    const lx = [0.42, 13.78, 6.94, 7.26, 3.7, 10.5][Math.floor(rnd() * 6)];
    x.fillStyle = `rgba(90,90,92,${0.25 + rnd() * 0.5})`;
    x.fillRect((lx - 0.1 + rnd() * 0.2) * mx, rnd() * H, 1 + rnd() * 3, 1 + rnd() * 5);
  }
  // gutter dirt
  for (const [a, b] of [[0, 0.3], [13.9, 14.2]]) {
    const g = x.createLinearGradient(a * mx, 0, b * mx, 0);
    g.addColorStop(a === 0 ? 0 : 1, 'rgba(30,26,22,0.5)'); g.addColorStop(a === 0 ? 1 : 0, 'rgba(30,26,22,0)');
    x.fillStyle = g; x.fillRect(a * mx, 0, (b - a) * mx, H);
  }
  const t = tex(c, { repeat: true, aniso });
  return t;
}
export function sideRoadTexture(aniso) {
  const W = 256, H = 256, rnd = mulberry(5);
  const [c, x] = cv(W, H);
  x.fillStyle = '#5c5c5e'; x.fillRect(0, 0, W, H);
  blotches(x, W, H, 10, rnd, true, 80, 0.12);
  grain(x, W, H, 24, rnd);
  x.fillStyle = 'rgba(233,233,228,0.8)'; x.fillRect(W / 2 - 3, 20, 6, 90);
  return tex(c, { repeat: true, aniso });
}
// u: curb (0) -> building (1); 3.8 m square tile
export function sidewalkTexture(aniso) {
  const W = 512, H = 512, rnd = mulberry(7);
  const [c, x] = cv(W, H);
  x.fillStyle = '#a39a8d'; x.fillRect(0, 0, W, H);
  const n = 9, s = W / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 150 + Math.floor(rnd() * 26), warm = rnd() < 0.18;
    x.fillStyle = warm ? `rgb(${v + 8},${v - 18},${v - 34})` : `rgb(${v + 4},${v},${v - 8})`;
    x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
  }
  blotches(x, W, H, 14, rnd, true, 90, 0.12);
  // curb stone band
  x.fillStyle = '#c9c6bf'; x.fillRect(0, 0, 30, H);
  x.fillStyle = 'rgba(60,58,54,0.7)';
  for (let j = 0; j < 4; j++) x.fillRect(0, j * (H / 4), 30, 2);
  x.fillRect(29, 0, 2, H);
  grain(x, W, H, 16, rnd);
  return tex(c, { repeat: true, aniso });
}
export function groundTexture(aniso) {
  const W = 256, H = 256, rnd = mulberry(9);
  const [c, x] = cv(W, H);
  x.fillStyle = '#7e7a72'; x.fillRect(0, 0, W, H);
  blotches(x, W, H, 12, rnd, true, 90, 0.1);
  grain(x, W, H, 20, rnd);
  return tex(c, { repeat: true, aniso });
}

/* ---------------- FACADES ---------------- */
// invented shop names, one per shop-house design, so a street reads as a row of different businesses
const SIGNS = ['MỸ PHẨM A DÌN', 'SỬA XE ANH BẢY', 'PHỞ BÒ CÔ BA', 'CÀ PHÊ CHÚ TƯ', 'TẠP HÓA DÌ SÁU', 'BÁNH MÌ CÔ HAI', 'CƠM TẤM CÔ ÚT', 'HỚT TÓC THANH TÙNG', 'NHÀ THUỐC BÌNH AN', 'TRÀ SỮA BÉ NA', 'ĐIỆN THOẠI TÍ NỊ', 'BÚN CHẢ BÀ NĂM', 'GIẶT ỦI SẠCH THƠM', 'RỬA XE ANH TÁM', 'HOA TƯƠI CHỊ MƯỜI', 'KARAOKE SAO ĐÊM', 'TRÁI CÂY CÔ CHÍN', 'VĂN PHÒNG PHẨM HỌC TRÒ', 'CHÈ DÌ BẢY', 'HỦ TIẾU CHÚ CHÍN', 'SỬA KHÓA ÔNG SÁU', 'MAY ĐO CÔ LAN', 'NƯỚC MÍA ANH TƯ', 'PHỤ TÙNG XE HAI LÚA'];
const SIGN_COLS = [['#b3261e', '#fff3d0'], ['#0f4c9c', '#ffffff'], ['#0b6b3a', '#fff7c2'], ['#f2c230', '#5a1410'], ['#e9e4d8', '#b3261e'], ['#5b2a86', '#ffe9a8'], ['#d9581c', '#ffffff']];

function glass(x, gx, gy, gw, gh, rnd, lit = false) {
  const g = x.createLinearGradient(gx, gy, gx + gw * 0.4, gy + gh);
  if (lit) { g.addColorStop(0, '#6d5a3a'); g.addColorStop(1, '#3d3122'); }
  else { g.addColorStop(0, '#5f7c93'); g.addColorStop(0.5, '#2c3d4c'); g.addColorStop(1, '#1b262f'); }
  x.fillStyle = g; x.fillRect(gx, gy, gw, gh);
  x.fillStyle = 'rgba(255,255,255,0.10)';
  x.beginPath(); x.moveTo(gx, gy + gh * 0.55); x.lineTo(gx + gw * 0.7, gy); x.lineTo(gx + gw, gy); x.lineTo(gx, gy + gh * 0.95); x.fill();
  if (rnd() < 0.4) { x.fillStyle = 'rgba(230,222,200,0.55)'; x.fillRect(gx, gy, gw * (0.25 + rnd() * 0.3), gh); }
}
function stains(x, W, H, rnd, n = 26) {
  for (let i = 0; i < n; i++) {
    const sx = rnd() * W, sy = rnd() * H * 0.8, len = 30 + rnd() * 120;
    const g = x.createLinearGradient(0, sy, 0, sy + len);
    g.addColorStop(0, `rgba(40,36,28,${0.05 + rnd() * 0.12})`); g.addColorStop(1, 'rgba(40,36,28,0)');
    x.fillStyle = g; x.fillRect(sx, sy, 2 + rnd() * 7, len);
  }
}
// Vietnamese tube house. Canvas is 256 px wide; each floor 168 px; +40 px parapet.
export function shophouseTexture(seed, floors, aniso) {
  const rnd = mulberry(seed * 977 + floors);
  const W = 256, FH = 168, H = floors * FH + 40;
  const [c, x] = cv(W, H);
  x.fillStyle = '#f1eee6'; x.fillRect(0, 0, W, H);
  const vg = x.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(0,0,0,0.02)'); vg.addColorStop(1, 'rgba(0,0,0,0.14)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  const style = Math.floor(rnd() * 3);
  const frameCol = ['#3a3a3a', '#6b4a2e', '#e8e8e8', '#2f5d50', '#294a78'][Math.floor(rnd() * 5)];
  const shutterCol = ['#2f6b4f', '#7a4a2a', '#2c4f7c', '#8a8a86'][Math.floor(rnd() * 4)];
  // parapet
  x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, 0, W, 40);
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 36, W, 4);
  if (rnd() < 0.4) { x.fillStyle = '#9b4a32'; x.fillRect(0, 0, W, 16); for (let i = 0; i < W; i += 10) { x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(i, 0, 1.5, 16); } }
  for (let f = 0; f < floors - 1; f++) {
    const y0 = 40 + f * FH;
    x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(0, y0 + FH - 6, W, 6);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(0, y0 + FH - 9, W, 3);
    if (style === 0) {
      // balcony door + window
      x.fillStyle = frameCol; x.fillRect(26, y0 + 30, 96, 132);
      glass(x, 32, y0 + 36, 84, 126, rnd, rnd() < 0.15);
      x.fillStyle = frameCol; x.fillRect(72, y0 + 30, 5, 132);
      x.fillStyle = frameCol; x.fillRect(150, y0 + 44, 80, 78);
      glass(x, 155, y0 + 49, 70, 68, rnd);
      x.fillStyle = frameCol; x.fillRect(188, y0 + 44, 4, 78);
    } else if (style === 1) {
      // shuttered windows
      for (const wx of [30, 148]) {
        x.fillStyle = frameCol; x.fillRect(wx, y0 + 36, 78, 100);
        glass(x, wx + 5, y0 + 41, 68, 90, rnd, rnd() < 0.12);
        x.fillStyle = shutterCol;
        const open = rnd() < 0.5;
        x.fillRect(wx - (open ? 18 : 0), y0 + 36, open ? 18 : 39, 100);
        x.fillRect(wx + 78 - (open ? 0 : 39), y0 + 36, open ? 18 : 39, 100);
        x.fillStyle = 'rgba(0,0,0,0.22)';
        for (let ly = y0 + 40; ly < y0 + 134; ly += 6) { x.fillRect(wx - (open ? 18 : 0), ly, open ? 18 : 39, 1.5); x.fillRect(wx + 78 - (open ? 0 : 39), ly, open ? 18 : 39, 1.5); }
        x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(wx - 4, y0 + 136, 86, 5);
      }
    } else {
      // ribbon window
      x.fillStyle = frameCol; x.fillRect(22, y0 + 40, 212, 92);
      glass(x, 27, y0 + 45, 202, 82, rnd, rnd() < 0.12);
      x.fillStyle = frameCol;
      for (const mxp of [76, 126, 176]) x.fillRect(mxp, y0 + 40, 4, 92);
      x.fillRect(22, y0 + 72, 212, 3);
    }
  }
  // ground floor
  const gy = 40 + (floors - 1) * FH;
  const [bg, fg] = SIGN_COLS[Math.floor(rnd() * SIGN_COLS.length)];
  x.fillStyle = bg; x.fillRect(6, gy + 4, W - 12, 44);
  x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.strokeRect(6, gy + 4, W - 12, 44);
  rnd(); const word = SIGNS[(seed - 1 + SIGNS.length) % SIGNS.length];
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  let fs = 30; x.font = `800 ${fs}px "Arial Narrow", Arial, sans-serif`;
  while (x.measureText(word).width > W - 34 && fs > 12) { fs -= 2; x.font = `800 ${fs}px "Arial Narrow", Arial, sans-serif`; }
  x.fillText(word, W / 2, gy + 27);
  const shop = rnd();
  if (shop < 0.4) {
    // roller shutter, partly raised
    const up = rnd() < 0.5 ? 0 : 50 + rnd() * 50;
    x.fillStyle = '#17120e'; x.fillRect(16, gy + 54, W - 32, FH - 54);
    x.fillStyle = '#8e9296'; x.fillRect(16, gy + 54, W - 32, FH - 54 - up);
    x.fillStyle = 'rgba(0,0,0,0.25)';
    for (let ly = gy + 56; ly < gy + FH - up; ly += 7) x.fillRect(16, ly, W - 32, 2);
  } else {
    // open shop / glass front with goods
    const g = x.createLinearGradient(0, gy + 54, 0, gy + FH);
    g.addColorStop(0, '#2a2118'); g.addColorStop(1, '#0f0c09');
    x.fillStyle = g; x.fillRect(16, gy + 54, W - 32, FH - 54);
    for (let i = 0; i < 26; i++) {
      x.fillStyle = `hsl(${Math.floor(rnd() * 360)},${40 + rnd() * 40}%,${35 + rnd() * 30}%)`;
      x.fillRect(22 + rnd() * (W - 60), gy + 62 + Math.floor(rnd() * 4) * 24, 8 + rnd() * 16, 14);
    }
    x.fillStyle = 'rgba(240,220,170,0.10)'; x.fillRect(16, gy + 54, W - 32, 30);
    if (shop > 0.7) { x.strokeStyle = frameCol; x.lineWidth = 4; x.strokeRect(18, gy + 56, W - 36, FH - 58); x.beginPath(); x.moveTo(W / 2, gy + 56); x.lineTo(W / 2, gy + FH); x.stroke(); }
  }
  x.fillStyle = 'rgba(0,0,0,0.20)'; x.fillRect(0, gy + 50, 16, FH - 50); x.fillRect(W - 16, gy + 50, 16, FH - 50);
  x.fillStyle = 'rgba(60,56,50,0.5)'; x.fillRect(0, H - 8, W, 8);
  stains(x, W, H, rnd);
  grain(x, W, H, 10, rnd);
  return tex(c, { aniso });
}
const BIG = ['KHÁCH SẠN', 'CAO ỐC VĂN PHÒNG', 'TRUNG TÂM THƯƠNG MẠI', 'NGÂN HÀNG', 'CHUNG CƯ'];
export function midriseTexture(seed, floors, aniso) {
  const rnd = mulberry(seed * 131 + 3);
  const W = 512, FH = 76, H = floors * FH + 60;
  const [c, x] = cv(W, H);
  const glassy = rnd() < 0.5;
  x.fillStyle = glassy ? '#dfe3e6' : '#ece8df'; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,0.15)'; x.fillRect(0, 0, W, 60);
  x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(0, 56, W, 4);
  const bays = glassy ? 8 : 6, bw = (W - 24) / bays;
  for (let f = 0; f < floors - 1; f++) {
    const y0 = 60 + f * FH;
    for (let b = 0; b < bays; b++) {
      const bx = 12 + b * bw;
      if (glassy) glass(x, bx + 2, y0 + 6, bw - 4, FH - 10, rnd, rnd() < 0.08);
      else {
        glass(x, bx + 10, y0 + 14, bw - 20, FH - 34, rnd, rnd() < 0.1);
        x.fillStyle = 'rgba(0,0,0,0.14)'; x.fillRect(bx + 8, y0 + FH - 20, bw - 16, 4);
        if (rnd() < 0.3) { x.fillStyle = '#d8d8d4'; x.fillRect(bx + bw / 2 - 12, y0 + FH - 16, 24, 12); x.fillStyle = 'rgba(0,0,0,0.3)'; x.fillRect(bx + bw / 2 - 9, y0 + FH - 13, 18, 2); }
      }
    }
    x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, y0 + FH - 3, W, 3);
  }
  const gy = 60 + (floors - 1) * FH;
  x.fillStyle = '#1d232a'; x.fillRect(0, gy, W, FH);
  for (let b = 0; b < 6; b++) glass(x, 14 + b * 82, gy + 26, 74, FH - 30, rnd, rnd() < 0.5);
  x.fillStyle = ['#12365f', '#7a1c18', '#1f4d3a', '#2b2b2e'][Math.floor(rnd() * 4)]; x.fillRect(60, gy - 2, W - 120, 26);
  x.fillStyle = '#f4f1e8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 19px Arial, sans-serif';
  x.fillText(BIG[Math.floor(rnd() * BIG.length)], W / 2, gy + 12);
  stains(x, W, H, rnd, 30);
  grain(x, W, H, 8, rnd);
  return tex(c, { aniso });
}
export function towerTexture() {
  const [c, x] = cv(128, 128), rnd = mulberry(77);
  x.fillStyle = '#aab3bb'; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const v = 70 + Math.floor(rnd() * 50);
    x.fillStyle = `rgb(${v},${v + 14},${v + 28})`;
    x.fillRect(i * 32 + 4, j * 32 + 5, 24, 20);
  }
  return tex(c, { repeat: true, aniso: 2 });
}

/* ---------------- SKY ---------------- */
// Equirect sky for a BackSide sphere. sunUV = [u, v] on the sphere; th = world theme.
export function skyTexture(sunUV, th) {
  const W = 2048, H = 1024, rnd = mulberry(3);
  const [c, x] = cv(W, H);
  const g = x.createLinearGradient(0, 0, 0, H);
  for (const [t, col] of th.sky) g.addColorStop(t, col);
  const gr = th.ground || ['#d9d6cc', '#8f8b82'];
  g.addColorStop(0.505, gr[0]); g.addColorStop(1, gr[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (th.stars) for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.7})`; const r = rnd() < 0.08 ? 1.6 : 0.9; x.fillRect(rnd() * W, rnd() * H * 0.47, r, r); }
  const sx = sunUV[0] * W, sy = (1 - sunUV[1]) * H, SR = th.glowR || 420, A = th.glowA ?? 1;
  for (const dx of [-W, 0, W]) {
    const sg = x.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, SR);
    sg.addColorStop(0, `rgba(${th.glow},${A})`); sg.addColorStop(th.stars ? 0.14 : 0.03, `rgba(${th.glow},${0.95 * A})`);
    sg.addColorStop(th.stars ? 0.2 : 0.12, `rgba(${th.glow},${0.35 * A})`); sg.addColorStop(1, `rgba(${th.glow},0)`);
    x.fillStyle = sg; x.fillRect(sx + dx - SR, sy - SR, SR * 2, SR * 2);
  }
  const CA = th.cloudA ?? 1;
  for (let k = 0; k < 34; k++) {
    const cx0 = rnd() * W, cy0 = H * (0.12 + rnd() * 0.3), sc = 0.5 + rnd() * 1.1;
    for (let i = 0; i < 26; i++) {
      const px = cx0 + (rnd() - 0.5) * 260 * sc, py = cy0 + (rnd() - 0.5) * 46 * sc, r = (24 + rnd() * 52) * sc;
      for (const dx of [-W, 0, W]) {
        const cg = x.createRadialGradient(px + dx, py - r * 0.2, 0, px + dx, py, r);
        cg.addColorStop(0, `rgba(${th.cloud},${Math.min(1, 0.30 * CA)})`); cg.addColorStop(0.6, `rgba(${th.cloud},${Math.min(1, 0.12 * CA)})`); cg.addColorStop(1, `rgba(${th.cloud},0)`);
        x.fillStyle = cg; x.fillRect(px + dx - r, py - r, r * 2, r * 2);
      }
    }
  }
  const hz = x.createLinearGradient(0, H * 0.40, 0, H * 0.5);
  hz.addColorStop(0, `rgba(${th.haze},0)`); hz.addColorStop(1, `rgba(${th.haze},0.45)`);
  x.fillStyle = hz; x.fillRect(0, H * 0.40, W, H * 0.1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------------- DECALS & MISC ---------------- */
export function zebraTexture() {
  const [c, x] = cv(512, 128), rnd = mulberry(21);
  x.clearRect(0, 0, 512, 128);
  for (let i = 0; i < 16; i++) { x.fillStyle = 'rgba(236,236,230,0.9)'; x.fillRect(i * 32 + 6, 8, 19, 112); }
  for (let i = 0; i < 900; i++) { x.clearRect(rnd() * 512, rnd() * 128, 1 + rnd() * 4, 1 + rnd() * 6); }
  return tex(c, { aniso: 8 });
}
export function checkerTexture() {
  const [c, x] = cv(512, 64);
  for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#ececec' : '#18181a'; x.fillRect(i * 16, j * 16, 16, 16); }
  return tex(c, { aniso: 8 });
}
export function manholeTexture() {
  const [c, x] = cv(128, 128);
  x.clearRect(0, 0, 128, 128);
  x.fillStyle = '#2e2c2a'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
  x.strokeStyle = '#55524d'; x.lineWidth = 4; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.stroke();
  x.strokeStyle = '#4a4743'; x.lineWidth = 3;
  for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(64 + i * 13, 24); x.lineTo(64 + i * 13, 104); x.stroke(); }
  return tex(c, { aniso: 4 });
}
export function arrowTexture() {
  const [c, x] = cv(128, 256);
  x.clearRect(0, 0, 128, 256);
  x.fillStyle = 'rgba(236,236,230,0.85)';
  x.beginPath(); x.moveTo(64, 10); x.lineTo(112, 96); x.lineTo(80, 96); x.lineTo(80, 246); x.lineTo(48, 246); x.lineTo(48, 96); x.lineTo(16, 96); x.closePath(); x.fill();
  return tex(c, { aniso: 8 });
}
export function bannerTexture() {
  const [c, x] = cv(1024, 128);
  x.fillStyle = '#12365f'; x.fillRect(0, 0, 1024, 128);
  x.fillStyle = '#f2c230'; x.fillRect(0, 0, 1024, 10); x.fillRect(0, 118, 1024, 10);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#f4f1e8' : '#18181a'; x.fillRect(i * 16 + 14, j * 16 + 32, 16, 16); x.fillRect(1024 - 142 + i * 16, j * 16 + 32, 16, 16); }
  x.fillStyle = '#f4f1e8'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 64px Arial, sans-serif';
  x.fillText('XUẤT PHÁT  ·  VỀ ĐÍCH', 512, 68);
  return tex(c, { aniso: 8 });
}
export function dotTexture() {
  const [c, x] = cv(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function blobTexture() {
  const [c, x] = cv(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(0.6, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}

export function plasterTexture(aniso) {
  const W = 256, H = 256, rnd = mulberry(41);
  const [c, x] = cv(W, H);
  x.fillStyle = '#f0ede6'; x.fillRect(0, 0, W, H);
  const vg = x.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(60,54,44,0.16)'); vg.addColorStop(0.12, 'rgba(0,0,0,0)'); vg.addColorStop(0.8, 'rgba(0,0,0,0.03)'); vg.addColorStop(1, 'rgba(50,46,40,0.25)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);
  blotches(x, W, H, 10, rnd, true, 110, 0.07);
  for (let i = 0; i < 40; i++) {
    const sx = rnd() * W, len = 40 + rnd() * 170;
    const g = x.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, `rgba(48,42,34,${0.08 + rnd() * 0.14})`); g.addColorStop(1, 'rgba(48,42,34,0)');
    x.fillStyle = g; x.fillRect(sx, 0, 2 + rnd() * 6, len);
  }
  for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(120,112,100,${0.10 + rnd() * 0.1})`; x.fillRect(rnd() * W, rnd() * H, 30 + rnd() * 60, 20 + rnd() * 40); }
  grain(x, W, H, 12, rnd);
  return tex(c, { aniso });
}

/* ---------- natural ground: grass, paddy fields, sand, rock ---------- */
export function landTexture(kind, aniso) {
  const W = 512, H = 512, rnd = mulberry({ grass: 71, paddy: 72, sand: 73, rock: 74, scrub: 75, dirt: 76 }[kind] || 70);
  const [c, x] = cv(W, H);
  const base = { grass: '#5f8a3c', paddy: '#6f9a3e', sand: '#dcc79a', rock: '#8a8478', scrub: '#72794f', dirt: '#8f7b5c' }[kind];
  x.fillStyle = base; x.fillRect(0, 0, W, H);
  if (kind === 'paddy') {
    const cols = ['#7fae42', '#6a9a3a', '#8cb54a', '#a9b84e', '#c9bf5a', '#5c8f3c', '#77a845', '#4f8a52'];
    let yy = 0;
    while (yy < H) { const hh = 70 + Math.floor(rnd() * 70); let xx = 0; while (xx < W) { const ww = 80 + Math.floor(rnd() * 110); x.fillStyle = cols[Math.floor(rnd() * cols.length)]; x.fillRect(xx + 3, yy + 3, ww - 6, hh - 6); x.globalAlpha = 0.16; x.strokeStyle = '#2f4a22'; x.lineWidth = 1; for (let r = yy + 8; r < yy + hh - 4; r += 5) { x.beginPath(); x.moveTo(xx + 5, r); x.lineTo(xx + ww - 5, r); x.stroke(); } x.globalAlpha = 1; xx += ww; } yy += hh; }
    x.globalAlpha = 0.5; x.fillStyle = '#6b5a3c'; for (let i = 0; i < 0; i++) x.fillRect(0, 0, 1, 1); x.globalAlpha = 1;
  } else if (kind === 'rock') {
    for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(${rnd() < 0.5 ? '40,36,30' : '190,184,170'},${0.12 + rnd() * 0.18})`; x.lineWidth = 1 + rnd() * 5; x.beginPath(); const y0 = rnd() * H; x.moveTo(0, y0); for (let xx = 0; xx <= W; xx += 32) x.lineTo(xx, y0 + (rnd() - 0.5) * 26); x.stroke(); }
    for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(70,96,52,${0.1 + rnd() * 0.25})`; x.beginPath(); x.ellipse(rnd() * W, rnd() * H, 10 + rnd() * 40, 6 + rnd() * 16, rnd() * 3, 0, 7); x.fill(); }
  } else if (kind === 'sand') {
    x.globalAlpha = 0.1; x.strokeStyle = '#a8905e'; for (let i = 0; i < 60; i++) { const y0 = rnd() * H; x.beginPath(); x.moveTo(0, y0); for (let xx = 0; xx <= W; xx += 16) x.lineTo(xx, y0 + Math.sin(xx * 0.05 + i) * 3); x.stroke(); } x.globalAlpha = 1;
  } else {
    for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '40,70,28' : '150,180,90'},${0.08 + rnd() * 0.14})`; const r = 2 + rnd() * 7; x.fillRect(rnd() * W, rnd() * H, r, r * (0.5 + rnd())); }
  }
  blotches(x, W, H, 18, rnd, true, 110, 0.07); blotches(x, W, H, 10, rnd, false, 90, 0.06);
  grain(x, W, H, 14, rnd);
  return tex(c, { repeat: true, aniso });
}
// Tileable ripple normal map for the sea.
export function waterNormalTexture() {
  const N = 128, [c, x] = cv(N, N), img = x.createImageData(N, N), TAU = Math.PI * 2;
  const waves = [[1, 2, 0.5, 0], [3, 1, 0.3, 1.3], [-2, 3, 0.28, 2.1], [5, -2, 0.16, 0.7], [4, 6, 0.12, 3.3], [-7, 3, 0.09, 4.2]];
  const hgt = (u, v) => { let h = 0; for (const [a, b, amp, ph] of waves) h += amp * Math.sin(TAU * (a * u + b * v) + ph); return h; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, e = 1 / N, dx = (hgt(u + e, v) - hgt(u - e, v)) * 1.6, dy = (hgt(u, v + e) - hgt(u, v - e)) * 1.6, l = Math.hypot(dx, dy, 1), k = (j * N + i) * 4;
    img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = tex(c, { repeat: true, aniso: 4 }); t.colorSpace = THREE.NoColorSpace; return t;
}

/* ---------- Vietnamese road signs (QCVN 41 shapes and colours), 6 x 3 atlas ---------- */
export const SIGN = { v50: 0, v60: 1, v80: 2, noPass: 3, noPark: 4, curveR: 5, curveL: 6, winding: 7, ped: 8, kids: 9, cattle: 10, works: 11, slip: 12, cross: 13, steep: 14, fuel: 15, food: 16, zebra: 17 };
export function signAtlas() {
  const S = 128, [c, x] = cv(S * 6, S * 3);
  const at = (i, fn) => { x.save(); x.translate((i % 6) * S + S / 2, Math.floor(i / 6) * S + S / 2); x.lineJoin = 'round'; x.lineCap = 'round'; fn(); x.restore(); };
  const ring = (fn) => () => { x.fillStyle = '#d7261e'; x.beginPath(); x.arc(0, 0, 60, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 46, 0, 7); x.fill(); fn(); };
  const num = (t) => ring(() => { x.fillStyle = '#111'; x.font = '900 58px Arial,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 0, 4); });
  const tri = (fn) => () => { const P = [[0, -58], [62, 52], [-62, 52]]; x.beginPath(); x.moveTo(...P[0]); x.lineTo(...P[1]); x.lineTo(...P[2]); x.closePath(); x.fillStyle = '#d7261e'; x.strokeStyle = '#d7261e'; x.lineWidth = 8; x.fill(); x.stroke(); x.beginPath(); x.moveTo(0, -38); x.lineTo(44, 42); x.lineTo(-44, 42); x.closePath(); x.fillStyle = '#ffd21f'; x.fill(); x.strokeStyle = '#111'; x.fillStyle = '#111'; x.lineWidth = 7; fn(); };
  const blue = (fn) => () => { x.fillStyle = '#fff'; x.fillRect(-54, -60, 108, 120); x.fillStyle = '#1657a8'; x.fillRect(-49, -55, 98, 110); x.fillStyle = '#fff'; x.fillRect(-32, -40, 64, 64); x.fillStyle = '#111'; x.strokeStyle = '#111'; x.lineWidth = 6; fn(); };
  const car = (cx, col) => { x.fillStyle = col; x.fillRect(cx - 13, -4, 26, 12); x.fillRect(cx - 8, -13, 16, 10); x.beginPath(); x.arc(cx - 7, 10, 4, 0, 7); x.arc(cx + 7, 10, 4, 0, 7); x.fill(); };
  const man = (cx, cy, k = 1) => { x.beginPath(); x.arc(cx, cy - 14 * k, 4.5 * k, 0, 7); x.fill(); x.lineWidth = 5 * k; x.beginPath(); x.moveTo(cx, cy - 9 * k); x.lineTo(cx - 1 * k, cy + 3 * k); x.lineTo(cx - 7 * k, cy + 15 * k); x.moveTo(cx - 1 * k, cy + 3 * k); x.lineTo(cx + 7 * k, cy + 15 * k); x.moveTo(cx - 8 * k, cy - 1 * k); x.lineTo(cx, cy - 6 * k); x.lineTo(cx + 8 * k, cy); x.stroke(); };
  at(0, num('50')); at(1, num('60')); at(2, num('80'));
  at(3, ring(() => { car(-15, '#d7261e'); car(15, '#111'); }));
  at(4, () => { x.fillStyle = '#d7261e'; x.beginPath(); x.arc(0, 0, 60, 0, 7); x.fill(); x.fillStyle = '#1657a8'; x.beginPath(); x.arc(0, 0, 47, 0, 7); x.fill(); x.strokeStyle = '#d7261e'; x.lineWidth = 12; x.beginPath(); x.moveTo(-33, -33); x.lineTo(33, 33); x.stroke(); });
  const curve = (sg) => tri(() => { x.beginPath(); x.moveTo(-8 * sg, 34); x.lineTo(-8 * sg, 14); x.quadraticCurveTo(-8 * sg, -4, 12 * sg, -6); x.stroke(); x.beginPath(); x.moveTo(8 * sg, -17); x.lineTo(22 * sg, -6); x.lineTo(8 * sg, 5); x.closePath(); x.fill(); });
  at(5, curve(1)); at(6, curve(-1));
  at(7, tri(() => { x.beginPath(); x.moveTo(-6, 34); x.bezierCurveTo(-6, 18, 14, 22, 12, 8); x.bezierCurveTo(10, -6, -10, 0, -6, -18); x.stroke(); }));
  at(8, tri(() => { man(0, 12, 1.1); }));
  at(9, tri(() => { man(-10, 16, 0.85); man(11, 12, 1.05); }));
  at(10, tri(() => { x.fillRect(-18, 2, 34, 15); x.fillRect(12, -6, 12, 12); x.fillRect(-16, 15, 5, 16); x.fillRect(8, 15, 5, 16); x.lineWidth = 4; x.beginPath(); x.moveTo(15, -6); x.lineTo(11, -13); x.moveTo(22, -6); x.lineTo(26, -13); x.stroke(); }));
  at(11, tri(() => { man(-10, 10, 0.95); x.beginPath(); x.moveTo(6, 26); x.lineTo(22, 26); x.lineTo(14, 8); x.closePath(); x.fill(); x.lineWidth = 4; x.beginPath(); x.moveTo(-4, 4); x.lineTo(12, 18); x.stroke(); }));
  at(12, tri(() => { car(0, '#111'); x.lineWidth = 4; for (const sg of [-1, 1]) { x.beginPath(); x.moveTo(sg * 8, 18); x.bezierCurveTo(sg * 14, 24, sg * 2, 28, sg * 9, 36); x.stroke(); } }));
  at(13, tri(() => { x.lineWidth = 11; x.beginPath(); x.moveTo(0, -14); x.lineTo(0, 34); x.moveTo(-22, 12); x.lineTo(22, 12); x.stroke(); }));
  at(14, tri(() => { x.beginPath(); x.moveTo(-30, 2); x.lineTo(30, 34); x.lineTo(-30, 34); x.closePath(); x.fill(); x.font = '900 22px Arial'; x.textAlign = 'center'; x.fillText('10%', 6, 6); }));
  at(15, blue(() => { x.fillRect(-16, -26, 22, 40); x.fillStyle = '#fff'; x.fillRect(-12, -22, 14, 12); x.strokeStyle = '#111'; x.lineWidth = 5; x.beginPath(); x.moveTo(6, -6); x.lineTo(16, -6); x.lineTo(16, 12); x.stroke(); x.fillStyle = '#111'; x.fillRect(-20, 14, 30, 5); }));
  at(16, blue(() => { x.lineWidth = 5; x.beginPath(); x.moveTo(-12, -28); x.lineTo(-12, 16); x.moveTo(-19, -28); x.lineTo(-19, -12); x.lineTo(-5, -12); x.lineTo(-5, -28); x.stroke(); x.beginPath(); x.ellipse(13, -16, 7, 13, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(13, -4); x.lineTo(13, 16); x.stroke(); }));
  at(17, () => { x.fillStyle = '#fff'; x.fillRect(-58, -58, 116, 116); x.fillStyle = '#1657a8'; x.fillRect(-53, -53, 106, 106); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -42); x.lineTo(44, 40); x.lineTo(-44, 40); x.closePath(); x.fill(); x.fillStyle = '#111'; x.strokeStyle = '#111'; man(0, 12, 1.05); });
  const t = tex(c, { aniso: 8 }); return t;
}
