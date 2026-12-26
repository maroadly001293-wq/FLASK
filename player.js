// ============ الشخصية (Bill) : تحميل + أنيميشن بالكود + أماكن الكاميرا ============
// النموذج: INS_S Bill (gmod/garry's mod) - Sketchfab - CC BY 4.0
// محور الشخصية (frame الشخصية): X = يسار الشخصية ، Y = فوق ، Z = أمام الشخصية. الوحدات: إنش ثم نضربها بـ 0.0254
(function(){
const IN = 0.0254;
const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));

const Player = { ready:false, group:null, bones:{}, headMeshes:[], fingers:[], anchors:{}, onReady:null, gripCurl:1.25, gripAxis:'z' };
window.Player = Player;

const BONE_RE = /Bip01_(Pelvis|Spine|Spine1|Spine2|Spine4|Neck1|Head1|L_Clavicle|R_Clavicle|L_Thigh|L_Calf|L_Foot|R_Thigh|R_Calf|R_Foot|L_UpperArm|L_Forearm|L_Hand|R_UpperArm|R_Forearm|R_Hand)_\d+$/;
const _q = new THREE.Quaternion(), _inh = new THREE.Quaternion(), _inv = new THREE.Quaternion();
const _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
const UP = new THREE.Vector3(0,1,0);
let skelRoot = null, rootParentW = new THREE.Quaternion();
const D = {};            // الدوران المطلوب لكل عظمة (x,y,z بالراديان في frame الشخصية)
let pelvisOff = new THREE.Vector3();

Player.load = function(scene, url, done){
  // Reset per-load state so a failed/retried load cannot reuse stale bones.
  Player.ready = false;
  Player.group = null;
  Player.model = null;
  Player.bones = {};
  Player.headMeshes = [];
  Player.fingers = [];
  Player.anchors = {};
  skelRoot = null;
  for(const k in D) delete D[k];
  const loader = new THREE.GLTFLoader();
  let pendingGroup = null;
  loader.load(url, gltf=>{
    try {
    const model = gltf.scene;
    if(!model) throw new Error('ملف الشخصية لا يحتوي على مشهد GLTF');
    const g = new THREE.Group();      // موضع ودوران الشخصية في العالم
    pendingGroup = g;
    const sg = new THREE.Group();     // التصغير إلى متر
    g.add(sg); sg.add(model); scene.add(g);
    g.updateMatrixWorld(true);

    const meshes = [];
    model.traverse(o=>{
      if(o.isBone){
        const m = o.name.match(BONE_RE);
        if(m){
          Player.bones[m[1]] = o;
          D[m[1]] = [0,0,0];
        }
        // right-hand finger bones (Finger0 = thumb ... Finger4 = pinky; the 2nd digit is the joint index 0/1/2)
        const fm = o.name.match(/Bip01_([LR])_Finger(\d)(\d?)_\d+$/);
        if(fm) Player.fingers.push({ bone:o, side:fm[1], finger:+fm[2], joint: fm[3]===''?0:+fm[3], restQ:o.quaternion.clone() });
      }
      if(o.isMesh || o.isSkinnedMesh){
        o.frustumCulled = false; o.castShadow = true; o.receiveShadow = false;
        meshes.push(o);
        const mats = (Array.isArray(o.material) ? o.material : [o.material]).filter(Boolean);
        mats.forEach(mt=>{
          // Keep GLTFLoader's per-texture color-space settings (base-color maps are sRGB; data maps stay linear).
          if(mt.metalness !== undefined) mt.metalness = 0;
          mt.needsUpdate = true;
        });
        if(mats.some(mt=>/Eyeball|headwear|Skin_beige/i.test(mt.name || ''))) Player.headMeshes.push(o);
      }
    });

    // الهيكل: نجد جذر العظام
    model.traverse(o=>{ if(o.isBone && !skelRoot && !(o.parent && o.parent.isBone)) skelRoot = o; });
    if(!skelRoot) throw new Error('لم يتم العثور على هيكل عظمي داخل نموذج الشخصية');
    if(!Player.bones.Head1 || !Player.bones.Spine4) {
      throw new Error('عظام الكاميرا المطلوبة غير موجودة: Head1 / Spine4');
    }
    model.updateMatrixWorld(true);
    rootParentW.copy(skelRoot.parent ? skelRoot.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion());

    // نحفظ حالة الراحة لكل العظام
    model.traverse(o=>{
      if(!o.isBone) return;
      o.userData.restQ = o.quaternion.clone();
      o.userData.restPos = o.position.clone();
      o.userData.restW = o.getWorldQuaternion(new THREE.Quaternion());
      o.userData.restWP = o.getWorldPosition(new THREE.Vector3());
      o.userData.cw = o.userData.restW.clone();
    });

    // أماكن الكاميرا: نحسبها من الموديل نفسه (إزاحة بالإنش عن العظمة في وضع الراحة)
    const box = o=>{
      if(!o || !o.geometry) return null;
      // Geometry-space bounds (same space as the bone rest positions). Do NOT use Box3.setFromObject here:
      // it adds the mesh node's world transform and moves the helmet/eyes anchors far away from the head.
      o.geometry.computeBoundingBox();
      return o.geometry.boundingBox.clone();
    };
    const find = re => meshes.find(m=>{
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).filter(Boolean);
      return mats.some(mt=>re.test(mt.name || ''));
    });
    const eL = box(find(/Eyeball_L/i)), eR = box(find(/Eyeball_R/i));
    const headBox = new THREE.Box3();
    meshes.forEach(m=>{ if(m.geometry){ m.geometry.computeBoundingBox(); headBox.union(m.geometry.boundingBox); } });
    if(headBox.isEmpty()) throw new Error('نموذج الشخصية فارغ أو لا يحتوي على هندسة مرئية');
    const fallbackEye = headBox.getCenter(new THREE.Vector3());
    const eyeC = eL && eR
      ? eL.getCenter(new THREE.Vector3()).add(eR.getCenter(new THREE.Vector3())).multiplyScalar(.5)
      : fallbackEye;
    const hw = box(find(/headwear/i)) || headBox;
    const headP = Player.bones.Head1.userData.restWP, spineP = Player.bones.Spine4.userData.restWP;
    Player.anchors = {
      eyes:   { bone:'Head1',  off: new THREE.Vector3(eyeC.x, eyeC.y, eyeC.z + 1.3).sub(headP) },
      helmet: { bone:'Head1',  off: new THREE.Vector3(hw.min.x*0.3, hw.max.y + 0.7, hw.max.z*0.55).sub(headP) },
      chest:  { bone:'Spine4', off: new THREE.Vector3(0, spineP.y - 1.2, 7.6).sub(spineP) }
    };
    Player.eyeRest = eyeC.clone();
    { const a=Player.bones.R_UpperArm.userData.restWP, b=Player.bones.R_Forearm.userData.restWP, c=Player.bones.R_Hand.userData.restWP; Player.armLength = (a.distanceTo(b)+b.distanceTo(c))*IN; }
    pelvisOff.set(0,0,0);

    sg.scale.setScalar(IN);
    Player.group = g; Player.model = model;
    Player.ready = true;
    if(done) done(gltf);
    } catch(err) {
      Player.ready = false;
      if(pendingGroup) scene.remove(pendingGroup);
      Player.group = null;
      if(window.S) S('تعذر تجهيز الشخصية: '+(err&&err.message||err), true);
      console.error('Player setup failed:', err);
    }
  }, undefined, err=>{
    Player.ready = false;
    if(window.S) S('تعذر تحميل الشخصية: '+(err&&err.message||err), true);
    console.error('Player GLTF load failed:', err);
  });
};


// ---- ذراع يمنى تمسك السلاح: IK بسيط لعظمتين (الذراع العلوي + الساعد) واليد تتبع قبضة المسدس ----
const _S = new THREE.Vector3(), _E = new THREE.Vector3(), _Wr = new THREE.Vector3(), _T = new THREE.Vector3();
const _u = new THREE.Vector3(), _pv = new THREE.Vector3(), _ax = new THREE.Vector3();
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion();
const _AX = {x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1)};
function setBoneWorldQ(b, worldQ, w){
  b.parent.updateWorldMatrix(true,false);
  b.parent.getWorldQuaternion(_qc).invert();
  _qd.copy(_qc).multiply(worldQ);                // local = inverse(parentWorld) * world
  if(w < 1) b.quaternion.slerp(_qd, w); else b.quaternion.copy(_qd);
  b.updateMatrixWorld(true);
}
function aimBoneAlong(b, dir, w){                 // +X of the bone points to the child bone
  b.updateWorldMatrix(true,false);
  b.getWorldQuaternion(_qa);
  _ax.copy(_AX.x).applyQuaternion(_qa);
  _qb.setFromUnitVectors(_ax, dir).multiply(_qa);
  setBoneWorldQ(b, _qb, w);
}
// pos/quat: world transform wanted for the HAND bone. pole: world direction the elbow should bend toward.
// w: 0..1 blend with the normal arm swing. curl: 0..1 finger closing.
Player.holdGun = function(pos, quat, pole, w, curl, side, anchor){
  side = side || 'R';
  if(!Player.ready || !Player.bones.R_UpperArm) return;
  const U = Player.bones[side+'_UpperArm'], F = Player.bones[side+'_Forearm'], H = Player.bones[side+'_Hand'];
  if(!U.userData.rest) U.userData.rest = U.position.clone();
  if(anchor || !(w > 0.001)) U.position.copy(U.userData.rest); else U.position.lerp(U.userData.rest, w);   // بلا قفزة في الكتف
  if(!(w > 0.001)){ Player.curlFingers(0, side); return; }
  if(anchor){ Player.group.updateMatrixWorld(true); U.position.lerp(U.parent.worldToLocal(anchor.clone()), w); }
  Player.group.updateMatrixWorld(true);
  U.getWorldPosition(_S); F.getWorldPosition(_E); H.getWorldPosition(_Wr);
  const L1 = _S.distanceTo(_E), L2 = _E.distanceTo(_Wr);
  _T.copy(pos).sub(_S);
  let d = _T.length(); _u.copy(_T).divideScalar(d || 1);
  d = Math.max(Math.abs(L1-L2)+0.02, Math.min(d, (L1+L2)*0.995));
  const a = Math.acos(clamp((L1*L1 + d*d - L2*L2)/(2*L1*d), -1, 1));
  _pv.copy(pole).addScaledVector(_u, -pole.dot(_u));
  if(_pv.lengthSq() < 1e-6) _pv.set(0,-1,0).addScaledVector(_u, _u.y);
  _pv.normalize();
  _E.copy(_S).addScaledVector(_u, Math.cos(a)*L1).addScaledVector(_pv, Math.sin(a)*L1);
  _Wr.copy(_S).addScaledVector(_u, d);
  _T.copy(_E).sub(_S).normalize();  aimBoneAlong(U, _T, w);
  _T.copy(_Wr).sub(_E).normalize(); aimBoneAlong(F, _T, w);
  setBoneWorldQ(H, quat, w);
  Player.curlFingers(curl*w, side);
};
// bend the fingers around the grip (curl 0 = rest pose)
Player.curlFingers = function(c, side){
  side = side || 'R'; const m = side === 'R' ? 1 : (Player.leftCurlSign || 1);
  const ax = _AX[Player.gripAxis] || _AX.z;
  for(let i=0;i<Player.fingers.length;i++){
    const f = Player.fingers[i];
    if(f.side !== side) continue;
    let a = 0;
    if(f.finger === 0) a = [0.25, 0.35, 0.35][f.joint]*c*(Player.thumbSign||1);       // thumb stays mostly straight, along the slide
    else a = -[1.1, 1.4, 0.9][f.joint]*c*Player.gripCurl/1.25*(f.finger===1&&Player.indexK!==undefined?Player.indexK:1);                         // four fingers close toward the palm (-Z rotation)
    if(f.finger === 0){ _qa.setFromAxisAngle(_AX[Player.thumbAxis||'y'], a*(side==='R'?1:-m)); }
    else _qa.setFromAxisAngle(ax, a*m);
    f.bone.quaternion.copy(f.restQ).multiply(_qa);
  }
};

Player.setHeadHidden = function(hide){
  Player.headMeshes.forEach(m=>{
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    mats.forEach(mt=>{ mt.colorWrite = !hide; mt.depthWrite = !hide; });
  });
};

function walk(b, pW){
  const ud = b.userData, key = b.userData.key;
  if(key){
    _inh.copy(pW).multiply(ud.restQ);
    const d = D[key];
    _e.set(d[0], d[1], d[2], 'YXZ');
    _q.setFromEuler(_e);
    ud.cw.copy(_q).multiply(_inh);
    _inv.copy(pW).invert();
    b.quaternion.copy(_inv).multiply(ud.cw);
    if(key === 'Pelvis'){ _v.copy(pelvisOff).applyQuaternion(_inv); b.position.copy(ud.restPos).add(_v); }
  } else {
    ud.cw.copy(pW).multiply(b.quaternion);
  }
  const cw = ud.cw;
  for(let i=0;i<b.children.length;i++){ const c = b.children[i]; if(c.isBone) walk(c, cw); }
}

// يحسب وضع الجسم من حالة اللاعب ثم يطبقه على العظام
Player.update = function(P, CFG, mode, dt){
  if(!Player.ready) return;
  const B = Player.bones;
  for(const k in B) B[k].userData.key = k;

  const sp = P.speedNow;
  const walkK = clamp(sp/CFG.walkSpeed, 0, 1);
  const runK  = clamp((sp-CFG.walkSpeed)/(CFG.runSpeed-CFG.walkSpeed), 0, 1);
  const dirF = -P.dirY, sgn = dirF >= -0.15 ? 1 : -1;
  const phi = P.bob, t = P.t;
  const sL = Math.sin(phi), sR = Math.sin(phi+Math.PI), cL = Math.cos(phi), cR = Math.cos(phi+Math.PI);

  const aLeg = (0.36 + 0.42*runK) * Math.pow(walkK, .8) * (0.55 + 0.45*Math.abs(dirF));
  const aArm = (0.30 + 0.55*runK) * Math.pow(walkK, .8);
  const kneeA = (0.55 + 0.9*runK) * walkK;
  const breathe = Math.sin(t*1.6) * (1-walkK*.6);

  // انحناء + امتصاص الهبوط + وضع القفز
  const c = Math.min(1, (P.crouchK||0) + (P.dip||0)), a = (P.airK||0)*(1-c);
  // ---- الحوض ----
  const pelYaw = -(0.07 + 0.08*runK) * sL * walkK * sgn;
  const legLen = 35;
  const drop = legLen*(1-Math.cos(aLeg)) * 0.8 * (1-0.6*runK) * (1-Math.cos(2*phi))/2;
  pelvisOff.set(0.5*sL*walkK, -(drop + 1.6*runK*walkK + 0.25*(1-walkK)*(0.5+0.5*breathe)*0.2) - 16*c, 0);
  D.Pelvis = [ -0.02*walkK, pelYaw, 0.035*walkK*cL ];

  // ---- العمود الفقري ----
  const lean = (0.03 + 0.17*runK)*walkK*sgn + (-P.camPitch*0.12) + 0.34*c + (P.leanF||0);
  const twist = -pelYaw * 1.15 / 3;
  D.Spine  = [ lean*.30, twist, (P.leanS||0) ];
  D.Spine1 = [ lean*.30 + 0.004*breathe, twist, 0 ];
  D.Spine2 = [ lean*.40 + 0.012*breathe, twist, 0 ];
  D.Spine4 = [ 0.006*breathe, 0, 0 ];

  // ---- الرأس والرقبة (يتبع اتجاه النظر) ----
  const headYaw = clamp(wrapA(P.camYaw - P.bodyYaw), -1.15, 1.15);
  const hp = -P.camPitch;
  D.Neck1 = [ hp*0.32, headYaw*0.35, 0 ];
  D.Head1 = [ hp*0.55 - lean*0.5, headYaw*0.65, 0 ];

  // ---- الأرجل ----
  const f1 = sgn*aLeg*sL, f2 = sgn*aLeg*sR;
  const k1 = 0.10 + kneeA*Math.max(0, sgn*cL), k2 = 0.10 + kneeA*Math.max(0, sgn*cR);
  D.L_Thigh = [ -f1, 0, 0 ];  D.R_Thigh = [ -f2, 0, 0 ];
  const tk=P.turnK||0, ts=Math.sin(t*9);
  D.L_Calf  = [  k1 + tk*.55*Math.max(0,ts), 0, 0 ];  D.R_Calf  = [  k2 + tk*.55*Math.max(0,-ts), 0, 0 ];
  D.L_Thigh[0] -= tk*.28*Math.max(0,ts); D.R_Thigh[0] -= tk*.28*Math.max(0,-ts);
  D.L_Foot  = [ (f1 - k1)*0.75, 0, 0 ]; D.R_Foot = [ (f2 - k2)*0.75, 0, 0 ];

  D.L_Thigh[0] += -1.25*c - 0.75*a; D.R_Thigh[0] += -1.25*c - 0.35*a;
  D.L_Calf[0]  +=  2.0*c + 1.2*a;   D.R_Calf[0]  +=  2.0*c + 0.8*a;
  D.L_Foot[0]  += -0.75*c - 0.3*a;  D.R_Foot[0]  += -0.75*c - 0.3*a;

  // ---- الذراعان ----
  const e1 = 0.28 + (0.18 + 1.0*runK)*walkK, e2 = e1;
  D.L_Clavicle = [0,0, -0.01*breathe]; D.R_Clavicle = [0,0, 0.01*breathe];
  D.L_UpperArm = [  sgn*aArm*sL + 0.02*breathe, 0, 0 ];
  D.R_UpperArm = [  sgn*aArm*sR + 0.02*breathe, 0, 0 ];
  D.L_Forearm  = [ -(e1 + 0.12*aArm*(sL+1)), 0, 0 ];
  D.R_Forearm  = [ -(e2 + 0.12*aArm*(sR+1)), 0, 0 ];
  D.L_Hand = [ -0.15, 0, 0 ]; D.R_Hand = [ -0.15, 0, 0 ];

  // ---- نطبّق على الهيكل ----
  walk(skelRoot, rootParentW);

  // ---- موضع وتوجيه الشخصية في العالم ----
  const g = Player.group;
  g.position.set(P.x, Number.isFinite(P.y) ? P.y : 0, P.z);
  g.rotation.y = P.bodyYaw + Math.PI;     // الموديل ينظر لـ +Z ونحن نريده يواجه اتجاه اللاعب
  g.updateMatrixWorld(true);

  // إظهار/إخفاء الرأس حسب المنظور
  if(Player._headHidden !== mode.hideHead){ Player._headHidden = mode.hideHead; Player.setHeadHidden(mode.hideHead); }
};

// موضع الكاميرا في العالم لمنظور معيّن (يتبع العظمة ويميل معها)
Player.anchorWorld = function(modeKey, out){
  const a = Player.anchors[modeKey]; if(!a) return false;
  const b = Player.bones[a.bone], ud = b.userData;
  b.getWorldPosition(out);
  _inv.copy(ud.restW).invert();
  _q.copy(ud.cw).multiply(_inv);                       // دوران العظمة الصافي عن وضع الراحة
  _v2.copy(a.off).applyQuaternion(_q).multiplyScalar(IN);
  _v2.applyAxisAngle(UP, Player.group.rotation.y);
  out.add(_v2);
  return true;
};
})();
