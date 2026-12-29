import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D11_SOLAR,
  expandSolarHeliostats,
  expandSolarPVArrays,
  getSolarBasinChunkInventory,
  build5kmSolarBasinDistrict,
} from '../src/solarBasin5km.js';

const net = init5kmRoadNetwork();
const heliostats = expandSolarHeliostats();
const pvArrays = expandSolarPVArrays();

// 1. Data-driven JSON completeness
assert.equal(D11_SOLAR.districtId, 'D11_solar_basin');
assert.ok(D11_SOLAR.receiverTower.height >= 60, 'Expected >=60 m Solar Receiver Tower');
assert.ok(heliostats.length >= 70, `Expected >=70 heliostat mirrors, got ${heliostats.length}`);
assert.ok(pvArrays.length >= 60, `Expected >=60 PV solar arrays, got ${pvArrays.length}`);
assert.ok(D11_SOLAR.plants.length >= 40, 'Expected >=40 upland desert plants');
assert.ok(D11_SOLAR.npcs.length >= 14, 'Expected >=14 patrolling solar engineers');

// 2. Verify zero road overlaps & zero SE legacy intrusion across receiver tower, substation, pylons, heliostats & PV arrays
const basinRoads = net.roads.filter(
  (r) => r.id.includes('solar') || r.id.includes('observatory'),
);
assert.ok(basinRoads.length >= 2, 'Expected Solar Basin roads in 5 km network');

function checkClearOfRoads(label, E, N, radius) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  for (const road of basinRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E.toFixed(0)},${N.toFixed(0)}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

const tw = D11_SOLAR.receiverTower;
checkClearOfRoads('helios_tower', tw.E, tw.N, tw.baseRadius + 6);
for (let i = 0; i < tw.saltTanks.length; i++) checkClearOfRoads(`salt_tank_${i}`, tw.saltTanks[i].E, tw.saltTanks[i].N, tw.saltTanks[i].r + 3);
const sub = D11_SOLAR.substation;
checkClearOfRoads('solar_control_center', sub.controlCenter.E, sub.controlCenter.N, Math.max(sub.controlCenter.w, sub.controlCenter.d) * 0.5 + 3);
checkClearOfRoads('solar_substation_yard', sub.yard.E, sub.yard.N, Math.max(sub.yard.w, sub.yard.d) * 0.5 + 3);
for (const line of D11_SOLAR.pylonLines) {
  for (const [E, N] of line) checkClearOfRoads(`pylon_${E}_${N}`, E, N, 6.0);
}
for (let i = 0; i < heliostats.length; i++) checkClearOfRoads(`heliostat_${i}`, heliostats[i].E, heliostats[i].N, 6.0);
for (let i = 0; i < pvArrays.length; i++) checkClearOfRoads(`pv_${i}`, pvArrays[i].E, pvArrays[i].N, 8.0);

// 3. Chunk density <= 600 instances/chunk
const chunkCounts = getSolarBasinChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Solar Basin chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D11 meshes & verify draw/triangle caps + LOD toggle + live receiver glow & engineer patrol
const sb = build5kmSolarBasinDistrict();
const stats = sb.stats();
assert.ok(stats.detailDraws <= 10, `D11 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D11 distant proxy must be 1 draw');

let detailTris = 0;
sb.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = sb.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 90000, `D11 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D11 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(1380, 3840);
sb.update(0, new THREE.Vector3(nearW.x, 120, nearW.z));
assert.equal(sb.detailGroup.visible, true);
assert.equal(sb.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
sb.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(sb.detailGroup.visible, false);
assert.equal(sb.proxyMesh.visible, true);

// Verify live receiver thermal shimmer & patrolling engineer NPC
const glow = sb.detailGroup.getObjectByName('SolarBasin5km_SolarGlow');
const npcMesh = sb.detailGroup.getObjectByName('SolarBasin5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

sb.update(0, new THREE.Vector3(nearW.x, 120, nearW.z));
const s0 = glow.scale.x;
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

sb.update(0.7, new THREE.Vector3(nearW.x, 120, nearW.z));
const s1 = glow.scale.x;
assert.ok(Math.abs(s1 - s0) > 1.0, 'Solar receiver thermal corona did not pulse');

sb.update(15, new THREE.Vector3(nearW.x, 120, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Solar Basin engineer NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D11 Solar Basin passed: ${stats.towerHeight}m Helios Tower, ${stats.heliostats} heliostats, ${stats.pvArrays} PV arrays, ${stats.pylons} pylons, ${stats.plants} plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
