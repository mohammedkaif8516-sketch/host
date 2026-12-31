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

    // Ceiling slab so 1st-person POV looks like a real room interior
    const ceiling = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W, WALL_T * 0.7, ROOM_D),
      makeMat(0x2a3145, 0.9)
    );
    ceiling.position.y = ROOM_H;
    flatGroup.add(ceiling);

    // Side partition wall with open doorway feel
    const partWall = new THREE.Mesh(
      new THREE.BoxGeometry(WALL_T * 0.85, ROOM_H, ROOM_D * 0.72),
      makeMat(flat.wallColor, 0.88)
    );
    partWall.position.set(ROOM_W * 0.5, ROOM_H * 0.5, -ROOM_D * 0.14);
    flatGroup.add(partWall);

    // PHASE10_HOTEL_3D_ARCHITECTURE: Hotel velvet corridor runner & brass wall sconce
    const runner = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W + WALL_T, 0.03, 0.72),
      makeMat(0x7c1d2e, 0.92)
    );
    runner.position.set(0, WALL_T * 0.86, ROOM_D * 0.5 + 0.68);
    flatGroup.add(runner);

    const sconce = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.1),
      makeMat(0xf6c96b, 0.3, { emissive: 0xf6b96b, emissiveIntensity: 0.85 })
    );
    sconce.position.set(-ROOM_W * 0.44, 1.95, ROOM_D * 0.5 + 0.08);
    flatGroup.add(sconce);

    // Front corridor balcony walkway & railing for POV floating
    const corridor = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W + WALL_T, WALL_T * 0.85, 1.35),
      makeMat(0x3a435a, 0.9)
    );
    corridor.position.set(0, WALL_T * 0.4, ROOM_D * 0.5 + 0.68);
    corridor.receiveShadow = true;
    flatGroup.add(corridor);

    const railBar = new THREE.Mesh(
      new THREE.BoxGeometry(ROOM_W + WALL_T, 0.08, 0.08),
      makeMat(0x242a3a, 0.7)
    );
    railBar.position.set(0, 0.95, ROOM_D * 0.5 + 1.3);
    flatGroup.add(railBar);

    for (let p = -2; p <= 2; p += 2) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.92, 0.07), makeMat(0x242a3a, 0.7));
      post.position.set(p * 1.15, 0.48, ROOM_D * 0.5 + 1.3);
      flatGroup.add(post);
    }

    // PHASE11_DEEP_3D_DETAILS: Crown moulding, baseboard, 3D curtains, chandelier, art & luggage
    const trimMat = makeMat(0x3a2419, 0.8);
    const brassMat = makeMat(0xd4af6a, 0.35, { metalness: 0.45 });

    // Crown moulding & baseboard along back wall
    const crown = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W - 0.08, 0.14, 0.12), trimMat);
    crown.position.set(0, ROOM_H - 0.12, -ROOM_D * 0.5 + 0.1);
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W - 0.08, 0.16, 0.08), trimMat);
    baseboard.position.set(0, WALL_T + 0.08, -ROOM_D * 0.5 + 0.08);
    flatGroup.add(crown, baseboard);

    // 3D Window sill, frame mullions & draped velvet curtains
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.09, 0.22), trimMat);
    sill.position.set(0, 1.02, -ROOM_D * 0.5 + 0.12);
    const curtainMat = makeMat(flat.rugColor, 0.88);
    const curtainL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.45, 0.14), curtainMat);
    curtainL.position.set(-0.88, 1.72, -ROOM_D * 0.5 + 0.14);
    const curtainR = curtainL.clone();
    curtainR.position.x = 0.88;
    const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.05, 8), brassMat);
    curtainRod.rotation.z = Math.PI / 2;
    curtainRod.position.set(0, 2.46, -ROOM_D * 0.5 + 0.16);
    flatGroup.add(sill, curtainL, curtainR, curtainRod);

    // Hanging Brass Chandelier / Ceiling Lamp
    const chanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), brassMat);
    chanRod.position.set(0, ROOM_H - 0.26, 0);
    const chanRing = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 12), brassMat);
    chanRing.rotation.x = Math.PI / 2;
    chanRing.position.set(0, ROOM_H - 0.46, 0);
    const chanShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 0.16, 10),
      makeMat(0xffe1a8, 0.3, { emissive: 0xffc875, emissiveIntensity: 0.75 })
    );
    chanShade.position.set(0, ROOM_H - 0.48, 0);
    flatGroup.add(chanRod, chanRing, chanShade);

    // Framed Hotel Painting on back wall
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.06), brassMat);
    artFrame.position.set(1.55, 1.85, -ROOM_D * 0.5 + 0.08);
    const artCanvas = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.46, 0.07), makeMat(0x2d4059, 0.7));
    artCanvas.position.set(1.55, 1.85, -ROOM_D * 0.5 + 0.085);
    flatGroup.add(artFrame, artCanvas);

    // Vintage Suitcase on Luggage Rack
    const suitcase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 0.34), makeMat(0x6b3e26, 0.75));
    suitcase.position.set(1.65, WALL_T + 0.26, 0.65);
    const rackLeg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.3), trimMat);
    rackLeg.position.set(1.65, WALL_T + 0.06, 0.65);
    flatGroup.add(suitcase, rackLeg);

    // Brass Room Number Plaque on Corridor Side
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.04), brassMat);
    plaque.position.set(-ROOM_W * 0.36, 1.55, ROOM_D * 0.5 + 0.05);
    flatGroup.add(plaque);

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

  // PHASE12B_3D_PARKING_BASEMENT: Comprehensive 3D Underground Parking Garage & Boiler Basement
  {
    const baseY = specialZones.lobby ? -(ROOM_H + WALL_T) * 2 : -(ROOM_H + WALL_T);
    const garageW = totalW + 3.2;
    const garageD = ROOM_D + 2.8;
    const baseGroup = new THREE.Group();
    baseGroup.position.set(0, baseY, 0.5);

    const concreteDark = makeMat(0x222836, 0.95);
    const concreteWall = makeMat(0x2f374a, 0.92);
    const stripeYellow = makeMat(0xe9b44c, 0.7);
    const lineWhite = makeMat(0xdce3f0, 0.8);
    const wheelMat = makeMat(0x14171f, 0.9);
    const glassMat = makeMat(0x527596, 0.25, { metalness: 0.35 });
    const headLightMat = makeMat(0xfff1c1, 0.2, { emissive: 0xffe49c, emissiveIntensity: 0.85 });
    const tailLightMat = makeMat(0xff4d5a, 0.2, { emissive: 0xff3b47, emissiveIntensity: 0.85 });

    // Concrete Floor, Back Wall, Side Walls & Ceiling
    const bFloor = new THREE.Mesh(new THREE.BoxGeometry(garageW, WALL_T, garageD), concreteDark);
    bFloor.position.y = WALL_T * 0.5;
    bFloor.receiveShadow = true;
    bFloor.userData = { interactable: true, type: 'flat', flatId: 'BASEMENT' };

    const bBack = new THREE.Mesh(new THREE.BoxGeometry(garageW, ROOM_H, WALL_T), concreteWall);
    bBack.position.set(0, ROOM_H * 0.5, -garageD * 0.5);
    bBack.userData = { interactable: true, type: 'flat', flatId: 'BASEMENT' };

    const bLeft = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, ROOM_H, garageD), concreteWall);
    bLeft.position.set(-garageW * 0.5, ROOM_H * 0.5, 0);
    const bRight = bLeft.clone();
    bRight.position.x = garageW * 0.5;

    const bCeil = new THREE.Mesh(new THREE.BoxGeometry(garageW, WALL_T * 0.8, garageD), concreteDark);
    bCeil.position.y = ROOM_H;
    baseGroup.add(bFloor, bBack, bLeft, bRight, bCeil);

    // Hazard-Striped Support Pillars & Fluorescent Ceiling Tubes
    const pillarXs = [-garageW * 0.3, 0, garageW * 0.3];
    pillarXs.forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.42, ROOM_H, 0.42), concreteWall);
      pillar.position.set(px, ROOM_H * 0.5, 1.35);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.45), stripeYellow);
      band.position.set(px, 0.85, 1.35);
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.08, 0.14),
        makeMat(0xe6f7ff, 0.2, { emissive: 0xc9eeff, emissiveIntensity: 0.9 })
      );
      tube.position.set(px, ROOM_H - 0.14, 0.1);
      baseGroup.add(pillar, band, tube);
    });

    // Painted Parking Bays & Wheel Stops
    const bayPositions = [-3.6, -1.2, 1.2, 3.6];
    bayPositions.forEach((bx) => {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 2.5), lineWhite);
      divider.position.set(bx - 1.15, WALL_T + 0.01, -0.5);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.18), stripeYellow);
      bumper.position.set(bx, WALL_T + 0.06, -1.55);
      baseGroup.add(divider, bumper);
    });

    // Helper to build a low-poly 3D vehicle
    function make3DCar(colorHex, isSUV = false, isVan = false) {
      const car = new THREE.Group();
      const bodyMat = makeMat(colorHex, 0.42, { metalness: 0.25 });
      const bodyH = isVan ? 0.95 : isSUV ? 0.56 : 0.44;
      const bodyL = isVan ? 2.2 : 2.05;
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.16, bodyH, bodyL), bodyMat);
      chassis.position.y = 0.24 + bodyH * 0.5;
      car.add(chassis);

      if (!isVan) {
        const cabH = isSUV ? 0.48 : 0.4;
        const cabL = isSUV ? 1.35 : 1.05;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.02, cabH, cabL), glassMat);
        cabin.position.set(0, 0.24 + bodyH + cabH * 0.46, -0.1);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, cabL * 0.92), bodyMat);
        roof.position.set(0, 0.24 + bodyH + cabH, -0.1);
        car.add(cabin, roof);
      } else {
        const wind = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.08), glassMat);
        wind.position.set(0, 0.92, bodyL * 0.5 + 0.01);
        car.add(wind);
      }

      // 4 Wheels
      [
        [-0.58, 0.24, 0.65],
        [0.58, 0.24, 0.65],
        [-0.58, 0.24, -0.65],
        [0.58, 0.24, -0.65],
      ].forEach(([wx, wy, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, wy, wz);
        car.add(wheel);
      });

      // Headlights & Taillights
      [-0.38, 0.38].forEach((lx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), headLightMat);
        hl.position.set(lx, 0.48, bodyL * 0.5 + 0.02);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.06), tailLightMat);
        tl.position.set(lx, 0.5, -bodyL * 0.5 - 0.02);
        car.add(hl, tl);
      });
      return car;
    }

    // 1. Vintage Burgundy Hotel Sedan
    const sedan = make3DCar(0x7c1d2e, false, false);
    sedan.position.set(-3.6, WALL_T, -0.45);
    baseGroup.add(sedan);

    // 2. Midnight-Blue Luxury SUV
    const suv = make3DCar(0x213b5c, true, false);
    suv.position.set(-1.2, WALL_T, -0.45);
    baseGroup.add(suv);

    // 3. Silver Hotel Delivery Van
    const van = make3DCar(0x9aa5b8, false, true);
    van.position.set(1.2, WALL_T, -0.4);
    baseGroup.add(van);

    // 4. Classic Scooter parked in Bay 4
    const scooter = new THREE.Group();
    const scBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.95), makeMat(0x2a9d8f, 0.4));
    scBody.position.y = 0.42;
    const scHandle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.08), makeMat(0xd4af6a));
    scHandle.position.set(0, 0.88, 0.32);
    const scW1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 8), wheelMat);
    scW1.rotation.z = Math.PI / 2;
    scW1.position.set(0, 0.18, 0.38);
    const scW2 = scW1.clone();
    scW2.position.z = -0.38;
    scooter.add(scBody, scHandle, scW1, scW2);
    scooter.position.set(3.4, WALL_T, -0.45);
    scooter.rotation.y = 0.25;
    baseGroup.add(scooter);

    // Boiler & Storage Corner (left rear) + Overhead Pipe + Glowing EXIT Sign
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.55, 10), makeMat(0x7c4a3a, 0.6));
    boiler.position.set(-garageW * 0.43, WALL_T + 0.78, -1.5);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, garageW * 0.85, 8), makeMat(0x525d73, 0.5));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, ROOM_H - 0.32, -garageD * 0.42);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.65, 0.65), makeMat(0x7a5638, 0.9));
    crate.position.set(garageW * 0.42, WALL_T + 0.33, -1.6);
    const exitSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.22, 0.08),
      makeMat(0x38ff8c, 0.2, { emissive: 0x38ff8c, emissiveIntensity: 0.95 })
    );
    exitSign.position.set(garageW * 0.35, ROOM_H - 0.48, -garageD * 0.5 + 0.18);
    baseGroup.add(boiler, pipe, crate, exitSign);

    // Sloped Concrete Vehicle Access Ramp on Right Side
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 4.4), concreteWall);
    ramp.position.set(garageW * 0.5 - 1.35, 1.05, 2.2);
    ramp.rotation.x = -0.38;
    baseGroup.add(ramp);

    // Basement Lighting (brighter spectral teal when Wine & Boiler Cellar is unlocked)
    const bLight = new THREE.PointLight(specialZones.basement ? 0x6ff2e3 : 0xdceeff, specialZones.basement ? 3.8 : 3.0, 16, 1.4);
    bLight.position.set(0, ROOM_H - 0.5, 0.8);
    roomLights.set('BASEMENT', bLight);
    baseGroup.add(bLight);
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

  // PHASE9_ELEVATOR_AND_3D_DETAILS
  // Working 3D Elevator Shaft & Animated Cab (East Side) + 3D Stairwell Tower (West Side)
  const lowestY = specialZones.basement
    ? -(ROOM_H + WALL_T) * (specialZones.lobby ? 2 : 1)
    : specialZones.lobby
    ? -(ROOM_H + WALL_T)
    : 0;
  const highestFloorIdx = maxFloor - 1;
  const shaftFloors = [];
  if (specialZones.basement) shaftFloors.push(lowestY);
  if (specialZones.lobby) shaftFloors.push(-(ROOM_H + WALL_T));
  for (let fl = 0; fl <= highestFloorIdx; fl++) {
    shaftFloors.push(fl * (ROOM_H + WALL_T));
  }
  const shaftH = totalH - lowestY + 0.5;
  const shaftCenterY = lowestY + shaftH * 0.5;
  const shaftX = totalW * 0.5 + 1.35;

  // Elevator steel frame & glass shaft
  const shaftGroup = new THREE.Group();
  const railMat = makeMat(0x2d374d, 0.5, { metalness: 0.4 });
  [
    [-0.95, -0.95],
    [0.95, -0.95],
    [-0.95, 0.95],
    [0.95, 0.95],
  ].forEach(([rx, rz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.14, shaftH, 0.14), railMat);
    pillar.position.set(shaftX + rx, shaftCenterY, rz);
    shaftGroup.add(pillar);
  });

  const shaftGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.85, shaftH, 1.85),
    new THREE.MeshStandardMaterial({
      color: 0x6ff2e3,
      transparent: true,
      opacity: 0.14,
      roughness: 0.2,
    })
  );
  shaftGlass.position.set(shaftX, shaftCenterY, 0);
  shaftGroup.add(shaftGlass);

  // Floor landing pads & call indicators beside elevator
  shaftFloors.forEach((fy) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(2.3, WALL_T, 2.8), makeMat(0x3a435a));
    pad.position.set(shaftX, fy + WALL_T * 0.5, 0.45);
    const callGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.06),
      makeMat(0xf6b96b, 0.3, { emissive: 0xf6b96b, emissiveIntensity: 0.9 })
    );
    callGlow.position.set(shaftX - 1.05, fy + 1.5, 1.02);
    shaftGroup.add(pad, callGlow);
  });

  // Animated 3D Elevator Cab with brass frame, warm light, and sliding doors
  const cab = new THREE.Group();
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 1.68), makeMat(0x5a3a29));
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.14, 1.68), makeMat(0x8c6d46));
  cabRoof.position.y = 2.55;
  const cabBack = new THREE.Mesh(new THREE.BoxGeometry(1.68, 2.55, 0.12), makeMat(0x4a3428));
  cabBack.position.set(0, 1.28, -0.78);
  const cabLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.55, 1.68), makeMat(0x6e4b35));
  cabLeft.position.set(-0.78, 1.28, 0);
  const cabRight = cabLeft.clone();
  cabRight.position.x = 0.78;
  const doorMat = makeMat(0xd4af6a, 0.45, { metalness: 0.35 });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.35, 0.08), doorMat);
  doorL.position.set(-0.39, 1.22, 0.8);
  const doorR = new THREE.Mesh(new THREE.BoxGeometry(0.76, 2.35, 0.08), doorMat);
  doorR.position.set(0.39, 1.22, 0.8);
  const cabLight = new THREE.PointLight(0xffd28a, 2.6, 5.5, 1.6);
  cabLight.position.set(0, 2.25, 0);
  cab.add(cabFloor, cabRoof, cabBack, cabLeft, cabRight, doorL, doorR, cabLight);
  cab.traverse((c) => {
    if (c.isMesh) {
      c.userData = { interactable: true, type: 'flat', flatId: 'ELEVATOR' };
    }
  });
  cab.position.set(shaftX, shaftFloors[0] + WALL_T, 0);
  shaftGroup.add(cab);
  root.add(shaftGroup);

  // Interactive Elevator state machine: rides floor-to-floor, supports haunt stall & light flicker
  let elevIdx = 0;
  let elevDir = 1;
  let elevWait = 14.0;
  let stallTimer = 0;
  let flickerTimer = 0;
  let elevClock = 0;

  const elevator = {
    cab,
    stall(sec = 4.5) {
      stallTimer = Math.max(stallTimer, sec);
    },
    flicker(sec = 2.2) {
      flickerTimer = Math.max(flickerTimer, sec);
    },
    getCabWorldPos() {
      return new THREE.Vector3(cab.position.x, cab.position.y + 1.35, cab.position.z);
    },
    update(dt) {
      elevClock += dt;
      if (flickerTimer > 0) {
        flickerTimer = Math.max(0, flickerTimer - dt);
        cabLight.intensity = Math.sin(elevClock * 52) > 0 ? 3.8 : 0.25;
      } else {
        cabLight.intensity = stallTimer > 0 ? 1.1 : 2.6;
      }

      if (stallTimer > 0) {
        stallTimer = Math.max(0, stallTimer - dt);
        cab.position.x = shaftX + Math.sin(elevClock * 36) * 0.03;
        return;
      }
      cab.position.x = shaftX;

      if (shaftFloors.length <= 1) return;
      const targetY = shaftFloors[elevIdx] + WALL_T;
      const diff = targetY - cab.position.y;
      if (Math.abs(diff) > 0.04) {
        doorL.position.x += (-0.39 - doorL.position.x) * Math.min(1, dt * 8);
        doorR.position.x += (0.39 - doorR.position.x) * Math.min(1, dt * 8);
        cab.position.y += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.35);
      } else {
        cab.position.y = targetY;
        elevWait -= dt;
        const openAmt = elevWait > 0.6 ? 0.68 : 0.39;
        doorL.position.x += (-openAmt - doorL.position.x) * Math.min(1, dt * 6);
        doorR.position.x += (openAmt - doorR.position.x) * Math.min(1, dt * 6);
        if (elevWait <= 0) {
          elevIdx += elevDir;
          if (elevIdx >= shaftFloors.length - 1) elevDir = -1;
          if (elevIdx <= 0) elevDir = 1;
          elevWait = 14.0;
        }
      }
    },
  };

  // West-Side 3D Stairwell Tower connecting all floors
  const stairX = -totalW * 0.5 - 1.35;
  const stairGroup = new THREE.Group();
  shaftFloors.forEach((fy, idx) => {
    const landing = new THREE.Mesh(new THREE.BoxGeometry(2.1, WALL_T, 2.6), makeMat(0x3a435a));
    landing.position.set(stairX, fy + WALL_T * 0.5, 0.35);
    stairGroup.add(landing);
    if (idx < shaftFloors.length - 1) {
      const nextY = shaftFloors[idx + 1];
      const steps = 6;
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.38), makeMat(0x6b5344));
        step.position.set(stairX, fy + t * (nextY - fy), -0.7 + t * 1.8);
        stairGroup.add(step);
      }
    }
  });
  root.add(stairGroup);

  // Grand Hotel Ground Entrance Canopy, Red Carpet & Brass Bollards
  const entranceGroup = new THREE.Group();
  const entY = specialZones.lobby ? -(ROOM_H + WALL_T) : 0;
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 2.2), makeMat(0x7c1d2e, 0.7));
  canopy.position.set(0, entY + 2.45, ROOM_D * 0.5 + 1.85);
  const canopyTrim = new THREE.Mesh(
    new THREE.BoxGeometry(3.9, 0.08, 2.28),
    makeMat(0xd4af6a, 0.35, { metalness: 0.45 })
  );
  canopyTrim.position.set(0, entY + 2.32, ROOM_D * 0.5 + 1.85);
  const redCarpet = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.04, 3.2), makeMat(0x8e1b2d, 0.9));
  redCarpet.position.set(0, entY + 0.05, ROOM_D * 0.5 + 2.45);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), makeMat(0xd4af6a, 0.4, { metalness: 0.4 }));
  postL.position.set(-1.7, entY + 1.2, ROOM_D * 0.5 + 2.75);
  const postR = postL.clone();
  postR.position.x = 1.7;
  entranceGroup.add(canopy, canopyTrim, redCarpet, postL, postR);
  root.add(entranceGroup);

  // Art-Deco Glowing Rooftop Hotel Marquee Sign
  const signGroup = new THREE.Group();
  const signBaseY = totalH + (specialZones.roof ? 1.85 : 0.45);
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(Math.min(totalW * 0.72, 9.5), 1.05, 0.22), makeMat(0x1b2236, 0.6));
  signFrame.position.set(0, signBaseY + 0.55, ROOM_D * 0.38);
  const signGlow = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(totalW * 0.66, 8.8), 0.68, 0.26),
    makeMat(0xf6c96b, 0.25, { emissive: 0xf6b96b, emissiveIntensity: 0.95 })
  );
  signGlow.position.set(0, signBaseY + 0.55, ROOM_D * 0.38);
  signGroup.add(signFrame, signGlow);
  root.add(signGroup);

  // Grand Hotel 3D Grounds: Cobblestone Plaza, Hedges, Vintage Streetlamps, Potted Palms & Facade Pilasters
  const groundsGroup = new THREE.Group();
  const groundY = specialZones.basement
    ? -(ROOM_H + WALL_T) * (specialZones.lobby ? 2 : 1)
    : specialZones.lobby
    ? -(ROOM_H + WALL_T)
    : 0;
  const frontY = specialZones.lobby ? -(ROOM_H + WALL_T) : 0;

  // Cobblestone Forecourt Plaza
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 14, 0.24, 10),
    makeMat(0x1f2536, 0.95)
  );
  plaza.position.set(0, frontY - 0.12, ROOM_D * 0.5 + 4.8);
  plaza.receiveShadow = true;
  groundsGroup.add(plaza);

  // Stone Curb along front of plaza
  const curb = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 14, 0.18, 0.35),
    makeMat(0x4b556d, 0.85)
  );
  curb.position.set(0, frontY + 0.06, ROOM_D * 0.5 + 9.6);
  groundsGroup.add(curb);

  // Manicured Boxwood Hedges & Potted Entrance Palms
  const hedgeMat = makeMat(0x234734, 0.9);
  const potMat = makeMat(0x7c4832, 0.8);
  [-totalW * 0.35, totalW * 0.35].forEach((hx) => {
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(totalW * 0.34, 0.65, 0.8), hedgeMat);
    hedge.position.set(hx, frontY + 0.32, ROOM_D * 0.5 + 3.4);
    groundsGroup.add(hedge);
  });

  [-2.35, 2.35].forEach((px) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.45, 8), potMat);
    pot.position.set(px, frontY + 0.22, ROOM_D * 0.5 + 2.65);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), hedgeMat);
    bush.position.set(px, frontY + 0.72, ROOM_D * 0.5 + 2.65);
    groundsGroup.add(pot, bush);
  });

  // Vintage Cast-Iron Streetlamps flanking the entrance
  const ironMat = makeMat(0x1b202e, 0.5, { metalness: 0.4 });
  const lanternMat = makeMat(0xffe19c, 0.2, { emissive: 0xffc66d, emissiveIntensity: 0.95 });
  [-4.2, 4.2].forEach((lx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 8), ironMat);
    pole.position.set(lx, frontY + 1.6, ROOM_D * 0.5 + 4.4);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.44, 0.32), lanternMat);
    lantern.position.set(lx, frontY + 3.35, ROOM_D * 0.5 + 4.4);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 4), ironMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(lx, frontY + 3.66, ROOM_D * 0.5 + 4.4);
    groundsGroup.add(pole, lantern, cap);
  });

  // Exterior Vertical Stone Corner Pilasters & Rooftop Parapet Trim
  const pilasterMat = makeMat(0x3a4259, 0.85);
  [-totalW * 0.5 - 0.14, totalW * 0.5 + 0.14].forEach((cx) => {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.34, totalH - groundY + 0.4, 0.34), pilasterMat);
    pilaster.position.set(cx, groundY + (totalH - groundY) * 0.5, ROOM_D * 0.5 + 0.12);
    groundsGroup.add(pilaster);
  });

  const parapet = new THREE.Mesh(new THREE.BoxGeometry(totalW + 0.6, 0.32, 0.28), pilasterMat);
  parapet.position.set(0, totalH + 0.22, ROOM_D * 0.5 + 0.1);
  groundsGroup.add(parapet);

  root.add(groundsGroup);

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

  return { root, roomHighlights, propMap, roomLights, elevator };
}
