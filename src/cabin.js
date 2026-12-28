import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Measured in the local axes of the original vehicle meshes (+Z forward).
// Door bounds: inset, sill, lintel, rear, hinge, outside skin, handle height.
export const cabins = {
  V01: {
    seat: [0.46, 1.05, 1.12],
    roof: 2.06,
    control: [0.46, 1.34, 1.44, 0.18],
    rim: [4],
    door: [0.785, 0.64, 2.01, 0.72, 1.64, 0.936, 1.24],
    panels: [0, 1, 2, 3, 4, 6, 8, 9],
  },
  V02: {
    seat: [0.28, 0.5, -0.115],
    roof: 1.28,
    control: [0.28, 0.855, 0.17, 0.15],
    rim: [3],
    door: [0.47, 0.31, 1.24, -0.39, 0.334, 0.7, 0.733],
    panels: [0, 1, 3, 5, 6, 11],
  },
  V03: {
    seat: [0, 0.746, 0.29],
    roof: 1.49,
    control: [0, 0.97, 0.683, 0.235],
    rim: [5, 9],
    bar: true,
    door: [0.435, 0.43, 1.48, 0.128, 0.828, 0.56, 0.872],
    panels: [0, 7, 8, 9],
  },
  V04: {
    seat: [0.46, 1.534, 0.69],
    roof: 2.58,
    control: [0.46, 1.88, 1.095, 0.185],
    rim: [],
    door: [0.886, 1.08, 2.51, 0.388, 1.304, 1, 1.67],
    panels: [0, 1, 2, 4],
  },
  V05: { seat: [0.25, 0.5, -0.16], roof: 1.4, control: [0.25, 0.79, 0.359, 0.15], rim: [5, 6] },
  V06: {
    seat: [0, 0.956, 0.94],
    roof: 1.94,
    control: [0, 1.22, 1.38, 0.224],
    rim: [3],
    door: [-0.41, 0.4, 2.57, -0.035, 0.207, 0.12, 1.12],
    panels: [7, 8, 9],
    boat: true,
  },
};

const leather = new T.MeshStandardMaterial({ color: 0x282529, roughness: 0.75 });
const chrome = new T.MeshStandardMaterial({ color: 0xbcb7a7, metalness: 0.46, roughness: 0.32 });
const wood = new T.MeshStandardMaterial({ color: 0xad5929 });
const cube = new T.BoxGeometry();
function part(parent, geo, mat, x, y, z, w = 1, h = 1, d = 1) {
  const o = new T.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.scale.set(w, h, d);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}

// Clip against the jambs, preserving normals, UVs and vertex colors. Cutting
// whole triangles by centroid leaves holes in the van's long side panels.
function splitPanel(source, bounds, sign, boat) {
  const [inset, lo, hi, back, front] = bounds;
  const planes = boat
    ? [
        [0, 1, 0.41],
        [0, -1, 0.41],
      ]
    : [[0, sign, -inset]];
  planes.push([1, 1, -lo], [1, -1, hi], [2, 1, -back], [2, -1, front]);
  const attrs = Object.entries(source.attributes).sort(([a], [b]) =>
    a === 'position' ? -1 : b === 'position' ? 1 : 0,
  );
  const outputs = [[], []],
    ix = source.index.array,
    p = source.attributes.position;
  const vertex = (i) =>
    attrs.flatMap(([, a]) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  function fan(poly, dst) {
    for (let k = 2; k < poly.length; k++) dst.push(...poly[0], ...poly[k - 1], ...poly[k]);
  }
  // Keep untouched body triangles indexed, including fine hardware.
  const outside = [];
  for (let i = 0; i < ix.length; i += 3) {
    const tri = [ix[i], ix[i + 1], ix[i + 2]];
    if (planes.some(([axis, s, c]) => tri.every((j) => s * p.getComponent(j, axis) + c < 0))) {
      outside.push(...tri);
      continue;
    }
    let poly = tri.map(vertex);
    for (const [axis, s, c] of planes) {
      if (!poly.length) break;
      const inside = [],
        out = [];
      let a = poly.at(-1),
        u = a[axis] * s + c;
      for (const b of poly) {
        const v = b[axis] * s + c;
        if (u >= 0 !== v >= 0) {
          const mid = a.map((x, j) => T.MathUtils.lerp(x, b[j], u / (u - v)));
          inside.push(mid);
          out.push(mid);
        }
        (v >= 0 ? inside : out).push(b);
        a = b;
        u = v;
      }
      fan(out, outputs[0]);
      poly = inside;
    }
    fan(poly, outputs[1]);
  }
  if (!outputs[1].length) return;
  const stride = attrs.reduce((s, [, a]) => s + a.itemSize, 0);
  return outputs.map((data, k) => {
    const g = new T.BufferGeometry(),
      count = data.length / stride,
      base = k ? 0 : p.count;
    let off = 0;
    for (const [name, a] of attrs) {
      const size = a.itemSize,
        attr = new T.Float32BufferAttribute(new Float32Array((base + count) * size), size);
      for (let i = 0; i < base; i++)
        for (let j = 0; j < size; j++) attr.setComponent(i, j, a.getComponent(i, j));
      for (let i = 0; i < count; i++)
        for (let j = 0; j < size; j++) attr.setComponent(i + base, j, data[i * stride + off + j]);
      g.setAttribute(name, attr);
      off += size;
    }
    if (!k) g.setIndex(outside.concat(Array.from({ length: count }, (_, i) => base + i)));
    return g;
  });
}

export function installCabin(model, type) {
  const spec = cabins[type],
    meshes = [];
  model.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  // Lift the aft awning, wheelhouse and connected stays together. Leave
  // the hull, wheel and sill fixed, extending the uprights above the wheel.
  if (spec.boat)
    for (const mesh of meshes) {
      const g = mesh.geometry.clone(),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        p.setY(i, y + 0.71 * T.MathUtils.smoothstep(y, 1.47, 1.8));
      }
      g.computeBoundingBox();
      g.computeBoundingSphere();
      mesh.geometry = g;
    }
  if (spec.boat) {
    // The original vessel is open below the canopy. Fit a continuous
    // non-slip sole and cut the central passage through the transom rails.
    const planks = [];
    for (let j = 0; j < 19; j++) {
      const p = new T.BoxGeometry(1.74, 0.101, 0.185);
      p.translate(0, 0.456, -3.59 + j * 0.189);
      planks.push(p);
    }
    const sole = new T.Mesh(mergeGeometries(planks), wood);
    sole.castShadow = sole.receiveShadow = true;
    model.add(sole);
    for (const p of planks) p.dispose();
    for (const i of [3, 14]) {
      const mesh = meshes[i];
      if (!mesh) continue;
      const g = mesh.geometry,
        p = g.attributes.position,
        idx = g.index.array,
        keep = [];
      for (let k = 0; k < idx.length; k += 3) {
        const tri = [idx[k], idx[k + 1], idx[k + 2]];
        if (
          tri.every((j) => p.getZ(j) < -3.18 && p.getY(j) > 0.55) &&
          Math.min(...tri.map((j) => p.getX(j))) < 0.45 &&
          Math.max(...tri.map((j) => p.getX(j))) > -0.6
        )
          continue;
        keep.push(...tri);
      }
      g.setIndex(keep);
    }
  }
  const [cx, cy, cz, r] = spec.control;
  const steering = new T.Group(),
    column = new T.Group();
  steering.name = 'Articulated steering';
  column.add(steering);
  model.add(column);
  column.position.set(cx, cy, cz);
  column.rotation.x = spec.bar || spec.boat ? 0 : -0.34;
  // Retire the original fixed rim only. Leave its steering column in place.
  for (const i of spec.rim) {
    const mesh = meshes[i];
    if (!mesh) continue;
    const g = mesh.geometry,
      p = g.attributes.position,
      ix = g.index.array,
      body = [];
    const onRim = (j) =>
      Math.abs(p.getX(j) - cx) < r + 0.026 &&
      Math.abs(p.getY(j) - cy) < (spec.bar ? 0.045 : r + 0.024) &&
      Math.abs(p.getZ(j) - cz) < (spec.boat ? 0.026 : spec.bar ? 0.046 : r * 0.62);
    for (let j = 0; j < ix.length; j += 3)
      if (!onRim(ix[j]) || !onRim(ix[j + 1]) || !onRim(ix[j + 2])) body.push(ix[j], ix[j + 1], ix[j + 2]);
    if (body.length !== ix.length) {
      const cut = new T.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) cut.setAttribute(name, a);
      cut.setIndex(body);
      mesh.geometry = cut;
    }
  }
  if (spec.bar) {
    part(steering, cube, chrome, 0, 0, 0, r * 2, 0.025, 0.025);
    const gripsGeo = mergeGeometries(
      [-1, 1].map((s) => new T.BoxGeometry(0.103, 0.037, 0.043).translate(s * r, 0, 0)),
    );
    part(steering, gripsGeo, leather, 0, 0, 0);
  } else {
    const rimGeo = new T.TorusGeometry(r, 0.014, 8, 40);
    const hubGeo = new T.CylinderGeometry(0.044, 0.043, 0.047, 12).rotateX(Math.PI / 2);
    const wheelGeo = mergeGeometries([rimGeo, hubGeo]);
    rimGeo.dispose();
    hubGeo.dispose();
    part(steering, wheelGeo, spec.boat ? wood : leather, 0, 0, 0);
    const spokes = [0, Math.PI, -Math.PI / 2].map((a) => {
      const g = new T.BoxGeometry(r, 0.018, 0.018);
      g.rotateZ(a);
      g.translate(r * 0.5 * Math.cos(a), r * 0.5 * Math.sin(a), 0);
      return g;
    });
    part(steering, mergeGeometries(spokes), chrome, 0, 0, 0);
    for (const g of spokes) g.dispose();
  }
  const shaft = part(model, cube, leather, cx, cy, cz, 0.043, 0.043, 0.2);
  const anchor = new T.Vector3(cx, cy - 0.066, cz + 0.15);
  function fit(center, radius) {
    column.position.copy(center);
    steering.scale.setScalar(radius / r);
    shaft.position.copy(center).lerp(anchor, 0.5);
    shaft.scale.z = center.distanceTo(anchor);
    shaft.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), anchor.clone().sub(center).normalize());
  }
  fit(column.position, r);
  const grips = [-1, 1].map((s) => {
    const hand = new T.Object3D();
    hand.name = s < 0 ? 'Right grip' : 'Left grip';
    hand.position.set(s * r, 0, 0);
    steering.add(hand);
    return hand;
  });
  function turn(value) {
    if (spec.bar) steering.rotation.y = value * 0.34;
    else steering.rotation.z = value * 0.74;
  }
  const doors = new Map();
  function doorFor(sign) {
    if (!spec.door) return null;
    if (doors.has(sign)) return doors.get(sign);
    const [inset, lo, hi, back, front, skin, handleY] = spec.door;
    const hinge = new T.Group(),
      parts = [];
    hinge.name = 'Cabin door';
    if (spec.boat) hinge.position.set(-0.41, 0, 0.12);
    else hinge.position.set(sign * skin, 0, front);
    for (const i of spec.panels) {
      const mesh = meshes[i];
      if (!mesh) continue;
      const pieces = splitPanel(mesh.geometry, spec.door, sign, spec.boat);
      if (!pieces) continue;
      const [fixed, swing] = pieces;
      const sheet = part(hinge, swing, mesh.material, 0, 0, 0);
      sheet.position.copy(hinge.position).negate();
      parts.push({ mesh, original: mesh.geometry, fixed });
    }
    const handle = spec.boat
      ? part(hinge, cube, chrome, 0.72, handleY, -0.064, 0.042, 0.144, 0.049)
      : part(hinge, cube, chrome, sign * 0.016, handleY, back - front + 0.165, 0.055, 0.038, 0.157);
    if (!spec.boat) {
      part(
        hinge,
        cube,
        leather,
        -sign * (skin - inset) * 0.48,
        (lo + handleY) / 2,
        (back - front) / 2,
        0.032,
        handleY - lo,
        front - back - 0.03,
      );
    }
    const door = {
      dispose() {
        for (const p of parts) p.fixed.dispose();
        for (const o of hinge.children) if (o.geometry !== cube) o.geometry.dispose();
      },
      hinge,
      handle,
      open(f, reaching = false) {
        if ((f > 0 || reaching) && !hinge.parent) {
          for (const p of parts) p.mesh.geometry = p.fixed;
          model.add(hinge);
        }
        hinge.rotation.y = (spec.boat ? 1 : -sign) * f * 1.18;
        if (!reaching && f <= 0 && hinge.parent) {
          hinge.removeFromParent();
          for (const p of parts) p.mesh.geometry = p.original;
        }
      },
    };
    doors.set(sign, door);
    return door;
  }
  // The cut door caches both halves of the closed panel. Regenerate
  // them after a crash or repair so opening the door cannot undo either.
  function invalidateDoors() {
    for (const door of doors.values()) {
      door.open(0);
      door.dispose();
    }
    doors.clear();
  }
  return { spec, doorFor, fit, turn, grips, column, panels: meshes, invalidateDoors };
}
