import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { VEHICLE_SPECS } from '../src/vehicles.js';
import { installCabin } from '../src/cabin.js';
import { driverRig } from '../src/driver.js';

globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({ width: 1, height: 1 });
async function load(file) {
  const b = fs.readFileSync(file);
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')).scene;
}
const fleet = [];
for (const [type, { file }] of Object.entries(VEHICLE_SPECS)) {
  const root = await load(file);
  const cabin = installCabin(root, type);
  root.rotation.set(0.17, 1.67, -0.13);
  root.position.set(-300, 36, 140);
  for (const side of [-1, 1]) {
    const door = cabin.doorFor(side);
    if (!door) {
      assert.equal(type, 'V05');
      continue;
    }
    door.open(1);
    assert.ok(door.hinge.children.length > 2, type + ' door cut');
    door.open(0);
    assert.equal(door.hinge.parent, null);
  }
  fleet.push({ root, type, cabin, speed: 24 });
}
let worst = 0,
  which = '',
  contacts = 0,
  transitions = 0,
  floorError = 0;
for (const { file } of JSON.parse(fs.readFileSync('ASSET_MANIFEST.json')).characters) {
  const model = await load(file),
    id = file.slice(11, 14);
  const root = new T.Group();
  root.position.set(120, 20, -65);
  root.rotation.y = 2.5;
  root.add(model);
  const rig = driverRig(model, id, root, { reset() {} });
  const curling = new Set();
  const sole = [],
    point = new T.Vector3();
  model.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i += 5) if (p.getY(i) < 0.025) sole.push([o, i]);
  });
  assert.ok(sole.length);
  for (const car of fleet) {
    car.root.rotation.set(0.17, 1.67, -0.13);
    car.root.position.set(-300, 36, 140);
    car.steerAngle = 0;
    rig.attach(car);
    for (const angle of [-1, -0.5, 0, 0.5, 1]) {
      car.steerAngle = angle;
      rig.drive(car, 0.05);
      for (const [i, name] of ['Right palm', 'Left palm'].entries()) {
        const marker = model.getObjectByName(name);
        const curl = marker.getObjectByName('Curled grip');
        assert.ok(curl?.visible && Math.abs(curl.quaternion.length() - 1) < 1e-5);
        assert.equal(curl.morphTargetInfluences[0], 0);
        const hand = marker.getWorldPosition(new T.Vector3());
        const distance = hand.distanceTo(car.cabin.grips[i].getWorldPosition(new T.Vector3()));
        assert.ok(Number.isFinite(distance));
        if (distance > worst) {
          worst = distance;
          which = [id, car.type, name, angle].join(' ');
        }
        contacts++;
      }
    }
    // Sweep the transfer from a level surface in both directions, including
    // the plank height on the boat. Sample the original skinned shoe vertices.
    car.root.rotation.set(0, 0, 0);
    car.root.position.set(0, 0, 0);
    car.steerAngle = 0;
    const boat = car.cabin.spec.boat;
    for (const side of [-1, 1]) {
      const start = new T.Vector3(
        boat ? -0.18 : side * (VEHICLE_SPECS[car.type].halfW + 0.38),
        boat ? 0.51 : 0,
        boat ? -0.53 : 0,
      );
      const rotation = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), boat ? 0 : -side * 1.22);
      for (let frame = 0; frame <= 30; frame++) {
        rig.drive(car, 1 / 30, { start, t: frame / 30, side, rotation });
        for (const name of ['Right palm', 'Left palm']) {
          const grip = model.getObjectByName(name).getObjectByName('Curled grip');
          const weight = grip.morphTargetInfluences[0];
          if (grip.visible && weight > 0.05 && weight < 0.95) curling.add(name);
        }
        car.root.updateMatrixWorld(true);
        for (const [o, i] of sole) {
          const y = o.getVertexPosition(i, point).applyMatrix4(o.matrixWorld).y;
          floorError = Math.max(floorError, start.y - y);
        }
        transitions++;
      }
    }
    rig.attach(null);
    assert.equal(model.getObjectByName('Curled grip').visible, false);
    assert.equal(model.parent, root);
    assert.equal(model.scale.x, 1);
  }
  assert.equal(curling.size, 2, id + ' missing partial grip');
}
console.log('Grip contacts', contacts, 'max error m', worst, which);
assert.ok(worst < 0.001);
console.log('Boarding poses', transitions, 'max penetration m', floorError);
assert.equal(transitions, 18 * 6 * 2 * 31);
assert.ok(floorError < 0.006);
