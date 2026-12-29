// Two identical approaches using the browser render loop and the live meter.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir =
  process.env.CAPTURE_DIR || (process.env.LIGHTING ? 'audit/lighting/check' : 'audit/harbor-hill/check');
const base = process.env.HILL_SOURCE || '.';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: 19774 } });
let browser;
(async () => {
  await new Promise((ok, bad) => {
    server.stdout.once('data', ok);
    server.once('exit', () => bad(Error('No server')));
  });
  browser = await chromium.launch({
    args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  page.on('console', (e) => {
    if (e.type() === 'error') {
      errors.push(e.text());
      console.error(e.text());
    }
  });
  const probe = `
 window.stage=([x,n,angle,hour,speed=0])=>{
   setCruise(false);
   applyTimeOfDay(hour);
   const v=vehicleSystem.vehicles.find(v=>v.type==='V05');
   if(!vehicleSystem.restore({id:v.id,x:x-500,z:500-n,y:getTerrainHeight(x-500,500-n)+.25,yaw:angle}))throw Error('Blocked '+[x,n]);
   restoreBoom=false;previousClearance=Infinity;
   v.speed=speed;
   updatePlayUI();
 };
 window.coastBarrier=()=>{
   const barrier=new THREE.Mesh(new THREE.BoxGeometry(4.2,1.8,.22),new THREE.MeshStandardMaterial({color:0xb86332}));
   barrier.position.set(368,12.9,-139);
   scene.add(barrier);
   barrier.updateMatrixWorld(true);
   physics.register('TestFixture',[barrier.matrixWorld],[{mesh:barrier,matrices:[barrier.matrixWorld]}]);
 };
 window.clearDeparture=(route)=>!pathWalkers.some(w=>{
   const {x,z}=w.obj.position;
   if(route==='town')return w.isCharacter && Math.abs(x+28)<3.3 && Math.abs(z-305)<2.5;
   return !w.isCharacter && Math.abs(x-368)<2.4 && z>-200 && z< -48;
 });
 window.skyStats=()=>{
   const sun=lighting.sun;
   const v=vehicleSystem.getActiveVehicle();
   return {traffic:scene.getObjectByName('Traffic running lights')?.material.visible,
     lanterns:scene.getObjectByName('Lantern glass')?.material.emissiveIntensity,
     beams:scene.getObjectByName('Harbor headlamps').parent.children.filter(o=>o.isSpotLight&&o.intensity>0).length,
     fog:lighting.fog.far,focus:+sun.target.position.distanceTo(controls.target).toFixed(3),altitude:Math.round(v.root.position.y)};
 };
 window.effects=()=>{
    const lamps=scene.getObjectByName('Harbor headlamps');
    const v=vehicleSystem.getActiveVehicle(),w=v.runningGear.wheels;
    return {lamps:lamps?.visible, spray:scene.getObjectByName('Shallow water spray')?.count,dust:scene.getObjectByName('Wheel dust')?.visible,
     lean:Math.asin(v.root.matrixWorld.elements[1])-Math.atan(v.motion.bank),
     travel:w[1].position.y-w[0].position.y};
 };
 window.read=()=>({...vehicleSystem.getDrivingInfo(),px:renderer.domElement.width,py:renderer.domElement.height,contextLost});
 let samples=null,last=0,turn=null;
 window.addEventListener('keydown',e=>{
   if(e.key==='a'&&!e.repeat) turn={start:performance.now(),frames:[]};
 });
 window.trace=()=>turn.frames;

 window.coverView=()=>{
   let tufts=0,tiles=0;
   for(const mesh of scene.getObjectByName('Island grassland').children){
     if(mesh.visible){tufts+=mesh.count;tiles++}
   }
   return {tufts,tiles};
 };
 window.contactDrive=()=>{
   const m=new THREE.Matrix4();
   let candidate;
   scene.traverse(o=>{
     if(o.name!=='Loose scree'||candidate)return;
     for(let i=0;i<o.count;i++){
       o.getMatrixAt(i,m);
       const [x,y,z]=m.elements.slice(12,15);
       if(x< -275 || x> -160 || z<130||z>242||Math.abs(getTerrainHeight(x,z-4)-y)>.36)continue;
       try{stage([x+500-.78,500-z+4,0,10.5,6]);}catch{continue}
       candidate={o,i,origin:[x,y,z]};break;
     }
   });
   if(!candidate)throw Error('No clear spot near loose scree');
   const start=performance.now(),{o,i,origin}=candidate;
   window.checkContact=()=>{
     o.getMatrixAt(i,m);
     const [x,y,z]=m.elements.slice(12,15);
     const pixels=nature.field.map.image.data;
     let pressed=0;
     for(const byte of pixels)if(byte>20)pressed++;
     return {time:performance.now()-start,origin,at:[x,y,z],moved:Math.hypot(x-origin[0],z-origin[2]),pressed,awake:nature.moving.size};
   };
 };
 window.measure=()=>new Promise(resolve=>{samples={frames:[],readings:[],resolve};last=0});
 function collect(now){
   if(turn&&turn.frames.length<100){
      const v=vehicleSystem.getActiveVehicle();
      const w=v.runningGear.wheels;
      turn.frames.push({ms:now-turn.start,lean:(Math.asin(v.root.matrixWorld.elements[1])-Math.atan(v.motion.bank))*180/Math.PI,
        travel:(w[1].position.y-w[0].position.y)*100, yaw:v.motion.yawRate, speed:v.speed, crash:v.impact,air:!!v.motion.free});
   }
   if(!samples)return;
   if(!last){last=now;restartMeter();sampleStart=now;return}
   const v=vehicleSystem.getActiveVehicle(), m=v.motion;
   const wheels=v.runningGear.wheels;
   const stats=renderer.info.render;
   samples.frames.push([+(now-last).toFixed(3),stats.calls,stats.triangles,+(v.speed*3.6).toFixed(2),+m.roll.toFixed(4),+wheels[0].position.y.toFixed(4),+wheels[1].position.y.toFixed(4)]);
   last=now;
   if(sampleStart===now)samples.readings.push(meter.value);
   if(samples.readings.length>=6){const {resolve,frames,readings}=samples;samples=null;resolve({frames,readings,end:read()})}
 }
 `;
  await page.route('**/src/*.js', (r) => {
    const name = r.request().url().split('/').pop();
    let body = fs.readFileSync(base + '/src/' + name, 'utf8');
    if (name === 'main.js')
      body =
        body.replace('    sampleStart = now;\n  }', '    sampleStart = now;\n  }\n  collect(now);') + probe;
    return r.fulfill({ contentType: 'application/javascript', body });
  });
  await page.goto('http://127.0.0.1:19774/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  await page.evaluate(() => {
    const m = document.querySelector('#meter-mode');
    if (!m.checked) m.click();
  });
  await page.keyboard.press('p');
  await page.keyboard.press('h');
  const shot = async (name) =>
    page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94, scale: 'css' });
  const stage = async (...args) => {
    await page.evaluate((args) => stage(args), args);
    await page.waitForTimeout(600);
  };
  const results = {};
  if (process.env.LIGHTING) {
    await require('./lighting-check.cjs')({ page, stage, shot, dir });
    assert.deepEqual(errors, []);
    return;
  }
  if (process.env.CONTACT) {
    await page.evaluate(() => contactDrive());
    await page.waitForFunction(() => checkContact().moved > 0.05, null, { timeout: 2200 });
    const hit = await page.evaluate(() => checkContact());
    await shot('impact');
    await page.keyboard.down(' ');
    await page.waitForTimeout(1100);
    await page.keyboard.up(' ');
    const tracks = await page.evaluate(() => checkContact());
    await shot('tracks');
    await page.waitForTimeout(2900);
    const settled = await page.evaluate(() => checkContact());
    console.log({ hit, tracks, settled });
    fs.writeFileSync(dir + '/interaction.json', JSON.stringify({ hit, tracks, settled }, null, 1));
    assert.ok(
      hit.awake > 0 && settled.awake === 0 && settled.moved > 0.1 && tracks.pressed > settled.pressed,
    );
    assert.deepEqual(errors, []);
    return;
  }
  if (process.env.COVER) {
    const views = {};
    for (const [name, ...args] of [
      ['bend', 332.4, 212.45, -3.39, 17.8],
      ['pines', 325, 262, 2.89, 10.5],
      ['orchard', 495, 777, 2.72, 10.5],
      ['quarry', 126, 394, -2, 10.5],
      ['solar', 257, 779, -2.22, 10.5],
      ['upland', 405, 635, -2.26, 10.5],
      ['coast', 851, 510, -0.19, 17.8],
      ['salt', 868, 647, -1.53, 10.5],
    ]) {
      await stage(...args);
      await shot(name);
      if (!process.env.HILL_SOURCE) views[name] = await page.evaluate(() => coverView());
    }
    if (!process.env.HILL_SOURCE) fs.writeFileSync(dir + '/views.json', JSON.stringify(views, null, 1));
    await stage(324, 259, 2.89, 10.5, 7);
    await page.keyboard.press('c');
    const timed = await page.evaluate(() => measure());
    const ms = timed.frames.map((f) => f[0]);
    console.log(
      'Pine road',
      timed.readings,
      (1000 * ms.length) / ms.reduce((a, b) => a + b),
      Math.max(...ms),
      timed.end.mx,
      timed.end.my,
      timed.end.px,
    );
    fs.writeFileSync(dir + '/pines.json', JSON.stringify(timed));
    assert.ok(!timed.end.damage && timed.end.my > 288);
    assert.deepEqual(errors, []);
    return;
  }
  if (process.env.TRAIL) {
    // Follow the waypoints via the same discrete left/right inputs a player uses.
    const route = (await import('../src/hillRoad.js')).hillPath.map((p) => [p.x, p.z]);
    await stage(362, 189, -2.2, 17.8, 6.3);
    if (process.env.CRUISE) await page.keyboard.press('c');
    const result = await page.evaluate(
      ([route, cruise]) =>
        new Promise((resolve) => {
          let i = 0,
            last = 0,
            elapsed = 0,
            active = '',
            throttle = false;
          const frames = [];
          function step() {
            const { mx, my, yaw, yawRate, damage, kmh, state } = read(),
              { spray, dust } = effects();
            const dist = (k) => Math.hypot(route[k][0] - mx, route[k][1] - my);
            while (i < route.length - 1 && dist(i + 1) < dist(i)) i++;
            const [x, n] = route[Math.min(i + 5, route.length - 1)];
            const angle = Math.atan2(x - mx, my - n) - yaw;
            const error = Math.atan2(Math.sin(angle), Math.cos(angle)) - 0.13 * yawRate;
            const key = error > 0.04 ? 'a' : error < -0.04 ? 'd' : '';
            if (active !== key) {
              if (active) window.dispatchEvent(new KeyboardEvent('keyup', { key: active }));
              if (key) window.dispatchEvent(new KeyboardEvent('keydown', { key }));
              active = key;
            }
            if (!cruise && ((kmh < 19 && !throttle) || (kmh >= 20 && throttle))) {
              throttle = !throttle;
              window.dispatchEvent(new KeyboardEvent(throttle ? 'keydown' : 'keyup', { key: 'w' }));
            }
            const now = performance.now();
            if (last) {
              elapsed += now - last;
              frames.push([i, +(now - last).toFixed(2), +dist(i).toFixed(2), kmh, spray, dust, state]);
            }
            last = now;
            if (i >= route.length - 2 || damage || elapsed > 37000 || dist(i) > 4 || kmh < 2)
              resolve({ mx, my, damage, elapsed, i, frames, end: read() });
            else requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        }),
      [route, !!process.env.CRUISE],
    );
    const { frames, elapsed, i, damage, end } = result;
    const summary = {
      i,
      damage,
      fps: (1000 * frames.length) / elapsed,
      slowest: Math.max(...frames.map((f) => f[1])),
      over33: frames.filter((f) => f[1] > 1000 / 30).length,
      off: Math.max(...frames.map((f) => f[2])),
      spray: Math.max(...frames.map((f) => f[4])),
      dust: frames.filter((f) => f[5]).length,
    };
    console.log(summary, end.mx, end.my, end.px);
    fs.writeFileSync(dir + '/trail.json', JSON.stringify({ ...summary, ...result }));
    await shot('finish');
    assert.ok(i >= route.length - 2 && !damage && summary.spray > 0 && summary.dust > 0);
    if (process.env.CRUISE) assert.ok(end.cruiseTarget > 0 && frames.every((f) => f[6] === 'road'));
    assert.deepEqual(errors, []);
    return;
  }
  if (process.env.HANDLING) {
    await stage(372, 188, -1.68, 17.8, 9);
    await page.keyboard.down('a');
    await page.waitForTimeout(300);
    await page.keyboard.up('a');
    await page.waitForTimeout(270);
    const frames = await page.evaluate(() => trace());
    const peak = (k) => Math.max(...frames.map((f) => Math.abs(f[k])));
    const summary = {
      kmh: frames[0].speed * 3.6,
      peakLean: peak('lean'),
      wheelDelta: peak('travel'),
      yaw: peak('yaw'),
      firstYaw: frames.find((f) => Math.abs(f.yaw) > 0.01)?.ms,
    };
    console.log(summary);
    fs.writeFileSync(dir + '/turn.json', JSON.stringify({ ...summary, frames }, null, 1));
    assert.ok(
      frames.length > 18 &&
        frames.every((f) => !f.crash && !f.air) &&
        summary.yaw > 0.2 &&
        summary.firstYaw < 70,
    );
    assert.deepEqual(errors, []);
    return;
  }
  if (process.env.ENTRY) {
    await stage(406, 185, -1.68, 20.5, 8);
    await page.keyboard.press('c');
    const start = await page.evaluate(() => read());
    const result = await page.evaluate(() => measure());
    const worst = result.frames
      .map((f, i) => [f[0], i])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 6);
    console.log('First night approach', start.mx, result.end.mx, result.end.damage, worst, result.readings);
    fs.writeFileSync(dir + '/entry.json', JSON.stringify({ ...result, start, worst }, null, 1));
    assert.ok(result.end.mx < 380 && !result.end.damage);
    assert.deepEqual(errors, []);
    return;
  }
  for (const [name, hour] of [
    ['golden', 17.8],
    ['night', 20.5],
  ]) {
    await stage(366, 188.6, -1.68, hour);
    await shot(name);
    if (!process.env.HILL_SOURCE)
      assert.equal((await page.evaluate(() => effects())).lamps, name === 'night');
    if (!process.env.SHOTS) {
      await stage(376, 187.5, -1.68, hour, 7.6);
      await page.keyboard.press('c');
      await page.waitForTimeout(300);
      const start = await page.evaluate(() => read());
      const result = await page.evaluate(() =>
        Promise.race([
          measure(),
          new Promise((_, reject) => setTimeout(() => reject(Error('Meter timeout')), 14000)),
        ]),
      );
      const { frames, readings, end } = result;
      const ms = frames.map((x) => x[0]).sort((a, b) => a - b);
      const avg = (i) => frames.reduce((s, f) => s + f[i], 0) / frames.length;
      const summary = {
        fps: +(1000 / avg(0)).toFixed(2),
        worst: ms.at(-1),
        p95: ms[Math.ceil(ms.length * 0.95) - 1],
        over33: ms.filter((x) => x > 1000 / 30).length,
        calls: Math.round(avg(1)),
        triangles: Math.round(avg(2)),
        pixels: [start.px, end.px],
        endX: end.mx,
      };
      console.log(name, summary, readings);
      results[name] = { ...summary, start, readings, end, frames };
      fs.writeFileSync(dir + '/driving.json', JSON.stringify(results, null, 1));
      assert.ok(end.mx < 335 && !end.contextLost && end.damage === 0 && frames.every((f) => f[3] > 14));
    }
  }
  for (const [name, ...args] of [
    ['trail', 344, 198.5, -1.97, 17.8],
    ['ridge', 360, 222, -1.58, 17.8],
    ['hill', 329, 210, -3.0, 17.8],
    ['day', 366, 188.6, -1.68, 10.5],
  ]) {
    await stage(...args);
    await shot(name);
  }
  if (!process.env.HILL_SOURCE) {
    await stage(337.5, 221, Math.PI / 2, 17.8, 7);
    await page.keyboard.press('c');
    const contacts = {};
    for (const [name, x] of [
      ['splash', 346.2],
      ['dust', 355.2],
    ]) {
      await page.waitForFunction((x) => read().mx > x, x, { timeout: 4500 });
      const state = await page.evaluate(() => ({ ...read(), ...effects() }));
      contacts[name] = state;
      await shot(name);
      assert.ok(name === 'splash' ? state.spray > 0 : state.dust);
    }
    fs.writeFileSync(dir + '/contacts.json', JSON.stringify(contacts, null, 1));
    await stage(400, 186, -1.68, 20.5);
    assert.equal((await page.evaluate(() => effects())).lamps, true);
    await stage(400, 186, -1.68, 10.5);
    assert.equal((await page.evaluate(() => effects())).lamps, false);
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
