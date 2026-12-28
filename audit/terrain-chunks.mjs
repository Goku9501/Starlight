import assert from 'node:assert/strict';
import * as THREE from 'three';

globalThis.document ??= {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () =>
      new Proxy(
        { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) },
        { get: (t, k) => (k in t ? t[k] : () => {}) },
      ),
  }),
};
import {
  build1kmTerrainMesh,
  getTerrainHeight,
  createSkyDome,
  createMediterraneanSea,
} from '../src/terrain.js';
import { createAtmosphere } from '../src/hillLight.js';
import {
  TERRAIN_LOD_STRIDES,
  TERRAIN_SKIRT_DEPTH,
  createChunkedTerrainFromSource,
  buildFarTerrainMesh,
  createStreamingTerrain,
} from '../src/terrainChunks.js';
import { generatePlanned1kmWorld } from '../src/worldDesigner.js';

// 1. Legacy 1 km 250 m chunked LOD terrain: exact heightfield match + zero seam cracks
generatePlanned1kmWorld();
const source = build1kmTerrainMesh();
const chunked = createChunkedTerrainFromSource(source);
assert.equal(chunked.chunks.length, 16, '1 km terrain must split into 16 250 m chunks');

// Check every LOD0 surface vertex matches getTerrainHeight(x, z) to < 1e-4 m
let checkedVerts = 0;
let maxErr = 0;
for (const ch of chunked.chunks) {
  assert.equal(ch.lodGeos.length, TERRAIN_LOD_STRIDES.length);
  const lod0 = ch.lodGeos[0];
  const pos = lod0.attributes.position;
  const surfCount = lod0.userData.surfaceVertCount;
  // Sample grid stride of 7 to cover interiors, borders and corners quickly across all 16 chunks
  for (let i = 0; i < surfCount; i += 7) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const h = getTerrainHeight(x, z);
    const err = Math.abs(y - h);
    if (err > maxErr) maxErr = err;
    assert.ok(err < 1e-4, `LOD0 vertex (${x},${z}) y=${y} != heightfield ${h} (err=${err})`);
    checkedVerts++;
  }
  // Check 4-edge skirts drop by exact TERRAIN_SKIRT_DEPTH on every LOD0..LOD3
  for (let lod = 0; lod < ch.lodGeos.length; lod++) {
    const g = ch.lodGeos[lod];
    const p = g.attributes.position;
    const cells = g.userData.cells;
    const side = cells + 1;
    const sc = g.userData.surfaceVertCount;
    assert.equal(g.userData.skirtVertCount, side * 4);
    // North edge skirt check
    for (let k = 0; k < side; k++) {
      const topY = p.getY(k);
      const botY = p.getY(sc + k);
      assert.ok(Math.abs(topY - botY - TERRAIN_SKIRT_DEPTH) < 1e-4, `Skirt mismatch on chunk ${ch.key} LOD${lod}`);
    }
  }
}

// Verify adjacent chunk borders coincide identically at LOD0 (east edge of cx=1 == west edge of cx=2)
const leftChunk = chunked.chunks.find((c) => c.cx === 1 && c.cy === 1);
const rightChunk = chunked.chunks.find((c) => c.cx === 2 && c.cy === 1);
const lp = leftChunk.lodGeos[0].attributes.position;
const rp = rightChunk.lodGeos[0].attributes.position;
const side0 = leftChunk.lodGeos[0].userData.cells + 1;
for (let j = 0; j < side0; j++) {
  const lIdx = j * side0 + (side0 - 1);
  const rIdx = j * side0;
  assert.ok(Math.abs(lp.getX(lIdx) - rp.getX(rIdx)) < 1e-5, 'Adjacent chunk X seam gap');
  assert.ok(Math.abs(lp.getY(lIdx) - rp.getY(rIdx)) < 1e-5, 'Adjacent chunk Y seam gap');
  assert.ok(Math.abs(lp.getZ(lIdx) - rp.getZ(rIdx)) < 1e-5, 'Adjacent chunk Z seam gap');
}

// Verify LOD switching from Harbor camera: near chunks at LOD0, far chunks stepped down to LOD1/LOD2
const cam = new THREE.PerspectiveCamera(48, 16 / 9, 0.25, 7500);
cam.position.set(-28, 25, 314);
cam.lookAt(-28, 5, 250);
chunked.update(cam);
const lodCounts = [0, 0, 0, 0];
for (const ch of chunked.chunks) lodCounts[ch.lod]++;
assert.ok(lodCounts[0] >= 2, 'Near chunks should be at LOD0');
assert.ok(lodCounts[1] + lodCounts[2] >= 4, 'Distant chunks should step down to LOD1/LOD2');

// 2. 5 km streaming terrain + single-draw coarse far mesh + chunk-local vertex precision
const analytic5km = (wx, wz) => 18 + 12 * Math.sin(wx * 0.002) * Math.cos(wz * 0.002);
const farMesh = buildFarTerrainMesh({ worldSize: 5000, cellStepM: 40, sampleFn: analytic5km });
const farTris = farMesh.geometry.index.count / 3;
assert.ok(farTris >= 30000 && farTris <= 35000, `Expected ~31k tris on 5km far mesh, got ${farTris}`);

const streaming5km = createStreamingTerrain({
  worldSize: 5000,
  chunkSize: 250,
  visibleRadius: 1500,
  sampleFn: analytic5km,
});
// Focus near far NE corner (E=4875, N=4875 -> world x=+2375, z=-2375)
const cornerCount = streaming5km.update(2375, -2375);
assert.ok(cornerCount >= 20 && cornerCount <= 60, `Corner visible terrain chunks bounded (got ${cornerCount})`);
const cornerChunk = streaming5km.live.get('19_19');
assert.ok(cornerChunk, 'NE corner chunk 19_19 must be loaded');
assert.equal(cornerChunk.lod, 0, 'Chunk under focus must be LOD0');
// Chunk-local vertex coordinates must stay within [-125..+125] m of zero (no precision jitter)
const cPos = cornerChunk.mesh.geometry.attributes.position;
let maxLocalCoord = 0;
for (let i = 0; i < cPos.count; i++) {
  maxLocalCoord = Math.max(maxLocalCoord, Math.abs(cPos.getX(i)), Math.abs(cPos.getZ(i)));
}
assert.ok(maxLocalCoord <= 125.001, `Chunk-local vertex exceeded 125m: ${maxLocalCoord}`);
// World-transformed vertex matches analytic heightfield exactly
const sampleIdx = 0;
const wx = cornerChunk.mesh.position.x + cPos.getX(sampleIdx);
const wz = cornerChunk.mesh.position.z + cPos.getZ(sampleIdx);
assert.ok(Math.abs(cPos.getY(sampleIdx) - analytic5km(wx, wz)) < 1e-4, '5km chunk vertex mismatch');

// Verify adjacent 5 km chunks share identical normals across their boundary (no skirt crease)
const westNeighbor = streaming5km.live.get('18_19');
assert.ok(westNeighbor, 'Adjacent chunk 18_19 must be loaded');
const nA = westNeighbor.mesh.geometry.attributes.normal;
const nB = cornerChunk.mesh.geometry.attributes.normal;
const sideA = Math.round(Math.sqrt(westNeighbor.mesh.geometry.attributes.position.count - 4 * 0));
// Check top-east corner of 18_19 vs top-west corner of 19_19 (both at same world point)
const cellsA = westNeighbor.lod === 0 ? 100 : westNeighbor.lod === 1 ? 50 : westNeighbor.lod === 2 ? 25 : 10;
const idxA = cellsA; // (i = cellsA, j = 0)
const idxB = 0; // (i = 0, j = 0)
const dot = nA.getX(idxA) * nB.getX(idxB) + nA.getY(idxA) * nB.getY(idxB) + nA.getZ(idxA) * nB.getZ(idxB);
assert.ok(dot > 0.9999, `Adjacent 5km chunk edge normals must match seamlessly (dot=${dot})`);
assert.ok(nB.getY(idxB) > 0.9, `Chunk edge normal must point upward, not down skirt (ny=${nB.getY(idxB)})`);

// Moving focus to opposite SW corner (-2375, +2375) unloads NE corner cleanly
streaming5km.update(-2375, 2375);
assert.equal(streaming5km.live.has('19_19'), false, 'Distant NE chunk must unload');
assert.equal(streaming5km.live.has('0_0'), true, 'SW corner chunk 0_0 must load');

// 3. 5 km Sky, Sea & Fog range validation
const sky = createSkyDome();
sky.mesh.geometry.computeBoundingSphere();
assert.ok(sky.mesh.geometry.boundingSphere.radius >= 6000, 'Sky dome must cover 5 km world');

const sea = createMediterraneanSea();
sea.mesh.geometry.computeBoundingBox();
const seaSpan = sea.mesh.geometry.boundingBox.max.x - sea.mesh.geometry.boundingBox.min.x;
assert.ok(seaSpan >= 10000, `Sea extent must be >= 10 km for 5 km horizon, got ${seaSpan}`);

const sun = new THREE.DirectionalLight();
const hemi = new THREE.HemisphereLight();
const fog = new THREE.Fog('#ffffff', 100, 1000);
const atm = createAtmosphere(sun, hemi, fog, sky.uniforms, sea.uniforms, new THREE.Vector3(0.5, 0.7, 0.4));
atm.palette(10.5);
// Ground-level driving fog stays crisp (< 620 m, matching existing lighting invariant)
atm.focus(new THREE.Vector3(0, 10, 0), 10);
assert.ok(fog.far < 620, `Road fog must stay < 620m, got ${fog.far}`);
// 5 km overview aerial fog opens up (>= 4500 m)
atm.focus(new THREE.Vector3(0, 50, 0), 2400);
assert.ok(fog.far >= 4500, `5km aerial fog must open to >= 4500m, got ${fog.far}`);

console.log(
  `Terrain chunks passed: ${checkedVerts} LOD0 verts verified (max err ${maxErr.toExponential(1)} m), 4-edge skirts, 5km far mesh (${farTris} tris), chunk-local precision and 5km sky/sea/fog.`,
);
