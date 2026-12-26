// الواقعية: وزن السلاح، ارتداد متسلسل، ميلان الجسم، التعب وحبس النفس
(function(){
const clamp=(v,m)=>Math.max(-m,Math.min(m,v));
const spring=(s,target,K,z,dt)=>{ s.v+=((target-s.x)*K-s.v*2*z*Math.sqrt(K))*dt; s.x+=s.v*dt; return s.x; };
const S=()=>({x:0,v:0});
const x=S(),y=S(),z=S(),wrist=S(),arm=S(), pending=[];
let lvx=0,lvz=0,af=0,ar=0,t=0,tired=0,hold=0,drift=0;
let level=1; try{ const n=parseFloat(localStorage.getItem('flask-real')); if(n>=0) level=n; }catch(e){}
const H=window.Human={
  update(P,CFG,dt){
    if(!(dt>0)) return; t+=dt;
    const mass=window.Shotgun&&Shotgun.active?3.2:window.VSS&&VSS.active?2.6:1.1, s=Math.sin(P.yaw), c=Math.cos(P.yaw), dvx=(P.vx-lvx)/dt, dvz=(P.vz-lvz)/dt, k=1-Math.exp(-10*dt);
    lvx=P.vx; lvz=P.vz;
    af+=(clamp(-dvx*s-dvz*c,25)-af)*k; ar+=(clamp(dvx*c-dvz*s,25)-ar)*k;
    const g=.003*Math.sqrt(mass)*level, K=110/mass;
    spring(x,clamp(-ar*g,.05),K,.5,dt); spring(y,clamp(-(P.vy||0)*.01*level,.05),K,.45,dt); spring(z,clamp(af*g,.05),K,.5,dt);
    P.leanF=clamp(af*.01*level,.16); P.leanS=clamp(ar*.01*level,.11);
    // التعب يزيد بالركض ويزول ببطء
    tired=Math.max(0,Math.min(1,tired+(P.speedNow>3.4?dt/9:-dt/14)));
    if(hold>0){ hold-=dt; if(hold<=0) tired=Math.min(1,tired+.4); }
    spring(wrist,0,420/mass,.55,dt); spring(arm,0,130/mass,.6,dt); drift*=Math.exp(-1.2*dt);
    for(let i=pending.length-1;i>=0;i--){ const p=pending[i]; p.t-=dt; if(p.t<=0){ pending.splice(i,1); p.fn(); } }
  },
  // الرسغ أولا، ثم الذراع والكتف، ثم الكاميرا
  shot(power,up,side,shake){
    wrist.v+=5*power; drift=clamp(drift+(Math.random()-.5)*.012*power*level,.02);
    pending.push({t:.035,fn:()=>{arm.v+=.9*power;}},{t:.07,fn:()=>{ if(window.GAME) GAME.recoil(up,side,shake); }});
  },
  apply(root,a){
    root.position.x+=x.x*a; root.position.y+=y.x*a+arm.x*.12; root.position.z+=z.x*a+arm.x*.5;
    root.rotation.x+=wrist.x*.9+arm.x*.6-y.x*a; root.rotation.z+=x.x*a*1.5; root.rotation.y+=drift*a;
  },
  // ارتعاش التصويب مع التنفس (يحرك نقطة التصويب فعلا)
  cam(camera){
    const aim=window.Weapon?Weapon.aimBlend:0; if(hold>0) return;
    const amp=(.0025+.018*tired)*aim*level, f=1.6+2.6*tired;
    camera.rotation.x+=Math.sin(t*f)*amp; camera.rotation.y+=Math.sin(t*f*.5+1)*amp*.7;
  }
};
const button=(left,fn)=>{ const b=document.createElement('button');
  b.style.cssText='position:fixed;top:8px;left:'+left+';z-index:50;display:none;background:#222;color:#fff;border:1px solid #777;border-radius:6px;padding:6px 10px;font-size:14px;touch-action:none;';
  ['touchstart','touchend','mousedown','click'].forEach(n=>b.addEventListener(n,e=>e.stopPropagation()));
  b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn();}); document.body.appendChild(b); return b; };
const real=button('calc(50% + 70px)',()=>{ level=level>=1.5?0:level+.5; try{localStorage.setItem('flask-real',level);}catch(e){} });
const breath=button('calc(50% - 190px)',()=>{ if(tired<.85) hold=hold>0?0:5; });
addEventListener('keydown',e=>{ if(!e.repeat&&e.code==='KeyB'&&tired<.85) hold=hold>0?0:5; });
setInterval(()=>{ const on=window.GAME&&GAME.active?'':'none'; real.style.display=breath.style.display=on;
  real.textContent='الواقعية '+level*100+'%'; breath.textContent=hold>0?'محبوس '+Math.ceil(hold):'حبس النفس'; },250);
})();
