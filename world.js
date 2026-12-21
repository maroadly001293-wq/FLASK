// FLASK — Backrooms world: floor at y=0, triangle collision, raycast, random spawn.
(function(){
const R=.30, STEP=.25, HEAD=1.7, C=1;
let tris=null, grid=new Map(), stamp=null, rayId=0, spawns=[];
const key=(i,k)=>(i+2048)*4096+(k+2048);
const cell=(x,z)=>grid.get(key(Math.floor(x/C),Math.floor(z/C)));

// يقرأ مثلثات الخريطة، يرفعها/ينزلها لتصبح الأرضية الرئيسية عند 0، ويفهرسها
function index(map){
  map.updateMatrixWorld(true);
  const out=[], v=new THREE.Vector3();
  map.traverse(o=>{
    if(!o.isMesh||!o.geometry) return;
    const p=o.geometry.attributes.position, ix=o.geometry.index, n=ix?ix.count:p.count;
    for(let i=0;i<n;i++){ v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld); out.push(v.x,v.y,v.z); }
  });
  tris=new Float64Array(out);
  const hist=new Map(), a=new THREE.Vector3(), b=new THREE.Vector3();
  for(let i=0;i<tris.length;i+=9){
    a.set(tris[i+3]-tris[i],tris[i+4]-tris[i+1],tris[i+5]-tris[i+2]);
    b.set(tris[i+6]-tris[i],tris[i+7]-tris[i+1],tris[i+8]-tris[i+2]);
    a.cross(b); const l=a.length(); if(l<1e-9||Math.abs(a.y)/l<.95) continue;
    const h=Math.round(tris[i+1]*50)/50; hist.set(h,(hist.get(h)||0)+l/2);
  }
  let floor=0,best=0; hist.forEach((area,h)=>{ if(area>best){best=area;floor=h;} });
  map.position.y-=floor; map.updateMatrixWorld(true);
  grid=new Map();
  for(let i=0,t=0;i<tris.length;i+=9,t++){
    tris[i+1]-=floor; tris[i+4]-=floor; tris[i+7]-=floor;
    const x0=Math.floor(Math.min(tris[i],tris[i+3],tris[i+6])/C), x1=Math.floor(Math.max(tris[i],tris[i+3],tris[i+6])/C);
    const z0=Math.floor(Math.min(tris[i+2],tris[i+5],tris[i+8])/C), z1=Math.floor(Math.max(tris[i+2],tris[i+5],tris[i+8])/C);
    for(let x=x0;x<=x1;x++) for(let z=z0;z<=z1;z++){ const k=key(x,z); let l=grid.get(k); if(!l) grid.set(k,l=[]); l.push(t); }
  }
  stamp=new Int32Array(tris.length/9);
}

// تقاطع شعاع مع مثلث (Möller–Trumbore)
function hitTri(t,o,d,max){
  const i=t*9, ax=tris[i],ay=tris[i+1],az=tris[i+2];
  const e1x=tris[i+3]-ax,e1y=tris[i+4]-ay,e1z=tris[i+5]-az, e2x=tris[i+6]-ax,e2y=tris[i+7]-ay,e2z=tris[i+8]-az;
  const px=d.y*e2z-d.z*e2y, py=d.z*e2x-d.x*e2z, pz=d.x*e2y-d.y*e2x, det=e1x*px+e1y*py+e1z*pz;
  if(Math.abs(det)<1e-10) return max;
  const sx=o.x-ax,sy=o.y-ay,sz=o.z-az, u=(sx*px+sy*py+sz*pz)/det; if(u<0||u>1) return max;
  const qx=sy*e1z-sz*e1y, qy=sz*e1x-sx*e1z, qz=sx*e1y-sy*e1x, v=(d.x*qx+d.y*qy+d.z*qz)/det; if(v<0||u+v>1) return max;
  const s=(e2x*qx+e2y*qy+e2z*qz)/det; return s>1e-4&&s<max?s:max;
}
function raycast(o,d,max){
  if(!tris) return null;
  rayId++; let best=max, tri=-1;
  const n=Math.max(1,Math.ceil(max/(C*.5)));
  for(let s=0;s<=n;s++){
    const at=max*s/n; if(at-C>best) break;
    const x=Math.floor((o.x+d.x*at)/C), z=Math.floor((o.z+d.z*at)/C);
    for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++){
      const l=grid.get(key(x+dx,z+dz)); if(!l) continue;
      for(const t of l){ if(stamp[t]===rayId) continue; stamp[t]=rayId; const h=hitTri(t,o,d,best); if(h<best){best=h;tri=t;} }
    }
  }
  if(tri<0) return null;
  const i=tri*9, a=new THREE.Vector3(tris[i],tris[i+1],tris[i+2]);
  const nrm=new THREE.Vector3(tris[i+3],tris[i+4],tris[i+5]).sub(a).cross(new THREE.Vector3(tris[i+6],tris[i+7],tris[i+8]).sub(a)).normalize();
  if(nrm.dot(d)>0) nrm.negate();
  return {distance:best, point:new THREE.Vector3().copy(d).multiplyScalar(best).add(o), normal:nrm};
}

// دفع الكبسولة خارج حواف كل سطح قائم قريب (ينزلق على الجدار ولا يعلق)
function push(p,r){
  for(let pass=0;pass<3;pass++){
    let moved=false;
    for(let cx=-1;cx<=1;cx++) for(let cz=-1;cz<=1;cz++){
      const l=cell(p.x+cx*r,p.z+cz*r); if(!l) continue;
      for(const t of l){
        const i=t*9, y0=Math.min(tris[i+1],tris[i+4],tris[i+7]), y1=Math.max(tris[i+1],tris[i+4],tris[i+7]);
        if(y1<STEP||y0>HEAD||y1-y0<.02) continue;
        for(let e=0;e<3;e++){
          const a=i+e*3, b=i+(e+1)%3*3, ex=tris[b]-tris[a], ez=tris[b+2]-tris[a+2], len=ex*ex+ez*ez;
          const u=len>1e-12?Math.max(0,Math.min(1,((p.x-tris[a])*ex+(p.z-tris[a+2])*ez)/len)):0;
          const dx=p.x-tris[a]-ex*u, dz=p.z-tris[a+2]-ez*u, d=Math.hypot(dx,dz);
          if(d<r-1e-4&&d>1e-6){ p.x+=dx/d*(r-d); p.z+=dz/d*(r-d); moved=true; }
        }
      }
    }
    if(!moved) break;
  }
}
function free(x,z){ const p={x,z}; push(p,.45); return Math.hypot(p.x-x,p.z-z)<1e-3; }

// أكبر مساحة متصلة قابلة للمشي، داخل المبنى فقط
function findSpawns(box){
  const S=.5, pts=new Map(), down=new THREE.Vector3(0,-1,0), up=new THREE.Vector3(0,1,0), o=new THREE.Vector3();
  for(let i=0;box.min.x+i*S<box.max.x;i++) for(let k=0;box.min.z+k*S<box.max.z;k++){
    const x=box.min.x+i*S, z=box.min.z+k*S; o.set(x,1,z);
    const f=raycast(o,down,1.3); if(!f||Math.abs(f.point.y)>.15) continue;
    if(!raycast(o,up,5)||!free(x,z)) continue;
    pts.set(i+','+k,{x,z,i,k});
  }
  let best=[];
  const seen=new Set();
  pts.forEach((s,id)=>{
    if(seen.has(id)) return;
    seen.add(id); const q=[s];
    for(let h=0;h<q.length;h++){
      const c=q[h];
      for(const [di,dk] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nid=(c.i+di)+','+(c.k+dk), n=pts.get(nid); if(!n||seen.has(nid)) continue;
        o.set(c.x,.9,c.z); if(raycast(o,new THREE.Vector3(di,0,dk),S)) continue;
        seen.add(nid); q.push(n);
      }
    }
    if(q.length>best.length) best=q;
  });
  return best;
}

window.World={
  ready:false, map:null, bounds:null, raycast,
  // موضع عشوائي جديد كل مرة، واللاعب ينظر نحو أوسع اتجاه
  spawn(){
    const s=spawns.length?spawns[Math.random()*spawns.length|0]:{x:0,z:0};
    let yaw=0,far=-1; const o=new THREE.Vector3(s.x,1.4,s.z);
    for(let i=0;i<12;i++){ const a=i*Math.PI/6, h=raycast(o,new THREE.Vector3(-Math.sin(a),0,-Math.cos(a)),20), d=h?h.distance:20; if(d>far){far=d;yaw=a;} }
    return {x:s.x,z:s.z,yaw};
  },
  move(p,dx,dz){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.05));
    for(let i=0;i<n;i++){ p.x+=dx/n; p.z+=dz/n; push(p,R); }
  },
  build(scene){
    if(this._loading) return;
    this._loading=true;
    if(window.S) S('تحميل الخريطة…');
    new THREE.GLTFLoader().load('models/backrooms.glb?v=1',gltf=>{
      const map=gltf.scene;
      index(map);
      const box=new THREE.Box3().setFromObject(map);
      spawns=findSpawns(box);
      scene.add(map);
      this.map=map; this.bounds=box; this.ready=true;
      if(typeof this.onReady==='function') this.onReady(this.spawn(),box);
      if(window.S) S('Backrooms ✓  |  '+spawns.length+' spawn points');
    },undefined,err=>{
      this._loading=false;
      if(window.S) S('تعذر تحميل Backrooms: '+(err&&err.message||err),true);
      console.error('Backrooms load failed',err);
    });
  }
};
})();
