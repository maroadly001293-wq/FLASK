// المهمة 1: السجن الشمالي — مقدمة سينمائية + عاصفة ثلجية
(function(){
const LINES=['NORTHERN PRISON','NOVEMBER 4, 2019 — 02:13 AM','ABANDONED ZONE 102','ANOMALOUS ACTIVITY DETECTED.','RECON TEAM DELTA-3 DEPLOYED.'];
let ctx=null, snow=null, pos=null, busy=false;
const N=1400, BOX=24;
function noise(){
  const b=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate), d=b.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
  const s=ctx.createBufferSource(); s.buffer=b; s.loop=true; s.start(); return s;
}
// ريح: ضجيج مفلتر مع هبّات بطيئة
function wind(type,freq,q,vol,speed,depth){
  const f=ctx.createBiquadFilter(), g=ctx.createGain(); f.type=type; f.frequency.value=freq; f.Q.value=q; g.gain.value=vol;
  noise().connect(f); f.connect(g); g.connect(ctx.destination);
  for(const [p,a] of [[f.frequency,freq*depth],[g.gain,vol*.5]]){
    const o=ctx.createOscillator(), k=ctx.createGain(); o.frequency.value=speed; k.gain.value=a; o.connect(k); k.connect(p); o.start();
  }
}
function click(){
  const t=ctx.currentTime, s=ctx.createBufferSource(), b=ctx.createBuffer(1,ctx.sampleRate*.035,ctx.sampleRate), d=b.getChannelData(0);
  for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*Math.exp(-i/(d.length*.12));
  const f=ctx.createBiquadFilter(), g=ctx.createGain(); f.type='bandpass'; f.frequency.value=1900+Math.random()*700; f.Q.value=1.2; g.gain.value=.9;
  s.buffer=b; s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t);
}
function intro(){
  busy=true;
  const el=document.createElement('div');
  el.style.cssText='position:fixed;inset:0;z-index:9999;background:#000;color:#e8ecef;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;font:600 clamp(16px,3vw,28px) monospace;letter-spacing:3px;direction:ltr;text-align:center;padding:20px;transition:opacity 2s;touch-action:none';
  document.body.appendChild(el);
  let l=0,c=0,row=null;
  (function type(){
    if(l===LINES.length){ setTimeout(()=>{ el.style.opacity=0; setTimeout(()=>{el.remove();busy=false;},2000); },1600); return; }
    if(!row){ row=document.createElement('div'); el.appendChild(row); }
    const ch=LINES[l][c++]; row.textContent+=ch; if(ch!==' ') click();
    if(c===LINES[l].length){ l++; c=0; row=null; setTimeout(type,1000); } else setTimeout(type,70+Math.random()*50);
  })();
}
window.Mission={
  get busy(){return busy;},
  setup(scene){
    scene.background=new THREE.Color(0xc3ccd4);
    scene.fog=new THREE.FogExp2(0xc3ccd4,.075);
    scene.traverse(o=>{ if(o.isHemisphereLight){ o.color.set(0xdfe9f5); o.groundColor.set(0x59616b); o.intensity=1.2; } });
    pos=new Float32Array(N*3);
    for(let i=0;i<pos.length;i++) pos[i]=Math.random()*BOX;
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3));
    snow=new THREE.Points(g,new THREE.PointsMaterial({color:0xffffff,size:.045,transparent:true,opacity:.85,depthWrite:false}));
    snow.frustumCulled=false; scene.add(snow);
  },
  start(){
    const A=window.AudioContext||window.webkitAudioContext;
    if(A){ ctx=new A(); ctx.resume();
      wind('lowpass',420,.7,.35,.11,.4); wind('bandpass',750,7,.12,.07,.35); wind('highpass',3500,.5,.025,.19,.2);
      document.addEventListener('visibilitychange',()=>{ document.hidden?ctx.suspend():ctx.resume(); });
      intro(); }
  },
  update(dt,cam){
    if(!snow) return;
    const c=[cam.x,cam.y,cam.z], v=[5.5,-1.6,1.8];
    for(let i=0;i<pos.length;i++){
      const a=i%3, min=c[a]-BOX/2;
      pos[i]=min+((((pos[i]+v[a]*dt-min)%BOX)+BOX)%BOX);
    }
    snow.geometry.attributes.position.needsUpdate=true;
  }
};
})();
