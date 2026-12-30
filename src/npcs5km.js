// Phase 5: Living 5 km Rigged GLB NPC System (C01-C18 streamed with Distance-Based Animation LOD).
// Replaces primitive NPC movement at close/medium range with detailed rigged GLB humans using
// createLocomotion() Foot IK, 10 distinct walking personalities, desynchronized animation clocks,
// obstacle/vehicle avoidance, pair conversations, scenic idle observation, and player greetings.

import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { map5kmToWorld } from './worldData.js';
import { CHARACTER_ROSTER, loadGLB5km } from './assets5km.js';
import { ALL_DISTRICTS } from './districtColliders5km.js';
import { residentDetail } from './lod.js';
import { createLocomotion } from './locomotion.js';

const NEAR_LOD_DIST = 48;
const MED_LOD_DIST = 115;

const PERSONALITY_SPEED = {
  relaxed: 1.28,
  confident: 1.62,
  elderly: 0.94,
  energetic: 1.98,
  tourist: 1.18,
  worker: 1.46,
  jogger: 2.85,
  explorer: 1.68,
};

function shortestAngle(a, b) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

function enableShadows(obj) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

/**
 * Build natural district patrol loops around each character's 5 km home settlement.
 */
function buildPatrolWaypoints(homeE, homeN, seed, collision) {
  const pts = [];
  const count = 6;
  const rx = 24 + (seed % 5) * 9;
  const rz = 18 + ((seed * 3) % 5) * 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + seed * 0.4;
    const w = map5kmToWorld(homeE + Math.cos(a) * rx, homeN + Math.sin(a) * rz);
    const safePt = collision.safe(w.x, w.z, 260, null, 0.55) || {
      x: w.x,
      y: Math.max(0.5, collision.ground(w.x, w.z, 260, 4)),
      z: w.z,
    };
    pts.push(new THREE.Vector3(safePt.x, safePt.y, safePt.z));
  }
  return pts;
}

/**
 * Create the living 5 km rigged GLB NPC manager (all 18 named Aurelia residents + district walkers).
 */
export function create5kmNpcSystem({ scene, collision, getTrafficVehicles = () => [], onGreet = null }) {
  const group = new THREE.Group();
  group.name = 'Aurelia5km_RiggedNPCs';
  scene.add(group);

  const npcs = [];
  const tmpDir = new THREE.Vector3();

  // Local roles borrow a rig, never the identity or quest state of a resident.
  const roster=CHARACTER_ROSTER.slice();
  function local(model,name,district,path,station=null) {
    roster.push({...CHARACTER_ROSTER[model-1],id:'local_'+roster.length,name,district,
      modelId:CHARACTER_ROSTER[model-1].id,homeEN:path[0],path,station});
  }
  for (const [i,d] of ALL_DISTRICTS.entries()) {
    const district='D'+String(i+1).padStart(2,'0');
    for(const [j,n] of d.npcs.slice(0,5).entries()) {
      let path=n.path;
      if(n.mode==='orbit') {
        const [E,N]=i===2?[2800,1700]:[2700,2500];
        path=Array.from({length:12},(_,k)=>{
          const a=n.startDeg*Math.PI/180+k*n.dir*Math.PI/6;
          return [E+Math.cos(a)*n.radius,N+Math.sin(a)*n.radius];
        });
      }
      if(!path?.length || !path.every(p=>p.every(Number.isFinite))) continue;
      local([8,11,14,15,2,16,4,10][(j+i*3)%8],n.role||'Resident',district,path);
    }
  }
  for(const [id,E,N] of [[11,2296,927],[17,2302,927],[2,2316,927],[6,2299,911],[14,2322,898]])
    local(id,'Market trader','D01',[[E,N+(N>920?1.55:-1.55)]],N>920?0:Math.PI);
  local(16,'Shopper','D01',[[2294,924],[2302,924],[2317,924],[2325,924]]);
  local(4,'Visitor','D01',[[2305,914],[2297,914],[2289,914]]);
  local(8,'Longshoreman','D01',[[2420,910],[2440,910],[2440,898],[2420,898]]);
  roster.forEach((spec, idx) => {
    const homeW = map5kmToWorld(spec.homeEN[0], spec.homeEN[1]);
    const site = collision.safe(homeW.x, homeW.z, 260, null, 0.5);
    if(spec.modelId && !site) return;
    const spawn = site || {
      x: homeW.x,
      y: Math.max(0.5, collision.ground(homeW.x, homeW.z, 260, 4)),
      z: homeW.z,
    };

    const root = new THREE.Group();
    root.name = `NPC5km_${spec.id}`;
    root.position.set(spawn.x, spawn.y, spawn.z);
    root.visible = false;
    group.add(root);

    const waypoints = spec.path ? spec.path.map(([E,N])=>{
      const {x,z}=map5kmToWorld(E,N);
      return collision.safe(x,z,260,null,.45);
    }).filter(Boolean) : buildPatrolWaypoints(spec.homeEN[0], spec.homeEN[1], idx + 1, collision);
    const baseSpeed = (PERSONALITY_SPEED[spec.personality] || 1.45) * (0.92 + ((idx * 7) % 5) * 0.04);

    const agent = {
      id: spec.id,
      modelId: spec.modelId || spec.id,
      ambient: !!spec.modelId,
      station: spec.station,
      name: spec.name,
      district: spec.district,
      personality: spec.personality,
      greeting: spec.greeting,
      file: spec.file,
      root,
      model: null,
      pose: null,
      loading: false,
      loaded: false,
      waypoints,
      home: spawn, farTime:0, blocked:0,
      wpIndex: (idx * 2) % waypoints.length,
      yaw: spec.station ?? (idx * 1.1) % (Math.PI * 2),
      speed: 0,
      baseSpeed,
      pauseTimer: (idx % 3) * 1.8,
      greetTimer: 0,
      chatPartner: null,
      chatTimer: 0,
      medAccum: (idx % 4) * .012,
      lod: 'far',
      action: 'walking',
      untrack: null,
    };
    npcs.push(agent);
  });

  function ensureLoaded(npc) {
    if (npc.loaded || npc.loading) return;
    npc.loading = true;
    loadGLB5km(npc.file).then((gltf) => {
      npc.loading = false;
      if (!gltf) return;
      const clone = SkeletonUtils.clone(gltf.scene);
      clone.visible = true;
      clone.position.set(0, 0, 0);
      clone.rotation.set(0, 0, 0);
      enableShadows(clone);
      npc.root.add(clone);
      npc.model = clone;
      npc.pose = createLocomotion(clone, npc.modelId, {
        personality: npc.personality,
        initialPhase: (npcs.indexOf(npc) * 0.173) % 1,
      });
      npc.detail=residentDetail(npc.root);
      npc.loaded = true;
      npc.untrack = collision.track(npc.root, 0.34, 0.34, 1.8, 'npc');
    });
  }

  /** Find nearest interactive resident within `maxDist` of (x, z). */
  function findNearestNpc(x, z, maxDist = 5.5, y = null) {
    let best = null;
    let bestD = maxDist;
    for (const npc of npcs) {
      if (npc.ambient || !npc.root.visible || !npc.loaded || (y !== null && Math.abs(npc.root.position.y-y)>2)) continue;
      const d = Math.hypot(npc.root.position.x - x, npc.root.position.z - z);
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best;
  }

  /** Trigger a friendly greeting interaction with the nearest resident. */
  function greetNearest(playerPos) {
    const npc = findNearestNpc(playerPos.x, playerPos.z, 5.2, playerPos.y);
    if (!npc) return null;
    npc.greetTimer = 2.6;
    npc.pauseTimer = Math.max(npc.pauseTimer, 3.0);
    npc.action = 'greeting';
    onGreet?.(npc);
    return npc;
  }

  const view={position:null};
  function update(dt, focusPos, playerPos = null, activeVehiclePos = null, contact = null, camera = null) {
    if (dt <= 0) return;
    const trafficList = getTrafficVehicles();
    view.position=camera?.position || focusPos;

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i];
      const pos = npc.root.position;
      const distCam = Math.hypot(pos.x - focusPos.x, pos.z - focusPos.z);

      // Distance-based streaming & Animation LOD
      if (distCam > MED_LOD_DIST + 15) {
        // Keep distant patrols moving without loading or ticking a skeleton.
        npc.farTime += dt;
        if (npc.farTime >= .5) {
          const step=npc.farTime;
          npc.farTime=0;
          npc.pauseTimer=Math.max(0,npc.pauseTimer-step);
          npc.greetTimer=Math.max(0,npc.greetTimer-step);
          if (npc.chatPartner) { npc.chatPartner.chatPartner=null; npc.chatPartner=null; }
          if (!npc.pauseTimer && npc.id!==contact && npc.station==null) {
            const goal=npc.waypoints[npc.wpIndex];
            const d=Math.hypot(goal.x-pos.x,goal.z-pos.z);
            const t=Math.min(1,npc.baseSpeed*step/Math.max(.01,d));
            const safe=collision.safe(pos.x+(goal.x-pos.x)*t,pos.z+(goal.z-pos.z)*t,pos.y+1,npc.root,.38);
            if (safe && Math.abs(safe.y-pos.y)<.8) pos.set(safe.x,safe.y,safe.z);
            if (!safe || d<2 || Math.abs(safe.y-pos.y)>=.8) npc.wpIndex=(npc.wpIndex+1)%npc.waypoints.length;
          }
        }
        npc.lod = 'far';
        npc.root.visible = false;
        continue;
      }

      ensureLoaded(npc);
      if (!npc.loaded || !npc.pose) {
        npc.root.visible = false;
        continue;
      }

      npc.detail(view);
      npc.lod = distCam <= NEAR_LOD_DIST ? 'near' : 'medium';

      // Medium LOD throttles skeletal updates to ~18 Hz to keep 60 FPS effortless
      let stepDt = dt;
      if (npc.lod === 'medium') {
        npc.medAccum += dt;
        if (npc.medAccum < 0.055) continue;
        stepDt = Math.min(npc.medAccum, 0.12);
        npc.medAccum = 0;
      }

      npc.greetTimer = Math.max(0, npc.greetTimer - stepDt);

      // 1. Check for approaching vehicles (player vehicle or AI traffic) -> step aside / pause safely!
      let yieldForVehicle = false;
      let avoidX = 0;
      let avoidZ = 0;

      if (activeVehiclePos) {
        const dx = pos.x - activeVehiclePos.x;
        const dz = pos.z - activeVehiclePos.z;
        const d = Math.hypot(dx, dz);
        if (d < 9.5) {
          yieldForVehicle = true;
          const push = (9.5 - d) / 9.5;
          avoidX += (dx / (d || 1)) * push * 2.2;
          avoidZ += (dz / (d || 1)) * push * 2.2;
        }
      }
      for (let t = 0; t < trafficList.length; t++) {
        const tv = trafficList[t];
        if(Math.abs(pos.y-tv.y)>2.4) continue;
        const vx=Math.cos(tv.yaw)*tv.speed, vz=-Math.sin(tv.yaw)*tv.speed;
        const time=THREE.MathUtils.clamp(((pos.x-tv.x)*vx+(pos.z-tv.z)*vz)/Math.max(.1,tv.speed**2),0,.85);
        const dx = pos.x - tv.x-vx*time;
        const dz = pos.z - tv.z-vz*time;
        const d2 = dx * dx + dz * dz;
        if (d2 < 81) {
          const d = Math.sqrt(d2) || 1;
          yieldForVehicle = true;
          avoidX += (dx / d) * 1.8;
          avoidZ += (dz / d) * 1.8;
        }
      }

      // 2. Pair conversations: if another idle/walking NPC is within 3.2 m, occasionally chat!
      if (npc.chatPartner) {
        npc.chatTimer -= stepDt;
        if (npc.chatTimer <= 0 || npc.greetTimer > 0 || yieldForVehicle) {
          npc.chatPartner.chatPartner = null;
          npc.chatPartner = null;
        }
      } else if (npc.pauseTimer <= 0 && npc.greetTimer <= 0 && !yieldForVehicle && npc.lod === 'near') {
        for (let j = i + 1; j < npcs.length; j++) {
          const other = npcs[j];
          if (!other.loaded || !other.root.visible || other.chatPartner || other.greetTimer > 0 || other.station!=null || npc.station!=null) continue;
          const d = pos.distanceTo(other.root.position);
          if (d > 1.2 && d < 3.0) {
            npc.chatPartner = other;
            other.chatPartner = npc;
            npc.chatTimer = other.chatTimer = 4.5 + (i % 4) * 1.2;
            break;
          }
        }
      }

      // 3. Personal-space separation from other NPCs & player
      for (let j = 0; j < npcs.length; j++) {
        if (i === j || !npcs[j].loaded) continue;
        const o = npcs[j].root.position;
        const dx = pos.x - o.x;
        const dz = pos.z - o.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 1e-4 && d2 < 2.25) {
          const d = Math.sqrt(d2);
          const f = (1.5 - d) / 1.5;
          avoidX += (dx / d) * f * 1.1;
          avoidZ += (dz / d) * f * 1.1;
        }
      }
      if (playerPos) {
        const dx = pos.x - playerPos.x;
        const dz = pos.z - playerPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > 1e-4 && d2 < 3.24) {
          const d = Math.sqrt(d2);
          const f = (1.8 - d) / 1.8;
          avoidX += (dx / d) * f * 1.3;
          avoidZ += (dz / d) * f * 1.3;
        }
      }

      // 4. Determine goal velocity & animation behavior
      let targetSpeed = 0;
      let targetYaw = npc.yaw;
      let talking = 0;
      let greetVal = npc.greetTimer > 0 ? 1 : 0;

      if (npc.greetTimer > 0 && playerPos) {
        npc.action = 'greeting';
        targetYaw = Math.atan2(playerPos.x - pos.x, playerPos.z - pos.z);
        talking = 0.65;
      } else if (npc.chatPartner) {
        npc.action = 'chatting';
        const op = npc.chatPartner.root.position;
        targetYaw = Math.atan2(op.x - pos.x, op.z - pos.z);
        talking = 0.85;
      } else if (yieldForVehicle) {
        npc.action = 'yielding';
        if (Math.hypot(avoidX, avoidZ) > 0.25) {
          targetYaw = Math.atan2(avoidX, avoidZ);
          targetSpeed = Math.min(1.8, npc.baseSpeed);
        }
      } else if (npc.station!=null) {
        const dx=npc.home.x-pos.x, dz=npc.home.z-pos.z;
        if(Math.hypot(dx,dz)>.28) {
          npc.action='returning';
          targetYaw=Math.atan2(dx,dz);
          targetSpeed=1.15;
        } else {
          npc.action='selling';
          targetYaw=npc.station;
          talking=.32;
        }
      } else if (npc.pauseTimer > 0) {
        npc.pauseTimer -= stepDt;
        npc.action = 'observing';
      } else {
        npc.action = 'walking';
        const wp = npc.id===contact ? npc.home : npc.waypoints[npc.wpIndex];
        tmpDir.set(wp.x - pos.x, 0, wp.z - pos.z);
        const distWp = tmpDir.length();
        if (distWp < 2.2) {
          npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
          // Occasionally pause to enjoy scenery / browse market stalls
          if ((npc.wpIndex + i) % 3 === 0) {
            npc.pauseTimer = 2.4 + ((i * 5) % 4) * 1.1;
          }
        } else {
          tmpDir.multiplyScalar(1 / distWp);
          tmpDir.x += avoidX * 0.7;
          tmpDir.z += avoidZ * 0.7;
          const len = Math.hypot(tmpDir.x, tmpDir.z) || 1;
          tmpDir.x /= len;
          tmpDir.z /= len;
          targetYaw = Math.atan2(tmpDir.x, tmpDir.z);
          targetSpeed = npc.baseSpeed;
        }
      }

      // Smooth acceleration, turning & collision-safe step
      const yawDiff = shortestAngle(npc.yaw, targetYaw);
      const turnRate = THREE.MathUtils.clamp(yawDiff * 6.5, -5.5, 5.5);
      npc.yaw += turnRate * stepDt;
      npc.root.rotation.y = npc.yaw;

      const align = THREE.MathUtils.smoothstep(Math.cos(yawDiff), -0.3, 0.85);
      npc.speed = THREE.MathUtils.damp(npc.speed, targetSpeed * align, 7.5, stepDt);

      const prevX = pos.x;
      const prevZ = pos.z;
      if (npc.speed > 0.03) {
        const nx = pos.x + Math.sin(npc.yaw) * npc.speed * stepDt;
        const nz = pos.z + Math.cos(npc.yaw) * npc.speed * stepDt;
        const gy = collision.ground(nx, nz, pos.y + 0.5, 0.8);
        if (gy >= 0.35 && !collision.wet(nx, nz, gy) && Math.abs(gy - pos.y) < 0.75) {
          const res = collision.resolveCircle(nx, pos.y, nz, 0.38, npc.root, false);
          pos.x = res.x;
          pos.z = res.z;
          pos.y = THREE.MathUtils.lerp(pos.y, collision.ground(pos.x, pos.z, pos.y + 0.5, 0.8), Math.min(1, stepDt * 18));
        } else {
          // Blocked by water or cliff -> advance to next patrol waypoint
          npc.wpIndex = (npc.wpIndex + 1) % npc.waypoints.length;
        }
      }

      // Drive skeletal locomotion strictly from ACTUAL horizontal displacement (zero foot sliding!)
      const actualSpeed = Math.hypot(pos.x - prevX, pos.z - prevZ) / Math.max(0.001, stepDt);
      npc.blocked = targetSpeed>.45 && actualSpeed<.08 ? npc.blocked+stepDt : 0;
      if (npc.blocked>1.25) {
        npc.wpIndex=(npc.wpIndex+1)%npc.waypoints.length;
        npc.blocked=0;
      }
      const c = Math.cos(npc.yaw);
      const s = Math.sin(npc.yaw);
      const footSurface =
        npc.lod === 'near' && distCam < 26
          ? (side, along) => collision.ground(pos.x + c * side + s * along, pos.z - s * side + c * along, pos.y + 0.3, 0.45) - pos.y
          : null;

      npc.pose(stepDt, actualSpeed, true, 0, turnRate, 0, footSurface, talking, {
        heading:npc.yaw, travelX:pos.x-prevX, travelZ:pos.z-prevZ,
        greet: greetVal,
        work: npc.action === 'selling' || npc.action === 'observing' && npc.personality === 'worker',
      });
    }
  }

  return {
    group,
    npcs,
    update,
    findNearestNpc,
    greetNearest,
    preloadNear(x, z) {
      for (const npc of npcs) {
        if (Math.hypot(npc.root.position.x - x, npc.root.position.z - z) < MED_LOD_DIST) {
          ensureLoaded(npc);
        }
      }
    },
    stats: () => ({
      totalNamed: CHARACTER_ROSTER.length,
      localRoles: npcs.length-CHARACTER_ROSTER.length,
      loaded: npcs.filter((n) => n.loaded).length,
      activeNear: npcs.filter((n) => n.lod === 'near' && n.loaded).length,
      activeMedium: npcs.filter((n) => n.lod === 'medium' && n.loaded).length,
    }),
  };
}
