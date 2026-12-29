import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WORLD_CONFIG, inLegacyBlock5km, worldToMap5km, map5kmToWorld } from '../src/worldData.js';
import { init5kmRoadNetwork, sample5kmBridgeDeckHeight } from '../src/roads5km.js';
import { TRAFFIC_5KM, build5kmTraffic } from '../src/traffic5km.js';
import { create5kmPlayController, get5kmSurfaceHeight, get5kmDistrictAtEN } from '../src/play5km.js';

const net = init5kmRoadNetwork();

// 1. Verify data-driven 5 km AI traffic across all major roads
assert.ok(TRAFFIC_5KM.routes.length >= 18, 'Expected >=18 traffic routes in world/traffic5km.json');
const traffic = build5kmTraffic();
const tStats = traffic.stats();
assert.ok(tStats.totalVehicles >= 60, `Expected >=60 AI traffic vehicles, got ${tStats.totalVehicles}`);
assert.ok(tStats.draws <= 4, `5 km AI traffic exceeded 4 draw calls (got ${tStats.draws})`);

// Verify every vehicle moves cleanly along its spline without NaN or entering SE legacy block
const m0 = new THREE.Matrix4();
const m1 = new THREE.Matrix4();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
let totalTrafficTris = 0;

for (const mesh of traffic.group.children) {
  assert.ok(mesh.isInstancedMesh, 'Expected batched InstancedMesh for traffic');
  totalTrafficTris += (mesh.geometry.index.count / 3) * mesh.count;
  traffic.update(0);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m0);
    p0.setFromMatrixPosition(m0);
    assert.ok(Number.isFinite(p0.x) && Number.isFinite(p0.y) && Number.isFinite(p0.z), 'NaN traffic pose');
    const { E, N } = worldToMap5km(p0.x, p0.z);
    assert.equal(inLegacyBlock5km(E, N), false, `Traffic vehicle entered SE legacy block (${E.toFixed(0)},${N.toFixed(0)})`);
  }
  mesh.getMatrixAt(0, m0);
  p0.setFromMatrixPosition(m0);
  traffic.update(12);
  mesh.getMatrixAt(0, m1);
  p1.setFromMatrixPosition(m1);
  assert.ok(p0.distanceTo(p1) > 80, `Traffic vehicle ${mesh.name}[0] did not advance (${p0.distanceTo(p1).toFixed(1)} m)`);
}
assert.ok(totalTrafficTris < 15000, `Traffic triangle budget too high: ${totalTrafficTris}`);

// 2. Verify O(1) bridge-deck height lookup over Lighthouse South Causeway sea bridge
const bridgeRoad = net.roads.find((r) => r.id === 'lighthouse_south_causeway');
const seaSample = bridgeRoad.samples.find((s) => s.bridge);
assert.ok(seaSample, 'Expected sea bridge sample on lighthouse_south_causeway');
const deckY = sample5kmBridgeDeckHeight(seaSample.E, seaSample.N);
assert.ok(deckY !== null && deckY >= 6.5, `Bridge deck height lookup failed over sea bridge (got ${deckY})`);
const bw = map5kmToWorld(seaSample.E, seaSample.N);
assert.ok(get5kmSurfaceHeight(bw.x, bw.z) >= 6.5, 'get5kmSurfaceHeight must elevate onto sea bridges');

// 3. Verify Playable 5 km Explorer (On-Foot walking, Roadster driving across Downtown & bridges, Boat sailing in Harbor)
const player = create5kmPlayController();

// 3a. Driving mode in Downtown (2700, 2240)
player.enterPlay(2700, 2240, 'car');
assert.equal(player.state.active, true);
assert.equal(player.state.mode, 'car');
const startCar = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 120; i++) player.update(1 / 60, { forward: true, left: i > 60 && i < 90 }, i / 60);
const carDist = startCar.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(carDist > 25, `5 km Roadster did not drive (${carDist.toFixed(1)} m)`);
assert.ok(player.state.speed * 3.6 > 65, `5 km Roadster speed too low (${(player.state.speed * 3.6).toFixed(1)} km/h)`);

// 3b. Switch to On-Foot walking & jumping
assert.equal(player.toggleVehicle(), 'foot');
const startFoot = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 60; i++) player.update(1 / 60, { forward: true, sprint: true, jump: i === 5 }, i / 60);
const footDist = startFoot.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(footDist > 6, `5 km on-foot explorer did not walk (${footDist.toFixed(1)} m)`);

// 3c. Teleport to Harbor sea water -> auto-launch Coastal Boat & sail!
player.teleportToEN(2300, 620);
assert.equal(player.state.mode, 'boat', 'Teleporting to open Harbor sea must launch Coastal Boat');
const startBoat = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 90; i++) player.update(1 / 60, { forward: true, right: i > 45 }, i / 60);
const boatDist = startBoat.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(boatDist > 10, `5 km Coastal Boat did not sail (${boatDist.toFixed(1)} m)`);

// 4. Verify district resolver recognizes all 12 district anchors cleanly
for (const d of WORLD_CONFIG.districts) {
  const hit = get5kmDistrictAtEN(d.anchorKm[0] * 1000, d.anchorKm[1] * 1000);
  assert.equal(hit.id, d.id, `District lookup mismatch at ${d.id}: got ${hit.id}`);
}

console.log(
  `5km Stage R (Traffic & Playable World) passed: ${tStats.totalVehicles} AI vehicles (${tStats.coupes} coupes, ${tStats.vans} vans, ${tStats.trucks} trucks) in ${tStats.draws} draws (${Math.round(totalTrafficTris)} tris), O(1) bridge deck height (${deckY.toFixed(1)} m), playable car/foot/boat & all 12 districts verified.`,
);
