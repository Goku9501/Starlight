import assert from 'node:assert/strict';
// Static glTF checks in mesh space, for Aurelia's indexed, embedded GLBs.
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';

const manifest = JSON.parse(readFileSync(new URL('../ASSET_MANIFEST.json', import.meta.url)));
const totals = { triangles: 0, tiny: 0, opposed: 0, missingUV: 0, nonUnit: 0, weightErrors: 0 };
for (const entry of [...manifest.characters, ...manifest.environment]) {
  const bytes = readFileSync(new URL('../' + entry.file, import.meta.url));
  const length = bytes.readUInt32LE(12);
  const doc = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  const counts = Object.fromEntries(Object.keys(totals).map((k) => [k, 0]));
  function read(id) {
    const a = doc.accessors[id];
    const view = doc.bufferViews[a.bufferView];
    const ArrayType = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[
      a.componentType
    ];
    const size = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    if (view.byteStride || a.sparse || !ArrayType || !size) throw Error('Unsupported accessor in ' + entry.file);
    const offset = bytes.byteOffset + length + 28 + (view.byteOffset || 0) + (a.byteOffset || 0);
    const data = new ArrayType(bytes.buffer, offset, size * a.count);
    if (!a.normalized) return data;
    return Float32Array.from(data, (v) => v / (2 ** (8 * ArrayType.BYTES_PER_ELEMENT) - 1));
  }
  for (const primitive of doc.meshes.flatMap((m) => m.primitives)) {
    const attr = primitive.attributes;
    const pos = read(attr.POSITION),
      normals = read(attr.NORMAL),
      index = read(primitive.indices);
    assert.ok(index.length % 3 === 0 && pos.every(Number.isFinite), entry.file);
    assert.ok(
      index.every((i) => i * 3 < pos.length),
      entry.file + ' index bounds',
    );
    if (attr.JOINTS_0 != null) {
      assert.ok(
        read(attr.JOINTS_0).every((i) => i < doc.skins[0].joints.length),
        entry.file + ' joint indices',
      );
    }
    if (attr.TEXCOORD_0 == null) counts.missingUV++;
    for (let j = 0; j < normals.length; j += 3) {
      const length = Math.hypot(normals[j], normals[j + 1], normals[j + 2]);
      if (!(Math.abs(length - 1) <= 0.01)) counts.nonUnit++;
    }
    if (attr.WEIGHTS_0 != null) {
      const w = read(attr.WEIGHTS_0);
      for (let j = 0; j < w.length; j += 4) {
        if (!(Math.abs(w[j] + w[j + 1] + w[j + 2] + w[j + 3] - 1) <= 0.001)) counts.weightErrors++;
      }
    }
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3(),
      avg = new Vector3();
    for (let j = 0; j < index.length; j += 3) {
      counts.triangles++;
      const i0 = index[j] * 3,
        i1 = index[j + 1] * 3,
        i2 = index[j + 2] * 3;
      a.fromArray(pos, i0);
      const face = b.fromArray(pos, i1).sub(a).cross(c.fromArray(pos, i2).sub(a));
      if (face.length() < 1e-12) {
        counts.tiny++;
        continue;
      }
      avg
        .fromArray(normals, i0)
        .add(a.fromArray(normals, i1))
        .add(c.fromArray(normals, i2))
        .multiplyScalar(1 / 3);
      if (face.normalize().dot(avg) < -0.5) counts.opposed++;
    }
  }
  console.log(entry.file, JSON.stringify(counts));
  for (const k in totals) totals[k] += counts[k];
}
console.log('Totals', totals);

for (const [metric, value] of Object.entries(totals)) {
  if (metric !== 'triangles') assert.equal(value, 0, metric);
}
