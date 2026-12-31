// STAGE2_ALL_FLATS_BUILDING
import * as THREE from 'three';

export const ROOM_W = 5.4;
export const ROOM_H = 3.2;
export const ROOM_D = 3.6;
export const WALL_T = 0.2;
export const FLOOR_H = 3.6;
export const WING_STEP_X = 13.4;

export function getFlatOrigin(flatId) {
  if (flatId === '1B') return { x: WING_STEP_X, y: 0 };
  if (flatId === '2A') return { x: 0, y: FLOOR_H };
  if (flatId === '2B') return { x: WING_STEP_X, y: FLOOR_H };
  return { x: 0, y: 0 }; // 1A default
}

export function getFlatWorldCenter(flat) {
  if (!flat) return new THREE.Vector3(0, 1.6, -2.2);
  if (flat.id === 'LOBBY') return new THREE.Vector3(0, 1.6, 4.5);
  const o = getFlatOrigin(flat.id);
  return new THREE.Vector3(o.x, o.y + 1.6, -2.2);
}

// RICH_PROCEDURAL_TEXTURES_AND_WIDE_DOORS
function makeCanvasTex(drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  drawFn(ctx, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function makeWoodPlankTex(rx = 6, ry = 4) {
  return makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#5c3c28';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#66432d' : '#533522';
      ctx.fillRect(0, y, w, 15);
      ctx.fillStyle = '#382215';
      ctx.fillRect(0, y + 15, w, 1);
      const seamX = (y * 3) % w;
      ctx.fillRect(seamX, y, 2, 16);
    }
  }, rx, ry);
}

function makeMarbleTileTex(rx = 12, ry = 4) {
  return makeCanvasTex((ctx, w, h) => {
    const s = 64;
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#d8d0c3' : '#3a404f';
        ctx.fillRect(x * s, y * s, s, s);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.strokeRect(x * s + 1, y * s + 1, s - 2, s - 2);
      }
    }
  }, rx, ry);
}

function makeWallpaperTex(hexColor, rx = 4, ry = 2) {
  const col = new THREE.Color(hexColor);
  const base = '#' + col.getHexString();
  const stripe = '#' + col.clone().multiplyScalar(0.9).getHexString();
  return makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = stripe;
    for (let x = 0; x < w; x += 16) {
      ctx.fillRect(x, 0, 6, h);
    }
  }, rx, ry);
}

function makeBathTileTex(rx = 4, ry = 3) {
  return makeCanvasTex((ctx, w, h) => {
    ctx.fillStyle = '#b9ccd6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8fa4b0';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        ctx.strokeRect(x, y, 32, 32);
      }
    }
  }, rx, ry);
}

function makeMat(color, roughness = 0.82, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness, ...extra });
}

export function buildDollhouse(flats, specialZones = {}) {
  const root = new THREE.Group();
  const roomHighlights = new Map();
  const propMap = new Map();
  const roomLights = new Map();
  // WALL_OCCLUSION_LIST: Track wall meshes so the camera auto-hides any wall blocking your view
  const colliders = [];
  const wallMeshes = [];
  const interactables = [];
  const doors = new Map();
  // FLOOR2_AUTO_CUTAWAY_GROUP: Group all Floor 2 meshes so they hide cleanly when exploring Floor 1
  const ceilingsGroup = new THREE.Group();
  const floor2Group = new THREE.Group();
  root.add(ceilingsGroup, floor2Group);

  function addBox(parent, w, h, d, x, y, z, mat, collide = true, userData = null) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (userData) m.userData = userData;
    parent.add(m);
    if (collide && h >= 1.6) {
      wallMeshes.push(m);
    }
    if (collide) {
      colliders.push({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: y - h * 0.5,
        maxY: y + h * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
      });
    }
    return m;
  }

  function registerInteractable(id, label, kind, mesh, extra = {}) {
    const item = { id, label, kind, mesh, open: false, on: Boolean(extra.initialOn), ...extra };
    mesh.traverse((c) => {
      if (c.isMesh) {
        c.userData = { interactable: true, type: 'object', objId: id, flatId: extra.flatId || '1A' };
      }
    });
    interactables.push(item);
    return item;
  }

  function createSwingingDoor(id, label, hingeX, y, hingeZ, width, height, color, rotAxisDir = 1, axis = 'z', flatId = '1A') {
    const doorParent = y > 0.5 ? floor2Group : root;
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, y, hingeZ);
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(axis === 'z' ? width : 0.1, height, axis === 'z' ? 0.1 : width),
      makeMat(color, 0.65)
    );
    if (axis === 'z') leaf.position.set((width * 0.5) * rotAxisDir, height * 0.5, 0);
    else leaf.position.set(0, height * 0.5, (width * 0.5) * rotAxisDir);
    leaf.castShadow = true;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), makeMat(0xd4af6a, 0.3, { metalness: 0.5 }));
    if (axis === 'z') knob.position.set(width * 0.85 * rotAxisDir, height * 0.48, 0.08);
    else knob.position.set(0.08, height * 0.48, width * 0.85 * rotAxisDir);
    pivot.add(leaf, knob);
    doorParent.add(pivot);

    const col = {
      doorId: id,
      minX: axis === 'z' ? Math.min(hingeX, hingeX + width * rotAxisDir) : hingeX - 0.12,
      maxX: axis === 'z' ? Math.max(hingeX, hingeX + width * rotAxisDir) : hingeX + 0.12,
      minY: y,
      maxY: y + height,
      minZ: axis === 'z' ? hingeZ - 0.12 : Math.min(hingeZ, hingeZ + width * rotAxisDir),
      maxZ: axis === 'z' ? hingeZ + 0.12 : Math.max(hingeZ, hingeZ + width * rotAxisDir),
      active: true,
    };
    colliders.push(col);

    const doorObj = registerInteractable(id, label, 'door', pivot, {
      flatId,
      pivot,
      collider: col,
      currentAngle: 0,
      targetAngle: 0,
      openAngle: rotAxisDir * (Math.PI * 0.48),
    });
    doors.set(id, doorObj);
    return doorObj;
  }

  // Materials
  const grassMat = makeMat(0x213d2d, 0.95);
  const pathMat = makeMat(0x525a6b, 0.9);
  const stoneMat = makeMat(0xa8a094, 0.86);
  const ironMat = makeMat(0x181d26, 0.45, { metalness: 0.5 });
  const wallExtMat = makeMat(0x3a4358, 0.88);
  const marbleMat = new THREE.MeshStandardMaterial({ map: makeMarbleTileTex(10, 3), roughness: 0.38 });
  const ceilingMat = makeMat(0x293042, 0.9);
  const brassMat = makeMat(0xd4af6a, 0.35, { metalness: 0.45 });
  const woodFloorMat = new THREE.MeshStandardMaterial({ map: makeWoodPlankTex(5, 4), roughness: 0.78 });
  const trimWoodMat = makeMat(0x3a2318, 0.75);

  // =========================================================================
  // 1. FRONT GATE & GARDEN (z = 7.5 to 16.5)
  // =========================================================================
  const lawn = new THREE.Mesh(new THREE.BoxGeometry(72, 0.2, 64), grassMat);
  lawn.position.set(6.5, -0.12, 2.0);
  lawn.receiveShadow = true;
  root.add(lawn);

  // GRAND_HOTEL_FULL_ELEMENTS: Red Carpet Entrance, High Hotel Canopy, Rooftop Marquee, Concierge Bell, Key Rack, Luggage Trolley & Brass Elevator
  const gardenPath = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.06, 9.2), pathMat);
  gardenPath.position.set(0, 0.03, 12.0);
  gardenPath.receiveShadow = true;
  const redCarpet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.08, 12.5), makeMat(0x8c192b, 0.9));
  redCarpet.position.set(0, 0.04, 10.4);
  root.add(gardenPath, redCarpet);

  // Brass Velvet-Rope Bollards flanking the Red Carpet
  [-1.35, 1.35].forEach((bx) => {
    [9.2, 11.8, 14.4].forEach((bz) => {
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.85, 8), brassMat);
      bollard.position.set(bx, 0.42, bz);
      root.add(bollard);
    });
  });

  // High-clearance Hotel Entrance Canopy (at y = 3.55 so nothing blocks lower windows)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.28, 2.4), makeMat(0x7c1d2e, 0.72));
  canopy.position.set(0, 3.55, 8.7);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.08, 2.48), brassMat);
  canopyTrim.position.set(0, 3.4, 8.7);
  root.add(canopy, canopyTrim);

  // Glowing Art-Deco Rooftop GRAND HOTEL Marquee Sign
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.3, 0.3), makeMat(0x181f33, 0.6));
  signFrame.position.set(6.7, FLOOR_H * 2 + 1.0, 7.2);
  const signGlow = new THREE.Mesh(
    new THREE.BoxGeometry(13.2, 0.82, 0.34),
    makeMat(0xf6c96b, 0.25, { emissive: 0xf6b96b, emissiveIntensity: 0.95 })
  );
  signGlow.position.set(6.7, FLOOR_H * 2 + 1.0, 7.2);
  floor2Group.add(signFrame, signGlow);

  addBox(root, 6.2, 1.5, 0.35, -4.9, 0.75, 16.0, stoneMat, true);
  addBox(root, 18.0, 1.5, 0.35, 10.8, 0.75, 16.0, stoneMat, true);
  [-1.7, 1.7].forEach((gx) => {
    addBox(root, 0.55, 2.2, 0.55, gx, 1.1, 16.0, stoneMat, true);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      makeMat(0xffe19c, 0.2, { emissive: 0xffc66d, emissiveIntensity: 0.95 })
    );
    orb.position.set(gx, 2.38, 16.0);
    root.add(orb);
  });

  createSwingingDoor('front_gate', 'Front Gate', -1.4, 0, 16.0, 2.8, 1.75, 0x1c222e, 1, 'z', 'GARDEN');

  [-4.2, 4.2, 12.5, 18.5].forEach((tx) => {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 2.4, 7), makeMat(0x4a3121));
    trunk.position.set(tx, 1.2, 12.5);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 0), makeMat(0x1f4d35));
    crown.position.set(tx, 3.0, 12.5);
    root.add(trunk, crown);
  });

  [-2.2, 2.2].forEach((lx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.5, 8), ironMat);
    pole.position.set(lx, 1.25, 10.6);
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.34, 0.26),
      makeMat(0xffe2a0, 0.2, { emissive: 0xffc66d, emissiveIntensity: 0.9 })
    );
    lamp.position.set(lx, 2.6, 10.6);
    root.add(pole, lamp);
  });

  // VISUAL_OVERHAUL_PLANTS_AND_CLUES: Courtyard Fountain, Hedges, Flowerbeds, Benches, Facade Pilasters & Lobby Palms
  const hedgeMat = makeMat(0x1f4d34, 0.92);
  const flowerRed = makeMat(0xd94b64, 0.8);
  const flowerGold = makeMat(0xf4c44e, 0.8);
  const waterGlow = makeMat(0x4cc9f0, 0.2, { emissive: 0x38a3d1, emissiveIntensity: 0.45 });

  // Tiered Stone Courtyard Fountain (East Garden)
  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.6, 0.42, 12), stoneMat);
  fBase.position.set(6.8, 0.21, 11.8);
  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.1, 12), waterGlow);
  fWater.position.set(6.8, 0.4, 11.8);
  const fCol = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.1, 10), stoneMat);
  fCol.position.set(6.8, 0.85, 11.8);
  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.26, 0.22, 10), stoneMat);
  fBowl.position.set(6.8, 1.38, 11.8);
  root.add(fBase, fWater, fCol, fBowl);

  // Manicured Boxwood Hedges & Flowerbeds along Hotel Front
  [-4.2, 4.2, 10.6, 16.5].forEach((hx) => {
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 0.75), hedgeMat);
    hedge.position.set(hx, 0.32, 8.35);
    root.add(hedge);
    [-0.9, 0, 0.9].forEach((fx, fi) => {
      const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), fi % 2 === 0 ? flowerRed : flowerGold);
      bloom.position.set(hx + fx, 0.72, 8.35);
      root.add(bloom);
    });
  });

  // Wooden Garden Benches
  [-3.8, 3.8].forEach((bx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.5), makeMat(0x5c3a25));
    seat.position.set(bx, 0.46, 11.2);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.08), makeMat(0x5c3a25));
    back.position.set(bx, 0.72, 11.42);
    root.add(seat, back);
  });

  // Exterior Stone Corner Pilasters & Rooftop Balustrade
  [-6.55, 6.7, 20.05].forEach((px) => {
    const pilF1 = new THREE.Mesh(new THREE.BoxGeometry(0.36, FLOOR_H, 0.36), stoneMat);
    pilF1.position.set(px, FLOOR_H * 0.5, 7.58);
    const pilF2 = new THREE.Mesh(new THREE.BoxGeometry(0.36, FLOOR_H, 0.36), stoneMat);
    pilF2.position.set(px, FLOOR_H * 1.5, 7.58);
    root.add(pilF1);
    floor2Group.add(pilF2);
  });
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(27.0, 0.28, 0.34), stoneMat);
  roofTrim.position.set(6.7, FLOOR_H * 2 + 0.14, 7.55);
  floor2Group.add(roofTrim);

  // Potted Lobby & Corridor Palms (Floor 1 & Floor 2)
  [-3.2, 6.6, 16.8].forEach((px) => {
    [0, FLOOR_H].forEach((fy) => {
      const grp = fy > 0.5 ? floor2Group : root;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.4, 8), makeMat(0x8c4f35));
      pot.position.set(px, fy + 0.2, 2.05);
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), hedgeMat);
      bush.position.set(px, fy + 0.68, 2.05);
      grp.add(pot, bush);
    });
  });

  // =========================================================================
  // 2. GRAND LOBBY, EAST HALLWAY, GRAND STAIRS & FLOOR 2 CORRIDOR
  // =========================================================================
  const lobbyFloor = new THREE.Mesh(new THREE.BoxGeometry(26.6, WALL_T, 6.0), marbleMat);
  lobbyFloor.position.set(6.7, -WALL_T * 0.5, 4.5);
  lobbyFloor.receiveShadow = true;
  root.add(lobbyFloor);

  // Front Facade Wall (Ground Floor, z = 7.5) with Main Doorway (x = -1 to 1)
  addBox(root, 5.5, FLOOR_H, WALL_T, -3.75, FLOOR_H * 0.5, 7.5, wallExtMat, true);
  addBox(root, 19.0, FLOOR_H, WALL_T, 10.5, FLOOR_H * 0.5, 7.5, wallExtMat, true);
  addBox(root, 2.0, 1.2, WALL_T, 0, 3.0, 7.5, wallExtMat, false);
  createSwingingDoor('main_door', 'Main Entrance Door', -1.0, 0, 7.5, 2.0, 2.4, 0x593420, 1, 'z', 'LOBBY');

  // Outer West & East Lobby Walls (split by floor so Floor 2 walls hide when on Floor 1)
  addBox(root, WALL_T, FLOOR_H, 6.0, -6.5, FLOOR_H * 0.5, 4.5, wallExtMat, true);
  addBox(root, WALL_T, FLOOR_H, 6.0, 20.0, FLOOR_H * 0.5, 4.5, wallExtMat, true);
  addBox(floor2Group, WALL_T, FLOOR_H, 6.0, -6.5, FLOOR_H * 1.5, 4.5, wallExtMat, true);
  addBox(floor2Group, WALL_T, FLOOR_H, 6.0, 20.0, FLOOR_H * 1.5, 4.5, wallExtMat, true);

  // Grand Hotel Reception Desk, Interactive Brass Bell, Key Rack, Luggage Trolley, Lounge & Crystal Chandelier
  addBox(root, 3.2, 1.05, 0.9, 3.4, 0.52, 4.2, makeMat(0x5a3825), true);
  const deskTrim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.08, 0.94), brassMat);
  deskTrim.position.set(3.4, 1.06, 4.2);
  root.add(deskTrim);

  // Interactive Concierge Service Bell
  const bellMesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), brassMat);
  bellMesh.position.set(2.6, 1.1, 4.45);
  root.add(bellMesh);
  registerInteractable('lobby_bell', 'Concierge Bell', 'phone', bellMesh, {
    clueText: 'Ding! The Grand Gulmohar Hotel reception ledger shows all 4 guests checked in this week.',
    flatId: 'LOBBY',
  });

  // Hotel Room Key Rack on Wall behind Desk
  const keyBoard = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 0.08), makeMat(0x3a2419));
  keyBoard.position.set(3.4, 1.9, 1.66);
  root.add(keyBoard);
  for (let k = 0; k < 4; k++) {
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.04), brassMat);
    tag.position.set(2.85 + k * 0.36, 2.0, 1.72);
    root.add(tag);
  }

  // Brass Bellhop Luggage Trolley with Suitcases
  const trolley = new THREE.Group();
  trolley.position.set(-2.4, 0, 5.4);
  const tBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.7), makeMat(0x7c1d2e));
  tBase.position.y = 0.14;
  const tArch = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.035, 6, 14, Math.PI), brassMat);
  tArch.position.y = 1.1;
  const tCase1 = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.42), makeMat(0x6b3e26));
  tCase1.position.set(-0.15, 0.39, 0);
  const tCase2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.34), makeMat(0x2e4a62));
  tCase2.position.set(0.18, 0.34, 0.06);
  trolley.add(tBase, tArch, tCase1, tCase2);
  root.add(trolley);

  // Grand Lobby Velvet Lounge Seating, Coffee Table, Potted Palms & Hallway Portraits
  const velvetMat = makeMat(0x6e1d2b, 0.88);
  [-1.6, 0.2].forEach((lx) => {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.85), velvetMat);
    seat.position.set(lx, 0.21, 5.8);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.18), velvetMat);
    back.position.set(lx, 0.62, 6.18);
    root.add(seat, back);
  });
  const lTable = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.36, 0.65), trimWoodMat);
  lTable.position.set(-0.7, 0.18, 4.95);
  root.add(lTable);

  // Corridor Baseboards, Crown Moulding & Framed Hotel Portraits (Floor 1 & Floor 2)
  [0, FLOOR_H].forEach((fy) => {
    const corrBase = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.18, 0.08), trimWoodMat);
    corrBase.position.set(6.7, fy + 0.09, 1.62);
    const corrCrown = new THREE.Mesh(new THREE.BoxGeometry(26.0, 0.16, 0.1), trimWoodMat);
    corrCrown.position.set(6.7, fy + 3.28, 1.62);
    (fy > 0.5 ? floor2Group : root).add(corrBase, corrCrown);

    [6.7, -3.5, 16.5].forEach((px) => {
      const pFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.06), brassMat);
      pFrame.position.set(px, fy + 1.95, 1.63);
      const pArt = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.68, 0.07), makeMat(0x23384d, 0.7));
      pArt.position.set(px, fy + 1.95, 1.64);
      (fy > 0.5 ? floor2Group : root).add(pFrame, pArt);
    });
  });

  // Grand Lobby Crystal Chandelier
  const chandRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 8), brassMat);
  chandRod.position.set(0, 3.1, 4.5);
  const chandRing = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.05, 8, 18), brassMat);
  chandRing.rotation.x = Math.PI / 2;
  chandRing.position.set(0, 2.75, 4.5);
  const chandGlow = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32, 0),
    makeMat(0xfff1c9, 0.2, { emissive: 0xffd28a, emissiveIntensity: 0.9 })
  );
  chandGlow.position.set(0, 2.65, 4.5);
  root.add(chandRod, chandRing, chandGlow);

  // Velvet Corridor Runners on Floor 1 & Floor 2
  const f1Runner = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.03, 1.3), makeMat(0x7c1d2e, 0.92));
  f1Runner.position.set(6.7, 0.02, 2.6);
  const f2Runner = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.03, 1.3), makeMat(0x7c1d2e, 0.92));
  f2Runner.position.set(6.7, FLOOR_H + 0.02, 2.8);
  root.add(f1Runner);
  floor2Group.add(f2Runner);

  // East-Wing Brass Hotel Elevator Shaft (x = 18.8, z = 4.6)
  const elevShaft = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, FLOOR_H * 2, 1.9),
    new THREE.MeshStandardMaterial({ color: 0x6ff2e3, transparent: true, opacity: 0.14, roughness: 0.2 })
  );
  elevShaft.position.set(18.8, FLOOR_H, 4.6);
  const elevDoorF1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.08), brassMat);
  elevDoorF1.position.set(18.8, 1.15, 3.62);
  const elevDoorF2 = elevDoorF1.clone();
  elevDoorF2.position.y = FLOOR_H + 1.15;
  root.add(elevShaft, elevDoorF1, elevDoorF2);
  const lobbyLight = new THREE.PointLight(0xffd28a, 3.8, 16, 1.5);
  lobbyLight.position.set(0, 3.0, 4.5);
  const hallLight = new THREE.PointLight(0xffd28a, 3.0, 14, 1.5);
  hallLight.position.set(13.4, 3.0, 3.2);
  root.add(lobbyLight, hallLight);
  roomLights.set('LOBBY', lobbyLight);

  // Grand Staircase on West Side of Lobby (x = -5.2, z = 6.2 -> 1.8, y = 0 -> 3.6)
  for (let s = 0; s < 11; s++) {
    const sy = 0.16 + s * 0.32;
    const sz = 6.2 - s * 0.4;
    addBox(root, 2.0, 0.28, 0.44, -5.2, sy, sz, makeMat(0x6e4b35), false);
  }

  // Floor 2 Corridor (y = FLOOR_H, z = 1.5 to 4.5, x = -6.5 to 20.0)
  const f2Corr = new THREE.Mesh(new THREE.BoxGeometry(26.6, WALL_T, 3.0), woodFloorMat);
  f2Corr.position.set(6.7, FLOOR_H - WALL_T * 0.5, 3.0);
  f2Corr.receiveShadow = true;
  floor2Group.add(f2Corr);

  // Railing overlooking the Lobby along z = 4.45 (leaving gap at west stairs x < -4.1)
  addBox(floor2Group, 24.0, 1.0, 0.1, 8.0, FLOOR_H + 0.5, 4.45, ironMat, true);
  const f2LightA = new THREE.PointLight(0xffd699, 3.0, 13, 1.5);
  f2LightA.position.set(0, FLOOR_H + 2.9, 3.0);
  const f2LightB = new THREE.PointLight(0xffd699, 3.0, 13, 1.5);
  f2LightB.position.set(13.4, FLOOR_H + 2.9, 3.0);
  floor2Group.add(f2LightA, f2LightB);

  const upperHallCeil = new THREE.Mesh(new THREE.BoxGeometry(26.6, WALL_T, 6.0), ceilingMat);
  upperHallCeil.position.set(6.7, FLOOR_H * 2, 4.5);
  ceilingsGroup.add(upperHallCeil);

  // =========================================================================
  // 3. REUSABLE 5-ROOM FULL 3D FLAT BUILDER (1A, 1B, 2A, 2B)
  // =========================================================================
  const FLAT_CONFIGS = [
    {
      id: '1A',
      wall: 0xd9cab3,
      sofa: 0x3a6b7e,
      blanket: 0x8f3f4a,
      phoneClue: 'Missed call from Mira: "Check if Dad left another note in the drawer."',
      drawerClue: 'Folded Letter: "Keep 1A safe—the second will is real."',
      cupboardClue: 'Inside Cupboard: An extra teacup set aside for a midnight visitor.',
    },
    {
      id: '1B',
      wall: 0xc5d1d8,
      sofa: 0x5c3c58,
      blanket: 0x2f5969,
      phoneClue: 'Text on Vikram’s Phone: "Don’t tell the others about the late-night party."',
      drawerClue: 'Receipt in Drawer: High-wattage speakers bought on credit.',
      cupboardClue: 'Inside Cupboard: Stash of unpaid maintenance notices.',
    },
    {
      id: '2A',
      wall: 0xd8c7b2,
      sofa: 0x2e5948,
      blanket: 0x7c4a3a,
      phoneClue: 'Voice note on Arjun’s Phone: "I swear I saw footsteps in the stairwell."',
      drawerClue: 'Sketchbook in Drawer: Drawings of Gulmohar Mansion’s old garden.',
      cupboardClue: 'Inside Cupboard: Herbal sleep tea and earplugs.',
    },
    {
      id: '2B',
      wall: 0xd6c2d4,
      sofa: 0x7a3e48,
      blanket: 0x4b3b6e,
      phoneClue: 'Draft post on Kavya’s Phone: "Haunted mansion vlog—going live at 9 PM!"',
      drawerClue: 'Notebook in Drawer: Gossip notes on every neighbour on Floor 1 & 2.',
      cupboardClue: 'Inside Cupboard: Ring-light battery pack and spare mic.',
    },
  ];

  function buildFullFlat(cfg) {
    const { x: ox, y: oy } = getFlatOrigin(cfg.id);
    const parentGrp = oy > 0.5 ? floor2Group : root;
    const wallIntMat = new THREE.MeshStandardMaterial({ map: makeWallpaperTex(cfg.wall, 3, 2), roughness: 0.84 });
    const kitchenWallMat = new THREE.MeshStandardMaterial({ map: makeWallpaperTex(0xcbd5cf, 3, 2), roughness: 0.8 });
    const bathTileMat = new THREE.MeshStandardMaterial({ map: makeBathTileTex(3, 3), roughness: 0.55 });

    // Floor & Ceiling
    const fFloor = new THREE.Mesh(new THREE.BoxGeometry(13.0, WALL_T, 9.0), woodFloorMat);
    fFloor.position.set(ox, oy - WALL_T * 0.5, -3.0);
    fFloor.receiveShadow = true;
    fFloor.userData = { interactable: true, type: 'flat', flatId: cfg.id };
    parentGrp.add(fFloor);

    const fCeil = new THREE.Mesh(new THREE.BoxGeometry(13.0, WALL_T, 6.8), ceilingMat);
    fCeil.position.set(ox, oy + 3.4, -1.9);
    ceilingsGroup.add(fCeil);

    // Front Divider Wall (z = 1.5) with Widened 1.6-unit Suite Door & 3D Wooden Doorframe
    addBox(parentGrp, 5.7, 3.4, WALL_T, ox - 3.65, oy + 1.7, 1.5, wallIntMat, true);
    addBox(parentGrp, 5.7, 3.4, WALL_T, ox + 3.65, oy + 1.7, 1.5, wallIntMat, true);
    addBox(parentGrp, 1.6, 1.0, WALL_T, ox, oy + 2.9, 1.5, wallIntMat, false);
    createSwingingDoor(`${cfg.id}_front_door`, `Suite ${cfg.id} Door`, ox - 0.8, oy, 1.5, 1.6, 2.4, 0x6b4228, 1, 'z', cfg.id);

    // 3D Wooden Doorframe (jambs + header) & Interior Baseboards/Crown Moulding
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.26), trimWoodMat);
    jambL.position.set(ox - 0.82, oy + 1.22, 1.5);
    const jambR = jambL.clone();
    jambR.position.x = ox + 0.82;
    const header = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.12, 0.28), trimWoodMat);
    header.position.set(ox, oy + 2.44, 1.5);
    const backBase = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.16, 0.08), trimWoodMat);
    backBase.position.set(ox, oy + 0.08, -5.36);
    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.14, 0.1), trimWoodMat);
    backCrown.position.set(ox, oy + 3.28, -5.36);
    parentGrp.add(jambL, jambR, header, backBase, backCrown);
    // Brass Suite Plaque & Warm Corridor Sconce outside each suite
    const suitePlaque = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.04), brassMat);
    suitePlaque.position.set(ox + 0.95, oy + 1.65, 1.62);
    const suiteSconce = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.24, 0.1),
      makeMat(0xf6c96b, 0.3, { emissive: 0xf6b96b, emissiveIntensity: 0.85 })
    );
    suiteSconce.position.set(ox - 1.15, oy + 2.0, 1.62);
    parentGrp.add(suitePlaque, suiteSconce);

    // Outer West & East Walls
    addBox(parentGrp, WALL_T, 3.4, 7.0, ox - 6.5, oy + 1.7, -2.0, wallExtMat, true);
    addBox(parentGrp, WALL_T, 3.4, 7.0, ox + 6.5, oy + 1.7, -2.0, wallExtMat, true);

    // Back Wall (z = -5.5) with Balcony Door
    addBox(parentGrp, 5.8, 3.4, WALL_T, ox - 3.6, oy + 1.7, -5.5, wallExtMat, true);
    addBox(parentGrp, 5.8, 3.4, WALL_T, ox + 3.6, oy + 1.7, -5.5, wallExtMat, true);
    addBox(parentGrp, 1.4, 1.0, WALL_T, ox, oy + 2.9, -5.5, wallExtMat, false);
    createSwingingDoor(`${cfg.id}_balcony_door`, `${cfg.id} Balcony Door`, ox - 0.7, oy, -5.5, 1.4, 2.4, 0x5d8aa8, 1, 'z', cfg.id);

    // Balcony Floor & Railing
    const balcFloor = new THREE.Mesh(new THREE.BoxGeometry(6.4, WALL_T, 2.0), pathMat);
    balcFloor.position.set(ox, oy - WALL_T * 0.5, -6.5);
    parentGrp.add(balcFloor);
    addBox(parentGrp, 6.4, 1.05, 0.12, ox, oy + 0.52, -7.45, ironMat, true);
    addBox(parentGrp, 0.12, 1.05, 2.0, ox - 3.15, oy + 0.52, -6.5, ironMat, true);
    addBox(parentGrp, 0.12, 1.05, 2.0, ox + 3.15, oy + 0.52, -6.5, ironMat, true);

    // Living <-> Bedroom Partition (x = ox - 3.0) with Widened 1.5-unit Doorway
    addBox(parentGrp, WALL_T, 3.4, 1.75, ox - 3.0, oy + 1.7, 0.625, wallIntMat, true);
    addBox(parentGrp, WALL_T, 3.4, 3.75, ox - 3.0, oy + 1.7, -3.625, wallIntMat, true);
    addBox(parentGrp, WALL_T, 1.0, 1.5, ox - 3.0, oy + 2.9, -1.0, wallIntMat, false);
    createSwingingDoor(`${cfg.id}_bedroom_door`, `${cfg.id} Bedroom Door`, ox - 3.0, oy, -0.25, 1.5, 2.4, 0x7a5136, -1, 'x', cfg.id);

    // Living <-> Kitchen & Bathroom Partition (x = ox + 3.0) with Widened 1.3-unit Bathroom Doorway
    addBox(parentGrp, WALL_T, 3.4, 1.7, ox + 3.0, oy + 1.7, 0.65, kitchenWallMat, true);
    addBox(parentGrp, WALL_T, 3.4, 1.85, ox + 3.0, oy + 1.7, -2.525, kitchenWallMat, true);
    addBox(parentGrp, WALL_T, 3.4, 0.75, ox + 3.0, oy + 1.7, -5.125, bathTileMat, true);
    createSwingingDoor(`${cfg.id}_bathroom_door`, `${cfg.id} Bathroom Door`, ox + 3.0, oy, -3.45, 1.3, 2.4, 0x8ea4b5, -1, 'x', cfg.id);
    addBox(parentGrp, 3.5, 3.4, WALL_T, ox + 4.75, oy + 1.7, -2.8, bathTileMat, true);

    // FIX_STUCK_AND_FLOOR2_PROPS
    // Lights & Switch
    const livingLight = new THREE.PointLight(0xffcf82, 3.2, 9.5, 1.5);
    livingLight.position.set(ox, oy + 3.0, -2.0);
    parentGrp.add(livingLight);
    roomLights.set(cfg.id, livingLight);

    const sw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.06), brassMat);
    sw.position.set(ox + 1.1, oy + 1.45, 1.38);
    parentGrp.add(sw);
    registerInteractable(`${cfg.id}_light`, `${cfg.id} Living Light`, 'light', sw, { light: livingLight, initialOn: true, flatId: cfg.id });

    // Living Room Furniture, TV, Phone & Drawer
    addBox(parentGrp, 2.2, 0.45, 0.9, ox, oy + 0.22, -1.2, makeMat(cfg.sofa), false);
    addBox(parentGrp, 2.2, 0.55, 0.22, ox, oy + 0.65, -0.82, makeMat(cfg.sofa), false);
    addBox(parentGrp, 1.3, 0.4, 0.75, ox, oy + 0.2, -2.55, makeMat(0x7c5034), false);

    const tvGroup = new THREE.Group();
    tvGroup.position.set(ox, oy + 0.85, -4.9);
    const tvStand = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.6, 0.45), makeMat(0x3a261c));
    tvStand.position.y = -0.55;
    const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.88, 0.1), makeMat(0x181c26));
    const tvScreenMat = makeMat(0x111520, 0.3, { emissive: 0x3b82f6, emissiveIntensity: 0.75 });
    const tvScreen = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.74, 0.12), tvScreenMat);
    tvGroup.add(tvStand, tvFrame, tvScreen);
    parentGrp.add(tvGroup);
    registerInteractable(`${cfg.id}_tv`, `${cfg.id} TV`, 'tv', tvGroup, { screenMat: tvScreenMat, initialOn: true, flatId: cfg.id });

    const phoneMesh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.24), makeMat(0x1e293b, 0.3, { emissive: 0x6ff2e3, emissiveIntensity: 0.35 }));
    phoneMesh.position.set(ox + 0.35, oy + 0.42, -2.5);
    parentGrp.add(phoneMesh);
    registerInteractable(`${cfg.id}_phone`, `${cfg.id} Phone`, 'phone', phoneMesh, { clueText: cfg.phoneClue, flatId: cfg.id });

    const drawerBase = new THREE.Group();
    drawerBase.position.set(ox - 2.3, oy, -4.8);
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.55), makeMat(0x633f28));
    dBody.position.y = 0.38;
    const dTray = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.24, 0.5), makeMat(0x7c5135));
    dTray.position.set(0, 0.52, 0.05);
    const letter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.22), makeMat(0xf5e8c7, 0.6, { emissive: 0xf6b96b, emissiveIntensity: 0.35 }));
    letter.position.set(0, 0.64, 0.05);
    dTray.add(letter);
    drawerBase.add(dBody, dTray);
    parentGrp.add(drawerBase);
    registerInteractable(`${cfg.id}_drawer`, `${cfg.id} Drawer`, 'drawer', dTray, {
      tray: dTray,
      closedZ: 0.05,
      openZ: 0.45,
      clueText: cfg.drawerClue,
      flatId: cfg.id,
    });

    // Kitchen Counter, Tap, Cupboard & Dining Table
    addBox(parentGrp, 0.85, 0.9, 3.4, ox + 5.95, oy + 0.45, -0.6, makeMat(0x6b4c38), false);
    const kTapGroup = new THREE.Group();
    kTapGroup.position.set(ox + 5.8, oy + 0.98, 0.2);
    const kSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), brassMat);
    kSpout.position.y = 0.13;
    const kStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.35, 6),
      makeMat(0x4cc9f0, 0.2, { emissive: 0x4cc9f0, emissiveIntensity: 0.6, transparent: true, opacity: 0.8 })
    );
    kStream.position.set(-0.08, -0.05, 0);
    kStream.visible = false;
    kTapGroup.add(kSpout, kStream);
    parentGrp.add(kTapGroup);
    registerInteractable(`${cfg.id}_ktap`, `${cfg.id} Kitchen Tap`, 'tap', kTapGroup, { stream: kStream, initialOn: false, flatId: cfg.id });

    const cupPivot = new THREE.Group();
    cupPivot.position.set(ox + 5.55, oy + 1.65, -0.2);
    const cupDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.72), makeMat(0x7c553b));
    cupDoor.position.set(0, 0, -0.36);
    cupPivot.add(cupDoor);
    parentGrp.add(cupPivot);
    registerInteractable(`${cfg.id}_cupboard`, `${cfg.id} Cupboard`, 'cupboard', cupPivot, {
      pivot: cupPivot,
      currentAngle: 0,
      targetAngle: 0,
      openAngle: Math.PI * 0.45,
      clueText: cfg.cupboardClue,
      flatId: cfg.id,
    });

    addBox(parentGrp, 1.1, 0.72, 1.1, ox + 4.3, oy + 0.36, 0.1, makeMat(0x7a4e32), false);

    // Bedroom Bed & Work Desk
    addBox(parentGrp, 1.9, 0.42, 1.35, ox - 5.3, oy + 0.21, -3.6, makeMat(0x5a3a29), false);
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.25), makeMat(0xf0e6d2));
    mattress.position.set(ox - 5.3, oy + 0.5, -3.6);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 1.27), makeMat(cfg.blanket));
    blanket.position.set(ox - 5.0, oy + 0.52, -3.6);
    parentGrp.add(mattress, blanket);
    addBox(parentGrp, 1.2, 0.74, 0.65, ox - 4.6, oy + 0.37, 0.55, makeMat(0x6e4730), false);

    // Bathroom Sink & Tap
    addBox(parentGrp, 0.7, 0.85, 0.9, ox + 5.9, oy + 0.42, -4.2, makeMat(0xeef4f7), false);
    const bTap = new THREE.Group();
    bTap.position.set(ox + 5.75, oy + 0.92, -4.2);
    const bSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8), brassMat);
    const bStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.3, 6),
      makeMat(0x4cc9f0, 0.2, { emissive: 0x4cc9f0, emissiveIntensity: 0.6 })
    );
    bStream.position.set(-0.06, -0.1, 0);
    bStream.visible = false;
    bTap.add(bSpout, bStream);
    parentGrp.add(bTap);
    registerInteractable(`${cfg.id}_btap`, `${cfg.id} Bathroom Tap`, 'tap', bTap, { stream: bStream, initialOn: false, flatId: cfg.id });

    // RICH_SUITE_INTERIOR_DETAILS: Rugs, chandeliers, bookshelves, art, fridge, wardrobe, mirror & balcony set
    const woodDark = makeMat(0x3f271a, 0.8);
    const plantGreen = makeMat(0x24593c, 0.9);
    const potClay = makeMat(0x8c4f35, 0.85);

    // Living Room: Area rug, brass chandelier, bookshelf, framed painting & corner plant
    const livingRug = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.03, 2.4), makeMat(cfg.blanket, 0.95));
    livingRug.position.set(ox, oy + 0.02, -2.1);
    const chanStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 6), brassMat);
    chanStem.position.set(ox, oy + 3.12, -2.0);
    const chanShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 0.16, 10),
      makeMat(0xffe4ad, 0.3, { emissive: 0xffc875, emissiveIntensity: 0.8 })
    );
    chanShade.position.set(ox, oy + 2.86, -2.0);
    parentGrp.add(livingRug, chanStem, chanShade);

    // Bookshelf with colourful books on Living Room east partition
    addBox(parentGrp, 0.42, 1.85, 1.2, ox + 2.68, oy + 0.92, -2.5, woodDark, false);
    [0x9b2915, 0x2a6f97, 0xd4af6a, 0x386641].forEach((bCol, bi) => {
      const bookRow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.95), makeMat(bCol, 0.8));
      bookRow.position.set(ox + 2.62, oy + 0.42 + bi * 0.38, -2.5);
      parentGrp.add(bookRow);
    });

    // Framed Painting above Living Room TV
    const artFrame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.72, 0.06), brassMat);
    artFrame.position.set(ox - 1.9, oy + 1.95, -5.36);
    const artImg = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.07), makeMat(0x28415c, 0.7));
    artImg.position.set(ox - 1.9, oy + 1.95, -5.35);
    parentGrp.add(artFrame, artImg);

    // Potted Living Room Plant
    const lPot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 8), potClay);
    lPot.position.set(ox + 2.35, oy + 0.18, -4.9);
    const lLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), plantGreen);
    lLeaf.position.set(ox + 2.35, oy + 0.56, -4.9);
    parentGrp.add(lPot, lLeaf);

    // Bedroom: Rug, Nightstand + Lamp, Wardrobe & Curtains
    const bedRug = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.03, 1.8), makeMat(cfg.sofa, 0.95));
    bedRug.position.set(ox - 4.7, oy + 0.02, -2.2);
    addBox(parentGrp, 0.55, 0.55, 0.55, ox - 5.9, oy + 0.28, -2.4, woodDark, false);
    const nsLamp = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.24, 8),
      makeMat(0xffe19c, 0.3, { emissive: 0xffc266, emissiveIntensity: 0.75 })
    );
    nsLamp.position.set(ox - 5.9, oy + 0.72, -2.4);
    addBox(parentGrp, 0.75, 2.2, 1.35, ox - 6.0, oy + 1.1, -0.5, woodDark, false);
    const bCurtainL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.6, 0.12), makeMat(cfg.blanket, 0.9));
    bCurtainL.position.set(ox - 5.6, oy + 1.75, -5.32);
    const bCurtainR = bCurtainL.clone();
    bCurtainR.position.x = ox - 4.0;
    parentGrp.add(bedRug, nsLamp, bCurtainL, bCurtainR);

    // Kitchen: Refrigerator, Stove + Pot, Upper Cabinets & 2 Dining Chairs
    addBox(parentGrp, 0.8, 2.1, 0.8, ox + 5.9, oy + 1.05, -2.15, makeMat(0xcfd8e3, 0.4, { metalness: 0.25 }), false);
    const stovePot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 10), ironMat);
    stovePot.position.set(ox + 5.9, oy + 1.0, -1.2);
    const upperCab = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.75, 2.2), woodDark);
    upperCab.position.set(ox + 6.15, oy + 2.35, -0.4);
    parentGrp.add(stovePot, upperCab);
    [-0.72, 0.72].forEach((cz) => {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.44), woodDark);
      chair.position.set(ox + 4.3, oy + 0.24, 0.1 + cz);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.45, 0.08), woodDark);
      back.position.set(ox + 4.3, oy + 0.65, 0.1 + cz + Math.sign(cz) * 0.18);
      parentGrp.add(chair, back);
    });

    // Bathroom: Vanity Mirror, Towel Rack, Bath Mat & Shower Glass Partition
    const bMirror = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.85, 0.7),
      makeMat(0xa8d0e6, 0.15, { metalness: 0.6, emissive: 0x3b5b70, emissiveIntensity: 0.25 })
    );
    bMirror.position.set(ox + 6.35, oy + 1.65, -4.2);
    const towelBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6), brassMat);
    towelBar.rotation.z = Math.PI / 2;
    towelBar.position.set(ox + 4.7, oy + 1.25, -2.95);
    const towel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.48, 0.06), makeMat(0xf4f1e8, 0.9));
    towel.position.set(ox + 4.7, oy + 1.02, -2.96);
    const bathMat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.03, 0.55), makeMat(0x457b9d, 0.95));
    bathMat.position.set(ox + 5.1, oy + 0.02, -4.2);
    const showerGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 2.1, 1.35),
      new THREE.MeshStandardMaterial({ color: 0xa8e6ff, transparent: true, opacity: 0.28, roughness: 0.15 })
    );
    showerGlass.position.set(ox + 4.2, oy + 1.05, -4.75);
    parentGrp.add(bMirror, towelBar, towel, bathMat, showerGlass);

    // Balcony: Bistro Table, 2 Chairs & Potted Plant
    const bTable = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 10), ironMat);
    bTable.position.set(ox + 1.6, oy + 0.68, -6.5);
    const bLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.68, 8), ironMat);
    bLeg.position.set(ox + 1.6, oy + 0.34, -6.5);
    const bPot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.32, 8), potClay);
    bPot.position.set(ox - 2.4, oy + 0.16, -6.6);
    const bPlant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), plantGreen);
    bPlant.position.set(ox - 2.4, oy + 0.5, -6.6);
    parentGrp.add(bTable, bLeg, bPot, bPlant);

    // EXTRA SUITE DETAILS, PLANTS & PHYSICAL 3D CLUE OBJECTS
    const pillowMat = makeMat(0xf4f1e8, 0.9);
    const accentMat = makeMat(cfg.blanket, 0.85);
    const ceramicMat = makeMat(0xeef2f6, 0.35);

    // Living Room: Sofa cushions, coffee mug, wall clock & standing floor lamp
    [-0.65, 0.65].forEach((cx) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.18), accentMat);
      cushion.position.set(ox + cx, oy + 0.58, -1.02);
      parentGrp.add(cushion);
    });
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.1, 8), ceramicMat);
    mug.position.set(ox - 0.32, oy + 0.45, -2.45);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12), brassMat);
    clock.rotation.x = Math.PI / 2;
    clock.position.set(ox + 2.86, oy + 2.15, -0.6);
    const fLampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.55, 8), brassMat);
    fLampPole.position.set(ox - 2.35, oy + 0.78, -0.5);
    const fLampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.3, 8),
      makeMat(0xffe4ad, 0.3, { emissive: 0xffc875, emissiveIntensity: 0.75 })
    );
    fLampShade.position.set(ox - 2.35, oy + 1.62, -0.5);
    parentGrp.add(mug, clock, fLampPole, fLampShade);

    // Bedroom: Bed pillows, potted plant & Interactive 3D Desk Diary (Clue Object)
    [-0.35, 0.35].forEach((pz) => {
      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.52), pillowMat);
      pillow.position.set(ox - 5.95, oy + 0.65, -3.6 + pz);
      parentGrp.add(pillow);
    });
    const bPlantPot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.3, 8), potClay);
    bPlantPot.position.set(ox - 3.6, oy + 0.15, -4.85);
    const bPlantLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), plantGreen);
    bPlantLeaf.position.set(ox - 3.6, oy + 0.48, -4.85);
    parentGrp.add(bPlantPot, bPlantLeaf);

    // Interactive 3D Bedroom Desk Diary
    const diaryGroup = new THREE.Group();
    diaryGroup.position.set(ox - 4.6, oy + 0.78, 0.55);
    const diaryCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.06, 0.26),
      makeMat(0x7c1d2e, 0.6, { emissive: 0xf6b96b, emissiveIntensity: 0.3 })
    );
    const diaryPen = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), brassMat);
    diaryPen.rotation.z = Math.PI / 2;
    diaryPen.position.set(0.04, 0.05, 0.16);
    diaryGroup.add(diaryCover, diaryPen);
    parentGrp.add(diaryGroup);
    registerInteractable(`${cfg.id}_diary`, `${cfg.id} Desk Diary`, 'diary', diaryGroup, {
      clueText: `Personal Diary in ${cfg.id}: Mostly routine hotel notes and sketches.`,
      flatId: cfg.id,
    });

    // Kitchen: Kettle, stacked plates, fruit bowl & Visible 3D Glass Vial inside Cupboard
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.22, 8), makeMat(0xcfd8e3, 0.3, { metalness: 0.4 }));
    kettle.position.set(ox + 5.85, oy + 1.02, -0.45);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.06, 10), ceramicMat);
    plate.position.set(ox + 4.3, oy + 0.76, 0.1);
    const fruit = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), makeMat(0xe76f51, 0.7));
    fruit.position.set(ox + 4.3, oy + 0.85, 0.1);
    const glassVial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.18, 8),
      makeMat(0x38ff8c, 0.15, { emissive: 0x38ff8c, emissiveIntensity: 0.75, transparent: true, opacity: 0.85 })
    );
    glassVial.position.set(ox + 5.88, oy + 1.48, -0.52);
    parentGrp.add(kettle, plate, fruit, glassVial);

    // Bathroom: Soap dispenser & small fern
    const soap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), makeMat(0x6ff2e3, 0.3));
    soap.position.set(ox + 5.9, oy + 0.94, -3.9);
    const bFern = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), plantGreen);
    bFern.position.set(ox + 5.9, oy + 1.0, -4.5);
    parentGrp.add(soap, bFern);

    // Balcony: 2 Chairs, Lantern & Interactive Hidden Note in Planter
    [-0.65, 0.65].forEach((bx) => {
      const bChair = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.44, 0.4), ironMat);
      bChair.position.set(ox + 1.6 + bx, oy + 0.22, -6.5);
      parentGrp.add(bChair);
    });
    const balcNoteGrp = new THREE.Group();
    balcNoteGrp.position.set(ox - 2.4, oy + 0.56, -6.35);
    const balcNote = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.03, 0.18),
      makeMat(0xf5e8c7, 0.5, { emissive: 0xf6b96b, emissiveIntensity: 0.45 })
    );
    balcNoteGrp.add(balcNote);
    parentGrp.add(balcNoteGrp);
    registerInteractable(`${cfg.id}_balc_note`, `${cfg.id} Balcony Note`, 'note', balcNoteGrp, {
      clueText: `Tucked into the ${cfg.id} balcony planter: A crumpled room-service receipt.`,
      flatId: cfg.id,
    });

    // Selection outline
    const hl = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(12.9, 3.3, 8.9)),
      new THREE.LineBasicMaterial({ color: 0x6ff2e3, transparent: true, opacity: 0.6 })
    );
    hl.position.set(ox, oy + 1.7, -3.0);
    hl.visible = false;
    parentGrp.add(hl);
    roomHighlights.set(cfg.id, hl);
  }

  FLAT_CONFIGS.forEach(buildFullFlat);

  // Moon backdrop
  const moon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 14), new THREE.MeshBasicMaterial({ color: 0xdfe9ff }));
  moon.position.set(-10, 16, -24);
  root.add(moon);

  function updateInteractables(dt) {
    interactables.forEach((item) => {
      if (item.kind === 'door' || item.kind === 'cupboard') {
        item.targetAngle = item.open ? item.openAngle : 0;
        item.currentAngle += (item.targetAngle - item.currentAngle) * Math.min(1, dt * 7);
        item.pivot.rotation.y = item.currentAngle;
        if (item.collider) item.collider.active = !item.open;
      } else if (item.kind === 'drawer') {
        const tz = item.open ? item.openZ : item.closedZ;
        item.tray.position.z += (tz - item.tray.position.z) * Math.min(1, dt * 8);
      } else if (item.kind === 'tap' && item.stream) {
        item.stream.visible = item.on;
      } else if (item.kind === 'tv' && item.screenMat) {
        item.screenMat.emissiveIntensity = item.on ? 0.65 + Math.sin(performance.now() * 0.008) * 0.15 : 0.0;
      } else if (item.kind === 'light' && item.light) {
        item.light.intensity = item.on ? 3.2 : 0.15;
      }
    });
  }

  return {
    root,
    roomHighlights,
    propMap,
    roomLights,
    colliders,
    wallMeshes,
    interactables,
    doors,
    ceilingsGroup,
    floor2Group,
    updateInteractables,
    elevator: null,
  };
}
