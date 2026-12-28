import * as T from 'three';

// Short-range A* around a parked car, a crowd or the end of a railing.
// Each expansion checks the floor, actors, water and the wall between cells.
// Cap the search and use a cooldown so a blocked lane cannot monopolize a frame.
export function walkAround(...args) {
  const search = detourSteps(...args);
  let result;
  do result = search.next();
  while (!result.done);
  return result.value;
}

// Snapshot the start because searching can span multiple simulation ticks.
export function* detourSteps(physics, actor, goal, hero) {
  const start = actor.position.clone();
  const step = 0.66;
  const target = goal.clone().sub(start);
  target.y = 0;
  const length = target.length();
  if (length < 0.24) return;
  target.setLength(Math.min(5.25, length)).add(start);
  const sample = new T.Vector3(),
    heading = new T.Vector3();
  const known = new Map(),
    queue = [];
  function add(x, z, from) {
    if (Math.abs(x) > 10 || Math.abs(z) > 10) return;
    const key = x + z * 32;
    const cost = from ? from.cost + Math.hypot(x - from.x, z - from.z) * step : 0;
    if (known.has(key) && known.get(key).cost <= cost) return;
    const p = new T.Vector3(start.x + x * step, start.y, start.z + z * step);
    if (from) {
      heading.subVectors(p, from.p);
      heading.y = 0;
      const d = heading.length();
      heading.normalize();
      sample.copy(from.p);
      sample.y += 0.78;
      if (physics.distance(sample, heading, d + 0.24, 'wall') < d + 0.24) return;
      sample.copy(from.p).lerp(p, 0.5);
      if (physics.occupied(sample.x, from.p.y, sample.z, 0.35, actor)) return;
      const ground = physics.safe(p.x, p.z, from.p.y, actor, 0.36);
      if (!ground || Math.abs(ground.y - from.p.y) > 0.38) return;
      p.y = ground.y;
      if (hero && hero.position.distanceToSquared(p) < 0.84 * 0.84) return;
    }
    const gap = Math.hypot(target.x - p.x, target.z - p.z);
    const node = { x, z, p, from, cost, gap, score: cost + gap * 1.17 };
    known.set(key, node);
    queue.push(node);
  }
  add(0, 0);
  for (let i = 0; i < 64 && queue.length; i++) {
    let best = 0;
    for (let j = 1; j < queue.length; j++) if (queue[j].score < queue[best].score) best = j;
    const current = queue.splice(best, 1)[0];
    if (current.gap < 0.54 && current.from) {
      const route = [];
      for (let n = current; n.from; n = n.from) route.unshift(n.p);
      return route;
    }
    for (let x = -1; x <= 1; x++)
      for (let z = -1; z <= 1; z++)
        if (x || z) {
          add(current.x + x, current.z + z, current);
          yield;
        }
  }
}
