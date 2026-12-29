import * as THREE from '../vendor/three.module.js';
import { BLOCKS, B, isOpaqueBlock } from './blocks.js';
import { tileBounds } from './textures.js';
import { hash2 } from './noise.js';

/* Chunk mesher: culled cube faces, baked ambient occlusion, cutout plants and water. */

const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], slot: 0, shade: 0.80 },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], slot: 1, shade: 0.80 },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], slot: 2, shade: 1.0 },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], slot: 3, shade: 0.58 },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], slot: 4, shade: 0.88 },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], slot: 5, shade: 0.88 },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const AO_LEVELS = [0.52, 0.72, 0.87, 1.0];
const uvCache = new Map();
function getUV(tile) {
  let b = uvCache.get(tile);
  if (!b) { b = tileBounds(tile); uvCache.set(tile, b); }
  return b;
}

function makeBuffer() {
  return { pos: [], nor: [], uv: [], col: [], idx: [] };
}

function addQuad(buf, p, n, uv, colors) {
  const base = buf.pos.length / 3;
  for (let i = 0; i < 4; i++) {
    buf.pos.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
    buf.nor.push(n[0], n[1], n[2]);
    buf.uv.push(uv[i * 2], uv[i * 2 + 1]);
    buf.col.push(colors[i], colors[i], colors[i]);
  }
  // corners: 0=(-,-) 1=(+,-) 2=(+,+) 3=(-,+)
  const a0 = colors[0], a1 = colors[1], a2 = colors[2], a3 = colors[3];
  if (a0 + a2 < a1 + a3) {
    buf.idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
  } else {
    buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function faceVisible(world, x, y, z, nx, ny, nz, id) {
  const nid = world.getBlock(x + nx, y + ny, z + nz);
  if (id === B.WATER) {
    if (nid === B.WATER) return false;
    return !isOpaqueBlock(nid);
  }
  if (isOpaqueBlock(nid)) return false;
  if (id === B.LEAVES || id === B.GLASS) return nid !== id;
  return true;
}

function buildSolid(world, x0, z0, size) {
  const buf = makeBuffer();
  const H = world.height;
  for (let z = z0; z < z0 + size; z++) {
    for (let x = x0; x < x0 + size; x++) {
      for (let y = 0; y < H; y++) {
        const id = world.getBlock(x, y, z);
        if (!id || id === B.WATER || BLOCKS[id].plant) continue;
        const def = BLOCKS[id];
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const [nx, ny, nz] = F.n;
          if (!faceVisible(world, x, y, z, nx, ny, nz, id)) continue;
          const [ux, uy, uz] = F.u;
          const [vx, vy, vz] = F.v;
          const tile = def.tiles[F.slot];
          const b = getUV(tile);
          const P = [], UV = [], C = [];
          const ox = x + 0.5 + nx * 0.5, oy = y + 0.5 + ny * 0.5, oz = z + 0.5 + nz * 0.5;
          const useAO = id !== B.GLASS;
          for (let k = 0; k < 4; k++) {
            const su = CORNERS[k][0], sv = CORNERS[k][1];
            P.push(
              ox + ux * 0.5 * su + vx * 0.5 * sv,
              oy + uy * 0.5 * su + vy * 0.5 * sv,
              oz + uz * 0.5 * su + vz * 0.5 * sv,
            );
            UV.push(su < 0 ? b.u0 : b.u1, sv < 0 ? b.vBottom : b.vTop);
            let ao = 1;
            if (useAO) {
              const qx = x + nx, qy = y + ny, qz = z + nz;
              const s1 = isOpaqueBlock(world.getBlock(qx + ux * su, qy + uy * su, qz + uz * su)) ? 1 : 0;
              const s2 = isOpaqueBlock(world.getBlock(qx + vx * sv, qy + vy * sv, qz + vz * sv)) ? 1 : 0;
              const cc = isOpaqueBlock(world.getBlock(qx + ux * su + vx * sv, qy + uy * su + vy * sv, qz + uz * su + vz * sv)) ? 1 : 0;
              ao = AO_LEVELS[(s1 && s2) ? 0 : 3 - (s1 + s2 + cc)];
            }
            C.push(ao * F.shade);
          }
          addQuad(buf, P, F.n, UV, C);
        }
      }
    }
  }
  return buf;
}

function buildPlants(world, x0, z0, size) {
  const buf = makeBuffer();
  for (let z = z0; z < z0 + size; z++) {
    for (let x = x0; x < x0 + size; x++) {
      for (let y = 0; y < world.height; y++) {
        const id = world.getBlock(x, y, z);
        if (!id || !BLOCKS[id].plant) continue;
        const b = getUV(BLOCKS[id].tiles[2]);
        const rot = hash2(x, z, 17) * Math.PI * 0.5;
        const sway = (hash2(x, z, 53) - 0.5) * 0.12;
        const half = 0.43;
        const cy = Math.cos(rot + sway), sy = Math.sin(rot + sway);
        for (let p = 0; p < 2; p++) {
          const dx = p === 0 ? cy * half : -sy * half;
          const dz = p === 0 ? sy * half : cy * half;
          const bx = x + 0.5, bz = z + 0.5, by = y;
          const P = [bx - dx, by, bz - dz, bx + dx, by, bz + dz, bx + dx, by + 1, bz + dz, bx - dx, by + 1, bz - dz];
          const UV = [b.u0, b.vBottom, b.u1, b.vBottom, b.u1, b.vTop, b.u0, b.vTop];
          const C = [0.86, 0.86, 1.0, 1.0];
          addQuad(buf, P, [0, 1, 0], UV, C);
        }
      }
    }
  }
  return buf;
}

function buildWater(world, x0, z0, size) {
  const buf = makeBuffer();
  const top = 0.88;
  for (let z = z0; z < z0 + size; z++) {
    for (let x = x0; x < x0 + size; x++) {
      for (let y = 0; y < world.height; y++) {
        if (world.getBlock(x, y, z) !== B.WATER) continue;
        for (let f = 0; f < 6; f++) {
          const F = FACES[f];
          const [nx, ny, nz] = F.n;
          if (!faceVisible(world, x, y, z, nx, ny, nz, B.WATER)) continue;
          const [ux, uy, uz] = F.u;
          const [vx, vy, vz] = F.v;
          const b = getUV(BLOCKS[B.WATER].tiles[0]);
          const P = [], UV = [], C = [];
          const ox = x + 0.5 + nx * 0.5, oy = y + 0.5 + ny * 0.5, oz = z + 0.5 + nz * 0.5;
          for (let k = 0; k < 4; k++) {
            const su = CORNERS[k][0], sv = CORNERS[k][1];
            let py = oy + uy * 0.5 * su + vy * 0.5 * sv;
            if (ny === 1) py -= (1 - top);
            else if (ny === 0 && sv === 1) py -= (1 - top);
            P.push(
              ox + ux * 0.5 * su + vx * 0.5 * sv,
              py,
              oz + uz * 0.5 * su + vz * 0.5 * sv,
            );
            UV.push(su < 0 ? b.u0 : b.u1, sv < 0 ? b.vBottom : b.vTop);
            C.push(ny === 1 ? 1.0 : 0.86);
          }
          addQuad(buf, P, F.n, UV, C);
        }
      }
    }
  }
  return buf;
}

function toGeometry(buf) {
  if (buf.idx.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  g.setIndex(buf.idx);
  g.computeBoundingSphere();
  return g;
}

export function buildChunkGeometries(world, cx, cz, size = 16) {
  const x0 = cx * size, z0 = cz * size;
  return {
    solid: toGeometry(buildSolid(world, x0, z0, size)),
    plants: toGeometry(buildPlants(world, x0, z0, size)),
    water: toGeometry(buildWater(world, x0, z0, size)),
  };
}

/* Small unit cube with per-face tiles, used for the first-person held block. */
export function buildHeldBlockGeometry(id) {
  const def = BLOCKS[id];
  const pos = [], uv = [], col = [], idx = [];
  for (let f = 0; f < 6; f++) {
    const F = FACES[f];
    const [ux, uy, uz] = F.u, [vx, vy, vz] = F.v, [nx, ny, nz] = F.n;
    const tile = def.tiles[F.slot];
    const b = tileBounds(tile);
    const base = pos.length / 3;
    for (let k = 0; k < 4; k++) {
      const su = CORNERS[k][0], sv = CORNERS[k][1];
      pos.push(
        nx * 0.5 + ux * 0.5 * su + vx * 0.5 * sv,
        ny * 0.5 + uy * 0.5 * su + vy * 0.5 * sv,
        nz * 0.5 + uz * 0.5 * su + vz * 0.5 * sv,
      );
      uv.push(su < 0 ? b.u0 : b.u1, sv < 0 ? b.vBottom : b.vTop);
      const sh = F.shade;
      col.push(sh, sh, sh);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
