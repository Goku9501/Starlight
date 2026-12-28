import * as T from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { getTerrainHeight } from './terrain.js';
import { getWorldBounds } from './worldData.js';

// Index immutable world transforms once. Visible instance buffers are repacked
// for each view and cannot describe what's behind the camera.
export function createCollisionWorld(infra, water, { worldLimit = getWorldBounds().playerLimit } = {}) {
  const grid = new Map(),
    large = [],
    actors = [],
    chunkEntries = new Map();
  const cell = (x) => Math.floor(x / 8);
  const key = (i, j) => i * 4096 + j;
  const material = new T.MeshBasicMaterial({ side: T.DoubleSide });
  const trunk = new T.CylinderGeometry(0.19, 0.31, 3, 8).translate(0, 1.5, 0);
  const ray = new T.Raycaster(),
    hits = [],
    down = new T.Vector3(0, -1, 0);
  const source = new T.Vector3(),
    normal = new T.Vector3(),
    nm = new T.Matrix3();
  let serial = 0;
  function collider(geo, matrix, floor) {
    if (!geo.boundingBox) geo.computeBoundingBox();
    const mesh = new T.Mesh(geo, material);
    // Only immutable collider meshes get a tree. Indirection keeps the source
    // index order and per-instance materials untouched. Keep all ray hits:
    // a steep face can sit in front of a valid floor (or vice versa).
    if ((geo.index?.count ?? geo.attributes.position.count) >= 384) {
      geo.boundsTree ??= new MeshBVH(geo, { indirect: true });
      mesh.raycast = acceleratedRaycast;
    }
    mesh.matrixWorld.copy(matrix);
    return { mesh, floor, box: geo.boundingBox.clone().applyMatrix4(matrix), seen: 0 };
  }
  function add(geo, matrix, floor = true, chunkKey = null) {
    const obj = collider(geo, matrix, floor);
    const { min, max } = obj.box;
    const isLarge = (cell(max.x) - cell(min.x) + 1) * (cell(max.z) - cell(min.z) + 1) > 512;
    let cells = null;
    if (isLarge) {
      large.push(obj);
    } else {
      if (chunkKey != null) cells = [];
      for (let i = cell(min.x); i <= cell(max.x); i++)
        for (let j = cell(min.z); j <= cell(max.z); j++) {
          const k = key(i, j);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(obj);
          if (cells) cells.push(k);
        }
    }
    if (chunkKey != null) {
      let bucket = chunkEntries.get(chunkKey);
      if (!bucket) {
        bucket = [];
        chunkEntries.set(chunkKey, bucket);
      }
      bucket.push({ obj, cells, isLarge });
    }
  }
  function register(id, transforms, draws, chunkKey = null) {
    if (id.startsWith('F') && id !== 'F04') return;
    if (id.startsWith('TR') || id === 'K06') {
      for (const matrix of transforms) add(trunk, matrix, false, chunkKey);
      return;
    }
    for (const { mesh, matrices } of draws)
      for (const matrix of matrices) add(mesh.geometry, matrix, !/^(P|K10|F)/.test(id), chunkKey);
  }
  function unregisterChunk(chunkKey) {
    const bucket = chunkEntries.get(chunkKey);
    if (!bucket) return 0;
    for (const { obj, cells, isLarge } of bucket) {
      if (isLarge) {
        const idx = large.indexOf(obj);
        if (idx >= 0) large.splice(idx, 1);
      } else if (cells) {
        for (const k of cells) {
          const list = grid.get(k);
          if (!list) continue;
          const idx = list.indexOf(obj);
          if (idx >= 0) list.splice(idx, 1);
          if (!list.length) grid.delete(k);
        }
      }
    }
    const removed = bucket.length;
    chunkEntries.delete(chunkKey);
    return removed;
  }
  function hasChunk(chunkKey) {
    return chunkEntries.has(chunkKey);
  }
  function stats() {
    let chunkColliders = 0;
    for (const list of chunkEntries.values()) chunkColliders += list.length;
    return {
      activeChunks: chunkEntries.size,
      chunkColliders,
      gridCells: grid.size,
      largeColliders: large.length,
    };
  }
  const skip = new Set([infra.tramCar, infra.lighthouseBeam, ...infra.turbineRotors]);
  infra.group.updateMatrixWorld(true);
  infra.group.traverse((o) => {
    if (!o.isMesh || o.material.transparent) return;
    for (let a = o; a; a = a.parent) if (skip.has(a)) return;
    if (!o.isInstancedMesh) return add(o.geometry, o.matrixWorld);
    const mat = new T.Matrix4();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, mat);
      add(o.geometry, mat.premultiply(o.matrixWorld));
    }
  });
  water.updateMatrixWorld(true);
  for (const o of water.children) if (!o.material.transparent) add(o.geometry, o.matrixWorld);
  const pools = water.children
    .filter((o) => o.material.transparent)
    .map((o) => collider(o.geometry, o.matrixWorld, false));
  function test(list, mode, hitNormal) {
    if (!list) return;
    for (const obj of list) {
      if (obj.seen === serial || (mode === 'floor' && !obj.floor)) continue;
      obj.seen = serial;
      if (!ray.ray.intersectsBox(obj.box) || obj.box.distanceToPoint(ray.ray.origin) > ray.far) continue;
      hits.length = 0;
      obj.mesh.raycast(ray, hits);
      if (!hits.length) continue;
      if (mode === 'floor' || mode === 'wall') nm.getNormalMatrix(obj.mesh.matrixWorld);
      for (const hit of hits) {
        if (hit.distance >= ray.far) continue;
        if (mode === 'floor' || mode === 'wall') {
          const slope = Math.abs(normal.copy(hit.face.normal).applyNormalMatrix(nm).y);
          if (mode === 'floor' ? slope < 0.64 : slope > 0.64) continue;
        }
        ray.far = hit.distance;
        if (hitNormal) hitNormal.copy(normal);
      }
    }
  }
  const trainBox = new T.Box3(),
    trainHit = new T.Vector3();
  function distance(origin, dir, limit, mode = 'all', hitNormal) {
    serial++;
    ray.set(origin, dir);
    ray.far = limit;
    const x = origin.x + dir.x * limit,
      z = origin.z + dir.z * limit;
    for (let i = cell(Math.min(x, origin.x)); i <= cell(Math.max(x, origin.x)); i++)
      for (let j = cell(Math.min(z, origin.z)); j <= cell(Math.max(z, origin.z)); j++)
        test(grid.get(key(i, j)), mode, hitNormal);
    test(large, mode, hitNormal);
    if (mode === 'all' && infra.tramCar && !infra.tramCar.userData?.aboard) {
      const p = infra.tramCar.position;
      trainBox.min.set(p.x - 5.4, p.y + 0.08, p.z - 1.43);
      trainBox.max.set(p.x + 5.4, p.y + 3.23, p.z + 1.43);
      if (ray.ray.intersectBox(trainBox, trainHit)) ray.far = Math.min(ray.far, trainHit.distanceTo(origin));
    }
    return ray.far;
  }
  function ground(x, z, refY, step = 0.46, out) {
    const base = getTerrainHeight(x, z),
      top = refY + step;
    const result = base >= top ? base : top - distance(source.set(x, top, z), down, top - base, 'floor', out);
    if (out && result <= base + 1e-6) {
      const e = 0.12;
      out
        .set(
          getTerrainHeight(x - e, z) - getTerrainHeight(x + e, z),
          2 * e,
          getTerrainHeight(x, z - e) - getTerrainHeight(x, z + e),
        )
        .normalize();
    }
    return result;
  }
  function wet(x, z, y) {
    if (y < -0.06) return true;
    serial++;
    ray.set(source.set(x, 150, z), down);
    ray.far = 150 - y - 0.025;
    const limit = ray.far;
    test(pools, 'water');
    return ray.far < limit;
  }
  function track(root, width, length, height = 2.3) {
    const actor = { root, width, length, height };
    actors.push(actor);
    return () => {
      const index = actors.indexOf(actor);
      if (index >= 0) actors.splice(index, 1);
    };
  }
  // Separating axes of the two oriented rectangles. Test the complete
  // footprint, including rear corner swing, even when a rider or bollard
  // would fit between the three terrain probes.
  function actorContact(x, y, z, yaw, width, length, ignore, out) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    let found = null,
      deepest = 0;
    for (const a of actors) {
      const root = a.root,
        p = root.position;
      if (root === ignore || y > p.y + a.height || y + 1.92 < p.y) continue;
      const dx = x - p.x,
        dz = z - p.z,
        reach = length + width + a.width + a.length;
      if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const ca = Math.cos(root.rotation.y),
        sa = Math.sin(root.rotation.y);
      let depth = Infinity,
        nx = 0,
        nz = 0;
      for (let k = 0; k < 4; k++) {
        const u = k === 0 ? c : k === 1 ? s : k === 2 ? ca : sa;
        const v = k === 0 ? -s : k === 1 ? c : k === 2 ? -sa : ca;
        const d = dx * u + dz * v;
        const extent =
          width * Math.abs(c * u - s * v) +
          length * Math.abs(s * u + c * v) +
          a.width * Math.abs(ca * u - sa * v) +
          a.length * Math.abs(sa * u + ca * v);
        const overlap = extent - Math.abs(d);
        if (overlap < depth) {
          depth = overlap;
          nx = d < 0 ? -u : u;
          nz = d < 0 ? -v : v;
        }
        if (depth <= 0) break;
      }
      if (depth <= deepest) continue;
      // A moving obstacle can already be overlapping the previous pose.
      // Permit escape along the outward normal instead of trapping the car.
      if ((x - ignore.position.x) * nx + (z - ignore.position.z) * nz > 1e-7) continue;
      deepest = depth;
      out.set(nx, 0, nz);
      found = root;
    }
    return found;
  }
  function occupied(x, y, z, radius, ignore) {
    for (const { root, width, length, height } of actors) {
      if (root === ignore || y > root.position.y + height || y + 1.92 < root.position.y) continue;
      const dx = x - root.position.x,
        dz = z - root.position.z;
      if (Math.abs(dx) > length + width + radius || Math.abs(dz) > length + width + radius) continue;
      const c = Math.cos(root.rotation.y),
        s = Math.sin(root.rotation.y);
      if (Math.abs(dx * c - dz * s) < width + radius && Math.abs(dx * s + dz * c) < length + radius)
        return true;
    }
    return false;
  }
  const directions = Array.from(
    { length: 8 },
    (_, i) => new T.Vector3(Math.cos((i * Math.PI) / 4), 0, Math.sin((i * Math.PI) / 4)),
  );
  function safe(x, z, refY, ignore, radius = 0.45, staticOnly = false) {
    const y = ground(x, z, refY);
    if (
      Math.max(Math.abs(x), Math.abs(z)) > worldLimit ||
      wet(x, z, y) ||
      (!staticOnly && occupied(x, y, z, radius, ignore))
    )
      return null;
    for (const h of [0.55, 1.35]) {
      source.set(x, y + h, z);
      for (const dir of directions) if (distance(source, dir, radius, 'wall') < radius) return null;
    }
    // Reject points inside a building or under a low overhang.
    if (distance(source.set(x, y + 1.9, z), down, 1.55) < 1.55) return null;
    return { x, y, z };
  }
  return { register, unregisterChunk, hasChunk, stats, distance, ground, wet, track, occupied, actorContact, safe };
}
