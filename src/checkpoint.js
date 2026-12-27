// Save a small pose, never renderer, model or input state. Local storage may
// be disabled or full, so gameplay must remain independent of it.
const slot = 'aurelia.play.v1';

export function createCheckpoint(player, fleet, notify, transferring = () => false) {
  const button = document.querySelector('#resume-play');
  let saved,
    last = 0,
    warned = false;
  try {
    const data = JSON.parse(localStorage.getItem(slot));
    if (
      data &&
      Number.isInteger(data.hero) &&
      data.hero >= 0 &&
      data.hero < 18 &&
      [data.x, data.y, data.z, data.yaw].every(Number.isFinite) &&
      Math.max(Math.abs(data.x), Math.abs(data.z)) <= 492 &&
      Math.abs(data.y) < 150
    )
      saved = data;
  } catch {}
  function show() {
    button.classList.toggle('hidden', !saved || player.isActive());
    if (saved)
      button.textContent =
        'Resume C' +
        String(saved.hero + 1).padStart(2, '0') +
        ' · ' +
        Math.round(saved.x + 500) +
        ' E, ' +
        Math.round(500 - saved.z) +
        ' N';
  }
  function save(force = true) {
    if (transferring() || !player.isActive() || (!force && performance.now() - last < 3000)) return;
    last = performance.now();
    const hero = player.getInfo(),
      vehicle = fleet.getDrivingInfo();
    if (vehicle && vehicle.state !== 'road' && vehicle.state !== 'water') return;
    const { x, y, z, yaw } = vehicle || hero;
    saved = { hero: hero.index, id: vehicle?.id, x, y, z, yaw };
    try {
      localStorage.setItem(slot, JSON.stringify(saved));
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
    if (data.id && fleet.restore(data)) {
      player.root.visible = false;
    } else if (!player.teleportToMap(500 + data.x, 500 - data.z, data.y, data.yaw)) {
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
    if (player.isActive()) window.addEventListener('beforeunload', guard);
    else window.removeEventListener('beforeunload', guard);
  }
  window.addEventListener('pagehide', () => save());
  return { save, resume, sync };
}
