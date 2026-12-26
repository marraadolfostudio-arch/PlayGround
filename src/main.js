import * as THREE from '../vendor/three.module.js';

/* =========================================================
   2065 — ULTIMO DEMONE
   Un demone con sentimenti umani. Solo una spada. Una metropoli morta.
   ========================================================= */

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

const dom = {
  app: $('app'), intro: $('intro'), screen: $('screen'), hud: $('hud'),
  remaining: $('remaining'), pips: $('pips'), timer: $('timer'),
  healthFill: $('health-fill'), healthNum: $('health-num'), dashFill: $('dash-fill'), dashState: $('dash-state'),
  hint: $('hint'), toast: $('toast'), hurt: $('hurt'),
  screenKicker: $('screen-kicker'), screenTitle: $('screen-title'), screenText: $('screen-text'),
  screenStats: $('screen-stats'), screenEl: $('screen'),
  resumeBtn: $('resume-btn'), restartBtn: $('restart-btn'), startBtn: $('start-btn'),
};

const TOTAL_ENEMIES = 8;
const PLAYER_SPEED = 5.4;
const ATTACK_DURATION = 0.42;
const ATTACK_COOLDOWN = 0.26;
const DASH_COOLDOWN = 1.15;
const DASH_TIME = 0.2;
const BOUNDS = { xMin: -56, xMax: 56, zMin: -10.6, zMax: 6.5 };

/* ---------------------------------------------------------
   Renderer / scene / camera
   --------------------------------------------------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.6);
renderer.setPixelRatio(basePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
renderer.outputColorSpace = THREE.SRGBColorSpace;
dom.app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x131b29);
scene.fog = new THREE.FogExp2(0x172131, 0.0095);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 420);
camera.position.set(-2, 4.6, -3.5);
function fitCameraFov() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  camera.fov = aspect < 0.8 ? 60 : 48;
  camera.updateProjectionMatrix();
}
fitCameraFov();

/* ---------------------------------------------------------
   Deterministic helpers
   --------------------------------------------------------- */
function makeCanvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

const glowCache = {};
function glowTexture(hex) {
  if (glowCache[hex]) return glowCache[hex];
  const col = new THREE.Color(hex);
  const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
  const tex = makeCanvasTexture(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.22, `rgba(${r},${g},${b},0.9)`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},0.32)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  });
  glowCache[hex] = tex;
  return tex;
}

function makeGlowSprite(hex, scale) {
  const mat = new THREE.SpriteMaterial({
    map: glowTexture(hex), color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.85,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.setScalar(scale);
  return sprite;
}

/* ---------------------------------------------------------
   Audio — piccolo synth procedurale (nessun asset esterno)
   --------------------------------------------------------- */
const Sound = (() => {
  let ctx = null, master = null, noiseBuffer = null, muted = false;
  let droneGain = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.38;
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      startDrone();
      if (ctx.state === 'suspended') ctx.resume();
    } catch (err) { ctx = null; }
  }

  function tone(freq, dur, type = 'sine', vol = 0.15, slide = null, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.04);
  }

  function noise(dur, vol, freq = 800, q = 1, delay = 0, sweepTo = null) {
    if (!ctx || muted || !noiseBuffer) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.value = q;
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(30, sweepTo), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t); src.stop(t + dur + 0.05);
  }

  function startDrone() {
    const g = ctx.createGain(); g.gain.value = 0.055;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 170; lp.Q.value = 0.7;
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 49;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 73.6;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o2.connect(g2); g2.connect(lp);
    o1.connect(lp); lp.connect(g); g.connect(master);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.02;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.start(); o2.start(); lfo.start();
    droneGain = g;
  }

  return {
    init,
    toggleMute() {
      muted = !muted;
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.38, ctx.currentTime, 0.04);
      return muted;
    },
    isMuted() { return muted; },
    start() { tone(55, 0.9, 'sine', 0.28, 110); tone(82, 0.7, 'triangle', 0.08, 164, 0.05); noise(0.7, 0.14, 240, 0.8, 0, 70); },
    swing() { noise(0.2, 0.34, 1100, 1.3, 0, 240); tone(320, 0.14, 'sawtooth', 0.05, 110); },
    hit(crit) {
      tone(crit ? 170 : 120, 0.16, 'square', crit ? 0.2 : 0.15, 45);
      noise(crit ? 0.2 : 0.13, 0.42, crit ? 900 : 620, 1);
      if (crit) tone(880, 0.09, 'triangle', 0.1, 1320, 0.02);
    },
    hurt() { tone(180, 0.3, 'sawtooth', 0.22, 62); noise(0.16, 0.3, 320, 0.9); },
    growl() { tone(88, 0.32, 'sawtooth', 0.09, 140); noise(0.22, 0.12, 180, 1.2); },
    dash() { noise(0.24, 0.26, 1900, 0.8, 0, 430); tone(520, 0.16, 'sine', 0.06, 180); },
    death() { tone(230, 0.5, 'sawtooth', 0.17, 38); noise(0.42, 0.3, 300, 0.8, 0, 90); tone(90, 0.6, 'sine', 0.16, 42, 0.08); },
    pickup() { tone(660, 0.1, 'sine', 0.13); tone(880, 0.12, 'sine', 0.12, null, 0.07); tone(1320, 0.2, 'sine', 0.1, null, 0.14); },
    ui() { tone(440, 0.07, 'triangle', 0.1); },
    win() { [220, 277, 330, 440, 554, 660, 880].forEach((f, i) => tone(f, 0.7, 'sine', 0.13, null, i * 0.12)); noise(1.1, 0.08, 1600, 0.6, 0.2, 300); },
    lose() { [220, 164, 123, 82, 55].forEach((f, i) => tone(f, 0.9, 'sawtooth', 0.12, f * 0.82, i * 0.16)); },
  };
})();

/* ---------------------------------------------------------
   Sky, moon, lights
   --------------------------------------------------------- */
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(190, 24, 14),
  new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 low = vec3(0.34, 0.17, 0.13);
        vec3 mid = vec3(0.075, 0.095, 0.16);
        vec3 high = vec3(0.018, 0.028, 0.062);
        vec3 col = mix(low, mid, smoothstep(0.42, 0.58, h));
        col = mix(col, high, smoothstep(0.58, 0.96, h));
        vec3 sunDir = normalize(vec3(-0.34, 0.24, -1.0));
        float glow = pow(max(dot(d, sunDir), 0.0), 10.0);
        col += vec3(0.55, 0.20, 0.10) * glow * 0.65;
        float band = smoothstep(0.48, 0.62, h) * (1.0 - smoothstep(0.62, 0.8, h));
        col += vec3(0.10, 0.05, 0.035) * band;
        // stars
        vec3 g = floor(d * 140.0);
        float s = step(0.9972, hash(g));
        col += vec3(0.7, 0.8, 1.0) * s * smoothstep(0.18, 0.4, d.y) * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
);
scene.add(sky);

const moonDisc = new THREE.Mesh(new THREE.SphereGeometry(6.5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc9ae, fog: false }));
moonDisc.position.set(-44, 36, -128);
scene.add(moonDisc);
const moonHalo = makeGlowSprite(0xff8a5c, 62);
moonHalo.position.copy(moonDisc.position);
moonHalo.material.fog = false;
moonHalo.material.opacity = 0.55;
scene.add(moonHalo);

const hemi = new THREE.HemisphereLight(0x9db3d8, 0x3a2520, 1.85);
scene.add(hemi);

const moonLight = new THREE.DirectionalLight(0xbccbee, 2.7);
moonLight.position.set(-22, 34, 14);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(1024, 1024);
moonLight.shadow.camera.left = -30;
moonLight.shadow.camera.right = 30;
moonLight.shadow.camera.top = 30;
moonLight.shadow.camera.bottom = -30;
moonLight.shadow.camera.near = 1;
moonLight.shadow.camera.far = 110;
moonLight.shadow.bias = -0.0008;
scene.add(moonLight);
scene.add(moonLight.target);

const rimLight = new THREE.DirectionalLight(0xff7348, 0.95);
rimLight.position.set(26, 10, 22);
scene.add(rimLight);

/* ---------------------------------------------------------
   Shared materials
   --------------------------------------------------------- */
const M = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1b1e25, roughness: 0.86, metalness: 0.25 }),
  darker: new THREE.MeshStandardMaterial({ color: 0x0f1116, roughness: 0.9, metalness: 0.2 }),
  concrete: new THREE.MeshStandardMaterial({ color: 0x3d4047, roughness: 0.95 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x555b64, roughness: 0.5, metalness: 0.75 }),
  rust: new THREE.MeshStandardMaterial({ color: 0x5c2d1f, roughness: 0.92, metalness: 0.25 }),
  burnt: new THREE.MeshStandardMaterial({ color: 0x29231f, roughness: 0.96, metalness: 0.1 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.95 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x10202c, roughness: 0.2, metalness: 0.7, emissive: 0x06131c, emissiveIntensity: 0.7 }),
  tire: new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.95 }),
  lampCyan: new THREE.MeshBasicMaterial({ color: 0xbdefff }),
  lampWarm: new THREE.MeshBasicMaterial({ color: 0xffcf8e }),
  pole: new THREE.MeshStandardMaterial({ color: 0x232730, roughness: 0.6, metalness: 0.6 }),
};

function meshOf(geo, mat, parent, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* ---------------------------------------------------------
   Street & city
   --------------------------------------------------------- */
const world = new THREE.Group();
scene.add(world);

// Base ground far outside
const baseGround = new THREE.Mesh(
  new THREE.PlaneGeometry(360, 360),
  new THREE.MeshStandardMaterial({ color: 0x0c0f15, roughness: 1 })
);
baseGround.rotation.x = -Math.PI / 2;
baseGround.position.y = -0.04;
world.add(baseGround);

// Asphalt texture
const asphaltTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
  ctx.fillStyle = '#272d37';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) {
    const v = 28 + Math.floor(Math.random() * 52);
    ctx.fillStyle = `rgba(${v},${v + 2},${v + 6},${Math.random() * 0.5})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 2 + 0.5, Math.random() * 2 + 0.5);
  }
  // cracks
  ctx.strokeStyle = 'rgba(5,6,9,0.65)';
  for (let i = 0; i < 12; i++) {
    ctx.lineWidth = Math.random() * 1.6 + 0.4;
    ctx.beginPath();
    let x = Math.random() * w, y = Math.random() * h;
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 46; y += (Math.random() - 0.5) * 46; ctx.lineTo(x, y); }
    ctx.stroke();
  }
}, [20, 5]);

const street = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 28),
  new THREE.MeshStandardMaterial({ map: asphaltTex, color: 0xc6ccd6, roughness: 0.9, metalness: 0.1 })
);
street.rotation.x = -Math.PI / 2;
street.receiveShadow = true;
world.add(street);

// Sidewalks + curbs
const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x33373f, roughness: 0.96 });
const curbMat = new THREE.MeshStandardMaterial({ color: 0x494d56, roughness: 0.9 });
for (const side of [-1, 1]) {
  const sw = meshOf(new THREE.BoxGeometry(136, 0.24, 3.5), sidewalkMat, world, 0, 0.12, side * 13.65, false);
  sw.receiveShadow = true;
  meshOf(new THREE.BoxGeometry(136, 0.32, 0.3), curbMat, world, 0, 0.16, side * 11.86, false);
}
// Road markings
const dashMat = new THREE.MeshBasicMaterial({ color: 0x8d8465 });
for (let x = -68; x <= 68; x += 8) {
  meshOf(new THREE.BoxGeometry(2.8, 0.012, 0.14), dashMat, world, x, 0.015, 0, false);
  meshOf(new THREE.BoxGeometry(2.8, 0.012, 0.14), dashMat, world, x, 0.015, 0.35, false);
}
// Crosswalk near spawn
const zebraMat = new THREE.MeshBasicMaterial({ color: 0x7d7f7c });
for (let z = -9.6; z <= 9.6; z += 1.7) {
  const stripe = meshOf(new THREE.BoxGeometry(3.3, 0.014, 0.62), zebraMat, world, -7.5, 0.016, z, false);
  stripe.material.opacity = 0.75; stripe.material.transparent = true;
}
// Window buckets for instancing
const windowBuckets = { dark: [], red: [], cyan: [], amber: [] };
const buildingMats = [0x3a4050, 0x464b59, 0x353b49, 0x4b4146, 0x333945, 0x3f444f].map(
  (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.94, metalness: 0.04 })
);
const roofMat = new THREE.MeshStandardMaterial({ color: 0x171a21, roughness: 0.95 });
const neonSigns = [];
const signTextsV = ['NON ENTRARE', 'SETTORE 07', 'QUARANTENA', 'SILENZIO', 'ZONA ROSSA', 'OSPEDALE', '2065', 'USCITA'];
const signPalette = ['#ff5b3d', '#79e4f5', '#ffb45e', '#ff6b6b', '#8ff0d4'];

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
    ctx.font = 'bold 72px "Courier New", monospace';
    if (vertical) {
      const chars = [...text.replace(/\s/g, '')];
      const step = (h - 70) / chars.length;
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

function makeSign(text, color, vertical, parent, x, y, z, ry) {
  const tex = signTexture(text, color, vertical);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 1.22 : 4.8, vertical ? 4.9 : 1.15), mat);
  sign.position.set(x, y, z);
  sign.rotation.y = ry;
  parent.add(sign);
  neonSigns.push({ mat, phase: Math.random() * 10, broken: Math.random() < 0.45 });
  return sign;
}

function addWindowMatrix(bucket, x, y, z, ry, sx = 1, sy = 1) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(sx, sy, 1)
  );
  windowBuckets[bucket].push(m);
}

function addBuilding(side, x, w, h, d, idx) {
  const frontZ = side === 'north' ? -15.3 : 15.3;
  const cz = side === 'north' ? frontZ - d / 2 : frontZ + d / 2;
  const mat = buildingMats[Math.floor(Math.random() * buildingMats.length)];
  const b = meshOf(new THREE.BoxGeometry(w, h, d), mat, world, x, h / 2, cz);
  // ledge
  meshOf(new THREE.BoxGeometry(w + 0.3, 0.45, d + 0.3), M.concrete, world, x, h + 0.1, cz).receiveShadow = true;
  // collapsed crown slabs
  const slabs = 1 + Math.floor(Math.random() * 2);
  for (let s = 0; s < slabs; s++) {
    const sw = w * rand(0.35, 0.75), sh = rand(0.5, 1.5), sd = d * rand(0.4, 0.8);
    const slab = meshOf(new THREE.BoxGeometry(sw, sh, sd), roofMat, world, x + rand(-w * 0.22, w * 0.22), h + 0.5 + s * 0.45, cz + rand(-d * 0.2, d * 0.2));
    slab.rotation.z = rand(-0.24, 0.24);
    slab.rotation.x = rand(-0.14, 0.14);
  }
  // antenna / water tank
  if (Math.random() < 0.5) {
    meshOf(new THREE.BoxGeometry(0.1, rand(3, 6), 0.1), M.pole, world, x + rand(-w * 0.25, w * 0.25), h + 2.2, cz + rand(-d * 0.2, d * 0.2));
  }
  // windows on street facade
  const faceDir = side === 'north' ? 1 : -1;
  const ry = side === 'north' ? 0 : Math.PI;
  const cols = Math.max(2, Math.floor((w - 1.8) / 2.05));
  const startX = x - ((cols - 1) * 2.05) / 2;
  for (let y = 3.3; y < h - 1.2; y += 2.65) {
    for (let c = 0; c < cols; c++) {
      if (Math.random() < 0.26) continue;
      const r = Math.random();
      let bucket = 'dark';
      if (r > 0.94) bucket = 'red';
      else if (r > 0.895) bucket = 'cyan';
      else if (r > 0.82) bucket = 'amber';
      addWindowMatrix(bucket, startX + c * 2.05, y, frontZ + faceDir * 0.035, ry);
    }
  }
  // sign on some buildings
  if (idx % 2 === 0 || Math.random() < 0.35) {
    const vertical = Math.random() < 0.55;
    const text = signTextsV[(idx + (side === 'north' ? 0 : 3)) % signTextsV.length];
    const color = signPalette[Math.floor(Math.random() * signPalette.length)];
    const sx = x + rand(-w * 0.28, w * 0.28);
    if (vertical) {
      makeSign(text, color, true, world, sx, rand(5.2, Math.min(10, h - 3)), frontZ + faceDir * 0.12, ry);
    } else {
      makeSign(text, color, false, world, sx, rand(4.2, Math.min(8, h - 3)), frontZ + faceDir * 0.12, ry);
    }
  }
  return b;
}

// main rows
for (const side of ['north', 'south']) {
  let x = -86 + (side === 'south' ? 2.5 : 0);
  let i = 0;
  while (x < 86) {
    const w = rand(7.2, 10.8);
    const h = side === 'north' ? rand(12, 34) : rand(11, 27);
    const d = rand(8.5, 12);
    const cx = x + w / 2;
    // Lower collapsed facades in the centre keep the skyline/signs visible behind the barrier.
    const bh = (side === 'north' && cx > -14 && cx < 14) ? rand(8.2, 10.8) : h;
    addBuilding(side, cx, w, bh, d, i++);
    x += w + rand(0.25, 1.5);
  }
}

// Distant skyline towers (background)
function addMegaTower(x, z, w, h, d, tiltZ = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.z = tiltZ;
  const mat = buildingMats[Math.floor(Math.random() * buildingMats.length)];
  const b = meshOf(new THREE.BoxGeometry(w, h, d), mat, g, 0, h / 2, 0);
  b.receiveShadow = false; b.castShadow = false;
  for (let y = 5; y < h - 2; y += 3.1) {
    for (let cx = -Math.floor(w / 2) + 2; cx < w / 2 - 1; cx += 2.3) {
      if (Math.random() < 0.45) continue;
      const r = Math.random();
      const bucket = r > 0.9 ? 'red' : r > 0.82 ? 'cyan' : r > 0.65 ? 'amber' : 'dark';
      // store with unknown group transform -> approximate using group matrix later
      const m = new THREE.Matrix4().makeTranslation(cx, y, d / 2 + 0.04);
      windowBuckets[bucket].push({ local: m, group: g });
    }
  }
  // broken spire
  const spire = meshOf(new THREE.ConeGeometry(w * 0.5, h * 0.2, 4), roofMat, g, w * 0.12, h + h * 0.06, 0);
  spire.receiveShadow = false;
  world.add(g);
  const beacon = makeGlowSprite(0xff4f36, 11);
  beacon.position.set(x, h + 1, z);
  world.add(beacon);
  return g;
}
addMegaTower(-42, -46, 13, 46, 11, 0.04);
addMegaTower(38, -52, 15, 54, 12, -0.03);
addMegaTower(4, -62, 12, 40, 11, 0.16);
addMegaTower(-14, -54, 10, 36, 10, -0.12);
addMegaTower(64, -44, 14, 42, 12, 0.05);

// Build instanced window meshes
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

// Debris (instanced)
{
  const count = 120;
  const geo = new THREE.DodecahedronGeometry(0.5, 0);
  const inst = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.1 }), count);
  const dummy = new THREE.Object3D();
  const colors = [new THREE.Color(0x2e3038), new THREE.Color(0x45403c), new THREE.Color(0x571f1c), new THREE.Color(0x2a2c31), new THREE.Color(0x3b3a36)];
  for (let i = 0; i < count; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    let z;
    if (Math.random() < 0.72) z = side * rand(11.0, 14.6);
    else z = rand(BOUNDS.zMin, 6.2);
    dummy.position.set(rand(-68, 68), rand(0.1, 0.32), z);
    dummy.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
    const s = rand(0.25, 1.25);
    dummy.scale.set(s * rand(0.7, 1.4), s * rand(0.5, 1.0), s * rand(0.7, 1.4));
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, colors[i % colors.length]);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  world.add(inst);
}

// Abandoned cars along the curbs
function addWreck(x, z, rotY, colorHex, burnt = false) {
  const g = new THREE.Group();
  g.position.set(x, 0.24, z);
  g.rotation.y = rotY;
  const bodyMat = burnt ? M.burnt : new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62, metalness: 0.45 });
  const chassis = meshOf(new THREE.BoxGeometry(3.7, 0.62, 1.6), bodyMat, g, 0, 0.66, 0);
  const lower = meshOf(new THREE.BoxGeometry(3.9, 0.25, 1.72), M.dark, g, 0, 0.36, 0);
  const cabin = meshOf(new THREE.BoxGeometry(1.85, 0.62, 1.4), bodyMat, g, -0.18, 1.26, 0);
  const glassF = meshOf(new THREE.BoxGeometry(0.06, 0.42, 1.2), M.glass, g, 0.77, 1.28, 0.01, false);
  glassF.rotation.z = 0.32;
  const glassB = meshOf(new THREE.BoxGeometry(0.06, 0.42, 1.2), M.glass, g, -1.13, 1.28, 0.01, false);
  glassB.rotation.z = -0.32;
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
  [[1.22, 0.82], [1.22, -0.82], [-1.22, 0.82], [-1.22, -0.82]].forEach(([wx, wz]) => {
    const wh = meshOf(wheelGeo, M.tire, g, wx, 0.36, wz);
    wh.rotation.x = Math.PI / 2;
  });
  // one hood popped
  const hood = meshOf(new THREE.BoxGeometry(1.05, 0.08, 1.42), bodyMat, g, burnt ? 1.1 : 2.1, burnt ? 1.05 : 0.92, 0);
  if (burnt) hood.rotation.z = 1.0;
  // broken headlight
  const hl = meshOf(new THREE.BoxGeometry(0.08, 0.16, 0.32), new THREE.MeshBasicMaterial({ color: 0x5a2a1a }), g, 1.87, 0.72, 0.52, false);
  hl.visible = Math.random() < 0.5;
  world.add(g);
  return g;
}
[
  [-40, -12.6, 0.14, 0x5a2a24, false], [-23, 12.7, 3.25, 0x28343f, true], [-9, -12.7, -0.1, 0x4a4032, false],
  [8, 12.9, 3.05, 0x3d2f2d, false], [21, -12.5, 0.06, 0x23303c, true], [36, 12.6, 3.3, 0x5a3524, false],
  [49, -12.8, -0.2, 0x2f3339, false], [-53, 12.7, 3.1, 0x412c2a, true],
].forEach(([x, z, r, c, b]) => addWreck(x, z, r, c, b));

// Dead street lamps
function addLamp(x, side) {
  const z = side * 11.55;
  const g = new THREE.Group();
  g.position.set(x, 0.24, z);
  meshOf(new THREE.CylinderGeometry(0.07, 0.1, 6.2, 6), M.pole, g, 0, 3.1, 0);
  meshOf(new THREE.BoxGeometry(0.16, 0.16, 1.5), M.pole, g, 0, 6.15, -side * 0.7);
  const head = meshOf(new THREE.BoxGeometry(0.42, 0.14, 0.62), side === -1 ? M.lampCyan : M.lampWarm, g, 0, 6.02, -side * 1.32, false);
  if (Math.random() < 0.6) {
    const halo = makeGlowSprite(side === -1 ? 0x86dff4 : 0xffb468, 3.6);
    halo.position.set(0, 5.9, -side * 1.32);
    halo.material.opacity = 0.45;
    g.add(halo);
  }
  world.add(g);
}
for (let x = -62; x <= 62; x += 15.5) {
  addLamp(x, -1);
  addLamp(x + 7.6, 1);
}

// Fire barrels with real flickering lights
const fires = [];
function addFireBarrel(x, side, withLight) {
  const z = side * 12.45;
  const g = new THREE.Group();
  g.position.set(x, 0.24, z);
  meshOf(new THREE.CylinderGeometry(0.44, 0.4, 0.95, 12), M.rust, g, 0, 0.48, 0);
  meshOf(new THREE.CylinderGeometry(0.47, 0.47, 0.08, 12), M.dark, g, 0, 0.95, 0);
  meshOf(new THREE.IcosahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: 0xff8b2e }), g, 0, 1.2, 0, false);
  const glow = makeGlowSprite(0xff6a22, 4.2);
  glow.position.set(0, 1.45, 0);
  g.add(glow);
  world.add(g);
  let light = null;
  if (withLight) {
    light = new THREE.PointLight(0xff7030, 26, 16, 2);
    light.position.set(x, 1.8, side * 11.4);
    world.add(light);
  }
  fires.push({ glow, light, phase: Math.random() * 10, base: withLight ? 26 : 0 });
}
addFireBarrel(-27, -1, true);
addFireBarrel(6.5, 1, true);
addFireBarrel(34, -1, true);
addFireBarrel(-48, 1, false);
addFireBarrel(52, 1, false);

// Guaranteed backdrop signage behind the starting demon (visible on the intro screen)
makeSign('SETTORE 07', '#79e4f5', true, world, 0.6, 7.6, 15.16, Math.PI);
makeSign('NON ENTRARE', '#ff5b3d', false, world, 16.5, 5.2, 15.16, Math.PI);

// Distant quarantine barrier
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
}

// Floating ash
const ASH_COUNT = 520;
const ashData = [];
let ashPoints;
{
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(ASH_COUNT * 3);
  for (let i = 0; i < ASH_COUNT; i++) {
    const x = rand(-55, 55), y = rand(0.3, 20), z = rand(-15, 14);
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    ashData.push({ v: rand(0.35, 1.2), ph: rand(0, TAU) });
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  ashPoints = new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xd8c8c0, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false, sizeAttenuation: true,
  }));
  scene.add(ashPoints);
}

/* ---------------------------------------------------------
   Player — demone con un'anima
   --------------------------------------------------------- */
const player = new THREE.Group();
player.position.set(0, 0, 4);
player.rotation.y = Math.PI;
scene.add(player);

const rig = new THREE.Group();
player.add(rig);

const PM = {
  skin: new THREE.MeshStandardMaterial({ color: 0x8f8782, roughness: 0.82 }),
  armor: new THREE.MeshStandardMaterial({ color: 0xcfc1a2, roughness: 0.62, metalness: 0.16 }),
  armorDark: new THREE.MeshStandardMaterial({ color: 0x2b2530, roughness: 0.72, metalness: 0.3 }),
  cloth: new THREE.MeshStandardMaterial({ color: 0x6a1615, roughness: 0.95, side: THREE.DoubleSide }),
  blade: new THREE.MeshStandardMaterial({ color: 0xe2eaf2, roughness: 0.22, metalness: 0.9, emissive: 0x5c1c12, emissiveIntensity: 0.4 }),
  eye: new THREE.MeshBasicMaterial({ color: 0xff7a3c, toneMapped: false }),
  core: new THREE.MeshBasicMaterial({ color: 0xff7f45, toneMapped: false }),
  glowLine: new THREE.MeshBasicMaterial({ color: 0xff8b5c, toneMapped: false }),
};

const legL = new THREE.Group(); legL.position.set(-0.22, 1.04, 0); rig.add(legL);
meshOf(new THREE.CylinderGeometry(0.15, 0.115, 0.82, 8), PM.armorDark, legL, 0, -0.41, 0);
meshOf(new THREE.BoxGeometry(0.28, 0.17, 0.5), PM.armor, legL, 0, -0.87, 0.09);
const legR = new THREE.Group(); legR.position.set(0.22, 1.04, 0); rig.add(legR);
meshOf(new THREE.CylinderGeometry(0.15, 0.115, 0.82, 8), PM.armorDark, legR, 0, -0.41, 0);
meshOf(new THREE.BoxGeometry(0.28, 0.17, 0.5), PM.armor, legR, 0, -0.87, 0.09);

// tasset / battle skirt
const skirt = meshOf(new THREE.CylinderGeometry(0.45, 0.66, 0.66, 8, 1, true), PM.cloth, rig, 0, 1.2, 0);
skirt.material.side = THREE.DoubleSide;
meshOf(new THREE.TorusGeometry(0.4, 0.06, 6, 16), PM.armorDark, rig, 0, 1.43, 0).rotation.x = Math.PI / 2;
// armoured tabard over the battle skirt
const tabard = meshOf(new THREE.BoxGeometry(0.24, 0.62, 0.07), PM.armorDark, rig, 0, 1.15, 0.57);
tabard.rotation.x = -0.28;
const tabardTrim = meshOf(new THREE.BoxGeometry(0.1, 0.38, 0.075), PM.armor, rig, 0, 1.1, 0.61);
tabardTrim.rotation.x = -0.28;
meshOf(new THREE.OctahedronGeometry(0.075, 0), PM.core, rig, 0, 1.28, 0.62, false);

const torso = meshOf(new THREE.CapsuleGeometry(0.36, 0.58, 6, 12), PM.armor, rig, 0, 1.82, 0);
torso.scale.set(1.12, 1, 0.84);
meshOf(new THREE.BoxGeometry(0.5, 0.32, 0.13), PM.armorDark, rig, 0, 1.88, 0.31);
const chestCore = meshOf(new THREE.OctahedronGeometry(0.085, 0), PM.core, rig, 0, 1.95, 0.39, false);

for (const sx of [-1, 1]) {
  const pauldron = meshOf(new THREE.SphereGeometry(0.27, 10, 8), PM.armor, rig, sx * 0.58, 2.13, 0);
  pauldron.scale.set(1.15, 0.74, 1);
  const spike = meshOf(new THREE.ConeGeometry(0.085, 0.36, 6), PM.armorDark, rig, sx * 0.7, 2.33, 0);
  spike.rotation.z = -sx * 0.62;
}

const armL = new THREE.Group(); armL.position.set(-0.6, 2.02, 0); armL.rotation.z = -0.15; rig.add(armL);
meshOf(new THREE.CylinderGeometry(0.1, 0.085, 0.56, 8), PM.skin, armL, 0, -0.28, 0);
meshOf(new THREE.SphereGeometry(0.125, 8, 6), PM.armorDark, armL, 0, -0.58, 0);
const armR = new THREE.Group(); armR.position.set(0.6, 2.02, 0); armR.rotation.z = 0.15; rig.add(armR);
meshOf(new THREE.CylinderGeometry(0.1, 0.085, 0.56, 8), PM.skin, armR, 0, -0.28, 0);
meshOf(new THREE.SphereGeometry(0.125, 8, 6), PM.armorDark, armR, 0, -0.58, 0);

const head = new THREE.Group(); head.position.set(0, 2.52, 0); rig.add(head);
const skull = meshOf(new THREE.SphereGeometry(0.3, 14, 10), PM.skin, head, 0, 0, 0.02);
skull.scale.set(0.95, 1.05, 0.98);
meshOf(new THREE.BoxGeometry(0.3, 0.13, 0.16), PM.skin, head, 0, -0.17, 0.2);
for (const sx of [-1, 1]) {
  const eye = meshOf(new THREE.SphereGeometry(0.05, 8, 6), PM.eye, head, sx * 0.12, 0.04, 0.28, false);
  eye.scale.set(1.55, 0.62, 0.7);
  const brow = meshOf(new THREE.BoxGeometry(0.19, 0.045, 0.06), PM.armorDark, head, sx * 0.12, 0.135, 0.29);
  brow.rotation.z = sx * 0.24;
  const h1 = meshOf(new THREE.ConeGeometry(0.088, 0.42, 7), PM.armor, head, sx * 0.2, 0.27, -0.02);
  h1.rotation.z = -sx * 0.48; h1.rotation.x = -0.16;
  const h2 = meshOf(new THREE.ConeGeometry(0.055, 0.36, 7), PM.armor, head, sx * 0.33, 0.53, -0.11);
  h2.rotation.z = -sx * 0.9; h2.rotation.x = -0.38;
}

// Cape
const capePivot = new THREE.Group();
capePivot.position.set(0, 2.24, -0.3);
rig.add(capePivot);
const capeGeo = new THREE.PlaneGeometry(0.86, 1.58, 4, 6);
capeGeo.translate(0, -0.79, 0);
// jagged bottom
{
  const pos = capeGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < -1.4) pos.setY(i, y - Math.abs(pos.getX(i)) * 0.22 + Math.random() * 0.08);
  }
  capeGeo.computeVertexNormals();
}
const cape = meshOf(capeGeo, PM.cloth, capePivot, 0, 0, 0);
cape.rotation.x = 0.12;

// Sword
const sword = new THREE.Group();
sword.position.set(0.68, 1.62, 0.12);
rig.add(sword);
meshOf(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 7), PM.armorDark, sword, 0, 0, 0);
meshOf(new THREE.BoxGeometry(0.46, 0.075, 0.1), PM.armor, sword, 0, 0.2, 0);
meshOf(new THREE.BoxGeometry(0.12, 1.5, 0.045), PM.blade, sword, 0, 0.98, 0);
const bladeTip = meshOf(new THREE.ConeGeometry(0.085, 0.36, 4), PM.blade, sword, 0, 1.91, 0);
bladeTip.rotation.y = Math.PI / 4;
meshOf(new THREE.BoxGeometry(0.028, 1.32, 0.052), PM.glowLine, sword, 0, 0.95, 0.002, false);
const pommel = meshOf(new THREE.SphereGeometry(0.07, 8, 6), PM.armor, sword, 0, -0.2, 0);
const swordGlow = makeGlowSprite(0xff6a3c, 1.6);
swordGlow.position.set(0, 1.0, 0);
swordGlow.material.opacity = 0.32;
sword.add(swordGlow);

// player ground aura ring
const auraMat = new THREE.MeshBasicMaterial({ color: 0xc63a25, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const auraRing = new THREE.Mesh(new THREE.RingGeometry(0.78, 0.93, 40), auraMat);
auraRing.rotation.x = -Math.PI / 2;
auraRing.position.y = 0.035;
player.add(auraRing);

// slash arc (flat glowing sector in front of the demon, +Z local)
const slashMat = new THREE.MeshBasicMaterial({ color: 0xff8a5c, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
const slashGeo = new THREE.RingGeometry(0.95, 2.9, 30, 1, -Math.PI / 2 - 1.05, 2.1);
const slashArc = new THREE.Mesh(slashGeo, slashMat);
slashArc.rotation.x = -Math.PI / 2;
slashArc.position.y = 1.05;
slashArc.visible = false;
player.add(slashArc);

/* ---------------------------------------------------------
   Enemies
   --------------------------------------------------------- */
const ENEMY_TYPES = [
  { name: 'Ombra', hp: 68, scale: 0.94, speed: 3.55, dmg: 8, windup: 0.42, color: 0x1c161c, bone: 0xa59d98, eye: 0xff4b3a, accent: 0x5e1e46, bar: 0xff5a45 },
  { name: 'Anima Corrotta', hp: 96, scale: 1.06, speed: 2.95, dmg: 11, windup: 0.48, color: 0x251b21, bone: 0xb3a58e, eye: 0xff7a3a, accent: 0xc2341f, bar: 0xff7a3a },
  { name: 'Bruto', hp: 132, scale: 1.36, speed: 2.35, dmg: 15, windup: 0.62, color: 0x2a1b1a, bone: 0x9b8c7c, eye: 0xffa02e, accent: 0xff3b1a, bar: 0xffa02e },
];
const SPAWNS = [
  [-11, -3, 0], [10, -5, 0], [-20, 1, 1], [19, -1, 1],
  [-31, -6, 2], [31, -7, 2], [-42, -2, 0], [43, -4, 1],
];

const enemies = [];
const pickups = [];

function createEnemy(type, x, z) {
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  scene.add(root);

  const erig = new THREE.Group();
  erig.scale.setScalar(type.scale);
  root.add(erig);

  const bodyMat = new THREE.MeshStandardMaterial({ color: type.color, roughness: 0.84, metalness: 0.18, emissive: type.accent, emissiveIntensity: 0.18 });
  const boneMat = new THREE.MeshStandardMaterial({ color: type.bone, roughness: 0.82 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: type.eye, toneMapped: false });
  const coreMat = new THREE.MeshBasicMaterial({ color: type.eye, toneMapped: false });

  const torsoE = meshOf(new THREE.CapsuleGeometry(0.4, 0.7, 5, 9), bodyMat, erig, 0, 1.38, 0);
  torsoE.scale.set(1.15, 1, 0.9);
  torsoE.rotation.x = 0.2;
  meshOf(new THREE.SphereGeometry(0.32, 9, 7), bodyMat, erig, 0, 0.86, 0).scale.set(1, 0.8, 0.92);
  const ehead = meshOf(new THREE.SphereGeometry(0.3, 10, 8), boneMat, erig, 0, 2.1, 0.16);
  meshOf(new THREE.BoxGeometry(0.3, 0.13, 0.2), bodyMat, erig, 0, 1.9, 0.28);
  for (const sx of [-1, 1]) {
    const ee = meshOf(new THREE.SphereGeometry(0.055, 8, 6), eyeMat, erig, sx * 0.12, 2.14, 0.4, false);
    ee.scale.set(1.6, 0.6, 0.7);
    const h1 = meshOf(new THREE.ConeGeometry(0.09, 0.46, 6), boneMat, erig, sx * 0.2, 2.36, 0.08);
    h1.rotation.z = -sx * 0.62; h1.rotation.x = -0.2;
    const h2 = meshOf(new THREE.ConeGeometry(0.055, 0.32, 6), boneMat, erig, sx * 0.34, 2.63, -0.02);
    h2.rotation.z = -sx * 1.0; h2.rotation.x = -0.35;
  }
  const coreE = meshOf(new THREE.OctahedronGeometry(0.13, 0), coreMat, erig, 0, 1.52, 0.38, false);
  coreE.scale.set(1, 1.25, 0.6);

  const eArmL = new THREE.Group(); eArmL.position.set(-0.52, 1.82, 0.06); eArmL.rotation.z = -0.12; erig.add(eArmL);
  meshOf(new THREE.CylinderGeometry(0.105, 0.08, 0.85, 7), bodyMat, eArmL, 0, -0.42, 0);
  for (let c = -1; c <= 1; c++) {
    const claw = meshOf(new THREE.ConeGeometry(0.035, 0.26, 5), boneMat, eArmL, c * 0.07, -0.94, c * 0.03);
    claw.rotation.x = Math.PI; claw.rotation.z = -c * 0.25;
  }
  const eArmR = new THREE.Group(); eArmR.position.set(0.52, 1.82, 0.06); eArmR.rotation.z = 0.12; erig.add(eArmR);
  meshOf(new THREE.CylinderGeometry(0.105, 0.08, 0.85, 7), bodyMat, eArmR, 0, -0.42, 0);
  for (let c = -1; c <= 1; c++) {
    const claw = meshOf(new THREE.ConeGeometry(0.035, 0.26, 5), boneMat, eArmR, c * 0.07, -0.94, c * 0.03);
    claw.rotation.x = Math.PI; claw.rotation.z = -c * 0.25;
  }
  const eLegL = new THREE.Group(); eLegL.position.set(-0.2, 0.82, 0); erig.add(eLegL);
  meshOf(new THREE.CylinderGeometry(0.13, 0.1, 0.72, 7), bodyMat, eLegL, 0, -0.36, 0);
  meshOf(new THREE.BoxGeometry(0.25, 0.14, 0.42), boneMat, eLegL, 0, -0.74, 0.08);
  const eLegR = new THREE.Group(); eLegR.position.set(0.2, 0.82, 0); erig.add(eLegR);
  meshOf(new THREE.CylinderGeometry(0.13, 0.1, 0.72, 7), bodyMat, eLegR, 0, -0.36, 0);
  meshOf(new THREE.BoxGeometry(0.25, 0.14, 0.42), boneMat, eLegR, 0, -0.74, 0.08);

  // Health bar (billboarded in scene space)
  const hb = new THREE.Group();
  scene.add(hb);
  const hbBg = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.26), new THREE.MeshBasicMaterial({ color: 0x06080b, transparent: true, opacity: 0.88, depthTest: false, depthWrite: false }));
  const fillGeo = new THREE.PlaneGeometry(1.93, 0.16);
  fillGeo.translate(0.965, 0, 0);
  const hbFill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: type.bar, depthTest: false, depthWrite: false, toneMapped: false }));
  hbFill.position.set(-0.965, 0, 0.01);
  hbBg.renderOrder = 8; hbFill.renderOrder = 9;
  hb.add(hbBg, hbFill);
  hb.visible = false;

  // Attack telegraph ring
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff5a3e, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.visible = false;
  root.add(ring);

  const e = {
    type, root, rig: erig, bodyMat, eyeMat, coreMat, coreE, armL: eArmL, armR: eArmR, legL: eLegL, legR: eLegR,
    hb, hbFill, ring, ringMat,
    hp: type.hp, maxHp: type.hp, dead: false, deathT: 0, removed: false,
    aggro: false, stun: 0, hitFlash: 0, cooldown: rand(0.2, 0.8), windup: 0, windupMax: 0.45,
    knock: new THREE.Vector3(), home: new THREE.Vector3(x, 0, z), homeYaw: Math.random() * TAU,
    phase: Math.random() * TAU, walkPhase: Math.random() * TAU, lunge: 0, hbY: 3.15 * type.scale + 0.62,
  };
  enemies.push(e);
  return e;
}

/* ---------------------------------------------------------
   Sparks / particles
   --------------------------------------------------------- */
const sparks = [];
{
  const sparkGeo = new THREE.IcosahedronGeometry(0.065, 0);
  const palette = [0xffb24d, 0xff5738, 0xffe3a1, 0x9fe8ff, 0xff7a3a];
  for (let i = 0; i < 80; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: palette[i % palette.length], transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(sparkGeo, mat);
    m.visible = false;
    scene.add(m);
    sparks.push({ mesh: m, vel: new THREE.Vector3(), life: 0, max: 1, active: false });
  }
}
let sparkCursor = 0;
function spawnBurst(pos, colorHex, count, speed) {
  for (let i = 0; i < count; i++) {
    const s = sparks[sparkCursor++ % sparks.length];
    s.active = true; s.life = s.max = rand(0.32, 0.72);
    s.mesh.visible = true;
    s.mesh.position.copy(pos);
    s.mesh.position.x += rand(-0.25, 0.25); s.mesh.position.y += rand(-0.3, 0.3); s.mesh.position.z += rand(-0.25, 0.25);
    const theta = rand(0, TAU), up = rand(0.1, 1);
    const sp = rand(speed * 0.35, speed);
    s.vel.set(Math.cos(theta) * sp, up * sp * 0.9 + 1.2, Math.sin(theta) * sp);
    s.mesh.scale.setScalar(rand(0.7, 1.9));
    s.mesh.material.color.setHex(colorHex);
    s.mesh.material.opacity = 1;
  }
}
function updateSparks(dt) {
  for (const s of sparks) {
    if (!s.active) continue;
    s.life -= dt;
    if (s.life <= 0) { s.active = false; s.mesh.visible = false; continue; }
    s.vel.y -= 12 * dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    if (s.mesh.position.y < 0.06) { s.mesh.position.y = 0.06; s.vel.y *= -0.35; s.vel.x *= 0.6; s.vel.z *= 0.6; }
    s.mesh.material.opacity = Math.min(1, (s.life / s.max) * 1.6);
    const sc = 0.4 + (s.life / s.max) * 1.2;
    s.mesh.scale.setScalar(sc);
  }
}

/* ---------------------------------------------------------
   Game state
   --------------------------------------------------------- */
let state = 'intro';
let started = false;
let hp = 100;
let kills = 0;
let remaining = TOTAL_ENEMIES;
let gameTime = 0;
let victoryTimer = 0;
let attacking = false;
let attackT = 0;
let attackCooldown = 0;
let attackQueued = false;
let swingDir = 1;
let hitSet = new Set();
let hitSoundPlayed = false;
let dashT = 0;
let dashCooldown = 0;
let invuln = 0;
let walkPhase = 0;
let moveAmt = 0;
let shake = 0;
let hurtFlash = 0;
let toastT = 0;
let hintLast = '';
let snapCamera = true;
let nearestInfo = null;
const dashDir = new THREE.Vector3(0, 0, -1);
const camLook = new THREE.Vector3(0, 1.7, 2.5);
let deathCinematic = 0;
let victoryCinematic = 0;

// Adaptive quality: keeps the action responsive on integrated/software GPUs.
let quality = 1;
let perfTime = 0;
let perfFrames = 0;
let lowPower = false;
let ultraLow = false;
let shadowTick = 0;

function tunePerformance(rawDt) {
  if (state !== 'playing' || rawDt > 0.25) return; // ignore tab switches and menus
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
      renderer.shadowMap.autoUpdate = false;
    }
    return;
  }
  // Still slow on software renderers: drop real-time shadows and decorative point lights.
  if (fps < 24 && !ultraLow) {
    ultraLow = true;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.needsUpdate = false;
    moonLight.castShadow = false;
    for (const f of fires) if (f.light) f.light.visible = false;
  }
}

function setState(next) {
  state = next;
  document.body.dataset.state = next;
}
function fmtTime(t) {
  const s = Math.floor(t);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function showToast(text, dur = 1.5) {
  dom.toast.textContent = text;
  dom.toast.classList.add('show');
  toastT = dur;
}

// HUD pips
for (let i = 0; i < TOTAL_ENEMIES; i++) {
  const p = document.createElement('span');
  p.className = 'pip';
  dom.pips.appendChild(p);
}
const pipEls = [...dom.pips.children];

function updateHUD() {
  dom.healthFill.style.width = clamp(hp, 0, 100) + '%';
  dom.healthNum.textContent = String(Math.max(0, Math.ceil(hp)));
  document.body.dataset.low = hp > 0 && hp < 35 && state === 'playing' ? 'true' : 'false';
  dom.dashFill.style.width = (100 * (1 - clamp(dashCooldown / DASH_COOLDOWN, 0, 1))) + '%';
  dom.dashState.textContent = dashCooldown <= 0.01 ? 'PRONTO' : 'RECUPERO';
  dom.remaining.textContent = String(remaining);
  pipEls.forEach((p, i) => p.classList.toggle('off', i >= remaining));
  dom.timer.textContent = fmtTime(gameTime);
}

function resetRun() {
  // enemies & pickups cleanup
  for (const e of enemies) { scene.remove(e.root); if (e.hb) scene.remove(e.hb); }
  enemies.length = 0;
  for (const p of pickups) scene.remove(p.group);
  pickups.length = 0;
  for (const s of sparks) { s.active = false; s.life = 0; s.mesh.visible = false; }

  hp = 100; kills = 0; remaining = TOTAL_ENEMIES; gameTime = 0; victoryTimer = 0;
  attacking = false; attackT = 0; attackCooldown = 0; attackQueued = false; hitSet = new Set();
  dashT = 0; dashCooldown = 0; invuln = 0; walkPhase = 0; moveAmt = 0; shake = 0; hurtFlash = 0;
  deathCinematic = 0; victoryCinematic = 0; hintLast = '';
  perfTime = 0; perfFrames = 0;
  dom.hurt.style.opacity = '0';
  dom.toast.classList.remove('show'); toastT = 0;
  dom.screenEl.className = 'overlay screen hidden';

  player.position.set(0, 0, 4);
  player.rotation.y = Math.PI;
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  slashArc.visible = false; slashArc.material.opacity = 0;
  sword.position.set(0.68, 1.62, 0.12);
  sword.rotation.set(-0.08, 0, -0.25);
  armR.rotation.set(0, 0, 0.15);
  armL.rotation.set(0, 0, -0.15);
  auraMat.opacity = 0.55; auraRing.scale.setScalar(1);
  swordGlow.material.opacity = 0.32;
  chestCore.scale.setScalar(1);
  capePivot.rotation.x = 0.12;

  SPAWNS.forEach(([x, z, t]) => createEnemy(ENEMY_TYPES[t], x, z));
  snapCamera = true;
  updateHUD();
  camera.position.set(0, 10.8, 13.5);
  camLook.set(0, 1.75, 2.6);
}

function startGame() {
  if (state !== 'intro') return;
  Sound.init(); Sound.start();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  dom.intro.classList.add('hidden');
  setState('playing');
  snapCamera = true;
  updateHUD();
  showToast('TROVA E BONIFICA I DEMONI', 1.7);
}

function hideScreen() {
  dom.screenEl.classList.add('hidden');
}
function showScreen(cls, kicker, title, text, stats, canResume) {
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
  dom.resumeBtn.style.display = canResume ? '' : 'none';
  dom.restartBtn.textContent = canResume ? 'RICOMINCIA' : 'RICOMINCIA IL VIAGGIO';
}
function restartRun() {
  Sound.init();
  resetRun();
  hideScreen();
  setState('playing');
  Sound.start();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  showToast('LA CACCIA RICOMINCIA', 1.8);
}
function togglePause() {
  if (state === 'playing') {
    Sound.ui();
    setState('paused');
    showScreen('pause', 'SISTEMA SOSPESO', 'PAUSA', 'La metropoli trattiene il respiro. La lama aspetta.', null, true);
  } else if (state === 'paused') {
    Sound.ui();
    hideScreen();
    setState('playing');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
}
function clearAttackPose() {
  attacking = false; attackQueued = false; attackT = 0;
  slashArc.visible = false; slashArc.material.opacity = 0;
  rig.rotation.set(0, 0, 0);
  rig.position.set(0, 0, 0);
  armL.rotation.set(0, 0, -0.15);
  armR.rotation.set(0, 0, 0.15);
  sword.position.set(0.68, 1.62, 0.12);
  sword.rotation.set(-0.08, 0, -0.25);
}
function triggerDefeat() {
  if (state !== 'playing') return;
  clearAttackPose();
  setState('dead');
  Sound.lose();
  showScreen('defeat', 'FINE DEL VIAGGIO', 'IL DEMONE È CADUTO',
    'La metropoli divora anche gli ultimi sentimenti. Ma qualcosa, nell\'oscurità, ricomincia a respirare.',
    [['DEMONI BONIFICATI', kills], ['TEMPO', fmtTime(gameTime)]], false);
}
function triggerVictory() {
  if (state !== 'playing') return;
  clearAttackPose();
  setState('victory');
  Sound.win();
  showScreen('victory', 'METROPOLI BONIFICATA', 'L\'ULTIMO RESPIRO',
    'I demoni tacciono. Per la prima volta da anni, il silenzio non fa paura: è solo l\'alba che arriva.',
    [['DEMONI BONIFICATI', kills], ['TEMPO', fmtTime(gameTime)]], false);
}

/* ---------------------------------------------------------
   Input
   --------------------------------------------------------- */
const keys = {};
const tc = {};

function lerpAngle(a, b, t) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
}

function beginAttack() {
  if (state !== 'playing') return;
  if (attacking) { attackQueued = true; return; }
  if (attackCooldown > 0) return;
  attacking = true; attackT = 0; attackQueued = false;
  swingDir *= -1;
  hitSet = new Set();
  hitSoundPlayed = false;
  slashArc.visible = true;
  slashArc.material.opacity = 0;
  Sound.swing();
}

function beginDash() {
  if (state !== 'playing' || dashCooldown > 0 || dashT > 0) return;
  let ix = (keys.KeyD || keys.ArrowRight || tc.KeyD ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || tc.KeyA ? 1 : 0);
  let iz = (keys.KeyS || keys.ArrowDown || tc.KeyS ? 1 : 0) - (keys.KeyW || keys.ArrowUp || tc.KeyW ? 1 : 0);
  if (ix || iz) {
    const l = Math.hypot(ix, iz); ix /= l; iz /= l;
    dashDir.set(ix, 0, iz);
  } else {
    dashDir.set(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y));
  }
  dashT = DASH_TIME; dashCooldown = DASH_COOLDOWN; invuln = Math.max(invuln, 0.32);
  Sound.dash();
  spawnBurst(player.position.clone().setY(0.8), 0x8fe6f5, 6, 2.2);
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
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
      if (state === 'playing') showToast(m ? 'AUDIO DISATTIVATO' : 'AUDIO ATTIVATO', 1.2);
      break;
    }
    case 'Enter': case 'NumpadEnter':
      if (state === 'dead' || state === 'victory') restartRun();
      else if (state === 'paused') togglePause();
      break;
    default: break;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

let mouseX = 0, mouseY = 0;
window.addEventListener('mousemove', (e) => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 1.4;
  mouseY = (e.clientY / window.innerHeight - 0.5) * 0.9;
});
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
  if (state === 'playing') togglePause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'playing') togglePause();
});

dom.startBtn.addEventListener('click', () => { Sound.init(); startGame(); });
dom.resumeBtn.addEventListener('click', () => { if (state === 'paused') togglePause(); });
dom.restartBtn.addEventListener('click', () => { restartRun(); });

// Touch
const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints > 0 && 'ontouchstart' in window);
if (coarse) document.body.classList.add('touch-mode');
for (const [id, code] of [['tn', 'KeyW'], ['ts', 'KeyS'], ['tw', 'KeyA'], ['te', 'KeyD']]) {
  const el = $(id);
  const down = (e) => { e.preventDefault(); tc[code] = true; try { el.setPointerCapture(e.pointerId); } catch (err) {} };
  const up = (e) => { e.preventDefault(); tc[code] = false; };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}
$('slash-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); beginAttack(); });
$('dash-btn').addEventListener('pointerdown', (e) => { e.preventDefault(); beginDash(); });

/* ---------------------------------------------------------
   Combat actions
   --------------------------------------------------------- */
function spawnSoul(pos, count) {
  for (let i = 0; i < count; i++) {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0xffc56b, toneMapped: false });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), mat);
    const glow = makeGlowSprite(0xffb04a, 1.7);
    glow.material.opacity = 0.8;
    group.add(orb, glow);
    group.position.set(pos.x + rand(-0.8, 0.8), 0.85, pos.z + rand(-0.8, 0.8));
    group.position.x = clamp(group.position.x, BOUNDS.xMin, BOUNDS.xMax);
    group.position.z = clamp(group.position.z, -9.5, 5.8);
    scene.add(group);
    pickups.push({ group, orb, age: 0, phase: rand(0, TAU), vx: rand(-1.8, 1.8), vz: rand(-1.8, 1.8) });
  }
}

function healPlayer(amount) {
  const before = hp;
  hp = Math.min(100, hp + amount);
  updateHUD();
  if (hp > before) showToast(`+${Math.round(hp - before)} INTEGRITÀ`, 1.2);
  else showToast('ANIMA ASSORBITA', 1.0);
  Sound.pickup();
  spawnBurst(player.position.clone().setY(1.6), 0xffc56b, 7, 2.4);
}

function killEnemy(e, nx, nz, crit) {
  e.dead = true; e.deathT = 0; e.hp = 0; e.ring.visible = false; e.aggro = false;
  e.knock.set(nx * 2.2, 0, nz * 2.2);
  const center = e.root.position.clone().setY(1.45 * e.type.scale);
  spawnBurst(center, e.type.eye, crit ? 22 : 16, 6.5);
  spawnBurst(center, 0xffd27a, 8, 4.2);
  spawnSoul(e.root.position, e.type.scale > 1.25 ? 3 : 2);
  kills++; remaining = Math.max(0, remaining - 1);
  shake = Math.max(shake, 0.3);
  Sound.death();
  showToast(`${e.type.name.toUpperCase()} DISSOLTO`, 1.3);
  updateHUD();
  if (remaining === 0) victoryTimer = 1.0;
}

function hitEnemy(e, nx, nz) {
  const crit = Math.random() < 0.16;
  const dmg = crit ? Math.round(rand(54, 62)) : Math.round(rand(32, 39));
  e.hp -= dmg;
  e.aggro = true;
  e.hb.visible = true;
  e.hitFlash = 0.16;
  e.stun = Math.max(e.stun, crit ? 0.24 : 0.15);
  const kb = (crit ? 5.8 : 3.6) / (e.type.scale * e.type.scale);
  e.knock.x += nx * kb; e.knock.z += nz * kb;
  const hitPos = e.root.position.clone().addScaledVector(new THREE.Vector3(nx, 0, nz), -0.5 * e.type.scale).setY(1.55 * e.type.scale);
  spawnBurst(hitPos, crit ? 0xffe3a1 : e.type.eye, crit ? 15 : 9, crit ? 6.2 : 4.8);
  shake = Math.max(shake, crit ? 0.34 : 0.2);
  if (crit) showToast('COLPO DEVASTANTE', 0.7);
  Sound.hit(crit);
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
  const dmg = Math.round(amount * rand(0.9, 1.1));
  hp = Math.max(0, hp - dmg);
  invuln = 0.5;
  hurtFlash = 1;
  shake = Math.max(shake, 0.46);
  Sound.hurt();
  // knockback
  const dx = player.position.x - sourcePos.x, dz = player.position.z - sourcePos.z;
  const d = Math.hypot(dx, dz) || 1;
  player.position.x += (dx / d) * 0.75;
  player.position.z += (dz / d) * 0.75;
  player.position.x = clamp(player.position.x, BOUNDS.xMin, BOUNDS.xMax);
  player.position.z = clamp(player.position.z, BOUNDS.zMin, BOUNDS.zMax);
  spawnBurst(player.position.clone().setY(1.7), 0xff4b35, 6, 3.4);
  updateHUD();
  if (hp <= 0) triggerDefeat();
}

/* ---------------------------------------------------------
   Per-frame updates
   --------------------------------------------------------- */
function updatePlayer(dt, time) {
  // timers
  attackCooldown = Math.max(0, attackCooldown - dt);
  dashCooldown = Math.max(0, dashCooldown - dt);
  invuln = Math.max(0, invuln - dt);

  let ix = (keys.KeyD || keys.ArrowRight || tc.KeyD ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || tc.KeyA ? 1 : 0);
  let iz = (keys.KeyS || keys.ArrowDown || tc.KeyS ? 1 : 0) - (keys.KeyW || keys.ArrowUp || tc.KeyW ? 1 : 0);
  const moving = ix !== 0 || iz !== 0;
  if (moving) { const l = Math.hypot(ix, iz); ix /= l; iz /= l; }

  // dash movement
  if (dashT > 0) {
    dashT -= dt;
    player.position.x += dashDir.x * 19 * dt;
    player.position.z += dashDir.z * 19 * dt;
  } else if (moving) {
    const sprint = (keys.ShiftLeft || keys.ShiftRight) ? 1.3 : 1;
    player.position.x += ix * PLAYER_SPEED * sprint * dt;
    player.position.z += iz * PLAYER_SPEED * sprint * dt;
  }
  player.position.x = clamp(player.position.x, BOUNDS.xMin, BOUNDS.xMax);
  player.position.z = clamp(player.position.z, BOUNDS.zMin, BOUNDS.zMax);

  // facing
  if (dashT > 0) {
    player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(dashDir.x, dashDir.z), 1 - Math.exp(-dt * 18));
  } else if (moving) {
    player.rotation.y = lerpAngle(player.rotation.y, Math.atan2(ix, iz), 1 - Math.exp(-dt * 13));
  }

  // attack update
  if (attacking) {
    attackT += dt;
    const k = clamp(attackT / ATTACK_DURATION, 0, 1);
    const s = Math.sin(k * Math.PI);
    // sword swing
    sword.position.x = 0.68 - s * 0.3 * swingDir;
    sword.position.y = 1.62 + s * 0.3;
    sword.position.z = 0.12 + s * 0.25;
    sword.rotation.x = -0.08 + s * 2.25;
    sword.rotation.z = -0.25 - s * 1.15 * swingDir;
    rig.rotation.y = s * 0.42 * swingDir;
    rig.rotation.x = s * 0.08;
    armR.rotation.x = -s * 1.65;
    armR.rotation.z = 0.15 - s * 0.55 * swingDir;
    armL.rotation.x = s * 0.55;
    // arc visual
    slashArc.visible = true;
    slashArc.material.opacity = s * 0.78;
    slashArc.scale.setScalar(0.9 + s * 0.14);
    // active hit window
    if (k > 0.18 && k < 0.68) trySwordHit();
    if (k >= 1) {
      attacking = false;
      attackCooldown = ATTACK_COOLDOWN;
      slashArc.visible = false; slashArc.material.opacity = 0;
      rig.rotation.y = 0; rig.rotation.x = 0;
      sword.position.set(0.68, 1.62, 0.12);
      sword.rotation.set(-0.08, 0, -0.25);
      if (attackQueued) { attackQueued = false; beginAttack(); }
    }
  } else {
    // walk / idle animation
    const targetAmt = dashT > 0 ? 1.6 : (moving ? 1 : 0);
    moveAmt += (targetAmt - moveAmt) * (1 - Math.exp(-dt * 10));
    const sp = PLAYER_SPEED * (dashT > 0 ? 2.2 : 1);
    walkPhase += dt * sp * 1.75 * Math.min(1.4, moveAmt);
    const sw = Math.sin(walkPhase) * 0.7 * Math.min(1, moveAmt);
    legL.rotation.x = sw; legR.rotation.x = -sw;
    armL.rotation.x = -sw * 0.65; armL.rotation.z = -0.15;
    armR.rotation.x = sw * 0.35; armR.rotation.z = 0.15;
    rig.position.y = Math.abs(Math.sin(walkPhase)) * 0.065 * Math.min(1, moveAmt) + Math.sin(time * 2.1) * 0.015;
    rig.rotation.x = dashT > 0 ? 0.35 : Math.min(0.12, moveAmt * 0.07);
    rig.rotation.z = 0;
    rig.rotation.y = 0;
    sword.position.set(0.68 + Math.sin(time * 1.3) * 0.01, 1.62 + Math.sin(time * 2.1) * 0.025, 0.12);
    sword.rotation.x = -0.08 + (dashT > 0 ? -0.5 : 0);
    sword.rotation.z = -0.25 + Math.sin(time * 1.4) * 0.035;
  }

  // cape sway
  capePivot.rotation.x = 0.1 + Math.min(0.42, moveAmt * 0.26) + Math.sin(time * 2.4 + walkPhase * 0.5) * 0.045;

  // ground aura pulse
  const pulse = 0.9 + Math.sin(time * 3.2) * 0.08 + (dashT > 0 ? 0.4 : 0);
  auraRing.scale.setScalar(pulse);
  auraMat.opacity = 0.42 + Math.sin(time * 3.2) * 0.12;
  chestCore.scale.setScalar(1 + Math.sin(time * 4.5) * 0.12);
  swordGlow.material.opacity = 0.28 + Math.sin(time * 5) * 0.08 + (attacking ? 0.3 : 0);
}

function updateEnemies(dt, time) {
  const px = player.position.x, pz = player.position.z;
  for (const e of enemies) {
    if (e.dead) {
      if (e.removed) continue;
      e.deathT += dt;
      const k = clamp(e.deathT / 0.6, 0, 1);
      // knock drift during death
      e.root.position.x += e.knock.x * dt; e.root.position.z += e.knock.z * dt;
      e.knock.multiplyScalar(Math.exp(-dt * 8));
      e.rig.rotation.x = k * 1.25;
      e.rig.position.y = -k * 1.5 * e.type.scale;
      e.rig.scale.setScalar(e.type.scale * (1 - k * 0.45));
      if (e.hb) { scene.remove(e.hb); e.hb = null; }
      if (k >= 1) { scene.remove(e.root); e.removed = true; }
      continue;
    }

    const dx = px - e.root.position.x, dz = pz - e.root.position.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist, nz = dz / dist;

    if (!e.aggro && state === 'playing' && dist < 16.5) {
      e.aggro = true; e.hb.visible = true;
      e.cooldown = Math.min(e.cooldown, 0.45);
    }

    // hit flash
    if (e.hitFlash > 0) {
      e.hitFlash -= dt;
      e.bodyMat.emissiveIntensity = 1.4 + e.hitFlash * 14;
      e.eyeMat.color.setHex(0xffffff);
      e.rig.rotation.z = Math.sin(time * 70) * 0.08;
    } else {
      e.bodyMat.emissiveIntensity = 0.12 + Math.sin(time * 2 + e.phase) * 0.05;
      e.eyeMat.color.setHex(e.type.eye);
      e.rig.rotation.z = 0;
    }
    e.coreE.scale.setScalar(1 + Math.sin(time * 5 + e.phase) * 0.15);

    // knockback decay
    if (e.knock.lengthSq() > 0.0004) {
      e.root.position.x += e.knock.x * dt;
      e.root.position.z += e.knock.z * dt;
      e.knock.multiplyScalar(Math.exp(-dt * 8.5));
    }

    // cooldown
    if (e.cooldown > 0) e.cooldown -= dt;

    if (e.stun > 0) {
      e.stun -= dt;
      e.ring.visible = false;
      e.rig.rotation.x = -0.12;
      e.rig.position.y = 0;
    } else if (e.windup > 0) {
      // attack windup (telegraphed)
      e.windup -= dt;
      const p = clamp(1 - e.windup / e.windupMax, 0, 1);
      e.root.rotation.y = lerpAngle(e.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 10));
      e.ring.visible = true;
      e.ring.scale.setScalar(0.75 + p * 0.55);
      e.ringMat.opacity = 0.3 + p * 0.65;
      e.rig.rotation.x = -p * 0.3;
      e.rig.position.y = 0.04 + p * 0.06;
      e.armL.rotation.x = -p * 1.9; e.armR.rotation.x = -p * 1.9;
      e.armL.rotation.z = -0.12 - p * 0.25; e.armR.rotation.z = 0.12 + p * 0.25;
      if (p < 0.25 && Math.random() < dt * 14) spawnBurst(e.root.position.clone().setY(1.6 * e.type.scale), e.type.eye, 1, 1.6);
      if (e.windup <= 0) {
        e.ring.visible = false;
        e.rig.rotation.x = 0.3;
        e.rig.position.y = 0;
        e.cooldown = rand(1.15, 1.55);
        e.lunge = 0.22;
        // the blow lands if the player is still in reach and not dashing through
        if (dist < 2.15 + e.type.scale * 0.4) damagePlayer(e.type.dmg, e.root.position);
        e.armL.rotation.x = 0.6; e.armR.rotation.x = 0.6;
      }
    } else if (e.aggro && state === 'playing') {
      e.root.rotation.y = lerpAngle(e.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-dt * 7));
      const stopDist = 1.55 + e.type.scale * 0.42;
      if (dist < stopDist) {
        // in range: start new attack when ready
        if (e.cooldown <= 0) {
          e.windup = e.windupMax = e.type.windup * rand(0.9, 1.12);
          e.ring.visible = true; e.ring.scale.setScalar(0.75); e.ringMat.opacity = 0.3;
          Sound.growl();
        }
        // idle breathing
        e.rig.position.y = Math.sin(time * 3 + e.phase) * 0.03;
        e.rig.rotation.x = 0.16;
        e.legL.rotation.x = 0; e.legR.rotation.x = 0;
        e.armL.rotation.x = -0.25 + Math.sin(time * 2.4 + e.phase) * 0.1;
        e.armR.rotation.x = -0.25 - Math.sin(time * 2.4 + e.phase) * 0.1;
        e.armL.rotation.z = -0.12; e.armR.rotation.z = 0.12;
      } else {
        // chase
        let vx = nx * e.type.speed, vz = nz * e.type.speed;
        // separation from other demons
        for (const o of enemies) {
          if (o === e || o.dead) continue;
          const sx = e.root.position.x - o.root.position.x, sz = e.root.position.z - o.root.position.z;
          const sd = Math.hypot(sx, sz);
          const minD = (e.type.scale + o.type.scale) * 0.62;
          if (sd < minD && sd > 0.001) { vx += (sx / sd) * (minD - sd) * 7; vz += (sz / sd) * (minD - sd) * 7; }
        }
        // avoid stacking on top of the player
        if (dist < stopDist + 0.4) { vx *= 0.2; vz *= 0.2; }
        e.root.position.x += vx * dt;
        e.root.position.z += vz * dt;
        e.walkPhase += dt * e.type.speed * 2.7;
        const sw = Math.sin(e.walkPhase);
        e.legL.rotation.x = sw * 0.68; e.legR.rotation.x = -sw * 0.68;
        e.armL.rotation.x = -sw * 0.55 - 0.25; e.armR.rotation.x = sw * 0.55 - 0.25;
        e.armL.rotation.z = -0.14; e.armR.rotation.z = 0.14;
        e.rig.position.y = Math.abs(Math.sin(e.walkPhase)) * 0.08 * e.type.scale;
        e.rig.rotation.x = 0.14;
      }
    } else {
      // idle sway around home
      const hx = e.home.x + Math.sin(time * 0.35 + e.phase) * 0.9;
      const hz = e.home.z + Math.cos(time * 0.28 + e.phase) * 0.5;
      e.root.position.x += (hx - e.root.position.x) * (1 - Math.exp(-dt * 0.6));
      e.root.position.z += (hz - e.root.position.z) * (1 - Math.exp(-dt * 0.6));
      e.root.rotation.y = e.homeYaw + Math.sin(time * 0.4 + e.phase) * 0.4;
      e.rig.position.y = Math.sin(time * 1.5 + e.phase) * 0.035;
      e.rig.rotation.x = 0.08;
      e.armL.rotation.x = -0.2 + Math.sin(time * 1.2 + e.phase) * 0.08;
      e.armR.rotation.x = -0.2 - Math.sin(time * 1.2 + e.phase) * 0.08;
      e.armL.rotation.z = -0.12; e.armR.rotation.z = 0.12;
      e.legL.rotation.x = 0; e.legR.rotation.x = 0;
    }

    // lunge impulse toward player
    if (e.lunge > 0) {
      e.lunge -= dt;
      e.root.position.x += nx * 3.0 * dt;
      e.root.position.z += nz * 3.0 * dt;
    }

    // keep demons inside the avenue
    e.root.position.x = clamp(e.root.position.x, BOUNDS.xMin, BOUNDS.xMax);
    e.root.position.z = clamp(e.root.position.z, BOUNDS.zMin, BOUNDS.zMax);

    // health bar billboard anchor
    if (e.hb) {
      e.hb.visible = e.aggro || e.hp < e.maxHp;
      e.hb.position.set(e.root.position.x, e.root.position.y + e.hbY, e.root.position.z);
      e.hbFill.scale.x = Math.max(0, e.hp / e.maxHp);
    }
  }

  // remove dead entries from the active list for cheaper loops? keep for death anim; purge removed occasionally
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].removed) enemies.splice(i, 1);
  }
}

function updateIdleEnemies(time) {
  for (const e of enemies) {
    if (e.dead) continue;
    e.rig.position.y = Math.sin(time * 1.5 + e.phase) * 0.035;
    e.armL.rotation.x = -0.2 + Math.sin(time * 1.2 + e.phase) * 0.08;
    e.armR.rotation.x = -0.2 - Math.sin(time * 1.2 + e.phase) * 0.08;
  }
}

function updatePickups(dt, time) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.age += dt;
    if (p.age < 0.45) {
      p.group.position.x += p.vx * dt; p.group.position.z += p.vz * dt;
      p.vx *= Math.exp(-dt * 4); p.vz *= Math.exp(-dt * 4);
      p.group.position.x = clamp(p.group.position.x, BOUNDS.xMin, BOUNDS.xMax);
      p.group.position.z = clamp(p.group.position.z, -10, 6);
    }
    const dx = player.position.x - p.group.position.x, dz = player.position.z - p.group.position.z;
    const d = Math.hypot(dx, dz) || 0.001;
    if (p.age > 0.4 && d < 7) {
      const pull = Math.min(17, 5 + (7 - d) * 2.4);
      p.group.position.x += (dx / d) * pull * dt;
      p.group.position.z += (dz / d) * pull * dt;
    }
    p.group.position.y = 0.85 + Math.sin(time * 4 + p.phase) * 0.13;
    p.orb.rotation.y += dt * 3.2; p.orb.rotation.x += dt * 1.7;
    if (p.age > 0.25 && d < 0.85) {
      healPlayer(15);
      scene.remove(p.group);
      pickups.splice(i, 1);
    }
  }
}

function updateWorldFx(dt, time) {
  // ash drift
  const pos = ashPoints.geometry.attributes.position;
  for (let i = 0; i < ASH_COUNT; i++) {
    const d = ashData[i];
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    y -= d.v * dt * 0.55;
    x += (Math.sin(time * 0.6 + d.ph) * 0.25 + 0.22) * dt;
    z += Math.cos(time * 0.5 + d.ph) * 0.18 * dt;
    if (y < 0.15) {
      y = rand(15, 23);
      x = player.position.x + rand(-46, 46);
      z = rand(-15, 14);
    }
    if (x > player.position.x + 50) x -= 100;
    if (x < player.position.x - 50) x += 100;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;

  // fires
  for (const f of fires) {
    const fl = 0.82 + Math.sin(time * 11 + f.phase) * 0.11 + Math.sin(time * 27 + f.phase * 2.1) * 0.08;
    f.glow.scale.setScalar(4.2 * fl);
    f.glow.material.opacity = 0.5 + fl * 0.25;
    if (f.light) f.light.intensity = f.base * fl;
  }
  // flickering neon
  for (const s of neonSigns) {
    let o = 0.9;
    if (s.broken) {
      const v = Math.sin(time * 21 + s.phase) * Math.sin(time * 2.9 + s.phase);
      if (v > 0.25) o = 0.22;
    }
    s.mat.opacity = o;
  }
  // moon halo pulse
  moonHalo.material.opacity = 0.5 + Math.sin(time * 0.7) * 0.06;

  // sky follows camera horizontally
  sky.position.set(camera.position.x, 0, camera.position.z);

  // shadow frustum follows player
  moonLight.position.set(player.position.x - 22, 34, 14);
  moonLight.target.position.set(player.position.x, 0, 0);
  moonLight.target.updateMatrixWorld();

  // hurt overlay
  if (hurtFlash > 0) hurtFlash = Math.max(0, hurtFlash - dt * 1.9);
  dom.hurt.style.opacity = String(Math.min(0.9, hurtFlash * 0.9));
}

function updateIntroCamera(time) {
  const a = time * 0.16;
  const px = player.position.x, pz = player.position.z;
  const wide = window.innerWidth < 820;
  const shiftX = wide ? 0.0 : 2.6;
  // camera in front of the demon (north side), slowly swaying
  const cx = px + Math.sin(a) * 7.2 - 1.6;
  const cz = pz - 7.4 + Math.cos(a) * 1.4;
  const cy = 4.3 + Math.sin(a * 0.8) * 0.5;
  camera.position.set(cx, cy, cz);
  camLook.set(px + shiftX, 1.85, pz);
  camera.lookAt(camLook);
  // subtle slow orbit for the demon
  player.rotation.y = Math.PI + Math.sin(a * 0.65) * 0.35;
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
  const lookTarget = new THREE.Vector3(px + mouseX * 1.6, portrait ? 2.6 : 2.25, pz - (portrait ? 5.6 : 4.0));
  camLook.lerp(lookTarget, k);
  camera.lookAt(camLook);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 2.2);
    camera.position.x += (Math.random() - 0.5) * shake * 0.9;
    camera.position.y += (Math.random() - 0.5) * shake * 0.9;
  }
}

function updateHudTick(dt) {
  dom.timer.textContent = fmtTime(gameTime);
  dom.dashFill.style.width = (100 * (1 - clamp(dashCooldown / DASH_COOLDOWN, 0, 1))) + '%';
  dom.dashState.textContent = dashCooldown <= 0.01 ? 'PRONTO' : 'RECUPERO';

  // nearest enemy
  let best = null, bestD = Infinity;
  for (const e of enemies) {
    if (e.dead) continue;
    const d = Math.hypot(e.root.position.x - player.position.x, e.root.position.z - player.position.z);
    if (d < bestD) { bestD = d; best = e; }
  }
  let text;
  if (!best) text = 'LA METROPOLI TACE...';
  else if (bestD < 3.4) text = '<b>SPADA</b> — E &nbsp;·&nbsp; <b>SCATTO</b> — SPAZIO';
  else text = `TRACCIA · ${best.type.name.toUpperCase()} A ${Math.round(bestD)} M`;
  if (text !== hintLast) { hintLast = text; dom.hint.innerHTML = text; }

  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) dom.toast.classList.remove('show');
  }
}

/* ---------------------------------------------------------
   Main loop
   --------------------------------------------------------- */
resetRun();
// after reset, return to intro state (resetRun doesn't change state)
setState('intro');
camera.position.set(-1.6, 4.4, -3.4);

let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastT) / 1000;
  const dt = Math.min(rawDt, 0.05);
  lastT = now;
  const time = now / 1000;
  tunePerformance(rawDt);

  if (state === 'playing') {
    gameTime += dt;
    updatePlayer(dt, time);
    updateEnemies(dt, time);
    updatePickups(dt, time);
    updateSparks(dt);
    updateCamera(dt);
    updateHudTick(dt);
    if (victoryTimer > 0) {
      victoryTimer -= dt;
      if (victoryTimer <= 0 && remaining === 0) triggerVictory();
    }
  } else {
    // idle character animation for intro / pause / end states
    if (state !== 'dead' && state !== 'victory') {
      const sw = Math.sin(time * 1.2);
      rig.position.y = Math.sin(time * 1.9) * 0.025;
      rig.rotation.x = 0; rig.rotation.y = 0; rig.rotation.z = 0;
      legL.rotation.x = 0; legR.rotation.x = 0;
      armL.rotation.x = sw * 0.06; armL.rotation.z = -0.15;
      armR.rotation.x = -sw * 0.06; armR.rotation.z = 0.15;
      sword.position.set(0.68, 1.62 + Math.sin(time * 1.9) * 0.02, 0.12);
      sword.rotation.x = -0.08; sword.rotation.z = -0.25 + Math.sin(time * 1.3) * 0.03;
      capePivot.rotation.x = 0.12 + Math.sin(time * 1.7) * 0.045;
      auraRing.scale.setScalar(0.9 + Math.sin(time * 3.2) * 0.07);
      auraMat.opacity = 0.42 + Math.sin(time * 3.2) * 0.1;
      chestCore.scale.setScalar(1 + Math.sin(time * 4.5) * 0.1);
      swordGlow.material.opacity = 0.28 + Math.sin(time * 5) * 0.07;
    }
    if (state === 'intro') {
      updateIntroCamera(time);
      updateIdleEnemies(time);
    } else if (state === 'paused') {
      updateCamera(dt);
    } else if (state === 'dead') {
      // the demon collapses to the ground while the camera slowly orbits
      deathCinematic += dt;
      const k = 1 - Math.exp(-dt * 2.6);
      rig.rotation.x += (1.42 - rig.rotation.x) * k;
      rig.rotation.z += (0.1 - rig.rotation.z) * k;
      rig.position.y += (0.12 - rig.position.y) * k;
      legL.rotation.x += (0.22 - legL.rotation.x) * k;
      legR.rotation.x += (-0.12 - legR.rotation.x) * k;
      armL.rotation.x += (0.85 - armL.rotation.x) * k;
      armL.rotation.z += (-0.5 - armL.rotation.z) * k;
      armR.rotation.x += (0.55 - armR.rotation.x) * k;
      armR.rotation.z += (0.45 - armR.rotation.z) * k;
      sword.position.x += (0.92 - sword.position.x) * k;
      sword.position.y += (1.0 - sword.position.y) * k;
      sword.position.z += (0.15 - sword.position.z) * k;
      sword.rotation.x += (0.4 - sword.rotation.x) * k;
      sword.rotation.z += (-0.6 - sword.rotation.z) * k;
      capePivot.rotation.x += (0.05 - capePivot.rotation.x) * k;
      auraMat.opacity += (0 - auraMat.opacity) * k;
      swordGlow.material.opacity += (0.04 - swordGlow.material.opacity) * k;
      chestCore.scale.setScalar(1 + Math.sin(time * 2.2) * 0.04);
      const angle = player.rotation.y + 0.7 + deathCinematic * 0.12;
      const radius = 8.2;
      const tx = player.position.x + Math.sin(angle) * radius;
      const tz = player.position.z + Math.cos(angle) * radius;
      camera.position.x += (tx - camera.position.x) * (1 - Math.exp(-dt * 1.2));
      camera.position.z += (tz - camera.position.z) * (1 - Math.exp(-dt * 1.2));
      camera.position.y += (4.6 - camera.position.y) * (1 - Math.exp(-dt * 1.2));
      camLook.lerp(new THREE.Vector3(player.position.x, 0.85, player.position.z), 1 - Math.exp(-dt * 2));
      camera.lookAt(camLook);
    } else if (state === 'victory') {
      // the demon plants the sword and breathes under the first light
      victoryCinematic += dt;
      const k = 1 - Math.exp(-dt * 2.2);
      rig.rotation.x += (0 - rig.rotation.x) * k;
      rig.rotation.z += (0 - rig.rotation.z) * k;
      rig.position.y += (Math.sin(time * 1.9) * 0.03 - rig.position.y) * k;
      legL.rotation.x += (0 - legL.rotation.x) * k;
      legR.rotation.x += (0 - legR.rotation.x) * k;
      armL.rotation.x += (0.08 - armL.rotation.x) * k;
      armL.rotation.z += (-0.15 - armL.rotation.z) * k;
      armR.rotation.x += (-0.35 - armR.rotation.x) * k;
      armR.rotation.z += (0.1 - armR.rotation.z) * k;
      sword.position.x += (0.68 - sword.position.x) * k;
      sword.position.y += (1.28 - sword.position.y) * k;
      sword.position.z += (0.3 - sword.position.z) * k;
      sword.rotation.x += (2.25 - sword.rotation.x) * k;
      sword.rotation.z += (0.12 - sword.rotation.z) * k;
      capePivot.rotation.x = 0.14 + Math.sin(time * 1.6) * 0.04;
      auraRing.scale.setScalar(1.0 + Math.sin(time * 2.4) * 0.08);
      auraMat.opacity = 0.5 + Math.sin(time * 2.4) * 0.14;
      swordGlow.material.opacity = 0.34 + Math.sin(time * 3) * 0.08;
      chestCore.scale.setScalar(1 + Math.sin(time * 3.2) * 0.12);
      const angle = player.rotation.y + 0.7 + victoryCinematic * 0.12;
      const radius = 7.6;
      const tx = player.position.x + Math.sin(angle) * radius;
      const tz = player.position.z + Math.cos(angle) * radius;
      camera.position.x += (tx - camera.position.x) * (1 - Math.exp(-dt * 1.2));
      camera.position.z += (tz - camera.position.z) * (1 - Math.exp(-dt * 1.2));
      camera.position.y += (4.2 - camera.position.y) * (1 - Math.exp(-dt * 1.2));
      camLook.lerp(new THREE.Vector3(player.position.x, 1.75, player.position.z), 1 - Math.exp(-dt * 2));
      camera.lookAt(camLook);
    }
    updateSparks(dt * (state === 'intro' ? 1 : 0.4));
  }

  // billboards face the camera
  for (const e of enemies) if (e.hb && e.hb.visible) e.hb.quaternion.copy(camera.quaternion);

  updateWorldFx(dt, time);
  if (lowPower && !ultraLow) renderer.shadowMap.needsUpdate = (shadowTick++ % 2 === 0);
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

window.addEventListener('resize', () => {
  fitCameraFov();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Espone un piccolo hook per test automatici (nessuna funzione di gioco)
window.__ULTIMO_DEMONE__ = {
  get state() { return state; },
  get hp() { return hp; },
  get remaining() { return remaining; },
  get kills() { return kills; },
  get enemies() { return enemies; },
  get player() { return player; },
  get renderer() { return renderer; },
  get quality() { return { quality, lowPower, ultraLow }; },
};
