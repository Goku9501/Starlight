import { districtDetails } from './districts.js';
import { terminals } from './transit.js';
import { publicSpaces } from './littoral.js';
import * as T from 'three';

const point = (x, n, h) => new T.Vector3(x - 500, h, 500 - n);
const teak = '#975332',
  navy = '#153e47',
  salt = '#fff0cb',
  gold = '#efad38',
  mint = '#2b9484',
  rust = '#cb5138';
const paints = [mint, rust, '#2484a0', gold];

// Street furniture shares the masonry instance batches and the world's
// collision grid. The promenade keeps its middle lanes and pier ramps clear.
export function quayside(group, { box, post, beam, add }, lighting) {
  const canvas = [],
    tints = [],
    bulbs = [];
  function triangle(col, ...vertices) {
    const c = new T.Color(col);
    for (const p of vertices) {
      canvas.push(...p.toArray());
      tints.push(c.r, c.g, c.b);
    }
  }
  function sign(x, n, y, yaw, w, h, title, subtitle, ink = navy) {
    const board = document.createElement('canvas');
    const ctx = board.getContext('2d');
    if (!ctx.fillText) return;
    board.width = 768;
    board.height = Math.round((768 * h) / w);
    const H = board.height;
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, 768, H);
    ctx.strokeStyle = '#ffcd77';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, 744, H - 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff0d0';
    ctx.font = 'bold ' + H * 0.43 + 'px Georgia';
    ctx.fillText(title, 384, H * 0.4, 690);
    ctx.fillStyle = '#ffcf85';
    ctx.font = 'bold ' + H * 0.17 + 'px system-ui';
    ctx.fillText(subtitle, 384, H * 0.76, 640);
    const map = new T.CanvasTexture(board);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    mesh.name = title;
    mesh.position.copy(point(x, n, y));
    mesh.rotation.y = yaw;
    group.add(mesh);
    (group.userData.signs ??= []).push(mesh);
  }
  districtDetails(group, { box, post, add, beam }, sign, lighting);
  terminals({ box, post, beam }, sign);
  function parasol(x, n, h, r, col) {
    post(teak, x, n, h + 1.38, 0.038, 2.76);
    post(navy, x, n, h + 0.078, 0.22, 0.155);
    const at = (a, radius, y) => point(x + Math.cos(a) * radius, n + Math.sin(a) * radius, h + y);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8,
        b = ((i + 1) * Math.PI) / 8;
      const u = at(a, r, 2.23),
        v = at(b, r, 2.23);
      triangle(i % 2 ? salt : col, at(a, 0, 2.78), u, v, u, v, at((a + b) / 2, r, 2.08));
    }
    post(gold, x, n, h + 2.8, 0.071, 0.11);
    post(teak, x, n, h + 0.85, 0.59, 0.07);
    post(salt, x, n, h + 0.9, 0.57, 0.039);
    for (const s of [-1, 1]) {
      const u = x + s * 0.89;
      for (const t of [-1, 1]) box(navy, u, n + t * 0.174, h + 0.22, 0.069, 0.06, 0.46);
      box(teak, u, n, h + 0.46, 0.43, 0.47, 0.06);
      for (const dy of [0.65, 0.78]) box(col, u + s * 0.21, n, h + dy, 0.05, 0.48, 0.097);
      for (const t of [-1, 1]) post(teak, u + s * 0.21, n + t * 0.2, h + 0.64, 0.019, 0.42);
      post(salt, x + 0.26 * s, n, h + 0.975, 0.069, 0.12);
      post('#643524', x + 0.26 * s, n, h + 1.036, 0.055, 0.005);
    }
  }
  function festoon(x, n, y, end, count) {
    const p = (t) => point(x + t * (end - x), n, y - 4 * t * (1 - t) * 0.52);
    for (let i = 0; i < count; i++) {
      const a = p(i / count),
        b = p((i + 1) / count);
      beam(navy, a, b, 0.023);
      const q = a.clone().lerp(b, 0.5);
      beam(navy, q, q.clone().add(new T.Vector3(0, -0.115, 0)), 0.034);
      q.y -= 0.156;
      bulbs.push(q);
    }
  }
  // Café and ticket pavilions have different rooflines, shutters, stock
  // and hand-painted fascia. Face both street and boardwalk.
  for (const [x, col, title, sub] of [
    [441, mint, 'AURELIA', 'F E R R Y   •   T I C K E T S'],
    [481.5, rust, 'LIMONE', 'I C E S   •   G R A N I T A'],
    [507, navy, 'MARINA', 'F I S H   •   T A C K L E'],
  ]) {
    const n = 177.67,
      h = 2.2;
    box(teak, x, n, h - 0.42, 4.96, 2.6, 0.84);
    box(salt, x, n, h + 0.49, 4, 1.54, 0.96);
    for (let i = -8; i <= 8; i++) box(col, x + i * 0.23, n, h + 0.47, 0.208, 1.58, 0.84);
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        post(teak, x + 1.93 * s, n + t * 0.7, h + 1.41, 0.069, 2.82);
        beam(
          teak,
          point(x + 1.93 * s, n + t * 0.7, h + 1.92),
          point(x + 1.93 * s, n + t * 1.36, h + 2.015),
          0.064,
        );
      }
      box(col, x + 1.91 * s, n, h + 1.72, 0.062, 1.39, 1.37);
      box(teak, x, n + s * 0.91, h + 1.002, 4.3, 0.43, 0.115);
      box(navy, x, n + s * 0.77, h + 2.53, 4.36, 0.105, 0.735);
      sign(x, n + s * 0.83, h + 2.53, s > 0 ? Math.PI : 0, 4.28, 0.708, title, sub, col);
      for (let k = -6; k <= 6; k++) {
        const u = x + k * 0.36;
        beam(
          k % 2 ? salt : col,
          point(u, n + s * 0.82, h + 2.21),
          point(u, n + s * 1.46, h + 2.02),
          0.36,
          0.052,
        );
        box(k % 2 ? salt : col, u, n + s * 1.46, h + 1.95, 0.36, 0.06, 0.16);
      }
    }
    for (let i = 0; i < 3; i++)
      box(i === 1 ? col : salt, x, n, h + 2.94 + i * 0.09, 4.68 - 0.15 * i, 2.22 - i * 0.25, 0.092);
    for (let k = -5; k <= 5; k++) post(k % 3 ? gold : mint, x + k * 0.254, n, h + 1.17, 0.08, 0.43);
  }
  for (const x of [434, 456, 464, 489.5, 502]) parasol(x, 169.93, 2.22, 1.67, paints[Math.round(x / 2) % 4]);
  for (const x of [434, 456, 464, 489.5, 502]) {
    box(teak, x, 170.12, 2.09, 4.65, 3.24, 0.24);
    for (const sign of [-1, 1]) post(teak, x + sign * 2, 168.84, 1.02, 0.124, 2.21);
  }
  for (const [x, end] of [
    [430, 445],
    [451, 469],
    [475, 495],
    [501, 511],
  ]) {
    for (const u of [x, end]) {
      post(navy, u, 171.68, 3.94, 0.067, 3.68);
      post(gold, u, 171.68, 5.77, 0.11, 0.16);
    }
    festoon(x, 171.68, 5.63, end, Math.round((end - x) / 1.16));
  }
  for (const x of [448, 498]) {
    const color = x === 448 ? mint : rust;
    for (const sign of [-1, 1]) post(teak, x + sign * 1.61, 170.8, 3.61, 0.105, 3.44);
    box(color, x, 170.8, 5.09, 3.64, 0.18, 0.77);
    sign(
      x,
      170.904,
      5.09,
      Math.PI,
      3.53,
      0.7,
      x === 448 ? 'PIER  01' : 'PIER  02',
      'H A R B O R   •   L I N E',
      color,
    );
  }
  // The coastal coffee stop and the plaza seating have their own palette.
  sign(724, 216.57, 12.68, Math.PI, 5, 0.72, 'COSTA', 'C A F F È   •   V I S T A', rust);
  box(teak, 724, 216.49, 12.67, 5.11, 0.14, 0.79);
  festoon(714, 216.5, 12.59, 721.4, 9);
  festoon(726.6, 216.5, 12.59, 734, 9);
  for (const x of [716.5, 731.5]) parasol(x, 214.75, 9.65, 1.23, mint);
  for (const x of [531.8, 556.2])
    for (const n of [525.8, 538.2]) parasol(x, n, 28.09, 1.87, n < 532 ? mint : gold);
  for (const n of [337.74, 354.18]) festoon(536.2, n, 13.65, 551.8, 18);
  // Vines and laundry break up the repeated tile-roof skyline.
  for (const x of [424, 520])
    for (const [n, h] of [
      [196, 2.67],
      [216, 5.07],
      [236, 7.67],
    ]) {
      for (const side of [-1, 1]) post(teak, x + side * 3.9, n, h + 2.12, 0.047, 4.28);
      festoon(x - 3.9, n, h + 4.26, x + 3.9, 9);
      for (let i = 0; i < 6; i++) {
        const u = x - 3.2 + i * 1.09;
        const a = point(u, n, h + 4.26 - 0.52 * (1 - ((u - x) / 3.9) ** 2));
        const b = a.clone().add(new T.Vector3(0.69, 0, 0));
        const c = b.clone().add(new T.Vector3(0.12, -0.72 + 0.21 * Math.sin(i), 0.22));
        const d = c.clone().add(new T.Vector3(-0.7, 0, 0));
        triangle([salt, mint, '#f0ad86', '#8ab9b0'][i % 4], a, b, c, c, d, a);
      }
    }
  publicSpaces({ post, box, beam, add, sign, triangle });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(canvas, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(tints, 3));
  geo.computeVertexNormals();
  const shades = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }));
  shades.castShadow = shades.receiveShadow = true;
  shades.name = 'Market parasols and laundry';
  group.add(shades);
  const bulbsMesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.066, 1),
    new T.MeshBasicMaterial({ color: '#ffd48e' }),
    bulbs.length,
  );
  bulbs.forEach((p, i) => bulbsMesh.setMatrixAt(i, new T.Matrix4().setPosition(p)));
  group.add(bulbsMesh);
  const halo = new T.Points(
    new T.BufferGeometry().setFromPoints(bulbs),
    new T.ShaderMaterial({
      uniforms: { power: { value: 0 } },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader:
        'void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(420./-p.z,1.,88.);}',
      fragmentShader:
        'uniform float power; void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,.52,.17,power*pow(max(0.,1.-r),3.));}',
    }),
  );
  halo.onBeforeRender = () => {
    halo.material.uniforms.power.value = halo.material.opacity;
  };
  lighting.registerNightLight(halo.material, 1.0);
  group.add(halo);
}

// Ballistic droplets, broad circular ripples and impact foam, all in local
// coordinates. The stone basin below supplies the collision surface.
export function buildFountain(scene) {
  const time = { value: 0 };
  const surface = new T.Mesh(
    new T.CircleGeometry(8.18, 80),
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader:
        'varying vec2 p; void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `
    uniform float time;varying vec2 p;
    void main(){
      float d=length(p);
      float a=mod(atan(p.y,p.x)+.261799,.523599)-.261799;
      float hit=length(vec2(cos(a),sin(a))*d-vec2(2.9,0.));
      float glint=sin(12.*d-time*4.+sin(p.x*4.+time))*sin(14.*p.y+time);
      float spray=exp(-hit*2.7)*(.6+.36*cos(32.*hit-8.*time));
      float wave=sin(d*5.-time*3.7+glint*.45);
      vec3 water=mix(vec3(.014,.26,.26),vec3(.09,.57,.54),.45+.18*wave+.22*glint);
      gl_FragColor=vec4(water+vec3(spray+.26*pow(max(0.,glint),6.)),.88);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  surface.position.copy(point(544, 532, 28.415));
  surface.rotation.x = -Math.PI / 2;
  const drops = [];
  for (let i = 0; i < 12; i++) for (let j = 0; j < 72; j++) drops.push((i * Math.PI) / 6, j / 72, j % 2);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(drops, 3));
  const streams = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float time;
    void main(){
      float t=fract(position.y+time*.96+position.x);
      float a=position.x+.019*sin(291.*position.y)*t;
      float r=mix(1.25,2.18,position.z)+t*.73;
      float y=mix(3.54,1.68,position.z)+.45*t-mix(2.3,2.18,position.z)*t*t;
      vec4 p=modelViewMatrix*vec4(r*cos(a),y,r*sin(a),1.);
      gl_Position=projectionMatrix*p;gl_PointSize=clamp(54./-p.z,1.,13.);
    }`,
      fragmentShader:
        'void main(){gl_FragColor=vec4(.73,.99,1.,.77*(1.-smoothstep(.15,.5,length(gl_PointCoord-.5))));}',
    }),
  );
  streams.position.copy(surface.position);
  geo.boundingSphere = new T.Sphere(new T.Vector3(), 5);
  scene.add(surface, streams);
  return (t) => {
    time.value = t;
  };
}
