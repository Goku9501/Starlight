import { puddle, trailDistance } from './hillRoad.js';
import { ROAD_NETWORK } from './routes.js';
const grid = new Map();
const cell = (x) => Math.floor(x / 16);
for (const [index, road] of ROAD_NETWORK.entries()) {
  for (const [i, [x, n, y]] of road.pts.entries()) {
    const r = road.widths[i] / 2 + 0.52;
    for (let u = cell(x - r); u <= cell(x + r); u++)
      for (let v = cell(n - r); v <= cell(n + r); v++) {
        const k = u + 128 * v;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push({ x, n, y, r, material: [4, 5, 7, 8].includes(index) ? 'gravel' : 'asphalt' });
      }
  }
}
const emptyCell=[];
export function surfaceAt(p) {
  const x = p.x + 500,
    n = 500 - p.z;
  for (const a of grid.get(cell(x) + 128 * cell(n)) || emptyCell) {
    if (Math.abs(p.y - a.y) < 1.21 && (x - a.x) ** 2 + (n - a.n) ** 2 < a.r * a.r) return a.material;
  }
  if (x > 149 && x < 301 && Math.abs(n - 106 - (x - 154) * 0.625) < 4.3) return 'asphalt';
  if ((x > 380 && x < 570 && n > 157 && n < 245) || (x > 500 && x < 596 && n > 488 && n < 596))
    return 'paving';
  return 'earth';
}
export function protectedWalk(x, z) {
  const u = x + 500,
    n = 500 - z;
  return (
    (u > 518.4 && u < 569.6 && n > 514 && n < 550) ||
    (u > 426 && u < 513 && n > 164 && n < 176.9) ||
    (n > 582 && n < 595 && (Math.abs(u - 306) < 10 || Math.abs(u - 596) < 10))
  );
}

// A fixed-size pool keeps drifting dust and short gravel bursts bounded.
export function tireSpray(T, scene) {
  const count = 64;
  const geo = new T.BufferGeometry();
  const positions = new T.Float32BufferAttribute(new Float32Array(count * 3), 3);
  const ages = new T.Float32BufferAttribute(new Float32Array(count), 1);
  const velocity = new Float32Array(count * 3);
  const plume = new T.Float32BufferAttribute(new Float32Array(count), 1);
  geo.setAttribute('plume', plume);
  geo.setAttribute('position', positions);
  geo.setAttribute('life', ages);
  const spray = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute float life; attribute float plume; varying float a;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;
        float diameter=mix(410.*(.97-life),940.*(1.16-life),plume);
        gl_PointSize=clamp(diameter/max(.1,-p.z),1.,72.+plume*110.);
        a=life*(1.+plume*.32);}`,
      fragmentShader: `varying float a;
      void main(){float f=1.-smoothstep(.12,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.8,.63,.44,.33*f*a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
    }),
  );
  spray.name = 'Wheel dust';
  spray.frustumCulled = false;
  spray.visible = false;
  scene.add(spray);
  let cursor = 0,
    amount = 0;
  const point = new T.Vector3();
  return (v, dt, density = 1) => {
    if (v?.runningGear && !v.motion.free && (v.surface === 'earth' || v.surface === 'gravel') && Math.abs(v.speed) > 3) {
      const p = v.root.position;
      const trail = v.surface === 'earth' && trailDistance(p.x + 500, 500 - p.z) < 2.55;
      amount += Math.min(61, Math.abs(v.speed) * (trail ? 6.5 : 2.2)) * dt * density;
      const gear = v.runningGear;
      while (amount >= 1) {
        amount--;
        const k = cursor++ % count;
        const wheel = gear.wheels.at(k % 2 ? -1 : -2);
        wheel.getWorldPosition(point);
        if (puddle(point.x + 500, 500 - point.z)) continue;
        positions.setXYZ(k, point.x, point.y - gear.radius + 0.11, point.z);
        ages.setX(k, 0.89);
        plume.setX(k, trail ? 1 : 0);
        plume.needsUpdate = true;
        velocity[k * 3] = (Math.random() - 0.5) * 1.45;
        velocity[k * 3 + 1] = 0.52 + Math.random() * 0.71;
        velocity[k * 3 + 2] = Math.random() - 0.5;
      }
    }
    let active = false;
    for (let i = 0; i < count; i++)
      if (ages.getX(i) > 0) {
        ages.setX(i, Math.max(0, ages.getX(i) - dt));
        for (let k = 0; k < 3; k++) positions.array[i * 3 + k] += velocity[i * 3 + k] * dt;
        active = true;
      }
    spray.visible = active;
    if (active) positions.needsUpdate = ages.needsUpdate = true;
  };
}
