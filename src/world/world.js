// FLASK — multi-level Backrooms world, capsule collision and floor-following.
(function(){
const R=.30, STEP_UP=.30, HEAD=1.70, CELL=1, WALK_NY=.65, G=9.81, MAX_FALL=18;
let tris=null, grid=new Map(), stamp=null, rayId=0, spawns=[], floorLevels=[];
const key=(i,k)=>(i+2048)*4096+(k+2048);
const cell=(x,z)=>grid.get(key(Math.floor(x/CELL),Math.floor(z/CELL)));

function index(map){
  map.updateMatrixWorld(true);
  const out=[], v=new THREE.Vector3();
  map.traverse(o=>{
    if(!o.isMesh||!o.geometry||!o.geometry.attributes.position) return;
    const p=o.geometry.attributes.position, ix=o.geometry.index, n=ix?ix.count:p.count;
    for(let i=0;i<n;i++){ v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(o.matrixWorld); out.push(v.x,v.y,v.z); }
  });
  tris=new Float64Array(out);
  const hist=new Map(), a=new THREE.Vector3(), b=new THREE.Vector3();
  for(let i=0;i<tris.length;i+=9){
    a.set(tris[i+3]-tris[i],tris[i+4]-tris[i+1],tris[i+5]-tris[i+2]);
    b.set(tris[i+6]-tris[i],tris[i+7]-tris[i+1],tris[i+8]-tris[i+2]);
    a.cross(b); const l=a.length(); if(l<1e-9||Math.abs(a.y)/l<.97) continue;
    const h=Math.round(tris[i+1]*50)/50; hist.set(h,(hist.get(h)||0)+l/2);
  }
  let base=0,best=0; hist.forEach((area,h)=>{ if(area>best){best=area;base=h;} });
  map.position.y-=base; map.updateMatrixWorld(true);
  for(let i=1;i<tris.length;i+=3) tris[i]-=base;
  const maxArea=Math.max(1,best);
  floorLevels=[...hist.entries()].filter(([h,area])=>area>=maxArea*.018).map(([h])=>+(h-base).toFixed(2));
  if(!floorLevels.some(h=>Math.abs(h)<.06)) floorLevels.push(0);
  floorLevels=[...new Set(floorLevels)].sort((a,b)=>a-b);

  grid=new Map();
  for(let i=0,t=0;i<tris.length;i+=9,t++){
    const x0=Math.floor(Math.min(tris[i],tris[i+3],tris[i+6])/CELL), x1=Math.floor(Math.max(tris[i],tris[i+3],tris[i+6])/CELL);
    const z0=Math.floor(Math.min(tris[i+2],tris[i+5],tris[i+8])/CELL), z1=Math.floor(Math.max(tris[i+2],tris[i+5],tris[i+8])/CELL);
    for(let x=x0;x<=x1;x++) for(let z=z0;z<=z1;z++){ const k=key(x,z); let l=grid.get(k); if(!l) grid.set(k,l=[]); l.push(t); }
  }
  stamp=new Int32Array(tris.length/9);
}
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
  rayId++; if(rayId>2000000000){stamp.fill(0);rayId=1;}
  let best=max, tri=-1;
  const n=Math.max(1,Math.ceil(max/(CELL*.5)));
  for(let s=0;s<=n;s++){
    const at=max*s/n; if(at-CELL>best) break;
    const x=Math.floor((o.x+d.x*at)/CELL), z=Math.floor((o.z+d.z*at)/CELL);
    for(let dx=-1;dx<=1;dx++) for(let dz=-1;dz<=1;dz++){
      const l=grid.get(key(x+dx,z+dz)); if(!l) continue;
      for(const t of l){ if(stamp[t]===rayId) continue; stamp[t]=rayId; const h=hitTri(t,o,d,best); if(h<best){best=h;tri=t;} }
    }
  }
  if(tri<0) return null;
  const i=tri*9, a=new THREE.Vector3(tris[i],tris[i+1],tris[i+2]);
  const nrm=new THREE.Vector3(tris[i+3],tris[i+4],tris[i+5]).sub(a).cross(new THREE.Vector3(tris[i+6],tris[i+7],tris[i+8]).sub(a)).normalize();
  if(nrm.dot(d)>0) nrm.negate();
  return {distance:best,point:new THREE.Vector3().copy(d).multiplyScalar(best).add(o),normal:nrm};
}
// يقصّ المثلث على ارتفاع جسم اللاعب فقط، حتى لا يصطدم بأجزاء أعلى أو أسفل منه
function clipY(poly,limit,sign){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],da=(a[1]-limit)*sign,db=(b[1]-limit)*sign;
    if(da>=0) out.push(a);
    if(da*db<0){const u=da/(da-db);out.push([a[0]+(b[0]-a[0])*u,limit,a[2]+(b[2]-a[2])*u]);}
  }
  return out;
}
function walkable(i){
  const ax=tris[i+3]-tris[i],ay=tris[i+4]-tris[i+1],az=tris[i+5]-tris[i+2],bx=tris[i+6]-tris[i],by=tris[i+7]-tris[i+1],bz=tris[i+8]-tris[i+2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,l=Math.hypot(nx,ny,nz);
  return l<1e-12||Math.abs(ny)/l>=WALK_NY;
}
function push(p,r){
  const feet=Number.isFinite(p.y)?p.y:0, low=feet+STEP_UP, high=feet+(p.h||HEAD);
  for(let pass=0;pass<4;pass++){
    let moved=false;
    const done=new Set();
    for(let cx=-1;cx<=1;cx++) for(let cz=-1;cz<=1;cz++){
      const l=cell(p.x+cx*r,p.z+cz*r); if(!l) continue;
      for(const t of l){
        if(done.has(t)) continue; done.add(t);
        const i=t*9, y0=Math.min(tris[i+1],tris[i+4],tris[i+7]), y1=Math.max(tris[i+1],tris[i+4],tris[i+7]);
        if(y1<=low||y0>=high||walkable(i)) continue;   // الأرضيات والمنحدرات ليست جدرانًا
        let poly=[[tris[i],tris[i+1],tris[i+2]],[tris[i+3],tris[i+4],tris[i+5]],[tris[i+6],tris[i+7],tris[i+8]]];
        poly=clipY(clipY(poly,low,1),high,-1);
        for(let e=0;e<poly.length;e++){
          const a=poly[e],b=poly[(e+1)%poly.length],ex=b[0]-a[0],ez=b[2]-a[2],len=ex*ex+ez*ez;
          const u=len>1e-12?Math.max(0,Math.min(1,((p.x-a[0])*ex+(p.z-a[2])*ez)/len)):0;
          const dx=p.x-a[0]-ex*u,dz=p.z-a[2]-ez*u,d=Math.hypot(dx,dz);
          if(d<r-1e-4&&d>1e-6){p.x+=dx/d*(r-d);p.z+=dz/d*(r-d);moved=true;}
        }
      }
    }
    if(!moved) break;
  }
}
function floorAt(x,z,referenceY){
  const o=new THREE.Vector3(x,referenceY+STEP_UP+.02,z), down=new THREE.Vector3(0,-1,0);
  const h=raycast(o,down,STEP_UP+.62);
  if(!h||h.normal.y<WALK_NY) return null;
  return h.point.y;
}
function headroom(x,z,y){
  const h=raycast(new THREE.Vector3(x,y+STEP_UP,z),new THREE.Vector3(0,1,0),2);
  return h?h.distance+STEP_UP:Infinity;
}
function free(x,z,y){
  const p={x,z,y}; push(p,R+.035);
  return Math.hypot(p.x-x,p.z-z)<.025;
}
function findSpawns(box){
  const S=.40, down=new THREE.Vector3(0,-1,0), up=new THREE.Vector3(0,1,0), o=new THREE.Vector3(), all=[];
  for(const level of floorLevels){
    if(level>.5) continue;   // ضمان: لا ظهور أبدًا أعلى من الطابق الرئيسي
    const pts=new Map();
    const nx=Math.ceil((box.max.x-box.min.x)/S), nz=Math.ceil((box.max.z-box.min.z)/S);
    for(let i=0;i<=nx;i++) for(let k=0;k<=nz;k++){
      const x=box.min.x+i*S,z=box.min.z+k*S,y=floorAt(x,z,level);
      if(y===null||Math.abs(y-level)>.22||!free(x,z,y)) continue;
      o.set(x,y+.10,z); const ceiling=raycast(o,up,HEAD+.12);
      if(!ceiling){ if(!raycast(o,up,14)) continue; }   // بدون سقف = فوق السطح، ممنوع
      else if(ceiling.distance<HEAD-.08) continue;
      pts.set(i+','+k,{x,z,y,i,k});
    }
    const seen=new Set();
    pts.forEach((s,id)=>{
      if(seen.has(id)) return;
      seen.add(id); const q=[s];
      for(let h=0;h<q.length;h++){
        const c=q[h];
        for(const [di,dk] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const nid=(c.i+di)+','+(c.k+dk),n=pts.get(nid); if(!n||seen.has(nid)) continue;
          o.set(c.x,c.y+.9,c.z);
          if(raycast(o,new THREE.Vector3(di,0,dk),S+.04)) continue;
          seen.add(nid); q.push(n);
        }
      }
      if(q.length>=8){
        const stride=6;   // كثافة واحدة لكل الطوابق حتى يكون مكان الظهور عادلًا
        for(let i=0;i<q.length;i+=stride) all.push(q[i]);
      }
    });
  }
  return all;
}
window.World={
  ready:false,map:null,bounds:null,raycast,
  spawn(){
    const s=spawns.length?spawns[Math.random()*spawns.length|0]:{x:0,y:0,z:0};
    let yaw=0,far=-1;const o=new THREE.Vector3(s.x,s.y+1.4,s.z);
    for(let i=0;i<12;i++){const a=i*Math.PI/6,h=raycast(o,new THREE.Vector3(-Math.sin(a),0,-Math.cos(a)),20),d=h?h.distance:20;if(d>far){far=d;yaw=a;}}
    return {x:s.x,y:s.y||0,z:s.z,yaw};
  },
  move(p,dx,dz){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.035)),sx=dx/n,sz=dz/n;
    for(let i=0;i<n;i++){
      const ox=p.x,oz=p.z,oy=p.y||0, grounded=!p.air&&!(p.vy<-1);
      p.x+=sx;p.z+=sz;push(p,R);
      if(grounded){
        const fy=floorAt(p.x,p.z,oy);
        if(fy!==null){
          if(fy>oy+.001&&headroom(p.x,p.z,fy)<Math.min(1.2,(p.h||HEAD)-.1)&&headroom(ox,oz,oy)>=Math.min(1.2,(p.h||HEAD)-.1)){p.x=ox;p.z=oz;break;}
          p.y=fy;p.vy=0;
        }
      }
      if(!Number.isFinite(p.x)||!Number.isFinite(p.z)){p.x=ox;p.z=oz;p.y=oy;break;}
    }
  },
  updateVertical(p,dt){
    if(!Number.isFinite(p.y)) p.y=0;
    if(!Number.isFinite(p.vy)) p.vy=0;
    const prev=p.y;
    p.vy=Math.max(-MAX_FALL,p.vy-G*dt);p.y+=p.vy*dt;
    if(p.vy<-1) p.air=true;
    if(p.vy>0){   // صعود القفزة: الرأس يصطدم بالسقف
      const h2=p.h||HEAD, up=raycast(new THREE.Vector3(p.x,prev+h2-.1,p.z),new THREE.Vector3(0,1,0),p.y-prev+.15);
      if(up){p.y=prev;p.vy=0;}
      return;
    }
    // نفحص المسافة كلها من الموضع السابق حتى الجديد كي لا نخترق الأرض عند السقوط
    const o=new THREE.Vector3(p.x,prev+.12,p.z),h=raycast(o,new THREE.Vector3(0,-1,0),prev-p.y+.14);
    if(h&&h.normal.y>=WALK_NY&&p.vy<=0){if(p.air)p.land=-p.vy;p.air=false;p.y=h.point.y;p.vy=0;}
    if(this.bounds&&p.y<this.bounds.min.y-4){
      const s=this.spawn();p.x=s.x;p.y=s.y;p.z=s.z;p.vx=p.vz=p.vy=0;
    }
  },
  canStand(p){return headroom(p.x,p.z,p.y||0)>=HEAD;},
  build(scene){
    if(this._loading||this.ready)return;
    this._loading=true;if(window.S)S('تحميل الخريطة…');
    new THREE.GLTFLoader().load('assets/models/backrooms.glb?v=20261222-physics2',gltf=>{
      try{
        const map=gltf.scene;index(map);
        const box=new THREE.Box3().setFromObject(map);spawns=findSpawns(box);
        scene.add(map);this.map=map;this.bounds=box;this.ready=true;
        if(typeof this.onReady==='function')this.onReady(this.spawn(),box);
        if(window.S)S('Backrooms ✓ | '+spawns.length+' spawn points | '+floorLevels.length+' floor levels');
      }catch(err){this._loading=false;if(window.S)S('تعذر تجهيز الخريطة: '+(err.message||err),true);console.error(err);}
    },undefined,err=>{this._loading=false;if(window.S)S('تعذر تحميل Backrooms: '+(err&&err.message||err),true);console.error('Backrooms load failed',err);});
  }
};
})();