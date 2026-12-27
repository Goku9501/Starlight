import { checkDriving } from './driving.mjs';
import assert from 'node:assert/strict';
import { installedGeometry } from '../src/lod.js';
import * as T from 'three';
import { createCollisionWorld } from '../src/collision.js';
import { createPlayerController } from '../src/player.js';
import { getTerrainHeight } from '../src/terrain.js';
import { SECTOR_PRESETS } from '../src/worldDesigner.js';
export async function checkStreets(infra, water, flat) {
  const physics = createCollisionWorld(infra, water);
  for (const { id, obj } of flat) {
    const draws = [];
    obj.traverse((mesh) => {
      if (!mesh.isMesh) return;
      // check-world has already fitted B03 clocks to the new station.
      const geometry = id === 'B03' ? mesh.geometry : installedGeometry(id, mesh.geometry);
      if (geometry) draws.push({ mesh: { geometry }, matrices: [mesh.matrixWorld] });
    });
    physics.register(id, [obj.matrixWorld], draws);
  }
  // Verify support at low vertices of the building shell independently of its own floor.
  const foundationRay = new T.Raycaster();
  const foundations = infra.group.getObjectByName('Public works masonry');
  assert.ok(foundations);
  for (const p of flat.filter((p) => /^(H0[12346]|K0[123])/.test(p.id))) {
    let gap = 0;
    p.obj.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (v.y > p.y + 0.025 || v.y - getTerrainHeight(v.x, v.z) < 0.15) continue;
        foundationRay.set(v, new T.Vector3(0, -1, 0));
        foundationRay.far = 0.15;
        if (!foundationRay.intersectObject(foundations, false).length)
          gap = Math.max(gap, v.y - getTerrainHeight(v.x, v.z));
      }
    });
    assert.equal(gap, 0, 'Exposed ' + p.id + ' at ' + p.mx + ',' + p.my);
  }
  const camera = new T.PerspectiveCamera(),
    controls = { target: new T.Vector3() };
  const player = createPlayerController({
    physics,
    scene: new T.Scene(),
    camera,
    controls,
    characterRoutes: [{ id: 'C07', file: 'hero' }],
    gltfCache: new Map([['hero', Promise.resolve({ scene: new T.Group() })]]),
  });
  await player.setCharacterByIndex(0);
  player.enterPlayMode();
  const results = [];
  for (const site of SECTOR_PRESETS.slice(1)) {
    const ok = player.teleportToMap(...(site.arrival ?? site.mapTarget));
    const { mx, my } = player.getInfo();
    assert.ok(ok && Math.hypot(mx - site.arrival[0], my - site.arrival[1]) < 0.1, site.id + ' safe arrival');
  }
  const forward = new Set(['w']);
  for (const [x, n, x2, n2] of [
    [424, 186, 424, 244],
    [520, 186, 520, 244],
    [531, 456, 531, 484],
    [472, 176, 472, 244],
    [495, 348, 538, 348],
    [550, 348, 599, 348],
    [544, 548, 544, 580],
    [448, 175, 448, 159],
    [498, 175, 498, 159],
    [158, 87, 179, 87],
    [544, 486, 544, 516],
    [544, 516, 544, 522],
    [472, 196, 461, 196],
    [472, 196, 484, 196],
    [472, 216, 461, 216],
    [472, 216, 484, 216],
    [472, 236, 461, 236],
    [472, 236, 484, 236],
    [598, 348, 598, 339],
  ]) {
    const dist = Math.hypot(x2 - x, n2 - n);
    const yaw = Math.atan2(x2 - x, n - n2);
    const floor = (x, n) =>
      physics.ground(x - 500, 500 - n, Math.max(1, getTerrainHeight(x - 500, 500 - n) + 2.1));
    for (const hz of [20, 60])
      for (const back of [false, true]) {
        const [a, b, c, d] = back ? [x2, n2, x, n] : [x, n, x2, n2];
        player.setWorldPose(a - 500, floor(a, b), 500 - b, yaw + (back ? Math.PI : 0));
        camera.lookAt(controls.target);
        let maxDrop = 0;
        for (let i = 0; i < (dist / 1.85 + 0.5) * hz; i++) {
          const p = player.getInfo();
          if (Math.hypot(p.mx - c, p.my - d) < 0.16) break;
          player.update(1 / hz, forward);
          maxDrop = Math.max(maxDrop, p.y - player.getInfo().y);
          if (Math.hypot(player.getInfo().mx - p.mx, player.getInfo().my - p.my) < 0.001) break;
        }
        const { mx, my } = player.getInfo();
        results.push({
          hz,
          from: [a, b],
          to: [c, d],
          end: [mx, my, player.getInfo().y].map((v) => +v.toFixed(2)),
          maxDrop: +maxDrop.toFixed(2),
          arrived: Math.hypot(mx - c, my - d) < 0.16,
        });
      }
  }
  console.table(results);
  assert.deepEqual(
    results.filter((r) => !r.arrived || r.maxDrop > 0.38),
    [],
  );
  await checkDriving(physics);
}
