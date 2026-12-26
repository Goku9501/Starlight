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
    glance = 0;
  let wasGrounded = true;

  function pose(dt, speed, grounded = true, vertical = 0, turn = 0, look = 0, surface = null, talking = 0) {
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
    if (grounded && !wasGrounded) compress = 0.135;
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
      leg.z = M.lerp(move * z, kneeUp * len * 0.29, air);
      leg.lift = M.lerp(
        move * lift,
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
      hip.rotation.x = thigh - leg.thighBind;
      knee.rotation.x = shin - leg.shinBind - hip.rotation.x;
      ankle.rotation.x = leg.toe - knee.rotation.x - hip.rotation.x;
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
    if (model.visible) drape(dt);
  }
  pose.reset = () => {
    gesture = pivot = previousSpeed = effort = phase = move = run = air = compress = lean = glance = 0;
    wasGrounded = true;
    for (const leg of legs) leg.ground = 0;
    pose(0, 0);
  };
  return pose;
}
