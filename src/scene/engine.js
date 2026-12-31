import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { buildDollhouse, getFlatWorldCenter, getFlatOrigin, ROOM_H, WALL_T } from './building.js';
import { createTenantMesh } from './tenantMesh.js';
import { createEffectsManager } from './effects.js';
import { createCameraController } from './cameraController.js';

export function createSceneEngine(canvas, floatingLayer, store, { onSelect, onClueTap, onInteractMsg, onClueDiscovered }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x0b1326, 1);
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0d1730, 0.022);

  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 100);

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

  let builtWorld = buildDollhouse(store.getState().flats, store.getState().specialZones);
  let { root: buildingRoot, roomHighlights, propMap, roomLights, elevator } = builtWorld;
  scene.add(buildingRoot);

  function getCols(state) {
    return state.flats.reduce((m, f) => Math.max(m, f.col), 1) + 1;
  }

  function rebuildBuilding() {
    scene.remove(buildingRoot);
    builtWorld = buildDollhouse(store.getState().flats, store.getState().specialZones);
    buildingRoot = builtWorld.root;
    roomHighlights = builtWorld.roomHighlights;
    propMap = builtWorld.propMap;
    roomLights = builtWorld.roomLights;
    elevator = builtWorld.elevator;
    camCtrl.setColliders(builtWorld.colliders);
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
  const ROOM_D = 3.6;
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

  // PLAYER_PHYSICAL_BODY_AND_AURA: Full articulated humanoid body (Alive Hotelier & Spectral Ghost with Aura)
  const ghostAvatar = new THREE.Group();

  const pSkinMat = new THREE.MeshStandardMaterial({ color: 0xc88d65, flatShading: true, roughness: 0.75, transparent: true, opacity: 1 });
  const pHairMat = new THREE.MeshStandardMaterial({ color: 0x1a1620, flatShading: true, roughness: 0.8, transparent: true, opacity: 1 });
  const pSuitMat = new THREE.MeshStandardMaterial({ color: 0x5c1b29, flatShading: true, roughness: 0.7, transparent: true, opacity: 1 });
  const pPantsMat = new THREE.MeshStandardMaterial({ color: 0x1c2230, flatShading: true, roughness: 0.8, transparent: true, opacity: 1 });
  const pBrassMat = new THREE.MeshStandardMaterial({ color: 0xd4af6a, flatShading: true, roughness: 0.35, metalness: 0.4, transparent: true, opacity: 1 });
  const playerMats = [pSkinMat, pHairMat, pSuitMat, pPantsMat, pBrassMat];

  const pTorso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.26), pSuitMat);
  pTorso.position.y = 0.88;
  pTorso.castShadow = true;
  const pCollar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.28), pBrassMat);
  pCollar.position.y = 1.14;
  const pHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), pSkinMat);
  pHead.position.y = 1.4;
  pHead.castShadow = true;
  const pHair = new THREE.Mesh(new THREE.SphereGeometry(0.23, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), pHairMat);
  pHair.position.y = 1.44;

  const pLegGeo = new THREE.BoxGeometry(0.15, 0.54, 0.16);
  const pLegL = new THREE.Mesh(pLegGeo, pPantsMat);
  pLegL.position.set(-0.12, 0.28, 0);
  const pLegR = new THREE.Mesh(pLegGeo, pPantsMat);
  pLegR.position.set(0.12, 0.28, 0);

  const pArmGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
  const pArmL = new THREE.Mesh(pArmGeo, pSuitMat);
  pArmL.position.set(-0.31, 0.88, 0);
  const pArmR = new THREE.Mesh(pArmGeo, pSuitMat);
  pArmR.position.set(0.31, 0.88, 0);

  // Ghostly Aura: translucent spectral shell, orbiting wisp rings & soft aura light
  const auraGroup = new THREE.Group();
  const auraShell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.52, 1.75, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x6ff2e3,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  auraShell.position.y = 0.9;
  const auraRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.025, 6, 18),
    new THREE.MeshBasicMaterial({ color: 0x8ef9ec, transparent: true, opacity: 0.65 })
  );
  auraRing1.rotation.x = Math.PI / 2;
  auraRing1.position.y = 0.35;
  const auraRing2 = auraRing1.clone();
  auraRing2.position.y = 1.15;
  auraRing2.scale.setScalar(0.85);
  const auraLight = new THREE.PointLight(0x6ff2e3, 2.2, 6.5, 1.6);
  auraLight.position.set(0, 1.1, 0);
  auraGroup.add(auraShell, auraRing1, auraRing2, auraLight);
  auraGroup.visible = false;

  ghostAvatar.add(pTorso, pCollar, pHead, pHair, pLegL, pLegR, pArmL, pArmR, auraGroup);
  ghostAvatar.scale.setScalar(0.62);
  ghostAvatar.position.set(0, 0, 4.2);
  scene.add(ghostAvatar);
  let lastPlayerPos = new THREE.Vector3(0, 0, 18.2);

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

  // STAGE1_INTERACT_AND_MINIMAP
  let focusedObject = null;
  const promptEl = document.createElement('button');
  promptEl.type = 'button';
  promptEl.className = 'interact-prompt hud-interactive';
  promptEl.style.display = 'none';
  floatingLayer.appendChild(promptEl);

  const minimapCanvas = document.createElement('canvas');
  minimapCanvas.width = 136;
  minimapCanvas.height = 136;
  minimapCanvas.className = 'minimap-canvas';
  floatingLayer.appendChild(minimapCanvas);
  const mmCtx = minimapCanvas.getContext('2d');

  function interactWithObject(obj) {
    if (!obj) return;
    if (obj.kind === 'door' || obj.kind === 'cupboard' || obj.kind === 'drawer') {
      obj.open = !obj.open;
      onInteractMsg?.(`${obj.open ? 'Opened' : 'Closed'} ${obj.label}.`);
      if (obj.open && obj.clueText) onInteractMsg?.(`🔍 ${obj.clueText}`);
    } else if (obj.kind === 'light' || obj.kind === 'tap' || obj.kind === 'tv') {
      obj.on = !obj.on;
      onInteractMsg?.(`Switched ${obj.label} ${obj.on ? 'ON' : 'OFF'}.`);
    } else if (obj.kind === 'phone') {
      onInteractMsg?.(`📱 ${obj.clueText || 'Checked phone.'}`);
    } else if (obj.kind === 'diary' || obj.kind === 'note') {
      onInteractMsg?.(`📖 ${obj.clueText || 'Read note.'}`);
    }
    onClueDiscovered?.(obj);
    // Tenant living in this flat reacts (investigates)
    const targetTenant = store.getState().tenants.find((t) => !t.evicted && t.flatId === obj.flatId);
    const tRig = targetTenant ? tenantRigs.get(targetTenant.id) : null;
    if (tRig && obj.mesh) {
      const wp = new THREE.Vector3();
      obj.mesh.getWorldPosition(wp);
      tRig.triggerReaction('investigate', wp);
    }
  }

  promptEl.addEventListener('click', (ev) => {
    ev.stopPropagation();
    interactWithObject(focusedObject);
  });

  function handleTap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(buildingRoot.children, true);
    for (const hit of hits) {
      const ud = hit.object.userData;
      if (ud && ud.interactable) {
        if (ud.type === 'object' && ud.objId) {
          const obj = builtWorld.interactables?.find((x) => x.id === ud.objId);
          if (obj) interactWithObject(obj);
          onSelect(ud.flatId || '1A', null);
          return;
        }
        onSelect(ud.flatId, ud.type === 'prop' ? ud.propId : null);
        camCtrl.walkTo?.(hit.point.x, hit.point.z);
        return;
      }
    }
    // TAP_TO_WALK_AND_OPEN_CEILING: Tap any floor surface to walk there smoothly
    if (hits.length > 0 && hits[0].point) {
      camCtrl.walkTo?.(hits[0].point.x, hits[0].point.z);
    }
  }

  const camCtrl = createCameraController(camera, canvas, handleTap);
  camCtrl.setColliders(builtWorld.colliders);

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

      // MURDER_MYSTERY_ENGINE_PROLOGUE: Empty building in prologue; applicant physically walks up to Landlord's Desk
      if (state.phase === 'prologue') {
        if (t.id === state.prologue?.currentApplicantId) {
          rig.group.visible = true;
          const az = state.prologue.applicantZ ?? 16.2;
          // Auto-swing Front Gate & Main Door open as applicant walks through
          if (az < 16.4 && az > 14.0 && builtWorld.doors?.get('front_gate')) builtWorld.doors.get('front_gate').open = true;
          if (az < 8.4 && az > 6.0 && builtWorld.doors?.get('main_door')) builtWorld.doors.get('main_door').open = true;
          rig.group.position.set(1.8, 0, az);
          rig.group.rotation.y = Math.PI;
          badge.style.display = 'none';
          return;
        }
        if (!t.rented) {
          rig.group.visible = false;
          badge.style.display = 'none';
          return;
        }
      }

      if (t.evicted || !t.rented) {
        rig.group.visible = false;
        badge.style.display = 'none';
        return;
      }

      const orig = getFlatOrigin(t.flatId);
      rig.update(dt, t.mood, orig.x, orig.y, 0.35, builtWorld.doors);

      // HIDE_FLOOR2_TENANTS_ON_FLOOR1: Hide Floor 2 residents when Floor 2 is cut away
      const hideUpstairs =
        orig.y >= 3.0 &&
        state.cameraMode !== 'dollhouse' &&
        camCtrl.getGhostState().pos.y < 3.0;
      if (hideUpstairs) {
        rig.group.visible = false;
        badge.style.display = 'none';
        return;
      }
      rig.group.visible = true;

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

    // AUTO_OPEN_DOORS_NEAR_PLAYER: Swing nearby doors/gates open automatically for smooth navigation
    if (builtWorld.doors) {
      const gp = camCtrl.getGhostState().pos;
      builtWorld.doors.forEach((d) => {
        if (!d.open && d.pivot) {
          const dx = gp.x - d.pivot.position.x;
          const dy = gp.y - (d.pivot.position.y + 1.0);
          const dz = gp.z - d.pivot.position.z;
          if (Math.abs(dy) < 1.8 && Math.hypot(dx, dz) < 2.4) {
            d.open = true;
          }
        }
      });
    }

    // Update interactive doors/drawers/taps/TVs, Camera, Ghost Avatar & Minimap
    builtWorld.updateInteractables?.(dt);
    const camMode = state.cameraMode === 'dollhouse' ? 'dollhouse' : 'third';
    // PROXIMITY_INTERACT_AND_FLOOR2_HIDE: Hide Floor 2 whenever exploring Floor 1 so rooms are 100% clear
    if (builtWorld.ceilingsGroup) builtWorld.ceilingsGroup.visible = false;
    if (builtWorld.floor2Group) {
      const gpY = camCtrl.getGhostState().pos.y;
      builtWorld.floor2Group.visible = camMode === 'dollhouse' || gpY >= 3.0;
    }
    camCtrl.setFlightEnabled?.(state.phase !== 'prologue');
    camCtrl.setMode(camMode);
    camCtrl.update(dt);

    const gState = camCtrl.getGhostState();
    const isGhostForm = state.phase !== 'prologue';
    const movedSpeed = Math.hypot(gState.pos.x - lastPlayerPos.x, gState.pos.z - lastPlayerPos.z) / Math.max(0.001, dt);
    lastPlayerPos.copy(gState.pos);

    // Update Alive vs. Ghostly Aura materials
    auraGroup.visible = isGhostForm;
    playerMats.forEach((m) => {
      m.opacity = isGhostForm ? 0.66 : 1.0;
      m.emissive.setHex(isGhostForm ? 0x2ad4c2 : 0x000000);
      m.emissiveIntensity = isGhostForm ? 0.42 : 0;
    });
    if (isGhostForm) {
      auraRing1.rotation.z = animClock * 1.8;
      auraRing2.rotation.z = -animClock * 2.2;
      auraShell.scale.x = 1 + Math.sin(animClock * 3.5) * 0.06;
      auraShell.scale.z = 1 + Math.cos(animClock * 3.5) * 0.06;
    }

    // Physical body visible in 3rd-person (and aura light always follows player)
    ghostAvatar.visible = camMode === 'third';
    ghostAvatar.position.set(
      gState.pos.x,
      gState.pos.y - 1.15 + (isGhostForm ? Math.sin(animClock * 2.8) * 0.08 : 0),
      gState.pos.z
    );
    ghostAvatar.rotation.y = gState.yaw;

    // SMOOTH_LIMB_NO_TWITCH: Smoothly ease limb swing so standing still never twitches
    const targetSwing = movedSpeed > 0.6 ? Math.sin(animClock * 8.5) * 0.45 : 0;
    const damp = Math.min(1, dt * 12);
    pLegL.rotation.x += (targetSwing - pLegL.rotation.x) * damp;
    pLegR.rotation.x += (-targetSwing - pLegR.rotation.x) * damp;
    pArmL.rotation.x += (-targetSwing * 0.65 - pArmL.rotation.x) * damp;
    pArmR.rotation.x += (targetSwing * 0.65 - pArmR.rotation.x) * damp;

    // Proximity-based object prompt: automatically highlights the nearest drawer, cupboard, phone, TV, light, or tap
    focusedObject = null;
    if (camMode !== 'dollhouse' && (state.phase === 'mystery' || state.phase === 'prologue') && builtWorld.interactables) {
      let bestDist = 2.4;
      const wp = new THREE.Vector3();
      for (const item of builtWorld.interactables) {
        if (item.kind === 'door' || !item.mesh) continue;
        item.mesh.getWorldPosition(wp);
        if (Math.abs(wp.y - gState.pos.y) > 1.8) continue;
        const d = Math.hypot(wp.x - gState.pos.x, wp.z - gState.pos.z);
        if (d < bestDist) {
          bestDist = d;
          focusedObject = item;
        }
      }
    }
    if (focusedObject) {
      const verb =
        focusedObject.kind === 'door' || focusedObject.kind === 'drawer' || focusedObject.kind === 'cupboard'
          ? focusedObject.open ? 'Close' : 'Open'
          : focusedObject.kind === 'phone'
          ? 'Inspect'
          : focusedObject.kind === 'diary' || focusedObject.kind === 'note'
          ? 'Read'
          : focusedObject.on ? 'Switch Off' : 'Switch On';
      promptEl.style.display = 'inline-flex';
      promptEl.textContent = `[E / Tap] ${verb} ${focusedObject.label}`;
    } else {
      promptEl.style.display = 'none';
    }

    // STAGE2_FLOOR_MINIMAP: Floor-aware 2D Minimap (F1: 1A/1B/Lobby/Garden, F2: 2A/2B/Corridor)
    if (mmCtx) {
      const onFloor2 = gState.pos.y >= 3.4;
      mmCtx.fillStyle = '#0d1528';
      mmCtx.fillRect(0, 0, 136, 136);
      const mapX = (wx) => 38 + wx * 3.6;
      const mapZ = (wz) => 44 + wz * 3.6;

      // West & East Flats on active floor
      mmCtx.fillStyle = '#24334d';
      mmCtx.fillRect(mapX(-6.5), mapZ(-5.5), 13 * 3.6, 7 * 3.6);
      mmCtx.fillRect(mapX(6.9), mapZ(-5.5), 13 * 3.6, 7 * 3.6);

      // Lobby / Corridor
      mmCtx.fillStyle = '#332e42';
      mmCtx.fillRect(mapX(-6.5), mapZ(1.5), 26.4 * 3.6, (onFloor2 ? 3.0 : 6.0) * 3.6);

      // Garden (Floor 1 only)
      if (!onFloor2) {
        mmCtx.fillStyle = '#1b3829';
        mmCtx.fillRect(mapX(-6.5), mapZ(7.5), 26.4 * 3.6, 8.5 * 3.6);
      }

      // Floor label
      mmCtx.fillStyle = '#a6b4cc';
      mmCtx.font = 'bold 10px sans-serif';
      mmCtx.fillText(onFloor2 ? 'FLOOR 2 (2A · 2B)' : 'FLOOR 1 (1A · 1B)', 8, 14);

      // Tenants on active floor
      tenantRigs.forEach((r) => {
        if (!r.group.visible) return;
        const tOnF2 = r.group.position.y >= 2.5;
        if (tOnF2 !== onFloor2) return;
        mmCtx.fillStyle = '#f6b96b';
        mmCtx.beginPath();
        mmCtx.arc(mapX(r.group.position.x), mapZ(r.group.position.z), 3, 0, Math.PI * 2);
        mmCtx.fill();
      });

      // Ghost dot
      mmCtx.fillStyle = '#6ff2e3';
      mmCtx.beginPath();
      mmCtx.arc(mapX(gState.pos.x), mapZ(gState.pos.z), 3.8, 0, Math.PI * 2);
      mmCtx.fill();
    }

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
        const walkProg = Math.min(1, (90 - (state.timeLeft || 0)) / 10);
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

    // AUTO_HIDE_BLOCKING_WALLS: Hide any wall sitting between the camera and the player
    if (builtWorld.wallMeshes) {
      for (let i = 0; i < builtWorld.wallMeshes.length; i++) {
        builtWorld.wallMeshes[i].visible = true;
      }
      if (camMode !== 'dollhouse') {
        const gp = camCtrl.getGhostState().pos;
        const camPos = camera.position;
        const targets = [
          new THREE.Vector3(gp.x, gp.y - 0.1, gp.z),
          new THREE.Vector3(gp.x + 0.4, gp.y - 0.1, gp.z),
          new THREE.Vector3(gp.x - 0.4, gp.y - 0.1, gp.z),
          new THREE.Vector3(gp.x, gp.y - 0.1, gp.z + 0.4),
          new THREE.Vector3(gp.x, gp.y - 0.1, gp.z - 0.4),
        ];
        const dir = new THREE.Vector3();
        for (const tgt of targets) {
          dir.subVectors(tgt, camPos);
          const dist = dir.length();
          if (dist < 0.2) continue;
          dir.divideScalar(dist);
          raycaster.set(camPos, dir);
          raycaster.far = Math.max(0.1, dist - 0.25);
          const hits = raycaster.intersectObjects(builtWorld.wallMeshes, false);
          for (const h of hits) {
            h.object.visible = false;
          }
        }
        raycaster.far = Infinity;
      }
    }

    effects.update(dt);
    renderer.render(scene, camera);
  }

  return {
    render,
    applyGraphics,
    triggerPowerFX,
    rebuildBuilding,
    setJoystick: (x, y) => camCtrl.setJoystick(x, y),
    setVertical: (dir, active) => camCtrl.setVertical(dir, active),
    interactFocused: () => interactWithObject(focusedObject),
    clearMoveInputs: () => camCtrl.clearMoveInputs(),
    resetCamera: () => camCtrl.resetView(),
  };
}
