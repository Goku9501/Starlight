import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { adaptiveResolution, graphics, pixelRatio, profiles } from '../src/quality.js';
import { terrainTiles } from '../src/terrain.js';
import { N } from '../src/earthworks.js';
import { detourSteps, walkAround } from '../src/footpaths.js';
import { batch, updateVisibility, residentDetail } from '../src/lod.js';

const auto = adaptiveResolution();
assert.equal(auto.frame(34,true),false);
for (let i=0; i<120; i++) auto.frame(16.7,true);
assert.equal(auto.frame(34,true),true);
assert.equal(auto.scale,.8);
for (let s=0; s<19; s++) {
  for (let i=0; i<60; i++) auto.frame(16.7,true);
  assert.equal(auto.sample(59),false);
}
for (let i=0; i<60; i++) auto.frame(16.7,true);
assert.equal(auto.sample(60),true);
auto.reset();
assert.equal(auto.frame(95), false);
for (let i = 0; i < 12; i++) assert.equal(auto.frame(16.7), false);
for (let i = 0; i < 3; i++) assert.equal(auto.frame(25), false);
assert.equal(auto.frame(25), true);
assert.equal(auto.scale, 0.9);
for (let i = 0; i < 25; i++) assert.equal(auto.frame(25), false);
for (let i = 0; i < 180; i++) auto.frame(35);
assert.equal(auto.scale, 0.6);
for (let i = 0; i < 6; i++) auto.sample(60);
assert.ok(auto.scale > 0.6);
auto.reset();
assert.equal(auto.scale, 1);
assert.equal(auto.sample(52), false);
assert.equal(auto.sample(60), false);
assert.equal(auto.sample(51), false);
assert.equal(auto.sample(52), true);
assert.equal(auto.scale, 0.9);
for (let i = 0; i < 10; i++) auto.sample(23);
assert.equal(auto.scale, 0.6);
for (let i = 0; i < 5; i++) assert.equal(auto.sample(60), false);
assert.equal(auto.sample(60), true);
for (let i = 0; i < 60; i++) auto.sample(60);
assert.equal(auto.scale, 1);
for (const profile of Object.values(profiles)) {
  Object.assign(graphics, profile);
  for (const recording of [false, true])
    for (const [width, height] of [
      [3840, 2160],
      [1280, 832],
      [390, 844],
    ]) {
      const r = pixelRatio(2, width, height, recording, 1);
      assert.ok(
        r <= profile.ratio &&
          width * height * r * r <= Math.min(recording ? 921600 : Infinity, profile.pixels) + 1e-6,
      );
    }
}
Object.assign(graphics, profiles.high);

// Only unchanged source meshes can share distant geometry. Draw ranges
// hide seated body parts and drape vertices are animated per character.
const residentSource = new T.BoxGeometry(1,1,1);
function residentAtDistance(geometry, drape) {
  const mesh = new T.SkinnedMesh(geometry,new T.MeshBasicMaterial());
  mesh.material.userData.drape = drape;
  const update = residentDetail(mesh);
  update({position:new T.Vector3(0,0,45)});
  const far = mesh.geometry;
  assert.notEqual(far,geometry);
  update({position:new T.Vector3(0,0,3)});
  assert.equal(mesh.geometry,geometry);
  return far;
}
assert.equal(residentAtDistance(residentSource),residentAtDistance(residentSource));
assert.notEqual(residentAtDistance(residentSource,[0,4]),residentAtDistance(residentSource,[0,4]));
const seated = residentSource.clone();
seated.setDrawRange(0,6);
assert.notEqual(residentAtDistance(seated),residentAtDistance(seated));

// Check that all original, oriented triangles occur exactly once in terrain tiles.
const geo = new T.PlaneGeometry(1000, 1000, N, N);
const tiles = terrainTiles(new T.Mesh(geo));
const seen = new Uint8Array(N * N * 2);
const vertex = new T.Vector3();
for (const { geometry: g } of tiles.children) {
  assert.equal(g.attributes.position, geo.attributes.position);
  const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) {
    const a = ix[i],
      col = a % (N + 1);
    const second = ix[i + 1] - a === 1;
    const tri = 2 * (Math.floor(a / (N + 1)) * N + col) - (second ? 2 * N - 1 : 0);
    for (let k = 0; k < 3; k++) {
      assert.equal(ix[i + k], geo.index.array[3 * tri + k]);
      assert.ok(g.boundingBox.containsPoint(vertex.fromBufferAttribute(g.attributes.position, ix[i + k])));
    }
    seen[tri]++;
  }
}
assert.ok(seen.every((n) => n === 1));

// Visibility changes must repack instance IDs without re-uploading unchanged matrices.
const parent = new T.Group(),
  source = new T.Group(),
  meshes = [];
source.add(new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial()));
const placements = [0, 40].map((x) => ({ x, y: 0, z: -6, scale: 1, rotY: 0 }));
const update = batch('H01_house.glb', { scene: source }, placements, parent, { dimensions_m: [1] }, meshes);
const camera = new T.PerspectiveCamera(55, 1, 0.1, 2000);
updateVisibility(camera, [update]);
const mesh = meshes[0];
assert.equal(mesh.count, 1);
const version = mesh.instanceMatrix.version;
updateVisibility(camera, [update]);
assert.equal(mesh.instanceMatrix.version, version);
camera.position.x = 40;
updateVisibility(camera, [update]);
assert.ok(mesh.instanceMatrix.version > version);
assert.equal(mesh.userData.instancedMeta.placements[0], placements[1]);
camera.position.z = 80;
updateVisibility(camera, [update]);
assert.ok(!mesh.visible && meshes[1].visible);
camera.position.z = 300;
updateVisibility(camera, [update]);
assert.ok(!mesh.visible && !meshes[1].visible && meshes[2].visible);
camera.position.z = 900;
Object.assign(graphics, profiles.low);
updateVisibility(camera, [update]);
assert.ok(meshes.every((m) => !m.visible));
Object.assign(graphics, profiles.high);

const actor = { position: new T.Vector3() },
  goal = new T.Vector3(5, 0, 0);
let probes = 0;
const floor = {
  distance: () => Infinity,
  occupied: () => false,
  safe: () => {
    probes++;
    return { y: 0 };
  },
};
const expected = walkAround(floor, actor, goal);
const job = detourSteps(floor, actor, goal);
let next;
do {
  probes = 0;
  next = job.next();
  assert.ok(probes <= 1);
} while (!next.done);
assert.deepEqual(next.value, expected);

// Check referenced vertices. Unused positions can hide a missing trunk in the bounds.
const manifest = JSON.parse(readFileSync('ASSET_MANIFEST.json'));
const trees = manifest.environment.filter((asset) => /\/TR0/.test(asset.file));
assert.equal(trees.length, 6);
for (const tree of trees) {
  const bytes = readFileSync(tree.file);
  const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const model = await new GLTFLoader().parseAsync(data, '');
  const levels = [];
  batch(tree.file, model, [{ x: 0, y: 0, z: 0, rotY: 0, scale: 1 }], new T.Group(), tree, levels);
  assert.ok(levels.length >= 3);
  for (const { geometry } of levels.slice(-2)) {
    let base = Infinity;
    for (const i of geometry.index.array) base = Math.min(base, geometry.attributes.position.getY(i));
    assert.ok(Math.abs(base) < 0.01, `${tree.file} trunk ends at ${base} m`);
  }
}
console.log(
  'Resolution hysteresis, preset budgets, exact terrain coverage, instance reuse, tree bases and incremental navigation passed.',
);
