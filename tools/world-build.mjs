// Validates world/*.json schemas, checks 5 km ferry-route clearance against the
// legacy staging block (4-5 km E, 0-1 km N), and compiles the legacy 1 km static
// placements into 16 250 m chunk files under world/chunks/legacy/cx_cy.json.
//
// Usage:
//   node tools/world-build.mjs          (validate + compile chunk JSONs)
//   node tools/world-build.mjs --check  (validate + verify compiled chunks match)

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  WORLD_CONFIG,
  ROADS_DATA,
  RIVERS_DATA,
  TRAM_DATA,
  FERRIES_DATA,
  BRIDGES_DATA,
  ZONES_DATA,
  TERRAIN_DATA,
  WORLD_5KM,
  CHUNK_SIZE,
  CHUNKS_PER_AXIS,
  LEGACY_BOUNDS,
  legacyToMap5km,
  map5kmToChunk,
  chunkBounds5km,
  checkFerryClearance,
} from '../src/worldData.js';
import { generatePlanned1kmWorld } from '../src/worldDesigner.js';

const checkOnly = process.argv.includes('--check');
const chunksDir = path.join('world', 'chunks', 'legacy');

function validateSchemas() {
  assert.equal(WORLD_CONFIG.worldSize, 5000, 'worldSize must be 5000');
  assert.equal(WORLD_CONFIG.halfWorld, 2500, 'halfWorld must be 2500');
  assert.equal(WORLD_CONFIG.chunkSize, 250, 'chunkSize must be 250');
  assert.equal(WORLD_CONFIG.chunksPerAxis, 20, 'chunksPerAxis must be 20');
  assert.deepEqual(LEGACY_BOUNDS, { minE: 4000, maxE: 5000, minN: 0, maxN: 1000 });
  assert.equal(WORLD_CONFIG.budgets.maxDraws, 450);
  assert.equal(WORLD_CONFIG.budgets.maxTriangles, 2_200_000);
  assert.equal(WORLD_CONFIG.districts.length, 12, 'Must define all 12 districts');
  assert.equal(ZONES_DATA.districts5km.length, 12, 'zones.json must define all 12 districts');

  for (const d of WORLD_CONFIG.districts) {
    const [eKm, nKm] = d.anchorKm;
    assert.ok(eKm >= 0 && eKm <= 5 && nKm >= 0 && nKm <= 5, `District ${d.id} anchor out of 5km bounds`);
    assert.ok(d.landmark && d.palette?.length >= 3 && d.flora?.length >= 1 && d.ambience, `District ${d.id} missing identity fields`);
  }

  assert.equal(ROADS_DATA.legacy.roads.length, 9, 'Legacy road count');
  assert.ok(RIVERS_DATA.legacy.river.controls.length >= 10, 'Legacy river controls');
  assert.equal(RIVERS_DATA.legacy.saltPans.length, 7, 'Legacy salt pans');
  assert.equal(TRAM_DATA.legacy.mapPts.length, 2, 'Legacy tram endpoints');
  assert.equal(FERRIES_DATA.legacy.landings.length, 2, 'Legacy ferry landings');
  assert.equal(BRIDGES_DATA.legacy.extraDecks.length, 1, 'Legacy causeway deck');
  assert.equal(TERRAIN_DATA.legacy.size, 1000);
  assert.equal(TERRAIN_DATA.planned5km.size, 5000);

  // Verify all 5 km ferry routes stay cleanly clear of the legacy 1 km staging block (4-5 km E, 0-1 km N)
  const clearance = checkFerryClearance(FERRIES_DATA.planned5km.routes, LEGACY_BOUNDS);
  const required = FERRIES_DATA.planned5km.minLegacyClearanceM;
  assert.ok(
    clearance.minClearanceM >= required,
    `Ferry route enters/approaches legacy staging block (${clearance.minClearanceM}m < ${required}m)`,
  );
  return clearance;
}

function compileLegacyChunks() {
  const design = generatePlanned1kmWorld();
  const chunks = new Map();
  for (let cx = 16; cx <= 19; cx++) {
    for (let cy = 0; cy <= 3; cy++) {
      const key = `${cx}_${cy}`;
      chunks.set(key, {
        cx,
        cy,
        key,
        layer: 'legacy-1km',
        bounds5km: chunkBounds5km(cx, cy),
        placements: [],
      });
    }
  }

  let totalPlacements = 0;
  const uniqueAssets = new Set();
  for (const [file, list] of design.instancesByFile) {
    const diskPath = file.replace(/^\.\//, '');
    assert.ok(fs.existsSync(diskPath), `Missing asset referenced in world placements: ${diskPath}`);
    const assetId = path.basename(file, '.glb').split('_')[0];
    uniqueAssets.add(file);
    for (const p of list) {
      const { E, N } = legacyToMap5km(p.mx, p.my);
      assert.ok(E >= 0 && E <= WORLD_5KM && N >= 0 && N <= WORLD_5KM, `Placement out of 5km bounds: ${E},${N}`);
      const { cx, cy, key } = map5kmToChunk(E, N);
      const chunk = chunks.get(key);
      assert.ok(chunk, `Legacy placement (${p.mx}, ${p.my}) -> chunk ${key} outside legacy 16-chunk grid`);
      const b = chunk.bounds5km;
      assert.ok(
        E >= b.minE - 1e-6 && E <= b.maxE + 1e-6 && N >= b.minN - 1e-6 && N <= b.maxN + 1e-6,
        `Placement (${E}, ${N}) outside chunk ${key} bounds`,
      );
      chunk.placements.push({
        assetId,
        file,
        mx: +p.mx.toFixed(3),
        my: +p.my.toFixed(3),
        E: +E.toFixed(3),
        N: +N.toFixed(3),
        y: +p.y.toFixed(3),
        rotY: +p.rotY.toFixed(4),
        scale: +p.scale.toFixed(4),
        district: p.district,
      });
      totalPlacements++;
    }
  }

  const indexEntries = [];
  if (!checkOnly) fs.mkdirSync(chunksDir, { recursive: true });

  for (const chunk of chunks.values()) {
    // Deterministic ordering by assetId then E, N
    chunk.placements.sort((a, b) => a.assetId.localeCompare(b.assetId) || a.E - b.E || a.N - b.N);
    const payload = {
      cx: chunk.cx,
      cy: chunk.cy,
      key: chunk.key,
      layer: chunk.layer,
      bounds5km: chunk.bounds5km,
      count: chunk.placements.length,
      placements: chunk.placements,
    };
    const filePath = path.join(chunksDir, `${chunk.key}.json`);
    const serialized = JSON.stringify(payload, null, 2) + '\n';
    if (checkOnly) {
      assert.ok(fs.existsSync(filePath), `Missing compiled chunk file: ${filePath}`);
      const existing = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      assert.equal(existing.count, payload.count, `Chunk ${chunk.key} count mismatch; run npm run world:build`);
      assert.equal(existing.key, payload.key);
    } else {
      fs.writeFileSync(filePath, serialized);
    }
    indexEntries.push({
      key: chunk.key,
      cx: chunk.cx,
      cy: chunk.cy,
      file: `world/chunks/legacy/${chunk.key}.json`,
      bounds5km: chunk.bounds5km,
      count: chunk.placements.length,
    });
  }

  const indexPayload = {
    version: 1,
    layer: 'legacy-1km',
    chunkSize: CHUNK_SIZE,
    chunksPerAxis: CHUNKS_PER_AXIS,
    legacyBounds5km: LEGACY_BOUNDS,
    totalChunks: indexEntries.length,
    totalPlacements,
    uniqueAssets: uniqueAssets.size,
    chunks: indexEntries,
  };
  const indexPath = path.join(chunksDir, 'index.json');
  if (checkOnly) {
    assert.ok(fs.existsSync(indexPath), `Missing chunk index: ${indexPath}`);
    const existingIdx = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    assert.equal(existingIdx.totalPlacements, totalPlacements, 'Chunk index totalPlacements mismatch');
    assert.equal(existingIdx.totalChunks, 16, 'Legacy block must compile to exactly 16 chunks');
  } else {
    fs.writeFileSync(indexPath, JSON.stringify(indexPayload, null, 2) + '\n');
  }

  return indexPayload;
}

const clearance = validateSchemas();
const compiled = compileLegacyChunks();
const maxChunk = compiled.chunks.reduce((a, b) => (b.count > a.count ? b : a), compiled.chunks[0]);

console.log(
  `World build ${checkOnly ? 'check' : 'compile'} passed: ${compiled.totalPlacements} legacy placements across ${compiled.totalChunks} chunks (${compiled.uniqueAssets} unique GLBs, peak chunk ${maxChunk.key}=${maxChunk.count}).`,
);
console.log(
  `Ferry clearance vs legacy block [4-5 km E, 0-1 km N]: min ${clearance.minClearanceM} m (${clearance.details.map((d) => `${d.id}: ${d.minClearanceM}m`).join(', ')}).`,
);
