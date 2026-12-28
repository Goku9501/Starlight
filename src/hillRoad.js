// West Harbor Boulevard. Coordinates here are map metres east and north.
import { CatmullRomCurve3, MathUtils, Vector3 } from 'three';

export function hillWeight(x, z) {
  const edge = Math.max(Math.abs(x + 154) - 29, Math.abs(z - 294) - 28);
  return 1 - MathUtils.smoothstep(edge, 0, 18);
}

const route = [
  [362, 189],
  [354, 194.5],
  [344, 198.5],
  [334, 204],
  [331, 212],
  [337, 219],
  [346, 221],
  [358, 220],
  [365, 224],
  [360, 231],
  [348, 233],
  [337, 234],
  [327, 232],
  [321, 230],
];
export const hillPath = new CatmullRomCurve3(route.map(([x, n]) => new Vector3(x, 0, n))).getSpacedPoints(
  144,
);

export function puddle(x, n) {
  return ((x - 346) / 3.25) ** 2 + ((n - 221) / 1.55) ** 2 < 1;
}

// Return the distance to the centre of the cart track. Used when planting
// the verge and for deciding when tire contacts should kick up dust.
export function trailDistance(x, n) {
  if (x < 317 || x > 370 || n < 185 || n > 239) return Infinity;
  let nearest = Infinity;
  for (let i = 1; i < hillPath.length; i++) {
    const a = hillPath[i - 1],
      b = hillPath[i],
      dx = b.x - a.x,
      dn = b.z - a.z;
    const t = MathUtils.clamp(((x - a.x) * dx + (n - a.z) * dn) / (dx * dx + dn * dn), 0, 1);
    nearest = Math.min(nearest, (x - a.x - dx * t) ** 2 + (n - a.z - dn * t) ** 2);
  }
  return Math.sqrt(nearest);
}
