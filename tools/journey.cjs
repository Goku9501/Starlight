// Run the normal animation loop. Only stage the start of each separate route.
// Movement, transfers and train operation use browser input and real elapsed time.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir = process.env.CAPTURE_DIR || 'audit/route/journey';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19753' } });
let browser, page;
(async () => {
  await new Promise((ok, bad) => {
    server.stdout.once('data', ok);
    server.once('exit', () => bad(Error('No server')));
  });
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({
    viewport: { width: 1152, height: 648 },
    recordVideo: process.env.RECORD
      ? {
          dir: fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'aurelia-journey-')),
          size: { width: 960, height: 540 },
        }
      : undefined,
  });
  page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('crash', () => errors.push('crash'));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8') +
        `
    window.stage=([x,n,h,yaw])=>{
      if(vehicleSystem.isDriving()||transit.riding||boarding.current)throw Error('Finish transfer before staging');
      restoreBoom=false;previousClearance=Infinity;
      player.setWorldPose(x-500,h,500-n,yaw);
      player.root.visible=true;
    };
    window.read=()=>({...player.getInfo(),audio:sound.running,blocked:transit.blocked,riding:transit.riding,stop:transit.stop,
    tram:infra.tramCar.position.x+500,frame:renderer.info.render.frame,phase:boarding.current?.phase,
    arm:camera.position.distanceTo(controls.target),lost:contextLost,drive:vehicleSystem.getDrivingInfo(),
    dust:scene.getObjectByName('Wheel dust')?.visible,
    riders:infra.tramCar.children.filter(c=>c.name==='Tram rider'&&c.visible).length,
    mooring:!!vehicleSystem.getActiveVehicle()?.moor,hint:contextHint.textContent,notice:notice.textContent});
  `,
    }),
  );
  await page.goto('http://127.0.0.1:19753/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  page.setDefaultTimeout(11000);
  const press = (k) => page.keyboard.press(k),
    down = (k) => page.keyboard.down(k),
    up = (k) => page.keyboard.up(k);
  const wait = (fn, timeout = 11000) => page.waitForFunction(fn, null, { timeout });
  const stage = async (...args) => {
    await page.evaluate((a) => stage(a), args);
    await page.waitForTimeout(230);
  };
  const shot = async (name) => {
    const s = await page.evaluate(() => read());
    console.log(
      name,
      'frame',
      s.frame,
      'map',
      ...[s.mx, s.my, s.y, s.arm].map((x) => +x.toFixed(2)),
      s.hint,
      s.phase || '',
    );
    assert.ok(!s.lost && s.arm > 0.85);
    await page.screenshot({ path: dir + '/' + name + '.jpg', type: 'jpeg', quality: 91 });
  };
  await press('p');
  await wait(() => read().active && read().audio);
  await press('h');
  await wait(() => getComputedStyle(document.querySelector('#play-bar')).display === 'none');
  await press('h');
  await wait(() => getComputedStyle(document.querySelector('#play-bar')).display !== 'none');
  await page.locator('#minimap-wrap').click({ position: { x: 20, y: 22 }, modifiers: ['Shift'] });
  await wait(() => document.querySelector('.minimap-header span').textContent.includes('◆'));
  console.log('Audio, HUD visibility and destination marker passed');
  if (!process.env.WATER) {
    await stage(306.95, 586.71, 33.04, Math.PI);
    await wait(() => read().hint.includes('Board'), 75000);
    await page.waitForTimeout(520);
    await shot('platform');
    await press('b');
    await wait(() => read().riding);
    await wait(() => read().tram > 342);
    assert.equal(await page.evaluate(() => read().riders), 2);
    await shot('transit');
    await wait(() => !read().riding, 55000);
    await wait(() => read().mx > 595 && read().grounded);
    await page.waitForTimeout(400);
    await shot('arrival');
    await stage(564, 590, 32.67, Math.PI / 2);
    await wait(() => read().blocked, 20000);
    await wait(() => read().tram < 570.4);
    await page.waitForTimeout(450);
    assert.ok(await page.evaluate(() => read().tram > 570 && read().tram < 570.4));
    await shot('emergency');
    await press('r');
    await wait(() => read().tram < 568);
    await stage(294.32, 583.34, 28, Math.PI / 2);
    await down('w');
    await wait(() => read().mx > 306.55);
    await up('w');
    assert.ok(await page.evaluate(() => read().y > 32.9));
    await shot('stair');
    await down('a');
    await wait(() => read().my > 585.5);
    await up('a');
    await shot('landing');
  }
  await stage(312, 586.51, 33.04, Math.PI);
  await press('e');
  await wait(() => read().sitting);
  await page.waitForTimeout(800);
  await shot('bench');
  await press('e');
  await wait(() => !read().sitting && read().grounded);
  await stage(498, 158.95, 0.89, 0);
  await press('f');
  await wait(() => read().phase === 'approach');
  await page.waitForTimeout(1210);
  await shot('gangway');
  await wait(() => read().phase === 'enter');
  await shot('helm');
  await wait(() => !!read().drive && !read().phase);
  await down('w');
  await wait(() => read().drive.my < 148.7);
  await up('w');
  await down('Space');
  await shot('wash');
  await wait(() => read().drive.speed === 0);
  await up('Space');
  await press('b');
  await wait(() => read().mooring);
  await wait(() => !read().mooring);
  await wait(() => Math.abs(read().drive.my - 152.5) < 0.15);
  await page.waitForTimeout(180);
  await shot('mooring');
  await press('f');
  await wait(() => read().phase === 'disembark');
  await shot('disembark');
  await wait(() => !read().drive && !read().phase && read().grounded);
  await stage(500.63, 160.05, -0.25, Math.PI);
  await wait(() => read().swimming);
  await down('w');
  await wait(() => read().my > 160.45);
  await up('w');
  await shot('swim');
  await press('e');
  await wait(() => read().climbing);
  await page.waitForTimeout(1050);
  await shot('ladder');
  await wait(() => read().grounded && !read().climbing && read().y > 0.8);
  await page.waitForTimeout(160);
  await shot('lower-deck');
  await press('e');
  await wait(() => read().grounded && !read().climbing && read().y > 2);
  await page.waitForTimeout(160);
  await shot('dry');
  await stage(762, 678, 1.61, Math.PI / 4);
  await shot('salt');
  await stage(764.4, 625, 1.61, Math.PI);
  await press('f');
  await wait(() => read().drive?.type === 'V05' && !read().phase);
  await down('w');
  await wait(() => read().drive.my > 636 && read().dust);
  await shot('service-road');
  await up('w');
  await down('Space');
  await wait(() => read().drive.speed === 0);
  await up('Space');
  await wait(() => !read().dust);
  await press('j');
  await press('f');
  await wait(() => !read().drive && !read().phase && read().grounded);
  assert.ok(await page.evaluate(() => read().my > 633 && !read().swimming));
  await shot('service-stop');
  await stage(542, 549, 28.1, 0);
  await shot('plaza');
  await stage(148, 103, 6.55, Math.PI * 0.65);
  await shot('causeway');
  await stage(153, 496, 10, -2.16);
  await page.waitForTimeout(800);
  await shot('quarry');
  await stage(544, 574, 28.12, Math.PI);
  await down('q');
  await down('a');
  await wait(() => read().mx < 542.8);
  await up('a');
  await up('q');
  await shot('crossing');
  await page.locator('#toggle-hud').click();
  await page.locator('.sound-panel summary').click();
  await page.locator('#meter-mode').check();
  await page.locator('#capture-mode').check();
  await page.locator('[data-tod="19.6"]').click();
  await page.locator('#toggle-hud').click();
  await wait(() => document.querySelector('#meter').value.includes('fps'));
  await page.waitForTimeout(800);
  await shot('dusk');
  console.log(await page.evaluate(() => document.querySelector('#meter').value));
  await press('p');
  assert.deepEqual(errors, []);
  console.log('Journey passed');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.exitCode && page) {
      console.log(await page.evaluate(() => window.read?.()).catch(() => null));
      await page.screenshot({ path: dir + '/failed.jpg' }).catch(() => {});
    }
    if (page && process.env.RECORD) {
      const video = page.video();
      await page.context().close();
      await video.saveAs(dir + '/route.webm');
    }
    await browser?.close();
    server.kill();
  });
