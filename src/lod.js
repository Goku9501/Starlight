import * as T from 'three';
import { graphics } from './quality.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Vertex clustering for distance meshes. Use one representative per cell so
// skin indices, UVs and normalized vertex colors stay paired with the vertex.
function decimate(geo, cell, representatives, span) {
  const pos = geo.attributes.position,
    ix = geo.index.array.subarray(0, geo.drawRange.count);
  const ids = new Uint32Array(pos.count),
    map = new Map(),
    keep = [],
    indices = [];
  for (let i = 0; i < pos.count; i++) {
    let key =
      (Math.round(pos.getX(i) / cell) * 4096 + Math.round(pos.getY(i) / cell)) * 4096 +
      Math.round(pos.getZ(i) / cell);
    // A skirt and a thigh in the same cell must follow different deformations.
    if (span && i >= span[0] && i < span[1]) key += 2 ** 42;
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

function residentLevel(near, span, cell) {
  const cloth = [];
  const geometry = decimate(
    near,
    cell,
    span &&
      ((rows) => {
        for (let target = 0; target < rows.length; target++) {
          const source = rows[target];
          if (source >= span[0] && source < span[1]) cloth.push(source, target);
        }
      }),
    span,
  );
  if (cloth.length) {
    geometry.attributes.position.setUsage(T.DynamicDrawUsage);
    geometry.attributes.normal.setUsage(T.DynamicDrawUsage);
  }
  return { geometry, cloth, version: -1 };
}
const animatedFields = ['position', 'normal'];
// Skeleton clones share immutable source geometry. Drape vertices and
// seated draw ranges remain private to their fitted instance.
const staticResidentLevels = new WeakMap();
export function residentDetail(root, anchor = root) {
  const pieces = [];
  root.traverse((obj) => {
    if (!obj.isSkinnedMesh) return;
    const near = obj.geometry,
      span = obj.material.userData.drape;
    // Build from the fitted instance (including seated draw ranges), never
    // from the undeformed GLB or another copy of this resident.
    const share = !span && near.drawRange.start === 0 && near.drawRange.count === Infinity;
    let levels = share && staticResidentLevels.get(near);
    if (!levels) {
      levels = { mid: residentLevel(near, span, .022), far: residentLevel(near, span, .06) };
      if (share) staticResidentLevels.set(near, levels);
    }
    pieces.push({ obj, near, ...levels });
  });
  const pedestrian = anchor === root;
  let lod = 0;
  return (camera) => {
    const d = anchor.position;
    const distance = d.distanceTo(camera.position);
    root.visible =
      distance < (pedestrian ? 300 : 80) * graphics.range &&
      (Math.abs(camera.position.y - d.y - 1) > 1.1 ||
        Math.hypot(camera.position.x - d.x, camera.position.z - d.z) > 0.58);
    if (!root.visible) return;
    const scaled = distance / graphics.detail;
    // Hysteresis keeps a moving pair from swapping meshes every frame.
    lod =
      scaled < (pedestrian ? 11 : 8) * (lod === 0 ? 1.1 : 1)
        ? 0
        : scaled < (pedestrian ? 26 : 17) * (lod === 1 ? 1.1 : 1)
          ? 1
          : 2;
    for (const piece of pieces) {
      const { obj, near } = piece;
      const level = lod === 2 ? piece.far : lod === 1 ? piece.mid : null;
      obj.geometry = level ? level.geometry : near;
      obj.castShadow = scaled < 38;
      if (!level || !level.cloth.length || level.version === near.attributes.position.version) continue;
      const rows = level.cloth;
      for (const field of animatedFields) {
        const input = near.attributes[field],
          output = level.geometry.attributes[field];
        for (let k = 0; k < rows.length; k += 2) output.copyAt(rows[k + 1], input, rows[k]);
        output.clearUpdateRanges();
        output.addUpdateRange(rows[1] * 3, (rows[rows.length - 1] - rows[1] + 1) * 3);
        output.needsUpdate = true;
      }
      level.version = near.attributes.position.version;
    }
  };
}

const colors = new WeakMap();
let colorSampler;
function textureColor(texture) {
  if (!texture) return new T.Color(1, 1, 1);
  const image = texture.image;
  if (!colors.has(image)) {
    if (!colorSampler) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      colorSampler = canvas.getContext('2d', { willReadFrequently: true });
    }
    const ctx = colorSampler;
    ctx.clearRect(0,0,1,1);
    ctx.drawImage(image, 0, 0, 1, 1);
    colors.set(
      image,
      new T.Color()
        .fromArray(ctx.getImageData(0, 0, 1, 1).data)
        .multiplyScalar(1 / 255)
        .convertSRGBToLinear(),
    );
  }
  return colors.get(image);
}
const farMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
function proxy(meshes, cell) {
  const parts = [];
  for (const { geometry, localMat, material } of meshes) {
    // A canopy-sized cluster can collapse both sides of a slim trunk.
    // Retain its foot and branch silhouette even at the last distance level.
    const wood = /_(bark|trunk)$/.test(material.name);
    const part = decimate(geometry, wood ? Math.min(cell, 0.18) : cell);
    if (!part.index.count) continue;
    part.applyMatrix4(localMat);
    const count = part.attributes.position.count;
    const color = material.color.clone().multiply(textureColor(material.map));
    const rgb = new Float32Array(count * 3);
    const c = new T.Color(),
      tint = new T.Color();
    for (let i = 0; i < count; i++) {
      c.copy(color);
      if (material.vertexColors && part.attributes.color)
        c.multiply(tint.fromBufferAttribute(part.attributes.color, i));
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
  for (const update of sets) update(camera, frustum);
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
// Test the shadow's sweep against the camera planes before discarding
// an offscreen tree or building. Its silhouette can still cross the street.
function castsIntoView(bounds, direction) {
  const reach = Math.min(82, bounds.radius / Math.max(0.1, direction.y));
  for (const plane of frustum.planes) {
    const sweep = Math.max(0, -plane.normal.dot(direction) * reach);
    if (plane.distanceToPoint(bounds.center) < -bounds.radius - sweep) return false;
  }
  return true;
}

// Vary occupancy by building and floor, keeping a window's state stable
// when the instance list is repacked while driving.
function litWindows(source, mood) {
  const mat = source.clone();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.clockMood = mood;
    shader.vertexShader =
      'varying vec2 room;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      room=vec2(dot(instanceMatrix[3].xz,vec2(.237,.417)),position.y);
    `,
      );
    shader.fragmentShader =
      'uniform vec3 clockMood; varying vec2 room;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      float roomSeed=fract(room.x+floor(room.y/2.9)*.61);
      float glow=step(.34,roomSeed)*clockMood.x*(1.-smoothstep(30.,60.,length(vViewPosition)));
      totalEmissiveRadiance+=vec3(1.,.47,.135)*glow*(.53+.62*roomSeed);
    `,
      );
  };
  return mat;
}

function normalizeForColorMerge(geometry, localMat, material) {
  const g = new T.BufferGeometry();
  const srcPos = geometry.attributes.position;
  const count = srcPos.count;
  const posArr = new Float32Array(count * 3);
  const v = new T.Vector3();
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(srcPos, i).applyMatrix4(localMat);
    posArr[i * 3] = v.x;
    posArr[i * 3 + 1] = v.y;
    posArr[i * 3 + 2] = v.z;
  }
  g.setAttribute('position', new T.BufferAttribute(posArr, 3));
  if (geometry.index) {
    g.setIndex(Array.from(geometry.index.array));
  } else {
    const seq = new Uint32Array(count);
    for (let i = 0; i < count; i++) seq[i] = i;
    g.setIndex(new T.BufferAttribute(seq, 1));
  }
  if (geometry.attributes.normal) {
    const srcNorm = geometry.attributes.normal;
    const normArr = new Float32Array(count * 3);
    const nm = new T.Matrix3().getNormalMatrix(localMat);
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(srcNorm, i).applyMatrix3(nm).normalize();
      normArr[i * 3] = v.x;
      normArr[i * 3 + 1] = v.y;
      normArr[i * 3 + 2] = v.z;
    }
    g.setAttribute('normal', new T.BufferAttribute(normArr, 3));
  } else {
    g.computeVertexNormals();
  }
  const rgb = new Float32Array(count * 3);
  const base = material.color;
  const srcCol = material.vertexColors ? geometry.attributes.color : null;
  const c = new T.Color(),
    tint = new T.Color();
  for (let i = 0; i < count; i++) {
    c.copy(base);
    if (srcCol) c.multiply(tint.fromBufferAttribute(srcCol, i));
    c.toArray(rgb, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return g;
}

function mergeUntexturedParts(meshes) {
  const out = [];
  const buckets = new Map();
  for (const item of meshes) {
    const m = item.material;
    const hasTex = !!(
      m.map ||
      m.normalMap ||
      m.roughnessMap ||
      m.metalnessMap ||
      m.aoMap ||
      m.emissiveMap ||
      m.alphaMap
    );
    const hasEmissive = !!(m.emissive && m.emissive.r + m.emissive.g + m.emissive.b > 0.01);
    const keepSeparate =
      hasTex ||
      hasEmissive ||
      m.transparent ||
      m.alphaTest > 0 ||
      m.name === 'Mat_Window_Glass' ||
      /_(bark|trunk)$/.test(m.name || '') ||
      !m.isMeshStandardMaterial;
    if (keepSeparate) {
      out.push(item);
      continue;
    }
    const r = m.roughness ?? 0.8;
    const mt = m.metalness ?? 0;
    const rBin = r < 0.35 ? 0 : r < 0.68 ? 1 : 2;
    const mBin = mt < 0.35 ? 0 : 1;
    const key = `${m.side}|${rBin}|${mBin}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  }
  for (const list of buckets.values()) {
    if (list.length === 1) {
      out.push(list[0]);
      continue;
    }
    const geos = list.map(({ geometry, localMat, material }) =>
      normalizeForColorMerge(geometry, localMat, material),
    );
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) {
      for (const item of list) out.push(item);
      continue;
    }
    const avgRough = list.reduce((s, x) => s + (x.material.roughness ?? 0.8), 0) / list.length;
    const avgMetal = list.reduce((s, x) => s + (x.material.metalness ?? 0), 0) / list.length;
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: avgRough,
      metalness: avgMetal,
      side: list[0].material.side,
    });
    out.push({ geometry: merged, material: mat, localMat: new T.Matrix4() });
  }
  return out;
}

const vehicleProxyCache = new WeakMap();
export function vehicleDetail(root, sourceScene, options = {}) {
  const {
    isActive = null,
    radius = 3.2,
    switchDist = 52,
    maxRange = 360,
    lighting = null,
    detailRoot = null,
  } = options;
  let proxyGeo = vehicleProxyCache.get(sourceScene);
  if (proxyGeo === undefined) {
    const meshes = [];
    sourceScene.updateMatrixWorld(true);
    sourceScene.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.index) return;
      meshes.push({ geometry: obj.geometry, material: obj.material, localMat: obj.matrixWorld.clone() });
    });
    proxyGeo = meshes.length ? proxy(meshes, 0.055) : null;
    if (proxyGeo) proxyGeo.computeBoundingSphere();
    vehicleProxyCache.set(sourceScene, proxyGeo);
  }
  const detailChildren = detailRoot
    ? [detailRoot]
    : root.children.filter((c) => c.name !== 'Traffic running lights');
  const steeringColumns = [];
  for (const c of detailChildren) {
    c.traverse((o) => {
      if (o.name === 'Articulated steering' && o.parent) steeringColumns.push(o.parent);
    });
  }
  let proxyMesh = null;
  if (proxyGeo) {
    proxyMesh = new T.Mesh(proxyGeo, farMaterial);
    proxyMesh.name = 'Vehicle LOD proxy';
    proxyMesh.castShadow = true;
    proxyMesh.receiveShadow = true;
    proxyMesh.visible = false;
    root.add(proxyMesh);
  }
  const center = new T.Vector3();
  const bounds = new T.Sphere(center, radius);
  let lod = 0;
  return (camera, frustum) => {
    if (isActive && isActive()) {
      lod = 0;
      for (const c of detailChildren) c.visible = true;
      for (const col of steeringColumns) col.visible = true;
      if (proxyMesh) proxyMesh.visible = false;
      return;
    }
    center.copy(root.position);
    center.y += radius * 0.35;
    const distance = camera.position.distanceTo(center);
    const limit = maxRange * Math.max(graphics.range, Math.min(1, camera.position.y / 300));
    const inView =
      distance <= limit &&
      (frustum.intersectsSphere(bounds) ||
        (lighting && distance < 65 && castsIntoView(bounds, lighting.sunDir)));
    if (!inView) {
      for (const c of detailChildren) c.visible = false;
      if (proxyMesh) proxyMesh.visible = false;
      return;
    }
    const cutoff = switchDist * graphics.detail;
    const useProxy = !!proxyMesh && distance > cutoff * (lod === 0 ? 1.12 : 0.94);
    lod = useProxy ? 1 : 0;
    for (const c of detailChildren) c.visible = !useProxy;
    if (proxyMesh) {
      proxyMesh.visible = useProxy;
      proxyMesh.castShadow = distance < 85 * graphics.detail;
    }
    if (!useProxy) {
      const showSteering = distance < 26 * graphics.detail;
      for (const col of steeringColumns) col.visible = showSteering;
    }
  };
}

export function batch(file, gltf, placements, parent, manifest, inspectable, physics, nature, lighting, options = {}) {
  const name = file.split('/').pop().slice(0, -4),
    id = name.split('_')[0];
  const size = Math.max(...(manifest?.dimensions_m || [10]));
  const small = /^(P|F)/.test(id),
    tree = /^(TR|K06)/.test(id);
  const building = /^(H|B(?!03)|K0[1-5])/.test(id);
  const shrub = options.compactFoliage && id.startsWith("F");
  const nearLimit = shrub ? 22 : small ? 68 : tree ? 48 : building ? Math.max(58, size * 6) : Math.max(135, size * 15);
  const farLimit = shrub ? 125 : small ? 195 : tree ? 650 : 1450;
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const geometry = options.wholeStation && (id==='B03'||id==='T06') ? obj.geometry : installedGeometry(id, obj.geometry);
    if (!geometry) return;
    meshes.push({ geometry, material: obj.material, localMat: obj.matrixWorld.clone() });
  });
  const preserve = /^(G|T\d|K07|B03)/.test(id);
  const reduced = proxy(meshes, preserve ? 0.008 : Math.max(0.055, size / (tree ? 18 : building ? 62 : 45)));
  const distant = tree || building ? proxy(meshes, size / (tree ? 9 : 25)) : null;
  const transforms = placements.map((p) => {
    pivot.position.set(p.x, p.y, p.z);
    pivot.rotation.set(0, p.rotY, 0);
    pivot.scale.setScalar(p.scale);
    pivot.updateMatrix();
    return pivot.matrix.clone();
  });
  const plant = /^F0[123568]/.test(id);
  const flatGround = /^G0[1-7]/.test(id);
  const nearParts = mergeUntexturedParts(meshes);
  function make(parts, near) {
    const visible = [];
    const draws = parts.map(({ geometry, material, localMat }) => {
      let surface =
        nature && (tree || plant) ? nature.material(material.clone(), tree ? 'tree' : 'plant') : material;
      if (lighting && material.name === 'Mat_Window_Glass') surface = litWindows(material, lighting.mood);
      const mesh = new T.InstancedMesh(geometry, surface, placements.length);
      mesh.frustumCulled = false;
      mesh.receiveShadow = near;
      mesh.castShadow = near && !flatGround && !plant;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.userData.instancedMeta = { name, placements: visible, manifest };
      parent.add(mesh);
      inspectable.push(mesh);
      return { mesh, matrices: transforms.map((m) => m.clone().multiply(localMat)) };
    });
    return { visible, draws, count: 0, dirty: false };
  }
  const near = make(nearParts, true);
  physics?.register(id, transforms, near.draws);
  const far = reduced
    ? make([{ geometry: reduced, material: farMaterial, localMat: new T.Matrix4() }], false)
    : null;
  const horizon = distant
    ? make([{ geometry: distant, material: farMaterial, localMat: new T.Matrix4() }], false)
    : null;
  const buckets = [near, far, horizon].filter(Boolean);
  const previous = new Int8Array(placements.length);
  return (camera) => {
    for (const b of buckets) {
      b.count = 0;
      b.dirty = false;
    }
    const full = nearLimit * graphics.detail;
    const outer = (tree ? 160 : 220) * graphics.detail;
    // Keep the overview readable at altitude on every preset.
    const limit = farLimit * Math.max(graphics.range, Math.min(1, camera.position.y / 300));
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      sphere.center.set(p.x, p.y + size * p.scale * 0.36, p.z);
      sphere.radius = size * p.scale * 1.1;
      const distance = camera.position.distanceTo(sphere.center);
      if (distance > limit) continue;
      if (
        !frustum.intersectsSphere(sphere) &&
        !(
          lighting &&
          (tree || building) &&
          distance < Math.min(72, full) &&
          castsIntoView(sphere, lighting.sunDir)
        )
      )
        continue;
      const tier =
        horizon && distance > outer * (previous[i] === 1 ? 1.08 : 1)
          ? 2
          : far && distance > full * (previous[i] === 0 ? 1.08 : 1)
            ? 1
            : 0;
      previous[i] = tier;
      const bucket = tier === 2 ? horizon : tier === 1 ? far : near;
      const slot = bucket.count++;
      if (bucket.visible[slot] === p) continue;
      bucket.visible[slot] = p;
      bucket.dirty = true;
      for (const { mesh, matrices } of bucket.draws) mesh.setMatrixAt(slot, matrices[i]);
    }
    for (const bucket of buckets) {
      if (
        bucket.visible.length === bucket.count &&
        !bucket.dirty &&
        bucket.draws[0]?.mesh.count === bucket.count
      )
        continue;
      bucket.visible.length = bucket.count;
      for (const { mesh } of bucket.draws) {
        mesh.count = bucket.count;
        mesh.visible = !!mesh.count;
        if (bucket.dirty) mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;
      }
    }
  };
}

// Chunk-aware InstancedMesh pool: one shared GPU draw pool per asset across all
// 250 m chunks, with O(visible chunks) culling and dynamic chunk mount/unmount.
export function createChunkedAssetPool(
  file,
  gltf,
  initialCapacity,
  parent,
  manifest,
  inspectable,
  nature,
  lighting,
) {
  const name = file.split('/').pop().slice(0, -4),
    id = name.split('_')[0];
  const size = Math.max(...(manifest?.dimensions_m || [10]));
  const small = /^(P|F)/.test(id),
    tree = /^(TR|K06)/.test(id);
  const building = /^(H|B(?!03)|K0[1-5])/.test(id);
  const nearLimit = small ? 68 : tree ? 48 : building ? Math.max(58, size * 6) : Math.max(135, size * 15);
  const farLimit = small ? 195 : tree ? 650 : 1450;
  const meshes = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const geometry = installedGeometry(id, obj.geometry);
    if (!geometry) return;
    meshes.push({ geometry, material: obj.material, localMat: obj.matrixWorld.clone() });
  });
  const preserve = /^(G|T\d|K07|B03)/.test(id);
  const reduced = proxy(meshes, preserve ? 0.008 : Math.max(0.055, size / (tree ? 18 : building ? 62 : 45)));
  const distant = tree || building ? proxy(meshes, size / (tree ? 9 : 25)) : null;
  const plant = /^F0[123568]/.test(id);
  const flatGround = /^G0[1-7]/.test(id);
  const nearParts = mergeUntexturedParts(meshes);

  let capacity = Math.max(1, initialCapacity);

  function buildBucket(parts, isNear) {
    const visible = [];
    const draws = parts.map(({ geometry, material, localMat }) => {
      let surface =
        nature && (tree || plant) ? nature.material(material.clone(), tree ? 'tree' : 'plant') : material;
      if (lighting && material.name === 'Mat_Window_Glass') surface = litWindows(material, lighting.mood);
      const mesh = new T.InstancedMesh(geometry, surface, capacity);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.receiveShadow = isNear;
      mesh.castShadow = isNear && !flatGround && !plant;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.userData.instancedMeta = { name, placements: visible, manifest };
      parent.add(mesh);
      inspectable?.push(mesh);
      return { mesh, localMat };
    });
    return { visible, draws, isNear, count: 0, dirty: false };
  }

  const near = buildBucket(nearParts, true);
  const far = reduced
    ? buildBucket([{ geometry: reduced, material: farMaterial, localMat: new T.Matrix4() }], false)
    : null;
  const horizon = distant
    ? buildBucket([{ geometry: distant, material: farMaterial, localMat: new T.Matrix4() }], false)
    : null;
  const buckets = [near, far, horizon].filter(Boolean);

  function ensureCapacity(needed) {
    if (needed <= capacity) return;
    capacity = Math.max(needed, Math.ceil(capacity * 1.5));
    for (const bucket of buckets) {
      for (const draw of bucket.draws) {
        const old = draw.mesh;
        const next = new T.InstancedMesh(old.geometry, old.material, capacity);
        next.count = 0;
        next.visible = false;
        next.frustumCulled = false;
        next.receiveShadow = old.receiveShadow;
        next.castShadow = old.castShadow;
        next.instanceMatrix.setUsage(T.DynamicDrawUsage);
        next.userData.instancedMeta = old.userData.instancedMeta;
        parent.add(next);
        parent.remove(old);
        old.dispose();
        if (inspectable) {
          const idx = inspectable.indexOf(old);
          if (idx >= 0) inspectable[idx] = next;
        }
        draw.mesh = next;
      }
      bucket.visible.length = 0;
    }
  }

  // chunkKey -> { ring, sphere, placements, transforms, nearMatrices, previous }
  const chunks = new Map();
  let totalMounted = 0;

  function setChunk(chunkKey, placements, ring, boundsSphere) {
    let entry = chunks.get(chunkKey);
    if (!entry) {
      const transforms = placements.map((p) => {
        pivot.position.set(p.x, p.y, p.z);
        pivot.rotation.set(0, p.rotY, 0);
        pivot.scale.setScalar(p.scale);
        pivot.updateMatrix();
        return pivot.matrix.clone();
      });
      const nearMatrices = near.draws.map(({ localMat }) => transforms.map((m) => m.clone().multiply(localMat)));
      entry = {
        ring,
        sphere: boundsSphere.clone(),
        placements,
        transforms,
        nearMatrices,
        previous: new Int8Array(placements.length),
      };
      chunks.set(chunkKey, entry);
      totalMounted += placements.length;
      ensureCapacity(totalMounted);
    } else {
      entry.ring = ring;
    }
    return entry;
  }

  function setChunkRing(chunkKey, ring) {
    const entry = chunks.get(chunkKey);
    if (entry) entry.ring = ring;
  }

  function removeChunk(chunkKey) {
    const entry = chunks.get(chunkKey);
    if (!entry) return;
    totalMounted -= entry.placements.length;
    chunks.delete(chunkKey);
  }

  function getColliderData(chunkKey) {
    const entry = chunks.get(chunkKey);
    if (!entry) return null;
    return {
      id,
      transforms: entry.transforms,
      draws: near.draws.map((d, idx) => ({ mesh: d.mesh, matrices: entry.nearMatrices[idx] })),
    };
  }

  const chunkSphere = new T.Sphere();
  function update(camera, activeFrustum = frustum) {
    for (const b of buckets) {
      b.count = 0;
      b.dirty = false;
    }
    const full = nearLimit * graphics.detail;
    const outer = (tree ? 160 : 220) * graphics.detail;
    const limit = farLimit * Math.max(graphics.range, Math.min(1, camera.position.y / 300));
    const camPos = camera.position;

    for (const chunk of chunks.values()) {
      if (chunk.ring === 'unloaded') continue;
      chunkSphere.copy(chunk.sphere);
      const chunkDist = camPos.distanceTo(chunkSphere.center) - chunkSphere.radius;
      if (chunkDist > limit) continue;
      const chunkInFrustum = activeFrustum.intersectsSphere(chunkSphere);
      if (
        !chunkInFrustum &&
        !(lighting && (tree || building) && chunkDist < Math.min(72, full) && castsIntoView(chunkSphere, lighting.sunDir))
      ) {
        continue;
      }

      const forceProxy = chunk.ring !== 'active' && (far || horizon);
      const { placements, transforms, nearMatrices, previous } = chunk;
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        sphere.center.set(p.x, p.y + size * p.scale * 0.36, p.z);
        sphere.radius = size * p.scale * 1.1;
        const distance = camPos.distanceTo(sphere.center);
        if (distance > limit) continue;
        if (
          !activeFrustum.intersectsSphere(sphere) &&
          !(
            !forceProxy &&
            lighting &&
            (tree || building) &&
            distance < Math.min(72, full) &&
            castsIntoView(sphere, lighting.sunDir)
          )
        ) {
          continue;
        }
        let tier;
        if (forceProxy) {
          tier = horizon && distance > outer ? 2 : far ? 1 : 0;
        } else {
          tier =
            horizon && distance > outer * (previous[i] === 1 ? 1.08 : 1)
              ? 2
              : far && distance > full * (previous[i] === 0 ? 1.08 : 1)
                ? 1
                : 0;
        }
        previous[i] = tier;
        const bucket = tier === 2 ? horizon : tier === 1 ? far : near;
        const slot = bucket.count++;
        if (bucket.visible[slot] === p) continue;
        bucket.visible[slot] = p;
        bucket.dirty = true;
        if (bucket === near) {
          for (let d = 0; d < near.draws.length; d++) near.draws[d].mesh.setMatrixAt(slot, nearMatrices[d][i]);
        } else {
          bucket.draws[0].mesh.setMatrixAt(slot, transforms[i]);
        }
      }
    }

    for (const bucket of buckets) {
      if (
        bucket.visible.length === bucket.count &&
        !bucket.dirty &&
        bucket.draws[0]?.mesh.count === bucket.count
      )
        continue;
      bucket.visible.length = bucket.count;
      for (const { mesh } of bucket.draws) {
        mesh.count = bucket.count;
        mesh.visible = !!mesh.count;
        if (bucket.dirty) mesh.instanceMatrix.needsUpdate = true;
        mesh.boundingSphere = null;
      }
    }
  }

  return {
    id,
    name,
    setChunk,
    setChunkRing,
    removeChunk,
    getColliderData,
    update,
    get chunkCount() {
      return chunks.size;
    },
    get totalMounted() {
      return totalMounted;
    },
    get drawCount() {
      return buckets.reduce((s, b) => s + b.draws.length, 0);
    },
  };
}
