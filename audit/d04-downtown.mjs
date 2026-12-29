import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D04_DOWNTOWN,
  expandDowntownPlants,
  getDowntownChunkInventory,
  build5kmDowntownDistrict,
} from '../src/downtown5km.js';

const net = init5kmRoadNetwork();
const CX = D04_DOWNTOWN.centerEN[0];
const CY = D04_DOWNTOWN.centerEN[1];
const plants = expandDowntownPlants();

// 1. Data-driven JSON completeness
assert.equal(D04_DOWNTOWN.districtId, 'D04_downtown');
assert.ok(D04_DOWNTOWN.towers.length >= 16, 'Expected >=16 Downtown towers');
assert.ok(D04_DOWNTOWN.skybridges.length >= 8, 'Expected >=8 elevated skybridges');
assert.ok(plants.length >= 45, `Expected >=45 Downtown trees, got ${plants.length}`);
assert.ok(D04_DOWNTOWN.npcs.length >= 18, 'Expected >=18 patrolling Downtown NPCs');

// 2. Zero tower-to-tower overlap, zero Round Plaza overlap, zero ring-road encroachment, zero SE legacy intrusion
const ringRoad = net.roads.find((r) => r.id === 'downtown_ring_road');
assert.ok(ringRoad, 'downtown_ring_road must exist');
const towerById = new Map(D04_DOWNTOWN.towers.map((t) => [t.id, t]));

for (let i = 0; i < D04_DOWNTOWN.towers.length; i++) {
  const t = D04_DOWNTOWN.towers[i];
  assert.equal(inLegacyBlock5km(t.E, t.N), false, `Tower ${t.id} enters SE legacy block`);
  const distCenter = Math.hypot(t.E - CX, t.N - CY);
  assert.ok(
    distCenter >= D04_DOWNTOWN.plazaRadiusM + Math.min(t.w, t.d) * 0.5 + 10,
    `Tower ${t.id} clips central Round Plaza (dist=${distCenter.toFixed(1)} m)`,
  );
  // Check clear of downtown_ring_road pavement
  const radiusFoot = Math.max(t.w, t.d) * 0.5;
  for (const s of ringRoad.samples) {
    const d = Math.hypot(t.E - s.E, t.N - s.N);
    assert.ok(
      d >= radiusFoot + ringRoad.width * 0.5 + 8,
      `Tower ${t.id} encroaches on downtown_ring_road (dist=${d.toFixed(1)} m)`,
    );
  }
  // Pairwise tower non-overlap
  for (let j = i + 1; j < D04_DOWNTOWN.towers.length; j++) {
    const o = D04_DOWNTOWN.towers[j];
    const minSep = (Math.max(t.w, t.d) + Math.max(o.w, o.d)) * 0.5 + 6;
    const sep = Math.hypot(t.E - o.E, t.N - o.N);
    assert.ok(sep >= minSep, `Towers ${t.id} & ${o.id} overlap (sep=${sep.toFixed(1)} m)`);
  }
}

// 3. Skybridges connect valid tower IDs cleanly at high elevation (35..85 m)
for (const sb of D04_DOWNTOWN.skybridges) {
  assert.ok(towerById.has(sb.from), `Skybridge ${sb.id} missing from tower ${sb.from}`);
  assert.ok(towerById.has(sb.to), `Skybridge ${sb.id} missing to tower ${sb.to}`);
  const a = towerById.get(sb.from);
  const b = towerById.get(sb.to);
  assert.ok(sb.elevationM >= 35 && sb.elevationM <= Math.min(a.h, b.h) - 10, `Skybridge ${sb.id} elevation out of tower height`);
}

// 4. Chunk density <= 600 instances/chunk
const chunkCounts = getDowntownChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Downtown chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 5. Build D04 meshes & verify draw/triangle caps + LOD proxy toggle + live NPC patrols
const dt = build5kmDowntownDistrict();
const stats = dt.stats();
assert.ok(stats.detailDraws <= 10, `D04 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D04 distant proxy must be 1 draw');

let detailTris = 0;
dt.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = dt.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 110000, `D04 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D04 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(2700, 2390);
dt.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
assert.equal(dt.detailGroup.visible, true);
assert.equal(dt.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
dt.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(dt.detailGroup.visible, false);
assert.equal(dt.proxyMesh.visible, true);

// Verify live NPC patrol around Round Plaza
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const npcMesh = dt.detailGroup.getObjectByName('Downtown5km_NPCs_Bodies');
dt.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
dt.update(18, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 15, `Downtown NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);
assert.ok(p1.y >= 46.0 && p1.y <= 52.0, `Downtown NPC elevation out of range: y=${p1.y}`);

console.log(
  `5km District D04 Downtown passed: 38m Solar Spire, ${stats.towers} skyscrapers, ${stats.skybridges} skybridges, ${stats.plants} urban trees, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
