import { ROAD_NETWORK, RIVER } from './routes.js';
import { trailDistance } from './hillRoad.js';
import { MathUtils } from 'three';
export const N = 400;
const step = 1000 / N,
  stride = N + 1;
const heights = new Float32Array(stride * stride);
const waterDistance = new Float32Array(heights.length);
const dryRoad = new Uint8Array(heights.length);
const blend = (a, b, t) => a + (b - a) * t;
const fade = (d, r, f) => 1 - MathUtils.smoothstep(d, r, r + f);
let ready = false;
let unbuilt;
export function restoreTerrain() {
  if (unbuilt) heights.set(unbuilt);
}

// Grid rows run north to south, with the same diagonal as Three.PlaneGeometry.
export function height(x, z) {
  const u = MathUtils.clamp((x + 500) / step, 0, N),
    v = MathUtils.clamp((z + 500) / step, 0, N);
  const i = Math.min(N - 1, Math.floor(u)),
    j = Math.min(N - 1, Math.floor(v));
  const a = j * stride + i,
    b = a + stride,
    du = u - i,
    dv = v - j;
  return du + dv <= 1
    ? heights[a] * (1 - du - dv) + heights[a + 1] * du + heights[b] * dv
    : heights[b + 1] * (du + dv - 1) + heights[b] * (1 - du) + heights[a + 1] * (1 - dv);
}
export function patch(cx, cy, w, d, fn) {
  for (
    let j = Math.max(0, Math.floor((1000 - cy - d) / step));
    j <= Math.min(N, Math.ceil((1000 - cy + d) / step));
    j++
  ) {
    for (
      let i = Math.max(0, Math.floor((cx - w) / step));
      i <= Math.min(N, Math.ceil((cx + w) / step));
      i++
    ) {
      const k = j * stride + i;
      heights[k] = fn(i * step - cx, 1000 - j * step - cy, heights[k], k);
    }
  }
}
export function level(x, y, w, d, h, f = 6, protect = true) {
  patch(x, y, w + f, d + f, (dx, dy, old, k) => {
    if (protect && (dryRoad[k] || waterDistance[k] < 10)) return old;
    return blend(old, h, fade(Math.max(Math.abs(dx) - w, Math.abs(dy) - d), 0, f));
  });
}
export function corridor(pts, r, fn) {
  const distances = new Map();
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay, a] = pts[i - 1],
      [bx, by, b] = pts[i],
      vx = bx - ax,
      vy = by - ay;
    patch((ax + bx) / 2, (ay + by) / 2, Math.abs(vx) / 2 + r, Math.abs(vy) / 2 + r, (x, y, old, k) => {
      const t = MathUtils.clamp(0.5 + (x * vx + y * vy) / (vx * vx + vy * vy), 0, 1);
      const d = Math.hypot(x + vx * (0.5 - t), y + vy * (0.5 - t));
      if (d < r && d < (distances.get(k)?.d ?? Infinity)) distances.set(k, { d, y: blend(a, b, t), i, t });
      return old;
    });
  }
  for (const [k, o] of distances) heights[k] = fn(o.d, o.y, heights[k], k, o.i, o.t);
}
export function prepareTerrain(sample) {
  if (ready) return;
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) heights[j * stride + i] = sample(i * step - 500, j * step - 500).y;
  waterDistance.fill(Infinity);
  // Aprons, stepped streets and station platforms.
  level(470, 176, 100, 12, 1.6, 14);
  for (const [n, h] of [
    [203, 2.6],
    [223, 5],
    [243, 7.6],
  ])
    level(474, n, 100, 9, h, 5);
  level(544, 532, 53, 49, 28, 18);
  level(451, 590, 158, 10, 28, 10);
  level(535, 467, 11, 10, 22.22, 7);
  level(544, 348, 43, 43, 9.5, 16);
  level(596, 345, 10, 10, 9.5, 4);
  level(142, 506, 9.6, 4.8, 10.4, 4);
  level(762, 637, 69, 94, 1.6, 36);
  level(152, 913, 17, 17, 121, 20);
  level(188, 928, 13, 13, 124, 14);
  level(162, 868, 17, 11, 104, 13);
  level(298, 196, 10, 9, 6.5, 12);
  level(154, 106, 6, 6, 6.5, 7);
  level(137, 94, 18, 14, 6.5, 6);
  patch(169, 87, 12, 6, (x, n, h) =>
    blend(h, Math.min(h, 6.4 - 0.47 * (x + 9)), fade(Math.abs(n), 3, 3) * fade(Math.abs(x), 9, 3)),
  );
  level(176, 87, 5, 5, -0.6, 2);
  // Set the quay floor and dredge two sheltered moorings.
  for (const x of [394, 550]) level(x, 166, 15, 12, 0.8, 6);
  level(394, 146, 14, 6, -4.2, 5);
  level(472, 137, 51, 14, -5.6, 10);
  for (const x of [448, 498]) level(x, 159, 5.6, 4.5, -0.52, 4);
  // Below the low piers the hull and swimmers need clear water up to the quay wall.
  for (const x of [448, 498]) level(x, 159, 5.6, 5.5, -2.32, 2.1);
  level(536, 170, 5.1, 5.1, 1.57, 2);
  level(411, 168, 3, 3, 0.8, 2);
  patch(544, 348, 44, 44, (x, y, h) => blend(h, 8.65, fade(Math.abs(Math.hypot(x, y) - 36.5), 2, 1.65)));
  for (const road of ROAD_NETWORK) {
    corridor(road.pts, Math.max(...road.widths) / 2 + 12, (d, y, h, k, i, t) => {
      const r = blend(road.widths[i - 1], road.widths[i], t) / 2;
      if (dryRoad[k]) return d < r + 3 ? Math.min(y - 0.12, h) : h;
      if (d < r + 3) dryRoad[k] = 1;
      return blend(h, y - 0.12, fade(d, r + 3, 9));
    });
  }
  // Cut a shallow bench across the steep side slope at the first dirt bend.
  // Keep the existing road decks and the surrounding hillside intact.
  patch(334, 204, 20, 18, (x, n, h, k) => {
    if (dryRoad[k]) return h;
    const edge = trailDistance(334 + x, 204 + n);
    const weight = fade(edge, 2.5, 4) * fade(Math.abs(x), 10, 9) * fade(Math.abs(n), 12, 6);
    const bed = Math.min(8.08, 5.93 + 0.161 * n - 0.033 * x);
    return blend(h, bed, weight);
  });
  // The water profile always wins at a crossing. Road decks span the cut.
  corridor(RIVER, 21, (d, y, h, k) => {
    waterDistance[k] = d;
    const bed = y - 1.25 + MathUtils.smoothstep(d, 3, 8) * 2.05;
    if (Math.floor(k / stride) * step > 840) return Math.min(h, bed);
    const target = blend(h, bed, fade(d, 8, 13));
    return dryRoad[k] ? Math.min(h, target) : target;
  });
  // Leave the front of the stair flights clear, even between grid vertices.
  patch(535, 470, 13, 12, (x, n, h, k) => {
    if (dryRoad[k]) return h;
    const grade = 22.16 + MathUtils.clamp((n + 6.3) / 10.9, 0, 1) * 4.52;
    return blend(h, Math.min(h, grade), fade(Math.abs(x), 10, 3) * fade(Math.abs(n), 7, 4));
  });
  unbuilt = heights.slice();
  ready = true;
}
