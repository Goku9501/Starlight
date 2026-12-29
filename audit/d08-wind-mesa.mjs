import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getRawTerrainHeight5km } from '../src/terrain5km.js';
import {
  D08_WIND_MESA,
  getWindMesaChunkInventory,
  build5kmWindMesaDistrict,
} from '../src/windMesa5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D08_WIND_MESA.districtId, 'D08_wind_mesa');
assert.ok(D08_WIND_MESA.turbines.length >= 12, 'Expected >=12 spinning Wind Mesa turbines');
assert.ok(D08_WIND_MESA.controlComplex.hangars.length >= 2, 'Expected >=2 blade service hangars');
assert.ok(D08_WIND_MESA.plants.length >= 48, 'Expected >=48 highland plants');
assert.ok(D08_WIND_MESA.npcs.length >= 14, 'Expected >=14 patrolling wind technicians');

// 2. Verify zero road overlaps, zero SE legacy intrusion, solid highland elevation, and safe rotor separation
const mesaRoads = net.roads.filter(
  (r) => r.id.includes('wind') || r.id.includes('ochre') || r.id.includes('oasis_windmesa'),
);
assert.ok(mesaRoads.length >= 2, 'Expected Wind Mesa roads in 5 km network');

function checkClear(label, E, N, radius) {
  assert.equal(inLegacyBlock5km(E, N), false, `${label} enters SE legacy block`);
  const w = map5kmToWorld(E, N);
  const y = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(y >= 20.0, `${label} (${E},${N}) too low for Wind Mesa plateau (y=${y.toFixed(1)} m)`);
  for (const road of mesaRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(E - s.E, N - s.N);
      if (d < minD) minD = d;
    }
    const req = road.width * 0.5 + radius;
    assert.ok(minD >= req, `${label} (${E},${N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${req.toFixed(1)} m)`);
  }
}

for (let i = 0; i < D08_WIND_MESA.turbines.length; i++) {
  const t = D08_WIND_MESA.turbines[i];
  checkClear(t.id, t.E, t.N, 12.0);
  for (let j = i + 1; j < D08_WIND_MESA.turbines.length; j++) {
    const o = D08_WIND_MESA.turbines[j];
    const sep = Math.hypot(t.E - o.E, t.N - o.N);
    assert.ok(sep >= t.bladeR + o.bladeR + 28, `Turbines ${t.id} & ${o.id} too close (sep=${sep.toFixed(1)} m)`);
  }
}

const cc = D08_WIND_MESA.controlComplex;
checkClear('wind_observatory', cc.observatory.E, cc.observatory.N, Math.max(cc.observatory.w, cc.observatory.d) * 0.5 + 4);
checkClear('wind_met_mast', cc.metMast.E, cc.metMast.N, 6.0);
for (const h of cc.hangars) checkClear(h.id, h.E, h.N, Math.max(h.w, h.d) * 0.5 + 4);
checkClear('wind_substation', cc.substation.E, cc.substation.N, Math.max(cc.substation.w, cc.substation.d) * 0.5 + 3);
checkClear('wind_lookout', cc.lookout.E, cc.lookout.N, Math.max(cc.lookout.w, cc.lookout.d) * 0.5 + 3);
for (let i = 0; i < cc.pylons.length; i++) checkClear(`wind_pylon_${i}`, cc.pylons[i].E, cc.pylons[i].N, 6.0);

// 3. Chunk density <= 600 instances/chunk
const chunkCounts = getWindMesaChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Wind Mesa chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 4. Build D08 meshes & verify draw/triangle caps + LOD toggle + live spinning rotors & NPC patrol
const wm = build5kmWindMesaDistrict();
const stats = wm.stats();
assert.ok(stats.detailDraws <= 10, `D08 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D08 distant proxy must be 1 draw');

let detailTris = 0;
wm.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = wm.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 80000, `D08 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D08 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(3840, 1650);
wm.update(0, new THREE.Vector3(nearW.x, 150, nearW.z));
assert.equal(wm.detailGroup.visible, true);
assert.equal(wm.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
wm.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(wm.detailGroup.visible, false);
assert.equal(wm.proxyMesh.visible, true);

// Verify live spinning turbine rotors & patrolling wind technicians
const rotorMesh = wm.detailGroup.getObjectByName('WindMesa5km_Rotors');
const npcMesh = wm.detailGroup.getObjectByName('WindMesa5km_NPCs_Bodies');
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion();
const tmpS = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();

wm.update(0, new THREE.Vector3(nearW.x, 150, nearW.z));
rotorMesh.getMatrixAt(0, m0);
m0.decompose(new THREE.Vector3(), q0, tmpS);
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);

wm.update(1.0, new THREE.Vector3(nearW.x, 150, nearW.z));
rotorMesh.getMatrixAt(0, m1);
m1.decompose(new THREE.Vector3(), q1, tmpS);
assert.ok(q0.angleTo(q1) > 1.0, `Wind turbine rotor did not spin (${q0.angleTo(q1).toFixed(3)} rad)`);

wm.update(15, new THREE.Vector3(nearW.x, 150, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Wind Mesa technician NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D08 Wind Mesa passed: ${stats.turbines} spinning turbines, Control Observatory + 48m Met Mast, ${stats.hangars} hangars, ${stats.pylons} pylons, ${stats.plants} plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
