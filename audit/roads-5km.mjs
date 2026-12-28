import assert from 'node:assert/strict';
import {
  WORLD_CONFIG,
  ROADS_DATA,
  inLegacyBlock5km,
  map5kmToWorld,
} from '../src/worldData.js';
import { getTerrainHeight5km } from '../src/terrain5km.js';
import {
  init5kmRoadNetwork,
  build5kmRoadNetworkMeshes,
  get5kmRoadStats,
} from '../src/roads5km.js';

const net = init5kmRoadNetwork();
const stats = get5kmRoadStats();

// 1. Data & geometry sanity
assert.ok(net.roads.length >= 18, `Expected full 5km road network, got ${net.roads.length}`);
assert.ok(net.junctions.length >= 25, `Expected full 5km junction set, got ${net.junctions.length}`);
assert.ok(stats.totalLengthKm >= 25, `Expected >=25 km of 5km roads, got ${stats.totalLengthKm} km`);

// 2. Zero dead ends & shared junction degree >= 2
const adj = new Map();
for (const j of net.junctions) adj.set(j.id, new Set());

for (const road of net.roads) {
  if (!road.closed) {
    assert.ok(
      road.startJunction,
      `Road ${road.id} start (${road.samples[0].E}, ${road.samples[0].N}) is a dead end (no junction)!`,
    );
    assert.ok(
      road.endJunction,
      `Road ${road.id} end (${road.samples.at(-1).E}, ${road.samples.at(-1).N}) is a dead end (no junction)!`,
    );
  }
  // Collect all junctions touched along this road and connect consecutive junctions in graph
  const touched = road.samples.filter((s) => s.junctionId).map((s) => s.junctionId);
  assert.ok(touched.length >= 1, `Road ${road.id} is disconnected from all junctions!`);
  for (let i = 1; i < touched.length; i++) {
    adj.get(touched[i - 1]).add(touched[i]);
    adj.get(touched[i]).add(touched[i - 1]);
  }
  if (road.closed && touched.length > 1) {
    adj.get(touched[0]).add(touched.at(-1));
    adj.get(touched.at(-1)).add(touched[0]);
  }
}

for (const j of net.junctions) {
  // Every junction must be shared by at least 2 roads (or 2 edges in the graph)
  assert.ok(
    j.incidentRoads.length >= 2,
    `Junction ${j.id} has degree ${j.incidentRoads.length} (<2): dead end!`,
  );
}

// 3. Single connected road graph covering all 30 junctions & all 12 districts
const visited = new Set();
const queue = [net.junctions[0].id];
visited.add(queue[0]);
while (queue.length) {
  const cur = queue.shift();
  for (const nxt of adj.get(cur)) {
    if (!visited.has(nxt)) {
      visited.add(nxt);
      queue.push(nxt);
    }
  }
}
assert.equal(
  visited.size,
  net.junctions.length,
  `5km road graph is disconnected (${visited.size}/${net.junctions.length} junctions reached)`,
);

// Every one of the 12 districts must lie within 420 m of a paved/gravel 5 km road
for (const d of WORLD_CONFIG.districts) {
  const [dE, dN] = [d.anchorKm[0] * 1000, d.anchorKm[1] * 1000];
  let best = Infinity;
  for (const r of net.roads) {
    for (const s of r.samples) {
      const dist = Math.hypot(s.E - dE, s.N - dN);
      if (dist < best) best = dist;
    }
  }
  assert.ok(
    best <= 420,
    `District ${d.name} (${dE}, ${dN}) is ${best.toFixed(0)}m from nearest 5km road (must be <=420m)`,
  );
}

// 4. Realistic slopes: <= 10% highway/arterial/collector, <= 14% local/industrial/switchback
const maxHwy = ROADS_DATA.planned5km.maxHighwayGradePct;
const maxLoc = ROADS_DATA.planned5km.maxLocalGradePct;
for (const road of net.roads) {
  const pct = road.maxObservedGrade * 100;
  const cap =
    road.class === 'highway' || road.class === 'arterial' || road.class === 'collector'
      ? maxHwy
      : maxLoc;
  assert.ok(
    pct <= cap + 0.05,
    `Road ${road.id} (${road.class}) max grade ${pct.toFixed(2)}% exceeds ${cap}% cap`,
  );
}

// 5. Junction elevation agreement, zero SE legacy intrusion, and clean terrain bed contact
let maxLandGap = 0;
let minLandClear = Infinity;
for (const road of net.roads) {
  for (const s of road.samples) {
    assert.ok(Number.isFinite(s.E) && Number.isFinite(s.N) && Number.isFinite(s.y), `NaN on ${road.id}`);
    assert.equal(
      inLegacyBlock5km(s.E, s.N),
      false,
      `5km road ${road.id} intrudes into SE legacy block at (${s.E.toFixed(0)}, ${s.N.toFixed(0)})`,
    );
    if (s.junctionId) {
      const j = net.junctions.find((x) => x.id === s.junctionId);
      assert.ok(Math.abs(s.y - j.y) < 0.05, `Junction elevation step at ${j.id} on ${road.id}`);
    }
    if (!s.bridge) {
      const w = map5kmToWorld(s.E, s.N);
      const groundY = getTerrainHeight5km(w.x, w.z);
      const clearance = s.y - groundY;
      if (clearance > maxLandGap) maxLandGap = clearance;
      if (clearance < minLandClear) minLandClear = clearance;
      assert.ok(
        clearance >= 0.1 && clearance <= 0.65,
        `Road ${road.id} at (${s.E.toFixed(0)},${s.N.toFixed(0)}) terrain clearance=${clearance.toFixed(2)}m (floating/buried)`,
      );
    }
  }
}

// 6. Batched 5 km road mesh build stays ultra-low draw count (<= 6 draws), compact tris, and faces +Y
const roadGroup = build5kmRoadNetworkMeshes();
let totalTris = 0;
for (const child of roadGroup.children) {
  const idx = child.geometry.index;
  const pos = child.geometry.attributes.position;
  totalTris += idx.count / 3;
  // Verify deck triangles on asphalt/paving/gravel/junctions face upward (+Y), never backface-culled
  if (child.name !== 'Roads5km_Bridges') {
    let upCount = 0;
    let totalChecked = 0;
    for (let t = 0; t < idx.count; t += 30) {
      const a = idx.getX(t);
      const b = idx.getX(t + 1);
      const c = idx.getX(t + 2);
      const abx = pos.getX(b) - pos.getX(a);
      const aby = pos.getY(b) - pos.getY(a);
      const abz = pos.getZ(b) - pos.getZ(a);
      const acx = pos.getX(c) - pos.getX(a);
      const acy = pos.getY(c) - pos.getY(a);
      const acz = pos.getZ(c) - pos.getZ(a);
      const ny = abz * acx - abx * acz;
      if (ny > 0) upCount++;
      totalChecked++;
    }
    assert.ok(
      upCount / totalChecked > 0.95,
      `Road mesh ${child.name} has inverted winding (only ${upCount}/${totalChecked} tris face +Y)!`,
    );
  }
}
assert.ok(roadGroup.children.length <= 6, `Expected <=6 batched road draws, got ${roadGroup.children.length}`);
assert.ok(totalTris > 15000 && totalTris < 200000, `Unexpected road mesh triangles: ${totalTris}`);

console.log(
  `5km roads (T2) passed: ${stats.roadCount} roads (${stats.totalLengthKm} km), ${stats.junctionCount} junctions (1 component, 0 dead ends), peak grades hwy=${stats.maxHighwayGradePct}% / local=${stats.maxLocalGradePct}%, terrain bed clearance [${minLandClear.toFixed(2)}..${maxLandGap.toFixed(2)}] m, ${roadGroup.children.length} draws (${Math.round(totalTris)} tris).`,
);
