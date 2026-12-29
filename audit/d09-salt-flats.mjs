import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getRawTerrainHeight5km } from '../src/terrain5km.js';
import {
  D09_SALT_FLATS,
  getSaltFlatsChunkInventory,
  build5kmSaltFlatsDistrict,
} from '../src/saltFlats5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D09_SALT_FLATS.districtId, 'D09_salt_flats');
assert.ok(D09_SALT_FLATS.saltPyramids.length >= 10, 'Expected >=10 harvested salt crystal pyramids');
assert.ok(D09_SALT_FLATS.coastalTurbines.length >= 10, 'Expected >=10 coastal & offshore wind turbines');
assert.ok(D09_SALT_FLATS.flamingos.length >= 20, 'Expected >=20 salt-pan flamingos');
assert.ok(D09_SALT_FLATS.plants.length >= 40, 'Expected >=40 coastal saltmarsh plants');
assert.ok(D09_SALT_FLATS.npcs.length >= 14, 'Expected >=14 patrolling salt harvesters & travelers');

// 2. Verify zero road overlaps, zero SE legacy intrusion, and accurate land vs offshore turbine placement
const saltRoads = net.roads.filter(
  (r) => r.id.includes('salt') || r.id.includes('ochre') || r.id.includes('olive_east'),
);
assert.ok(saltRoads.length >= 2, 'Expected salt flats roads in 5 km network');

function checkClearOfRoads(label, E, N, radius) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  for (const road of saltRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E},${N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

for (let i = 0; i < D09_SALT_FLATS.saltPyramids.length; i++) {
  const sp = D09_SALT_FLATS.saltPyramids[i];
  checkClearOfRoads(`salt_pyramid_${i}`, sp.E, sp.N, sp.base * 0.5 + 3);
}
const rc = D09_SALT_FLATS.refineryComplex;
checkClearOfRoads('salt_refinery', rc.mainHall.E, rc.mainHall.N, Math.max(rc.mainHall.w, rc.mainHall.d) * 0.5 + 4);
for (let i = 0; i < rc.silos.length; i++) checkClearOfRoads(`salt_silo_${i}`, rc.silos[i].E, rc.silos[i].N, rc.silos[i].r + 3);
for (const ph of rc.pumpHouses) checkClearOfRoads(ph.id, ph.E, ph.N, Math.max(ph.w, ph.d) * 0.5 + 3);
checkClearOfRoads('highway_rest_stop', rc.highwayRestStop.E, rc.highwayRestStop.N, Math.max(rc.highwayRestStop.w, rc.highwayRestStop.d) * 0.5 + 4);

for (let i = 0; i < D09_SALT_FLATS.coastalTurbines.length; i++) {
  const t = D09_SALT_FLATS.coastalTurbines[i];
  checkClearOfRoads(t.id, t.E, t.N, 12.0);
  const w = map5kmToWorld(t.E, t.N);
  const rawY = getRawTerrainHeight5km(w.x, w.z);
  if (t.offshore) {
    assert.ok(rawY <= -0.8, `Offshore turbine ${t.id} not over open sea (rawY=${rawY.toFixed(1)} m)`);
  } else {
    assert.ok(rawY >= 4.0, `Coastal land turbine ${t.id} not firmly on headland (rawY=${rawY.toFixed(1)} m)`);
  }
  for (let j = i + 1; j < D09_SALT_FLATS.coastalTurbines.length; j++) {
    const o = D09_SALT_FLATS.coastalTurbines[j];
    const sep = Math.hypot(t.E - o.E, t.N - o.N);
    assert.ok(sep >= t.bladeR + o.bladeR + 30, `Coastal turbines ${t.id} & ${o.id} too close (sep=${sep.toFixed(1)} m)`);
  }
}

// 3. Chunk density <= 600 instances/chunk
const chunkCounts = getSaltFlatsChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Salt Flats chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D09 meshes & verify draw/triangle caps + LOD toggle + live rotor spin, flamingo motion & NPC patrol
const sf = build5kmSaltFlatsDistrict();
const stats = sf.stats();
assert.ok(stats.detailDraws <= 10, `D09 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D09 distant proxy must be 1 draw');

let detailTris = 0;
sf.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = sf.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 80000, `D09 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D09 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(4060, 3240);
sf.update(0, new THREE.Vector3(nearW.x, 70, nearW.z));
assert.equal(sf.detailGroup.visible, true);
assert.equal(sf.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
sf.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(sf.detailGroup.visible, false);
assert.equal(sf.proxyMesh.visible, true);

// Verify live rotor spin & harvester patrol
const rotorMesh = sf.detailGroup.getObjectByName('SaltFlats5km_Rotors');
const npcMesh = sf.detailGroup.getObjectByName('SaltFlats5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

sf.update(0, new THREE.Vector3(nearW.x, 70, nearW.z));
rotorMesh.getMatrixAt(0, m0);
m0.decompose(new THREE.Vector3(), q0, tmpS);
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

sf.update(1.0, new THREE.Vector3(nearW.x, 70, nearW.z));
rotorMesh.getMatrixAt(0, m1);
m1.decompose(new THREE.Vector3(), q1, tmpS);
assert.ok(q0.angleTo(q1) > 1.0, `Coastal turbine rotor did not spin (${q0.angleTo(q1).toFixed(3)} rad)`);

sf.update(15, new THREE.Vector3(nearW.x, 70, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Salt Flats harvester NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D09 Salt Flats passed: ${stats.saltPyramids} salt pyramids, Salt Refinery + boardwalks, ${stats.turbines} coastal/offshore turbines, ${stats.flamingos} flamingos, ${stats.plants} plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
