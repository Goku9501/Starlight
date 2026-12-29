// Registers exact individual building, tower, house, warehouse, dome, workshop & pier colliders
// from all 12 district JSON definitions into the unified 5 km collision world (Audit #6 fix).

import D01 from '../world/districts/D01_harbor.json' with { type: 'json' };
import D02 from '../world/districts/D02_old_town.json' with { type: 'json' };
import D03 from '../world/districts/D03_oasis_market.json' with { type: 'json' };
import D04 from '../world/districts/D04_downtown.json' with { type: 'json' };
import D05 from '../world/districts/D05_canyon_gorge.json' with { type: 'json' };
import D06 from '../world/districts/D06_quarry.json' with { type: 'json' };
import D07 from '../world/districts/D07_lighthouse_islands.json' with { type: 'json' };
import D08 from '../world/districts/D08_wind_mesa.json' with { type: 'json' };
import D09 from '../world/districts/D09_salt_flats.json' with { type: 'json' };
import D10 from '../world/districts/D10_olive_valleys.json' with { type: 'json' };
import D11 from '../world/districts/D11_solar_basin.json' with { type: 'json' };
import D12 from '../world/districts/D12_observatory_peak.json' with { type: 'json' };
import { map5kmToWorld } from './worldData.js';

const ALL_DISTRICTS = [D01, D02, D03, D04, D05, D06, D07, D08, D09, D10, D11, D12];
const STRUCT_KEYS = [
  'warehouses',
  'houses',
  'riads',
  'stalls',
  'towers',
  'workshops',
  'buildings',
  'cottages',
  'villas',
  'hangars',
  'domes',
  'tanks',
  'silos',
  'facilities',
  'batteries',
];

export function registerAll12DistrictColliders(collision) {
  const footprints = [];

  // Register walkable Harbor Quay & Piers so player can walk onto docks & board boats cleanly!
  if (D01.seawall) {
    const sw = D01.seawall;
    const p1 = map5kmToWorld(sw.minE, sw.maxN ?? sw.northN);
    const p2 = map5kmToWorld(sw.maxE, sw.minN ?? sw.southN);
    collision.addStaticBox(
      Math.min(p1.x, p2.x),
      -2,
      Math.min(p1.z, p2.z),
      Math.max(p1.x, p2.x),
      sw.deckY ?? 2.6,
      Math.max(p1.z, p2.z),
      'deck',
      true,
    );
  }
  if (Array.isArray(D01.piers)) {
    for (const pier of D01.piers) {
      const len = pier.length || 60;
      const w = pier.width || 10;
      const E = pier.E ?? pier.baseE;
      const N = (pier.N ?? pier.baseN) - len * 0.5;
      if (Number.isFinite(E) && Number.isFinite(N)) {
        const wp = map5kmToWorld(E, N);
        collision.addStaticBox(wp.x - w * 0.5, -2, wp.z - len * 0.5, wp.x + w * 0.5, D01.pierDeckY ?? 2.15, wp.z + len * 0.5, 'deck', true);
      }
    }
  }

  for (const data of ALL_DISTRICTS) {
    for (const key of STRUCT_KEYS) {
      const arr = data[key];
      if (!Array.isArray(arr)) continue;
      for (const item of arr) {
        if (!Number.isFinite(item.E) || !Number.isFinite(item.N)) continue;
        // Skip downtown south gate arcade center passage so vehicles drive straight through the arch!
        if (item.id === 'dt_inner_s') {
          footprints.push({ E: item.E - 17, N: item.N, w: 12, d: item.d || 32, h: item.h || 76, rot: item.yaw || 0 });
          footprints.push({ E: item.E + 17, N: item.N, w: 12, d: item.d || 32, h: item.h || 76, rot: item.yaw || 0 });
          continue;
        }
        const radius = item.radius || (key === 'domes' || key === 'tanks' || key === 'silos' ? (item.r || 6) : 0);
        footprints.push({
          E: item.E,
          N: item.N,
          w: item.w || item.width || 10,
          d: item.d || item.depth || item.length || 10,
          h: item.h || item.height || 12,
          rot: item.yaw || item.rot || 0,
          radius: radius || undefined,
          kind: 'building',
        });
      }
    }
    if (data.landmark && Number.isFinite(data.landmark.E) && Number.isFinite(data.landmark.N)) {
      footprints.push({
        E: data.landmark.E,
        N: data.landmark.N,
        radius: data.landmark.radius || 7,
        h: data.landmark.height || data.landmark.spireHeight || 28,
        kind: 'building',
      });
    }
  }

  collision.registerDistrictFootprints(footprints);
  return footprints.length;
}
