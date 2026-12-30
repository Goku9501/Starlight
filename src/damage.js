// Plastic strain stays with the individual car. These zones use the model's
// original metre coordinates, including meshes split by material or by axle.
// A hard hit can fold the ends and outer skin but leaves the seat cell intact.
import { MathUtils as M, BufferAttribute, Group, Mesh } from 'three';

// Damage belongs to each panel's private vertex buffers. The shader and
// paint settings can be reused across impacts, repairs and matching cars.
const paints = new WeakMap();
function scuffedPaint(source) {
  if (source.vertexColors) return source;
  if (!paints.has(source)) {
    const material = source.clone();
    // Three's clone omits shader extensions. Keep the original finish
    // while vertex colours carry the additional abrasion.
    material.onBeforeCompile = source.onBeforeCompile;
    material.customProgramCacheKey = source.customProgramCacheKey;
    material.vertexColors = true;
    paints.set(source, material);
    source.addEventListener('dispose', function release() {
      material.dispose();
      paints.delete(source);
      source.removeEventListener('dispose', release);
    });
  }
  return paints.get(source);
}

// Compile the vertex-colour variant against the real scene lights during
// loading. No extra objects enter the rendered scene or collision world.
export function damageShaders(vehicles) {
  const group = new Group();
  const seen = new Set();
  for (const v of vehicles) {
    if (!v.runningGear) continue;
    for (const { material, geometry, visible } of v.cabin.panels) {
      if (!visible || material.vertexColors || seen.has(material)) continue;
      seen.add(material);
      group.add(new Mesh(geometry, scuffedPaint(material)));
    }
  }
  return group;
}

function deform(v, hit, amount) {
  const { halfW: w, halfL: l } = v.spec;
  const roof = v.cabin.spec.roof;
  const side = hit.face === 'side',
    top = hit.face === 'roof';
  const reach = side || top ? l : w;
  const span = top ? 1.35 : side ? 0.86 : 1.32;
  const depth = top ? 0.16 : side ? Math.min(0.18, w * 0.21) : Math.min(0.57, l * 0.3);
  const damaged = v.damage.parts;
  v.cabin.invalidateDoors();
  for (const mesh of v.cabin.panels) {
    if (!mesh.visible) continue;
    const orig = damaged.get(mesh)?.geometry || mesh.geometry;
    const base = orig.attributes.position;
    const lens = /Lamp|Light|Indicator/i.test(mesh.material.name);
    let g = mesh.geometry,
      p = g.attributes.position;
    let changed = false;
    for (let i = 0; i < base.count; i++) {
      const x = base.getX(i),
        y = base.getY(i),
        z = base.getZ(i);
      const axis = top ? y / roof : hit.sign * (side ? x / w : z / l);
      const envelope = M.smoothstep(axis, top ? 0.84 : side ? 0.65 : 0.39, 1.04);
      if (!envelope) continue;
      const offset = (side || top ? z : x) / reach - hit.offset;
      const radial = 1 - M.smoothstep(Math.abs(offset), 0.08, span);
      const weight = envelope * radial * (top ? 1 : 1 - 0.81 * M.smoothstep(y / roof, 0.58, 1.03));
      if (weight < 0.001) continue;
      if (orig === g) {
        damaged.set(mesh, { geometry: orig, material: mesh.material });
        mesh.geometry = g = orig.clone();
        // Preserve the original paint and material sharing on the rest
        // of the fleet. Only the struck vertices acquire abrasion.
        if (!g.attributes.color)
          g.setAttribute('color', new BufferAttribute(new Float32Array(base.count * 3).fill(1), 3));
        mesh.material = scuffedPaint(mesh.material);
        p = g.attributes.position;
      }
      const crush = amount * depth * weight;
      const paint = g.attributes.color;
      const scuff = M.smoothstep(amount * weight, 0.045, lens ? 0.38 : 0.84);
      const shade = 1 - scuff * (lens ? 0.91 : 0.54 + 0.21 * Math.cos(46 * y + 31 * offset));
      paint.setXYZ(i, paint.getX(i) * shade, paint.getY(i) * shade, paint.getZ(i) * shade);
      if (top) p.setY(i, Math.max(y - depth * envelope, p.getY(i) - crush));
      else {
        const k = side ? 0 : 2;
        const coord = base.getComponent(i, k);
        const limit = depth * envelope;
        const d = M.clamp(p.getComponent(i, k) - coord - hit.sign * crush, -limit, limit);
        p.setComponent(i, k, coord + d);
        // Buckle the upper sheet along a crease behind the bumper.
        const crease = 0.81 + offset * 0.045;
        const ridge = Math.max(0, 1 - Math.abs(axis - crease) / 0.16);
        const fold = (ridge * 1.9 - 0.52) * M.smoothstep(y, 0.26, roof * 0.54);
        p.setY(i, M.clamp(p.getY(i) + crush * 0.42 * fold, y - 0.16, y + 0.16));
      }
      changed = true;
    }
    if (changed) {
      p.needsUpdate = g.attributes.color.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingBox();
      g.computeBoundingSphere();
    }
  }
}

// deltaV is the lost normal velocity, never the speed along a scraping wall.
// A wheel landing uses the suspension's larger energy absorption threshold.
export function damageAt(v, deltaV, face, sign = 1, offset = 0) {
  if (!v.runningGear) return;
  const landing = face === 'suspension';
  const threshold = landing ? 6.4 : face === 'roof' ? 1.65 : 2.7;
  if (!(deltaV > threshold)) return;
  if (v.strikes) {
    // Bound save size. Rebuild private panel geometry from the recent impact history.
    if (v.strikes.length >= 24) v.strikes.shift();
    v.strikes.push([deltaV, face, sign, offset]);
  }
  const d = (v.damage ??= { level: 0, parts: new Map(), suspension: 0, power: 0, roof: 0 });
  const energy = (deltaV * deltaV - threshold * threshold) / (landing ? 80 : face === 'roof' ? 42 : 240);
  const amount = 1 - Math.exp(-energy);
  d.level = 1 - (1 - d.level) * (1 - amount);
  const suspension = landing || face === 'side' ? amount : 0.25 * amount;
  d.suspension = 1 - (1 - d.suspension) * (1 - suspension);
  const power = face === 'end' ? amount : 0.24 * amount;
  d.power = 1 - (1 - d.power) * (1 - power);
  if (face === 'roof') d.roof = Math.min(0.11, d.roof + 0.09 * amount);
  if (!landing) deform(v, { face, sign, offset: M.clamp(offset, -1, 1) }, amount);
}

export function repair(v) {
  if (!v.damage) return;
  v.cabin.invalidateDoors();
  for (const [mesh, original] of v.damage.parts) {
    mesh.geometry.dispose();
    mesh.geometry = original.geometry;
    mesh.material = original.material;
  }
  v.damage = null;
}
