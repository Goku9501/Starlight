import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createVehicleSystem, VEHICLE_SPECS } from '../src/vehicles.js';
import { createCollisionWorld } from '../src/collision.js';
import { damageAt, damageShaders } from '../src/damage.js';
import { release } from '../src/rigid.js';
import { STEP } from '../src/dynamics.js';

// Load the same panels, wheel splits and door clips as the game.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
const gltfCache = new Map();
for (const { file, kind } of Object.values(VEHICLE_SPECS)) {
  if (kind !== 'land') continue;
  const b = fs.readFileSync(file);
  gltfCache.set(file, new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''));
}
const physics = createCollisionWorld({ group: new T.Group(), turbineRotors: [] }, new T.Group());
const fleet = createVehicleSystem({
  scene: new T.Scene(),
  camera: new T.PerspectiveCamera(),
  controls: { target: new T.Vector3() },
  physics,
  gltfCache,
});
await fleet.spawnFleet();
function add(geometry, x, y, z, angle = 0) {
  const matrix = new T.Matrix4().makeRotationX(angle).setPosition(x, y, z);
  physics.register('TestGeometry', [matrix], [{ mesh: { geometry }, matrices: [matrix] }]);
}
const base = 110;
add(new T.PlaneGeometry(200, 220), 0, base, 0, -Math.PI / 2);
function ramp(x, width, slope) {
  add(
    new T.PlaneGeometry(width, 10 * Math.hypot(1, slope)),
    x,
    base + 5 * slope,
    -40 + 29,
    -Math.PI / 2 - Math.atan(slope),
  );
}
ramp(0, 5, 0.16);
ramp(-60.85, 1.64, 0.29);
add(new T.BoxGeometry(6, 2, 0.3), -30, base + 1, -10);
function stage(type, x, speed = 0, z = -40) {
  const v = fleet.vehicles.find((v) => v.type === type);
  assert.ok(fleet.restore({ id: v.id, x, y: base, z, yaw: 0 }), 'Start obstructed ' + type);
  fleet.service('k');
  v.speed = speed;
  return v;
}
const throttle = new Set(['w', 'shift']),
  neutral = new Set(),
  brake = new Set([' ']);
function tick(keys = neutral, dt = STEP) {
  fleet.update(dt, keys, null, false);
}
const worldUp = new T.Vector3(0, 1, 0);
function up(v) {
  return worldUp.clone().applyQuaternion(v.root.quaternion).y;
}
function jump(type, x, speed = 0, z = -40) {
  const v = stage(type, x, speed, z);
  let minUp = 1,
    peak = 0,
    air = 0,
    impact = 0,
    left = false;
  for (let i = 0; i < 1500; i++) {
    tick(left ? neutral : throttle);
    const b = v.motion.free;
    if (!b && left) break;
    if (!b) continue;
    left = true;
    minUp = Math.min(minUp, up(v));
    peak = Math.max(peak, b.gap);
    air = Math.max(air, b.air);
    impact = Math.max(impact, v.impact);
    assert.ok(Number.isFinite(b.centre.y) && Math.abs(b.q.length() - 1) < 1e-8);
    if (b.asleep) break;
  }
  console.log(
    type,
    'peak',
    peak.toFixed(2),
    'air',
    air.toFixed(3),
    'up',
    minUp.toFixed(3),
    'impact',
    impact.toFixed(2),
    fleet.getDrivingInfo().state,
  );
  return { v, peak, air, minUp, impact };
}
for (const type of ['V01', 'V02', 'V03', 'V04', 'V05']) {
  const { v, peak, air, minUp } = jump(type, 0, 11);
  assert.ok(peak > 0.8 && air > 0.34 && minUp > 0.7 && !v.motion.free, 'Jump and land ' + type);
  // Clear the test lane without moving other vehicles.
  stage(type, 45 + Number(type.slice(1)) * 6, 0, 28);
}
// The approach speed changes the outcome. One run completes the roll
// and the other settles on the side, requiring deliberate recovery.
const tumble = jump('V01', -60);
assert.ok(tumble.minUp < -0.8 && up(tumble.v) > 0.95 && !tumble.v.motion.free);
const { v: van } = jump('V01', -60, 0, -42);
assert.equal(fleet.getDrivingInfo().state, 'overturned');
const rest = van.root.position.clone(),
  oldDamage = van.damage.level;
for (let i = 0; i < 120; i++) tick(throttle);
assert.ok(van.root.position.equals(rest) && van.speed === 0);
assert.equal(fleet.exitVehicle(), null);
fleet.service('v');
assert.ok(up(van) > 0.99 && !van.motion.free && van.damage.level === oldDamage);
fleet.service('k');
assert.ok(!van.damage);
console.log('Split ramp, stable side rest, exit lock and recovery passed.');

// Controlled drop onto the roof and a rebound. No throttle torque in air.
const car = stage('V02', -80);
car.root.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI);
car.root.position.y = base + 4;
release(car, 0);
fleet.stopVehicle();
assert.ok(car.motion.free);
for (let i = 0; i < 650; i++) tick(throttle);
assert.ok(up(car) < -0.95 && car.motion.free?.asleep && car.damage.parts.size > 0);
const damagedRoof = car.damage.level;
assert.ok(damagedRoof > 0 && car.root.position.y > base + 1.23);
fleet.service('v');
assert.equal(car.damage.level, damagedRoof);
fleet.service('k');
assert.ok(up(car) > 0.99 && !car.damage);
console.log('Inverted impact, roof deformation, sleep and repair passed.');

// Compare trajectories through takeoff, apex, descent and suspension settling.
function flight(hz, keys) {
  const v = stage('V05', 0, 17);
  const values = [];
  for (let i = 1; i <= 4 * hz; i++) {
    const airborneInput = i > hz * 2.5 && i <= hz * 2.75;
    if (airborneInput) assert.ok(v.motion.free?.air > 0);
    tick(airborneInput ? keys : neutral, 1 / hz);
    if ((i * 4) % hz === 0)
      values.push([
        v.root.position.y,
        v.root.position.z,
        v.motion.vertical,
        v.speed,
        v.motion.lateral,
        v.yaw,
        up(v),
        v.damage?.level || 0,
      ]);
  }
  const heights = values.map((r) => r[0]);
  assert.ok(Math.max(...heights) > base + 1.7 && !v.motion.free);
  return values;
}
const reference = flight(120, neutral);
for (const hz of [20, 24, 60, 120, 144]) {
  const actual = flight(hz, new Set(['w', 'x', 'a', ' ']));
  actual.forEach((row, i) =>
    row.forEach((n, j) =>
      assert.ok(
        Math.abs(n - reference[i][j]) < 1e-6,
        'trajectory divergence at ' + [hz, i, j, n, reference[i][j]],
      ),
    ),
  );
}
console.log('Air controls and fixed-step trajectory at 20, 24, 60, 120 and 144 Hz passed.');

// Hold the accelerator against a barrier. Only the first impact should
// increase damage. Opening the door and getting back in must retain it.
stage('V02', -30);
const peer = fleet.vehicles.find((v) => v !== car && v.type === car.type);
const sibling = peer.cabin.panels.map((o) => o.geometry.attributes.position.array.slice());
const originals = car.cabin.panels.map((o) => [o.geometry, o.material]);
const prepared = new Set(damageShaders([car, peer]).children.map((mesh) => mesh.material));
assert.ok(prepared.size > 0);
for (const material of prepared) {
  assert.ok(material.vertexColors);
  material.addEventListener('dispose', () => assert.fail('Repair disposed a shared paint shader'));
}
const prior = car.cabin.doorFor(1);
for (let i = 0; i < 600 && !car.damage; i++) tick(throttle);
assert.ok(car.damage?.parts.size > 0 && car.root.position.z < -11.5);
const { level, parts } = car.damage;
let dent = 0,
  back = 0;
for (const [mesh, original] of parts) {
  assert.ok(original.material.vertexColors || prepared.has(mesh.material));
  assert.notEqual(mesh.geometry.attributes.position, original.geometry.attributes.position);
  assert.notEqual(mesh.geometry.attributes.color, original.geometry.attributes.color);
  const a = mesh.geometry.attributes.position,
    b = original.geometry.attributes.position;
  for (let i = 0; i < a.count; i++) {
    dent = Math.max(dent, b.getZ(i) - a.getZ(i));
    if (b.getZ(i) < 0) back = Math.max(back, Math.abs(a.getZ(i) - b.getZ(i)));
  }
}
assert.ok(dent > 0.18 && dent < 0.47 && back === 0);
for (let i = 0; i < 120; i++) tick(throttle);
assert.equal(car.damage.level, level);
const broken = car.cabin.panels.map((o) => o.geometry);
const door = car.cabin.doorFor(1);
assert.notEqual(door, prior);
door.open(1);
door.open(0);
fleet.exitVehicle(true);
fleet.enterVehicle(car);
broken.forEach((g, i) => assert.equal(car.cabin.panels[i].geometry, g));
peer.cabin.panels.forEach((o, i) => assert.deepEqual(o.geometry.attributes.position.array, sibling[i]));
const start = car.root.position.z;
for (let i = 0; i < 70; i++) tick(new Set(['s']));
assert.ok(car.root.position.z < start - 0.12);
fleet.service('k');
assert.equal(car.damage.level, level, 'repair accepted while moving');
for (let i = 0; i < 100; i++) tick(brake);
fleet.service('k');
originals.forEach(([g, m], i) => {
  assert.equal(car.cabin.panels[i].geometry, g);
  assert.equal(car.cabin.panels[i].material, m);
});
assert.ok(!car.damage);
damageAt(car, 2, 'end');
assert.ok(!car.damage);
for (let i = 0; i < 10; i++) damageAt(car, 24, 'side', 1, 0);
assert.ok(car.damage.level <= 1 && car.damage.suspension <= 1);
for (const [mesh, { geometry }] of car.damage.parts) {
  const p = mesh.geometry.attributes.position,
    b = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    assert.ok(b.getX(i) - p.getX(i) < 0.19 && (b.getX(i) > 0 || p.getX(i) === b.getX(i)));
  }
}
console.log(
  'Frontal deformation',
  dent.toFixed(3),
  'm. Rear, sibling, door, reverse, repair and cumulative side limits passed.',
);

// A real airborne wall strike. Seed the drop above the road, then let
// the normal world sweeps and impact solver resolve the whole trajectory.
add(new T.BoxGeometry(8, 8, 0.25), -12, base + 4, -19);
const airCar = stage('V02', -12, 21, -26);
airCar.root.position.y = base + 2;
release(airCar, 0);
let farthest = -Infinity;
for (let i = 0; i < 300; i++) {
  tick(brake);
  farthest = Math.max(farthest, airCar.root.position.z);
}
assert.ok(farthest < -20 && !airCar.motion.free && airCar.damage.level > 0.25);
assert.ok(Math.abs(airCar.yaw) < 0.01);
assert.ok(Math.abs(airCar.root.position.y - base) < 0.01);
console.log('Square airborne wall impact, no tunnelling, spin or suspended wreck.');

// Coasting over a single low curb must remain within tire travel.
add(new T.BoxGeometry(4, 0.11, 0.3), -46, base + 0.055, -37);
const buggy = stage('V05', -46, 5);
const cruise = new Set(['w', 'cruise']);
for (let i = 0; i < 140; i++) {
  tick(cruise);
  assert.ok(!buggy.motion.free && !buggy.damage);
}
assert.ok(buggy.root.position.z > -36 && buggy.motion.cruise > 0);
console.log('Curb crossing under cruise passed.');
