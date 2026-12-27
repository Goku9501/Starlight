import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Vertex clustering for distance meshes. Use one representative per cell so
// skin indices, UVs and normalized vertex colors stay paired with the vertex.
function decimate(geo, cell, representatives) {
  const pos = geo.attributes.position,
    ix = geo.index.array.subarray(0, geo.drawRange.count);
  const ids = new Uint32Array(pos.count),
    map = new Map(),
    keep = [],
    indices = [];
  for (let i = 0; i < pos.count; i++) {
    const key =
      (Math.round(pos.getX(i) / cell) * 4096 + Math.round(pos.getY(i) / cell)) * 4096 +
      Math.round(pos.getZ(i) / cell);
    if (!map.has(key)) {
      map.set(key, keep.length);
      keep.push(i);
    }
    ids[i] = map.get(key);
  }
  const faces = new Set();
  for (let i = 0; i < ix.length; i += 3) {
    const a = ids[ix[i]],
      b = ids[ix[i + 1]],
      c = ids[ix[i + 2]];
    if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c),
      hi = Math.max(a, b, c),
      hash = (lo * 65536 + hi) * 65536 + (a + b + c - lo - hi);
    if (faces.has(hash)) continue;
    faces.add(hash);
    indices.push(a, b, c);
  }
  if (representatives) representatives(keep);
  const out = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) {
    const data = new attr.array.constructor(keep.length * attr.itemSize);
    keep.forEach((row, i) => {
      for (let k = 0; k < attr.itemSize; k++)
        data[i * attr.itemSize + k] = attr.array[row * attr.itemSize + k];
    });
    out.setAttribute(name, new T.BufferAttribute(data, attr.itemSize, attr.normalized));
  }
  out.setIndex(indices);
  return out;
}

export function residentDetail(root, anchor = root) {
  const pieces = [];
  root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return;
    const near = obj.geometry;
    // The far mesh keeps a subset of the garment vertices. Follow the
    // near pose for just those vertices, even across a camera cut.
    const span = obj.material.userData.drape;
    const cloth = [];
    const far = decimate(
      near,
      0.045,
      span &&
        ((rows) => {
          rows.forEach((source, target) => {
            if (source >= span[0] && source < span[1]) cloth.push([source, target]);
          });
        }),
    );
    if (cloth.length) {
      far.attributes.position.setUsage(T.DynamicDrawUsage);
      far.attributes.normal.setUsage(T.DynamicDrawUsage);
    }
    pieces.push({ obj, near, far, cloth, version: -1 });
  });
  return (camera) => {
    const distance = anchor.position.distanceTo(camera.position);
    // The orbit can cross another resident at head height.
    const d = anchor.position;
    root.visible =
      distance < (anchor === root ? 300 : 80) &&
      (Math.abs(camera.position.y - d.y - 1) > 1.1 ||
        Math.hypot(camera.position.x - d.x, camera.position.z - d.z) > 0.58);
    for (const piece of pieces) {
      const { obj, near, far, cloth } = piece;
      obj.geometry = distance < (anchor === root ? 22 : 11) ? near : far;
      if (
        root.visible &&
        obj.geometry === far &&
        cloth.length &&
        piece.version !== near.attributes.position.version
      ) {
        for (const field of ['position', 'normal']) {
          const input = near.attributes[field],
            output = far.attributes[field];
          for (const [source, target] of cloth) output.copyAt(target, input, source);
          output.clearUpdateRanges();
          output.addUpdateRange(cloth[0][1] * 3, (cloth.at(-1)[1] - cloth[0][1] + 1) * 3);
          output.needsUpdate = true;
        }
        piece.version = near.attributes.position.version;
      }
      obj.castShadow = distance < 44;
    }
  };
}

const colors = new WeakMap();
function textureColor(texture) {
  if (!texture) return new T.Color(1, 1, 1);
  if (!colors.has(texture)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(texture.image, 0, 0, 1, 1);
    colors.set(
      texture,
      new T.Color()
        .fromArray(ctx.getImageData(0, 0, 1, 1).data)
        .multiplyScalar(1 / 255)
        .convertSRGBToLinear(),
    );
  }
  return colors.get(texture);
}
const farMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
function proxy(meshes, cell) {
  const parts = [];
  for (const { geometry, localMat, material } of meshes) {
    const part = decimate(geometry, cell);
    if (!part.index.count) continue;
    part.applyMatrix4(localMat);
    const count = part.attributes.position.count;
    const color = material.color.clone().multiply(textureColor(material.map));
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const c = color.clone();
      if (material.vertexColors && part.attributes.color)
        c.multiply(new T.Color().fromBufferAttribute(part.attributes.color, i));
      c.toArray(rgb, i * 3);
    }
    for (const key of Object.keys(part.attributes))
      if (!['position', 'normal'].includes(key)) part.deleteAttribute(key);
    part.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(part);
  }
  return parts.length ? mergeGeometries(parts) : null;
}

// Per-instance frustum filtering avoids multiplying draw calls by grid cell count.
const projection = new T.Matrix4(),
  frustum = new T.Frustum(),
  sphere = new T.Sphere(),
  pivot = new T.Object3D();
export function updateVisibility(camera, sets) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  for (const update of sets) update(camera);
}
// Shared by the renderer and the walking-route checks. Work on a copy
// for the intersection so the GLB remains usable on straight streets.
export function installedGeometry(id, geometry) {
  if (id === 'B03') {
    geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    if (b.min.y < 7.7 || b.max.y > 9.05) return;
    return geometry.clone().translate(0, -0.7, 0);
  }
  if (id === 'G05') {
    // The standalone paving asset contains a separate clump of weeds. Keep
    // the limestone and mortar clear in the maintained civic squares.
    geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    if (b.max.y > 0.18 && b.min.y > -0.1) return;
  }
  if (id === 'G04') {
    const geo = geometry.clone(),
      pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getZ(i) < -3.27 && Math.abs(pos.getX(i)) < 3.31 && pos.getY(i) > 0)
        pos.setY(i, pos.getY(i) * 0.035);
    }
    geo.computeVertexNormals();
    return geo;
  }
  // The pier model includes its own rectangular display water. Use the
  // continuous animated sea here and keep the dock, ladders and moorings.
  if (id === 'T05') {
    geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    if (b.max.y < 0.001 && b.max.x - b.min.x > 9.9) return;
  }
  // Omit the staging plinths under the elevated rail. Supports are placed separately at crossings.
  if (id === 'T06') {
    geometry.computeBoundingBox();
    const bb = geometry.boundingBox;
    if (bb.max.y < 0.05 || (bb.min.y < 1 && bb.max.y < 4)) return;
  }
  return geometry;
}
export function batch(file, gltf, placements, parent, manifest, inspectable, physics) {
  const name = file.split('/').pop().slice(0, -4),
    id = name.split('_')[0];
  const size = Math.max(...(manifest?.dimensions_m || [10]));
  const small = /^(P|F)/.test(id),
    tree = /^(TR|K06)/.test(id);
  const nearLimit = small ? 95 : tree ? 120 : Math.max(135, size * 15);
  const farLimit = small ? 195 : tree ? 850 : 1450;
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const geometry = installedGeometry(id, obj.geometry);
    if (!geometry) return;
    meshes.push({ geometry, material: obj.material, localMat: obj.matrixWorld.clone() });
  });
  const preserve = /^(G|T\d|K07|B03)/.test(id);
  const reduced = proxy(meshes, preserve ? 0.008 : Math.max(0.055, size / (tree ? 23 : 45)));
  const transforms = placements.map((p) => {
    pivot.position.set(p.x, p.y, p.z);
    pivot.rotation.set(0, p.rotY, 0);
    pivot.scale.setScalar(p.scale);
    pivot.updateMatrix();
    return pivot.matrix.clone();
  });
  function make(parts, near) {
    const visible = [];
    const draws = parts.map(({ geometry, material, localMat }) => {
      const mesh = new T.InstancedMesh(geometry, material, placements.length);
      mesh.frustumCulled = false;
      mesh.receiveShadow = near;
      mesh.castShadow = near;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.userData.instancedMeta = { name, placements: visible, manifest };
      parent.add(mesh);
      inspectable.push(mesh);
      return { mesh, matrices: transforms.map((m) => m.clone().multiply(localMat)) };
    });
    return { visible, draws };
  }
  const near = make(meshes, true);
  physics?.register(id, transforms, near.draws);
  const far = reduced
    ? make([{ geometry: reduced, material: farMaterial, localMat: new T.Matrix4() }], false)
    : null;
  return (camera) => {
    near.visible.length = 0;
    if (far) far.visible.length = 0;
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      sphere.center.set(p.x, p.y + size * p.scale * 0.36, p.z);
      sphere.radius = size * p.scale * 1.1;
      const distance = camera.position.distanceTo(sphere.center);
      if (distance > farLimit || !frustum.intersectsSphere(sphere)) continue;
      const bucket = far && distance > nearLimit ? far : near;
      const slot = bucket.visible.push(p) - 1;
      for (const { mesh, matrices } of bucket.draws) mesh.setMatrixAt(slot, matrices[i]);
    }
    for (const bucket of [near, far])
      if (bucket)
        for (const { mesh } of bucket.draws) {
          mesh.count = bucket.visible.length;
          mesh.visible = !!mesh.count;
          if (mesh.visible) {
            mesh.instanceMatrix.needsUpdate = true;
            mesh.boundingSphere = null;
          }
        }
  };
}
