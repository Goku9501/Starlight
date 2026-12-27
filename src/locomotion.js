import { fitFabric } from './fabric.js';
import { MathUtils as M } from 'three';

const { sin, cos, acos, atan2, hypot, PI } = Math;
const tau = 2 * PI;
const damp = (a, b, rate, dt) => M.lerp(a, b, 1 - Math.exp(-rate * dt));
const angle = (x) => acos(M.clamp(x, -1, 1));

// The feet of the reference rigs have different bind heights and lateral
// offsets. Solve in the sagittal plane, preserving their authored stance.
export function createLocomotion(model, id) {
  const bone = (name) => model.getObjectByName(name);
  const pelvis = bone('Pelvis');
  if (!pelvis) return () => {}; // physics-only test avatar
  const drape = fitFabric(model);
  const base = pelvis.position.clone(),
    chest = bone('Torso'),
    head = bone('Head');
  const seed = Number(id.slice(1)) * 1.73;
  const legs = [-1, 1].map((sign) => {
    const joint = (part) => bone(part + (sign < 0 ? '_R' : '_L'));
    const hip = joint('Hip'),
      knee = joint('Knee'),
      ankle = joint('Ankle');
    const shoulder = joint('Shoulder'),
      elbow = joint('Elbow'),
      wrist = joint('Wrist');
    const a = knee.position,
      b = ankle.position;
    return {
      hip,
      knee,
      ankle,
      shoulder,
      elbow,
      wrist,
      sign,
      upper: hypot(a.y, a.z),
      lower: hypot(b.y, b.z),
      height: -a.y - b.y,
      thighBind: atan2(-a.z, -a.y),
      shinBind: atan2(-b.z, -b.y),
      lateral: base.x + hip.position.x + a.x + b.x,
      // Keep both hands on trays, notebooks and other held objects.
      free: wrist.position.y < -0.15 && elbow.position.y < -0.16 && wrist.position.z < 0.105,
      ground: 0,
      z: 0,
      lift: 0,
      toe: 0,
    };
  });
  const len = (legs[0].height + legs[1].height) / 2;
  const elderly = ['C09', 'C16', 'C17', 'C18'].includes(id);
  let phase = 0,
    time = seed,
    move = 0,
    run = 0,
    air = 0,
    compress = 0,
    lean = 0,
    gesture = 0,
    pivot = 0,
    previousSpeed = 0,
    effort = 0,
    glance = 0,
    impact = 0,
    sideStep = 0,
    reverse = 0,
    grade = 0;
  let wasGrounded = true;

  function pose(
    dt,
    speed,
    grounded = true,
    vertical = 0,
    turn = 0,
    look = 0,
    surface = null,
    talking = 0,
    state = {},
  ) {
    time += dt;
    const pivotSpeed = grounded
      ? Math.min(10, Math.abs(turn)) * 0.127 * (1 - M.smoothstep(speed, 0.35, 1.6))
      : 0;
    pivot = damp(pivot, pivotSpeed, 22, dt);
    const travel = (speed + pivot) * dt;
    const acceleration = dt > 0 ? M.clamp((speed - previousSpeed) / dt, -16, 16) : 0;
    previousSpeed = speed;
    effort = damp(effort, grounded ? acceleration / 16 : 0, 11, dt);
    move = damp(move, M.smoothstep(speed, 0, 1.1), 16, dt);
    run = damp(run, M.smoothstep(speed, 2, 4.6), 9, dt);
    air = damp(air, grounded ? 0 : 1, grounded ? 19 : 13, dt);
    lean = damp(lean, M.clamp(turn * speed * 0.012, -0.19, 0.19), 9, dt);
    glance = damp(glance, look, 6, dt);
    gesture = damp(gesture, talking, 9, dt);
    if (!grounded) impact = Math.max(impact, -vertical);
    if (grounded && !wasGrounded) {
      compress = M.clamp(0.055 + impact * 0.013, 0.072, 0.24);
      impact = 0;
    }
    sideStep = damp(sideStep, state.strafe || 0, 14, dt);
    reverse = damp(reverse, state.back ? 1 : 0, 15, dt);
    grade = damp(
      grade,
      surface && grounded ? M.clamp(surface(0, 0.32) - surface(0, -0.32), -0.29, 0.34) : 0,
      10,
      dt,
    );
    wasGrounded = grounded;
    compress = damp(compress, 0, 12, dt);

    const stride = len * M.lerp(elderly ? 1.54 : 1.86, 3.96, run);
    const contact = M.lerp(0.515, 0.23, run);
    // Advance by actual distance. Running has a shorter stance and a flight
    // between contacts, so feet do not cycle faster just because Shift is held.
    phase = (phase + (grounded ? travel / stride : dt * 0.24)) % 1;
    const beat = tau * phase;
    const swing = cos(beat + (0.5 - contact) * PI);
    const idle = (1 - move) * (1 - air);
    let dip = len * (0.008 + compress + run * 0.048 * (1 + cos(2 * beat - 1.3)));

    for (const leg of legs) {
      const t = (phase + (leg.sign < 0 ? 0 : 0.5)) % 1;
      const u = M.clamp((t - contact) / (1 - contact), 0, 1);
      const arc = sin(PI * u);
      // A smooth heel recovery with matched velocity at toe-off and strike.
      const recovery = u * u * (3 - 2 * u);
      const z = (contact / 2 - t + recovery) * stride;
      const lift = len * arc * arc * (0.14 + run * (0.39 + 0.18 * sin(tau * u)));
      const kneeUp = leg.sign < 0 ? 1 : -1;
      leg.z = M.lerp(
        move * z * (1 - 2 * reverse) * (1 - 0.82 * Math.abs(sideStep)),
        kneeUp * len * 0.29,
        air,
      );
      leg.lift = M.lerp(
        move * (lift + Math.abs(grade) * 0.24 * arc),
        len * (0.28 + kneeUp * 0.07 + M.clamp(vertical * 0.014, -0.11, 0.1)),
        air,
      );
      leg.toe = (0.15 + 0.6 * run) * arc * arc * (1 - 1.4 * u) * move + air * 0.29;
      const h = surface && grounded ? surface(leg.lateral, leg.z) : 0;
      leg.ground = damp(leg.ground, M.clamp(h, -0.19, 0.22), 29, dt);
      leg.lift += leg.ground + arc * arc * pivot * 0.057;
      leg.z += leg.sign * M.clamp(turn * 0.012, -0.093, 0.093) * pivot * (contact / 2 - t + recovery);
      const reach = leg.upper + leg.lower - 0.004;
      dip = Math.max(dip, leg.height - leg.lift - Math.sqrt(Math.max(0, reach * reach - leg.z * leg.z)));
    }
    pelvis.position.y = base.y - dip;
    pelvis.position.x = base.x + len * (0.019 * sin(beat) * move + 0.013 * sin(time * 1.4) * idle);

    const twist = swing * move * (0.095 + run * 0.085);
    const breath = sin(time * 2.48);
    chest.rotation.set(
      0.36 * grade * move +
        0.094 * effort +
        0.018 +
        (elderly ? 0.045 : 0) +
        0.19 * run +
        0.12 * air +
        compress +
        0.018 * breath * idle,
      twist + M.clamp(turn * 0.023, -0.18, 0.18),
      -lean + 0.025 * sin(beat) * move + 0.016 * sin(time) * idle,
    );
    head.rotation.set(
      -0.1 * run - 0.6 * compress + 0.024 * breath + gesture * 0.075 * sin(time * 5.4),
      -twist * 0.7 + glance + 0.11 * sin(time * 1.1) * idle,
      0.55 * lean - 0.015 * sin(beat) * move,
    );

    for (const leg of legs) {
      const { hip, knee, ankle, upper: a, lower: b, sign, shoulder, elbow, free } = leg;
      const down = leg.height - dip - leg.lift;
      const d = M.clamp(hypot(down, leg.z), Math.abs(a - b) + 0.001, a + b);
      const thigh = -atan2(leg.z, down) - angle((a * a + d * d - b * b) / (2 * a * d));
      const shin = thigh + angle((d * d - a * a - b * b) / (2 * a * b));
      hip.rotation.z = -sideStep * 0.29 * move * sign * swing;
      ankle.rotation.z = -hip.rotation.z;
      hip.rotation.x = thigh - leg.thighBind;
      knee.rotation.x = shin - leg.shinBind - hip.rotation.x;
      ankle.rotation.x = -0.72 * grade + leg.toe - knee.rotation.x - hip.rotation.x;
      const arm = -sign * (swing * move + pivot * 0.18 * cos(beat));
      if (free) {
        leg.wrist.rotation.set(-0.06 * run + 0.075 * arm, sign * 0.14 * run, -sign * 0.035 * move);
      }
      shoulder.rotation.set(
        free
          ? (0.31 + 0.45 * run) * arm + run * 0.3 + sign * air * 0.42 + 0.026 * breath * idle
          : 0.018 * arm,
        0,
        free ? sign * (0.06 + air * 0.32 + 0.09 * run + 0.05 * Math.abs(effort)) : 0,
      );
      elbow.rotation.x = free ? -0.085 - move * 0.12 - run * 0.92 - air * 0.36 + 0.08 * arm : 0;
      if (free && sign < 0) {
        elbow.rotation.x -= gesture * (1.08 + 0.22 * cos(time * 4.6));
        shoulder.rotation.z -= gesture * (0.16 + 0.09 * sin(time * 3));
      }
    }
    if (state.sit) {
      const w = state.sit;
      for (const { hip, knee, ankle, shoulder, elbow, sign } of legs) {
        hip.rotation.x = M.lerp(hip.rotation.x, -1.63, w);
        knee.rotation.x = M.lerp(knee.rotation.x, 1.65, w);
        ankle.rotation.x *= 1 - w;
        shoulder.rotation.set(-0.39 * w, 0, sign * 0.12 * w);
        elbow.rotation.x = -1.04 * w;
      }
      chest.rotation.x += 0.094 * w;
    }
    if (state.work) {
      const v = 0.5 + 0.5 * sin(time * 2.34);
      chest.rotation.x += 0.22 * v;
      head.rotation.x += 0.29;
      for (const leg of legs)
        if (leg.free) {
          leg.shoulder.rotation.x -= 0.57 + leg.sign * 0.18 * v;
          leg.elbow.rotation.x -= 0.81 - 0.32 * v;
        }
    }
    if (state.swimming || state.climb != null) {
      const water = state.swimming;
      const t = water ? time * (3 + speed * 1.14) : state.climb * 9 * PI;
      chest.rotation.x = water ? 0.25 + speed * 0.165 : 0.18;
      head.rotation.x = -chest.rotation.x * 0.82;
      chest.rotation.y = sin(t) * 0.12;
      for (const { sign, hip, knee, ankle, shoulder, elbow } of legs) {
        const swing = cos(t) * sign;
        hip.rotation.x = (water ? 0.33 : -0.59) + swing * 0.43;
        knee.rotation.x = 0.64 - 0.42 * swing;
        ankle.rotation.x = water ? 0.42 : -knee.rotation.x - hip.rotation.x;
        shoulder.rotation.x = water ? -1.15 + 0.78 * swing : -1.72 - 0.62 * swing;
        shoulder.rotation.z = sign * (water ? 0.88 + 0.6 * sin(t) * sign : 0.18);
        elbow.rotation.x = -0.74 + 0.35 * swing;
      }
    }
    if (model.visible) drape(dt, state.sit || 0);
  }
  pose.hipHeight = base.y;
  pose.reset = () => {
    gesture = pivot = previousSpeed = effort = phase = move = run = air = compress = lean = glance = 0;
    impact = sideStep = reverse = grade = 0;
    wasGrounded = true;
    for (const leg of legs) leg.ground = 0;
    pose(0, 0);
  };
  return pose;
}
