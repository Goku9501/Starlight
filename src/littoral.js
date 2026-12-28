import * as T from 'three';

// The passenger launch connects the high, dry ends of the pier ramps.
// The working boats and the lower landing remain available for manual sailing.
export const landings = [
  { x: 448, n: 169.5, h: 2.215, name: 'West Pier', yaw: 0, postX: 446.48, postN: 168.7 },
  { x: 173.8, n: 87, h: 2.215, name: 'Lighthouse Isle', yaw: -Math.PI / 2, postX: 173.7, postN: 88.12 },
];
export function ferryStop(p) {
  if (!p.grounded) return -1;
  return landings.findIndex((q) => Math.hypot(p.mx - q.x, p.my - q.n) < 3.65 && Math.abs(p.y - q.h) < 0.64);
}

const at = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);
const sea = '#126975',
  ochre = '#ecad44',
  porcelain = '#f7e6c6',
  wood = '#93492f',
  ink = '#153e44';
export function publicSpaces({ post, box, beam, add, sign, triangle }) {
  const stone = (c, x, n, h, w, y, d) => add('stone', c, at(x, n, h), [w, y, d], 0);
  function urn(x, n, h, scale) {
    const s = scale;
    post(wood, x, n, h + 0.22 * s, 0.24 * s, 0.44 * s);
    post('#db8055', x, n, h + 0.435 * s, 0.285 * s, 0.091 * s);
    post('#633d2b', x, n, h + 0.48 * s, 0.233 * s, 0.026 * s);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4,
        u = x + s * 0.19 * Math.sin(a),
        v = n + s * 0.19 * Math.cos(a);
      stone(
        j % 2 ? '#46684b' : '#69925b',
        u,
        v,
        h + 0.57 * s,
        0.13 * s,
        (0.17 + 0.07 * Math.cos(4 * a)) * s,
        0.132 * s,
      );
      stone(
        j % 3 ? '#bd3b53' : '#fabb7f',
        u,
        v,
        h + (0.76 + 0.07 * Math.cos(4 * a)) * s,
        0.069 * s,
        0.076 * s,
        0.064 * s,
      );
    }
  }

  for (const [i, l] of landings.entries()) {
    const { postX: x, postN: n, h } = l;
    post(ink, x, n, h + 1.35, 0.064, 2.7);
    post(ochre, x, n, h + 2.74, 0.098, 0.105);
    box(sea, x, n, h + 2.14, 1.65, 0.112, 0.79);
    box(ochre, x, n, h + 1.68, 1.68, 0.13, 0.081);
    for (const side of [-1, 1])
      sign(
        x,
        n + side * 0.061,
        h + 2.14,
        side > 0 ? Math.PI : 0,
        1.62,
        0.77,
        i ? 'WEST PIER' : 'ISLE FERRY',
        'PASSENGERS   •   T',
        sea,
      );
  }
  // The landing has a clear central approach for the lighthouse keeper.
  // Low stone terraces retain the earth beside each flight.
  for (const side of [-1, 1]) {
    for (let k = 0; k < 11; k++) {
      const x = 158.285 + k * 1.14,
        top = 6.68 - k * 0.4;
      const n = 87 + side * 1.52;
      box(k % 2 ? '#c9a578' : '#d4b185', x, n, top - 1.78, 1.142, 0.53, 3.56);
      box(porcelain, x, n, top + 0.046, 1.146, 0.59, 0.092);
      if (k % 3 === 1) urn(x, n, top + 0.09, 0.78);
      for (let j = 0; j < 3; j++) {
        const y = top - 0.66 - 0.27 * j;
        stone(
          j % 2 ? '#648052' : '#789445',
          x + 0.25 * Math.sin(k + j),
          n + side * (0.5 + j * 0.28),
          y,
          0.62,
          0.59,
          0.56,
        );
      }
    }
    const n = 87 + side * 1.85;
    box('#9b5945', 171.1, n, 2.49, 1.92, 0.74, 0.57);
    box(porcelain, 171.1, n, 2.8, 2, 0.83, 0.095);
    for (let j = 0; j < 5; j++) {
      const x = 170.4 + j * 0.35;
      stone(j % 2 ? '#285c45' : '#648352', x, n, 2.97, 0.32, 0.29, 0.31);
      stone(j % 2 ? '#ff914d' : '#c42c54', x, n, 3.19, 0.118, 0.116, 0.116);
    }
    post(ink, 170.38, n, 3.64, 0.049, 2.8);
    post(ochre, 170.38, n, 4.96, 0.152, 0.38);
    post(ink, 170.38, n, 5.16, 0.198, 0.06);
  }
  for (let k = 0; k < 22; k++) {
    const x = 158 + k * 0.57;
    box(k % 4 ? porcelain : sea, x + 0.246, 87, 6.559 - 0.2 * k, 0.07, 2.18, 0.019);
  }
  for (let k = 0; k < 23; k++) {
    box(k % 3 === 0 ? '#b58760' : '#c7976a', 170.25 + k * 0.24, 87, 2.219, 0.236, 2.27, 0.029);
  }
  // Narrow canopies in the trading court. Keep the central north/south
  // aisle, grocer's stall, and both canal bridges unobstructed.
  for (const [x, n, c, title, sub] of [
    [535.6, 343.25, '#b55331', 'SPEZIE', 'SAFFRON    •    THYME'],
    [552.4, 352.75, '#25665b', 'ORTO', 'OLIVES    •    CITRUS'],
  ]) {
    const h = 9.61;
    box(wood, x, n, h + 0.54, 3.17, 1.02, 1.08);
    for (let j = -6; j <= 6; j++)
      box(j % 2 ? '#ca8254' : '#d79863', x + j * 0.236, n, h + 0.54, 0.216, 1.047, 0.89);
    for (const side of [-1, 1]) {
      for (const dy of [-0.48, 0.48]) post(ink, x + side * 1.48, n + dy, h + 1.34, 0.061, 2.68);
      box(ink, x, n + side * 1.345, h + 2.19, 3.28, 0.082, 0.44);
      sign(x, n + side * 1.394, h + 2.19, side > 0 ? Math.PI : 0, 3.26, 0.43, title, sub, c);
      urn(x + side * 1.97, n, h, 0.84);
      for (let k = -4; k <= 4; k++) {
        beam(
          k % 2 ? porcelain : c,
          at(x + k * 0.41, n, h + 2.85),
          at(x + k * 0.41, n + side * 1.32, h + 2.32),
          0.41,
          0.045,
        );
        box(k % 2 ? porcelain : c, x + k * 0.41, n + side * 1.32, h + 2.245, 0.41, 0.05, 0.163);
      }
    }
    box('#eac195', x, n, h + 1.08, 3.4, 1.23, 0.083);
    for (let j = -2; j <= 2; j++) {
      const u = x + 0.62 * j;
      const tint = ['#c73d34', '#74a041', '#ffa62d', '#8e4772', '#e9c240'][j + 2];
      for (const side of [-1, 1]) {
        box(wood, u + side * 0.28, n, h + 1.21, 0.034, 0.92, 0.19);
        box('#b27743', u, n + side * 0.44, h + 1.22, 0.57, 0.04, 0.17);
      }
      for (let k = 0; k < 15; k++) {
        const a = k * 2.4,
          r = 0.22 * Math.sqrt(k / 15);
        stone(
          tint,
          u + r * Math.sin(a),
          n + 1.55 * r * Math.cos(a),
          h + 1.38 - r * 0.75,
          0.087,
          0.091,
          0.085,
        );
      }
    }
  }
  // Turquoise and ochre ceramic inlay on the fountain curb.
  for (let i = 0; i < 96; i++) {
    const a = (i * Math.PI) / 48;
    const x = 544 + 8.82 * Math.cos(a),
      n = 532 + 8.82 * Math.sin(a);
    box(i % 4 === 0 ? ochre : i % 2 ? sea : porcelain, x, n, 28.549, 0.41, 0.56, 0.016, a);
    if (i % 2 === 0) box(ink, x, n, 28.562, 0.205, 0.205, 0.013, a + Math.PI / 4);
  }
  for (const sx of [-1, 1])
    for (const sn of [-1, 1]) {
      const x = 544 + sx * 8.75,
        n = 532 + sn * 8.5;
      urn(x, n, 28.09, 1.43);
      post('#c3734f', x, n, 28.39, 0.61, 0.58);
      post('#efd193', x, n, 28.71, 0.655, 0.12);
      post(wood, x, n, 29.54, 0.108, 1.9);
      for (let j = 0; j < 8; j++) {
        const a = j * 2.4,
          u = x + 0.66 * Math.sin(a),
          v = n + 0.66 * Math.cos(a);
        const h = 30.46 + 0.28 * Math.sin(j * 3.7);
        beam(wood, at(x, n, 29.45), at(u, v, h), 0.09);
        stone(['#39704f', '#487f4d', '#6f9652'][j % 3], u, v, h, 0.73, 0.76, 0.72);
        for (let k = 0; k < 3; k++) {
          const b = a + k * 0.89 - 0.89;
          stone(
            '#f6a033',
            u + 0.65 * Math.sin(b),
            v + 0.65 * Math.cos(b),
            h - 0.28 + 0.133 * k,
            0.108,
            0.11,
            0.11,
          );
        }
      }
    }
  // Braided shade above the long, exposed terrace lanes.
  for (const [n, base] of [
    [196, 2.67],
    [216, 5.07],
    [236, 7.67],
  ]) {
    for (const x of [452, 492]) {
      const high = base + 3.68;
      for (const offset of [-4.7, 4.7]) {
        post(ink, x + offset, n - 2.26, base + 1.86, 0.056, 3.72);
        post(ochre, x + offset, n - 2.26, high, 0.08, 0.14);
        beam(wood, at(x + offset, n - 2.26, high), at(x + offset, n + 2.46, high + 0.2), 0.086);
      }
      for (let j = -4; j <= 4; j++) {
        const u = x + j * 1.02;
        for (const s of [-1, 1]) {
          const a = at(u - 0.484, n + s * 2.34, high + 0.1 * s),
            b = at(u + 0.484, n + s * 2.34, high + 0.1 * s);
          const d = at(u - 0.484, n, high - 0.39),
            e = at(u + 0.484, n, high - 0.39);
          triangle(j % 2 ? porcelain : n === 216 ? '#bc6941' : sea, a, b, d, b, e, d);
        }
      }
    }
  }
  for (const x of [438, 444, 478.55, 484.45, 504, 510]) urn(x, 177.5, 1.62, 1.2);
}

// Sparse coastal flocks. Wings articulate about their roots and bank into
// turns. One instance buffer and no collision bodies or shadow passes.
export function coastalBirds(scene) {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute([0, 0, -0.12, 0, 0.032, 0.16, 0.31, 0.08, -0.03, 0.55, 0.01, -0.19], 3),
  );
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const flock = new T.InstancedMesh(
    geo,
    new T.MeshLambertMaterial({ side: T.DoubleSide, color: '#fff7de' }),
    28,
  );
  flock.name = 'Harbor gulls';
  flock.frustumCulled = false;
  const pivot = new T.Object3D(),
    wings = new T.Object3D();
  pivot.add(wings);
  scene.add(flock);
  return (t, density = 1) => {
    const count = Math.round(14*density);
    flock.count = count*2;
    for (let i = 0; i < count; i++) {
      const phase = i * 1.7 + t * (0.103 + (i % 5) * 0.012);
      const radius = 25 + 8 * (i % 4);
      pivot.position.set(
        (i < 9 ? -27 : -345) + Math.sin(phase) * radius,
        10 + (i % 5) * 1.92 + 1.3 * Math.sin(phase * 3),
        (i < 9 ? 350 : 420) + Math.cos(phase) * radius,
      );
      pivot.rotation.set(
        0.08 * Math.sin(phase * 3),
        phase + Math.PI / 2,
        0.21 + 0.11 * Math.sin(phase),
        'YXZ',
      );
      const flap = 0.09 + (0.5 + 0.5 * Math.sin(t * 1.78 + i)) * 0.49 * Math.sin(t * 7.5 + i);
      for (const s of [-1, 1]) {
        wings.rotation.set(0, s < 0 ? Math.PI : 0, flap, 'YXZ');
        wings.updateWorldMatrix(true, false);
        flock.setMatrixAt(2 * i + (s + 1) / 2, wings.matrixWorld);
      }
    }
    flock.instanceMatrix.needsUpdate = true;
  };
}
