const { chromium } = require('playwright');
const fs = require('node:fs'),
  { once } = require('node:events'),
  { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const dir = process.env.CAPTURE_DIR || 'audit/live';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: 19741 } });
let browser;
(async () => {
  await once(server.stdout, 'data');
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1024, height: 576 } });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8').replace('requestAnimationFrame(animate);', '') +
        `
  window.qa={player,fleet:vehicleSystem,boarding,keys,camera,controls,physics,pathWalkers,updateStreetLife,get citizens(){return citizens},setPlayMode,updatePlayUI,
   shot(p,t){
    if(p){camera.position.set(p[0]-500,p[2],500-p[1]);controls.target.set(t[0]-500,t[2],500-t[1])}
    camera.lookAt(controls.target);lighting.updateShadowFocus(controls.target);
    updateVisibility(camera,visibility);renderer.render(scene,camera);
    return renderer.domElement.toDataURL('image/jpeg',.94);
   }};
  `,
    }),
  );
  await page.goto('http://127.0.0.1:19741/?world=1km');
  await page.waitForFunction(
    () =>
      document.querySelector('#loader.fade-out') ||
      document.querySelector('#loader-status')?.textContent.includes('failed.'),
    null,
    { timeout: 90000 },
  );
  const check = await page.evaluate(() => {
    const { player: h, fleet: f, boarding: b, physics: p } = qa;
    qa.setPlayMode(true);
    const failed = [],
      results = [];
    const run = (v, leave) => {
      b.request();
      if (!b.current) {
        failed.push([v.id, 'cannot start', leave, document.querySelector('#play-notice').textContent]);
        return;
      }
      let door = 0,
        n = 0,
        phases = new Set(),
        last,
        maxJump = 0;
      const point = h.root.position.clone();
      while (b.current && n++ < 400) {
        const s = b.current;
        phases.add(s.phase);
        b.tick(1 / 30);
        if (s.door) door = Math.max(door, Math.abs(s.door.hinge.rotation.y));
        const pelvis = h.root.getObjectByName('Pelvis') || v.root.getObjectByName('Pelvis');
        if (!pelvis) {
          failed.push([v.id, 'missing driver']);
          break;
        }
        pelvis.getWorldPosition(point);
        if (last) maxJump = Math.max(maxJump, last.distanceTo(point));
        last = point.clone();
      }
      results.push([v.id, leave ? 'out' : 'in', n, Math.round(door * 100), +maxJump.toFixed(3)]);
      if (b.current || f.isDriving() === leave || (v.type !== 'V05' && door < 1) || maxJump > 0.44)
        failed.push(results.at(-1));
      const focus = leave ? h.root : v.root;
      if (
        Math.abs(qa.controls.target.y - focus.position.y - 1.18) > 1e-4 ||
        qa.camera.fov !== (leave ? 55 : 58)
      )
        failed.push([v.id, 'camera handoff', leave]);
      if (b.current) b.cancel();
    };
    for (const v of f.vehicles) {
      f.enterVehicle(v);
      qa.updatePlayUI();
      run(v, true);
      if (!f.isDriving()) run(v, false);
      f.exitVehicle(true);
      qa.updatePlayUI();
      h.spawnDefault();
    }
    // Exit with forward momentum. Verify the automatic stop, a second F
    // press during braking, a focus loss during the door sweep and cleanup.
    const ev = f.vehicles.find((v) => v.id === 'drive_harbor_ev');
    const parked = ev.root.position.clone(),
      attitude = ev.root.quaternion.clone();
    f.enterVehicle(ev);
    qa.updatePlayUI();
    ev.speed = 6;
    b.request();
    const braking = b.current;
    b.request();
    if (!braking || braking.phase !== 'brake' || braking !== b.current) failed.push('brake');
    for (let i = 0; i < 50 && b.current?.phase === 'brake'; i++) b.tick(1 / 60);
    if (ev.speed !== 0 || !b.current?.door) throw Error('Unsafe moving exit');
    const { dock, door, side } = b.current;
    const saved = localStorage.getItem('aurelia.play.v1');
    for (let i = 0; i < 22; i++) b.tick(1 / 60);
    window.dispatchEvent(new Event('blur'));
    if (!door.hinge.parent || saved !== localStorage.getItem('aurelia.play.v1')) failed.push('checkpoint');
    if (!p.occupied(dock.x, dock.y, dock.z, 0.1, ev.root)) failed.push('reservation');
    b.cancel();
    if (!f.isDriving() || door.hinge.parent || p.occupied(dock.x, dock.y, dock.z, 0.1, ev.root))
      failed.push('cancel exit');
    const untrack = p.track({ position: dock, rotation: ev.root.rotation }, 0.3, 0.3);
    b.request();
    if (!b.current || b.current.side === side) failed.push('alternate door');
    b.cancel();
    untrack();
    ev.root.position.copy(parked);
    ev.root.quaternion.copy(attitude);
    f.exitVehicle(true);
    qa.updatePlayUI();
    h.spawnDefault();
    b.request();
    b.tick(0.05);
    b.cancel();
    if (b.current || !h.root.visible || !h.root.getObjectByName('Pelvis')) failed.push('cancel');
    h.spawnDefault();
    qa.setPlayMode(false);
    return { failed, results };
  });
  console.log('Vehicle transitions', JSON.stringify(check.results), 'failures', check.failed);
  const ai = await page.evaluate(() => {
    const { updateStreetLife: u, pathWalkers: all, citizens } = qa;
    const people = all.filter((w) => w.isCharacter);
    const modes = {},
      start = performance.now();
    u(0.05);
    const cold = performance.now() - start;
    const goals = new Set();
    let min = 1e6;
    for (let i = 0; i < 2400; i++) {
      u(0.05);
      for (const w of people) {
        modes[w.action] = (modes[w.action] || 0) + 1;
        if (w.goal) goals.add(w.goal.label);
        if (!Number.isFinite(w.obj.position.y)) throw Error('Invalid floor');
        if (i % 10 === 0)
          for (const v of people) if (v !== w) min = Math.min(min, v.obj.position.distanceTo(w.obj.position));
      }
    }
    const car = qa.fleet.vehicles[0],
      pos = car.root.position.clone();
    qa.setPlayMode(true);
    const w = people.find((w) => w.person === 3);
    // Scheduling varies with frame load. At t=120 the walker can be on the
    // marina pier, putting a car spawned 6 m west down on the seabed.
    // Use the level promenade for a reproducible, unobstructed approach.
    const previous = w.obj.position.clone();
    w.obj.position.set(-48, 2.2, 327);
    car.root.position.copy(w.obj.position);
    car.root.position.x -= 6;
    car.yaw = Math.PI / 2;
    car.root.rotation.y = car.yaw;
    qa.fleet.enterVehicle(car);
    car.speed = 11;
    w.detour = null;
    w.escape = 0;
    const heightGap = Math.abs(car.root.position.y - w.obj.position.y);
    u(0.05);
    const avoided = w.action === 'evading';
    const dodge = Math.abs(w.obj.position.z - 327);
    // A pedestrian right next to a stopped vehicle must be able to clear
    // its swept footprint without passing through it or disabling contact.
    car.speed = 0;
    car.root.position.set(-48, 2.2, 327);
    w.obj.position.set(-48, 2.2, 327 + car.spec.halfW + 0.36);
    w.detour = null;
    w.escape = 0;
    for (let i = 0; i < 6; i++) u(0.05);
    const sideClearance = w.obj.position.z - 327 - car.spec.halfW;
    w.obj.position.copy(previous);
    car.root.position.copy(pos);
    car.speed = 0;
    qa.fleet.exitVehicle(true);
    qa.setPlayMode(false);
    return {
      cold,
      ms: performance.now() - start,
      modes,
      avoided,
      heightGap,
      dodge,
      sideClearance,
      reroutes: people.reduce((n, w) => n + w.reroutes, 0),
      min,
      goals: [...goals],
      people: people.map((w) => [
        w.person,
        Math.round(w.dist),
        w.trips,
        w.goal?.label,
        w.route.length,
        Math.round(w.obj.position.x + 500),
        Math.round(500 - w.obj.position.z),
      ]),
    };
  });
  console.log('City', ai);
  fs.writeFileSync(dir + '/trips.json', JSON.stringify(ai, null, 2));
  if (process.env.SHOTS) {
    for (const [name, p, t] of [
      ['harbor', [470, 185, 3.25], [489, 175, 3.16]],
      ['promenade', [448, 173, 3.82], [469, 175, 3.8]],
      ['plaza', [544, 518, 30.15], [545, 533, 29.7]],
      ['landing', [174, 87, 3.65], [159, 87, 5.7]],
      ['court', [536.8, 347.45, 11.28], [535.6, 343.25, 11.18]],
      ['market', [544, 342, 11.23], [550, 355, 11.23]],
      ['oldtown', [468, 196, 4.07], [449, 196, 4.3]],
      ['lookout', [713, 221, 11.72], [729, 222, 11.15]],
      ['crossing', [471, 179, 3.51], [473, 196, 3.1]],
    ]) {
      const data = await page.evaluate(
        ([p, t]) => {
          qa.fleet.update(0, new Set(), qa.player.root.position, false);
          return qa.shot(p, t);
        },
        [p, t],
      );
      fs.writeFileSync(dir + '/' + name + '.jpg', Buffer.from(data.split(',')[1], 'base64'));
    }
  }
  const interactions = await page.evaluate(() => {
    qa.setPlayMode(true);
    const h = qa.player,
      p = qa.physics;
    const w = qa.pathWalkers.find((w) => w.isCharacter && w.person === 17);
    const pos = w.obj.position;
    let reached = false;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const spot = p.safe(pos.x + Math.sin(a) * 1.64, pos.z + Math.cos(a) * 1.64, pos.y);
      if (!spot) continue;
      h.setWorldPose(spot.x, spot.y, spot.z, a + Math.PI);
      if (!qa.citizens.greet()) continue;
      qa.updateStreetLife(0.05);
      reached = qa.pathWalkers.some((v) => v.action === 'greeting');
      if (reached) break;
    }

    h.setWorldPose(-28, 1.73, 314, 0);
    const crossing = qa.pathWalkers.find((v) => v.person === 16);
    crossing.obj.position.set(-28, 1.73, 314.72);
    crossing.detour = null;
    crossing.escape = 0;
    qa.updateStreetLife(0.05);
    const sidestep = crossing.action;
    for (let i = 0; i < 14; i++) qa.updateStreetLife(0.05);
    const clearance = crossing.obj.position.distanceTo(h.root.position);
    qa.setPlayMode(false);
    return { greeted: reached, sidestep, clearance };
  });
  console.log('Interactions', interactions);
  assert.ok(
    interactions.greeted && interactions.sidestep === 'sidestepping' && interactions.clearance > 0.95,
  );
  assert.deepEqual(check.failed, []);
  assert.equal(check.results.length, 32);
  assert.ok(
    ai.people.every(([, d, t]) => d > 15 && t >= 1),
    'resident stranded',
  );
  assert.ok(ai.avoided && ai.modes.chatting && ai.modes.yielding);
  assert.ok(ai.heightGap < 0.5 && ai.dodge > 0.01, 'no lateral escape from a level approach');
  assert.ok(ai.sideClearance > 0.65, 'walker trapped at the side of a stopped car');
  assert.ok(ai.min > 0.52, 'pedestrian overlap');
  assert.deepEqual(errors, []);
  console.log('District checks passed');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
