// 250 m Chunk Manager for Aurelia (20 x 20 = 400 chunks at 5 km; 16 chunks in legacy 1 km).
// Manages Active (<= 500 m), Visible (<= 1500 m), and Unloaded (> 1500 m) rings with
// hysteresis, dynamic per-chunk collider register/unregister, frame-budgeted streaming,
// and lifecycle hooks for NPCs, traffic, ambience, and district packs.

import * as T from 'three';
import { CHUNK_SIZE, WORLD_CONFIG, legacyToMap5km, map5kmToChunk } from './worldData.js';

const DEFAULT_ACTIVE_RADIUS = WORLD_CONFIG.streaming.activeRadiusM ?? 500;
const DEFAULT_VISIBLE_RADIUS = WORLD_CONFIG.streaming.visibleRadiusM ?? 1500;
const HYSTERESIS_ACTIVE = 45;
const HYSTERESIS_VISIBLE = 90;
const CHUNK_HALF = CHUNK_SIZE * 0.5;
const CHUNK_RADIUS = Math.hypot(CHUNK_HALF, CHUNK_HALF, 90);

export function createChunkManager({
  physics = null,
  activeRadius = DEFAULT_ACTIVE_RADIUS,
  visibleRadius = DEFAULT_VISIBLE_RADIUS,
  frameBudgetMs = 3.5,
} = {}) {
  const chunks = new Map();
  const pools = new Map();
  const listeners = new Set();

  function emit(event) {
    for (const fn of listeners) fn(event);
  }

  /** Register a 250 m chunk record and its grouped placements. */
  function registerChunk({ key, cx, cy, worldCenterX, worldCenterZ, worldCenterY = 24, placementsByFile }) {
    const sphere = new T.Sphere(new T.Vector3(worldCenterX, worldCenterY, worldCenterZ), CHUNK_RADIUS);
    const mapByFile = placementsByFile instanceof Map ? placementsByFile : new Map(Object.entries(placementsByFile || {}));
    let instanceCount = 0;
    for (const list of mapByFile.values()) instanceCount += list.length;
    const record = {
      key,
      cx,
      cy,
      worldCenterX,
      worldCenterZ,
      sphere,
      placementsByFile: mapByFile,
      instanceCount,
      ring: 'unloaded',
      collidersRegistered: false,
      mountedFiles: new Set(),
    };
    chunks.set(key, record);
    return record;
  }

  /**
   * Partition a legacy 1 km placements Map<file, Placement[]> into its 16 250 m chunks
   * (5 km chunk keys 16_0..19_3, world-space centers in legacy [-500..500] frame).
   */
  function partitionLegacy1km(instancesByFile, skipFileFn = null) {
    const buckets = new Map();
    for (let cx = 16; cx <= 19; cx++) {
      for (let cy = 0; cy <= 3; cy++) {
        const key = `${cx}_${cy}`;
        const localCx = cx - 16;
        const localCy = cy;
        const centerMx = (localCx + 0.5) * CHUNK_SIZE;
        const centerMy = (localCy + 0.5) * CHUNK_SIZE;
        buckets.set(key, {
          key,
          cx,
          cy,
          worldCenterX: centerMx - 500,
          worldCenterZ: 500 - centerMy,
          placementsByFile: new Map(),
        });
      }
    }
    for (const [file, list] of instancesByFile) {
      if (skipFileFn && skipFileFn(file)) continue;
      for (const p of list) {
        const { E, N } = legacyToMap5km(p.mx, p.my);
        const { key } = map5kmToChunk(E, N);
        const b = buckets.get(key);
        if (!b) continue;
        let arr = b.placementsByFile.get(file);
        if (!arr) {
          arr = [];
          b.placementsByFile.set(file, arr);
        }
        arr.push(p);
      }
    }
    for (const b of buckets.values()) registerChunk(b);
    return buckets.size;
  }

  /** Attach an asset pool (created via createChunkedAssetPool) and immediately mount it into already-visible/active chunks. */
  function registerAssetPool(file, pool) {
    pools.set(file, pool);
    for (const chunk of chunks.values()) {
      if (chunk.ring === 'unloaded') continue;
      const list = chunk.placementsByFile.get(file);
      if (!list?.length) continue;
      pool.setChunk(chunk.key, list, chunk.ring, chunk.sphere);
      chunk.mountedFiles.add(file);
      if (chunk.ring === 'active' && physics) {
        const col = pool.getColliderData(chunk.key);
        if (col) {
          physics.register(col.id, col.transforms, col.draws, chunk.key);
          chunk.collidersRegistered = true;
        }
      }
    }
  }

  function mountChunkMeshes(chunk, targetRing) {
    for (const [file, list] of chunk.placementsByFile) {
      const pool = pools.get(file);
      if (!pool || !list.length) continue;
      if (!chunk.mountedFiles.has(file)) {
        pool.setChunk(chunk.key, list, targetRing, chunk.sphere);
        chunk.mountedFiles.add(file);
      } else {
        pool.setChunkRing(chunk.key, targetRing);
      }
    }
  }

  function unmountChunkMeshes(chunk) {
    for (const file of chunk.mountedFiles) {
      pools.get(file)?.removeChunk(chunk.key);
    }
    chunk.mountedFiles.clear();
  }

  function registerChunkColliders(chunk) {
    if (!physics || chunk.collidersRegistered) return;
    let added = false;
    for (const file of chunk.mountedFiles) {
      const col = pools.get(file)?.getColliderData(chunk.key);
      if (!col) continue;
      physics.register(col.id, col.transforms, col.draws, chunk.key);
      added = true;
    }
    if (added) chunk.collidersRegistered = true;
  }

  function unregisterChunkColliders(chunk) {
    if (!physics || !chunk.collidersRegistered) return;
    physics.unregisterChunk(chunk.key);
    chunk.collidersRegistered = false;
  }

  function applyTransition(chunk, nextRing) {
    const prev = chunk.ring;
    if (prev === nextRing) return;
    chunk.ring = nextRing;

    if (prev === 'unloaded' && (nextRing === 'visible' || nextRing === 'active')) {
      mountChunkMeshes(chunk, nextRing);
      emit({ type: 'enterVisible', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
      if (nextRing === 'active') {
        registerChunkColliders(chunk);
        emit({ type: 'enterActive', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
      }
    } else if (prev === 'visible' && nextRing === 'active') {
      mountChunkMeshes(chunk, 'active');
      registerChunkColliders(chunk);
      emit({ type: 'enterActive', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
    } else if (prev === 'active' && nextRing === 'visible') {
      unregisterChunkColliders(chunk);
      mountChunkMeshes(chunk, 'visible');
      emit({ type: 'leaveActive', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
    } else if (prev === 'active' && nextRing === 'unloaded') {
      unregisterChunkColliders(chunk);
      emit({ type: 'leaveActive', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
      unmountChunkMeshes(chunk);
      emit({ type: 'leaveVisible', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
    } else if (prev === 'visible' && nextRing === 'unloaded') {
      unmountChunkMeshes(chunk);
      emit({ type: 'leaveVisible', key: chunk.key, cx: chunk.cx, cy: chunk.cy, chunk });
    }
  }

  function desiredRing(chunk, distToCenter, cameraY) {
    // Distance from focus point to chunk's 250 m edge (0 if inside chunk)
    const edgeDist = Math.max(0, distToCenter - CHUNK_HALF);
    const activeCut = chunk.ring === 'active' ? activeRadius + HYSTERESIS_ACTIVE : activeRadius;
    const visRadius = Math.max(visibleRadius, cameraY > 120 ? visibleRadius * 1.4 : visibleRadius);
    const visCut = chunk.ring === 'unloaded' ? visRadius : visRadius + HYSTERESIS_VISIBLE;
    if (edgeDist <= activeCut) return 'active';
    if (edgeDist <= visCut) return 'visible';
    return 'unloaded';
  }

  let lastPending = 0;
  function update(focusX, focusZ, { cameraY = 0, sync = false } = {}) {
    const ops = [];
    for (const chunk of chunks.values()) {
      const dist = Math.hypot(chunk.worldCenterX - focusX, chunk.worldCenterZ - focusZ);
      const next = desiredRing(chunk, dist, cameraY);
      if (next !== chunk.ring) {
        ops.push({ chunk, next, dist });
      }
    }
    if (!ops.length) {
      lastPending = 0;
      return 0;
    }
    // Nearest chunks activate first; unload ops run cleanly after nearby activations.
    ops.sort((a, b) => {
      const aAct = a.next === 'active' ? 0 : a.next === 'visible' ? 1 : 2;
      const bAct = b.next === 'active' ? 0 : b.next === 'visible' ? 1 : 2;
      return aAct - bAct || a.dist - b.dist;
    });

    const start = performance.now();
    let processed = 0;
    for (const op of ops) {
      applyTransition(op.chunk, op.next);
      processed++;
      if (!sync && performance.now() - start >= frameBudgetMs) break;
    }
    lastPending = ops.length - processed;
    return processed;
  }

  /** Synchronously activate all chunks around (worldX, worldZ) before teleport/spawn probes. */
  function syncAround(worldX, worldZ, cameraY = 0) {
    return update(worldX, worldZ, { cameraY, sync: true });
  }

  function isChunkActive(worldX, worldZ) {
    for (const chunk of chunks.values()) {
      if (
        Math.abs(worldX - chunk.worldCenterX) <= CHUNK_HALF + 1e-6 &&
        Math.abs(worldZ - chunk.worldCenterZ) <= CHUNK_HALF + 1e-6
      ) {
        return chunk.ring === 'active';
      }
    }
    return false;
  }

  function onChunkEvent(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function stats() {
    let activeChunks = 0,
      visibleChunks = 0,
      unloadedChunks = 0,
      mountedInstances = 0;
    for (const c of chunks.values()) {
      if (c.ring === 'active') activeChunks++;
      else if (c.ring === 'visible') visibleChunks++;
      else unloadedChunks++;
      if (c.ring !== 'unloaded') mountedInstances += c.instanceCount;
    }
    return {
      totalChunks: chunks.size,
      activeChunks,
      visibleChunks,
      unloadedChunks,
      mountedInstances,
      pendingOps: lastPending,
      colliderStats: physics?.stats?.() ?? null,
    };
  }

  return {
    registerChunk,
    partitionLegacy1km,
    registerAssetPool,
    update,
    syncAround,
    isChunkActive,
    onChunkEvent,
    stats,
    get chunks() {
      return chunks;
    },
  };
}
