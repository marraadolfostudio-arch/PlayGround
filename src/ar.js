import * as THREE from '../vendor/three.module.js';
import { createSamuraiDemon, createEnemyDemon } from './models.js';
import { ENEMY_TYPES } from './levels.js';
import { asphaltTexture, sidewalkTexture, concreteFacadeTexture, glowTexture, smokeTexture, makeCanvasTexture } from './textures.js';

/* =========================================================
   Realtà Aumentata — diorama 3D sovrapposto alla fotocamera.
   Usa getUserMedia (fotocamera posteriore) con WebGL trasparente.
   Se la fotocamera non è disponibile mostra il diorama su sfondo neutro.
   ========================================================= */

function signTexture(text, color) {
  return makeCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(6,8,13,0.94)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = color; ctx.lineWidth = 6;
    ctx.shadowColor = color; ctx.shadowBlur = 16;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let size = 68;
    ctx.font = `bold ${size}px "Courier New", monospace`;
    while (ctx.measureText(text).width > w - 56 && size > 18) {
      size -= 3; ctx.font = `bold ${size}px "Courier New", monospace`;
    }
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

function glowSprite(hex, scale, opacity) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(hex), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(scale);
  return s;
}

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function initAR({ onPlay, onOpen, onClose } = {}) {
  const root = document.getElementById('ar-view');
  const stageEl = document.getElementById('ar-stage');
  const video = document.getElementById('ar-video');
  const infoEl = document.getElementById('ar-info');
  const closeBtn = document.getElementById('ar-close');
  const playBtn = document.getElementById('ar-play');
  const scaleInput = document.getElementById('ar-scale');
  if (!root || !stageEl) return { open() {}, close() {}, isOpen: () => false };

  let opened = false;
  let stream = null;
  let renderer = null, scene = null, camera = null, stage = null;
  let rafId = 0;
  let lastT = 0;
  let time = 0;
  let yaw = 0.18, scale = 1, dragging = false, idleTimer = 0;
  let baseCam = new THREE.Vector3(0, 4.2, 8.6);
  let camOffset = new THREE.Vector2(0, 0);
  let camTargetOffset = new THREE.Vector2(0, 0);
  let orient = { gamma: 0, beta: 0, active: false, baseBeta: null };
  const pointers = new Map();
  let pinchDist = 0;
  let diorama = null;
  const animated = [];

  function buildDiorama() {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
    scene.add(new THREE.HemisphereLight(0x9db3d8, 0x2a1a16, 1.1));
    const key = new THREE.DirectionalLight(0xc8d6f0, 2.3);
    key.position.set(-4.5, 7.5, 5.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -6; key.shadow.camera.right = 6;
    key.shadow.camera.top = 6; key.shadow.camera.bottom = -6;
    key.shadow.camera.near = 1; key.shadow.camera.far = 24;
    key.shadow.bias = -0.0009;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xff7a45, 1.3);
    rim.position.set(5, 2.6, -4.5);
    scene.add(rim);

    stage = new THREE.Group();
    scene.add(stage);
    diorama = new THREE.Group();
    stage.add(diorama);

    const concrete = new THREE.MeshStandardMaterial({ color: 0x30333a, roughness: 0.92, metalness: 0.05 });
    const concreteDark = new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.9, metalness: 0.08 });
    const rust = new THREE.MeshStandardMaterial({ color: 0x5a2d1f, roughness: 0.9, metalness: 0.25 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x4a4f58, roughness: 0.5, metalness: 0.7 });

    // base slab
    mesh(new THREE.BoxGeometry(9.2, 0.6, 5.2), concrete, diorama, 0, -0.31, 0);
    const asphalt = asphaltTexture();
    asphalt.repeat.set(3.4, 1.4);
    const road = mesh(new THREE.PlaneGeometry(9.05, 5.05), new THREE.MeshStandardMaterial({ map: asphalt, color: 0xb6bcc6, roughness: 0.88, metalness: 0.12 }), diorama, 0, 0.005, 0);
    road.rotation.x = -Math.PI / 2; road.castShadow = false;

    // sidewalks + curbs
    const swTex = sidewalkTexture();
    swTex.repeat.set(5, 1);
    const swMat = new THREE.MeshStandardMaterial({ map: swTex, color: 0xa8adb5, roughness: 0.95 });
    for (const s of [-1, 1]) {
      mesh(new THREE.BoxGeometry(9.2, 0.15, 0.85), swMat, diorama, 0, 0.075, s * 2.1);
      mesh(new THREE.BoxGeometry(9.2, 0.19, 0.13), new THREE.MeshStandardMaterial({ color: 0x555a63, roughness: 0.9 }), diorama, 0, 0.095, s * 1.66);
    }
    // road markings
    const paint = new THREE.MeshStandardMaterial({ color: 0x8a7f5a, roughness: 0.85 });
    for (const x of [-3.6, -1.4, 0.8, 3.0]) {
      mesh(new THREE.BoxGeometry(1.0, 0.012, 0.11), paint, diorama, x, 0.016, 0).castShadow = false;
    }
    for (let z = -1.25; z <= 1.25; z += 0.5) {
      mesh(new THREE.BoxGeometry(0.85, 0.012, 0.26), new THREE.MeshStandardMaterial({ color: 0x777b7a, roughness: 0.9 }), diorama, -3.9, 0.016, z).castShadow = false;
    }

    // ruined facades at the back
    const facadeMats = [concreteFacadeTexture(3), concreteFacadeTexture(8), concreteFacadeTexture(14)].map((t) =>
      new THREE.MeshStandardMaterial({ map: t, color: 0x6b707a, roughness: 0.92, metalness: 0.04 }));
    const blocks = [
      [-3.35, 2.9, 2.55, 1.45, 0.05], [-0.55, 3.7, 2.75, 1.6, -0.03], [2.65, 2.3, 2.5, 1.4, 0.04],
    ];
    blocks.forEach(([x, h, w, d, rz], i) => {
      const b = mesh(new THREE.BoxGeometry(w, h, d), facadeMats[i % facadeMats.length], diorama, x, h / 2 - 0.05, -2.05 - d * 0.25);
      b.rotation.z = rz;
      const crown = mesh(new THREE.BoxGeometry(w * 0.66, 0.28, d * 0.7), concreteDark, diorama, x + 0.2, h + 0.02, -2.1 - d * 0.25);
      crown.rotation.z = rz + 0.16; crown.rotation.x = 0.08;
      // a few lit windows
      for (let k = 0; k < 3; k++) {
        const lit = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.24), new THREE.MeshBasicMaterial({ color: k === 1 ? 0xffbd75 : 0xd85a35, toneMapped: false }));
        lit.position.set(x - w * 0.28 + k * w * 0.27, 1.15 + (k % 2) * 0.72, -2.05 - d * 0.25 + d / 2 + 0.02);
        diorama.add(lit);
      }
    });
    // neon sign
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshBasicMaterial({ map: signTexture('SETTORE 07', '#ff5b3d'), transparent: true, side: THREE.DoubleSide }));
    sign.position.set(-0.55, 1.72, -2.05 - 1.6 / 2 + 0.86);
    diorama.add(sign);
    const signGlow = glowSprite(0xff5b3d, 2.2, 0.32);
    signGlow.position.copy(sign.position);
    diorama.add(signGlow);

    // rubble
    const rubbleGeo = new THREE.DodecahedronGeometry(1, 0);
    const rubbleColors = [0x353840, 0x4a443c, 0x552a20, 0x2b2e34, 0x3f3d37];
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(rubbleGeo, new THREE.MeshStandardMaterial({ color: rubbleColors[i % rubbleColors.length], roughness: 0.95 }));
      const side = i % 2 === 0 ? 1 : -1;
      m.position.set((Math.sin(i * 12.9) * 0.5) * 4.0, 0.1, side * (1.55 + Math.abs(Math.sin(i * 3.7)) * 0.75));
      m.rotation.set(i, i * 2.1, i * 0.7);
      m.scale.set(0.14 + Math.abs(Math.sin(i * 5.1)) * 0.22, 0.1 + Math.abs(Math.cos(i * 2.3)) * 0.16, 0.14 + Math.abs(Math.sin(i * 7.3)) * 0.2);
      m.castShadow = true; m.receiveShadow = true;
      diorama.add(m);
    }

    // wrecked car
    const car = new THREE.Group();
    car.position.set(-2.7, 0.19, -0.95); car.rotation.y = 0.38;
    const burnt = new THREE.MeshStandardMaterial({ color: 0x3f2a22, roughness: 0.82, metalness: 0.35 });
    mesh(new THREE.BoxGeometry(1.55, 0.27, 0.7), burnt, car, 0, 0.35, 0);
    mesh(new THREE.BoxGeometry(0.82, 0.3, 0.62), burnt, car, -0.12, 0.63, 0);
    mesh(new THREE.BoxGeometry(0.8, 0.19, 0.56), new THREE.MeshStandardMaterial({ color: 0x0e151c, roughness: 0.2, metalness: 0.6 }), car, -0.12, 0.65, 0.005);
    const wheelG = new THREE.CylinderGeometry(0.16, 0.16, 0.11, 12);
    for (const [wx, wz] of [[0.5, 0.36], [0.5, -0.36], [-0.5, 0.36], [-0.5, -0.36]]) {
      const w = mesh(wheelG, new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.95 }), car, wx, 0.16, wz);
      w.rotation.x = Math.PI / 2;
    }
    diorama.add(car);

    // fire barrel (with real light)
    const barrel = new THREE.Group();
    barrel.position.set(3.15, 0.09, -0.85);
    mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.62, 14), rust, barrel, 0, 0.31, 0);
    mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 14), concreteDark, barrel, 0, 0.62, 0);
    const ember = mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshBasicMaterial({ color: 0xff8b2e, toneMapped: false }), barrel, 0, 0.78, 0);
    ember.castShadow = false;
    const fireGlow = glowSprite(0xff6a22, 2.8, 0.55);
    fireGlow.position.set(0, 0.95, 0);
    barrel.add(fireGlow);
    diorama.add(barrel);
    const fireLight = new THREE.PointLight(0xff7030, 9, 9, 2);
    fireLight.position.set(3.15, 1.1, -0.4);
    diorama.add(fireLight);
    animated.push({ type: 'fire', ember, glow: fireGlow, light: fireLight, phase: 0.7 });

    // leaning street lamp
    const lamp = new THREE.Group();
    lamp.position.set(4.15, 0.09, 1.55); lamp.rotation.z = -0.16; lamp.rotation.x = 0.1;
    mesh(new THREE.CylinderGeometry(0.045, 0.06, 2.5, 8), steel, lamp, 0, 1.25, 0);
    mesh(new THREE.BoxGeometry(0.09, 0.09, 0.75), steel, lamp, 0, 2.48, -0.32);
    const lampHead = mesh(new THREE.BoxGeometry(0.24, 0.08, 0.34), new THREE.MeshBasicMaterial({ color: 0xffcf8e, toneMapped: false }), lamp, 0, 2.42, -0.68);
    lampHead.castShadow = false;
    const lampGlow = glowSprite(0xffb468, 1.7, 0.4);
    lampGlow.position.set(0, 2.38, -0.68);
    lamp.add(lampGlow);
    diorama.add(lamp);
    const lampLight = new THREE.PointLight(0xffb468, 5, 6.5, 2);
    lampLight.position.set(3.8, 2.2, 0.9);
    diorama.add(lampLight);

    // dead tree
    const barkMat = new THREE.MeshStandardMaterial({ color: 0x3a342e, roughness: 0.95 });
    const tree = new THREE.Group();
    tree.position.set(-3.85, 0.09, 1.62);
    const trunk = mesh(new THREE.CylinderGeometry(0.06, 0.11, 1.35, 7), barkMat, tree, 0, 0.675, 0);
    trunk.rotation.z = 0.06;
    const branches = [
      [0.12, 1.15, 0, 0.5, -0.7, 0.65], [-0.1, 1.28, 0.04, 0.32, 0.6, 0.55],
      [0.04, 1.45, -0.02, 0.26, -0.25, 0.5], [0.2, 1.34, 0.04, 0.2, 0.95, 0.42], [-0.16, 1.05, 0, 0.18, -1.1, 0.4],
    ];
    for (const [x, y, z, r, rz, len] of branches) {
      const br = mesh(new THREE.CylinderGeometry(0.012, r, len, 5), barkMat, tree, x, y, z);
      br.rotation.z = rz;
    }
    diorama.add(tree);

    // road sign board (quarantine)
    const board = new THREE.Group();
    board.position.set(-0.35, 0.09, 1.72); board.rotation.y = 0.08;
    mesh(new THREE.BoxGeometry(0.05, 0.85, 0.05), steel, board, -0.55, 0.42, 0);
    mesh(new THREE.BoxGeometry(0.05, 0.85, 0.05), steel, board, 0.55, 0.42, 0);
    const boardMesh = mesh(new THREE.PlaneGeometry(1.5, 0.4), new THREE.MeshBasicMaterial({ map: signTexture('VIETATA ZONA BONIFICATA', '#ffb45e'), transparent: true, side: THREE.DoubleSide }), board, 0, 0.75, 0.03);
    boardMesh.castShadow = false;
    diorama.add(board);

    // drifting smoke
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture(), color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }));
      sp.position.set(-3 + i * 2.1, 2.4 + (i % 2) * 0.6, -2.6);
      sp.scale.setScalar(2.2 + i * 0.4);
      diorama.add(sp);
      animated.push({ type: 'smoke', sprite: sp, phase: i * 1.7, baseY: sp.position.y });
    }

    // characters
    const hero = createSamuraiDemon();
    hero.root.position.set(-1.25, 0.005, 0.72);
    hero.root.rotation.y = 0.62;
    diorama.add(hero.root);
    animated.push({ type: 'hero', model: hero, baseRot: 0.62 });

    const foeSpecs = [
      [ENEMY_TYPES.ombra, 0.62, 0.58, -0.78, { ...ENEMY_TYPES.ombra, scale: 0.94 }],
      [ENEMY_TYPES.anima, -0.25, -0.82, 0.05, { ...ENEMY_TYPES.anima, scale: 1.0 }],
      [ENEMY_TYPES.bruto, 2.15, -0.78, -0.68, { ...ENEMY_TYPES.bruto, scale: 1.02 }],
    ];
    foeSpecs.forEach(([, x, z, rot, spec], i) => {
      const foe = createEnemyDemon(spec);
      foe.root.position.set(x, 0.005, z);
      foe.root.rotation.y = rot;
      diorama.add(foe.root);
      animated.push({ type: 'foe', model: foe, baseRot: rot, phase: i * 2.1, i });
    });

    // floating embers
    const count = 70;
    const pos = new Float32Array(count * 3);
    const data = [];
    for (let i = 0; i < count; i++) {
      data.push({
        x: (Math.random() - 0.5) * 8.4, y: 0.2 + Math.random() * 3.4, z: (Math.random() - 0.5) * 4.4,
        v: 0.15 + Math.random() * 0.45, ph: Math.random() * 6.28, amp: 0.1 + Math.random() * 0.25,
      });
      pos[i * 3] = data[i].x; pos[i * 3 + 1] = data[i].y; pos[i * 3 + 2] = data[i].z;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const emberPts = new THREE.Points(emberGeo, new THREE.PointsMaterial({
      color: 0xffa25a, size: 0.055, transparent: true, opacity: 0.75, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    diorama.add(emberPts);
    animated.push({ type: 'embers', points: emberPts, data, count });
  }

  function ensureRenderer() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;background:transparent;';
    stageEl.appendChild(renderer.domElement);
    buildDiorama();
  }

  function fitCamera() {
    if (!camera || !renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    const aspect = w / h;
    renderer.setSize(w, h);
    camera.aspect = aspect;
    camera.fov = aspect < 0.85 ? 56 : 42;
    camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const needW = 9.2, needH = 4.9;
    const dist = Math.max((needW / 2) / (tan * aspect), (needH / 2) / tan, 7.6);
    baseCam.set(0, 2.7 + dist * 0.22, dist);
    camera.position.copy(baseCam);
    camera.lookAt(0, 1.12, 0);
  }

  function onResize() { if (opened) fitCamera(); }
  window.addEventListener('resize', onResize);

  function update(dt) {
    time += dt;
    const t = time;
    if (!dragging) {
      if (idleTimer > 0) idleTimer -= dt;
      else yaw += dt * 0.11;
    }
    stage.rotation.y = yaw;
    stage.scale.setScalar(scale);

    // gentle device-orientation parallax
    camOffset.x += (camTargetOffset.x - camOffset.x) * (1 - Math.exp(-dt * 4));
    camOffset.y += (camTargetOffset.y - camOffset.y) * (1 - Math.exp(-dt * 4));
    camera.position.x = baseCam.x + camOffset.x;
    camera.position.y = baseCam.y + camOffset.y;
    camera.lookAt(0, 1.12, 0);

    for (const a of animated) {
      if (a.type === 'hero') {
        const m = a.model;
        m.root.rotation.y = a.baseRot + Math.sin(t * 0.5) * 0.04;
        m.rig.position.y = Math.sin(t * 1.9) * 0.03;
        m.rig.rotation.x = 0.02 + Math.sin(t * 1.2) * 0.015;
        m.capePivot.rotation.x = 0.1 + Math.sin(t * 1.6) * 0.045;
        m.auraRing.scale.setScalar(0.98 + Math.sin(t * 2.6) * 0.07);
        m.auraMat.opacity = 0.42 + Math.sin(t * 2.6) * 0.1;
        m.chestCore.scale.setScalar(1 + Math.sin(t * 4.2) * 0.12);
        m.chestGlow.material.opacity = 0.3 + Math.sin(t * 4.2) * 0.08;
        m.swordGlow.material.opacity = 0.2 + Math.sin(t * 4.8) * 0.07;
        m.bladeEdgeMat.opacity = 0.62 + Math.sin(t * 4.8) * 0.14;
        m.armR.rotation.x = 0.08 + Math.sin(t * 1.5) * 0.04;
        m.head.rotation.y = -0.12 + Math.sin(t * 0.7) * 0.07;
      } else if (a.type === 'foe') {
        const m = a.model;
        const ph = a.phase;
        m.root.rotation.y = a.baseRot + Math.sin(t * 0.6 + ph) * 0.06;
        m.rig.position.y = Math.sin(t * 1.8 + ph) * 0.03;
        m.rig.rotation.x = 0.1 + Math.sin(t * 1.3 + ph) * 0.03;
        m.armL.rotation.x = -0.25 + Math.sin(t * 1.6 + ph) * 0.12;
        m.armR.rotation.x = -0.25 - Math.sin(t * 1.6 + ph) * 0.12;
        m.armL.rotation.z = -0.16; m.armR.rotation.z = 0.16;
        m.head.rotation.y = Math.sin(t * 0.8 + ph) * 0.12;
        m.coreE.scale.setScalar(1 + Math.sin(t * 4.6 + ph) * 0.16);
        m.coreGlow.material.opacity = 0.3 + Math.sin(t * 4.6 + ph) * 0.1;
      } else if (a.type === 'fire') {
        const fl = 0.82 + Math.sin(t * 11 + a.phase) * 0.12 + Math.sin(t * 27 + a.phase * 2) * 0.08;
        a.glow.scale.setScalar(2.8 * fl);
        a.glow.material.opacity = 0.42 + fl * 0.2;
        a.light.intensity = 9 * fl;
        a.ember.scale.setScalar(0.85 + fl * 0.25);
        a.ember.rotation.y += dt * 2;
      } else if (a.type === 'smoke') {
        a.sprite.position.y = a.baseY + Math.sin(t * 0.4 + a.phase) * 0.22;
        a.sprite.position.x += Math.sin(t * 0.25 + a.phase) * dt * 0.12;
        a.sprite.material.opacity = 0.16 + Math.sin(t * 0.5 + a.phase) * 0.05;
      } else if (a.type === 'embers') {
        const pos = a.points.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
          const d = a.data[i];
          d.y += d.v * dt;
          if (d.y > 4.2) { d.y = 0.1; d.x = (Math.random() - 0.5) * 8.4; d.z = (Math.random() - 0.5) * 4.4; }
          pos.setXYZ(i, d.x + Math.sin(t * 0.9 + d.ph) * d.amp, d.y, d.z + Math.cos(t * 0.7 + d.ph) * d.amp * 0.6);
        }
        pos.needsUpdate = true;
      }
    }
    renderer.render(scene, camera);
  }

  function loop(now) {
    if (!opened) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    update(dt);
  }

  /* ---------- pointer interaction ---------- */
  stageEl.addEventListener('pointerdown', (e) => {
    if (!opened) return;
    e.preventDefault();
    stageEl.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      dragging = true; idleTimer = 9999;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  stageEl.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev.x;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      yaw += dx * 0.0085;
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) {
        scale = THREE.MathUtils.clamp(scale * (dist / pinchDist), 0.55, 1.7);
        if (scaleInput) scaleInput.value = String(scale);
      }
      pinchDist = dist;
    }
  });
  const releasePointer = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      dragging = false; idleTimer = 3.5;
    } else if (pointers.size === 1) {
      pinchDist = 0;
    }
  };
  stageEl.addEventListener('pointerup', releasePointer);
  stageEl.addEventListener('pointercancel', releasePointer);
  stageEl.addEventListener('wheel', (e) => {
    if (!opened) return;
    e.preventDefault();
    scale = THREE.MathUtils.clamp(scale - e.deltaY * 0.0009, 0.55, 1.7);
    if (scaleInput) scaleInput.value = String(scale);
    idleTimer = 3.5;
  }, { passive: false });

  if (scaleInput) {
    scaleInput.addEventListener('input', () => {
      scale = parseFloat(scaleInput.value) || 1;
      idleTimer = 3.5;
    });
  }

  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    if (orient.baseBeta === null) orient.baseBeta = e.beta;
    orient.gamma = THREE.MathUtils.clamp(e.gamma, -45, 45);
    orient.beta = THREE.MathUtils.clamp(e.beta - orient.baseBeta, -30, 30);
    orient.active = true;
    camTargetOffset.set((orient.gamma / 45) * 0.9, -(orient.beta / 30) * 0.45);
  }

  function setOrientationEnabled() {
    if (typeof window.DeviceOrientationEvent === 'undefined') return;
    const attach = () => window.addEventListener('deviceorientation', onOrientation);
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      window.DeviceOrientationEvent.requestPermission().then((p) => { if (p === 'granted') attach(); }).catch(() => {});
    } else {
      attach();
    }
  }

  function setInfo(text, isFallback = false) {
    if (!infoEl) return;
    infoEl.textContent = text;
    infoEl.classList.toggle('fallback', isFallback);
  }

  async function open() {
    if (opened) return;
    opened = true;
    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');
    document.body.classList.add('ar-open');
    if (onOpen) onOpen();
    ensureRenderer();
    fitCamera();
    yaw = 0.18; scale = 1;
    if (scaleInput) scaleInput.value = '1';
    root.classList.remove('has-camera', 'no-camera');
    setInfo('Attivazione fotocamera…');
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
    setOrientationEnabled();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (!opened) { stream.getTracks().forEach((tr) => tr.stop()); stream = null; return; }
      video.srcObject = stream;
      video.setAttribute('playsinline', '');
      await video.play().catch(() => {});
      root.classList.add('has-camera');
      setInfo('Trascina per ruotare · Pizzica o scorri per scalare');
    } catch (err) {
      root.classList.add('no-camera');
      setInfo('Fotocamera non disponibile: anteprima AR su sfondo neutro. Consenti l\'accesso alla fotocamera per vedere il diorama nel mondo reale.', true);
    }
  }

  function close() {
    if (!opened) return;
    opened = false;
    cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((tr) => tr.stop());
      stream = null;
    }
    try { video.srcObject = null; } catch (err) {}
    root.classList.add('hidden');
    root.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('ar-open');
    if (onClose) onClose();
  }

  closeBtn?.addEventListener('click', () => close());
  playBtn?.addEventListener('click', () => {
    close();
    if (onPlay) onPlay();
  });
  // Prevent Enter/Space on AR buttons from triggering the game start handler.
  for (const btn of [closeBtn, playBtn]) {
    btn?.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') e.stopPropagation();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (opened && e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    }
  });

  return { open, close, isOpen: () => opened };
}
