import assert from 'node:assert/strict';
import {init5kmRoadNetwork, sample5kmRoadDeckHeight, build5kmRoadNetworkMeshes} from '../src/roads5km.js';
import {create5kmCollisionWorld} from '../src/collision5km.js';
import {Scene} from 'three';
import {build5kmEnvironment} from '../src/environment5km.js';
import {registerAll12DistrictColliders} from '../src/districtColliders5km.js';
import {planPlaces} from '../src/places5km.js';
import {getRawTerrainHeight5km, getTerrainHeight5km, sampleRawTerrain5km, sampleTerrain5km} from '../src/terrain5km.js';
import manifest from '../ASSET_MANIFEST.json' with {type:'json'};
const net=init5kmRoadNetwork(), collision=create5kmCollisionWorld();
// Physics skips the material pass. Check that it preserves the exact elevation,
// including road grading, across the island and seabed.
for (let x=-2500; x<=2500; x+=61) for (let z=-2500; z<=2500; z+=73) {
  assert.equal(getRawTerrainHeight5km(x,z), sampleRawTerrain5km(x,z).y);
  assert.equal(getTerrainHeight5km(x,z), sampleTerrain5km(x,z).y);
}
const mesh=build5kmRoadNetworkMeshes().getObjectByName('Roads5km_Junctions');
let samples=0, maxGap=0;
const pos=mesh.geometry.attributes.position;
let index=0;
for(const j of net.junctions) {
  const height=pos.getY(index);
  assert.ok(j.edges.every(e=>e.limit>0));
  for(let i=0;i<j.outline.length;i++) {
    const a=index+1+i*2,b=index+1+((i+1)%j.outline.length)*2;
    for(let u=0;u<=20;u++) for(let v=0;v<=20-u;v++) {
      const w=(20-u-v)/20;
      const x=pos.getX(index)*w+(pos.getX(a)*u+pos.getX(b)*v)/20;
      const z=pos.getZ(index)*w+(pos.getZ(a)*u+pos.getZ(b)*v)/20;
      assert.notEqual(sample5kmRoadDeckHeight(2500+x,2500-z),null);
      maxGap=Math.max(maxGap,Math.abs(collision.ground(x,z)-height));
      samples++;
    }
  }
  index+=1+2*j.outline.length;
}
assert.ok(maxGap<.02,'junction deck gap '+maxGap);
let maxRise=0;
for(const road of net.roads) for(const p of road.samples) {
  const y=sample5kmRoadDeckHeight(p.E,p.N);
  maxRise=Math.max(maxRise,Math.abs(y-p.y-.24));
}
assert.ok(maxRise<.02,'road cap height error '+maxRise);
registerAll12DistrictColliders(collision);
const {forest}=build5kmEnvironment({scene:new Scene(),collision});
const {sets}=planPlaces(collision,forest);
for(const m of manifest.environment) {
  const id=m.file.split('/').at(-1).split('_')[0];
  if(id.startsWith('V')) continue;
  const list=sets.get(id);
  assert.ok(list?.length,'missing '+id);
  assert.ok(list.every(p=>[p.x,p.y,p.z,p.rotY,p.scale].every(Number.isFinite)),id);
}
console.log({junctions:net.junctions.length,samples,maxGap,maxRise,assets:sets.size,instances:[...sets.values()].flat().length});

// Catch raised approach fill anywhere on the highway, including between nodes.
const route=net.roads.find(r=>r.id==='ochre_coastal_highway');
let protrusion=0;
for(let i=1;i<route.samples.length;i++) {
  const a=route.samples[i-1], b=route.samples[i];
  for(let k=0;k<32;k++){
    const E=a.E+(b.E-a.E)*k/32,N=a.N+(b.N-a.N)*k/32;
    protrusion=Math.max(protrusion,collision.ground(E-2500,2500-N)-sample5kmRoadDeckHeight(E,N));
  }
}
console.log({protrusion});
assert.ok(protrusion<.02);

import fs from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {installWalkway} from '../src/places5km.js';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
for(const [id,checks] of Object.entries({
  G06:[[-4,0,0],[4,0,1.45]], T04:[[0,4,0],[0,-4,5.2]],
  T08:[[0,4.99,0],[0,-4.99,5.2]], T05:[[0,-4,1.8],[0,2.5,.6]]
})){
  const b=fs.readFileSync(manifest.environment.find(m=>m.file.includes('/'+id+'_')).file);
  const g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
  const rows=sets.get(id);
  installWalkway(collision,id,rows,g);
  for(const p of rows) for(const [dx,dz,offset] of checks){
    const y=collision.ground(p.x+dx,p.z+dz);
    assert.ok(Math.abs(y-p.y-offset)<.09,id+' at '+dx+','+dz+' measured '+y+' expected '+(p.y+offset));
  }
}

// Check the actual slab geometry too. A level box under a sloped highway
// used to show through the asphalt, despite the contact heights matching.
const bridge=mesh.parent.getObjectByName('Roads5km_Bridges').geometry.attributes.position;
let offset=0,spans=0,clearance=Infinity;
for(const road of net.roads) {
  let travel=0;
  const pts=road.closed?[...road.samples,road.samples[0]]:road.samples;
  for(let i=1;i<pts.length;i++) {
    const a=pts[i-1],b=pts[i];
    if(!a.bridge&&!b.bridge){travel=0;continue;}
    const len=Math.hypot(a.E-b.E,a.N-b.N);
    if(len<.2)continue;
    // Two 24-vertex rail boxes precede each slab. Interpolate the
    // top edge to the deck endpoints, accounting for the 10 cm overlap.
    const ya=bridge.getY(offset+48+8),yb=bridge.getY(offset+48+11);
    const rise=(yb-ya)/(len+.2);
    clearance=Math.min(clearance,a.y+.24-ya-.1*rise,b.y+.24-yb+.1*rise);
    assert.ok(Math.abs(rise-(b.y-a.y)/len)<.0001,'bridge grade '+road.id);
    spans++;
    offset+=72;
    travel+=len;
    if(travel>=34){travel=0;offset+=48;}
  }
}
assert.equal(offset,bridge.count);
assert.ok(spans>0 && clearance>.099);
console.log({spans,clearance});

// Include the environment colliders in parking clearance checks. A previous
// lighthouse spawn was farther offshore than the dry-ground search radius.
import {create5kmVehicleFleet} from '../src/vehicles5km.js';
const fleet=create5kmVehicleFleet({scene:new Scene(),collision});
for(const v of fleet.vehicles) {
  const p=v.root.position;
  if(v.spec.kind==='water'){
    assert.ok(collision.waterDepth(p.x,p.z)>.75,v.id);
    continue;
  }
  assert.ok(p.y>.35 && !collision.wet(p.x,p.z,p.y),v.id);
  const d=v.spec.halfW+1.1;
  assert.ok([1,-1].some(i=>collision.safe(p.x+d*i*Math.cos(v.yaw),
    p.z-d*i*Math.sin(v.yaw),p.y+1,v.root,.45)),v.id+' has no accessible door');
}
const buggy=fleet.vehicles.find(v=>v.id==='F09_LighthouseBuggy');
const old={x:560-2500,y:-12.7,z:2500-710,yaw:0};
fleet.restoreFleet([{...old,id:buggy.id,condition:76,fuel:45,safePose:old}]);
assert.ok(buggy.root.position.y>0 && buggy.safePose.y>0);
assert.equal(buggy.condition,76);
assert.equal(buggy.fuel,45);
console.log('Fleet parking and submerged save recovery passed');
