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

// Steering response-time, turning-radius, short-tap and 72 km/h lane-change checks.
// Yaw 50% and 90% are defined as percentages of the settled yaw rate (last 0.5 s of a 3 s hold).
function prepAsphalt(type, speedMs) {
  const car = start(type, speedMs);
  car.surface = 'asphalt';
  [car.motion.frontGrip, car.motion.rolling] = tireMaterial(type, 'asphalt');
  car.motion.rearGrip = car.motion.frontGrip;
  car.motion.cruise = speedMs;
  return car;
}
const steerLimits = {
  V01: { r18: 4.6, r50: 24.0, w50: 65, w90: 195, y50: 170, y90: 360, revZero: 165, rev90: 400, lcMin: 2.2 },
  V02: { r18: 3.2, r50: 24.7, w50: 50, w90: 135, y50: 135, y90: 280, revZero: 140, rev90: 360, lcMin: 2.2 },
  V03: { r18: 4.7, r50: 40.0, w50: 55, w90: 160, y50: 145, y90: 300, revZero: 140, rev90: 360, lcMin: 1.2 },
  V04: { r18: 6.3, r50: 32.0, w50: 85, w90: 255, y50: 215, y90: 490, revZero: 200, rev90: 560, lcMin: 1.2 },
  V05: { r18: 3.4, r50: 24.9, w50: 50, w90: 135, y50: 135, y90: 280, revZero: 140, rev90: 360, lcMin: 2.2 },
};
const responseRows = [];
const w90At50 = {};
for (const type of ['V01', 'V02', 'V03', 'V04', 'V05']) {
  const lim = steerLimits[type];
  // 1. Turning radius at 18 km/h (5 m/s) and step response + turning radius at 50 km/h (14 m/s)
  const radii = {};
  let step50;
  for (const speedMs of [5, 14]) {
    const car = prepAsphalt(type, speedMs);
    const inp = controlsFor(new Set(['cruise', 'a']));
    const trace = [];
    for (let i = 1; i <= 360; i++) {
      roadStep(car, inp);
      trace.push({
        t: i * STEP * 1000,
        ang: car.motion.roadAngle,
        r: car.motion.yawRate,
        lat: car.motion.lateral,
        spd: car.speed,
      });
    }
    const tail = trace.slice(-60);
    const settledYaw = tail.reduce((s, x) => s + x.r, 0) / tail.length;
    const settledAng = tail.reduce((s, x) => s + x.ang, 0) / tail.length;
    const settledSpd = tail.reduce((s, x) => s + x.spd, 0) / tail.length;
    const peakYaw = Math.max(...trace.map((x) => x.r));
    const maxSlipDeg = Math.max(
      ...trace.map((x) => Math.abs((Math.atan2(x.lat, Math.max(0.5, x.spd)) * 180) / Math.PI)),
    );
    const find = (fn) => {
      const s = trace.find(fn);
      return s ? Math.round(s.t) : Infinity;
    };
    const radiusM = settledSpd / Math.abs(settledYaw);
    radii[speedMs] = +radiusM.toFixed(1);
    if (speedMs === 5) {
      assert.ok(radiusM <= lim.r18, `${type} 18 km/h turning radius ${radiusM.toFixed(1)} m > ${lim.r18} m`);
    } else {
      const w50 = find((x) => x.ang >= 0.5 * settledAng);
      const w90 = find((x) => x.ang >= 0.9 * settledAng);
      const y50 = find((x) => x.r >= 0.5 * settledYaw);
      const y90 = find((x) => x.r >= 0.9 * settledYaw);
      assert.ok(radiusM <= lim.r50, `${type} 50 km/h turning radius ${radiusM.toFixed(1)} m > ${lim.r50} m`);
      assert.ok(maxSlipDeg < 6, `${type} excessive slip at 50 km/h: ${maxSlipDeg.toFixed(1)}°`);
      assert.ok(peakYaw / settledYaw < 1.2, `${type} yaw overshoot ${(peakYaw / settledYaw).toFixed(2)}`);
      assert.ok(w50 <= lim.w50 && w90 <= lim.w90, `${type} wheel lag ${w50}/${w90} ms`);
      assert.ok(y50 <= lim.y50 && y90 <= lim.y90, `${type} yaw lag ${y50}/${y90} ms`);
      w90At50[type] = w90;
      step50 = { w50, w90, y50, y90 };
    }
  }
  // 2. Left-to-right reversal at 50 km/h
  const revCar = prepAsphalt(type, 14);
  const leftC = controlsFor(new Set(['cruise', 'a'])),
    rightC = controlsFor(new Set(['cruise', 'd']));
  for (let i = 0; i < 240; i++) roadStep(revCar, leftC);
  const revTrace = [];
  for (let i = 1; i <= 360; i++) {
    roadStep(revCar, rightC);
    revTrace.push({ t: i * STEP * 1000, r: revCar.motion.yawRate });
  }
  const revSettled = revTrace.slice(-60).reduce((s, x) => s + x.r, 0) / 60;
  const revZero = Math.round(revTrace.find((x) => x.r <= 0)?.t ?? Infinity);
  const rev90 = Math.round(revTrace.find((x) => x.r <= 0.9 * revSettled)?.t ?? Infinity);
  assert.ok(revZero <= lim.revZero && rev90 <= lim.rev90, `${type} L->R reversal ${revZero}/${rev90} ms`);

  // 3. Short 60 ms key taps at 50 and 72 km/h (responsive, not twitchy, settles cleanly)
  let tap72Deg = 0;
  for (const speedMs of [14, 20]) {
    const tapCar = prepAsphalt(type, speedMs);
    const tapIn = controlsFor(new Set(['cruise', 'a'])),
      holdIn = controlsFor(new Set(['cruise']));
    let heading = 0;
    for (let i = 0; i < Math.round(0.06 / STEP); i++) {
      roadStep(tapCar, tapIn);
      heading += tapCar.motion.yawRate * STEP;
    }
    const afterTapAng = Math.abs(tapCar.motion.roadAngle);
    let settleMs = Infinity;
    for (let i = 1; i <= 180; i++) {
      roadStep(tapCar, holdIn);
      heading += tapCar.motion.yawRate * STEP;
      if (
        settleMs === Infinity &&
        Math.abs(tapCar.motion.roadAngle) <= 0.1 * afterTapAng &&
        Math.abs(tapCar.motion.yawRate) < 0.05
      ) {
        settleMs = Math.round(i * STEP * 1000);
      }
    }
    const deg = (heading * 180) / Math.PI;
    const [lo, hi, maxSettle] = speedMs === 14 ? [0.8, 3.2, 260] : [0.5, 2.5, 240];
    assert.ok(deg >= lo && deg <= hi, `${type} 60ms tap@${Math.round(speedMs * 3.6)}km/h: ${deg.toFixed(1)}°`);
    assert.ok(settleMs <= maxSettle && Math.abs(tapCar.motion.yawRate) < 0.01, `${type} tap settle ${settleMs}ms`);
    if (speedMs === 20) tap72Deg = +deg.toFixed(1);
  }

  // 4. 72 km/h lane change (0.55 s left -> 0.55 s right -> 1.5 s settle)
  const lcCar = prepAsphalt(type, 20);
  const lcL = controlsFor(new Set(['w', 'shift', 'a'])),
    lcR = controlsFor(new Set(['w', 'shift', 'd'])),
    lc0 = controlsFor(new Set(['w', 'shift']));
  let latShift = 0,
    lcYaw = 0,
    lcSlip = 0;
  for (const [sec, inp] of [
    [0.55, lcL],
    [0.55, lcR],
    [1.5, lc0],
  ]) {
    for (let i = 0; i < Math.round(sec / STEP); i++) {
      roadStep(lcCar, inp);
      lcYaw += lcCar.motion.yawRate * STEP;
      latShift += (lcCar.speed * Math.sin(lcYaw) + lcCar.motion.lateral * Math.cos(lcYaw)) * STEP;
      lcSlip = Math.max(
        lcSlip,
        Math.abs((Math.atan2(lcCar.motion.lateral, Math.max(0.5, lcCar.speed)) * 180) / Math.PI),
      );
    }
  }
  const lcEndDeg = Math.abs((lcYaw * 180) / Math.PI);
  assert.ok(latShift >= lim.lcMin, `${type} 72 km/h lane change shift ${latShift.toFixed(2)} m < ${lim.lcMin} m`);
  assert.ok(lcEndDeg <= 3.0 && lcSlip < 6 && Math.abs(lcCar.motion.yawRate) < 0.01, `${type} 72 km/h LC unstable`);

  responseRows.push({
    type,
    r18m: radii[5],
    r50m: radii[14],
    w50ms: step50.w50,
    w90ms: step50.w90,
    y50ms: step50.y50,
    y90ms: step50.y90,
    revZeroMs: revZero,
    tap72Deg,
    lc72m: +latShift.toFixed(2),
  });
}
// Heavier classes must have visibly heavier racks than agile compacts.
assert.ok(w90At50.V04 > w90At50.V01 && w90At50.V01 > w90At50.V02, 'Heavy rack class separation');

// 5. Boat helm response at 29 km/h (8 m/s): responsive yet distinctly nautical.
const bCar = start('V06', 8);
const bTrace = [];
for (let i = 1; i <= 360; i++) {
  bCar.speed = 8;
  waterStep(bCar, helm);
  bTrace.push({ t: i * STEP * 1000, ang: bCar.steerAngle, r: bCar.motion.yawRate });
}
const bYaw = bTrace.slice(-60).reduce((s, x) => s + x.r, 0) / 60;
const bW90 = Math.round(bTrace.find((x) => x.ang >= 0.9)?.t ?? Infinity);
const bY50 = Math.round(bTrace.find((x) => x.r >= 0.5 * bYaw)?.t ?? Infinity);
const bY90 = Math.round(bTrace.find((x) => x.r >= 0.9 * bYaw)?.t ?? Infinity);
assert.ok(bW90 <= 420 && bY50 >= 250 && bY50 <= 440 && bY90 <= 1050, `V06 helm lag ${bW90}/${bY50}/${bY90} ms`);
console.table(responseRows);
console.log('Steering response, turning radius, short taps, 72 km/h lane change and boat helm passed.');
