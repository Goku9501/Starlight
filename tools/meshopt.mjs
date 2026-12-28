// Serve a second representation of Aurelia's embedded GLBs. Source files stay
// usable by the editor, collision audits and clients without Meshopt support.
import { MeshoptEncoder } from 'meshoptimizer';

const ext = 'EXT_meshopt_compression';
const pad = (n) => (4 - (n % 4)) % 4;
export async function packGLB(file) {
  await MeshoptEncoder.ready;
  const len = file.readUInt32LE(12);
  const doc = JSON.parse(file.toString('utf8', 20, 20 + len));
  if (doc.buffers.length !== 1 || doc.buffers[0].uri || doc.extensionsUsed?.includes(ext)) return file;
  const bin = file.subarray(28 + len);
  const indices = new Set(doc.meshes.flatMap((m) => m.primitives.map((p) => p.indices)));
  const views = new Map();
  for (const [i, a] of doc.accessors.entries()) {
    views.set(a.bufferView, views.has(a.bufferView) ? null : { a, index: indices.has(i) });
  }
  const parts = [];
  let offset = 0,
    fallback = 0;
  for (const [i, view] of doc.bufferViews.entries()) {
    const start = view.byteOffset || 0;
    let data = bin.subarray(start, start + view.byteLength);
    const single = views.get(i);
    if (single && !view.byteStride && !single.a.byteOffset && !single.a.sparse && !view.extensions) {
      const count = single.a.count;
      const stride = view.byteLength / count;
      // INDICES preserves even triangle corner order, needed by the seat,
      // wrist and garment ranges. Keep every attribute at source precision.
      if (single.index ? stride === 2 || stride === 4 : stride % 4 === 0 && stride <= 256) {
        const mode = single.index ? 'INDICES' : 'ATTRIBUTES';
        const bytes = MeshoptEncoder.encodeGltfBuffer(data, count, stride, mode);
        if (bytes.byteLength + 160 < data.byteLength) {
          view.extensions = {
            [ext]: {
              buffer: 0,
              byteOffset: offset,
              byteLength: bytes.byteLength,
              byteStride: stride,
              count,
              mode,
            },
          };
          view.buffer = 1;
          view.byteOffset = fallback;
          fallback += view.byteLength + pad(view.byteLength);
          data = bytes;
        }
      }
    }
    if (!view.buffer) view.byteOffset = offset;
    parts.push(data, Buffer.alloc(pad(data.length)));
    offset += data.length + pad(data.length);
  }
  if (!fallback) return file;
  (doc.extensionsUsed ??= []).push(ext);
  (doc.extensionsRequired ??= []).push(ext);
  doc.buffers = [{ byteLength: offset }, { byteLength: fallback, extensions: { [ext]: { fallback: true } } }];
  const json = Buffer.from(JSON.stringify(doc));
  const jsonSize = json.length + pad(json.length);
  const header = Buffer.from(file.subarray(0, 20));
  const binary = Buffer.alloc(8);
  header.writeUInt32LE(28 + jsonSize + offset, 8);
  header.writeUInt32LE(jsonSize, 12);
  binary.writeUInt32LE(offset);
  binary.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, json, Buffer.alloc(pad(json.length), 32), binary, ...parts]);
}
