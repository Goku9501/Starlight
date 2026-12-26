// One-time import from the original pack. Never use the finished assets as input.
import fs from 'node:fs';
import path from 'node:path';
import * as T from 'three';
const source = process.argv[2];
if (!source || fs.realpathSync(source) === process.cwd()) throw Error('Supply the original pack directory');
const manifest = JSON.parse(fs.readFileSync(path.join(source, 'ASSET_MANIFEST.json')));
const assets = [...manifest.characters, ...manifest.environment];
const round = (n) => +n.toFixed(3);
for (const asset of assets) {
  const src = fs.readFileSync(path.join(source, asset.file)),
    len = src.readUInt32LE(12);
  const doc = JSON.parse(src.toString('utf8', 20, 20 + len));
  if (doc.asset.extras?.aureliaFinish) throw Error('Already processed');
  const buffers = doc.bufferViews.map((v) =>
    src.subarray(len + 28 + (v.byteOffset || 0), len + 28 + (v.byteOffset || 0) + v.byteLength),
  );
  const read = (id) => {
    const a = doc.accessors[id],
      b = buffers[a.bufferView];
    const C = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    if (a.byteOffset || doc.bufferViews[a.bufferView].byteStride) throw Error('Expected tightly packed accessors');
    return new C(b.buffer, b.byteOffset, b.byteLength / C.BYTES_PER_ELEMENT);
  };
  function write(id, values, size) {
    const a = doc.accessors[id],
      out = new (read(id).constructor)(values);
    buffers[a.bufferView] = Buffer.from(out.buffer);
    a.count = out.length / size;
    if (a.min || a.max) {
      const bounds = Array.from({ length: size }, () => [Infinity, -Infinity]);
      out.forEach((v, i) => {
        let q = bounds[i % size];
        q[0] = Math.min(q[0], v);
        q[1] = Math.max(q[1], v);
      });
      a.min = bounds.map((b) => b[0]);
      a.max = bounds.map((b) => b[1]);
    }
  }
  const actor = Number(asset.file.match(/Characters\/C(\d+)/)?.[1]);
  let changed = false;
  for (const [part, p] of doc.meshes[0].primitives.entries()) {
    const attrs = p.attributes,
      indices = read(p.indices),
      pos = read(attrs.POSITION),
      norm = read(attrs.NORMAL);
    const clean = [],
      a = new T.Vector3(),
      b = a.clone(),
      c = a.clone(),
      avg = a.clone();
    for (let j = 0; j < indices.length; j += 3) {
      const i = indices[j],
        k = indices[j + 1],
        l = indices[j + 2];
      a.fromArray(pos, i * 3);
      b.fromArray(pos, k * 3)
        .sub(a)
        .cross(c.fromArray(pos, l * 3).sub(a));
      if (b.length() < 1e-12) {
        changed = true;
        continue;
      }
      avg
        .fromArray(norm, i * 3)
        .add(a.fromArray(norm, k * 3))
        .add(c.fromArray(norm, l * 3))
        .multiplyScalar(1 / 3);
      if (b.normalize().dot(avg) < -0.5) {
        clean.push(i, l, k);
        changed = true;
      } else clean.push(i, k, l);
    }
    if (actor >= 7 && part === 0) {
      // All new parts share the original matte draw, vertex colors and rigid joints.
      const data = Object.fromEntries(Object.entries(attrs).map(([name, id]) => [name, Array.from(read(id))]));
      const scale = doc.nodes[2].translation[1] / 0.18;
      const tint = (j) =>
        data.COLOR_0.slice(data.JOINTS_0.findIndex((n, i) => i % 4 === 0 && n === j)).slice(0, 3);
      const skin = tint(2),
        jacket = tint(9),
        boot = tint(5);
      const brass = [204, 131, 44],
        cloth = [218, 196, 149],
        seam = jacket.map((v) => Math.round(v * 0.52)),
        dark = [10, 6, 4];
      function partMesh(joint, clr, x, y, z, w, h, d, rz = 0) {
        const g = new T.SphereGeometry(1, 12, 8)
          .scale(w, h, d)
          .rotateZ(rz)
          .translate(x, y, z)
          .scale(scale, scale, scale);
        const start = data.POSITION.length / 3;
        data.POSITION.push(...g.attributes.position.array);
        data.NORMAL.push(...g.attributes.normal.array);
        data.TEXCOORD_0.push(...g.attributes.uv.array);
        for (let i = 0; i < g.attributes.position.count; i++) {
          data.COLOR_0.push(...clr, 255);
          data.JOINTS_0.push(joint, 0, 0, 0);
          data.WEIGHTS_0.push(255, 0, 0, 0);
        }
        for (const n of g.index.array) clean.push(n + start);
      }
      for (const side of [-1, 1]) {
        const arm = side === 1 ? 12 : 9,
          ankle = side === 1 ? 8 : 5;
        partMesh(2, skin, side * 0.129, 1.64, 0, 0.024, 0.037, 0.021);
        partMesh(2, [243, 232, 211], side * 0.048, 1.66, 0.133, 0.024, 0.024, 0.012);
        partMesh(2, dark, side * 0.046, 1.659, 0.143, 0.013, 0.018, 0.008);
        partMesh(2, [255, 255, 255], side * 0.046 - 0.004, 1.666, 0.15, 0.004, 0.005, 0.003);
        partMesh(2, dark, side * 0.049, 1.697, 0.124, 0.027, 0.006, 0.008, -side * 0.18);
        partMesh(2, [93, 25, 14], side * 0.014, 1.594, 0.134, 0.016, 0.004, 0.006, side * 0.18);
        partMesh(arm, jacket, side * 0.21, 1.424, 0, 0.077, 0.092, 0.078);
        partMesh(arm + 1, seam, side * 0.21, 0.965, 0, 0.053, 0.025, 0.055);
        partMesh(arm + 2, tint(11), side * 0.18, 0.886, 0.031, 0.021, 0.034, 0.022, -side * 0.3);
        partMesh(ankle - 1, tint(ankle - 2), side * 0.11, 0.481, 0, 0.081, 0.076, 0.077);
        partMesh(ankle, boot, side * 0.11, 0.093, 0.054, 0.061, 0.053, 0.082);
        partMesh(ankle, boot, side * 0.11, 0.065, 0.09, 0.064, 0.064, 0.088);
        partMesh(ankle, dark, side * 0.11, 0.019, 0.055, 0.068, 0.019, 0.128);
        for (let i = 0; i < 3; i++)
          partMesh(ankle, cloth, side * 0.11, 0.14, 0.038 + i * 0.028, 0.039, 0.005, 0.005);
        partMesh(1, cloth, side * 0.052, 1.438, 0.099, 0.026, 0.069, 0.016, -side * 0.75);
        partMesh(1, seam, side * 0.113, 1.3, 0.092, 0.039, 0.037, 0.013);
        partMesh(1, jacket, side * 0.113, 1.308, 0.097, 0.041, 0.025, 0.012);
        partMesh(1, brass, side * 0.113, 1.297, 0.108, 0.006, 0.006, 0.004);
      }
      partMesh(2, skin, 0, 1.627, 0.143, 0.017, 0.021, 0.018);
      partMesh(1, jacket, 0, 1.096, 0, 0.166, 0.079, 0.104);
      partMesh(0, brass, 0, 1.036, 0.11, 0.035, 0.021, 0.008);
      for (let i = 0; i < 4; i++) partMesh(1, brass, 0, 1.16 + i * 0.061, 0.111, 0.009, 0.009, 0.006);
      for (const [name, id] of Object.entries(attrs))
        write(id, data[name], { VEC2: 2, VEC3: 3, VEC4: 4 }[doc.accessors[id].type]);
      changed = true;
    }
    write(p.indices, clean, 1);
  }
  if (!changed) continue;
  let cursor = 0;
  const chunks = [];
  function pad(b, fill = 0) {
    return Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  }
  buffers.forEach((b, i) => {
    const v = doc.bufferViews[i];
    v.byteOffset = cursor;
    v.byteLength = b.length;
    const buf = pad(b);
    chunks.push(buf);
    cursor += buf.length;
  });
  doc.buffers[0].byteLength = cursor;
  doc.asset.extras = { ...doc.asset.extras, aureliaFinish: 1 };
  const json = pad(Buffer.from(JSON.stringify(doc)), 32),
    header = Buffer.from(src.subarray(0, 20)),
    bin = Buffer.from(src.subarray(20 + len, 28 + len));
  header.writeUInt32LE(28 + json.length + cursor, 8);
  header.writeUInt32LE(json.length, 12);
  bin.writeUInt32LE(cursor, 0);
  const out = Buffer.concat([header, json, bin, ...chunks]);
  const prim = doc.meshes[0].primitives;
  asset.triangles = prim.reduce((s, p) => s + doc.accessors[p.indices].count / 3, 0);
  asset.vertices = prim.reduce((s, p) => s + doc.accessors[p.attributes.POSITION].count, 0);
  asset.size_bytes = out.length;
  asset.size_kb = +(out.length / 1024).toFixed(1);
  if (actor >= 7) {
    const box = new T.Box3();
    for (const p of prim) {
      const a = doc.accessors[p.attributes.POSITION];
      box.expandByPoint(new T.Vector3(...a.min));
      box.expandByPoint(new T.Vector3(...a.max));
    }
    asset.dimensions_m = box.getSize(new T.Vector3()).toArray().map(round);
    asset.center_xz_m = [round((box.min.x + box.max.x) / 2), round((box.min.z + box.max.z) / 2)];
  }
  fs.writeFileSync(asset.file, out);
}
manifest.summary.total_active_3d_mib = +(assets.reduce((s, a) => s + a.size_bytes, 0) / 1048576).toFixed(2);
manifest.summary.art_notes[1] =
  'Full-resolution resident meshes retain the original rigs. The viewer switches to simplified meshes at distance.';
fs.writeFileSync('ASSET_MANIFEST.json', JSON.stringify(manifest, null, 2) + '\n');
