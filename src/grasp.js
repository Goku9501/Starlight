import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The supplied skeletons end at the wrist. Keep the open hand on foot and
// use a closed hand around the steering rim as the wrist finishes its reach.
// Palm, fingertips (including fingerless gloves) in the cast's vertex palette.
const palette = [
  [0xde9669],
  [0x905138],
  [0xdf9971],
  [0x62422a],
  [0xc1784d],
  [0xda986e],
  [0xffba91],
  [0x554738, 0xd99970],
  [0xc98a63],
  [0x554738, 0xe7a981],
  [0xc07a4f],
  [0x554738, 0xba7249],
  [0xdc9768],
  [0xaa8e53],
  [0xc6885c],
  [0xd79266],
  [0xdea580],
  [0xbf815c],
];
const shapes = new Map(),
  sleeves = new WeakMap();
const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 });

// Only change the index buffer. The original attributes are shared with
// the walking pose. Leave any triangles blending into the sleeve intact.
export function withoutHands(mesh, seated, mask) {
  if (!mask) return seated;
  if (!sleeves.has(seated)) sleeves.set(seated, []);
  const variants = sleeves.get(seated);
  if (variants[mask]) return variants[mask];
  const wrist = mesh.skeleton.bones.map((b) => (b.name === 'Wrist_R' ? 1 : b.name === 'Wrist_L' ? 2 : 0));
  const { skinIndex, skinWeight } = seated.attributes;
  const cut = (i) => skinWeight.getX(i) > 0.99 && wrist[skinIndex.getX(i)] & mask;
  const ix = seated.index.array,
    n = Math.min(ix.length, seated.drawRange.count),
    keep = [];
  for (let i = 0; i < n; i += 3) {
    if (cut(ix[i]) && cut(ix[i + 1]) && cut(ix[i + 2])) continue;
    keep.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  if (keep.length === n) return (variants[mask] = seated);
  const geo = new T.BufferGeometry();
  for (const [k, a] of Object.entries(seated.attributes)) geo.setAttribute(k, a);
  geo.setIndex(keep);
  return (variants[mask] = geo);
}

function sculpt(id, side, length, open = false) {
  const [palm, tips = palm] = palette[Number(id.slice(1)) - 1];
  const pieces = [];
  function paint(g, c) {
    const rgb = new T.Color(c),
      colors = new Float32Array(3 * g.attributes.position.count);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    pieces.push(g);
  }
  function pad(x, y, z, a, b, c, tint = palm) {
    const g = new T.SphereGeometry(1, 12, 8);
    g.scale(a, b, c).translate(x * side, y, z);
    paint(g, tint);
  }
  // Millimetres about the steering grip. The wrist lies behind the grip.
  function digit(points, r, color) {
    const path = points.map(([x, y, z]) => new T.Vector3(side * x, y, z));
    paint(new T.TubeGeometry(new T.CatmullRomCurve3(path), 10, r, 8, false), color);
    pad(...points.at(-1), r, r, r, color);
  }
  const l = length * 1000;
  pad(0, 0, -l, 30, 31, 30);
  pad(10, 0, -l * 0.55, 23, 36, l * 0.62);
  pad(21, 0, -7, 14, 37, 25);
  for (let i = 0; i < 4; i++) {
    const y = 25.5 - i * 17,
      z = [20, 23, 21, 18][i];
    digit(
      [
        [24, y, -9],
        [23, y, 10],
        open ? [21, y * 1.04, 28] : [9, y, z],
        open ? [17, y * 1.07, 45] : [-12, y, z - 1],
        open ? [10, y * 1.11, 32 + z] : [-20, y, 8],
      ],
      8.35,
      tips,
    );
  }
  digit(
    [
      [-3, 18, -l * 0.65],
      [-18, 30, -25],
      open ? [-26, 34, -5] : [-21, 31, -6],
      open ? [-29, 34, 12] : [-15, 29, 12],
    ],
    10.8,
    palm,
  );
  return mergeGeometries(pieces).scale(0.001, 0.001, 0.001);
}

export function closedHand(id, side, marker) {
  const key = id + '/' + side;
  if (!shapes.has(key)) {
    const closed = sculpt(id, side, marker.position.length());
    const open = sculpt(id, side, marker.position.length(), true);
    // Matching topology lets each hand roll its fingers around the rim
    // independently while the arm tracks the steering column.
    for (const attribute of ['position', 'normal'])
      closed.morphAttributes[attribute] = [open.attributes[attribute]];
    shapes.set(key, closed);
  }
  const hand = new T.Mesh(shapes.get(key), material);
  hand.name = 'Curled grip';
  hand.castShadow = true;
  hand.visible = false;
  marker.add(hand);
  const forward = marker.position.clone().normalize();
  const basis = new T.Matrix4(),
    x = new T.Vector3(),
    y = new T.Vector3();
  const inv = new T.Quaternion(),
    grip = new T.Quaternion();
  return (target, bar, gripWeight = 1) => {
    hand.morphTargetInfluences[0] = 1 - gripWeight;
    hand.visible = !!target;
    if (!target) return;
    // The wheel tangent rotates under both hands. The trike uses a
    // transverse grip instead. Keep the base attached to the wrist.
    marker.getWorldQuaternion(inv).invert();
    target.getWorldQuaternion(grip);
    y.set(bar ? -side : 0, bar ? 0 : 1, 0)
      .applyQuaternion(grip)
      .applyQuaternion(inv);
    x.crossVectors(y, forward).normalize();
    y.crossVectors(forward, x);
    hand.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, forward));
  };
}
