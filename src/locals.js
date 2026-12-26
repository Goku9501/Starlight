import * as T from 'three';

// Independent face, stature, build and palette profiles. The skin weights
// and bind transforms remain compatible with the shared locomotion solver.
const profiles = [
  [0.97, 1.06, 1.1, 0.93, 0.83, '#387887'],
  [1.04, 0.96, 0.92, 1.06, 0.57, '#587849'],
  [1.03, 1.04, 1.01, 0.93, 0.66, '#c85632'],
  [0.96, 1.1, 1.09, 0.97, 0.82, '#2e536f'],
  [0.94, 1, 0.94, 1.05, 0.63, '#a35e3a'],
  [0.975, 1.07, 1.04, 0.94, 0.94, '#b86345'],
  [1.055, 0.95, 0.89, 1.09, 0.68, '#456884'],
];
export function individualize(root, index) {
  const [height, build, jaw, length, tone, fabric] = profiles[index];
  const color = new T.Color(),
    dye = new T.Color(fabric);
  root.updateWorldMatrix(true, true);
  const origin = root.getObjectByName('Head').getWorldPosition(new T.Vector3());
  root.worldToLocal(origin);
  const center = origin.y + 0.11;
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry;
    const { position: p, color: c, skinIndex: j } = g.attributes;
    if (!c) return;
    const head = o.skeleton.bones.findIndex((b) => b.name === 'Head');
    const recolored = c.clone(),
      sculpt = p.clone();
    for (let k = 0; k < c.count; k++) {
      const y = p.getY(k),
        x = p.getX(k),
        z = p.getZ(k);
      const face = j.getX(k) === head;
      color.fromBufferAttribute(c, k);
      if (face) {
        const cheek = Math.exp(-(((y - center + 0.03) / 0.072) ** 2));
        sculpt.setXYZ(
          k,
          origin.x + (x - origin.x) * (1 + (jaw - 1) * (0.42 + 0.58 * cheek)),
          center + (y - center) * length,
          z + (z > 0.05 ? cheek * (jaw - 1) * 0.041 : 0),
        );
      }
      if (color.r > color.g && color.g > color.b && color.r > 0.28 && color.g > 0.114) {
        color.multiplyScalar(tone);
      } else if (!face && y > 0.35 * height) {
        const lum = 0.3 * color.r + 0.6 * color.g + 0.1 * color.b;
        color.lerp(dye, 0.62).multiplyScalar(0.18 + lum * 2.25);
      }
      recolored.setXYZ(k, color.r, color.g, color.b);
    }
    const outfit = new T.BufferGeometry();
    for (const [key, a] of Object.entries(g.attributes))
      outfit.setAttribute(key, key === 'color' ? recolored : key === 'position' ? sculpt : a);
    outfit.setIndex(g.index);
    o.geometry = outfit;
  });
  root.scale.set(build, height, 0.5 * (build + height));
}
