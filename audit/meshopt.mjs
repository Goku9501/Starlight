import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { packGLB } from '../tools/meshopt.mjs';

await MeshoptDecoder.ready;
function parse(file) {
  assert.equal(file.readUInt32LE(8), file.length);
  const length = file.readUInt32LE(12);
  const doc = JSON.parse(file.toString('utf8', 20, 20 + length));
  const bin = file.subarray(28 + length);
  return {
    doc,
    read(i) {
      const v = doc.bufferViews[i],
        e = v.extensions?.EXT_meshopt_compression;
      if (!e) return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
      const decoded = Buffer.alloc(v.byteLength);
      MeshoptDecoder.decodeGltfBuffer(
        decoded,
        e.count,
        e.byteStride,
        bin.subarray(e.byteOffset, e.byteOffset + e.byteLength),
        e.mode,
      );
      return decoded;
    },
  };
}
const manifest = JSON.parse(readFileSync('ASSET_MANIFEST.json'));
let size = 0,
  compressed = 0,
  views = 0;
for (const { file } of [...manifest.characters, ...manifest.environment]) {
  const source = readFileSync(file);
  const packed = await packGLB(source);
  size += source.length;
  compressed += packed.length;
  const a = parse(source),
    b = parse(packed);
  for (const key of ['accessors', 'meshes', 'materials', 'skins', 'animations'])
    assert.deepEqual(b.doc[key], a.doc[key], file);
  for (const i of a.doc.bufferViews.keys()) {
    assert.ok(a.read(i).equals(b.read(i)), file + ' view ' + i);
    views++;
  }
}
assert.ok(compressed < size);
console.log('Meshopt lossless round trip passed for', views, 'views, bytes', size, 'to', compressed);
