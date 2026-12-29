// Stage D11: District 11 — Solar Basin Energy Park (1.3 km E, 3.8 km N).
// Data-driven from world/districts/D11_solar_basin.json with:
//  - 66 m Aurelia Helios Concentrated Solar Power (CSP) Receiver Tower + blazing thermal receiver & additive solar halo
//  - ~90 Concentric Sun-Tracking Heliostat Mirrors arranged in 4 amphitheater rings around the tower
//  - ~72 Deep-Cobalt Photovoltaic (PV) Solar Array Tables across 3 sunlit upland fields
//  - Solar Control Center, High-Voltage Grid Substation, 4 Megapack Battery Containers & 7 Lattice Transmission Pylons + cables
//  - 44 Instanced Golden Upland Desert Plants (Junipers, Agaves, Golden Broom)
//  - 14 Live Patrolling Solar Engineers, Mirror Techs & Grid Operators
//  - 1-Draw Distant Silhouette Proxy (>1950 m) + Web Audio Grid Transformer Hum & Upland Breeze Soundscape

import * as THREE from 'three';
import D11_SOLAR from '../world/districts/D11_solar_basin.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D11_SOLAR };

const PAL = {};
for (const [k, hex] of Object.entries(D11_SOLAR.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const JUNIPER_GREEN = new THREE.Color('#4a693f').toArray();
const AGAVE_GREEN = new THREE.Color('#4c7c63').toArray();
const BROOM_GOLD = new THREE.Color('#c8a740').toArray();
const TRUNK = new THREE.Color('#6b5037').toArray();

const CX = D11_SOLAR.centerEN[0];
const CY = D11_SOLAR.centerEN[1];
const TW_E = D11_SOLAR.receiverTower.E;
const TW_N = D11_SOLAR.receiverTower.N;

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

function appendBox(acc, cx, cy, cz, dirX, dirZ, length, height, width, rgb) {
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
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function appendBeam(acc, x0, y0, z0, x1, y1, z1, width, height, rgb) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(uy) > 0.96) { upX = 1; upY = 0; }
  let rx = uy * upZ - uz * upY, ry = uz * upX - ux * upZ, rz = ux * upY - uy * upX;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;
  const vx = ry * uz - rz * uy, vy = rz * ux - rx * uz, vz = rx * uy - ry * ux;
  const hw = width * 0.5, hh = height * 0.5;
  const ring0 = [
    [x0 - rx * hw - vx * hh, y0 - ry * hw - vy * hh, z0 - rz * hw - vz * hh],
    [x0 + rx * hw - vx * hh, y0 + ry * hw - vy * hh, z0 + rz * hw - vz * hh],
    [x0 + rx * hw + vx * hh, y0 + ry * hw + vy * hh, z0 + rz * hw + vz * hh],
    [x0 - rx * hw + vx * hh, y0 - ry * hw + vy * hh, z0 - rz * hw + vz * hh],
  ];
  const ring1 = [
    [x1 - rx * hw - vx * hh, y1 - ry * hw - vy * hh, z1 - rz * hw - vz * hh],
    [x1 + rx * hw - vx * hh, y1 + ry * hw - vy * hh, z1 + rz * hw - vz * hh],
    [x1 + rx * hw + vx * hh, y1 + ry * hw + vy * hh, z1 + rz * hw + vz * hh],
    [x1 - rx * hw + vx * hh, y1 - ry * hw + vy * hh, z1 - rz * hw + vz * hh],
  ];
  const normals = [[-vx, -vy, -vz], [rx, ry, rz], [vx, vy, vz], [-rx, -ry, -rz]];
  for (let s = 0; s < 4; s++) {
    const sNext = (s + 1) % 4;
    const n = normals[s];
    const base = acc.pos.length / 3;
    for (const p of [ring0[s], ring0[sNext], ring1[sNext], ring1[s]]) {
      acc.pos.push(p[0], p[1], p[2]);
      acc.norm.push(n[0], n[1], n[2]);
      acc.uv.push(0.5, 0.5);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function appendCylinder(acc, cx, baseY, cz, rBot, rTop, height, segs, rgb) {
  const topY = baseY + height;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const base = acc.pos.length / 3;
    acc.pos.push(
      cx + c0 * rBot, baseY, cz - s0 * rBot,
      cx + c1 * rBot, baseY, cz - s1 * rBot,
      cx + c1 * rTop, topY, cz - s1 * rTop,
      cx + c0 * rTop, topY, cz - s0 * rTop,
    );
    acc.norm.push(c0, 0.15, -s0, c1, 0.15, -s1, c1, 0.15, -s1, c0, 0.15, -s0);
    acc.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    for (let k = 0; k < 4; k++) acc.col.push(rgb[0], rgb[1], rgb[2]);
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  if (rTop > 0.05) {
    const base = acc.pos.length / 3;
    acc.pos.push(cx, topY, cz);
    acc.norm.push(0, 1, 0);
    acc.uv.push(0.5, 0.5);
    acc.col.push(rgb[0], rgb[1], rgb[2]);
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      acc.pos.push(cx + Math.cos(a) * rTop, topY, cz - Math.sin(a) * rTop);
      acc.norm.push(0, 1, 0);
      acc.uv.push(0.5, 0.5);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
      if (i > 0) acc.idx.push(base, base + i, base + i + 1);
    }
  }
}

/** Expand concentric heliostat mirror rings cleanly avoiding substation, tanks & road corridor. */
export function expandSolarHeliostats() {
  const list = [];
  const cc = D11_SOLAR.substation.controlCenter;
  const yard = D11_SOLAR.substation.yard;
  for (const ring of D11_SOLAR.heliostatRings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2;
      const E = TW_E + Math.cos(a) * ring.radius;
      const N = TW_N + Math.sin(a) * ring.radius;
      // Leave SW service access sector open toward Control Center & Substation
      if (E < 1525 && N < 3885) continue;
      if (Math.hypot(E - cc.E, N - cc.N) < 42 || Math.hypot(E - yard.E, N - yard.N) < 50) continue;
      list.push({
        E,
        N,
        // Face directly inward toward the glowing central receiver tower!
        yaw: Math.atan2(TW_E - E, -(TW_N - N)),
      });
    }
  }
  return list;
}

/** Expand tilted Photovoltaic (PV) solar array tables across all 3 fields. */
export function expandSolarPVArrays() {
  const list = [];
  for (const f of D11_SOLAR.pvFields) {
    for (let r = 0; r < f.rows; r++) {
      const fr = f.rows > 1 ? r / (f.rows - 1) : 0.5;
      const N = f.minN + (f.maxN - f.minN) * fr;
      for (let c = 0; c < f.cols; c++) {
        const fc = f.cols > 1 ? c / (f.cols - 1) : 0.5;
        const E = f.minE + (f.maxE - f.minE) * fc;
        list.push({ E, N, fieldId: f.id });
      }
    }
  }
  return list;
}

/** Collect 250 m chunk placement inventory for D11 budget validation. */
export function getSolarBasinChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(TW_E, TW_N);
  for (const h of expandSolarHeliostats()) add(h.E, h.N);
  for (const pv of expandSolarPVArrays()) add(pv.E, pv.N);
  add(D11_SOLAR.substation.controlCenter.E, D11_SOLAR.substation.controlCenter.N);
  add(D11_SOLAR.substation.yard.E, D11_SOLAR.substation.yard.N);
  for (const pl of D11_SOLAR.plants) add(pl.E, pl.N);
  for (const n of D11_SOLAR.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

/** Concentric sun-tracking silver mirror heliostat (10 m wide x 6 m tall panel tilted ~35° toward tower). */
function buildHeliostatGeometry() {
  const acc = makeAcc();
  // Grounded steel pedestal post
  appendCylinder(acc, 0, -1.8, 0, 0.42, 0.35, 5.0, 6, PAL.steelGrey);
  // Tilted mirror frame & bright silver reflective facets facing +Z
  appendBeam(acc, 0, 2.0, -0.8, 0, 5.4, 1.4, 10.6, 0.42, PAL.pvFrame);
  appendBeam(acc, 0, 2.15, -0.62, 0, 5.3, 1.55, 10.1, 0.2, PAL.mirrorSilver);
  return finalizeAcc(acc);
}

/** Deep-Cobalt Photovoltaic Solar Array Table (15 m x 8 m tilted south toward the Mediterranean sun). */
function buildPVArrayGeometry() {
  const acc = makeAcc();
  // 4 galvanized steel stanchions plunging -2 m into gravel basin
  for (const sx of [-5.2, 5.2]) {
    appendCylinder(acc, sx, -2.0, -2.0, 0.25, 0.22, 4.4, 5, PAL.steelGrey);
    appendCylinder(acc, sx, -2.0, 2.0, 0.25, 0.22, 2.6, 5, PAL.steelGrey);
  }
  // Sloped aluminum frame & deep-cobalt solar cell panel facing south (+Z)
  appendBeam(acc, 0, 2.55, -2.5, 0, 0.75, 2.6, 15.2, 0.35, PAL.pvFrame);
  appendBeam(acc, 0, 2.72, -2.4, 0, 0.94, 2.65, 14.6, 0.16, PAL.pvBlue);
  return finalizeAcc(acc);
}

function buildSolarPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'juniper') {
    appendCylinder(acc, 0, -0.4, 0, 0.36, 0.22, 2.5, 6, TRUNK);
    appendCylinder(acc, -0.3, 2.2, 0.1, 1.9, 2.3, 1.5, 7, JUNIPER_GREEN);
    appendCylinder(acc, 0.4, 3.4, -0.2, 1.6, 0.5, 1.2, 7, JUNIPER_GREEN);
  } else if (kind === 'agave') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      appendBeam(acc, 0, 0.1, 0, Math.cos(a) * 1.9, 1.5, Math.sin(a) * 1.9, 0.44, 0.24, AGAVE_GREEN);
    }
    appendCylinder(acc, 0, 0, 0, 0.6, 0.2, 1.1, 6, AGAVE_GREEN);
  } else {
    appendCylinder(acc, 0, -0.3, 0, 1.4, 1.85, 1.1, 7, BROOM_GOLD);
    appendCylinder(acc, 0.6, -0.2, 0.4, 0.9, 1.2, 0.9, 6, JUNIPER_GREEN);
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D11 — Solar Basin Energy Park:
 *  - High-detail Solar Basin group (<1950 m, 9 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - Pulsing solar receiver corona + 84 concentric heliostats + 72 PV arrays + 14 patrolling solar engineers
 */
export function build5kmSolarBasinDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D11_SolarBasin';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D11_SolarBasin_Detail';
  const proxyAcc = makeAcc();

  const heliostats = expandSolarHeliostats();
  const pvArrays = expandSolarPVArrays();
  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. 66 m Solar Power Receiver Tower, Control Center, Grid Substation & 7 Lattice Pylons (1 draw)
  // --------------------------------------------------------------------------
  const structAcc = makeAcc();
  const tw = D11_SOLAR.receiverTower;
  const twW = map5kmToWorld(tw.E, tw.N);
  const twBaseY = getTerrainHeight5km(twW.x, twW.z);

  // Tapered white concrete CSP Receiver Tower + glowing white-gold thermal receiver drum!
  appendCylinder(structAcc, twW.x, twBaseY - 7.0, twW.z, tw.baseRadius + 5.5, tw.baseRadius + 4.0, 9.2, 12, PAL.gravelPad);
  appendCylinder(structAcc, twW.x, twBaseY + 2.0, twW.z, tw.baseRadius, tw.topRadius, tw.height - 14.0, 14, PAL.concreteWhite);
  appendCylinder(structAcc, twW.x, twBaseY + tw.height - 12.0, twW.z, tw.topRadius + 1.2, tw.topRadius + 1.2, 1.4, 14, PAL.darkIron);
  // Blazing thermal receiver drum
  const receiverY = twBaseY + tw.height - 10.6;
  appendCylinder(structAcc, twW.x, receiverY, twW.z, tw.topRadius * 0.94, tw.topRadius * 0.94, 10.2, 14, PAL.solarCore);
  appendCylinder(structAcc, twW.x, receiverY + 10.2, twW.z, tw.topRadius + 1.2, tw.topRadius * 0.5, 2.6, 14, PAL.gridTeal);
  appendCylinder(structAcc, twW.x, receiverY + 12.8, twW.z, 0.35, 0.12, 4.5, 6, PAL.safetyAmber);
  // Proxy spire
  appendCylinder(proxyAcc, twW.x, twBaseY, twW.z, tw.baseRadius, tw.topRadius, tw.height - 10, 8, PAL.concreteWhite);
  appendCylinder(proxyAcc, twW.x, receiverY, twW.z, tw.topRadius + 0.5, tw.topRadius + 0.5, 11.5, 8, PAL.solarGold);

  // Twin Molten-Salt Thermal Storage Tanks at the base of the receiver tower
  for (const st of tw.saltTanks) {
    const w = map5kmToWorld(st.E, st.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const col = PAL[st.color] || PAL.concreteWhite;
    appendCylinder(structAcc, w.x, y - 3.0, w.z, st.r + 0.6, st.r + 0.6, 3.8, 12, PAL.darkIron);
    appendCylinder(structAcc, w.x, y + 0.8, w.z, st.r, st.r, st.h, 12, col);
    appendCylinder(structAcc, w.x, y + 0.8 + st.h, w.z, st.r * 1.02, st.r * 0.4, 1.6, 12, PAL.steelGrey);
  }

  // Solar Operations Control Center, High-Voltage Grid Substation & Megapack Battery Yard
  const sub = D11_SOLAR.substation;
  {
    const cc = sub.controlCenter;
    const w = map5kmToWorld(cc.E, cc.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(cc.yaw), dirZ = Math.sin(cc.yaw);
    appendBox(structAcc, w.x, y - 3.0, w.z, dirX, dirZ, cc.w + 3, 6.8, cc.d + 3, PAL.gravelPad);
    appendBox(structAcc, w.x, y + cc.h * 0.5, w.z, dirX, dirZ, cc.w, cc.h, cc.d, PAL.concreteWhite);
    appendBox(structAcc, w.x, y + cc.h * 0.62, w.z, dirX, dirZ, cc.w + 0.35, 3.4, cc.d + 0.35, PAL.pvBlue);
    appendBox(structAcc, w.x, y + cc.h + 0.7, w.z, dirX, dirZ, cc.w + 4.5, 1.2, cc.d + 4.5, PAL.gridTeal);
    appendBox(proxyAcc, w.x, y + cc.h * 0.5, w.z, dirX, dirZ, cc.w, cc.h + 1.5, cc.d, PAL.gridTeal);
  }
  {
    const yd = sub.yard;
    const w = map5kmToWorld(yd.E, yd.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(yd.yaw), dirZ = Math.sin(yd.yaw);
    const rx = -dirZ, rz = dirX;
    appendBox(structAcc, w.x, y - 2.5, w.z, dirX, dirZ, yd.w, 5.6, yd.d, PAL.gravelPad);
    // 4 High-Voltage Transformer Banks & Steel Busbar Portal Gantries
    for (const off of [-13.5, -4.5, 4.5, 13.5]) {
      const tx = w.x + dirX * off, tz = w.z + dirZ * off;
      appendBox(structAcc, tx, y + 3.0, tz, dirX, dirZ, 5.2, 5.4, 7.6, PAL.gridTeal);
      appendCylinder(structAcc, tx, y + 5.7, tz - 1.8, 0.35, 0.25, 2.8, 6, PAL.concreteWhite);
      appendCylinder(structAcc, tx, y + 5.7, tz + 1.8, 0.35, 0.25, 2.8, 6, PAL.concreteWhite);
    }
    for (const side of [-10.5, 10.5]) {
      for (const end of [-18, 18]) {
        appendBox(structAcc, w.x + dirX * end + rx * side, y + 5.6, w.z + dirZ * end + rz * side, dirX, dirZ, 0.9, 11.2, 0.9, PAL.steelGrey);
      }
      appendBox(structAcc, w.x + rx * side, y + 10.8, w.z + rz * side, dirX, dirZ, 37.5, 0.9, 0.9, PAL.steelGrey);
    }
  }
  for (const bc of sub.batteryContainers) {
    const w = map5kmToWorld(bc.E, bc.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(bc.yaw), dirZ = Math.sin(bc.yaw);
    appendBox(structAcc, w.x, y + 1.9, w.z, dirX, dirZ, 11.5, 3.8, 3.6, PAL.concreteWhite);
    appendBox(structAcc, w.x, y + 3.9, w.z, dirX, dirZ, 11.2, 0.45, 3.4, PAL.safetyAmber);
  }

  // 7 High-Voltage Lattice Steel Transmission Pylons + Overhead Sagging Power Cables
  const builtPylons = new Set();
  for (const line of D11_SOLAR.pylonLines) {
    const tops = [];
    for (const [E, N] of line) {
      const key = `${E}_${N}`;
      const w = map5kmToWorld(E, N);
      const y = getTerrainHeight5km(w.x, w.z);
      tops.push([w.x, y + 29.0, w.z]);
      if (builtPylons.has(key)) continue;
      builtPylons.add(key);
      appendBox(structAcc, w.x, y - 2.5, w.z, 1, 0, 5.8, 6.0, 5.8, PAL.gravelPad);
      appendCylinder(structAcc, w.x, y + 0.5, w.z, 2.8, 0.9, 31.0, 4, PAL.steelGrey);
      appendBox(structAcc, w.x, y + 22.0, w.z, 1, 0, 14.0, 0.9, 1.0, PAL.steelGrey);
      appendBox(structAcc, w.x, y + 29.0, w.z, 1, 0, 10.5, 0.9, 1.0, PAL.steelGrey);
      appendCylinder(proxyAcc, w.x, y, w.z, 2.4, 0.9, 31.0, 4, PAL.steelGrey);
    }
    for (let i = 0; i + 1 < tops.length; i++) {
      const a = tops[i], b = tops[i + 1];
      const mx = (a[0] + b[0]) * 0.5;
      const my = (a[1] + b[1]) * 0.5 - 5.5;
      const mz = (a[2] + b[2]) * 0.5;
      for (const off of [-4.2, 4.2]) {
        appendBeam(structAcc, a[0] + off, a[1], a[2], mx + off, my, mz, 0.28, 0.28, PAL.darkIron);
        appendBeam(structAcc, mx + off, my, mz, b[0] + off, b[1], b[2], 0.28, 0.28, PAL.darkIron);
      }
    }
  }

  const structMesh = new THREE.Mesh(
    finalizeAcc(structAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.26 }),
  );
  structMesh.name = 'SolarBasin5km_TowerSubstationPylons';
  structMesh.castShadow = true;
  structMesh.receiveShadow = true;
  detailGroup.add(structMesh);

  // --------------------------------------------------------------------------
  // 2. Soft Radial-Gradient Golden Solar Receiver Corona Sprite (1 additive draw!)
  // --------------------------------------------------------------------------
  let glowTex = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const gctx = cv.getContext('2d');
    const grad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255, 255, 245, 1.0)');
    grad.addColorStop(0.28, 'rgba(255, 244, 180, 0.72)');
    grad.addColorStop(0.62, 'rgba(255, 214, 110, 0.22)');
    grad.addColorStop(1.0, 'rgba(255, 190, 70, 0.0)');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(cv);
  }
  const glowMesh = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fff6c4',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glowMesh.name = 'SolarBasin5km_SolarGlow';
  glowMesh.position.set(twW.x, receiverY + 5.1, twW.z);
  glowMesh.scale.set(34, 34, 1);
  detailGroup.add(glowMesh);

  // --------------------------------------------------------------------------
  // 3. Concentric Sun-Tracking Heliostat Mirrors (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const helioInst = new THREE.InstancedMesh(
    buildHeliostatGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, metalness: 0.68 }),
    heliostats.length,
  );
  helioInst.name = 'SolarBasin5km_Heliostats';
  helioInst.castShadow = true;
  helioInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  heliostats.forEach((h, i) => {
    const w = map5kmToWorld(h.E, h.N);
    const y = getTerrainHeight5km(w.x, w.z);
    dummy.position.set(w.x, y, w.z);
    dummy.rotation.set(0, h.yaw, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    helioInst.setMatrixAt(i, dummy.matrix);
    if (i % 3 === 0) {
      appendBox(proxyAcc, w.x, y + 3.2, w.z, Math.sin(h.yaw), Math.cos(h.yaw), 11, 4.0, 2.2, PAL.mirrorSilver);
    }
  });
  helioInst.instanceMatrix.needsUpdate = true;
  detailGroup.add(helioInst);

  // --------------------------------------------------------------------------
  // 4. Deep-Cobalt Photovoltaic Solar Array Fields (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const pvInst = new THREE.InstancedMesh(
    buildPVArrayGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.45 }),
    pvArrays.length,
  );
  pvInst.name = 'SolarBasin5km_PVArrays';
  pvInst.castShadow = true;
  pvInst.receiveShadow = true;
  pvArrays.forEach((pv, i) => {
    const w = map5kmToWorld(pv.E, pv.N);
    const y = getTerrainHeight5km(w.x, w.z);
    dummy.position.set(w.x, y, w.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    pvInst.setMatrixAt(i, dummy.matrix);
  });
  pvInst.instanceMatrix.needsUpdate = true;
  detailGroup.add(pvInst);

  // Add compact blue PV field proxy slabs so Solar Basin reads distinctly blue-and-silver from 5 km overview
  for (const f of D11_SOLAR.pvFields) {
    const cE = (f.minE + f.maxE) * 0.5, cN = (f.minN + f.maxN) * 0.5;
    const w = map5kmToWorld(cE, cN);
    const y = getTerrainHeight5km(w.x, w.z);
    appendBox(proxyAcc, w.x, y + 1.5, w.z, 1, 0, f.maxE - f.minE + 10, 2.6, f.maxN - f.minN + 10, PAL.pvBlue);
  }

  // --------------------------------------------------------------------------
  // 5. 44 Instanced Upland Desert Plants (Junipers, Agaves, Golden Broom — 3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { juniper: [], agave: [], broom: [] };
  for (const pl of D11_SOLAR.plants) (plantsByKind[pl.kind] || plantsByKind.juniper).push(pl);

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildSolarPlantGeometry(kind), plantMat, list.length);
    inst.name = `SolarBasin5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = getTerrainHeight5km(w.x, w.z);
      dummy.position.set(w.x, y - 0.12, w.z);
      dummy.rotation.set(0, (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 6. 14 Live Patrolling Solar Engineers & Grid Operators (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D11_SOLAR.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  appendCylinder(bodyAcc, 0, 1.82, 0, 0.2, 0.17, 0.13, 7, PAL.concreteWhite);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 }),
    npcCount,
  );
  npcBodyInst.name = 'SolarBasin5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'SolarBasin5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D11_SOLAR.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#ece7dc');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#1a4d7a');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 7. Single-Draw Distant Solar Basin Silhouette Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.3 }),
  );
  proxyMesh.name = 'SolarBasin5km_DistantProxy';
  proxyMesh.visible = false;

  root.add(detailGroup);
  root.add(proxyMesh);

  function update(elapsed, cameraPos = null) {
    let showDetail = true;
    if (cameraPos) {
      const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
      showDetail = dist < 1950 && cameraPos.y < 1450;
    }
    detailGroup.visible = showDetail;
    proxyMesh.visible = !showDetail;
    if (!showDetail) return;

    // 1. Subtle thermal shimmer pulse on the central solar receiver corona
    const pulse = 34 * (1.0 + Math.sin(elapsed * 2.2) * 0.08);
    glowMesh.scale.set(pulse, pulse, 1);
    glowMesh.material.opacity = 0.82 + Math.sin(elapsed * 2.2) * 0.12;

    // 2. Animate 14 patrolling Solar Engineers & Grid Operators
    for (let i = 0; i < npcCount; i++) {
      const n = D11_SOLAR.npcs[i];
      const [aE, aN] = n.path[0];
      const [bE, bN] = n.path[1];
      const span = Math.hypot(bE - aE, bN - aN) || 1;
      const period = (span * 2) / (n.speed || 1.4);
      const cyc = ((elapsed / period + i * 0.13) % 1 + 1) % 1;
      const out = cyc < 0.5;
      const f = out ? cyc * 2 : (1 - cyc) * 2;
      const E = aE + (bE - aE) * f;
      const N = aN + (bN - aN) * f;
      const w = map5kmToWorld(E, N);
      const y = getTerrainHeight5km(w.x, w.z);
      const dE = (bE - aE) * (out ? 1 : -1);
      const dN = (bN - aN) * (out ? 1 : -1);
      const yaw = Math.atan2(dE, -dN);
      const strideBob = Math.abs(Math.sin(elapsed * 6.0 + i)) * 0.06;

      dummy.position.set(w.x, y + strideBob, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(Math.sin(elapsed * 6.0 + i) * 0.14, yaw, 0, 'YXZ');
      dummy.updateMatrix();
      npcLegsInst.setMatrixAt(i, dummy.matrix);
    }
    npcBodyInst.instanceMatrix.needsUpdate = true;
    npcLegsInst.instanceMatrix.needsUpdate = true;
  }

  update(0);

  return {
    group: root,
    detailGroup,
    proxyMesh,
    update,
    stats: () => ({
      towerHeight: tw.height,
      heliostats: heliostats.length,
      pvArrays: pvArrays.length,
      pylons: builtPylons.size,
      plants: D11_SOLAR.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D11 Solar Receiver Tower, PV fields & transmission pylon lines onto the 5 km map canvas. */
export function draw5kmSolarBasinOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Deep-cobalt PV solar fields
  ctx.fillStyle = '#1a4d7a';
  for (const f of D11_SOLAR.pvFields) {
    const x0 = toU(f.minE), y0 = toV(f.maxN);
    ctx.fillRect(x0, y0, toU(f.maxE) - x0, toV(f.minN) - y0);
  }
  // Concentric heliostat ring silhouette
  ctx.strokeStyle = '#dce9f2';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(toU(TW_E), toV(TW_N), (150 / WORLD_5KM) * sizePx, 0, Math.PI * 2);
  ctx.stroke();
  // Glowing golden CSP tower dot
  ctx.fillStyle = '#fff1a8';
  ctx.beginPath();
  ctx.arc(toU(TW_E), toV(TW_N), 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Lazy-unlocked procedural Solar Basin soundscape (warm transformer/inverter hum + dry upland desert wind). */
export function createSolarBasin5kmAudio() {
  let ctx = null;
  let humGain = null;
  let windGain = null;
  const centerW = map5kmToWorld(CX, CY);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 120;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      osc.connect(humGain).connect(ctx.destination);
      osc.start();

      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 460;
      bp.Q.value = 1.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      src.connect(bp).connect(windGain).connect(ctx.destination);
      src.start();
    } catch {
      ctx = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
  }

  function update(dt, cameraPos) {
    if (!ctx || !humGain || !windGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1050);
    humGain.gain.setTargetAtTime(proximity * 0.015, ctx.currentTime, 0.16);
    windGain.gain.setTargetAtTime(proximity * 0.036, ctx.currentTime, 0.16);
  }

  return { update };
}
