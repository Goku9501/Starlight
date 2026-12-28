import { ROAD_NETWORK, RIVER } from './routes.js';
import { level, patch, restoreTerrain } from './earthworks.js';
import { buildDetails, buildRoads, buildTram } from './architecture.js';
export { ROAD_NETWORK };
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mapToWorld, getTerrainHeight, getTerrainSlope, sampleTerrain } from './terrain.js';

const ENV = './EnvironmentAssets/3DAssets/';
const CHAR = './Characters/';
const PI = Math.PI;
const HPI = Math.PI / 2;

// ============================================================================
// 11 Sector Fast-Travel Camera Presets (1km × 1km coordinates: 0..1000m)
// ============================================================================
export const SECTOR_PRESETS = [
  { id: 'overview', label: '1km Overview', mapPos: [500, -90], y: 250, mapTarget: [500, 470], ty: 29 },
  {
    id: 'harbor',
    arrival: [472, 179.8],
    parking: [458, 186],
    label: 'Turquoise Harbor',
    mapPos: [472, 65],
    y: 40,
    mapTarget: [472, 185],
    ty: 5,
  },
  {
    id: 'oldtown',
    arrival: [520, 235],
    parking: [472, 222],
    label: 'Old Town',
    mapPos: [525, 140],
    y: 30,
    mapTarget: [496, 235],
    ty: 10,
  },
  {
    id: 'oasis',
    arrival: [521, 348],
    parking: [494, 340],
    label: 'Oasis Market',
    mapPos: [550, 275],
    y: 44,
    mapTarget: [544, 348],
    ty: 11,
  },
  {
    id: 'downtown',
    arrival: [544, 516],
    parking: [554, 485],
    label: 'Downtown Core',
    mapPos: [615, 425],
    y: 66,
    mapTarget: [544, 532],
    ty: 32,
  },
  {
    id: 'quarry',
    arrival: [152, 496],
    parking: [154, 527],
    label: 'Red-Rock Quarry',
    mapPos: [320, 350],
    y: 107,
    mapTarget: [152, 496],
    ty: 22,
  },
  {
    id: 'observatory',
    arrival: [151, 898],
    parking: [169, 894],
    label: 'Observatory Peak',
    mapPos: [234, 802],
    y: 164,
    mapTarget: [152, 912],
    ty: 126,
  },
  {
    id: 'solar',
    arrival: [256, 747],
    parking: [261, 774],
    label: 'Solar Basin',
    mapPos: [365, 675],
    y: 78,
    mapTarget: [264, 768],
    ty: 48,
  },
  {
    id: 'valleys',
    arrival: [596, 835],
    parking: [529, 835],
    label: 'Olive Valleys',
    mapPos: [485, 705],
    y: 76,
    mapTarget: [596, 835],
    ty: 43,
  },
  {
    id: 'saltwind',
    arrival: [762, 678],
    parking: [866, 663],
    label: 'Salt & Wind Coast',
    mapPos: [905, 495],
    y: 68,
    mapTarget: [770, 652],
    ty: 8,
  },
  {
    id: 'lighthouse',
    arrival: [144, 99],
    label: 'Lighthouse Isle',
    mapPos: [245, 25],
    y: 32,
    mapTarget: [138, 94],
    ty: 10,
  },
];

// ============================================================================
// Master 1km Road Network (natural 6–8m widths, 0..1000m coordinates)
// ============================================================================
const roadEdges = ROAD_NETWORK.flatMap((road) =>
  road.pts.slice(1).map(([x, y], i) => {
    const [a, b] = road.pts[i],
      dx = x - a,
      dy = y - b;
    return { a, b, dx, dy, length2: dx * dx + dy * dy, r: Math.max(road.widths[i], road.widths[i + 1]) / 2 };
  }),
);
function minRoadDist(mx, my) {
  let d = Infinity;
  for (const e of roadEdges) {
    const x = mx - e.a,
      y = my - e.b;
    if (Math.abs(x) > 28 || Math.abs(y) > 28) continue;
    const t = THREE.MathUtils.clamp((x * e.dx + y * e.dy) / e.length2, 0, 1);
    d = Math.min(d, Math.hypot(x - t * e.dx, y - t * e.dy) - e.r);
  }
  return d;
}

function detHash(a, b, c = 1) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

// ============================================================================
// Deterministic layout and footprint reservations
// ============================================================================
export function generatePlanned1kmWorld() {
  restoreTerrain();
  const instancesByFile = new Map();
  const occupied = [];
  const windTurbineSites = [];
  const lanternCoords = [];

  const padRadius = {
    V04: 4.4,
    B01: 10,
    B04: 13,
    B06: 13,
    H01: 6,
    H02: 6,
    H03: 6,
    H04: 7,
    H05: 5,
    H06: 6,
    K01: 6,
    K02: 6,
    K03: 7,
  };
  // Reserve clearances before placing trees, stalls and street furniture.
  const protectLine = (ax, ay, bx, by, r) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2);
    for (let i = 0; i <= n; i++)
      occupied.push({ mx: ax + ((bx - ax) * i) / n, my: ay + ((by - ay) * i) / n, r });
  };
  protectLine(497, 348, 524, 348, 2.1);
  protectLine(563, 348, 607, 348, 2);
  protectLine(134, 94, 160, 106, 2);
  protectLine(343, 353, 353, 353, 2.1);

  function recordInstance(file, mx, my, yOverride, rotY, scale, district) {
    const { x, z } = mapToWorld(mx, my);
    const y = yOverride !== null ? yOverride : getTerrainHeight(x, z);
    if (!instancesByFile.has(file)) instancesByFile.set(file, []);
    instancesByFile.get(file).push({ x, y, z, rotY, scale, district, mx, my });
  }

  function isBlocked(mx, my, r, minRoadClear = 3.0, allowWater = false) {
    if (mx < 16 || mx > 984 || my < 16 || my > 984) return true;
    const { x, z } = mapToWorld(mx, my);
    const s = sampleTerrain(x, z);
    if (!allowWater && s.y < 0.7) return true;
    if (!allowWater && s.riverMask > 0.35) return true;
    if (Math.abs(my - 590) < 5 + r && mx > 288 && mx < 612) return true;
    if (minRoadClear > 0 && minRoadDist(mx, my) < minRoadClear) return true;
    for (let i = 0; i < occupied.length; i++) {
      const o = occupied[i];
      const dx = mx - o.mx;
      const dy = my - o.my;
      const rr = r + o.r;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
    return false;
  }

  function placePlanned(
    file,
    mx,
    my,
    {
      rotY = 0,
      scale = 1.0,
      r = 4.5,
      y = null,
      district = 'Aurelia',
      checkRoads = true,
      force = false,
      lantern = false,
      glowColor = null,
    } = {},
  ) {
    if (!force && isBlocked(mx, my, r, checkRoads ? Math.max(1.4, r) : 0, y !== null)) return false;
    const id = file.split('/').pop().split('_')[0];
    if (padRadius[id] && y === null) {
      const base = getTerrainHeight(mx - 500, 500 - my);
      const radius = padRadius[id] * scale;
      level(mx, my, radius, radius, base, 4);
      y = base;
    }
    if (['T07', 'T08', 'G03', 'K08'].includes(id)) {
      y = getTerrainHeight(mx - 500, 500 - my);
      level(mx, my, id === 'K08' ? 2.2 : 6, id === 'K08' ? 1.6 : 6, y, 3.5);
    }
    occupied.push({ mx, my, r });
    recordInstance(file, mx, my, y, rotY, scale, district);
    if (lantern || glowColor) {
      const { x, z } = mapToWorld(mx, my);
      const wy = y !== null ? y : getTerrainHeight(x, z);
      lanternCoords.push({ x, y: wy + (lantern ? 3.4 : 1.6), z, color: glowColor || '#ffbe6b' });
    }
    return true;
  }

  // ==========================================================================
  // SECTOR 1: OBSERVATORY PEAK & MOUNTAIN MASSIF (NW: mx=110..215, my=860..955)
  // ==========================================================================
  placePlanned(`${ENV}B06_RadarOutpost.glb`, 152, 912, {
    rotY: 0.35,
    scale: 1.0,
    r: 10.5,
    district: 'Observatory Peak',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}B01_CommunicationsTower.glb`, 188, 928, {
    rotY: -0.4,
    scale: 1.0,
    r: 8.5,
    district: 'Observatory Peak',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}P03_RadioMast.glb`, 122, 932, {
    rotY: 0.2,
    scale: 1.0,
    r: 3.5,
    district: 'Observatory Peak',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}P03_RadioMast.glb`, 200, 901, {
    rotY: 1.2,
    scale: 1.0,
    r: 3.5,
    district: 'Observatory Peak',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}B04_CliffRepairGarage.glb`, 162, 870, {
    rotY: -0.1,
    scale: 0.85,
    r: 9.0,
    district: 'Observatory Peak',
    checkRoads: false,
  });
  placePlanned(`${ENV}V01_ExpeditionVan.glb`, 179, 870, {
    rotY: 0.8,
    scale: 1.0,
    r: 3.0,
    district: 'Observatory Peak',
    checkRoads: false,
  });

  // ==========================================================================
  // SECTOR 2: SOLAR BASIN (mx=195..355, my=710..825, flat plateau Y=46m)
  // ==========================================================================
  const solarBanks = [
    { startX: 205, startY: 724, cols: 7, rows: 3, stepX: 7.5, stepY: 6.5, rotY: 0.15 },
    { startX: 280, startY: 764, cols: 7, rows: 3, stepX: 7.5, stepY: 6.5, rotY: 0.15 },
  ];
  for (const bank of solarBanks) {
    for (let r = 0; r < bank.rows; r++) {
      for (let c = 0; c < bank.cols; c++) {
        placePlanned(`${ENV}K08_SolarRack.glb`, bank.startX + c * bank.stepX, bank.startY + r * bank.stepY, {
          rotY: bank.rotY,
          scale: 1.15,
          r: 2.8,
          district: 'Solar Basin',
          checkRoads: true,
        });
      }
    }
  }
  placePlanned(`${ENV}P02_SolarServiceBay.glb`, 258, 738, {
    rotY: 0.2,
    scale: 1.0,
    r: 3.5,
    district: 'Solar Basin',
  });
  placePlanned(`${ENV}P02_SolarServiceBay.glb`, 332, 752, {
    rotY: -0.4,
    scale: 1.0,
    r: 3.5,
    district: 'Solar Basin',
  });
  for (const [px, py] of [
    [224, 888],
    [252, 844],
    [296, 810],
    [348, 756],
    [404, 688],
    [456, 624],
  ]) {
    placePlanned(`${ENV}P04_PowerPole.glb`, px, py, {
      rotY: 0.7,
      scale: 1.15,
      r: 3.0,
      district: 'Solar Power Line',
      checkRoads: true,
    });
  }

  // ==========================================================================
  // SECTOR 3: DOWNTOWN SKYBRIDGE PLAZA & SKYSCRAPER CORE (mx=544, my=532, Y=28m)
  // ==========================================================================
  const dtCx = 544,
    dtCy = 532;
  for (const x of [518, 570]) {
    for (const [north, id] of [
      [510, 'B02_GardenTerraces'],
      [532, 'K04_SlimSkybridgeTower'],
      [554, 'B02_GardenTerraces'],
    ]) {
      placePlanned(ENV + id + '.glb', x, north, {
        y: 28,
        scale: id.startsWith('K') ? 1.42 : 1.06,
        r: 7,
        force: true,
        district: 'Downtown Skybridge Plaza',
      });
    }
  }
  for (const [x, n, file] of [
    [526, 568, 'H06_TerraceApartment'],
    [562, 568, 'H02_SolarBalconyHouse'],
    [510, 546, 'K03_ArcadedCourtyard'],
    [578, 546, 'H04_VineCourtyardHome'],
  ]) {
    placePlanned(ENV + file + '.glb', x, n, {
      r: 6,
      checkRoads: true,
      y: 28,
      district: 'Downtown Skybridge Plaza',
    });
  }
  for (const x of [306, 596])
    placePlanned(ENV + 'B03_ElevatedStation.glb', x, 590, {
      y: 28,
      r: 12,
      force: true,
      district: 'Downtown Transit Hub',
    });
  for (const [x, n, id] of [
    [524, 500, 'H03_CornerCafe'],
    [510, 533, 'H06_TerraceApartment'],
    [580, 532, 'H06_TerraceApartment'],
    [532, 499, 'K03_ArcadedCourtyard'],
    [555, 499, 'H02_SolarBalconyHouse'],
    [557, 566, 'H06_TerraceApartment'],
  ]) {
    placePlanned(ENV + id + '.glb', x, n, {
      y: 28,
      scale: 1.04,
      rotY: n > 545 ? 0 : Math.PI,
      r: 5,
      district: 'Downtown Skybridge Plaza',
    });
  }
  // Formal Limestone Plaza Tiles, Kiosk, Lanterns & Cypress Ring
  for (let gx = -1; gx <= 1; gx++) {
    for (let gy = -1; gy <= 1; gy++) {
      if (gx === 0 && gy === 0) continue;
      placePlanned(`${ENV}G05_LimestoneSquare.glb`, dtCx + gx * 12, dtCy + gy * 12, {
        rotY: 0,
        scale: 1.2,
        r: 0.5,
        y: 28.04,
        district: 'Downtown Skybridge Plaza',
        checkRoads: false,
        force: true,
      });
    }
  }
  for (let i = 0; i < 8; i++) {
    const ang = ((i + 0.5) / 8) * Math.PI * 2;
    placePlanned(`${ENV}K10_SolarLantern.glb`, dtCx + Math.cos(ang) * 14, dtCy + Math.sin(ang) * 14, {
      rotY: -ang,
      scale: 1.0,
      r: 1.2,
      y: 28.0,
      district: 'Downtown Skybridge Plaza',
      checkRoads: false,
      lantern: true,
    });
    placePlanned(
      `${ENV}TR02_TuscanCypress.glb`,
      dtCx + Math.cos(ang - PI / 8) * 36 + 4,
      dtCy + Math.sin(ang - PI / 8) * 36,
      {
        rotY: ang,
        scale: 1.0,
        r: 2.0,
        y: null,
        district: 'Downtown Skybridge Plaza',
        checkRoads: true,
      },
    );
  }
  placePlanned(`${ENV}P05_HolographicKiosk.glb`, dtCx - 4, dtCy - 14, {
    rotY: 0,
    scale: 1.0,
    r: 1.2,
    y: 28.0,
    district: 'Downtown Skybridge Plaza',
    checkRoads: false,
    force: true,
    glowColor: '#4ef0e3',
  });
  placePlanned(`${ENV}P06_SolarDirectionPost.glb`, dtCx + 14, dtCy + 4, {
    rotY: -HPI,
    scale: 1.0,
    r: 1.0,
    y: 28.0,
    district: 'Downtown Skybridge Plaza',
    checkRoads: false,
    force: true,
  });

  // ==========================================================================
  // SECTOR 4: OASIS MARKET VALLEY (mx=544, my=348, Y=9.5m)
  // ==========================================================================
  const oaCx = 544,
    oaCy = 348;
  for (let gx = -1; gx <= 1; gx++) {
    for (let gy = -1; gy <= 1; gy++) {
      placePlanned(`${ENV}G05_LimestoneSquare.glb`, oaCx + gx * 10, oaCy + gy * 10, {
        rotY: 0,
        scale: 1.0,
        r: 0.5,
        y: 9.54,
        district: 'Oasis Market Valley',
        checkRoads: false,
        force: true,
      });
    }
  }
  const oasisBuildings = [
    `${ENV}H03_CornerCafe.glb`,
    `${ENV}H04_VineCourtyardHome.glb`,
    `${ENV}K03_ArcadedCourtyard.glb`,
    `${ENV}H01_WaterTankCottage.glb`,
    `${ENV}K01_PlainCottage.glb`,
    `${ENV}H02_SolarBalconyHouse.glb`,
    `${ENV}K02_StairHouse.glb`,
    `${ENV}H03_CornerCafe.glb`,
  ];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const rad = 22.5;
    placePlanned(oasisBuildings[i], oaCx + Math.cos(ang) * rad, oaCy + Math.sin(ang) * rad, {
      rotY: ang - HPI,
      scale: 0.92,
      r: 5.2,
      y: 9.5,
      district: 'Oasis Market Valley',
      checkRoads: false,
    });
  }
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    placePlanned(`${ENV}P01_ProduceStall.glb`, oaCx + Math.cos(ang) * 9.5, oaCy + Math.sin(ang) * 9.5, {
      rotY: -ang + HPI,
      scale: 1.0,
      r: 2.2,
      y: 9.5,
      district: 'Oasis Market Valley',
      checkRoads: false,
    });
    placePlanned(
      `${ENV}P07_OutdoorCafeSet.glb`,
      oaCx + Math.cos(ang + 0.5) * 14,
      oaCy + Math.sin(ang + 0.5) * 14,
      { rotY: ang, scale: 1.0, r: 1.8, y: 9.5, district: 'Oasis Market Valley', checkRoads: false },
    );
    placePlanned(
      `${ENV}P08_FlowerBench.glb`,
      oaCx + Math.cos(ang + 0.25) * 6.0,
      oaCy + Math.sin(ang + 0.25) * 6.0,
      { rotY: -ang + HPI, scale: 1.0, r: 1.5, y: 9.5, district: 'Oasis Market Valley', checkRoads: false },
    );
    placePlanned(`${ENV}P10_AmphoraPair.glb`, oaCx + Math.cos(ang) * 4.2, oaCy + Math.sin(ang) * 4.2, {
      rotY: ang,
      scale: 1.0,
      r: 0.8,
      y: 9.5,
      district: 'Oasis Market Valley',
      checkRoads: false,
      force: true,
    });
    placePlanned(
      `${ENV}K10_SolarLantern.glb`,
      oaCx + Math.cos(ang + 0.3) * 16,
      oaCy + Math.sin(ang + 0.3) * 16,
      {
        rotY: ang,
        scale: 1.0,
        r: 1.2,
        y: 9.5,
        district: 'Oasis Market Valley',
        checkRoads: false,
        lantern: true,
      },
    );
  }
  // Palm & Citrus Ring lining the Oasis Canal (inner bank r=30m, outer bank r=43m)
  for (let i = 0; i < 20; i++) {
    if (i === 0 || i === 10) continue;
    const ang = (i / 20) * Math.PI * 2 + 0.055 * Math.sin(i * 9);
    const innerFile = i % 3 === 0 ? `${ENV}TR05_CitrusOrangeTree.glb` : `${ENV}TR04_DatePalm.glb`;
    placePlanned(innerFile, oaCx + Math.cos(ang) * 30, oaCy + Math.sin(ang) * 30, {
      rotY: ang + 1.1,
      scale: 1.0,
      r: 2.4,
      y: 9.5,
      district: 'Oasis Canal Bank',
      checkRoads: true,
    });
    const bankFlora = i % 2 === 0 ? `${ENV}F02_GreenReeds.glb` : `${ENV}F08_FernBed.glb`;
    placePlanned(bankFlora, oaCx + Math.cos(ang + 0.14) * 32, oaCy + Math.sin(ang + 0.14) * 32, {
      rotY: ang,
      scale: 1.1,
      r: 1.2,
      y: 9.4,
      district: 'Oasis Canal Bank',
      checkRoads: false,
      force: true,
    });
    placePlanned(
      `${ENV}TR04_DatePalm.glb`,
      oaCx + Math.cos(ang + 0.08) * 43,
      oaCy + Math.sin(ang + 0.08) * 43,
      {
        rotY: ang,
        scale: 1.05,
        r: 2.6,
        district: 'Oasis Canal Bank',
        checkRoads: true,
      },
    );
    if (i % 2 === 0 && i !== 0 && i !== 10) {
      placePlanned(`${ENV}F04_FloweringWall.glb`, oaCx + Math.cos(ang) * 26.8, oaCy + Math.sin(ang) * 26.8, {
        rotY: -ang + HPI,
        scale: 1.05,
        r: 1.4,
        y: 9.5,
        district: 'Oasis Market Valley',
        checkRoads: false,
        force: true,
      });
    }
  }
  // Botanical Garden Walk east of Oasis
  for (let i = 0; i < 3; i++) {
    const gx = oaCx + 48 + i * 6;
    const gy = oaCy - 9;
    placePlanned(`${ENV}G08_GardenPath.glb`, gx, gy, {
      rotY: 0,
      scale: 0.6,
      r: 1.0,
      district: 'Oasis Botanical Walk',
      checkRoads: false,
    });
    placePlanned(`${ENV}F03_Lavender.glb`, gx, gy + 13, {
      rotY: 0.2 * i,
      scale: 1.2,
      r: 1.5,
      district: 'Oasis Botanical Walk',
      checkRoads: true,
    });
    placePlanned(`${ENV}F06_Rosemary.glb`, gx, gy - 7, {
      rotY: 0.5 * i,
      scale: 1.2,
      r: 1.5,
      district: 'Oasis Botanical Walk',
      checkRoads: true,
    });
    placePlanned(`${ENV}F05_MixedWildflowers.glb`, gx + 4, gy + 15, {
      rotY: i,
      scale: 1.2,
      r: 1.2,
      district: 'Oasis Botanical Walk',
      checkRoads: true,
    });
  }

  // ==========================================================================
  // SECTOR 5: COASTAL PROMENADE, TERRACED OLD TOWN & TURQUOISE HARBOR BAY
  // ==========================================================================

  const oldTownPool = [
    `${ENV}H01_WaterTankCottage.glb`,
    `${ENV}H02_SolarBalconyHouse.glb`,
    `${ENV}H03_CornerCafe.glb`,
    `${ENV}H04_VineCourtyardHome.glb`,
    `${ENV}H06_TerraceApartment.glb`,
    `${ENV}K01_PlainCottage.glb`,
    `${ENV}K02_StairHouse.glb`,
    `${ENV}K03_ArcadedCourtyard.glb`,
  ];
  // Keep the central stair street open, with courtyards between the rows.
  for (let row = 0; row < 3; row++) {
    for (let i = -7; i <= 7; i++) {
      if (!i || Math.abs(i) === 4) continue;
      const x = 472 + i * 12 + (row % 2 ? 1 : 0),
        north = 203 + 20 * row + (i % 2) * 0.8;
      const file = oldTownPool[(i + 8 + row * 3) % oldTownPool.length];
      placePlanned(file, x, north, {
        y: [2.6, 5, 7.6][row],
        rotY: 0.05 * Math.sin(i * 13 + row),
        r: 5.25,
        district: 'Terraced Old Town',
      });
    }
    for (const x of [381, 427, 464, 481, 531, 562]) {
      placePlanned(ENV + (x % 2 ? 'TR02_TuscanCypress' : 'TR03_UmbrellaPine') + '.glb', x, 209 + 20 * row, {
        scale: 0.73,
        r: 1.2,
        district: 'Terraced Old Town',
      });
    }
  }
  for (const x of [403, 449, 496, 543])
    for (const n of [198.2, 218.2, 238.2]) {
      placePlanned(ENV + 'K10_SolarLantern.glb', x, n, {
        r: 1,
        scale: 0.87,
        lantern: true,
        district: 'Terraced Old Town',
      });
    }
  // Turquoise Harbor Cargo Quays, Stilt Workshop, Boardwalk, Small Piers & Modular Road Tiles!
  placePlanned(`${ENV}B05_CargoQuay.glb`, 394, 166, {
    rotY: 0,
    scale: 1.0,
    r: 12.0,
    y: 0.8,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}B05_CargoQuay.glb`, 550, 166, {
    rotY: 0,
    scale: 0.95,
    r: 11.5,
    y: 0.8,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}H05_StiltWorkshop.glb`, 367, 165, {
    rotY: -0.4,
    scale: 1.0,
    r: 5.0,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
  });
  placePlanned(`${ENV}P09_FreightStack.glb`, 388, 172, {
    rotY: 0.2,
    scale: 1.0,
    r: 2.0,
    y: 2.75,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}P09_FreightStack.glb`, 398, 173, {
    rotY: -0.3,
    scale: 1.0,
    r: 2.0,
    y: 2.75,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });

  for (let i = 0; i < 8; i++) {
    const px = 433.5 + i * 10.5;
    placePlanned(`${ENV}G07_PlankBoardwalk.glb`, px, 174, {
      rotY: 0,
      scale: 1.05,
      r: 1.5,
      y: 1.654,
      district: 'Coastal Promenade',
      checkRoads: false,
      force: true,
    });
    if (i % 2 === 0) {
      placePlanned(`${ENV}TR04_DatePalm.glb`, px + 3, 181, {
        rotY: i * 0.9,
        scale: 0.95,
        r: 2.5,
        y: 1.6,
        district: 'Coastal Promenade',
        checkRoads: false,
      });
      placePlanned(`${ENV}K10_SolarLantern.glb`, px - 4.5, 179, {
        rotY: 0,
        scale: 1.0,
        r: 1.2,
        y: 1.6,
        district: 'Coastal Promenade',
        checkRoads: false,
        lantern: true,
      });
    }
  }
  placePlanned(`${ENV}T05_SmallPier.glb`, 448, 163, {
    rotY: 0,
    scale: 1.1,
    r: 5.0,
    y: 0.22,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}T05_SmallPier.glb`, 498, 163, {
    rotY: 0,
    scale: 1.1,
    r: 5.0,
    y: 0.22,
    district: 'Turquoise Harbor Docks',
    checkRoads: false,
    force: true,
  });

  // Modular 10m tiles at true 1:1 scale!
  placePlanned(`${ENV}G01_AsphaltStraight.glb`, 412, 177, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.62,
    district: 'Harbor Boulevard',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}G04_ZebraCrossing.glb`, 472, 186, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.73,
    district: 'Harbor Boulevard',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}G02_FanCobblestone.glb`, 526, 177, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.62,
    district: 'Coastal Promenade',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}T01_StraightRoadVariant.glb`, 536, 179, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.68,
    district: 'Harbor Boulevard',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}T02_QuarterBend.glb`, 422, 177, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.62,
    district: 'Harbor Boulevard',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}T03_TJunction.glb`, 536, 169, {
    rotY: 0,
    scale: 1.0,
    r: 1.0,
    y: 1.62,
    district: 'Harbor Boulevard',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}G06_CourtyardSteps.glb`, 411, 168, {
    rotY: HPI,
    scale: 0.54,
    r: 2.0,
    y: 0.82,
    district: 'Terraced Old Town',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}T04_CliffStairs.glb`, 539.5, 472, {
    y: 22.3,
    rotY: 0,
    scale: 1.1,
    r: 4.0,
    district: 'Downtown Ascent',
    checkRoads: false,
  });
  placePlanned(`${ENV}T08_SwitchbackTrail.glb`, 408, 439, {
    rotY: 0,
    scale: 1.1,
    r: 4.5,
    district: 'Canyon Trail',
    checkRoads: false,
  });
  placePlanned(`${ENV}G03_DesertTrack.glb`, 219, 419, {
    rotY: 0.28,
    scale: 1.1,
    r: 2.0,
    district: 'Quarry Track',
    checkRoads: false,
  });

  // ==========================================================================
  // SECTOR 6: RED-ROCK QUARRY & CANYON WORKSHOP GORGE
  // ==========================================================================
  placePlanned(`${ENV}B04_CliffRepairGarage.glb`, 348, 370, {
    rotY: 0.3,
    scale: 1.0,
    r: 10.5,
    district: 'Canyon Workshop Gorge',
    checkRoads: true,
  });
  placePlanned(`${ENV}B04_CliffRepairGarage.glb`, 97, 388, {
    rotY: -0.4,
    scale: 1.0,
    r: 10.5,
    district: 'Red-Rock Quarry',
    checkRoads: true,
  });
  placePlanned(`${ENV}H05_StiltWorkshop.glb`, 378, 338, {
    rotY: -0.5,
    scale: 1.0,
    r: 5.5,
    district: 'Canyon Workshop Gorge',
    checkRoads: true,
  });

  const quarryWork = [
    [120, 474, `${ENV}V04_SixWheelHauler.glb`, -1.57, 1.0],
    [188, 512, `${ENV}V04_SixWheelHauler.glb`, 1.56, 1.0],
    [344, 356, `${ENV}V04_SixWheelHauler.glb`, 0.2, 1.0],
    [366, 358, `${ENV}V01_ExpeditionVan.glb`, -0.6, 1.0],
    [268, 436, `${ENV}V05_DuneBuggy.glb`, 0.9, 1.0],
    [124, 404, `${ENV}P09_FreightStack.glb`, 0.3, 1.0],
    [132, 408, `${ENV}P09_FreightStack.glb`, -0.2, 1.0],
  ];
  for (const [mx, my, file, rotY, sc] of quarryWork) {
    placePlanned(file, mx, my, { rotY, scale: sc, r: 4.0, district: 'Red-Rock Quarry', checkRoads: true });
  }
  for (const [rx, ry] of [
    [245, 439],
    [315, 452],
    [378, 466],
    [449, 482],
  ]) {
    placePlanned(`${ENV}T07_RopewayTower.glb`, rx, ry, {
      rotY: 0.21,
      scale: 1.0,
      r: 5,
      district: 'Canyon Ropeway',
      checkRoads: true,
    });
  }
  const spanYaw = Math.atan2(90, 144),
    spanScale = Math.hypot(144, 90) / 160;
  for (let i = 0; i < 10; i++) {
    const t = (i + 0.5) / 10;
    placePlanned(ENV + 'K07_RedTrussBridge.glb', 154 + 144 * t, 106 + 90 * t, {
      rotY: spanYaw,
      scale: spanScale,
      y: 6.5 - 0.78 * spanScale,
      r: 6,
      force: true,
      district: 'Lighthouse Causeway',
    });
  }
  for (const [ox, oy] of [
    [308, 404],
    [328, 484],
    [416, 372],
    [284, 576],
    [664, 336],
  ]) {
    placePlanned(`${ENV}K05_SandstoneOutcrop.glb`, ox, oy, {
      rotY: ox * 0.05,
      scale: 1.2,
      r: 5.5,
      district: 'Canyon Cliffs',
      checkRoads: true,
    });
  }

  // ==========================================================================
  // SECTOR 7: TERRACED OLIVE VALLEYS (3 Planned Hamlets + Structured Orchards!)
  // ==========================================================================
  const hamlets = [
    { name: 'North-West Olive Hamlet', cx: 512, cy: 844 },
    { name: 'Upper River Hamlet', cx: 652, cy: 892 },
    { name: 'Lower Valley Hamlet', cx: 488, cy: 736 },
  ];
  const farmHomes = [
    `${ENV}H01_WaterTankCottage.glb`,
    `${ENV}K01_PlainCottage.glb`,
    `${ENV}H04_VineCourtyardHome.glb`,
    `${ENV}K02_StairHouse.glb`,
  ];
  for (const hm of hamlets) {
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.35;
      const rad = 14 + (i % 2) * 8;
      placePlanned(
        farmHomes[i % farmHomes.length],
        hm.cx + Math.cos(ang) * rad,
        hm.cy + Math.sin(ang) * rad - (hm.cx === 652 && i === 3 ? 4 : 0),
        {
          rotY: ang - HPI,
          scale: 0.95,
          r: 5.2,
          district: hm.name,
          checkRoads: true,
        },
      );
    }
    placePlanned(`${ENV}P08_FlowerBench.glb`, hm.cx, hm.cy, {
      rotY: 0.4,
      scale: 1.0,
      r: 1.8,
      district: hm.name,
      checkRoads: true,
    });
    placePlanned(`${ENV}K10_SolarLantern.glb`, hm.cx + 5, hm.cy + 4, {
      rotY: 0,
      scale: 1.0,
      r: 1.2,
      district: hm.name,
      checkRoads: true,
      lantern: true,
    });
    for (let k = -2; k <= 2; k++) {
      placePlanned(`${ENV}F03_Lavender.glb`, hm.cx + k * 4.5, hm.cy - 26, {
        rotY: 0.2 * k,
        scale: 1.15,
        r: 1.6,
        district: hm.name,
        checkRoads: true,
      });
      placePlanned(`${ENV}F06_Rosemary.glb`, hm.cx + k * 4.5, hm.cy - 31, {
        rotY: 0.4 * k,
        scale: 1.15,
        r: 1.6,
        district: hm.name,
        checkRoads: true,
      });
    }
  }

  // PLANNED CONTOUR OLIVE & CITRUS ORCHARDS (true 1:1 lush density — ZERO random scatter!)
  const orchardPlots = [
    {
      x0: 422,
      y0: 780,
      cols: 7,
      rows: 6,
      sx: 11,
      sy: 10.5,
      file: `${ENV}TR01_MediterraneanOlive.glb`,
      sc: 1.05,
      name: 'West Olive Terraces',
    },
    {
      x0: 436,
      y0: 882,
      cols: 8,
      rows: 6,
      sx: 11.5,
      sy: 11,
      file: `${ENV}TR01_MediterraneanOlive.glb`,
      sc: 1.08,
      name: 'North Olive Terraces',
    },
    {
      x0: 612,
      y0: 724,
      cols: 7,
      rows: 6,
      sx: 10.5,
      sy: 10,
      file: `${ENV}TR05_CitrusOrangeTree.glb`,
      sc: 1.05,
      name: 'Sunlit Citrus Orchards',
    },
    {
      x0: 684,
      y0: 812,
      cols: 7,
      rows: 6,
      sx: 11.5,
      sy: 11,
      file: `${ENV}TR01_MediterraneanOlive.glb`,
      sc: 1.08,
      name: 'East Olive Terraces',
    },
    {
      x0: 696,
      y0: 912,
      cols: 7,
      rows: 5,
      sx: 11.5,
      sy: 11,
      file: `${ENV}K06_SmallOlive.glb`,
      sc: 1.12,
      name: 'Highland Olive Grove',
    },
    {
      x0: 532,
      y0: 662,
      cols: 6,
      rows: 4,
      sx: 10.5,
      sy: 10,
      file: `${ENV}TR05_CitrusOrangeTree.glb`,
      sc: 1.0,
      name: 'Lower Citrus Terraces',
    },
  ];
  for (const plot of orchardPlots) {
    for (let r = 0; r < plot.rows; r++) {
      for (let c = 0; c < plot.cols; c++) {
        const mx = plot.x0 + c * plot.sx + Math.sin(r * 0.65) * 3.5;
        const my = plot.y0 + r * plot.sy + Math.sin(c * 0.45) * 2.5;
        const { x, z } = mapToWorld(mx, my);
        if (getTerrainSlope(x, z) > 0.52) continue;
        const h = detHash(c, r, plot.x0);
        placePlanned(plot.file, mx, my, {
          rotY: h * Math.PI * 2,
          scale: plot.sc * (0.9 + h * 0.22),
          r: 3.6,
          district: plot.name,
          checkRoads: true,
        });
      }
    }
    // Tuscan Cypress windbreak bordering each orchard plot!
    for (let r = 0; r < plot.rows; r++) {
      placePlanned(`${ENV}TR02_TuscanCypress.glb`, plot.x0 - 8, plot.y0 + r * plot.sy, {
        rotY: r * 0.5,
        scale: 1.0,
        r: 2.5,
        district: `${plot.name} Windbreak`,
        checkRoads: true,
      });
    }
  }

  // ==========================================================================
  // SECTOR 8: PLANNED MEDITERRANEAN PINE & CYPRESS MOUNTAIN FORESTS
  // ==========================================================================
  const forestBelts = [
    {
      x0: 308,
      y0: 896,
      x1: 492,
      y1: 976,
      step: 14,
      primary: `${ENV}TR03_UmbrellaPine.glb`,
      secondary: `${ENV}TR02_TuscanCypress.glb`,
      name: 'Northern Pine Forest',
    },
    {
      x0: 774,
      y0: 842,
      x1: 866,
      y1: 964,
      step: 14.5,
      primary: `${ENV}TR03_UmbrellaPine.glb`,
      secondary: `${ENV}TR01_MediterraneanOlive.glb`,
      name: 'Northeast Ridge Woodland',
    },
    {
      x0: 290,
      y0: 232,
      x1: 374,
      y1: 326,
      step: 14,
      primary: `${ENV}TR03_UmbrellaPine.glb`,
      secondary: `${ENV}TR02_TuscanCypress.glb`,
      name: 'Western Coastal Pine Forest',
    },
    {
      x0: 316,
      y0: 596,
      x1: 432,
      y1: 686,
      step: 15,
      primary: `${ENV}TR03_UmbrellaPine.glb`,
      secondary: `${ENV}TR02_TuscanCypress.glb`,
      name: 'Highland Escarpment Forest',
    },
    {
      x0: 650,
      y0: 244,
      x1: 750,
      y1: 350,
      step: 15.5,
      primary: `${ENV}TR03_UmbrellaPine.glb`,
      secondary: `${ENV}TR01_MediterraneanOlive.glb`,
      name: 'Southeast Coastal Pines',
    },
  ];
  for (const fb of forestBelts) {
    for (let my = fb.y0; my <= fb.y1; my += fb.step) {
      for (let mx = fb.x0; mx <= fb.x1; mx += fb.step) {
        const stagger = (Math.round(my / fb.step) % 2) * (fb.step * 0.45);
        const h1 = detHash(mx, my, 11);
        const h2 = detHash(mx, my, 29);
        const tx = mx + stagger + (h1 - 0.5) * 10;
        const ty = my + (h2 - 0.5) * 10;
        const edge = Math.min(mx - fb.x0, my - fb.y0, fb.x1 - mx, fb.y1 - my);
        if (edge < 8 && h1 < 0.28) continue;
        const { x, z } = mapToWorld(tx, ty);
        const s = sampleTerrain(x, z);
        if (s.y < 4 || s.y > 74 || s.quarryMask > 0.4 || s.saltMask > 0.3 || s.downtownMask > 0.4) continue;
        if (getTerrainSlope(x, z) > 0.62) continue;
        const treeFile = h1 > 0.34 ? fb.primary : fb.secondary;
        const placed = placePlanned(treeFile, tx, ty, {
          rotY: h2 * Math.PI * 2,
          scale: 0.95 + h1 * 0.35,
          r: 4.0,
          district: fb.name,
          checkRoads: true,
        });
        if (placed && h2 > 0.52) {
          const under = s.y > 32 ? `${ENV}F01_DrySeedGrass.glb` : `${ENV}F08_FernBed.glb`;
          placePlanned(under, tx + 4.8, ty + 3.1, {
            rotY: h1 * 6.2,
            scale: 1.2,
            r: 1.2,
            district: fb.name,
            checkRoads: true,
          });
        }
      }
    }
  }

  // Planned Cypress & Pine Avenues along Valley Lane & Ochre Coastal Highway
  for (const road of [ROAD_NETWORK[0], ROAD_NETWORK[5]]) {
    const pts = road.controls;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const segLen = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(2, Math.floor(segLen / 20));
      const nx = -(by - ay) / segLen;
      const ny = (bx - ax) / segLen;
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const px = ax + (bx - ax) * t;
        const py = ay + (by - ay) * t;
        for (const side of [-1, 1]) {
          const tx = px + nx * side * 7.5;
          const ty = py + ny * side * 7.5;
          const { x, z } = mapToWorld(tx, ty);
          const s = sampleTerrain(x, z);
          if (s.y < 2.2 || s.saltMask > 0.42 || getTerrainSlope(x, z) > 0.55) continue;
          const f = road.name.includes('Coastal')
            ? k % 2 === 0
              ? `${ENV}TR03_UmbrellaPine.glb`
              : `${ENV}TR06_CliffJuniperBonsai.glb`
            : `${ENV}TR02_TuscanCypress.glb`;
          placePlanned(f, tx, ty, {
            rotY: t * 6.28,
            scale: 0.95,
            r: 2.8,
            district: road.name,
            checkRoads: true,
          });
        }
      }
    }
  }

  // Transition the field and forest edges into scattered native scrub.
  for (const [x, y] of [
    [403, 282],
    [449, 297],
    [511, 271],
    [540, 279],
    [589, 267],
    [435, 353],
    [462, 375],
    [413, 387],
    [453, 414],
    [473, 464],
    [393, 501],
    [489, 519],
    [551, 433],
    [590, 424],
    [596, 454],
    [625, 503],
    [611, 550],
    [289, 410],
    [348, 460],
    [263, 282],
    [248, 321],
    [216, 339],
    [345, 668],
    [422, 714],
    [707, 523],
    [790, 483],
    [765, 303],
    [365, 275],
    [325, 330],
    [419, 445],
    [316, 490],
    [776, 839],
    [810, 878],
    [250, 570],
    [452, 600],
    [679, 292],
    [204, 706],
    [125, 732],
    [545, 710],
    [445, 745],
    [695, 785],
    [627, 815],
    [359, 780],
    [412, 330],
    [574, 280],
    [282, 354],
  ]) {
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4,
        d = 6 + Math.sqrt(i) * 7;
      const mx = x + d * Math.cos(a),
        my = y + d * Math.sin(a);
      if (getTerrainSlope(mx - 500, 500 - my) > 0.6) continue;
      const id =
        i % 5 === 0
          ? 'TR03_UmbrellaPine'
          : i % 3 === 0
            ? 'K06_SmallOlive'
            : i % 4 === 0
              ? 'TR02_TuscanCypress'
              : 'F01_DrySeedGrass';
      placePlanned(ENV + id + '.glb', mx, my, {
        r: 2.4,
        rotY: a,
        scale: 0.56 + detHash(x, y, i) * 0.54,
        district: 'Mediterranean Scrub',
      });
    }
  }
  // Planned Cliff Junipers (TR06) & Dry Seed Grass (F01) along coastal bluffs & highland ridges
  const cliffPerches = [
    [900, 784],
    [912, 672],
    [904, 536],
    [896, 412],
    [878, 292],
    [884, 256],
    [930, 456],
    [934, 784],
    [78, 164],
    [208, 212],
    [256, 88],
    [112, 104],
    [145, 81],
    [104, 904],
    [216, 944],
    [276, 552],
    [76, 572],
    [672, 204],
  ];
  for (let i = 0; i < cliffPerches.length; i++) {
    const [cx, cy] = cliffPerches[i];
    placePlanned(`${ENV}TR06_CliffJuniperBonsai.glb`, cx, cy, {
      rotY: i * 1.15,
      scale: 1.15,
      r: 3.5,
      district: 'Coastal Bluffs',
      checkRoads: true,
    });
    placePlanned(`${ENV}F01_DrySeedGrass.glb`, cx + 4.5, cy - 3.2, {
      rotY: i * 0.8,
      scale: 1.25,
      r: 1.4,
      district: 'Coastal Dry Steppe',
      checkRoads: true,
    });
  }
  for (const [gx, gy] of [
    [192, 732],
    [198, 758],
    [332, 784],
    [342, 762],
    [724, 396],
    [744, 348],
    [788, 332],
    [776, 292],
  ]) {
    placePlanned(`${ENV}F01_DrySeedGrass.glb`, gx, gy, {
      rotY: gx * 0.05,
      scale: 1.3,
      r: 1.4,
      district: 'Dry Highland Steppe',
      checkRoads: true,
    });
  }

  // Planned Riverbank Reeds & Wildflowers
  for (let i = 8; i < RIVER.length - 17; i += 8) {
    const [x, y] = RIVER[i],
      [nx, ny] = RIVER[i + 1],
      k = 9.5 / Math.hypot(nx - x, ny - y);
    for (const side of [-1, 1]) {
      const mx = x + side * k * (ny - y),
        my = y - side * k * (nx - x);
      if (
        minRoadDist(mx, my) > 2 &&
        getTerrainHeight(mx - 500, 500 - my) > 1 &&
        !isBlocked(mx, my, 1, 2, true)
      ) {
        placePlanned(ENV + (side > 0 ? 'F02_GreenReeds' : 'F05_MixedWildflowers') + '.glb', mx, my, {
          rotY: i * 0.53,
          r: 1,
          force: true,
          district: 'Riverbank Flora',
        });
      }
    }
  }
  // ==========================================================================
  // SECTOR 9: SALT FLATS & WIND COAST + WIND-MESA HIGHLANDS (22 Wind Turbines!)
  // ==========================================================================
  const turbineMapCoords = [
    [836, 828],
    [868, 808],
    [824, 772],
    [856, 744],
    [876, 712],
    [844, 684],
    [872, 648],
    [848, 608],
    [876, 572],
    [862, 528],
    [884, 496],
    [716, 424],
    [752, 428],
    [788, 412],
    [728, 376],
    [768, 368],
    [808, 356],
    [724, 324],
    [764, 316],
    [804, 304],
    [748, 276],
    [792, 268],
  ];
  for (const [tx, ty] of [
    ...turbineMapCoords,
    [744, 448],
    [791, 466],
    [780, 275],
    [752, 326],
    [713, 393],
    [835, 745],
    [839, 700],
    [840, 648],
    [838, 583],
    [882, 695],
    [890, 629],
    [815, 405],
    [718, 278],
    [820, 314],
    [885, 730],
    [742, 285],
    [824, 500],
    [765, 480],
    [729, 490],
    [788, 509],
    [732, 248],
  ]) {
    if (windTurbineSites.length >= 22) break;
    if (windTurbineSites.some((t) => Math.hypot(t.x + 500 - tx, 500 - t.z - ty) < 28)) continue;
    const { x, z } = mapToWorld(tx, ty);
    const y = getTerrainHeight(x, z);
    if (y > 1.0 && minRoadDist(tx, ty) > 2.5 && !isBlocked(tx, ty, 2, 2.5)) {
      windTurbineSites.push({ x, y, z, rotY: -0.45 });
      occupied.push({ mx: tx, my: ty, r: 6.5 });
    }
  }
  placePlanned(`${ENV}H05_StiltWorkshop.glb`, 702, 676, {
    rotY: 0.4,
    scale: 1.0,
    r: 5.5,
    district: 'Salt Flats Works',
    checkRoads: true,
  });
  placePlanned(`${ENV}V05_DuneBuggy.glb`, 852, 532, {
    rotY: 0.1,
    scale: 1.0,
    r: 2.8,
    district: 'Ochre Coastal Highway',
    checkRoads: true,
  });

  // ==========================================================================
  // SECTOR 10: LIGHTHOUSE ARCHIPELAGO & LIGHTHOUSE ISLAND (mx=138, my=94)
  // ==========================================================================
  placePlanned(`${ENV}K01_PlainCottage.glb`, 152, 88, {
    rotY: 0.6,
    scale: 1.0,
    r: 5.0,
    district: 'Lighthouse Island',
    checkRoads: false,
  });
  placePlanned(`${ENV}H01_WaterTankCottage.glb`, 122, 86, {
    rotY: -0.4,
    scale: 1.0,
    r: 5.0,
    district: 'Lighthouse Island',
    checkRoads: false,
  });
  placePlanned(`${ENV}T05_SmallPier.glb`, 176, 87, {
    rotY: HPI,
    scale: 1.1,
    r: 5.0,
    y: 0.22,
    district: 'Lighthouse Island',
    checkRoads: false,
    force: true,
  });
  placePlanned(`${ENV}K10_SolarLantern.glb`, 156, 98, {
    rotY: 0,
    scale: 1.0,
    r: 1.2,
    district: 'Lighthouse Island',
    checkRoads: false,
    lantern: true,
  });
  for (const [px, py] of [
    [126, 104],
    [148, 106],
    [136, 78],
    [156, 80],
    [80, 162],
    [204, 210],
  ]) {
    placePlanned(`${ENV}TR04_DatePalm.glb`, px, py, {
      rotY: px * 0.1,
      scale: 1.05,
      r: 2.6,
      district: 'Lighthouse Archipelago',
      checkRoads: false,
    });
  }

  // ==========================================================================
  // LIVING VEHICLES, FERRY ROUTES & ALL 18 ANIMATED CHARACTERS (1:1 SCALE!)
  // ==========================================================================
  const vehicleRoutes = [
    ['V02_CoastalCruiser', 'V02_SolarCompact', 0, 12],
    ['V03_HarborDelivery', 'V03_CargoThreeWheeler', 1, 8.5],
    ['V01_ValleyExpedition', 'V01_ExpeditionVan', 5, 10],
    ['V04_QuarryHauler', 'V04_SixWheelHauler', 7, 7.5],
  ].map(([id, name, index, speed]) => ({
    id,
    file: ENV + name + '.glb',
    speed,
    district: ROAD_NETWORK[index].name,
    ...ROAD_NETWORK[index].circuit,
  }));
  const boatRoutes = [
    {
      id: 'V06_LighthouseFerry',
      file: `${ENV}V06_WorkingBoat.glb`,
      scale: 1.15,
      speed: 9.5,
      district: 'Lighthouse Ferry Route',
      mapPts: [
        [455, 136],
        [463, 105],
        [463, 82],
        [335, 53],
        [196, 57],
        [189, 85],
        [202, 75],
        [334, 37],
        [463, 66],
        [463, 106],
      ],
    },
    {
      id: 'V06_CoastalFerry',
      file: `${ENV}V06_WorkingBoat.glb`,
      scale: 1.15,
      speed: 10.5,
      district: 'East Bay Ferry Route',
      mapPts: [
        [488, 136],
        [473, 107],
        [473, 77],
        [640, 72],
        [787, 101],
        [751, 55],
        [600, 44],
        [473, 67],
        [473, 105],
      ],
    },
    {
      id: 'V06_HarborMoored1',
      file: `${ENV}V06_WorkingBoat.glb`,
      scale: 1.05,
      speed: 0,
      district: 'Turquoise Harbor Bay',
      mapPts: [[429, 139]],
      rotY: 0.4,
    },
    {
      id: 'V06_HarborMoored2',
      file: `${ENV}V06_WorkingBoat.glb`,
      scale: 1.05,
      speed: 0,
      district: 'Turquoise Harbor Bay',
      mapPts: [[511, 139]],
      rotY: -0.6,
    },
  ];

  // ALL 18 ANIMATED RESIDENTS (C01-C18) AT TRUE 1:1 HUMAN SCALE IN THEIR HOME SECTORS!
  const loop = (x, n, rx, rn) =>
    Array.from({ length: 28 }, (_, i) => [
      x + rx * Math.cos((i * PI) / 14),
      n + rn * Math.sin((i * PI) / 14),
    ]);
  const characterRoutes = [
    {
      id: 'C01',
      name: 'C01 · Plane Kid',
      file: `${CHAR}C01.glb`,
      district: 'Oasis Market Valley',
      speed: 1.35,
      mapPts: loop(544, 348, 2.55, 2.15),
      fixedY: 9.595,
    },
    {
      id: 'C02',
      name: 'C02 · Oasis Youth',
      file: `${CHAR}C02.glb`,
      district: 'Oasis Botanical Walk',
      speed: 1.45,
      mapPts: loop(598, 347, 5.8, 0.54),
      fixedY: 9.62,
    },
    {
      id: 'C03',
      name: 'C03 · Boardwalk Stroller',
      file: `${CHAR}C03.glb`,
      district: 'Coastal Promenade',
      speed: 1.4,
      mapPts: loop(469, 172.8, 35, 0.63),
      fixedY: 2.2,
    },
    {
      id: 'C04',
      name: 'C04 · Old Town Citizen',
      file: `${CHAR}C04.glb`,
      district: 'Terraced Old Town',
      speed: 1.45,
      mapPts: loop(446, 196, 16, 1),
      fixedY: 2.67,
    },
    {
      id: 'C05',
      name: 'C05 · Market Grocer',
      file: `${CHAR}C05.glb`,
      district: 'Oasis Market Valley',
      speed: 1.3,
      mapPts: loop(544, 336.9, 8.4, 0.73),
      fixedY: 9.595,
    },
    {
      id: 'C06',
      name: 'C06 · Skybridge Commuter',
      file: `${CHAR}C06.glb`,
      district: 'Downtown Skybridge Plaza',
      speed: 1.55,
      mapPts: loop(544, 532, 11.3, 11.3),
      fixedY: 28.106,
    },
    {
      id: 'C07',
      name: 'C07 · Trail Explorer',
      file: `${CHAR}C07_TrailExplorer.glb`,
      district: 'Observatory Peak',
      speed: 1.5,
      mapPts: loop(151, 900, 10, 0.92),
      fixedY: 121.06,
    },
    {
      id: 'C08',
      name: 'C08 · Quarry Mechanic',
      file: `${CHAR}C08_QuarryMechanic.glb`,
      district: 'Canyon Workshop Gorge',
      speed: 1.4,
      mapPts: loop(348, 353, 5, 1.45),
    },
    {
      id: 'C09',
      name: 'C09 · Harbor Captain',
      file: `${CHAR}C09_HarborCaptain.glb`,
      district: 'Turquoise Harbor Docks',
      speed: 1.3,
      mapPts: loop(394, 155.35, 7.55, 1.2),
      fixedY: 2.78,
    },
    {
      id: 'C10',
      name: 'C10 · Solar Engineer',
      file: `${CHAR}C10_SolarEngineer.glb`,
      district: 'Solar Basin',
      speed: 1.45,
      mapPts: loop(262, 744, 5, 1.5),
    },
    {
      id: 'C11',
      name: 'C11 · Olive Farmer',
      file: `${CHAR}C11_OliveFarmer.glb`,
      district: 'Terraced Olive Valleys',
      speed: 1.35,
      mapPts: loop(512, 840, 7.3, 1.45),
    },
    {
      id: 'C12',
      name: 'C12 · Scooter Courier',
      file: `${CHAR}C12_ScooterCourier.glb`,
      district: 'Coastal Promenade',
      speed: 1.75,
      mapPts: loop(500, 196, 15, 0.96),
      fixedY: 2.67,
    },
    {
      id: 'C13',
      name: 'C13 · Street Musician',
      file: `${CHAR}C13_StreetMusician.glb`,
      district: 'Terraced Old Town',
      speed: 1.35,
      mapPts: loop(498, 216, 14, 1),
      fixedY: 5.07,
    },
    {
      id: 'C14',
      name: 'C14 · Botanist',
      file: `${CHAR}C14_Botanist.glb`,
      district: 'Oasis Botanical Walk',
      speed: 1.35,
      mapPts: loop(598, 349, 5.8, 0.5),
      fixedY: 9.62,
    },
    {
      id: 'C15',
      name: 'C15 · Harbor Officer',
      file: `${CHAR}C15_HarborOfficer.glb`,
      district: 'Downtown Transit Hub',
      speed: 1.45,
      mapPts: loop(573, 580, 11, 0.83),
      fixedY: 28.11,
    },
    {
      id: 'C16',
      name: 'C16 · Village Elder',
      file: `${CHAR}C16_VillageElder.glb`,
      district: 'Terraced Old Town',
      speed: 1.05,
      mapPts: loop(461, 179.55, 6, 0.5),
    },
    {
      id: 'C17',
      name: 'C17 · Market Grandmother',
      file: `${CHAR}C17_MarketGrandmother.glb`,
      district: 'Oasis Market Valley',
      speed: 1.0,
      mapPts: loop(544, 359.1, 7.6, 0.7),
      fixedY: 9.595,
    },
    {
      id: 'C18',
      name: 'C18 · Lighthouse Keeper',
      file: `${CHAR}C18_LighthouseKeeper.glb`,
      district: 'Lighthouse Island',
      speed: 1.15,
      mapPts: loop(138, 86, 7, 1.3),
    },
  ];

  // Teal Tram Viaduct Path leading flush into B03_ElevatedStation (Y = 28.0 + 4.65 track height!)
  const tramMapPts = [
    [306, 590],
    [596, 590],
  ];
  for (let i = 0; i < 27; i++)
    placePlanned(ENV + 'T06_ElevatedTramSpan.glb', 321 + i * 10, 590, {
      y: 28,
      r: 3,
      force: true,
      district: 'Teal Tram Line',
    });
  // Landmark trees frame the terraces and break up the broad approach to town.
  for (const [x, n] of [
    [464, 194.9],
    [480, 194.9],
    [465.8, 205.8],
    [478.2, 208],
    [465.8, 227],
    [478.2, 226],
    [419, 201],
    [429, 205],
    [515, 201],
    [525, 205],
    [419, 223],
    [429, 224],
    [515, 223],
    [525, 224],
    [420, 243],
    [428, 244],
    [516, 243],
    [524, 244],
    [462, 252],
    [482, 255],
    [526, 507],
    [538, 507],
    [550, 507],
    [562, 507],
    [526, 558],
    [538, 558],
    [550, 558],
    [562, 558],
    [508, 519],
    [509, 540],
    [580, 523],
    [580, 541],
    [523, 566],
    [566, 566],
    [489, 327],
    [488, 338],
    [488, 356],
    [489, 367],
    [511, 390],
    [530, 397],
    [559, 397],
    [585, 383],
  ]) {
    const town = n < 260,
      plaza = n > 480;
    const cypress = (x % 2 === 0 && n < 250) || (!town && !plaza);
    if (town && Math.abs(x - 472) < 10 && n < 200) continue;
    placePlanned(ENV + (cypress ? 'TR02_TuscanCypress' : 'TR05_CitrusOrangeTree') + '.glb', x, n, {
      rotY: detHash(x, n) * 6.28,
      scale: (cypress ? 0.68 : 0.86) + 0.17 * detHash(n, x),
      r: 1.25,
      district: town ? 'Old Town Gardens' : plaza ? 'Downtown Gardens' : 'Market Approach',
    });
  }
  // Lookout and shaded coffee stop on the long empty coastal bend.
  level(724, 216, 13, 6, 9.55, 4);
  for (const [x, n, scale] of [
    [705, 211, 1.1],
    [712, 209, 0.85],
    [719, 209, 1],
    [736, 209, 0.94],
    [741, 220, 1.1],
  ]) {
    placePlanned(ENV + 'TR03_UmbrellaPine.glb', x, n, {
      scale,
      rotY: x,
      r: 2.2,
      district: 'Coastal Overlook',
    });
  }
  // Local walkers are variations of the cast. Keep them separate from
  // named follow targets and test their paths with the same clearances.
  const locals = [
    [6, 487, 174.5, 11, 0.52, 2.2, 'East boardwalk'],
    [8, 442, 216, 10, 0.73, 5.07, 'West terrace'],
    [3, 497, 236, 14, 0.7, 7.67, 'Upper terrace'],
    [9, 724, 219, 8, 0.78, 9.65, 'Coastal Overlook'],
    [15, 442, 236, 10, 0.66, 7.67, 'Hilltop'],
    [13, 528, 532, 0.68, 11, 28.08, 'Retail arcade'],
    [12, 560, 532, 0.68, 12, 28.08, 'East arcade'],
  ].map(([i, x, n, rx, rn, fixedY, district], j) => ({
    ...characterRoutes[i - 1],
    source: characterRoutes[i - 1].id,
    id: 'Local' + (j + 1),
    name: district + ' pedestrian',
    district,
    mapPts: loop(x, n, rx, rn),
    fixedY,
    speed: 1.05 + 0.06 * j,
  }));
  // Cut the island stair after grading the cottage pad. Include the grid
  // vertices outside both stringers so the soil stays below each tread.
  patch(164, 87, 9, 6, (x, n, y) => {
    const cut = 6.44 - (x + 6.5) * (0.2 / 0.57);
    const weight = 1 - THREE.MathUtils.smoothstep(Math.abs(n), 3.7, 6);
    return y + weight * (Math.min(y, cut) - y);
  });
  // Grade the abutments across the full width of the angled deck.
  patch(226, 151, 79, 53, (u, v, h) => {
    const t = (u * 144 + v * 90) / 28836;
    const d = Math.abs(u * 90 - v * 144) / Math.sqrt(28836);
    if (Math.abs(t) > 0.52 || d > 6.4) return h;
    return Math.min(h, 6.398 + 0.014 * d);
  });
  // Re-seat small scatter after adjacent structural footprints have been graded.
  for (const [file, items] of instancesByFile)
    if (/\/(TR|F0|K06|P04)/.test(file)) {
      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i];
        if (p.mx > 151 && p.mx < 301 && Math.abs(p.my - 106 - (p.mx - 154) * 0.625) < 6.3) items.splice(i, 1);
        else p.y = getTerrainHeight(p.x, p.z);
      }
    }
  return {
    instancesByFile,
    windTurbineSites,
    lanternCoords,
    vehicleRoutes,
    boatRoutes,
    characterRoutes,
    locals,
    tramMapPts,
  };
}

// ============================================================================
// Regional Infrastructure at 1km True Scale (Roads, Aqueduct, Breakwaters,
// Lighthouse, 22 Wind Turbines, Animated Teal Tram)
// ============================================================================
export function buildRegionalInfrastructure(design, lighting) {
  const group = new THREE.Group();
  group.name = 'AureliaRegionalInfrastructure';
  const turbineRotors = [];
  let lighthouseBeam = null;

  buildRoads(group, ROAD_NETWORK);
  // 2. Red-Rock Quarry Multi-Arch Stone Aqueduct (16 piers spanning quarry at Y=44m!)
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d7bd96', roughness: 0.88 });
  const aqStart = mapToWorld(52, 400);
  const aqEnd = mapToWorld(316, 584);
  const aqVec = new THREE.Vector3(aqEnd.x - aqStart.x, 0, aqEnd.z - aqStart.z);
  const aqLen = aqVec.length();
  const aqYaw = Math.atan2(aqVec.x, aqVec.z);
  const aqTopY = 43.0;
  const aqGroup = new THREE.Group();
  aqGroup.position.set((aqStart.x + aqEnd.x) / 2, 0, (aqStart.z + aqEnd.z) / 2);
  aqGroup.rotation.y = aqYaw;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.2, aqLen), stoneMat);
  deck.position.set(0, aqTopY, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  aqGroup.add(deck);

  const aqWater = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.6, aqLen - 2),
    new THREE.MeshStandardMaterial({ color: '#27b8c2', roughness: 0.2, metalness: 0.1 }),
  );
  aqWater.position.set(0, aqTopY + 1.75, 0);
  aqGroup.add(aqWater);

  const pierCount = 16;
  const pierGeo = new THREE.BoxGeometry(5.2, 38, 5.5);
  const pierInst = new THREE.InstancedMesh(pierGeo, stoneMat, pierCount);
  const instDummy = new THREE.Object3D();
  for (let i = 0; i < pierCount; i++) {
    const zOff = -aqLen / 2 + 8 + (i / (pierCount - 1)) * (aqLen - 16);
    const x = aqGroup.position.x + Math.sin(aqYaw) * zOff,
      z = aqGroup.position.z + Math.cos(aqYaw) * zOff;
    let foot = 4;
    for (const dx of [-3.8, 0, 3.8])
      for (const dz of [-3.8, 0, 3.8]) foot = Math.min(foot, getTerrainHeight(x + dx, z + dz) - 0.55);
    instDummy.position.set(0, (aqTopY + foot) / 2, zOff);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.set(1, (aqTopY - foot) / 38, 1);
    instDummy.updateMatrix();
    pierInst.setMatrixAt(i, instDummy.matrix);
  }
  pierInst.castShadow = true;
  pierInst.receiveShadow = true;
  pierInst.computeBoundingSphere();
  aqGroup.add(pierInst);
  group.add(aqGroup);

  // 3. Turquoise Harbor Twin Stone Breakwater Moles & Entrance Beacons
  const moleMat = new THREE.MeshStandardMaterial({ color: '#cfc0a6', roughness: 0.9 });
  const beaconMat = new THREE.MeshStandardMaterial({ color: '#f4ece0', roughness: 0.7 });
  const roofRedMat = new THREE.MeshStandardMaterial({ color: '#c85a3a', roughness: 0.75 });
  const harborC = mapToWorld(468, 132);
  const moleArcs = [
    [Math.PI * 0.18, Math.PI * 0.44],
    [Math.PI * 0.56, Math.PI * 0.84],
  ];
  const moleSegs = 12;
  const moleInst = new THREE.InstancedMesh(new THREE.BoxGeometry(8.0, 3.2, 5.5), moleMat, moleArcs.length * moleSegs);
  const beaconTowerInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.4, 2.0, 7.0, 12),
    beaconMat,
    moleArcs.length,
  );
  const beaconCapInst = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1.8, 2.2, 12),
    roofRedMat,
    moleArcs.length,
  );
  let moleIdx = 0;
  for (const [arcIdx, [startA, endA]] of moleArcs.entries()) {
    for (let i = 0; i < moleSegs; i++) {
      const a0 = startA + (i / moleSegs) * (endA - startA);
      const a1 = startA + ((i + 1) / moleSegs) * (endA - startA);
      const am = (a0 + a1) * 0.5;
      const x = harborC.x + Math.cos(am) * 71;
      const z = harborC.z + Math.sin(am) * 39;
      instDummy.position.set(x, 0.2, z);
      instDummy.rotation.set(0, -am + HPI, 0);
      instDummy.scale.set(1, 1, 1);
      instDummy.updateMatrix();
      moleInst.setMatrixAt(moleIdx++, instDummy.matrix);
    }
    const tipA = startA < HPI ? endA : startA;
    const tx = harborC.x + Math.cos(tipA) * 71;
    const tz = harborC.z + Math.sin(tipA) * 39;
    instDummy.position.set(tx, 4.2, tz);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.set(1, 1, 1);
    instDummy.updateMatrix();
    beaconTowerInst.setMatrixAt(arcIdx, instDummy.matrix);
    instDummy.position.set(tx, 8.6, tz);
    instDummy.updateMatrix();
    beaconCapInst.setMatrixAt(arcIdx, instDummy.matrix);
    const bLight = new THREE.PointLight('#ffd180', 0, 45, 1.5);
    bLight.position.set(tx, 7.8, tz);
    group.add(bLight);
    lighting.registerNightLight(bLight, 8);
  }
  moleInst.castShadow = moleInst.receiveShadow = true;
  beaconTowerInst.castShadow = true;
  moleInst.computeBoundingSphere();
  beaconTowerInst.computeBoundingSphere();
  beaconCapInst.computeBoundingSphere();
  group.add(moleInst, beaconTowerInst, beaconCapInst);

  // 4. Mediterranean Lighthouse on Lighthouse Island (mx=138, my=94)
  function colorPart(geo, hex, tx = 0, ty = 0, tz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.translate(tx, ty, tz);
    if (g.attributes.uv) g.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const count = g.attributes.position.count;
    const rgb = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    return g;
  }
  const lhPos = mapToWorld(138, 94);
  const lhY = getTerrainHeight(lhPos.x, lhPos.z);
  const lhGroup = new THREE.Group();
  lhGroup.position.set(lhPos.x, lhY, lhPos.z);

  const lhStaticParts = [
    colorPart(new THREE.CylinderGeometry(4.0, 5.2, 5.0, 14), '#d7bd96', 0, 2.5, 0),
    colorPart(new THREE.CylinderGeometry(2.4, 3.6, 16.5, 16), '#f4ece0', 0, 12.8, 0),
    colorPart(new THREE.CylinderGeometry(2.85, 3.05, 2.8, 16), '#c85a3a', 0, 14.8, 0),
    colorPart(new THREE.ConeGeometry(2.7, 3.8, 14), '#c85a3a', 0, 25.5, 0),
  ];
  const lhBody = new THREE.Mesh(
    mergeGeometries(lhStaticParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
  );
  lhBody.castShadow = true;
  lhBody.receiveShadow = true;
  lhGroup.add(lhBody);
  for (const g of lhStaticParts) g.dispose();

  const lhGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 3.2, 14),
    new THREE.MeshStandardMaterial({
      color: '#fff3c4',
      emissive: '#ffbe55',
      emissiveIntensity: 1.6,
      roughness: 0.2,
    }),
  );
  lhGlass.position.y = 22.4;
  lhGroup.add(lhGlass);

  const beamPivot = new THREE.Group();
  beamPivot.position.y = 22.4;
  const beamGeo = new THREE.ConeGeometry(9.5, 85, 16, 1, true);
  beamGeo.rotateX(-HPI);
  beamGeo.translate(0, 0, 42.5);
  beamPivot.add(
    new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: '#ffe8a8',
        transparent: true,
        opacity: 0.17,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    ),
  );
  lighting.registerNightLight(beamPivot.children[0].material, 0.18);
  const lhPoint = new THREE.PointLight('#ffcf70', 0, 95, 1.4);
  beamPivot.add(lhPoint);
  lighting.registerNightLight(lhPoint, 14);
  lhGroup.add(beamPivot);
  lighthouseBeam = beamPivot;
  group.add(lhGroup);

  // 5. Animated White Coastal Wind Turbines (26m tall, 13m blades!)
  // Instanced static towers + instanced spinning rotors: 2 draw calls total for all 22 turbines.
  const turbineCount = design.windTurbineSites.length;
  const towerParts = [
    colorPart(new THREE.CylinderGeometry(1.87, 2.44, 4.2, 12), '#d7bd96', 0, -1.93, 0),
    colorPart(new THREE.CylinderGeometry(0.65, 1.4, 26, 10), '#f3f1ec', 0, 13, 0),
    colorPart(new THREE.BoxGeometry(2.0, 2.0, 4.6), '#f3f1ec', 0, 26, 0),
  ];
  const towerMesh = new THREE.InstancedMesh(
    mergeGeometries(towerParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.12 }),
    turbineCount,
  );
  for (const g of towerParts) g.dispose();
  towerMesh.name = 'Wind turbine towers';
  towerMesh.castShadow = true;
  towerMesh.receiveShadow = true;

  const rotorParts = [colorPart(new THREE.SphereGeometry(1.25, 10, 8), '#f3f1ec', 0, 0, 0)];
  for (let b = 0; b < 3; b++) {
    const bl = colorPart(new THREE.BoxGeometry(0.85, 13, 0.28), '#ffffff', 0, 6.5, 0);
    bl.rotateZ((b / 3) * Math.PI * 2);
    rotorParts.push(bl);
  }
  const rotorMesh = new THREE.InstancedMesh(
    mergeGeometries(rotorParts),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.1 }),
    turbineCount,
  );
  for (const g of rotorParts) g.dispose();
  rotorMesh.name = 'Wind turbine rotors';
  rotorMesh.castShadow = true;
  rotorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const rotorStates = design.windTurbineSites.map((st, i) => {
    instDummy.position.set(st.x, st.y, st.z);
    instDummy.rotation.set(0, st.rotY, 0);
    instDummy.scale.set(1, 1, 1);
    instDummy.updateMatrix();
    towerMesh.setMatrixAt(i, instDummy.matrix);
    return {
      x: st.x + Math.sin(st.rotY) * 2.4,
      y: st.y + 26,
      z: st.z + Math.cos(st.rotY) * 2.4,
      rotY: st.rotY,
      angle: i * 0.7,
      speed: 1.3 + (i % 3) * 0.14,
    };
  });
  towerMesh.computeBoundingSphere();

  const rotorDummy = new THREE.Object3D();
  rotorDummy.rotation.order = 'YXZ';
  function updateTurbines(dt = 0) {
    for (let i = 0; i < rotorStates.length; i++) {
      const r = rotorStates[i];
      r.angle -= dt * r.speed;
      rotorDummy.position.set(r.x, r.y, r.z);
      rotorDummy.rotation.set(0, r.rotY, r.angle);
      rotorDummy.updateMatrix();
      rotorMesh.setMatrixAt(i, rotorDummy.matrix);
    }
    rotorMesh.instanceMatrix.needsUpdate = true;
  }
  updateTurbines(0);
  rotorMesh.computeBoundingSphere();
  group.add(towerMesh, rotorMesh);
  turbineRotors.push(rotorMesh);

  const { tramCurve, tramCar } = buildTram(group, design);
  buildDetails(group, design, aqGroup, lighting);
  // Register warm night point lights for key lanterns
  for (let i = 0; i < design.lanternCoords.length; i += 2) {
    const lc = design.lanternCoords[i];
    const pl = new THREE.PointLight(lc.color, 0, 26, 1.5);
    pl.position.set(lc.x, lc.y, lc.z);
    group.add(pl);
    lighting.registerNightLight(pl, 5.5);
  }

  return { group, turbineRotors, updateTurbines, lighthouseBeam, tramCurve, tramCar };
}
