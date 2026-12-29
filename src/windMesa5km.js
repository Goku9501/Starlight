// Stage D8: District 8 — Wind Mesa Highland Plateau (3.8 km E, 1.6 km N).
// Data-driven from world/districts/D08_wind_mesa.json with:
//  - 14 Giant 3-Blade Wind Turbines (56–68 m hub height, tapered white masts, nacelles, aviation beacons & LIVE spinning rotors)
//  - Wind Control Observatory, 48 m Red-and-White Lattice Meteorological Mast, 2 Blade Service Hangars + Spare Blades
//  - Grid Transformer Substation Yard + 3 High-Voltage Steel Transmission Pylons
//  - Cliffside Scenic Lookout Terrace with Timber Boardwalk, Pergola & Fluttering Wind Socks
//  - 52 Instanced Windswept Highland Plants (wind-bent Cypresses, Plateau Junipers, Golden Scrub)
//  - 14 Live Patrolling Wind Technicians, Engineers & Ridge Hikers
//  - 1-Draw Distant Skyline Proxy (>1950 m) + Web Audio Plateau Wind & Rhythmic Blade Whoosh Soundscape

import * as THREE from 'three';
import D08_WIND_MESA from '../world/districts/D08_wind_mesa.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D08_WIND_MESA };

const PAL = {};
for (const [k, hex] of Object.entries(D08_WIND_MESA.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const CYPRESS_GREEN = new THREE.Color('#2c5731').toArray();
const JUNIPER_GREEN = new THREE.Color('#4d6c40').toArray();
const SCRUB_GOLD = new THREE.Color('#8a8c4a').toArray();
const TRUNK = new THREE.Color('#6c5138').toArray();

const CX = D08_WIND_MESA.centerEN[0];
const CY = D08_WIND_MESA.centerEN[1];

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

/** Collect 250 m chunk placement inventory for D08 budget validation. */
export function getWindMesaChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  for (const t of D08_WIND_MESA.turbines) add(t.E, t.N);
  const cc = D08_WIND_MESA.controlComplex;
  add(cc.observatory.E, cc.observatory.N);
  add(cc.metMast.E, cc.metMast.N);
  for (const h of cc.hangars) add(h.E, h.N);
  add(cc.substation.E, cc.substation.N);
  add(cc.lookout.E, cc.lookout.N);
  for (const py of cc.pylons) add(py.E, py.N);
  for (const pl of D08_WIND_MESA.plants) add(pl.E, pl.N);
  for (const n of D08_WIND_MESA.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

/** Unit-radius (R=1) sleek 3-blade aerodynamic wind turbine rotor in the YZ plane, spinning around local +X! */
function buildTurbineRotorGeometry() {
  const acc = makeAcc();
  // Streamlined nose cone spinner projecting forward along +X
  appendBeam(acc, -0.02, 0, 0, 0.14, 0, 0, 0.11, 0.11, PAL.turbineWhite);
  appendBeam(acc, 0.12, 0, 0, 0.21, 0, 0, 0.06, 0.06, PAL.aviationRed);

  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI * 2;
    const dy = Math.cos(a);
    const dz = Math.sin(a);
    // Tapered 3-section airfoil blade with bright red aviation warning tip
    appendBeam(acc, 0.04, dy * 0.03, dz * 0.03, 0.04, dy * 0.36, dz * 0.36, 0.075, 0.032, PAL.bladeWhite);
    appendBeam(acc, 0.04, dy * 0.35, dz * 0.35, 0.04, dy * 0.80, dz * 0.80, 0.052, 0.024, PAL.bladeWhite);
    appendBeam(acc, 0.04, dy * 0.79, dz * 0.79, 0.04, dy * 1.00, dz * 1.00, 0.034, 0.018, PAL.aviationRed);
  }
  return finalizeAcc(acc);
}

function buildMesaPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'cypress') {
    // Wind-leaning highland Mediterranean cypress
    appendCylinder(acc, 0, -0.4, 0, 0.28, 0.18, 2.2, 6, TRUNK);
    appendCylinder(acc, -0.18, 1.8, 0, 1.0, 1.15, 3.0, 7, CYPRESS_GREEN);
    appendCylinder(acc, -0.45, 4.8, 0, 1.1, 0.65, 3.4, 7, CYPRESS_GREEN);
    appendCylinder(acc, -0.75, 8.2, 0, 0.65, 0.08, 2.6, 7, CYPRESS_GREEN);
  } else if (kind === 'juniper') {
    appendCylinder(acc, 0, -0.3, 0, 0.35, 0.22, 2.4, 6, TRUNK);
    appendCylinder(acc, -0.4, 2.0, 0.1, 1.9, 2.4, 1.5, 7, JUNIPER_GREEN);
    appendCylinder(acc, -0.6, 3.4, -0.1, 1.5, 0.5, 1.2, 7, JUNIPER_GREEN);
  } else {
    appendCylinder(acc, 0, -0.25, 0, 1.5, 1.9, 1.0, 7, SCRUB_GOLD);
    appendCylinder(acc, 0.6, -0.2, 0.4, 0.95, 1.25, 0.85, 6, JUNIPER_GREEN);
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D8 — Wind Mesa Highland Plateau:
 *  - High-detail Wind Mesa group (<1950 m, 7 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - 14 live spinning 3-blade turbines + 14 patrolling wind technicians & hikers
 */
export function build5kmWindMesaDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D08_WindMesa';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D08_WindMesa_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. 14 Wind Turbine Towers/Nacelles, Control Observatory, Met Mast, Hangars, Substation & Lookout (1 draw)
  // --------------------------------------------------------------------------
  const structAcc = makeAcc();
  const rotorHosts = [];

  for (const t of D08_WIND_MESA.turbines) {
    const w = map5kmToWorld(t.E, t.N);
    const baseY = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(t.yaw || 0), dirZ = Math.sin(t.yaw || 0);

    // Concrete octagonal pedestal foundation anchored -7 m into highland bedrock
    appendCylinder(structAcc, w.x, baseY - 7.0, w.z, 5.2, 4.4, 8.2, 8, PAL.gravelPad);
    // Sleek tapered white tubular steel tower mast with teal base trim & aviation red band
    appendCylinder(structAcc, w.x, baseY + 1.0, w.z, 3.1, 2.85, 7.5, 12, PAL.mesaTeal);
    appendCylinder(structAcc, w.x, baseY + 8.5, w.z, 2.85, 1.45, t.hubH - 8.5, 12, PAL.turbineWhite);
    appendCylinder(structAcc, w.x, baseY + t.hubH * 0.65, w.z, 2.02, 1.94, 2.6, 12, PAL.aviationRed);
    // Aerodynamic nacelle housing at hub height + red aviation beacon light on top
    const hubY = baseY + t.hubH;
    appendBox(structAcc, w.x - dirX * 1.4, hubY + 0.3, w.z - dirZ * 1.4, dirX, dirZ, 11.5, 4.2, 4.0, PAL.turbineWhite);
    appendBox(structAcc, w.x - dirX * 5.2, hubY + 0.5, w.z - dirZ * 5.2, dirX, dirZ, 2.8, 3.6, 3.4, PAL.mesaTeal);
    appendCylinder(structAcc, w.x - dirX * 3.0, hubY + 2.4, w.z - dirZ * 3.0, 0.38, 0.38, 1.1, 6, PAL.aviationRed);

    // Rotor hub mount point slightly forward along nacelle facing vector
    rotorHosts.push({
      x: w.x + dirX * 4.7,
      y: hubY + 0.3,
      z: w.z + dirZ * 4.7,
      yaw: t.yaw || 0,
      bladeR: t.bladeR || 28,
      omega: ((t.rpm || 14) * Math.PI * 2) / 60,
      phase: t.phase || 0,
    });

    // Distant silhouette proxy (mast + static 3-blade star so turbines read clearly from 5 km overview!)
    appendCylinder(proxyAcc, w.x, baseY, w.z, 3.2, 1.5, t.hubH, 6, PAL.turbineWhite);
    const rx = -dirZ, rz = dirX;
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + (t.phase || 0);
      const bx = w.x + dirX * 4.5 + rx * Math.sin(a) * t.bladeR;
      const by = hubY + Math.cos(a) * t.bladeR;
      const bz = w.z + dirZ * 4.5 + rz * Math.sin(a) * t.bladeR;
      appendBeam(proxyAcc, w.x + dirX * 4.5, hubY, w.z + dirZ * 4.5, bx, by, bz, 1.8, 1.2, PAL.bladeWhite);
    }
  }

  // Wind Control Observatory Pavilion
  const cc = D08_WIND_MESA.controlComplex;
  {
    const ob = cc.observatory;
    const w = map5kmToWorld(ob.E, ob.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ob.yaw), dirZ = Math.sin(ob.yaw);
    appendBox(structAcc, w.x, y - 4.0, w.z, dirX, dirZ, ob.w + 4, 8.8, ob.d + 4, PAL.dryStone);
    appendBox(structAcc, w.x, y + ob.h * 0.5, w.z, dirX, dirZ, ob.w, ob.h, ob.d, PAL.limestone);
    appendBox(structAcc, w.x, y + ob.h * 0.62, w.z, dirX, dirZ, ob.w + 0.4, 3.8, ob.d + 0.4, PAL.glassSky);
    // Cantilevered white aerodynamic roof wing + rooftop control dome
    appendBox(structAcc, w.x, y + ob.h + 0.8, w.z, dirX, dirZ, ob.w + 5.5, 1.3, ob.d + 4.8, PAL.turbineWhite);
    appendBox(structAcc, w.x, y + ob.h + 1.65, w.z, dirX, dirZ, ob.w * 0.72, 0.6, ob.d * 0.72, PAL.mesaTeal);
    appendCylinder(structAcc, w.x, y + ob.h + 1.9, w.z, 3.2, 2.2, 3.2, 10, PAL.glassSky);
    appendBox(proxyAcc, w.x, y + ob.h * 0.5, w.z, dirX, dirZ, ob.w, ob.h + 2, ob.d, PAL.limestone);
  }

  // 48 m Red-and-White Lattice Meteorological Anemometer Tower
  {
    const mm = cc.metMast;
    const w = map5kmToWorld(mm.E, mm.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendBox(structAcc, w.x, y - 2.5, w.z, 1, 0, 5.5, 6.0, 5.5, PAL.dryStone);
    const segs = 6;
    const segH = mm.height / segs;
    for (let s = 0; s < segs; s++) {
      const col = s % 2 === 0 ? PAL.aviationRed : PAL.turbineWhite;
      const r0 = 2.0 * (1 - (s / segs) * 0.55);
      const r1 = 2.0 * (1 - ((s + 1) / segs) * 0.55);
      appendCylinder(structAcc, w.x, y + s * segH, w.z, r0, r1, segH, 4, col);
      if (s >= 2) {
        appendBox(structAcc, w.x, y + (s + 0.5) * segH, w.z, 1, 0, 8.5, 0.35, 0.35, PAL.darkIron);
      }
    }
    appendCylinder(structAcc, w.x, y + mm.height, w.z, 0.55, 0.55, 1.4, 6, PAL.amberBeacon);
    appendCylinder(proxyAcc, w.x, y, w.z, 1.8, 0.8, mm.height, 4, PAL.aviationRed);
  }

  // 2 Blade Service Hangars + Spare White Turbine Blades on Outdoor Cradles
  for (const h of cc.hangars) {
    const w = map5kmToWorld(h.E, h.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(h.yaw), dirZ = Math.sin(h.yaw);
    const rx = -dirZ, rz = dirX;
    appendBox(structAcc, w.x, y - 3.5, w.z, dirX, dirZ, h.w + 2.4, 7.8, h.d + 2.4, PAL.dryStone);
    appendBox(structAcc, w.x, y + h.h * 0.5, w.z, dirX, dirZ, h.w, h.h, h.d, PAL.limestone);
    appendBox(structAcc, w.x, y + h.h + 0.7, w.z, dirX, dirZ, h.w + 1.6, 1.4, h.d + 1.6, PAL.mesaTeal);
    appendBox(structAcc, w.x, y + 3.2, w.z, dirX, dirZ, h.w + 0.3, 5.2, h.d * 0.55, PAL.darkIron);
    // Spare 22 m white wind blade resting on steel cradles beside the hangar!
    const bx = w.x + rx * (h.d * 0.5 + 5.5);
    const bz = w.z + rz * (h.d * 0.5 + 5.5);
    const by = getTerrainHeight5km(bx, bz);
    appendBox(structAcc, bx, by + 2.1, bz, dirX, dirZ, 22, 1.1, 1.8, PAL.bladeWhite);
    appendBox(structAcc, bx + dirX * 9.5, by + 2.1, bz + dirZ * 9.5, dirX, dirZ, 3.2, 1.12, 1.82, PAL.aviationRed);
    appendBox(structAcc, bx - dirX * 6.0, by + 0.8, bz - dirZ * 6.0, dirX, dirZ, 1.0, 2.2, 2.4, PAL.darkIron);
    appendBox(structAcc, bx + dirX * 6.0, by + 0.8, bz + dirZ * 6.0, dirX, dirZ, 1.0, 2.2, 2.4, PAL.darkIron);
    appendBox(proxyAcc, w.x, y + h.h * 0.5, w.z, dirX, dirZ, h.w, h.h + 1.5, h.d, PAL.mesaTeal);
  }

  // Grid Transformer Substation Yard & 3 Steel Transmission Pylons
  {
    const sub = cc.substation;
    const w = map5kmToWorld(sub.E, sub.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(sub.yaw), dirZ = Math.sin(sub.yaw);
    const rx = -dirZ, rz = dirX;
    appendBox(structAcc, w.x, y - 3.5, w.z, dirX, dirZ, sub.w, 7.6, sub.d, PAL.gravelPad);
    // Low dry-stone perimeter yard walls
    appendBox(structAcc, w.x + rx * (sub.d * 0.48), y + 1.1, w.z + rz * (sub.d * 0.48), dirX, dirZ, sub.w, 2.2, 0.8, PAL.dryStone);
    appendBox(structAcc, w.x - rx * (sub.d * 0.48), y + 1.1, w.z - rz * (sub.d * 0.48), dirX, dirZ, sub.w, 2.2, 0.8, PAL.dryStone);
    // 3 Heavy Teal Transformer Banks & High-Voltage Busbar Gantries
    for (const off of [-7.5, 0, 7.5]) {
      const tx = w.x + dirX * off, tz = w.z + dirZ * off;
      appendBox(structAcc, tx, y + 2.8, tz, dirX, dirZ, 4.4, 4.8, 6.2, PAL.mesaTeal);
      appendCylinder(structAcc, tx, y + 5.2, tz - 1.5, 0.32, 0.25, 2.4, 6, PAL.turbineWhite);
      appendCylinder(structAcc, tx, y + 5.2, tz + 1.5, 0.32, 0.25, 2.4, 6, PAL.turbineWhite);
    }
    appendBox(structAcc, w.x, y + 8.6, w.z, dirX, dirZ, sub.w - 4, 0.7, 0.7, PAL.steelGrey);
  }
  const pylonTops = [];
  for (const py of cc.pylons) {
    const w = map5kmToWorld(py.E, py.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendBox(structAcc, w.x, y - 2.0, w.z, 1, 0, 5.2, 5.0, 5.2, PAL.dryStone);
    appendCylinder(structAcc, w.x, y + 0.5, w.z, 2.4, 0.85, 28.0, 4, PAL.steelGrey);
    appendBox(structAcc, w.x, y + 21.5, w.z, 1, 0, 12.5, 0.8, 0.9, PAL.steelGrey);
    appendBox(structAcc, w.x, y + 26.5, w.z, 1, 0, 9.5, 0.8, 0.9, PAL.steelGrey);
    pylonTops.push([w.x, y + 26.5, w.z]);
  }
  // Overhead high-voltage lines connecting substation pylons northward
  for (let i = 0; i + 1 < pylonTops.length; i++) {
    const a = pylonTops[i], b = pylonTops[i + 1];
    for (const dx of [-3.8, 3.8]) {
      appendBeam(structAcc, a[0] + dx, a[1], a[2], b[0] + dx, b[1], b[2], 0.25, 0.25, PAL.darkIron);
    }
  }

  // Eastern Cliff Scenic Lookout Terrace, Pergola & Fluttering Wind Socks
  {
    const lk = cc.lookout;
    const w = map5kmToWorld(lk.E, lk.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(lk.yaw), dirZ = Math.sin(lk.yaw);
    const rx = -dirZ, rz = dirX;
    appendBox(structAcc, w.x, y - 4.0, w.z, dirX, dirZ, lk.w, 8.8, lk.d, PAL.dryStone);
    appendBox(structAcc, w.x, y + 0.55, w.z, dirX, dirZ, lk.w + 1.2, 0.5, lk.d + 1.2, PAL.timber);
    // Shaded coastal timber pergola
    for (const sx of [-6.5, 6.5]) {
      for (const sz of [-4.2, 4.2]) {
        appendBox(structAcc, w.x + dirX * sx + rx * sz, y + 2.7, w.z + dirZ * sx + rz * sz, dirX, dirZ, 0.5, 4.2, 0.5, PAL.timber);
      }
    }
    appendBox(structAcc, w.x, y + 4.9, w.z, dirX, dirZ, 15.0, 0.55, 10.2, PAL.limestone);
    // Twin red-and-white striped aviation wind socks streaming inland!
    for (const side of [-8.2, 8.2]) {
      const px = w.x + dirX * side, pz = w.z + dirZ * side;
      appendCylinder(structAcc, px, y + 0.5, pz, 0.14, 0.1, 7.2, 6, PAL.turbineWhite);
      appendBeam(structAcc, px, y + 7.2, pz, px - 3.6, y + 6.9, pz + 1.1, 0.75, 0.75, PAL.aviationRed);
    }
  }

  const structMesh = new THREE.Mesh(
    finalizeAcc(structAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.22 }),
  );
  structMesh.name = 'WindMesa5km_TowersAndStructures';
  structMesh.castShadow = true;
  structMesh.receiveShadow = true;
  detailGroup.add(structMesh);

  // --------------------------------------------------------------------------
  // 2. 14 Live Spinning 3-Blade Wind Turbine Rotors (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const rotorInst = new THREE.InstancedMesh(
    buildTurbineRotorGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.16 }),
    rotorHosts.length,
  );
  rotorInst.name = 'WindMesa5km_Rotors';
  rotorInst.castShadow = true;
  detailGroup.add(rotorInst);

  // --------------------------------------------------------------------------
  // 3. 52 Instanced Windswept Highland Flora (Cypresses, Junipers, Scrub — 3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { cypress: [], juniper: [], scrub: [] };
  for (const pl of D08_WIND_MESA.plants) (plantsByKind[pl.kind] || plantsByKind.cypress).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildMesaPlantGeometry(kind), plantMat, list.length);
    inst.name = `WindMesa5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = getTerrainHeight5km(w.x, w.z);
      dummy.position.set(w.x, y - 0.15, w.z);
      dummy.rotation.set(0, kind === 'cypress' ? 0.2 : (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 4. 14 Live Patrolling Wind Technicians & Ridge Hikers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D08_WIND_MESA.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.06 }),
    npcCount,
  );
  npcBodyInst.name = 'WindMesa5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'WindMesa5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D08_WIND_MESA.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#257f8a');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#2e353d');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 5. Single-Draw Distant Wind Mesa Skyline Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.14 }),
  );
  proxyMesh.name = 'WindMesa5km_DistantProxy';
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

    // 1. Spin all 14 giant 3-blade wind turbine rotors smoothly around their nacelle axes!
    for (let i = 0; i < rotorHosts.length; i++) {
      const r = rotorHosts[i];
      dummy.position.set(r.x, r.y, r.z);
      // Order YXZ: first yaw around world Y to match nacelle facing, then spin around local X!
      dummy.rotation.set(elapsed * r.omega + r.phase, -r.yaw, 0, 'YXZ');
      dummy.scale.setScalar(r.bladeR);
      dummy.updateMatrix();
      rotorInst.setMatrixAt(i, dummy.matrix);
    }
    rotorInst.instanceMatrix.needsUpdate = true;

    // 2. Animate 14 patrolling Wind Technicians & Hikers
    for (let i = 0; i < npcCount; i++) {
      const n = D08_WIND_MESA.npcs[i];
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
      turbines: D08_WIND_MESA.turbines.length,
      hangars: D08_WIND_MESA.controlComplex.hangars.length,
      pylons: D08_WIND_MESA.controlComplex.pylons.length,
      plants: D08_WIND_MESA.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D08 Wind Mesa turbine markers & control station onto the 5 km map canvas. */
export function draw5kmWindMesaOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Control center footprint
  const ob = D08_WIND_MESA.controlComplex.observatory;
  ctx.fillStyle = '#257f8a';
  ctx.fillRect(toU(ob.E) - 2.5, toV(ob.N) - 2.0, 5, 4);
  // 14 crisp white wind-turbine markers
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d13d2e';
  ctx.lineWidth = 1.0;
  for (const t of D08_WIND_MESA.turbines) {
    ctx.beginPath();
    ctx.arc(toU(t.E), toV(t.N), 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Wind Mesa soundscape (high plateau wind + rhythmic turbine blade whoosh). */
export function createWindMesa5kmAudio() {
  let ctx = null;
  let windGain = null;
  let whooshGain = null;
  const centerW = map5kmToWorld(CX, CY);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      const src1 = ctx.createBufferSource();
      src1.buffer = buf;
      src1.loop = true;
      const bp1 = ctx.createBiquadFilter();
      bp1.type = 'bandpass';
      bp1.frequency.value = 520;
      bp1.Q.value = 1.2;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      src1.connect(bp1).connect(windGain).connect(ctx.destination);
      src1.start();

      const src2 = ctx.createBufferSource();
      src2.buffer = buf;
      src2.loop = true;
      const lp2 = ctx.createBiquadFilter();
      lp2.type = 'lowpass';
      lp2.frequency.value = 260;
      whooshGain = ctx.createGain();
      whooshGain.gain.value = 0;
      src2.connect(lp2).connect(whooshGain).connect(ctx.destination);
      src2.start();
    } catch {
      ctx = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', unlock, { once: true, capture: true });
    window.addEventListener('keydown', unlock, { once: true, capture: true });
  }

  function update(dt, cameraPos, elapsed = 0) {
    if (!ctx || !windGain || !whooshGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1100);
    windGain.gain.setTargetAtTime(proximity * 0.055, ctx.currentTime, 0.16);
    const bladePulse = 0.4 + 0.6 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 4.4), 2);
    whooshGain.gain.setTargetAtTime(proximity * 0.032 * bladePulse, ctx.currentTime, 0.08);
  }

  return { update };
}
