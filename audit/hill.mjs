import assert from 'node:assert/strict';
import * as T from 'three';
import {
  createLightingSystem,
  createMediterraneanSea,
  createSkyDome,
  getTerrainHeight,
} from '../src/terrain.js';
import { hillPath, hillWeight, trailDistance, puddle } from '../src/hillRoad.js';
import { hillDrive } from '../src/hillDrive.js';
import { SECTOR_PRESETS } from '../src/worldDesigner.js';
import { profiles } from '../src/quality.js';

const scene = new T.Scene(),
  sky = createSkyDome().uniforms,
  sea = createMediterraneanSea().uniforms;
const camera = new T.PerspectiveCamera();
const lighting = createLightingSystem(scene, sky, sea, camera);
const hill = new T.Vector3(-154, 9, 279),
  town = new T.Vector3(-24, 2, 320);
const mood = sky.uMood.value;
const drive = hillDrive(scene, mood);
const rig = scene.getObjectByName('Harbor headlamps');
const v = { root: new T.Group(), type: 'V05', speed: 0 };
const palette = () => [
  lighting.sun.intensity,
  lighting.fog.near,
  lighting.fog.far,
  lighting.fog.color.getHex(),
  sky.uSunDir.value.clone(),
  sky.uTopColor.value.getHex(),
  sea.uFogNear.value,
  sea.uFogFar.value,
];
for (const hour of [10.5, 17.8, 20.5]) {
  camera.position.copy(town);
  v.root.position.copy(hill);
  lighting.updateTimeOfDay(hour);
  lighting.updateShadowFocus(town);
  const outside = palette();
  camera.position.copy(hill);
  lighting.updateShadowFocus(hill);
  assert.equal(mood.x, hour === 20.5 ? 1 : 0);
  assert.equal(lighting.fog.far, hour === 20.5 ? 175 : 340);
  assert.deepEqual(palette(), outside);
  if (hour === 17.8) assert.ok(sky.uSunDir.value.y < 0.22 && lighting.sun.color.r > lighting.sun.color.b);
  if (hour === 20.5) assert.ok(lighting.sun.color.b > lighting.sun.color.r);
  drive(v, 1 / 60);
  assert.equal(rig.visible, hour === 20.5);
  if (rig.visible) {
    const lights = rig.parent.children.filter((c) => c.isSpotLight);
    assert.equal(lights.length, 2);
    assert.ok(lights.every((l) => l.intensity > 0 && l.target.position.y < l.position.y));
    v.root.rotation.y = Math.PI / 2;
    drive(v, 1 / 60);
    assert.ok(lights[0].target.getWorldPosition(new T.Vector3()).x > hill.x + 10);
    drive(null, 1 / 60);
    assert.equal(rig.visible, false);
  }
  camera.position.copy(town);
  v.root.position.copy(town);
  lighting.updateShadowFocus(town);
  assert.deepEqual(palette(), outside);
  for (const type of ['V01', 'V02', 'V03', 'V04', 'V05', 'V06']) {
    drive({ ...v, type }, 1 / 60);
    assert.equal(rig.visible, type !== 'V06' && hour === 20.5);
  }
  drive(null, 1 / 60);
  assert.equal(rig.visible, false);
  const standby = rig.parent.children.filter((c) => c.isSpotLight);
  assert.equal(standby.length, 2);
  assert.ok(standby.every((c) => c.visible && c.intensity === 0));

  const { sun, hemi, sunDir, fog } = lighting;
  const xAxis = new T.Vector3().crossVectors(sun.up, sunDir).normalize();
  const yAxis = new T.Vector3().crossVectors(sunDir, xAxis);
  const lightState = () => [
    sun.color.getHex(),
    sun.intensity,
    hemi.color.getHex(),
    hemi.intensity,
    sunDir.clone(),
    mood.clone(),
  ];
  const expected = lightState();
  for (const { shadow } of Object.values(profiles)) {
    sun.shadow.mapSize.setScalar(shadow);
    const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / shadow;
    for (const {
      id,
      mapTarget: [east, north],
      ty,
    } of SECTOR_PRESETS) {
      const point = new T.Vector3(east - 500, ty, 500 - north);
      camera.position.copy(point).add(new T.Vector3(0, 2, 7));
      lighting.updateShadowFocus(point);
      assert.deepEqual(lightState(), expected, id);
      assert.ok(fog.far >= 175 && fog.far <= 600, id);
      assert.ok(sea.uFogColor.value.equals(fog.color) && sky.uFogColor.value.equals(fog.color));
      assert.ok(sun.target.position.distanceTo(point) <= texel * Math.SQRT1_2 + 1e-8, id);
      for (const axis of [xAxis, yAxis]) {
        const pixel = axis.dot(sun.target.position) / texel;
        assert.ok(Math.abs(pixel - Math.round(pixel)) < 1e-7, id);
      }
    }
  }
  camera.position.set(0, 250, 590);
  lighting.updateShadowFocus(new T.Vector3(0, 29, 30));
  assert.equal(fog.far, 1610);
  assert.deepEqual(lightState(), expected);
}
lighting.updateTimeOfDay(19.4);
assert.ok(mood.x > 0 && mood.x < 1 && mood.z > 0 && mood.z < 1);
const glass = new T.MeshStandardMaterial();
lighting.registerNightLight(glass, 2);
assert.equal(glass.emissiveIntensity, mood.x * 2);
lighting.updateTimeOfDay(10.5);
assert.equal(glass.emissiveIntensity, 0);
assert.equal(hillWeight(0, 0), 0);
assert.equal(hillWeight(-154, 294), 1);
assert.ok(puddle(346, 221) && !puddle(346, 223));
for (const { x, z: n } of hillPath) {
  assert.ok(trailDistance(x, n) < 1e-6);
  assert.ok(getTerrainHeight(x - 500, 500 - n) > 2);
}
// The first bend must leave enough suspension travel for turning.
for (let i = 34; i <= 51; i++) {
  const p = hillPath[i],
    t = hillPath[i + 1]
      .clone()
      .sub(hillPath[i - 1])
      .normalize();
  const at = (offset) => getTerrainHeight(p.x - 500 + t.z * offset, 500 - p.z + t.x * offset);
  assert.ok(Math.abs(at(0.78) - at(-0.78)) < 0.31, 'Excessive bank at trail sample ' + i);
}
console.log('Island lighting, shadow alignment, lamp tracking, trail and bank checks passed');
