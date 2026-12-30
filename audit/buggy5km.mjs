import assert from 'node:assert/strict';
import { Scene } from 'three';
import { create5kmMissionAndSaveSystem } from '../src/missions5km.js';
import { create5kmVehicleFleet } from '../src/vehicles5km.js';
// Use the actual 5 km fleet on a flat, traffic-free test course.
const spot=(x,z)=>({x,z,y:2});
const collision={findSafeLandNear:spot,findSafeWaterNear:spot,track:()=>()=>{},
  ground:()=>2,surface:()=> 'asphalt',waterDepth:()=>0,resolveHull:(x,y,z)=>({x,z,hit:false})};
const fleet=create5kmVehicleFleet({scene:new Scene(),collision});
const car=fleet.summonNear(0,0,0);
assert.equal(car.type,'V05');
const step=(steer,full=false)=>fleet.update(1/120,{direction:1,steer,full},0,car.root.position);
for(const full of [false,true]){
  fleet.summonNear(0,0,0);
  let t80;
  for(let i=1;i<=3000;i++){
    step(0,full);
    if(car.speed*3.6>=80) t80??=i/120;
  }
  assert.ok(t80 < (full ? 3.4 : 4.1));
  assert.ok(car.speed*3.6 > (full ? 140 : 118));
  console.log(full?'Boost':'Normal', '0–80 s',t80?.toFixed(2),'25s speed km/h',(car.speed*3.6).toFixed(1));
}
for (const kmh of [20,50,80]){
  fleet.summonNear(0,0,0);
  car.speed=kmh/3.6;
  const yaw=[];
  for (let i=0;i<60;i++){
    step(1);
    yaw.push(car.motion.yawRate);
  }
  const peak=Math.max(...yaw), ms=(yaw.findIndex(x=>x>=.9*peak)+1)*1000/120;
  assert.ok(ms <= (kmh===20 ? 158 : 84));
  assert.ok(peak > ({20:1.6,50:.82,80:.5})[kmh]);
  assert.ok(Math.abs(car.motion.lateral)<car.speed*.3);
  const heading=car.yaw;
  console.log(kmh,'km/h, 90% yaw ms',ms.toFixed(1),'peak rad/s',peak.toFixed(3),'heading at 500ms', (car.yaw*180/Math.PI).toFixed(1));
  fleet.summonNear(0,0,0);
  car.speed=kmh/3.6;
  for(let i=0;i<60;i++) step(-1);
  assert.ok(Math.abs(car.yaw+heading)<1e-5,'Steering response must be symmetric');
}

car.condition=23;
car.fuel=41;
car.airborne=true;
car.strikes.push([13,'side',1,0]);
assert.equal(fleet.recoverActive(),true);
assert.deepEqual([car.condition,car.fuel,car.airborne,car.strikes.length,car.speed],[100,41,false,0,0]);
car.condition=35;
collision.findSafeLandNear=()=>null;
assert.equal(fleet.recoverActive(),false);
assert.equal(car.condition,35);
assert.ok(fleet.serviceActive());
assert.deepEqual([car.condition,car.fuel],[100,100]);

// Service can fail when a wreck has no room to recover. Never charge if
// recovery failed, the tank and HP are full, or the player lacks credits.
const ledger=create5kmMissionAndSaveSystem();
const service=()=>ledger.buyOrEquipGarageItem('repair',fleet).ok;
const credits=ledger.progress.credits;
assert.equal(service(),false);
car.condition=11;
car.motion.free={asleep:true};
assert.equal(service(),false);
assert.deepEqual([ledger.progress.credits,car.condition],[credits,11]);
car.motion.free=null;
ledger.progress.credits=49;
assert.equal(service(),false);
assert.deepEqual([ledger.progress.credits,car.condition],[49,11]);
ledger.progress.credits=50;
assert.equal(service(),true);
assert.deepEqual([ledger.progress.credits,car.condition],[0,100]);
