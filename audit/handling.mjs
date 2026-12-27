// A level test strip isolates the vehicle model from traffic and frame rate.
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVehicleSystem, VEHICLE_SPECS } from '../src/vehicles.js';

let slope = 0;
const fleet = createVehicleSystem({
  scene: new T.Scene(),
  camera: new T.PerspectiveCamera(),
  controls: { target: new T.Vector3() },
  physics: {
    ground: (x, z) => 1.72 + slope * (x + 88),
    wet: () => false,
    occupied: () => false,
    distance: (_o, _d, limit) => limit,
    track: () => {},
  },
  gltfCache: new Map(
    Object.values(VEHICLE_SPECS).map(({ file }) => [file, Promise.resolve({ scene: new T.Group() })]),
  ),
});
await fleet.spawnFleet();
function start(type, speed = 0, grade = 0) {
  slope = grade;
  const v = fleet.vehicles.find((v) => v.type === type);
  v.root.position.set(-88, 1.72, 314);
  v.yaw = Math.PI / 2;
  v.speed = 0;
  fleet.enterVehicle(v);
  v.speed = speed;
  return v;
}
function run(v, seconds, keys, hz = 60, until = () => false) {
  const actions = new Set(keys);
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    fleet.update(1 / hz, actions, null, false);
    if (until(v)) return (i + 1) / hz;
  }
  return seconds;
}
const metrics = [];
for (const type of ['V01', 'V02', 'V03', 'V04', 'V05']) {
  const v = start(type);
  const time = run(v, 12, ['w'], 60, (v) => v.speed >= 50 / 3.6);
  start(type, 50 / 3.6);
  run(v, 6, [' '], 60, (v) => v.speed === 0);
  const stop = v.root.position.x + 88;
  start(type, 50 / 3.6);
  run(v, 1, []);
  metrics.push({
    type,
    secondsTo50: +time.toFixed(2),
    stopFrom50m: +stop.toFixed(2),
    coastAfter1sKmh: +(v.speed * 3.6).toFixed(1),
  });
}
console.table(metrics);
for (const row of metrics) {
  assert.ok(row.secondsTo50 > 2 && row.secondsTo50 < 12, row.type + ' acceleration');
  assert.ok(row.stopFrom50m > 9 && row.stopFrom50m < 17, row.type + ' stop');
  assert.ok(row.coastAfter1sKmh > 43 && row.coastAfter1sKmh < 50, row.type + ' excessive drag');
}
assert.ok(metrics[3].secondsTo50 > 2 * metrics[1].secondsTo50);
assert.ok(metrics[3].stopFrom50m > metrics[4].stopFrom50m);

const snapshot = (v) => [
  v.root.position.x,
  v.root.position.y,
  v.root.position.z,
  v.speed,
  v.yaw,
  v.motion.lateral,
  v.motion.yawRate,
  v.motion.roll,
  v.motion.pitch,
];
for (const { type } of metrics) {
  function lap(hz) {
    const v = start(type, 8);
    run(v, 0.5, ['w'], hz);
    run(v, 0.25, ['w', 'a'], hz);
    run(v, 0.5, ['w'], hz);
    run(v, 0.25, ['d'], hz);
    run(v, 0.5, [' '], hz);
    return snapshot(v);
  }
  const reference = lap(60);
  for (const hz of [20, 24, 120, 144]) {
    const actual = lap(hz);
    actual.forEach((n, i) =>
      assert.ok(Math.abs(n - reference[i]) < 1e-7, type + ' frame dependence at ' + hz + ' Hz'),
    );
  }
  const v = start(type, 10);
  run(v, 0.5, [' ']);
  assert.ok(v.motion.pitch < -0.017, 'missing brake dive');
  run(v, 3, [' ']);
  assert.equal(v.speed, 0, 'brake through zero');
  assert.ok(Math.abs(v.motion.pitch) < 0.001, 'suspension did not settle');
  run(v, 0.4, ['a']);
  assert.equal(v.yaw, Math.PI / 2, 'stationary yaw');
  const wheels = v.runningGear.wheels;
  if (type !== 'V03') assert.ok(wheels[1].rotation.y > wheels[0].rotation.y, 'Ackermann angle');
  run(v, 0.75, ['s', 'a']);
  assert.ok(v.speed < 0 && v.yaw < Math.PI / 2, 'reverse steering');
  fleet.stopVehicle();
  assert.equal(v.motion.lateral, 0);
  assert.equal(v.motion.yawRate, 0);
  run(v, 0.5, []);
  assert.equal(v.speed, 0);
}
console.log('Matched maneuver at 20, 24, 60, 120 and 144 Hz. Braking, settling, steering and reset passed.');
for (const grade of [-0.1, 0.1]) {
  const v = start('V02', 10, grade);
  run(v, 0.8, []);
  const end = v.speed;
  start('V02', 10);
  run(v, 0.8, []);
  assert.ok((end - v.speed) * Math.sign(grade) < -0.65);
  start('V02', 0, grade);
  run(v, 1, []);
  assert.equal(v.speed, 0);
  run(v, 0.8, ['w']);
  assert.ok(v.speed > 1, 'Hill start failed');
}
const v = start('V02', 11);
let stopped = 0;
for (let i = 0; i < 240; i++) {
  run(v, 1 / 60, ['s']);
  if (v.speed === 0) stopped++;
  if (v.speed < 0) break;
}
assert.ok(v.speed < 0 && stopped >= 10, 'No pause between forward and reverse');
start('V02', 15);
run(v, 4, ['cruise', 'arrowup']);
assert.ok(Math.abs(v.speed - 15) < 0.35, 'Cruise failed to maintain speed');
console.log('Slope gravity, hill hold, reversing and cruise passed.');

const { roadStep, waterStep, controlsFor, STEP, tireMaterial } = await import('../src/dynamics.js');
const brake = controlsFor(new Set([' ']));
function brakingRun(type, surface) {
  const car = start(type, 50 / 3.6);
  car.surface = surface;
  [car.motion.frontGrip, car.motion.rolling] = tireMaterial(type, surface);
  car.motion.rearGrip = car.motion.frontGrip;
  let d = 0;
  for (let i = 0; i < 1200 && car.speed > 0; i++) {
    const u = car.speed;
    roadStep(car, brake);
    d += 0.5 * (u + car.speed) * STEP;
  }
  assert.equal(car.speed, 0);
  return +d.toFixed(2);
}
for (const type of ['V02', 'V05']) {
  const values = ['asphalt', 'paving', 'gravel', 'earth'].map((surface) => brakingRun(type, surface));
  console.log(type, '50 km/h stop, metres on asphalt, paving, gravel, earth', values);
  assert.ok(values.every((d, i) => !i || d > values[i - 1]));
}
start('V02', 13);
run(v, 0.65, ['a']);
const normalTurn = v.yaw;
const rear = v.runningGear.wheels.at(-1),
  original = rear.rotation.x;
start('V02', 13);
run(v, 0.65, ['a', 'x']);
assert.ok(v.yaw > normalTurn + 0.09 && rear.rotation.x === original, 'Rear brake did not break traction');
run(v, 4, [' ']);
assert.ok(Math.hypot(v.speed, v.motion.lateral) < 0.01, 'Skid did not stop');
const boat = start('V06');
const helm = controlsFor(new Set(['a']));
for (let i = 0; i < 120; i++) waterStep(boat, helm);
assert.equal(boat.motion.yawRate, 0);
boat.speed = 8;
for (let i = 0; i < 60; i++) waterStep(boat, helm);
assert.ok(boat.motion.yawRate > 0.1 && boat.motion.lateral < -0.1 && boat.speed < 8, 'Boat rudder or drag');
for (let i = 0; i < 360; i++) waterStep(boat, brake);
assert.equal(boat.speed, 0);
console.log('Surface grip, rear-wheel lock, skid recovery, water drag and rudder passed.');
