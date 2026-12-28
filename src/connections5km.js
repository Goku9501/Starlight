// Stage T3: 5 km x 5 km Waterways (Mountain River, Oasis Circular Canal, Salt Pans, Plaza Pool),
// Elevated Teal Tram Line (viaduct, 4 stations, 2 animated trains), Landmark Bridge Arches/Trusses,
// and 3 Animated Mediterranean Ferry Routes + 4 Grounded Ferry Piers.
// All data loaded strictly from world/{rivers,tram,ferries,bridges}.json.

import * as THREE from 'three';
import {
  RIVERS_DATA,
  TRAM_DATA,
  FERRIES_DATA,
  BRIDGES_DATA,
  WORLD_5KM,
  map5kmToWorld,
} from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km } from './terrain5km.js';
import { init5kmRoadNetwork } from './roads5km.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

function makeAcc(withColors = false) {
  return { pos: [], norm: [], uv: [], idx: [], col: withColors ? [] : null };
}

function finalizeAcc(acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  if (acc.col) g.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return g;
}

function appendOrientedBox(acc, cx, cy, cz, dirX, dirZ, length, height, width, colorRgb = null) {
  const rx = -dirZ;
  const rz = dirX;
  const hl = length * 0.5;
  const hh = height * 0.5;
  const hw = width * 0.5;
  const corners = [
    [-hl, -hh, -hw],
    [hl, -hh, -hw],
    [hl, hh, -hw],
    [-hl, hh, -hw],
    [-hl, -hh, hw],
    [hl, -hh, hw],
    [hl, hh, hw],
    [-hl, hh, hw],
  ].map(([l, y, w]) => [cx + dirX * l + rx * w, cy + y, cz + dirZ * l + rz * w]);

  const faces = [
    [[4, 5, 6, 7], [rx, 0, rz]],
    [[1, 0, 3, 2], [-rx, 0, -rz]],
    [[3, 7, 6, 2], [0, 1, 0]],
    [[0, 1, 5, 4], [0, -1, 0]],
    [[5, 1, 2, 6], [dirX, 0, dirZ]],
    [[0, 4, 7, 3], [-dirX, 0, -dirZ]],
  ];
  for (const [f, nrm] of faces) {
    const base = acc.pos.length / 3;
    for (const ci of f) {
      acc.pos.push(corners[ci][0], corners[ci][1], corners[ci][2]);
      acc.norm.push(nrm[0], nrm[1], nrm[2]);
      acc.uv.push(0.5, 0.5);
      if (acc.col && colorRgb) acc.col.push(colorRgb[0], colorRgb[1], colorRgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

/** Append an upward-facing (+Y) ribbon along 3D points {x,y,z}. */
function appendUpwardRibbon(acc, pts, halfWidth, vScale = 1 / 25, colorRgb = null) {
  const n = pts.length;
  if (n < 2) return;
  const baseVert = acc.pos.length / 3;
  let dist = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    if (i > 0) dist += Math.hypot(p.x - prev.x, p.z - prev.z);
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    const rx = -tz;
    const rz = tx;
    const v = dist * vScale;

    acc.pos.push(
      p.x - rx * halfWidth, p.y, p.z - rz * halfWidth,
      p.x + rx * halfWidth, p.y, p.z + rz * halfWidth,
    );
    acc.norm.push(0, 1, 0, 0, 1, 0);
    acc.uv.push(0, v, 1, v);
    if (acc.col && colorRgb) acc.col.push(...colorRgb, ...colorRgb);

    if (i > 0) {
      const a0 = baseVert + (i - 1) * 2;
      const b0 = baseVert + i * 2;
      // +r x +t = +Y upward normal
      acc.idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
    }
  }
}

// ============================================================================
// 1. WATERWAYS (5 km Mountain River + Oasis Circular Canal + Plaza Pool + Salt Pans)
// ============================================================================
export function compile5kmWaterways() {
  const spec = RIVERS_DATA.planned5km;
  const rivers = spec.rivers.map((r) => {
    const curve = new THREE.CatmullRomCurve3(
      r.controls.map(([E, N, y]) => new THREE.Vector3(E, y, N)),
      false,
      'centripetal',
      0.5,
    );
    const pts = curve.getSpacedPoints(r.samples || 240).map((p) => {
      const w = map5kmToWorld(p.x, p.z);
      const rawBed = getRawTerrainHeight5km(w.x, w.z);
      // Keep water gently above carved river channel floor and blend smoothly below sea at the mouth
      const waterY = p.z < 1050 ? Math.min(0.4, p.y) : Math.max(rawBed + 1.5, p.y - 0.5);
      return { E: p.x, N: p.z, x: w.x, y: waterY, z: w.z, bedY: rawBed };
    });
    // Ensure monotonic gentle downstream flow (never flows uphill)
    for (let i = 1; i < pts.length; i++) {
      pts[i].y = Math.min(pts[i].y, pts[i - 1].y);
    }
    return { ...r, pts };
  });
  return { rivers, canals: spec.canals, pools: spec.pools, saltPans: spec.saltPans };
}

function build5kmWaterwaysMeshes() {
  const data = compile5kmWaterways();
  const group = new THREE.Group();
  group.name = 'Aurelia5kmWaterways';

  const waterAcc = makeAcc(false);
  const saltAcc = makeAcc(true);
  const bundAcc = makeAcc(false);

  // 1a. Mountain River ribbon
  for (const r of data.rivers) {
    appendUpwardRibbon(waterAcc, r.pts, r.widthM * 0.54, 1 / 28);
  }

  // 1b. Oasis Circular Canal ring (facing +Y)
  for (const c of data.canals) {
    const w = map5kmToWorld(c.E, c.N);
    const segs = 96;
    const base = waterAcc.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      // Inner and outer ring points; counter-clockwise in XZ -> +Y normal
      waterAcc.pos.push(
        w.x + cs * c.innerRadius, c.waterY, w.z - sn * c.innerRadius,
        w.x + cs * c.outerRadius, c.waterY, w.z - sn * c.outerRadius,
      );
      waterAcc.norm.push(0, 1, 0, 0, 1, 0);
      waterAcc.uv.push(0, i * 0.25, 1, i * 0.25);
      if (i > 0) {
        const a0 = base + (i - 1) * 2;
        const b0 = base + i * 2;
        waterAcc.idx.push(a0, a0 + 1, b0, a0 + 1, b0 + 1, b0);
      }
    }
  }

  // 1c. Downtown Plaza circular reflection pool (seated cleanly on actual plaza ground + stone rim)
  for (const p of data.pools) {
    const w = map5kmToWorld(p.E, p.N);
    const poolY = Math.max(p.waterY, getTerrainHeight5km(w.x, w.z) + 0.28);
    const segs = 40;
    const base = waterAcc.pos.length / 3;
    waterAcc.pos.push(w.x, poolY, w.z);
    waterAcc.norm.push(0, 1, 0);
    waterAcc.uv.push(0.5, 0.5);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      waterAcc.pos.push(w.x + Math.cos(a) * p.radius, poolY, w.z - Math.sin(a) * p.radius);
      waterAcc.norm.push(0, 1, 0);
      waterAcc.uv.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
      if (i > 0) {
        waterAcc.idx.push(base, base + i, base + i + 1);
      }
      if (i > 0) {
        const prevA = ((i - 1) / segs) * Math.PI * 2;
        const midA = (a + prevA) * 0.5;
        const rimR = p.radius + 1.4;
        const segL = (2 * Math.PI * rimR) / segs + 0.4;
        appendOrientedBox(
          bundAcc,
          w.x + Math.cos(midA) * rimR,
          poolY + 0.12,
          w.z - Math.sin(midA) * rimR,
          -Math.sin(midA),
          -Math.cos(midA),
          segL,
          0.95,
          2.6,
        );
      }
    }
  }

  // 1d. Geometric Salt Flat evaporation pans + low crisp white salt bunds
  const saltTints = {
    rose: new THREE.Color('#dfa0a8').toArray(),
    aqua: new THREE.Color('#8cd3d6').toArray(),
    white: new THREE.Color('#ece5db').toArray(),
  };
  for (const pan of data.saltPans) {
    const w = map5kmToWorld(pan.E, pan.N);
    const groundY = getTerrainHeight5km(w.x, w.z);
    const py = Math.max(4.45, groundY + 0.18);
    const cs = Math.cos(pan.rot || 0);
    const sn = Math.sin(pan.rot || 0);
    const hw = pan.w * 0.5;
    const hd = pan.d * 0.5;
    const rgb = saltTints[pan.tint] || saltTints.aqua;

    // 4 corners in CCW order from above (+Y normal)
    const local = [
      [-hw, hd],
      [hw, hd],
      [hw, -hd],
      [-hw, -hd],
    ];
    const base = saltAcc.pos.length / 3;
    for (const [lx, lz] of local) {
      const rx = lx * cs - lz * sn;
      const rz = lx * sn + lz * cs;
      saltAcc.pos.push(w.x + rx, py, w.z + rz);
      saltAcc.norm.push(0, 1, 0);
      saltAcc.uv.push(lx > 0 ? 1 : 0, lz > 0 ? 1 : 0);
      saltAcc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    saltAcc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);

    // 4 low crisp salt-crust bund walls around the pan perimeter
    const dirX = cs;
    const dirZ = sn;
    const perpX = -sn;
    const perpZ = cs;
    appendOrientedBox(bundAcc, w.x + perpX * hd, py + 0.18, w.z + perpZ * hd, dirX, dirZ, pan.w + 4, 0.7, 3.6);
    appendOrientedBox(bundAcc, w.x - perpX * hd, py + 0.18, w.z - perpZ * hd, dirX, dirZ, pan.w + 4, 0.7, 3.6);
    appendOrientedBox(bundAcc, w.x + dirX * hw, py + 0.18, w.z + dirZ * hw, perpX, perpZ, pan.d + 4, 0.7, 3.6);
    appendOrientedBox(bundAcc, w.x - dirX * hw, py + 0.18, w.z - dirZ * hw, perpX, perpZ, pan.d + 4, 0.7, 3.6);
  }

  // Animated flowing turquoise water material
  const waterTime = { value: 0 };
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#22adb8',
    roughness: 0.16,
    metalness: 0.14,
    transparent: true,
    opacity: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  waterMat.customProgramCacheKey = () => 'aurelia-5km-river-water';
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRiverUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRiverUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uWaterTime;\nvarying vec2 vRiverUv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float shimmer = sin(vRiverUv.y * 22.0 - uWaterTime * 2.8) * 0.5 + 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18 + vec3(0.03, 0.07, 0.07), shimmer * 0.22);`,
      );
  };

  const waterMesh = new THREE.Mesh(finalizeAcc(waterAcc), waterMat);
  waterMesh.name = 'Water5km_RiverAndCanal';
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  const saltMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.22,
    metalness: 0.12,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  const saltMesh = new THREE.Mesh(finalizeAcc(saltAcc), saltMat);
  saltMesh.name = 'Water5km_SaltPans';
  saltMesh.receiveShadow = true;
  group.add(saltMesh);

  const bundMat = new THREE.MeshStandardMaterial({
    color: '#ebe4d6',
    roughness: 0.9,
    metalness: 0.02,
  });
  const bundMesh = new THREE.Mesh(finalizeAcc(bundAcc), bundMat);
  bundMesh.name = 'Water5km_SaltBunds';
  bundMesh.receiveShadow = true;
  group.add(bundMesh);

  return { group, waterTime, data };
}

// ============================================================================
// 2. ELEVATED TEAL TRAM LINE (3.4 km viaduct + 4 stations + 2 animated trains)
// ============================================================================
let cachedTram = null;

export function compile5kmTramLine() {
  if (cachedTram) return cachedTram;
  const spec = TRAM_DATA.planned5km;
  const ctrl = spec.corridor.map(([E, N]) => new THREE.Vector3(E, 0, N));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal', 0.5);
  const approxLen = curve.getLength();
  const count = Math.max(80, Math.round(approxLen / 10));
  const rawPts = curve.getSpacedPoints(count);

  const clearance = spec.deckClearanceM || 8.5;
  const maxGrade = (spec.maxGradePct || 6.5) / 100;
  const samples = rawPts.map((p) => {
    const w = map5kmToWorld(p.x, p.z);
    const groundY = getTerrainHeight5km(w.x, w.z);
    const minY = Math.max(24, groundY + clearance);
    return { E: p.x, N: p.z, x: w.x, z: w.z, groundY, minY, y: minY };
  });

  // Compute cumulative arc length & smooth viaduct profile strictly >= minY and <= maxGrade
  const segLen = new Float32Array(samples.length);
  const cumLen = new Float32Array(samples.length);
  for (let i = 1; i < samples.length; i++) {
    const d = Math.hypot(samples[i].E - samples[i - 1].E, samples[i].N - samples[i - 1].N);
    segLen[i - 1] = Math.max(0.5, d);
    cumLen[i] = cumLen[i - 1] + segLen[i - 1];
  }

  const ys = samples.map((s) => s.minY);
  const tmp = ys.slice();
  for (let iter = 0; iter < 80; iter++) {
    if (iter < 30) {
      for (let i = 1; i < ys.length - 1; i++) {
        tmp[i] = Math.max(samples[i].minY, ys[i - 1] * 0.28 + ys[i] * 0.44 + ys[i + 1] * 0.28);
      }
      for (let i = 1; i < ys.length - 1; i++) ys[i] = tmp[i];
    }
    // Forward & backward slope limiting (always lifting the lower side so clearance >= minY holds!)
    for (let i = 0; i < ys.length - 1; i++) {
      const maxDy = segLen[i] * maxGrade;
      if (ys[i + 1] < ys[i] - maxDy) ys[i + 1] = ys[i] - maxDy;
    }
    for (let i = ys.length - 2; i >= 0; i--) {
      const maxDy = segLen[i] * maxGrade;
      if (ys[i] < ys[i + 1] - maxDy) ys[i] = ys[i + 1] - maxDy;
    }
  }

  let maxObservedGrade = 0;
  for (let i = 0; i < samples.length; i++) {
    samples[i].y = ys[i];
    if (i > 0) {
      const g = Math.abs(samples[i].y - samples[i - 1].y) / segLen[i - 1];
      if (g > maxObservedGrade) maxObservedGrade = g;
    }
  }

  // Locate each named station on the compiled spline
  const stations = spec.stations.map((st) => {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < samples.length; i++) {
      const d = Math.hypot(samples[i].E - st.E, samples[i].N - st.N);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const s = samples[bestIdx];
    const prev = samples[Math.max(0, bestIdx - 1)];
    const next = samples[Math.min(samples.length - 1, bestIdx + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      ...st,
      sampleIdx: bestIdx,
      sDist: cumLen[bestIdx],
      x: s.x,
      y: s.y,
      z: s.z,
      groundY: s.groundY,
      dirX: dx / len,
      dirZ: dz / len,
    };
  });

  cachedTram = {
    spec,
    samples,
    cumLen,
    totalLengthM: cumLen[samples.length - 1],
    maxObservedGrade,
    stations,
  };
  return cachedTram;
}

function buildArticulatedTramMesh() {
  const acc = makeAcc(true);
  const teal = new THREE.Color('#138e96').toArray();
  const cream = new THREE.Color('#f0e8d6').toArray();
  const glass = new THREE.Color('#274759').toArray();
  const dark = new THREE.Color('#343a40').toArray();

  // 3 articulated tram cars along local +Z (total length ~28 m)
  for (const zOff of [-9.2, 0, 9.2]) {
    // Bogie undercarriage
    appendOrientedBox(acc, 0, 0.55, zOff, 0, 1, 7.2, 0.7, 2.3, dark);
    // Lower teal skirt body
    appendOrientedBox(acc, 0, 1.5, zOff, 0, 1, 8.2, 1.3, 2.9, teal);
    // Panoramic window band
    appendOrientedBox(acc, 0, 2.6, zOff, 0, 1, 7.9, 1.0, 2.82, glass);
    // Sunlit cream roof + HVAC pod
    appendOrientedBox(acc, 0, 3.25, zOff, 0, 1, 8.1, 0.35, 2.92, cream);
    appendOrientedBox(acc, 0, 3.55, zOff, 0, 1, 3.4, 0.3, 1.6, teal);
  }
  // Articulation bellows between cars
  appendOrientedBox(acc, 0, 2.0, -4.6, 0, 1, 1.2, 2.4, 2.4, dark);
  appendOrientedBox(acc, 0, 2.0, 4.6, 0, 1, 1.2, 2.4, 2.4, dark);

  const mesh = new THREE.Mesh(
    finalizeAcc(acc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.25 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function sampleTramAt(tram, dist, outPos, outDir) {
  const { samples, cumLen, totalLengthM } = tram;
  const d = clamp(dist, 0, totalLengthM);
  let lo = 0;
  let hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumLen[mid] < d) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = cumLen[hi] - cumLen[lo] || 1;
  const t = (d - cumLen[lo]) / span;
  outPos.set(mix(a.x, b.x, t), mix(a.y, b.y, t), mix(a.z, b.z, t));
  outDir.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
}

function build5kmTramSystem() {
  const tram = compile5kmTramLine();
  const group = new THREE.Group();
  group.name = 'Aurelia5kmTealTram';

  const concreteAcc = makeAcc(false);
  const tealAcc = makeAcc(false);

  const spacing = tram.spec.pillarSpacingM || 38;
  let pillarDist = 0;

  for (let i = 1; i < tram.samples.length; i++) {
    const a = tram.samples[i - 1];
    const b = tram.samples[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const dirX = dx / len;
    const dirZ = dz / len;
    const rx = -dirZ;
    const rz = dirX;
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const mz = (a.z + b.z) * 0.5;

    // Concrete elevated deck girder
    appendOrientedBox(concreteAcc, mx, my - 0.55, mz, dirX, dirZ, len + 0.35, 1.1, 4.8);
    // Iconic teal painted side guideway rails
    appendOrientedBox(tealAcc, mx - rx * 2.55, my + 0.35, mz - rz * 2.55, dirX, dirZ, len + 0.35, 0.95, 0.45);
    appendOrientedBox(tealAcc, mx + rx * 2.55, my + 0.35, mz + rz * 2.55, dirX, dirZ, len + 0.35, 0.95, 0.45);

    // Grounded concrete T-piers extending firmly below graded terrain
    pillarDist += len;
    if (i === 1 || i === tram.samples.length - 1 || pillarDist >= spacing) {
      pillarDist = 0;
      const footY = Math.min(a.groundY, b.groundY) - 3.0;
      const pierH = Math.max(3, my - 1.0 - footY);
      appendOrientedBox(concreteAcc, mx, footY + pierH * 0.5, mz, dirX, dirZ, 2.4, pierH, 2.2);
      // T-head cap under viaduct
      appendOrientedBox(concreteAcc, mx, my - 1.35, mz, dirX, dirZ, 2.8, 0.8, 5.4);
    }
  }

  // 4 Architectural Elevated Tram Stations
  for (const st of tram.stations) {
    const rx = -st.dirZ;
    const rz = st.dirX;
    // Wide concrete platform deck + grounded support stair/elevator core
    appendOrientedBox(concreteAcc, st.x, st.y - 0.35, st.z, st.dirX, st.dirZ, 44, 1.2, 13.5);
    const footY = st.groundY - 3.0;
    const coreH = Math.max(3, st.y - 0.8 - footY);
    appendOrientedBox(concreteAcc, st.x + rx * 4.5, footY + coreH * 0.5, st.z + rz * 4.5, st.dirX, st.dirZ, 10, coreH, 4.2);
    appendOrientedBox(concreteAcc, st.x - rx * 4.5, footY + coreH * 0.5, st.z - rz * 4.5, st.dirX, st.dirZ, 10, coreH, 4.2);

    // Signature teal curved station canopy roof + side columns
    appendOrientedBox(tealAcc, st.x, st.y + 5.6, st.z, st.dirX, st.dirZ, 40, 0.7, 14.2);
    for (const along of [-16, 0, 16]) {
      for (const side of [-6.0, 6.0]) {
        const px = st.x + st.dirX * along + rx * side;
        const pz = st.z + st.dirZ * along + rz * side;
        appendOrientedBox(tealAcc, px, st.y + 2.8, pz, st.dirX, st.dirZ, 0.7, 5.4, 0.7);
      }
    }
  }

  const viaductMesh = new THREE.Mesh(
    finalizeAcc(concreteAcc),
    new THREE.MeshStandardMaterial({ color: '#d5cbb9', roughness: 0.84, metalness: 0.04 }),
  );
  viaductMesh.name = 'Tram5km_ConcreteViaduct';
  viaductMesh.castShadow = true;
  viaductMesh.receiveShadow = true;
  group.add(viaductMesh);

  const tealMesh = new THREE.Mesh(
    finalizeAcc(tealAcc),
    new THREE.MeshStandardMaterial({ color: '#15939c', roughness: 0.42, metalness: 0.32 }),
  );
  tealMesh.name = 'Tram5km_TealGuideway';
  tealMesh.castShadow = true;
  tealMesh.receiveShadow = true;
  group.add(tealMesh);

  // 2 Live Animated Teal Tram Trains shuttling along the full 3.4 km viaduct
  const trains = [];
  const trainCount = tram.spec.trainCount || 2;
  const speed = tram.spec.speedMps || 24;
  for (let i = 0; i < trainCount; i++) {
    const mesh = buildArticulatedTramMesh();
    mesh.name = `Tram5km_Train_${i}`;
    group.add(mesh);
    trains.push({ mesh, phaseOffset: i / trainCount });
  }

  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const margin = 22;
  const usable = Math.max(100, tram.totalLengthM - margin * 2);

  function update(elapsed) {
    const period = (usable * 2) / speed;
    for (const tr of trains) {
      const cycle = ((elapsed / period + tr.phaseOffset) % 1 + 1) % 1;
      const u = cycle < 0.5 ? cycle * 2 : (1 - cycle) * 2;
      // Smooth sine-eased acceleration at terminals
      const eased = 0.5 - 0.5 * Math.cos(u * Math.PI);
      const dist = margin + eased * usable;
      sampleTramAt(tram, dist, tmpPos, tmpDir);
      tr.mesh.position.set(tmpPos.x, tmpPos.y + 0.1, tmpPos.z);
      const yaw = Math.atan2(tmpDir.x, tmpDir.z);
      const pitch = -Math.asin(clamp(tmpDir.y, -0.5, 0.5));
      tr.mesh.rotation.set(pitch, yaw, 0, 'YXZ');
    }
  }
  update(0);

  return { group, tram, trains, update };
}

// ============================================================================
// 3. LANDMARK BRIDGE ARCHES & TRUSS SUPERSTRUCTURES (1 batched draw)
// ============================================================================
function build5kmBridgeSuperstructures() {
  const { roads } = init5kmRoadNetwork();
  const acc = makeAcc(true);
  const tealSteel = new THREE.Color('#2c7a82').toArray();
  const warmStone = new THREE.Color('#d2c2a8').toArray();
  const paleCable = new THREE.Color('#e3dac8').toArray();

  const builtBridges = [];
  for (const br of BRIDGES_DATA.planned5km.bridges) {
    const road = roads.find((r) => r.id === br.roadId);
    if (!road) continue;

    // Locate road samples between `from` and `to`
    const nearestIdx = ([E, N]) => {
      let bi = 0;
      let bd = Infinity;
      for (let i = 0; i < road.samples.length; i++) {
        const d = Math.hypot(road.samples[i].E - E, road.samples[i].N - N);
        if (d < bd) {
          bd = d;
          bi = i;
        }
      }
      return bi;
    };
    let i0 = nearestIdx(br.from);
    let i1 = nearestIdx(br.to);
    if (i0 > i1) [i0, i1] = [i1, i0];
    const spanPts = road.samples.slice(i0, i1 + 1).map((s) => {
      const w = map5kmToWorld(s.E, s.N);
      return { x: w.x, y: s.y + 0.24, z: w.z };
    });
    if (spanPts.length < 3) continue;

    const hw = road.width * 0.5 + 0.55;
    const totalSegs = spanPts.length - 1;
    const spanLen = spanPts.reduce(
      (accLen, p, idx) => (idx ? accLen + Math.hypot(p.x - spanPts[idx - 1].x, p.z - spanPts[idx - 1].z) : 0),
      0,
    );

    if (br.style === 'truss') {
      // Rhythmic overhead steel truss portals along the iconic Lighthouse Bridge
      const trussH = 7.5;
      for (let i = 1; i < spanPts.length; i++) {
        const a = spanPts[i - 1];
        const b = spanPts[i];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const dirX = dx / len;
        const dirZ = dz / len;
        const rx = -dirZ;
        const rz = dirX;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const mz = (a.z + b.z) * 0.5;

        // Top truss chords
        appendOrientedBox(acc, mx - rx * hw, my + trussH, mz - rz * hw, dirX, dirZ, len + 0.3, 0.55, 0.55, tealSteel);
        appendOrientedBox(acc, mx + rx * hw, my + trussH, mz + rz * hw, dirX, dirZ, len + 0.3, 0.55, 0.55, tealSteel);
        // Periodic vertical portal frames & overhead tie beams
        if (i % 3 === 0 || i === 1 || i === spanPts.length - 1) {
          appendOrientedBox(acc, a.x - rx * hw, a.y + trussH * 0.5, a.z - rz * hw, dirX, dirZ, 0.55, trussH, 0.55, tealSteel);
          appendOrientedBox(acc, a.x + rx * hw, a.y + trussH * 0.5, a.z + rz * hw, dirX, dirZ, 0.55, trussH, 0.55, tealSteel);
          appendOrientedBox(acc, a.x, a.y + trussH, a.z, dirX, dirZ, 0.5, 0.5, hw * 2 + 0.5, paleCable);
        }
      }
    } else if (br.style === 'arch') {
      // Graceful twin parabolic arch ribs + vertical suspender hangers
      const archPeak = Math.min(22, Math.max(9, spanLen * 0.14));
      for (let i = 1; i < spanPts.length; i++) {
        const t0 = (i - 1) / totalSegs;
        const t1 = i / totalSegs;
        const h0 = Math.sin(t0 * Math.PI) * archPeak;
        const h1 = Math.sin(t1 * Math.PI) * archPeak;
        const a = spanPts[i - 1];
        const b = spanPts[i];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1;
        const dirX = dx / len;
        const dirZ = dz / len;
        const rx = -dirZ;
        const rz = dirX;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5 + (h0 + h1) * 0.5;
        const mz = (a.z + b.z) * 0.5;

        appendOrientedBox(acc, mx - rx * hw, my, mz - rz * hw, dirX, dirZ, len + 0.8, 1.0, 0.85, warmStone);
        appendOrientedBox(acc, mx + rx * hw, my, mz + rz * hw, dirX, dirZ, len + 0.8, 1.0, 0.85, warmStone);
        if (i % 2 === 0 && h0 > 1.8) {
          appendOrientedBox(acc, a.x - rx * hw, a.y + h0 * 0.5, a.z - rz * hw, dirX, dirZ, 0.35, h0, 0.35, paleCable);
          appendOrientedBox(acc, a.x + rx * hw, a.y + h0 * 0.5, a.z + rz * hw, dirX, dirZ, 0.35, h0, 0.35, paleCable);
          if (h0 > archPeak * 0.65) {
            appendOrientedBox(acc, a.x, a.y + h0, a.z, dirX, dirZ, 0.45, 0.45, hw * 2, paleCable);
          }
        }
      }
    } else {
      // Stone balustrade pillars on coastal causeways & olive valley stone bridges
      for (let i = 0; i < spanPts.length; i += 3) {
        const p = spanPts[i];
        const next = spanPts[Math.min(spanPts.length - 1, i + 1)];
        const prev = spanPts[Math.max(0, i - 1)];
        const dx = next.x - prev.x;
        const dz = next.z - prev.z;
        const len = Math.hypot(dx, dz) || 1;
        const rx = -dz / len;
        const rz = dx / len;
        appendOrientedBox(acc, p.x - rx * hw, p.y + 1.1, p.z - rz * hw, dx / len, dz / len, 0.9, 2.2, 0.9, warmStone);
        appendOrientedBox(acc, p.x + rx * hw, p.y + 1.1, p.z + rz * hw, dx / len, dz / len, 0.9, 2.2, 0.9, warmStone);
      }
    }
    builtBridges.push({ ...br, spanLengthM: +spanLen.toFixed(1) });
  }

  const mesh = new THREE.Mesh(
    finalizeAcc(acc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.22 }),
  );
  mesh.name = 'Bridges5km_Superstructures';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, builtBridges };
}

// ============================================================================
// 4. 5 KM FERRY PIERS & 3 ANIMATED MEDITERRANEAN FERRIES
// ============================================================================
function buildFerryBoatMesh() {
  const acc = makeAcc(true);
  const hull = new THREE.Color('#f4f1e8').toArray();
  const navy = new THREE.Color('#1d4b6e').toArray();
  const deck = new THREE.Color('#c29969').toArray();
  const teal = new THREE.Color('#18999e').toArray();
  const glass = new THREE.Color('#254659').toArray();

  // Sleek 22 m coastal passenger ferry facing +Z
  appendOrientedBox(acc, 0, 0.65, 0, 0, 1, 20.0, 1.5, 6.2, navy);
  appendOrientedBox(acc, 0, 1.6, 0.5, 0, 1, 21.5, 0.7, 6.6, hull);
  // Pointed bow prow
  appendOrientedBox(acc, 0, 1.15, 11.4, 0, 1, 3.2, 1.5, 3.8, hull);
  // Warm teak main deck
  appendOrientedBox(acc, 0, 2.0, 0, 0, 1, 19.0, 0.2, 6.0, deck);
  // Passenger saloon + teal livery stripe + panoramic windows
  appendOrientedBox(acc, 0, 3.1, -1.5, 0, 1, 12.5, 2.0, 5.2, hull);
  appendOrientedBox(acc, 0, 3.3, -1.5, 0, 1, 12.6, 0.45, 5.3, teal);
  appendOrientedBox(acc, 0, 3.8, -1.5, 0, 1, 11.8, 0.75, 5.28, glass);
  // Upper wheelhouse bridge + funnel
  appendOrientedBox(acc, 0, 4.9, 1.8, 0, 1, 4.6, 1.5, 4.2, hull);
  appendOrientedBox(acc, 0, 5.1, 2.3, 0, 1, 3.8, 0.7, 4.3, glass);
  appendOrientedBox(acc, 0, 5.4, -3.5, 0, 1, 1.8, 2.2, 1.4, teal);

  const mesh = new THREE.Mesh(
    finalizeAcc(acc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.14 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function build5kmFerrySystem() {
  const spec = FERRIES_DATA.planned5km;
  const group = new THREE.Group();
  group.name = 'Aurelia5kmFerries';

  // 4a. Grounded Timber Ferry Landing Piers (1 batched draw)
  const pierAcc = makeAcc(true);
  const timber = new THREE.Color('#a67c52').toArray();
  const darkPile = new THREE.Color('#5a432e').toArray();
  const canopy = new THREE.Color('#1a8d94').toArray();
  const stone = new THREE.Color('#d2c5b0').toArray();

  for (const land of spec.landings || []) {
    const w = map5kmToWorld(land.E, land.N);
    const seabedY = Math.min(-1.5, getRawTerrainHeight5km(w.x, w.z));
    const deckY = 2.2;
    const dirX = Math.sin(land.yaw || 0);
    const dirZ = Math.cos(land.yaw || 0);
    const rx = -dirZ;
    const rz = dirX;

    // Timber pier platform (36 m x 11 m)
    appendOrientedBox(pierAcc, w.x, deckY, w.z, dirX, dirZ, 36, 0.7, 11, timber);
    // Grounded timber pilings reaching firmly into seabed
    const pileH = Math.max(3, deckY - (seabedY - 2.5));
    const pileCy = seabedY - 2.5 + pileH * 0.5;
    for (const along of [-15, -5, 5, 15]) {
      for (const side of [-4.6, 4.6]) {
        const px = w.x + dirX * along + rx * side;
        const pz = w.z + dirZ * along + rz * side;
        appendOrientedBox(pierAcc, px, pileCy, pz, dirX, dirZ, 0.85, pileH, 0.85, darkPile);
      }
    }
    // Passenger waiting shelter + bollard posts
    appendOrientedBox(pierAcc, w.x - dirX * 10, deckY + 2.4, w.z - dirZ * 10, dirX, dirZ, 10, 4.2, 6.2, stone);
    appendOrientedBox(pierAcc, w.x - dirX * 10, deckY + 4.7, w.z - dirZ * 10, dirX, dirZ, 11.4, 0.55, 7.4, canopy);
  }

  const pierMesh = new THREE.Mesh(
    finalizeAcc(pierAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 }),
  );
  pierMesh.name = 'Ferries5km_Piers';
  pierMesh.castShadow = true;
  pierMesh.receiveShadow = true;
  group.add(pierMesh);

  // 4b. 3 Animated Coastal Ferries along the 3 verified ferry spline routes
  const speed = spec.speedMps || 18;
  const boats = spec.routes.map((route, idx) => {
    const pts = route.waypoints.map(([E, N]) => {
      const w = map5kmToWorld(E, N);
      return new THREE.Vector3(w.x, 0, w.z);
    });
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    const totalLengthM = curve.getLength();
    const mesh = buildFerryBoatMesh();
    mesh.name = `Ferries5km_Boat_${idx}`;
    group.add(mesh);
    return { id: route.id, name: route.name, curve, totalLengthM, mesh, phase: idx * 0.31 };
  });

  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();

  function update(elapsed) {
    for (const b of boats) {
      const period = (b.totalLengthM * 2) / speed;
      const cycle = ((elapsed / period + b.phase) % 1 + 1) % 1;
      const forward = cycle < 0.5;
      const u = forward ? cycle * 2 : (1 - cycle) * 2;
      const eased = 0.5 - 0.5 * Math.cos(u * Math.PI);
      b.curve.getPointAt(clamp(eased, 0.01, 0.99), tmpPos);
      b.curve.getTangentAt(clamp(eased, 0.01, 0.99), tmpTan);
      if (!forward) tmpTan.negate();

      const bob = Math.sin(elapsed * 2.1 + b.phase * 9) * 0.14;
      const pitch = Math.sin(elapsed * 1.7 + b.phase * 6) * 0.025;
      const roll = Math.cos(elapsed * 1.3 + b.phase * 5) * 0.03;
      b.mesh.position.set(tmpPos.x, bob, tmpPos.z);
      b.mesh.rotation.set(pitch, Math.atan2(tmpTan.x, tmpTan.z), roll, 'YXZ');
    }
  }
  update(0);

  return { group, boats, update };
}

// ============================================================================
// 5. COMBINED STAGE T3 BUILDER & 2D MAP CARTOGRAPHY OVERLAY
// ============================================================================
export function build5kmConnections() {
  const root = new THREE.Group();
  root.name = 'Aurelia5kmConnections';

  const waterways = build5kmWaterwaysMeshes();
  const tram = build5kmTramSystem();
  const bridges = build5kmBridgeSuperstructures();
  const ferries = build5kmFerrySystem();

  root.add(waterways.group);
  root.add(tram.group);
  root.add(bridges.mesh);
  root.add(ferries.group);

  function update(elapsed) {
    waterways.waterTime.value = elapsed;
    tram.update(elapsed);
    ferries.update(elapsed);
  }

  return {
    group: root,
    waterways,
    tram,
    bridges,
    ferries,
    update,
    stats: () => ({
      riverCount: waterways.data.rivers.length,
      canalCount: waterways.data.canals.length,
      saltPanCount: waterways.data.saltPans.length,
      tramLengthKm: +(tram.tram.totalLengthM / 1000).toFixed(2),
      tramMaxGradePct: +(tram.tram.maxObservedGrade * 100).toFixed(2),
      tramStations: tram.tram.stations.length,
      bridgeCount: bridges.builtBridges.length,
      ferryRoutes: ferries.boats.length,
    }),
  };
}

/** Paint 5 km river, Oasis canal, salt pans, Teal Tram line & dashed ferry routes onto the 2D map. */
export function draw5kmConnectionsOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  const water = compile5kmWaterways();
  const tram = compile5kmTramLine();

  ctx.save();
  // 1. Mountain River
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const r of water.rivers) {
    ctx.beginPath();
    r.pts.forEach((p, i) => (i ? ctx.lineTo(toU(p.E), toV(p.N)) : ctx.moveTo(toU(p.E), toV(p.N))));
    ctx.strokeStyle = '#28b3bc';
    ctx.lineWidth = Math.max(3.5, (r.widthM / WORLD_5KM) * sizePx);
    ctx.stroke();
  }
  // 2. Oasis Circular Canal
  for (const c of water.canals) {
    ctx.beginPath();
    ctx.arc(toU(c.E), toV(c.N), ((c.innerRadius + c.outerRadius) * 0.5 / WORLD_5KM) * sizePx, 0, Math.PI * 2);
    ctx.strokeStyle = '#26b6be';
    ctx.lineWidth = Math.max(2.4, ((c.outerRadius - c.innerRadius) / WORLD_5KM) * sizePx);
    ctx.stroke();
  }
  // 3. Dashed Ferry Routes
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#9bf5ff';
  ctx.lineWidth = 1.6;
  for (const route of FERRIES_DATA.planned5km.routes) {
    ctx.beginPath();
    route.waypoints.forEach(([E, N], i) => (i ? ctx.lineTo(toU(E), toV(N)) : ctx.moveTo(toU(E), toV(N))));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 4. Elevated Teal Tram Line & station diamonds
  ctx.beginPath();
  tram.samples.forEach((s, i) => (i ? ctx.lineTo(toU(s.E), toV(s.N)) : ctx.moveTo(toU(s.E), toV(s.N))));
  ctx.strokeStyle = '#0d4e54';
  ctx.lineWidth = 4.2;
  ctx.stroke();
  ctx.strokeStyle = '#2ce3e8';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.fillStyle = '#2ce3e8';
  ctx.strokeStyle = '#0b3940';
  ctx.lineWidth = 1.2;
  for (const st of tram.stations) {
    const u = toU(st.E);
    const v = toV(st.N);
    ctx.beginPath();
    ctx.moveTo(u, v - 4);
    ctx.lineTo(u + 4, v);
    ctx.lineTo(u, v + 4);
    ctx.lineTo(u - 4, v);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
