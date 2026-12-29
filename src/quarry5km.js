// Stage D6: District 6 — Red-Rock Quarry & Stone Aqueduct (0.8 km E, 2.4 km N).
// Data-driven from world/districts/D06_quarry.json with:
//  - Monumental 18-arch Roman-Mediterranean Stone Aqueduct spanning 840 m across the north rim (water channel on top!)
//  - Industrial Rock Crusher Plant, 3 Aggregate Silos, 2 Loading Hoppers, 3 Elevated Conveyors & 4 Quarry Offices/Sheds
//  - Quarry Dewatering Sump Pond + Pump House + 16 Conical Mud/Gravel/Red-Rock Spoil Heaps + 8 Wet Mud Work Pads
//  - 6 Heavy Tracked Excavators (crawler bases + 6 live slewing turrets/booms) + 3 Mobile Rock-Drill Rigs
//  - 6 Heavy Articulated Quarry Haul Dump Trucks (3 actively patrolling bench loops + 3 parked at loading bays)
//  - 48 Instanced Hardy Quarry Flora (Pines, Scrub, Agave) & 16 Patrolling Hard-Hat Quarry Workers
//  - 1-Draw Distant Silhouette Proxy (>1950 m) + Web Audio Crusher/Drill/Gravel Soundscape

import * as THREE from 'three';
import D06_QUARRY from '../world/districts/D06_quarry.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D06_QUARRY };

const PAL = {};
for (const [k, hex] of Object.entries(D06_QUARRY.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const DARK_CAB = new THREE.Color('#22282e').toArray();
const PINE_GREEN = new THREE.Color('#395b36').toArray();
const SCRUB_GREEN = new THREE.Color('#6a7645').toArray();
const AGAVE_GREEN = new THREE.Color('#4d7d63').toArray();
const TRUNK = new THREE.Color('#6e4f36').toArray();

const CX = D06_QUARRY.centerEN[0];
const CY = D06_QUARRY.centerEN[1];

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
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const ux = dx / len, uy = dy / len, uz = dz / len;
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

  const hw = width * 0.5;
  const hh = height * 0.5;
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
    acc.norm.push(c0, 0.25, -s0, c1, 0.25, -s1, c1, 0.25, -s1, c0, 0.25, -s0);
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

/** Sample a point along the monumental Quarry Stone Aqueduct (t in [0, 1]). */
export function sampleAqueductPoint(t) {
  const aq = D06_QUARRY.aqueduct;
  const E = aq.from[0] + (aq.to[0] - aq.from[0]) * t;
  const N = aq.from[1] + (aq.to[1] - aq.from[1]) * t;
  const w = map5kmToWorld(E, N);
  return { E, N, x: w.x, y: aq.crestY, z: w.z };
}

/** Collect 250 m chunk placement inventory for D06 budget validation. */
export function getQuarryChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  for (let i = 0; i <= D06_QUARRY.aqueduct.arches; i++) {
    const p = sampleAqueductPoint(i / D06_QUARRY.aqueduct.arches);
    add(p.E, p.N);
  }
  add(D06_QUARRY.sumpPond.E, D06_QUARRY.sumpPond.N);
  add(D06_QUARRY.crusherComplex.mainPlant.E, D06_QUARRY.crusherComplex.mainPlant.N);
  for (const s of D06_QUARRY.crusherComplex.silos) add(s.E, s.N);
  for (const h of D06_QUARRY.crusherComplex.hoppers) add(h.E, h.N);
  for (const b of D06_QUARRY.crusherComplex.officeBuildings) add(b.E, b.N);
  for (const ex of D06_QUARRY.excavators) add(ex.E, ex.N);
  for (const tr of D06_QUARRY.haulTrucks) {
    if (tr.mode === 'patrol') add(tr.path[0][0], tr.path[0][1]);
    else add(tr.E, tr.N);
  }
  for (const dr of D06_QUARRY.drillRigs) add(dr.E, dr.N);
  for (const sh of D06_QUARRY.spoilHeaps) add(sh.E, sh.N);
  for (const pl of D06_QUARRY.plants) add(pl.E, pl.N);
  for (const n of D06_QUARRY.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildQuarryPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'pine') {
    appendCylinder(acc, 0, -0.5, 0, 0.42, 0.25, 5.2, 6, TRUNK);
    appendCylinder(acc, 0, 4.4, 0, 3.2, 3.8, 1.8, 8, PINE_GREEN);
    appendCylinder(acc, 0, 6.2, 0, 3.6, 1.4, 1.7, 8, PINE_GREEN);
  } else if (kind === 'scrub') {
    appendCylinder(acc, 0, -0.3, 0, 1.5, 2.0, 1.1, 7, SCRUB_GREEN);
    appendCylinder(acc, 0.8, -0.2, 0.4, 1.0, 1.3, 0.9, 6, PINE_GREEN);
    appendCylinder(acc, -0.7, -0.2, -0.5, 0.9, 1.2, 0.85, 6, SCRUB_GREEN);
  } else {
    // Spiky blue-green Mediterranean agave rosette
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBeam(acc, 0, 0.1, 0, dx * 1.9, 1.55, dz * 1.9, 0.45, 0.25, AGAVE_GREEN);
    }
    appendCylinder(acc, 0, 0, 0, 0.65, 0.2, 1.2, 6, AGAVE_GREEN);
  }
  return finalizeAcc(acc);
}

/** Articulated yellow Excavator Upper Turret, Cab & Digging Boom (pivots around y = 1.65 m). */
function buildExcavatorTurretGeometry() {
  const acc = makeAcc();
  // Yellow counterweight house + dark glass cab
  appendBox(acc, -0.8, 1.2, 0, 1, 0, 6.8, 2.5, 4.2, PAL.machineYellow);
  appendBox(acc, 1.2, 2.55, 1.25, 1, 0, 2.6, 2.1, 1.7, DARK_CAB);
  appendBox(acc, -2.5, 2.8, -1.0, 1, 0, 0.55, 1.6, 0.55, PAL.machineDark);
  // Articulated yellow boom rising up & forward, stick arm & toothed iron digging bucket
  appendBeam(acc, 1.6, 1.6, -0.4, 7.6, 6.8, -0.4, 1.05, 1.25, PAL.machineYellow);
  appendBeam(acc, 7.6, 6.8, -0.4, 11.4, 1.8, -0.4, 0.85, 1.0, PAL.machineYellow);
  appendBox(acc, 11.6, 1.1, -0.4, 1, 0, 2.3, 1.9, 2.5, PAL.machineDark);
  return finalizeAcc(acc);
}

/** Heavy Articulated Quarry Haul Dump Truck (giant tires, yellow cab & red-rock loaded bed). */
function buildHaulTruckGeometry() {
  const acc = makeAcc();
  // Chassis & 4 oversized quarry tires
  appendBox(acc, 0, 1.55, 0, 1, 0, 9.6, 1.1, 4.2, PAL.machineDark);
  for (const wx of [-3.1, 2.8]) {
    for (const wz of [-2.15, 2.15]) {
      appendBox(acc, wx, 1.25, wz, 1, 0, 2.5, 2.5, 1.15, DARK_CAB);
    }
  }
  // Forward yellow operator cab + radiator grille
  appendBox(acc, 3.6, 3.3, 0, 1, 0, 2.7, 2.6, 4.1, PAL.machineYellow);
  appendBox(acc, 4.1, 3.8, 0.8, 1, 0, 1.9, 1.4, 2.1, DARK_CAB);
  // Massive rear yellow dump body with overhanging canopy & red-rock spoil mound inside!
  appendBox(acc, -1.2, 3.6, 0, 1, 0, 6.8, 2.8, 4.8, PAL.machineYellow);
  appendBox(acc, 2.6, 5.15, 0, 1, 0, 2.4, 0.35, 4.8, PAL.machineYellow);
  appendBox(acc, -1.3, 5.1, 0, 1, 0, 5.4, 1.1, 3.9, PAL.redSpoil);
  return finalizeAcc(acc);
}

/**
 * Build Stage D6 — Red-Rock Quarry & Stone Aqueduct:
 *  - High-detail Quarry group (<1950 m, 9 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - 6 live slewing excavators + 3 actively driving quarry haul trucks + 16 patrolling quarry workers
 */
export function build5kmQuarryDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D06_Quarry';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D06_Quarry_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. Monumental 18-Arch Stone Aqueduct, Crusher Plant, Silos, Conveyors & Offices (1 draw)
  // --------------------------------------------------------------------------
  const structAcc = makeAcc();
  const aq = D06_QUARRY.aqueduct;
  const wA = map5kmToWorld(aq.from[0], aq.from[1]);
  const wB = map5kmToWorld(aq.to[0], aq.to[1]);
  const aqDx = wB.x - wA.x;
  const aqDz = wB.z - wA.z;
  const aqLen = Math.hypot(aqDx, aqDz) || 1;
  const aqDirX = aqDx / aqLen, aqDirZ = aqDz / aqLen;
  const aqRx = -aqDirZ, aqRz = aqDirX;
  const archSpan = aqLen / aq.arches;
  const crestY = aq.crestY;

  // Continuous upper aqueduct entablature, warm terracotta frieze, stone side parapets & turquoise water channel!
  const midAqX = (wA.x + wB.x) * 0.5;
  const midAqZ = (wA.z + wB.z) * 0.5;
  appendBox(structAcc, midAqX, crestY - 1.8, midAqZ, aqDirX, aqDirZ, aqLen + 14, 3.6, aq.width, PAL.aqueductStone);
  appendBox(structAcc, midAqX, crestY - 3.9, midAqZ, aqDirX, aqDirZ, aqLen + 14, 0.85, aq.width + 0.8, PAL.aqueductTrim);
  // Twin stone water-channel parapet walls + glowing turquoise water flowing along the top
  for (const side of [-1, 1]) {
    appendBox(
      structAcc,
      midAqX + aqRx * side * (aq.width * 0.42),
      crestY + 0.9,
      midAqZ + aqRz * side * (aq.width * 0.42),
      aqDirX,
      aqDirZ,
      aqLen + 14,
      1.8,
      1.1,
      PAL.aqueductStone,
    );
  }
  appendBox(structAcc, midAqX, crestY + 0.65, midAqZ, aqDirX, aqDirZ, aqLen + 12, 0.55, aq.width - 2.2, PAL.aquaChannel);
  // Proxy aqueduct top deck
  appendBox(proxyAcc, midAqX, crestY - 1.5, midAqZ, aqDirX, aqDirZ, aqLen + 14, 4.8, aq.width, PAL.aqueductStone);

  // 19 Tall Tapered Roman Stone Piers + Stepped Semicircular Arch Spandrels between piers
  for (let i = 0; i <= aq.arches; i++) {
    const f = i / aq.arches;
    const px = wA.x + aqDx * f;
    const pz = wA.z + aqDz * f;
    const groundY = getTerrainHeight5km(px, pz);
    const pierBottom = groundY - 12.0;
    const pierTop = crestY - 3.6;
    const pierH = Math.max(8, pierTop - pierBottom);
    const pierThick = i === 0 || i === aq.arches ? 12.0 : 6.4;

    appendBox(structAcc, px, pierBottom + pierH * 0.5, pz, aqDirX, aqDirZ, pierThick, pierH, aq.width + 0.8, PAL.aqueductStone);
    // Warm terracotta springer cornice band on each pier
    appendBox(structAcc, px, crestY - 14.5, pz, aqDirX, aqDirZ, pierThick + 1.4, 1.2, aq.width + 1.8, PAL.aqueductTrim);
    // Stepped Roman pier base plinth grounded into red-rock slope
    appendBox(structAcc, px, groundY - 2.0, pz, aqDirX, aqDirZ, pierThick + 2.4, 8.0, aq.width + 2.4, PAL.concrete);
    // Proxy pier (every 2nd pier to stay super lean)
    if (i % 2 === 0) {
      appendBox(proxyAcc, px, pierBottom + pierH * 0.5, pz, aqDirX, aqDirZ, pierThick + 0.5, pierH, aq.width + 0.5, PAL.aqueductStone);
    }

    // Semicircular stepped stone arch voussoirs spanning from pier i to pier i+1
    if (i < aq.arches) {
      const fMid = (i + 0.5) / aq.arches;
      const mx = wA.x + aqDx * fMid;
      const mz = wA.z + aqDz * fMid;
      const clearSpan = archSpan - 6.4;
      const archR = clearSpan * 0.5;
      const springY = crestY - 14.2;
      const segs = 6;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI;
        const a1 = ((s + 1) / segs) * Math.PI;
        const am = (a0 + a1) * 0.5;
        const off = -Math.cos(am) * (archR * 0.84);
        const ay = springY + Math.sin(am) * Math.min(10.0, archR * 0.55);
        const fillH = Math.max(1.2, crestY - 3.8 - ay);
        appendBox(
          structAcc,
          mx + aqDirX * off,
          ay + fillH * 0.5,
          mz + aqDirZ * off,
          aqDirX,
          aqDirZ,
          (clearSpan / segs) * 1.15,
          fillH,
          aq.width - 0.3,
          PAL.aqueductStone,
        );
      }
    }
  }

  // Industrial Rock Crusher Plant, 3 Aggregate Silos, 2 Loading Hoppers & 3 Elevated Truss Conveyors
  const cc = D06_QUARRY.crusherComplex;
  {
    const mp = cc.mainPlant;
    const w = map5kmToWorld(mp.E, mp.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(mp.yaw), dirZ = Math.sin(mp.yaw);
    appendBox(structAcc, w.x, y - 5.0, w.z, dirX, dirZ, mp.w + 3, 11.0, mp.d + 3, PAL.concrete);
    appendBox(structAcc, w.x, y + mp.h * 0.5, w.z, dirX, dirZ, mp.w, mp.h, mp.d, PAL.rustSteel);
    appendBox(structAcc, w.x, y + mp.h + 1.2, w.z, dirX, dirZ, mp.w + 1.8, 2.2, mp.d * 0.72, PAL.machineDark);
    appendBox(structAcc, w.x, y + mp.h * 0.72, w.z, dirX, dirZ, mp.w + 0.5, 1.8, mp.d + 0.5, PAL.machineYellow);
    appendBox(proxyAcc, w.x, y + mp.h * 0.5, w.z, dirX, dirZ, mp.w, mp.h + 2, mp.d, PAL.rustSteel);
  }
  for (const s of cc.silos) {
    const w = map5kmToWorld(s.E, s.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendCylinder(structAcc, w.x, y - 6.0, w.z, s.r + 0.8, s.r + 0.8, 7.0, 10, PAL.concrete);
    appendCylinder(structAcc, w.x, y + 1.0, w.z, s.r, s.r, s.h, 12, PAL.gravelGrey);
    appendCylinder(structAcc, w.x, y + 1.0 + s.h, w.z, s.r * 1.04, s.r * 0.25, 3.2, 12, PAL.rustSteel);
    appendCylinder(structAcc, w.x, y + 1.0 + s.h * 0.65, w.z, s.r + 0.25, s.r + 0.25, 0.9, 12, PAL.machineYellow);
    appendCylinder(proxyAcc, w.x, y, w.z, s.r, s.r, s.h + 3, 8, PAL.gravelGrey);
  }
  for (const hp of cc.hoppers) {
    const w = map5kmToWorld(hp.E, hp.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(hp.yaw), dirZ = Math.sin(hp.yaw);
    appendBox(structAcc, w.x, y - 4.0, w.z, dirX, dirZ, hp.w + 1.5, 9.0, hp.d + 1.5, PAL.concrete);
    appendBox(structAcc, w.x, y + hp.h * 0.45, w.z, dirX, dirZ, hp.w, hp.h * 0.9, hp.d, PAL.machineDark);
    appendBox(structAcc, w.x, y + hp.h, w.z, dirX, dirZ, hp.w + 2.4, 2.6, hp.d + 2.4, PAL.machineYellow);
  }
  for (const cv of cc.conveyors) {
    const w0 = map5kmToWorld(cv.from[0], cv.from[1]);
    const w1 = map5kmToWorld(cv.to[0], cv.to[1]);
    const y0 = getTerrainHeight5km(w0.x, w0.z) + cv.from[2];
    const y1 = getTerrainHeight5km(w1.x, w1.z) + cv.to[2];
    appendBeam(structAcc, w0.x, y0, w0.z, w1.x, y1, w1.z, 3.2, 2.2, PAL.machineDark);
    appendBeam(structAcc, w0.x, y0 + 1.35, w0.z, w1.x, y1 + 1.35, w1.z, 2.4, 0.75, PAL.machineYellow);
    // Mid-span steel trestle support tower
    const mx = (w0.x + w1.x) * 0.5;
    const mz = (w0.z + w1.z) * 0.5;
    const my = (y0 + y1) * 0.5;
    const mg = getTerrainHeight5km(mx, mz);
    const tH = Math.max(4, my - (mg - 5));
    appendBox(structAcc, mx, mg - 5 + tH * 0.5, mz, 1, 0, 2.6, tH, 3.6, PAL.machineDark);
  }

  // 4 Quarry Dispatch Offices, Repair Garages & Blasting Bunkers
  for (const ob of cc.officeBuildings) {
    const w = map5kmToWorld(ob.E, ob.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ob.yaw), dirZ = Math.sin(ob.yaw);
    const wall = PAL[ob.wall] || PAL.aqueductStone;
    const roof = PAL[ob.roof] || PAL.rustSteel;
    appendBox(structAcc, w.x, y - 4.0, w.z, dirX, dirZ, ob.w + 1.6, 8.8, ob.d + 1.6, PAL.concrete);
    appendBox(structAcc, w.x, y + ob.h * 0.5, w.z, dirX, dirZ, ob.w, ob.h, ob.d, wall);
    appendBox(structAcc, w.x, y + ob.h + 0.65, w.z, dirX, dirZ, ob.w + 1.4, 1.3, ob.d + 1.4, roof);
    appendBox(structAcc, w.x, y + ob.h * 0.74, w.z, dirX, dirZ, ob.w + 0.3, 1.1, ob.d + 0.3, DARK_CAB);
    appendBox(proxyAcc, w.x, y + ob.h * 0.5, w.z, dirX, dirZ, ob.w, ob.h + 1.5, ob.d, roof);
  }

  // Sump Dewatering Pump House & Discharge Pipeline climbing south pit wall
  {
    const ph = D06_QUARRY.sumpPond.pumpHouseEN;
    const w = map5kmToWorld(ph[0], ph[1]);
    const y = getTerrainHeight5km(w.x, w.z);
    appendBox(structAcc, w.x, y - 2.0, w.z, 1, 0, 12, 5, 9, PAL.concrete);
    appendBox(structAcc, w.x, y + 3.0, w.z, 1, 0, 10.5, 5.2, 7.6, PAL.shedTeal);
    appendBox(structAcc, w.x, y + 5.9, w.z, 1, 0, 11.4, 0.9, 8.4, PAL.rustSteel);
    const midPipe = map5kmToWorld(712, 2308);
    const midY = getTerrainHeight5km(midPipe.x, midPipe.z) + 1.0;
    const topPipe = map5kmToWorld(675, 2245);
    const topY = getTerrainHeight5km(topPipe.x, topPipe.z) + 1.2;
    appendBeam(structAcc, w.x, y + 2.8, w.z, midPipe.x, midY, midPipe.z, 1.05, 1.05, PAL.machineDark);
    appendBeam(structAcc, midPipe.x, midY, midPipe.z, topPipe.x, topY, topPipe.z, 1.05, 1.05, PAL.machineDark);
  }

  // 3 Mobile Vertical Rock-Drill Rigs on Quarry Benches
  for (const dr of D06_QUARRY.drillRigs) {
    const w = map5kmToWorld(dr.E, dr.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(dr.yaw), dirZ = Math.sin(dr.yaw);
    appendBox(structAcc, w.x, y + 1.1, w.z, dirX, dirZ, 6.4, 2.2, 3.6, PAL.machineDark);
    appendBox(structAcc, w.x, y + 3.1, w.z, dirX, dirZ, 4.6, 2.0, 3.2, PAL.safetyOrange);
    appendBox(structAcc, w.x + dirX * 2.2, y + 9.5, w.z + dirZ * 2.2, dirX, dirZ, 1.2, 16.5, 1.2, PAL.machineYellow);
  }

  const structMesh = new THREE.Mesh(
    finalizeAcc(structAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.16 }),
  );
  structMesh.name = 'Quarry5km_AqueductAndStructures';
  structMesh.castShadow = true;
  structMesh.receiveShadow = true;
  detailGroup.add(structMesh);

  // --------------------------------------------------------------------------
  // 2. Quarry Sump Pond, Wet Mud Pads, 16 Gravel/Red-Rock Spoil Heaps & Excavator Tracks (1 draw)
  // --------------------------------------------------------------------------
  const groundAcc = makeAcc();

  // Shimmering Mineral Sump Pond at the lowest pit floor (E=792, N=2394)
  {
    const sp = D06_QUARRY.sumpPond;
    const w = map5kmToWorld(sp.E, sp.N);
    appendCylinder(groundAcc, w.x, sp.waterY - 1.2, w.z, sp.radius + 9, sp.radius + 7, 1.15, 24, PAL.wetMud);
    appendCylinder(groundAcc, w.x, sp.waterY - 0.5, w.z, sp.radius, sp.radius, 0.65, 24, PAL.sumpWater);
    appendCylinder(proxyAcc, w.x, sp.waterY - 0.5, w.z, sp.radius, sp.radius, 0.8, 14, PAL.sumpWater);
  }

  // Terrain-draped Wet Mud & Compacted Gravel Work Pads (hugging stepped benches seamlessly)
  for (const mp of D06_QUARRY.mudPatches) {
    const w = map5kmToWorld(mp.E, mp.N);
    const segs = 16;
    const rings = [0.55, 1.0];
    const cy = getTerrainHeight5km(w.x, w.z) + 0.14;
    const centerIdx = groundAcc.pos.length / 3;
    groundAcc.pos.push(w.x, cy, w.z);
    groundAcc.norm.push(0, 1, 0);
    groundAcc.uv.push(0.5, 0.5);
    groundAcc.col.push(PAL.wetMud[0], PAL.wetMud[1], PAL.wetMud[2]);

    const ringStarts = [];
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const rad = mp.r * rings[rIdx];
      const lift = rIdx === 0 ? 0.13 : -0.18;
      ringStarts.push(groundAcc.pos.length / 3);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const vx = w.x + Math.cos(a) * rad;
        const vz = w.z - Math.sin(a) * rad;
        const vy = getTerrainHeight5km(vx, vz) + lift;
        groundAcc.pos.push(vx, vy, vz);
        groundAcc.norm.push(0, 1, 0);
        groundAcc.uv.push(0.5, 0.5);
        const col = rIdx === 0 ? PAL.wetMud : PAL.redSpoil;
        groundAcc.col.push(col[0], col[1], col[2]);
      }
    }
    const r0 = ringStarts[0];
    const r1 = ringStarts[1];
    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      groundAcc.idx.push(centerIdx, r0 + i, r0 + next);
      groundAcc.idx.push(r0 + i, r1 + i, r1 + next, r0 + i, r1 + next, r0 + next);
    }
  }

  // 16 Conical Mud, Gravel & Red-Rock Spoil Heaps
  for (const sh of D06_QUARRY.spoilHeaps) {
    const w = map5kmToWorld(sh.E, sh.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const col = PAL[sh.color] || PAL.gravelGrey;
    appendCylinder(groundAcc, w.x, y - 3.0, w.z, sh.r, sh.r * 0.18, sh.h + 3.0, 11, col);
    appendCylinder(proxyAcc, w.x, y - 2.0, w.z, sh.r, sh.r * 0.2, sh.h + 2.0, 7, col);
  }

  // 6 Heavy Excavator Tracked Crawler Bases (static grounded steel treads under slewing yellow turrets)
  for (const ex of D06_QUARRY.excavators) {
    const w = map5kmToWorld(ex.E, ex.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ex.yaw), dirZ = Math.sin(ex.yaw);
    const rx = -dirZ, rz = dirX;
    const sc = ex.scale || 1;
    for (const side of [-2.0 * sc, 2.0 * sc]) {
      appendBox(
        groundAcc,
        w.x + rx * side,
        y + 0.55 * sc,
        w.z + rz * side,
        dirX,
        dirZ,
        7.6 * sc,
        1.7 * sc,
        1.35 * sc,
        PAL.machineDark,
      );
    }
    appendBox(groundAcc, w.x, y + 1.15 * sc, w.z, dirX, dirZ, 4.4 * sc, 0.9 * sc, 4.2 * sc, PAL.machineDark);
    appendBox(proxyAcc, w.x, y + 3.2 * sc, w.z, dirX, dirZ, 7.2 * sc, 4.5 * sc, 4.8 * sc, PAL.machineYellow);
  }

  const groundMesh = new THREE.Mesh(
    finalizeAcc(groundAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.08 }),
  );
  groundMesh.name = 'Quarry5km_SumpAndSpoil';
  groundMesh.castShadow = true;
  groundMesh.receiveShadow = true;
  detailGroup.add(groundMesh);

  // --------------------------------------------------------------------------
  // 3. 6 Live Slewing Excavator Turrets & Booms (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const excInst = new THREE.InstancedMesh(
    buildExcavatorTurretGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.28 }),
    D06_QUARRY.excavators.length,
  );
  excInst.name = 'Quarry5km_ExcavatorTurrets';
  excInst.castShadow = true;
  detailGroup.add(excInst);

  // --------------------------------------------------------------------------
  // 4. 6 Heavy Quarry Haul Dump Trucks (3 actively patrolling benches — 1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const truckInst = new THREE.InstancedMesh(
    buildHaulTruckGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.24 }),
    D06_QUARRY.haulTrucks.length,
  );
  truckInst.name = 'Quarry5km_HaulTrucks';
  truckInst.castShadow = true;
  detailGroup.add(truckInst);

  // --------------------------------------------------------------------------
  // 5. 48 Instanced Hardy Quarry Flora (Pines, Scrub, Agave — 3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { pine: [], scrub: [], agave: [] };
  for (const pl of D06_QUARRY.plants) (plantsByKind[pl.kind] || plantsByKind.pine).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildQuarryPlantGeometry(kind), plantMat, list.length);
    inst.name = `Quarry5km_Plants_${kind}`;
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
  // 6. 16 Live Patrolling Hard-Hat Quarry Workers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D06_QUARRY.npcs.length;
  const skin = new THREE.Color('#d6a47e').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.52, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  appendCylinder(bodyAcc, 0, 1.82, 0, 0.21, 0.18, 0.14, 7, PAL.machineYellow);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.08 }),
    npcCount,
  );
  npcBodyInst.name = 'Quarry5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Quarry5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D06_QUARRY.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#e0a11b');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#30353b');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 7. Single-Draw Distant Quarry Silhouette Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.12 }),
  );
  proxyMesh.name = 'Quarry5km_DistantProxy';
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

    // 1. Live slewing Excavator Turrets & Booms
    for (let i = 0; i < D06_QUARRY.excavators.length; i++) {
      const ex = D06_QUARRY.excavators[i];
      const w = map5kmToWorld(ex.E, ex.N);
      const y = getTerrainHeight5km(w.x, w.z);
      const sc = ex.scale || 1;
      const slew = Math.sin(elapsed * 0.45 + (ex.phase || 0)) * (ex.slewAmp || 0.5);
      dummy.position.set(w.x, y + 1.55 * sc, w.z);
      dummy.rotation.set(0, -(ex.yaw || 0) + slew, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      excInst.setMatrixAt(i, dummy.matrix);
    }
    excInst.instanceMatrix.needsUpdate = true;

    // 2. Heavy Quarry Haul Dump Trucks (patrolling benches + parked at bays)
    for (let i = 0; i < D06_QUARRY.haulTrucks.length; i++) {
      const tr = D06_QUARRY.haulTrucks[i];
      let E, N, yaw;
      if (tr.mode === 'patrol') {
        const [aE, aN] = tr.path[0];
        const [bE, bN] = tr.path[1];
        const span = Math.hypot(bE - aE, bN - aN) || 1;
        const period = (span * 2) / (tr.speed || 6.5);
        const cyc = ((elapsed / period + i * 0.27) % 1 + 1) % 1;
        const out = cyc < 0.5;
        const f = out ? cyc * 2 : (1 - cyc) * 2;
        E = aE + (bE - aE) * f;
        N = aN + (bN - aN) * f;
        const dE = (bE - aE) * (out ? 1 : -1);
        const dN = (bN - aN) * (out ? 1 : -1);
        yaw = Math.atan2(dN, dE);
      } else {
        E = tr.E;
        N = tr.N;
        yaw = tr.yaw || 0;
      }
      const w = map5kmToWorld(E, N);
      const y = getTerrainHeight5km(w.x, w.z);
      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      truckInst.setMatrixAt(i, dummy.matrix);
    }
    truckInst.instanceMatrix.needsUpdate = true;

    // 3. 16 Live Patrolling Quarry Mechanics & Engineers
    for (let i = 0; i < npcCount; i++) {
      const n = D06_QUARRY.npcs[i];
      const [aE, aN] = n.path[0];
      const [bE, bN] = n.path[1];
      const span = Math.hypot(bE - aE, bN - aN) || 1;
      const period = (span * 2) / (n.speed || 1.4);
      const cyc = ((elapsed / period + i * 0.11) % 1 + 1) % 1;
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
      aqueductArches: D06_QUARRY.aqueduct.arches,
      excavators: D06_QUARRY.excavators.length,
      haulTrucks: D06_QUARRY.haulTrucks.length,
      drillRigs: D06_QUARRY.drillRigs.length,
      spoilHeaps: D06_QUARRY.spoilHeaps.length,
      plants: D06_QUARRY.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D06 Quarry sump pond, stone aqueduct & crusher complex onto the 5 km map canvas. */
export function draw5kmQuarryOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Sump pond at pit floor
  const sp = D06_QUARRY.sumpPond;
  ctx.fillStyle = '#24868c';
  ctx.beginPath();
  ctx.arc(toU(sp.E), toV(sp.N), Math.max(3, (sp.radius / WORLD_5KM) * sizePx), 0, Math.PI * 2);
  ctx.fill();
  // Monumental Roman stone aqueduct across north rim
  const aq = D06_QUARRY.aqueduct;
  ctx.strokeStyle = '#ded0b4';
  ctx.lineWidth = 3.0;
  ctx.beginPath();
  ctx.moveTo(toU(aq.from[0]), toV(aq.from[1]));
  ctx.lineTo(toU(aq.to[0]), toV(aq.to[1]));
  ctx.stroke();
  ctx.strokeStyle = '#2fa1a8';
  ctx.lineWidth = 1.0;
  ctx.stroke();
  // Crusher plant & yellow heavy machines
  ctx.fillStyle = '#e0a11b';
  for (const ex of D06_QUARRY.excavators) {
    ctx.fillRect(toU(ex.E) - 1.5, toV(ex.N) - 1.5, 3, 3);
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Quarry soundscape (low crusher rumble, gravel conveyor hiss, periodic rock-drill pulses). */
export function createQuarry5kmAudio() {
  let ctx = null;
  let rumbleGain = null;
  let gravelGain = null;
  let drillTimer = 4.2;
  const centerW = map5kmToWorld(CX, CY);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      // Low crusher/diesel machinery rumble
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 54;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 135;
      rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0;
      osc.connect(lp).connect(rumbleGain).connect(ctx.destination);
      osc.start();

      // Gravel conveyor / quarry wind hiss
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620;
      bp.Q.value = 1.4;
      gravelGain = ctx.createGain();
      gravelGain.gain.value = 0;
      src.connect(bp).connect(gravelGain).connect(ctx.destination);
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
    if (!ctx || !rumbleGain || !gravelGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1050);
    rumbleGain.gain.setTargetAtTime(proximity * 0.032, ctx.currentTime, 0.18);
    gravelGain.gain.setTargetAtTime(proximity * 0.025, ctx.currentTime, 0.18);

    drillTimer -= dt;
    if (proximity > 0.2 && drillTimer <= 0) {
      drillTimer = 4.5 + Math.random() * 6.0;
      const now = ctx.currentTime;
      for (let k = 0; k < 4; k++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(160 + k * 8, now + k * 0.09);
        g.gain.setValueAtTime(0.0001, now + k * 0.09);
        g.gain.linearRampToValueAtTime(0.012 * proximity, now + k * 0.09 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + k * 0.09 + 0.08);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + k * 0.09);
        osc.stop(now + k * 0.09 + 0.085);
      }
    }
  }

  return { update };
}
