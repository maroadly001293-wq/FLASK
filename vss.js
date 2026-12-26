// VSS "Vintorez": two-handed hold, heavier movement, 2x scope. Plugs into Arsenal (SWAP / E).
(function(){
const V=(x,y,z)=>new THREE.Vector3(x,y,z), K=.187;           // model -> metres (0.89 m rifle)
const GRIP=V(0,-.20,.74);                                     // pistol grip (model units)
const CFG_VSS={cap:10, reserve:Infinity, cooldown:.072, reloadT:2.4};
const rel=(x,y,z)=>V(x,y,z).sub(GRIP).multiplyScalar(K);
const G={active:false, scoped:false, speedK:.82, ready:false, ammo:CFG_VSS.cap, reserve:CFG_VSS.reserve,
  state:'ready', t:0, cool:0, kick:0, kickV:0, flashT:0, w:0, run:0, time:0};
window.VSS=G;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);}, lerp=(a,b,t)=>a+(b-a)*t;
let root, mag, flash, overlay, camera; const buf={};
const el=id=>document.getElementById(id);
function hud(){ if(!G.active) return; el('ammoCount').textContent=G.ammo; el('reserveCount').textContent='/ ∞'; }
function status(s){ const e=el('weaponStatus'); if(!e) return; e.textContent=s; e.classList.toggle('show',!!s); clearTimeout(G.st); if(s) G.st=setTimeout(()=>e.classList.remove('show'),1100); }
function play(n,vol){ const S=Weapon.sound; S.init(); S.resume(); if(!S.ctx||!buf[n]) return false;
  const s=S.ctx.createBufferSource(), g=S.ctx.createGain(); s.buffer=buf[n]; s.playbackRate.value=.97+Math.random()*.06; g.gain.value=vol; s.connect(g); g.connect(S.master); s.start(); return true; }
let loading=false;
function loadSounds(){ const c=Weapon.sound.ctx; if(!c||loading) return; loading=true;
  ['vss_shot','vss_mag'].forEach(n=>fetch('sounds/'+n+'.mp3').then(r=>r.arrayBuffer()).then(a=>c.decodeAudioData(a,b=>buf[n]=b)).catch(()=>{})); }

// split the single mesh: magazine becomes its own part, the loose display cartridge is removed
function split(mesh){
  const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry, p=g.attributes.position;
  mesh.updateWorldMatrix(true,false);
  const body=[], clip=[], v=V(0,0,0), c=V(0,0,0);
  for(let i=0;i<p.count;i+=3){
    c.set(0,0,0); for(let k=0;k<3;k++) c.add(v.fromBufferAttribute(p,i+k).applyMatrix4(mesh.matrixWorld)); c.divideScalar(3);
    if(c.z>-.95&&c.z<-.42&&c.y<-.17&&c.y>-.38) continue;
    (c.y<-.035&&c.z>-.34&&c.z<.235?clip:body).push(i,i+1,i+2);
  }
  const make=ids=>{ const n=new THREE.BufferGeometry();
    for(const name in g.attributes){ const a=g.attributes[name], out=new a.array.constructor(ids.length*a.itemSize);
      ids.forEach((id,j)=>{ for(let k=0;k<a.itemSize;k++) out[j*a.itemSize+k]=a.array[a.isInterleavedBufferAttribute?id*a.data.stride+a.offset+k:id*a.itemSize+k]; });
      n.setAttribute(name,new THREE.BufferAttribute(out,a.itemSize,a.normalized)); }
    return n; };
  mesh.geometry=make(body);
  if(clip.length){ const m=new THREE.Mesh(make(clip),mesh.material); m.frustumCulled=false; m.applyMatrix4(mesh.matrixWorld); mag.add(m); }
}
function buildScope(){
  overlay=document.createElement('div');
  overlay.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:2;display:none;overflow:hidden;background:radial-gradient(circle closest-side at 50% 50%,transparent 0,transparent 66%,rgba(0,0,0,.6) 82%,#000 88%,#000 100%)';
  let marks=''; for(let i=1;i<=4;i++) marks+=`<path d="M${-i*14} -3v6M${i*14} -3v6"/>`;
  overlay.innerHTML=`<div style="position:absolute;left:50%;top:50%;width:88vmin;height:88vmin;transform:translate(-50%,-50%);border-radius:50%;">
  <svg viewBox="-100 -100 200 200" width="100%" height="100%" fill="none" stroke="#050505" stroke-width=".9">${marks}
  <path d="M-100 0h34M66 0h34" stroke-width="2.4"/><path d="M-6 8L0 0L6 8" stroke="#ff4a2a" stroke-width="1.3"/>
  <path d="M-4 22L0 17L4 22M-4 36L0 31L4 36M-4 50L0 45L4 50M0 56v44"/></svg></div>`;
  document.body.appendChild(overlay);
}
G.init=function(cam,scene){
  camera=cam; root=new THREE.Group(); root.visible=false; cam.add(root); mag=new THREE.Group(); buildScope();
  const fill=new THREE.PointLight(0xffe8d0,.5,1.1); fill.position.set(-.15,.2,.1); root.add(fill);
  flash=new THREE.PointLight(0xff9b3d,0,1.2,2); flash.position.copy(rel(0,.1,-2.45)); root.add(flash);   // suppressed: faint glow only
  new THREE.GLTFLoader().load('models/vss.glb',g=>{
    const m=g.scene; m.updateMatrixWorld(true);
    const meshes=[]; m.traverse(o=>{ if(o.isMesh){ o.frustumCulled=false; o.material.metalness=Math.min(o.material.metalness,.35); meshes.push(o); } });
    meshes.forEach(split);
    const holder=new THREE.Group(); holder.scale.setScalar(K); holder.position.copy(GRIP).multiplyScalar(-K); holder.add(m,mag); root.add(holder);
    G.ready=true;
    Arsenal.add({name:'VSS', speedK:G.speedK, select(){ G.active=true; G.state='ready'; G.w=0; Weapon.state='ready'; Weapon.holdW=0; Weapon.setVisible(false); root.visible=true; el('weaponHud').firstElementChild.textContent='VSS'; hud(); },
      unselect(){ if(!G.active) return; G.active=G.scoped=false; root.visible=false; overlay.style.display='none'; document.body.classList.remove('scoped');
        el('weaponHud').firstElementChild.textContent='M1911'; el('ammoCount').textContent=Weapon.ammo; el('reserveCount').textContent='/ ∞';
        if(window.Player&&Player.ready){ Player.holdGun(V(0,0,0),null,null,0,0,'L'); Player.holdGun(V(0,0,0),null,null,0,0,'R'); } }});
    if(window.S) S('VSS ✓');
  },undefined,()=>{ if(window.S) S('تعذر تحميل VSS',true); });
  ['pointerdown','keydown'].forEach(e=>addEventListener(e,()=>{ Weapon.sound.init(); loadSounds(); },{passive:true}));
  // the existing buttons drive whichever gun is selected
  const fire=Weapon.fire, reload=Weapon.reload, inspect=Weapon.inspect;
  const mine=()=>G.active&&!(window.Melee&&Melee.active);
  Weapon.fire=()=>mine()?G.fire():fire();
  Weapon.reload=()=>mine()?G.reload():reload();
  Weapon.inspect=()=>mine()?G.inspect():inspect();
};
G.fire=function(){
  if(G.cool>0||G.state==='reload') return false;
  G.state='ready';
  if(G.ammo<=0){ G.cool=.3; Weapon.sound.dry(); status('EMPTY — RELOAD'); return false; }
  G.ammo--; G.cool=CFG_VSS.cooldown; G.kickV+=G.scoped?.55:.75; if(window.Human) Human.shot(.45,G.scoped?.011:.016,(Math.random()-.45)*.01,.006); G.flashT=.04; hud();
  if(!play('vss_shot',.9)) Weapon.sound.burst('lowpass',700,.8,.18,.7);
  if(window.Ballistics) Ballistics.shoot(290,G.scoped?.0015:.016);
  return true;
};
G.reload=function(){
  if(G.state==='reload'||G.ammo>=CFG_VSS.cap||G.reserve<=0) return false;
  G.empty=G.ammo===0; G.state='reload'; G.t=0; G.f={}; status('RELOADING'); return true;
};
G.inspect=function(){ if(G.state!=='ready') return false; G.state='inspect'; G.t=0; status('CHECK'); return true; };

G.update=function(P,CFG,dt,wall){
  if(!G.ready||!G.active||!Player.ready) return;
  G.time+=dt; if(Weapon.fireHeld&&G.state==='ready') G.fire();   // إطلاق آلي
  G.cool=Math.max(0,G.cool-dt); G.flashT=Math.max(0,G.flashT-dt); flash.intensity=G.flashT>0?1:0;
  G.kickV+=(-170*G.kick-19*G.kickV)*dt; G.kick+=G.kickV*dt;
  const A=G.state==='ready'?ease(Weapon.aimBlend):0;
  const runGoal=(A<.1&&G.state==='ready'&&G.cool<=0)?Math.max(0,Math.min(1,(P.speedNow-2.2)/1.4)):0;
  G.run+=(runGoal-G.run)*(1-Math.exp(-5*dt));
  const R=G.run, walk=Math.min(1,P.speedNow/2)*(1-.85*A);
  // heavy-rifle gait: low ready, slow figure-eight; running = port arms across the chest
  const sx=Math.cos(P.bob)*(.009+.014*R)*walk, sy=-Math.abs(Math.sin(P.bob))*(.010+.022*R)*walk+Math.sin(G.time*1.5)*.003*(1-.6*A);
  let x=lerp(.135,.04,R), y=lerp(-.20,-.24,R), z=-.33, rx=lerp(-.06,.38,R), ry=lerp(.11,.85,R), rz=lerp(.03,.22,R)+Math.cos(P.bob)*.035*walk;
  x=lerp(x,0,A); y=lerp(y,-.133,A); z=lerp(z,-.29,A); rx=lerp(rx,0,A); ry=lerp(ry,0,A); rz=lerp(rz,0,A);
  let magDrop=0, pull=0, onMag=0;
  if(G.state==='reload'){
    G.t+=dt; const t=G.t, F=G.f, tilt=ease(t/.3)*(1-ease((t-2.05)/.35));
    rz+=.55*tilt; rx+=.16*tilt; y+=.03*tilt; x-=.02*tilt;
    onMag=ease((t-.15)/.25)*(1-ease((t-1.55)/.3));
    magDrop=ease((t-.45)/.3)*(1-ease((t-1.05)/.35));
    if(t>.45&&!F.out){F.out=true;Weapon.sound.magOut();}
    if(t>1.15&&!F.in){F.in=true; if(!play('vss_mag',1)) Weapon.sound.magIn();}
    if(t>1.5&&!F.add){F.add=true; G.ammo=CFG_VSS.cap; hud();}
    if(G.empty){ pull=ease((t-1.75)/.15)*(1-ease((t-1.95)/.08));
      if(t>1.75&&!F.back){F.back=true;Weapon.sound.slideBack();} if(t>1.95&&!F.fwd){F.fwd=true;Weapon.sound.slideFwd();} }
    if(t>CFG_VSS.reloadT){G.state='ready';status('');}
  } else if(G.state==='inspect'){
    G.t+=dt; const t=G.t, u=ease(t/.4)*(1-ease((t-2.1)/.4));
    x-=.08*u; y+=.05*u; ry+=(t<1.25?.6:lerp(.6,-.15,ease((t-1.25)/.4)))*u; rz+=(t<1.25?-.5:lerp(-.5,.6,ease((t-1.25)/.4)))*u;
    if(t>2.5){G.state='ready';status('');}
  }
  mag.position.y=-magDrop*1.5; mag.visible=magDrop<.97;
  const sw=G.swayOff||{x:0,y:0}; x+=sw.x*.016*(1-.7*A); y-=sw.y*.014*(1-.7*A); ry-=sw.x*.045*(1-.7*A); rx-=sw.y*.038*(1-.7*A);
  root.position.set(x+sx, y+sy-(P.dip||0)*.07, z+G.kick*.55+pull*.02+.12*wall);
  root.rotation.set(rx+G.kick*.8+.6*wall, ry, rz, 'YXZ');
  if(window.Human) Human.apply(root,1-.7*A);
  // hands follow the rifle
  camera.updateMatrixWorld(true);
  G.w+=(1-G.w)*(1-Math.exp(-10*dt));
  const rq=root.getWorldQuaternion(new THREE.Quaternion());
  const hand=(side,pos,fingers,back,pole,curl)=>{
    const h=Melee.handQuat(side,fingers,back);
    Tune.hold('VSS',root,root.localToWorld(pos),rq.clone().multiply(h.q),pole.applyQuaternion(camera.quaternion),G.w,curl,side,camera.localToWorld(new THREE.Vector3(side==="L"?-.32:.22,-.46,.02)));
  };
  // keep the grip within the right arm's reach so it never floats away from the hand
  const sh=camera.worldToLocal(Player.bones.R_UpperArm.getWorldPosition(V(0,0,0)));
  const d=root.localToWorld(V(.028,.012,.055)); camera.worldToLocal(d).sub(sh);
  const reach=(Player.armLength||.54)-.035, len=d.length();
  if(len>reach){ root.position.addScaledVector(d,(reach-len)/len); root.updateMatrixWorld(true); }
  hand('R',V(.028,.012,.055),V(-.45,-.2,-.87),V(1,.05,-.3),V(.7,-1,.3),1);
  const fore=rel(0,-.03,-.42).add(V(-.045,-.04,.03));
  const atMag=rel(-.1,-.5-magDrop*1.5,0).add(V(-.03,-.02,.02));
  hand('L',fore.lerp(atMag,onMag),V(.75,.15,-.65),V(-.45,-.9,0),V(-.8,-1,.1),.85);
  G.scoped=A>.9;
  overlay.style.display=G.scoped?'block':'none'; document.body.classList.toggle('scoped',G.scoped);
  root.visible=!G.scoped;
};
// 2x magnification relative to the current camera
G.fov=base=>2*Math.atan(Math.tan(base*Math.PI/360)/2)*180/Math.PI;
})();
