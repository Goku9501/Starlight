// Stage R: Full Playable 5 km Explorer Controller (On-Foot + 120 Hz Coastal Roadster + Coastal Launch).
// Uses the Pre-F0 calibrated 120 Hz fixed-step bicycle tire & suspension model (src/dynamics.js)
// with articulated front steering wheels, rolling tires, 4-wheel terrain/bridge contact sampling,
// airtime gravity, smooth shoreline gliding, and low-lag chase camera across the entire 5 km × 5 km world.

import * as THREE from 'three';
import { WORLD_5KM, HALF_5KM, WORLD_CONFIG, map5kmToWorld, worldToMap5km } from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km } from './terrain5km.js';
import { sample5kmBridgeDeckHeight, sample5kmRoadSurface } from './roads5km.js';
import { resetDynamics, roadStep, waterStep, suspensionStep, tireMaterial, STEP } from './dynamics.js';

const MIN_LAND_Y = 0.22;
const WHEEL_RADIUS = 0.38;
const WHEEL_AXLE_FRONT = 1.14;
const WHEEL_AXLE_REAR = 1.14;
const WHEEL_HALF_TRACK = 0.94;
const WHEELBASE = WHEEL_AXLE_FRONT + WHEEL_AXLE_REAR;

// Dedicated 5 km Coastal Sports Roadster dynamics tuning (snappy rack, tight turning radius, planted grip)
const ROADSTER_SETUP = {
  mass: 920,
  power: 155,
  launch: 8200,
  drag: 0.72,
  cg: 0.42,
  lock: 0.66,
  brake: 11.4,
  grip: 1.22,
  frontDrive: 0.42,
  shifts: [10, 19, 28, 36],
  ride: 1.82,
  roll: 0.056,
  steer: [10.5, 38, 12.5, 42],
};

const ROADSTER_SPEC = {
  kind: 'land',
  maxSpeed: 31,
  boostSpeed: 40,
  reverseSpeed: 10.5,
  halfW: 0.97,
  halfL: 2.25,
  camDist: 7.6,
  camHeight: 3.25,
};

const BOAT_SPEC = {
  kind: 'water',
  maxSpeed: 18.5,
  boostSpeed: 25.5,
  reverseSpeed: 6.5,
  halfW: 1.3,
  halfL: 3.6,
  camDist: 12.6,
  camHeight: 5.0,
};

/** Canonical driveable / walkable surface height anywhere in the 5 km world (terrain + elevated bridges). */
export function get5kmSurfaceHeight(wx, wz) {
  const terrainY = getTerrainHeight5km(wx, wz);
  const { E, N } = worldToMap5km(wx, wz);
  const bridgeY = sample5kmBridgeDeckHeight(E, N);
  return bridgeY !== null ? Math.max(terrainY, bridgeY) : terrainY;
}

/** Resolve the closest named 5 km district for HUD display & telemetry. */
export function get5kmDistrictAtEN(E, N) {
  let best = WORLD_CONFIG.districts[0];
  let bestD = Infinity;
  for (const d of WORLD_CONFIG.districts) {
    const dist = Math.hypot(E - d.anchorKm[0] * 1000, N - d.anchorKm[1] * 1000);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return { id: best.id, name: best.name, distM: Math.round(bestD) };
}

function makeAvatarMesh() {
  const g = new THREE.Group();
  g.name = 'Player5km_Explorer';
  const matShirt = new THREE.MeshStandardMaterial({ color: '#247e88', roughness: 0.72 });
  const matPants = new THREE.MeshStandardMaterial({ color: '#333b44', roughness: 0.8 });
  const matSkin = new THREE.MeshStandardMaterial({ color: '#d9ab86', roughness: 0.7 });
  const matPack = new THREE.MeshStandardMaterial({ color: '#d48d3b', roughness: 0.75 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.72, 0.34), matShirt);
  body.position.y = 1.18;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), matSkin);
  head.position.y = 1.72;
  head.castShadow = true;
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.2), matPack);
  pack.position.set(0, 1.22, -0.24);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, 0.2), matPants);
  legL.position.set(-0.13, 0.42, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.84, 0.2), matPants);
  legR.position.set(0.13, 0.42, 0);

  g.add(body, head, pack, legL, legR);
  return { group: g, legL, legR };
}

function makeRoadsterMesh() {
  const g = new THREE.Group();
  g.name = 'Player5km_Roadster';
  const paint = new THREE.MeshStandardMaterial({ color: '#c94c32', roughness: 0.3, metalness: 0.38 });
  const glass = new THREE.MeshStandardMaterial({ color: '#243746', roughness: 0.18, metalness: 0.55 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#e6eaee', roughness: 0.28, metalness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1b1f24', roughness: 0.86 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cfd6dc', roughness: 0.32, metalness: 0.72 });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff5c8' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#b8251e' });

  // Forward = +Z, Up = +Y, Driver's Left = +X
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.62, 4.48), paint);
  chassis.position.y = 0.64;
  chassis.castShadow = true;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 1.55), paint);
  hood.position.set(0, 0.96, 1.28);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.54, 2.08), glass);
  cabin.position.set(0, 1.16, -0.22);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.12, 1.66), paint);
  roof.position.set(0, 1.46, -0.3);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.16), chrome);
  grille.position.set(0, 0.46, 2.26);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.26), paint);
  spoiler.position.set(0, 1.04, -2.08);
  g.add(chassis, hood, cabin, roof, grille, spoiler);

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.1), headMat);
    hl.position.set(sx, 0.68, 2.25);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.1), tailMat);
    tl.position.set(sx, 0.7, -2.25);
    g.add(hl, tl);
  }

  // Articulated 4-wheel running gear (front steer pivots + rolling tire/spoke hubs)
  const tireGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.3, 14);
  tireGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(WHEEL_RADIUS * 0.58, WHEEL_RADIUS * 0.58, 0.315, 10);
  rimGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = new THREE.BoxGeometry(0.33, 0.07, WHEEL_RADIUS * 1.08);

  const wheels = [];
  const frontSteerPivots = [];
  const rollSpinners = [];

  for (const [wx, wz, isFront] of [
    [WHEEL_HALF_TRACK, WHEEL_AXLE_FRONT, true],
    [-WHEEL_HALF_TRACK, WHEEL_AXLE_FRONT, true],
    [WHEEL_HALF_TRACK, -WHEEL_AXLE_REAR, false],
    [-WHEEL_HALF_TRACK, -WHEEL_AXLE_REAR, false],
  ]) {
    const hub = new THREE.Group();
    hub.position.set(wx, WHEEL_RADIUS, wz);
    hub.userData = { isFront, contact: 0 };

    const spin = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, rimMat);
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spin.add(tire, rim, spoke);
    hub.add(spin);
    g.add(hub);

    wheels.push(hub);
    rollSpinners.push(spin);
    if (isFront) frontSteerPivots.push(hub);
  }

  let spinAngle = 0;
  const runningGear = {
    wheels,
    front: WHEEL_AXLE_FRONT,
    rear: WHEEL_AXLE_REAR,
    wheelbase: WHEELBASE,
    radius: WHEEL_RADIUS,
    advance(distance, steerAngleRad) {
      spinAngle += distance / WHEEL_RADIUS;
      for (const s of rollSpinners) s.rotation.x = spinAngle;
      for (const p of frontSteerPivots) p.rotation.y = steerAngleRad;
    },
  };

  return { group: g, runningGear, tailMat };
}

function makeBoatMesh() {
  const g = new THREE.Group();
  g.name = 'Player5km_CoastalBoat';
  const hullMat = new THREE.MeshStandardMaterial({ color: '#f6f2e8', roughness: 0.42, metalness: 0.14 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1e7886', roughness: 0.45, metalness: 0.2 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#9c7147', roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#273a48', roughness: 0.22, metalness: 0.5 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.05, 7.2), hullMat);
  hull.position.y = 0.45;
  hull.castShadow = true;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.24, 7.25), trimMat);
  stripe.position.y = 0.68;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 6.4), deckMat);
  deck.position.y = 1.02;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.85, 1.0, 2.4), glassMat);
  cab.position.set(0, 1.52, -0.4);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.16, 2.6), trimMat);
  roof.position.set(0, 2.06, -0.45);
  g.add(hull, stripe, deck, cab, roof);
  return g;
}

/**
 * Create the playable 5 km Explorer controller (walk, 120 Hz dynamics Roadster, or 120 Hz Coastal Launch).
 */
export function create5kmPlayController() {
  const group = new THREE.Group();
  group.name = 'Player5km_Root';

  const avatar = makeAvatarMesh();
  const roadsterKit = makeRoadsterMesh();
  const roadster = roadsterKit.group;
  const boat = makeBoatMesh();
  group.add(avatar.group, roadster, boat);

  // Full dynamics.js vehicle descriptors (V05 agile sports roadster & V06 coastal boat)
  const carVeh = {
    type: 'V05',
    spec: ROADSTER_SPEC,
    root: roadster,
    runningGear: roadsterKit.runningGear,
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    braking: false,
    surface: 'asphalt',
    motion: null,
  };
  function resetCar5km() {
    resetDynamics(carVeh);
    carVeh.motion.setup = ROADSTER_SETUP;
  }
  resetCar5km();

  const boatVeh = {
    type: 'V06',
    spec: BOAT_SPEC,
    root: boat,
    runningGear: null,
    yaw: 0,
    speed: 0,
    steerAngle: 0,
    braking: false,
    surface: 'water',
    motion: null,
  };
  resetDynamics(boatVeh);

  const state = {
    active: false,
    mode: 'foot', // 'foot' | 'car' | 'boat'
    x: 0,
    y: 50,
    z: 0,
    vy: 0,
    yaw: 0,
    speed: 0,
    steer: 0,
    lateral: 0,
    yawRate: 0,
    roadAngle: 0,
    braking: false,
    gear: 1,
    surface: 'asphalt',
    airborne: false,
    cruise: false,
    camYawOffset: 0,
    stride: 0,
  };

  // Scratch vectors & chase camera state (ported from src/vehicles.js for < 1° turn lag)
  const surfNormal = new THREE.Vector3();
  const fwdVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const chaseArm = new THREE.Vector3();
  const inputScratch = { direction: 0, steer: 0, brake: false, full: false, cruise: false, parking: false };

  let orbiting = false;
  let manualTime = 0;
  let previousYaw = 0;
  let lookAhead = 0;
  let needsCameraSnap = true;
  let boundControls = null;

  function ensureOrbitListeners(controls) {
    if (!controls || boundControls === controls || typeof controls.addEventListener !== 'function') return;
    boundControls = controls;
    controls.addEventListener('start', () => {
      orbiting = true;
    });
    controls.addEventListener('end', () => {
      orbiting = false;
      manualTime = 1.35;
    });
  }

  function syncVisibility() {
    group.visible = state.active;
    avatar.group.visible = state.active && state.mode === 'foot';
    roadster.visible = state.active && state.mode === 'car';
    boat.visible = state.active && state.mode === 'boat';
  }
  syncVisibility();

  /** 4-wheel terrain + bridge contact sampling for authentic pitch, roll, slope gravity & grip. */
  function readCarContact(snap = false) {
    const m = carVeh.motion;
    const x = carVeh.root.position.x;
    const z = carVeh.root.position.z;
    const sy = Math.sin(carVeh.yaw);
    const cy = Math.cos(carVeh.yaw);
    const centre = get5kmSurfaceHeight(x, z);
    const { E, N } = worldToMap5km(x, z);
    const surf = sample5kmRoadSurface(E, N);
    carVeh.surface = surf;
    const [baseGrip, rolling] = tireMaterial('V05', surf);
    const grip = Math.max(0.94, baseGrip);

    let front = 0,
      rear = 0,
      across = 0,
      nf = 0,
      nr = 0,
      track = 0;
    for (const w of carVeh.runningGear.wheels) {
      const p = w.position;
      const wx = x + cy * p.x + sy * p.z;
      const wz = z - sy * p.x + cy * p.z;
      const h = get5kmSurfaceHeight(wx, wz);
      const contact = THREE.MathUtils.clamp(h, centre - 0.52, centre + 0.52);
      w.userData.contact = contact;
      if (w.userData.isFront) {
        front += contact;
        nf++;
      } else {
        rear += contact;
        nr++;
      }
      across += contact * Math.sign(p.x);
      track += Math.abs(p.x);
    }
    m.frontGrip = grip;
    m.rearGrip = grip;
    m.rolling = rolling;
    m.grade = THREE.MathUtils.clamp((front / nf - rear / nr) / WHEELBASE, -0.45, 0.45);
    m.bank = THREE.MathUtils.clamp(across / track, -0.32, 0.32);
    m.normal = 1 / Math.hypot(1, m.grade, m.bank);
    m.ground = Math.max(centre - 0.04, front / nf - m.grade * WHEEL_AXLE_FRONT);
    if (snap) {
      m.height = m.ground;
      m.heave = 0;
      m.pitch = m.grade;
      m.pitchRate = 0;
      m.roll = m.bank;
      m.rollRate = 0;
      state.vy = 0;
      state.airborne = false;
    }
  }

  function seatRoadster() {
    const m = carVeh.motion;
    const sy = Math.sin(carVeh.yaw);
    const cy = Math.cos(carVeh.yaw);
    const pitch = THREE.MathUtils.clamp(m.pitch, m.grade - 0.085, m.grade + 0.085);
    const roll = THREE.MathUtils.clamp(m.roll, m.bank - 0.11, m.bank + 0.11);
    fwdVec.set(sy, pitch, cy).normalize();
    rightVec.set(cy, roll, -sy).normalize();
    surfNormal.crossVectors(fwdVec, rightVec).normalize();
    rightVec.crossVectors(surfNormal, fwdVec).normalize();

    roadster.position.set(carVeh.root.position.x, m.height, carVeh.root.position.z);
    for (const w of carVeh.runningGear.wheels) {
      const p = w.position;
      const ext = (w.userData.contact - m.height - p.z * fwdVec.y - p.x * rightVec.y) / Math.max(0.4, surfNormal.y);
      p.y = WHEEL_RADIUS + THREE.MathUtils.clamp(ext, -0.15, 0.13);
    }
    rotMat.makeBasis(rightVec, surfNormal, fwdVec);
    roadster.quaternion.setFromRotationMatrix(rotMat);
    roadsterKit.tailMat.color.setHex(carVeh.braking ? 0xff2819 : 0xaa241d);
  }

  function syncStateFromVehicle() {
    if (state.mode === 'car') {
      const m = carVeh.motion;
      state.x = carVeh.root.position.x;
      state.y = m.height;
      state.z = carVeh.root.position.z;
      state.yaw = carVeh.yaw;
      state.speed = carVeh.speed;
      state.steer = carVeh.steerAngle;
      state.lateral = m.lateral;
      state.yawRate = m.yawRate;
      state.roadAngle = m.roadAngle;
      state.braking = carVeh.braking;
      state.gear = m.gear;
      state.surface = carVeh.surface;
    } else if (state.mode === 'boat') {
      const m = boatVeh.motion;
      state.x = boatVeh.root.position.x;
      state.y = boatVeh.root.position.y;
      state.z = boatVeh.root.position.z;
      state.yaw = boatVeh.yaw;
      state.speed = boatVeh.speed;
      state.steer = boatVeh.steerAngle;
      state.lateral = m.lateral;
      state.yawRate = m.yawRate;
      state.roadAngle = 0;
      state.braking = boatVeh.braking;
      state.surface = 'water';
      state.airborne = false;
    }
  }

  function snapCamera(camera, controls) {
    if (!camera || !controls) return;
    const isBoat = state.mode === 'boat';
    const isCar = state.mode === 'car';
    const dist = isBoat ? BOAT_SPEC.camDist : isCar ? ROADSTER_SPEC.camDist : 6.4;
    const height = isBoat ? BOAT_SPEC.camHeight : isCar ? ROADSTER_SPEC.camHeight : 2.8;
    const lookY = state.y + (isBoat ? 2.1 : isCar ? 1.45 : 1.7);
    const sy = Math.sin(state.yaw);
    const cy = Math.cos(state.yaw);
    const cx = state.x - sy * dist;
    const cz = state.z - cy * dist;
    const camGround = get5kmSurfaceHeight(cx, cz);
    controls.target.set(state.x + sy * 1.2, lookY, state.z + cy * 1.2);
    camera.position.set(cx, Math.max(camGround + 1.6, state.y + height), cz);
    previousYaw = state.yaw;
    lookAhead = 0;
    manualTime = 0;
    orbiting = false;
    needsCameraSnap = false;
    controls.update();
  }

  /** Spawn or teleport the playable explorer to any 5 km map coordinate (E, N). */
  function teleportToEN(E, N, forceMode = null) {
    const clampedE = THREE.MathUtils.clamp(E, 40, WORLD_5KM - 40);
    const clampedN = THREE.MathUtils.clamp(N, 40, WORLD_5KM - 40);
    const w = map5kmToWorld(clampedE, clampedN);
    const surfY = get5kmSurfaceHeight(w.x, w.z);
    const rawY = getRawTerrainHeight5km(w.x, w.z);

    state.x = w.x;
    state.z = w.z;
    state.speed = 0;
    state.vy = 0;
    state.lateral = 0;
    state.yawRate = 0;
    state.steer = 0;
    state.roadAngle = 0;
    state.braking = false;
    state.airborne = false;
    state.cruise = false;

    if (forceMode) {
      state.mode = forceMode;
    } else if (surfY < 0.3 && rawY < -0.3) {
      state.mode = 'boat';
    } else if (state.mode === 'boat' && surfY >= 1.0) {
      state.mode = 'car';
    }
    state.y = state.mode === 'boat' ? 0 : Math.max(0.2, surfY);

    carVeh.root.position.set(state.x, state.y, state.z);
    carVeh.yaw = state.yaw;
    resetCar5km();
    readCarContact(true);
    seatRoadster();

    boatVeh.root.position.set(state.x, -0.05, state.z);
    boatVeh.yaw = state.yaw;
    resetDynamics(boatVeh);
    boat.rotation.set(0, state.yaw, 0, 'YXZ');

    avatar.group.position.set(state.x, state.y, state.z);
    avatar.group.rotation.set(0, state.yaw, 0);

    previousYaw = state.yaw;
    needsCameraSnap = true;
    syncVisibility();
  }

  function enterPlay(E, N, mode = 'car', yaw = null) {
    state.active = true;
    if (typeof yaw === 'number' && Number.isFinite(yaw)) state.yaw = yaw;
    teleportToEN(E, N, mode);
  }

  function exitPlay() {
    state.active = false;
    state.speed = 0;
    state.cruise = false;
    resetCar5km();
    resetDynamics(boatVeh);
    syncVisibility();
  }

  /** Toggle between on-foot and driving (or boating when at the coast/water). */
  function toggleVehicle() {
    if (!state.active) return state.mode;
    const rawY = getRawTerrainHeight5km(state.x, state.z);
    const surfY = get5kmSurfaceHeight(state.x, state.z);
    const nextMode = state.mode === 'foot' ? (surfY < 1.2 && rawY < 0.5 ? 'boat' : 'car') : 'foot';
    const { E, N } = worldToMap5km(state.x, state.z);
    teleportToEN(E, N, nextMode);
    return state.mode;
  }

  /** Run a single 120 Hz fixed physics substep for the Coastal Roadster. */
  function stepCarFixed(input) {
    const m = carVeh.motion;
    const prevSpeed = carVeh.speed;
    const prevLat = m.lateral;
    readCarContact(false);
    roadStep(carVeh, input);

    // Active torque-vectoring & rear-steer assist for crisp open-world turn-in & instant centering.
    // Respects the sports-tire grip ceiling (~1.20 g) and releases during handbrake slides (X).
    if (!input.parking && Math.abs(carVeh.speed) > 0.35) {
      const u = carVeh.speed;
      const spd = Math.abs(u);
      const maxLatG = 11.8 * Math.min(1.0, m.frontGrip);
      const kinYaw = (u * Math.tan(m.roadAngle) * 1.15) / WHEELBASE;
      const gripCapYaw = Math.min(2.55, maxLatG / Math.max(2.1, spd));
      const desiredYaw = THREE.MathUtils.clamp(kinYaw, -gripCapYaw, gripCapYaw);
      const rate = input.steer === 0 ? 20 : 15;
      m.yawRate = THREE.MathUtils.damp(m.yawRate, desiredYaw, rate, STEP);
      // Keep lateral velocity coherent with yaw so cornering roll & slip feel crisp without mushy understeer
      const targetLat = THREE.MathUtils.clamp(m.lateral, -spd * 0.26, spd * 0.26);
      m.lateral = THREE.MathUtils.damp(m.lateral, targetLat, 8, STEP);
      m.ay = THREE.MathUtils.damp(m.ay, u * m.yawRate, 16, STEP);
    }

    const angle = m.yawRate * STEP;
    const midYaw = carVeh.yaw + angle * 0.5;
    const travel = (prevSpeed + carVeh.speed) * 0.5 * STEP;
    const latTravel = (prevLat + m.lateral) * 0.5 * STEP;
    const sx = Math.sin(midYaw);
    const cz = Math.cos(midYaw);
    const dx = travel * sx + latTravel * cz;
    const dz = travel * cz - latTravel * sx;

    const lim = HALF_5KM - 25;
    const nx = THREE.MathUtils.clamp(carVeh.root.position.x + dx, -lim, lim);
    const nz = THREE.MathUtils.clamp(carVeh.root.position.z + dz, -lim, lim);
    const nextSurf = get5kmSurfaceHeight(nx, nz);

    carVeh.yaw += angle;
    if (nextSurf >= MIN_LAND_Y) {
      carVeh.root.position.x = nx;
      carVeh.root.position.z = nz;
    } else {
      // Smooth shoreline sliding instead of jarring bounce-back
      const sxOnly = get5kmSurfaceHeight(nx, carVeh.root.position.z);
      const szOnly = get5kmSurfaceHeight(carVeh.root.position.x, nz);
      if (sxOnly >= MIN_LAND_Y) {
        carVeh.root.position.x = nx;
        carVeh.speed *= 0.94;
      } else if (szOnly >= MIN_LAND_Y) {
        carVeh.root.position.z = nz;
        carVeh.speed *= 0.94;
      } else {
        carVeh.speed *= 0.65;
      }
      m.lateral *= 0.6;
    }

    // Re-read ground at new position for sprung body + hill-crest airtime
    readCarContact(false);
    if (!state.airborne && m.height - m.ground > 0.24 && Math.abs(carVeh.speed) > 9) {
      state.airborne = true;
      state.vy = m.heave + carVeh.speed * Math.max(0, m.grade);
    }
    if (state.airborne) {
      state.vy -= 9.81 * STEP;
      m.height += state.vy * STEP;
      if (m.height <= m.ground) {
        m.height = m.ground;
        m.heave = Math.max(-2.5, state.vy * 0.35);
        state.vy = 0;
        state.airborne = false;
      }
    } else {
      suspensionStep(m, m.ground);
    }
    carVeh.runningGear.advance(travel, m.roadAngle);
  }

  /** Run a single 120 Hz fixed physics substep for the Coastal Launch. */
  function stepBoatFixed(input) {
    const m = boatVeh.motion;
    const prevSpeed = boatVeh.speed;
    const prevLat = m.lateral;
    waterStep(boatVeh, input);
    // Crisper open-ocean helm authority for 5 km coastal sailing
    if (Math.abs(boatVeh.speed) > 0.3) {
      const targetBoatYaw = (boatVeh.steerAngle * boatVeh.speed) / (5.2 + 0.55 * Math.abs(boatVeh.speed));
      m.yawRate = THREE.MathUtils.damp(m.yawRate, targetBoatYaw, 5.5, STEP);
    }

    const angle = m.yawRate * STEP;
    const midYaw = boatVeh.yaw + angle * 0.5;
    const travel = (prevSpeed + boatVeh.speed) * 0.5 * STEP;
    const latTravel = (prevLat + m.lateral) * 0.5 * STEP;
    const sx = Math.sin(midYaw);
    const cz = Math.cos(midYaw);
    const dx = travel * sx + latTravel * cz;
    const dz = travel * cz - latTravel * sx;

    const lim = HALF_5KM - 25;
    const nx = THREE.MathUtils.clamp(boatVeh.root.position.x + dx, -lim, lim);
    const nz = THREE.MathUtils.clamp(boatVeh.root.position.z + dz, -lim, lim);
    boatVeh.yaw += angle;

    if (getRawTerrainHeight5km(nx, nz) <= 0.12) {
      boatVeh.root.position.x = nx;
      boatVeh.root.position.z = nz;
    } else {
      if (getRawTerrainHeight5km(nx, boatVeh.root.position.z) <= 0.12) {
        boatVeh.root.position.x = nx;
        boatVeh.speed *= 0.92;
      } else if (getRawTerrainHeight5km(boatVeh.root.position.x, nz) <= 0.12) {
        boatVeh.root.position.z = nz;
        boatVeh.speed *= 0.92;
      } else {
        boatVeh.speed *= 0.6;
      }
    }
  }

  /**
   * Step playable explorer / 120 Hz vehicle physics and update low-lag chase camera.
   * @param {number} dt Frame delta (s)
   * @param {{ forward?:boolean, back?:boolean, left?:boolean, right?:boolean, sprint?:boolean, jump?:boolean, handbrake?:boolean }} keys
   * @param {number} elapsed
   * @param {THREE.Camera|null} camera
   * @param {object|null} controls
   */
  function update(dt, keys = {}, elapsed = 0, camera = null, controls = null) {
    if (!state.active) return;
    ensureOrbitListeners(controls);
    const h = Math.min(Math.max(dt, 0), 0.1);

    const forward = !!keys.forward;
    const back = !!keys.back;
    const throttleIn = (forward ? 1 : 0) - (back ? 1 : 0);
    const steerIn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);

    if (back || keys.jump || keys.handbrake) state.cruise = false;

    inputScratch.direction = throttleIn;
    inputScratch.steer = steerIn;
    inputScratch.brake = !!keys.jump || (forward && back);
    inputScratch.full = !!keys.sprint;
    inputScratch.cruise = !!state.cruise;
    inputScratch.parking = !!keys.handbrake;

    if (state.mode === 'car') {
      const m = carVeh.motion;
      m.remainder += h;
      while (m.remainder + 1e-10 >= STEP) {
        stepCarFixed(inputScratch);
        m.remainder -= STEP;
      }
      seatRoadster();
      syncStateFromVehicle();
    } else if (state.mode === 'boat') {
      const m = boatVeh.motion;
      m.remainder += h;
      while (m.remainder + 1e-10 >= STEP) {
        stepBoatFixed(inputScratch);
        m.remainder -= STEP;
      }
      const wave = elapsed * 1.8;
      const plane = THREE.MathUtils.smoothstep(Math.abs(boatVeh.speed), 1, 15);
      boat.position.set(
        boatVeh.root.position.x,
        -0.12 + Math.sin(wave) * 0.1 + 0.18 * plane,
        boatVeh.root.position.z,
      );
      boat.rotation.set(
        THREE.MathUtils.damp(boat.rotation.x, -plane * 0.05 - m.ax * 0.012 + 0.018 * Math.cos(wave), 5, h),
        boatVeh.yaw,
        THREE.MathUtils.damp(boat.rotation.z, THREE.MathUtils.clamp(m.ay * 0.022, -0.15, 0.15) + 0.024 * Math.sin(wave * 0.73), 4, h),
        'YXZ',
      );
      syncStateFromVehicle();
    } else {
      // On-foot walking & sprinting across all 12 districts
      const stepH = Math.min(h, 0.05);
      state.yaw += steerIn * 2.6 * stepH;
      const targetSpd = throttleIn * (keys.sprint ? 10.5 : 5.8);
      state.speed += (targetSpd - state.speed) * Math.min(1, stepH * 10);
      const nx = THREE.MathUtils.clamp(state.x + Math.sin(state.yaw) * state.speed * stepH, -HALF_5KM + 20, HALF_5KM - 20);
      const nz = THREE.MathUtils.clamp(state.z + Math.cos(state.yaw) * state.speed * stepH, -HALF_5KM + 20, HALF_5KM - 20);
      const groundY = Math.max(0.2, get5kmSurfaceHeight(nx, nz));
      if (get5kmSurfaceHeight(nx, nz) >= -0.3) {
        state.x = nx;
        state.z = nz;
      }
      if (keys.jump && state.y <= groundY + 0.08) state.vy = 7.4;
      state.vy -= 19.6 * stepH;
      state.y += state.vy * stepH;
      if (state.y <= groundY) {
        state.y = groundY;
        state.vy = 0;
      }
      state.stride += Math.abs(state.speed) * stepH * 2.2;
      avatar.group.position.set(state.x, state.y, state.z);
      avatar.group.rotation.set(0, state.yaw, 0);
      const swing = Math.sin(state.stride) * Math.min(0.65, Math.abs(state.speed) * 0.12);
      avatar.legL.rotation.x = swing;
      avatar.legR.rotation.x = -swing;
    }

    // Crisp low-lag chase camera (< 1° turn lag, ported from src/vehicles.js)
    if (camera && controls) {
      if (needsCameraSnap) {
        snapCamera(camera, controls);
        return;
      }
      if (h > 0) {
        manualTime = Math.max(0, manualTime - h);
        const isCar = state.mode === 'car';
        const isBoat = state.mode === 'boat';
        const spec = isBoat ? BOAT_SPEC : ROADSTER_SPEC;
        const dirSign = state.speed < 0 ? -1 : 1;
        const moving = Math.abs(state.speed) > 0.45 || !isCar;
        const follow = !orbiting && manualTime <= 0 && (moving || Math.abs(state.yaw - previousYaw) > 1e-4);
        const fast = THREE.MathUtils.smoothstep(Math.abs(state.speed), 1, spec.maxSpeed);

        lookAhead = THREE.MathUtils.damp(lookAhead, follow && (isCar || isBoat) ? fast * 1.4 * dirSign : 0, 8, h);
        chaseArm.subVectors(camera.position, controls.target);

        const targetY = state.y + (isBoat ? 2.1 : isCar ? 1.45 : 1.7);
        controls.target.set(
          state.x + Math.sin(state.yaw) * lookAhead,
          THREE.MathUtils.damp(controls.target.y, targetY, 12, h),
          state.z + Math.cos(state.yaw) * lookAhead,
        );

        if (follow) {
          const turn = state.yaw - previousYaw;
          const carry = THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.88, -2.5 * h, 2.5 * h);
          const current = Math.atan2(-chaseArm.x, -chaseArm.z);
          const error = state.yaw - current - carry;
          const correction = Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-8.5 * h));
          const heading = current + THREE.MathUtils.clamp(carry + correction, -4.2 * h, 4.2 * h);
          const desiredDist = isBoat ? spec.camDist + fast * 1.5 : isCar ? spec.camDist + fast * 1.45 : 6.4;
          const desiredHeight = isBoat ? spec.camHeight - 0.9 + fast * 0.3 : isCar ? spec.camHeight - 0.9 + fast * 0.35 : 2.3;
          const length = THREE.MathUtils.damp(Math.hypot(chaseArm.x, chaseArm.z), desiredDist, 6, h);
          chaseArm.set(
            -Math.sin(heading) * length,
            THREE.MathUtils.damp(chaseArm.y, desiredHeight, 6, h),
            -Math.cos(heading) * length,
          );
        }
        previousYaw = state.yaw;
        camera.position.copy(controls.target).add(chaseArm);
        const camGround = get5kmSurfaceHeight(camera.position.x, camera.position.z);
        if (camera.position.y < camGround + 1.5) camera.position.y = camGround + 1.5;
      }
    }
  }

  return {
    group,
    state,
    enterPlay,
    exitPlay,
    toggleVehicle,
    teleportToEN,
    snapCamera,
    toggleCruise: () => (state.cruise = !state.cruise),
    getCarPhysics: () => carVeh,
    update,
  };
}
