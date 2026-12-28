import assert from 'node:assert/strict';
import * as T from 'three';
import { createCollisionWorld } from '../src/collision.js';
import { createChunkManager } from '../src/chunks.js';
import { createChunkedAssetPool, updateVisibility } from '../src/lod.js';
import { generatePlanned1kmWorld } from '../src/worldDesigner.js';
import { CHUNK_SIZE, CHUNKS_PER_AXIS } from '../src/worldData.js';

// 1. Dynamic collision register / unregister (zero leaks, exact raycast toggling)
const physics = createCollisionWorld({ group: new T.Group(), turbineRotors: [] }, new T.Group());
const boxGeo = new T.BoxGeometry(6, 4, 6);
const boxMat = new T.MeshStandardMaterial();
const boxMesh = new T.Mesh(boxGeo, boxMat);
const placeAt = new T.Matrix4().makeTranslation(20, 2, -10);

assert.equal(physics.stats().activeChunks, 0);
assert.equal(physics.distance(new T.Vector3(20, 2, 0), new T.Vector3(0, 0, -1), 30), 30);

physics.register('H01', [placeAt], [{ mesh: boxMesh, matrices: [placeAt] }], 'chunk_a');
assert.equal(physics.hasChunk('chunk_a'), true);
assert.equal(physics.stats().activeChunks, 1);
assert.ok(physics.stats().gridCells > 0);
const hitDist = physics.distance(new T.Vector3(20, 2, 0), new T.Vector3(0, 0, -1), 30);
assert.ok(Math.abs(hitDist - 7) < 0.05, `Expected wall hit at 7m, got ${hitDist}`);

const removed = physics.unregisterChunk('chunk_a');
assert.equal(removed, 1);
assert.equal(physics.hasChunk('chunk_a'), false);
assert.equal(physics.stats().activeChunks, 0);
assert.equal(physics.stats().gridCells, 0, 'Unregistering chunk must reclaim empty grid cells');
assert.equal(physics.distance(new T.Vector3(20, 2, 0), new T.Vector3(0, 0, -1), 30), 30);

// 2. Legacy 1 km world partitions cleanly into 16 250 m chunks with lifecycle & collider sync
const design = generatePlanned1kmWorld();
const cmLegacy = createChunkManager({ physics });
const chunkCount = cmLegacy.partitionLegacy1km(design.instancesByFile);
assert.equal(chunkCount, 16, 'Legacy 1 km world must partition into exactly 16 chunks');

const events = [];
cmLegacy.onChunkEvent((e) => events.push(e));

// Create a single shared chunked asset pool (shared GPU draw calls across all 16 chunks)
const parent = new T.Group();
const source = new T.Group();
source.add(new T.Mesh(new T.BoxGeometry(4, 4, 4), new T.MeshStandardMaterial()));
const inspectable = [];
const firstFile = [...design.instancesByFile.keys()].find((f) => f.includes('/H01_'));
assert.ok(firstFile);
const pool = createChunkedAssetPool(firstFile, { scene: source }, 32, parent, { dimensions_m: [6] }, inspectable);
cmLegacy.registerAssetPool(firstFile, pool);

// Sync at SW corner (-450, 450): only nearby chunks active, distant NE corner stays visible (not active)
cmLegacy.syncAround(-450, 450);
const stSW = cmLegacy.stats();
assert.equal(stSW.totalChunks, 16);
assert.ok(stSW.activeChunks >= 4 && stSW.activeChunks < 16, `Expected bounded active ring at SW corner, got ${stSW.activeChunks}`);
assert.equal(stSW.activeChunks + stSW.visibleChunks, 16);
assert.equal(cmLegacy.isChunkActive(-450, 450), true);
assert.equal(cmLegacy.isChunkActive(450, -450), false, 'Opposite 1km corner (>1100m away) must not be active');

// Move to opposite NE corner (450, -450): old chunks leave active (colliders unregistered), NE chunks activate
cmLegacy.syncAround(450, -450);
assert.equal(cmLegacy.isChunkActive(450, -450), true);
assert.equal(cmLegacy.isChunkActive(-450, 450), false);
assert.ok(events.some((e) => e.type === 'enterActive'), 'enterActive hook must fire');
assert.ok(events.some((e) => e.type === 'leaveActive'), 'leaveActive hook must fire');

// Shared pool draw count stays constant regardless of how many chunks are mounted
assert.ok(pool.drawCount <= 3, `Expected <=3 draw buckets (near/far/horizon) across all chunks, got ${pool.drawCount}`);
const cam = new T.PerspectiveCamera(55, 1, 0.1, 2000);
cam.position.set(0, 20, 320);
cam.lookAt(0, 0, 250);
updateVisibility(cam, [(c, f) => pool.update(c, f)]);

// 3. Full 5 km x 5 km (20 x 20 = 400 chunks) streaming & hysteresis stress test
const cm5km = createChunkManager({ activeRadius: 500, visibleRadius: 1500, frameBudgetMs: 100 });
for (let cx = 0; cx < CHUNKS_PER_AXIS; cx++) {
  for (let cy = 0; cy < CHUNKS_PER_AXIS; cy++) {
    const E = (cx + 0.5) * CHUNK_SIZE;
    const N = (cy + 0.5) * CHUNK_SIZE;
    cm5km.registerChunk({
      key: `${cx}_${cy}`,
      cx,
      cy,
      worldCenterX: E - 2500,
      worldCenterZ: 2500 - N,
      placementsByFile: new Map(),
    });
  }
}
assert.equal(cm5km.stats().totalChunks, 400);

// Center of 5 km map (0, 0)
cm5km.syncAround(0, 0);
const centerStats = cm5km.stats();
assert.ok(
  centerStats.activeChunks >= 12 && centerStats.activeChunks <= 32,
  `5km active ring should stay strictly bounded (12..32 chunks), got ${centerStats.activeChunks}`,
);
assert.ok(
  centerStats.visibleChunks >= 90 && centerStats.visibleChunks <= 180,
  `5km visible ring should stay bounded, got ${centerStats.visibleChunks}`,
);
assert.ok(centerStats.unloadedChunks >= 200, `5km unloaded chunks should be >200, got ${centerStats.unloadedChunks}`);

// Hysteresis check: oscillating 20 m back and forth across a boundary must produce ZERO churn
cm5km.syncAround(20, 0);
let churn = 0;
cm5km.onChunkEvent(() => churn++);
for (let i = 0; i < 4; i++) {
  cm5km.syncAround(0, 0);
  cm5km.syncAround(20, 0);
}
assert.equal(churn, 0, `Hysteresis should prevent boundary churn on 20m oscillation (got ${churn} events)`);

// Sweep all the way to SE legacy corner (2000, 2000) -> old center chunks unload cleanly
cm5km.syncAround(2000, 2000);
assert.equal(cm5km.isChunkActive(2000, 2000), true);
assert.equal(cm5km.isChunkActive(0, 0), false);
assert.ok(cm5km.stats().activeChunks <= 16, 'Corner active ring must stay bounded');

console.log(
  `Chunk manager passed: dynamic colliders, 16 legacy chunks, 400-chunk 5km rings (center active=${centerStats.activeChunks}, visible=${centerStats.visibleChunks}, unloaded=${centerStats.unloadedChunks}) and hysteresis.`,
);
