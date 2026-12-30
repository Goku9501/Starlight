// Stage R / AAA Unified 5 km Playable Character, Vehicle Interaction & Third-Person Camera Controller.
// Uses all 18 detailed rigged character GLBs (C01-C18) with upgraded createLocomotion() Foot IK,
// driverRig() seated steering animation inside the real 16-vehicle V01-V06 GLB fleet, smooth
// walk-to-door boarding/exiting, swimming, and obstruction-avoiding third-person chase camera.

import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { WORLD_5KM, HALF_5KM, WORLD_CONFIG, map5kmToWorld, worldToMap5km } from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km } from './terrain5km.js';
import { sample5kmRoadDeckHeight } from './roads5km.js';
import { CHARACTER_ROSTER, loadGLB5km } from './assets5km.js';
import { createLocomotion } from './locomotion.js';
import { driverRig } from './driver.js';
import { create5kmCollisionWorld } from './collision5km.js';
import { create5kmVehicleFleet } from './vehicles5km.js';

const SLOW_WALK_SPEED = 1.0;
const WALK_SPEED = 1.62;
const RUN_SPEED = 5.4;
const SPRINT_SPEED = 6.7;
const STRAFE_SPEED = 1.55;
const SWIM_SPEED = 1.75;
const SWIM_SPRINT_SPEED = 2.75;
const JUMP_VELOCITY = 6.7;
const GRAVITY = -21.5;
const STEP_UP_MAX = 0.52;
const PLAYER_RADIUS = 0.4;

function shortestAngle(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

function enableShadows(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/** Canonical driveable / walkable surface height anywhere in the 5 km world (terrain + roads + bridges). */
export function get5kmSurfaceHeight(wx, wz) {
  const terrainY = getTerrainHeight5km(wx, wz);
  const { E, N } = worldToMap5km(wx, wz);
  const roadY = sample5kmRoadDeckHeight(E, N);
  return roadY !== null ? Math.max(terrainY, roadY) : terrainY;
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
  return { id: best.id, name: best.name, distM: Math.round(bestD), inside: bestD <= best.radiusM };
}

/**
 * Create the unified playable 5 km Explorer controller (rigged C01-C18 + full 16-vehicle fleet + camera).
 */
export function create5kmPlayController({ scene = null, collision = null, fleet = null, audio = null, onNotify = null } = {}) {
  const ownScene = scene || new THREE.Group();
  const col = collision || create5kmCollisionWorld();
  const vehFleet = fleet || create5kmVehicleFleet({ scene: ownScene, collision: col, audio, onNotify });

  const group = new THREE.Group();
  group.name = 'Player5km_Root';
  if (scene && group.parent !== scene) scene.add(group);

  // Soft ground contact shadow under soles (matches 1 km quality)
  const footShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.82, 0.64).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: 'varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 v; void main(){ gl_FragColor=vec4(.08,.05,.03,.38*(1.-smoothstep(.0,.5,length(v)))); }',
    }),
  );
  footShadow.position.y = 0.02;
  group.add(footShadow);

  // Cached rigged GLB characters (one per C01-C18 loaded on demand, zero primitive placeholders!)
  const heroes = new Map();
  let currentCharIndex = 6; // Default: C07 · Aria (Trail Explorer)
  let currentChar = CHARACTER_ROSTER[currentCharIndex];
  let activeModel = null;
  let activePose = null;
  let activeDriver = null;
  let selection = 0;
  let jumpHeld = false,
    exitRequested = false;

  // Smooth boarding / exiting animation state
  let transfer = null; // { vehicle, leaving, t, duration, startLocal, door, side, exitSpot }
  let greetTimer = 0;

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
    grounded: true,
    swimming: false,
    airborne: false,
    cruise: false,
    animState: 'idle',
    charId: currentChar.id,
    charName: currentChar.name,
    vehicleName: '',
    vehicleType: '',
    condition: 100,
    fuel: 100,
    lowRange: false,
    awd: false,
    diffLock: false,
    pitchDeg: 0,
    rollDeg: 0,
    camYawOffset: 0,
    stride: 0,
  };

  // Smooth velocity & camera state
  const velocity = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const chaseArm = new THREE.Vector3();
  const camTargetTmp = new THREE.Vector3();
  const camDesiredTmp = new THREE.Vector3();
  const inputScratch = { direction: 0, steer: 0, brake: false, full: false, cruise: false, parking: false };

  let coyoteTimer = 0;
  let jumpQueued = 0;
  let landingStun = 0;
  let waterTime = 0;
  let sprintHold = 0;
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
      manualTime = 1.4;
    });
  }

  /** Async load and activate any of the 18 detailed rigged GLB characters (C01-C18). */
  async function setCharacterByIndex(index) {
    const total = CHARACTER_ROSTER.length;
    const wrapped = ((index % total) + total) % total;
    const spec = CHARACTER_ROSTER[wrapped];
    const request = ++selection;
    function activate(entry) {
      if (request !== selection) return false;
      currentCharIndex = wrapped;
      currentChar = spec;
      state.charId = spec.id;
      state.charName = spec.name;
      activateHeroEntry(entry);
      return true;
    }
    if (heroes.has(spec.id)) return activate(heroes.get(spec.id));
    const gltf = await loadGLB5km(spec.file);
    if (request !== selection || !gltf) return false;

    const clone = SkeletonUtils.clone(gltf.scene);
    clone.visible = true;
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    enableShadows(clone);
    const motion = createLocomotion(clone, spec.id, { personality: spec.personality });
    const rig = driverRig(clone, spec.id, group, motion);
    const entry = { id: spec.id, clone, motion, rig };
    heroes.set(spec.id, entry);

    return activate(entry);
  }

  function activateHeroEntry(entry) {
    const drivenVeh = vehFleet.getActiveVehicle();
    if (activeModel && activeModel !== entry.clone) {
      activeDriver?.attach?.(null);
      activeModel.removeFromParent();
    }
    activeModel = entry.clone;
    activePose = entry.motion;
    activeDriver = entry.rig;
    if (drivenVeh && drivenVeh.cabin) {
      activeDriver?.attach?.(drivenVeh);
      activeDriver?.drive?.(drivenVeh, 0);
    } else {
      if (activeModel.parent !== group) group.add(activeModel);
      activeModel.position.set(0, 0, 0);
      activeModel.quaternion.identity();
      activeModel.scale.setScalar(1);
      activePose?.reset?.();
    }
    syncVisibility();
  }

  // Kick off preloading default hero C07 immediately in browser
  if (typeof window !== 'undefined') {
    setCharacterByIndex(currentCharIndex);
  }

  function syncVisibility() {
    const driving = vehFleet.isDriving() && !transfer;
    group.visible = state.active && !driving;
    footShadow.visible = state.active && !driving && state.grounded && !state.swimming;
  }
  syncVisibility();

  function strafeModeForCamera(keys, state) {
    return state.mode === 'foot' && (keys.strafe || keys.back || keys.left || keys.right);
  }

  function snapCamera(camera, controls) {
    if (!camera || !controls) return;
    const veh = vehFleet.getActiveVehicle();
    const isBoat = veh && veh.spec.kind === 'water';
    const isCar = veh && veh.spec.kind === 'land';
    const dist = isBoat ? veh.spec.camDist : isCar ? veh.spec.camDist : 4.6;
    const height = isBoat ? veh.spec.camHeight : isCar ? veh.spec.camHeight : 2.15;
    const lookY = state.y + (isBoat ? 2.1 : isCar ? 1.45 : 1.38);
    const sy = Math.sin(state.yaw);
    const cy = Math.cos(state.yaw);
    const cx = state.x - sy * dist;
    const cz = state.z - cy * dist;
    const camGround = col.ground(cx, cz, state.y + 8, 12);
    controls.target.set(state.x + sy * (isCar ? 1.2 : 0.4), lookY, state.z + cy * (isCar ? 1.2 : 0.4));
    camera.position.set(cx, Math.max(camGround + 1.2, state.y + height), cz);
    previousYaw = state.yaw;
    lookAhead = 0;
    manualTime = 0;
    orbiting = false;
    needsCameraSnap = false;
    controls.update();
  }

  function syncStateFromVehicle(v) {
    const m = v.motion;
    state.x = v.root.position.x;
    state.y = v.root.position.y;
    state.z = v.root.position.z;
    state.yaw = v.yaw;
    state.speed = v.speed;
    state.steer = v.steerAngle;
    state.lateral = m.lateral;
    state.yawRate = m.yawRate;
    state.roadAngle = m.roadAngle || 0;
    state.braking = v.braking;
    state.gear = m.gear || 1;
    state.surface = v.surface;
    state.grounded = !v.airborne && v.spec.kind === 'land';
    state.swimming = false;
    state.airborne = !!v.airborne;
    state.mode = v.spec.kind === 'water' ? 'boat' : 'car';
    state.vehicleName = v.name;
    state.vehicleType = v.type;
    state.vehicleId = v.id;
    state.condition = Math.round(v.condition);
    state.fuel = Math.round(v.fuel);
    state.lowRange = !!v.lowRange;
    state.awd = !!v.awd;
    state.diffLock = !!v.diffLock;
    state.pitchDeg = Math.round(THREE.MathUtils.radToDeg(m.pitch || 0));
    state.rollDeg = Math.round(THREE.MathUtils.radToDeg(m.roll || 0));
    state.animState = 'sit_drive';
  }

  /** Spawn or teleport the playable explorer/vehicle to any 5 km map coordinate (E, N) safely. */
  function teleportToEN(E, N, forceMode = null, savedId = null) {
    const clampedE = THREE.MathUtils.clamp(E, 40, WORLD_5KM - 40);
    const clampedN = THREE.MathUtils.clamp(N, 40, WORLD_5KM - 40);
    const w = map5kmToWorld(clampedE, clampedN);

    const selected = savedId || vehFleet.getActiveVehicle()?.id;
    exitRequested = jumpHeld = false;
    jumpQueued = coyoteTimer = greetTimer = sprintHold = landingStun = 0;
    transfer?.door?.open(0);
    // Cancel any active transfer or detach old vehicle cleanly
    transfer = null;
    if (vehFleet.isDriving()) {
      activeDriver?.attach?.(null);
      vehFleet.park();
    }

    const wantMode = forceMode || (col.waterDepth(w.x, w.z) > 0.7 ? 'boat' : state.mode === 'boat' ? 'car' : state.mode);

    state.speed = 0;
    state.vy = 0;
    state.lateral = 0;
    state.yawRate = 0;
    state.steer = 0;
    state.roadAngle = 0;
    state.braking = false;
    state.airborne = false;
    state.cruise = false;
    velocity.set(0, 0, 0);

    if (wantMode === 'boat') {
      const boat = vehFleet.summonNear(w.x, w.z, state.yaw, true, selected);
      if (boat) {
        if (boat.cabin) activeDriver?.attach?.(boat);
        syncStateFromVehicle(boat);
        needsCameraSnap = true;
        syncVisibility();
        return true;
      }
      // Fallback to dry on-foot if no water nearby (Audit #3: NEVER spawn boat underground!)
    } else if (wantMode === 'car') {
      const car = vehFleet.summonNear(w.x, w.z, state.yaw, false, selected);
      if (car) {
        if (car.cabin) activeDriver?.attach?.(car);
        syncStateFromVehicle(car);
        needsCameraSnap = true;
        syncVisibility();
        return true;
      }
      // Fallback to dry on-foot if over deep ocean (Audit #4: NEVER spawn car underwater!)
    }

    state.vehicleId = null;
    state.vehicleName = state.vehicleType = '';
    // On-foot spawn (supports dry ground OR graceful swimming if placed in sea)
    const land = col.safe(w.x, w.z, 260, null, 0.45);
    if (land) {
      state.x = land.x;
      state.y = land.y;
      state.z = land.z;
      state.swimming = false;
      state.grounded = true;
    } else if (col.waterDepth(w.x, w.z) > 0.5) {
      state.x = w.x;
      state.y = -0.95;
      state.z = w.z;
      state.swimming = true;
      state.grounded = false;
    } else {
      const nearby = col.findSafeLandNear(w.x, w.z, 35) || { x: w.x, y: Math.max(0.4, col.ground(w.x, w.z, 260, 4)), z: w.z };
      state.x = nearby.x;
      state.y = nearby.y;
      state.z = nearby.z;
      state.swimming = false;
      state.grounded = true;
    }
    state.mode = 'foot';
    state.vehicleName = '';
    state.vehicleType = '';
    group.position.set(state.x, state.y, state.z);
    group.rotation.y = state.yaw;
    activePose?.reset?.();
    previousYaw = state.yaw;
    needsCameraSnap = true;
    syncVisibility();
    return true;
  }

  function enterPlay(E, N, mode = 'foot', yaw = null, savedId = null) {
    state.active = true;
    if (typeof yaw === 'number' && Number.isFinite(yaw)) state.yaw = yaw;
    teleportToEN(E, N, mode, savedId);
    vehFleet.preloadNear(state.x, state.z);
  }

  function exitPlay() {
    transfer?.door?.open(0);
    exitRequested = false;
    state.active = false;
    state.speed = 0;
    state.cruise = false;
    transfer = null;
    if (vehFleet.isDriving()) {
      activeDriver?.attach?.(null);
      vehFleet.park();
    }
    syncVisibility();
  }

  function finishExit(spot) {
    const info = vehFleet.exitVehicle(false, spot);
    if (!info) {
      onNotify?.('Exit blocked. Move to a clear spot.');
      return;
    }
    activeDriver?.attach(null);
    Object.assign(state, {
      mode: 'foot',
      x: info.x,
      y: info.y,
      z: info.z,
      yaw: info.yaw,
      swimming: !!info.water,
      grounded: !info.water,
      airborne: false,
      speed: 0,
      vy: 0,
      cruise: false,
      vehicleId: null,
      vehicleName: '',
      vehicleType: '',
    });
    velocity.set(0, 0, 0);
    group.position.set(state.x, state.y, state.z);
    group.rotation.y = state.yaw;
    activePose?.reset();
    syncVisibility();
  }

  function startExit(v) {
    exitRequested = false;
    const spot = vehFleet.exitVehicle(true);
    if (!spot) {
      onNotify?.('Both sides blocked. Move to a clear spot.');
      return;
    }
    if (!v.cabin || !activeDriver) {
      finishExit(spot);
      return;
    }
    const start = v.root.worldToLocal(new THREE.Vector3(spot.x, spot.y, spot.z));
    const side = Math.sign(start.x) || 1;
    transfer = {
      vehicle: v,
      exit: spot,
      start,
      side,
      t: 0,
      duration: 0.86,
      door: v.cabin.doorFor(side),
      rotation: v.root.quaternion
        .clone()
        .invert()
        .multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, v.yaw)),
    };
  }

  function toggleVehicle() {
    if (!state.active || transfer) return state.mode;
    if (vehFleet.isDriving()) {
      const v = vehFleet.getActiveVehicle();
      state.cruise = false;
      if (v.motion.free) {
        onNotify?.('Wait for landing or use R to recover.');
        return state.mode;
      }
      if (Math.abs(v.speed) > 0.15) exitRequested = true;
      else startExit(v);
      return state.mode;
    }

    // On foot -> find nearby parked vehicle first, else summon safely if on road/water
    const near = vehFleet.findNearestVehicle(group.position, 7.5);
    if (
      near &&
      Math.hypot(group.position.x - near.root.position.x, group.position.z - near.root.position.z) >
        near.spec.halfW + 2.25
    ) {
      onNotify?.('Walk closer to the driver’s door.');
      return state.mode;
    }
    const v = near ? vehFleet.enterVehicle(near)
      : vehFleet.summonNear(state.x,state.z,state.yaw,state.swimming || col.waterDepth(state.x,state.z)>.7,null,true);
    if (!v) return state.mode;
    // Preserve the actual on-foot pose while the vehicle and hero stream.
    // Spawn/restore still use teleportToEN and go directly to the seat.
    transfer = {
      vehicle:v, t:0, duration:v.spec.kind==='water'?1.24:1.02,
      origin:group.position.clone(), facing:group.quaternion.clone(),
    };
    state.animState='board_vehicle';
    state.cruise=false;
    return state.mode;
  }

  function triggerGreet() {
    greetTimer = 1.6;
  }

  function update(dt, keys = {}, elapsed = 0, camera = null, controls = null, sunHour = 10.5) {
    if (!state.active) return;
    ensureOrbitListeners(controls);
    const h = Math.min(Math.max(dt, 0), 0.1);
    greetTimer = Math.max(0, greetTimer - h);

    const pressedJump=!!keys.jump && !jumpHeld;
    jumpHeld=!!keys.jump;
    const current=vehFleet.getActiveVehicle();
    if (exitRequested && current && Math.abs(current.speed)<=.15 && !current.motion.free) startExit(current);
    if (transfer?.origin) {
      const v=transfer.vehicle;
      if (!v.cabin || !activeDriver) {
        transfer.wait = (transfer.wait || 0) + h;
        if ((!v.loading && !v.cabin) || transfer.wait > 10) {
          vehFleet.park();
          transfer=null;
          state.animState='idle';
          onNotify?.('Unable to load vehicle. Try again.');
        }
        return;
      }
      v.root.updateWorldMatrix(true,false);
      transfer.start=v.root.worldToLocal(transfer.origin);
      transfer.side=Math.sign(transfer.start.x)||1;
      transfer.door=v.cabin.doorFor?.(transfer.side);
      transfer.rotation=v.root.quaternion.clone().invert().multiply(transfer.facing);
      transfer.origin=null;
      activeDriver.attach(v);
    }
    // Use the same hand, door and step trajectory in reverse when leaving.
    if (transfer) {
      transfer.t += h / transfer.duration;
      const u = Math.min(1, transfer.t);
      const doorOpen = Math.sin(Math.PI * THREE.MathUtils.smoothstep(u, 0.05, 0.92));
      transfer.door?.open?.(doorOpen);
      activeDriver?.drive?.(transfer.vehicle, h, { ...transfer, t: transfer.exit ? 1-u : u });
      if (u >= 1) {
        transfer.door?.open?.(0);
        const spot=transfer.exit;
        transfer = null;
        if (spot) finishExit(spot);
        syncVisibility();
      }
    }

    const forward = !!keys.forward;
    const back = !!keys.back;
    const left = !!keys.left;
    const rightIn = !!keys.right;
    const throttleIn = (forward ? 1 : 0) - (back ? 1 : 0);
    const steerIn = (left ? 1 : 0) - (rightIn ? 1 : 0);

    if (back || keys.jump || keys.handbrake || (forward && vehFleet.isDriving())) state.cruise = false;

    const drivenVeh = vehFleet.getActiveVehicle();

    if (drivenVeh) {
      inputScratch.direction = transfer || exitRequested ? 0 : throttleIn;
      inputScratch.steer = transfer || exitRequested ? 0 : steerIn;
      inputScratch.brake = transfer || exitRequested ? true : !!keys.jump || (forward && back);
      inputScratch.full = !!keys.sprint;
      inputScratch.cruise = !transfer && !!state.cruise;
      inputScratch.parking = !!keys.handbrake;

      vehFleet.update(h, inputScratch, elapsed, drivenVeh.root.position, null, sunHour);
      if (!transfer && drivenVeh.cabin) {
        if (activeModel && activeModel.parent !== drivenVeh.root) {
          activeDriver?.attach?.(drivenVeh);
        }
        activeDriver?.drive?.(drivenVeh, h, null);
      }
      syncStateFromVehicle(drivenVeh);
      group.position.copy(drivenVeh.root.position);
      if (transfer) state.animState = transfer.exit ? 'exit_vehicle' : 'board_vehicle';
    } else {
      // Update nearby parked vehicles & markers
      vehFleet.update(h, inputScratch, elapsed, group.position, group.position, sunHour);

      // Fixed-step on-foot locomotion (100% consistent speed across any FPS — Audit #20!)
      const subSteps = Math.max(1, Math.ceil(h / (1 / 60)));
      const subDt = h / subSteps;
      const prevX = state.x;
      const prevZ = state.z;
      let lastTurnRate = 0;
      let lastAngleDiff = 0;

      const strafeMode = !!keys.strafe && !state.swimming;
      const slowWalk = !!keys.slow;
      const sprinting = !!keys.sprint;
      if (sprinting && (forward || back || left || rightIn)) sprintHold = Math.min(2.5, sprintHold + h);
      else sprintHold = Math.max(0, sprintHold - h * 2.2);

      // Camera-relative movement direction when camera is present; character-relative in headless tests
      if (camera) {
        camera.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
        fwd.normalize();
        right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();
      } else {
        fwd.set(Math.sin(state.yaw), 0, Math.cos(state.yaw));
        right.set(-Math.cos(state.yaw), 0, Math.sin(state.yaw));
      }

      const fwdEff = throttleIn !== 0 ? throttleIn : state.cruise ? 1 : 0;
      const sideEff = (rightIn ? 1 : 0) - (left ? 1 : 0);

      for (let s = 0; s < subSteps; s++) {
        waterTime += subDt;
        landingStun = Math.max(0, landingStun - subDt);

        wish.set(0, 0, 0);
        if (camera) {
          wish.addScaledVector(fwd, fwdEff);
          wish.addScaledVector(right, sideEff);
        } else {
          // Headless node fallback (left/right rotate character cleanly)
          state.yaw += steerIn * 2.6 * subDt;
          wish.set(Math.sin(state.yaw) * fwdEff, 0, Math.cos(state.yaw) * fwdEff);
        }
        const hasInput = wish.lengthSq() > 1e-4;
        if (hasInput) wish.normalize();

        const heading = strafeMode ? Math.atan2(fwd.x, fwd.z) : hasInput ? Math.atan2(wish.x, wish.z) : state.yaw;
        const angDiff = camera ? shortestAngle(state.yaw, heading) : steerIn * 0.4;
        lastAngleDiff = angDiff;
        lastTurnRate = camera ? (hasInput ? THREE.MathUtils.clamp(angDiff * 12, -10.5, 10.5) : 0) : steerIn * 2.6;
        if (camera) state.yaw += lastTurnRate * subDt;

        const align = state.grounded ? THREE.MathUtils.smoothstep(Math.cos(angDiff), -0.7, 0.85) : 1;
        const topRun = THREE.MathUtils.lerp(RUN_SPEED, SPRINT_SPEED, THREE.MathUtils.smoothstep(sprintHold, 0.7, 2.0));
        const effortSpd = state.swimming
          ? (sprinting ? SWIM_SPRINT_SPEED : SWIM_SPEED)
          : strafeMode
            ? STRAFE_SPEED
            : sprinting
              ? topRun
              : slowWalk
                ? SLOW_WALK_SPEED
                : WALK_SPEED;

        const targetSpd = hasInput ? effortSpd * (strafeMode ? 1 : align) * (1 - landingStun * 2.0) : 0;
        const accelRate = state.swimming ? 4.8 : state.grounded ? (hasInput && align > 0.5 ? 9.5 : 15.5) : 2.6;
        velocity.lerp(wish.multiplyScalar(targetSpd), 1 - Math.exp(-accelRate * subDt));
        const horizSpd = Math.hypot(velocity.x, velocity.z);

        if (horizSpd > 0.02) {
          const lim = HALF_5KM - 20;
          const tryStep = (mx, mz) => {
            const nx = THREE.MathUtils.clamp(state.x + mx, -lim, lim);
            const nz = THREE.MathUtils.clamp(state.z + mz, -lim, lim);
            const nextG = col.ground(nx, nz, state.y + STEP_UP_MAX, STEP_UP_MAX + 0.35);
            if (!state.swimming && nextG - state.y > STEP_UP_MAX) return false;
            const res = col.resolveCircle(nx, state.y, nz, PLAYER_RADIUS, group, true);
            if (res.hit && Math.hypot(res.x - state.x, res.z - state.z) < 0.001) return false;
            state.x = res.x;
            state.z = res.z;
            return true;
          };
          if (!tryStep(velocity.x * subDt, velocity.z * subDt)) {
            if (!tryStep(velocity.x * subDt, 0)) tryStep(0, velocity.z * subDt);
          }
        }

        // Jump, gravity, landing compression & seamless swimming transition (Audit #5!)
        if (state.grounded) coyoteTimer = 0.12;
        else coyoteTimer = Math.max(0, coyoteTimer - subDt);

        if (s===0 && pressedJump && !state.swimming) {
          jumpQueued = 0.14;
        }
        if (jumpQueued > 0 && !state.swimming && coyoteTimer > 0) {
          state.vy = JUMP_VELOCITY;
          state.grounded = false;
          coyoteTimer = 0;
          jumpQueued = 0;
        }
        jumpQueued = Math.max(0, jumpQueued - subDt);

        const groundY = col.ground(state.x, state.z, state.y + 0.6, 1.2);
        const wd = col.waterDepth(state.x, state.z);
        const floatY = -0.96 + Math.sin(waterTime * 3.4) * 0.04;
        const rawY = getRawTerrainHeight5km(state.x, state.z);
        state.swimming = rawY < -0.95 && groundY < -0.5 && state.y <= floatY + 0.18;

        if (state.swimming) {
          state.grounded = false;
          state.vy = 0;
          state.y = THREE.MathUtils.lerp(state.y, floatY, Math.min(1, subDt * 12));
          jumpQueued = coyoteTimer = 0;
        } else if (!state.grounded) {
          state.vy += GRAVITY * subDt;
          state.y += state.vy * subDt;
          if (state.y <= groundY) {
            if (state.vy < -7.5) landingStun = Math.min(0.3, (-state.vy - 7.5) * 0.032);
            state.y = groundY;
            state.vy = 0;
            state.grounded = true;
          }
        } else {
          const drop = state.y - groundY;
          if (drop > 0.65) {
            state.grounded = false;
          } else {
            state.y = THREE.MathUtils.lerp(state.y, groundY, Math.min(1, subDt * 22));
          }
        }
        state.surface = wd > 0.15 ? 'water' : col.surface(state.x, state.z);
      }

      // Compute TRUE horizontal displacement speed so walking into a wall stops the gait cycle!
      const actualSpeed = h > 1e-4 ? Math.hypot(state.x - prevX, state.z - prevZ) / h : 0;
      state.speed = actualSpeed;
      state.airborne = !state.grounded && !state.swimming;
      if (state.grounded && actualSpeed < 0.015) velocity.set(0, 0, 0);

      group.position.set(state.x, state.y, state.z);
      group.rotation.y = state.yaw;

      const c = Math.cos(state.yaw);
      const s = Math.sin(state.yaw);
      const footSurface = (side, along) =>
        col.ground(state.x + c * side + s * along, state.z - s * side + c * along, state.y + 0.35, 0.55) - state.y;

      activePose?.(
        h,
        actualSpeed,
        state.grounded,
        state.vy,
        lastTurnRate,
        THREE.MathUtils.clamp(lastAngleDiff * 0.5, -0.75, 0.75),
        footSurface,
        0,
        {
          swimming: state.swimming,
          // Local movement, including diagonals and coasting through a turn.
          strafe: strafeMode ? (velocity.z * s - velocity.x * c) / Math.max(0.4, velocity.length()) : 0,
          travelX: state.x - prevX,
          travelZ: state.z - prevZ,
          heading: state.yaw,
          back: strafeMode && fwdEff < 0,
          greet: greetTimer > 0 ? 1 : 0,
        },
      );
      state.animState = activePose?.stateName || (actualSpeed > 0.1 ? 'walk' : 'idle');

      footShadow.visible = state.grounded && !state.swimming;
      footShadow.position.y = Math.max(0.015, col.ground(state.x, state.z, state.y + 0.4, 0.8) - state.y + 0.02);
    }

    // Rock-solid, collision-avoiding third-person camera (on-foot + driving + boating)
    if (camera && controls) {
      if (drivenVeh && drivenVeh.recovered) {
        needsCameraSnap = true;
        drivenVeh.recovered = false;
      }
      if (needsCameraSnap) {
        snapCamera(camera, controls);
        return;
      }
      if (h > 0) {
        manualTime = Math.max(0, manualTime - h);
        const isCar = state.mode === 'car';
        const isBoat = state.mode === 'boat';
        const spec = drivenVeh ? drivenVeh.spec : null;
        const dirSign = state.speed < -0.5 ? -1 : 1;

        // Dynamic speed-based FOV for exhilarating driving feel
        const targetFov =
          isCar || isBoat
            ? 56 + THREE.MathUtils.smoothstep(Math.abs(state.speed), 5, 36) * 8.5
            : 54 + THREE.MathUtils.smoothstep(state.speed, 2.5, 6.5) * 3.5;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 6, h);
          camera.updateProjectionMatrix();
        }

        const moving = Math.abs(state.speed) > 0.35;
        const follow = !strafeModeForCamera(keys, state) && !orbiting && manualTime <= 0 && (isCar || isBoat ? (moving || Math.abs(state.yaw - previousYaw) > 1e-4) : moving);
        const fast = spec ? THREE.MathUtils.smoothstep(Math.abs(state.speed), 1, spec.maxSpeed) : 0;

        lookAhead = THREE.MathUtils.damp(lookAhead, follow && !drivenVeh?.motion.free && (isCar || isBoat) ? fast * 1.5 * dirSign : 0, 8, h);
        chaseArm.subVectors(camera.position, controls.target);

        const targetY = state.y + (isBoat ? 2.15 : isCar ? (drivenVeh.motion.free ? .6 : 1.17) : 1.4);
        // Follow the person's weight across the sill, including a reverse
        // transfer onto a dock. Keep the existing orbit during the step.
        const focus = camDesiredTmp.set(state.x,state.y,state.z);
        if (transfer?.start) {
          const u=THREE.MathUtils.smoothstep(transfer.t,.08,.86);
          focus.copy(transfer.start).applyMatrix4(transfer.vehicle.root.matrixWorld)
            .lerp(group.position,transfer.exit?1-u:u);
        }
        camTargetTmp.set(
          focus.x + Math.sin(state.yaw) * lookAhead,
          THREE.MathUtils.damp(controls.target.y, targetY, 12, h),
          focus.z + Math.cos(state.yaw) * lookAhead,
        );
        controls.target.copy(camTargetTmp);

        if (follow) {
          const desiredYaw = isCar && dirSign < 0 ? state.yaw + Math.PI : state.yaw;
          const turn = state.yaw - previousYaw;
          const carry = (isCar || isBoat)
            ? THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.88, -2.8 * h, 2.8 * h)
            : 0;
          const current = Math.atan2(-chaseArm.x, -chaseArm.z);
          const error = desiredYaw - current - carry;
          const recenterRate = state.vehicleType === 'V05' ? 13 : isCar || isBoat ? 8.5 : 2.8;
          const correction = Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-recenterRate * h));
          const heading = current + THREE.MathUtils.clamp(carry + correction, -4.4 * h, 4.4 * h);
          const desiredDist = isBoat ? spec.camDist + fast * 1.5 : isCar ? spec.camDist + fast * 1.45 : 4.65;
          const desiredHeight = isBoat ? spec.camHeight - 0.85 + fast * 0.3 : isCar ? spec.camHeight - 0.85 + fast * 0.35 : 1.25;
          const length = THREE.MathUtils.damp(Math.hypot(chaseArm.x, chaseArm.z), desiredDist, 6, h);
          chaseArm.set(
            -Math.sin(heading) * length,
            THREE.MathUtils.damp(chaseArm.y, desiredHeight, 6, h),
            -Math.cos(heading) * length,
          );
        }
        previousYaw = state.yaw;

        // Obstruction avoidance: pull camera cleanly forward of buildings & keep above terrain!
        camDesiredTmp.copy(controls.target).add(chaseArm);
        const clearFrac = col.cameraClearance(controls.target, camDesiredTmp);
        camera.position.copy(controls.target).addScaledVector(chaseArm, clearFrac);
        const camGround = col.ground(camera.position.x, camera.position.z, camera.position.y + 4, 8);
        if (camera.position.y < camGround + 0.9) camera.position.y = camGround + 0.9;
        // Aim after obstruction and ground correction. Updating OrbitControls
        // here would push the camera back through walls at its minimum radius.
        camera.lookAt(controls.target);
      }
    }
  }

  return {
    group,
    state,
    fleet: vehFleet,
    collision: col,
    enterPlay,
    exitPlay,
    toggleVehicle,
    teleportToEN,
    snapCamera,
    triggerGreet,
    setCharacterByIndex,
    nextCharacter: () => setCharacterByIndex(currentCharIndex + 1),
    prevCharacter: () => setCharacterByIndex(currentCharIndex - 1),
    syncVehicle() {
      const v = vehFleet.getActiveVehicle();
      if (!v) return;
      syncStateFromVehicle(v);
      group.position.copy(v.root.position);
    },
    toggleCruise: () => (state.cruise = !state.cruise),
    getCarPhysics: () => vehFleet.getActiveVehicle() || vehFleet.vehicles.find((v) => v.spec.kind === 'land'),
    getActiveModel: () => activeModel,
    update,
  };
}
