// Stage D5: District 5 — Canyon Workshop Gorge (1.9 km E, 1.7 km N).
// Data-driven from world/districts/D05_canyon_gorge.json with:
//  - 3 High-Span Overhead Canyon Cableways (6 cliff-rim lattice pylons, twin catenary cables, 6 animated gondolas)
//  - 2 Overhead Steel Gantry Arches spanning canyon_gorge_arterial with amber work lights
//  - 18 Cliffside & Gorge-Floor Stilt Workshops (deep rock-anchored trestle stilts, corrugated roofs, forge stacks, catwalks)
//  - 4 Cylindrical Industrial Storage Tanks
//  - 40 Instanced Rugged Canyon Flora (Junipers, Scrub Bushes, Gorge Cypresses)
//  - 14 Live Patrolling Canyon Mechanics & Ropeway Engineers
//  - 1-Draw Distant Silhouette Proxy (>1750 m) + Web Audio Canyon Wind & Forge Anvil Soundscape

import * as THREE from 'three';
import D05_CANYON from '../world/districts/D05_canyon_gorge.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D05_CANYON };

const PAL = {};
for (const [k, hex] of Object.entries(D05_CANYON.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const CONCRETE = new THREE.Color('#8e8577').toArray();
const DARK_BAY = new THREE.Color('#23272b').toArray();
const JUNIPER_GREEN = new THREE.Color('#47683f').toArray();
const SCRUB_GREEN = new THREE.Color('#6b7b44').toArray();
const CYPRESS_GREEN = new THREE.Color('#2c5230').toArray();
const TRUNK = new THREE.Color('#6b4f35').toArray();

const CX = D05_CANYON.centerEN[0];
const CY = D05_CANYON.centerEN[1];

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

/** Append an oriented 3D rectangular beam / cable segment from p0 to p1. */
function appendBeam(acc, x0, y0, z0, x1, y1, z1, thickness, rgb) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const ux = dx / len, uy = dy / len, uz = dz / len;
  // Build orthonormal basis (u, r, v)
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(uy) > 0.96) {
    upX = 1;
    upY = 0;
  }
  let rx = uy * upZ - uz * upY;
  let ry = uz * upX - ux * upZ;
  let rz = ux * upY - uy * upX;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen; ry /= rLen; rz /= rLen;
  const vx = ry * uz - rz * uy;
  const vy = rz * ux - rx * uz;
  const vz = rx * uy - ry * ux;

  const ht = thickness * 0.5;
  const ring0 = [
    [x0 - rx * ht - vx * ht, y0 - ry * ht - vy * ht, z0 - rz * ht - vz * ht],
    [x0 + rx * ht - vx * ht, y0 + ry * ht - vy * ht, z0 + rz * ht - vz * ht],
    [x0 + rx * ht + vx * ht, y0 + ry * ht + vy * ht, z0 + rz * ht + vz * ht],
    [x0 - rx * ht + vx * ht, y0 - ry * ht + vy * ht, z0 - rz * ht + vz * ht],
  ];
  const ring1 = [
    [x1 - rx * ht - vx * ht, y1 - ry * ht - vy * ht, z1 - rz * ht - vz * ht],
    [x1 + rx * ht - vx * ht, y1 + ry * ht - vy * ht, z1 + rz * ht - vz * ht],
    [x1 + rx * ht + vx * ht, y1 + ry * ht + vy * ht, z1 + rz * ht + vz * ht],
    [x1 - rx * ht + vx * ht, y1 - ry * ht + vy * ht, z1 - rz * ht + vz * ht],
  ];
  const normals = [
    [-vx, -vy, -vz],
    [rx, ry, rz],
    [vx, vy, vz],
    [-rx, -ry, -rz],
  ];
  for (let s = 0; s < 4; s++) {
    const sNext = (s + 1) % 4;
    const n = normals[s];
    const base = acc.pos.length / 3;
    const pts = [ring0[s], ring0[sNext], ring1[sNext], ring1[s]];
    for (const p of pts) {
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

function groundAtEN(E, N) {
  const w = map5kmToWorld(E, N);
  return getTerrainHeight5km(w.x, w.z);
}

/** Sample a point along a sagging overhead canyon cableway (t in [0, 1]). */
export function sampleCablewayPoint(cw, t, sideOffset = 0) {
  const w0 = map5kmToWorld(cw.from[0], cw.from[1]);
  const w1 = map5kmToWorld(cw.to[0], cw.to[1]);
  const y0 = getTerrainHeight5km(w0.x, w0.z) + cw.pylonHeight;
  const y1 = getTerrainHeight5km(w1.x, w1.z) + cw.pylonHeight;
  const dx = w1.x - w0.x;
  const dz = w1.z - w0.z;
  const len = Math.hypot(dx, dz) || 1;
  const rx = -dz / len;
  const rz = dx / len;
  const sag = 4 * cw.sagM * t * (1 - t);
  return {
    x: w0.x + dx * t + rx * sideOffset,
    y: y0 + (y1 - y0) * t - sag,
    z: w0.z + dz * t + rz * sideOffset,
    dirX: dx / len,
    dirZ: dz / len,
    length: len,
  };
}

/** Canonical ground surface elevation anywhere inside D05 Canyon Gorge. */
export function canyonSurfaceY(E, N) {
  return groundAtEN(E, N);
}

/** Collect 250 m chunk placement inventory for D05 budget validation. */
export function getCanyonChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  for (const cw of D05_CANYON.cableways) {
    add(cw.from[0], cw.from[1]);
    add(cw.to[0], cw.to[1]);
    add((cw.from[0] + cw.to[0]) * 0.5, (cw.from[1] + cw.to[1]) * 0.5);
  }
  for (const arch of D05_CANYON.gantryArches) add(arch.E, arch.N);
  for (const ws of D05_CANYON.workshops) add(ws.E, ws.N);
  for (const tk of D05_CANYON.tanks) add(tk.E, tk.N);
  for (const pl of D05_CANYON.plants) add(pl.E, pl.N);
  for (const n of D05_CANYON.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildCanyonPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'juniper') {
    // Twisted highland juniper with gnarled trunk & tiered foliage pads
    appendCylinder(acc, 0, -0.4, 0, 0.36, 0.24, 2.8, 6, TRUNK);
    appendCylinder(acc, 0.3, 2.0, 0.1, 0.22, 0.14, 2.2, 6, TRUNK);
    appendCylinder(acc, -0.3, 2.4, -0.2, 1.8, 2.3, 1.5, 7, JUNIPER_GREEN);
    appendCylinder(acc, 0.5, 3.5, 0.2, 1.6, 1.9, 1.4, 7, JUNIPER_GREEN);
    appendCylinder(acc, 0.1, 4.6, 0.0, 1.3, 0.4, 1.1, 7, JUNIPER_GREEN);
  } else if (kind === 'scrub') {
    // Low sun-baked canyon sage/scrub cluster
    appendCylinder(acc, 0, -0.3, 0, 1.4, 1.9, 1.1, 7, SCRUB_GREEN);
    appendCylinder(acc, 0.7, -0.2, 0.5, 0.9, 1.2, 0.9, 6, JUNIPER_GREEN);
    appendCylinder(acc, -0.6, -0.2, -0.4, 0.85, 1.1, 0.85, 6, SCRUB_GREEN);
  } else {
    // Slender gorge cypress
    appendCylinder(acc, 0, -0.4, 0, 0.28, 0.18, 2.2, 6, TRUNK);
    appendCylinder(acc, 0, 1.5, 0, 1.05, 1.2, 3.2, 7, CYPRESS_GREEN);
    appendCylinder(acc, 0, 4.7, 0, 1.18, 0.72, 3.8, 7, CYPRESS_GREEN);
    appendCylinder(acc, 0, 8.5, 0, 0.72, 0.08, 2.8, 7, CYPRESS_GREEN);
  }
  return finalizeAcc(acc);
}

function buildGondolaGeometry() {
  const acc = makeAcc();
  // Top trolley wheels & hanger arm hanging from y = 0 down to y = -5.5 m
  appendBox(acc, 0, -0.1, 0, 1, 0, 2.4, 0.55, 0.75, PAL.darkIron);
  appendBox(acc, 0, -1.65, 0, 1, 0, 0.38, 2.9, 0.38, PAL.darkIron);
  appendBox(acc, 0, -3.1, 0, 1, 0, 4.2, 0.45, 2.5, PAL.darkIron);
  // Gondola cargo cabin (tinted per-instance via instanceColor!)
  appendBox(acc, 0, -4.45, 0, 1, 0, 4.0, 2.35, 2.3, WHITE);
  // Cabin side observation window band & bottom ore hopper frame
  appendBox(acc, 0, -4.1, 0, 1, 0, 3.4, 0.85, 2.42, DARK_BAY);
  appendBox(acc, 0, -5.75, 0, 1, 0, 3.5, 0.42, 2.0, PAL.darkIron);
  return finalizeAcc(acc);
}

/**
 * Build Stage D5 — Canyon Workshop Gorge:
 *  - High-detail Canyon Gorge group (<1750 m, 8 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1750 m)
 *  - 6 animated overhead cargo gondolas + 14 patrolling canyon mechanics
 */
export function build5kmCanyonDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D05_CanyonGorge';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D05_CanyonGorge_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. 18 Cliffside & Gorge-Floor Stilt Workshops + 4 Industrial Tanks (1 draw)
  // --------------------------------------------------------------------------
  const wsAcc = makeAcc();

  for (const ws of D05_CANYON.workshops) {
    const w = map5kmToWorld(ws.E, ws.N);
    const yaw = ws.yaw || 0;
    const dirX = Math.cos(yaw), dirZ = Math.sin(yaw);
    const rx = -dirZ, rz = dirX;
    const hw = ws.w * 0.5;
    const hd = ws.d * 0.5;

    // Sample all 4 corners + center: embed the uphill rear edge cleanly into the canyon cliff
    // while sturdy cross-braced iron stilts & a sandstone plinth support the cantilevered downhill side!
    const centerY = getTerrainHeight5km(w.x, w.z);
    let maxCornerY = centerY;
    let minCornerY = centerY;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = w.x + dirX * sx * (hw * 0.9) + rx * sz * (hd * 0.9);
        const cz = w.z + dirZ * sx * (hw * 0.9) + rz * sz * (hd * 0.9);
        const cy = getTerrainHeight5km(cx, cz);
        if (cy > maxCornerY) maxCornerY = cy;
        if (cy < minCornerY) minCornerY = cy;
      }
    }
    const deckY = Math.max(centerY + 0.9, maxCornerY - 2.6);
    const dropM = Math.max(2.5, deckY - minCornerY);
    const stiltDepth = Math.max(14, dropM + 10);

    const wallCol = PAL[ws.wall] || PAL.sandstoneWall;
    const roofCol = PAL[ws.roof] || PAL.rustSteel;

    // Heavy timber/iron trestle deck & projecting canyon catwalk apron
    appendBox(wsAcc, w.x, deckY - 0.45, w.z, dirX, dirZ, ws.w + 2.8, 0.9, ws.d + 3.2, PAL.timber);
    appendBox(wsAcc, w.x, deckY - 0.95, w.z, dirX, dirZ, ws.w + 1.8, 0.55, ws.d + 1.8, PAL.darkIron);
    // Solid sandstone retaining plinth anchoring the core into the canyon rock
    const plinthH = Math.min(7.5, Math.max(3.5, dropM * 0.45 + 2.5));
    appendBox(wsAcc, w.x, deckY - 1.1 - plinthH * 0.5, w.z, dirX, dirZ, ws.w * 0.62, plinthH, ws.d * 0.62, CONCRETE);

    // 6 Heavy Rock-Anchored Steel Stilt Columns with ground-level concrete footing piers
    const colOffsets = [-0.45, 0, 0.45];
    for (const fx of colOffsets) {
      for (const fz of [-0.44, 0.44]) {
        const lx = w.x + dirX * (fx * ws.w) + rx * (fz * ws.d);
        const lz = w.z + dirZ * (fx * ws.w) + rz * (fz * ws.d);
        const footY = getTerrainHeight5km(lx, lz);
        appendBox(wsAcc, lx, deckY - stiltDepth * 0.5 - 0.5, lz, dirX, dirZ, 1.15, stiltDepth, 1.15, PAL.darkIron);
        // Concrete pier anchor right where the steel stilt enters the rock
        if (deckY - footY > 1.2) {
          appendBox(wsAcc, lx, footY - 0.6, lz, dirX, dirZ, 2.2, 3.6, 2.2, CONCRETE);
        }
      }
    }
    // Cross-bracing steel struts under trestle deck
    const braceDrop = Math.min(10.5, Math.max(3.8, dropM + 1.2));
    for (const fz of [-0.44, 0.44]) {
      const xA = w.x + dirX * (-0.45 * ws.w) + rx * (fz * ws.d);
      const zA = w.z + dirZ * (-0.45 * ws.w) + rz * (fz * ws.d);
      const xB = w.x + dirX * (0.45 * ws.w) + rx * (fz * ws.d);
      const zB = w.z + dirZ * (0.45 * ws.w) + rz * (fz * ws.d);
      appendBeam(wsAcc, xA, deckY - 1.0, zA, xB, deckY - braceDrop, zB, 0.5, PAL.timber);
      appendBeam(wsAcc, xB, deckY - 1.0, zB, xA, deckY - braceDrop, zA, 0.5, PAL.timber);
    }

    // Main workshop hall walls
    appendBox(wsAcc, w.x, deckY + ws.h * 0.5, w.z, dirX, dirZ, ws.w, ws.h, ws.d, wallCol);
    // Clerestory dark iron workshop ribbon & double garage bay door facing the gorge
    appendBox(wsAcc, w.x, deckY + ws.h * 0.78, w.z, dirX, dirZ, ws.w + 0.35, 1.35, ws.d + 0.35, DARK_BAY);
    appendBox(
      wsAcc,
      w.x + rx * (hd + 0.18),
      deckY + 2.9,
      w.z + rz * (hd + 0.18),
      dirX,
      dirZ,
      ws.w * 0.44,
      5.2,
      0.4,
      DARK_BAY,
    );
    appendBox(
      wsAcc,
      w.x - rx * (hd + 0.18),
      deckY + 2.9,
      w.z - rz * (hd + 0.18),
      dirX,
      dirZ,
      ws.w * 0.44,
      5.2,
      0.4,
      DARK_BAY,
    );
    // Warm amber workshop doorway lamps
    for (const side of [-1, 1]) {
      appendBox(
        wsAcc,
        w.x + rx * side * (hd + 0.45),
        deckY + 6.0,
        w.z + rz * side * (hd + 0.45),
        dirX,
        dirZ,
        2.2,
        0.55,
        0.55,
        PAL.amberLight,
      );
    }

    // Stepped corrugated industrial pitched roof + skylight ridge monitor
    appendBox(wsAcc, w.x, deckY + ws.h + 0.45, w.z, dirX, dirZ, ws.w + 1.6, 0.9, ws.d + 1.8, roofCol);
    appendBox(wsAcc, w.x, deckY + ws.h + 1.35, w.z, dirX, dirZ, ws.w * 0.96, 1.1, ws.d * 0.68, roofCol);
    appendBox(wsAcc, w.x, deckY + ws.h + 2.25, w.z, dirX, dirZ, ws.w * 0.88, 0.9, ws.d * 0.34, PAL.darkIron);

    // Tall iron forge smokestack chimney
    const chX = w.x + dirX * (hw * 0.36) - rx * (hd * 0.28);
    const chZ = w.z + dirZ * (hw * 0.36) - rz * (hd * 0.28);
    appendCylinder(wsAcc, chX, deckY + ws.h + 1.0, chZ, 0.95, 0.72, 6.2, 8, PAL.darkIron);
    appendCylinder(wsAcc, chX, deckY + ws.h + 7.2, chZ, 1.15, 1.15, 0.55, 8, PAL.rustSteel);

    // Distant silhouette proxy block for this workshop
    appendBox(proxyAcc, w.x, deckY + ws.h * 0.5, w.z, dirX, dirZ, ws.w, ws.h + 2.5, ws.d, roofCol);
    appendBox(proxyAcc, w.x, deckY - 6.0, w.z, dirX, dirZ, ws.w * 0.85, 12.0, ws.d * 0.85, PAL.timber);
  }

  // 4 Cylindrical Industrial Oil/Water Storage Tanks
  for (const tk of D05_CANYON.tanks) {
    const w = map5kmToWorld(tk.E, tk.N);
    const baseY = getTerrainHeight5km(w.x, w.z);
    const col = PAL[tk.color] || PAL.weatheredTeal;
    // Deep concrete pad & 4 steel legs
    appendCylinder(wsAcc, w.x, baseY - 6.0, w.z, tk.r + 0.8, tk.r + 0.6, 6.8, 10, CONCRETE);
    appendCylinder(wsAcc, w.x, baseY + 0.8, w.z, tk.r, tk.r, tk.h, 12, col);
    appendCylinder(wsAcc, w.x, baseY + 0.8 + tk.h, w.z, tk.r * 1.03, tk.r * 0.3, 1.4, 12, PAL.darkIron);
    appendCylinder(wsAcc, w.x, baseY + 0.8 + tk.h * 0.45, w.z, tk.r + 0.14, tk.r + 0.14, 0.45, 12, PAL.darkIron);
    appendCylinder(proxyAcc, w.x, baseY, w.z, tk.r, tk.r, tk.h + 1.5, 8, col);
  }

  const wsMesh = new THREE.Mesh(
    finalizeAcc(wsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.18 }),
  );
  wsMesh.name = 'Canyon5km_Workshops';
  wsMesh.castShadow = true;
  wsMesh.receiveShadow = true;
  detailGroup.add(wsMesh);

  // --------------------------------------------------------------------------
  // 2. 3 Overhead Canyon Cableways (6 Cliff Pylons + Catenary Cables) & 2 Gantry Arches (1 draw)
  // --------------------------------------------------------------------------
  const cableAcc = makeAcc();
  const cableMeta = [];

  for (const cw of D05_CANYON.cableways) {
    const w0 = map5kmToWorld(cw.from[0], cw.from[1]);
    const w1 = map5kmToWorld(cw.to[0], cw.to[1]);
    const y0 = getTerrainHeight5km(w0.x, w0.z);
    const y1 = getTerrainHeight5km(w1.x, w1.z);
    const dx = w1.x - w0.x;
    const dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const rx = -dirZ, rz = dirX;
    const pH = cw.pylonHeight;
    const accentCol = PAL[cw.gondolaColor] || PAL.ochreMetal;

    cableMeta.push({ cw, length: len });

    // Build grounded West & East Cliff-Rim Lattice Steel Ropeway Pylon Towers
    for (const [wx, wy, wz] of [
      [w0.x, y0, w0.z],
      [w1.x, y1, w1.z],
    ]) {
      // Concrete foundation anchor plunging -7 m into cliff rock
      appendBox(cableAcc, wx, wy - 3.2, wz, dirX, dirZ, 6.2, 7.6, 8.4, CONCRETE);
      // 4 battered steel lattice legs tapering from base to cross-arm head
      const bL = 2.4, bW = 3.5;
      const tL = 1.0, tW = 2.2;
      const cornersBase = [
        [wx - dirX * bL - rx * bW, wy, wz - dirZ * bL - rz * bW],
        [wx + dirX * bL - rx * bW, wy, wz + dirZ * bL - rz * bW],
        [wx + dirX * bL + rx * bW, wy, wz + dirZ * bL + rz * bW],
        [wx - dirX * bL + rx * bW, wy, wz - dirZ * bL + rz * bW],
      ];
      const cornersTop = [
        [wx - dirX * tL - rx * tW, wy + pH, wz - dirZ * tL - rz * tW],
        [wx + dirX * tL - rx * tW, wy + pH, wz + dirZ * tL - rz * tW],
        [wx + dirX * tL + rx * tW, wy + pH, wz + dirZ * tL + rz * tW],
        [wx - dirX * tL + rx * tW, wy + pH, wz - dirZ * tL + rz * tW],
      ];
      for (let i = 0; i < 4; i++) {
        const a = cornersBase[i], b = cornersTop[i];
        appendBeam(cableAcc, a[0], a[1], a[2], b[0], b[1], b[2], 0.72, PAL.darkIron);
      }
      // 3 horizontal truss tiers + diagonal X-bracing
      for (let tier = 1; tier <= 3; tier++) {
        const f = tier / 3.4;
        const hL = bL + (tL - bL) * f;
        const hW = bW + (tW - bW) * f;
        const hy = wy + pH * f;
        appendBox(cableAcc, wx, hy, wz, dirX, dirZ, hL * 2.1, 0.55, hW * 2.1, PAL.darkIron);
      }
      // Wide upper steel sheave cross-arm & twin pulley wheels + amber beacon
      appendBox(cableAcc, wx, wy + pH + 0.4, wz, dirX, dirZ, 2.2, 1.5, 13.5, accentCol);
      for (const side of [-5.2, 5.2]) {
        appendBox(cableAcc, wx + rx * side, wy + pH + 0.1, wz + rz * side, dirX, dirZ, 3.0, 2.2, 0.85, PAL.darkIron);
      }
      appendBox(cableAcc, wx, wy + pH + 2.2, wz, dirX, dirZ, 1.3, 1.3, 1.3, PAL.amberLight);

      // Proxy pylon tower
      appendBox(proxyAcc, wx, wy + pH * 0.5, wz, dirX, dirZ, 3.8, pH + 2, 5.4, PAL.darkIron);
      appendBox(proxyAcc, wx, wy + pH + 0.5, wz, dirX, dirZ, 2.6, 1.8, 13.0, accentCol);
    }

    // Twin sagging catenary steel carrier cables spanning across the gorge (-5.2 m and +5.2 m tracks)
    const segs = 16;
    for (const side of [-5.2, 5.2]) {
      let prev = sampleCablewayPoint(cw, 0, side);
      for (let s = 1; s <= segs; s++) {
        const cur = sampleCablewayPoint(cw, s / segs, side);
        appendBeam(cableAcc, prev.x, prev.y, prev.z, cur.x, cur.y, cur.z, 0.44, PAL.darkIron);
        if (side > 0 && s % 2 === 0) {
          // Proxy cable arc (coarser 8 segments on one side so distant aerial view shows the iconic cross-canyon wires!)
          const pPrev = sampleCablewayPoint(cw, (s - 2) / segs, 0);
          const pCur = sampleCablewayPoint(cw, s / segs, 0);
          appendBeam(proxyAcc, pPrev.x, pPrev.y, pPrev.z, pCur.x, pCur.y, pCur.z, 0.85, PAL.darkIron);
        }
        prev = cur;
      }
    }
  }

  // 2 Overhead Steel Gantry Arches spanning canyon_gorge_arterial
  for (const arch of D05_CANYON.gantryArches) {
    const w = map5kmToWorld(arch.E, arch.N);
    const roadY = getTerrainHeight5km(w.x, w.z);
    const yaw = arch.yaw || 0;
    // dirX/dirZ points across the road span; rx/rz points along the road
    const dirX = Math.cos(yaw), dirZ = Math.sin(yaw);
    const halfSpan = arch.span * 0.5;
    const h = arch.height;

    const pLeftX = w.x - dirX * halfSpan;
    const pLeftZ = w.z - dirZ * halfSpan;
    const pRightX = w.x + dirX * halfSpan;
    const pRightZ = w.z + dirZ * halfSpan;
    const yLeft = getTerrainHeight5km(pLeftX, pLeftZ);
    const yRight = getTerrainHeight5km(pRightX, pRightZ);
    const topY = Math.max(roadY, yLeft, yRight) + h;

    // Grounded Left & Right steel lattice portal towers (extending -8 m into ground)
    for (const [px, py, pz] of [
      [pLeftX, yLeft, pLeftZ],
      [pRightX, yRight, pRightZ],
    ]) {
      const colH = topY - (py - 8.0);
      appendBox(cableAcc, px, py - 8.0 + colH * 0.5, pz, dirX, dirZ, 2.6, colH, 3.4, PAL.darkIron);
      appendBox(cableAcc, px, py - 2.5, pz, dirX, dirZ, 4.0, 6.2, 4.8, CONCRETE);
      appendBox(proxyAcc, px, roadY + h * 0.5, pz, dirX, dirZ, 2.8, h, 3.4, PAL.darkIron);
    }

    // Overhead steel truss bridge beam spanning canyon_gorge_arterial
    appendBox(cableAcc, w.x, topY - 1.4, w.z, dirX, dirZ, arch.span + 4.4, 2.4, 2.6, PAL.rustSteel);
    appendBox(cableAcc, w.x, topY + 0.6, w.z, dirX, dirZ, arch.span + 4.8, 1.0, 3.0, PAL.darkIron);
    // Warm amber workshop gantry signage & overhead floodlamps
    appendBox(cableAcc, w.x, topY - 1.4, w.z, dirX, dirZ, 11.0, 1.4, 2.9, PAL.ochreMetal);
    for (const off of [-6.5, 0, 6.5]) {
      appendBox(cableAcc, w.x + dirX * off, topY - 2.75, w.z + dirZ * off, dirX, dirZ, 1.2, 0.5, 1.2, PAL.amberLight);
    }
    appendBox(proxyAcc, w.x, topY - 1.0, w.z, dirX, dirZ, arch.span + 4, 2.6, 2.8, PAL.rustSteel);
  }

  const cableMesh = new THREE.Mesh(
    finalizeAcc(cableAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.42 }),
  );
  cableMesh.name = 'Canyon5km_CablewaysAndArches';
  cableMesh.castShadow = true;
  cableMesh.receiveShadow = true;
  detailGroup.add(cableMesh);

  // --------------------------------------------------------------------------
  // 3. 6 Animated Suspended Industrial Ore/Cargo Gondolas (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const gondolaSpecs = [];
  for (let i = 0; i < cableMeta.length; i++) {
    const { cw, length } = cableMeta[i];
    gondolaSpecs.push({ cw, length, side: -5.2, dir: 1, phase: (i * 0.31) % 1 });
    gondolaSpecs.push({ cw, length, side: 5.2, dir: -1, phase: (i * 0.31 + 0.5) % 1 });
  }
  const gondolaInst = new THREE.InstancedMesh(
    buildGondolaGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.3 }),
    gondolaSpecs.length,
  );
  gondolaInst.name = 'Canyon5km_Gondolas';
  gondolaInst.castShadow = true;

  const tmpColor = new THREE.Color();
  gondolaSpecs.forEach((g, idx) => {
    const hex = D05_CANYON.palette[g.cw.gondolaColor] || '#c98b3e';
    tmpColor.set(hex);
    gondolaInst.setColorAt(idx, tmpColor);
  });
  if (gondolaInst.instanceColor) gondolaInst.instanceColor.needsUpdate = true;
  detailGroup.add(gondolaInst);

  // --------------------------------------------------------------------------
  // 4. 40 Instanced Rugged Canyon Flora (Junipers, Scrub Bushes, Cypresses — 3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { juniper: [], scrub: [], cypress: [] };
  for (const pl of D05_CANYON.plants) (plantsByKind[pl.kind] || plantsByKind.juniper).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildCanyonPlantGeometry(kind), plantMat, list.length);
    inst.name = `Canyon5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = getTerrainHeight5km(w.x, w.z);
      dummy.position.set(w.x, y - 0.15, w.z);
      dummy.rotation.set(0, (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 5. 14 Live Patrolling Canyon Mechanics & Ropeway Engineers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D05_CANYON.npcs.length;
  const skin = new THREE.Color('#d6a47e').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.52, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  // Mechanic hard-hat cap
  appendCylinder(bodyAcc, 0, 1.82, 0, 0.21, 0.18, 0.13, 7, PAL.amberLight);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 }),
    npcCount,
  );
  npcBodyInst.name = 'Canyon5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Canyon5km_NPCs_Legs';

  D05_CANYON.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#c98b3e');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#363b40');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 6. Single-Draw Distant Canyon Gorge Silhouette Proxy (>1750 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.22 }),
  );
  proxyMesh.name = 'Canyon5km_DistantProxy';
  proxyMesh.visible = false;

  root.add(detailGroup);
  root.add(proxyMesh);

  function update(elapsed, cameraPos = null) {
    let showDetail = true;
    if (cameraPos) {
      const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
      showDetail = dist < 1750 && cameraPos.y < 1450;
    }
    detailGroup.visible = showDetail;
    proxyMesh.visible = !showDetail;
    if (!showDetail) return;

    // Animate 6 suspended cableway gondolas gliding smoothly across the canyon chasm
    for (let i = 0; i < gondolaSpecs.length; i++) {
      const g = gondolaSpecs[i];
      const period = (g.length * 2) / (g.cw.speedMps || 14);
      const cyc = ((elapsed / period + g.phase) % 1 + 1) % 1;
      const forward = cyc < 0.5;
      let rawT = forward ? cyc * 2 : (1 - cyc) * 2;
      if (g.dir < 0) rawT = 1 - rawT;
      // Keep gondolas inside [0.06, 0.94] so they stop cleanly beside cliff pylons
      const t = 0.06 + rawT * 0.88;
      const pt = sampleCablewayPoint(g.cw, t, g.side);
      const yaw = Math.atan2(pt.dirX, pt.dirZ) - Math.PI * 0.5;
      const sway = Math.sin(elapsed * 1.4 + i * 1.7) * 0.045;

      dummy.position.set(pt.x, pt.y, pt.z);
      dummy.rotation.set(sway, yaw, Math.cos(elapsed * 1.1 + i) * 0.025, 'YXZ');
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      gondolaInst.setMatrixAt(i, dummy.matrix);
    }
    gondolaInst.instanceMatrix.needsUpdate = true;

    // Animate 14 patrolling canyon mechanics & ropeway engineers
    for (let i = 0; i < npcCount; i++) {
      const n = D05_CANYON.npcs[i];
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
      const y = canyonSurfaceY(E, N);
      const dE = (bE - aE) * (out ? 1 : -1);
      const dN = (bN - aN) * (out ? 1 : -1);
      const yaw = Math.atan2(dE, -dN);
      const strideBob = Math.abs(Math.sin(elapsed * 6.2 + i)) * 0.06;

      dummy.position.set(w.x, y + strideBob, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(Math.sin(elapsed * 6.2 + i) * 0.14, yaw, 0, 'YXZ');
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
      cableways: D05_CANYON.cableways.length,
      gondolas: gondolaSpecs.length,
      gantryArches: D05_CANYON.gantryArches.length,
      workshops: D05_CANYON.workshops.length,
      tanks: D05_CANYON.tanks.length,
      plants: D05_CANYON.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D05 Canyon Gorge workshops, gantry arches & cross-canyon cableways onto the 5 km map. */
export function draw5kmCanyonOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Workshop footprints
  ctx.fillStyle = '#9e4d31';
  for (const ws of D05_CANYON.workshops) {
    const w = Math.max(2.2, (ws.w / WORLD_5KM) * sizePx);
    const d = Math.max(1.8, (ws.d / WORLD_5KM) * sizePx);
    ctx.fillRect(toU(ws.E) - w * 0.5, toV(ws.N) - d * 0.5, w, d);
  }
  // Cross-canyon overhead cableways
  ctx.strokeStyle = '#f2b84b';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([3, 2]);
  for (const cw of D05_CANYON.cableways) {
    ctx.beginPath();
    ctx.moveTo(toU(cw.from[0]), toV(cw.from[1]));
    ctx.lineTo(toU(cw.to[0]), toV(cw.to[1]));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** Lazy-unlocked procedural Canyon Gorge soundscape (echoing canyon wind + distant anvil clinks + pulley hum). */
export function createCanyon5kmAudio() {
  let ctx = null;
  let windGain = null;
  let humGain = null;
  let anvilTimer = 3.5;
  const centerW = map5kmToWorld(CX, CY);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      // Echoing gorge wind bandpass noise
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 2.4;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      src.connect(bp).connect(windGain).connect(ctx.destination);
      src.start();

      // Subtle overhead ropeway pulley drone
      const hum = ctx.createOscillator();
      hum.type = 'triangle';
      hum.frequency.value = 92;
      humGain = ctx.createGain();
      humGain.gain.value = 0;
      hum.connect(humGain).connect(ctx.destination);
      hum.start();
    } catch {
      ctx = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
  }

  function update(dt, cameraPos) {
    if (!ctx || !windGain || !humGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 900);
    windGain.gain.setTargetAtTime(proximity * 0.055, ctx.currentTime, 0.16);
    humGain.gain.setTargetAtTime(proximity * 0.012, ctx.currentTime, 0.2);

    anvilTimer -= dt;
    if (proximity > 0.22 && anvilTimer <= 0) {
      anvilTimer = 3.8 + Math.random() * 5.2;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1180 + Math.random() * 260, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.35);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018 * proximity, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.7);
    }
  }

  return { update };
}
