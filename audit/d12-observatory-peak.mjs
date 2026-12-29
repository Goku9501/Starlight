import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getRawTerrainHeight5km } from '../src/terrain5km.js';
import {
  D12_OBS,
  getObservatoryChunkInventory,
  build5kmObservatoryDistrict,
} from '../src/observatory5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D12_OBS.districtId, 'D12_observatory_peak');
assert.ok(D12_OBS.auxDomes.length >= 3, 'Expected >=3 auxiliary observatory domes');
assert.ok(D12_OBS.radioDishes.length >= 6, 'Expected >=6 steerable radio dishes');
assert.ok(D12_OBS.plants.length >= 48, 'Expected >=48 alpine trees & boulders');
assert.ok(D12_OBS.npcs.length >= 14, 'Expected >=14 patrolling astronomers & hikers');

// 2. Verify all domes, radio dishes, campus buildings, helipad & overlooks clear ALL observatory roads & SE legacy block
const obsRoads = net.roads.filter((r) => r.id.includes('observatory'));
assert.ok(obsRoads.length >= 2, 'Expected Observatory Peak roads in 5 km network');

function checkClearOfRoads(label, E, N, radius, minY = 0) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  const w = map5kmToWorld(E, N);
  const rawY = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(rawY >= minY, `${label} (${E},${N}) elevation too low (rawY=${rawY.toFixed(1)} m, need >=${minY} m)`);
  for (const road of obsRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E},${N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

checkClearOfRoads('main_dome', D12_OBS.mainDome.E, D12_OBS.mainDome.N, D12_OBS.mainDome.drumRadius + 4, 235);
for (const ad of D12_OBS.auxDomes) checkClearOfRoads(ad.id, ad.E, ad.N, ad.r + 3, 200);
for (const d of D12_OBS.radioDishes) checkClearOfRoads(d.id, d.E, d.N, 8.0, 180);
const cp = D12_OBS.campus;
checkClearOfRoads('research_lodge', cp.researchLodge.E, cp.researchLodge.N, Math.max(cp.researchLodge.w, cp.researchLodge.d) * 0.5 + 3, 200);
checkClearOfRoads('planetarium', cp.planetarium.E, cp.planetarium.N, Math.max(cp.planetarium.w, cp.planetarium.d) * 0.5 + 3, 210);
checkClearOfRoads('helipad', cp.helipad.E, cp.helipad.N, cp.helipad.r + 3, 210);
for (let i = 0; i < cp.switchbackOverlooks.length; i++) {
  const ov = cp.switchbackOverlooks[i];
  checkClearOfRoads(`switchback_overlook_${i}`, ov.E, ov.N, Math.max(ov.w, ov.d) * 0.5 + 2, 100);
}

// 3. Chunk density <= 600 instances/chunk
const chunkCounts = getObservatoryChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Observatory chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D12 meshes & verify draw/triangle caps + LOD toggle + live dome rotation, radio dish tracking & NPC patrol
const obs = build5kmObservatoryDistrict();
const stats = obs.stats();
assert.ok(stats.detailDraws <= 10, `D12 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D12 distant proxy must be 1 draw');

let detailTris = 0;
obs.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = obs.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 95000, `D12 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D12 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(702, 4600);
obs.update(0, new THREE.Vector3(nearW.x, 280, nearW.z));
assert.equal(obs.detailGroup.visible, true);
assert.equal(obs.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
obs.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(obs.detailGroup.visible, false);
assert.equal(obs.proxyMesh.visible, true);

// Verify live dome rotation, radio dish sky-scanning & astronomer patrol
const mainDome = obs.detailGroup.getObjectByName('Observatory5km_MainDome');
const dishMesh = obs.detailGroup.getObjectByName('Observatory5km_RadioDishes');
const npcMesh = obs.detailGroup.getObjectByName('Observatory5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

obs.update(0, new THREE.Vector3(nearW.x, 280, nearW.z));
const d0 = mainDome.rotation.y;
dishMesh.getMatrixAt(0, m0);
m0.decompose(new THREE.Vector3(), q0, tmpS);
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

obs.update(4.0, new THREE.Vector3(nearW.x, 280, nearW.z));
const d1 = mainDome.rotation.y;
dishMesh.getMatrixAt(0, m1);
m1.decompose(new THREE.Vector3(), q1, tmpS);
assert.ok(Math.abs(d1 - d0) > 0.3, 'Grand Observatory dome did not rotate');
assert.ok(q0.angleTo(q1) > 0.15, `Radio dish did not scan (${q0.angleTo(q1).toFixed(3)} rad)`);

obs.update(15, new THREE.Vector3(nearW.x, 280, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Observatory astronomer NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D12 Observatory Peak passed: ${stats.domes} astronomical domes (rotating Zenith Dome), ${stats.radioDishes} steerable radio dishes, Research Lodge + Planetarium + Helipad, ${stats.plants} alpine plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
