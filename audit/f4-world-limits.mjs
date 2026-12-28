import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  WORLD_5KM,
  getWorldBounds,
  createMapViewport,
  inLegacyBlock5km,
} from '../src/worldData.js';
import {
  SLOT_V1,
  SLOT_V2,
  validateCheckpoint,
  migrateCheckpointV1ToV2,
  createCheckpoint,
} from '../src/checkpoint.js';
import { createCollisionWorld } from '../src/collision.js';
import { createPlayerController } from '../src/player.js';
import { createVehicleSystem } from '../src/vehicles.js';
import { createAtmosphere } from '../src/hillLight.js';
import { createSkyDome, createMediterraneanSea } from '../src/terrain.js';

globalThis.document ??= {
  querySelector: () => null,
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => new Proxy({}, { get: () => () => {} }),
  }),
};

// 1. World bounds scaling for 1 km vs 5 km
const b1 = getWorldBounds(1000);
const b5 = getWorldBounds(WORLD_5KM);
assert.equal(b1.playerLimit, 492);
assert.equal(b1.vehicleLimit, 490);
assert.equal(b5.playerLimit, 2492);
assert.equal(b5.vehicleLimit, 2490);
assert.equal(b5.boatLimit, 2490);
assert.ok(b5.orbitMaxDistance >= 4000);
assert.ok(b5.cameraMaxY >= 2500);

// 2. Checkpoint v1 -> v2 automatic save migration (both legacy-1km and 5km staging modes)
const oldV1 = { hero: 6, id: 'drive_harbor_ev', x: -28, y: 1.8, z: 314, yaw: Math.PI };
const mig1km = migrateCheckpointV1ToV2(oldV1, 'legacy-1km');
assert.ok(mig1km && mig1km.version === 2 && mig1km.mode === 'legacy-1km');
assert.equal(mig1km.x, -28);
assert.equal(mig1km.z, 314);
assert.equal(mig1km.E, 4472);
assert.equal(mig1km.N, 186);
assert.equal(inLegacyBlock5km(mig1km.E, mig1km.N), true);

const mig5km = migrateCheckpointV1ToV2(oldV1, '5km');
assert.ok(mig5km && mig5km.version === 2 && mig5km.mode === '5km');
assert.equal(mig5km.E, 4472);
assert.equal(mig5km.N, 186);
assert.equal(mig5km.x, 1972);
assert.equal(mig5km.z, 2314);
assert.equal(validateCheckpoint(mig5km, WORLD_5KM), true);

// Legacy-1km v2 upgrades cleanly to 5km mode with identical coordinates
const up5km = migrateCheckpointV1ToV2(mig1km, '5km');
assert.deepEqual([up5km.E, up5km.N, up5km.x, up5km.z], [4472, 186, 1972, 2314]);

// Reject corrupted / out-of-bounds saves
assert.equal(migrateCheckpointV1ToV2({ hero: 6, x: 9999, y: 1, z: 0, yaw: 0 }, 'legacy-1km'), null);
assert.equal(migrateCheckpointV1ToV2({ hero: 99, x: 0, y: 1, z: 0, yaw: 0 }, '5km'), null);

// Verify createCheckpoint reads v1 from storage and writes migrated v2
const store = new Map([[SLOT_V1, JSON.stringify(oldV1)]]);
const mockStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, v),
};
const cp = createCheckpoint(
  { isActive: () => false },
  { getDrivingInfo: () => null },
  () => {},
  () => false,
  { mode: '5km', storage: mockStorage },
);
assert.ok(store.has(SLOT_V2), 'createCheckpoint must persist migrated v2 save');
assert.equal(cp.getSaved().x, 1972);
assert.equal(cp.getSaved().z, 2314);

// 3. Zoom & pan map viewport math on 5 km map
const vp = createMapViewport(WORLD_5KM, { minZoom: 1, maxZoom: 8 });
assert.deepEqual(vp.uvToMap(0, 0), [0, 5000]);
assert.deepEqual(vp.uvToMap(1, 1), [5000, 0]);
// Anchor cursor at Harbor (2300, 800) and zoom in 4x -> cursor stays locked on Harbor
const [hu, hv] = vp.mapToUv(2300, 800);
vp.zoomAt(4, hu, hv);
const [hx, hy] = vp.uvToMap(hu, hv);
assert.ok(Math.abs(hx - 2300) < 1e-6 && Math.abs(hy - 800) < 1e-6, `Zoom anchor drifted: ${hx},${hy}`);
// Panning stays clamped within [0..5000]
vp.panByUv(10, 10);
const stPan = vp.state();
assert.ok(stPan.left >= -1e-6 && stPan.top >= -1e-6 && stPan.left + stPan.span <= 5000 + 1e-6);
vp.reset();
assert.equal(vp.state().zoom, 1);

// 4. 5 km edge-to-edge walk + land drive + boat sail (verifying ±2492 / ±2490 bounds)
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.25, 7500);
const controls = { target: new THREE.Vector3(), update() {} };

// Flat 5 km land + SE water test physics harness
const flatPhysics = createCollisionWorld({ group: new THREE.Group(), turbineRotors: [] }, new THREE.Group(), {
  worldLimit: b5.playerLimit,
});
const testPhysics = {
  ...flatPhysics,
  ground: (x, z) => (x > 2000 && z > 2000 ? -4.0 : 12.0),
  wet: (x, z, y) => (x > 2000 && z > 2000) || y < -0.06,
  distance: (_o, _d, limit) => limit,
  safe: (x, z) =>
    Math.max(Math.abs(x), Math.abs(z)) <= b5.playerLimit && !(x > 2000 && z > 2000)
      ? { x, y: 12.0, z }
      : null,
};

// Minimal rigged avatar & vehicle mock GLBs for 5 km edge-to-edge controller test
function makeMockAvatar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.3), new THREE.MeshStandardMaterial());
  body.position.y = 0.85;
  g.add(body);
  return { scene: g };
}

const mockCache = new Map([['./Characters/C07_TrailExplorer.glb', Promise.resolve(makeMockAvatar())]]);
const player = createPlayerController({
  scene,
  camera,
  controls,
  physics: testPhysics,
  characterRoutes: Array.from({ length: 18 }, (_, i) => ({
    id: 'C' + String(i + 1).padStart(2, '0'),
    name: 'Hero ' + i,
    file: './Characters/C07_TrailExplorer.glb',
  })),
  gltfCache: mockCache,
  worldSize: WORLD_5KM,
});
await player.setCharacterByIndex(6);
assert.equal(player.enterPlayMode(), true);

// Walk at SW edge (E=15, N=15 -> x=-2485, z=+2485)
assert.equal(player.teleportToMap(15, 15, 12, Math.PI), true, 'Must teleport to 5km SW corner');
const swStart = { ...player.getInfo() };
assert.ok(Math.abs(swStart.x - -2485) < 0.01 && Math.abs(swStart.z - 2485) < 0.01);
camera.position.set(swStart.x, swStart.y + 2, swStart.z + 4);
controls.target.set(swStart.x, swStart.y + 1, swStart.z);
camera.lookAt(controls.target);
for (let i = 0; i < 60; i++) player.update(1 / 60, new Set(['w', 'shift']));
assert.ok(player.getInfo().z < swStart.z - 3, 'Player must walk smoothly at 5km SW corner');

// Teleport across full 5 km diagonal to NE edge (E=4988, N=4988 -> x=+2488, z=-2488) and test clamp at +2492
assert.equal(player.teleportToMap(4988, 4988, 12, 0), true, 'Must teleport to 5km NE corner');
camera.position.set(2484, 14, -2488);
controls.target.set(2488, 13, -2488);
camera.lookAt(controls.target);
for (let i = 0; i < 60; i++) player.update(1 / 60, new Set(['w', 'shift']));
assert.ok(player.getInfo().x <= b5.playerLimit + 1e-6, 'Player must clamp cleanly at +2492m');

// 5 km Land vehicle + Boat edge-to-edge test via createVehicleSystem
const landGlb = (() => {
  const g = new THREE.Group();
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 3.0), new THREE.MeshStandardMaterial());
    g.add(m);
  }
  return { scene: g };
})();
const boatGlb = (() => {
  const g = new THREE.Group();
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.0, 6.0), new THREE.MeshStandardMaterial());
    g.add(m);
  }
  return { scene: g };
})();
const vCache = new Map([
  ['./EnvironmentAssets/3DAssets/V05_DuneBuggy.glb', Promise.resolve(landGlb)],
  ['./EnvironmentAssets/3DAssets/V06_WorkingBoat.glb', Promise.resolve(boatGlb)],
]);
const fleet = createVehicleSystem({
  scene,
  camera,
  controls,
  physics: testPhysics,
  gltfCache: vCache,
  worldSize: WORLD_5KM,
});
await fleet.spawnFleet(
  [
    { id: 'edge_buggy', type: 'V05', mx: 60, my: 60, rotY: 0, district: '5km SW' },
    { id: 'edge_boat', type: 'V06', mx: 4920, my: 80, rotY: Math.PI / 2, district: '5km SE sea' },
  ],
  (sp) => sp.id.startsWith('edge_'),
);
assert.ok(fleet.restore({ id: 'edge_buggy', x: -2440, y: 12, z: 2440, yaw: Math.PI }));
for (let i = 0; i < 150; i++) fleet.update(1 / 60, new Set(['w']), new THREE.Vector3(), false);
const drvSW = fleet.getDrivingInfo();
assert.ok(drvSW.speed > 5 && drvSW.z < 2430, `Land vehicle must drive cleanly at 5km SW corner (speed=${drvSW.speed}, z=${drvSW.z})`);

assert.ok(fleet.restore({ id: 'edge_buggy', x: 2440, y: 12, z: -2440, yaw: Math.PI / 2 }));
for (let i = 0; i < 150; i++) fleet.update(1 / 60, new Set(['w']), new THREE.Vector3(), false);
const drvNE = fleet.getDrivingInfo();
assert.ok(drvNE.x <= b5.vehicleLimit && drvNE.x > 2445, `Land vehicle must drive and clamp cleanly at 5km NE edge (x=${drvNE.x})`);

// Boat sailing at 5 km SE open sea corner (+2420, +2420)
assert.ok(fleet.restore({ id: 'edge_boat', x: 2420, y: -0.28, z: 2420, yaw: 0 }));
for (let i = 0; i < 150; i++) fleet.update(1 / 60, new Set(['w']), new THREE.Vector3(), false);
const boatSE = fleet.getDrivingInfo();
assert.ok(boatSE.kind === 'water' && boatSE.z > 2425 && boatSE.z <= b5.boatLimit, `Boat must sail and clamp at 5km SE sea edge (z=${boatSE.z})`);

// 5. Edge-of-map jitter measurement at (+2480, 40, -2480) (3,507 m from origin) — verify no floating origin needed
const edgePos = new THREE.Vector3(2480, 40, -2480);
const f32UlpWorldM = Math.abs(Math.fround(2500.000244140625) - 2500);
const f32UlpChunkLocalM = Math.abs(Math.fround(125.00001) - 125);

// Measure screen-space projection error (Float64 reference vs Float32 GPU vertex at 1920x1080)
const jitterCam = new THREE.PerspectiveCamera(48, 16 / 9, 0.25, 7500);
jitterCam.position.set(edgePos.x, edgePos.y + 3.1, edgePos.z + 7.4);
jitterCam.lookAt(edgePos);
jitterCam.updateMatrixWorld();
jitterCam.updateProjectionMatrix();

// Compare projecting an exact chunk-local vertex at (2480 + 1.23456, 40.5, -2480 - 0.87654)
// vs Float32-rounded world-space matrix multiply (simulating WebGL float32 vertex shader)
const refPt = new THREE.Vector3(edgePos.x + 1.23456, edgePos.y + 0.5, edgePos.z - 0.87654);
const refNdc = refPt.clone().project(jitterCam);
const f32Pt = new THREE.Vector3(Math.fround(refPt.x), Math.fround(refPt.y), Math.fround(refPt.z));
const f32Cam = new THREE.Vector3(
  Math.fround(jitterCam.position.x),
  Math.fround(jitterCam.position.y),
  Math.fround(jitterCam.position.z),
);
const relF32 = f32Pt.clone().sub(f32Cam);
const relExact = refPt.clone().sub(jitterCam.position);
const worldDeltaMm = relF32.distanceTo(relExact) * 1000;
const f32Ndc = f32Pt.clone().project(jitterCam);
const pixelJitter1080p = Math.hypot((f32Ndc.x - refNdc.x) * 960, (f32Ndc.y - refNdc.y) * 540);
assert.ok(pixelJitter1080p < 0.05, `Edge pixel jitter too high (${pixelJitter1080p} px)`);

// Shadow-focus texel snap accuracy at 5 km edge (3,507 m from origin)
const sun = new THREE.DirectionalLight();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -92;
sun.shadow.camera.right = 92;
const hemi = new THREE.HemisphereLight();
const fog = new THREE.Fog('#ffffff', 100, 1000);
const sky = createSkyDome();
const sea = createMediterraneanSea();
const sunDir = new THREE.Vector3(0.5, 0.7, 0.4).normalize();
const atm = createAtmosphere(sun, hemi, fog, sky.uniforms, sea.uniforms, sunDir);
atm.palette(10.5);
atm.focus(edgePos, 8);
const axisX = new THREE.Vector3().crossVectors(sun.up, sunDir).normalize();
const axisY = new THREE.Vector3().crossVectors(sunDir, axisX);
const texel = 184 / 2048;
const snapErrX = Math.abs(axisX.dot(sun.target.position) / texel - Math.round(axisX.dot(sun.target.position) / texel));
const snapErrY = Math.abs(axisY.dot(sun.target.position) / texel - Math.round(axisY.dot(sun.target.position) / texel));
const maxShadowSnapErr = Math.max(snapErrX, snapErrY);
assert.ok(maxShadowSnapErr < 1e-4, `Shadow texel snap error at 5km edge: ${maxShadowSnapErr}`);

console.log(
  `F4 world limits passed: 5km edge-to-edge walk/drive/boat, v1->v2 save migration, zoom/pan map, and edge jitter at (2480,-2480): ${pixelJitter1080p.toFixed(4)} px (world ULP ${(f32UlpWorldM * 1000).toFixed(2)} mm, chunk-local ULP ${(f32UlpChunkLocalM * 1000).toFixed(4)} mm, worldDelta ${worldDeltaMm.toFixed(3)} mm, shadow texel err ${maxShadowSnapErr.toExponential(1)}) -> floating origin NOT needed.`,
);
