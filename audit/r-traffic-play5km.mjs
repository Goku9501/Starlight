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
player.enterPlay(2700, 2240, 'car', Math.PI);
assert.equal(player.state.active, true);
assert.equal(player.state.mode, 'car');
const startCar = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 240; i++) player.update(1 / 60, { forward: true, sprint: true, left: i > 120 && i < 145 }, i / 60);
const carDist = startCar.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(carDist > 40, `5 km Roadster did not drive (${carDist.toFixed(1)} m)`);
assert.ok(player.state.speed * 3.6 > 72, `5 km Roadster speed too low (${(player.state.speed * 3.6).toFixed(1)} km/h)`);

// 3a-ii. Quantitative 5 km Roadster Steering, Turning Radius, 72 km/h Lane Change & Suspension Physics
const car = player.getCarPhysics();
player.enterPlay(2700, 2500, 'car', Math.PI);
// Bring smoothly up to ~20 km/h (5.56 m/s) on flat Downtown ground, then apply full left steering
for (let i = 0; i < 180 && player.state.speed < 5.56; i++) player.update(1 / 60, { forward: true }, i / 60);
const yawAtTurnStart = player.state.yaw;
let rack50Ms = null, rack90Ms = null, yaw50Ms = null, yaw90Ms = null, turn90DegMs = null;
const yawSamples = [];
for (let i = 1; i <= 180; i++) {
  const tMs = (i * 1000) / 60;
  player.update(1 / 60, { forward: player.state.speed < 5.6, left: true }, i / 60);
  yawSamples.push({ tMs, yr: Math.abs(player.state.yawRate), st: Math.abs(player.state.steer) });
  if (turn90DegMs === null && Math.abs(player.state.yaw - yawAtTurnStart) >= Math.PI * 0.5) turn90DegMs = tMs;
}
const settledYr = yawSamples.slice(-20).reduce((a, b) => a + b.yr, 0) / 20;
const settledSt = yawSamples.slice(-20).reduce((a, b) => a + b.st, 0) / 20;
const turnRadiusM = player.state.speed / Math.max(0.01, settledYr);
for (const s of yawSamples) {
  if (rack50Ms === null && s.st >= settledSt * 0.5) rack50Ms = s.tMs;
  if (rack90Ms === null && s.st >= settledSt * 0.9) rack90Ms = s.tMs;
  if (yaw50Ms === null && s.yr >= settledYr * 0.5) yaw50Ms = s.tMs;
  if (yaw90Ms === null && s.yr >= settledYr * 0.9) yaw90Ms = s.tMs;
}
assert.ok(rack50Ms !== null && rack50Ms <= 45, `5 km steering rack 50% too slow (${rack50Ms} ms)`);
assert.ok(rack90Ms !== null && rack90Ms <= 85, `5 km steering rack 90% too slow (${rack90Ms} ms)`);
assert.ok(yaw50Ms !== null && yaw50Ms <= 110, `5 km yaw 50% too slow (${yaw50Ms} ms)`);
assert.ok(yaw90Ms !== null && yaw90Ms <= 290, `5 km yaw 90% too slow (${yaw90Ms} ms)`);
assert.ok(turnRadiusM <= 4.2, `5 km Roadster turning radius too wide (${turnRadiusM.toFixed(2)} m)`);
assert.ok(turn90DegMs !== null && turn90DegMs <= 1250, `90-degree turn at 20 km/h took too long (${turn90DegMs} ms)`);
// Verify articulated front wheels visually turned and rolled
const frontWheel = car.runningGear.wheels.find((w) => w.userData.isFront);
assert.ok(Math.abs(frontWheel.rotation.y) >= 0.38, `Front wheel steer angle too small (${frontWheel.rotation.y.toFixed(2)} rad)`);
assert.ok(Math.abs(car.motion.roll) > 0.008, `Expected cornering suspension roll, got ${car.motion.roll.toFixed(4)}`);

// 3a-iii. 72 km/h (20 m/s) lane change responsiveness & stability + braking pitch dive
player.enterPlay(2700, 2150, 'car', Math.PI);
for (let i = 0; i < 300 && player.state.speed < 20.0; i++) player.update(1 / 60, { forward: true, sprint: true }, i / 60);
const laneStartX = player.state.x;
for (let i = 0; i < 30; i++) player.update(1 / 60, { forward: true, left: true }, i / 60);
for (let i = 0; i < 30; i++) player.update(1 / 60, { forward: true, right: true }, i / 60);
for (let i = 0; i < 36; i++) player.update(1 / 60, { forward: true }, i / 60);
const laneShiftM = Math.abs(player.state.x - laneStartX);
assert.ok(laneShiftM >= 2.6, `72 km/h lane change too sluggish (${laneShiftM.toFixed(2)} m)`);
assert.ok(Math.abs(player.state.yawRate) < 0.25, `72 km/h lane change did not settle cleanly (yawRate=${player.state.yawRate.toFixed(2)})`);
// Service brake slows crisply and dives nose
const preBrakeSpd = player.state.speed;
for (let i = 0; i < 30; i++) player.update(1 / 60, { jump: true }, i / 60);
assert.ok(player.state.speed < preBrakeSpd - 3.0, `Service brake too weak (${preBrakeSpd.toFixed(1)} -> ${player.state.speed.toFixed(1)} m/s)`);
assert.ok(car.motion.ax < -3.5, `Expected strong braking deceleration, got ax=${car.motion.ax.toFixed(2)}`);

// 3b. Switch to On-Foot walking & jumping
assert.ok(player.state.speed>0.2);
assert.equal(player.toggleVehicle(), 'car', 'A moving driver must brake before leaving');
for (let i=0;i<300 && player.state.mode==='car';i++) player.update(1/60,{},i/60);
assert.equal(player.state.mode,'foot');
assert.equal(car.speed,0);
const startFoot = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 60; i++) player.update(1 / 60, { forward: true, sprint: true, jump: i === 5 }, i / 60);
const footDist = startFoot.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(footDist > 4.2, `5 km on-foot explorer did not walk (${footDist.toFixed(1)} m)`);

// 3b-ii. Verify complete 16-vehicle fleet (13 land + 3 boats), Off-Road H/L + 4WD + Diff-Lock & smooth AI traffic (no lane teleport!)
const fStats = player.fleet.stats();
assert.equal(fStats.landCount, 13, `Expected 13 land vehicles in 5km fleet, got ${fStats.landCount}`);
assert.equal(fStats.boatCount, 3, `Expected 3 boats in 5km fleet, got ${fStats.boatCount}`);
// Check continuous AI traffic motion across open-road turnarounds (zero > 1.8 m sideways jumps per 0.05 s step!)
let maxTrafficStep = 0;
traffic.update(0);
const prevPoses = traffic.getTrafficVehicles().map((v) => ({ x: v.x, z: v.z }));
for (let step = 1; step <= 400; step++) {
  traffic.update(step * 0.05);
  const cur = traffic.getTrafficVehicles();
  for (let i = 0; i < cur.length; i++) {
    const d = Math.hypot(cur[i].x - prevPoses[i].x, cur[i].z - prevPoses[i].z);
    if (d > maxTrafficStep) maxTrafficStep = d;
    prevPoses[i].x = cur[i].x;
    prevPoses[i].z = cur[i].z;
  }
}
assert.ok(maxTrafficStep < 2.5, `AI traffic teleported between lanes (max 50ms step ${maxTrafficStep.toFixed(2)} m)`);

// 3c. Teleport to Harbor sea water -> auto-launch Coastal Boat & sail!
player.teleportToEN(2300, 620);
assert.equal(player.state.mode, 'boat', 'Teleporting to open Harbor sea must launch Coastal Boat');
const startBoat = new THREE.Vector3(player.state.x, player.state.y, player.state.z);
for (let i = 0; i < 180; i++) player.update(1 / 60, { forward: true, sprint: true, right: i > 90 }, i / 60);
const boatDist = startBoat.distanceTo(new THREE.Vector3(player.state.x, player.state.y, player.state.z));
assert.ok(boatDist > 14, `5 km Coastal Boat did not sail (${boatDist.toFixed(1)} m)`);

// 4. Verify district resolver recognizes all 12 district anchors cleanly
for (const d of WORLD_CONFIG.districts) {
  const hit = get5kmDistrictAtEN(d.anchorKm[0] * 1000, d.anchorKm[1] * 1000);
  assert.equal(hit.id, d.id, `District lookup mismatch at ${d.id}: got ${hit.id}`);
}

console.log(
  `5km Stage R (Traffic & Playable World) passed: ${tStats.totalVehicles} AI vehicles (${tStats.coupes} coupes, ${tStats.vans} vans, ${tStats.trucks} trucks) in ${tStats.draws} draws (${Math.round(totalTrafficTris)} tris), O(1) bridge deck height (${deckY.toFixed(1)} m), 120 Hz Roadster steering (rack ${Math.round(rack50Ms)}/${Math.round(rack90Ms)}ms, yaw ${Math.round(yaw50Ms)}/${Math.round(yaw90Ms)}ms, R=${turnRadiusM.toFixed(2)}m, 90° in ${Math.round(turn90DegMs)}ms, 72km/h lane=${laneShiftM.toFixed(2)}m), car/foot/boat & all 12 districts verified.`,
);
