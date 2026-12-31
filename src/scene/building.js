import * as THREE from 'three';

export const ROOM_W = 5.4;
export const ROOM_H = 3.2;
export const ROOM_D = 3.6;
export const WALL_T = 0.18;

export function getFlatWorldCenter(flat, totalCols = 2) {
  const x = (flat.col - (totalCols - 1) * 0.5) * (ROOM_W + WALL_T);
  const y = flat.floor * (ROOM_H + WALL_T) + ROOM_H * 0.5;
  return new THREE.Vector3(x, y, 0);
}

function makeMat(color, roughness = 0.85, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    flatShading: true,
    roughness,
    ...extra,
  });
}

function createProp(type, flatId, idx) {
  const g = new THREE.Group();
  const propId = `${flatId}_${type}_${idx}`;
  g.userData = { interactable: true, type: 'prop', flatId, propId, propKind: type };

  if (type === 'bed') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 1.05), makeMat(0x5a3a29));
    frame.position.y = 0.18;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, 0.96), makeMat(0xf0e6d2));
    mattress.position.y = 0.44;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.24, 0.98), makeMat(0xb84a54));
    blanket.position.set(0.25, 0.46, 0);
    g.add(frame, mattress, blanket);
  } else if (type === 'sofa') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.42, 0.78), makeMat(0x3a6b7e));
    base.position.y = 0.21;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.2), makeMat(0x2f5969));
    back.position.set(0, 0.55, -0.29);
    g.add(base, back);
  } else if (type === 'easel') {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.25, 0.1), makeMat(0x7c5333));
    leg.position.y = 0.62;
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.6, 0.06), makeMat(0xfff5dc));
    canvas.position.set(0, 0.95, 0.08);
    g.add(leg, canvas);
  } else if (type === 'speaker') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, 0.42), makeMat(0x232634));
    box.position.y = 0.48;
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 8), makeMat(0xff5e7e));
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, 0.62, 0.22);
    g.add(box, cone);
  } else if (type === 'bookshelf') {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.36), makeMat(0x6d4730));
    shelf.position.y = 0.75;
    const books = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.32), makeMat(0xd99b43));
    books.position.set(0, 1.05, 0.04);
    g.add(shelf, books);
  } else if (type === 'table') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.7), makeMat(0x8a5b3c));
    top.position.y = 0.62;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.6, 0.18), makeMat(0x5c3c28));
    leg.position.y = 0.3;
    g.add(top, leg);
  } else {
    // Warm floor lamp
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.25, 6), makeMat(0x4b3f35));
    pole.position.y = 0.62;
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.26, 0.34, 7),
      makeMat(0xffd28a, 0.5, { emissive: 0xffa94d, emissiveIntensity: 0.7 })
    );
    shade.position.y = 1.32;
    g.add(pole, shade);
  }

  g.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      c.userData = g.userData;
    }
  });
  return g;
}

export function buildDollhouse(flats, specialZones = {}) {
  const root = new THREE.Group();
  const roomHighlights = new Map();
  const propMap = new Map();
  const roomLights = new Map();

  const maxCol = flats.reduce((m, f) => Math.max(m, f.col), 1) + 1;
  const maxFloor = flats.reduce((m, f) => Math.max(m, f.floor), 1) + 1;

  // Exterior shell / plinth
  const totalW = ROOM_W * maxCol + WALL_T * (maxCol + 1);
  const totalH = ROOM_H * maxFloor + WALL_T * (maxFloor + 1);

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 1.2, 0.7, ROOM_D + 1.2),
    makeMat(0x28324a, 0.92)
  );
  plinth.position.set(0, -0.35, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  // Roof cornice with warm terracotta trim
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 0.7, 0.45, ROOM_D + 0.6),
    makeMat(0x593a3e, 0.88)
  );
  roof.position.set(0, totalH + 0.12, 0);
  roof.castShadow = true;
  root.add(roof);

  // Outer left/right masonry walls
  const sideGeo = new THREE.BoxGeometry(0.32, totalH, ROOM_D + 0.2);
  const sideMat = makeMat(0x3a4259, 0.9);
  const leftOuter = new THREE.Mesh(sideGeo, sideMat);
  leftOuter.position.set(-totalW * 0.5 - 0.08, totalH * 0.5, 0);
  const rightOuter = leftOuter.clone();
  rightOuter.position.x = totalW * 0.5 + 0.08;
  root.add(leftOuter, rightOuter);

  const propOffsets = [
    [-1.65, -0.8],
    [1.55, -0.85],
    [-0.1, -1.15],
    [1.9, 0.55],
  ];

  flats.forEach((flat) => {
    const center = getFlatWorldCenter(flat, maxCol);
    const floorY = center.y - ROOM_H * 0.5;
    const flatGroup = new THREE.Group();
    flatGroup.position.set(center.x, floorY, 0);

    // Floor slab
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W, WALL_T, ROOM_D),
      makeMat(flat.floorColor)
    );
    floor.position.y = WALL_T * 0.5;
    floor.receiveShadow = true;
    floor.userData = { interactable: true, type: 'flat', flatId: flat.id };
    flatGroup.add(floor);

    // Back wall
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W, ROOM_H, WALL_T),
      makeMat(flat.wallColor)
    );
    backWall.position.set(0, ROOM_H * 0.5, -ROOM_D * 0.5);
    backWall.receiveShadow = true;
    backWall.userData = { interactable: true, type: 'flat', flatId: flat.id };
    flatGroup.add(backWall);

    // Moonlit window cutout on back wall
    const windowFrame = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 1.15, 0.08),
      makeMat(0x2d3a5c, 0.3, { emissive: 0x3b6ca8, emissiveIntensity: 0.45 })
    );
    windowFrame.position.set(0, ROOM_H * 0.58, -ROOM_D * 0.5 + 0.08);
    flatGroup.add(windowFrame);

    // Cosy rug
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.03, 1.5),
      makeMat(flat.rugColor, 0.95)
    );
    rug.position.set(0, WALL_T + 0.015, 0.2);
    rug.receiveShadow = true;
    rug.userData = { interactable: true, type: 'flat', flatId: flat.id };
    flatGroup.add(rug);

    // Warm room point light
    const light = new THREE.PointLight(flat.lampColor, 3.6, 8.5, 1.6);
    light.position.set(0, ROOM_H - 0.55, 0.35);
    flatGroup.add(light);
    roomLights.set(flat.id, light);

    // Selection glow frame
    const hlGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(ROOM_W - 0.06, ROOM_H - 0.06, ROOM_D - 0.06));
    const hlMat = new THREE.LineBasicMaterial({ color: 0x6ff2e3, transparent: true, opacity: 0.9 });
    const hl = new THREE.LineSegments(hlGeo, hlMat);
    hl.position.set(0, ROOM_H * 0.5, 0);
    hl.visible = false;
    flatGroup.add(hl);
    roomHighlights.set(flat.id, hl);

    // Furniture props
    flat.props.forEach((kind, idx) => {
      const prop = createProp(kind, flat.id, idx);
      const [px, pz] = propOffsets[idx % propOffsets.length];
      prop.position.set(px, WALL_T, pz);
      flatGroup.add(prop);
      propMap.set(prop.userData.propId, prop);
    });

    root.add(flatGroup);
  });

  // Special Zone: Grand Lobby (below Floor 1)
  if (specialZones.lobby) {
    const lobbyY = -(ROOM_H + WALL_T);
    const lobbyGroup = new THREE.Group();
    lobbyGroup.position.set(0, lobbyY, 0);
    const lFloor = new THREE.Mesh(new THREE.BoxGeometry(totalW, WALL_T, ROOM_D), makeMat(0x5b4c42));
    lFloor.position.y = WALL_T * 0.5;
    lFloor.userData = { interactable: true, type: 'flat', flatId: 'LOBBY' };
    const lBack = new THREE.Mesh(new THREE.BoxGeometry(totalW, ROOM_H, WALL_T), makeMat(0xcbb394));
    lBack.position.set(0, ROOM_H * 0.5, -ROOM_D * 0.5);
    lBack.userData = { interactable: true, type: 'flat', flatId: 'LOBBY' };
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 0.9), makeMat(0x593a28));
    desk.position.set(0, WALL_T + 0.5, -0.4);
    const lLight = new THREE.PointLight(0xffcf87, 3.8, 12, 1.5);
    lLight.position.set(0, ROOM_H - 0.5, 0.4);
    roomLights.set('LOBBY', lLight);
    lobbyGroup.add(lFloor, lBack, desk, lLight);
    root.add(lobbyGroup);
  }

  // Special Zone: Boiler Basement (underground)
  if (specialZones.basement) {
    const baseY = specialZones.lobby ? -(ROOM_H + WALL_T) * 2 : -(ROOM_H + WALL_T);
    const baseGroup = new THREE.Group();
    baseGroup.position.set(0, baseY, 0);
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(totalW, WALL_T, ROOM_D), makeMat(0x2a3140));
    bFloor.position.y = WALL_T * 0.5;
    bFloor.userData = { interactable: true, type: 'flat', flatId: 'BASEMENT' };
    const bBack = new THREE.Mesh(new THREE.BoxGeometry(totalW, ROOM_H, WALL_T), makeMat(0x364054));
    bBack.position.set(0, ROOM_H * 0.5, -ROOM_D * 0.5);
    bBack.userData = { interactable: true, type: 'flat', flatId: 'BASEMENT' };
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.6, 10), makeMat(0x6e473b));
    boiler.position.set(-1.4, WALL_T + 0.8, -0.6);
    const bLight = new THREE.PointLight(0x6ff2e3, 3.0, 11, 1.6);
    bLight.position.set(0, ROOM_H - 0.6, 0.4);
    roomLights.set('BASEMENT', bLight);
    baseGroup.add(bFloor, bBack, boiler, bLight);
    root.add(baseGroup);
  }

  // Special Zone: Roof Terrace (above top floor)
  if (specialZones.roof) {
    const roofGroup = new THREE.Group();
    roofGroup.position.set(0, totalH + 0.35, 0);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 1.4, 10), makeMat(0x4b5d78));
    tank.position.set(totalW * 0.32, 0.7, -0.6);
    const planter = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.7), makeMat(0x4b775c));
    planter.position.set(-totalW * 0.25, 0.22, 0.5);
    const rLight = new THREE.PointLight(0xffe099, 2.8, 12, 1.5);
    rLight.position.set(0, 1.6, 0.4);
    roomLights.set('ROOF', rLight);
    roofGroup.add(tank, planter, rLight);
    root.add(roofGroup);
  }

  // Moonlit city skyline backdrop
  const cityGroup = new THREE.Group();
  const bldgMat = makeMat(0x131d36, 0.95);
  const winMat = new THREE.MeshBasicMaterial({ color: 0xf7d27a });
  for (let i = -8; i <= 8; i++) {
    const h = 4 + ((Math.abs(i * 37) % 9) * 1.15);
    const w = 1.6 + (Math.abs(i * 13) % 3) * 0.5;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 2.2), bldgMat);
    b.position.set(i * 2.3, h * 0.5 - 1.2, -9 - (Math.abs(i) % 3) * 2.2);
    cityGroup.add(b);

    // A couple warm lit windows per distant tower
    for (let r = 0; r < 2; r++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), winMat);
      win.position.set(b.position.x + (r - 0.5) * 0.45, h * 0.55 - r * 0.8, b.position.z + 1.12);
      cityGroup.add(win);
    }
  }

  // Crescent Moon glow
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(1.3, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0xdfe9ff })
  );
  moon.position.set(-9.5, 11.5, -16);
  cityGroup.add(moon);
  root.add(cityGroup);

  return { root, roomHighlights, propMap, roomLights };
}
