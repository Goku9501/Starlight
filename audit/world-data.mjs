import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  WORLD_CONFIG,
  ROADS_DATA,
  RIVERS_DATA,
  TRAM_DATA,
  FERRIES_DATA,
  BRIDGES_DATA,
  ZONES_DATA,
  TERRAIN_DATA,
  LEGACY_BOUNDS,
  legacyToMap5km,
  map5kmToLegacy,
  inLegacyBlock5km,
  map5kmToWorld,
  worldToMap5km,
  map5kmToChunk,
  checkFerryClearance,
} from '../src/worldData.js';
import { ROAD_NETWORK, RIVER } from '../src/routes.js';
import { SALT_PANS } from '../src/terrain.js';
import { landings } from '../src/littoral.js';
import { SECTOR_PRESETS, generatePlanned1kmWorld } from '../src/worldDesigner.js';
import { DRIVABLE_SPAWNS } from '../src/vehicles.js';

// 1. Coordinate transform round-trips & legacy staging placement (4-5 km E, 0-1 km N)
for (const [mx, my] of [
  [0, 0],
  [472, 186],
  [500, 500],
  [999.9, 999.9],
]) {
  const m5 = legacyToMap5km(mx, my);
  assert.ok(inLegacyBlock5km(m5.E, m5.N), `Legacy (${mx},${my}) must land inside 4-5km E, 0-1km N`);
  const back = map5kmToLegacy(m5.E, m5.N);
  assert.ok(Math.abs(back.mx - mx) < 1e-9 && Math.abs(back.my - my) < 1e-9);
  const w = map5kmToWorld(m5.E, m5.N);
  const back5 = worldToMap5km(w.x, w.z);
  assert.ok(Math.abs(back5.E - m5.E) < 1e-9 && Math.abs(back5.N - m5.N) < 1e-9);
  const ch = map5kmToChunk(m5.E, m5.N);
  assert.ok(ch.cx >= 16 && ch.cx <= 19 && ch.cy >= 0 && ch.cy <= 3, `Legacy chunk ${ch.key} out of [16..19, 0..3]`);
}
// Downtown (2.7, 2.5 km) must NOT overlap the legacy block
assert.equal(inLegacyBlock5km(2700, 2500), false, 'Legacy block must not sit over Downtown');
assert.equal(inLegacyBlock5km(2300, 800), false, 'Legacy block must not sit over Harbor');

// 2. Ferry routes must have zero intersection and >= 250 m clearance from legacy block
const clearance = checkFerryClearance(FERRIES_DATA.planned5km.routes, LEGACY_BOUNDS);
assert.ok(
  clearance.minClearanceM >= FERRIES_DATA.planned5km.minLegacyClearanceM,
  `Ferry clearance ${clearance.minClearanceM}m < ${FERRIES_DATA.planned5km.minLegacyClearanceM}m`,
);

// 3. All 12 districts exist with exact anchors from the layout spec
const expectedAnchors = [
  [2.3, 0.8],
  [2.9, 1.2],
  [2.8, 1.7],
  [2.7, 2.5],
  [1.9, 1.7],
  [0.8, 2.4],
  [0.5, 0.7],
  [3.8, 1.6],
  [4.0, 3.2],
  [2.7, 4.1],
  [1.3, 3.8],
  [0.7, 4.6],
];
assert.equal(WORLD_CONFIG.districts.length, 12);
WORLD_CONFIG.districts.forEach((d, i) => {
  assert.deepEqual(d.anchorKm, expectedAnchors[i], `District ${d.id} anchor mismatch`);
});

// 4. Runtime modules stay bound to world/*.json data
assert.equal(ROAD_NETWORK.length, ROADS_DATA.legacy.roads.length);
assert.equal(RIVER.length, RIVERS_DATA.legacy.river.samples + 1);
assert.strictEqual(SALT_PANS, RIVERS_DATA.legacy.saltPans);
assert.strictEqual(landings, FERRIES_DATA.legacy.landings);
assert.strictEqual(SECTOR_PRESETS, ZONES_DATA.legacyPresets);
assert.strictEqual(DRIVABLE_SPAWNS, ZONES_DATA.legacyDrivableSpawns);
assert.equal(TRAM_DATA.legacy.mapPts.length, 2);
assert.equal(BRIDGES_DATA.legacy.extraDecks.length, 1);
assert.equal(TERRAIN_DATA.planned5km.size, 5000);

// 5. Compiled 16 legacy chunks match generatePlanned1kmWorld() with zero dropped placements
const idxPath = 'world/chunks/legacy/index.json';
assert.ok(fs.existsSync(idxPath), 'Compiled legacy chunk index missing (run npm run world:build)');
const index = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
assert.equal(index.totalChunks, 16);
const design = generatePlanned1kmWorld();
let liveTotal = 0;
for (const list of design.instancesByFile.values()) liveTotal += list.length;
assert.equal(index.totalPlacements, liveTotal, 'Compiled chunk placements drifted from generatePlanned1kmWorld()');
let sumChunks = 0;
for (const entry of index.chunks) {
  const ch = JSON.parse(fs.readFileSync(entry.file, 'utf8'));
  assert.equal(ch.count, entry.count);
  assert.equal(ch.placements.length, entry.count);
  sumChunks += ch.count;
}
assert.equal(sumChunks, liveTotal);

console.log(
  `World JSON, 16 legacy chunks (${liveTotal} placements), 12 district anchors and ferry clearance (${clearance.minClearanceM} m) passed.`,
);
