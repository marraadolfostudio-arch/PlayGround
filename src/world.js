import * as THREE from '../vendor/three.module.js';
import { B, BLOCKS, isOpaqueBlock, isSolidBlock, isPlantBlock } from './blocks.js';
import { makeNoise2D, hashString, hash2, hash3, mulberry32, clamp, smoothstep } from './noise.js';
import { buildChunkGeometries } from './mesher.js';
import { makeOuterWaterTexture } from './textures.js';

/* =========================================================
   Voxel world: seeded island terrain, biomes, caves of ore,
   trees, chunk meshes and save-friendly block edits.
   ========================================================= */

export const WORLD_SIZE = 112;
export const WORLD_HALF = WORLD_SIZE / 2;
export const WORLD_HEIGHT = 48;
export const SEA_LEVEL = 16;
export const CHUNK = 28;   // 112 / 28 = 4x4 regions: fewer draw calls, quick rebuilds

export class VoxelWorld {
  constructor(scene, mats, tiles, seedStr) {
    this.scene = scene;
    this.mats = mats;
    this.tiles = tiles;
    this.seedStr = String(seedStr);
    this.seedNum = hashString(this.seedStr);
    this.size = WORLD_SIZE;
    this.height = WORLD_HEIGHT;
    this.sea = SEA_LEVEL;
    this.blocks = new Uint8Array(this.size * this.size * this.height);
    this.terrainH = new Int16Array(this.size * this.size);
    this.mods = new Map();
    this.chunks = new Map();
    this.root = new THREE.Group();
    this.root.name = 'voxel-world';
    // Stored columns run 0..size-1; world space is centred on the origin.
    this.root.position.set(-WORLD_HALF, 0, -WORLD_HALF);
    scene.add(this.root);
    this.noise = makeNoise2D(this.seedNum);
    this.noise2 = makeNoise2D((this.seedNum ^ 0x9e3779b9) >>> 0);
    this.spawn = { x: 0, y: 20, z: 0 };
    this._generate();
    this._buildAllChunks();
    this._buildOcean();
  }

  idx(x, y, z) { return (y * this.size + z) * this.size + x; }
  inBounds(x, y, z) { return x >= 0 && x < this.size && z >= 0 && z < this.size && y >= 0 && y < this.height; }
  getBlock(x, y, z) {
    if (x < 0 || x >= this.size || z < 0 || z >= this.size || y < 0 || y >= this.height) return 0;
    return this.blocks[(y * this.size + z) * this.size + x];
  }
  _rawSet(x, y, z, id) {
    if (x < 0 || x >= this.size || z < 0 || z >= this.size || y < 0 || y >= this.height) return;
    this.blocks[(y * this.size + z) * this.size + x] = id;
  }

  /* ---------- Terrain shape ---------- */
  heightAt(x, z) {
    const n = this.noise, n2 = this.noise2;
    const cont = clamp(n.fbm(x * 0.020 + 13.7, z * 0.020 + 7.1, 4) * 1.65, -1, 1);
    const detail = n2.fbm(x * 0.068 + 2.4, z * 0.068 + 8.8, 3) * 1.6;
    const dxm = x + 21, dzm = z + 19;
    const mm = Math.exp(-(dxm * dxm + dzm * dzm) / (2 * 12.5 * 12.5));
    const ridge = 1 - Math.min(1, Math.abs(n.fbm(x * 0.034 + 4.1, z * 0.034 + 1.7, 3) * 2.3));
    const d = Math.sqrt((x / 55) * (x / 55) + (z / 55) * (z / 55));
    const island = 1 - smoothstep(0.57, 0.985, d);
    let h = 9.6 + island * (7.9 + cont * 4.7 + detail * 1.2 + mm * (2.4 + Math.pow(ridge, 1.5) * 14.5));
    return clamp(Math.round(h), 3, 43);
  }

  dryAt(x, z) {
    const v = this.noise2.fbm(x * 0.028 + 31.7, z * 0.028 - 12.3, 3) * 1.7 + (x / 55) * 0.22 - (z / 55) * 0.05;
    return { v, desert: v > 0.30 };
  }

  biomeAt(x, z, h) {
    if (h <= this.sea + 1) return h >= this.sea - 2 ? 'beach' : 'ocean';
    if (h >= 30) return 'snow';
    if (h >= 27) return 'peak';
    if (this.dryAt(x, z).desert) return 'desert';
    return 'grass';
  }

  _generate() {
    const S = this.size, H = this.height, SEA = this.sea;
    const rngSeed = mulberry32(this.seedNum ^ 0x51f15e);

    // Spawn search: a flat grassy area near the middle-south, away from desert.
    let best = null, bestScore = 1e9;
    for (let z = 8; z <= 38; z++) {
      for (let x = -18; x <= 18; x++) {
        const h = this.heightAt(x, z);
        if (h < SEA + 2 || h > SEA + 8) continue;
        if (this.biomeAt(x, z, h) !== 'grass') continue;
        let ok = true, minH = 99, maxH = -99;
        for (let dz = -2; dz <= 2 && ok; dz++) for (let dx = -2; dx <= 2; dx++) {
          const hh = this.heightAt(x + dx, z + dz);
          if (hh < SEA + 1 || this.biomeAt(x + dx, z + dz, hh) === 'ocean') { ok = false; break; }
          minH = Math.min(minH, hh); maxH = Math.max(maxH, hh);
        }
        if (!ok || maxH - minH > 3) continue;
        const score = Math.hypot(x - 2, z - 23) + (maxH - minH) * 1.5;
        if (score < bestScore) { bestScore = score; best = { x, z, h }; }
      }
    }
    if (!best) {
      // Extremely unlikely fallback: find any column above sea.
      outer: for (let z = 0; z < S; z++) for (let x = 0; x < S; x++) {
        const h = this.heightAt(x - WORLD_HALF, z - WORLD_HALF);
        if (h > SEA + 1) { best = { x: x - WORLD_HALF, z: z - WORLD_HALF, h }; break outer; }
      }
    }
    this.spawn = { x: best.x + 0.5, y: best.h + 1, z: best.z + 0.5 };
    const spawnX = best.x + WORLD_HALF, spawnZ = best.z + WORLD_HALF;

    // Columns
    for (let z = 0; z < S; z++) {
      for (let x = 0; x < S; x++) {
        const wx = x - WORLD_HALF, wz = z - WORLD_HALF;
        const h = this.heightAt(wx, wz);
        this.terrainH[z * S + x] = h;
        const biome = this.biomeAt(wx, wz, h);
        this._rawSet(x, 0, z, B.BEDROCK);
        const isDesert = biome === 'desert';
        const isBeach = biome === 'beach' || biome === 'ocean';
        for (let y = 1; y < h; y++) {
          let id = B.STONE;
          if (isDesert) { if (y >= h - 4) id = B.SANDSTONE; }
          else if (isBeach) { if (y >= h - 3) id = (biome === 'ocean' && h < SEA - 4 && hash3(x, y, z, this.seedNum) < 0.5) ? B.GRAVEL : B.SAND; }
          else if (y >= h - 3) id = B.DIRT;
          this._rawSet(x, y, z, id);
        }
        let top = B.GRASS;
        if (isDesert) top = B.SAND;
        else if (isBeach) top = (biome === 'ocean' && h < SEA - 4) ? (hash2(x, z, this.seedNum) < 0.55 ? B.GRAVEL : B.SAND) : B.SAND;
        else if (biome === 'snow') top = B.SNOW;
        else if (biome === 'peak') top = B.STONE;
        this._rawSet(x, h, z, top);
        for (let y = h + 1; y <= SEA; y++) this._rawSet(x, y, z, B.WATER);
      }
    }

    // Ore veins, chunk by chunk
    const oreSpecs = [
      [B.COAL_ORE, 13, 7, 0.55],
      [B.IRON_ORE, 10, 6, 0.42],
      [B.GOLD_ORE, 4, 5, 0.3],
      [B.DIAMOND_ORE, 1.4, 4, 0.22],
    ];
    for (let cz = 0; cz < S / CHUNK; cz++) {
      for (let cx = 0; cx < S / CHUNK; cx++) {
        const rng = mulberry32((hash2(cx, cz, this.seedNum ^ 0xa53c9e1) * 4294967296) >>> 0);
        for (const [ore, count, size, maxFrac] of oreSpecs) {
          const n = Math.floor(count + rng() * count * 0.7);
          for (let i = 0; i < n; i++) {
            let x = cx * CHUNK + Math.floor(rng() * CHUNK);
            let z = cz * CHUNK + Math.floor(rng() * CHUNK);
            const wx = x - WORLD_HALF, wz = z - WORLD_HALF;
            const h = this.terrainH[z * S + x];
            const topY = Math.max(2, Math.floor((h - 3) * maxFrac) + 3);
            let y = 1 + Math.floor(rng() * Math.max(1, topY - 1));
            const len = Math.floor(size * (0.6 + rng() * 0.8));
            for (let k = 0; k < len; k++) {
              if (this.inBounds(x, y, z) && this.getBlock(x, y, z) === B.STONE) this._rawSet(x, y, z, ore);
              const r = rng();
              if (r < 0.34) x += rng() < 0.5 ? -1 : 1;
              else if (r < 0.67) z += rng() < 0.5 ? -1 : 1;
              else y += rng() < 0.5 ? -1 : 1;
              y = Math.max(1, y);
            }
          }
        }
      }
    }

    // Trees
    const trees = [];
    for (let z = 2; z < S - 2; z++) {
      for (let x = 2; x < S - 2; x++) {
        const wx = x - WORLD_HALF, wz = z - WORLD_HALF;
        const h = this.terrainH[z * S + x];
        if (this.biomeAt(wx, wz, h) !== 'grass') continue;
        if (this.getBlock(x, h, z) !== B.GRASS) continue;
        if (Math.hypot(x - spawnX, z - spawnZ) < 5.2) continue;
        const forestN = this.noise2.fbm(wx * 0.045 + 17.3, wz * 0.045 - 4.2, 2) * 1.7;
        const density = smoothstep(-0.12, 0.42, forestN);
        const r = hash2(x * 3 + 1, z * 3 + 7, this.seedNum ^ 0x7ee5);
        if (r > 0.006 + density * 0.042) continue;
        let tooClose = false;
        for (const t of trees) if (Math.abs(t.x - x) < 3 && Math.abs(t.z - z) < 3) { tooClose = true; break; }
        if (tooClose) continue;
        const trng = mulberry32((r * 4294967296) >>> 0);
        const th = 4 + Math.floor(trng() * 3);
        if (this.getBlock(x, h + 1, z) !== 0) continue;
        let ok = true;
        for (let k = 1; k <= th + 1; k++) if (this.getBlock(x, h + k, z) !== 0) { ok = false; break; }
        if (!ok) continue;
        for (let k = 1; k <= th; k++) this._rawSet(x, h + k, z, B.LOG);
        const cy = h + th;
        for (let dy = -2; dy <= 1; dy++) {
          const rad = dy >= 0 ? 1 : 2;
          for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            if (Math.abs(dx) === rad && Math.abs(dz) === rad) {
              if (dy === 1 || trng() < 0.5) continue;
            }
            if (dy === 1 && Math.abs(dx) + Math.abs(dz) > 1 && trng() < 0.4) continue;
            const tx = x + dx, tz = z + dz, ty = cy + dy;
            if (this.inBounds(tx, ty, tz) && this.getBlock(tx, ty, tz) === 0) this._rawSet(tx, ty, tz, B.LEAVES);
          }
        }
        trees.push({ x, z });
      }
    }

    // Ground cover: flowers, tall grass and the occasional pumpkin
    for (let z = 1; z < S - 1; z++) {
      for (let x = 1; x < S - 1; x++) {
        const wx = x - WORLD_HALF, wz = z - WORLD_HALF;
        const h = this.terrainH[z * S + x];
        if (this.biomeAt(wx, wz, h) !== 'grass') continue;
        if (this.getBlock(x, h, z) !== B.GRASS) continue;
        if (this.getBlock(x, h + 1, z) !== 0) continue;
        if (Math.hypot(x - spawnX, z - spawnZ) < 1.2) continue;
        const r = hash2(x + 31, z - 17, this.seedNum ^ 0xf10a);
        let id = 0;
        if (r < 0.0038) id = B.PUMPKIN;
        else if (r < 0.012) id = B.POPPY;
        else if (r < 0.024) id = B.DANDELION;
        else if (r < 0.10) id = B.TALLGRASS;
        if (id) this._rawSet(x, h + 1, z, id);
      }
    }
  }

  /* ---------- Chunk meshes ---------- */
  _buildAllChunks() {
    for (let cz = 0; cz < this.size / CHUNK; cz++) {
      for (let cx = 0; cx < this.size / CHUNK; cx++) this._rebuildChunk(cx, cz);
    }
  }

  _rebuildChunk(cx, cz) {
    const n = this.size / CHUNK;
    if (cx < 0 || cz < 0 || cx >= n || cz >= n) return;
    const key = cx + ',' + cz;
    const old = this.chunks.get(key);
    if (old) {
      for (const m of [old.solid, old.plants, old.water]) {
        if (!m) continue;
        this.root.remove(m);
        m.geometry.dispose();
      }
    }
    const geos = buildChunkGeometries(this, cx, cz, CHUNK);
    const entry = {};
    if (geos.solid) {
      const m = new THREE.Mesh(geos.solid, this.mats.solid);
      m.castShadow = true; m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      this.root.add(m); entry.solid = m;
    }
    if (geos.plants) {
      const m = new THREE.Mesh(geos.plants, this.mats.plant);
      m.castShadow = false; m.receiveShadow = false;
      m.matrixAutoUpdate = false;
      this.root.add(m); entry.plants = m;
    }
    if (geos.water) {
      const m = new THREE.Mesh(geos.water, this.mats.water);
      m.renderOrder = 2;
      m.matrixAutoUpdate = false;
      this.root.add(m); entry.water = m;
    }
    this.chunks.set(key, entry);
  }

  _dirtyAround(x, z) {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    this._rebuildChunk(cx, cz);
    const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
    if (lx === 0) this._rebuildChunk(cx - 1, cz);
    if (lx === CHUNK - 1) this._rebuildChunk(cx + 1, cz);
    if (lz === 0) this._rebuildChunk(cx, cz - 1);
    if (lz === CHUNK - 1) this._rebuildChunk(cx, cz + 1);
    if (lx === 0 && lz === 0) this._rebuildChunk(cx - 1, cz - 1);
    if (lx === 0 && lz === CHUNK - 1) this._rebuildChunk(cx - 1, cz + 1);
    if (lx === CHUNK - 1 && lz === 0) this._rebuildChunk(cx + 1, cz - 1);
    if (lx === CHUNK - 1 && lz === CHUNK - 1) this._rebuildChunk(cx + 1, cz + 1);
  }

  _buildOcean() {
    const waterTex = makeOuterWaterTexture(this.tiles);
    this.waterTex = waterTex;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshLambertMaterial({ color: 0x173b57 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 5.5;
    this.root.add(floor);
    this.oceanFloor = floor;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshLambertMaterial({
        map: waterTex, transparent: true, opacity: 0.86, depthWrite: false, color: 0xbfe0ff, side: THREE.DoubleSide,
      })
    );
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = this.sea + 0.878;
    plane.renderOrder = 1;
    this.root.add(plane);
    this.ocean = plane;
  }

  /* ---------- Public edits ---------- */
  setBlock(x, y, z, id, record = true, rebuild = true) {
    if (!this.inBounds(x, y, z)) return 0;
    const i = this.idx(x, y, z);
    const old = this.blocks[i];
    if (old === id) return old;
    this.blocks[i] = id;
    if (record) this.mods.set(i, id);
    if (rebuild) this._dirtyAround(x, z);
    return old;
  }

  breakBlock(x, y, z) {
    const id = this.getBlock(x, y, z);
    if (!id || id === B.BEDROCK || id === B.WATER) return null;
    this.setBlock(x, y, z, B.AIR, true, false);
    // plants resting on top pop off too
    const above = this.getBlock(x, y + 1, z);
    if (isPlantBlock(above)) this.setBlock(x, y + 1, z, B.AIR, true, false);
    this._dirtyAround(x, z);
    return id;
  }

  placeBlock(x, y, z, id) {
    if (!this.inBounds(x, y, z)) return false;
    const cur = this.getBlock(x, y, z);
    if (cur !== B.AIR && cur !== B.WATER && !isPlantBlock(cur)) return false;
    this.setBlock(x, y, z, id, true, true);
    return true;
  }

  /* Ground height for mobs, scanning actual blocks (including player builds). */
  findGround(x, z, refY) {
    if (x < 0 || x >= this.size || z < 0 || z >= this.size) return null;
    const start = Math.min(this.height - 3, Math.max(1, Math.floor(refY) + 3));
    for (let y = start; y >= 1; y--) {
      const id = this.getBlock(x, y, z);
      if (id === B.AIR || id === B.WATER || BLOCKS[id].plant) continue;
      if (id === B.LEAVES) return null;
      if (!isSolidBlock(id)) continue;
      const a = this.getBlock(x, y + 1, z), b = this.getBlock(x, y + 2, z);
      const pass = (v) => v === B.AIR || isPlantBlock(v);
      if (pass(a) && pass(b)) return y;
      return null;
    }
    return null;
  }

  /* Voxel DDA raycast; ignores water, includes plants. */
  raycast(ox, oy, oz, dx, dy, dz, maxDist = 6) {
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len; dy /= len; dz /= len;
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
    const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
    const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
    let tMaxX = dx === 0 ? Infinity : (dx > 0 ? (x + 1 - ox) / dx : (ox - x) / -dx);
    let tMaxY = dy === 0 ? Infinity : (dy > 0 ? (y + 1 - oy) / dy : (oy - y) / -dy);
    let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? (z + 1 - oz) / dz : (oz - z) / -dz);
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 400; i++) {
      const id = this.getBlock(x, y, z);
      if (id !== 0 && id !== B.WATER) {
        return { x, y, z, id, nx, ny, nz, dist: t, px: x + nx, py: y + ny, pz: z + nz };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX; t = tMaxX; tMaxX += tDeltaX; nx = -stepX; ny = 0; nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY; t = tMaxY; tMaxY += tDeltaY; nx = 0; ny = -stepY; nz = 0;
      } else {
        z += stepZ; t = tMaxZ; tMaxZ += tDeltaZ; nx = 0; ny = 0; nz = -stepZ;
      }
      if (t > maxDist) break;
    }
    return null;
  }

  /* ---------- World-space wrappers (world coords are centred on origin) ---------- */
  _localXZ(wx, wz) { return [Math.floor(wx) + WORLD_HALF, Math.floor(wz) + WORLD_HALF]; }
  inBoundsWorld(wx, wy, wz) {
    const [x, z] = this._localXZ(wx, wz);
    return this.inBounds(x, Math.floor(wy), z);
  }
  getBlockWorld(wx, wy, wz) {
    const [x, z] = this._localXZ(wx, wz);
    return this.getBlock(x, Math.floor(wy), z);
  }
  placeBlockWorld(wx, wy, wz, id) {
    const [x, z] = this._localXZ(wx, wz);
    return this.placeBlock(x, Math.floor(wy), z, id);
  }
  breakBlockWorld(wx, wy, wz) {
    const [x, z] = this._localXZ(wx, wz);
    return this.breakBlock(x, Math.floor(wy), z);
  }
  raycastWorld(ox, oy, oz, dx, dy, dz, maxDist = 6) {
    const hit = this.raycast(ox + WORLD_HALF, oy, oz + WORLD_HALF, dx, dy, dz, maxDist);
    if (!hit) return null;
    return {
      ...hit,
      x: hit.x - WORLD_HALF, z: hit.z - WORLD_HALF,
      px: hit.px - WORLD_HALF, pz: hit.pz - WORLD_HALF,
    };
  }

  /* ---------- Save helpers ---------- */
  applyMods(list) {
    if (!Array.isArray(list)) return;
    for (const pair of list) {
      if (!pair || pair.length < 2) continue;
      const i = pair[0] | 0, id = pair[1] | 0;
      if (i >= 0 && i < this.blocks.length && id >= 0 && id < BLOCKS.length) {
        this.blocks[i] = id;
        this.mods.set(i, id);
      }
    }
    for (let cz = 0; cz < this.size / CHUNK; cz++) for (let cx = 0; cx < this.size / CHUNK; cx++) this._rebuildChunk(cx, cz);
  }

  serializeMods() {
    const out = [];
    for (const [i, id] of this.mods) out.push([i, id]);
    return out;
  }

  dispose() {
    this.scene.remove(this.root);
    for (const c of this.chunks.values()) {
      for (const m of [c.solid, c.plants, c.water]) if (m) m.geometry.dispose();
    }
    for (const m of [this.ocean, this.oceanFloor]) {
      if (m) { m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    }
    this.chunks.clear();
  }
}
