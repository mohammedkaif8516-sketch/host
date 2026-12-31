import * as THREE from 'three';

// Smooth drag-to-pan and scroll/pinch-to-zoom camera controller for mouse & touch.

export function createCameraController(camera, domElement, onTap) {
  const target = new THREE.Vector3(0, 3.3, 0);
  let distance = 15.5;
  const minDist = 8.5;
  const maxDist = 24;

  const pointers = new Map();
  let isDragging = false;
  let movedDist = 0;
  let prevMid = null;
  let prevPinchDist = null;

  function applyCamera() {
    target.x = THREE.MathUtils.clamp(target.x, -6.5, 6.5);
    target.y = THREE.MathUtils.clamp(target.y, 1.5, 7.2);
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
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return { mid, pinch: Math.hypot(dx, dy) };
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
      const panSpeed = distance * 0.0014;
      target.x -= dx * panSpeed;
      target.y += dy * panSpeed;
    }

    if (stats.pinch !== null && prevPinchDist !== null) {
      const delta = prevPinchDist - stats.pinch;
      distance += delta * 0.035;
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
      distance += e.deltaY * 0.012;
      applyCamera();
    },
    { passive: false }
  );

  applyCamera();
  return { applyCamera, isDragging: () => isDragging };
}
