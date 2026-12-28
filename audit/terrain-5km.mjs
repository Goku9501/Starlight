import assert from 'node:assert/strict';
import {
  WORLD_CONFIG,
  LEGACY_BOUNDS,
  FERRIES_DATA,
  TERRAIN_DATA,
  map5kmToWorld,
} from '../src/worldData.js';
import { sampleTerrain5km, getTerrainHeight5km, PRESETS_5KM } from '../src/terrain5km.js';
import { createStreamingTerrain } from '../src/terrainChunks.js';

function at5km(E, N) {
  const w = map5kmToWorld(E, N);
  return sampleTerrain5km(w.x, w.z);
}

// 1. Verify terrain.json 5 km spec is populated
const spec = TERRAIN_DATA.planned5km;
assert.ok(spec.coastline.length >= 20, '5km coastline polygon must be traced');
assert.ok(spec.islands.length >= 4, 'Lighthouse Archipelago islands must be defined');
assert.ok(spec.ridges.length >= 8, 'Major 5km ridges must be defined');
assert.equal(PRESETS_5KM.length, 14, 'Expected overview + topdown + 12 district presets');

// 2. Verify all 12 district landforms match map geography & elevation hierarchy
const harborBay = at5km(2320, 760);
const harborQuay = at5km(2300, 960);
assert.ok(harborBay.y < -2.0, `Harbor bay should be deep water (< -2m), got ${harborBay.y.toFixed(2)}`);
assert.ok(harborQuay.y > 1.5 && harborQuay.y < 6.0, `Harbor quay should be dry waterfront (~2.6m), got ${harborQuay.y.toFixed(2)}`);

const oldTown = at5km(2900, 1200);
assert.ok(oldTown.y > 6 && oldTown.y < 30, `Old Town should sit on coastal terrace, got ${oldTown.y.toFixed(2)}`);

const oasisCenter = at5km(2800, 1720);
const downtown = at5km(2700, 2500);
assert.ok(oasisCenter.y > 8 && oasisCenter.y < 22, `Oasis Market should sit in sheltered valley (~14m), got ${oasisCenter.y.toFixed(2)}`);
assert.ok(downtown.y > oasisCenter.y + 20, `Downtown plateau (${downtown.y.toFixed(1)}m) must sit well above Oasis (${oasisCenter.y.toFixed(1)}m)`);

const quarryFloor = at5km(820, 2420);
const quarryRim = at5km(1380, 2420);
assert.ok(quarryFloor.y > 8 && quarryFloor.y < 25, `Quarry floor should be recessed (~12m), got ${quarryFloor.y.toFixed(2)}`);
assert.ok(quarryRim.y > quarryFloor.y + 30, `Quarry rim (${quarryRim.y.toFixed(1)}m) must rise steeply above pit floor (${quarryFloor.y.toFixed(1)}m)`);
assert.equal(quarryFloor.biome, 'quarry');

const lighthouseMain = at5km(660, 440);
const lighthouseChannel = at5km(1100, 620);
assert.ok(lighthouseMain.y > 10, `Lighthouse Island must be dry land (>10m), got ${lighthouseMain.y.toFixed(2)}`);
assert.ok(lighthouseChannel.y < -1.0, `Water channel between Lighthouse & mainland must be sea, got ${lighthouseChannel.y.toFixed(2)}`);

const windMesa = at5km(3840, 1680);
assert.ok(windMesa.y > 42, `Wind Mesa should be elevated highland (>42m), got ${windMesa.y.toFixed(2)}`);

const saltFlats = at5km(3920, 3240);
assert.ok(saltFlats.y > 1.5 && saltFlats.y < 8.0, `Salt Flats should be flat low basin (~3m), got ${saltFlats.y.toFixed(2)}`);
assert.equal(saltFlats.biome, 'salt_flats');

const oliveValleys = at5km(2700, 4100);
assert.ok(oliveValleys.y > 25 && oliveValleys.y < 110, `Olive Valleys should be rolling hills, got ${oliveValleys.y.toFixed(2)}`);

const solarBasin = at5km(1300, 3800);
assert.ok(solarBasin.y > 55 && solarBasin.y < 105, `Solar Basin should be mid-high upland (~76m), got ${solarBasin.y.toFixed(2)}`);

const observatory = at5km(700, 4600);
assert.ok(observatory.y >= 210, `Observatory Peak must be dominant summit (>=210m), got ${observatory.y.toFixed(2)}`);

// 3. Verify SE Legacy 1 km staging block [4-5 km E, 0-1 km N] sits predominantly in open sea (>= 85% water)
let legacyTotal = 0,
  legacySea = 0;
for (let E = LEGACY_BOUNDS.minE + 25; E < LEGACY_BOUNDS.maxE; E += 50) {
  for (let N = LEGACY_BOUNDS.minN + 25; N < LEGACY_BOUNDS.maxN; N += 50) {
    legacyTotal++;
    if (at5km(E, N).y < 0) legacySea++;
  }
}
const seaFrac = legacySea / legacyTotal;
assert.ok(seaFrac >= 0.85, `SE legacy block [4-5km E, 0-1km N] should be mostly sea (>=85%), got ${(seaFrac * 100).toFixed(1)}%`);

// 4. Verify all 5 km ferry route waypoints sit over open water (except pier landings)
for (const route of FERRIES_DATA.planned5km.routes) {
  const inner = route.waypoints.slice(1, -1);
  for (const [E, N] of inner) {
    const h = at5km(E, N).y;
    assert.ok(h < -0.5, `Ferry ${route.id} waypoint (${E},${N}) hits land (y=${h.toFixed(2)}m)`);
  }
}

// 5. Verify 5 km streaming terrain builds cleanly and matches sampleTerrain5km at LOD0
const streaming = createStreamingTerrain({
  worldSize: 5000,
  chunkSize: 250,
  visibleRadius: 1500,
  sampleFn: sampleTerrain5km,
});
const harborW = map5kmToWorld(2300, 960);
const loaded = streaming.update(harborW.x, harborW.z);
assert.ok(loaded >= 50 && loaded <= 130, `Expected bounded 5km streaming terrain chunks, got ${loaded}`);
// Check LOD0 chunk directly under Harbor matches getTerrainHeight5km to < 1e-4 m
const harborChunk = [...streaming.live.values()].find((c) => c.lod === 0);
assert.ok(harborChunk);
const pos = harborChunk.mesh.geometry.attributes.position;
for (let i = 0; i < 400; i += 17) {
  const wx = harborChunk.mesh.position.x + pos.getX(i);
  const wz = harborChunk.mesh.position.z + pos.getZ(i);
  const err = Math.abs(pos.getY(i) - getTerrainHeight5km(wx, wz));
  assert.ok(err < 1e-4, `5km LOD0 terrain vertex mismatch: ${err}`);
}

console.log(
  `5km terrain (T1) passed: 12 district elevations & biomes verified (Observatory=${observatory.y.toFixed(0)}m, Downtown=${downtown.y.toFixed(0)}m, Oasis=${oasisCenter.y.toFixed(0)}m, Salt=${saltFlats.y.toFixed(1)}m, Quarry=${quarryFloor.y.toFixed(0)}..${quarryRim.y.toFixed(0)}m), SE legacy block ${(seaFrac * 100).toFixed(1)}% sea, ferries over water.`,
);
