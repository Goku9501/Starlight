// Use the shipped garment meshes, including their actual skin weights.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Vector3 } from 'three';
import { residentDetail } from '../src/lod.js';
import { fitFabric } from '../src/fabric.js';
import { createLocomotion } from '../src/locomotion.js';

const outfits = [];
for (const { file } of JSON.parse(fs.readFileSync('ASSET_MANIFEST.json')).characters) {
  const id = file.slice(11, 14);
  if (!['C11', 'C14', 'C17'].includes(id)) continue;
  const bytes = fs.readFileSync(file);
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  );
  const model = clone(scene);
  let mesh;
  model.traverse((o) => {
    if (o.material?.userData.drape) mesh = o;
  });
  const [first, end] = mesh.material.userData.drape;
  const rest = mesh.geometry.attributes.position;
  const original = rest.array.slice();
  const pose = createLocomotion(model, id);
  const drape = fitFabric(model);
  const detail = residentDetail(model);
  const { position, normal } = mesh.geometry.attributes;
  assert.notEqual(position, rest);
  assert.ok(first > 0 && end < rest.count);
  const v = new Vector3();
  function inspect() {
    let deflection = 0,
      lowest = Infinity;
    model.updateMatrixWorld(true);
    for (let i = first; i < end; i++) {
      v.fromBufferAttribute(normal, i);
      assert.ok(Math.abs(v.length() - 1) < 0.01, id + ' invalid garment normal');
      mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
      assert.ok(Number.isFinite(v.x + v.y + v.z));
      lowest = Math.min(lowest, v.y);
      deflection = Math.max(deflection, Math.abs(position.getZ(i) - rest.getZ(i)));
    }
    assert.ok(lowest > 0, id + ' below ground');
    return deflection;
  }
  let running = 0;
  for (const speed of [0, 1.9, 5.6]) {
    for (let k = 0; k < 60; k++) {
      pose(1 / 60, speed);
      if (k % 2 === 0) {
        const d = inspect();
        if (speed > 5) running = Math.max(running, d);
      }
    }
  }
  assert.ok(running > 0.04);
  for (let k = 0; k < 24; k++) pose(1 / 60, 3, false, 3 - k * 0.25);
  inspect();
  for (let k = 0; k < 20; k++) {
    pose(1 / 60, 5.6, true, 0, 0.76);
    inspect();
  }
  pose.reset();
  for (const side of ['_L', '_R']) {
    model.getObjectByName('Hip' + side).rotation.x = -1.36;
    model.getObjectByName('Knee' + side).rotation.x = 1.36;
  }
  drape(1 / 60, 1);
  const seated = inspect();
  assert.ok(seated > 0.18);
  const distant = { position: new Vector3(40, 1, 0) };
  detail(distant);
  const reduced = mesh.geometry.attributes.position;
  assert.ok(reduced.count < rest.count);
  const lap = reduced.array.slice();
  pose.reset();
  detail(distant);
  assert.ok(
    reduced.array.some((v, i) => Math.abs(v - lap[i]) > 0.1),
    id + ' frozen garment on distant mesh',
  );
  detail({ position: new Vector3(4, 2, 0) });
  assert.equal(mesh.geometry.attributes.position, position);
  assert.deepEqual(rest.array, original);
  assert.deepEqual(position.array.subarray(0, first * 3), original.subarray(0, first * 3));
  assert.deepEqual(position.array.subarray(end * 3), original.subarray(end * 3));
  console.log(id, 'garment vertices', end - first, 'max forward/back displacement in m', { running, seated });
  outfits.push(id);
}
assert.deepEqual(outfits, ['C11', 'C14', 'C17']);
