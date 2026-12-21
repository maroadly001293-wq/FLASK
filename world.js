// FLASK — Backrooms GLB world + static collision bounds.
(function(){
const R=.36, colliders=[];
let map=null, ready=false, bounds=null;
const _box=new THREE.Box3(), _size=new THREE.Vector3(), _center=new THREE.Vector3();
function blocked(x,z){
  for(const b of colliders){
    if(b.max.y<.05 || b.min.y>1.85) continue;
    const cx=Math.max(b.min.x,Math.min(x,b.max.x));
    const cz=Math.max(b.min.z,Math.min(z,b.max.z));
    const dx=x-cx, dz=z-cz;
    if(dx*dx+dz*dz<R*R) return true;
  }
  return false;
}
function findSpawn(){
  const c=bounds.getCenter(new THREE.Vector3());
  if(!blocked(c.x,c.z)) return {x:c.x,z:c.z};
  for(let ring=1;ring<80;ring++){
    const step=.5, d=ring*step, n=ring*8;
    for(let i=0;i<n;i++){
      const a=i/n*Math.PI*2, x=c.x+Math.cos(a)*d, z=c.z+Math.sin(a)*d;
      if(x<bounds.min.x+R||x>bounds.max.x-R||z<bounds.min.z+R||z>bounds.max.z-R) continue;
      if(!blocked(x,z)) return {x,z};
    }
  }
  return {x:c.x,z:c.z};
}
function push(p){
  for(const b of colliders){
    if(b.max.y<.05 || b.min.y>1.85) continue;
    const cx=Math.max(b.min.x,Math.min(p.x,b.max.x));
    const cz=Math.max(b.min.z,Math.min(p.z,b.max.z));
    const dx=p.x-cx,dz=p.z-cz,l=Math.hypot(dx,dz);
    if(l>=R) continue;
    if(l>1e-6){p.x=cx+dx/l*R;p.z=cz+dz/l*R;}
    else{
      const ox=Math.min(p.x-b.min.x,b.max.x-p.x), oz=Math.min(p.z-b.min.z,b.max.z-p.z);
      if(ox<oz) p.x=(Math.abs(p.x-b.min.x)<Math.abs(b.max.x-p.x)?b.min.x-R:b.max.x+R);
      else p.z=(Math.abs(p.z-b.min.z)<Math.abs(b.max.z-p.z)?b.min.z-R:b.max.z+R);
    }
  }
}
window.World={
  ready:false, map:null, bounds:null, colliders,
  move(p,dx,dz){
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
    for(let i=0;i<n;i++){p.x+=dx/n;push(p);p.z+=dz/n;push(p);}
  },
  build(scene){
    if(this._loading) return;
    this._loading=true;
    if(window.S) S('تحميل الخريطة…');
    new THREE.GLTFLoader().load('models/backrooms.glb?v=1',gltf=>{
      map=gltf.scene;
      map.updateMatrixWorld(true);
      bounds=new THREE.Box3().setFromObject(map);
      if(bounds.isEmpty()) throw new Error('ملف الخريطة فارغ');
      colliders.length=0;
      map.traverse(o=>{
        if(!o.isMesh||!o.geometry) return;
        o.frustumCulled=true;
        o.castShadow=false;
        o.receiveShadow=false;
        _box.setFromObject(o);
        if(_box.isEmpty()) return;
        _box.getSize(_size);
        // Ignore floor/ceiling sheets and very small decorative fragments.
        if(_size.y<.48 || _size.x<.035 && _size.z<.035) return;
        colliders.push(_box.clone());
      });
      scene.add(map);
      this.map=map; this.bounds=bounds.clone();
      this.ready=ready=true;
      const spawn=findSpawn();
      if(typeof this.onReady==='function') this.onReady(spawn,bounds);
      if(window.S) S('Backrooms ✓  |  '+colliders.length+' colliders');
    },undefined,err=>{
      this._loading=false;
      if(window.S) S('تعذر تحميل Backrooms: '+(err&&err.message||err),true);
      console.error('Backrooms load failed',err);
    });
  }
};
})();