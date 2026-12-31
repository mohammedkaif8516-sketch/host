// STAGE1_3D_PHYSICAL_TENANT
import * as THREE from 'three';

const FLAT1A_SPOTS = {
  living_tv: { x: 0, z: -1.4, activity: 'watch_tv', facing: Math.PI },
  kitchen_cook: { x: 5.2, z: -1.4, activity: 'cook', facing: Math.PI * 0.5 },
  kitchen_eat: { x: 4.3, z: 0.75, activity: 'eat', facing: Math.PI },
  bedroom_sleep: { x: -5.3, z: -3.6, activity: 'sleep', facing: 0 },
  bedroom_work: { x: -4.6, z: 0.1, activity: 'work', facing: 0 },
  living_clean: { x: -1.2, z: -2.4, activity: 'clean', facing: 0.5 },
  living_call: { x: 1.4, z: -2.0, activity: 'answer_call', facing: -0.6 },
};

const ACTIVITY_ORDER = ['living_tv', 'kitchen_cook', 'kitchen_eat', 'living_call', 'bedroom_work', 'living_clean', 'bedroom_sleep'];

export function createTenantMesh(tenantData) {
  const { skin, hair, shirt, pants, accent } = tenantData.appearance;
  const group = new THREE.Group();
  group.userData = { tenantId: tenantData.id };

  const mat = (color) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.78 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.56, 0.26), mat(shirt));
  torso.position.y = 0.86;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.28), mat(accent));
  collar.position.y = 1.12;
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), mat(skin));
  head.position.y = 1.38;
  const hairMesh = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), mat(hair));
  hairMesh.position.y = 1.42;

  const legGeo = new THREE.BoxGeometry(0.14, 0.52, 0.15);
  const leftLeg = new THREE.Mesh(legGeo, mat(pants));
  leftLeg.position.set(-0.12, 0.28, 0);
  const rightLeg = new THREE.Mesh(legGeo, mat(pants));
  rightLeg.position.set(0.12, 0.28, 0);

  const armGeo = new THREE.BoxGeometry(0.11, 0.44, 0.11);
  const leftArm = new THREE.Mesh(armGeo, mat(shirt));
  leftArm.position.set(-0.3, 0.88, 0);
  const rightArm = new THREE.Mesh(armGeo, mat(shirt));
  rightArm.position.set(0.3, 0.88, 0);

  // Handheld prop (phone / spatula) attached to right hand
  const handProp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.04), mat(0x1f2937));
  handProp.position.set(0, -0.22, 0.06);
  handProp.visible = false;
  rightArm.add(handProp);

  group.add(torso, collar, head, hairMesh, leftLeg, rightLeg, leftArm, rightArm);
  group.scale.setScalar(0.62);

  let posX = null;
  let posZ = -1.4;
  let spotIdx = 0;
  let dwellTimer = 6.0;
  let animPhase = Math.random() * 6;
  let reactTimer = 0;
  let reactType = null; // 'flinch' | 'investigate' | 'look'
  let reactTarget = null;

  function triggerReaction(type, targetPos) {
    reactType = type;
    reactTimer = type === 'investigate' ? 5.0 : 2.6;
    reactTarget = targetPos ? targetPos.clone() : null;
  }

  function update(dt, mood, roomCenterX, roomBaseY, roomZ, doorsMap = null) {
    animPhase += dt * 5.0;
    group.rotation.set(0, group.rotation.y, 0);
    head.rotation.set(0, 0, 0);
    leftArm.rotation.set(0, 0, 0);
    rightArm.rotation.set(0, 0, 0);
    leftLeg.rotation.set(0, 0, 0);
    rightLeg.rotation.set(0, 0, 0);
    handProp.visible = false;
    group.position.y = roomBaseY;

    // STAGE2_ALL_TENANTS_AI: Initialize tenant inside their own flat origin
    const ox = roomCenterX;
    if (posX === null) posX = ox;

    if (reactTimer > 0) {
      reactTimer -= dt;
      if (reactType === 'flinch') {
        group.position.set(posX, roomBaseY + Math.abs(Math.sin(animPhase * 2.5)) * 0.16, posZ);
        leftArm.rotation.z = 2.2;
        rightArm.rotation.z = -2.2;
        return;
      }
      if (reactType === 'investigate' && reactTarget) {
        const dx = reactTarget.x - posX;
        const dz = reactTarget.z - posZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.75) {
          posX += (dx / dist) * dt * 1.45;
          posZ += (dz / dist) * dt * 1.45;
          group.rotation.y = Math.atan2(dx, dz);
          leftLeg.rotation.x = Math.sin(animPhase) * 0.5;
          rightLeg.rotation.x = -Math.sin(animPhase) * 0.5;
        } else {
          head.rotation.y = Math.sin(animPhase * 0.8) * 0.5;
        }
        group.position.set(posX, roomBaseY, posZ);
        return;
      }
    }

    const spotKey = tenantData.id === 'mira' ? 'living_call' : ACTIVITY_ORDER[spotIdx % ACTIVITY_ORDER.length];
    const spot = FLAT1A_SPOTS[spotKey];
    const goalX = ox + spot.x;
    const goalZ = spot.z;
    const bedDoor = doorsMap?.get(`${tenantData.flatId || '1A'}_bedroom_door`);

    // Waypoint routing through doorway hubs relative to this flat's origin
    let tx = goalX;
    let tz = goalZ;
    if (posX < ox - 3.0 && goalX > ox - 3.0) {
      tx = ox - 2.6;
      tz = -1.0;
      if (bedDoor) bedDoor.open = true;
    } else if (posX > ox - 3.0 && goalX < ox - 3.0 && Math.abs(posZ - -1.0) > 0.6) {
      tx = ox - 2.6;
      tz = -1.0;
      if (bedDoor) bedDoor.open = true;
    } else if (posX > ox + 3.0 && goalX < ox + 3.0 && Math.abs(posZ - -0.9) > 0.6) {
      tx = ox + 2.6;
      tz = -0.9;
    } else if (posX < ox + 3.0 && goalX > ox + 3.0 && Math.abs(posZ - -0.9) > 0.6) {
      tx = ox + 2.6;
      tz = -0.9;
    }

    const dx = tx - posX;
    const dz = tz - posZ;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.16) {
      const step = Math.min(dist, dt * 1.35);
      posX += (dx / dist) * step;
      posZ += (dz / dist) * step;
      group.rotation.y = Math.atan2(dx, dz);
      leftLeg.rotation.x = Math.sin(animPhase) * 0.5;
      rightLeg.rotation.x = -Math.sin(animPhase) * 0.5;
      leftArm.rotation.x = -Math.sin(animPhase) * 0.35;
      rightArm.rotation.x = Math.sin(animPhase) * 0.35;
      group.position.set(posX, roomBaseY, posZ);
      return;
    }

    // Arrived at spot — perform physical activity
    dwellTimer -= dt;
    if (dwellTimer <= 0) {
      spotIdx = (spotIdx + 1) % ACTIVITY_ORDER.length;
      dwellTimer = 8.0;
    }

    group.rotation.y = spot.facing;
    group.position.set(posX, roomBaseY, posZ);

    if (spot.activity === 'sleep') {
      group.rotation.x = -Math.PI / 2;
      group.position.set(ox - 5.3, roomBaseY + 0.65, -3.6);
    } else if (spot.activity === 'watch_tv' || spot.activity === 'eat') {
      group.position.y = roomBaseY - 0.15;
      leftLeg.rotation.x = -1.2;
      rightLeg.rotation.x = -1.2;
      if (spot.activity === 'eat') rightArm.rotation.x = -0.9 + Math.sin(animPhase) * 0.35;
    } else if (spot.activity === 'cook' || spot.activity === 'clean' || spot.activity === 'work') {
      rightArm.rotation.x = -1.0 + Math.sin(animPhase * 1.4) * 0.35;
      leftArm.rotation.x = -0.6;
      handProp.visible = spot.activity === 'cook';
    } else if (spot.activity === 'answer_call') {
      rightArm.rotation.x = -2.1;
      rightArm.rotation.z = -0.35;
      handProp.visible = true;
    }
  }

  return { group, update, triggerReaction };
}
