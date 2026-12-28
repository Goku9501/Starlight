import * as T from 'three';
import { getTerrainHeight } from './terrain.js';

// All coordinates are metres east, north, elevation. The structures use
// the same instanced construction kit as the permanent architecture.
const chalk = '#f5dbac',
  brick = '#b94f32',
  bronze = '#7a4632',
  dark = '#294045',
  sea = '#116764';
const point = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);
const ground = (x, n) => getTerrainHeight(x - 500, 500 - n);
const dye = [brick, '#efa838', sea, '#ffe6af', '#418b98'];

export function streetscape(group, { box, beam, add, post }, lighting) {
  const cloth = [],
    colors = [];
  function face(color, ...vertices) {
    const c = new T.Color(color);
    for (const v of vertices) {
      cloth.push(...v.toArray());
      colors.push(c.r, c.g, c.b);
    }
  }
  function bunting(x, n, y, width, sag, count) {
    const edge = (t) => point(x + width * (t - 0.5), n, y - 4 * sag * t * (1 - t));
    for (let k = 0; k < count; k++) {
      const a = edge(k / count),
        b = edge((k + 1) / count);
      beam(bronze, a, b, 0.029);
      const tip = edge((k + 0.5) / count);
      tip.y -= (width / count) * 0.86;
      tip.z += 0.15 * Math.sin(k * 3 + n);
      face(dye[(k + Math.floor(n)) % 5], a.clone().lerp(b, 0.1), a.clone().lerp(b, 0.9), tip);
    }
  }
  function planter(x, n, y, w = 2.4) {
    box('#b56642', x, n, y + 0.21, w, 0.78, 0.48);
    box(chalk, x, n, y + 0.46, w + 0.1, 0.88, 0.12);
    box('#503824', x, n, y + 0.53, w - 0.1, 0.65, 0.045);
    const count = Math.floor(w * 2.6);
    for (let i = 0; i < count; i++) {
      const u = x + w * ((i + 0.5) / count - 0.5),
        h = y + 0.67 + 0.08 * Math.cos(4 * i + x);
      add('rock', i % 2 ? '#426943' : '#64813a', point(u, n, h), [0.36, 0.3, 0.33], i);
      for (const s of [-1, 1])
        add(
          'rock',
          i % 3 ? '#cc355a' : '#ffc45d',
          point(u + s * 0.09, n + s * 0.22, h + 0.18),
          [0.121, 0.14, 0.13],
          u,
        );
    }
  }
  // Change in pavement and repeated iron lamps mark the climb from the waterfront.
  const levels = [
    [191, 1.91],
    [200, 2.09],
    [220, 4.69],
    [244, 7.69],
  ];
  for (const side of [-1, 1]) {
    for (let j = 1; j < levels.length; j++) {
      const [n0, y0] = levels[j - 1],
        [n1, y1] = levels[j];
      const count = Math.ceil((n1 - n0) / 1.45);
      const edge = (i, x, h) =>
        point(472 + side * x, n0 + ((n1 - n0) * i) / count, y0 + ((y1 - y0) * i) / count + h);
      for (let k = 0; k < count; k++) {
        beam(k % 3 === 0 ? '#d5b897' : '#e1c8a6', edge(k, 4.17, -0.122), edge(k + 1, 4.17, -0.122), 1.78, 0.245);
        beam(chalk, edge(k, 3.34, -0.072), edge(k + 1, 3.34, -0.072), 0.19, 0.18);
      }
    }
    for (const [n, h] of [
      [192, 1.95],
      [211, 3.53],
      [231, 6.07],
    ]) {
      const x = 472 + side * 4.62;
      post(dark, x, n, h + 1.81, 0.08, 3.66);
      post(dark, x, n, h + 0.3, 0.16, 0.64);
      post(bronze, x, n, h + 3.45, 0.14, 0.13);
      const bulb = point(x, n, h + 3.82);
      add('lamp', '#ffca70', bulb, [0.212, 0.56, 0.212]);
      const lamp = new T.PointLight('#ffba70', 0, 13, 1.65);
      lamp.position.copy(bulb);
      group.add(lamp);
      lighting.registerNightLight(lamp, 14);
      post(dark, x, n, h + 4.15, 0.29, 0.12);
      post(dark, x, n, h + 4.26, 0.09, 0.23);
      for (const t of [-1, 1]) box(dark, x + t * 0.18, n, h + 3.8, 0.035, 0.16, 0.6);
    }
    for (const [k, n] of [196, 216, 236].entries()) {
      const top = [2.67, 5.07, 7.67][k],
        base = [2.01, 4.17, 6.69][k];
      for (let i = 0; i < 6; i++) {
        const h = base + ((top - base) * (i + 1)) / 6;
        box(i % 2 ? '#e6ceac' : '#d1ae8c', 472 + side * (5.21 + i * 0.35), n, h - 0.66, 0.356, 3.24, 1.32);
      }
      for (const dx of [10.3, 22.4, 34.5, 55.8, 69.5, 82])
        planter(472 + side * dx, n - 1.85, top, dx > 40 ? 3.15 : 2.55);
    }
  }
  bunting(472, 192, 5.43, 9.24, 0.55, 16);
  bunting(472, 211, 7.01, 9.24, 0.64, 17);
  bunting(472, 231, 9.55, 9.24, 0.68, 15);
  // Pergolas flank the stair alleys. Leave a full-height opening at each end.
  for (const x of [424, 520]) {
    for (const [n, h] of [
      [203, 2.6],
      [223, 5],
      [243, 7.6],
    ]) {
      for (const s of [-1, 1]) {
        const u = x + s * 2.24;
        for (const t of [-1, 1]) {
          post(bronze, u, n + 2.54 * t, h + 1.7, 0.114, 3.52);
          post(chalk, u, n + 2.54 * t, h + 0.36, 0.24, 0.78);
        }
        box(bronze, u, n, h + 3.45, 0.2, 5.84, 0.21);
        planter(u + s * 0.57, n - 1.5, h);
      }
      for (let j = -4; j <= 4; j++) {
        box(bronze, x, n + 0.64 * j, h + 3.61, 5.6, 0.115, 0.17);
        if (j % 3 !== 0)
          add(
            'rock',
            '#618334',
            point(x + Math.sin(n + j) * 1.85, n + j * 0.64, h + 3.72),
            [1.23, 0.39, 0.73],
            0.3 * j,
          );
      }
    }
  }

  // Stone abutments below the exposed downhill side of the civic stair.
  for (const s of [-1, 1]) {
    const x = 531 + s * 1.91;
    for (const [n, h] of [
      [463, 22.32],
      [469.75, 24.62],
    ]) {
      for (let j = 0; j < 7; j++) {
        const y = h + (j + 1) * 0.325;
        box('#bc9872', x, n + j * 0.72 + 0.36, y - 1.66, 0.32, 0.718, 3.3);
      }
    }
    box('#c29972', x, 468.895, 23.18, 0.32, 1.714, 2.87);
    box('#c29972', x, 477.8, 25.47, 0.32, 6.05, 2.83);
    for (const n of [462, 468, 475]) {
      const tx = 531 + s * 3.15;
      if (s > 0 && n > 465) continue;
      planter(tx, n, ground(tx, n), 1.6);
    }
  }
  // The market's four radial stalls share two airy, scalloped shade roofs.
  for (const s of [-1, 1]) {
    const n = 348 + s * 8.22;
    for (const x of [536.2, 551.8])
      for (const t of [-1, 1]) {
        post(bronze, x, n + t * 2.04, 11.8, 0.079, 4.65);
        post(chalk, x, n + t * 2.04, 14.09, 0.105, 0.2);
      }
    for (let j = 0; j < 24; j++) {
      const p = (u, v) =>
        point(536.2 + 15.6 * u, n + 2.04 * v, 14.04 - 0.67 * Math.sin(Math.PI * u) + 0.45 * (1 - Math.abs(v)));
      for (const v of [-1, 0]) {
        const a = p(j / 24, v),
          b = p((j + 1) / 24, v),
          c = p((j + 1) / 24, v + 1),
          d = p(j / 24, v + 1);
        face(j % 2 ? chalk : s === 1 ? sea : brick, a, b, c, a, c, d);
      }
    }
    bunting(544, n - 2.04, 14.04, 15.6, 0.78, 27);
    for (const x of [536.2, 551.8]) beam(bronze, point(x, n - 2.08, 14.04), point(x, n + 2.08, 14.04), 0.12);
  }
  // Link the botanical path to the east landing.
  beam('#d1b18b', point(598, 341.9, 9.48), point(598, 346, 9.51), 2.6, 0.21);

  // Fountain landmark with a carved base, copper bowls and falling water.
  for (const [y, r, d, col] of [
    [28.55, 2.35, 0.48, bronze],
    [28.87, 1.86, 0.21, chalk],
    [29.74, 2.08, 0.23, sea],
    [29.91, 2.21, 0.15, bronze],
    [30, 2.11, 0.08, '#40b6ac'],
    [30.82, 0.48, 1.63, chalk],
    [31.6, 1.21, 0.23, bronze],
    [31.79, 1.31, 0.17, sea],
    [31.88, 1.18, 0.055, '#5dccbc'],
    [32.13, 0.24, 0.48, bronze],
  ])
    post(col, 544, 532, y, r, d);
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    const arc = (r, h) => point(544 + r * Math.cos(a), 532 + r * Math.sin(a), h);
    for (const [r, y, d] of [
      [1.25, 31.9, 1.93],
      [2.18, 30.04, 1.87],
    ]) {
      const jet = (t) => arc(r + t * 0.73, y + 0.45 * t - (d + 0.45) * t * t);
      for (let k = 0; k < 6; k++) beam(j % 2 ? '#96e5d5' : '#64c7c5', jet(k / 6), jet((k + 1) / 6), 0.06);
    }
  }
  for (const s of [-1, 1]) {
    for (const dx of [7.8, 13.8]) {
      planter(544 + s * dx, 513.1, 28, 4.2);
      planter(544 + s * dx, 550.9, 28, 4.2);
    }
    for (const n of [506, 558]) {
      const x = 544 + s * 13;
      box('#ab8b65', x, n, 28.015, 11, 6, 0.09);
      for (const u of [-1, 1]) box(chalk, x, n + u * 2.9, 28.09, 11, 0.22, 0.18);
      planter(x, n, 28.06, 5.6);
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(cloth, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const fabric = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.94 }),
  );
  fabric.name = 'Market canvas and festival flags';
  fabric.castShadow = fabric.receiveShadow = true;
  group.add(fabric);

  // Painted signs face the approach. The post and backing carry collision.
  for (const [x, n, h, text, color, angle = 0] of [
    [465.9, 191.6, 1.69, '←  Quarry', brick],
    [478.1, 191.6, 1.69, '↑  Oasis Market', sea],
    [465.9, 191.6, 1.69, '←  Lighthouse', sea],
    [478.1, 191.6, 1.69, '↑  Old Town', bronze],
    [500, 344, 9.5, 'Oasis Market  →', sea],
    [489, 345, ground(489, 345), '↑  Downtown', bronze],
    [505, 475, ground(505, 475), 'Plaza  →', sea],
    [537, 577, 28, 'Station  →', bronze],
    [499, 537, 28, '←  Observatory', sea],
    [321.5, 201, ground(321.5, 201), '↑  Quarry', brick],
    [311, 200.5, ground(311, 200.5), 'Lighthouse  →', sea, Math.PI],
    [326, 199, ground(326, 199), '←  Harbor', sea, Math.PI],
    [707, 220, ground(707, 220), 'Coffee  →', sea, -1.7],
    [377, 459, ground(377, 459), '↑  Quarry', brick, 1.57],
  ]) {
    const extra = text.includes('Old Town') || text.includes('Lighthouse');
    if (!extra) post(dark, x - Math.sin(angle) * 0.126, n + Math.cos(angle) * 0.126, h + 1.39, 0.082, 2.94);
    const y = h + (extra ? 1.88 : 2.55);
    box(bronze, x, n, y, 3.08, 0.14, 0.66, angle);
    // The node geometry audit runs without a canvas text renderer.
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    if (!ctx.fillText) continue;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 768, 160);
    ctx.strokeStyle = '#ffe5b5';
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, 750, 142);
    ctx.fillStyle = '#fff3d2';
    ctx.font = 'bold 79px system-ui';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, 384, 75, 700);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const panel = new T.Mesh(new T.PlaneGeometry(3.02, 0.627), new T.MeshBasicMaterial({ map }));
    panel.position.copy(point(x + Math.sin(angle) * 0.081, n - 0.081 * Math.cos(angle), y));
    panel.rotation.y = angle;
    group.add(panel);
    (group.userData.signs ??= []).push(panel);
  }
}
