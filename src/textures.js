import * as THREE from '../vendor/three.module.js';

/* =========================================================
   Procedural textures — shared by characters, city and AR.
   ========================================================= */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvasTexture(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  tex.anisotropy = opts.anisotropy || 4;
  return tex;
}

/* Mottled neutral texture: multiplied by material colour to break flat surfaces. */
export function makeSurfaceTexture({
  size = 128, base = 205, variance = 18, seed = 1, repeat = null,
  speck = 0.18, blotches = 10, veins = 0, scratches = 0, weave = false,
} = {}) {
  const r = mulberry32(seed);
  return makeCanvasTexture(size, size, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let v = base + (r() - 0.5) * variance * 2;
        if (weave) {
          const wv = (x % 4 === 0 ? -10 : 0) + (y % 4 === 0 ? 10 : 0);
          v += wv;
        }
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // soft dark blotches / grime
    for (let i = 0; i < blotches; i++) {
      const x = r() * w, y = r() * h, rad = 8 + r() * 28;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(0,0,0,${0.05 + r() * 0.14})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // speckles
    const count = Math.floor(w * h * speck * 0.05);
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h;
      ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.12)';
      ctx.fillRect(x, y, 1 + r() * 1.5, 1 + r() * 1.5);
    }
    // veins / scratches
    ctx.lineWidth = 1;
    for (let i = 0; i < veins; i++) {
      ctx.strokeStyle = `rgba(18,16,22,${0.12 + r() * 0.16})`;
      ctx.beginPath();
      let x = r() * w, y = r() * h;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 26; y += (r() - 0.5) * 26; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    for (let i = 0; i < scratches; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${0.06 + r() * 0.1})`;
      ctx.beginPath();
      const x = r() * w, y = r() * h, l = 6 + r() * 24, a = r() * 3.14;
      ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  }, { repeat: repeat || undefined });
}

/* Concrete facade with floor seams, grime streaks and cracks. */
export function concreteFacadeTexture(seed = 1) {
  const r = mulberry32(seed);
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let v = 148 + (r() - 0.5) * 34;
        // lower part slightly darker & dirtier
        v -= (y / h) * 26;
        d[i] = v; d[i + 1] = v; d[i + 2] = v + 2; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // floor seams
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = 'rgba(8,10,14,0.42)';
      ctx.fillRect(0, y, w, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y + 3, w, 1);
    }
    // vertical panel joins
    for (let x = 0; x < w; x += 86) {
      ctx.fillStyle = 'rgba(8,10,14,0.22)';
      ctx.fillRect(x, 0, 2, h);
    }
    // grime streaks running down from seams
    for (let i = 0; i < 110; i++) {
      const x = r() * w;
      const y0 = Math.floor(r() * (h / 64)) * 64;
      const len = 18 + r() * 90;
      const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
      g.addColorStop(0, `rgba(8,10,12,${0.12 + r() * 0.2})`);
      g.addColorStop(1, 'rgba(8,10,12,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y0, 2 + r() * 5, len);
    }
    // dark water stains
    for (let i = 0; i < 18; i++) {
      const x = r() * w, y = r() * h, rad = 14 + r() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(10,12,14,${0.1 + r() * 0.14})`);
      g.addColorStop(1, 'rgba(10,12,14,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // cracks
    ctx.strokeStyle = 'rgba(8,9,12,0.5)';
    for (let i = 0; i < 9; i++) {
      ctx.lineWidth = 0.7 + r() * 1.1;
      ctx.beginPath();
      let x = r() * w, y = r() * h;
      ctx.moveTo(x, y);
      const steps = 5 + Math.floor(r() * 5);
      for (let k = 0; k < steps; k++) {
        x += (r() - 0.5) * 34; y += 8 + r() * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });
}

export function asphaltTexture() {
  const r = mulberry32(77);
  return makeCanvasTexture(512, 512, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const v = 40 + (r() - 0.5) * 24;
        d[i] = v; d[i + 1] = v + 2; d[i + 2] = v + 5; d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // aggregate
    for (let i = 0; i < 5200; i++) {
      const v = 40 + Math.floor(r() * 75);
      ctx.fillStyle = `rgba(${v},${v + 2},${v + 5},${0.25 + r() * 0.35})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    // patched repairs
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(${r() > 0.5 ? 20 : 250},${r() > 0.5 ? 22 : 250},${r() > 0.5 ? 26 : 250},0.035)`;
      ctx.fillRect(r() * w, r() * h, 60 + r() * 150, 30 + r() * 90);
    }
    // oil stains
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = r() * h, rad = 10 + r() * 34;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(4,6,9,0.32)');
      g.addColorStop(1, 'rgba(4,6,9,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // cracks
    ctx.strokeStyle = 'rgba(4,5,8,0.7)';
    for (let i = 0; i < 16; i++) {
      ctx.lineWidth = 0.7 + r() * 1.6;
      ctx.beginPath();
      let x = r() * w, y = r() * h;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 76; y += (r() - 0.5) * 76; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // faded small debris / gravel
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = `rgba(120,116,106,${0.08 + r() * 0.14})`;
      const s = 1 + r() * 2.4;
      ctx.fillRect(r() * w, r() * h, s, s);
    }
  }, { repeat: [12, 3] });
}

export function sidewalkTexture() {
  const r = mulberry32(31);
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = 118 + (r() - 0.5) * 30;
      d[i] = v; d[i + 1] = v + 1; d[i + 2] = v + 3; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = 'rgba(8,10,12,0.45)'; ctx.fillRect(0, y, w, 2);
    }
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = 'rgba(8,10,12,0.4)'; ctx.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, rad = 8 + r() * 26;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(6,8,10,0.22)'); g.addColorStop(1, 'rgba(6,8,10,0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    ctx.strokeStyle = 'rgba(8,9,12,0.5)';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = 0.8 + r();
      ctx.beginPath();
      let x = r() * w, y = r() * h;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }, { repeat: [9, 1] });
}

/* Lamellar armour plate: horizontal lacing rows with small cords and scuffs. */
export function lamellarTexture(repeat = [2, 2]) {
  const r = mulberry32(9);
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#d7d7d7'); g.addColorStop(1, '#bdbdbd');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const rows = 8;
    for (let i = 0; i < rows; i++) {
      const y = (i / rows) * h;
      ctx.fillStyle = 'rgba(8,8,10,0.5)'; ctx.fillRect(0, y, w, 2.5);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(0, y + 2.5, w, 1.5);
      // lacing pairs
      for (let x = 6; x < w; x += 16) {
        ctx.fillStyle = 'rgba(30,12,12,0.65)';
        ctx.fillRect(x, y + 4, 2.5, 6);
        ctx.fillRect(x + 7, y + 4, 2.5, 6);
      }
    }
    for (let i = 0; i < 34; i++) {
      ctx.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      const x = r() * w, y = r() * h, l = 4 + r() * 14;
      ctx.moveTo(x, y); ctx.lineTo(x + l, y + (r() - 0.5) * 5);
      ctx.stroke();
    }
  }, { repeat });
}

/* Tsuka-ito handle wrap: diamond pattern. */
export function handleWrapTexture() {
  return makeCanvasTexture(64, 128, (ctx, w, h) => {
    ctx.fillStyle = '#1c1012'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7a2b22'; ctx.lineWidth = 5;
    const step = 20;
    for (let y = -w; y < h + w; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + w * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w, y); ctx.lineTo(0, y + w * 0.55); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(235,215,190,0.65)';
    for (let y = 8; y < h; y += step) {
      for (let x = 0; x < w; x += 16) {
        ctx.beginPath();
        ctx.ellipse(x + 8, y + (x % 32 === 0 ? 2 : -2), 2.2, 3.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let i = 0; i < 40; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 2, 1);
  }, { repeat: [1, 2] });
}

/* Bark for dead trees. */
export function barkTexture() {
  return makeCanvasTexture(128, 128, (ctx, w, h) => {
    const r = mulberry32(17);
    ctx.fillStyle = '#57514a'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const x = r() * w;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(10,10,12,0.5)' : 'rgba(120,110,96,0.25)';
      ctx.lineWidth = 1 + r() * 2;
      ctx.beginPath(); ctx.moveTo(x, 0);
      let xx = x;
      for (let y = 0; y < h; y += 12) { xx += (r() - 0.5) * 6; ctx.lineTo(xx, y); }
      ctx.stroke();
    }
  }, { repeat: [1, 3] });
}

const glowCache = {};
export function glowTexture(hex) {
  if (glowCache[hex]) return glowCache[hex];
  const col = new THREE.Color(hex);
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
  const tex = makeCanvasTexture(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, `rgba(${r},${g},${b},0.85)`);
    grad.addColorStop(0.5, `rgba(${r},${g},${b},0.28)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  });
  glowCache[hex] = tex;
  return tex;
}

let smokeTexCache = null;
export function smokeTexture() {
  if (smokeTexCache) return smokeTexCache;
  const r = mulberry32(55);
  smokeTexCache = makeCanvasTexture(128, 128, (ctx, w, h) => {
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, 'rgba(70,66,64,0.55)');
    grad.addColorStop(0.5, 'rgba(56,54,54,0.28)');
    grad.addColorStop(1, 'rgba(40,40,42,0)');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      const x = 30 + r() * 68, y = 30 + r() * 68, rad = 8 + r() * 22;
      const g2 = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g2.addColorStop(0, `rgba(20,20,22,${0.12 + r() * 0.16})`);
      g2.addColorStop(1, 'rgba(20,20,22,0)');
      ctx.fillStyle = g2; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
  return smokeTexCache;
}
