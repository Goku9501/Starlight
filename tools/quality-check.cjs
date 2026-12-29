// Deterministic composition counts and checks for the two loading milestones.
const { chromium } = require('playwright');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dir = process.env.CAPTURE_DIR || 'audit/performance/quality';
// Optionally compare a committed game revision without touching the worktree.
const baseline = process.env.BASELINE;
const scripts = new Map();
for (const name of fs.readdirSync('src').filter((n) => n.endsWith('.js'))) {
  const file = 'src/' + name;
  if (
    baseline &&
    !execFileSync('git', ['ls-tree', '--name-only', baseline, '--', file], { encoding: 'utf8' }).trim()
  )
    continue;
  scripts.set(
    name,
    baseline
      ? execFileSync('git', ['show', baseline + ':' + file], { encoding: 'utf8' })
      : fs.readFileSync(file, 'utf8'),
  );
}
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: 19787 } });
let browser;
(async () => {
  await once(server.stdout, 'data');
  browser = await chromium.launch({
    args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 832 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  let bytes = 0;
  page.on('response', (res) => {
    if (res.url().endsWith('.glb')) bytes += Number(res.headers()['content-length'] || 0);
  });
  const body =
    scripts.get('main.js') +
    `
    window.measureScene=(x,n,y)=>{
      camera.position.set(x-500,y,500-n);
      camera.lookAt(x-500,y-1.8,500-n-10);
      camera.fov=58; camera.updateProjectionMatrix();
      lighting.updateShadowFocus(controls.target);
      vehicleSystem.update(0,keys,player.root.position,false);
      updateVisibility(camera,visibility);
      const totals={};
      const original=renderer.renderBufferDirect;
      renderer.renderBufferDirect=function(cam,world,g,m,obj,group){
        if (cam===camera) {
          const asset=obj.userData.instancedMeta?.name || '';
          const key=obj.isSkinnedMesh?'characters':/^[BH]\\d/.test(asset)?'buildings':asset.slice(0,2)||'other';
          const count=Math.min(g.index?.count??g.attributes.position.count,g.drawRange.count);
          totals[key]=(totals[key]||0)+Math.floor(count/3)*(obj.isInstancedMesh?obj.count:1);
        }
        return original.apply(this,arguments);
      }
      try { renderer.render(scene,camera) } finally {renderer.renderBufferDirect=original}
      return { ...renderer.info.render,totals,shadow:lighting.sun.shadow.map?.width,
        pixels:[renderer.domElement.width,renderer.domElement.height],jpeg:renderer.domElement.toDataURL('image/jpeg',.83)};
    };
    window.forceOverload=()=>{ fpsFrames=14; sampleStart=performance.now()-1100; };
    window.readLoad=()=>({ms:performance.now(),loaded:loadedCount,files:totalUnique,failed:failed.size,ready:!togglePlayBtn.disabled,
      active:player.isActive(),hero:player.getInfo().my,vehicles:vehicleSystem.vehicles.length});
  `;
  scripts.set('main.js', body);
  await page.route('**/src/*.js', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: scripts.get(r.request().url().split('/').pop()),
    }),
  );
  await page.goto('http://127.0.0.1:19787/?world=1km');
  const results = {};
  const wait = (selector) => page.waitForSelector(selector, { state: 'attached', timeout: 90000 });
  if (!baseline) {
    await wait('#loader.spawn-ready');
    const spawn = (results.spawn = await page.evaluate(() => readLoad()));
    console.log('Spawn', spawn);
    assert.ok(spawn.ready && spawn.loaded < spawn.files && spawn.vehicles > 0);
    await page.keyboard.press('p');
    await page.keyboard.down('w');
    await page.waitForFunction((n) => readLoad().active && readLoad().hero > n + 0.3, spawn.hero);
    results.walk = await page.evaluate(() => readLoad());
    assert.ok(results.walk.loaded < results.walk.files || results.walk.vehicles < 16);
    await page.keyboard.up('w');
    await page.keyboard.press('p');
  }
  await wait('#loader.fade-out');
  results.full = await page.evaluate(() => readLoad());
  results.glbBytes = bytes;
  assert.equal(results.full.failed, 0);
  assert.equal(results.full.loaded, 84);
  assert.equal(results.full.vehicles, 16);
  console.log('Full', results.full);
  for (const level of baseline ? ['high'] : ['high', 'medium', 'low']) {
    if (!baseline)
      await page.evaluate((value) => {
        const select = document.querySelector('#quality');
        select.value = value;
        select.dispatchEvent(new Event('change'));
      }, level);
    for (const [area, ...args] of [
      ['town', 472, 193, 5.35],
      ['country', 868, 622, 15.4],
    ]) {
      const { jpeg, ...summary } = await page.evaluate((args) => measureScene(...args), args);
      fs.writeFileSync(dir + '/' + area + '-' + level + '.jpg', Buffer.from(jpeg.split(',')[1], 'base64'));
      results[area + '-' + level] = summary;
      console.log(level, area, JSON.stringify(summary));
    }
  }
  if (!baseline) {
    for (const [level, size] of [
      ['high', 2048],
      ['medium', 1024],
      ['low', 512],
    ]) {
      assert.equal(results['town-' + level].shadow, size);
    }
    assert.ok(results['town-low'].pixels[0] < results['town-medium'].pixels[0]);
    assert.ok(results['town-medium'].pixels[0] < results['town-high'].pixels[0]);
    assert.ok(results['town-low'].triangles < results['town-high'].triangles);
    assert.ok(bytes > 0 && bytes < 70000000, 'Expected Meshopt transfer');
    // Feed a synthetic overload through the real meter in this separate
    // diagnostic only, then verify the user override and persisted settings.
    await page.evaluate(() => window.forceOverload());
    await page.waitForFunction(
      (w) => document.querySelector('#canvas-container canvas').width < w,
      results['town-low'].pixels[0],
    );
    results.reducedWidth = await page.evaluate(
      () => document.querySelector('#canvas-container canvas').width,
    );
    await page.evaluate(() => document.querySelector('#auto-resolution').click());
    assert.equal(
      await page.evaluate(() => document.querySelector('#canvas-container canvas').width),
      results['town-low'].pixels[0],
    );
    await page.reload();
    await wait('#loader.fade-out');
    const saved = await page.evaluate(() => [
      document.querySelector('#quality').value,
      document.querySelector('#auto-resolution').checked,
    ]);
    assert.deepEqual(saved, ['low', false]);
    console.log('Checked active resolution reduction and persisted overrides.', results.reducedWidth);
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(dir + '/views.json', JSON.stringify(results, null, 2));
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
