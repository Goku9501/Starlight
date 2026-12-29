// Phase 7: Complete 16-Vehicle 5 km Drivable GLB Fleet (13 Land V01-V05 + 3 Boats V06).
// Uses real EnvironmentAssets/3DAssets/V01-V06 GLBs with installWheels(), installCabin(),
// 120 Hz fixed-step src/dynamics.js physics, snappy torque-vectoring steering, off-road
// High/Low range (L), 4WD (4), Diff-Lock (K), Portable Winch (T), functional night SpotLight
// headlights (N / auto), pooled surface dust/mud/water particles, damage/recovery & garage upgrades.

import * as THREE from 'three';
import { HALF_5KM, map5kmToWorld } from './worldData.js';
import { VEHICLE_SPECS } from './vehicles.js';
import { FLEET_5KM_SPAWNS, loadGLB5km } from './assets5km.js';
import { installWheels } from './wheels.js';
import { installCabin } from './cabin.js';
import { resetDynamics, roadStep, waterStep, suspensionStep, tireMaterial, STEP } from './dynamics.js';

const MIN_LAND_Y = 0.22;

// Per-class snappy 5 km open-world steering & off-road dynamics overrides (preserving vehicle feel differences)
const CLASS_STEER_TUNING = {
  V01: { steer: [8.4, 30, 10.2, 34], lock: 0.62, grip: 1.12, maxLatG: 10.8, offroadBonus: 0.14 },
  V02: { steer: [9.8, 34, 11.8, 38], lock: 0.64, grip: 1.18, maxLatG: 11.6, offroadBonus: 0.04 },
  V03: { steer: [9.0, 32, 10.8, 36], lock: 0.65, grip: 0.98, maxLatG: 8.8, offroadBonus: 0.05 },
  V04: { steer: [6.4, 24, 7.8, 28], lock: 0.58, grip: 1.06, maxLatG: 8.6, offroadBonus: 0.18 },
  V05: { steer: [10.5, 38, 12.5, 42], lock: 0.66, grip: 1.22, maxLatG: 12.0, offroadBonus: 0.22 },
};

function enableShadows(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/** Pooled dust / gravel / mud / water-crossing splash particle emitter (1 InstancedMesh draw call). */
function createSurfaceParticles(scene) {
  const MAX = 140;
  const geo = new THREE.DodecahedronGeometry(0.24, 0);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    metalness: 0.05,
    transparent: true,
    opacity: 0.72,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.name = 'Vehicle5km_SurfaceParticles';
  mesh.frustumCulled = false;
  scene.add(mesh);

  const items = Array.from({ length: MAX }, () => ({
    life: 0,
    maxLife: 0.6,
    x: 0,
    y: -999,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0.3,
  }));
  let cursor = 0;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const COLORS = {
    water: '#e5f7ff',
    mud: '#6e5038',
    sand: '#e2c997',
    gravel: '#c7a47c',
    grass: '#a89f6d',
    rock: '#b8afa2',
    asphalt: '#d0ccc4',
  };

  function emit(x, y, z, vx, vy, vz, surface, size = 0.45, life = 0.65) {
    const p = items[cursor];
    cursor = (cursor + 1) % MAX;
    p.life = life;
    p.maxLife = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.size = size;
    col.set(COLORS[surface] || COLORS.gravel);
    mesh.setColorAt(cursor === 0 ? MAX - 1 : cursor - 1, col);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function update(dt) {
    let any = false;
    for (let i = 0; i < MAX; i++) {
      const p = items[i];
      if (p.life <= 0) {
        dummy.position.set(0, -9999, 0);
        dummy.scale.setScalar(0.001);
      } else {
        any = true;
        p.life -= dt;
        p.vy -= 4.2 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = Math.max(0, p.life / p.maxLife);
        const s = p.size * (0.45 + (1 - t) * 1.45) * Math.min(1, t * 2.5);
        dummy.position.set(p.x, p.y, p.z);
        dummy.scale.setScalar(Math.max(0.001, s));
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.visible = any;
    if (any) mesh.instanceMatrix.needsUpdate = true;
  }

  // Initialize hidden
  update(0);
  return { emit, update, mesh };
}

/** Build a fallback running gear descriptor for headless Node physics audits when GLBs are not loaded. */
function makeFallbackGear(spec) {
  const halfW = spec.halfW * 0.9;
  const front = spec.halfL * 0.62;
  const rear = spec.halfL * 0.62;
  const wheels = [
    new THREE.Object3D(),
    new THREE.Object3D(),
    new THREE.Object3D(),
    new THREE.Object3D(),
  ];
  wheels[0].position.set(halfW, 0.38, front);
  wheels[0].userData.isFront = true;
  wheels[1].position.set(-halfW, 0.38, front);
  wheels[1].userData.isFront = true;
  wheels[2].position.set(halfW, 0.38, -rear);
  wheels[2].userData.isFront = false;
  wheels[3].position.set(-halfW, 0.38, -rear);
  wheels[3].userData.isFront = false;
  return {
    wheels,
    front,
    rear,
    wheelbase: front + rear,
    radius: 0.38,
    advance(distance, steerAngleRad = 0) {
      wheels[0].rotation.y = steerAngleRad;
      wheels[1].rotation.y = steerAngleRad;
    },
  };
}

/**
 * Create the complete 16-vehicle 5 km Fleet & Off-Road Physics Manager.
 */
export function create5kmVehicleFleet({ scene, collision, audio = null, onNotify = null }) {
  const fleetGroup = new THREE.Group();
  fleetGroup.name = 'Aurelia5km_DrivableFleet';
  scene.add(fleetGroup);

  const particles = createSurfaceParticles(scene);

  // Functional night SpotLight headlights attached to whichever vehicle is currently driven!
  const headlightGroup = new THREE.Group();
  headlightGroup.name = 'Vehicle5km_Headlights';
  const headL = new THREE.SpotLight('#ffefd0', 0, 75, Math.PI * 0.28, 0.45, 1.35);
  const headR = new THREE.SpotLight('#ffefd0', 0, 75, Math.PI * 0.28, 0.45, 1.35);
  const targetL = new THREE.Object3D();
  const targetR = new THREE.Object3D();
  headL.position.set(0.65, 0.95, 1.9);
  headR.position.set(-0.65, 0.95, 1.9);
  targetL.position.set(0.95, 0.1, 22);
  targetR.position.set(-0.95, 0.1, 22);
  headL.target = targetL;
  headR.target = targetR;
  headlightGroup.add(headL, headR, targetL, targetR);
  scene.add(headlightGroup);

  // Visible tensioned portable winch cable
  const winchGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const winchLine = new THREE.Line(
    winchGeo,
    new THREE.LineBasicMaterial({ color: '#e8b954', linewidth: 2 }),
  );
  winchLine.visible = false;
  winchLine.frustumCulled = false;
  scene.add(winchLine);

  const vehicles = [];
  let activeVehicle = null;
  let headlightsManual = null; // null = auto at dusk/night, true = forced on, false = forced off
  let headlightsOn = false;

  // Player-owned off-road upgrades (configurable in Garage & saved to localStorage)
  const upgrades = {
    tires: 'all_terrain', // 'street' | 'all_terrain' | 'mud_terrain'
    suspension: 'standard', // 'standard' | 'lifted'
    winchUnlocked: true,
    auxLights: false,
  };

  // Scratch math
  const surfNormal = new THREE.Vector3();
  const fwdVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();
  const winchAnchor = new THREE.Vector3();
  let winchActive = false;
  let particleTimer = 0;

  function applyClassTuning(v) {
    resetDynamics(v);
    if (v.spec.kind !== 'land') return;
    const t = CLASS_STEER_TUNING[v.type] || CLASS_STEER_TUNING.V01;
    v.motion.setup = {
      ...v.motion.setup,
      steer: t.steer,
      lock: t.lock,
      grip: t.grip,
    };
  }

  function createVehicleEntry(spawn) {
    const spec = VEHICLE_SPECS[spawn.type];
    const w = map5kmToWorld(spawn.E, spawn.N);
    const isWater = spec.kind === 'water';

    // Strict Audit #3 & #4 validation: boats ONLY on deep water, cars ONLY on dry land!
    const validPose = isWater
      ? collision.findSafeWaterNear(w.x, w.z, 120)
      : collision.findSafeLandNear(w.x, w.z, 45);
    const px = validPose ? validPose.x : w.x;
    const pz = validPose ? validPose.z : w.z;
    const py = isWater ? -0.22 : (validPose ? validPose.y : Math.max(0.4, collision.ground(px, pz, 260, 4)));

    const root = new THREE.Group();
    root.name = `Veh5km_${spawn.id}`;
    root.position.set(px, py, pz);
    root.rotation.y = spawn.yaw || 0;
    fleetGroup.add(root);

    // Subtle proximity beacon ring when player walks nearby
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(spec.halfW + 0.65, spec.halfW + 0.9, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#f3d17a', transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    );
    marker.position.y = isWater ? 0.42 : 0.1;
    marker.visible = false;
    root.add(marker);

    const v = {
      id: spawn.id,
      type: spawn.type,
      name: spawn.name,
      district: spawn.district,
      spec,
      root,
      marker,
      model: null,
      runningGear: isWater ? null : makeFallbackGear(spec),
      cabin: null,
      loaded: false,
      loading: false,
      yaw: spawn.yaw || 0,
      speed: 0,
      steerAngle: 0,
      braking: false,
      surface: isWater ? 'water' : 'asphalt',
      condition: 100,
      fuel: 100,
      lowRange: false,
      awd: spawn.type === 'V01' || spawn.type === 'V05' || spawn.type === 'V04',
      diffLock: false,
      airborne: false,
      vy: 0,
      phase: vehicles.length * 1.13,
      safePose: { x: px, y: py, z: pz, yaw: spawn.yaw || 0 },
      motion: null,
      untrack: collision.track(root, spec.halfW, spec.halfL, 2.3, 'vehicle'),
    };
    applyClassTuning(v);
    if (!isWater) {
      readContact5km(v, true);
      seatLandVehicle5km(v);
    }
    vehicles.push(v);
    return v;
  }

  function ensureVehicleModel(v) {
    if (v.loaded || v.loading) return;
    v.loading = true;
    loadGLB5km(v.spec.file).then((gltf) => {
      v.loading = false;
      if (!gltf) return;
      const clone = gltf.scene.clone(true);
      clone.visible = true;
      enableShadows(clone);
      v.root.add(clone);
      v.model = clone;
      v.cabin = installCabin(clone, v.type);
      if (v.spec.kind === 'land') {
        v.runningGear = installWheels(clone, v.type);
        const keepYaw = v.yaw;
        const keepPos = v.root.position.clone();
        applyClassTuning(v);
        v.yaw = keepYaw;
        v.root.position.copy(keepPos);
        readContact5km(v, true);
        seatLandVehicle5km(v);
      }
      v.loaded = true;
    });
  }

  // Register all 16 fleet vehicles across the 5 km world
  for (const sp of FLEET_5KM_SPAWNS) createVehicleEntry(sp);

  function readContact5km(v, snap = false) {
    const m = v.motion;
    const p = v.root.position;
    const sy = Math.sin(v.yaw);
    const cy = Math.cos(v.yaw);
    const centre = collision.ground(p.x, p.z, p.y + 1.2, 2.0);
    const surf = collision.surface(p.x, p.z);
    v.surface = surf;

    // Off-road traction calibration: tires, 4WD, Diff-Lock, vehicle class & surface type
    const [baseGrip, baseRoll] = tireMaterial(v.type, surf === 'mud' ? 'earth' : surf === 'water' ? 'earth' : surf === 'grass' ? 'gravel' : surf === 'rock' ? 'paving' : surf);
    const tuning = CLASS_STEER_TUNING[v.type] || CLASS_STEER_TUNING.V01;
    const offRoadSurface = surf === 'gravel' || surf === 'sand' || surf === 'mud' || surf === 'grass' || surf === 'rock' || surf === 'water';

    let grip = baseGrip;
    let rolling = baseRoll;
    if (offRoadSurface) {
      grip += tuning.offroadBonus;
      if (upgrades.tires === 'all_terrain') grip += 0.08;
      if (upgrades.tires === 'mud_terrain') {
        grip += surf === 'mud' || surf === 'water' || surf === 'sand' ? 0.18 : 0.11;
        rolling *= 0.82;
      }
      if (v.awd) grip += 0.08;
      if (v.diffLock) {
        grip += surf === 'mud' || surf === 'rock' || surf === 'water' ? 0.15 : 0.06;
        rolling *= 0.85;
      }
    }
    if (surf === 'water') {
      const wd = collision.waterDepth(p.x, p.z);
      rolling += wd * 0.11;
    }
    grip = THREE.MathUtils.clamp(grip, 0.55, 1.22);

    const { wheels, wheelbase } = v.runningGear;
    let front = 0,
      rear = 0,
      across = 0,
      nf = 0,
      nr = 0,
      track = 0;
    for (const wheel of wheels) {
      const wp = wheel.position;
      const wx = p.x + cy * wp.x + sy * wp.z;
      const wz = p.z - sy * wp.x + cy * wp.z;
      const h = collision.ground(wx, wz, centre + 1.0, 1.8);
      const contact = THREE.MathUtils.clamp(h, centre - 0.55, centre + 0.55);
      wheel.userData.contact = contact;
      if (wp.z > 0) {
        front += contact;
        nf++;
      } else {
        rear += contact;
        nr++;
      }
      across += contact * Math.sign(wp.x);
      track += Math.abs(wp.x);
    }
    m.frontGrip = grip;
    m.rearGrip = grip;
    m.rolling = rolling;
    const liftOffset = upgrades.suspension === 'lifted' ? 0.14 : 0;
    m.grade = THREE.MathUtils.clamp((front / Math.max(1, nf) - rear / Math.max(1, nr)) / Math.max(1, wheelbase), -0.52, 0.52);
    m.bank = THREE.MathUtils.clamp(across / Math.max(0.5, track), -0.38, 0.38);
    m.normal = 1 / Math.hypot(1, m.grade, m.bank);
    m.ground = Math.max(centre - 0.04, front / Math.max(1, nf) - m.grade * m.front) + liftOffset;

    if (snap) {
      m.height = m.ground;
      m.heave = 0;
      m.pitch = m.grade;
      m.pitchRate = 0;
      m.roll = m.bank;
      m.rollRate = 0;
      v.vy = 0;
      v.airborne = false;
    }
  }

  function seatLandVehicle5km(v) {
    const m = v.motion;
    const sy = Math.sin(v.yaw);
    const cy = Math.cos(v.yaw);
    const pitch = THREE.MathUtils.clamp(m.pitch, m.grade - 0.09, m.grade + 0.09);
    const roll = THREE.MathUtils.clamp(m.roll, m.bank - 0.12, m.bank + 0.12);
    fwdVec.set(sy, pitch, cy).normalize();
    rightVec.set(cy, roll, -sy).normalize();
    surfNormal.crossVectors(fwdVec, rightVec).normalize();
    rightVec.crossVectors(surfNormal, fwdVec).normalize();

    v.root.position.y = m.height;
    const travelLim = upgrades.suspension === 'lifted' ? 0.22 : 0.155;
    for (const wheel of v.runningGear.wheels) {
      const wp = wheel.position;
      const ext = (wheel.userData.contact - m.height - wp.z * fwdVec.y - wp.x * rightVec.y) / Math.max(0.35, surfNormal.y);
      wp.y = v.runningGear.radius + THREE.MathUtils.clamp(ext, -travelLim, travelLim * 0.9);
    }
    rotMat.makeBasis(rightVec, surfNormal, fwdVec);
    v.root.quaternion.setFromRotationMatrix(rotMat);
  }

  function stepLandFixed(v, input) {
    const m = v.motion;
    const prevSpeed = v.speed;
    const prevLat = m.lateral;
    readContact5km(v, false);

    // Low-range crawl gear & 4WD front-drive split dynamically modify setup before roadStep
    const baseTuning = CLASS_STEER_TUNING[v.type] || CLASS_STEER_TUNING.V01;
    const origMax = v.spec.maxSpeed;
    const origBoost = v.spec.boostSpeed;
    const origLaunch = m.setup.launch;
    const origFrontDrive = m.setup.frontDrive;

    if (v.lowRange) {
      v.spec.maxSpeed = origMax * 0.42;
      v.spec.boostSpeed = origMax * 0.56;
      m.setup.launch = origLaunch * 2.1;
    }
    if (v.awd) m.setup.frontDrive = Math.max(0.45, origFrontDrive);
    else m.setup.frontDrive = 0.08;

    roadStep(v, input);

    v.spec.maxSpeed = origMax;
    v.spec.boostSpeed = origBoost;
    m.setup.launch = origLaunch;
    m.setup.frontDrive = origFrontDrive;

    // Snappy open-world torque-vectoring steering (instant turn-in, tight turning radius, releases on handbrake X)
    if (!input.parking && Math.abs(v.speed) > 0.3) {
      const u = v.speed;
      const spd = Math.abs(u);
      const maxLatG = baseTuning.maxLatG * Math.min(1.05, m.frontGrip);
      const kinYaw = (u * Math.tan(m.roadAngle) * (v.diffLock ? 0.92 : 1.14)) / Math.max(1.5, m.wheelbase);
      const gripCapYaw = Math.min(2.55, maxLatG / Math.max(2.1, spd));
      const desiredYaw = THREE.MathUtils.clamp(kinYaw, -gripCapYaw, gripCapYaw);
      const rate = input.steer === 0 ? 19 : 14.5;
      m.yawRate = THREE.MathUtils.damp(m.yawRate, desiredYaw, rate, STEP);
      m.lateral = THREE.MathUtils.damp(m.lateral, THREE.MathUtils.clamp(m.lateral, -spd * 0.28, spd * 0.28), 8, STEP);
      m.ay = THREE.MathUtils.damp(m.ay, u * m.yawRate, 16, STEP);
    }

    // Portable Winch pull force toward anchor!
    if (winchActive) {
      const dxW = winchAnchor.x - v.root.position.x;
      const dzW = winchAnchor.z - v.root.position.z;
      const distW = Math.hypot(dxW, dzW);
      if (distW < 3.2 || distW > 46) {
        winchActive = false;
        winchLine.visible = false;
      } else {
        const pullYaw = Math.atan2(dxW, dzW);
        const diff = Math.atan2(Math.sin(pullYaw - v.yaw), Math.cos(pullYaw - v.yaw));
        v.yaw += THREE.MathUtils.clamp(diff, -1.8 * STEP, 1.8 * STEP);
        v.speed = THREE.MathUtils.damp(v.speed, 6.2, 4.5, STEP);
      }
    }

    const angle = m.yawRate * STEP;
    const midYaw = v.yaw + angle * 0.5;
    const travel = (prevSpeed + v.speed) * 0.5 * STEP;
    const latTravel = (prevLat + m.lateral) * 0.5 * STEP;
    const sx = Math.sin(midYaw);
    const cz = Math.cos(midYaw);
    const dx = travel * sx + latTravel * cz;
    const dz = travel * cz - latTravel * sx;

    const lim = HALF_5KM - 22;
    let nx = THREE.MathUtils.clamp(v.root.position.x + dx, -lim, lim);
    let nz = THREE.MathUtils.clamp(v.root.position.z + dz, -lim, lim);

    // Unified 5 km collision check against buildings, rocks, trees & other vehicles!
    const colRadius = Math.max(v.spec.halfW, v.spec.halfL * 0.68);
    const res = collision.resolveCircle(nx, v.root.position.y, nz, colRadius, v.root, true);
    nx = res.x;
    nz = res.z;
    if (res.hit) {
      const into = (dx * -res.nx + dz * -res.nz) / STEP;
      if (into > 3.5) {
        const dmg = Math.min(18, (into - 3.0) * 1.1);
        v.condition = Math.max(15, v.condition - dmg);
        audio?.impact(Math.min(1, into / 18));
      }
      if (into > 0.5) {
        v.speed *= 0.72;
        m.lateral *= 0.5;
      }
    }

    // Water depth limit for land vehicles (allow shallow river crossings up to 0.95 m, block deep ocean!)
    const nextSurf = collision.ground(nx, nz, v.root.position.y + 1.2, 2.0);
    const nextWater = collision.waterDepth(nx, nz);
    const slopeTooSteep = nextSurf - v.root.position.y > (v.lowRange ? 1.15 : 0.85);

    v.yaw += angle;
    if (nextSurf >= MIN_LAND_Y && nextWater < 1.05 && !slopeTooSteep) {
      v.root.position.x = nx;
      v.root.position.z = nz;
    } else {
      // Smooth sliding along shoreline or cliff wall
      const xOk = collision.ground(nx, v.root.position.z, v.root.position.y + 1.2, 2.0) >= MIN_LAND_Y && collision.waterDepth(nx, v.root.position.z) < 1.05;
      const zOk = collision.ground(v.root.position.x, nz, v.root.position.y + 1.2, 2.0) >= MIN_LAND_Y && collision.waterDepth(v.root.position.x, nz) < 1.05;
      if (xOk) {
        v.root.position.x = nx;
        v.speed *= 0.92;
      } else if (zOk) {
        v.root.position.z = nz;
        v.speed *= 0.92;
      } else {
        v.speed *= 0.6;
      }
      m.lateral *= 0.5;
    }

    readContact5km(v, false);
    if (!v.airborne && m.height - m.ground > 0.28 && Math.abs(v.speed) > 9) {
      v.airborne = true;
      v.vy = m.heave + v.speed * Math.max(0, m.grade);
    }
    if (v.airborne) {
      v.vy -= 9.81 * STEP;
      m.height += v.vy * STEP;
      if (m.height <= m.ground) {
        m.height = m.ground;
        m.heave = Math.max(-2.6, v.vy * 0.35);
        if (v.vy < -5) audio?.impact(Math.min(1, -v.vy / 14));
        v.vy = 0;
        v.airborne = false;
      }
    } else {
      suspensionStep(m, m.ground);
    }

    // Track fuel consumption gently
    if (Math.abs(v.speed) > 0.5) {
      v.fuel = Math.max(5, v.fuel - STEP * 0.015 * (v.lowRange ? 1.4 : 1.0));
    }

    // Remember last safe level ground pose for recovery (`R`)
    if (!v.airborne && Math.abs(m.grade) < 0.26 && nextWater < 0.2) {
      v.safePose.x = v.root.position.x;
      v.safePose.y = m.ground;
      v.safePose.z = v.root.position.z;
      v.safePose.yaw = v.yaw;
    }

    v.runningGear.advance(travel, m.roadAngle);
    v.cabin?.turn?.(v.steerAngle);
  }

  function stepBoatFixed(v, input) {
    const m = v.motion;
    const prevSpeed = v.speed;
    const prevLat = m.lateral;
    waterStep(v, input);
    if (Math.abs(v.speed) > 0.3) {
      const targetBoatYaw = (v.steerAngle * v.speed) / (5.2 + 0.55 * Math.abs(v.speed));
      m.yawRate = THREE.MathUtils.damp(m.yawRate, targetBoatYaw, 5.5, STEP);
    }
    const angle = m.yawRate * STEP;
    const midYaw = v.yaw + angle * 0.5;
    const travel = (prevSpeed + v.speed) * 0.5 * STEP;
    const latTravel = (prevLat + m.lateral) * 0.5 * STEP;
    const sx = Math.sin(midYaw);
    const cz = Math.cos(midYaw);
    const lim = HALF_5KM - 25;
    const nx = THREE.MathUtils.clamp(v.root.position.x + travel * sx + latTravel * cz, -lim, lim);
    const nz = THREE.MathUtils.clamp(v.root.position.z + travel * cz - latTravel * sx, -lim, lim);
    v.yaw += angle;

    if (collision.waterDepth(nx, nz) >= 0.4) {
      v.root.position.x = nx;
      v.root.position.z = nz;
    } else if (collision.waterDepth(nx, v.root.position.z) >= 0.4) {
      v.root.position.x = nx;
      v.speed *= 0.9;
    } else if (collision.waterDepth(v.root.position.x, nz) >= 0.4) {
      v.root.position.z = nz;
      v.speed *= 0.9;
    } else {
      v.speed *= 0.6;
    }
    v.cabin?.turn?.(v.steerAngle);
  }

  function findNearestVehicle(pos, maxDist = 7.5) {
    let best = null;
    let bestD = maxDist;
    for (const v of vehicles) {
      const d = Math.hypot(v.root.position.x - pos.x, v.root.position.z - pos.z);
      const reach = Math.max(maxDist, v.spec.enterDist || 5.5);
      if (d < reach && d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  /** Enter a specific vehicle (ensuring its GLB model is loaded & camera/lights are synced). */
  function enterVehicle(v) {
    if (!v) return null;
    ensureVehicleModel(v);
    activeVehicle = v;
    winchActive = false;
    winchLine.visible = false;
    audio?.door(true);
    return v;
  }

  /** Summon nearest land vehicle (or boat ONLY if on deep water!) safely without spawning underground/underwater. */
  function summonNear(x, z, yaw, preferBoat = false) {
    if (preferBoat) {
      const waterSpot = collision.findSafeWaterNear(x, z, 65);
      if (!waterSpot) {
        onNotify?.('Move to the coast or harbor to launch a boat.');
        return null;
      }
      const boat = vehicles.find((v) => v.spec.kind === 'water');
      if (!boat) return null;
      boat.root.position.set(waterSpot.x, -0.22, waterSpot.z);
      boat.yaw = yaw;
      applyClassTuning(boat);
      return enterVehicle(boat);
    }
    const landSpot = collision.findSafeLandNear(x, z, 36);
    if (!landSpot) {
      onNotify?.('No dry ground nearby to summon a vehicle.');
      return null;
    }
    // Summon agile V05 Coastal Trail Buggy (matching 1 km src/vehicles.js summonNearPlayer)
    const car = vehicles.find((v) => v.type === 'V05') || vehicles.find((v) => v.spec.kind === 'land');
    if (!car) return null;
    car.root.position.set(landSpot.x, landSpot.y, landSpot.z);
    car.yaw = yaw;
    applyClassTuning(car);
    readContact5km(car, true);
    seatLandVehicle5km(car);
    return enterVehicle(car);
  }

  function exitVehicle() {
    if (!activeVehicle) return null;
    const v = activeVehicle;
    v.speed = 0;
    v.motion.lateral = 0;
    v.motion.yawRate = 0;
    winchActive = false;
    winchLine.visible = false;

    // Pick a validated dry disembark spot next to the driver door (or allow swimming if exiting a boat at sea!)
    const side = v.spec.halfW + 1.45;
    const cy = Math.cos(v.yaw);
    const sy = Math.sin(v.yaw);
    const candidates = [
      [v.root.position.x + cy * side, v.root.position.z - sy * side],
      [v.root.position.x - cy * side, v.root.position.z + sy * side],
      [v.root.position.x - sy * (v.spec.halfL + 1.8), v.root.position.z - cy * (v.spec.halfL + 1.8)],
    ];
    let spot = null;
    for (const [cx, cz] of candidates) {
      const s = collision.safe(cx, cz, v.root.position.y + 1.2, v.root, 0.45);
      if (s) {
        spot = s;
        break;
      }
    }
    if (!spot && v.spec.kind === 'water') {
      // Stepping off a boat over open water cleanly enters swimming state (Audit #5!)
      spot = { x: v.root.position.x + cy * (side + 0.6), y: -0.9, z: v.root.position.z - sy * (side + 0.6), water: true };
    } else if (!spot) {
      spot = collision.findSafeLandNear(v.root.position.x, v.root.position.z, 18, v.root) || {
        x: v.root.position.x + cy * side,
        y: Math.max(0.4, collision.ground(v.root.position.x + cy * side, v.root.position.z - sy * side, 200, 4)),
        z: v.root.position.z - sy * side,
      };
    }

    activeVehicle = null;
    audio?.door(false);
    return { ...spot, yaw: v.yaw, vehicle: v };
  }

  /** Toggle portable winch toward a terrain/rock/tree anchor 18-32 m ahead of the active land vehicle. */
  function toggleWinch() {
    if (!activeVehicle || activeVehicle.spec.kind !== 'land') return false;
    if (!upgrades.winchUnlocked) {
      onNotify?.('Winch locked — complete your first coastal delivery or equip it in the Garage.');
      return false;
    }
    if (winchActive) {
      winchActive = false;
      winchLine.visible = false;
      onNotify?.('Winch released.');
      return false;
    }
    const v = activeVehicle;
    const sy = Math.sin(v.yaw);
    const cy = Math.cos(v.yaw);
    const ax = v.root.position.x + sy * 24;
    const az = v.root.position.z + cy * 24;
    const ay = collision.ground(ax, az, v.root.position.y + 18, 20) + 0.8;
    winchAnchor.set(ax, ay, az);
    winchActive = true;
    winchLine.visible = true;
    audio?.winch();
    onNotify?.('Portable winch attached — reeling forward.');
    return true;
  }

  /** Recover active vehicle onto its last safe pose + repair condition & refuel. */
  function recoverActive(repairFull = false) {
    if (!activeVehicle) return;
    const v = activeVehicle;
    if (v.spec.kind === 'land') {
      v.root.position.set(v.safePose.x, v.safePose.y + 0.2, v.safePose.z);
      v.yaw = v.safePose.yaw;
      applyClassTuning(v);
      readContact5km(v, true);
      seatLandVehicle5km(v);
    }
    if (repairFull) {
      v.condition = 100;
      v.fuel = 100;
    }
    winchActive = false;
    winchLine.visible = false;
    onNotify?.(repairFull ? 'Vehicle repaired & refueled.' : 'Vehicle recovered to clear ground.');
  }

  function update(dt, input, elapsed, focusPos, playerPos = null, sunHour = 10.5) {
    const h = Math.min(Math.max(dt, 0), 0.1);

    // Distance-stream vehicle GLB models & update moored boat bobbing + proximity markers
    const nearby = !activeVehicle && playerPos ? findNearestVehicle(playerPos, 7.5) : null;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const isDriven = v === activeVehicle;
      const dist = Math.hypot(v.root.position.x - focusPos.x, v.root.position.z - focusPos.z);
      if (dist < 260 || isDriven) ensureVehicleModel(v);
      v.root.visible = isDriven || dist < 320;
      v.marker.visible = !isDriven && v === nearby;
      if (v.marker.visible) v.marker.rotation.z = elapsed * 1.5;

      if (!isDriven && v.spec.kind === 'water' && v.root.visible) {
        v.root.position.y = -0.22 + Math.sin(elapsed * 1.6 + v.phase) * 0.09;
        v.root.rotation.set(
          Math.cos(elapsed * 1.3 + v.phase) * 0.022,
          v.yaw,
          Math.sin(elapsed * 1.1 + v.phase) * 0.032,
          'YXZ',
        );
      }
    }

    // Step active driven vehicle at exact fixed 120 Hz timesteps
    if (activeVehicle && h > 0) {
      const v = activeVehicle;
      const m = v.motion;
      m.remainder += h;
      while (m.remainder + 1e-10 >= STEP) {
        if (v.spec.kind === 'land') stepLandFixed(v, input);
        else stepBoatFixed(v, input);
        m.remainder -= STEP;
      }

      if (v.spec.kind === 'land') {
        seatLandVehicle5km(v);
      } else {
        const wave = elapsed * 1.8 + v.phase;
        const plane = THREE.MathUtils.smoothstep(Math.abs(v.speed), 1, 15);
        v.root.position.y = -0.2 + Math.sin(wave) * 0.09 + 0.19 * plane;
        v.root.rotation.set(
          THREE.MathUtils.damp(v.root.rotation.x, -plane * 0.05 - m.ax * 0.012 + 0.018 * Math.cos(wave), 5, h),
          v.yaw,
          THREE.MathUtils.damp(v.root.rotation.z, THREE.MathUtils.clamp(m.ay * 0.022, -0.15, 0.15) + 0.024 * Math.sin(wave * 0.73), 4, h),
          'YXZ',
        );
      }

      // Emit surface-specific dust, gravel, mud, or water-crossing splashes behind tires / stern
      particleTimer += h;
      const spd = Math.abs(v.speed);
      if (spd > 2.2 && particleTimer > Math.max(0.025, 0.11 - spd * 0.003)) {
        particleTimer = 0;
        const sy = Math.sin(v.yaw);
        const cy = Math.cos(v.yaw);
        const surf = v.spec.kind === 'water' ? 'water' : v.surface;
        if (surf !== 'asphalt' || v.braking || Math.abs(m.lateral) > 2.2) {
          for (const side of [-1, 1]) {
            const ex = v.root.position.x - sy * (v.spec.halfL * 0.85) + cy * (side * v.spec.halfW * 0.78);
            const ez = v.root.position.z - cy * (v.spec.halfL * 0.85) - sy * (side * v.spec.halfW * 0.78);
            const ey = v.root.position.y + (surf === 'water' ? 0.25 : 0.18);
            particles.emit(
              ex,
              ey,
              ez,
              -sy * spd * 0.15 + (Math.random() - 0.5) * 1.4,
              surf === 'water' ? 2.4 + Math.random() * 1.4 : 0.8 + Math.random() * 0.8,
              -cy * spd * 0.15 + (Math.random() - 0.5) * 1.4,
              surf,
              surf === 'water' ? 0.52 : 0.36,
              surf === 'water' ? 0.55 : 0.7,
            );
          }
        }
      }

      // Update tensioned winch cable vertices
      if (winchActive) {
        const sy = Math.sin(v.yaw);
        const cy = Math.cos(v.yaw);
        const arr = winchGeo.attributes.position.array;
        arr[0] = v.root.position.x + sy * v.spec.halfL;
        arr[1] = v.root.position.y + 0.65;
        arr[2] = v.root.position.z + cy * v.spec.halfL;
        arr[3] = winchAnchor.x;
        arr[4] = winchAnchor.y;
        arr[5] = winchAnchor.z;
        winchGeo.attributes.position.needsUpdate = true;
      }
    }

    // Update functional SpotLight headlights (auto at dusk/night or manual N toggle)
    const isNight = sunHour < 7.2 || sunHour > 18.6;
    headlightsOn = headlightsManual !== null ? headlightsManual : isNight;
    if (activeVehicle && headlightsOn) {
      const v = activeVehicle;
      headlightGroup.position.copy(v.root.position);
      headlightGroup.quaternion.copy(v.root.quaternion);
      const power = upgrades.auxLights ? 240 : 155;
      headL.intensity = power;
      headR.intensity = power;
      headL.distance = upgrades.auxLights ? 110 : 78;
      headR.distance = upgrades.auxLights ? 110 : 78;
    } else {
      headL.intensity = 0;
      headR.intensity = 0;
    }

    particles.update(h);
    return nearby;
  }

  return {
    fleetGroup,
    vehicles,
    upgrades,
    getActiveVehicle: () => activeVehicle,
    isDriving: () => !!activeVehicle,
    findNearestVehicle,
    enterVehicle,
    exitVehicle,
    summonNear,
    toggleWinch,
    recoverActive,
    toggleHeadlights: () => {
      headlightsManual = !(headlightsOn);
      return headlightsManual;
    },
    getHeadlightsOn: () => headlightsOn,
    getWinchActive: () => winchActive,
    toggleLowRange: () => {
      if (!activeVehicle || activeVehicle.spec.kind !== 'land') return false;
      activeVehicle.lowRange = !activeVehicle.lowRange;
      onNotify?.(activeVehicle.lowRange ? 'Low Gear Range (L) — high crawl torque.' : 'High Gear Range (H) — road speed.');
      return activeVehicle.lowRange;
    },
    toggleAwd: () => {
      if (!activeVehicle || activeVehicle.spec.kind !== 'land') return false;
      activeVehicle.awd = !activeVehicle.awd;
      onNotify?.(activeVehicle.awd ? '4WD Engaged.' : '2WD Engaged.');
      return activeVehicle.awd;
    },
    toggleDiffLock: () => {
      if (!activeVehicle || activeVehicle.spec.kind !== 'land') return false;
      activeVehicle.diffLock = !activeVehicle.diffLock;
      onNotify?.(activeVehicle.diffLock ? 'Differential Locked — maximum traction.' : 'Differential Unlocked.');
      return activeVehicle.diffLock;
    },
    preloadNear(x, z) {
      for (const v of vehicles) {
        if (Math.hypot(v.root.position.x - x, v.root.position.z - z) < 280) ensureVehicleModel(v);
      }
    },
    update,
    stats: () => ({
      totalVehicles: vehicles.length,
      landCount: vehicles.filter((v) => v.spec.kind === 'land').length,
      boatCount: vehicles.filter((v) => v.spec.kind === 'water').length,
      loadedModels: vehicles.filter((v) => v.loaded).length,
    }),
  };
}
