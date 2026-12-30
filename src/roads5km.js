// Stage T2: 5 km x 5 km data-driven smooth spline road network (world/roads.json -> planned5km).
// Features:
//  - Centripetal Catmull-Rom splines (zero overshoot on tight Observatory switchbacks)
//  - Automatic sea-channel & river bridge detection with arch clearances & piers
//  - Shared junction elevation pinning + iterative max-grade limiter (<=10% highway, <=14% local)
//  - O(1) 40 m spatial hash for smooth cut-and-fill terrain grading under non-bridge roadbeds
//  - Ultra-low-draw batched meshes (5 draws total for ~38 km of roads, 30 junctions, & bridges)

import * as THREE from 'three';
import {
  ROADS_DATA,
  TERRAIN_DATA,
  WORLD_5KM,
  HALF_5KM,
  map5kmToWorld,
  map5kmToChunk,
} from './worldData.js';
import { distToPolyline2D } from './terrain.js';
import { getRawTerrainHeight5km, register5kmRoadGrader } from './terrain5km.js';

const SPEC = ROADS_DATA.planned5km;
const RIVER_PTS = TERRAIN_DATA.planned5km.river.points;
const RIVER_HALF_W = TERRAIN_DATA.planned5km.river.widthM * 0.5;
const GRID_CELL = 40;
const GRID_N = Math.ceil(WORLD_5KM / GRID_CELL);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function mix(a, b, t) {
  return a + (b - a) * t;
}

function rawHeightAtEN(E, N) {
  const w = map5kmToWorld(E, N);
  return getRawTerrainHeight5km(w.x, w.z);
}

function riverElevationAt(E, N) {
  const riv = distToPolyline2D(E, N, RIVER_PTS);
  const idxF = riv.t * (RIVER_PTS.length - 1);
  const i0 = Math.min(RIVER_PTS.length - 2, Math.floor(idxF));
  const y = mix(RIVER_PTS[i0][2], RIVER_PTS[i0 + 1][2], idxF - i0);
  return { dist: riv.dist, riverY: y };
}

function maxGradeForClass(cls) {
  if (cls === 'highway' || cls === 'arterial' || cls === 'collector') return 0.092;
  return 0.126;
}

let cachedNetwork = null;
const LIFT = 0.24, SHOULDER = 3, BED = 0.16;

// Meet the two verges of each approach, including the through road on
// T junctions. The same convex perimeter clips the paint and supports tires.
function intersection(j) {
  // A hairpin can have both arms on one side of its control point.
  for (let i=0;i<8;i++) j.mouths.push({x:4*Math.cos(i*Math.PI/4), z:4*Math.sin(i*Math.PI/4)});
  const sorted = j.mouths.sort((a,b) => a.x-b.x || a.z-b.z);
  function chain(points) {
    const out = [];
    for (const c of points) {
      while (out.length > 1) {
        const b = out.at(-1), a = out.at(-2);
        if ((b.x-a.x)*(c.z-a.z) > (b.z-a.z)*(c.x-a.x)+1e-6) break;
        out.pop();
      }
      out.push(c);
    }
    return out.slice(0,-1);
  }
  j.outline = chain(sorted).concat(chain(sorted.slice().reverse()));
  j.edges = j.outline.map((a,i) => {
    const b = j.outline[(i+1)%j.outline.length];
    const len = Math.hypot(b.x-a.x,b.z-a.z);
    const x = (b.z-a.z)/len, z = (a.x-b.x)/len;
    return { x, z, limit: x*a.x+z*a.z };
  });
}
function junctionEdge(j, E, N) {
  let d = -Infinity;
  for (const e of j.edges) d = Math.max(d, e.x*(E-j.E)+e.z*(j.N-N)-e.limit);
  return d;
}

/**
 * Compile the 5 km road network from world/roads.json, grade elevations within slope caps,
 * register the O(1) terrain corridor grader, and index segments by 250 m chunks.
 */
export function init5kmRoadNetwork() {
  if (cachedNetwork) return cachedNetwork;

  const stepM = SPEC.sampleStepM || 8;
  // 1. Compute canonical elevation for each named junction
  const junctions = SPEC.junctions.map((j) => {
    const rawY = rawHeightAtEN(j.E, j.N);
    const y = Math.max(2.6, rawY);
    return { ...j, y, incidentRoads: [], mouths: [] };
  });

  function findJunction(E, N, tol = 2.0) {
    for (const j of junctions) {
      if (Math.hypot(j.E - E, j.N - N) <= tol) return j;
    }
    return null;
  }

  // 2. Sample each road spline at uniform arc-length intervals (preserving exact junction controls)
  const roads = SPEC.roads.map((def) => {
    const ctrlPts = def.controls.map(([E, N]) => new THREE.Vector3(E, 0, N));
    const curve = new THREE.CatmullRomCurve3(ctrlPts, !!def.closed, 'centripetal', 0.5);
    const segCount = def.closed ? ctrlPts.length : ctrlPts.length - 1;
    const rawPts = [];

    for (let s = 0; s < segCount; s++) {
      const t0 = s / segCount;
      const t1 = (s + 1) / segCount;
      // Measure local span length
      let spanLen = 0;
      let prev = curve.getPoint(t0);
      const subN = 20;
      for (let k = 1; k <= subN; k++) {
        const cur = curve.getPoint(t0 + ((t1 - t0) * k) / subN);
        spanLen += cur.distanceTo(prev);
        prev = cur;
      }
      const steps = Math.max(2, Math.round(spanLen / stepM));
      const startK = s === 0 ? 0 : 1;
      for (let k = startK; k <= steps; k++) {
        if (def.closed && s === segCount - 1 && k === steps) continue;
        const p = curve.getPoint(t0 + ((t1 - t0) * k) / steps);
        rawPts.push({ E: p.x, N: p.z });
      }
    }

    // Initialize sample elevations, bridge flags, and junction pins
    const samples = rawPts.map(({ E, N }) => {
      const rawY = rawHeightAtEN(E, N);
      const riv = riverElevationAt(E, N);
      const overSea = rawY < 0.7;
      const overRiver = N > 960 && riv.dist < RIVER_HALF_W + 10;
      const bridge = overSea || overRiver;
      let y = Math.max(2.2, rawY);
      if (overSea) y = Math.max(y, 7.2);
      if (overRiver) y = Math.max(y, riv.riverY + 5.8);
      return { E, N, y, rawY, bridge, minBridgeY: bridge ? y : -Infinity, pinY: null, junctionId: null };
    });

    // Pin exact junction coordinates on this road
    for (const j of junctions) {
      let bestIdx = -1;
      let bestD = 3.5;
      for (let i = 0; i < samples.length; i++) {
        const d = Math.hypot(samples[i].E - j.E, samples[i].N - j.N);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        samples[bestIdx].E = j.E;
        samples[bestIdx].N = j.N;
        samples[bestIdx].y = j.y;
        samples[bestIdx].pinY = j.y;
        samples[bestIdx].junctionId = j.id;
        samples[bestIdx].bridge = false;
        j.incidentRoads.push(def.id);
        for (const dir of [-1, 1]) {
          for (let step=1; step<samples.length; step++) {
            const k=bestIdx+dir*step;
            const a=samples[def.closed ? (k+samples.length)%samples.length : k];
            if (!a || a.bridge) break;
            const d=Math.hypot(a.E-j.E,a.N-j.N);
            if (step===1) {
              const x=(a.E-j.E)/d, z=(j.N-a.N)/d;
              for (const side of [-def.width/2, def.width/2])
                j.mouths.push({x:x*9-z*side, z:z*9+x*side});
            }
            // Run grade limiting from a level landing on each arm.
            a.pinY = a.y = j.y;
            if (d>=12) break;
          }
        }
      }
    }

    // Smooth bridge transitions slightly outward so bridge abutments have gentle crests
    const n = samples.length;
    const isBridgeRaw = samples.map((s) => s.bridge);
    for (let i = 0; i < n; i++) {
      if (!isBridgeRaw[i]) continue;
      for (let off = -2; off <= 2; off++) {
        const k = def.closed ? (i + off + n) % n : clamp(i + off, 0, n - 1);
        if (samples[k].pinY === null) {
          samples[k].y = Math.max(samples[k].y, samples[i].minBridgeY - Math.abs(off) * 0.4);
        }
      }
    }

    // Precompute segment 2D lengths
    const segLen = new Float32Array(n);
    let totalLen = 0;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      if (!def.closed && i === n - 1) {
        segLen[i] = 0;
        break;
      }
      const d = Math.hypot(samples[next].E - samples[i].E, samples[next].N - samples[i].N);
      segLen[i] = Math.max(0.5, d);
      totalLen += segLen[i];
    }

    // Gentle smoothing (preserving natural alpine contours) + bidirectional exact max-grade limiter
    const maxGrade = maxGradeForClass(def.class);
    const ys = samples.map((s) => s.y);
    const tmp = ys.slice();
    const iters = 90;

    for (let iter = 0; iter < iters; iter++) {
      // Gentle smoothing pass on unpinned points
      if (iter < 18) {
        for (let i = 0; i < n; i++) {
          if (samples[i].pinY !== null) {
            tmp[i] = samples[i].pinY;
            continue;
          }
          if (!def.closed && (i === 0 || i === n - 1)) {
            tmp[i] = ys[i];
            continue;
          }
          const prev = (i - 1 + n) % n;
          const next = (i + 1) % n;
          let smoothed = ys[prev] * 0.28 + ys[i] * 0.44 + ys[next] * 0.28;
          if (samples[i].bridge) smoothed = Math.max(smoothed, samples[i].minBridgeY);
          tmp[i] = smoothed;
        }
        for (let i = 0; i < n; i++) ys[i] = tmp[i];
      }

      // Forward max-grade clamp
      const limit = def.closed ? n : n - 1;
      for (let i = 0; i < limit; i++) {
        const next = (i + 1) % n;
        const maxDy = segLen[i] * maxGrade;
        if (samples[next].pinY === null) {
          ys[next] = clamp(ys[next], ys[i] - maxDy, ys[i] + maxDy);
          if (samples[next].bridge) ys[next] = Math.max(ys[next], samples[next].minBridgeY);
        }
      }
      // Backward max-grade clamp
      for (let i = limit - 1; i >= 0; i--) {
        const next = (i + 1) % n;
        const maxDy = segLen[i] * maxGrade;
        if (samples[i].pinY === null) {
          ys[i] = clamp(ys[i], ys[next] - maxDy, ys[next] + maxDy);
          if (samples[i].bridge) ys[i] = Math.max(ys[i], samples[i].minBridgeY);
        }
      }
      // Re-enforce exact junction pins
      for (let i = 0; i < n; i++) {
        if (samples[i].pinY !== null) ys[i] = samples[i].pinY;
      }
    }

    // Measure final peak grade and store smoothed elevations
    let maxObservedGrade = 0;
    for (let i = 0; i < n; i++) {
      samples[i].y = ys[i];
    }
    const edgeCount = def.closed ? n : n - 1;
    for (let i = 0; i < edgeCount; i++) {
      const next = (i + 1) % n;
      const g = Math.abs(samples[next].y - samples[i].y) / segLen[i];
      if (g > maxObservedGrade) maxObservedGrade = g;
    }

    return {
      ...def,
      samples,
      segLen,
      totalLengthM: totalLen,
      maxGradeCap: maxGrade,
      maxObservedGrade,
      startJunction: def.closed ? null : findJunction(samples[0].E, samples[0].N, 4),
      endJunction: def.closed ? null : findJunction(samples[n - 1].E, samples[n - 1].N, 4),
    };
  });

  // 3. Build O(1) 40 m spatial grid for non-bridge terrain roadbed grading, bridge decks + 250 m chunk index
  const grid = new Array(GRID_N * GRID_N);
  const bridgeGrid = new Array(GRID_N * GRID_N);
  const roadChunks = new Map();

  for (const road of roads) {
    const n = road.samples.length;
    const edgeCount = road.closed ? n : n - 1;
    const halfW = road.width * 0.5;
    const feather = road.class === 'highway' || road.class === 'arterial' ? 22 : 18;
    const outerR = halfW + 5.2 + feather;

    for (let i = 0; i < edgeCount; i++) {
      const a = road.samples[i];
      const b = road.samples[(i + 1) % n];

      // Index into 250 m chunk map
      const midCh = map5kmToChunk((a.E + b.E) * 0.5, (a.N + b.N) * 0.5);
      if (!roadChunks.has(midCh.key)) roadChunks.set(midCh.key, []);
      roadChunks.get(midCh.key).push({ roadId: road.id, i, a, b, width: road.width, surface: road.surface });

      // Index bridge deck segments for O(1) playable vehicle & pedestrian surface grounding
      if (a.bridge || b.bridge) {
        const bSeg = {
          ax: a.E,
          ay: a.N,
          az: a.y,
          bx: b.E,
          by: b.N,
          bz: b.y,
          vx: b.E - a.E,
          vy: b.N - a.N,
          len2: Math.max(1e-6, (b.E - a.E) ** 2 + (b.N - a.N) ** 2),
          halfW: halfW + 1.4,
        };
        const bMinX = Math.max(0, Math.floor((Math.min(a.E, b.E) - bSeg.halfW) / GRID_CELL));
        const bMaxX = Math.min(GRID_N - 1, Math.floor((Math.max(a.E, b.E) + bSeg.halfW) / GRID_CELL));
        const bMinY = Math.max(0, Math.floor((Math.min(a.N, b.N) - bSeg.halfW) / GRID_CELL));
        const bMaxY = Math.min(GRID_N - 1, Math.floor((Math.max(a.N, b.N) + bSeg.halfW) / GRID_CELL));
        for (let gy = bMinY; gy <= bMaxY; gy++) {
          for (let gx = bMinX; gx <= bMaxX; gx++) {
            const k = gy * GRID_N + gx;
            if (!bridgeGrid[k]) bridgeGrid[k] = [];
            bridgeGrid[k].push(bSeg);
          }
        }
      }

      // Skip grading over open-water / river bridge spans so channels stay naturally carved
      if (a.bridge && b.bridge) continue;

      const seg = {
        ax: a.E,
        ay: a.N,
        az: a.y,
        bx: b.E,
        by: b.N,
        bz: b.y,
        vx: b.E - a.E,
        vy: b.N - a.N,
        len2: Math.max(1e-6, (b.E - a.E) ** 2 + (b.N - a.N) ** 2),
        halfW,
        outerR,
        aBridge: a.bridge ? 1 : 0,
        bBridge: b.bridge ? 1 : 0,
        surface: road.surface || 'asphalt',
      };
      const minX = Math.max(0, Math.floor((Math.min(a.E, b.E) - outerR) / GRID_CELL));
      const maxX = Math.min(GRID_N - 1, Math.floor((Math.max(a.E, b.E) + outerR) / GRID_CELL));
      const minY = Math.max(0, Math.floor((Math.min(a.N, b.N) - outerR) / GRID_CELL));
      const maxY = Math.min(GRID_N - 1, Math.floor((Math.max(a.N, b.N) + outerR) / GRID_CELL));

      for (let gy = minY; gy <= maxY; gy++) {
        for (let gx = minX; gx <= maxX; gx++) {
          const k = gy * GRID_N + gx;
          if (!grid[k]) grid[k] = [];
          grid[k].push(seg);
        }
      }
    }
  }

  const junctionGrid = [];
  for (const j of junctions) {
    intersection(j);
    for(let x=Math.floor((j.E-22)/GRID_CELL);x<=Math.floor((j.E+22)/GRID_CELL);x++)
      for(let y=Math.floor((j.N-22)/GRID_CELL);y<=Math.floor((j.N+22)/GRID_CELL);y++)
        (junctionGrid[y*GRID_N+x] ??= []).push(j);
  }
  // Register O(1) terrain grader so sampleTerrain5km() cleanly beds every non-bridge road
  register5kmRoadGrader((E, N, rawY) => {
    const gx = Math.floor(E / GRID_CELL);
    const gy = Math.floor(N / GRID_CELL);
    if (gx < 0 || gx >= GRID_N || gy < 0 || gy >= GRID_N) return null;
    const list = grid[gy * GRID_N + gx];
    if (!list) return null;

    let bestW = 0;
    let bestD = Infinity;
    let bestTargetY = rawY;
    let bestShoulder = 0;

    for (let sIdx = 0; sIdx < list.length; sIdx++) {
      const s = list[sIdx];
      const t = clamp(((E - s.ax) * s.vx + (N - s.ay) * s.vy) / s.len2, 0, 1);
      const px = s.ax + s.vx * t;
      const py = s.ay + s.vy * t;
      const d = Math.hypot(E - px, N - py);
      if (d >= s.outerR) continue;

      const bridgeFade = 1 - mix(s.aBridge, s.bBridge, t);
      if (bridgeFade <= 0.01) continue;

      const w = (1 - smoothstep(s.halfW + 4.8, s.outerR, d)) * bridgeFade;
      if (w > bestW + 1e-6 || (Math.abs(w - bestW) <= 1e-6 && d < bestD)) {
        bestW = w;
        bestD = d;
        // Sit graded ground cleanly beneath finished pavement so uphill LOD triangles never clip the road
        bestTargetY = mix(s.az, s.bz, t) - BED;
        bestShoulder = smoothstep(s.halfW + 0.5, s.halfW + 6.5, d) * (1 - smoothstep(s.halfW + 6.5, s.outerR, d));
      }
    }
    const nearby = junctionGrid[gy*GRID_N+gx];
    if (nearby) for (const j of nearby) {
      const d = junctionEdge(j,E,N);
      if (d >= 10 || (bestD < 1 && d > SHOULDER)) continue;
      const w = 1-smoothstep(SHOULDER,10,d);
      bestTargetY = mix(bestTargetY, j.y-BED, w);
      bestW = Math.max(bestW,w);
    }
    if (bestW <= 0.001) return null;
    // A graded approach can extend under a neighbouring bridge segment.
    // Clip its fill to the local deck without raising the channel underneath.
    if (bridgeGrid[gy*GRID_N+gx]) {
      const deck = sample5kmBridgeDeckHeight(E, N);
      if (deck !== null) bestTargetY = Math.min(bestTargetY, deck - LIFT - BED);
    }
    return { weight: bestW, targetY: bestTargetY, shoulder: bestShoulder };
  });

  cachedNetwork = { roads, junctions, roadChunks, bridgeGrid, junctionGrid, roadGrid: grid };
  return cachedNetwork;
}

/** O(1) road surface material lookup ('asphalt' | 'paving' | 'gravel') at 5 km map coordinates (E, N). */
export function sample5kmRoadSurface(E, N) {
  const { roadGrid, bridgeGrid, junctionGrid } = init5kmRoadNetwork();
  const gx = Math.floor(E / GRID_CELL);
  const gy = Math.floor(N / GRID_CELL);
  if (gx < 0 || gx >= GRID_N || gy < 0 || gy >= GRID_N) return 'gravel';
  const k = gy * GRID_N + gx;
  if (junctionGrid[k]?.some(j => junctionEdge(j,E,N)<=0)) return 'asphalt';
  const bList = bridgeGrid[k];
  if (bList) {
    for (let i = 0; i < bList.length; i++) {
      const s = bList[i];
      const t = clamp(((E - s.ax) * s.vx + (N - s.ay) * s.vy) / s.len2, 0, 1);
      if (Math.hypot(E - (s.ax + s.vx * t), N - (s.ay + s.vy * t)) <= s.halfW + 0.5) return 'asphalt';
    }
  }
  const rList = roadGrid[k];
  if (rList) {
    for (let i = 0; i < rList.length; i++) {
      const s = rList[i];
      const t = clamp(((E - s.ax) * s.vx + (N - s.ay) * s.vy) / s.len2, 0, 1);
      if (Math.hypot(E - (s.ax + s.vx * t), N - (s.ay + s.vy * t)) <= s.halfW + 1.0) return s.surface || 'asphalt';
    }
  }
  return 'gravel';
}

/** O(1) elevated sea/river bridge deck height lookup at 5 km map coordinates (E, N), or null if off-bridge. */
export function sample5kmBridgeDeckHeight(E, N) {
  const { bridgeGrid } = init5kmRoadNetwork();
  const gx = Math.floor(E / GRID_CELL);
  const gy = Math.floor(N / GRID_CELL);
  if (gx < 0 || gx >= GRID_N || gy < 0 || gy >= GRID_N) return null;
  const list = bridgeGrid[gy * GRID_N + gx];
  if (!list) return null;
  let bestY = null, closest = Infinity;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const t = clamp(((E - s.ax) * s.vx + (N - s.ay) * s.vy) / s.len2, 0, 1);
    const px = s.ax + s.vx * t;
    const py = s.ay + s.vy * t;
    const d = Math.hypot(E-px,N-py);
    if (d <= s.halfW && d<closest) {
      closest=d;
      bestY = s.az + (s.bz - s.az) * t + LIFT;
    }
  }
  return bestY;
}

/**
 * O(1) exact rendered road & bridge deck surface height at 5 km map coordinates (E, N), or null if off-road.
 * Matches build5kmRoadNetworkMeshes() rendered pavement elevation so tires & soles never sink into roads.
 */
export function sample5kmRoadDeckHeight(E, N) {
  const { roadGrid, bridgeGrid, junctionGrid } = init5kmRoadNetwork();
  const gx = Math.floor(E / GRID_CELL);
  const gy = Math.floor(N / GRID_CELL);
  if (gx < 0 || gx >= GRID_N || gy < 0 || gy >= GRID_N) return null;
  const k = gy * GRID_N + gx;
  let bestY = null;
  if (junctionGrid[k]) for (const j of junctionGrid[k]) {
    const d = junctionEdge(j,E,N);
    if (d <= 0) return j.y + LIFT + .012;
    if (d < SHOULDER) bestY = j.y + LIFT - d*(BED+LIFT)/SHOULDER;
  }

  // End caps overlap the neighbouring segment for a full half-width.
  // Selecting the highest cap would create a staircase on every hill.
  let closest = Infinity, pavement = null;
  for (let pass=0;pass<2;pass++) {
    const list = pass===0 ? bridgeGrid[k] : roadGrid[k];
    if (!list) continue;
    for (const s of list) {
      const t = clamp(((E-s.ax)*s.vx+(N-s.ay)*s.vy)/s.len2,0,1);
      const d = Math.hypot(E-s.ax-s.vx*t,N-s.ay-s.vy*t);
      const offset = Math.max(0,d-s.halfW);
      if (offset > (pass===0 ? .15 : SHOULDER) || d>=closest) continue;
      closest=d;
      pavement=mix(s.az,s.bz,t)+LIFT-offset*(LIFT+BED)/SHOULDER;
    }
  }
  if (pavement!==null) bestY=bestY===null?pavement:Math.max(bestY,pavement);
  return bestY;
}

/** Procedural asphalt/paving/gravel road surface CanvasTexture (browser only; skipped in Node). */
function createRoadSurfaceTexture(kind) {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  if (kind === 'asphalt') {
    ctx.fillStyle = '#5c5853';
    ctx.fillRect(0, 0, w, h);
    // Subtle road grain
    let seed = 1337;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#6e6a63' : '#4a4641';
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
    ctx.globalAlpha = 1;
    // Stone curb shoulders
    ctx.fillStyle = '#a3957f';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
    // Crisp white edge lines
    ctx.fillStyle = '#dfd9cc';
    ctx.fillRect(20, 0, 5, h);
    ctx.fillRect(w - 25, 0, 5, h);
    // Warm cream dashed centerline
    ctx.fillStyle = '#ead7a5';
    ctx.fillRect(w * 0.5 - 3, 18, 6, 98);
    ctx.fillRect(w * 0.5 - 3, 148, 6, 98);
  } else if (kind === 'paving') {
    ctx.fillStyle = '#b49e7e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#927d60';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      const off = (y / 32) % 2 ? 16 : 0;
      for (let x = off; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 32);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#8b775b';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
  } else {
    // Warm terracotta/ochre quarry & alpine switchback gravel
    ctx.fillStyle = '#a67b56';
    ctx.fillRect(0, 0, w, h);
    let seed = 4242;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#bc9068' : '#855d3d';
      ctx.globalAlpha = 0.28;
      ctx.fillRect(rand() * w, rand() * h, 3, 3);
    }
    ctx.globalAlpha = 1;
    // Wheel tracks
    ctx.fillStyle = 'rgba(110, 76, 48, 0.26)';
    ctx.fillRect(58, 0, 38, h);
    ctx.fillRect(w - 96, 0, 38, h);
    // Ochre stone verge
    ctx.fillStyle = '#c4a47a';
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(w - 14, 0, 14, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Append one road ribbon + beveled side curbs into a flat geometry accumulator. */
function appendRibbon(acc, pts, halfWidth, yLift, vScale = 1 / 14) {
  const n = pts.length;
  if (n < 2) return;
  const baseVert = acc.pos.length / 3;
  let distAcc = 0;

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(n - 1, i + 1)];
    if (i > 0) distAcc += Math.hypot(p.x - prev.x, p.z - prev.z);

    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, tz) || 1;
    tx /= tLen;
    tz /= tLen;
    // Right perpendicular in Three.js XZ plane
    const rx = -tz;
    const rz = tx;
    const v = distAcc * vScale;
    const y = p.y + yLift;

    // 4-vertex cross section: left skirt, left deck, right deck, right skirt (zero floating edges!)
    const skirtDrop = BED+LIFT;
    const hw = halfWidth;
    const sw = halfWidth + SHOULDER;
    acc.pos.push(
      p.x - rx * sw, y - skirtDrop, p.z - rz * sw,
      p.x - rx * hw, y, p.z - rz * hw,
      p.x + rx * hw, y, p.z + rz * hw,
      p.x + rx * sw, y - skirtDrop, p.z + rz * sw,
    );
    acc.norm.push(
      -rx * 0.65, 0.76, -rz * 0.65,
      0, 1, 0,
      0, 1, 0,
      rx * 0.65, 0.76, rz * 0.65,
    );
    acc.uv.push(0, v, 0.04, v, 0.96, v, 1, v);

    if (i > 0) {
      const a0 = baseVert + (i - 1) * 4;
      const b0 = baseVert + i * 4;
      for (let strip = 0; strip < 3; strip++) {
        const i0 = a0 + strip;
        const i1 = a0 + strip + 1;
        const i2 = b0 + strip;
        const i3 = b0 + strip + 1;
        // Counter-clockwise winding facing +Y (since +r x +t = +Y)
        acc.idx.push(i0, i1, i2, i1, i3, i2);
      }
    }
  }
}

/** Append a box primitive (for bridge parapets & piers) into a geometry accumulator. */
function appendOrientedBox(acc, cx, cy, cz, dirX, dirZ, length, height, width, grade=0) {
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
  ].map(([l, y, w]) => [cx + dirX * l + rx * w, cy + y + grade*l, cz + dirZ * l + rz * w]);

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
    if (grade && nrm[1]) {
      const ny=nrm[1]/Math.hypot(1,grade);
      nrm.splice(0,3,-dirX*grade*ny,ny,-dirZ*grade*ny);
    }
    for (const ci of f) {
      acc.pos.push(corners[ci][0], corners[ci][1], corners[ci][2]);
      acc.norm.push(nrm[0], nrm[1], nrm[2]);
      acc.uv.push(0.5, 0.5);
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

function finalizeAcc(acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.norm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return g;
}

/**
 * Build the complete 5 km road network as 5 ultra-low-draw batched meshes:
 *  1) Asphalt Highways/Arterials/Collectors
 *  2) Paved Boulevards (Oasis Market Ring)
 *  3) Gravel & Mountain Switchback Roads (Quarry + Observatory)
 *  4) Smooth Junction Intersection Pads (30 nodes)
 *  5) Bridge Structure (Stone Parapets + Support Piers grounded into seabed/riverbed)
 */
export function build5kmRoadNetworkMeshes() {
  const { roads, junctions } = init5kmRoadNetwork();
  const group = new THREE.Group();
  group.name = 'Aurelia5kmRoadNetwork';

  const buckets = {
    asphalt: { pos: [], norm: [], uv: [], idx: [] },
    paving: { pos: [], norm: [], uv: [], idx: [] },
    gravel: { pos: [], norm: [], uv: [], idx: [] },
    junctions: { pos: [], norm: [], uv: [], idx: [] },
    bridges: { pos: [], norm: [], uv: [], idx: [] },
  };

  for (const road of roads) {
    const pts = road.samples.map((s) => {
      const w = map5kmToWorld(s.E, s.N);
      return { x: w.x, y: s.y, z: w.z, bridge: s.bridge, rawY: s.rawY };
    });
    if (road.closed) pts.push({ ...pts[0] });

    const bucket = buckets[road.surface] || buckets.asphalt;
    const lift = LIFT;
    appendRibbon(bucket, pts, road.width * 0.5, lift);

    // Build bridge parapets and grounded piers on every bridge span
    let pierDist = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      if (!a.bridge && !b.bridge) {
        pierDist = 0;
        continue;
      }
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const dirX = dx / len;
      const dirZ = dz / len;
      const rx = -dirZ;
      const rz = dirX;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 + lift;
      const mz = (a.z + b.z) * 0.5;
      const hw = road.width * 0.5 + 0.35;

      // Follow the road grade so the concrete underslab cannot cut
      // across the downhill end of the asphalt on rising spans.
      const grade=(b.y-a.y)/len;
      // Left & right bridge stone guardrails
      appendOrientedBox(buckets.bridges, mx - rx * hw, my + 0.55, mz - rz * hw, dirX, dirZ, len + 0.3, 1.1, 0.55, grade);
      appendOrientedBox(buckets.bridges, mx + rx * hw, my + 0.55, mz + rz * hw, dirX, dirZ, len + 0.3, 1.1, 0.55, grade);
      // Deck slab underside
      appendOrientedBox(buckets.bridges, mx, my - 0.55, mz, dirX, dirZ, len + 0.2, 0.9, road.width + 0.9, grade);

      // Spaced concrete/stone bridge piers extending solidly below raw seabed/riverbed
      pierDist += len;
      if (pierDist >= 34) {
        pierDist = 0;
        const footY = Math.min(a.rawY, b.rawY) - 2.5;
        const pierH = Math.max(2, my - 0.8 - footY);
        const pierCy = footY + pierH * 0.5;
        appendOrientedBox(buckets.bridges, mx - rx * (hw - 1.2), pierCy, mz - rz * (hw - 1.2), dirX, dirZ, 2.6, pierH, 1.8);
        appendOrientedBox(buckets.bridges, mx + rx * (hw - 1.2), pierCy, mz + rz * (hw - 1.2), dirX, dirZ, 2.6, pierH, 1.8);
      }
    }
  }

  for (const j of junctions) {
    const w = map5kmToWorld(j.E,j.N);
    const y = j.y + LIFT + .012;
    const acc = buckets.junctions;
    const base = acc.pos.length/3;
    acc.pos.push(w.x,y,w.z);
    acc.norm.push(0,1,0);
    acc.uv.push(.5,.5);
    for (let i=0;i<j.outline.length;i++) {
      const {x,z}=j.outline[i];
      const e=j.edges[i], prev=j.edges[(i+j.edges.length-1)%j.edges.length];
      const m=SHOULDER/(1+e.x*prev.x+e.z*prev.z);
      acc.pos.push(w.x+x,y,w.z+z,w.x+x+(prev.x+e.x)*m,y-BED-LIFT-.012,w.z+z+(prev.z+e.z)*m);
      acc.norm.push(0,1,0,0,1,0);
      acc.uv.push(x,z,x,z);
      const a=base+1+2*i, b=base+1+2*((i+1)%j.outline.length);
      acc.idx.push(base,b,a, a,b,a+1, a+1,b,b+1);
    }
  }

  const configs = [
    {
      key: 'asphalt',
      name: 'Roads5km_Asphalt',
      mat: new THREE.MeshStandardMaterial({
        map: createRoadSurfaceTexture('asphalt'),
        color: '#ffffff',
        roughness: 0.84,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    },
    {
      key: 'paving',
      name: 'Roads5km_Paving',
      mat: new THREE.MeshStandardMaterial({
        map: createRoadSurfaceTexture('paving'),
        color: '#ffffff',
        roughness: 0.88,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    },
    {
      key: 'gravel',
      name: 'Roads5km_Gravel',
      mat: new THREE.MeshStandardMaterial({
        map: createRoadSurfaceTexture('gravel'),
        color: '#ffffff',
        roughness: 0.94,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      }),
    },
    {
      key: 'junctions',
      name: 'Roads5km_Junctions',
      mat: new THREE.MeshStandardMaterial({
        color: '#5b5651',
        roughness: 0.86,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -3,
      }),
    },
    {
      key: 'bridges',
      name: 'Roads5km_Bridges',
      mat: new THREE.MeshStandardMaterial({
        color: '#c7b89e',
        roughness: 0.82,
        metalness: 0.05,
      }),
    },
  ];

  for (const cfg of configs) {
    const acc = buckets[cfg.key];
    if (!acc.idx.length) continue;
    const mesh = new THREE.Mesh(finalizeAcc(acc), cfg.mat);
    mesh.name = cfg.name;
    mesh.receiveShadow = true;
    mesh.castShadow = cfg.key === 'bridges';
    group.add(mesh);
  }

  return group;
}

/** Paint the 5 km road network onto a 2D map canvas (sizePx x sizePx covering 0..5000 m). */
export function draw5kmRoadsOnCanvas(ctx, sizePx = 500) {
  const { roads, junctions } = init5kmRoadNetwork();
  const toU = (E) => (E / WORLD_5KM) * sizePx;
  const toV = (N) => (1 - N / WORLD_5KM) * sizePx;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Outer dark casing for crisp map legibility
  for (const road of roads) {
    ctx.beginPath();
    road.samples.forEach((s, idx) => {
      const u = toU(s.E);
      const v = toV(s.N);
      if (idx === 0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
    });
    if (road.closed) ctx.closePath();
    ctx.strokeStyle = '#3b3328';
    ctx.lineWidth = Math.max(2.6, (road.width / 10) * 3.8);
    ctx.stroke();
  }
  // Inner colored road fill
  for (const road of roads) {
    ctx.beginPath();
    road.samples.forEach((s, idx) => {
      const u = toU(s.E);
      const v = toV(s.N);
      if (idx === 0) ctx.moveTo(u, v);
      else ctx.lineTo(u, v);
    });
    if (road.closed) ctx.closePath();
    ctx.strokeStyle =
      road.class === 'highway'
        ? '#f2c26b'
        : road.surface === 'gravel'
          ? '#d69c6d'
          : '#ede1c9';
    ctx.lineWidth = Math.max(1.4, (road.width / 10) * 2.2);
    ctx.stroke();
  }
  // Junction nodes
  ctx.fillStyle = '#fff3d6';
  for (const j of junctions) {
    ctx.beginPath();
    ctx.arc(toU(j.E), toV(j.N), 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Return summary stats for audit & UI display. */
export function get5kmRoadStats() {
  const { roads, junctions, roadChunks } = init5kmRoadNetwork();
  let totalLengthM = 0;
  let maxHighwayGrade = 0;
  let maxLocalGrade = 0;
  let bridgeSamples = 0;
  for (const r of roads) {
    totalLengthM += r.totalLengthM;
    if (r.class === 'highway' || r.class === 'arterial' || r.class === 'collector') {
      maxHighwayGrade = Math.max(maxHighwayGrade, r.maxObservedGrade);
    } else {
      maxLocalGrade = Math.max(maxLocalGrade, r.maxObservedGrade);
    }
    for (const s of r.samples) if (s.bridge) bridgeSamples++;
  }
  return {
    roadCount: roads.length,
    junctionCount: junctions.length,
    totalLengthKm: +(totalLengthM / 1000).toFixed(2),
    maxHighwayGradePct: +(maxHighwayGrade * 100).toFixed(2),
    maxLocalGradePct: +(maxLocalGrade * 100).toFixed(2),
    bridgeSamples,
    occupiedChunks: roadChunks.size,
  };
}
