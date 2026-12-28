import * as T from 'three';
import { puddle, hillWeight } from './hillRoad.js';
import { graphics } from './quality.js';

// Lamp mounts in vehicle-local metres. The cargo trike has one central lens.
const lamps = {
  V01: [0.61, 0.92, 2.33, 0.76, 0.96, -2.17],
  V02: [0.43, 0.59, 1.43, 0.44, 0.58, -1.45],
  V03: [0, 0.76, 1.14, 0.45, 0.46, -1.37],
  V04: [0.79, 1.5, 2.68, 0.86, 0.82, -3.13],
  V05: [0.26, 0.67, 1.39, 0.46, 0.67, -1.22],
};

// Traffic needs visible running lights without adding a pair of spotlights
// to the world shader for each car. One tinted batch follows each chassis.
export function trafficLamps(root, type, lighting) {
  const mount = lamps[type];
  if (!mount) return;
  const [x, y, z, rx, ry, rz] = mount;
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const lights = new T.InstancedMesh(new T.SphereGeometry(1, 8, 4), material, x ? 4 : 3);
  lights.name = 'Traffic running lights';
  const matrix = new T.Matrix4();
  let i = 0;
  for (const side of [-1, 1]) {
    if (x || side < 0) {
      lights.setMatrixAt(i, matrix.makeScale(0.083, 0.067, 0.04).setPosition(side * x, y, z));
      lights.setColorAt(i++, new T.Color(0xfff2cb));
    }
    lights.setMatrixAt(i, matrix.makeScale(0.076, 0.043, 0.04).setPosition(side * rx, ry, rz));
    lights.setColorAt(i++, new T.Color(0xff4131));
  }
  lighting.registerNightLight(material, 1);
  root.add(lights);
}

function headlights(scene) {
  const rig = new T.Group();
  rig.name = 'Harbor headlamps';
  // Keep both spotlights in the compiled shader even at zero intensity.
  // Removing lights changes every lit material's program at dusk and on leaving a vehicle.
  const mountGroup = new T.Group();
  mountGroup.add(rig);
  scene.add(mountGroup);
  const glass = new T.SphereGeometry(1, 10, 6);
  const lens = new T.MeshBasicMaterial({
    color: 0xfff2cb,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
  });
  const red = lens.clone();
  red.color.set(0xff4131);
  const pair = [-1, 1].map((side) => {
    const beam = new T.SpotLight(0xffe1aa, 0, 41, 0.49, 0.84, 1.18);
    const front = new T.Mesh(glass, lens),
      back = new T.Mesh(glass, red);
    front.scale.set(0.078, 0.066, 0.034);
    back.scale.set(0.07, 0.035, 0.034);
    beam.target.position.z = 1;
    mountGroup.add(beam, beam.target);
    rig.add(front, back);
    return { beam, front, back, side };
  });
  return (vehicle, level) => {
    const mount = lamps[vehicle?.type];
    rig.visible = !!mount && level > 0;
    if (!rig.visible) {
      pair[0].beam.intensity = pair[1].beam.intensity = 0;
      return;
    }
    const [x, y, z, rx, ry, rz] = mount;
    mountGroup.position.copy(vehicle.root.position);
    mountGroup.quaternion.copy(vehicle.root.quaternion);
    lens.opacity = red.opacity = level;
    for (const { side, beam, front, back } of pair) {
      front.position.set(side * x, y, z);
      front.visible = x > 0 || side < 0;
      back.position.set(side * rx, ry, rz);
      beam.position.set(side * x, y, z + 0.2);
      beam.target.position.set(side * 1.25, -0.65, z + 17);
      beam.intensity = level * 252;
    }
  };
}

// A finite pool of ballistic droplets. Use the actual hubs so one wheel
// can throw spray while the opposite tire is still on the dry track.
function splashPool(scene) {
  const size = 144;
  const mist = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      color: 0xc1e5fa,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    }),
    size,
  );
  mist.name = 'Shallow water spray';
  mist.frustumCulled = false;
  mist.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mist.visible = false;
  mist.count = 0;
  scene.add(mist);
  const drops = Array.from({ length: size }, () => ({ p: new T.Vector3(), v: new T.Vector3(), age: 0 }));
  const unit = new T.Object3D(),
    pos = new T.Vector3();
  let cursor = 0;
  return (v, dt, night) => {
    const speed = Math.abs(v?.speed || 0);
    if (
      v?.runningGear &&
      !v.motion.free &&
      speed > 1 &&
      hillWeight(v.root.position.x, v.root.position.z) > 0
    ) {
      const force = Math.min(speed, 13);
      for (const wheel of v.runningGear.wheels) {
        wheel.getWorldPosition(pos);
        if (!puddle(pos.x + 500, 500 - pos.z)) continue;
        const amount = dt * graphics.effects * (24 + force * 9);
        for (let k = Math.random(); k < amount; k++) {
          const d = drops[cursor++ % size];
          d.age = 0.55;
          d.p.copy(pos);
          d.p.y += 0.06 - v.runningGear.radius;
          d.v
            .set(
              (Math.sign(wheel.position.x) || 1) * (0.4 + Math.random() * force * 0.42),
              0.7 + Math.random() * force * 0.54,
              -Math.sign(v.speed) * Math.random() * force * 0.56,
            )
            .applyQuaternion(v.root.quaternion);
        }
      }
    }
    if (!mist.visible && !cursor) return;
    mist.count = 0;
    for (const d of drops) {
      if (d.age <= 0) continue;
      d.age -= dt;
      d.v.y -= 9.81 * dt;
      d.p.addScaledVector(d.v, dt);
      unit.position.copy(d.p);
      const r = 0.012 + 0.048 * Math.max(0, d.age);
      unit.scale.set(r, r, r * (1 + d.v.length() * 0.39));
      unit.lookAt(pos.copy(d.p).add(d.v));
      unit.updateMatrix();
      mist.setMatrixAt(mist.count++, unit.matrix);
    }
    mist.visible = mist.count > 0;
    if (!mist.visible) cursor = 0;
    mist.material.opacity = 0.82 - 0.42 * night;
    mist.instanceMatrix.needsUpdate = true;
  };
}

export function hillDrive(scene, mood) {
  const lights = headlights(scene),
    splash = splashPool(scene);
  return (v, dt) => {
    lights(v, mood.z);
    splash(v, dt, mood.z);
  };
}
