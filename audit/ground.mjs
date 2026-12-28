import assert from 'node:assert/strict';
import * as T from 'three';
import { createNature } from '../src/nature.js';
import { build1kmTerrainMesh, getTerrainHeight } from '../src/terrain.js';
import { clearances, grassland } from '../src/groundCover.js';
import { generatePlanned1kmWorld } from '../src/worldDesigner.js';
import { ROAD_NETWORK } from '../src/routes.js';
import { hillPath } from '../src/hillRoad.js';
import { createCollisionWorld } from '../src/collision.js';

const design = generatePlanned1kmWorld();
const blocked = clearances(design);
for (const { pts } of ROAD_NETWORK) for (const [x, n] of pts) assert.ok(blocked(x, n), 'road centre');
for (const p of hillPath) assert.ok(blocked(p.x, p.z), 'dirt track');
for (const [file, placements] of design.instancesByFile) {
  if (!/\/(B|H|K0[1-4])/.test(file)) continue;
  for (const p of placements) assert.ok(blocked(p.mx, p.my), 'building footprint');
}
assert.ok(blocked(765, 682), 'salt pans');
assert.ok(!blocked(338, 280), 'pine forest');

const nature = createNature();
const p = new T.Vector3(-162.06, 0, 219);
p.y = getTerrainHeight(p.x, p.z);
const walker = {
  root: { position: p },
  isActive: () => true,
  getInfo: (out) => Object.assign(out, { grounded: true, speed: 3 }),
};
const stone = new T.InstancedMesh(new T.IcosahedronGeometry(), new T.MeshBasicMaterial(), 1);
const matrix = new T.Matrix4().makeScale(0.21, 0.1, 0.16).setPosition(p.x + 0.26, p.y, p.z);
stone.setMatrixAt(0, matrix);
nature.stone(stone, 0, matrix);
const pressure = nature.field.map.image.data;
nature.update(1 / 60, walker);
assert.equal(nature.moving.size, 1, 'foot contact across a spatial cell boundary');
assert.ok(pressure.some((x) => x > 100));
walker.isActive = () => false;
for (let i = 0; i < 180; i++) nature.update(1 / 60, walker);
assert.ok(
  pressure.every((x) => x === 0),
  'released grass recovers',
);
assert.equal(nature.moving.size, 0);
stone.getMatrixAt(0, matrix);
assert.ok(matrix.elements[12] > p.x + 0.33, 'loose stone displaced');
const pos = new T.Vector3().setFromMatrixPosition(matrix);
assert.ok(Math.abs(pos.y - getTerrainHeight(pos.x, pos.z)) < 0.06, 'settled against terrain');

// Static trunk collision and canopy response must remain independent.
const world = createCollisionWorld({ group: new T.Group(), turbineRotors: [] }, new T.Group());
world.register('TR01', [new T.Matrix4().makeTranslation(p.x, p.y, p.z)], []);
const distance = () =>
  world.distance(new T.Vector3(p.x - 2, p.y + 1, p.z), new T.Vector3(1, 0, 0), 3, 'wall');
const before = distance();
assert.ok(before > 1.6 && before < 2);
const wheel = new T.Group();
wheel.position.copy(p);
wheel.position.y += 0.3;
const car = {
  root: { position: p },
  spec: { halfL: 1.6 },
  motion: { free: null },
  runningGear: { radius: 0.3, wheels: [wheel] },
  impact: 6,
  speed: 0,
};
nature.update(1 / 60, walker, car);
assert.ok(nature.shock.w > 0 && pressure.some((x) => x > 170));
car.impact = 0;
car.motion.free = { air: true };
for (let i = 0; i < 180; i++) nature.update(1 / 60, walker, car);
assert.ok(Math.abs(nature.shock.w) < 0.001 && pressure.every((x) => x === 0));
assert.equal(distance(), before);
car.motion.free = null;
wheel.position.y += 6;
nature.update(1 / 60, walker, car);
assert.ok(
  pressure.every((x) => x === 0),
  'no pressure through an elevated roadway',
);
console.log('Ground clearances, grass recovery, stone, trunk and canopy checks passed');

// Exercise the actual terrain classifier and streaming path. Node needs
// a canvas stand-in only for painting the unrelated soil detail texture.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillRect() {}, beginPath() {}, arc() {}, fill() {} }) }),
};
const terrain = build1kmTerrainMesh();
delete globalThis.document;
const { cover, position } = terrain.geometry.attributes;
const planted = new Set();
let sand = 0;
for (let i = 0; i < cover.count; i++) {
  const x = 500 + position.getX(i),
    n = 500 - position.getZ(i);
  if (cover.getX(i) > 0.4 && !blocked(x, n)) planted.add(Math.floor(x / 100) + 10 * Math.floor(n / 100));
  if (cover.getZ(i) > 0.65) sand++;
  if (position.getY(i) < 0) assert.equal(cover.getX(i), 0);
}
console.log('Terrain samples', cover.count, 'meadow sectors (100 m)', planted.size, 'sand samples', sand);
assert.ok(planted.size >= 60 && sand > 1000);
const scene = new T.Scene();
const draw = grassland(scene, terrain, design, nature, { value: new T.Vector3() });
const camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 1000),
  frustum = new T.Frustum();
function look(x, n) {
  const h = getTerrainHeight(x - 500, 500 - n);
  camera.position.set(x - 500, h + 4, 500 - n);
  camera.lookAt(x - 500, h, 500 - n - 12);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(
    new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  );
  draw(camera, frustum);
  let total = 0;
  for (const tile of scene.children[0].children)
    if (tile.visible) {
      total += tile.count;
      for (let k = 0; k < tile.count; k += 23) {
        tile.getMatrixAt(k, matrix);
        pos.setFromMatrixPosition(matrix);
        assert.ok(!blocked(pos.x + 500, 500 - pos.z));
        assert.ok(Math.abs(pos.y - getTerrainHeight(pos.x, pos.z)) < 0.001);
      }
    }
  return total;
}
const first = look(325, 262);
assert.ok(first > 2000);
assert.ok(look(495, 777) > 2000);
assert.ok(look(257, 779) < first * 0.4);
assert.ok(look(405, 635) > 2000);
assert.equal(look(325, 262), first, 'recycling preserves the original distribution');
