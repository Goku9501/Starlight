import assert from 'node:assert/strict';
import {
  FERRIES_DATA,
  LEGACY_BOUNDS,
  inLegacyBlock5km,
  checkFerryClearance,
  worldToMap5km,
} from '../src/worldData.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import {
  compile5kmWaterways,
  compile5kmTramLine,
  build5kmConnections,
} from '../src/connections5km.js';

// Ensure 5 km roads & roadbed grading are compiled first
init5kmRoadNetwork();

// 1. Waterways verification (monotonic river flow + Oasis canal + Salt pans + Plaza pool)
const water = compile5kmWaterways();
assert.equal(water.rivers.length, 1);
const river = water.rivers[0];
assert.ok(river.pts.length >= 200, 'Mountain river must be finely sampled');
for (let i = 1; i < river.pts.length; i++) {
  assert.ok(
    river.pts[i].y <= river.pts[i - 1].y + 1e-4,
    `River flows uphill at sample ${i}: ${river.pts[i - 1].y} -> ${river.pts[i].y}`,
  );
}
assert.equal(water.canals.length, 1);
assert.ok(water.saltPans.length >= 9, 'Expected 9 geometric salt pans');

// 2. Elevated Teal Tram Line verification (clearance >= 6.5 m, grade <= 7%, 4 stations)
const tram = compile5kmTramLine();
assert.ok(tram.totalLengthM >= 2500, `Expected >=2.5 km tram corridor, got ${tram.totalLengthM.toFixed(0)} m`);
assert.ok(
  tram.maxObservedGrade * 100 <= 7.0,
  `Tram max grade ${(tram.maxObservedGrade * 100).toFixed(2)}% exceeds 7.0%`,
);
assert.equal(tram.stations.length, 4);
for (const s of tram.samples) {
  assert.ok(
    s.y - s.groundY >= 6.5,
    `Tram viaduct dips too close to terrain (${(s.y - s.groundY).toFixed(2)} m) at (${s.E.toFixed(0)}, ${s.N.toFixed(0)})`,
  );
  assert.equal(inLegacyBlock5km(s.E, s.N), false, 'Tram line must not enter SE legacy block');
}

// 3. Build complete Stage T3 mesh hierarchy & check upward water winding + draw budget
const conn = build5kmConnections();
const stats = conn.stats();
assert.equal(stats.bridgeCount, 7, 'All 7 named 5km bridges must build');
assert.equal(stats.ferryRoutes, 3, 'All 3 5km ferry routes must spawn animated boats');

let drawCount = 0;
let totalTris = 0;
conn.group.traverse((obj) => {
  if (!obj.isMesh) return;
  drawCount++;
  const idx = obj.geometry.index;
  const pos = obj.geometry.attributes.position;
  totalTris += idx.count / 3;
  // Verify upward +Y winding on water surfaces so neither river, canal nor salt pans are backface-culled
  if (obj.name === 'Water5km_RiverAndCanal' || obj.name === 'Water5km_SaltPans') {
    let upCount = 0;
    let checked = 0;
    for (let t = 0; t < idx.count; t += 15) {
      const a = idx.getX(t);
      const b = idx.getX(t + 1);
      const c = idx.getX(t + 2);
      const abx = pos.getX(b) - pos.getX(a);
      const abz = pos.getZ(b) - pos.getZ(a);
      const acx = pos.getX(c) - pos.getX(a);
      const acz = pos.getZ(c) - pos.getZ(a);
      if (abz * acx - abx * acz > 0) upCount++;
      checked++;
    }
    assert.ok(
      upCount / checked > 0.95,
      `Water mesh ${obj.name} has inverted winding (${upCount}/${checked} face +Y)!`,
    );
  }
});
assert.ok(drawCount <= 14, `Stage T3 connections exceeded 14 draws (got ${drawCount})`);
assert.ok(totalTris < 60000, `Stage T3 connections exceeded 60k tris (got ${totalTris})`);

// 4. Verify live animation updates move trams & ferries cleanly without NaNs or SE legacy intrusion
conn.update(0);
const tram0Start = conn.tram.trains[0].mesh.position.clone();
const boat0Start = conn.ferries.boats[0].mesh.position.clone();
conn.update(18);
assert.ok(
  conn.tram.trains[0].mesh.position.distanceTo(tram0Start) > 50,
  'Animated Teal Tram train did not advance',
);
assert.ok(
  conn.ferries.boats[0].mesh.position.distanceTo(boat0Start) > 40,
  'Animated 5 km ferry boat did not advance',
);
for (const b of conn.ferries.boats) {
  const m = worldToMap5km(b.mesh.position.x, b.mesh.position.z);
  assert.equal(inLegacyBlock5km(m.E, m.N), false, `Ferry ${b.id} entered SE legacy block!`);
}
const clearance = checkFerryClearance(FERRIES_DATA.planned5km.routes, LEGACY_BOUNDS);
assert.ok(clearance.minClearanceM >= 250, `Ferry clearance ${clearance.minClearanceM}m < 250m`);

console.log(
  `5km connections (T3) passed: river + Oasis canal + ${stats.saltPanCount} salt pans, ${stats.tramLengthKm} km Teal Tram (max grade ${stats.tramMaxGradePct}%, ${stats.tramStations} stations), ${stats.bridgeCount} landmark bridges, ${stats.ferryRoutes} live ferries (${clearance.minClearanceM} m legacy clearance), ${drawCount} draws (${Math.round(totalTris)} tris).`,
);
