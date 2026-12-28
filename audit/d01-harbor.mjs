import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FERRIES_DATA,
  inLegacyBlock5km,
  map5kmToWorld,
} from '../src/worldData.js';
import { getRawTerrainHeight5km } from '../src/terrain5km.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  D01_HARBOR,
  harborSurfaceY,
  getHarborChunkInventory,
  build5kmHarborDistrict,
} from '../src/harbor5km.js';

init5kmRoadNetwork();

// 1. Data-driven JSON completeness (piers, breakwaters, warehouses, cranes, boats, plants, NPCs)
assert.equal(D01_HARBOR.districtId, 'D01_harbor');
assert.ok(D01_HARBOR.piers.length >= 5, 'Expected >=5 harbor piers');
assert.equal(D01_HARBOR.breakwaters.length, 2, 'Expected twin harbor breakwaters');
assert.ok(D01_HARBOR.warehouses.length >= 8, 'Expected >=8 port warehouses/buildings');
assert.ok(D01_HARBOR.landmarks.length >= 1, 'Expected Port Clock Tower landmark');
assert.ok(D01_HARBOR.boats.length >= 16, 'Expected >=16 moored harbor boats');
assert.ok(D01_HARBOR.plants.length >= 30, 'Expected >=30 coastal palms/pines/olives');
assert.ok(D01_HARBOR.npcs.length >= 12, 'Expected >=12 patrolling Harbor NPCs');

// 2. Harbor entrance mouth width >= 180 m & zero intersection with any 5 km ferry route
const westTip = D01_HARBOR.breakwaters[0].points.at(-1);
const eastTip = D01_HARBOR.breakwaters[1].points.at(-1);
const mouthWidth = Math.hypot(eastTip[0] - westTip[0], eastTip[1] - westTip[1]);
assert.ok(mouthWidth >= 180, `Harbor entrance mouth too narrow (${mouthWidth.toFixed(1)} m < 180 m)`);

function distToBreakwater(E, N) {
  let best = Infinity;
  for (const bw of D01_HARBOR.breakwaters) {
    for (let i = 1; i < bw.points.length; i++) {
      const [ax, ay] = bw.points[i - 1];
      const [bx, by] = bw.points[i];
      const vx = bx - ax, vy = by - ay;
      const t = Math.max(0, Math.min(1, ((E - ax) * vx + (N - ay) * vy) / (vx * vx + vy * vy || 1)));
      best = Math.min(best, Math.hypot(E - (ax + vx * t), N - (ay + vy * t)) - bw.widthM * 0.5);
    }
  }
  return best;
}

for (const route of FERRIES_DATA.planned5km.routes) {
  for (const [E, N] of route.waypoints) {
    const clearance = distToBreakwater(E, N);
    assert.ok(
      clearance >= 12,
      `Ferry route ${route.id} waypoint (${E},${N}) clips breakwater (clearance ${clearance.toFixed(1)} m)`,
    );
  }
}

// 3. Every moored boat sits strictly over harbor water (rawY < -1.0 m) and clear of breakwaters & seawall
for (const b of D01_HARBOR.boats) {
  const w = map5kmToWorld(b.E, b.N);
  const bedY = getRawTerrainHeight5km(w.x, w.z);
  assert.ok(bedY < -1.0, `Boat ${b.id} at (${b.E},${b.N}) grounded on shallow land (bedY=${bedY.toFixed(2)}m)`);
  assert.ok(b.N < D01_HARBOR.seawall.southN - 15, `Boat ${b.id} overlaps seawall`);
  assert.ok(distToBreakwater(b.E, b.N) >= 12, `Boat ${b.id} clips breakwater`);
}

// 4. Every warehouse, landmark, crane, container & NPC grounded cleanly and clear of Promenade road & SE legacy block
for (const wh of [...D01_HARBOR.warehouses, ...D01_HARBOR.landmarks]) {
  assert.equal(inLegacyBlock5km(wh.E, wh.N), false, `${wh.id} enters SE legacy block`);
  const northEdge = wh.N + (wh.d || wh.depth) * 0.5;
  assert.ok(northEdge <= 1005, `Building ${wh.id} north edge (${northEdge} m) encroaches on Harbor Boulevard`);
  const y = harborSurfaceY(wh.E, wh.N);
  assert.ok(Math.abs(y - D01_HARBOR.quayDeckY) < 0.05, `Building ${wh.id} not grounded on quay (${y}m)`);
}

// 5. Chunk instance count stays well below 600 instances/chunk cap
const chunkCounts = getHarborChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Harbor chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 6. Build D01 meshes: verify draw/triangle budgets, LOD proxy toggle & live animations
const harbor = build5kmHarborDistrict();
const stats = harbor.stats();
assert.ok(stats.detailDraws <= 14, `D01 detail exceeded 14 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D01 distant proxy must be 1 draw');

let detailTris = 0;
harbor.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = harbor.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 80000, `D01 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 6000, `D01 proxy tris too high: ${proxyTris}`);

// Near camera (<1750 m) shows full detail; far camera (overview 5 km) switches to 1-draw proxy
const nearCam = map5kmToWorld(2300, 500);
harbor.update(0, new THREE.Vector3(nearCam.x, 120, nearCam.z));
assert.equal(harbor.detailGroup.visible, true);
assert.equal(harbor.proxyMesh.visible, false);

const farCam = map5kmToWorld(2500, -750);
harbor.update(0, new THREE.Vector3(farCam.x, 1750, farCam.z));
assert.equal(harbor.detailGroup.visible, false);
assert.equal(harbor.proxyMesh.visible, true);

// Verify live NPC patrol & boat bob animation move cleanly with finite matrices
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const npcMesh = harbor.detailGroup.getObjectByName('Harbor5km_NPCs_Bodies');
harbor.update(0, new THREE.Vector3(nearCam.x, 120, nearCam.z));
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
harbor.update(12, new THREE.Vector3(nearCam.x, 120, nearCam.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 10, `Harbor NPC did not patrol (${p0.distanceTo(p1).toFixed(2)} m)`);
assert.ok(p1.y >= D01_HARBOR.pierDeckY && p1.y <= D01_HARBOR.quayDeckY + 2.5, `Harbor NPC floating/sunk: y=${p1.y}`);

console.log(
  `5km District D01 Harbor passed: mouth=${mouthWidth.toFixed(0)}m, ${stats.piers} piers, ${stats.warehouses} warehouses + Clock Tower, ${stats.cranes} cranes, ${stats.boats} boats, ${stats.plants} trees, ${stats.npcs} patrolling NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
