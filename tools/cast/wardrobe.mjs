import {
  PI,
  tau,
  cos,
  sin,
  sides,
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
import * as T from 'three';
import { produce, gear } from './props.mjs';
import { MathUtils } from 'three';
export function wardrobe(s, a, rig) {
  const { i, shirt, trim, wide, trouser, front: f } = a;
  const seam = shade(shirt, 0.58),
    accent = shade(trim, 1.26);
  const button = (x, y, z, r = 7, c = brass) => {
    s.oval(1, shade(c, 0.45), [x, y, z], [r + 2, r + 2, 4], 1);
    s.oval(1, c, [x, y, z + 2], [r, r, 5], 1);
  };
  function flap(x, y, z, w, h, c, turn = 0) {
    s.group([x, y, z], [0, turn, 0], () => {
      const b = w / 2,
        l = h / 2;
      s.block(1, shade(c, 0.61), [0, 0, 0], [w + 4, h + 3, 29], 12);
      s.block(1, c, [0, 0, 4], [w, h, 27], 11);
      s.panel(1, shade(c, 1.14), [
        [-b, l, 16],
        [b, l, 16],
        [b, l - 27, 19],
        [0, l - 38, 22],
        [-b, l - 27, 19],
      ]);
      s.pipe(
        1,
        shade(c, 0.54),
        [
          [-b, l - 27, 23],
          [0, l - 38, 26],
          [b, l - 27, 23],
        ],
        2,
      );
      for (const t of sides) {
        s.pipe(
          1,
          shade(c, 0.66),
          [
            [t * (b - 7), l - 6, 18],
            [t * (b - 7), -l + 13, 18],
            [t * (b - 13), -l + 6, 18],
          ],
          1.7,
        );
        for (let k = 0; k < 6; k++)
          s.rod(
            1,
            shade(c, 1.38),
            [t * (b - 11), -l + 12 + k * 9, 18],
            [t * (b - 11), -l + 17 + k * 9, 18],
            1,
            1,
            0,
            6,
          );
      }
      button(0, l - 25, 25, 6);
    });
  }
  function strap(points, color, w = 32) {
    for (let j = 0; j < points.length - 1; j++) {
      const a = points[j],
        b = points[j + 1];
      const dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2];
      s.block(1, color, at(a, b, 0.5), [w, Math.hypot(dx, dy, dz) + 7, 10], 4, 0, [
        Math.atan2(dz, Math.hypot(dx, dy)),
        0,
        -Math.atan2(dx, dy),
        'ZXY',
      ]);
    }
    for (const t of sides)
      s.pipe(
        1,
        shade(color, 0.48),
        points.map(([x, y, z]) => [x + t * w * 0.42, y, z + 5]),
        2,
      );
  }
  function pack() {
    const col = i === 10 ? '576365' : '856044';
    s.block(1, edge, [0, 1202, -188], [330, 399, 176], 36);
    s.block(1, col, [0, 1210, -218], [316, 357, 156], 42);
    for (const t of sides) {
      s.block(1, col, [t * 161, 1120, -203], [68, 156, 106], 22);
      s.block(1, hide, [t * 161, 1183, -204], [77, 48, 117], 12);
      s.band(1, brass, 1163, 10, 8, 15, t * 194, -203, 1);
      strap(
        [
          [t * 139, 1041, 74],
          [t * 143, 1203, 90],
          [t * 151, 1355, 87],
          [t * 139, 1414, 38],
          [t * 140, 1410, -62],
          [t * 135, 1374, -145],
        ],
        col,
        41,
      );
      s.block(1, steel, [t * 147, 1315, 101], [45, 35, 12], 4, 1);
      s.block(1, edge, [t * 147, 1315, 108], [35, 21, 5]);
      s.block(1, col, [t * 147, 1315, 111], [29, 12, 5]);
    }
    flap(0, 1160, -309, 242, 156, col, PI);
    for (const t of sides)
      for (let k = 0; k < 12; k++) s.block(1, 'd4b580', [t * 113, 1102 + k * 16, -299], [2, 8, 3], 0);
    if (i === 7) {
      s.rod(1, '898751', [-217, 1416, -191], [217, 1416, -191], 67, 67, 0, 40);
      for (const t of sides) {
        s.rod(1, edge, [t * 100, 1416, -191], [t * 130, 1416, -191], 70, 70);
        const spiral = Array.from({ length: 83 }, (_, k) => [
          t * 218,
          1416 + sin(k * 0.31) * k * 0.78,
          -191 + cos(k * 0.31) * k * 0.78,
        ]);
        s.pipe(1, '545333', spiral, 2, 0, 7, 100);
      }
    }
  }

  if ([8, 15, 16, 18].includes(i)) for (const t of sides) flap(t * 98, 1199, 108, 105, 124, shirt, t * 0.29);
  if ([7, 9, 18].includes(i))
    for (const t of sides) flap(t * 124, i === 7 ? 970 : 931, 140, 103, i === 7 ? 83 : 135, shirt, 0.35 * t);
  if ([7, 8, 9, 10, 12, 14, 15].includes(i))
    for (const t of sides) {
      const x = t * (178 * wide + 74);
      s.oval(t < 0 ? 9 : 12, shade(trim, 0.59), [x, 1291, 6], [11, 45, 40], 0, [0, 0, t * 0.17]);
      s.oval(t < 0 ? 9 : 12, trim, [x + t * 4, 1291, 6], [11, 39, 34], 0, [0, 0, t * 0.17]);
      for (let k = -1; k <= 1; k++)
        s.block(t < 0 ? 9 : 12, linen, [x + t * 16, 1291 + 12 * k, 6], [4, 4, k ? 27 : 40], 1);
    }
  if ([7, 10, 15, 16].includes(i))
    for (const t of sides) flap(t * 170, 981, 91, 74, 97, i === 15 ? ink : hide, t * 0.75);
  if ([7, 10, 12].includes(i)) {
    for (const t of sides) {
      const line = [
        [t * 6, 1043, 125],
        [t * 6, 1182, 125],
        [t * 6, 1265, 134],
        [t * 52, 1356, 120],
        [t * 81, 1422, 82],
      ];
      s.pipe(1, ink, line, 3);
      s.pipe(
        1,
        i === 7 ? brass : trim,
        line.map(([x, y, z]) => [x + t * 6, y, z]),
        4,
      );
      for (let k = 0; k < 16; k++)
        s.rod(1, steel, [t * 3, 1054 + k * 12, 130], [t * 8, 1054 + k * 12, 130], 1.6, 1.6, 1, 6);
    }
    s.block(1, steel, [0, 1255, 139], [19, 33, 10], 3, 1);
    s.block(1, ink, [0, 1252, 145], [10, 14, 3], 2);
  }
  if (i === 7 || i === 12) {
    for (const t of sides) {
      const top = i === 7 ? '68bea8' : '24847f';
      const pts = [
        f(t * 16, 1138, 6),
        f(t * 119, 1140, 8),
        f(t * 156, 1293, 8),
        f(t * 110, 1357, 10),
        f(t * 23, 1267, 11),
      ];
      if (i === 7) {
        for (let k = 0; k < 8; k++) {
          const row = (y, l) => f(t * (17 + l * 16), y, 7);
          s.panel(1, top, [
            row(1147, k),
            row(1147, k + 1),
            row(1257 + (k + 1) * 9, k + 1),
            row(1257 + k * 9, k),
          ]);
        }
      } else {
        s.pipe(1, linen, [f(t * 16, 1155, 10), f(t * 89, 1175, 11), f(t * 155, 1203, 10)], 13);
        s.pipe(1, trim, [f(t * 145, 1199, 9), f(t * 148, 1302, 8), [t * 160, 1381, 74]], 23);
      }
    }
  }
  if ([9, 18].includes(i)) {
    const knit = i === 9 ? '9b835e' : '4d807e';
    for (let k = -5; k <= 5; k++) {
      const u = k / 6;
      const row = (y) => f(u * (50 + (y - 1000) * 0.07), y, 11 + 2 * cos(k * 3));
      s.pipe(
        1,
        k % 2 ? knit : shade(knit, 0.82),
        [row(i === 18 ? 981 : 853), row(965), row(1047), row(1162), row(1243), row(1342), [u * 70, 1407, 98]],
        9,
        0,
        9,
      );
    }
    for (const t of sides) {
      const lap = i === 9 ? trim : 'c7ab80';
      const points = [
        [t * 106, 1427, 66],
        [t * 135, 1346, 95],
        [t * 109, 1325, 114],
        [t * 140, 1289, 109],
        [t * 80, 1153, 132],
        [t * 72, 1040, 140],
        [t * 76, 914, 162],
        [t * 92, 831, 157],
      ];
      s.pipe(1, lap, points, 21, 0, 10);
      s.pipe(
        1,
        shade(lap, 0.57),
        points.map(([x, y, z]) => [x + t * 17, y, z + 12]),
        3,
      );
      for (let k = 0; k < 5; k++) button(t * 91, 895 + k * 80, k < 2 ? 169 : 145, 7);
    }
    if (i === 9) {
      s.band(1, knit, 1426, 90, 88, 72);
      for (let k = 0; k < 36; k++)
        s.rod(
          1,
          shade(knit, 0.72),
          [90 * sin((k * tau) / 36), 1395, 88 * cos((k * tau) / 36)],
          [86 * sin((k * tau) / 36), 1456, 86 * cos((k * tau) / 36)],
          2.7,
        );
    } else
      for (const t of sides)
        for (let k = 0; k < 3; k++) {
          const p = [t * (108 + k * 14), 1225, 100 - k * 9];
          s.pipe(1, shade(shirt, 0.76), [p, [p[0] + t * 7, 1265, p[2] + 8], [p[0], 1300, p[2] + 3]], 2);
        }
  }
  if (i === 15 || i === 9) {
    for (const t of sides) {
      s.block(1, trim, [t * 155, 1394, 20], [119, 21, 87], 7, 0, [0, 0, -t * 0.27]);
      for (let k = 0; k < 3; k++)
        s.block(1, brass, [t * (160 + k * 13), 1402 - k * 4, 21], [6, 22, 90], 2, 1, [0, 0, -t * 0.27]);
    }
    if (i === 15) {
      s.panel(1, trim, [
        [-21, 1412, 103],
        [21, 1412, 103],
        [10, 1380, 121],
        [23, 1299, 140],
        [0, 1264, 149],
        [-23, 1299, 140],
        [-10, 1380, 121],
      ]);
      s.block(1, brass, [96, 1294, 123], [77, 23, 11], 3, 1, [0, 0.34, 0]);
      for (let k = 0; k < 3; k++)
        s.block(
          1,
          [jade, 'cb5032', linen][k],
          [74 + k * 17, 1294, 137 - k * 6],
          [13, 14, 4],
          1,
          2,
          [0, 0.34, 0],
        );
    }
  }
  if ([11, 14, 16].includes(i)) {
    for (const t of sides) {
      const points = [
        [t * 125, 1001, 114],
        [t * 125, 1150, 94],
        [t * 124, 1346, 95],
        [t * 141, 1411, 60],
        [t * 140, 1407, -60],
        [t * 126, 1345, -97],
        [t * 96, 1199, -109],
        [t * 80, 1003, -122],
      ];
      strap(points, i === 16 ? edge : hide, i === 16 ? 27 : 34);
      s.block(1, brass, [t * 125, 1267, 111], [43, 34, 11], 4, 1);
      s.block(1, edge, [t * 125, 1267, 118], [32, 18, 5]);
    }
  }
  if ([11, 14, 17].includes(i)) {
    const cotton = i === 11 ? 'b15e41' : i === 14 ? '538f86' : 'eac18e';
    const dress = i === 17,
      end = dress ? 286 : 568;
    const drape = (p) => [
      1,
      p.x < 0 ? 3 : 6,
      (1 - MathUtils.smoothstep(p.y, 580, 935)) * (0.2 + 0.41 * Math.min(Math.abs(p.x) / 90, 1)),
    ];
    const fabric = (p, q) => {
      p.z += sin(q * 23 + 0.1) * 3 + (dress ? 23 : 1);
      p.z *= 1 + (dress ? 0.08 : 0.35) * sin(q) ** 2;
      p.y += 4 * cos(q * 6);
    };
    function skirt(y0, w, d, c) {
      const rows = Array.from({ length: 18 }, (_, k) => {
        const t = k / 17;
        return [y0 + t * (1021 - y0), w * (1 - t) + 207 * t, d * (1 - t) + (dress ? 163 : 157) * t, 0, 0];
      });
      // The full skirt bridges both legs while the front bib follows the nearer thigh.
      const weight = dress ? 1 : drape;
      s.loft(weight, c, rows, 0, 80, fabric);
      for (const [dy, clr] of [
        [9, shade(c, 0.64)],
        [28, shade(c, 1.2)],
        [44, shade(c, 0.71)],
      ]) {
        const w1 = w + ((207 - w) * dy) / (1021 - y0) + 3,
          d1 = d + (((dress ? 163 : 157) - d) * dy) / (1021 - y0) + 3;
        s.loft(
          weight,
          clr,
          [
            [y0 + dy, w1, d1],
            [y0 + dy + 5, w1, d1],
          ],
          0,
          80,
          fabric,
        );
      }
    }
    // Tag the skirt and woven borders separately from the rigid bib.
    const fabricPart = s.parts[0];
    fabricPart.drape = [fabricPart.POSITION.length / 3];
    if (dress) skirt(237, 254, 331, trouser);
    if (!dress) {
      skirt(end, 233, 221, cotton);
      fabricPart.drape.push(fabricPart.POSITION.length / 3);
      s.panel(1, cotton, [
        [-173, 1005, 105],
        [-145, 1268, 101],
        [0, 1276, 135],
        [145, 1268, 101],
        [173, 1005, 105],
        [0, 988, 147],
      ]);
      s.block(1, cotton, [0, 1146, 134], [201, 242, 31], 11);
      flap(0, 1168, 150, 147, 112, cotton);
      for (const t of sides) button(t * 122, 1241, 115, 10);
    } else {
      const panels = 30;
      for (let k = 0; k < panels; k++) {
        const q = tau * (k / panels - 0.5) * 0.36,
          u = tau * ((k + 1) / panels - 0.5) * 0.36;
        // Horizontal seams let the front panel follow the knee bend.
        const atFold = (angle, t) => [
          (265 - 47 * t) * sin(angle),
          351 + 664 * t,
          35 + (328 - 152 * t) * cos(angle),
        ];
        for (let r = 0; r < 12; r++) {
          const corners = [
            atFold(q, r / 12),
            atFold(q, (r + 1) / 12),
            atFold(u, (r + 1) / 12),
            atFold(u, r / 12),
          ];
          const geo = new T.BufferGeometry();
          geo.setAttribute('position', new T.Float32BufferAttribute(corners.flat(), 3));
          geo.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 1, 0], 2));
          geo.setIndex([0, 2, 1, 0, 3, 2]);
          geo.computeVertexNormals();
          s.add(geo, 1, shade(cotton, 1 + 0.07 * sin(k * 1.6)));
        }
      }
      for (let y of [385, 403, 459, 478])
        s.pipe(
          1,
          trim,
          Array.from({ length: 31 }, (_, k) => [
            265 * sin(0.072 * (k - 15)),
            y,
            46 + (328 - (y - 350) * 0.235) * cos(0.072 * (k - 15)),
          ]),
          3,
        );
      for (let k = -8; k <= 8; k++) {
        const q = 0.114 * k;
        const P = (u, y) => [261 * sin(u), y, 48 + (328 - (y - 350) * 0.235) * cos(u)];
        s.pipe(1, trim, [P(q - 0.054, 430), P(q, 450), P(q + 0.054, 430), P(q, 411), P(q - 0.054, 430)], 2.2);
      }
      fabricPart.drape.push(fabricPart.POSITION.length / 3);
    }
  }
  if ([12, 13].includes(i)) {
    const t = i === 12 ? 1 : -1;
    strap(
      [
        [-157 * t, 1388, 55],
        [-118 * t, 1306, 114],
        [-45 * t, 1196, 140],
        [52 * t, 1070, 144],
        [144 * t, 1000, 122],
        [193 * t, 939, 69],
      ],
      hide,
      47,
    );
    s.block(1, brass, [-72 * t, 1240, 144], [52, 37, 8], 3, 1, [0, 0, t * 0.6]);
    flap(t * 183, 886, 111, 146, 167, hide, t * 0.67);
    if (i === 13)
      for (const side of sides) {
        const p = [
          [side * 42, 1000, 139],
          [side * 132, 1015, 110],
          [side * 180, 1081, 55],
          [side * 194, 1306, 70],
          [side * 97, 1394, 101],
          [side * 47, 1224, 142],
        ];
        s.panel(1, '886040', p);
        s.pipe(1, edge, p, 3);
        for (let k = 0; k < 4; k++) button(side * 52, 1048 + k * 49, 144, 6);
      }
  }
  if ([13, 17].includes(i)) {
    const wool = i === 13 ? 'aa4928' : 'ad5735',
      b = i === 13 ? 1 : 1.5;
    for (let k = 0; k < 5; k++) {
      const pts = Array.from({ length: 43 }, (_, l) => {
        let q = (l * tau) / 42;
        return [
          sin(q) * (91 + 16 * k) * b,
          1438 - 18 * k - (34 + k * 13) * cos(q) + 13 * sin(2 * q),
          cos(q) * (100 + 16 * k),
        ];
      });
      s.pipe(1, shade(wool, k % 2 ? 0.81 : 1), pts, i === 17 ? 36 : 29, 0, 12, 64);
      s.pipe(
        1,
        k === 4 ? brass : shade(wool, 1.28),
        pts.map(([x, y, z]) => [x * 1.08, y - 18, z * 1.145]),
        3,
        0,
        6,
        64,
      );
    }
    const side = i === 13 ? -1 : 1;
    for (let k = -5; k <= 5; k++) {
      const end = i === 13 ? 1152 : 741;
      const p = [
        [side * 128 + k * 7, 1372, 94],
        [side * 130 + k * 8, 1297, 121],
        [side * 136 + k * 8, 1153, 134],
        [side * 141 + k * 8, end, 163],
      ];
      if (i === 13) p.splice(2, 1);
      s.pipe(1, Math.abs(k) === 4 ? brass : shade(wool, 1 + 0.12 * sin(k * 3)), p, 6);
      s.rod(1, trim, p.at(-1), [p.at(-1)[0] + sin(k) * 5, end - 39 - 5 * sin(k), 167], 3.4, 1.6);
    }
  }
  // Keep accessories at the end of each material so a seated driver can stow them.
  for (const part of s.parts) part.seatEnd = part.index.length;
  if ([7, 10].includes(i)) pack();
  produce(s, a);
  gear(s, a, rig);
}
