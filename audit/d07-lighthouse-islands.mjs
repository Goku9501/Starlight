import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getRawTerrainHeight5km } from '../src/terrain5km.js';
import {
  D07_LIGHTHOUSE,
  getLighthouseChunkInventory,
  build5kmLighthouseDistrict,
} from '../src/lighthouse5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D07_LIGHTHOUSE.districtId, 'D07_lighthouse_islands');
assert.ok(D07_LIGHTHOUSE.lighthouse.towerHeight >= 40, 'Lighthouse tower must be >= 40 m tall');
assert.ok(D07_LIGHTHOUSE.cottages.length >= 18, 'Expected >= 18 archipelago cottages/towers');
assert.ok(D07_LIGHTHOUSE.piers.length >= 3, 'Expected >= 3 island piers');
assert.ok(D07_LIGHTHOUSE.footbridges.length >= 1, 'Expected >= 1 island footbridge');
assert.ok(D07_LIGHTHOUSE.boats.length >= 12, 'Expected >= 12 archipelago boats');
assert.ok(D07_LIGHTHOUSE.plants.length >= 48, 'Expected >= 48 coastal plants');
assert.ok(D07_LIGHTHOUSE.npcs.length >= 14, 'Expected >= 14 patrolling keepers & islanders');

// 2. Verify Lighthouse & all 20 cottages/towers sit firmly on dry island ground and stay clear of island roads
const islandRoads = net.roads.filter((r) => r.id.includes('lighthouse'));
assert.ok(islandRoads.length >= 2, 'Expected lighthouse roads in 5 km network');

function checkOnLandAndOffRoad(label, E, N, radius) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  const w = map5kmToWorld(E, N);
  const rawY = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(rawY >= 2.0, `${label} (${E},${N}) not firmly on island land (rawY=${rawY.toFixed(2)} m)`);
  for (const road of islandRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E},${N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

const lh = D07_LIGHTHOUSE.lighthouse;
checkOnLandAndOffRoad('grand_lighthouse', lh.E, lh.N, lh.baseRadius + 5);
for (const c of D07_LIGHTHOUSE.cottages) {
  checkOnLandAndOffRoad(c.id, c.E, c.N, Math.max(c.w, c.d) * 0.5 + 2.5);
}

// 3. Verify all 54 plants sit on dry island ground and all 14 boats float over open sea
for (let i = 0; i < D07_LIGHTHOUSE.plants.length; i++) {
  const pl = D07_LIGHTHOUSE.plants[i];
  const w = map5kmToWorld(pl.E, pl.N);
  const rawY = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(rawY >= 1.5, `Plant ${i} (${pl.E},${pl.N}) in sea (rawY=${rawY.toFixed(2)} m)`);
}
for (let i = 0; i < D07_LIGHTHOUSE.boats.length; i++) {
  const b = D07_LIGHTHOUSE.boats[i];
  assert.equal(inLegacyBlock5km(b.E, b.N), false);
  const w = map5kmToWorld(b.E, b.N);
  const rawY = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(rawY <= -0.6, `Boat ${i} (${b.E},${b.N}) grounded on land (rawY=${rawY.toFixed(2)} m)`);
}

// 4. Chunk density <= 600 instances/chunk
const chunkCounts = getLighthouseChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Lighthouse chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 5. Build D07 meshes & verify draw/triangle caps + LOD toggle + live beacon beam, boat bobbing & NPC patrol
const d7 = build5kmLighthouseDistrict();
const stats = d7.stats();
assert.ok(stats.detailDraws <= 10, `D07 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D07 distant proxy must be 1 draw');

let detailTris = 0;
d7.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = d7.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 85000, `D07 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D07 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(640, 500);
d7.update(0, new THREE.Vector3(nearW.x, 70, nearW.z));
assert.equal(d7.detailGroup.visible, true);
assert.equal(d7.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
d7.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(d7.detailGroup.visible, false);
assert.equal(d7.proxyMesh.visible, true);

// Verify live rotating Fresnel beacon, boat bobbing & keeper patrol
const beam = d7.detailGroup.getObjectByName('Lighthouse5km_BeaconBeam');
const boatMesh = d7.detailGroup.getObjectByName('Lighthouse5km_Boats');
const npcMesh = d7.detailGroup.getObjectByName('Lighthouse5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

d7.update(0, new THREE.Vector3(nearW.x, 70, nearW.z));
const r0 = beam.rotation.y;
boatMesh.getMatrixAt(0, m0);
const by0 = new THREE.Vector3().setFromMatrixPosition(m0).y;
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

d7.update(1.2, new THREE.Vector3(nearW.x, 70, nearW.z));
const r1 = beam.rotation.y;
boatMesh.getMatrixAt(0, m1);
const by1 = new THREE.Vector3().setFromMatrixPosition(m1).y;
assert.ok(Math.abs(r1 - r0) > 0.3, 'Lighthouse beacon beam did not rotate');
assert.ok(Math.abs(by1 - by0) > 0.05, 'Coastal boats did not bob on waves');

d7.update(15, new THREE.Vector3(nearW.x, 70, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Lighthouse keeper NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D07 Lighthouse Islands passed: ${stats.lighthouseHeight}m Lighthouse + rotating beam, ${stats.cottages} cottages/towers, ${stats.piers} piers, ${stats.footbridges} footbridge, ${stats.boats} boats, ${stats.plants} plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
