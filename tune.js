// وضع ضبط القبضة: يعدل موضع اليدين وزاويتهما وانثناء الأصابع ويحفظ الأرقام
(function(){
const STORE='flask-grip-v1';
const F=[['x','يسار / يمين',.5,'سم'],['y','أسفل / أعلى',.5,'سم'],['z','خلف / أمام',.5,'سم'],
  ['rx','ميل الكف',5,'°'],['ry','التفاف الكف',5,'°'],['rz','دوران المعصم',5,'°'],
  ['c','انثناء الأصابع',5,'%'],['i','انثناء السبابة',5,'%']];
const fresh=()=>({x:0,y:0,z:0,rx:0,ry:0,rz:0,c:100,i:100});
let data={}, side='R', open=false;
try{ data=JSON.parse(localStorage.getItem(STORE))||{}; }catch(e){}
const get=(w,s)=>data[w+'-'+s]||(data[w+'-'+s]=fresh());
const save=()=>{ try{ localStorage.setItem(STORE,JSON.stringify(data)); }catch(e){} };
const rq=new THREE.Quaternion(), q=new THREE.Quaternion(), e=new THREE.Euler(), v=new THREE.Vector3(), d=THREE.MathUtils.degToRad;
window.Tune={
  // الإزاحات بمحاور السلاح نفسه، فتبقى ثابتة أثناء التلقيم والركض
  hold(name,root,pos,quat,pole,w,curl,s,anchor,index){
    const t=get(name,s);
    root.getWorldQuaternion(rq);
    const p=pos.clone().add(v.set(t.x,t.y,-t.z).multiplyScalar(.01).applyQuaternion(rq));
    q.setFromEuler(e.set(d(t.rx),d(t.ry),d(t.rz),'YXZ'));
    const r=rq.clone().multiply(q).multiply(rq.clone().invert()).multiply(quat);
    Player.indexK=t.i/100*(index===undefined?1:index);
    Player.holdGun(p,r,pole,w,curl*t.c/100,s,anchor);
    Player.indexK=1;
    return p;
  }
};
const el=(tag,css,text,parent)=>{ const n=document.createElement(tag); n.style.cssText=css; if(text) n.textContent=text; if(parent) parent.appendChild(n); return n; };
const BTN='background:#222;color:#fff;border:1px solid #777;border-radius:6px;padding:6px 10px;font-size:15px;touch-action:manipulation;';
const toggle=el('button',BTN+'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:50;display:none;','ضبط القبضة',document.body);
const panel=el('div','position:fixed;left:8px;top:52px;z-index:50;display:none;max-height:80vh;overflow:auto;width:270px;background:rgba(0,0,0,.75);color:#fff;padding:8px;border-radius:10px;font:14px sans-serif;',null,document.body);
panel.dir='rtl';
// حتى لا تتحول لمسات اللوحة إلى حركة أو إطلاق نار
['touchstart','touchmove','touchend','pointerdown','pointerup','mousedown','mouseup','click'].forEach(n=>[panel,toggle].forEach(o=>o.addEventListener(n,ev=>ev.stopPropagation())));
const weapon=()=>window.Shotgun&&Shotgun.active?'870':window.VSS&&VSS.active?'VSS':'M1911';
const title=el('div','font-weight:bold;margin-bottom:4px;','',panel);
const hand=el('button',BTN+'width:100%;margin-bottom:6px;','',panel);
const values=F.map(([k,label,step,unit])=>{
  const row=el('div','display:flex;align-items:center;gap:4px;margin:3px 0;',null,panel);
  el('span','flex:1;',label,row);
  const minus=el('button',BTN,'−',row), out=el('b','width:62px;text-align:center;direction:ltr;','',row), plus=el('button',BTN,'+',row);
  const change=n=>{ const t=get(weapon(),side); t[k]=Math.round((t[k]+n*step)*10)/10; save(); draw(); };
  minus.onclick=()=>change(-1); plus.onclick=()=>change(1);
  return ()=>{ out.textContent=get(weapon(),side)[k]+unit; };
});
const reset=el('button',BTN+'margin:6px 0 0 6px;','تصفير هذه اليد',panel);
const down=el('button',BTN+'margin-top:6px;','حفظ ملف',panel);
function draw(){ title.textContent='السلاح: '+weapon(); hand.textContent=side==='R'?'اليد اليمنى (اضغط للتبديل)':'اليد اليسرى (اضغط للتبديل)'; values.forEach(f=>f()); }
toggle.onclick=()=>{ open=!open; panel.style.display=open?'block':'none'; draw(); };
hand.onclick=()=>{ side=side==='R'?'L':'R'; draw(); };
reset.onclick=()=>{ data[weapon()+'-'+side]=fresh(); save(); draw(); };
down.onclick=()=>{ const a=el('a','',null,document.body);
  a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,1)],{type:'application/json'}));
  a.download='grip.json'; a.click(); a.remove(); };
setInterval(()=>{ toggle.style.display=window.GAME&&GAME.active?'':'none'; if(open) draw(); },500);
})();
