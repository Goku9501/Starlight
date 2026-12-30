// Stage D4: District 4 — Downtown Skybridge Plaza & Skyscraper Core (2.7 km E, 2.5 km N).
// Data-driven from world/districts/D04_downtown.json with:
//  - Grand Round Civic Plaza + 38 m Aurelia Solar Spire rising from the central reflection pool
//  - 16 stepped Mediterranean Neo-Modernist skyscrapers (limestone fins, glass bands, sky-gardens & crowns)
//  - 4 monumental ground-floor Gateway Archways on cardinal towers for radial pedestrian boulevards
//  - 10 elevated glass-and-steel Skybridges (8-link ring + 2 upper cross-plaza spans)
//  - ~68 instanced Boulevard Palms, Urban Cypresses & Plaza Shade Trees
//  - 20 live patrolling Downtown Commuters & Plaza Strollers
//  - 1-draw distant skyline proxy (>1950 m) + Web Audio Downtown plaza soundscape

import * as THREE from 'three';
import D04_DOWNTOWN from '../world/districts/D04_downtown.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D04_DOWNTOWN };

const PAL = {};
for (const [k, hex] of Object.entries(D04_DOWNTOWN.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const DARK = new THREE.Color('#2c343d').toArray();
const PALM_GREEN = new THREE.Color('#427c36').toArray();
const CYPRESS_GREEN = new THREE.Color('#2b522e').toArray();
const SHADE_GREEN = new THREE.Color('#3b6e39').toArray();
const TRUNK = new THREE.Color('#7a5b3e').toArray();

const CX = D04_DOWNTOWN.centerEN[0];
const CY = D04_DOWNTOWN.centerEN[1];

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

function groundAtEN(E, N) {
  const w = map5kmToWorld(E, N);
  return getTerrainHeight5km(w.x, w.z);
}

function isNearCardinalAxis(angleDeg, skipDeg) {
  const norm = ((angleDeg % 90) + 90) % 90;
  return norm < skipDeg || norm > 90 - skipDeg;
}

/** Expand plant rings while cleanly avoiding all 16 tower footprints. */
export function expandDowntownPlants() {
  const plants = [];
  for (const ring of D04_DOWNTOWN.plantRings) {
    for (let i = 0; i < ring.count; i++) {
      const deg = ((i + 0.5) / ring.count) * 360;
      if (isNearCardinalAxis(deg, ring.skipAxisDeg)) continue;
      const rad = (deg * Math.PI) / 180;
      const E = CX + Math.cos(rad) * ring.radius;
      const N = CY + Math.sin(rad) * ring.radius;
      let blocked = false;
      for (const t of D04_DOWNTOWN.towers) {
        if (Math.hypot(E - t.E, N - t.N) < Math.max(t.w, t.d) * 0.65 + 6) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      plants.push({
        kind: ring.kind,
        E,
        N,
        scale: ring.scale * (0.9 + ((i * 5) % 4) * 0.06),
      });
    }
  }
  return plants;
}

/** Canonical walking/placement elevation anywhere inside D04 Downtown. */
export function downtownSurfaceY(E, N) {
  const r = Math.hypot(E - CX, N - CY);
  if (r <= D04_DOWNTOWN.plazaRadiusM + 2) {
    return groundAtEN(CX, CY) + 0.35;
  }
  return groundAtEN(E, N) + 0.2;
}

/** Collect 250 m chunk placement inventory for D04 budget validation. */
export function getDowntownChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(CX, CY);
  for (const t of D04_DOWNTOWN.towers) add(t.E, t.N);
  for (const sb of D04_DOWNTOWN.skybridges) {
    const a = D04_DOWNTOWN.towers.find((x) => x.id === sb.from);
    const b = D04_DOWNTOWN.towers.find((x) => x.id === sb.to);
    if (a && b) add((a.E + b.E) * 0.5, (a.N + b.N) * 0.5);
  }
  for (const pl of expandDowntownPlants()) add(pl.E, pl.N);
  for (const n of D04_DOWNTOWN.npcs) add(CX, CY);
  return counts;
}

function buildDowntownPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'palm') {
    appendBox(acc, 0, 0.45, 0, 0, 1, 2.5, 0.9, 2.5, PAL.travertine);
    appendCylinder(acc, 0, 0.8, 0, 0.46, 0.27, 9.8, 7, TRUNK);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(acc, dx * 2.0, 10.8, dz * 2.0, dx, dz, 4.2, 0.24, 0.84, PALM_GREEN);
      appendBox(acc, dx * 3.8, 10.0, dz * 3.8, dx, dz, 2.0, 0.2, 0.62, PALM_GREEN);
    }
  } else if (kind === 'cypress') {
    appendBox(acc, 0, 0.4, 0, 0, 1, 2.0, 0.8, 2.0, PAL.travertine);
    appendCylinder(acc, 0, 0.7, 0, 0.3, 0.2, 2.0, 6, TRUNK);
    appendCylinder(acc, 0, 2.2, 0, 1.15, 1.3, 3.4, 8, CYPRESS_GREEN);
    appendCylinder(acc, 0, 5.6, 0, 1.28, 0.82, 4.2, 8, CYPRESS_GREEN);
    appendCylinder(acc, 0, 9.8, 0, 0.82, 0.08, 3.2, 8, CYPRESS_GREEN);
  } else {
    appendBox(acc, 0, 0.45, 0, 0, 1, 2.8, 0.9, 2.8, PAL.travertine);
    appendCylinder(acc, 0, 0.8, 0, 0.46, 0.3, 3.4, 7, TRUNK);
    appendCylinder(acc, 0, 3.8, 0, 1.8, 3.8, 2.0, 8, SHADE_GREEN);
    appendCylinder(acc, 0, 5.8, 0, 3.8, 2.6, 1.8, 8, SHADE_GREEN);
    appendCylinder(acc, 0, 7.6, 0, 2.6, 0.8, 1.2, 8, SHADE_GREEN);
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D4 — Downtown Skybridge Plaza & Skyscraper Core:
 *  - High-detail Downtown group (<1950 m, ~9 draws)
 *  - 1-draw iconic distant skyline proxy (>=1950 m)
 *  - 20 live patrolling Downtown commuters & plaza strollers
 */
export function build5kmDowntownDistrict(lighting) {
  const root = new THREE.Group();
  root.name = 'District_D04_Downtown';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D04_Downtown_Detail';
  const proxyAcc = makeAcc();

  const plants = expandDowntownPlants();
  const centerW = map5kmToWorld(CX, CY);
  const centerY = groundAtEN(CX, CY) + 0.35;
  const towerMap = new Map();

  // --------------------------------------------------------------------------
  // 1. Grand Round Civic Plaza, Solar Spire Landmark & Radial Boulevards (1 draw)
  // --------------------------------------------------------------------------
  const plazaAcc = makeAcc();

  // Annular Round Civic Plaza deck surrounding the central turquoise reflection pool (r = 39..76 m)
  const ringSegs = 48;
  const rMidPlaza = (D04_DOWNTOWN.poolRadiusM + 2 + D04_DOWNTOWN.plazaRadiusM) * 0.5;
  const wPlaza = D04_DOWNTOWN.plazaRadiusM - (D04_DOWNTOWN.poolRadiusM + 2);
  for (let i = 0; i < ringSegs; i++) {
    const aMid = ((i + 0.5) / ringSegs) * Math.PI * 2;
    const E = CX + Math.cos(aMid) * rMidPlaza;
    const N = CY + Math.sin(aMid) * rMidPlaza;
    const w = map5kmToWorld(E, N);
    const segL = (2 * Math.PI * rMidPlaza) / ringSegs + 0.9;
    const tx = -Math.sin(aMid), tz = -Math.cos(aMid);
    appendBox(plazaAcc, w.x, centerY - 0.8, w.z, tx, tz, segL, 1.6, wPlaza, PAL.travertine);
    // Warm golden inlaid civic ring accent
    if (i % 2 === 0) {
      const bE = CX + Math.cos(aMid) * 58;
      const bN = CY + Math.sin(aMid) * 58;
      const bw = map5kmToWorld(bE, bN);
      appendBox(plazaAcc, bw.x, centerY + 0.05, bw.z, tx, tz, segL * 0.7, 0.12, 1.8, PAL.warmStone);
    }
  }

  // Landmark: 38 m Aurelia Solar Spire rising from sculpted pedestal inside the central reflection pool
  const spH = D04_DOWNTOWN.landmark.spireHeight;
  appendCylinder(plazaAcc, centerW.x, centerY - 1.2, centerW.z, 11.5, 9.5, 2.2, 12, PAL.limestone);
  appendCylinder(plazaAcc, centerW.x, centerY + 1.0, centerW.z, 7.2, 5.2, 4.2, 8, PAL.warmStone);
  appendCylinder(plazaAcc, centerW.x, centerY + 5.2, centerW.z, 3.6, 1.6, spH * 0.55, 8, PAL.limestone);
  appendCylinder(plazaAcc, centerW.x, centerY + 5.2 + spH * 0.55, centerW.z, 2.4, 2.4, 3.6, 10, PAL.tealAccent);
  appendCylinder(plazaAcc, centerW.x, centerY + 8.8 + spH * 0.55, centerW.z, 1.4, 0.14, spH * 0.35, 8, PAL.gold);
  // 4 bronze vertical ribs around Solar Spire
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    appendBox(
      plazaAcc,
      centerW.x + Math.cos(a) * 3.0,
      centerY + 15.0,
      centerW.z - Math.sin(a) * 3.0,
      Math.cos(a),
      -Math.sin(a),
      0.85,
      21,
      0.85,
      PAL.bronze,
    );
  }
  appendCylinder(proxyAcc, centerW.x, centerY, centerW.z, 4.5, 0.3, spH + 4, 8, PAL.gold);

  // Inner Ring Pedestrian Promenade (r = 176 m)
  const promR = D04_DOWNTOWN.innerPromenadeR;
  for (let i = 0; i < 64; i++) {
    const aMid = ((i + 0.5) / 64) * Math.PI * 2;
    const E = CX + Math.cos(aMid) * promR;
    const N = CY + Math.sin(aMid) * promR;
    const w = map5kmToWorld(E, N);
    const y = groundAtEN(E, N);
    const segL = (2 * Math.PI * promR) / 64 + 0.9;
    appendBox(plazaAcc, w.x, y - 0.35, w.z, -Math.sin(aMid), -Math.cos(aMid), segL, 1.1, 11.5, PAL.travertine);
  }

  // 4 Radial Pedestrian Boulevards connecting Round Plaza to Downtown Ring Road (passing cleanly through cardinal arches!)
  for (const deg of [0, 90, 180, 270]) {
    const rad = (deg * Math.PI) / 180;
    const dirE = Math.cos(rad), dirN = Math.sin(rad);
    const dirX = dirE, dirZ = -dirN;
    const rx = -dirZ, rz = dirX;
    for (let r = 82; r <= 345; r += 20) {
      const E = CX + dirE * r;
      const N = CY + dirN * r;
      const w = map5kmToWorld(E, N);
      const y = groundAtEN(E, N);
      appendBox(plazaAcc, w.x, y - 0.35, w.z, dirX, dirZ, 21, 1.1, 14.0, PAL.travertine);
      // Warm bronze urban promenade street lamps on both sides
      if (r % 40 === 2 && Math.abs(r - 126) > 22) {
        for (const side of [-8.2, 8.2]) {
          lighting?.streetLamp(detailGroup,w.x+rx*side,y+4.95,w.z+rz*side);
          appendCylinder(plazaAcc, w.x + rx * side, y, w.z + rz * side, 0.16, 0.11, 5.2, 6, DARK);
          appendBox(plazaAcc, w.x + rx * side, y + 5.35, w.z + rz * side, 1, 0, 0.65, 0.7, 0.65, PAL.gold);
        }
      }
    }
  }

  const plazaMesh = new THREE.Mesh(
    finalizeAcc(plazaAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.08 }),
  );
  plazaMesh.name = 'Downtown5km_PlazaAndWalkways';
  plazaMesh.receiveShadow = true;
  plazaMesh.castShadow = true;
  detailGroup.add(plazaMesh);

  // --------------------------------------------------------------------------
  // 2. 16 Sunlit Mediterranean Neo-Modernist Skyscrapers (1 draw)
  // --------------------------------------------------------------------------
  const towerAcc = makeAcc();
  const cardinalIds = new Set(['dt_inner_n', 'dt_inner_s', 'dt_inner_e', 'dt_inner_w']);

  for (const t of D04_DOWNTOWN.towers) {
    const w = map5kmToWorld(t.E, t.N);
    const baseY = groundAtEN(t.E, t.N);
    towerMap.set(t.id, { ...t, x: w.x, y: baseY, z: w.z });

    const yaw = t.yaw || 0;
    const dirX = Math.cos(yaw), dirZ = Math.sin(yaw);
    const rx = -dirZ, rz = dirX;
    const stoneCol = PAL[t.stone] || PAL.limestone;
    const glassCol = PAL[t.glass] || PAL.glassTeal;
    const isGateway = cardinalIds.has(t.id);

    // Podium base (with 14 m wide x 12 m high monumental Gateway Archway on the 4 cardinal towers!)
    const podiumH = 13.5;
    if (isGateway) {
      const splitAlongX = t.id === 'dt_inner_n' || t.id === 'dt_inner_s';
      const span = splitAlongX ? t.w : t.d;
      const thick = splitAlongX ? t.d : t.w;
      const pierSpan = (span - 16) * 0.5;
      const off = 8 + pierSpan * 0.5;
      if (splitAlongX) {
        appendBox(towerAcc, w.x - off, baseY + podiumH * 0.5 - 2.0, w.z, 1, 0, pierSpan, podiumH + 4, thick, stoneCol);
        appendBox(towerAcc, w.x + off, baseY + podiumH * 0.5 - 2.0, w.z, 1, 0, pierSpan, podiumH + 4, thick, stoneCol);
      } else {
        appendBox(towerAcc, w.x, baseY + podiumH * 0.5 - 2.0, w.z - off, 0, 1, pierSpan, podiumH + 4, thick, stoneCol);
        appendBox(towerAcc, w.x, baseY + podiumH * 0.5 - 2.0, w.z + off, 0, 1, pierSpan, podiumH + 4, thick, stoneCol);
      }
      // Arch lintel bridging cleanly over the pedestrian boulevard
      appendBox(towerAcc, w.x, baseY + podiumH - 1.2, w.z, dirX, dirZ, t.w + 1.0, 2.8, t.d + 1.0, stoneCol);
      appendBox(towerAcc, w.x, baseY + podiumH + 0.4, w.z, dirX, dirZ, t.w + 1.4, 0.65, t.d + 1.4, PAL.bronze);
    } else {
      appendBox(towerAcc, w.x, baseY + podiumH * 0.5 - 2.5, w.z, dirX, dirZ, t.w + 2.4, podiumH + 5.0, t.d + 2.4, stoneCol);
      appendBox(towerAcc, w.x, baseY + 5.5, w.z, dirX, dirZ, t.w + 2.7, 7.0, t.d + 2.7, glassCol);
      appendBox(towerAcc, w.x, baseY + podiumH + 0.3, w.z, dirX, dirZ, t.w + 3.0, 0.7, t.d + 3.0, PAL.bronze);
    }

    // Stepped Neo-Modernist Skyscraper Tiers (alternating shimmering glass & crisp limestone spandrel bands)
    const tiers = t.tiers || 2;
    let curY = baseY + podiumH;
    const remH = t.h - podiumH;
    for (let k = 0; k < tiers; k++) {
      const frac = tiers === 3 ? [0.46, 0.32, 0.22][k] : [0.58, 0.42][k];
      const scale = 1 - k * 0.16;
      const tw = t.w * scale;
      const td = t.d * scale;
      const th = remH * frac;

      // Glass curtain-wall core
      appendBox(towerAcc, w.x, curY + th * 0.5, w.z, dirX, dirZ, tw - 0.6, th, td - 0.6, glassCol);
      // Horizontal limestone spandrel floor bands (every ~11 m)
      const bands = Math.max(2, Math.floor(th / 11));
      for (let b = 0; b <= bands; b++) {
        const by = curY + (b / bands) * th;
        appendBox(towerAcc, w.x, by, w.z, dirX, dirZ, tw + 0.6, 1.35, td + 0.6, stoneCol);
      }
      // 4 Limestone structural corner fins framing the glass facade
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const fx = w.x + dirX * sx * (tw * 0.47) + rx * sz * (td * 0.47);
          const fz = w.z + dirZ * sx * (tw * 0.47) + rz * sz * (td * 0.47);
          appendBox(towerAcc, fx, curY + th * 0.5, fz, dirX, dirZ, 3.0, th + 0.6, 3.0, stoneCol);
        }
      }
      // Emerald sky-garden setback terrace ring between tiers
      if (k < tiers - 1) {
        appendBox(towerAcc, w.x, curY + th + 0.75, w.z, dirX, dirZ, tw - 1.5, 0.9, td - 1.5, PAL.skyGarden);
      }
      // Distant skyline proxy block per tier
      appendBox(proxyAcc, w.x, curY + th * 0.5, w.z, dirX, dirZ, tw, th, td, k === 0 ? stoneCol : glassCol);
      curY += th;
    }

    // Distinct Mediterranean Neo-Modernist Rooftop Crown
    const topW = t.w * (1 - (tiers - 1) * 0.16);
    const topD = t.d * (1 - (tiers - 1) * 0.16);
    if (t.crown === 'spire') {
      appendBox(towerAcc, w.x, curY + 2.8, w.z, dirX, dirZ, topW * 0.66, 5.6, topD * 0.66, PAL.bronze);
      appendCylinder(towerAcc, w.x, curY + 5.6, w.z, 1.2, 0.14, 16.0, 8, PAL.gold);
      appendCylinder(proxyAcc, w.x, curY, w.z, 1.5, 0.15, 19.0, 6, PAL.gold);
    } else if (t.crown === 'garden') {
      appendBox(towerAcc, w.x, curY + 0.9, w.z, dirX, dirZ, topW * 0.84, 1.4, topD * 0.84, PAL.skyGarden);
      appendBox(towerAcc, w.x, curY + 4.4, w.z, dirX, dirZ, topW * 0.68, 0.65, topD * 0.68, PAL.travertine);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          appendBox(
            towerAcc,
            w.x + dirX * sx * (topW * 0.3) + rx * sz * (topD * 0.3),
            curY + 2.5,
            w.z + dirZ * sx * (topW * 0.3) + rz * sz * (topD * 0.3),
            dirX,
            dirZ,
            0.9,
            3.8,
            0.9,
            PAL.limestone,
          );
        }
      }
    } else {
      // Rooftop angled solar canopy pergola
      appendBox(towerAcc, w.x, curY + 2.2, w.z, dirX, dirZ, topW * 0.78, 1.2, topD * 0.78, PAL.tealAccent);
      appendBox(towerAcc, w.x, curY + 3.0, w.z, dirX, dirZ, topW * 0.72, 0.4, topD * 0.72, PAL.gold);
    }
  }

  const towerMesh = new THREE.Mesh(
    finalizeAcc(towerAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.24 }),
  );
  towerMesh.name = 'Downtown5km_Towers';
  towerMesh.castShadow = true;
  towerMesh.receiveShadow = true;
  detailGroup.add(towerMesh);

  // --------------------------------------------------------------------------
  // 3. 10 Elevated Glass-and-Steel Skybridges spanning 40–76 m above plaza (1 draw)
  // --------------------------------------------------------------------------
  const sbAcc = makeAcc();
  for (const sb of D04_DOWNTOWN.skybridges) {
    const a = towerMap.get(sb.from);
    const b = towerMap.get(sb.to);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const rx = -dirZ, rz = dirX;
    const mx = (a.x + b.x) * 0.5;
    const mz = (a.z + b.z) * 0.5;
    const y = Math.min(a.y, b.y) + sb.elevationM;
    const w = sb.width || 7.5;

    // Steel truss floor deck & sunlit cream roof slab
    appendBox(sbAcc, mx, y - 2.3, mz, dirX, dirZ, len - 8, 1.3, w + 0.8, PAL.steel);
    appendBox(sbAcc, mx, y + 2.6, mz, dirX, dirZ, len - 8, 0.9, w + 0.8, PAL.limestone);
    // Shimmering aquamarine skybridge glass gallery enclosure
    appendBox(sbAcc, mx, y + 0.2, mz, dirX, dirZ, len - 10, 3.9, w - 0.3, PAL.glassSky);
    // Rhythmic bronze structural portal ribs along the skybridge span
    const ribs = Math.max(4, Math.floor((len - 16) / 14));
    for (let i = 1; i < ribs; i++) {
      const f = i / ribs - 0.5;
      const px = mx + dirX * (f * (len - 18));
      const pz = mz + dirZ * (f * (len - 18));
      appendBox(sbAcc, px - rx * (w * 0.48), y + 0.2, pz - rz * (w * 0.48), dirX, dirZ, 0.7, 4.6, 0.65, PAL.bronze);
      appendBox(sbAcc, px + rx * (w * 0.48), y + 0.2, pz + rz * (w * 0.48), dirX, dirZ, 0.7, 4.6, 0.65, PAL.bronze);
    }
    // Proxy skybridge silhouette
    appendBox(proxyAcc, mx, y, mz, dirX, dirZ, len - 10, 4.5, w, PAL.glassSky);
  }

  const sbMesh = new THREE.Mesh(
    finalizeAcc(sbAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 }),
  );
  sbMesh.name = 'Downtown5km_Skybridges';
  sbMesh.castShadow = true;
  sbMesh.receiveShadow = true;
  detailGroup.add(sbMesh);

  // --------------------------------------------------------------------------
  // 4. Instanced Boulevard Palms, Urban Cypresses & Plaza Shade Trees (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
  const plantsByKind = { palm: [], cypress: [], shade: [] };
  for (const pl of plants) (plantsByKind[pl.kind] || plantsByKind.palm).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildDowntownPlantGeometry(kind), plantMat, list.length);
    inst.name = `Downtown5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = downtownSurfaceY(pl.E, pl.N);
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
  // 5. 20 Live Patrolling Downtown Commuters & Plaza Strollers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D04_DOWNTOWN.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.3, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    npcCount,
  );
  npcBodyInst.name = 'Downtown5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Downtown5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D04_DOWNTOWN.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#18949c');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#2b3540');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 6. Single-Draw Distant Downtown Skyline Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 }),
  );
  proxyMesh.name = 'Downtown5km_DistantProxy';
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

    for (let i = 0; i < npcCount; i++) {
      const n = D04_DOWNTOWN.npcs[i];
      let E, N, yaw;
      if (n.mode === 'orbit') {
        const ang = ((n.startDeg || 0) * Math.PI) / 180 + (elapsed * n.speed * (n.dir || 1)) / n.radius;
        E = CX + Math.cos(ang) * n.radius;
        N = CY + Math.sin(ang) * n.radius;
        yaw = Math.atan2(-Math.sin(ang) * (n.dir || 1), -Math.cos(ang) * (n.dir || 1));
      } else {
        const span = n.maxR - n.minR;
        const period = (span * 2) / n.speed;
        const cycle = ((elapsed / period + (n.phase || 0)) % 1 + 1) % 1;
        const out = cycle < 0.5;
        const r = n.minR + (out ? cycle * 2 : (1 - cycle) * 2) * span;
        const rad = (n.angleDeg * Math.PI) / 180;
        E = CX + Math.cos(rad) * r;
        N = CY + Math.sin(rad) * r;
        yaw = Math.atan2(Math.cos(rad) * (out ? 1 : -1), -Math.sin(rad) * (out ? 1 : -1));
      }
      const w = map5kmToWorld(E, N);
      const y = downtownSurfaceY(E, N);
      const strideBob = Math.abs(Math.sin(elapsed * 6.5 + i)) * 0.06;

      dummy.position.set(w.x, y + strideBob, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(Math.sin(elapsed * 6.5 + i) * 0.14, yaw, 0, 'YXZ');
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
      towers: D04_DOWNTOWN.towers.length,
      skybridges: D04_DOWNTOWN.skybridges.length,
      plants: plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D04 Downtown Round Plaza, 16 skyscraper footprints & 10 teal skybridges onto the 5 km map. */
export function draw5kmDowntownOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  const map = new Map(D04_DOWNTOWN.towers.map((t) => [t.id, t]));
  ctx.save();
  // Round Plaza ring
  ctx.fillStyle = '#e5dbc7';
  ctx.beginPath();
  ctx.arc(toU(CX), toV(CY), (D04_DOWNTOWN.plazaRadiusM / WORLD_5KM) * sizePx, 0, Math.PI * 2);
  ctx.fill();
  // Skybridge spans
  ctx.strokeStyle = '#4aa2b5';
  ctx.lineWidth = 1.6;
  for (const sb of D04_DOWNTOWN.skybridges) {
    const a = map.get(sb.from), b = map.get(sb.to);
    if (!a || !b) continue;
    ctx.beginPath();
    ctx.moveTo(toU(a.E), toV(a.N));
    ctx.lineTo(toU(b.E), toV(b.N));
    ctx.stroke();
  }
  // Skyscraper footprints
  for (const t of D04_DOWNTOWN.towers) {
    ctx.fillStyle = t.h >= 90 ? '#2c7b8f' : '#8a99a3';
    const w = Math.max(2.6, (t.w / WORLD_5KM) * sizePx);
    const d = Math.max(2.6, (t.d / WORLD_5KM) * sizePx);
    ctx.fillRect(toU(t.E) - w * 0.5, toV(t.N) - d * 0.5, w, d);
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Downtown Plaza soundscape (high-rise breeze, fountain cascade, soft glass chimes). */
export function createDowntown5kmAudio() {
  let ctx = null;
  let plazaGain = null;
  let chimeTimer = 5;
  const centerW = map5kmToWorld(CX, CY);
  const notes = [523.25, 659.25, 783.99, 1046.5];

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
      bp.frequency.value = 820;
      bp.Q.value = 0.9;
      plazaGain = ctx.createGain();
      plazaGain.gain.value = 0;
      src.connect(bp).connect(plazaGain).connect(ctx.destination);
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
    if (!ctx || !plazaGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 950);
    plazaGain.gain.setTargetAtTime(proximity * 0.04, ctx.currentTime, 0.14);

    chimeTimer -= dt;
    if (proximity > 0.25 && chimeTimer <= 0) {
      chimeTimer = 5.5 + Math.random() * 6;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[Math.floor(Math.random() * notes.length)], now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.012 * proximity, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.3);
    }
  }

  return { update };
}
