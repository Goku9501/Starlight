// Run the normal animation loop. Only stage the start of each separate route.
// Acceleration, braking and steering use browser input and real elapsed time.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir = process.env.CAPTURE_DIR || 'audit/handling/road';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19755' } });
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
          dir: fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'aurelia-driving-')),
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

    window.stage=([type,x,n,h])=>{
      const v=vehicleSystem.vehicles.find(v=>v.type===type);
      if(!vehicleSystem.restore({id:v.id,x:x-500,y:h,z:500-n,yaw:Math.PI}))
        throw Error('No clear road at '+[x,n]);
      restoreBoom=false; previousClearance=Infinity;
      updatePlayUI();
    };
    window.read=()=>({...vehicleSystem.getDrivingInfo(),lost:contextLost,
      truck:500-vehicleSystem.vehicles.find(v=>v.type==='V04').root.position.z,
      frame:renderer.info.render.frame,cruise,impact:vehicleSystem.getActiveVehicle()?.impact});
    `,
    }),
  );
  await page.goto('http://127.0.0.1:19755/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  page.setDefaultTimeout(10000);
  const down = (k) => page.keyboard.down(k),
    up = (k) => page.keyboard.up(k);
  const wait = (fn) => page.waitForFunction(fn);
  const get = () => page.evaluate(() => read());
  const stage = async (type, x, n, h) => {
    await page.evaluate((args) => stage(args), [type, x, n, h]);
    await page.waitForTimeout(320);
  };
  const shot = async (name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 92 });
  // Isolate the measurements from random passing traffic with the game's
  // Pause Life control. The live suite drives the same solver with traffic.
  await page.locator('#toggle-anim').click();
  await page.keyboard.press('p');
  const distances = [];
  for (const [name, x, n, h] of [
    ['highway', 868, 604, 12],
    ['service', 761, 604, 1.67],
  ]) {
    await stage('V02', x, n, h);
    await down('w');
    await wait(() => read().speed >= 50 / 3.6);
    await up('w');
    const begin = await get();
    await down('Space');
    await shot(name + '-brake');
    await wait(() => read().speed === 0);
    await up('Space');
    const end = await get();
    const distance = end.my - begin.my;
    console.log(
      name,
      begin.surface,
      'brake from',
      begin.kmh,
      'km/h in',
      distance.toFixed(2),
      'm. Impact',
      end.impact,
    );
    assert.ok(!end.lost && end.impact === 0 && distance > 9 && distance < 25);
    distances.push(distance);

    await down('s');
    await wait(() => read().speed < -3);
    await up('s');
    await shot(name + '-reverse');
    await down('Space');
    await wait(() => read().speed === 0);
    await up('Space');
    assert.ok((await get()).my < end.my - 1, 'failed reverse');
  }
  assert.ok(distances[1] > distances[0] * 1.24, 'insufficient grip contrast');

  await stage('V04', 867.8, 604, 12);
  await down('w');
  await wait(() => read().speed > 7);
  await up('w');
  const coast = await get();
  await page.waitForTimeout(1100);
  const after = await get();
  console.log('Hauler coast', coast.speed.toFixed(2), 'to', after.speed.toFixed(2), 'm/s');
  assert.ok(after.speed < coast.speed && after.speed > coast.speed - 1.9);
  await shot('hauler');
  await down('Space');
  await wait(() => read().speed === 0);
  await up('Space');

  // Retain the stopped truck on this stretch for a rear impact, then
  // restart the buggy on a different stretch for the independent skid.
  const parked = await get();
  await stage('V05', 867.8, 608, 12);
  await page.keyboard.press('c');
  await wait(() => read().impact > 4);
  await wait(() => !read().cruise);
  await down('Space');
  await wait(() => read().speed === 0);
  await page.waitForTimeout(500);
  await up('Space');
  const hit = await get();
  console.log(
    'Hauler displacement',
    (hit.truck - parked.my).toFixed(3),
    'm, separation',
    (hit.truck - hit.my).toFixed(3),
    'm',
  );
  assert.ok(hit.truck > parked.my + 0.01 && hit.truck - hit.my >= 4.55 && hit.truck - parked.my < 1);
  await shot('contact');
  await down('s');
  await page.waitForFunction((n) => read().my < n - 2, hit.my);
  await up('s');
  await down('Space');
  await wait(() => read().speed === 0);
  await up('Space');
  await stage('V05', 868, 648, 12);
  await down('w');
  await down('Shift');
  await wait(() => read().speed > 12);
  await up('w');
  await up('Shift');
  await down('a');
  await down('x');
  await wait(() => Math.abs(read().lateral) > 1);
  const slide = await get();
  await up('a');
  await up('x');
  await shot('slide');
  await down('Space');
  await wait(() => Math.hypot(read().speed, read().lateral) < 0.02);
  await up('Space');
  const stop = await get();
  console.log(
    'Handbrake lateral speed',
    slide.lateral.toFixed(2),
    'm/s, yaw rate',
    slide.yawRate.toFixed(2),
    'rad/s. Stopped at',
    stop.mx.toFixed(2),
    stop.my.toFixed(2),
  );
  assert.ok(slide.yaw > Math.PI && !stop.lost && !stop.impact);
  await page.keyboard.press('p');
  assert.deepEqual(errors, []);
  console.log('Driving checks passed.');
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
      await video.saveAs(dir + '/driving.webm');
    }
    await browser?.close();
    server.kill();
  });
