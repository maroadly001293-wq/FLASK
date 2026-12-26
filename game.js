
(function(){
// ============ إعدادات الـ bodycam (عدّل الأرقام كما تشاء) ============
const CFG = {
  walkSpeed: 2.4,        // سرعة المشي
  runSpeed: 4.8,         // سرعة الركض
  fov: 82,               // زاوية الرؤية (أكبر = عدسة أوسع)
  camHeight: 1.45,       // ارتفاع الكاميرا (على الصدر)
  bobWalk: 0.045,        // قوة اهتزاز المشي
  bobRun: 0.08,          // قوة اهتزاز الركض
  stepFreqWalk: 7.4,     // سرعة الخطوات
  stepFreqRun: 10.2,
  rollAmount: 0.028,     // ميلان الكاميرا أثناء المشي
  turnRoll: 0.72,        // ميلان عند الدوران
  lagYaw: 2.8,             // تأخر الكاميرا بالدوران (أقل = تأخر أكثر)
  lagPitch: 3.8,
  breathe: 0.011,        // حركة التنفس عند الوقوف
  sway: 0.009,           // ارتجاف عشوائي بطيء
  lookSens: 0.005,       // حساسية النظر باللمس
  mouseSens: 0.0022
};

if(typeof THREE==='undefined'){ throw new Error('مكتبة three.min.js لم تُحمَّل - تأكد أنها في نفس المجلد'); }
if(window.S) S('Three.js ✓');
// ============ المشهد ============
const canvas = document.getElementById('view');
const touchDevice = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
let renderer;
try{ renderer = new THREE.WebGLRenderer({canvas, antialias:false}); }
catch(e){ if(window.S) S('WebGL ✗',true); throw new Error('المتصفح لا يدعم WebGL أو هو معطّل'); }
if(window.S) S('WebGL ✓');
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, touchDevice ? 1 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0d10);
scene.fog = new THREE.FogExp2(0x0b0d10, 0.045);
const camera = new THREE.PerspectiveCamera(CFG.fov, 1, 0.03, 200);
scene.add(camera);

// أرضية بشبكة
function gridTexture(){
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2a2e33'; g.fillRect(0,0,256,256);
  for(let i=0;i<1500;i++){ g.fillStyle = `rgba(${Math.random()*60+20|0},${Math.random()*60+25|0},${Math.random()*60+30|0},.25)`; g.fillRect(Math.random()*256,Math.random()*256,2,2); }
  g.strokeStyle = '#444a52'; g.lineWidth = 3; g.strokeRect(0,0,256,256);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60,60);
  return t;
}
World.build(scene);

// إضاءة خافتة + كشاف على الكاميرا
scene.add(new THREE.HemisphereLight(0xfff1b8, 0x6b5a24, 1.55));
if(window.Mission) Mission.setup(scene);
const flash = new THREE.SpotLight(0xfff2dd, 2.2, 40, 0.5, 0.45, 1.2);
flash.castShadow = true; flash.shadow.bias = -0.0006; flash.shadow.normalBias = 0.02; flash.shadow.mapSize.set(touchDevice ? 256 : 512, touchDevice ? 256 : 512);
flash.shadow.camera.near = 0.3;
scene.add(flash, flash.target);   // الكشاف على الخوذة، يتحرك في loop
const lamp = {pos:new THREE.Vector3(), dir:new THREE.Vector3(0,0,-1), want:new THREE.Vector3()};
let flashlightOn=true, handLampBlend=0, handLampT=1;
function toggleFlashlight(){
  flashlightOn=!flashlightOn; handLampT=0;
  const b=document.getElementById('lightBtn'); if(b) b.textContent=flashlightOn?'LIGHT ON':'LIGHT OFF';
  if(window.Weapon&&Weapon.sound){Weapon.sound.init();Weapon.sound.resume();Weapon.sound.tick();}
}
const lightBtn=document.getElementById('lightBtn');
if(lightBtn){ lightBtn.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();toggleFlashlight();}); }
addEventListener('keydown',e=>{if(!e.repeat&&e.code==='KeyL'&&active){e.preventDefault();toggleFlashlight();}});
const sway = {x:0, y:0, vx:0, vy:0, yaw:0, pitch:0};
// ارتداد الكاميرا (نابض) + اهتزاز الطلقة
const rc={p:0,vp:0,y:0,vy:0,s:0};
function recoil(up,side,shake){ P.pitch=Math.min(1.35,P.pitch+up*.45); P.yaw+=side*.5; rc.vp+=up*16; rc.vy+=side*14; rc.s=Math.max(rc.s,shake); }

// الكبسولة (غير مرئية لكن ظلها يظهر على الأرض)
const body = new THREE.Group();
const bm = new THREE.MeshStandardMaterial({color:0xcccccc});
const cyl = new THREE.Mesh(new THREE.CylinderGeometry(.35,.35,1.0,16), bm);
const capTop = new THREE.Mesh(new THREE.SphereGeometry(.35,16,12), bm); capTop.position.y = .5;
const capBot = new THREE.Mesh(new THREE.SphereGeometry(.35,16,12), bm); capBot.position.y = -.5;
[cyl,capTop,capBot].forEach(m=>{ m.castShadow = true; m.material.colorWrite = false; body.add(m); });
body.position.y = .85; scene.add(body);

// ============ المناظير الثلاثة ============
// posK/rotK = قوة الاهتزاز الإضافي بالكود فوق حركة العظام ، lag = تأخر الكاميرا ، frame = إطار التسجيل (REC + حبيبات)
const MODES = {
  chest:  { label:'CAM-01 CHEST',  btn:'CHEST',  fov:82, lagYaw:3.5, lagPitch:3.8, posK:.45, rotK:1.0, hideHead:false },
  helmet: { label:'CAM-02 HELMET', btn:'HELMET', fov:92, lagYaw:6.5, lagPitch:7.0, posK:.28, rotK:.70, hideHead:true  },
  eyes:   { label:'EYES',          btn:'EYES',   fov:74, lagYaw:16,  lagPitch:16,  posK:.12, rotK:.30, hideHead:true  }
};
const ORDER = ['chest','helmet','eyes'];
let modeKey = 'chest', M = MODES.chest;
const camBtn = document.getElementById('camBtn');
function setMode(k){
  if(!MODES[k]) return;
  modeKey = k; M = MODES[k];
  document.body.classList.remove('mode-chest','mode-helmet','mode-eyes'); document.body.classList.add('mode-'+k);
  if(camBtn) camBtn.textContent = '📷 ' + M.btn;
  const lbl = document.getElementById('camName'); if(lbl) lbl.textContent = M.label;
  document.body.classList.add('camflash'); setTimeout(()=>document.body.classList.remove('camflash'), 160);
}
function cycleMode(){ setMode(ORDER[(ORDER.indexOf(modeKey)+1)%ORDER.length]); }
if(camBtn){
  camBtn.addEventListener('touchstart',e=>{ e.stopPropagation(); e.preventDefault(); },{passive:false});
  camBtn.addEventListener('touchend',e=>{ e.stopPropagation(); e.preventDefault(); cycleMode(); },{passive:false});
  camBtn.addEventListener('click',cycleMode);
}
addEventListener('keydown',e=>{ if(e.repeat) return;
  if(e.code==='KeyC') cycleMode();
  else if(e.code==='Digit1') setMode('chest'); else if(e.code==='Digit2') setMode('helmet'); else if(e.code==='Digit3') setMode('eyes'); });

// ============ تحميل الشخصية ============
if(window.Weapon && THREE.GLTFLoader){ Weapon.init(camera, scene); Weapon.bindControls(); if(window.Melee) Melee.init(camera, scene); if(window.VSS) VSS.init(camera, scene); if(window.Shotgun) Shotgun.init(camera); }

if(window.Player && THREE.GLTFLoader){
  Player.load(scene, 'models/bill.glb?v=1', ()=>{
    scene.remove(body);
    if(window.S) S('الشخصية ✓');
  });
} else if(window.S) S('GLTFLoader/Player غير محمّل', true);


// ============ حالة اللاعب ============
const P = {x:0,y:0,z:0,vx:0,vy:0,vz:0, yaw:0, pitch:0, camYaw:0, camPitch:0, bodyYaw:0, bob:0, speedNow:0, turnVel:0, t:0, dirX:0, dirY:-1, crouch:false, air:false, h:1.70, crouchK:0, airK:0, dip:0, land:0};
const keys = {}; let moveVec = {x:0,y:0}; let running = false; let active = false;

// ============ القفز والانحناء ============
function jump(){
  if(!active||P.air) return;
  if(P.crouch){ toggleCrouch(); return; }
  P.vy=4.1; P.air=true; P.dip=.18;
}
function toggleCrouch(){
  if(!active||(P.crouch&&!World.canStand(P))) return;
  P.crouch=!P.crouch; P.h=P.crouch?1.05:1.70;
}
for(const [id,fn] of [['jumpBtn',jump],['crouchBtn',toggleCrouch]]){
  const b=document.getElementById(id); if(b) b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn();});
}
addEventListener('keydown',e=>{ if(e.repeat||!active) return; if(e.code==='Space'){e.preventDefault();jump();} else if(e.code==='KeyZ') toggleCrouch(); });

// ============ التفاعل مع البيئة ============
let gunWall=0, touchWall=0; const wallPos=new THREE.Vector3(), wallNormal=new THREE.Vector3();
function senseWalls(dt){
  const o=camera.position, f=camera.getWorldDirection(new THREE.Vector3());
  const front=World.raycast(o,f,.85);
  gunWall+=((front?1-front.distance/.85:0)-gunWall)*(1-Math.exp(-10*dt));
  // جدار على اليسار: تمتد اليد اليسرى وتستند إليه
  const d=new THREE.Vector3(-.8,0,-.6).applyAxisAngle(new THREE.Vector3(0,1,0),P.yaw).normalize();
  const side=World.raycast(new THREE.Vector3(o.x,o.y-.2,o.z),d,.75);
  const free=side&&Math.abs(side.normal.y)<.4&&!running&&!P.air&&flashlightOn&&!(window.Weapon&&Weapon.aimBlend>.1)&&!(window.Melee&&Melee.active)&&!(window.VSS&&VSS.active);
  if(free){ wallPos.copy(side.point).addScaledVector(side.normal,.05); wallNormal.copy(side.normal); }
  touchWall+=((free?1:0)-touchWall)*(1-Math.exp(-6*dt));
}

// ============ التحكم ============
addEventListener('keydown',e=>{ if(active && ['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code)) e.preventDefault(); keys[e.code]=true; });
addEventListener('keyup',e=>keys[e.code]=false);
canvas.addEventListener('click',()=>{ if(active && !touchDevice && canvas.requestPointerLock){ try{ const lock=canvas.requestPointerLock(); if(lock && lock.catch) lock.catch(()=>{}); }catch(e){} } });
addEventListener('mousemove',e=>{
  if(document.pointerLockElement===canvas){ look(e.movementX*CFG.mouseSens, e.movementY*CFG.mouseSens); }
});
function look(dx,dy){
  if(window.VSS&&VSS.scoped){ dx*=.45; dy*=.45; }
  P.yaw -= dx; P.turnVel += -dx;
  P.pitch = Math.max(-1.35, Math.min(1.35, P.pitch - dy));
}
// اللمس
const base = document.getElementById('stickBase'), knob = document.getElementById('stickKnob');
let moveId = null, lookId = null, mo = {x:0,y:0}, lastLook = {x:0,y:0};
function restStick(){ base.style.display='block'; base.style.left='95px'; base.style.top=(innerHeight-115)+'px'; base.style.opacity='.45'; knob.style.transform='translate(0,0)'; }
function clearInputs(){
  for(const code in keys) keys[code]=false;
  if(window.Weapon){Weapon.setAiming(false);Weapon.setSprinting(false);}
  moveVec={x:0,y:0}; moveId=null; lookId=null;
  base.style.display='none';
}
addEventListener('blur',clearInputs);
document.addEventListener('visibilitychange',()=>{ if(document.hidden) clearInputs(); });
addEventListener('resize',()=>{ if(active && moveId===null) restStick(); });
addEventListener('touchstart',e=>{
  if(!active) return;
  if(e.target && e.target.closest && e.target.closest('#weaponControls,#camBtn')) return;
  for(const t of e.changedTouches){
    if(t.clientX < innerWidth/2 && moveId===null){
      moveId = t.identifier; mo = {x:t.clientX,y:t.clientY};
      base.style.display='block'; base.style.opacity='1'; base.style.left=mo.x+'px'; base.style.top=mo.y+'px'; knob.style.transform='translate(0,0)';
    } else if(t.clientX >= innerWidth/2 && lookId===null){
      lookId = t.identifier; lastLook = {x:t.clientX,y:t.clientY};
    }
  }
},{passive:false});
addEventListener('touchmove',e=>{
  if(!active) return;   // حتى يمكن تمرير شاشة البداية
  e.preventDefault();
  for(const t of e.changedTouches){
    if(t.identifier===moveId){
      let dx = t.clientX-mo.x, dy = t.clientY-mo.y; const R = 55, d = Math.hypot(dx,dy);
      if(d>R){ dx*=R/d; dy*=R/d; }
      moveVec = {x:dx/R, y:dy/R};
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if(t.identifier===lookId){
      look((t.clientX-lastLook.x)*CFG.lookSens, (t.clientY-lastLook.y)*CFG.lookSens);
      lastLook = {x:t.clientX,y:t.clientY};
    }
  }
},{passive:false});
function endTouch(e){
  for(const t of e.changedTouches){
    if(t.identifier===moveId){ moveId=null; moveVec={x:0,y:0}; restStick(); }
    if(t.identifier===lookId){ lookId=null; }
  }
}
addEventListener('touchend',endTouch); addEventListener('touchcancel',endTouch);

// ============ الحلقة الرئيسية ============
function resize(){
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix();
  grain.width = 128; grain.height = Math.round(128*innerHeight/innerWidth);
}
const grain = document.getElementById('grain'); const gctx = grain.getContext('2d');
addEventListener('resize',resize); resize();
function drawGrain(){
  const img = gctx.createImageData(grain.width, grain.height), d = img.data;
  for(let i=0;i<d.length;i+=4){ const v = Math.random()*255; d[i]=d[i+1]=d[i+2]=v; d[i+3]=255; }
  gctx.putImageData(img,0,0);
}

const clock = new THREE.Clock(); let grainT = 0, recT = 0;
function loop(){
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  P.t += dt;
  if(active){
    // إدخال الحركة
    let ix = moveVec.x, iy = moveVec.y;
    if(keys.KeyW||keys.ArrowUp) iy -= 1; if(keys.KeyS||keys.ArrowDown) iy += 1;
    if(keys.KeyA||keys.ArrowLeft) ix -= 1; if(keys.KeyD||keys.ArrowRight) ix += 1;
    const mag = window.Mission && Mission.busy ? 0 : Math.min(1, Math.hypot(ix,iy));
    running = keys.ShiftLeft || keys.ShiftRight || (moveId!==null && mag>0.9) || (window.Weapon && Weapon.sprintHeld);
    if(P.crouch||mag<.01) running=false;
    if(window.Weapon) Weapon.setSprinting(running);
    // تسارع وتباطؤ ناعمان على متجه السرعة نفسه
    const speed = mag * (P.crouch ? 1.2 : running ? CFG.runSpeed : CFG.walkSpeed) * (window.VSS&&VSS.active&&!Melee.active?VSS.speedK:1), len = Math.hypot(ix,iy) || 1;
    const nx = ix/len, ny = iy/len; if(mag>0.01){ P.dirX = nx; P.dirY = ny; }
    const sin = Math.sin(P.yaw), cos = Math.cos(P.yaw);
    const k = 1 - Math.exp(-(mag>0.01 ? 4.5 : 6.5)*dt);
    P.vx += ((nx*cos + ny*sin)*speed - P.vx)*k;
    P.vz += ((-nx*sin + ny*cos)*speed - P.vz)*k;
    const ox = P.x, oz = P.z, oy = P.y;
    World.move(P, P.vx*dt, P.vz*dt);
    if(dt>0){ P.vx = (P.x-ox)/dt; P.vz = (P.z-oz)/dt; }   // عند الحائط تتوقف حركة المشي
    World.updateVertical(P,dt);
    // تنعيم الدرج: الكاميرا تلحق الارتفاع الجديد تدريجيا
    if(!P.air && Math.abs(P.y-oy)<.65) P.stepS=Math.max(-.35,Math.min(.35,(P.stepS||0)+oy-P.y));
    P.stepS=(P.stepS||0)*Math.exp(-12*dt);
    if(P.land){ P.dip=Math.min(.85,P.land/6.5); P.land=0; }
    P.crouchK+=((P.crouch?1:0)-P.crouchK)*(1-Math.exp(-9*dt));
    P.airK+=((P.air?1:0)-P.airK)*(1-Math.exp(-12*dt));
    P.dip*=Math.exp(-6*dt);
    P.speedNow = Math.hypot(P.vx,P.vz);
  }
  // الكبسولة
  body.position.set(P.x, (P.y||0)+.85, P.z); body.rotation.y = P.yaw;

  // الجسم يلحق اتجاه اللاعب بتأخر خفيف ، والكاميرا لها تأخرها الخاص حسب المنظور
  const turnD = P.yaw - P.bodyYaw;
  if(P.speedNow>.3 || Math.abs(turnD)>.6) P.turning=true; else if(Math.abs(turnD)<.05) P.turning=false;
  if(P.turning) P.bodyYaw += turnD * (1 - Math.exp(-(P.speedNow>.3?7:4.5)*dt));
  P.turnK = (P.turnK||0) + ((P.turning&&P.speedNow<=.3?1:0) - (P.turnK||0))*(1-Math.exp(-10*dt));
  P.camYaw += (P.yaw - P.camYaw) * (1 - Math.exp(-M.lagYaw*dt));
  P.camPitch += (P.pitch - P.camPitch) * (1 - Math.exp(-M.lagPitch*dt));
  const yawLag = P.yaw - P.camYaw;

  // اهتزاز الخطوات
  const moving = Math.min(1, P.speedNow / CFG.walkSpeed);
  const run = Math.max(0, Math.min(1, (P.speedNow - CFG.walkSpeed) / (CFG.runSpeed - CFG.walkSpeed)));
  const freq = CFG.stepFreqWalk + (CFG.stepFreqRun - CFG.stepFreqWalk)*run;
  P.bob += dt * freq * (P.speedNow > 0.1 && !P.air ? 1 : 0);
  const amp = (CFG.bobWalk + (CFG.bobRun - CFG.bobWalk)*run) * Math.min(1, P.speedNow/1.0);
  const irregular = 1 + 0.32*Math.sin(P.t*1.25) + 0.20*Math.sin(P.t*2.4+1);
  const bobY = -Math.abs(Math.sin(P.bob)) * amp * irregular;
  const bobX = Math.cos(P.bob) * amp * 0.7;
  const bobRoll = Math.cos(P.bob) * CFG.rollAmount * moving * irregular;
  const breathY = Math.sin(P.t*1.6) * CFG.breathe;
  const swayX = (Math.sin(P.t*0.9) + Math.sin(P.t*2.3+2)*.5) * CFG.sway;
  const swayR = Math.sin(P.t*0.7+1) * CFG.sway * 3;
  P.turnVel *= Math.exp(-3.0*dt);
  const turnRoll = Math.max(-1,Math.min(1, P.turnVel*3)) * CFG.turnRoll * 0.1;

  // أنيميشن الشخصية ثم مكان الكاميرا
  const anchor = new THREE.Vector3();
  let haveAnchor = false;
  if(window.Player && Player.ready){
    Player.update(P, CFG, M, dt);
    haveAnchor = Player.anchorWorld(modeKey, anchor);
  }
  if(!haveAnchor) anchor.set(P.x, (P.y||0)+CFG.camHeight, P.z);

  const pk = M.posK, rk = M.rotK;
  camera.position.set(
    anchor.x + (bobX*Math.cos(P.yaw) + swayX)*pk,
    anchor.y + (bobY + breathY)*pk + (P.stepS||0),
    anchor.z + (-bobX*Math.sin(P.yaw))*pk );
  // لا تخترق الكاميرا الجدران: شعاع من محور اللاعب إلى موضعها
  const eye=new THREE.Vector3(P.x,camera.position.y,P.z), off=camera.position.clone().sub(eye), far=off.length();
  if(far>.001){ off.divideScalar(far); const hit=World.raycast(eye,off,far+.12);
    if(hit) camera.position.copy(eye).addScaledVector(off,Math.max(0,hit.distance-.12)); }
  camera.rotation.order = 'YXZ';
  camera.rotation.y = P.camYaw;
  camera.rotation.x = P.camPitch + (bobY*0.6 + breathY*2)*rk;
  camera.rotation.z = (bobRoll + turnRoll + swayR + yawLag*0.15)*rk;
  const fovGoal = window.VSS&&VSS.scoped ? VSS.fov(M.fov) : M.fov - (window.Weapon ? Weapon.aimBlend*7 : 0);
  if(Math.abs(camera.fov - fovGoal) > 0.05){ camera.fov += (fovGoal - camera.fov)*Math.min(1, dt*8); camera.updateProjectionMatrix(); }
  rc.vp+=(-170*rc.p-19*rc.vp)*dt; rc.p+=rc.vp*dt; rc.vy+=(-170*rc.y-19*rc.vy)*dt; rc.y+=rc.vy*dt; rc.s*=Math.exp(-14*dt);
  camera.rotation.x+=rc.p+(Math.random()-.5)*rc.s; camera.rotation.y+=rc.y+(Math.random()-.5)*rc.s; camera.rotation.z+=(Math.random()-.5)*rc.s*1.5;
  if(window.GAME && GAME.dbg){ camera.position.fromArray(GAME.dbg.pos); camera.lookAt(new THREE.Vector3().fromArray(GAME.dbg.look)); if(GAME.dbg.fov){camera.fov=GAME.dbg.fov;camera.updateProjectionMatrix();} }

  if(window.Human && active){ Human.update(P,CFG,dt); Human.cam(camera); }

  if(window.Weapon){
    Weapon.update(dt);
    // وزن السلاح: نابض بكتلة حقيقية (M1911 ≈ 1.1 كغ ، VSS ≈ 2.6 كغ)
    if(dt>0){
      const heavy=!!(window.VSS&&VSS.active), K=110/(heavy?2.6:1.1), C=1.05*Math.sqrt(K);
      const lim=v=>Math.max(-2.5,Math.min(2.5,v));
      sway.vx+=((lim((P.camYaw-sway.yaw)/dt)-sway.x)*K-sway.vx*C)*dt; sway.x+=sway.vx*dt;
      sway.vy+=((lim((P.camPitch-sway.pitch)/dt)-sway.y)*K-sway.vy*C)*dt; sway.y+=sway.vy*dt;
      if(window.VSS) VSS.swayOff=sway;
    }
    if(!(window.Melee && Melee.active) && Weapon.ready && Weapon.root){
      const a=1-.75*Weapon.aimBlend, r=Weapon.root;
      const side=P.vx*Math.cos(P.yaw)-P.vz*Math.sin(P.yaw);   // ميلان مع الحركة الجانبية
      r.position.x+=sway.x*.012*a; r.position.y-=sway.y*.010*a+(P.dip||0)*.05*a;
      r.rotation.y-=sway.x*.035*a; r.rotation.x-=sway.y*.030*a; r.rotation.z-=side*.015*a;
      r.position.z+=.16*gunWall; r.rotation.x+=.7*gunWall;
      if(window.Human) Human.apply(r,a);
      Weapon.keepInReach();   // بعد كل الإزاحات حتى لا ينفصل المسدس عن اليد
    }
    if(window.Melee && Melee.active) Melee.update(P, CFG, dt);
    else if(window.VSS && VSS.active) VSS.update(P, CFG, dt, gunWall);
    else if(window.Shotgun && Shotgun.active) Shotgun.update(P, CFG, dt, gunWall);
    else Weapon.holdHand(dt);
  }
  handLampT=Math.min(1,handLampT+dt/.7); handLampBlend=Math.sin(Math.PI*handLampT);
  if(window.Player&&Player.ready&&handLampBlend>.001){
    camera.updateMatrixWorld(true);
    const handPos=camera.localToWorld(new THREE.Vector3(-.24,.08,-.30));
    const handQ=camera.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.9,.15,-.55,'YXZ')));
    Player.holdGun(handPos,handQ,new THREE.Vector3(-.7,-.5,.2).applyQuaternion(handQ),handLampBlend,.12,'L');
  }
  if(active){
    senseWalls(dt);
    if(window.Player&&Player.ready&&touchWall>.02&&handLampBlend<.01){
      camera.updateMatrixWorld(true);
      const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.9,Math.atan2(wallNormal.x,wallNormal.z)+.15,-.55,'YXZ'));
      Player.holdGun(wallPos,q,new THREE.Vector3(-.7,-.5,.2).applyQuaternion(camera.quaternion),touchWall,.08,'L');
    }
  }
  sway.yaw = P.camYaw; sway.pitch = P.camPitch;

  // الكشاف: يخرج من الخوذة ويلحق اتجاه النظر بنعومة
  if(!(window.Player && Player.ready && Player.anchorWorld('helmet', lamp.pos))) lamp.pos.set(P.x, 1.75, P.z);
  camera.getWorldDirection(lamp.want);
  lamp.dir.lerp(lamp.want, 1 - Math.exp(-8*dt)).normalize();
  flash.position.copy(lamp.pos);
  flash.target.position.copy(lamp.pos).addScaledVector(lamp.dir, 5);
  flash.visible=flashlightOn; flash.target.visible=flashlightOn;
  if(window.Sounds && active) Sounds.update(P.bob, P.speedNow, dt);
  if(window.Ballistics && dt>0) Ballistics.update(dt);
  if(window.Mission) Mission.update(dt, camera.position);
  renderer.render(scene, camera);

  // الحبيبات والواجهة
  if(active){ grainT += dt; if(grainT>0.05){ grainT=0; drawGrain(); } }
  if(active){ recT += dt; const s = recT|0;
    document.getElementById('timer').textContent = [s/3600|0, (s/60|0)%60, s%60].map(n=>String(n).padStart(2,'0')).join(':');
    document.getElementById('batbar').firstChild.style.width = Math.max(8, 80 - recT/40) + '%';
  }
  // ساعة المهمة: تبدأ 2019-11-04 الساعة 02:13
  document.getElementById('clock').textContent = '2019-11-04 ' + new Date(Date.UTC(2019,10,4,2,13,0)+recT*1000).toISOString().slice(11,19);
}
window.GAME = { setMode, P, keys, camera, scene, canvas, renderer, get active(){return active}, toggleFlashlight, recoil, dbg:null };
function place(s){ P.x=s.x; P.y=Number.isFinite(s.y)?s.y:0; P.z=s.z; P.vx=P.vy=P.vz=0; P.crouch=P.air=false; P.h=1.70; P.crouchK=P.airK=P.dip=P.land=P.stepS=0; P.yaw=P.camYaw=P.bodyYaw=sway.yaw=s.yaw; P.pitch=P.camPitch=0; }
World.onReady=place;
loop();

function startGame(){
  if(active) return;
  if(!World.ready){if(window.S) S('انتظر اكتمال تحميل الخريطة',true);return;}
  document.getElementById('start').style.display='none'; active = true;
  place(World.spawn());
  if(window.Mission) Mission.start();
  if(window.Weapon) Weapon.setVisible(true);
  if(touchDevice){
    restStick();
    try{ const fs=document.documentElement.requestFullscreen; if(fs){ const result=fs.call(document.documentElement); if(result && result.catch) result.catch(()=>{}); } }catch(e){}
  } else if(canvas.requestPointerLock){
    try{ const lock=canvas.requestPointerLock(); if(lock && lock.catch) lock.catch(()=>{}); }catch(e){}
  }
}
const sb = document.getElementById('startBtn');
sb.onclick = startGame;
sb.addEventListener('touchend',function(e){ e.preventDefault(); startGame(); },{passive:false});
if(window.S) S('الزر جاهز ✓');

})();

