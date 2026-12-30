import { N, height, prepareTerrain } from './earthworks.js';
import { ridgeSky, createAtmosphere } from './hillLight.js';
import { RIVER } from './routes.js';
import { RIVERS_DATA } from './worldData.js';
import * as THREE from 'three';

export const WORLD_SIZE = 1000;
export const HALF_WORLD = 500;
export const SEA_LEVEL = 0.0;

// Map center, width, depth and rotation in radians, loaded from world/rivers.json.
export const SALT_PANS = RIVERS_DATA.legacy.saltPans;

/** Convert 1km map coordinates (mx: 0..1000 West->East, my: 0..1000 South->North) to Three.js (x, z) */
export function mapToWorld(mx, my) {
  return { x: mx - HALF_WORLD, z: HALF_WORLD - my };
}

/** Convert Three.js (x, z) back to 1km map coordinates (mx, my) */
export function worldToMap(x, z) {
  return { mx: x + HALF_WORLD, my: HALF_WORLD - z };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function hash2(ix, iz) {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uz);
}

export function fbm(x, z, octaves = 4) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * (vnoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

function ridgeNoise(x, z) {
  let v = 0;
  let amp = 0.55;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    const n = 1.0 - Math.abs(vnoise(x * freq, z * freq) * 2 - 1);
    v += amp * n * n;
    freq *= 2.1;
    amp *= 0.48;
  }
  return v;
}

function ellipseMask(mx, my, cx, cy, rx, ry, innerRatio = 0.45) {
  const dx = (mx - cx) / rx;
  const dy = (my - cy) / ry;
  const d = Math.hypot(dx, dy);
  return 1.0 - smoothstep(innerRatio, 1.0, d);
}

export function distToPolyline2D(px, py, pts) {
  let minD = Infinity;
  let bestT = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const t = len2 > 1e-6 ? clamp(((px - ax) * vx + (py - ay) * vy) / len2, 0, 1) : 0;
    const d = Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
    if (d < minD) {
      minD = d;
      bestT = (i + t) / (pts.length - 1);
    }
  }
  return { dist: minD, t: bestT };
}

/** Mountain River centerline in 1km (0..1000m) coordinates */
const RIVER_MAP_POINTS = RIVER.filter((_, i) => i % 14 === 0);
/** Exact 1km x 1km sculpted heightfield + biome classifier matching Aurelia Sector Map */
function naturalTerrain(x, z) {
  const { mx, my } = worldToMap(x, z);

  // 1. Coastline & Land Mask (all scaled cleanly to 0..1000m!)
  const coastNoise = fbm(mx * 0.008, my * 0.008, 3) * 28;
  const southShore = 152 + Math.sin(mx * 0.009) * 24 + coastNoise * 0.55;

  const harborCove = ellipseMask(mx, my, 472, 124, 92, 56, 0.35);
  const swBay = ellipseMask(mx, my, 184, 176, 136, 92, 0.3);
  const seCove = ellipseMask(mx, my, 784, 128, 144, 88, 0.25);

  const eastShore = 888 + Math.sin(my * 0.012) * 28 + Math.cos(my * 0.026) * 15 + coastNoise * 0.6;

  let landMask =
    smoothstep(southShore - 28, southShore + 30, my) * (1.0 - smoothstep(eastShore - 30, eastShore + 26, mx));

  landMask = clamp(landMask - harborCove * 1.15 - swBay * 1.1 - seCove * 0.95, 0, 1);

  // Restore Old Town Harbor Crescent hugging north of Turquoise Harbor Bay
  const harborNorthLip = ellipseMask(mx, my, 480, 204, 144, 64, 0.45);
  landMask = clamp(landMask + harborNorthLip * 0.95, 0, 1);
  const harborWater = ellipseMask(mx, my, 468, 132, 72, 37, 0.52);
  landMask = clamp(landMask - harborWater * 1.35, 0, 1);

  // Restore Lighthouse Island & Archipelago Islets
  const lighthouseIsle = ellipseMask(mx, my, 138, 94, 52, 44, 0.38);
  const isletNW = ellipseMask(mx, my, 76, 164, 33, 26, 0.3);
  const isletNE = ellipseMask(mx, my, 206, 212, 44, 32, 0.35);
  const isletEast = ellipseMask(mx, my, 256, 88, 22, 18, 0.25);
  const seaStackSE1 = ellipseMask(mx, my, 884, 256, 22, 19, 0.25);
  const seaStackSE2 = ellipseMask(mx, my, 932, 456, 18, 17, 0.25);
  const seaStackNE = ellipseMask(mx, my, 936, 784, 20, 18, 0.25);

  const islandMask = clamp(
    Math.max(lighthouseIsle, isletNW, isletNE, isletEast, seaStackSE1, seaStackSE2, seaStackNE),
    0,
    1,
  );
  landMask = Math.max(landMask, islandMask);

  // 2. Base Elevation Profile (natural 1km coastal island relief: 0..102m!)
  const northSlope = smoothstep(150, 960, my) * 40;
  const rollingHills = fbm(mx * 0.0042, my * 0.0042, 4) * 11 + 6;
  let h = northSlope + rollingHills;

  // 3. Sculpt All 11 Regional Landforms & Mountains
  // 3A. Observatory Peak & NW Mountain Massif (mx=152, my=912 -> ~98m peak!)
  const obsPeak = ellipseMask(mx, my, 152, 912, 196, 152, 0.06);
  const nwMountains = ellipseMask(mx, my, 90, 936, 230, 164, 0.15);
  const ridgeVal = ridgeNoise(mx * 0.007, my * 0.007);
  h += obsPeak * (54 + ridgeVal * 22) + nwMountains * (18 + ridgeVal * 14);

  const northRidge = smoothstep(870, 1000, my) * (1.0 - ellipseMask(mx, my, 580, 950, 104, 84, 0.2));
  h += northRidge * (22 + ridgeVal * 18);

  // 3B. Solar Basin Plateau (mx=264, my=768 -> flat graded terrace at 46m)
  const solarMask = ellipseMask(mx, my, 264, 768, 112, 76, 0.56);
  h = mix(h, 46.0, solarMask);

  // 3C. Terraced Olive Valleys — stepped agricultural contour terraces every 3.2m
  const oliveValleyMask = ellipseMask(mx, my, 596, 824, 236, 176, 0.45);
  if (oliveValleyMask > 0.01) {
    const rawValley = clamp(h * 0.85, 16, 56);
    const stepH = 3.2;
    const stepped =
      Math.floor(rawValley / stepH) * stepH + smoothstep(0.65, 1.0, (rawValley % stepH) / stepH) * stepH;
    h = mix(h, stepped, oliveValleyMask * 0.85);
  }

  // 3D. Red-Rock Quarry Open-Pit Amphitheater (mx=148, my=496 -> stepped 4.5m benches!)
  const quarryOuter = ellipseMask(mx, my, 148, 496, 164, 144, 0.25);
  if (quarryOuter > 0.01) {
    const qdx = (mx - 136) / 136;
    const qdy = (my - 492) / 112;
    const qd = clamp(Math.hypot(qdx, qdy), 0, 1);
    const pitRaw = 8.5 + qd * 34;
    const qStep = 4.5;
    const pitStepped =
      Math.floor(pitRaw / qStep) * qStep + smoothstep(0.75, 1.0, (pitRaw % qStep) / qStep) * qStep;
    h = mix(h, pitStepped, quarryOuter);
  }

  // 3E. Salt Flats Basin (mx=768, my=652 -> flat crystalline pans at +1.6m)
  const saltMask = ellipseMask(mx, my, 768, 652, 104, 124, 0.56);
  h = mix(h, 1.6, saltMask);

  // 3F. Wind-Mesa Highlands & Ochre Coastal Highway Ridge
  const windMesaMask = ellipseMask(mx, my, 772, 356, 96, 112, 0.45);
  h = mix(h, 24.0 + fbm(mx * 0.015, my * 0.015, 2) * 2.2, windMesaMask);
  const coastalRidgeMask = ellipseMask(mx, my, 868, 644, 40, 192, 0.35);
  h = mix(h, 12.0, coastalRidgeMask * (1.0 - saltMask * 0.5));

  // 3G. Downtown Skybridge Plaza Plateau (mx=544, my=532 -> flat civic plateau at +28m)
  const downtownMask = ellipseMask(mx, my, 544, 532, 88, 74, 0.62);
  h = mix(h, 28.0, downtownMask);

  // 3H. Canyon Workshop Gorge (mx=370, my=364 -> shelf at +14m)
  const canyonMask = ellipseMask(mx, my, 370, 364, 58, 72, 0.45);
  h = mix(h, 14.0, canyonMask);

  // 3I. Oasis Market Valley (mx=544, my=348 -> flat circular valley at +9.5m)
  const oasisMask = ellipseMask(mx, my, 544, 348, 62, 56, 0.58);
  h = mix(h, 9.5, oasisMask);

  // 3J. Coastal Promenade & Terraced Old Town (stepped terraces +2.0..+8.5m)
  const oldTownMask = ellipseMask(mx, my, 496, 224, 136, 66, 0.45);
  if (oldTownMask > 0.01) {
    const tSlope = clamp((my - 160) / 124, 0, 1);
    const terraceH = 2.0 + tSlope * 6.5;
    const otStep = 2.0;
    const otStepped =
      Math.floor(terraceH / otStep) * otStep + smoothstep(0.72, 1.0, (terraceH % otStep) / otStep) * otStep;
    h = mix(h, otStepped, oldTownMask);
  }

  // Harbor Quay Flat Apron (mx=404..544, my=156..188 -> +1.6m)
  const quayApron = ellipseMask(mx, my, 472, 176, 104, 28, 0.55);
  h = mix(h, 1.6, quayApron);

  // Lighthouse Island plateau (+6.5m)
  if (lighthouseIsle > 0.01) {
    h = mix(h, 6.5, lighthouseIsle);
  }

  // 4. Carve the Winding Mountain River Channel
  const riverSample = mx < 525 || mx > 741 ? { dist: Infinity } : distToPolyline2D(mx, my, RIVER_MAP_POINTS);
  const riverWidth = 9;
  const riverMask = 1.0 - smoothstep(riverWidth * 0.45, riverWidth * 1.45, riverSample.dist);

  // 5. Land/Sea Transition
  let finalH;
  if (landMask >= 0.999) {
    finalH = Math.max(0.8, h);
  } else if (landMask <= 0.001) {
    finalH = -7.0 + fbm(mx * 0.01, my * 0.01, 2) * 1.4;
  } else {
    finalH = mix(-6.5, Math.max(0.9, h), smoothstep(0.05, 0.92, landMask));
  }

  // 6. Primary Biome ID
  let biome = 'hills';
  if (finalH < 0.2) biome = 'sea';
  else if (finalH < 1.1) biome = 'beach';
  else if (saltMask > 0.48) biome = 'salt_flats';
  else if (quarryOuter > 0.48) biome = 'quarry';
  else if (downtownMask > 0.52) biome = 'downtown';
  else if (oasisMask > 0.5) biome = 'oasis';
  else if (quayApron > 0.45 && my < 191) biome = 'harbor';
  else if (oldTownMask > 0.48 || quayApron > 0.45) biome = 'old_town';
  else if (solarMask > 0.5) biome = 'solar_basin';
  else if (obsPeak > 0.35 || finalH > 62) biome = 'mountain';
  else if (windMesaMask > 0.45) biome = 'wind_mesa';
  else if (canyonMask > 0.48) biome = 'canyon';
  else if (lighthouseIsle > 0.3 || islandMask > 0.3) biome = 'archipelago';
  else if (oliveValleyMask > 0.35) biome = 'olive_valley';

  return {
    y: finalH,
    biome,
    riverMask,
    saltMask,
    quarryMask: quarryOuter,
    oliveMask: oliveValleyMask,
    oasisMask,
    downtownMask,
    oldTownMask,
    solarMask,
    windMesaMask,
    obsPeak,
    landMask,
  };
}

export function sampleTerrain(x, z) {
  const s = naturalTerrain(x, z);
  s.y = getTerrainHeight(x, z);
  if (s.y < 0) s.biome = 'sea';
  else if (s.biome === 'sea') s.biome = 'beach';
  return s;
}
export function getTerrainHeight(x, z) {
  prepareTerrain(naturalTerrain);
  return height(x, z);
}

export function getTerrainSlope(x, z) {
  const e = 2.5;
  const hx = (getTerrainHeight(x + e, z) - getTerrainHeight(x - e, z)) / (2 * e);
  const hz = (getTerrainHeight(x, z + e) - getTerrainHeight(x, z - e)) / (2 * e);
  return Math.hypot(hx, hz);
}

export function createTerrainDetailTexture() {
  const sz = 512;
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, sz, sz);
  let seed = 9001;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 23000; i++) {
    const x = rand() * sz;
    const y = rand() * sz;
    const r = 0.35 + rand() ** 3 * 3;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#c8c0b4';
    ctx.globalAlpha = 0.16 + 0.33 * rand();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(100, 100);
  tex.anisotropy = 4;
  return tex;
}

/** Build the crisp 1km x 1km vertex-colored sculpted terrain mesh (2.5 m grid) */
export function build1kmTerrainMesh() {
  const segs = N;
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const col = new THREE.Color();

  // Density, greenery and sand are sampled again by the grass streamer.
  const cover = new Uint8Array(pos.count * 3);
  const PAL = {
    meadow: new THREE.Color('#939343'),
    scrubGreen: new THREE.Color('#657d3d'),
    sand: new THREE.Color('#e5ba79'),
    seabed: new THREE.Color('#2d7c86'),
    beach: new THREE.Color('#e8d3a5'),
    sandstone: new THREE.Color('#d3b384'),
    cliff: new THREE.Color('#b88961'),
    quarryRed: new THREE.Color('#bc6242'),
    quarryOchre: new THREE.Color('#d28959'),
    oliveGreen: new THREE.Color('#7c9a53'),
    oliveTerrace: new THREE.Color('#9db368'),
    oasisGreen: new THREE.Color('#5a984e'),
    saltWhite: new THREE.Color('#ebe2dc'),
    saltRose: new THREE.Color('#e2cfd2'),
    mountainPale: new THREE.Color('#cbb799'),
    mountainPeak: new THREE.Color('#dfd5c5'),
    urbanStone: new THREE.Color('#d6cab4'),
    riverBed: new THREE.Color('#3c8a92'),
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const s = sampleTerrain(x, z);
    pos.setY(i, s.y);

    const micro = fbm(x * 0.04, z * 0.04, 2) * 0.5 + 0.5;
    if (s.y < -0.1) {
      col.copy(PAL.seabed).lerp(PAL.beach, smoothstep(-5, 0, s.y) * 0.6);
    } else if (s.y < 1.1) {
      col.copy(PAL.beach);
    } else if (s.saltMask > 0.42) {
      const cell = Math.abs(Math.sin(x * 0.075) * Math.cos(z * 0.075));
      col.copy(PAL.saltWhite).lerp(PAL.saltRose, cell * 0.65);
    } else if (s.quarryMask > 0.35) {
      const band = (Math.floor(s.y / 4.5) % 2) * 0.55;
      col.copy(PAL.quarryRed).lerp(PAL.quarryOchre, band + micro * 0.25);
    } else if (s.downtownMask > 0.5 || s.oldTownMask > 0.5) {
      col.copy(PAL.urbanStone).lerp(PAL.sandstone, micro * 0.55);
    } else if (s.oasisMask > 0.48) {
      col.copy(PAL.oasisGreen).lerp(PAL.oliveTerrace, micro * 0.555);
    } else if (s.oliveMask > 0.28) {
      const band = (Math.floor(s.y / 3.2) % 2) * 0.45;
      col.copy(PAL.oliveGreen).lerp(PAL.oliveTerrace, band + micro * 0.25);
    } else if (s.solarMask > 0.45) {
      col.copy(PAL.sandstone).lerp(PAL.cliff, 0.25 + micro * 0.2);
    } else if (s.y > 58) {
      col.copy(PAL.mountainPale).lerp(PAL.mountainPeak, smoothstep(58, 96, s.y));
    } else {
      col.copy(PAL.sandstone).lerp(PAL.oliveGreen, smoothstep(5, 28, s.y) * (0.24 + micro * 0.42));
    }

    const slope = getTerrainSlope(x, z);
    // Use broad swathes of sage and warm soil to break up the flat fields.
    const scrub = fbm(x * 0.016, z * 0.016, 4) + 0.38 * fbm(x * 0.083, z * 0.083, 2);
    if (
      s.y > 2 &&
      s.y < 58 &&
      s.quarryMask < 0.3 &&
      s.saltMask < 0.28 &&
      s.downtownMask < 0.45 &&
      s.oldTownMask < 0.5
    ) {
      const moss = smoothstep(-0.21, 0.54, scrub);
      col.lerp(PAL.oliveGreen, moss * 0.57);
      col.lerp(PAL.cliff, 0.2 * (1 - moss));
    }
    // The distant terrain keeps the same patch colours when individual
    // blades fade out. Salt pans, cliffs and paved districts retain their own materials.
    const dry = Math.max(s.solarMask, s.quarryMask*.81, s.windMesaMask*.63,
      (1-smoothstep(.7,2.8,s.y))*(1-s.downtownMask)*(1-s.oldTownMask));
    const sand = smoothstep(.33,.91,dry+scrub*.24) * (1-smoothstep(.18,.55,slope)) *
      (1-smoothstep(.23,.42,s.saltMask))*smoothstep(-.2,.35,s.y);
    const green = smoothstep(-.23,.49,scrub + s.oliveMask*.28 + s.riverMask*.4);
    const growth = smoothstep(1.1,2.6,s.y)*(1-smoothstep(.38,.84,slope))*
      (1-smoothstep(55,93,s.y))*(1-smoothstep(.17,.4,s.saltMask))*
      (1-smoothstep(.23,.64,s.quarryMask))*(1-Math.max(sand*.97,s.solarMask*.97,s.windMesaMask*.56));
    const meadow = growth*(1-smoothstep(.48,.89, Math.max(s.downtownMask,s.oldTownMask,s.oasisMask)));
    col.lerp(PAL.meadow,meadow*.82);
    col.lerp(PAL.scrubGreen,meadow*green*.78);
    col.lerp(PAL.sand,sand*(1-.46*s.quarryMask));
    cover[i*3]=Math.round(255*growth);
    cover[i*3+1]=Math.round(255*green);
    cover[i*3+2]=Math.round(255*sand);
    if (s.y > 1.2 && slope > 0.42 && s.quarryMask < 0.4) {
      col.lerp(
        PAL.cliff,
        smoothstep(0.42, 0.85, slope) * (0.53 + 0.19 * Math.cos(s.y * 0.61 + scrub * 5) + 0.14 * scrub),
      );
    }
    if (s.riverMask > 0.25 && s.y > 0) {
      col.lerp(PAL.riverBed, s.riverMask * 0.75);
    }

    col.multiplyScalar(0.81 + 0.29 * micro + 0.14 * scrub);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('cover', new THREE.BufferAttribute(cover, 3, true));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: createTerrainDetailTexture(),
    roughness: 0.91,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Aurelia1kmTerrain';
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// Keep the surveyed height field, normals, UVs and every triangle intact.
// Separate index ranges let Three cull terrain behind the chase camera and
// outside the moving shadow camera without changing the physics surface.
export function terrainTiles(source) {
  const group = new THREE.Group();
  group.name = source.name;
  const size = 80;
  const geo = source.geometry,
    corners = geo.index.array,
    p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let row = 0; row < N; row += size)
    for (let col = 0; col < N; col += size) {
      const g = new THREE.BufferGeometry(),
        box = new THREE.Box3();
      for (const [name, a] of Object.entries(geo.attributes)) g.setAttribute(name, a);
      const width = Math.min(size, N - col),
        height = Math.min(size, N - row);
      const ix = new Uint32Array(width * height * 6);
      for (let j = 0; j <= height; j++) {
        const start = ((row + j) * N + col) * 6;
        if (j < height) ix.set(corners.subarray(start, start + width * 6), j * width * 6);
        for (let i = 0; i <= width; i++)
          box.expandByPoint(v.fromBufferAttribute(p, (row + j) * (N + 1) + col + i));
      }
      g.setIndex(new THREE.BufferAttribute(ix, 1));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const tile = new THREE.Mesh(g, source.material);
      tile.castShadow = tile.receiveShadow = true;
      group.add(tile);
    }
  return group;
}

/** Build the winding mountain river, Oasis circular canal, Downtown fountain & Salt Flat ponds */
export function buildRiverAndCanals() {
  const group = new THREE.Group();
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#23b5be',
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });

  // 1. Mountain River Ribbon
  const positions = [],
    indices = [];
  for (let i = 0; i < RIVER.length; i++) {
    const [mx, my, y] = RIVER[i],
      a = RIVER[Math.max(0, i - 1)],
      b = RIVER[Math.min(i + 1, RIVER.length - 1)];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      k = 7.1 / Math.hypot(dx, dy);
    for (const side of [-1, 1])
      positions.push(
        mx - 500 + side * dy * k,
        (y + 0.015) * smoothstep(145, 168, my),
        500 - my + side * dx * k,
      );
    const n = 2 * i;
    if (i < RIVER.length - 1) indices.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rGeo.setIndex(indices);
  rGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(rGeo, waterMat);
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  // 2. Oasis Market Valley circular canal ring (mx=544, my=348, Y=9.65)
  const oasisC = mapToWorld(544, 348);
  const canalGeo = new THREE.RingGeometry(33, 40, 128);
  canalGeo.rotateX(-Math.PI / 2);
  const canal = new THREE.Mesh(canalGeo, waterMat);
  canal.position.set(oasisC.x, 9.52, oasisC.z);
  group.add(canal);

  // 3. Downtown Skybridge central fountain (mx=544, my=532, Y=28.25)
  const dtC = mapToWorld(544, 532);
  const fGeo = new THREE.CircleGeometry(8.5, 32);
  fGeo.rotateX(-Math.PI / 2);
  const fountain = new THREE.Mesh(fGeo, waterMat);
  fountain.position.set(dtC.x, 28.25, dtC.z);
  group.add(fountain);

  // 4. Shimmering Salt Flat evaporation ponds
  const saltMat = new THREE.MeshStandardMaterial({
    color: '#eedde2',
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.8,
  });
  const dikeMat = new THREE.MeshStandardMaterial({ color: '#ddd2c4', roughness: 0.9 });
  for (const [j, [pmx, pmy, w, d, rot]] of SALT_PANS.entries()) {
    const wp = mapToWorld(pmx, pmy);
    const py = Math.max(1.6, getTerrainHeight(wp.x, wp.z));
    const brine = saltMat.clone();
    brine.color.set(['#6db9bd', '#8dc4b5', '#d88885', '#ca8789', '#ecad96', '#e09a81', '#7cb5aa'][j]);
    brine.opacity = 0.89;
    brine.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
        #include <normal_fragment_maps>
        vec2 saltP = (vec4(-vViewPosition, 1.) * viewMatrix).xz;
        float waves = sin(40. * saltP.x + 7. * sin(saltP.y * 6.5)) * sin(saltP.y*12.);
        float grazing = pow(1. - clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        normal = normalize(normal+vec3(.019*waves,.027*waves,0.));
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.46,.75,.85),grazing*.58);
        diffuseColor.rgb *= 1.+.085*waves;
      `,
      );
    };
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(w, d), brine);
    pool.rotation.x = -Math.PI / 2;
    pool.rotation.z = rot;
    pool.position.set(wp.x, py + 0.14, wp.z);
    group.add(pool);

    const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 3.2, 0.45, d + 3.2), dikeMat);
    frame.position.set(wp.x, py - 0.12, wp.z);
    frame.rotation.y = rot;
    frame.receiveShadow = true;
    group.add(frame);
  }

  return group;
}

/** Sunlit Mediterranean Sky Dome sized cleanly for 5 km world views */
export function createSkyDome(radius = 6500) {
  const skyGeo = new THREE.SphereGeometry(radius, 32, 24);
  const uniforms = {
    uFogColor: { value: new THREE.Color() },
    uMood: { value: new THREE.Vector3() },
    uSkyPhoto: { value: null },
    uPhotoBlend: { value: 0 },
    uTopColor: { value: new THREE.Color('#196ba6') },
    uMidColor: { value: new THREE.Color('#4098c6') },
    uHorizonColor: { value: new THREE.Color('#cbe0e6') },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff4d6') },
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        wp.xyz += cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogColor;
      uniform vec3 uMood;
      uniform sampler2D uSkyPhoto;
      uniform float uPhotoBlend;
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      ${ridgeSky}
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
        col = mix(col, uTopColor, smoothstep(0.20, 0.82, h));
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        if(uPhotoBlend>0. && h>.0) {
          // The HDR sun is at (1218,239) in the 2048x1024 panorama.
          // Rotate its azimuth and remap elevation to match the game clock.
          vec2 east=normalize(uSunDir.xz+vec2(.00001,0.));
          vec2 bearing=vec2(dot(d.xz,east),dot(d.xz,vec2(-east.y,east.x)));
          float arc=asin(h)*.63661977;
          float sunArc=clamp(asin(clamp(uSunDir.y,0.,1.))*.63661977,.14,.92);
          float v=arc<sunArc ? .2666*arc/sunArc : .2666+.2334*(arc-sunArc)/(1.-sunArc);
          vec2 st=vec2(fract(.59497+atan(bearing.y,bearing.x)*.15915494),.5+v);
          vec3 photo=min(texture2D(uSkyPhoto,st).rgb,vec3(2.5));
          vec3 tint=mix(vec3(1.),vec3(1.25,.66,.41),uMood.y);
          tint=mix(tint,vec3(.038,.065,.15),uMood.z);
          float blend=uPhotoBlend*smoothstep(.018,.15,h)*(.62-.18*uMood.y-.21*uMood.z);
          col=mix(col,photo*tint,blend);
        }
        col += uSunColor * pow(sunAmt, 12.0) * 0.25;
        col += uSunColor * pow(sunAmt, 260.0) * 1.25;
        col=headlands(col,d,sunAmt,uMood);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        // Match the far edge of the sea even from the mountain pass.
        gl_FragColor.rgb = mix(uFogColor, gl_FragColor.rgb, smoothstep(0., .085, d.y));
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/** Animated Turquoise Mediterranean Sea sized for 5 km world horizon */
export function createMediterraneanSea({
  extent = 12000,
  segments = 160,
  depthOrigin = [-500, -500],
  depthSize = 1000,
} = {}) {
  const seaGeo = new THREE.PlaneGeometry(extent, extent, segments, segments);
  seaGeo.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
    uSunColor: { value: new THREE.Color('#fff5dd') },
    uShallowColor: { value: new THREE.Color('#1bb8b3') },
    uDeepColor: { value: new THREE.Color('#0a4d78') },
    uFogColor: { value: new THREE.Color('#d7e7ef') },
    uFogNear: { value: 460.0 },
    uFogFar: { value: 1650.0 },
    uMirror: { value: null },
    uMirrorVP: { value: new THREE.Matrix4() },
    uMirrorAmount: { value: 0 },
    uDepthOrigin: { value: new THREE.Vector2(depthOrigin[0], depthOrigin[1]) },
    uDepthSize: { value: depthSize },
  };

  const shore = new Uint8Array((N + 1) ** 2);
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      shore[j * (N + 1) + i] = Math.round(
        255 * clamp((2 - getTerrainHeight((i * 1000) / N - 500, (j * 1000) / N - 500)) / 10, 0, 1),
      );
    }
  const depthMap = new THREE.DataTexture(shore, N + 1, N + 1, THREE.RedFormat);
  depthMap.magFilter = depthMap.minFilter = THREE.LinearFilter;
  depthMap.needsUpdate = true;
  uniforms.uDepth = { value: depthMap };
  const seaMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      void main() {
        vec3 p = position;
        p.y += sin(p.x * 0.07 + uTime * 1.2) * cos(p.z * 0.06 + uTime * 0.9) * 0.16;
        p.y += sin((p.x * 0.15 - p.z * 0.13) + uTime * 1.7) * 0.08;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform sampler2D uDepth;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform sampler2D uMirror;
      uniform mat4 uMirrorVP;
      uniform float uMirrorAmount;
      uniform vec2 uDepthOrigin;
      uniform float uDepthSize;
      varying vec3 vWorldPos;
      void main() {
        vec2 uv = (vWorldPos.xz - uDepthOrigin) / uDepthSize;
        float depth = texture2D(uDepth, clamp(uv, 0.0, 1.0)).r;
        float outer=smoothstep(.485,.56,max(abs(uv.x-.5),abs(uv.y-.5)));
        depth=mix(depth,1.,outer);
        float shallowMask = 1.-smoothstep(.22,1.15,depth);
        vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMask);

        vec2 p=vWorldPos.xz;
        float ripple=sin(dot(p,vec2(.53,.17))+uTime)+.55*sin(dot(p,vec2(-.71,.73))-uTime*1.6);
        float nx=.036*sin(p.x*.63+p.y*.38+ripple+uTime);
        float nz=.044*cos(p.x*.18-p.y*.44+ripple-uTime);
        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        float spec = pow(max(dot(N, H), 0.0), 140.0);
        // Break the shoreline into wavelets rather than a solid white
        // rectangle over the shallow, dredged dock beds.
        float crest = sin(depth * 115.0 + ripple * 2.2 - uTime * 2.2);
        float foam = (1.-smoothstep(.20,.275,depth)) * smoothstep(.13,.93,crest) * .66;
        waterCol += vec3(.015,.035,.03) * ripple * shallowMask;

        waterCol = mix(waterCol, vec3(0.92, 0.98, 1.0), foam * 0.87);
        waterCol = mix(waterCol, uFogColor, fresnel * 0.34);
        if (uMirrorAmount > 0.) {
          vec4 projected = uMirrorVP * vec4(vWorldPos,1.);
          vec2 reflected = .5 + .5*projected.xy/max(.001,projected.w) + N.xz*.032;
          vec2 edge = min(reflected,1.-reflected);
          float fade = smoothstep(0.,.055,min(edge.x,edge.y));
          waterCol = mix(waterCol,texture2D(uMirror,reflected).rgb,
            uMirrorAmount*fade*(.15+.68*fresnel)*(1.-foam));
        }
        waterCol += uSunColor * spec * 1.15;

        float camDist = length(cameraPosition - vWorldPos);
        float fogF = smoothstep(uFogNear, uFogFar, camDist);
        gl_FragColor = vec4(waterCol, 0.95);
        #include <tonemapping_fragment>
        // Standard materials blend fog after tone mapping. Match that space.
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, fogF);
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(seaGeo, seaMat);
  mesh.position.y = SEA_LEVEL;
  return { mesh, uniforms };
}

/** Sun, hemisphere, haze, camera-following shadows and a fixed pool of night lights. */
export function createLightingSystem(scene, skyUniforms, seaUniforms, camera, visibility = 1) {
  const hemi = new THREE.HemisphereLight('#bfe6ff', '#d4a373', 0.9);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff4de', 2.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 750;
  const d = 92;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  scene.add(sun.target);

  const fog = new THREE.Fog('#d5e6f0', 400, 1610);
  scene.fog = fog;

  const sunDir = new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  const atmosphere = createAtmosphere(sun, hemi, fog, skyUniforms, seaUniforms, sunDir, visibility);
  const nightLights = [];
  // Keep a fixed shader budget instead of evaluating every lantern in the
  // kilometre on every fragment, including in direct sunlight.
  const lamps = [];
  const localLights = Array.from({ length: 4 }, () => {
    const light = new THREE.PointLight(0xffffff, 0, 26, 1.5);
    scene.add(light);
    return light;
  });

  const nearest = new Array(localLights.length);
  const lightAnchor = new THREE.Vector3(Infinity, Infinity, Infinity);
  let refreshLights = true,
    lampsOn = false;
  function setNightIntensity(light, amount) {
    if (light.emissive) light.emissiveIntensity = amount;
    else if (light.isMaterial) {
      light.opacity = amount;
      light.visible = amount > 0;
    } else light.intensity = amount;
  }
  function registerNightLight(light, maxIntensity) {
    refreshLights = true;
    nightLights.push({ light, maxIntensity });
    setNightIntensity(light, maxIntensity * skyUniforms.uMood.value.x);
    if (light.isPointLight) {
      light.visible = false;
      lamps.push({ light, p: new THREE.Vector3(), dist: 0 });
    }
  }

  function updateShadowFocus(targetPos) {
    atmosphere.focus(targetPos, camera ? camera.position.distanceTo(targetPos) : 0);
    if (refreshLights || (lampsOn && lightAnchor.distanceToSquared(targetPos) >= 4)) {
      lightAnchor.copy(targetPos);
      nearest.fill(null);
      if (lampsOn)
        for (const entry of lamps) {
          // Lamp posts are stationary. Update their world positions on
          // registration and time changes, then select the nearest four.
          if (refreshLights) entry.light.getWorldPosition(entry.p);
          entry.dist = entry.p.distanceToSquared(targetPos);
          let i = nearest.length;
          while (i && (!nearest[i - 1] || nearest[i - 1].dist > entry.dist)) i--;
          if (i === nearest.length) continue;
          for (let j = nearest.length - 1; j > i; j--) nearest[j] = nearest[j - 1];
          nearest[i] = entry;
        }
      for (let i = 0; i < localLights.length; i++) {
        const light = localLights[i],
          src = nearest[i];
        if (!src) {
          light.intensity = 0;
          continue;
        }
        light.color.copy(src.light.color);
        light.position.copy(src.p);
        light.distance = src.light.distance;
        light.decay = src.light.decay;
        light.intensity = src.light.intensity;
      }
      refreshLights = false;
    }
  }

  function updateTimeOfDay(hour) {
    const norm = clamp((hour - 6.0) / 14.0, 0, 1);
    const elevAngle = Math.pow(Math.max(0, Math.sin(norm * Math.PI)), 1.6) * 1.18 + 0.025;
    const azimAngle = (0.5 - norm) * Math.PI * 1.15 + 0.25;

    sunDir
      .set(
        Math.sin(azimAngle) * Math.cos(elevAngle),
        Math.sin(elevAngle),
        Math.cos(azimAngle) * Math.cos(elevAngle) * 0.75 + 0.25,
      )
      .normalize();

    const lampStrength = atmosphere.palette(hour);
    atmosphere.focus(sun.target.position, camera ? camera.position.distanceTo(sun.target.position) : 0);
    lampsOn = lampStrength > 0;
    refreshLights = true;
    for (const nl of nightLights) {
      setNightIntensity(nl.light, nl.maxIntensity * lampStrength);
    }

    const hh = Math.floor(hour);
    const mm = Math.round((hour - hh) * 60);
    const timeStr = `${String(hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
    let mood = 'Sunlit Morning';
    if (hour < 8.8) mood = 'Mediterranean Dawn';
    else if (hour < 12.2) mood = 'Sunlit Morning';
    else if (hour < 16.0) mood = 'High Noon';
    else if (hour < 18.8) mood = 'Golden Hour';
    else if (hour < 20.1) mood = 'Lantern Twilight';
    else mood = 'Mediterranean Night';
    return `${timeStr} · ${mood}`;
  }

  return {
    sun, hemi, fog, sunDir,
    mood: skyUniforms.uMood,
    registerNightLight,
    streetLamp(parent, x, y, z) {
      const lamp = new THREE.PointLight('#ffc079', 0, 18, 1.75);
      lamp.position.set(x, y, z);
      parent.add(lamp);
      registerNightLight(lamp, 37);
    },
    updateShadowFocus,
    updateTimeOfDay,
  };
}

// Continue the two inland edges into a low-detail mountain backdrop. The
// innermost ring shares every boundary sample with the playable heightfield.
export function buildHorizon(terrain) {
  const source = terrain.geometry.attributes;
  const path = [];
  for (let i = N; i >= 0; i--) path.push(i * (N + 1));
  for (let i = 1; i <= N; i++) path.push(i);
  const positions = [],
    colors = [],
    indices = [];
  const target = new THREE.Color('#8b9985');
  const steps = [0, 9, 20, 35, 55, 80, 110, 155, 210, 275, 350, 450, 560];
  for (const [ring, d] of steps.entries()) {
    path.forEach((id, i) => {
      const x = source.position.getX(id) * (1 + d / 500),
        z = source.position.getZ(id) * (1 + d / 500);
      const y = source.position.getY(id),
        mountain = fbm(x * 0.006, z * 0.006, 4) * 52 + 35;
      const shore = 1 - smoothstep(295, 450, Math.max(x / (1 + d / 500), z / (1 + d / 500)));
      const h = mix(y, mix(-8, mountain, shore), smoothstep(0, 150, d)) - smoothstep(200, 540, d) * 135;
      positions.push(x, h, z);
      const c = new THREE.Color().fromBufferAttribute(source.color, id);
      c.lerp(target, smoothstep(0, 95, d) * 0.82);
      colors.push(...c.toArray());
      const k = ring * path.length + i;
      if (ring && i) indices.push(k - path.length - 1, k - path.length, k, k - path.length - 1, k, k - 1);
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }),
  );
  mesh.name = 'Distant headlands';
  return mesh;
}
