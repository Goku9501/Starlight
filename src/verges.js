import { trailDistance } from './hillRoad.js';
import { graphics } from './quality.js';
import * as T from 'three';
import { getTerrainHeight } from './terrain.js';
import { ROAD_NETWORK, RIVER } from './routes.js';

// Small, permeable ground cover. Keep it outside junctions, building
// footprints and cultivated plots. Batch by tile for inexpensive culling.
export function addVerges(scene, design, nature) {
  const blocks = [];
  for (const [file, list] of design.instancesByFile) {
    if (!/\/(B|H|K0[1-4]|P|T0[48])/.test(file)) continue;
    for (const p of list) blocks.push([p.mx, p.my, file.includes('/B') ? 14 : 7]);
  }
  const lanes = ROAD_NETWORK.flatMap((road) => road.pts.map(([x, n], i) => [x, n, road.widths[i] / 2]));
  const tiles = new Map();
  const unit = new T.Object3D();
  const colors = ['#725933', '#717938', '#707f44', '#535e31', '#879358', '#9c9e5b', '#bdb275'];
  let seed = 213987;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pebble = new T.IcosahedronGeometry(1, 0);
  const leaves = [];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4,
      x = Math.cos(a),
      z = Math.sin(a),
      h = 0.35 + rand() * 0.73;
    leaves.push(
      x * 0.13 - z * 0.085,
      -0.15,
      z * 0.13 + x * 0.085,
      x * 0.13 + z * 0.085,
      -0.15,
      z * 0.13 - x * 0.085,
      x * (1.25 - h * 0.63),
      h,
      z * (1.25 - h * 0.63),
    );
  }
  const grass = new T.BufferGeometry();
  grass.setAttribute('position', new T.Float32BufferAttribute(leaves, 3));
  grass.computeVertexNormals();
  function put(x, n, kind, r, h, color) {
    const key = Math.floor(x / 118) * 100 + Math.floor(n / 118) + kind * 1000;
    if (!tiles.has(key)) tiles.set(key, { geo: kind === 1 ? grass : pebble, kind, items: [] });
    unit.position.set(x - 500, getTerrainHeight(x - 500, 500 - n), 500 - n);
    unit.scale.set(r, h, r * (0.6 + rand() * 0.5));
    unit.rotation.y = rand() * 6.28;
    if (trailDistance(x, n) < 2.5) return;
    unit.updateMatrix();
    tiles.get(key).items.push([unit.matrix.clone(), color]);
  }
  for (let j = 0; j < 6200; j++) {
    let x = rand() * 986 + 7,
      n = rand() * 980 + 10;
    if (j < 2700) {
      const [a, b, r] = lanes[Math.floor(rand() * lanes.length)];
      const t = rand() * 6.28,
        dist = r + 3 + rand() * 8;
      x = a + Math.cos(t) * dist;
      n = b + Math.sin(t) * dist;
    }
    if (
      x < 6 ||
      x > 994 ||
      n < 8 ||
      n > 992 ||
      (x > 360 && x < 576 && n < 252) ||
      (x > 470 && x < 608 && n > 300 && n < 604) ||
      (x > 679 && x < 839 && n > 535 && n < 740) ||
      (x < 350 && n > 708 && n < 802) ||
      (x > 709 && x < 739 && n > 208 && n < 228) ||
      (x > 150 && x < 303 && Math.abs(n - 106 - (x - 154) * 0.625) < 7.6) ||
      (x < 192 && n < 118)
    )
      continue;
    const y = getTerrainHeight(x - 500, 500 - n);
    if (
      y < 1.1 ||
      y > 105 ||
      blocks.some(([a, b, r]) => (x - a) ** 2 + (n - b) ** 2 < r * r) ||
      lanes.some(([a, b, r]) => (x - a) ** 2 + (n - b) ** 2 < (r + 2.5) ** 2) ||
      RIVER.some(([a, b]) => (x - a) ** 2 + (n - b) ** 2 < 53)
    )
      continue;
    const stone = rand() < 0.28;
    const green = Math.floor(rand() * 4) + 1;
    const extent = 0.23 + rand() * 0.48;
    for (let i = 0; i < 5; i++) {
      const a = rand() * 6.28,
        u = x + Math.cos(a) * i * 0.39,
        v = n + Math.sin(a) * i * 0.32;
      const r = extent * (1.1 - i * 0.18);
      if (i < 3)
        put(
          u,
          v,
          stone ? 0 : 2,
          r,
          r * (stone ? 0.39 : 0.67),
          stone ? ['#c4aa81', '#aa8b64', '#ccb08c'][i] : colors[green + i],
        );
      put(
        u + 0.29,
        v - 0.17,
        1,
        0.22 + rand() * 0.19,
        0.16 + rand() * 0.24,
        colors[3 + Math.floor(rand() * 4)],
      );
    }
  }
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const group = new T.Group();
  group.name = 'Wild thyme, dune grasses and scree';
  scene.add(group);
  const foliage = nature.material(mat.clone(), 'plant');
  const stems = nature.material(mat.clone(), 'grass');
  for (const { geo, items, kind } of tiles.values()) {
    if (!items.length) continue;
    const mesh = new T.InstancedMesh(geo, kind === 0 ? mat : kind === 1 ? stems : foliage, items.length);
    mesh.name = kind === 0 ? 'Loose scree' : kind === 1 ? 'Dune grass' : 'Wild thyme';
    items.forEach(([m, c], i) => {
      mesh.setMatrixAt(i, m);
      if (!kind) nature.stone(mesh, i, m);
      mesh.setColorAt(i, new T.Color(c));
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  return (camera) => {
    for (const mesh of group.children) {
      const d = camera.position.distanceTo(mesh.boundingSphere.center) - mesh.boundingSphere.radius;
      mesh.visible = d < (mesh.geometry === grass ? 82 : 185) * graphics.effects;
    }
  };
}
