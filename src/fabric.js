import * as T from 'three';

const cache = new WeakMap();
const { clamp, lerp, smoothstep } = T.MathUtils;
const empty = () => {};

// Garments share a waist but span two independent legs. Follow the swept
// thigh and shin axes instead of skinning an entire skirt to the chest.
// The index spans in the GLB include embroidery and edging, never props.
export function fitFabric(model) {
  if (cache.has(model)) return cache.get(model);
  let cloth;
  model.traverse((o) => {
    if (o.isSkinnedMesh && o.material.userData.drape) cloth = o;
  });
  if (!cloth) {
    cache.set(model, empty);
    return empty;
  }
  const [first, end] = cloth.material.userData.drape;
  const g = cloth.geometry,
    geo = new T.BufferGeometry();
  const pelvis = model.getObjectByName('Pelvis');
  const unit = pelvis.position.y / 0.913;
  const { position: rest, normal: bind } = g.attributes;
  if (!(first >= 0 && end > first && end <= rest.count)) throw Error('Invalid fabric range');
  // The player, the resident and the traffic driver can all be drawn
  // together. Never edit vertex buffers shared with another instance.
  for (const [key, attr] of Object.entries(g.attributes))
    geo.setAttribute(
      key,
      ['position', 'normal', 'skinIndex', 'skinWeight'].includes(key) ? attr.clone() : attr,
    );
  geo.setIndex(g.index);
  const { position: p, normal: n, skinIndex, skinWeight } = geo.attributes;
  const joint = cloth.skeleton.bones.indexOf(pelvis);
  p.setUsage(T.DynamicDrawUsage);
  n.setUsage(T.DynamicDrawUsage);
  const rows = Array.from({ length: 85 }, () => []);
  for (let i = first; i < end; i++) {
    skinIndex.setXYZW(i, joint, 0, 0, 0);
    skinWeight.setXYZW(i, 1, 0, 0, 0);
    const drop = 0.913 - rest.getY(i) / unit;
    const blend = clamp((rest.getX(i) / unit + 0.14) / 0.28, 0, 1);
    const row = clamp(Math.floor(drop * 100) + 12, 0, rows.length - 2);
    rows[row].push({ i, blend, frac: clamp(drop * 100 + 12 - row, 0, 1) });
  }
  cloth.geometry = geo;
  function leg(suffix) {
    const hip = model.getObjectByName('Hip' + suffix),
      knee = model.getObjectByName('Knee' + suffix);
    return { hip, knee, thigh: new T.Vector3(), shin: new T.Vector3(), q: new T.Quaternion() };
  }
  const legs = [leg('_R'), leg('_L')];
  const profile = rows.map(() => ({}));
  let carry = 0;
  function update(dt, seated = 0) {
    const [right, left] = legs;
    const compression = Math.max(0, 0.913 * unit - pelvis.position.y);
    for (const leg of legs) {
      leg.thigh.set(0, -1, 0).applyQuaternion(leg.hip.quaternion);
      leg.shin
        .set(0, -1, 0)
        .applyQuaternion(leg.q.multiplyQuaternions(leg.hip.quaternion, leg.knee.quaternion));
    }
    carry = T.MathUtils.damp(carry, (left.thigh.z + right.thigh.z) * 0.5, 11, dt);
    // A cross-section every centimetre. The lap rolls over the knee
    // when seated, with a flatter front to leave space below the rim.
    for (let k = 0; k < rows.length; k++) {
      const h = (k - 12) * 0.01,
        q = profile[k];
      const thigh = clamp(h, 0, 0.406),
        shin = Math.max(0, h - 0.406);
      const side = smoothstep(h, 0, 0.18);
      const hem = smoothstep(h, 0.04, 0.56);
      const mix = smoothstep(h, 0.32, 0.48);
      const pitch =
        clamp(
          Math.atan2(
            lerp(right.thigh.z + left.thigh.z, right.shin.z + left.shin.z, mix),
            -lerp(right.thigh.y + left.thigh.y, right.shin.y + left.shin.y, mix),
          ),
          -0.75,
          1.63,
        ) *
        smoothstep(h, -0.08, 0.17) *
        // A loose hem hangs under gravity instead of following the
        // full shin angle on toe-off. Retain the seated lap fold.
        (1 - 0.71 * smoothstep(h, 0.34, 0.63) * (1 - seated));
      q.c = Math.cos(pitch);
      q.s = Math.sin(pitch);
      q.ry = thigh * (right.thigh.y + 1) + shin * (right.shin.y + 1);
      q.ly = thigh * (left.thigh.y + 1) + shin * (left.shin.y + 1);
      // Distribute the high knee's pull across the long hem so it does
      // not fold into a point on stairs or during a sprint.
      const tension = smoothstep(h, 0.32, 0.63) * (1 - seated);
      const pull = (q.ly - q.ry) * 0.25 * tension;
      q.ry += pull;
      q.ly -= pull;
      q.rz = thigh * right.thigh.z + shin * right.shin.z;
      q.lz = thigh * left.thigh.z + shin * left.shin.z;
      const separation = Math.abs(q.rz - q.lz);
      q.extra = (separation * 0.21 + 0.014 * side) * (1 - seated);
      q.sway = hem * 0.045 * (carry - (left.thigh.z + right.thigh.z) * 0.5) * (1 - seated);
      q.width = 1 + side * (Math.abs(left.thigh.x - right.thigh.x) * 0.85 + 0.038);
      q.depth = 1 - seated * side * lerp(0.18, 0.59, hem);
    }
    for (let k = 0; k < rows.length - 1; k++) {
      const a = profile[k],
        b = profile[k + 1];
      for (const { i, blend, frac: f } of rows[k]) {
        const c = lerp(a.c, b.c, f),
          s = lerp(a.s, b.s, f),
          z = rest.getZ(i);
        const rise = lerp(lerp(a.ry, a.ly, blend), lerp(b.ry, b.ly, blend), f);
        const shift = lerp(lerp(a.rz, a.lz, blend), lerp(b.rz, b.lz, blend), f);
        const radius =
          z * lerp(a.depth, b.depth, f) + clamp(z / (0.135 * unit), -1, 1) * lerp(a.extra, b.extra, f) * unit;
        const height = rest.getY(i) + unit * rise + s * radius;
        // Softly lift folds approaching the floor during a hard landing.
        const clear = height - compression;
        const lift = (1 - seated) * (clear < 0.12 * unit ? (0.12 * unit - clear) ** 2 / (0.24 * unit) : 0);
        p.setXYZ(
          i,
          rest.getX(i) * lerp(a.width, b.width, f),
          height + lift,
          unit * (shift + lerp(a.sway, b.sway, f)) + c * radius,
        );
        n.setXYZ(i, bind.getX(i), c * bind.getY(i) + s * bind.getZ(i), c * bind.getZ(i) - s * bind.getY(i));
      }
    }
    for (const attr of [p, n]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(first * 3, (end - first) * 3);
      attr.needsUpdate = true;
    }
  }
  cache.set(model, update);
  return update;
}
