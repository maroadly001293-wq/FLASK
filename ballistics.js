// مقذوفات حقيقية + آثار الرصاص والسكين
(function(){
const SPEED=253, G=9.81, LIFE=1.5;      // سرعة طلقة ‎.45 ACP
const bullets=[], marks=[];
const V=()=>new THREE.Vector3(), Z=new THREE.Vector3(0,0,1);
let spikeMat, scene, camera, holeMat, cutMat, plane, streak, streakMat;
function tex(draw){ const c=document.createElement('canvas'); c.width=c.height=64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); }
function mat(t){ return new THREE.MeshBasicMaterial({map:t,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,color:0xbbbbbb}); }
function blob(g,r,style){ g.fillStyle=style; g.beginPath(); for(let i=0;i<14;i++){ const a=i/14*6.283, k=r*(.65+Math.random()*.6); g.lineTo(32+Math.cos(a)*k,32+Math.sin(a)*k); } g.fill(); }
function init(){
  scene=GAME.scene; camera=GAME.camera; plane=new THREE.PlaneGeometry(1,1);
  holeMat=mat(tex(g=>{ blob(g,22,'rgba(70,60,45,.45)'); blob(g,13,'rgba(30,25,18,.85)'); blob(g,7,'#000');
    g.strokeStyle='rgba(20,16,10,.7)'; for(let i=0;i<7;i++){ const a=Math.random()*6.283; g.beginPath(); g.moveTo(32,32); g.lineTo(32+Math.cos(a)*(16+Math.random()*15),32+Math.sin(a)*(16+Math.random()*15)); g.stroke(); } }));
  cutMat=mat(tex(g=>{ g.fillStyle='rgba(235,225,190,.7)'; g.beginPath(); g.moveTo(2,34); g.quadraticCurveTo(32,24,62,30); g.quadraticCurveTo(32,42,2,34); g.fill();
    g.strokeStyle='#15110a'; g.lineWidth=3; g.beginPath(); g.moveTo(3,34); g.quadraticCurveTo(32,30,61,30); g.stroke(); }));
  streak=new THREE.BoxGeometry(.008,.008,1); streakMat=new THREE.MeshBasicMaterial({color:0xffd58a});
}
function mark(hit,material,w,h,angle){
  const m=new THREE.Mesh(plane,material);
  m.position.copy(hit.point).addScaledVector(hit.normal,.004);
  m.quaternion.setFromUnitVectors(Z,hit.normal); m.rotateZ(angle); m.scale.set(w,h,1);
  scene.add(m); marks.push(m); if(marks.length>100) scene.remove(marks.shift());
}
window.Ballistics={
  marks, bullets,
  shoot(speed=SPEED,spread=0,fx){
    if(!scene) init();
    camera.updateMatrixWorld(true);
    const pos=camera.getWorldPosition(V()), dir=camera.getWorldDirection(V());
    dir.x+=(Math.random()-.5)*spread; dir.y+=(Math.random()-.5)*spread; dir.z+=(Math.random()-.5)*spread; dir.normalize();
    const from=camera.localToWorld(new THREE.Vector3(.07,-.07,-.45));   // قرب الفوهة (للرسم فقط)
    const m=new THREE.Mesh(streak,streakMat); m.visible=false; scene.add(m);
    bullets.push({pos, vel:dir.multiplyScalar(speed), offset:from.sub(pos), m, age:0, fx});
  },
  // ضربة السكين: مدى 0.9 متر من الكاميرا
  slash(){
    if(!scene) init();
    camera.updateMatrixWorld(true);
    const o=camera.getWorldPosition(V()), d=camera.getWorldDirection(V()), hit=World.raycast(o,d,.9);
    if(!hit) return false;
    mark(hit,cutMat,.24,.07,1.0+Math.random()*.4);
    return true;
  },
  update(dt){
    for(let i=bullets.length-1;i>=0;i--){
      const b=bullets[i]; b.age+=dt; b.vel.y-=G*dt;
      const len=b.vel.length()*dt, dir=b.vel.clone().normalize(), hit=len>0?World.raycast(b.pos,dir,len):null;
      if(hit&&b.fx==='spike'){ if(!spikeMat){ spikeMat=cutMat.clone(); spikeMat.color.set(0x44ff66); }
        for(let n=0;n<3;n++) mark(hit,spikeMat,.2,.04,n*1.047); }
      else if(hit){ const s=(b.fx==='slug'?.17:.075)+Math.random()*.035; mark(hit,holeMat,s,s*(.7+Math.random()*.4),Math.random()*6.283); }
      else b.pos.addScaledVector(b.vel,dt);
      if(hit||b.age>LIFE){ scene.remove(b.m); bullets.splice(i,1); continue; }
      const fade=Math.max(0,1-b.age*8);
      b.m.visible=true; b.m.position.copy(b.pos).addScaledVector(b.offset,fade).addScaledVector(dir,-.6);
      b.m.scale.z=1.2; b.m.quaternion.setFromUnitVectors(Z,dir);
    }
  }
};
})();
