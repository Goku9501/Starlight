import * as T from 'three';
export const stations = [306, 596];
const name = ['West · Quarry', 'East · Downtown'];
const pt = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);

// World-space platform edges line up with the end sockets of the 27 spans.
// The lower flight has its own lane clear of the deck and the arterial.
export function terminals({ box, post, beam }, sign) {
  const cream = '#efd4a6',
    dark = '#24454c',
    teal = '#18827d',
    wood = '#a05b39',
    yellow = '#ffb535';
  for (const [i, x] of stations.entries()) {
    box(cream, x, 590, 31.94, 20, 4.5, 1.08);
    for (let j = -19; j < 20; j++) box(wood, x + j * 0.5, 590, 32.485, 0.22, 2.37, 0.09);
    for (const s of [-1, 1]) {
      box(dark, x, 590 + s * 0.71, 32.59, 20, 0.115, 0.12);
      box(teal, x, 590 + s * 2.14, 32.42, 20, 0.22, 0.28);
      if (s === 1)
        for (const u of [-8, 0, 8]) {
          box(cream, x + u, 589.3, 29.71, 1.25, 4.6, 3.8);
          box(dark, x + u, 589, 31.36, 2.35, 6.55, 0.42);
        }
    }
    box(cream, x - 4.62, 594.22, 34.49, 2.35, 2.14, 4.16);
    box(teal, x - 4.62, 594.22, 36.61, 2.61, 2.4, 0.2);
    box(cream, x - 4.62, 593, 30.28, 2.29, 4.52, 4.71);
    const end = x + (i ? 9 : -9);
    box(dark, end, 590, 33, 0.43, 3.7, 0.9);
    for (const u of [-1, 1]) box('#dc5136', end, 590 + u, 33.53, 0.53, 0.65, 0.26);
    box(cream, x, 586.55, 32.68, 20, 3.96, 0.72);
    box(teal, x, 584.55, 32.67, 20, 0.1, 0.36);
    box(yellow, x, 588.14, 33.05, 19.96, 0.21, 0.02);
    for (let j = -9; j <= 9; j++) box(dark, x + j, 586.55, 33.04, 0.024, 3.95, 0.009);
    // Sheltered waiting bays and an open central door zone.
    for (const s of [-1, 1]) {
      for (const j of [-9.55, 9.55]) {
        const u = x + j;
        post(dark, u, 586.4 + s * 1.64, 34.45, 0.088, 2.92);
        box(dark, u, 586.4, 34, 0.08, 3.36, 0.088);
      }
      for (const k of [-1, 1]) {
        const u = x + s * 5.6 + k * 2.3;
        post(dark, u, 584.99, 34.57, 0.086, 3.13);
        beam(teal, pt(u, 585, 35.16), pt(u, 587.31, 36.12), 0.11);
        box(wood, u, 586.42, 36.08, 0.16, 4.19, 0.21);
      }
      for (const k of [-1, 1]) box(dark, x + s * 6 + k, 585.44, 33.26, 0.1, 0.52, 0.44);
      for (let k = 0; k < 4; k++) box(wood, x + s * 6, 585.19 + k * 0.14, 33.51, 2.91, 0.127, 0.09);
      box(wood, x + s * 6, 585.15, 33.78, 2.91, 0.08, 0.47);
      box(dark, x + s * 5.6, 586.31, 36.21, 5.63, 4.2, 0.18);
      for (let k = -7; k <= 7; k++)
        box(k % 2 ? teal : '#33938c', x + s * 5.6 + k * 0.376, 586.31, 36.34, 0.359, 4.24, 0.12);
      box(teal, x + s * 5.6, 584.25, 35.8, 5.72, 0.18, 0.91);
      sign(x + s * 5.6, 584.14, 35.8, 0, 5.58, 0.89, name[i], 'T1   •   TEAL LINE', dark);
    }
    // 28 risers with a flat landing in the middle, non-slip nosings and twin handrails.
    const rise = 5.04 / 28;
    for (let k = 0; k < 28; k++) {
      const h = (k + 1) * rise,
        u = x - 10.9 + (k + 0.5) * 0.34 + (k >= 14 ? 1.24 : 0);
      box(cream, u, 583.33, 27.9 + h / 2, 0.341, 2.4, h + 0.2);
      box(wood, u - 0.14, 583.33, 28 + h + 0.005, 0.042, 2.31, 0.012);
    }
    box(cream, x - 5.52, 583.33, 29.17, 1.24, 2.4, 2.7);
    box(cream, x + 1, 583.33, 32.68, 2.28, 2.5, 0.72);
    for (const n of [582.2, 584.46]) {
      for (const [a, b, h, t] of [
        [-10.9, -6.14, 28.12, 30.57],
        [-6.14, -4.9, 30.57, 30.57],
        [-4.9, -0.14, 30.57, 33.04],
        [-0.14, 2.1, 33.04, 33.04],
      ]) {
        if (n > 584 && a > -0.5) continue;
        for (let j = 0; j < 4; j++)
          post(dark, x + a + ((b - a) * j) / 4, n, h + ((t - h) * j) / 4 + 0.47, 0.042, 1.05);
        for (const v of [0.54, 1])
          beam(v === 1 ? wood : dark, pt(x + a, n, h + v), pt(x + b, n, t + v), 0.085);
      }
    }
    for (const [a, b] of [
      [-10, -0.19],
      [2.1, 10],
    ]) {
      for (const v of [0.45, 0.94]) box(dark, x + (a + b) / 2, 584.57, 33.04 + v, b - a, 0.08, 0.08);
      for (let j = a; j <= b; j += 1.2) post(dark, x + j, 584.57, 33.51, 0.04, 0.99);
    }
    box(dark, x + 2.1, 583.34, 34, 0.09, 2.35, 0.09);
    box(teal, x - 9, 581.8, 29.61, 3.81, 0.16, 0.91);
    for (const u of [-1.64, 1.64]) post(dark, x - 9 + u, 581.8, 28.8, 0.066, 2.3);
    sign(x - 9, 581.7, 29.61, 0, 3.72, 0.87, 'T1  •  ' + name[i], 'STAIRS   →   PLATFORM', dark);
  }
}

export function tramService(infra, physics, player, walkers, camera, controls, notify) {
  const car = infra.tramCar,
    ends = stations.map((x) => x - 500);
  car.position.set(ends[0], 32.65, -90);
  car.rotation.y = Math.PI / 2;
  physics.track(car, 1.4, 5.36, 3.2);
  let stop = 0,
    wait = 6,
    speed = 0,
    riding = false,
    blocked = false,
    doors = 0,
    boardingAt = -1;
  const start = new T.Vector3(),
    pos = new T.Vector3(),
    camStart = new T.Vector3(),
    focusStart = new T.Vector3();
  let transferTime = 0,
    exitTime = 0,
    release;
  const platform = () =>
    stations.findIndex((x) => {
      const p = player.root.position;
      return Math.abs(p.x + 500 - x) < 9.4 && p.y > 32.85 && p.y < 33.33 && p.z >= -88.25 && p.z < -84.45;
    });
  const open = () => wait > 0.7 && doors > 0.85;
  function leave(i) {
    riding = false;
    release?.();
    release = null;
    player.root.visible = true;
    player.setWorldPose(ends[i] + 0.95, 33.04, -86.55, Math.PI);
  }
  function request() {
    const i = platform();
    if (riding || i < 0 || player.getInfo().sitting || !player.getInfo().grounded) return false;
    if (stop !== i || !open()) {
      notify('Wait behind the gold line for the next tram.');
      return true;
    }
    if (Math.abs(player.root.position.x - ends[i]) > 2.2) {
      notify('Move to the middle doors.');
      return true;
    }
    const landing = new T.Object3D();
    landing.position.set(ends[1 - i] + 0.52, 33.04, -86.8);
    release = physics.track(landing, 1, 0.86);
    transferTime = exitTime = 0;
    start.copy(player.root.position);
    camStart.copy(camera.position);
    focusStart.copy(controls.target);
    boardingAt = i;
    riding = true;
    wait = 2.52;
    player.cancelJump();
    player.root.visible = true;
    notify('Teal Line  ·  Next stop ' + name[1 - stop]);
    return true;
  }
  function step(dt) {
    const prev = car.position.x;
    if (wait > 0) {
      wait = Math.max(0, wait - dt);
      doors = T.MathUtils.clamp(doors + (wait > 0.65 ? dt : -dt) * 2.3, 0, 1);
      for (const panel of car.userData.panels) panel.position.z = panel.userData.side * (0.34 + 0.68 * doors);
    } else {
      const direction = stop === 0 ? 1 : -1,
        remaining = Math.abs(ends[1 - stop] - prev);
      let gap = Infinity;
      // Sweep the full stopping distance including car ends. Keep vertical
      // separation so traffic below the viaduct never triggers a stop.
      function obstacle(p) {
        if (p.y < 30.75 || p.y > 35.9 || Math.abs(p.z + 90) > 1.94) return;
        const d = (p.x - prev) * direction;
        if (d >= 0) gap = Math.min(gap, Math.max(0, d - 6.22));
      }
      if (player.isActive() && !riding) obstacle(player.root.position);
      for (const w of walkers) if (w.isCharacter) obstacle(w.obj.position);
      const danger = gap < Math.min(remaining, 4 + (speed * speed) / 9);
      if (danger && !blocked && player.isActive() && !riding)
        notify('Tram braking · move away from the rails');
      blocked = danger;
      speed = Math.min(speed + 3.4 * dt, 17, Math.sqrt(8 * remaining), Math.sqrt(9 * gap));
      car.position.x += direction * Math.min(remaining, gap, speed * dt);
      if (Math.abs(ends[1 - stop] - car.position.x) < 0.005 && gap > 0.01) {
        stop = 1 - stop;
        car.position.x = ends[stop];
        speed = 0;
        wait = 6;
      }
    }
    if (riding) {
      transferTime += dt;
      if (stop !== boardingAt && open()) {
        exitTime += dt;
        const u = T.MathUtils.smoothstep(exitTime, 0, 1.52);
        pos.set(
          car.position.x + 0.95 * T.MathUtils.smoothstep(u, 0.45, 1),
          33.07 - u * 0.03,
          -89.36 + u * 2.81,
        );
        // Turn toward the departing tram as the camera settles behind the
        // player. Finish the turn on the platform to avoid a 180° snap.
        player.stepTo(pos, Math.PI * T.MathUtils.smoothstep(exitTime, 0.96, 1.43), dt);
        if (u === 1) {
          leave(stop);
          notify(name[stop] + ' · arrived');
        }
      } else if (transferTime < 1.81) {
        const u = T.MathUtils.smoothstep(transferTime, 0.21, 1.81);
        pos.set(
          T.MathUtils.lerp(start.x, car.position.x, T.MathUtils.smoothstep(transferTime, 0, 0.85)),
          33.04 + u * 0.03,
          T.MathUtils.lerp(start.z, -89.36, u),
        );
        player.stepTo(pos, Math.PI, dt);
      } else {
        player.root.position.set(car.position.x, 33.07, -89.36);
        player.stepTo(player.root.position, Math.PI, dt);
      }
    }
  }
  function follow() {
    const f = T.MathUtils.smoothstep(transferTime, 0, 2.98);
    controls.target.lerpVectors(focusStart, pos.copy(car.position).add(new T.Vector3(0, 1.45, 0)), f);
    camera.position.lerpVectors(
      camStart,
      pos.copy(controls.target).add(new T.Vector3(boardingAt === 0 ? -7 : 7, 4.9, 12)),
      f,
    );
    if (exitTime > 0) {
      const blend = T.MathUtils.smoothstep(exitTime, 0, 1.52);
      controls.target.lerp(pos.copy(player.root.position).add(new T.Vector3(0, 1.18, 0)), blend);
      camera.position.lerp(pos.copy(player.root.position).add(new T.Vector3(0, 2.12, 4.35)), blend);
    }
  }
  function hint() {
    if (riding) return 'T1  •  ' + name[1 - boardingAt] + '   ·   automatic exit';
    const i = platform();
    if (i < 0) return '';
    if (Math.abs(player.root.position.x - ends[i]) > 2.2) return 'T1  ·  Move to the centre of the platform';
    return open() && stop === i
      ? 'B  ·  Board tram to ' + name[1 - stop]
      : 'T1  ·  Wait behind the gold line';
  }
  return {
    step,
    follow,
    hint,
    request,
    cancel() {
      if (riding) leave(boardingAt);
    },
    get riding() {
      return riding;
    },
    get blocked() {
      return blocked;
    },
    get stop() {
      return stop;
    },
    get speed() {
      return speed;
    },
  };
}
