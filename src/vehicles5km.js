// Phase 7: Complete 16-Vehicle 5 km Drivable GLB Fleet (13 Land V01-V05 + 3 Boats V06).
// Uses real EnvironmentAssets/3DAssets/V01-V06 GLBs with installWheels(), installCabin(),
// 120 Hz fixed-step src/dynamics.js physics, snappy torque-vectoring steering, off-road
// High/Low range (L), 4WD (4), Diff-Lock (K), Portable Winch (T), functional night SpotLight
// headlights (N / auto), pooled surface dust/mud/water particles, damage/recovery & garage upgrades.

import { applyFinishes } from './finishes5km.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF_5KM, map5kmToWorld } from './worldData.js';
import { VEHICLE_SPECS } from './vehicles.js';
import { FLEET_5KM_SPAWNS, loadGLB5km } from './assets5km.js';
import { installWheels } from './wheels.js';
import { installCabin } from './cabin.js';
import { resetDynamics, roadStep, waterStep, suspensionStep, tireMaterial, STEP } from './dynamics.js';

import { release, freeStep, losesSupport } from './rigid.js';
import { damageAt, repair } from './damage.js';

const MIN_LAND_Y = 0.22;

// Per-class snappy 5 km open-world steering & off-road dynamics overrides (preserving vehicle feel differences)
const CLASS_STEER_TUNING = {
  V01: { steer: [8.4, 30, 10.2, 34], lock: 0.62, grip: 1.12, maxLatG: 10.8, offroadBonus: 0.14 },
  V02: { steer: [9.8, 34, 11.8, 38], lock: 0.64, grip: 1.18, maxLatG: 11.6, offroadBonus: 0.04 },
  V03: { steer: [9.0, 32, 10.8, 36], lock: 0.65, grip: 0.98, maxLatG: 8.8, offroadBonus: 0.05 },
  V04: { steer: [6.4, 24, 7.8, 28], lock: 0.58, grip: 1.06, maxLatG: 8.6, offroadBonus: 0.18 },
  V05: { steer: [15, 58, 16, 54], lock: 0.72, grip: 1.22, maxLatG: 12.0, offroadBonus: 0.22 },
};

// Twin sealed brake lamps on the V05 rear crossmember. Bake the offsets
// into local vertices so the existing panel damage and repair paths work.
function installBuggyLamps(v) {
  const housings=[], lenses=[];
  for (const side of [-1,1]) {
    const x=side*.435;
    housings.push(new THREE.BoxGeometry(.187,.155,.12).translate(x,.664,-1.447));
    housings.push(new THREE.TorusGeometry(.062,.009,6,16).translate(x,.664,-1.51));
    lenses.push(new THREE.CylinderGeometry(.056,.056,.028,16).rotateX(Math.PI/2).translate(x,.664,-1.517));
  }
  function panel(parts,settings) {
    const mesh=new THREE.Mesh(mergeGeometries(parts),new THREE.MeshStandardMaterial(settings));
    v.model.add(mesh);
    v.cabin.panels.push(mesh);
    return mesh;
  }
  panel(housings,{name:'V05_LampBezel',color:0x353236,roughness:.43,metalness:.6});
  v.rearLights=panel(lenses,{name:'V05_StopLight',color:0xa6120a,emissive:0xff1808,roughness:.23,emissiveIntensity:0});
}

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
    radius: 0.38, width: 0.14,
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
  const headL = new THREE.SpotLight('#ffefd0', 0, 75, 0.62, 0.78, 1.48);
  const headR = new THREE.SpotLight('#ffefd0', 0, 75, 0.62, 0.78, 1.48);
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
      ...(v.type === 'V05' ? {launch: 6840, power: 120, cornering: 10.45, cg: .48} : {}),
    };
  }

  function createVehicleEntry(spawn) {
    const spec = {...VEHICLE_SPECS[spawn.type]};
    if (spawn.type === 'V05') Object.assign(spec, {maxSpeed: 34, boostSpeed: 41});
    const w = map5kmToWorld(spawn.E, spawn.N);
    const isWater = spec.kind === 'water';

    // Strict Audit #3 & #4 validation: boats ONLY on deep water, cars ONLY on dry land!
    const validPose = isWater
      ? collision.findSafeWaterNear(w.x, w.z, 120, p => floats({spec}, p.x, p.z, spawn.yaw))
      : collision.findSafeLandNear(w.x, w.z, 180, p =>
          !collision.resolveHull(p.x,p.y,p.z,spawn.yaw,spec.halfW,spec.halfL,null).hit);
    const px = validPose ? validPose.x : w.x;
    const pz = validPose ? validPose.z : w.z;
    const py = isWater ? -0.22 : (validPose ? validPose.y : Math.max(0.4, collision.ground(px, pz, 260, 4)));

    const root = new THREE.Group();
    root.name = `Veh5km_${spawn.id}`;
    root.position.set(px, py, pz);
    root.rotation.order = "YXZ";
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
      home: { x: px, y: py, z: pz, yaw: spawn.yaw || 0 },
      strikes: [],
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
        if (v.type === 'V05') installBuggyLamps(v);
        const speed = v.speed;
        const keepYaw = v.yaw;
        const keepPos = v.root.position.clone();
        applyClassTuning(v);
        v.speed = speed;
        v.yaw = keepYaw;
        v.root.position.copy(keepPos);
        readContact5km(v, true);
        seatLandVehicle5km(v);
      }
      applyFinishes(clone,'paint');
      v.loaded = true;
      replayDamage(v);
    });
  }

  function replayDamage(v) {
    if (!v.cabin || !v.strikes.length || !v.runningGear) return;
    const records = v.strikes;
    v.strikes = [];
    for (const [force, face, sign, offset] of records) damageAt(v, force, face, sign, offset);
  }
  function snapshot() {
    return vehicles.map((v) => ({
      id: v.id,
      x: v.root.position.x,
      y: v.root.position.y,
      z: v.root.position.z,
      yaw: v.yaw,
      condition: v.condition,
      fuel: v.fuel,
      lowRange: v.lowRange,
      awd: v.awd,
      diffLock: v.diffLock,
      strikes: v.strikes,
      safePose: v.safePose,
    }));
  }
  function restoreFleet(records = []) {
    park();
    headlightsManual = null;
    for (const v of vehicles) {
      if (v.damage) repair(v);
      const saved = Array.isArray(records) && records.find((r) => r?.id === v.id);
      const valid = (p) =>
        p &&
        [p.x, p.y, p.z, p.yaw].every(Number.isFinite) &&
        Math.max(Math.abs(p.x), Math.abs(p.z)) < HALF_5KM;
      // Old saves may carry a submerged parked car or a beached launch.
      // Restore only the pose from home and retain upgrades, damage and fuel.
      const usable = p => valid(p) && (v.spec.kind==='water'
        ? floats(v,p.x,p.z,p.yaw)
        : collision.ground(p.x,p.z)>.05 && !collision.wet(p.x,p.z,p.y));
      const r = valid(saved) ? saved : v.home;
      const pose = usable(r) ? r : v.home;
      v.yaw = pose.yaw;
      v.root.position.set(pose.x, pose.y, pose.z);
      v.root.rotation.set(0, v.yaw, 0, 'YXZ');
      v.safePose = { ...(usable(r.safePose) ? r.safePose : v.home) };
      v.condition = Number.isFinite(r.condition) ? THREE.MathUtils.clamp(r.condition, 0, 100) : 100;
      v.fuel = Number.isFinite(r.fuel) ? THREE.MathUtils.clamp(r.fuel, 0, 100) : 100;
      v.lowRange = !!r.lowRange;
      v.awd = r.awd ?? ['V01', 'V04', 'V05'].includes(v.type);
      v.diffLock = !!r.diffLock;
      v.strikes = Array.isArray(r.strikes)
        ? r.strikes
            .filter(
              (a) =>
                Array.isArray(a) &&
                [a[0], a[2], a[3]].every(Number.isFinite) &&
                ['side', 'roof', 'end', 'suspension'].includes(a[1]),
            )
            .slice(-24)
        : [];
      applyClassTuning(v);
      if (v.runningGear) {
        readContact5km(v, true);
        seatLandVehicle5km(v);
        replayDamage(v);
      }
    }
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

  function hull(v, x, y, z, yaw) {
    return collision.resolveHull(x, y, z, yaw, v.spec.halfW, v.spec.halfL, v.root);
  }

  function constrainFlight(v, body) {
    const p = body.centre,
      u = body.linear;
    const hit = hull(v, p.x + u.x * STEP, p.y - v.motion.setup.cg, p.z + u.z * STEP, v.yaw);
    if (hit.hit) {
      const inward = -(u.x * hit.nx + u.z * hit.nz);
      if (inward > 0) {
        u.x += hit.nx * inward * 1.08;
        u.z += hit.nz * inward * 1.08;
        if (inward > 3)
          damageAt(v, inward, 'side', Math.sign(hit.nz * Math.sin(v.yaw) - hit.nx * Math.cos(v.yaw)));
      }
    }
    const lim = HALF_5KM - 22;
    if (Math.abs(p.x + u.x * STEP) > lim) u.x = 0;
    if (Math.abs(p.z + u.z * STEP) > lim) u.z = 0;
  }

  function stepLandFixed(v, input) {
    const m = v.motion;
    if (m.free) {
      const landed = freeStep(v, collision, input, constrainFlight);
      if (landed) readContact5km(v);
      if (v.impact > 3) audio?.impact(Math.min(1, v.impact / 16));
      v.airborne = !!m.free && !m.free.asleep && !m.free.grounded;
      if (v.damage) v.condition = Math.min(v.condition, 100 * (1 - v.damage.level));
      return;
    }
    const oldGround = m.ground;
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

    const power = (0.38 + (0.62 * v.condition) / 100) * Math.min(1, v.fuel / 3);
    v.spec.maxSpeed *= Math.max(0.01, power);
    v.spec.boostSpeed *= Math.max(0.01, power);
    m.setup.launch *= power;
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
      // Fade low-speed assistance as slip builds. Preserve the tire solver at speed.
      const rate = v.type === 'V05'
        ? (input.steer === 0 ? 29 : 32) * (1 - .38 * THREE.MathUtils.smoothstep(spd, 12, 32))
        : (input.steer === 0 ? 19 : 14.5) * (1 - .7 * THREE.MathUtils.smoothstep(spd, 15, 34));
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
    const res = hull(v,nx,v.root.position.y,nz,v.yaw+angle);
    nx = res.x;
    nz = res.z;
    if (res.hit) {
      const into = (dx * -res.nx + dz * -res.nz) / STEP;
      if (into > 3.5) {
        v.impact=into;
        const dmg = Math.min(18, (into - 3.0) * 1.1);
        v.condition = Math.max(0, v.condition - dmg);
        const side = res.nx * cz - res.nz * sx;
        const end = res.nx * sx + res.nz * cz;
        if (v.cabin && res.kind !== 'npc') {
          if (Math.abs(side) > Math.abs(end)) damageAt(v, into, 'side', -Math.sign(side));
          else damageAt(v, into, 'end', -Math.sign(end), side);
        }
        audio?.impact(Math.min(1, into / 18));
      }
      if (into > 0.5) {
        // Cancel only the inward velocity. Grazing hits retain tangential speed.
        v.speed += into * (res.nx * sx + res.nz * cz);
        m.lateral += into * (res.nx * cz - res.nz * sx);
        m.pedal = 0;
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
      const clear = (x, z) => {
        const ground = collision.ground(x, z, v.root.position.y + 1.2, 2);
        return (
          ground >= MIN_LAND_Y &&
          ground - v.root.position.y <= (v.lowRange ? 1.15 : 0.85) &&
          collision.waterDepth(x, z) < 1.05 &&
          !hull(v, x, ground, z, v.yaw).hit
        );
      };
      const xOk = clear(nx, v.root.position.z);
      const zOk = clear(v.root.position.x, nz);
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
    const lift = v.cabin && losesSupport(v, oldGround);
    if (lift) {
      seatLandVehicle5km(v);
      release(v, lift.vertical, lift.lift);
      v.airborne = true;
      winchActive = winchLine.visible = false;
      return;
    }
    suspensionStep(m, m.ground);

    // Track fuel consumption gently
    if (Math.abs(v.speed) > 0.5) {
      v.fuel = Math.max(0, v.fuel - STEP * 0.015 * (v.lowRange ? 1.4 : 1.0));
    }

    // Remember last safe level ground pose for recovery (`R`)
    if (!res.hit && !slopeTooSteep && !v.airborne && Math.abs(m.bank)<.22 && Math.abs(m.grade) < 0.26 && nextWater < 0.2) {
      v.safePose.x = v.root.position.x;
      v.safePose.y = m.ground;
      v.safePose.z = v.root.position.z;
      v.safePose.yaw = v.yaw;
    }

    v.runningGear.advance(travel, m.roadAngle,angle,latTravel,input.parking);
    v.cabin?.turn?.(v.steerAngle);
  }

  function floats(v, x, z, yaw) {
    const bow = v.spec.halfL * 0.94,
      beam = v.spec.halfW * 0.85;
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw);
    const deep = (a, b) => collision.waterDepth(a, b) >= 0.4;
    return (
      deep(x, z) &&
      deep(x + sx * bow, z + cz * bow) &&
      deep(x - sx * bow, z - cz * bow) &&
      deep(x + cz * beam, z - sx * beam) &&
      deep(x - cz * beam, z + sx * beam)
    );
  }

  function stepBoatFixed(v, input) {
    const m = v.motion;
    const prevSpeed = v.speed;
    const prevLat = m.lateral;
    const { maxSpeed, boostSpeed, reverseSpeed } = v.spec;
    const limit = Math.max(0.01, (0.45 + (0.55 * v.condition) / 100) * Math.min(1, v.fuel / 3));
    v.spec.maxSpeed *= limit;
    v.spec.boostSpeed *= limit;
    v.spec.reverseSpeed *= limit;
    waterStep(v, input, Math.min(1, v.fuel));
    v.spec.maxSpeed = maxSpeed;
    v.spec.boostSpeed = boostSpeed;
    v.spec.reverseSpeed = reverseSpeed;
    v.fuel = Math.max(0, v.fuel - STEP * 0.021 * Math.abs(m.pedal));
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

    // Keep both ends and both sides of the hull clear of piers and shoals.
    const hit = hull(v,nx,v.root.position.y,nz,v.yaw);
    const x = hit.x, z = hit.z;
    if (floats(v,x,z,v.yaw)) {
      v.root.position.x=x;
      v.root.position.z=z;
      if (!hit.hit) Object.assign(v.safePose,{x,y:-.22,z,yaw:v.yaw});
    } else {
      v.yaw -= angle;
      v.speed *= .65;
      m.lateral *= .5;
    }
    if (hit.hit) {
      const impact=-(hit.nx*travel*sx+hit.nz*travel*cz)/STEP;
      if (impact>3.5) {
        v.condition=Math.max(0,v.condition-impact);
        audio?.impact(Math.min(1,impact/15));
      }
      v.speed *= .8;
      m.lateral *= .5;
    }
    v.cabin?.turn?.(v.steerAngle);
  }

  function findNearestVehicle(pos, maxDist = 7.5) {
    let best = null;
    let bestD = maxDist;
    for (const v of vehicles) {
      const d = Math.hypot(v.root.position.x - pos.x, v.root.position.z - pos.z);
      const reach = Math.max(maxDist, v.spec.enterDist || 5.5);
      const maxHeight = v.spec.kind === 'water' ? 3.8 : 2.2;
      if (Math.abs(pos.y - v.root.position.y) <= maxHeight && d < reach && d < bestD) {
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
  function summonNear(x, z, yaw, preferBoat = false, selectedId = null, beside = false) {
    const selected = vehicles.find(v=>v.id===selectedId && (v.spec.kind==='water')===preferBoat);
    if (preferBoat) {
      const boat = selected || vehicles.find((v) => v.spec.kind === 'water');
      if (!boat) return null;
      const waterSpot = collision.findSafeWaterNear(
        x,
        z,
        65,
        (p) => floats(boat, p.x, p.z, yaw) && !hull(boat, p.x, -0.22, p.z, yaw).hit,
      );
      if (!waterSpot) {
        onNotify?.('Move to the coast or harbor to launch a boat.');
        return null;
      }
      boat.root.position.set(waterSpot.x, -0.22, waterSpot.z);
      boat.yaw = yaw;
      boat.root.rotation.set(0,yaw,0);
      Object.assign(boat.safePose,{...waterSpot,yaw});
      applyClassTuning(boat);
      return enterVehicle(boat);
    }
    const car =
      selected || vehicles.find((v) => v.type === 'V05') || vehicles.find((v) => v.spec.kind === 'land');
    if (!car) return null;
    const side=car.spec.halfW+.68;
    let landSpot;
    if (beside) {
      for (const dir of [1,-1]) {
        const px=x+Math.cos(yaw)*side*dir, pz=z-Math.sin(yaw)*side*dir;
        const p=collision.safe(px,pz,260,car.root,.72);
        if(p && Math.abs(p.y-collision.ground(x,z))<.45 &&
          !hull(car,p.x,p.y,p.z,yaw).hit) {landSpot=p;break;}
      }
    } else landSpot = collision.findSafeLandNear(
      x,
      z,
      36,
      car.root,
      (p) => !hull(car, p.x, p.y, p.z, yaw).hit,
    );
    if (!landSpot) {
      onNotify?.('No dry ground nearby to summon a vehicle.');
      return null;
    }

    car.root.position.set(landSpot.x, landSpot.y, landSpot.z);
    car.yaw = yaw;
    Object.assign(car.safePose,{...landSpot,yaw});
    applyClassTuning(car);
    readContact5km(car, true);
    seatLandVehicle5km(car);
    return enterVehicle(car);
  }

  function exitVehicle(preview = false, approved = null) {
    if (!activeVehicle) return null;
    const v = activeVehicle;
    if (Math.abs(v.speed)>.2 || v.airborne) return null;

    // Pick a validated dry disembark spot next to the driver door (or allow swimming if exiting a boat at sea!)
    const side = v.spec.halfW + 1.45;
    const cy = Math.cos(v.yaw);
    const sy = Math.sin(v.yaw);
    const candidates = [
      [v.root.position.x + cy * side, v.root.position.z - sy * side],
      [v.root.position.x - cy * side, v.root.position.z + sy * side],
      [v.root.position.x - sy * (v.spec.halfL + 1.8), v.root.position.z - cy * (v.spec.halfL + 1.8)],
    ];
    let spot = approved && collision.safe(approved.x,approved.z,v.root.position.y+1.2,v.root,.45);
    for (const [cx, cz] of candidates) {
      if (spot) break;
      const s = collision.safe(cx, cz, v.root.position.y + 1.2, v.root, 0.45);
      if (s && (v.spec.kind==='water'||Math.abs(s.y-v.root.position.y)<1.35)) {
        spot = s;
        break;
      }
    }
    if (!spot && v.spec.kind === 'water') {
      const x = v.root.position.x + cy * (side + 0.6),
        z = v.root.position.z - sy * (side + 0.6);
      if (collision.waterDepth(x, z) > 0.8 && !collision.resolveCircle(x, -0.3, z, 0.45, v.root).hit)
        spot = { x, y: -0.9, z, water: true };
    }
    if (!spot) return null;
    if (preview) return spot;
    park();
    audio?.door(false);
    return { ...spot, yaw: v.yaw, vehicle: v };
  }

  function park() {
    if (!activeVehicle) return;
    const v = activeVehicle;
    v.speed = v.motion.lateral = v.motion.yawRate = 0;
    winchActive = winchLine.visible = false;
    activeVehicle = null;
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

  function restoreCondition(v) {
    if (v.damage) repair(v);
    v.strikes = [];
    v.condition = 100;
    v.impact = 0;
  }

  // Service a grounded vehicle where it stands. A blocked recovery point
  // must never prevent a garage repair.
  function serviceActive() {
    if (!activeVehicle) return false;
    if (activeVehicle.motion.free) return recoverActive(true);
    restoreCondition(activeVehicle);
    activeVehicle.fuel = 100;
    return true;
  }

  /** Roadside recovery restores HP. Only full service fills the tank. */
  function recoverActive(repairFull = false) {
    if (!activeVehicle) return;
    const v = activeVehicle;
    if (v.spec.kind === 'land') {
      const p = collision.findSafeLandNear(
        v.safePose.x,
        v.safePose.z,
        24,
        v.root,
        (spot) => !hull(v, spot.x, spot.y, spot.z, v.safePose.yaw).hit,
      );
      if (!p) {
        onNotify?.('Recovery blocked. Move to a clear area.');
        return false;
      }
      v.root.position.set(p.x, p.y + 0.2, p.z);
      v.yaw = v.safePose.yaw;
      applyClassTuning(v);
      readContact5km(v, true);
      seatLandVehicle5km(v);
    }
    else {
      const p = collision.findSafeWaterNear(v.safePose.x,v.safePose.z,90, spot=>
        floats(v,spot.x,spot.z,v.safePose.yaw) && !hull(v,spot.x,-.22,spot.z,v.safePose.yaw).hit);
      if (!p) return false;
      v.root.position.set(p.x,-.22,p.z);
      v.yaw=v.safePose.yaw;
      applyClassTuning(v);
    }
    restoreCondition(v);
    if (repairFull) v.fuel = 100;
    v.airborne = false;
    v.runningGear?.advance(0,0,0,0,false);
    v.cabin?.turn?.(0);
    winchActive = false;
    winchLine.visible = false;
    v.recovered = true;
    onNotify?.(repairFull ? 'Vehicle repaired & refueled.' : 'Recovered · HP 100% · G to refuel');
    return true;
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
      if (!isDriven && v.rearLights) v.rearLights.material.emissiveIntensity=0;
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
      v.impact=0;
      m.remainder += h;
      while (m.remainder + 1e-10 >= STEP) {
        if (v.spec.kind === 'land') stepLandFixed(v, input);
        else stepBoatFixed(v, input);
        m.remainder -= STEP;
      }

      if (v.spec.kind === 'land') {
        if (!m.free) seatLandVehicle5km(v);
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
      if (!m.free && spd > 2.2 && particleTimer > Math.max(0.025, 0.11 - spd * 0.003)) {
        particleTimer = 0;
        const sy = Math.sin(v.yaw);
        const cy = Math.cos(v.yaw);
        const surf = v.spec.kind === 'water' ? 'water' : v.surface;
        const smoke = (surf === 'asphalt' || surf === 'paving') && spd > 6 &&
          (input.parking || Math.abs(m.lateral) > 3.5);
        if (smoke || (surf !== 'asphalt' && surf !== 'paving')) {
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
              smoke ? 'asphalt' : surf,
              smoke ? .23 : surf === 'water' ? 0.52 : 0.36,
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
    if (activeVehicle?.rearLights) {
      activeVehicle.rearLights.material.emissiveIntensity =
        activeVehicle.braking || input.parking ? 5 : headlightsOn ? 1.35 : .05;
    }
    if (activeVehicle && headlightsOn) {
      const v = activeVehicle;
      headlightGroup.position.copy(v.root.position);
      headlightGroup.quaternion.copy(v.root.quaternion);
      const power = upgrades.auxLights ? 162 : 100;
      headL.position.z = headR.position.z = v.spec.halfL + 0.06;
      headL.position.x = v.spec.halfW * 0.65;
      headR.position.x = -headL.position.x;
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
    snapshot, restoreFleet,
    fleetGroup,
    vehicles,
    upgrades,
    getActiveVehicle: () => activeVehicle,
    isDriving: () => !!activeVehicle,
    findNearestVehicle,
    enterVehicle,
    exitVehicle,
    park,
    summonNear,
    toggleWinch,
    recoverActive, serviceActive,
    toggleHeadlights: () => {
      headlightsManual = headlightsManual === null ? !headlightsOn : headlightsManual === false ? null : false;
      return headlightsManual;
    },
    getHeadlightsOn: () => headlightsOn,
    getWinchActive: () => winchActive,
    toggleLowRange: () => {
      if (!activeVehicle || activeVehicle.spec.kind !== 'land') return false;
      activeVehicle.lowRange = !activeVehicle.lowRange;
      onNotify?.(activeVehicle.lowRange ? 'Low range · speed limited · press L for road speed.' : 'High range · road speed.');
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
