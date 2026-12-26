// ROGER-ZAT / FLASK — M1911 first-person weapon system (v2).
// - Real bone animation: slide / trigger / hammer / bolt_catch / mag_ejection_button (bones found by name, axes derived from the model at runtime).
// - Magazine is a separate rigid mesh in the asset, so reload = eject mag -> drop it -> insert new mag -> release slide if locked back.
// - Casing is a small brass cylinder (m1911_round.glb is a FULL round and is NOT used as a casing).
// - Sounds are synthesized with WebAudio (no audio assets needed).
(function(){
  const Weapon = {
    ready:false, loaded:false, camera:null, scene:null, root:null, model:null,
    flash:null, flashLight:null,
    ammo:8, capacity:7, reserve:Infinity,
    state:'ready', stateT:0, stateDur:0, reloadLate:0, reloadFlags:null,
    aimHeld:false, sprintWanted:false, sprintHeld:false, fireHeld:false,
    aimTarget:0, aimBlend:0, sprintTarget:0, sprintBlend:0, sprintLock:0,
    shotCooldown:0, fireT:99, slideLocked:false, flashTime:0,
    kick:{z:0,vz:0,p:0,vp:0,r:0,vr:0},
    casings:[], droppedMags:[], bones:{}, mag:null, ammoEl:null,
    grip:null, holdW:0, gripPos:[-.080,.022,-.022], gripTiltDeg:-17, gripYawDeg:45, gripExtra:[0,0,0], armPad:.035
  };
  window.Weapon = Weapon;

  const SHOT_COOLDOWN = .17;
  const SLIDE_TRAVEL = .0165;   // model units (metres) — real 1911 slide travel
  const TRIGGER_TRAVEL = .0055;
  const MAG_DROP = .17;         // how far below the grip a fresh magazine starts

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp=(a,b,t)=>a+(b-a)*t;
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
  const easeOut=t=>{t=clamp(t,0,1);return 1-(1-t)*(1-t);};
  // keyframes [[time,value],...] with smoothstep between frames
  function kf(t,f){
    if(t<=f[0][0]) return f[0][1];
    for(let i=1;i<f.length;i++){
      if(t<=f[i][0]){ const a=f[i-1],b=f[i]; return lerp(a[1],b[1],ease((t-a[0])/(b[0]-a[0]))); }
    }
    return f[f.length-1][1];
  }

  // ======================= AUDIO (synthesized) =======================
  const Snd = {
    ctx:null, master:null, noise:null,
    init(){
      if(Snd.ctx) return;
      try{
        const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
        const c=Snd.ctx=new AC();
        const comp=c.createDynamicsCompressor();
        Snd.master=c.createGain(); Snd.master.gain.value=.85;
        Snd.master.connect(comp); comp.connect(c.destination);
        const len=c.sampleRate; const b=c.createBuffer(1,len,c.sampleRate); const d=b.getChannelData(0);
        for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
        Snd.noise=b;
      }catch(e){ Snd.ctx=null; }
    },
    resume(){ if(Snd.ctx&&Snd.ctx.state==='suspended') Snd.ctx.resume(); },
    burst(type,freq,q,dur,vol,delay){
      const c=Snd.ctx; if(!c||!Snd.noise) return;
      const t=c.currentTime+(delay||0);
      const s=c.createBufferSource(); s.buffer=Snd.noise; s.playbackRate.value=.8+Math.random()*.4;
      const f=c.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=q||1;
      const g=c.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0008,t+dur);
      s.connect(f); f.connect(g); g.connect(Snd.master);
      s.start(t,Math.random()*.5); s.stop(t+dur+.02);
    },
    tone(f0,f1,dur,vol,delay,type){
      const c=Snd.ctx; if(!c) return;
      const t=c.currentTime+(delay||0);
      const o=c.createOscillator(); o.type=type||'sine';
      o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
      const g=c.createGain(); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0008,t+dur);
      o.connect(g); g.connect(Snd.master); o.start(t); o.stop(t+dur+.02);
    },
    shot(){
      Snd.burst('highpass',1800,.7,.10,1.0);
      Snd.burst('lowpass',900,.8,.22,1.0);
      Snd.tone(150,38,.2,1.0);
      Snd.burst('lowpass',380,.6,.55,.28,.03);
    },
    dry(){ Snd.burst('bandpass',3200,4,.035,.5); Snd.tone(900,500,.03,.12); },
    slideBack(){ Snd.burst('bandpass',1700,3,.07,.55); Snd.burst('bandpass',900,2,.05,.35,.05); },
    slideFwd(){ Snd.burst('bandpass',1400,2.5,.05,.7); Snd.tone(420,160,.06,.35,.005); Snd.burst('bandpass',2600,4,.03,.4,.04); },
    magOut(){ Snd.burst('bandpass',2400,5,.03,.45); Snd.burst('bandpass',700,3,.09,.5,.05); },
    magIn(){ Snd.burst('bandpass',1000,3,.06,.7); Snd.tone(300,120,.07,.45,.01); Snd.burst('bandpass',2800,5,.03,.4,.05); },
    tick(){ Snd.burst('bandpass',4200,6,.03,.18); },
    thud(){ Snd.burst('lowpass',500,1,.07,.4); }
  };
  Weapon.sound = Snd;
  // WebAudio can only start after a user gesture.
  ['pointerdown','touchend','keydown','mousedown','click'].forEach(ev=>addEventListener(ev,()=>{Snd.init();Snd.resume();},{passive:true}));

  // ======================= HUD =======================
  function updateHud(){
    if(Weapon.ammoEl) Weapon.ammoEl.textContent=Weapon.ammo;
    const r=document.getElementById('reserveCount');
    if(r) r.textContent='/ ∞';
  }
  function setStatus(text){
    const el=document.getElementById('weaponStatus');
    if(!el) return;
    el.textContent=text||'';
    el.classList.toggle('show',!!text);
    clearTimeout(Weapon._statusTimer);
    if(text) Weapon._statusTimer=setTimeout(()=>{el.classList.remove('show');},1100);
  }

  // ======================= visuals =======================
  function makeFlash(){
    const c=document.createElement('canvas'); c.width=c.height=128;
    const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,2,64,64,62);
    g.addColorStop(0,'rgba(255,255,245,1)');
    g.addColorStop(.18,'rgba(255,238,150,.98)');
    g.addColorStop(.48,'rgba(255,120,28,.72)');
    g.addColorStop(1,'rgba(255,55,0,0)');
    x.fillStyle=g; x.fillRect(0,0,128,128);
    // 4 thin flame spikes so it is not a plain round blob
    x.translate(64,64); x.fillStyle='rgba(255,210,120,.85)';
    for(let i=0;i<4;i++){ x.rotate(Math.PI/2); x.beginPath(); x.moveTo(-3,0); x.lineTo(0,-62); x.lineTo(3,0); x.closePath(); x.fill(); }
    const tex=new THREE.CanvasTexture(c);
    const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const sprite=new THREE.Sprite(mat); sprite.scale.set(.13,.13,1); sprite.visible=false;
    return sprite;
  }
  // Tiny generated environment so the metal parts do not render black (no extra asset).
  function makeEnv(){
    const faces=[];
    for(let i=0;i<6;i++){
      const c=document.createElement('canvas'); c.width=c.height=32;
      const x=c.getContext('2d'); const g=x.createLinearGradient(0,0,0,32);
      if(i===2){ g.addColorStop(0,'#d8e0e8'); g.addColorStop(1,'#aab4be'); }       // +Y sky
      else if(i===3){ g.addColorStop(0,'#1a1c1f'); g.addColorStop(1,'#0e0f11'); }  // -Y ground
      else { g.addColorStop(0,'#9aa4ae'); g.addColorStop(.5,'#5d646b'); g.addColorStop(1,'#24272b'); }
      x.fillStyle=g; x.fillRect(0,0,32,32);
      if(i===0||i===4){ x.fillStyle='rgba(255,255,255,.55)'; x.fillRect(8,6,16,5); } // soft window highlight
      faces.push(c);
    }
    const t=new THREE.CubeTexture(faces); t.needsUpdate=true; return t;
  }
  const casingGeo=new THREE.CylinderGeometry(.0062,.0068,.0255,10,1,false);
  const casingMats=[
    new THREE.MeshStandardMaterial({color:0xc79a45,metalness:.85,roughness:.32}),
    new THREE.MeshStandardMaterial({color:0x3a2a12,metalness:.3,roughness:.8}),   // open mouth (dark)
    new THREE.MeshStandardMaterial({color:0xd8b25c,metalness:.9,roughness:.25})   // primer end
  ];

  // ======================= model / bones =======================
  // Convert a direction given in MODEL space (barrel = +X, up = +Y, right side = +Z) to the local space of obj's parent.
  const _m=new THREE.Matrix4(), _v=new THREE.Vector3();
  function dirToParentLocal(obj,v){
    const me=Weapon.model.matrixWorld.elements;
    _v.set(me[0]*v.x+me[4]*v.y+me[8]*v.z, me[1]*v.x+me[5]*v.y+me[9]*v.z, me[2]*v.x+me[6]*v.y+me[10]*v.z);
    _m.copy(obj.parent.matrixWorld).invert();
    const e=_m.elements, w=_v;
    return new THREE.Vector3(e[0]*w.x+e[4]*w.y+e[8]*w.z, e[1]*w.x+e[5]*w.y+e[9]*w.z, e[2]*w.x+e[6]*w.y+e[10]*w.z);
  }
  function setupBone(obj,moveDirModel){
    const b={obj, restP:obj.position.clone(), restQ:obj.quaternion.clone()};
    b.back=dirToParentLocal(obj,new THREE.Vector3(-1,0,0));  // 1 model unit toward the rear
    b.down=dirToParentLocal(obj,new THREE.Vector3(0,-1,0));
    b.side=dirToParentLocal(obj,new THREE.Vector3(0,0,1));    // toward the shooter's right
    const ax=dirToParentLocal(obj,new THREE.Vector3(0,0,1)).normalize(); // pitch axis (across the gun)
    b.axis=ax;
    return b;
  }
  function moveBone(b,dir,amount){ if(b) b.obj.position.copy(b.restP).addScaledVector(dir,amount); }
  const _q=new THREE.Quaternion();
  function rotBone(b,angle){ if(!b) return; _q.setFromAxisAngle(b.axis,angle); b.obj.quaternion.copy(b.restQ).premultiply(_q); }

  function skinnedBounds(model,rootInv){
    const box=new THREE.Box3(), v=new THREE.Vector3();
    model.updateMatrixWorld(true);
    model.traverse(o=>{
      if(!o.isSkinnedMesh) return;
      o.skeleton.update();
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i+=2){
        v.fromBufferAttribute(p,i);
        if(o.boneTransform) o.boneTransform(i,v); else if(o.applyBoneTransform) o.applyBoneTransform(i,v);
        v.applyMatrix4(o.matrixWorld).applyMatrix4(rootInv);
        box.expandByPoint(v);
      }
    });
    return box;
  }

  Weapon.init=function(camera,scene){
    if(Weapon.loaded) return;
    Weapon.loaded=true;
    Weapon.camera=camera; Weapon.scene=scene;
    Weapon.root=new THREE.Group();
    Weapon.root.visible=false;
    camera.add(Weapon.root);
    Weapon.base={x:.20,y:-.20,z:-.40,rx:-.035,ry:0,rz:.035};
    Weapon.root.position.set(Weapon.base.x,Weapon.base.y,Weapon.base.z);
    Weapon.root.rotation.set(Weapon.base.rx,0,Weapon.base.rz,'YXZ');
    Weapon.flash=makeFlash();
    Weapon.root.add(Weapon.flash);
    Weapon.flashLight=new THREE.PointLight(0xff9b3d,0,1.4,2);
    Weapon.root.add(Weapon.flashLight);
    Weapon.ammoEl=document.getElementById('ammoCount');
    updateHud();

    const loader=new THREE.GLTFLoader();
    loader.load('models/colt_m1911_a1.glb?v=3',gltf=>{
      const model=gltf.scene;
      model.rotation.y=Math.PI/2;       // barrel axis (+X) -> camera forward (-Z)
      model.scale.setScalar(1.12);
      Weapon.root.add(model);
      Weapon.model=model;
      Weapon.root.updateMatrixWorld(true);

      // find parts by name (names in the file end with a number, e.g. slide_1)
      const find=re=>{let r=null;model.traverse(o=>{if(!r&&re.test(o.name))r=o;});return r;};
      const names={slide:/^slide/i,trigger:/^trigger/i,hammer:/^hammer/i,bolt:/^bolt_catch/i,magbtn:/^mag_ejection/i,grip:/^safety_grip/i};
      for(const k in names){ const o=find(names[k]); if(o&&o.parent) Weapon.bones[k]=setupBone(o); }
      const magNode=find(/^Magazine/i);
      if(magNode&&magNode.parent){ Weapon.mag=setupBone(magNode); }
      Weapon.magNode=magNode;

      // centre the model using the REAL skinned bounds (not the unskinned mesh boxes)
      const rootInv=new THREE.Matrix4().copy(Weapon.root.matrixWorld).invert();
      let box=skinnedBounds(model,rootInv);
      const c=box.getCenter(new THREE.Vector3());
      model.position.sub(c);
      model.updateMatrixWorld(true);
      box=skinnedBounds(model,new THREE.Matrix4().copy(Weapon.root.matrixWorld).invert());
      Weapon.box=box;
      // refresh rest directions now that the model has its final transform
      for(const k in Weapon.bones) Weapon.bones[k]=setupBone(Weapon.bones[k].obj);
      if(Weapon.mag){
        Weapon.mag=setupBone(Weapon.mag.obj);
        // In the asset the magazine is a spare lying ~17.7 cm to the SIDE of the gun. Seat it in the grip:
        // move it sideways (model Z) until its centre is on the gun's centre line.
        const inv=new THREE.Matrix4().copy(model.matrixWorld).invert();
        const mb=new THREE.Box3().setFromObject(Weapon.mag.obj).applyMatrix4(inv);
        const mc=mb.getCenter(new THREE.Vector3());
        Weapon.mag.seat=dirToParentLocal(Weapon.mag.obj,new THREE.Vector3(Weapon.magSeatX||0,Weapon.magSeatY||0,-mc.z));
      }

      model.traverse(o=>{
        if(o.isMesh||o.isSkinnedMesh){ o.frustumCulled=false; o.castShadow=false; o.receiveShadow=false; }
      });
      // give the metal an environment to reflect
      const env=makeEnv();
      model.traverse(o=>{
        if((o.isMesh||o.isSkinnedMesh)&&o.material){
          const ms=Array.isArray(o.material)?o.material:[o.material];
          ms.forEach(m=>{ m.envMap=env; m.envMapIntensity=1.15; m.needsUpdate=true; });
        }
      });

      // muzzle + ejection port, from the bounds / known layout (+X = barrel, +Y up, +Z right side)
      // slide top is the highest part of the gun; the barrel centre sits ~1.7 cm under it.
      const topY=box.max.y, frontZ=box.min.z;
      Weapon.muzzle=new THREE.Vector3((box.min.x+box.max.x)*.5, topY-.021, frontZ-.006);
      Weapon.port=new THREE.Vector3(box.max.x-.002, topY-.014, box.max.z-.075);
      Weapon.flash.position.copy(Weapon.muzzle);
      Weapon.flashLight.position.copy(Weapon.muzzle);
      // frame (in the gun's own space) that the character's HAND bone is glued to
      const grip=new THREE.Object3D();
      model.add(grip); Weapon.grip=grip;
      Weapon.setGrip(Weapon.gripPos,Weapon.gripTiltDeg,Weapon.gripExtra);
      Weapon.ready=true;
      Weapon.root.visible=!!(window.GAME&&GAME.active);
      updateHud();
      if(window.S) S('M1911 ✓');
    },undefined,err=>{
      if(window.S) S('تعذر تحميل نموذج M1911: '+(err&&err.message||err),true);
      setStatus('WEAPON LOAD ERROR');
    });
  };

  // Hand frame in gun space. Hand bone axes (Bill): X = toward the fingers, Y = back of the hand (palm = -Y), Z = index -> pinky.
  // Gripping a pistol with the right hand: fingers point to the shooter's right (+Z of the gun), the palm faces forward
  // (+X of the gun, against the backstrap) and index -> pinky runs down the grip. The 1911 grip leans back 17 degrees.
  Weapon.setGrip=function(pos,tiltDeg,extra){
    const g=Weapon.grip; if(!g) return;
    const M=new THREE.Matrix4().set( 0,-1, 0,0,
                                     0, 0,-1,0,
                                     1, 0, 0,0,
                                     0, 0, 0,1);
    const q=new THREE.Quaternion().setFromRotationMatrix(M);
    // fingers point forward-right (hand yawed 45 deg) so they can wrap around the front strap, then lean with the grip
    const yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),THREE.MathUtils.degToRad(Weapon.gripYawDeg));
    const tilt=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),THREE.MathUtils.degToRad(tiltDeg));
    q.premultiply(yaw).premultiply(tilt);
    if(extra){ const e=new THREE.Quaternion().setFromEuler(new THREE.Euler(extra[0],extra[1],extra[2],'XYZ')); q.multiply(e); } // extra turn in the HAND's own axes
    g.position.set(pos[0],pos[1],pos[2]); g.quaternion.copy(q);
  };

  Weapon.setVisible=function(v){if(Weapon.root) Weapon.root.visible=!!v&&Weapon.ready;};
  Weapon.setAiming=function(v){Weapon.aimHeld=!!v;};
  Weapon.setSprinting=function(v){Weapon.sprintWanted=!!v; if(!v) Weapon.sprintHeld=false;};
  Weapon.setFireHeld=function(v){Weapon.fireHeld=!!v;};

  // ======================= casings / dropped magazine =======================
  const _w=new THREE.Vector3(), _qq=new THREE.Quaternion();
  function floorAt(p){ const h=window.World&&World.raycast(p,new THREE.Vector3(0,-1,0),6); return h?h.point.y:((window.GAME&&GAME.P.y)||0); }
  function spawnCasing(){
    if(!Weapon.scene||!Weapon.port) return;
    const mesh=new THREE.Mesh(casingGeo,casingMats);
    mesh.scale.setScalar(1.12);
    Weapon.scene.add(mesh);
    const world=Weapon.root.localToWorld(Weapon.port.clone());
    mesh.position.copy(world);
    mesh.rotation.set(Math.random()*6,Math.random()*6,Math.random()*6);
    Weapon.camera.getWorldQuaternion(_qq);
    const vel=new THREE.Vector3(1.5+Math.random()*.9, 1.1+Math.random()*.7, .35+Math.random()*.5).applyQuaternion(_qq);
    Weapon.casings.push({mesh,vel,spin:new THREE.Vector3((Math.random()-.5)*30,(Math.random()-.5)*30,(Math.random()-.5)*30),life:0,rest:false,ticked:false});
    if(Weapon.casings.length>12){const old=Weapon.casings.shift();Weapon.scene.remove(old.mesh);}
  }
  function dropMagazine(){
    if(!Weapon.mag||!Weapon.scene) return;
    const src=Weapon.mag.obj;
    src.updateMatrixWorld(true);
    const clone=src.clone(true);
    clone.matrixAutoUpdate=true;
    src.matrixWorld.decompose(clone.position,clone.quaternion,clone.scale);
    const pivot=new THREE.Group();
    clone.updateMatrixWorld(true);
    new THREE.Box3().setFromObject(clone).getCenter(pivot.position);
    Weapon.scene.add(pivot); Weapon.scene.add(clone); pivot.updateMatrixWorld(true); pivot.attach(clone);
    Weapon.camera.getWorldQuaternion(_qq);
    const side=new THREE.Vector3(1,0,0).applyQuaternion(_qq);
    const vel=new THREE.Vector3(.35+Math.random()*.2,-.9,.25).applyQuaternion(_qq);
    Weapon.droppedMags.push({mesh:pivot,side,vel,spin:new THREE.Vector3(2+Math.random()*2,(Math.random()-.5)*3,(Math.random()-.5)*5),life:0,rest:false});
    if(Weapon.droppedMags.length>2){const old=Weapon.droppedMags.shift();Weapon.scene.remove(old.mesh);}
  }

  // ======================= actions =======================
  Weapon.canFire=function(){ return Weapon.ready&&Weapon.root&&Weapon.root.visible; };

  Weapon.fire=function(){
    if(!Weapon.canFire()||Weapon.shotCooldown>0) return false;
    if(Weapon.state==='reload') return false;
    if(Weapon.state==='inspect'){ Weapon.state='ready'; Weapon.stateT=0; }  // firing cancels the inspect
    Snd.init();Snd.resume();
    if(Weapon.ammo<=0||Weapon.slideLocked){
      Weapon.shotCooldown=.25; setStatus(Weapon.reserve>0?'EMPTY — RELOAD':'NO AMMO'); Snd.dry();
      return false;
    }
    Weapon.ammo--;
    Weapon.fireT=0;
    Weapon.shotCooldown=SHOT_COOLDOWN;
    Weapon.flashTime=.055;
    Weapon.flash.visible=true;
    Weapon.flash.material.rotation=Math.random()*6.28;
    const s=(.10+Math.random()*.07)*(1-.35*Weapon.aimBlend); Weapon.flash.scale.set(s,s,1);
    Weapon.flashLight.intensity=3.4;
    Weapon.sprintLock=.5;       // lower the sprint pose so the shot is not fired from "running" hold
    const k=Weapon.kick, a=1-.4*Weapon.aimBlend;
    k.vz+=.85*a; k.vp+=2.3*a; k.vr+=(Math.random()-.5)*1.8*a;
    if(window.Human) Human.shot(1-.35*Weapon.aimBlend,.045-.013*Weapon.aimBlend,(Math.random()-.35)*.014,.012);
    if(Weapon.ammo===0) Weapon.slideLocked=true;   // last round: slide locks back
    spawnCasing();
    Snd.shot();
    if(window.Ballistics) Ballistics.shoot(253,.018*(1-Weapon.aimBlend)+.002);
    updateHud();
    return true;
  };

  Weapon.reload=function(){
    if(!Weapon.ready||!Weapon.root.visible) return false;
    if(Weapon.state==='reload') return false;
    if(Weapon.ammo>=Weapon.capacity+1&&!Weapon.slideLocked){ setStatus('MAG FULL'); return false; }
    if(Weapon.reserve<=0){ setStatus('NO RESERVE'); return false; }
    Weapon.state='reload'; Weapon.stateT=0;
    Weapon.reloadLate=Weapon.slideLocked?.32:0;
    Weapon.stateDur=1.6+Weapon.reloadLate;
    Weapon.reloadFlags={out:false,in:false,seat:false,rel:false};
    setStatus('RELOADING');
    return true;
  };

  Weapon.inspect=function(){
    if(!Weapon.ready||!Weapon.root.visible||Weapon.state!=='ready') return false;
    Weapon.state='inspect'; Weapon.stateT=0; Weapon.stateDur=2.5;
    Weapon.inspectFlags={back:false,fwd:false};
    setStatus('CHECK');
    return true;
  };

  // ======================= per-frame =======================
  // فيزياء الأجسام الصغيرة: جاذبية + ارتداد عن الأرض والجدران
  function fly(o,rad,dt,onHit){
    o.vel.y-=9.8*dt;
    const p=o.mesh.position, len=o.vel.length()*dt;
    const h=len>0&&window.World&&World.raycast(p,o.vel.clone().normalize(),len+rad);
    if(!h){ p.addScaledVector(o.vel,dt); }
    else {
      p.copy(h.point).addScaledVector(h.normal,rad);
      const vn=o.vel.dot(h.normal);
      o.vel.addScaledVector(h.normal,-1.35*vn).multiplyScalar(.6); o.spin.multiplyScalar(.5);
      if(-vn>.6) onHit(); else if(h.normal.y>.65) o.rest=true;
    }
    o.mesh.rotation.x+=o.spin.x*dt; o.mesh.rotation.y+=o.spin.y*dt; o.mesh.rotation.z+=o.spin.z*dt;
  }
  const UP=new THREE.Vector3(0,1,0);
  function updateParticles(dt){
    for(let i=Weapon.casings.length-1;i>=0;i--){
      const c=Weapon.casings[i]; c.life+=dt;
      if(!c.rest){
        fly(c,.007,dt,()=>{ if(!c.ticked){ c.ticked=true; Snd.tick(); } });
        if(c.rest) c.mesh.rotation.set(Math.PI/2,0,Math.random()*6.28);
      }
      if(c.life>12){ Weapon.scene.remove(c.mesh); Weapon.casings.splice(i,1); }
    }
    for(let i=Weapon.droppedMags.length-1;i>=0;i--){
      const m=Weapon.droppedMags[i]; m.life+=dt;
      if(!m.rest){
        fly(m,.014,dt,()=>Snd.thud());
        if(m.rest){ const cur=m.side.clone().applyQuaternion(m.mesh.quaternion);
          m.mesh.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(cur,UP)); Snd.thud(); }
      }
      if(m.life>6){ Weapon.scene.remove(m.mesh); Weapon.droppedMags.splice(i,1); }
    }
  }

  function updateKick(dt){
    const k=Weapon.kick, K=230, C=21;
    k.vz+=(-K*k.z-C*k.vz)*dt; k.z+=k.vz*dt;
    k.vp+=(-K*k.p-C*k.vp)*dt; k.p+=k.vp*dt;
    k.vr+=(-K*k.r-C*k.vr)*dt; k.r+=k.vr*dt;
  }

  Weapon.update=function(dt){
    if(!Weapon.ready||!Weapon.root) return;
    dt=Math.min(dt,.05);
    Weapon.shotCooldown=Math.max(0,Weapon.shotCooldown-dt);
    Weapon.sprintLock=Math.max(0,Weapon.sprintLock-dt);
    Weapon.fireT+=dt;
    updateKick(dt);
    updateParticles(dt);

    // flash
    Weapon.flashTime=Math.max(0,Weapon.flashTime-dt);
    Weapon.flash.visible=Weapon.flashTime>0;
    Weapon.flashLight.intensity=Weapon.flashTime>0?3.4*(Weapon.flashTime/.055):0;

    // held fire = repeated shots, still respecting the cooldown

    // ---- mode blends (aim / sprint never fight each other or reload) ----
    const busy=Weapon.state!=='ready';
    Weapon.aimTarget=(Weapon.aimHeld&&!busy)?1:0;
    Weapon.sprintTarget=(Weapon.sprintWanted&&!Weapon.aimHeld&&!busy&&Weapon.sprintLock<=0)?1:0;
    Weapon.aimBlend=lerp(Weapon.aimBlend,Weapon.aimTarget,1-Math.exp(-11*dt));
    Weapon.sprintBlend=lerp(Weapon.sprintBlend,Weapon.sprintTarget,1-Math.exp(-7*dt));
    const A=ease(Weapon.aimBlend), S=ease(Weapon.sprintBlend);

    // ---- base pose ----
    const B=Weapon.base;
    let x=B.x,y=B.y,z=B.z,rx=B.rx,ry=B.ry,rz=B.rz;
    // aim: gun centred, slide top just under the screen centre
        x=lerp(x,0,A); y=lerp(y,-(Weapon.box?Weapon.box.max.y:.075)-.004,A); z=lerp(z,-.54,A); rx=lerp(rx,0,A); rz=lerp(rz,0,A);
    // sprint: ONE hand, gun held up beside the head, muzzle raised
    const P=(window.GAME&&GAME.P)?GAME.P:null; const bob=P?P.bob:0;
    x=lerp(x,.22+Math.cos(bob)*.007,S); y=lerp(y,-.03+Math.abs(Math.sin(bob))*.012,S); z=lerp(z,-.34,S);
    rx=lerp(rx,1.12,S); ry=lerp(ry,-.10,S); rz=lerp(rz,-.10+Math.cos(bob)*.03,S);

    const walk=P?Math.min(1,P.speedNow/2.4)*(1-.8*A)*(1-S):0;
    x+=Math.cos(bob)*.006*walk; y+=-Math.abs(Math.sin(bob))*.009*walk+Math.sin(performance.now()*.0016)*.0022*(1-.75*A);

    // ---- bone channels ----
    let slide=0, trig=0, hammer=0, bolt=0, magBtn=0, magOff=0, magVisible=true;

    // fire cycle (slide kicks back and returns; hammer falls then is re-cocked; trigger pulled and released)
    const ft=Weapon.fireT;
    let fireSlide=0;
    if(ft<.20){
      if(ft<.04) fireSlide=easeOut(ft/.04);
      else fireSlide=1-ease((ft-.04)/.10);
      if(Weapon.slideLocked&&ft>=.04) fireSlide=1;
      trig=ft<.05?ease(ft/.05):1-ease((ft-.05)/.12);
      hammer=ft<.018?-ease(ft/.018):-(1-ease((ft-.018)/.035));   // falls forward (negative) then is pushed back
    }
    let stateSlide=Weapon.slideLocked?1:0;
    if(Weapon.slideLocked) bolt=1;

    // ---- reload ----
    let dx=0,dy=0,dz=0,drx=0,dry=0,drz=0;
    if(Weapon.state==='reload'){
      Weapon.stateT+=dt;
      const t=Weapon.stateT, L=Weapon.reloadLate, F=Weapon.reloadFlags;
      magBtn=kf(t,[[0,0],[.08,0],[.14,1],[.30,0]]);
      if(t>.14&&!F.out){F.out=true;dropMagazine();Snd.magOut();}
      if(t>.14&&t<.52) magVisible=false;
      if(t>=.52){
        if(!F.in){F.in=true;Snd.burst('bandpass',2200,5,.03,.25);}
        magOff=1-ease((t-.52)/.34);
      }
      if(t>.86&&!F.seat){
        F.seat=true; Snd.magIn();
        Weapon.ammo=Weapon.capacity+(Weapon.ammo>0?1:0);   // 7+1
        updateHud();
        Weapon.kick.vz+=.25;
      }
      if(Weapon.slideLocked&&F.seat){
        // slide release (bolt catch drops, slide snaps forward and chambers a round)
        const r=(t-(1.0+L*.25))/.09;
        if(r>=0&&!F.rel){F.rel=true;Snd.slideFwd();Weapon.kick.vz+=.35;Weapon.kick.vp+=.5;}
        if(F.rel){ Weapon.slideLocked=false; }
        if(r>=0){ stateSlide=1-easeOut(r); bolt=1-ease(r*1.5); } else { stateSlide=1; bolt=1; }
        if(F.rel&&r>=1){ stateSlide=0; bolt=0; }
      }
      const T1=1.45+L;
      dx=kf(t,[[0,0],[.22,-.03],[1.0+L,-.03],[T1,0]]);
      dy=kf(t,[[0,0],[.22,.02],[.52,-.02],[.84,-.02],[.90,-.005],[1.0,-.02],[1.0+L,-.02],[T1,0]]);
      dz=kf(t,[[0,0],[.22,.03],[1.0+L,.03],[T1,0]]);
      drx=kf(t,[[0,0],[.22,.30],[1.0+L,.30],[T1,0]]);
      dry=kf(t,[[0,0],[.22,.14],[1.0+L,.14],[T1,0]]);
      drz=kf(t,[[0,0],[.22,.40],[1.0+L,.40],[T1,0]]);
      if(t>=Weapon.stateDur){ Weapon.state='ready'; Weapon.stateT=0; setStatus(''); }
    }
    // ---- inspect ----
    else if(Weapon.state==='inspect'){
      Weapon.stateT+=dt;
      const t=Weapon.stateT, F=Weapon.inspectFlags;
      dx=kf(t,[[0,0],[.45,-.17],[1.05,-.17],[1.6,-.17],[2.05,-.12],[2.5,0]]);
      dy=kf(t,[[0,0],[.45,.12],[1.6,.12],[2.5,0]]);
      dz=kf(t,[[0,0],[.45,.10],[1.6,.10],[2.5,0]]);
      drx=kf(t,[[0,0],[.45,.12],[1.6,.12],[2.5,0]]);
      dry=kf(t,[[0,0],[.45,-.55],[1.05,-.55],[1.6,.50],[2.05,.35],[2.5,0]]);   // show one side, then the other
      drz=kf(t,[[0,0],[.45,.30],[1.05,.30],[1.6,-.28],[2.05,-.2],[2.5,0]]);
      // chamber check: pull the slide part-way back, look, let it go
      if(!Weapon.slideLocked){
        const pull=kf(t,[[.50,0],[.75,.55],[1.15,.55],[1.30,0]]);
        stateSlide=Math.max(stateSlide,pull);
        if(t>.55&&!F.back){F.back=true;Snd.slideBack();}
        if(t>1.17&&!F.fwd){F.fwd=true;Snd.slideFwd();}
      }
      if(t>=Weapon.stateDur){ Weapon.state='ready'; Weapon.stateT=0; setStatus(''); }
    }

    // ---- apply gun-part animation ----
    const bn=Weapon.bones;
    const sl=Math.max(fireSlide,stateSlide);
    moveBone(bn.slide,bn.slide&&bn.slide.back,sl*SLIDE_TRAVEL);
    moveBone(bn.trigger,bn.trigger&&bn.trigger.back,trig*TRIGGER_TRAVEL);
    // hammer: cocked at rest; rotates forward when the trigger releases it; slide pushes it back
    rotBone(bn.hammer,hammer*.55);
    rotBone(bn.bolt,bolt*.20);
    moveBone(bn.magbtn,bn.magbtn&&bn.magbtn.side,magBtn*.0035);
    if(Weapon.mag){
      Weapon.mag.obj.visible=magVisible;
      Weapon.mag.obj.position.copy(Weapon.mag.restP).add(Weapon.mag.seat).addScaledVector(Weapon.mag.down,magOff*MAG_DROP);
    }

    // ---- apply root pose ----
    const k=Weapon.kick;
    Weapon.root.position.set(x+dx, y+dy, z+dz+k.z*.9);
    Weapon.root.rotation.set(rx+drx+k.p*.9, ry+dry, rz+drz+k.r*.5, 'YXZ');
    Weapon.keepInReach();
  };

  // The gun is glued to the character's hand, so it can never be further from the shoulder than the arm is long:
  // if a pose asks for more, the whole gun is pulled back toward the shoulder instead of detaching from the hand.
  const _g=new THREE.Vector3(), _sh=new THREE.Vector3(), _d=new THREE.Vector3();
  Weapon.keepInReach=function(){
    const P=window.Player;
    if(!P||!P.ready||!P.bones.R_UpperArm||!Weapon.grip) return;
    const cam=Weapon.camera;
    cam.updateMatrixWorld(true); Weapon.root.updateMatrixWorld(true);
    _sh.set(.2,-.38,.02);                                                        // shoulder, camera space
    Weapon.grip.getWorldPosition(_g); cam.worldToLocal(_g);                // hand target, camera space
    const reach=(P.armLength||.54)-Weapon.armPad;
    if(Weapon.aimBlend>.001&&_g.distanceTo(_sh)>reach){
      const rem=reach*reach-(_g.x-_sh.x)**2-(_g.y-_sh.y)**2;
      if(rem>0){ const dz=(_sh.z-Math.sqrt(rem)-_g.z)*ease(Weapon.aimBlend); Weapon.root.position.z+=dz; _g.z+=dz; }
    }
    _d.copy(_g).sub(_sh); const len=_d.length();
    if(len>reach+1e-4){ const a=_g.lengthSq(), b=_g.dot(_sh), disc=b*b-a*(_sh.lengthSq()-reach*reach);
      if(disc>0){ const k=(b+Math.sqrt(disc))/a; if(k>.6&&k<1){ Weapon.root.position.addScaledVector(_g,k-1); return; } } }
    if(len>reach+1e-4){ _d.multiplyScalar((reach-len)/len); Weapon.root.position.add(_d); }
  };
  const _hp=new THREE.Vector3(), _hq=new THREE.Quaternion(), _hs=new THREE.Vector3(), _pole=new THREE.Vector3();
  // called every frame by game.js after Weapon.update: puts Bill's right hand on the grip
  Weapon.holdHand=function(dt){
    const P=window.Player;
    if(!P||!P.ready||!Weapon.grip) return;
    const want=(Weapon.ready&&Weapon.root.visible)?1:0;
    Weapon.holdW+= (want-Weapon.holdW)*(1-Math.exp(-12*dt));
    if(Weapon.holdW<.002&&!want){ Weapon.holdW=0; P.holdGun(_hp,_hq,_pole,0,0); return; }
    Weapon.camera.updateMatrixWorld(true); Weapon.root.updateMatrixWorld(true);
    Weapon.grip.matrixWorld.decompose(_hp,_hq,_hs);
    // elbow bends down and a little outward (camera space), converted to world
    _pole.set(.45,-1,.25).transformDirection(Weapon.camera.matrixWorld);
    _hp.add(new THREE.Vector3(-.012,-.004,-.012).applyQuaternion(Weapon.root.getWorldQuaternion(new THREE.Quaternion())));
    const want_=Tune.hold('M1911',Weapon.root,_hp,_hq,_pole,Weapon.holdW,1,'R',Weapon.camera.localToWorld(new THREE.Vector3(.2,-.38,.02)));
    if(Weapon.holdW>.98){
      const got=Weapon.camera.worldToLocal(P.bones.R_Hand.getWorldPosition(new THREE.Vector3()));
      Weapon.root.position.addScaledVector(got.sub(Weapon.camera.worldToLocal(want_)),1-Weapon.aimBlend);
    }
    supportHand(P);
  };
  // left hand: two-handed grip, magazine change, slide check
  function supportHand(P){
    if(!window.Melee) return;
    const cam=Weapon.camera, V=(x,y,z)=>new THREE.Vector3(x,y,z);
    Weapon.root.updateMatrixWorld(true);
    const g=Weapon.root.worldToLocal(Weapon.grip.getWorldPosition(V())).add(V(-.012,-.004,-.012));
    const at=(x,y,z)=>g.clone().add(V(x,y,z));
    const pos=at(-.048,-.012,-.024), t=Weapon.stateT;
    let w=Weapon.holdW*(1-ease(Weapon.sprintBlend));
    if(Weapon.state==='reload'){
      const pouch=V(-.12,-.34,.05).add(g);
      const off=1-ease((t-.52)/.34), under=at(-.025,-.075-off*MAG_DROP,-.005);
      pos.lerp(pouch,kf(t,[[.08,0],[.34,1],[.52,0]]));
      pos.lerp(under,kf(t,[[.36,0],[.54,1],[.92,1],[1.2,0]]));
    } else if(Weapon.state==='inspect'){
      const pull=Weapon.slideLocked?0:kf(t,[[.5,0],[.75,.55],[1.15,.55],[1.3,0]]);
      pos.lerp(at(-.03,.045,-.005+pull*.03),kf(t,[[.2,0],[.48,1],[1.3,1],[1.65,0]]));
    }
    const h=Melee.handQuat('L',V(.65,-.12,-.75),V(-1,-.1,-.45));
    const rq=Weapon.root.getWorldQuaternion(new THREE.Quaternion());
    const pole=V(-.35,-1,0).applyQuaternion(cam.quaternion);
    Tune.hold('M1911',Weapon.root,Weapon.root.localToWorld(pos),rq.multiply(h.q),pole,w,.85,'L',cam.localToWorld(new THREE.Vector3(-.46,-.54,-.14)));
  }

  // ======================= controls =======================
  Weapon.bindControls=function(){
    const hold=(id,on,off)=>{
      const el=document.getElementById(id); if(!el) return;
      let ptr=null;
      const end=e=>{ if(ptr===null) return; if(e&&e.pointerId!==undefined&&e.pointerId!==ptr) return; ptr=null; off(); };
      el.addEventListener('pointerdown',e=>{
        e.preventDefault(); e.stopPropagation();
        if(ptr!==null) return;
        ptr=e.pointerId; Snd.init(); Snd.resume(); on();
        try{el.setPointerCapture(e.pointerId);}catch(_){}
      },{passive:false});
      el.addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();end(e);},{passive:false});
      el.addEventListener('pointercancel',end);
      el.addEventListener('lostpointercapture',end);
      el.addEventListener('contextmenu',e=>e.preventDefault());
    };
    const tap=(id,fn)=>{
      const el=document.getElementById(id); if(!el) return;
      el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();Snd.init();Snd.resume();fn();},{passive:false});
      el.addEventListener('contextmenu',e=>e.preventDefault());
    };
    ['fireBtn','fireBtnL'].forEach(id=>hold(id,()=>{Weapon.fireHeld=true;Weapon.fire();},()=>{Weapon.fireHeld=false;}));  // طلقة واحدة لكل ضغطة
    hold('aimBtn',()=>Weapon.setAiming(true),()=>Weapon.setAiming(false));
    hold('sprintBtn',()=>{Weapon.sprintHeld=true;Weapon.setSprinting(true);},()=>{Weapon.sprintHeld=false;Weapon.setSprinting(false);});
    tap('reloadBtn',()=>Weapon.reload());
    tap('inspectBtn',()=>Weapon.inspect());
  };

  function releaseAll(){ Weapon.fireHeld=false; Weapon.aimHeld=false; Weapon.sprintHeld=false; Weapon.sprintWanted=false; }
  addEventListener('keydown',e=>{
    if(e.repeat||!window.GAME||!GAME.active)return;
    if(e.code==='KeyR'){e.preventDefault();Weapon.reload();}
    else if(e.code==='KeyF'){e.preventDefault();Weapon.inspect();}
  });
  addEventListener('mousedown',e=>{
    if(!window.GAME||!GAME.active||!Weapon.ready||document.pointerLockElement!==GAME.canvas)return;
    if(e.button===0){Weapon.fireHeld=true;Weapon.fire();}
    if(e.button===2)Weapon.setAiming(true);
  });
  addEventListener('mouseup',e=>{
    if(e.button===0)Weapon.fireHeld=false;
    if(e.button===2)Weapon.setAiming(false);
  });
  addEventListener('contextmenu',e=>{if(window.GAME&&GAME.active)e.preventDefault();});
  addEventListener('blur',releaseAll);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll();});
  document.addEventListener('pointerlockchange',()=>{ if(!document.pointerLockElement){Weapon.fireHeld=false;Weapon.aimHeld=false;} });
})();
