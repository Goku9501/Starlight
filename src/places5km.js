// Authored scenery uses the same metre coordinates, collision grid and LOD
// machinery as the rest of the island. No separate viewer or asset gallery.
import { applyFinishes } from './finishes5km.js';
import * as T from 'three';
import manifest from '../ASSET_MANIFEST.json' with { type: 'json' };
import { loadGLB5km } from './assets5km.js';
import { batch, updateVisibility } from './lod.js';
import { QUAY_STALLS, D01_HARBOR, harborSurfaceY } from './harbor5km.js';
import { D02_OLD_TOWN, oldTownSurfaceY } from './oldTown5km.js';
import { init5kmRoadNetwork, sample5kmRoadDeckHeight } from './roads5km.js';
import { sampleTerrain5km, getTerrainHeight5km } from './terrain5km.js';
import { createNature } from './nature.js';

const catalog = new Map(manifest.environment.map(m => [m.file.split('/').pop().split('_')[0], m]));
const pi = Math.PI;
const species = {palm:'TR04', pine:'TR03', olive:'TR01', cypress:'TR02', citrus:'TR05'};
// Source primitive indices for the tread, terrain and plank materials.
// Query only these four patches and ignore posts, rails, rocks and trim.
const walkable = {G06:[0,1,2], T04:[0,3], T05:[0,1,2,3], T08:[0,2]};
export function installWalkway(collision,id,rows,gltf) {
  if (!walkable[id]) return;
  const surfaces = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(obj=>{
    if (obj.isMesh && walkable[id].includes(gltf.parser.associations.get(obj)?.primitives)) surfaces.push(obj);
  });
  const ray = new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  const hits = [];
  // These pieces are aligned to the quay axes and placed at authored scale.
  for (const {x,y,z} of rows) {
    const deck = collision.addStaticBox(x-5,y-1,z-5,x+5,y+6,z+5,id,true);
    deck.sampleY = (px,pz)=>{
      ray.ray.origin.set(px-x,8,pz-z);
      hits.length=0;
      ray.intersectObjects(surfaces,false,hits);
      for (const hit of hits) if (hit.face.normal.y>.45) return y+hit.point.y;
      return -Infinity;
    };
  }
}

export function planPlaces(collision, forest) {
  const sets = new Map();
  function place(id, E, N, rotY=0, scale=1, y=collision.ground(E-2500,2500-N), solid=false) {
    const x=E-2500, z=2500-N;
    const [w,h,d]=catalog.get(id).dimensions_m;
    if (!sets.has(id)) sets.set(id,[]);
    sets.get(id).push({x,y,z,rotY,scale});
    if (solid) {
      const c=Math.abs(Math.cos(rotY)), s=Math.abs(Math.sin(rotY));
      const a=(c*w+s*d)*scale*.43, b=(c*d+s*w)*scale*.43;
      collision.addStaticBox(x-a,y-.45,z-b,x+a,y+h*scale,z+b,id);
    }
  }
  function tree(id,E,N,scale,angle,y) {
    place(id,E,N,angle,scale,y-.09);
    collision.addStaticCylinder(E-2500,y-.25,2500-N,.26*scale,4*scale,'tree');
  }
  // The market opens onto a clear central lane, with a bookend cafe,
  // a service road along the warehouse fronts and a separate freight yard.
  for (const [E,N] of QUAY_STALLS) {
    place('P01',E,N,N<920?pi:0,1.15,2.61);
    place('P10',E+2.36,N,.34,.95,2.61);
  }
  for (const [id,E,N,angle=0,scale=1] of [
    ['H03',2272,930],['P07',2278,927],['P07',2278,932],['P07',2274,923],
    ['P08',2287,927],['P08',2288,911,pi],['P05',2290,927],['P06',2312,911],
    ['P02',2347,942],['P02',2352,942],['H05',2362,900],['P04',2368,906],
    ['P03',2392,905],['B05',2480,890],['P09',2462,891,.3,1.45],
    ['P09',2457,892,0,1.65],['P09',2419,905],['P09',2422,906],
    ['P09',2510,911],['P09',2521,923],['P09',2574,897],
    ['P08',2340,889],['P07',2265,891],['P07',2269,891],['K10',2270,886],
    ['F04',2270,926,0,1.2],['F03',2286,928],['F06',2287,928],
    ['F05',2288,928],['F08',2276,931],['F01',2366,902],['F02',2210,880],
  ]) place(id,E,N,angle,scale,2.61,!id.startsWith('F'));
  for (const st of D01_HARBOR.containers) {
    const {E,N,yaw,stack}=st, w=yaw?1.3:5.9, d=yaw?5.9:1.3;
    const y=harborSurfaceY(E,N);
    collision.addStaticBox(E-2500-w,y,2500-N-d,E-2500+w,y+2.95*stack,2500-N+d,'cargo');
  }
  for (let i=0;i<24;i++) {
    const E=2210+i*10;
    place(i===10?'T03':i===8||i===14?'G04':i===23?'T02':i%3?'G01':'T01',E,940,0,1,2.625);
    if (i<5) place('G02',E,890,0,1,2.63);
  }
  for (const E of [2260,2270,2280]) place('G05',E,890,0,1,2.64);
  for (const E of [2250,2260,2270,2280,2290]) {
    place('G07',E,883,0,1,2.13);
    collision.addStaticBox(E-2505,1,1612,E-2495,2.65,1622,'boardwalk',true);
  }
  place('T05',2236,873,0,1,.8);
  for (const E of [2215,2240,2260,2283,2309,2333,2354,2373,2400]) {
    tree('TR04',E,902,.96,E,2.6);
    place('K10',E+3,902,0,1,2.61,true);
  }
  tree('TR05',2283,929,1.12,.3,2.6);
  tree('K06',2291,911,.88,1,2.6);
  tree('TR03',2336,926,1.1,2,2.6);

  // Reuse each retained cellar and collider. Face shop fronts downhill.
  const homes=['H06','H02','K03','H01','H04','K01','K02','H03'];
  D02_OLD_TOWN.houses.forEach((h,i)=>{
    if (i%3!==0) return;
    const id=homes[(i/3)%homes.length];
    const [w,,d]=catalog.get(id).dimensions_m;
    const scale=Math.min(h.w/w,h.d/d,2.1);
    const y=oldTownSurfaceY(h.E,h.N)+1.19;
    place(id,h.E,h.N,-h.yaw,scale,y);
    const E=h.E+Math.sin(h.yaw)*d*scale/2, N=h.N-Math.cos(h.yaw)*d*scale/2;
    place(i%2?'F04':'P10',E,N,-h.yaw,1.25,y);
  });
  // Locate facilities in the nearest unoccupied plot rather than burying
  // them in existing district geometry or across a road.
  function plot(id,E,N,scale=1) {
    const [w,,d]=catalog.get(id).dimensions_m;
    const r=Math.hypot(w,d)*scale*.5;
    for (let i=0;i<560;i++) {
      const a=i*2.39996, rad=5*Math.sqrt(i);
      const x=E-2500+Math.cos(a)*rad, z=2500-N+Math.sin(a)*rad;
      const y=collision.ground(x,z);
      if (y<1 || collision.resolveCircle(x,y,z,r+.8,null,false).hit) continue;
      let lo=y,hi=y,ok=true;
      for (let j=0;j<9;j++) {
        const dx=x+(j%3-1)*w*scale*.5,dz=z+(Math.floor(j/3)-1)*d*scale*.5;
        const h=collision.ground(dx,dz);
        if (sample5kmRoadDeckHeight(dx+2500,2500-dz)!==null || h<.6) {ok=false;break;}
        lo=Math.min(lo,h); hi=Math.max(hi,h);
      }
      if (!ok || hi-lo>1.1) continue;
      place(id,x+2500,2500-z,0,scale,hi-.06,true);
      if (hi-lo>.09) foundations.push({x,z,y:hi-.065,w:w*scale,d:d*scale});
      return;
    }
    console.warn('No clear site for '+id);
  }
  const foundations=[];
  for (const row of [
    ['B01',3750,1630],['B02',2940,1375],['B04',865,2330],['B06',785,4570],
    ['K04',2674,2280],['K05',1960,1580],['K08',1320,3830],['K08',1340,3830],
    ['P03',1190,3720],['P06',3860,3130],['P02',3930,3050],['P09',891,2350],
    ['K03',2770,1650],['P01',2795,1680],['P01',2790,1680],['P10',2810,1660],
    ['K01',2710,4110],['H04',2750,4090],['H01',680,409],['P02',1920,1620],
  ]) plot(...row);

  // Station and two covered rail approaches on the western quay.
  place('B03',2100,912,0,1,2.61,true);
  for (const E of [2075,2085,2115,2125]) place('T06',E,912,0,1,2.61,true);
  for (const E of [2135,2145,2155]) place('T07',E,912,0,1,2.61,true);
  // Cargo inspection platform, ramps and a pedestrian truss between decks.
  place('G06',2520,890,0,1,2.62);
  for (const E of [2530,2556]) {
    place('G05',E,890,0,1,4.06);
    collision.addStaticBox(E-2505,2.5,1605,E-2495,4.09,1615,'platform',true);
  }
  place('K07',2543,890,0,1,3.21);
  collision.addStaticBox(35,2.6,1608,51,4.09,1612,'bridge',true);
  for(const E of [2570,2580,2590,2600]) place('G03',E,940,0,1,2.63);
  for(const E of [2180,2190,2200]) place('G08',E,891,0,1,2.63);
  for(const [id,E] of [['T04',2020],['T08',2030]]) {
    place(id,E,898,0,1,2.61);
    place('G05',E,908,0,1,7.81);
    collision.addStaticBox(E-2505,2.55,1587,E-2495,7.84,1597,'lookout',true);
    collision.addStaticBox(E-2505,2.55,1587,E-2495,7.55,1597,"stone");
    foundations.push({x:E-2500,z:1592,y:7.8,w:10,d:10});
  }

  for (const district of [D01_HARBOR,D02_OLD_TOWN]) {
    for (const p of district.plants) {
      const harbor=district===D01_HARBOR;
      const N=harbor && p.N>=935 && p.N<=945 ? (p.N<940?934:947) : p.N;
      const y=harbor?harborSurfaceY(p.E,N):oldTownSurfaceY(p.E,N);
      if (sample5kmRoadDeckHeight(p.E,N)===null &&
          !collision.resolveCircle(p.E-2500,y,2500-N,.48,null,false).hit)
        tree(species[p.kind],p.E,N,p.scale||1,p.E,y);
    }
  }
  // Replace close procedural silhouettes, preserving established trunk contacts.
  for(const [id,rows] of [['TR03',forest.pines],['TR01',forest.broadleafs]]) {
    for(const p of rows) place(id,p.x+2500,2500-p.z,p.rot,p.s,p.y);
  }
  for (const road of init5kmRoadNetwork().roads) {
    for(let i=3;i<road.samples.length;i+=4) {
      const a=road.samples[i], b=road.samples[i+1]??road.samples[i-1];
      if(a.bridge || a.junctionId) continue;
      const angle=Math.atan2(b.N-a.N,b.E-a.E);
      const r=(road.width*.5+6+4*Math.sin(i))*(i%8===3?1:-1);
      const E=a.E-r*Math.sin(angle), N=a.N+r*Math.cos(angle);
      const x=E-2500,z=2500-N;
      if(sample5kmRoadDeckHeight(E,N)!==null || (E>1990&&E<2630&&N<1008)) continue;
      const t=sampleTerrain5km(x,z);
      if(t.y<1 || collision.resolveCircle(x,t.y,z,2,null,false).hit) continue;
      const dry=['salt_flats','quarry','solar_basin','wind_mesa','beach'].includes(t.biome);
      if (dry && i%16!==3) continue;
      if (i%28===3) place('P06',E,N,angle+pi/2,1,t.y,true);
      else tree(dry?'TR06':t.biome==='olive_valleys'?'TR01':i%12===3?'TR02':i%12===7?'TR03':'TR05',
        E,N,.78+.19*Math.sin(i*.37),i,t.y);
      for(let k=1;k<=3;k++) {
        const e=E+k*Math.cos(angle)*1.3,n=N+k*Math.sin(angle)*1.3;
        const y=getTerrainHeight5km(e-2500,2500-n);
        if(y>.6 && sample5kmRoadDeckHeight(e,n)===null)
          place(dry?'F01':['F06','F03','F05','F01'][(k+i%5)%4],e,n,i+k,.68,y-.035);
      }
    }
  }
  return {sets,foundations};
}

export function streamPlaces(scene,collision,lighting,forest,player,fleet,renderer) {
  const {sets,foundations}=planPlaces(collision,forest);
  const bases=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({color:0xb19a78}),foundations.length);
  const pivot=new T.Object3D();
  foundations.forEach(({x,y,z,w,d},i)=>{
    pivot.position.set(x,y-3,z); pivot.scale.set(w,6,d); pivot.updateMatrix(); bases.setMatrixAt(i,pivot.matrix);
  });
  bases.receiveShadow=true;
  scene.add(bases);
  for (const p of sets.get('K10')) lighting.streetLamp(scene,p.x,p.y+3.45,p.z);
  for (const p of sets.get('P01')) lighting.streetLamp(scene,p.x,p.y+1.97,p.z+.3);
  const nature=createNature(getTerrainHeight5km,true);
  const walker={isActive:()=>player.state.active,getInfo:out=>Object.assign(out,player.state),root:player.group};
  const updates=[],models=[],loaded=[],failed=[],ready=[];
  const pending=Array.from(sets,([id,rows])=>({id,rows,meta:catalog.get(id)}));
  let busy=0, nextScan=0;
  function update(camera,dt) {
    // Limit both parallel fetches and per-frame geometry construction.
    if(pending.length && busy+ready.length<3 && performance.now()>=nextScan) {
      let best=-1,dist=Infinity;
      for(let i=0;i<pending.length;i++) {
        const {id,rows}=pending[i];
        const range=/^(P|F)/.test(id)?300:/^TR/.test(id)?780:1050;
        for(const p of rows) {
          const d=Math.hypot(p.x-camera.position.x,p.z-camera.position.z);
          if(d<range && d<dist){best=i;dist=d;}
        }
      }
      if(best<0) nextScan=performance.now()+300;
      if(best>=0) {
        const [job]=pending.splice(best,1);
        busy++;
        loadGLB5km('./'+job.meta.file).then(gltf=>{
          busy--;
          if(gltf) ready.push({...job,gltf}); else failed.push(job.id);
        });
      }
    }
    if(ready.length) {
      const {id,meta,rows,gltf}=ready.shift();
      installWalkway(collision,id,rows,gltf);
      for(const [kind,model] of Object.entries(species)) {
        if(id!==model) continue;
        for(const district of ['Harbor','OldTown']) {
          const fallback=scene.getObjectByName(district+'5km_Plants_'+kind);
          if(fallback) fallback.visible=false;
        }
      }
      const group = new T.Group();
      group.name = 'Scenery_' + id;
      updates.push(batch(meta.file,gltf,rows,group,meta,models,null,nature,lighting,{wholeStation:true,compactFoliage:true}));
      applyFinishes(group, /^(F|TR)/.test(id) ? 'foliage' : 'masonry');
      scene.add(group);
      // Start shader compilation while this batch is still distant. Compile
      // with the active lights and fog, without waiting for GPU completion.
      renderer?.compile(group, camera, scene);
      loaded.push(id);
      if(id==='TR03') forest.pineMesh.visible=false;
      if(id==='TR01') forest.broadleafMesh.visible=false;
    }
    nature.update(dt,walker,fleet.getActiveVehicle());
    updateVisibility(camera,updates);
  }
  return {update, sets, stats:()=>({planned:sets.size,loaded:loaded.slice(),failed:failed.slice(),
    visible:[...new Set(models.filter(m=>m.visible&&m.count).map(m=>m.userData.instancedMeta.name.split('_')[0]))]})};
}
