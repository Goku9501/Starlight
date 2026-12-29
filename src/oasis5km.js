// Stage D3: District 3 — Oasis Market Valley (2.8 km E, 1.7 km N).
// Data-driven from world/districts/D03_oasis_market.json with:
//  - Concentric circular travertine bazaar streets + 4 radial market avenues
//  - 4 arched stone canal footbridges spanning the Oasis Circular Canal
//  - 25 m Grand Oasis Souk Dome Pavilion & octagonal Star Fountain landmark
//  - 20 Mediterranean Bazaar Riads & Tea Houses with turquoise/terracotta domes
//  - ~42 colorful Spice, Textile & Produce Market Stalls + lanterns
//  - 6 animated wooden canal skiffs gliding smoothly around the circular canal
//  - ~80 instanced Date Palms, Shade Trees & Flowering Bougainvillea beds
//  - 18 live patrolling Bazaar NPCs + 1-draw distant proxy + Web Audio Oasis soundscape

import * as THREE from 'three';
import D03_OASIS from '../world/districts/D03_oasis_market.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D03_OASIS };

const PAL = {};
for (const [k, hex] of Object.entries(D03_OASIS.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f1e6').toArray();
const DARK = new THREE.Color('#343940').toArray();
const WATER = new THREE.Color('#22b4bd').toArray();
const PALM_GREEN = new THREE.Color('#417a34').toArray();
const SHADE_GREEN = new THREE.Color('#386a38').toArray();
const LEAF_GREEN = new THREE.Color('#47783d').toArray();
const TRUNK = new THREE.Color('#7a5b3e').toArray();

const CX = D03_OASIS.centerEN[0];
const CY = D03_OASIS.centerEN[1];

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

/** Append a sculpted multi-tier Islamic/Mediterranean dome centered at (cx, baseY, cz). */
function appendDome(acc, cx, baseY, cz, radius, height, segs, rgb) {
  const rings = 5;
  for (let r = 0; r < rings; r++) {
    const t0 = r / rings;
    const t1 = (r + 1) / rings;
    const r0 = Math.cos(t0 * Math.PI * 0.5) * radius;
    const r1 = Math.max(0.12, Math.cos(t1 * Math.PI * 0.5) * radius);
    const y0 = baseY + Math.sin(t0 * Math.PI * 0.5) * height;
    const y1 = baseY + Math.sin(t1 * Math.PI * 0.5) * height;
    appendCylinder(acc, cx, y0, cz, r0, r1, y1 - y0, segs, rgb);
  }
}

function groundAtEN(E, N) {
  const w = map5kmToWorld(E, N);
  return getTerrainHeight5km(w.x, w.z);
}

function polarToEN(radius, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return { E: CX + Math.cos(rad) * radius, N: CY + Math.sin(rad) * radius, rad };
}

function isNearCardinalAxis(angleDeg, skipDeg) {
  const norm = ((angleDeg % 90) + 90) % 90;
  return norm < skipDeg || norm > 90 - skipDeg;
}

/** Expand ring-based stall & plant definitions into concrete (E, N, angleDeg) placements. */
export function expandOasisPlacements() {
  const stalls = [];
  for (const ring of D03_OASIS.stallRings) {
    for (let i = 0; i < ring.count; i++) {
      const deg = (i / ring.count) * 360;
      if (isNearCardinalAxis(deg, ring.skipAxisDeg)) continue;
      const p = polarToEN(ring.radius, deg);
      stalls.push({
        E: p.E,
        N: p.N,
        angleDeg: deg,
        radius: ring.radius,
        canopy: ring.canopies[i % ring.canopies.length],
      });
    }
  }
  const plants = [];
  for (const ring of D03_OASIS.plantRings) {
    for (let i = 0; i < ring.count; i++) {
      const deg = ((i + 0.5) / ring.count) * 360;
      if (isNearCardinalAxis(deg, ring.skipAxisDeg)) continue;
      const p = polarToEN(ring.radius, deg);
      plants.push({
        kind: ring.kind,
        E: p.E,
        N: p.N,
        scale: ring.scale * (0.9 + ((i * 7) % 5) * 0.05),
      });
    }
  }
  return { stalls, plants };
}

/** Bridge deck elevation for one of the 4 cardinal stone canal footbridges. */
function bridgeDeckY(br, r) {
  const t = Math.max(0, Math.min(1, (r - br.startR) / (br.endR - br.startR)));
  const p0 = polarToEN(br.startR, br.angleDeg);
  const p1 = polarToEN(br.endR, br.angleDeg);
  const y0 = groundAtEN(p0.E, p0.N) + 0.3;
  const y1 = groundAtEN(p1.E, p1.N) + 0.25;
  const base = y0 + (y1 - y0) * t;
  return Math.max(D03_OASIS.canalWaterY + 3.2, base + Math.sin(t * Math.PI) * br.archLiftM);
}

/** Canonical walking/placement elevation anywhere inside D03 Oasis Market Valley (including arched bridges). */
export function oasisSurfaceY(E, N) {
  const dx = E - CX;
  const dy = N - CY;
  const r = Math.hypot(dx, dy);
  if (r <= D03_OASIS.landmark.plazaRadius + 1) {
    return groundAtEN(CX, CY) + 0.45;
  }
  if (r >= 162 && r <= 231) {
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    for (const br of D03_OASIS.canalBridges) {
      let diff = ((deg - br.angleDeg + 540) % 360) - 180;
      if (Math.abs(diff) < 5.5) return bridgeDeckY(br, r);
    }
  }
  return groundAtEN(E, N) + 0.2;
}

/** Collect 250 m chunk placement inventory for budget validation. */
export function getOasisChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  const { stalls, plants } = expandOasisPlacements();
  add(CX, CY);
  for (const r of D03_OASIS.riads) {
    const p = polarToEN(r.radius, r.angleDeg);
    add(p.E, p.N);
  }
  for (const s of stalls) add(s.E, s.N);
  for (const pl of plants) add(pl.E, pl.N);
  for (const b of D03_OASIS.canalBoats) {
    const p = polarToEN(b.radius, b.angleDeg);
    add(p.E, p.N);
  }
  for (const n of D03_OASIS.npcs) add(CX, CY);
  return counts;
}

function buildOasisPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'palm') {
    // Tall graceful Oasis Date Palm with ringed trunk & 10 arched fronds
    appendCylinder(acc, 0, -0.4, 0, 0.46, 0.26, 10.6, 7, TRUNK);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(acc, dx * 2.1, 10.8, dz * 2.1, dx, dz, 4.4, 0.25, 0.86, PALM_GREEN);
      appendBox(acc, dx * 4.0, 9.8, dz * 4.0, dx, dz, 2.2, 0.2, 0.65, PALM_GREEN);
    }
    appendCylinder(acc, 0, 10.3, 0, 0.9, 0.35, 0.85, 6, PALM_GREEN);
  } else if (kind === 'shade') {
    // Broad lush Oasis Ficus/Olive courtyard shade tree
    appendCylinder(acc, 0, -0.3, 0, 0.48, 0.3, 3.6, 7, TRUNK);
    appendCylinder(acc, 0, 3.2, 0, 1.8, 3.6, 2.0, 8, SHADE_GREEN);
    appendCylinder(acc, 0, 5.2, 0, 3.6, 2.5, 1.8, 8, SHADE_GREEN);
    appendCylinder(acc, 0, 7.0, 0, 2.5, 0.8, 1.2, 8, SHADE_GREEN);
  } else {
    // Canal-side Flowering Bougainvillea & Lush Reed Cluster
    appendCylinder(acc, 0, -0.2, 0, 1.5, 2.2, 1.4, 7, LEAF_GREEN);
    appendCylinder(acc, 0.6, 0.8, 0.5, 1.2, 0.6, 1.3, 7, PAL.bougainvillea);
    appendCylinder(acc, -0.7, 0.7, -0.4, 1.1, 0.5, 1.2, 7, PAL.bougainvillea);
    appendCylinder(acc, 0.1, 1.1, -0.6, 0.9, 0.4, 1.0, 7, PAL.saffron);
  }
  return finalizeAcc(acc);
}

function buildCanalSkiffGeometry() {
  const acc = makeAcc();
  // Slender 11 m wooden Oasis canal skiff facing +Z with striped shade awning
  appendBox(acc, 0, 0.28, 0, 0, 1, 9.6, 0.85, 2.6, PAL.timber);
  appendBox(acc, 0, 0.5, 5.2, 0, 1, 1.6, 0.75, 1.4, PAL.timber);
  appendBox(acc, 0, 0.5, -5.2, 0, 1, 1.6, 0.75, 1.4, PAL.timber);
  // Shade awning poles + canopy (tinted per boat via instanceColor!)
  for (const ox of [-1.05, 1.05]) {
    for (const oz of [-2.0, 2.0]) {
      appendCylinder(acc, ox, 0.6, oz, 0.08, 0.08, 1.9, 5, PAL.travertine);
    }
  }
  appendBox(acc, 0, 2.55, 0, 0, 1, 4.8, 0.16, 2.5, WHITE);
  return finalizeAcc(acc);
}

/**
 * Build Stage D3 — Oasis Market Valley:
 *  - High-detail Oasis bazaar group (<1750 m, ~9 draws)
 *  - Single-draw distant silhouette proxy (>=1750 m, 1 draw)
 *  - Animated canal skiffs & patrolling Bazaar NPCs
 */
export function build5kmOasisDistrict() {
  const root = new THREE.Group();
  root.name = 'District_D03_OasisMarket';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D03_Oasis_Detail';
  const proxyAcc = makeAcc();

  const { stalls, plants } = expandOasisPlacements();
  const centerW = map5kmToWorld(CX, CY);
  const centerY = groundAtEN(CX, CY) + 0.45;

  // --------------------------------------------------------------------------
  // 1. Circular Travertine Streets, Radial Avenues, Star Fountain & 4 Canal Bridges (1 draw)
  // --------------------------------------------------------------------------
  const stoneAcc = makeAcc();

  // Central Octagonal Plaza + Star Reflecting Fountain
  const lm = D03_OASIS.landmark;
  appendCylinder(stoneAcc, centerW.x, centerY - 2.2, centerW.z, lm.plazaRadius + 1.2, lm.plazaRadius, 2.2, 16, PAL.travertine);
  appendCylinder(stoneAcc, centerW.x, centerY, centerW.z, 12.5, 12.8, 0.8, 8, PAL.warmCream);
  appendCylinder(stoneAcc, centerW.x, centerY + 0.6, centerW.z, 11.2, 11.2, 0.25, 8, WATER);
  appendCylinder(stoneAcc, centerW.x, centerY + 0.65, centerW.z, 2.4, 1.6, 2.6, 8, PAL.sandstone);
  appendCylinder(proxyAcc, centerW.x, centerY - 1.2, centerW.z, lm.plazaRadius, lm.plazaRadius, 1.4, 12, PAL.travertine);

  // 2 Concentric Circular Bazaar Streets (64 curved travertine segments each)
  for (const st of D03_OASIS.circularStreets) {
    const segs = 64;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const aMid = (a0 + a1) * 0.5;
      const E = CX + Math.cos(aMid) * st.radius;
      const N = CY + Math.sin(aMid) * st.radius;
      const w = map5kmToWorld(E, N);
      const y = groundAtEN(E, N);
      const segL = (2 * Math.PI * st.radius) / segs + 0.8;
      // Tangent direction in Three.js XZ (note wz = HALF - N -> dZ = -dN)
      const tx = -Math.sin(aMid);
      const tz = -Math.cos(aMid);
      appendBox(stoneAcc, w.x, y - 0.35, w.z, tx, tz, segL, 1.15, st.width, PAL.travertine);
    }
  }

  // 4 Radial Market Avenues (N, S, E, W) + Slender Turquoise Water Rills
  for (const deg of [0, 90, 180, 270]) {
    const rad = (deg * Math.PI) / 180;
    const dirE = Math.cos(rad), dirN = Math.sin(rad);
    const dirX = dirE, dirZ = -dirN;
    for (let r = 38; r <= 162; r += 16) {
      const E = CX + dirE * r;
      const N = CY + dirN * r;
      const w = map5kmToWorld(E, N);
      const y = groundAtEN(E, N);
      appendBox(stoneAcc, w.x, y - 0.35, w.z, dirX, dirZ, 17, 1.2, 11.5, PAL.travertine);
      // Decorative central turquoise garden water rill flanked by warm limestone edging
      if (r >= 44 && r <= 148 && Math.abs(r - 68) > 10 && Math.abs(r - 134) > 10) {
        appendBox(stoneAcc, w.x, y + 0.25, w.z, dirX, dirZ, 15.5, 0.32, 2.2, WATER);
      }
    }
  }

  // 4 Arched Stone Canal Footbridges spanning r = 164..229 m
  for (const br of D03_OASIS.canalBridges) {
    const rad = (br.angleDeg * Math.PI) / 180;
    const dirE = Math.cos(rad), dirN = Math.sin(rad);
    const dirX = dirE, dirZ = -dirN;
    const rx = -dirZ, rz = dirX;
    const segs = 12;
    const stepR = (br.endR - br.startR) / segs;

    for (let i = 0; i < segs; i++) {
      const rMid = br.startR + (i + 0.5) * stepR;
      const E = CX + dirE * rMid;
      const N = CY + dirN * rMid;
      const w = map5kmToWorld(E, N);
      const dy = bridgeDeckY(br, rMid);
      // Stone bridge deck + carved parapets
      appendBox(stoneAcc, w.x, dy - 0.55, w.z, dirX, dirZ, stepR + 0.5, 1.1, br.width, PAL.stoneBridge);
      appendBox(stoneAcc, w.x - rx * (br.width * 0.46), dy + 0.55, w.z - rz * (br.width * 0.46), dirX, dirZ, stepR + 0.3, 1.1, 0.75, PAL.warmCream);
      appendBox(stoneAcc, w.x + rx * (br.width * 0.46), dy + 0.55, w.z + rz * (br.width * 0.46), dirX, dirZ, stepR + 0.3, 1.1, 0.75, PAL.warmCream);
      // Grounded bridge abutment piers at inner & outer canal banks
      if (i === 1 || i === segs - 2) {
        const pierH = Math.max(4, dy - (D03_OASIS.canalWaterY - 3.5));
        appendBox(stoneAcc, w.x, dy - 0.8 - pierH * 0.5, w.z, dirX, dirZ, 3.6, pierH, br.width + 0.8, PAL.sandstone);
      }
      // Golden bridge crest lanterns at midpoint
      if (i === Math.floor(segs / 2)) {
        appendBox(stoneAcc, w.x - rx * (br.width * 0.46), dy + 1.8, w.z - rz * (br.width * 0.46), dirX, dirZ, 0.7, 1.4, 0.7, PAL.gold);
        appendBox(stoneAcc, w.x + rx * (br.width * 0.46), dy + 1.8, w.z + rz * (br.width * 0.46), dirX, dirZ, 0.7, 1.4, 0.7, PAL.gold);
      }
    }
    const midP = polarToEN((br.startR + br.endR) * 0.5, br.angleDeg);
    const midW = map5kmToWorld(midP.E, midP.N);
    appendBox(proxyAcc, midW.x, bridgeDeckY(br, (br.startR + br.endR) * 0.5) - 0.4, midW.z, dirX, dirZ, br.endR - br.startR, 1.5, br.width, PAL.stoneBridge);
  }

  const stoneMesh = new THREE.Mesh(
    finalizeAcc(stoneAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.04 }),
  );
  stoneMesh.name = 'Oasis5km_StreetsAndBridges';
  stoneMesh.receiveShadow = true;
  stoneMesh.castShadow = true;
  detailGroup.add(stoneMesh);

  // --------------------------------------------------------------------------
  // 2. Grand Oasis Souk Dome Pavilion & 20 Arched Bazaar Riads (1 draw)
  // --------------------------------------------------------------------------
  const archAcc = makeAcc();

  // Landmark: 25 m Grand Oasis Souk Dome Pavilion (8 arched piers + turquoise/gold ribbed dome)
  const pavR = lm.pavilionRadius;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = centerW.x + Math.cos(a) * pavR;
    const pz = centerW.z - Math.sin(a) * pavR;
    appendBox(archAcc, px, centerY + 5.4, pz, Math.cos(a), -Math.sin(a), 2.4, 10.8, 2.4, PAL.warmCream);
    appendBox(archAcc, px, centerY + 11.0, pz, Math.cos(a), -Math.sin(a), 3.0, 0.8, 3.0, PAL.gold);
  }
  // Upper octagonal drum ring + golden cornice + gleaming Oasis Teal Dome + finial
  appendCylinder(archAcc, centerW.x, centerY + 10.6, centerW.z, pavR + 1.2, pavR + 0.8, 2.8, 8, PAL.sandstone);
  appendCylinder(archAcc, centerW.x, centerY + 13.4, centerW.z, pavR + 1.5, pavR + 1.5, 0.7, 16, PAL.gold);
  appendDome(archAcc, centerW.x, centerY + 14.0, centerW.z, pavR * 0.94, 11.5, 16, PAL.oasisTeal);
  appendCylinder(archAcc, centerW.x, centerY + 25.2, centerW.z, 0.65, 0.12, 3.6, 8, PAL.gold);
  // Distant proxy Grand Oasis Dome
  appendCylinder(proxyAcc, centerW.x, centerY, centerW.z, pavR + 1.0, pavR + 0.5, 13.5, 8, PAL.sandstone);
  appendDome(proxyAcc, centerW.x, centerY + 13.5, centerW.z, pavR * 0.95, 11.5, 10, PAL.oasisTeal);

  // 20 Mediterranean Bazaar Riads & Courtyard Tea Houses arranged in radial symmetry
  for (const r of D03_OASIS.riads) {
    const p = polarToEN(r.radius, r.angleDeg);
    const w = map5kmToWorld(p.E, p.N);
    const baseY = groundAtEN(p.E, p.N);
    // Align riad tangentially to the circular street (facing inward toward the Oasis Dome!)
    const tx = -Math.sin(p.rad);
    const tz = -Math.cos(p.rad);
    const inX = -Math.cos(p.rad);
    const inZ = Math.sin(p.rad);
    const wallCol = PAL[r.wall] || PAL.warmCream;
    const domeCol = PAL[r.dome] || PAL.oasisTeal;
    const trimCol = PAL[r.trim] || PAL.saffron;

    // Grounded foundation (-2.4 m) + stucco body + parapet wall + accent cornice
    appendBox(archAcc, w.x, baseY + r.h * 0.5 - 1.0, w.z, tx, tz, r.w, r.h + 2.0, r.d, wallCol);
    appendBox(archAcc, w.x, baseY + r.h + 0.45, w.z, tx, tz, r.w + 0.6, 0.9, r.d + 0.6, trimCol);
    // Rooftop Oasis dome crowning each riad
    appendDome(archAcc, w.x, baseY + r.h + 0.85, w.z, Math.min(r.w, r.d) * 0.34, 3.6, 10, domeCol);
    // Ground-floor dark shaded arcade niches facing inward & outward
    for (const off of [-r.w * 0.28, 0, r.w * 0.28]) {
      const ax = w.x + tx * off;
      const az = w.z + tz * off;
      appendBox(archAcc, ax + inX * (r.d * 0.5 + 0.14), baseY + 2.1, az + inZ * (r.d * 0.5 + 0.14), tx, tz, 3.2, 4.0, 0.35, DARK);
      appendBox(archAcc, ax - inX * (r.d * 0.5 + 0.14), baseY + 2.1, az - inZ * (r.d * 0.5 + 0.14), tx, tz, 3.2, 4.0, 0.35, DARK);
    }
    // Proxy silhouette riad + dome
    appendBox(proxyAcc, w.x, baseY + r.h * 0.5, w.z, tx, tz, r.w, r.h, r.d, wallCol);
    appendCylinder(proxyAcc, w.x, baseY + r.h, w.z, Math.min(r.w, r.d) * 0.32, 0.2, 3.2, 6, domeCol);
  }

  const archMesh = new THREE.Mesh(
    finalizeAcc(archAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.06 }),
  );
  archMesh.name = 'Oasis5km_Architecture';
  archMesh.castShadow = true;
  archMesh.receiveShadow = true;
  detailGroup.add(archMesh);

  // --------------------------------------------------------------------------
  // 3. ~42 Vibrant Bazaar Stalls, Striped Cloth Canopies & Lanterns (1 draw)
  // --------------------------------------------------------------------------
  const stallAcc = makeAcc();
  for (let i = 0; i < stalls.length; i++) {
    const s = stalls[i];
    const w = map5kmToWorld(s.E, s.N);
    const y = groundAtEN(s.E, s.N);
    const rad = (s.angleDeg * Math.PI) / 180;
    const tx = -Math.sin(rad), tz = -Math.cos(rad);
    const rx = -tz, rz = tx;
    const col = PAL[s.canopy] || PAL.saffron;
    const accent = i % 2 === 0 ? PAL.warmCream : PAL.gold;

    // 4 Timber stall corner posts
    for (const along of [-3.4, 3.4]) {
      for (const side of [-2.0, 2.0]) {
        appendBox(stallAcc, w.x + tx * along + rx * side, y + 1.8, w.z + tz * along + rz * side, tx, tz, 0.26, 3.8, 0.26, PAL.timber);
      }
    }
    // Colorful market cloth canopy + contrast stripe valance
    appendBox(stallAcc, w.x, y + 3.8, w.z, tx, tz, 7.6, 0.45, 4.8, col);
    appendBox(stallAcc, w.x, y + 4.1, w.z, tx, tz, 3.2, 0.32, 4.85, accent);
    // Timber merchant counter + vibrant spice/ceramic goods mounds
    appendBox(stallAcc, w.x, y + 0.65, w.z, tx, tz, 6.4, 1.15, 1.8, PAL.timber);
    appendBox(stallAcc, w.x - tx * 1.8, y + 1.45, w.z - tz * 1.8, tx, tz, 1.6, 0.55, 1.3, PAL.saffron);
    appendBox(stallAcc, w.x, y + 1.45, w.z, tx, tz, 1.6, 0.55, 1.3, PAL.crimson);
    appendBox(stallAcc, w.x + tx * 1.8, y + 1.45, w.z + tz * 1.8, tx, tz, 1.6, 0.55, 1.3, PAL.oasisTeal);
    // Proxy colorful market ring dots
    appendBox(proxyAcc, w.x, y + 2.0, w.z, tx, tz, 7.2, 3.2, 4.4, col);
  }
  // Warm bazaar lantern posts around Inner Bazaar Ring
  for (let i = 0; i < 16; i++) {
    const deg = ((i + 0.5) / 16) * 360;
    const p = polarToEN(68, deg);
    const w = map5kmToWorld(p.E, p.N);
    const y = groundAtEN(p.E, p.N);
    appendCylinder(stallAcc, w.x, y, w.z, 0.14, 0.1, 4.2, 6, DARK);
    appendBox(stallAcc, w.x, y + 4.35, w.z, 1, 0, 0.55, 0.65, 0.55, PAL.gold);
  }
  const stallMesh = new THREE.Mesh(
    finalizeAcc(stallAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.05 }),
  );
  stallMesh.name = 'Oasis5km_MarketStalls';
  stallMesh.castShadow = true;
  stallMesh.receiveShadow = true;
  detailGroup.add(stallMesh);

  // --------------------------------------------------------------------------
  // 4. 6 Animated Wooden Canal Skiffs gliding around the circular canal (1 draw)
  // --------------------------------------------------------------------------
  const skiffCount = D03_OASIS.canalBoats.length;
  const skiffInst = new THREE.InstancedMesh(
    buildCanalSkiffGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.06 }),
    skiffCount,
  );
  skiffInst.name = 'Oasis5km_CanalSkiffs';
  skiffInst.castShadow = true;
  const tmpColor = new THREE.Color();
  const skiffs = D03_OASIS.canalBoats.map((b, i) => {
    tmpColor.set(D03_OASIS.palette[b.color] || '#e3a432');
    skiffInst.setColorAt(i, tmpColor);
    return { ...b, startRad: (b.angleDeg * Math.PI) / 180, angularSpeed: 0.024 + (i % 2) * 0.004 };
  });
  if (skiffInst.instanceColor) skiffInst.instanceColor.needsUpdate = true;
  detailGroup.add(skiffInst);

  // --------------------------------------------------------------------------
  // 5. ~80 Instanced Oasis Palms, Shade Trees & Flowering Bougainvillea (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { palm: [], shade: [], bougainvillea: [] };
  for (const pl of plants) (plantsByKind[pl.kind] || plantsByKind.palm).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildOasisPlantGeometry(kind), plantMat, list.length);
    inst.name = `Oasis5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = groundAtEN(pl.E, pl.N);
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
  // 6. 18 Live Patrolling Oasis Bazaar NPCs (2 InstancedMesh draws)
  // --------------------------------------------------------------------------
  const npcCount = D03_OASIS.npcs.length;
  const skin = new THREE.Color('#d6a47e').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.3, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  appendCylinder(bodyAcc, 0, 1.82, 0, 0.22, 0.18, 0.12, 7, PAL.warmCream);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.04 }),
    npcCount,
  );
  npcBodyInst.name = 'Oasis5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Oasis5km_NPCs_Legs';

  D03_OASIS.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#e3a432');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#2b3b4c');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 7. Single-Draw Distant Oasis Proxy (>1750 m for 5 km Overview & Top-Down)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05 }),
  );
  proxyMesh.name = 'Oasis5km_DistantProxy';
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

    // Smoothly glide 6 wooden canal skiffs around the circular canal
    for (let i = 0; i < skiffs.length; i++) {
      const sk = skiffs[i];
      const ang = sk.startRad + elapsed * sk.angularSpeed;
      const E = CX + Math.cos(ang) * sk.radius;
      const N = CY + Math.sin(ang) * sk.radius;
      const w = map5kmToWorld(E, N);
      const tx = -Math.sin(ang);
      const tz = -Math.cos(ang);
      const bob = Math.sin(elapsed * 2.0 + i * 1.4) * 0.06;
      dummy.position.set(w.x, D03_OASIS.canalWaterY + bob, w.z);
      dummy.rotation.set(0, Math.atan2(tx, tz), Math.sin(elapsed * 1.5 + i) * 0.025, 'YXZ');
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      skiffInst.setMatrixAt(i, dummy.matrix);
    }
    skiffInst.instanceMatrix.needsUpdate = true;

    // Live patrolling Oasis Bazaar NPCs (circular ring walkers + arched bridge walkers)
    for (let i = 0; i < npcCount; i++) {
      const n = D03_OASIS.npcs[i];
      let E, N, yaw;
      if (n.mode === 'orbit') {
        const ang = ((n.startDeg || 0) * Math.PI) / 180 + (elapsed * n.speed * (n.dir || 1)) / n.radius;
        E = CX + Math.cos(ang) * n.radius;
        N = CY + Math.sin(ang) * n.radius;
        const tx = -Math.sin(ang) * (n.dir || 1);
        const tz = -Math.cos(ang) * (n.dir || 1);
        yaw = Math.atan2(tx, tz);
      } else {
        const span = n.maxR - n.minR;
        const period = (span * 2) / n.speed;
        const cycle = ((elapsed / period + (n.phase || 0)) % 1 + 1) % 1;
        const out = cycle < 0.5;
        const r = n.minR + (out ? cycle * 2 : (1 - cycle) * 2) * span;
        const rad = (n.angleDeg * Math.PI) / 180;
        E = CX + Math.cos(rad) * r;
        N = CY + Math.sin(rad) * r;
        const dx = Math.cos(rad) * (out ? 1 : -1);
        const dz = -Math.sin(rad) * (out ? 1 : -1);
        yaw = Math.atan2(dx, dz);
      }
      const w = map5kmToWorld(E, N);
      const y = oasisSurfaceY(E, N);
      const strideBob = Math.abs(Math.sin(elapsed * 6.4 + i)) * 0.06;

      dummy.position.set(w.x, y + strideBob, w.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(Math.sin(elapsed * 6.4 + i) * 0.14, yaw, 0, 'YXZ');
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
      riads: D03_OASIS.riads.length,
      stalls: stalls.length,
      bridges: D03_OASIS.canalBridges.length,
      canalBoats: skiffs.length,
      plants: plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D03 Oasis circular bazaar streets, 4 canal bridges, riads & turquoise dome onto the 5 km map. */
export function draw5kmOasisOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Concentric circular streets
  ctx.strokeStyle = '#e5d8bf';
  ctx.lineWidth = 1.6;
  for (const st of D03_OASIS.circularStreets) {
    ctx.beginPath();
    ctx.arc(toU(CX), toV(CY), (st.radius / WORLD_5KM) * sizePx, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 4 Radial avenues & canal bridges
  for (const br of D03_OASIS.canalBridges) {
    const a = polarToEN(30, br.angleDeg);
    const b = polarToEN(br.endR, br.angleDeg);
    ctx.beginPath();
    ctx.moveTo(toU(a.E), toV(a.N));
    ctx.lineTo(toU(b.E), toV(b.N));
    ctx.stroke();
  }
  // Bazaar riads
  ctx.fillStyle = '#c45b38';
  for (const r of D03_OASIS.riads) {
    const p = polarToEN(r.radius, r.angleDeg);
    ctx.fillRect(toU(p.E) - 1.5, toV(p.N) - 1.5, 3.0, 3.0);
  }
  // Central Grand Oasis Dome dot
  ctx.fillStyle = '#15979e';
  ctx.beginPath();
  ctx.arc(toU(CX), toV(CY), 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Lazy-unlocked procedural Oasis Market soundscape (bubbling fountain + gentle Mediterranean oud pluck). */
export function createOasis5kmAudio() {
  let ctx = null;
  let waterGain = null;
  let pluckTimer = 3;
  const centerW = map5kmToWorld(CX, CY);
  const scale = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33]; // Warm D Mediterranean scale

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
      bp.frequency.value = 1380;
      bp.Q.value = 1.6;
      waterGain = ctx.createGain();
      waterGain.gain.value = 0;
      src.connect(bp).connect(waterGain).connect(ctx.destination);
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
    if (!ctx || !waterGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 800);
    waterGain.gain.setTargetAtTime(proximity * 0.045, ctx.currentTime, 0.14);

    pluckTimer -= dt;
    if (proximity > 0.3 && pluckTimer <= 0) {
      pluckTimer = 2.8 + Math.random() * 3.5;
      const now = ctx.currentTime;
      const freq = scale[Math.floor(Math.random() * scale.length)];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.016 * proximity, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.5);
    }
  }

  return { update };
}
