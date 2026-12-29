import * as THREE from '../vendor/three.module.js';
import { clamp, lerp, smoothstep, mulberry32 } from './noise.js';

/* =========================================================
   Dynamic sky dome, sun + moon, stars, drifting voxel clouds,
   directional sunlight with shadows and time-of-day palette.
   ========================================================= */

const TAU = Math.PI * 2;

export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.time = 9;
    this.underwater = false;

    // ----- sky dome -----
    this.uniforms = {
      uTop: { value: new THREE.Color(0x3f84e6) },
      uHorizon: { value: new THREE.Color(0xaed7ff) },
      uSunColor: { value: new THREE.Color(0xfff3c4) },
      uSunDir: { value: new THREE.Vector3(0.3, 0.8, -0.28).normalize() },
      uStars: { value: 0.0 },
      uTime: { value: 0.0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: this.uniforms,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop, uHorizon, uSunColor, uSunDir;
        uniform float uStars, uTime;
        float hash(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, sqrt(h));
          float sd = max(dot(d, uSunDir), 0.0);
          float sunVis = smoothstep(-0.10, 0.02, uSunDir.y);
          if (sunVis > 0.001 && sd > 0.001) {
            float disc = smoothstep(0.99915, 0.99955, sd);
            float glow = pow(sd, 90.0) * 0.42 + pow(sd, 9.0) * 0.16;
            col += uSunColor * (disc * 2.0 + glow) * sunVis;
          }
          // moon + twinkling stars fade in with uStars (only evaluated at night)
          if (uStars > 0.01) {
            float md = max(dot(d, -uSunDir), 0.0);
            float mdisc = smoothstep(0.99925, 0.99955, md);
            col += vec3(0.82, 0.90, 1.0) * (mdisc * 1.25 + pow(md, 140.0) * 0.25) * uStars;
            vec3 cell = floor(d * 240.0);
            float rnd = hash(cell);
            float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + rnd * 60.0);
            float star = smoothstep(0.9973, 0.9992, rnd) * smoothstep(0.03, 0.22, d.y);
            col += vec3(0.88, 0.94, 1.0) * star * twinkle * uStars * 1.6;
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), skyMat);
    this.dome.renderOrder = -20;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // ----- lights -----
    this.hemi = new THREE.HemisphereLight(0xbfd9ff, 0x7a6749, 1.25);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff4de, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -46; sc.right = 46; sc.top = 46; sc.bottom = -46;
    sc.near = 5; sc.far = 190;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.06;
    scene.add(this.sun);
    scene.add(this.sun.target);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.12);
    scene.add(this.ambient);

    // ----- clouds (one instanced draw call for every cloud block) -----
    this.cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff, transparent: true, opacity: 0.84, depthWrite: false, fog: true,
    });
    this.cloudGeo = new THREE.BoxGeometry(1, 1, 1);
    this.cloudGroup = new THREE.Group();
    this.clouds = [];
    this.cloudParts = [];
    const rng = mulberry32(9071);
    for (let i = 0; i < 34; i++) {
      const count = 2 + Math.floor(rng() * 4);
      const cloud = {
        x: (rng() - 0.5) * 500, y: 54 + rng() * 16, z: (rng() - 0.5) * 500,
        speed: 1.1 + rng() * 1.6, parts: [],
      };
      for (let p = 0; p < count; p++) {
        const part = {
          ox: (p - count / 2) * 7 + rng() * 4, oy: (rng() - 0.5) * 1.2, oz: (rng() - 0.5) * 6,
          sx: 7 + rng() * 14, sy: 1.4 + rng() * 1.4, sz: 5 + rng() * 8,
        };
        cloud.parts.push(part);
        this.cloudParts.push({ cloud: i, ...part });
      }
      this.clouds.push(cloud);
    }
    this.cloudMesh = new THREE.InstancedMesh(this.cloudGeo, this.cloudMat, this.cloudParts.length);
    this.cloudMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cloudMesh.frustumCulled = false;
    this.cloudDummy = new THREE.Object3D();
    this.cloudGroup.add(this.cloudMesh);
    this.cloudGroup.renderOrder = 1;
    scene.add(this.cloudGroup);
    this._updateClouds(0, new THREE.Vector3());

    // ----- palette scratch -----
    this.cNightTop = new THREE.Color(0x050916);
    this.cDayTop = new THREE.Color(0x3b82e6);
    this.cDuskTop = new THREE.Color(0x394c8f);
    this.cNightHor = new THREE.Color(0x0d1730);
    this.cDayHor = new THREE.Color(0xaed7ff);
    this.cDuskHor = new THREE.Color(0xff9a5c);
    this.cNightFog = new THREE.Color(0x0d1730);
    this.cDayFog = new THREE.Color(0xb9dcfa);
    this.cDuskFog = new THREE.Color(0xe89a68);
    this.cNightHemiSky = new THREE.Color(0x334a7a);
    this.cDayHemiSky = new THREE.Color(0xc4dcff);
    this.cNightHemiGnd = new THREE.Color(0x1b2030);
    this.cDayHemiGnd = new THREE.Color(0x7c6b4b);
    this.cNightSun = new THREE.Color(0x91a8ff);
    this.cDaySun = new THREE.Color(0xfff4de);
    this.cDuskSun = new THREE.Color(0xffab5e);
    this.cDayCloud = new THREE.Color(0xffffff);
    this.cDuskCloud = new THREE.Color(0xffc7a3);
    this.cNightCloud = new THREE.Color(0x394464);
    this._top = new THREE.Color();
    this._hor = new THREE.Color();
    this._fog = new THREE.Color();
    this._tmp = new THREE.Color();
    this._lightDir = new THREE.Vector3();
    this.sunDir = new THREE.Vector3(0.3, 0.8, -0.28).normalize();
  }

  setTime(hours) { this.time = ((hours % 24) + 24) % 24; }

  update(hours, cameraPos, dt, underwater = false, elapsed = 0) {
    this.time = ((hours % 24) + 24) % 24;
    const a = ((this.time - 6) / 24) * TAU;
    this.sunDir.set(Math.cos(a) * 0.92, Math.sin(a), -0.28).normalize();
    const sy = this.sunDir.y;
    const day = smoothstep(-0.12, 0.22, sy);
    const night = 1 - smoothstep(-0.22, 0.02, sy);
    // golden glow peaks when sun crosses the horizon
    const dusk = clamp(1 - Math.abs(sy + 0.03) / 0.30, 0, 1);
    const duskAmt = Math.pow(dusk, 0.8);

    // sky colours
    this._top.copy(this.cNightTop).lerp(this.cDayTop, day);
    this._top.lerp(this.cDuskTop, duskAmt * 0.42);
    this._hor.copy(this.cNightHor).lerp(this.cDayHor, day);
    this._hor.lerp(this.cDuskHor, duskAmt * 0.86);
    this.uniforms.uTop.value.copy(this._top);
    this.uniforms.uHorizon.value.copy(this._hor);
    this.uniforms.uSunDir.value.copy(this.sunDir);
    this.uniforms.uSunColor.value.copy(this.cDuskSun).lerp(this.cDaySun, smoothstep(0.0, 0.35, sy));
    this.uniforms.uStars.value = night * 0.95;
    this.uniforms.uTime.value = elapsed;

    // fog
    this._fog.copy(this.cNightFog).lerp(this.cDayFog, day);
    this._fog.lerp(this.cDuskFog, duskAmt * 0.66);
    this.underwater = underwater;
    this.dome.visible = !underwater;
    this.cloudGroup.visible = !underwater;
    if (underwater) {
      const uw = this._tmp.setRGB(0.035, 0.19, 0.32);
      uw.lerp(this.cDayHor, 0.12 * day);
      this.scene.fog.color.copy(uw);
      this.scene.fog.density = 0.075;
      this.scene.background = uw;
    } else {
      this.scene.fog.color.copy(this._fog);
      this.scene.fog.density = 0.0068;
      this.scene.background = this._fog;
    }

    // lights
    const sunUp = sy > 0.0;
    const lightDir = this._lightDir;
    if (sunUp) lightDir.copy(this.sunDir);
    else lightDir.set(-this.sunDir.x, -this.sunDir.y, -this.sunDir.z);
    this.hemi.color.copy(this.cNightHemiSky).lerp(this.cDayHemiSky, day);
    this.hemi.groundColor.copy(this.cNightHemiGnd).lerp(this.cDayHemiGnd, day);
    this.hemi.intensity = lerp(0.86, 1.28, day);
    this.ambient.intensity = lerp(0.110, 0.14, day);

    if (sunUp) {
      const warm = smoothstep(0.0, 0.34, sy);
      this.sun.color.copy(this.cDuskSun).lerp(this.cDaySun, warm);
      this.sun.intensity = lerp(1.7, 2.65, warm);
    } else {
      this.sun.color.copy(this.cNightSun);
      this.sun.intensity = lerp(1.35, 0.95, clamp(-sy * 3, 0, 1));
    }
    this.sun.position.copy(cameraPos).addScaledVector(lightDir, 95);
    this.sun.target.position.copy(cameraPos);
    this.sun.target.updateMatrixWorld();

    // dome follows camera
    this.dome.position.copy(cameraPos);

    // clouds
    this.cloudMat.color.copy(this.cNightCloud).lerp(this.cDayCloud, day);
    this.cloudMat.color.lerp(this.cDuskCloud, duskAmt * 0.55);
    this._updateClouds(dt, cameraPos);
  }

  _updateClouds(dt, cameraPos) {
    const lim = 250;
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > cameraPos.x + lim) c.x -= lim * 2;
      else if (c.x < cameraPos.x - lim) c.x += lim * 2;
      if (c.z > cameraPos.z + lim) c.z -= lim * 2;
      else if (c.z < cameraPos.z - lim) c.z += lim * 2;
    }
    const d = this.cloudDummy;
    for (let i = 0; i < this.cloudParts.length; i++) {
      const p = this.cloudParts[i], c = this.clouds[p.cloud];
      d.position.set(c.x + p.ox, c.y + p.oy, c.z + p.oz);
      d.scale.set(p.sx, p.sy, p.sz);
      d.updateMatrix();
      this.cloudMesh.setMatrixAt(i, d.matrix);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }
}
