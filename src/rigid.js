// Free rigid-body motion between load-bearing road contacts. Linear and
// angular momentum are expressed per kg in world space. Local axes are
// +Z forward, +X left, +Y up, with the origin at the unladen tire plane.
import { Vector3, Quaternion, MathUtils as M } from 'three';
import { STEP } from './dynamics.js';
import { damageAt } from './damage.js';

const G = 9.81;
const vec = () => new Vector3();
const up = vec(), forward = vec(), axis = vec(), torque = vec(), velocity = vec(), lateral = vec();
const inverse = new Quaternion(), delta = new Quaternion();
// Approximate load-bearing roof height, width fraction, aft and forward
// extents as fractions of half-length. Exclude antennas and loose cargo.
const profiles = {
  V01: [2.76, 0.82, -0.9, 0.71],
  V02: [1.43, 0.71, -0.57, 0.25],
  V03: [1.81, 0.79, -0.9, 0.51],
  V04: [2.89, 0.8, -0.73, 0.58],
  V05: [1.43, 0.58, -0.43, 0.28],
};

function patch(x, y, z, wheel) {
  return { local: new Vector3(x, y, z), wheel, arm: vec(), normal: vec(), point: vec(), friction: vec() };
}

function hull(v) {
  const { halfW: w, halfL: l } = v.spec, { cg } = v.motion.setup;
  const [h, width, aft, fore] = profiles[v.type];
  const contacts = v.runningGear.wheels.map(wheel =>
    patch(wheel.position.x, -cg, wheel.position.z, wheel));
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      contacts.push(patch(s * w * 0.91, v.runningGear.radius - cg, d * l * 0.98));
      contacts.push(patch(s * w * width, h - cg, (d > 0 ? fore : aft) * l));
      contacts.push(patch(s * w, h * 0.47 - cg, d * l * 0.52));
    }
  }
  return contacts;
}

// Diagonal inertia about the mass centre, rotated into the current frame.
// The heavy lower chassis contributes more than the canopy to roll inertia.
function applyInverse(b, v) {
  return v.applyQuaternion(inverse).multiply(b.invI).applyQuaternion(b.q);
}

export function release(v, vertical, trip = 0) {
  const m = v.motion, { cg } = m.setup, { halfW: w, halfL: l } = v.spec;
  const q = v.root.quaternion;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  const h = profiles[v.type][0] * 0.76;
  const I = new Vector3((4*l*l+h*h)/12, (l*l+w*w)/3, (4*w*w+h*h)/12);
  // Split the incoming speed between the horizontal and vertical axes
  // on a ramp. Unsupported motion can never add takeoff energy.
  const speed = Math.hypot(v.speed, m.lateral);
  vertical = M.clamp(vertical, -speed * 0.55, speed * 0.55);
  const scale = speed ? Math.sqrt(1 - (vertical / speed) ** 2) : 1;
  const linear = new Vector3(s*v.speed+c*m.lateral,0,c*v.speed-s*m.lateral).multiplyScalar(scale);
  linear.y = vertical;
  const spin = new Vector3(-M.clamp(m.pitchRate,-1.35,1.35), m.yawRate, M.clamp(m.rollRate,-2,2));
  // A low side strike imparts a moment about the longitudinal axis.
  spin.z += M.clamp(trip * cg / I.z, -7, 7);
  const body = m.free = {
    q, linear, centre: new Vector3(0,cg,0).applyQuaternion(q).add(v.root.position),
    angular: spin.multiply(I).applyQuaternion(q), omega: vec(),
    invI: new Vector3(1/I.x,1/I.y,1/I.z), contacts: hull(v),
    wheelSpeed: v.speed, idle: 0, air: 0, time: 0, cooldown: 0, gap: 0, grounded: 0,
    asleep: false, inverted: false, compression: 0,
  };
  m.cruise = m.trim = m.pressure = m.pedal = m.blockedSign = 0;
  v.braking = false;
  return body;
}

// Track the vertical motion supported by the road. A receding surface
// cannot pull the chassis downward faster than gravity. Ignore seams and
// small curb joints that the suspension can follow within its travel.
export function losesSupport(v, oldGround) {
  const m = v.motion, { cg } = m.setup;
  const speed = Math.hypot(v.speed, m.lateral);
  const rise = m.ground - oldGround;
  const surfaceRate = v.speed * m.grade + m.lateral * m.bank;
  const supportRate = M.clamp(rise / STEP, Math.min(0,surfaceRate) - 0.55, Math.max(0,surfaceRate) + 0.55);
  m.vertical = Math.max(m.vertical - G * STEP, supportRate);
  m.separation = Math.max(0, m.separation + m.vertical * STEP - rise);
  if (speed < 0.5 && Math.abs(rise) < 0.03) m.vertical = m.separation = 0;

  // Effective support width at the CG. The trike has a triangular patch.
  const track = Math.abs(v.runningGear.wheels.at(-1).position.x);
  const half = v.type === 'V03' ? track * m.front / m.wheelbase : track;
  const moment = Math.abs(m.ay * cg + (m.roll - m.bank) * G * cg);
  const tipping = moment > G * m.normal * half;
  m.unload = Math.max(0, m.unload + (tipping ? 1 : -2) * STEP);
  const split = speed > 4 && Math.abs(m.bank) > 0.17 && Math.abs(m.bank - m.roll) > 0.085;
  if (!(m.departing && speed > 3) && m.separation < 0.105 && !split && m.unload < 0.11) return false;
  const lift = m.unload >= 0.11 ? Math.sign(m.ay) * Math.min(3, Math.abs(m.ay) * 0.5) : 0;
  if (!split) m.height = Math.max(m.height, Math.min(oldGround + 0.09, m.ground + m.separation));
  return { vertical: m.vertical, lift };
}

function pointVelocity(b, r) {
  return velocity.crossVectors(b.omega,r).add(b.linear);
}

function effectiveMass(b, r, n) {
  torque.crossVectors(r,n);
  return 1 / (1 + applyInverse(b, torque).cross(r).dot(n));
}

function impulse(b, r, n, strength) {
  b.linear.addScaledVector(n, strength);
  torque.crossVectors(r,n).multiplyScalar(strength);
  b.angular.add(torque);
  b.omega.add(applyInverse(b,torque));
}

function solve(b, p, brake) {
  const { arm: r, normal: n } = p;
  const vn = pointVelocity(b,r).dot(n);
  const total = Math.max(0, p.load + (p.rebound - vn) * effectiveMass(b,r,n));
  impulse(b,r,n,total - p.load);
  p.load = total;
  // Tires roll freely along the car unless the brakes are held. Body
  // contact scrubs velocity in both directions, even on the roof.
  const tangent = pointVelocity(b,r);
  tangent.addScaledVector(n,-tangent.dot(n));
  if (p.wheel && !brake) {
    lateral.crossVectors(n,forward).normalize();
    tangent.copy(lateral.multiplyScalar(tangent.dot(lateral)));
  }
  const speed = tangent.length();
  if (speed < 1e-6) return;
  tangent.multiplyScalar(1/speed);
  const j = speed * effectiveMass(b,r,tangent);
  lateral.copy(p.friction).addScaledVector(tangent,-j).clampLength(0, (p.wheel ? 0.76 : 0.49) * total);
  tangent.subVectors(lateral,p.friction);
  impulse(b,r,tangent,1);
  p.friction.copy(lateral);
}

function strike(v,b,p,speed) {
  if (speed < 1.5 || b.cooldown > 0) return;
  b.cooldown = 0.115;
  v.impact = Math.max(v.impact, speed);
  const { x,y,z } = p.local;
  if (p.wheel) damageAt(v,speed,'suspension');
  else if (y + v.motion.setup.cg > profiles[v.type][0]*0.75)
    damageAt(v,speed,'roof',1,z/v.spec.halfL);
  else if (Math.abs(forward.y) > 0.63)
    damageAt(v,speed,'end',Math.sign(z),x/v.spec.halfW);
  else damageAt(v,speed,'side',Math.sign(x),z/v.spec.halfL);
}

// Advance the CG independently of the visual origin. The contact solver
// uses projected, accumulated impulses to avoid energy gain at multi-point
// landings. A resting roof is a valid end state.
export function freeStep(v, physics, input, constrain) {
  const m = v.motion, b = m.free, { cg, drag, mass } = m.setup;
  if (b.asleep) return;
  const { q, centre, linear, omega, angular } = b;
  b.time += STEP;
  b.cooldown -= STEP;
  inverse.copy(q).invert();
  angular.multiplyScalar(Math.exp(-0.085*STEP));
  applyInverse(b,omega.copy(angular));
  const rate = omega.length();
  if (rate > 1e-7) q.premultiply(delta.setFromAxisAngle(axis.copy(omega).divideScalar(rate),rate*STEP)).normalize();
  inverse.copy(q).invert();
  applyInverse(b,omega.copy(angular));
  up.set(0,1,0).applyQuaternion(q);
  forward.set(0,0,1).applyQuaternion(q);
  b.inverted ||= up.y < 0;
  if (forward.x**2 + forward.z**2 > 0.08) {
    const heading = Math.atan2(forward.x, forward.z);
    v.yaw += Math.atan2(Math.sin(heading-v.yaw),Math.cos(heading-v.yaw));
  }
  linear.multiplyScalar(1/(1 + 0.6125 * drag * linear.length() * STEP / mass));
  linear.y -= G * STEP;
  if (!constrain(v,b)) return;
  centre.addScaledVector(linear,STEP);

  let depth = 0, count = 0, hardest = 0, first;
  b.grounded = 0;
  b.gap = Infinity;
  for (const p of b.contacts) {
    const { arm, point, normal } = p;
    arm.copy(p.local).applyQuaternion(q);
    point.addVectors(centre,arm);
    normal.set(0,1,0);
    const floor = physics.ground(point.x,point.z,point.y,0.36,normal);
    const gap = point.y - floor;
    b.gap = Math.min(b.gap,gap);
    p.touch = gap < 0.005;
    if (p.wheel) {
      const target = v.runningGear.radius - M.clamp(gap,0,0.118);
      p.wheel.position.y = M.damp(p.wheel.position.y - b.compression, target, gap < 0.04 ? 62 : 15, STEP);
    }
    if (!p.touch) continue;
    if (normal.y < 0) normal.negate();
    const closing = -pointVelocity(b,arm).dot(normal);
    if (closing > hardest) { hardest = closing; first = p; }
    p.load = 0;
    p.friction.set(0,0,0);
    p.rebound = closing > 1 ? closing * (p.wheel ? 0.16 : 0.09) : 0;
    depth = Math.max(depth,-gap);
    count++;
    if (p.wheel) b.grounded++;
  }
  b.air = count ? 0 : b.air + STEP;
  if (count) {
    for (let i = 0; i < 7; i++)
      for (const p of b.contacts)
        if (p.touch) solve(b,p,input.brake || (input.parking && p.local.z < 0));
    centre.y += Math.min(depth,0.22);
    if (first) strike(v,b,first,hardest);
    if (first?.wheel) b.compression = Math.max(b.compression,Math.min(0.092,hardest*0.013));
  }
  b.compression *= Math.exp(-STEP*11);
  v.root.position.copy(centre).addScaledVector(up,-cg-b.compression);
  for (const w of v.runningGear.wheels) w.position.y += b.compression;
  const s = Math.sin(v.yaw), c = Math.cos(v.yaw);
  v.speed = linear.x*s+linear.z*c;
  m.lateral = linear.x*c-linear.z*s;
  m.vertical = linear.y;
  m.yawRate = omega.y;
  b.wheelSpeed = b.grounded ? v.speed : b.wheelSpeed * Math.exp(-STEP*(input.brake ? 12 : 0.22));
  v.runningGear.advance(b.wheelSpeed*STEP,m.roadAngle,0,0,input.parking);
  if (count && linear.lengthSq() < 0.09 && omega.lengthSq() < 0.09) b.idle += STEP;
  else b.idle = 0;
  const stable = b.idle > 0.48;
  const ready = b.grounded >= Math.min(3, v.runningGear.wheels.length) && Math.abs(linear.y) < 2.5 &&
    omega.x**2 + omega.z**2 < 1.5;
  if (up.y > 0.86 && b.time > 0.09 && (ready || stable)) {
    m.pitch = forward.y / Math.max(0.2, Math.hypot(forward.x, forward.z));
    m.roll = (up.z*s-up.x*c) / up.y;
    m.pitchRate = -omega.x*c + omega.z*s;
    m.rollRate = omega.x*s + omega.z*c;
    m.height = v.root.position.y;
    m.heave = Math.min(0, linear.y);
    m.vertical = m.separation = m.unload = m.probe = m.ax = m.ay = 0;
    m.free = null;
    return true;
  }
  if (stable) {
    b.asleep = true;
    linear.setScalar(0);
    angular.setScalar(0);
    omega.setScalar(0);
    v.speed = m.lateral = m.vertical = m.yawRate = 0;
  }
}
