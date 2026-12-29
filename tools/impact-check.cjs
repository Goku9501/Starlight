// Run the normal animation loop. Only stage the start of each separate route.
// Acceleration, braking and steering use browser input and real elapsed time.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir = process.env.CAPTURE_DIR || 'audit/impact/track';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19776' } });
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
          dir: fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'aurelia-impact-')),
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

    // Test-only scenery, registered like any other scene geometry.
    function fixture(geo, x,y,n, pitch=0) {
      const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x995329,side:THREE.DoubleSide}));
      mesh.position.set(x-500,y,500-n);
      mesh.rotation.x=pitch;
      mesh.receiveShadow=mesh.castShadow=true;
      scene.add(mesh); mesh.updateMatrixWorld(true);
      physics.register("TestFixture",[mesh.matrixWorld],[{mesh,matrices:[mesh.matrixWorld]}]);
      return mesh;
    }
    function ramp(x,n,h,width,slope) {
      const y=physics.ground(x-500,500-n,h);
      const r=fixture(new THREE.PlaneGeometry(width,10*Math.hypot(1,slope)),x,y+5*slope,n+5,-Math.PI/2+Math.atan(slope));
      for (const a of [-1,1]) {
        const line=new THREE.Mesh(new THREE.PlaneGeometry(.09,10*Math.hypot(1,slope)),new THREE.MeshBasicMaterial({color:0xffd774}));
        line.position.set(a*(width/2-.1),0,.012);r.add(line);
      }
    }
    window.fixtures=()=>{
      ramp(868,628,12,4.5,.16);
      ramp(760.15,628,1.65,1.64,.29);
      fixture(new THREE.BoxGeometry(4.2,1.8,.22),868,12.9,682);
    }
    window.stage=([type,x,n,h,yaw])=>{
      const v=vehicleSystem.vehicles.find(v=>v.type===type);
      if(!vehicleSystem.restore({id:v.id,x:x-500,y:h,z:500-n,yaw}))
        throw Error('No clear road at '+[x,n]);
      restoreBoom=false; previousClearance=Infinity;
      updatePlayUI(); window.trace=[];
    };
    window.read=()=>{
      const v=vehicleSystem.getActiveVehicle();
      return {...vehicleSystem.getDrivingInfo(),lost:contextLost,impact:v?.impact,
      up:v?new THREE.Vector3(0,1,0).applyQuaternion(v.root.quaternion).y:1,
      parts:v?.damage?.parts.size||0,air:v?.motion.free?.air||0,boarding:!!boarding.current,
      frame:renderer.info.render.frame};
    };
    function monitor(){
      if(window.trace && vehicleSystem.isDriving()) window.trace.push(read());
      requestAnimationFrame(monitor);
    }
    monitor();
    `,
    }),
  );
  await page.goto('http://127.0.0.1:19776/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  page.setDefaultTimeout(16500);
  const down = (k) => page.keyboard.down(k),
    up = (k) => page.keyboard.up(k);
  const wait = (fn) => page.waitForFunction(fn);
  const get = () => page.evaluate(() => read());
  const stage = async (type, x, n, h, yaw = Math.PI) => {
    await page.evaluate((args) => stage(args), [type, x, n, h, yaw]);
    await page.waitForTimeout(320);
  };
  const shot = async (name) => page.screenshot({ path: dir + '/' + name + '.jpg', quality: 92 });
  const stopped = () =>
    wait(() => {
      const car = read();
      return (
        (car.state === 'road' || car.state === 'overturned') && Math.hypot(car.speed, car.lateral) < 0.025
      );
    });
  async function report(name) {
    const t = await page.evaluate(() => [...trace, read()]);
    fs.writeFileSync(dir + '/' + name + '.json', JSON.stringify(t));
    const rows = t.filter((p) => p.state === 'airborne');
    const max = (k) => Math.max(...t.map((p) => p[k]));
    console.log(
      name,
      t.length,
      'frames, peak',
      max('kmh'),
      'km/h, air',
      max('air').toFixed(3),
      's, max gap',
      max('clearance').toFixed(2),
      'm, up',
      Math.min(...t.map((p) => p.up)).toFixed(3),
      'damage',
      max('damage').toFixed(3),
      'panels',
      max('parts'),
      'impact',
      max('impact').toFixed(2),
    );
    assert.ok(t.length > 15 && t.every((p) => !p.lost && Number.isFinite(p.y) && Number.isFinite(p.speed)));
    return { rows, max };
  }
  await page.locator('#toggle-anim').click();
  await page.keyboard.press('p');
  // First drive on the shipped terrain with no test props present.
  await stage('V05', 440, 705, 38, Math.PI / 2);
  await down('Shift');
  await down('w');
  await wait(() => read().air > 0.16);
  await shot('crest');
  await up('w');
  await up('Shift');
  await wait(() => read().mx > 489 && read().state === 'road');
  await down('Space');
  await stopped();
  await up('Space');
  await page.waitForTimeout(250);
  await shot('hillside');
  const hill = await report('hillside');
  assert.ok(hill.max('air') > 0.32 && hill.max('clearance') > 0.6);
  await page.keyboard.press('k');
  assert.equal((await get()).damage, 0);
  await page.evaluate(() => fixtures());
  await stage('V05', 868, 604, 12);
  await down('w');
  await down('Shift');
  await wait(() => read().my > 621);
  await shot('approach');
  await wait(() => read().air > 0.12);
  await up('Shift');
  await up('w');
  await page.keyboard.press('f');
  assert.ok(!(await get()).boarding, 'Exit started in midair');
  await down('a');
  await down('Space');
  await shot('flight');
  await wait(() => read().vertical < -2);
  await up('a');
  await up('Space');
  await wait(() => read().state === 'road' && read().my > 638);
  await down('Space');
  await page.waitForTimeout(150);
  await shot('landing');
  await stopped();
  await up('Space');
  const jump = await report('jump');
  assert.ok(
    jump.max('clearance') > 1 &&
      jump.rows.some((p) => p.vertical < 0) &&
      jump.rows.some((p) => p.vertical > 0),
  );
  assert.ok(jump.rows.every((p) => p.up > 0.78 && Math.abs(p.yaw - Math.PI) < 0.15));
  assert.ok((await get()).my < 679);
  // Include both unusual axle layouts on the same full-width ramp.
  await stage('V05', 440, 705, 38, Math.PI / 2);
  for (const [type, name] of [
    ['V04', 'hauler'],
    ['V03', 'trike'],
  ]) {
    await stage(type, 868, 604, 12);
    await down('Shift');
    await down('w');
    await wait(() => read().air > 0.1 && read().my > 636);
    await up('w');
    await up('Shift');
    await shot(name + '-air');
    await wait(() => read().my > 638 && read().state === 'road');
    await down('Space');
    await stopped();
    await up('Space');
    const run = await report(name);
    assert.ok(run.max('air') > 0.28 && run.max('clearance') > 0.7 && (await get()).state === 'road');
    // Park behind the next start so the run-up stays clear.
    await stage(type, 868, type === 'V04' ? 596 : 604, 12);
  }
  await stage('V02', 868, 642, 12);
  await down('Shift');
  await down('w');
  await wait(() => read().speed > 14);
  await wait(() => read().damage > 0 && read().speed === 0);
  await up('w');
  await up('Shift');
  await page.waitForTimeout(250);
  await shot('impact');
  const crash = await report('crash');
  assert.ok(crash.max('damage') > 0.3 && crash.max('parts') > 0);
  await down('s');
  await wait(() => read().my < 674);
  await up('s');
  await down('Space');
  await stopped();
  await up('Space');
  await page.mouse.move(555, 275);
  await page.mouse.down();
  await page.mouse.move(804, 308, { steps: 14 });
  await page.mouse.up();
  await page.mouse.wheel(0, -650);
  await page.waitForTimeout(800);
  await shot('crushed');
  await page.keyboard.press('k');
  await page.waitForTimeout(500);
  assert.equal((await get()).damage, 0);
  await shot('repaired');
  await stage('V01', 761, 602, 1.67);
  await down('Shift');
  await down('w');
  await wait(() => read().state !== 'road');
  await up('Shift');
  await up('w');
  await wait(() => read().up < 0.52);
  await shot('rolling');
  await wait(() => read().state === 'overturned');
  await page.waitForTimeout(300);
  await shot('overturned');
  const rollover = await report('roll');
  assert.ok(rollover.max('damage') > 0);
  const rest = await get();
  await page.keyboard.press('f');
  await down('w');
  await page.waitForTimeout(550);
  await up('w');
  const still = await get();
  assert.ok(!still.boarding && still.state === 'overturned' && still.speed === 0 && still.y === rest.y);
  await page.keyboard.press('v');
  await wait(() => read().state === 'road');
  assert.equal((await get()).damage, rest.damage);
  await page.waitForTimeout(300);
  await shot('righted');
  await page.keyboard.press('k');
  await down('w');
  await wait(() => read().speed > 2);
  await up('w');
  await down('Space');
  await stopped();
  await up('Space');
  assert.equal((await get()).damage, 0);
  await shot('drive-away');
  await stage('V01', 868, 612, 12);
  await stage('V02', 761, 602, 1.67);
  await down('Shift');
  await down('w');
  await wait(() => read().state !== 'road');
  await up('Shift');
  await up('w');
  await wait(() => read().up < -0.91);
  await shot('roof-contact');
  await wait(() => read().state === 'overturned' || read().state === 'road');
  await down('Space');
  await stopped();
  await up('Space');
  await page.waitForTimeout(300);
  const roof = await report('roof');
  assert.ok(roof.max('damage') > 0);
  await shot('after-roll');
  if ((await get()).state === 'overturned') await page.keyboard.press('v');
  await wait(() => read().state === 'road');
  await page.keyboard.press('k');
  assert.equal((await get()).damage, 0);
  await page.keyboard.press('p');
  assert.deepEqual(errors, []);
  console.log('Jump, landing, deformation, repair, rollover and drive-away passed.');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (process.exitCode && page) {
      const t = await page.evaluate(() => window.trace).catch(() => null);
      if (t) fs.writeFileSync(dir + '/failed.json', JSON.stringify(t));
      console.log(await page.evaluate(() => window.read?.()).catch(() => null));
      await page.screenshot({ path: dir + '/failed.jpg' }).catch(() => {});
    }
    if (page && process.env.RECORD) {
      const video = page.video();
      await page.context().close();
      await video.saveAs(dir + '/impacts.webm');
    }
    await browser?.close();
    server.kill();
  });
