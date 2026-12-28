// Checkpoint v2 persistence with automatic migration from legacy 1 km saves (aurelia.play.v1).
// Stores a small pose, never renderer, model or input state. Local storage may be disabled or full.
import {
  WORLD_CONFIG,
  WORLD_5KM,
  getWorldBounds,
  legacyToMap5km,
  map5kmToWorld,
} from './worldData.js';

export const SLOT_V1 = 'aurelia.play.v1';
export const SLOT_V2 = 'aurelia.play.v2';

export function validateCheckpoint(data, worldSize = getWorldBounds().size) {
  if (!data || typeof data !== 'object') return false;
  const b = getWorldBounds(worldSize);
  return (
    Number.isInteger(data.hero) &&
    data.hero >= 0 &&
    data.hero < 18 &&
    [data.x, data.y, data.z, data.yaw].every(Number.isFinite) &&
    Math.max(Math.abs(data.x), Math.abs(data.z)) <= b.playerLimit &&
    Math.abs(data.y) < b.maxElevation
  );
}

/**
 * Migrate a legacy 1 km checkpoint (v1 or legacy-1km v2) into canonical v2 format.
 * When targetMode === '5km', coordinates relocate into the 4-5 km E, 0-1 km N legacy staging block.
 */
export function migrateCheckpointV1ToV2(raw, targetMode = WORLD_CONFIG.activeMode) {
  if (!raw || typeof raw !== 'object') return null;
  const targetSize = targetMode === '5km' ? WORLD_5KM : WORLD_CONFIG.legacy.size;

  // Already a v2 save in the matching mode
  if (raw.version === 2 && raw.mode === targetMode) {
    return validateCheckpoint(raw, targetSize) ? raw : null;
  }

  // Upgrade a legacy-1km v2 save into 5km mode using its canonical (E, N)
  if (raw.version === 2 && raw.mode === 'legacy-1km' && targetMode === '5km') {
    const E = Number.isFinite(raw.E) ? raw.E : legacyToMap5km(raw.x + 500, 500 - raw.z).E;
    const N = Number.isFinite(raw.N) ? raw.N : legacyToMap5km(raw.x + 500, 500 - raw.z).N;
    const w5 = map5kmToWorld(E, N);
    const upgraded = {
      version: 2,
      mode: '5km',
      worldSize: WORLD_5KM,
      hero: raw.hero,
      id: raw.id,
      E,
      N,
      x: w5.x,
      y: raw.y,
      z: w5.z,
      yaw: raw.yaw,
      migratedFrom: 'v2-legacy-1km',
    };
    return validateCheckpoint(upgraded, WORLD_5KM) ? upgraded : null;
  }

  // Legacy v1 save (always 1 km world: x, z in [-492..492])
  if (!validateCheckpoint(raw, WORLD_CONFIG.legacy.size)) return null;
  const mx = raw.x + 500;
  const my = 500 - raw.z;
  const { E, N } = legacyToMap5km(mx, my);
  const pos = targetMode === '5km' ? map5kmToWorld(E, N) : { x: raw.x, z: raw.z };
  const migrated = {
    version: 2,
    mode: targetMode,
    worldSize: targetSize,
    hero: raw.hero,
    id: raw.id,
    E,
    N,
    mx,
    my,
    x: pos.x,
    y: raw.y,
    z: pos.z,
    yaw: raw.yaw,
    migratedFrom: 'v1',
  };
  return validateCheckpoint(migrated, targetSize) ? migrated : null;
}

export function createCheckpoint(
  player,
  fleet,
  notify,
  transferring = () => false,
  { mode = WORLD_CONFIG.activeMode, storage = globalThis.localStorage } = {},
) {
  const button = typeof document !== 'undefined' ? document.querySelector('#resume-play') : null;
  const worldSize = mode === '5km' ? WORLD_5KM : WORLD_CONFIG.legacy.size;
  const half = worldSize * 0.5;
  let saved = null,
    last = 0,
    warned = false;

  try {
    const rawV2 = storage?.getItem(SLOT_V2);
    if (rawV2) {
      saved = migrateCheckpointV1ToV2(JSON.parse(rawV2), mode);
    }
    if (!saved) {
      const rawV1 = storage?.getItem(SLOT_V1);
      if (rawV1) {
        saved = migrateCheckpointV1ToV2(JSON.parse(rawV1), mode);
        if (saved) {
          try {
            storage.setItem(SLOT_V2, JSON.stringify(saved));
          } catch {}
        }
      }
    }
  } catch {}

  function show() {
    if (!button) return;
    button.classList.toggle('hidden', !saved || player.isActive());
    if (saved) {
      const east = Math.round(mode === '5km' ? saved.E : saved.x + half);
      const north = Math.round(mode === '5km' ? saved.N : half - saved.z);
      button.textContent =
        'Resume C' +
        String(saved.hero + 1).padStart(2, '0') +
        ' · ' +
        east +
        ' E, ' +
        north +
        ' N';
    }
  }

  function save(force = true) {
    if (transferring() || !player.isActive() || (!force && performance.now() - last < 3000)) return;
    last = performance.now();
    const hero = player.getInfo(),
      vehicle = fleet.getDrivingInfo();
    if (vehicle && vehicle.state !== 'road' && vehicle.state !== 'water') return;
    const { x, y, z, yaw } = vehicle || hero;
    const mx = x + half;
    const my = half - z;
    const { E, N } = mode === '5km' ? { E: mx, N: my } : legacyToMap5km(mx, my);
    saved = {
      version: 2,
      mode,
      worldSize,
      hero: hero.index,
      id: vehicle?.id,
      E,
      N,
      mx,
      my,
      x,
      y,
      z,
      yaw,
    };
    try {
      storage?.setItem(SLOT_V2, JSON.stringify(saved));
    } catch {
      if (!warned) notify('Local saving unavailable. Resume works only in this tab.');
      warned = true;
    }
  }

  async function resume(start) {
    const data = saved;
    if (!data || player.isActive()) return;
    await player.setCharacterByIndex(data.hero);
    start();
    const mapE = mode === '5km' ? data.E : half + data.x;
    const mapN = mode === '5km' ? data.N : half - data.z;
    if (data.id && fleet.restore(data)) {
      player.root.visible = false;
    } else if (!player.teleportToMap(mapE, mapN, data.y, data.yaw)) {
      player.spawnDefault();
      notify('Checkpoint obstructed. Returned to the harbor.');
    } else if (data.id) notify('Vehicle unavailable here. Resumed on foot.');
  }

  function guard(e) {
    save();
    e.preventDefault();
    e.returnValue = true;
  }

  function sync() {
    show();
    if (typeof window === 'undefined') return;
    if (player.isActive()) window.addEventListener('beforeunload', guard);
    else window.removeEventListener('beforeunload', guard);
  }

  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => save());
  return { save, resume, sync, getSaved: () => saved };
}
