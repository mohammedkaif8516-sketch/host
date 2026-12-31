import * as THREE from 'three';

// Translucent glowing ghost FX: creak ripples, icy frost rings, and levitating furniture.

export function createEffectsManager(scene) {
  const active = [];
  let particleScale = 1.0;

  function setParticleScale(scale) {
    particleScale = Math.max(0.2, Number(scale) || 1.0);
  }

  function spawnParticles(pos, color = 0x6ff2e3, baseCount = 10) {
    const count = Math.max(3, Math.round(baseCount * particleScale));
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.08 + Math.random() * 0.06, 0),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
      );
      m.position.set(
        pos.x + (Math.random() - 0.5) * 2.2,
        pos.y - 0.9 + Math.random() * 1.2,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      scene.add(m);
      active.push({
        type: 'particle',
        mesh: m,
        vx: (Math.random() - 0.5) * 0.9,
        vy: 0.7 + Math.random() * 1.1,
        age: 0,
        life: 0.9 + Math.random() * 0.65,
      });
    }
  }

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
      } else if (fx.type === 'particle') {
        fx.mesh.position.x += fx.vx * dt;
        fx.mesh.position.y += fx.vy * dt;
        fx.mesh.rotation.y += dt * 3.5;
        fx.mesh.material.opacity = (1 - t) * 0.9;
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

  function spawnSpectralOrb(pos, color = 0xc484ff, life = 1.4) {
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
    );
    orb.position.set(pos.x, pos.y - 0.1, pos.z + 0.4);
    scene.add(orb);
    active.push({ type: 'ring', mesh: orb, age: 0, life });
  }

  return { spawnCreak, spawnColdSpot, spawnMoveProp, spawnSpectralOrb, spawnParticles, setParticleScale, update };
}
