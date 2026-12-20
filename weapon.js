// ROGER-ZAT / FLASK — cinematic M1911 game-only weapon controller.
// This is a stylized first-person presentation system, not a mechanical firearm simulator.
(function(){
  const Weapon = {
    ready:false, loaded:false, camera:null, scene:null, root:null, model:null,
    flash:null, flashLight:null, ammoModel:null, ammo:9, capacity:9, reserve:45,
    state:'ready', stateTime:0, stateDuration:0, sprintHeld:false,
    aimTarget:0, aimBlend:0, sprintTarget:0, sprintBlend:0,
    recoil:0, flashTime:0, shotCooldown:0, casings:[],
    basePos:null, baseRot:null, ammoEl:null, statusEl:null
  };
  window.Weapon = Weapon;

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const smooth=(a,b,t)=>a+(b-a)*t;
  const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

  function makeFlash(){
    const c=document.createElement('canvas'); c.width=c.height=128;
    const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,2,64,64,62);
    g.addColorStop(0,'rgba(255,255,245,1)');
    g.addColorStop(.18,'rgba(255,238,150,.98)');
    g.addColorStop(.48,'rgba(255,120,28,.72)');
    g.addColorStop(1,'rgba(255,55,0,0)');
    x.fillStyle=g; x.fillRect(0,0,128,128);
    const tex=new THREE.CanvasTexture(c);
    const mat=new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    const sprite=new THREE.Sprite(mat); sprite.scale.set(.13,.13,1); sprite.visible=false;
    return sprite;
  }

  function updateHud(){
    if(Weapon.ammoEl) Weapon.ammoEl.textContent=Weapon.ammo+' / '+Weapon.capacity;
    const r=document.getElementById('reserveCount');
    if(r) r.textContent='+'+Weapon.reserve;
  }

  function setStatus(text){
    const el=document.getElementById('weaponStatus');
    if(!el) return;
    el.textContent=text||'';
    el.classList.toggle('show',!!text);
    if(text){ clearTimeout(Weapon._statusTimer); Weapon._statusTimer=setTimeout(()=>{el.classList.remove('show');},1100); }
  }

  function loadAmmo(){
    if(!THREE.GLTFLoader) return;
    new THREE.GLTFLoader().load('models/m1911_round.glb?v=1',gltf=>{
      Weapon.ammoModel=gltf.scene;
      Weapon.ammoModel.traverse(o=>{
        if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}
      });
    },undefined,()=>{ Weapon.ammoModel=null; });
  }

  Weapon.init=function(camera,scene){
    if(Weapon.loaded) return;
    Weapon.camera=camera; Weapon.scene=scene;
    Weapon.root=new THREE.Group();
    Weapon.root.visible=false;
    camera.add(Weapon.root);
    Weapon.basePos=new THREE.Vector3(.25,-.25,-.62);
    Weapon.baseRot=new THREE.Euler(-.035,0,.035,'YXZ');
    Weapon.root.position.copy(Weapon.basePos);
    Weapon.root.rotation.copy(Weapon.baseRot);
    Weapon.flash=makeFlash();
    Weapon.root.add(Weapon.flash);
    Weapon.flashLight=new THREE.PointLight(0xff9b3d,0,1.2,2);
    Weapon.root.add(Weapon.flashLight);
    Weapon.ammoEl=document.getElementById('ammoCount');
    updateHud();
    loadAmmo();

    const loader=new THREE.GLTFLoader();
    loader.load('models/colt_m1911_a1.glb?v=1',gltf=>{
      const model=gltf.scene;
      model.rotation.y=Math.PI/2; // asset barrel axis (+X) faces camera forward (-Z)
      model.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(model);
      const center=bounds.getCenter(new THREE.Vector3());
      model.position.sub(center);
      model.scale.setScalar(1.12);
      model.traverse(o=>{
        if(o.isMesh||o.isSkinnedMesh){o.frustumCulled=false;o.castShadow=false;o.receiveShadow=false;}
      });
      Weapon.root.add(model);
      Weapon.model=model;
      model.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(model);
      const muzzleZ=box.min.z-.012;
      Weapon.flash.position.set((box.min.x+box.max.x)*.5, box.max.y*.20, muzzleZ);
      Weapon.flashLight.position.copy(Weapon.flash.position);
      Weapon.ready=true;
      Weapon.root.visible=!!(window.GAME&&GAME.active);
      updateHud();
      if(window.S) S('M1911 ✓');
    },undefined,err=>{
      if(window.S) S('تعذر تحميل نموذج M1911: '+(err&&err.message||err),true);
      setStatus('WEAPON LOAD ERROR');
    });
  };

  Weapon.setVisible=function(v){if(Weapon.root) Weapon.root.visible=!!v&&Weapon.ready;};
  Weapon.setAiming=function(v){Weapon.aimTarget=v?1:0; if(v) Weapon.sprintTarget=0;};
  Weapon.setSprinting=function(v){Weapon.sprintTarget=v?1:0; if(!v) Weapon.sprintHeld=false; if(v) Weapon.aimTarget=0;};

  function spawnCasing(){
    if(!Weapon.scene) return;
    let casing;
    if(Weapon.ammoModel){
      casing=Weapon.ammoModel.clone(true);
      casing.scale.setScalar(6.5);
      casing.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
    } else {
      const mat=new THREE.MeshStandardMaterial({color:0xb68a42,metalness:.55,roughness:.42});
      casing=new THREE.Mesh(new THREE.CylinderGeometry(.0022,.0022,.012,7),mat);
    }
    Weapon.scene.add(casing);
    const world=new THREE.Vector3(.30,-.22,-.57);
    Weapon.camera.localToWorld(world);
    casing.position.copy(world);
    casing.rotation.set(Math.random()*2,Math.random()*2,Math.random()*2);
    Weapon.casings.push({mesh:casing,life:0,velocity:new THREE.Vector3(.45+Math.random()*.35,.45+Math.random()*.25,.15+Math.random()*.25)});
    if(Weapon.casings.length>10){const old=Weapon.casings.shift();Weapon.scene.remove(old.mesh);}
  }

  Weapon.fire=function(){
    if(!Weapon.ready||!Weapon.root||!Weapon.root.visible||Weapon.state!=='ready'||Weapon.shotCooldown>0) return false;
    if(Weapon.ammo<=0){setStatus('EMPTY');Weapon.shotCooldown=.22;return false;}
    Weapon.ammo--;
    Weapon.recoil=1;
    Weapon.flashTime=.065;
    Weapon.shotCooldown=.19;
    Weapon.flash.visible=true;
    Weapon.flashLight.intensity=3.2;
    spawnCasing();
    updateHud();
    return true;
  };

  Weapon.reload=function(){
    if(!Weapon.ready||Weapon.state!=='ready'||Weapon.ammo>=Weapon.capacity||Weapon.reserve<=0) return false;
    Weapon.aimTarget=0; Weapon.sprintTarget=0;
    Weapon.state='reload'; Weapon.stateTime=0; Weapon.stateDuration=1.35;
    setStatus('RELOADING');
    return true;
  };

  Weapon.inspect=function(){
    if(!Weapon.ready||Weapon.state!=='ready') return false;
    Weapon.aimTarget=0; Weapon.sprintTarget=0;
    Weapon.state='inspect'; Weapon.stateTime=0; Weapon.stateDuration=1.65;
    setStatus('INSPECT');
    return true;
  };

  Weapon.update=function(dt){
    if(!Weapon.ready||!Weapon.root) return;
    Weapon.shotCooldown=Math.max(0,Weapon.shotCooldown-dt);
    Weapon.aimBlend=smooth(Weapon.aimBlend,Weapon.aimTarget,1-Math.exp(-12*dt));
    Weapon.sprintBlend=smooth(Weapon.sprintBlend,Weapon.sprintTarget,1-Math.exp(-8*dt));
    Weapon.recoil=Math.max(0,Weapon.recoil-dt*7.5);
    Weapon.flashTime=Math.max(0,Weapon.flashTime-dt);
    Weapon.flash.visible=Weapon.flashTime>0;
    Weapon.flashLight.intensity=Weapon.flashTime>0?3.2*(Weapon.flashTime/.065):0;

    let x=.25,y=-.25,z=-.62,rx=-.035,ry=0,rz=.035;
    // Aim is a smooth presentation pose, not a sight-alignment simulator.
    x=smooth(x,.035,Weapon.aimBlend); y=smooth(y,-.205,Weapon.aimBlend); z=smooth(z,-.57,Weapon.aimBlend);
    rx=smooth(rx,-.012,Weapon.aimBlend); rz=smooth(rz,.005,Weapon.aimBlend);
    // Sprint carries the viewmodel high and off to the side.
    x=smooth(x,.38,Weapon.sprintBlend); y=smooth(y,-.06,Weapon.sprintBlend); z=smooth(z,-.58,Weapon.sprintBlend);
    rx=smooth(rx,-.18,Weapon.sprintBlend); rz=smooth(rz,-.28,Weapon.sprintBlend);

    if(Weapon.state==='reload'||Weapon.state==='inspect'){
      Weapon.stateTime+=dt;
      const t=clamp(Weapon.stateTime/Weapon.stateDuration,0,1);
      const wave=Math.sin(Math.PI*ease(t));
      if(Weapon.state==='reload'){
        x+=.08*wave; y-=.24*wave; z+=.06*wave;
        rx+=.35*wave; rz+=.32*wave;
      } else {
        x-=.10*wave; y+=.10*wave; z+=.08*wave;
        rx-=.18*wave; ry+=.62*wave; rz+=.48*wave;
      }
      if(t>=1){
        if(Weapon.state==='reload'){
          const need=Weapon.capacity-Weapon.ammo;
          const take=Math.min(need,Weapon.reserve);
          Weapon.ammo+=take; Weapon.reserve-=take; updateHud();
        }
        Weapon.state='ready'; Weapon.stateTime=0; setStatus('');
      }
    }

    // Short, damped camera-local recoil.
    z+=Weapon.recoil*.045;
    rx-=Weapon.recoil*.075;
    const move=1-Math.exp(-18*dt);
    Weapon.root.position.x=smooth(Weapon.root.position.x,x,move);
    Weapon.root.position.y=smooth(Weapon.root.position.y,y,move);
    Weapon.root.position.z=smooth(Weapon.root.position.z,z,move);
    Weapon.root.rotation.x=smooth(Weapon.root.rotation.x,rx,move);
    Weapon.root.rotation.y=smooth(Weapon.root.rotation.y,ry,move);
    Weapon.root.rotation.z=smooth(Weapon.root.rotation.z,rz,move);

    for(let i=Weapon.casings.length-1;i>=0;i--){
      const c=Weapon.casings[i]; c.life+=dt;
      c.velocity.y-=1.9*dt;
      c.mesh.position.addScaledVector(c.velocity,dt);
      c.mesh.rotation.x+=dt*8; c.mesh.rotation.z+=dt*6;
      if(c.life>1.15){Weapon.scene.remove(c.mesh);Weapon.casings.splice(i,1);}
    }
  };

  Weapon.bindControls=function(){
    const bind=(id,fn)=>{
      const el=document.getElementById(id); if(!el)return;
      el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();fn(true);try{el.setPointerCapture(e.pointerId);}catch(_){}},{passive:false});
      el.addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();fn(false);},{passive:false});
      el.addEventListener('pointercancel',()=>fn(false));
      el.addEventListener('lostpointercapture',()=>fn(false));
    };
    bind('fireBtn',down=>{if(down)Weapon.fire();});
    bind('aimBtn',down=>Weapon.setAiming(down));
    bind('sprintBtn',down=>{Weapon.sprintHeld=down;Weapon.setSprinting(down);});
    const reload=document.getElementById('reloadBtn');
    if(reload) reload.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();Weapon.reload();},{passive:false});
    const inspect=document.getElementById('inspectBtn');
    if(inspect) inspect.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();Weapon.inspect();},{passive:false});
  };

  addEventListener('keydown',e=>{
    if(e.repeat||!window.GAME||!GAME.active)return;
    if(e.code==='KeyR'){e.preventDefault();Weapon.reload();}
    else if(e.code==='KeyF'){e.preventDefault();Weapon.inspect();}
    else if(e.code==='ShiftLeft'||e.code==='ShiftRight')Weapon.setSprinting(true);
  });
  addEventListener('keyup',e=>{
    if(e.code==='ShiftLeft'||e.code==='ShiftRight')Weapon.setSprinting(false);
  });
  addEventListener('mousedown',e=>{
    if(!window.GAME||!GAME.active||!Weapon.ready||document.pointerLockElement!==GAME.canvas)return;
    if(e.button===0)Weapon.fire();
    if(e.button===2)Weapon.setAiming(true);
  });
  addEventListener('mouseup',e=>{if(e.button===2)Weapon.setAiming(false);});
  addEventListener('contextmenu',e=>{if(window.GAME&&GAME.active)e.preventDefault();});
  addEventListener('blur',()=>{Weapon.setAiming(false);Weapon.setSprinting(false);});
})();
