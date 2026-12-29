// Stage D10: District 10 — Olive Valleys & Riverside Mill (2.7 km E, 4.1 km N).
// Data-driven from world/districts/D10_olive_valleys.json with:
//  - 28 m San Oliviero Stone Bell-Tower Parish Church crowning the West Terrace Village
//  - 26 Sunlit Mediterranean Stone Farmhouses & Villas across West & East hillside villages
//  - Historic Riverside Olive-Oil Press Mill + LIVE SPINNING 8.4 m Timber Waterwheel in aurelia_mountain_river
//  - 3-Arch Stone Pedestrian River Footbridge connecting both terraced valleys
//  - 10 Dry-Stone Agricultural Retaining Terrace Walls
//  - ~195 Instanced Silver-Green Olive Trees, Tall Tuscan Cypresses & Trellised Grapevines
//  - 16 Live Patrolling Olive Farmers, Millers & Villagers
//  - 1-Draw Distant Valley Proxy (>1950 m) + Web Audio Babbling River & Mediterranean Cicada Soundscape

import * as THREE from 'three';
import D10_OLIVE from '../world/districts/D10_olive_valleys.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D10_OLIVE };

const PAL = {};
for (const [k, hex] of Object.entries(D10_OLIVE.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const DARK_WIN = new THREE.Color('#283238').toArray();
const OLIVE_CANOPY = new THREE.Color('#6b8457').toArray();
const OLIVE_SILVER = new THREE.Color('#83996e').toArray();
const CYPRESS_GREEN = new THREE.Color('#2a522e').toArray();
const VINE_GREEN = new THREE.Color('#4a7536').toArray();
const TRUNK = new THREE.Color('#6d523a').toArray();

const CX = D10_OLIVE.centerEN[0];
const CY = D10_OLIVE.centerEN[1];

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

/** Expand terraced olive orchards, grapevine rows & cypress lanes while avoiding all village footprints & river channel. */
export function expandOlivePlants() {
  const plants = [];
  const buildings = [D10_OLIVE.parishChurch, D10_OLIVE.watermill, ...D10_OLIVE.villages];

  function isClear(E, N) {
    // Keep strictly off the river channel (E ≈ 2722..2808)
    if (E > 2715 && E < 2812 && N > 3750 && N < 4450) return false;
    for (const b of buildings) {
      if (Math.hypot(E - b.E, N - b.N) < Math.max(b.w, b.d) * 0.65 + 7) return false;
    }
    return true;
  }

  for (const z of D10_OLIVE.orchardZones) {
    for (let r = 0; r < z.rows; r++) {
      const fr = z.rows > 1 ? r / (z.rows - 1) : 0.5;
      const N0 = z.minN + (z.maxN - z.minN) * fr;
      for (let c = 0; c < z.cols; c++) {
        const fc = z.cols > 1 ? c / (z.cols - 1) : 0.5;
        const E = z.minE + (z.maxE - z.minE) * fc + ((r % 2) * 5 - 2.5);
        const N = N0 + Math.sin(fc * Math.PI) * 6;
        if (!isClear(E, N)) continue;
        plants.push({
          kind: z.kind,
          E,
          N,
          scale: z.kind === 'vine' ? 1.0 : 0.92 + ((c * 7 + r * 3) % 5) * 0.08,
        });
      }
    }
  }

  for (const lane of D10_OLIVE.cypressLanes) {
    const [e0, n0] = lane.from;
    const [e1, n1] = lane.to;
    const dE = e1 - e0, dN = n1 - n0;
    const len = Math.hypot(dE, dN) || 1;
    const pE = -dN / len, pN = dE / len;
    const sides = lane.offset > 0 ? [-lane.offset, lane.offset] : [0];
    for (let i = 0; i < lane.count; i++) {
      const f = i / Math.max(1, lane.count - 1);
      for (const s of sides) {
        const E = e0 + dE * f + pE * s;
        const N = n0 + dN * f + pN * s;
        if (!isClear(E, N)) continue;
        plants.push({
          kind: 'cypress',
          E,
          N,
          scale: 0.95 + ((i * 3) % 4) * 0.08,
        });
      }
    }
  }
  return plants;
}

/** Collect 250 m chunk placement inventory for D10 budget validation. */
export function getOliveValleysChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(D10_OLIVE.parishChurch.E, D10_OLIVE.parishChurch.N);
  add(D10_OLIVE.watermill.E, D10_OLIVE.watermill.N);
  for (const v of D10_OLIVE.villages) add(v.E, v.N);
  for (const pl of expandOlivePlants()) add(pl.E, pl.N);
  for (const n of D10_OLIVE.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildOlivePlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'olive') {
    // Gnarled silver-green Mediterranean olive tree
    appendCylinder(acc, 0, -0.5, 0, 0.45, 0.3, 2.7, 6, TRUNK);
    appendCylinder(acc, -0.35, 2.3, 0.2, 2.3, 2.8, 1.9, 8, OLIVE_CANOPY);
    appendCylinder(acc, 0.45, 3.1, -0.25, 2.0, 2.4, 1.7, 7, OLIVE_SILVER);
    appendCylinder(acc, 0.0, 4.1, 0.0, 1.8, 0.7, 1.2, 7, OLIVE_SILVER);
  } else if (kind === 'cypress') {
    // Tall slender Tuscan cypress
    appendCylinder(acc, 0, -0.5, 0, 0.28, 0.18, 2.4, 6, TRUNK);
    appendCylinder(acc, 0, 1.8, 0, 1.05, 1.2, 3.6, 7, CYPRESS_GREEN);
    appendCylinder(acc, 0, 5.4, 0, 1.15, 0.68, 4.4, 7, CYPRESS_GREEN);
    appendCylinder(acc, 0, 9.8, 0, 0.68, 0.08, 3.2, 7, CYPRESS_GREEN);
  } else {
    // Sunlit timber-trellised Mediterranean grapevine hedgerow (12 m long)
    for (const x of [-5.2, 0, 5.2]) {
      appendBox(acc, x, 1.0, 0, 1, 0, 0.24, 2.4, 0.24, PAL.timber);
    }
    appendBox(acc, 0, 1.45, 0, 1, 0, 11.4, 1.35, 1.15, VINE_GREEN);
    appendBox(acc, 0, 2.2, 0, 1, 0, 11.0, 0.55, 0.85, OLIVE_CANOPY);
  }
  return finalizeAcc(acc);
}

/** 8.8 m Diameter Spoked Circular Wooden Mill Waterwheel rotating around local X axis. */
function buildWaterwheelGeometry(radius) {
  const acc = makeAcc();
  function addSeg(x0, y0, z0, x1, y1, z1, thick, rgb) {
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    let upX = 1, upY = 0, upZ = 0;
    if (Math.abs(ux) > 0.96) { upX = 0; upY = 1; }
    let rx = uy * upZ - uz * upY, ry = uz * upX - ux * upZ, rz = ux * upY - uy * upX;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl; ry /= rl; rz /= rl;
    const vx = ry * uz - rz * uy, vy = rz * ux - rx * uz, vz = rx * uy - ry * ux;
    const ht = thick * 0.5;
    const r0 = [
      [x0 - rx * ht - vx * ht, y0 - ry * ht - vy * ht, z0 - rz * ht - vz * ht],
      [x0 + rx * ht - vx * ht, y0 + ry * ht - vy * ht, z0 + rz * ht - vz * ht],
      [x0 + rx * ht + vx * ht, y0 + ry * ht + vy * ht, z0 + rz * ht + vz * ht],
      [x0 - rx * ht + vx * ht, y0 - ry * ht + vy * ht, z0 - rz * ht + vz * ht],
    ];
    const r1 = [
      [x1 - rx * ht - vx * ht, y1 - ry * ht - vy * ht, z1 - rz * ht - vz * ht],
      [x1 + rx * ht - vx * ht, y1 + ry * ht - vy * ht, z1 + rz * ht - vz * ht],
      [x1 + rx * ht + vx * ht, y1 + ry * ht + vy * ht, z1 + rz * ht + vz * ht],
      [x1 - rx * ht + vx * ht, y1 - ry * ht + vy * ht, z1 - rz * ht + vz * ht],
    ];
    const norms = [[-vx, -vy, -vz], [rx, ry, rz], [vx, vy, vz], [-rx, -ry, -rz]];
    for (let s = 0; s < 4; s++) {
      const sn = (s + 1) % 4;
      const base = acc.pos.length / 3;
      for (const p of [r0[s], r0[sn], r1[sn], r1[s]]) {
        acc.pos.push(p[0], p[1], p[2]);
        acc.norm.push(norms[s][0], norms[s][1], norms[s][2]);
        acc.uv.push(0.5, 0.5);
        acc.col.push(rgb[0], rgb[1], rgb[2]);
      }
      acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  // Central iron hub axle
  appendBox(acc, 0, 0, 0, 1, 0, 3.6, 0.9, 0.9, PAL.darkIron);
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const y0 = Math.cos(a0) * radius, z0 = Math.sin(a0) * radius;
    const y1 = Math.cos(a1) * radius, z1 = Math.sin(a1) * radius;
    // Twin circular timber wheel rims
    for (const sx of [-0.85, 0.85]) {
      addSeg(sx, y0, z0, sx, y1, z1, 0.42, PAL.timber);
      // 6 radial spokes spanning across hub
      if (i < 6) addSeg(sx, -y0, -z0, sx, y0, z0, 0.34, PAL.timber);
    }
    // Cross-rim water scoop paddle
    addSeg(-1.05, y0, z0, 1.05, y0, z0, 0.52, PAL.warmOchre);
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D10 — Olive Valleys & Riverside Mill:
 *  - High-detail Olive Valleys group (<1950 m, 7 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - Live spinning riverside timber waterwheel + 16 patrolling olive farmers & villagers
 */
export function build5kmOliveValleysDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D10_OliveValleys';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D10_OliveValleys_Detail';
  const proxyAcc = makeAcc();

  const plants = expandOlivePlants();
  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. Parish Church Campanile, 26 Hillside Houses, Olive Press Mill, River Footbridge & Terraces (1 draw)
  // --------------------------------------------------------------------------
  const buildAcc = makeAcc();

  // Landmark 1: San Oliviero Stone Bell-Tower Parish Church
  {
    const ch = D10_OLIVE.parishChurch;
    const w = map5kmToWorld(ch.E, ch.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ch.yaw), dirZ = Math.sin(ch.yaw);
    const rx = -dirZ, rz = dirX;
    // Deep stone plinth
    appendBox(buildAcc, w.x, y - 4.0, w.z, dirX, dirZ, ch.w + 3.5, 9.0, ch.d + 3.5, PAL.dryStone);
    // Church nave + warm terracotta gable roof
    appendBox(buildAcc, w.x, y + ch.h * 0.5, w.z, dirX, dirZ, ch.w, ch.h, ch.d, PAL.honeyStone);
    appendBox(buildAcc, w.x, y + ch.h + 1.0, w.z, dirX, dirZ, ch.w + 1.8, 2.0, ch.d + 1.8, PAL.terracotta);
    appendBox(buildAcc, w.x, y + ch.h + 2.6, w.z, dirX, dirZ, ch.w * 0.65, 1.8, ch.d * 0.94, PAL.clayTile);
    // 28 m Stone Campanile Bell Tower rising beside the nave
    const tx = w.x + dirX * (ch.w * 0.52) - rx * (ch.d * 0.28);
    const tz = w.z + dirZ * (ch.w * 0.52) - rz * (ch.d * 0.28);
    appendBox(buildAcc, tx, y + ch.towerH * 0.5 - 3.0, tz, dirX, dirZ, 6.2, ch.towerH + 6.0, 6.2, PAL.honeyStone);
    appendBox(buildAcc, tx, y + ch.towerH - 2.6, tz, dirX, dirZ, 6.45, 3.2, 6.45, DARK_WIN);
    appendBox(buildAcc, tx, y + ch.towerH + 1.2, tz, dirX, dirZ, 7.0, 2.2, 7.0, PAL.terracotta);
    appendCylinder(buildAcc, tx, y + ch.towerH + 2.2, tz, 3.4, 0.25, 6.2, 4, PAL.clayTile);
    appendCylinder(buildAcc, tx, y + ch.towerH + 8.4, tz, 0.22, 0.14, 2.4, 6, PAL.goldCross);

    appendBox(proxyAcc, w.x, y + ch.h * 0.5, w.z, dirX, dirZ, ch.w, ch.h + 2, ch.d, PAL.terracotta);
    appendBox(proxyAcc, tx, y + ch.towerH * 0.5, tz, dirX, dirZ, 6.5, ch.towerH + 6, 6.5, PAL.honeyStone);
  }

  // Landmark 2: Historic Riverside Olive-Oil Press Mill
  {
    const wm = D10_OLIVE.watermill;
    const w = map5kmToWorld(wm.E, wm.N);
    const baseY = 47.0;
    const dirX = Math.cos(wm.yaw), dirZ = Math.sin(wm.yaw);
    // Heavy riverside masonry foundation plunging below riverbed
    appendBox(buildAcc, w.x, baseY - 4.0, w.z, dirX, dirZ, wm.w + 2.4, 9.0, wm.d + 2.4, PAL.dryStone);
    appendBox(buildAcc, w.x, baseY + wm.h * 0.5, w.z, dirX, dirZ, wm.w, wm.h, wm.d, PAL.honeyStone);
    appendBox(buildAcc, w.x, baseY + wm.h + 0.7, w.z, dirX, dirZ, wm.w + 1.6, 1.4, wm.d + 1.6, PAL.terracotta);
    appendBox(buildAcc, w.x, baseY + wm.h + 1.9, w.z, dirX, dirZ, wm.w * 0.78, 1.4, wm.d * 0.72, PAL.clayTile);
    // Wooden headrace sluice trough feeding the spinning waterwheel
    appendBox(buildAcc, w.x + 10.2, baseY + 5.6, w.z, 1, 0, 7.5, 1.2, 2.2, PAL.timber);
    appendBox(proxyAcc, w.x, baseY + wm.h * 0.5, w.z, dirX, dirZ, wm.w, wm.h + 2, wm.d, PAL.terracotta);
  }

  // 3-Arch Stone Pedestrian River Footbridge connecting West & East Olive Valleys
  {
    const fb = D10_OLIVE.riverFootbridge;
    const w0 = map5kmToWorld(fb.from[0], fb.from[1]);
    const w1 = map5kmToWorld(fb.to[0], fb.to[1]);
    const dx = w1.x - w0.x, dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const rx = -dirZ, rz = dirX;
    const mx = (w0.x + w1.x) * 0.5, mz = (w0.z + w1.z) * 0.5;
    const y = fb.deckY;
    appendBox(buildAcc, mx, y - 0.8, mz, dirX, dirZ, len + 10, 1.8, fb.width, PAL.honeyStone);
    for (const side of [-1, 1]) {
      appendBox(buildAcc, mx + rx * side * (fb.width * 0.44), y + 0.75, mz + rz * side * (fb.width * 0.44), dirX, dirZ, len + 10, 1.2, 0.55, PAL.dryStone);
    }
    for (let i = 0; i <= fb.arches; i++) {
      const f = i / fb.arches;
      const px = w0.x + dx * f, pz = w0.z + dz * f;
      const gY = getTerrainHeight5km(px, pz);
      const pH = Math.max(8, y - (gY - 8));
      appendBox(buildAcc, px, gY - 8 + pH * 0.5, pz, dirX, dirZ, 4.8, pH, fb.width + 1.0, PAL.dryStone);
    }
    appendBox(proxyAcc, mx, y, mz, dirX, dirZ, len + 6, 2.8, fb.width, PAL.honeyStone);
  }

  // 26 Sunlit Hilltop Village Farmhouses & Villas (deep slope-anchored stone basements!)
  for (const v of D10_OLIVE.villages) {
    const w = map5kmToWorld(v.E, v.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(v.yaw || 0), dirZ = Math.sin(v.yaw || 0);
    const wall = PAL[v.wall] || PAL.honeyStone;
    const roof = PAL[v.roof] || PAL.terracotta;
    appendBox(buildAcc, w.x, y - 4.0, w.z, dirX, dirZ, v.w + 1.4, 8.8, v.d + 1.4, PAL.dryStone);
    appendBox(buildAcc, w.x, y + v.h * 0.5, w.z, dirX, dirZ, v.w, v.h, v.d, wall);
    appendBox(buildAcc, w.x, y + v.h * 0.62, w.z, dirX, dirZ, v.w + 0.25, 1.3, v.d + 0.25, PAL.shutterOlive);
    appendBox(buildAcc, w.x, y + v.h + 0.6, w.z, dirX, dirZ, v.w + 1.4, 1.2, v.d + 1.4, roof);
    appendBox(buildAcc, w.x, y + v.h + 1.65, w.z, dirX, dirZ, v.w * 0.72, 1.15, v.d * 0.72, roof);
    appendBox(proxyAcc, w.x, y + v.h * 0.5, w.z, dirX, dirZ, v.w, v.h + 2.0, v.d, roof);
  }

  // 10 Dry-Stone Agricultural Retaining Terrace Walls stepping along hillside contours
  for (const tw of D10_OLIVE.terraceWalls) {
    const w0 = map5kmToWorld(tw.from[0], tw.from[1]);
    const w1 = map5kmToWorld(tw.to[0], tw.to[1]);
    const dx = w1.x - w0.x, dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const segs = 8;
    for (let s = 0; s < segs; s++) {
      const f = (s + 0.5) / segs;
      const sx = w0.x + dx * f, sz = w0.z + dz * f;
      const sy = getTerrainHeight5km(sx, sz);
      appendBox(buildAcc, sx, sy + tw.h * 0.35 - 1.2, sz, dirX, dirZ, len / segs + 0.8, tw.h + 2.4, 1.4, PAL.dryStone);
    }
  }

  const buildMesh = new THREE.Mesh(
    finalizeAcc(buildAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 }),
  );
  buildMesh.name = 'OliveValleys5km_VillagesAndMill';
  buildMesh.castShadow = true;
  buildMesh.receiveShadow = true;
  detailGroup.add(buildMesh);

  // --------------------------------------------------------------------------
  // 2. Live Spinning 8.4 m Wooden River Waterwheel (1 draw!)
  // --------------------------------------------------------------------------
  const wm = D10_OLIVE.watermill;
  const wheelW = map5kmToWorld(wm.wheelE, wm.wheelN);
  const wheelMesh = new THREE.Mesh(
    buildWaterwheelGeometry(wm.wheelRadius),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.1 }),
  );
  wheelMesh.name = 'OliveValleys5km_Waterwheel';
  wheelMesh.position.set(wheelW.x, wm.wheelY, wheelW.z);
  wheelMesh.castShadow = true;
  detailGroup.add(wheelMesh);

  // --------------------------------------------------------------------------
  // 3. ~195 Instanced Olive Trees, Tuscan Cypresses & Grapevine Rows (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { olive: [], cypress: [], vine: [] };
  for (const pl of plants) (plantsByKind[pl.kind] || plantsByKind.olive).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildOlivePlantGeometry(kind), plantMat, list.length);
    inst.name = `OliveValleys5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = getTerrainHeight5km(w.x, w.z);
      dummy.position.set(w.x, y - 0.15, w.z);
      dummy.rotation.set(0, kind === 'vine' ? 0.05 : (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      // Sample 1 in 6 olive trees into distant proxy so lush green grove clusters read from 5 km overview
      if (kind === 'olive' && i % 6 === 0) {
        appendCylinder(proxyAcc, w.x, y + 1.5, w.z, 4.5, 3.0, 4.2, 5, OLIVE_CANOPY);
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 4. 16 Live Patrolling Olive Farmers, Millers & Villagers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D10_OLIVE.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.04 }),
    npcCount,
  );
  npcBodyInst.name = 'OliveValleys5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'OliveValleys5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D10_OLIVE.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#efe6d4');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#4e6b46');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 5. Single-Draw Distant Olive Valleys Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 }),
  );
  proxyMesh.name = 'OliveValleys5km_DistantProxy';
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

    // 1. Spin riverside timber waterwheel steadily in the river current
    wheelMesh.rotation.x = elapsed * 0.85;

    // 2. Animate 16 patrolling Olive Farmers, Millers & Villagers
    for (let i = 0; i < npcCount; i++) {
      const n = D10_OLIVE.npcs[i];
      const [aE, aN] = n.path[0];
      const [bE, bN] = n.path[1];
      const span = Math.hypot(bE - aE, bN - aN) || 1;
      const period = (span * 2) / (n.speed || 1.35);
      const cyc = ((elapsed / period + i * 0.13) % 1 + 1) % 1;
      const out = cyc < 0.5;
      const f = out ? cyc * 2 : (1 - cyc) * 2;
      const E = aE + (bE - aE) * f;
      const N = aN + (bN - aN) * f;
      const w = map5kmToWorld(E, N);
      const y = typeof n.deckY === 'number' ? n.deckY + 0.1 : getTerrainHeight5km(w.x, w.z);
      const dE = (bE - aE) * (out ? 1 : -1);
      const dN = (bN - aN) * (out ? 1 : -1);
      const yaw = Math.atan2(dE, -dN);
      const strideBob = Math.abs(Math.sin(elapsed * 5.8 + i)) * 0.06;

      dummy.position.set(w.x, y + strideBob, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(Math.sin(elapsed * 5.8 + i) * 0.14, yaw, 0, 'YXZ');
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
      villages: D10_OLIVE.villages.length + 2,
      terraceWalls: D10_OLIVE.terraceWalls.length,
      plants: plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D10 Olive Valleys hilltop villages, stone footbridge & orchards onto the 5 km map canvas. */
export function draw5kmOliveValleysOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Stone footbridge across river
  const fb = D10_OLIVE.riverFootbridge;
  ctx.strokeStyle = '#dfd0b0';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(toU(fb.from[0]), toV(fb.from[1]));
  ctx.lineTo(toU(fb.to[0]), toV(fb.to[1]));
  ctx.stroke();
  // Terracotta village roofs
  ctx.fillStyle = '#bc5b39';
  for (const v of D10_OLIVE.villages) {
    ctx.fillRect(toU(v.E) - 1.5, toV(v.N) - 1.5, 3.0, 3.0);
  }
  const ch = D10_OLIVE.parishChurch;
  ctx.fillStyle = '#f0c24b';
  ctx.beginPath();
  ctx.arc(toU(ch.E), toV(ch.N), 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Lazy-unlocked procedural Olive Valleys soundscape (babbling mountain river & warm Mediterranean cicadas). */
export function createOliveValleys5kmAudio() {
  let ctx = null;
  let riverGain = null;
  let cicadaGain = null;
  const centerW = map5kmToWorld(CX, CY);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 0.8;
      riverGain = ctx.createGain();
      riverGain.gain.value = 0;
      src.connect(bp).connect(riverGain).connect(ctx.destination);
      src.start();

      // Gentle summer cicada shimmer
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 4200;
      cicadaGain = ctx.createGain();
      cicadaGain.gain.value = 0;
      osc.connect(cicadaGain).connect(ctx.destination);
      osc.start();
    } catch {
      ctx = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
  }

  function update(dt, cameraPos, elapsed = 0) {
    if (!ctx || !riverGain || !cicadaGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1100);
    riverGain.gain.setTargetAtTime(proximity * 0.042, ctx.currentTime, 0.16);
    const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 3.1), 3);
    cicadaGain.gain.setTargetAtTime(proximity * 0.005 * pulse, ctx.currentTime, 0.1);
  }

  return { update };
}
