import { installCabin } from './cabin.js';
import { installWheels } from './wheels.js';
import { bridgeContact } from './routes.js';
import * as THREE from 'three';
import { getTerrainHeight, mapToWorld, worldToMap } from './terrain.js';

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
    accel: 13,
    brake: 24,
    turnRate: 2.0,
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
    accel: 16,
    brake: 28,
    turnRate: 2.35,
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
    accel: 14,
    brake: 24,
    turnRate: 2.65,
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
    accel: 10.5,
    brake: 20,
    turnRate: 1.55,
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
    accel: 19,
    brake: 30,
    turnRate: 2.5,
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
    accel: 9.5,
    brake: 14,
    turnRate: 1.45,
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

  const vehicles = [];
  let activeVehicle = null;
  let elapsed = 0;

  const rayOrigin = new THREE.Vector3();
  const probeDir = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  const chaseArm = new THREE.Vector3(),
    desiredArm = new THREE.Vector3();
  let orbiting = false,
    manualTime = 0;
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
  const targetQuat = new THREE.Quaternion();

  function enableShadows(obj) {
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  const sampleSurfaceY = physics.ground;
  /** Seats a land vehicle cleanly on 4 wheel contact points so it pitches & rolls with roads/hills */
  function seatLandVehicle(v, snap = false, dt = 0.05) {
    const { halfW, halfL } = v.spec;
    const x = v.root.position.x;
    const z = v.root.position.z;
    const refY = v.root.position.y;
    const sy = Math.sin(v.yaw);
    const cy = Math.cos(v.yaw);

    // Sample at the axles, not the bumpers. A wheel over an edge cannot
    // pull an entire side of the chassis down to the river or a cliff face.
    const wheels = v.runningGear.wheels;
    const centre = sampleSurfaceY(x, z, refY);
    let front = 0,
      rear = 0,
      left = 0,
      right = 0,
      nf = 0,
      nr = 0,
      pairs = 0;
    for (const { position: p } of wheels) {
      const h = sampleSurfaceY(
        x + cy * p.x + sy * p.z,
        z - sy * p.x + cy * p.z,
        centre,
        0.42 + Math.abs(p.z) * 0.32,
      );
      const contact = THREE.MathUtils.clamp(h, centre - 0.48, centre + 0.48);
      if (p.z > 0) {
        front += contact;
        nf++;
      } else {
        rear += contact;
        nr++;
      }
      if (p.x > 0) {
        right += contact;
        pairs++;
      }
      if (p.x < 0) left += contact;
    }
    v.root.position.y = Math.max(centre, (front + rear) / (nf + nr));
    const pitchSlope = THREE.MathUtils.clamp(
      (front / nf - rear / nr) / (wheels[0].position.z - wheels[nf].position.z),
      -0.48,
      0.48,
    );
    const rollSlope = THREE.MathUtils.clamp(
      (left - right) / (2 * pairs * Math.abs(wheels.at(-1).position.x)),
      -0.34,
      0.34,
    );

    fwdVec.set(sy, pitchSlope, cy).normalize();
    rightVec.set(cy, -rollSlope, -sy).normalize();
    surfNormal.crossVectors(fwdVec, rightVec).normalize();
    if (surfNormal.y < 0) surfNormal.negate();
    rightVec.crossVectors(surfNormal, fwdVec).normalize();

    rotMat.makeBasis(rightVec, surfNormal, fwdVec);
    targetQuat.setFromRotationMatrix(rotMat);
    if (snap) v.root.quaternion.copy(targetQuat);
    else v.root.quaternion.slerp(targetQuat, 1 - Math.exp(-19 * dt));
  }

  // Check both corners and centre of the leading edge at every substep.
  function canMove(v, x, z, sign, step) {
    const { halfW, halfL, kind } = v.spec,
      pos = v.root.position;
    const sx = Math.sin(v.yaw),
      cz = Math.cos(v.yaw);
    probeDir.set(sign * sx, 0, sign * cz);
    const water = kind === 'water';
    const y = water ? -0.28 : sampleSurfaceY(x, z, pos.y);
    if (!water && (Math.abs(y - pos.y) > 0.49 || physics.wet(x, z, y))) return false;
    const reach = halfL + step + 0.07;
    for (const lane of [-0.92, 0, 0.92]) {
      const ox = lane * halfW * cz,
        oz = -lane * halfW * sx;
      const px = x + ox + sign * sx * halfL,
        pz = z + oz + sign * cz * halfL;
      if (Math.max(Math.abs(px), Math.abs(pz)) > WORLD_LIMIT || physics.occupied(px, y, pz, 0.34, v.root))
        return false;
      if (water) {
        if (getTerrainHeight(px, pz) >= MAX_WATER_DEPTH_Y) return false;
      } else {
        const h = sampleSurfaceY(px, pz, y, 0.4 + halfL * 0.5);
        if (h < MIN_LAND_Y || physics.wet(px, pz, h) || Math.abs(h - y) > 0.35 + halfL * 0.46) return false;
      }
      for (const offset of [0.48, 1.1]) {
        rayOrigin.set(pos.x + ox, y + offset, pos.z + oz);
        if (physics.distance(rayOrigin, probeDir, reach, 'wall') < reach) return false;
      }
    }
    pos.set(x, y, z);
    return true;
  }

  function park(v, x, z, yaw, refY) {
    const { halfL, halfW, kind } = v.spec;
    const water = kind === 'water';
    const y = water ? -0.28 : sampleSurfaceY(x, z, refY);
    if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_LIMIT) return false;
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
    v.speed = v.steerAngle = 0;
    v.yaw = yaw;
    if (!water) seatLandVehicle(v, true);
    else v.root.rotation.set(0, yaw, 0, 'YXZ');
    return true;
  }

  async function spawnFleet(parked = []) {
    for (const [i, sp] of [...DRIVABLE_SPAWNS, ...parked].entries()) {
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
      if (spec.kind === 'land') {
        seatLandVehicle(vehicle, true);
      } else {
        root.rotation.y = vehicle.yaw;
      }
      vehicles.push(vehicle);
      physics.track(root, spec.halfW, spec.halfL);
    }
  }

  function findNearestVehicle(worldPos) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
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
    controls.target.set(v.root.position.x, v.root.position.y + 1.18, v.root.position.z);
    camera.position.set(
      v.root.position.x - Math.sin(v.yaw) * camDist,
      v.root.position.y + camHeight,
      v.root.position.z - Math.cos(v.yaw) * camDist,
    );
  }

  function enterVehicle(v) {
    if (!v) return null;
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
    v.speed = 0;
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
    if (!v) return false;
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

  function update(dt, keys, playerPos, isPlayOnFoot) {
    elapsed += dt;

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

    if (!activeVehicle) return nearby;

    // 2. Drive physics for activeVehicle
    const v = activeVehicle;
    const spec = v.spec;
    prevPos.copy(v.root.position);

    const throttle =
      (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const steerIn =
      (keys.has('a') || keys.has('arrowleft') ? 1 : 0) - (keys.has('d') || keys.has('arrowright') ? 1 : 0);
    const boosting = keys.has('shift');
    const handbrake = keys.has(' ');

    const maxFwd = boosting ? spec.boostSpeed : spec.maxSpeed;

    if (handbrake) {
      const drag = spec.brake * 1.25 * dt;
      if (Math.abs(v.speed) <= drag) v.speed = 0;
      else v.speed -= Math.sign(v.speed) * drag;
    } else if (throttle > 0) {
      const a = v.speed < 0 ? spec.brake : spec.accel * (boosting ? 1.35 : 1.0);
      v.speed =
        v.speed > maxFwd
          ? Math.max(maxFwd, v.speed - spec.brake * 0.6 * dt)
          : Math.min(maxFwd, v.speed + a * dt);
    } else if (throttle < 0) {
      const a = v.speed > 0 ? spec.brake : spec.accel * 0.65;
      v.speed = Math.max(-spec.reverseSpeed, v.speed - a * dt);
    } else {
      // Natural rolling / water drag
      const coastDrag = (spec.kind === 'water' ? 4.5 : 7.5) * dt;
      if (Math.abs(v.speed) <= coastDrag) v.speed = 0;
      else v.speed -= Math.sign(v.speed) * coastDrag;
    }

    // Steering scales smoothly with speed (boats can also pivot slowly at low throttle)
    const speedNorm = THREE.MathUtils.clamp(Math.abs(v.speed) / 4.5, spec.kind === 'water' ? 0.35 : 0.0, 1.0);
    const dirSign = v.speed >= -0.05 ? 1 : -1;
    const turnBoost = handbrake && spec.kind === 'land' ? 1.45 : 1.0;
    const response = steerIn === 0 ? 11 : 6.8;
    v.steerAngle = THREE.MathUtils.damp(v.steerAngle, steerIn, response, dt);
    const steering =
      (v.steerAngle * spec.turnRate * speedNorm * dirSign * turnBoost) / (1 + Math.abs(v.speed) * 0.071);
    const steps = Math.max(1, Math.ceil((Math.abs(v.speed) * dt) / 0.32));
    for (let i = 0; i < steps; i++) {
      const oldYaw = v.yaw;
      v.yaw += (steering * dt) / steps;
      if (Math.abs(v.speed) < 0.02) break;
      const step = (v.speed * dt) / steps;
      let x = v.root.position.x + Math.sin(v.yaw) * step,
        z = v.root.position.z + Math.cos(v.yaw) * step;
      if (spec.kind === 'land') {
        const rail = bridgeContact(x, z, v.root.position.y, v.yaw, spec.halfW, spec.halfL);
        if (rail && rail.push > 0) {
          const closing = rail.across * Math.sign(step);
          if (closing > 0.72 || rail.push > 1.1) {
            v.yaw = oldYaw;
            v.speed = 0;
            break;
          }
          // Resolve the lateral part of a glancing blow. Leave the tangent
          // free for steering out or reversing alongside the guardrail.
          x -= rail.nx * rail.push;
          z -= rail.nz * rail.push;
          if (closing > 0) {
            const direction = Math.sign(Math.cos(v.yaw) * rail.nx - Math.sin(v.yaw) * rail.nz);
            v.yaw -= direction * Math.asin(rail.across);
            v.speed *= 1 - closing * 0.55;
          }
        }
      }
      if (!canMove(v, x, z, Math.sign(step), Math.abs(step))) {
        v.yaw = oldYaw;
        v.speed = 0;
        break;
      }
    }

    // Seat vehicle on surface or animate boat on waves
    if (spec.kind === 'land') {
      seatLandVehicle(v, false, dt);
      v.runningGear.advance(
        v.root.position.distanceTo(prevPos) * dirSign,
        (v.steerAngle * 0.48) / (1 + Math.abs(v.speed) * 0.055),
      );
    } else {
      v.root.position.y =
        -0.28 + Math.sin(elapsed * 1.7 + v.phase) * 0.09 + Math.min(0.22, Math.abs(v.speed) * 0.008);
      v.root.rotation.order = 'YXZ';
      v.root.rotation.y = v.yaw;
      v.root.rotation.z = THREE.MathUtils.lerp(
        v.root.rotation.z,
        steerIn * 0.09 * speedNorm + Math.sin(elapsed * 1.2) * 0.025,
        Math.min(1, dt * 6),
      );
      v.root.rotation.x = THREE.MathUtils.lerp(
        v.root.rotation.x,
        -Math.min(0.08, v.speed * 0.0035),
        Math.min(1, dt * 6),
      );
    }

    // Carry manual orbit without fighting the mouse. Damp the chase
    // target vertically over joints and look farther down the road at speed.
    if (dt > 0) {
      manualTime = Math.max(0, manualTime - dt);
      const follow = !orbiting && manualTime <= 0 && Math.abs(v.speed) > 0.65;
      const fast = THREE.MathUtils.smoothstep(Math.abs(v.speed), 1, spec.maxSpeed);
      const ahead = follow ? fast * 1.25 * dirSign : 0;
      chaseArm.subVectors(camera.position, controls.target);
      const pos = v.root.position;
      controls.target.set(
        pos.x + Math.sin(v.yaw) * ahead,
        THREE.MathUtils.damp(controls.target.y, pos.y + 1.18, 12, dt),
        pos.z + Math.cos(v.yaw) * ahead,
      );
      if (follow) {
        const length = spec.camDist + fast * 1.45;
        desiredArm.set(
          -Math.sin(v.yaw) * length,
          spec.camHeight - 1.12 + fast * 0.35,
          -Math.cos(v.yaw) * length,
        );
        chaseArm.lerp(desiredArm, 1 - Math.exp(-5 * dt));
      }
      camera.position.copy(controls.target).add(chaseArm);
    }

    return null;
  }

  return {
    fleetGroup,
    vehicles,
    spawnFleet,
    isDriving: () => !!activeVehicle,
    getActiveVehicle: () => activeVehicle,
    getDrivingInfo: () => {
      if (!activeVehicle) return null;
      const { mx, my } = worldToMap(activeVehicle.root.position.x, activeVehicle.root.position.z);
      return {
        id: activeVehicle.id,
        type: activeVehicle.type,
        name: activeVehicle.spec.name,
        kind: activeVehicle.spec.kind,
        kmh: Math.round(Math.abs(activeVehicle.speed) * 3.6),
        yaw: activeVehicle.yaw,
        speed: activeVehicle.speed,
        x: activeVehicle.root.position.x,
        y: activeVehicle.root.position.y,
        z: activeVehicle.root.position.z,
        mx,
        my,
      };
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
