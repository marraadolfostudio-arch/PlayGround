import * as THREE from '../vendor/three.module.js';
import {
  concreteFacadeTexture, asphaltTexture, sidewalkTexture, barkTexture,
  glowTexture, smokeTexture, makeCanvasTexture, mulberry32,
} from './textures.js';

/* =========================================================
   Ambiente — metropoli morta, 4 atmosfere, gruppi scenici.
   Costruito una sola volta; i livelli accendono/spegnono
   gruppi di oggetti e cambiano cielo, luci, nebbia e particelle.
   ========================================================= */

const TAU = Math.PI * 2;

function glowSprite(hex, scale, opacity = 0.5, fog = true) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(hex), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity,
  });
  if (!fog) mat.fog = false;
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(scale);
  return s;
}

function meshOf(geo, mat, parent, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function signTexture(text, color, vertical) {
  const w = vertical ? 128 : 512, h = vertical ? 512 : 128;
  return makeCanvasTexture(w, h, (ctx) => {
    ctx.fillStyle = 'rgba(6,8,13,0.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (vertical) {
      const chars = [...text.replace(/\s/g, '')];
      const step = (h - 70) / chars.length;
      ctx.font = 'bold 72px "Courier New", monospace';
      chars.forEach((ch, i) => ctx.fillText(ch, w / 2, 36 + step * (i + 0.5)));
    } else {
      let size = 70;
      ctx.font = `bold ${size}px "Courier New", monospace`;
      while (ctx.measureText(text).width > w - 56 && size > 18) {
        size -= 3;
        ctx.font = `bold ${size}px "Courier New", monospace`;
      }
      ctx.fillText(text, w / 2, h / 2 + 4);
    }
  });
}

export function createWorld(scene, renderer) {
  const rnd = mulberry32(2065);
  const r = (a, b) => a + rnd() * (b - a);

  scene.fog = new THREE.FogExp2(0x141c29, 0.0098);

  /* ---------- Cielo ---------- */
  const skyUniforms = {
    uLow: { value: new THREE.Color(0x4f2a23) },
    uMid: { value: new THREE.Color(0x131a29) },
    uHigh: { value: new THREE.Color(0x050912) },
    uGlow: { value: new THREE.Color(0x9a3a1e) },
    uGlowDir: { value: new THREE.Vector3(-0.34, 0.28, -1).normalize() },
    uStars: { value: 0.9 },
    uFlash: { value: 0 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(240, 32, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uLow, uMid, uHigh, uGlow, uGlowDir;
        uniform float uStars, uFlash;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uLow, uMid, smoothstep(0.42, 0.58, h));
          col = mix(col, uHigh, smoothstep(0.58, 0.96, h));
          float glow = pow(max(dot(d, uGlowDir), 0.0), 9.0);
          col += uGlow * glow * 0.9;
          float band = smoothstep(0.46, 0.60, h) * (1.0 - smoothstep(0.60, 0.80, h));
          col += uGlow * band * 0.14;
          vec3 g = floor(d * 190.0);
          float s = step(0.9974, hash(g));
          col += vec3(0.72, 0.82, 1.0) * s * uStars * smoothstep(0.05, 0.3, d.y);
          // lampo: il cielo si accende di bianco-azzurro, più intenso in alto
          col += vec3(0.62, 0.74, 1.0) * uFlash * (0.4 + 0.9 * smoothstep(0.43, 0.86, h));
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(6.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xffc9ae, fog: false })
  );
  moonDisc.position.set(-44, 36, -128);
  scene.add(moonDisc);
  const moonHalo = glowSprite(0xff8a5c, 62, 0.55, false);
  moonHalo.position.copy(moonDisc.position);
  scene.add(moonHalo);

  /* ---------- Luci ---------- */
  const hemi = new THREE.HemisphereLight(0x9db3d8, 0x3a2520, 1.55);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight(0xc4d2ee, 2.55);
  moonLight.position.set(-22, 34, 14);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(1024, 1024);
  moonLight.shadow.camera.left = -32;
  moonLight.shadow.camera.right = 32;
  moonLight.shadow.camera.top = 32;
  moonLight.shadow.camera.bottom = -32;
  moonLight.shadow.camera.near = 1;
  moonLight.shadow.camera.far = 110;
  moonLight.shadow.bias = -0.0008;
  scene.add(moonLight);
  scene.add(moonLight.target);

  const rimLight = new THREE.DirectionalLight(0xff6f45, 0.9);
  rimLight.position.set(26, 10, 22);
  scene.add(rimLight);

  /* ---------- Lampo ramificato che scende sulla strada ---------- */
  const lightningLight = new THREE.DirectionalLight(0xcfe2ff, 0);
  lightningLight.position.set(-24, 58, -42);
  scene.add(lightningLight);
  scene.add(lightningLight.target);

  // Luci locali: una sul punto d'impatto, una alta che accende gli edifici attorno
  const strikeLight = new THREE.PointLight(0xc4dcff, 0, 46, 2);
  scene.add(strikeLight);
  const cloudLight = new THREE.PointLight(0x9dbdff, 0, 105, 2);
  scene.add(cloudLight);

  const boltGroup = new THREE.Group();
  boltGroup.visible = false;
  scene.add(boltGroup);
  const boltCylGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true);
  const boltCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, toneMapped: false,
  });
  const boltGlowMat = new THREE.MeshBasicMaterial({
    color: 0x9fc4ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, toneMapped: false,
  });
  const boltGlowTex = glowTexture(0xcfe4ff);
  const boltSprites = [];
  let strikeRing = null;
  let strikeX = 0, strikeZ = 0;
  let baseHemiInt = 1.55, baseMoonInt = 2.55, baseExposure = 1.1;
  let lightningActive = false, lightningT = 0, lightningDur = 1.3, lightningFlash = 0, lightningPulses = [];
  const boltUp = new THREE.Vector3(0, 1, 0);

  function addBoltSegment(a, b, radius, halo = true) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.001) return;
    const q = new THREE.Quaternion().setFromUnitVectors(boltUp, dir.normalize());
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const core = new THREE.Mesh(boltCylGeo, boltCoreMat);
    core.position.copy(mid);
    core.quaternion.copy(q);
    core.scale.set(radius, len, radius);
    core.frustumCulled = false;
    core.renderOrder = 6;
    boltGroup.add(core);
    if (halo) {
      const g = new THREE.Mesh(boltCylGeo, boltGlowMat);
      g.position.copy(mid);
      g.quaternion.copy(q);
      g.scale.set(radius * 4.4, len, radius * 4.4);
      g.frustumCulled = false;
      g.renderOrder = 5;
      boltGroup.add(g);
    }
  }

  function addBoltPointGlow(x, y, z, scale, opacity) {
    const mat = new THREE.SpriteMaterial({
      map: boltGlowTex, color: 0xffffff, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x, y, z);
    sp.scale.setScalar(scale);
    boltGroup.add(sp);
    boltSprites.push(sp);
  }

  function spawnBoltBranch(start, dx, dy, dz, length, radius, depth) {
    const d = new THREE.Vector3(dx, dy, dz).normalize();
    const segs = Math.max(3, Math.round(length / 1.7));
    let prev = start.clone();
    for (let i = 1; i <= segs; i++) {
      const step = length / segs;
      const t = i / segs;
      const p = new THREE.Vector3(
        prev.x + d.x * step + (Math.random() - 0.5) * 1.7,
        Math.max(0.07, prev.y + d.y * step + (Math.random() - 0.5) * 0.9 - 0.12),
        prev.z + d.z * step + (Math.random() - 0.5) * 1.3
      );
      addBoltSegment(prev, p, radius * (1 - t * 0.55), true);
      if (depth < 2 && i < segs && Math.random() < 0.62) {
        const a = Math.random() * TAU;
        const l2 = length * (0.28 + Math.random() * 0.3);
        spawnBoltBranch(p, Math.cos(a) * 0.85 + d.x * 0.5, -0.62 - Math.random() * 0.3, Math.sin(a) * 0.85 + d.z * 0.5, l2, radius * 0.58, depth + 1);
      }
      prev = p;
      if (p.y <= 0.09 && Math.random() < 0.7) break;
    }
  }

  function buildLightningBolt(playerPos) {
    for (let i = boltGroup.children.length - 1; i >= 0; i--) {
      const ch = boltGroup.children[i];
      boltGroup.remove(ch);
      if (ch.isSprite) ch.material.dispose();
    }
    boltSprites.length = 0;
    const px = playerPos ? playerPos.x : 0;
    const sx = Math.max(-54, Math.min(54, px + (Math.random() * 2 - 1) * 21));
    const sz = -8.2 + Math.random() * 12.6;
    strikeX = sx; strikeZ = sz;

    const topX = Math.max(-64, Math.min(64, sx + (Math.random() - 0.5) * 20));
    const topZ = sz - 9 - Math.random() * 12;
    const segs = 20;
    const main = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = 4.4 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92) + 0.5;
      const x = topX + (sx - topX) * t + (i === 0 || i === segs ? 0 : (Math.random() - 0.5) * jitter);
      const z = topZ + (sz - topZ) * t + (i === 0 || i === segs ? 0 : (Math.random() - 0.5) * jitter * 0.75);
      const y = 54 * (1 - t);
      main.push(new THREE.Vector3(x, Math.max(0.06, y), z));
    }
    for (let i = 0; i < main.length - 1; i++) {
      const t = i / (main.length - 1);
      addBoltSegment(main[i], main[i + 1], 0.11 * (1 - t * 0.38), true);
    }

    // ramificazioni: molte partono in basso, così restano visibili sopra la strada
    const branchAnchors = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
    let branches = 0;
    for (const idx of branchAnchors) {
      const p = main[idx];
      if (p.y < 1.2) continue;
      const nearGround = p.y < 15;
      const chance = nearGround ? 0.78 : 0.42;
      if (Math.random() > chance) continue;
      const side = Math.random() < 0.5 ? -1 : 1;
      const dx = side * (0.45 + Math.random() * 0.85);
      const dz = (Math.random() - 0.5) * 1.05;
      const dy = -(0.55 + Math.random() * 0.55);
      const len = p.y < 12 ? 3.6 + Math.random() * 6.2 : 5 + Math.random() * 8;
      spawnBoltBranch(p, dx, dy, dz, len, 0.055, 0);
      branches++;
      if (branches >= 11) break;
    }
    // un paio di rami lunghi che scendono fino a terra
    const groundBranches = 2 + Math.floor(Math.random() * 2);
    for (let k = 0; k < groundBranches; k++) {
      const idx = 14 + Math.floor(Math.random() * 5);
      const p = main[Math.min(main.length - 1, idx)];
      const side = Math.random() < 0.5 ? -1 : 1;
      const tx = sx + side * (2.2 + Math.random() * 6.5);
      const tz = sz + (Math.random() - 0.5) * 5.5;
      const midP = new THREE.Vector3((p.x + tx) / 2 + (Math.random() - 0.5) * 2, p.y * 0.45, (p.z + tz) / 2 + (Math.random() - 0.5) * 2);
      const endP = new THREE.Vector3(tx, 0.07, tz);
      addBoltSegment(p, midP, 0.05, true);
      addBoltSegment(midP, endP, 0.032, true);
      spawnBoltBranch(midP, (Math.random() - 0.5) * 1.2, -0.7, (Math.random() - 0.5) * 1.2, 2.4 + Math.random() * 2.2, 0.026, 2);
      addBoltPointGlow(tx, 0.25, tz, 2.4, 0.5);
    }

    addBoltPointGlow(sx, 0.7, sz, 7.5, 0.7);
    addBoltPointGlow(sx, 5.0, sz, 5.2, 0.28);
    addBoltPointGlow(sx - 1.5, 11.0, sz, 6.4, 0.2);

    if (!strikeRing) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xcfe4ff, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
      });
      strikeRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 56), ringMat);
      strikeRing.rotation.x = -Math.PI / 2;
      strikeRing.renderOrder = 6;
      scene.add(strikeRing);
    }
    strikeRing.position.set(sx, 0.065, sz);
    strikeRing.material.opacity = 0;
  }

  function triggerLightning(playerPos) {
    lightningActive = true;
    lightningT = 0;
    lightningPulses = [{ t: 0, w: 0.1, a: 1 }];
    let pt = 0.15 + Math.random() * 0.08;
    const extra = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < extra; i++) {
      lightningPulses.push({ t: pt, w: 0.04 + Math.random() * 0.06, a: 0.6 + Math.random() * 0.4 });
      pt += 0.09 + Math.random() * 0.2;
    }
    lightningDur = Math.min(1.45, pt + 0.42);
    buildLightningBolt(playerPos);
    strikeLight.position.set(strikeX, 3.2, strikeZ);
    cloudLight.position.set(strikeX, 17, strikeZ - 3);
    boltGroup.visible = true;
  }

  function updateLightning(dt) {
    if (lightningActive) {
      lightningT += dt;
      if (lightningT >= lightningDur) {
        lightningActive = false;
        lightningFlash = 0;
      } else {
        let f = 0;
        for (const p of lightningPulses) {
          const d = Math.abs(lightningT - p.t);
          if (d < p.w) f = Math.max(f, p.a * (1 - d / p.w));
        }
        f = Math.max(f, 0.16 * Math.max(0, 1 - lightningT / lightningDur));
        lightningFlash = Math.min(1, f);
      }
    } else if (lightningFlash > 0) {
      lightningFlash = 0;
    }
    const f = lightningFlash;
    skyUniforms.uFlash.value = f;
    lightningLight.intensity = f * 11;
    strikeLight.intensity = f * 480;
    cloudLight.intensity = f * 720;
    hemi.intensity = baseHemiInt * (1 + f * 1.5);
    moonLight.intensity = baseMoonInt * (1 + f * 0.8);
    renderer.toneMappingExposure = baseExposure + f * 0.42;
    boltGroup.visible = f > 0.015 && boltGroup.children.length > 0;
    boltCoreMat.opacity = Math.min(1, 0.25 + f * 1.15);
    boltGlowMat.opacity = 0.1 + f * 0.42;
    if (strikeRing) {
      const k = lightningActive ? Math.min(1, lightningT / Math.max(0.2, lightningDur * 0.65)) : 1;
      strikeRing.scale.setScalar(1 + k * 7.5);
      strikeRing.material.opacity = lightningActive ? f * 0.85 * (1 - k * 0.75) : 0;
    }
  }

  /* ---------- Materiali condivisi ---------- */
  const M = {
    concrete: new THREE.MeshStandardMaterial({ color: 0x3d4047, roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.86, metalness: 0.25 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x555b64, roughness: 0.46, metalness: 0.78 }),
    pole: new THREE.MeshStandardMaterial({ color: 0x232730, roughness: 0.58, metalness: 0.62 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x5c2d1f, roughness: 0.92, metalness: 0.25 }),
    burnt: new THREE.MeshStandardMaterial({ color: 0x29231f, roughness: 0.96, metalness: 0.1 }),
    tire: new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x0e1c28, roughness: 0.16, metalness: 0.85, emissive: 0x06131c, emissiveIntensity: 0.5, envMapIntensity: 1.3,
    }),
    lampCyan: new THREE.MeshBasicMaterial({ color: 0xbdefff, toneMapped: false }),
    lampWarm: new THREE.MeshBasicMaterial({ color: 0xffcf8e, toneMapped: false }),
    roof: new THREE.MeshStandardMaterial({ color: 0x171a21, roughness: 0.95 }),
    puddle: new THREE.MeshStandardMaterial({
      color: 0x0c1118, roughness: 0.05, metalness: 0.92, transparent: true, opacity: 0.8, envMapIntensity: 2.4,
    }),
  };

  const world = new THREE.Group();
  scene.add(world);

  /* ---------- Strada ---------- */
  const baseGround = meshOf(
    new THREE.PlaneGeometry(360, 360),
    new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 1 }),
    world, 0, -0.05, 0, false
  );
  baseGround.rotation.x = -Math.PI / 2;

  const asphalt = asphaltTexture();
  asphalt.repeat.set(15, 3.4);
  asphalt.anisotropy = 8;
  const street = meshOf(
    new THREE.PlaneGeometry(160, 28),
    new THREE.MeshStandardMaterial({ map: asphalt, color: 0xb9c0ca, roughness: 0.84, metalness: 0.18, envMapIntensity: 0.75 }),
    world, 0, 0, 0, false
  );
  street.rotation.x = -Math.PI / 2;

  const swTex = sidewalkTexture();
  swTex.repeat.set(26, 1);
  const sidewalkMat = new THREE.MeshStandardMaterial({ map: swTex, color: 0x8d929b, roughness: 0.95 });
  for (const side of [-1, 1]) {
    meshOf(new THREE.BoxGeometry(160, 0.24, 3.5), sidewalkMat, world, 0, 0.12, side * 13.65, false);
    meshOf(new THREE.BoxGeometry(160, 0.32, 0.3), M.concrete, world, 0, 0.16, side * 11.86, false);
  }

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x8f8667, roughness: 0.9 });
  for (let x = -76; x <= 76; x += 8) {
    meshOf(new THREE.BoxGeometry(2.8, 0.012, 0.12), dashMat, world, x, 0.013, -0.2, false);
    meshOf(new THREE.BoxGeometry(2.8, 0.012, 0.12), dashMat, world, x, 0.013, 0.2, false);
  }
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x706e65, roughness: 0.95 });
  for (const z of [-8.9, 8.9]) meshOf(new THREE.BoxGeometry(160, 0.01, 0.12), edgeMat, world, 0, 0.012, z, false);
  for (const cx of [-7.5, 34]) {
    for (let z = -9.4; z <= 9.4; z += 1.7) {
      meshOf(new THREE.BoxGeometry(3.3, 0.012, 0.62), edgeMat, world, cx, 0.014, z, false);
    }
  }

  // pozzanghere che riflettono il cielo
  for (const [x, z, sx, sz] of [[-18, 2.4, 2.6, 1.2], [12, -3.2, 3.2, 1.4], [41, 1.8, 2.2, 1.0], [-38, -4.2, 2.8, 1.3], [60, -2, 2.4, 1.1], [-56, 3.4, 2.2, 1.0]]) {
    const p = meshOf(new THREE.CircleGeometry(1, 22), M.puddle, world, x, 0.009, z, false);
    p.rotation.x = -Math.PI / 2;
    p.scale.set(sx, sz, 1);
  }

  const manholeGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.02, 16);
  const manholeMat = new THREE.MeshStandardMaterial({ color: 0x1c1f24, roughness: 0.7, metalness: 0.6 });
  for (const [x, z] of [[-3, -5.2], [22, 4.8], [-30, 5.4], [48, -5.6]]) {
    meshOf(manholeGeo, manholeMat, world, x, 0.012, z, false);
  }

  /* ---------- Edifici ---------- */
  const windowBuckets = { dark: [], red: [], cyan: [], amber: [] };
  const buildingMats = [0x7f8692, 0x8a8782, 0x6f7581, 0x8d7f7b, 0x6c717a, 0x7d8888].map((c, i) =>
    new THREE.MeshStandardMaterial({
      map: concreteFacadeTexture(3 + i * 7), color: c, roughness: 0.9, metalness: 0.08, envMapIntensity: 0.4,
    }));
  const neonSigns = [];
  const signTextsV = ['NON ENTRARE', 'SETTORE 07', 'QUARANTENA', 'SILENZIO', 'ZONA ROSSA', 'OSPEDALE', '2065', 'USCITA'];
  const signPalette = ['#ff5b3d', '#79e4f5', '#ffb45e', '#ff6b6b', '#8ff0d4'];

  function makeSign(text, color, vertical, parent, x, y, z, ry) {
    const tex = signTexture(text, color, vertical);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 1.22 : 4.8, vertical ? 4.9 : 1.15), mat);
    sign.position.set(x, y, z);
    sign.rotation.y = ry;
    parent.add(sign);
    neonSigns.push({ mat, phase: r(0, 10), broken: rnd() < 0.45 });
    return sign;
  }

  function addWindowMatrix(bucket, x, y, z, ry) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
      new THREE.Vector3(1, 1, 1)
    );
    windowBuckets[bucket].push(m);
  }

  function addBuilding(side, x, w, h, d, idx, parent = world) {
    const frontZ = side === 'north' ? -15.3 : 15.3;
    const cz = side === 'north' ? frontZ - d / 2 : frontZ + d / 2;
    const mat = buildingMats[Math.floor(r(0, buildingMats.length))];
    const b = meshOf(new THREE.BoxGeometry(w, h, d), mat, parent, x, h / 2, cz);
    // cornicione
    meshOf(new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3), M.concrete, parent, x, h + 0.1, cz);
    // lastre del tetto crollate
    const slabs = 1 + Math.floor(rnd() * 2);
    for (let s = 0; s < slabs; s++) {
      const sw = w * r(0.35, 0.75), sh = r(0.5, 1.5), sd = d * r(0.4, 0.8);
      const slab = meshOf(new THREE.BoxGeometry(sw, sh, sd), M.roof, parent,
        x + r(-w * 0.22, w * 0.22), h + 0.5 + s * 0.45, cz + r(-d * 0.2, d * 0.2));
      slab.rotation.z = r(-0.24, 0.24);
      slab.rotation.x = r(-0.14, 0.14);
    }
    // antenne / tralicci
    if (rnd() < 0.55) {
      const ax = x + r(-w * 0.28, w * 0.28), az = cz + r(-d * 0.2, d * 0.2);
      const ah = r(3, 6);
      meshOf(new THREE.BoxGeometry(0.1, ah, 0.1), M.pole, parent, ax, h + ah / 2 + 0.2, az);
      meshOf(new THREE.BoxGeometry(1.1, 0.06, 0.06), M.pole, parent, ax, h + ah * 0.8, az);
      meshOf(new THREE.BoxGeometry(0.06, 0.06, 0.9), M.pole, parent, ax, h + ah * 0.6, az);
    }
    // finestre sulla facciata
    const faceDir = side === 'north' ? 1 : -1;
    const ry = side === 'north' ? 0 : Math.PI;
    const cols = Math.max(2, Math.floor((w - 1.8) / 2.05));
    const startX = x - ((cols - 1) * 2.05) / 2;
    for (let y = 3.3; y < h - 1.2; y += 2.65) {
      for (let c = 0; c < cols; c++) {
        if (rnd() < 0.26) continue;
        const rr = rnd();
        let bucket = 'dark';
        if (rr > 0.94) bucket = 'red';
        else if (rr > 0.895) bucket = 'cyan';
        else if (rr > 0.82) bucket = 'amber';
        addWindowMatrix(bucket, startX + c * 2.05, y, frontZ + faceDir * 0.07, ry);
      }
    }
    // insegne al neon
    if (idx % 2 === 0 || rnd() < 0.35) {
      const vertical = rnd() < 0.55;
      const text = signTextsV[(idx + (side === 'north' ? 0 : 3)) % signTextsV.length];
      const color = signPalette[Math.floor(r(0, signPalette.length))];
      const sx = x + r(-w * 0.28, w * 0.28);
      const sy = vertical ? r(5.2, Math.max(5.6, Math.min(10, h - 3))) : r(4.2, Math.max(4.6, Math.min(8, h - 3)));
      makeSign(text, color, vertical, parent, sx, sy, frontZ + faceDir * 0.14, ry);
    }
    return b;
  }

  for (const side of ['north', 'south']) {
    let x = -88 + (side === 'south' ? 2.5 : 0);
    let i = 0;
    while (x < 88) {
      const w = r(7.2, 10.8);
      const h = side === 'north' ? r(12, 34) : r(11, 27);
      const d = r(8.5, 12);
      const cx = x + w / 2;
      // facciate più basse al centro: lasciano respiro allo skyline e alle insegne
      const bh = (side === 'north' && cx > -14 && cx < 14) ? r(8.2, 10.8) : h;
      addBuilding(side, cx, w, bh, d, i++);
      x += w + r(0.25, 1.5);
    }
  }

  /* ---------- Muri degli edifici distruggibili ---------- */
  const wallSegments = [];
  const wallDebris = [];
  const wallChunkGeo = new THREE.BoxGeometry(1, 1, 1);
  const wallGlassMats = [
    new THREE.MeshStandardMaterial({ color: 0x0d1a25, roughness: 0.25, metalness: 0.7, envMapIntensity: 1.1 }),
    new THREE.MeshBasicMaterial({ color: 0xd8844a, toneMapped: false }),
    new THREE.MeshBasicMaterial({ color: 0x5bb6c8, toneMapped: false }),
  ];
  const wallRecessMat = new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.98, metalness: 0.05 });
  {
    for (const side of [-1, 1]) {
      let wx = -78;
      let wi = 0;
      while (wx < 78) {
        const ww = 6.2 + r(0, 0.9);
        const wh = 5.4 + r(0, 2.3);
        const cx = wx + ww / 2;
        const mat = buildingMats[Math.floor(r(0, buildingMats.length))];
        const g = new THREE.Group();
        world.add(g);

        // pannello del muro
        const panel = meshOf(new THREE.BoxGeometry(ww, wh, 0.5), mat, g, cx, wh / 2, side * 15.48);
        panel.userData.wallPanel = true;
        // nicchia buia rivelata dopo la distruzione
        const recess = meshOf(new THREE.PlaneGeometry(ww * 0.96, wh * 0.94), wallRecessMat, g, cx, wh / 2, side * 15.29, false);
        recess.rotation.y = side < 0 ? 0 : Math.PI;
        recess.receiveShadow = false;
        // cornicione superiore
        meshOf(new THREE.BoxGeometry(ww + 0.16, 0.3, 0.62), M.concrete, g, cx, wh + 0.12, side * 15.46);
        // finestra sulla facciata
        const glassMat = (wi + (side > 0 ? 1 : 0)) % 5 === 0
          ? wallGlassMats[1 + ((wi + (side > 0 ? 1 : 0)) % 4 === 0 ? 1 : 0)]
          : wallGlassMats[0];
        const windowMesh = meshOf(new THREE.PlaneGeometry(1.5, 1.85), glassMat, g, cx + (rnd() < 0.5 ? -ww * 0.22 : ww * 0.22), 3.05, side * 15.215, false);
        windowMesh.rotation.y = side < 0 ? 0 : Math.PI;
        windowMesh.receiveShadow = false;
        const frameTop = meshOf(new THREE.BoxGeometry(1.76, 0.14, 0.2), M.concrete, g, windowMesh.position.x, 4.04, side * 15.25, false);
        frameTop.castShadow = false;

        wallSegments.push({
          x: cx, z: side * 15.48, w: ww, h: wh, side, group: g, panelMat: mat,
          broken: false, index: wi,
        });
        wx += ww + r(0.12, 0.35);
        wi++;
      }
    }
  }

  function spawnWallDebris(seg) {
    const side = seg.side;
    const dir = -side; // verso la strada
    const n = 7;
    for (let i = 0; i < n; i++) {
      const sx = r(0.5, 1.7), sy = r(0.35, 1.2), sz = r(0.35, 0.8);
      const chunk = new THREE.Mesh(wallChunkGeo, seg.panelMat);
      chunk.position.set(
        seg.x + r(-seg.w * 0.42, seg.w * 0.42),
        r(1.0, seg.h * 0.9),
        side * 15.48 + r(-0.25, 0.25)
      );
      chunk.scale.set(sx, sy, sz);
      chunk.rotation.set(r(0, TAU), r(0, TAU), r(0, TAU));
      chunk.castShadow = true;
      scene.add(chunk);
      wallDebris.push({
        mesh: chunk,
        vx: r(-2.6, 2.6) + dir * r(1.2, 4.8),
        vy: r(2.2, 6.2),
        vz: dir * r(3.4, 7.8),
        rx: r(-6, 6), ry: r(-5, 5), rz: r(-6, 6),
        life: 0, max: 4.4,
      });
    }
    // polvere
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        map: smokeTexture(), color: 0x9a948c, transparent: true, opacity: 0.42, depthWrite: false,
      });
      const dust = new THREE.Sprite(mat);
      dust.position.set(seg.x + r(-seg.w * 0.35, seg.w * 0.35), r(1.2, 3.2), side * (14.6 + r(-0.2, 0.7)));
      const sc = r(3.0, 5.2);
      dust.scale.setScalar(sc);
      scene.add(dust);
      wallDebris.push({
        mesh: dust, dust: true, mat, baseScale: sc,
        vx: r(-0.5, 0.5), vy: r(0.6, 1.4), vz: dir * r(0.8, 2.0),
        life: 0, max: 1.9,
      });
    }
  }

  function breakWallsNear(x, z, radius) {
    let broken = 0;
    for (const seg of wallSegments) {
      if (seg.broken) continue;
      const dx = Math.max(0, Math.abs(x - seg.x) - seg.w * 0.5);
      const dz = Math.abs(z - seg.z);
      if (Math.hypot(dx, dz) <= radius) {
        seg.broken = true;
        seg.group.visible = false;
        spawnWallDebris(seg);
        broken++;
      }
    }
    return broken;
  }

  function resetWalls() {
    for (const seg of wallSegments) {
      seg.broken = false;
      seg.group.visible = true;
    }
    for (const d of wallDebris) {
      scene.remove(d.mesh);
      if (d.dust && d.mat) d.mat.dispose();
    }
    wallDebris.length = 0;
  }

  function updateWallDebris(dt) {
    for (let i = wallDebris.length - 1; i >= 0; i--) {
      const d = wallDebris[i];
      d.life += dt;
      if (d.dust) {
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        const k = Math.min(1, d.life / d.max);
        d.mat.opacity = 0.42 * (1 - k);
        d.mesh.scale.setScalar(d.baseScale * (1 + k * 1.1));
      } else {
        d.vy -= 13 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.rx * dt;
        d.mesh.rotation.y += d.ry * dt;
        d.mesh.rotation.z += d.rz * dt;
        if (d.mesh.position.y < 0.32) {
          d.mesh.position.y = 0.32;
          d.vy *= -0.32;
          d.vx *= 0.62; d.vz *= 0.62;
          d.rx *= 0.5; d.ry *= 0.5; d.rz *= 0.5;
        }
      }
      if (d.life >= d.max) {
        scene.remove(d.mesh);
        if (d.dust && d.mat) d.mat.dispose();
        wallDebris.splice(i, 1);
      }
    }
  }

  function addMegaTower(x, z, w, h, d, tiltZ = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.z = tiltZ;
    const mat = buildingMats[Math.floor(r(0, buildingMats.length))];
    const b = meshOf(new THREE.BoxGeometry(w, h, d), mat, g, 0, h / 2, 0, false);
    b.receiveShadow = false;
    for (let y = 5; y < h - 2; y += 3.1) {
      for (let cx = -Math.floor(w / 2) + 2; cx < w / 2 - 1; cx += 2.3) {
        if (rnd() < 0.45) continue;
        const rr = rnd();
        const bucket = rr > 0.9 ? 'red' : rr > 0.82 ? 'cyan' : rr > 0.65 ? 'amber' : 'dark';
        const m = new THREE.Matrix4().makeTranslation(cx, y, d / 2 + 0.04);
        windowBuckets[bucket].push({ local: m, group: g });
      }
    }
    const spire = meshOf(new THREE.ConeGeometry(w * 0.5, h * 0.2, 4), M.roof, g, w * 0.12, h + h * 0.06, 0, false);
    spire.receiveShadow = false;
    world.add(g);
    const beacon = glowSprite(0xff4f36, 11, 0.6);
    beacon.position.set(x, h + 1, z);
    world.add(beacon);
    return g;
  }
  addMegaTower(-42, -46, 13, 46, 11, 0.04);
  addMegaTower(38, -52, 15, 54, 12, -0.03);
  addMegaTower(4, -62, 12, 40, 11, 0.16);
  addMegaTower(-14, -54, 10, 36, 10, -0.12);
  addMegaTower(64, -44, 14, 42, 12, 0.05);

  function finalizeWindows() {
    const geo = new THREE.PlaneGeometry(1.08, 1.36);
    const defs = {
      dark: new THREE.MeshBasicMaterial({ color: 0x09131f }),
      red: new THREE.MeshBasicMaterial({ color: 0xc9482f, toneMapped: false }),
      cyan: new THREE.MeshBasicMaterial({ color: 0x55b4c6, toneMapped: false }),
      amber: new THREE.MeshBasicMaterial({ color: 0xb9854b, toneMapped: false }),
    };
    for (const key of Object.keys(windowBuckets)) {
      const arr = windowBuckets[key];
      if (!arr.length) continue;
      const inst = new THREE.InstancedMesh(geo, defs[key], arr.length);
      arr.forEach((item, i) => {
        if (item && item.local) {
          const worldMatrix = new THREE.Matrix4().multiplyMatrices(item.group.matrixWorld, item.local);
          inst.setMatrixAt(i, worldMatrix);
        } else {
          inst.setMatrixAt(i, item);
        }
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;
      world.add(inst);
    }
  }
  scene.updateMatrixWorld(true);
  finalizeWindows();

  // detriti (istanziati)
  {
    const count = 170;
    const geo = new THREE.DodecahedronGeometry(0.5, 0);
    const inst = new THREE.InstancedMesh(
      geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.1 }), count
    );
    const dummy = new THREE.Object3D();
    const colors = [
      new THREE.Color(0x2e3038), new THREE.Color(0x45403c), new THREE.Color(0x571f1c),
      new THREE.Color(0x2a2c31), new THREE.Color(0x3b3a36),
    ];
    for (let i = 0; i < count; i++) {
      const side = rnd() < 0.5 ? -1 : 1;
      const z = rnd() < 0.74 ? side * r(10.9, 14.8) : r(-10.2, 6.2);
      dummy.position.set(r(-72, 72), r(0.12, 0.34), z);
      dummy.position.y += z < 0 ? 0.0 : (Math.abs(z) > 11.6 ? 0.2 : 0);
      dummy.rotation.set(r(0, TAU), r(0, TAU), r(0, TAU));
      const s = r(0.25, 1.35);
      dummy.scale.set(s * r(0.7, 1.4), s * r(0.5, 1.0), s * r(0.7, 1.4));
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, colors[i % colors.length]);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    world.add(inst);
  }

  /* ---------- Relitti ---------- */
  function addWreck(x, z, rotY, colorHex, burnt = false, parent = world, y = 0.24) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    const bodyMat = burnt
      ? M.burnt
      : new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.58, metalness: 0.5, envMapIntensity: 1.1 });
    meshOf(new THREE.BoxGeometry(3.7, 0.62, 1.6), bodyMat, g, 0, 0.66, 0);
    meshOf(new THREE.BoxGeometry(3.9, 0.25, 1.72), M.dark, g, 0, 0.36, 0);
    meshOf(new THREE.BoxGeometry(1.85, 0.62, 1.4), bodyMat, g, -0.18, 1.26, 0);
    const glassF = meshOf(new THREE.BoxGeometry(0.06, 0.42, 1.2), M.glass, g, 0.77, 1.28, 0.01, false);
    glassF.rotation.z = 0.32;
    const glassB = meshOf(new THREE.BoxGeometry(0.06, 0.42, 1.2), M.glass, g, -1.13, 1.28, 0.01, false);
    glassB.rotation.z = -0.32;
    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    for (const [wx, wz] of [[1.22, 0.82], [1.22, -0.82], [-1.22, 0.82], [-1.22, -0.82]]) {
      const wh = meshOf(wheelGeo, M.tire, g, wx, 0.36, wz);
      wh.rotation.x = Math.PI / 2;
    }
    const hood = meshOf(new THREE.BoxGeometry(1.05, 0.08, 1.42), bodyMat, g, burnt ? 1.1 : 2.1, burnt ? 1.05 : 0.92, 0);
    if (burnt) hood.rotation.z = 1.0;
    const hl = meshOf(new THREE.BoxGeometry(0.08, 0.16, 0.32), new THREE.MeshBasicMaterial({ color: 0x5a2a1a }), g, 1.87, 0.72, 0.52, false);
    hl.visible = rnd() < 0.5;
    parent.add(g);
    return g;
  }
  [
    [-40, -12.6, 0.14, 0x5a2a24, false], [-23, 12.7, 3.25, 0x28343f, true], [-9, -12.7, -0.1, 0x4a4032, false],
    [8, 12.9, 3.05, 0x3d2f2d, false], [21, -12.5, 0.06, 0x23303c, true], [36, 12.6, 3.3, 0x5a3524, false],
    [49, -12.8, -0.2, 0x2f3339, false], [-53, 12.7, 3.1, 0x412c2a, true],
  ].forEach(([x, z, rr, c, b]) => addWreck(x, z, rr, c, b));

  /* ---------- Lampioni e cavi ---------- */
  function addLamp(x, side, tilt = 0) {
    const z = side * 11.55;
    const g = new THREE.Group();
    g.position.set(x, 0.24, z);
    g.rotation.z = tilt;
    meshOf(new THREE.CylinderGeometry(0.07, 0.11, 6.2, 7), M.pole, g, 0, 3.1, 0);
    meshOf(new THREE.BoxGeometry(0.16, 0.16, 1.5), M.pole, g, 0, 6.15, -side * 0.7);
    const lit = rnd() < 0.68;
    meshOf(new THREE.BoxGeometry(0.42, 0.14, 0.62), lit ? (side === -1 ? M.lampCyan : M.lampWarm) : M.dark, g, 0, 6.02, -side * 1.32, false);
    if (lit) {
      const halo = glowSprite(side === -1 ? 0x86dff4 : 0xffb468, 3.8, 0.42);
      halo.position.set(0, 5.9, -side * 1.32);
      g.add(halo);
    }
    world.add(g);
    return g;
  }
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.8, metalness: 0.2 });
  function addCable(x1, y1, z1, x2, y2, z2, sag) {
    const p0 = new THREE.Vector3(x1, y1, z1), p1 = new THREE.Vector3(x2, y2, z2);
    const pm = p0.clone().add(p1).multiplyScalar(0.5);
    pm.y -= sag;
    const curve = new THREE.CatmullRomCurve3([p0, pm, p1]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.022, 4, false), cableMat);
    tube.castShadow = false;
    world.add(tube);
  }
  const lampXs = [-62, -46.5, -31, -15.5, 0, 15.5, 31, 46.5, 62];
  lampXs.forEach((x, i) => {
    addLamp(x, -1, r(-0.05, 0.05));
    addLamp(x + 7.6, 1, r(-0.06, 0.04));
    if (i > 0) {
      addCable(lampXs[i - 1], 6.25, -11.55, x, 6.25, -11.55, 0.75);
      addCable(lampXs[i - 1] + 7.6, 6.25, 11.55, x + 7.6, 6.25, 11.55, 0.75);
    }
  });
  addCable(-15.5, 6.1, -10.9, -7.9, 6.1, 10.9, 1.5);
  addCable(31, 6.1, -10.9, 38.6, 6.1, 10.9, 1.5);

  /* ---------- Fuochi ---------- */
  const fires = [];
  function addFireBarrel(x, side, withLight, parent = world, opts = {}) {
    const z = opts.z !== undefined ? opts.z : side * 12.45;
    const g = new THREE.Group();
    g.position.set(x, opts.y !== undefined ? opts.y : 0.24, z);
    meshOf(new THREE.CylinderGeometry(0.44, 0.4, 0.95, 12), M.rust, g, 0, 0.48, 0);
    meshOf(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 12), M.dark, g, 0, 0.95, 0);
    const ember = meshOf(
      new THREE.IcosahedronGeometry(0.3, 0),
      new THREE.MeshBasicMaterial({ color: 0xff8b2e, toneMapped: false }), g, 0, 1.2, 0, false
    );
    const glow = glowSprite(0xff6a22, 4.2, 0.55);
    glow.position.set(0, 1.45, 0);
    g.add(glow);
    parent.add(g);
    let light = null;
    if (withLight) {
      light = new THREE.PointLight(0xff7030, opts.base || 26, opts.dist || 16, 2);
      light.position.set(x, 1.8, z + (side >= 0 ? -1 : 1) * 0.75);
      parent.add(light);
    }
    fires.push({ glow, light, ember, phase: r(0, 10), base: opts.base || 26, gscale: 4.2 });
  }
  addFireBarrel(-27, -1, true);
  addFireBarrel(6.5, 1, true);
  addFireBarrel(34, -1, true);
  addFireBarrel(-48, 1, false);
  addFireBarrel(52, 1, false);

  /* ---------- Insegne di sfondo e cancello ---------- */
  makeSign('SETTORE 07', '#79e4f5', true, world, 0.6, 7.6, 15.16, Math.PI);
  makeSign('NON ENTRARE', '#ff5b3d', false, world, 16.5, 5.2, 15.16, Math.PI);

  {
    const g = new THREE.Group();
    g.position.set(0, 0, -13.8);
    world.add(g);
    for (const x of [-17, -8.5, 0, 8.5, 17]) {
      meshOf(new THREE.BoxGeometry(0.35, 4.2, 0.35), M.rust, g, x, 2.1, 0);
    }
    for (const y of [2.4, 3.8]) meshOf(new THREE.BoxGeometry(35, 0.24, 0.2), M.rust, g, 0, y, 0.1);
    for (let x = -14; x <= 14; x += 7) {
      meshOf(new THREE.BoxGeometry(0.08, 1.5, 0.08), M.steel, g, x, 3.0, 0.12).rotation.z = 0.72;
    }
    makeSign('VIETATA ZONA BONIFICATA', '#ff5b3d', false, g, 0, 4.85, 0.2, 0);
    for (const x of [-17, 17]) {
      const sp = glowSprite(0xff3b24, 2.6, 0.5);
      sp.position.set(x, 4.35, 0.3);
      g.add(sp);
    }
  }

  /* ---------- Alberi morti ---------- */
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTexture(), color: 0x7a6e62, roughness: 0.95 });
  function addLimb(parent, x0, y0, z0, x1, y1, z1, r0, r1) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const m = meshOf(new THREE.CylinderGeometry(r1, r0, len, 6), barkMat, parent, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    return m;
  }
  function addDeadTree(x, z, s = 1, parent = world, y = 0.24, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(s);
    g.rotation.y = rotY;
    parent.add(g);
    addLimb(g, 0, 0, 0, 0.12, 1.9, 0.02, 0.2, 0.13);
    addLimb(g, 0.12, 1.9, 0.02, -0.05, 3.5, 0.04, 0.13, 0.07);
    addLimb(g, 0.04, 2.55, 0.03, 1.25, 3.55, 0.25, 0.075, 0.028);
    addLimb(g, 1.25, 3.55, 0.25, 1.95, 3.85, 0.42, 0.03, 0.01);
    addLimb(g, 1.25, 3.55, 0.25, 1.45, 4.25, 0.12, 0.028, 0.008);
    addLimb(g, 0.0, 3.0, 0.03, -1.1, 4.0, -0.2, 0.065, 0.022);
    addLimb(g, -1.1, 4.0, -0.2, -1.75, 4.2, -0.4, 0.024, 0.008);
    addLimb(g, 0.02, 3.35, 0.03, 0.35, 4.45, -0.25, 0.045, 0.012);
    return g;
  }
  addDeadTree(-33, 13.85, 1.0, world, 0.24, 0.6);
  addDeadTree(12, 13.95, 1.12, world, 0.24, 2.1);
  addDeadTree(41, -13.9, 0.95, world, 0.24, 1.2);

  /* ---------- Gruppo Settore 2: Piazza dei Relitti ---------- */
  const groupCrash = new THREE.Group();
  world.add(groupCrash);
  addWreck(-6, -6.4, 0.5, 0x4d3a2e, false, groupCrash, 0.02);
  addWreck(15, 6.0, -0.42, 0x2e3540, true, groupCrash, 0.02);
  addWreck(-37, 5.2, 0.2, 0x3c3a36, false, groupCrash, 0.02);
  addWreck(50, -5.5, 0.12, 0x52342a, true, groupCrash, 0.02);
  {
    // autobus schiantato
    const bus = new THREE.Group();
    bus.position.set(-51, 0.04, 2.6);
    bus.rotation.y = 0.22;
    bus.rotation.z = 0.035;
    groupCrash.add(bus);
    const busMat = new THREE.MeshStandardMaterial({ color: 0x77684a, roughness: 0.78, metalness: 0.35 });
    meshOf(new THREE.BoxGeometry(9.6, 2.5, 2.5), busMat, bus, 0, 1.55, 0);
    meshOf(new THREE.BoxGeometry(9.4, 0.7, 2.52), M.dark, bus, 0, 0.55, 0);
    meshOf(new THREE.BoxGeometry(8.6, 0.75, 2.54), M.glass, bus, 0.1, 2.1, 0, false);
    for (const wx of [-3.4, 3.2]) {
      for (const wz of [-1.28, 1.28]) {
        const wh = meshOf(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 14), M.tire, bus, wx, 0.52, wz);
        wh.rotation.x = Math.PI / 2;
      }
    }
    const busHood = meshOf(new THREE.BoxGeometry(1.3, 1.5, 2.4), busMat, bus, 5.1, 1.3, 0);
    busHood.rotation.z = -0.35;
  }
  // barricate rovesciate
  const barrierMat = new THREE.MeshStandardMaterial({ color: 0x777b80, roughness: 0.9 });
  for (const [x, z, ry, rz] of [[-22, -7.6, 0.3, 0.0], [6, 7.2, -0.2, 0.0], [33, 6.8, 0.1, 0.0], [-30, 6.6, 0.4, 1.3]]) {
    const bar = meshOf(new THREE.BoxGeometry(3.2, 0.85, 0.5), barrierMat, groupCrash, x, rz ? 0.42 : 0.45, z);
    bar.rotation.y = ry;
    bar.rotation.z = rz;
  }
  addFireBarrel(-18, 1, true, groupCrash, { z: -5.2, y: 0.02, base: 20, dist: 13 });
  addFireBarrel(30, -1, true, groupCrash, { z: 4.6, y: 0.02, base: 20, dist: 13 });
  addDeadTree(-13, 13.8, 1.05, groupCrash, 0.24, 2.6);
  addDeadTree(55, 13.8, 0.9, groupCrash, 0.24, 0.9);

  const smokes = [];

  /* ---------- Gruppo Settore 3: Distretto Ospedale ---------- */
  const groupQuarantine = new THREE.Group();
  world.add(groupQuarantine);

  function addTent(x, z, w, d, h, rot) {
    const g = new THREE.Group();
    g.position.set(x, 0.24, z);
    g.rotation.y = rot;
    groupQuarantine.add(g);
    const canvasMat = new THREE.MeshStandardMaterial({ color: 0x8e9992, roughness: 0.95, side: THREE.DoubleSide });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x69746f, roughness: 0.92, side: THREE.DoubleSide });
    meshOf(new THREE.BoxGeometry(w, h * 0.55, d), canvasMat, g, 0, h * 0.275, 0);
    const angle = Math.atan2(h * 0.45, w / 2);
    const roofLen = Math.hypot(w / 2, h * 0.45);
    for (const s of [-1, 1]) {
      const panel = meshOf(new THREE.BoxGeometry(roofLen, 0.06, d + 0.3), roofMat, g, s * w * 0.25, h * 0.775, 0);
      panel.rotation.z = -s * angle;
    }
    meshOf(new THREE.BoxGeometry(0.12, 0.1, d + 0.35), roofMat, g, 0, h, 0);
    // croce medica teal
    const crossMat = new THREE.MeshBasicMaterial({ color: 0x74e6d6, toneMapped: false });
    meshOf(new THREE.BoxGeometry(1.0, 0.26, 0.06), crossMat, g, 0, h * 0.42, d / 2 + 0.05, false);
    meshOf(new THREE.BoxGeometry(0.26, 1.0, 0.06), crossMat, g, 0, h * 0.42, d / 2 + 0.05, false);
    const door = meshOf(new THREE.PlaneGeometry(1.1, 1.5), new THREE.MeshBasicMaterial({ color: 0x05080a }), g, 0, 0.75, d / 2 + 0.02, false);
    door.renderOrder = 1;
    const l = glowSprite(0x74e6d6, 3.2, 0.4);
    l.position.set(0, h * 0.72, d / 2 + 0.25);
    g.add(l);
    return g;
  }
  addTent(-19, -13.1, 6.4, 3.2, 2.5, 0.02);
  addTent(14.5, -13.0, 6.0, 3.2, 2.4, -0.03);
  addTent(46, 13.2, 5.5, 3.0, 2.3, Math.PI + 0.02);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x33473f, roughness: 0.85, metalness: 0.2 });
  const crateMat2 = new THREE.MeshStandardMaterial({ color: 0x4a4034, roughness: 0.9, metalness: 0.15 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x74e6d6, toneMapped: false });
  function addCrate(x, z, s = 1, rot = 0, mat = crateMat, y = 0.02) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rot;
    groupQuarantine.add(g);
    meshOf(new THREE.BoxGeometry(1.1 * s, 1.0 * s, 1.1 * s), mat, g, 0, 0.5 * s, 0);
    meshOf(new THREE.BoxGeometry(1.12 * s, 0.1 * s, 1.12 * s), M.dark, g, 0, 0.82 * s, 0);
    meshOf(new THREE.BoxGeometry(0.5 * s, 0.16 * s, 0.02), stripMat, g, 0, 0.5 * s, 0.56 * s, false);
    return g;
  }
  addCrate(-6, -9.0, 1.1, 0.2);
  addCrate(-5.2, -8.6, 0.8, 0.6, crateMat2, 1.14);
  addCrate(30, -9.1, 1.0, -0.25, crateMat2);
  addCrate(31.2, -8.8, 0.75, 0.4, crateMat, 1.04);
  addCrate(5, 7.5, 1.0, 0.3);
  addCrate(-44, 7.4, 0.9, -0.2, crateMat2);

  // checkpoint con luci teal
  for (const [x, z, rot] of [[-28, -8.9, 0], [36, 7.6, Math.PI], [-48, -8.6, 0]]) {
    const g = new THREE.Group();
    g.position.set(x, 0.02, z);
    g.rotation.y = rot;
    groupQuarantine.add(g);
    meshOf(new THREE.BoxGeometry(0.18, 3.0, 0.18), M.steel, g, -2.1, 1.5, 0);
    meshOf(new THREE.BoxGeometry(0.18, 3.0, 0.18), M.steel, g, 2.1, 1.5, 0);
    meshOf(new THREE.BoxGeometry(4.4, 0.2, 0.2), M.steel, g, 0, 2.95, 0);
    meshOf(new THREE.BoxGeometry(3.4, 0.09, 0.09), M.rust, g, 0, 2.4, 0).rotation.z = -0.32;
    const sp = glowSprite(0x74e6d6, 2.4, 0.55);
    sp.position.set(0, 3.1, 0.15);
    g.add(sp);
  }

  const qLight1 = new THREE.PointLight(0x5fd8cc, 11, 14, 2);
  qLight1.position.set(-19, 2.6, -11.3);
  groupQuarantine.add(qLight1);
  const qLight2 = new THREE.PointLight(0x5fd8cc, 11, 14, 2);
  qLight2.position.set(14.5, 2.6, -11.3);
  groupQuarantine.add(qLight2);
  const qLight3 = new THREE.PointLight(0x5fd8cc, 9, 13, 2);
  qLight3.position.set(46, 2.6, 11.2);
  groupQuarantine.add(qLight3);
  makeSign('QUARANTENA', '#74e6d6', false, groupQuarantine, 24, 5.4, 15.12, Math.PI);
  makeSign('OSPEDALE', '#7fe3f2', true, groupQuarantine, -36, 7.2, 15.12, Math.PI);

  /* ---------- Gruppo Settore 4: Nucleo della Metropoli ---------- */
  const groupCore = new THREE.Group();
  world.add(groupCore);
  const monolithMat = new THREE.MeshStandardMaterial({
    color: 0x17141a, roughness: 0.82, metalness: 0.2, emissive: 0x3a0808, emissiveIntensity: 0.35,
  });
  const runeMat = new THREE.MeshBasicMaterial({ color: 0xff4a24, toneMapped: false });
  const monoliths = [
    [-15.5, -12.7, 5.4, 0.12], [-10.8, -13.4, 7.2, -0.08], [-5.6, -13.9, 6.0, 0.16],
    [5.6, -13.8, 6.6, -0.14], [10.8, -13.3, 8.0, 0.09], [15.5, -12.6, 5.6, -0.1],
    [-19.8, -9.0, 7.4, 0.2], [19.8, -9.0, 7.8, -0.2],
  ];
  for (const [mx, mz, mh, tilt] of monoliths) {
    const geo = new THREE.CylinderGeometry(0.22, 0.85, mh, 5);
    const m = meshOf(geo, monolithMat, groupCore, mx, mh / 2 - 0.1, mz);
    m.rotation.z = tilt;
    m.rotation.y = r(0, TAU);
    const rune = meshOf(new THREE.BoxGeometry(0.09, mh * 0.55, 0.06), runeMat, groupCore, mx - tilt * mh * 0.25, mh * 0.52, mz + 0.62, false);
    rune.rotation.z = tilt;
    const gs = glowSprite(0xff4a24, 2.4, 0.42);
    gs.position.set(mx, 0.5, mz + 0.6);
    groupCore.add(gs);
  }
  {
    // pira / trono di brace dietro il Primo
    const pyre = new THREE.Group();
    pyre.position.set(0, 0.02, -11.4);
    groupCore.add(pyre);
    const stone = new THREE.MeshStandardMaterial({ color: 0x1d181c, roughness: 0.9, metalness: 0.15 });
    meshOf(new THREE.BoxGeometry(4.2, 0.7, 2.6), stone, pyre, 0, 0.35, 0);
    meshOf(new THREE.BoxGeometry(3.2, 0.6, 2.0), stone, pyre, 0, 0.95, 0);
    meshOf(new THREE.BoxGeometry(2.0, 0.5, 1.4), stone, pyre, 0, 1.45, 0);
    meshOf(new THREE.CylinderGeometry(0.08, 0.12, 3.4, 6), M.pole, pyre, -2.4, 1.7, 0).rotation.z = 0.35;
    meshOf(new THREE.CylinderGeometry(0.08, 0.12, 3.4, 6), M.pole, pyre, 2.4, 1.7, 0).rotation.z = -0.35;
    for (const [ex, ey, ez, er, ec] of [[0, 2.0, 0, 0.52, 0xff7a2e], [-0.55, 1.85, 0.1, 0.36, 0xffb04a], [0.6, 1.9, -0.05, 0.4, 0xff5a22], [0.05, 2.55, 0, 0.3, 0xffc46a]]) {
      const em = meshOf(new THREE.IcosahedronGeometry(er, 0), new THREE.MeshBasicMaterial({ color: ec, toneMapped: false }), pyre, ex, ey, ez, false);
      em.rotation.set(r(0, TAU), r(0, TAU), 0);
    }
    const pglow = glowSprite(0xff5a22, 11, 0.72);
    pglow.position.set(0, 2.6, 0.2);
    pyre.add(pglow);
    const plight = new THREE.PointLight(0xff5a24, 46, 28, 2);
    plight.position.set(0, 3.4, 0.6);
    pyre.add(plight);
    fires.push({ glow: pglow, light: plight, ember: null, phase: 1.7, base: 46, gscale: 11 });
    // fumo alto
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), color: 0x4a3630, transparent: true, opacity: 0.3, depthWrite: false }));
      sp.position.set(r(-0.5, 0.5), 5.4 + i * 3.2, -0.2);
      sp.scale.setScalar(5.2 + i * 2.2);
      sp.userData.smoke = { phase: i * 2.1, baseY: sp.position.y, baseX: sp.position.x, baseOp: 0.26 - i * 0.05, speed: 0.35 };
      pyre.add(sp);
      smokes.push(sp);
    }
  }
  const coreRings = [];
  {
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0xff3d1f, transparent: true, opacity: 0.34, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const ring1 = new THREE.Mesh(new THREE.RingGeometry(4.15, 4.5, 72), ringMat1);
    ring1.rotation.x = -Math.PI / 2;
    ring1.position.set(0, 0.04, -8.6);
    groupCore.add(ring1);
    coreRings.push({ mesh: ring1, mat: ringMat1, base: 0.34, speed: 0.25 });
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0xff7a3a, transparent: true, opacity: 0.3, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.36, 6), ringMat2);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.set(0, 0.045, -8.6);
    groupCore.add(ring2);
    coreRings.push({ mesh: ring2, mat: ringMat2, base: 0.3, speed: -0.4 });
  }
  // ossa e teschi attorno alla pira
  for (const [bx, bz, br] of [[-3.4, -10.5, 0.4], [3.5, -10.4, -0.5], [-2.2, -12.8, 1.0], [2.4, -12.8, -0.9], [4.6, -11.8, 0.2]]) {
    meshOf(new THREE.ConeGeometry(0.14, 0.9, 5), new THREE.MeshStandardMaterial({ color: 0xa79a84, roughness: 0.8 }), groupCore, bx, 0.32, bz, true).rotation.set(1.2, br, 0.4);
  }
  addFireBarrel(-28, 1, true, groupCore, { z: -5.6, y: 0.02, base: 22, dist: 14 });
  addFireBarrel(28, -1, true, groupCore, { z: 4.8, y: 0.02, base: 22, dist: 14 });

  /* ---------- Fumo lontano ---------- */
  for (let i = 0; i < 9; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeTexture(), color: 0x8a8682, transparent: true, opacity: 0.15, depthWrite: false,
    }));
    sp.position.set(r(-62, 62), r(6, 16), r(-34, -18));
    sp.scale.setScalar(r(9, 17));
    world.add(sp);
    sp.userData.smoke = { phase: r(0, TAU), baseY: sp.position.y, baseX: sp.position.x, baseOp: 0.11 + rnd() * 0.07, speed: r(0.2, 0.55) };
    smokes.push(sp);
  }

  /* ---------- Particelle atmosferiche ---------- */
  const PARTICLE_COUNT = 560;
  const particleData = [];
  const particleGeo = new THREE.BufferGeometry();
  {
    const pos = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pos[i * 3] = r(-52, 52);
      pos[i * 3 + 1] = r(0.3, 22);
      pos[i * 3 + 2] = r(-16, 14);
      particleData.push({ v: r(0.35, 1.25), ph: r(0, TAU) });
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  const dotTex = glowTexture(0xffffff);
  const ashMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xd8c8c0, size: 0.17, transparent: true, opacity: 0.55,
    depthWrite: false, sizeAttenuation: true,
  });
  const emberMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xff9a5a, size: 0.15, transparent: true, opacity: 0.9,
    depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending,
  });
  const rainMat = new THREE.PointsMaterial({
    map: dotTex, color: 0xa9c4cc, size: 0.16, transparent: true, opacity: 0.7,
    depthWrite: false, sizeAttenuation: true,
  });
  const particlePoints = new THREE.Points(particleGeo, ashMat);
  particlePoints.frustumCulled = false;
  scene.add(particlePoints);
  let particleMode = 'ash';

  function updateParticles(dt, time, px) {
    const pos = particleGeo.attributes.position;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const d = particleData[i];
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      if (particleMode === 'rain') {
        y -= (d.v * 20 + 18) * dt;
        x += 2.6 * dt;
        if (y < 0.05) {
          y = r(14, 23);
          x = px + r(-52, 52);
          z = r(-16, 15);
        }
      } else if (particleMode === 'embers') {
        y += d.v * dt * 0.9;
        x += (Math.sin(time * 0.7 + d.ph) * 0.6 + 0.45) * dt;
        z += Math.cos(time * 0.5 + d.ph) * 0.3 * dt;
        if (y > 22) {
          y = 0.2;
          x = px + r(-52, 52);
          z = r(-14, 12);
        }
      } else {
        y -= d.v * dt * 0.6;
        x += (Math.sin(time * 0.6 + d.ph) * 0.3 + 0.28) * dt;
        z += Math.cos(time * 0.5 + d.ph) * 0.2 * dt;
        if (y < 0.12) {
          y = r(14, 23);
          x = px + r(-52, 52);
          z = r(-16, 14);
        }
      }
      if (x > px + 52) x -= 104;
      else if (x < px - 52) x += 104;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  /* ---------- Mappa ambiente per i riflessi metallici ---------- */
  let pmrem = null;
  let envRT = null;
  function updateEnv(atmo) {
    try {
      if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const geo = new THREE.SphereGeometry(60, 20, 12);
      const cLow = new THREE.Color(atmo.skyLow), cMid = new THREE.Color(atmo.skyMid),
        cHigh = new THREE.Color(atmo.skyHigh), cGround = new THREE.Color(0x14161b), cTmp = new THREE.Color();
      const pos = geo.attributes.position;
      const colors = [];
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).normalize();
        const h = Math.max(0, Math.min(1, v.y * 0.5 + 0.5));
        if (h < 0.5) cTmp.copy(cGround).lerp(cLow, h * 2);
        else {
          cTmp.copy(cLow).lerp(cMid, Math.min(1, (h - 0.5) * 4));
          if (h > 0.75) cTmp.lerp(cHigh, (h - 0.75) * 4);
        }
        colors.push(cTmp.r, cTmp.g, cTmp.b);
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      const envSkyMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
      envScene.add(new THREE.Mesh(geo, envSkyMat));
      const moonDir = new THREE.Vector3().fromArray(atmo.moonPos).normalize();
      const moonCard = new THREE.Mesh(
        new THREE.SphereGeometry(4.5, 12, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(atmo.moonDisc).multiplyScalar(3.2) })
      );
      moonCard.position.copy(moonDir).multiplyScalar(42);
      envScene.add(moonCard);
      const glowCard = new THREE.Mesh(
        new THREE.SphereGeometry(11, 12, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(atmo.glow).multiplyScalar(1.7), transparent: true, opacity: 0.85 })
      );
      glowCard.position.copy(moonDir).multiplyScalar(36);
      envScene.add(glowCard);
      const rt = pmrem.fromScene(envScene, 0.035, 0.1, 120);
      if (envRT) envRT.dispose();
      envRT = rt;
      scene.environment = envRT.texture;
      geo.dispose();
      moonCard.geometry.dispose();
      glowCard.geometry.dispose();
    } catch (err) {
      // la mappa ambiente è un extra: il gioco funziona anche senza
    }
  }

  /* ---------- Atmosfera e settori ---------- */
  function applyAtmosphere(atmo) {
    skyUniforms.uLow.value.setHex(atmo.skyLow);
    skyUniforms.uMid.value.setHex(atmo.skyMid);
    skyUniforms.uHigh.value.setHex(atmo.skyHigh);
    skyUniforms.uGlow.value.setHex(atmo.glow);
    skyUniforms.uStars.value = atmo.stars;
    skyUniforms.uGlowDir.value.fromArray(atmo.moonPos).normalize();
    moonDisc.position.fromArray(atmo.moonPos);
    moonDisc.material.color.setHex(atmo.moonDisc);
    moonHalo.position.fromArray(atmo.moonPos);
    moonHalo.material.map = glowTexture(atmo.moonDisc);
    moonHalo.material.needsUpdate = true;
    hemi.color.setHex(atmo.hemiSky);
    hemi.groundColor.setHex(atmo.hemiGround);
    // illuminazione leggermente più chiara per una lettura migliore della strada
    baseHemiInt = atmo.hemiInt * 1.2;
    hemi.intensity = baseHemiInt;
    moonLight.color.setHex(atmo.moonColor);
    baseMoonInt = atmo.moonInt * 1.12;
    moonLight.intensity = baseMoonInt;
    rimLight.color.setHex(atmo.rimColor);
    rimLight.intensity = atmo.rimInt * 1.15;
    scene.fog.color.setHex(atmo.fogColor);
    scene.fog.density = atmo.fogDensity * 0.88;
    baseExposure = atmo.exposure * 1.12;
    renderer.toneMappingExposure = baseExposure;
    updateLightning(0);
    particleMode = atmo.particles || 'ash';
    if (particleMode === 'rain') {
      rainMat.color.setHex(atmo.particleColor);
      particlePoints.material = rainMat;
    } else if (particleMode === 'embers') {
      emberMat.color.setHex(atmo.particleColor);
      particlePoints.material = emberMat;
    } else {
      ashMat.color.setHex(atmo.particleColor);
      particlePoints.material = ashMat;
    }
    updateEnv(atmo);
  }

  const envGroups = { crash: groupCrash, quarantine: groupQuarantine, core: groupCore };
  const idToEnv = { 1: 'street', 2: 'crash', 3: 'quarantine', 4: 'core' };
  function setLevel(levelOrEnv) {
    let env = 'street';
    if (typeof levelOrEnv === 'string') env = levelOrEnv;
    else if (levelOrEnv && typeof levelOrEnv === 'object' && levelOrEnv.env) env = levelOrEnv.env;
    else if (levelOrEnv !== undefined) env = idToEnv[levelOrEnv] || 'street';
    for (const key of Object.keys(envGroups)) envGroups[key].visible = (key === env);
  }

  /* ---------- Qualità adattiva ---------- */
  let lowPower = false;
  let ultraLow = false;
  function setLowPower(v) {
    lowPower = v;
    renderer.shadowMap.autoUpdate = !v;
  }
  function setUltraLow() {
    if (ultraLow) return;
    ultraLow = true;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.needsUpdate = false;
    moonLight.castShadow = false;
    for (const f of fires) if (f.light) f.light.visible = false;
    qLight1.visible = false;
    qLight2.visible = false;
    qLight3.visible = false;
  }

  /* ---------- Aggiornamento per frame ---------- */
  function update(dt, time, playerPos, camera) {
    updateParticles(dt, time, playerPos.x);

    for (const f of fires) {
      const fl = 0.82 + Math.sin(time * 11 + f.phase) * 0.11 + Math.sin(time * 27 + f.phase * 2.1) * 0.08;
      f.glow.scale.setScalar(f.gscale * fl);
      f.glow.material.opacity = 0.48 + fl * 0.26;
      if (f.light && !ultraLow) f.light.intensity = f.base * fl;
      if (f.ember) f.ember.rotation.y += dt * 1.6;
    }

    for (const s of neonSigns) {
      let o = 0.9;
      if (s.broken) {
        const v = Math.sin(time * 21 + s.phase) * Math.sin(time * 2.9 + s.phase);
        if (v > 0.25) o = 0.22;
      }
      s.mat.opacity = o;
    }

    moonHalo.material.opacity = 0.5 + Math.sin(time * 0.7) * 0.06;

    for (const sp of smokes) {
      const d = sp.userData.smoke;
      if (!d) continue;
      sp.position.y = d.baseY + Math.sin(time * 0.35 + d.phase) * 0.5 + ((time * d.speed * 0.22 + d.phase * 0.1) % 1.2);
      sp.position.x = d.baseX + Math.sin(time * 0.17 + d.phase) * 2.2;
      sp.material.opacity = d.baseOp * (0.8 + 0.26 * Math.sin(time * 0.45 + d.phase));
    }

    for (const cr of coreRings) {
      cr.mesh.rotation.z += dt * cr.speed;
      cr.mat.opacity = cr.base * (0.75 + 0.35 * Math.sin(time * 1.7));
    }

    sky.position.set(camera.position.x, 0, camera.position.z);
    moonLight.position.set(playerPos.x - 22, 34, 14);
    moonLight.target.position.set(playerPos.x, 0, 0);
    moonLight.target.updateMatrixWorld();

    updateLightning(dt);
    updateWallDebris(dt);
    lightningLight.position.set(playerPos.x - 24, 58, playerPos.z - 42);
    lightningLight.target.position.set(playerPos.x, 0, playerPos.z);
    lightningLight.target.updateMatrixWorld();
  }

  return {
    applyAtmosphere, setLevel, update, setLowPower, setUltraLow,
    triggerLightning, breakWallsNear, resetWalls,
    get lightningFlash() { return lightningFlash; },
    get lowPower() { return lowPower; },
    get ultraLow() { return ultraLow; },
    get wallStats() {
      let broken = 0;
      for (const seg of wallSegments) if (seg.broken) broken++;
      return { total: wallSegments.length, broken };
    },
    get wallSegments() { return wallSegments; },
    get lightningStrike() { return { x: strikeX, z: strikeZ, active: lightningActive }; },
    moonLight,
    lightningLight,
  };
}
