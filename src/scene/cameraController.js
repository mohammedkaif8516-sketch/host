// PHASE9_POV_CAMERA_CONTROLLER
import * as THREE from 'three';

export function createCameraController(camera, domElement, onTap) {
  let mode = 'pov'; // 'pov' | 'dollhouse'

  // Dollhouse state
  const target = new THREE.Vector3(0, 3.3, 0);
  let distance = 15.5;
  const minDist = 8.5;
  const maxDist = 38;

  // First-Person Ghost POV state
  const povPos = new THREE.Vector3(0, 1.85, 3.85);
  let yaw = 0; // 0 looks straight into -Z (into the flats)
  let pitch = -0.06;
  let bobClock = 0;

  const keys = new Set();
  const touchMove = { forward: false, back: false, left: false, right: false, up: false, down: false };
  let ridePos = null;
  let onDismount = null;

  const pointers = new Map();
  let isDragging = false;
  let movedDist = 0;
  let prevMid = null;
  let prevPinchDist = null;

  function applyCamera() {
    if (mode === 'pov') {
      povPos.x = THREE.MathUtils.clamp(povPos.x, -16, 16);
      povPos.y = THREE.MathUtils.clamp(povPos.y, -7.2, 16.5);
      povPos.z = THREE.MathUtils.clamp(povPos.z, -2.2, 14);
      pitch = THREE.MathUtils.clamp(pitch, -1.15, 1.15);

      const bobY = Math.sin(bobClock * 2.4) * 0.045;
      camera.position.set(povPos.x, povPos.y + bobY, povPos.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.rotation.z = 0;
      return;
    }

    target.x = THREE.MathUtils.clamp(target.x, -14, 14);
    target.y = THREE.MathUtils.clamp(target.y, -6.5, 14.5);
    distance = THREE.MathUtils.clamp(distance, minDist, maxDist);
    camera.position.set(target.x, target.y + 1.4, distance);
    camera.lookAt(target);
  }

  function getPointerStats() {
    const pts = Array.from(pointers.values());
    if (pts.length === 1) {
      return { mid: { x: pts[0].x, y: pts[0].y }, pinch: null };
    }
    const mid = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
    return { mid, pinch: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
  }

  domElement.addEventListener('pointerdown', (e) => {
    domElement.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    isDragging = true;
    movedDist = 0;
    const stats = getPointerStats();
    prevMid = stats.mid;
    prevPinchDist = stats.pinch;
  });

  domElement.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const stats = getPointerStats();

    if (prevMid) {
      const dx = stats.mid.x - prevMid.x;
      const dy = stats.mid.y - prevMid.y;
      movedDist += Math.hypot(dx, dy);

      if (mode === 'pov') {
        yaw -= dx * 0.0045;
        pitch -= dy * 0.0038;
      } else {
        const panSpeed = distance * 0.0014;
        target.x -= dx * panSpeed;
        target.y += dy * panSpeed;
      }
    }

    if (mode === 'dollhouse' && stats.pinch !== null && prevPinchDist !== null) {
      distance += (prevPinchDist - stats.pinch) * 0.035;
    }

    prevMid = stats.mid;
    prevPinchDist = stats.pinch;
    applyCamera();
  });

  function endPointer(e) {
    const wasSingleTap = pointers.size === 1 && movedDist < 9;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      isDragging = false;
      prevMid = null;
      prevPinchDist = null;
      if (wasSingleTap) {
        onTap(e.clientX, e.clientY);
      }
    } else {
      const stats = getPointerStats();
      prevMid = stats.mid;
      prevPinchDist = stats.pinch;
    }
  }

  domElement.addEventListener('pointerup', endPointer);
  domElement.addEventListener('pointercancel', endPointer);

  domElement.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (mode === 'pov') {
        const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        povPos.addScaledVector(fwd, -e.deltaY * 0.006);
      } else {
        distance += e.deltaY * 0.012;
      }
      applyCamera();
    },
    { passive: false }
  );

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    keys.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  function setMode(nextMode) {
    const clean = nextMode === 'dollhouse' ? 'dollhouse' : 'pov';
    if (clean !== mode) {
      mode = clean;
      applyCamera();
    }
  }

  function setMoveInput(dir, active) {
    if (dir in touchMove) touchMove[dir] = Boolean(active);
  }

  function setRidePos(vec3, dismountCb = null) {
    ridePos = vec3;
    onDismount = dismountCb;
  }

  function update(dt) {
    if (mode !== 'pov') return;
    bobClock += dt;

    const moving =
      keys.has('KeyW') ||
      keys.has('ArrowUp') ||
      touchMove.forward ||
      keys.has('KeyS') ||
      keys.has('ArrowDown') ||
      touchMove.back ||
      keys.has('KeyD') ||
      keys.has('ArrowRight') ||
      touchMove.right ||
      keys.has('KeyA') ||
      keys.has('ArrowLeft') ||
      touchMove.left ||
      keys.has('KeyE') ||
      keys.has('PageUp') ||
      touchMove.up ||
      keys.has('KeyQ') ||
      keys.has('PageDown') ||
      touchMove.down;

    if (ridePos) {
      if (moving) {
        ridePos = null;
        onDismount?.();
      } else {
        povPos.x += (ridePos.x - povPos.x) * Math.min(1, dt * 8);
        povPos.y += (ridePos.y + 0.35 - povPos.y) * Math.min(1, dt * 10);
        povPos.z += (ridePos.z + 0.15 - povPos.z) * Math.min(1, dt * 8);
        applyCamera();
        return;
      }
    }

    const speed = 5.2 * dt;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));

    if (keys.has('KeyW') || keys.has('ArrowUp') || touchMove.forward) povPos.addScaledVector(fwd, speed);
    if (keys.has('KeyS') || keys.has('ArrowDown') || touchMove.back) povPos.addScaledVector(fwd, -speed);
    if (keys.has('KeyD') || keys.has('ArrowRight') || touchMove.right) povPos.addScaledVector(right, speed);
    if (keys.has('KeyA') || keys.has('ArrowLeft') || touchMove.left) povPos.addScaledVector(right, -speed);
    if (keys.has('KeyE') || keys.has('PageUp') || touchMove.up) povPos.y += 4.2 * dt;
    if (keys.has('KeyQ') || keys.has('PageDown') || touchMove.down) povPos.y -= 4.2 * dt;

    applyCamera();
  }

  applyCamera();
  return { applyCamera, setMode, setMoveInput, setRidePos, update, isDragging: () => isDragging };
}
