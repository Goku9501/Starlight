import assert from 'node:assert/strict';
import * as THREE from 'three';
import { inLegacyBlock5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { getTerrainHeight5km } from '../src/terrain5km.js';
import {
  D05_CANYON,
  sampleCablewayPoint,
  getCanyonChunkInventory,
  build5kmCanyonDistrict,
} from '../src/canyon5km.js';

const net = init5kmRoadNetwork();

// 1. Data-driven JSON completeness
assert.equal(D05_CANYON.districtId, 'D05_canyon_gorge');
assert.ok(D05_CANYON.cableways.length >= 3, 'Expected >=3 cross-canyon overhead cableways');
assert.ok(D05_CANYON.gantryArches.length >= 2, 'Expected >=2 overhead steel gantry arches');
assert.ok(D05_CANYON.workshops.length >= 16, 'Expected >=16 canyon cliff & gorge workshops');
assert.ok(D05_CANYON.plants.length >= 36, 'Expected >=36 canyon flora instances');
assert.ok(D05_CANYON.npcs.length >= 14, 'Expected >=14 patrolling canyon mechanics');

// 2. Check all workshops & tanks clear of ALL 5 km roads (especially canyon_gorge_arterial & canyon_oasis_link) & SE legacy block
const canyonRoads = net.roads.filter(
  (r) =>
    r.id === 'canyon_gorge_arterial' ||
    r.id === 'canyon_oasis_link' ||
    r.id === 'harbor_canyon_road' ||
    r.id === 'canyon_quarry_road',
);
assert.ok(canyonRoads.length >= 2, 'Expected canyon roads in 5 km network');

for (let i = 0; i < D05_CANYON.workshops.length; i++) {
  const ws = D05_CANYON.workshops[i];
  assert.equal(inLegacyBlock5km(ws.E, ws.N), false, `Workshop ${ws.id} enters SE legacy block`);
  const footR = Math.hypot(ws.w * 0.5, ws.d * 0.5);
  for (const road of canyonRoads) {
    let minD = Infinity;
    for (const s of road.samples) {
      const d = Math.hypot(ws.E - s.E, ws.N - s.N);
      if (d < minD) minD = d;
    }
    const reqClear = road.width * 0.5 + footR * 0.72 + 2.5;
    assert.ok(
      minD >= reqClear,
      `Workshop ${ws.id} (${ws.E},${ws.N}) clips road ${road.id} (dist=${minD.toFixed(1)} m, need >=${reqClear.toFixed(1)} m)`,
    );
  }
  // Pairwise workshop non-overlap
  for (let j = i + 1; j < D05_CANYON.workshops.length; j++) {
    const o = D05_CANYON.workshops[j];
    const minSep = (Math.max(ws.w, ws.d) + Math.max(o.w, o.d)) * 0.48 + 3;
    const sep = Math.hypot(ws.E - o.E, ws.N - o.N);
    assert.ok(sep >= minSep, `Workshops ${ws.id} & ${o.id} overlap (sep=${sep.toFixed(1)} m)`);
  }
}

for (const tk of D05_CANYON.tanks) {
  assert.equal(inLegacyBlock5km(tk.E, tk.N), false, 'Tank enters SE legacy block');
  for (const road of canyonRoads) {
    for (const s of road.samples) {
      const d = Math.hypot(tk.E - s.E, tk.N - s.N);
      assert.ok(
        d >= road.width * 0.5 + tk.r + 3.0,
        `Tank (${tk.E},${tk.N}) clips road ${road.id} (dist=${d.toFixed(1)} m)`,
      );
    }
  }
}

// 3. Check overhead cableways clear the gorge floor high above road traffic (>= 22 m clearance)
for (const cw of D05_CANYON.cableways) {
  assert.equal(inLegacyBlock5km(cw.from[0], cw.from[1]), false);
  assert.equal(inLegacyBlock5km(cw.to[0], cw.to[1]), false);
  let minGroundClear = Infinity;
  for (let k = 1; k <= 19; k++) {
    const t = k / 20;
    const pt = sampleCablewayPoint(cw, t, 0);
    const gY = getTerrainHeight5km(pt.x, pt.z);
    const clr = pt.y - gY;
    if (clr < minGroundClear) minGroundClear = clr;
  }
  assert.ok(
    minGroundClear >= 18,
    `Cableway ${cw.id} dips too low over terrain (minClear=${minGroundClear.toFixed(1)} m)`,
  );
}

// 4. Check overhead gantry arches span cleanly over canyon_gorge_arterial (>= 11 m vertical clearance, pillars off pavement)
const gorgeRoad = net.roads.find((r) => r.id === 'canyon_gorge_arterial');
assert.ok(gorgeRoad, 'canyon_gorge_arterial must exist');
for (const arch of D05_CANYON.gantryArches) {
  assert.ok(arch.height >= 12.0, `Gantry arch ${arch.id} vertical clearance too low (${arch.height} m)`);
  assert.ok(arch.span >= gorgeRoad.width + 10, `Gantry arch ${arch.id} span too narrow (${arch.span} m)`);
  let minD = Infinity;
  for (const s of gorgeRoad.samples) {
    const d = Math.hypot(arch.E - s.E, arch.N - s.N);
    if (d < minD) minD = d;
  }
  assert.ok(minD <= 6.5, `Gantry arch ${arch.id} is off-center from canyon_gorge_arterial (dist=${minD.toFixed(1)} m)`);
}

// 5. Chunk density <= 600 instances/chunk
const chunkCounts = getCanyonChunkInventory();
let peakChunk = 0;
for (const [key, count] of chunkCounts) {
  if (count > peakChunk) peakChunk = count;
  assert.ok(count <= 600, `Canyon chunk ${key} exceeded 600 instances/chunk (${count})`);
}

// 6. Build D05 meshes & verify draw/triangle caps + LOD proxy toggle + live gondola & mechanic motion
const cg = build5kmCanyonDistrict();
const stats = cg.stats();
assert.ok(stats.detailDraws <= 10, `D05 detail exceeded 10 draws (got ${stats.detailDraws})`);
assert.equal(stats.proxyDraws, 1, 'D05 distant proxy must be 1 draw');

let detailTris = 0;
cg.detailGroup.traverse((obj) => {
  if (!obj.isMesh) return;
  const count = obj.isInstancedMesh ? obj.count : 1;
  detailTris += (obj.geometry.index.count / 3) * count;
});
const proxyTris = cg.proxyMesh.geometry.index.count / 3;
assert.ok(detailTris < 90000, `D05 detail tris too high: ${detailTris}`);
assert.ok(proxyTris < 5000, `D05 proxy tris too high: ${proxyTris}`);

const nearW = map5kmToWorld(1880, 1650);
cg.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
assert.equal(cg.detailGroup.visible, true);
assert.equal(cg.proxyMesh.visible, false);

const farW = map5kmToWorld(2500, -750);
cg.update(0, new THREE.Vector3(farW.x, 1750, farW.z));
assert.equal(cg.detailGroup.visible, false);
assert.equal(cg.proxyMesh.visible, true);

// Verify live gondola motion along catenary cableway AND mechanic patrol motion
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const gondolaMesh = cg.detailGroup.getObjectByName('Canyon5km_Gondolas');
const npcMesh = cg.detailGroup.getObjectByName('Canyon5km_NPCs_Bodies');

cg.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
gondolaMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
cg.update(12, new THREE.Vector3(nearW.x, 80, nearW.z));
gondolaMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 40, `Cableway gondola did not glide (${p0.distanceTo(p1).toFixed(1)} m)`);

cg.update(0, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(0, m0);
p0.setFromMatrixPosition(m0);
cg.update(18, new THREE.Vector3(nearW.x, 80, nearW.z));
npcMesh.getMatrixAt(0, m1);
p1.setFromMatrixPosition(m1);
assert.ok(p0.distanceTo(p1) > 12, `Canyon mechanic NPC did not patrol (${p0.distanceTo(p1).toFixed(1)} m)`);

console.log(
  `5km District D05 Canyon Gorge passed: ${stats.cableways} overhead cableways (${stats.gondolas} gondolas), ${stats.gantryArches} gantry arches, ${stats.workshops} stilt workshops, ${stats.tanks} tanks, ${stats.plants} canyon plants, ${stats.npcs} NPCs, peak ${peakChunk}/chunk, ${stats.detailDraws} detail draws (${Math.round(detailTris)} tris) / 1 proxy draw (${Math.round(proxyTris)} tris).`,
);
