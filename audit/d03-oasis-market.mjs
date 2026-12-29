import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D03_OASIS,
  expandOasisPlacements,
  oasisSurfaceY,
  getOasisChunkInventory,
  build5kmOasisDistrict,
} from '../src/oasis5km.js';

init5kmRoadNetwork();

const CX = D03_OASIS.centerEN[0];
const CY = D03_OASIS.centerEN[1];
const { stalls, plants } = expandOasisPlacements();

// 1. Data-driven JSON completeness
assert.equal(D03_OASIS.districtId, 'D03_oasis_market');
assert.ok(D03_OASIS.riads.length >= 16, 'Expected >=16 Oasis bazaar riads');
assert.ok(stalls.length >= 32, `Expected >=32 colorful market stalls, got ${stalls.length}`);
assert.equal(D03_OASIS.canalBridges.length, 4, 'Expected 4 cardinal canal bridges');
assert.ok(D03_OASIS.canalBoats.length >= 4, 'Expected animated canal skiffs');
assert.ok(plants.length >= 60, `Expected >=60 palms/shade/bougainvillea, got ${plants.length}`);
assert.ok(D03_OASIS.npcs.length >= 16, 'Expected >=16 patrolling Oasis NPCs');

// 2. All riads & stalls stay strictly on the dry garden island (outside plaza, inside canal) & outside SE legacy block
for (const r of D03_OASIS.riads) {
  assert.ok(r.radius > D03_OASIS.landmark.plazaRadius + 10, `Riad ${r.id} clips central plaza`);
  assert.ok(r.radius + r.d * 0.5 < D03_OASIS.canalInnerR, `Riad ${r.id} encroaches into circular canal`);
  const rad = (r.angleDeg * Math.PI) / 180;
  assert.equal(inLegacyBlock5km(CX + Math.cos(rad) * r.radius, CY + Math.sin(rad) * r.radius), false);
}
for (const s of stalls) {
  assert.ok(s.radius > D03_OASIS.landmark.plazaRadius + 8, 'Stall clips central plaza');
  assert.ok(s.radius < D03_OASIS.canalInnerR - 8, 'Stall clips circular canal');
}

// 3. All 4 canal bridges clear the circular canal water (>= 3.0 m above waterY)
for (const br of D03_OASIS.canalBridges) {
  const rad = (br.angleDeg * Math.PI) / 180;
  const midR = (D03_OASIS.canalInnerR + D03_OASIS.canalOuterR) * 0.5;
  const y = oasisSurfaceY(CX + Math.cos(rad) * midR, CY + Math.sin(rad) * midR);
  assert.ok(
    y >= D03_OASIS.canalWaterY + 3.0,
    `Oasis bridge ${br.id} clearance too low (${(y - D03_OASIS.canalWaterY).toFixed(2)} m)`,
  );
}

// 4. All canal skiffs sit strictly inside the circular canal ring
for (const b of D03_OASIS.canalBoats) {
  assert.ok(
    b.radius > D03_OASIS.canalInnerR + 4 && b.radius < D03_OASIS.canalOuterR - 4,
    `Canal skiff ${b.id} outside canal ring`,
  );
}

// 5. Chunk density <= 600 instances/chunk
const chunkCounts = getOasisChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Oasis chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 6. Build D03 meshes & verify draw/triangle caps + LOD proxy toggle + live animations
const oasis = build5kmOasisDistrict();
const stats = oasis.stats();
assert.ok(stats.detailDraws <= 10, `D03 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D03 distant proxy must be 1 draw');

let detailTris = 0;
oasis.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = oasis.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 100000, `D03 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D03 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(2800, 1480);
oasis.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
assert.equal(oasis.detailGroup.visible, true);
assert.equal(oasis.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
oasis.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(oasis.detailGroup.visible, false);
assert.equal(oasis.proxyMesh.visible, true);

// Verify live skiffs & circular/bridge NPCs advance cleanly with grounded elevation
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const skiffMesh = oasis.detailGroup.getObjectByName('Oasis5km_CanalSkiffs');
const npcMesh = oasis.detailGroup.getObjectByName('Oasis5km_NPCs_Bodies');
oasis.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
skiffMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
oasis.update(20, new THREE.Vector3(nearW.x, 80, nearW.z));
skiffMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 40, `Canal skiff did not glide (${p0.distanceTo(p1).toFixed(1)} m)`);

npcMesh.getMatrixAt(10, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p1.y >= 14.0 && p1.y <= 24.0, `Oasis bridge NPC elevation out of range: y=${p1.y}`);

console.log(
  `5km District D03 Oasis Market passed: 25m Oasis Dome, ${stats.riads} riads, ${stats.stalls} stalls, ${stats.bridges} canal bridges, ${stats.canalBoats} skiffs, ${stats.plants} palms/trees, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
