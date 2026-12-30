// Stage R: 5 km x 5 km Data-Driven AI Road Traffic System (world/traffic5km.json).
// Spawns 68 live Mediterranean Coupes, Artisan Vans & Utility Trucks across all 23 spline roads
// in just 3 batched InstancedMesh draw calls (<7k tris total), seated cleanly in right-hand lanes
// with slope-aligned pitch & heading across hills, switchbacks, and sea/river bridges.

import { applyFinishes } from './finishes5km.js';
import * as THREE from 'three';
import TRAFFIC_5KM from '../world/traffic5km.json' with { type: 'json' };
import { map5kmToWorld } from './worldData.js';
import { loadGLB5km } from './assets5km.js';
import { VEHICLE_SPECS } from './vehicles.js';
import { installWheels } from './wheels.js';
import { init5kmRoadNetwork, sample5kmRoadDeckHeight } from './roads5km.js';

export { TRAFFIC_5KM };

const WHITE = new THREE.Color('#ffffff').toArray();
const GLASS = new THREE.Color('#273947').toArray();
const TIRE = new THREE.Color('#1f2328').toArray();
const CHROME = new THREE.Color('#d8dde2').toArray();
const HEADLIGHT = new THREE.Color('#fff4c4').toArray();
const TAILLIGHT = new THREE.Color('#e03b2d').toArray();
const PAL_KEYS = Object.keys(TRAFFIC_5KM.palette);

function makeAcc() {
  return { pos: [], norm: [], uv: [], col: [], idx: [] };
}

function finalizeAcc(acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return g;
}

function appendBox(acc, cx, cy, cz, length, height, width, rgb) {
  const hl = length * 0.5, hh = height * 0.5, hw = width * 0.5;
  const corners = [
    [cx - hl, cy - hh, cz - hw],
    [cx + hl, cy - hh, cz - hw],
    [cx + hl, cy + hh, cz - hw],
    [cx - hl, cy + hh, cz - hw],
    [cx - hl, cy - hh, cz + hw],
    [cx + hl, cy - hh, cz + hw],
    [cx + hl, cy + hh, cz + hw],
    [cx - hl, cy + hh, cz + hw],
  ];
  const faces = [
    [[4, 5, 6, 7], [0, 0, 1]],
    [[1, 0, 3, 2], [0, 0, -1]],
    [[3, 7, 6, 2], [0, 1, 0]],
    [[0, 1, 5, 4], [0, -1, 0]],
    [[5, 1, 2, 6], [1, 0, 0]],
    [[0, 4, 7, 3], [-1, 0, 0]],
  ];
  for (const [f, nrm] of faces) {
    const base = acc.pos.length / 3;
    for (const ci of f) {
      acc.pos.push(corners[ci][0], corners[ci][1], corners[ci][2]);
      acc.norm.push(nrm[0], nrm[1], nrm[2]);
      acc.uv.push(0.5, 0.5);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/** Build vehicle geometry oriented with forward = +X, up = +Y, wheels touching y = 0. */
function buildVehicleGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'coupe') {
    // 4.4 m sunlit Mediterranean coastal coupe
    appendBox(acc, 0, 0.62, 0, 4.35, 0.62, 1.82, WHITE);
    appendBox(acc, -0.25, 1.12, 0, 2.15, 0.54, 1.56, GLASS);
    appendBox(acc, -0.32, 1.42, 0, 1.75, 0.14, 1.48, WHITE);
    // Bumpers, headlights & taillights
    appendBox(acc, 2.2, 0.45, 0, 0.16, 0.24, 1.72, CHROME);
    appendBox(acc, 2.18, 0.66, -0.62, 0.1, 0.16, 0.34, HEADLIGHT);
    appendBox(acc, 2.18, 0.66, 0.62, 0.1, 0.16, 0.34, HEADLIGHT);
    appendBox(acc, -2.18, 0.68, -0.62, 0.1, 0.16, 0.36, TAILLIGHT);
    appendBox(acc, -2.18, 0.68, 0.62, 0.1, 0.16, 0.36, TAILLIGHT);
    for (const wx of [-1.32, 1.32]) {
      for (const wz of [-0.88, 0.88]) appendBox(acc, wx, 0.36, wz, 0.68, 0.72, 0.28, TIRE);
    }
  } else if (kind === 'van') {
    // 5.1 m artisan delivery van / microbus
    appendBox(acc, 0, 0.78, 0, 5.0, 0.88, 2.02, WHITE);
    appendBox(acc, -0.1, 1.58, 0, 4.55, 0.82, 1.94, WHITE);
    appendBox(acc, 1.65, 1.52, 0, 1.15, 0.62, 1.98, GLASS);
    appendBox(acc, 2.51, 0.72, -0.7, 0.1, 0.2, 0.36, HEADLIGHT);
    appendBox(acc, 2.51, 0.72, 0.7, 0.1, 0.2, 0.36, HEADLIGHT);
    appendBox(acc, -2.51, 0.82, -0.72, 0.1, 0.24, 0.34, TAILLIGHT);
    appendBox(acc, -2.51, 0.82, 0.72, 0.1, 0.24, 0.34, TAILLIGHT);
    for (const wx of [-1.55, 1.55]) {
      for (const wz of [-0.96, 0.96]) appendBox(acc, wx, 0.4, wz, 0.76, 0.8, 0.32, TIRE);
    }
  } else {
    // 6.2 m utility / expedition flatbed truck
    appendBox(acc, 0, 0.72, 0, 6.1, 0.48, 2.2, TIRE);
    appendBox(acc, 1.85, 1.58, 0, 2.1, 1.32, 2.14, WHITE);
    appendBox(acc, 2.35, 1.72, 0, 1.15, 0.68, 2.18, GLASS);
    appendBox(acc, -1.15, 1.48, 0, 3.65, 1.05, 2.18, CHROME);
    appendBox(acc, 2.92, 0.92, -0.78, 0.1, 0.22, 0.38, HEADLIGHT);
    appendBox(acc, 2.92, 0.92, 0.78, 0.1, 0.22, 0.38, HEADLIGHT);
    appendBox(acc, -3.05, 0.92, -0.78, 0.1, 0.22, 0.38, TAILLIGHT);
    appendBox(acc, -3.05, 0.92, 0.78, 0.1, 0.22, 0.38, TAILLIGHT);
    for (const wx of [-1.95, 1.75]) {
      for (const wz of [-1.06, 1.06]) appendBox(acc, wx, 0.48, wz, 0.92, 0.96, 0.38, TIRE);
    }
  }
  return finalizeAcc(acc);
}

/** Precompute cumulative arc-length table for fast O(log N) road spline sampling. */
function compileRoadTrack(road) {
  const pts = road.samples.map((s) => {
    const w = map5kmToWorld(s.E, s.N);
    return { x: w.x, y: s.y + 0.24, z: w.z, E: s.E, N: s.N };
  });
  if (road.closed && pts.length > 1) pts.push({ ...pts[0] });
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  return {
    id: road.id,
    closed: !!road.closed,
    width: road.width,
    pts,
    cum,
    totalLen: cum[cum.length - 1] || 1,
  };
}

/** Sample world position, smooth lane offset (supports continuous U-turn arcs), yaw & road pitch. */
export function sampleTrafficPose(track, distM, dir = 1, turnPhase = null, out = {}) {
  let d = distM % track.totalLen;
  if (d < 0) d += track.totalLen;
  const cum = track.cum;
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid - 1;
  }
  const segLen = Math.max(1e-4, cum[lo + 1] - cum[lo]);
  const t = (d - cum[lo]) / segLen;
  const a = track.pts[lo], b = track.pts[lo + 1];
  const cx = a.x + (b.x - a.x) * t;
  const cy = a.y + (b.y - a.y) * t;
  const cz = a.z + (b.z - a.z) * t;

  const dx = (b.x - a.x) * dir;
  const dy = (b.y - a.y) * dir;
  const dz = (b.z - a.z) * dir;
  const horiz = Math.hypot(dx, dz) || 1;
  const tx = dx / horiz, tz = dz / horiz;
  // Right-hand lane vector (+t × +Y = (-tz, 0, tx))
  const laneOff = Math.min(2.35, Math.max(1.5, track.width * 0.24));
  const rx = -tz, rz = tx;

  if (turnPhase !== null) {
    // Continuous 180-degree semicircular turnaround arc across road width (zero lane teleport!)
    const ang = turnPhase * Math.PI;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const wx = cx + rx * (laneOff * cosA) + tx * (laneOff * sinA);
    const wz = cz + rz * (laneOff * cosA) + tz * (laneOff * sinA);
    // Tangent along semicircle: d/dA = -rx * sinA + tx * cosA
    const vx = tx * cosA - rx * sinA;
    const vz = tz * cosA - rz * sinA;
    out.x = wx;
    out.y = cy;
    out.z = wz;
    out.yaw = Math.atan2(-vz,vx);
    out.pitch = Math.atan2(dy,horiz)*cosA;
  } else {
    out.x = cx + rx*laneOff;
    out.y = cy;
    out.z = cz + rz*laneOff;
    out.yaw = Math.atan2(-tz,tx);
    out.pitch = Math.atan2(dy,horiz);
  }
  return out;
}

/**
 * Build Stage R — 5 km AI Road Traffic (3 InstancedMesh draw calls, 68 live vehicles across 20 roads).
 */
export function build5kmTraffic(mood, prepareModel) {
  const net = init5kmRoadNetwork();
  const trackById = new Map();
  for (const r of net.roads) trackById.set(r.id, compileRoadTrack(r));

  const group = new THREE.Group();
  group.name = 'Aurelia5km_Traffic';

  const buckets = { coupe: [], van: [], truck: [] };
  let globalIdx = 0;

  for (const route of TRAFFIC_5KM.routes) {
    const track = trackById.get(route.roadId);
    if (!track || track.totalLen < 60) continue;
    for (let i = 0; i < route.count; i++) {
      const kind = route.mix[i % route.mix.length] || 'coupe';
      const dir = i % 2 === 0 ? 1 : -1;
      const startFrac = (i + 0.35) / route.count;
      const colorKey = PAL_KEYS[(globalIdx * 5 + 3) % PAL_KEYS.length];
      buckets[kind].push({
        id: `tr_${route.roadId}_${i}`,
        track,
        dir,
        speed: route.speedMps * (0.9 + ((globalIdx * 7) % 5) * 0.05),
        startDist: startFrac * track.totalLen,
        colorHex: TRAFFIC_5KM.palette[colorKey],
      });
      globalIdx++;
    }
  }

  const meshes = {};
  const tmpColor = new THREE.Color();
  for (const [kind, list] of Object.entries(buckets)) {
    if (!list.length) continue;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 });
    if (mood)
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.skyMood = mood;
        shader.vertexShader =
          'varying vec3 trafficPaint;\n' +
          shader.vertexShader.replace(
            '#include <color_vertex>',
            '#include <color_vertex>\ntrafficPaint=color.rgb;',
          );
        shader.fragmentShader =
          'varying vec3 trafficPaint; uniform vec3 skyMood;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
        if(distance(trafficPaint,vec3(${HEADLIGHT}))<.01)
          totalEmissiveRadiance+=skyMood.x*vec3(2.,1.7,1.1);
        if(distance(trafficPaint,vec3(${TAILLIGHT}))<.01)
          totalEmissiveRadiance+=skyMood.x*vec3(1.,.025,.01);`,
          );
      };
    const inst = new THREE.InstancedMesh(buildVehicleGeometry(kind), mat, list.length);
    inst.name = `Traffic5km_${kind[0].toUpperCase()}${kind.slice(1)}s`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((v, idx) => {
      tmpColor.set(v.colorHex);
      inst.setColorAt(idx, tmpColor);
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    const pool=meshes[kind] = { inst, list, cars:[], active:0 };
    const type={coupe:'V02',van:'V01',truck:'V04'}[kind];
    const spec=VEHICLE_SPECS[type];
    pool.spec=spec;
    // Split wheels once on a private clone. Pooled cars share immutable
    // buffers and materials, independent of fleet deformation and repairs.
    loadGLB5km(spec.file).then(gltf=>{
      if (!gltf) return;
      const model=gltf.scene.clone(true);
      pool.gear=installWheels(model,type);
      model.traverse(o=>{if(o.isMesh) o.receiveShadow=o.castShadow=true;});
      // All detail clones share these materials. Start compiling before
      // the first close encounter so a new car cannot stall a driving frame.
      applyFinishes(model,'paint');
      prepareModel?.(model);
      pool.model=model;
    });
    group.add(inst);
  }

  const dummy = new THREE.Object3D();
  const livePoses = [];

  let lastTime = 0;
  // Advance by travelled arc length. Check the previous frame's poses so
  // vehicle order does not affect following distance or crossing priority.
  const snapshots = [], pools = Object.values(meshes);
  function update(elapsed, obstacles = null, eye = null) {
    const dt = Math.min(.2, Math.max(0, elapsed-lastTime));
    lastTime = elapsed;
    if (obstacles) for (let i=0;i<livePoses.length;i++)
      Object.assign(snapshots[i] ??= {},livePoses[i]);
    livePoses.length = 0;
    for (const pool of pools) {
      const {inst,list}=pool;
      pool.active=0;
      const {halfL,halfW}=pool.spec;
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        const previous = snapshots[livePoses.length];
        let speed = v.speed;
        if (obstacles && previous) {
          const fx = Math.cos(previous.yaw),
            fz = -Math.sin(previous.yaw);
          let limit = v.speed;
          for (let pass = 0; pass < 2; pass++) {
            const targets = pass ? snapshots : obstacles;
            for (const other of targets) {
              if (other === previous || other.visible === false) continue;
              const p = other.position || other;
              const dx = p.x - previous.x,
                dz = p.z - previous.z;
              if (Math.abs(p.y - previous.y) > 2.6 || Math.abs(dx) > 80 || Math.abs(dz) > 80) continue;
              const along = dx * fx + dz * fz;
              if (along <= 0 || Math.abs(dx * fz - dz * fx) > halfW + (other.halfW || 0.48) + 0.22) continue;
              const gap = Math.max(0, along - halfL - (other.halfL || 0.55) - 1.6);
              const lead = other.speed ? Math.max(0, other.speed * Math.cos(other.yaw - previous.yaw)) : 0;
              limit = Math.min(limit, Math.sqrt(12 * gap + lead * lead), gap / Math.max(0.001, dt));
            }
          }
          speed = THREE.MathUtils.clamp(
            limit,
            Math.max(0, previous.speed - 10 * dt),
            previous.speed + 3 * dt,
          );
          v.travel += speed * dt;
        } else v.travel = elapsed * speed;
        const pose = v.pose ??= {};
        if (v.track.closed) {
          const dist = v.startDist + v.travel * v.dir;
          sampleTrafficPose(v.track, dist, v.dir, null, pose);
        } else {
          // Smooth continuous loop with semicircular U-turn arcs at both endpoints (zero lane teleport!)
          const margin = 14;
          const usable = Math.max(12, v.track.totalLen - margin * 2);
          const laneOff = Math.min(2.35, Math.max(1.5, v.track.width * 0.24));
          const arcLen = Math.PI * laneOff;
          const cycle = usable * 2 + arcLen * 2;
          const raw = (((v.startDist + v.travel) % cycle) + cycle) % cycle;
          if (raw < usable) {
            sampleTrafficPose(v.track, margin + raw, 1, null, pose);
          } else if (raw < usable + arcLen) {
            sampleTrafficPose(v.track, margin + usable, 1, (raw - usable) / arcLen, pose);
          } else if (raw < usable * 2 + arcLen) {
            sampleTrafficPose(v.track, margin + usable - (raw - usable - arcLen), -1, null, pose);
          } else {
            sampleTrafficPose(v.track, margin, -1, (raw - usable * 2 - arcLen) / arcLen, pose);
          }
        }
        const near = eye && pool.model && Math.hypot(eye.x-pose.x,eye.z-pose.z)<(v.close?125:110);
        v.close=!!near;
        if (near) {
          const slot=pool.active++;
          if (!pool.cars[slot]) {
            const car=pool.model.clone(true);
            const wheels=car.children.filter(c=>c.name==='Wheel');
            group.add(car);
            pool.cars.push({car,wheels});
          }
          const {car,wheels}=pool.cars[slot];
          car.visible=true;
          pose.y=sample5kmRoadDeckHeight(2500+pose.x,2500-pose.z)??pose.y;
          car.position.set(pose.x,pose.y,pose.z);
          car.rotation.set(-pose.pitch,pose.yaw+Math.PI/2,0,'YXZ');
          const delta=pose.yaw-(previous?.yaw??pose.yaw);
          const steer=Math.atan2(pool.gear.wheelbase*Math.sin(delta),Math.max(.01,speed*dt));
          for(const wheel of wheels) {
            wheel.rotation.x=v.travel/pool.gear.radius;
            wheel.rotation.y=wheel.position.z>0?THREE.MathUtils.clamp(steer,-.55,.55):0;
          }
        }
        dummy.position.set(pose.x, pose.y, pose.z);
        // YXZ order: first yaw to road heading, then pitch to road grade around local Z (forward = +X)
        dummy.rotation.set(0, pose.yaw, pose.pitch, 'YXZ');
        dummy.scale.setScalar(near ? 0 : 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        pose.halfW = halfW;
        pose.halfL = halfL;
        pose.speed = speed;
        livePoses.push(pose);
      }
      for(let i=pool.active;i<pool.cars.length;i++) pool.cars[i].car.visible=false;
      inst.instanceMatrix.needsUpdate = true;
      inst.boundingSphere=null;
    }
  }

  update(0);

  return {
    group,
    update,
    getTrafficVehicles: () => livePoses,
    stats: () => ({
      totalVehicles: globalIdx,
      coupes: buckets.coupe.length,
      vans: buckets.van.length,
      trucks: buckets.truck.length,
      draws: Object.keys(meshes).length,
      detailedVehicles: Object.values(meshes).reduce((n,p)=>n+p.active,0),
    }),
  };
}
