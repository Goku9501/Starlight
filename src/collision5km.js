// Unified 5 km × 5 km Spatial Collision, Surface & Ground Truth Engine.
// Shared by the playable character, drivable vehicle fleet, NPCs, and third-person camera.
// Indexes all 12 districts' solid buildings, walls, piers, rocks, trees, and dynamic actors
// in an O(1) 16 m spatial hash so rendered surfaces and physics surfaces agree everywhere.

import * as THREE from 'three';
import { WORLD_5KM, HALF_5KM, TERRAIN_DATA, worldToMap5km, map5kmToWorld } from './worldData.js';
import { getTerrainHeight5km, getRawTerrainHeight5km, sampleTerrain5km } from './terrain5km.js';
import { sample5kmRoadDeckHeight, sample5kmRoadSurface } from './roads5km.js';
import { distToPolyline2D } from './terrain.js';

const CELL = 16;
const RIVER_PTS = TERRAIN_DATA.planned5km.river.points;
const RIVER_HALF_W = TERRAIN_DATA.planned5km.river.widthM * 0.5;
const OASIS_CENTER_E = 2800;
const OASIS_CENTER_N = 1700;

function cellKey(ix, iz) {
  return ix * 8192 + iz;
}

/**
 * Create the unified 5 km collision & surface truth system.
 */
export function create5kmCollisionWorld({ getTrafficVehicles = () => [] } = {}) {
  const staticGrid = new Map();
  const staticBoxes = [];
  const floorDecks = []; // Walkable/driveable solid docks, piers, quays, platforms
  const floorGrid = new Map();
  const actors = []; // Dynamic tracked actors (drivable vehicles, NPCs, player)
  const climbables = []; // Pier ladders, lookout tower stairs

  let querySerial = 0;

  function insertIntoGrid(grid, entry) {
    const minX = Math.floor(entry.minX / CELL);
    const maxX = Math.floor(entry.maxX / CELL);
    const minZ = Math.floor(entry.minZ / CELL);
    const maxZ = Math.floor(entry.maxZ / CELL);
    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const k = cellKey(ix, iz);
        let bucket = grid.get(k);
        if (!bucket) {
          bucket = [];
          grid.set(k, bucket);
        }
        bucket.push(entry);
      }
    }
  }

  /** Register a static world-space AABB solid collider (building, wall, rock, tree trunk, pillar). */
  function addStaticBox(minX, minY, minZ, maxX, maxY, maxZ, kind = 'building', walkableTop = false) {
    const entry = {
      minX,
      minY,
      minZ,
      maxX,
      maxY,
      maxZ,
      kind,
      walkableTop,
      seen: 0,
    };
    if (walkableTop) {
      floorDecks.push(entry);
      insertIntoGrid(floorGrid, entry);
    } else {
      staticBoxes.push(entry);
      insertIntoGrid(staticGrid, entry);
    }
    return entry;
  }

  /** Register a cylinder obstacle (tree trunk, column, light pole, boulder) via tight AABB + circle check. */
  function addStaticCylinder(cx, minY, cz, radius, height, kind = 'tree') {
    const entry = {
      minX: cx - radius,
      minY,
      minZ: cz - radius,
      maxX: cx + radius,
      maxY: minY + height,
      maxZ: cz + radius,
      cx,
      cz,
      radius,
      isCylinder: true,
      kind,
      seen: 0,
    };
    staticBoxes.push(entry);
    insertIntoGrid(staticGrid, entry);
    return entry;
  }

  /** Register a ladder or climbable trigger (pier ladders, lookout towers). */
  function addClimbable(x, yBottom, yTop, z, yaw, label = 'Climb') {
    climbables.push({ x, yBottom, yTop, z, yaw, label });
  }

  /**
   * Automatically register colliders from any 5 km district JSON / scene group.
   * Extracts tight world-space boxes for buildings, houses, warehouses, towers, domes, rocks, piers & trunks
   * without blocking legitimate roadways, overhead cables, or open plazas.
   */
  function registerDistrictGroup(group) {
    if (!group) return;
    group.updateMatrixWorld(true);
    const tmpBox = new THREE.Box3();
    const instMat = new THREE.Matrix4();
    const worldMat = new THREE.Matrix4();

    group.traverse((obj) => {
      if (!obj.isMesh) return;
      const name = (obj.name || '').toLowerCase();
      // Skip distant proxies, water, beams, cables, foliage crowns, NPCs, pads, signs
      if (
        name.includes('proxy') ||
        name.includes('water') ||
        name.includes('beam') ||
        name.includes('corona') ||
        name.includes('cable') ||
        name.includes('npc') ||
        name.includes('flamingo') ||
        name.includes('pad') ||
        name.includes('boat') ||
        name.includes('gondola') ||
        name.includes('rotor') ||
        name.includes('blade') ||
        name.includes('shadow') ||
        obj.material?.transparent
      ) {
        return;
      }

      const isPierOrQuay =
        name.includes('pier') ||
        name.includes('quay') ||
        name.includes('breakwater') ||
        name.includes('boardwalk') ||
        name.includes('bridge') ||
        name.includes('helipad') ||
        name.includes('piazza') ||
        name.includes('promenade') ||
        name.includes('deck');

      const isTree = name.includes('tree') || name.includes('palm') || name.includes('pine') || name.includes('olive') || name.includes('plant');
      const isRock = name.includes('rock') || name.includes('boulder') || name.includes('spoil');
      const isSolidStruct =
        name.includes('wall') ||
        name.includes('house') ||
        name.includes('building') ||
        name.includes('warehouse') ||
        name.includes('tower') ||
        name.includes('spire') ||
        name.includes('dome') ||
        name.includes('lodge') ||
        name.includes('riad') ||
        name.includes('stall') ||
        name.includes('workshop') ||
        name.includes('cottage') ||
        name.includes('hangar') ||
        name.includes('refinery') ||
        name.includes('mill') ||
        name.includes('villa') ||
        name.includes('substation') ||
        name.includes('silo') ||
        name.includes('tank') ||
        name.includes('crane') ||
        name.includes('aqueduct') ||
        name.includes('lighthouse') ||
        name.includes('pyramid') ||
        name.includes('heliostat') ||
        name.includes('solar') ||
        name.includes('dish') ||
        name.includes('battery') ||
        name.includes('lookout');

      if (!isPierOrQuay && !isTree && !isRock && !isSolidStruct) return;
      if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
      const baseBox = obj.geometry.boundingBox;
      if (!baseBox) return;

      if (obj.isInstancedMesh) {
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, instMat);
          worldMat.multiplyMatrices(obj.matrixWorld, instMat);
          tmpBox.copy(baseBox).applyMatrix4(worldMat);
          const sx = tmpBox.max.x - tmpBox.min.x;
          const sy = tmpBox.max.y - tmpBox.min.y;
          const sz = tmpBox.max.z - tmpBox.min.z;
          if (sx < 0.25 || sy < 0.4 || sz < 0.25) continue;
          // Ignore massive merged single-mesh batches spanning >120 m (those are district-wide static meshes, not individual buildings)
          if (!isPierOrQuay && Math.max(sx, sz) > 95) continue;
          if (isTree) {
            const cx = (tmpBox.min.x + tmpBox.max.x) * 0.5;
            const cz = (tmpBox.min.z + tmpBox.max.z) * 0.5;
            addStaticCylinder(cx, tmpBox.min.y, cz, Math.min(0.65, Math.min(sx, sz) * 0.18), Math.min(sy, 6), 'tree');
          } else {
            addStaticBox(
              tmpBox.min.x,
              tmpBox.min.y,
              tmpBox.min.z,
              tmpBox.max.x,
              tmpBox.max.y,
              tmpBox.max.z,
              isPierOrQuay ? 'deck' : isRock ? 'rock' : 'building',
              isPierOrQuay,
            );
          }
        }
      } else {
        tmpBox.copy(baseBox).applyMatrix4(obj.matrixWorld);
        const sx = tmpBox.max.x - tmpBox.min.x;
        const sy = tmpBox.max.y - tmpBox.min.y;
        const sz = tmpBox.max.z - tmpBox.min.z;
        if (sx < 0.3 || sy < 0.4 || sz < 0.3) return;
        if (!isPierOrQuay && Math.max(sx, sz) > 95) return;
        addStaticBox(
          tmpBox.min.x,
          tmpBox.min.y,
          tmpBox.min.z,
          tmpBox.max.x,
          tmpBox.max.y,
          tmpBox.max.z,
          isPierOrQuay ? 'deck' : isRock ? 'rock' : 'building',
          isPierOrQuay,
        );
      }
    });
  }

  /**
   * Register exact individual building footprints from district JSON definitions
   * (used for districts whose walls are merged into 1 batched draw call for 60 fps).
   */
  function registerDistrictFootprints(footprints) {
    if (!Array.isArray(footprints)) return;
    for (const f of footprints) {
      const w = map5kmToWorld(f.E, f.N);
      const baseY = f.y ?? getTerrainHeight5km(w.x, w.z);
      const hw = (f.w || 6) * 0.5;
      const hd = (f.d || 6) * 0.5;
      const h = f.h || 6;
      if (f.radius) {
        addStaticCylinder(w.x, baseY - 1, w.z, f.radius, h + 1, f.kind || 'building');
      } else {
        // Account for footprint yaw conservatively
        const c = Math.abs(Math.cos(f.rot || 0));
        const s = Math.abs(Math.sin(f.rot || 0));
        const ex = hw * c + hd * s;
        const ez = hw * s + hd * c;
        addStaticBox(w.x - ex, baseY - 1.5, w.z - ez, w.x + ex, baseY + h, w.z + ez, f.kind || 'building', !!f.walkableTop);
      }
    }
  }

  /** Track a dynamic actor (vehicle, NPC, player) for mutual collision avoidance. */
  function track(root, halfW, halfL, height = 2.2, kind = 'actor') {
    const entry = { root, halfW, halfL, height, kind };
    actors.push(entry);
    return () => {
      const i = actors.indexOf(entry);
      if (i >= 0) actors.splice(i, 1);
    };
  }

  /**
   * Canonical exact surface elevation at (x, z) agreeing with rendered terrain, roads, bridges, and piers.
   */
  function ground(x, z, refY = 999, stepMax = 1.6, outNormal = null) {
    const terrainY = getTerrainHeight5km(x, z);
    const { E, N } = worldToMap5km(x, z);
    const roadY = sample5kmRoadDeckHeight(E, N);
    let bestY = roadY !== null ? Math.max(terrainY, roadY) : terrainY;

    // Check walkable piers / decks / platforms
    const ix = Math.floor(x / CELL);
    const iz = Math.floor(z / CELL);
    const list = floorGrid.get(cellKey(ix, iz));
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
          const floor = d.sampleY ? d.sampleY(x,z) : d.maxY;
          if (floor <= refY + stepMax && floor > bestY) bestY = floor;
        }
      }
    }

    if (outNormal) {
      const e = 0.35;
      const hx = ground(x - e, z, refY, stepMax) - ground(x + e, z, refY, stepMax);
      const hz = ground(x, z - e, refY, stepMax) - ground(x, z + e, refY, stepMax);
      outNormal.set(hx, 2 * e, hz).normalize();
    }
    return bestY;
  }

  /** True water depth (> 0 means submerged in ocean, river, or Oasis canal; <= 0 means dry). */
  function waterDepth(x, z) {
    const rawY = getRawTerrainHeight5km(x, z);
    const surfY = ground(x, z, 20, 4);
    // Above a bridge or pier deck -> dry!
    if (surfY > 0.35 && rawY < 0.05) return 0;
    // Ocean / Harbor bay
    if (rawY < 0) return -rawY;
    const { E, N } = worldToMap5km(x, z);
    // Oasis circular canal (radius 155..190 m around 2800, 1700)
    const od = Math.hypot(E - OASIS_CENTER_E, N - OASIS_CENTER_N);
    if (od >= 156 && od <= 188 && surfY < 16.5) {
      return Math.max(0, 15.2 - rawY);
    }
    // Mountain river shallow ford / deep channel
    if (E > 2100 && E < 3700 && N > 500) {
      const riv = distToPolyline2D(E, N, RIVER_PTS);
      if (riv.dist < RIVER_HALF_W * 0.92 && surfY < rawY + 0.6) {
        return Math.max(0.35, (1 - riv.dist / RIVER_HALF_W) * 1.15);
      }
    }
    return 0;
  }

  /** True if point (x, y, z) is in deep water (for walking/driving water checks). */
  function wet(x, z, y) {
    if (y < -0.08) return true;
    const wd = waterDepth(x, z);
    return wd > 0.45 && y < getRawTerrainHeight5km(x, z) + 0.5;
  }

  /** Classify physical ground material at (x, z) for traction, footsteps & particles. */
  function surface(x, z) {
    const wd = waterDepth(x, z);
    if (wd > 0.15) return 'water';
    const { E, N } = worldToMap5km(x, z);
    const roadY = sample5kmRoadDeckHeight(E, N);
    if (roadY !== null) return sample5kmRoadSurface(E, N);
    const s = sampleTerrain5km(x, z);
    if (s.biome === 'sea' || s.y < 0.05) return ground(x,z) > .35 ? 'paving' : 'water';
    if (s.biome === 'beach' || s.biome === 'salt_flats' || s.biome === 'solar_basin' || s.biome === 'wind_mesa') return 'sand';
    if (s.biome === 'quarry') return s.y < 23 ? 'mud' : 'gravel';
    if (s.biome === 'downtown' || s.biome === 'old_town' || s.biome === 'harbor' || s.biome === 'oasis') return 'paving';
    if (s.biome === 'mountain' || s.biome === 'canyon') return 'rock';
    if (s.biome === 'olive_valleys' || s.biome === 'coastal_hills') return 'grass';
    return 'gravel';
  }

  // Separating-axis test for a rotating chassis or hull. Resolve against
  // the short and long axes of both vehicles, including their corners.
  function resolveHull(x, y, z, yaw, w, l, ignore) {
    const c = Math.cos(yaw), s = Math.sin(yaw), reach = w + l;
    let nx = 0, nz = 0, kind = null, overlap, ax, az, dx, dz, bc, bs, bw, bl;
    function axis(u, v) {
      const d = dx*u + dz*v;
      const depth = w*Math.abs(c*u-s*v) + l*Math.abs(s*u+c*v)
        + bw*Math.abs(bc*u-bs*v) + bl*Math.abs(bs*u+bc*v) - Math.abs(d);
      if (depth <= 0) return false;
      if (depth < overlap) {
        overlap = depth;
        ax = d < 0 ? -u : u;
        az = d < 0 ? -v : v;
      }
      return true;
    }
    function box(cx, cz, width, length, angle, tag) {
      dx = x-cx; dz = z-cz;
      if (Math.max(Math.abs(dx),Math.abs(dz)) > reach+width+length) return;
      bc = Math.cos(angle); bs = Math.sin(angle); bw = width; bl = length;
      overlap = Infinity;
      if (!axis(c,-s) || !axis(s,c) || !axis(bc,-bs) || !axis(bs,bc)) return;
      nx=ax; nz=az; kind=tag;
      x+=nx*overlap; z+=nz*overlap;
    }
    querySerial++;
    const xmax=Math.floor((x+reach)/CELL), zmax=Math.floor((z+reach)/CELL);
    for (let i=Math.floor((x-reach)/CELL); i<=xmax; i++) {
      for (let j=Math.floor((z-reach)/CELL); j<=zmax; j++) {
        const list=staticGrid.get(cellKey(i,j));
        if (!list) continue;
        for (const b of list) {
          if (b.seen===querySerial || y+1.85<b.minY || y+.35>b.maxY) continue;
          b.seen=querySerial;
          if (!b.isCylinder) {
            box((b.minX+b.maxX)/2,(b.minZ+b.maxZ)/2,(b.maxX-b.minX)/2,(b.maxZ-b.minZ)/2,0,b.kind);
            continue;
          }
          const u=(b.cx-x)*c-(b.cz-z)*s, v=(b.cx-x)*s+(b.cz-z)*c;
          const a=THREE.MathUtils.clamp(u,-w,w)-u, f=THREE.MathUtils.clamp(v,-l,l)-v;
          const d=Math.hypot(a,f);
          if (d>=b.radius) continue;
          if (!d) { box(b.cx,b.cz,b.radius,b.radius,yaw,b.kind); continue; }
          nx=(a*c+f*s)/d; nz=(f*c-a*s)/d; kind=b.kind;
          x+=nx*(b.radius-d); z+=nz*(b.radius-d);
        }
      }
    }
    for (const a of actors) {
      if (!a.root || a.root===ignore || (a.kind==='npc' && !a.root.visible)) continue;
      const p=a.root.position;
      if (Math.abs(p.y-y)<a.height) box(p.x,p.z,a.halfW,a.halfL,a.root.rotation.y,a.kind);
    }
    for (const a of getTrafficVehicles()) {
      if (Math.abs(a.y-y)<2.6) box(a.x,a.z,a.halfW,a.halfL,a.yaw+Math.PI/2,'traffic');
    }
    return {x,z,nx,nz,kind,hit:kind!==null};
  }

  /**
   * Resolve circle collision at (x, y, z) with radius `r` against static buildings/trees/rocks
   * AND dynamic vehicles/traffic. Returns `{ x, z, hit, nx, nz, kind }`.
   */
  function resolveCircle(x, y, z, r, ignore = null, includeTraffic = true) {
    let rx = x;
    let rz = z;
    let hit = false;
    let hitNx = 0;
    let hitNz = 0;
    let hitKind = null;

    querySerial++;
    const minX = Math.floor((rx - r - 2) / CELL);
    const maxX = Math.floor((rx + r + 2) / CELL);
    const minZ = Math.floor((rz - r - 2) / CELL);
    const maxZ = Math.floor((rz + r + 2) / CELL);

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const list = staticGrid.get(cellKey(ix, iz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (b.seen === querySerial) continue;
          b.seen = querySerial;
          // Vertical overlap check (allow walking over roofs or under skybridges/overpasses!)
          if (y + 1.85 < b.minY || y + 0.35 > b.maxY) continue;

          if (b.isCylinder) {
            const dx = rx - b.cx;
            const dz = rz - b.cz;
            const minD = b.radius + r;
            const d2 = dx * dx + dz * dz;
            if (d2 < minD * minD) {
              const d = Math.sqrt(d2) || 0.001;
              const push = minD - d;
              const nx = dx / d;
              const nz = dz / d;
              rx += nx * push;
              rz += nz * push;
              hit = true;
              hitNx = nx;
              hitNz = nz;
              hitKind = b.kind;
            }
          } else {
            const closestX = Math.max(b.minX, Math.min(rx, b.maxX));
            const closestZ = Math.max(b.minZ, Math.min(rz, b.maxZ));
            const dx = rx - closestX;
            const dz = rz - closestZ;
            const d2 = dx * dx + dz * dz;
            if (d2 < r * r) {
              if (d2 > 1e-8) {
                const d = Math.sqrt(d2);
                const push = r - d;
                const nx = dx / d;
                const nz = dz / d;
                rx += nx * push;
                rz += nz * push;
                hit = true;
                hitNx = nx;
                hitNz = nz;
                hitKind = b.kind;
              } else {
                // Inside box — push out along shallowest axis
                const dl = rx - b.minX;
                const dr = b.maxX - rx;
                const dt = rz - b.minZ;
                const db = b.maxZ - rz;
                const m = Math.min(dl, dr, dt, db);
                if (m === dl) { rx = b.minX - r; hitNx = -1; hitNz = 0; }
                else if (m === dr) { rx = b.maxX + r; hitNx = 1; hitNz = 0; }
                else if (m === dt) { rz = b.minZ - r; hitNx = 0; hitNz = -1; }
                else { rz = b.maxZ + r; hitNx = 0; hitNz = 1; }
                hit = true;
                hitKind = b.kind;
              }
            }
          }
        }
      }
    }

    // Dynamic tracked actors (parked/driven vehicles & NPCs)
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (!a.root || a.root === ignore || !a.root.visible) continue;
      const p = a.root.position;
      if (y + 1.8 < p.y || y > p.y + a.height) continue;
      const ar = Math.max(a.halfW, a.halfL * 0.72);
      const dx = rx - p.x;
      const dz = rz - p.z;
      const minD = ar + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-8) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
        hit = true;
        hitNx = dx / d;
        hitNz = dz / d;
        hitKind = a.kind;
      }
    }

    // AI road traffic avoidance / collision
    if (includeTraffic) {
      const trafficList = getTrafficVehicles();
      for (let i = 0; i < trafficList.length; i++) {
        const tv = trafficList[i];
        if (Math.abs(y - tv.y) > 2.6) continue;
        const dx = rx - tv.x;
        const dz = rz - tv.z;
        const tr = tv.halfW + 0.35 + r;
        const d2 = dx * dx + dz * dz;
        if (d2 < tr * tr && d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = tr - d;
          rx += (dx / d) * push;
          rz += (dz / d) * push;
          hit = true;
          hitNx = dx / d;
          hitNz = dz / d;
          hitKind = 'traffic';
        }
      }
    }

    return { x: rx, z: rz, hit, nx: hitNx, nz: hitNz, kind: hitKind };
  }

  /**
   * Raycast camera obstruction between `from` (target on player/vehicle) and `to` (desired camera pos).
   * Returns safe fraction t in [0.22..1.0] so the camera NEVER clips inside buildings or underground.
   */
  function cameraClearance(from, to) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.01) return 1;

    let bestT = 1.0;

    // 1. Check static boxes along the camera boom
    querySerial++;
    const minX = Math.floor((Math.min(from.x, to.x) - 1) / CELL);
    const maxX = Math.floor((Math.max(from.x, to.x) + 1) / CELL);
    const minZ = Math.floor((Math.min(from.z, to.z) - 1) / CELL);
    const maxZ = Math.floor((Math.max(from.z, to.z) + 1) / CELL);
    const invX = Math.abs(dx) > 1e-7 ? 1 / dx : 1e9;
    const invY = Math.abs(dy) > 1e-7 ? 1 / dy : 1e9;
    const invZ = Math.abs(dz) > 1e-7 ? 1 / dz : 1e9;

    for (let ix = minX; ix <= maxX; ix++) {
      for (let iz = minZ; iz <= maxZ; iz++) {
        const list = staticGrid.get(cellKey(ix, iz));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (b.seen === querySerial || b.kind === 'tree') continue;
          b.seen = querySerial;
          const t1 = (b.minX - from.x) * invX;
          const t2 = (b.maxX - from.x) * invX;
          const t3 = (b.minY - from.y) * invY;
          const t4 = (b.maxY - from.y) * invY;
          const t5 = (b.minZ - from.z) * invZ;
          const t6 = (b.maxZ - from.z) * invZ;
          const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
          const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));
          if (tmax >= 0 && tmin <= tmax && tmin > 0.08 && tmin < bestT) {
            bestT = Math.max(0.24, tmin - 0.35 / dist);
          }
        }
      }
    }

    return bestT;
  }

  /** Validate whether (x, z) is a dry, unobstructed position for spawning/teleporting/disembarking. */
  function safe(x, z, refY = 120, ignore = null, radius = 0.55) {
    const lim = HALF_5KM - 25;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return null;
    const y = ground(x, z, refY, 4);
    if (y < 0.35 || wet(x, z, y)) return null;
    const res = resolveCircle(x, y, z, radius, ignore, false);
    if (res.hit && Math.hypot(res.x - x, res.z - z) > radius * 0.65) return null;
    return { x: res.x, y: ground(res.x, res.z, y + 1, 2), z: res.z };
  }

  /** Find nearest valid dry spawn position around (x, z) (used for safe disembark & car summon). */
  function findSafeLandNear(x, z, maxRadius = 28, ignore = null, accepts = null) {
    const direct = safe(x, z, 200, ignore, 0.9);
    if (direct && (!accepts || accepts(direct))) return direct;
    for (let rad = 3; rad <= maxRadius; rad += 3) {
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        const hit = safe(x + Math.cos(ang) * rad, z + Math.sin(ang) * rad, 200, ignore, 0.9);
        if (hit && (!accepts || accepts(hit))) return hit;
      }
    }
    return null;
  }

  /** Find nearest valid open-water spawn position around (x, z) for boats (depth >= 0.75 m). */
  function findSafeWaterNear(x, z, maxRadius = 80, accepts = null) {
    const lim = HALF_5KM - 30;
    const check = (wx, wz) => {
      if (Math.abs(wx) > lim || Math.abs(wz) > lim) return null;
      const raw = getRawTerrainHeight5km(wx, wz);
      const surf = ground(wx, wz, 20, 4);
      if (raw <= -0.75 && surf < 0.3) {
        const spot = { x: wx, y: 0, z: wz };
        if (!accepts || accepts(spot)) return spot;
      }
      return null;
    };
    const direct = check(x, z);
    if (direct) return direct;
    for (let rad = 6; rad <= maxRadius; rad += 6) {
      for (let a = 0; a < 16; a++) {
        const ang = (a / 16) * Math.PI * 2;
        const hit = check(x + Math.cos(ang) * rad, z + Math.sin(ang) * rad);
        if (hit) return hit;
      }
    }
    return null;
  }

  return {
    addStaticBox,
    addStaticCylinder,
    addClimbable,
    registerDistrictGroup,
    registerDistrictFootprints,
    track,
    ground,
    waterDepth,
    wet,
    surface,
    resolveCircle,
    resolveHull,
    cameraClearance,
    safe,
    findSafeLandNear,
    findSafeWaterNear,
    climbables,
    stats: () => ({
      staticColliders: staticBoxes.length,
      floorDecks: floorDecks.length,
      gridCells: staticGrid.size,
      trackedActors: actors.length,
      climbables: climbables.length,
    }),
  };
}
