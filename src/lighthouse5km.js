// Stage D7: District 7 — Lighthouse Islands Archipelago (0.5 km E, 0.7 km N).
// Data-driven from world/districts/D07_lighthouse_islands.json with:
//  - 46 m Red-and-White Striped Mediterranean Lighthouse + rotating golden Fresnel light beam cone
//  - 20 Whitewashed Keeper's Cottages, North Isle Fishing Hamlet, Stone Chapel, Signal Tower & SE Cay Watchtower
//  - 3 Timber & Stone Ferry/Fishing Piers (Main Island Ferry Terminal, West Archipelago Pier, North Cove Jetty)
//  - 7-Arch Pedestrian Stone/Timber Footbridge connecting Main Lighthouse Island to SE Beacon Cay
//  - 14 Wave-Bobbing Coastal Sailboats & Fishing Skiffs across the archipelago coves
//  - 54 Instanced Coastal Pines, Island Palms & Flowering Oleander Shrubs
//  - 14 Live Patrolling Lighthouse Keepers, Ferry Deckhands & Island Fishermen
//  - 1-Draw Distant Silhouette Proxy (>1950 m) + Web Audio Surf, Gulls & Distant Foghorn Soundscape

import * as THREE from 'three';
import D07_LIGHTHOUSE from '../world/districts/D07_lighthouse_islands.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km } from './terrain5km.js';

export { D07_LIGHTHOUSE };

const PAL = {};
for (const [k, hex] of Object.entries(D07_LIGHTHOUSE.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f7f2e8').toArray();
const DARK_WIN = new THREE.Color('#22303c').toArray();
const PINE_GREEN = new THREE.Color('#345e37').toArray();
const PALM_GREEN = new THREE.Color('#448238').toArray();
const OLEANDER_LEAF = new THREE.Color('#3c6b3b').toArray();
const OLEANDER_BLOOM = new THREE.Color('#e0648f').toArray();
const TRUNK = new THREE.Color('#75563b').toArray();

const CX = D07_LIGHTHOUSE.centerEN[0];
const CY = D07_LIGHTHOUSE.centerEN[1];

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

/** Collect 250 m chunk placement inventory for D07 budget validation. */
export function getLighthouseChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  add(D07_LIGHTHOUSE.lighthouse.E, D07_LIGHTHOUSE.lighthouse.N);
  for (const c of D07_LIGHTHOUSE.cottages) add(c.E, c.N);
  for (const p of D07_LIGHTHOUSE.piers) {
    add(p.from[0], p.from[1]);
    add(p.to[0], p.to[1]);
  }
  for (const fb of D07_LIGHTHOUSE.footbridges) {
    add((fb.from[0] + fb.to[0]) * 0.5, (fb.from[1] + fb.to[1]) * 0.5);
  }
  for (const b of D07_LIGHTHOUSE.boats) add(b.E, b.N);
  for (const pl of D07_LIGHTHOUSE.plants) add(pl.E, pl.N);
  for (const n of D07_LIGHTHOUSE.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

function buildIslandPlantGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'pine') {
    appendCylinder(acc, 0, -0.5, 0, 0.38, 0.22, 5.0, 6, TRUNK);
    appendCylinder(acc, 0.2, 4.4, 0, 3.0, 3.6, 1.7, 8, PINE_GREEN);
    appendCylinder(acc, 0.2, 6.1, 0, 3.4, 1.2, 1.6, 8, PINE_GREEN);
  } else if (kind === 'palm') {
    appendCylinder(acc, 0, -0.4, 0, 0.36, 0.2, 8.2, 6, TRUNK);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(acc, dx * 1.8, 8.2, dz * 1.8, dx, dz, 3.7, 0.22, 0.72, PALM_GREEN);
      appendBox(acc, dx * 3.4, 7.5, dz * 3.4, dx, dz, 1.8, 0.18, 0.55, PALM_GREEN);
    }
  } else {
    // Flowering coastal oleander bush (green foliage + pink blossom clusters)
    appendCylinder(acc, 0, -0.3, 0, 1.3, 1.7, 1.2, 7, OLEANDER_LEAF);
    appendCylinder(acc, 0.4, 0.75, 0.3, 0.65, 0.4, 0.65, 6, OLEANDER_BLOOM);
    appendCylinder(acc, -0.5, 0.65, -0.3, 0.6, 0.35, 0.6, 6, OLEANDER_BLOOM);
    appendCylinder(acc, -0.1, 0.9, 0.5, 0.55, 0.3, 0.55, 6, OLEANDER_BLOOM);
  }
  return finalizeAcc(acc);
}

/** Coastal Sailboat / Fishing Skiff geometry tinted via instanceColor. */
function buildCoastalBoatGeometry() {
  const acc = makeAcc();
  // Hull body (tinted per instance)
  appendBox(acc, 0, 0.45, 0, 1, 0, 9.2, 1.25, 3.2, WHITE);
  appendBox(acc, 4.9, 0.55, 0, 1, 0, 2.2, 1.15, 1.8, WHITE);
  // Timber deck & white cabin coachroof
  appendBox(acc, -0.2, 1.15, 0, 1, 0, 7.8, 0.22, 2.6, PAL.timberDeck);
  appendBox(acc, -0.8, 1.75, 0, 1, 0, 3.2, 1.0, 2.0, PAL.whitewash);
  // Tall sailboat mast & billowing white mainsail
  appendCylinder(acc, 0.8, 1.2, 0, 0.12, 0.08, 9.4, 6, PAL.darkIron);
  appendBox(acc, -0.9, 6.2, 0.12, 1, 0, 3.6, 6.8, 0.14, PAL.sailWhite);
  appendBox(acc, 2.2, 5.2, -0.1, 1, 0, 2.2, 5.2, 0.12, PAL.sailWhite);
  return finalizeAcc(acc);
}

/**
 * Build Stage D7 — Lighthouse Islands Archipelago:
 *  - High-detail Archipelago group (<1950 m, 9 draws)
 *  - 1-draw iconic distant silhouette proxy (>=1950 m)
 *  - Rotating golden Fresnel lighthouse beacon beam + 14 wave-bobbing boats + 14 patrolling keepers
 */
export function build5kmLighthouseDistrict(mood) {
  const root = new THREE.Group();
  root.name = 'District_D07_LighthouseIslands';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D07_Lighthouse_Detail';
  const proxyAcc = makeAcc();

  const centerW = map5kmToWorld(CX, CY);

  // --------------------------------------------------------------------------
  // 1. 46 m Red-and-White Striped Lighthouse + Keeper's Village & Towers (1 draw)
  // --------------------------------------------------------------------------
  const buildAcc = makeAcc();
  const lh = D07_LIGHTHOUSE.lighthouse;
  const lhW = map5kmToWorld(lh.E, lh.N);
  const lhBaseY = getTerrainHeight5km(lhW.x, lhW.z);

  // Octagonal stone headland bastion plinth anchored -8 m into cliff rock
  appendCylinder(buildAcc, lhW.x, lhBaseY - 8.0, lhW.z, lh.baseRadius + 6.5, lh.baseRadius + 5.5, 10.6, 8, PAL.coastalStone);
  appendCylinder(buildAcc, lhW.x, lhBaseY + 2.6, lhW.z, lh.baseRadius + 5.8, lh.baseRadius + 5.8, 0.8, 8, PAL.whitewash);

  // 7 Alternating White & Signal-Red Horizontal Masonry Bands climbing 38 m
  const shaftH = lh.towerHeight - 8.0;
  const bands = 7;
  const bandH = shaftH / bands;
  for (let b = 0; b < bands; b++) {
    const f0 = b / bands;
    const f1 = (b + 1) / bands;
    const r0 = lh.baseRadius + (lh.topRadius - lh.baseRadius) * f0;
    const r1 = lh.baseRadius + (lh.topRadius - lh.baseRadius) * f1;
    const col = b % 2 === 0 ? PAL.whitewash : PAL.beaconRed;
    appendCylinder(buildAcc, lhW.x, lhBaseY + 3.0 + b * bandH, lhW.z, r0, r1, bandH + 0.05, 14, col);
    appendCylinder(proxyAcc, lhW.x, lhBaseY + 3.0 + b * bandH, lhW.z, r0, r1, bandH + 0.05, 8, col);
  }

  // Cantilevered Iron Observation Gallery, Glowing Fresnel Lantern Room & Copper Cupola Roof
  const galleryY = lhBaseY + 3.0 + shaftH;
  appendCylinder(buildAcc, lhW.x, galleryY, lhW.z, lh.topRadius + 1.8, lh.topRadius + 1.8, 0.9, 14, PAL.darkIron);
  appendCylinder(buildAcc, lhW.x, galleryY + 0.9, lhW.z, lh.topRadius + 1.65, lh.topRadius + 1.65, 1.35, 14, PAL.beaconRed);
  // Glowing golden Fresnel glass lantern drum
  const lanternY = galleryY + 1.2;
  appendCylinder(buildAcc, lhW.x, lanternY, lhW.z, lh.topRadius * 0.82, lh.topRadius * 0.82, 4.6, 12, PAL.lanternGold);
  // Copper cupola dome & lightning finial
  appendCylinder(buildAcc, lhW.x, lanternY + 4.6, lhW.z, lh.topRadius * 0.96, lh.topRadius * 0.35, 2.4, 12, PAL.copperDome);
  appendCylinder(buildAcc, lhW.x, lanternY + 7.0, lhW.z, 0.28, 0.08, 3.2, 6, PAL.lanternGold);

  appendCylinder(proxyAcc, lhW.x, lanternY, lhW.z, lh.topRadius, lh.topRadius * 0.4, 7.5, 8, PAL.lanternGold);

  // 20 Whitewashed Keeper's Cottages, Chapel, Signal Tower & SE Cay Watchtower
  for (const c of D07_LIGHTHOUSE.cottages) {
    const w = map5kmToWorld(c.E, c.N);
    const y = getTerrainHeight5km(w.x, w.z);
    const dirX = Math.cos(c.yaw || 0), dirZ = Math.sin(c.yaw || 0);
    const roofCol = PAL[c.roof] || PAL.cobaltBlue;

    // Grounded coastal stone foundation plinth (-6 m)
    appendBox(buildAcc, w.x, y - 2.8, w.z, dirX, dirZ, c.w + 1.4, 6.4, c.d + 1.4, PAL.coastalStone);
    // Sunlit whitewashed walls
    appendBox(buildAcc, w.x, y + c.h * 0.5, w.z, dirX, dirZ, c.w, c.h, c.d, PAL.whitewash);
    // Deep blue shutters / windows band
    appendBox(buildAcc, w.x, y + c.h * 0.56, w.z, dirX, dirZ, c.w + 0.25, 1.2, c.d + 0.25, DARK_WIN);

    if (c.isTower) {
      // Historic maritime stone watchtower battlement parapet + corner lantern
      appendBox(buildAcc, w.x, y + c.h + 0.8, w.z, dirX, dirZ, c.w + 1.1, 1.6, c.d + 1.1, PAL.coastalStone);
      appendBox(buildAcc, w.x, y + c.h + 2.1, w.z, dirX, dirZ, c.w * 0.65, 1.5, c.d * 0.65, roofCol);
      appendBox(buildAcc, w.x, y + c.h + 3.4, w.z, dirX, dirZ, 1.4, 1.4, 1.4, PAL.lanternGold);
    } else {
      // Mediterranean pitched coastal roof
      appendBox(buildAcc, w.x, y + c.h + 0.55, w.z, dirX, dirZ, c.w + 1.2, 1.1, c.d + 1.2, roofCol);
      appendBox(buildAcc, w.x, y + c.h + 1.45, w.z, dirX, dirZ, c.w * 0.78, 1.0, c.d * 0.78, roofCol);
      if (c.bellGable) {
        // Whitewashed Cycladic/Mediterranean stone bell-gable on North Isle Chapel
        appendBox(buildAcc, w.x + dirX * (c.w * 0.44), y + c.h + 3.2, w.z + dirZ * (c.w * 0.44), dirX, dirZ, 1.4, 3.8, 4.2, PAL.whitewash);
        appendCylinder(buildAcc, w.x + dirX * (c.w * 0.44), y + c.h + 3.3, w.z + dirZ * (c.w * 0.44), 0.55, 0.35, 0.9, 6, PAL.lanternGold);
      }
    }
    appendBox(proxyAcc, w.x, y + c.h * 0.5, w.z, dirX, dirZ, c.w, c.h + 1.5, c.d, roofCol);
  }

  const buildMesh = new THREE.Mesh(
    finalizeAcc(buildAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0.1 }),
  );
  buildMesh.name = 'Lighthouse5km_TowerAndVillage';
  buildMesh.castShadow = true;
  buildMesh.receiveShadow = true;
  detailGroup.add(buildMesh);

  // --------------------------------------------------------------------------
  // 2. 3 Grounded Ferry/Fishing Piers + 7-Arch SE Beacon Cay Footbridge (1 draw)
  // --------------------------------------------------------------------------
  const pierAcc = makeAcc();

  for (const p of D07_LIGHTHOUSE.piers) {
    const w0 = map5kmToWorld(p.from[0], p.from[1]);
    const w1 = map5kmToWorld(p.to[0], p.to[1]);
    const dx = w1.x - w0.x, dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const rx = -dirZ, rz = dirX;
    const mx = (w0.x + w1.x) * 0.5, mz = (w0.z + w1.z) * 0.5;
    const y = p.deckY;

    // Timber plank pier deck + coastal stone edging curbs
    appendBox(pierAcc, mx, y - 0.35, mz, dirX, dirZ, len + 4, 0.7, p.width, PAL.timberDeck);
    for (const side of [-1, 1]) {
      appendBox(
        pierAcc,
        mx + rx * side * (p.width * 0.48),
        y + 0.18,
        mz + rz * side * (p.width * 0.48),
        dirX,
        dirZ,
        len + 4,
        0.38,
        0.55,
        PAL.coastalStone,
      );
    }
    // Deep submerged timber/stone pier pilings spaced every ~12 m (plunging to y = -11 m)
    const bays = Math.max(4, Math.round(len / 12));
    for (let i = 0; i <= bays; i++) {
      const f = i / bays;
      const px = w0.x + dx * f;
      const pz = w0.z + dz * f;
      for (const side of [-1, 1]) {
        const lx = px + rx * side * (p.width * 0.42);
        const lz = pz + rz * side * (p.width * 0.42);
        appendCylinder(pierAcc, lx, -11.0, lz, 0.52, 0.46, y + 11.4, 6, PAL.darkIron);
        // Mooring bollard & warm quay post lamp every other bay
        if (i % 2 === 0 && i > 0) {
          appendCylinder(pierAcc, lx, y, lz, 0.3, 0.25, 0.9, 6, PAL.beaconRed);
        }
      }
    }

    // Ferry waiting pavilion shelter with blue-and-white coastal roof
    if (p.hasPavilion) {
      const sx = w0.x + dx * 0.78;
      const sz = w0.z + dz * 0.78;
      for (const sl of [-6.5, 6.5]) {
        for (const sw of [-p.width * 0.34, p.width * 0.34]) {
          appendBox(
            pierAcc,
            sx + dirX * sl + rx * sw,
            y + 2.1,
            sz + dirZ * sl + rz * sw,
            dirX,
            dirZ,
            0.45,
            4.2,
            0.45,
            PAL.whitewash,
          );
        }
      }
      appendBox(pierAcc, sx, y + 4.35, sz, dirX, dirZ, 15.0, 0.65, p.width * 0.86, PAL.cobaltBlue);
      appendBox(pierAcc, sx, y + 4.85, sz, dirX, dirZ, 13.5, 0.45, p.width * 0.64, PAL.whitewash);
    }
    appendBox(proxyAcc, mx, y, mz, dirX, dirZ, len + 2, 1.4, p.width, PAL.timberDeck);
  }

  // 7-Arch Pedestrian Stone & Timber Footbridge spanning from Main Lighthouse Island to SE Beacon Cay
  for (const fb of D07_LIGHTHOUSE.footbridges) {
    const w0 = map5kmToWorld(fb.from[0], fb.from[1]);
    const w1 = map5kmToWorld(fb.to[0], fb.to[1]);
    const dx = w1.x - w0.x, dz = w1.z - w0.z;
    const len = Math.hypot(dx, dz) || 1;
    const dirX = dx / len, dirZ = dz / len;
    const rx = -dirZ, rz = dirX;
    const mx = (w0.x + w1.x) * 0.5, mz = (w0.z + w1.z) * 0.5;
    const y = fb.deckY;

    // Continuous bridge stone & timber deck + whitewashed coastal parapets
    appendBox(pierAcc, mx, y - 0.5, mz, dirX, dirZ, len + 10, 1.1, fb.width, PAL.coastalStone);
    appendBox(pierAcc, mx, y + 0.1, mz, dirX, dirZ, len + 10, 0.25, fb.width - 1.0, PAL.timberDeck);
    for (const side of [-1, 1]) {
      appendBox(
        pierAcc,
        mx + rx * side * (fb.width * 0.46),
        y + 0.75,
        mz + rz * side * (fb.width * 0.46),
        dirX,
        dirZ,
        len + 10,
        1.1,
        0.5,
        PAL.whitewash,
      );
    }
    // 8 Stone Sea-Bed Piers plunging to y = -12 m + coastal lanterns on every pier
    for (let i = 0; i <= fb.arches; i++) {
      const f = i / fb.arches;
      const px = w0.x + dx * f;
      const pz = w0.z + dz * f;
      appendBox(pierAcc, px, (y - 12.5) * 0.5, pz, dirX, dirZ, 4.2, y + 12.0, fb.width + 1.2, PAL.coastalStone);
      appendBox(pierAcc, px, y - 1.5, pz, dirX, dirZ, 5.2, 0.8, fb.width + 1.6, PAL.cobaltBlue);
      if (i > 0 && i < fb.arches) {
        appendCylinder(pierAcc, px + rx * (fb.width * 0.46), y + 1.3, pz + rz * (fb.width * 0.46), 0.14, 0.1, 2.8, 6, PAL.darkIron);
        appendBox(pierAcc, px + rx * (fb.width * 0.46), y + 4.25, pz + rz * (fb.width * 0.46), 1, 0, 0.65, 0.7, 0.65, PAL.lanternGold);
      }
    }
    appendBox(proxyAcc, mx, y, mz, dirX, dirZ, len + 6, 2.2, fb.width, PAL.coastalStone);
  }

  const pierMesh = new THREE.Mesh(
    finalizeAcc(pierAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.08 }),
  );
  pierMesh.name = 'Lighthouse5km_PiersAndBridges';
  pierMesh.castShadow = true;
  pierMesh.receiveShadow = true;
  detailGroup.add(pierMesh);

  // --------------------------------------------------------------------------
  // 3. Rotating Twin Golden Fresnel Lighthouse Beacon Beams with smooth vertex fade (1 additive draw!)
  // --------------------------------------------------------------------------
  const beamAcc = makeAcc();
  const beamLen = 155;
  const beamRad = 16;
  const beamSegs = 16;
  const beamGold = new THREE.Color('#ffe58a').toArray();
  for (const dir of [1, -1]) {
    // 3 rings along the cone so additive light fades smoothly to 0 (invisible) before the far tip
    const rings = [
      { x: dir * 2.6, r: 1.2, intensity: 1.0 },
      { x: dir * (beamLen * 0.45), r: beamRad * 0.48, intensity: 0.32 },
      { x: dir * beamLen, r: beamRad, intensity: 0.0 },
    ];
    const starts = [];
    for (const rg of rings) {
      starts.push(beamAcc.pos.length / 3);
      for (let i = 0; i < beamSegs; i++) {
        const a = (i / beamSegs) * Math.PI * 2;
        beamAcc.pos.push(rg.x, Math.cos(a) * rg.r, Math.sin(a) * rg.r);
        beamAcc.norm.push(0, Math.cos(a), Math.sin(a));
        beamAcc.uv.push(0.5, 0.5);
        beamAcc.col.push(beamGold[0] * rg.intensity, beamGold[1] * rg.intensity, beamGold[2] * rg.intensity);
      }
    }
    for (let r = 0; r < 2; r++) {
      const a0 = starts[r], a1 = starts[r + 1];
      for (let i = 0; i < beamSegs; i++) {
        const next = (i + 1) % beamSegs;
        beamAcc.idx.push(a0 + i, a1 + i, a1 + next, a0 + i, a1 + next, a0 + next);
      }
    }
  }
  const beamMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamMesh = new THREE.Mesh(finalizeAcc(beamAcc), beamMat);
  beamMesh.name = 'Lighthouse5km_BeaconBeam';
  beamMesh.position.set(lhW.x, lanternY + 2.3, lhW.z);
  detailGroup.add(beamMesh);

  // --------------------------------------------------------------------------
  // 4. 14 Wave-Bobbing Coastal Sailboats & Fishing Skiffs (1 InstancedMesh draw)
  // --------------------------------------------------------------------------
  const boatInst = new THREE.InstancedMesh(
    buildCoastalBoatGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.12 }),
    D07_LIGHTHOUSE.boats.length,
  );
  boatInst.name = 'Lighthouse5km_Boats';
  boatInst.castShadow = true;
  const tmpColor = new THREE.Color();
  D07_LIGHTHOUSE.boats.forEach((b, i) => {
    tmpColor.set(D07_LIGHTHOUSE.palette[b.hull] || '#f6f2e8');
    boatInst.setColorAt(i, tmpColor);
  });
  if (boatInst.instanceColor) boatInst.instanceColor.needsUpdate = true;
  detailGroup.add(boatInst);

  // --------------------------------------------------------------------------
  // 5. 54 Instanced Coastal Pines, Island Palms & Flowering Oleander (3 draws)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
  const plantsByKind = { pine: [], palm: [], oleander: [] };
  for (const pl of D07_LIGHTHOUSE.plants) (plantsByKind[pl.kind] || plantsByKind.pine).push(pl);
  const dummy = new THREE.Object3D();

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(buildIslandPlantGeometry(kind), plantMat, list.length);
    inst.name = `Lighthouse5km_Plants_${kind}`;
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
  // 6. 14 Live Patrolling Lighthouse Keepers & Islanders (2 draws)
  // --------------------------------------------------------------------------
  const npcCount = D07_LIGHTHOUSE.npcs.length;
  const skin = new THREE.Color('#d9ab86').toArray();
  const bodyAcc = makeAcc();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.32, 0.68, 0.5, WHITE);
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin);
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    npcCount,
  );
  npcBodyInst.name = 'Lighthouse5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Lighthouse5km_NPCs_Legs';

  D07_LIGHTHOUSE.npcs.forEach((n, i) => {
    tmpColor.set(n.shirt || '#226597');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#f6f2e8');
    npcLegsInst.setColorAt(i, tmpColor);
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 7. Single-Draw Distant Lighthouse Islands Silhouette Proxy (>1950 m)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.1 }),
  );
  proxyMesh.name = 'Lighthouse5km_DistantProxy';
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

    // 1. Rotate golden Fresnel lighthouse beam smoothly
    beamMesh.rotation.y = elapsed * 0.42;
    if (mood) {
      // Additive fog otherwise produces a solid white cone on the horizon.
      const distance = cameraPos ? cameraPos.distanceTo(beamMesh.position) : 0;
      beamMat.opacity=.18*mood.value.x*(1-THREE.MathUtils.smoothstep(distance,260,760));
      beamMesh.visible=beamMat.opacity>.001;
    }

    // 2. Gently bob 14 coastal sailboats & fishing skiffs on Mediterranean swell
    for (let i = 0; i < D07_LIGHTHOUSE.boats.length; i++) {
      const b = D07_LIGHTHOUSE.boats[i];
      const w = map5kmToWorld(b.E, b.N);
      const bob = Math.sin(elapsed * 1.45 + i * 1.3) * 0.22;
      const roll = Math.sin(elapsed * 1.15 + i * 0.9) * 0.055;
      const pitch = Math.cos(elapsed * 1.3 + i * 1.1) * 0.035;
      const scale = b.kind === 'sailboat' ? 1.12 : 0.78;
      dummy.position.set(w.x, -0.15 + bob, w.z);
      dummy.rotation.set(pitch, b.yaw || 0, roll, 'YXZ');
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      boatInst.setMatrixAt(i, dummy.matrix);
    }
    boatInst.instanceMatrix.needsUpdate = true;

    // 3. Animate 14 patrolling Lighthouse Keepers, Deckhands & Islanders
    for (let i = 0; i < npcCount; i++) {
      const n = D07_LIGHTHOUSE.npcs[i];
      const [aE, aN] = n.path[0];
      const [bE, bN] = n.path[1];
      const span = Math.hypot(bE - aE, bN - aN) || 1;
      const period = (span * 2) / (n.speed || 1.35);
      const cyc = ((elapsed / period + i * 0.14) % 1 + 1) % 1;
      const out = cyc < 0.5;
      const f = out ? cyc * 2 : (1 - cyc) * 2;
      const E = aE + (bE - aE) * f;
      const N = aN + (bN - aN) * f;
      const w = map5kmToWorld(E, N);
      const y = typeof n.deckY === 'number' ? n.deckY + 0.1 : getTerrainHeight5km(w.x, w.z);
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
      lighthouseHeight: lh.towerHeight,
      cottages: D07_LIGHTHOUSE.cottages.length,
      piers: D07_LIGHTHOUSE.piers.length,
      footbridges: D07_LIGHTHOUSE.footbridges.length,
      boats: D07_LIGHTHOUSE.boats.length,
      plants: D07_LIGHTHOUSE.plants.length,
      npcs: npcCount,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D07 Lighthouse beacon dot, cottages, piers & SE cay footbridge onto the 5 km map canvas. */
export function draw5kmLighthouseOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Piers & SE footbridge
  ctx.strokeStyle = '#87613d';
  ctx.lineWidth = 2.0;
  for (const p of D07_LIGHTHOUSE.piers) {
    ctx.beginPath();
    ctx.moveTo(toU(p.from[0]), toV(p.from[1]));
    ctx.lineTo(toU(p.to[0]), toV(p.to[1]));
    ctx.stroke();
  }
  ctx.strokeStyle = '#f6f2e8';
  ctx.lineWidth = 1.8;
  for (const fb of D07_LIGHTHOUSE.footbridges) {
    ctx.beginPath();
    ctx.moveTo(toU(fb.from[0]), toV(fb.from[1]));
    ctx.lineTo(toU(fb.to[0]), toV(fb.to[1]));
    ctx.stroke();
  }
  // Whitewashed island cottages
  ctx.fillStyle = '#f6f2e8';
  for (const c of D07_LIGHTHOUSE.cottages) {
    ctx.fillRect(toU(c.E) - 1.4, toV(c.N) - 1.4, 2.8, 2.8);
  }
  // Iconic red-and-gold Lighthouse beacon dot
  const lh = D07_LIGHTHOUSE.lighthouse;
  ctx.fillStyle = '#c93b2b';
  ctx.beginPath();
  ctx.arc(toU(lh.E), toV(lh.N), 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe17d';
  ctx.beginPath();
  ctx.arc(toU(lh.E), toV(lh.N), 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Lazy-unlocked procedural Lighthouse Islands soundscape (rolling surf + resonant distant foghorn). */
export function createLighthouse5kmAudio() {
  let ctx = null;
  let surfGain = null;
  let hornTimer = 6.0;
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
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      surfGain = ctx.createGain();
      surfGain.gain.value = 0;
      src.connect(lp).connect(surfGain).connect(ctx.destination);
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
    if (!ctx || !surfGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - centerW.x, cameraPos.z - centerW.z);
    const proximity = Math.max(0, 1 - dist / 1100);
    const waveMod = 0.65 + 0.35 * Math.sin(elapsed * 0.48);
    surfGain.gain.setTargetAtTime(proximity * 0.055 * waveMod, ctx.currentTime, 0.16);

    hornTimer -= dt;
    if (proximity > 0.2 && hornTimer <= 0) {
      hornTimer = 11 + Math.random() * 8;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110, now);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018 * proximity, now + 0.25);
      g.gain.setValueAtTime(0.018 * proximity, now + 1.5);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
      osc.connect(lp).connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.5);
    }
  }

  return { update };
}
