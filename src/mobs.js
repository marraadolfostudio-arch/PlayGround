import * as THREE from '../vendor/three.module.js';
import { B } from './blocks.js';
import { WORLD_HALF, WORLD_SIZE, SEA_LEVEL } from './world.js';
import { hashString, mulberry32 } from './noise.js';

/* =========================================================
   Blocky passive mobs (pigs, sheep, chickens) that wander
   across the island, step over single blocks and animate.
   Every mob is built from a handful of merged, vertex-coloured
   meshes so the whole herd stays cheap to draw.
   ========================================================= */

const TAU = Math.PI * 2;

const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

class BoxBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.idx = [];
    this._c = new THREE.Color();
  }
  box(hex, x, y, z, w, h, d) {
    const c = this._c.setHex(hex);
    const r = c.r, g = c.g, b = c.b;
    for (const F of FACES) {
      const base = this.pos.length / 3;
      const [nx, ny, nz] = F.n, [ux, uy, uz] = F.u, [vx, vy, vz] = F.v;
      for (let k = 0; k < 4; k++) {
        const su = CORNERS[k][0], sv = CORNERS[k][1];
        this.pos.push(
          x + nx * w * 0.5 + ux * su * w * 0.5 + vx * sv * w * 0.5,
          y + ny * h * 0.5 + uy * su * h * 0.5 + vy * sv * h * 0.5,
          z + nz * d * 0.5 + uz * su * d * 0.5 + vz * sv * d * 0.5,
        );
        this.nor.push(nx, ny, nz);
        this.col.push(r, g, b);
      }
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export class MobManager {
  constructor(scene, world, seedStr) {
    this.scene = scene;
    this.world = world;
    this.root = new THREE.Group();
    this.root.name = 'mobs';
    scene.add(this.root);
    this.mobMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.geometries = new Set();
    this.mobs = [];
    this.elapsed = 0;
    this.rng = mulberry32(hashString(seedStr + ':mobs'));
    this._spawnAll();
  }

  _geo(builder) {
    const g = builder.geometry();
    this.geometries.add(g);
    return g;
  }

  _mesh(builder) {
    const m = new THREE.Mesh(this._geo(builder), this.mobMat);
    m.castShadow = true;
    m.receiveShadow = false;
    return m;
  }

  buildModel(kind) {
    const model = new THREE.Group();
    const legs = [];
    let head = new THREE.Group();
    const leg = (builder, lx, ly, lz) => {
      const m = this._mesh(builder);
      m.position.set(lx, ly, lz);
      model.add(m);
      legs.push(m);
    };

    if (kind === 'pig') {
      const bodyC = 0xf0a4ab, darkC = 0xd98b94, skin = 0x1c1516;
      const body = new BoxBuilder();
      body.box(bodyC, 0, 0.72, 0, 0.92, 0.6, 1.2);
      body.box(darkC, 0, 0.82, -0.64, 0.12, 0.12, 0.12);
      model.add(this._mesh(body));

      head.position.set(0, 0.88, 0.72);
      const h = new BoxBuilder();
      h.box(bodyC, 0, 0, 0, 0.5, 0.46, 0.46);
      h.box(darkC, 0, -0.07, 0.27, 0.26, 0.18, 0.1);
      h.box(0x8f5560, 0, -0.07, 0.325, 0.07, 0.06, 0.02);
      h.box(skin, -0.16, 0.07, 0.235, 0.065, 0.065, 0.02);
      h.box(skin, 0.16, 0.07, 0.235, 0.065, 0.065, 0.02);
      h.box(bodyC, -0.19, 0.27, -0.02, 0.14, 0.14, 0.08);
      h.box(bodyC, 0.19, 0.27, -0.02, 0.14, 0.14, 0.08);
      head.add(this._mesh(h));
      model.add(head);

      const lg = new BoxBuilder();
      lg.box(darkC, 0, 0, 0, 0.22, 0.44, 0.22);
      const legGeo = this._geo(lg);
      for (const [lx, lz] of [[-0.28, 0.38], [0.28, 0.38], [-0.28, -0.4], [0.28, -0.4]]) {
        const m = new THREE.Mesh(legGeo, this.mobMat);
        m.castShadow = true;
        m.position.set(lx, 0.22, lz);
        model.add(m);
        legs.push(m);
      }
    } else if (kind === 'sheep') {
      const wool = [0xf3f0e5, 0xe8e3d2, 0xd8d2c4, 0xf6f2ea][Math.floor(this.rng() * 4)];
      const face = 0x3f3836, legC = 0x4b4441;
      const body = new BoxBuilder();
      body.box(wool, 0, 0.92, 0, 1.0, 0.8, 1.25);
      body.box(wool, 0, 1.34, -0.05, 0.82, 0.16, 0.92);
      body.box(0xe0dccf, 0, 0.7, 0.25, 1.04, 0.26, 0.6);
      model.add(this._mesh(body));

      head.position.set(0, 1.0, 0.74);
      const h = new BoxBuilder();
      h.box(wool, 0, 0.2, -0.06, 0.52, 0.24, 0.46);
      h.box(face, 0, 0, 0.08, 0.44, 0.44, 0.44);
      h.box(0x191616, -0.13, 0.06, 0.31, 0.08, 0.09, 0.02);
      h.box(0x191616, 0.13, 0.06, 0.31, 0.08, 0.09, 0.02);
      h.box(0xb9b2a5, -0.27, 0.1, 0, 0.12, 0.12, 0.3);
      h.box(0xb9b2a5, 0.27, 0.1, 0, 0.12, 0.12, 0.3);
      head.add(this._mesh(h));
      model.add(head);

      const lg = new BoxBuilder();
      lg.box(legC, 0, 0, 0, 0.2, 0.54, 0.2);
      const legGeo = this._geo(lg);
      for (const [lx, lz] of [[-0.3, 0.38], [0.3, 0.38], [-0.3, -0.4], [0.3, -0.4]]) {
        const m = new THREE.Mesh(legGeo, this.mobMat);
        m.castShadow = true;
        m.position.set(lx, 0.27, lz);
        model.add(m);
        legs.push(m);
      }
    } else {
      const white = 0xf4f2ea, shade = 0xdedbd0, red = 0xc9372f, beak = 0xf0b02e, legC = 0xe2a12a;
      const body = new BoxBuilder();
      body.box(white, 0, 0.44, 0, 0.44, 0.4, 0.56);
      body.box(shade, 0, 0.48, -0.31, 0.18, 0.38, 0.08);
      model.add(this._mesh(body));

      head.position.set(0, 0.74, 0.28);
      const h = new BoxBuilder();
      h.box(white, 0, 0, 0, 0.3, 0.3, 0.3);
      h.box(beak, 0, -0.02, 0.2, 0.15, 0.08, 0.15);
      h.box(red, 0, -0.11, 0.16, 0.09, 0.12, 0.07);
      h.box(red, 0, 0.17, 0.02, 0.08, 0.11, 0.12);
      h.box(0x1b1717, -0.09, 0.05, 0.151, 0.045, 0.05, 0.02);
      h.box(0x1b1717, 0.09, 0.05, 0.151, 0.045, 0.05, 0.02);
      head.add(this._mesh(h));
      model.add(head);

      for (const lx of [-0.11, 0.11]) {
        const lg = new BoxBuilder();
        lg.box(legC, 0, 0, 0, 0.06, 0.24, 0.06);
        leg(lg, lx, 0.12, 0.02);
      }
    }
    return { model, legs, head };
  }

  spawn(kind, wx, wy, wz) {
    const built = this.buildModel(kind);
    const g = new THREE.Group();
    g.add(built.model);
    g.position.set(wx, wy, wz);
    this.root.add(g);
    const angle = this.rng() * TAU;
    g.rotation.y = angle;
    const mob = {
      kind, root: g, model: built.model, legs: built.legs, head: built.head,
      x: wx, y: wy, z: wz, angle, speed: 0, timer: this.rng() * 2,
      phase: this.rng() * 6, seedPhase: this.rng() * 10, baseY: wy,
    };
    this.mobs.push(mob);
    return mob;
  }

  _spawnAll() {
    const kinds = ['pig', 'sheep', 'chicken', 'pig', 'sheep', 'sheep', 'pig', 'chicken', 'sheep'];
    const w = this.world;
    const spawnWx = w.spawn.x, spawnWz = w.spawn.z;
    for (const kind of kinds) {
      let placed = false;
      for (let t = 0; t < 160 && !placed; t++) {
        const ang = this.rng() * TAU, dist = 5 + this.rng() * 22;
        const wx = spawnWx + Math.cos(ang) * dist, wz = spawnWz + Math.sin(ang) * dist;
        const lx = Math.floor(wx) + WORLD_HALF, lz = Math.floor(wz) + WORLD_HALF;
        if (lx < 2 || lz < 2 || lx >= WORLD_SIZE - 2 || lz >= WORLD_SIZE - 2) continue;
        const h = w.terrainH[lz * WORLD_SIZE + lx];
        if (h < SEA_LEVEL + 2) continue;
        if (w.biomeAt(Math.floor(wx), Math.floor(wz), h) !== 'grass') continue;
        if (w.getBlock(lx, h, lz) !== B.GRASS) continue;
        if (w.getBlock(lx, h + 1, lz) !== 0 || w.getBlock(lx, h + 2, lz) !== 0) continue;
        const g = w.findGround(lx, lz, h + 1);
        if (g === null || Math.abs((g + 1) - (h + 1)) > 0.01) continue;
        let ok = true;
        for (const m of this.mobs) if (Math.hypot(m.x - wx, m.z - wz) < 2.5) { ok = false; break; }
        if (!ok) continue;
        this.spawn(kind, Math.floor(wx) + 0.5, h + 1, Math.floor(wz) + 0.5);
        placed = true;
      }
    }
  }

  update(dt, playerPos) {
    this.elapsed += dt;
    const w = this.world;
    for (const m of this.mobs) {
      m.timer -= dt;
      if (m.timer <= 0) {
        m.timer = 1.6 + this.rng() * 4.2;
        if (this.rng() < 0.32) {
          m.speed = 0;
        } else {
          m.speed = (m.kind === 'chicken' ? 1.25 : m.kind === 'pig' ? 0.95 : 0.8) * (0.75 + this.rng() * 0.5);
          m.angle = this.rng() * TAU;
          // steer back toward the island's centre when far away
          const dx = m.x - w.spawn.x, dz = m.z - w.spawn.z;
          if (Math.hypot(dx, dz) > 26) m.angle = Math.atan2(-dx, -dz) + (this.rng() - 0.5) * 0.9;
        }
      }
      let moving = false;
      if (m.speed > 0) {
        const nx = m.x + Math.sin(m.angle) * m.speed * dt;
        const nz = m.z + Math.cos(m.angle) * m.speed * dt;
        const lx = Math.floor(nx) + WORLD_HALF, lz = Math.floor(nz) + WORLD_HALF;
        if (lx < 2 || lz < 2 || lx >= WORLD_SIZE - 2 || lz >= WORLD_SIZE - 2) {
          m.timer = 0.2; m.speed = 0;
        } else {
          const g = w.findGround(lx, lz, m.y);
          const waterAhead = g !== null && w.getBlock(lx, g + 1, lz) === B.WATER;
          if (g === null || waterAhead || Math.abs((g + 1) - m.y) > 1.05) {
            m.angle += Math.PI * (0.55 + this.rng() * 0.9);
            m.timer = Math.min(m.timer, 0.35);
          } else {
            m.x = nx; m.z = nz;
            const targetY = g + 1;
            m.y += (targetY - m.y) * (1 - Math.exp(-11 * dt));
            moving = true;
          }
        }
      }
      // face the heading directly; small snaps are hardly noticeable on wanderers
      m.root.rotation.y = m.angle;
      m.root.position.set(m.x, m.y, m.z);
      if (moving) {
        m.phase += dt * m.speed * 7.5;
        const swing = Math.sin(m.phase) * 0.55;
        m.legs.forEach((leg, i) => {
          const s = i % 2 === 0 ? 1 : -1;
          leg.rotation.x += (swing * s - leg.rotation.x) * Math.min(1, dt * 14);
        });
        m.model.position.y = Math.abs(Math.sin(m.phase)) * 0.03;
        m.head.rotation.y += (0 - m.head.rotation.y) * Math.min(1, dt * 5);
      } else {
        m.legs.forEach((leg) => { leg.rotation.x *= Math.max(0, 1 - dt * 8); });
        m.model.position.y += (0 - m.model.position.y) * Math.min(1, dt * 8);
        const look = Math.sin(this.elapsed * 0.6 + m.seedPhase) * 0.38;
        m.head.rotation.y += (look - m.head.rotation.y) * Math.min(1, dt * 2.5);
      }
      // look toward a nearby idle player
      if (playerPos && !moving) {
        const dx = playerPos.x - m.x, dz = playerPos.z - m.z;
        if (dx * dx + dz * dz < 20) {
          const want = Math.atan2(dx, dz) - m.angle;
          const wrapped = Math.atan2(Math.sin(want), Math.cos(want));
          m.head.rotation.y += (Math.max(-0.6, Math.min(0.6, wrapped)) - m.head.rotation.y) * Math.min(1, dt * 2);
        }
      }
    }
  }

  dispose() {
    this.scene.remove(this.root);
    for (const g of this.geometries) g.dispose();
    this.geometries.clear();
    this.mobMat.dispose();
    this.mobs.length = 0;
  }
}
