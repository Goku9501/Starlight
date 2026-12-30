// 250 m Chunked Terrain System with LOD0-LOD3, 4-edge skirts (zero cracks),
// chunk-local vertices, and a single-draw 5 km coarse global far terrain mesh.

import * as THREE from 'three';
import { graphics } from './quality.js';

// Each 250 m chunk is 100x100 cells at 2.5 m (LOD0). Strides divide 100 evenly
// so every LOD shares exact chunk corners and perimeter lines.
export const TERRAIN_LOD_STRIDES = [1, 2, 4, 10]; // 100x100, 50x50, 25x25, 10x10 cells
export const TERRAIN_SKIRT_DEPTH = 3.5;

const LOD_DISTANCES = [320, 680, 1150]; // edge distances (m) for LOD0 -> LOD1 -> LOD2 -> LOD3

/**
 * Build one LOD geometry (surface grid + 4 downward perimeter skirts) sliced
 * from a shared full-resolution source terrain geometry (e.g. legacy 1 km N=400).
 * Keeps exact vertex positions, normals, UVs, colors, and cover attributes so
 * ground() matches LOD0 to 0.000 m and existing terrain shaders work unchanged.
 */
function buildSliceLodGeometry(sourceGeo, gridN, rowStart, colStart, chunkCells, stride, skirtDepth) {
  const srcPos = sourceGeo.attributes.position;
  const srcNorm = sourceGeo.attributes.normal;
  const srcUv = sourceGeo.attributes.uv;
  const srcCol = sourceGeo.attributes.color;
  const srcCover = sourceGeo.attributes.cover;
  const rowStride = gridN + 1;

  const cells = chunkCells / stride;
  const vertsPerSide = cells + 1;
  const gridVertCount = vertsPerSide * vertsPerSide;
  const skirtVertCount = vertsPerSide * 4;
  const totalVerts = gridVertCount + skirtVertCount;

  const pos = new Float32Array(totalVerts * 3);
  const norm = srcNorm ? new Float32Array(totalVerts * 3) : null;
  const uv = srcUv ? new Float32Array(totalVerts * 2) : null;
  const col = srcCol ? new Float32Array(totalVerts * 3) : null;
  const cover = srcCover ? new Uint8Array(totalVerts * 3) : null;

  const box = new THREE.Box3();
  const tmpV = new THREE.Vector3();

  function copyVert(dstIdx, srcIdx, yOffset = 0) {
    const x = srcPos.getX(srcIdx);
    const y = srcPos.getY(srcIdx) + yOffset;
    const z = srcPos.getZ(srcIdx);
    pos[dstIdx * 3] = x;
    pos[dstIdx * 3 + 1] = y;
    pos[dstIdx * 3 + 2] = z;
    if (yOffset === 0) box.expandByPoint(tmpV.set(x, y, z));
    if (norm) {
      norm[dstIdx * 3] = srcNorm.getX(srcIdx);
      norm[dstIdx * 3 + 1] = srcNorm.getY(srcIdx);
      norm[dstIdx * 3 + 2] = srcNorm.getZ(srcIdx);
    }
    if (uv) {
      uv[dstIdx * 2] = srcUv.getX(srcIdx);
      uv[dstIdx * 2 + 1] = srcUv.getY(srcIdx);
    }
    if (col) {
      col[dstIdx * 3] = srcCol.getX(srcIdx);
      col[dstIdx * 3 + 1] = srcCol.getY(srcIdx);
      col[dstIdx * 3 + 2] = srcCol.getZ(srcIdx);
    }
    if (cover) {
      const k = srcIdx * 3;
      cover[dstIdx * 3] = srcCover.array[k];
      cover[dstIdx * 3 + 1] = srcCover.array[k + 1];
      cover[dstIdx * 3 + 2] = srcCover.array[k + 2];
    }
  }

  // 1. Interior & perimeter surface vertices
  for (let j = 0; j <= cells; j++) {
    const r = rowStart + j * stride;
    for (let i = 0; i <= cells; i++) {
      const c = colStart + i * stride;
      copyVert(j * vertsPerSide + i, r * rowStride + c, 0);
    }
  }

  // 2. Surface triangle indices (matching Three.PlaneGeometry diagonal winding)
  const surfIndices = cells * cells * 6;
  const skirtIndices = cells * 4 * 6;
  const indices = new Uint32Array(surfIndices + skirtIndices);
  let ptr = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * vertsPerSide + i;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  // 3. Four downward skirts along North (j=0), South (j=cells), West (i=0), East (i=cells)
  let skirtCursor = gridVertCount;
  function addSkirt(edgeIndices, flipWinding) {
    const base = skirtCursor;
    for (let k = 0; k < edgeIndices.length; k++) {
      const gridVert = edgeIndices[k];
      const r = rowStart + Math.floor(gridVert / vertsPerSide) * stride;
      const c = colStart + (gridVert % vertsPerSide) * stride;
      copyVert(skirtCursor++, r * rowStride + c, -skirtDepth);
    }
    for (let k = 0; k < edgeIndices.length - 1; k++) {
      const t0 = edgeIndices[k];
      const t1 = edgeIndices[k + 1];
      const b0 = base + k;
      const b1 = base + k + 1;
      if (!flipWinding) {
        indices[ptr++] = t0;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = b1;
        indices[ptr++] = b0;
      } else {
        indices[ptr++] = t0;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = b1;
      }
    }
  }

  const north = [],
    south = [],
    west = [],
    east = [];
  for (let i = 0; i <= cells; i++) {
    north.push(i);
    south.push(cells * vertsPerSide + i);
  }
  for (let j = 0; j <= cells; j++) {
    west.push(j * vertsPerSide);
    east.push(j * vertsPerSide + cells);
  }
  addSkirt(north, false);
  addSkirt(south, true);
  addSkirt(west, true);
  addSkirt(east, false);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (norm) g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (cover) g.setAttribute('cover', new THREE.BufferAttribute(cover, 3, true));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  // Expand box vertically to include skirt bottom for accurate culling
  const fullBox = box.clone();
  fullBox.min.y -= skirtDepth;
  g.boundingBox = fullBox;
  g.boundingSphere = fullBox.getBoundingSphere(new THREE.Sphere());
  g.userData.surfaceVertCount = gridVertCount;
  g.userData.skirtVertCount = skirtVertCount;
  g.userData.cells = cells;
  return g;
}

/**
 * Replace flat 5x5 full-res tiles with 4x4 (16) 250 m LOD terrain chunks with skirts.
 * Preserves exact LOD0 surface match with height(x, z) and shares sourceMesh.material.
 */
export function createChunkedTerrainFromSource(
  sourceMesh,
  { gridN = 400, chunksPerSide = 4, skirtDepth = TERRAIN_SKIRT_DEPTH } = {},
) {
  const chunkCells = gridN / chunksPerSide;
  const group = new THREE.Group();
  group.name = sourceMesh.name || 'AureliaChunkedTerrain';
  const chunks = [];

  for (let cy = 0; cy < chunksPerSide; cy++) {
    for (let cx = 0; cx < chunksPerSide; cx++) {
      const rowStart = cy * chunkCells;
      const colStart = cx * chunkCells;
      const lodGeos = TERRAIN_LOD_STRIDES.map((stride) =>
        buildSliceLodGeometry(sourceMesh.geometry, gridN, rowStart, colStart, chunkCells, stride, skirtDepth),
      );
      const mesh = new THREE.Mesh(lodGeos[0], sourceMesh.material);
      mesh.name = `TerrainChunk_${cx}_${cy}`;
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      group.add(mesh);
      const center = lodGeos[0].boundingSphere.center.clone();
      const halfSpan = (lodGeos[0].boundingBox.max.x - lodGeos[0].boundingBox.min.x) * 0.5;
      chunks.push({
        cx,
        cy,
        key: `${cx}_${cy}`,
        mesh,
        lodGeos,
        lod: 0,
        center,
        halfSpan,
        sphere: lodGeos[0].boundingSphere,
      });
    }
  }

  function update(camera, frustum = null, shadowTarget = null) {
    const camPos = camera.position;
    const detail = Math.max(0.55, graphics.detail || 1);
    // Keep high-altitude overview crisp while letting distant chunks step down cleanly.
    const altBoost = camera.position.y > 140 ? 1.35 : 1.0;
    const d0 = LOD_DISTANCES[0] * detail * altBoost;
    const d1 = LOD_DISTANCES[1] * detail * altBoost;
    const d2 = LOD_DISTANCES[2] * detail * altBoost;

    for (const ch of chunks) {
      const dist = Math.max(0, camPos.distanceTo(ch.center) - ch.halfSpan);
      const prev = ch.lod;
      const next =
        dist < d0 * (prev === 0 ? 1.1 : 0.95)
          ? 0
          : dist < d1 * (prev === 1 ? 1.1 : 0.95)
            ? 1
            : dist < d2 * (prev === 2 ? 1.1 : 0.95)
              ? 2
              : 3;
      if (next !== prev) {
        ch.lod = next;
        ch.mesh.geometry = ch.lodGeos[next];
      }
      // Only chunks near the directional shadow camera need to cast shadows into the 2048 map.
      const shRef = shadowTarget || camPos;
      const shDist = Math.hypot(ch.center.x - shRef.x, ch.center.z - shRef.z) - ch.halfSpan;
      ch.mesh.castShadow = shDist < 145;
      if (frustum) {
        ch.mesh.visible = ch.mesh.castShadow || frustum.intersectsSphere(ch.sphere);
      }
    }
  }

  return { group, chunks, update };
}

/**
 * Build a chunk-local terrain geometry (vertices centered around (0, y, 0) in [-half..+half])
 * for any 250 m chunk in the 5 km world, including 4-edge downward skirts.
 */
export function buildTerrainChunkGeometry(options) {
  // Tools and first loads require a complete mesh before returning.
  return terrainRows(options, false).next().value;
}

function* terrainRows({
  centerX,
  centerZ,
  chunkSize = 250,
  cells = 100,
  sampleFn,
  skirtDepth = TERRAIN_SKIRT_DEPTH,
}, incremental) {
  const half = chunkSize * 0.5;
  const step = chunkSize / cells;
  const vertsPerSide = cells + 1;
  const gridVertCount = vertsPerSide * vertsPerSide;
  const totalVerts = gridVertCount + vertsPerSide * 4;

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const col = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const heights = new Float32Array(gridVertCount);
  const box = new THREE.Box3();
  const tmpV = new THREE.Vector3();

  const heightAt = (wx, wz) => {
    const s = sampleFn(wx, wz);
    return typeof s === 'number' ? s : s.y;
  };

  for (let j = 0; j <= cells; j++) {
    const lz = -half + j * step;
    const wz = centerZ + lz;
    for (let i = 0; i <= cells; i++) {
      const lx = -half + i * step;
      const wx = centerX + lx;
      const idx = j * vertsPerSide + i;
      const s = sampleFn(wx, wz);
      const y = typeof s === 'number' ? s : s.y;
      heights[idx] = y;
      pos[idx * 3] = lx;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = lz;
      uv[idx * 2] = wx / 250;
      uv[idx * 2 + 1] = wz / 250;
      if (s && s.color) {
        col[idx * 3] = s.color[0];
        col[idx * 3 + 1] = s.color[1];
        col[idx * 3 + 2] = s.color[2];
      } else {
        col[idx * 3] = 0.45;
        col[idx * 3 + 1] = 0.5;
        col[idx * 3 + 2] = 0.25;
      }
      box.expandByPoint(tmpV.set(lx, y, lz));
    }
    if (incremental) yield;
  }

  // Compute smooth surface-only normals so downward perimeter skirts never crease chunk seams.
  // Boundary vertices sample across the chunk edge at a fixed spacing so adjacent LODs match seamlessly.
  const edgeEps = step <= 25 ? 2.5 : step * 0.5;
  for (let j = 0; j <= cells; j++) {
    const wz = centerZ - half + j * step;
    for (let i = 0; i <= cells; i++) {
      const wx = centerX - half + i * step;
      const idx = j * vertsPerSide + i;
      let dhdx, dhdz;
      if (i > 0 && i < cells && j > 0 && j < cells) {
        dhdx = (heights[idx + 1] - heights[idx - 1]) / (2 * step);
        dhdz = (heights[idx + vertsPerSide] - heights[idx - vertsPerSide]) / (2 * step);
      } else {
        dhdx = (heightAt(wx + edgeEps, wz) - heightAt(wx - edgeEps, wz)) / (2 * edgeEps);
        dhdz = (heightAt(wx, wz + edgeEps) - heightAt(wx, wz - edgeEps)) / (2 * edgeEps);
      }
      const inv = 1 / Math.hypot(-dhdx, 1, -dhdz);
      norm[idx * 3] = -dhdx * inv;
      norm[idx * 3 + 1] = inv;
      norm[idx * 3 + 2] = -dhdz * inv;
    }
    if (incremental && (j % 10 === 0 || j === cells)) yield;
  }

  const indices = new Uint32Array(cells * cells * 6 + cells * 4 * 6);
  let ptr = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * vertsPerSide + i;
      const b = a + 1;
      const c = a + vertsPerSide;
      const d = c + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
    }
  }

  let skirtCursor = gridVertCount;
  function addSkirt(edgeIndices, flipWinding) {
    const base = skirtCursor;
    for (let k = 0; k < edgeIndices.length; k++) {
      const src = edgeIndices[k];
      pos[skirtCursor * 3] = pos[src * 3];
      pos[skirtCursor * 3 + 1] = pos[src * 3 + 1] - skirtDepth;
      pos[skirtCursor * 3 + 2] = pos[src * 3 + 2];
      norm[skirtCursor * 3] = norm[src * 3];
      norm[skirtCursor * 3 + 1] = norm[src * 3 + 1];
      norm[skirtCursor * 3 + 2] = norm[src * 3 + 2];
      col[skirtCursor * 3] = col[src * 3];
      col[skirtCursor * 3 + 1] = col[src * 3 + 1];
      col[skirtCursor * 3 + 2] = col[src * 3 + 2];
      uv[skirtCursor * 2] = uv[src * 2];
      uv[skirtCursor * 2 + 1] = uv[src * 2 + 1];
      skirtCursor++;
    }
    for (let k = 0; k < edgeIndices.length - 1; k++) {
      const t0 = edgeIndices[k];
      const t1 = edgeIndices[k + 1];
      const b0 = base + k;
      const b1 = base + k + 1;
      if (!flipWinding) {
        indices[ptr++] = t0;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = b1;
        indices[ptr++] = b0;
      } else {
        indices[ptr++] = t0;
        indices[ptr++] = b0;
        indices[ptr++] = t1;
        indices[ptr++] = t1;
        indices[ptr++] = b0;
        indices[ptr++] = b1;
      }
    }
  }
  const north = [],
    south = [],
    west = [],
    east = [];
  for (let i = 0; i <= cells; i++) {
    north.push(i);
    south.push(cells * vertsPerSide + i);
  }
  for (let j = 0; j <= cells; j++) {
    west.push(j * vertsPerSide);
    east.push(j * vertsPerSide + cells);
  }
  addSkirt(north, false);
  addSkirt(south, true);
  addSkirt(west, true);
  addSkirt(east, false);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  box.min.y -= skirtDepth;
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return g;
}

/**
 * Single-draw coarse global terrain mesh (~40 m spacing across 5 km = 125x125 cells = 31,250 tris)
 * providing continuous silhouette coverage beyond the 1.5 km chunk streaming ring.
 */
export function buildFarTerrainMesh({
  worldSize = 5000,
  cellStepM = 40,
  sampleFn,
  material = null,
}) {
  const cells = Math.round(worldSize / cellStepM);
  const geo = buildTerrainChunkGeometry({
    centerX: 0,
    centerZ: 0,
    chunkSize: worldSize,
    cells,
    sampleFn,
    skirtDepth: 0,
  });
  const mat =
    material ||
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02,
    });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'AureliaFarTerrain5km';
  mesh.position.y = -0.35;
  mesh.receiveShadow = false;
  mesh.castShadow = false;
  return mesh;
}

/**
 * Full 5 km streaming terrain controller (20x20 = 400 chunks + 1 coarse far mesh).
 * Only allocates GPU chunk geometries inside the visible ring (<= 1500 m) and
 * disposes them cleanly when unloaded. Ready for Stage F4 / T1.
 */
export function createStreamingTerrain({
  worldSize = 5000,
  chunkSize = 250,
  visibleRadius = 1500,
  sampleFn,
  material = null,
}) {
  const halfWorld = worldSize * 0.5;
  const chunksPerAxis = Math.round(worldSize / chunkSize);
  const group = new THREE.Group();
  group.name = 'AureliaTerrain5km';

  const sharedMat =
    material ||
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.91,
      metalness: 0.02,
    });

  const farCutout = {
    focus: { value: new THREE.Vector2(1e6, 1e6) },
    innerR: { value: Math.max(0, visibleRadius - 140) },
  };
  const farMat = sharedMat.clone();
  farMat.customProgramCacheKey = () => 'aurelia-far-terrain-cutout';
  farMat.onBeforeCompile = (shader) => {
    shader.uniforms.uFarFocus = farCutout.focus;
    shader.uniforms.uFarInnerR = farCutout.innerR;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFarWorldXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarWorldXZ = position.xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec2 uFarFocus;\nuniform float uFarInnerR;\nvarying vec2 vFarWorldXZ;',
      )
      .replace(
        '#include <clipping_planes_fragment>',
        'if (distance(vFarWorldXZ, uFarFocus) < uFarInnerR) discard;\n#include <clipping_planes_fragment>',
      );
  };
  const farMesh = buildFarTerrainMesh({ worldSize, cellStepM: 40, sampleFn, material: farMat });
  group.add(farMesh);

  const live = new Map();
  const halfChunk = chunkSize * 0.5;

  function pickLod(edgeDist) {
    if (edgeDist < LOD_DISTANCES[0]) return 0;
    if (edgeDist < LOD_DISTANCES[1]) return 1;
    if (edgeDist < LOD_DISTANCES[2]) return 2;
    return 3;
  }

  // Retain the previous LOD until the replacement is complete. Cancel stale
  // jobs on direction changes and discard them with evicted chunks.
  const jobs = new Map(), keep = new Set();
  let lastX = Infinity, lastZ = Infinity;
  function drain() {
    const until = performance.now() + 1.75;
    for (const [entry, task] of jobs) {
      while (performance.now() < until) {
        const row = task.rows.next();
        if (!row.done) continue;
        entry.mesh.geometry.dispose();
        entry.mesh.geometry = row.value;
        entry.lod = task.lod;
        entry.mesh.castShadow = task.lod === 0;
        jobs.delete(entry);
        break;
      }
      if (performance.now() >= until) break;
    }
    return live.size;
  }

  function update(focusX, focusZ, driving = false) {
    const distance = Math.hypot(lastX - focusX, lastZ - focusZ);
    const stream = driving && distance < 64;
    if (stream && distance < 2) return drain();
    lastX = focusX;
    lastZ = focusZ;
    if (!stream) jobs.clear();
    farCutout.focus.value.set(focusX, focusZ);
    keep.clear();
    const minCx = Math.max(0, Math.floor((focusX + halfWorld - visibleRadius) / chunkSize));
    const maxCx = Math.min(chunksPerAxis - 1, Math.floor((focusX + halfWorld + visibleRadius) / chunkSize));
    const minCy = Math.max(0, Math.floor((halfWorld - focusZ - visibleRadius) / chunkSize));
    const maxCy = Math.min(chunksPerAxis - 1, Math.floor((halfWorld - focusZ + visibleRadius) / chunkSize));

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const centerX = (cx + 0.5) * chunkSize - halfWorld;
        const centerZ = halfWorld - (cy + 0.5) * chunkSize;
        const edgeDist = Math.max(0, Math.hypot(centerX - focusX, centerZ - focusZ) - halfChunk);
        if (edgeDist > visibleRadius) continue;
        const key = `${cx}_${cy}`;
        keep.add(key);
        const targetLod = pickLod(edgeDist);
        let entry = live.get(key);
        if (!entry) {
          const cells = 100 / TERRAIN_LOD_STRIDES[targetLod];
          const geo = buildTerrainChunkGeometry({ centerX, centerZ, chunkSize, cells, sampleFn });
          const mesh = new THREE.Mesh(geo, sharedMat);
          mesh.name = `Terrain5km_${key}`;
          mesh.position.set(centerX, 0, centerZ);
          mesh.receiveShadow = true;
          mesh.castShadow = targetLod === 0;
          group.add(mesh);
          entry = { key, cx, cy, mesh, lod: targetLod, centerX, centerZ };
          live.set(key, entry);
        } else if (entry.lod === targetLod) {
          jobs.delete(entry);
        } else if (stream) {
          if (jobs.get(entry)?.lod !== targetLod) {
            const cells = 100 / TERRAIN_LOD_STRIDES[targetLod];
            const rows = terrainRows({centerX, centerZ, chunkSize, cells, sampleFn}, true);
            jobs.set(entry, {lod: targetLod, rows});
          }
        } else {
          const cells = 100 / TERRAIN_LOD_STRIDES[targetLod];
          const nextGeo = buildTerrainChunkGeometry({ centerX, centerZ, chunkSize, cells, sampleFn });
          entry.mesh.geometry.dispose();
          entry.mesh.geometry = nextGeo;
          entry.lod = targetLod;
          entry.mesh.castShadow = targetLod === 0;
        }
      }
    }

    for (const [key, entry] of live) {
      if (keep.has(key)) continue;
      group.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      jobs.delete(entry);
      live.delete(key);
    }
    return stream ? drain() : live.size;
  }

  return { group, farMesh, live, update };
}
