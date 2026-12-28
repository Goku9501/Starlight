import * as T from 'three';
import { getTerrainHeight, fbm } from './terrain.js';
import { hillPath, trailDistance } from './hillRoad.js';
import { ROAD_NETWORK } from './routes.js';
import { grade } from './hillLight.js';

const ground = (x, n) => getTerrainHeight(x - 500, 500 - n);
const trees = {
  TR01: [
    [348, 181, 0.87],
    [328, 201, 0.95],
    [339, 211, 1.06],
    [363, 213, 0.93],
    [354, 228, 1.1],
    [374, 198, 1],
    [330, 225, 1.1],
  ],
  TR02: [
    [361, 198, 0.81],
    [359.6, 199.5, 0.66],
    [338, 183, 0.85],
    [322, 205, 1],
    [324, 206, 0.78],
    [329, 236, 0.96],
    [352, 215, 0.78],
    [371, 182, 1.04],
    [367, 207, 1.05],
    [368, 208, 0.72],
  ],
  TR03: [
    [353, 181.5, 0.83],
    [344, 206, 0.92],
    [329, 185, 0.86],
    [374, 201, 0.86],
    [358, 235, 1],
    [348, 228, 0.64],
    [371, 218, 0.9],
  ],
};

// Use the existing pine, olive and cypress batches, including their trunk colliders.
export function plantHill(design) {
  for (const [file, placements] of design.instancesByFile) {
    const species = trees[file.split('/').pop().slice(0, 4)];
    if (!species) continue;
    for (const [mx, my, scale] of species)
      placements.push({
        mx,
        my,
        x: mx - 500,
        z: 500 - my,
        y: ground(mx, my),
        scale,
        rotY: mx * 1.17,
        district: 'Harbor hillside',
      });
  }
}

// Only examine road samples within reach of the planting area.
const shoulders = [1, 3].flatMap((i) => {
  const road = ROAD_NETWORK[i];
  return road.pts
    .map(([x, n], j) => ({ x, n, r: road.widths[j] / 2 }))
    .filter((p) => p.x >= 298 && p.x <= 391 && p.n >= 164 && p.n <= 251);
});
function roadEdge(x, n) {
  let nearest = Infinity;
  for (const p of shoulders) {
    if (Math.abs(p.x - x) > 10 || Math.abs(p.n - n) > 10) continue;
    nearest = Math.min(nearest, Math.hypot(x - p.x, n - p.n) - p.r);
  }
  return nearest;
}

// Paint the two worn wheel paths into one local albedo map. The existing
// terrain triangles and height queries stay coincident along the whole fork.
function trailMap(rand) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.scale(10.24, 10.24);
  ctx.translate(-300, -150);
  ctx.fillStyle = '#898143';
  ctx.fillRect(300, 150, 100, 100);
  function stroke(offset, width, color, wobble) {
    ctx.beginPath();
    hillPath.forEach((p, i) => {
      const a = hillPath[Math.max(0, i - 1)],
        b = hillPath[Math.min(i + 1, hillPath.length - 1)];
      const s = (offset + (rand() - 0.5) * wobble) / Math.hypot(b.x - a.x, b.z - a.z);
      ctx.lineTo(p.x - (b.z - a.z) * s, p.z + (b.x - a.x) * s);
    });
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  stroke(0, 5.3, '#a0874e', 0.6);
  stroke(0, 4.45, '#b88754', 0.45);
  stroke(0, 3.7, '#c29768', 0.2);
  for (const d of [-0.8, 0.8]) {
    stroke(d, 0.72, '#ad8058', 0.16);
    stroke(d, 0.47, '#996b4b', 0.11);
    stroke(d, 0.28, '#ab7b55', 0.08);
  }
  ctx.fillStyle = '#735539';
  ctx.beginPath();
  ctx.ellipse(346, 221, 3.65, 1.8, 0, 0, 2 * Math.PI);
  ctx.fill();
  const pixels = ctx.getImageData(0, 0, 1024, 1024);
  let patch = 0;
  for (let i = 0; i < pixels.data.length; i += 4) {
    const k = (i / 4) % 1024,
      j = (i / 4096) | 0;
    if (k % 4 === 0) patch = fbm(k * 0.02, j * 0.02, 3);
    const variation = 0.94 + rand() * 0.15 + 0.24 * patch;
    for (let t = 0; t < 3; t++) pixels.data[i + t] *= variation;
  }
  ctx.putImageData(pixels, 0, 0);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function paintGround(material, tex, time, field) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.hillMap = { value: tex };
    shader.uniforms.wetTime = time;
    shader.uniforms.contactOrigin = { value: field.origin };
    shader.uniforms.pressureMap = { value: field.map };
    shader.vertexShader =
      'attribute vec3 cover; varying float sandWeight; varying vec2 hillUV;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n sandWeight=cover.b; hillUV=vec2(position.x+200.,position.z-250.)*.01;',
      );
    shader.fragmentShader =
      'varying float sandWeight;varying vec2 hillUV;uniform sampler2D hillMap; uniform float wetTime; uniform vec2 contactOrigin; uniform sampler2D pressureMap;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 groundUV=(hillUV*100.+vec2(-200.,250.)-contactOrigin)/32.;
      if(max(abs(groundUV.x-.5),abs(groundUV.y-.5))<.5)
        diffuseColor.rgb*=1.-.29*texture2D(pressureMap,groundUV).r;
      // Wind ripples fade before the fine ridges alias on distant sand.
      if(sandWeight>.01){
        vec2 p=hillUV*100.;
        float line=p.x*8.+p.y*13.+sin(p.x*2.+p.y*.5)+sin(p.y*2.9);
        diffuseColor.rgb*=1.+sandWeight*(.064*sin(line)+.027*sin(line*2.))*(1.-smoothstep(.5,3.,fwidth(line)));
      }
      vec2 q=abs(hillUV-vec2(.46,.45));
      float weight=(1.-smoothstep(.29,.39,q.x))*(1.-smoothstep(.28,.39,q.y));
      if(weight>0.) diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(hillMap,hillUV).rgb,weight);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      // Shallow runoff over the trail. Shade the terrain itself to avoid
      // z-fighting or a horizontal plane hovering over the sloping track.
      vec2 wet=(hillUV-vec2(.46,.29))*100.;
      if(abs(wet.x)<3.6 && abs(wet.y)<1.8){
        float shore=length(wet/vec2(3.25,1.55))+.03*sin(wet.x*7.+wet.y*4.)+.021*sin(wet.y*15.-wet.x*3.);
        float ripple=sin(35.*wet.y+wetTime*2.+2.*sin(wet.x*6.))
          *.5+.5*sin(wet.y*16.+wet.x*9.-wetTime*1.8);
        float fresnel=pow(max(0.,1.-abs(dot(normal,normalize(vViewPosition)))),3.);
        vec3 reflection=mix(vec3(.14,.3,.43),vec3(.18,.28,.39),worldMood.y);
        reflection=mix(reflection,vec3(.035,.08,.18),worldMood.z);
        reflection*=.6+.13*ripple+1.35*fresnel;
        reflection+=vec3(.7,.35,.12)*worldMood.y*(1.-worldMood.z)*fresnel;
        reflection+=smoothstep(.89,1.,ripple)*.5*(1.-worldMood.z);
        outgoingLight=mix(outgoingLight,outgoingLight*.25+reflection,.92*(1.-smoothstep(.7,1.03,shore)));
      }
      #include <opaque_fragment>
    `,
        );
  };
}

export function addHillLandscape(scene, terrain, physics, mood, time, nature) {
  let seed = 74382;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const group = new T.Group();
  group.name = 'Harbor hill · wild oats and rockrose';
  scene.add(group);
  paintGround(terrain.material, trailMap(rand), time, nature.field);
  grade(terrain.material, mood);
  const rock = new T.IcosahedronGeometry(1, 0),
    leaf = new T.DodecahedronGeometry(1, 0);
  const unit = new T.Object3D(),
    tint = new T.Color();
  const batches = new Map();
  function put(kind, x, n, r, h, w, color, base = 0, flower = false) {
    const key = flower ? -3 : kind === rock ? -1 : -2;
    if (!batches.has(key)) batches.set(key, { kind, data: [] });
    unit.position.set(x - 500, ground(x, n) + base, 500 - n);
    unit.rotation.set((rand() - 0.5) * 0.38, rand() * 6.28, (rand() - 0.5) * 0.38);
    unit.scale.set(r, h, w);
    unit.updateMatrix();
    batches.get(key).data.push([
      unit.matrix.clone(),
      tint
        .set(color)
        .multiplyScalar(0.78 + rand() * 0.42)
        .clone(),
    ]);
  }
  const green = ['#48552e', '#607233', '#899346', '#8f993e'];
  for (let i = 0; i < 580; i++) {
    const x = 311 + rand() * 67,
      n = 176 + rand() * 62;
    const gap = Math.min(roadEdge(x, n), trailDistance(x, n) - 2.4);
    if (gap < 0.85 || ground(x, n) < 2.2 || (n < 182 && x > 360) || (x > 373 && n > 197)) continue;
    const stone = rand() < 0.32;
    const size = Math.min(gap * 0.55, 0.28 + rand() ** 2 * (stone ? 1.5 : 0.88));
    for (let j = 0; j < (stone ? 4 : 7); j++) {
      const a = j * 2.4,
        r = size * (1 - j * 0.1) * (0.7 + rand() * 0.3);
      const u = x + Math.sin(a) * size * 0.7,
        v = n + Math.cos(a) * size * 0.7;
      if (stone) put(rock, u, v, r, r * 0.74, r * 0.85, ['#d9b98a', '#af967d', '#b89b79'][j % 3], 0.03);
      else put(leaf, u, v, r * 0.79, r * 0.64, r * 0.68, green[j % 4], r * 0.32);
      if (!stone && j % 2 === 1)
        for (let b = 0; b < 6; b++) {
          put(
            rock,
            u + (rand() - 0.5) * r,
            v + (rand() - 0.5) * r,
            0.044,
            0.06,
            0.045,
            i % 3 ? '#ffc752' : '#b589d1',
            r * (0.81 + rand() * 0.25),
            true,
          );
        }
    }
  }
  const mat = new T.MeshLambertMaterial();
  grade(mat, mood);
  const bush = nature.material(mat.clone(), 'plant');
  grade(bush, mood);
  for (const [key, { kind, data }] of batches) {
    const m = new T.InstancedMesh(kind, key === -1 ? mat : bush, data.length);
    const solids = [];
    data.forEach(([matrix, color], i) => {
      m.setMatrixAt(i, matrix);
      m.setColorAt(i, color);
      if (key === -1 && matrix.elements[5] > 0.5) solids.push(matrix);
      else if (key === -1) nature.stone(m, i, matrix);
    });
    if (solids.length) physics.register('P-hill-rocks', solids, [{ mesh: m, matrices: solids }]);
    m.name = kind === rock ? 'Limestone and flowers' : 'Rockrose';
    m.receiveShadow = true;
    m.castShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  }
  return (camera) => {
    group.visible = camera.position.distanceToSquared(hillCenter) < 180 ** 2;
    if (!group.visible) return;
    for (const m of group.children) {
      const d = camera.position.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius;
      m.visible = d < 115;
    }
  };
}
const hillCenter = new T.Vector3(-154, 5, 294);
