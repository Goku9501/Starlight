import * as T from 'three';
import { getTerrainHeight, fbm } from './terrain.js';
import { ROAD_NETWORK, RIVER } from './routes.js';
import { hillPath } from './hillRoad.js';
import { graphics } from './quality.js';
import { grade } from './hillLight.js';
import { N } from './earthworks.js';

// A half-metre exclusion raster is shared by every level of detail.
// Store only the roads, hardscape and building footprints, not tree canopies.
export function clearances(design) {
  const blocked = new Uint8Array(2000 * 2000);
  function mark(x, n, r) {
    const u = x * 2,
      v = n * 2,
      rad = r * 2;
    for (let j = Math.max(0, Math.floor(v - rad)); j <= Math.min(1999, v + rad); j++) {
      const dx = Math.sqrt(Math.max(0, rad * rad - (j + 0.5 - v) ** 2));
      blocked.fill(
        1,
        j * 2000 + Math.max(0, Math.floor(u - dx)),
        j * 2000 + Math.min(2000, Math.ceil(u + dx)),
      );
    }
  }
  for (const road of ROAD_NETWORK) road.pts.forEach(([x, n], i) => mark(x, n, road.widths[i] / 2 + 0.42));
  for (const [x, n] of RIVER) mark(x, n, 6);
  for (const p of hillPath) mark(p.x, p.z, 2.03);
  for (const [file, placements] of design.instancesByFile) {
    const id = file.split('/').pop().split('_')[0];
    const r = /^B/.test(id) ? 13 : /^(H|K0[1-4]|G)/.test(id) ? 7 : /^(P|T0[48])/.test(id) ? 3 : 0;
    if (r) for (const p of placements) mark(p.mx, p.my, r * p.scale);
  }
  return (x, n) =>
    blocked[2000 * Math.floor(2 * n) + Math.floor(2 * x)] ||
    (x > 378 && x < 572 && n >= 153 && n < 252) ||
    (x > 506 && x < 585 && n > 486 && n < 579) ||
    (Math.abs(n - 590) < 5 && x >= 288 && x <= 612) ||
    Math.hypot(x - 544, n - 348) < 39 ||
    (x > 679 && x < 839 && n > 535 && n < 740) ||
    (x > 150 && x < 303 && Math.abs(n - 106 - (x - 154) * 0.625) < 5);
}

function grasses(rand) {
  const p = [],
    rgb = [];
  for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28,
      x = 0.54 * (rand() - 0.5),
      z = 0.54 * (rand() - 0.5),
      h = 0.52 + rand() * 0.6;
    const w = 0.022 + rand() * 0.025,
      dx = w * Math.cos(a),
      dz = w * Math.sin(a);
    p.push(x - dx, -0.16, z - dz, x + dx, -0.16, z + dz, x * 1.5 + 0.13, h, z * 1.6);
    rgb.push(0.28, 0.25, 0.16, 0.32, 0.31, 0.2, 1.45, 1.31, 0.86);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

// Each patch is seeded from its grid address. Generate a sparse prefix
// first, filling in more of that same distribution as the camera approaches.
const size = 25,
  capacity = 2600,
  bands = [0, 96, 295, 830, capacity];
export function grassland(scene, terrain, design, nature, mood) {
  const cover = terrain.geometry.attributes.cover.array;
  const blocked = clearances(design);
  const group = new T.Group();
  group.name = 'Island grassland';
  scene.add(group);
  let seed = 238;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stems = grasses(rand);
  const mat = nature.material(
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: 0x170f04 }),
    'grass',
  );
  grade(mat, mood);
  const green = new T.Color('#849842'),
    straw = new T.Color('#dbae52'),
    tint = new T.Color();
  const unit = new T.Object3D(),
    sphere = new T.Sphere(new T.Vector3(), 22);
  const pool = [],
    live = new Map();
  // One cached generation per patch, with an upper bound even when fast
  // travel visits a succession of distant parts of the island.
  let frame = 0;
  function retire(slot, key) {
    if (slot.frame === frame) return;
    slot.mesh.visible = false;
    if (frame - slot.frame > 1) {
      live.delete(key);
      pool.push(slot);
    }
  }
  function acquire(key) {
    let slot = pool.pop();
    if (!slot) {
      const mesh = new T.InstancedMesh(stems, mat, capacity);
      mesh.receiveShadow = true;
      mesh.name = 'Wild oats';
      mesh.frustumCulled = false;
      mesh.setColorAt(0, straw);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
      slot = { mesh, counts: new Uint16Array(bands.length) };
    }
    slot.seed = key * 7717 + 1907;
    slot.level = 0;
    live.set(key, slot);
    return slot;
  }
  function fill(slot, u, v, target) {
    const { mesh, counts } = slot;
    seed = slot.seed;
    let count = counts[slot.level];
    for (let level = slot.level + 1; level <= target; level++) {
      for (let i = bands[level - 1]; i < bands[level]; i++) {
        const x = u + size * rand(),
          n = v + size * rand();
        if (blocked(x, n)) continue;
        const index = 3 * (Math.round(((1000 - n) * N) / 1000) * (N + 1) + Math.round((x * N) / 1000));
        if (cover[index] === 0 || rand() * 255 > cover[index]) continue;
        const greenMix = cover[index + 1] / 255;
        const y = getTerrainHeight(x - 500, 500 - n);
        if (y < 1.05) continue;
        const noise = fbm(x * 0.17, n * 0.17, 2);
        const width = (0.69 + rand() * 0.69) * (level === 1 ? 2 : level === 2 ? 1.44 : 1);
        const height = (0.21 + rand() * 0.39) * (1 + noise * 0.62) * (1 - cover[index + 2] / 430);
        unit.position.set(x - 500, y, 500 - n);
        unit.rotation.y = rand() * 6.28;
        // Wide distant clumps also appear close up. Taper them at the
        // shoulder so their leaning tips stay out of the travel lane.
        const verge = blocked(x - 1, n) || blocked(x + 1, n) || blocked(x, n - 1) || blocked(x, n + 1);
        const spread = verge ? Math.min(width, 0.67) : width;
        unit.scale.set(spread, verge ? height * 0.7 : height, spread);
        unit.updateMatrix();
        mesh.setMatrixAt(count, unit.matrix);
        tint.copy(straw).lerp(green, T.MathUtils.smoothstep(greenMix + 0.23 * noise, 0.22, 0.8));
        mesh.setColorAt(count++, tint.multiplyScalar(0.66 + 0.53 * rand()));
      }
      counts[level] = count;
    }
    slot.seed = seed;
    slot.level = target;
    // Recycled far tiles usually need fewer than a hundred instances.
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceColor.clearUpdateRanges();
    if (count) {
      mesh.instanceMatrix.addUpdateRange(0, count * 16);
      mesh.instanceColor.addUpdateRange(0, count * 3);
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  }
  return (camera, frustum) => {
    const pos = camera.position;
    const range = 69 + 64 * graphics.effects;
    const cx = pos.x + 500,
      cy = 500 - pos.z;
    frame++;
    for (let x = Math.max(0, Math.floor((cx - range) / size)) * size; x <= cx + range && x < 1000; x += size)
      for (
        let n = Math.max(0, Math.floor((cy - range) / size)) * size;
        n <= cy + range && n < 1000;
        n += size
      ) {
        const u = x + size / 2 - 500,
          v = 500 - n - size / 2;
        sphere.center.set(u, getTerrainHeight(u, v), v);
        const d = pos.distanceTo(sphere.center) - 17.7;
        if (d > range - 17 || !frustum.intersectsSphere(sphere)) continue;
        const key = x + 1001 * n;
        const slot = live.get(key) || acquire(key);
        const scale = 0.45 + 0.55 * graphics.effects;
        const level = d < 15 * scale ? 4 : d < 34 * scale ? 3 : d < 65 * scale ? 2 : 1;
        if (slot.level < level) fill(slot, x, n, level);
        slot.frame = frame;
        // Thin a seeded prefix gradually instead of swapping whole fields.
        const far =
          level === 4 ? 15 * scale : level === 3 ? 34 * scale : level === 2 ? 65 * scale : range - 17;
        const fade = T.MathUtils.smoothstep(d, far - (level === 4 ? 9 : 16), far);
        slot.mesh.count = Math.round(T.MathUtils.lerp(slot.counts[level], slot.counts[level - 1], fade));
        slot.mesh.visible = slot.mesh.count > 0;
      }
    live.forEach(retire);
  };
}
