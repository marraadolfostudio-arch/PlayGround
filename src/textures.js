import * as THREE from '../vendor/three.module.js';
import { mulberry32 } from './noise.js';
import { T, TILE_COLS, TILE_ROWS, TILE_PX, BLOCKS, B } from './blocks.js';

/* =========================================================
   Procedural 32x32 pixel-art tiles packed into one atlas.
   No external images: every texture is painted on canvas.
   ========================================================= */

const S = 32;
const hexCache = new Map();
function parseHex(hex) {
  let v = hexCache.get(hex);
  if (!v) {
    const h = hex.replace('#', '');
    v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    hexCache.set(hex, v);
  }
  return v;
}

function makeTile(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const data = img.data;
  const px = (x, y, hex, a = 255) => {
    if (x < 0 || y < 0 || x >= S || y >= S) return;
    const i = (y * S + x) * 4;
    const rgb = parseHex(hex);
    data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = a;
  };
  const get = (x, y) => {
    const i = ((y & 31) * S + (x & 31)) * 4;
    return [data[i], data[i + 1], data[i + 2], data[i + 3]];
  };
  draw(px, get);
  ctx.putImageData(img, 0, 0);
  return c;
}

function pick(arr, r) { return arr[Math.max(0, Math.min(arr.length - 1, Math.floor(r * arr.length)))]; }

function noiseField(px, rng, palette, scale = 4, jitter = 0.16) {
  const g = Math.ceil(S / scale) + 2;
  const grid = [];
  for (let i = 0; i < g * g; i++) grid.push(rng());
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const gx = x / scale, gy = y / scale;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0;
      const s = (t) => t * t * (3 - 2 * t);
      const v00 = grid[y0 * g + x0], v10 = grid[y0 * g + x0 + 1];
      const v01 = grid[(y0 + 1) * g + x0], v11 = grid[(y0 + 1) * g + x0 + 1];
      const v = (v00 + (v10 - v00) * s(fx)) * (1 - s(fy)) + (v01 + (v11 - v01) * s(fx)) * s(fy);
      const fin = Math.max(0, Math.min(0.999, v + (rng() - 0.5) * jitter * 2));
      px(x, y, palette[Math.floor(fin * palette.length)]);
    }
  }
}

function drawOre(px, get, rng, palette) {
  const spots = [];
  const count = 5;
  for (let i = 0; i < count; i++) spots.push([4 + rng() * 23, 4 + rng() * 23, 2.2 + rng() * 1.8]);
  const mask = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) mask[i] = 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let best = 99, si = 0;
      for (let k = 0; k < spots.length; k++) {
        const dx = x - spots[k][0], dy = y - spots[k][1];
        const d = Math.sqrt(dx * dx + dy * dy) / spots[k][2] + (rng() - 0.5) * 0.18;
        if (d < best) { best = d; si = k; }
      }
      if (best < 1) {
        if (best < 0.42) px(x, y, palette[2]);
        else if (rng() < 0.72) px(x, y, palette[Math.floor(rng() * 2)]);
        else px(x, y, palette[0], 255);
      }
    }
  }
}

const PAINTERS = [];

PAINTERS[T.GRASS_TOP] = makeTile((px, get) => {
  const r = mulberry32(101);
  const pal = ['#5b9c3a', '#64a842', '#6fb24a', '#569237', '#78bb51', '#4f8a32', '#6bab46'];
  noiseField(px, r, pal, 4, 0.22);
  for (let i = 0; i < 40; i++) {
    const x = (r() * S) | 0, y = (r() * S) | 0;
    px(x, y, r() < 0.5 ? '#88c95d' : '#4a822e');
  }
});

PAINTERS[T.DIRT] = makeTile((px) => {
  const r = mulberry32(102);
  noiseField(px, r, ['#7a5537', '#835c3d', '#8b6444', '#6f4c31', '#916a49', '#80593a'], 4, 0.24);
  for (let i = 0; i < 26; i++) {
    const x = (r() * S) | 0, y = (r() * S) | 0;
    px(x, y, r() < 0.4 ? '#a17a56' : '#5e4029');
    if (r() < 0.3) px(x + 1, y, '#64452d');
  }
});

PAINTERS[T.GRASS_SIDE] = makeTile((px) => {
  const r = mulberry32(103);
  const dirt = ['#7a5537', '#835c3d', '#8b6444', '#6f4c31', '#916a49', '#80593a'];
  const green = ['#5b9c3a', '#64a842', '#6fb24a', '#569237', '#78bb51'];
  const g = [];
  for (let x = 0; x < S; x++) g.push(4 + Math.floor(r() * 5));
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let d = g[x];
      if (g[(x + 1) & 31] > d) d += r() < 0.55 ? g[(x + 1) & 31] - d - 1 : 0;
      if (y < d) px(x, y, pick(green, r()));
      else if (y === d && r() < 0.35) px(x, y, '#4f8a32');
      else px(x, y, pick(dirt, r()));
    }
  }
  for (let i = 0; i < 16; i++) px((r() * S) | 0, 8 + ((r() * 22) | 0), r() < 0.5 ? '#9a7250' : '#5c3f29');
});

PAINTERS[T.STONE] = makeTile((px) => {
  const r = mulberry32(104);
  noiseField(px, r, ['#7f7f82', '#88888b', '#909093', '#77777a', '#858589', '#8c8c8f'], 5, 0.2);
  for (let i = 0; i < 7; i++) {
    let x = 2 + r() * 27, y = 2 + r() * 27;
    const len = 3 + r() * 4;
    for (let k = 0; k < len; k++) {
      px(x | 0, y | 0, '#68686b');
      px((x | 0) + 1, (y | 0) - 1, '#9b9b9e');
      x += 0.7; y += r() < 0.5 ? 0.5 : -0.3;
    }
  }
});

function cobblePainter(mossy) {
  return makeTile((px) => {
    const r = mulberry32(mossy ? 132 : 105);
    const seeds = [
      [5, 5, 1.0], [16, 4, 0.92], [27, 7, 1.05], [9, 15, 0.96], [21, 15, 1.06],
      [29, 20, 0.9], [4, 26, 1.02], [15, 25, 0.94], [25, 28, 1.0], [15, 19, 0.9],
    ];
    for (let i = 0; i < seeds.length; i++) {
      seeds[i][0] += (r() - 0.5) * 2;
      seeds[i][1] += (r() - 0.5) * 2;
    }
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        let d1 = 99, d2 = 99, k1 = 0;
        for (let k = 0; k < seeds.length; k++) {
          let dx = Math.abs(x - seeds[k][0]), dy = Math.abs(y - seeds[k][1]);
          dx = Math.min(dx, 32 - dx); dy = Math.min(dy, 32 - dy);
          const d = Math.sqrt(dx * dx + dy * dy) / seeds[k][2];
          if (d < d1) { d2 = d1; d1 = d; k1 = k; } else if (d < d2) d2 = d;
        }
        const edge = d2 - d1;
        let col;
        if (edge < 1.25) col = r() < 0.5 ? '#525254' : '#5e5e61';
        else {
          const v = 0.82 + (k1 % 3) * 0.07 + (r() - 0.5) * 0.12;
          const base = [128, 128, 132];
          col = `rgb(${(base[0] * v) | 0},${(base[1] * v) | 0},${(base[2] * v) | 0})`;
        }
        if (mossy) {
          const m = Math.sin(x * 0.33 + y * 0.17) + Math.sin(y * 0.41 - x * 0.11) + (r() - 0.5) * 1.2;
          if (m > 0.55 && edge > 1.2) col = pick(['#4f7f36', '#5f923f', '#426d2e', '#6ba047'], r());
          else if (m > 0.4 && edge <= 1.25) col = '#3e5d2f';
        }
        px(x, y, col.startsWith('#') ? col : '#808084');
        if (!col.startsWith('#')) {
          // parse rgb() color manually into image data by drawing via get? px only accepts hex, so set directly
          const m = col.match(/\d+/g);
          const idx = (y * S + x) * 4;
          // overriding via canvas pixel helper is not exposed; encode hex instead
          const hr = (+m[0]).toString(16).padStart(2, '0');
          const hg = (+m[1]).toString(16).padStart(2, '0');
          const hb = (+m[2]).toString(16).padStart(2, '0');
          px(x, y, `#${hr}${hg}${hb}`);
        }
      }
    }
  });
}
PAINTERS[T.COBBLE] = cobblePainter(false);
PAINTERS[T.MOSSY] = cobblePainter(true);

PAINTERS[T.LOG_SIDE] = makeTile((px) => {
  const r = mulberry32(106);
  const cols = [];
  for (let x = 0; x < S; x++) {
    const v = r();
    cols.push(v < 0.18 ? '#52361e' : v < 0.4 ? '#68472a' : v < 0.62 ? '#775331' : v < 0.82 ? '#815c38' : '#8d673f');
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let c = cols[(x + ((y / 9) | 0)) & 31];
      const wave = Math.sin(y * 0.55 + x * 0.9);
      if (wave > 0.86) c = '#936d43';
      if (wave < -0.92) c = '#4b311b';
      if (r() < 0.06) c = c === '#52361e' ? '#68472a' : '#5a3c22';
      px(x, y, c);
    }
  }
  // knots
  for (const [kx, ky] of [[9, 11], [23, 24]]) {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -1; dx <= 1; dx++) {
      px(kx + dx, ky + dy, Math.abs(dx) + Math.abs(dy) < 2 ? '#3b2614' : '#573a20');
    }
  }
});

PAINTERS[T.LOG_TOP] = makeTile((px) => {
  const r = mulberry32(107);
  const pal = ['#b9945c', '#ab844d', '#c5a069', '#9c7642', '#b18a52'];
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - 15.5, dy = y - 15.5;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 14.2) { px(x, y, pick(['#5a3d22', '#6b4929', '#4e341d', '#775331'], r())); continue; }
      const ring = Math.sin(d * 1.55 + r() * 0.5);
      let c = ring > 0.35 ? pal[0] : ring > -0.2 ? pal[1] : ring > -0.65 ? pal[2] : pal[3];
      if (d < 2.2) c = '#7e5c34';
      if (r() < 0.08) c = '#cdb07e';
      px(x, y, c);
    }
  }
});

PAINTERS[T.LEAVES] = makeTile((px) => {
  const r = mulberry32(108);
  const pal = ['#3b7a2f', '#458a35', '#327027', '#4f993e', '#2d6522', '#5aa347', '#3f8232'];
  noiseField(px, r, pal, 3, 0.25);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = Math.sin(x * 0.52) + Math.cos(y * 0.47) + Math.sin((x + y) * 0.31);
    if (v > 1.72 && r() < 0.8) px(x, y, '#3b7a2f', 0);
    else if (r() < 0.03) px(x, y, '#0f3014', 0);
    else if (r() < 0.04) px(x, y, '#7cc05f');
  }
});

PAINTERS[T.PLANKS] = makeTile((px) => {
  const r = mulberry32(109);
  const pal = ['#b98c53', '#ae8149', '#c3965b', '#a67c46', '#bd9158'];
  for (let y = 0; y < S; y++) {
    const board = (y / 8) | 0;
    const joint = [9, 23, 4, 17][board];
    for (let x = 0; x < S; x++) {
      let c = pick(pal, 0.35 + 0.3 * Math.sin((x + board * 7) * 0.22) + (r() - 0.5) * 0.35);
      if (y % 8 === 0) c = '#cfa36a';
      if (y % 8 === 7) c = '#704d2b';
      if (x === joint) c = '#75512e';
      if ((y % 8 === 3 || y % 8 === 4) && r() < 0.28) c = '#a37942';
      if (r() < 0.04) c = '#d0a66e';
      px(x, y, c);
    }
  }
});

PAINTERS[T.SAND] = makeTile((px) => {
  const r = mulberry32(110);
  noiseField(px, r, ['#dfd29b', '#e6daa7', '#d6c78e', '#e9deae', '#cfbf84', '#e2d6a1'], 4, 0.18);
  for (let i = 0; i < 34; i++) px((r() * S) | 0, (r() * S) | 0, r() < 0.55 ? '#c6b57a' : '#f2e9be');
  for (let x = 0; x < S; x++) {
    const y = (15 + Math.sin(x * 0.4) * 2) | 0;
    if (r() < 0.5) px(x, y, '#d2c288');
  }
});

PAINTERS[T.GLASS] = makeTile((px) => {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, '#ffffff', 0);
  for (let i = 0; i < S; i++) {
    px(i, 0, '#e8fbfd'); px(i, 1, '#bfe5ec'); px(i, 31, '#9fd0da'); px(i, 30, '#c8edf2');
    px(0, i, '#e8fbfd'); px(1, i, '#bfe5ec'); px(31, i, '#9fd0da'); px(30, i, '#c8edf2');
  }
  for (let i = 0; i < 12; i++) { px(5 + i, 4 + i, '#f4feff'); px(6 + i, 4 + i, '#bfe5ec'); }
  for (let i = 0; i < 7; i++) { px(19 + i, 6 + i, '#f4feff'); }
  for (let i = 0; i < 5; i++) { px(4 + i, 24 + i, '#d7f3f7'); }
  px(26, 24, '#f4feff'); px(27, 23, '#f4feff'); px(25, 25, '#f4feff');
  px(3, 3, '#ffffff'); px(28, 3, '#ffffff'); px(3, 28, '#ffffff'); px(28, 28, '#ffffff');
});

PAINTERS[T.WATER] = makeTile((px) => {
  const r = mulberry32(112);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const w = Math.sin(x * 0.38 + y * 0.16) + Math.sin(y * 0.55 - x * 0.12);
      let c = w > 0.9 ? '#5aaeef' : w > 0.15 ? '#499be4' : w > -0.6 ? '#3d8ad6' : '#347cc6';
      if (r() < 0.07) c = '#72bdf3';
      px(x, y, c);
    }
  }
});

PAINTERS[T.BRICK] = makeTile((px) => {
  const r = mulberry32(113);
  const pal = ['#9f4a36', '#ac533d', '#944330', '#b55b43', '#a34c38'];
  for (let y = 0; y < S; y++) {
    const row = (y / 8) | 0;
    const off = row % 2 === 0 ? 0 : 8;
    for (let x = 0; x < S; x++) {
      const yy = y % 8, xx = (x + off) % 16;
      let c;
      if (yy === 0 || yy === 7 || xx === 0) c = yy === 7 || xx === 0 ? '#d2c8b7' : '#c6baa7';
      else {
        c = pick(pal, 0.25 + (r() + Math.sin(xx * 0.8 + row) * 0.15) * 0.5);
        if (yy === 1 && r() < 0.6) c = '#b96148';
        if (yy === 6) c = '#8c3e2c';
        if (r() < 0.07) c = '#7e3727';
      }
      px(x, y, c);
    }
  }
});

function stoneBase(r) {
  const grid = [];
  for (let i = 0; i < 32; i++) grid.push(r());
  const pal = ['#7f7f82', '#88888b', '#909093', '#77777a', '#858589'];
  return (x, y) => pal[Math.min(4, Math.floor(grid[(y >> 2) * 4 + (x >> 3)] * 5))];
}

PAINTERS[T.COAL_ORE] = makeTile((px, get) => {
  const r = mulberry32(114);
  const base = stoneBase(mulberry32(104));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, base(x, y));
  drawOre(px, get, r, ['#1c1c20', '#28282d', '#111114']);
});

PAINTERS[T.IRON_ORE] = makeTile((px, get) => {
  const r = mulberry32(115);
  const base = stoneBase(mulberry32(104));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, base(x, y));
  drawOre(px, get, r, ['#d2a585', '#bd8665', '#edd0b7']);
});

PAINTERS[T.GOLD_ORE] = makeTile((px, get) => {
  const r = mulberry32(116);
  const base = stoneBase(mulberry32(104));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, base(x, y));
  drawOre(px, get, r, ['#f0c73a', '#dfae24', '#ffec8a']);
});

PAINTERS[T.DIAMOND_ORE] = makeTile((px, get) => {
  const r = mulberry32(117);
  const base = stoneBase(mulberry32(104));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, base(x, y));
  drawOre(px, get, r, ['#4bd9da', '#27b7c6', '#a9fcf8']);
});

PAINTERS[T.BEDROCK] = makeTile((px) => {
  const r = mulberry32(118);
  const pal = ['#262629', '#36363a', '#444448', '#1a1a1d', '#505055', '#2e2e32'];
  noiseField(px, r, pal, 4, 0.35);
  for (let i = 0; i < 28; i++) {
    const x = (r() * S) | 0, y = (r() * S) | 0;
    px(x, y, pick(pal, r())); px(x + 1, y, pick(pal, r()));
  }
});

PAINTERS[T.SNOW] = makeTile((px) => {
  const r = mulberry32(119);
  noiseField(px, r, ['#f4f8fc', '#eaf1f8', '#ffffff', '#dfe9f3', '#f8fbff'], 5, 0.14);
  for (let i = 0; i < 22; i++) px((r() * S) | 0, (r() * S) | 0, r() < 0.6 ? '#ffffff' : '#cfdeea');
});

PAINTERS[T.SANDSTONE_SIDE] = makeTile((px) => {
  const r = mulberry32(120);
  const pal = ['#dccb97', '#e4d5a4', '#d0be87', '#e9dcaf', '#d7c590'];
  for (let y = 0; y < S; y++) {
    const band = y < 5 ? 0.2 : y === 5 ? -1 : y < 11 ? 0.05 : y < 12 ? -1 : y < 20 ? 0.25 : y < 21 ? -1 : 0.0;
    for (let x = 0; x < S; x++) {
      let v = band >= 0 ? band + 0.35 + Math.sin((x + y * 2) * 0.22) * 0.15 + (r() - 0.5) * 0.25 : 0.02;
      if (y === 2 && r() < 0.5) v = 0.9;
      if (band < 0) px(x, y, '#b6a26e');
      else px(x, y, pick(pal, Math.max(0, Math.min(0.99, v))));
    }
  }
});

PAINTERS[T.SANDSTONE_TOP] = makeTile((px) => {
  const r = mulberry32(121);
  noiseField(px, r, ['#e1d29f', '#e8daa9', '#d8c890', '#ecdfb2'], 5, 0.16);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const d = Math.max(Math.abs(x - 15.5), Math.abs(y - 15.5));
    if (d > 13 || (d > 8 && d < 9.3)) px(x, y, '#c9b781');
  }
});

PAINTERS[T.GRAVEL] = makeTile((px) => {
  const r = mulberry32(122);
  const seeds = [];
  for (let i = 0; i < 22; i++) seeds.push([r() * 32, r() * 32, pick(['#958f88', '#a49e95', '#7c7772', '#b3aca3', '#6c6863', '#8c8178', '#a79a8c'], r())]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 99, d2 = 99, c1 = '#888888';
    for (const s of seeds) {
      let dx = Math.abs(x - s[0]), dy = Math.abs(y - s[1]);
      dx = Math.min(dx, 32 - dx); dy = Math.min(dy, 32 - dy);
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; c1 = s[2]; } else if (d < d2) d2 = d;
    }
    if (Math.sqrt(d2) - Math.sqrt(d1) < 0.8) px(x, y, '#615c57');
    else px(x, y, c1);
  }
  for (let i = 0; i < 20; i++) px((r() * S) | 0, (r() * S) | 0, r() < 0.5 ? '#c4bdb2' : '#58534e');
});

// ---- cutout plants ----
PAINTERS[T.POPPY] = makeTile((px) => {
  const r = mulberry32(123);
  const g = ['#3f7d2e', '#4c8f37', '#5a9f41'];
  for (let y = 16; y < 32; y++) px(15 + (y > 24 ? 0 : 0), y, g[(y + 1) % 3]), px(16, y, g[y % 3]);
  px(13, 25, '#4c8f37'); px(12, 24, '#5a9f41'); px(11, 24, '#4c8f37');
  px(18, 27, '#4c8f37'); px(19, 26, '#5a9f41'); px(20, 26, '#3f7d2e');
  px(17, 23, '#5a9f41'); px(18, 22, '#4c8f37');
  const red = ['#d63a2e', '#e0473a', '#c22e25', '#ef5a4a'];
  for (let y = 4; y <= 16; y++) for (let x = 8; x <= 23; x++) {
    const dx = x - 15.5, dy = y - 10;
    const rad = 5.5 + Math.sin(Math.atan2(dy, dx) * 5) * 1.0;
    if (Math.sqrt(dx * dx + dy * dy * 1.1) < rad && r() < 0.92) px(x, y, pick(red, r()));
  }
  for (let y = 8; y <= 11; y++) for (let x = 14; x <= 17; x++) px(x, y, (x + y) % 2 ? '#2a1616' : '#3a1f1f');
});

PAINTERS[T.DANDELION] = makeTile((px) => {
  const r = mulberry32(124);
  const g = ['#3f7d2e', '#4c8f37', '#5a9f41'];
  for (let y = 15; y < 32; y++) { px(15, y, g[(y + 1) % 3]); px(16, y, g[y % 3]); }
  px(13, 26, '#4c8f37'); px(12, 25, '#5a9f41'); px(11, 25, '#3f7d2e');
  px(18, 28, '#4c8f37'); px(19, 27, '#5a9f41');
  const yel = ['#ffd93b', '#ffe76a', '#f2b91f', '#ffe04c', '#e8ae23'];
  for (let y = 5; y <= 15; y++) for (let x = 10; x <= 21; x++) {
    const dx = x - 15.5, dy = y - 10;
    if (dx * dx + dy * dy < 22 + r() * 6) px(x, y, pick(yel, r()));
  }
  for (let i = 0; i < 8; i++) px(13 + ((r() * 6) | 0), 8 + ((r() * 5) | 0), '#c88e16');
});

PAINTERS[T.TALLGRASS] = makeTile((px) => {
  const r = mulberry32(125);
  const greens = ['#4a8a33', '#5a9c3e', '#6aad49', '#3d772b', '#7abc55'];
  const blades = [[5, 8], [8, 14], [11, 5], [14, 11], [17, 3], [20, 9], [23, 6], [26, 12], [28, 19]];
  for (const [bx, top] of blades) {
    let x = bx;
    for (let y = 31; y >= top; y--) {
      const c = pick(greens, r());
      px(x, y, c);
      if (y < 22 && r() < 0.55) px(x + 1, y, c);
      if (r() < 0.16) x += r() < 0.5 ? 1 : -1;
    }
  }
  for (let i = 0; i < 14; i++) px(4 + ((r() * 24) | 0), 26 + ((r() * 6) | 0), pick(greens, r()));
});

PAINTERS[T.TABLE_TOP] = makeTile((px) => {
  const r = mulberry32(126);
  const pal = ['#b98c53', '#ae8149', '#c3965b', '#a67c46'];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let c = pick(pal, 0.3 + 0.3 * Math.sin((x + y) * 0.3) + (r() - 0.5) * 0.3);
    if (x < 2 || y < 2 || x > 29 || y > 29) c = x === 0 || y === 0 ? '#704a25' : x > 29 || y > 29 ? '#8b5f32' : '#d2a46b';
    if (x === 10 || x === 21 || y === 10 || y === 21) c = '#73502b';
    if (x === 11 || x === 22 || y === 11 || y === 22) c = '#d0a36a';
    if ((x === 1 || y === 1) && r() < 0.5) c = '#c79a61';
    px(x, y, c);
  }
  for (let i = 0; i < 10; i++) px(13 + ((r() * 6) | 0), 13 + ((r() * 6) | 0), ['#6b4a2c', '#d5b17d', '#8f6a42'][(r() * 3) | 0]);
});

PAINTERS[T.TABLE_SIDE] = makeTile((px) => {
  const r = mulberry32(127);
  for (let y = 0; y < S; y++) {
    const board = (y / 8) | 0;
    for (let x = 0; x < S; x++) {
      let c = pick(['#b1864e', '#a67c46', '#bb9058', '#9d7441'], 0.35 + 0.3 * Math.sin((x + board * 5) * 0.24) + (r() - 0.5) * 0.3);
      if (y % 8 === 7) c = '#6e4b29';
      if (y < 3) c = y === 0 ? '#7b532c' : '#c3975e';
      if (x < 2 || x > 29) c = '#7b532c';
      // hanging tools
      if (x >= 5 && x <= 13 && y >= 8 && y <= 11) c = '#6d6f75';
      if (x >= 8 && x <= 10 && y >= 12 && y <= 26) c = '#5c3d20';
      if (x >= 17 && x <= 23 && y === 9) c = '#72747a';
      if (x >= 18 && x <= 22 && y >= 10 && y <= 23) c = (x + y) % 3 === 0 ? '#c96a3c' : '#9b9da2';
      if (x >= 16 && x <= 24 && y >= 24 && y <= 26) c = '#5c3d20';
      px(x, y, c);
    }
  }
});

PAINTERS[T.STONE_BRICKS] = makeTile((px) => {
  const r = mulberry32(128);
  const pal = ['#848487', '#8c8c8f', '#7b7b7e', '#919194', '#828285'];
  for (let y = 0; y < S; y++) {
    const row = (y / 16) | 0;
    const off = row === 0 ? 0 : 8;
    for (let x = 0; x < S; x++) {
      const yy = y % 16, xx = (x + off) % 16;
      let c = pick(pal, 0.25 + 0.25 * Math.sin((xx + row * 9) * 0.35) + (r() - 0.5) * 0.4);
      if (yy === 0 || yy === 1 || xx === 0 || xx === 1) c = '#57575a';
      else if (yy === 2 || xx === 2) c = '#a1a1a4';
      else if (yy === 15 || xx === 15) c = '#6a6a6d';
      if (yy > 2 && yy < 15 && xx > 2 && xx < 15 && r() < 0.04) c = '#747477';
      px(x, y, c);
    }
  }
});

PAINTERS[T.BOOKSHELF] = makeTile((px) => {
  const r = mulberry32(129);
  const pal = ['#b98c53', '#ae8149', '#c3965b', '#a67c46'];
  const spines = ['#b8433a', '#3f6fb5', '#3d9a8b', '#d6a53a', '#7a4fa3', '#4b8c4a', '#b06a3d', '#c75a7a', '#5b6b8c', '#d0c7a8'];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) px(x, y, pick(pal, 0.4 + 0.25 * Math.sin(x * 0.4 + y * 0.2) + (r() - 0.5) * 0.25));
  for (let row = 0; row < 2; row++) {
    const y0 = 3 + row * 14;
    for (let y = y0; y < y0 + 10; y++) for (let x = 2; x < 30; x++) px(x, y, '#3c2b1c');
    for (let shelf = 0; shelf < 2; shelf++) {
      let x = 2 + shelf * 14;
      const end = x + (shelf === 0 ? 12 : 15);
      while (x < end) {
        const w = 2 + ((r() * 2.4) | 0);
        const c = pick(spines, r());
        for (let dx = 0; dx < w && x + dx < end; dx++) {
          for (let y = y0 + 1; y < y0 + 10; y++) {
            let cc = c;
            if (y === y0 + 1) cc = '#eadfc8';
            if (y === y0 + 2) cc = '#c7b899';
            if (dx === w - 1) cc = '#2f2117';
            px(x + dx, y, cc);
          }
        }
        x += w;
      }
    }
    for (let x = 0; x < S; x++) { px(x, y0 - 1, '#6e4b2a'); px(x, y0 + 10, '#7e5934'); px(x, y0 + 11, '#c69a61'); }
  }
});

PAINTERS[T.GLOWSTONE] = makeTile((px, get) => {
  const r = mulberry32(130);
  noiseField(px, r, ['#8a6a32', '#9d7a3b', '#775a2a', '#ac8642', '#6e5226'], 4, 0.25);
  drawOre(px, get, r, ['#f7c94a', '#ffdf7e', '#fff2b6']);
  for (let i = 0; i < 16; i++) px((r() * S) | 0, (r() * S) | 0, '#fff6c9');
});

PAINTERS[T.OBSIDIAN] = makeTile((px) => {
  const r = mulberry32(131);
  noiseField(px, r, ['#100c1d', '#18122b', '#211838', '#0b0815', '#2a1f48'], 4, 0.28);
  for (let i = 0; i < 28; i++) {
    const x = (r() * S) | 0, y = (r() * S) | 0;
    px(x, y, r() < 0.35 ? '#513b88' : '#2c2050');
    if (r() < 0.3) px(x + 1, y, '#3b2a68');
  }
});

PAINTERS[T.PUMPKIN_SIDE] = makeTile((px) => {
  const r = mulberry32(133);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let c = ((x + 2) % 6 === 0) ? '#b45a14' : ((x + 2) % 6 === 1) ? '#f08c2e' : pick(['#e17b20', '#da741b', '#ea8427', '#d26c17'], r());
    if (y === 0 || y === 31) c = '#a95012';
    if (y === 1) c = '#f2924a';
    if (r() < 0.05) c = '#c45f15';
    px(x, y, c);
  }
});

PAINTERS[T.PUMPKIN_TOP] = makeTile((px) => {
  const r = mulberry32(134);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - 15.5, dy = y - 15.5;
    const ring = Math.sin(Math.atan2(dy, dx) * 10) * 0.5;
    let c = ring > 0.15 ? '#cf6b19' : pick(['#e17b20', '#ea8427', '#da741b'], r());
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 14) c = '#a95012';
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 12.5 && Math.max(Math.abs(dx), Math.abs(dy)) < 13.5) c = '#f18b2e';
    px(x, y, c);
  }
  for (let y = 12; y <= 19; y++) for (let x = 13; x <= 18; x++) {
    if ((x + y) % 3 !== 0) px(x, y, y < 15 ? '#6d7c30' : '#4f6328');
  }
  px(15, 14, '#7f9138'); px(17, 15, '#587029');
});

// Fill spare tiles with dirt so accidental sampling never yields black.
for (let i = 0; i < TILE_COLS * TILE_ROWS; i++) if (!PAINTERS[i]) PAINTERS[i] = PAINTERS[T.DIRT];

export function buildTileSet() {
  // Every painter is invoked eagerly above and stored as a finished 32x32 canvas.
  return PAINTERS.slice();
}

export function buildAtlas(tiles) {
  const c = document.createElement('canvas');
  c.width = TILE_COLS * S; c.height = TILE_ROWS * S;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < tiles.length; i++) {
    ctx.drawImage(tiles[i], (i % TILE_COLS) * S, Math.floor(i / TILE_COLS) * S);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/* Isometric block icons for the hotbar, inventory and logo. */
export function makeBlockIcon(tiles, id, size = 64) {
  const def = BLOCKS[id];
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  const k = size / 64;
  const face = def.tiles[4], top = def.tiles[2], side = def.tiles[0];
  if (def.plant) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiles[top], 10 * k, 5 * k, 44 * k, 56 * k);
    return c;
  }
  const tile = (idx, a, b, cc, d, e, f) => {
    ctx.save();
    ctx.setTransform(a * k, b * k, cc * k, d * k, e * k, f * k);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tiles[idx], -0.2, -0.2, 32.4, 32.4);
    ctx.restore();
  };
  // top diamond
  tile(top, 26 / 32, 14 / 32, -26 / 32, 14 / 32, 32, 4);
  // left face
  tile(face, 26 / 32, 14 / 32, 0, 28 / 32, 6, 18);
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = 'rgba(8,10,20,0.20)';
  ctx.beginPath(); ctx.moveTo(6, 18); ctx.lineTo(32, 32); ctx.lineTo(32, 60); ctx.lineTo(6, 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(8,10,20,0.36)';
  ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(58, 18); ctx.lineTo(58, 46); ctx.lineTo(32, 60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(32, 4); ctx.lineTo(58, 18); ctx.lineTo(32, 32); ctx.lineTo(6, 18); ctx.closePath(); ctx.stroke();
  ctx.restore();
  // right face
  tile(side, 26 / 32, -14 / 32, 0, 28 / 32, 32, 32);
  ctx.save();
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = 'rgba(8,10,20,0.38)';
  ctx.beginPath(); ctx.moveTo(32, 32); ctx.lineTo(58, 18); ctx.lineTo(58, 46); ctx.lineTo(32, 60); ctx.closePath(); ctx.fill();
  ctx.restore();
  return c;
}

export function tileBounds(tile) {
  const col = tile % TILE_COLS, row = Math.floor(tile / TILE_COLS);
  const padU = 0.35 / (TILE_COLS * S);
  const padV = 0.35 / (TILE_ROWS * S);
  return {
    u0: col / TILE_COLS + padU,
    u1: (col + 1) / TILE_COLS - padU,
    vTop: 1 - row / TILE_ROWS - padV,
    vBottom: 1 - (row + 1) / TILE_ROWS + padV,
  };
}

export function makeCrackTextures() {
  const textures = [];
  const r = mulberry32(777);
  const drawLine = (ctx, x0, y0, x1, y1, w) => {
    ctx.strokeStyle = 'rgba(8,10,12,0.82)';
    ctx.lineWidth = w;
    ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(x0, y0);
    const steps = 5;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      ctx.lineTo(x0 + (x1 - x0) * t + (i < steps ? (r() - 0.5) * 10 : 0), y0 + (y1 - y0) * t + (i < steps ? (r() - 0.5) * 10 : 0));
    }
    ctx.stroke();
  };
  for (let stage = 0; stage < 5; stage++) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const count = 1 + stage * 2;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.9;
      const len = 14 + stage * 5 + r() * 12;
      const sx = 32 + (r() - 0.5) * 8, sy = 32 + (r() - 0.5) * 8;
      drawLine(ctx, sx, sy, sx + Math.cos(a) * len, sy + Math.sin(a) * len, 2 + (i % 2));
      if (i % 2 === 0) drawLine(ctx, (sx + sx + Math.cos(a) * len) / 2, (sy + sy + Math.sin(a) * len) / 2, sx + Math.cos(a + 0.7) * len * 0.6, sy + Math.sin(a + 0.7) * len * 0.6, 1.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    textures.push(tex);
  }
  return textures;
}

export function makeOuterWaterTexture(tiles) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tiles[T.WATER], 0, 0, 32, 32, 0, 0, 32, 32);
  ctx.drawImage(tiles[T.WATER], 0, 0, 32, 32, 32, 0, 32, 32);
  ctx.drawImage(tiles[T.WATER], 0, 0, 32, 32, 0, 32, 32, 32);
  ctx.drawImage(tiles[T.WATER], 0, 0, 32, 32, 32, 32, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(190, 190);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return tex;
}
