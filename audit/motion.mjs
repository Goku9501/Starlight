import { createLocomotion } from '../src/locomotion.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
import fs from 'node:fs';
import assert from 'node:assert/strict';
for (const { file } of JSON.parse(fs.readFileSync('ASSET_MANIFEST.json')).characters) {
  const b = fs.readFileSync(file);
  const { scene: s } = await new GLTFLoader().parseAsync(
    b.buffer.slice(b.byteOffset, b.byteOffset + b.length),
    '',
  );
  const id = file.slice(11, 14);
  const v = new T.Vector3(),
    sole = [];
  s.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    let p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.025) sole.push([o, i]);
  });
  const pose = createLocomotion(s, id);
  const minHeight = () => {
    s.updateMatrixWorld(true);
    let y = Infinity;
    for (const [obj, i] of sole) y = Math.min(y, obj.getVertexPosition(i, v).applyMatrix4(obj.matrixWorld).y);
    return y;
  };
  const samples = [];
  for (const speed of [0, 1.92, 5.6]) {
    for (let i = 0; i < 60; i++) pose(1 / 60, speed);
    let low = 1,
      high = -1,
      bend = 0;
    for (let i = 0; i < 60; i++) {
      pose(1 / 60, speed);
      const y = minHeight();
      low = Math.min(low, y);
      high = Math.max(high, y);
      bend = Math.max(bend, s.getObjectByName('Knee_L').rotation.x);
    }
    samples.push([low, high, bend].map((x) => +x.toFixed(3)));
  }
  console.log(id, ...samples);
  const [idle, walk, run] = samples;
  assert.ok(
    Math.abs(idle[0]) < 0.01 && Math.abs(walk[0]) < 0.01 && Math.abs(walk[1]) < 0.01,
    id + ' planted foot',
  );
  assert.ok(run[0] > -0.012 && run[1] > 0.02 && run[2] > walk[2] + 0.4, id + ' running flight and knee flexion');
  for (let i = 0; i < 12; i++) pose(1 / 60, 3, false, 3);
  assert.ok(minHeight() > 0.025, id + ' airborne tuck');
  for (let i = 0; i < 60; i++) pose(1 / 60, 0);
  assert.ok(Math.abs(minHeight()) < 0.01, id + ' landing');
  assert.equal(
    samples.every((s) => s.every(Number.isFinite)),
    true,
  );
}
