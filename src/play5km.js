// Stage R: Full Playable 5 km Explorer Controller (On-Foot + Coastal Roadster Driving + Launch Boating).
// Seamlessly switches between Free Camera Orbit, On-Foot Walking/Sprinting, Driving across all 40.87 km
// of spline roads & sea/river bridges, and Boating across the 5 km Mediterranean coastline.

import * as THREE from 'three';
import { WORLD_5KM, HALF_5KM, WORLD_CONFIG, map5kmToWorld, worldToMap5km } from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km } from './terrain5km.js';
import { sample5kmBridgeDeckHeight } from './roads5km.js';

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
  const paint = new THREE.MeshStandardMaterial({ color: '#c94c32', roughness: 0.32, metalness: 0.36 });
  const glass = new THREE.MeshStandardMaterial({ color: '#273a48', roughness: 0.2, metalness: 0.5 });
  const chrome = new THREE.MeshStandardMaterial({ color: '#e6eaee', roughness: 0.3, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1d2126', roughness: 0.85 });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff5c8' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#eb3b2d' });

  // Forward = +Z, Up = +Y
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.66, 4.5), paint);
  chassis.position.y = 0.64;
  chassis.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 2.15), glass);
  cabin.position.set(0, 1.15, -0.2);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.14, 1.7), paint);
  roof.position.set(0, 1.46, -0.28);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.22, 0.16), chrome);
  grille.position.set(0, 0.46, 2.28);
  g.add(chassis, cabin, roof, grille);

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.1), headMat);
    hl.position.set(sx, 0.68, 2.26);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.1), tailMat);
    tl.position.set(sx, 0.7, -2.26);
    g.add(hl, tl);
  }
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 12);
  wheelGeo.rotateZ(Math.PI * 0.5);
  for (const wx of [-0.94, 0.94]) {
    for (const wz of [-1.36, 1.36]) {
      const wh = new THREE.Mesh(wheelGeo, tireMat);
      wh.position.set(wx, 0.38, wz);
      wh.castShadow = true;
      g.add(wh);
    }
  }
  return g;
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
 * Create the playable 5 km Explorer controller (walk, drive car across 40.87 km roads/bridges, or boat on sea).
 */
export function create5kmPlayController() {
  const group = new THREE.Group();
  group.name = 'Player5km_Root';

  const avatar = makeAvatarMesh();
  const roadster = makeRoadsterMesh();
  const boat = makeBoatMesh();
  group.add(avatar.group, roadster, boat);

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
    cruise: false,
    camYawOffset: 0,
    stride: 0,
  };

  function syncVisibility() {
    group.visible = state.active;
    avatar.group.visible = state.active && state.mode === 'foot';
    roadster.visible = state.active && state.mode === 'car';
    boat.visible = state.active && state.mode === 'boat';
  }
  syncVisibility();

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
    state.cruise = false;

    if (forceMode) {
      state.mode = forceMode;
    } else if (surfY < 0.3 && rawY < -0.3) {
      state.mode = 'boat';
    } else if (state.mode === 'boat' && surfY >= 1.0) {
      state.mode = 'car';
    }
    state.y = state.mode === 'boat' ? 0 : Math.max(0.2, surfY);
    syncVisibility();
    applyTransforms(0);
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
    syncVisibility();
  }

  /** Toggle between on-foot and driving (or boating when at the coast/water). */
  function toggleVehicle() {
    if (!state.active) return state.mode;
    const rawY = getRawTerrainHeight5km(state.x, state.z);
    const surfY = get5kmSurfaceHeight(state.x, state.z);
    if (state.mode === 'foot') {
      state.mode = surfY < 1.2 && rawY < 0.5 ? 'boat' : 'car';
    } else {
      state.mode = 'foot';
      state.speed = 0;
      state.cruise = false;
      state.y = Math.max(0.2, surfY);
    }
    syncVisibility();
    applyTransforms(0);
    return state.mode;
  }

  function applyTransforms(elapsed) {
    const activeObj = state.mode === 'car' ? roadster : state.mode === 'boat' ? boat : avatar.group;
    activeObj.position.set(state.x, state.y, state.z);

    if (state.mode === 'car') {
      const fx = Math.sin(state.yaw), fz = Math.cos(state.yaw);
      const rx = fz, rz = -fx;
      const yF = get5kmSurfaceHeight(state.x + fx * 1.8, state.z + fz * 1.8);
      const yB = get5kmSurfaceHeight(state.x - fx * 1.8, state.z - fz * 1.8);
      const yL = get5kmSurfaceHeight(state.x - rx * 0.9, state.z - rz * 0.9);
      const yR = get5kmSurfaceHeight(state.x + rx * 0.9, state.z + rz * 0.9);
      const pitch = THREE.MathUtils.clamp(-Math.atan2(yF - yB, 3.6), -0.35, 0.35);
      const roll = THREE.MathUtils.clamp(Math.atan2(yL - yR, 1.8) - state.steer * state.speed * 0.004, -0.25, 0.25);
      roadster.rotation.set(pitch, state.yaw, roll, 'YXZ');
    } else if (state.mode === 'boat') {
      const bob = Math.sin(elapsed * 2.2) * 0.14;
      boat.position.y = -0.05 + bob;
      boat.rotation.set(-Math.min(0.12, state.speed * 0.005), state.yaw, -state.steer * 0.16, 'YXZ');
    } else {
      avatar.group.rotation.set(0, state.yaw, 0);
      const swing = Math.sin(state.stride) * Math.min(0.65, Math.abs(state.speed) * 0.12);
      avatar.legL.rotation.x = swing;
      avatar.legR.rotation.x = -swing;
    }
  }

  /**
   * Step playable explorer physics and update chase camera (if camera & controls provided).
   * @param {number} dt Fixed or clamped frame delta (s)
   * @param {{ forward?:boolean, back?:boolean, left?:boolean, right?:boolean, sprint?:boolean, jump?:boolean }} keys
   * @param {number} elapsed
   * @param {THREE.Camera|null} camera
   * @param {object|null} controls
   */
  function update(dt, keys = {}, elapsed = 0, camera = null, controls = null) {
    if (!state.active) return;
    const h = Math.min(dt, 0.05);
    const throttleIn = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0);
    const steerIn = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);

    if (keys.back || keys.jump) state.cruise = false;

    if (state.mode === 'car') {
      const throttle = throttleIn !== 0 ? throttleIn : state.cruise ? 0.65 : 0;
      const maxFwd = 32.5; // ~117 km/h
      const maxRev = -11.0;
      // Snappy Pre-F0 calibrated rack response
      const targetSteer = steerIn * (1.0 - Math.min(0.55, Math.abs(state.speed) / 48));
      state.steer += (targetSteer - state.steer) * Math.min(1, h * 11.5);

      if (keys.jump) {
        // Space handbrake
        state.speed *= Math.max(0, 1 - h * 6.0);
      } else if (throttle > 0) {
        state.speed = Math.min(maxFwd, state.speed + throttle * 16.5 * h);
      } else if (throttle < 0) {
        state.speed = Math.max(maxRev, state.speed + throttle * 18.0 * h);
      } else {
        state.speed *= Math.max(0, 1 - h * 1.4);
      }

      if (Math.abs(state.speed) > 0.15) {
        const dirSign = state.speed >= 0 ? 1 : -1;
        const yawRate = state.steer * Math.min(2.15, Math.abs(state.speed) * 0.24) * dirSign;
        state.yaw += yawRate * h;
      }

      const nx = THREE.MathUtils.clamp(state.x + Math.sin(state.yaw) * state.speed * h, -HALF_5KM + 25, HALF_5KM - 25);
      const nz = THREE.MathUtils.clamp(state.z + Math.cos(state.yaw) * state.speed * h, -HALF_5KM + 25, HALF_5KM - 25);
      const nextSurf = get5kmSurfaceHeight(nx, nz);
      if (nextSurf >= 0.25) {
        state.x = nx;
        state.z = nz;
        state.y = nextSurf;
      } else {
        // Prevent driving off seawalls into deep ocean
        state.speed *= -0.25;
      }
    } else if (state.mode === 'boat') {
      const throttle = throttleIn !== 0 ? throttleIn : state.cruise ? 0.7 : 0;
      const maxBoat = 19.0; // ~68 km/h
      state.steer += (steerIn - state.steer) * Math.min(1, h * 4.5);
      if (throttle !== 0) {
        state.speed = THREE.MathUtils.clamp(state.speed + throttle * 9.5 * h, -6.5, maxBoat);
      } else {
        state.speed *= Math.max(0, 1 - h * 1.1);
      }
      state.yaw += state.steer * (0.65 + Math.abs(state.speed) * 0.04) * h;
      const nx = THREE.MathUtils.clamp(state.x + Math.sin(state.yaw) * state.speed * h, -HALF_5KM + 25, HALF_5KM - 25);
      const nz = THREE.MathUtils.clamp(state.z + Math.cos(state.yaw) * state.speed * h, -HALF_5KM + 25, HALF_5KM - 25);
      const rawNext = getRawTerrainHeight5km(nx, nz);
      if (rawNext <= 0.1) {
        state.x = nx;
        state.z = nz;
        state.y = 0;
      } else {
        state.speed *= -0.2;
      }
    } else {
      // On-foot walking & sprinting across all 12 districts
      state.yaw += steerIn * 2.5 * h;
      const targetSpd = throttleIn * (keys.sprint ? 10.5 : 5.8);
      state.speed += (targetSpd - state.speed) * Math.min(1, h * 10);
      const nx = THREE.MathUtils.clamp(state.x + Math.sin(state.yaw) * state.speed * h, -HALF_5KM + 20, HALF_5KM - 20);
      const nz = THREE.MathUtils.clamp(state.z + Math.cos(state.yaw) * state.speed * h, -HALF_5KM + 20, HALF_5KM - 20);
      const groundY = Math.max(0.2, get5kmSurfaceHeight(nx, nz));
      if (get5kmSurfaceHeight(nx, nz) >= -0.3) {
        state.x = nx;
        state.z = nz;
      }
      if (keys.jump && state.y <= groundY + 0.08) state.vy = 7.4;
      state.vy -= 19.6 * h;
      state.y += state.vy * h;
      if (state.y <= groundY) {
        state.y = groundY;
        state.vy = 0;
      }
      state.stride += Math.abs(state.speed) * h * 2.2;
    }

    applyTransforms(elapsed);

    // Smooth third-person chase camera behind explorer/roadster/boat
    if (camera && controls) {
      const boom = state.mode === 'boat' ? 14.5 : state.mode === 'car' ? 10.2 : 6.4;
      const lift = state.mode === 'boat' ? 5.6 : state.mode === 'car' ? 3.8 : 2.8;
      const lookY = state.y + (state.mode === 'car' ? 1.5 : 1.7);
      const idealX = state.x - Math.sin(state.yaw) * boom;
      const idealZ = state.z - Math.cos(state.yaw) * boom;
      const idealGround = get5kmSurfaceHeight(idealX, idealZ);
      const idealY = Math.max(idealGround + 1.8, state.y + lift);

      const lerpK = Math.min(1, h * 6.5);
      camera.position.x += (idealX - camera.position.x) * lerpK;
      camera.position.y += (idealY - camera.position.y) * lerpK;
      camera.position.z += (idealZ - camera.position.z) * lerpK;
      controls.target.set(
        state.x + Math.sin(state.yaw) * 3.0,
        lookY,
        state.z + Math.cos(state.yaw) * 3.0,
      );
      controls.update();
    }
  }

  return {
    group,
    state,
    enterPlay,
    exitPlay,
    toggleVehicle,
    teleportToEN,
    toggleCruise: () => (state.cruise = !state.cruise),
    update,
  };
}
