// خريطة صغيرة للتجربة + نظام التصادم. كل صندوق: [x, z, العرض, العمق, الارتفاع]
(function(){
const BOXES=[
  // الجدران الخارجية (مساحة 24×24)
  [0,-12,24.4,.4,3.2],[0,12,24.4,.4,3.2],[-12,0,.4,24.4,3.2],[12,0,.4,24.4,3.2],
  // غرفة بباب
  [-8.5,-4,7,.3,3],[-2.5,-4,2,.3,3],[-1.5,-8,.3,8,3],
  // ممر
  [4,-5,.3,8,3],[7,-1,6,.3,3],
  // صناديق
  [-6,4,1.2,1.2,1.2],[-4.7,4.3,1,1,.8],[5,6,1.6,1.6,1.6],[8,3,1,1,1],[1,7,3,.6,1.1]
];
const R=.38;   // نصف قطر اللاعب
function push(p){
  for(const [x,z,w,d] of BOXES){
    const cx=Math.max(x-w/2,Math.min(p.x,x+w/2)), cz=Math.max(z-d/2,Math.min(p.z,z+d/2));
    const dx=p.x-cx, dz=p.z-cz, l=Math.hypot(dx,dz);
    if(l>=R) continue;
    if(l>1e-6){ p.x=cx+dx/l*R; p.z=cz+dz/l*R; }
    else { // المركز داخل الصندوق: اخرج من أقرب وجه
      const ox=w/2-Math.abs(p.x-x), oz=d/2-Math.abs(p.z-z);
      if(ox<oz) p.x=x+(p.x<x?-1:1)*(w/2+R); else p.z=z+(p.z<z?-1:1)*(d/2+R);
    }
  }
}
window.World={
  boxes:BOXES,
  // خطوات صغيرة حتى لا يخترق الجدار، والدفع للخارج يجعله ينزلق على الحائط
  move(p,dx,dz){ const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.1)); for(let i=0;i<n;i++){ p.x+=dx/n; p.z+=dz/n; push(p); push(p); } },
  build(scene,floorTex){
    floorTex.repeat.set(12,12);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(24,24),new THREE.MeshStandardMaterial({map:floorTex,roughness:.95}));
    floor.rotation.x=-Math.PI/2; floor.receiveShadow=true; scene.add(floor);
    const wall=new THREE.MeshStandardMaterial({color:0x555b63,roughness:.92}), crate=new THREE.MeshStandardMaterial({color:0x6b5a43,roughness:.9});
    BOXES.forEach(([x,z,w,d,h])=>{ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),h<2?crate:wall);
      m.position.set(x,h/2,z); m.castShadow=m.receiveShadow=true; scene.add(m); });
  }
};
})();
