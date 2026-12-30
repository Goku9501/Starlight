// Phase 11 & 16: Real Playable Open-World Missions, Opening Sequence, Discovery, Garage Economy
// & Persistent Save/Load System (v3 with automatic v1/v2 checkpoint migration).

import { map5kmToWorld, worldToMap5km } from './worldData.js';

const SAVE_KEY_V3 = 'aurelia.5km.save.v3';
const LEGACY_SAVE_KEY_V2 = 'aurelia.5km.checkpoint.v2';

export const MISSIONS_5KM = [
  {
    id: 'M01_HarborWelcome',
    title: 'Harbor Morning',
    summary: 'Walk along the Harbor Quay and talk to Matteo (C05) to receive your first delivery.',
    kind: 'talk',
    targetNpcId: 'C05',
    targetEN: [2310, 905],
    radius: 7,
    rewardCredits: 100,
    nextMission: 'M02_CoastalDelivery',
  },
  {
    id: 'M02_CoastalDelivery',
    title: 'Coastal Supply Run',
    summary: 'Board the Harbor Expedition 4x4 (F) and deliver supplies up to Old Town Terrace.',
    kind: 'reach',
    requireVehicle: 'land',
    vehicleId: 'F01_HarborVan',
    targetEN: [2915, 1185],
    radius: 26,
    rewardCredits: 250,
    unlocks: 'All-Terrain Upgrades & Full Island Contracts',
    nextMission: 'M03_CanyonLookout',
  },
  {
    id: 'M03_CanyonLookout',
    title: 'Canyon Fire Lookout',
    summary: 'Climb the off-road trail to the Canyon Overlook Tower overlooking the gorge.',
    kind: 'reach',
    targetEN: [1710, 1995],
    radius: 28,
    rewardCredits: 300,
    nextMission: 'M04_OasisBazaar',
  },
  {
    id: 'M04_OasisBazaar',
    title: 'Oasis Spice Exchange',
    summary: 'Journey to Oasis Market and greet Nonna Rosa (C17) by the central canals.',
    kind: 'talk', targetNpcId: 'C17',
    targetEN: [2760, 1705],
    radius: 32,
    rewardCredits: 250,
    nextMission: 'M05_QuarryRockCrawl',
  },
  {
    id: 'M05_QuarryRockCrawl',
    title: 'Red-Rock Quarry Crawl',
    summary: 'Engage Low Range (L) & Diff-Lock (K) and descend into the stepped Quarry pit.',
    kind: 'reach',
    requireVehicle: 'land',
    crawl: true,
    targetEN: [840, 2380],
    radius: 42,
    rewardCredits: 350,
    nextMission: 'M06_LighthouseVoyage',
  },
  {
    id: 'M06_LighthouseVoyage',
    title: 'Lighthouse Passage',
    summary: 'Drive across the sea causeway or sail a Coastal Launch to Lighthouse Island.',
    kind: 'reach',
    targetEN: [540, 690],
    radius: 45,
    rewardCredits: 350,
    nextMission: 'M07_WindMesaRidge',
  },
  {
    id: 'M07_WindMesaRidge',
    title: 'Wind Mesa Ridge',
    summary: 'Ascend to the Wind Mesa Lookout Tower among the coastal turbines.',
    kind: 'reach',
    targetEN: [3615, 1875],
    radius: 32,
    rewardCredits: 320,
    nextMission: 'M08_SaltFlatsRun',
  },
  {
    id: 'M08_SaltFlatsRun',
    title: 'Salt Coast Horizon',
    summary: 'Explore the shimmering pink Salt Flats along the eastern highway.',
    kind: 'reach',
    targetEN: [4000, 3200],
    radius: 55,
    rewardCredits: 300,
    nextMission: 'M09_OliveRiverFord',
  },
  {
    id: 'M09_OliveRiverFord',
    title: 'Olive Valley Crossing',
    summary: 'Drive through the northern forests to the historic Riverside Olive Press Mill.',
    kind: 'reach',
    requireVehicle: 'land',
    targetEN: [2690, 4080],
    radius: 42,
    rewardCredits: 350,
    nextMission: 'M10_SolarHelios',
  },
  {
    id: 'M10_SolarHelios',
    title: 'Helios Basin Delivery',
    summary: 'Deliver telemetry modules to Nadia at the Solar Basin CSP Tower.',
    kind: 'talk', targetNpcId: 'C10',
    targetEN: [1325, 3780],
    radius: 45,
    rewardCredits: 350,
    nextMission: 'M11_ObservatorySummit',
  },
  {
    id: 'M11_ObservatorySummit',
    title: 'Summit of Aurelia',
    summary: 'Conquer the alpine switchbacks to reach Grand Zenith Observatory Peak (+241 m).',
    kind: 'reach',
    targetEN: [700, 4600],
    radius: 48,
    rewardCredits: 500,
    nextMission: null,
  },
];

export const GARAGE_ITEMS = [
  { id: 'tires_at', category: 'tires', value: 'all_terrain', name: 'All-Terrain Tires', desc: 'Balanced grip on dirt trails, gravel passes & tarmac.', cost: 0 },
  { id: 'tires_mt', category: 'tires', value: 'mud_terrain', name: 'Mud-Terrain Tires', desc: 'Maximum traction in mud, sand & shallow river crossings.', cost: 250 },
  { id: 'susp_lift', category: 'suspension', value: 'lifted', name: 'Lifted Off-Road Suspension', desc: '+14 cm ground clearance & extended wheel articulation for rock crawling.', cost: 300 },
  { id: 'aux_led', category: 'auxLights', value: true, name: 'Expedition LED Light Bar', desc: 'Long-range 110 m high-output night headlights for forest trails.', cost: 200 },
  { id: 'repair', category: 'action', value: 'repair', name: 'Field Repair & Refuel', desc: 'Restore active vehicle condition & fuel to 100%.', cost: 50 },
];

export function create5kmMissionAndSaveSystem({ locate = null, onObjectiveComplete = null, onDistrictDiscovered = null } = {}) {
  const progress = {
    started: false,
    credits: 150,
    completedMissions: [],
    activeMissionId: MISSIONS_5KM[0].id,
    discoveredDistricts: ['D01_harbor'],
    ownedUpgrades: ['tires_at'],
    waypointEN: null, // Optional user Shift-click custom map waypoint [E, N]
  };

  function getActiveMission() {
    if (!progress.activeMissionId) return null;
    return MISSIONS_5KM.find((m) => m.id === progress.activeMissionId) || null;
  }

  function completeMission(mission) {
    if (!mission || progress.completedMissions.includes(mission.id)) return false;
    progress.completedMissions.push(mission.id);
    progress.credits += mission.rewardCredits || 150;
    progress.activeMissionId = MISSIONS_5KM.find(m=>!progress.completedMissions.includes(m.id))?.id ?? null;
    onObjectiveComplete?.(mission, getActiveMission());
    return true;
  }

  function handleNpcTalk(npc) {
    const m = getActiveMission();
    if (m && m.kind === 'talk' && m.targetNpcId === npc.id) {
      return completeMission(m);
    }
    return false;
  }

  function update(playerState, currentDistrictId) {
    // 1. Track newly discovered districts
    if (currentDistrictId && !progress.discoveredDistricts.includes(currentDistrictId)) {
      progress.discoveredDistricts.push(currentDistrictId);
      progress.credits += 75;
      onDistrictDiscovered?.(currentDistrictId);
    }

    // 2. Check active reach-location mission trigger
    const m = getActiveMission();
    if (!m || m.kind !== 'reach') return;
    if (m.vehicleId && playerState.vehicleId!==m.vehicleId) return;
    if (m.crawl && !(playerState.lowRange && playerState.diffLock)) return;
    if (m.requireVehicle === 'land' && playerState.mode !== 'car') return;
    const { E, N } = worldToMap5km(playerState.x, playerState.z);
    const dist = Math.hypot(E - m.targetEN[0], N - m.targetEN[1]);
    if (dist <= m.radius) {
      completeMission(m);
    }
  }

  function getActiveMarkerWorld() {
    if (progress.waypointEN) {
      const w = map5kmToWorld(progress.waypointEN[0], progress.waypointEN[1]);
      return { x: w.x, z: w.z, E: progress.waypointEN[0], N: progress.waypointEN[1], label: 'Custom Waypoint', kind: 'waypoint' };
    }
    const m = getActiveMission();
    if (!m) return null;
    const target = locate?.(m);
    if (target) return { x:target.x,z:target.z,...worldToMap5km(target.x,target.z),
      label:m.vehicleId?'Board the Harbor 4×4':m.title,kind:'mission' };
    const w = map5kmToWorld(m.targetEN[0], m.targetEN[1]);
    return { x: w.x, z: w.z, E: m.targetEN[0], N: m.targetEN[1], label: m.title, kind: 'mission' };
  }

  function buyOrEquipGarageItem(itemId, fleet) {
    const item = GARAGE_ITEMS.find((g) => g.id === itemId);
    if (!item) return { ok: false, message: 'Unknown item.' };
    if (item.category === 'action' && item.value === 'repair') {
      if (progress.credits < item.cost) return { ok: false, message: `Need ${item.cost} credits.` };
      const v=fleet?.getActiveVehicle();
      if (!v) return {ok:false,message:'Board the vehicle you want to repair.'};
      if (v.condition>=100 && v.fuel>=100 && !v.damage) return {ok:false,message:'Already fully serviced.'};
      if (!fleet.recoverActive(true)) return {ok:false,message:'Unable to recover here.'};
      progress.credits -= item.cost;
      return { ok: true, message: 'Vehicle repaired & refueled.' };
    }
    if (!progress.ownedUpgrades.includes(item.id)) {
      if (progress.credits < item.cost) return { ok: false, message: `Need ${item.cost} credits (have ${progress.credits}).` };
      progress.credits -= item.cost;
      progress.ownedUpgrades.push(item.id);
    }
    if (fleet) {
      fleet.upgrades[item.category] = item.value;
    }
    return { ok: true, message: `${item.name} equipped!` };
  }

  /** Save complete game state (player, character, vehicle, missions, upgrades, time-of-day) to localStorage. */
  function saveGame({ playerState, fleet, sunHour = 10.5 }) {
    if (typeof localStorage === 'undefined') return false;
    try {
      const { E, N } = worldToMap5km(playerState.x, playerState.z);
      const payload = {
        version: 3,
        savedAt: new Date().toISOString(),
        E, N,
        yaw: +playerState.yaw.toFixed(3),
        vehicleId: fleet?.getActiveVehicle()?.id,
        fleet: fleet?.snapshot(),
        mode: playerState.mode,
        charId: playerState.charId,
        sunHour: +sunHour.toFixed(2),
        upgrades: fleet ? { ...fleet.upgrades } : undefined,
        progress: {
          ...progress,
          started: true,
        },
      };
      localStorage.setItem(SAVE_KEY_V3, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  /** Load v3 save (automatically migrating legacy v2 5 km checkpoint if present). */
  function loadSave() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const rawV3 = JSON.parse(localStorage.getItem(SAVE_KEY_V3) || 'null');
      if (rawV3 && rawV3.version === 3 && Number.isFinite(rawV3.E) && Number.isFinite(rawV3.N)) {
        return rawV3;
      }
      const rawV2 = JSON.parse(localStorage.getItem(LEGACY_SAVE_KEY_V2) || 'null');
      if (rawV2 && rawV2.version === 2 && Number.isFinite(rawV2.E) && Number.isFinite(rawV2.N)) {
        return {
          version: 3,
          E: rawV2.E,
          N: rawV2.N,
          yaw: rawV2.yaw || 0,
          mode: rawV2.mode || 'foot',
          charId: 'C07',
          sunHour: 10.5,
          progress: { ...progress, started: true },
        };
      }
    } catch {}
    return null;
  }

  function applyLoadedSave(save, fleet) {
    if (!save) return;
    if (save.progress) {
      progress.started = true;
      progress.credits = save.progress.credits ?? 150;
      progress.completedMissions = Array.isArray(save.progress.completedMissions) ? [...save.progress.completedMissions] : [];
      progress.activeMissionId = MISSIONS_5KM.find(m=>!progress.completedMissions.includes(m.id))?.id ?? null;
      progress.discoveredDistricts = Array.isArray(save.progress.discoveredDistricts) ? [...new Set(save.progress.discoveredDistricts.map(id=>id==='D01'?'D01_harbor':id))] : ['D01_harbor'];
      progress.ownedUpgrades = Array.isArray(save.progress.ownedUpgrades) ? [...save.progress.ownedUpgrades] : ['tires_at'];
      progress.waypointEN = save.progress.waypointEN || null;
    }
    progress.activeMissionId = MISSIONS_5KM.find(m=>!progress.completedMissions.includes(m.id))?.id ?? null;
    fleet?.restoreFleet(save.fleet);
    if (save.upgrades && fleet) {
      Object.assign(fleet.upgrades, save.upgrades);
    }
  }

  function resetNewGame(fleet) {
    progress.started = true;
    progress.credits = 150;
    progress.completedMissions = [];
    progress.activeMissionId = MISSIONS_5KM[0].id;
    progress.discoveredDistricts = ['D01_harbor'];
    progress.ownedUpgrades = ['tires_at'];
    progress.waypointEN = null;
    if (fleet) {
      fleet.restoreFleet();
      fleet.upgrades.tires = 'all_terrain';
      fleet.upgrades.suspension = 'standard';
      fleet.upgrades.auxLights = false;
    }
  }

  return {
    progress,
    missions: MISSIONS_5KM,
    garageItems: GARAGE_ITEMS,
    getActiveMission,
    setActiveMission: (id) => {
      if (MISSIONS_5KM.find(m=>!progress.completedMissions.includes(m.id))?.id===id) progress.activeMissionId=id;
    },
    setWaypointEN: (E, N) => {
      progress.waypointEN = E != null && N != null ? [Math.round(E), Math.round(N)] : null;
    },
    handleNpcTalk,
    update,
    getActiveMarkerWorld,
    buyOrEquipGarageItem,
    saveGame,
    loadSave,
    applyLoadedSave,
    resetNewGame,
  };
}
