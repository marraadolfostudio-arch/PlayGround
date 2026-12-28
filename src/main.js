import * as THREE from '../vendor/three.module.js';
import { createSamuraiDemon, createEnemyDemon, createArmorPickup, createPillPickup } from './models.js';
import { LEVELS, SPAWN_SLOTS, BOSS_SLOT, getEnemyType, ARMOR_CHARGES } from './levels.js';
import { glowTexture } from './textures.js';
import { createWorld } from './world.js';
import { Sound } from './audio.js';
import { initAR } from './ar.js';
import {
  detectLang, getLang, setLang, t, enemyName,
  levelName, levelTag, levelClear, applyStaticText,
} from './i18n.js';

/* =========================================================
   2065 — ULTIMO DEMONE
   25 settori a difficoltà crescente · Katana samurai · Realtà aumentata
   ========================================================= */

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const dom = {
  app: $('app'), intro: $('intro'), hud: $('hud'),
  remaining: $('remaining'), pips: $('pips'), timer: $('timer'),
  healthFill: $('health-fill'), healthNum: $('health-num'), dashFill: $('dash-fill'), dashState: $('dash-state'),
  armorFill: $('armor-fill'), armorNum: $('armor-num'), armorRow: $('armor-row'),
  hint: $('hint'), toast: $('toast'), hurt: $('hurt'), lightning: $('lightning'),
  levelTag: $('level-tag'), levelName: $('level-name'), levelNum: $('level-num'),
  bossBar: $('boss-bar'), bossName: $('boss-name'), bossFill: $('boss-fill'),
  screenKicker: $('screen-kicker'), screenTitle: $('screen-title'), screenText: $('screen-text'),
  screenStats: $('screen-stats'), screenEl: $('screen'),
  resumeBtn: $('resume-btn'), restartBtn: $('restart-btn'), screenArBtn: $('screen-ar-btn'),
  startBtn: $('start-btn'), arBtn: $('ar-btn'), arHudBtn: $('ar-hud-btn'),
  langScreen: $('lang-screen'), introLang: $('intro-lang'), splash: $('splash'),
};

// lingua iniziale: quella del browser se supportata, altrimenti italiano
setLang(detectLang());
applyStaticText();

const PLAYER_SPEED = 5.4;
const ATTACK_DURATION = 0.42;
const ATTACK_COOLDOWN = 0.26;
const DASH_COOLDOWN = 1.15;
const DASH_TIME = 0.2;
const BOUNDS = { xMin: -56, xMax: 56, zMin: -10.6, zMax: 6.5 };
const PLAYER_SPAWN = { x: 0, z: 4 };
const TOTAL_SECTORS = LEVELS.length;
const LIGHTNING_INTERVAL = 10; // secondi tra un lampo/tuono e il successivo

/* ---------------------------------------------------------
   Renderer / scene / camera
   --------------------------------------------------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
renderer.setPixelRatio(basePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
dom.app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 420);
function fitCameraFov() {
  const a = window.innerWidth / window.innerHeight;
  camera.aspect = a;
  camera.fov = a < 0.8 ? 62 : a < 1.15 ? 54 : 48;
  camera.updateProjectionMatrix();
}
fitCameraFov();

const world = createWorld(scene, renderer);

/* ---------------------------------------------------------
   Player — demone samurai con un'anima
   --------------------------------------------------------- */
const player = new THREE.Group();
player.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
player.rotation.y = Math.PI;
scene.add(player);

const hero = createSamuraiDemon();
player.add(hero.root);

function setSwordRest() {
  hero.sword.position.copy(hero.rest.swordPos);
  hero.sword.rotation.copy(hero.rest.swordRot);
}

/* ---------------------------------------------------------
   Sparks — particelle additive (un solo Points pool)
   --------------------------------------------------------- */
const SPARK_COUNT = 300;
const sparkData = [];
const sparkGeo = new THREE.BufferGeometry();
const sparkPos = new Float32Array(SPARK_COUNT * 3);
const sparkCol = new Float32Array(SPARK_COUNT * 3);
for (let i = 0; i < SPARK_COUNT; i++) {
  sparkPos[i * 3 + 1] = -100;
  sparkData.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1 });
}
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
  map: glowTexture(0xffffff), color: 0xffffff, size: 0.34, transparent: true, opacity: 1,
  vertexColors: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
}));
sparkPoints.frustumCulled = false;
scene.add(sparkPoints);
let sparkCursor = 0;
let sparksActive = false;
const tmpColor = new THREE.Color();

function spawnBurst(pos, colorHex, count, speed) {
  tmpColor.setHex(colorHex);
  for (let i = 0; i < count; i++) {
    const idx = sparkCursor;
    sparkCursor = (sparkCursor + 1) % SPARK_COUNT;
    const d = sparkData[idx];
    const a = rand(0, TAU), sp = speed * rand(0.35, 1.0);
    d.life = d.max = rand(0.35, 0.78);
    d.vx = Math.cos(a) * sp * rand(0.4, 1.0);
    d.vz = Math.sin(a) * sp * rand(0.4, 1.0);
    d.vy = rand(0.25, 1.0) * sp * 0.95;
    d.r = tmpColor.r; d.g = tmpColor.g; d.b = tmpColor.b;
    sparkPos[idx * 3] = pos.x;
    sparkPos[idx * 3 + 1] = pos.y;
    sparkPos[idx * 3 + 2] = pos.z;
  }
}

function updateSparks(dt) {
  let any = false;
  for (let i = 0; i < SPARK_COUNT; i++) {
    const d = sparkData[i];
    if (d.life <= 0) continue;
    any = true;
    d.life -= dt;
    const i3 = i * 3;
    if (d.life <= 0) {
      sparkPos[i3 + 1] = -100;
      sparkCol[i3] = 0; sparkCol[i3 + 1] = 0; sparkCol[i3 + 2] = 0;
      continue;
    }
    const k = d.life / d.max;
    d.vy -= 9.5 * dt;
    d.vx *= Math.exp(-dt * 1.4);
    d.vz *= Math.exp(-dt * 1.4);
    sparkPos[i3] += d.vx * dt;
    sparkPos[i3 + 1] += d.vy * dt;
    sparkPos[i3 + 2] += d.vz * dt;
    if (sparkPos[i3 + 1] < 0.06) {
      sparkPos[i3 + 1] = 0.06;
      d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6;
    }
    sparkCol[i3] = d.r * k;
    sparkCol[i3 + 1] = d.g * k;
    sparkCol[i3 + 2] = d.b * k;
  }
  if (any || sparksActive) {
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  }
  sparksActive = any;
}

/* ---------------------------------------------------------
   Pickups — anime che curano
   --------------------------------------------------------- */
const soulOrbGeo = new THREE.IcosahedronGeometry(0.16, 0);
const soulOrbMat = new THREE.MeshBasicMaterial({ color: 0xffc56b, toneMapped: false });

/* ---------------------------------------------------------
   Enemy helpers
   --------------------------------------------------------- */
const enemyRingGeo = new THREE.RingGeometry(0.95, 1.12, 40);

function makeHealthBar(width, colorHex) {
  const g = new THREE.Group();
  const bgMat = new THREE.MeshBasicMaterial({
    color: 0x05070a, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const fillMat = new THREE.MeshBasicMaterial({
    color: colorHex, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.12, 0.16), bgMat);
  const fillGeo = new THREE.PlaneGeometry(width, 0.1);
  fillGeo.translate(width / 2, 0, 0);
  const fill = new THREE.Mesh(fillGeo, fillMat);
  fill.position.set(-width / 2, 0, 0.01);
  bg.renderOrder = 10;
  fill.renderOrder = 11;
  g.add(bg, fill);
  g.renderOrder = 10;
  return { group: g, fill, mat: fillMat };
}

/* ---------------------------------------------------------
   Game state (dichiarato presto: usato dalle funzioni sotto)
   --------------------------------------------------------- */
let state = 'splash';
let levelIndex = 0;
let currentLevel = LEVELS[0];
let hp = 100;
let kills = 0;
let levelKills = 0;
let remaining = 0;
let gameTime = 0;
let victoryTimer = 0;
let attacking = false;
let attackT = 0;
let attackCooldown = 0;
let attackQueued = false;
let attackBuffer = 0;
let slashHeld = false;
let swingDir = 1;
let hitSet = new Set();
let dashT = 0;
let dashCooldown = 0;
let invuln = 0;
let walkPhase = 0;
let moveAmt = 0;
let shake = 0;
let hurtFlash = 0;
let toastT = 0;
let hintLast = '';
let lightningClock = 0;
let armorCharges = 0;
let armorFlash = 0;
let armorPickup = null;
const pillPickups = [];
const PILL_SPOTS = [[9.5, 1.4], [-11, -2.4]];
let wallsSmashed = 0;
let giantAlerted = false;
let snapCamera = true;
let headYaw = 0;
let deathCinematic = 0;
let victoryCinematic = 0;
let ar = null;

const enemies = [];
const pickups = [];
const waves = [];
const pipEls = [];
let bossVisible = false;

const dashDir = new THREE.Vector3(0, 0, -1);
const camLook = new THREE.Vector3(0, 1.9, 2.5);

// qualità adattiva
let quality = 1;
let perfTime = 0;
let perfFrames = 0;
let lowPower = false;
let ultraLow = false;
let shadowTick = 0;

/* ---------------------------------------------------------
   Creazione nemici
   --------------------------------------------------------- */
function createEnemy(typeId, x, z, opts = {}) {
  const baseType = getEnemyType(typeId);
  const level = LEVELS[levelIndex];
  const isGiant = !!(baseType.giant && level.giant);
  const effScale = isGiant ? level.giant.scale : baseType.scale;
  const type = effScale !== baseType.scale ? { ...baseType, scale: effScale } : baseType;
  const model = createEnemyDemon(type);
  const root = model.root;
  root.position.set(x, 0, z);
  root.rotation.y = opts.yaw !== undefined ? opts.yaw : rand(-0.6, 0.6);
  scene.add(root);

  const hpMul = opts.hpMul !== undefined ? opts.hpMul : level.hpMul;
  const baseHp = isGiant ? level.giant.hp : type.hp;
  const maxHp = Math.max(1, Math.round(baseHp * (isGiant ? 1 : type.boss ? Math.min(hpMul, 1.9) : hpMul)));
  const ringMat = new THREE.MeshBasicMaterial({
    color: type.eye, transparent: true, opacity: 0, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const ring = new THREE.Mesh(enemyRingGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  ring.visible = false;
  root.add(ring);

  const slamRadius = isGiant ? 5.0 + type.scale * 0.72 : type.boss ? 5.4 : 0;
  const e = {
    type, model, root, hp: maxHp, maxHp, isBoss: !!type.boss, isGiant,
    baseScale: type.scale,
    dmg: isGiant ? level.giant.dmg : type.dmg * (type.boss ? Math.min(level.dmgMul, 1.5) : level.dmgMul),
    speed: isGiant ? level.giant.speed : type.speed * level.speedMul,
    dead: false, removed: false, deathT: 0,
    knock: new THREE.Vector3(),
    aggro: false, cooldown: rand(0.3, 1.1), stun: 0, windup: 0, windupMax: 0.5,
    lunge: 0, hitFlash: 0, walkPhase: rand(0, TAU), phase: rand(0, TAU),
    home: { x, z }, homeYaw: root.rotation.y,
    hbY: model.height - 0.2,
    ring, ringMat,
    slamCd: isGiant ? rand(2.4, 4.0) : type.boss ? 3.4 : 0,
    slamWindup: 0, slamWindupMax: 0.7, slamRadius,
    enraged: false,
  };

  const hb = makeHealthBar(isGiant ? 1.9 : type.boss ? 2.6 : 1.15, type.bar);
  hb.group.position.set(x, e.hbY, z);
  hb.group.visible = false;
  scene.add(hb.group);
  e.hb = hb.group;
  e.hbFill = hb.fill;

  enemies.push(e);
  return e;
}

/* ---------------------------------------------------------
   HUD
   --------------------------------------------------------- */
function fmtTime(t) {
  const s = Math.floor(t);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function showToast(text, dur = 1.5) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  toastT = dur;
}

function addPip(isBoss = false) {
  const p = document.createElement('span');
  p.className = 'pip' + (isBoss ? ' boss' : '');
  dom.pips.appendChild(p);
  pipEls.push(p);
}

function buildPips(roster) {
  dom.pips.innerHTML = '';
  pipEls.length = 0;
  roster.forEach((id) => addPip(!!getEnemyType(id).boss));
}

function updateHUD() {
  dom.healthFill.style.width = clamp(hp, 0, 100) + '%';
  dom.healthNum.textContent = String(Math.max(0, Math.ceil(hp)));
  document.body.dataset.low = hp > 0 && hp < 35 && state === 'playing' ? 'true' : 'false';
  if (dom.armorFill) {
    dom.armorFill.style.width = (100 * clamp(armorCharges / ARMOR_CHARGES, 0, 1)) + '%';
    dom.armorNum.textContent = armorCharges > 0 ? `${armorCharges}/${ARMOR_CHARGES}` : '—';
    if (dom.armorRow) dom.armorRow.classList.toggle('empty', armorCharges <= 0);
    document.body.dataset.armor = armorCharges > 0 ? 'true' : 'false';
  }
  dom.dashFill.style.width = (100 * (1 - clamp(dashCooldown / DASH_COOLDOWN, 0, 1))) + '%';
  dom.dashState.textContent = dashCooldown <= 0.01 ? t('hud.ready') : t('hud.recover');
  dom.remaining.textContent = String(remaining);
  pipEls.forEach((p, i) => p.classList.toggle('off', i >= remaining));
  dom.timer.textContent = fmtTime(gameTime);
}

function getBoss() {
  for (const e of enemies) if (e.isBoss && !e.dead) return e;
  return null;
}

function hideBossBar() {
  if (bossVisible) {
    dom.bossBar.classList.add('hidden');
    bossVisible = false;
  }
}

function updateBossBar() {
  const boss = getBoss();
  if (!boss || (!boss.aggro && boss.hp >= boss.maxHp)) {
    hideBossBar();
    return;
  }
  if (!bossVisible) {
    dom.bossBar.classList.remove('hidden');
    bossVisible = true;
  }
  dom.bossName.textContent = enemyName(boss.type).toUpperCase() + (boss.enraged ? ' · ' + t('boss.fury') : '');
  dom.bossFill.style.width = (clamp(boss.hp / boss.maxHp, 0, 1) * 100) + '%';
}

function setState(next) {
  state = next;
  document.body.dataset.state = next;
}

/* ---------------------------------------------------------
   Schermate e flusso di gioco
   --------------------------------------------------------- */
function hideScreen() {
  dom.screenEl.className = 'overlay screen hidden';
}

function showScreen(cls, kicker, title, text, stats, resumeLabel) {
  dom.screenEl.className = 'overlay screen ' + cls;
  dom.screenKicker.textContent = kicker;
  dom.screenTitle.textContent = title;
  dom.screenText.textContent = text;
  if (stats && stats.length) {
    dom.screenStats.classList.remove('hidden');
    dom.screenStats.innerHTML = stats.map(([label, val]) => `<div><b>${val}</b><span>${label}</span></div>`).join('');
  } else {
    dom.screenStats.classList.add('hidden');
    dom.screenStats.innerHTML = '';
  }
  dom.resumeBtn.style.display = resumeLabel ? '' : 'none';
  if (resumeLabel) dom.resumeBtn.textContent = resumeLabel;
  dom.restartBtn.textContent = resumeLabel ? t('btn.restart') : t('btn.restartJourney');
}

/* ---------------------------------------------------------
   Lingua
   --------------------------------------------------------- */
function syncLangButtons() {
  if (!dom.introLang) return;
  dom.introLang.querySelectorAll('button[data-set-lang]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.setLang === getLang());
  });
}

function openLangScreen() {
  if (state !== 'splash') return;
  if (dom.splash) {
    dom.splash.classList.add('hidden');
    dom.splash.setAttribute('aria-hidden', 'true');
  }
  dom.langScreen.classList.remove('hidden');
  dom.langScreen.setAttribute('aria-hidden', 'false');
  setState('lang');
}

function chooseLanguage(code, { enterGame = false } = {}) {
  setLang(code);
  applyStaticText();
  syncLangButtons();
  dom.levelTag.textContent = levelTag(currentLevel);
  dom.levelName.textContent = levelName(currentLevel);
  dom.levelNum.textContent = String(currentLevel.id);
  hintLast = '';
  updateHUD();
  updateBossBar();
  if (enterGame) {
    dom.langScreen.classList.add('hidden');
    dom.langScreen.setAttribute('aria-hidden', 'true');
    dom.intro.classList.remove('hidden');
    dom.intro.setAttribute('aria-hidden', 'false');
    if (state === 'lang') setState('intro');
    snapCamera = true;
  }
}

function clearEntities() {
  for (const e of enemies) {
    scene.remove(e.root);
    if (e.hb) scene.remove(e.hb);
  }
  enemies.length = 0;
  if (armorPickup) {
    scene.remove(armorPickup.group);
    armorPickup = null;
  }
  for (const p of pillPickups) scene.remove(p.group);
  pillPickups.length = 0;
  for (const p of pickups) scene.remove(p.group);
  pickups.length = 0;
  for (const w of waves) {
    scene.remove(w.mesh);
    w.mesh.geometry.dispose();
    w.mat.dispose();
  }
  waves.length = 0;
  for (let i = 0; i < SPARK_COUNT; i++) {
    sparkData[i].life = 0;
    sparkPos[i * 3 + 1] = -100;
    sparkCol[i * 3] = 0; sparkCol[i * 3 + 1] = 0; sparkCol[i * 3 + 2] = 0;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
  sparksActive = false;
}

function clearAttackPose() {
  attacking = false; attackQueued = false; attackT = 0;
  hero.slashArc.visible = false; hero.slashMat.opacity = 0;
  hero.rig.rotation.set(0, 0, 0);
  hero.rig.position.set(0, 0, 0);
  hero.armL.rotation.set(0, 0, hero.rest.armLZ);
  hero.armR.rotation.set(0, 0, hero.rest.armRZ);
  setSwordRest();
}

function loadLevel(index) {
  levelIndex = clamp(index, 0, LEVELS.length - 1);
  currentLevel = LEVELS[levelIndex];
  clearEntities();

  world.applyAtmosphere(currentLevel.atmo);
  world.setLevel(currentLevel);
  world.resetWalls();

  // reset del giocatore
  armorCharges = 0; armorFlash = 0; wallsSmashed = 0; giantAlerted = false;
  hero.armorShell.visible = false;
  player.position.set(PLAYER_SPAWN.x, 0, PLAYER_SPAWN.z);
  player.rotation.y = Math.PI;
  hero.rig.position.set(0, 0, 0);
  hero.rig.rotation.set(0, 0, 0);
  hero.rig.scale.setScalar(1);
  hero.head.rotation.set(0, 0, 0);
  headYaw = 0;
  hero.armL.rotation.set(0, 0, hero.rest.armLZ);
  hero.armR.rotation.set(0, 0, hero.rest.armRZ);
  hero.legL.rotation.set(0, 0, 0);
  hero.legR.rotation.set(0, 0, 0);
  setSwordRest();
  hero.auraMat.opacity = 0.5;
  hero.auraRing.scale.setScalar(1);
  hero.capePivot.rotation.x = 0.1;
  hero.chestCore.scale.setScalar(1);
  hero.chestGlow.material.opacity = 0.34;
  hero.swordGlow.material.opacity = 0.24;
  hero.bladeEdgeMat.opacity = 0.7;
  hero.slashArc.visible = false;
  hero.slashMat.opacity = 0;

  attacking = false; attackT = 0; attackCooldown = 0; attackQueued = false; attackBuffer = 0; slashHeld = false; hitSet = new Set();
  dashT = 0; dashCooldown = 0; invuln = 0.6; walkPhase = 0; moveAmt = 0; shake = 0; hurtFlash = 0;
  victoryTimer = 0; hintLast = ''; levelKills = 0;
  deathCinematic = 0; victoryCinematic = 0;
  perfTime = 0; perfFrames = 0;
  dom.hurt.style.opacity = '0';
  dom.toast.classList.remove('show');
  toastT = 0;
  hideScreen();
  hideBossBar();

  dom.levelTag.textContent = levelTag(currentLevel);
  dom.levelName.textContent = levelName(currentLevel);
  dom.levelNum.textContent = String(currentLevel.id);
  syncLangButtons();

  buildPips(currentLevel.roster);
  let slot = 0;
  currentLevel.roster.forEach((id) => {
    const type = getEnemyType(id);
    if (type.boss) {
      createEnemy(id, BOSS_SLOT[0], BOSS_SLOT[1], { yaw: 0 });
    } else if (type.giant) {
      // i colossi partono lungo il lato nord, davanti alla telecamera e vicini ai muri
      const side = slot % 2 === 0 ? -1 : 1;
      const gx = side * (16 + ((slot * 11 + levelIndex * 5) % 28));
      const gz = -(8.0 + ((slot + levelIndex) % 3) * 0.85);
      slot++;
      createEnemy(id, gx, gz, { yaw: side > 0 ? Math.PI : 0 });
    } else {
      const [sx, sz] = SPAWN_SLOTS[slot % SPAWN_SLOTS.length];
      slot++;
      createEnemy(id, sx + rand(-0.7, 0.7), sz + rand(-0.7, 0.7));
    }
  });
  // una corazza in ogni settore dal quinto in poi
  if (currentLevel.armor) spawnArmorPickup();
  // pillole sulla strada: 1 nel primo settore, 2 dal secondo in poi
  spawnPillPickups(currentLevel.pills || 2);
  remaining = enemies.length;

  updateHUD();
  updateBossBar();
  snapCamera = true;
  camera.position.set(0, 10.8, 13.5);
  camLook.set(0, 1.9, 2.6);
}

function startGame() {
  if (state !== 'intro') return;
  Sound.init();
  Sound.start();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  dom.intro.classList.add('hidden');
  setState('playing');
  snapCamera = true;
  invuln = Math.max(invuln, 0.8);
  player.rotation.y = Math.PI;
  hero.rig.rotation.set(0, 0, 0);
  hero.rig.position.set(0, 0, 0);
  hero.head.rotation.set(0, 0, 0);
  clearAttackPose();
  attackCooldown = 0; attackBuffer = 0; hitSet = new Set();
  updateHUD();
  showToast(t('toast.sector', { id: currentLevel.id, name: levelName(currentLevel).toUpperCase() }), 2.0);
}

function nextLevel() {
  if (state !== 'levelclear') return;
  const next = levelIndex + 1;
  if (next >= LEVELS.length) return;
  Sound.init();
  loadLevel(next);
  setState('playing');
  Sound.start();
  invuln = 0.9;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  showToast(t('toast.sector', { id: currentLevel.id, name: levelName(currentLevel).toUpperCase() }), 2.0);
}

function restartRun() {
  Sound.init();
  kills = 0;
  levelKills = 0;
  gameTime = 0;
  lightningClock = 0;
  hp = 100;
  loadLevel(0);
  setState('playing');
  Sound.start();
  invuln = 0.9;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  showToast(t('toast.huntRestarts'), 1.8);
}

function togglePause(silent = false) {
  if (state === 'playing') {
    if (!silent) Sound.ui();
    hideBossBar();
    setState('paused');
    showScreen('pause', t('screen.pause.kicker'), t('screen.pause.title'), t('screen.pause.text'), null, t('btn.resume'));
  } else if (state === 'paused') {
    if (!silent) Sound.ui();
    hideScreen();
    setState('playing');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
}

function triggerDefeat() {
  if (state !== 'playing') return;
  clearAttackPose();
  hideBossBar();
  setState('dead');
  Sound.lose();
  showScreen('defeat', t('screen.defeat.kicker'), t('screen.defeat.title'), t('screen.defeat.text'),
    [[t('stats.kills'), kills], [t('stats.sector'), `${levelIndex + 1}/${TOTAL_SECTORS}`], [t('stats.time'), fmtTime(gameTime)]], null);
}

function triggerLevelClear() {
  if (state !== 'playing') return;
  clearAttackPose();
  hideBossBar();
  hp = Math.min(100, hp + currentLevel.heal);
  updateHUD();
  const stats = [
    [t('stats.kills'), kills],
    [t('stats.sector'), `${levelIndex + 1}/${TOTAL_SECTORS}`],
    [t('stats.time'), fmtTime(gameTime)],
  ];
  if (levelIndex < LEVELS.length - 1) {
    setState('levelclear');
    Sound.sectorClear();
    showScreen('clear', t('screen.clear.kicker', { id: currentLevel.id }), t('screen.clear.title'), levelClear(currentLevel), stats, t('btn.nextSector'));
  } else {
    setState('victory');
    Sound.win();
    showScreen('victory', t('screen.victory.kicker'), t('screen.victory.title'), t('screen.victory.text'), stats, null);
  }
}

/* ---------------------------------------------------------
   Realtà aumentata
   --------------------------------------------------------- */
function openAR() {
  Sound.init();
  Sound.ui();
  if (ar) ar.open();
}

ar = initAR({
  onOpen() {
    if (state === 'playing') togglePause(true);
  },
  onPlay() {
    if (state === 'intro') startGame();
    else if (state === 'paused') togglePause(true);
    else if (state === 'levelclear') nextLevel();
    else if (state === 'dead' || state === 'victory') restartRun();
  },
});

/* ---------------------------------------------------------
   Input
   --------------------------------------------------------- */
const keys = {};
const tc = {};

function isDown(code) {
  return !!(keys[code] || tc[code]);
}

function lerpAngle(a, b, t) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}

function beginAttack() {
  if (state !== 'playing') return;
  if (attacking) { attackQueued = true; return; }
  if (attackCooldown > 0) { attackBuffer = Math.max(attackBuffer, attackCooldown + 0.16); return; }
  attacking = true; attackT = 0; attackQueued = false; attackBuffer = 0;
  swingDir *= -1;
  hitSet = new Set();
  hero.slashArc.visible = true;
  hero.slashMat.opacity = 0;
  Sound.swing();
}

function beginDash() {
  if (state !== 'playing' || dashCooldown > 0 || dashT > 0) return;
  let ix = (isDown('KeyD') || isDown('ArrowRight') ? 1 : 0) - (isDown('KeyA') || isDown('ArrowLeft') ? 1 : 0);
  let iz = (isDown('KeyS') || isDown('ArrowDown') ? 1 : 0) - (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0);
  if (ix || iz) {
    const l = Math.hypot(ix, iz);
    ix /= l; iz /= l;
    dashDir.set(ix, 0, iz);
  } else {
    dashDir.set(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  }
  dashT = DASH_TIME; dashCooldown = DASH_COOLDOWN;
  invuln = Math.max(invuln, 0.32);
  Sound.dash();
  spawnBurst(player.position.clone().setY(0.9), 0x8fe6f5, 8, 2.4);
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (ar && ar.isOpen()) return;
  if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && e.target && e.target.tagName === 'BUTTON') return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (state === 'splash') {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      Sound.init();
      Sound.ui();
      openLangScreen();
    }
    return;
  }
  if (state === 'lang') return;
  keys[e.code] = true;
  if (e.repeat) return;

  if (state === 'intro') { startGame(); return; }

  switch (e.code) {
    case 'KeyE': case 'KeyJ': beginAttack(); break;
    case 'Space': beginDash(); break;
    case 'KeyP': case 'Escape': togglePause(); break;
    case 'KeyR': if (state !== 'intro') restartRun(); break;
    case 'KeyM': {
      Sound.init();
      const m = Sound.toggleMute();
      if (state === 'playing') showToast(m ? t('toast.audioOff') : t('toast.audioOn'), 1.2);
      break;
    }
    case 'Enter': case 'NumpadEnter':
      if (state === 'levelclear') nextLevel();
      else if (state === 'dead' || state === 'victory') restartRun();
      else if (state === 'paused') togglePause();
      break;
    default: break;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  slashHeld = false;
});

let mouseX = 0, mouseY = 0;
window.addEventListener('mousemove', (e) => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 1.4;
  mouseY = (e.clientY / window.innerHeight - 0.5) * 0.9;
});
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  if (state === 'playing' && !(ar && ar.isOpen())) togglePause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing' && !(ar && ar.isOpen())) togglePause();
});

/* ---------------------------------------------------------
   Pulsanti
   --------------------------------------------------------- */
if (dom.splash) {
  dom.splash.addEventListener('click', (e) => {
    e.stopPropagation();
    Sound.init();
    Sound.ui();
    openLangScreen();
  });
}
if (dom.langScreen) {
  dom.langScreen.querySelectorAll('button[data-lang]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.init();
      Sound.ui();
      chooseLanguage(btn.dataset.lang, { enterGame: true });
    });
  });
}
if (dom.introLang) {
  dom.introLang.querySelectorAll('button[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.init();
      Sound.ui();
      chooseLanguage(btn.dataset.setLang);
    });
  });
}
dom.startBtn.addEventListener('click', (e) => { e.stopPropagation(); Sound.init(); startGame(); });
dom.arBtn.addEventListener('click', (e) => { e.stopPropagation(); openAR(); });
dom.arHudBtn.addEventListener('click', (e) => { e.stopPropagation(); openAR(); });
dom.screenArBtn.addEventListener('click', (e) => { e.stopPropagation(); openAR(); });
dom.resumeBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state === 'paused') togglePause();
  else if (state === 'levelclear') nextLevel();
});
dom.restartBtn.addEventListener('click', (e) => { e.stopPropagation(); restartRun(); });
dom.intro.addEventListener('click', (e) => {
  if (state !== 'intro' || (ar && ar.isOpen())) return;
  if (e.target.closest && e.target.closest('button')) return;
  startGame();
});
dom.screenEl.addEventListener('click', (e) => {
  if (ar && ar.isOpen()) return;
  if (e.target.closest && e.target.closest('button')) return;
  if (state === 'paused') togglePause();
  else if (state === 'levelclear') nextLevel();
  else if (state === 'dead' || state === 'victory') restartRun();
});

// Touch
const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && 'ontouchstart' in window);
if (coarse) document.body.classList.add('touch-mode');
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') document.body.classList.add('touch-mode');
}, { passive: true });
for (const [id, code] of [['tn', 'KeyW'], ['ts', 'KeyS'], ['tw', 'KeyA'], ['te', 'KeyD']]) {
  const el = $(id);
  if (!el) continue;
  const down = (ev) => { ev.preventDefault(); tc[code] = true; try { el.setPointerCapture(ev.pointerId); } catch (err) {} };
  const up = (ev) => { ev.preventDefault(); tc[code] = false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}
const slashBtn = $('slash-btn'), dashBtn = $('dash-btn');
if (slashBtn) {
  const releaseSlash = () => { slashHeld = false; };
  slashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); slashHeld = true; try { slashBtn.setPointerCapture(e.pointerId); } catch (err) {} beginAttack(); });
  slashBtn.addEventListener('pointerup', releaseSlash);
  slashBtn.addEventListener('pointercancel', releaseSlash);
  slashBtn.addEventListener('lostpointercapture', releaseSlash);
}
if (dashBtn) dashBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.init(); beginDash(); });

/* ---------------------------------------------------------
   Combattimento
   --------------------------------------------------------- */
function spawnSoul(pos, count) {
  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    const orb = new THREE.Mesh(soulOrbGeo, soulOrbMat);
    const sm = new THREE.SpriteMaterial({
      map: glowTexture(0xffb04a), color: 0xffffff, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8,
    });
    const glow = new THREE.Sprite(sm);
    glow.scale.setScalar(1.7);
    group.add(orb, glow);
    group.position.set(pos.x + rand(-0.8, 0.8), 0.85, pos.z + rand(-0.8, 0.8));
    group.position.x = clamp(group.position.x, BOUNDS.xMin, BOUNDS.xMax);
    group.position.z = clamp(group.position.z, BOUNDS.zMin + 0.5, BOUNDS.zMax - 0.5);
    scene.add(group);
    pickups.push({ group, orb, age: 0, phase: rand(0, TAU), vx: rand(-1.8, 1.8), vz: rand(-1.8, 1.8) });
  }
}

function healPlayer(amount) {
  const before = hp;
  hp = Math.min(100, hp + amount);
  updateHUD();
  if (hp > before) showToast(t('toast.integrity', { n: Math.round(hp - before) }), 1.2);
  else showToast(t('toast.soulAbsorbed'), 1.0);
  Sound.pickup();
  spawnBurst(player.position.clone().setY(1.6), 0xffc56b, 7, 2.4);
}

/* ---------------------------------------------------------
   Corazza — pickup lungo il percorso, 10 colpi assorbiti
   --------------------------------------------------------- */
function spawnArmorPickup() {
  if (armorPickup) {
    scene.remove(armorPickup.group);
    armorPickup = null;
  }
  armorPickup = createArmorPickup();
  const side = levelIndex % 2 === 0 ? -1 : 1;
  const ax = side * (16 + ((levelIndex * 9) % 28));
  const az = 0.4 + ((levelIndex + 1) % 3) * 1.55;
  armorPickup.group.position.set(ax, 1.55, az);
  scene.add(armorPickup.group);
}

function equipArmor() {
  armorCharges = ARMOR_CHARGES;
  armorFlash = 1;
  hero.armorShell.visible = true;
  spawnBurst(player.position.clone().setY(1.7), 0x8fe8f5, 18, 3.6);
  spawnRingWave(player.position.x, player.position.z, 2.6, 0x7fe6ff);
  Sound.armor();
  showToast(t('toast.armorEquipped', { n: ARMOR_CHARGES }), 1.8);
  updateHUD();
}

function updateArmorPickup(dt, time) {
  if (!armorPickup) return;
  const p = armorPickup.group;
  p.position.y = 1.5 + Math.sin(time * 2.2) * 0.16;
  armorPickup.inner.rotation.y += dt * 1.15;
  armorPickup.ring.rotation.z += dt * 0.65;
  armorPickup.ring2.rotation.z -= dt * 0.95;
  const pulse = 0.72 + Math.sin(time * 3.4) * 0.14;
  armorPickup.glowMat.opacity = 0.55 + Math.sin(time * 3.4) * 0.16;
  armorPickup.glow.scale.setScalar(3.0 + Math.sin(time * 3.4) * 0.35);
  armorPickup.ringMat.opacity = 0.5 + pulse * 0.2;
  armorPickup.ring2Mat.opacity = 0.26 + pulse * 0.14;
  const dx = player.position.x - p.position.x;
  const dz = player.position.z - p.position.z;
  if (state === 'playing' && Math.hypot(dx, dz) < 1.55) {
    scene.remove(p);
    armorPickup = null;
    equipArmor();
  }
}

/* ---------------------------------------------------------
   Pillole — sulla strada, ripristinano l'integrità al 100%
   --------------------------------------------------------- */
function spawnPillPickups(count) {
  for (const pill of pillPickups) scene.remove(pill.group);
  pillPickups.length = 0;
  const n = clamp(Math.round(count), 0, PILL_SPOTS.length);
  for (let i = 0; i < n; i++) {
    const [bx, bz] = PILL_SPOTS[i];
    const shiftX = ((levelIndex * 3 + i * 5) % 7 - 3) * 0.8;
    const shiftZ = i === 0 ? ((levelIndex % 3) - 1) * 0.45 : 0;
    const pill = createPillPickup();
    pill.group.position.set(
      clamp(bx + shiftX, BOUNDS.xMin + 3, BOUNDS.xMax - 3),
      1.45,
      clamp(bz + shiftZ, BOUNDS.zMin + 1.4, BOUNDS.zMax - 1.4),
    );
    pill.phase = levelIndex * 0.9 + i * 2.1;
    scene.add(pill.group);
    pillPickups.push(pill);
  }
}

function collectPill(index) {
  const pill = pillPickups[index];
  if (!pill) return false;
  scene.remove(pill.group);
  pillPickups.splice(index, 1);
  hp = 100;
  updateHUD();
  showToast(t('toast.pillFull'), 1.6);
  Sound.pickup();
  spawnBurst(player.position.clone().setY(1.6), 0x8dffbe, 16, 3.4);
  spawnRingWave(player.position.x, player.position.z, 2.4, 0x8dffbe);
  return true;
}

function updatePills(dt, time) {
  for (let i = pillPickups.length - 1; i >= 0; i--) {
    const pill = pillPickups[i];
    const p = pill.group;
    p.position.y = 1.45 + Math.sin(time * 2.5 + pill.phase) * 0.15;
    pill.inner.rotation.y += dt * 1.4;
    pill.ring.rotation.z += dt * 0.75;
    pill.ring2.rotation.z -= dt * 1.05;
    const pulse = 0.72 + Math.sin(time * 3.8 + pill.phase) * 0.16;
    pill.glowMat.opacity = 0.5 + Math.sin(time * 3.8 + pill.phase) * 0.16;
    pill.glow.scale.setScalar(2.6 + Math.sin(time * 3.8 + pill.phase) * 0.3);
    pill.ringMat.opacity = 0.48 + pulse * 0.2;
    pill.ring2Mat.opacity = 0.24 + pulse * 0.14;
    if (state !== 'playing') continue;
    const dx = player.position.x - p.position.x;
    const dz = player.position.z - p.position.z;
    if (Math.hypot(dx, dz) < 1.5) collectPill(i);
  }
}

function smashWallsFrom(x, z, radius) {
  const n = world.breakWallsNear(x, z, radius);
  if (n > 0) {
    wallsSmashed += n;
    shake = Math.max(shake, 0.72);
    spawnBurst(new THREE.Vector3(x, 2.2, z), 0xcfc6b8, 22, 6.4);
    Sound.rubble();
    showToast(t('toast.wallSmashed'), 1.25);
  }
  return n;
}

function updateArmorFx(time) {
  if (armorCharges > 0) {
    hero.armorShell.visible = true;
    const f = clamp(armorFlash, 0, 1);
    hero.armorFieldMat.opacity = 0.11 + Math.sin(time * 4.2) * 0.035 + f * 0.36;
    hero.armorShieldMat.emissiveIntensity = 0.72 + Math.sin(time * 3.1) * 0.12 + f * 2.2;
    hero.armorTrimMat.emissiveIntensity = 0.5 + f * 1.8;
    hero.armorGlowRing.material.opacity = 0.22 + Math.sin(time * 4.2) * 0.07 + f * 0.62;
    hero.armorShell.scale.setScalar(1 + f * 0.06);
  } else {
    hero.armorShell.visible = false;
    armorFlash = 0;
  }
}

function killEnemy(e, nx, nz, crit) {
  e.dead = true;
  e.deathT = 0;
  e.hp = 0;
  e.ring.visible = false;
  e.aggro = false;
  e.knock.set(nx * 2.2, 0, nz * 2.2);
  const center = e.root.position.clone().setY(1.45 * e.type.scale);
  spawnBurst(center, e.type.eye, crit ? 22 : 16, e.isBoss ? 9 : 6.5);
  spawnBurst(center, 0xffd27a, 8, 4.2);
  spawnSoul(e.root.position, e.isBoss ? 5 : e.isGiant ? 4 : (e.type.scale > 1.25 ? 2 : 1));
  kills++;
  levelKills++;
  remaining = Math.max(0, remaining - 1);
  shake = Math.max(shake, e.isBoss ? 0.8 : e.isGiant ? 0.62 : 0.3);
  Sound.death();
  if (e.isBoss) {
    Sound.roar();
    showToast(t('toast.bossDown', { boss: enemyName(e.type).toUpperCase() }), 2.2);
  } else if (e.isGiant) {
    Sound.roar();
    showToast(t('toast.giantDown', { name: enemyName(e.type).toUpperCase() }), 1.8);
  } else {
    showToast(t('toast.enemyDissolved', { name: enemyName(e.type).toUpperCase() }), 1.3);
  }
  updateHUD();
  if (e.isBoss) updateBossBar();
  if (remaining === 0) victoryTimer = 1.15;
}

function hitEnemy(e, nx, nz) {
  const crit = Math.random() < 0.16;
  const dmg = crit ? Math.round(rand(58, 68)) : Math.round(rand(34, 42));
  e.hp -= dmg;
  e.aggro = true;
  e.hb.visible = true;
  e.hitFlash = 0.16;
  e.stun = Math.max(e.stun, crit ? 0.26 : 0.16);
  const kb = (crit ? 5.8 : 3.6) / (e.type.scale * e.type.scale) * (e.isBoss ? 0.35 : 1);
  e.knock.x += nx * kb;
  e.knock.z += nz * kb;
  const hitPos = e.root.position.clone()
    .addScaledVector(new THREE.Vector3(nx, 0, nz), 0.5 * e.type.scale)
    .setY(1.55 * e.type.scale + 0.15);
  spawnBurst(hitPos, crit ? 0xffe3a1 : e.type.eye, crit ? 15 : 9, crit ? 6.2 : 4.8);
  shake = Math.max(shake, crit ? 0.34 : 0.2);
  if (crit) showToast(t('toast.crit'), 0.7);
  Sound.hit(crit);
  if (e.isBoss) updateBossBar();
  if (e.hp <= 0) killEnemy(e, nx, nz, crit);
}

function trySwordHit() {
  const yaw = player.rotation.y;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const e of enemies) {
    if (e.dead || e.removed || hitSet.has(e)) continue;
    const dx = e.root.position.x - player.position.x;
    const dz = e.root.position.z - player.position.z;
    const d = Math.hypot(dx, dz) || 0.001;
    const dot = (dx * fx + dz * fz) / d;
    const reach = 2.75 + e.type.scale * 0.5;
    if (d < reach && (dot > 0.0 || d < 1.45)) {
      hitSet.add(e);
      hitEnemy(e, dx / d, dz / d);
    }
  }
}

function damagePlayer(amount, sourcePos) {
  if (state !== 'playing' || invuln > 0) return;
  const dx = player.position.x - sourcePos.x, dz = player.position.z - sourcePos.z;
  const d = Math.hypot(dx, dz) || 1;
  const knock = armorCharges > 0 ? 0.4 : 0.75;

  // La corazza assorbe completamente il colpo e perde una carica.
  if (armorCharges > 0) {
    armorCharges -= 1;
    armorFlash = 1;
    invuln = 0.55;
    shake = Math.max(shake, 0.3);
    player.position.x += (dx / d) * knock;
    player.position.z += (dz / d) * knock;
    player.position.x = clamp(player.position.x, BOUNDS.xMin, BOUNDS.xMax);
    player.position.z = clamp(player.position.z, BOUNDS.zMin, BOUNDS.zMax);
    spawnBurst(player.position.clone().setY(1.75), 0x8fe8f5, 10, 4.2);
    if (armorCharges === 0) {
      hero.armorShell.visible = false;
      spawnBurst(player.position.clone().setY(1.6), 0xbff4ff, 24, 5.6);
      spawnRingWave(player.position.x, player.position.z, 3.4, 0x7fe6ff);
      Sound.armorBreak();
      showToast(t('toast.armorBroken'), 1.7);
      shake = Math.max(shake, 0.55);
    } else {
      Sound.armorHit();
      showToast(t('toast.armorHit', { n: armorCharges }), 1.0);
    }
    updateHUD();
    return;
  }

  const dmg = Math.round(amount * rand(0.9, 1.1));
  hp = Math.max(0, hp - dmg);
  invuln = 0.55;
  hurtFlash = 1;
  shake = Math.max(shake, 0.46);
  Sound.hurt();
  player.position.x += (dx / d) * knock;
  player.position.z += (dz / d) * knock;
  player.position.x = clamp(player.position.x, BOUNDS.xMin, BOUNDS.xMax);
  player.position.z = clamp(player.position.z, BOUNDS.zMin, BOUNDS.zMax);
  spawnBurst(player.position.clone().setY(1.7), 0xff4b35, 6, 3.4);
  updateHUD();
  if (hp <= 0) triggerDefeat();
}

function spawnRingWave(x, z, maxR, colorHex) {
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1.0, 56), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.06, z);
  scene.add(mesh);
  waves.push({ mesh, mat, age: 0, life: 0.55, maxR });
}

function updateWaves(dt) {
  for (let i = waves.length - 1; i >= 0; i--) {
    const w = waves[i];
    w.age += dt;
    const k = clamp(w.age / w.life, 0, 1);
    const ease = 1 - Math.pow(1 - k, 2.2);
    w.mesh.scale.setScalar(0.6 + ease * w.maxR);
    w.mat.opacity = 0.85 * (1 - k);
    if (k >= 1) {
      scene.remove(w.mesh);
      w.mesh.geometry.dispose();
      w.mat.dispose();
      waves.splice(i, 1);
    }
  }
}

/* ---------------------------------------------------------
   Aggiornamento giocatore
   --------------------------------------------------------- */
const camDesiredLook = new THREE.Vector3();

function updatePlayer(dt, time) {
  attackCooldown = Math.max(0, attackCooldown - dt);
  dashCooldown = Math.max(0, dashCooldown - dt);
  invuln = Math.max(0, invuln - dt);

  // buffering del fendente: evita di perdere i colpi premuti durante il recupero
  if (attackBuffer > 0) {
    attackBuffer -= dt;
    if (attackCooldown <= 0 && !attacking) { attackBuffer = 0; beginAttack(); }
  }
  if (!attacking && attackCooldown <= 0 && (keys.KeyE || keys.KeyJ || slashHeld)) beginAttack();

  let ix = (isDown('KeyD') || isDown('ArrowRight') ? 1 : 0) - (isDown('KeyA') || isDown('ArrowLeft') ? 1 : 0);
  let iz = (isDown('KeyS') || isDown('ArrowDown') ? 1 : 0) - (isDown('KeyW') || isDown('ArrowUp') ? 1 : 0);
  const moving = ix !== 0 || iz !== 0;
  if (moving) { const l = Math.hypot(ix, iz); ix /= l; iz /= l; }

  // movimento / scatto
  if (dashT > 0) {
    dashT -= dt;
    player.position.x += dashDir.x * 19 * dt;
    player.position.z += dashDir.z * 19 * dt;
  } else if (moving) {
    const sprint = (keys.ShiftLeft || keys.ShiftRight) ? 1.28 : 1;
    player.position.x += ix * PLAYER_SPEED * sprint * dt;
    player.position.z += iz * PLAYER_SPEED * sprint * dt;
  }
  player.position.x = clamp(player.position.x, BOUNDS.xMin, BOUNDS.xMax);
  player.position.z = clamp(player.position.z, BOUNDS.zMin, BOUNDS.zMax);

  // orientamento
  if (dashT > 0) {
    player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(dashDir.x, dashDir.z), 1 - Math.exp(-dt * 18));
  } else if (moving) {
    player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(ix, iz), 1 - Math.exp(-dt * 13));
  }

  const R = hero.rest;
  const inCombat = state === 'playing';

  if (attacking && inCombat) {
    attackT += dt;
    const k = clamp(attackT / ATTACK_DURATION, 0, 1);
    const s = Math.sin(k * Math.PI);
    const e = s * s * (3 - 2 * s);
    const d = swingDir;

    // fendente: estrazione, arco ampio, rientro
    hero.sword.position.set(
      R.swordPos.x - 0.08 * e - 0.24 * e * d,
      R.swordPos.y + 0.72 * e,
      R.swordPos.z + 0.38 * e
    );
    hero.sword.rotation.set(
      R.swordRot.x + 1.95 * e,
      R.swordRot.y - 0.35 * e * d,
      R.swordRot.z - 1.25 * e * d
    );
    hero.rig.rotation.y = 0.46 * e * d;
    hero.rig.rotation.x = 0.1 * e;
    hero.armR.rotation.x = -1.5 * e;
    hero.armR.rotation.z = R.armRZ - 0.36 * e * d;
    hero.armL.rotation.x = 0.55 * e;
    hero.armL.rotation.z = R.armLZ - 0.1 * e;
    hero.legL.rotation.x = -0.16 * e;
    hero.legR.rotation.x = 0.22 * e;

    hero.slashArc.visible = true;
    hero.slashMat.opacity = Math.min(1, s * 1.35) * 0.82;
    hero.slashArc.scale.setScalar(0.92 + s * 0.16);

    if (k > 0.18 && k < 0.68) trySwordHit();
    if (k >= 1) {
      hero.slashArc.visible = false;
      hero.slashMat.opacity = 0;
      clearAttackPose();
      attackCooldown = ATTACK_COOLDOWN;
      if (attackQueued) { attackQueued = false; attackBuffer = ATTACK_COOLDOWN + 0.16; }
    }
  } else {
    hero.slashArc.visible = false;
    hero.slashMat.opacity = 0;

    // camminata / respiro
    const targetAmt = dashT > 0 ? 1.6 : (moving ? 1 : 0);
    moveAmt += (targetAmt - moveAmt) * (1 - Math.exp(-dt * 10));
    const sp = PLAYER_SPEED * (dashT > 0 ? 2.2 : 1);
    walkPhase += dt * sp * 1.75 * Math.min(1.4, moveAmt);
    const sw = Math.sin(walkPhase) * 0.7 * Math.min(1, moveAmt);
    hero.legL.rotation.x = sw;
    hero.legR.rotation.x = -sw;
    hero.armL.rotation.x = -sw * 0.65;
    hero.armL.rotation.z = R.armLZ;
    hero.armR.rotation.x = sw * 0.35;
    hero.armR.rotation.z = R.armRZ;
    hero.rig.position.y = Math.abs(Math.sin(walkPhase)) * 0.065 * Math.min(1, moveAmt) + Math.sin(time * 2.1) * 0.015;
    hero.rig.rotation.x = dashT > 0 ? 0.34 : Math.min(0.12, moveAmt * 0.07);
    hero.rig.rotation.z = 0;
    hero.rig.rotation.y = 0;
    hero.sword.position.set(
      R.swordPos.x + Math.sin(time * 1.3) * 0.01,
      R.swordPos.y + Math.sin(time * 2.1) * 0.02,
      R.swordPos.z
    );
    hero.sword.rotation.set(
      R.swordRot.x + (dashT > 0 ? -0.45 : 0),
      R.swordRot.y,
      R.swordRot.z + Math.sin(time * 1.4) * 0.035
    );
  }

  // sguardo verso il puntatore (sottile, non influenza il combattimento)
  const targetHeadYaw = clamp(mouseX * 0.42, -0.34, 0.34);
  hero.head.rotation.y += (targetHeadYaw - hero.head.rotation.y) * (1 - Math.exp(-dt * 4));

  // mantello, aura, nucleo, lama
  hero.capePivot.rotation.x = 0.1 + Math.min(0.42, moveAmt * 0.26) + Math.sin(time * 2.4 + walkPhase * 0.5) * 0.045;
  const pulse = 0.94 + Math.sin(time * 3.2) * 0.07 + (dashT > 0 ? 0.32 : 0);
  hero.auraRing.scale.setScalar(pulse);
  hero.auraMat.opacity = 0.36 + Math.sin(time * 3.2) * 0.1;
  hero.chestCore.scale.setScalar(1 + Math.sin(time * 4.5) * 0.12);
  hero.chestGlow.material.opacity = 0.3 + Math.sin(time * 4.5) * 0.08;
  hero.swordGlow.material.opacity = 0.22 + Math.sin(time * 5) * 0.06 + (attacking ? 0.36 : 0);
  hero.bladeEdgeMat.opacity = 0.65 + Math.sin(time * 5.5) * 0.08 + (attacking ? 0.35 : 0);
}

/* ---------------------------------------------------------
   Aggiornamento nemici
   --------------------------------------------------------- */
function updateEnemies(dt, time) {
  const px = player.position.x, pz = player.position.z;
  for (const e of enemies) {
    const m = e.model;
    if (e.dead) {
      if (e.removed) continue;
      e.deathT += dt;
      const k = clamp(e.deathT / 0.62, 0, 1);
      e.root.position.x += e.knock.x * dt;
      e.root.position.z += e.knock.z * dt;
      e.knock.multiplyScalar(Math.exp(-dt * 8));
      m.rig.rotation.x = k * 1.3;
      m.rig.position.y = -k * 1.45 * e.type.scale;
      m.rig.scale.setScalar(e.type.scale * (1 - k * 0.4));
      if (e.hb) { scene.remove(e.hb); e.hb = null; }
      if (k >= 1) { scene.remove(e.root); e.removed = true; }
      continue;
    }

    const dx = px - e.root.position.x, dz = pz - e.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist, nz = dz / dist;

    if (!e.aggro && state === 'playing' && dist < (e.isBoss ? 30 : e.isGiant ? 22 : 16.5)) {
      e.aggro = true;
      e.hb.visible = true;
      e.cooldown = Math.min(e.cooldown, 0.45);
      if (e.isBoss) {
        Sound.roar();
        shake = Math.max(shake, 0.45);
        showToast(t('toast.bossAwake', { boss: enemyName(e.type).toUpperCase() }), 1.8);
      } else if (e.isGiant && !giantAlerted) {
        giantAlerted = true;
        Sound.roar();
        shake = Math.max(shake, 0.32);
        showToast(t('toast.giantAwake', { name: enemyName(e.type).toUpperCase() }), 1.8);
      }
    }

    // boss: fase di furia sotto il 50% di integrità
    if (e.isBoss && !e.enraged && e.hp < e.maxHp * 0.5) {
      e.enraged = true;
      e.speed *= 1.22;
      e.slamCd = Math.min(e.slamCd, 1.1);
      e.cooldown = Math.min(e.cooldown, 0.4);
      spawnBurst(e.root.position.clone().setY(1.8 * e.type.scale), 0xff3b1c, 26, 7.5);
      spawnRingWave(e.root.position.x, e.root.position.z, 6.5, 0xff4a24);
      Sound.roar();
      shake = Math.max(shake, 0.7);
      showToast(t('toast.bossEnraged', { boss: enemyName(e.type).toUpperCase() }), 1.9);
    }

    // lampeggio colpo subito
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      m.bodyMat.emissiveIntensity = 1.6 + e.hitFlash * 15;
      m.eyeMat.color.setHex(0xffffff);
      m.rig.rotation.z = Math.sin(time * 72) * 0.085;
    } else {
      m.bodyMat.emissiveIntensity = (e.enraged ? 0.42 : 0.12) + Math.sin(time * 2 + e.phase) * 0.05;
      m.eyeMat.color.setHex(e.enraged ? 0xffd0a0 : e.type.eye);
      m.rig.rotation.z = 0;
    }
    m.coreE.scale.setScalar((e.enraged ? 1.35 : 1) + Math.sin(time * 5 + e.phase) * 0.15);
    m.coreGlow.material.opacity = (e.enraged ? 0.55 : 0.32) + Math.sin(time * 4 + e.phase) * 0.08;

    // rinculo
    if (e.knock.lengthSq() > 0.0004) {
      e.root.position.x += e.knock.x * dt;
      e.root.position.z += e.knock.z * dt;
      e.knock.multiplyScalar(Math.exp(-dt * 8.5));
    }

    if (e.cooldown > 0) e.cooldown -= dt;
    if (e.slamCd > 0) e.slamCd -= dt;

    if (e.slamWindup > 0) {
      // schianto del boss: cerchio a terra, poi onda d'urto
      e.slamWindup -= dt;
      const p = clamp(1 - e.slamWindup / e.slamWindupMax, 0, 1);
      e.ring.visible = true;
      const targetScale = (e.slamRadius / 1.035) * (0.35 + p * 0.65);
      e.ring.scale.setScalar(targetScale);
      e.ringMat.opacity = 0.28 + p * 0.62;
      m.rig.rotation.x = -0.34 * p;
      m.rig.position.y = p * 0.12;
      m.armL.rotation.x = -p * 2.5; m.armR.rotation.x = -p * 2.5;
      m.armL.rotation.z = -0.14 - p * 0.45; m.armR.rotation.z = 0.14 + p * 0.45;
      m.legL.rotation.x = 0; m.legR.rotation.x = 0;
      if (Math.random() < dt * 18) {
        spawnBurst(e.root.position.clone().setY(1.8 * e.type.scale), e.type.eye, 1, 1.8);
      }
      if (e.slamWindup <= 0) {
        e.ring.visible = false;
        e.rigSlamKick = 0.28;
        Sound.slam();
        shake = Math.max(shake, 0.78);
        spawnRingWave(e.root.position.x, e.root.position.z, e.slamRadius, e.enraged ? 0xff4a24 : e.type.eye);
        spawnBurst(e.root.position.clone().setY(0.3), 0xff8a4a, 20, 7);
        if (Math.hypot(px - e.root.position.x, pz - e.root.position.z) < e.slamRadius + 0.25) {
          damagePlayer(e.dmg * (e.isGiant ? 1.1 : 1.2), e.root.position);
        }
        if (e.isGiant) {
          // i colossi abbattono i muri degli edifici con lo schianto
          smashWallsFrom(e.root.position.x, e.root.position.z, e.slamRadius + 4.2);
        }
        e.cooldown = Math.max(e.cooldown, 0.65);
      }
    } else if (e.stun > 0) {
      e.stun -= dt;
      e.ring.visible = false;
      m.rig.rotation.x = -0.14;
      m.rig.position.y = 0;
    } else if (e.windup > 0) {
      // fendente singolo, telegrafato dall'anello
      e.windup -= dt;
      const p = clamp(1 - e.windup / e.windupMax, 0, 1);
      e.root.rotation.y = lerpAngle(e.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      e.ring.visible = true;
      e.ring.scale.setScalar(0.72 + p * 0.5);
      e.ringMat.opacity = 0.3 + p * 0.65;
      m.rig.rotation.x = -p * 0.32;
      m.rig.position.y = 0.04 + p * 0.06;
      m.armL.rotation.x = -p * 1.95; m.armR.rotation.x = -p * 1.95;
      m.armL.rotation.z = -0.14 - p * 0.25; m.armR.rotation.z = 0.14 + p * 0.25;
      m.legL.rotation.x = 0; m.legR.rotation.x = 0;
      if (p < 0.25 && Math.random() < dt * 14) {
        spawnBurst(e.root.position.clone().setY(1.6 * e.type.scale), e.type.eye, 1, 1.6);
      }
      if (e.windup <= 0) {
        e.ring.visible = false;
        m.rig.rotation.x = 0.32;
        m.rig.position.y = 0;
        e.cooldown = rand(1.08, 1.5) * (e.enraged ? 0.74 : 1) * (e.isGiant ? 1.18 : 1);
        e.lunge = e.isGiant ? 0.16 : 0.22;
        if (dist < (e.isGiant ? 2.9 : 2.15) + e.type.scale * 0.4) damagePlayer(e.dmg, e.root.position);
        if (e.isGiant) smashWallsFrom(e.root.position.x, e.root.position.z, 5.0 + e.type.scale * 2.0);
        m.armL.rotation.x = 0.6; m.armR.rotation.x = 0.6;
      }
    } else if (e.aggro && state === 'playing') {
      e.root.rotation.y = lerpAngle(e.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * (e.isBoss ? 5.5 : e.isGiant ? 4.4 : 7)));
      const stopDist = (e.isGiant ? 2.1 : 1.55) + e.type.scale * (e.isGiant ? 0.55 : 0.42);
      const wantSlam = (e.isBoss || e.isGiant) && e.slamCd <= 0 && dist < (e.isGiant ? 11 + e.type.scale : 13.5);

      if (wantSlam) {
        e.slamWindupMax = e.slamWindup = (e.enraged ? 0.74 : e.isGiant ? 0.88 : 0.96);
        e.slamCd = e.enraged ? 4.0 : e.isGiant ? rand(4.6, 6.2) : 5.8;
        e.ring.visible = true;
        e.ring.scale.setScalar(0.35 * e.slamRadius / 1.035);
        e.ringMat.opacity = 0.3;
        Sound.growl();
        e.rigSlamKick = 0;
      } else if (dist < stopDist) {
        if (e.cooldown <= 0) {
          e.windupMax = e.windup = e.type.windup * (e.enraged ? 0.76 : 1) * rand(0.9, 1.12);
          e.ring.visible = true; e.ring.scale.setScalar(0.72); e.ringMat.opacity = 0.3;
          Sound.growl();
        }
        m.rig.position.y = Math.sin(time * 3 + e.phase) * 0.03;
        m.rig.rotation.x = 0.16;
        m.legL.rotation.x = 0; m.legR.rotation.x = 0;
        m.armL.rotation.x = -0.25 + Math.sin(time * 2.4 + e.phase) * 0.1;
        m.armR.rotation.x = -0.25 - Math.sin(time * 2.4 + e.phase) * 0.1;
        m.armL.rotation.z = -0.14; m.armR.rotation.z = 0.14;
      } else {
        // inseguimento + separazione dai compagni
        let vx = nx * e.speed, vz = nz * e.speed;
        for (const o of enemies) {
          if (o === e || o.dead) continue;
          const sx = e.root.position.x - o.root.position.x, sz = e.root.position.z - o.root.position.z;
          const sd = Math.hypot(sx, sz);
          const minD = (e.type.scale + o.type.scale) * 0.62;
          if (sd < minD && sd > 0.001) {
            vx += (sx / sd) * (minD - sd) * 7;
            vz += (sz / sd) * (minD - sd) * 7;
          }
        }
        if (dist < stopDist + 0.4) { vx *= 0.2; vz *= 0.2; }
        e.root.position.x += vx * dt;
        e.root.position.z += vz * dt;
        e.walkPhase += dt * e.speed * 2.7;
        const sw = Math.sin(e.walkPhase);
        m.legL.rotation.x = sw * 0.68; m.legR.rotation.x = -sw * 0.68;
        m.armL.rotation.x = -sw * 0.55 - 0.25; m.armR.rotation.x = sw * 0.55 - 0.25;
        m.armL.rotation.z = -0.14; m.armR.rotation.z = 0.14;
        m.rig.position.y = Math.abs(Math.sin(e.walkPhase)) * 0.08 * e.type.scale;
        m.rig.rotation.x = 0.14 * (e.enraged ? 1.35 : 1);
      }
    } else {
      // inattivo: oscilla attorno al punto di partenza
      const hx = e.home.x + Math.sin(time * 0.35 + e.phase) * 0.9;
      const hz = e.home.z + Math.cos(time * 0.28 + e.phase) * 0.5;
      e.root.position.x += (hx - e.root.position.x) * (1 - Math.exp(-dt * 0.6));
      e.root.position.z += (hz - e.root.position.z) * (1 - Math.exp(-dt * 0.6));
      e.root.rotation.y = e.homeYaw + Math.sin(time * 0.4 + e.phase) * 0.4;
      m.rig.position.y = Math.sin(time * 1.5 + e.phase) * 0.035;
      m.rig.rotation.x = 0.08;
      m.armL.rotation.x = -0.2 + Math.sin(time * 1.2 + e.phase) * 0.08;
      m.armR.rotation.x = -0.2 - Math.sin(time * 1.2 + e.phase) * 0.08;
      m.armL.rotation.z = -0.14; m.armR.rotation.z = 0.14;
      m.legL.rotation.x = 0; m.legR.rotation.x = 0;
    }

    // scatto in avanti dopo il fendente
    if (e.lunge > 0) {
      e.lunge -= dt;
      e.root.position.x += nx * 3.0 * dt;
      e.root.position.z += nz * 3.0 * dt;
    }
    if (e.rigSlamKick > 0) {
      e.rigSlamKick -= dt;
      const kk = clamp(e.rigSlamKick / 0.28, 0, 1);
      m.rig.rotation.x = 0.44 * kk;
      m.rig.position.y = 0;
      m.armL.rotation.x = 0.8 * kk; m.armR.rotation.x = 0.8 * kk;
    }

    // confini del settore (i colossi possono avvicinarsi ai muri degli edifici)
    const zMin = e.isGiant ? -13.2 : BOUNDS.zMin;
    const zMax = e.isGiant ? 11.4 : BOUNDS.zMax;
    e.root.position.x = clamp(e.root.position.x, BOUNDS.xMin, BOUNDS.xMax);
    e.root.position.z = clamp(e.root.position.z, zMin, zMax);

    // barra vita
    if (e.hb) {
      e.hb.visible = e.aggro || e.hp < e.maxHp;
      e.hb.position.set(e.root.position.x, e.hbY, e.root.position.z);
      e.hbFill.scale.x = Math.max(0.0001, e.hp / e.maxHp);
    }
  }

  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].removed) enemies.splice(i, 1);
  }
}

function updateIdleEnemies(time) {
  for (const e of enemies) {
    if (e.dead) continue;
    const m = e.model;
    m.rig.position.y = Math.sin(time * 1.5 + e.phase) * 0.035;
    m.armL.rotation.x = -0.2 + Math.sin(time * 1.2 + e.phase) * 0.08;
    m.armR.rotation.x = -0.2 - Math.sin(time * 1.2 + e.phase) * 0.08;
    m.coreE.scale.setScalar(1 + Math.sin(time * 5 + e.phase) * 0.15);
  }
}

/* ---------------------------------------------------------
   Anime, effetti mondo, camera
   --------------------------------------------------------- */
function updatePickups(dt, time) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.age += dt;
    if (p.age < 0.45) {
      p.group.position.x += p.vx * dt;
      p.group.position.z += p.vz * dt;
      p.vx *= Math.exp(-dt * 4);
      p.vz *= Math.exp(-dt * 4);
      p.group.position.x = clamp(p.group.position.x, BOUNDS.xMin, BOUNDS.xMax);
      p.group.position.z = clamp(p.group.position.z, BOUNDS.zMin + 0.4, BOUNDS.zMax - 0.4);
    }
    const dx = player.position.x - p.group.position.x;
    const dz = player.position.z - p.group.position.z;
    const d = Math.hypot(dx, dz) || 0.001;
    if (p.age > 0.4 && d < 7.5) {
      const pull = Math.min(18, 5 + (7.5 - d) * 2.4);
      p.group.position.x += (dx / d) * pull * dt;
      p.group.position.z += (dz / d) * pull * dt;
    }
    p.group.position.y = 0.85 + Math.sin(time * 4 + p.phase) * 0.13;
    p.orb.rotation.y += dt * 3.2;
    p.orb.rotation.x += dt * 1.7;
    if (p.age > 0.25 && d < 0.9) {
      healPlayer(9);
      scene.remove(p.group);
      pickups.splice(i, 1);
    }
  }
}

function triggerLightning() {
  world.triggerLightning(player.position);
  Sound.thunder(0.55);
  shake = Math.max(shake, 0.16);
}

function updateWorldFx(dt, time) {
  if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - dt * 1.9);
  dom.hurt.style.opacity = String(Math.min(0.9, hurtFlash * 0.9));
  armorFlash = Math.max(0, armorFlash - dt * 3.2);
  updateArmorFx(time);
  world.update(dt, time, player.position, camera);
  if (dom.lightning) dom.lightning.style.opacity = String(Math.min(0.86, world.lightningFlash * 0.98));
}

function updateCamera(dt) {
  const px = player.position.x, pz = player.position.z;
  const portrait = camera.aspect < 0.8;
  const targetX = px + mouseX * 5.0;
  const targetY = (portrait ? 9.9 : 9.2) + mouseY * 2.2;
  const targetZ = Math.min(pz + (portrait ? 10.1 : 10.4), 14.3);
  const k = snapCamera ? 1 : 1 - Math.exp(-dt * 4.5);
  snapCamera = false;
  camera.position.x += (targetX - camera.position.x) * k;
  camera.position.y += (targetY - camera.position.y) * k;
  camera.position.z += (targetZ - camera.position.z) * k;
  camDesiredLook.set(px + mouseX * 1.6, portrait ? 2.6 : 2.25, pz - (portrait ? 5.6 : 4.0));
  camLook.lerp(camDesiredLook, k);
  camera.lookAt(camLook);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 2.2);
    camera.position.x += (Math.random() - 0.5) * shake * 0.9;
    camera.position.y += (Math.random() - 0.5) * shake * 0.9;
  }
}

function updateHeroIdle(time) {
  const R = hero.rest;
  const sw = Math.sin(time * 1.2);
  hero.rig.position.y = Math.sin(time * 1.9) * 0.025;
  hero.rig.rotation.set(0, 0, 0);
  hero.legL.rotation.x = 0; hero.legR.rotation.x = 0;
  hero.armL.rotation.x = sw * 0.06; hero.armL.rotation.z = R.armLZ;
  hero.armR.rotation.x = -sw * 0.06; hero.armR.rotation.z = R.armRZ;
  hero.sword.position.set(R.swordPos.x, R.swordPos.y + Math.sin(time * 1.9) * 0.02, R.swordPos.z);
  hero.sword.rotation.set(R.swordRot.x, R.swordRot.y, R.swordRot.z + Math.sin(time * 1.3) * 0.03);
  hero.capePivot.rotation.x = 0.12 + Math.sin(time * 1.7) * 0.045;
  hero.auraRing.scale.setScalar(0.94 + Math.sin(time * 3.2) * 0.07);
  hero.auraMat.opacity = 0.36 + Math.sin(time * 3.2) * 0.1;
  hero.chestCore.scale.setScalar(1 + Math.sin(time * 4.5) * 0.1);
  hero.chestGlow.material.opacity = 0.28 + Math.sin(time * 4.5) * 0.07;
  hero.swordGlow.material.opacity = 0.22 + Math.sin(time * 5) * 0.06;
  hero.bladeEdgeMat.opacity = 0.64 + Math.sin(time * 5.5) * 0.07;
  hero.slashArc.visible = false;
  hero.slashMat.opacity = 0;
}

function updateIntroCamera(time) {
  const a = time * 0.16;
  const px = player.position.x, pz = player.position.z;
  const wide = window.innerWidth < 820;
  const cx = px + Math.sin(a) * 7.2 - 1.6;
  const cz = pz - 7.4 + Math.cos(a) * 1.4;
  const cy = 4.3 + Math.sin(a * 0.8) * 0.5;
  camera.position.set(cx, cy, cz);
  camLook.set(px + (wide ? 0.0 : 2.3), 1.9, pz);
  camera.lookAt(camLook);
  player.rotation.y = Math.PI + Math.sin(a * 0.65) * 0.32;
  updateHeroIdle(time);
}

function updateHudTick(dt) {
  dom.timer.textContent = fmtTime(gameTime);
  const dashReady = 1 - clamp(dashCooldown / DASH_COOLDOWN, 0, 1);
  dom.dashFill.style.width = (100 * dashReady) + '%';
  dom.dashState.textContent = dashCooldown <= 0.01 ? t('hud.ready') : t('hud.recover');

  let best = null, bestD = Infinity;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.root.position.x - player.position.x, e.root.position.z - player.position.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  let text;
  if (!best) text = t('hint.silence');
  else if ((best.isBoss || best.isGiant) && best.slamWindup > 0) text = t('hint.dodge');
  else if (bestD < 3.6) text = t('hint.combat');
  else text = t('hint.track', { name: enemyName(best.type).toUpperCase(), d: Math.round(bestD) });
  if (armorPickup && armorCharges <= 0) {
    const ad = Math.hypot(armorPickup.group.position.x - player.position.x, armorPickup.group.position.z - player.position.z);
    if (ad < 12) text = t('hint.armor');
  }
  if (hp < 100) {
    for (const pill of pillPickups) {
      const pd = Math.hypot(pill.group.position.x - player.position.x, pill.group.position.z - player.position.z);
      if (pd < 8) { text = t('hint.pill'); break; }
    }
  }

  if (state === 'playing') {
    if (text !== hintLast) { hintLast = text; dom.hint.innerHTML = text; }
    updateBossBar();
  }

  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) dom.toast.classList.remove('show');
  }
}

function updateDeadPose(dt, time) {
  deathCinematic += dt;
  const R = hero.rest;
  const k = 1 - Math.exp(-dt * 2.6);
  hero.rig.rotation.x += (1.42 - hero.rig.rotation.x) * k;
  hero.rig.rotation.z += (0.1 - hero.rig.rotation.z) * k;
  hero.rig.position.y += (0.12 - hero.rig.position.y) * k;
  hero.legL.rotation.x += (0.22 - hero.legL.rotation.x) * k;
  hero.legR.rotation.x += (-0.12 - hero.legR.rotation.x) * k;
  hero.armL.rotation.x += (0.85 - hero.armL.rotation.x) * k;
  hero.armL.rotation.z += (-0.5 - hero.armL.rotation.z) * k;
  hero.armR.rotation.x += (0.55 - hero.armR.rotation.x) * k;
  hero.armR.rotation.z += (0.45 - hero.armR.rotation.z) * k;
  hero.sword.position.x += (R.swordPos.x + 0.37 - hero.sword.position.x) * k;
  hero.sword.position.y += (1.0 - hero.sword.position.y) * k;
  hero.sword.position.z += (0.15 - hero.sword.position.z) * k;
  hero.sword.rotation.x += (0.4 - hero.sword.rotation.x) * k;
  hero.sword.rotation.z += (-0.6 - hero.sword.rotation.z) * k;
  hero.capePivot.rotation.x += (0.05 - hero.capePivot.rotation.x) * k;
  hero.auraMat.opacity += (0 - hero.auraMat.opacity) * k;
  hero.swordGlow.material.opacity += (0.04 - hero.swordGlow.material.opacity) * k;
  hero.chestGlow.material.opacity += (0.05 - hero.chestGlow.material.opacity) * k;
  hero.chestCore.scale.setScalar(1 + Math.sin(time * 2.2) * 0.04);
  const angle = player.rotation.y + 0.7 + deathCinematic * 0.12;
  const radius = 8.2;
  const tx = player.position.x + Math.sin(angle) * radius;
  const tz = player.position.z + Math.cos(angle) * radius;
  camera.position.x += (tx - camera.position.x) * (1 - Math.exp(-dt * 1.2));
  camera.position.z += (tz - camera.position.z) * (1 - Math.exp(-dt * 1.2));
  camera.position.y += (4.6 - camera.position.y) * (1 - Math.exp(-dt * 1.2));
  camDesiredLook.set(player.position.x, 0.85, player.position.z);
  camLook.lerp(camDesiredLook, 1 - Math.exp(-dt * 2));
  camera.lookAt(camLook);
}

function updateVictoryPose(dt, time) {
  victoryCinematic += dt;
  const R = hero.rest;
  const k = 1 - Math.exp(-dt * 2.2);
  hero.rig.rotation.x += (0 - hero.rig.rotation.x) * k;
  hero.rig.rotation.z += (0 - hero.rig.rotation.z) * k;
  hero.rig.position.y += (Math.sin(time * 1.9) * 0.03 - hero.rig.position.y) * k;
  hero.legL.rotation.x += (0 - hero.legL.rotation.x) * k;
  hero.legR.rotation.x += (0 - hero.legR.rotation.x) * k;
  hero.armL.rotation.x += (0.08 - hero.armL.rotation.x) * k;
  hero.armL.rotation.z += (R.armLZ - hero.armL.rotation.z) * k;
  hero.armR.rotation.x += (-0.35 - hero.armR.rotation.x) * k;
  hero.armR.rotation.z += (0.1 - hero.armR.rotation.z) * k;
  hero.sword.position.x += (R.swordPos.x + 0.1 - hero.sword.position.x) * k;
  hero.sword.position.y += (1.28 - hero.sword.position.y) * k;
  hero.sword.position.z += (R.swordPos.z + 0.15 - hero.sword.position.z) * k;
  hero.sword.rotation.x += (2.25 - hero.sword.rotation.x) * k;
  hero.sword.rotation.z += (0.12 - hero.sword.rotation.z) * k;
  hero.capePivot.rotation.x = 0.14 + Math.sin(time * 1.6) * 0.04;
  hero.auraRing.scale.setScalar(1.0 + Math.sin(time * 2.4) * 0.08);
  hero.auraMat.opacity = 0.44 + Math.sin(time * 2.4) * 0.12;
  hero.swordGlow.material.opacity = 0.32 + Math.sin(time * 3) * 0.08;
  hero.chestCore.scale.setScalar(1 + Math.sin(time * 3.2) * 0.12);
  hero.chestGlow.material.opacity = 0.34 + Math.sin(time * 3.2) * 0.1;
  hero.slashArc.visible = false;
  const angle = player.rotation.y + 0.7 + victoryCinematic * 0.12;
  const radius = 7.6;
  const tx = player.position.x + Math.sin(angle) * radius;
  const tz = player.position.z + Math.cos(angle) * radius;
  camera.position.x += (tx - camera.position.x) * (1 - Math.exp(-dt * 1.2));
  camera.position.z += (tz - camera.position.z) * (1 - Math.exp(-dt * 1.2));
  camera.position.y += (4.2 - camera.position.y) * (1 - Math.exp(-dt * 1.2));
  camDesiredLook.set(player.position.x, 1.75, player.position.z);
  camLook.lerp(camDesiredLook, 1 - Math.exp(-dt * 2));
  camera.lookAt(camLook);
}

/* ---------------------------------------------------------
   Qualità adattiva
   --------------------------------------------------------- */
function tunePerformance(rawDt) {
  if (state !== 'playing' || rawDt > 0.25) return;
  perfTime += rawDt;
  perfFrames++;
  if (perfTime < 1.6) return;
  const fps = perfFrames / perfTime;
  perfTime = 0;
  perfFrames = 0;

  if (fps < 27 && quality > 0.6) {
    quality = Math.max(0.6, quality - 0.2);
    renderer.setPixelRatio(basePixelRatio * quality);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (!lowPower) {
      lowPower = true;
      world.setLowPower(true);
    }
    return;
  }
  if (fps < 24 && !ultraLow) {
    ultraLow = true;
    world.setUltraLow();
  }
}

/* ---------------------------------------------------------
   Main loop
   --------------------------------------------------------- */
loadLevel(0);
setState('splash');
syncLangButtons();
camera.position.set(-1.6, 4.4, -3.4);
updateIntroCamera(0);

let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastT) / 1000;
  const dt = Math.min(rawDt, 0.05);
  lastT = now;
  const time = now / 1000;
  const arOpen = !!(ar && ar.isOpen());

  if (!arOpen) {
    tunePerformance(rawDt);

    if (state === 'playing') {
      gameTime += dt;
      lightningClock += Math.min(rawDt, 0.5);
      if (lightningClock >= LIGHTNING_INTERVAL) {
        lightningClock -= LIGHTNING_INTERVAL;
        triggerLightning();
      }
      updatePlayer(dt, time);
      updateEnemies(dt, time);
      updatePickups(dt, time);
      updateArmorPickup(dt, time);
      updatePills(dt, time);
      updateSparks(dt);
      updateWaves(dt);
      updateCamera(dt);
      updateHudTick(dt);
      if (victoryTimer > 0) {
        victoryTimer -= dt;
        if (victoryTimer <= 0 && remaining === 0) triggerLevelClear();
      }
    } else if (state === 'intro' || state === 'lang' || state === 'splash') {
      updateIntroCamera(time);
      updateIdleEnemies(time);
      updateSparks(dt);
    } else if (state === 'paused') {
      updateHeroIdle(time);
      updateSparks(dt * 0.4);
    } else if (state === 'dead') {
      updateDeadPose(dt, time);
      updateSparks(dt * 0.4);
    } else if (state === 'victory' || state === 'levelclear') {
      updateVictoryPose(dt, time);
      updateSparks(dt * 0.5);
    }

    // le barre vita guardano sempre la camera
    for (const e of enemies) {
      if (e.hb && e.hb.visible) e.hb.quaternion.copy(camera.quaternion);
    }

    updateWorldFx(dt, time);
    if (lowPower && !ultraLow) renderer.shadowMap.needsUpdate = (shadowTick++ % 2 === 0);
    renderer.render(scene, camera);
  }
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  fitCameraFov();
  renderer.setPixelRatio(basePixelRatio * quality);
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------------------------------------------------------
   Hook per test automatici (non influisce sul gioco)
   --------------------------------------------------------- */
window.__ULTIMO_DEMONE__ = {
  get state() { return state; },
  get hp() { return hp; },
  get remaining() { return remaining; },
  get kills() { return kills; },
  get enemies() { return enemies; },
  get player() { return player; },
  get camera() { return camera; },
  get renderer() { return renderer; },
  get level() { return { index: levelIndex, id: currentLevel.id, name: currentLevel.name, total: TOTAL_SECTORS, armor: !!currentLevel.armor, giant: currentLevel.giant }; },
  get arOpen() { return !!(ar && ar.isOpen()); },
  get lightning() { return { flash: world.lightningFlash, in: Math.max(0, LIGHTNING_INTERVAL - lightningClock), strike: world.lightningStrike }; },
  get armor() {
    return {
      charges: armorCharges,
      max: ARMOR_CHARGES,
      shell: hero.armorShell.visible,
      pickup: armorPickup ? { x: armorPickup.group.position.x, z: armorPickup.group.position.z } : null,
    };
  },
  get pills() { return pillPickups.map(p => ({ x: +p.group.position.x.toFixed(2), z: +p.group.position.z.toFixed(2) })); },
  get walls() { return { ...world.wallStats, smashed: wallsSmashed }; },
  get music() { return Sound.music; },
  get attack() { return { attacking, attackT, attackCooldown, queued: attackQueued, swingDir, hits: hitSet.size }; },
  get quality() { return { quality, lowPower, ultraLow }; },
  debug: {
    startGame, restartRun, nextLevel, loadLevel, togglePause, triggerLevelClear, triggerDefeat, openAR,
    closeAR() { if (ar) ar.close(); },
    setPlayer(x, z, yaw) {
      player.position.x = clamp(x, BOUNDS.xMin, BOUNDS.xMax);
      player.position.z = clamp(z, BOUNDS.zMin, BOUNDS.zMax);
      if (yaw !== undefined) player.rotation.y = yaw;
      snapCamera = true;
    },
    setHp(v) {
      hp = clamp(v, 0, 100);
      updateHUD();
      if (hp <= 0 && state === 'playing') triggerDefeat();
    },
    triggerLightning,
    setLightningClock(v) { lightningClock = Number(v) || 0; },
    giveArmor() { equipArmor(); },
    pickupArmor() {
      if (!armorPickup) return false;
      const p = armorPickup.group;
      player.position.set(p.position.x, 0, p.position.z);
      updateArmorPickup(0, performance.now() / 1000);
      return armorCharges > 0;
    },
    pickupPill() {
      if (!pillPickups.length) return false;
      const p = pillPickups[0].group;
      player.position.set(p.position.x, 0, p.position.z);
      return collectPill(0);
    },
    smashWallsAt(x, z, r = 8) {
      return smashWallsFrom(x, z, r);
    },
    wallStats() { return { ...world.wallStats, smashed: wallsSmashed }; },
    hurt(n) {
      invuln = 0;
      damagePlayer(n, player.position.clone().add(new THREE.Vector3(0, 0, 1)));
    },
    damageEnemy(i, n) {
      const e = enemies[i];
      if (!e || e.dead) return;
      hitEnemy(e, 0, -1);
      if (n !== undefined) { e.hp = n; if (e.hp <= 0) killEnemy(e, 0, -1, true); updateBossBar(); }
    },
    killEnemy(i) {
      const e = enemies[i];
      if (e && !e.dead) killEnemy(e, 0, -1, true);
    },
    killAll() {
      for (const e of enemies) if (!e.dead) killEnemy(e, 0, -1, true);
    },
  },
};
