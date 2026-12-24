// أصوات حقيقية من مجلد sounds/ (وإن تعذر تحميلها يبقى الصوت المصنّع)
(function(){
const S=window.Weapon&&Weapon.sound; if(!S) return;
const names=['shot','dry','slide','magout','magin','step1','step2','step3','step4','breath','buzz'];
const raw={}, buf={};
names.forEach(n=>{ raw[n]=fetch('sounds/'+n+'.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null); });
let started=false, breathGain=null, breathSrc=null, effort=0, lastStep=0, lastIdx=0;
function play(n,vol,rate){
  const c=S.ctx; if(!c||!buf[n]) return false;
  const s=c.createBufferSource(), g=c.createGain();
  s.buffer=buf[n]; s.playbackRate.value=rate||1; g.gain.value=vol;
  s.connect(g); g.connect(S.master); s.start(); return true;
}
function decode(){
  if(started||!S.ctx) return; started=true;
  names.forEach(n=>raw[n].then(a=>{ if(!a) return; S.ctx.decodeAudioData(a,b=>{
    buf[n]=b;
    if(n==='buzz'){ const c=S.ctx, lp=c.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=3200;
      humGain=c.createGain(); humGain.gain.value=0; lp.connect(humGain); humGain.connect(S.master);
      hum=[1,.5].map((r,i)=>{ const s=c.createBufferSource(), g=c.createGain(); s.buffer=b; s.loop=true; s.playbackRate.value=r; g.gain.value=i?.55:1; s.connect(g); g.connect(lp); s.start(0,i*1.3); return s; }); }
    if(n==='breath'){ breathSrc=S.ctx.createBufferSource(); breathGain=S.ctx.createGain(); breathGain.gain.value=0;
      breathSrc.buffer=b; breathSrc.loop=true; breathSrc.connect(breathGain); breathGain.connect(S.master); breathSrc.start(); }
  },()=>{}); }));
}
const wrap=(key,n,vol,rate)=>{ const old=S[key]; S[key]=()=>{ if(!play(n,vol,rate&&rate())) old(); }; };
const vary=()=>.96+Math.random()*.08;
wrap('shot','shot',1,vary); wrap('dry','dry',.6); wrap('slideBack','slide',.6); wrap('slideFwd','slide',.7,()=>1.15);
wrap('magOut','magout',.8); wrap('magIn','magin',.9);
['pointerdown','touchend','keydown','click'].forEach(e=>addEventListener(e,()=>{S.init();S.resume();decode();},{passive:true}));
document.addEventListener('visibilitychange',()=>{ if(S.ctx) document.hidden?S.ctx.suspend():S.ctx.resume(); });
let hum=null, humGain=null, lamps=null, humT=0, dip=1;
// مواقع المصابيح: مثلثات مادة الإنارة القريبة من السقف، مجمّعة في خلايا
function findLamps(){
  const cells={}, v=new THREE.Vector3();
  World.map.updateMatrixWorld(true);
  World.map.traverse(o=>{ if(!o.isMesh||o.material.name!=='Colour') return; const p=o.geometry.attributes.position;
    for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld); if(v.y<2.5) continue;
      cells[Math.round(v.x/1.5)+','+Math.round(v.y/3)+','+Math.round(v.z/1.5)]=v.clone(); } });
  return Object.values(cells);
}
let lifted=false;
function liftBody(){ if(lifted||!window.Player||!Player.ready) return; lifted=true;
  Player.group.traverse(o=>{ const m=o.isMesh&&o.material; if(!m||!m.map) return; m.emissiveMap=m.map; m.emissive.setRGB(.5,.45,.3); m.needsUpdate=true; }); }
function humUpdate(dt){
  liftBody();
  if(window.Mission||!humGain||!window.World||!World.map||!window.GAME) return;
  if(!lamps) lamps=findLamps();
  const P=GAME.P; let near=0;
  for(const l of lamps){ const d=Math.hypot(l.x-P.x,l.y-(P.y+1.6),l.z-P.z); near=Math.max(near,1-Math.min(1,Math.max(0,d-1.3)/3.2)); }
  humT+=dt; if(Math.random()<dt*.12) dip=.35; dip+=(1-dip)*(1-Math.exp(-6*dt));   // خفقان نادر
  humGain.gain.value=(.03+.17*near*near)*dip;
  hum[0].playbackRate.value=1+.012*Math.sin(humT*.7)+.008*Math.sin(humT*2.3);   // تمايل مريض
}
window.Sounds={
  // bob = طور اهتزاز المشي ، speed = السرعة الفعلية
  update(bob,speed,dt){
    humUpdate(dt);
    const step=Math.floor((bob-Math.PI/2)/Math.PI);
    if(step!==lastStep){ lastStep=step;
      if(speed>.6){ lastIdx=(lastIdx+1+(Math.random()*3|0))%4; play('step'+(lastIdx+1),speed>3?.75:.45,vary()); } }
    // التنفس يعلو تدريجياً مع الركض ويهدأ ببطء
    const want=speed>3?1:0;
    effort+=(want-effort)*(1-Math.exp(-(want?.45:.2)*dt));
    if(breathGain){ breathGain.gain.value=.018+.5*effort; breathSrc.playbackRate.value=.92+.2*effort; }
  }
};
})();
