const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
// Stage only the approach. Keyboard input, the solver, camera collision
// and rendering use the normal game loop on the coastal highway.
const dir = process.env.CAPTURE_DIR || 'audit/handling/steering';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: 19768 } });
let browser;
(async () => {
  await new Promise((resolve) => server.stdout.once('data', resolve));
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 832 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8') +
        `
    let since=0;
    window.traces=[];
    window.stage=([type,n])=>{
      const v=vehicleSystem.vehicles.find(v=>v.type===type);
      if(!vehicleSystem.restore({id:v.id,x:369,y:12,z:500-n,yaw:Math.PI}))throw Error('blocked '+type);
      restoreBoom=false;previousClearance=Infinity;
      v.speed=50/3.6;setCruise(true);updatePlayUI();
      window.traces=[];since=0;
    };
    window.addEventListener('keydown',e=>{if(e.key==='a'&&!e.repeat)since=performance.now()});
    function capture(){
      if(since){
        const v=vehicleSystem.getActiveVehicle();
        const yaw=Math.atan2(controls.target.x-camera.position.x,controls.target.z-camera.position.z);
        const diff=v.yaw-yaw;
        traces.push({t:performance.now()-since,delta:Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff)))*180/Math.PI,
          r:v.motion.yawRate,w:v.motion.roadAngle,kmh:v.speed*3.6,air:!!v.motion.free,impact:v.impact,lost:contextLost});
      }
      requestAnimationFrame(capture);
    }
    requestAnimationFrame(capture);`,
    }),
  );
  await page.goto('http://127.0.0.1:19768/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  await page.locator('#toggle-anim').click();
  await page.keyboard.press('p');
  for (const [type, n] of [
    ['V04', 625],
    ['V02', 610],
    ['V05', 595],
    ['V01', 580],
    ['V03', 565],
  ]) {
    await page.evaluate((args) => stage(args), [type, n]);
    await page.waitForTimeout(450);
    await page.keyboard.down('a');
    await page.waitForTimeout(400);
    await page.keyboard.up('a');
    await page.keyboard.down('d');
    await page.waitForTimeout(400);
    await page.keyboard.up('d');
    await page.waitForTimeout(600);
    const tr = await page.evaluate(() => traces);
    fs.writeFileSync(dir + '/' + type + '.json', JSON.stringify(tr));
    const lag = Math.max(...tr.map((f) => f.delta));
    console.log(
      type,
      'frames',
      tr.length,
      'initial km/h',
      tr[0].kmh.toFixed(1),
      'lag deg',
      lag.toFixed(2),
      'yaw +/-',
      Math.max(...tr.map((f) => f.r)).toFixed(2),
      Math.min(...tr.map((f) => f.r)).toFixed(2),
      'final',
      tr.at(-1).r.toFixed(3),
    );
    await page.screenshot({ path: dir + '/' + type + '.jpg' });
    assert.ok(lag < 1.5, type + ' chase heading lags by ' + lag);
    assert.ok(Math.abs(tr[0].kmh - 50) < 2);
    assert.ok(
      tr.length > 30 &&
        tr.every((f) => !f.air && !f.impact && !f.lost) &&
        tr.some((f) => f.r > 0.1) &&
        tr.some((f) => f.r < -0.1) &&
        Math.abs(tr.at(-1).r) < 0.08,
    );
  }
  assert.deepEqual(errors, []);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
