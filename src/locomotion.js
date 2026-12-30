import { fitFabric } from './fabric.js';
import { MathUtils as M } from 'three';

const { sin, cos, acos, atan2, hypot, PI } = Math;
const tau = 2 * PI;
const damp = (a, b, rate, dt) => M.lerp(a, b, 1 - Math.exp(-rate * dt));
const angle = (x) => acos(M.clamp(x, -1, 1));

// Distinct human locomotion personalities per character identity (C01-C18) & NPC archetype.
const PERSONALITY_PRESETS = {
  relaxed: { strideScale: 0.96, armScale: 0.88, hipTwist: 0.9, posture: 0.015, headScan: 1.15 },
  confident: { strideScale: 1.06, armScale: 1.08, hipTwist: 1.12, posture: -0.018, headScan: 0.8 },
  elderly: { strideScale: 0.83, armScale: 0.74, hipTwist: 0.72, posture: 0.052, headScan: 0.95 },
  energetic: { strideScale: 1.09, armScale: 1.22, hipTwist: 1.15, posture: 0.012, headScan: 1.35 },
  tourist: { strideScale: 0.92, armScale: 0.92, hipTwist: 0.88, posture: 0.005, headScan: 1.65 },
  worker: { strideScale: 0.98, armScale: 0.86, hipTwist: 0.92, posture: 0.028, headScan: 0.75 },
  jogger: { strideScale: 1.12, armScale: 1.25, hipTwist: 1.08, posture: 0.025, headScan: 0.65 },
  explorer: { strideScale: 1.02, armScale: 1.05, hipTwist: 1.04, posture: 0.008, headScan: 1.1 },
};

const CHARACTER_PERSONALITY = {
  C01: 'confident',
  C02: 'relaxed',
  C03: 'energetic',
  C04: 'tourist',
  C05: 'worker',
  C06: 'relaxed',
  C07: 'explorer',
  C08: 'worker',
  C09: 'elderly',
  C10: 'confident',
  C11: 'worker',
  C12: 'energetic',
  C13: 'relaxed',
  C14: 'tourist',
  C15: 'confident',
  C16: 'elderly',
  C17: 'elderly',
  C18: 'elderly',
};

// The feet of the reference rigs have different bind heights and lateral
// offsets. Solve in the sagittal plane with biomechanical heel-to-toe rockers,
// pelvic counter-rotation & oblique weight transfer, and velocity-matched foot planting.
export function createLocomotion(model, id, options = {}) {
  const bone = (name) => model.getObjectByName(name);
  const pelvis = bone('Pelvis');
  if (!pelvis) {
    const noop = () => {};
    noop.stateName = 'idle';
    return noop;
  }
  const drape = fitFabric(model);
  const base = pelvis.position.clone(),
    chest = bone('Torso'),
    head = bone('Head');
  const numId = Number(String(id).replace(/\D/g, '')) || 1;
  const seed = options.phaseSeed ?? numId * 1.73;
  const personalityKey = options.personality || CHARACTER_PERSONALITY[id] || 'relaxed';
  const trait = PERSONALITY_PRESETS[personalityKey] || PERSONALITY_PRESETS.relaxed;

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
      slope: 0,
      planted: false,
      lateralStep: 0,
    };
  });
  const len = (legs[0].height + legs[1].height) / 2;
  const elderly = personalityKey === 'elderly' || ['C09', 'C16', 'C17', 'C18'].includes(id);

  let phase = (options.initialPhase ?? 0) % 1,
    time = seed,
    idleTime = 0,
    move = 0,
    jog = 0,
    run = 0,
    sprint = 0,
    air = 0,
    compress = 0,
    lean = 0,
    gesture = 0,
    greetBlend = 0,
    pivot = 0,
    previousSpeed = 0,
    effort = 0,
    glance = 0,
    impact = 0,
    sideStep = 0,
    reverse = 0,
    grade = 0,
    stairBlend = 0;
  let wasGrounded = true;
  let stateName = 'idle';

  function resolveStateName(speed, grounded, vertical, turn, state) {
    if (state.climb != null) return 'climb_ladder';
    if (state.swimming) return 'swim';
    if (state.sit > 0.25) return state.driving ? 'sit_drive' : 'sit_bench';
    if (state.work) return 'work';
    if (!grounded) return vertical > 0.6 ? 'jump' : 'fall';
    if (compress > 0.11) return 'heavy_land';
    if (compress > 0.045) return 'soft_land';
    if (state.greet > 0.25) return 'greet';
    if (speed < 0.12) {
      if (Math.abs(turn) > 0.9) return 'turn_in_place';
      if (idleTime > 4.5) return 'look_around';
      return idleTime > 1.8 ? 'relaxed_idle' : 'idle';
    }
    if (state.back) return 'walk_back';
    if (Math.abs(state.strafe || 0) > 0.3) return state.strafe > 0 ? 'strafe_right' : 'strafe_left';
    if (effort > 0.24 && speed < 1.3) return 'starting';
    if (effort < -0.24 && speed < 1.6) return 'stopping';
    if (state.stairs || stairBlend > 0.35) return 'stairs';
    if (grade > 0.12) return 'uphill';
    if (grade < -0.12) return 'downhill';
    if (speed >= 5.8) return 'sprint';
    if (speed >= 3.8) return 'run';
    if (speed >= 2.35) return 'jog';
    if (speed >= 1.78) return 'fast_walk';
    if (speed >= 1.15) return 'walk';
    return 'slow_walk';
  }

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

    if (grounded && speed < 0.12 && Math.abs(turn) < 0.4) idleTime += dt;
    else idleTime = Math.max(0, idleTime - dt * 4);

    effort = damp(effort, grounded ? acceleration / 16 : 0, 11, dt);
    move = damp(move, M.smoothstep(speed, 0, 1.05), 16, dt);
    jog = damp(jog, M.smoothstep(speed, 1.85, 3.2), 11, dt);
    run = damp(run, M.smoothstep(speed, 2.0, 4.6), 9, dt);
    sprint = damp(sprint, M.smoothstep(speed, 4.8, 6.8), 10, dt);
    air = damp(air, grounded ? 0 : 1, grounded ? 19 : 13, dt);
    lean = damp(lean, M.clamp(turn * speed * 0.013, -0.21, 0.21), 9, dt);
    glance = damp(glance, look, 6, dt);
    gesture = damp(gesture, talking, 9, dt);
    greetBlend = damp(greetBlend, state.greet || 0, 10, dt);

    if (!grounded) impact = Math.max(impact, -vertical);
    if (grounded && !wasGrounded) {
      compress = M.clamp(0.055 + impact * 0.013, 0.072, 0.24);
      impact = 0;
    }
    sideStep = damp(sideStep, state.strafe || 0, 14, dt);
    reverse = damp(reverse, state.back ? 1 : 0, 15, dt);
    const rawGrade = surface && grounded ? M.clamp(surface(0, 0.34) - surface(0, -0.34), -0.32, 0.36) : 0;
    grade = damp(grade, rawGrade, 10, dt);
    stairBlend = damp(stairBlend, state.stairs ? 1 : M.smoothstep(Math.abs(rawGrade), 0.19, 0.3), 8, dt);
    wasGrounded = grounded;
    compress = damp(compress, 0, 12, dt);

    // Velocity-matched stride length: stance foot travels backward at exact -speed -> zero foot sliding!
    // Shorten careful steps and uphill strides. Maintain cadence as the
    // character accelerates rather than stretching the knees at low speed.
    const walkStride = len * (elderly ? 1.54 : 1.84 * trait.strideScale)
      * M.lerp(.76,1,M.smoothstep(speed,.4,1.62)) * (1-.12*stairBlend);
    const runStride = len * (3.92 + 0.35 * sprint);
    const stride = M.lerp(walkStride, runStride, run);
    // Double-support contact during walking (0.525 > 0.5 ensures continuous ground support & zero hover),
    // smoothly shortening to true aerial flight (< 0.5) when jogging/running!
    const contact = M.lerp(0.52, 0.23, run);

    phase = (phase + (grounded ? travel / Math.max(0.2, stride) : dt * 0.24)) % 1;
    const beat = tau * phase;
    const swing = cos(beat + (0.5 - contact) * PI);
    const idle = (1 - move) * (1 - air);

    // Subtle double-frequency COM bobbing: lowest at weight acceptance, highest at mid-stance.
    const walkBob = len * 0.016 * move * (1 - run) * (0.5 - 0.5 * cos(2 * beat + 0.35));
    let dip = walkBob + len * (0.008 + compress + run * 0.048 * (1 + cos(2 * beat - 1.3)));

    for (const leg of legs) {
      const t = (phase + (leg.sign < 0 ? 0 : 0.5)) % 1;
      const inSwing = t > contact;
      const planted = leg.planted, lastZ=leg.z, lastX=leg.lateralStep;
      leg.planted = !inSwing && grounded && air < 0.2;
      const u = M.clamp((t - contact) / (1 - contact), 0, 1);
      const arc = sin(PI * u);
      // Smooth Hermite swing recovery with velocity-matched heel-strike and toe-off.
      const recovery = u * u * (3 - 2 * u);
      const z = (contact / 2 - t + recovery) * stride;
      const stairLift = stairBlend * 0.12 * arc;
      const lift = len * arc * arc * (0.145 + 0.07 * jog + run * (0.39 + 0.18 * sin(tau * u))) + stairLift;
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

      // Biomechanical ankle rocker:
      // - Stance push-off (late stance): subtle heel-lift plantarflexion
      // - Swing: toe clearance dorsiflexion -> heel-strike preparation
      const swingToe = (0.16 + 0.58 * run) * arc * arc * (1 - 1.42 * u);
      const stanceRoll = !inSwing && move > 0.1 ? M.smoothstep(t, contact * 0.72, contact) * 0.065 * move * (1 - run) : 0;
      leg.toe = (swingToe - stanceRoll) * move + air * 0.29;

      // Carry each planted sole in the prior world frame through changes of
      // heading and speed. Release it progressively before the next swing.
      leg.lateralStep = -sideStep * move * z * .64;
      if (state.heading!==undefined && planted && leg.planted && leg.heading!==undefined && dt>0) {
        const a=state.heading, da=a-leg.heading;
        const dx=state.travelX || 0, dz=state.travelZ || 0;
        const localX=leg.lateral+lastX;
        const lockedZ=lastZ*cos(da)+localX*sin(da)-dx*sin(a)-dz*cos(a);
        const lockedX=localX*cos(da)-lastZ*sin(da)-dx*cos(a)+dz*sin(a)-leg.lateral;
        const lock=move*(1-M.smoothstep(t/contact,.72,1))*(1-air);
        leg.z+=M.clamp(lockedZ-leg.z,-.085,.085)*lock;
        leg.lateralStep+=M.clamp(lockedX-leg.lateralStep,-.065,.065)*lock;
      }
      leg.heading=state.heading;
      const h = surface && grounded ? surface(leg.lateral+leg.lateralStep, leg.z) : 0;
      // Read toe and heel separately on a grade. Ease the ankle back to
      // neutral as the foot unloads and during the airborne stride.
      const heel = surface && leg.planted ? surface(leg.lateral+leg.lateralStep,leg.z-.085) : h;
      const toe = surface && leg.planted ? surface(leg.lateral+leg.lateralStep,leg.z+.145) : h;
      leg.slope=damp(leg.slope,M.clamp(atan2(toe-heel,.23),-.27,.27),22,dt);
      leg.ground = damp(leg.ground, M.clamp(h, -0.19, 0.22), 29, dt);
      leg.lift += leg.ground + arc * arc * pivot * 0.057;
      leg.z += leg.sign * M.clamp(turn * 0.012, -0.093, 0.093) * pivot * (contact / 2 - t + recovery);

      // Clamp reach so knee never hyperextends or snaps straight
      const reach = leg.upper + leg.lower - 0.004;
      dip = Math.max(dip, leg.height - leg.lift - Math.sqrt(Math.max(0, reach * reach - leg.z * leg.z - leg.lateralStep**2)));
    }

    // Natural pelvis weight-shift (lateral sway over stance leg + axial counter-rotation + oblique tilt)
    const idleShift = sin(time * 0.85) * 0.014 * idle * M.smoothstep(idleTime, 1.0, 3.0);
    pelvis.position.y = base.y - dip;
    pelvis.position.x = base.x + len * (0.023 * sin(beat) * move * (1 - 0.35 * run) + idleShift);

    const hipYaw = -swing * move * (0.068 + 0.045 * run) * trait.hipTwist;
    const hipOblique = sin(beat) * move * (0.026 * (1 - 0.4 * run)) * trait.hipTwist;
    pelvis.rotation.set(0, hipYaw, hipOblique);

    // Opposing thoracic counter-rotation (cancels hipYaw and swings shoulders opposite to legs)
    const chestTwist = swing * move * (0.135 + run * 0.095) * trait.hipTwist;
    const breath = sin(time * 2.45);
    const lookAroundYaw =
      idle * M.smoothstep(idleTime, 2.5, 5.0) * 0.26 * sin(time * 0.55 * trait.headScan) * cos(time * 0.23);

    chest.rotation.set(
      0.36 * grade * move +
        0.094 * effort +
        0.016 +
        trait.posture +
        0.19 * run +
        0.06 * sprint +
        0.12 * air +
        compress +
        0.018 * breath * idle,
      chestTwist + M.clamp(turn * 0.024, -0.19, 0.19),
      -lean - hipOblique * 0.65 + 0.022 * sin(beat) * move + 0.014 * sin(time) * idle,
    );
    head.rotation.set(
      -0.1 * run - 0.05 * sprint - 0.58 * compress + 0.022 * breath + gesture * 0.075 * sin(time * 5.4),
      -(chestTwist + hipYaw) * 0.72 + glance + lookAroundYaw + 0.08 * sin(time * 1.1) * idle,
      0.55 * lean - 0.015 * sin(beat) * move,
    );

    for (const leg of legs) {
      const { hip, knee, ankle, upper: a, lower: b, sign, shoulder, elbow, free } = leg;
      const down = leg.height - dip - leg.lift;
      const d = M.clamp(hypot(down, leg.z, leg.lateralStep), Math.abs(a - b) + 0.001, a + b);
      const thigh = -atan2(leg.z, down) - angle((a * a + d * d - b * b) / (2 * a * d));
      const shin = thigh + angle((d * d - a * a - b * b) / (2 * a * b));

      // Counteract pelvis oblique tilt at the hip/ankle so legs stay vertical and feet stay flat
      hip.rotation.z = -hipOblique * 0.75 + atan2(leg.lateralStep,Math.max(.1,down));
      ankle.rotation.z = -hip.rotation.z;
      hip.rotation.x = thigh - leg.thighBind;
      knee.rotation.x = shin - leg.shinBind - hip.rotation.x;
      ankle.rotation.x = -0.36 * grade - 0.76 * leg.slope + leg.toe - knee.rotation.x - hip.rotation.x;

      // Natural opposing arm pendulum with relaxed wrist follow-through
      const arm = -sign * (swing * move + pivot * 0.18 * cos(beat)) * trait.armScale;
      // Forearms follow shoulder reversals a fraction of a beat later.
      const follow = -sign * cos(beat + (0.5-contact)*PI - .32) * move;
      if (free) {
        leg.wrist.rotation.set(-0.06 * run + 0.105 * follow, sign * 0.14 * run, -sign * 0.04 * move);
      }
      shoulder.rotation.set(
        free
          ? (0.33 + 0.44 * run + 0.12 * sprint) * arm + run * 0.3 + sign * air * 0.42 + 0.026 * breath * idle
          : 0.018 * arm,
        free ? sign*(.09*run+.045*move)*Math.max(0,-arm) : 0,
        free ? sign * (0.06 + air * 0.32 + 0.09 * run + 0.05 * Math.abs(effort)) : 0,
      );
      // Slight elbow flexion on forward arm swing, extending gently on backswing
      const swingFlex = Math.max(0, -follow) * 0.21 * move;
      elbow.rotation.x = free
        ? -0.095 - move * 0.12 - swingFlex - jog * 0.22 - run * 0.85 - air * 0.36 + 0.06 * arm
        : 0;
      if (free && sign < 0) {
        elbow.rotation.x -= gesture * (1.08 + 0.22 * cos(time * 4.6));
        shoulder.rotation.z -= gesture * (0.16 + 0.09 * sin(time * 3));
        // Friendly greeting wave with right arm
        if (greetBlend > 0.01) {
          shoulder.rotation.x = M.lerp(shoulder.rotation.x, -1.95, greetBlend);
          shoulder.rotation.z = M.lerp(shoulder.rotation.z, -0.45 + 0.18 * sin(time * 9.5), greetBlend);
          elbow.rotation.x = M.lerp(elbow.rotation.x, -0.85 + 0.22 * sin(time * 9.5), greetBlend);
        }
      }
    }

    if (state.sit) {
      const w = state.sit;
      pelvis.rotation.set(0, 0, 0);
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
      pelvis.rotation.set(0, sin(t) * 0.08, 0);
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

    stateName = resolveStateName(speed, grounded, vertical, turn, state);
    pose.stateName = stateName;
    if (model.visible) drape(dt, state.sit || 0);
  }

  pose.hipHeight = base.y;
  pose.personality = personalityKey;
  pose.stateName = stateName;
  pose.reset = () => {
    gesture = greetBlend = pivot = previousSpeed = effort = phase = move = jog = run = sprint = air = compress = lean = glance = 0;
    impact = sideStep = reverse = grade = stairBlend = idleTime = 0;
    wasGrounded = true;
    stateName = 'idle';
    pose.stateName = stateName;
    pelvis.rotation.set(0, 0, 0);
    for (const leg of legs) { leg.slope = leg.ground = 0; leg.heading=undefined; leg.planted=false; }
    pose(0, 0);
  };
  return pose;
}
