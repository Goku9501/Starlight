import * as THREE from 'three';

// East, north, finished surface elevation. Renderers and traffic share these samples.
export const ROAD_NETWORK = [
  [
    'Ochre Coastal Highway',
    7.5,
    '#706960',
    [
      [842, 976, 55],
      [822, 916, 47],
      [822, 907, 47],
      [822, 899, 47],
      [828, 842, 36],
      [852, 790, 25],
      [866, 688, 12],
      [866, 588, 12],
      [846, 484, 18],
      [828, 376, 17],
      [812, 284, 14],
      [744, 236, 10],
      [648, 220, 9],
      [614, 204, 6],
      [572, 186, 2.4],
    ],
  ],
  [
    'Harbor Boulevard',
    7,
    '#746f69',
    [
      [298, 196, 6.5],
      [344, 190, 4],
      [388, 186, 2],
      [416, 186, 1.72],
      [472, 186, 1.72],
      [530, 186, 1.72],
      [572, 186, 2.4],
    ],
  ],
  [
    'Oasis & Downtown Arterial',
    6.5,
    '#9c8b75',
    [
      [472, 186, 1.72],
      [472, 200, 2],
      [472, 220, 4.6],
      [472, 244, 7.6],
      [477, 270, 9],
      [491, 311, 9.68],
      [494, 348, 9.68],
      [495, 389, 12],
      [500, 448, 20],
      [511, 481, 25.4],
      [544, 484, 27.8],
      [582, 489, 28],
      [592, 532, 28.12],
      [586, 571, 28.12],
      [544, 580, 28.12],
      [503, 568, 28.12],
      [496, 532, 28.12],
      [500, 448, 20],
    ],
  ],
  [
    'Quarry Rim & Canyon Road',
    6.5,
    '#877463',
    [
      [316, 193, 5.4],
      [332, 292, 8],
      [368, 368, 14.1],
      [392, 452, 19],
      [452, 524, 25],
      [496, 532, 28.12],
    ],
  ],
  [
    'Solar Basin & Observatory Switchback',
    6,
    '#b88c5a',
    [
      [496, 532, 28.12],
      [471, 576, 28],
      [404, 636, 33],
      [328, 696, 37],
      [268, 768, 46],
      [220, 806, 55],
      [104, 814, 74],
      [53, 821, 82],
      [43, 840, 85],
      [95, 848, 93],
      [212, 850, 111],
      [230, 867, 114],
      [212, 884, 118],
      [169, 894, 121],
      [152, 897, 121],
    ],
  ],
  [
    'Terraced Olive Valley Lane',
    5.5,
    '#bf9961',
    [
      [544, 580, 28.12],
      [504, 672, 34],
      [492, 764, 37],
      [536, 848, 40],
      [636, 896, 44],
      [728, 932, 51],
      [777, 913, 47],
      [822, 907, 47],
    ],
  ],
  [
    'Wind-Mesa Access Road',
    5.5,
    '#7f7768',
    [
      [592, 532, 28.12],
      [684, 464, 26],
      [772, 396, 23],
      [825, 345, 16],
    ],
  ],
  [
    'Quarry Haul Road',
    6.5,
    '#ab6946',
    [
      [392, 452, 19],
      [314, 432, 20],
      [230, 401, 23],
      [165, 392, 24],
      [95, 405, 24],
      [68, 461, 22],
      [94, 517, 15],
      [148, 530, 13],
      [165, 498, 10],
      [140, 482, 8],
    ],
  ],
  [
    'Solar Station Lane',
    4.4,
    '#be9862',
    [
      [297, 580, 28],
      [283, 590, 28],
      [296, 647, 31],
      [328, 696, 37],
    ],
  ],
].map(([name, width, color, controls]) => {
  const curve = new THREE.CatmullRomCurve3(controls.map(([x, y, h]) => new THREE.Vector3(x, h, y)));
  const samples = [curve.getPoint(0)];
  for (let i = 0; i < controls.length - 1; i++) {
    const span = new THREE.CurvePath();
    const section = Array.from({ length: 101 }, (_, j) =>
      curve.getPoint((i + j / 100) / (controls.length - 1)),
    );
    for (let j = 1; j < section.length; j++) span.add(new THREE.LineCurve3(section[j - 1], section[j]));
    const count = Math.ceil(span.getLength() / 1.75);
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
for (const [x, n, y, a, b] of [
  [392, 452, 19, 3, 7],
  [316, 193, 5.53, 1, 3],
  [825, 345, 16, 0, 6],
  [544, 580, 28.12, 2, 5],
  [496, 532, 28.12, 2, 4],
  [592, 532, 28.12, 2, 6],
  [328, 696, 37, 4, 8],
]) {
  for (const i of [a, b])
    for (const p of ROAD_NETWORK[i].pts) {
      const d = Math.hypot(p[0] - x, p[1] - n);
      const radius = a === 1 ? 15 : b === 8 ? 39 : 24;
      if (d < radius) p[2] = THREE.MathUtils.lerp(y, p[2], THREE.MathUtils.smoothstep(d, 7, radius));
    }
}
// Widen the road at the turnaround bays. Build both directions and the
// semicircles from the same cross sections used for the pavement.
for (const road of ROAD_NETWORK) road.widths = road.pts.map(() => road.width);
for (const [index, first, last, radius] of [
  [0, 8, 8, 3.3],
  [1, 8, 8, 3],
  [5, 18, 9, 4.3],
  [7, 9, 9, 4.8],
]) {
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
  [
    [576, 1014, 49],
    [584, 924, 39],
    [552, 848, 36],
    [548, 764, 32],
    [568, 688, 29],
    [636, 632, 26],
    [676, 544, 22],
    [652, 448, 17],
    [617, 372, 9],
    [630, 296, 6],
    [672, 224, 4],
    [708, 164, 0.1],
    [721, 134, 0],
  ].map(([x, y, h]) => new THREE.Vector3(x, h, y)),
)
  .getSpacedPoints(460)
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
export const crossesRiver = (x, n) => RIVER.some(([a, b]) => Math.hypot(a - x, b - n) < 12);
const decks = [];
for (const road of ROAD_NETWORK) {
  for (let i = 1; i < road.pts.length; i++) {
    const [x, n, y] = road.pts[i],
      [a, b] = road.pts[i - 1];
    if (crossesRiver(x, n)) decks.push([a - 500, 500 - b, x - a, b - n, y, road.widths[i] / 2]);
  }
}
// The truss causeway has its own GLB deck.
decks.push([-346, 394, 144, -90, 6.5, 2.48]);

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
