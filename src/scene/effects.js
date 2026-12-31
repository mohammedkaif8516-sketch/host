import * as THREE from 'three';

// Translucent glowing ghost FX: creak ripples, icy frost rings, and levitating furniture.

export function createEffectsManager(scene) {
  const active = [];

  function spawnCreak(pos) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.36, 18),
      new THREE.MeshBasicMaterial({
        color: 0x6ff2e3,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y - 1.2, pos.z + 0.2);
    scene.add(ring);
    active.push({ type: 'ring', mesh: ring, age: 0, life: 0.9 });
  }

  function spawnColdSpot(pos) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.45, 20),
      new THREE.MeshBasicMaterial({
        color: 0x9ae8ff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(pos.x, pos.y - 1.25, pos.z + 0.15);
    scene.add(disc);
    active.push({ type: 'frost', mesh: disc, age: 0, life: 2.2 });
  }

  function spawnMoveProp(propMesh, fallbackPos) {
    if (propMesh) {
      active.push({
        type: 'levitate',
        mesh: propMesh,
        baseY: propMesh.position.y,
        baseRotY: propMesh.rotation.y,
        age: 0,
        life: 1.15,
      });
    } else {
      spawnCreak(fallbackPos);
    }
  }

  function update(dt) {
    for (let i = active.length - 1; i >= 0; i--) {
      const fx = active[i];
      fx.age += dt;
      const t = Math.min(1, fx.age / fx.life);

      if (fx.type === 'ring') {
        fx.mesh.scale.setScalar(1 + t * 3.8);
        fx.mesh.material.opacity = (1 - t) * 0.85;
      } else if (fx.type === 'frost') {
        fx.mesh.scale.setScalar(0.6 + Math.sin(t * Math.PI) * 0.55);
        fx.mesh.material.opacity = Math.sin(t * Math.PI) * 0.62;
      } else if (fx.type === 'levitate') {
        fx.mesh.position.y = fx.baseY + Math.sin(t * Math.PI) * 0.55;
        fx.mesh.rotation.y = fx.baseRotY + Math.sin(t * Math.PI * 2) * 0.35;
      }

      if (fx.age >= fx.life) {
        if (fx.type === 'levitate') {
          fx.mesh.position.y = fx.baseY;
          fx.mesh.rotation.y = fx.baseRotY;
        } else {
          scene.remove(fx.mesh);
          fx.mesh.geometry.dispose();
          fx.mesh.material.dispose();
        }
        active.splice(i, 1);
      }
    }
  }

  return { spawnCreak, spawnColdSpot, spawnMoveProp, update };
}
