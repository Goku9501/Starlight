import { graphics, profiles, adaptiveResolution, pixelRatio } from './quality.js';
import { soundscape } from './soundscape.js';
import { berthHelp } from './harbor.js';
import { tramService } from './transit.js';
import { coastalBirds, landings, ferryStop } from './littoral.js';
import { individualize } from './locals.js';
import { driverRig } from './driver.js';
import { installCabin } from './cabin.js';
import { buildFountain } from './quayside.js';
import { createCitizens } from './citizens.js';
import { createBoarding, playLens } from './boarding.js';
import { plantHill, addHillLandscape } from './hillLandscape.js';
import { damageShaders } from './damage.js';
import { hillDrive, trafficLamps } from './hillDrive.js';
import { grade } from './hillLight.js';
import { grassland } from './groundCover.js';
import { createNature } from './nature.js';
import { addVerges } from './verges.js';
import { createCheckpoint } from './checkpoint.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { createCollisionWorld } from './collision.js';
import { createLocomotion } from './locomotion.js';
import { installWheels } from './wheels.js';
import { createPath, samplePath, seatVehicle } from './routes.js';
import { createChunkedAssetPool, residentDetail, vehicleDetail, updateVisibility } from './lod.js';
import { createChunkManager } from './chunks.js';
import { createChunkedTerrainFromSource } from './terrainChunks.js';
import { getWorldBounds } from './worldData.js';
import { drawMaps } from './cartography.js';
import { createPlayerController } from './player.js';
import { createVehicleSystem, VEHICLE_SPECS } from './vehicles.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  WORLD_SIZE,
  mapToWorld,
  worldToMap,
  getTerrainHeight,
  sampleTerrain,
  build1kmTerrainMesh,
  buildHorizon,
  buildRiverAndCanals,
  createSkyDome,
  createMediterraneanSea,
  createLightingSystem,
} from './terrain.js';
import {
  ROAD_NETWORK,
  SECTOR_PRESETS,
  generatePlanned1kmWorld,
  buildRegionalInfrastructure,
} from './worldDesigner.js';

// ---------------------------------------------------------------------------
// 1. Renderer, Scene, Camera, Controls (tuned for dense 1km × 1km exploration)
// ---------------------------------------------------------------------------
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const sound = soundscape();
const captureMode = document.querySelector('#capture-mode'),
  meter = document.querySelector('#meter'),
  meterToggle = document.querySelector('#meter-mode');
let sampleStart = performance.now(),
  fpsFrames = 0;
const quality = document.querySelector('#quality'),
  automatic = document.querySelector('#auto-resolution'),
  resolution = adaptiveResolution();
try {
  const saved = localStorage.getItem('aurelia.quality');
  if (Object.hasOwn(profiles, saved)) quality.value = saved;
  automatic.checked = localStorage.getItem('aurelia.auto') !== 'false';
} catch {}
Object.assign(graphics, profiles[quality.value]);
function restartMeter() {
  fpsFrames = 0;
  sampleStart = performance.now();
}
function applyQuality() {
  Object.assign(graphics, profiles[quality.value]);
  const shadow = lighting.sun.shadow;
  if (shadow.mapSize.width !== graphics.shadow) {
    shadow.mapSize.setScalar(graphics.shadow);
    shadow.map?.dispose();
    shadow.map = null;
    shadow.needsUpdate = true;
  }
  resolution.reset();
  resizeBuffer();
  restartMeter();
  try {
    localStorage.setItem('aurelia.quality', quality.value);
    localStorage.setItem('aurelia.auto', String(automatic.checked));
  } catch {}
}
captureMode.onchange = automatic.onchange = quality.onchange = applyQuality;
meterToggle.onchange = () => (meter.hidden = !meterToggle.checked);
function resizeBuffer() {
  renderer.setDrawingBufferSize(
    innerWidth,
    innerHeight,
    pixelRatio(devicePixelRatio, innerWidth, innerHeight, captureMode.checked, resolution.scale),
  );
}
resizeBuffer();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.25, 7500);
const initPreset = SECTOR_PRESETS[0];
const initPosW = mapToWorld(...initPreset.mapPos);
const initTgtW = mapToWorld(...initPreset.mapTarget);
camera.position.set(initPosW.x, initPreset.y, initPosW.z);

const worldBounds = getWorldBounds(WORLD_SIZE);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(initTgtW.x, initPreset.ty, initTgtW.z);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.maxPolarAngle = Math.PI * 0.488;
controls.minDistance = 2.0;
controls.maxDistance = worldBounds.orbitMaxDistance;
controls.update();

// ---------------------------------------------------------------------------
// 2. Sky, Aegean Sea, 1km Sculpted Terrain, River/Canals/Salt Pans, Lighting
// ---------------------------------------------------------------------------
const design = generatePlanned1kmWorld();
plantHill(design);
const radar = drawMaps(design, SECTOR_PRESETS);
const sky = createSkyDome();
scene.add(sky.mesh);

const sea = createMediterraneanSea();
scene.add(sea.mesh);

const terrainSource = build1kmTerrainMesh();
const terrainChunks = createChunkedTerrainFromSource(terrainSource);
const terrainMesh = terrainChunks.group;
scene.add(terrainMesh, buildHorizon(terrainSource));

const riverAndCanals = buildRiverAndCanals();
scene.add(riverAndCanals);

const updateHillDrive = hillDrive(scene, sky.uniforms.uMood.value);
const lighting = createLightingSystem(scene, sky.uniforms, sea.uniforms, camera);
lighting.sun.shadow.mapSize.setScalar(graphics.shadow);
const todLabel = document.getElementById('tod-label');
const todSlider = document.getElementById('tod-slider');
todLabel.textContent = lighting.updateTimeOfDay(Number(todSlider.value));
lighting.updateShadowFocus(controls.target);

// ---------------------------------------------------------------------------
// 3. Run the Planned 1km World Designer & Build Regional Infrastructure
// ---------------------------------------------------------------------------

const infra = buildRegionalInfrastructure(design, lighting);
scene.add(infra.group);
const fountain = buildFountain(scene);
const gulls = coastalBirds(scene);
gulls(0);
lighting.updateTimeOfDay(Number(todSlider.value));

// ---------------------------------------------------------------------------
// 4. Parallel GLB Streaming + GPU InstancedMesh Batching
// ---------------------------------------------------------------------------
const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
if (MeshoptDecoder.supported) gltfLoader.setRequestHeader({ 'X-Aurelia-Meshopt': '1' });
const gltfCache = new Map();
const manifestByFile = new Map();
const inspectableObjects = [];

async function loadManifest() {
  try {
    const res = await fetch('./ASSET_MANIFEST.json');
    if (!res.ok) return;
    const data = await res.json();
    for (const entry of [...(data.characters || []), ...(data.environment || [])]) {
      manifestByFile.set('./' + entry.file, entry);
    }
  } catch {
    // Non-fatal
  }
}

const uniqueFiles = new Set([
  ...design.instancesByFile.keys(),
  ...design.vehicleRoutes.map((v) => v.file),
  ...design.boatRoutes.map((b) => b.file),
  ...design.characterRoutes.map((c) => c.file),
]);

const nature = createNature();
const visibility = [
    addVerges(scene, design, nature),
    grassland(scene, terrainSource, design, nature, sky.uniforms.uMood),
    (cam, frustum) => terrainChunks.update(cam, frustum, controls.target),
  ],
  failed = new Set();
if (infra.group.userData.signs?.length) {
  const signs = infra.group.userData.signs;
  const signSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  visibility.push((cam, frustum) => {
    const limit = 135 * graphics.range;
    for (const s of signs) {
      signSphere.center.copy(s.position);
      s.visible = cam.position.distanceTo(signSphere.center) < limit && frustum.intersectsSphere(signSphere);
    }
  });
}
let loadedCount = 0;
const totalUnique = uniqueFiles.size;
const progressFill = document.getElementById('progress-fill');
const loaderCount = document.getElementById('loader-count');
const loaderStatus = document.getElementById('loader-status');

function updateProgress(file) {
  loadedCount++;
  const pct = Math.round((loadedCount / totalUnique) * 100);
  progressFill.style.width = `${pct}%`;
  loaderCount.textContent = `${loadedCount} / ${totalUnique} unique GLBs (${pct}%)`;
  loaderStatus.textContent = failed.size
    ? `${failed.size} asset(s) unavailable`
    : loadedCount < totalUnique
      ? `Loaded ${file.split('/').pop()}`
      : 'Entering Aurelia…';
}

function loadUniqueGLB(file) {
  if (gltfCache.has(file)) return gltfCache.get(file);
  const p = new Promise((resolve, reject) => {
    gltfLoader.load(
      file,
      (gltf) => {
        updateProgress(file);
        resolve(gltf);
      },
      undefined,
      (err) => {
        failed.add(file);
        console.error(`Failed to load ${file}:`, err);
        updateProgress(file);
        reject(err);
      },
    );
  });
  gltfCache.set(file, p);
  return p;
}

// ---------------------------------------------------------------------------
// 5. Animated Entities: 18 Residents (1:1 Scale), Vehicles, Ferries, Wind & Tram
// ---------------------------------------------------------------------------

const pathWalkers = [];
const boatControllers = [];
const characterEntries = new Map();

const physics = createCollisionWorld(infra, riverAndCanals);
const chunkManager = createChunkManager({ physics });
chunkManager.partitionLegacy1km(design.instancesByFile, (file) => {
  const type = file.split('/').at(-1).slice(0, 3);
  return VEHICLE_SPECS[type]?.kind === 'land';
});
// Warm up chunks around the initial camera target so Harbor is ready immediately.
chunkManager.syncAround(initTgtW.x, initTgtW.z, camera.position.y);
visibility.push(
  addHillLandscape(scene, terrainSource, physics, sky.uniforms.uMood, sea.uniforms.uTime, nature),
);
for (const road of ROAD_NETWORK) grade(infra.group.getObjectByName(road.name).material, sky.uniforms.uMood);
const syncChunksAt = (x, z) => chunkManager.syncAround(x, z, camera.position.y);
const player = createPlayerController({
  scene,
  camera,
  controls,
  physics,
  characterRoutes: design.characterRoutes,
  gltfCache,
  onBeforeTeleport: syncChunksAt,
});

const vehicleSystem = createVehicleSystem({
  scene,
  camera,
  controls,
  physics,
  gltfCache,
  onBeforeTeleport: syncChunksAt,
});

function enableShadows(root) {
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

let worldReady = false;
const statsEl = document.getElementById('world-stats');
const resumeButton = document.getElementById('resume-play');
const harbor = (p) => Math.hypot(p.mx - 472, p.my - 186) < 105;
const yieldFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
async function fetchModels(files, concurrency) {
  let cursor = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < files.length) {
      const f = files[cursor++];
      try {
        await loadUniqueGLB(f);
      } catch {
        // Logged above
      }
    }
  });
  await Promise.all(workers);
}

async function populate1kmWorld() {
  resumeButton.disabled = true;
  await loadManifest();
  const near = new Set([
    design.characterRoutes[6].file,
    ...['V02', 'V03', 'V05', 'V06'].map((k) => VEHICLE_SPECS[k].file),
  ]);
  for (const [file, placements] of design.instancesByFile) if (placements.some(harbor)) near.add(file);
  await fetchModels([...near], 6);

  const worldGroup = new THREE.Group();
  worldGroup.name = 'Aurelia1kmInstances';
  scene.add(worldGroup);

  let totalPlaced = 0;
  const parked = [];

  async function install(file, placements) {
    const gltf = await gltfCache.get(file).catch(() => null);
    if (!gltf || !placements.length) return;
    // The quarry buggy and work trucks used to be static scenery. Keep
    // their original placements but register each only once, with the fleet.
    const type = file.split('/').at(-1).slice(0, 3);
    if (VEHICLE_SPECS[type]?.kind === 'land') {
      for (const p of placements) parked.push({ ...p, type, id: 'parked_' + type + '_' + p.mx + '_' + p.my });
      totalPlaced += placements.length;
      return;
    }
    const pool = createChunkedAssetPool(
      file,
      gltf,
      placements.length,
      worldGroup,
      manifestByFile.get(file),
      inspectableObjects,
      nature,
      lighting,
    );
    chunkManager.registerAssetPool(file, pool);
    visibility.push((cam, frustum) => pool.update(cam, frustum));
    totalPlaced += placements.length;
  }

  const registeredFleet = new Set();
  async function attachFleetLOD() {
    for (const v of vehicleSystem.vehicles) {
      if (registeredFleet.has(v)) continue;
      registeredFleet.add(v);
      const gltf = await gltfCache.get(v.spec.file)?.catch(() => null);
      if (!gltf) continue;
      const detailRoot = v.root.children.find((c) => c !== v.marker);
      visibility.push(
        vehicleDetail(v.root, gltf.scene, {
          detailRoot,
          isActive: () => vehicleSystem.getActiveVehicle() === v,
          radius: Math.max(v.spec.halfW, v.spec.halfL) + 1.2,
          switchDist: v.spec.kind === 'water' ? 68 : 48,
          maxRange: v.spec.kind === 'water' ? 480 : 320,
          lighting,
        }),
      );
    }
  }

  for (const [file, placements] of design.instancesByFile)
    if (near.has(file)) await install(file, placements);
  await vehicleSystem.spawnFleet(parked, harbor);
  await attachFleetLOD();
  const playerReady = await player.setCharacterByIndex(6);
  if (playerReady) {
    player.spawnDefault();
    updatePlayUI();
  }
  await Promise.all([
    renderer.compileAsync(scene, camera),
    renderer.compileAsync(damageShaders(vehicleSystem.vehicles), camera, scene),
  ]);
  togglePlayBtn.disabled = !playerReady;
  statsEl.textContent = 'Harbor ready · Streaming districts…';
  document.getElementById('loader').classList.add('spawn-ready');
  animate();

  // The harbor already has its floor, collisions, player and vehicles.
  // Stream outlying assets in small batches, yielding to input between installs.
  const rest = [...uniqueFiles].filter((f) => !near.has(f));
  for (let i = 0; i < rest.length; i += 3) {
    await yieldFrame();
    const files = rest.slice(i, i + 3);
    await fetchModels(files, 3);
    for (const file of files) {
      const placements = design.instancesByFile.get(file);
      if (placements) await install(file, placements);
    }
    statsEl.textContent = loadedCount + ' / ' + totalUnique + ' GLBs · Streaming districts…';
  }
  await vehicleSystem.spawnFleet(parked, (sp) => !harbor(sp));
  await attachFleetLOD();
  for (const vspec of design.vehicleRoutes) {
    await yieldFrame();
    const gltf = await gltfCache.get(vspec.file).catch(() => null);
    if (!gltf) continue;
    const obj = gltf.scene.clone(true);
    obj.scale.setScalar(vspec.scale || 1.0);
    enableShadows(obj);
    worldGroup.add(obj);
    const path = createPath(vspec, getTerrainHeight);
    const p = new THREE.Vector3(),
      d = new THREE.Vector3();
    samplePath(path, 0, p, d);
    obj.position.copy(p);
    obj.rotation.y = Math.atan2(d.x, d.z);
    const road = infra.group.getObjectByName(vspec.district);
    seatVehicle(road, obj.position, obj.rotation);
    const type = vspec.id.slice(0, 3);
    const { halfW, halfL } = VEHICLE_SPECS[type];
    // Traffic shares the same seat/hand solver as the player. Use the
    // lighter resident meshes beyond close range, and park their poses off screen.
    const source = design.characterRoutes[{ V01: 8, V02: 5, V03: 7, V04: 14 }[type]];
    const driver = await gltfCache.get(source.file)?.catch(() => null);
    let pilot;
    if (driver) {
      const avatar = cloneRig(driver.scene),
        parent = new THREE.Group();
      parent.add(avatar);
      const cab = { type, root: obj, speed: vspec.speed, steerAngle: 0, cabin: installCabin(obj, type) };
      const pose = driverRig(avatar, source.id, parent, { reset() {} });
      pose.attach(cab);
      const detail = residentDetail(avatar, obj);
      visibility.push(detail);
      pilot = (dt, turn, speed) => {
        if (!avatar.visible) return;
        cab.steerAngle = THREE.MathUtils.damp(cab.steerAngle, THREE.MathUtils.clamp(turn * 5, -1, 1), 8, dt);
        cab.speed = speed;
        pose.drive(cab, dt);
      };
    }
    pathWalkers.push({
      obj,
      pilot,
      path,
      road,
      speed: vspec.speed,
      dist: 0,
      turnSpeed: 9,
      halfW,
      halfL,
      runningGear: installWheels(obj, type),
      pace: 0,
    });
    trafficLamps(obj, type, lighting);
    visibility.push(
      vehicleDetail(obj, gltf.scene, {
        radius: Math.max(halfW, halfL) + 1.2,
        switchDist: 48,
        maxRange: 340,
        lighting,
      }),
    );
    obj.userData.assetMeta = {
      name: vspec.id,
      district: vspec.district,
      manifest: manifestByFile.get(vspec.file),
    };
    inspectableObjects.push(obj);
    totalPlaced++;
  }

  for (let i = 0; i < design.boatRoutes.length; i++) {
    const bspec = design.boatRoutes[i];
    const gltf = await gltfCache.get(bspec.file).catch(() => null);
    if (!gltf) continue;
    const obj = gltf.scene.clone(true);
    obj.scale.setScalar(bspec.scale || 1.1);
    enableShadows(obj);
    worldGroup.add(obj);
    const path = createPath(bspec, getTerrainHeight, true);
    const p = new THREE.Vector3(),
      d = new THREE.Vector3();
    samplePath(path, 0, p, d);
    obj.position.copy(p);
    obj.rotation.y = bspec.rotY ?? Math.atan2(d.x, d.z);
    boatControllers.push({ obj, path, speed: bspec.speed, dist: i * 45, phase: i * 1.7 });
    visibility.push(
      vehicleDetail(obj, gltf.scene, {
        radius: 4.5,
        switchDist: 65,
        maxRange: 520,
        lighting,
      }),
    );
    obj.userData.assetMeta = {
      name: bspec.id,
      district: bspec.district,
      manifest: manifestByFile.get(bspec.file),
    };
    inspectableObjects.push(obj);
    totalPlaced++;
  }

  // All 18 Residents at true 1:1 human scale!
  for (const cspec of [...design.characterRoutes, ...design.locals]) {
    await yieldFrame();
    const gltf = await gltfCache.get(cspec.file).catch(() => null);
    if (!gltf) continue;
    const root = cloneRig(gltf.scene);
    root.scale.setScalar(1.0);
    enableShadows(root);

    worldGroup.add(root);

    const person = cspec.source ? 18 + Number(cspec.id.slice(5)) : Number(cspec.id.slice(1));
    if (cspec.source) individualize(root, person - 19);
    const pose = createLocomotion(root, cspec.source || cspec.id);
    visibility.push(residentDetail(root));
    const path = createPath(cspec, getTerrainHeight);
    const p = new THREE.Vector3(),
      d = new THREE.Vector3();
    samplePath(path, 0, p, d);
    root.position.copy(p);
    root.rotation.y = Math.atan2(d.x, d.z);
    pathWalkers.push({
      obj: root,
      path,
      speed: cspec.speed,
      dist: 0,
      turnSpeed: 5.5,
      isCharacter: true,
      pose,
      pace: 0,
      rest: 0,
      person,
      nextStop: 3.5 + ((person * 7.27) % 13),
    });
    if (!cspec.source) characterEntries.set(cspec.id, { spec: cspec, obj: root });
    root.userData.assetMeta = {
      name: cspec.name,
      district: `${cspec.district} (Animated)`,
      manifest: manifestByFile.get(cspec.file),
    };
    inspectableObjects.push(root);
    totalPlaced++;
  }

  for (const [id, btn] of charButtons) {
    btn.disabled = !characterEntries.has(id);
    if (btn.disabled) btn.title = 'Model unavailable';
  }

  // Initialize drivable vehicle fleet & third-person playable character
  for (const w of pathWalkers) {
    if (w.isCharacter) physics.track(w.obj, 0.31, 0.31);
    else physics.track(w.obj, w.halfW, w.halfL);
  }
  for (const b of boatControllers) physics.track(b.obj, 1.25, 3.85);
  citizens = createCitizens(pathWalkers, physics, player, vehicleSystem, () => Number(todSlider.value));
  // Two seated local riders use the same skeletons as the pedestrian cast.
  for (const [i, side] of [-1, 1].entries()) {
    const source = design.characterRoutes[i ? 5 : 7];
    const data = await gltfCache.get(source.file)?.catch(() => null);
    if (!data) continue;
    const passenger = cloneRig(data.scene);
    passenger.name = 'Tram rider';
    passenger.rotation.y = -Math.PI * 0.5;
    passenger.position.set(0.86, 1.017 - passenger.getObjectByName('Pelvis').position.y, side * 2.74);
    infra.tramCar.add(passenger);
    const pose = createLocomotion(passenger, source.id);
    pose(0, 0, true, 0, 0, 0, null, 0, { sit: 1 });
    visibility.push(residentDetail(passenger, infra.tramCar));
  }
  if (!playerReady && (await player.setCharacterByIndex(6))) {
    player.spawnDefault();
    updatePlayUI();
    togglePlayBtn.disabled = false;
  }
  worldReady = true;
  resumeButton.disabled = false;
  restartMeter();
  document.getElementById('world-stats').textContent =
    `${totalUnique - failed.size} GLBs · ${totalPlaced.toLocaleString()} objects · ${characterEntries.size} residents` +
    (failed.size ? ` · ${failed.size} failed` : '');
  document.getElementById('loader').classList.add('fade-out');
}

// ---------------------------------------------------------------------------
// 6. Fast Travel, Interactive 1km Minimap Teleport, Follow Resident & HUD
// ---------------------------------------------------------------------------
let activeFollowId = null;
let cameraTween = null;
let lifePaused = false;

const togglePlayBtn = document.getElementById('toggle-play');
const playBar = document.getElementById('play-bar');
const playHeroName = document.getElementById('play-hero-name');
const prevHeroBtn = document.getElementById('prev-hero');
const nextHeroBtn = document.getElementById('next-hero');
const speedoEl = document.getElementById('speedometer');
const vehicleActionBtn = document.getElementById('vehicle-action');
const playKeysHint = document.getElementById('play-keys-hint');
const exitPlayBtn = document.getElementById('exit-play');
togglePlayBtn.disabled = true;

let nearbyVehicle = null;
const notice = document.querySelector('#play-notice');
let noticeTimer;
function notify(message, duration = 3200) {
  clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.classList.remove('hidden');
  if (duration) noticeTimer = setTimeout(() => notice.classList.add('hidden'), duration);
}
const transit = tramService(infra, physics, player, pathWalkers, camera, controls, notify);
const contextHint = document.querySelector('#context-hint');
const checkpoint = createCheckpoint(
  player,
  vehicleSystem,
  notify,
  () =>
    !worldReady ||
    !!boarding.current ||
    transit.riding ||
    (!vehicleSystem.isDriving() && (!player.getInfo().grounded || player.getInfo().sitting)),
);
const boarding = createBoarding({
  scene,
  player,
  fleet: vehicleSystem,
  physics,
  camera,
  controls,
  checkpoint,
  notify,
  onChange() {
    restoreBoom = false;
    keys.clear();
    nearbyVehicle =
      player.isActive() && !vehicleSystem.isDriving() && !boarding.current
        ? vehicleSystem.findNearestVehicle(player.root.position)
        : null;
    updatePlayUI();
  },
});
document.querySelector('#resume-play').addEventListener('click', async () => {
  await checkpoint.resume(() => setPlayMode(true));
  updatePlayUI();
});
let restoreBoom = false;
const boomBeforeCollision = new THREE.Vector3();
let previousPlaying = false;
let previousDriving = false;

function updatePlayUI() {
  const playing = player.isActive();
  const transfer = boarding.current;
  vehicleActionBtn.disabled = !!transfer;
  cruiseButton.disabled = !!transfer;
  if (transfer || !playing) setCruise(false);
  if (transfer) {
    vehicleActionBtn.textContent =
      transfer.phase === 'brake' ? 'Braking…' : transfer.leaving ? 'Getting out…' : 'Boarding…';
    prevHeroBtn.classList.add('hidden');
    nextHeroBtn.classList.add('hidden');
    playKeysHint.textContent = 'R rescue · M map';
    controls.minDistance = 2.4;
    return;
  }
  player.seatDriver(vehicleSystem.getActiveVehicle());
  const driving = vehicleSystem.isDriving();
  const info = player.getInfo();
  const drv = vehicleSystem.getDrivingInfo();

  if (playing) playLens(camera, Number(driving));
  if (playing !== previousPlaying || driving !== previousDriving) {
    keys.clear();
    restoreBoom = false;
    if (playing !== previousPlaying) {
      if (playing) {
        hudBody.dataset.wasCollapsed = String(hudBody.classList.contains('collapsed'));
        inspectorEl.classList.add('hidden');
      }
      const compact = playing || hudBody.dataset.wasCollapsed === 'true';
      hudBody.classList.toggle('collapsed', compact);
      toggleHudBtn.textContent = compact ? '+' : '−';
      toggleHudBtn.title = compact ? 'Expand panel' : 'Collapse panel';
    }
    hudTick = 1;
    if (!playing) {
      camera.fov = 48;
      camera.updateProjectionMatrix();
    }
    previousPlaying = playing;
    previousDriving = driving;
  }
  document.body.classList.toggle('playing', playing);
  checkpoint.sync();
  controls.enablePan = !playing;
  controls.minPolarAngle = playing ? 0.78 : 0;
  togglePlayBtn.classList.toggle('active', playing);
  togglePlayBtn.textContent = playing ? 'Exit Play' : 'Play (P)';
  playBar.classList.toggle('hidden', !playing);

  prevHeroBtn.classList.toggle('hidden', driving);
  nextHeroBtn.classList.toggle('hidden', driving);
  speedoEl.classList.toggle('hidden', !driving);

  if (driving && drv) {
    playHeroName.textContent = drv.name;
    speedoEl.textContent = `${drv.speed < -0.1 ? 'R · ' : ''}${drv.kmh} km/h`;
    vehicleActionBtn.textContent = 'Exit Vehicle (F)';
    vehicleActionBtn.classList.remove('nearby');
    playKeysHint.textContent =
      drv.kind === 'water'
        ? 'Arrows or WASD · Shift full thrust · Space slow · B moor'
        : 'Arrows or WASD · Shift full power · Space brake · X handbrake';
  } else {
    playHeroName.textContent = info.name;
    if (nearbyVehicle) {
      vehicleActionBtn.textContent = `Drive ${nearbyVehicle.spec.name} (F)`;
      vehicleActionBtn.classList.add('nearby');
    } else {
      vehicleActionBtn.textContent = 'Summon Buggy (F)';
      vehicleActionBtn.classList.remove('nearby');
    }
    playKeysHint.textContent = 'WASD or arrows · Shift sprint · Space jump · G greet · M map · R rescue';
  }

  controls.minDistance = driving ? 4.5 : playing ? 2.4 : 2.0;
  controls.maxDistance = driving ? 28 : playing ? 22 : worldBounds.orbitMaxDistance;
  if (playing) {
    for (const btn of presetButtons.values()) btn.classList.remove('active');
    for (const btn of charButtons.values()) btn.classList.remove('active');
  }
}

function drivingHint(car) {
  if (car?.state === 'overturned') return 'Overturned · V to right vehicle';
  if (car?.state === 'airborne')
    return 'Airborne · ' + Math.max(0, car.clearance).toFixed(1) + ' m clearance';
  if (car?.state === 'settling') return 'Vehicle settling';
  if (car?.damage > 0.005)
    return 'Damage ' + Math.round(car.damage * 100) + '% · ' + (car.kmh ? 'Stop to repair' : 'K to repair');
  return '';
}

function toggleDriveVehicle() {
  if (!mapOpen && !transit.riding && !player.getInfo().sitting) boarding.request();
}

function setPlayMode(enable) {
  transit.cancel();
  boarding.cancel();
  if (enable) {
    cameraTween = null;
    activeFollowId = null;
    updateFollowUI();
    chunkManager.syncAround(player.root.position.x, player.root.position.z, camera.position.y);
    if (player.enterPlayMode()) updatePlayUI();
  } else {
    checkpoint.save();
    if (vehicleSystem.isDriving()) {
      const out = vehicleSystem.exitVehicle();
      if (out) player.setWorldPose(out.x, out.y, out.z, out.yaw);
      else {
        vehicleSystem.exitVehicle(true);
        player.spawnDefault();
      }
    }
    player.exitPlayMode();
    updatePlayUI();
  }
}

togglePlayBtn.addEventListener('click', () => setPlayMode(!player.isActive()));
exitPlayBtn.addEventListener('click', () => setPlayMode(false));
vehicleActionBtn.addEventListener('click', () => toggleDriveVehicle());
prevHeroBtn.addEventListener('click', async () => {
  if (!worldReady) return notify('Residents are arriving…');
  await player.prevCharacter();
  updatePlayUI();
});
nextHeroBtn.addEventListener('click', async () => {
  if (!worldReady) return notify('Residents are arriving…');
  await player.nextCharacter();
  updatePlayUI();
});

const presetsContainer = document.getElementById('camera-presets');
const presetButtons = new Map();

function flyToWorld(posVec, tgtVec, presetId = null) {
  if (player.isActive()) setPlayMode(false);
  activeFollowId = null;
  updateFollowUI();
  cameraTween = {
    startPos: camera.position.clone(),
    endPos: posVec.clone(),
    startTarget: controls.target.clone(),
    endTarget: tgtVec.clone(),
    t: 0,
    duration: 1.05,
  };
  for (const [id, btn] of presetButtons) {
    btn.classList.toggle('active', id === presetId);
  }
}

function flyToMapCoord(mx, my, altitudeOffset = 38, preset = null) {
  if (!worldReady && player.isActive()) return notify('Districts are loading…');
  if (player.isActive()) {
    transit.cancel();
    boarding.cancel();
    releaseInput();
    // Camera targets can sit inside towers, fountains or salt ponds. Use
    // surveyed landings for region buttons and clicks on their map pins.
    const site =
      preset ??
      SECTOR_PRESETS.find((p) => p.arrival && Math.hypot(mx - p.mapTarget[0], my - p.mapTarget[1]) < 8);
    if (site && vehicleSystem.getDrivingInfo()?.kind !== 'water') {
      if (vehicleSystem.isDriving() && !site.parking)
        return notify('Leave the vehicle to travel to Lighthouse Isle.');
      [mx, my] = vehicleSystem.isDriving() ? site.parking : site.arrival;
    }
    const ok = vehicleSystem.isDriving()
      ? vehicleSystem.teleportActiveToMap(mx, my)
      : player.teleportToMap(mx, my);
    if (!ok)
      notify(
        vehicleSystem.getDrivingInfo()?.kind === 'water'
          ? 'Choose clear open water for the boat.'
          : 'Choose clear, dry ground on the map.',
      );
    else {
      notice.classList.add('hidden');
      restoreBoom = false;
      checkpoint.save();
    }
    return;
  }
  const w = mapToWorld(mx, my);
  const gy = Math.max(1, getTerrainHeight(w.x, w.z));
  const tgt = new THREE.Vector3(w.x, gy + 3, w.z);
  const pos = new THREE.Vector3(w.x + 32, gy + altitudeOffset, w.z + 44);
  flyToWorld(pos, tgt, null);
}

for (const preset of SECTOR_PRESETS) {
  const btn = document.createElement('button');
  btn.className = 'chip' + (preset.id === 'overview' ? ' active' : '');
  btn.textContent = preset.label;
  btn.addEventListener('click', () => {
    if (player.isActive() && preset.id !== 'overview') {
      flyToMapCoord(...preset.mapTarget, 38, preset);
      return;
    }
    const pw = mapToWorld(...preset.mapPos);
    const tw = mapToWorld(...preset.mapTarget);
    flyToWorld(new THREE.Vector3(pw.x, preset.y, pw.z), new THREE.Vector3(tw.x, preset.ty, tw.z), preset.id);
  });
  presetsContainer.appendChild(btn);
  presetButtons.set(preset.id, btn);
}

const charButtonsEl = document.getElementById('char-buttons');
const stopFollowBtn = document.getElementById('stop-follow');
const charButtons = new Map();

function updateFollowUI() {
  stopFollowBtn.classList.toggle('hidden', !activeFollowId);
  for (const [id, btn] of charButtons) btn.classList.toggle('active', id === activeFollowId);
  if (activeFollowId) {
    for (const btn of presetButtons.values()) btn.classList.remove('active');
  }
}

for (const c of design.characterRoutes) {
  const btn = document.createElement('button');
  btn.className = 'chip';
  btn.textContent = c.id;
  btn.disabled = true;
  btn.title = `${c.name} (${c.district})`;
  btn.addEventListener('click', () => {
    if (player.isActive()) setPlayMode(false);
    cameraTween = null;
    if (activeFollowId === c.id) {
      activeFollowId = null;
    } else {
      activeFollowId = c.id;
      const entry = characterEntries.get(c.id);
      if (entry) {
        const cp = entry.obj.position;
        camera.position.set(cp.x + 5.5, cp.y + 3.2, cp.z + 5.5);
        controls.target.set(cp.x, cp.y + 1.2, cp.z);
      }
    }
    updateFollowUI();
  });
  charButtonsEl.appendChild(btn);
  charButtons.set(c.id, btn);
}

stopFollowBtn.addEventListener('click', () => {
  activeFollowId = null;
  updateFollowUI();
});

function bindMapTeleport(wrapEl, closeModal = false) {
  let dragging = false,
    moved = false,
    lastX = 0,
    lastY = 0;

  if (closeModal) {
    wrapEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const rect = wrapEl.getBoundingClientRect();
        const u = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const v = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0, 1);
        radar.zoomModal(e.deltaY < 0 ? 1.25 : 0.8, u, v);
      },
      { passive: false },
    );
    wrapEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging || !mapOpen) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      moved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      const rect = wrapEl.getBoundingClientRect();
      radar.panModal(dx / rect.width, dy / rect.height);
    });
    window.addEventListener('pointerup', () => {
      dragging = false;
    });
  } else {
    wrapEl.addEventListener(
      'wheel',
      (e) => {
        if (!player.isActive()) return;
        e.preventDefault();
        radar.zoomRadar(e.deltaY < 0 ? 0.8 : 1.25);
      },
      { passive: false },
    );
  }

  wrapEl.addEventListener('click', (e) => {
    if (moved) {
      moved = false;
      return;
    }
    const rect = wrapEl.getBoundingClientRect();
    const u = THREE.MathUtils.clamp((e.clientX - rect.left) / rect.width, 0, 1);
    const v = THREE.MathUtils.clamp((e.clientY - rect.top) / rect.height, 0, 1);
    const [mx, my] = closeModal ? radar.modalPoint(u, v) : radar.point(u, v);
    if (e.shiftKey && player.isActive()) {
      radar.mark(mx, my);
      if (closeModal) setMap(false);
      notify('Destination marked on the radar');
      return;
    }
    flyToMapCoord(mx, my, 42);
    if (closeModal) setMap(false);
  });
}

const mapModal = document.getElementById('map-modal');
bindMapTeleport(document.getElementById('minimap-wrap'), false);
bindMapTeleport(document.getElementById('modal-map-wrap'), true);
document.getElementById('map-zoom-in')?.addEventListener('click', () => radar.zoomModal(1.4));
document.getElementById('map-zoom-out')?.addEventListener('click', () => radar.zoomModal(1 / 1.4));
document.getElementById('map-zoom-reset')?.addEventListener('click', () => radar.resetModal());

const todButtons = document.querySelectorAll('[data-tod]');
function applyTimeOfDay(val) {
  todSlider.value = String(val);
  todLabel.textContent = lighting.updateTimeOfDay(val);
  todButtons.forEach((b) => b.classList.toggle('active', Math.abs(Number(b.dataset.tod) - val) < 0.25));
}
todSlider.addEventListener('input', () => applyTimeOfDay(Number(todSlider.value)));
todButtons.forEach((b) => b.addEventListener('click', () => applyTimeOfDay(Number(b.dataset.tod))));

const toggleHudBtn = document.getElementById('toggle-hud');
const hudBody = document.getElementById('hud-body');
toggleHudBtn.addEventListener('click', () => {
  const collapsed = hudBody.classList.toggle('collapsed');
  toggleHudBtn.title = collapsed ? 'Expand panel' : 'Collapse panel';
  toggleHudBtn.textContent = collapsed ? '+' : '−';
});

const toggleAnimBtn = document.getElementById('toggle-anim');
toggleAnimBtn.addEventListener('click', () => {
  lifePaused = !lifePaused;
  toggleAnimBtn.textContent = lifePaused ? 'Resume Life' : 'Pause Life';
});

const keys = new Set();
// Cruise is separate from the keyboard. A released W or a cancelled browser
// shortcut must never leave a synthetic key latched in the controls.
const cruiseButton = document.querySelector('#cruise');
const ferryButton = document.querySelector('#ferry');
function useFerry() {
  if (!worldReady) return notify('Districts are loading…');
  if (!player.isActive() || boarding.current || vehicleSystem.isDriving() || mapOpen || contextLost) return;
  const i = ferryStop(player.getInfo());
  if (i < 0) return notify('Ferry stops are at West Pier and Lighthouse Isle.');
  const station = landings[1 - i];
  releaseInput();
  if (!player.teleportToMap(station.x, station.n, station.h, station.yaw))
    return notify('Landing busy. Try again in a moment.');
  restoreBoom = false;
  hudTick = 1;
  notify('Arrived at ' + station.name + '.');
  checkpoint.save();
}
ferryButton.addEventListener('click', useFerry);
const cruiseKeys = new Set();
let cruise = false,
  cruiseBrake = false;
function setCruise(on) {
  cruise = on;
  cruiseBrake = false;
  cruiseButton.setAttribute('aria-pressed', String(on));
  cruiseButton.textContent = on ? 'Stop (C)' : 'Cruise (C)';
}
function toggleCruise() {
  if (!player.isActive() || boarding.current || mapOpen || contextLost) return;
  setCruise(!cruise);
  cruiseBrake = !cruise && vehicleSystem.isDriving();
}
function playInput() {
  if (cruiseBrake) {
    if (
      keys.has('w') ||
      keys.has('s') ||
      keys.has('arrowup') ||
      keys.has('arrowdown') ||
      Math.abs(vehicleSystem.getActiveVehicle()?.speed || 0) < 0.05
    )
      cruiseBrake = false;
    else {
      cruiseKeys.clear();
      cruiseKeys.add(' ');
      return cruiseKeys;
    }
  }
  if (!cruise) return keys;
  cruiseKeys.clear();
  for (const k of keys) cruiseKeys.add(k);
  cruiseKeys.add('arrowup');
  if (vehicleSystem.isDriving()) cruiseKeys.add('cruise');
  return cruiseKeys;
}
cruiseButton.addEventListener('click', toggleCruise);

let mapOpen = false;
function releaseInput() {
  setCruise(false);
  keys.clear();
  player.cancelJump();
  vehicleSystem.stopVehicle();
  checkpoint.save();
}
function setMap(open) {
  mapOpen = open;
  mapModal.classList.toggle('hidden', !open);
  controls.enabled = !open;
  releaseInput();
}
document.getElementById('toggle-map').addEventListener('click', () => setMap(true));
document.getElementById('close-map').addEventListener('click', () => setMap(false));
mapModal.addEventListener('click', (e) => {
  if (e.target === mapModal) setMap(false);
});
window.addEventListener('blur', releaseInput);
window.addEventListener('beforeunload', releaseInput);
document.addEventListener('visibilitychange', () => {
  restartMeter();
  if (document.hidden) releaseInput();
});
let contextLost = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  releaseInput();
  notify('Graphics interrupted. Waiting for recovery. If needed, reload and select Resume.', 0);
});
renderer.domElement.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  restartMeter();
  notify('Graphics restored.');
});
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (e.target === quality && (k.startsWith('arrow') || k === ' ')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) {
    if (player.isActive() && !e.repeat) {
      const heldForward = keys.has('w') || k === 'w';
      releaseInput();
      if (heldForward) notify('Release W before using shortcuts. Use ↑ or C for hands-free movement.');
    }
    keys.clear();
    return;
  }
  if (player.isActive() && (k.startsWith('arrow') || k === ' ')) e.preventDefault();
  if (e.repeat || contextLost) return;
  if (!worldReady && ['[', ']', 'g', 'b', 't'].includes(k)) return notify('Districts are loading…');
  if (k === 'm' || (mapOpen && k === 'escape')) return setMap(!mapOpen);
  if (mapOpen) return;
  if (k === 'h') return document.body.classList.toggle('photo');
  if (k === 'j' && vehicleSystem.isDriving()) return sound.horn();
  if ((transit.riding || boarding.current) && !['r', 'p', 'escape'].includes(k)) return;
  if (e.target.type === 'range' && !player.isActive() && k.startsWith('arrow')) return;
  if (player.isActive() && vehicleSystem.getDrivingInfo()?.kind === 'water' && k === 'b') {
    setCruise(false);
    return notify(vehicleSystem.moor());
  }
  if (player.isActive() && !vehicleSystem.isDriving() && k === 'e' && player.climbOut()) {
    releaseInput();
    return;
  }
  if (player.getInfo().climbing && !['r', 'p', 'escape'].includes(k)) return;
  if (player.isActive() && !vehicleSystem.isDriving() && k === 'b') {
    if (lifePaused) return notify('Resume Life to run the tram.');
    if (transit.request()) {
      releaseInput();
      checkpoint.sync();
    } else notify('Board at a Teal Line platform.');
    return;
  }
  if (player.isActive() && !vehicleSystem.isDriving() && k === 'e' && player.bench()) {
    releaseInput();
    return;
  }
  if (player.getInfo().sitting && ['f', ' ', '[', ']', 'c'].includes(k)) {
    player.bench();
    return;
  }
  if (player.isActive() && k === 't') return useFerry();
  if (player.isActive() && !vehicleSystem.isDriving() && k === 'g') {
    const resident = citizens.greet();
    if (resident) sound.greet();
    notify(resident ? resident + ' greets you.' : 'Stand near someone on the sidewalk to say hello.', 1900);
    return;
  }
  if ((k === 'v' || k === 'k') && vehicleSystem.getActiveVehicle()?.runningGear) {
    setCruise(false);
    return notify(vehicleSystem.service(k));
  }
  if (player.isActive() && k === 'c') return toggleCruise();
  if (cruise && ['s', 'w', 'arrowdown', 'arrowup', ' ', 'x', 'r', 'f', 'e', '[', ']'].includes(k))
    setCruise(false);
  keys.add(k);
  if (k === ' ' && player.isActive() && !vehicleSystem.isDriving()) player.triggerJump();
  else if ((k === 'f' || k === 'e') && player.isActive()) toggleDriveVehicle();
  else if (k === 'p' && !togglePlayBtn.disabled) setPlayMode(!player.isActive());
  else if (k === 'r' && player.isActive()) {
    transit.cancel();
    boarding.cancel();
    vehicleSystem.exitVehicle(true);
    player.spawnDefault();
    restoreBoom = false;
    keys.clear();
    updatePlayUI();
    checkpoint.save();
    notify('Back at Harbor Boulevard.');
  } else if (k === '[' && player.isActive() && !vehicleSystem.isDriving()) {
    player.prevCharacter().then(updatePlayUI);
  } else if (k === ']' && player.isActive() && !vehicleSystem.isDriving()) {
    player.nextCharacter().then(updatePlayUI);
  } else if (k === 'escape') {
    mapModal.classList.add('hidden');
    if (player.isActive()) setPlayMode(false);
    activeFollowId = null;
    updateFollowUI();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

// Click-to-Inspect Raycaster
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };
const inspectorEl = document.getElementById('inspector');
const inspTitle = document.getElementById('insp-title');
const inspMeta = document.getElementById('insp-meta');
document.getElementById('insp-close').addEventListener('click', () => inspectorEl.classList.add('hidden'));

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (player.isActive()) return;
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const hits = raycaster.intersectObjects(
    inspectableObjects.filter((o) => o.visible),
    true,
  );
  if (!hits.length) {
    inspectorEl.classList.add('hidden');
    return;
  }
  const hit = hits[0];
  const blockers = raycaster.intersectObjects([terrainMesh, infra.group, riverAndCanals, sea.mesh], true);
  if (blockers.length && blockers[0].distance < hit.distance - 0.015) {
    inspectorEl.classList.add('hidden');
    return;
  }
  let scale = 1;

  let name = 'Asset';
  let district = 'Aurelia';
  let manifest = null;

  if (hit.object.isInstancedMesh && hit.object.userData.instancedMeta) {
    const im = hit.object.userData.instancedMeta;
    name = im.name;
    manifest = im.manifest;
    const pl = im.placements[hit.instanceId];
    if (pl) {
      district = pl.district;
      scale = pl.scale;
    }
  } else {
    let cur = hit.object;
    while (cur && !cur.userData.assetMeta) cur = cur.parent;
    if (!cur) return;
    ({ name, district, manifest } = cur.userData.assetMeta);
    scale = cur.scale.x;
  }

  inspTitle.textContent = name;
  const lines = [`<strong>Sector:</strong> ${district}`];
  if (manifest) {
    const [w, h, d] = manifest.dimensions_m.map((v) => v * scale);
    lines.push(`<strong>Size:</strong> ${w.toFixed(1)} × ${h.toFixed(1)} × ${d.toFixed(1)} m`);
    lines.push(
      `<strong>Mesh:</strong> ${manifest.triangles.toLocaleString()} tris · ${manifest.primitives} draw calls`,
    );
    if (manifest.animations?.length) {
      lines.push(
        `<strong>Rig:</strong> ${manifest.joints.length} joints · ${manifest.animations.join(', ')}`,
      );
    }
  }
  inspMeta.innerHTML = lines.join('<br/>');
  inspectorEl.classList.remove('hidden');
});

// ---------------------------------------------------------------------------
// 7. Animation and camera loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
const tmpPos = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const fwdVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveVec = new THREE.Vector3();
const minimapDot = document.getElementById('minimap-dot');
const liveCoords = document.getElementById('live-coords');
let hudTick = 1,
  lifeTime = 0;
const shoulder = new THREE.Vector3();
const obstructionOrigin = new THREE.Vector3();
const lookDir = new THREE.Vector3(),
  alternateArm = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
function armLength(origin, dir, d) {
  // Sample the same terrain triangles as the renderer, then test walls and rails.
  let clearance = d;
  for (let t = 0.4; t < d; t += 0.3) {
    obstructionOrigin.copy(origin).addScaledVector(dir, t);
    if (obstructionOrigin.y < getTerrainHeight(obstructionOrigin.x, obstructionOrigin.z) + 0.32) {
      clearance = t;
      break;
    }
  }
  shoulder.crossVectors(dir, up).normalize();
  for (const offset of armOffsets) {
    obstructionOrigin.copy(origin).addScaledVector(shoulder, offset);
    clearance = Math.min(clearance, physics.distance(obstructionOrigin, dir, clearance + 0.36) - 0.36);
    if (clearance <= 0) break;
  }
  return Math.max(0.12, clearance);
}
let previousClearance = Infinity;
function constrainFollowCamera(dt = 1 / 60) {
  const origin = controls.target;
  lookDir.subVectors(camera.position, origin);
  const d = lookDir.length();
  lookDir.normalize();
  let clearance = armLength(origin, lookDir, d);
  // A shortened camera pressed against the resident loses the silhouette.
  // Try both shoulders and then the reverse view in tight spaces.
  if (!player.isActive() && clearance < 2.45) {
    const original = cameraSeed.copy(lookDir);
    for (const angle of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
      alternateArm.copy(original).applyAxisAngle(up, angle);
      const length = armLength(origin, alternateArm, Math.max(3, d));
      if (length > clearance) {
        clearance = length;
        lookDir.copy(alternateArm);
      }
      if (clearance >= 2.8) break;
    }
  }
  if (player.isActive()) {
    // Raise the boom over railings and waist-high walls without reversing
    // horizontal movement. Restore the original orbit on the next update.
    boomBeforeCollision.copy(lookDir).multiplyScalar(d);
    if (clearance < Math.min(d, vehicleSystem.isDriving() ? 4.5 : 2.9)) {
      alternateArm.copy(lookDir);
      alternateArm.y = 0;
      alternateArm.normalize();
      for (const pitch of pitches) {
        alternateArm.y = Math.tan(pitch);
        alternateArm.normalize();
        const length = armLength(origin, alternateArm, d);
        if (length > clearance + 0.3) {
          clearance = length;
          lookDir.copy(alternateArm);
        }
        if (clearance >= d - 0.01) break;
        alternateArm.y = 0;
        alternateArm.normalize();
      }
    }
    if (clearance < Math.min(d, vehicleSystem.isDriving() ? 4 : 2.1)) {
      // A wall at the foot of a slope may block every steep rear angle.
      // Sweep to either side, keeping the horizontal heading in the same hemisphere.
      const seed = cameraSeed.copy(lookDir);
      for (const yaw of yaws) {
        alternateArm.copy(seed).applyAxisAngle(up, yaw);
        alternateArm.y = 0;
        alternateArm.normalize();
        alternateArm.y = 0.78;
        alternateArm.normalize();
        const len = armLength(origin, alternateArm, d);
        if (len > clearance + 0.25) {
          clearance = len;
          lookDir.copy(alternateArm);
        }
        if (clearance > d - 0.05) break;
      }
    }
    if (
      Number.isFinite(previousClearance) &&
      clearance > previousClearance &&
      clearance - previousClearance < 9
    ) {
      const eased = THREE.MathUtils.damp(previousClearance, clearance, 9, dt);
      if (clearance - eased > 0.015) clearance = eased;
    }
    previousClearance = clearance;
    restoreBoom =
      boomBeforeCollision.distanceToSquared(alternateArm.copy(lookDir).multiplyScalar(clearance)) > 1e-8;
  }
  if (!player.isActive()) previousClearance = Infinity;
  camera.position.copy(origin).addScaledVector(lookDir, clearance);
  camera.position.y = Math.max(
    camera.position.y,
    Math.max(0, getTerrainHeight(camera.position.x, camera.position.z)) + 1.25,
  );
}

function shortestAngleDiff(cur, tgt) {
  let diff = ((tgt - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// Route followers yield before crossing the hero or the occupied vehicle.
function mustYield(actor, next, halfLength, width) {
  if (!player.isActive()) return false;
  const driven = vehicleSystem.getActiveVehicle();
  const target = driven?.root || player.root;
  const gap = (driven?.spec.halfW ?? 0.36) + width + 0.28;
  if (Math.abs(target.position.y - next.y) > 2.5) return false;
  const dx = target.position.x - next.x,
    dz = target.position.z - next.z;
  const c = Math.cos(actor.obj.rotation.y),
    s = Math.sin(actor.obj.rotation.y);
  const extra = driven ? driven.spec.halfL - driven.spec.halfW : 0;
  const diff = (driven?.yaw ?? 0) - actor.obj.rotation.y;
  return (
    Math.abs(dx * c - dz * s) < gap + extra * Math.abs(Math.sin(diff)) &&
    Math.abs(dx * s + dz * c) < halfLength + gap + extra * Math.abs(Math.cos(diff)) &&
    dx * tmpDir.x + dz * tmpDir.z > 0
  );
}

const junctions = [
  [316, 193],
  [472, 186],
  [825, 345],
  [822, 907],
  [392, 452],
  [544, 580],
];
const cameraSeed = new THREE.Vector3();
const driveStatus = {};
const armOffsets = [0, -0.29, 0.29],
  pitches = [0.62, 0.93, 1.19],
  yaws = [0.68, -0.68, 1.26, -1.26];
let citizens;
function updateStreetLife(dt) {
  citizens?.update(dt);
  for (const w of pathWalkers) {
    if (w.isCharacter) continue;
    // Vary free-flow pace by route distance and limit speed on approaches.
    let speed = w.speed * (0.954 + 0.046 * Math.cos(w.dist * 0.049 + w.halfL));
    const loc = w.obj.position;
    for (const [x, n] of junctions) {
      const r = Math.hypot(x - 500 - loc.x, 500 - n - loc.z);
      if (r > 20) continue;
      speed = Math.min(speed, 4.9 + 0.44 * r);
      const minor = w.obj.userData.assetMeta.district;
      if (r > 5 && r < 13 && (minor === 'Terraced Olive Valley Lane' || minor === 'Quarry Haul Road')) {
        for (const other of pathWalkers)
          if (
            other !== w &&
            other.road &&
            Math.hypot(x - 500 - other.obj.position.x, 500 - n - other.obj.position.z) < 14
          )
            speed = Math.min(speed, Math.max(0, (r - 7) * 1.3));
      }
    }
    if (w.path.bends) {
      const d = w.dist % w.path.total;
      for (const [start, end] of w.path.bends) {
        const gap = Math.max(0, start - d, d - end);
        const approach = Math.min(gap, d + w.path.total - end, start + w.path.total - d);
        speed = Math.min(
          speed,
          THREE.MathUtils.lerp(2.6, w.speed, THREE.MathUtils.smoothstep(approach, 0, 16)),
        );
      }
    }
    const length = w.halfL,
      width = w.halfW;
    const lookahead = 0.5 + (w.pace * w.pace) / 12;
    samplePath(w.path, w.dist + lookahead, tmpPos, tmpDir);
    if (mustYield(w, w.obj.position, length + lookahead, width)) speed = 0;
    // Give a crossing resident time to clear the lane even if the next
    // arrival at the crossing is outside the current collision footprint.
    const ahead = length + Math.max(lookahead, w.pace * 1.35);
    for (const a of pathWalkers) {
      if (!a.isCharacter || a.pace < 0.2) continue;
      const dx = a.obj.position.x - loc.x,
        dz = a.obj.position.z - loc.z;
      const along = dx * tmpDir.x + dz * tmpDir.z;
      if (along < 0 || along > ahead || Math.abs(a.obj.position.y - loc.y) > 1.75) continue;
      const lateral = dx * tmpDir.z - dz * tmpDir.x;
      const closing =
        a.pace * (Math.sin(a.obj.rotation.y) * tmpDir.z - Math.cos(a.obj.rotation.y) * tmpDir.x);
      if (Math.abs(lateral + closing * Math.min(1.4, along / Math.max(1, w.pace))) < width + 0.48)
        speed = Math.min(speed, Math.sqrt(Math.max(0, 10 * (along - length - 1.2))));
    }
    // A pedestrian waiting at the zebra crossing gets priority before
    // they step into the traffic lane.
    if (w.obj.userData.assetMeta.district === 'Harbor Boulevard') {
      const gap = (-28 - w.obj.position.x) * Math.sign(tmpDir.x);
      if (gap > 0 && gap < 19) {
        const waiting = pathWalkers.some(
          (a) =>
            a.isCharacter && Math.abs(a.obj.position.x + 28) < 1.9 && Math.abs(a.obj.position.z - 314) < 5.75,
        );
        if (waiting) speed = Math.min(speed, Math.sqrt(Math.max(0, 9 * (gap - length - 2.4))));
        else speed = Math.min(speed, 5.25 + gap * 0.19);
      }
    }
    if (w.road) {
      // Probe the traffic lane for parked cars, people and other traffic.
      for (let d = length; d <= length + lookahead + 0.3; d += 0.65) {
        samplePath(w.path, w.dist + d, tmpPos, tmpDir);
        if (physics.occupied(tmpPos.x, tmpPos.y, tmpPos.z, width, w.obj)) {
          speed = Math.min(speed, Math.sqrt(Math.max(0, 10 * (d - length - 1.15))));
          break;
        }
      }
    }
    w.pace = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(w.pace, speed, 3.3, dt),
      w.pace - 7 * dt,
      w.pace + 3.5 * dt,
    );
    if (w.pace < 0.015) w.pace = 0;
    samplePath(w.path, w.dist + w.pace * dt, tmpPos, tmpDir);
    const bumper = length - width * 0.3;
    if (
      mustYield(w, tmpPos, length, width) ||
      (w.road &&
        physics.occupied(tmpPos.x + tmpDir.x * bumper, tmpPos.y, tmpPos.z + tmpDir.z * bumper, width, w.obj))
    )
      w.pace = 0;
    if (w.pace > 0) {
      w.dist += w.pace * dt;
      w.obj.position.copy(tmpPos);
    }
    const yaw = Math.atan2(tmpDir.x, tmpDir.z);
    const turn = shortestAngleDiff(w.obj.rotation.y, yaw);
    w.obj.rotation.y += turn * (1 - Math.exp(-w.turnSpeed * dt));
    if (w.road) {
      seatVehicle(w.road, w.obj.position, w.obj.rotation);
      w.pilot?.(dt, turn, w.pace);
      w.runningGear.advance(w.pace * dt, THREE.MathUtils.clamp(turn * 2.8, -0.53, 0.53));
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (document.hidden || contextLost) return;
  const elapsed = clock.elapsedTime;

  if (restoreBoom) {
    camera.position.copy(controls.target).add(boomBeforeCollision);
    restoreBoom = false;
  }
  sea.uniforms.uTime.value = elapsed;

  if (worldReady && !lifePaused && !mapOpen) {
    lifeTime += dt;
    fountain(lifeTime);
    gulls(lifeTime, graphics.effects);

    updateStreetLife(dt);

    for (const b of boatControllers) {
      if (b.speed > 0) {
        samplePath(b.path, b.dist + b.speed * dt, tmpPos, tmpDir);
        if (mustYield(b, tmpPos, 3.85, 1.25)) continue;
        b.dist += b.speed * dt;
        b.obj.position.x = tmpPos.x;
        b.obj.position.z = tmpPos.z;
        const yaw = Math.atan2(tmpDir.x, tmpDir.z);
        b.obj.rotation.y += shortestAngleDiff(b.obj.rotation.y, yaw) * Math.min(1, dt * 2.5);
      }
      b.obj.position.y = -0.28 + Math.sin(lifeTime * 1.5 + b.phase) * 0.09;
      b.obj.rotation.z = Math.sin(lifeTime * 1.15 + b.phase) * 0.035;
      b.obj.rotation.x = Math.cos(lifeTime * 1.35 + b.phase) * 0.022;
    }

    if (infra.updateTurbines) infra.updateTurbines(dt);
    else {
      for (let i = 0; i < infra.turbineRotors.length; i++) {
        infra.turbineRotors[i].rotation.z -= dt * (1.3 + (i % 3) * 0.14);
      }
    }

    if (infra.lighthouseBeam) {
      infra.lighthouseBeam.rotation.y += dt * 0.55;
    }

    transit.step(dt);
  }

  infra.tramCar.userData.aboard = transit.riding;
  if (transit.riding) {
    transit.follow();
    player.root.visible = true;
  } else if (boarding.current) {
    if (!mapOpen) boarding.tick(dt);
  } else {
    const isDriving = vehicleSystem.isDriving();
    const input = playInput();
    if (!isDriving) {
      if (!mapOpen) player.update(dt, input);
      player.root.visible = player.isActive();
    } else {
      player.root.visible = false;
    }
    const nearNow = vehicleSystem.update(
      mapOpen ? 0 : dt,
      input,
      player.root.position,
      player.isActive() && !isDriving,
    );
    if (nearNow !== nearbyVehicle) {
      nearbyVehicle = nearNow;
      if (player.isActive() && !isDriving) updatePlayUI();
    }
    if (isDriving) {
      const drv = vehicleSystem.getDrivingInfo(driveStatus);
      if (drv) {
        const vehicle = vehicleSystem.getActiveVehicle();
        if (cruise && (vehicle.motion.free || vehicle.motion.blockedSign || vehicle.impact > 3))
          setCruise(false);
        player.updateDriver(vehicle, dt);
        player.root.position.set(drv.x, drv.y, drv.z);
        const speedText = `${drv.speed < -0.1 ? 'R · ' : ''}${drv.kmh} km/h`;
        if (speedoEl.textContent !== speedText) speedoEl.textContent = speedText;
      }
    }
  }
  const isDriving = vehicleSystem.isDriving();

  if (cameraTween) {
    cameraTween.t += dt / cameraTween.duration;
    const ease = 1 - Math.pow(1 - Math.min(cameraTween.t, 1), 3);
    camera.position.lerpVectors(cameraTween.startPos, cameraTween.endPos, ease);
    controls.target.lerpVectors(cameraTween.startTarget, cameraTween.endTarget, ease);
    if (cameraTween.t >= 1) cameraTween = null;
  }

  if (activeFollowId && characterEntries.has(activeFollowId)) {
    const cObj = characterEntries.get(activeFollowId).obj;
    const focus = tmpPos.copy(cObj.position).addScaledVector(up, 1.35);
    controls.target.lerp(focus, Math.min(1, dt * 6));
    const behind = tmpDir.set(-Math.sin(cObj.rotation.y) * 5.2, 2.6, -Math.cos(cObj.rotation.y) * 5.2);
    camera.position.lerp(behind.add(cObj.position), Math.min(1, dt * 3.8));
  }

  if (
    !player.isActive() &&
    !activeFollowId &&
    (keys.has('w') || keys.has('s') || keys.has('a') || keys.has('d') || keys.has('q') || keys.has('e'))
  ) {
    cameraTween = null;
    const groundY = Math.max(0, getTerrainHeight(camera.position.x, camera.position.z));
    const agl = Math.max(3, camera.position.y - groundY);
    const baseSpeed = THREE.MathUtils.clamp(agl * 1.1, 14, 160);
    const moveSpeed = (keys.has('shift') ? baseSpeed * 2.4 : baseSpeed) * dt;
    camera.getWorldDirection(fwdVec);
    fwdVec.y = 0;
    fwdVec.normalize();
    rightVec.crossVectors(fwdVec, camera.up).normalize();
    moveVec.set(0, 0, 0);
    if (keys.has('w')) moveVec.add(fwdVec);
    if (keys.has('s')) moveVec.sub(fwdVec);
    if (keys.has('d')) moveVec.add(rightVec);
    if (keys.has('a')) moveVec.sub(rightVec);
    if (keys.has('e')) moveVec.y += 0.85;
    if (keys.has('q')) moveVec.y -= 0.85;
    if (moveVec.lengthSq() > 0) {
      moveVec.normalize().multiplyScalar(moveSpeed);
      camera.position.add(moveVec);
      controls.target.add(moveVec);
    }
  }

  checkpoint.save(false);
  controls.update();
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, worldBounds.cameraMin, worldBounds.cameraMax);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, worldBounds.cameraMin, worldBounds.cameraMax);
  camera.position.y = THREE.MathUtils.clamp(
    camera.position.y,
    Math.max(0, getTerrainHeight(camera.position.x, camera.position.z)) + 1.25,
    worldBounds.cameraMaxY,
  );
  if (player.isActive() || (activeFollowId && characterEntries.has(activeFollowId))) {
    constrainFollowCamera(dt);
  }
  // At roofed landings shorten the near plane instead of hiding the avatar.
  const near = player.isActive()
    ? Math.min(0.21, Math.max(0.045, camera.position.distanceTo(controls.target) * 0.05))
    : 0.25;
  if (Math.abs(camera.near - near) > 0.002) {
    camera.near = near;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(controls.target);
  lighting.updateShadowFocus(controls.target);
  updateHillDrive(vehicleSystem.getActiveVehicle(), dt);
  nature.update(mapOpen ? 0 : dt, player, vehicleSystem.getActiveVehicle());

  hudTick += dt;
  if (hudTick > 0.1) {
    hudTick = 0;
    const hero = player.isActive() ? vehicleSystem.getDrivingInfo(driveStatus) || player.getInfo() : null;
    contextHint.textContent =
      hero && !isDriving && !boarding.current
        ? player.hint() || transit.hint()
        : hero?.kind === 'water' && !boarding.current
          ? berthHelp(vehicleSystem.getActiveVehicle())
          : isDriving && !boarding.current
            ? drivingHint(hero)
            : '';
    for (const button of [vehicleActionBtn, prevHeroBtn, nextHeroBtn, cruiseButton])
      button.disabled = transit.riding || !!boarding.current;
    const pier = hero && !isDriving && !boarding.current ? ferryStop(hero) : -1;
    ferryButton.classList.toggle('hidden', pier < 0);
    if (pier >= 0) ferryButton.textContent = 'Ferry to ' + landings[1 - pier].name + ' (T)';
    radar.update(hero, isDriving, vehicleSystem.vehicles, pathWalkers);
    const { mx, my } = hero || worldToMap(controls.target.x, controls.target.z);
    const u = THREE.MathUtils.clamp(mx / WORLD_SIZE, 0.02, 0.98);
    const v = THREE.MathUtils.clamp(1 - my / WORLD_SIZE, 0.02, 0.98);
    minimapDot.style.left = hero ? '50%' : `${(u * 100).toFixed(1)}%`;
    minimapDot.style.top = hero ? '50%' : `${(v * 100).toFixed(1)}%`;
    minimapDot.style.transform = hero ? `translate(-50%,-50%) rotate(${Math.PI - hero.yaw}rad)` : '';
    const biome =
      Math.hypot(mx - 176, my - 87) < 10
        ? 'island pier'
        : (Math.abs(mx - 448) < 6 || Math.abs(mx - 498) < 6) && my > 157 && my < 173
          ? 'Harbor piers'
          : sampleTerrain(controls.target.x, controls.target.z).biome.replaceAll('_', ' ');
    const label = Math.abs(my - 590) < 9 && mx > 291 && mx < 608 && hero?.y > 31 ? 'Teal Line' : biome;
    liveCoords.textContent = `${label} · ${Math.round(mx)}m E, ${Math.round(my)}m N · Alt ${Math.round(hero?.y ?? camera.position.y)}m`;
  }

  if (isDriving && !boarding.current) {
    const drv = vehicleSystem.getActiveVehicle();
    const target = 58 + 6 * THREE.MathUtils.smoothstep(Math.abs(drv.speed), 6, drv.spec.maxSpeed);
    const fov = THREE.MathUtils.damp(camera.fov, target, 4.3, dt);
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
  sound.update(
    dt,
    player,
    vehicleSystem.getActiveVehicle(),
    boarding.current,
    transit,
    infra.tramCar,
    pathWalkers,
    mapOpen,
  );
  const focusPos = player.isActive()
    ? vehicleSystem.getActiveVehicle()?.root.position || player.root.position
    : controls.target;
  chunkManager.update(focusPos.x, focusPos.z, { cameraY: camera.position.y });
  updateVisibility(camera, visibility);
  renderer.render(scene, camera);
  const now = performance.now();
  fpsFrames++;
  if (now - sampleStart > 1000) {
    if (!meter.hidden)
      meter.value =
        Math.round((1000 * fpsFrames) / (now - sampleStart)) +
        ' fps · ' +
        renderer.info.render.calls +
        ' draws · ' +
        (renderer.info.render.triangles / 1e6).toFixed(2) +
        ' M triangles';
    if (automatic.checked && worldReady && resolution.sample((1000 * fpsFrames) / (now - sampleStart)))
      resizeBuffer();
    fpsFrames = 0;
    sampleStart = now;
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  resizeBuffer();
});

populate1kmWorld().catch((err) => {
  console.error(err);
  document.getElementById('loader').classList.remove('spawn-ready');
  loaderStatus.textContent = 'World setup failed. Reload to retry.';
});
