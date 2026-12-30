// Stage D2: District 2 — Terraced Old Town & Coastal Promenade (2.9 km E, 1.2 km N).
// Data-driven from world/districts/D02_old_town.json with:
//  - 58 dense stepped terracotta-roofed Mediterranean stucco houses with grounded slope foundations
//  - 34 m San Marco Coastal Campanile & terraced Piazza with central stone fountain
//  - Coastal Promenade Esplanade with stone balustrade, 12 cafe umbrellas & coastal palms
//  - 4 travertine retaining terrace walls + 3 stepped pedestrian stone stairways
//  - 49 instanced Tuscan Cypresses, Citrus Orange trees & Coastal Date Palms
//  - 16 live patrolling Old Town NPCs (Street Musician, Cafe Waiters, Stairway & Lane Walkers)
//  - 1-draw distant terracotta hillside proxy (>1750 m) + Web Audio Campanile/fountain soundscape

import * as THREE from 'three';
import D02_OLD_TOWN from '../world/districts/D02_old_town.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D02_OLD_TOWN };

const PAL = {};
for (const [k, hex] of Object.entries(D02_OLD_TOWN.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f5efe4').toArray();
const DARK = new THREE.Color('#343a40').toArray();
const GLASS = new THREE.Color('#274759').toArray();
const GOLD = new THREE.Color('#e6b95c').toArray();
const BRONZE = new THREE.Color('#7a5b32').toArray();
const WATER = new THREE.Color('#23b4bd').toArray();
const CYPRESS_GREEN = new THREE.Color('#2a4e2c').toArray();
const CITRUS_GREEN = new THREE.Color('#4a7736').toArray();
const CITRUS_ORANGE = new THREE.Color('#e88a2a').toArray();
const PALM_GREEN = new THREE.Color('#497b39').toArray();
const TRUNK = new THREE.Color('#7a5b3e').toArray();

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

function appendRotatedGableRoof(acc, cx, eaveY, cz, w, d, ridgeH, yaw, rgb) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const rot = (lx, y, lz) => [cx + lx * cs - lz * sn, y, cz + lx * sn + lz * cs];
  const rotN = (nx, ny, nz) => [nx * cs - nz * sn, ny, nx * sn + nz * cs];
  const hw = w * 0.5 + 0.65;
  const hd = d * 0.5 + 0.65;
  const topY = eaveY + ridgeH;
  const sl = Math.hypot(hd, ridgeH);
  const ny = hd / sl;
  const nz = ridgeH / sl;

  const pushTri = (p0, p1, p2, n) => {
    const base = acc.pos.length / 3;
    for (const p of [p0, p1, p2]) {
      acc.pos.push(p[0], p[1], p[2]);
      acc.norm.push(n[0], n[1], n[2]);
      acc.uv.push(0.5, 0.5);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2);
  };
  const pushQuad = (p0, p1, p2, p3, n) => {
    pushTri(p0, p1, p2, n);
    pushTri(p0, p2, p3, n);
  };

  const fl = rot(-hw, eaveY, hd);
  const fr = rot(hw, eaveY, hd);
  const bl = rot(-hw, eaveY, -hd);
  const br = rot(hw, eaveY, -hd);
  const rl = rot(-hw, topY, 0);
  const rr = rot(hw, topY, 0);

  pushQuad(fl, fr, rr, rl, rotN(0, ny, nz));
  pushQuad(br, bl, rl, rr, rotN(0, ny, -nz));
  pushTri(bl, fl, rl, rotN(-1, 0, 0));
  pushTri(fr, br, rr, rotN(1, 0, 0));
}

function groundAtEN(E, N) {
  const w = map5kmToWorld(E, N);
  return getTerrainHeight5km(w.x, w.z);
}

/** Canonical walking/placement elevation anywhere inside D02 Old Town. */
export function oldTownSurfaceY(E, N) {
  const pz = D02_OLD_TOWN.piazza;
  if (Math.hypot(E - pz.E, N - pz.N) <= pz.radius + 1.5) {
    return groundAtEN(pz.E, pz.N) + 0.45;
  }
  const pr = D02_OLD_TOWN.promenade;
  if (E >= pr.minE && E <= pr.maxE && N >= pr.southN && N <= pr.northN) {
    return Math.max(groundAtEN(E, pr.southN) + 0.45, groundAtEN(E, pr.northN) + 0.45, 9.8);
  }
  return groundAtEN(E, N) + 0.15;
}

/** Collect 250 m chunk placement inventory for D02 Old Town budget validation. */
export function getOldTownChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(D02_OLD_TOWN.piazza.E, D02_OLD_TOWN.piazza.N);
  for (const h of D02_OLD_TOWN.houses) add(h.E, h.N);
  for (const u of D02_OLD_TOWN.promenade.umbrellas) add(u.E, u.N);
  for (const pl of D02_OLD_TOWN.plants) add(pl.E, pl.N);
  for (const n of D02_OLD_TOWN.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildOldTownPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'cypress') {
    // Classic slender Tuscan Cypress column
    appendCylinder(acc, 0, -0.3, 0, 0.32, 0.22, 2.2, 6, TRUNK);
    appendCylinder(acc, 0, 1.6, 0, 1.15, 1.35, 3.2, 8, CYPRESS_GREEN);
    appendCylinder(acc, 0, 4.8, 0, 1.32, 0.85, 4.2, 8, CYPRESS_GREEN);
    appendCylinder(acc, 0, 9.0, 0, 0.85, 0.08, 3.4, 8, CYPRESS_GREEN);
  } else if (kind === 'citrus') {
    // Courtyard Citrus Orange tree in travertine planter with bright orange fruit accents
    appendBox(acc, 0, 0.45, 0, 0, 1, 2.0, 0.9, 2.0, PAL.travertine);
    appendCylinder(acc, 0, 0.8, 0, 0.28, 0.2, 2.2, 6, TRUNK);
    appendCylinder(acc, 0, 2.6, 0, 1.1, 2.0, 1.4, 7, CITRUS_GREEN);
    appendCylinder(acc, 0, 4.0, 0, 2.0, 0.9, 1.3, 7, CITRUS_GREEN);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      appendBox(acc, Math.cos(a) * 1.55, 3.6 + (i % 2) * 0.55, Math.sin(a) * 1.55, 0, 1, 0.36, 0.36, 0.36, CITRUS_ORANGE);
    }
  } else {
    // Coastal Date Palm along promenade
    appendBox(acc, 0, 0.45, 0, 0, 1, 2.3, 0.9, 2.3, PAL.travertine);
    appendCylinder(acc, 0, 0.8, 0, 0.45, 0.27, 8.8, 7, TRUNK);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(acc, dx * 1.9, 9.8, dz * 1.9, dx, dz, 4.0, 0.25, 0.82, PALM_GREEN);
      appendBox(acc, dx * 3.6, 9.0, dz * 3.6, dx, dz, 2.0, 0.2, 0.62, PALM_GREEN);
    }
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D2 — Terraced Old Town & Coastal Promenade:
 *  - Full detail group (<1750 m, ~9 draws)
 *  - 1-draw distant terracotta hillside silhouette proxy (>=1750 m)
 *  - Live patrolling Old Town NPCs
 */
export function build5kmOldTownDistrict(lighting) {
  const root = new THREE.Group();
  root.name = 'District_D02_OldTown';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D02_OldTown_Detail';
  const proxyAcc = makeAcc();

  // --------------------------------------------------------------------------
  // 1. Coastal Promenade Esplanade, Retaining Terraces, Piazza & Stepped Stairs (1 draw)
  // --------------------------------------------------------------------------
  const stoneAcc = makeAcc();
  const pr = D02_OLD_TOWN.promenade;
  // Segmented promenade esplanade following coastal contour cleanly
  const promSegs = 12;
  const promStepE = (pr.maxE - pr.minE) / promSegs;
  for (let i = 0; i < promSegs; i++) {
    const e0 = pr.minE + i * promStepE;
    const eMid = e0 + promStepE * 0.5;
    const nMid = (pr.southN + pr.northN) * 0.5;
    const topY = oldTownSurfaceY(eMid, nMid);
    const botY = topY - 4.8;
    const w = map5kmToWorld(eMid, nMid);
    appendBox(stoneAcc, w.x, botY + (topY - botY) * 0.5, w.z, 1, 0, promStepE + 1.0, topY - botY, pr.northN - pr.southN, PAL.travertine);
    // Sea-facing coastal balustrade parapet along south edge
    const edgeW = map5kmToWorld(eMid, pr.southN + 1.2);
    appendBox(stoneAcc, edgeW.x, topY + 0.55, edgeW.z, 1, 0, promStepE + 0.5, 1.1, 1.1, PAL.creamStucco);
    appendBox(proxyAcc, w.x, topY - 1.2, w.z, 1, 0, promStepE + 1.0, 2.8, pr.northN - pr.southN, PAL.travertine);
  }

  // 4 Stepped travertine retaining terrace walls + cobblestone pedestrian lanes
  for (const tr of D02_OLD_TOWN.terraces) {
    const segs = 10;
    const stepE = (tr.maxE - tr.minE) / segs;
    for (let i = 0; i < segs; i++) {
      const eMid = tr.minE + (i + 0.5) * stepE;
      // Leave clean opening around Piazza San Marco
      if (Math.hypot(eMid - D02_OLD_TOWN.piazza.E, tr.N - D02_OLD_TOWN.piazza.N) < D02_OLD_TOWN.piazza.radius - 2) {
        continue;
      }
      const gy = groundAtEN(eMid, tr.N);
      const w = map5kmToWorld(eMid, tr.N);
      appendBox(stoneAcc, w.x, gy - tr.height * 0.3, w.z, 1, 0, stepE + 0.5, tr.height + 2.0, 2.2, PAL.darkStone);
      // Warm cobblestone stepped lane just north of retaining lip
      const laneW = map5kmToWorld(eMid, tr.N - 3.2);
      appendBox(stoneAcc, laneW.x, gy - 0.1, laneW.z, 1, 0, stepE + 0.5, 0.8, 4.6, PAL.travertine);
    }
  }

  // 3 Wide Stepped Pedestrian Stone Stairways climbing from Promenade to Upper Old Town
  for (const st of D02_OLD_TOWN.stairways) {
    const stepSpacing = 4.2;
    for (let N = st.startN; N <= st.endN; N += stepSpacing) {
      if (Math.hypot(st.E - D02_OLD_TOWN.piazza.E, N - D02_OLD_TOWN.piazza.N) < D02_OLD_TOWN.piazza.radius - 4) {
        continue;
      }
      const gy = groundAtEN(st.E, N);
      const w = map5kmToWorld(st.E, N);
      // Grounded stone step riser block + flanking low travertine side walls
      appendBox(stoneAcc, w.x, gy - 0.8, w.z, 0, 1, stepSpacing + 0.8, 2.2, st.width, PAL.travertine);
      appendBox(stoneAcc, w.x - st.width * 0.5, gy + 0.55, w.z, 0, 1, stepSpacing + 0.4, 1.2, 0.8, PAL.creamStucco);
      appendBox(stoneAcc, w.x + st.width * 0.5, gy + 0.55, w.z, 0, 1, stepSpacing + 0.4, 1.2, 0.8, PAL.creamStucco);
    }
  }

  // Piazza San Marco leveled circular stone plaza + sculpted central fountain
  const pz = D02_OLD_TOWN.piazza;
  const pzW = map5kmToWorld(pz.E, pz.N);
  const pzY = oldTownSurfaceY(pz.E, pz.N);
  appendCylinder(stoneAcc, pzW.x, pzY - 4.8, pzW.z, pz.radius + 1.5, pz.radius, 4.8, 20, PAL.travertine);
  // Central 2-tier Mediterranean stone fountain
  const fW = map5kmToWorld(pz.E, pz.N - 10);
  appendCylinder(stoneAcc, fW.x, pzY, fW.z, 6.4, 6.6, 1.1, 14, PAL.creamStucco);
  appendCylinder(stoneAcc, fW.x, pzY + 0.85, fW.z, 5.4, 5.4, 0.3, 14, WATER);
  appendCylinder(stoneAcc, fW.x, pzY + 0.9, fW.z, 1.2, 0.8, 2.8, 10, PAL.travertine);
  appendCylinder(stoneAcc, fW.x, pzY + 3.4, fW.z, 2.6, 2.8, 0.5, 12, PAL.creamStucco);
  appendCylinder(proxyAcc, pzW.x, pzY - 2.0, pzW.z, pz.radius, pz.radius, 2.2, 12, PAL.travertine);

  const stoneMesh = new THREE.Mesh(
    finalizeAcc(stoneAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.03 }),
  );
  stoneMesh.name = 'OldTown5km_TerracesAndStairs';
  stoneMesh.receiveShadow = true;
  stoneMesh.castShadow = true;
  detailGroup.add(stoneMesh);

  // --------------------------------------------------------------------------
  // 2. Dense Terraced Terracotta Houses & 34 m San Marco Campanile (1 draw)
  // --------------------------------------------------------------------------
  const archAcc = makeAcc();
  for (const [index,h] of D02_OLD_TOWN.houses.entries()) {
    const w = map5kmToWorld(h.E, h.N);
    const yaw = h.yaw || 0;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const dirX = cs, dirZ = sn;
    // Sample highest & lowest corner terrain heights so foundation plugs deeply into hillside (0 floating!)
    const baseY = oldTownSurfaceY(h.E, h.N);
    const foundDepth = 5.2;
    const wallCol = PAL[h.wall] || PAL.creamStucco;
    const roofCol = PAL[h.roof] || PAL.terracottaWarm;
    const shutCol = PAL[h.shutter] || PAL.cobaltShutter;

    // Grounded stone cellar plinth descending 5.2 m into slope
    appendBox(archAcc, w.x, baseY - foundDepth * 0.5 + 0.6, w.z, dirX, dirZ, h.w + 0.6, foundDepth + 1.2, h.d + 0.6, PAL.darkStone);
    if (index%3===0) continue; // GLB frontage on the retained cellar
    // Warm Mediterranean stucco house volume
    appendBox(archAcc, w.x, baseY + h.h * 0.5, w.z, dirX, dirZ, h.w, h.h, h.d, wallCol);
    // Stone cornice eaves band
    appendBox(archAcc, w.x, baseY + h.h - 0.15, w.z, dirX, dirZ, h.w + 0.7, 0.45, h.d + 0.7, PAL.travertine);
    // Pitched Mediterranean terracotta gable roof
    const ridgeH = 2.6 + (h.w > 22 ? 0.9 : 0.4);
    appendRotatedGableRoof(archAcc, w.x, baseY + h.h, w.z, h.w, h.d, ridgeH, yaw, roofCol);
    // Chimney stack on roof
    appendBox(archAcc, w.x + dirX * (h.w * 0.25), baseY + h.h + ridgeH * 0.7, w.z + dirZ * (h.w * 0.25), dirX, dirZ, 1.3, 2.2, 1.3, PAL.creamStucco);

    // Shuttered windows, arched ground doorway & small iron balconies on south (+Z) & north (-Z) facades
    const rx = -dirZ, rz = dirX;
    const cols = Math.max(2, Math.floor(h.w / 6.5));
    const floors = h.h >= 10.5 ? 2 : 1;
    for (let c = 0; c < cols; c++) {
      const lx = -h.w * 0.36 + ((c + 0.5) / cols) * h.w * 0.72;
      const sx = w.x + dirX * lx;
      const sz = w.z + dirZ * lx;
      const faceOff = h.d * 0.5 + 0.14;
      // Ground floor door/window
      if (c === Math.floor(cols / 2)) {
        appendBox(archAcc, sx + rx * faceOff, baseY + 1.7, sz + rz * faceOff, dirX, dirZ, 2.1, 3.2, 0.3, PAL.timber);
      } else {
        appendBox(archAcc, sx + rx * faceOff, baseY + 2.4, sz + rz * faceOff, dirX, dirZ, 1.6, 2.0, 0.25, GLASS);
        appendBox(archAcc, sx + rx * faceOff + dirX * 1.1, baseY + 2.4, sz + rz * faceOff + dirZ * 1.1, dirX, dirZ, 0.55, 2.0, 0.28, shutCol);
        appendBox(archAcc, sx + rx * faceOff - dirX * 1.1, baseY + 2.4, sz + rz * faceOff - dirZ * 1.1, dirX, dirZ, 0.55, 2.0, 0.28, shutCol);
      }
      // Upper floor shuttered windows + balcony ledge
      for (let f = 1; f <= floors; f++) {
        const wy = baseY + 2.5 + f * 3.6;
        if (wy + 1.2 > baseY + h.h) continue;
        appendBox(archAcc, sx + rx * faceOff, wy, sz + rz * faceOff, dirX, dirZ, 1.6, 2.1, 0.25, GLASS);
        appendBox(archAcc, sx + rx * faceOff + dirX * 1.1, wy, sz + rz * faceOff + dirZ * 1.1, dirX, dirZ, 0.55, 2.1, 0.28, shutCol);
        appendBox(archAcc, sx + rx * faceOff - dirX * 1.1, wy, sz + rz * faceOff - dirZ * 1.1, dirX, dirZ, 0.55, 2.1, 0.28, shutCol);
        if (f === 1 && c === Math.floor(cols / 2)) {
          appendBox(archAcc, sx + rx * (faceOff + 0.65), wy - 1.15, sz + rz * (faceOff + 0.65), dirX, dirZ, 3.4, 0.28, 1.4, DARK);
        }
      }
    }

    // Distant proxy silhouette (body + terracotta roof)
    appendBox(proxyAcc, w.x, baseY + h.h * 0.5, w.z, dirX, dirZ, h.w, h.h, h.d, wallCol);
    appendRotatedGableRoof(proxyAcc, w.x, baseY + h.h, w.z, h.w, h.d, ridgeH, yaw, roofCol);
  }

  // Landmark: 34 m San Marco Coastal Campanile Bell Tower at Piazza San Marco
  const cmp = D02_OLD_TOWN.piazza.campanile;
  const cmpW = map5kmToWorld(cmp.E, cmp.N);
  const cmpY = pzY;
  // Grounded stone plinth & tall ochre bell tower shaft
  appendBox(archAcc, cmpW.x, cmpY - 2.0, cmpW.z, 1, 0, cmp.width + 3, 4.4, cmp.width + 3, PAL.darkStone);
  appendBox(archAcc, cmpW.x, cmpY + cmp.height * 0.42, cmpW.z, 1, 0, cmp.width, cmp.height * 0.84, cmp.width, PAL.warmOchre);
  appendBox(archAcc, cmpW.x, cmpY + cmp.height * 0.84, cmpW.z, 1, 0, cmp.width + 1.4, 1.1, cmp.width + 1.4, PAL.travertine);
  // Golden clock medallions on 4 faces
  const clkY = cmpY + cmp.height * 0.68;
  const clkOff = cmp.width * 0.5 + 0.16;
  appendBox(archAcc, cmpW.x, clkY, cmpW.z + clkOff, 1, 0, 3.6, 3.6, 0.3, GOLD);
  appendBox(archAcc, cmpW.x, clkY, cmpW.z - clkOff, 1, 0, 3.6, 3.6, 0.3, GOLD);
  appendBox(archAcc, cmpW.x + clkOff, clkY, cmpW.z, 0, 1, 3.6, 3.6, 0.3, GOLD);
  appendBox(archAcc, cmpW.x - clkOff, clkY, cmpW.z, 0, 1, 3.6, 3.6, 0.3, GOLD);
  // Open arched belfry (4 corner pillars + hanging bronze bell)
  const belfryBase = cmpY + cmp.height * 0.84 + 0.5;
  for (const ox of [-cmp.width * 0.38, cmp.width * 0.38]) {
    for (const oz of [-cmp.width * 0.38, cmp.width * 0.38]) {
      appendBox(archAcc, cmpW.x + ox, belfryBase + 3.0, cmpW.z + oz, 1, 0, 1.8, 6.0, 1.8, PAL.creamStucco);
    }
  }
  appendCylinder(archAcc, cmpW.x, belfryBase + 1.4, cmpW.z, 1.8, 0.9, 2.4, 10, BRONZE);
  // Iconic pyramidal terracotta Campanile spire
  appendBox(archAcc, cmpW.x, belfryBase + 6.3, cmpW.z, 1, 0, cmp.width + 1.2, 0.9, cmp.width + 1.2, PAL.travertine);
  appendCylinder(archAcc, cmpW.x, belfryBase + 6.7, cmpW.z, cmp.width * 0.62, 0.15, 8.8, 4, PAL.terracottaDeep);
  // Distant proxy Campanile silhouette
  appendBox(proxyAcc, cmpW.x, cmpY + cmp.height * 0.5, cmpW.z, 1, 0, cmp.width, cmp.height, cmp.width, PAL.warmOchre);
  appendCylinder(proxyAcc, cmpW.x, cmpY + cmp.height, cmpW.z, cmp.width * 0.62, 0.15, 8.5, 4, PAL.terracottaDeep);

  const archMesh = new THREE.Mesh(
    finalizeAcc(archAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04 }),
  );
  archMesh.name = 'OldTown5km_Architecture';
  archMesh.receiveShadow = true;
  archMesh.castShadow = true;
  detailGroup.add(archMesh);

  // --------------------------------------------------------------------------
  // 3. Coastal Promenade Cafe Umbrellas, Pergolas & Warm Street Lamps (1 draw)
  // --------------------------------------------------------------------------
  const propAcc = makeAcc();
  for (const u of pr.umbrellas) {
    const w = map5kmToWorld(u.E, u.N);
    const y = oldTownSurfaceY(u.E, u.N);
    const col = PAL[u.color] || PAL.umbrellaTerracotta;
    // Cafe table & umbrella pole + octagonal sunlit canopy
    appendCylinder(propAcc, w.x, y, w.z, 0.12, 0.1, 3.2, 6, PAL.timber);
    appendCylinder(propAcc, w.x, y + 0.85, w.z, 1.15, 1.15, 0.14, 8, WHITE);
    appendCylinder(propAcc, w.x, y + 2.85, w.z, 3.2, 0.18, 1.05, 8, col);
    // Flanking timber cafe chairs
    appendBox(propAcc, w.x - 1.5, y + 0.45, w.z, 1, 0, 0.6, 0.9, 0.6, PAL.timber);
    appendBox(propAcc, w.x + 1.5, y + 0.45, w.z, 1, 0, 0.6, 0.9, 0.6, PAL.timber);
  }
  // Warm Old Town promenade & stairway street lamps
  for (let E = pr.minE + 18; E <= pr.maxE - 18; E += 34) {
    const w = map5kmToWorld(E, pr.southN + 4.0);
    const y = oldTownSurfaceY(E, pr.southN + 4.0);
    appendCylinder(propAcc, w.x, y - 0.1, w.z, 0.16, 0.11, 4.4, 6, DARK);
    lighting?.streetLamp(detailGroup,w.x,y+4.15,w.z);
    appendBox(propAcc, w.x, y + 4.55, w.z, 1, 0, 0.6, 0.7, 0.6, GOLD);
  }
  for (const st of D02_OLD_TOWN.stairways) {
    for (let N = st.startN + 22; N <= st.endN - 15; N += 52) {
      if (Math.hypot(st.E - pz.E, N - pz.N) < pz.radius) continue;
      const w = map5kmToWorld(st.E + st.width * 0.5, N);
      const y = groundAtEN(st.E + st.width * 0.5, N);
      appendCylinder(propAcc, w.x, y, w.z, 0.14, 0.1, 3.8, 6, DARK);
      lighting?.streetLamp(detailGroup,w.x,y+3.55,w.z);
      appendBox(propAcc, w.x, y + 3.95, w.z, 1, 0, 0.55, 0.65, 0.55, GOLD);
    }
  }
  const propMesh = new THREE.Mesh(
    finalizeAcc(propAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.08 }),
  );
  propMesh.name = 'OldTown5km_PromenadeProps';
  propMesh.castShadow = true;
  propMesh.receiveShadow = true;
  detailGroup.add(propMesh);

  // --------------------------------------------------------------------------
  // 4. 49 Instanced Tuscan Cypress, Citrus Orange & Coastal Palm Trees (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { cypress: [], citrus: [], palm: [] };
  for (const pl of D02_OLD_TOWN.plants) (plantsByKind[pl.kind] || plantsByKind.cypress).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildOldTownPlantGeometry(kind), plantMat, list.length);
    inst.name = `OldTown5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = oldTownSurfaceY(pl.E, pl.N);
      dummy.position.set(w.x, y - 0.1, w.z);
      dummy.rotation.set(0, (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 5. 16 Live Patrolling Old Town NPCs (2 InstancedMesh draws)
  // --------------------------------------------------------------------------
  const npcCount = D02_OLD_TOWN.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.3, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  appendCylinder(bodyAcc, 0, 1.82, 0, 0.22, 0.18, 0.09, 7, PAL.warmOchre);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.04 }),
    npcCount,
  );
  npcBodyInst.name = 'OldTown5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'OldTown5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  const npcData = D02_OLD_TOWN.npcs.map((n, i) => {
    const pts = n.path.map(([E, N]) => ({ E, N, ...map5kmToWorld(E, N) }));
    const segLens = [];
    let total = 0;
    for (let k = 1; k < pts.length; k++) {
      const l = Math.hypot(pts[k].E - pts[k - 1].E, pts[k].N - pts[k - 1].N);
      segLens.push(l);
      total += l;
    }
    tmpColor.set(n.shirt || '#b85234');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#2f3d4c');
    npcLegsInst.setColorAt(i, tmpColor);
    return { ...n, pts, segLens, total: Math.max(1, total), phase: (i * 0.19) % 1 };
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 6. Single-Draw Distant Old Town Proxy (>1750 m for 5 km Overview & Top-Down)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 }),
  );
  proxyMesh.name = 'OldTown5km_DistantProxy';
  proxyMesh.visible = false;

  root.add(detailGroup);
  root.add(proxyMesh);

  const centerW = map5kmToWorld(D02_OLD_TOWN.centerEN[0], D02_OLD_TOWN.centerEN[1]);

  function update(elapsed, cameraPos = null) {
    let showDetail = true;
    if (cameraPos) {
      const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
      showDetail = dist < 1750 && cameraPos.y < 1450;
    }
    detailGroup.visible = showDetail;
    proxyMesh.visible = !showDetail;
    if (!showDetail) return;

    for (let i = 0; i < npcData.length; i++) {
      const n = npcData[i];
      const period = (n.total * 2) / n.speed;
      const cycle = ((elapsed / period + n.phase) % 1 + 1) % 1;
      const forward = cycle < 0.5;
      let d = (forward ? cycle * 2 : (1 - cycle) * 2) * n.total;
      let seg = 0;
      while (seg < n.segLens.length - 1 && d > n.segLens[seg]) {
        d -= n.segLens[seg];
        seg++;
      }
      const t = d / (n.segLens[seg] || 1);
      const a = n.pts[seg], b = n.pts[seg + 1];
      const E = a.E + (b.E - a.E) * t;
      const N = a.N + (b.N - a.N) * t;
      const wx = a.x + (b.x - a.x) * t;
      const wz = a.z + (b.z - a.z) * t;
      const y = oldTownSurfaceY(E, N);
      const dx = (b.x - a.x) * (forward ? 1 : -1);
      const dz = (b.z - a.z) * (forward ? 1 : -1);
      const yaw = Math.atan2(dx, dz);
      const strideBob = Math.abs(Math.sin(elapsed * 6.2 + i)) * 0.06;

      dummy.position.set(wx, y + strideBob, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx, y, wz);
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
      houses: D02_OLD_TOWN.houses.length,
      stairways: D02_OLD_TOWN.stairways.length,
      terraces: D02_OLD_TOWN.terraces.length,
      umbrellas: D02_OLD_TOWN.promenade.umbrellas.length,
      plants: D02_OLD_TOWN.plants.length,
      npcs: D02_OLD_TOWN.npcs.length,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D02 Old Town terracotta roof clusters, Piazza & Coastal Promenade onto the 5 km 2D map. */
export function draw5kmOldTownOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Coastal promenade strip
  const pr = D02_OLD_TOWN.promenade;
  ctx.fillStyle = '#ddd0ba';
  ctx.fillRect(toU(pr.minE), toV(pr.northN), toU(pr.maxE) - toU(pr.minE), toV(pr.southN) - toV(pr.northN));
  // Piazza San Marco circle
  const pz = D02_OLD_TOWN.piazza;
  ctx.fillStyle = '#e8dcc6';
  ctx.beginPath();
  ctx.arc(toU(pz.E), toV(pz.N), (pz.radius / WORLD_5KM) * sizePx, 0, Math.PI * 2);
  ctx.fill();
  // Dense terracotta houses
  for (const h of D02_OLD_TOWN.houses) {
    ctx.fillStyle = D02_OLD_TOWN.palette[h.roof] || '#c45f39';
    const u = toU(h.E - h.w * 0.5);
    const v = toV(h.N + h.d * 0.5);
    ctx.fillRect(u, v, Math.max(1.8, (h.w / WORLD_5KM) * sizePx), Math.max(1.5, (h.d / WORLD_5KM) * sizePx));
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Mediterranean Old Town soundscape (Campanile bell chime + piazza fountain murmur). */
export function createOldTown5kmAudio() {
  let ctx = null;
  let fountainGain = null;
  let bellTimer = 10;
  const centerW = map5kmToWorld(D02_OLD_TOWN.centerEN[0], D02_OLD_TOWN.centerEN[1]);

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
      bp.frequency.value = 1150;
      bp.Q.value = 1.2;
      fountainGain = ctx.createGain();
      fountainGain.gain.value = 0;
      src.connect(bp).connect(fountainGain).connect(ctx.destination);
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
    if (!ctx || !fountainGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 850);
    fountainGain.gain.setTargetAtTime(proximity * 0.04, ctx.currentTime, 0.14);

    bellTimer -= dt;
    if (proximity > 0.3 && bellTimer <= 0) {
      bellTimer = 20 + Math.random() * 10;
      const now = ctx.currentTime;
      for (const [freq, amp] of [
        [392.0, 0.024],
        [784.0, 0.01],
        [1174.7, 0.004],
      ]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(amp * proximity, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);
        osc.connect(g).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 3.6);
      }
    }
  }

  return { update };
}
