// Shared world data loader & 1 km <-> 5 km coordinate transform utilities.
// Imports JSON directly via standard ESM JSON modules (works in both browser & Node).
import WORLD_CONFIG from '../world/world.json' with { type: 'json' };
import ROADS_DATA from '../world/roads.json' with { type: 'json' };
import RIVERS_DATA from '../world/rivers.json' with { type: 'json' };
import TRAM_DATA from '../world/tram.json' with { type: 'json' };
import FERRIES_DATA from '../world/ferries.json' with { type: 'json' };
import BRIDGES_DATA from '../world/bridges.json' with { type: 'json' };
import ZONES_DATA from '../world/zones.json' with { type: 'json' };
import TERRAIN_DATA from '../world/terrain.json' with { type: 'json' };

export {
  WORLD_CONFIG,
  ROADS_DATA,
  RIVERS_DATA,
  TRAM_DATA,
  FERRIES_DATA,
  BRIDGES_DATA,
  ZONES_DATA,
  TERRAIN_DATA,
};

export const WORLD_5KM = WORLD_CONFIG.worldSize;
export const HALF_5KM = WORLD_CONFIG.halfWorld;
export const CHUNK_SIZE = WORLD_CONFIG.chunkSize;
export const CHUNKS_PER_AXIS = WORLD_CONFIG.chunksPerAxis;
export const LEGACY_ORIGIN = {
  E: WORLD_CONFIG.legacy.originE,
  N: WORLD_CONFIG.legacy.originN,
  size: WORLD_CONFIG.legacy.size,
};
export const LEGACY_BOUNDS = WORLD_CONFIG.legacy.bounds5km;

/** Map legacy 1 km coordinates (mx, my in 0..1000) into the 5 km staging block (4-5 km E, 0-1 km N). */
export function legacyToMap5km(mx, my) {
  return {
    E: mx + LEGACY_ORIGIN.E,
    N: my + LEGACY_ORIGIN.N,
  };
}

/** Inverse transform: 5 km map coordinates (E, N) into legacy 1 km local (mx, my). */
export function map5kmToLegacy(E, N) {
  return {
    mx: E - LEGACY_ORIGIN.E,
    my: N - LEGACY_ORIGIN.N,
  };
}

/** True if 5 km map point (E, N) lies inside the isolated legacy 1 km staging block. */
export function inLegacyBlock5km(E, N) {
  return (
    E >= LEGACY_BOUNDS.minE &&
    E <= LEGACY_BOUNDS.maxE &&
    N >= LEGACY_BOUNDS.minN &&
    N <= LEGACY_BOUNDS.maxN
  );
}

/** Convert 5 km map coordinates (E, N in 0..5000) to Three.js world (x, z). */
export function map5kmToWorld(E, N) {
  return { x: E - HALF_5KM, z: HALF_5KM - N };
}

/** Convert Three.js 5 km world (x, z) back to 5 km map coordinates (E, N). */
export function worldToMap5km(x, z) {
  return { E: x + HALF_5KM, N: HALF_5KM - z };
}

/** Convert a 5 km map coordinate (E, N) into its 250 m chunk indices (0..19, 0..19). */
export function map5kmToChunk(E, N) {
  const clamp = (v) => Math.max(0, Math.min(CHUNKS_PER_AXIS - 1, v));
  const cx = clamp(Math.floor(E / CHUNK_SIZE));
  const cy = clamp(Math.floor(N / CHUNK_SIZE));
  return { cx, cy, key: `${cx}_${cy}` };
}

/** Return the 5 km map-coordinate bounding box for chunk (cx, cy). */
export function chunkBounds5km(cx, cy) {
  return {
    minE: cx * CHUNK_SIZE,
    maxE: (cx + 1) * CHUNK_SIZE,
    minN: cy * CHUNK_SIZE,
    maxN: (cy + 1) * CHUNK_SIZE,
  };
}

function pointToBoxDistance(px, py, box) {
  const dx = px < box.minE ? box.minE - px : px > box.maxE ? px - box.maxE : 0;
  const dy = py < box.minN ? box.minN - py : py > box.maxN ? py - box.maxN : 0;
  return Math.hypot(dx, dy);
}

/** Minimum Euclidean distance between 2D segment (ax,ay)-(bx,by) and axis-aligned box {minE,maxE,minN,maxN}. */
export function segmentToBoxDistance(ax, ay, bx, by, box) {
  // Exact check via Liang-Barsky intersection + edge/endpoint distances
  let t0 = 0,
    t1 = 1;
  const dx = bx - ax,
    dy = by - ay;
  const clips = [
    [-dx, ax - box.minE],
    [dx, box.maxE - ax],
    [-dy, ay - box.minN],
    [dy, box.maxN - ay],
  ];
  let intersects = true;
  for (const [p, q] of clips) {
    if (Math.abs(p) < 1e-12) {
      if (q < 0) {
        intersects = false;
        break;
      }
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) {
          intersects = false;
          break;
        }
        if (r > t0) t0 = r;
      } else {
        if (r < t0) {
          intersects = false;
          break;
        }
        if (r < t1) t1 = r;
      }
    }
  }
  if (intersects) return 0;

  let best = Math.min(pointToBoxDistance(ax, ay, box), pointToBoxDistance(bx, by, box));
  const corners = [
    [box.minE, box.minN],
    [box.maxE, box.minN],
    [box.maxE, box.maxN],
    [box.minE, box.maxN],
  ];
  const len2 = dx * dx + dy * dy;
  for (const [cx, cy] of corners) {
    const t = len2 > 1e-12 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(cx - (ax + t * dx), cy - (ay + t * dy)));
  }
  return best;
}

/** Compute minimum clearance in metres between all ferry route segments and a target 5 km box. */
export function checkFerryClearance(routes = FERRIES_DATA.planned5km.routes, box = LEGACY_BOUNDS) {
  const details = [];
  let minClearanceM = Infinity;
  for (const route of routes) {
    let routeMin = Infinity;
    const pts = route.waypoints;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      routeMin = Math.min(routeMin, segmentToBoxDistance(ax, ay, bx, by, box));
    }
    minClearanceM = Math.min(minClearanceM, routeMin);
    details.push({ id: route.id, name: route.name, minClearanceM: +routeMin.toFixed(1) });
  }
  return { minClearanceM: +minClearanceM.toFixed(1), details };
}

/** Compute active play/vehicle/camera/orbit bounds for either 1 km legacy or 5 km world size. */
export function getWorldBounds(size = WORLD_CONFIG.activeMode === '5km' ? WORLD_5KM : WORLD_CONFIG.legacy.size) {
  const half = size * 0.5;
  const is5km = size >= WORLD_5KM;
  return {
    size,
    half,
    playerLimit: half - 8,
    vehicleLimit: half - 10,
    boatLimit: half - 10,
    cameraMin: -(half - 3),
    cameraMax: half + (is5km ? 600 : 220),
    cameraMaxY: is5km ? 2800 : 950,
    orbitMaxDistance: is5km ? 4600 : 1200,
    maxElevation: is5km ? 450 : 150,
  };
}

/**
 * Pure zoom/pan viewport math for a square world map of span `worldSize` metres.
 * Zoom 1 shows [0..worldSize]; higher zooms focus around (cx, cy) in map metres (E, N).
 */
export function createMapViewport(worldSize = 1000, { minZoom = 1, maxZoom = 8 } = {}) {
  let zoom = 1;
  let cx = worldSize * 0.5;
  let cy = worldSize * 0.5;

  function clampState() {
    zoom = Math.max(minZoom, Math.min(maxZoom, zoom));
    const halfSpan = (worldSize / zoom) * 0.5;
    cx = Math.max(halfSpan, Math.min(worldSize - halfSpan, cx));
    cy = Math.max(halfSpan, Math.min(worldSize - halfSpan, cy));
  }

  function span() {
    return worldSize / zoom;
  }

  /** Normalized canvas UV (u: 0..1 left->right, v: 0..1 top->bottom) -> map metres [mx, my]. */
  function uvToMap(u, v) {
    const s = span();
    const minX = cx - s * 0.5;
    const maxY = cy + s * 0.5;
    return [minX + u * s, maxY - v * s];
  }

  /** Map metres (mx, my) -> normalized canvas UV [u, v]. */
  function mapToUv(mx, my) {
    const s = span();
    const minX = cx - s * 0.5;
    const maxY = cy + s * 0.5;
    return [(mx - minX) / s, (maxY - my) / s];
  }

  /** Zoom by factor around normalized cursor (u, v) keeping the point under cursor anchored. */
  function zoomAt(factor, u = 0.5, v = 0.5) {
    const [anchorX, anchorY] = uvToMap(u, v);
    zoom = Math.max(minZoom, Math.min(maxZoom, zoom * factor));
    const s = span();
    cx = anchorX + (0.5 - u) * s;
    cy = anchorY + (v - 0.5) * s;
    clampState();
    return state();
  }

  /** Pan by normalized canvas delta (du, dv) where positive du moves the map right (decreases cx). */
  function panByUv(du, dv) {
    const s = span();
    cx -= du * s;
    cy += dv * s;
    clampState();
    return state();
  }

  function set({ zoom: z, cx: nx, cy: ny } = {}) {
    if (Number.isFinite(z)) zoom = z;
    if (Number.isFinite(nx)) cx = nx;
    if (Number.isFinite(ny)) cy = ny;
    clampState();
    return state();
  }

  function reset() {
    zoom = 1;
    cx = worldSize * 0.5;
    cy = worldSize * 0.5;
    return state();
  }

  function state() {
    const s = span();
    return {
      worldSize,
      zoom,
      cx,
      cy,
      span: s,
      left: cx - s * 0.5,
      top: worldSize - (cy + s * 0.5),
    };
  }

  return { uvToMap, mapToUv, zoomAt, panByUv, set, reset, state };
}
