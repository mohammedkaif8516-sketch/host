import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { buildDollhouse, getFlatWorldCenter, ROOM_H, WALL_T } from './building.js';
import { createTenantMesh } from './tenantMesh.js';
import { createEffectsManager } from './effects.js';
import { createCameraController } from './cameraController.js';

export function createSceneEngine(canvas, floatingLayer, store, { onSelect, onClueTap }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0b1326, 1);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d1730, 0.022);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);

  // Moonlit ambient + directional moonlight
  const hemi = new THREE.HemisphereLight(0x7aa2f7, 0x1b2038, 0.85);
  scene.add(hemi);

  const moonLight = new THREE.DirectionalLight(0xa8c8ff, 0.9);
  moonLight.position.set(-8, 14, 12);
  moonLight.castShadow = true;
  moonLight.shadow.camera.left = -10;
  moonLight.shadow.camera.right = 10;
  moonLight.shadow.camera.top = 12;
  moonLight.shadow.camera.bottom = -4;
  scene.add(moonLight);

  // Starfield
  let starsMesh = null;
  function buildStars(count) {
    if (starsMesh) {
      scene.remove(starsMesh);
      starsMesh.geometry.dispose();
    }
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 48;
      positions[i * 3 + 1] = 3 + Math.random() * 18;
      positions[i * 3 + 2] = -18 - Math.random() * 10;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starsMesh = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe6f0ff, size: 0.16 }));
    scene.add(starsMesh);
  }

  let { root: buildingRoot, roomHighlights, propMap, roomLights, elevator } = buildDollhouse(
    store.getState().flats,
    store.getState().specialZones
  );
  scene.add(buildingRoot);

  function getCols(state) {
    return state.flats.reduce((m, f) => Math.max(m, f.col), 1) + 1;
  }

  function rebuildBuilding() {
    scene.remove(buildingRoot);
    const built = buildDollhouse(store.getState().flats, store.getState().specialZones);
    buildingRoot = built.root;
    roomHighlights = built.roomHighlights;
    propMap = built.propMap;
    roomLights = built.roomLights;
    elevator = built.elevator;
    scene.add(buildingRoot);
  }

  const effects = createEffectsManager(scene);

  // Translucent glowing Ghost Landlord avatar
  // 3D rig & floating badge for Mira (your daughter)
  const miraRig = createTenantMesh({
    id: 'mira',
    appearance: {
      skin: 0xc88d65,
      hair: 0x1c151c,
      shirt: 0xe9b44c,
      pants: 0x3b2c35,
      accent: 0x9b2915,
    },
  });
  miraRig.group.visible = false;
  scene.add(miraRig.group);
  const miraBadge = document.createElement('div');
  miraBadge.className = 'tenant-badge';
  miraBadge.style.display = 'none';
  floatingLayer.appendChild(miraBadge);

  const ghostAvatar = new THREE.Group();
  const ghostBody = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.85, 8),
    new THREE.MeshStandardMaterial({
      color: 0x6ff2e3,
      emissive: 0x3ad6c5,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.68,
      flatShading: true,
    })
  );
  ghostBody.position.y = 0.45;
  const ghostHead = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.24, 0),
    ghostBody.material
  );
  ghostHead.position.y = 0.92;
  const gEyeMat = new THREE.MeshBasicMaterial({ color: 0x0b1326 });
  const gEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), gEyeMat);
  gEyeL.position.set(-0.08, 0.94, 0.21);
  const gEyeR = gEyeL.clone();
  gEyeR.position.x = 0.08;
  ghostAvatar.add(ghostBody, ghostHead, gEyeL, gEyeR);
  ghostAvatar.position.set(-2.7, 2.2, 1.3);
  scene.add(ghostAvatar);

  const flickerTimers = new Map();
  let animClock = 0;

  // Tenant 3D rigs + floating badges
  const tenantRigs = new Map();
  const badgeEls = new Map();

  store.getState().tenants.forEach((t) => {
    const rig = createTenantMesh(t);
    scene.add(rig.group);
    tenantRigs.set(t.id, rig);

    const badge = document.createElement('div');
    badge.className = 'tenant-badge';
    floatingLayer.appendChild(badge);
    badgeEls.set(t.id, badge);
  });

  // Raycaster for tapping rooms / props
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(buildingRoot.children, true);
    for (const hit of hits) {
      const ud = hit.object.userData;
      if (ud && ud.interactable) {
        onSelect(ud.flatId, ud.type === 'prop' ? ud.propId : null);
        return;
      }
    }
  }

  const camCtrl = createCameraController(camera, canvas, handleTap);

  function applyGraphics(presetKey) {
    const p = CONFIG.GRAPHICS_PRESETS[presetKey] || CONFIG.GRAPHICS_PRESETS.medium;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, p.maxPixelRatio));
    renderer.shadowMap.enabled = p.shadows;
    moonLight.castShadow = p.shadows;
    moonLight.shadow.mapSize.set(p.shadowMapSize, p.shadowMapSize);
    if (moonLight.shadow.map) {
      moonLight.shadow.map.dispose();
      moonLight.shadow.map = null;
    }
    buildStars(p.starsCount);
    effects.setParticleScale(p.particleScale);
  }

  function resize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  }
  window.addEventListener('resize', resize);
  resize();
  applyGraphics(store.getState().graphics);

  function triggerPowerFX(powerId, flatId, propId) {
    if (flatId === 'ELEVATOR' && elevator) {
      const pos = elevator.getCabWorldPos();
      if (powerId === 'flicker_lights') {
        elevator.flicker(2.2);
        effects.spawnSpectralOrb(pos, 0xffe082, 1.0);
        effects.spawnParticles(pos, 0xffe082, 10);
      } else if (powerId === 'cold_spot') {
        elevator.stall(4.5);
        effects.spawnColdSpot(pos);
        effects.spawnParticles(pos, 0x9ae8ff, 14);
      } else if (powerId === 'slam_door' || powerId === 'move_object') {
        elevator.stall(4.5);
        elevator.flicker(1.4);
        effects.spawnSpectralOrb(pos, 0xff6b6b, 0.9);
      } else {
        effects.spawnCreak(pos);
        effects.spawnParticles(pos, 0x6ff2e3, 8);
      }
      return;
    }
    const flat = store.getState().flats.find((f) => f.id === flatId);
    if (!flat) return;
    const pos = getFlatWorldCenter(flat, getCols(store.getState()));
    if (powerId === 'creak') {
      effects.spawnCreak(pos);
      effects.spawnParticles(pos, 0x6ff2e3, 6);
    } else if (powerId === 'cold_spot') {
      effects.spawnColdSpot(pos);
      effects.spawnParticles(pos, 0x9ae8ff, 14);
    }
    else if (powerId === 'move_object') {
      const prop = propId ? propMap.get(propId) : Array.from(propMap.values()).find((p) => p.userData.flatId === flatId);
      effects.spawnMoveProp(prop, pos);
    } else if (powerId === 'flicker_lights') {
      flickerTimers.set(flatId, 1.3);
      effects.spawnSpectralOrb(pos, 0xffe082, 0.9);
      effects.spawnParticles(pos, 0xffe082, 10);
    }
    else if (powerId === 'knock') effects.spawnCreak(pos);
    else if (powerId === 'whisper') effects.spawnSpectralOrb(pos, 0x80deea, 1.3);
    else if (powerId === 'slam_door') effects.spawnSpectralOrb(pos, 0xff6b6b, 0.7);
    else if (powerId === 'ghostly_cat') effects.spawnSpectralOrb(pos, 0x68d89b, 1.6);
    else if (powerId === 'dream_visit') effects.spawnSpectralOrb(pos, 0xc484ff, 1.8);
  }

  const projVec = new THREE.Vector3();
  const clueLayer = document.createElement('div');
  clueLayer.className = 'clue-layer';
  floatingLayer.appendChild(clueLayer);
  const clueEls = new Map();

  function render(dt) {
    const state = store.getState();

    // Update room highlights
    roomHighlights.forEach((hl, fid) => {
      hl.visible = fid === state.selectedFlatId;
    });

    // Update tenants & floating badges (dynamically spawn newly moved-in tenants)
    state.tenants.forEach((t) => {
      let rig = tenantRigs.get(t.id);
      let badge = badgeEls.get(t.id);
      if (!rig) {
        rig = createTenantMesh(t);
        scene.add(rig.group);
        tenantRigs.set(t.id, rig);
      }
      if (!badge) {
        badge = document.createElement('div');
        badge.className = 'tenant-badge';
        floatingLayer.appendChild(badge);
        badgeEls.set(t.id, badge);
      }

      if (t.evicted) {
        rig.group.visible = false;
        badge.style.display = 'none';
        return;
      }

      rig.group.visible = true;
      const flat = state.flats.find((f) => f.id === t.flatId);
      const center = getFlatWorldCenter(flat, getCols(state));
      const simDt = state.phase === 'evening' ? dt * state.timeScale : dt * 0.25;
      rig.update(simDt, t.mood, center.x, center.y - ROOM_H * 0.5 + WALL_T, 0.35);

      // Project head position to screen for floating badge
      projVec.set(rig.group.position.x, rig.group.position.y + 1.85, rig.group.position.z);
      projVec.project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
      const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
      badge.style.display = projVec.z < 1 ? 'block' : 'none';
      badge.style.left = `${sx}px`;
      badge.style.top = `${sy}px`;
      const cVal = Math.round(t.meters.comfort);
      const fVal = Math.round(t.meters.fear);
      const sVal = Math.round(t.meters.suspicion);
      const badgeKey = `${cVal}|${fVal}|${sVal}|${t.flatId}|${t.packingUp ? 1 : 0}`;
      if (badge.dataset.lastKey !== badgeKey) {
        badge.dataset.lastKey = badgeKey;
        badge.innerHTML = `
          <div class="badge-name"><span>${t.packingUp ? '📦 ' : ''}${t.name.split(' ')[0]}</span><span>${t.flatId}</span></div>
          <div class="mini-bars">
            <div class="mini-bar"><span class="meter-comfort" style="width:${cVal}%"></span></div>
            <div class="mini-bar"><span class="meter-fear" style="width:${fVal}%"></span></div>
            <div class="mini-bar"><span class="meter-suspicion" style="width:${sVal}%"></span></div>
          </div>
        `;
      }
    });

    // Sync glowing phone-friendly clue markers inside the building
    const activeClues = state.phase === 'evening' ? state.activeClues || [] : [];
    const activeIds = new Set(activeClues.map((c) => c.id));
    clueEls.forEach((el, id) => {
      if (!activeIds.has(id)) {
        el.remove();
        clueEls.delete(id);
      }
    });
    activeClues.forEach((c) => {
      let el = clueEls.get(c.id);
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'clue-marker';
        el.title = c.title;
        el.innerHTML = `<span>${c.icon}</span><span class="clue-label">${c.title}</span>`;
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onClueTap?.(c.id);
        });
        clueLayer.appendChild(el);
        clueEls.set(c.id, el);
      }
      const flat = state.flats.find((f) => f.id === c.flatId);
      if (!flat) return;
      const center = getFlatWorldCenter(flat);
      projVec.set(center.x + 0.9, center.y - 0.15, 0.8);
      projVec.project(camera);
      el.style.display = projVec.z < 1 ? 'inline-flex' : 'none';
      el.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
      el.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
    });

    animClock += dt;

    // Update Dual-Mode Camera (Ghost POV / Dollhouse) & Animated 3D Elevator
    elevator?.update(dt);
    camCtrl.setMode(state.cameraMode || 'pov');
    if (state.ridingElevator && (state.cameraMode || 'pov') === 'pov' && elevator) {
      camCtrl.setRidePos(elevator.getCabWorldPos(), () => {
        store.update((st) => {
          st.ridingElevator = false;
        });
      });
    } else {
      camCtrl.setRidePos(null);
    }
    camCtrl.update(dt);

    // Hide 3rd-person ghost avatar when playing in 1st-person Ghost POV
    ghostAvatar.visible = (state.cameraMode || 'pov') !== 'pov';

    // Glide translucent Ghost Landlord smoothly toward selected flat
    const selFlat = state.flats.find((f) => f.id === state.selectedFlatId);
    if (selFlat && ghostAvatar.visible) {
      const targetPos = getFlatWorldCenter(selFlat, getCols(state));
      ghostAvatar.position.x += (targetPos.x - 1.35 - ghostAvatar.position.x) * Math.min(1, dt * 4.5);
      ghostAvatar.position.y +=
        (targetPos.y - 0.35 + Math.sin(animClock * 2.8) * 0.16 - ghostAvatar.position.y) * Math.min(1, dt * 4.5);
      ghostAvatar.rotation.y = Math.sin(animClock * 1.4) * 0.22;
    }

    // Weather & Festival 3D atmosphere + warm lamp breathing + live Flicker strobe
    const atmo = state.currentEvent?.atmosphere || 'monsoon';
    const baseLamp = atmo === 'load_shedding' ? 1.5 : atmo === 'festival' ? 4.6 : 3.5;
    if (scene.fog) {
      scene.fog.color.setHex(atmo === 'festival' ? 0x16182c : atmo === 'monsoon' ? 0x091324 : 0x0d1730);
    }
    roomLights.forEach((light, fid) => {
      const ft = flickerTimers.get(fid) || 0;
      if (ft > 0) {
        flickerTimers.set(fid, Math.max(0, ft - dt));
        light.intensity = Math.sin(animClock * 48) > 0 ? 4.4 : 0.4;
      } else {
        light.intensity = baseLamp + Math.sin(animClock * 2.1 + fid.charCodeAt(0)) * 0.28;
      }
    });

    // Render Mira in the 3D dollhouse when she is visiting during an evening
    const mira = state.mira;
    if (mira?.present && state.phase === 'evening') {
      miraRig.group.visible = true;
      let mx = 0;
      let my = WALL_T;
      if (mira.flatId === 'LOBBY') {
        mx = 0;
        my = -(ROOM_H + WALL_T) + WALL_T;
      } else {
        const mFlat = state.flats.find((f) => f.id === mira.flatId) || state.flats[0];
        const mc = getFlatWorldCenter(mFlat, getCols(state));
        mx = mc.x;
        my = mc.y - ROOM_H * 0.5 + WALL_T;
      }
      miraRig.update(dt * state.timeScale, mira.mood || 'walk', mx, my, 0.72);
      projVec.set(miraRig.group.position.x, miraRig.group.position.y + 1.85, miraRig.group.position.z);
      projVec.project(camera);
      miraBadge.style.display = projVec.z < 1 ? 'block' : 'none';
      miraBadge.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
      miraBadge.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
      const mKey = `${Math.round(mira.trust)}|${mira.flatId}`;
      if (miraBadge.dataset.lastKey !== mKey) {
        miraBadge.dataset.lastKey = mKey;
        miraBadge.innerHTML = `
          <div class="badge-name"><span style="color:#f6b96b;">💛 Mira</span><span>${mira.flatId}</span></div>
          <div class="mini-bars">
            <div class="mini-bar"><span style="width:${Math.round(mira.trust)}%;background:#f6b96b;"></span></div>
          </div>
        `;
      }
    } else {
      miraRig.group.visible = false;
      miraBadge.style.display = 'none';
    }

    effects.update(dt);
    renderer.render(scene, camera);
  }

  return {
    render,
    applyGraphics,
    triggerPowerFX,
    rebuildBuilding,
    setMoveInput: (dir, active) => camCtrl.setMoveInput(dir, active),
  };
}
