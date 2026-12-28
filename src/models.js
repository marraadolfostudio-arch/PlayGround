import * as THREE from '../vendor/three.module.js';
import {
  makeSurfaceTexture, lamellarTexture, handleWrapTexture, glowTexture, mulberry32,
} from './textures.js';

/* =========================================================
   Realistic procedural characters:
   - Samurai demon with curved katana, kabuto, menpo and lamellar armour
   - Gaunt / hulking enemy demons with ashen skin, bones and rags
   ========================================================= */

const TAU = Math.PI * 2;
const geoCache = new Map();
function geo(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}

function addMesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeGlowSprite(hex, scale, opacity = 0.4) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(hex), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(scale);
  return s;
}

/* ---------------------------------------------------------
   Shared textures (lazy, per page load)
   --------------------------------------------------------- */
let TX = null;
function sharedTextures() {
  if (TX) return TX;
  TX = {
    skin: makeSurfaceTexture({ size: 128, base: 198, variance: 16, seed: 11, blotches: 18, veins: 16 }),
    bone: makeSurfaceTexture({ size: 128, base: 206, variance: 15, seed: 23, blotches: 12, veins: 8, scratches: 14 }),
    cloth: makeSurfaceTexture({ size: 128, base: 196, variance: 18, seed: 37, weave: true, blotches: 14, speck: 0.3 }),
    lamellar: lamellarTexture([3, 2]),
    lamellarSmall: lamellarTexture([2, 1]),
    wrap: handleWrapTexture(),
  };
  return TX;
}

/* ---------------------------------------------------------
   Katana — curved blade, tsuba, wrapped tsuka, glowing hamon
   --------------------------------------------------------- */
function buildKatana() {
  const tx = sharedTextures();
  const sword = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    map: tx.wrap, color: 0xb9a6a0, roughness: 0.82, metalness: 0.05,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x22242a, roughness: 0.44, metalness: 0.82, envMapIntensity: 1.0,
  });
  const bronzeMat = new THREE.MeshStandardMaterial({
    color: 0x6e5838, roughness: 0.38, metalness: 0.86, envMapIntensity: 1.15,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xdde4ec, roughness: 0.14, metalness: 1.0, envMapIntensity: 1.75,
  });

  // Tsuka (handle)
  const handle = addMesh(sword, geo('k_handle', () => new THREE.CylinderGeometry(0.028, 0.025, 0.34, 10)), handleMat, 0, -0.07, 0);
  handle.scale.z = 0.82;
  addMesh(sword, geo('k_kashira', () => new THREE.CylinderGeometry(0.03, 0.026, 0.055, 10)), bronzeMat, 0, -0.26, 0).scale.z = 0.82;

  // Tsuba (guard) — rounded square feel via flattened cylinder + rim
  const tsuba = addMesh(sword, geo('k_tsuba', () => new THREE.CylinderGeometry(0.075, 0.075, 0.016, 20)), ironMat, 0, 0.11, 0);
  tsuba.scale.z = 0.92;
  const tsubaRim = addMesh(sword, geo('k_tsuba_rim', () => new THREE.TorusGeometry(0.065, 0.009, 6, 20)), bronzeMat, 0, 0.119, 0);
  tsubaRim.rotation.x = Math.PI / 2;

  // Habaki (collar)
  addMesh(sword, geo('k_habaki', () => new THREE.BoxGeometry(0.045, 0.055, 0.026)), bronzeMat, -0.004, 0.155, 0);

  // Curved blade — Shape in XY (X = width, Y = length), extruded thin in Z
  const N = 18;
  const bladeLen = 1.24;
  const y0 = 0.17;
  const curve = 0.095;
  const spinePts = [], edgePts = [], edgePts3 = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = y0 + t * bladeLen;
    const cx = -curve * t * t;
    let w = 0.058 * (1 - 0.28 * t);
    if (t > 0.93) {
      const k = (1 - t) / 0.07;
      w *= 0.12 + 0.88 * Math.pow(k, 0.72);
    }
    spinePts.push([cx - w * 0.5, y]);
    edgePts.push([cx + w * 0.5, y]);
    edgePts3.push(new THREE.Vector3(cx + w * 0.5 + 0.003, y, 0));
  }
  const shape = new THREE.Shape();
  shape.moveTo(spinePts[0][0], spinePts[0][1]);
  for (let i = 1; i <= N; i++) shape.lineTo(spinePts[i][0], spinePts[i][1]);
  for (let i = N - 1; i >= 0; i--) shape.lineTo(edgePts[i][0], edgePts[i][1]);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014, bevelEnabled: true, bevelThickness: 0.0035, bevelSize: 0.0035, bevelSegments: 1, curveSegments: 2,
  });
  bladeGeo.translate(0, 0, -0.007);
  const blade = addMesh(sword, bladeGeo, steelMat, 0, 0, 0);
  blade.receiveShadow = false;

  // Hamon (glowing cutting edge)
  const edgeCurve = new THREE.CatmullRomCurve3(edgePts3);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffd2a0, transparent: true, opacity: 0.72, toneMapped: false });
  const edge = addMesh(sword, new THREE.TubeGeometry(edgeCurve, 26, 0.0055, 5, false), edgeMat, 0, 0, 0);
  edge.castShadow = false; edge.receiveShadow = false;

  // Subtle blade glow
  const glow = makeGlowSprite(0xffb27a, 1.25, 0.2);
  glow.position.set(-0.05, 0.82, 0);
  sword.add(glow);

  // Kissaki tip accent
  addMesh(sword, geo('k_tip', () => new THREE.OctahedronGeometry(0.012, 0)), new THREE.MeshBasicMaterial({ color: 0xffe3c2, toneMapped: false }), -curve + 0.004, y0 + bladeLen + 0.005, 0);

  return { sword, glow, edgeMat };
}

/* ---------------------------------------------------------
   Player: samurai demon with a human soul
   --------------------------------------------------------- */
export function createSamuraiDemon() {
  const tx = sharedTextures();
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const skinMat = new THREE.MeshStandardMaterial({ map: tx.skin, color: 0x968a80, roughness: 0.84, metalness: 0.02, envMapIntensity: 0.35 });
  const armorMat = new THREE.MeshStandardMaterial({ map: tx.lamellar, color: 0x555c66, roughness: 0.48, metalness: 0.68, envMapIntensity: 1.0 });
  const armorPlateMat = new THREE.MeshStandardMaterial({ map: tx.lamellarSmall, color: 0x4a5059, roughness: 0.46, metalness: 0.7, envMapIntensity: 1.0 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.42, metalness: 0.78, envMapIntensity: 1.05 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x77603f, roughness: 0.38, metalness: 0.85, envMapIntensity: 1.2 });
  const clothCrimson = new THREE.MeshStandardMaterial({ map: tx.cloth, color: 0x5d1c18, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
  const clothDark = new THREE.MeshStandardMaterial({ map: tx.cloth, color: 0x242228, roughness: 0.96, metalness: 0.0 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x261d19, roughness: 0.78, metalness: 0.12 });
  const boneMat = new THREE.MeshStandardMaterial({ map: tx.bone, color: 0xb2a48d, roughness: 0.72, metalness: 0.02 });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xffa25a, toneMapped: false });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.75 });

  /* ---------- Legs ---------- */
  function buildLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.17, 1.1, 0);
    rig.add(leg);
    addMesh(leg, geo('p_thigh', () => new THREE.CylinderGeometry(0.108, 0.09, 0.5, 10)), clothDark, 0, -0.25, 0);
    // haidate (thigh plate)
    const haidate = addMesh(leg, geo('p_haidate', () => new THREE.BoxGeometry(0.21, 0.27, 0.05)), armorPlateMat, side * 0.025, -0.19, 0.088);
    haidate.rotation.x = -0.1; haidate.rotation.z = side * 0.06;
    addMesh(leg, geo('p_knee', () => new THREE.SphereGeometry(0.085, 10, 8)), ironMat, 0, -0.52, 0.015).scale.set(1, 0.9, 1);
    addMesh(leg, geo('p_shin', () => new THREE.CylinderGeometry(0.086, 0.066, 0.46, 10)), clothDark, 0, -0.76, 0);
    // suneate (greave)
    const greave = addMesh(leg, geo('p_greave', () => new THREE.BoxGeometry(0.135, 0.37, 0.045)), armorPlateMat, 0, -0.74, 0.078);
    greave.rotation.x = -0.02;
    // straps
    addMesh(leg, geo('p_strap1', () => new THREE.BoxGeometry(0.15, 0.025, 0.11)), leatherMat, 0, -0.62, 0.01);
    addMesh(leg, geo('p_strap2', () => new THREE.BoxGeometry(0.14, 0.025, 0.1)), leatherMat, 0, -0.9, 0.01);
    // foot
    addMesh(leg, geo('p_foot', () => new THREE.BoxGeometry(0.16, 0.09, 0.31)), leatherMat, 0, -1.0, 0.065);
    addMesh(leg, geo('p_toe', () => new THREE.BoxGeometry(0.15, 0.075, 0.09)), ironMat, 0, -0.995, 0.2);
    return leg;
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  /* ---------- Hips, obi, kusazuri ---------- */
  addMesh(rig, geo('p_pelvis', () => new THREE.BoxGeometry(0.36, 0.22, 0.24)), clothDark, 0, 1.14, 0);
  const obi = addMesh(rig, geo('p_obi', () => new THREE.CylinderGeometry(0.285, 0.28, 0.13, 16)), clothCrimson, 0, 1.26, 0);
  obi.scale.z = 0.72;
  const obiKnot = addMesh(rig, geo('p_obi_knot', () => new THREE.BoxGeometry(0.14, 0.1, 0.08)), clothCrimson, -0.12, 1.24, 0.2);
  obiKnot.rotation.z = 0.3;

  const kusazuriAngles = [-140, -88, -42, 42, 88, 140];
  for (let i = 0; i < kusazuriAngles.length; i++) {
    const a = THREE.MathUtils.degToRad(kusazuriAngles[i]);
    const panel = addMesh(rig, geo('p_kusazuri', () => new THREE.BoxGeometry(0.23, 0.35, 0.045)), armorPlateMat, Math.sin(a) * 0.245, 1.0, Math.cos(a) * 0.205);
    panel.rotation.y = a;
    panel.rotation.x = 0.16;
  }
  // front tabard (crimson cloth with bronze crest)
  const tabard = addMesh(rig, geo('p_tabard', () => new THREE.BoxGeometry(0.19, 0.48, 0.032)), clothCrimson, 0, 0.96, 0.265);
  tabard.rotation.x = -0.07;
  const crest = addMesh(rig, geo('p_crest', () => new THREE.BoxGeometry(0.065, 0.065, 0.014)), bronzeMat, 0, 1.06, 0.288);
  crest.rotation.z = Math.PI / 4;

  /* ---------- Torso ---------- */
  const torsoInner = addMesh(rig, geo('p_torso_inner', () => new THREE.CapsuleGeometry(0.27, 0.36, 6, 12)), clothDark, 0, 1.68, 0);
  torsoInner.scale.set(1.1, 1, 0.68);
  const cuirass = addMesh(rig, geo('p_cuirass', () => new THREE.CylinderGeometry(0.335, 0.285, 0.56, 16, 4, true)), armorMat, 0, 1.71, 0);
  cuirass.scale.z = 0.7;
  cuirass.material.side = THREE.DoubleSide;
  // leather lacing bands across the cuirass
  [1.5, 1.68, 1.86].forEach((y, i) => {
    const r = 0.288 + (i / 2) * 0.045;
    const band = addMesh(rig, geo('p_band' + i, () => new THREE.CylinderGeometry(r, r + 0.004, 0.03, 16, 1, true)), leatherMat, 0, y, 0);
    band.scale.z = 0.7;
  });
  // shoulder collar guard
  const collar = addMesh(rig, geo('p_collar', () => new THREE.CylinderGeometry(0.225, 0.28, 0.09, 16, 1, true)), armorPlateMat, 0, 2.0, 0);
  collar.scale.z = 0.72; collar.material.side = THREE.DoubleSide;
  // soul ember in the chest
  const chestCore = addMesh(rig, geo('p_ember', () => new THREE.SphereGeometry(0.042, 10, 8)), emberMat, 0, 1.73, 0.236);
  const chestGlow = makeGlowSprite(0xff8f4d, 0.62, 0.36);
  chestGlow.position.set(0, 1.73, 0.27);
  rig.add(chestGlow);
  // shoulder cords
  for (const s of [-1, 1]) {
    const cord = addMesh(rig, geo('p_cord', () => new THREE.CylinderGeometry(0.014, 0.014, 0.28, 6)), clothCrimson, s * 0.26, 1.93, -0.13);
    cord.rotation.z = s * 0.35;
  }

  /* ---------- Arms ---------- */
  function buildArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.39, 1.94, 0);
    arm.rotation.z = side * 0.16;
    rig.add(arm);
    // sode (layered shoulder guard)
    for (let i = 0; i < 3; i++) {
      const plate = addMesh(arm, geo('p_sode', () => new THREE.BoxGeometry(0.255, 0.08, 0.27)), armorPlateMat, side * (0.055 + i * 0.008), 0.04 - i * 0.085, 0);
      plate.rotation.z = -side * 0.1;
    }
    addMesh(arm, geo('p_upper_arm', () => new THREE.CapsuleGeometry(0.07, 0.2, 4, 8)), clothDark, 0, -0.2, 0);
    addMesh(arm, geo('p_elbow', () => new THREE.SphereGeometry(0.062, 9, 7)), ironMat, 0, -0.4, 0);
    addMesh(arm, geo('p_forearm', () => new THREE.CylinderGeometry(0.068, 0.054, 0.34, 10)), clothDark, 0, -0.57, 0);
    // kote (forearm guard)
    const kote = addMesh(arm, geo('p_kote', () => new THREE.BoxGeometry(0.115, 0.24, 0.1)), armorPlateMat, side * 0.012, -0.57, 0.008);
    kote.rotation.z = side * 0.03;
    // gloved hand
    const hand = addMesh(arm, geo('p_hand', () => new THREE.SphereGeometry(0.062, 9, 7)), leatherMat, 0, -0.78, 0.01);
    hand.scale.set(0.95, 1.05, 1.05);
    return arm;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  /* ---------- Neck & head ---------- */
  addMesh(rig, geo('p_neck', () => new THREE.CylinderGeometry(0.085, 0.1, 0.14, 10)), clothDark, 0, 2.09, 0);

  const head = new THREE.Group();
  head.position.set(0, 2.21, 0.0);
  rig.add(head);

  // skull
  const skull = addMesh(head, geo('p_skull', () => new THREE.SphereGeometry(0.175, 18, 14)), skinMat, 0, 0.055, 0.01);
  skull.scale.set(0.92, 1.05, 0.96);
  // ear nubs
  for (const s of [-1, 1]) {
    addMesh(head, geo('p_ear', () => new THREE.SphereGeometry(0.035, 8, 6)), skinMat, s * 0.165, 0.05, -0.01).scale.set(0.5, 1, 0.8);
  }
  // menpo (face mask)
  const menpo = addMesh(head, geo('p_menpo', () => new THREE.CylinderGeometry(0.135, 0.115, 0.16, 10, 1, true, Math.PI * 0.1, Math.PI * 1.8)), ironMat, 0, -0.045, 0.055);
  menpo.rotation.y = -Math.PI * 0.02; menpo.scale.z = 1.15; menpo.material.side = THREE.DoubleSide;
  const chin = addMesh(head, geo('p_chin', () => new THREE.BoxGeometry(0.15, 0.075, 0.1)), ironMat, 0, -0.115, 0.11);
  chin.rotation.x = 0.12;
  // nose bridge
  addMesh(head, geo('p_nose', () => new THREE.BoxGeometry(0.045, 0.085, 0.06)), ironMat, 0, -0.005, 0.165);
  // teeth line
  for (let i = -2; i <= 2; i++) {
    addMesh(head, geo('p_tooth', () => new THREE.BoxGeometry(0.02, 0.035, 0.02)), boneMat, i * 0.027, -0.082, 0.18);
  }
  // eyes — narrow burning slits
  for (const s of [-1, 1]) {
    const eye = addMesh(head, geo('p_eye', () => new THREE.BoxGeometry(0.055, 0.016, 0.02)), emberMat, s * 0.068, 0.062, 0.158);
    eye.rotation.z = s * -0.16;
    eye.castShadow = false;
    const brow = addMesh(head, geo('p_brow', () => new THREE.BoxGeometry(0.105, 0.03, 0.055)), ironMat, s * 0.068, 0.09, 0.15);
    brow.rotation.z = s * -0.24;
  }
  // kabuto helmet
  const bowl = addMesh(head, geo('p_bowl', () => new THREE.SphereGeometry(0.195, 18, 12, 0, TAU, 0, Math.PI * 0.62)), ironMat, 0, 0.115, 0);
  bowl.scale.set(1.02, 0.86, 1.04);
  const rim = addMesh(head, geo('p_rim', () => new THREE.TorusGeometry(0.192, 0.016, 6, 22)), bronzeMat, 0, 0.115, 0);
  rim.rotation.x = Math.PI / 2; rim.scale.z = 1.02;
  // mabizashi (visor)
  const visor = addMesh(head, geo('p_visor', () => new THREE.BoxGeometry(0.35, 0.028, 0.13)), ironMat, 0, 0.125, 0.165);
  visor.rotation.x = 0.24;
  // shikoro (neck guard) — 3 layered rows of plates around the back
  const shikoroAngles = [100, 135, 180, 225, 260];
  for (let layer = 0; layer < 3; layer++) {
    for (const deg of shikoroAngles) {
      const a = THREE.MathUtils.degToRad(deg);
      const r = 0.19 + layer * 0.036;
      const plate = addMesh(head, geo('p_shikoro', () => new THREE.BoxGeometry(0.155, 0.075, 0.026)), armorPlateMat, Math.sin(a) * r, 0.055 - layer * 0.07, Math.cos(a) * r * 0.95 - 0.015);
      plate.rotation.y = a;
      plate.rotation.x = -0.2 - layer * 0.06;
    }
  }
  // maedate — bronze crescent crest
  for (const s of [-1, 1]) {
    const arc = addMesh(head, geo('p_crest_arc', () => new THREE.TorusGeometry(0.125, 0.016, 5, 12, 1.5)), bronzeMat, s * 0.055, 0.245, 0.155);
    arc.rotation.z = s > 0 ? 0.28 : Math.PI - 0.28 - 1.5;
    arc.rotation.x = -0.1;
  }
  // demon horns sweeping back from the helmet
  for (const s of [-1, 1]) {
    const base = addMesh(head, geo('p_horn_base', () => new THREE.CylinderGeometry(0.032, 0.05, 0.22, 8)), boneMat, s * 0.175, 0.27, -0.03);
    base.rotation.z = -s * 0.55; base.rotation.x = -0.38;
    const tip = addMesh(head, geo('p_horn_tip', () => new THREE.CylinderGeometry(0.008, 0.03, 0.24, 8)), boneMat, s * 0.265, 0.445, -0.115);
    tip.rotation.z = -s * 0.28; tip.rotation.x = -0.68;
  }

  /* ---------- Tattered cape ---------- */
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 1.98, -0.2);
  rig.add(capePivot);
  const capeGeo = new THREE.PlaneGeometry(0.88, 1.68, 6, 10);
  capeGeo.translate(0, -0.84, 0);
  {
    const pos = capeGeo.attributes.position;
    const rnd = mulberry32(5);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const nx = x / 0.44;
      pos.setZ(i, -0.1 * (1 - nx * nx) * (1 + y * 0.25) - (y < -0.9 ? (Math.abs(x) * 0.1) : 0));
      if (y < -1.55) pos.setY(i, y - Math.abs(nx) * 0.14 - rnd() * 0.09);
      if (y > -0.3) pos.setX(i, x * (1 - (y + 0.3) * 0.18));
    }
    capeGeo.computeVertexNormals();
  }
  const cape = addMesh(capePivot, capeGeo, clothCrimson, 0, 0, 0);
  cape.rotation.x = 0.1;

  /* ---------- Saya (scabbard) at the left hip ---------- */
  const saya = new THREE.Group();
  saya.position.set(-0.32, 1.16, -0.06);
  saya.rotation.set(-1.42, 0.06, 0.14);
  rig.add(saya);
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x14131a, roughness: 0.34, metalness: 0.45, envMapIntensity: 0.9 });
  addMesh(saya, geo('p_saya', () => new THREE.CylinderGeometry(0.034, 0.028, 1.06, 10)), lacquer, 0, 0.5, 0).scale.z = 0.72;
  addMesh(saya, geo('p_saya_mouth', () => new THREE.CylinderGeometry(0.039, 0.039, 0.03, 10)), bronzeMat, 0, 0.015, 0).scale.z = 0.72;
  addMesh(saya, geo('p_saya_tip', () => new THREE.CylinderGeometry(0.03, 0.024, 0.06, 10)), bronzeMat, 0, 1.04, 0).scale.z = 0.72;

  /* ---------- Katana ---------- */
  const k = buildKatana();
  const sword = k.sword;
  const restSwordPos = new THREE.Vector3(0.55, 1.16, 0.15);
  const restSwordRot = new THREE.Euler(-0.38, 0.08, -0.5);
  sword.position.copy(restSwordPos);
  sword.rotation.copy(restSwordRot);
  rig.add(sword);

  /* ---------- Aura & slash arc ---------- */
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xd94a2b, transparent: true, opacity: 0.5, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.68, 0.84, 48), auraMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.035;
  root.add(auraRing);

  /* ---------- Corazza spettrale (pickup del quinto settore) ---------- */
  const armorShell = new THREE.Group();
  armorShell.visible = false;
  rig.add(armorShell);
  const armorShieldMat = new THREE.MeshStandardMaterial({
    map: tx.lamellar, color: 0x9fe7f2, roughness: 0.28, metalness: 0.86,
    emissive: 0x2fa6c4, emissiveIntensity: 0.85, envMapIntensity: 1.4,
  });
  const armorTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffd58a, roughness: 0.3, metalness: 0.9,
    emissive: 0x9a5a1c, emissiveIntensity: 0.55, envMapIntensity: 1.3,
  });
  const armorFieldMat = new THREE.MeshBasicMaterial({
    color: 0x7fe6ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const armorChest = addMesh(armorShell, geo('a_chest', () => new THREE.CylinderGeometry(0.4, 0.34, 0.62, 14, 3, true)), armorShieldMat, 0, 1.72, 0);
  armorChest.scale.z = 0.74;
  const armorCollar = addMesh(armorShell, geo('a_collar', () => new THREE.CylinderGeometry(0.3, 0.4, 0.16, 14, 1, true)), armorTrimMat, 0, 2.04, 0);
  armorCollar.scale.z = 0.78;
  // placche dorsali e pettorale
  const armorBack = addMesh(armorShell, geo('a_back', () => new THREE.BoxGeometry(0.56, 0.5, 0.1)), armorShieldMat, 0, 1.74, -0.28);
  armorBack.rotation.x = -0.08;
  const armorFront = addMesh(armorShell, geo('a_front', () => new THREE.BoxGeometry(0.46, 0.38, 0.08)), armorTrimMat, 0, 1.76, 0.27);
  armorFront.rotation.x = 0.1;
  for (const s of [-1, 1]) {
    const pauldron = addMesh(armorShell, geo('a_pauldron', () => new THREE.SphereGeometry(0.22, 10, 8)), armorShieldMat, s * 0.46, 1.96, 0);
    pauldron.scale.set(1.15, 0.78, 1.05);
    const rim = addMesh(armorShell, geo('a_rim', () => new THREE.TorusGeometry(0.2, 0.028, 6, 14)), armorTrimMat, s * 0.5, 1.86, 0);
    rim.rotation.y = Math.PI / 2; rim.rotation.x = 0.2;
  }
  const armorField = addMesh(armorShell, geo('a_field', () => new THREE.SphereGeometry(0.68, 16, 12)), armorFieldMat, 0, 1.62, 0);
  armorField.scale.set(1.05, 1.18, 0.86);
  armorField.castShadow = false; armorField.receiveShadow = false;
  const armorGlowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.74, 0.88, 40),
    new THREE.MeshBasicMaterial({
      color: 0x7fe6ff, transparent: true, opacity: 0, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })
  );
  armorGlowRing.rotation.x = -Math.PI / 2;
  armorGlowRing.position.y = 0.045;
  armorShell.add(armorGlowRing);

  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xffc08d, transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const slashArc = new THREE.Mesh(new THREE.RingGeometry(0.85, 3.05, 40, 1, -Math.PI / 2 - 1.02, 2.04), slashMat);
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.y = 1.05;
  slashArc.visible = false;
  root.add(slashArc);

  return {
    root, rig, legL, legR, armL, armR, head, sword, swordGlow: k.glow, bladeEdgeMat: k.edgeMat,
    capePivot, auraRing, auraMat, slashArc, slashMat, chestCore, chestGlow,
    armorShell, armorShieldMat, armorTrimMat, armorFieldMat, armorGlowRing,
    rest: {
      swordPos: restSwordPos.clone(),
      swordRot: restSwordRot.clone(),
      armLZ: -0.16,
      armRZ: 0.16,
    },
    height: 2.65,
  };
}

/* ---------------------------------------------------------
   Enemy demons — ashen, gaunt, bone protrusions, torn rags
   --------------------------------------------------------- */
export function createEnemyDemon(type) {
  const tx = sharedTextures();
  const build = type.build || 'omera';
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.scale.setScalar(type.scale);
  root.add(rig);

  const isColossus = build === 'colosso';
  const bulk = isColossus ? 1.52 : build === 'brute' ? 1.34 : build === 'boss' ? 1.22 : build === 'reaper' ? 0.88 : 0.94;
  const tall = isColossus ? 1.2 : build === 'reaper' ? 1.12 : build === 'boss' ? 1.14 : build === 'omera' ? 0.96 : 1.0;

  const bodyMat = new THREE.MeshStandardMaterial({
    map: tx.skin, color: type.body, roughness: 0.8, metalness: 0.08,
    emissive: type.accent, emissiveIntensity: 0.12, envMapIntensity: 0.35,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    map: tx.bone, color: type.bone, roughness: 0.74, metalness: 0.04, envMapIntensity: 0.4,
  });
  const clothMat = new THREE.MeshStandardMaterial({
    map: tx.cloth, color: type.cloth, roughness: 0.96, metalness: 0.0, side: THREE.DoubleSide,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0b0a0c, roughness: 0.9 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: type.eye, toneMapped: false });

  /* ---------- Legs ---------- */
  function buildLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.165 * bulk, 0.98 * tall, 0);
    rig.add(leg);
    addMesh(leg, geo('e_thigh', () => new THREE.CylinderGeometry(0.105, 0.08, 0.48, 9)), bodyMat, 0, -0.24 * tall, 0);
    addMesh(leg, geo('e_knee', () => new THREE.SphereGeometry(0.075, 8, 6)), boneMat, 0, -0.48 * tall, 0.025);
    addMesh(leg, geo('e_shin', () => new THREE.CylinderGeometry(0.075, 0.055, 0.46, 9)), bodyMat, 0, -0.72 * tall, -0.01);
    addMesh(leg, geo('e_foot', () => new THREE.BoxGeometry(0.15 * bulk, 0.085, 0.3)), boneMat, 0, -0.975 * tall, 0.075);
    return leg;
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);

  /* ---------- Pelvis & rags ---------- */
  addMesh(rig, geo('e_pelvis', () => new THREE.BoxGeometry(0.34, 0.18, 0.22)), clothMat, 0, 1.0 * tall, 0);
  const ragFront = addMesh(rig, geo('e_rag', () => new THREE.BoxGeometry(0.24, 0.52, 0.028)), clothMat, 0, 0.76 * tall, 0.15 * bulk);
  ragFront.rotation.x = -0.05; ragFront.rotation.z = 0.06;
  const ragBack = addMesh(rig, geo('e_rag', () => new THREE.BoxGeometry(0.24, 0.52, 0.028)), clothMat, 0, 0.74 * tall, -0.15 * bulk);
  ragBack.rotation.x = 0.08; ragBack.rotation.z = -0.05;

  /* ---------- Torso & ribs ---------- */
  const torso = addMesh(rig, geo('e_torso', () => new THREE.CapsuleGeometry(0.27, 0.42, 6, 12)), bodyMat, 0, 1.46 * tall, 0);
  torso.scale.set(1.12 * (bulk > 1.1 ? 1.08 : 1), 1, 0.7 * (bulk > 1.1 ? 1.06 : 1));
  const ribGeo = new THREE.TorusGeometry(0.235, 0.018, 5, 16);
  ribGeo.scale(1, 0.66, 1);
  ribGeo.rotateX(Math.PI / 2);
  [1.72, 1.6, 1.48].forEach((y, i) => {
    const rib = addMesh(rig, ribGeo, boneMat, 0, y * tall, 0.01);
    rib.scale.setScalar((bulk > 1.1 ? 1.08 : 1) - i * 0.035);
  });
  addMesh(rig, geo('e_sternum', () => new THREE.BoxGeometry(0.035, 0.34, 0.03)), boneMat, 0, 1.6 * tall, 0.185 * bulk);

  // spine spikes (brute / boss / anima / colosso)
  if (build === 'brute' || build === 'boss' || build === 'anima' || isColossus) {
    const n = build === 'boss' ? 4 : isColossus ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const sp = addMesh(rig, geo('e_spike', () => new THREE.ConeGeometry(0.04, 0.3, 6)), boneMat, 0, (1.88 - i * 0.11) * tall, -0.2 * bulk);
      sp.rotation.x = -0.85;
      sp.scale.setScalar(isColossus ? 1.9 : build === 'brute' ? 1.25 : 1);
    }
  }

  // placche rocciose sul torso del colosso
  if (isColossus) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const plate = addMesh(rig, geo('e_col_plate', () => new THREE.DodecahedronGeometry(0.2, 0)), darkMat, s * (0.24 + i * 0.06), (1.84 - i * 0.22) * tall, 0.16 * bulk);
        plate.scale.set(1.05, 0.74, 0.55);
        plate.rotation.z = s * 0.3;
      }
    }
    // crepe ardenti sul petto
    for (let i = 0; i < 3; i++) {
      const crack = addMesh(rig, geo('e_col_crack', () => new THREE.BoxGeometry(0.32 - i * 0.07, 0.028, 0.02)), eyeMat, 0.04 - i * 0.05, (1.68 - i * 0.13) * tall, 0.205 * bulk, false);
      crack.rotation.z = i % 2 ? 0.32 : -0.22;
      crack.castShadow = false;
    }
  }

  // shoulder masses & spikes
  for (const s of [-1, 1]) {
    const sh = addMesh(rig, geo('e_shoulder', () => new THREE.SphereGeometry(0.115, 9, 7)), bodyMat, s * 0.37 * bulk, 1.85 * tall, 0.015);
    sh.scale.set(1.1, 0.9, 0.95);
    if (build === 'anima' || build === 'brute' || build === 'boss' || isColossus) {
      const sp = addMesh(rig, geo('e_sh_spike', () => new THREE.ConeGeometry(0.045 * (isColossus ? 1.75 : build === 'brute' ? 1.3 : 1), isColossus ? 0.46 : 0.32, 6)), boneMat, s * 0.46 * bulk, 2.04 * tall, 0);
      sp.rotation.z = -s * 0.62; sp.rotation.x = -0.15;
      if (build === 'boss') {
        const sp2 = addMesh(rig, geo('e_sh_spike2', () => new THREE.ConeGeometry(0.032, 0.24, 6)), boneMat, s * 0.52 * bulk, 1.92 * tall, -0.06);
        sp2.rotation.z = -s * 1.02;
      }
      if (isColossus) {
        const sp2 = addMesh(rig, geo('e_sh_spike2', () => new THREE.ConeGeometry(0.032, 0.24, 6)), boneMat, s * 0.56 * bulk, 1.88 * tall, -0.05);
        sp2.rotation.z = -s * 0.98; sp2.rotation.x = -0.2; sp2.scale.setScalar(1.7);
        // massiccia corazza d'osso sulla spalla
        const guard = addMesh(rig, geo('e_col_guard', () => new THREE.SphereGeometry(0.16, 8, 6)), darkMat, s * 0.4 * bulk, 1.94 * tall, 0.02);
        guard.scale.set(1.25, 0.82, 1.08);
      }
    }
  }

  /* ---------- Arms ---------- */
  function buildArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.37 * bulk, 1.82 * tall, 0.04);
    arm.rotation.z = side * 0.14;
    rig.add(arm);
    const armLen = isColossus ? 1.16 : build === 'reaper' ? 1.08 : 1.0;
    addMesh(arm, geo('e_upper_arm', () => new THREE.CylinderGeometry(0.072 * bulk, 0.055 * bulk, 0.42, 8)), bodyMat, 0, -0.21 * tall, 0);
    addMesh(arm, geo('e_elbow', () => new THREE.SphereGeometry(0.06 * bulk, 8, 6)), boneMat, 0, -0.42 * tall, 0);
    addMesh(arm, geo('e_forearm', () => new THREE.CylinderGeometry(0.058 * bulk, 0.04 * bulk, 0.44 * armLen, 8)), bodyMat, 0, -0.64 * armLen * tall, 0);
    // clawed hand — tapered bone talon
    const clawLen = isColossus ? 0.42 : build === 'reaper' ? 0.38 : 0.22;
    const claw = addMesh(arm, geo('e_claw', () => new THREE.CylinderGeometry(0.038 * bulk, 0.008, clawLen, 6)), boneMat, 0, (-0.86 * armLen - clawLen * 0.4) * tall, 0.035);
    claw.rotation.x = 0.16 * side;
    if (build === 'reaper' || build === 'boss' || isColossus) {
      const claw2 = addMesh(arm, geo('e_claw', () => new THREE.CylinderGeometry(0.038 * bulk, 0.008, clawLen, 6)), boneMat, side * 0.035, (-0.86 * armLen - clawLen * 0.32) * tall, 0.05);
      claw2.rotation.z = -side * 0.28; claw2.rotation.x = 0.1;
      if (isColossus) {
        const claw3 = addMesh(arm, geo('e_claw', () => new THREE.CylinderGeometry(0.038 * bulk, 0.008, clawLen, 6)), boneMat, -side * 0.04, (-0.86 * armLen - clawLen * 0.34) * tall, 0.06);
        claw3.rotation.z = side * 0.3; claw3.rotation.x = 0.12;
      }
    }
    // torn sleeve rag
    if (side === -1) {
      const rag = addMesh(arm, geo('e_arm_rag', () => new THREE.BoxGeometry(0.11, 0.3, 0.022)), clothMat, -0.02, -0.34 * tall, 0.05);
      rag.rotation.x = 0.06;
    }
    return arm;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);

  /* ---------- Chest ember ---------- */
  const coreE = addMesh(rig, geo('e_core', () => new THREE.SphereGeometry(isColossus ? 0.095 : 0.05, 8, 6)), eyeMat, 0, 1.62 * tall, 0.19 * bulk);
  coreE.castShadow = false;
  const coreGlow = makeGlowSprite(type.eye, isColossus ? 1.55 : 0.62, 0.36);
  coreGlow.position.set(0, 1.62 * tall, 0.23 * bulk);
  rig.add(coreGlow);

  /* ---------- Head ---------- */
  const head = new THREE.Group();
  head.position.set(0, 2.02 * tall, 0.05);
  rig.add(head);
  const skull = addMesh(head, geo('e_skull', () => new THREE.SphereGeometry(0.2, 14, 11)), bodyMat, 0, 0.08, 0.01);
  skull.scale.set(0.84, 1.04, 0.9);
  // hollow eye sockets
  for (const s of [-1, 1]) {
    const socket = addMesh(head, geo('e_socket', () => new THREE.SphereGeometry(0.05, 8, 6)), darkMat, s * 0.076, 0.085, 0.148);
    socket.scale.set(1, 0.85, 0.5); socket.castShadow = false;
    const eye = addMesh(head, geo('e_eye', () => new THREE.SphereGeometry(0.021, 7, 5)), eyeMat, s * 0.076, 0.085, 0.168);
    eye.castShadow = false;
  }
  // cheekbones & jaw
  for (const s of [-1, 1]) {
    addMesh(head, geo('e_cheek', () => new THREE.BoxGeometry(0.065, 0.05, 0.06)), boneMat, s * 0.095, -0.015, 0.09).rotation.z = s * 0.25;
  }
  const jaw = addMesh(head, geo('e_jaw', () => new THREE.BoxGeometry(0.135, 0.085, 0.12)), boneMat, 0, -0.075, 0.09);
  jaw.rotation.x = 0.16;
  // teeth
  for (let i = -1; i <= 1; i++) {
    addMesh(head, geo('e_tooth', () => new THREE.ConeGeometry(0.012, 0.045, 5)), boneMat, i * 0.042, -0.04, 0.15).rotation.x = Math.PI;
  }

  if (build === 'omera') {
    // ragged hood
    const hoodGeo = new THREE.ConeGeometry(0.3, 0.52, 9, 2, true);
    const hood = addMesh(head, hoodGeo, clothMat, 0, 0.16, -0.04);
    hood.rotation.x = -0.14; hood.rotation.z = 0.05;
    // hood drape over shoulders
    const drape = addMesh(rig, geo('e_drape', () => new THREE.CylinderGeometry(0.26, 0.4, 0.35, 10, 1, true)), clothMat, 0, 1.9 * tall, -0.02);
    drape.scale.z = 0.78;
  } else {
    // curved horns
    for (const s of [-1, 1]) {
      const horn = addMesh(head, geo('e_horn', () => new THREE.CylinderGeometry(0.022, 0.05, 0.36, 8)), boneMat, s * 0.155, 0.27, -0.02);
      horn.rotation.z = -s * 0.7; horn.rotation.x = -0.25;
      const tip = addMesh(head, geo('e_horn_tip', () => new THREE.CylinderGeometry(0.004, 0.022, 0.22, 8)), boneMat, s * 0.285, 0.415, -0.07);
      tip.rotation.z = -s * 0.25; tip.rotation.x = -0.55;
    }
    if (build === 'boss' || isColossus) {
      // crown of extra horns
      for (const s of [-1, 1]) {
        const h2 = addMesh(head, geo('e_horn_small', () => new THREE.ConeGeometry(0.03, 0.24, 7)), boneMat, s * 0.12, isColossus ? 0.38 : 0.36, 0.03);
        h2.rotation.z = -s * 0.3; h2.rotation.x = 0.12;
        if (isColossus) h2.scale.setScalar(1.9);
      }
      if (isColossus) {
        // corna massicce e cresta ossea
        for (const s of [-1, 1]) {
          const bigHorn = addMesh(head, geo('e_col_horn', () => new THREE.ConeGeometry(0.07, 0.48, 8)), boneMat, s * 0.2, 0.32, -0.02);
          bigHorn.rotation.z = -s * 0.9; bigHorn.rotation.x = -0.3;
          const bigHorn2 = addMesh(head, geo('e_col_horn2', () => new THREE.ConeGeometry(0.045, 0.36, 7)), boneMat, s * 0.34, 0.44, -0.1);
          bigHorn2.rotation.z = -s * 0.35; bigHorn2.rotation.x = -0.7;
        }
        const crest = addMesh(head, geo('e_col_crest', () => new THREE.ConeGeometry(0.05, 0.34, 6)), boneMat, 0, 0.42, -0.02);
        crest.rotation.x = -0.25;
      }
    }
  }

  // boss tattered mantle / colosso rags
  if (isColossus) {
    const mantle = addMesh(rig, geo('e_col_mantle', () => new THREE.BoxGeometry(1.02, 0.3, 0.06)), clothMat, 0, 2.0 * tall, -0.26);
    mantle.rotation.x = 0.18;
    const cloakGeo = new THREE.PlaneGeometry(0.94, 1.45, 4, 6);
    cloakGeo.translate(0, -0.72, 0);
    const cloak = addMesh(rig, cloakGeo, clothMat, 0, 1.98 * tall, -0.26);
    cloak.rotation.x = 0.16;
  }
  if (build === 'boss') {
    const mantle = addMesh(rig, geo('e_mantle', () => new THREE.BoxGeometry(0.86, 0.22, 0.05)), clothMat, 0, 1.96 * tall, -0.12);
    mantle.rotation.x = 0.15;
    const cloakGeo = new THREE.PlaneGeometry(0.8, 1.5, 4, 6);
    cloakGeo.translate(0, -0.75, 0);
    const cloak = addMesh(rig, cloakGeo, clothMat, 0, 1.94 * tall, -0.2);
    cloak.rotation.x = 0.14;
  }

  return {
    root, rig, bodyMat, boneMat, clothMat, eyeMat, coreMat: eyeMat, coreE, coreGlow,
    armL, armR, legL, legR, head,
    height: 2.45 * tall * type.scale + 0.45,
  };
}

/* ---------------------------------------------------------
   Pickup corazza — un'armatura samurai spettrale da raccogliere
   --------------------------------------------------------- */
export function createArmorPickup() {
  const tx = sharedTextures();
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);

  const plateMat = new THREE.MeshStandardMaterial({
    map: tx.lamellar, color: 0x9fe7f2, roughness: 0.28, metalness: 0.86,
    emissive: 0x2fa6c4, emissiveIntensity: 0.9, envMapIntensity: 1.4,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xffd58a, roughness: 0.3, metalness: 0.9,
    emissive: 0x9a5a1c, emissiveIntensity: 0.6, envMapIntensity: 1.3,
  });

  // corazza (do)
  const chest = addMesh(inner, geo('pk_chest', () => new THREE.CylinderGeometry(0.42, 0.36, 0.58, 14, 3, true)), plateMat, 0, 0, 0);
  chest.scale.z = 0.74;
  const collar = addMesh(inner, geo('pk_collar', () => new THREE.CylinderGeometry(0.3, 0.42, 0.14, 14, 1, true)), trimMat, 0, 0.33, 0);
  collar.scale.z = 0.78;
  for (const s of [-1, 1]) {
    const pad = addMesh(inner, geo('pk_pad', () => new THREE.SphereGeometry(0.2, 10, 8)), plateMat, s * 0.44, 0.2, 0);
    pad.scale.set(1.12, 0.76, 1.02);
    const band = addMesh(inner, geo('pk_band', () => new THREE.TorusGeometry(0.18, 0.026, 6, 14)), trimMat, s * 0.48, 0.1, 0);
    band.rotation.y = Math.PI / 2; band.rotation.x = 0.2;
    const skirt = addMesh(inner, geo('pk_skirt', () => new THREE.BoxGeometry(0.25, 0.34, 0.045)), plateMat, s * 0.22, -0.4, 0.05);
    skirt.rotation.x = 0.14; skirt.rotation.z = -s * 0.16;
  }
  const front = addMesh(inner, geo('pk_front', () => new THREE.BoxGeometry(0.44, 0.34, 0.07)), trimMat, 0, 0.04, 0.28);
  const crest = addMesh(inner, geo('pk_crest', () => new THREE.OctahedronGeometry(0.09, 0)), trimMat, 0, 0.08, 0.34);
  crest.rotation.z = Math.PI / 4;

  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture(0x8fe8f5), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.72,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(3.2);
  group.add(glow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x7fe6ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.02, 44), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.0;
  group.add(ring);

  const ring2Mat = ringMat.clone();
  ring2Mat.opacity = 0.35;
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 6), ring2Mat);
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = -0.98;
  group.add(ring2);

  return { group, inner, glow, glowMat, ring, ringMat, ring2, ring2Mat };
}

/* ---------------------------------------------------------
   Pickup pillola — capsula bicolore luminosa che riporta
   l'integrità al 100%
   --------------------------------------------------------- */
export function createPillPickup() {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);

  const tilt = new THREE.Group();
  tilt.rotation.z = 0.62;
  inner.add(tilt);

  const capMat = new THREE.MeshStandardMaterial({
    color: 0xff5548, roughness: 0.26, metalness: 0.25,
    emissive: 0xc0281c, emissiveIntensity: 0.55, envMapIntensity: 1.2,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf7ecd4, roughness: 0.3, metalness: 0.15,
    emissive: 0x8a744a, emissiveIntensity: 0.32, envMapIntensity: 1.1,
  });
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4ae, roughness: 0.25, metalness: 0.85,
    emissive: 0x2c3a44, emissiveIntensity: 0.4, envMapIntensity: 1.3,
  });

  const capCyl = addMesh(tilt, geo('pill_cap_cyl', () => new THREE.CylinderGeometry(0.24, 0.24, 0.3, 18, 1)), capMat, 0, 0.15, 0);
  capCyl.castShadow = false;
  addMesh(tilt, geo('pill_cap_top', () => new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)), capMat, 0, 0.3, 0);
  const bodyCyl = addMesh(tilt, geo('pill_body_cyl', () => new THREE.CylinderGeometry(0.24, 0.24, 0.3, 18, 1)), bodyMat, 0, -0.15, 0);
  bodyCyl.castShadow = false;
  addMesh(tilt, geo('pill_body_bot', () => new THREE.SphereGeometry(0.24, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), bodyMat, 0, -0.3, 0);
  const seam = addMesh(tilt, geo('pill_seam', () => new THREE.TorusGeometry(0.242, 0.018, 8, 22)), seamMat, 0, 0, 0);
  seam.rotation.x = Math.PI / 2;
  // piccolo bagliore bianco sul guscio
  const glint = addMesh(tilt, geo('pill_glint', () => new THREE.BoxGeometry(0.05, 0.3, 0.03)), seamMat, 0.17, 0.12, 0.17);
  glint.rotation.z = 0.1;
  inner.scale.setScalar(1.28);

  const glowMat = new THREE.SpriteMaterial({
    map: glowTexture(0x8dffbe), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.66,
  });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.setScalar(2.7);
  group.add(glow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x8dffbe, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.88, 40), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.0;
  group.add(ring);

  const ring2Mat = ringMat.clone();
  ring2Mat.opacity = 0.34;
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 6), ring2Mat);
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.y = -0.98;
  group.add(ring2);

  return { group, inner, glow, glowMat, ring, ringMat, ring2, ring2Mat };
}
