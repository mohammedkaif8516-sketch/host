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
  // PHASE12_3D_THREATS_AND_CARE: 3D Threat Actors (Rohan, Milo Cat, Dr. Sen, Watchman, Aarav) & 3D Care Props
  function build3DThreatActor(threatId) {
    const g = new THREE.Group();
    if (threatId === 'seeing_cat') {
      // 3D Low-Poly Tabby Cat (Milo)
      const fur = new THREE.MeshStandardMaterial({ color: 0xd98a4e, roughness: 0.85 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x6e3d1e, roughness: 0.9 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x7cff6b, emissive: 0x5eff47, emissiveIntensity: 0.9 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.56), fur);
      body.position.y = 0.22;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.26), fur);
      head.position.set(0, 0.36, 0.3);
      const earL = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), dark);
      earL.position.set(-0.08, 0.52, 0.3);
      const earR = earL.clone();
      earR.position.x = 0.08;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
      eyeL.position.set(-0.06, 0.38, 0.43);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.06;
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.34), dark);
      tail.position.set(0, 0.32, -0.36);
      tail.rotation.x = 0.5;
      g.userData.tail = tail;
      g.add(body, head, earL, earR, eyeL, eyeR, tail);
      return g;
    }

    if (threatId === 'rival_ghost') {
      const ghostMat = new THREE.MeshStandardMaterial({
        color: 0x9b7cff,
        emissive: 0x6d4aff,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.72,
      });
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.3, 10), ghostMat);
      cloak.position.y = 0.85;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), ghostMat);
      head.position.y = 1.62;
      g.add(cloak, head);
      return g;
    }

    // Humanoid threats: Rohan Sethi (suit + briefcase), Dr. Sen (EMF), Aarav (kid + backpack)
    const isChild = threatId === 'curious_child';
    const scale = isChild ? 0.72 : 1.0;
    const suitColor = threatId === 'greedy_developer' ? 0x1c2536 : threatId === 'ghost_hunter' ? 0x3b4d3b : 0xe07a5f;
    const rig = createTenantMesh({
      id: threatId,
      appearance: { skin: 0xc2855b, hair: 0x1b171f, shirt: suitColor, pants: 0x181c28, accent: 0xd4af6a },
    });
    g.add(rig.group);
    g.scale.setScalar(scale);

    if (threatId === 'greedy_developer') {
      const briefcase = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.34, 0.44),
        new THREE.MeshStandardMaterial({ color: 0x4a2c1d, roughness: 0.6 })
      );
      briefcase.position.set(0.36, 0.52, 0.05);
      g.add(briefcase);
    } else if (threatId === 'ghost_hunter') {
      const emf = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.18, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x38ff8c, emissive: 0x38ff8c, emissiveIntensity: 0.9 })
      );
      emf.position.set(0.3, 1.05, 0.32);
      g.add(emf);
    }
    g.userData.rig = rig;
    return g;
  }

  const threatMeshes = new Map();
  const threatBadge = document.createElement('div');
  threatBadge.className = 'tenant-badge';
  threatBadge.style.display = 'none';
  floatingLayer.appendChild(threatBadge);

  // 3D Room Care Props (Flowers, Teacup, Animated Dripping Water)
  const roomCareProps = new Map();
  function ensureRoomCareGroup(flatId) {
    if (roomCareProps.has(flatId)) return roomCareProps.get(flatId);
    const grp = new THREE.Group();

    // 3D Flower Vase & Bouquet
    const flowers = new THREE.Group();
    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.07, 0.24, 8),
      new THREE.MeshStandardMaterial({ color: 0xd4af6a, roughness: 0.35 })
    );
    vase.position.y = 0.12;
    flowers.add(vase);
    [
      [0, 0.3, 0, 0xff5c8a],
      [-0.07, 0.28, 0.05, 0xffd166],
      [0.07, 0.28, -0.04, 0xff8fab],
    ].forEach(([fx, fy, fz, col]) => {
      const bloom = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.065, 0),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.2 })
      );
      bloom.position.set(fx, fy, fz);
      flowers.add(bloom);
    });
    flowers.visible = false;

    // 3D Warm Teacup
    const tea = new THREE.Group();
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.055, 0.11, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4f1de, roughness: 0.3 })
    );
    cup.position.y = 0.06;
    tea.add(cup);
    tea.visible = false;

    // 3D Animated Water Droplet (for leaking tap)
    const drop = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0x4cc9f0, emissive: 0x4cc9f0, emissiveIntensity: 0.6 })
    );
    drop.visible = false;

    grp.add(flowers, tea, drop);
    scene.add(grp);
    const entry = { grp, flowers, tea, drop };
    roomCareProps.set(flatId, entry);
    return entry;
  }

  const miraBadge = document.createElement('div');
  miraBadge.className = 'tenant-badge';
  miraBadge.style.display = 'none';
  floatingLayer.appendChild(miraBadge);

  // PHASE11_ATMOSPHERE_MOTES: Lightweight drifting 3D dust motes / fireflies for Ghost POV depth
  const moteCount = 90;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 24;
    motePos[i * 3 + 1] = Math.random() * 11 - 1.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 10 + 2.5;
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xb9f6ee,
    size: 0.08,
    transparent: true,
    opacity: 0.55,
  });
  const dustMotes = new THREE.Points(moteGeo, moteMat);
  scene.add(dustMotes);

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
    if (powerId.startsWith('care_')) {
      const cPos = getFlatWorldCenter(flat, getCols(store.getState()));
      const col = powerId === 'care_flowers' ? 0xff7597 : powerId === 'care_tap' ? 0x4cc9f0 : 0xffd166;
      effects.spawnParticles(cPos, col, 14);
      effects.spawnSpectralOrb(cPos, col, 0.85);
      return;
    }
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

    // Render Active 3D Threat Actor (Rohan walking up red carpet, Milo Cat prowling, etc.)
    const activeThreat = state.activeThreat;
    threatMeshes.forEach((m) => (m.visible = false));
    if (activeThreat && state.phase === 'evening') {
      let tMesh = threatMeshes.get(activeThreat.id);
      if (!tMesh) {
        tMesh = build3DThreatActor(activeThreat.id);
        scene.add(tMesh);
        threatMeshes.set(activeThreat.id, tMesh);
      }
      tMesh.visible = true;
      const countered = Boolean(state.threatState?.countered);
      const frontY = state.specialZones?.lobby ? -(ROOM_H + WALL_T) : 0;

      if (activeThreat.id === 'greedy_developer') {
        // Rohan Sethi physically walks up the red carpet toward the Grand Hotel entrance!
        const walkProg = Math.min(1, (CONFIG.EVENING_DURATION_SEC - state.timeLeft) / 10);
        const zPos = countered ? 9.5 : 9.2 - walkProg * 5.6 + Math.sin(animClock * 0.9) * 0.45;
        const xPos = countered ? 3.5 : Math.sin(animClock * 0.7) * 0.8;
        if (tMesh.userData.rig) {
          tMesh.userData.rig.update(dt * state.timeScale, 'walk', 0, 0, 0);
        }
        tMesh.position.set(xPos, frontY + 0.06, zPos);
        tMesh.rotation.y = countered ? 0 : Math.PI;
      } else if (activeThreat.id === 'seeing_cat') {
        // Milo the 3D Cat prowls along the front corridor walkway
        const catX = countered ? 11 : Math.sin(animClock * 0.85) * 3.8;
        tMesh.position.set(catX, WALL_T + 0.02, ROOM_D * 0.5 + 0.65);
        tMesh.rotation.y = Math.cos(animClock * 0.85) > 0 ? Math.PI / 2 : -Math.PI / 2;
        if (tMesh.userData.tail) {
          tMesh.userData.tail.rotation.z = Math.sin(animClock * 7) * 0.4;
        }
      } else {
        const tfId = state.threatState?.targetFlatId || '1A';
        const tf = state.flats.find((f) => f.id === tfId) || state.flats[0];
        const tc = getFlatWorldCenter(tf, getCols(state));
        tMesh.position.set(
          tc.x + Math.sin(animClock * 1.1) * 0.9,
          tc.y - ROOM_H * 0.5 + WALL_T + (activeThreat.id === 'rival_ghost' ? Math.sin(animClock * 2.5) * 0.15 : 0),
          ROOM_D * 0.5 + 0.55
        );
        if (tMesh.userData.rig) {
          tMesh.userData.rig.update(dt * state.timeScale, 'walk', 0, 0, 0);
        }
      }

      projVec.set(tMesh.position.x, tMesh.position.y + (activeThreat.id === 'seeing_cat' ? 0.85 : 1.9), tMesh.position.z);
      projVec.project(camera);
      threatBadge.style.display = projVec.z < 1 && !countered ? 'block' : 'none';
      threatBadge.style.left = `${(projVec.x * 0.5 + 0.5) * window.innerWidth}px`;
      threatBadge.style.top = `${(-projVec.y * 0.5 + 0.5) * window.innerHeight}px`;
      const thKey = `${activeThreat.id}|${countered}`;
      if (threatBadge.dataset.lastKey !== thKey) {
        threatBadge.dataset.lastKey = thKey;
        threatBadge.innerHTML = `<div class="badge-name"><span style="color:#ff8b94;">${activeThreat.icon} ${activeThreat.name.split(' (')[0]}</span></div>`;
      }
    } else {
      threatBadge.style.display = 'none';
    }

    // Update 3D Room Care Props (Flowers, Tea, Leaking Tap Droplets) & Broken Light Flicker
    state.tenants.forEach((t) => {
      const fl = state.flats.find((f) => f.id === t.flatId);
      if (!fl) return;
      const entry = ensureRoomCareGroup(t.flatId);
      if (t.evicted) {
        entry.grp.visible = false;
        return;
      }
      entry.grp.visible = true;
      const c = getFlatWorldCenter(fl, getCols(state));
      const baseY = c.y - ROOM_H * 0.5 + WALL_T;
      entry.flowers.visible = Boolean(t.hasFlowers);
      entry.flowers.position.set(c.x + 0.95, baseY, 0.45);
      entry.tea.visible = Boolean(t.hasTea);
      entry.tea.position.set(c.x - 0.85, baseY, 0.55);
      entry.drop.visible = t.roomIssue === 'leaking_tap';
      if (entry.drop.visible) {
        const fall = (animClock * 1.8) % 1;
        entry.drop.position.set(c.x + 1.55, baseY + 1.25 - fall * 1.15, -0.4);
      }
      if (t.roomIssue === 'broken_light') {
        const rl = roomLights.get(t.flatId);
        if (rl) rl.intensity = Math.sin(animClock * 26) > 0.2 ? 3.2 : 0.6;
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

    // Gentle 3D drift for atmospheric dust motes
    dustMotes.rotation.y = Math.sin(animClock * 0.08) * 0.06;
    dustMotes.position.y = Math.sin(animClock * 0.45) * 0.18;

    effects.update(dt);
    renderer.render(scene, camera);
  }

  return {
    render,
    applyGraphics,
    triggerPowerFX,
    rebuildBuilding,
    setMoveInput: (dir, active) => camCtrl.setMoveInput(dir, active),
    clearMoveInputs: () => camCtrl.clearMoveInputs(),
    resetCamera: () => camCtrl.resetView(),
  };
}
