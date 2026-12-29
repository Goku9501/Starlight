// Live 5 km x 5 km world explorer & Stage T1 terrain preview (?world=5km).
// Renders the 5 km chunked streaming terrain (LOD0-LOD3 + skirts + coarse far mesh),
// 14 km Mediterranean sea with 5 km shore depth map, 5 km sky/fog, 12 district fast-travel
// presets, zoom/pan 5 km map, SE legacy staging footprint marker, and 5 km ferry route arcs.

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
import { createStreamingTerrain } from './terrainChunks.js';
import { sampleTerrain5km, getTerrainHeight5km, build5kmSeaDepthTexture, PRESETS_5KM } from './terrain5km.js';
import {
  init5kmRoadNetwork,
  build5kmRoadNetworkMeshes,
  draw5kmRoadsOnCanvas,
  get5kmRoadStats,
} from './roads5km.js';
import { build5kmConnections, draw5kmConnectionsOnCanvas } from './connections5km.js';
import {
  build5kmHarborDistrict,
  draw5kmHarborOnCanvas,
  createHarbor5kmAudio,
} from './harbor5km.js';
import {
  build5kmOldTownDistrict,
  draw5kmOldTownOnCanvas,
  createOldTown5kmAudio,
} from './oldTown5km.js';
import {
  build5kmOasisDistrict,
  draw5kmOasisOnCanvas,
  createOasis5kmAudio,
} from './oasis5km.js';
import {
  build5kmDowntownDistrict,
  draw5kmDowntownOnCanvas,
  createDowntown5kmAudio,
} from './downtown5km.js';
import {
  build5kmCanyonDistrict,
  draw5kmCanyonOnCanvas,
  createCanyon5kmAudio,
} from './canyon5km.js';
import {
  build5kmQuarryDistrict,
  draw5kmQuarryOnCanvas,
  createQuarry5kmAudio,
} from './quarry5km.js';
import {
  build5kmLighthouseDistrict,
  draw5kmLighthouseOnCanvas,
  createLighthouse5kmAudio,
} from './lighthouse5km.js';
import {
  build5kmWindMesaDistrict,
  draw5kmWindMesaOnCanvas,
  createWindMesa5kmAudio,
} from './windMesa5km.js';
import {
  build5kmSaltFlatsDistrict,
  draw5kmSaltFlatsOnCanvas,
  createSaltFlats5kmAudio,
} from './saltFlats5km.js';
import {
  build5kmOliveValleysDistrict,
  draw5kmOliveValleysOnCanvas,
  createOliveValleys5kmAudio,
} from './oliveValleys5km.js';
import {
  build5kmSolarBasinDistrict,
  draw5kmSolarBasinOnCanvas,
  createSolarBasin5kmAudio,
} from './solarBasin5km.js';
import {
  build5kmObservatoryDistrict,
  draw5kmObservatoryOnCanvas,
  createObservatory5kmAudio,
} from './observatory5km.js';
import { build5kmTraffic } from './traffic5km.js';
import { create5kmPlayController, get5kmDistrictAtEN, get5kmSurfaceHeight } from './play5km.js';
import { graphics, profiles, pixelRatio } from './quality.js';

export function boot5kmWorld() {
  const bounds = getWorldBounds(WORLD_5KM);
  const container = document.getElementById('canvas-container');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(graphics, profiles.high);

  function resize() {
    renderer.setDrawingBufferSize(
      innerWidth,
      innerHeight,
      pixelRatio(devicePixelRatio, innerWidth, innerHeight, false, 1),
    );
  }
  resize();
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.5, 16500);
  const init = PRESETS_5KM[0];
  const initPos = map5kmToWorld(init.E, init.N);
  const initTgt = map5kmToWorld(init.tE, init.tN);
  camera.position.set(initPos.x, init.y, initPos.z);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(initTgt.x, init.ty, initTgt.z);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.minDistance = 8;
  controls.maxDistance = 8500;
  controls.update();

  // Compile 5 km smooth spline road network and register cut-and-fill terrain grading BEFORE terrain build
  init5kmRoadNetwork();
  const roadStats = get5kmRoadStats();

  // Sky, 18 km Sea with baked 5 km shoreline depth map, and Lighting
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

  const lighting = createLightingSystem(scene, sky.uniforms, sea.uniforms, camera);
  lighting.updateTimeOfDay(10.5);
  lighting.updateShadowFocus(controls.target);

  // 5 km Chunked Streaming Terrain (LOD0-LOD3 + skirts + 1-draw 5 km far mesh)
  const detailTex = createTerrainDetailTexture();
  detailTex.repeat.set(14, 14);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: detailTex,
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
  scene.add(roadGroup);

  // 5 km Waterways (River, Oasis Canal, Salt Pans), Elevated Teal Tram, Bridge Arches & Live Ferries
  const connections = build5kmConnections();
  const connStats = connections.stats();
  scene.add(connections.group);

  // Stage D1: District 1 — Turquoise Harbor & Docks (data-driven, LOD proxy, soundscape & NPCs)
  const harbor = build5kmHarborDistrict();
  const harborStats = harbor.stats();
  scene.add(harbor.group);
  const harborAudio = createHarbor5kmAudio();

  // Stage D2: District 2 — Terraced Old Town & Coastal Promenade (dense terracotta houses, Campanile, stairs & NPCs)
  const oldTown = build5kmOldTownDistrict();
  const oldTownStats = oldTown.stats();
  scene.add(oldTown.group);
  const oldTownAudio = createOldTown5kmAudio();

  // Stage D3: District 3 — Oasis Market Valley (circular streets, riads, bazaar stalls, canal bridges, skiffs, palms & NPCs)
  const oasis = build5kmOasisDistrict();
  const oasisStats = oasis.stats();
  scene.add(oasis.group);
  const oasisAudio = createOasis5kmAudio();

  // Stage D4: District 4 — Downtown Skybridge Plaza & Skyscraper Core (16 towers, 10 skybridges, Round Plaza & NPCs)
  const downtown = build5kmDowntownDistrict();
  const downtownStats = downtown.stats();
  scene.add(downtown.group);
  const downtownAudio = createDowntown5kmAudio();

  // Stage D5: District 5 — Canyon Workshop Gorge (3 overhead cableways, 6 gondolas, 2 gantry arches, 18 stilt workshops & NPCs)
  const canyon = build5kmCanyonDistrict();
  const canyonStats = canyon.stats();
  scene.add(canyon.group);
  const canyonAudio = createCanyon5kmAudio();

  // Stage D6: District 6 — Red-Rock Quarry & Stone Aqueduct (18-arch aqueduct, crusher/conveyors, 6 excavators, 6 haul trucks & NPCs)
  const quarry = build5kmQuarryDistrict();
  const quarryStats = quarry.stats();
  scene.add(quarry.group);
  const quarryAudio = createQuarry5kmAudio();

  // Stage D7: District 7 — Lighthouse Islands Archipelago (46 m Lighthouse + rotating beam, 20 cottages, 3 piers, SE footbridge, 14 boats & NPCs)
  const lighthouse = build5kmLighthouseDistrict();
  const lighthouseStats = lighthouse.stats();
  scene.add(lighthouse.group);
  const lighthouseAudio = createLighthouse5kmAudio();

  // Stage D8: District 8 — Wind Mesa Highland Plateau (14 spinning 3-blade wind turbines, control observatory, met mast, lookout & NPCs)
  const windMesa = build5kmWindMesaDistrict();
  const windMesaStats = windMesa.stats();
  scene.add(windMesa.group);
  const windMesaAudio = createWindMesa5kmAudio();

  // Stage D9: District 9 — Salt Flats & Coastal Wind Park (12 salt pyramids, refinery, 10 coastal/offshore turbines, 24 flamingos & NPCs)
  const saltFlats = build5kmSaltFlatsDistrict();
  const saltFlatsStats = saltFlats.stats();
  scene.add(saltFlats.group);
  const saltFlatsAudio = createSaltFlats5kmAudio();

  // Stage D10: District 10 — Olive Valleys & Riverside Mill (28m Parish Campanile, 26 villas, spinning watermill, orchards & NPCs)
  const oliveValleys = build5kmOliveValleysDistrict();
  const oliveValleysStats = oliveValleys.stats();
  scene.add(oliveValleys.group);
  const oliveValleysAudio = createOliveValleys5kmAudio();

  // Stage D11: District 11 — Solar Basin Energy Park (66m Helios Receiver Tower, concentric heliostats, PV arrays, substation & NPCs)
  const solarBasin = build5kmSolarBasinDistrict();
  const solarBasinStats = solarBasin.stats();
  scene.add(solarBasin.group);
  const solarBasinAudio = createSolarBasin5kmAudio();

  // Stage D12: District 12 — Observatory Peak & Radio Array (Grand Zenith Dome, 3 aux domes, 6 steerable radio dishes, campus & NPCs)
  const observatory = build5kmObservatoryDistrict();
  const observatoryStats = observatory.stats();
  scene.add(observatory.group);
  const observatoryAudio = createObservatory5kmAudio();

  // Stage R: 68 Live AI Traffic Vehicles across all 23 spline roads (3 instanced draws) + Playable 5 km Explorer/Roadster/Boat
  const traffic = build5kmTraffic();
  const trafficStats = traffic.stats();
  scene.add(traffic.group);

  const player5km = create5kmPlayController();
  scene.add(player5km.group);

  // Visual markers for the reserved SE Legacy 1 km staging block (4-5 km E, 0-1 km N)
  // and the 3 planned 5 km ferry routes (hidden by default in live play; shown on overview shots or via 'O')
  const overlayGroup = new THREE.Group();
  overlayGroup.name = 'Aurelia5kmPlanOverlay';
  overlayGroup.visible = false;
  const lb = LEGACY_BOUNDS;
  const corners = [
    map5kmToWorld(lb.minE, lb.minN),
    map5kmToWorld(lb.maxE, lb.minN),
    map5kmToWorld(lb.maxE, lb.maxN),
    map5kmToWorld(lb.minE, lb.maxN),
    map5kmToWorld(lb.minE, lb.minN),
  ].map((p) => new THREE.Vector3(p.x, 2.5, p.z));
  overlayGroup.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(corners),
      new THREE.LineBasicMaterial({ color: '#ffd166' }),
    ),
  );
  for (const route of FERRIES_DATA.planned5km.routes) {
    const pts = route.waypoints.map(([E, N]) => {
      const w = map5kmToWorld(E, N);
      return new THREE.Vector3(w.x, 1.8, w.z);
    });
    overlayGroup.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: '#9cf6ff' }),
      ),
    );
  }
  scene.add(overlayGroup);

  // Bake 5 km 2D minimap / modal map canvas
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mapCanvas.height = 500;
  const mctx = mapCanvas.getContext('2d');
  const img = mctx.createImageData(500, 500);
  for (let py = 0; py < 500; py++) {
    const N = WORLD_5KM - (py + 0.5) * 10;
    const wz = HALF_5KM - N;
    for (let px = 0; px < 500; px++) {
      const E = (px + 0.5) * 10;
      const wx = E - HALF_5KM;
      const s = sampleTerrain5km(wx, wz);
      const off = (py * 500 + px) * 4;
      if (s.y <= 0) {
        img.data[off] = 35;
        img.data[off + 1] = 136;
        img.data[off + 2] = 158;
        img.data[off + 3] = 255;
      } else {
        // Convert linear RGB terrain vertex colors back to sRGB for 2D map canvas
        img.data[off] = Math.round(Math.pow(Math.min(1, s.color[0]), 1 / 2.2) * 255);
        img.data[off + 1] = Math.round(Math.pow(Math.min(1, s.color[1]), 1 / 2.2) * 255);
        img.data[off + 2] = Math.round(Math.pow(Math.min(1, s.color[2]), 1 / 2.2) * 255);
        img.data[off + 3] = 255;
      }
    }
  }
  mctx.putImageData(img, 0, 0);
  // Draw 5 km river, canal, tram, ferry routes, spline roads & D01–D04 districts onto map canvas
  draw5kmConnectionsOnCanvas(mctx, 500);
  draw5kmHarborOnCanvas(mctx, 500);
  draw5kmOldTownOnCanvas(mctx, 500);
  draw5kmOasisOnCanvas(mctx, 500);
  draw5kmDowntownOnCanvas(mctx, 500);
  draw5kmCanyonOnCanvas(mctx, 500);
  draw5kmQuarryOnCanvas(mctx, 500);
  draw5kmLighthouseOnCanvas(mctx, 500);
  draw5kmWindMesaOnCanvas(mctx, 500);
  draw5kmSaltFlatsOnCanvas(mctx, 500);
  draw5kmOliveValleysOnCanvas(mctx, 500);
  draw5kmSolarBasinOnCanvas(mctx, 500);
  draw5kmObservatoryOnCanvas(mctx, 500);
  draw5kmRoadsOnCanvas(mctx, 500);
  // Draw district anchor dots on 5 km map
  mctx.fillStyle = '#132f36';
  mctx.strokeStyle = '#fff3d6';
  mctx.lineWidth = 2;
  for (const d of WORLD_CONFIG.districts) {
    const u = (d.anchorKm[0] / 5) * 500;
    const v = (1 - d.anchorKm[1] / 5) * 500;
    mctx.beginPath();
    mctx.arc(u, v, 4, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
  }
  // Draw SE legacy staging block box
  mctx.strokeStyle = '#ffd166';
  mctx.lineWidth = 2;
  mctx.strokeRect(400, 400, 99, 99);

  const modalView = createMapViewport(WORLD_5KM, { minZoom: 1, maxZoom: 8 });
  for (const c of document.querySelectorAll('[data-world-map]')) {
    c.width = c.height = 500;
    c.getContext('2d').drawImage(mapCanvas, 0, 0);
  }

  // Update UI badges, 5 km minimap label, time-of-day chips, play mode & 12 district fast-travel buttons
  document.title = 'Aurelia — 5 km × 5 km Sunlit Mediterranean Open World';
  const brandTitle = document.querySelector('.brand-title');
  if (brandTitle) brandTitle.textContent = 'AURELIA · 5KM × 5KM';
  const panelHeaderSpan = document.querySelector('#hud-panel .panel-header span');
  if (panelHeaderSpan) panelHeaderSpan.textContent = 'World Explorer · 5km';
  const minimapTitle = document.querySelector('#minimap .minimap-header span');
  if (minimapTitle) minimapTitle.textContent = '5km World Radar';
  const residentSection = document.getElementById('resident-section');
  if (residentSection) residentSection.classList.add('hidden');
  const statsEl = document.getElementById('world-stats');
  if (statsEl) {
    const totalNpcs =
      harborStats.npcs +
      oldTownStats.npcs +
      oasisStats.npcs +
      downtownStats.npcs +
      canyonStats.npcs +
      quarryStats.npcs +
      lighthouseStats.npcs +
      windMesaStats.npcs +
      saltFlatsStats.npcs +
      oliveValleysStats.npcs +
      solarBasinStats.npcs +
      observatoryStats.npcs;
    statsEl.textContent = `12 Districts · ${roadStats.totalLengthKm} km Roads · ${trafficStats.totalVehicles} AI Traffic · ${totalNpcs} Residents`;
  }
  const liveCoords = document.getElementById('live-coords');
  const presetsEl = document.getElementById('camera-presets');
  const todSlider = document.getElementById('tod-slider');
  const todLabel = document.getElementById('tod-label');
  if (todSlider && todLabel) {
    todSlider.oninput = () => {
      todLabel.textContent = lighting.updateTimeOfDay(Number(todSlider.value));
    };
  }
  for (const chip of document.querySelectorAll('[data-tod]')) {
    chip.onclick = () => {
      const h = Number(chip.dataset.tod);
      if (todSlider) todSlider.value = String(h);
      if (todLabel) todLabel.textContent = lighting.updateTimeOfDay(h);
    };
  }

  // Interactive HUD controls: HUD collapse, Pause Life, Performance Meter, Minimap click-to-teleport & Full Map Modal
  const toggleHudBtn = document.getElementById('toggle-hud');
  const hudBody = document.getElementById('hud-body');
  if (toggleHudBtn && hudBody) {
    toggleHudBtn.onclick = () => {
      const hidden = hudBody.classList.toggle('hidden');
      toggleHudBtn.textContent = hidden ? '+' : '−';
    };
  }
  let lifePaused = false;
  const toggleAnimBtn = document.getElementById('toggle-anim');
  if (toggleAnimBtn) {
    toggleAnimBtn.onclick = () => {
      lifePaused = !lifePaused;
      toggleAnimBtn.textContent = lifePaused ? 'Resume Life' : 'Pause Life';
    };
  }
  const meterToggle = document.getElementById('meter-mode');
  const meter = document.getElementById('meter');
  if (meterToggle && meter) {
    meterToggle.onchange = () => (meter.hidden = !meterToggle.checked);
  }

  // Playable 5 km Explorer / Roadster / Coastal Boat HUD & Keyboard Wiring
  const playBar = document.getElementById('play-bar');
  const playHeroName = document.getElementById('play-hero-name');
  const prevHeroBtn = document.getElementById('prev-hero');
  const nextHeroBtn = document.getElementById('next-hero');
  const resumePlayBtn = document.getElementById('resume-play');
  const speedoEl = document.getElementById('speedometer');
  const vehicleBtn = document.getElementById('vehicle-action');
  const cruiseBtn = document.getElementById('cruise');
  const exitPlayBtn = document.getElementById('exit-play');
  const togglePlayBtn = document.getElementById('toggle-play');
  const playHintEl = document.getElementById('play-keys-hint');
  const keysHeld = { forward: false, back: false, left: false, right: false, sprint: false, jump: false, handbrake: false };
  const SAVE_5KM_KEY = 'aurelia.5km.checkpoint.v2';

  function load5kmSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_5KM_KEY) || 'null');
      if (raw && raw.version === 2 && Number.isFinite(raw.E) && Number.isFinite(raw.N)) return raw;
    } catch {}
    return null;
  }

  function persist5kmSave() {
    if (!player5km.state.active) return;
    try {
      const { E, N } = worldToMap5km(player5km.state.x, player5km.state.z);
      localStorage.setItem(
        SAVE_5KM_KEY,
        JSON.stringify({
          version: 2,
          E: Math.round(E),
          N: Math.round(N),
          yaw: +player5km.state.yaw.toFixed(3),
          mode: player5km.state.mode,
        }),
      );
    } catch {}
  }

  function syncPlayHud() {
    const on = player5km.state.active;
    playBar?.classList.toggle('hidden', !on);
    if (togglePlayBtn) togglePlayBtn.textContent = on ? 'Exit Play (P)' : 'Play (P)';
    if (resumePlayBtn) {
      const saved = !on ? load5kmSave() : null;
      resumePlayBtn.classList.toggle('hidden', !saved);
      if (saved) {
        const d = get5kmDistrictAtEN(saved.E, saved.N);
        resumePlayBtn.textContent = `Resume 5km · ${d.name}`;
      }
    }
    if (!on) return;
    const mode = player5km.state.mode;
    if (playHeroName) {
      playHeroName.textContent =
        mode === 'car' ? 'Coastal Roadster · 5km' : mode === 'boat' ? 'Coastal Launch · 5km' : 'Aurelia Explorer · On Foot';
    }
    if (vehicleBtn) {
      vehicleBtn.textContent = mode === 'foot' ? 'Drive / Boat (F)' : 'Exit Ride (F)';
    }
    speedoEl?.classList.toggle('hidden', mode === 'foot');
    if (cruiseBtn) cruiseBtn.setAttribute('aria-pressed', String(!!player5km.state.cruise));
    if (playHintEl) {
      playHintEl.textContent =
        mode === 'car'
          ? 'WASD / Arrows: Drive · Shift: Boost · Space: Brake · X: Handbrake · C: Cruise · F / [ ]: Switch · P: Free Cam'
          : mode === 'boat'
            ? 'WASD / Arrows: Sail · Shift: Boost · Space: Brake · C: Cruise · F / [ ]: Switch · P: Free Cam'
            : 'WASD: Walk · Shift: Sprint · Space: Jump · F / [ ]: Summon Roadster or Boat · P: Free Cam';
    }
  }

  function cyclePlayMode(dir = 1) {
    if (!player5km.state.active) return;
    const modes = ['car', 'foot', 'boat'];
    const idx = modes.indexOf(player5km.state.mode);
    const nextMode = modes[(idx + dir + modes.length) % modes.length];
    const { E, N } = worldToMap5km(player5km.state.x, player5km.state.z);
    player5km.teleportToEN(E, N, nextMode);
    syncPlayHud();
  }

  function togglePlay5km(forceOn = null) {
    const wantOn = forceOn !== null ? !!forceOn : !player5km.state.active;
    if (wantOn) {
      const { E, N } = worldToMap5km(controls.target.x, controls.target.z);
      const cE = THREE.MathUtils.clamp(E, 60, WORLD_5KM - 60);
      const cN = THREE.MathUtils.clamp(N, 60, WORLD_5KM - 60);
      // If starting from the default 5 km overview target, place the Roadster cleanly on Downtown Boulevard
      const nearOverview = Math.hypot(cE - 2500, cN - 2400) < 120 && camera.position.y > 600;
      if (nearOverview) {
        player5km.enterPlay(2700, 2190, 'car', Math.PI);
      } else {
        const w = map5kmToWorld(cE, cN);
        const surfY = get5kmSurfaceHeight(w.x, w.z);
        player5km.enterPlay(cE, cN, surfY < 0.4 ? 'boat' : 'car');
      }
    } else {
      persist5kmSave();
      player5km.exitPlay();
    }
    syncPlayHud();
  }

  if (togglePlayBtn) togglePlayBtn.onclick = () => togglePlay5km();
  if (exitPlayBtn) exitPlayBtn.onclick = () => togglePlay5km(false);
  if (prevHeroBtn) prevHeroBtn.onclick = () => cyclePlayMode(-1);
  if (nextHeroBtn) nextHeroBtn.onclick = () => cyclePlayMode(1);
  if (resumePlayBtn) {
    resumePlayBtn.onclick = () => {
      const saved = load5kmSave();
      if (!saved) return;
      player5km.enterPlay(saved.E, saved.N, saved.mode || 'car', saved.yaw);
      syncPlayHud();
    };
  }
  syncPlayHud();
  if (vehicleBtn) {
    vehicleBtn.onclick = () => {
      player5km.toggleVehicle();
      syncPlayHud();
    };
  }
  if (cruiseBtn) {
    cruiseBtn.onclick = () => {
      player5km.toggleCruise();
      syncPlayHud();
    };
  }

  function teleportCameraOrPlayer(E, N) {
    const cE = THREE.MathUtils.clamp(E, 60, WORLD_5KM - 60);
    const cN = THREE.MathUtils.clamp(N, 60, WORLD_5KM - 60);
    if (player5km.state.active) {
      player5km.teleportToEN(cE, cN);
      syncPlayHud();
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

  // Minimap click-to-travel + Full Map zoom/pan modal
  const minimapWrap = document.getElementById('minimap-wrap');
  const minimapDot = document.getElementById('minimap-dot');
  if (minimapWrap) {
    minimapWrap.onclick = (ev) => {
      const rect = minimapWrap.getBoundingClientRect();
      const u = THREE.MathUtils.clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      const v = THREE.MathUtils.clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      teleportCameraOrPlayer(u * WORLD_5KM, (1 - v) * WORLD_5KM);
    };
  }
  const mapModal = document.getElementById('map-modal');
  const toggleMapBtn = document.getElementById('toggle-map');
  const closeMapBtn = document.getElementById('close-map');
  const zoomLabel = document.getElementById('map-zoom-label');
  const zoomInBtn = document.getElementById('map-zoom-in');
  const zoomOutBtn = document.getElementById('map-zoom-out');
  const zoomResetBtn = document.getElementById('map-zoom-reset');
  const modalCanvas = mapModal?.querySelector('[data-world-map]');
  function updateModalZoomUi() {
    const st = modalView.state();
    if (zoomLabel) zoomLabel.textContent = `${st.zoom.toFixed(1)}× · ${Math.round(WORLD_5KM / st.zoom)} m`;
    if (modalCanvas) modalCanvas.style.transform = `scale(${st.zoom})`;
  }
  if (toggleMapBtn && mapModal) {
    toggleMapBtn.onclick = () => {
      mapModal.classList.toggle('hidden');
      updateModalZoomUi();
    };
  }
  if (closeMapBtn && mapModal) closeMapBtn.onclick = () => mapModal.classList.add('hidden');
  if (zoomInBtn) zoomInBtn.onclick = () => { modalView.zoomBy(1.4); updateModalZoomUi(); };
  if (zoomOutBtn) zoomOutBtn.onclick = () => { modalView.zoomBy(1 / 1.4); updateModalZoomUi(); };
  if (zoomResetBtn) zoomResetBtn.onclick = () => { modalView.reset(); updateModalZoomUi(); };
  if (modalCanvas && mapModal) {
    modalCanvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        modalView.zoomBy(ev.deltaY < 0 ? 1.2 : 1 / 1.2);
        updateModalZoomUi();
      },
      { passive: false },
    );
    modalCanvas.onclick = (ev) => {
      const rect = modalCanvas.getBoundingClientRect();
      const u = THREE.MathUtils.clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      const v = THREE.MathUtils.clamp((ev.clientY - rect.top) / rect.height, 0, 1);
      teleportCameraOrPlayer(u * WORLD_5KM, (1 - v) * WORLD_5KM);
      mapModal.classList.add('hidden');
    };
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') keysHeld.forward = true;
    else if (k === 's' || e.key === 'ArrowDown') keysHeld.back = true;
    else if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = true;
    else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = true;
    else if (k === 'shift') keysHeld.sprint = true;
    else if (e.code === 'Space') keysHeld.jump = true;
    else if (k === 'x') keysHeld.handbrake = true;
    else if (k === 'p') togglePlay5km();
    else if (k === 'm' && mapModal) {
      mapModal.classList.toggle('hidden');
      updateModalZoomUi();
    } else if (k === 'escape') {
      if (mapModal && !mapModal.classList.contains('hidden')) mapModal.classList.add('hidden');
      else if (player5km.state.active) togglePlay5km(false);
    } else if (k === 'f' && player5km.state.active) {
      player5km.toggleVehicle();
      syncPlayHud();
    } else if (k === '[' && player5km.state.active) {
      cyclePlayMode(-1);
    } else if (k === ']' && player5km.state.active) {
      cyclePlayMode(1);
    } else if (k === 'c' && player5km.state.active) {
      player5km.toggleCruise();
      syncPlayHud();
    } else if (k === 'h') document.body.classList.toggle('photo');
    else if (k === 'o') overlayGroup.visible = !overlayGroup.visible;
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') keysHeld.forward = false;
    else if (k === 's' || e.key === 'ArrowDown') keysHeld.back = false;
    else if (k === 'a' || e.key === 'ArrowLeft') keysHeld.left = false;
    else if (k === 'd' || e.key === 'ArrowRight') keysHeld.right = false;
    else if (k === 'shift') keysHeld.sprint = false;
    else if (e.code === 'Space') keysHeld.jump = false;
    else if (k === 'x') keysHeld.handbrake = false;
  });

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
    if (player5km.state.active) togglePlay5km(false);
    const pos = map5kmToWorld(p.E, p.N);
    const tgt = map5kmToWorld(p.tE, p.tN);
    camera.position.set(pos.x, p.y, pos.z);
    camera.near = Math.max(0.8, p.y * 0.012);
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
    traffic.update(simTime);
    lighting.updateShadowFocus(controls.target);
  }

  if (presetsEl) {
    presetsEl.innerHTML = '';
    for (const p of allPresets) {
      const btn = document.createElement('button');
      btn.className = 'chip';
      btn.textContent = p.label;
      btn.onclick = () => jumpToPreset(p);
      presetsEl.appendChild(btn);
    }
  }

  // Hide loading overlay immediately once 5 km terrain & far mesh are ready
  terrain.update(controls.target.x, controls.target.z);
  const loader = document.getElementById('loader');
  loader?.classList.add('spawn-ready', 'fade-out');

  const clock = new THREE.Clock();
  let simTime = 0;
  let frames = 0,
    lastSample = performance.now();

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!lifePaused) simTime += dt;
    sea.uniforms.uTime.value = simTime;
    connections.update(simTime);
    traffic.update(simTime);
    harbor.update(simTime, camera.position);
    harborAudio.update(dt, camera.position, simTime);
    oldTown.update(simTime, camera.position);
    oldTownAudio.update(dt, camera.position);
    oasis.update(simTime, camera.position);
    oasisAudio.update(dt, camera.position);
    downtown.update(simTime, camera.position);
    downtownAudio.update(dt, camera.position);
    canyon.update(simTime, camera.position);
    canyonAudio.update(dt, camera.position);
    quarry.update(simTime, camera.position);
    quarryAudio.update(dt, camera.position);
    lighthouse.update(simTime, camera.position);
    lighthouseAudio.update(dt, camera.position, simTime);
    windMesa.update(simTime, camera.position);
    windMesaAudio.update(dt, camera.position, simTime);
    saltFlats.update(simTime, camera.position);
    saltFlatsAudio.update(dt, camera.position, simTime);
    oliveValleys.update(simTime, camera.position);
    oliveValleysAudio.update(dt, camera.position, simTime);
    solarBasin.update(simTime, camera.position);
    solarBasinAudio.update(dt, camera.position);
    observatory.update(simTime, camera.position);
    observatoryAudio.update(dt, camera.position);

    if (player5km.state.active) {
      player5km.update(dt, keysHeld, simTime, camera, controls);
      if (speedoEl && player5km.state.mode !== 'foot') {
        speedoEl.textContent = `${Math.round(Math.abs(player5km.state.speed) * 3.6)} km/h`;
      }
    } else {
      // Free-camera WASD flight across the full 5 km × 5 km world
      const flyFwd = (keysHeld.forward ? 1 : 0) - (keysHeld.back ? 1 : 0);
      const flySide = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0);
      if (flyFwd !== 0 || flySide !== 0) {
        const flySpeed = (keysHeld.sprint ? 520 : 200) * Math.max(0.5, Math.min(2.5, camera.position.y / 220)) * dt;
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        dir.y = 0;
        if (dir.lengthSq() > 1e-6) dir.normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x);
        const dx = (dir.x * flyFwd + right.x * flySide) * flySpeed;
        const dz = (dir.z * flyFwd + right.z * flySide) * flySpeed;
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
    }
    // Scale camera.near cleanly with altitude so high 5 km overviews have zero sea/terrain z-fighting
    const desiredNear = player5km.state.active ? 0.5 : Math.max(0.8, camera.position.y * 0.012);
    if (Math.abs(camera.near - desiredNear) > 0.15) {
      camera.near = desiredNear;
      camera.updateProjectionMatrix();
    }
    terrain.update(controls.target.x, controls.target.z);
    lighting.updateShadowFocus(controls.target);
    renderer.render(scene, camera);

    // Update live 5 km minimap radar dot
    if (minimapDot) {
      const refX = player5km.state.active ? player5km.state.x : controls.target.x;
      const refZ = player5km.state.active ? player5km.state.z : controls.target.z;
      const { E, N } = worldToMap5km(refX, refZ);
      minimapDot.style.left = `${THREE.MathUtils.clamp((E / WORLD_5KM) * 100, 1, 99)}%`;
      minimapDot.style.top = `${THREE.MathUtils.clamp((1 - N / WORLD_5KM) * 100, 1, 99)}%`;
    }

    frames++;
    const now = performance.now();
    if (now - lastSample > 1000) {
      persist5kmSave();
      const fps = Math.round((1000 * frames) / (now - lastSample));
      if (meter && !meter.hidden) {
        meter.value = `${fps} fps · ${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1e6).toFixed(2)} M triangles`;
      }
      if (liveCoords) {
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
    enterPlay: (E, N, mode = 'car', yaw = null) => { player5km.enterPlay(E, N, mode, yaw); syncPlayHud(); },
    exitPlay: () => togglePlay5km(false),
    teleport: teleportCameraOrPlayer,
    playerState: () => ({ ...player5km.state }),
    setPhotoMode: (on) => document.body.classList.toggle('photo', !!on),
    setOverlayVisible: (on) => (overlayGroup.visible = !!on),
    stats: () => ({
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      liveChunks: terrain.live.size,
      bounds,
      roadStats,
      connStats,
      trafficStats,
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
