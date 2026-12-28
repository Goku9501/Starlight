import * as T from 'three';

// Local axle centres measured on the five GLBs. Several models combine
// wheels and bodywork under one material, including the buggy's spare.
const hubs = {
  V01: [0.86, 0.44, [1.38, -1.32], [2, 4, 6, 12, 13]],
  V02: [0.51, 0.285, [0.94, -0.94], [2, 3, 10, 15, 16]],
  V03: [0.54, 0.235, [1.043, -0.847], [1, 4, 5]],
  V04: [1, 0.56, [1.96, -1.06, -2.32], [2, 9, 11]],
  V05: [0.78, 0.34, [1.02, -1.1], [0, 5, 6, 8, 9]],
};

export function installWheels(model, type) {
  if (!hubs[type]) return null;
  const [track, radius, axles, parts] = hubs[type];
  const width = { V01: 0.2, V02: 0.165, V03: 0.09, V04: 0.2, V05: 0.128 }[type];
  const wheels = [];
  for (const z of axles) {
    for (const x of type === 'V03' && z > 0 ? [0] : [-track, track]) {
      const pivot = new T.Group();
      pivot.name = 'Wheel';
      pivot.position.set(x, radius, z);
      pivot.rotation.order = 'YXZ';
      model.add(pivot);
      wheels.push(pivot);
    }
  }
  const meshes = [];
  model.traverse((o) => {
    if (o.isMesh) meshes.push(o);
  });
  // Partition index buffers once, leaving shared vertex data untouched.
  for (const part of parts) {
    const mesh = meshes[part];
    if (!mesh) continue;
    const geo = mesh.geometry,
      pos = geo.attributes.position,
      ix = geo.index.array;
    const pieces = wheels.map(() => []),
      body = [];
    const inside = (j, p) =>
      Math.abs(pos.getX(j) - p.x) <= width &&
      Math.hypot(pos.getY(j) - p.y, pos.getZ(j) - p.z) <= radius * 1.04;
    for (let i = 0; i < ix.length; i += 3) {
      const a = ix[i],
        b = ix[i + 1],
        c = ix[i + 2];
      const k = wheels.findIndex(({ position: p }) => inside(a, p) && inside(b, p) && inside(c, p));
      (k < 0 ? body : pieces[k]).push(a, b, c);
    }
    const subset = (indices) => {
      const g = new T.BufferGeometry();
      for (const [name, attribute] of Object.entries(geo.attributes)) g.setAttribute(name, attribute);
      g.setIndex(indices);
      return g;
    };
    if (body.length) mesh.geometry = subset(body);
    else mesh.visible = false;
    pieces.forEach((indices, i) => {
      if (!indices.length) return;
      const piece = new T.Mesh(subset(indices), mesh.material);
      piece.position.copy(wheels[i].position).negate();
      piece.castShadow = piece.receiveShadow = true;
      wheels[i].add(piece);
    });
  }
  const front = axles[0];
  const rear = -axles.slice(1).reduce((sum, z) => sum + z, 0) / (axles.length - 1);
  const wheelbase = front + rear;
  return {
    wheels,
    radius,
    width,
    front,
    rear,
    wheelbase,
    advance(distance, steer, yawDelta = 0, lateral = 0, rearLocked = false) {
      // Ackermann geometry and a separate rolling distance for each wheel.
      const curvature = Math.tan(steer) / wheelbase;
      for (const wheel of wheels) {
        const { x, z } = wheel.position;
        const angle = z > 0 ? Math.atan2(wheelbase * curvature, 1 - x * curvature) : 0;
        wheel.rotation.y = angle;
        const travel =
          (distance - x * yawDelta) * Math.cos(angle) + (lateral + z * yawDelta) * Math.sin(angle);
        if (!rearLocked || z > 0) wheel.rotation.x = (wheel.rotation.x + travel / radius) % (2 * Math.PI);
      }
    },
  };
}
