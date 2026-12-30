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

export const ALL_DISTRICTS = [D01, D02, D03, D04, D05, D06, D07, D08, D09, D10, D11, D12];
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
  // Mirror the rendered capstones, timber arms and raised pavilion. Piers
  // use northings for both ends and have no generic 'N' or 'length'.
  function deck(E, N, w, d, y) {
    const p = map5kmToWorld(E,N);
    collision.addStaticBox(p.x-w/2,-6,p.z-d/2,p.x+w/2,y,p.z+d/2,'deck',true);
  }
  for (const p of D01.piers) {
    const stone=p.material==='stone';
    const y=stone?D01.quayDeckY:D01.pierDeckY;
    deck(p.E,(p.startN+p.endN)/2,p.width+(stone?.5:0),p.startN-p.endN,y+(stone?.3:0));
    for(const f of p.fingers) deck(p.E+f.side*(p.width+f.len)/2,f.N,f.len,f.width,y-.025);
    if (p.pavilion) {
      deck(p.E,p.endN+14,13,13,y+.7);
      const pos=map5kmToWorld(p.E,p.endN+14);
      for(const dx of [-5.2,5.2]) for(const dz of [-5.2,5.2])
        collision.addStaticCylinder(pos.x+dx,y+.6,pos.z+dz,.5,5.6,'column');
    }
  }
  for(const t of D01.landmarks) footprints.push({E:t.E,N:t.N,w:t.width,d:t.depth,h:t.height});
  for(let E=2005;E<=2625;E+=26) {
    for(const N of [933,999]){
      const p=map5kmToWorld(E,N);
      collision.addStaticCylinder(p.x,D01.quayDeckY,p.z,.18,5,'lamp');
      if(N===933)collision.addStaticCylinder(p.x+6,D01.quayDeckY,p.z+3.2,.35,.85,'bollard');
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
