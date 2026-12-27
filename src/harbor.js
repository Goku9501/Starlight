import * as T from 'three';
// Matching world-space sockets for the existing metal ladders and working berths.
export const ladders = [448, 498].flatMap((x) => [
  { x: x + 2.65 - 500, z: 338.98, y: 0.88, yaw: Math.PI },
  { x: x + 2.02 - 500, z: 336.38, y: 2.21, yaw: Math.PI },
  { x: x - 2.52 - 500, z: 336.38, y: 2.21, yaw: Math.PI },
  { x: x - 2.52 - 500, z: 339.2, y: 0.886, yaw: Math.PI },
]);
ladders.push({ x: -322.9, z: 414.98, y: 2.21, yaw: -Math.PI / 2 });
export const berths = [
  { x: -52, z: 347.5, yaw: 0, name: 'West Pier' },
  { x: -2, z: 347.5, yaw: 0, name: 'East Pier' },
  { x: -314, z: 413, yaw: Math.PI / 2, name: 'Isle' },
  // Visitor slips line up with the outer third of the low decks, clear of
  // the gangway, ladder sockets and each pier's resident boat.
  { x: -55.4, z: 347.5, yaw: 0, name: 'West Pier' },
  { x: -5.4, z: 347.5, yaw: 0, name: 'East Pier' },
  { x: -314, z: 409.6, yaw: Math.PI / 2, name: 'Isle' },
];
export function nearestBerth(v) {
  const p = v.root.position;
  let distance = Infinity,
    berth;
  // Keep an approach locked to the chosen slip even if another one opens.
  let available = false;
  for (const b of v.moor ? [v.moor] : berths) {
    const d = Math.hypot(p.x - b.x, p.z - b.z);
    const free = !v.berthBlocked?.(b);
    if ((free && !available) || (free === available && d < distance)) {
      available = free;
      berth = b;
      distance = d;
    }
  }
  const delta = berth.yaw - v.yaw;
  return { berth, distance, angle: Math.atan2(Math.sin(delta), Math.cos(delta)) };
}
export function berthHelp(v) {
  const { berth, distance, angle } = nearestBerth(v);
  if (v.dockBlocked) return 'Berth obstructed · back away and realign';
  if (v.moor) return 'Mooring  ·  steer to cancel';
  if (distance < 1.7 && Math.abs(angle) < 0.35 && Math.abs(v.speed) < 0.65)
    return 'F  ·  Step ashore at ' + berth.name;
  if (distance < 12)
    return Math.abs(v.speed) > 2 ? 'Space  ·  Slow for ' + berth.name : 'B  ·  Moor at ' + berth.name;
  const p = v.root.position,
    a = Math.atan2(berth.x - p.x, berth.z - p.z) - v.yaw;
  return (
    (Math.cos(a) > 0.96 ? '↑' : Math.sin(a) > 0 ? '←' : '→') +
    '  ' +
    berth.name +
    '  ·  ' +
    Math.round(distance) +
    ' m'
  );
}

// Each point in the wake stays where it was emitted, including during turns.
export function wakeTrail(scene) {
  const n = 85,
    geo = new T.BufferGeometry(),
    pos = new T.Float32BufferAttribute(new Float32Array(n * 12), 3);
  const colors = new T.Float32BufferAttribute(new Float32Array(n * 16), 4),
    indices = [];
  const trail = [];
  for (let j = 1; j < n; j++)
    for (const side of [0, 2]) {
      const k = j * 4 + side;
      indices.push(k - 4, k - 3, k, k, k - 3, k + 1);
    }
  geo.setAttribute('position', pos);
  geo.setAttribute('color', colors);
  geo.setIndex(indices);
  const foam = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false }),
  );
  foam.name = 'Bow wash';
  foam.renderOrder = 5;
  foam.frustumCulled = false;
  foam.visible = false;
  scene.add(foam);
  let timer = 0;
  return (dt, p, yaw, speed) => {
    timer += dt;
    for (const point of trail) point.age += dt;
    while (trail.length && trail.at(-1).age > 2.35) trail.pop();
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    if (Math.abs(speed) > 0.55 && timer > 0.029) {
      const x = p.x - s * 2.54,
        z = p.z - c * 2.54;
      if (trail.length && Math.hypot(x - trail[0].x, z - trail[0].z) > 3) trail.length = 0;
      trail.unshift({ x, z, s, c, age: 0, strength: Math.min(1, Math.abs(speed) * 0.14) });
      if (trail.length > n) trail.pop();
      timer = 0;
    }
    foam.visible = trail.length > 1;
    if (!foam.visible) return;
    trail.forEach(({ x, z, s, c, age, strength }, j) => {
      for (let i = 0; i < 4; i++) {
        const d =
          (i < 2 ? -1 : 1) *
          (0.48 + age * 1.96 * strength + (i % 2) * (0.44 + strength * 0.72) + Math.sin(age * 7) * 0.13);
        pos.setXYZ(4 * j + i, x + d * c, 0.122 + 0.026 * Math.cos(x + z + d), z - d * s);
        colors.setXYZW(4 * j + i, 0.75, 1, 0.99, strength * (1 - age / 2.35) * (i % 2 ? 0.68 : 0.05));
      }
    });
    geo.setDrawRange(0, (trail.length - 1) * 12);
    pos.needsUpdate = colors.needsUpdate = true;
  };
}
