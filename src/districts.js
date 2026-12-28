import * as T from 'three';
import { SALT_PANS, getTerrainHeight } from './terrain.js';
import { ROAD_NETWORK } from './routes.js';

const stone = '#d4b488',
  chalk = '#fae5bc',
  ink = '#24454b',
  teal = '#17736f',
  clay = '#c35d36',
  timber = '#895536',
  gold = '#e49d2a';
const pt = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);
const land = (x, n) => getTerrainHeight(x - 500, 500 - n);
export function districtDetails(group, { box, beam, add, post }, sign, lighting) {
  function lamp(x, n, h) {
    post(ink, x, n, h + 1.64, 0.067, 3.44);
    post(ink, x, n, h + 0.27, 0.137, 0.66);
    add('lamp', chalk, pt(x, n, h + 3.48), [0.204, 0.53, 0.204]);
    post(teal, x, n, h + 3.81, 0.29, 0.11);
    const lamp = new T.PointLight('#ffd18c', 0, 11, 1.65);
    lamp.position.copy(pt(x, n, h + 3.49));
    group.add(lamp);
    lighting.registerNightLight(lamp, 10);
  }
  function notice(x, n, h, title, small, color = teal) {
    for (const s of [-1, 1]) post(timber, x + s * 1.14, n, h + 1.03, 0.07, 2.25);
    box(color, x, n, h + 1.82, 3.15, 0.132, 0.857);
    for (const s of [-1, 1])
      sign(x, n + s * 0.071, h + 1.82, s > 0 ? Math.PI : 0, 3.12, 0.84, title, small, color);
  }
  function bollard(x, n, h) {
    post(ink, x, n, h + 0.39, 0.104, 0.82);
    post(chalk, x, n, h + 0.68, 0.111, 0.119);
    post(gold, x, n, h + 0.81, 0.12, 0.058);
  }
  // The salterns progress in colour from intake water to crystallisers.
  for (const [j, [x, n, w, d, yaw]] of SALT_PANS.entries()) {
    const local = (a, b, h) =>
      pt(x, n, h).add(new T.Vector3(a, 0, -b).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw));
    const blocks = (a, b, h, u, v, t, c) => add('box', c, local(a, b, h), [u, t, v], yaw);
    for (const s of [-1, 1]) {
      blocks(s * (w * 0.5 + 0.24), 0, 1.78, 0.49, d + 0.94, 0.18, '#e6d7bb');
      blocks(0, s * (d * 0.5 + 0.24), 1.78, w, 0.49, 0.18, '#e6d7bb');
      for (let i = 0; i < 11; i++) {
        const off = (i / 10 - 0.5) * (w - 3);
        add(
          'rock',
          i % 2 ? '#ffeccf' : '#e8d6c3',
          local(off, s * (d * 0.5 + 0.35), 1.79),
          [0.65 + 0.53 * Math.cos(i), 0.21 + 0.09 * Math.sin(i), 0.32],
          yaw,
        );
      }
    }
    // Gated inlets, grated service footways and pump sheds.
    const s = j % 2 ? -1 : 1;
    blocks(s * (w * 0.5 - 2), 3, 1.96, 5.36, 1.23, 0.19, timber);
    for (const k of [-1, 1]) {
      for (const a of [0.18, 2.1, 4.2])
        blocks(s * (w * 0.5 - a), 3 + k * 0.55, 2.32, 0.091, 0.091, 1.27, ink);
      blocks(s * (w * 0.5 - 2), 3 + k * 0.55, 2.94, 4.7, 0.084, 0.083, gold);
    }
    blocks(s * (w * 0.5 - 4.6), 3, 2.19, 1.24, 1.55, 1.32, teal);
    blocks(s * (w * 0.5 - 4.6), 3, 2.94, 1.5, 1.73, 0.18, chalk);
    const p = local(s * (w * 0.5 - 4.6), 3, 3.31);
    post(clay, p.x + 500, 500 - p.z, p.y, 0.22, 0.65);
    for (let k = -4; k <= 4; k++) blocks(s * (w * 0.5 - 4.6) + k * 0.105, 2.21, 2.28, 0.05, 0.035, 0.52, ink);
  }
  box('#ae8963', 761, 651, 1.56, 4.62, 150, 0.21);
  for (let k = 0; k < 24; k++)
    for (const s of [-1, 1]) {
      box(chalk, 761 + s * 2.19, 582 + 6 * k, 1.67, 0.11, 4.8, 0.018);
      if (k % 4 === 0) bollard(761 + s * 2.56, 582 + 6 * k, 1.59);
    }
  for (const [x, n] of [
    [758, 682],
    [764.7, 629],
    [758, 593],
  ])
    lamp(x, n, 1.65);
  notice(765.4, 681.12, 1.62, 'SALINE', 'SALT WORKS   •   SERVICE ROAD', clay);
  for (const x of [712, 721, 730, 739]) {
    add('rock', '#f9e9d6', pt(x, 678, 1.46), [4.4, 2.38, 2.33], 0.01);
    add('rock', '#fff1d7', pt(x + 1, 678, 2.24), [2.5, 1.78, 1.62], -0.28);
  }
  // Talus fans on the cut side of each quarry bench. Respect the full
  // carriageway and the player's two surveyed entrances.
  const haul = ROAD_NETWORK[7].pts;
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 90; i++) {
      const a = (6.2831853 * (i + 0.38 * Math.sin(i * 17.6))) / 90;
      const r = 0.29 + row * 0.136 + 0.014 * Math.sin(i * 1.73);
      const x = 136 + 136 * r * Math.cos(a),
        n = 492 + 112 * r * Math.sin(a);
      if (
        Math.sin(i * 0.51 + row * 1.4) < -0.3 ||
        haul.some(([u, v]) => Math.hypot(u - x, v - n) < 9) ||
        Math.hypot(x - 120, n - 474) < 9 ||
        Math.hypot(x - 188, n - 512) < 9
      )
        continue;
      const scale = 1.43 + 0.7 * Math.cos(a * 13 + row);
      const base = land(x, n);
      const tint = ['#b0623a', '#cb7952', '#985030', '#b96642'][row];
      add(
        'rock',
        tint,
        pt(x, n, base - scale * 0.52),
        [2.4 * scale, scale * 1.48, 1.52 * scale],
        a + Math.PI / 2,
      );
      for (const s of [-1, 1]) {
        const u = x + s * scale * 1.87,
          v = n - scale * 0.8;
        add(
          'rock',
          s > 0 ? '#e69b65' : '#9f5336',
          pt(u, v, land(u, v) - scale * 0.1),
          [scale * 0.89, scale * 0.65, scale * 0.72],
          a,
        );
      }
    }
  // Ore sorting yard. A raised hopper feeds an inclined belt on steel trestles.
  const h = land(135, 506);
  for (const s of [-1, 1])
    for (const k of [-1, 1]) {
      const x = 135 + s * 2.13,
        n = 506 + k * 2;
      const base = land(x, n) - 0.5;
      box(ink, x, n, (base + h + 7) / 2, 0.27, 0.29, h + 7 - base);
      beam(clay, pt(x, n, h + 1), pt(x, 506 - k * 2, h + 5), 0.18);
    }
  for (let j = 0; j < 5; j++)
    box(j % 2 ? clay : '#ad4c2c', 135, 506, h + 5.25 + j * 0.52, 2.36 + j * 0.94, 1.9 + j * 0.81, 0.55);
  box('#554338', 135, 506, h + 7.68, 5.58, 4.6, 0.14);
  for (let j = 0; j < 30; j++)
    add(
      'rock',
      j % 2 ? '#774332' : '#9a6142',
      pt(135 + Math.sin(j) * 2, 506 + Math.cos(j * 2.34) * 1.63, h + 7.7),
      [0.64, 0.41, 0.52],
      j,
    );
  for (const s of [-1, 1]) {
    const n = 506 + s * 0.81;
    beam(gold, pt(136, n, h + 4.74), pt(149, n, h + 0.84), 0.17, 0.24);
    for (let j = 0; j < 5; j++) {
      const x = 137 + 2.7 * j,
        base = land(x, n) - 0.52,
        top = h + 4.47 - j * 0.81;
      box(ink, x, n, (base + top) / 2, 0.13, 0.16, top - base);
    }
  }
  beam('#463c36', pt(136, 506, h + 4.55), pt(149, 506, h + 0.65), 1.47, 0.2);
  for (let k = 0; k < 6; k++) {
    const x = 137 + 3 * k,
      n = 501.75,
      b = land(x, n);
    const footing = Math.min(b - 0.385, land(x - 1.39, n) - 0.16, land(x + 1.39, n) - 0.16);
    box('#c8a681', x, n, (footing + b + 0.705) / 2, 2.78, 0.59, b + 0.705 - footing);
    for (let i = -2; i <= 2; i++)
      box(i % 2 ? ink : gold, x + i * 0.52, n - 0.302, b + 0.44, 0.52, 0.039, 0.29);
  }
  notice(147.8, 501.23, land(147.8, 501.23), 'CAVA ROSSA', 'HAUL TRUCKS    •    15 km/h', clay);
  // Surface and fence the island turnaround off the existing truss alignment.
  box('#b1926f', 151, 102.5, 6.407, 8.8, 6.78, 0.249);
  for (let i = 0; i < 4; i++) box(chalk, 147.6 + i * 2.28, 101.23, 6.545, 0.095, 3.63, 0.017);
  for (let i = 0; i < 6; i++) bollard(146.78 + i * 1.61, 99.21, 6.54);
  notice(144, 104.3, land(144, 104.3), 'FARO', 'LIGHTHOUSE    •    PIER  →', teal);
  lamp(145.7, 102, land(145.7, 102));
  // Light both approaches and leave the full walking lane clear.
  for (const x of [540.8, 547.2]) {
    lamp(x, 575.31, 28.04);
    lamp(x, 586.84, 28.04);
  }
  for (const x of [306, 596]) for (const s of [-1, 1]) lamp(x + s * 8.72, 584.94, 33.04);
  // Controlled entrances to pedestrian streets. Keep gaps for people and
  // the plaza patrol upstairs. Leave loading bays outside the bollards.
  for (const n of [513.8, 550.3]) for (const u of [-4, -2, 2, 4]) bollard(544 + u, n, 28.06);
  for (const x of [448, 498])
    for (const s of [-1, 1]) {
      lamp(x + s * 4.82, 166.65, 2.2);
      for (const dx of [4.05, 6.1, 8.15]) bollard(x + s * dx, 177.73, 1.63);
    }
  for (const x of [541, 546, 551, 556, 561]) {
    box('#89796a', x, 479.4, 26.555, 4.94, 3.21, 3);
    box(chalk, x - 2.42, 479.4, 28.065, 0.09, 3.13, 0.024);
  }
  // Dry-stone walls follow the contour outside the lane on the olive terraces.
  for (const [a, b] of [
    [577, 823],
    [612, 850],
    [695, 885],
  ]) {
    for (let j = -7; j < 8; j++) {
      const x = a + j * 1.74,
        n = b + 0.33 * j,
        base = land(x, n);
      if (ROAD_NETWORK.some((r) => r.pts.some(([u, v]) => Math.hypot(x - u, n - v) < 6.5))) continue;
      for (let k = 0; k < 3; k++)
        box(
          (j + k) % 2 ? stone : '#b3956c',
          x + k * 0.06,
          n,
          base - 0.23 + 0.31 * k,
          1.744,
          0.59,
          0.33,
          0.187,
        );
      if (j % 3 === 0) post(timber, x, n, base + 0.52, 0.11, 1.75);
    }
  }
}
