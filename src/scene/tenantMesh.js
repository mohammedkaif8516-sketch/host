import * as THREE from 'three';

// Expressive low-poly stylised tenant rig with walk, sit, sleep, scared, and happy animations.

export function createTenantMesh(tenantData) {
  const { skin, hair, shirt, pants, accent } = tenantData.appearance;
  const group = new THREE.Group();
  group.userData = { tenantId: tenantData.id };

  const mat = (color) =>
    new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.78 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.28), mat(shirt));
  torso.position.y = 0.86;
  torso.castShadow = true;
  group.add(torso);

  // Scarf / collar accent
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.3), mat(accent));
  collar.position.y = 1.12;
  group.add(collar);

  // Head
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat(skin));
  head.position.y = 1.38;
  head.castShadow = true;
  group.add(head);

  // Hair cap
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(hair));
  hairMesh.position.y = 1.42;
  group.add(hairMesh);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111522 });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), eyeMat);
  leftEye.position.set(-0.07, 1.39, 0.2);
  const rightEye = leftEye.clone();
  rightEye.position.x = 0.07;
  group.add(leftEye, rightEye);

  // Limbs
  const legGeo = new THREE.BoxGeometry(0.15, 0.52, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, mat(pants));
  leftLeg.position.set(-0.12, 0.28, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, mat(pants));
  rightLeg.position.set(0.12, 0.28, 0);
  rightLeg.castShadow = true;
  group.add(leftLeg, rightLeg);

  const armGeo = new THREE.BoxGeometry(0.12, 0.46, 0.12);
  const leftArm = new THREE.Mesh(armGeo, mat(shirt));
  leftArm.position.set(-0.31, 0.86, 0);
  const rightArm = new THREE.Mesh(armGeo, mat(shirt));
  rightArm.position.set(0.31, 0.86, 0);
  group.add(leftArm, rightArm);

  let walkPhase = Math.random() * Math.PI * 2;
  let patrolDir = 1;
  let localX = 0;

  function update(dt, mood, roomCenterX, roomBaseY, roomZ) {
    walkPhase += dt * (mood === 'scared' ? 14 : 4.2);

    // Reset transforms
    group.rotation.x = 0;
    group.rotation.z = 0;
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    group.position.y = roomBaseY;

    if (mood === 'scared') {
      group.position.y = roomBaseY + Math.abs(Math.sin(walkPhase)) * 0.22;
      leftArm.rotation.z = 2.4;
      rightArm.rotation.z = -2.4;
      head.rotation.y = Math.sin(walkPhase * 1.4) * 0.35;
    } else if (mood === 'happy') {
      group.position.y = roomBaseY + Math.abs(Math.sin(walkPhase * 1.2)) * 0.12;
      leftArm.rotation.z = 0.8 + Math.sin(walkPhase) * 0.3;
      rightArm.rotation.z = -0.8 - Math.sin(walkPhase) * 0.3;
    } else if (mood === 'sit') {
      group.position.y = roomBaseY - 0.18;
      leftLeg.rotation.x = -1.2;
      rightLeg.rotation.x = -1.2;
    } else if (mood === 'sleep') {
      group.rotation.x = -Math.PI / 2;
      group.rotation.y = 0;
      group.position.set(roomCenterX - 1.35, roomBaseY + 0.62, roomZ - 0.55);
      return;
    } else {
      // Gentle walk patrol inside the flat
      group.rotation.z = 0;
      localX += patrolDir * dt * 0.55;
      if (localX > 1.15) patrolDir = -1;
      if (localX < -1.15) patrolDir = 1;
      group.rotation.y = patrolDir > 0 ? Math.PI * 0.18 : -Math.PI * 0.18;
      leftLeg.rotation.x = Math.sin(walkPhase) * 0.45;
      rightLeg.rotation.x = -Math.sin(walkPhase) * 0.45;
      leftArm.rotation.x = -Math.sin(walkPhase) * 0.35;
      rightArm.rotation.x = Math.sin(walkPhase) * 0.35;
    }

    group.position.x = roomCenterX + localX;
    group.position.z = roomZ;
  }

  return { group, update };
}
