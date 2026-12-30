// Aurelia — Unified 5 km × 5 km Open-World Adventure & Exploration Engine.
// Integrates all 12 districts, 40.87 km spline roads, waterways/tram/ferries, unified spatial collision,
// 18 detailed rigged GLB characters (C01-C18) with Foot IK, living rigged GLB NPCs, full 16-vehicle
// GLB fleet (13 land + 3 boats) with 120 Hz off-road dynamics, reference-inspired forests/meadows/lookout
// towers, single-context spatial audio, Main Menu, Minimal HUD, Pause/Garage/Map/Settings & Missions.

import { applyFinishes } from './finishes5km.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  WORLD_5KM,
  HALF_5KM,
  LEGACY_BOUNDS,
  FERRIES_DATA,
  WORLD_CONFIG,
  map5kmToWorld,
  worldToMap5km,
  getWorldBounds,
  createMapViewport,
} from './worldData.js';
import { createSkyDome, createMediterraneanSea, createLightingSystem, createTerrainDetailTexture } from './terrain.js';
import { streamPlaces } from './places5km.js';
import { streamMeadow, shadeDistricts } from './scenery5km.js';
import { createStreamingTerrain } from './terrainChunks.js';
import { sampleTerrain5km, getTerrainHeight5km, getRawTerrainHeight5km, build5kmSeaDepthTexture, PRESETS_5KM } from './terrain5km.js';
import {
  init5kmRoadNetwork,
  build5kmRoadNetworkMeshes,
  draw5kmRoadsOnCanvas,
  get5kmRoadStats,
} from './roads5km.js';
import { build5kmConnections, draw5kmConnectionsOnCanvas } from './connections5km.js';
import { QUAY_STALLS, build5kmHarborDistrict, draw5kmHarborOnCanvas } from './harbor5km.js';
import { build5kmOldTownDistrict, draw5kmOldTownOnCanvas } from './oldTown5km.js';
import { build5kmOasisDistrict, draw5kmOasisOnCanvas } from './oasis5km.js';
import { build5kmDowntownDistrict, draw5kmDowntownOnCanvas } from './downtown5km.js';
import { build5kmCanyonDistrict, draw5kmCanyonOnCanvas } from './canyon5km.js';
import { build5kmQuarryDistrict, draw5kmQuarryOnCanvas } from './quarry5km.js';
import { build5kmLighthouseDistrict, draw5kmLighthouseOnCanvas } from './lighthouse5km.js';
import { build5kmWindMesaDistrict, draw5kmWindMesaOnCanvas } from './windMesa5km.js';
import { build5kmSaltFlatsDistrict, draw5kmSaltFlatsOnCanvas } from './saltFlats5km.js';
import { build5kmOliveValleysDistrict, draw5kmOliveValleysOnCanvas } from './oliveValleys5km.js';
import { build5kmSolarBasinDistrict, draw5kmSolarBasinOnCanvas } from './solarBasin5km.js';
import { build5kmObservatoryDistrict, draw5kmObservatoryOnCanvas } from './observatory5km.js';
import { build5kmTraffic } from './traffic5km.js';
import { create5kmCollisionWorld } from './collision5km.js';
import { registerAll12DistrictColliders } from './districtColliders5km.js';
import { create5kmAudioEngine } from './audio5km.js';
import { create5kmVehicleFleet } from './vehicles5km.js';
import { create5kmNpcSystem } from './npcs5km.js';
import { create5kmPlayController, get5kmDistrictAtEN, get5kmSurfaceHeight } from './play5km.js';
import { build5kmEnvironment } from './environment5km.js';
import { create5kmMissionAndSaveSystem } from './missions5km.js';
import { create5kmGameUI } from './gameUI.js';
import { createOptics } from './optics5km.js';
import { surfaceMaps } from './surface5km.js';
import { graphics, profiles, pixelRatio, adaptiveResolution } from './quality.js';

export function boot5kmWorld() {
  const urlParams = new URLSearchParams(location.search);
  const isDevMode = urlParams.get('dev') === '1';

  const bounds = getWorldBounds(WORLD_5KM);
  const container = document.getElementById('canvas-container');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.09;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  let currentQuality = 'high';
  let autoResEnabled = true;
  let recording = false;
  const autoRes = adaptiveResolution();
  try {
    const savedQ = localStorage.getItem('aurelia.quality');
    if (savedQ && Object.hasOwn(profiles, savedQ)) currentQuality = savedQ;
    autoResEnabled = localStorage.getItem('aurelia.auto') !== 'false';
    recording = localStorage.getItem('aurelia.recording') === 'true';
  } catch {}
  if (urlParams.has('record')) recording = urlParams.get('record') === '1';
  Object.assign(graphics, profiles[currentQuality]);

  // Leave GPU headroom for capture and encoding. Keep the chosen view
  // distance, and restore the original preset when disabled.
  const shadowSize = () => recording ? Math.min(1024, graphics.shadow) : graphics.shadow;
  function resize() {
    document.body.classList.toggle('recording',recording);
    const scale = autoResEnabled ? Math.min(autoRes.scale, recording ? .9 : 1) : 1;
    const ratio = pixelRatio(devicePixelRatio, innerWidth, innerHeight, recording, scale);
    if (renderer.domElement.width === Math.floor(innerWidth * ratio) &&
        renderer.domElement.height === Math.floor(innerHeight * ratio) &&
        renderer.getPixelRatio() === ratio) return;
    renderer.setDrawingBufferSize(
      innerWidth,
      innerHeight,
      ratio,
    );
  }
  resize();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.45, 16500);
  const init = PRESETS_5KM[0];
  const initPos = map5kmToWorld(init.E, init.N);
  const initTgt = map5kmToWorld(init.tE, init.tN);
  camera.position.set(initPos.x, init.y, initPos.z);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(initTgt.x, init.ty, initTgt.z);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minDistance = 2.5;
  controls.maxDistance = 8500;
  controls.update();

  // Compile 5 km smooth spline road network and register cut-and-fill terrain grading BEFORE terrain build
  init5kmRoadNetwork();
  const roadStats = get5kmRoadStats();

  // Sky, 18 km Sea with baked 5 km shoreline depth map, and Dynamic Lighting
  const sky = createSkyDome(12000);
  scene.add(sky.mesh);

  const sea = createMediterraneanSea({
    extent: 18000,
    segments: 160,
    depthOrigin: [-HALF_5KM, -HALF_5KM],
    depthSize: WORLD_5KM,
  });
  sea.uniforms.uDepth.value.dispose();
  sea.uniforms.uDepth.value = build5kmSeaDepthTexture(512);
  scene.add(sea.mesh);

  let sunHour = 16.8; // Cinematic warm golden afternoon on launch (inspired by reference video)
  const lighting = createLightingSystem(scene, sky.uniforms, sea.uniforms, camera, 1.72);
  const optics = createOptics(renderer,scene,camera,sky,sea,lighting);
  const shadowCamera = lighting.sun.shadow.camera;
  Object.assign(shadowCamera, {left:-68,right:68,top:68,bottom:-68});
  shadowCamera.updateProjectionMatrix();
  lighting.sun.shadow.normalBias=.03;
  lighting.sun.shadow.mapSize.setScalar(shadowSize());
  lighting.updateTimeOfDay(sunHour);
  lighting.updateShadowFocus(controls.target);

  // 5 km Chunked Streaming Terrain (LOD0-LOD3 + skirts + 1-draw 5 km far mesh)
  const detailTex = createTerrainDetailTexture();
  detailTex.repeat.set(14, 14);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailTex,
    ...surfaceMaps(14, 713),
    normalScale: new THREE.Vector2(.74,.74),
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrain = createStreamingTerrain({
    worldSize: WORLD_5KM,
    chunkSize: 250,
    visibleRadius: 1500,
    sampleFn: sampleTerrain5km,
    material: terrainMat,
  });
  scene.add(terrain.group);

  // 5 km Smooth Spline Road Network (asphalt, paving, gravel, 30 junctions & bridges in 5 draws)
  const roadGroup = build5kmRoadNetworkMeshes();
  const aggregate = surfaceMaps(3, 356);
  for (const name of ['Asphalt','Paving','Gravel']) {
    const road = roadGroup.getObjectByName('Roads5km_'+name);
    if (!road) continue;
    Object.assign(road.material, aggregate);
    road.material.normalScale.setScalar(name==='Gravel' ? 1 : .46);
  }
  scene.add(roadGroup);

  // 5 km Waterways (River, Oasis Canal, Salt Pans), Elevated Teal Tram, Bridge Arches & Live Ferries
  const connections = build5kmConnections();
  const connStats = connections.stats();
  scene.add(connections.group);

  // All 12 5 km Districts (using ONE single shared audio engine below instead of 12 AudioContexts!)
  const harbor = build5kmHarborDistrict(lighting);
  const harborStats = harbor.stats();
  scene.add(harbor.group);

  const oldTown = build5kmOldTownDistrict(lighting);
  const oldTownStats = oldTown.stats();
  scene.add(oldTown.group);

  const oasis = build5kmOasisDistrict();
  const oasisStats = oasis.stats();
  scene.add(oasis.group);

  const downtown = build5kmDowntownDistrict(lighting);
  const downtownStats = downtown.stats();
  scene.add(downtown.group);

  const canyon = build5kmCanyonDistrict();
  const canyonStats = canyon.stats();
  scene.add(canyon.group);

  const quarry = build5kmQuarryDistrict();
  const quarryStats = quarry.stats();
  scene.add(quarry.group);

  const lighthouse = build5kmLighthouseDistrict(lighting.mood);
  const lighthouseStats = lighthouse.stats();
  scene.add(lighthouse.group);

  const windMesa = build5kmWindMesaDistrict();
  const windMesaStats = windMesa.stats();
  scene.add(windMesa.group);

  const saltFlats = build5kmSaltFlatsDistrict();
  const saltFlatsStats = saltFlats.stats();
  scene.add(saltFlats.group);

  const oliveValleys = build5kmOliveValleysDistrict();
  const oliveValleysStats = oliveValleys.stats();
  scene.add(oliveValleys.group);

  const solarBasin = build5kmSolarBasinDistrict();
  const solarBasinStats = solarBasin.stats();
  scene.add(solarBasin.group);

  const observatory = build5kmObservatoryDistrict();
  const observatoryStats = observatory.stats();
  scene.add(observatory.group);

  // 5 km AI Road Traffic (smooth semicircular U-turns, zero lane teleporting — Audit #18!)
  const traffic = build5kmTraffic(lighting.mood, optics.compile);

  scene.add(traffic.group);

  // Collect legacy instanced district crowd proxies (*_NPCs_Bodies / *_NPCs_Legs) so close-range
  // gameplay displays ONLY detailed rigged GLB NPCs (npcs5km) with zero boxy primitive crowds nearby!
  const legacyNpcProxies = [];
  const districtGroups = [harbor, oldTown, oasis, downtown, canyon, quarry, lighthouse, windMesa, saltFlats, oliveValleys, solarBasin, observatory];
  for (let i = 0; i < districtGroups.length; i++) {
    const anchor = WORLD_CONFIG.districts[i];
    const w = map5kmToWorld(anchor.anchorKm[0] * 1000, anchor.anchorKm[1] * 1000);
    const meshes = [];
    districtGroups[i].group.traverse((o) => {
      if (o.isInstancedMesh && /_NPCs_(Bodies|Legs)$/.test(o.name)) meshes.push(o);
    });
    legacyNpcProxies.push({ x: w.x, z: w.z, meshes });
  }

  // Unified 5 km Spatial Collision World (all 12 districts + terrain + roads + bridges + piers + foliage)
  const collision = create5kmCollisionWorld({ getTrafficVehicles: traffic.getTrafficVehicles });
  const districtColliderCount = registerAll12DistrictColliders(collision);

  // Reference-Video Environmental Overhaul (mixed pine/autumn forests, golden grass, boulders, 4 lookout towers, stars)
  const env5km = build5kmEnvironment({ scene, collision });
  const envStats = env5km.stats();
  for (const [E,N] of QUAY_STALLS) {
    const {x,z}=map5kmToWorld(E,N);
    collision.addStaticBox(x-2,2,z-1.1,x+2,5.4,z+1.1,'stall');
    collision.addStaticCylinder(x+2.41,2.55,z,.4,1.8,'planter');
  }
  for (const E of [2296,2302,2316])
    collision.addStaticCylinder(E-2500,2.6,1589,.085,5.1,'market pole');
  shadeDistricts(roadGroup,districtGroups,lighting);
  applyFinishes(traffic.group,'paint');
  applyFinishes(scene);
  const meadow=streamMeadow(scene);

  // Single Shared Web Audio Engine (Audit #16 & #17: 1 AudioContext with 4 working buses!)
  const audio5km = create5kmAudioEngine();

  let ui = null;
  const notify = (msg) => ui?.showToast?.(msg);

  // Complete 16-Vehicle 5 km GLB Fleet (13 land V01-V05 + 3 boats V06)
  const fleet = create5kmVehicleFleet({ scene, collision, audio: audio5km, onNotify: notify });

  // Living Rigged GLB NPC System (all 18 named C01-C18 residents with Foot IK, personalities & avoidance)
  const npcs5km = create5kmNpcSystem({
    scene,
    collision,
    getTrafficVehicles: traffic.getTrafficVehicles,
    onGreet: (npc) => {
      audio5km.greet();
      notify(`${npc.name.split('·')[0].trim()}: "${npc.greeting}"`);
    },
  });

  // Unified Playable Explorer (rigged C01-C18 GLB + Foot IK + driverRig + low-lag obstruction-free camera)
  const player5km = create5kmPlayController({ scene, collision, fleet, audio: audio5km, onNotify: notify });

  const places = streamPlaces(scene,collision,lighting,env5km.forest,player5km,fleet,optics);

  // Missions, Discovery, Garage Economy & v3 Persistent Save/Load (with v1/v2 migration)
  const missions = create5kmMissionAndSaveSystem({
    locate(m) {
      if (m.vehicleId && fleet.getActiveVehicle()?.id !== m.vehicleId)
        return fleet.vehicles.find(v=>v.id===m.vehicleId)?.root.position;
      if (m.targetNpcId) return npcs5km.npcs.find(n=>n.id===m.targetNpcId)?.root.position;
    },
    onObjectiveComplete: (done, next) => {
      audio5km.objectiveComplete();
      notify(
        next
          ? `Objective Complete: ${done.title} (+${done.rewardCredits} CR) · Next: ${next.title}`
          : `Objective Complete: ${done.title} (+${done.rewardCredits} CR) · All contracts complete!`,
      );
      missions.saveGame({ playerState: player5km.state, fleet, sunHour });
    },
    onDistrictDiscovered: (distId) => {
      const d = WORLD_CONFIG.districts.find((x) => x.id === distId);
      if (d) notify(`Discovered ${d.name} (+75 CR)`);
    },
  });

  // Developer-only wireframe overlay (SE legacy block + ferry routes; hidden by default, 'O' toggles)
  const overlayGroup = new THREE.Group();
  overlayGroup.name = 'FiveKmDebugOverlay';
  overlayGroup.visible = false;
  scene.add(overlayGroup);

  const lMin = map5kmToWorld(LEGACY_BOUNDS.minE, LEGACY_BOUNDS.maxN);
  const lMax = map5kmToWorld(LEGACY_BOUNDS.maxE, LEGACY_BOUNDS.minN);
  const legacyBoxPts = [
    new THREE.Vector3(lMin.x, 4, lMin.z),
    new THREE.Vector3(lMax.x, 4, lMin.z),
    new THREE.Vector3(lMax.x, 4, lMax.z),
    new THREE.Vector3(lMin.x, 4, lMax.z),
    new THREE.Vector3(lMin.x, 4, lMin.z),
  ];
  overlayGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(legacyBoxPts),
      new THREE.LineBasicMaterial({ color: '#ffd166' }),
    ),
  );
  for (const r of FERRIES_DATA.planned5km.routes) {
    const pts = r.waypoints.map(([E, N]) => {
      const w = map5kmToWorld(E, N);
      return new THREE.Vector3(w.x, 3, w.z);
    });
    overlayGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#c8f5ff' }),
      ),
    );
  }

  // Render high-resolution 5 km World Map Base Canvas (for interactive zoom/pan/waypoint Map Modal & dev minimap)
  const baseMapCanvas = document.createElement('canvas');
  baseMapCanvas.width = baseMapCanvas.height = 512;
  const mctx = baseMapCanvas.getContext('2d');
  const mimg = mctx.createImageData(512, 512);
  for (let py = 0; py < 512; py++) {
    const N = (1 - py / 511) * WORLD_5KM;
    for (let px = 0; px < 512; px++) {
      const E = (px / 511) * WORLD_5KM;
      const w = map5kmToWorld(E, N);
      const s = sampleTerrain5km(w.x, w.z);
      let r, g, b;
      if (s.biome === 'sea') {
        const shallow = Math.max(0, Math.min(1, 1 + s.y / 14));
        r = 16 + shallow * 54;
        g = 94 + shallow * 116;
        b = 148 + shallow * 68;
      } else if (s.biome === 'salt_flats') { r = 236; g = 216; b = 222; }
      else if (s.biome === 'quarry') { r = 198; g = 102; b = 62; }
      else if (s.biome === 'mountain') { r = 198; g = 196; b = 194; }
      else if (s.biome === 'olive_valley' || s.biome === 'oasis') { r = 112; g = 152; b = 78; }
      else if (s.biome === 'downtown') { r = 198; g = 194; b = 186; }
      else if (s.biome === 'old_town') { r = 214; g = 134; b = 96; }
      else if (s.biome === 'solar_basin') { r = 74; g = 108; b = 158; }
      else if (s.biome === 'wind_mesa') { r = 204; g = 178; b = 122; }
      else { r = 184; g = 164; b = 114; }
      const shade = 0.86 + Math.min(0.28, Math.max(0, s.y) / 260);
      const idx = (py * 512 + px) * 4;
      mimg.data[idx] = Math.min(255, r * shade);
      mimg.data[idx + 1] = Math.min(255, g * shade);
      mimg.data[idx + 2] = Math.min(255, b * shade);
      mimg.data[idx + 3] = 255;
    }
  }
  mctx.putImageData(mimg, 0, 0);
  draw5kmConnectionsOnCanvas(mctx, 512);
  draw5kmHarborOnCanvas(mctx, 512);
  draw5kmOldTownOnCanvas(mctx, 512);
  draw5kmOasisOnCanvas(mctx, 512);
  draw5kmDowntownOnCanvas(mctx, 512);
  draw5kmCanyonOnCanvas(mctx, 512);
  draw5kmQuarryOnCanvas(mctx, 512);
  draw5kmLighthouseOnCanvas(mctx, 512);
  draw5kmWindMesaOnCanvas(mctx, 512);
  draw5kmSaltFlatsOnCanvas(mctx, 512);
  draw5kmOliveValleysOnCanvas(mctx, 512);
  draw5kmSolarBasinOnCanvas(mctx, 512);
  draw5kmObservatoryOnCanvas(mctx, 512);
  draw5kmRoadsOnCanvas(mctx, 512);

  // Draw district anchor dots & labels on base map
  mctx.font = 'bold 10px -apple-system, sans-serif';
  for (const d of WORLD_CONFIG.districts) {
    const u = (d.anchorKm[0] / 5) * 512;
    const v = (1 - d.anchorKm[1] / 5) * 512;
    mctx.fillStyle = '#132f36';
    mctx.strokeStyle = '#fff3d6';
    mctx.lineWidth = 2;
    mctx.beginPath();
    mctx.arc(u, v, 4, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }

  const modalView = createMapViewport(WORLD_5KM, { minZoom: 1, maxZoom: 8 });
  const mapCanvases = [...document.querySelectorAll('[data-world-map]')];
  for (const c of mapCanvases) {
    c.width = c.height = 512;
    c.getContext('2d').drawImage(baseMapCanvas, 0, 0);
  }

  // Graphics quality applicator (actually changes shadow map, draw distance, foliage & DPR — Audit #14 & #15!)
  function applyGraphicsQuality(qName) {
    if (!Object.hasOwn(profiles, qName)) return;
    currentQuality = qName;
    Object.assign(graphics, profiles[qName]);
    try { localStorage.setItem('aurelia.quality', qName); } catch {}
    const shadow = lighting.sun.shadow;
    if (shadow.mapSize.x !== shadowSize()) {
      shadow.mapSize.setScalar(shadowSize());
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
    autoRes.reset();
    resize();
    const qSel = document.getElementById('quality');
    if (qSel) qSel.value = qName;
  }

  function setSunHour(h) {
    sunHour = THREE.MathUtils.clamp(Number(h), 5.5, 22.5);
    const label = lighting.updateTimeOfDay(sunHour);
    const todSlider = document.getElementById('tod-slider');
    const todLabel = document.getElementById('tod-label');
    if (todSlider) todSlider.value = String(sunHour);
    if (todLabel) todLabel.textContent = label;
  }

  // Map Modal with fixed zoomAt, drag panning, Shift-click waypoint & simulation pause (Audits #8, #9, #10, #11!)
  const mapModal = document.getElementById('map-modal');
  const toggleMapBtn = document.getElementById('toggle-map');
  const closeMapBtn = document.getElementById('close-map');
  const zoomLabel = document.getElementById('map-zoom-label');
  const zoomInBtn = document.getElementById('map-zoom-in');
  const zoomOutBtn = document.getElementById('map-zoom-out');
  const zoomResetBtn = document.getElementById('map-zoom-reset');
  const modalCanvas = mapModal?.querySelector('[data-world-map]');

  let mapOpen = false;
  const keysHeld = {
    forward: false,
    back: false,
    left: false,
    right: false,
    sprint: false,
    slow: false,
    strafe: false,
    jump: false,
    handbrake: false,
  };

  let menuPaused = false;
  let lifePaused = false;
  const isSimPaused = () => mapOpen || menuPaused || lifePaused;

  function redrawModalMap() {
    if (!modalCanvas) return;
    const ctx = modalCanvas.getContext('2d');
    const st = modalView.state();
    const sz = modalCanvas.width;
    ctx.clearRect(0, 0, sz, sz);

    // Draw zoomed/panned sub-rectangle from baseMapCanvas (using exact modalView.state().left / top / span)
    const sx = (st.left / WORLD_5KM) * sz;
    const sy = (st.top / WORLD_5KM) * sz;
    const sSpan = (st.span / WORLD_5KM) * sz;
    ctx.drawImage(baseMapCanvas, sx, sy, sSpan, sSpan, 0, 0, sz, sz);

    // Draw active objective / Shift-click waypoint pin
    const marker = missions.getActiveMarkerWorld();
    if (marker) {
      const [mu, mv] = modalView.mapToUv(marker.E, marker.N);
      if (mu >= 0 && mu <= 1 && mv >= 0 && mv <= 1) {
        ctx.fillStyle = marker.kind === 'waypoint' ? '#ff6b6b' : '#ffd166';
        ctx.strokeStyle = '#111';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(mu * sz, mv * sz, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Draw live player / camera arrow
    const refX = player5km.state.active ? player5km.state.x : controls.target.x;
    const refZ = player5km.state.active ? player5km.state.z : controls.target.z;
    const { E, N } = worldToMap5km(refX, refZ);
    const [pu, pv] = modalView.mapToUv(E, N);
    if (pu >= 0 && pu <= 1 && pv >= 0 && pv <= 1) {
      ctx.fillStyle = '#48d1b5';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pu * sz, pv * sz, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (zoomLabel) zoomLabel.textContent = `${st.zoom.toFixed(1)}× · ${Math.round(st.span)} m`;
  }

  function setMapOpen(open) {
    if (!mapModal) return;
    mapOpen = !!open;
    if (mapOpen) releaseControls();
    mapModal.classList.toggle('hidden', !mapOpen);
    if (mapOpen) {
      modalCanvas.style.transform = '';
      redrawModalMap();
    }
    if (document.activeElement?.blur) document.activeElement.blur();
  }

  function teleportCameraOrPlayer(E, N) {
    const cE = THREE.MathUtils.clamp(E, 60, WORLD_5KM - 60);
    const cN = THREE.MathUtils.clamp(N, 60, WORLD_5KM - 60);
    if (player5km.state.active) {
      player5km.teleportToEN(cE, cN);
      fleet.preloadNear(player5km.state.x, player5km.state.z);
      npcs5km.preloadNear(player5km.state.x, player5km.state.z);
      syncDevPlayHud();
      return;
    }
    const w = map5kmToWorld(cE, cN);
    const y = Math.max(4, get5kmSurfaceHeight(w.x, w.z));
    controls.target.set(w.x, y + 10, w.z);
    camera.position.set(w.x, y + 145, w.z + 210);
    controls.update();
    terrain.update(controls.target.x, controls.target.z);
    lighting.updateShadowFocus(controls.target);
  }

  if (toggleMapBtn) toggleMapBtn.onclick = () => setMapOpen(!mapOpen);
  if (closeMapBtn) closeMapBtn.onclick = () => setMapOpen(false);
  if (zoomInBtn) zoomInBtn.onclick = () => { modalView.zoomAt(1.4, 0.5, 0.5); redrawModalMap(); };
  if (zoomOutBtn) zoomOutBtn.onclick = () => { modalView.zoomAt(1 / 1.4, 0.5, 0.5); redrawModalMap(); };
  if (zoomResetBtn) zoomResetBtn.onclick = () => { modalView.reset(); redrawModalMap(); };

  if (modalCanvas && mapModal) {
    let dragging = false;
    let movedPx = 0;
    let lastX = 0;
    let lastY = 0;

    modalCanvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const rect = modalCanvas.getBoundingClientRect();
        const u = THREE.MathUtils.clamp((ev.clientX - rect.left) / rect.width, 0, 1);
        const v = THREE.MathUtils.clamp((ev.clientY - rect.top) / rect.height, 0, 1);
        modalView.zoomAt(ev.deltaY < 0 ? 1.22 : 1 / 1.22, u, v);
        redrawModalMap();
      },
      { passive: false },
    );

    modalCanvas.addEventListener('pointerdown', (ev) => {
      dragging = true;
      movedPx = 0;
      lastX = ev.clientX;
      lastY = ev.clientY;
      modalCanvas.setPointerCapture?.(ev.pointerId);
    });
    modalCanvas.addEventListener('pointermove', (ev) => {
      if (!dragging) return;
      const rect = modalCanvas.getBoundingClientRect();
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      movedPx += Math.hypot(dx, dy);
      lastX = ev.clientX;
      lastY = ev.clientY;
      modalView.panByUv(dx / rect.width, dy / rect.height);
      redrawModalMap();
    });
    modalCanvas.addEventListener('pointerup', (ev) => {
      if (!dragging) return;
      dragging = false;
      if (movedPx > 6) return; // Was a drag-pan, not a click!
      const rect = modalCanvas.getBoundingClientRect();
      const u = THREE.MathUtils.clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      const v = THREE.MathUtils.clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      const [mapE, mapN] = modalView.uvToMap(u, v);
      if (ev.shiftKey) {
        // Shift-click places custom waypoint on map & compass (Audit #10!)
        missions.setWaypointEN(mapE, mapN);
        redrawModalMap();
        notify(`Waypoint set (${(mapE / 1000).toFixed(2)}km E, ${(mapN / 1000).toFixed(2)}km N)`);
      } else {
        teleportCameraOrPlayer(mapE, mapN);
        setMapOpen(false);
      }
    });
  }

  // Start / Continue Game Handlers
  function startNewGame() {
    if (player5km.state.active) player5km.exitPlay();
    missions.resetNewGame(fleet);
    autosaveTimer=0;
    releaseControls();
    setSunHour(16.8);
    player5km.setCharacterByIndex(6); // C07 Aria · Trail Explorer
    // Start playable opening sequence on foot at sunlit Harbor Settlement facing Matteo (C05) & Harbor 4x4!
    player5km.enterPlay(2285, 920, 'foot', Math.PI * 0.55);
    npcs5km.preloadNear(player5km.state.x, player5km.state.z);
    fleet.preloadNear(player5km.state.x, player5km.state.z);
    syncDevPlayHud();
  }

  function continueGame() {
    const save = missions.loadSave();
    if (!save) return startNewGame();
    missions.applyLoadedSave(save, fleet);
    if (Number.isFinite(save.sunHour)) setSunHour(save.sunHour);
    const charIdx = Math.max(0, ['C01','C02','C03','C04','C05','C06','C07','C08','C09','C10','C11','C12','C13','C14','C15','C16','C17','C18'].indexOf(save.charId));
    player5km.setCharacterByIndex(charIdx);
    player5km.enterPlay(save.E, save.N, save.mode || 'foot', save.yaw || 0, save.vehicleId);
    npcs5km.preloadNear(player5km.state.x, player5km.state.z);
    fleet.preloadNear(player5km.state.x, player5km.state.z);
    notify('Welcome back to Aurelia.');
    syncDevPlayHud();
  }

  // Create Proper AAA Game Interface (Main Menu, Minimal HUD, Pause/Garage/Settings)
  ui = create5kmGameUI({
    isDevMode,
    missions,
    fleet,
    player: player5km,
    audio: audio5km,
    getSunHour: () => sunHour,
    setSunHour,
    getQuality: () => currentQuality,
    setQuality: applyGraphicsQuality,
    getAutoRes: () => autoResEnabled,
    getRecording: () => recording,
    setRecording: (on) => {
      recording = on;
      try { localStorage.setItem('aurelia.recording', String(on)); } catch {}
      applyGraphicsQuality(currentQuality);
    },
    setAutoRes: (on) => {
      autoResEnabled = !!on;
      try { localStorage.setItem('aurelia.auto', String(autoResEnabled)); } catch {}
      autoRes.reset();
      resize();
    },
    onRecover: recoverAndSave,
    onStartNewGame: startNewGame,
    onContinueGame: continueGame,
    onSaveGame: () => missions.saveGame({ playerState: player5km.state, fleet, sunHour }),
    onReturnToMenu: () => {
      player5km.exitPlay();
      setMapOpen(false);
    },
    onPauseChanged: (p) => { menuPaused = !!p; if (p) releaseControls(); },
    onOpenMap: () => setMapOpen(true),
  });

  // Wire developer-mode (?dev=1) legacy controls safely without interfering with normal gameplay
  const liveCoords = document.getElementById('live-coords');
  const presetsEl = document.getElementById('camera-presets');
  const todSlider = document.getElementById('tod-slider');
  const todLabel = document.getElementById('tod-label');
  const meterToggle = document.getElementById('meter-mode');
  const meter = document.getElementById('meter');
  const qualitySel = document.getElementById('quality');
  const autoResCheck = document.getElementById('auto-resolution');
  const togglePlayBtn = document.getElementById('toggle-play');
  const exitPlayBtn = document.getElementById('exit-play');
  const vehicleBtn = document.getElementById('vehicle-action');
  const cruiseBtn = document.getElementById('cruise');
  const prevHeroBtn = document.getElementById('prev-hero');
  const nextHeroBtn = document.getElementById('next-hero');
  const speedoEl = document.getElementById('speedometer');
  const playBar = document.getElementById('play-bar');
  const playHeroName = document.getElementById('play-hero-name');
  const minimapWrap = document.getElementById('minimap-wrap');
  const minimapDot = document.getElementById('minimap-dot');

  const residentSection = document.getElementById('resident-section');
  if (residentSection) residentSection.classList.add('hidden');

  if (qualitySel) {
    if (!qualitySel.querySelector('option[value="ultra"]')) {
      const opt = document.createElement('option');
      opt.value = 'ultra';
      opt.textContent = 'Ultra';
      qualitySel.appendChild(opt);
    }
    qualitySel.value = currentQuality;
    qualitySel.onchange = () => applyGraphicsQuality(qualitySel.value);
  }
  if (autoResCheck) {
    autoResCheck.checked = autoResEnabled;
    autoResCheck.onchange = () => {
      autoResEnabled = autoResCheck.checked;
      try { localStorage.setItem('aurelia.auto', String(autoResEnabled)); } catch {}
      autoRes.reset();
      resize();
    };
  }
  audio5km.bindSliders();

  if (todSlider) todSlider.oninput = () => setSunHour(Number(todSlider.value));
  for (const chip of document.querySelectorAll('[data-tod]')) {
    chip.onclick = () => { chip.blur(); setSunHour(Number(chip.dataset.tod)); };
  }
  const toggleHudBtn = document.getElementById('toggle-hud');
  const hudBody = document.getElementById('hud-body');
  if (toggleHudBtn && hudBody) {
    toggleHudBtn.onclick = () => {
      toggleHudBtn.blur();
      const hidden = hudBody.classList.toggle('hidden');
      toggleHudBtn.textContent = hidden ? '+' : '−';
    };
  }
  const toggleAnimBtn = document.getElementById('toggle-anim');
  if (toggleAnimBtn) {
    toggleAnimBtn.onclick = () => {
      toggleAnimBtn.blur();
      lifePaused = !lifePaused;
      toggleAnimBtn.textContent = lifePaused ? 'Resume Life' : 'Pause Life';
    };
  }
  if (meterToggle && meter) meterToggle.onchange = () => (meter.hidden = !meterToggle.checked);
  if (minimapWrap) {
    minimapWrap.onclick = (ev) => {
      const rect = minimapWrap.getBoundingClientRect();
      const u = THREE.MathUtils.clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      const v = THREE.MathUtils.clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      teleportCameraOrPlayer(u * WORLD_5KM, (1 - v) * WORLD_5KM);
    };
  }

  function syncDevPlayHud() {
    if (!isDevMode) return;
    const on = player5km.state.active;
    playBar?.classList.toggle('hidden', !on);
    if (togglePlayBtn) togglePlayBtn.textContent = on ? 'Exit Play (P)' : 'Play (P)';
    if (!on) return;
    if (playHeroName) playHeroName.textContent = player5km.state.vehicleName || player5km.state.charName;
    if (vehicleBtn) vehicleBtn.textContent = player5km.state.mode === 'foot' ? 'Board / Summon (F)' : 'Exit Ride (F)';
    speedoEl?.classList.toggle('hidden', player5km.state.mode === 'foot');
    if (cruiseBtn) cruiseBtn.setAttribute('aria-pressed', String(!!player5km.state.cruise));
  }

  function togglePlay5km(forceOn = null) {
    const wantOn = forceOn !== null ? !!forceOn : !player5km.state.active;
    if (wantOn) {
      ui.setInMenu(false);
      const { E, N } = worldToMap5km(controls.target.x, controls.target.z);
      const cE = THREE.MathUtils.clamp(E, 60, WORLD_5KM - 60);
      const cN = THREE.MathUtils.clamp(N, 60, WORLD_5KM - 60);
      const nearOverview = Math.hypot(cE - 2500, cN - 2400) < 120 && camera.position.y > 600;
      if (nearOverview) player5km.enterPlay(2285, 920, 'foot', Math.PI * 0.55);
      else player5km.enterPlay(cE, cN, 'foot');
      npcs5km.preloadNear(player5km.state.x, player5km.state.z);
      fleet.preloadNear(player5km.state.x, player5km.state.z);
    } else {
      player5km.exitPlay();
    }
    syncDevPlayHud();
  }

  if (togglePlayBtn) togglePlayBtn.onclick = () => { togglePlayBtn.blur(); togglePlay5km(); };
  if (exitPlayBtn) exitPlayBtn.onclick = () => { exitPlayBtn.blur(); togglePlay5km(false); };
  if (vehicleBtn) vehicleBtn.onclick = () => { vehicleBtn.blur(); player5km.toggleVehicle(); syncDevPlayHud(); };
  if (cruiseBtn) cruiseBtn.onclick = () => { cruiseBtn.blur(); player5km.toggleCruise(); syncDevPlayHud(); };
  if (prevHeroBtn) prevHeroBtn.onclick = () => { prevHeroBtn.blur(); player5km.prevCharacter(); syncDevPlayHud(); };
  if (nextHeroBtn) nextHeroBtn.onclick = () => { nextHeroBtn.blur(); player5km.nextCharacter(); syncDevPlayHud(); };

  // Unified Keyboard Controls (Audit #2 Spacebar fix + Audit #12 e.repeat guard!)
  let contextLost = false;
  function releaseControls() {
    for (const key of Object.keys(keysHeld)) keysHeld[key] = false;
    player5km.state.cruise = false;
  }
  // A held movement key can keep repeating across a focus or modifier
  // change. Only a fresh keydown may restart movement after interruption.
  window.addEventListener('blur', checkpointOnLeave);
  function recoverAndSave() {
    if (!fleet.recoverActive(false)) return;
    player5km.syncVehicle();
    checkpointOnLeave();
  }
  function checkpointOnLeave() {
    releaseControls();
    if (player5km.state.active && !ui.isInMenu())
      missions.saveGame({playerState:player5km.state,fleet,sunHour});
  }
  window.addEventListener('pagehide',checkpointOnLeave);
  window.addEventListener('beforeunload',event=>{
    if (!player5km.state.active || ui.isInMenu()) return;
    checkpointOnLeave();
    event.preventDefault();
    event.returnValue=true;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) checkpointOnLeave();
    else releaseControls();
    clock.getDelta();
    frames = 0;
    lastSample = performance.now();
  });
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    checkpointOnLeave();
    notify('Graphics interrupted. Waiting for the browser to restore the display.');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    optics.invalidate();
    lighting.sun.shadow.map = null;
    lighting.sun.shadow.needsUpdate = true;
    resize();
    clock.getDelta();
    frames = 0;
    lastSample = performance.now();
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    // Escape still belongs to the open dialog when a settings control
    // has keyboard focus. Leave native editing and navigation keys alone.
    if (k === 'escape' && ui.isModalOpen() && !e.repeat) {
      ui.closeModal();
      return;
    }
    if (e.target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
    if (e.metaKey || e.ctrlKey || k === 'meta' || k === 'control') {
      // Cancel the repeat only when the browser delivers it to the page.
      // A deliberate fresh close still gets the native leave confirmation.
      if (player5km.state.active && e.repeat && k === 'w') e.preventDefault();
      if (keysHeld.forward || keysHeld.back || keysHeld.left || keysHeld.right || player5km.state.cruise)
        checkpointOnLeave();
      else releaseControls();
      return;
    }

    // Prevent Spacebar from clicking focused HUD buttons and accidentally exiting gameplay (Audit #2!)
    if (e.code === 'Space' && (player5km.state.active || !ui.isInMenu())) {
      e.preventDefault();
    }

    if (player5km.state.active && e.key.startsWith('Arrow')) e.preventDefault();
    if (e.repeat || document.hidden || contextLost) return;
    if (isSimPaused() && !['escape','g','m'].includes(k)) return;
    if (k === 'w' || e.key === 'ArrowUp') keysHeld.forward = true;
    else if (k === 's' || e.key === 'ArrowDown') keysHeld.back = true;
    else if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = true;
    else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = true;
    else if (k === 'shift') keysHeld.sprint = true;
    else if (k === 'alt') keysHeld.slow = true;
    else if (k === 'q') keysHeld.strafe = true;
    else if (e.code === 'Space') keysHeld.jump = true;
    else if (k === 'x') keysHeld.handbrake = true;

    if (k === 'escape') {
      if (mapOpen) setMapOpen(false);
      else if (!ui.isInMenu()) ui.togglePause();
    } else if (k === 'm' && !ui.isInMenu()) {
      if (ui.isPaused()) ui.closeModal();
      setMapOpen(!mapOpen);
    } else if (k === 'g' && !ui.isInMenu() && !mapOpen) {
      if (ui.isPaused()) ui.closeModal();
      else ui.openGarage();
    } else if (k === 'p' && isDevMode) {
      togglePlay5km();
    } else if (k === 'f' && player5km.state.active && !isSimPaused()) {
      player5km.toggleVehicle();
      syncDevPlayHud();
    } else if (k === 'e' && player5km.state.active && !isSimPaused()) {
      // Talk to nearest NPC (advances opening mission!)
      const npc = !fleet.isDriving() && npcs5km.greetNearest(player5km.group.position);
      if (npc) {
        player5km.triggerGreet();
        missions.handleNpcTalk(npc);
      } else {
        const nearVeh = fleet.findNearestVehicle(player5km.group.position, 7.5);
        if (nearVeh && !fleet.isDriving()) {
          player5km.toggleVehicle();
          syncDevPlayHud();
        }
      }
    } else if (k === 'v' && player5km.state.active && !isSimPaused()) {
      player5km.triggerGreet();
      npcs5km.greetNearest(player5km.group.position);
    } else if (k === 'c' && player5km.state.active && !isSimPaused()) {
      player5km.toggleCruise();
      syncDevPlayHud();
    } else if (k === '[' && player5km.state.active && !isSimPaused()) {
      player5km.prevCharacter();
      syncDevPlayHud();
    } else if (k === ']' && player5km.state.active && !isSimPaused()) {
      player5km.nextCharacter();
      syncDevPlayHud();
    } else if (k === 'l' && fleet.isDriving() && !isSimPaused()) {
      fleet.toggleLowRange();
    } else if (k === '4' && fleet.isDriving() && !isSimPaused()) {
      fleet.toggleAwd();
    } else if (k === 'k' && fleet.isDriving() && !isSimPaused()) {
      fleet.toggleDiffLock();
    } else if (k === 't' && fleet.isDriving() && !isSimPaused()) {
      fleet.toggleWinch();
    } else if (k === 'n' && fleet.isDriving() && !isSimPaused()) {
      const on = fleet.toggleHeadlights();
      notify(on === null ? 'Headlights automatic.' : on ? 'Headlights ON.' : 'Headlights OFF.');
    } else if (k === 'j' && fleet.isDriving() && !isSimPaused()) {
      audio5km.horn();
    } else if (k === 'r' && fleet.isDriving() && !isSimPaused()) {
      recoverAndSave();
    } else if (k === 'h') {
      document.body.classList.toggle('photo');
    } else if (k === 'o' && isDevMode) {
      overlayGroup.visible = !overlayGroup.visible;
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') keysHeld.forward = false;
    else if (k === 's' || e.key === 'ArrowDown') keysHeld.back = false;
    else if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = false;
    else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = false;
    else if (k === 'shift') keysHeld.sprint = false;
    else if (k === 'alt') keysHeld.slow = false;
    else if (k === 'q') keysHeld.strafe = false;
    else if (e.code === 'Space') keysHeld.jump = false;
    else if (k === 'x') keysHeld.handbrake = false;
  });

  // Camera Presets (used by ?dev=1 panel and bench:5km!)
  const allPresets = [
    ...PRESETS_5KM.slice(0, 3),
    { id: 'D01_harbor_quay', label: '1b. Harbor Quay', E: 2155, N: 755, y: 38, tE: 2355, tN: 955, ty: 10 },
    PRESETS_5KM[3],
    { id: 'D02_old_town_piazza', label: '2b. Old Town Steps', E: 2955, N: 1010, y: 42, tE: 2988, tN: 1255, ty: 26 },
    PRESETS_5KM[4],
    { id: 'D03_oasis_bazaar', label: '3b. Oasis Bazaar', E: 2800, N: 1515, y: 36, tE: 2800, tN: 1720, ty: 22 },
    PRESETS_5KM[5],
    { id: 'D04_downtown_plaza', label: '4b. Skybridge Plaza', E: 2700, N: 2395, y: 68, tE: 2700, tN: 2560, ty: 86 },
    PRESETS_5KM[6],
    { id: 'D05_canyon_floor', label: '5b. Canyon Floor', E: 1852, N: 1515, y: 31, tE: 1936, tN: 1790, ty: 38 },
    PRESETS_5KM[7],
    { id: 'D06_quarry_pit', label: '6b. Quarry Pit', E: 745, N: 2215, y: 66, tE: 905, tN: 2565, ty: 54 },
    PRESETS_5KM[8],
    { id: 'D07_lighthouse_headland', label: '7b. Lighthouse Cove', E: 905, N: 285, y: 46, tE: 645, tN: 420, ty: 38 },
    PRESETS_5KM[9],
    { id: 'D08_wind_mesa_ridge', label: '8b. Wind Ridge', E: 3680, N: 1365, y: 112, tE: 3890, tN: 1645, ty: 125 },
    PRESETS_5KM[10],
    { id: 'D09_salt_pans_coast', label: '9b. Salt Pans', E: 3790, N: 2860, y: 42, tE: 4160, tN: 3180, ty: 24 },
    PRESETS_5KM[11],
    { id: 'D10_olive_river_mill', label: '10b. Olive Mill', E: 2815, N: 3885, y: 74, tE: 2630, tN: 4100, ty: 68 },
    PRESETS_5KM[12],
    { id: 'D11_solar_heliostats', label: '11b. Solar Tower', E: 1255, N: 3655, y: 112, tE: 1555, tN: 3935, ty: 122 },
    PRESETS_5KM[13],
    { id: 'D12_observatory_summit', label: '12b. Summit Domes', E: 875, N: 4445, y: 278, tE: 715, tN: 4615, ty: 256 },
  ];

  function jumpToPreset(p) {
    if (player5km.state.active) player5km.exitPlay();
    const pos = map5kmToWorld(p.E, p.N);
    const tgt = map5kmToWorld(p.tE, p.tN);
    camera.position.set(pos.x, p.y, pos.z);
    camera.near = Math.max(0.5, p.y * 0.012);
    camera.updateProjectionMatrix();
    controls.target.set(tgt.x, p.ty, tgt.z);
    controls.update();
    terrain.update(controls.target.x, controls.target.z);
    harbor.update(simTime, camera.position);
    oldTown.update(simTime, camera.position);
    oasis.update(simTime, camera.position);
    downtown.update(simTime, camera.position);
    canyon.update(simTime, camera.position);
    quarry.update(simTime, camera.position);
    lighthouse.update(simTime, camera.position);
    windMesa.update(simTime, camera.position);
    saltFlats.update(simTime, camera.position);
    oliveValleys.update(simTime, camera.position);
    solarBasin.update(simTime, camera.position);
    observatory.update(simTime, camera.position);
    traffic.update(simTime,roadUsers,camera.position);
    lighting.updateShadowFocus(controls.target);
  }

  if (presetsEl) {
    presetsEl.innerHTML = '';
    for (const p of allPresets) {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.textContent = p.label;
      btn.onclick = () => { btn.blur(); jumpToPreset(p); };
      presetsEl.appendChild(btn);
    }
  }

  // The first animation tick loads the harbor. Building an overview ring
  // here would immediately discard most of it on the title flyover.
  const spawnFocus = map5kmToWorld(2285, 920);
  const loader = document.getElementById('loader');
  loader?.classList.add('spawn-ready', 'fade-out');

  const roadUsers = [
    ...fleet.vehicles.filter(v=>v.spec.kind==='land').map(v=>({
      position:v.root.position, halfW:v.spec.halfW,halfL:v.spec.halfL
    })),
    ...npcs5km.npcs.map(n=>n.root),
    {position:player5km.group.position,get visible(){return player5km.state.active && !fleet.isDriving();}}
  ];
  const clock = new THREE.Clock();
  let simTime = 0;
  let frames = 0;
  let lastSample = performance.now();
  let autosaveTimer = 0;
  let resizeNextFrame = false;
  const camDirTmp = new THREE.Vector3();

  function animate() {
    requestAnimationFrame(animate);
    // The loss event can arrive one animation frame after the GL context
    // stops accepting calls. Do not submit a shader program in that gap.
    if (document.hidden || contextLost || renderer.getContext().isContextLost()) return;
    // Allow dt up to 0.1s so fixed-step physics stays consistent even at low FPS (Audit #20!)
    const rawDt = Math.min(clock.getDelta(), 0.1);
    const paused = isSimPaused();
    if (autoResEnabled && player5km.state.active && !paused && autoRes.frame(rawDt * 1000, recording))
      resizeNextFrame = true;
    if (resizeNextFrame) {
      resizeNextFrame = false;
      resize();
    }
    const dt = paused ? 0 : rawDt;
    simTime += dt;

    sea.uniforms.uTime.value = simTime;
    if (!paused) {
      connections.update(simTime);
      traffic.update(simTime, roadUsers,camera.position);
      harbor.update(simTime, camera.position);
      oldTown.update(simTime, camera.position);
      oasis.update(simTime, camera.position);
      downtown.update(simTime, camera.position);
      canyon.update(simTime, camera.position);
      quarry.update(simTime, camera.position);
      lighthouse.update(simTime, camera.position);
      windMesa.update(simTime, camera.position);
      saltFlats.update(simTime, camera.position);
      oliveValleys.update(simTime, camera.position);
      solarBasin.update(simTime, camera.position);
      observatory.update(simTime, camera.position);
    }
    env5km.update(simTime, camera.position, sunHour, graphics.detail);

    // Distance-LOD swap: hide boxy legacy district NPC proxies when close in playable mode so ONLY rigged GLB NPCs appear nearby!
    for (let i = 0; i < legacyNpcProxies.length; i++) {
      const p = legacyNpcProxies[i];
      const hideNear = player5km.state.active && Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 280;
      for (const m of p.meshes) m.visible = !hideNear;
    }

    // Cinematic Main Menu slow scenic flyover over Harbor, Old Town & Mountain Lookout
    if (ui.isInMenu() && !document.body.classList.contains('photo') && !player5km.state.active) {
      const ang = simTime * 0.065;
      const focusW = spawnFocus;
      camera.position.set(
        focusW.x + Math.sin(ang) * 340,
        92 + Math.sin(ang * 1.3) * 16,
        focusW.z + Math.cos(ang) * 340,
      );
      controls.target.set(focusW.x, 18, focusW.z);
      controls.update();
      npcs5km.update(dt, controls.target, null, null, missions.getActiveMission()?.targetNpcId,camera);
      fleet.update(dt, { direction: 0, steer: 0 }, simTime, controls.target, null, sunHour);
    } else if (player5km.state.active) {
      if (!paused) {
        player5km.update(dt, keysHeld, simTime, camera, controls, sunHour);
        const veh = fleet.getActiveVehicle();
        npcs5km.update(dt, player5km.group.position, veh ? null : player5km.group.position, veh ? veh.root.position : null, missions.getActiveMission()?.targetNpcId,camera);
      }

      // District discovery, mission checks, contextual interaction prompt & minimal HUD update
      const { E, N } = worldToMap5km(player5km.state.x, player5km.state.z);
      const distInfo = get5kmDistrictAtEN(E, N);
      if (!paused) {
        missions.update(player5km.state, distInfo.inside ? distInfo.id : null);
        autosaveTimer += dt;
        if (autosaveTimer >= 5) {
          autosaveTimer = 0;
          missions.saveGame({ playerState: player5km.state, fleet, sunHour });
        }
      }

      let prompt = '';
      if (player5km.state.mode === 'foot') {
        const nearNpc = npcs5km.findNearestNpc(player5km.state.x, player5km.state.z, 5.2, player5km.state.y);
        const nearVeh = fleet.findNearestVehicle(player5km.group.position, 7.2);
        if (nearNpc) prompt = `[E] Talk to ${nearNpc.name.split('·')[0].trim()}`;
        else if (nearVeh) prompt = Math.hypot(player5km.state.x-nearVeh.root.position.x,player5km.state.z-nearVeh.root.position.z) <= nearVeh.spec.halfW+2.25
          ? `[F] Board ${nearVeh.name}` : `Approach ${nearVeh.name}`;
      }

      camera.getWorldDirection(camDirTmp);
      const camYaw = Math.atan2(-camDirTmp.x, -camDirTmp.z);
      ui.updateHud({
        cameraYawRad: camYaw,
        playerState: player5km.state,
        districtName: distInfo.inside ? distInfo.name : 'Outskirts · ' + distInfo.name,
        sunHour,
        interactPrompt: prompt,
      });

      // Single shared Web Audio engine update
      const rawAlt = Math.max(0, getRawTerrainHeight5km(player5km.state.x, player5km.state.z));
      audio5km.update(dt, {
        paused,
        mode: player5km.state.mode,
        speed: player5km.state.speed,
        grounded: player5km.state.grounded,
        swimming: player5km.state.swimming,
        surface: player5km.state.surface,
        altitude: player5km.state.y,
        distToSea: rawAlt < 8 ? rawAlt * 25 : 400,
        vehicle: fleet.getActiveVehicle(),
        lowRange: player5km.state.lowRange,
        braking: player5km.state.braking,
      });

      if (isDevMode && speedoEl && player5km.state.mode !== 'foot') {
        speedoEl.textContent = `${Math.round(Math.abs(player5km.state.speed) * 3.6)} km/h`;
      }
    } else {
      if (!paused) {
        const flyFwd = (keysHeld.forward ? 1 : 0) - (keysHeld.back ? 1 : 0);
        const flySide = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
        if (flyFwd !== 0 || flySide !== 0) {
          const flySpeed = (keysHeld.sprint ? 520 : 200) * Math.max(0.5, Math.min(2.5, camera.position.y / 220)) * dt;
          camera.getWorldDirection(camDirTmp);
          camDirTmp.y = 0;
          if (camDirTmp.lengthSq() > 1e-6) camDirTmp.normalize();
          const rx = -camDirTmp.z;
          const rz = camDirTmp.x;
          const dx = (camDirTmp.x * flyFwd + rx * flySide) * flySpeed;
          const dz = (camDirTmp.z * flyFwd + rz * flySide) * flySpeed;
          camera.position.x += dx;
          camera.position.z += dz;
          controls.target.x = THREE.MathUtils.clamp(controls.target.x + dx, -HALF_5KM, HALF_5KM);
          controls.target.z = THREE.MathUtils.clamp(controls.target.z + dz, -HALF_5KM, HALF_5KM);
        }
        controls.update();
        camera.position.x = THREE.MathUtils.clamp(camera.position.x, -3600, 3600);
        camera.position.z = THREE.MathUtils.clamp(camera.position.z, -3600, 3800);
        camera.position.y = THREE.MathUtils.clamp(
          camera.position.y,
          Math.max(2, getTerrainHeight5km(camera.position.x, camera.position.z) + 3),
          7500,
        );
        npcs5km.update(dt, controls.target, null, null);
        fleet.update(dt, { direction: 0, steer: 0 }, simTime, controls.target, null, sunHour);
      }
      audio5km.update(dt, { paused: true, mode: 'free' });
    }

    const desiredNear = player5km.state.active ? 0.35 : Math.max(0.8, camera.position.y * 0.012);
    if (Math.abs(camera.near - desiredNear) > 0.15) {
      camera.near = desiredNear;
      camera.updateProjectionMatrix();
    }
    terrain.update(controls.target.x, controls.target.z, player5km.state.active);
    lighting.updateShadowFocus(controls.target);
    meadow(player5km.state,simTime,graphics.detail);
    places.update(camera,paused ? 0 : dt);
    optics.render(currentQuality,recording,sunHour,simTime,dt,player5km.state);

    if (minimapDot && isDevMode) {
      const refX = player5km.state.active ? player5km.state.x : controls.target.x;
      const refZ = player5km.state.active ? player5km.state.z : controls.target.z;
      const { E, N } = worldToMap5km(refX, refZ);
      minimapDot.style.left = `${THREE.MathUtils.clamp((E / WORLD_5KM) * 100, 1, 99)}%`;
      minimapDot.style.top = `${THREE.MathUtils.clamp((1 - N / WORLD_5KM) * 100, 1, 99)}%`;
    }

    frames++;
    const now = performance.now();
    if (now - lastSample > 1000) {
      const fps = Math.round((1000 * frames) / (now - lastSample));
      // Changing the drawing buffer clears its pixels. Leave this frame
      // intact for presentation and capture until we can draw the next.
      if (autoResEnabled && autoRes.sample(fps)) resizeNextFrame = true;
      if (meter && !meter.hidden) {
        meter.value = `${fps} fps · ${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1e6).toFixed(2)} M tris`;
      }
      if (liveCoords && isDevMode) {
        const refX = player5km.state.active ? player5km.state.x : controls.target.x;
        const refZ = player5km.state.active ? player5km.state.z : controls.target.z;
        const { E, N } = worldToMap5km(refX, refZ);
        const distInfo = get5kmDistrictAtEN(E, N);
        liveCoords.textContent = `${distInfo.name} · ${(E / 1000).toFixed(2)}km E, ${(N / 1000).toFixed(2)}km N · Alt ${Math.round(camera.position.y)}m`;
      }
      frames = 0;
      lastSample = now;
    }
  }
  animate();

  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    resize();
  });

  window.__world5km = {
    jumpToPreset,
    presets: allPresets,
    startNewGame: () => { ui.setInMenu(false); startNewGame(); notify('Walk to Matteo on the Harbor Quay.'); },
    enterPlay: (E, N, mode = 'car', yaw = null) => {
      ui.setInMenu(false);
      player5km.enterPlay(E, N, mode, yaw);
      npcs5km.preloadNear(player5km.state.x, player5km.state.z);
      fleet.preloadNear(player5km.state.x, player5km.state.z);
      syncDevPlayHud();
    },
    exitPlay: () => player5km.exitPlay(),
    teleport: teleportCameraOrPlayer,
    playerState: () => ({ ...player5km.state }),
    inFrame: () => {
      const p=player5km.state;
      const q=new THREE.Vector3(p.x,p.y+.85,p.z).project(camera);
      return Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<=1;
    },
    setCharacter: (idx) => player5km.setCharacterByIndex(idx),
    setSunHour,
    setQuality: applyGraphicsQuality,
    setPhotoMode: (on) => document.body.classList.toggle('photo', !!on),
    setOverlayVisible: (on) => (overlayGroup.visible = !!on),
    openMap: (on = true) => setMapOpen(on),
    togglePause: () => ui.togglePause(),
    isPaused: () => isSimPaused(),
    isInMenu: () => ui.isInMenu(),
    fleet,
    npcs: npcs5km,
    missions,
    collision,
    audio: audio5km,
    places,
    stats: () => ({
      visuals: optics.stats(),
      places: places.stats(),
      contextLost,
      recording,
      shadowSize: lighting.sun.shadow.map?.width,
      pixels: [renderer.domElement.width, renderer.domElement.height],
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      liveChunks: terrain.live.size,
      bounds,
      roadStats,
      connStats,
      trafficStats: traffic.stats(),
      envStats,
      fleetStats: fleet.stats(),
      npcStats: npcs5km.stats(),
      collisionStats: { ...collision.stats(), districtFootprints: districtColliderCount },
      audioContexts: audio5km.getContextCount(),
      harborStats,
      oldTownStats,
      oasisStats,
      downtownStats,
      canyonStats,
      quarryStats,
      lighthouseStats,
      windMesaStats,
      saltFlatsStats,
      oliveValleysStats,
      solarBasinStats,
      observatoryStats,
      modalZoom: modalView.state().zoom,
    }),
  };
}
