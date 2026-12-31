import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { buildDollhouse, getFlatWorldCenter, ROOM_H, WALL_T } from './building.js';
import { createTenantMesh } from './tenantMesh.js';
import { createEffectsManager } from './effects.js';
import { createCameraController } from './cameraController.js';

export function createSceneEngine(canvas, floatingLayer, store, { onSelect }) {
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

  const initialFlats = store.getState().flats;
  const { root: buildingRoot, roomHighlights, propMap } = buildDollhouse(initialFlats);
  scene.add(buildingRoot);

  const effects = createEffectsManager(scene);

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

  createCameraController(camera, canvas, handleTap);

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
    const flat = store.getState().flats.find((f) => f.id === flatId);
    if (!flat) return;
    const pos = getFlatWorldCenter(flat);
    if (powerId === 'creak') effects.spawnCreak(pos);
    else if (powerId === 'cold_spot') effects.spawnColdSpot(pos);
    else if (powerId === 'move_object') {
      const prop = propId ? propMap.get(propId) : Array.from(propMap.values()).find((p) => p.userData.flatId === flatId);
      effects.spawnMoveProp(prop, pos);
    }
  }

  const projVec = new THREE.Vector3();

  function render(dt) {
    const state = store.getState();

    // Update room highlights
    roomHighlights.forEach((hl, fid) => {
      hl.visible = fid === state.selectedFlatId;
    });

    // Update tenants & floating badges
    state.tenants.forEach((t) => {
      const rig = tenantRigs.get(t.id);
      const badge = badgeEls.get(t.id);
      if (!rig || !badge) return;

      if (t.evicted) {
        rig.group.visible = false;
        badge.style.display = 'none';
        return;
      }

      rig.group.visible = true;
      const flat = state.flats.find((f) => f.id === t.flatId);
      const center = getFlatWorldCenter(flat);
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
      badge.innerHTML = `
        <div class="badge-name"><span>${t.name.split(' ')[0]}</span><span>${t.flatId}</span></div>
        <div class="mini-bars">
          <div class="mini-bar"><span class="meter-comfort" style="width:${t.meters.comfort}%"></span></div>
          <div class="mini-bar"><span class="meter-fear" style="width:${t.meters.fear}%"></span></div>
          <div class="mini-bar"><span class="meter-suspicion" style="width:${t.meters.suspicion}%"></span></div>
        </div>
      `;
    });

    effects.update(dt);
    renderer.render(scene, camera);
  }

  return { render, applyGraphics, triggerPowerFX };
}
