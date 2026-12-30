// Phases 8 & 9: Reference-Video Inspired 5 km Environmental Art, Forests, Golden Meadow Grass,
// Stylized Boulders, Fallen Trail Logs, Wooden Mountain Fire-Lookout Towers, Campfires & Night Stars.
// Built with ultra-low-draw batched InstancedMesh (~6 draws total) to stay locked at 60 FPS!

import * as THREE from 'three';
import { WORLD_CONFIG, map5kmToWorld, inLegacyBlock5km } from './worldData.js';
import { sampleTerrain5km } from './terrain5km.js';
import { sample5kmRoadDeckHeight } from './roads5km.js';

export const LOOKOUT_TOWERS_5KM = [
  { id: 'LT01_CanyonOverlook', name: 'Canyon Overlook Tower', E: 1710, N: 1995, yaw: 0.45 },
  { id: 'LT02_PineRidge', name: 'Pine Ridge Lookout', E: 2150, N: 3440, yaw: -0.3 },
  { id: 'LT03_WindMesa', name: 'Wind Mesa Ridge Lookout', E: 3615, N: 1875, yaw: -1.1 },
  { id: 'LT04_ObservatoryTrail', name: 'Alpine Switchback Lookout', E: 1185, N: 4385, yaw: 0.85 },
];

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeAcc() {
  return { pos: [], norm: [], col: [], idx: [] };
}

function finalizeAcc(acc) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(acc.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(acc.col, 3));
  g.setIndex(acc.idx);
  g.computeBoundingSphere();
  return g;
}

function appendCone(acc, cx, baseY, cz, rBottom, rTop, h, segs, rgb) {
  const start = acc.pos.length / 3;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    acc.pos.push(cx + ca * rBottom, baseY, cz + sa * rBottom);
    acc.norm.push(ca * 0.85, 0.52, sa * 0.85);
    acc.col.push(rgb[0], rgb[1], rgb[2]);

    acc.pos.push(cx + ca * rTop, baseY + h, cz + sa * rTop);
    acc.norm.push(ca * 0.85, 0.52, sa * 0.85);
    acc.col.push(rgb[0] * 1.08, rgb[1] * 1.08, rgb[2] * 1.05);
  }
  for (let i = 0; i < segs; i++) {
    const b0 = start + i * 2;
    acc.idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2);
  }
}

function appendBox(acc, cx, cy, cz, sx, sy, sz, rgb) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const verts = [
    [cx - hx, cy - hy, cz - hz], [cx + hx, cy - hy, cz - hz], [cx + hx, cy + hy, cz - hz], [cx - hx, cy + hy, cz - hz],
    [cx - hx, cy - hy, cz + hz], [cx + hx, cy - hy, cz + hz], [cx + hx, cy + hy, cz + hz], [cx - hx, cy + hy, cz + hz],
  ];
  const faces = [
    [[4, 5, 6, 7], [0, 0, 1]], [[1, 0, 3, 2], [0, 0, -1]], [[3, 7, 6, 2], [0, 1, 0]],
    [[0, 1, 5, 4], [0, -1, 0]], [[5, 1, 2, 6], [1, 0, 0]], [[0, 4, 7, 3], [-1, 0, 0]],
  ];
  for (const [f, n] of faces) {
    const b = acc.pos.length / 3;
    for (const ci of f) {
      acc.pos.push(verts[ci][0], verts[ci][1], verts[ci][2]);
      acc.norm.push(n[0], n[1], n[2]);
      acc.col.push(rgb[0], rgb[1], rgb[2]);
    }
    acc.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
}

/** Stylized 3-tier alpine pine tree (matches reference video silhouettes). */
function buildPineTreeGeometry() {
  const acc = makeAcc();
  const trunk = [0.32, 0.22, 0.14];
  const foliage = [1, 1, 1]; // Tinted per instance (dark evergreen -> sunlit gold spruce!)
  appendCone(acc, 0, -0.4, 0, 0.38, 0.18, 3.6, 6, trunk);
  appendCone(acc, 0, 2.2, 0, 2.45, 0.65, 3.8, 7, foliage);
  appendCone(acc, -.63, 3.15, .61, 1.66, .3, 2.42, 6,[.72,.79,.68]);
  appendCone(acc, .43, 4.7, -.25, 1.92, 0.48, 3.4, 7, foliage);
  appendCone(acc, 0, 7.1, 0, 1.28, 0.08, 3.1, 7, foliage);
  return finalizeAcc(acc);
}

/** Stylized broadleaf autumn / Mediterranean maple & birch tree. */
function buildBroadleafGeometry() {
  const acc = makeAcc();
  const bark = [0.82, 0.78, 0.72]; // Pale birch/olive bark
  const crown = [1, 1, 1];
  appendCone(acc, 0, -0.4, 0, 0.3, 0.14, 4.2, 6, bark);
  appendCone(acc, 0, 3.4, 0, 2.1, 2.3, 1.6, 7, crown);
  appendCone(acc, 0, 5.0, 0, 2.3, 0.35, 2.4, 7, crown);
  appendCone(acc, 1.42, 4.2, .76, 1.64, .38, 1.95, 6, crown);
  appendCone(acc, -1.42, 3.8, -.76, 1.7, .45, 2.63, 6, [.83,.91,.79]);
  return finalizeAcc(acc);
}

/** Crossed golden meadow grass tuft (reference video 00:32 / 00:42 / 08:00). */
function buildGrassTuftGeometry() {
  const acc = makeAcc();
  const cBot = [0.68, 0.52, 0.22];
  const cTop = [0.96, 0.78, 0.34];
  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const w = 0.72;
    const h = 0.78 + (k % 2) * 0.18;
    const b = acc.pos.length / 3;
    acc.pos.push(-ca * w, -0.05, -sa * w, ca * w, -0.05, sa * w, ca * w * 0.55, h, sa * w * 0.55, -ca * w * 0.55, h, -sa * w * 0.55);
    acc.norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    acc.col.push(...cBot, ...cBot, ...cTop, ...cTop);
    acc.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  return finalizeAcc(acc);
}

/** Wooden Mountain Fire-Lookout Observation Tower (inspired by reference video 00:12 & 01:39). */
function buildLookoutTowerMesh(tower, groundY) {
  const g = new THREE.Group();
  g.name = tower.id;
  const acc = makeAcc();
  const timber = [0.58, 0.5, 0.42];
  const darkWood = [0.4, 0.33, 0.27];
  const roofCol = [0.32, 0.35, 0.38];
  const glass = [0.22, 0.34, 0.42];

  // 4 tapered stilt legs extending 6 m into hilltop slope so zero corner floats!
  for (const sx of [-2.4, 2.4]) {
    for (const sz of [-2.4, 2.4]) {
      appendBox(acc, sx, 3.2, sz, 0.44, 18.4, 0.44, timber);
    }
  }
  // Cross-bracing deck floors at y = 4, 8, 12
  for (const fy of [3.8, 7.8, 11.8]) {
    appendBox(acc, 0, fy, -2.4, 5.1, 0.28, 0.28, darkWood);
    appendBox(acc, 0, fy, 2.4, 5.1, 0.28, 0.28, darkWood);
    appendBox(acc, -2.4, fy, 0, 0.28, 0.28, 5.1, darkWood);
    appendBox(acc, 2.4, fy, 0, 0.28, 0.28, 5.1, darkWood);
  }
  // Catwalk platform + railings + cabin + pitched lookout roof
  appendBox(acc, 0, 12.2, 0, 7.2, 0.38, 7.2, timber);
  appendBox(acc, 0, 13.4, 0, 5.2, 2.1, 5.2, darkWood);
  appendBox(acc, 0, 14.3, 0, 5.35, 0.95, 5.35, glass);
  appendBox(acc, 0, 15.35, 0, 6.8, 0.36, 6.8, roofCol);
  appendBox(acc, 0, 16.05, 0, 4.4, 1.1, 4.4, roofCol);
  // Exterior access staircase ramp
  for (let s = 0; s < 14; s++) {
    appendBox(acc, 3.3, 0.5 + s * 0.85, -3.2 + s * 0.46, 1.1, 0.22, 0.55, timber);
  }

  const mesh = new THREE.Mesh(
    finalizeAcc(acc),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0.06 }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);

  // Warm cabin beacon light at night
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.45, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#ffd27d' }),
  );
  lantern.position.set(0, 14.3, 0);
  g.add(lantern);

  // Scenic stone campfire ring beside the tower
  const fireGlow = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 0.85, 6),
    new THREE.MeshBasicMaterial({ color: '#ff8a33' }),
  );
  fireGlow.position.set(6.5, 0.45, 4.2);
  g.add(fireGlow);

  const w = map5kmToWorld(tower.E, tower.N);
  g.position.set(w.x, groundY, w.z);
  g.rotation.y = tower.yaw || 0;
  return { group: g, lantern, fireGlow };
}

/**
 * Build the Phase 8 & 9 5 km Environmental Overhaul (mixed pine/autumn forests, wind-swaying
 * golden meadow grass, rocks/fallen logs, 4 mountain lookout towers & night starfield).
 */
export function build5kmEnvironment({ scene, collision }) {
  const group = new THREE.Group();
  group.name = 'Aurelia5km_NaturalEnvironment';
  scene.add(group);

  const rand = makeRng(202605);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // Helper: keep forests/rocks clear of districts, roads, sea, salt pans, quarry pit & SE legacy block
  const districtCenters = WORLD_CONFIG.districts.map((d) => ({
    E: d.anchorKm[0] * 1000,
    N: d.anchorKm[1] * 1000,
    r: d.id.startsWith('D04_') ? 390 : d.id.startsWith('D06_') ? 360 : d.id.startsWith('D09_') ? 350 : d.id.startsWith('D03_') ? 260 : 210,
  }));

  function isClearForNature(E, N, allowNearRoad = false) {
    if (E < 140 || E > 4860 || N < 140 || N > 4860) return false;
    if (inLegacyBlock5km(E, N)) return false;
    if (!allowNearRoad && sample5kmRoadDeckHeight(E, N) !== null) return false;
    for (const d of districtCenters) {
      if (Math.hypot(E - d.E, N - d.N) < d.r) return false;
    }
    return true;
  }

  // 1. Mixed Pine & Golden Spruce Forest (~1,350 instanced trees across mountains, valleys & hills)
  const pineData = [];
  const broadleafData = [];
  const PINE_PALETTE = ['#244624', '#2d562b', '#1e3c20', '#385f2c', '#c99326', '#dfa52b', '#b98324'];
  const AUTUMN_PALETTE = ['#d98c2b', '#cc5528', '#e2b53c', '#b84225', '#4f7334', '#69853b'];

  for (let i = 0; i < 4200 && pineData.length < 1350; i++) {
    const E = 180 + rand() * 4640;
    const N = 260 + rand() * 4560;
    if (!isClearForNature(E, N, false)) continue;
    const w = map5kmToWorld(E, N);
    const s = sampleTerrain5km(w.x, w.z);
    if (s.y < 6 || s.y > 225 || s.biome === 'sea' || s.biome === 'beach' || s.biome === 'salt_flats' || s.biome === 'quarry') continue;
    // Also keep a clean buffer from roads
    if (sample5kmRoadDeckHeight(E + 8, N) !== null || sample5kmRoadDeckHeight(E - 8, N) !== null) continue;
    if (sample5kmRoadDeckHeight(E, N + 8) !== null || sample5kmRoadDeckHeight(E, N - 8) !== null) continue;

    const sc = 0.85 + rand() * 0.95;
    const isAutumn = rand() < 0.34;
    if (isAutumn && broadleafData.length < 620) {
      broadleafData.push({ x: w.x, y: s.y - 0.15, z: w.z, s: sc, rot: rand() * Math.PI * 2, col: AUTUMN_PALETTE[Math.floor(rand() * AUTUMN_PALETTE.length)] });
    } else {
      pineData.push({ x: w.x, y: s.y - 0.15, z: w.z, s: sc, rot: rand() * Math.PI * 2, col: PINE_PALETTE[Math.floor(rand() * PINE_PALETTE.length)] });
    }
    collision?.addStaticCylinder(w.x, s.y - 0.5, w.z, 0.42 * sc, 7 * sc, 'tree');
  }

  const foliageMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.02 });
  const pineMesh = new THREE.InstancedMesh(buildPineTreeGeometry(), foliageMat, Math.max(1, pineData.length));
  pineMesh.name = 'Env5km_PineForest';
  pineMesh.castShadow = true;
  pineMesh.receiveShadow = true;
  pineData.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(idx, dummy.matrix);
    pineMesh.setColorAt(idx, color.set(p.col));
  });
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  group.add(pineMesh);

  const broadleafMesh = new THREE.InstancedMesh(buildBroadleafGeometry(), foliageMat, Math.max(1, broadleafData.length));
  broadleafMesh.name = 'Env5km_AutumnBroadleaf';
  broadleafMesh.castShadow = true;
  broadleafMesh.receiveShadow = true;
  broadleafData.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.setScalar(p.s);
    dummy.updateMatrix();
    broadleafMesh.setMatrixAt(idx, dummy.matrix);
    broadleafMesh.setColorAt(idx, color.set(p.col));
  });
  broadleafMesh.instanceMatrix.needsUpdate = true;
  if (broadleafMesh.instanceColor) broadleafMesh.instanceColor.needsUpdate = true;
  group.add(broadleafMesh);

  // 2. Wind-Swaying Golden Meadow Grass Tufts (~2,400 instances across hillsides & trail verges)
  const grassData = [];
  const GRASS_COLORS = ['#d8a23e', '#c69335', '#8f9b42', '#e2b651', '#78893c'];
  for (let i = 0; i < 6000 && grassData.length < 2400; i++) {
    const E = 200 + rand() * 4600;
    const N = 300 + rand() * 4400;
    if (!isClearForNature(E, N, false)) continue;
    const w = map5kmToWorld(E, N);
    const s = sampleTerrain5km(w.x, w.z);
    if (s.y < 3 || s.y > 195 || s.biome === 'sea' || s.biome === 'salt_flats' || s.biome === 'quarry') continue;
    grassData.push({
      x: w.x,
      y: s.y - 0.05,
      z: w.z,
      sx: 1.0 + rand() * 1.4,
      sy: 0.75 + rand() * 1.15,
      rot: rand() * Math.PI * 2,
      col: GRASS_COLORS[Math.floor(rand() * GRASS_COLORS.length)],
    });
  }

  const windUniform = { value: 0 };
  const grassMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float tip = clamp(position.y, 0.0, 1.0);
       transformed.x += sin(uWindTime * 1.85 + instanceMatrix[3][0] * 0.07 + instanceMatrix[3][2] * 0.05) * 0.14 * tip;
       transformed.z += cos(uWindTime * 1.45 + instanceMatrix[3][2] * 0.06) * 0.09 * tip;`,
    );
  };

  const grassMesh = new THREE.InstancedMesh(buildGrassTuftGeometry(), grassMat, Math.max(1, grassData.length));
  grassMesh.name = 'Env5km_MeadowGrass';
  grassMesh.receiveShadow = true;
  grassData.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.sx, p.sy, p.sx);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(idx, dummy.matrix);
    grassMesh.setColorAt(idx, color.set(p.col));
  });
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // 3. Stylized Boulders & Outcrops (~450 instances along hills, riverbanks & rock-crawling passes)
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8e887f', roughness: 0.92, metalness: 0.04 });
  const rockData = [];
  for (let i = 0; i < 1600 && rockData.length < 450; i++) {
    const E = 220 + rand() * 4560;
    const N = 320 + rand() * 4400;
    if (!isClearForNature(E, N, false)) continue;
    const w = map5kmToWorld(E, N);
    const s = sampleTerrain5km(w.x, w.z);
    if (s.y < 2 || s.biome === 'sea' || s.biome === 'salt_flats') continue;
    if (sample5kmRoadDeckHeight(E + 7, N) !== null || sample5kmRoadDeckHeight(E - 7, N) !== null) continue;
    const rx = 1.2 + rand() * 3.2;
    const ry = 0.7 + rand() * 1.9;
    const rz = 1.2 + rand() * 3.2;
    rockData.push({ x: w.x, y: s.y + ry * 0.28, z: w.z, rx, ry, rz, rot: rand() * Math.PI * 2 });
    if (Math.max(rx, rz) > 1.8) {
      collision?.addStaticCylinder(w.x, s.y - 0.5, w.z, Math.max(rx, rz) * 0.82, ry * 1.4, 'rock');
    }
  }
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, Math.max(1, rockData.length));
  rockMesh.name = 'Env5km_Boulders';
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  rockData.forEach((r, idx) => {
    dummy.position.set(r.x, r.y, r.z);
    dummy.rotation.set(0.2 * (idx % 3), r.rot, 0.15 * ((idx + 1) % 3));
    dummy.scale.set(r.rx, r.ry, r.rz);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(idx, dummy.matrix);
  });
  // A single island-wide bounding sphere previously submitted all 450
  // boulders to both the color and shadow passes at the quay. Keep full
  // geometry and all colliders, packing only matrices inside the fog range.
  const rockTransforms = rockMesh.instanceMatrix.array.slice();
  rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rockMesh.instanceMatrix.needsUpdate = true;
  let rockX=Infinity, rockZ=Infinity, rockRange=0;
  function updateBoulders(camera) {
    // Allow for the edge of the view, tall rocks and travel between updates.
    const range = Math.ceil((scene.fog?.far ?? 18000)*1.6/64)*64 + 64;
    if (rockRange===range && Math.hypot(camera.x-rockX,camera.z-rockZ)<32) return;
    rockX=camera.x;
    rockZ=camera.z;
    rockRange=range;
    const packed=rockMesh.instanceMatrix.array;
    let n=0;
    for (let i=0;i<rockData.length;i++) {
      const dx=rockData[i].x-rockX, dz=rockData[i].z-rockZ;
      if (dx*dx+dz*dz>range*range) continue;
      for (let k=0;k<16;k++) packed[n*16+k]=rockTransforms[i*16+k];
      n++;
    }
    rockMesh.count=n;
    rockMesh.boundingSphere=null;
    rockMesh.instanceMatrix.needsUpdate=true;
  }
  group.add(rockMesh);

  // 4. 4 Scenic Wooden Mountain Fire-Lookout Observation Towers & Campfires
  const towers = [];
  for (const t of LOOKOUT_TOWERS_5KM) {
    const w = map5kmToWorld(t.E, t.N);
    const gy = sampleTerrain5km(w.x, w.z).y;
    const built = buildLookoutTowerMesh(t, gy);
    group.add(built.group);
    towers.push({ ...t, ...built, x: w.x, y: gy, z: w.z });
    collision?.addStaticBox(w.x - 2.6, gy - 1, w.z - 2.6, w.x + 2.6, gy + 16, w.z + 2.6, 'building', false);
  }

  // 5. Night Starfield Dome (fades in smoothly during twilight & night!)
  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.12 + rand() * 0.88);
    const R = 5800;
    starPos[i * 3] = R * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = R * Math.cos(phi);
    starPos[i * 3 + 2] = R * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#fff6de',
    size: 22,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = 'Env5km_Starfield';
  stars.frustumCulled = false;
  group.add(stars);

  function update(elapsed, cameraPos, sunHour = 10.5, detailScale = 1.0) {
    updateBoulders(cameraPos);
    windUniform.value = elapsed;
    grassMesh.visible = detailScale >= 0.7;
    stars.position.set(cameraPos.x, 0, cameraPos.z);

    // Smooth starfield & campfire / lookout lantern visibility at twilight & night
    const nightAmt = sunHour < 6.8 ? THREE.MathUtils.smoothstep(6.8 - sunHour, 0, 1.0)
      : sunHour > 18.8 ? THREE.MathUtils.smoothstep(sunHour - 18.8, 0, 1.4) : 0;
    starMat.opacity = nightAmt * 0.92;
    stars.visible = nightAmt > 0.02;
    const flicker = 0.88 + 0.18 * Math.sin(elapsed * 9.5) + 0.08 * Math.cos(elapsed * 17.3);
    for (const t of towers) {
      t.lantern.visible = nightAmt > 0.15;
      t.fireGlow.scale.set(1, flicker, 1);
    }
  }

  return {
    group,
    towers,
    forest: {pines:pineData,broadleafs:broadleafData,pineMesh,broadleafMesh},
    update,
    stats: () => ({
      pines: pineData.length,
      broadleafs: broadleafData.length,
      grassTufts: grassData.length,
      boulders: rockData.length,
      lookoutTowers: towers.length,
    }),
  };
}
