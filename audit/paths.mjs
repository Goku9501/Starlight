import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { walkAround } from '../src/footpaths.js';

const actor = { position: new Vector3() },
  goal = new Vector3(5, 0, 0);
const parked = (x, z) => Math.abs(x - 2.6) < 1.25 && Math.abs(z) < 1.18;
const road = {
  distance: () => Infinity,
  occupied: (x, y, z) => parked(x, z),
  safe: (x, z) => (parked(x, z) || z < -0.2 ? null : { y: 0 }),
};
const route = walkAround(road, actor, goal);
assert.ok(route?.at(-1).distanceTo(goal) < 0.54);
assert.ok(route.every((p) => p.z >= 0 && !parked(p.x, p.z)));
assert.ok(route.some((p) => p.z > 1.18));
assert.equal(walkAround({ ...road, distance: () => 0.2 }, actor, goal), undefined);
assert.equal(walkAround({ ...road, safe: () => ({ y: 0.5 }) }, actor, goal), undefined);
assert.equal(walkAround({ ...road, safe: () => null }, actor, goal), undefined);
const hero = { position: new Vector3(2.64, 0, 0) };
const avoid = walkAround({ ...road, occupied: () => false, safe: () => ({ y: 0 }) }, actor, goal, hero);
assert.ok(avoid?.every((p) => p.distanceTo(hero.position) >= 0.84));
console.log(
  'Local routing around a parked vehicle and the player passed. Rejected walls, high ledges and water.',
);
