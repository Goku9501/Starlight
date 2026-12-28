import * as THREE from 'three';
import { ROADS_DATA, RIVERS_DATA, BRIDGES_DATA } from './worldData.js';

// East, north, finished surface elevation. Loaded from world/roads.json.
const legacyRoadStep = ROADS_DATA.legacy.sampleStepM;
export const ROAD_NETWORK = ROADS_DATA.legacy.roads.map(({ name, width, color, controls }) => {
  const curve = new THREE.CatmullRomCurve3(controls.map(([x, y, h]) => new THREE.Vector3(x, h, y)));
  const samples = [curve.getPoint(0)];
  for (let i = 0; i < controls.length - 1; i++) {
    const span = new THREE.CurvePath();
    const section = Array.from({ length: 101 }, (_, j) =>
      curve.getPoint((i + j / 100) / (controls.length - 1)),
    );
    for (let j = 1; j < section.length; j++) span.add(new THREE.LineCurve3(section[j - 1], section[j]));
    const count = Math.ceil(span.getLength() / legacyRoadStep);
    for (let j = 1; j <= count; j++) {
      const p = span.getPoint(j / count);
      p.y = THREE.MathUtils.lerp(controls[i][2], controls[i + 1][2], j / count);
      samples.push(p);
    }
  }
  return { name, width, color, controls, pts: samples.map((p) => [p.x, p.z, p.y]) };
});

// A shared level platform at both ends of the quarry access road prevents
// one ribbon cutting diagonally through the other at different elevations.
for (const { mx: x, my: n, y, roads, radius } of ROADS_DATA.legacy.junctions) {
  for (const i of roads)
    for (const p of ROAD_NETWORK[i].pts) {
      const d = Math.hypot(p[0] - x, p[1] - n);
      if (d < radius) p[2] = THREE.MathUtils.lerp(y, p[2], THREE.MathUtils.smoothstep(d, 7, radius));
    }
}
// Widen the road at the turnaround bays. Build both directions and the
// semicircles from the same cross sections used for the pavement.
for (const road of ROAD_NETWORK) road.widths = road.pts.map(() => road.width);
for (const { roadIndex: index, first, last, radius } of ROADS_DATA.legacy.turnarounds) {
  const road = ROAD_NETWORK[index],
    { pts, widths } = road;
  const end = pts.length - 1 - last;
  const edge = (i, r) => {
    const [x, n, y] = pts[i],
      dx = pts[i + 1][0] - pts[i - 1][0],
      dn = pts[i + 1][1] - pts[i - 1][1];
    const scale = r / Math.hypot(dx, dn);
    return [x + dn * scale, n - dx * scale, y];
  };
  for (let i = 0; i < pts.length; i++) {
    const d = Math.min(Math.abs(i - first), Math.abs(i - end));
    widths[i] = THREE.MathUtils.lerp(2 * (radius + 2.25), road.width, THREE.MathUtils.smoothstep(d, 4, 11));
  }
  const mapPts = [],
    bends = [];
  for (const sign of [1, -1]) {
    const from = sign > 0 ? first : end,
      to = sign > 0 ? end : first;
    for (let i = from; i !== to; i += sign) {
      const d = Math.min(i - first, end - i);
      // Stay on the right through the long straight sections as well as the turnarounds.
      const lane = THREE.MathUtils.lerp(radius, road.width * 0.225, THREE.MathUtils.smoothstep(d, 0, 10));
      mapPts.push(edge(i, sign * lane));
    }
    const begin = mapPts.length;
    for (let i = 0; i < 36; i++) {
      const angle = (i * Math.PI) / 36,
        off = sign * radius * Math.cos(angle);
      let along = radius * Math.sin(angle),
        j = to;
      while (true) {
        const k = j + sign;
        const length = Math.hypot(pts[j][0] - pts[k][0], pts[j][1] - pts[k][1]);
        if (along <= length) {
          const b = edge(k, off);
          mapPts.push(edge(j, off).map((v, c) => THREE.MathUtils.lerp(v, b[c], along / length)));
          break;
        }
        j = k;
        along -= length;
      }
    }
    bends.push([begin, mapPts.length]);
  }
  road.circuit = { mapPts, bends };
}

export const RIVER = new THREE.CatmullRomCurve3(
  RIVERS_DATA.legacy.river.controls.map(([x, y, h]) => new THREE.Vector3(x, h, y)),
)
  .getSpacedPoints(RIVERS_DATA.legacy.river.samples)
  .map((p) => [p.x, p.z, p.y]);

// Movement uses distance in metres, including ramps. Only closed paths wrap around.
export function createPath(spec, ground, sea = false) {
  const points = spec.mapPts.map(
    ([mx, my, y]) =>
      new THREE.Vector3(mx - 500, sea ? -0.28 : (y ?? spec.fixedY ?? ground(mx - 500, 500 - my)), 500 - my),
  );
  if (points.length > 1 && !spec.shuttle) points.push(points[0].clone());
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + points[i].distanceTo(points[i - 1]));
  return {
    points,
    lengths,
    total: lengths.at(-1),
    shuttle: spec.shuttle,
    bends: spec.bends?.map(([a, b]) => [lengths[a], lengths[b]]),
    ground: !sea && spec.fixedY == null && spec.mapPts[0].length < 3 ? ground : null,
  };
}
export function samplePath(path, dist, pos, dir) {
  const { total, points, lengths, shuttle } = path;
  if (!total) {
    pos.copy(points[0]);
    dir.set(0, 0, 1);
    return;
  }
  const phase = THREE.MathUtils.euclideanModulo(dist, shuttle ? 2 * total : total);
  const back = phase >= total,
    d = back ? 2 * total - phase : phase;
  let a = 0,
    b = points.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (lengths[m] < d) a = m;
    else b = m;
  }
  pos.lerpVectors(points[a], points[b], (d - lengths[a]) / (lengths[b] - lengths[a] || 1));
  if (path.ground) pos.y = path.ground(pos.x, pos.z);
  dir
    .subVectors(points[b], points[a])
    .normalize()
    .multiplyScalar(back ? -1 : 1);
}

// The road meshes are authored in world coordinates. Use the local road plane
// under the chassis, including roll when a vehicle turns across a grade.
const axleHits = [], axleProbe = new THREE.Raycaster(),
  up = new THREE.Vector3(0, 1, 0);
axleProbe.ray.direction.set(0, -1, 0);
axleProbe.far = 2;
export function seatVehicle(road, position, rotation) {
  axleProbe.ray.origin.copy(position).y += 1;
  axleHits.length=0;
  const contact = axleProbe.intersectObject(road, false,axleHits)[0];
  if (!contact) return false;
  position.y = contact.point.y;
  const normal = contact.face.normal.applyAxisAngle(up, -rotation.y);
  rotation.set(Math.atan2(normal.z, normal.y), rotation.y, -Math.asin(normal.x), 'YXZ');
  return true;
}

// The road builder and the driving constraint share the same guardrail spans.
const riverCrossingClearance = BRIDGES_DATA.legacy.riverCrossingClearanceM;
export const crossesRiver = (x, n) => RIVER.some(([a, b]) => Math.hypot(a - x, b - n) < riverCrossingClearance);
const decks = [];
for (const road of ROAD_NETWORK) {
  for (let i = 1; i < road.pts.length; i++) {
    const [x, n, y] = road.pts[i],
      [a, b] = road.pts[i - 1];
    if (crossesRiver(x, n)) decks.push([a - 500, 500 - b, x - a, b - n, y, road.widths[i] / 2]);
  }
}
// Extra GLB/structural bridge decks from world/bridges.json (e.g., Lighthouse truss causeway).
for (const d of BRIDGES_DATA.legacy.extraDecks) decks.push([d.ax, d.az, d.dx, d.dz, d.y, d.halfWidth]);

export function bridgeContact(x, z, y, yaw, halfW, halfL) {
  let nearest = Infinity,
    hit = null;
  for (const [ax, az, dx, dz, h, r] of decks) {
    if (Math.abs(h - y) > 1.5) continue;
    const u = x - ax,
      v = z - az,
      ll = dx * dx + dz * dz,
      t = (u * dx + v * dz) / ll;
    const end = Math.max(0, -t, t - 1);
    // Protect the approach before the nose reaches the first upright.
    if (end * end * ll > (halfL + 2.5) ** 2) continue;
    const length = Math.sqrt(ll),
      nx = dz / length,
      nz = -dx / length;
    const side = u * nx + v * nz,
      dist = side * side + ll * end * end;
    if (dist >= nearest || Math.abs(side) > r + 0.15) continue;
    nearest = dist;
    const across = nx * Math.sin(yaw) + nz * Math.cos(yaw);
    const extent = halfW * Math.sqrt(Math.max(0, 1 - across * across)) + halfL * Math.abs(across);
    const sign = Math.sign(side);
    hit = { push: Math.abs(side) + extent + 0.19 - r, nx: sign * nx, nz: sign * nz, across: sign * across };
  }
  return hit;
}
