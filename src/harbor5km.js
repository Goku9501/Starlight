// Stage D1: District 1 — Turquoise Harbor & Docks (2.3 km E, 0.8 km N).
// Data-driven from world/districts/D01_harbor.json with:
//  - Curved stone breakwaters + twin Red/Green Harbor Entrance Beacon Lighthouses
//  - Stepped travertine seawall + 5 multi-finger piers with grounded pilings
//  - 8 Mediterranean port warehouses/arcades + 29 m Port Master Clock Tower landmark
//  - 3 Port Teal gantry cargo cranes + stacked shipping containers
//  - 18 gently bobbing instanced sailboats, fishing trawlers & cargo barges
//  - 38 instanced coastal Date Palms, Umbrella Pines & Olive planters
//  - 14 live patrolling Harbor NPCs (Captain, Officers, Dockworkers, Fishermen, Visitors)
//  - 1-draw distant silhouette proxy (>1750 m) + Web Audio coastal harbor soundscape

import * as THREE from 'three';
import D01_HARBOR from '../world/districts/D01_harbor.json' with { type: 'json' };
import { WORLD_5KM, map5kmToWorld, map5kmToChunk } from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km } from './terrain5km.js';

export { D01_HARBOR };

const PAL = {};
for (const [k, hex] of Object.entries(D01_HARBOR.palette)) {
  PAL[k] = new THREE.Color(hex).toArray();
}
const WHITE = new THREE.Color('#f4efe4').toArray();
const DARK = new THREE.Color('#303840').toArray();
const GLASS = new THREE.Color('#274a5c').toArray();
const GOLD = new THREE.Color('#e6b95c').toArray();
const FOLIAGE_PALM = new THREE.Color('#477a38').toArray();
const FOLIAGE_PINE = new THREE.Color('#375d32').toArray();
const FOLIAGE_OLIVE = new THREE.Color('#657b46').toArray();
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
  // Top cap (+Y normal)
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

/** Append a pitched Mediterranean gable roof centered at (cx, eaveY, cz) along X (width w) and Z (depth d). */
function appendGableRoof(acc, cx, eaveY, cz, w, d, ridgeH, rgb) {
  const hw = w * 0.5 + 0.7;
  const hd = d * 0.5 + 0.7;
  const topY = eaveY + ridgeH;
  const slopeLen = Math.hypot(hd, ridgeH);
  const ny = hd / slopeLen;
  const nz = ridgeH / slopeLen;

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

  const fl = [cx - hw, eaveY, cz + hd];
  const fr = [cx + hw, eaveY, cz + hd];
  const bl = [cx - hw, eaveY, cz - hd];
  const br = [cx + hw, eaveY, cz - hd];
  const rl = [cx - hw, topY, cz];
  const rr = [cx + hw, topY, cz];

  // South slope (+Z), North slope (-Z), West gable (-X), East gable (+X)
  pushQuad(fl, fr, rr, rl, [0, ny, nz]);
  pushQuad(br, bl, rl, rr, [0, ny, -nz]);
  pushTri(bl, fl, rl, [-1, 0, 0]);
  pushTri(fr, br, rr, [1, 0, 0]);
}

/** Canonical walking/placement elevation anywhere inside D01 Harbor. */
export function harborSurfaceY(E, N) {
  const sw = D01_HARBOR.seawall;
  if (E >= sw.minE && E <= sw.maxE && N >= sw.southN && N <= sw.northN) {
    return sw.deckY;
  }
  for (const p of D01_HARBOR.piers) {
    if (Math.abs(E - p.E) <= p.width * 0.5 + 1.0 && N <= p.startN && N >= p.endN) {
      return p.material === 'stone' ? D01_HARBOR.quayDeckY : D01_HARBOR.pierDeckY;
    }
  }
  for (const bw of D01_HARBOR.breakwaters) {
    for (let i = 1; i < bw.points.length; i++) {
      const [ax, ay] = bw.points[i - 1];
      const [bx, by] = bw.points[i];
      const vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((E - ax) * vx + (N - ay) * vy) / (vx * vx + vy * vy || 1)));
      if (Math.hypot(E - (ax + vx * t), N - (ay + vy * t)) <= bw.widthM * 0.5 + 1) {
        return bw.topY;
      }
    }
  }
  const w = map5kmToWorld(E, N);
  return getTerrainHeight5km(w.x, w.z);
}

/** Collect 250 m chunk placement inventory for budget validation. */
export function getHarborChunkInventory() {
  const counts = new Map();
  const add = (E, N) => {
    const ch = map5kmToChunk(E, N);
    counts.set(ch.key, (counts.get(ch.key) || 0) + 1);
  };
  for (const p of D01_HARBOR.piers) add(p.E, (p.startN + p.endN) * 0.5);
  for (const l of D01_HARBOR.landmarks) add(l.E, l.N);
  for (const wh of D01_HARBOR.warehouses) add(wh.E, wh.N);
  for (const c of D01_HARBOR.cranes) add(c.E, c.N);
  for (const c of D01_HARBOR.containers) add(c.E, c.N);
  for (const b of D01_HARBOR.boats) add(b.E, b.N);
  for (const pl of D01_HARBOR.plants) add(pl.E, pl.N);
  for (const n of D01_HARBOR.npcs) add(n.path[0][0], n.path[0][1]);
  return counts;
}

/** Build instanced sailboat/trawler/barge prototype geometries (unit length = 14 m, centered at waterline). */
function buildBoatGeometry(kind) {
  const acc = makeAcc();
  if (kind === 'sailboat') {
    // Sleek hull + cabin + tall mast + bright triangular canvas sail
    appendBox(acc, 0, 0.35, 0, 0, 1, 13.0, 1.3, 3.8, WHITE);
    appendBox(acc, 0, 0.9, 6.8, 0, 1, 2.2, 1.1, 2.1, WHITE);
    appendBox(acc, 0, 1.35, -0.8, 0, 1, 5.4, 0.85, 2.6, PAL.warmPlaster);
    appendBox(acc, 0, 1.1, 0, 0, 1, 12.2, 0.2, 3.5, PAL.timber);
    // Tall mast + horizontal boom + bright sail panel
    appendCylinder(acc, 0, 1.4, 0.8, 0.16, 0.1, 14.5, 6, PAL.limestone);
    appendBox(acc, 0, 3.8, -2.0, 0, 1, 5.8, 0.18, 0.18, PAL.limestone);
    // Curved triangular canvas strips. Keep a separate normal per side so
    // the leeward face still catches skylight as the mooring swings.
    function sail(foot, clew, headY, offset) {
      const at = (t, u) => [
        offset + 0.58 * Math.sin(Math.PI * u) * (1 - t),
        3.95 + (headY - 3.95) * t,
        foot + (clew - foot) * u * (1 - t),
      ];
      for (let row = 0; row < 5; row++)
        for (let i = 0; i < 6; i++) {
          const u = i / 6,
            v = (i + 1) / 6,
            low = row / 5,
            high = (row + 1) / 5;
          const a = at(low, u),
            b = at(low, v),
            c = at(high, v),
            d = at(high, u);
          for (const sign of [-1, 1]) {
            const base = acc.pos.length / 3;
            const normal = new THREE.Vector3()
              .subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a))
              .cross(new THREE.Vector3(...d).sub(new THREE.Vector3(...a)))
              .normalize()
              .multiplyScalar(sign);
            const shade = row === 0 && i > 1 ? PAL.portTeal : WHITE;
            for (const p of [a, b, c, d]) {
              acc.pos.push(...p);
              acc.norm.push(...normal.toArray());
              acc.uv.push(0, 0);
              acc.col.push(...shade);
            }
            acc.idx.push(...(sign === 1 ? [base, base + 1, base + 2] : [base, base + 2, base + 1]));
            if (row < 4)
              acc.idx.push(...(sign === 1 ? [base, base + 2, base + 3] : [base, base + 3, base + 2]));
          }
        }
    }
    sail(0.58, -4.95, 15.45, 0.1);
    sail(1.02, 6.38, 13.83, -0.1);
    for (const side of [-1, 1]) {
      appendBox(acc, side * 1.31, 1.5, -0.8, 0, 1, 4.75, 0.36, 0.04, GLASS);
      appendBox(acc, side * 1.92, 0.8, 0, 0, 1, 12.96, 0.16, 0.05, PAL.limestone);
    }
  } else if (kind === 'trawler') {
    // Sturdy Mediterranean fishing launch with wheelhouse & A-frame derrick
    appendBox(acc, 0, 0.55, 0, 0, 1, 15.0, 1.8, 4.8, WHITE);
    appendBox(acc, 0, 1.3, 7.8, 0, 1, 2.4, 1.4, 2.8, WHITE);
    appendBox(acc, 0, 1.5, 0, 0, 1, 14.2, 0.2, 4.4, PAL.timber);
    appendBox(acc, 0, 2.9, 1.6, 0, 1, 4.8, 2.4, 3.6, PAL.warmPlaster);
    appendBox(acc, 0, 3.2, 2.2, 0, 1, 3.8, 0.9, 3.7, GLASS);
    appendCylinder(acc, 0, 1.6, -2.5, 0.22, 0.14, 7.5, 6, DARK);
  } else {
    // Coastal cargo barge with stacked deck containers + stern wheelhouse
    appendBox(acc, 0, 0.9, 0, 0, 1, 25.0, 2.4, 7.8, WHITE);
    appendBox(acc, 0, 2.2, 0, 0, 1, 24.0, 0.25, 7.4, DARK);
    appendBox(acc, 0, 3.5, 2.8, 0, 1, 9.0, 2.5, 5.6, PAL.portTeal);
    appendBox(acc, 0, 3.5, -5.2, 0, 1, 6.5, 2.5, 5.6, PAL.saffron);
    appendBox(acc, 0, 4.2, -10.2, 0, 1, 4.2, 3.8, 6.2, PAL.warmPlaster);
    appendBox(acc, 0, 5.0, -9.6, 0, 1, 3.6, 1.0, 6.3, GLASS);
  }
  return finalizeAcc(acc);
}

/** Build instanced coastal tree trunk/planter + foliage canopy geometries. */
function buildPlantGeometries(kind) {
  const trunkAcc = makeAcc();
  const canopyAcc = makeAcc();
  if (kind === 'palm') {
    // Travertine stone planter + gently arched date palm trunk
    appendBox(trunkAcc, 0, 0.45, 0, 0, 1, 2.4, 0.9, 2.4, PAL.quayStone);
    appendCylinder(trunkAcc, 0, 0.8, 0, 0.48, 0.28, 9.2, 7, TRUNK);
    // 8 radiating arched palm fronds around crown at y = 10.0 m
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      appendBox(canopyAcc, dx * 2.0, 10.2, dz * 2.0, dx, dz, 4.2, 0.26, 0.85, FOLIAGE_PALM);
      appendBox(canopyAcc, dx * 3.8, 9.4, dz * 3.8, dx, dz, 2.2, 0.2, 0.65, FOLIAGE_PALM);
    }
    appendCylinder(canopyAcc, 0, 9.8, 0, 0.9, 0.4, 0.9, 6, FOLIAGE_PALM);
  } else if (kind === 'pine') {
    // Classic Mediterranean Umbrella Pine (tall trunk + sculpted broad flat canopy)
    appendCylinder(trunkAcc, 0, -0.4, 0, 0.55, 0.35, 8.8, 7, TRUNK);
    appendCylinder(canopyAcc, 0, 7.6, 0, 2.2, 4.6, 1.8, 8, FOLIAGE_PINE);
    appendCylinder(canopyAcc, 0, 9.3, 0, 4.6, 3.6, 1.5, 8, FOLIAGE_PINE);
    appendCylinder(canopyAcc, 0, 10.7, 0, 3.5, 1.2, 1.0, 8, FOLIAGE_PINE);
  } else {
    // Coastal Olive tree in travertine planter
    appendBox(trunkAcc, 0, 0.45, 0, 0, 1, 2.2, 0.9, 2.2, PAL.quayStone);
    appendCylinder(trunkAcc, 0, 0.8, 0, 0.38, 0.26, 2.8, 6, TRUNK);
    appendCylinder(canopyAcc, 0, 3.1, 0, 1.2, 2.4, 1.6, 7, FOLIAGE_OLIVE);
    appendCylinder(canopyAcc, 0, 4.6, 0, 2.4, 1.4, 1.4, 7, FOLIAGE_OLIVE);
  }
  return { trunk: finalizeAcc(trunkAcc), canopy: finalizeAcc(canopyAcc) };
}

/**
 * Build the complete Stage D1 Turquoise Harbor & Docks district with:
 *  - High-detail harbor group (<1750 m, ~11 draws)
 *  - Single-draw distant silhouette proxy (>=1750 m, 1 draw)
 *  - Live boat bobbing & patrolling Harbor NPC animations
 */
// Keep a clear east-west lane through spawn, with stalls framing the walk to Matteo.
export const QUAY_STALLS = [[2296,927],[2302,927],[2316,927],[2322,927],[2299,911],[2305,911],[2322,898],[2328,898]];
export function build5kmHarborDistrict(lighting) {
  const root = new THREE.Group();
  root.name = 'District_D01_Harbor';

  const detailGroup = new THREE.Group();
  detailGroup.name = 'D01_Harbor_Detail';
  const proxyAcc = makeAcc();

  // --------------------------------------------------------------------------
  // 1. Stone Seawall, Curved Breakwaters & Twin Harbor Entrance Beacons (1 draw)
  // --------------------------------------------------------------------------
  const masonryAcc = makeAcc();
  const sw = D01_HARBOR.seawall;
  const swCenter = map5kmToWorld((sw.minE + sw.maxE) * 0.5, (sw.southN + sw.northN) * 0.5);
  const swW = sw.maxE - sw.minE;
  const swD = sw.northN - sw.southN;
  // Grounded deep down to -4.5 m into seabed so zero floating edges
  const swBottom = -4.5;
  const swH = sw.deckY - swBottom;
  appendBox(masonryAcc, swCenter.x, swBottom + swH * 0.5, swCenter.z, 1, 0, swW, swH, swD, PAL.quayStone);
  appendBox(proxyAcc, swCenter.x, swBottom + swH * 0.5, swCenter.z, 1, 0, swW, swH, swD, PAL.quayStone);
  // Crisp coping curb along waterfront seawall lip
  const lipW = map5kmToWorld((sw.minE + sw.maxE) * 0.5, sw.southN + 1.0);
  appendBox(masonryAcc, lipW.x, sw.deckY + 0.2, lipW.z, 1, 0, swW, 0.45, 2.0, PAL.limestone);

  // Curved rock-armor breakwaters + Twin Beacon Lighthouses
  for (const bw of D01_HARBOR.breakwaters) {
    const pts = bw.points.map(([E, N]) => map5kmToWorld(E, N));
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const mx = (a.x + b.x) * 0.5, mz = (a.z + b.z) * 0.5;
      // Wide submerged armor rock base (-8 m to +1.8 m) + upper stone walkway deck (+1.8 to +3.4 m)
      appendBox(masonryAcc, mx, -3.1, mz, dx / len, dz / len, len + 8, 9.8, bw.widthM + 8, PAL.breakwaterStone);
      appendBox(masonryAcc, mx, 2.6, mz, dx / len, dz / len, len + 5, 1.6, bw.widthM, PAL.quayStone);
      // Outer wave parapet wall
      const outSign = bw.id === 'west_breakwater' ? -1 : 1;
      const rx = -dz / len, rz = dx / len;
      appendBox(
        masonryAcc,
        mx + rx * outSign * (bw.widthM * 0.44),
        bw.topY + 0.75,
        mz + rz * outSign * (bw.widthM * 0.44),
        dx / len,
        dz / len,
        len + 4,
        1.5,
        1.8,
        PAL.limestone,
      );
      appendBox(proxyAcc, mx, 0.5, mz, dx / len, dz / len, len + 6, 5.8, bw.widthM + 4, PAL.breakwaterStone);
    }

    // Harbor Entrance Beacon Lighthouse at breakwater tip
    const tip = pts.at(-1);
    const beaconCol = new THREE.Color(bw.beaconColor).toArray();
    appendCylinder(masonryAcc, tip.x, bw.topY - 0.3, tip.z, 5.2, 4.8, 1.6, 12, PAL.quayStone);
    appendCylinder(masonryAcc, tip.x, bw.topY + 1.2, tip.z, 3.6, 2.3, 12.5, 12, WHITE);
    appendCylinder(masonryAcc, tip.x, bw.topY + 6.5, tip.z, 3.1, 2.8, 2.4, 12, beaconCol);
    appendCylinder(masonryAcc, tip.x, bw.topY + 13.7, tip.z, 2.8, 2.8, 0.6, 12, DARK);
    appendCylinder(masonryAcc, tip.x, bw.topY + 14.3, tip.z, 1.9, 1.9, 2.6, 10, GOLD);
    appendCylinder(masonryAcc, tip.x, bw.topY + 16.9, tip.z, 2.5, 0.2, 2.2, 10, beaconCol);
    // Proxy silhouette beacon
    appendCylinder(proxyAcc, tip.x, bw.topY, tip.z, 3.8, 2.2, 17, 8, WHITE);
  }

  const masonryMesh = new THREE.Mesh(
    finalizeAcc(masonryAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.04 }),
  );
  masonryMesh.name = 'Harbor5km_SeawallAndBreakwaters';
  masonryMesh.receiveShadow = true;
  masonryMesh.castShadow = true;
  detailGroup.add(masonryMesh);

  // --------------------------------------------------------------------------
  // 2. Five Multi-Finger Piers & Grounded Pilings + Central Pavilion (1 draw)
  // --------------------------------------------------------------------------
  const pierAcc = makeAcc();
  for (const p of D01_HARBOR.piers) {
    const midN = (p.startN + p.endN) * 0.5;
    const len = p.startN - p.endN;
    const deckY = p.material === 'stone' ? D01_HARBOR.quayDeckY : D01_HARBOR.pierDeckY;
    const w = map5kmToWorld(p.E, midN);
    const deckCol = p.material === 'stone' ? PAL.quayStone : PAL.timber;

    if (p.material === 'stone') {
      const pierH = deckY + 6.0;
      appendBox(pierAcc, w.x, -6.0 + pierH * 0.5, w.z, 0, 1, len, pierH, p.width, deckCol);
      appendBox(pierAcc, w.x, deckY + 0.15, w.z, 0, 1, len, 0.3, p.width + 0.5, PAL.limestone);
    } else {
      // Timber deck + rows of grounded pilings reaching seabed (-8.5 m)
      appendBox(pierAcc, w.x, deckY - 0.35, w.z, 0, 1, len, 0.7, p.width, deckCol);
      const pileH = deckY + 8.5;
      for (let n = p.startN - 8; n >= p.endN + 4; n -= 14) {
        const pw = map5kmToWorld(p.E, n);
        for (const ox of [-p.width * 0.42, p.width * 0.42]) {
          appendCylinder(pierAcc, pw.x + ox, -8.5, pw.z, 0.42, 0.4, pileH, 6, PAL.darkTimber);
        }
      }
    }
    appendBox(proxyAcc, w.x, deckY - 0.5, w.z, 0, 1, len, 2.2, p.width, deckCol);

    // Timber finger docks for marina slips
    for (const f of p.fingers || []) {
      const fx = p.E + f.side * (p.width * 0.5 + f.len * 0.5);
      const fw = map5kmToWorld(fx, f.N);
      appendBox(pierAcc, fw.x, deckY - 0.3, fw.z, 1, 0, f.len, 0.55, f.width, PAL.timber);
      const endW = map5kmToWorld(p.E + f.side * (p.width * 0.5 + f.len - 1.5), f.N);
      appendCylinder(pierAcc, endW.x, -8.5, endW.z, 0.35, 0.35, deckY + 9.4, 6, PAL.darkTimber);
    }

    // Central Pier Mediterranean Pavilion & Arches
    if (p.pavilion) {
      const tipW = map5kmToWorld(p.E, p.endN + 14);
      appendBox(pierAcc, tipW.x, deckY + 0.35, tipW.z, 1, 0, 13, 0.7, 13, PAL.limestone);
      for (const ox of [-5.2, 5.2]) {
        for (const oz of [-5.2, 5.2]) {
          appendCylinder(pierAcc, tipW.x + ox, deckY + 0.6, tipW.z + oz, 0.5, 0.44, 5.6, 8, WHITE);
        }
      }
      appendGableRoof(pierAcc, tipW.x, deckY + 6.2, tipW.z, 13.5, 13.5, 3.2, PAL.portTeal);
    }
  }

  // Timber gangway linking East Breakwater tip (2445, 595) to Harbor Ferry Pier (2450, 560)
  {
    const a = map5kmToWorld(2445, 595);
    const b = map5kmToWorld(2450, 566);
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    appendBox(pierAcc, (a.x + b.x) * 0.5, 2.45, (a.z + b.z) * 0.5, dx / len, dz / len, len, 0.6, 5.2, PAL.timber);
    for (const frac of [0.25, 0.5, 0.75]) {
      appendCylinder(pierAcc, a.x + dx * frac, -8.5, a.z + dz * frac, 0.4, 0.4, 11.0, 6, PAL.darkTimber);
    }
  }

  const pierMesh = new THREE.Mesh(
    finalizeAcc(pierAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.04 }),
  );
  pierMesh.name = 'Harbor5km_PiersAndPilings';
  pierMesh.receiveShadow = true;
  pierMesh.castShadow = true;
  detailGroup.add(pierMesh);

  // --------------------------------------------------------------------------
  // 3. Mediterranean Port Warehouses, Arcades & Clock Tower Landmark (1 draw)
  // --------------------------------------------------------------------------
  const archAcc = makeAcc();
  for (const wh of D01_HARBOR.warehouses) {
    const w = map5kmToWorld(wh.E, wh.N);
    const baseY = harborSurfaceY(wh.E, wh.N);
    const wallCol = PAL[wh.wall] || PAL.limestone;
    const roofCol = PAL[wh.roof] || PAL.terracotta;
    // Grounded plinth (-0.8 m below quay so zero floating gap)
    appendBox(archAcc, w.x, baseY + wh.h * 0.5 - 0.4, w.z, 1, 0, wh.w, wh.h + 0.8, wh.d, wallCol);
    // Warm stone base band & cornice
    appendBox(archAcc, w.x, baseY + 0.7, w.z, 1, 0, wh.w + 0.5, 1.4, wh.d + 0.5, PAL.quayStone);
    appendBox(archAcc, w.x, baseY + wh.h - 0.2, w.z, 1, 0, wh.w + 0.8, 0.55, wh.d + 0.8, PAL.limestone);
    // Pitched Mediterranean terracotta/teal gable roof
    const ridgeH = wh.style === 'warehouse' ? 4.2 : 3.4;
    appendGableRoof(archAcc, w.x, baseY + wh.h, w.z, wh.w, wh.d, ridgeH, roofCol);

    // Waterfront facade arched loading doors / windows on south (+Z) & north (-Z) faces
    const bays = Math.max(3, Math.floor(wh.w / 8));
    for (let i = 0; i < bays; i++) {
      const bx = w.x - wh.w * 0.4 + ((i + 0.5) / bays) * wh.w * 0.8;
      // Lower cargo bay or arcade doorway
      const doorCol = wh.style === 'warehouse' ? PAL.portTeal : PAL.darkTimber;
      appendBox(archAcc, bx, baseY + 2.3, w.z + wh.d * 0.5 + 0.15, 1, 0, 3.6, 4.4, 0.35, doorCol);
      appendBox(archAcc, bx, baseY + 2.3, w.z - wh.d * 0.5 - 0.15, 1, 0, 3.6, 4.4, 0.35, doorCol);
      // Upper clerestory windows + port-teal shutters
      if (wh.h >= 9.0) {
        appendBox(archAcc, bx, baseY + wh.h - 2.6, w.z + wh.d * 0.5 + 0.15, 1, 0, 2.4, 2.2, 0.3, GLASS);
        appendBox(archAcc, bx, baseY + wh.h - 2.6, w.z - wh.d * 0.5 - 0.15, 1, 0, 2.4, 2.2, 0.3, GLASS);
      }
    }
    // Recessed side bays, teal shutters and projecting limestone sills.
    const sideBays = Math.max(2, Math.floor(wh.d/5));
    for (const side of [-1,1]) for (let i=0;i<sideBays;i++) {
      const x = w.x + side*(wh.w/2+.06);
      const z = w.z + wh.d*((i+.5)/sideBays-.5);
      const y = baseY + wh.h*.61;
      appendBox(archAcc,x,y,z,1,0,.16,2.25,1.85,GLASS);
      appendBox(archAcc,x,y-1.2,z,1,0,.57,.18,2.85,PAL.limestone);
      appendBox(archAcc,x+side*.1,y,z,1,0,.08,2.25,.1,WHITE);
      for(const dz of [-1.17,1.17]) appendBox(archAcc,x,y,z+dz,1,0,.25,2.25,.46,PAL.portTeal);
    }
    // Proxy silhouette block
    appendBox(proxyAcc, w.x, baseY + wh.h * 0.5, w.z, 1, 0, wh.w, wh.h, wh.d, wallCol);
    appendGableRoof(proxyAcc, w.x, baseY + wh.h, w.z, wh.w, wh.d, ridgeH, roofCol);
  }

  // Signature Landmark: Aurelia Port Master Clock Tower (29 m tall!)
  for (const lm of D01_HARBOR.landmarks) {
    const w = map5kmToWorld(lm.E, lm.N);
    const baseY = harborSurfaceY(lm.E, lm.N);
    const roofCol = PAL[lm.roofColor] || PAL.portTeal;
    // Broad stone arcade podium
    appendBox(archAcc, w.x, baseY + 4.5, w.z, 1, 0, lm.width + 6, 9.8, lm.depth + 4, PAL.limestone);
    // Tall square clock tower shaft
    appendBox(archAcc, w.x, baseY + lm.height * 0.5, w.z, 1, 0, lm.width * 0.68, lm.height, lm.depth * 0.68, PAL.warmPlaster);
    // 4 Golden Clock Faces near top of shaft
    const clockY = baseY + lm.height - 6.0;
    const faceOff = lm.width * 0.35 + 0.15;
    appendBox(archAcc, w.x, clockY, w.z + faceOff, 1, 0, 4.4, 4.4, 0.35, GOLD);
    appendBox(archAcc, w.x, clockY, w.z - faceOff, 1, 0, 4.4, 4.4, 0.35, GOLD);
    appendBox(archAcc, w.x + faceOff, clockY, w.z, 0, 1, 4.4, 4.4, 0.35, GOLD);
    appendBox(archAcc, w.x - faceOff, clockY, w.z, 0, 1, 4.4, 4.4, 0.35, GOLD);
    // Open belfry lantern + iconic Port Teal cupola dome
    appendBox(archAcc, w.x, baseY + lm.height + 0.5, w.z, 1, 0, lm.width * 0.78, 1.0, lm.depth * 0.78, PAL.limestone);
    appendCylinder(archAcc, w.x, baseY + lm.height + 1.0, w.z, 3.6, 3.6, 4.2, 8, GLASS);
    appendCylinder(archAcc, w.x, baseY + lm.height + 5.2, w.z, 4.4, 0.3, 5.2, 10, roofCol);
    // Proxy silhouette tower
    appendBox(proxyAcc, w.x, baseY + lm.height * 0.5, w.z, 1, 0, lm.width * 0.72, lm.height + 6, lm.depth * 0.72, PAL.warmPlaster);
  }

  const archMesh = new THREE.Mesh(
    finalizeAcc(archAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 }),
  );
  archMesh.name = 'Harbor5km_Architecture';
  archMesh.receiveShadow = true;
  archMesh.castShadow = true;
  detailGroup.add(archMesh);

  // --------------------------------------------------------------------------
  // 4. Port Teal Gantry Cargo Cranes & Stacked Shipping Containers (1 draw)
  // --------------------------------------------------------------------------
  const cargoAcc = makeAcc();
  for (const cr of D01_HARBOR.cranes) {
    const w = map5kmToWorld(cr.E, cr.N);
    const baseY = harborSurfaceY(cr.E, cr.N);
    const h = cr.height;
    // 4 Portal gantry legs on steel rails
    for (const ox of [-5.2, 5.2]) {
      for (const oz of [-4.2, 4.2]) {
        appendBox(cargoAcc, w.x + ox, baseY + h * 0.5, w.z + oz, 1, 0, 1.2, h, 1.2, PAL.portTeal);
      }
      appendBox(cargoAcc, w.x + ox, baseY + 0.6, w.z, 0, 1, 10.5, 1.1, 1.5, DARK);
    }
    // Cross-beams & high operator cab
    appendBox(cargoAcc, w.x, baseY + h * 0.52, w.z, 1, 0, 11.4, 1.2, 9.2, PAL.portTeal);
    appendBox(cargoAcc, w.x, baseY + h - 1.2, w.z, 1, 0, 11.6, 1.8, 9.6, PAL.portTeal);
    appendBox(cargoAcc, w.x + 2.8, baseY + h - 3.6, w.z + 3.0, 1, 0, 3.6, 3.0, 3.6, WHITE);
    appendBox(cargoAcc, w.x + 2.8, baseY + h - 3.4, w.z + 4.9, 1, 0, 3.2, 1.4, 0.3, GLASS);
    // Long cantilevered steel boom reaching over cargo ship slips
    appendBox(cargoAcc, w.x + 6.5, baseY + h + 0.6, w.z, 1, 0, cr.boomLen, 1.5, 2.8, PAL.portTeal);
    appendBox(cargoAcc, w.x - 8.5, baseY + h + 0.6, w.z, 1, 0, 8.0, 2.2, 3.4, PAL.saffron);
    // Suspended hoist cable + spreader bar
    appendBox(cargoAcc, w.x + 14.5, baseY + h - 6.5, w.z, 1, 0, 0.25, 13.0, 0.25, DARK);
    appendBox(cargoAcc, w.x + 14.5, baseY + h - 13.0, w.z, 1, 0, 4.6, 0.6, 2.6, PAL.saffron);
    // Proxy silhouette crane
    appendBox(proxyAcc, w.x, baseY + h * 0.5, w.z, 1, 0, 10, h, 8, PAL.portTeal);
    appendBox(proxyAcc, w.x + 6, baseY + h, w.z, 1, 0, cr.boomLen, 1.8, 2.8, PAL.portTeal);
  }

  for (const st of D01_HARBOR.containers) {
    const w = map5kmToWorld(st.E, st.N);
    const baseY = harborSurfaceY(st.E, st.N);
    const dx = Math.cos(st.yaw || 0), dz = Math.sin(st.yaw || 0);
    for (let tier = 0; tier < st.stack; tier++) {
      const col = PAL[st.colors[tier % st.colors.length]] || PAL.portTeal;
      const y=baseY+1.45+tier*2.95;
      appendBox(cargoAcc,w.x,y,w.z,dx,dz,11.8,2.85,2.55,col);
      for(let i=-8;i<=8;i++) appendBox(cargoAcc,w.x+dx*i*.69,y,w.z+dz*i*.69,dx,dz,.09,2.72,2.64,col);
      // Two door leaves, cam rods, hinge plates and safety placards.
      // Keep these in the cargo batch so they share its draw and LOD.
      for (const end of [-1,1]) {
        const detail=(offset,h,depth,height,width,color) =>
          appendBox(cargoAcc,w.x+dx*end*(5.89+depth*.5)-dz*offset,y+h,
            w.z+dz*end*(5.89+depth*.5)+dx*offset,dx,dz,depth,height,width,color);
        detail(0,0,.06,2.6,.045,DARK);
        for (const side of [-1,1]) {
          detail(side*.43,0,.095,2.56,.05,WHITE);
          detail(side*.55,-.45,.125,.065,.29,DARK);
          for (const level of [-.94,0,.94]) detail(1.18*side,level,.09,.13,.16,DARK);
        }
        detail(.82*end,.71,.04,.34,.32,GOLD);
        detail(.82*end,.39,.04,.13,.32,WHITE);
      }
      for(const sign of [-1,1]) appendBox(cargoAcc,w.x,y+sign*1.31,w.z,dx,dz,11.85,.14,2.68,DARK);
    }
  }

  const cargoMesh = new THREE.Mesh(
    finalizeAcc(cargoAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.32 }),
  );
  cargoMesh.name = 'Harbor5km_CranesAndCargo';
  cargoMesh.castShadow = true;
  cargoMesh.receiveShadow = true;
  detailGroup.add(cargoMesh);

  // --------------------------------------------------------------------------
  // 5. Harbor Promenade Lamps, Benches, Crates & Bollards (1 draw)
  // --------------------------------------------------------------------------
  const propsAcc = makeAcc();
  // Suspended sailcloth pennants follow the sag of the market ropes.
  const cloth = [PAL.terracotta, WHITE, PAL.portTeal, GOLD];
  for (const E of [2296,2302,2316]) {
    const x=E-2500;
    for (const z of [1573,1589]) appendCylinder(propsAcc,x,2.6,z,.085,.06,5.1,6,PAL.darkTimber);
    const height = i => 7.62 - 2.95*(i/20)*(1-i/20);
    for (let i=0;i<20;i++) {
      const y=height(i), top=height(i+1), z=1573+i*.8;
      const v=propsAcc.pos.length/3;
      propsAcc.pos.push(x,y,z,x,top,z+.8,x,top-.026,z+.8,x,y-.026,z,
        x,y-.01,z+.14,x,top-.01,z+.67,x+.12,y-.62,z+.44);
      for(let k=0;k<7;k++){
        propsAcc.norm.push(1,0,0);
        propsAcc.uv.push(0,0);
        propsAcc.col.push(...(k<4?DARK:cloth[(E+i)%4]));
      }
      for(const [a,b,c] of [[0,1,2],[0,2,3],[4,5,6]])
        propsAcc.idx.push(v+a,v+b,v+c,v+c,v+b,v+a);
    }
  }

  for (let E = 2005; E <= 2625; E += 26) {
    for (const N of [933, 999]) {
      const w = map5kmToWorld(E, N);
      const y = harborSurfaceY(E, N);
      // Warm Mediterranean street lamp post + glowing lantern head
      appendCylinder(propsAcc, w.x, y - 0.1, w.z, 0.18, 0.12, 4.8, 6, DARK);
      appendBox(propsAcc, w.x, y + 4.95, w.z, 1, 0, 0.65, 0.75, 0.65, GOLD);
      lighting?.streetLamp(detailGroup, w.x, y+4.55, w.z);
      // Mooring bollards along waterfront lip (N=933) or benches along boulevard (N=999)
      if (N === 933) {
        appendCylinder(propsAcc, w.x + 6, y, w.z + 3.2, 0.35, 0.28, 0.85, 6, DARK);
      } else {
        appendBox(propsAcc, w.x + 8, y + 0.45, w.z, 1, 0, 2.6, 0.45, 0.75, PAL.timber);
      }
    }
  }
  const propsMesh = new THREE.Mesh(
    finalizeAcc(propsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.14 }),
  );
  propsMesh.name = 'Harbor5km_PromenadeProps';
  propsMesh.castShadow = propsMesh.receiveShadow = true;
  detailGroup.add(propsMesh);

  // --------------------------------------------------------------------------
  // 6. 18 Gently Bobbing Instanced Boats (3 InstancedMesh draws)
  // --------------------------------------------------------------------------
  const boatsByKind = { sailboat: [], trawler: [], barge: [] };
  for (const b of D01_HARBOR.boats) {
    (boatsByKind[b.kind] || boatsByKind.sailboat).push(b);
  }
  const boatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.12 });
  // The instance tint belongs to the hull, leaving sailcloth and cabins distinct.
  boatMat.onBeforeCompile = shader => {
    shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\nif (position.y > 1.2) vColor.rgb=color.rgb;');
  };
  const boatInsts = [];
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();

  for (const [kind, list] of Object.entries(boatsByKind)) {
    if (!list.length) continue;
    const geo = buildBoatGeometry(kind);
    const inst = new THREE.InstancedMesh(geo, boatMat, list.length);
    inst.name = `Harbor5km_Boats_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    const meta = list.map((b, i) => {
      const w = map5kmToWorld(b.E, b.N);
      const baseLen = kind === 'barge' ? 25 : kind === 'trawler' ? 15 : 13;
      const sc = b.len / baseLen;
      tmpColor.set(D01_HARBOR.palette[b.hull] || '#f4efe4');
      inst.setColorAt(i, tmpColor);
      return { x: w.x, z: w.z, yaw: b.yaw, sc, phase: i * 1.37 + b.E * 0.01 };
    });
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    detailGroup.add(inst);
    boatInsts.push({ inst, meta });
  }

  // --------------------------------------------------------------------------
  // 7. 38 Instanced Coastal Date Palms, Umbrella Pines & Olives (6 InstancedMesh draws -> merged by kind!)
  // --------------------------------------------------------------------------
  const plantMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.02 });
  const plantsByKind = { palm: [], pine: [], olive: [] };
  for (const pl of D01_HARBOR.plants) (plantsByKind[pl.kind] || plantsByKind.palm).push(pl);

  for (const [kind, list] of Object.entries(plantsByKind)) {
    if (!list.length) continue;
    const { trunk, canopy } = buildPlantGeometries(kind);
    // Merge trunk + canopy into a single geometry per tree species -> only 3 draws total for all 38 trees!
    const merged = makeAcc();
    for (const part of [trunk, canopy]) {
      const base = merged.pos.length / 3;
      const p = part.attributes.position.array;
      const n = part.attributes.normal.array;
      const u = part.attributes.uv.array;
      const c = part.attributes.color.array;
      const ix = part.index.array;
      for (let i = 0; i < p.length; i++) merged.pos.push(p[i]);
      for (let i = 0; i < n.length; i++) merged.norm.push(n[i]);
      for (let i = 0; i < u.length; i++) merged.uv.push(u[i]);
      for (let i = 0; i < c.length; i++) merged.col.push(c[i]);
      for (let i = 0; i < ix.length; i++) merged.idx.push(base + ix[i]);
    }
    const inst = new THREE.InstancedMesh(finalizeAcc(merged), plantMat, list.length);
    inst.name = `Harbor5km_Plants_${kind}`;
    inst.castShadow = true;
    inst.receiveShadow = true;
    list.forEach((pl, i) => {
      const w = map5kmToWorld(pl.E, pl.N);
      const y = harborSurfaceY(pl.E, pl.N);
      dummy.position.set(w.x, y, w.z);
      dummy.rotation.set(0, (i * 2.39996) % (Math.PI * 2), 0);
      dummy.scale.setScalar(pl.scale || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    detailGroup.add(inst);
  }

  // --------------------------------------------------------------------------
  // 8. 14 Live Patrolling Harbor NPCs (2 InstancedMesh draws: torso/head + animated legs)
  // --------------------------------------------------------------------------
  const npcCount = D01_HARBOR.npcs.length;
  const bodyAcc = makeAcc();
  const skin = new THREE.Color('#d9ab86').toArray();
  appendBox(bodyAcc, 0, 1.18, 0, 0, 1, 0.3, 0.68, 0.5, WHITE); // torso (tinted per NPC via instanceColor)
  appendCylinder(bodyAcc, 0, 1.54, 0, 0.16, 0.16, 0.3, 7, skin); // head
  appendCylinder(bodyAcc, 0, 1.8, 0, 0.2, 0.17, 0.1, 7, DARK); // coastal cap
  const npcBodyInst = new THREE.InstancedMesh(
    finalizeAcc(bodyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 }),
    npcCount,
  );
  npcBodyInst.name = 'Harbor5km_NPCs_Bodies';
  npcBodyInst.castShadow = true;

  const legsAcc = makeAcc();
  appendBox(legsAcc, -0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  appendBox(legsAcc, 0.11, 0.42, 0, 0, 1, 0.2, 0.84, 0.18, WHITE);
  const npcLegsInst = new THREE.InstancedMesh(
    finalizeAcc(legsAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.04 }),
    npcCount,
  );
  npcLegsInst.name = 'Harbor5km_NPCs_Legs';

  const npcData = D01_HARBOR.npcs.map((n, i) => {
    const pts = n.path.map(([E, N]) => ({ E, N, ...map5kmToWorld(E, N) }));
    const segLens = [];
    let total = 0;
    for (let k = 1; k < pts.length; k++) {
      const l = Math.hypot(pts[k].E - pts[k - 1].E, pts[k].N - pts[k - 1].N);
      segLens.push(l);
      total += l;
    }
    tmpColor.set(n.shirt || '#188a92');
    npcBodyInst.setColorAt(i, tmpColor);
    tmpColor.set(n.pants || '#283645');
    npcLegsInst.setColorAt(i, tmpColor);
    return { ...n, pts, segLens, total: Math.max(1, total), phase: (i * 0.23) % 1 };
  });
  if (npcBodyInst.instanceColor) npcBodyInst.instanceColor.needsUpdate = true;
  if (npcLegsInst.instanceColor) npcLegsInst.instanceColor.needsUpdate = true;
  detailGroup.add(npcBodyInst);
  detailGroup.add(npcLegsInst);

  // --------------------------------------------------------------------------
  // 9. Single-Draw Distant Harbor Proxy (>1750 m for 5 km Overview & Top-Down)
  // --------------------------------------------------------------------------
  const proxyMesh = new THREE.Mesh(
    finalizeAcc(proxyAcc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.05 }),
  );
  proxyMesh.name = 'Harbor5km_DistantProxy';
  proxyMesh.visible = false;

  root.add(detailGroup);
  root.add(proxyMesh);

  const harborCenterW = map5kmToWorld(D01_HARBOR.centerEN[0], D01_HARBOR.centerEN[1]);

  function update(elapsed, cameraPos = null) {
    // Switch seamlessly between full detail and 1-draw distant proxy
    let showDetail = true;
    if (cameraPos) {
      const dist = Math.hypot(cameraPos.x - harborCenterW.x, cameraPos.z - harborCenterW.z);
      const alt = cameraPos.y;
      showDetail = dist < 1750 && alt < 1450;
    }
    detailGroup.visible = showDetail;
    proxyMesh.visible = !showDetail;

    if (!showDetail) return;

    // Gentle Mediterranean bay wave bob on all 18 moored boats
    for (const { inst, meta } of boatInsts) {
      for (let i = 0; i < meta.length; i++) {
        const b = meta[i];
        const bob = Math.sin(elapsed * 1.9 + b.phase) * 0.11;
        const roll = Math.sin(elapsed * 1.4 + b.phase * 1.3) * 0.035;
        const pitch = Math.cos(elapsed * 1.2 + b.phase) * 0.02;
        dummy.position.set(b.x, bob, b.z);
        dummy.rotation.set(pitch, b.yaw, roll, 'YXZ');
        dummy.scale.setScalar(b.sc);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    }

    // Live patrolling Harbor NPCs grounded strictly on harborSurfaceY(E, N)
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
      const y = harborSurfaceY(E, N);
      const dx = (b.x - a.x) * (forward ? 1 : -1);
      const dz = (b.z - a.z) * (forward ? 1 : -1);
      const yaw = Math.atan2(dx, dz);
      const strideBob = Math.abs(Math.sin(elapsed * 6.5 + i)) * 0.06;

      dummy.position.set(wx, y + strideBob, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      npcBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(wx, y, wz);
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
      piers: D01_HARBOR.piers.length,
      breakwaters: D01_HARBOR.breakwaters.length,
      warehouses: D01_HARBOR.warehouses.length,
      cranes: D01_HARBOR.cranes.length,
      boats: D01_HARBOR.boats.length,
      plants: D01_HARBOR.plants.length,
      npcs: D01_HARBOR.npcs.length,
      detailDraws: detailGroup.children.length,
      proxyDraws: 1,
    }),
  };
}

/** Paint D01 Harbor breakwaters, piers, quay & warehouses cleanly onto the 5 km 2D map. */
export function draw5kmHarborOnCanvas(ctx, sizePx = 500) {
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;
  ctx.save();
  // Seawall apron
  const sw = D01_HARBOR.seawall;
  ctx.fillStyle = '#d8ccb6';
  ctx.fillRect(toU(sw.minE), toV(sw.northN), toU(sw.maxE) - toU(sw.minE), toV(sw.southN) - toV(sw.northN));
  // Curved breakwaters
  ctx.strokeStyle = '#8b8170';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const bw of D01_HARBOR.breakwaters) {
    ctx.beginPath();
    bw.points.forEach(([E, N], i) => (i ? ctx.lineTo(toU(E), toV(N)) : ctx.moveTo(toU(E), toV(N))));
    ctx.stroke();
  }
  // 5 Piers
  ctx.strokeStyle = '#9e754c';
  ctx.lineWidth = 2.0;
  for (const p of D01_HARBOR.piers) {
    ctx.beginPath();
    ctx.moveTo(toU(p.E), toV(p.startN));
    ctx.lineTo(toU(p.E), toV(p.endN));
    ctx.stroke();
  }
  // Terracotta warehouse roofs
  ctx.fillStyle = '#b85636';
  for (const wh of D01_HARBOR.warehouses) {
    const u = toU(wh.E - wh.w * 0.5);
    const v = toV(wh.N + wh.d * 0.5);
    ctx.fillRect(u, v, Math.max(2, (wh.w / WORLD_5KM) * sizePx), Math.max(1.8, (wh.d / WORLD_5KM) * sizePx));
  }
  ctx.restore();
}

/** Lazy-unlocked procedural Mediterranean Harbor soundscape (waves, rigging creak, gulls). */
export function createHarbor5kmAudio() {
  let ctx = null;
  let surfGain = null;
  let gullTimer = 6;
  const harborCenterW = map5kmToWorld(D01_HARBOR.centerEN[0], D01_HARBOR.centerEN[1]);

  function unlock() {
    if (typeof window === 'undefined' || !window.AudioContext || ctx) return;
    try {
      ctx = new AudioContext();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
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

  function update(dt, cameraPos, elapsed) {
    if (!ctx || !surfGain || ctx.state !== 'running') return;
    const dist = Math.hypot(cameraPos.x - harborCenterW.x, cameraPos.z - harborCenterW.z);
    const proximity = Math.max(0, 1 - dist / 900);
    const swell = 0.65 + 0.35 * Math.sin(elapsed * 0.55);
    surfGain.gain.setTargetAtTime(proximity * 0.08 * swell, ctx.currentTime, 0.12);

    gullTimer -= dt;
    if (proximity > 0.35 && gullTimer <= 0) {
      gullTimer = 7 + Math.random() * 8;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.28);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.018 * proximity, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    }
  }

  return { update };
}
