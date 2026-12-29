// Stage D12: District 12 — Observatory Peak & Radio Array (0.7 km E, 4.6 km N, +241 m summit).
// Data-driven from world/districts/D12_observatory_peak.json with:
//  - Grand Aurelia Zenith Observatory (22 m drum + LIVE rotating 20.5 m slotted astronomical dome & optical tube!)
//  - 3 Auxiliary Spherical Research Telescope Domes across the summit ridges
//  - 6 Steerable Parabolic Radio Telescope Dishes (concrete pedestals + LIVE sky-scanning parabolic bowls & feed tripods!)
//  - Astrophysics Research Lodge, Visitor Planetarium, Mountain Helipad & 2 Switchback Scenic Overlooks
//  - 56 Instanced High-Altitude Alpine Flora (Snow-Dusted Firs, Silver Spruces, Limestone Boulders)
//  - 14 Live Patrolling Astronomers, Radio Engineers & Summit Hikers
//  - 1-Draw Distant Alpine Silhouette Proxy (>1950 m) + Web Audio Alpine Wind & Deep-Space Telemetry Soundscape

import * as THREE from 'three';
import D12_OBS from '../world/districts/D12_observatory_peak.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D12_OBS };

const PAL = {};
for (const [k, hex] of Object.entries(D12_OBS.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f9fb').toArray();
const FIR_GREEN = new THREE.Color('#274732').toArray();
const SPRUCE_SILVER = new THREE.Color('#446458').toArray();
const SNOW_TIP = new THREE.Color('#e8eff2').toArray();
const BOULDER_GREY = new THREE.Color('#c2bdb4').toArray();
const TRUNK = new THREE.Color('#5c4430').toArray();

const CX = D12_OBS.centerEN[0];
const CY = D12_OBS.centerEN[1];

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

/** Smooth segmented spherical observatory dome with an optional dark viewing shutter slit. */
function appendHemisphereDome(acc, cx, baseY, cz, radius, rings, segs, rgb, slitRgb = null) {
  for (let r = 0; r < rings; r++) {
    const t0 = (r / rings) * (Math.PI * 0.5);
    const t1 = ((r + 1) / rings) * (Math.PI * 0.5);
    const y0 = baseY + Math.sin(t0) * radius;
    const y1 = baseY + Math.sin(t1) * radius;
    const rad0 = Math.cos(t0) * radius;
    const rad1 = Math.cos(t1) * radius;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const isSlit = slitRgb && i === 0 && r < rings - 1;
      const col = isSlit ? slitRgb : rgb;
      const base = acc.pos.length / 3;
      acc.pos.push(
        cx + c0 * rad0, y0, cz - s0 * rad0,
        cx + c1 * rad0, y0, cz - s1 * rad0,
        cx + c1 * rad1, y1, cz - s1 * rad1,
        cx + c0 * rad1, y1, cz - s0 * rad1,
      );
      acc.norm.push(
        c0 * Math.cos(t0), Math.sin(t0), -s0 * Math.cos(t0),
        c1 * Math.cos(t0), Math.sin(t0), -s1 * Math.cos(t0),
        c1 * Math.cos(t1), Math.sin(t1), -s1 * Math.cos(t1),
        c0 * Math.cos(t1), Math.sin(t1), -s0 * Math.cos(t1),
      );
      acc.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let k = 0; k < 4; k++) acc.col.push(col[0], col[1], col[2]);
      acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
}

/** Collect 250 m chunk placement inventory for D12 budget validation. */
export function getObservatoryChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(D12_OBS.mainDome.E, D12_OBS.mainDome.N);
  for (const ad of D12_OBS.auxDomes) add(ad.E, ad.N);
  for (const d of D12_OBS.radioDishes) add(d.E, d.N);
  add(D12_OBS.campus.researchLodge.E, D12_OBS.campus.researchLodge.N);
  add(D12_OBS.campus.planetarium.E, D12_OBS.campus.planetarium.N);
  add(D12_OBS.campus.helipad.E, D12_OBS.campus.helipad.N);
  for (const pl of D12_OBS.plants) add(pl.E, pl.N);
  for (const n of D12_OBS.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

/** Rotating 20.5 m Slotted Astronomical Dome + Optical Telescope Barrel peeking out the slit! */
function buildRotatingMainDomeGeometry(radius) {
  const acc = makeAcc();
  appendCylinder(acc, 0, 0, 0, radius + 0.6, radius + 0.6, 1.8, 20, PAL.titanium);
  appendHemisphereDome(acc, 0, 1.6, 0, radius, 8, 20, PAL.domeWhite, PAL.slitDark);
  // Dual shutter arch ribs flanking the dark viewing slit along +X
  appendBeam(acc, radius * 0.92, 4.5, -2.8, 0, radius + 1.8, -2.8, 1.1, 1.1, PAL.titanium);
  appendBeam(acc, radius * 0.92, 4.5, 2.8, 0, radius + 1.8, 2.8, 1.1, 1.1, PAL.titanium);
  // Giant optical telescope barrel peeking out at 45° elevation!
  appendBeam(acc, 0, 8.0, 0, radius * 0.92, radius * 0.96, 0, 3.6, 3.6, PAL.astroBlue);
  appendBeam(acc, radius * 0.88, radius * 0.92, 0, radius * 1.02, radius * 1.06, 0, 4.0, 4.0, PAL.copperTrim);
  return finalizeAcc(acc);
}

/** Steerable 22 m Parabolic Radio Telescope Dish + Counterweight Yoke + Tripod Feed Horn! */
function buildRadioDishGeometry() {
  const acc = makeAcc();
  // Azimuth fork yoke & dish backing truss
  appendBox(acc, 0, 1.2, 0, 1, 0, 3.8, 3.4, 5.2, PAL.titanium);
  // Concave parabolic white dish bowl facing forward-upward (+X, +Y at ~48° elevation)
  const segs = 14;
  const rInner = 2.6, rMid = 6.8, rOuter = 11.2;
  // Tilted dish local frame: forward axis u = (0.68, 0.73, 0), up axis v = (-0.73, 0.68, 0), right = (0, 0, 1)
  const ux = 0.68, uy = 0.73;
  const vx = -0.73, vy = 0.68;
  const cx = 1.6, cy = 4.2;
  function dishPt(r, a, depth) {
    const ca = Math.cos(a), sa = Math.sin(a);
    return [
      cx + ux * depth + vx * (r * ca),
      cy + uy * depth + vy * (r * ca),
      r * sa,
    ];
  }
  const rings = [
    { r: 0.4, d: 0.0 },
    { r: rInner, d: 0.35 },
    { r: rMid, d: 1.5 },
    { r: rOuter, d: 3.4 },
  ];
  for (let ri = 0; ri < rings.length - 1; ri++) {
    const aR = rings[ri], bR = rings[ri + 1];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p00 = dishPt(aR.r, a0, aR.d);
      const p01 = dishPt(aR.r, a1, aR.d);
      const p11 = dishPt(bR.r, a1, bR.d);
      const p10 = dishPt(bR.r, a0, bR.d);
      // Front reflective white face
      let base = acc.pos.length / 3;
      for (const p of [p00, p10, p11, p01]) {
        acc.pos.push(p[0], p[1], p[2]);
        acc.norm.push(ux, uy, 0);
        acc.uv.push(0.5, 0.5);
        acc.col.push(PAL.domeWhite[0], PAL.domeWhite[1], PAL.domeWhite[2]);
      }
      acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      // Rear titanium backing face
      base = acc.pos.length / 3;
      for (const p of [p00, p01, p11, p10]) {
        acc.pos.push(p[0], p[1], p[2]);
        acc.norm.push(-ux, -uy, 0);
        acc.uv.push(0.5, 0.5);
        acc.col.push(PAL.titanium[0], PAL.titanium[1], PAL.titanium[2]);
      }
      acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  // Tripod feed horn legs converging at focal point 9.5 m in front of dish center
  const focal = [cx + ux * 9.5, cy + uy * 9.5, 0];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const basePt = dishPt(rMid, a, 1.5);
    appendBeam(acc, basePt[0], basePt[1], basePt[2], focal[0], focal[1], focal[2], 0.42, 0.42, PAL.astroBlue);
  }
  appendBeam(acc, focal[0] - ux * 1.0, focal[1] - uy * 1.0, 0, focal[0] + ux * 1.0, focal[1] + uy * 1.0, 0, 1.5, 1.5, PAL.copperTrim);
  return finalizeAcc(acc);
}

function buildAlpinePlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'fir') {
    appendCylinder(acc, 0, -0.5, 0, 0.36, 0.2, 2.5, 6, TRUNK);
    appendCylinder(acc, 0, 2.0, 0, 2.6, 0.9, 3.5, 7, FIR_GREEN);
    appendCylinder(acc, 0, 4.8, 0, 2.0, 0.5, 3.2, 7, FIR_GREEN);
    appendCylinder(acc, 0, 7.2, 0, 1.3, 0.1, 2.6, 7, SNOW_TIP);
  } else if (kind === 'spruce') {
    appendCylinder(acc, 0, -0.5, 0, 0.32, 0.18, 2.2, 6, TRUNK);
    appendCylinder(acc, 0, 1.8, 0, 2.2, 0.7, 3.2, 7, SPRUCE_SILVER);
    appendCylinder(acc, 0, 4.3, 0, 1.6, 0.15, 3.0, 7, SPRUCE_SILVER);
  } else {
    // Pale alpine limestone boulder cluster
    appendCylinder(acc, 0, -0.5, 0, 2.2, 1.4, 1.8, 6, BOULDER_GREY);
    appendCylinder(acc, 1.2, -0.4, 0.8, 1.3, 0.8, 1.2, 5, PAL.alpineStone);
  }
  return finalizeAcc(acc);
}

/**
 * Build Stage D12 — Observatory Peak & Radio Array:
 *  - High-detail Alpine Observatory group (<1950 m, 8 draws)
 *  - 1-draw iconic distant summit proxy (>=1950 m)
 *  - Live rotating 20.5 m slotted Zenith Dome + 6 sky-scanning Radio Dishes + 14 patrolling astronomers
 */
export function build5kmObservatoryDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D12_ObservatoryPeak';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D12_Observatory_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. Main Dome Drum, 3 Auxiliary Domes, 6 Dish Pedestals, Research Lodge, Planetarium, Helipad & Overlooks (1 draw)
  // --------------------------------------------------------------------------
  const structAcc = makeAcc();

  // Grand Observatory Drum Pedestal inside observatory_summit_loop
  const md = D12_OBS.mainDome;
  const mdW = map5kmToWorld(md.E, md.N);
  const mdBaseY = getTerrainHeight5km(mdW.x, mdW.z);
  appendCylinder(structAcc, mdW.x, mdBaseY - 6.0, mdW.z, md.drumRadius + 5.5, md.drumRadius + 4.5, 7.2, 16, PAL.alpineStone);
  appendCylinder(structAcc, mdW.x, mdBaseY + 1.0, mdW.z, md.drumRadius, md.drumRadius, md.drumHeight, 18, PAL.alpineStone);
  appendCylinder(structAcc, mdW.x, mdBaseY + md.drumHeight * 0.55, mdW.z, md.drumRadius + 0.4, md.drumRadius + 0.4, 2.4, 18, PAL.astroBlue);
  // Cantilevered exterior observation walkway balcony
  appendCylinder(structAcc, mdW.x, mdBaseY + md.drumHeight - 0.8, mdW.z, md.drumRadius + 3.2, md.drumRadius + 3.2, 1.1, 18, PAL.titanium);
  // Proxy grand dome
  appendCylinder(proxyAcc, mdW.x, mdBaseY, mdW.z, md.drumRadius, md.drumRadius, md.drumHeight, 10, PAL.alpineStone);
  appendHemisphereDome(proxyAcc, mdW.x, mdBaseY + md.drumHeight, mdW.z, md.domeRadius, 5, 10, PAL.domeWhite, PAL.slitDark);

  // 3 Auxiliary Spherical Research Telescope Domes
  for (const ad of D12_OBS.auxDomes) {
    const w = map5kmToWorld(ad.E, ad.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendCylinder(structAcc, w.x, y - 7.0, w.z, ad.r + 2.6, ad.r + 1.6, 8.0, 12, PAL.alpineStone);
    appendCylinder(structAcc, w.x, y + 0.8, w.z, ad.r, ad.r, ad.drumH, 14, PAL.alpineStone);
    appendCylinder(structAcc, w.x, y + ad.drumH * 0.65, w.z, ad.r + 0.3, ad.r + 0.3, 1.6, 14, PAL.astroBlue);
    appendHemisphereDome(structAcc, w.x, y + 0.8 + ad.drumH, w.z, ad.r * 0.96, 6, 14, PAL.domeWhite, PAL.slitDark);
    appendCylinder(proxyAcc, w.x, y, w.z, ad.r, ad.r, ad.drumH, 8, PAL.alpineStone);
    appendHemisphereDome(proxyAcc, w.x, y + ad.drumH, w.z, ad.r, 4, 8, PAL.domeWhite);
  }

  // 6 Grounded Concrete Pedestal Bases for the Live Tracking Parabolic Radio Dishes
  const dishHosts = [];
  for (const d of D12_OBS.radioDishes) {
    const w = map5kmToWorld(d.E, d.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const pedH = 9.5 * (d.scale || 1);
    appendCylinder(structAcc, w.x, y - 8.0, w.z, 4.6, 3.2, pedH + 8.0, 10, PAL.alpineStone);
    appendCylinder(structAcc, w.x, y + pedH - 1.2, w.z, 3.6, 3.6, 1.4, 10, PAL.astroBlue);
    dishHosts.push({ x: w.x, y: y + pedH, z: w.z, yaw: d.yaw || 0, scale: d.scale || 1, phase: d.phase || 0 });
    // Proxy dish silhouette
    appendCylinder(proxyAcc, w.x, y, w.z, 3.5, 2.5, pedH, 6, PAL.alpineStone);
    appendCylinder(proxyAcc, w.x, y + pedH + 1.5, w.z, 4.5 * d.scale, 10.5 * d.scale, 3.5, 8, PAL.domeWhite);
  }

  // Summit Research Campus: Research Lodge, Visitor Planetarium, Helipad & Switchback Overlooks
  const cp = D12_OBS.campus;
  for (const [b, accent] of [
    [cp.researchLodge, PAL.astroBlue],
    [cp.planetarium, PAL.copperTrim],
  ]) {
    const w = map5kmToWorld(b.E, b.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(b.yaw), dirZ = Math.sin(b.yaw);
    appendBox(structAcc, w.x, y - 6.0, w.z, dirX, dirZ, b.w + 4.0, 12.8, b.d + 4.0, PAL.alpineStone);
    appendBox(structAcc, w.x, y + b.h * 0.5, w.z, dirX, dirZ, b.w, b.h, b.d, PAL.domeWhite);
    appendBox(structAcc, w.x, y + b.h * 0.62, w.z, dirX, dirZ, b.w + 0.35, 3.2, b.d + 0.35, PAL.glassSky);
    appendBox(structAcc, w.x, y + b.h + 0.7, w.z, dirX, dirZ, b.w + 3.2, 1.3, b.d + 3.2, accent);
    appendBox(proxyAcc, w.x, y + b.h * 0.5, w.z, dirX, dirZ, b.w, b.h + 1.5, b.d, PAL.domeWhite);
  }

  // Alpine Mountain Helipad with crisp white "H" & Amber Corner Beacons
  {
    const hp = cp.helipad;
    const w = map5kmToWorld(hp.E, hp.N);
    const y = getTerrainHeight5km(w.x, w.z);
    appendCylinder(structAcc, w.x, y - 6.5, w.z, hp.r + 1.5, hp.r + 1.0, 7.6, 16, PAL.alpineStone);
    appendCylinder(structAcc, w.x, y + 1.0, w.z, hp.r, hp.r, 0.4, 16, PAL.helipadGrey);
    // Bold white H marking on pad
    appendBox(structAcc, w.x - 3.2, y + 1.45, w.z, 1, 0, 1.6, 0.16, 8.8, PAL.domeWhite);
    appendBox(structAcc, w.x + 3.2, y + 1.45, w.z, 1, 0, 1.6, 0.16, 8.8, PAL.domeWhite);
    appendBox(structAcc, w.x, y + 1.45, w.z, 1, 0, 6.4, 0.16, 1.6, PAL.domeWhite);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      appendCylinder(structAcc, w.x + Math.cos(a) * (hp.r - 0.8), y + 1.3, w.z - Math.sin(a) * (hp.r - 0.8), 0.35, 0.35, 0.6, 6, PAL.beaconAmber);
    }
  }

  // 2 Switchback Scenic Overlook Terraces
  for (const ov of cp.switchbackOverlooks) {
    const w = map5kmToWorld(ov.E, ov.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(ov.yaw), dirZ = Math.sin(ov.yaw);
    appendBox(structAcc, w.x, y - 5.0, w.z, dirX, dirZ, ov.w, 10.6, ov.d, PAL.alpineStone);
    appendBox(structAcc, w.x, y + 0.6, w.z, dirX, dirZ, ov.w + 1.0, 0.45, ov.d + 1.0, PAL.timber);
  }

  const structMesh = new THREE.Mesh(
    finalizeAcc(structAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.2 }),
  );
  structMesh.name = 'Observatory5km_DomesAndCampus';
  structMesh.castShadow = true;
  structMesh.receiveShadow = true;
  detailGroup.add(structMesh);

  // --------------------------------------------------------------------------
  // 2. Live Rotating 20.5 m Slotted Astronomical Zenith Dome (1 draw!)
  // --------------------------------------------------------------------------
  const mainDomeMesh = new THREE.Mesh(
    buildRotatingMainDomeGeometry(md.domeRadius),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.34 }),
  );
  mainDomeMesh.name = 'Observatory5km_MainDome';
  mainDomeMesh.position.set(mdW.x, mdBaseY + 1.0 + md.drumHeight, mdW.z);
  mainDomeMesh.castShadow = true;
  detailGroup.add(mainDomeMesh);

  // --------------------------------------------------------------------------
  // 3. 6 Live Sky-Scanning Parabolic Radio Telescope Dishes (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const dishInst = new THREE.InstancedMesh(
    buildRadioDishGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.28 }),
    dishHosts.length,
  );
  dishInst.name = 'Observatory5km_RadioDishes';
  dishInst.castShadow = true;
  detailGroup.add(dishInst);

  // --------------------------------------------------------------------------
  // 4. 56 Instanced Alpine Firs, Silver Spruces & Limestone Boulders (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { fir: [], spruce: [], boulder: [] };
  for (const pl of D12_OBS.plants) (plantsByKind[pl.kind] || plantsByKind.fir).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildAlpinePlantGeometry(kind), plantMat, list.length);
    inst.name = `Observatory5km_Plants_${kind}`;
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
  // 5. 14 Live Patrolling Astronomers, Radio Engineers & Summit Hikers (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D12_OBS.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    npcCount,
  );
  npcBodyInst.name = 'Observatory5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Observatory5km_NPCs_Legs';

  const tmpColor = new THREE.Color();
  D12_OBS.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#f7f9fb');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#1e2730');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 6. Single-Draw Distant Observatory Peak Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.2 }),
  );
  proxyMesh.name = 'Observatory5km_DistantProxy';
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

    // 1. Slowly slew Grand Astronomical Dome to track the sky
    mainDomeMesh.rotation.y = elapsed * 0.12;

    // 2. Gently scan all 6 parabolic radio telescope dishes across deep space
    for (let i = 0; i < dishHosts.length; i++) {
      const d = dishHosts[i];
      const slew = Math.sin(elapsed * 0.18 + d.phase) * 0.35;
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, d.yaw + slew, 0);
      dummy.scale.setScalar(d.scale);
      dummy.updateMatrix();
      dishInst.setMatrixAt(i, dummy.matrix);
    }
    dishInst.instanceMatrix.needsUpdate = true;

    // 3. Animate 14 patrolling Astronomers & Summit Hikers
    for (let i = 0; i < npcCount; i++) {
      const n = D12_OBS.npcs[i];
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
      const y = getTerrainHeight5km(w.x, w.z);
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
      domes: D12_OBS.auxDomes.length + 1,
      radioDishes: D12_OBS.radioDishes.length,
      plants: D12_OBS.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D12 Observatory Peak domes & radio dish array onto the 5 km map canvas. */
export function draw5kmObservatoryOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Main & auxiliary white observatory domes
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2b6f94';
  ctx.lineWidth = 1.2;
  const md = D12_OBS.mainDome;
  ctx.beginPath();
  ctx.arc(toU(md.E), toV(md.N), 4.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const ad of D12_OBS.auxDomes) {
    ctx.beginPath();
    ctx.arc(toU(ad.E), toV(ad.N), 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // 6 Radio dishes
  ctx.fillStyle = '#56aac0';
  for (const d of D12_OBS.radioDishes) {
    ctx.beginPath();
    ctx.arc(toU(d.E), toV(d.N), 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Observatory Peak soundscape (high alpine wind + faint deep-space radio telemetry pings). */
export function createObservatory5kmAudio() {
  let ctx = null;
  let alpineGain = null;
  let pingTimer = 5.0;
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
      bp.frequency.value = 420;
      bp.Q.value = 1.8;
      alpineGain = ctx.createGain();
      alpineGain.gain.value = 0;
      src.connect(bp).connect(alpineGain).connect(ctx.destination);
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
    if (!ctx || !alpineGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1000);
    alpineGain.gain.setTargetAtTime(proximity * 0.052, ctx.currentTime, 0.16);

    pingTimer -= dt;
    if (proximity > 0.25 && pingTimer <= 0) {
      pingTimer = 5.0 + Math.random() * 6.0;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.setValueAtTime(1975, now + 0.12);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.009 * proximity, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.5);
    }
  }

  return { update };
}
