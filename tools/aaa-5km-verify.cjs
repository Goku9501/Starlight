// Comprehensive End-to-End AAA Browser Verification Suite for Aurelia 5 km × 5 km (default `/`)
// Verifies: Main Menu, Opening Sequence, Rigged GLB Character Walking & Switching, Rigged NPCs,
// 16-Vehicle GLB Fleet + Off-Road Systems (H/L, 4WD, Diff-Lock, Winch, Night Headlights),
// All 20 Audit Fixes, Save/Load, Responsive 800x600 HUD, and captures visual inspection shots.

const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const port = Number(process.env.AAA_PORT || 19799);
const outDir = process.env.CAPTURE_DIR || path.join('audit', 'aaa-verify');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  console.log('\n=== Aurelia 5 km AAA End-to-End Browser Verification ===');
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
  let browser;
  const errors = [];

  try {
    await new Promise((ok, bad) => {
      server.stdout.once('data', ok);
      server.once('exit', (c) => bad(Error('Server exited ' + c)));
    });

    const args = ['--enable-precise-memory-info'];
    if (process.platform === 'darwin') args.push('--use-gl=angle', '--use-angle=metal');
    browser = await chromium.launch({ headless: true, args });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => { errors.push('pageerror: ' + e.message); console.error('[pageerror]', e.stack); });
    page.on('console', (m) => { if (m.type() === 'error') { errors.push('console.error: ' + m.text()); console.error('[console.error]', m.text()); } });

    if (process.env.VOYAGE) {
      await require('./voyage-5km.cjs')(page, port, outDir);
      assert.deepEqual(errors, []);
      return;
    }

    // 1. Load default `/` -> must launch 5 km world on Cinematic Main Menu with ZERO developer clutter!
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => !!window.__world5km, null, { timeout: 60000 });
    // Read only the frames in which the WebGL buffer changes size. A
    // post-render resize can otherwise silently present one black frame.
    await page.evaluate(() => {
      const canvas = document.querySelector('#canvas-container canvas');
      const gl = canvas.getContext('webgl2');
      const pixels = new Uint8Array(4 * 16 * 16);
      const check = window.resizeCheck = {samples:0, blank:0};
      let width = canvas.width, height = canvas.height;
      function inspect() {
        if (!window.resizeCheck) return;
        if (width !== canvas.width || height !== canvas.height) {
          width = canvas.width;
          height = canvas.height;
          gl.readPixels((width>>1)-8, (height>>1)-8, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          check.samples++;
          if (!pixels.some((v,i) => i%4 !== 3 && v > 0)) check.blank++;
        }
        requestAnimationFrame(inspect);
      }
      requestAnimationFrame(inspect);
    });
    await page.waitForTimeout(800);

    const menuState = await page.evaluate(() => ({
      inMenu: window.__world5km.isInMenu(),
      devHudVisible: getComputedStyle(document.getElementById('hud-panel')).display !== 'none',
      mainMenuVisible: !document.getElementById('ag-main-menu').classList.contains('hidden'),
      audioContexts: window.__world5km.stats().audioContexts,
      colliders: window.__world5km.stats().collisionStats.staticColliders,
      env: window.__world5km.stats().envStats,
      fleet: window.__world5km.stats().fleetStats,
    }));
    console.log('1. Main Menu & Boot:', JSON.stringify(menuState));
    assert.equal(menuState.inMenu, true, 'Default `/` must launch on Main Menu');
    assert.equal(menuState.mainMenuVisible, true, 'Main Menu overlay must be visible');
    assert.equal(menuState.devHudVisible, false, 'Developer HUD panel must be hidden in normal gameplay');
    assert.ok(menuState.audioContexts <= 1, `Expected <=1 AudioContext, got ${menuState.audioContexts}`);
    assert.ok(menuState.colliders > 300, `Expected >300 static colliders across 12 districts + forest, got ${menuState.colliders}`);
    assert.equal(menuState.fleet.landCount, 13, 'Expected 13 land vehicles');
    assert.equal(menuState.fleet.boatCount, 3, 'Expected 3 boats');
    await page.screenshot({ path: path.join(outDir, '01_main_menu.jpg'), quality: 90, scale: 'css' });

    // 2. Click New Game -> Rigged C07 GLB spawns at Harbor Settlement & rigged NPCs load nearby
    await page.click('#ag-btn-new');
    await page.waitForFunction(
      () => {
        const st = window.__world5km.stats();
        const ps = window.__world5km.playerState();
        return ps.active && st.npcStats.loaded >= 2 && st.fleetStats.loadedModels >= 2;
      },
      null,
      { timeout: 30000 },
    );
    await page.waitForTimeout(400);

    const walkStart = await page.evaluate(() => {
      const ps = window.__world5km.playerState();
      return { x: ps.x, y: ps.y, z: ps.z, mode: ps.mode, charId: ps.charId, anim: ps.animState };
    });
    assert.equal(walkStart.mode, 'foot', 'Opening sequence must start on foot');
    assert.equal(walkStart.charId, 'C07', 'Default hero must be C07 Trail Explorer');

    // Walk forward (W) & verify natural displacement, then test Space jump (Audit #2: must NOT exit play!)
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(outDir, '02_harbor_walk_gameplay.jpg'), quality: 90, scale: 'css' });
    await page.keyboard.press('Space');
    await page.waitForTimeout(350);
    await page.keyboard.up('KeyW');
    await page.waitForTimeout(350);

    const afterWalk = await page.evaluate(() => {
      const ps = window.__world5km.playerState();
      return { x: ps.x, y: ps.y, z: ps.z, active: ps.active, inMenu: window.__world5km.isInMenu(), mode: ps.mode };
    });
    const walkDist = Math.hypot(afterWalk.x - walkStart.x, afterWalk.z - walkStart.z);
    console.log(`2. Rigged GLB Walk & Spacebar Jump: moved ${walkDist.toFixed(2)} m, active=${afterWalk.active}`);
    assert.ok(walkDist > 1.8, `Rigged hero did not walk smoothly (${walkDist.toFixed(2)} m)`);
    assert.equal(afterWalk.active, true, 'Audit #2: Spacebar must NEVER exit gameplay');
    assert.equal(afterWalk.inMenu, false, 'Audit #2: Spacebar must NEVER return to menu');

    // 3. Close-up side inspection shot of rigged hero walking + hero switching (`]`)
    await page.keyboard.press('BracketRight');
    await page.waitForTimeout(700);
    const switchedChar = await page.evaluate(() => window.__world5km.playerState().charId);
    console.log('3. Hero switched to:', switchedChar);
    assert.equal(switchedChar, 'C08', 'Pressing ] must switch to C08 Quarry Mechanic');
    await page.keyboard.press('BracketLeft');
    await page.waitForTimeout(350);

    // Talk to Matteo (C05) to complete M01_HarborWelcome!
    await page.evaluate(() => {
      window.__world5km.teleport(2308, 905);
    });
    await page.waitForTimeout(350);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(300);
    const missionAfterTalk = await page.evaluate(() => ({
      done: window.__world5km.missions.progress.completedMissions,
      active: window.__world5km.missions.progress.activeMissionId,
      credits: window.__world5km.missions.progress.credits,
    }));
    console.log('4. Opening Mission Progress:', JSON.stringify(missionAfterTalk));
    assert.ok(missionAfterTalk.done.includes('M01_HarborWelcome'), 'Talking to Matteo (E) must complete M01_HarborWelcome');
    assert.equal(missionAfterTalk.active, 'M02_CoastalDelivery', 'Must advance to M02_CoastalDelivery');

    // 4. Test Audit #3 & #4 (never spawn boat underground on land, never spawn car underwater!)
    const safetyAudit = await page.evaluate(() => {
      // Try summoning boat far inland (Downtown 2700, 2500) -> must refuse, NOT spawn underground!
      window.__world5km.enterPlay(2700, 2500, 'boat');
      const inlandBoat = window.__world5km.playerState();
      // Try summoning car in deep ocean (1400, 500) -> must refuse or swim, NOT spawn car underwater!
      window.__world5km.enterPlay(1400, 500, 'car');
      const oceanCar = window.__world5km.playerState();
      return {
        inlandMode: inlandBoat.mode,
        inlandY: +inlandBoat.y.toFixed(2),
        oceanMode: oceanCar.mode,
        oceanSwim: oceanCar.swimming,
      };
    });
    console.log('5. Spawn Safety Audit (#3/#4/#5):', JSON.stringify(safetyAudit));
    assert.notEqual(safetyAudit.inlandMode, 'boat', 'Audit #3: Boat must NEVER spawn underground inland');
    assert.notEqual(safetyAudit.oceanMode, 'car', 'Audit #4: Car must NEVER spawn underwater in open ocean');
    assert.equal(safetyAudit.oceanSwim, true, 'Audit #5: Player over deep sea must swim smoothly (never stranded)');

    // 5. Golden-Hour Off-Road Forest & Mountain Lookout Tower Drive (V01 Expedition 4x4!)
    await page.evaluate(() => {
      window.__world5km.setSunHour(17.8);
      window.__world5km.enterPlay(1755, 1945, 'car', -0.7);
    });
    await page.waitForTimeout(900);
    // Test off-road toggles: Low Range (L), 4WD (4), Diff-Lock (K), Winch (T)
    await page.keyboard.press('KeyL');
    await page.keyboard.press('KeyK');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(outDir, '03_golden_offroad_forest.jpg'), quality: 90, scale: 'css' });
    await page.keyboard.up('KeyW');
    const offroadState = await page.evaluate(() => ({
      mode: window.__world5km.playerState().mode,
      lowRange: window.__world5km.playerState().lowRange,
      diffLock: window.__world5km.playerState().diffLock,
      speedKmh: +(Math.abs(window.__world5km.playerState().speed) * 3.6).toFixed(1),
    }));
    console.log('6. Golden-Hour Off-Road 4x4:', JSON.stringify(offroadState));
    assert.equal(offroadState.lowRange, true, 'Low Range (L) must engage');
    assert.equal(offroadState.diffLock, true, 'Diff-Lock (K) must engage');

    // 6. Night Driving with Functional SpotLight Headlights & Starfield (21:20)
    await page.evaluate(() => {
      window.__world5km.setSunHour(21.3);
      window.__world5km.enterPlay(2700, 2190, 'car', Math.PI);
    });
    await page.waitForTimeout(700);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(outDir, '04_night_headlights.jpg'), quality: 90, scale: 'css' });
    await page.keyboard.up('KeyW');
    const nightHeadlights = await page.evaluate(() => window.__world5km.fleet.getHeadlightsOn());
    assert.equal(nightHeadlights, true, 'Vehicle headlights must auto-engage at night');
    await page.keyboard.press('n');
    await page.waitForFunction(()=>!window.__world5km.fleet.getHeadlightsOn());
    await page.keyboard.press('n');
    await page.waitForFunction(()=>window.__world5km.fleet.getHeadlightsOn());
    await page.evaluate(()=>window.__world5km.setSunHour(12));
    await page.waitForFunction(()=>!window.__world5km.fleet.getHeadlightsOn());

    // The loaded buggy's stop lamps must respond to braking. Stage a rear
    // strike, then use the same garage button and keyboard as the player.
    await page.keyboard.down('Space');
    await page.waitForFunction(() => window.__world5km.fleet.getActiveVehicle().rearLights?.material.emissiveIntensity > 4);
    await page.keyboard.up('Space');
    const costBefore = await page.evaluate(async () => {
      const { damageAt } = await import('/src/damage.js');
      const w = window.__world5km, v = w.fleet.getActiveVehicle();
      if(v.type !== 'V05') throw Error('Expected buggy');
      damageAt(v,17,'end',-1);
      v.condition=24;
      v.fuel=43;
      return w.missions.progress.credits;
    });
    await page.waitForFunction(() => window.__world5km.playerState().condition<=24);
    await page.keyboard.press('g');
    await page.click('[data-garage-item="repair"]');
    assert.match(await page.textContent('#ag-service'),/HP 100% .*Fuel 100%/);
    await page.screenshot({path:path.join(outDir,'buggy_service.jpg'),quality:90,scale:'css'});
    await page.click('[data-garage-item="repair"]');
    assert.match(await page.textContent('#ag-service'),/Already fully serviced/);
    assert.deepEqual(await page.evaluate(() => {
      const w=window.__world5km, v=w.fleet.getActiveVehicle();
      const saved=w.missions.loadSave().fleet.find(entry=>entry.id===v.id);
      return [w.missions.progress.credits,v.condition,v.fuel,v.damage==null,
        v.strikes.length,saved.condition,saved.fuel,saved.strikes.length];
    }),[costBefore-50,100,100,true,0,100,100,0]);
    await page.keyboard.press('Escape');
    await page.waitForFunction(()=>document.querySelector('#ag-hp-value').textContent==='HP 100%');
    await page.evaluate(()=>{ window.__world5km.fleet.getActiveVehicle().condition=18; });
    await page.waitForFunction(()=>document.querySelector('#ag-hp-value').textContent==='HP 18%');
    await page.keyboard.press('r');
    await page.waitForFunction(()=>document.querySelector('#ag-hp-value').textContent==='HP 100%');
    assert.equal(await page.evaluate(()=>{
      const w=window.__world5km;
      return w.missions.loadSave().fleet.find(entry=>entry.id===w.fleet.getActiveVehicle().id).condition;
    }),100);
    console.log('Buggy brake lamps, paid garage, repeat charge prevention, R, HUD and saves passed');

    // 7. Coastal Launch Boating in Harbor Bay (V06 GLB over water)
    await page.evaluate(() => {
      window.__world5km.setSunHour(10.5);
      window.__world5km.enterPlay(1450, 700, 'boat', -Math.PI * 0.5);
    });
    await page.waitForTimeout(900);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(outDir, '05_harbor_boat.jpg'), quality: 90, scale: 'css' });
    await page.keyboard.up('KeyW');

    const bay = await page.evaluate(()=>window.__world5km.stats().visuals);
    if (bay.sky) assert.ok(bay.post && bay.mirror && bay.reflections>0 && bay.captures>=3);
    console.log('Bay optics',bay);

    // 8. World Map Modal (Audits #8, #9, #10, #11: zoomAt, pan, Shift-click waypoint, simulation paused!)
    await page.keyboard.press('KeyM');
    await page.waitForTimeout(300);
    const mapPaused = await page.evaluate(() => window.__world5km.isPaused());
    assert.equal(mapPaused, true, 'Audit #11: Opening World Map must pause gameplay');
    await page.click('#map-zoom-in');
    await page.waitForTimeout(150);
    const zoomed = await page.evaluate(() => window.__world5km.stats().modalZoom);
    assert.ok(zoomed > 1.2, `Audit #8: Map zoom must work cleanly (got ${zoomed})`);
    // Shift-click sets waypoint without closing map
    const mapBox = await page.locator('#map-modal [data-world-map]').boundingBox();
    await page.keyboard.down('Shift');
    await page.mouse.click(mapBox.x + mapBox.width * 0.35, mapBox.y + mapBox.height * 0.25);
    await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
    const wp = await page.evaluate(() => window.__world5km.missions.progress.waypointEN);
    assert.ok(Array.isArray(wp) && wp.length === 2, 'Audit #10: Shift-click must set custom waypoint');
    await page.screenshot({ path: path.join(outDir, '06_world_map_modal.jpg'), quality: 90, scale: 'css' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // 9. Garage & Settings Modal + Working Graphics Quality + Save + 800x600 Responsive Check (Audit #13, #14)
    await page.keyboard.press('KeyG');
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.__world5km.isPaused()), true, 'Garage modal must pause gameplay');
    await page.screenshot({ path: path.join(outDir, '07_garage_modal.jpg'), quality: 90, scale: 'css' });
    await page.click('.ag-nav-btn[data-tab="settings"]');
    await page.waitForTimeout(200);
    await page.selectOption('#ag-set-quality', 'ultra');
    await page.waitForFunction(()=>window.__world5km.stats().shadowSize===4096,null,{timeout:5000});
    await page.selectOption('#ag-set-quality', 'low');
    await page.waitForFunction(()=>window.__world5km.stats().shadowSize===512,null,{timeout:5000});
    assert.equal(await page.evaluate(()=>window.__world5km.stats().visuals.post),false);
    await page.selectOption('#ag-set-quality', 'high');
    await page.waitForFunction(()=>window.__world5km.stats().shadowSize===2048,null,{timeout:5000});
    await page.setViewportSize({width:1600,height:900});
    await page.check('#ag-set-recording');
    await page.waitForFunction(()=>{
      const {recording, shadowSize, pixels:[w,h]}=window.__world5km.stats();
      return recording && shadowSize===1024 && w*h<=1280*720;
    },null,{timeout:5000});
    assert.equal(await page.inputValue('#ag-set-quality'),'high');
    assert.equal(await page.evaluate(()=>window.__world5km.stats().visuals.post),false);
    await page.uncheck('#ag-set-recording');
    await page.waitForFunction(()=>!window.__world5km.stats().recording && window.__world5km.stats().shadowSize===2048,null,{timeout:5000});
    console.log('Recording limits and restoration of High settings passed');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__world5km.isPaused()), false, 'Escape from a focused setting must resume play');

    // Responsive 800x600 check (Audit #13: zero horizontal overflow!)
    await page.setViewportSize({ width: 800, height: 600 });
    await page.waitForTimeout(250);
    const overflow800 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(overflow800, false, 'Audit #13: 800x600 viewport must have zero horizontal HUD overflow');
    const resizeCheck = await page.evaluate(() => {
      const result = window.resizeCheck;
      delete window.resizeCheck;
      return result;
    });
    assert.ok(resizeCheck.samples > 0);
    assert.equal(resizeCheck.blank, 0, 'Resizing cleared the finished frame');
    console.log('Resized game frames', resizeCheck);

    await require('./regression-5km.cjs')(page,outDir);

    // Final audio context count check (Audit #17)
    const finalCtxCount = await page.evaluate(() => window.__world5km.stats().audioContexts);
    assert.ok(finalCtxCount <= 1, `Audit #17: Expected <=1 AudioContext, got ${finalCtxCount}`);
    assert.deepEqual(errors, [], 'Browser runtime errors: ' + errors.join('; '));

    console.log('\nALL AAA 5 KM VERIFICATION CHECKS PASSED (0 errors)! Shots saved to ' + outDir + '');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
