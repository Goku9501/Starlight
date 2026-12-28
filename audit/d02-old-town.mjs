import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { getTerrainHeight5km } from '../src/terrain5km.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D02_OLD_TOWN,
  oldTownSurfaceY,
  getOldTownChunkInventory,
  build5kmOldTownDistrict,
} from '../src/oldTown5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D02_OLD_TOWN.districtId, 'D02_old_town');
assert.ok(D02_OLD_TOWN.houses.length >= 50, `Expected dense Old Town (>=50 houses), got ${D02_OLD_TOWN.houses.length}`);
assert.ok(D02_OLD_TOWN.stairways.length >= 3, 'Expected >=3 stepped pedestrian stairways');
assert.ok(D02_OLD_TOWN.terraces.length >= 4, 'Expected >=4 retaining terraces');
assert.ok(D02_OLD_TOWN.promenade.umbrellas.length >= 10, 'Expected Coastal Promenade cafe umbrellas');
assert.ok(D02_OLD_TOWN.plants.length >= 40, 'Expected >=40 Cypress/Citrus/Palm trees');
assert.ok(D02_OLD_TOWN.npcs.length >= 14, 'Expected >=14 patrolling Old Town NPCs');

// 2. Zero road overlap, zero water overlap, zero Piazza overlap, zero SE legacy block intrusion
const nearbyRoads = net.roads.filter((r) =>
  ['harbor_oldtown_promenade', 'harbor_oasis_spine', 'ochre_coastal_highway'].includes(r.id),
);
const pz = D02_OLD_TOWN.piazza;

for (const h of D02_OLD_TOWN.houses) {
  assert.equal(inLegacyBlock5km(h.E, h.N), false, `House ${h.id} enters SE legacy block`);
  const w = map5kmToWorld(h.E, h.N);
  const gy = getTerrainHeight5km(w.x, w.z);
  assert.ok(gy >= 5.0, `House ${h.id} at (${h.E},${h.N}) sits too low/in water (${gy.toFixed(2)} m)`);

  // Must not overlap open Piazza San Marco
  const distPiazza = Math.hypot(h.E - pz.E, h.N - pz.N);
  assert.ok(
    distPiazza >= pz.radius + Math.min(h.w, h.d) * 0.45,
    `House ${h.id} intrudes into Piazza San Marco (dist=${distPiazza.toFixed(1)} m)`,
  );

  // Must stay strictly clear of road pavement centerlines
  const minClear = Math.min(h.w, h.d) * 0.5 + 3.5;
  for (const r of nearbyRoads) {
    for (const s of r.samples) {
      const d = Math.hypot(h.E - s.E, h.N - s.N);
      assert.ok(
        d >= r.width * 0.5 + minClear * 0.6,
        `House ${h.id} (${h.E},${h.N}) encroaches on road ${r.id} (dist=${d.toFixed(1)} m)`,
      );
    }
  }
}

// 3. Chunk placement density <= 600 instances/chunk
const chunkCounts = getOldTownChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Old Town chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D02 meshes & verify draw/triangle budgets + LOD proxy toggle
const oldTown = build5kmOldTownDistrict();
const stats = oldTown.stats();
assert.ok(stats.detailDraws <= 10, `D02 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D02 distant proxy must be 1 draw');

let detailTris = 0;
oldTown.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = oldTown.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 100000, `D02 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D02 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(2985, 1020);
oldTown.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
assert.equal(oldTown.detailGroup.visible, true);
assert.equal(oldTown.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
oldTown.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(oldTown.detailGroup.visible, false);
assert.equal(oldTown.proxyMesh.visible, true);

// 5. Live patrolling NPCs climb/walk smoothly on exact terrain elevation
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const npcMesh = oldTown.detailGroup.getObjectByName('OldTown5km_NPCs_Bodies');
oldTown.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(5, m0);
p0.setFromMatrixPosition(m0);
oldTown.update(15, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(5, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 10, `Old Town NPC did not patrol (${p0.distanceTo(p1).toFixed(2)} m)`);
assert.ok(p1.y >= 8 && p1.y <= 32, `Old Town NPC elevation out of range: y=${p1.y}`);

console.log(
  `5km District D02 Old Town passed: ${stats.houses} terraced houses, 34m Campanile & Piazza, ${stats.stairways} stairways, ${stats.umbrellas} cafe umbrellas, ${stats.plants} trees, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
