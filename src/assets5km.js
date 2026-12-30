// Shared 5 km GLB Asset Cache, Full 18-Character Roster (C01-C18), and 16-Vehicle Fleet Roster (13 land + 3 boats).
// Loads each GLB once via GLTFLoader + MeshoptDecoder so characters, NPCs, and vehicles share GPU buffers cleanly.

import { applyFinishes } from './finishes5km.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const CHARACTER_ROSTER = [
  { id: 'C01', name: 'Elena · Harbor Architect', file: './Characters/C01.glb', personality: 'confident', district: 'D04', homeEN: [2690, 2410], greeting: 'Welcome to Aurelia! The skybridges look brilliant in this light.' },
  { id: 'C02', name: 'Marco · Promenade Barista', file: './Characters/C02.glb', personality: 'relaxed', district: 'D02', homeEN: [2920, 1185], greeting: 'Fresh espresso up on the Old Town terrace whenever you need a break.' },
  { id: 'C03', name: 'Sofia · Coastal Runner', file: './Characters/C03.glb', personality: 'energetic', district: 'D01', homeEN: [2360, 915], greeting: 'Nothing beats a morning sprint along the harbor quay!' },
  { id: 'C04', name: 'Lucas · Travel Photographer', file: './Characters/C04.glb', personality: 'tourist', district: 'D03', homeEN: [2795, 1660], greeting: 'Have you seen the fire lookout towers up in the hills? Incredible golden-hour views.' },
  { id: 'C05', name: 'Matteo · Dock Foreman', file: './Characters/C05.glb', personality: 'worker', district: 'D01', homeEN: [2310, 905], greeting: 'Supplies are stacked by the quay. Grab the Expedition Van when you are ready to roll.' },
  { id: 'C06', name: 'Chiara · Oasis Weaver', file: './Characters/C06.glb', personality: 'relaxed', district: 'D03', homeEN: [2835, 1730], greeting: 'The canal breeze keeps the spice market cool all afternoon.' },
  { id: 'C07', name: 'Aria · Trail Explorer', file: './Characters/C07_TrailExplorer.glb', personality: 'explorer', district: 'D01', homeEN: [2285, 920], greeting: 'Ready to explore every trail from the harbor to Observatory Peak.' },
  { id: 'C08', name: 'Dante · Quarry Mechanic', file: './Characters/C08_QuarryMechanic.glb', personality: 'worker', district: 'D06', homeEN: [880, 2380], greeting: 'Engage Low Range and Diff-Lock before crawling the red-rock quarry ledges.' },
  { id: 'C09', name: 'Capt. Lorenzo · Harbor Master', file: './Characters/C09_HarborCaptain.glb', personality: 'elderly', district: 'D01', homeEN: [2255, 895], greeting: 'Fair winds! The harbor launch is moored at the main pier if you want to sail to the Lighthouse.' },
  { id: 'C10', name: 'Nadia · Solar Engineer', file: './Characters/C10_SolarEngineer.glb', personality: 'confident', district: 'D11', homeEN: [1325, 3780], greeting: 'All 86 heliostats are tracking cleanly today. Mind the high-voltage pylons.' },
  { id: 'C11', name: 'Pietro · Olive Grower', file: './Characters/C11_OliveFarmer.glb', personality: 'worker', district: 'D10', homeEN: [2690, 4080], greeting: 'The river crossing by the olive mill is shallow enough for a 4x4 if you take it steady.' },
  { id: 'C12', name: 'Toby · Express Courier', file: './Characters/C12_ScooterCourier.glb', personality: 'energetic', district: 'D04', homeEN: [2720, 2245], greeting: 'Watch the traffic on the ring road — everyone moves briskly through Downtown.' },
  { id: 'C13', name: 'Gino · Street Musician', file: './Characters/C13_StreetMusician.glb', personality: 'relaxed', district: 'D02', homeEN: [2965, 1210], greeting: 'Listen to the wind rolling off the bay — best acoustics in the Mediterranean.' },
  { id: 'C14', name: 'Dr. Clara · Botanist', file: './Characters/C14_Botanist.glb', personality: 'tourist', district: 'D10', homeEN: [2760, 4120], greeting: 'Pine, golden spruce, autumn maple, and ancient olive groves all meet in these valleys.' },
  { id: 'C15', name: 'Officer Giulia · Transit Warden', file: './Characters/C15_HarborOfficer.glb', personality: 'confident', district: 'D05', homeEN: [1910, 1690], greeting: 'Canyon Gorge cables are clear — keep both hands on the wheel through the switchbacks.' },
  { id: 'C16', name: 'Nonno Enzo · Village Elder', file: './Characters/C16_VillageElder.glb', personality: 'elderly', district: 'D02', homeEN: [2885, 1245], greeting: 'Take your time, friend. The best views in Aurelia are off the main asphalt.' },
  { id: 'C17', name: 'Nonna Rosa · Market Baker', file: './Characters/C17_MarketGrandmother.glb', personality: 'elderly', district: 'D03', homeEN: [2760, 1705], greeting: 'Bring some olive oil back from the northern valley when you pass the mill!' },
  { id: 'C18', name: 'Silvio · Lighthouse Keeper', file: './Characters/C18_LighthouseKeeper.glb', personality: 'elderly', district: 'D07', homeEN: [525, 690], greeting: 'Wait until twilight — you can see my Fresnel beam from across the whole coast.' },
];

// Complete 16-vehicle 5 km drivable fleet (13 land vehicles V01-V05 + 3 boats V06) across all 12 districts.
export const FLEET_5KM_SPAWNS = [
  // 13 Land Vehicles
  { id: 'F01_HarborVan', type: 'V01', name: 'Harbor Expedition 4x4', E: 2305, N: 945, yaw: Math.PI * 0.5, district: 'D01' },
  { id: 'F02_HarborBuggy', type: 'V05', name: 'Coastal Trail Buggy', E: 2235, N: 942, yaw: Math.PI, district: 'D01' },
  { id: 'F03_OldTownEV', type: 'V02', name: 'Old Town Solar Compact', E: 2860, N: 1035, yaw: Math.PI * 0.5, district: 'D02' },
  { id: 'F04_OasisTrike', type: 'V03', name: 'Oasis Market Three-Wheeler', E: 2805, N: 1470, yaw: Math.PI, district: 'D03' },
  { id: 'F05_DowntownEV', type: 'V02', name: 'Downtown Solar Coupe', E: 2724, N: 2212, yaw: Math.PI, district: 'D04' },
  { id: 'F06_DowntownBuggy', type: 'V05', name: 'Skybridge Off-Roader', E: 2745, N: 2230, yaw: Math.PI * 0.5, district: 'D04' },
  { id: 'F07_CanyonVan', type: 'V01', name: 'Canyon Overlander 4x4', E: 1895, N: 1620, yaw: Math.PI, district: 'D05' },
  { id: 'F08_QuarryHauler', type: 'V04', name: 'Quarry Six-Wheel Hauler', E: 845, N: 2280, yaw: 0.4, district: 'D06' },
  { id: 'F09_LighthouseBuggy', type: 'V05', name: 'Headland Trail Buggy', E: 571, N: 499, yaw: -Math.PI * 0.5, district: 'D07' },
  { id: 'F10_WindMesaVan', type: 'V01', name: 'Wind Mesa Ranger 4x4', E: 3790, N: 1580, yaw: Math.PI, district: 'D08' },
  { id: 'F11_SaltFlatsBuggy', type: 'V05', name: 'Salt Flats Rally Buggy', E: 3960, N: 3120, yaw: 0.2, district: 'D09' },
  { id: 'F12_OliveValleyVan', type: 'V01', name: 'Olive Valley Expedition', E: 2665, N: 4040, yaw: -Math.PI * 0.5, district: 'D10' },
  { id: 'F13_ObservatoryHauler', type: 'V04', name: 'Summit Support Hauler', E: 1320, N: 3820, yaw: -0.6, district: 'D11' },
  // 3 Moored Coastal Boats (validated over deep water)
  { id: 'B01_HarborLaunch', type: 'V06', name: 'Harbor Coastal Launch', E: 2304.65, N: 746, yaw: Math.PI, district: 'D01' },
  { id: 'B02_LighthouseFerry', type: 'V06', name: 'Lighthouse Island Launch', E: 607, N: 606, yaw: Math.PI * 0.5, district: 'D07' },
  { id: 'B03_SaltCoastBoat', type: 'V06', name: 'East Coast Explorer Boat', E: 4396, N: 2950, yaw: Math.PI, district: 'D09' },
];

let sharedLoader = null;
const cache = new Map();

function getLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

/** Load and memoize a GLB asset in the browser; returns null gracefully in headless Node tests. */
export function loadGLB5km(file) {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return Promise.resolve(null);
  if (cache.has(file)) return cache.get(file);
  const p = new Promise((resolve) => {
    getLoader().load(
      file,
      (gltf) => {
        const actor=CHARACTER_ROSTER.find(entry=>entry.file===file);
        if(actor) applyFinishes(gltf.scene,actor.id);
        resolve(gltf);
      },
      undefined,
      (err) => {
        console.warn('[assets5km] Failed to load', file, err);
        resolve(null);
      },
    );
  });
  cache.set(file, p);
  return p;
}

export function getLoadedGLBCount() {
  return cache.size;
}
