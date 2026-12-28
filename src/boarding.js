import * as T from 'three';

const { smoothstep, lerp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0);

// End the transition on the same focal length as the active controller.
export function playLens(camera, seated) {
  const fov = lerp(55, 58, seated);
  if (camera.fov === fov) return;
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
const angle = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const toWorld = (v, x, y, z) => v.root.localToWorld(new T.Vector3(x, y, z));

// A straight approach or a walk around the front/rear corner. Check
// every step against the same collision grid as the walking controller.
function approach(v, physics, from, end, side) {
  const clear = (points) => {
    let last = from;
    for (const dest of points) {
      const count = Math.ceil(last.distanceTo(dest) / 0.24);
      let y = last.y;
      for (let i = 1; i <= count; i++) {
        const p = last.clone().lerp(dest, i / count);
        const ground = physics.safe(p.x, p.z, y, null, 0.275);
        if (!ground || Math.abs(ground.y - y) > 0.44) return false;
        y = ground.y;
      }
      if (Math.abs(dest.y - y) > 0.42) return false;
      last = dest;
    }
    return true;
  };
  if (clear([end])) return [from, end];
  const local = v.root.worldToLocal(from.clone());
  for (const s of [Math.sign(local.z) || 1, -Math.sign(local.z) || -1]) {
    const corners = [];
    for (const sign of [-side, side]) {
      const p = toWorld(v, sign * (v.spec.halfW + 0.52), 0, s * (v.spec.halfL + 0.56));
      p.y = physics.ground(p.x, p.z, p.y);
      corners.push(p);
    }
    for (const walk of [
      [corners[1], end],
      [...corners, end],
    ])
      if (clear(walk)) return [from, ...walk];
  }
}

function landing(v, physics, from) {
  const { spec } = v.cabin;
  if (spec.boat) {
    // Prefer the stern at piers. Only deploy the gangway to a dry,
    // walkable landing, never to a point in open water.
    for (const dir of [Math.PI, -Math.PI * 0.75, Math.PI * 0.75, -Math.PI * 0.5, Math.PI * 0.5]) {
      for (let d = 4.45; d <= v.spec.enterDist; d += 0.25) {
        const p = toWorld(v, Math.sin(dir) * d, 0, Math.cos(dir) * d);
        const spot = physics.safe(p.x, p.z, 1.18);
        if (!spot || spot.y < 0.45 || spot.y - v.root.position.y > 2.05) continue;
        const dock = new T.Vector3().copy(spot);
        const shore = from ? approach(v, physics, from, dock, 1) : [dock];
        if (!shore) continue;
        const deck = toWorld(v, -0.18, 0.51, -3.23);
        // Never swing the boarding ramp through a neighbouring hull.
        let clear = true;
        const samples = Math.ceil(dock.distanceTo(deck) / 0.35);
        for (let i = 1; i < samples; i++) {
          const t = i / samples;
          if (
            physics.occupied(
              lerp(deck.x, dock.x, t),
              lerp(deck.y, dock.y, t),
              lerp(deck.z, dock.z, t),
              0.36,
              v.root,
            )
          ) {
            clear = false;
            break;
          }
        }
        if (!clear) continue;
        return { side: 1, walk: [...shore, deck, toWorld(v, -0.18, 0.51, -0.53)], dock, deck };
      }
    }
    return null;
  }
  const [, , z] = spec.seat;
  const sides = from && v.root.worldToLocal(from.clone()).x < 0 ? [-1, 1] : [1, -1];
  for (const side of sides) {
    const edge = spec.door?.[5] ?? 0.62;
    const line = spec.door ? spec.door[3] + 0.035 : z + 0.03;
    const p = toWorld(v, side * Math.max(edge + 0.49, v.spec.halfW + 0.38), 0, line);
    const spot = physics.safe(p.x, p.z, p.y + 0.05, null, 0.34);
    if (!spot || Math.abs(p.y - spot.y) > 0.58) continue;
    p.y = spot.y;
    if (
      [
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ].some(([dx, dz]) => {
        const h = physics.ground(p.x + dx, p.z + dz, p.y);
        return Math.abs(h - p.y) > 0.245 || physics.wet(p.x + dx, p.z + dz, h);
      })
    )
      continue;
    // Test both the door sweep and the space between the sill and the curb.
    let blocked = false;
    for (const dz of [0, 0.31, 0.56]) {
      const q = toWorld(v, side * (edge + 0.37), 0, line + dz);
      if (!physics.safe(q.x, q.z, p.y, v.root, 0.29)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const walk = from ? approach(v, physics, from, p, side) : [p];
    if (walk) return { side, walk, dock: p };
  }
}

function gangway(scene, a, b) {
  const panel = new T.Mesh(
    new T.BoxGeometry(0.82, 0.085, a.distanceTo(b)),
    new T.MeshStandardMaterial({ color: 0xb98b58, roughness: 0.8 }),
  );
  panel.name = 'Boarding plank';
  panel.position.copy(a).lerp(b, 0.5);
  panel.position.y -= 0.05;
  panel.lookAt(b.clone().addScaledVector(up, -0.05));
  panel.castShadow = panel.receiveShadow = true;
  scene.add(panel);
  return () => {
    panel.removeFromParent();
    panel.geometry.dispose();
    panel.material.dispose();
  };
}

export function createBoarding({
  scene,
  player,
  fleet,
  physics,
  camera,
  controls,
  checkpoint,
  notify,
  onChange,
}) {
  let state = null;
  const brake = new Set([' ']);
  function request() {
    if (state || !player.isActive()) return;
    const leaving = fleet.isDriving();
    if (!leaving && !player.getInfo().grounded) return notify('Land first to board.');
    const v =
      fleet.getActiveVehicle() ||
      fleet.findNearestVehicle(player.root.position) ||
      fleet.summonNearPlayer(player.root.position, player.root.rotation.y, false);
    if (v?.motion.free)
      return notify(
        v.motion.free.asleep ? 'Press V to right the vehicle first.' : 'Wait for the vehicle to settle.',
      );
    if (!v) return notify('No space for a buggy. Move to a clear road.');
    player.cancelJump();
    checkpoint.save();
    state = { v, leaving, phase: 'brake' };
    if (Math.hypot(v.speed, v.motion.lateral) < 0.1) plan();
    else onChange();
  }
  function plan() {
    const { v, leaving } = state;
    fleet.stopVehicle(v);
    const route = landing(v, physics, leaving ? null : player.root.position.clone());
    if (!route) {
      state = null;
      onChange();
      return notify(
        leaving
          ? v.cabin.spec.boat
            ? 'Slow within 12 m of a free pier and press B to moor.'
            : 'No safe exit. Move closer to clear ground or press R for the harbor.'
          : 'Move closer to a clear door or dock.',
      );
    }
    const { walk, side, dock, deck } = route;
    v.marker.visible = false;
    v.root.visible = true;
    const start = v.root.worldToLocal(walk.at(-1).clone());
    const door = v.cabin.doorFor(side);
    const heading = v.yaw + (deck ? 0 : -side * 1.22);
    const rotation = v.root.quaternion
      .clone()
      .invert()
      .multiply(new T.Quaternion().setFromAxisAngle(up, heading));
    const lengths = [0];
    for (let i = 1; i < walk.length; i++) lengths.push(lengths[i - 1] + walk[i].distanceTo(walk[i - 1]));
    const seconds = lengths.at(-1) / 2.45;
    const duration = deck ? 1.43 : v.type === 'V04' ? 1.71 : door ? 1.37 : 1.06;
    const arm = camera.position.clone().sub(controls.target);
    // Keep traffic and foot traffic out of the exit until the feet land.
    const reserved = new T.Object3D();
    reserved.position.copy(dock);
    reserved.rotation.y = v.yaw;
    Object.assign(state, {
      release: physics.track(reserved, 0.36, 0.43),
      ...route,
      start,
      door,
      heading,
      rotation,
      lengths,
      seconds,
      duration,
      time: 0,
      phase: 'approach',
      removePlank: deck ? gangway(scene, dock, deck) : null,
      aim: controls.target.clone(),
      arm,
      fromAngle: Math.atan2(arm.x, arm.z),
    });
    onChange();
  }
  function clear() {
    state.door?.open(0);
    state.removePlank?.();
    state.release?.();
    state = null;
  }
  function cancel() {
    if (!state) return;
    const { v, leaving, dock } = state;
    clear();
    if (leaving) {
      player.seatDriver(v);
      player.updateDriver(v, 0);
      player.root.visible = false;
    } else {
      player.seatDriver(null);
      if (dock) player.setWorldPose(dock.x, dock.y, dock.z, v.yaw);
      player.root.visible = true;
    }
    onChange();
  }
  function tick(dt) {
    if (!state || dt <= 0) return;
    const s = state,
      { v, leaving } = s;
    if (s.phase === 'brake') {
      fleet.update(dt, brake, player.root.position, false);
      player.updateDriver(v, dt);
      if (v.motion.free) return cancel();
      if (Math.hypot(v.speed, v.motion.lateral) < 0.1) plan();
      return;
    }
    const { walk, seconds, duration, arm, side, door, deck } = s;
    const total = seconds + duration;
    s.time = Math.min(total, s.time + dt);
    const u = leaving ? total - s.time : s.time;
    const t = T.MathUtils.clamp((u - seconds) / duration, 0, 1);
    const position = walk.at(-1).clone();
    if (u < seconds) {
      if (leaving && s.phase === 'exit') {
        // Hand the character back to the walking controller at the cabin
        // threshold before advancing toward shore. Preserve the orbit.
        const cam = camera.position.clone(),
          focus = controls.target.clone();
        const p = walk.at(-1);
        player.setWorldPose(p.x, p.y, p.z, s.heading);
        camera.position.copy(cam);
        controls.target.copy(focus);
      }
      const d = u * 2.45;
      let i = 1;
      while (i < walk.length - 1 && s.lengths[i] < d) i++;
      const a = walk[i - 1],
        b = walk[i];
      position.lerpVectors(a, b, (d - s.lengths[i - 1]) / (s.lengths[i] - s.lengths[i - 1] || 1));
      if (!deck || i < walk.length - 2) position.y = physics.ground(position.x, position.z, position.y);
      const yaw = Math.atan2(b.x - a.x, b.z - a.z) + (leaving ? Math.PI : 0);
      player.seatDriver(null);
      player.root.visible = true;
      player.stepTo(position, angle(yaw, s.heading, smoothstep(u, seconds - 0.26, seconds)), dt);
      s.phase = leaving ? 'disembark' : 'approach';
      door?.open(0);
    } else {
      s.phase = leaving ? 'exit' : 'enter';
      const open = smoothstep(t, 0.12, 0.34) * (1 - smoothstep(t, 0.73, 0.96));
      door?.open(open, true);
      player.root.visible = false;
      player.seatDriver(v);
      player.updateDriver(v, dt, {
        t,
        side,
        door,
        start: s.start,
        rotation: s.rotation,
      });
    }
    // Interpolate the orbit angle about the subject. A position lerp would
    // cut through the driver when a vehicle faces the opposite direction.
    const follow = smoothstep(s.time, 0, Math.min(0.6, total * 0.36));
    const pull = smoothstep(t, 0.58, 1);
    playLens(camera, pull);
    const at = position.clone().addScaledVector(up, 1.18);
    const focus = v.root.position.clone().addScaledVector(up, 1.18);
    at.lerp(focus, smoothstep(t, 0, 0.8));
    controls.target.lerpVectors(s.aim, at, follow);
    const az = angle(s.fromAngle, v.yaw + angle(deck ? Math.PI - 0.48 : side * 1.94, Math.PI, pull), follow);
    const distance = lerp(Math.hypot(arm.x, arm.z), lerp(deck ? 4.3 : 3.6, v.spec.camDist, pull), follow);
    camera.position
      .copy(controls.target)
      .add(
        new T.Vector3(
          distance * Math.sin(az),
          lerp(arm.y, lerp(0.98, v.spec.camHeight - 1.18, pull), follow),
          distance * Math.cos(az),
        ),
      );
    if (s.time < total) return;
    const { dock } = s;
    clear();
    if (leaving) {
      const keep = camera.position.clone().sub(controls.target);
      fleet.exitVehicle(true);
      player.seatDriver(null);
      player.setWorldPose(dock.x, dock.y, dock.z, deck ? player.getInfo().yaw : s.heading);
      camera.position.copy(controls.target).add(keep);
      player.root.visible = true;
    } else {
      fleet.enterVehicle(v);
      player.root.position.copy(v.root.position);
      player.root.visible = false;
    }
    onChange();
    checkpoint.save();
  }
  return {
    request,
    tick,
    cancel,
    get current() {
      return state;
    },
  };
}
