import * as T from 'three';
import { getTerrainHeight } from './terrain.js';

// Index immutable world transforms once. Visible instance buffers are repacked
// for each view and cannot describe what's behind the camera.
export function createCollisionWorld(infra, water) {
  const grid = new Map(),
    large = [],
    actors = [];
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
    mesh.matrixWorld.copy(matrix);
    return { mesh, floor, box: geo.boundingBox.clone().applyMatrix4(matrix), seen: 0 };
  }
  function add(geo, matrix, floor = true) {
    const obj = collider(geo, matrix, floor);
    const { min, max } = obj.box;
    if ((cell(max.x) - cell(min.x) + 1) * (cell(max.z) - cell(min.z) + 1) > 512) return large.push(obj);
    for (let i = cell(min.x); i <= cell(max.x); i++)
      for (let j = cell(min.z); j <= cell(max.z); j++) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(obj);
      }
  }
  function register(id, transforms, draws) {
    if (id.startsWith('F') && id !== 'F04') return;
    if (id.startsWith('TR') || id === 'K06') {
      for (const matrix of transforms) add(trunk, matrix, false);
      return;
    }
    for (const { mesh, matrices } of draws)
      for (const matrix of matrices) add(mesh.geometry, matrix, !/^(P|K10|F)/.test(id));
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
  function test(list, mode) {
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
      }
    }
  }
  function distance(origin, dir, limit, mode = 'all') {
    serial++;
    ray.set(origin, dir);
    ray.far = limit;
    const x = origin.x + dir.x * limit,
      z = origin.z + dir.z * limit;
    for (let i = cell(Math.min(x, origin.x)); i <= cell(Math.max(x, origin.x)); i++)
      for (let j = cell(Math.min(z, origin.z)); j <= cell(Math.max(z, origin.z)); j++)
        test(grid.get(key(i, j)), mode);
    test(large, mode);
    return ray.far;
  }
  function ground(x, z, refY, step = 0.46) {
    const base = getTerrainHeight(x, z),
      top = refY + step;
    if (base >= top) return base;
    return top - distance(source.set(x, top, z), down, top - base, 'floor');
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
  function track(root, width, length) {
    const actor = { root, width, length };
    actors.push(actor);
    return () => {
      const index = actors.indexOf(actor);
      if (index >= 0) actors.splice(index, 1);
    };
  }
  function occupied(x, y, z, radius, ignore) {
    for (const { root, width, length } of actors) {
      if (root === ignore || Math.abs(root.position.y - y) > 2.3) continue;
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
      Math.max(Math.abs(x), Math.abs(z)) > 492 ||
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
  return { register, distance, ground, wet, track, occupied, safe };
}
