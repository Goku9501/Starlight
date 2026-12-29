import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D10_OLIVE,
  expandOlivePlants,
  getOliveValleysChunkInventory,
  build5kmOliveValleysDistrict,
} from '../src/oliveValleys5km.js';

const net = init5kmRoadNetwork();
const plants = expandOlivePlants();

// 1. Data-driven JSON completeness
assert.equal(D10_OLIVE.districtId, 'D10_olive_valleys');
assert.ok(D10_OLIVE.villages.length >= 24, 'Expected >=24 hillside olive valley houses');
assert.ok(D10_OLIVE.terraceWalls.length >= 8, 'Expected >=8 dry-stone terrace walls');
assert.ok(plants.length >= 140, `Expected >=140 valley olive/cypress/vine plants, got ${plants.length}`);
assert.ok(D10_OLIVE.npcs.length >= 14, 'Expected >=14 patrolling olive farmers & villagers');

// 2. Verify Parish Church, Watermill & all 26 hillside houses clear ALL valley roads & SE legacy block
const valleyRoads = net.roads.filter(
  (r) => r.id.includes('olive') || r.id.includes('observatory_east') || r.id.includes('ochre'),
);
assert.ok(valleyRoads.length >= 2, 'Expected Olive Valleys roads in 5 km network');

const allBuildings = [D10_OLIVE.parishChurch, D10_OLIVE.watermill, ...D10_OLIVE.villages];
for (let i = 0; i < allBuildings.length; i++) {
  const b = allBuildings[i];
  assert.equal(inLegacyBlock5km(b.E, b.N), false, `${b.id} enters SE legacy block`);
  const footR = Math.max(b.w, b.d) * 0.5 + 3.0;
  for (const road of valleyRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(b.E - s.E, b.N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + footR;
    assert.ok(minD >= req, `${b.id} (${b.E},${b.N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
  for (let j = i + 1; j < allBuildings.length; j++) {
    const o = allBuildings[j];
    const minSep = (Math.max(b.w, b.d) + Math.max(o.w, o.d)) * 0.5 + 3;
    const sep = Math.hypot(b.E - o.E, b.N - o.N);
    assert.ok(sep >= minSep, `Buildings ${b.id} & ${o.id} overlap (sep=${sep.toFixed(1)} m)`);
  }
}

// 3. Chunk density <= 600 instances/chunk
const chunkCounts = getOliveValleysChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Olive Valleys chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D10 meshes & verify draw/triangle caps + LOD toggle + live waterwheel spin & NPC patrol
const ov = build5kmOliveValleysDistrict();
const stats = ov.stats();
assert.ok(stats.detailDraws <= 10, `D10 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D10 distant proxy must be 1 draw');

let detailTris = 0;
ov.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = ov.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 120000, `D10 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D10 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(2760, 4100);
ov.update(0, new THREE.Vector3(nearW.x, 90, nearW.z));
assert.equal(ov.detailGroup.visible, true);
assert.equal(ov.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
ov.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(ov.detailGroup.visible, false);
assert.equal(ov.proxyMesh.visible, true);

// Verify live spinning wooden river waterwheel & patrolling farmer NPC
const wheel = ov.detailGroup.getObjectByName('OliveValleys5km_Waterwheel');
const npcMesh = ov.detailGroup.getObjectByName('OliveValleys5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

ov.update(0, new THREE.Vector3(nearW.x, 90, nearW.z));
const w0 = wheel.rotation.x;
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

ov.update(2.0, new THREE.Vector3(nearW.x, 90, nearW.z));
const w1 = wheel.rotation.x;
assert.ok(Math.abs(w1 - w0) > 1.0, 'Olive Mill waterwheel did not spin');

ov.update(15, new THREE.Vector3(nearW.x, 90, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Olive Valleys farmer NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D10 Olive Valleys passed: 28m Parish Campanile, ${stats.villages} villas & watermill, ${stats.terraceWalls} terrace walls, ${stats.plants} olive/cypress/vine plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
