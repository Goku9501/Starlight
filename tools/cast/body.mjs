import * as T from 'three';
import {
  V,
  fit,
  PI,
  tau,
  cos,
  sin,
  sides,
  rgb,
  shade,
  ink,
  hide,
  edge,
  brass,
  steel,
  linen,
  iron,
  jade,
  at,
} from './mesh.mjs';
const smooth = T.MathUtils.smoothstep;
const bent = {
  8: {
    '-1': [
      [-301, 1114, 0],
      [-183, 1004, 104],
      [-100, 960, 127],
    ],
  },
  10: {
    '-1': [
      [-237, 1100, 51],
      [-143, 1103, 274],
      [-86, 1131, 304],
    ],
    1: [
      [258, 1100, 64],
      [155, 1102, 274],
      [65, 1129, 304],
    ],
  },
  11: {
    '-1': [
      [-247, 1102, 34],
      [-218, 927, 221],
      [-202, 904, 301],
    ],
    1: [
      [247, 1102, 34],
      [218, 927, 221],
      [202, 904, 301],
    ],
  },
  12: {
    1: [
      [304, 1110, 33],
      [267, 975, 209],
      [209, 951, 249],
    ],
  },
  13: {
    1: [
      [250, 1099, 51],
      [160, 1263, 155],
      [138, 1321, 157],
    ],
  },
  14: {
    '-1': [
      [-244, 1083, 42],
      [-102, 1064, 256],
      [1, 1074, 283],
    ],
    1: [
      [261, 1087, 44],
      [224, 1063, 262],
      [189, 1055, 287],
    ],
  },
  15: {
    '-1': [
      [-275, 1120, 40],
      [-137, 1043, 144],
      [-43, 1015, 145],
    ],
  },
  16: {
    '-1': [
      [-258, 1145, 20],
      [-311, 944, 170],
      [-326, 879, 208],
    ],
    1: [
      [250, 1096, 30],
      [185, 1092, 222],
      [94, 1121, 242],
    ],
  },
  17: {
    '-1': [
      [-237, 1058, 53],
      [-66, 989, 175],
      [51, 996, 188],
    ],
    1: [
      [237, 1058, 53],
      [67, 967, 155],
      [-48, 957, 171],
    ],
  },
  18: {
    1: [
      [240, 1097, 0],
      [281, 840, 39],
      [288, 765, 55],
    ],
  },
};
export function rigFor(a, speed) {
  const { i, wide } = a;
  const joints = [];
  function bone(name, parent, ...pos) {
    joints.push({ name, parent, pos, rotation: [] });
  }
  bone('Pelvis', -1, 0, 913, 0);
  bone('Torso', 0, 0, 1000, 0);
  bone('Head', 1, 0, 1492, 0);
  for (const t of sides) {
    const side = t < 0 ? '_R' : '_L',
      hip = t < 0 ? 3 : 6;
    bone('Hip' + side, 0, t * 93, 913, 0);
    bone('Knee' + side, hip, t * 93, 507, 0);
    bone('Ankle' + side, hip + 1, t * 93, 101, 0);
  }
  for (const t of sides) {
    const side = t < 0 ? '_R' : '_L',
      j = t < 0 ? 9 : 12;
    const [elbow, wrist, target] = bent[i]?.[t] || [
      [t * wide * 226, 1092, 1],
      [t * (wide * 242 + 3), 829, 54],
      [t * (wide * 247 + 5), 716, 73],
    ];
    bone('Shoulder' + side, 1, t * wide * 178, 1358, 0);
    bone('Elbow' + side, j, ...elbow);
    bone('Wrist' + side, j + 1, ...wrist);
    joints[j + 2].target = target;
  }
  // Alternating planted feet move backwards at the resident's world speed.
  // Solve the two leg segments for each ankle and compensate its rotation.
  const step = a.step,
    cycle = (2 * step * a.scale) / (1000 * speed),
    count = 48;
  joints[0].times = [];
  joints[0].translation = [];
  for (let k = 0; k <= count; k++) {
    const u = k / count,
      p = tau * u;
    const rot = (id, x, y = 0, z = 0) =>
      joints[id].rotation.push(...new T.Quaternion().setFromEuler(new T.Euler(x, y, z)).toArray());
    const pelvis = 913 - 8 - (812 - Math.sqrt(812 ** 2 - (step * 0.5) ** 2)) * (1 + cos(2 * p)) * 0.5;
    joints[0].times.push(u * cycle);
    joints[0].translation.push(0, pelvis, 0);
    rot(0, 0);
    rot(1, a.old ? 0.052 : 0.016, 0.07 * cos(p), 0.022 * sin(p));
    rot(2, -0.017, -0.044 * cos(p), -0.015 * sin(p));
    for (const t of sides) {
      const phase = (u + (t < 0 ? 0 : 0.5)) % 1,
        b = t < 0 ? 3 : 6,
        arm = t < 0 ? 9 : 12;
      const v = phase * 2 - 1,
        free = v >= 0;
      const f = free ? -0.5 - v + 6 * v * v - 4 * v ** 3 : 0.5 - phase * 2;
      const z = step * f,
        y = pelvis - 101 - (free ? 99 * sin(PI * v) ** 2 : 0);
      const bend = Math.acos(T.MathUtils.clamp(Math.hypot(y, z) / 812, -1, 1));
      const angle = -Math.atan2(z, y);
      rot(b, angle - bend);
      rot(b + 1, 2 * bend);
      rot(b + 2, -angle - bend + (free ? 0.16 * sin(tau * v) * sin(PI * v) ** 2 : 0));
      const fixed = !!bent[i]?.[t];
      rot(arm, fixed ? 0 : 0.4 * f, 0, fixed ? 0 : t * 0.017);
      rot(arm + 1, fixed ? 0 : -0.06 - 0.04 * sin(p) * t);
      rot(arm + 2, 0);
    }
  }
  return joints;
}
function leg(s, a, t) {
  const { i, trouser, shoe, skin } = a,
    x = 93 * t,
    thigh = t < 0 ? 3 : 6,
    knee = thigh + 1,
    ankle = thigh + 2;
  const [origin, angle, top] = {
    3: [-130, 0.018, 201],
    4: [-90, 0.45, 270],
    5: [-74, 0.56, 143],
    6: [-52, 0.46, 141],
  }[shoe];
  fit(
    s,
    shoe,
    5,
    (p) => [ankle, knee, smooth(p.y, 97, top)],
    (p, n, c) => {
      p.x -= origin;
      p.applyAxisAngle(V(0, 1, 0), angle);
      n.applyAxisAngle(V(0, 1, 0), angle);
      p.x *= -t;
      n.x *= -t;
      p.x += x;
      if (shoe === 3 && c[1] > c[0] * 1.13) return shade(jade, c[1] / 88);
      if (shoe === 5 && [9, 18].includes(i)) return c.map((x, j) => x * [0.42, 1.04, 1.9][j]);
      if (shoe === 5 && i === 15) return c.map((x) => x * 0.28);
      if (shoe === 4) return c.map((x, j) => x * [1.55, 1.7, 1.93][j]);
      return c;
    },
  );
  const flex = (p) => (p.y > 760 ? [thigh, 0, smooth(p.y, 787, 947)] : [knee, thigh, smooth(p.y, 405, 598)]);
  const stand = i === 12;
  if (![3, 6].includes(shoe)) {
    for (let k = 0; k < 8; k++) {
      const z = -50 + k * 31;
      s.block(ankle, ink, [x, 9, z], [k === 0 || k === 7 ? 80 : 105, 16, 17], 4);
    }
  }
  const cuff = stand ? 427 : [9, 18].includes(i) ? 298 : i === 14 ? 337 : top;
  const dark = shade(trouser, 0.58),
    patch = [8, 18].includes(i) ? '80644b' : dark;
  if (stand || i === 14) {
    s.loft(knee, skin, [
      [106, 35, 37, x],
      [232, 40, 49, x],
      [312, 53, 55, x, -9],
      [393, 59, 58, x, -8],
      [475, 54, 55, x],
    ]);
    s.band(knee, linen, top + 21, 47, 48, 72, x);
    for (let k = 0; k < 4; k++) s.band(knee, 'dac9a8', top + 4 + k * 14, 48, 49, 5, x);
  }
  if ([9, 18].includes(i)) {
    s.loft((p) => [ankle, knee, smooth(p.y, 98, 156)], '465557', [
      [71, 56, 59, x],
      [122, 59, 61, x],
      [154, 58, 57, x],
      [275, 68, 66, x],
      [310, 69, 71, x],
    ]);
    s.band(knee, '74644e', 298, 73, 74, 23, x);
    s.block(knee, hide, [x, 260, 70], [40, 24, 6]);
  }
  // Trouser folds are compressed around the knees, rolled hem and crotch.
  const rows = [
    [cuff - 33, 52, 51],
    [cuff - 13, 58, 60],
    [cuff, 67, 66],
    [cuff + 18, 69, 66],
    [cuff + 30, 62, 67],
    [cuff + 41, 73, 73],
    [cuff + 60, 74, 76],
  ];
  if (!stand) rows.push([409, 69, 74], [445, 69, 80], [462, 73, 74], [482, 73, 81]);
  rows.push(
    [511, 73, 80],
    [554, 75, 82],
    [607, 79, 87],
    [704, 85, 97],
    [807, 85, 99],
    [840, 82, 98],
    [880, 78, 88],
    [925, 69, 75],
    [950, 62, 69],
  );
  s.loft(
    flex,
    (p) => shade(trouser, 0.94 + 0.064 * sin(p.y * 0.085 + sin(p.x * 0.011) * 2) + 0.055 * cos(p.z * 0.04)),
    rows.map(([y, w, d]) => [y, w, d, x, 0]),
    0,
    32,
    (p, q, k) => {
      p.y += sin(2 * q + 0.57 * k) * Math.min(10, k * 3) + cos(q * 3 - 0.5 * k) * 2;
      const fold = (1 - smooth(p.y, 500, 710)) * sin(q * 2 + k * 1.12) * 6;
      p.x += 2.4 * sin(6 * q + 0.022 * p.y) + t * 2 + sin(q) * fold;
      p.z += fold * cos(q);
    },
  );
  s.band(knee, shade(trouser, 1.18), cuff, 70, 73, 34, x);
  if (stand) {
    s.loft(thigh, trouser, [
      [576, 87, 98, x],
      [601, 90, 101, x],
      [829, 98, 110, x],
      [912, 93, 107, x],
    ]);
    s.band(thigh, dark, 582, 91, 103, 18, x);
  }
  if ([7, 8, 9, 10, 13, 14, 18].includes(i)) {
    s.block(flex, patch, [x, 519, 90], [108, 129, 32], 11, 0, [-0.05, 0, -0.06 * t]);
    for (const u of sides) {
      s.pipe(
        flex,
        shade(patch, 1.45),
        [
          [x + u * 46, 466, 107],
          [x + u * 46, 524, 107],
          [x + u * 46, 574, 107],
        ],
        1.4,
      );
      for (let k = 0; k < 7; k++)
        s.rod(
          flex,
          shade(patch, 0.56),
          [x + u * 41, 473 + k * 15, 107],
          [x + u * 41, 480 + k * 15, 107],
          1,
          1,
          0,
          5,
        );
    }
  }
  if ([7, 8, 10, 12, 13].includes(i)) {
    s.block(thigh, shade(trouser, 0.84), [x + t * 70, 705, 38], [58, 142, 111], 12);
    s.block(thigh, shade(trouser, 1.13), [x + t * 86, 755, 39], [35, 53, 117], 8);
    s.oval(thigh, brass, [x + t * 103, 746, 37], [4, 7, 7], 1);
  }
  if (i === 15)
    s.pipe(
      flex,
      brass,
      rows.map(([y, w]) => [x + t * (w + 2), y, 7]),
      3,
    );
}
function arm(s, a, rig, t) {
  const { i, shirt, skin, trim } = a;
  const j = t < 0 ? 9 : 12,
    shoulder = rig[j].pos,
    elbow = rig[j + 1].pos,
    wrist = rig[j + 2].pos,
    target = rig[j + 2].target;
  const bare = [8, 10, 11, 13, 14, 16].includes(i),
    glove = [8, 10, 12, 14].includes(i),
    roll = i === 14;
  const axis = (p, b, fn) => {
    const dir = V(...b).sub(V(...p)),
      angle = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize()),
      );
    s.group(p, angle.toArray().slice(0, 3), () => fn(dir.length()));
  };
  function sleeve(bone, p, b, r1, r2, col, cuff) {
    axis(p, b, (d) => {
      const rows = [
        [-0.18, 0.25],
        [-0.115, 0.72],
        [0, 1],
        [0.2, 1],
        [0.48, 0.94],
        [0.69, 1],
        [0.755, 0.92],
        [0.8, 1.03],
        [0.85, 0.99],
        [0.9, 0.92],
        [1, 0.91],
        [1.025, 0.78],
        [1.041, 0.32],
      ];
      s.loft(
        bone,
        (v) => shade(col, 1 + 0.054 * sin(v.y * 0.089 + v.z * 0.02)),
        rows.map(([u, r]) => [u * d, r * (r1 + (r2 - r1) * u), r * (r1 + (r2 - r1) * u)]),
        0,
        26,
        (p, q, k) => {
          p.y += sin(q * 3 + k) * 4;
          p.x += 1.8 * cos(q * 5 + k * 0.32);
        },
      );
      if (cuff) {
        s.band(bone, cuff, d - 13, r2 + 4, r2 + 4, 42);
        s.band(bone, shade(cuff, 0.62), d - 30, r2 + 4.5, r2 + 4.5, 3);
        s.band(bone, i === 15 ? brass : shade(cuff, 1.25), d - 2, r2 + 5, r2 + 5, i === 15 ? 8 : 3);
      }
    });
  }
  if (roll) {
    sleeve(j, shoulder, at(shoulder, elbow, 0.65), 80, 68, shirt, trim);
    s.rod(j, skin, at(shoulder, elbow, 0.48), elbow, 50, 47);
  } else sleeve(j, shoulder, elbow, 79, 66, shirt, bare ? trim : null);
  s.oval(j, bare ? skin : shirt, elbow, [51, 52, 51]);
  if (!bare) sleeve(j + 1, elbow, wrist, 65, 49, shirt, trim);
  else {
    axis(elbow, wrist, (d) =>
      s.loft(
        j + 1,
        skin,
        [
          [0, 46, 47],
          [d * 0.22, 52, 49],
          [d * 0.42, 48, 47],
          [d * 0.75, 36, 36],
          [d, 31, 30],
        ],
        0,
        24,
      ),
    );
    if (glove) s.rod(j + 1, '65462f', at(elbow, wrist, 0.79), wrist, 47, 43);
  }
  const palm = glove ? (i === 14 ? 'aa8e52' : '554737') : skin;
  const hold = !!bent[i]?.[t];
  const bone = j + 2;
  s.oval(bone, palm, wrist, [33, 32, 32]);
  axis(wrist, target, () => {
    const wide = hold ? 42 : 38;
    s.loft(
      bone,
      palm,
      [
        [-10, 25, 22],
        [14, 34, 23],
        [49, wide, 26],
        [73, wide - 2, 20],
        [81, 30, 12],
      ],
      0,
      24,
    );
    for (let n = 0; n < 4; n++) {
      const x = (n - 1.5) * 17,
        L = [52, 61, 57, 44][n],
        finger = glove && i !== 14 ? skin : palm;
      const path = [
        [x, 68, 0],
        [x * 1.03, 84, 1],
        [x * 1.12, hold ? 99 : 73 + L * 0.65, hold ? 13 : 6],
        [x * 1.14, hold ? 94 : 73 + L, hold ? 32 : 12],
      ];
      s.pipe(bone, finger, path, 8.7, 0, 9);
      s.oval(bone, finger, path.at(-1), [8.65, 9, 8.65]);
    }
    s.pipe(
      bone,
      palm,
      [
        [t * 24, 27, 7],
        [t * 39, 47, 13],
        [t * 43, 62, 20],
        [t * (hold ? 29 : 44), 79, 28],
      ],
      12,
      0,
      10,
    );
    s.oval(bone, palm, [t * (hold ? 29 : 44), 79, 28], [12, 12, 12]);
  });
  if ([10, 17].includes(i) && t === 1) {
    s.rod(bone, iron, wrist, at(wrist, target, 0.22), 40);
    s.block(bone, iron, [wrist[0], wrist[1], wrist[2] + 35], [44, 46, 16], 6, 1);
    s.block(bone, '55ddd4', [wrist[0], wrist[1], wrist[2] + 45], [34, 32, 4], 2, 2);
  }
}
export function body(s, a, rig) {
  const { i, wide, skin, shirt, trouser, trim } = a;
  for (const t of sides) {
    leg(s, a, t);
    arm(s, a, rig, t);
  }
  s.loft(
    0,
    trouser,
    [
      [843, 110, 76],
      [874, 167, 109],
      [913, 178, 115],
      [965, 176, 110],
      [1015, 157, 105],
    ],
    0,
    40,
  );
  s.loft(
    1,
    skin,
    [
      [1345, 83, 71],
      [1422, 64, 64],
      [1510, 62, 57],
      [1555, 71, 68],
    ],
    0,
    32,
  );
  const jacket = [7, 9, 10, 12, 15, 18].includes(i),
    full = [9, 15, 18].includes(i);
  const hem = full ? 827 : jacket ? 915 : 975;
  const rows = [
    [hem, (jacket ? 212 : 179) / wide, jacket ? 157 : 128],
    [hem + 12, 214 / wide, 158],
    [hem + 27, 209 / wide, 152],
    [959, 202 / wide, 144],
    [987, 171, 121],
    [1015, 163, 115],
    [1035, 174, 119],
    [1051, 166, 113],
    [1087, 171, 117],
    [1144, 166, 118],
    [1202, 170, 120],
    [1244, 182, 125],
    [1296, 188, 123],
    [1343, 201, 113],
    [1375, 201, 99],
    [1397, 171, 85],
    [1417, 111, 74],
    [1420, 62, 59],
  ]
    .filter((r) => hem < 965 || r[0] >= 1015 || r[0] === 975)
    .sort((a, b) => a[0] - b[0]);
  const profile = (y) => {
    let k = rows.findIndex((row) => row[0] >= y);
    if (k < 1) return rows[k === 0 ? 0 : rows.length - 1];
    return at(rows[k - 1], rows[k], (y - rows[k - 1][0]) / (rows[k][0] - rows[k - 1][0]));
  };
  a.front = (x, y, extra = 0) => {
    const [, w, d] = profile(y);
    return [x, y, d * Math.sqrt(Math.max(0.01, 1 - (x / (w * wide)) ** 2)) + extra];
  };
  s.loft(
    1,
    (p) => shade(shirt, 0.95 + 0.055 * cos(p.x * 0.038 + sin(p.y * 0.016) * 2) + 0.035 * sin(p.y * 0.078)),
    rows.map(([y, w, d]) => [y, w * wide, d]),
    0,
    48,
    (p, q, k) => {
      if (jacket) p.z *= 1 + 0.49 * sin(q) ** 2 * (1 - smooth(p.y, 930, 996));
      p.y += sin(3 * q + k * 0.4) * Math.min(7, k * 1.2);
      p.z += cos(q * 7 + k * 0.4) * 2.7;
    },
  );
  if (jacket)
    s.loft(
      1,
      trim,
      [
        [hem - 3, 218, 164],
        [hem + 4, 221, 167],
        [hem + 21, 219, 165],
      ],
      0,
      48,
      (p, q) => (p.z *= 1 + 0.49 * sin(q) ** 2),
    );
  if (!full || i === 15) {
    s.band(1, edge, 1001, 192, 144, 56);
    s.band(1, hide, 1001, 195, 146, 40);
    s.block(1, brass, [0, 1002, 149], [78, 54, 12], 5, 1);
    s.block(1, edge, [0, 1002, 157], [61, 37, 5]);
    s.rod(1, brass, [-4, 1002, 161], [32, 1002, 161], 3, 3, 1);
    for (const t of sides)
      for (const x of [64, 136]) {
        let angle = Math.asin(x / 195) * t;
        s.block(1, shade(hide, 0.73), [t * x, 1002, 148 * cos(angle)], [17, 59, 8], 3, 0, [0, angle, 0]);
      }
  }
  s.band(1, trim, 1418, 85, 81, 46);
  s.band(1, shade(trim, 0.68), 1437, 86, 81, 5);
  const f = a.front;
  if (i !== 17) {
    s.panel(1, i === 15 ? linen : trim, [
      [0, 1252, 134],
      [-50, 1355, 121],
      [-72, 1404, 93],
      [0, 1415, 95],
      [72, 1404, 93],
      [50, 1355, 121],
    ]);
    for (const t of sides) {
      const lapel = [
        f(0, 1252, 10),
        f(t * 55, 1357, 13),
        [t * 65, 1428, 94],
        [t * 113, 1372, 86],
        [t * 84, 1362, 101],
        [t * 107, 1340, 107],
      ];
      s.panel(1, full ? trim : shade(shirt, 1.17), lapel);
      s.pipe(1, shade(trim, 0.58), [lapel[2], lapel[3], lapel[4], lapel[5], lapel[0]], 2);
    }
    s.pipe(
      1,
      shade(shirt, 0.48),
      rows.filter(([y]) => y < 1260).map(([y, , z]) => [0, y, z + 4]),
      2,
    );
    for (let y = 1055; y <= 1250; y += 60) s.oval(1, brass, f(8, y, 6), [7, 7, 4], 1);
  }
}
