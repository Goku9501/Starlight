// Run with Playwright available to Node. All captures and test hooks stay local.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const dir = process.argv[2] || 'audit/verified';
fs.mkdirSync(dir, { recursive: true });
const port = 19736;
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
const started = new Promise((ok, fail) => {
  server.stdout.once('data', ok);
  server.once('exit', () => fail(Error('Cannot start local server')));
});
let browser;
(async () => {
  await started;
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/src/main.js', async (route) => {
    const body =
      fs
        .readFileSync('src/main.js', 'utf8')
        .replace('requestAnimationFrame(animate);', 'if(!window.stepMode) requestAnimationFrame(animate);') +
      `
    window.audit={
     camera,scene,controls,renderer,design,characterEntries,infra,animate,applyTimeOfDay,SECTOR_PRESETS,
     info:()=>({follow:activeFollowId,tween:cameraTween?.endTarget.toArray(),failed:failed.size,lifeTime,paused:lifePaused}),
     shot(p,t,protect=false){
       cameraTween=null;activeFollowId=null;
       camera.position.set(p[0]-500,p[2],500-p[1]);
       controls.target.set(t[0]-500,t[2],500-t[1]);
       controls.update();if(protect){constrainFollowCamera();camera.lookAt(controls.target);}lighting.updateShadowFocus(controls.target);
       vehicleSystem.update(0,keys,player.root.position,false);
       updateVisibility(camera,visibility);
       renderer.render(scene,camera);
       return [renderer.info.render,renderer.domElement.toDataURL('image/jpeg',.92)];
     }
    };`;
    await route.fulfill({ contentType: 'application/javascript', body });
  });
  const url = 'http://127.0.0.1:' + port + '/?world=1km';
  await page.goto(url);
  await page.waitForSelector('#loader.fade-out', { timeout: 90000, state: 'attached' });
  await page.waitForFunction(() => window.audit?.renderer.info.render.frame >= 3);
  await page.evaluate(() => (window.stepMode = true));
  await page.waitForTimeout(1000);
  const status = await page.evaluate(() => [
    document.querySelector('#world-stats').textContent,
    audit.characterEntries.size,
    document.querySelector('#hud-panel').getBoundingClientRect().bottom,
    document.querySelector('#minimap').getBoundingClientRect().top,
  ]);
  console.log('Loaded', status);
  assert.match(status[0], /^84 GLBs/);
  assert.equal(status[1], 18);
  assert.ok(status[2] < status[3]);
  await page.screenshot({ path: dir + '/hud.jpg', quality: 92 });
  await page.evaluate(() => document.querySelector('#toggle-anim').click());
  const snap = () =>
    page.evaluate(() => {
      audit.animate();
      return [audit.infra.tramCar.position.toArray(), audit.info().lifeTime];
    });
  const tram = await snap();
  await page.waitForTimeout(500);
  assert.deepEqual(await snap(), tram);
  await page.evaluate(() => document.querySelector('#toggle-anim').click());
  const next = await snap();
  assert.ok(next[1] > tram[1] && next[1] - tram[1] < 0.051);
  console.log('Pause and resume passed');
  const presets = await page.evaluate(() => audit.SECTOR_PRESETS);
  for (const [i, s] of presets.entries()) {
    const [x, , z] = await page.evaluate((i) => {
      document.querySelectorAll('#camera-presets button')[i].click();
      return audit.info().tween;
    }, i);
    assert.deepEqual([x + 500, 500 - z], s.mapTarget);
  }
  await page.click('#toggle-map');
  const rect = await page.locator('#modal-map-wrap canvas').boundingBox();
  assert.ok(Math.abs(rect.width - rect.height) < 1);
  await page.screenshot({ path: dir + '/map.jpg', quality: 92 });
  await page.mouse.click(rect.x + rect.width * 0.138, rect.y + rect.height * 0.906);
  const [x, , z] = await page.evaluate(() => audit.info().tween);
  assert.ok(Math.abs(x + 362) < 2 && Math.abs(z - 406) < 2);
  console.log('11 fast-travel targets and lighthouse map click passed');
  const shots = presets.map((s) => [s.id, [...s.mapPos, s.y], [...s.mapTarget, s.ty]]);
  shots.push(
    ['lookout', [701, 226, 12.55], [725, 216, 11.05]],
    ['truck-bay', [371, 386, 18.5], [362, 369, 15]],
    ['island-pier', [162, 93, 8], [179, 87, 1.75]],
    ['arches', [215, 460, 24], [190, 495, 31]],
    ['entry', [472, 181, 4.35], [472, 194, 3.25]],
    ['stair-street', [520, 194, 4.4], [520, 210, 4.75]],
    ['waterfront', [454, 153, 6.5], [449, 168, 1.4]],
    ['ascent', [524, 449, 27], [534, 471, 25.6]],
    ['plaza', [544, 511, 31.2], [544, 532, 30.3]],
    ['market-lane', [524, 348, 11.35], [546, 348, 11.45]],
    ['causeway', [205, 60, 48], [202, 134, 3]],
    ['tram', [536, 499, 57], [536, 558, 32]],
    ['promenade', [465, 166, 4], [448, 175, 1.8]],
    ['salt', [810, 540, 38], [768, 580, 5]],
    ['river', [582, 805, 53], [550, 822, 32]],
    ['market-close', [536, 336, 11.5], [536, 342, 10.2]],
    ['station', [571, 564, 38], [588, 590, 32]],
    ['dawn', [540, 147, 25], [488, 212, 6], 8.2],
    ['golden', [540, 147, 25], [488, 212, 6], 17.8],
    ['dusk', [540, 147, 25], [488, 212, 6], 19.6],
  );
  if (process.env.STREETS_ONLY)
    shots.splice(
      0,
      shots.length,
      ...shots.filter(([id]) =>
        [
          'entry',
          'stair-street',
          'waterfront',
          'ascent',
          'plaza',
          'market-lane',
          'oasis',
          'oldtown',
          'downtown',
          'overview',
        ].includes(id),
      ),
    );
  const results = {};
  for (const [id, p, t, hour = 10.5] of shots) {
    const [stat, data] = await page.evaluate(
      ([p, t, h]) => {
        audit.applyTimeOfDay(h);
        return audit.shot(p, t);
      },
      [p, t, hour],
    );
    console.log(id, stat);
    results[id] = stat;
    fs.writeFileSync(dir + '/' + id + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
  }
  fs.writeFileSync(dir + '/render.json', JSON.stringify(results, null, 2) + '\n');
  assert.ok(results.overview.triangles < 3000000 && results.overview.calls < 750);
  if (process.env.STREETS_ONLY) return;
  await page.evaluate(() => audit.applyTimeOfDay(10.5));
  for (let i = 0; i < 18; i++) {
    const [follow, data] = await page.evaluate((i) => {
      const button = document.querySelectorAll('#char-buttons button')[i];
      button.click();
      audit.animate();
      const c = audit.characterEntries.get(button.textContent).obj;
      const result = audit.info().follow;
      const p = c.position;
      const x = p.x + 500,
        y = 500 - p.z,
        h = p.y;
      const view = audit.shot(
        [x + Math.sin(c.rotation.y + 0.35) * 3, y - Math.cos(c.rotation.y + 0.35) * 3, h + 1.42],
        [x, y, h + 0.94],
        true,
      );
      return [result, view[1]];
    }, i);
    assert.equal(follow, 'C' + String(i + 1).padStart(2, '0'));
    if (follow === 'C09') {
      await page.mouse.click(640, 400);
      assert.match(await page.locator('#insp-title').textContent(), /C09/);
      await page.evaluate(() => document.querySelector('#insp-close').click());
      console.log('Harbor captain visible from dock close-up');
    }
    fs.writeFileSync(dir + '/' + follow + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
  }
  console.log('18 follow controls passed');
  await page.evaluate(() => {
    const c = audit.characterEntries.get('C05').obj.position;
    audit.shot([c.x + 501, 497 - c.z, c.y + 1.3], [c.x + 500, 500 - c.z, c.y + 1.02]);
  });
  await page.mouse.click(640, 400);
  assert.match(await page.locator('#insp-title').textContent(), /C05/);
  assert.match(await page.locator('#insp-meta').textContent(), /16 joints/);
  console.log('Inspector picked the market grocer');
  await page.evaluate(() => document.querySelector('#insp-close').click());
  const mini = await page.locator('#minimap-wrap').boundingBox();
  await page.mouse.click(mini.x + mini.width * 0.544, mini.y + mini.height * 0.468);
  const target = await page.evaluate(() => audit.info().tween);
  assert.ok(Math.abs(target[0] - 44) < 6 && Math.abs(target[2] + 32) < 6);
  await page.evaluate(() => audit.shot([544, 500, 40], [544, 532, 30]));
  console.log('Minimap click passed');
  const floor = await page.evaluate(() => {
    audit.camera.position.set(44, -50, -32);
    audit.controls.target.set(44, -55, -34);
    audit.animate();
    return audit.camera.position.y;
  });
  assert.ok(floor >= 29, 'Camera floor');
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 390, height: 844 });
  const layout = await page.evaluate(() =>
    ['.brand-badge', '#hud-panel', '#minimap'].map((sel) =>
      document.querySelector(sel).getBoundingClientRect().toJSON(),
    ),
  );
  assert.ok(layout[0].bottom < layout[1].top && layout[1].bottom < layout[2].top);
  console.log('Phone HUD bounds passed');
  console.log('No browser errors during normal operation');
  await page.route('**/Characters/C01.glb', (route) => route.abort());
  await page.reload();
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  const failure = await page.evaluate(() => [
    audit.info().failed,
    audit.characterEntries.size,
    document.querySelector('#char-buttons button').disabled,
    document.querySelector('#world-stats').textContent,
  ]);
  assert.deepEqual(failure.slice(0, 3), [1, 17, true]);
  assert.match(failure[3], /1 failed/);
  console.log('Missing asset fallback passed', failure);
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
