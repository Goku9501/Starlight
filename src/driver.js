import { fitFabric } from './fabric.js';
import * as T from 'three';
import { closedHand, withoutHands } from './grasp.js';

const { smoothstep, lerp, clamp } = T.MathUtils;
const vec = () => new T.Vector3();
// Held props in the original six character files predate the seatCount
// metadata on C07–C18. These are triangle-aligned ranges, by material.
const stow = {
  C01: [[[191700, 228660]], [[5412, 6762]]],
  C02: [
    [
      [180600, 181488],
      [193608, 231852],
    ],
    [[10884, 19284]],
  ],
  C03: [[[196260, 248460]], [[6468, 11292]]],
  C05: [[[185352, 215574]], [[8124, 16482]], [[0, 6552]]],
};
const reduced = new WeakMap();
function seatedGeometry(mesh, id) {
  const g = mesh.geometry,
    count = mesh.material.userData.seatCount;
  const ranges = stow[id]?.[Number(mesh.material.name.split('_').at(-1))];
  if (!ranges && (count == null || count >= g.index.count)) return g;
  if (reduced.has(g)) return reduced.get(g);
  const result = new T.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) result.setAttribute(name, a);
  if (ranges)
    result.setIndex(
      new T.BufferAttribute(
        g.index.array.filter((_, i) => !ranges.some(([a, b]) => i >= a && i < b)),
        1,
      ),
    );
  else {
    result.setIndex(g.index);
    result.setDrawRange(0, count);
  }
  reduced.set(g, result);
  return result;
}

// Average the actual skinned palm vertices between the cuff and fingertips.
// The cast includes bent, raised, open and carrying hands in the rest pose.
function palmOffset(parts, wrist) {
  const center = wrist.getWorldPosition(vec()),
    offset = vec(),
    point = vec();
  let count = 0;
  for (const { mesh, seated } of parts) {
    const j = mesh.skeleton.bones.indexOf(wrist);
    const { position, skinIndex, skinWeight } = seated.attributes;
    const seen = new Uint8Array(position.count);
    for (let k = 0; k < Math.min(seated.index.count, seated.drawRange.count); k++) {
      const i = seated.index.array[k];
      if (seen[i] || skinIndex.getX(i) !== j || skinWeight.getX(i) < 0.65) continue;
      seen[i] = 1;
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).sub(center);
      if (point.lengthSq() > 0.00064 && point.lengthSq() < 0.0106) {
        offset.add(point);
        count++;
      }
    }
  }
  if (!count) return new T.Vector3(0, -0.053, 0);
  return offset
    .multiplyScalar(1 / count)
    .applyQuaternion(wrist.getWorldQuaternion(new T.Quaternion()).invert());
}

// Two-bone IK in shoulder-parent space. Resolve the elbow on the
// shoulder-to-grip sphere intersection, then align the palm to the forearm.
function armFor(model, parts, sign, id) {
  const joint = (name) => model.getObjectByName(name + (sign > 0 ? '_L' : '_R'));
  const shoulder = joint('Shoulder'),
    elbow = joint('Elbow'),
    wrist = joint('Wrist');
  const palm = palmOffset(parts, wrist);
  const marker = new T.Object3D();
  marker.name = sign > 0 ? 'Left palm' : 'Right palm';
  marker.position.copy(palm);
  wrist.add(marker);
  const a = elbow.position.length(),
    b = wrist.position.length() + palm.length();
  const upper = elbow.position.clone().normalize(),
    lower = wrist.position.clone().normalize();
  const hand = new T.Quaternion().setFromUnitVectors(palm.clone().normalize(), lower);
  const ray = vec(),
    pole = vec(),
    fore = vec(),
    q = new T.Quaternion(),
    r = new T.Quaternion(),
    inverse = new T.Quaternion();
  function reach(target, weight) {
    if (weight <= 0) return;
    target.getWorldPosition(ray);
    shoulder.parent.worldToLocal(ray).sub(shoulder.position);
    const d = clamp(ray.length(), Math.abs(a - b) + 0.001, a + b - 0.0001);
    ray.normalize();
    const along = (a * a + d * d - b * b) / (2 * d);
    pole.set(sign * 0.52, -1, -0.12);
    pole
      .addScaledVector(ray, -pole.dot(ray))
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      .addScaledVector(ray, along);
    fore.copy(ray).multiplyScalar(d).sub(pole).normalize();
    q.setFromUnitVectors(upper, pole.normalize());
    r.setFromUnitVectors(lower, fore.applyQuaternion(inverse.copy(q).invert()));
    shoulder.quaternion.slerp(q, weight);
    elbow.quaternion.slerp(r, weight);
    wrist.quaternion.slerp(hand, weight);
  }
  return {
    reach,
    grasp: closedHand(id, sign, marker),
    sign,
    shoulder,
    elbow,
    wrist,
    hip: joint('Hip'),
    knee: joint('Knee'),
    ankle: joint('Ankle'),
    length: a + b,
  };
}

export function driverRig(model, id, root, pose) {
  const drape = fitFabric(model);
  const bones = [],
    parts = [];
  model.updateWorldMatrix(true, true);
  model.traverse((o) => {
    if (o.isBone) bones.push({ bone: o, pos: o.position.clone(), quat: o.quaternion.clone() });
    if (o.isSkinnedMesh) parts.push({ mesh: o, original: o.geometry, seated: seatedGeometry(o, id) });
  });
  const pelvis = model.getObjectByName('Pelvis');
  if (!pelvis) return {};
  const base = pelvis.position.clone(),
    head = model.getObjectByName('Head'),
    torso = model.getObjectByName('Torso');
  const arms = [-1, 1].map((sign) => armFor(model, parts, sign, id));
  const seat = vec(),
    start = vec(),
    yawQ = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0);
  // Isolate triangle ranges of the bags and hand props. Fade only the
  // equipment during the first part of a transfer, leaving skin opaque.
  const gear = [];
  function showGear(amount) {
    if (amount > 0 && !gear.length)
      for (const p of parts) {
        if (p.original === p.seated) continue;
        const src = p.original.index.array;
        const ranges = stow[id]?.[Number(p.mesh.material.name.split('_').at(-1))];
        const subset = ranges
          ? src.filter((_, i) => ranges.some(([a, b]) => i >= a && i < b))
          : src.slice(p.seated.drawRange.count);
        if (!subset.length) continue;
        const g = new T.BufferGeometry();
        for (const [key, attr] of Object.entries(p.original.attributes)) g.setAttribute(key, attr);
        g.setIndex(new T.BufferAttribute(subset, 1));
        const mat = p.mesh.material.clone();
        mat.transparent = true;
        mat.depthWrite = false;
        const piece = new T.SkinnedMesh(g, mat);
        piece.bind(p.mesh.skeleton, p.mesh.bindMatrix);
        piece.frustumCulled = false;
        p.mesh.add(piece);
        gear.push(piece);
      }
    for (const item of gear) {
      item.visible = amount > 0.001;
      item.material.opacity = amount;
    }
  }
  let vehicle = null,
    scale = 1;
  function reset() {
    for (const { bone, pos, quat } of bones) {
      bone.position.copy(pos);
      bone.quaternion.copy(quat);
    }
  }
  function attach(v) {
    if (vehicle === v) return;
    reset();
    if (vehicle) {
      const {
        control: [x, y, z, r],
      } = vehicle.cabin.spec;
      vehicle.cabin.fit(vec().set(x, y, z), r);
      vehicle.cabin.turn(0);
    }
    vehicle = v;
    showGear(0);
    for (const p of parts) p.mesh.geometry = v ? p.seated : p.original;
    if (!v) {
      for (const arm of arms) arm.grasp(null);
      root.add(model);
      model.position.set(0, 0, 0);
      model.quaternion.identity();
      model.scale.setScalar(1);
      pose.reset();
      return;
    }
    v.root.add(model);
    const { seat: origin, roof, control, bar } = v.cabin.spec;
    seat.fromArray(origin);
    seat.y += Math.max(0, 0.8 - base.y) * 0.49;
    const crown = torso.position.y + head.position.y + (id === 'C01' ? 0.235 : 0.258);
    scale = Math.min(1, (roof - seat.y) / crown);
    const span = Math.min(...arms.map((a) => a.length)) * scale;
    const shoulderY = seat.y + (torso.position.y + arms[0].shoulder.position.y) * scale;
    // Telescope the column for shorter arms, leaving enough reach for
    // the far grip at full lock and for lateral body roll.
    const radius = Math.min(control[3], span * (bar ? 0.39 : 0.31));
    const center = vec().set(
      seat.x,
      clamp(control[1], shoulderY - span * 0.195, shoulderY + 0.012),
      Math.min(control[2], seat.z + span * (bar ? 0.69 : 0.755)),
    );
    v.cabin.fit(center, radius);
    drive(v, 0);
  }
  function drive(v, dt, transfer = null) {
    if (v !== vehicle || !vehicle) return;
    const { cabin } = v;
    const t = transfer?.t ?? 1,
      side = transfer?.side ?? 1;
    showGear(1 - smoothstep(t, 0.035, 0.295));
    const sit = smoothstep(t, 0.24, 0.82),
      slip = smoothstep(t, 0.35, 0.79),
      bend = Math.sin(Math.PI * smoothstep(t, 0.15, 0.84));
    const turning = v.steerAngle,
      lean = clamp(turning * v.speed * 0.007, -0.095, 0.095);
    const size = lerp(1, scale, sit);
    model.scale.setScalar(size);
    model.position.copy(seat);
    model.quaternion.identity();
    if (transfer) {
      start.copy(transfer.start).addScaledVector(up, base.y);
      // Bring the hips to the door before lifting the leading knee.
      // Reversing t gives the same step away from the sill on exit.
      if (!cabin.spec.boat && v.spec) {
        const approach = smoothstep(t, .015, .345);
        const gap = Math.max(0, Math.abs(start.x) - v.spec.halfW - .38);
        start.x -= side * gap * approach;
        start.z = lerp(start.z, clamp(start.z, seat.z - .35, seat.z + .35), approach);
      }
      model.position.lerpVectors(start, seat, slip);
      const lift = seat.y - start.y;
      model.position.y =
        lerp(start.y, seat.y, smoothstep(t, lift > 0 ? 0.16 : 0.29, lift > 0 ? 0.6 : 0.7)) +
        bend * (lift > 0 ? 0.09 : -0.067);
      model.quaternion.slerpQuaternions(
        transfer.rotation,
        yawQ.setFromAxisAngle(up, cabin.spec.boat ? 0 : side * 0.61),
        smoothstep(t, 0, 0.53),
      );
      model.quaternion.slerp(yawQ.identity(), smoothstep(t, 0.51, 0.8));
    }
    model.position.sub(start.copy(base).multiplyScalar(size).applyQuaternion(model.quaternion));
    const brake = v.braking ? Math.min(0.081, Math.abs(v.speed) * 0.006) : 0;
    torso.rotation.set(0.54 * bend + (0.042 + brake) * sit, side * -0.17 * bend, -lean + side * 0.13 * bend);
    head.rotation.set(
      -0.26 * bend - brake * 0.64,
      T.MathUtils.damp(head.rotation.y, turning * 0.36 - side * 0.52 * bend, 10, dt),
      0,
    );
    cabin.turn(turning);
    let mask = 0;
    for (let i = 0; i < arms.length; i++) {
      const arm = arms[i];
      const { sign, hip, knee, ankle, shoulder, elbow, wrist } = arm;
      const lead = side !== sign;
      const highStep = transfer && seat.y > transfer.start.y + base.y;
      let flex = 1;
      if (transfer) {
        if (lead) flex = smoothstep(t, 0.2, 0.55);
        else if (highStep) flex = smoothstep(t, 0.39, 0.78);
        else if (cabin.spec.boat) flex = smoothstep(t, 0.255, 0.68);
        else flex = smoothstep(t, 0.29, 0.72);
      }
      const step = Math.sin(flex * Math.PI);
      hip.rotation.set(-1.95 * flex - 0.35 * step, 0, sign * 0.28 * step);
      knee.rotation.x = 0.82 * flex + 0.94 * step;
      // As the hips descend, flex both knees enough to keep the support
      // foot on the road or deck. Release the ankle as it clears the sill.
      if (transfer && !highStep && flex < 1) {
        const drop = (transfer.start.y - model.position.y) / size;
        if (drop > 0) {
          const u = knee.position,
            w = ankle.position;
          const a = Math.hypot(u.y, u.z),
            b = Math.hypot(w.y, w.z);
          const d = Math.max(Math.abs(a - b) + 0.001, -u.y - w.y - drop - 0.024 * step);
          const thigh = -Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
          const shin = thigh + Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1));
          const target = thigh - Math.atan2(-u.z, -u.y);
          const weight = 1 - smoothstep(flex, 0.3, 0.63);
          hip.rotation.x = lerp(hip.rotation.x, Math.min(hip.rotation.x, target), weight);
          knee.rotation.x = lerp(
            knee.rotation.x,
            Math.max(knee.rotation.x, shin - target - Math.atan2(-w.z, -w.y)),
            weight,
          );
        }
      }
      ankle.rotation.x = lerp(-hip.rotation.x - knee.rotation.x, 0.95 * flex, smoothstep(flex, 0.44, 0.93));
      shoulder.rotation.set(-0.15 - 0.42 * sit, 0, sign * 0.052);
      elbow.rotation.x = -0.3 - 0.38 * sit;
      wrist.quaternion.identity();
      if (transfer?.door && !lead)
        arm.reach(
          transfer.door.handle,
          smoothstep(t, 0.015, 0.14) * (1 - smoothstep(t, 0.29, 0.55)) +
            smoothstep(t, 0.62, 0.73) * (1 - smoothstep(t, 0.83, 0.97)),
        );
      const contact = smoothstep(t, lead ? 0.47 : 0.84, lead ? 0.79 : 0.96);
      arm.reach(cabin.grips[i], contact);
      const closed = contact > 0.32;
      if (closed) mask |= 1 << i;
      arm.grasp(closed ? cabin.grips[i] : null, cabin.spec.bar, smoothstep(contact, 0.42, 1));
    }
    drape(dt, sit);
    for (const p of parts) p.mesh.geometry = withoutHands(p.mesh, p.seated, mask);
  }
  return { attach, drive };
}
