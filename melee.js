// السكين (M9) باليدين + نظام تبديل الأسلحة
(function(){
const V=(x,y,z)=>new THREE.Vector3(x,y,z);
const Melee={active:false, camera:null, knife:null, w:0, stabT:9, t:0, run:0, local:{}};
window.Melee=Melee;
// لإضافة سلاح ناري جديد: Arsenal.add({name, select(), unselect()}) وسيعمل زر SWAP تلقائياً
const Arsenal=window.Arsenal={ list:[{name:'M1911', select(){ Weapon.setVisible(true); }, unselect(){ Weapon.setVisible(false); }}], i:0,
  add(g){ this.list.push(g); g.unselect(); refresh(); },
  swap(){ if(this.list.length<2||!window.GAME||!GAME.active) return; if(Melee.active) return toggle();
    this.list[this.i].unselect(); this.i=(this.i+1)%this.list.length; this.list[this.i].select(); } };
function refresh(){ const b=document.getElementById('swapBtn'); if(b) b.disabled=Arsenal.list.length<2; }
function toggle(){
  if(!window.GAME||!GAME.active||!Melee.knife||!window.Player||!Player.ready) return;
  Melee.active=!Melee.active; Melee.stabT=9;
  document.body.classList.toggle('melee',Melee.active);
  const gun=Arsenal.list[Arsenal.i];
  if(Melee.active){
    Weapon.state='ready'; Weapon.stateT=0; Weapon.aimHeld=false; Weapon.holdW=0; Weapon.flash.visible=false; Weapon.flashLight.intensity=0;
    gun.unselect(); Melee.w=0;
  } else { gun.select(); Player.holdGun(V(0,0,0),null,null,0,0,'L'); }
  Melee.knife.visible=Melee.active; Melee.fill.intensity=Melee.active?.45:0;
}
Melee.toggle=toggle;

Melee.init=function(camera,scene){
  Melee.camera=camera;
  new THREE.GLTFLoader().load('models/m9_bayonet_knife.glb',g=>{
    const k=new THREE.Group(); g.scene.scale.setScalar(.01); g.scene.position.z=.01; k.add(g.scene);
    g.scene.traverse(o=>{ if(o.isMesh){ o.frustumCulled=false; o.material.metalness=Math.min(o.material.metalness,.35); } });
    k.visible=false; scene.add(k); Melee.knife=k;
    Melee.fill=new THREE.PointLight(0xffe8d0,0,.9); Melee.fill.position.set(0,.05,-.1); camera.add(Melee.fill);
  },undefined,()=>{ if(window.S) S('تعذر تحميل السكين',true); });
  const press=(id,fn)=>{ const e=document.getElementById(id); if(e) e.addEventListener('pointerdown',ev=>{ev.preventDefault();ev.stopPropagation();fn();}); };
  press('meleeBtn',toggle); press('swapBtn',()=>Arsenal.swap());
  addEventListener('keydown',e=>{ if(e.repeat) return; if(e.code==='KeyQ') toggle(); else if(e.code==='KeyE') Arsenal.swap(); });
  const fire=Weapon.fire;                       // زر FIRE أثناء السكين = طعنة
  Weapon.fire=function(){ if(!Melee.active) return fire(); if(Melee.stabT>.55){ Melee.stabT=0; Melee.struck=false; } return false; };
  refresh();
};

// نقرأ محاور كف اليد من عظام الأصابع نفسها، فتصح لليمين واليسار
function handBasis(side){
  const H=Player.bones[side+'_Hand'], base=n=>Player.fingers.find(f=>f.side===side&&f.finger===n&&f.joint===0);
  H.updateWorldMatrix(true,true);
  const at=n=>H.worldToLocal(base(n).bone.getWorldPosition(V(0,0,0)));
  const f=at(2).normalize(), a=at(4).sub(at(1)); a.addScaledVector(f,-a.dot(f)).normalize();
  const b=V(0,0,0).crossVectors(a,f).multiplyScalar(side==='R'?1:-1);   // ظهر الكف
  if(side==='L') Player.leftCurlSign=Math.sign(V(0,0,0).crossVectors(b,f).z)*-1||1;
  return Melee.local[side]=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f,b,V(0,0,0).crossVectors(f,b))).invert();
}
// دوران اليد المطلوب (بإحداثيات الكاميرا): اتجاه الأصابع واتجاه ظهر الكف
function handQuat(side,fingers,back){
  const f=fingers.clone().normalize(), b=back.clone().addScaledVector(f,-back.dot(f)).normalize();
  const a=V(0,0,0).crossVectors(f,b);
  const q=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f,b,a));
  return {q:q.multiply(Melee.local[side]||handBasis(side)), f, b, a};
}

Melee.handQuat=handQuat;
Melee.update=function(P,CFG,dt){
  if(!Melee.knife||!Player.ready) return;
  const cam=Melee.camera; cam.updateMatrixWorld(true);
  const cq=cam.quaternion, toW=v=>cam.localToWorld(v);
  Melee.t+=dt; Melee.stabT+=dt; Melee.w+=(1-Melee.w)*(1-Math.exp(-10*dt));
  const runK=Math.max(0,Math.min(1,(P.speedNow-CFG.walkSpeed)/(CFG.runSpeed-CFG.walkSpeed)));
  Melee.run+=(runK-Melee.run)*(1-Math.exp(-4*dt));
  const r=Melee.run, walk=Math.min(1,P.speedNow/CFG.walkSpeed);
  const br=Math.sin(Melee.t*(1.6+2.4*r))*(.006+.008*r);              // التنفس
  const sx=Math.cos(P.bob)*(.008+.018*r)*walk, pump=Math.sin(P.bob)*(.012+.05*r)*walk;

  // اليمنى: مسكة معكوسة، ثم طعنة على مراحل: رفع ← ضرب للأمام والأسفل ← رجوع
  const hold={p:V(.16+sx,-.115+br+pump*.5,-.32-pump*.6), h:handQuat('R',V(-.9,.2,-.4),V(0,.1,-1))};
  const up  ={p:V(.17,.01,-.29),  h:handQuat('R',V(-.6,.52,-.6),V(.45,-.39,-.79))};
  const hit ={p:V(.05,-.09,-.52), h:handQuat('R',V(-1,0,.35),V(-.23,.81,-.65))};
  const t=Melee.stabT, ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  let A=hold,B=hold,u=0;
  if(t<.13){B=up;u=ease(t/.13);} else if(t<.22){A=up;B=hit;u=ease((t-.13)/.09);}
  else if(t<.30){A=B=hit;} else if(t<.52){A=hit;u=ease((t-.30)/.22);}
  const stab=t>.13&&t<.45?1:0;
  const q=A.h.q.clone().slerp(B.h.q,u), ax=v=>v.applyQuaternion(q.clone().multiply(Melee.local.R.clone().invert()));
  const R={q, f:ax(V(1,0,0)), b:ax(V(0,1,0)), a:ax(V(0,0,1))};
  const rp=A.p.clone().lerp(B.p,u);
  if(!Melee.struck && t>=.2 && t<.4){ Melee.struck=true; if(window.Ballistics) Ballistics.slash(); }
  // اليسرى: حرة ومفتوحة تتمايل مع الحركة
  const L=handQuat('L',V(.75+.05*Math.sin(Melee.t*.9),.15,-.65),V(-.1,1,.25));
  const lp=V(-.18+sx+.012*Math.sin(Melee.t*1.1), -.145+br*1.4-pump*.7, -.31+pump*.8+.05*stab);

  const put=(side,pos,h,curl)=>{
    const pole=V(side==='R'?.6:-.6,-1,.25).applyQuaternion(cq);
    Player.holdGun(toW(pos),cq.clone().multiply(h.q),pole,Melee.w,curl,side);
  };
  put('R',rp,R,1); put('L',lp,L,.3);

  // السكين تتبع موضع اليد الفعلي حتى لا تنفصل عنها
  const k=Melee.knife; Player.bones.R_Hand.getWorldPosition(k.position);
  const x=R.f.clone().applyQuaternion(cq), y=R.b.clone().applyQuaternion(cq), z=R.a.clone().applyQuaternion(cq);
  k.position.addScaledVector(x,.075).addScaledVector(y,-.03);
  k.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(0,0,0).crossVectors(x,z),x,z));
};
})();
