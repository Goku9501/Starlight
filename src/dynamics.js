// Metres, seconds, kilograms. The GLBs face local +Z. Positive lateral
// velocity and yaw turn the vehicle to the driver's left (local +X).
import { MathUtils as M } from 'three';

export const STEP = 1 / 120;
const G = 9.81;
const clamp = M.clamp;
const approach = (x, to, rate) => x + clamp(to - x, -rate * STEP, rate * STEP);
const { abs, min, max, sign, atan, atan2, tan, tanh, sqrt, cos, sin } = Math;

// Effective wheel power in kW, launch force in N, CdA in m², CG height
// in m. These are tuning values for the fictional fleet. The EV is direct
// drive. Other shift points are road speeds in m/s at full throttle.
const setups = {
  V01: {
    mass: 2260,
    power: 108,
    launch: 8500,
    drag: 1.08,
    cg: 0.72,
    lock: 0.56,
    brake: 8.6,
    grip: 0.96,
    frontDrive: 0.45,
    shifts: [8, 15.5, 23],
    ride: 1.55,
    roll: 0.076,
    steer: [3.5, 16, 5, 19],
  },
  V02: {
    mass: 1120,
    power: 93,
    launch: 6700,
    drag: 0.58,
    cg: 0.4,
    lock: 0.57,
    brake: 9.5,
    grip: 1.04,
    frontDrive: 0.55,
    shifts: [],
    ride: 1.88,
    roll: 0.053,
    steer: [4.8, 21, 6, 23],
  },
  V03: {
    mass: 570,
    power: 17,
    launch: 1980,
    drag: 0.71,
    cg: 0.49, // Low-mounted cargo keeps steady cornering inside the triangular wheel footprint.
    lock: 0.61,
    brake: 7.7,
    grip: 0.84,
    frontDrive: 0,
    shifts: [6.3, 12, 18],
    ride: 1.71,
    roll: 0.083,
    steer: [4.4, 19.5, 5.6, 22],
  },
  V04: {
    mass: 8450,
    power: 228,
    launch: 18900,
    drag: 3.46,
    cg: 1.04,
    lock: 0.55,
    brake: 7.35,
    grip: 0.89,
    frontDrive: 0,
    shifts: [4.7, 8.6, 13, 17, 21],
    ride: 1.24,
    roll: 0.089,
    steer: [2.85, 13, 4, 16],
  },
  V05: {
    mass: 790,
    power: 86,
    launch: 5290,
    drag: 0.94,
    cg: 0.51,
    lock: 0.6,
    brake: 9.2,
    grip: 0.98,
    frontDrive: 0.37,
    shifts: [9, 17, 26, 33],
    ride: 1.46,
    roll: 0.073,
    steer: [5.4, 24, 6.6, 25],
  },
};
const surfaces = {
  asphalt: [1, 0.014],
  paving: [0.91, 0.019],
  gravel: [0.67, 0.036],
  earth: [0.53, 0.058],
};
// Coefficient of friction and rolling resistance by contact material.
const offRoad = { ...surfaces, gravel: [0.815, 0.036 * 0.74], earth: [0.675, 0.058 * 0.74] };
export function tireMaterial(type, surface) {
  return (type === 'V05' ? offRoad : surfaces)[surface] || surfaces.earth;
}
export function resetDynamics(v) {
  const gear = v.runningGear;
  Object.assign(v, {
    speed: 0,
    steerAngle: 0,
    braking: false,
    impact: 0,
    drift: 0,
    moor: null,
    dockBlocked: 0,
  });
  v.motion = {
    setup: setups[v.type],
    // Rear tandem bogies use the centre of their contact patch.
    front: gear?.front,
    rear: gear?.rear,
    wheelbase: gear?.wheelbase,
    remainder: 0,
    lateral: 0,
    yawRate: 0,
    roadAngle: 0,
    pedal: 0,
    pressure: 0,
    gear: 1,
    cruise: 0,
    trim: 0,
    shiftTime: 0,
    reverseDelay: 0,
    contactHold: 0,
    blockedSign: 0,
    ax: 0,
    ay: 0,
    height: v.root.position.y,
    vertical: 0,
    separation: 0,
    unload: 0,
    free: null,
    heave: 0,
    roll: 0,
    rollRate: 0,
    pitch: 0,
    pitchRate: 0,
    grade: 0,
    bank: 0,
    normal: 1,
    probe: 0,
    safeSpeed: Infinity,
  };
  gear?.advance(0, 0);
}

export function controlsFor(keys, input = {}) {
  const forward = keys.has('w') || keys.has('arrowup');
  const back = keys.has('s') || keys.has('arrowdown');
  input.direction = Number(forward) - Number(back);
  input.steer =
    Number(keys.has('a') || keys.has('arrowleft')) - Number(keys.has('d') || keys.has('arrowright'));
  input.brake = keys.has(' ') || (forward && back);
  input.full = keys.has('shift');
  input.cruise = keys.has('cruise');
  input.parking = keys.has('x');
  return input;
}

// A direction change must first bring the vehicle to rest. The service
// brake holds it there. Only a sustained opposite pedal selects reverse.
function pedals(v, input) {
  const m = v.motion;
  if (input.direction !== m.blockedSign) m.contactHold = m.blockedSign = 0;
  m.contactHold = max(0, m.contactHold - STEP);
  if (!input.direction) m.reverseDelay = 0;
  m.reverseDelay = max(0, m.reverseDelay - STEP);
  const opposing = input.direction * v.speed < 0;
  v.braking = input.brake || opposing || m.reverseDelay > 0 || m.blockedSign !== 0;
  const drive = v.braking ? 0 : input.direction;
  let demand = input.parking && m.setup ? 0 : drive * (input.full ? 1 : 0.82);
  let pressure = v.braking ? 1 : 0;
  // Cruise captures road speed. The integral trim supplies the power
  // needed to hold that speed on a slope without stamping on the brakes.
  if (!input.cruise) {
    m.cruise = m.trim = 0;
  } else if (!v.braking) {
    if (!m.cruise) m.cruise = v.speed > 3 ? min(v.spec.maxSpeed, v.speed) : 12.5;
    if (!input.full) {
      const error = m.cruise - v.speed;
      if (abs(error) < 2) m.trim = clamp(m.trim + error * STEP * 0.32, -0.16, 0.8);
      const control = error * 0.48 + m.trim;
      demand = clamp(control, 0, 0.82);
      pressure = clamp(-control * 0.52, 0, 0.45);
    }
  }
  m.pedal = approach(m.pedal, demand, v.braking ? 22 : drive ? 6.4 : 9);
  m.pressure = approach(m.pressure, pressure, v.braking ? 14 : 19);
  // Release the residual line pressure at rest. It must never generate
  // a drive force in the opposite direction on the next contact step.
  if (!v.braking && !v.speed) m.pressure = 0;
  return opposing;
}

function velocity(v, opposing, next) {
  const m = v.motion;
  // Prevent brake forces from launching a stopped vehicle backwards.
  if (
    (v.braking && (next * v.speed <= 0 || abs(next) < 0.04)) ||
    (!m.pedal && abs(next) < 0.045 && abs(v.speed) < 0.13)
  ) {
    if (opposing) m.reverseDelay = 0.24;
    v.speed = 0;
    m.pedal = 0;
  } else v.speed = next;
}

function driveForce(v, input) {
  const m = v.motion,
    s = m.setup,
    speed = abs(v.speed);
  const limit = m.pedal < 0 ? v.spec.reverseSpeed : input.full ? v.spec.boostSpeed : v.spec.maxSpeed;
  // Lift the throttle at the governor. Releasing Shift never applies brakes.
  const governor = 1 - M.smoothstep(speed, limit * 0.91, limit * 1.025);
  if (v.braking || m.pedal === 0 || governor === 0) return 0;
  if (m.pedal < 0) return m.pedal * 0.62 * s.launch * governor;
  let ratio = 1;
  if (s.shifts.length) {
    m.shiftTime = max(0, m.shiftTime - STEP);
    const factor = input.full ? 1 : 0.86;
    if (!m.shiftTime) {
      const prior = m.gear;
      if (speed > s.shifts[m.gear - 1] * factor) m.gear++;
      else if (m.gear > 1 && speed < s.shifts[m.gear - 2] * factor * 0.72) m.gear--;
      if (prior !== m.gear) m.shiftTime = 0.19;
    }
    ratio = (1 - 0.53 * sin((Math.PI * m.shiftTime) / 0.19)) / (1 + 0.105 * (m.gear - 1));
  }
  return m.pedal * governor * min(s.launch * ratio, (s.power * 1000) / max(speed, 1));
}

// Brush-like saturation with a combined force limit. Asking a tire to
// brake or accelerate uses part of the grip available to corner.
function cornerForce(slip, load, limit, longitudinal) {
  const remaining = sqrt(max(0, limit * limit - longitudinal * longitudinal));
  return remaining * tanh((16.5 * load * slip) / max(1, remaining));
}

export function roadStep(v, input) {
  const m = v.motion,
    s = m.setup;
  const opposing = pedals(v, input);
  const u = v.speed,
    speed = abs(u),
    side = m.lateral,
    r = m.yawRate;
  const a = m.front,
    b = m.rear,
    L = m.wheelbase;
  const normal = G * m.normal;
  // Load transfer follows longitudinal tire force, not road slope.
  const frontShare = clamp((b - (s.cg * m.ax) / normal) / L, 0.18, 0.82);
  const frontLoad = normal * frontShare,
    rearLoad = normal - frontLoad;
  // The front tires reach a shoulder or a patch of dirt before the rear
  // axle. Use their own grip budgets even when the body is still on tarmac.
  const frontLimit = s.grip * m.frontGrip * frontLoad * (1 - 0.18 * (v.damage?.suspension || 0)),
    rearLimit = s.grip * m.rearGrip * rearLoad;
  const grip = frontLimit + rearLimit;
  // Limit keyboard lock at speed, but keep tight maneuvers available
  // at parking speeds. Wheel angle drives yaw through the contact forces.
  const cornering = min(grip, v.type === 'V03' ? 4.85 : v.type === 'V04' ? 5.55 : (s.cornering ?? 8.7));
  // Give the rack extra travel while the car turns in. As yaw builds,
  // taper back to the sustained cornering limit and trim any overshoot.
  const ratio = (r * u * input.steer) / max(1, cornering);
  const turnIn = 1 - M.smoothstep(ratio, 0.5, 0.98);
  const trim = M.smoothstep(ratio, 1.09, 1.25);
  const gain = 1.11 + 0.24 * turnIn - 0.23 * trim;
  const maxAngle = min(s.lock, atan((L * cornering * gain) / max(1, u * u)));
  // Ease power and countersteer progressively as the rear tires saturate.
  // The narrow trike needs earlier intervention. Leave reverse and deliberate
  // handbrake slides to the driver. All corrections still use the tire forces.
  const rearSlip = atan2(b * r - side, max(2.4, speed));
  const excess = max(0, abs(rearSlip) - (v.type === 'V03' ? 0.036 : 0.073) * m.rearGrip);
  const assist = input.parking ? 0 : M.smoothstep(u, 1.25, 4.4) * M.smoothstep(excess, 0, 0.058);
  const target = clamp(input.steer * maxAngle - assist * rearSlip * 1.6, -s.lock, s.lock);
  const [turnRate, turnDamp, centerRate, centerDamp] = s.steer;
  const counter = input.steer * m.roadAngle < 0;
  const steerRate = !input.steer ? centerRate : counter ? centerRate * 1.15 : turnRate;
  const steerDamp = !input.steer ? centerDamp : counter ? centerDamp * 1.15 : turnDamp;
  m.roadAngle = approach(m.roadAngle, M.damp(m.roadAngle, target, steerDamp, STEP), steerRate);
  v.steerAngle = m.roadAngle / s.lock;
  const c = cos(m.roadAngle),
    d = sin(m.roadAngle);

  const drive = ((1 - 0.85 * assist) * driveForce(v, input) * (1 - 0.53 * (v.damage?.power || 0))) / s.mass;
  // When sliding under service braking, release some pressure to recover
  // lateral grip. Full straight-line braking and handbrake lock stay available.
  const braking = sign(u) * m.pressure * (1 - 0.42 * assist) * min(s.brake, grip * 0.965);
  const frontX = clamp(drive * s.frontDrive - braking * frontShare, -frontLimit, frontLimit);
  let rearX = clamp(drive * (1 - s.frontDrive) - braking * (1 - frontShare), -rearLimit, rearLimit);
  if (input.parking && speed > 0.01) rearX = -sign(u) * rearLimit * 0.99;

  // Resolve slip in each axle's own frame, including yaw and reverse.
  const frontV = side + a * r;
  const frontSlip = atan2(u * d - frontV * c, max(2.4, abs(u * c + frontV * d)));
  const frontY = cornerForce(frontSlip, frontLoad, frontLimit, frontX);
  const rearY = cornerForce(rearSlip, rearLoad, rearLimit, rearX);
  const fy = frontY * c + frontX * d;
  const lateral = fy + rearY;
  const fx = frontX * c - frontY * d + rearX;
  const rollingDrag = normal * (m.rolling + 0.036 * (v.damage?.suspension || 0));
  const engineDrag =
    (v.type === 'V02' ? 0.88 : 0.32 + 0.015 * speed) * (1 - abs(m.pedal)) * min(1, speed / 2);
  const resistance =
    (rollingDrag + engineDrag * (1 - m.pressure)) * sign(u) + (0.5 * 1.225 * s.drag * u * speed) / s.mass;
  // Gravity along the forward and cross slopes. Auto-hold below walking
  // speed keeps an unattended vehicle stationary on a hill.
  const ax = fx - resistance - normal * m.grade;
  velocity(v, opposing, u + (ax + r * side) * STEP);
  if (speed < 0.04 && input.direction * v.speed < 0) v.speed = 0;
  if ((input.parking || !m.pedal) && speed < 0.06 && abs(v.speed) < 0.06) v.speed = 0;

  const yawInertia = L * L * (v.type === 'V04' ? 0.325 : v.type === 'V05' ? 0.258 : 0.27);
  const dr = (a * fy - b * rearY) / yawInertia;
  const dynamic = M.smoothstep(Math.hypot(u, side), 1.25, 4.4);
  const lowYaw = (v.speed * tan(m.roadAngle)) / L;
  m.yawRate = M.lerp(lowYaw, r + dr * STEP, dynamic);
  m.lateral = M.lerp(b * lowYaw, side + (lateral - u * r - normal * m.bank) * STEP, dynamic);
  m.ax = M.damp(m.ax, fx, 12, STEP);
  m.ay = M.damp(m.ay, lateral, 14, STEP);
  v.drift = atan2(-m.lateral, max(0.5, abs(v.speed)));
  m.mu = grip / normal;
  m.brakeCapacity = min(s.brake, grip * 0.965);
}

// A damped sprung body, independent of the tire contact plane. Chassis
// heave is travel-limited so a curb cannot lift the wheels off the road.
export function suspensionStep(m, ground) {
  const w = 2 * Math.PI * m.setup.ride;
  const spring = (error, rate) => rate + STEP * (w * w * error - 1.52 * w * rate);
  m.heave = spring(ground - m.height, m.heave);
  m.height += m.heave * STEP;
  if (abs(m.height - ground) > 0.085) {
    m.height = ground + sign(m.height - ground) * 0.085;
    m.heave = 0;
  }
  const pitch = m.grade + clamp(m.ax * 0.006, -0.065, 0.055);
  const roll = m.bank + clamp((m.ay * m.setup.roll) / G, -0.105, 0.105);
  m.pitchRate = spring(pitch - m.pitch, m.pitchRate);
  m.rollRate = spring(roll - m.roll, m.rollRate);
  m.pitch += m.pitchRate * STEP;
  m.roll += m.rollRate * STEP;
}

// The working boat has thrust and hull drag, no tire forces. Rudder
// authority grows with water flow. It cannot spin in place without thrust.
export function waterStep(v, input, power = 1) {
  const m = v.motion,
    opposing = pedals(v, input),
    u = v.speed,
    side = m.lateral;
  const speed = abs(u),
    limit = m.pedal < 0 ? v.spec.reverseSpeed : input.full ? v.spec.boostSpeed : v.spec.maxSpeed;
  v.steerAngle = M.damp(v.steerAngle, input.steer, 6.2, STEP);
  const thrust =
    v.braking || m.pressure > 0
      ? -sign(u) * m.pressure * 4.35
      : power * m.pedal * (m.pedal < 0 ? 2.65 : 4.6) * (1 - M.smoothstep(speed, limit * 0.85, limit * 1.08));
  const drag = u * (0.13 + 0.007 * speed);
  const turn = (v.steerAngle * u) / (7.3 + 0.78 * speed);
  m.yawRate = M.damp(m.yawRate, turn, 3.0, STEP);
  m.lateral = M.damp(side, -u * m.yawRate * 0.41, 2.8, STEP);
  velocity(v, opposing, u + (thrust - drag + m.yawRate * side) * STEP);
  m.ax = M.damp(m.ax, thrust - drag, 4, STEP);
  m.ay = M.damp(m.ay, u * m.yawRate, 4, STEP);
  if (!v.speed && v.braking) {
    m.lateral = 0;
    m.yawRate = 0;
  }
}
