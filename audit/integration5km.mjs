import { registerAll12DistrictColliders } from '../src/districtColliders5km.js';
import { D01_HARBOR } from '../src/harbor5km.js';
import assert from 'node:assert/strict';
import { create5kmCollisionWorld } from '../src/collision5km.js';
import { init5kmRoadNetwork } from '../src/roads5km.js';
import { build5kmTraffic } from '../src/traffic5km.js';
import { create5kmMissionAndSaveSystem, MISSIONS_5KM } from '../src/missions5km.js';
import { map5kmToWorld } from '../src/worldData.js';
import { Scene, Fog, Vector3 } from 'three';
import { build5kmEnvironment } from '../src/environment5km.js';
import { createStreamingTerrain } from '../src/terrainChunks.js';

init5kmRoadNetwork();
const port = create5kmCollisionWorld();
registerAll12DistrictColliders(port);
for (const p of D01_HARBOR.piers) {
  const w = map5kmToWorld(p.E, (p.startN + p.endN) * 0.5);
  assert.equal(port.ground(w.x, w.z), p.material === 'stone' ? 2.9 : 2.15);
  assert.equal(port.waterDepth(w.x, w.z), 0);
  for (const f of p.fingers) {
    const a = map5kmToWorld(p.E + (f.side * (p.width + f.len)) / 2, f.N);
    assert.ok(Math.abs(port.ground(a.x, a.z) - 2.125) < 0.001);
  }
}
const col = create5kmCollisionWorld();
col.addStaticBox(-0.2, 0, 2.8, 0.2, 3, 3.2, 'wall');
assert.equal(col.resolveHull(0, 0, 0, 0, 1, 3).kind, 'wall');
assert.equal(col.resolveHull(0, 0, 0, Math.PI / 2, 1, 3).hit, false);
assert.equal(col.resolveHull(0, 6, 0, 0, 1, 3).hit, false);
col.addStaticCylinder(12, 0, 2, 0.4, 5, 'tree');
const corner = col.resolveHull(10, 0, 0, Math.PI / 4, 0.8, 2.6);
assert.equal(corner.kind, 'tree');
assert.ok(Math.abs(Math.hypot(corner.nx, corner.nz) - 1) < 1e-5);

const traffic = build5kmTraffic();
const lead = traffic.getTrafficVehicles()[0];
const start = { ...lead };
const ahead = {
  x: lead.x + Math.cos(lead.yaw) * (lead.halfL + 2),
  z: lead.z - Math.sin(lead.yaw) * (lead.halfL + 2),
  y: lead.y,
};
traffic.update(1 / 60, [ahead]);
assert.ok(lead.speed < start.speed, 'braking for a visible road user');
const oneFrame = { ...lead };
traffic.update(6, []);
assert.ok(Math.hypot(lead.x - oneFrame.x, lead.z - oneFrame.z) < 6, 'no catch-up warp after a long frame');

const ledger = create5kmMissionAndSaveSystem();
ledger.update({ x: 0, z: 0 }, 'D01_harbor');
assert.equal(ledger.progress.credits, 150);
assert.equal(ledger.buyOrEquipGarageItem('repair', { getActiveVehicle: () => null }).ok, false);
assert.equal(ledger.progress.credits, 150);
ledger.setActiveMission(MISSIONS_5KM.at(-1).id);
let earned = 150;
for (const mission of MISSIONS_5KM) {
  assert.equal(ledger.getActiveMission().id, mission.id);
  const state = { ...map5kmToWorld(...mission.targetEN), mode: 'foot' };
  if (mission.kind === 'talk') {
    ledger.update(state);
    assert.equal(ledger.handleNpcTalk({ id: 'other' }), false);
    assert.equal(ledger.handleNpcTalk({ id: mission.targetNpcId }), true);
    assert.equal(ledger.handleNpcTalk({ id: mission.targetNpcId }), false);
  } else {
    if (mission.requireVehicle) {
      ledger.update(state);
      assert.equal(ledger.getActiveMission().id, mission.id);
      state.mode = 'car';
      if (mission.vehicleId || mission.crawl) {
        ledger.update(state);
        assert.equal(ledger.getActiveMission().id, mission.id);
      }
    }
    ledger.update({ ...state, vehicleId: mission.vehicleId, lowRange: true, diffLock: true });
  }
  earned += mission.rewardCredits;
  assert.equal(ledger.progress.credits, earned);
}
assert.equal(ledger.getActiveMission(), null);
assert.equal(ledger.progress.completedMissions.length, 11);
ledger.applyLoadedSave({
  progress: { activeMissionId: 'missing', discoveredDistricts: ['D01', 'D01_harbor'] },
});
assert.deepEqual(ledger.progress.discoveredDistricts, ['D01_harbor']);
assert.equal(ledger.getActiveMission().id, MISSIONS_5KM[0].id);

const stream = createStreamingTerrain({
  worldSize: 1500,
  visibleRadius: 750,
  sampleFn: (x, z) => 0.1 * x - 0.2 * z,
});
stream.update(175, 125);
const target = [...stream.live.values()].find((e) => e.centerX === 625 && e.centerZ === 125);
assert.equal(target.lod, 1);
for (let i = 0; i < 250 && target.lod !== 0; i++) stream.update(190, 125, true);
assert.equal(target.lod, 0);
assert.equal(target.mesh.geometry.attributes.position.count, 101 * 101 + 4 * 101);
console.log(
  '5 km hull clearance, live yielding, save migration, all 11 objectives, economy and incremental terrain passed',
);

// The rock draw pool must repopulate after fast travel, both at street
// level and when the aerial camera expands the fog distance.
const landscape = new Scene();
landscape.fog = new Fog(0xffffff, 0, 585);
const environment = build5kmEnvironment({scene:landscape});
const rocks = landscape.getObjectByName('Env5km_Boulders');
const allRocks = rocks.instanceMatrix.array.slice();
const cameraPosition = new Vector3(-215, 4, 1580);
environment.update(1,cameraPosition);
assert.ok(rocks.count < environment.stats().boulders / 2);
for (let i=0; i<allRocks.length; i+=16*20) {
  cameraPosition.fromArray(allRocks,i+12);
  environment.update(2,cameraPosition);
  let found=false;
  for (let j=0;j<rocks.count;j++) {
    if (rocks.instanceMatrix.array[16*j+12]===cameraPosition.x &&
        rocks.instanceMatrix.array[16*j+14]===cameraPosition.z) found=true;
  }
  assert.ok(found,'Nearby boulder must render at its original position');
}
landscape.fog.far = 18000;
environment.update(3,cameraPosition);
assert.equal(rocks.count,environment.stats().boulders);
assert.deepEqual(rocks.instanceMatrix.array,allRocks);
