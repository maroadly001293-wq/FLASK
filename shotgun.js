// Remington 870 — الشرير الصغير الخجول
(function(){
const V=(x,y,z)=>new THREE.Vector3(x,y,z), GRIP=V(-.23,.03,0);
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);}, lerp=(a,b,t)=>a+(b-a)*t, el=id=>document.getElementById(id);
const at=(x,y,z)=>V(z||0,y-GRIP.y,-(x-GRIP.x));   // إحداثيات النموذج -> إحداثيات السلاح
const AMMO={Red:{n:'أحمر',p:8,s:.07},Blue:{n:'أزرق',p:20,s:.16},Green:{n:'أخضر',p:3,s:.03,fx:'spike'},Black:{n:'أسود',p:1,s:.002,fx:'slug'}};
const KEYS=Object.keys(AMMO), CAP=6, shells={};
const G=window.Shotgun={active:false,ready:false};
let root,camera,pump,held,blush,T=0,sel='Red',chamber='Red',tube=Array(CAP).fill('Red');
let state='ready',t=0,cool=0,kick=0,kickV=0,w=0,lastLoad=-99,flush=0,startle=0,pets=0,lastPet=-99,sulk=0,flags={};
const snd=()=>Weapon.sound;
function status(s){ const e=el('weaponStatus'); if(!e) return; e.textContent=s; e.classList.toggle('show',!!s); clearTimeout(G.st); if(s) G.st=setTimeout(()=>e.classList.remove('show'),1300); }
function hud(){ if(!G.active) return; el('weaponHud').firstElementChild.textContent='870'; el('ammoCount').textContent=tube.length+(chamber?1:0); el('reserveCount').textContent='/ ∞'; }
function start(s){ state=s; t=0; flags={}; }
function split(mesh){
  const g=mesh.geometry, p=g.attributes.position, ix=g.index.array, v=V(), key={}, id=[], par=[], pts=[];
  for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld); const k=v.x.toFixed(4)+','+v.y.toFixed(4)+','+v.z.toFixed(4);
    if(key[k]===undefined){ key[k]=par.length; par.push(par.length); } id[i]=key[k]; pts[i]=v.x; }
  const f=x=>{ while(par[x]!==x) x=par[x]=par[par[x]]; return x; };
  for(let i=0;i<ix.length;i+=3) for(let k=1;k<3;k++) par[f(id[ix[i+k]])]=f(id[ix[i]]);
  const box={};
  for(let i=0;i<ix.length;i++){ const c=f(id[ix[i]]), x=pts[ix[i]], b=box[c]||(box[c]=[x,x]); b[0]=Math.min(b[0],x); b[1]=Math.max(b[1],x); }
  const body=[], move=[];
  for(let i=0;i<ix.length;i+=3){ const [a,b]=box[f(id[ix[i]])]; ((a>.15&&b<.37)||(Math.abs(b-.25)<.01&&a<-.05)?move:body).push(ix[i],ix[i+1],ix[i+2]); }
  const make=list=>{ const n=new THREE.BufferGeometry(); for(const k in g.attributes) n.setAttribute(k,g.attributes[k]); n.setIndex(list); return n; };
  const m=mesh.clone(); m.geometry=make(move); m.frustumCulled=false; mesh.geometry=make(body); mesh.parent.add(m); m.updateMatrixWorld(true); return m;
}
function shell(color){ const s=shells[color]; return s?s.clone():new THREE.Group(); }
function eject(color){
  const mesh=shell(color); Weapon.scene.add(mesh); mesh.position.copy(root.localToWorld(at(-.03,.085,.035)));
  const q=camera.getWorldQuaternion(new THREE.Quaternion());
  Weapon.casings.push({mesh,vel:V(1.6,1.3,.4).applyQuaternion(q),spin:V(8,3,14),life:0,rest:false,ticked:false});
  if(Weapon.casings.length>12) Weapon.scene.remove(Weapon.casings.shift().mesh);
}
function blushMark(x,y){
  const c=document.createElement('canvas'); c.width=128; c.height=64; const g=c.getContext('2d');
  const r=g.createRadialGradient(64,32,4,64,32,60); r.addColorStop(0,'rgba(255,90,140,.85)'); r.addColorStop(1,'rgba(255,90,140,0)');
  g.fillStyle=r; g.fillRect(0,0,128,64); g.strokeStyle='#ff2f6d'; g.lineWidth=5; g.lineCap='round';
  for(let i=0;i<4;i++){ g.beginPath(); g.moveTo(32+i*18,46); g.lineTo(46+i*18,18); g.stroke(); }
  const m=new THREE.Mesh(new THREE.PlaneGeometry(.11,.05),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,opacity:0,side:THREE.DoubleSide}));
  m.position.copy(at(x,y,-.031)); m.rotation.y=-Math.PI/2; return m;
}
function purr(){
  const c=snd().ctx; if(!c) return; const n=c.currentTime;
  const o=c.createOscillator(), f=c.createBiquadFilter(), g=c.createGain(), a=c.createGain(), l=c.createOscillator(), d=c.createGain();
  o.type='sawtooth'; o.frequency.value=52; f.type='lowpass'; f.frequency.value=320; l.frequency.value=23; d.gain.value=.5; a.gain.value=.5;
  l.connect(d); d.connect(a.gain); o.connect(f); f.connect(a); a.connect(g); g.connect(snd().master);
  g.gain.setValueAtTime(0,n); g.gain.linearRampToValueAtTime(.5,n+.4); g.gain.setValueAtTime(.5,n+2.4); g.gain.linearRampToValueAtTime(0,n+3.1);
  o.start(n); l.start(n); o.stop(n+3.2); l.stop(n+3.2);
}
G.init=function(cam){
  camera=cam; root=new THREE.Group(); root.visible=false; cam.add(root);
  const fill=new THREE.PointLight(0xffe8d0,.5,1.2); fill.position.set(-.2,.2,0); root.add(fill);
  const loader=new THREE.GLTFLoader(), fix=o=>{ o.frustumCulled=false; o.material.metalness=Math.min(o.material.metalness,.35); };
  loader.load('models/shotgun_shell.glb',g=>{
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o=>{ if(!o.isMesh) return; const c=KEYS.find(k=>o.material.name.includes(k)); if(!c||shells[c]) return; fix(o);
      const geo=o.geometry.clone().applyMatrix4(o.matrixWorld); geo.center();
      const p=geo.attributes.position, far=V(), v=V(); for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i); if(v.lengthSq()>far.lengthSq()) far.copy(v); }
      far.y=0; geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(far.normalize(),V(0,1,0)));
      shells[c]=new THREE.Group(); shells[c].add(new THREE.Mesh(geo,o.material)); });
  });
  loader.load('models/remington_870.glb',g=>{
    const m=g.scene; m.updateMatrixWorld(true);
    let mesh; m.traverse(o=>{ if(o.isMesh){ fix(o); mesh=o; } });
    const inner=new THREE.Group(), holder=new THREE.Group(); pump=new THREE.Group(); inner.add(m,pump); inner.updateMatrixWorld(true);
    pump.attach(split(mesh)); inner.position.copy(GRIP).negate(); holder.rotation.y=Math.PI/2; holder.add(inner); root.add(holder);
    blush=[blushMark(-.06,.085),blushMark(.26,.065)]; blush.forEach(b=>root.add(b));
    G.ready=true;
    Arsenal.add({name:'870', select(){ G.active=true; w=0; start('ready'); Weapon.state='ready'; Weapon.holdW=0; Weapon.setVisible(false); root.visible=true; button.style.display=''; hud(); },
      unselect(){ if(!G.active) return; G.active=false; root.visible=false; button.style.display='none';
        el('weaponHud').firstElementChild.textContent='M1911'; el('ammoCount').textContent=Weapon.ammo;
        if(window.Player&&Player.ready){ Player.holdGun(V(),null,null,0,0,'L'); Player.holdGun(V(),null,null,0,0,'R'); } }});
  },undefined,()=>{ if(window.S) S('تعذر تحميل 870',true); });
  const fire=Weapon.fire, reload=Weapon.reload, inspect=Weapon.inspect, mine=()=>G.active&&!(window.Melee&&Melee.active);
  Weapon.fire=()=>mine()?G.fire():fire();
  Weapon.reload=()=>mine()?G.reload():reload();
  Weapon.inspect=()=>mine()?G.inspect():inspect();
};
const button=document.createElement('button');
button.style.cssText='position:fixed;left:50%;top:48px;transform:translateX(-50%);z-index:50;display:none;background:#222;color:#fff;border:1px solid #777;border-radius:6px;padding:6px 12px;';
button.textContent='الطلقة: أحمر'; document.body.appendChild(button);
['touchstart','touchend','mousedown','click'].forEach(n=>button.addEventListener(n,e=>e.stopPropagation()));
button.addEventListener('pointerdown',e=>{ e.preventDefault(); e.stopPropagation();
  sel=KEYS[(KEYS.indexOf(sel)+1)%KEYS.length]; button.textContent='الطلقة: '+AMMO[sel].n;
  chamber=null; tube=[]; lastLoad=-99; start('reload'); hud(); });
G.fire=function(){
  if(cool>0||state==='pump') return false;
  if(!chamber){ cool=.3; snd().dry(); status('فارغ — لقّم'); return false; }
  const a=AMMO[chamber]; flags={}; if(flush>0) startle=.6;
  for(let i=0;i<a.p;i++) Ballistics.shoot(253,a.s,a.fx);
  if(window.Human) Human.shot(2.2,.1,(Math.random()-.5)*.03,.03);
  snd().shot(); snd().burst('lowpass',300,.7,.4,1); kickV+=1.6; cool=.3; lastLoad=-99;
  const spent=chamber; chamber=null; start('pump'); flags.spent=spent; flags.wait=.22; hud(); return true;
};
G.reload=function(){ if(state==='reload'||(chamber&&tube.length>=CAP)) return false; start('reload'); status('تلقيم…'); return true; };
G.inspect=function(){
  if(state!=='ready') return false;
  const full=chamber==='Red'&&tube.length===CAP&&tube.every(c=>c==='Red');
  if(full&&T-lastLoad<5){
    if(sulk>0){ status('…زعلان'); start('check'); return true; }
    pets=T-lastPet<30?pets+1:1; lastPet=T; lastLoad=-99;
    if(pets>=3){ sulk=20; pets=0; }
    start('pet'); purr(); return true;
  }
  start('check'); status('CHECK'); return true;
};
G.update=function(P,CFG,dt,wall){
  if(!G.ready||!G.active||!Player.ready) return;
  T+=dt; cool=Math.max(0,cool-dt); sulk=Math.max(0,sulk-dt); startle=Math.max(0,startle-dt);
  kickV+=(-140*kick-17*kickV)*dt; kick+=kickV*dt;
  const A=state==='ready'||state==='pump'?ease(Weapon.aimBlend):0, walk=Math.min(1,P.speedNow/2)*(1-.85*A);
  let x=lerp(.12,0,A), y=lerp(-.19,-.101,A), z=lerp(-.13,-.14,A), rx=lerp(-.03,0,A), ry=lerp(.06,0,A), rz=0;
  let slide=0, pet=0, load=0;
  if(state!=='ready') t+=dt;
  if(state==='pump'){
    const k=t-(flags.wait||0);
    if(k>0&&!flags.back){ flags.back=true; snd().slideBack(); }
    slide=ease(k/.16)*(1-ease((k-.22)/.15));
    if(k>.16&&!flags.out){ flags.out=true; if(flags.spent) eject(flags.spent); }
    if(k>.24&&!flags.fwd){ flags.fwd=true; snd().slideFwd(); chamber=tube.shift()||null; hud(); }
    if(k>.4) start('ready');
  } else if(state==='reload'){
    rz=.5; rx+=.12; y+=.03;
    if(!chamber&&tube.length){ start('pump'); flags.again=true; }
    else if(tube.length>=CAP){ start('ready'); status('ممتلئ'); }
    else { load=Math.min(1,t/.5); if(t>=.5){ tube.push(sel); lastLoad=T; snd().magIn(); hud(); t=0; if(chamber&&tube.length>=CAP){ start('ready'); status('ممتلئ'); } } }
  } else if(state==='check'){
    const u=ease(t/.4)*(1-ease((t-1.5)/.4)); ry+=.5*u; rz-=.6*u; x-=.05*u; y+=.04*u;
    slide=.45*ease((t-.4)/.25)*(1-ease((t-1.1)/.2));
    if(t>1.9) start('ready');
  } else if(state==='pet'){
    pet=ease(t/.5)*(1-ease((t-2.9)/.5)); rz-=1.1*pet; ry+=.4*pet; rx+=.15*pet; x-=.06*pet; y+=.05*pet;
    if(t>3.4) start('ready');
  }
  flush=state==='pet'&&t>.7?Math.min(1,flush+dt*1.5):Math.max(0,flush-dt*.4);
  blush.forEach(b=>b.material.opacity=flush);
  pump.position.x=-.09*slide;
  const shake=(state==='pet'&&t>.5&&t<3?.0009:0)+startle*.008;
  root.position.set(x+Math.cos(P.bob)*.008*walk+Math.sin(T*150)*shake, y-Math.abs(Math.sin(P.bob))*.012*walk-(P.dip||0)*.07, z+kick*.5+.12*wall);
  root.rotation.set(rx+kick*.9+.6*wall, ry, rz, 'YXZ');
  if(window.Human) Human.apply(root,1-.7*A);
  camera.updateMatrixWorld(true); root.updateMatrixWorld(true);
  w+=(1-w)*(1-Math.exp(-10*dt));
  const rq=root.getWorldQuaternion(new THREE.Quaternion());
  const hand=(side,pos,fingers,back,pole,curl,sh,index)=>{
    const h=Melee.handQuat(side,fingers,back);
    Tune.hold('870',root,root.localToWorld(pos),rq.clone().multiply(h.q),pole.applyQuaternion(camera.quaternion),w,curl,side,camera.localToWorld(sh),index);
  };
  hand('R',V(.028,.012,.055),V(-.45,-.2,-.87),V(1,.05,-.3),V(.7,-1,.3),1,V(.22,-.4,.08));
  const pos=at(.26-.09*slide,.05).add(V(-.045,-.04,.03));
  let fingers=V(.75,.15,-.65), back=V(-.45,-.9,0), curl=.85, index=1;
  if(state==='reload'){
    const port=at(.0,.04); pos.copy(V(-.12,-.22,.02).lerp(port,ease(load)).add(V(-.04,-.05,.05)));
    if(held) root.remove(held);
    held=shell(sel); held.position.copy(V(-.12,-.22,.02).lerp(port,ease(load))); held.rotation.x=-Math.PI/2; root.add(held);
  } else if(held){ root.remove(held); held=null; }
  if(pet>0){   // السبابة تمر برفق على بطن السلاح
    const tip=at(lerp(.28,-.08,ease((t-.7)/2)),.025), dir=V(.85,.45,-.25).normalize();
    pos.lerp(tip.addScaledVector(dir,-.15),pet); fingers.lerp(dir,pet); back.lerp(V(-.5,.85,0),pet);
    curl=lerp(.85,.7,pet); index=1-pet;
  }
  hand('L',pos,fingers,back,V(-.8,-1,.1),curl,V(-.12,-.36,-.22),index);
};
})();
