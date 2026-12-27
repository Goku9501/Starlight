import * as T from 'three';
import { createVehicleSystem, VEHICLE_SPECS } from '../src/vehicles.js';
import { ROAD_NETWORK, crossesRiver } from '../src/routes.js';
import assert from 'node:assert/strict';

export async function checkDriving(physics) {
  const camera = new T.PerspectiveCamera();
  const gltfCache = new Map(
    Object.values(VEHICLE_SPECS).map((s) => [s.file, Promise.resolve({ scene: new T.Group() })]),
  );
  const fleet = createVehicleSystem({
    scene: new T.Scene(),
    camera,
    physics,
    controls: { target: new T.Vector3() },
    gltfCache,
  });
  await fleet.spawnFleet();
  const car = fleet.enterVehicle(fleet.vehicles.find((v) => v.type === 'V02'));
  const keys = new Set(['w']);
  // The in-engine motion capture found a separate snag just before the
  // first rail post. Start outside the span and reproduce that input.
  car.root.position.set(151, 9.04, 279.6);
  car.yaw = Math.atan2(1, 0.13);
  car.speed = 10;
  // Keep the original steer pulse and distance target. Allow for the
  // slower power curve and approach braking. A stall still fails immediately.
  for (let i = 0; i < 235; i++) {
    if (i === 28) keys.add('d');
    if (i === 40) keys.delete('d');
    fleet.update(1 / 60, keys, null, false);

    if (!car.speed || car.root.position.x > 184) break;
  }
  console.log('Coastal entrance to beyond the last post', car.root.position.x + 500);
  assert.ok(car.root.position.x > 184, 'First coastal rail post');
  keys.delete('d');
  for (const road of ROAD_NETWORK) {
    const bridge = road.pts.filter(([x, n]) => crossesRiver(x, n));
    if (!bridge.length) continue;
    const [x0, n0, y0] = bridge[0],
      [x1, n1, y1] = bridge.at(-1);
    const yaw = Math.atan2(x1 - x0, n0 - n1);
    for (const reverse of [false, true])
      for (const side of [-1, 1]) {
        const a = yaw + (reverse ? Math.PI : 0),
          c = Math.cos(a),
          s = Math.sin(a);
        const [x, n, y] = reverse ? bridge.at(-1) : bridge[0];
        car.root.position.set(
          x - 500 + c * side * (road.width / 2 - 1.5),
          y,
          500 - n - s * side * (road.width / 2 - 1.5),
        );
        car.yaw = a + side * 0.22;
        car.steerAngle = 0;
        car.speed = 12;
        const start = car.root.position.clone();
        let farthest = 0;
        for (let j = 0; j < 310; j++) {
          fleet.update(1 / 60, keys, null, false);
          assert.ok(car.speed > 0, 'Stalled on ' + road.name);
          const pos = car.root.position;
          const distance = (pos.x - start.x) * s + (pos.z - start.z) * c;
          farthest = Math.max(farthest, distance);
          if (distance >= Math.hypot(x0 - x1, n1 - n0)) break;
        }
        console.log(road.name, reverse, side, +farthest.toFixed(2), car.speed.toFixed(2));
        assert.ok(farthest >= Math.hypot(x0 - x1, n1 - n0), 'Bridge snag on ' + road.name);
      }
  }
}
