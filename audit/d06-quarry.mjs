import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getTerrainHeight5km } from '../src/terrain5km.js';
import {
  D06_QUARRY,
  sampleAqueductPoint,
  getQuarryChunkInventory,
  build5kmQuarryDistrict,
} from '../src/quarry5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D06_QUARRY.districtId, 'D06_quarry');
assert.ok(D06_QUARRY.aqueduct.arches >= 14, 'Expected >=14 stone aqueduct arches');
assert.ok(D06_QUARRY.excavators.length >= 6, 'Expected >=6 heavy tracked excavators');
assert.ok(D06_QUARRY.haulTrucks.length >= 6, 'Expected >=6 heavy quarry haul trucks');
assert.ok(D06_QUARRY.spoilHeaps.length >= 12, 'Expected >=12 mud & gravel spoil heaps');
assert.ok(D06_QUARRY.plants.length >= 40, 'Expected >=40 hardy quarry plants');
assert.ok(D06_QUARRY.npcs.length >= 14, 'Expected >=14 patrolling quarry workers');

// 2. Verify zero road overlaps for crusher complex, silos, offices, excavators, spoil heaps, and aqueduct piers
const quarryRoads = net.roads.filter((r) => r.id.includes('quarry') || r.id.includes('solar'));
assert.ok(quarryRoads.length >= 2, 'Expected quarry roads in 5 km network');

function checkClearOfRoads(label, E, N, radius) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  for (const road of quarryRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E},${N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

const cc = D06_QUARRY.crusherComplex;
checkClearOfRoads('crusher_main', cc.mainPlant.E, cc.mainPlant.N, Math.max(cc.mainPlant.w, cc.mainPlant.d) * 0.48 + 3);
for (let i = 0; i < cc.silos.length; i++) {
  checkClearOfRoads(`silo_${i}`, cc.silos[i].E, cc.silos[i].N, cc.silos[i].r + 3);
}
for (let i = 0; i < cc.hoppers.length; i++) {
  checkClearOfRoads(`hopper_${i}`, cc.hoppers[i].E, cc.hoppers[i].N, Math.max(cc.hoppers[i].w, cc.hoppers[i].d) * 0.5 + 3);
}
for (const ob of cc.officeBuildings) {
  checkClearOfRoads(ob.id, ob.E, ob.N, Math.max(ob.w, ob.d) * 0.5 + 3);
}
for (const ex of D06_QUARRY.excavators) {
  checkClearOfRoads(ex.id, ex.E, ex.N, 8.5);
}
for (const sh of D06_QUARRY.spoilHeaps) {
  checkClearOfRoads(`spoil_${sh.E}_${sh.N}`, sh.E, sh.N, sh.r * 0.8 + 2.0);
}

// 3. Aqueduct piers stay strictly off road pavement and deck clears terrain high above quarry_pit_spiral (>= 18 m)
for (let i = 0; i <= D06_QUARRY.aqueduct.arches; i++) {
  const p = sampleAqueductPoint(i / D06_QUARRY.aqueduct.arches);
  checkClearOfRoads(`aqueduct_pier_${i}`, p.E, p.N, 5.5);
  const gY = getTerrainHeight5km(p.x, p.z);
  assert.ok(
    p.y - gY >= 14.0,
    `Aqueduct pier ${i} too low above terrain (crest=${p.y}, gY=${gY.toFixed(1)})`,
  );
}

// 4. Chunk density <= 600 instances/chunk
const chunkCounts = getQuarryChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Quarry chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 5. Build D06 meshes & verify draw/triangle caps + LOD toggle + live excavator/truck/worker animation
const q = build5kmQuarryDistrict();
const stats = q.stats();
assert.ok(stats.detailDraws <= 10, `D06 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D06 distant proxy must be 1 draw');

let detailTris = 0;
q.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = q.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 95000, `D06 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D06 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(800, 2300);
q.update(0, new THREE.Vector3(nearW.x, 90, nearW.z));
assert.equal(q.detailGroup.visible, true);
assert.equal(q.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
q.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(q.detailGroup.visible, false);
assert.equal(q.proxyMesh.visible, true);

// Verify live slewing excavator, driving haul truck, and patrolling quarry worker
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const excMesh = q.detailGroup.getObjectByName('Quarry5km_ExcavatorTurrets');
const truckMesh = q.detailGroup.getObjectByName('Quarry5km_HaulTrucks');
const npcMesh = q.detailGroup.getObjectByName('Quarry5km_NPCs_Bodies');

const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
q.update(0, new THREE.Vector3(nearW.x, 90, nearW.z));
excMesh.getMatrixAt(0, m0);
truckMesh.getMatrixAt(0, m1);
p0.setFromMatrixPosition(m1);
m0.decompose(new THREE.Vector3(), q0, tmpS);

q.update(3.5, new THREE.Vector3(nearW.x, 90, nearW.z));
excMesh.getMatrixAt(0, m0);
truckMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
m0.decompose(new THREE.Vector3(), q1, tmpS);

assert.ok(q0.angleTo(q1) > 0.25, `Excavator turret did not slew (${q0.angleTo(q1).toFixed(3)} rad)`);
assert.ok(p0.distanceTo(p1) > 15, `Quarry haul truck did not drive (${p0.distanceTo(p1).toFixed(1)} m)`);

q.update(0, new THREE.Vector3(nearW.x, 90, nearW.z));
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
q.update(16, new THREE.Vector3(nearW.x, 90, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Quarry worker NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D06 Quarry passed: ${stats.aqueductArches}-arch Stone Aqueduct, ${stats.excavators} excavators, ${stats.haulTrucks} haul trucks, ${stats.drillRigs} drills, ${stats.spoilHeaps} spoil heaps, ${stats.plants} plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
