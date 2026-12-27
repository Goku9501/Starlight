import { checkStreets } from './streets.mjs';
import { installedGeometry } from '../src/lod.js';
import assert from 'node:assert/strict';
import { createPath, samplePath, seatVehicle } from '../src/routes.js';
// Read-only checks for the current Aurelia scene. Run with node audit/check-world.mjs.
import * as THREE from 'three';
import fs from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  mapToWorld,
  getTerrainHeight,
  build1kmTerrainMesh,
  buildRiverAndCanals,
  createLightingSystem,
  createSkyDome,
  createMediterraneanSea,
} from '../src/terrain.js';
import {
  generatePlanned1kmWorld,
  buildRegionalInfrastructure,
  ROAD_NETWORK,
  SECTOR_PRESETS,
} from '../src/worldDesigner.js';

// Only canvas painting is stubbed. The geometry and layout are built by the game.
globalThis.ProgressEvent ??= class extends Event {};
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillRect() {}, beginPath() {}, arc() {}, fill() {} }) }),
};
const design = generatePlanned1kmWorld();
const terrain = build1kmTerrainMesh().geometry;
const grid = terrain.attributes.position;
const { widthSegments: n, width } = terrain.parameters;
function ground(x, z) {
  // Match PlaneGeometry's two triangles in each cell, not bilinear filtering.
  const u = (x / width + 0.5) * n,
    v = (z / width + 0.5) * n;
  if (u < 0 || u > n || v < 0 || v > n) return NaN;
  const i = Math.min(n - 1, Math.floor(u)),
    j = Math.min(n - 1, Math.floor(v));
  const a = j * (n + 1) + i,
    b = a + n + 1,
    fu = u - i,
    fv = v - j;
  return fu + fv <= 1
    ? grid.getY(a) * (1 - fu - fv) + grid.getY(a + 1) * fu + grid.getY(b) * fv
    : grid.getY(b + 1) * (fu + fv - 1) + grid.getY(a + 1) * (1 - fv) + grid.getY(b) * (1 - fu);
}

// Do not let a building pad bury a stair, even at the back of a tread.
for (let i = 0; i < 22; i++)
  for (const offset of [-1, 0, 1]) {
    const y = ground(158 + i * 0.57 - 0.28 - 500, 413 + offset);
    assert.ok(y < 6.55 - i * 0.2, 'buried island tread ' + i);
  }

const sky = createSkyDome(),
  sea = createMediterraneanSea();
const lighting = createLightingSystem(new THREE.Scene(), sky.uniforms, sea.uniforms);
const infra = buildRegionalInfrastructure(design, lighting);
const water = buildRiverAndCanals();
const f = (x) => +x.toFixed(2);
const range = (xs) => [f(Math.min(...xs)), f(Math.max(...xs))];
const map = (x, z) => [f(x + 500), f(500 - z)];
const stats = (xs) => ({
  count: xs.length,
  range: range(xs),
  belowMinus20cm: xs.filter((x) => x < -0.2).length,
  above50cm: xs.filter((x) => x > 0.5).length,
});
const flat = [...design.instancesByFile].flatMap(([file, arr]) =>
  arr.map((p) => ({ ...p, file, id: file.split('/').pop().split('_')[0] })),
);
const manifest = JSON.parse(fs.readFileSync(new URL('../ASSET_MANIFEST.json', import.meta.url)));
const routes = [...design.characterRoutes, ...design.locals, ...design.vehicleRoutes, ...design.boatRoutes];
const files = new Set([...design.instancesByFile.keys(), ...routes.map((r) => r.file)]);
assert.equal(files.size, 84);
assert.deepEqual(
  [design.characterRoutes.length, design.vehicleRoutes.length, design.boatRoutes.length],
  [18, 4, 4],
);
const objects = new Map();
let count = 0;
for (const a of [...manifest.environment, ...manifest.characters]) {
  const file = './' + a.file;
  const bytes = fs.readFileSync(new URL('../' + a.file, import.meta.url));
  const len = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + len));
  const tris = gltf.meshes
    .flatMap((m) => m.primitives)
    .reduce((s, p) => s + gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
  if (!files.has(file) || a.triangles !== tris || a.size_bytes !== bytes.length)
    assert.fail('Check manifest' + ' ' + a.file);
  count += tris * (design.instancesByFile.get(file)?.length || 0);
  if (file.includes('/Characters/')) {
    if (!gltf.animations?.some((a) => a.name === 'Walk_in_place') || !gltf.skins?.length)
      assert.fail('Check rig' + ' ' + file);
  }
  if (!design.instancesByFile.has(file) && !file.includes('V06')) continue;
  // Strip material references in memory to load geometry in Node without an image decoder.
  gltf.materials = gltf.materials.map(() => ({ doubleSided: true }));
  gltf.buffers[0].uri = 'data:application/octet-stream;base64,' + bytes.subarray(28 + len).toString('base64');
  const { scene } = await new GLTFLoader().parseAsync(JSON.stringify(gltf), '');
  if (file.includes('B03_ElevatedStation')) {
    const parts = [];
    scene.traverse((o) => {
      if (o.isMesh) parts.push(o);
    });
    for (const o of parts) {
      const installed = installedGeometry('B03', o.geometry);
      if (installed) o.geometry = installed;
      else o.removeFromParent();
    }
    assert.ok(
      parts.some((m) => m.parent),
      'station clocks',
    );
  }
  objects.set(file, scene);
}
console.log('Unique, static placements, static triangles', files.size, flat.length, count);
for (const p of flat) {
  const obj = objects.get(p.file).clone();
  obj.position.set(p.x, p.y, p.z);
  obj.rotation.y = p.rotY;
  obj.scale.setScalar(p.scale);
  obj.updateMatrixWorld(true);
  p.obj = obj;
  p.box = new THREE.Box3().setFromObject(obj);
}
for (const s of SECTOR_PRESETS) {
  const { x, z } = mapToWorld(...s.mapTarget);
  if (ground(x, z) > s.ty) assert.fail('Buried aim' + ' ' + s.id);
}
for (const [i, road] of ROAD_NETWORK.entries()) {
  const pos = infra.group.children[i].geometry.attributes.position;
  const points = Array.from({ length: pos.count }, (_, k) => new THREE.Vector3().fromBufferAttribute(pos, k));
  const mid = points.filter((p, k) => k % 2 === 0).map((p, k) => p.clone().lerp(points[k * 2 + 1], 0.5));
  const grades = mid
    .slice(1)
    .map((p, k) => Math.abs(p.y - mid[k].y) / Math.hypot(p.x - mid[k].x, p.z - mid[k].z));
  assert.ok(Math.max(...grades) < 0.21, road.name + ' grade');
  const buried = mid.filter((p) => p.y < ground(p.x, p.z) - 0.01).length;
  assert.equal(buried, 0, road.name);
  assert.ok(
    mid.every((p) => p.y > 0),
    road.name + ' flooded',
  );
  console.log(
    road.name,
    'buried',
    buried,
    'below sea',
    mid.filter((p) => p.y < 0).length,
    'of',
    mid.length,
    'peak grade %',
    f(100 * Math.max(...grades)),
    'min Y',
    f(Math.min(...mid.map((p) => p.y))),
  );
}
const inland = [];
const r = water.children[0].geometry.attributes.position;
let centers = [],
  edges = [];
for (let i = 0; i < r.count; i += 2) {
  const a = new THREE.Vector3().fromBufferAttribute(r, i),
    b = new THREE.Vector3().fromBufferAttribute(r, i + 1);
  for (const p of [a, b])
    if (Number.isFinite(ground(p.x, p.z))) {
      edges.push(p.y - ground(p.x, p.z));
      if (p.y > 0.2) inland.push(edges.at(-1));
    }
  const c = a.lerp(b, 0.5);
  if (Number.isFinite(ground(c.x, c.z))) centers.push(c.y - ground(c.x, c.z));
}
console.log('River center / edge above rendered terrain', stats(centers), stats(edges));
assert.ok(centers.length > 400 && Math.min(...centers) > 0);
assert.ok(inland.length > 800 && Math.max(...inland) < 0);
console.log('Inland water edge vs bank', stats(inland));
let pans = 0;
for (const pool of water.children
  .slice(3)
  .filter((o) => o.geometry.type === 'PlaneGeometry')
  .concat(water.children[1])) {
  pool.updateMatrixWorld();
  const pos = pool.geometry.attributes.position;
  const gaps = Array.from({ length: pos.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(pool.matrixWorld),
  ).map((p) => p.y - ground(p.x, p.z));
  if (pool.geometry.type === 'PlaneGeometry') {
    pans++;
    assert.ok(
      gaps.every((g) => Math.abs(g - 0.14) < 0.01),
      'Salt pan clearance',
    );
  }
  console.log('Water', map(pool.position.x, pool.position.z), range(gaps));
}
console.log(
  'Tram center vs ground',
  stats(infra.tramCurve.getSpacedPoints(286).map((p) => p.y - ground(p.x, p.z))),
);
assert.equal(pans, 7);
for (const [id, n, left, right] of [
  ['K07', 10, 'conn_deck_west_end', 'conn_deck_east_end'],
  ['G07', 8, 'conn_boardwalk_w', 'conn_boardwalk_e'],
  ['T06', 27, 'conn_track_w', 'conn_track_e'],
]) {
  const tiles = flat.filter((p) => p.id === id);
  assert.equal(tiles.length, n);
  const socket = (p, name) => p.obj.getObjectByName(name).getWorldPosition(new THREE.Vector3());
  const gaps = tiles.slice(1).map((p, i) => socket(p, left).distanceTo(socket(tiles[i], right)));
  console.log(id, 'max joint gap (m)', Math.max(...gaps));
  assert.ok(Math.max(...gaps) < 0.001, id + ' gap');
  if (id === 'K07')
    for (const p of [socket(tiles[0], left), socket(tiles.at(-1), right)]) {
      assert.ok(Math.abs(p.y - ground(p.x, p.z)) < 0.15);
      console.log('Landing', map(p.x, p.z), 'deck above grade', f(p.y - ground(p.x, p.z)));
    }
}
for (const p of flat.filter((p) => /^(B|H|K0[1234])/.test(p.id))) {
  let gaps = [];
  p.obj.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.y < p.y + 0.05) gaps.push(v.y - ground(v.x, v.z));
    }
  });
  if (gaps.some((g) => Math.abs(g) > 1)) assert.fail('Base vertices >1m from ground' + ' ' + p.id);
}
const origins = new Set();
for (const p of flat) {
  const key = [p.x, p.y, p.z].join(',');
  const q = origins.has(key);
  origins.add(key);
  if (q) assert.fail('Identical origin ' + p.id + ' at ' + map(p.x, p.z));
}
function samples(a, b, spacing = 0.5) {
  const length = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const steps = Math.max(1, Math.ceil(length / spacing));
  return Array.from({ length: steps }, (_, i) =>
    mapToWorld(a[0] + ((b[0] - a[0]) * i) / steps, a[1] + ((b[1] - a[1]) * i) / steps),
  );
}
const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);
for (const route of routes) {
  const pts = route.mapPts;
  const points = (route.shuttle ? pts.slice(0, -1) : pts).flatMap((a, i) =>
    samples(a, pts[(i + 1) % pts.length]),
  );
  if (design.boatRoutes.includes(route)) {
    const rocks = infra.group.children.filter(
      (o) => o.geometry?.parameters?.width === 8 && o.geometry.parameters.depth === 5.5,
    );
    rocks.forEach((o) => o.updateMatrixWorld());
    const boxes = rocks.map((o) => ({
      inverse: o.matrixWorld.clone().invert(),
      local: new THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position),
    }));
    const hits = points.filter(({ x, z }) =>
      boxes.some((b) => b.local.containsPoint(new THREE.Vector3(x, 0, z).applyMatrix4(b.inverse))),
    );
    console.log(
      route.id,
      'ground height',
      range(points.map(({ x, z }) => ground(x, z))),
      'inside breakwater',
      hits.length,
      hits.length ? map(hits[0].x, hits[0].z) : '',
    );
    assert.equal(hits.length, 0, route.id);
    if (!route.speed) {
      const boat = objects.get(route.file).clone();
      boat.position.set(points[0].x, -0.28, points[0].z);
      boat.rotation.y = route.rotY;
      boat.scale.setScalar(route.scale);
      boat.updateMatrixWorld();
      const gaps = [];
      boat.traverse((o) => {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const p = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          gaps.push(p.y - ground(p.x, p.z));
        }
      });
      assert.ok(
        gaps.every((g) => g > 0),
        route.id,
      );
      console.log(
        'Moored boat vertices above ground at neutral pose',
        gaps.filter((v) => v > 0).length,
        'of',
        gaps.length,
        range(gaps),
      );
    }
  } else if (design.vehicleRoutes.includes(route)) {
    let off = 0,
      wet = 0;
    for (const { x, z } of points) {
      ray.set(new THREE.Vector3(x, 250, z), down);
      if (!ray.intersectObjects(infra.group.children.slice(0, ROAD_NETWORK.length), false).length) off++;
      if (
        ground(x, z) < 0 &&
        !ray
          .intersectObjects(infra.group.children.slice(0, ROAD_NETWORK.length), false)
          .some((hit) => hit.point.y > 0)
      )
        wet++;
    }
    assert.equal(off + wet, 0, route.id);
    console.log(route.id, 'off ribbons', off, 'of', points.length, 'below sea', wet);
  } else {
    const contacts = new Map(),
      gaps = [];
    for (const { x, z } of points) {
      const y = route.fixedY ?? getTerrainHeight(x, z);
      gaps.push(y - ground(x, z));
      // Vertical segment through the torso. A hit indicates an intersecting surface.
      ray.set(new THREE.Vector3(x, y + 1.05, z), down);
      ray.far = 0.7;
      for (const p of flat) {
        if (
          x < p.box.min.x ||
          x > p.box.max.x ||
          z < p.box.min.z ||
          z > p.box.max.z ||
          y + 0.35 > p.box.max.y ||
          y + 1.05 < p.box.min.y
        )
          continue;
        if (!contacts.has(p.id) && ray.intersectObject(p.obj, true).length) contacts.set(p.id, map(x, z));
      }
      ray.far = Infinity;
    }
    assert.equal(contacts.size, 0, route.id);
    console.log(
      route.id,
      'origin vs terrain',
      range(gaps),
      'torso intersections',
      Object.fromEntries(contacts),
    );
  }
}
for (const hour of [6, 8.2, 10.5, 13.5, 17.8, 19.6]) {
  console.log(
    lighting.updateTimeOfDay(hour),
    sky.uniforms.uHorizonColor.value.getHexString(),
    lighting.sun.color.getHexString(),
    f(lighting.sun.intensity),
  );
}
const vegetation = flat.filter(
  (p) =>
    p.district === 'Terraced Old Town' ||
    p.district.endsWith('Forest') ||
    p.district.endsWith('Woodland') ||
    p.district === 'Southeast Coastal Pines' ||
    p.district === 'Riverbank Flora',
);
console.log(
  'Old Town trees, forest ground plants, riverbank plants',
  vegetation.filter((p) => p.district === 'Terraced Old Town' && p.id.startsWith('TR')).length,
  vegetation.filter((p) => p.district !== 'Riverbank Flora' && p.id.startsWith('F')).length,
  vegetation.filter((p) => p.district === 'Riverbank Flora').length,
);
assert.ok(vegetation.some((p) => p.district === 'Terraced Old Town' && p.id.startsWith('TR')));
assert.ok(vegetation.some((p) => p.district !== 'Riverbank Flora' && p.id.startsWith('F')));
assert.ok(vegetation.some((p) => p.district === 'Riverbank Flora'));
const crossings = new Map();
const line = infra.tramCurve.getSpacedPoints(600);
for (const [i, a] of line.slice(0, -1).entries()) {
  const dir = line[i + 1].clone().sub(a);
  ray.set(a, dir.clone().normalize());
  ray.far = dir.length();
  for (const p of flat) {
    if (!p.box.intersectsBox(new THREE.Box3().setFromPoints([a, line[i + 1]]))) continue;
    const hit = ray.intersectObject(p.obj, true)[0];
    if (hit) crossings.set(p.id + ' at ' + map(p.x, p.z).join(','), map(hit.point.x, hit.point.z));
  }
}
console.log('Tram centerline intersections', Object.fromEntries(crossings));
const g07 = flat.find((p) => p.id === 'G07');
const socket = g07.obj.getObjectByName('conn_boardwalk_e')?.getWorldPosition(new THREE.Vector3());
if (socket) console.log('Boardwalk socket, terrain', f(socket.y), f(ground(socket.x, socket.z)));
// A spatial index makes the swept probes cheap even for all of the street trim.
const cells = new Map();
function register(obj, name) {
  const box = new THREE.Box3().setFromObject(obj);
  const rec = { obj, name, box };
  for (let x = Math.floor(box.min.x / 10); x <= Math.floor(box.max.x / 10); x++)
    for (let z = Math.floor(box.min.z / 10); z <= Math.floor(box.max.z / 10); z++) {
      const key = x + z * 1024;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(rec);
    }
}
for (const p of flat) {
  if (p.id === 'T06') continue; // the installed track excludes the staging base
  register(p.obj, p.id + '@' + Math.round(p.mx) + ',' + Math.round(p.my));
}
infra.group.updateMatrixWorld(true);
infra.group.traverse((o) => {
  if (!o.isMesh) return;
  if (o.isInstancedMesh) {
    for (let i = 0; i < o.count; i++) {
      const piece = new THREE.Mesh(o.geometry, o.material);
      o.getMatrixAt(i, piece.matrix);
      piece.matrix.premultiply(o.matrixWorld);
      piece.matrixAutoUpdate = false;
      piece.updateMatrixWorld(true);
      const v = piece.getWorldPosition(new THREE.Vector3());
      register(piece, 'trim@' + map(v.x, v.z));
    }
  } else if (o.material.opacity === 1) register(o, o.name || o.geometry.type);
});
// Sample the straight tram's swept body, including the overhang at both termini.
const tramObstacles = new Set();
const start = infra.tramCurve.getPoint(0),
  end = infra.tramCurve.getPoint(1);
for (let x = start.x - 5.33; x <= end.x + 5.33; x += 0.2)
  for (const side of [-1.35, -0.68, 0, 0.68, 1.35]) {
    const z = start.z + side;
    ray.set(new THREE.Vector3(x, start.y + 3.2, z), down);
    ray.far = 3.09;
    for (const { obj, box, name } of cells.get(Math.floor(x / 10) + 1024 * Math.floor(z / 10)) || []) {
      if (box.max.y <= start.y + 0.1 || x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z)
        continue;
      if (ray.intersectObject(obj, true).length) tramObstacles.add(name);
    }
  }
console.log('Tram body obstructions', [...tramObstacles]);
assert.equal(tramObstacles.size, 0);
const hitsByRoute = {};
const supportByRoute = {};
for (const spec of routes) {
  const boat = design.boatRoutes.includes(spec),
    vehicle = design.vehicleRoutes.includes(spec);
  const route = createPath(spec, getTerrainHeight, boat);
  const p = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    hits = new Set();
  let unsupported = 0;
  const [w, h] = [...manifest.characters, ...manifest.environment].find(
    (r) => './' + r.file === spec.file,
  ).dimensions_m;
  if (vehicle) {
    assert.equal(route.bends.length, 2);
    assert.ok(route.points.at(-1).distanceTo(route.points[0]) < 0.001);
    assert.ok(
      route.points.slice(1).every((p, i) => p.distanceTo(route.points[i]) < 2.5),
      spec.id + ' jump',
    );
  }
  let maxTreadGap = 0,
    misses = 0;
  const road = vehicle ? infra.group.getObjectByName(spec.district) : null,
    rotation = new THREE.Euler(),
    normal = new THREE.Vector3();
  const intervals = Math.ceil(route.total / 0.35);
  for (let j = 0; j <= intervals; j++) {
    const d = (j * route.total) / (intervals || 1);
    samplePath(route, d, p, dir);
    if (!route.total) dir.set(Math.sin(spec.rotY), 0, Math.cos(spec.rotY));
    if (vehicle) {
      rotation.y = Math.atan2(dir.x, dir.z);
      assert.ok(seatVehicle(road, p, rotation), spec.id);
      normal.set(0, 1, 0).applyEuler(rotation);
    }
    const radius = boat ? w * spec.scale * 0.55 : vehicle ? w * 0.5 : 0.27;
    for (const side of [-radius, 0, radius]) {
      const x = p.x + dir.z * side,
        z = p.z - dir.x * side;
      const floor = boat ? -1.65 : p.y + (vehicle ? 0.29 : 0.32),
        top = p.y + h * 0.9;
      const terrainY = ground(x, z);
      if (vehicle) {
        ray.set(new THREE.Vector3(x, p.y + 1, z), down);
        ray.far = 2;

        const hit = ray.intersectObject(road, false)[0];
        if (!hit) misses++;
        else
          maxTreadGap = Math.max(
            maxTreadGap,
            Math.abs(hit.point.y - p.y + ((x - p.x) * normal.x + (z - p.z) * normal.z) / normal.y),
          );
      }
      if (terrainY > floor) hits.add('terrain');
      let support = terrainY;
      ray.set(new THREE.Vector3(x, top, z), down);
      ray.far = top - p.y + 1;
      for (const { obj, box, name } of cells.get(Math.floor(x / 10) + 1024 * Math.floor(z / 10)) || []) {
        if (
          x < box.min.x ||
          x > box.max.x ||
          z < box.min.z ||
          z > box.max.z ||
          box.min.y > top ||
          box.max.y < p.y - 1
        )
          continue;
        const hit = ray.intersectObject(obj, true)[0];
        if (!hit) continue;
        if (hit.point.y > floor) hits.add(name);
        else support = Math.max(support, hit.point.y);
      }
      if (!side && !vehicle && !boat && Math.abs(support - p.y) > 0.125) {
        unsupported++;
        if (unsupported <= 5) console.log('off ground', spec.id, map(x, z), p.y, support);
      }
    }
  }
  if (vehicle) {
    console.log(spec.id, 'missing pavement', misses, 'peak lateral road-plane residual (m)', maxTreadGap);
    assert.equal(misses, 0);
    assert.ok(maxTreadGap < 0.05, spec.id);
  }
  hitsByRoute[spec.id] = [...hits];
  if (unsupported) supportByRoute[spec.id] = unsupported;
}
console.log('Clearance probes', hitsByRoute, 'unsupported', supportByRoute);

assert.equal(crossings.size, 0);
assert.deepEqual(supportByRoute, {});
for (const [id, hits] of Object.entries(hitsByRoute)) assert.deepEqual(hits, [], id);

await checkStreets(infra, water, flat);
