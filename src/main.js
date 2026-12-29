import * as THREE from '../vendor/three.module.js';
import { B, BLOCKS, INVENTORY_ORDER, DEFAULT_HOTBAR, isSolidBlock, isPlantBlock } from './blocks.js';
import { buildTileSet, buildAtlas, makeBlockIcon, makeCrackTextures } from './textures.js';
import { VoxelWorld, WORLD_HALF, WORLD_SIZE, WORLD_HEIGHT, SEA_LEVEL, CHUNK } from './world.js';
import { buildHeldBlockGeometry } from './mesher.js';
import { SkySystem } from './sky.js';
import { MobManager } from './mobs.js';
import { GameAudio } from './audio.js';
import { clamp, lerp } from './noise.js';

/* =========================================================
   MINECRAFT 3D — a complete voxel sandbox in the browser.
   Procedural island, mining & building, 27 blocks, dynamic
   sky, passive mobs, first-person hand, touch controls, saves.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;
const SAVE_KEY = 'minecraft3d.save.v1';
const SETTINGS_KEY = 'minecraft3d.settings.v1';
const DEFAULT_SEED = '20260629';
const DAY_LENGTH = 600;            // real seconds per 24 in-game hours
const REACH = 6;
const PLAYER_HALF = 0.3;
const PLAYER_HEIGHT = 1.8;
const EYE = 1.62;
const GRAVITY = 30;
const JUMP_V = 9.1;
const WALK_SPEED = 4.7;
const SPRINT_SPEED = 6.7;
const FLY_SPEED = 10.5;
const TIME_PRESETS = [9, 17.55, 22];

const dom = {
  app: $('app'), loading: $('loading'), loadingSub: $('loading-sub'),
  hud: $('hud'), menu: $('menu'), pause: $('pause'), inventory: $('inventory'),
  playBtn: $('play-btn'), newBtn: $('new-btn'), seedInput: $('seed-input'), seedRandom: $('seed-random'),
  worldMeta: $('world-meta'), worldMetaText: $('world-meta-text'),
  clockChip: $('clock-chip'), clockText: $('clock-text'), flyChip: $('fly-chip'), hudMenuBtn: $('hud-menu-btn'),
  crosshair: $('crosshair'), breakBar: $('break-bar'), breakFill: $('break-fill'), toast: $('toast'),
  itemName: $('item-name'), hotbar: $('hotbar'), coords: $('coords'), statLine: $('stat-line'), debug: $('debug'),
  resumeBtn: $('resume-btn'), quitBtn: $('quit-btn'), pauseNewBtn: $('pause-new-btn'),
  timeButtons: $('time-buttons'), volume: $('volume'), volumeVal: $('volume-val'), sens: $('sens'), sensVal: $('sens-val'),
  invGrid: $('inv-grid'), invClose: $('inv-close'), invSlotNum: $('inv-slot-num'),
  touchInv: $('touch-inv'), touchFly: $('touch-fly'), touchMine: $('touch-mine'), touchPlace: $('touch-place'), touchJump: $('touch-jump'),
  stickZone: $('stick-zone'), stickKnob: $('stick-knob'),
};

/* ---------------------------------------------------------
   Persistent settings + save helpers
   --------------------------------------------------------- */
const defaultSettings = { volume: 0.55, muted: false, sensitivity: 1 };
let settings = { ...defaultSettings };
try {
  const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
  if (raw && typeof raw === 'object') settings = { ...defaultSettings, ...raw };
} catch { /* storage unavailable */ }
function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
}
function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (s && s.v === 1 && typeof s.seed === 'string') return s;
  } catch { /* ignore */ }
  return null;
}
const audio = new GameAudio();
audio.volume = settings.volume;
audio.muted = settings.muted;

/* ---------------------------------------------------------
   Renderer / scenes / assets
   --------------------------------------------------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.16;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;
dom.app.appendChild(renderer.domElement);
const canvas = renderer.domElement;
canvas.tabIndex = 0;
canvas.setAttribute('aria-label', 'Minecraft 3D world viewport');

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xb9dcfa, 0.0068);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.08, 700);
camera.rotation.order = 'YXZ';
scene.add(camera);
const sky = new SkySystem(scene, renderer);

const tiles = buildTileSet();
const atlas = buildAtlas(tiles);
const mats = {
  solid: new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 }),
  plant: new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide }),
  water: new THREE.MeshLambertMaterial({ map: atlas, transparent: true, opacity: 0.72, vertexColors: true, depthWrite: false, side: THREE.DoubleSide }),
};

// First-person held block rendered in a separate overlay scene.
const handScene = new THREE.Scene();
const handCam = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.05, 10);
const handMat = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, alphaTest: 0.5 });
const handMesh = new THREE.Mesh(new THREE.BufferGeometry(), handMat);
handMesh.frustumCulled = false;
handScene.add(handMesh);
const HAND_BASE = { x: 0.68, y: -0.52, z: -1.16, rx: 0.22, ry: -0.6, rz: 0.05, scale: 0.3 };

// Block target visuals.
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)),
  new THREE.LineBasicMaterial({ color: 0x0a0d0b, transparent: true, opacity: 0.78 })
);
highlight.visible = false;
highlight.renderOrder = 6;
scene.add(highlight);
const crackTextures = makeCrackTextures();
const crackMat = new THREE.MeshBasicMaterial({
  map: crackTextures[0], transparent: true, depthWrite: false, toneMapped: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
});
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.008, 1.008, 1.008), crackMat);
crackMesh.visible = false;
crackMesh.renderOrder = 5;
scene.add(crackMesh);

// Pooled break particles.
const MAX_PARTICLES = 200;
const particleMesh = new THREE.InstancedMesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ toneMapped: false }),
  MAX_PARTICLES
);
particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
particleMesh.frustumCulled = false;
particleMesh.count = MAX_PARTICLES;
const particles = [];
const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();
for (let i = 0; i < MAX_PARTICLES; i++) {
  particles.push({ life: 0, max: 1, x: 0, y: -100, z: 0, vx: 0, vy: 0, vz: 0, size: 0.1, rx: 0, ry: 0, spin: 0 });
  dummy.position.set(0, -100, 0); dummy.scale.setScalar(0.0001); dummy.updateMatrix();
  particleMesh.setMatrixAt(i, dummy.matrix);
  particleMesh.setColorAt(i, tmpColor.setHex(0xffffff));
}
particleMesh.instanceMatrix.needsUpdate = true;
particleMesh.instanceColor.needsUpdate = true;
scene.add(particleMesh);
let particleCursor = 0;

/* ---------------------------------------------------------
   Game state
   --------------------------------------------------------- */
let world = null;
let mobs = null;
let hasSave = false;
let startedOnce = false;
let currentHit = null;
let mining = null;
let placeCooldown = 0;
let saveDirty = false;
let saveTimer = 0;
let autoSaveAccum = 0;
let swallowNextEscape = false;
let swingT = 0;
let swingDur = 0.24;
let bobPhase = 0;
let bobAmt = 0;
let stepDist = 0;
let wasInWater = false;
let debugOn = false;
let debugAccum = 0;
let fpsSmooth = 60;
let panoAngle = 2.35;
let elapsed = 0;
let lastClockStr = '';
let lastCoordsStr = '';
let toastTimer = null;
let itemNameTimer = null;
let newConfirmTimer = null;
let invMarksDirty = true;
let newConfirmArmed = false;

const isTouch = (() => {
  try { return window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.matchMedia('(hover: none)').matches); }
  catch { return false; }
})();
if (isTouch) document.body.classList.add('touch');

const game = {
  mode: 'loading',
  selected: 0,
  hotbar: [...DEFAULT_HOTBAR],
  totalTime: 9.0,
  stats: { mined: 0, placed: 0 },
};
const player = {
  x: 0, y: 20, z: 0, vx: 0, vy: 0, vz: 0,
  yaw: 0.62, pitch: -0.06,
  onGround: false, fly: false, inWater: false, eyeInWater: false,
};
const input = {
  keys: new Set(), left: false, right: false, jumpHeld: false, touchMine: false, touchPlace: false,
  stickX: 0, stickY: 0, stickId: null, lookId: null, lookX: 0, lookY: 0,
};
let pointerLocked = false;
let ignoreUnlock = false;
let lastSpaceTap = 0;

/* ---------------------------------------------------------
   Small helpers
   --------------------------------------------------------- */
function showToast(text, ms = 1900) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('show'), ms);
}
function showItemName(text) {
  dom.itemName.textContent = text;
  dom.itemName.classList.add('show');
  if (itemNameTimer) clearTimeout(itemNameTimer);
  itemNameTimer = setTimeout(() => dom.itemName.classList.remove('show'), 1700);
}
const iconCache = new Map();
function iconFor(id) {
  let c = iconCache.get(id);
  if (!c) { c = makeBlockIcon(tiles, id, 64); iconCache.set(id, c); }
  return c;
}
function randomSeed() { return String(Math.floor(100000 + Math.random() * 900000)); }
function dayNumber() { return 1 + Math.floor(game.totalTime / 24); }
function hoursOfDay() { return ((game.totalTime % 24) + 24) % 24; }
function setBodyState(s) {
  document.body.dataset.state = s;
  dom.hud.setAttribute('aria-hidden', s === 'playing' ? 'false' : 'true');
}
function formatClock(hours) {
  const h = Math.floor(hours), m = Math.floor((hours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/* ---------------------------------------------------------
   World lifecycle + persistence
   --------------------------------------------------------- */
function normalizeHotbar(arr) {
  const out = Array.isArray(arr) ? arr.slice(0, 9) : [];
  while (out.length < 9) out.push(DEFAULT_HOTBAR[out.length]);
  return out.map((id, i) => (Number.isInteger(id) && BLOCKS[id] && BLOCKS[id].placeable ? id : DEFAULT_HOTBAR[i]));
}

function buildWorld(seedStr, saved) {
  if (mobs) { mobs.dispose(); mobs = null; }
  if (world) { world.dispose(); world = null; }
  world = new VoxelWorld(scene, mats, tiles, String(seedStr));
  if (saved && Array.isArray(saved.mods)) world.applyMods(saved.mods);
  mobs = new MobManager(scene, world, String(seedStr));

  const sp = world.spawn;
  const sv = saved && saved.player && Number.isFinite(saved.player.x) ? saved.player : null;
  player.x = sv ? sv.x : sp.x;
  player.y = sv ? sv.y : sp.y;
  player.z = sv ? sv.z : sp.z;
  player.yaw = sv && Number.isFinite(sv.yaw) ? sv.yaw : 0.62;
  player.pitch = sv && Number.isFinite(sv.pitch) ? clamp(sv.pitch, -1.5, 1.5) : -0.07;
  player.vx = player.vy = player.vz = 0;
  player.fly = !!(sv && sv.fly);
  player.onGround = false;
  player.inWater = false;
  player.eyeInWater = false;

  game.hotbar = normalizeHotbar(saved && saved.hotbar);
  game.selected = clamp(Number.isInteger(saved && saved.selected) ? saved.selected : 0, 0, 8);
  game.totalTime = saved && Number.isFinite(saved.totalTime) ? saved.totalTime : 9.0;
  game.stats = {
    mined: Math.max(0, Math.floor(Number(saved && saved.stats && saved.stats.mined) || 0)),
    placed: Math.max(0, Math.floor(Number(saved && saved.stats && saved.stats.placed) || 0)),
  };
  currentHit = null;
  mining = null;
  placeCooldown = 0;
  saveDirty = false; saveTimer = 0; autoSaveAccum = 0;
  swingT = 0;
  bobPhase = 0; bobAmt = 0; stepDist = 0; wasInWater = false;
  crackMesh.visible = false; highlight.visible = false;
  refreshHotbarUI();
  updateHeldItem();
  invMarksDirty = true;
  lastClockStr = ''; lastCoordsStr = '';
  updateStatsUI();
}

function persist(show = false) {
  if (!world) return null;
  const data = {
    v: 1,
    seed: world.seedStr,
    mods: world.serializeMods(),
    player: { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, fly: player.fly },
    totalTime: game.totalTime,
    stats: { ...game.stats },
    hotbar: [...game.hotbar],
    selected: game.selected,
    savedAt: Date.now(),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    hasSave = true;
    saveDirty = false;
    saveTimer = 0;
    if (show) showToast('World saved');
    if (game.mode === 'menu') updateMenuInfo();
    return data;
  } catch {
    if (show) showToast('Could not save — browser storage is full or blocked');
    return null;
  }
}
function markDirty() { saveDirty = true; }

/* ---------------------------------------------------------
   Hotbar + inventory UI
   --------------------------------------------------------- */
const slotEls = [];
const slotCanvases = [];
const slotCtxs = [];
function setupHotbarUI() {
  dom.hotbar.innerHTML = '';
  for (let i = 0; i < 9; i++) {
    const el = document.createElement('div');
    el.className = 'slot';
    const key = document.createElement('span');
    key.className = 'key'; key.textContent = String(i + 1);
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    el.append(key, c);
    el.title = 'Select slot ' + (i + 1);
    el.addEventListener('click', () => { if (game.mode === 'playing') selectSlot(i); });
    dom.hotbar.appendChild(el);
    slotEls.push(el); slotCanvases.push(c); slotCtxs.push(c.getContext('2d'));
  }
}
function refreshHotbarUI() {
  for (let i = 0; i < 9; i++) {
    const id = game.hotbar[i];
    const ctx = slotCtxs[i];
    ctx.clearRect(0, 0, 64, 64);
    ctx.drawImage(iconFor(id), 0, 0);
    slotEls[i].classList.toggle('selected', i === game.selected);
    slotEls[i].title = BLOCKS[id].name;
    slotEls[i].setAttribute('aria-label', `${i + 1}: ${BLOCKS[id].name}`);
  }
  invMarksDirty = true;
}
function selectSlot(i) {
  const n = ((i % 9) + 9) % 9;
  if (n === game.selected) return;
  game.selected = n;
  refreshHotbarUI();
  updateHeldItem();
  showItemName(BLOCKS[game.hotbar[n]].name);
  audio.select();
  markDirty();
}
function updateHeldItem() {
  const id = game.hotbar[game.selected];
  const def = BLOCKS[id];
  if (handMesh.geometry) handMesh.geometry.dispose();
  if (def.plant) {
    handMesh.geometry = new THREE.BufferGeometry();
    handMesh.visible = false;
  } else {
    handMesh.geometry = buildHeldBlockGeometry(id);
    handMesh.visible = true;
  }
}
function updateInvMarks() {
  if (!dom.invGrid.children.length) return;
  for (const btn of dom.invGrid.children) {
    const id = Number(btn.dataset.id);
    btn.classList.toggle('in-hotbar', game.hotbar.includes(id));
    const label = `Load ${BLOCKS[id].name} into slot ${game.selected + 1}`;
    btn.title = label;
    btn.setAttribute('aria-label', label);
  }
  invMarksDirty = false;
}
function setupInventoryUI() {
  dom.invGrid.innerHTML = '';
  for (const id of INVENTORY_ORDER) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'inv-item';
    btn.dataset.id = String(id);
    btn.title = `Put ${BLOCKS[id].name} in slot ${game.selected + 1}`;
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    c.getContext('2d').drawImage(iconFor(id), 0, 0);
    const label = document.createElement('span');
    label.textContent = BLOCKS[id].name;
    btn.append(c, label);
    btn.addEventListener('click', () => {
      if (game.mode !== 'inventory') return;
      game.hotbar[game.selected] = id;
      refreshHotbarUI();
      updateHeldItem();
      updateInvMarks();
      btn.title = `Put ${BLOCKS[id].name} in slot ${game.selected + 1}`;
      markDirty();
      audio.select();
      showToast(`${BLOCKS[id].name} → slot ${game.selected + 1}`, 1200);
    });
    dom.invGrid.appendChild(btn);
  }
}
function updateStatsUI() {
  dom.statLine.textContent = `Mined ${game.stats.mined} · Placed ${game.stats.placed}`;
}

/* ---------------------------------------------------------
   Menu / pause / inventory transitions
   --------------------------------------------------------- */
function updateMenuInfo() {
  const saved = hasSave;
  dom.worldMeta.classList.toggle('empty', !saved);
  if (saved && world) {
    dom.worldMetaText.textContent = `Saved world ready · Seed ${world.seedStr} · Day ${dayNumber()} · ${formatClock(hoursOfDay())}`;
    dom.playBtn.title = 'Continue your saved world';
    dom.seedInput.placeholder = 'Seed for new world';
    dom.newBtn.textContent = 'New World';
  } else if (world) {
    dom.worldMetaText.textContent = `First visit — Play starts island “${world.seedStr}”. Type a seed to shape it differently.`;
    dom.playBtn.title = 'Start your first world';
    dom.seedInput.placeholder = 'Blank = default island';
    dom.newBtn.textContent = 'New World';
  }
  if (newConfirmArmed) {
    dom.newBtn.textContent = 'Click again to replace';
  }
}
function disarmNewConfirm() {
  if (newConfirmTimer) clearTimeout(newConfirmTimer);
  newConfirmTimer = null;
  if (newConfirmArmed) {
    newConfirmArmed = false;
    dom.newBtn.classList.remove('danger');
    dom.newBtn.textContent = 'New World';
  }
}
function showMenu() {
  game.mode = 'menu';
  disarmNewConfirm();
  releasePointer();
  releaseInputs();
  setBodyState('menu');
  dom.menu.classList.remove('hidden');
  dom.pause.classList.add('hidden'); dom.pause.setAttribute('aria-hidden', 'true');
  dom.inventory.classList.add('hidden'); dom.inventory.setAttribute('aria-hidden', 'true');
  dom.loading.classList.add('hidden');
  highlight.visible = false; crackMesh.visible = false; dom.breakBar.classList.remove('show');
  dom.crosshair.classList.remove('targeting');
  dom.debug.classList.add('hidden');
  updateMenuInfo();
  camera.fov = 58; camera.updateProjectionMatrix();
}

function startGameUI() {
  game.mode = 'playing';
  dom.menu.classList.add('hidden');
  dom.pause.classList.add('hidden'); dom.pause.setAttribute('aria-hidden', 'true');
  dom.inventory.classList.add('hidden'); dom.inventory.setAttribute('aria-hidden', 'true');
  setBodyState('playing');
  releaseInputs();
  camera.fov = 75; camera.updateProjectionMatrix();
  mining = null; currentHit = null; placeCooldown = 0;
  audio.init();
  requestLock();
  updateHeldItem();
  refreshHotbarUI();
  updateStatsUI();
  dom.clockChip.classList.remove('night', 'dusk');
}

function handlePlay() {
  if (game.mode !== 'menu' || !world) return;
  disarmNewConfirm();
  audio.init(); audio.click();
  const typed = dom.seedInput.value.trim();
  if (!hasSave && typed && typed !== world.seedStr) {
    // First visit with a custom seed typed in: build that world right away.
    loadNewWorld(typed);
    return;
  }
  if (!hasSave) {
    // First launch with no save: keep the previewed default world and save it now.
    persist(false);
  }
  dom.seedInput.blur();
  startedOnce = true;
  startGameUI();
  const hint = isTouch
    ? 'Hold MINE to dig · PLACE to build'
    : 'Left-click to mine · Right-click to place · E for blocks';
  showToast(hasSave && game.stats.mined + game.stats.placed === 0 ? hint : 'Welcome back — your world is ready', 3200);
}

function handleNewWorld() {
  if (game.mode !== 'menu' || !world) return;
  if (hasSave && !newConfirmArmed) {
    newConfirmArmed = true;
    dom.newBtn.classList.add('danger');
    dom.newBtn.textContent = 'Click again to replace';
    showToast('This replaces your saved world. Click “New World” again to confirm.', 3000);
    newConfirmTimer = setTimeout(disarmNewConfirm, 4500);
    return;
  }
  const typed = dom.seedInput.value.trim();
  const seed = typed || randomSeed();
  loadNewWorld(seed);
}

function showLoading(text) {
  dom.loadingSub.textContent = text;
  dom.loading.classList.remove('hidden');
  setBodyState('loading');
  dom.menu.classList.add('hidden');
  dom.pause.classList.add('hidden');
  releasePointer();
  releaseInputs();
}

function loadNewWorld(seed) {
  const previousMode = game.mode;
  game.mode = 'loading';
  disarmNewConfirm();
  showLoading('Carving hills · planting trees · waking the animals');
  setTimeout(() => {
    try {
      buildWorld(seed, null);
      hasSave = false;
      persist(false);
      startedOnce = true;
      dom.seedInput.value = '';
      dom.loading.classList.add('hidden');
      startGameUI();
      showToast('A brand-new island awaits', 2200);
    } catch (err) {
      console.error(err);
      dom.loadingSub.textContent = 'Could not create world: ' + (err && err.message ? err.message : err);
      if (world) {
        dom.loading.classList.add('hidden');
        if (previousMode === 'paused') {
          game.mode = 'paused';
          setBodyState('paused');
          dom.pause.classList.remove('hidden'); dom.pause.setAttribute('aria-hidden', 'false');
          updatePauseUI();
        } else {
          showMenu();
        }
      } else {
        game.mode = 'loading';
      }
    }
  }, 70);
}

function pauseGame() {
  if (game.mode !== 'playing') return;
  persist(false);
  game.mode = 'paused';
  setBodyState('paused');
  dom.pause.classList.remove('hidden'); dom.pause.setAttribute('aria-hidden', 'false');
  releasePointer();
  releaseInputs();
  mining = null; currentHit = null;
  highlight.visible = false; crackMesh.visible = false;
  dom.breakBar.classList.remove('show'); dom.crosshair.classList.remove('targeting');
  updatePauseUI();
  audio.click(true);
}
function resumeGame() {
  if (game.mode !== 'paused') return;
  dom.pause.classList.add('hidden'); dom.pause.setAttribute('aria-hidden', 'true');
  game.mode = 'playing';
  setBodyState('playing');
  releaseInputs();
  camera.fov = 75; camera.updateProjectionMatrix();
  requestLock();
  audio.init(); audio.click();
}
function quitToTitle() {
  if (game.mode !== 'paused') return;
  persist(false);
  showMenu();
}
function updatePauseUI() {
  dom.timeButtons.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
  const cur = hoursOfDay();
  for (const b of dom.timeButtons.querySelectorAll('button')) {
    const t = Number(b.dataset.time);
    // "Morning" covers 5–13, "Golden hour" around sunset, "Night" the rest.
    const active = t === 9 ? (cur >= 4.5 && cur < 13.5) : t === 17.55 ? (cur >= 13.5 && cur < 20) : (cur >= 20 || cur < 4.5);
    b.classList.toggle('active', active);
  }
  dom.volume.value = String(Math.round(settings.volume * 100));
  dom.volumeVal.textContent = Math.round(settings.volume * 100) + '%';
  dom.sens.value = String(Math.round(settings.sensitivity * 100));
  dom.sensVal.textContent = Math.round(settings.sensitivity * 100) + '%';
}
function setTimePreset(h) {
  const cur = game.totalTime;
  const base = Math.floor(cur / 24) * 24;
  let target = base + h;
  if (target <= cur + 0.05) target += 24;
  game.totalTime = target;
  updatePauseUI();
  lastClockStr = '';
  audio.click(true);
}
function cycleTime() {
  const cur = hoursOfDay();
  let next = TIME_PRESETS[0];
  for (const t of TIME_PRESETS) if (t > cur + 0.25) { next = t; break; }
  const base = Math.floor(game.totalTime / 24) * 24;
  let target = base + next;
  if (target <= game.totalTime + 0.05) target += 24;
  game.totalTime = target;
  const labels = ['morning', 'golden hour', 'night'];
  showToast(`Time set to ${labels[TIME_PRESETS.indexOf(next)]}`, 1600);
  audio.click(true);
}
function openInventory() {
  if (game.mode !== 'playing') return;
  game.mode = 'inventory';
  setBodyState('inventory');
  dom.invSlotNum.textContent = String(game.selected + 1);
  dom.inventory.classList.remove('hidden'); dom.inventory.setAttribute('aria-hidden', 'false');
  releasePointer();
  releaseInputs();
  mining = null; highlight.visible = false; crackMesh.visible = false; dom.breakBar.classList.remove('show');
  invMarksDirty = true;
  updateInvMarks();
  audio.openInv();
}
function closeInventory() {
  if (game.mode !== 'inventory') return;
  dom.inventory.classList.add('hidden'); dom.inventory.setAttribute('aria-hidden', 'true');
  game.mode = 'playing';
  setBodyState('playing');
  releaseInputs();
  requestLock();
  audio.closeInv();
}
function togglePause() {
  if (game.mode === 'playing') pauseGame();
  else if (game.mode === 'paused') resumeGame();
}

/* ---------------------------------------------------------
   Pointer lock
   --------------------------------------------------------- */
function requestLock() {
  if (isTouch || !canvas.requestPointerLock) return;
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* pointer lock unavailable (iframe/headless) — mouse fallback still works */ }
}
function releasePointer() {
  ignoreUnlock = true;
  if (document.pointerLockElement === canvas) {
    try { document.exitPointerLock(); } catch { /* ignore */ }
  }
  setTimeout(() => { ignoreUnlock = false; }, 80);
}
document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  const was = pointerLocked;
  pointerLocked = locked;
  if (locked) { ignoreUnlock = false; return; }
  if (was && !ignoreUnlock && game.mode === 'playing') {
    pauseGame();
    // The Escape key that released pointer lock may still arrive as a keydown; swallow it once.
    swallowNextEscape = true;
    setTimeout(() => { swallowNextEscape = false; }, 800);
  }
});
document.addEventListener('pointerlockerror', () => { pointerLocked = false; });

/* ---------------------------------------------------------
   Input handling
   --------------------------------------------------------- */
function releaseInputs() {
  input.keys.clear();
  input.left = false; input.right = false; input.jumpHeld = false;
  input.touchMine = false; input.touchPlace = false;
  input.stickX = 0; input.stickY = 0; input.stickId = null;
  input.lookId = null;
  if (dom.stickKnob) dom.stickKnob.style.transform = 'translate(0px, 0px)';
}

window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA';
  if (game.mode === 'menu') {
    if (e.code === 'Enter' && !e.repeat && tag !== 'BUTTON') {
      e.preventDefault();
      const seedVal = dom.seedInput.value.trim();
      const inSeed = e.target === dom.seedInput;
      if (inSeed && hasSave && seedVal) { handleNewWorld(); return; }
      dom.seedInput.blur();
      handlePlay();
    }
    return;
  }
  if (typing) return;

  if (game.mode === 'inventory') {
    if (e.code === 'KeyE' || e.code === 'Escape') { e.preventDefault(); closeInventory(); }
    return;
  }
  if (game.mode === 'paused') {
    if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
      e.preventDefault();
      if (e.code === 'Escape' && swallowNextEscape) { swallowNextEscape = false; return; }
      resumeGame();
    }
    return;
  }
  if (game.mode !== 'playing') return;

  const blockKeys = ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3'];
  if (blockKeys.includes(e.code)) e.preventDefault();

  if (e.code === 'Escape') { if (!e.repeat) pauseGame(); return; }
  if (e.code === 'KeyP') { if (!e.repeat) pauseGame(); return; }
  if (e.repeat) return;

  switch (e.code) {
    case 'KeyW': case 'KeyA': case 'KeyS': case 'KeyD':
    case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight':
    case 'ShiftLeft': case 'ShiftRight':
      input.keys.add(e.code); break;
    case 'Space': {
      const now = performance.now();
      if (now - lastSpaceTap < 290) { toggleFly(); lastSpaceTap = 0; }
      else lastSpaceTap = now;
      input.jumpHeld = true;
      break;
    }
    case 'KeyE': openInventory(); break;
    case 'KeyF': toggleFly(); break;
    case 'KeyT': cycleTime(); break;
    case 'KeyM': toggleMute(); break;
    case 'F3': toggleDebug(); break;
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5':
    case 'Digit6': case 'Digit7': case 'Digit8': case 'Digit9':
      selectSlot(Number(e.code.slice(5)) - 1); break;
    default: break;
  }
});
window.addEventListener('keyup', (e) => {
  input.keys.delete(e.code);
  if (e.code === 'Space') input.jumpHeld = false;
});

function toggleFly() {
  if (game.mode !== 'playing') return;
  player.fly = !player.fly;
  player.vy = 0;
  if (player.fly) player.onGround = false;
  updateFlyUI();
  showToast(player.fly ? 'Flying enabled — Space up, Shift down' : 'Flying disabled', 1700);
  audio.click(true);
  markDirty();
}
function updateFlyUI() {
  dom.flyChip.textContent = player.fly ? 'FLYING' : 'WALKING';
  dom.flyChip.classList.toggle('fly', player.fly);
  if (dom.touchFly) dom.touchFly.textContent = player.fly ? 'Walk' : 'Fly';
}
function toggleMute() {
  settings.muted = !settings.muted;
  audio.setMuted(settings.muted);
  saveSettings();
  updatePauseUI();
  showToast(settings.muted ? 'Sound muted' : 'Sound on', 1300);
}
function toggleDebug() {
  debugOn = !debugOn;
  dom.debug.classList.toggle('hidden', !debugOn);
  if (debugOn) updateDebug(true);
}
function updateDebug(force = false) {
  if (!debugOn || !world) return;
  const dirTxt = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'][Math.round(((-player.yaw % TAU + TAU) % TAU) / (Math.PI / 4)) % 8];
  dom.debug.textContent =
    `XYZ  ${player.x.toFixed(2)} / ${player.y.toFixed(2)} / ${player.z.toFixed(2)}\n` +
    `REGION  ${Math.floor((player.x + WORLD_HALF) / CHUNK)}, ${Math.floor((player.z + WORLD_HALF) / CHUNK)}\n` +
    `FACING  ${dirTxt}  yaw ${player.yaw.toFixed(2)}  pitch ${player.pitch.toFixed(2)}\n` +
    `TIME  ${formatClock(hoursOfDay())}  day ${dayNumber()}\n` +
    `FPS  ${fpsSmooth.toFixed(0)}   seed ${world.seedStr}\n` +
    `EDITS  mined ${game.stats.mined}  placed ${game.stats.placed}  mods ${world.mods.size}\n` +
    `TARGET  ${currentHit ? `${currentHit.x}, ${currentHit.y}, ${currentHit.z} · ${BLOCKS[currentHit.id].name}` : '—'}`;
}

// Mouse controls
const canvasTarget = canvas;
canvasTarget.addEventListener('contextmenu', (e) => e.preventDefault());
canvasTarget.addEventListener('mousedown', (e) => {
  if (game.mode !== 'playing') return;
  if (e.button === 0 || e.button === 1 || e.button === 2) e.preventDefault();
  audio.init();
  if (!pointerLocked && !isTouch) requestLock();
  if (e.button === 0) {
    input.left = true;
    refreshTarget();
    if (currentHit) startSwing(0.2);
  } else if (e.button === 2) {
    input.right = true;
    tryPlace();
  } else if (e.button === 1) {
    pickBlock();
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) input.left = false;
  if (e.button === 2) input.right = false;
});
document.addEventListener('mousemove', (e) => {
  if (game.mode !== 'playing' || isTouch) return;
  // With pointer lock, or as a fallback when locking is unavailable, use relative motion.
  const mx = clamp(e.movementX || 0, -140, 140);
  const my = clamp(e.movementY || 0, -140, 140);
  if (pointerLocked || !document.pointerLockElement) {
    const k = 0.0022 * settings.sensitivity;
    player.yaw -= mx * k;
    player.pitch = clamp(player.pitch - my * k, -1.52, 1.52);
  }
});
window.addEventListener('wheel', (e) => {
  if (game.mode !== 'playing') return;
  e.preventDefault();
  const dir = e.deltaY > 0 ? 1 : -1;
  selectSlot(game.selected + dir);
}, { passive: false });
window.addEventListener('blur', () => { releaseInputs(); });

// Touch controls
function isPlayingTouch() { return game.mode === 'playing' && isTouch; }
if (dom.stickZone) {
  const updateStick = (e) => {
    if (input.stickId !== e.pointerId) return;
    const r = dom.stickZone.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const max = r.width * 0.36;
    const len = Math.hypot(dx, dy);
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    dom.stickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.stickX = dx / max;
    input.stickY = -dy / max;
  };
  dom.stickZone.addEventListener('pointerdown', (e) => {
    if (!isPlayingTouch()) return;
    e.preventDefault();
    input.stickId = e.pointerId;
    try { dom.stickZone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    updateStick(e);
  });
  dom.stickZone.addEventListener('pointermove', updateStick);
  const endStick = (e) => {
    if (input.stickId !== e.pointerId) return;
    input.stickId = null; input.stickX = 0; input.stickY = 0;
    dom.stickKnob.style.transform = 'translate(0px, 0px)';
  };
  dom.stickZone.addEventListener('pointerup', endStick);
  dom.stickZone.addEventListener('pointercancel', endStick);
}

canvas.addEventListener('pointerdown', (e) => {
  if (!isPlayingTouch() || e.pointerType !== 'touch') return;
  audio.init();
  if (input.lookId !== null) return;
  input.lookId = e.pointerId; input.lookX = e.clientX; input.lookY = e.clientY;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (!isPlayingTouch() || input.lookId !== e.pointerId) return;
  const dx = e.clientX - input.lookX, dy = e.clientY - input.lookY;
  input.lookX = e.clientX; input.lookY = e.clientY;
  const k = 0.0052 * settings.sensitivity;
  player.yaw -= dx * k;
  player.pitch = clamp(player.pitch - dy * k, -1.52, 1.52);
});
const endLook = (e) => { if (input.lookId === e.pointerId) input.lookId = null; };
canvas.addEventListener('pointerup', endLook);
canvas.addEventListener('pointercancel', endLook);

function bindHoldButton(el, onDown, onUp, onCancel) {
  if (!el) return;
  el.addEventListener('pointerdown', (e) => {
    if (game.mode !== 'playing') return;
    e.preventDefault();
    audio.init();
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    onDown && onDown(e);
  });
  const up = (e) => { onUp && onUp(e); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', (e) => { (onCancel || onUp) && (onCancel || onUp)(e); });
  el.addEventListener('lostpointercapture', () => { onUp && onUp({}); });
}
bindHoldButton(dom.touchMine, () => { input.touchMine = true; refreshTarget(); if (currentHit) startSwing(0.2); }, () => { input.touchMine = false; });
bindHoldButton(dom.touchPlace, () => { input.touchPlace = true; placeCooldown = 0; tryPlace(); }, () => { input.touchPlace = false; });
bindHoldButton(dom.touchJump, () => {
  const now = performance.now();
  if (now - lastSpaceTap < 300) { toggleFly(); lastSpaceTap = 0; } else lastSpaceTap = now;
  input.jumpHeld = true;
}, () => { input.jumpHeld = false; });
dom.touchFly && dom.touchFly.addEventListener('click', () => { if (game.mode === 'playing') toggleFly(); });
dom.touchInv && dom.touchInv.addEventListener('click', () => { if (game.mode === 'playing') openInventory(); });

// UI buttons
dom.playBtn.addEventListener('click', handlePlay);
dom.newBtn.addEventListener('click', handleNewWorld);
dom.seedRandom.addEventListener('click', () => {
  dom.seedInput.value = randomSeed();
  dom.seedInput.focus();
  audio.click();
});
dom.hudMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); if (game.mode === 'playing') pauseGame(); });
dom.resumeBtn.addEventListener('click', resumeGame);
dom.quitBtn.addEventListener('click', quitToTitle);
dom.pauseNewBtn.addEventListener('click', () => {
  if (game.mode !== 'paused') return;
  loadNewWorld(randomSeed());
});
dom.timeButtons.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-time]');
  if (!b) return;
  setTimePreset(Number(b.dataset.time));
});
dom.timeButtons.querySelectorAll('button[data-time]').forEach((b) => b.classList.add('active'));
dom.volume.addEventListener('input', () => {
  settings.volume = clamp(Number(dom.volume.value) / 100, 0, 1);
  if (settings.volume > 0 && settings.muted) { settings.muted = false; audio.setMuted(false); }
  audio.init(); audio.setVolume(settings.volume);
  dom.volumeVal.textContent = Math.round(settings.volume * 100) + '%';
  saveSettings();
});
dom.volume.addEventListener('change', () => audio.click(true));
dom.sens.addEventListener('input', () => {
  settings.sensitivity = clamp(Number(dom.sens.value) / 100, 0.4, 2.2);
  dom.sensVal.textContent = Math.round(settings.sensitivity * 100) + '%';
  saveSettings();
});
dom.invClose.addEventListener('click', closeInventory);
dom.inventory.addEventListener('click', (e) => { if (e.target === dom.inventory) closeInventory(); });
dom.pause.addEventListener('click', (e) => { if (e.target === dom.pause) resumeGame(); });
dom.loading.addEventListener('contextmenu', (e) => e.preventDefault());

/* ---------------------------------------------------------
   First-person physics
   --------------------------------------------------------- */
const lookDir = new THREE.Vector3();
function getLookDir() {
  const cp = Math.cos(player.pitch);
  lookDir.set(-Math.sin(player.yaw) * cp, Math.sin(player.pitch), -Math.cos(player.yaw) * cp);
  return lookDir;
}
function eyePosition() {
  return { x: camera.position.x, y: camera.position.y, z: camera.position.z };
}
function refreshTarget() {
  if (!world) { currentHit = null; return null; }
  const d = getLookDir();
  const e = eyePosition();
  currentHit = world.raycastWorld(e.x, e.y, e.z, d.x, d.y, d.z, REACH);
  return currentHit;
}

function collidesAt(px, py, pz) {
  const minX = Math.floor(px - PLAYER_HALF), maxX = Math.floor(px + PLAYER_HALF - 1e-6);
  const minY = Math.floor(py), maxY = Math.floor(py + PLAYER_HEIGHT - 1e-5);
  const minZ = Math.floor(pz - PLAYER_HALF), maxZ = Math.floor(pz + PLAYER_HALF - 1e-6);
  for (let y = minY; y <= maxY; y++) {
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        if (isSolidBlock(world.getBlockWorld(x, y, z))) return true;
      }
    }
  }
  return false;
}
function moveAxis(axis, amount) {
  if (amount === 0) return false;
  player[axis] += amount;
  if (!collidesAt(player.x, player.y, player.z)) return false;
  if (axis === 'x') {
    if (amount > 0) player.x = Math.floor(player.x + PLAYER_HALF) - PLAYER_HALF - 1e-4;
    else player.x = Math.floor(player.x - PLAYER_HALF) + 1 + PLAYER_HALF + 1e-4;
    player.vx = 0;
  } else if (axis === 'z') {
    if (amount > 0) player.z = Math.floor(player.z + PLAYER_HALF) - PLAYER_HALF - 1e-4;
    else player.z = Math.floor(player.z - PLAYER_HALF) + 1 + PLAYER_HALF + 1e-4;
    player.vz = 0;
  } else {
    if (amount > 0) { player.y = Math.floor(player.y + PLAYER_HEIGHT) - PLAYER_HEIGHT - 1e-4; player.vy = 0; }
    else { player.y = Math.floor(player.y) + 1 + 1e-4; player.vy = 0; return true; }
  }
  return false;
}
function movePlayer(dx, dy, dz) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.22));
  const sx = dx / steps, sy = dy / steps, sz = dz / steps;
  let landed = false;
  for (let i = 0; i < steps; i++) {
    moveAxis('x', sx);
    moveAxis('z', sz);
    if (sy !== 0) { if (moveAxis('y', sy) && sy < 0) landed = true; }
  }
  return landed;
}
function topSurfaceY(x, z) {
  const lx = Math.floor(x) + WORLD_HALF, lz = Math.floor(z) + WORLD_HALF;
  if (lx < 0 || lz < 0 || lx >= WORLD_SIZE || lz >= WORLD_SIZE) return SEA_LEVEL;
  return world.terrainH[lz * WORLD_SIZE + lx];
}
function respawnPlayer() {
  player.x = world.spawn.x; player.y = world.spawn.y; player.z = world.spawn.z;
  player.vx = player.vy = player.vz = 0; player.fly = false; player.onGround = false;
  updateFlyUI();
  showToast('Whoops — back on solid ground', 2000);
}

function updatePlayer(dt) {
  const k = input.keys;
  const kF = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
  const kR = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
  let fwd = clamp(kF + input.stickY, -1, 1);
  let right = clamp(kR + input.stickX, -1, 1);
  const mag = Math.hypot(fwd, right);
  if (mag > 1) { fwd /= mag; right /= mag; }
  const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
  // forward = (-sin yaw, 0, -cos yaw), right = (cos yaw, 0, -sin yaw)
  const wishX = -sy * fwd + cy * right;
  const wishZ = -cy * fwd - sy * right;
  const moving = mag > 0.03;
  const shift = k.has('ShiftLeft') || k.has('ShiftRight');

  const feetY = player.y + 0.15;
  const inWaterNow = world.getBlockWorld(player.x, feetY, player.z) === B.WATER;
  if (inWaterNow && !wasInWater && player.vy < -2) audio.splash();
  player.inWater = inWaterNow;
  wasInWater = inWaterNow;

  let targetVX = 0, targetVZ = 0;
  if (player.fly) {
    const sp = FLY_SPEED;
    targetVX = wishX * sp; targetVZ = wishZ * sp;
    const damp = 1 - Math.exp(-10 * dt);
    player.vx += (targetVX - player.vx) * damp;
    player.vz += (targetVZ - player.vz) * damp;
    const vyTarget = (input.jumpHeld ? 1 : 0) - (shift ? 1 : 0);
    player.vy += (vyTarget * 8.2 - player.vy) * (1 - Math.exp(-10 * dt));
    player.onGround = false;
  } else if (inWaterNow) {
    const sp = 2.9;
    targetVX = wishX * sp; targetVZ = wishZ * sp;
    const damp = 1 - Math.exp(-5 * dt);
    player.vx += (targetVX - player.vx) * damp;
    player.vz += (targetVZ - player.vz) * damp;
    player.vy -= 7.5 * dt;
    if (player.vy < -2.8) player.vy = -2.8;
    if (input.jumpHeld) {
      player.vy += 30 * dt;
      if (player.vy > 4.4) player.vy = 4.4;
    }
  } else {
    const sprinting = shift && fwd > 0.1 && player.onGround;
    const sp = sprinting ? SPRINT_SPEED : WALK_SPEED;
    targetVX = wishX * sp; targetVZ = wishZ * sp;
    const rate = player.onGround ? 13 : 3.6;
    const damp = 1 - Math.exp(-rate * dt);
    player.vx += (targetVX - player.vx) * damp;
    player.vz += (targetVZ - player.vz) * damp;
    player.vy -= GRAVITY * dt;
    if (player.vy < -52) player.vy = -52;
    if (input.jumpHeld && player.onGround) {
      player.vy = JUMP_V;
      player.onGround = false;
      audio.jump();
    }
  }

  if (!player.fly && !inWaterNow && shift && fwd > 0.1) player.sprinting = true; else player.sprinting = false;

  const wasGround = player.onGround;
  const fallSpeed = player.vy;
  const landed = movePlayer(player.vx * dt, player.vy * dt, player.vz * dt);
  if (landed) {
    player.onGround = true;
    if (!inWaterNow && !player.fly && fallSpeed < -5) audio.land();
  } else if (player.vy !== 0) {
    player.onGround = false;
  } else if (!inWaterNow && !player.fly) {
    // Probe the ground right below when stationary.
    player.onGround = collidesAt(player.x, player.y - 0.02, player.z);
  }
  if (!player.fly && !inWaterNow && fallSpeed < -14 && landed) audio.land();

  // Keep the player inside the island bounds (soft invisible shoreline barrier).
  const lim = WORLD_HALF - 1.2;
  if (player.x > lim) { player.x = lim; player.vx = 0; }
  if (player.x < -lim) { player.x = -lim; player.vx = 0; }
  if (player.z > lim) { player.z = lim; player.vz = 0; }
  if (player.z < -lim) { player.z = -lim; player.vz = 0; }
  if (player.y < -12) respawnPlayer();

  // Footsteps + head bob
  const hSpeed = Math.hypot(player.vx, player.vz);
  const walking = player.onGround && hSpeed > 0.7 && !player.fly;
  if (walking) {
    stepDist += hSpeed * dt;
    bobPhase += dt * hSpeed * 1.75;
    const stride = player.sprinting ? 2.65 : 2.05;
    if (stepDist >= stride) {
      stepDist = 0;
      const below = world.getBlockWorld(player.x, player.y - 0.12, player.z);
      audio.step(BLOCKS[below] ? BLOCKS[below].sound : 'grass');
    }
  } else {
    stepDist = Math.min(stepDist, 1.2);
  }
  bobAmt += ((walking ? 1 : 0) - bobAmt) * Math.min(1, dt * 6.5);

  // Camera position + orientation
  const bobY = Math.sin(bobPhase * 2) * 0.032 * bobAmt;
  const bobX = Math.cos(bobPhase) * 0.023 * bobAmt;
  camera.position.set(
    player.x + cy * bobX,
    player.y + EYE + bobY,
    player.z - sy * bobX
  );
  camera.rotation.set(player.pitch, player.yaw, 0);

  // Underwater state
  const eyeBlock = world.getBlockWorld(camera.position.x, camera.position.y, camera.position.z);
  player.eyeInWater = eyeBlock === B.WATER;
  document.body.dataset.underwater = player.eyeInWater ? 'true' : 'false';

  // FOV feel (sprint / fly)
  const baseFov = 75;
  const targetFov = baseFov + (player.fly ? 2 : 0) + (player.sprinting ? 4.5 : 0);
  if (Math.abs(camera.fov - targetFov) > 0.02) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 7);
    camera.updateProjectionMatrix();
  }
}

/* ---------------------------------------------------------
   Interaction: mining, placing, particles, hand swing
   --------------------------------------------------------- */
function startSwing(d = 0.24) { swingDur = d; swingT = d; }

function spawnBlockParticles(x, y, z, colorHex, count = 10, power = 2.8) {
  for (let i = 0; i < count; i++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % MAX_PARTICLES;
    p.life = p.max = 0.45 + Math.random() * 0.45;
    p.x = x + (Math.random() - 0.5) * 0.72;
    p.y = y + (Math.random() - 0.5) * 0.72;
    p.z = z + (Math.random() - 0.5) * 0.72;
    const a = Math.random() * TAU, up = 0.6 + Math.random() * 1.0;
    p.vx = Math.cos(a) * power * (0.35 + Math.random() * 0.65);
    p.vz = Math.sin(a) * power * (0.35 + Math.random() * 0.65);
    p.vy = power * up * 0.72;
    p.size = 0.065 + Math.random() * 0.09;
    p.rx = Math.random() * TAU; p.ry = Math.random() * TAU; p.spin = (Math.random() - 0.5) * 9;
    tmpColor.setHex(colorHex);
    const shade = 0.82 + Math.random() * 0.3;
    particleMesh.setColorAt(particles.indexOf(p), tmpColor.multiplyScalar(shade));
  }
  particleMesh.instanceColor.needsUpdate = true;
}
function updateParticles(dt) {
  let any = false;
  for (let i = 0; i < MAX_PARTICLES; i++) {
    const p = particles[i];
    if (p.life <= 0) continue;
    any = true;
    p.life -= dt;
    if (p.life <= 0) {
      dummy.position.set(0, -100, 0); dummy.scale.setScalar(0.0001); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      particleMesh.setMatrixAt(i, dummy.matrix);
      continue;
    }
    p.vy -= 15 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.04) { p.y = 0.04; p.vy *= -0.28; p.vx *= 0.6; p.vz *= 0.6; }
    p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
    const s = p.size * Math.min(1, (p.life / p.max) * 2.4);
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.rx, p.ry, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    particleMesh.setMatrixAt(i, dummy.matrix);
  }
  particleMesh.instanceMatrix.needsUpdate = any || particleMesh.userData.wasAny;
  particleMesh.userData.wasAny = any;
}

function playerIntersectsBlock(x, y, z) {
  return (
    player.x + PLAYER_HALF > x && player.x - PLAYER_HALF < x + 1 &&
    player.y + PLAYER_HEIGHT > y && player.y < y + 1 &&
    player.z + PLAYER_HALF > z && player.z - PLAYER_HALF < z + 1
  );
}

function breakTarget(hit) {
  if (!hit || !world) return;
  const def = BLOCKS[hit.id];
  if (!isFinite(def.breakTime)) return;
  const cx = hit.x + 0.5, cy = hit.y + (def.plant ? 0.42 : 0.5), cz = hit.z + 0.5;
  const removed = world.breakBlockWorld(hit.x, hit.y, hit.z);
  if (!removed) return;
  spawnBlockParticles(cx, cy, cz, def.color, def.plant ? 6 : 12, def.plant ? 1.8 : 2.9);
  game.stats.mined++;
  updateStatsUI();
  audio.breakBlock(def.sound);
  startSwing(0.22);
  currentHit = null;
  markDirty();
}

function tryPlace() {
  if (!world || game.mode !== 'playing') return;
  placeCooldown = 0.2;
  const hit = refreshTarget();
  if (!hit) return;
  const x = hit.px, y = hit.py, z = hit.pz;
  if (!world.inBoundsWorld(x, y, z)) return;
  const id = game.hotbar[game.selected];
  const def = BLOCKS[id];
  if (!def || !def.placeable) return;
  const existing = world.getBlockWorld(x, y, z);
  if (!(existing === B.AIR || existing === B.WATER || isPlantBlock(existing))) return;
  if (def.solid && playerIntersectsBlock(x, y, z)) {
    showToast('Too close — step back to place that block', 1300);
    return;
  }
  if (def.plant) {
    const below = world.getBlockWorld(x, y - 1, z);
    if (!isSolidBlock(below) || below === B.LEAVES) return;
  }
  if (def.plant && existing !== B.AIR && existing !== B.WATER && !isPlantBlock(existing)) return;
  if (!world.placeBlockWorld(x, y, z, id)) return;
  spawnBlockParticles(x + 0.5, y + (def.plant ? 0.4 : 0.5), z + 0.5, def.color, 4, 1.5);
  audio.place(def.sound);
  startSwing(0.2);
  game.stats.placed++;
  updateStatsUI();
  markDirty();
  currentHit = null;
}

function pickBlock() {
  const hit = refreshTarget();
  if (!hit) return;
  const id = hit.id;
  if (!BLOCKS[id] || !BLOCKS[id].placeable) return;
  const existing = game.hotbar.indexOf(id);
  if (existing >= 0) { selectSlot(existing); showItemName(BLOCKS[id].name); return; }
  game.hotbar[game.selected] = id;
  refreshHotbarUI(); updateHeldItem();
  showItemName(BLOCKS[id].name);
  markDirty();
  audio.select();
}

function updateInteraction(dt) {
  if (!world) return;
  placeCooldown = Math.max(0, placeCooldown - dt);
  const hit = refreshTarget();
  if (hit && !BLOCKS[hit.id].plant) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    highlight.scale.set(1, 1, 1);
  } else if (hit && BLOCKS[hit.id].plant) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    highlight.scale.set(0.86, 1, 0.86);
  } else {
    highlight.visible = false;
  }
  dom.crosshair.classList.toggle('targeting', !!hit);

  const wantMine = (input.left || input.touchMine) && game.mode === 'playing';
  if (wantMine && hit && isFinite(BLOCKS[hit.id].breakTime)) {
    if (!mining || mining.x !== hit.x || mining.y !== hit.y || mining.z !== hit.z) {
      mining = { x: hit.x, y: hit.y, z: hit.z, id: hit.id, progress: 0, stage: -1, swingTimer: 0 };
    }
    const def = BLOCKS[hit.id];
    mining.progress += dt / Math.max(0.05, def.breakTime);
    const stage = Math.min(4, Math.floor(mining.progress * 5));
    if (stage !== mining.stage) {
      mining.stage = stage;
      if (!def.plant) {
        crackMat.map = crackTextures[stage];
        crackMat.needsUpdate = true;
        crackMesh.visible = true;
        crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      }
    }
    dom.breakBar.classList.add('show');
    dom.breakFill.style.width = Math.min(100, mining.progress * 100).toFixed(0) + '%';
    mining.swingTimer -= dt;
    if (mining.swingTimer <= 0) { mining.swingTimer = 0.23; startSwing(0.2); }
    if (mining.progress >= 1) {
      const target = { ...hit };
      breakTarget(target);
      mining = null;
      crackMesh.visible = false;
      dom.breakBar.classList.remove('show');
    }
  } else {
    mining = null;
    crackMesh.visible = false;
    dom.breakBar.classList.remove('show');
  }

  if ((input.right || input.touchPlace) && placeCooldown <= 0) tryPlace();
}

/* ---------------------------------------------------------
   Sky, clock, camera modes and hand animation
   --------------------------------------------------------- */
function updateClockUI() {
  const hours = hoursOfDay();
  const day = dayNumber();
  const a = ((hours - 6) / 24) * TAU;
  const elev = Math.sin(a);
  const phase = elev > 0.22 ? 'day' : elev > -0.1 ? 'dusk' : 'night';
  const str = `Day ${day} · ${formatClock(hours)}`;
  if (str !== lastClockStr || dom.clockText.textContent !== str) {
    lastClockStr = str;
    dom.clockText.textContent = str;
    dom.clockChip.classList.toggle('night', phase === 'night');
    dom.clockChip.classList.toggle('dusk', phase === 'dusk');
  }
}
function updateCoordsUI() {
  const str = `X ${Math.floor(player.x)} · Y ${Math.floor(player.y)} · Z ${Math.floor(player.z)}`;
  if (str !== lastCoordsStr) { lastCoordsStr = str; dom.coords.textContent = str; }
}
function updateMenuCamera(dt) {
  panoAngle += dt * 0.018;
  const cx = -2, cz = -3;
  const radius = 34 + Math.sin(panoAngle * 0.7) * 3;
  const angle = panoAngle;
  const tx = cx + Math.cos(angle) * radius;
  const tz = cz + Math.sin(angle) * radius;
  const ty = 26.5 + Math.sin(panoAngle * 0.45) * 2.2;
  camera.position.set(tx, ty, tz);
  camera.lookAt(cx - 2, 17.5, cz - 3);
}
function updateHand(dt) {
  if (swingT > 0) swingT = Math.max(0, swingT - dt);
  const t = swingT > 0 ? 1 - swingT / swingDur : 0;
  const s = swingT > 0 ? Math.sin(Math.min(1, t) * Math.PI) : 0;
  const idle = Math.sin(elapsed * 1.5) * 0.008;
  const bob = bobAmt;
  const x = HAND_BASE.x + Math.cos(bobPhase) * 0.014 * bob - s * 0.1;
  const y = HAND_BASE.y - Math.abs(Math.sin(bobPhase)) * 0.02 * bob + idle - s * 0.14;
  const z = HAND_BASE.z + s * 0.08;
  handMesh.position.set(x, y, z);
  handMesh.rotation.set(HAND_BASE.rx - s * 0.88 + player.pitch * 0.06, HAND_BASE.ry + s * 0.25, HAND_BASE.rz + s * 0.3);
  handMesh.scale.setScalar(HAND_BASE.scale + s * 0.025);
}

/* ---------------------------------------------------------
   Main loop
   --------------------------------------------------------- */
let lastTime = performance.now();
let saveAccum = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (!world) { lastTime = now; return; }
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!(dt > 0)) dt = 0.016;
  dt = Math.min(dt, 0.05);
  elapsed += dt;
  fpsSmooth += (1 / Math.max(0.001, dt) - fpsSmooth) * 0.05;

  if (game.mode === 'playing') {
    game.totalTime += dt * (24 / DAY_LENGTH);
    updatePlayer(dt);
    updateInteraction(dt);
    updateHand(dt);
    updateClockUI();
    updateCoordsUI();
    updateFlyUIIfNeeded();
    // ambient critters + footsteps etc.
    const h = hoursOfDay();
    audio.ambientTick(dt, h > 5.6 && h < 18.2, true);
    autoSaveAccum += dt;
    if (saveDirty) {
      saveAccum += dt;
      if (saveAccum > 3.0) { saveAccum = 0; autoSaveAccum = 0; persist(false); }
    } else if (autoSaveAccum > 12) {
      autoSaveAccum = 0;
      persist(false);
    }
    if (debugOn) { debugAccum += dt; if (debugAccum > 0.15) { debugAccum = 0; updateDebug(true); } }
  } else if (game.mode === 'menu' || game.mode === 'loading') {
    if (game.mode === 'menu') {
      updateMenuCamera(dt);
      updateClockUI();
    }
  }

  // World visuals
  updateParticles(dt);
  mobs && mobs.update(dt, player);
  const hours = hoursOfDay();
  sky.update(hours, camera.position, dt, game.mode === 'playing' && player.eyeInWater, elapsed);
  if (world.ocean) {
    world.waterTex.offset.x = (world.waterTex.offset.x + dt * 0.006) % 1;
    world.waterTex.offset.y = (world.waterTex.offset.y + dt * 0.003) % 1;
  }

  renderer.clear();
  renderer.render(scene, camera);
  if (game.mode === 'playing' && handMesh.visible) {
    renderer.clearDepth();
    renderer.render(handScene, handCam);
  }
}

let flyLabelCache = '';
function updateFlyUIIfNeeded() {
  const want = player.fly ? 'FLYING' : 'WALKING';
  if (want !== flyLabelCache) {
    flyLabelCache = want;
    dom.flyChip.textContent = want;
    dom.flyChip.classList.toggle('fly', player.fly);
    if (dom.touchFly) dom.touchFly.textContent = player.fly ? 'Walk' : 'Fly';
  }
}

/* ---------------------------------------------------------
   Resize + lifecycle
   --------------------------------------------------------- */
function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  handCam.aspect = w / h;
  handCam.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

window.addEventListener('beforeunload', () => {
  if (startedOnce && world && (game.mode === 'playing' || game.mode === 'paused' || game.mode === 'inventory')) {
    persist(false);
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch { /* ignore */ } }
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.mode === 'playing') {
    persist(false);
    if (!pointerLocked) releaseInputs();
  }
});

/* ---------------------------------------------------------
   Boot
   --------------------------------------------------------- */
function boot() {
  setupHotbarUI();
  setupInventoryUI();
  if (isTouch) {
    const help = $('inv-help');
    help.innerHTML = 'Tap a block to load it into hotbar slot <b id="inv-slot-num">1</b>. Close this panel, then tap <b>PLACE</b> to place it. Tap a hotbar slot to choose where the next block goes.';
    dom.invSlotNum = $('inv-slot-num');
  }
  updateHeldItem();
  updateFlyUI();
  const saved = readSave();
  const previewSeed = saved ? saved.seed : DEFAULT_SEED;
  try {
    buildWorld(previewSeed, saved);
    hasSave = !!saved;
    if (saved) {
      // Restore time/hotbar already applied by buildWorld; keep this world as the menu panorama.
    }
    showMenu();
    updatePauseUI();
  } catch (err) {
    console.error('Boot failure', err);
    dom.loadingSub.textContent = 'Could not start: ' + (err && err.message ? err.message : err);
    return;
  }
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

// Small inspection hook (handy for automated checks and debugging in the console).
window.__mc3d = {
  get world() { return world; },
  get player() { return player; },
  get mobs() { return mobs; },
  get hit() { return currentHit; },
  get scene() { return scene; },
  get camera() { return camera; },
  get renderer() { return renderer; },
  game, input, sky,
};

// Let the loading screen paint before doing the heavy terrain generation.
setTimeout(boot, 60);
