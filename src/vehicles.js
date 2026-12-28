import {
  controlsFor,
  resetDynamics,
  roadStep,
  waterStep,
  suspensionStep,
  STEP,
  tireMaterial,
} from './dynamics.js';
import { damageAt, repair } from './damage.js';
import { freeStep, release, losesSupport, wallImpulse } from './rigid.js';
import { nearestBerth, wakeTrail } from './harbor.js';
import { surfaceAt, protectedWalk, tireSpray } from './surfaces.js';
import { installCabin } from './cabin.js';
import { installWheels } from './wheels.js';
import { bridgeContact } from './routes.js';
import * as THREE from 'three';
import { hillWeight } from './hillRoad.js';
import { graphics } from './quality.js';
import { getTerrainHeight, mapToWorld } from './terrain.js';

const WORLD_LIMIT = 490;
const MIN_LAND_Y = 0.25;
const MAX_WATER_DEPTH_Y = -0.55; // Boats require water deeper than -0.55m

export const VEHICLE_SPECS = {
  V01: {
    file: './EnvironmentAssets/3DAssets/V01_ExpeditionVan.glb',
    name: 'Expedition Van',
    kind: 'land',
    maxSpeed: 21,
    boostSpeed: 28,
    reverseSpeed: 7,
    halfW: 1.05,
    halfL: 2.25,
    camDist: 8.8,
    camHeight: 3.8,
    enterDist: 5.0,
  },
  V02: {
    file: './EnvironmentAssets/3DAssets/V02_SolarCompact.glb',
    name: 'Solar Compact EV',
    kind: 'land',
    maxSpeed: 24,
    boostSpeed: 32,
    reverseSpeed: 8,
    halfW: 0.78,
    halfL: 1.5,
    camDist: 7.2,
    camHeight: 3.1,
    enterDist: 4.6,
  },
  V03: {
    file: './EnvironmentAssets/3DAssets/V03_CargoThreeWheeler.glb',
    name: 'Cargo Three-Wheeler',
    kind: 'land',
    maxSpeed: 17,
    boostSpeed: 23,
    reverseSpeed: 6,
    halfW: 0.72,
    halfL: 1.35,
    camDist: 6.8,
    camHeight: 3.0,
    enterDist: 4.5,
  },
  V04: {
    file: './EnvironmentAssets/3DAssets/V04_SixWheelHauler.glb',
    name: 'Six-Wheel Hauler',
    kind: 'land',
    maxSpeed: 16,
    boostSpeed: 22,
    reverseSpeed: 6,
    halfW: 1.25,
    halfL: 3.0,
    camDist: 10.8,
    camHeight: 4.6,
    enterDist: 5.8,
  },
  V05: {
    file: './EnvironmentAssets/3DAssets/V05_DuneBuggy.glb',
    name: 'Coastal Dune Buggy',
    kind: 'land',
    maxSpeed: 28,
    boostSpeed: 37,
    reverseSpeed: 9,
    halfW: 0.9,
    halfL: 1.55,
    camDist: 7.4,
    camHeight: 3.1,
    enterDist: 4.8,
  },
  V06: {
    file: './EnvironmentAssets/3DAssets/V06_WorkingBoat.glb',
    name: 'Harbor Working Boat',
    kind: 'water',
    maxSpeed: 18,
    boostSpeed: 25,
    reverseSpeed: 6,
    halfW: 1.2,
    halfL: 3.8,
    camDist: 12.5,
    camHeight: 5.2,
    enterDist: 11.5,
  },
};

/** Planned, neatly parked drivable fleet across Aurelia's key roads, plazas, and docks */
export const DRIVABLE_SPAWNS = [
  // Right near Harbor Boulevard player spawn (472, 186), clear of traffic lanes.
  { id: 'drive_harbor_ev', type: 'V02', mx: 464, my: 181.7, rotY: Math.PI / 2, district: 'Harbor Boulevard' },
  {
    id: 'drive_harbor_buggy',
    type: 'V05',
    mx: 486,
    my: 181.7,
    rotY: Math.PI / 2,
    district: 'Harbor Boulevard',
  },
  {
    id: 'drive_harbor_trike',
    type: 'V03',
    mx: 454,
    my: 190.3,
    rotY: -Math.PI / 2,
    district: 'Harbor Boulevard',
  },
  // Oasis Market Valley arterial
  { id: 'drive_oasis_ev', type: 'V02', mx: 489.3, my: 338, rotY: Math.PI, district: 'Oasis Market Valley' },
  // Downtown Skybridge Plaza south ring road
  {
    id: 'drive_downtown_van',
    type: 'V01',
    mx: 552,
    my: 478.6,
    rotY: Math.PI / 2,
    district: 'Downtown Skybridge Plaza',
  },
  // Canyon Workshop Gorge / Quarry road
  {
    id: 'drive_quarry_truck',
    type: 'V04',
    mx: 361.8,
    my: 369,
    rotY: -0.3,
    district: 'Canyon Workshop Gorge',
  },
  // Solar Basin road
  { id: 'drive_solar_van', type: 'V01', mx: 272, my: 772, rotY: 2.24, district: 'Solar Basin' },
  // Terraced Olive Valleys lane
  { id: 'drive_valley_trike', type: 'V03', mx: 516, my: 835, rotY: 0.57, district: 'Terraced Olive Valleys' },
  // Ochre Coastal Highway overlook
  { id: 'drive_coast_buggy', type: 'V05', mx: 871.6, my: 688, rotY: 0.05, district: 'Ochre Coastal Highway' },
  // Drivable boats moored by Harbor Piers (facing south into open bay!) & Lighthouse Island pier!
  { id: 'drive_harbor_boat1', type: 'V06', mx: 448, my: 152.5, rotY: 0, district: 'Turquoise Harbor Pier' },
  { id: 'drive_harbor_boat2', type: 'V06', mx: 498, my: 152.5, rotY: 0, district: 'Turquoise Harbor Pier' },
  {
    id: 'drive_isle_boat',
    type: 'V06',
    mx: 186,
    my: 87,
    rotY: Math.PI / 2,
    district: 'Lighthouse Island Dock',
  },
];

export function createVehicleSystem({ scene, camera, controls, physics, gltfCache }) {
  const fleetGroup = new THREE.Group();
  fleetGroup.name = 'AureliaDrivableFleet';
  scene.add(fleetGroup);

  const wake = wakeTrail(scene),
    dust = tireSpray(THREE, scene);
  const vehicles = [],
    driveInput = {};
  let activeVehicle = null;
  let elapsed = 0;

  const rayOrigin = new THREE.Vector3();
  const probeDir = new THREE.Vector3();

  const chaseArm = new THREE.Vector3();
  let orbiting = false,
    manualTime = 0,
    previousYaw = 0,
    lookAhead = 0;
  controls.addEventListener?.('start', () => {
    orbiting = true;
  });
  controls.addEventListener?.('end', () => {
    orbiting = false;
    manualTime = 1.35;
  });

  const surfNormal = new THREE.Vector3();
  const fwdVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const rotMat = new THREE.Matrix4();

  function enableShadows(obj) {
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  const sampleSurfaceY = physics.ground;
  // Sample all physical hubs. The six-wheeler's rear contact is the
  // average of both rear axles, not just the leading axle of the tandem.
  const patch = new THREE.Vector3();
  function readContact(v) {
    const m = v.motion,
      { x, z, y } = v.root.position;
    const sy = Math.sin(v.yaw),
      cy = Math.cos(v.yaw);
    m.contactX = x;
    m.contactZ = z;
    const centre = sampleSurfaceY(x, z, y);
    const { wheels, wheelbase } = v.runningGear;
    let front = 0,
      rear = 0,
      across = 0,
      nf = 0,
      track = 0;
    m.frontGrip = m.rearGrip = m.rolling = 0;
    m.departing = false;
    for (const wheel of wheels) {
      const p = wheel.position;
      const wx = x + cy * p.x + sy * p.z,
        wz = z - sy * p.x + cy * p.z;
      const h = sampleSurfaceY(wx, wz, centre, 0.42 + Math.abs(p.z) * 0.32);
      // Retain the unclipped loss of support. A wheel hanging over
      // a drop must not push the nose down before the rear axle leaves.
      if (p.z * v.speed > 0 && h < centre - 0.55 - 0.22 * Math.abs(p.z)) m.departing = true;
      const contact = THREE.MathUtils.clamp(h, centre - 0.48, centre + 0.48);
      wheel.userData.contact = contact;
      wheel.userData.surface = surfaceAt(patch.set(wx, contact, wz));
      const [grip, rolling] = tireMaterial(v.type, wheel.userData.surface);
      m.rolling += rolling;
      if (p.z > 0) m.frontGrip += grip;
      else m.rearGrip += grip;
      if (p.z > 0) {
        front += contact;
        nf++;
      } else rear += contact;
      across += contact * Math.sign(p.x);
      track += Math.abs(p.x);
    }
    m.frontGrip /= nf;
    m.rearGrip /= wheels.length - nf;
    m.rolling /= wheels.length;
    m.grade = THREE.MathUtils.clamp((front / nf - rear / (wheels.length - nf)) / wheelbase, -0.48, 0.48);
    m.bank = THREE.MathUtils.clamp(across / track, -0.34, 0.34);
    m.normal = 1 / Math.hypot(1, m.grade, m.bank);
    m.ground = Math.max(centre - 0.065, front / nf - m.grade * m.front);
  }

  function seatLandVehicle(v, snap = false) {
    const m = v.motion;
    if (snap) {
      readContact(v);
      m.height = m.ground;
      m.roll = m.bank;
      m.pitch = m.grade;
    }
    const sy = Math.sin(v.yaw),
      cy = Math.cos(v.yaw);
    // Amplify only sprung motion above the road plane for the hill preview.
    // Tire forces, yaw and the independent hub contacts remain physical.
    const f = v === activeVehicle ? hillWeight(v.root.position.x, v.root.position.z) : 0;
    const pitch = m.pitch + 0.3 * f * (m.pitch - m.grade);
    const roll = m.roll + 0.55 * f * (m.roll - m.bank);
    const limit = 0.105 + 0.022 * f;
    fwdVec.set(sy, THREE.MathUtils.clamp(pitch, m.grade - 0.08, m.grade + 0.08), cy).normalize();
    rightVec.set(cy, THREE.MathUtils.clamp(roll, m.bank - limit, m.bank + limit), -sy).normalize();
    surfNormal.crossVectors(fwdVec, rightVec).normalize();
    rightVec.crossVectors(surfNormal, fwdVec).normalize();
    v.root.position.y = m.height;
    for (const wheel of v.runningGear.wheels) {
      const p = wheel.position;
      const extension =
        (wheel.userData.contact - m.height - p.z * fwdVec.y - p.x * rightVec.y) / surfNormal.y;
      p.y = v.runningGear.radius + THREE.MathUtils.clamp(extension, -0.155, 0.135);
    }
    rotMat.makeBasis(rightVec, surfNormal, fwdVec);
    v.root.quaternion.setFromRotationMatrix(rotMat);
  }

  const obstacle = new THREE.Vector3();
  const drivable = new Map();
  const rolling = new Set();
  let laneHit = 0,
    struck = null,
    parkTime = 0;
  const edges = [-1, 0, 1],
    levels = [0.44, 1.08];
  // Probe walls from inside the proposed footprint. A failed query must
  // leave the last safe pose intact. A horizontal normal permits sliding.
  function canMove(v, x, z, sign, sideTravel, probeOnly = false) {
    const { halfW, halfL, kind } = v.spec,
      pos = v.root.position;
    const sx = Math.sin(v.yaw),
      cz = Math.cos(v.yaw);
    const water = kind === 'water';
    const y = water ? -0.28 : sampleSurfaceY(x, z, v.motion.ground);
    obstacle.set(0, 0, 0);
    struck = null;
    laneHit = 0;
    if (
      !water &&
      (y - v.motion.ground > 0.49 || y < MIN_LAND_Y || physics.wet(x, z, y) || protectedWalk(x, z))
    )
      return false;
    struck = physics.actorContact?.(x, y, z, v.yaw, halfW + 0.04, halfL + 0.05, v.root, obstacle);
    if (struck) return false;
    const reach = halfL + 0.05;
    probeDir.set(sign * sx, 0, sign * cz);
    for (const lane of edges) {
      const ox = lane * halfW * cz,
        oz = -lane * halfW * sx;
      const px = x + ox + sign * sx * halfL,
        pz = z + oz + sign * cz * halfL;
      if (Math.max(Math.abs(px), Math.abs(pz)) > WORLD_LIMIT) return false;
      if (water) {
        if (getTerrainHeight(px, pz) >= MAX_WATER_DEPTH_Y) return false;
      } else {
        const h = sampleSurfaceY(px, pz, y, 0.4 + halfL * 0.5);
        if (h < MIN_LAND_Y || physics.wet(px, pz, h) || h - y > 0.35 + halfL * 0.46) return false;
      }
      for (const offset of levels) {
        // Keep the probe above the deck while climbing grades. A drop
        // beneath the wheels must not move the bumper below a ramp lip.
        rayOrigin.set(x + ox, (water ? y : Math.max(y, v.motion.height)) + offset, z + oz);
        const hit = physics.distance(rayOrigin, probeDir, reach, 'wall', obstacle);
        if (hit < reach) {
          laneHit = lane * 0.82;
          if (lane) {
            // A flat wall spanning the whole bumper hits both corners.
            rayOrigin.x -= 2 * ox;
            rayOrigin.z -= 2 * oz;
            if (Math.abs(hit - physics.distance(rayOrigin, probeDir, reach, 'wall')) < 0.025) laneHit = 0;
          }
          return false;
        }
      }
    }
    // Span the bumper to catch slender posts between longitudinal rays.
    // Also sweep both sides while the rear swings out in a turn.
    const front = sign * halfL;
    probeDir.set(cz, 0, -sx);
    rayOrigin.set(
      x + sx * front - cz * halfW,
      (water ? y : Math.max(y, v.motion.height)) + 0.48,
      z + cz * front + sx * halfW,
    );
    if (physics.distance(rayOrigin, probeDir, 2 * halfW, 'wall', obstacle) < 2 * halfW) return false;
    if (sideTravel > 0.0001) {
      probeDir.set(sx, 0, cz);
      for (const side of [-1, 1]) {
        rayOrigin.set(
          x + side * cz * halfW - sx * halfL,
          (water ? y : Math.max(y, v.motion.height)) + 0.52,
          z - side * sx * halfW - cz * halfL,
        );
        if (physics.distance(rayOrigin, probeDir, 2 * halfL, 'wall', obstacle) < 2 * halfL) return false;
      }
    }
    if (!probeOnly) pos.set(x, y, z);
    return true;
  }

  // Use the service brake before water, a high ledge or a pedestrian
  // precinct. The final hull sweep remains authoritative on a blind bend.
  function approachLimit(v) {
    const m = v.motion,
      p = v.root.position;
    const speed = Math.abs(v.speed);
    if (speed < 3) {
      m.probe = 0;
      m.safeSpeed = Infinity;
      m.guarded = false;
      return false;
    }
    const heading = v.yaw + (v.speed < 0 ? Math.PI : 0);
    if (m.probe <= 0 || Math.abs(m.heading - heading) > 0.085) {
      m.probe = 0.08;
      m.heading = heading;
      m.safeSpeed = Infinity;
      m.guarded = false;
      const decel = Math.max(2, (m.brakeCapacity || 6) * 0.82 + Math.sign(v.speed) * 9.81 * m.grade);
      const limit = (speed * speed) / (2 * decel) + 0.16 * speed + 3;
      const dx = Math.sin(heading),
        dz = Math.cos(heading);
      let last = m.ground;
      for (let d = 1; d < limit + v.spec.halfL; d += 1.25) {
        const x = p.x + dx * d,
          z = p.z + dz * d;
        const y = sampleSurfaceY(x, z, last, 0.8);
        if (y - last > 0.75 || physics.wet(x, z, y) || protectedWalk(x, z)) {
          // Keep the pre-existing shore and pedestrian barriers in
          // force through an emergency stop immediately at the boundary.
          m.guarded = physics.wet(x, z, y) || protectedWalk(x, z);
          m.safeSpeed = Math.sqrt(2 * decel * Math.max(0, d - v.spec.halfL - 0.16 * speed - 1));
          break;
        }
        last = y;
      }
    }
    m.probe -= STEP;
    return speed > m.safeSpeed;
  }

  // A longitudinal impact against another drivable vehicle transfers
  // momentum. Side contact stays constrained by tire scrub. NPCs, boats,
  // occupants and infrastructure never receive a road collision impulse.
  function transferImpact(v, other, nx, nz, closing) {
    if (!other || !v.runningGear || closing < 1.2) return;
    const a = nx * Math.sin(v.yaw) + nz * Math.cos(v.yaw);
    const b = nx * Math.sin(other.yaw) + nz * Math.cos(other.yaw);
    if (Math.abs(a) < 0.82 || Math.abs(b) < 0.82) return;
    const relative = other.speed * b - v.speed * a;
    if (relative < 1.2) return;
    const mass = v.motion.setup.mass,
      targetMass = other.motion.setup.mass;
    const impulse = (1.06 * relative) / ((a * a) / mass + (b * b) / targetMass);
    damageAt(v, Math.abs((impulse * a) / mass), 'end', -Math.sign(a));
    damageAt(other, Math.abs((impulse * b) / targetMass), 'end', Math.sign(b));
    other.speed -= (impulse * b) / targetMass;
    const post = v.speed + (impulse * a) / mass;
    v.speed = Math.abs(post) > 0.12 ? post : 0;
    v.motion.lateral = v.motion.yawRate = v.motion.pedal = 0;
    other.motion.ax = -Math.sign(impulse * b) * Math.min(10, Math.abs(other.speed) * 3);
    rolling.add(other);
    return true;
  }

  // Unoccupied cars coast under their parking brakes until stopped. They
  // obey the same geometry, shore and actor checks as the driven vehicle.
  function rollParked() {
    for (const v of rolling) {
      const m = v.motion,
        pos = v.root.position;
      const sign = Math.sign(v.speed);
      const friction = surfaceAt(pos) === 'earth' ? 4.2 : 6.6;
      const next =
        sign * Math.max(0, Math.abs(v.speed) - STEP * Math.max(2, friction + sign * 9.81 * m.grade));
      const d = (v.speed + next) * STEP * 0.5;
      const x = pos.x + d * Math.sin(v.yaw),
        z = pos.z + d * Math.cos(v.yaw);
      const rail = bridgeContact(x, z, pos.y, v.yaw, v.spec.halfW, v.spec.halfL);
      if (!(rail?.push > 0) && canMove(v, x, z, sign, 0)) {
        v.speed = next;
        readContact(v);
        m.ax = THREE.MathUtils.damp(m.ax, -sign * friction, 8, STEP);
        suspensionStep(m, m.ground);
        seatLandVehicle(v);
        v.runningGear.advance(d, 0);
      } else v.speed = 0;
      if (!v.speed) stopVehicle(v);
    }
  }

  function bodyHit(v, nx, nz, speed, offset = 0) {
    if (!v.runningGear || speed < 2.7) return;
    const s = Math.sin(v.yaw),
      c = Math.cos(v.yaw);
    const across = nx * c - nz * s;
    const along = nx * s + nz * c;
    if (Math.abs(across) > Math.abs(along)) damageAt(v, speed, 'side', -Math.sign(across), offset);
    else damageAt(v, speed, 'end', -Math.sign(along), offset);
  }

  // Keep a last dry pose for emergencies. Normal recovery searches for
  // room around the resting hull before trying the approach to the jump.
  function remember(v) {
    const p = v.root.position;
    v.safePose = { x: p.x, y: p.y, z: p.z, yaw: v.yaw };
  }
  function recover(v) {
    const old = v.safePose;
    const p = v.motion.free?.centre || v.root.position;
    for (const radius of [0, 2, 4, 7, 11]) {
      for (let i = 0; i < (radius ? 12 : 1); i++) {
        const x = p.x + radius * Math.cos((i * Math.PI) / 6);
        const z = p.z + radius * Math.sin((i * Math.PI) / 6);
        if (park(v, x, z, v.yaw, p.y)) return true;
      }
    }
    return old && park(v, old.x, old.z, old.yaw, old.y);
  }
  function service(action) {
    const v = activeVehicle;
    if (!v?.runningGear) return;
    if (action === 'v') {
      if (!v.motion.free?.asleep) return 'Wait until the overturned vehicle comes to rest.';
      if (!recover(v)) return 'No clear ground. Use R for harbor rescue.';
      snapChaseCamera(v);
      return 'Vehicle upright. Existing damage retained.';
    }
    if (v.motion.free || Math.hypot(v.speed, v.motion.lateral) > 0.05)
      return 'Stop upright before repairing.';
    if (!v.damage) return 'No repairs needed.';
    repair(v);
    return 'Bodywork and running gear repaired.';
  }

  // Sweep through the world at the actual height of the moving hull.
  // Reject water/precinct crossings independently of physical impacts.
  const wallDir = new THREE.Vector3(),
    arm = new THREE.Vector3();
  const contactArm = new THREE.Vector3(),
    wallNormal = new THREE.Vector3(),
    localHit = new THREE.Vector3();
  const bodyInverse = new THREE.Quaternion();
  function constrain(v, b) {
    const { centre: p, linear: u } = b;
    const { halfL, halfW } = v.spec;
    const x = p.x + u.x * STEP,
      z = p.z + u.z * STEP;
    const floor = sampleSurfaceY(x, z, p.y);
    if (
      Math.max(Math.abs(x), Math.abs(z)) > WORLD_LIMIT - halfL ||
      physics.wet(x, z, floor) ||
      floor < MIN_LAND_Y ||
      protectedWalk(x, z)
    ) {
      u.x = u.z = 0;
      return;
    }
    const speed = Math.hypot(u.x, u.z);
    if (speed < 0.001 && b.omega.lengthSq() < 0.001) return;
    const { cg } = v.motion.setup;
    obstacle.set(0, 0, 0);
    const actor = physics.actorContact?.(x, p.y - cg, z, v.yaw, halfW, halfL, v.root, obstacle);
    let count = 0;
    if (actor) {
      contactArm.copy(obstacle).multiplyScalar(-halfW);
      count = 1;
    } else {
      for (const point of b.contacts) {
        if (point.wheel) continue;
        arm.copy(point.local).applyQuaternion(b.q);
        const length = Math.hypot(arm.x, arm.z);
        if (length < 0.01) continue;
        rayOrigin.set(x, p.y + arm.y, z);
        wallDir.set(arm.x / length, 0, arm.z / length);
        const d = physics.distance(rayOrigin, wallDir, length, 'wall', wallNormal);
        if (d >= length) continue;
        wallNormal.y = 0;
        wallNormal.normalize();
        if (wallNormal.dot(arm) > 0) wallNormal.negate();
        if (!count) {
          obstacle.copy(wallNormal);
          contactArm.set(0, 0, 0);
        }
        // Average contacts on the same wall. A square landing against
        // a barrier cannot spin the vehicle just because one ray ran first.
        if (obstacle.dot(wallNormal) < 0.97) continue;
        contactArm.add(arm);
        count++;
      }
    }
    if (!count) return;
    contactArm.divideScalar(count);
    const impulse = wallImpulse(b, contactArm, obstacle);
    v.impact = Math.max(v.impact, impulse);
    if (impulse < 2.7) return;
    bodyInverse.copy(b.q).invert();
    localHit.copy(obstacle).applyQuaternion(bodyInverse).negate();
    arm.copy(contactArm).applyQuaternion(bodyInverse);
    if (localHit.y > 0.72) damageAt(v, impulse, 'roof', 1, arm.z / halfL);
    else if (Math.abs(localHit.x) > Math.abs(localHit.z))
      damageAt(v, impulse, 'side', Math.sign(localHit.x), arm.z / halfL);
    else damageAt(v, impulse, 'end', Math.sign(localHit.z), arm.x / halfW);
  }

  function integrate(v, input) {
    const m = v.motion,
      land = !!v.runningGear,
      pos = v.root.position;
    const speed = v.speed,
      lat = m.lateral,
      oldYaw = v.yaw;
    v.impact = Math.max(0, v.impact - STEP * 22);
    if (m.free) {
      if (freeStep(v, physics, input, constrain)) {
        readContact(v);
        seatLandVehicle(v);
      }
      return;
    }
    const oldGround = m.ground;
    // On persistent contact, let a moving obstacle clear without the car
    // repeatedly launching into it. Reverse is always available immediately.
    if (m.blockedSign && input.direction === m.blockedSign && m.contactHold <= 0) {
      const d = m.blockedSign * 0.015;
      if (canMove(v, pos.x + d * Math.sin(v.yaw), pos.z + d * Math.cos(v.yaw), m.blockedSign, 0, true))
        m.blockedSign = 0;
      else m.contactHold = 0.075;
    }
    if (land) {
      v.surface = surfaceAt(pos);
      const assist = approachLimit(v);
      roadStep(v, assist ? { ...input, brake: true } : input);
    } else {
      v.surface = 'water';
      waterStep(v, input);
    }
    const angle = m.yawRate * STEP;
    const middle = v.yaw + angle * 0.5;
    const travel = (speed + v.speed) * 0.5 * STEP;
    const lateral = (lat + m.lateral) * 0.5 * STEP;
    const sx = Math.sin(middle),
      cz = Math.cos(middle);
    const dx = travel * sx + lateral * cz,
      dz = travel * cz - lateral * sx;
    const sign = travel < 0 ? -1 : 1;
    const sideTravel = Math.abs(lateral) + Math.abs(angle) * v.spec.halfL;
    const moved = Math.abs(travel) + sideTravel > 1e-8;
    if (moved) {
      v.yaw += angle;
      let x = pos.x + dx,
        z = pos.z + dz;
      const rail = land && bridgeContact(x, z, pos.y, v.yaw, v.spec.halfW, v.spec.halfL);
      if (rail && rail.push > 0 && rail.push < 1.1 && rail.across * sign < 0.72) {
        x -= rail.nx * rail.push;
        z -= rail.nz * rail.push;
        const into = (dx * rail.nx + dz * rail.nz) / STEP;
        if (into > 0) {
          bodyHit(v, -rail.nx, -rail.nz, into);
          // Preserve the tangential component along a guardrail.
          const dir = Math.sign(Math.cos(v.yaw) * rail.nx - Math.sin(v.yaw) * rail.nz);
          v.yaw -= dir * Math.asin(THREE.MathUtils.clamp(rail.across, -1, 1));
          v.speed =
            sign * Math.sqrt(Math.max(0, v.speed * v.speed + m.lateral * m.lateral - into * into)) * 0.985;
          v.impact = Math.max(v.impact, into);
          m.yawRate = m.lateral = 0;
        }
      }
      const hardRail = rail && rail.push > 0 && (rail.push >= 1.1 || rail.across * sign >= 0.72);
      obstacle.set(0, 0, 0);
      if (hardRail || !canMove(v, x, z, sign, sideTravel)) {
        v.yaw = oldYaw;
        if (hardRail) obstacle.set(-rail.nx, 0, -rail.nz);
        const length = Math.hypot(dx, dz);
        const n = Math.hypot(obstacle.x, obstacle.z);
        const nx = n ? obstacle.x / n : 0,
          nz = n ? obstacle.z / n : 0;
        const other = hardRail ? null : drivable.get(struck);
        const dot = dx * nx + dz * nz;
        v.impact = Math.max(v.impact, (n ? Math.abs(dot) : length) / STEP);
        const hitSpeed = Math.abs(dot) / STEP;
        const contactOffset = hardRail ? 0 : laneHit;
        const outward = dot <= 0 ? 1 : -1;
        const sideStrike = outward * (nx * cz - nz * sx);
        // A deflected bumper is not a wheel trip. Only the sideways
        // momentum already present before contact can catch a tire.
        const crossSpeed = lateral / STEP;
        const trip = -Math.sign(crossSpeed) * Math.min(Math.abs(crossSpeed), Math.abs(hitSpeed * sideStrike));
        const tripped =
          land &&
          Math.abs(sideStrike) > 0.68 &&
          crossSpeed * sideStrike < 0 &&
          Math.abs(trip) > 5.5 &&
          Math.abs(lateral) > Math.abs(travel) * 0.65;
        const tx = dx - dot * nx,
          tz = dz - dot * nz;
        // Glancing contact removes normal velocity. Re-test the tangent
        // against the whole hull, including the second wall of a corner.
        if (
          n &&
          length > 0.002 &&
          Math.abs(dot) < length * 0.72 &&
          canMove(v, pos.x + tx, pos.z + tz, sign, sideTravel)
        ) {
          bodyHit(v, nx * outward, nz * outward, hitSpeed, contactOffset);
          v.speed = ((tx * sx + tz * cz) / STEP) * 0.991;
          m.lateral = ((tx * cz - tz * sx) / STEP) * 0.991;
          m.yawRate = 0;
          if (tripped) {
            seatLandVehicle(v);
            release(v, 0, trip * 0.56);
            return;
          }
        } else {
          // Advance to contact, rather than losing a full 120 Hz step
          // (up to 31 cm) on a fast impact. Keep the original orientation.
          if (!hardRail && length > 0.0001) {
            const startX = pos.x,
              startZ = pos.z;
            let low = 0,
              high = 1;
            while ((high - low) * length > 0.00005) {
              const t = (low + high) * 0.5;
              if (canMove(v, startX + t * dx, startZ + t * dz, sign, sideTravel, true)) low = t;
              else high = t;
            }
            pos.x += low * dx;
            pos.z += low * dz;
            if (land) {
              readContact(v);
              v.runningGear.advance(travel * low, m.roadAngle, 0, lateral * low, input.parking);
            }
          }
          if (transferImpact(v, other, nx, nz, -dot / STEP)) {
            m.ax = -sign * Math.min(12, v.impact * 3);
            m.probe = 0;
            return;
          }
          if (other && land) {
            // A side-on parked car resists with its tires. Apportion
            // deformation by the two masses, including the struck panel.
            const share = m.setup.mass / (m.setup.mass + other.motion.setup.mass);
            bodyHit(other, -nx * outward, -nz * outward, hitSpeed * share);
            bodyHit(v, nx * outward, nz * outward, hitSpeed * (1 - share), contactOffset);
          } else if (n) bodyHit(v, nx * outward, nz * outward, hitSpeed, contactOffset);
          v.speed = m.lateral = m.yawRate = m.pedal = 0;
          if (tripped) {
            seatLandVehicle(v);
            release(v, 0, trip * 0.56);
            return;
          }
          // Keep a stopped hull from chattering against a wall on held
          // throttle. The opposite pedal releases the contact immediately.
          m.contactHold = 0.09;
          m.blockedSign = sign;
          m.ax = -sign * Math.min(12, v.impact * 3);
          m.probe = 0;
          return;
        }
      }
      if (land) {
        readContact(v);
        const launch = !(m.guarded && !m.safeSpeed) && losesSupport(v, oldGround);
        if (launch) {
          // Use the approach attitude. The ground under the leading
          // axle may already be several metres below the departing car.
          m.grade = m.pitch;
          m.bank = m.roll;
          seatLandVehicle(v);
          release(v, launch.vertical, launch.lift);
          return;
        }
        v.runningGear.advance(
          travel * Math.sqrt(1 + m.grade * m.grade),
          m.roadAngle,
          v.yaw - oldYaw,
          lateral,
          input.parking,
        );
      }
    }
    if (land) {
      suspensionStep(m, m.ground);
      if (!moved) v.runningGear.advance(0, m.roadAngle);
    }
  }

  function park(v, x, z, yaw, refY, aligning = false) {
    const { halfL, halfW, kind } = v.spec;
    const water = kind === 'water';
    const y = water ? -0.28 : sampleSurfaceY(x, z, refY);
    if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_LIMIT || (!water && protectedWalk(x, z))) return false;
    for (const d of [0, halfL - halfW, halfW - halfL]) {
      const px = x + Math.sin(yaw) * d,
        pz = z + Math.cos(yaw) * d;
      if (water) {
        if (getTerrainHeight(px, pz) >= MAX_WATER_DEPTH_Y || physics.occupied(px, y, pz, halfW, v.root))
          return false;
        for (let i = 0; i < 8; i++) {
          probeDir.set(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4));
          if (physics.distance(rayOrigin.set(px, 0.55, pz), probeDir, halfW) < halfW) return false;
        }
      } else {
        const spot = physics.safe(px, pz, y, v.root, halfW + 0.15);
        if (!spot || spot.y < MIN_LAND_Y || Math.abs(spot.y - y) > 0.6) return false;
        for (const side of [-halfW, halfW]) {
          const qx = px + Math.cos(yaw) * side,
            qz = pz - Math.sin(yaw) * side;
          const h = sampleSurfaceY(qx, qz, y);
          if (Math.abs(y - h) > 0.6 || physics.wet(qx, qz, h)) return false;
        }
      }
    }
    v.root.position.set(x, y, z);
    v.yaw = yaw;
    if (!aligning) resetDynamics(v);
    if (!water) {
      seatLandVehicle(v, true);
      remember(v);
    } else v.root.rotation.set(0, yaw, 0, 'YXZ');
    return true;
  }

  async function spawnFleet(parked = [], include = null) {
    for (const [i, sp] of [...DRIVABLE_SPAWNS, ...parked].entries()) {
      if (include && !include(sp)) continue;
      const spec = VEHICLE_SPECS[sp.type];
      const gltf = await gltfCache.get(spec.file)?.catch(() => null);
      if (!gltf) continue;

      const root = new THREE.Group();
      root.name = sp.id;
      root.rotation.order = 'YXZ';
      const model = gltf.scene.clone(true);
      enableShadows(model);
      root.add(model);

      // Subtle glowing beacon ring on ground/water when nearby in Play Mode
      const markerGeo = new THREE.RingGeometry(spec.halfW * 1.15, spec.halfW * 1.32, 28);
      markerGeo.rotateX(-Math.PI / 2);
      const markerMat = new THREE.MeshBasicMaterial({
        color: '#f4a261',
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.y = spec.kind === 'water' ? 0.35 : 0.08;
      marker.visible = false;
      root.add(marker);

      const w = mapToWorld(sp.mx, sp.my);
      const y = spec.kind === 'water' ? -0.28 : sampleSurfaceY(w.x, w.z, getTerrainHeight(w.x, w.z) + 1.5);
      root.position.set(w.x, y, w.z);
      fleetGroup.add(root);

      const vehicle = {
        cabin: installCabin(model, sp.type),
        id: sp.id,
        type: sp.type,
        spec,
        district: sp.district,
        root,
        marker,
        runningGear: installWheels(model, sp.type),
        yaw: sp.rotY || 0,
        speed: 0,
        steerAngle: 0,
        phase: i * 1.37,
      };
      resetDynamics(vehicle);
      if (spec.kind === 'land') {
        seatLandVehicle(vehicle, true);
        remember(vehicle);
      } else {
        root.rotation.y = vehicle.yaw;
        vehicle.berthBlocked = (b) => {
          // Check the bow and stern too. A boat parked across a slip can
          // leave the centre clear while blocking the approach.
          for (const t of [0, spec.halfL - spec.halfW, spec.halfW - spec.halfL])
            if (
              physics.occupied(
                b.x + t * Math.sin(b.yaw),
                -0.28,
                b.z + t * Math.cos(b.yaw),
                spec.halfW + 0.05,
                root,
              )
            )
              return true;
          return false;
        };
      }
      vehicles.push(vehicle);
      if (vehicle.runningGear) drivable.set(root, vehicle);
      physics.track(root, spec.halfW, spec.halfL);
    }
  }

  function findNearestVehicle(worldPos) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (rolling.has(v)) continue;
      const d = Math.hypot(v.root.position.x - worldPos.x, v.root.position.z - worldPos.z);
      if (d <= v.spec.enterDist && d < bestDist) {
        best = v;
        bestDist = d;
      }
    }
    return best;
  }

  function snapChaseCamera(v) {
    const { camDist, camHeight } = v.spec;
    previousYaw = v.yaw;
    lookAhead = 0;
    controls.target.set(v.root.position.x, v.root.position.y + 1.18, v.root.position.z);
    camera.position.set(
      v.root.position.x - Math.sin(v.yaw) * camDist,
      v.root.position.y + camHeight,
      v.root.position.z - Math.cos(v.yaw) * camDist,
    );
  }

  function stopVehicle(v = activeVehicle) {
    if (!v || v.motion.free) return;
    rolling.delete(v);
    resetDynamics(v);
    if (v.runningGear) seatLandVehicle(v, true);
  }

  function enterVehicle(v) {
    if (!v) return null;
    stopVehicle(v);
    activeVehicle = v;
    manualTime = 0;
    v.steerAngle = 0;
    v.root.visible = true;
    v.marker.visible = false;
    snapChaseCamera(v);
    return v;
  }

  function exitVehicle(force = false) {
    if (!activeVehicle) return null;
    const v = activeVehicle;
    if (v.motion.free) {
      if (!force) return null;
      if (!recover(v)) {
        const { x, y, z, yaw } = v.safePose;
        v.root.position.set(x, y, z);
        v.yaw = yaw;
        resetDynamics(v);
      }
    }
    stopVehicle(v);
    if (force) {
      activeVehicle = null;
      return null;
    }

    // Find safe dry disembark spot next to driver door (or nearest land/pier if exiting a boat!)
    const sideDist = v.spec.halfW + 1.35;
    const cy = Math.cos(v.yaw);
    const sy = Math.sin(v.yaw);
    const candidates = [
      [v.root.position.x - cy * sideDist, v.root.position.z + sy * sideDist],
      [v.root.position.x + cy * sideDist, v.root.position.z - sy * sideDist],
      [v.root.position.x - sy * (v.spec.halfL + 1.6), v.root.position.z - cy * (v.spec.halfL + 1.6)],
      [v.root.position.x + sy * (v.spec.halfL + 1.6), v.root.position.z + cy * (v.spec.halfL + 1.6)],
    ];

    // If disembarking a boat, search slightly further for a pier/shoreline
    if (v.spec.kind === 'water') {
      for (let rad = 4; rad <= v.spec.enterDist; rad += 0.5) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          candidates.push([v.root.position.x + Math.cos(ang) * rad, v.root.position.z + Math.sin(ang) * rad]);
        }
      }
    }

    for (const [cx, cz] of candidates) {
      const spot = physics.safe(cx, cz, Math.max(0.8, v.root.position.y + 0.25));
      if (spot && (v.spec.kind !== 'water' || spot.y > 0.45) && Math.abs(spot.y - v.root.position.y) < 2.1) {
        activeVehicle = null;
        return { ...spot, yaw: v.yaw };
      }
    }
    return null;
  }

  function summonNearPlayer(playerPos, playerYaw, enter = true) {
    const v = vehicles.find((v) => v.type === 'V05') || vehicles.find((v) => v.spec.kind === 'land');
    if (!v) return null;
    for (const angle of [Math.PI / 2, -Math.PI / 2, 0, Math.PI]) {
      const x = playerPos.x + Math.sin(playerYaw + angle) * 3.4,
        z = playerPos.z + Math.cos(playerYaw + angle) * 3.4;
      if (park(v, x, z, playerYaw, playerPos.y)) return enter ? enterVehicle(v) : v;
    }
    return null;
  }

  function teleportActiveToMap(mx, my) {
    const v = activeVehicle;
    if (!v || v.motion.free) return false;
    const { x, z } = mapToWorld(mx, my);
    if (!park(v, x, z, v.yaw, getTerrainHeight(x, z) + 2.1)) return false;
    snapChaseCamera(v);
    return true;
  }

  function restore(saved) {
    const v = vehicles.find((v) => v.id === saved.id);
    if (!v || !park(v, saved.x, saved.z, saved.yaw, saved.y)) return false;
    return enterVehicle(v);
  }

  function moor() {
    const v = activeVehicle;
    if (!v || v.spec.kind !== 'water') return;
    const { berth, distance } = nearestBerth(v);
    if (distance > 12 || Math.abs(v.speed) > 2) return 'Approach within 12 m and slow to 7 km/h.';
    if (v.berthBlocked(berth)) return 'Berth occupied';
    stopVehicle(v);
    v.moor = berth;
    return 'Aligning with ' + berth.name;
  }
  function align(v, dt) {
    const b = v.moor,
      p = v.root.position;
    const dx = b.x - p.x,
      dz = b.z - p.z,
      d = Math.hypot(dx, dz);
    const t = Math.min(1, (dt * 2.1) / Math.max(0.01, d));
    const yaw = v.yaw + THREE.MathUtils.clamp(nearestBerth(v).angle, -dt, dt);
    if (!park(v, p.x + dx * t, p.z + dz * t, yaw, 0, true)) {
      v.moor = null;
      v.dockBlocked = 2.5;
      return;
    }
    if (d < 0.05 && Math.abs(nearestBerth(v).angle) < 0.01) v.moor = null;
  }

  function update(dt, keys, playerPos, isPlayOnFoot) {
    elapsed += dt;
    dust(activeVehicle, dt, graphics.effects);

    // 1. Update parked boats gentle bobbing + distance culling + proximity ring highlight
    const nearby = isPlayOnFoot ? findNearestVehicle(playerPos) : null;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const isDriven = v === activeVehicle;
      v.root.visible = isDriven || v.root.position.distanceTo(camera.position) < 260;
      v.marker.visible = !isDriven && v === nearby;
      if (v.marker.visible) {
        v.marker.rotation.z = elapsed * 1.4;
      }
      if (!isDriven && v.spec.kind === 'water' && v.root.visible) {
        v.root.position.y = -0.28 + Math.sin(elapsed * 1.5 + v.phase) * 0.08;
        v.root.rotation.z = Math.sin(elapsed * 1.15 + v.phase) * 0.032;
        v.root.rotation.x = Math.cos(elapsed * 1.35 + v.phase) * 0.02;
      }
    }

    if (activeVehicle?.spec.kind === 'water')
      wake(dt, activeVehicle.root.position, activeVehicle.yaw, activeVehicle.speed);
    else wake(dt, null, 0, 0);
    if (!activeVehicle) {
      if (rolling.size) {
        parkTime += Math.min(0.1, dt);
        while (parkTime >= STEP) {
          rollParked();
          parkTime -= STEP;
        }
      }
      return nearby;
    }

    const v = activeVehicle,
      spec = v.spec;
    // A relocated vehicle must sample the new road before its first tick.
    // Otherwise the previous deck height and steering forces follow it.
    if (
      v.runningGear &&
      !v.motion.free &&
      (v.motion.contactX !== v.root.position.x ||
        v.motion.contactZ !== v.root.position.z ||
        Math.abs(v.root.position.y - v.motion.height) > 0.25)
    ) {
      const initial = v.speed;
      stopVehicle(v);
      v.speed = initial;
    }
    const m = v.motion;
    const input = controlsFor(keys, driveInput);
    if (input.direction || input.steer || input.brake) v.moor = null;
    v.dockBlocked = Math.max(0, (v.dockBlocked || 0) - dt);
    // Fixed steps keep the contact resolution and tire response independent
    // of the render cadence. Do not catch up a hidden tab after a long pause.
    if (v.moor && dt > 0) align(v, dt);
    else {
      m.remainder += Math.min(dt, 0.1);
      while (m.remainder + 1e-10 >= STEP) {
        if (rolling.size) rollParked();
        integrate(v, input);
        m.remainder -= STEP;
      }
    }
    const dirSign = v.speed < 0 ? -1 : 1;
    if (v.runningGear) {
      if (!m.free) {
        seatLandVehicle(v);
        const p = v.root.position;
        if (
          !m.departing &&
          !m.guarded &&
          Math.abs(m.grade) < 0.28 &&
          Math.abs(m.bank) < 0.2 &&
          (p.x - v.safePose.x) ** 2 + (p.z - v.safePose.z) ** 2 > 25
        )
          remember(v);
      }
    } else {
      const wave = elapsed * 1.7 + v.phase;
      const plane = THREE.MathUtils.smoothstep(Math.abs(v.speed), 1, 15);
      v.root.position.y = -0.28 + Math.sin(wave) * 0.09 + 0.19 * plane;
      v.root.rotation.set(
        THREE.MathUtils.damp(
          v.root.rotation.x,
          -plane * 0.044 - m.ax * 0.012 + 0.018 * Math.cos(wave),
          5,
          dt,
        ),
        v.yaw,
        THREE.MathUtils.damp(
          v.root.rotation.z,
          THREE.MathUtils.clamp(m.ay * 0.021, -0.14, 0.14) + 0.025 * Math.sin(wave * 0.73),
          4,
          dt,
        ),
        'YXZ',
      );
    }

    // Carry manual orbit without fighting the mouse. Damp the chase
    // target vertically over joints and look farther down the road at speed.
    if (dt > 0) {
      manualTime = Math.max(0, manualTime - dt);
      const follow = !m.free?.inverted && !orbiting && manualTime <= 0 && Math.abs(v.speed) > 0.65;
      const fast = THREE.MathUtils.smoothstep(Math.abs(v.speed), 1, spec.maxSpeed);
      lookAhead = THREE.MathUtils.damp(lookAhead, follow ? fast * 1.25 * dirSign : 0, 8, dt);
      chaseArm.subVectors(camera.position, controls.target);
      const pos = m.free?.centre || v.root.position;
      controls.target.set(
        pos.x + Math.sin(v.yaw) * lookAhead,
        THREE.MathUtils.damp(
          controls.target.y,
          pos.y -
            (m.free ? m.setup.cg : 0) +
            (spec.kind === 'water' ? 2.18 : Math.max(1.28, v.cabin.spec.roof * 0.86)),
          12,
          dt,
        ),
        pos.z + Math.cos(v.yaw) * lookAhead,
      );
      if (follow) {
        // Carry most of the measured turn immediately, then ease out the
        // remaining error. Rotate around the car so an orbit return cannot
        // take a shortcut through the cabin. Keep impact spins rate-limited.
        const turn = v.yaw - previousYaw;
        const carry = THREE.MathUtils.clamp(
          Math.atan2(Math.sin(turn), Math.cos(turn)) * 0.84,
          -2 * dt,
          2 * dt,
        );
        const current = Math.atan2(-chaseArm.x, -chaseArm.z);
        const error = v.yaw - current - carry;
        const correction = Math.atan2(Math.sin(error), Math.cos(error)) * (1 - Math.exp(-7.5 * dt));
        const heading = current + THREE.MathUtils.clamp(carry + correction, -3.6 * dt, 3.6 * dt);
        const length = THREE.MathUtils.damp(
          Math.hypot(chaseArm.x, chaseArm.z),
          spec.camDist + fast * 1.45,
          6,
          dt,
        );
        chaseArm.set(
          -Math.sin(heading) * length,
          THREE.MathUtils.damp(chaseArm.y, spec.camHeight - 1.12 + fast * 0.35, 6, dt),
          -Math.cos(heading) * length,
        );
      }
      previousYaw = v.yaw;
      camera.position.copy(controls.target).add(chaseArm);
    }

    return null;
  }

  return {
    fleetGroup,
    service,
    stopVehicle,
    moor,
    vehicles,
    spawnFleet,
    isDriving: () => !!activeVehicle,
    getActiveVehicle: () => activeVehicle,
    getDrivingInfo: (result = {}) => {
      if (!activeVehicle) return null;
      result.id = activeVehicle.id;
      result.type = activeVehicle.type;
      result.name = activeVehicle.spec.name;
      result.kind = activeVehicle.spec.kind;
      result.kmh = Math.round(Math.hypot(activeVehicle.speed, activeVehicle.motion.lateral) * 3.6);
      result.state = !activeVehicle.motion.free
        ? activeVehicle.runningGear
          ? 'road'
          : 'water'
        : activeVehicle.motion.free.asleep
          ? 'overturned'
          : activeVehicle.motion.free.air
            ? 'airborne'
            : 'settling';
      result.damage = activeVehicle.damage?.level || 0;
      result.vertical = activeVehicle.motion.vertical;
      result.clearance = activeVehicle.motion.free?.gap ?? 0;
      result.lateral = activeVehicle.motion.lateral;
      result.yawRate = activeVehicle.motion.yawRate;
      result.roadAngle = activeVehicle.motion.roadAngle;
      result.surface = activeVehicle.surface;
      result.cruiseTarget = activeVehicle.motion.cruise;
      result.yaw = activeVehicle.yaw;
      result.speed = activeVehicle.speed;
      result.x = activeVehicle.root.position.x;
      result.y = activeVehicle.root.position.y;
      result.z = activeVehicle.root.position.z;
      result.mx = result.x + 500;
      result.my = 500 - result.z;
      return result;
    },
    findNearestVehicle,
    enterVehicle,
    exitVehicle,
    summonNearPlayer,
    teleportActiveToMap,
    restore,
    update,
  };
}
