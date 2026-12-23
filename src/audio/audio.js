// أصوات حقيقية من مجلد sounds/ (وإن تعذر تحميلها يبقى الصوت المصنّع)
(function(){
const S=window.Weapon&&Weapon.sound; if(!S) return;
const names=['shot','dry','slide','magout','magin','step1','step2','step3','step4','breath'];
const raw={}, buf={};
names.forEach(n=>{ raw[n]=fetch('assets/sounds/'+n+'.mp3').then(r=>r.ok?r.arrayBuffer():null).catch(()=>null); });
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
    if(n==='breath'){ breathSrc=S.ctx.createBufferSource(); breathGain=S.ctx.createGain(); breathGain.gain.value=0;
      breathSrc.buffer=b; breathSrc.loop=true; breathSrc.connect(breathGain); breathGain.connect(S.master); breathSrc.start(); }
  },()=>{}); }));
}
const wrap=(key,n,vol,rate)=>{ const old=S[key]; S[key]=()=>{ if(!play(n,vol,rate&&rate())) old(); }; };
const vary=()=>.96+Math.random()*.08;
wrap('shot','shot',1,vary); wrap('dry','dry',.6); wrap('slideBack','slide',.6); wrap('slideFwd','slide',.7,()=>1.15);
wrap('magOut','magout',.8); wrap('magIn','magin',.9);
['pointerdown','touchend','keydown','click'].forEach(e=>addEventListener(e,()=>{S.init();S.resume();decode();},{passive:true}));
window.Sounds={
  // bob = طور اهتزاز المشي ، speed = السرعة الفعلية
  update(bob,speed,dt){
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
