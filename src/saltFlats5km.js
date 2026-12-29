// Stage D9: District 9 — Salt Flats & Coastal Wind Park (4.0 km E, 3.2 km N).
// Data-driven from world/districts/D09_salt_flats.json with:
//  - 12 Gleaming White & Blush-Pink Faceted Salt Crystal Pyramids surrounding the 9 rose/aqua evaporation pans
//  - Artisanal Salt Refinery Hall, Twin Salt Silos, Inclined Loader Conveyor, 3 Brine Pump Houses & Timber Sluice Boardwalks
//  - Coastal Highway Scenic Rest-Stop & Overlook Pavilion beside ochre_coastal_highway
//  - 10 Spinning Coastal & Offshore Sea-Bed Wind Turbines (5 ridge + 5 offshore yellow-monopile turbines!)
//  - 24 Gently Feeding Pink Salt-Pan Flamingos wading in the shallow rose & aqua pans
//  - 46 Instanced Coastal Saltmarsh Plants (Tamarisks, Coastal Palms, Saltmarsh Reeds)
//  - 14 Live Patrolling Salt Harvesters, Brine Keepers & Coastal Travelers
//  - 1-Draw Distant Silhouette Proxy (>1950 m) + Web Audio Salt Breeze & Shallow Brine Lapping Soundscape

import * as THREE from 'three';
import D09_SALT_FLATS from '../world/districts/D09_salt_flats.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D09_SALT_FLATS };

const PAL = {};
for (const [k, hex] of Object.entries(D09_SALT_FLATS.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const TAMARISK_GREEN = new THREE.Color('#6a8b68').toArray();
const TAMARISK_BLOOM = new THREE.Color('#e6a8b8').toArray();
const PALM_GREEN = new THREE.Color('#447d3d').toArray();
const REED_GREEN = new THREE.Color('#7a8c50').toArray();
const TRUNK = new THREE.Color('#7a5f46').toArray();

const CX = D09_SALT_FLATS.centerEN[0];
const CY = D09_SALT_FLATS.centerEN[1];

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

/** Crisp 4-sided faceted crystalline Salt Harvest Pyramid grounded into the salt flat. */
function appendSaltPyramid(acc, cx, baseY, cz, baseW, height, rgb) {
  const hb = baseW * 0.5;
  const pts = [
    [cx - hb, baseY - 1.5, cz - hb],
    [cx + hb, baseY - 1.5, cz - hb],
    [cx + hb, baseY - 1.5, cz + hb],
    [cx - hb, baseY - 1.5, cz + hb],
  ];
  const apex = [cx, baseY + height, cz];
  // 4 outward-facing triangular crystal slopes (CCW when viewed from outside)
  const faces = [
    [pts[0], pts[3], apex, [-0.7, 0.7, 0]],
    [pts[3], pts[2], apex, [0, 0.7, 0.7]],
    [pts[2], pts[1], apex, [0.7, 0.7, 0]],
    [pts[1], pts[0], apex, [0, 0.7, -0.7]],
  ];
  for (const [p0, p1, p2, nrm] of faces) {
    const base = acc.pos.length / 3;
    for (const p of [p0, p1, p2]) {
      acc.pos.push(p[0], p[1], p[2]);
      acc.norm.push(nrm[0], nrm[1], nrm[2]);
      acc.uv.push(0.5, 0.5);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(base, base + 1, base + 2);
  }
}

/** Collect 250 m chunk placement inventory for D09 budget validation. */
export function getSaltFlatsChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  for (const sp of D09_SALT_FLATS.saltPyramids) add(sp.E, sp.N);
  const rc = D09_SALT_FLATS.refineryComplex;
  add(rc.mainHall.E, rc.mainHall.N);
  for (const s of rc.silos) add(s.E, s.N);
  for (const p of rc.pumpHouses) add(p.E, p.N);
  add(rc.highwayRestStop.E, rc.highwayRestStop.N);
  for (const t of D09_SALT_FLATS.coastalTurbines) add(t.E, t.N);
  for (const f of D09_SALT_FLATS.flamingos) add(f.E, f.N);
  for (const pl of D09_SALT_FLATS.plants) add(pl.E, pl.N);
  for (const n of D09_SALT_FLATS.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildCoastalTurbineRotorGeometry() {
  const acc = makeAcc();
  appendBeam(acc, -0.02, 0, 0, 0.14, 0, 0, 0.11, 0.11, PAL.turbineWhite);
  appendBeam(acc, 0.12, 0, 0, 0.21, 0, 0, 0.06, 0.06, PAL.aviationRed);
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2;
    const dy = Math.cos(a), dz = Math.sin(a);
    appendBeam(acc, 0.04, dy * 0.03, dz * 0.03, 0.04, dy * 0.36, dz * 0.36, 0.075, 0.032, PAL.turbineWhite);
    appendBeam(acc, 0.04, dy * 0.35, dz * 0.35, 0.04, dy * 0.80, dz * 0.80, 0.052, 0.024, PAL.turbineWhite);
    appendBeam(acc, 0.04, dy * 0.79, dz * 0.79, 0.04, dy * 1.00, dz * 1.00, 0.034, 0.018, PAL.aviationRed);
  }
  return finalizeAcc(acc);
}

function buildFlamingoGeometry() {
  const acc = makeAcc();
  // Long slender legs + plump rose-pink body + arched neck & black-tipped beak
  appendCylinder(acc, -0.08, 0, 0, 0.04, 0.035, 0.85, 5, PAL.roseTrim);
  appendCylinder(acc, 0.08, 0, 0.04, 0.04, 0.035, 0.85, 5, PAL.roseTrim);
  appendBox(acc, 0, 1.02, 0, 1, 0, 0.72, 0.42, 0.36, PAL.flamingoPink);
  appendBeam(acc, 0.28, 1.12, 0, 0.56, 1.68, 0, 0.1, 0.1, PAL.flamingoPink);
  appendBox(acc, 0.65, 1.65, 0, 1, 0, 0.24, 0.14, 0.14, PAL.darkIron);
  return finalizeAcc(acc);
}

function buildSaltPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'tamarisk') {
    appendCylinder(acc, 0, -0.4, 0, 0.32, 0.2, 2.8, 6, TRUNK);
    appendCylinder(acc, 0, 2.5, 0, 2.4, 3.0, 1.5, 7, TAMARISK_GREEN);
    appendCylinder(acc, 0.3, 3.8, -0.2, 2.2, 1.0, 1.3, 7, TAMARISK_BLOOM);
  } else if (kind === 'palm') {
    appendCylinder(acc, 0, -0.4, 0, 0.36, 0.22, 8.6, 6, TRUNK);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(acc, dx * 1.8, 8.6, dz * 1.8, dx, dz, 3.8, 0.22, 0.74, PALM_GREEN);
      appendBox(acc, dx * 3.4, 7.9, dz * 3.4, dx, dz, 1.8, 0.18, 0.55, PALM_GREEN);
    }
  } else {
    // Coastal saltmarsh reed cluster
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      appendBeam(acc, Math.cos(a) * 0.3, -0.2, Math.sin(a) * 0.3, Math.cos(a) * 0.9, 1.85, Math.sin(a) * 0.9, 0.24, 0.24, REED_GREEN);
    }
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D9 — Salt Flats & Coastal Wind Park:
 *  - High-detail Salt Flats group (<1950 m, 8 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - 10 live spinning coastal/offshore wind turbines + 24 pink flamingos + 14 patrolling harvesters
 */
export function build5kmSaltFlatsDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D09_SaltFlats';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D09_SaltFlats_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. 12 Salt Crystal Pyramids, Salt Refinery, Silos, Boardwalks, Rest-Stop & 10 Turbine Masts (1 draw)
  // --------------------------------------------------------------------------
  const structAcc = makeAcc();
  const rotorHosts = [];

  // 12 Gleaming White & Blush-Pink Harvested Salt Crystal Pyramids
  for (const sp of D09_SALT_FLATS.saltPyramids) {
    const w = map5kmToWorld(sp.E, sp.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const col = PAL[sp.tint] || PAL.saltCrystal;
    appendSaltPyramid(structAcc, w.x, y, w.z, sp.base, sp.h, col);
    appendSaltPyramid(proxyAcc, w.x, y, w.z, sp.base, sp.h, col);
  }

  // Artisanal Salt Refinery Complex, Twin Silos, Conveyor & Brine Pump Houses
  const rc = D09_SALT_FLATS.refineryComplex;
  {
    const mh = rc.mainHall;
    const w = map5kmToWorld(mh.E, mh.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(mh.yaw), dirZ = Math.sin(mh.yaw);
    appendBox(structAcc, w.x, y - 2.5, w.z, dirX, dirZ, mh.w + 3, 6.0, mh.d + 3, PAL.bleachedWood);
    appendBox(structAcc, w.x, y + mh.h * 0.5, w.z, dirX, dirZ, mh.w, mh.h, mh.d, PAL.whitewash);
    appendBox(structAcc, w.x, y + mh.h * 0.72, w.z, dirX, dirZ, mh.w + 0.4, 1.8, mh.d + 0.4, PAL.roseTrim);
    appendBox(structAcc, w.x, y + mh.h + 0.75, w.z, dirX, dirZ, mh.w + 1.8, 1.5, mh.d + 1.8, PAL.tealRoof);
    appendBox(structAcc, w.x, y + mh.h + 2.1, w.z, dirX, dirZ, mh.w * 0.85, 1.4, mh.d * 0.42, PAL.saltAqua);
    appendBox(proxyAcc, w.x, y + mh.h * 0.5, w.z, dirX, dirZ, mh.w, mh.h + 2.5, mh.d, PAL.whitewash);
  }
  for (const s of rc.silos) {
    const w = map5kmToWorld(s.E, s.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendCylinder(structAcc, w.x, y - 3.0, w.z, s.r + 0.6, s.r + 0.6, 3.6, 10, PAL.darkIron);
    appendCylinder(structAcc, w.x, y + 0.6, w.z, s.r, s.r, s.h, 12, PAL.saltCrystal);
    appendCylinder(structAcc, w.x, y + 0.6 + s.h, w.z, s.r * 1.04, s.r * 0.25, 2.8, 12, PAL.tealRoof);
    appendCylinder(proxyAcc, w.x, y, w.z, s.r, s.r, s.h + 2.5, 8, PAL.saltCrystal);
  }
  {
    const cv = rc.conveyorToHero;
    const w0 = map5kmToWorld(cv.from[0], cv.from[1]);
    const w1 = map5kmToWorld(cv.to[0], cv.to[1]);
    const y0 = getTerrainHeight5km(w0.x, w0.z) + cv.from[2];
    const y1 = getTerrainHeight5km(w1.x, w1.z) + cv.to[2];
    appendBeam(structAcc, w0.x, y0, w0.z, w1.x, y1, w1.z, 2.8, 2.0, PAL.darkIron);
    appendBeam(structAcc, w0.x, y0 + 1.15, w0.z, w1.x, y1 + 1.15, w1.z, 2.0, 0.7, PAL.saltCrystal);
  }
  for (const ph of rc.pumpHouses) {
    const w = map5kmToWorld(ph.E, ph.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ph.yaw), dirZ = Math.sin(ph.yaw);
    appendBox(structAcc, w.x, y - 2.0, w.z, dirX, dirZ, ph.w + 1.4, 4.6, ph.d + 1.4, PAL.bleachedWood);
    appendBox(structAcc, w.x, y + ph.h * 0.5, w.z, dirX, dirZ, ph.w, ph.h, ph.d, PAL.whitewash);
    appendBox(structAcc, w.x, y + ph.h + 0.6, w.z, dirX, dirZ, ph.w + 1.2, 1.2, ph.d + 1.2, PAL.tealRoof);
  }

  // Coastal Highway Scenic Rest-Stop & Salt-Flats Overlook Pavilion
  {
    const rs = rc.highwayRestStop;
    const w = map5kmToWorld(rs.E, rs.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(rs.yaw), dirZ = Math.sin(rs.yaw);
    appendBox(structAcc, w.x, y - 3.5, w.z, dirX, dirZ, rs.w + 4.5, 7.6, rs.d + 4.5, PAL.bleachedWood);
    appendBox(structAcc, w.x, y + rs.h * 0.5, w.z, dirX, dirZ, rs.w, rs.h, rs.d, PAL.whitewash);
    appendBox(structAcc, w.x, y + rs.h * 0.62, w.z, dirX, dirZ, rs.w + 0.3, 2.4, rs.d + 0.3, PAL.saltAqua);
    appendBox(structAcc, w.x, y + rs.h + 0.7, w.z, dirX, dirZ, rs.w + 4.2, 1.2, rs.d + 4.2, PAL.roseTrim);
    appendBox(proxyAcc, w.x, y + rs.h * 0.5, w.z, dirX, dirZ, rs.w, rs.h + 1.5, rs.d, PAL.roseTrim);
  }

  // 4 Weathered Timber Brine Sluice Boardwalks crisscrossing the salt evaporation bunds
  for (const bw of rc.boardwalks) {
    const w0 = map5kmToWorld(bw.from[0], bw.from[1]);
    const w1 = map5kmToWorld(bw.to[0], bw.to[1]);
    const dx = w1.x - w0.x, dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const f = (s + 0.5) / segs;
      const sx = w0.x + dx * f, sz = w0.z + dz * f;
      const sy = Math.max(5.85, getTerrainHeight5km(sx, sz) + 0.35);
      appendBox(structAcc, sx, sy, sz, dirX, dirZ, len / segs + 0.6, 0.45, bw.width, PAL.bleachedWood);
      if (s % 2 === 0) {
        appendBox(structAcc, sx, sy - 1.4, sz, dirX, dirZ, 0.7, 2.8, bw.width * 0.9, PAL.darkIron);
      }
    }
  }

  // 10 Coastal Bluff & Offshore Sea-Bed Wind Turbines!
  for (const t of D09_SALT_FLATS.coastalTurbines) {
    const w = map5kmToWorld(t.E, t.N);
    const rawY = getTerrainHeight5km(w.x, w.z);
    const baseY = t.offshore ? 0.0 : rawY;
    const dirX = Math.cos(t.yaw || 0), dirZ = Math.sin(t.yaw || 0);

    if (t.offshore) {
      // Offshore bright-yellow marine monopile foundation plunging -14 m into seafloor + safety ring!
      appendCylinder(structAcc, w.x, -14.0, w.z, 4.2, 3.4, 24.0, 10, PAL.monopileYellow);
      appendCylinder(structAcc, w.x, 9.6, w.z, 4.6, 4.6, 0.85, 10, PAL.darkIron);
      appendCylinder(structAcc, w.x, 10.0, w.z, 3.0, 1.5, t.hubH - 10.0, 12, PAL.turbineWhite);
    } else {
      appendCylinder(structAcc, w.x, baseY - 6.0, w.z, 4.6, 4.0, 7.2, 8, PAL.bleachedWood);
      appendCylinder(structAcc, w.x, baseY + 1.0, w.z, 2.9, 2.7, 7.0, 12, PAL.tealRoof);
      appendCylinder(structAcc, w.x, baseY + 8.0, w.z, 2.7, 1.45, t.hubH - 8.0, 12, PAL.turbineWhite);
    }
    const hubY = baseY + t.hubH;
    appendCylinder(structAcc, w.x, baseY + t.hubH * 0.66, w.z, 2.0, 1.92, 2.5, 12, PAL.aviationRed);
    appendBox(structAcc, w.x - dirX * 1.4, hubY + 0.3, w.z - dirZ * 1.4, dirX, dirZ, 11.5, 4.2, 4.0, PAL.turbineWhite);
    appendBox(structAcc, w.x - dirX * 5.2, hubY + 0.5, w.z - dirZ * 5.2, dirX, dirZ, 2.8, 3.6, 3.4, t.offshore ? PAL.monopileYellow : PAL.tealRoof);

    rotorHosts.push({
      x: w.x + dirX * 4.7,
      y: hubY + 0.3,
      z: w.z + dirZ * 4.7,
      yaw: t.yaw || 0,
      bladeR: t.bladeR || 28,
      omega: ((t.rpm || 13.5) * Math.PI * 2) / 60,
      phase: t.phase || 0,
    });

    // Distant proxy turbine mast + 3-blade star
    appendCylinder(proxyAcc, w.x, baseY, w.z, 3.2, 1.5, t.hubH, 6, PAL.turbineWhite);
    const rx = -dirZ, rz = dirX;
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + (t.phase || 0);
      appendBeam(
        proxyAcc,
        w.x + dirX * 4.5,
        hubY,
        w.z + dirZ * 4.5,
        w.x + dirX * 4.5 + rx * Math.sin(a) * t.bladeR,
        hubY + Math.cos(a) * t.bladeR,
        w.z + dirZ * 4.5 + rz * Math.sin(a) * t.bladeR,
        1.8,
        1.2,
        PAL.turbineWhite,
      );
    }
  }

  const structMesh = new THREE.Mesh(
    finalizeAcc(structAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.54, metalness: 0.16 }),
  );
  structMesh.name = 'SaltFlats5km_WorksAndPyramids';
  structMesh.castShadow = true;
  structMesh.receiveShadow = true;
  detailGroup.add(structMesh);

  // --------------------------------------------------------------------------
  // 2. 10 Live Spinning Coastal & Offshore Wind Turbine Rotors (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const rotorInst = new THREE.InstancedMesh(
    buildCoastalTurbineRotorGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.16 }),
    rotorHosts.length,
  );
  rotorInst.name = 'SaltFlats5km_Rotors';
  rotorInst.castShadow = true;
  detailGroup.add(rotorInst);

  // --------------------------------------------------------------------------
  // 3. 24 Wading Pink Salt-Pan Flamingos (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const flamingoInst = new THREE.InstancedMesh(
    buildFlamingoGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.04 }),
    D09_SALT_FLATS.flamingos.length,
  );
  flamingoInst.name = 'SaltFlats5km_Flamingos';
  flamingoInst.castShadow = true;
  detailGroup.add(flamingoInst);

  // --------------------------------------------------------------------------
  // 4. 46 Instanced Coastal Saltmarsh Flora (Tamarisks, Palms, Reeds — 3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
  const plantsByKind = { tamarisk: [], palm: [], reeds: [] };
  for (const pl of D09_SALT_FLATS.plants) (plantsByKind[pl.kind] || plantsByKind.tamarisk).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildSaltPlantGeometry(kind), plantMat, list.length);
    inst.name = `SaltFlats5km_Plants_${kind}`;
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
  // 5. 14 Live Patrolling Salt Harvesters & Coastal Travelers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D09_SALT_FLATS.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    npcCount,
  );
  npcBodyInst.name = 'SaltFlats5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'SaltFlats5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D09_SALT_FLATS.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#fdfbf7');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#277e8a');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 6. Single-Draw Distant Salt Flats Silhouette Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.12 }),
  );
  proxyMesh.name = 'SaltFlats5km_DistantProxy';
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

    // 1. Spin all 10 coastal & offshore wind turbines smoothly
    for (let i = 0; i < rotorHosts.length; i++) {
      const r = rotorHosts[i];
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(elapsed * r.omega + r.phase, -r.yaw, 0, 'YXZ');
      dummy.scale.setScalar(r.bladeR);
      dummy.updateMatrix();
      rotorInst.setMatrixAt(i, dummy.matrix);
    }
    rotorInst.instanceMatrix.needsUpdate = true;

    // 2. Gently animate 24 pink flamingos feeding in the shallow salt pans
    for (let i = 0; i < D09_SALT_FLATS.flamingos.length; i++) {
      const fl = D09_SALT_FLATS.flamingos[i];
      const w = map5kmToWorld(fl.E, fl.N);
      const y = Math.max(5.45, getTerrainHeight5km(w.x, w.z));
      const dip = Math.max(0, Math.sin(elapsed * 0.9 + i * 1.3)) * 0.35;
      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(0, fl.yaw || 0, -dip, 'YXZ');
      dummy.scale.setScalar(1.35);
      dummy.updateMatrix();
      flamingoInst.setMatrixAt(i, dummy.matrix);
    }
    flamingoInst.instanceMatrix.needsUpdate = true;

    // 3. Animate 14 patrolling Salt Harvesters & Coastal Travelers
    for (let i = 0; i < npcCount; i++) {
      const n = D09_SALT_FLATS.npcs[i];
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
      const y = Math.max(5.8, getTerrainHeight5km(w.x, w.z));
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
      saltPyramids: D09_SALT_FLATS.saltPyramids.length,
      turbines: D09_SALT_FLATS.coastalTurbines.length,
      flamingos: D09_SALT_FLATS.flamingos.length,
      plants: D09_SALT_FLATS.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D09 Salt Crystal Pyramids, Refinery & Coastal/Offshore Turbines onto the 5 km map canvas. */
export function draw5kmSaltFlatsOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Gleaming white salt pyramids
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d97b87';
  ctx.lineWidth = 0.8;
  for (const sp of D09_SALT_FLATS.saltPyramids) {
    const u = toU(sp.E), v = toV(sp.N);
    ctx.beginPath();
    ctx.moveTo(u, v - 2.6);
    ctx.lineTo(u + 2.4, v + 2.0);
    ctx.lineTo(u - 2.4, v + 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Coastal & offshore turbines
  ctx.fillStyle = '#ebaf26';
  for (const t of D09_SALT_FLATS.coastalTurbines) {
    ctx.beginPath();
    ctx.arc(toU(t.E), toV(t.N), 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Salt Flats soundscape (coastal salt breeze & shimmering shallow brine lapping). */
export function createSaltFlats5kmAudio() {
  let ctx = null;
  let breezeGain = null;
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
      bp.frequency.value = 680;
      bp.Q.value = 1.1;
      breezeGain = ctx.createGain();
      breezeGain.gain.value = 0;
      src.connect(bp).connect(breezeGain).connect(ctx.destination);
      src.start();
    } catch {
      ctx = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
  }

  function update(dt, cameraPos, elapsed = 0) {
    if (!ctx || !breezeGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1150);
    const lap = 0.72 + 0.28 * Math.sin(elapsed * 0.65);
    breezeGain.gain.setTargetAtTime(proximity * 0.048 * lap, ctx.currentTime, 0.16);
  }

  return { update };
}
