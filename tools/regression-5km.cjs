// Browser-only checks that require the actual loaded character, wheels,
// renderer or persistence. Staged impacts stay inside this fresh test page.
const assert = require('node:assert/strict');
const path = require('node:path');
module.exports = async function regressions(page, dir) {
  const game = () => page.evaluate(() => window.__world5km.playerState());
  const shot = (name) => page.screenshot({ path: path.join(dir, name + '.jpg'), quality: 92, scale: 'css' });
  const wait = (fn) => page.waitForFunction(fn, null, { timeout: 8000 });
  const key = page.keyboard;
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(async () => {
    const w = window.__world5km;
    w.missions.setWaypointEN(null, null);
    w.enterPlay(2285, 920, 'foot', Math.PI * 0.5);
    w.setSunHour(16.8);
    await Promise.all([w.setCharacter(17), w.setCharacter(9), w.setCharacter(6)]);
  });
  assert.equal((await game()).charId, 'C07');
  await key.down('w');
  await wait(() => window.__world5km.playerState().animState === 'walk');
  await key.down('Shift');
  await wait(() => ['sprint', 'run'].includes(window.__world5km.playerState().animState));
  await shot('08_run');
  await key.up('Shift');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await wait(() => Math.abs(window.__world5km.playerState().speed) < 0.05);
  const focus = await page.evaluate(async () => {
    const w = window.__world5km;
    const afterBlur = w.missions.loadSave();
    function press(options) {
      const e = new KeyboardEvent('keydown', {key:'w', code:'KeyW', cancelable:true, ...options});
      window.dispatchEvent(e);
      return e.defaultPrevented;
    }
    const blocked = press({repeat:true, metaKey:true}) && press({repeat:true, ctrlKey:true});
    const deliberate = press({repeat:false, metaKey:true});
    press({repeat:true});
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    const event = new Event('beforeunload',{cancelable:true});
    window.dispatchEvent(event);
    const state = w.playerState(), checkpoint = w.missions.loadSave();
    return {blocked, deliberate, leftStopped: Math.abs(state.speed)<.05, audio:w.audio.running,
      blurSave:afterBlur?.charId, confirmed:event.defaultPrevented,
      saved:checkpoint?.E===2500+state.x && checkpoint?.N===2500-state.z};
  });
  assert.deepEqual(focus, {blocked:true, deliberate:false, leftStopped:true, audio:true,
    blurSave:'C07', confirmed:true, saved:true});
  console.log('Focus loss, held shortcut protection, live audio, leave warning and checkpoint passed');
  await key.up('w');
  const warning = page.waitForEvent('dialog', {timeout:8000});
  await page.evaluate(() => { setTimeout(() => location.reload(), 0); });
  const dialog = await warning;
  await dialog.dismiss();
  assert.equal(dialog.type(), 'beforeunload');
  assert.equal((await game()).active, true);
  console.log('Native browser leave prompt dismissed, active session preserved');
  await key.down('q');
  await key.down('a');
  await wait(() => window.__world5km.playerState().animState.startsWith('strafe'));
  await key.up('a');
  await key.up('q');
  await key.down('Space');
  await wait(() => window.__world5km.playerState().airborne);
  await wait(() => window.__world5km.playerState().grounded);
  const repeats = await page.evaluate(async () => {
    let air = 0;
    for (let i = 0; i < 65; i++) {
      await new Promise(requestAnimationFrame);
      if (window.__world5km.playerState().airborne) air++;
    }
    return air;
  });
  await key.up('Space');
  assert.equal(repeats, 0);
  console.log('Movement: walk/run/strafe, hero selection race, blur and held jump passed');
  await page.evaluate(() => {
    const w = window.__world5km;
    const v = w.fleet.vehicles.find((a) => a.id === 'F01_HarborVan');
    const p = v.root.position;
    w.enterPlay(2500 + p.x, 2500 - p.z - 2.25, 'foot', Math.PI);
    w.setSunHour(21);
  });
  await wait(() => window.__world5km.fleet.vehicles.find((v) => v.id === 'F01_HarborVan').cabin);
  await page.waitForTimeout(550);
  await shot('09_quay_night');
  await key.press('f');
  await wait(() => window.__world5km.playerState().animState === 'board_vehicle');
  await page.waitForTimeout(240);
  await shot('10_board');
  await wait(() => window.__world5km.playerState().animState === 'sit_drive');
  assert.equal((await game()).vehicleId, 'F01_HarborVan');
  await key.down('w');
  await wait(() => Math.abs(window.__world5km.playerState().speed) > 2.3);
  await key.up('w');
  await key.press('f');
  assert.equal((await game()).mode, 'car');
  await wait(() => window.__world5km.playerState().animState === 'exit_vehicle');
  await wait(() => window.__world5km.playerState().mode === 'foot');
  assert.equal(
    await page.evaluate(() => window.__world5km.fleet.vehicles.find((v) => v.id === 'F01_HarborVan').speed),
    0,
  );
  await key.press('f');
  await wait(() => window.__world5km.playerState().animState === 'sit_drive');
  console.log('Transfers: door entry, moving exit request, braking, dismount and re-entry passed');
  // Clear stretch of quay. Place a test barrier across the direction of travel.
  await page.evaluate(() => {
    const w = window.__world5km;
    w.enterPlay(2310, 920, 'car', Math.PI / 2);
    w.setSunHour(14);
    const v = w.fleet.getActiveVehicle(),
      p = v.root.position;
    w.collision.addStaticBox(p.x + 18, p.y - 1, p.z - 4, p.x + 19, p.y + 3, p.z + 4, 'test wall');
  });
  await key.down('w');
  await wait(() => window.__world5km.fleet.getActiveVehicle().damage?.parts.size > 0);
  await key.up('w');
  await shot('11_impact');
  await key.press('l');
  const saved = await page.evaluate(() => {
    const w = window.__world5km,
      v = w.fleet.getActiveVehicle();
    return {
      saved: w.missions.saveGame({ playerState: w.playerState(), fleet: w.fleet, sunHour: 14 }),
      id: v.id,
      hp: v.condition,
      fuel: v.fuel,
      parts: v.damage.parts.size,
      low: v.lowRange,
    };
  });
  assert.ok(saved.saved && saved.hp < 100 && saved.fuel < 100 && saved.low);
  console.log('Impact:', saved);
  await page.reload();
  await page.waitForSelector('#ag-btn-continue:visible');
  await page.click('#ag-btn-continue');
  await wait(() => window.__world5km.fleet.getActiveVehicle()?.loaded);
  const restored = await page.evaluate(() => {
    const v = window.__world5km.fleet.getActiveVehicle();
    return { id: v.id, hp: v.condition, fuel: v.fuel, parts: v.damage?.parts.size, low: v.lowRange };
  });
  assert.deepEqual(restored, {
    id: saved.id,
    hp: saved.hp,
    fuel: saved.fuel,
    parts: saved.parts,
    low: saved.low,
  });
  // Give the live solver a known trip impulse, then let the game loop land.
  await page.evaluate(async () => {
    const w = window.__world5km;
    const { release } = await import('/src/rigid.js');
    w.enterPlay(2320, 920, 'car', Math.PI / 2);
    const v = w.fleet.getActiveVehicle();
    v.speed = 13;
    release(v, 5.8, 9);
  });
  await wait(() => window.__world5km.playerState().airborne);
  await wait(() => {
    const q = window.__world5km.fleet.getActiveVehicle().root.quaternion;
    return 1 - 2 * (q.x * q.x + q.z * q.z) < -0.55;
  });
  await shot('12_roll');
  await wait(() => !window.__world5km.playerState().airborne);
  await key.press('r');
  await wait(() => !window.__world5km.fleet.getActiveVehicle().motion.free);
  await wait(() => document.querySelector('#ag-hp-value').textContent==='HP 100%');
  assert.deepEqual(await page.evaluate(() => {
    const w=window.__world5km, v=w.fleet.getActiveVehicle();
    const saved=w.missions.loadSave().fleet.find(entry=>entry.id===v.id);
    return [v.condition,v.damage==null,v.strikes.length,saved.condition,saved.strikes.length];
  }),[100,true,0,100,0]);
  const repaired = await page.evaluate(() => {
    const w = window.__world5km,
      v = w.fleet.getActiveVehicle();
    const before = w.missions.progress.credits;
    const result = w.missions.buyOrEquipGarageItem('repair', w.fleet);
    return [
      result.ok,
      before - w.missions.progress.credits,
      v.damage == null,
      v.condition,
      v.fuel,
      v.strikes.length,
    ];
  });
  assert.deepEqual(repaired, [true, 50, true, 100, 100, 0]);
  console.log('Reload, deformation replay, flight, inversion, landing, recovery and paid repair passed');
  const supported = await page.evaluate(() => {
    const gl = document.querySelector('#canvas-container canvas').getContext('webgl2');
    window.testLoss = gl.getExtension('WEBGL_lose_context');
    window.testLoss?.loseContext();
    return !!window.testLoss;
  });
  assert.ok(supported);
  await wait(() => window.__world5km.stats().contextLost);
  await page.waitForTimeout(350);
  await page.evaluate(() => window.testLoss.restoreContext());
  await wait(() => !window.__world5km.stats().contextLost && window.__world5km.stats().calls > 0);
  await key.down('w');
  await wait(() => window.__world5km.playerState().speed > 1);
  await key.up('w');
  await shot('13_restored');
  console.log('WebGL loss, restoration and resumed driving passed');
  // Teleport only between objectives. Leave proximity checks, NPC interaction,
  // drivetrain conditions, completion, discovery and rewards to the game.
  for (let completed = 1; completed < 11; completed++) {
    const mission = await page.evaluate(() => {
      const w = window.__world5km;
      const m = w.missions.getActiveMission();
      const target = w.missions.getActiveMarkerWorld();
      w.enterPlay(target.E, target.N, m.kind === 'talk' ? 'foot' : 'car', 0);
      return m;
    });
    console.log('Checkpoint:', mission.id);
    if (mission.kind === 'talk') {
      await page.waitForFunction(
        (id) => window.__world5km.npcs.npcs.find((n) => n.id === id)?.root.visible,
        mission.targetNpcId,
        { timeout: 8000 },
      );
      await page.evaluate((id) => {
        const w = window.__world5km,
          p = w.npcs.npcs.find((n) => n.id === id).root.position;
        w.enterPlay(2500 + p.x + 1.65, 2500 - p.z, 'foot', -Math.PI / 2);
      }, mission.targetNpcId);
      await page.waitForTimeout(250);
      await key.press('e');
    }
    if (mission.crawl) {
      if (!(await game()).lowRange) await key.press('l');
      if (!(await game()).diffLock) await key.press('k');
    }
    await page.waitForFunction(
      (n) => window.__world5km.missions.progress.completedMissions.length === n,
      completed + 1,
      { timeout: 6000 },
    );
  }
  console.log('All 11 objective triggers passed');
  await page.evaluate(() => {
    const w = window.__world5km;
    // The boating test moved this launch and the save correctly kept it there.
    // Start a new journey to check the original dock placement.
    w.startNewGame();
    w.enterPlay(2307.5, 746, 'foot', -Math.PI / 2);
  });
  await wait(() => window.__world5km.fleet.vehicles.find((v) => v.id === 'B01_HarborLaunch').loaded);
  await page.waitForTimeout(450);
  assert.ok(Math.abs((await game()).y - 2.9) < 0.02);
  await shot('14_pier');
  await key.press('f');
  await wait(() => window.__world5km.playerState().animState === 'board_vehicle');
  await wait(() => window.__world5km.playerState().animState === 'sit_drive');
  assert.equal((await game()).vehicleId, 'B01_HarborLaunch');
  await key.press('f');
  await wait(() => window.__world5km.playerState().mode === 'foot');
  assert.ok((await game()).grounded && Math.abs((await game()).y - 2.9) < 0.02);
  console.log('Harbor pier, launch boarding and dry return passed');
  await page.evaluate(() => window.__world5km.enterPlay(2285, 920, 'foot', Math.PI / 2));
  await key.down('w');
  const roster = await page.evaluate(async () => {
    const w = window.__world5km,
      samples = [];
    for (let i = 0; i < 18; i++) {
      const ready = await w.setCharacter(i);
      const before = w.playerState();
      for (let frame = 0; frame < 30; frame++) await new Promise(requestAnimationFrame);
      const p = w.playerState();
      samples.push({
        id: p.charId,
        ready,
        grounded: p.grounded,
        animation: p.animState,
        distance: Math.hypot(p.x - before.x, p.z - before.z),
      });
    }
    return samples;
  });
  await key.up('w');
  require('node:fs').writeFileSync(path.join(dir, 'walking.json'), JSON.stringify(roster, null, 2) + '\n');
  for (const [i, p] of roster.entries()) {
    assert.equal(p.id, 'C' + String(i + 1).padStart(2, '0'));
    assert.ok(p.ready && p.grounded && p.distance > 0.5, JSON.stringify(p));
    assert.equal(p.animation, 'walk');
  }
  console.log('Walking with all 18 playable characters passed');
};
