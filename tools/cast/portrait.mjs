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
  brass,
  steel,
  linen,
  iron,
  jade,
} from './mesh.mjs';
import { Euler } from 'three';
export function portrait(s, a) {
  const { i, skin, hair, head, old } = a;
  const [cx, cy, cz, yaw, roll, red] = {
    3: [77, 1461, 9, -0.066, 0.104, 221],
    4: [-6, 1495, 0, 0.135, -0.11, 199],
    5: [-10, 1611, 1, 0.118, -0.055, 179],
    6: [-1, 1598, 1, 0.079, -0.038, 211],
  }[head];
  const rot = new Euler(0, yaw, roll, 'ZYX');
  const hat = [9, 11, 14, 15, 16, 18].includes(i);
  const h = 2,
    base = 1605;
  const hairCol = rgb(hair),
    skinCol = rgb(skin);
  fit(s, head, 2, h, (p, n, col) => {
    p.sub(V(cx, cy, cz)).applyEuler(rot);
    n.applyEuler(rot);
    const { x, y, z } = p,
      [r, g, b] = col;
    // Sculpt through all coincident layers, including the eye rims and lashes.
    const mound = (cx, cy, rx, ry) =>
      Math.exp(-(((Math.abs(x) - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)) * Math.min(1, Math.max(0, z / 54));
    const eye = mound(39, 0, 27, 19),
      nose = mound(0, -35, 22, 32),
      mouth = mound(0, -68, 55, 19),
      cheek = mound(53, -35, 35, 33);
    const age = old ? 1 : 0;
    p.x +=
      Math.sign(x) *
      ((i === 10 ? -3 : i === 11 ? 4 : i === 15 ? 1 : 0) * eye +
        (i === 13 ? 6 : i === 16 ? 4 : 0) * mouth +
        (age * 3 + (i === 11 ? 6 : 0)) * cheek);
    p.z +=
      nose * (i === 16 ? 8 : i === 8 ? 7 : i === 10 ? -5 : i === 15 ? 5 : 0) +
      cheek * (i === 11 ? 4 : age ? -3 : 1);
    p.y += eye * (y * 0.12 - age * 3) + mound(40, 26, 31, 13) * (i === 8 ? -6 : i === 13 ? 5 : 0);
    if ([8, 10, 15].includes(i)) p.y -= (y + 67) * mouth * 0.46;
    if ([11, 13, 16].includes(i)) p.y += Math.max(0, Math.abs(x) - 8) * 0.26 * mouth;
    if ([8, 10, 15].includes(i) && z < 40 && y < 20) {
      const crop = Math.min(1, (20 - y) / 85);
      p.x *= 1 - 0.15 * crop;
      p.z *= 1 - 0.27 * crop;
      p.y += crop * 19;
    }
    if (i === 10 && y > 38) {
      p.y += 0.078 * (y - 38);
      p.x += 12 * Math.sin(y * 0.013);
    }
    if (i === 13 && y > 38) p.x += 0.14 * (y - 38);
    if (i === 7 && y > 40) p.x += 0.083 * (y - 40);

    const strand =
      (r < 43 && g <= 17 && b <= 11 && (z < 60 || y > 46 || Math.abs(x) > 79)) ||
      (head === 4 && old && g > r && y > 28);
    const brow = y > 13 && y < 42 && z > 60 && r < 24;
    const dark = r > 60 && r < 251 && g < r * 0.61 && g > r * 0.353 && b < g * 0.7;
    const jaw = Math.max(0, Math.min(1, (-y - 20) / 84));
    const wide = a.jaw;
    p.x *= wide * (1 + jaw * (old ? 0.12 : i === 10 ? -0.06 : 0.01));
    p.y *= a.face;
    if (hat && p.y > 10) {
      const fade = Math.min(1, (p.y - 10) / 36);
      p.x *= 1 - 0.24 * fade;
      p.z *= 1 - 0.19 * fade;
    }
    if (hat && p.y > 47) p.y = 47 + Math.tanh((p.y - 47) / 64) * 53;
    if (hat && y > 48 && z > 55) p.z -= Math.min(19, (y - 48) * 0.48);
    if (old) {
      p.z += jaw * 5;
      p.y -= Math.max(0, -y - 15) * 0.03;
    }
    if (i === 10 || i === 8 || i === 15)
      p.y -= Math.max(0, 1 - Math.abs(y + 69) / 18) * Math.max(0, Math.abs(x) - 14) * 0.18;
    p.y += base;
    if (head === 5 && [10, 11, 15].includes(i) && y < -34 && z > 20 && r <= 23 && g >= 8 && b >= 6)
      return shade(skinCol, 0.91);
    if (strand || (brow && old))
      return shade(hairCol, (brow ? 0.58 : 1) * (0.59 + 0.046 * Math.min(15, r) + 0.1 * cos(x * 0.22 + z * 0.1)));
    if (i === 17 && y > 32 && ((r > 30 && r < 115) || g > r)) return shade(hairCol, 0.87);
    if (dark) return shade(skinCol, (r / red) * (1 - 0.085 * age * cheek));
    if (r > 15 && r < 45 && g > 7 && z > 80 && Math.abs(y) < 13 && i === 7) return rgb('28657a');
    return col;
  });
  if (i === 13 || i === 10) {
    for (const t of sides)
      for (let k = 0; k < (i === 10 ? 3 : 8); k++) {
        const q = k * 0.55;
        const root = [t * 65, 1710 - k * 10, -19 + k * 6],
          tip = [t * (119 + 9 * cos(q)), 1694 - k * 13, 14 + k * 4];
        const pts = [
          root,
          [t * 90, 1726 - k * 11, 2 + k * 5],
          [t * (108 + 7 * cos(q)), 1698 - k * 14, 11 + k * 4],
          tip,
        ];
        s.pipe(h, shade(hair, 1.06 + sin(k) * 0.32), pts, 12 - k * 0.62, 0, 9);
        s.rod(h, hair, tip, [t * (121 + 9 * cos(q)), tip[1] + 17, tip[2] + 8], 12 - k * 0.62, 0.4);
      }
  }
  if (i === 7) {
    // Copper ponytail, wind-swept tips and hair tie.
    s.oval(h, hair, [-60, 1691, -65], [62, 50, 53]);
    for (let k = 0; k < 12; k++) {
      const q = (tau * k) / 12,
        x = cos(q) * 30,
        z = sin(q) * 26;
      const pts = [
        [-64 + x, 1699, -62 + z],
        [-110 + x, 1721, -92 + z],
        [-149 + x, 1676, -107 + z],
        [-157 + x, 1602, -108 + z],
        [-171 + x, 1571 + 15 * cos(q), -82 + z],
      ];
      s.pipe(h, shade(hair, 0.72 + 0.035 * k), pts, 13, 0, 9);
      s.rod(h, hair, pts[4], [-186 + x, 1543 + 18 * cos(q), -60 + z], 12, 0.8);
    }
    s.ring(h, hide, [-90, 1715, -83], 41, 38, 8, 0, [0, 1.1, 0]);
  }
  if ([9, 15, 16, 18].includes(i)) {
    const beard = i === 15 ? '47382f' : i === 9 ? 'a89f93' : 'e0d4be';
    for (const t of sides) {
      if (i === 9 || i === 18) {
        s.oval(h, beard, [t * 54, 1531, 43], [34, 57, 33], 0, [0.11, t * 0.34, -t * 0.42]);
        s.oval(h, beard, [t * 27, 1500, 65], [44, 41, 27], 0, [0, t * 0.27, -t * 0.22]);
        for (let k = 0; k < 14; k++) {
          const w = k / 13,
            pt = [t * (7 + 87 * w), 1531 + 59 * w, 94 - 86 * w * w];
          const end = [t * (3 + 88 * w), 1468 + 91 * w * w, 64 - 50 * w * w];
          s.pipe(
            h,
            shade(beard, 0.78 + 0.22 * cos(k * 2.2)),
            [pt, [t * (6 + 84 * w), 1503 + 65 * w, 92 - 78 * w * w], end],
            10,
            0,
            9,
          );
          s.rod(h, beard, end, [end[0] * 0.89, end[1] - 13, end[2] - 10], 9, 0.45);
        }
      }
      for (let k = 0; k < 5; k++) {
        const p = [
          [t * 2, 1555 - k * 2, 109],
          [t * 20, 1559 - k * 3, 108],
          [t * 42, 1551 - k * 3, 97],
          [t * 53, 1544 - k * 2, 87],
        ];
        s.pipe(h, shade(beard, 0.9 + 0.09 * k), p, 5.5);
        s.rod(h, beard, p[3], [t * 65, i === 16 ? 1552 : 1536, 76], 5, 0.5);
      }
      if (old)
        for (let k = 0; k < 3; k++)
          s.pipe(
            h,
            shade(skin, 0.58),
            [
              [t * 56, 1601 - k * 4, 79],
              [t * 65, 1599 - k * 5, 70],
              [t * 72, 1600 - k * 6, 61],
            ],
            0.78,
            0,
            5,
          );
    }
  }
  if (i === 9) {
    s.loft(
      h,
      '35404a',
      [
        [1652, 109, 113],
        [1681, 118, 121],
        [1715, 113, 117],
        [1754, 88, 91],
        [1771, 46, 51],
        [1776, 6, 8],
      ],
      0,
      48,
    );
    for (let k = 0; k < 42; k++) {
      const P = (r, y) => [sin((k * tau) / 42) * r, y, cos((k * tau) / 42) * (r + 4)];
      s.pipe(h, '49505a', [P(115, 1690), P(113, 1715), P(88, 1754), P(46, 1771), P(5, 1776)], 2.3);
    }
    s.band(h, '2f3a45', 1669, 121, 126, 50);
    for (let k = 0; k < 64; k++)
      s.rod(
        h,
        '47515a',
        [120 * sin((k * tau) / 64), 1648, 125 * cos((k * tau) / 64)],
        [122 * sin((k * tau) / 64), 1690, 126 * cos((k * tau) / 64)],
        1.7,
      );
  }
  if (i === 8 || i === 17) {
    const mech = i === 8,
      y = mech ? 1690 : 1604,
      w = mech ? 47 : 34;
    for (const t of sides) {
      const x = t * (mech ? 54 : 39),
        z = mech ? 109 : 105;
      s.group([x, y, z], [mech ? -0.26 : 0, t * 0.21, 0], () => {
        s.ring(h, mech ? edgeColor : iron, [0, 0, 0], w, w * 0.79, mech ? 10 : 2.6, 1);
        s.ring(h, mech ? brass : hide, [0, 0, 3], w - 2, w * 0.79 - 2, mech ? 4 : 1.4, 1);
        if (mech) {
          s.oval(h, '719da1', [0, 0, 2], [w - 4, w * 0.79 - 4, 9], 2);
          s.pipe(
            h,
            linen,
            [
              [-26, 5, 10],
              [-14, 18, 11],
              [1, 21, 10],
            ],
            2,
          );
        }
      });
      s.pipe(
        h,
        mech ? hide : iron,
        [
          [x + t * w, y, 93],
          [t * 108, y, 53],
          [t * 111, mech ? 1654 : 1600, -21],
        ],
        mech ? 12 : 2.4,
        1,
      );
    }
    s.pipe(
      h,
      mech ? hide : iron,
      [
        [-10, y + 1, 115],
        [0, y + 7, 119],
        [10, y + 1, 115],
      ],
      mech ? 8 : 2.3,
      1,
    );
    if (!mech) {
      s.rod(h, hide, [-23, 1752, -96], [132, 1701, -102], 2, 4);
      s.oval(h, brass, [133, 1701, -102], [7, 7, 7], 1);
    }
  }
  if (i === 10) {
    for (const y of [1581, 1631])
      s.pipe(
        h,
        '426667',
        [
          [-100, y, 45],
          [-80, y, 98],
          [0, y, 119],
          [80, y, 98],
          [100, y, 45],
        ],
        3.3,
        1,
      );
    for (const t of sides) {
      s.pipe(
        h,
        steel,
        [
          [t * 102, 1606, -14],
          [t * 102, 1607, 58],
          [t * 87, 1607, 90],
        ],
        6,
        1,
      );
      s.pipe(
        h,
        'a6eeea',
        [
          [t * 72, 1625, 105],
          [t * 64, 1614, 109],
          [t * 59, 1608, 111],
        ],
        2.6,
        2,
      );
    }
    s.pipe(
      h,
      steel,
      [
        [-21, 1580, 116],
        [0, 1590, 125],
        [21, 1580, 116],
      ],
      3.4,
      1,
    );
  }
  if (i === 15 || i === 16) {
    const uniform = i === 15,
      col = uniform ? '275356' : '846040';
    s.band(h, uniform ? iron : hide, 1653, 112, 115, 37);
    s.oval(h, uniform ? ink : col, [0, 1639, 105], [104, 9, 65], 1, [0.1, 0, 0]);
    s.loft(
      h,
      col,
      [
        [1656, 112, 114],
        [1684, 136, 138],
        [1703, 132, 135],
        [1734, 84, 92],
        [1744, 9, 9],
      ],
      0,
      48,
      (p, q) => (p.y += cos(q) * (uniform ? 17 : -18)),
    );
    s.band(h, uniform ? brass : edgeColor, 1648, 114, 117, 9, 0, 0, 1);
    if (uniform) {
      s.oval(h, brass, [0, 1690, 142], [31, 31, 7], 1);
      s.oval(h, jade, [0, 1690, 148], [24, 24, 5], 2);
      s.pipe(
        h,
        brass,
        [
          [-18, 1696, 154],
          [0, 1692, 154],
          [18, 1696, 154],
        ],
        3,
        1,
      );
      s.rod(h, brass, [0, 1673, 154], [0, 1706, 154], 3, 3, 1);
    } else {
      for (let k = 0; k < 8; k++) {
        const P = (r, y) => [r * sin((k * PI) / 4), y, cos((k * PI) / 4) * r];
        s.pipe(
          h,
          hide,
          [P(5, 1744), P(84, 1735 - 18 * cos((k * PI) / 4)), P(133, 1702 - 18 * cos((k * PI) / 4))],
          1.6,
        );
      }
      s.oval(h, hide, [0, 1745, 0], [10, 6, 10]);
    }
  }
  if ([11, 14, 18].includes(i)) {
    s.group([0, i === 18 ? 33 : 13, 0], [0, 0, 0], () => {
      const w = i === 14 ? 246 : i === 11 ? 197 : 177,
        col = i === 18 ? 'b79870' : 'd7a457',
        accent = i === 14 ? '367d78' : hide;
      s.loft(
        h,
        col,
        [
          [1650, 115, 118],
          [1694, 107, 108],
          [1743, 91, 91],
          [1751, 75, 76],
          [1751, 6, 6],
        ],
        0,
        48,
      );
      s.loft(
        h,
        col,
        [
          [1644, w - 4, w - 6],
          [1648, w, w - 3],
          [1654, w - 4, w - 5],
          [1655, 111, 116],
        ],
        0,
        64,
        (p, q, k) => (p.y += (k === 3 ? 0 : 1) * ((i === 18 ? -43 : -19) + sin(q * 3) * 6 + cos(q) * 7)),
      );
      s.band(h, accent, 1675, 116, 119, 32);
      for (let k = 0; k < 9; k++) {
        let r = 118 + ((w - 118) * k) / 9;
        const pts = Array.from({ length: 65 }, (_, j) => {
          let q = (tau * j) / 64;
          return [
            r * sin(q),
            1656 + ((r - 111) / (w - 111)) * ((i === 18 ? -43 : -19) + sin(q * 3) * 6 + cos(q) * 7),
            r * cos(q),
          ];
        });
        s.pipe(h, shade(col, 0.69), pts, 1.1, 0, 5, 64);
      }
      if (i === 14) s.block(h, brass, [-85, 1674, 84], [30, 28, 9], 3, 1, [0, -0.72, 0]);
    });
  }
}
const edgeColor = '493628';
