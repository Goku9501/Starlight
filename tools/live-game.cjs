// This test runs the real animation loop. Drive only through keyboard and
// pointer input. The injected callback reads state without moving the game.
const { chromium } = require('playwright');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const { spawn } = require('node:child_process'),
  { once } = require('node:events');
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19748' } });
const dir = process.env.CAPTURE_DIR || 'audit/live';
fs.mkdirSync(dir, { recursive: true });
let browser;
(async () => {
  await once(server.stdout, 'data');
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const recordVideo = process.env.RECORD
    ? {
        dir: fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'aurelia-webm-')),
        size: { width: 960, height: 540 },
      }
    : undefined;
  const context = await browser.newContext({ viewport: { width: 1152, height: 648 }, recordVideo });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('crash', () => errors.push('renderer crashed'));
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8') +
        `
window.readSession=()=>({
 ...player.getInfo(),cruise, mapOpen,drive:vehicleSystem.getDrivingInfo(),transition:boarding.current?.phase,
 frames:renderer.info.render.frame,lost:contextLost,people:pathWalkers.filter(w=>w.isCharacter).length,
 walking:pathWalkers.filter(w=>w.isCharacter&&w.pace>.1).length
});`,
    }),
  );
  const read = () => page.evaluate(() => readSession());
  const shot = (name) => page.screenshot({ path: dir + '/' + name + '.jpg', type: 'jpeg', quality: 92 });
  const press = (k) => page.keyboard.press(k);
  const wait = (condition) => page.waitForFunction(condition);
  await page.goto('http://127.0.0.1:19748/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 100000 });
  await press('p');
  await wait(() => readSession().active);
  const first = await read();
  assert.equal(first.people, 25);
  await page.keyboard.down('ArrowUp');
  await wait(() => readSession().my > 187.6);
  await page.keyboard.down('Shift');
  await wait(() => readSession().speed > 4.6);
  await shot('sprint');
  await press('Space');
  await wait(() => !readSession().grounded);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Shift');
  await wait(() => readSession().grounded);
  await press('r');
  await page.keyboard.down('w');
  await wait(() => readSession().speed > 1);
  await page.keyboard.down('Meta');
  await page.keyboard.up('Meta');
  await page.keyboard.up('w');
  await wait(() => readSession().speed < 0.05);
  await press('r');
  await page.locator('#cruise').click();
  await wait(() => readSession().cruise && readSession().my > 187.1);
  await press('m');
  await wait(() => readSession().mapOpen && !readSession().cruise);
  await press('m');
  await press('r');
  console.log('Walking, sprint, jump, map and cruise passed');
  await press('f');
  await wait(() => readSession().transition === 'enter');
  await shot('board');
  await wait(() => !!readSession().drive && !readSession().transition);
  await press('c');
  await wait(() => readSession().drive.speed > 6);
  // Pull right from the west curb, then unwind the steering in the lane.
  const yaw = (await read()).drive.yaw;
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((start) => readSession().drive.yaw < start - 0.075, yaw);
  await page.keyboard.up('ArrowRight');
  await wait(() => readSession().drive.mx > 470);
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction((start) => readSession().drive.yaw > start - 0.09, yaw);
  await page.keyboard.up('ArrowLeft');
  await wait(() => readSession().drive.speed > 10);
  await shot('drive');
  await press('c');
  await wait(() => !readSession().cruise && Math.abs(readSession().drive.speed) < 0.08);
  await press('f');
  await wait(() => !readSession().drive && !readSession().transition);
  console.log('Approach, enter, drive, steer, brake and exit passed');
  await press('r');
  for (let i = 0; i < 10; i++) await press(']');
  await wait(() => readSession().id === 'C17');
  await page.keyboard.down('ArrowUp');
  await page.keyboard.down('Shift');
  await wait(() => readSession().speed > 4.6);
  await shot('dress');
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('Shift');
  await press('r');
  await page.keyboard.down('ArrowDown');
  await wait(() => readSession().my < 174.2);
  await page.keyboard.up('ArrowDown');
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => readSession().mx < 449.1, null, { timeout: 24000 });
  await page.keyboard.up('ArrowLeft');
  if ((await read()).my > 172) {
    await page.keyboard.down('ArrowDown');
    await wait(() => readSession().my < 171);
    await page.keyboard.up('ArrowDown');
  }
  await page.locator('#ferry').waitFor({ state: 'visible' });
  await shot('ferry');
  await press('t');
  await wait(() => readSession().mx < 180);
  await page.waitForFunction(() => document.querySelector('#ferry').textContent.includes('West Pier'));
  await shot('island');
  await page.keyboard.down('ArrowUp');
  await wait(() => readSession().mx < 158.3 && readSession().y > 6.4);
  await page.keyboard.up('ArrowUp');
  await shot('summit');
  await page.keyboard.down('ArrowDown');
  await wait(() => readSession().mx > 172.2 && readSession().y < 2.5);
  await page.keyboard.up('ArrowDown');
  await page.locator('#ferry').waitFor({ state: 'visible' });
  console.log('Ascended and descended lighthouse steps');
  await press('t');
  await wait(() => readSession().mx > 440);
  console.log('On foot to West Pier and round trip to Lighthouse Isle passed');
  const end = await read();
  console.log(
    'Rendered frames',
    end.frames - first.frames,
    'pedestrians walking',
    end.walking,
    'context lost',
    end.lost,
  );
  assert.ok(!end.lost && end.frames - first.frames > 90);
  await press('p');
  assert.equal((await read()).active, false);
  assert.deepEqual(errors, []);
  if (recordVideo) {
    const video = page.video();
    await context.close();
    await video.saveAs(dir + '/play.webm');
    await video.delete();
  }
  console.log('Live gameplay passed');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.exitCode && browser?.contexts()[0]?.pages()[0]) {
      const page = browser.contexts()[0].pages()[0];
      console.log(await page.evaluate(() => window.readSession?.()).catch(() => null));
      await page.screenshot({ path: dir + '/failed.jpg' }).catch(() => {});
    }
    await browser?.close();
    server.kill();
  });
