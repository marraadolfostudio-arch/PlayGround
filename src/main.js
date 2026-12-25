import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const app = document.getElementById('app');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x090b10);
scene.fog = new THREE.FogExp2(0x090b10, 0.012);

const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 400);
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

// Lighting
scene.add(new THREE.HemisphereLight(0x7186a8, 0x17100b, 1.25));
const moon = new THREE.DirectionalLight(0xb7c4df, 2.2);
moon.position.set(-25, 35, 15); moon.castShadow=true;
moon.shadow.mapSize.set(1024,1024); moon.shadow.camera.left=-45; moon.shadow.camera.right=45; moon.shadow.camera.top=45; moon.shadow.camera.bottom=-45;
scene.add(moon);

const world = new THREE.Group(); scene.add(world);
const mats={road:new THREE.MeshStandardMaterial({color:0x17191b,roughness:.95}),
  concrete:new THREE.MeshStandardMaterial({color:0x3a3b3d,roughness:.9}),
  dark:new THREE.MeshStandardMaterial({color:0x111217,roughness:.8}),
  red:new THREE.MeshStandardMaterial({color:0x641915,emissive:0x220300,roughness:.65}),
  metal:new THREE.MeshStandardMaterial({color:0x30343a,metalness:.7,roughness:.45}),
  bone:new THREE.MeshStandardMaterial({color:0xb9ad92,roughness:.8}),
  glow:new THREE.MeshStandardMaterial({color:0x5dd6ff,emissive:0x168ac4,emissiveIntensity:2})};

// Ground and broken avenue
const ground=new THREE.Mesh(new THREE.PlaneGeometry(180,180),mats.road); ground.rotation.x=-Math.PI/2; ground.receiveShadow=true; world.add(ground);
for(let i=-70;i<75;i+=10){
  const line=new THREE.Mesh(new THREE.BoxGeometry(.12,.01,4),new THREE.MeshBasicMaterial({color:0x4b4b40})); line.position.set(i,0.012,0); world.add(line);
}

function building(x,z,w,h,d,rotation=0){
  const g=new THREE.Group(); g.position.set(x,h/2,z); g.rotation.y=rotation;
  const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mats.concrete); b.castShadow=b.receiveShadow=true; g.add(b);
  const ruin=new THREE.Mesh(new THREE.ConeGeometry(w*.65,h*.24,4),mats.dark); ruin.position.set(w*.12,h*.62,d*.05); ruin.rotation.z=.08; g.add(ruin);
  const winMat=new THREE.MeshBasicMaterial({color:0x1c2630});
  for(let yy=-h*.35;yy<h*.38;yy+=3.3) for(let xx=-w*.38;xx<w*.39;xx+=3){
    if(Math.random()<.28) continue;
    const win=new THREE.Mesh(new THREE.PlaneGeometry(1.25,1.55),Math.random()<.08?mats.glow:winMat);
    win.position.set(xx,yy,d/2+.01); g.add(win);
  }
  world.add(g);
}
for(let i=-8;i<=8;i++){
  if(i%2===0){building(i*10,-20,7+Math.random()*5,12+Math.random()*14,8); building(i*10,20,7+Math.random()*5,10+Math.random()*16,8);}
  else {building(i*10,-18-Math.random()*4,9,14+Math.random()*12,7); building(i*10,19+Math.random()*4,9,13+Math.random()*10,7);}
}
// debris
for(let i=0;i<100;i++){
  const s=.15+Math.random()*1.1; const r=new THREE.Mesh(new THREE.DodecahedronGeometry(s,0),Math.random()<.15?mats.red:mats.dark); r.position.set((Math.random()-.5)*70,.1+(Math.random()*.15),(Math.random()-.5)*50); r.rotation.set(Math.random()*3,Math.random()*3,Math.random()*3); r.castShadow=true; world.add(r);
}

// Demon player
const player=new THREE.Group(); world.add(player);
function mesh(g,m){const o=new THREE.Mesh(g,m); o.castShadow=true; o.receiveShadow=true; return o;}
const torso=mesh(new THREE.CapsuleGeometry(.42,1.05,4,8),mats.bone); torso.position.y=1.65; player.add(torso);
const head=mesh(new THREE.SphereGeometry(.35,12,8),mats.bone); head.position.y=2.55; player.add(head);
const hornGeo=new THREE.ConeGeometry(.09,.6,6);
const lh=mesh(hornGeo,mats.bone); lh.position.set(-.25,2.87,0); lh.rotation.z=.55; player.add(lh);
const rh=lh.clone(); rh.position.x=.25; rh.rotation.z=-.55; player.add(rh);
const eyeMat=new THREE.MeshBasicMaterial({color:0xff3b20});
for(const x of [-.12,.12]){const eye=mesh(new THREE.SphereGeometry(.055,8,6),eyeMat); eye.position.set(x,2.58,.31); player.add(eye)}
const cloak=mesh(new THREE.ConeGeometry(.72,1.55,8),mats.red); cloak.position.y=1.15; cloak.rotation.x=Math.PI; player.add(cloak);
const sword=new THREE.Group(); sword.position.set(.55,1.25,.25); sword.rotation.z=-.25;
const blade=mesh(new THREE.BoxGeometry(.09,1.7,.035),mats.metal); blade.position.y=.65; sword.add(blade);
const tip=mesh(new THREE.ConeGeometry(.065,.35,4),mats.metal); tip.position.y=1.67; sword.add(tip);
const hilt=mesh(new THREE.BoxGeometry(.55,.09,.09),mats.red); hilt.position.y=-.25; sword.add(hilt);
player.add(sword);

const enemies=[];
function spawnEnemy(x,z){
  const e=new THREE.Group(); e.position.set(x,0,z); e.userData={hp:75,hit:0,attack:0,speed:.018+Math.random()*.012};
  const body=mesh(new THREE.CapsuleGeometry(.38,1.1,4,7),mats.dark); body.position.y=1.45; e.add(body);
  const ehead=mesh(new THREE.SphereGeometry(.38,10,7),mats.bone); ehead.position.y=2.35; e.add(ehead);
  for(const sx of [-.16,.16]){const eye=mesh(new THREE.SphereGeometry(.06,8,6),eyeMat); eye.position.set(sx,2.38,.34); e.add(eye)}
  for(const sx of [-.24,.24]){const horn=mesh(hornGeo,mats.bone); horn.position.set(sx,2.72,0); horn.rotation.z=sx*2; e.add(horn)}
  world.add(e); enemies.push(e);
}
for(let i=0;i<8;i++) spawnEnemy(-28+Math.random()*56, -8-Math.random()*24);

const keys={}; addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyE')attack();}); addEventListener('keyup',e=>keys[e.code]=false);
let mouseX=0,mouseY=0; addEventListener('mousemove',e=>{mouseX=(e.clientX/innerWidth-.5)*1.5; mouseY=(e.clientY/innerHeight-.5)*.8});
let attacking=false, attackT=0, playerHP=100, kills=0, objective=8, gameOver=false, won=false;
function attack(){if(attacking||gameOver||won)return; attacking=true; attackT=.28;
  for(const e of enemies){if(e.parent&&!e.userData.dead){const d=e.position.distanceTo(player.position); if(d<2.25){const dir=new THREE.Vector3().subVectors(e.position,player.position).normalize(); if(dir.dot(new THREE.Vector3(0,0,-1).applyQuaternion(player.quaternion))>.15||d<1.3){e.userData.hp-=34;e.userData.hit=.18; if(e.userData.hp<=0){e.userData.dead=true; kills++; objective--; world.remove(e);}}}}}
}

// HUD
const hud=document.createElement('div'); hud.innerHTML=`
<style>#hud{position:fixed;inset:0;pointer-events:none;color:#ddd;font-family:'Courier New',monospace;text-shadow:0 2px 8px #000}#top{position:absolute;left:24px;top:20px}#title{font-size:18px;letter-spacing:5px;color:#8fc4d1}#date{font-size:11px;color:#7d858b;margin-top:5px}#bars{position:absolute;left:24px;bottom:26px;width:260px}label{font-size:11px;letter-spacing:2px}.bar{height:10px;border:1px solid #6a777b;margin:7px 0 12px;background:#111;transform:skewX(-12deg)}#hpfill{height:100%;width:100%;background:linear-gradient(90deg,#7e1c18,#bd4d37);box-shadow:0 0 12px #a63228}#objective{position:absolute;right:25px;top:20px;text-align:right;font-size:12px;letter-spacing:1px}#objective b{display:block;font-size:30px;color:#a7b8b7}#controls{position:absolute;right:25px;bottom:22px;font-size:10px;color:#9ba4a5;text-align:right}#cross{position:absolute;left:50%;top:50%;width:16px;height:16px;transform:translate(-50%,-50%);border:1px solid rgba(180,220,220,.45);border-radius:50%}#screen{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;background:rgba(4,6,8,.82);font-size:42px;letter-spacing:8px;text-align:center;pointer-events:auto;display:none}#screen small{font-size:12px;letter-spacing:3px;margin-top:20px;color:#9da7a4}</style>
<div id="top"><div id="title">ULTIMO DEMONE</div><div id="date">METROPOLI 2065 // ACCESSO 07</div></div><div id="bars"><label>INTEGRITÀ DEMONICA</label><div class="bar"><div id="hpfill"></div></div></div><div id="objective">OBIETTIVO<b id="count">8</b>DEMONE OSTILI</div><div id="controls">WASD / FRECCE — MUOVI<br>MOUSE — GUARDA · E — SPADA</div><div id="cross"></div><div id="screen"><span id="screenText"></span><small>Ricarica la pagina per ricominciare</small></div>`;
app.appendChild(hud);

const clock=new THREE.Clock();
player.position.set(0,0,14); player.rotation.y=Math.PI;
function animate(){
 requestAnimationFrame(animate); const dt=Math.min(clock.getDelta(),.033);
 if(!gameOver&&!won){
  const speed=keys.ShiftLeft||keys.ShiftRight?7:4.6;
  let mx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);
  let mz=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
  if(mx||mz){const len=Math.hypot(mx,mz);mx/=len;mz/=len; player.position.x+=mx*speed*dt; player.position.z+=mz*speed*dt;
   player.rotation.y=Math.atan2(mx,mz)+Math.PI + mouseX*.18;
  } else player.rotation.y+=(-Math.PI+mouseX*.45-player.rotation.y)*.08;
  player.position.x=Math.max(-64,Math.min(64,player.position.x)); player.position.z=Math.max(-38,Math.min(36,player.position.z));
  if(attacking){attackT-=dt; sword.rotation.z=-.25-Math.sin((.28-Math.max(0,attackT))/.28*Math.PI)*1.8; if(attackT<=0){attacking=false;sword.rotation.z=-.25}}
  for(const e of enemies){if(e.userData.dead)continue; const d=e.position.distanceTo(player.position); const dir=new THREE.Vector3().subVectors(player.position,e.position).normalize();
   if(d<14){e.rotation.y=Math.atan2(dir.x,dir.z); if(d>1.55){e.position.addScaledVector(dir,e.userData.speed*dt*35)} else {e.userData.attack-=dt;if(e.userData.attack<=0){e.userData.attack=.9;playerHP-=8;e.userData.hit=.25; if(playerHP<=0){playerHP=0;gameOver=true;const s=document.getElementById('screen');s.style.display='flex';s.firstElementChild.textContent='IL DEMONE È CADUTO'}}}}
   if(e.userData.hit>0)e.userData.hit-=dt;
  }
  document.getElementById('hpfill').style.width=playerHP+'%'; document.getElementById('count').textContent=objective;
  if(objective===0&&!won){won=true;const s=document.getElementById('screen');s.style.display='flex';s.firstElementChild.textContent='VIETATA ZONA BONIFICATA'}
 }
 const camTarget=new THREE.Vector3(player.position.x,1.9,player.position.z);
 camera.position.lerp(new THREE.Vector3(player.position.x+mouseX*7,10.5+mouseY*3,player.position.z+13),.055); camera.lookAt(camTarget);
 renderer.render(scene,camera);
}
animate();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
