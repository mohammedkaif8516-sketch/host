// STAGE2B_ROAM_360_CAMERA
import * as THREE from 'three';

export function createCameraController(camera, domElement, onTap) {
  let mode = 'pov'; // 'pov' | 'third' | 'dollhouse'
  let colliders = [];

  // Ghost world position (starts outside Front Gate facing the Mansion)
  const ghostPos = new THREE.Vector3(0, 1.65, 18.2);
  let yaw = 0;
  let pitch = -0.05;
  let bobClock = 0;

  // 360° Dollhouse Orbit Map state
  const target = new THREE.Vector3(6.5, 2.0, 2.0);
  let mapYaw = 0;
  let mapPitch = 0.78;
  let distance = 26;

  const keys = new Set();
  const joyVec = { x: 0, y: 0, up: false, down: false };

  const pointers = new Map();
  let movedDist = 0;
  let prevMid = null;
  let prevPinchDist = null;

  function resolveCollisions(pos, radius = 0.34) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.active === false) continue;
      if (pos.y < c.minY - 0.2 || pos.y > c.maxY + 0.2) continue;
      const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq) || 0.0001;
        const push = radius - dist;
        pos.x += (dx / dist) * push;
        pos.z += (dz / dist) * push;
      }
    }
  }

  function applyCamera() {
    // Wide 360° estate bounds (front, sides, back balconies & roof)
    ghostPos.x = THREE.MathUtils.clamp(ghostPos.x, -28, 36);
    ghostPos.y = THREE.MathUtils.clamp(ghostPos.y, 0.85, 18.0);
    ghostPos.z = THREE.MathUtils.clamp(ghostPos.z, -22, 28);
    pitch = THREE.MathUtils.clamp(pitch, -1.48, 1.48);

    const bob = Math.sin(bobClock * 2.6) * 0.04;

    if (mode === 'pov') {
      camera.position.set(ghostPos.x, ghostPos.y + bob, ghostPos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.rotation.z = 0;
      return;
    }

    if (mode === 'third') {
      const cosP = Math.cos(pitch * 0.55);
      const back = new THREE.Vector3(Math.sin(yaw) * cosP, -Math.sin(pitch * 0.55), Math.cos(yaw) * cosP);
      let armDist = 2.7;
      const testPos = new THREE.Vector3();
      for (let step = 0.4; step <= 2.7; step += 0.25) {
        testPos.set(ghostPos.x + back.x * step, ghostPos.y + 0.5 + back.y * step, ghostPos.z + back.z * step);
        const bx = testPos.x;
        const bz = testPos.z;
        resolveCollisions(testPos, 0.24);
        if (Math.hypot(testPos.x - bx, testPos.z - bz) > 0.02) {
          armDist = Math.max(0.55, step - 0.25);
          break;
        }
      }
      camera.position.set(
        ghostPos.x + back.x * armDist,
        Math.max(0.5, ghostPos.y + 0.5 + back.y * armDist + bob),
        ghostPos.z + back.z * armDist
      );
      camera.lookAt(ghostPos.x, ghostPos.y + 0.15, ghostPos.z);
      return;
    }

    // 360° Orbit Dollhouse Map View
    mapPitch = THREE.MathUtils.clamp(mapPitch, 0.22, 1.45);
    distance = THREE.MathUtils.clamp(distance, 10, 48);
    const ox = Math.sin(mapYaw) * Math.cos(mapPitch) * distance;
    const oy = Math.sin(mapPitch) * distance;
    const oz = Math.cos(mapYaw) * Math.cos(mapPitch) * distance;
    camera.position.set(target.x + ox, target.y + oy, target.z + oz);
    camera.lookAt(target);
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
          // Right-drag pans map target
          const right = new THREE.Vector3(Math.cos(mapYaw), 0, -Math.sin(mapYaw));
          const fwd = new THREE.Vector3(-Math.sin(mapYaw), 0, -Math.cos(mapYaw));
          target.addScaledVector(right, -dx * 0.03);
          target.addScaledVector(fwd, dy * 0.03);
        } else {
          // Left/touch drag orbits 360° around the entire mansion
          mapYaw -= dx * 0.006;
          mapPitch += dy * 0.005;
        }
      } else {
        yaw -= dx * 0.005;
        pitch -= dy * 0.004;
      }
    }
    if (mode === 'dollhouse' && st.pinch !== null && prevPinchDist !== null) {
      distance += (prevPinchDist - st.pinch) * 0.045;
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
      if (mode === 'dollhouse') {
        distance += e.deltaY * 0.018;
      } else {
        const cosP = Math.cos(pitch);
        const lookDir = new THREE.Vector3(-Math.sin(yaw) * cosP, Math.sin(pitch), -Math.cos(yaw) * cosP);
        ghostPos.addScaledVector(lookDir, -e.deltaY * 0.006);
        resolveCollisions(ghostPos);
      }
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
    joyVec.up = false;
    joyVec.down = false;
  });

  function update(dt) {
    if (mode === 'dollhouse') {
      applyCamera();
      return;
    }
    bobClock += dt;
    const speed = 5.0 * dt;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    let moveF = -joyVec.y;
    let moveR = joyVec.x;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveF += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveF -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveR += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveR -= 1;

    ghostPos.addScaledVector(fwd, moveF * speed);
    ghostPos.addScaledVector(right, moveR * speed);

    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('PageUp') || joyVec.up) {
      ghostPos.y += 3.6 * dt;
    }
    if (keys.has('KeyQ') || keys.has('PageDown') || joyVec.down) {
      ghostPos.y -= 3.6 * dt;
    }

    // Smoothly climb the Lobby Grand Staircase to Floor 2
    if (ghostPos.x > -6.3 && ghostPos.x < -4.0 && ghostPos.z >= 1.6 && ghostPos.z <= 6.4) {
      const stairT = THREE.MathUtils.clamp((6.2 - ghostPos.z) / 4.2, 0, 1);
      const targetStairY = 1.65 + stairT * 3.6;
      ghostPos.y += (targetStairY - ghostPos.y) * Math.min(1, dt * 10);
    }

    resolveCollisions(ghostPos);
    applyCamera();
  }

  applyCamera();
  return {
    setColliders: (list) => (colliders = list || []),
    setMode: (m) => {
      mode = m === 'third' || m === 'dollhouse' ? m : 'pov';
      applyCamera();
    },
    setJoystick: (x, y) => {
      joyVec.x = x;
      joyVec.y = y;
    },
    setVertical: (dir, active) => {
      if (dir === 'up') joyVec.up = active;
      if (dir === 'down') joyVec.down = active;
    },
    clearMoveInputs: () => {
      joyVec.x = 0;
      joyVec.y = 0;
      joyVec.up = false;
      joyVec.down = false;
    },
    resetView: () => {
      ghostPos.set(0, 1.65, 18.2);
      yaw = 0;
      pitch = -0.05;
      target.set(6.5, 2.0, 2.0);
      mapYaw = 0;
      mapPitch = 0.78;
      distance = 26;
      applyCamera();
    },
    getGhostState: () => ({ pos: ghostPos, yaw }),
    update,
  };
}
