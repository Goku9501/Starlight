// 5 km x 5 km data-driven terrain evaluator driven by world/terrain.json (planned5km).
// Coordinates: Three.js world (wx, wz) in [-2500..+2500], mapped to E = wx + 2500, N = 2500 - wz.

import * as THREE from 'three';
import { TERRAIN_DATA, WORLD_5KM, HALF_5KM, worldToMap5km } from './worldData.js';
import { fbm, distToPolyline2D } from './terrain.js';

const SPEC = TERRAIN_DATA.planned5km;
const COAST = SPEC.coastline;
const ISLANDS = SPEC.islands;
const HARBOR_BAY = SPEC.harborBay;
const RIDGES = SPEC.ridges;
const QUARRY = SPEC.quarry;
const BASINS = SPEC.basins;
const PADS = SPEC.pads;
const RIVER_SPEC = SPEC.river;
const OASIS_CANAL = SPEC.oasisCanal;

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

/** Exact signed distance to a closed 2D polygon (positive = inside land, negative = sea). */
export function signedDistToPolygon(px, py, poly) {
  let inside = false;
  let minD2 = Infinity;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
    const dx = xj - xi;
    const dy = yj - yi;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 1e-9 ? clamp(((px - xi) * dx + (py - yi) * dy) / len2, 0, 1) : 0;
    const ex = px - (xi + dx * t);
    const ey = py - (yi + dy * t);
    const d2 = ex * ex + ey * ey;
    if (d2 < minD2) minD2 = d2;
  }
  const d = Math.sqrt(minD2);
  return inside ? d : -d;
}

function rotatedEllipseDist(E, N, cx, cy, rx, ry, rot = 0) {
  const dx = E - cx;
  const dy = N - cy;
  const c = Math.cos(-rot);
  const s = Math.sin(-rot);
  const u = (dx * c - dy * s) / rx;
  const v = (dx * s + dy * c) / ry;
  return Math.hypot(u, v);
}

// Convert sRGB hex swatches to linear RGB so Three.js vertexColors match the 1 km Mediterranean palette.
const hex = (h) => new THREE.Color(h).toArray();
const PAL = {
  seabed: hex('#164b5a'),
  beach: hex('#dec494'),
  sandstone: hex('#c7a46c'),
  oliveGreen: hex('#526e32'),
  oliveTerrace: hex('#708742'),
  oasisGreen: hex('#3c7a3e'),
  urbanStone: hex('#cbb99b'),
  quarryRed: hex('#9c4124'),
  quarryOchre: hex('#c77a42'),
  saltWhite: hex('#e4dfd4'),
  saltRose: hex('#d49a9c'),
  cliff: hex('#8a6b4e'),
  mountainPale: hex('#a89b88'),
  mountainPeak: hex('#cfc6b8'),
  riverBed: hex('#2b7d7c'),
};

function lerpRgb(out, a, b, t) {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

let roadGrader = null;

/** Register a fast O(1) spatial-grid roadbed grader called by sampleTerrain5km(). */
export function register5kmRoadGrader(fn) {
  roadGrader = fn;
}

/**
 * Sample raw ungraded 5 km terrain elevation, biome, masks, and linear RGB color at Three.js (wx, wz).
 */
export function sampleRawTerrain5km(wx, wz) {
  return evaluateTerrain(wx, wz, false);
}

function evaluateTerrain(wx, wz, heightOnly) {
  const { E, N } = worldToMap5km(wx, wz);

  // 1. Mainland coastline SDF with organic coastal noise along open ocean borders
  const coastNoise = fbm(E * 0.0024, N * 0.0024, 3) * 48 + fbm(E * 0.007, N * 0.007, 2) * 16;
  const rawSd = signedDistToPolygon(E, N, COAST);
  // Keep north & west world borders inland cleanly
  const inlandBorderBoost =
    N > 4850 && E < 4300 ? 200 : E < 150 && N > 1600 ? 200 : 0;
  const sd = rawSd + coastNoise + inlandBorderBoost;

  // Base mainland elevation from coastline inward
  let y =
    sd >= 0
      ? 1.5 + smoothstep(0, 140, sd) * 14 + smoothstep(120, 700, sd) * 18
      : -1.2 - smoothstep(0, 260, -sd) * 11.5;

  // 2. Sculpt ridges & highlands on mainland
  let landMask = smoothstep(-25, 90, sd);
  let mountainMask = 0;
  let oliveMask = 0;
  let solarMask = 0;
  let windMesaMask = 0;
  let canyonMask = 0;

  if (landMask > 0.001) {
    let ridgeLift = 0;
    for (const r of RIDGES) {
      const d = rotatedEllipseDist(E, N, r.E, r.N, r.rx, r.ry, r.rot);
      if (d >= 1.15) continue;
      const w = Math.pow(1 - smoothstep(0, 1.15, d), r.power || 1.1);
      ridgeLift = Math.max(ridgeLift, w * r.height);
      if (r.biome === 'mountain') mountainMask = Math.max(mountainMask, w);
      else if (r.biome === 'olive_valleys') oliveMask = Math.max(oliveMask, w);
      else if (r.biome === 'solar_basin') solarMask = Math.max(solarMask, w);
      else if (r.biome === 'wind_mesa') windMesaMask = Math.max(windMesaMask, w);
      else if (r.biome === 'canyon') canyonMask = Math.max(canyonMask, w);
    }
    const detailNoise =
      fbm(E * 0.0018, N * 0.0018, 4) * 16 +
      fbm(E * 0.0055, N * 0.0055, 3) * 6.5 +
      fbm(E * 0.013, N * 0.013, 2) * 2.2;
    // Craggy alpine ridging on Observatory Peak & high slopes
    const alpineCrest =
      mountainMask * (Math.abs(fbm(E * 0.0042 + 2.1, N * 0.0042 - 1.3, 4)) * 28 - 10);
    y += landMask * (ridgeLift + alpineCrest + detailNoise * (0.45 + 0.55 * smoothstep(0, 260, sd)));
  }

  // 3. Red-Rock Quarry stepped amphitheatre pit (6 terraced benches with natural rock-cut edges)
  const qWarp = fbm(E * 0.0045, N * 0.0045, 3) * 0.085;
  const qd = rotatedEllipseDist(E, N, QUARRY.E, QUARRY.N, QUARRY.rx, QUARRY.ry, QUARRY.rot) + qWarp;
  const quarryMask = 1 - smoothstep(0.76, 1.06, qd);
  if (quarryMask > 0.001) {
    const t = clamp(qd / 0.92, 0, 1);
    // Quantize into stepped horizontal quarry benches with crisp riser walls
    const stepVal = t * QUARRY.benches;
    const benchIdx = Math.floor(stepVal);
    const frac = smoothstep(0.72, 0.96, stepVal - benchIdx);
    const steppedT = clamp((benchIdx + frac) / QUARRY.benches, 0, 1);
    const pitY = mix(QUARRY.floorY, QUARRY.rimY, steppedT);
    y = mix(y, pitY, quarryMask * 0.94);
  }

  // 4. Sculpt recessed basins (Oasis Market Valley, Salt Flats, Canyon Gorge)
  let oasisMask = 0;
  let saltMask = 0;
  for (const b of BASINS) {
    const bd = rotatedEllipseDist(E, N, b.E, b.N, b.rx, b.ry, 0);
    if (bd >= 1.1) continue;
    const w = (1 - smoothstep(0.45, 1.08, bd)) * b.blend;
    y = mix(y, b.targetY, w);
    if (b.biome === 'oasis') oasisMask = Math.max(oasisMask, 1 - smoothstep(0.55, 1.02, bd));
    if (b.biome === 'salt_flats') saltMask = Math.max(saltMask, 1 - smoothstep(0.55, 1.0, bd));
    if (b.biome === 'canyon') canyonMask = Math.max(canyonMask, 1 - smoothstep(0.4, 1.0, bd));
  }

  // 5. Leveled district pads (Harbor quay, Old Town terrace, Downtown plateau, Solar pad, Observatory summit)
  let harborMask = 0;
  let oldTownMask = 0;
  let downtownMask = 0;
  for (const p of PADS) {
    const dx = Math.max(0, Math.abs(E - p.E) - p.rx * 0.55);
    const dy = Math.max(0, Math.abs(N - p.N) - p.ry * 0.55);
    const dist = Math.hypot(dx, dy);
    const w = 1 - smoothstep(0, p.feather + Math.max(p.rx, p.ry) * 0.45, dist);
    if (w <= 0.001) continue;
    let target = p.targetY;
    if (p.id === 'old_town_slope') {
      // Gentle coastal rise from south promenade (+4 m) to upper Old Town (+24 m)
      target = mix(4.0, 24.0, clamp((N - 960) / 420, 0, 1));
    }
    y = mix(y, target, w * (p.id === 'harbor_quay' ? 0.92 : 0.88));
    if (p.biome === 'harbor') harborMask = Math.max(harborMask, w);
    if (p.biome === 'old_town') oldTownMask = Math.max(oldTownMask, w);
    if (p.biome === 'downtown') downtownMask = Math.max(downtownMask, w);
    if (p.biome === 'solar_basin') solarMask = Math.max(solarMask, w);
    if (p.biome === 'observatory') mountainMask = Math.max(mountainMask, w);
  }

  // 6. Carve 5 km Mountain River & Oasis circular canal bed
  const riv = distToPolyline2D(E, N, RIVER_SPEC.points);
  const riverValley = 1 - smoothstep(RIVER_SPEC.widthM * 0.4, RIVER_SPEC.valleyWidthM, riv.dist);
  const riverMask = 1 - smoothstep(RIVER_SPEC.widthM * 0.35, RIVER_SPEC.widthM * 0.85, riv.dist);
  if (riverValley > 0.001 && N > 960) {
    // Interpolate approximate river elevation along polyline t
    const idxF = riv.t * (RIVER_SPEC.points.length - 1);
    const i0 = Math.min(RIVER_SPEC.points.length - 2, Math.floor(idxF));
    const riverY = mix(RIVER_SPEC.points[i0][2], RIVER_SPEC.points[i0 + 1][2], idxF - i0);
    y = mix(y, Math.min(y, riverY + 2.5), riverValley * 0.65);
    y = mix(y, riverY - 2.4, riverMask * 0.92);
  }
  const canalR = Math.hypot(E - OASIS_CANAL.E, N - OASIS_CANAL.N);
  if (canalR > OASIS_CANAL.innerR - 25 && canalR < OASIS_CANAL.outerR + 25) {
    const mid = (OASIS_CANAL.innerR + OASIS_CANAL.outerR) * 0.5;
    const halfW = (OASIS_CANAL.outerR - OASIS_CANAL.innerR) * 0.5;
    const cw = 1 - smoothstep(halfW * 0.5, halfW + 18, Math.abs(canalR - mid));
    y = mix(y, OASIS_CANAL.bedY, cw * 0.92);
  }

  // 7. Excavate sheltered Turquoise Harbor Bay
  const hbd = rotatedEllipseDist(E, N, HARBOR_BAY.E, HARBOR_BAY.N, HARBOR_BAY.rx, HARBOR_BAY.ry, 0);
  if (hbd < 1.15) {
    const bw = 1 - smoothstep(0.55, 1.12, hbd);
    y = mix(y, HARBOR_BAY.depth, bw * 0.95);
  }

  // 8. Sculpt Lighthouse Archipelago islands & eastern coastal rock stacks
  let islandMask = 0;
  for (const isl of ISLANDS) {
    const id = rotatedEllipseDist(E, N, isl.E, isl.N, isl.rx, isl.ry, isl.rot);
    if (id >= 1.3) continue;
    const core = 1 - smoothstep(isl.flatTop, 1.0, id);
    const shelf = 1 - smoothstep(0.85, 1.28, id);
    const rockNoise = fbm(E * 0.012, N * 0.012, 3) * 2.4;
    const islY = mix(-3.5, isl.height + rockNoise, core);
    if (shelf > 0.01) {
      y = Math.max(y, mix(-6.5, islY, shelf));
      islandMask = Math.max(islandMask, core);
    }
  }

  // Physics, foot contacts and the sea depth bake only need elevation.
  if (heightOnly) return y;

  // 9. Smooth painterly biome blending (no hard sticker outlines) + biome classification
  const color = [0, 0, 0];
  const micro = fbm(E * 0.012, N * 0.012, 2) * 0.5 + 0.5;
  const scrub = fbm(E * 0.0038, N * 0.0038, 4) * 0.5 + 0.5;
  const edgeNoise = fbm(E * 0.0052 + 4.3, N * 0.0052 - 2.7, 3) * 0.22;
  let biome = 'coastal_hills';

  if (y < -0.15) {
    biome = 'sea';
    lerpRgb(color, PAL.seabed, PAL.beach, smoothstep(-6, 0, y) * 0.65);
  } else {
    // Base warm Mediterranean sandstone + rolling olive scrub
    lerpRgb(color, PAL.sandstone, PAL.oliveGreen, smoothstep(6, 52, y) * (0.22 + scrub * 0.52));
    lerpRgb(color, color, PAL.cliff, smoothstep(0.55, 0.92, scrub) * 0.22);

    // Smooth coastal beach fringe
    const beachW = 1 - smoothstep(0.4, 3.2 + edgeNoise * 4, y);
    if (beachW > 0.001) {
      lerpRgb(color, color, PAL.beach, beachW);
      if (y < 1.8) biome = 'beach';
    }

    // Olive Valleys terraced hillside greens
    const oliveW = smoothstep(0.08, 0.55, oliveMask + edgeNoise * 0.6) * (1 - smoothstep(105, 160, y));
    if (oliveW > 0.01) {
      const terraceBand = (Math.floor(y / 7.5) % 2) * 0.35;
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.oliveGreen, PAL.oliveTerrace, clamp(terraceBand + micro * 0.25, 0, 1));
      lerpRgb(color, color, tmp, oliveW * 0.88);
      if (oliveW > 0.4) biome = 'olive_valleys';
    }

    // Wind Mesa highland scrub
    const mesaW = smoothstep(0.18, 0.72, windMesaMask + edgeNoise * 0.5);
    if (mesaW > 0.01) {
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.sandstone, PAL.oliveTerrace, 0.32 + scrub * 0.35);
      lerpRgb(color, color, tmp, mesaW * 0.72);
      if (mesaW > 0.45) biome = 'wind_mesa';
    }

    // Solar Basin dry golden upland
    const solarW = smoothstep(0.18, 0.72, solarMask + edgeNoise * 0.5);
    if (solarW > 0.01) {
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.sandstone, PAL.cliff, 0.25 + micro * 0.25);
      lerpRgb(color, color, tmp, solarW * 0.78);
      if (solarW > 0.45) biome = 'solar_basin';
    }

    // Oasis Market lush valley greens
    const oasisW = smoothstep(0.15, 0.72, oasisMask + edgeNoise * 0.55);
    if (oasisW > 0.01) {
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.oasisGreen, PAL.oliveTerrace, micro * 0.45);
      lerpRgb(color, color, tmp, oasisW * 0.85);
      if (oasisW > 0.45) biome = 'oasis';
    }

    // Urban travertine districts (Downtown, Old Town, Harbor)
    const urbanW = smoothstep(0.18, 0.78, Math.max(downtownMask, oldTownMask, harborMask) + edgeNoise * 0.45);
    if (urbanW > 0.01) {
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.urbanStone, PAL.sandstone, 0.28 + micro * 0.38);
      lerpRgb(color, color, tmp, urbanW * 0.82);
      if (downtownMask > 0.45) biome = 'downtown';
      else if (harborMask > 0.45) biome = 'harbor';
      else if (oldTownMask > 0.45) biome = 'old_town';
    }

    // Red-Rock Quarry terracotta/ochre strata
    const quarryW = smoothstep(0.12, 0.62, quarryMask + edgeNoise * 0.45);
    if (quarryW > 0.01) {
      const band = (Math.floor(y / 9) % 2) * 0.55;
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.quarryRed, PAL.quarryOchre, clamp(band + micro * 0.25, 0, 1));
      lerpRgb(color, color, tmp, quarryW * 0.94);
      if (quarryMask > 0.32) biome = 'quarry';
    }

    // Salt Flats crystalline white & rose evaporation pans
    const saltW = smoothstep(0.18, 0.72, saltMask + edgeNoise * 0.4);
    if (saltW > 0.01) {
      const pan = Math.abs(Math.sin(E * 0.014) * Math.cos(N * 0.014));
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.saltWhite, PAL.saltRose, pan * 0.62);
      lerpRgb(color, color, tmp, saltW * 0.92);
      if (saltMask > 0.42) biome = 'salt_flats';
    }

    // Alpine limestone Observatory Peak ridge
    const peakW = smoothstep(95, 165, y + edgeNoise * 90);
    if (peakW > 0.01) {
      const tmp = [0, 0, 0];
      lerpRgb(tmp, PAL.mountainPale, PAL.mountainPeak, smoothstep(135, 235, y));
      lerpRgb(color, color, tmp, peakW * 0.9);
      if (y > 125 || mountainMask > 0.55) biome = y > 175 ? 'observatory' : 'mountain';
    }

    if (islandMask > 0.3 && y >= 1.8) biome = 'islands';
    else if (canyonMask > 0.35 && biome === 'coastal_hills') biome = 'canyon';

    if (riverMask > 0.25 && y > -0.5) {
      lerpRgb(color, color, PAL.riverBed, smoothstep(0.25, 0.8, riverMask) * 0.78);
    }
  }

  const shade = 0.86 + 0.22 * micro;
  color[0] = clamp(color[0] * shade, 0, 1);
  color[1] = clamp(color[1] * shade, 0, 1);
  color[2] = clamp(color[2] * shade, 0, 1);

  return {
    y,
    biome,
    color,
    masks: { quarryMask, saltMask, oasisMask, oliveMask, solarMask, windMesaMask, islandMask, riverMask },
  };
}

/**
 * Sample final 5 km terrain elevation & color, including smooth cut-and-fill grading under 5 km roadbeds.
 */
export function sampleTerrain5km(wx, wz) {
  const res = sampleRawTerrain5km(wx, wz);
  if (roadGrader) {
    const { E, N } = worldToMap5km(wx, wz);
    const g = roadGrader(E, N, res.y);
    if (g && g.weight > 0.001) {
      res.y = mix(res.y, g.targetY, g.weight);
      if (g.shoulder > 0.01 && res.y > 0.5) {
        lerpRgb(res.color, res.color, PAL.cliff, g.shoulder * 0.28);
      }
    }
  }
  return res;
}

export function getRawTerrainHeight5km(wx, wz) {
  return evaluateTerrain(wx, wz, true);
}

export function getTerrainHeight5km(wx, wz) {
  const raw = getRawTerrainHeight5km(wx, wz);
  if (!roadGrader) return raw;
  const g = roadGrader(wx + HALF_5KM, HALF_5KM - wz, raw);
  return g && g.weight > .001 ? mix(raw, g.targetY, g.weight) : raw;
}

/** Bake a 512 x 512 shore depth DataTexture for the 5 km Mediterranean sea shader. */
export function build5kmSeaDepthTexture(res = 512) {
  const data = new Uint8Array(res * res);
  for (let j = 0; j < res; j++) {
    const wz = -HALF_5KM + (j / (res - 1)) * WORLD_5KM;
    for (let i = 0; i < res; i++) {
      // Keep the 1-pixel outer border deep ocean so clamped UVs outside the 5 km map never glow turquoise.
      if (i === 0 || i === res - 1 || j === 0 || j === res - 1) {
        data[j * res + i] = 255;
        continue;
      }
      const wx = -HALF_5KM + (i / (res - 1)) * WORLD_5KM;
      const y = getTerrainHeight5km(wx, wz);
      data[j * res + i] = Math.round(255 * clamp((2.0 - y) / 10.0, 0, 1));
    }
  }
  const tex = new THREE.DataTexture(data, res, res, THREE.RedFormat);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Generate 5 km fast-travel camera presets for overview + all 12 districts. */
export const PRESETS_5KM = [
  { id: 'overview-5km', label: '5km Overview', E: 2500, N: -750, y: 1750, tE: 2500, tN: 2450, ty: 40 },
  { id: 'topdown-5km', label: '5km Top-Down', E: 2500, N: 2420, y: 6100, tE: 2500, tN: 2500, ty: 0 },
  { id: 'D01_harbor', label: '1. Harbor', E: 2300, N: 340, y: 185, tE: 2310, tN: 870, ty: 12 },
  { id: 'D02_old_town', label: '2. Old Town', E: 2995, N: 640, y: 175, tE: 2985, tN: 1210, ty: 18 },
  { id: 'D03_oasis_market', label: '3. Oasis Market', E: 2800, N: 1275, y: 185, tE: 2800, tN: 1720, ty: 18 },
  { id: 'D04_downtown', label: '4. Downtown', E: 3180, N: 2020, y: 245, tE: 2700, tN: 2500, ty: 78 },
  { id: 'D05_canyon_gorge', label: '5. Canyon Gorge', E: 1850, N: 1220, y: 155, tE: 1920, tN: 1740, ty: 46 },
  { id: 'D06_quarry', label: '6. Quarry', E: 1120, N: 1860, y: 245, tE: 825, tN: 2510, ty: 44 },
  { id: 'D07_lighthouse_islands', label: '7. Lighthouse Isles', E: 1180, N: 65, y: 175, tE: 640, tN: 510, ty: 24 },
  { id: 'D08_wind_mesa', label: '8. Wind Mesa', E: 4320, N: 1120, y: 215, tE: 3840, tN: 1650, ty: 108 },
  { id: 'D09_salt_flats', label: '9. Salt Flats', E: 4680, N: 2560, y: 245, tE: 4060, tN: 3260, ty: 18 },
  { id: 'D10_olive_valleys', label: '10. Olive Valleys', E: 2740, N: 3440, y: 215, tE: 2760, tN: 4120, ty: 78 },
  { id: 'D11_solar_basin', label: '11. Solar Basin', E: 1460, N: 3250, y: 245, tE: 1380, tN: 3860, ty: 102 },
  { id: 'D12_observatory_peak', label: '12. Observatory', E: 1120, N: 4160, y: 365, tE: 710, tN: 4600, ty: 248 },
];
