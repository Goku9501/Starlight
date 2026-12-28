// A one-second step from each reachable speed complements the free-running road and lane-change tests.
import assert from 'node:assert/strict';
import * as T from 'three';
import { createVehicleSystem, VEHICLE_SPECS } from '../src/vehicles.js';
import {
  controlsFor,
  resetDynamics,
  roadStep,
  waterStep,
  suspensionStep,
  STEP,
  tireMaterial,
} from '../src/dynamics.js';
import { losesSupport } from '../src/rigid.js';
import { installWheels } from '../src/wheels.js';

const input = (...keys) => controlsFor(new Set(keys));
const full = input('w', 'shift');
const deg = 180 / Math.PI;
// Per-class response ceilings in ms at 20/50/80 km/h. Also bound peak
// authority so reducing the peak cannot buy a passing response time.
const limits = {
  V01: [
    [490, 350, 280],
    [1.12, 0.65, 0.31],
  ],
  V02: [
    [540, 260, 280],
    [1.64, 0.63, 0.37],
  ],
  V03: [
    [340, 265, 270],
    [0.97, 0.37, 0.2],
  ],
  V04: [
    [505, 400],
    [0.78, 0.43],
  ],
  V05: [
    [630, 270, 275],
    [1.55, 0.63, 0.36],
  ],
  V06: [
    [800, 800],
    [0.4, 0.65],
  ],
};
const rows = [];
let holds = 0;
for (const [type, spec] of Object.entries(VEHICLE_SPECS)) {
  const boat = spec.kind === 'water';
  const step = boat ? waterStep : roadStep;
  const root = new T.Group();
  const v = { type, spec, root, runningGear: installWheels(root, type) };
  function ready(speed, surface = 'asphalt') {
    resetDynamics(v);
    v.speed = speed;
    const m = v.motion;
    m.ground = 0;
    [m.frontGrip, m.rolling] = tireMaterial(type, surface);
    m.rearGrip = m.frontGrip;
    return m;
  }
  ready(0);
  let top = 0;
  for (let i = 0; i < 90 / STEP; i++) {
    step(v, full);
    top = Math.max(top, v.speed * 3.6);
  }
  console.log(type, 'level top km/h', top.toFixed(2));
  const [times, minimumYaw] = limits[type];
  for (const [index, kmh] of [20, 50, 80].entries()) {
    assert.equal(kmh <= top, index < times.length, type + ' speed coverage changed');
    if (kmh > top) continue;
    const speed = kmh / 3.6;
    const m = ready(speed);
    const throttle = speed > spec.maxSpeed ? ['w', 'shift'] : ['cruise'];
    const left = input('a', ...throttle);
    const trace = [];
    let slip = 0,
      angle = 0,
      ay = 0,
      lift = false;
    // Use the actual cruise controller, or full throttle above the normal governor.
    for (let i = 0; i < 1 / STEP; i++) {
      step(v, left);
      trace.push(m.yawRate);
      if (!boat) {
        lift ||= !!losesSupport(v, 0);
        suspensionStep(m, 0);
        slip = Math.max(slip, Math.abs(v.drift) * deg);
        angle = Math.max(angle, m.roadAngle * deg);
        ay = Math.max(ay, Math.abs(m.ay));
      }
    }
    const peak = Math.max(...trace);
    const t90 = Math.round((trace.findIndex((r) => r >= 0.9 * peak) + 1) * STEP * 1000);
    rows.push({
      type,
      kmh,
      t90,
      peak: +peak.toFixed(3),
      angle: +angle.toFixed(2),
      slip: +slip.toFixed(2),
      ay: +ay.toFixed(2),
      lift,
    });
    const label = type + ' at ' + kmh + ' km/h';
    assert.ok(t90 <= times[index], label + ' slow yaw response ' + t90 + ' ms');
    assert.ok(peak >= minimumYaw[index], label + ' insufficient turn authority');
    assert.ok(!lift, label + ' wheel lift on level road');
    assert.ok(slip < (kmh === 20 ? 16 : 5), label + ' excessive sideslip');
    assert.ok(trace[0] > 0 && trace[0] < peak);
    const right = input('d', ...throttle);
    ready(speed);
    for (const yaw of trace) {
      step(v, right);
      assert.ok(Math.abs(v.motion.yawRate + yaw) < 1e-9);
    }
  }
  if (boat) continue;
  // Stress the same ground support and load-transfer code used by the fleet.
  // Include cruise re-engagement above its governor, which can brake in a turn.
  for (const surface of ['asphalt', 'earth', 'gravel', 'paving']) {
    for (const kmh of [14, 18, 20, 23, 25, 30, 40, 50, 60, 72, 80, 90, 100, 110, 120, 130]) {
      if (kmh > top) continue;
      for (const reverse of [false, true])
        for (const keys of [['cruise', 'a'], ['w', 'shift', 'a'], ['a'], ['w', 'a'], [' ', 'a']]) {
          const m = ready(kmh / 3.6, surface);
          const command = input(...keys);
          const label = [type, surface, kmh, reverse ? 'slalom' : 'hold', ...keys].join(' ');
          for (let i = 0; i < 4 / STEP; i++) {
            if (reverse && i && i % 72 === 0) command.steer *= -1;
            step(v, command);
            assert.equal(losesSupport(v, 0), false, label + ' lost wheel support');
            suspensionStep(m, 0);
            assert.ok(
              Math.abs(v.drift) * deg < (v.speed > 9 ? 9 : 35),
              label + ' excessive drift ' + v.drift * deg,
            );
          }
          holds++;
        }
    }
  }
}
console.table(rows);
console.log(holds, 'sustained turns and slaloms on four surfaces passed');

const camera = new T.PerspectiveCamera();
const controls = Object.assign(new T.EventDispatcher(), { target: new T.Vector3() });
const fleet = createVehicleSystem({
  scene: new T.Scene(),
  camera,
  controls,
  physics: {
    ground: () => 12,
    wet: () => false,
    occupied: () => false,
    distance: (_origin, _direction, limit) => limit,
    track() {},
  },
  gltfCache: new Map(
    Object.values(VEHICLE_SPECS).map(({ file }) => [file, Promise.resolve({ scene: new T.Group() })]),
  ),
});
await fleet.spawnFleet();
const ev = fleet.vehicles.find((v) => v.type === 'V02');
function stage() {
  ev.root.position.set(368, 12, -104);
  ev.yaw = Math.PI;
  fleet.enterVehicle(ev);
  ev.speed = 50 / 3.6;
}
const boom = new T.Vector3();
function heading() {
  boom.subVectors(controls.target, camera.position);
  return Math.atan2(boom.x, boom.z);
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
for (const hz of [20, 30, 60, 120, 144]) {
  stage();
  let lag = 0,
    min = Infinity;
  for (const [turn, duration] of [
    ['a', 0.5],
    ['d', 0.5],
    ['', 0.5],
  ]) {
    const keys = new Set(['cruise', turn]);
    for (let i = 0; i < duration * hz; i++) {
      fleet.update(1 / hz, keys, null, false);
      lag = Math.max(lag, Math.abs(wrap(ev.yaw - heading())) * deg);
      min = Math.min(min, boom.length());
      assert.equal(ev.motion.free, null);
    }
  }
  assert.ok(lag < 1 && min >= ev.spec.camDist, 'chase camera lag or collapse at ' + hz + ' Hz');
  console.log('Chase', hz, 'Hz, peak lag', lag.toFixed(2), 'degrees, shortest boom', min.toFixed(2), 'm');
}

// An orbit from directly in front must go around the cabin on return.
// Mouse control and the existing release delay must suppress auto-follow.
stage();
const cruise = new Set(['cruise']);
controls.dispatchEvent({ type: 'start' });
camera.position.set(controls.target.x, controls.target.y + 2, controls.target.z - ev.spec.camDist);
const manual = heading();
for (let i = 0; i < 90; i++) {
  if (i === 20) controls.dispatchEvent({ type: 'end' });
  fleet.update(1 / 60, cruise, null, false);
  assert.ok(Math.abs(wrap(heading() - manual)) < 1e-6);
}
let previous = heading();
for (let i = 0; i < 150; i++) {
  fleet.update(1 / 60, cruise, null, false);
  const current = heading();
  assert.ok(boom.length() >= ev.spec.camDist);
  assert.ok(Math.abs(wrap(current - previous)) <= 3.6 / 60 + 1e-6);
  previous = current;
}
assert.ok(Math.abs(wrap(previous - ev.yaw)) < 0.01);
console.log('Manual camera hold and 180-degree orbit return passed');
