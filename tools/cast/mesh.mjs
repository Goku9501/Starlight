// Studio coordinates are millimetres, Y up, character looking along +Z.
// All parts are baked into indexed, vertex-coloured primitives on one rig.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import fs from 'node:fs';
export const { sin, cos, PI } = Math,
  tau = 2 * PI,
  sides = [-1, 1],
  V = (...p) => new T.Vector3(...p);
export const rgb = (c) => (Array.isArray(c) ? c : new T.Color('#' + c).toArray().map((n) => 255 * n));
export const shade = (c, k) => rgb(c).map((n) => Math.min(255, n * k));
export const at = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export const brass = 'd29c52',
  iron = '3b3934',
  edge = '573827',
  hide = '845439',
  linen = 'ffedcd',
  steel = '979895',
  ink = '302828',
  jade = '389e96';
const attr = { POSITION: 3, NORMAL: 3, TEXCOORD_0: 2, COLOR_0: 4, JOINTS_0: 4, WEIGHTS_0: 4 };
export class Studio {
  constructor() {
    this.parts = Array.from({ length: 3 }, () =>
      Object.fromEntries([...Object.keys(attr), 'index'].map((k) => [k, []])),
    );
    this.transform = new T.Matrix4();
  }
  group(p, angles, fn) {
    const prev = this.transform;
    this.transform = prev
      .clone()
      .multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles)).setPosition(...p));
    fn();
    this.transform = prev;
  }
  add(geom, joint, color, mat = 0) {
    const dst = this.parts[mat],
      { position, normal, uv } = geom.attributes,
      base = dst.POSITION.length / 3;
    const v = V(),
      n = V(),
      c = typeof color === 'function' ? null : rgb(color);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(this.transform);
      n.fromBufferAttribute(normal, i).transformDirection(this.transform);
      const [a, b = a, w = 0] = typeof joint === 'function' ? joint(v, i) : [joint];
      const q = Math.round(T.MathUtils.clamp(w, 0, 1) * 255);
      dst.POSITION.push(v.x, v.y, v.z);
      dst.NORMAL.push(n.x, n.y, n.z);
      dst.TEXCOORD_0.push(uv.getX(i), uv.getY(i));
      dst.JOINTS_0.push(a, b, 0, 0);
      dst.WEIGHTS_0.push(255 - q, q, 0, 0);
      const [r, g, bl] = c || rgb(color(v, i));
      dst.COLOR_0.push(Math.round(r), Math.round(g), Math.round(bl), 255);
    }
    const ix = geom.index?.array;
    for (let i = 0; i < (ix?.length ?? position.count); i++) dst.index.push(base + (ix ? ix[i] : i));
  }
  // A swept oval profile. Rows contain height, width and depth radii, center X and Z.
  loft(j, c, rows, m = 0, N = 32, warp = null) {
    const pts = [],
      uv = [],
      ix = [];
    for (let i = 0; i < rows.length; i++) {
      const [y, w, d, x = 0, z = 0] = rows[i];
      for (let k = 0; k < N; k++) {
        const a = (tau * k) / N,
          p = V(x + w * sin(a), y, z + d * cos(a));
        if (warp) warp(p, a, i);
        pts.push(...p.toArray());
        uv.push(k / N, i / (rows.length - 1));
        let v = i * N + k,
          b = i * N + ((k + 1) % N);
        if (i) ix.push(v - N, b - N, v, v, b - N, b);
      }
    }
    for (const s of [0, rows.length - 1]) {
      const base = s * N;
      for (let k = 1; k < N - 1; k++) ix.push(base, base + k + (s ? 0 : 1), base + k + (s ? 1 : 0));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(ix);
    g.computeVertexNormals();
    this.add(g, j, c, m);
  }
  oval(j, c, p, r, m = 0, angles = [0, 0, 0], segments = 14) {
    this.add(
      new T.SphereGeometry(1, segments, Math.ceil(segments * 0.65))
        .scale(...r)
        .applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles)))
        .translate(...p),
      j,
      c,
      m,
    );
  }
  block(j, c, p, size, r = 3, m = 0, angles = [0, 0, 0]) {
    const geo = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size);
    const g = geo.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles))).translate(...p);
    this.add(g, j, c, m);
  }
  pipe(j, c, pts, r, m = 0, rad = 7, steps = 0) {
    const path = new T.CatmullRomCurve3(pts.map((p) => V(...p)));
    this.add(new T.TubeGeometry(path, steps || Math.max(2, (pts.length - 1) * 4), r, rad, false), j, c, m);
  }
  rod(j, c, a, b, r, r2 = r, m = 0, N = 16) {
    const dir = V(...b).sub(V(...a));
    this.add(
      new T.CylinderGeometry(r2, r, dir.length(), N)
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()))
        .translate(...at(a, b, 0.5)),
      j,
      c,
      m,
    );
  }
  ring(j, c, p, w, h, r, m = 0, angles = [0, 0, 0], N = 30) {
    const g = new T.TorusGeometry(w, r, 6, N)
      .scale(1, h / w, 1)
      .applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...angles)))
      .translate(...p);
    this.add(g, j, c, m);
  }
  band(j, c, y, w, d, h, x = 0, z = 0, m = 0) {
    this.loft(
      j,
      c,
      [
        [y - h / 2, w - 2, d - 2, x, z],
        [y - h * 0.32, w, d, x, z],
        [y + h * 0.32, w, d, x, z],
        [y + h / 2, w - 2, d - 2, x, z],
      ],
      m,
    );
  }
  // Convex front panels with a bevel and actual depth.
  panel(j, c, path, thick = 4, m = 0) {
    const shape = new T.Shape(path.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ExtrudeGeometry(shape, {
      depth: thick,
      bevelSize: 1.1,
      bevelThickness: 1,
      bevelSegments: 1,
    });
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let z = 0,
        sum = 0;
      for (const [x, y, h] of path) {
        const w = 1 / Math.max(0.01, (pos.getX(i) - x) ** 2 + (pos.getY(i) - y) ** 2);
        sum += w;
        z += h * w;
      }
      pos.setZ(i, pos.getZ(i) + z / sum);
    }
    geo.computeVertexNormals();
    this.add(geo, j, c, m);
  }
}
const refs = new Map();
export function readGLB(file) {
  const f = fs.readFileSync(file),
    len = f.readUInt32LE(12),
    doc = JSON.parse(f.toString('utf8', 20, 20 + len));
  const read = (id) => {
    const a = doc.accessors[id],
      b = doc.bufferViews[a.bufferView],
      C = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
    return new C(
      f.buffer,
      f.byteOffset + 28 + len + (b.byteOffset || 0) + (a.byteOffset || 0),
      a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type],
    );
  };
  return { doc, read };
}
// Copy only complete surfaces bound to a selected joint. Rebuild the index
// after morphing, preserving the original seams, material and UV islands.
export function fit(studio, ref, sourceJoint, joint, warp) {
  if (!refs.has(ref)) refs.set(ref, readGLB('Characters/C0' + ref + '.glb'));
  const { doc, read } = refs.get(ref);
  for (const p of doc.meshes[0].primitives) {
    const dst = studio.parts[p.material],
      data = Object.fromEntries(Object.entries(p.attributes).map(([k, id]) => [k, read(id)]));
    const ind = read(p.indices),
      ids = new Map(),
      vert = (i) => {
        if (ids.has(i)) return ids.get(i);
        const pos = V()
            .fromArray(data.POSITION, i * 3)
            .multiplyScalar(1000),
          norm = V().fromArray(data.NORMAL, i * 3);
        const col = warp(pos, norm, Array.from(data.COLOR_0.subarray(i * 4, i * 4 + 3)));
        const id = dst.POSITION.length / 3;
        dst.POSITION.push(...pos.toArray());
        dst.NORMAL.push(...norm.normalize().toArray());
        dst.COLOR_0.push(...col.map((v) => Math.round(Math.min(v, 255))), 255);
        dst.TEXCOORD_0.push(data.TEXCOORD_0[i * 2], data.TEXCOORD_0[i * 2 + 1]);
        const [j, k, w] = typeof joint === 'function' ? joint(pos) : [joint, 0, 0],
          weight = Math.round(255 * w);
        dst.JOINTS_0.push(j, k, 0, 0);
        dst.WEIGHTS_0.push(255 - weight, weight, 0, 0);
        ids.set(i, id);
        return id;
      };
    for (let k = 0; k < ind.length; k += 3) {
      const [a, b, c] = [ind[k], ind[k + 1], ind[k + 2]];
      if (
        data.JOINTS_0[a * 4] === sourceJoint &&
        data.JOINTS_0[b * 4] === sourceJoint &&
        data.JOINTS_0[c * 4] === sourceJoint
      )
        dst.index.push(vert(a), vert(b), vert(c));
    }
  }
}
export function exportResident(studio, entry, rig, scale) {
  const id = entry.file.slice(11, 14),
    name = entry.file.split('_')[1].split('.')[0];
  const g = {
    asset: { version: '2.0', generator: 'Aurelia character studio', extras: { aureliaFinish: true } },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: id, children: [1, 16] }],
    skins: [],
    meshes: [{ name, primitives: [] }],
    animations: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
    materials: [],
  };
  const chunks = [];
  let cursor = 0;
  function put(raw, type, size, componentType = 5126, bounds = false, normalized = false) {
    const C = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[componentType],
      arr = new C(raw);
    const a = { bufferView: g.bufferViews.length, type, componentType, count: arr.length / size };
    if (normalized) a.normalized = true;
    if (bounds) {
      a.min = Array(size).fill(Infinity);
      a.max = Array(size).fill(-Infinity);
      arr.forEach((n, i) => {
        const j = i % size;
        a.min[j] = Math.min(a.min[j], n);
        a.max[j] = Math.max(a.max[j], n);
      });
    }
    g.bufferViews.push({ buffer: 0, byteOffset: cursor, byteLength: arr.byteLength });
    const pad = (4 - (arr.byteLength % 4)) % 4;
    chunks.push(Buffer.from(arr.buffer), Buffer.alloc(pad));
    cursor += arr.byteLength + pad;
    return g.accessors.push(a) - 1;
  }
  let vertices = 0,
    triangles = 0;
  const bounds = new T.Box3(),
    v = V(),
    u = V(),
    n = V(),
    d = V(),
    q = V();
  for (const [material, part] of studio.parts.entries()) {
    if (!part.index.length) continue;
    const { POSITION: P, NORMAL: N, index: I } = part;
    const attributes = {};
    for (let i = 0; i < P.length; i++) P[i] = Math.fround((P[i] * scale) / 1000);
    for (let i = 0; i < P.length; i += 3) bounds.expandByPoint(v.fromArray(P, i));
    for (let i = 0; i < N.length; i += 3) {
      n.fromArray(N, i).normalize();
      if (!n.length()) n.set(0, 1, 0);
      n.toArray(N, i);
    }
    const index = [];
    let seatCount;
    for (let i = 0; i < I.length; i += 3) {
      if (i === part.seatEnd) seatCount = index.length;
      const a = I[i],
        b = I[i + 1],
        c = I[i + 2];
      v.fromArray(P, a * 3);
      u.fromArray(P, b * 3)
        .sub(v)
        .cross(d.fromArray(P, c * 3).sub(v));
      if (u.length() < 1e-12) continue;
      n.fromArray(N, a * 3)
        .add(q.fromArray(N, b * 3))
        .add(q.fromArray(N, c * 3));
      if (u.normalize().dot(n) < -1.49) index.push(a, c, b);
      else index.push(a, b, c);
    }
    for (const [k, size] of Object.entries(attr)) {
      const bytes = size === 4;
      attributes[k] = put(
        part[k],
        'VEC' + size,
        size,
        bytes ? 5121 : 5126,
        k === 'POSITION',
        bytes && k !== 'JOINTS_0',
      );
    }
    const [label, roughnessFactor, metallicFactor] = [
      ['Cloth and skin', 0.83, 0],
      ['Hardware', 0.42, 0.48],
      ['Glass and enamel', 0.22, 0.08],
    ][material];
    g.materials.push({
      name: id + ' ' + label,
      extras: { seatCount: seatCount ?? index.length, drape: part.drape },
      pbrMetallicRoughness: { roughnessFactor, metallicFactor },
    });
    g.meshes[0].primitives.push({
      attributes,
      indices: put(index, 'SCALAR', 1, P.length / 3 > 65535 ? 5125 : 5123),
      material: g.materials.length - 1,
    });
    vertices += P.length / 3;
    triangles += index.length / 3;
  }
  const ibm = [],
    joints = [];
  for (let i = 0; i < rig.length; i++) {
    const { name, parent, pos } = rig[i],
      node = { name, translation: pos.map((x, k) => ((x - (rig[parent]?.pos[k] || 0)) * scale) / 1000) };
    if (i) (g.nodes[parent + 1].children ??= []).push(i + 1);
    g.nodes.push(node);
    joints.push(i + 1);
    ibm.push(...new T.Matrix4().makeTranslation(...pos.map((x) => (-x * scale) / 1000)).elements);
  }
  g.nodes.push({ mesh: 0, skin: 0, name: id + '_Mesh' });
  g.skins.push({ name: id + '_Rig', skeleton: 1, joints, inverseBindMatrices: put(ibm, 'MAT4', 16) });
  const clip = { name: 'Walk_in_place', channels: [], samplers: [] };
  const input = put(rig[0].times, 'SCALAR', 1, 5126, true);
  for (const [i, bone] of rig.entries())
    for (const path of ['rotation', 'translation']) {
      if (!bone[path]) continue;
      const rot = path === 'rotation';
      const output = put(
        rot ? bone[path] : bone[path].map((x) => (x * scale) / 1000),
        rot ? 'VEC4' : 'VEC3',
        rot ? 4 : 3,
      );
      clip.channels.push({ sampler: clip.samplers.length, target: { node: i + 1, path } });
      clip.samplers.push({ input, output, interpolation: 'LINEAR' });
    }
  g.animations.push(clip);
  g.buffers = [{ byteLength: cursor }];
  const json = Buffer.from(JSON.stringify(g)),
    jl = (json.length + 3) & ~3;
  const hd = new Uint32Array([0x46546c67, 2, 28 + jl + cursor, jl, 0x4e4f534a]);
  const glb = Buffer.concat([
    Buffer.from(hd.buffer),
    json,
    Buffer.alloc(jl - json.length, 32),
    Buffer.from(new Uint32Array([cursor, 0x004e4942]).buffer),
    ...chunks,
  ]);
  const round = (x) => +x.toFixed(3);
  Object.assign(entry, {
    size_bytes: glb.length,
    size_kb: +(glb.length / 1024).toFixed(1),
    nodes: g.nodes.length,
    primitives: g.materials.length,
    materials: g.materials.length,
    triangles,
    vertices,
    dimensions_m: bounds.getSize(v).toArray().map(round),
    y_min_m: round(bounds.min.y),
    center_xz_m: bounds
      .getCenter(v)
      .toArray()
      .filter((_, i) => i !== 1)
      .map(round),
    joints: rig.map((b) => b.name),
  });
  fs.writeFileSync(entry.file, glb);
}
