// EFFORTLESS_ELEVATED_FOLLOW_AND_TAP_WALK
import * as THREE from 'three';

export function createCameraController(camera, domElement, onTap) {
  let mode = 'third'; // 'third' (elevated follow) | 'dollhouse' (full map)
  let colliders = [];

  // NO_VIBRATION_SMOOTH_CAM: Character world position + smoothed camera anchor
  const ghostPos = new THREE.Vector3(0, 1.15, 4.2);
  const smoothPos = ghostPos.clone();
  let camYaw = 0;          // 0 = looking north (-Z) into the hotel suites
  let facingYaw = Math.PI; // direction character body faces
  let camZoom = 7.2;       // elevated follow distance

  // Click/Tap-to-walk target
  let walkTarget = null;

  // 360° Dollhouse Orbit Map state
  const target = new THREE.Vector3(6.5, 2.0, 2.0);
  let mapYaw = 0;
  let mapPitch = 0.82;
  let distance = 26;

  const keys = new Set();
  const joyVec = { x: 0, y: 0 };

  const pointers = new Map();
  let movedDist = 0;
  let prevMid = null;
  let prevPinchDist = null;

  function resolveCollisions(pos, radius = 0.2) {
    const bodyMinY = pos.y - 0.9;
    const bodyMaxY = pos.y + 0.3;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (c.active === false) continue;
        if (bodyMaxY < c.minY || bodyMinY > c.maxY) continue;
        const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq < 1e-8) {
            const penLeft = Math.abs(pos.x - c.minX);
            const penRight = Math.abs(c.maxX - pos.x);
            const penBack = Math.abs(pos.z - c.minZ);
            const penFront = Math.abs(c.maxZ - pos.z);
            const m = Math.min(penLeft, penRight, penBack, penFront);
            if (m === penLeft) pos.x = c.minX - radius;
            else if (m === penRight) pos.x = c.maxX + radius;
            else if (m === penBack) pos.z = c.minZ - radius;
            else pos.z = c.maxZ + radius;
          } else {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          }
        }
      }
    }
  }

  function moveWithCollisions(dx, dz) {
    const total = Math.hypot(dx, dz);
    if (total < 1e-5) return;
    const steps = Math.max(1, Math.ceil(total / 0.1));
    const sx = dx / steps;
    const sz = dz / steps;
    for (let s = 0; s < steps; s++) {
      ghostPos.x += sx;
      ghostPos.z += sz;
      resolveCollisions(ghostPos);
    }
  }

  function applyCamera() {
    ghostPos.x = THREE.MathUtils.clamp(ghostPos.x, -26, 34);
    ghostPos.z = THREE.MathUtils.clamp(ghostPos.z, -20, 26);

    if (mode === 'dollhouse') {
      mapPitch = THREE.MathUtils.clamp(mapPitch, 0.3, 1.4);
      distance = THREE.MathUtils.clamp(distance, 10, 48);
      const ox = Math.sin(mapYaw) * Math.cos(mapPitch) * distance;
      const oy = Math.sin(mapPitch) * distance;
      const oz = Math.cos(mapYaw) * Math.cos(mapPitch) * distance;
      camera.position.set(target.x + ox, target.y + oy, target.z + oz);
      camera.lookAt(target);
      return;
    }

    // Elevated angled 3rd-person follow camera: never gets blocked by tight interior walls
    camZoom = THREE.MathUtils.clamp(camZoom, 4.5, 12.0);
    const pitchAngle = 0.78; // ~45 deg downward view
    const horiz = Math.cos(pitchAngle) * camZoom;
    const vert = Math.sin(pitchAngle) * camZoom;
    const cx = smoothPos.x + Math.sin(camYaw) * horiz;
    const cy = smoothPos.y + vert;
    const cz = smoothPos.z + Math.cos(camYaw) * horiz;

    camera.position.set(cx, cy, cz);
    camera.lookAt(smoothPos.x, smoothPos.y - 0.15, smoothPos.z);
  }

  function getPointerStats() {
    const pts = Array.from(pointers.values());
    if (pts.length === 1) return { mid: { x: pts[0].x, y: pts[0].y }, pinch: null };
    return {
      mid: { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 },
      pinch: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
    };
  }

  domElement.addEventListener('contextmenu', (e) => e.preventDefault());

  domElement.addEventListener('pointerdown', (e) => {
    domElement.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: e.button });
    movedDist = 0;
    const st = getPointerStats();
    prevMid = st.mid;
    prevPinchDist = st.pinch;
  });

  domElement.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: prev.btn });
    const st = getPointerStats();
    if (prevMid) {
      const dx = st.mid.x - prevMid.x;
      const dy = st.mid.y - prevMid.y;
      movedDist += Math.hypot(dx, dy);

      if (mode === 'dollhouse') {
        if (prev.btn === 2) {
          const right = new THREE.Vector3(Math.cos(mapYaw), 0, -Math.sin(mapYaw));
          const fwd = new THREE.Vector3(-Math.sin(mapYaw), 0, -Math.cos(mapYaw));
          target.addScaledVector(right, -dx * 0.03);
          target.addScaledVector(fwd, dy * 0.03);
        } else {
          mapYaw -= dx * 0.006;
          mapPitch += dy * 0.005;
        }
      } else {
        // Horizontal 360° camera rotation around character
        camYaw -= dx * 0.0055;
      }
    }
    if (st.pinch !== null && prevPinchDist !== null) {
      const delta = (prevPinchDist - st.pinch) * 0.04;
      if (mode === 'dollhouse') distance += delta;
      else camZoom += delta * 0.5;
    }
    prevMid = st.mid;
    prevPinchDist = st.pinch;
    applyCamera();
  });

  function endPointer(e) {
    const wasTap = pointers.size === 1 && movedDist < 9;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      prevMid = null;
      prevPinchDist = null;
      if (wasTap) onTap(e.clientX, e.clientY);
    }
  }

  domElement.addEventListener('pointerup', endPointer);
  domElement.addEventListener('pointercancel', endPointer);
  domElement.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (mode === 'dollhouse') distance += e.deltaY * 0.018;
      else camZoom += e.deltaY * 0.004;
      applyCamera();
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    joyVec.x = 0;
    joyVec.y = 0;
  });

  function update(dt) {
    if (mode === 'dollhouse') {
      applyCamera();
      return;
    }
    const speed = 6.2 * dt;
    const fwd = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));

    let moveF = Math.abs(joyVec.y) > 0.12 ? -joyVec.y : 0;
    let moveR = Math.abs(joyVec.x) > 0.12 ? joyVec.x : 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    let mx = 0;
    let mz = 0;

    if (Math.hypot(moveF, moveR) > 0.12) {
      walkTarget = null;
      const len = Math.hypot(moveF, moveR);
      mx = ((fwd.x * moveF + right.x * moveR) / len) * speed;
      mz = ((fwd.z * moveF + right.z * moveR) / len) * speed;
    } else if (walkTarget) {
      const dx = walkTarget.x - ghostPos.x;
      const dz = walkTarget.z - ghostPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.32) {
        walkTarget = null;
      } else {
        const step = Math.min(dist, speed);
        mx = (dx / dist) * step;
        mz = (dz / dist) * step;
      }
    }

    const intended = Math.hypot(mx, mz);
    if (intended > 0.001) {
      const beforeX = ghostPos.x;
      const beforeZ = ghostPos.z;
      moveWithCollisions(mx, mz);
      const actual = Math.hypot(ghostPos.x - beforeX, ghostPos.z - beforeZ);
      if (actual > 0.004) {
        facingYaw = Math.atan2(ghostPos.x - beforeX, ghostPos.z - beforeZ);
      }
      // Cancel tap-to-walk immediately if blocked so we never vibrate against a collider
      if (walkTarget && actual < intended * 0.3) {
        walkTarget = null;
      }
    }

    smoothPos.lerp(ghostPos, Math.min(1, dt * 14));

    // Smoothly climb the Lobby Grand Staircase between Floor 1 and Floor 2
    if (ghostPos.x > -6.3 && ghostPos.x < -4.0 && ghostPos.z >= 1.6 && ghostPos.z <= 6.4) {
      const stairT = THREE.MathUtils.clamp((6.2 - ghostPos.z) / 4.2, 0, 1);
      const targetStairY = 1.15 + stairT * 3.6;
      ghostPos.y += (targetStairY - ghostPos.y) * Math.min(1, dt * 12);
    } else {
      const groundedY = ghostPos.y > 3.0 && ghostPos.z < 4.5 ? 4.75 : 1.15;
      ghostPos.y += (groundedY - ghostPos.y) * Math.min(1, dt * 14);
    }

    applyCamera();
  }

  applyCamera();
  return {
    setColliders: (list) => (colliders = list || []),
    setFlightEnabled: () => {},
    walkTo: (x, z) => {
      walkTarget = { x, z };
    },
    setMode: (m) => {
      mode = m === 'dollhouse' ? 'dollhouse' : 'third';
      applyCamera();
    },
    setJoystick: (x, y) => {
      joyVec.x = x;
      joyVec.y = y;
    },
    setVertical: () => {},
    clearMoveInputs: () => {
      joyVec.x = 0;
      joyVec.y = 0;
    },
    resetView: () => {
      ghostPos.set(0, 1.15, 4.2);
      smoothPos.copy(ghostPos);
      camYaw = 0;
      facingYaw = Math.PI;
      camZoom = 7.2;
      walkTarget = null;
      applyCamera();
    },
    getGhostState: () => ({ pos: ghostPos, yaw: facingYaw }),
    update,
  };
}
