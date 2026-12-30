import * as T from 'three';
import { getTerrainHeight } from './terrain.js';

// A scrolling 32 m pressure field stores footfalls and individual tire tracks.
// Plants spring back as the load dissipates. Only the local patch is uploaded.
const side = 128,
  step = 0.25;
function pressureField() {
  const pixels = new Uint8Array(side * side),
    swap = new Uint8Array(pixels.length);
  const map = new T.DataTexture(pixels, side, side, T.RedFormat);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const origin = new T.Vector2();
  let decay = 0,
    active = false;
  function update(p, dt) {
    if (!p && !active) return;
    if (p && (Math.abs(p.x - origin.x - 16) > 8 || Math.abs(p.z - origin.y - 16) > 8)) {
      const x = Math.round(p.x) - 16,
        z = Math.round(p.z) - 16;
      const dx = (x - origin.x) / step,
        dz = (z - origin.y) / step;
      swap.set(pixels);
      pixels.fill(0);
      if (Math.abs(dx) < side && Math.abs(dz) < side) {
        for (let j = Math.max(0, -dz); j < Math.min(side, side - dz); j++) {
          const at = (j + dz) * side;
          pixels.set(
            swap.subarray(at + Math.max(0, dx), at + Math.min(side, side + dx)),
            j * side + Math.max(0, -dx),
          );
        }
      }
      origin.set(x, z);
      map.needsUpdate = true;
    }
    decay += dt * 100;
    const amount = Math.floor(decay);
    decay -= amount;
    if (active && amount) {
      active = false;
      for (let i = 0; i < pixels.length; i++)
        if (pixels[i]) {
          pixels[i] = Math.max(0, pixels[i] - amount);
          if (pixels[i]) active = true;
        }
      map.needsUpdate = true;
    }
  }
  function stamp(p, r, strength) {
    const x = (p.x - origin.x) / step - 0.5,
      z = (p.z - origin.y) / step - 0.5,
      rad = r / step;
    for (let j = Math.ceil(z - rad); j <= z + rad; j++)
      for (let i = Math.ceil(x - rad); i <= x + rad; i++) {
        const force = 1 - ((i - x) ** 2 + (j - z) ** 2) / (rad * rad);
        if (force <= 0 || i < 0 || i >= side || j < 0 || j >= side) continue;
        const k = i + j * side;
        pixels[k] = Math.max(pixels[k], strength * force);
      }
    active = true;
    map.needsUpdate = true;
  }
  return { origin, map, update, stamp };
}

// Static boulders and trunks keep their collision meshes. Loose stones
// use local buckets and a bounded set of awake bodies, with no mesh clones.
export function createNature(heightAt = getTerrainHeight, leafScatter = false) {
  const field = pressureField(),
    actor = new T.Vector4(0, -5000, 0, 0);
  const shock = new T.Vector4(0, -5000, 0, 0);
  let recoil = 0,
    lastImpact = 0;
  const uniforms = {
    impactWave: { value: shock },
    groundTime: { value: 0 },
    contactOrigin: { value: field.origin },
    pressureMap: { value: field.map },
    brush: { value: actor },
  };
  function material(mat, kind) {
    const grass = kind === 'grass',
      tree = kind === 'tree';
    mat.customProgramCacheKey = () => 'wind-' + kind + leafScatter;
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      // Thin-leaf approximation for transmitted sunlight. Exclude bark and rock.
      if (leafScatter && kind !== 'rock') {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            vec3 towardSun = directionalLights[0].direction;
            float backlight = pow(max(0.,dot(-normalize(vViewPosition),towardSun)),4.);
            float green = smoothstep(-.06,.08,diffuseColor.g-diffuseColor.r);
            reflectedLight.directDiffuse += .19 * backlight * green * diffuseColor.rgb *
              directionalLights[0].color * vec3(1.,.94,.55);
          #endif
        `);
      }
      shader.vertexShader =
        `
        uniform float groundTime;
        uniform vec4 impactWave;
        uniform vec4 brush;
        uniform vec2 contactOrigin;
        uniform sampler2D pressureMap;
      ` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 root=instanceMatrix[3].xyz;
        float gust=sin(dot(root.xz,vec2(.26,.11))+groundTime*1.9)+.45*sin(dot(root.xz,vec2(.57,.27))+groundTime*3.3);
        vec2 away=root.xz-brush.xz;
        float dist=length(away);
        vec2 push=away/max(.001,dist)*(1.-smoothstep(.1,max(.11,brush.w),dist))*(1.-smoothstep(1.,2.6,abs(root.y-brush.y)));
        vec2 wind=vec2(.81,.39)*gust;
        ${
          tree
            ? `
          float crown=smoothstep(.45,6.,position.y);
          vec2 delta=root.xz-impactWave.xz;
          float reach=1.-smoothstep(2.,4.,distance(root,impactWave.xyz));
          vec2 impulse=delta/max(.1,length(delta))*impactWave.w*reach;
          vec2 sway=(wind*.11+push*.32+impulse)*crown;
        `
            : `
          vec2 uvPressure=(root.xz-contactOrigin)/32.;
          float pressure=0.;
          if(max(abs(uvPressure.x-.5),abs(uvPressure.y-.5))<.5)pressure=texture2D(pressureMap,uvPressure).r;
          float tip=${grass ? 'max(0.,position.y)' : 'smoothstep(-.6,.85,position.y)'};
          vec2 sway=(wind*${grass ? '.061' : '.044'}+push*.28+pressure*vec2(.23,.09))*tip;
          transformed.y-=tip*pressure*${grass ? '.85' : '.52'};
        `
        }
        // Convert a shared world-space gust to this instance's local axes.
        transformed.x+=dot(sway,instanceMatrix[0].xz)/max(.01,dot(instanceMatrix[0].xz,instanceMatrix[0].xz));
        transformed.z+=dot(sway,instanceMatrix[2].xz)/max(.01,dot(instanceMatrix[2].xz,instanceMatrix[2].xz));
      `,
        );
    };
    return mat;
  }
  const cells = new Map(),
    moving = new Set(),
    unit = new T.Object3D(),
    wheelPos = new T.Vector3(),
    walker = {};
  const cell = (x, z) => Math.floor(x / 6) + 1024 * Math.floor(z / 6);
  function store(s) {
    const k = cell(s.x, s.z);
    if (!cells.has(k)) cells.set(k, new Set());
    cells.get(k).add(s);
  }
  function stone(mesh, i, matrix) {
    const e = matrix.elements;
    store({ mesh, i, x: e[12], y: e[13], z: e[14], radius: Math.hypot(e[0], e[1], e[2]), age: 0 });
  }
  function strike(p, r, speed) {
    if (speed < 0.4 || moving.size >= 48) return;
    for (let x = Math.floor((p.x - 1.4) / 6); x <= Math.floor((p.x + 1.4) / 6); x++)
      for (let z = Math.floor((p.z - 1.4) / 6); z <= Math.floor((p.z + 1.4) / 6); z++) {
        const bucket = cells.get(x + 1024 * z);
        if (!bucket) continue;
        for (const s of bucket) {
          const dx = s.x - p.x,
            dz = s.z - p.z,
            dist = Math.hypot(dx, dz);
          if (dist > r + s.radius || Math.abs(p.y - s.y) > 0.55 + s.radius) continue;
          const power = Math.min(4.8, speed * 0.63) / (1 + 3 * s.radius);
          s.vx = (power * dx) / Math.max(0.03, dist);
          s.vz = (power * dz) / Math.max(0.03, dist);
          s.vy = power * 0.56;
          s.age = 0;
          bucket.delete(s);
          moving.add(s);
          if (moving.size >= 48) return;
        }
      }
  }
  function advance(dt) {
    for (const s of moving) {
      s.age += dt;
      s.vy -= 9.81 * dt;
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      s.y += s.vy * dt;
      const ground = heightAt(s.x, s.z) + s.radius * 0.18;
      const landed = s.y <= ground;
      if (landed) {
        s.y = ground;
        s.vy = Math.abs(s.vy) * 0.24;
        const drag = Math.exp(-dt * 7);
        s.vx *= drag;
        s.vz *= drag;
      }
      s.mesh.getMatrixAt(s.i, unit.matrix);
      unit.matrix.decompose(unit.position, unit.quaternion, unit.scale);
      unit.position.set(s.x, s.y, s.z);
      unit.rotation.x += (s.vz * dt) / s.radius;
      unit.rotation.z -= (s.vx * dt) / s.radius;
      unit.updateMatrix();
      s.mesh.setMatrixAt(s.i, unit.matrix);
      s.mesh.instanceMatrix.needsUpdate = true;
      if (landed && (s.age > 1.6 || Math.hypot(s.vx, s.vz) < 0.09)) {
        moving.delete(s);
        store(s);
      }
    }
  }
  function update(dt, player, vehicle) {
    if (dt <= 0) return;
    uniforms.groundTime.value += dt;
    // A short, damped oscillation of nearby crowns follows a real impact.
    // The collidable trunks below the canopy stay rooted.
    const impact = vehicle?.impact || 0;
    if (impact > lastImpact + 0.45 && vehicle.runningGear) {
      const point = vehicle.root.position;
      shock.set(point.x, point.y, point.z, 0);
      recoil = Math.min(4, impact * 0.65);
    }
    lastImpact = impact;
    recoil -= (96 * shock.w + 6.5 * recoil) * dt;
    shock.w += recoil * dt;
    const gear = vehicle?.runningGear;
    const p = vehicle
      ? gear && !vehicle.motion.free
        ? vehicle.root.position
        : null
      : player.isActive() && player.getInfo(walker).grounded
        ? player.root.position
        : null;
    field.update(p, dt);
    if (p) {
      actor.set(p.x, p.y, p.z, gear ? vehicle.spec.halfL + 1.1 : 1.18);
      if (gear) {
        for (const wheel of gear.wheels) {
          wheel.getWorldPosition(wheelPos);
          wheelPos.y -= gear.radius;
          // A bridge or elevated lane cannot flatten a meadow below it.
          if (Math.abs(wheelPos.y - heightAt(wheelPos.x, wheelPos.z)) > 0.55) continue;
          field.stamp(wheelPos, 0.56, 255);
          strike(wheelPos, 0.39, Math.abs(vehicle.speed));
        }
      } else {
        if (Math.abs(p.y - heightAt(p.x, p.z)) < 0.55) {
          field.stamp(p, 0.53, 195);
          strike(p, 0.38, walker.speed);
        }
      }
    } else actor.set(0, -5000, 0, 0);
    advance(dt);
  }
  return { material, stone, update, field, moving, shock };
}
