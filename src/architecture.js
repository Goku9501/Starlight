import { quayside } from './quayside.js';
import { streetscape } from './streetscape.js';
import * as T from 'three';
import { getTerrainHeight as ground } from './terrain.js';
import { ROAD_NETWORK, crossesRiver } from './routes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const stone = '#ceae81',
  cap = '#f1ddb3',
  iron = '#35464a',
  teal = '#147577',
  wood = '#8e533a';
const material = (color) => new T.MeshStandardMaterial({ color, roughness: 0.79 });
const at = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);
const land = (x, n) => ground(x - 500, 500 - n);

// Batch repeated details with per-instance tints.
function kit(group, name, lighting) {
  const sets = new Map(),
    dummy = new T.Object3D();
  function add(kind, color, position, size, rotation) {
    if (!sets.has(kind)) sets.set(kind, []);
    dummy.position.copy(position);
    dummy.scale.set(...size);
    dummy.quaternion.identity();
    if (typeof rotation === 'number') dummy.rotation.y = rotation;
    else if (rotation) dummy.quaternion.copy(rotation);
    dummy.updateMatrix();
    sets.get(kind).push([dummy.matrix.clone(), new T.Color(color)]);
  }
  const box = (c, x, n, h, w, d, t, yaw = 0) => add('box', c, at(x, n, h), [w, t, d], yaw);
  const post = (c, x, n, h, r, t) => add('round', c, at(x, n, h), [r, t, r]);
  function beam(c, a, b, w, t = w) {
    const dir = b.clone().sub(a);
    if (dir.length() < 0.001) return;
    add(
      'box',
      c,
      a.clone().lerp(b, 0.5),
      [w, t, dir.length()],
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), dir.normalize()),
    );
  }
  function finish() {
    for (const [kind, items] of sets) {
      const geo =
        kind === 'box'
          ? new T.BoxGeometry()
          : kind === 'round' || kind === 'lamp'
            ? new T.CylinderGeometry(1, 1, 1, 16)
            : new T.DodecahedronGeometry(1, 0);
      const mesh = new T.InstancedMesh(geo, material('white'), items.length);
      items.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      if (kind === 'lamp') {
        mesh.name = 'Lantern glass';
        mesh.material.emissive.set('#ffbc62');
        lighting.registerNightLight(mesh.material, 2.1);
      }
      if (kind === 'box' && name) mesh.name = name;
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
    }
  }
  return { add, box, post, beam, finish };
}

// Wheel wear, aggregate and a broken paint edge repeat in road space,
// so they follow bends and retain a constant scale along each route.
function pavement() {
  const size = 256,
    pixels = new Uint8Array(size * size * 4);
  let seed = 31415;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < size * size; i++) {
    const u = Math.abs(((i % size) + 0.5) / size - 0.5),
      v = Math.floor(i / size) / size;
    const wear = Math.cos(u * 8 * Math.PI) * 0.048;
    const gravel = 0.11 * Math.sin(u * 241 + Math.sin(v * 12.566)) * Math.pow(u * 2, 6);
    const paint = Math.abs(u - 0.457) < 0.006 && rand() > 0.11;
    const brightness = paint
      ? 1
      : 0.77 + wear + gravel + 0.21 * rand() + 0.02 * Math.sin(u * 86 + Math.sin(v * 6.283));
    const c = Math.min(255, Math.floor(brightness * 255));
    pixels.set([c, c, paint ? 218 : c, 255], i * 4);
  }
  const map = new T.DataTexture(pixels, size, size);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.needsUpdate = true;
  return map;
}
export function buildRoads(group, roads) {
  const junctions = [
    [472, 186],
    [316, 193],
    [544, 580],
    [496, 532],
    [592, 532],
    [328, 696],
    [392, 452],
    [825, 345],
    [822, 907],
  ];
  const junction = (p, r = 6.4) => junctions.some(([x, n]) => Math.hypot(x - 500 - p.x, 500 - n - p.z) < r);
  const surface = pavement();
  const { beam, box, finish } = kit(group);
  for (const [idx, road] of roads.entries()) {
    const points = road.pts,
      positions = [],
      indices = [],
      colors = [];
    const center = points.map(([x, n, y]) => at(x, n, idx === 2 && n < 189.27 ? 1.709 : y));
    const uv = [];
    let length = 0;
    const sides = [[], []];
    for (let i = 0; i < points.length; i++) {
      const a = center[Math.max(0, i - 1)],
        b = center[Math.min(i + 1, points.length - 1)],
        p = center[i];
      if (i > 0) length += center[i - 1].distanceTo(p);
      const across = new T.Vector3(a.z - b.z, 0, b.x - a.x).normalize();
      const tint = new T.Color(idx === 2 ? '#817668' : road.color)
        .lerp(new T.Color('#786f64'), junction(p) ? 1 : junction(p, 10) ? 0.5 : 0)
        .multiplyScalar(0.94 + 0.055 * Math.cos(i * 0.17));
      for (let k = 0; k < 2; k++) {
        const v = p.clone().addScaledVector(across, (k - 0.5) * road.widths[i]);
        positions.push(...v.toArray());
        colors.push(...tint.toArray());
        uv.push(k, length / 6.5);
        sides[k].push(v);
      }
      if (i + 1 < points.length) {
        const j = i * 2;
        indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
      }
      if (
        !junction(p, 8) &&
        !(idx === 2 && i < 7) &&
        !(idx === 1 && Math.abs(p.x + 28) < 8) &&
        Math.hypot(p.x + 108, p.z - 48) > 6 &&
        Math.hypot(p.x + 184, p.z - 307) > 6 &&
        road.widths[i] === road.width &&
        i > 1 &&
        i % 4 === 0 &&
        [0, 1, 2, 3, 4, 6].includes(idx)
      ) {
        const lift = new T.Vector3(0, 0.015, 0);
        beam('#ede1bc', center[i - 2].clone().add(lift), p.clone().add(lift), 0.11, 0.018);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const roadMesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.98,
        map: surface,
        polygonOffset: true,
        polygonOffsetUnits: -1 - idx,
        polygonOffsetFactor: -0.5,
      }),
    );
    roadMesh.name = road.name;
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    for (let i = 1; i < center.length; i++) {
      const p = center[i],
        q = center[i - 1];
      const bridge = crossesRiver(p.x + 500, 500 - p.z);
      for (const edge of sides) {
        const u = edge[i - 1],
          v = edge[i];
        const offset = (h) => new T.Vector3(0, h, 0);
        if ((idx === 2 && i < 4) || (!bridge && junction(p))) continue;
        beam(
          bridge ? stone : '#ad926f',
          u.clone().add(offset(-0.14)),
          v.clone().add(offset(-0.14)),
          0.31,
          0.28,
        );
        // Drainage grates and kerbs along the downtown ring. The crossing
        // and service entrances retain dropped kerbs.
        if (idx === 2 && p.z < -490 && !junction(p, 9) && !bridge) {
          const out = v.clone().sub(p).normalize(),
            prev = u.clone().sub(q).normalize();
          const a = u.clone().addScaledVector(prev, 0.29),
            b = v.clone().addScaledVector(out, 0.29);
          beam(i % 4 ? '#dfc498' : '#b28b69', a, b, 0.36, 0.18);
          if (i % 7 === 0) {
            const g = b.clone().lerp(a, 0.33).addScaledVector(out, -0.47);
            const yaw = Math.atan2(b.x - a.x, b.z - a.z);
            box(iron, g.x + 500, 500 - g.z, g.y + 0.008, 0.32, 0.67, 0.017, yaw);
          }
        }
        if (bridge) {
          // Timber rub rail and amber reflectors make the clearance legible.
          beam('#95603b', u.clone().add(offset(0.47)), v.clone().add(offset(0.47)), 0.135, 0.22);
          if (i % 3 === 0) box('#ffbd45', v.x + 500, 500 - v.z, v.y + 1.01, 0.16, 0.16, 0.12);
          beam(iron, u.clone().add(offset(0.9)), v.clone().add(offset(0.9)), 0.12, 0.13);
          beam(stone, u.clone().add(offset(-0.26)), v.clone().add(offset(-0.26)), 0.48, 0.55);
          beam(iron, v, v.clone().add(offset(0.92)), 0.12);
        }
      }
      if (bridge) {
        const mid = p.clone().lerp(q, 0.5),
          len = p.distanceTo(q);
        box(
          stone,
          mid.x + 500,
          500 - mid.z,
          mid.y - 0.48,
          road.width,
          len + 0.15,
          0.54,
          Math.atan2(p.x - q.x, p.z - q.z),
        );
        if (i % 6 === 0) {
          const base = ground(p.x, p.z);
          box(stone, p.x + 500, 500 - p.z, (p.y + base) / 2 - 0.4, 2, 2, p.y - base);
        }
      }
    }
  }
  finish();
}

export function buildTram(group, design) {
  const tramCurve = new T.LineCurve3(...design.tramMapPts.map(([x, n]) => at(x, n, 32.65)));
  const tramCar = new T.Group();
  tramCar.userData.panels = [];
  const staticParts = [];
  const paneParts = [];
  function coloredGeo(geo, color, x = 0, h = 0, z = 0) {
    const g = geo.index ? geo : geo;
    g.translate(x, h, z);
    const count = g.attributes.position.count;
    const c = new T.Color(color);
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  }
  function carPart(color, x, h, z, w, t, d, r = 0.04) {
    staticParts.push(coloredGeo(new RoundedBoxGeometry(w, t, d, 1, r), color, x, h, z));
  }
  carPart(iron, 0, 0.18, 0, 2.2, 0.26, 9.8);
  // Open vestibule, low threshold and separate window belt.
  const ivory = '#fff0c8';
  carPart(wood, 0, 0.36, 0, 2.63, 0.12, 10.52);
  carPart(ivory, 0, 2.93, 0, 2.66, 0.4, 10.61, 0.15);
  carPart('#dc9a3f', 0, 2.76, 0, 2.69, 0.083, 10.53);
  carPart(teal, 1.26, 1.56, 0, 0.13, 2.38, 1.6);
  for (const end of [-1, 1]) {
    carPart(ivory, 0, 1.61, end * 5.11, 2.6, 2.41, 0.39, 0.14);
    // Thin side walls keep the footwell and the aisle open through the car.
    for (const s of [-1, 1]) {
      carPart(ivory, s * 1.252, 0.91, end * 3, 0.136, 1.01, 4.58);
      carPart(teal, s * 1.28, 0.723, end * 3, 0.13, 0.61, 4.58);
      carPart('#ca7138', s * 1.321, 1.09, end * 3, 0.025, 0.047, 4.56);
      for (let j = 0; j < 4; j++)
        carPart(ivory, s * 1.255, 2.02, end * (0.74 + 1.325 * j), 0.132, 1.51, 0.126);
      for (const z of [2.74, 4.07]) {
        carPart('#b95832', s * 0.88, 0.856, end * z, 0.61, 0.128, 1.18);
        carPart('#435665', s * 1.14, 1.19, end * z, 0.11, 0.81, 1.18);
      }
      carPart('#ffc261', s * 0.66, 2.48, end * 2.75, 0.052, 0.052, 4.21);
    }
    carPart(iron, 0, 3.24, end * 3, 0.94, 0.26, 2.49, 0.12);
    for (let k = -2; k < 3; k++) carPart('#657377', 0, 3.373, end * 3 + k * 0.34, 0.78, 0.034, 0.12);
    for (const s of [-1, 1]) {
      carPart('#cd7a3c', s * 0.88, 0.86, end * 1.49, 0.63, 0.14, 1.2);
      carPart(iron, s * 1.14, 1.25, end * 1.49, 0.116, 0.82, 1.2);
      carPart('#ffb553', s * 0.97, 1.66, end * 0.69, 0.04, 2.36, 0.04);
    }
  }
  carPart('#34434b', 0.67, 1.57, 0, 0.087, 2.34, 0.087);
  carPart(iron, 0, 3.1, 0, 2.44, 0.18, 10.1, 0.09);
  const doorMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.79 });
  for (const side of [-1, 1]) {
    carPart('#305c64', 0, 2, side * 5.29, 2.13, 1.16, 0.08);
    if (side === -1)
      for (const s of [-1, 1]) {
        const doorGeo = mergeGeometries([
          coloredGeo(new RoundedBoxGeometry(0.056, 2.35, 0.675, 1, 0.04), teal),
          coloredGeo(new T.BoxGeometry(0.063, 1.02, 0.51).toNonIndexed(), '#194050', 0, 0.47, 0),
        ]);
        const panel = new T.Mesh(doorGeo, doorMat);
        panel.position.set(-1.36, 1.53, s * 0.34);
        panel.castShadow = true;
        panel.userData.side = s;
        tramCar.add(panel);
        tramCar.userData.panels.push(panel);
      }
    for (let k = -3; k <= 3; k++)
      if (k || side > 0) {
        const g = new RoundedBoxGeometry(0.049, 1.4, 1.26, 1, 0.04);
        g.translate(side * 1.29, 2.04, k * 1.34);
        paneParts.push(g);
      }
    for (const z of [-3.7, 3.7]) {
      carPart(iron, side * 0.69, 0.22, z, 0.25, 0.44, 1.28);
      carPart('#ffd381', side * 0.8, 1.14, Math.sign(z) * 5.32, 0.35, 0.17, 0.06);
    }
  }
  const bodyMesh = new T.Mesh(mergeGeometries(staticParts), doorMat);
  bodyMesh.name = 'Tram body';
  bodyMesh.castShadow = bodyMesh.receiveShadow = true;
  tramCar.add(bodyMesh);
  for (const g of staticParts) g.dispose();

  const paneMat = new T.MeshStandardMaterial({
    color: '#356c78',
    roughness: 0.18,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const glassMesh = new T.Mesh(mergeGeometries(paneParts), paneMat);
  glassMesh.name = 'Tram windows';
  tramCar.add(glassMesh);
  for (const g of paneParts) g.dispose();

  group.add(tramCar);
  return { tramCurve, tramCar };
}

export function buildDetails(group, design, aqGroup, lighting) {
  const { add, box, post, beam, finish } = kit(group, 'Public works masonry', lighting);
  streetscape(group, { box, beam, add, post }, lighting);
  quayside(group, { box, beam, add, post }, lighting);
  const rock = (x, n, h, r) =>
    add('rock', Math.sin(x * 7) > 0 ? '#aa805b' : '#c89f77', at(x, n, h), [r, r * 0.75, r * 0.84], x);
  function walkway(a, b, w, rail = false, color = stone) {
    const [x, n, y] = a,
      [u, v, h] = b,
      dx = u - x,
      dn = v - n,
      len = Math.hypot(dx, dn);
    const px = -dn / len,
      py = dx / len;
    const edge = (t, s, z) => at(x + t * dx + s * px, n + t * dn + s * py, y + (h - y) * t + z);
    // Beam local Z follows the path. A separate yaw and pitch avoids twisting ramps.
    const rot = new T.Quaternion().setFromEuler(
      new T.Euler(-Math.atan2(h - y, len), Math.atan2(dx, -dn), 0, 'YXZ'),
    );
    add('box', color, edge(0.5, 0, -0.13), [w, 0.26, Math.hypot(len, h - y)], rot);
    if (rail)
      for (const side of [-w * 0.48, w * 0.48]) {
        beam(wood, edge(0, side, 0.88), edge(1, side, 0.88), 0.1);
        for (let i = 0; i <= Math.ceil(len / 2); i++) {
          const t = i / Math.ceil(len / 2);
          beam(iron, edge(t, side, 0), edge(t, side, 0.88), 0.085);
        }
      }
  }
  // Seaward rest area. Slats, benches and a tiled serving counter
  // face the view, with an open strip between the arcade and parking.
  box('#bca27d', 724, 216, 9.47, 25, 11, 0.36);
  walkway([720, 221.2, 9.65], [720, 226.1, 9.67], 9, false, '#998977');
  for (let i = 0; i < 5; i++) {
    const x = 714 + i * 5;
    for (const n of [211.55, 216.45]) {
      box(wood, x, n, 11.22, 0.21, 0.21, 3.25);
      box(cap, x, n, 9.98, 0.38, 0.38, 0.66);
      box('#77462e', x, n, 12.83, 0.34, 0.34, 0.23);
    }
    box(wood, x, 214, 12.91, 0.2, 5.9, 0.26);
    if (i !== 2) {
      for (const sign of [-1, 1]) box(iron, x + sign * 0.94, 213, 9.88, 0.15, 0.61, 0.49);
      for (let k = -1; k <= 1; k++) box(wood, x, 213 + k * 0.2, 10.14, 2.46, 0.18, 0.09);
      box(wood, x, 212.67, 10.46, 2.46, 0.12, 0.54);
    }
  }
  for (const n of [211.55, 216.45]) box(wood, 724, n, 12.72, 21, 0.22, 0.25);
  for (let i = 0; i < 41; i++) box(i % 2 ? cap : '#c5583b', 714 + i * 0.5, 214, 13.08, 0.5, 5.73, 0.097);
  box(teal, 724, 214, 10.18, 3.6, 1.38, 1.06);
  box(cap, 724, 214, 10.78, 3.87, 1.58, 0.14);
  for (const x of [723, 723.34, 723.68]) post(cap, x, 214, 10.99, 0.115, 0.3);
  for (const x of [712.6, 735.4]) {
    box('#bc6a47', x, 218, 10.01, 1.05, 1.06, 0.78);
    add('rock', '#688143', at(x, 218, 10.6), [0.78, 0.68, 0.8], x);
  }
  // A paved loading apron off the quarry lane with painted bay edges.
  walkway([360.6, 365, 14.03], [363.1, 373, 14.15], 4.95);
  for (const x of [358.95, 362.35])
    walkway([x, 365.6, 14.056], [x + 2.2, 372.6, 14.166], 0.09, false, '#fff1bd');
  // Tie the switchback's cut edges into the quarry hillside with talus.
  for (let i = 0; i < 43; i++) {
    const a = i * 2.4,
      r = 5.6 + 1.4 * Math.sin(17 * i),
      x = 408 + r * Math.cos(a),
      n = 439 + r * Math.sin(a);
    if (n < 434) continue;
    const h = land(x, n);
    add(
      'rock',
      ['#ad7952', '#c49569', '#96714c'][i % 3],
      at(x, n, h + 0.16),
      [1.16 + (i % 4) * 0.48, 1.3 + Math.max(0, n - 437) * 0.46, 1.68],
      a,
    );
  }
  // Piers straddle the two arterial crossings.
  for (let x = 321; x < 586; x += 10) {
    if (Math.abs(x - 463) < 7 || Math.abs(x - 539) < 7) continue;
    const h = Math.min(land(x - 1, 590), land(x + 1, 590), land(x, 588), land(x, 592)) - 0.25;
    box(stone, x, 590, (h + 31.65) / 2 - 0.15, 1.82, 3.6, 31.95 - h);
    box(cap, x, 590, 31.5, 2.72, 4.5, 0.53);
  }
  // Continuous abutments supporting snapped 16 m truss sockets.
  for (let i = 0; i <= 10; i++) {
    const x = 154 + 14.4 * i,
      n = 106 + 9 * i,
      y = land(x, n) - 1;
    box(stone, x, n, (y + 5.73) / 2, 2.5, 6.5, 5.73 - y, 0.559);
    box(cap, x, n, 5.64, 3.2, 6.7, 0.21, 0.559);
  }
  walkway([140, 100, 6.57], [154, 106, 6.57], 2.6);
  walkway([150, 98, 6.57], [150, 101, 6.57], 2.4);
  // Lighthouse lantern room, service gallery, door and stone stair to the pier.
  const base = land(138, 94);
  post(stone, 138, 94, base + 20.95, 3.33, 0.4);
  box(wood, 138, 89.05, base + 1.6, 1.85, 0.5, 3.2);
  box(cap, 138, 89, base + 3.25, 2.28, 0.74, 0.26);
  for (let k = 0; k < 24; k++) {
    const ring = (i, r, h) =>
      at(138 + Math.sin((i * Math.PI) / 12) * r, 94 + Math.cos((i * Math.PI) / 12) * r, base + h);
    beam(iron, ring(k, 3.09, 21), ring(k, 3.09, 22.1), 0.09);
    beam(iron, ring(k, 3.09, 22.1), ring(k + 1, 3.09, 22.1), 0.09);
    if (k % 3 === 0) beam(iron, ring(k, 2, 21), ring(k, 2, 24.1), 0.11);
  }
  for (let i = 0; i < 22; i++) {
    const top = 6.55 - i * 0.2;
    box(stone, 158 + i * 0.57, 87, top - 1.8, 0.59, 2.4, 3.6);
  }
  for (const side of [-1, 1]) {
    const n = 87 + side * 1.14;
    beam(wood, at(158, n, 7.5), at(170, n, 3.29), 0.105);
    for (let j = 0; j <= 7; j++) post(iron, 158 + 1.71 * j, n, 6.98 - 0.6 * j, 0.046, 1.05);
  }
  // Timber fenders and a wider transfer landing at the island boat.
  for (let i = 0; i < 14; i++) box(i % 2 ? wood : '#b7794d', 179.2 + i * 0.19, 87, 0.793, 0.185, 2.5, 0.185);
  for (const n of [85.76, 88.24]) {
    post(wood, 181.45, n, 0.27, 0.13, 2.03);
    post(cap, 181.45, n, 1.25, 0.145, 0.12);
  }
  for (let i = 0; i < 70; i++) {
    const a = i * 2.4,
      radial = 0.94 + 0.13 * Math.sin(17 * i);
    const x = 138 + 32 * Math.cos(a) * radial,
      n = 94 + 28 * Math.sin(a) * radial;
    if ((n > 99 && x > 146) || (n < 93 && n > 82 && x > 154)) continue;
    const r = 1.5 + Math.sin(i * 0.9) * 0.75;
    // Embed the downslope side as well as the centre on the island bank.
    const base = Math.min(
      land(x, n),
      land(x + r * 0.7, n),
      land(x - r * 0.7, n),
      land(x, n - r * 0.7),
      land(x, n + r * 0.7),
    );
    rock(x, n, Math.min(land(x, n) - 0.59 * r, base - 0.11 * r), r);
  }
  // Keep the corner of the diagonal path behind the top riser.
  walkway([154, 92, 6.56], [156.9, 87.8, 6.56], 2.35);
  box(stone, 157, 87.25, 6.435, 2, 2.94, 0.26);
  // Raised plaza basin, trading gates, and two bridges over the market canal.
  post(stone, 544, 532, 28.12, 9.1, 0.19);
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    box(cap, 544 + 8.81 * Math.cos(a), 532 + 8.81 * Math.sin(a), 28.33, 0.69, 1.18, 0.42, a);
  }
  post(cap, 544, 532, 29, 1.14, 1.6);
  post('#67b8bb', 544, 532, 30, 0.22, 1.2);
  for (const side of [-1, 1]) {
    const X = (n) => 544 + side * n;
    walkway([X(14), 348, 9.61], [X(31), 348, 9.61], 3.25);
    walkway([X(31), 348, 9.61], [X(42), 348, 9.61], 3.25, true, wood);
    walkway([X(42), 348, 9.61], [X(49), 348, side < 0 ? 9.7 : land(X(49), 348) + 0.08], 3.2);
  }
  for (const x of [518, 570])
    for (const s of [-1, 1]) {
      const n = 532 + s * 12;
      box('#5b98a0', x, n, 39.25, 2.85, 10.6, 2.15);
      for (const h of [38.16, 40.37]) box(cap, x, n, h, 3.1, 10.6, 0.2);
      for (let i = -4; i <= 4; i += 2) box(iron, x, n + i, 39.28, 2.93, 0.13, 2.15);
    }
  box(cap, 598, 348, 9.03, 14, 4, 1.18);
  walkway([586, 348, 9.61], [591, 348, 9.62], 3.25);
  walkway([544, 548, 28.1], [544, 576, 28.13], 5);
  for (let i = -2; i <= 2; i++) box('#fff2bf', 544 + i * 0.88, 580, 28.138, 0.46, 7.94, 0.022);
  walkway([544, 585.23, 28.14], [579, 585.23, 28.12], 2.24);
  walkway([579, 585.23, 28.12], [585, 583.33, 28.1], 2.24);
  walkway([588, 580, 28.11], [595, 581.4, 28.1], 2.4);
  // Link the adjacent platform landing and the station steps.
  box(cap, 590, 580.5, 28.025, 6, 3.5, 0.16);
  walkway([592, 581, 28.1], [592, 584.5, 28.1], 3.3);
  // Stone banks hide the transition between the curved canal and the terrain grid.
  for (let i = 0; i < 120; i++) {
    const a = (i * Math.PI) / 60;
    for (const r of [33, 40]) {
      const x = 544 + r * Math.cos(a),
        n = 348 + r * Math.sin(a);
      const crossing = Math.abs(n - 348) < 2.6;
      box(i % 3 ? stone : cap, x, n, crossing ? 9.04 : 9.15, 0.58, r * 0.053, 0.96, a);
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      point = (r) => [544 + r * Math.cos(a), 348 + r * Math.sin(a), 9.586];
    walkway(point(14), point(20), 2.3);
  }
  // Continuous retail arcade paving up to each doorstep.
  for (const x of [518, 570]) {
    walkway([x, 514, 28.08], [x, 550, 28.08], 3.1);
    for (const n of [519, 545]) walkway([x, n, 28.08], [x < 544 ? 527 : 561, n, 28.08], 3.4);
  }
  // Workshop trail, quarry assembly apron and hillside stair landings.
  // The switchback overlooks a straight public stair with a rest landing.
  box(stone, 539.5, 472, 21.2, 11, 11, 2.22);
  walkway([539.5, 477.5, 28.03], [539.5, 480.6, 27.65], 3.6, true);
  walkway([539.5, 466.5, 22.31], [539.5, 458, land(539.5, 458) + 0.09], 3);
  function flight(x, n, y, top, count, depth, width) {
    for (let i = 0; i < count; i++) {
      const h = y + ((top - y) * (i + 1)) / count;
      const d = (i + 0.5) * depth;
      const t = h - y + 0.28;
      box(i % 4 === 0 ? '#e8cda4' : '#dbc29d', x, n + d, h - t / 2, width, depth + 0.003, t);
    }
  }
  walkway([531, 455, land(531, 455) + 0.05], [531, 463, 22.32], 4);
  flight(531, 463, 22.32, 24.62, 14, 0.36, 4);
  walkway([531, 468.04, 24.62], [531, 469.75, 24.62], 4);
  flight(531, 469.75, 24.62, 26.9, 14, 0.36, 4);
  walkway([531, 474.79, 26.9], [531, 481, 26.89], 4);
  for (const s of [-1, 1]) {
    const x = 531 + s * 1.98;
    for (const [n, h] of [
      [463, 22.32],
      [469.75, 24.62],
    ]) {
      beam(wood, at(x, n, h + 0.92), at(x, n + 5.04, h + 3.2), 0.11);
      for (let j = 0; j <= 4; j++) post(iron, x, n + j * 1.26, h + j * 0.57 + 0.43, 0.05, 1.03);
    }
  }
  walkway([531, 464, 22.37], [539.5, 464, 22.37], 1.8);
  // Short flights connect the high apron to the low floating pier decks.
  for (const x of [448, 498]) {
    // Continuous joists under the slatted surface keep feet out of the plank gaps.
    box(wood, x, 162.45, 0.798, 8.67, 2.83, 0.134);
    for (const dx of [2.65, -2.52]) {
      const n = dx > 0 ? 161.02 : 160.8;
      for (const s of [-1, 1]) post(iron, x + dx + 0.29 * s, n, 0.23, 0.038, 2.32);
      for (let i = 0; i < 7; i++)
        box(i > 4 ? '#fdad34' : iron, x + dx, n, -0.77 + i * 0.283, 0.6, 0.064, 0.062);
    }
    for (let j = 0; j < 15; j++)
      box(j % 3 ? '#b27951' : '#a66b47', x, 158.14 + j * 0.237, 0.803, 2.36, 0.229, 0.17);
    flight(x, 161.45, 0.89, 2.215, 8, 0.29, 2.38);
  }
  for (let j = 0; j < 13; j++) box(j % 3 ? wood : '#a66b47', 177.84 + j * 0.23, 87, 0.803, 0.224, 2.38, 0.17);
  for (let i = 0; i < 8; i++)
    box(cap, 177.78 - (i + 0.5) * 0.29, 87, 0.89 + (1.325 * (i + 1)) / 8 - 0.18, 0.292, 2.38, 0.36);
  walkway([472, 176.6, 2.215], [472, 181.4, 1.88], 3.7);

  walkway([411, 170.7, 1.6], [411, 173, 1.65], 2.6);
  walkway([219, 419, land(219, 419) + 0.08], [225, 401, 23.05], 3.9);
  for (const [x, n] of [
    [252, 731],
    [276, 731],
    [329, 771],
    [271, 771],
  ]) {
    const a = land(x, n);
    box(stone, x, n, a - 0.05, 3.1, 3.1, 0.22);
  }
  // Old Town stepped lanes, street drainage, doors, striped canvas and shaded courts.
  for (const [row, top] of [2.6, 5, 7.6].entries()) {
    const n = 196 + 20 * row;
    for (const side of [-1, 1]) {
      const x = 472 + side * 47;
      box('#dcc29c', x + side * 1.5, n, top - 0.25, 83, 5, 0.64);
      box(iron, x + side * 1.5, n - 2.12, top + 0.078, 83, 0.16, 0.04);
      for (const [a, b] of side < 0
        ? [
            [382, 422.2],
            [425.8, 465],
          ]
        : [
            [479, 518.2],
            [521.8, 562],
          ]) {
        box(stone, (a + b) / 2, n - 2.6, top - 1.55, b - a, 0.7, 3.28);
        box(cap, (a + b) / 2, n - 2.6, top + 0.16, b - a, 0.72, 0.24);
      }

      for (let i = 0; i < 7; i++) box(cap, x - 36 + i * 12, n - 2.7, top - 1.36, 0.4, 0.84, 3.08);
    }
    for (const x of [424, 520]) {
      if (row < 2) walkway([x, n + 2, top + 0.075], [x, n + 12.32, top + 0.095], 3.4);
      const low = [1.6, 2.6, 5][row];
      for (let k = 0; k < 14; k++) {
        const y = low + ((top - low) * (k + 1)) / 14;
        box('#c7af88', x, n - 7.7 + k * 0.39, y - 1.45, 3.4, 0.405, 3);
      }
    }
  }
  // Give downhill façades an actual stone footing wherever the terrain
  // drops away from a level building pad.
  const bases = {
    H01: [6.65, 5.9],
    H02: [7.42, 6.55],
    H03: [8.32, 8.26],
    H04: [9.85, 8.91],
    H06: [8.41, 6.6],
    K01: [6.9, 5.55],
    K02: [8.2, 6.62],
    K03: [9.64, 9.64],
  };
  for (const [file, items] of design.instancesByFile) {
    for (const p of items) {
      const { mx: x, my: n, y } = p;
      const base = bases[file.split('/').pop().split('_')[0]];
      if (base) {
        const [w, d] = base.map((v) => v * p.scale);
        const low = Math.min(
          ...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dn) => land(x + (dx * w) / 2, n + (dn * d) / 2))),
        );
        if (low < y - 0.035) box('#b89974', x, n, y - 0.657, w, d, 1.3, p.rotY);
      }
      if (p.district === 'Terraced Old Town' && /\/(H|K0[1-4])/.test(file)) {
        box('#d8bc96', x, n - 4, y - 0.11, 3, 4, 0.34);
        if (((x % 5) + 5) % 5 < 2) {
          for (let k = 0; k < 8; k++)
            box(k % 2 ? '#ad5737' : cap, x - 1.75 + k * 0.5, n - 4.35, y + 2.65, 0.505, 2.2, 0.1);
          for (const s of [-1, 1]) post(wood, x + s * 1.82, n - 5.28, y + 1.32, 0.055, 2.65);
        }
      }
      if (p.district === 'Terraced Old Town' && /\/(H|K0[1-4])/.test(file)) {
        const s = x < 472 ? -1 : 1;
        box(cap, x + s * 4.77, n, y + 0.28, 0.38, 7, 0.64);
        box(stone, x, n + 3.95, y + 0.4, 9.8, 0.37, 0.85);
        post(wood, x + s * 4.48, n - 3.84, y + 0.39, 0.39, 0.76);
        for (let k = 0; k < 4; k++) {
          const a = k * 2.4;
          add(
            'rock',
            k % 2 ? '#657f38' : '#486437',
            at(x + s * 4.48 + 0.24 * Math.cos(a), n - 3.84 + 0.24 * Math.sin(a), y + 0.85 + 0.16 * k),
            [0.48, 0.52, 0.49],
            a,
          );
        }
      }
      if (p.district.endsWith('Terraces') && file.includes('Olive') && x < 780) {
        const z = n - 4.6;
        const a = land(x - 5.5, z),
          b = land(x + 5.5, z);
        if (Math.abs(a - b) < 3) {
          for (let i = -5; i <= 5; i++) {
            if (ROAD_NETWORK[5].pts.some(([u, v]) => (x + i - u) ** 2 + (z - v) ** 2 < 3.6 ** 2)) continue;
            box('#a68e67', x + i, z, land(x + i, z) + 0.03, 1, 0.52, 0.84);
          }
        }
      }
    }
  }
  for (const [id, offset] of [
    ['T07', 10.82],
    ['P04', 6.5],
  ]) {
    const list = [...design.instancesByFile].find(([f]) => f.includes('/' + id + '_'))?.[1] || [];
    list.slice(1).forEach((p, i) => {
      const q = list[i];
      for (const side of id === 'T07' ? [-2.65, 2.65] : [0]) {
        const tip = (o, x) =>
          at(o.mx, o.my, o.y + offset).add(
            new T.Vector3(x, 0, side).applyAxisAngle(new T.Vector3(0, 1, 0), o.rotY),
          );
        const a = tip(q, id === 'T07' ? 5 : 0),
          b = tip(p, id === 'T07' ? -5 : 0);
        for (let j = 0; j < 10; j++) {
          const sag = (t) =>
            a
              .clone()
              .lerp(b, t)
              .add(new T.Vector3(0, -3 * Math.sin(Math.PI * t), 0));
          beam(iron, sag(j / 10), sag((j + 1) / 10), 0.075);
        }
      }
    });
  }
  for (const [x, n] of [
    [228, 731],
    [302, 770],
  ]) {
    box('#b49471', x, n - 3.2, land(x, n - 3.2), 53, 1.6, 0.13);
    box('#698e8e', x + 26, n, land(x + 26, n) + 0.98, 2.4, 1.5, 2);
  }
  // Curved apron to the radar steps and a garage service spur.
  box(stone, 151, 900, 120.73, 23, 3.6, 0.66);
  walkway([152, 897, 121.05], [155, 903, 121.05], 3.5);
  box(wood, 470.25, 174, 2.14, 84, 5.45, 0.08);
  walkway([162, 862, 104.1], [162, 850, 103.4], 5);
  for (const x of [448, 498]) walkway([x, 168.5, 2.21], [x, 171.4, 2.21], 2.1);
  for (const x of [428.2, 512.8]) walkway([x, 174, 2.21], [x + (x < 470 ? -4 : 4), 174, 1.7], 3.2);
  // Keep the quay patrol outside the lifting equipment and warehouse bays.
  box('#aa967e', 394, 155.5, -1.24, 22, 7.8, 7.9);
  for (let x = 384; x <= 404; x += 2) {
    box(cap, x, 155.5, 2.74, 1.994, 7.8, 0.08);
    box(stone, x, 151.63, 2.63, 1.99, 0.38, 0.34);
    if (x % 4 === 0) {
      post(iron, x, 152.02, 3, 0.135, 0.52);
      post(iron, x, 152.02, 3.23, 0.218, 0.1);
      box(wood, x, 151.46, 1.15, 0.36, 0.28, 3.21);
    }
  }
  // Arch spandrels follow the aqueduct in its local coordinates.
  const len = aqGroup.children[0].geometry.parameters.depth,
    span = (len - 16) / 15;
  const arches = [];
  // Recessed courses, pier capitals, parapets and radial arch stones.
  const masonry = kit(aqGroup);
  for (const side of [-1, 1]) {
    masonry.box('#b49470', 500 + side * 2.7, 500, 41.7, 0.42, len, 0.52);
    masonry.box(cap, 500 + side * 2.51, 500, 44.81, 0.53, len, 0.65);
    for (let i = 0; i < 16; i++) {
      const z = -len / 2 + 8 + i * span;
      for (const y of [30.8, 31.43])
        masonry.box(y < 31 ? '#bb966b' : cap, 500 + side * 2.58, 500 - z, y, 0.55, 6.06, 0.48);
      for (let j = 0; j < 5; j++)
        masonry.box('#b79872', 500 + side * 2.59, 500 - z, 29.35 - 3 * j, 0.09, 5.5, 0.11);
      if (i === 15) continue;
      const r = span / 2 - 2.45;
      for (let k = 0; k < 19; k++) {
        const p = (k * Math.PI) / 19,
          q = ((k + 1) * Math.PI) / 19;
        const edge = (t) =>
          new T.Vector3(side * 2.51, 32 + 8.91 * Math.sin(t), z + span / 2 + (r + 0.32) * Math.cos(t));
        masonry.beam(k % 2 ? '#ccaa7b' : '#e8c99a', edge(p + 0.004), edge(q - 0.004), 0.34, 0.64);
      }
    }
  }
  masonry.finish();
  for (let i = 0; i < 15; i++) {
    const shape = new T.Shape(),
      w = span / 2;
    shape.moveTo(-w, 42);
    shape.lineTo(-w, 32);
    shape.absellipse(0, 32, w - 2.45, 8.6, Math.PI, 0, true);
    shape.lineTo(w, 32);
    shape.lineTo(w, 42);
    shape.closePath();
    arches.push(
      new T.ExtrudeGeometry(shape, { depth: 4.9, bevelEnabled: false, curveSegments: 10 })
        .translate(0, 0, -2.45)
        .rotateY(-Math.PI / 2)
        .translate(0, 0, -len / 2 + 8 + (i + 0.5) * span),
    );
  }
  const arch = new T.Mesh(mergeGeometries(arches), material('#d7bd96'));
  arch.castShadow = true;
  aqGroup.add(arch);
  for (const [x, n] of [
    [52, 400],
    [316, 584],
  ]) {
    const floor = land(x, n);
    box(stone, x, n, (floor + 45) / 2, 10, 10, 45 - floor);
    box(cap, x, n, 45, 11, 11, 0.6);
    box('#278d97', x, n, 45.34, 8, 8, 0.16);
  }
  finish();
}
