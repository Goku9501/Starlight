// Test the shipped scene, GLBs and input handlers. Only the test page exposes state.
const { chromium } = require('playwright'),
  { spawn } = require('node:child_process');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
const dir = process.env.CAPTURE_DIR || 'audit/gameplay',
  port = 19737;
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
let browser;
(async () => {
  await new Promise((ok, fail) => {
    server.stdout.once('data', ok);
    server.once('exit', () => fail(Error('server unavailable')));
  });
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8').replace('requestAnimationFrame(animate);', '') +
        `window.qa={boarding, settle(){
    if(!boarding.current) throw Error('No vehicle transition started: '+document.querySelector('#play-notice').textContent);
    for(let i=0;i<320&&boarding.current;i++)boarding.tick(.05);
    if(boarding.current)throw Error('Boarding timeout');
  },updateStreetLife,SECTOR_PRESETS,player,fleet:vehicleSystem,physics,keys,animate,camera,controls,pathWalkers,renderer,updatePlayUI,
  constrainFollowCamera,checkpoint,getTerrainHeight,inspectableObjects,
  drive(n,...keys){for(let i=0;i<n;i++)vehicleSystem.update(.05,new Set(keys),player.root.position,false);return vehicleSystem.getDrivingInfo()},
  walk(n,...keys){for(let i=0;i<n;i++)player.update(.05,new Set(keys));return player.getInfo()}};`,
    }),
  );
  const ready = async () => page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  await page.goto('http://127.0.0.1:' + port + '/?world=1km');
  await ready();
  const press = (key) => page.keyboard.press(key);
  async function shot(name) {
    await page.evaluate(() => qa.animate());
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 92 });
  }
  await press('p');
  await page.keyboard.down('p');
  await page.keyboard.down('p');
  await page.keyboard.up('p');
  assert.equal(await page.evaluate(() => qa.player.isActive()), false);
  await press('p');
  await shot('on-foot');
  const wheelCounts = await page.evaluate(() =>
    qa.fleet.vehicles
      .filter((v) => v.runningGear)
      .map((v) => [
        v.type,
        v.runningGear.wheels.map((w) => w.children.reduce((n, m) => n + m.geometry.index.count / 3, 0)),
      ]),
  );
  for (const [type, counts] of wheelCounts)
    assert.ok(
      counts.every((n) => n > 50),
      type + ' wheel split ' + counts,
    );
  console.log(
    'Wheel assemblies',
    wheelCounts.reduce((n, w) => n + w[1].length, 0),
  );
  console.log('Spawn', await page.evaluate(() => qa.player.getInfo()));
  const data = await page.evaluate(async () => {
    const { physics: p, player: h, controls, camera, fleet: f } = qa;
    const check = (b, msg) => {
      if (!b) throw Error(msg);
    };
    const floor = (x, n) => p.ground(x - 500, 500 - n, 10);
    check(Math.abs(floor(508, 348) - 9.61) < 0.05, 'bridge missing');
    check(!p.wet(8, 152, floor(508, 348)), 'bridge wet');
    check(p.wet(8, 138, floor(508, 362)), 'canal dry');
    check(p.wet(117, 128, 7.76), 'river dry');
    check(!h.teleportToMap(480, 40), 'sea accepted');
    const origin = h.root.position.clone();
    const start = qa.walk(20, 'arrowup');
    check(start.my > 187.5, 'blocked on spawn ' + JSON.stringify(start));
    h.triggerJump();
    check(!qa.walk(3).grounded, 'no jump');
    check(qa.walk(24).grounded, 'did not land');
    for (let i = 0; i < 18; i++) {
      await h.setCharacterByIndex(i);
      let triangles = 0;
      h.root.children[1].traverse((o) => {
        if (o.isSkinnedMesh) triangles += o.geometry.index.count / 3;
      });
      check(triangles > 80000 && h.root.children[1].visible, 'low detail ' + i + ' ' + triangles);
      const buggy = f.vehicles.find((v) => v.type === 'V05');
      const rig = h.root.children[1];
      h.seatDriver(buggy);
      buggy.root.updateMatrixWorld(true);
      for (const name of ['Ankle_L', 'Ankle_R', 'Pelvis']) {
        const local = buggy.root.worldToLocal(rig.getObjectByName(name).getWorldPosition(origin.clone()));
        check(local.y > 0.395 && local.x > 0, 'seated ' + name + ' ' + i + ' ' + local.toArray());
      }
      h.seatDriver(null);
      check(rig.parent === h.root && rig.position.length() === 0, 'stuck seated ' + i);
    }
    await h.setCharacterByIndex(6);
    h.spawnDefault();
    const before = qa.inspectableObjects.filter((o) => o.isInstancedMesh).map((o) => [o, o.visible, o.count]);
    for (const [o] of before) {
      o.visible = false;
      o.count = 0;
    }
    const dir = origin.clone().set(1, 0, 0);
    const stall = p.distance(origin.set(35, 10.25, 143.77), dir, 7, 'wall');
    for (const [o, visible, count] of before) {
      o.visible = visible;
      o.count = count;
    }
    check(stall < 6, 'market stall missing ' + stall);
    return {
      walk: start.my,
      stall,
      bridge: floor(508, 348),
      canal: floor(508, 362),
      fleet: f.vehicles.length,
    };
  });
  console.log('Walk, jump, 18 player rigs, market collision outside view, water', data);
  if (process.env.MOTION_SHOTS) {
    for (const [name, count, run] of [
      ['walk', 13, false],
      ['sprint', 7, true],
      ['jump', 4, true],
    ]) {
      await page.evaluate(
        ([name, count, run]) => {
          const { player: h, controls: c, camera } = qa;
          if (name === 'jump') h.triggerJump();
          camera.lookAt(c.target);
          qa.walk(count, 'w', ...(run ? ['shift'] : []));
          camera.position.copy(c.target);
          camera.position.x += 3.2;
          camera.position.z += 0.7;
          camera.position.y += 0.03;
          c.target.y -= 0.18;
        },
        [name, count, run],
      );
      await shot(name);
      await page.evaluate(() => {
        const { camera, controls, player } = qa;
        controls.target.copy(player.root.position);
        controls.target.y += 1.18;
        camera.position.copy(controls.target);
        camera.position.z += 4.35;
        camera.lookAt(controls.target);
      });
    }
    await page.evaluate(() => {
      qa.player.spawnDefault();
    });
  }
  await page.keyboard.down('f');
  await page.keyboard.down('f');
  await page.keyboard.up('f');
  await page.evaluate(() => qa.settle());
  assert.equal(await page.evaluate(() => qa.fleet.getDrivingInfo()?.type), 'V05');
  await shot('buggy');
  for (const [name, dx, dz] of [
    ['side', 3.7, 1.45],
    ['front', 0.88, -3.6],
  ]) {
    await page.evaluate(
      ([dx, dz]) => {
        const { camera, controls, fleet: f } = qa,
          v = f.getActiveVehicle();
        if (!v.root.getObjectByName('Pelvis')) throw Error('No seated hero');
        controls.minDistance = 2.5;
        controls.target.copy(v.root.position);
        controls.target.y += 0.84;
        camera.position.copy(v.root.position);
        camera.position.x += dx;
        camera.position.z += dz;
        camera.position.y += 1.36;
      },
      [dx, dz],
    );
    await shot('driver-' + name);
  }
  const trips = await page.evaluate(() => {
    const { SECTOR_PRESETS, player, fleet } = qa;
    const vehicle = fleet.getActiveVehicle(),
      saved = fleet.getDrivingInfo();
    const results = [];
    for (const [i, preset] of SECTOR_PRESETS.entries()) {
      if (!preset.parking) continue;
      document.querySelectorAll('#camera-presets button')[i].click();
      const { mx, my } = fleet.getDrivingInfo();
      results.push([preset.id, Math.hypot(mx - preset.parking[0], my - preset.parking[1]) < 0.1]);
    }
    fleet.restore(saved);
    return results;
  });
  console.log('Driving arrivals', trips);
  assert.ok(trips.every(([, ok]) => ok));
  await press('m');
  await press('w');
  await press('Escape');
  assert.equal(
    await page.evaluate(() => qa.fleet.isDriving() && qa.player.isActive() && !qa.keys.size),
    true,
  );
  const route = await page.evaluate(() => {
    const { fleet: f, player: h, physics: p } = qa,
      v = f.getActiveVehicle();
    const check = (b, msg) => {
      if (!b) throw Error(msg);
    };
    const trip = (mx, n, yaw, frames) => {
      v.root.position.set(mx - 500, p.ground(mx - 500, 500 - n, 10), 500 - n);
      v.yaw = yaw;
      v.speed = 37;
      return qa.drive(frames, 'w', 'shift');
    };
    check(!f.teleportActiveToMap(480, 40), 'ocean accepted');
    const canal = trip(500, 362, Math.PI / 2, 10);
    check(canal.mx < 507 && canal.speed === 0, 'drove into canal ' + JSON.stringify(canal));
    const bridge = trip(503, 348, Math.PI / 2, 6);
    check(bridge.mx > 512, 'blocked on bridge ' + JSON.stringify(bridge));
    const stall = trip(534, 356.23, Math.PI / 2, 8);
    check(stall.mx < 539.25 && stall.speed === 0, 'drove through stall ' + JSON.stringify(stall));
    const traffic = qa.pathWalkers.find((w) => !w.isCharacter);
    const prev = traffic.obj.position.clone();
    traffic.obj.position.set(-28, 1.72, 303);
    const stop = trip(472, 186, Math.PI, 12);
    traffic.obj.position.copy(prev);
    check(stop.my < 197 && stop.my > 188 && stop.speed === 0, 'traffic ' + JSON.stringify(stop));
    const reverse = qa.drive(12, 's');
    check(reverse.my < stop.my, 'cannot reverse');
    return { canal: canal.mx, bridge: bridge.mx, stall: stall.mx, traffic: stop.my, reverse: reverse.my };
  });
  console.log('Boosted driving, traffic and reversing', route);
  await press('r');
  const compactTest = await page.evaluate(() => {
    const { fleet, player, physics } = qa;
    document.querySelector('#play-notice').classList.add('hidden');
    const car = fleet.vehicles.find((v) => v.type === 'V02');
    const old = fleet.getDrivingInfo();
    if (old) throw Error('Rescue did not clear vehicle');
    fleet.enterVehicle(car);
    qa.updatePlayUI();
    const pos = car.root.position;
    pos.set(177, 9.3, 275.6);
    car.yaw = Math.atan2(1, 0.13);
    car.speed = 8;
    qa.drive(3, 'w', 'a');
    return [!!car.root.getObjectByName('Head'), car.steerAngle, car.runningGear.wheels[0].rotation.x];
  });
  assert.ok(compactTest[0] && compactTest[1] > 0 && compactTest[1] < 1 && compactTest[2] !== 0);
  await shot('coast');
  await page.evaluate(() => {
    const { fleet } = qa,
      car = fleet.getActiveVehicle();
    if (!fleet.restore({ id: car.id, x: -36, z: 318.3, yaw: Math.PI / 2, y: 1.7 }))
      throw Error('Cannot return compact');
  });
  await press('r');
  const fleetChecks = await page.evaluate(() => {
    const { fleet: f, player: h, physics: p } = qa;
    return f.vehicles.map((v) => {
      f.enterVehicle(v);
      const start = v.root.position.clone();
      const exit = f.exitVehicle();
      const near = exit && f.findNearestVehicle(exit)?.id;
      f.enterVehicle(v);
      // The loaded hauler now needs longer than 0.8 s to clear a metre.
      qa.drive(32, 'w');
      const travel = v.root.position.distanceTo(start);
      f.exitVehicle(true);
      v.root.position.copy(start);
      return [v.id, exit?.y, near, travel];
    });
  });

  for (const [id, y, near, distance] of fleetChecks) {
    assert.equal(near, id, 'No usable exit at ' + id + ' ' + y);
    assert.ok(distance > 1, 'Blocked ' + id);
  }
  console.log(fleetChecks.length, 'vehicle exits, reboarding and motion passed');
  assert.ok(fleetChecks.some(([id]) => id === 'parked_V05_268_436'));

  // Start just outside an occupied pier. Use assisted mooring, the actual
  // gangway and the normal proximity check to get back aboard the same boat.
  for (const [id, x, n, yaw] of [
    ['drive_harbor_boat1', 494.6, 152.5, 0],
    ['drive_harbor_boat2', 444.6, 152.5, 0],
    ['drive_harbor_boat1', 186, 90.4, Math.PI / 2],
  ]) {
    const home = await page.evaluate(
      ([id, x, n, yaw]) => {
        const fleet = qa.fleet,
          boat = fleet.vehicles.find((v) => v.id === id);
        const home = { id, ...boat.root.position, yaw: boat.yaw };
        if (
          !fleet.restore({
            id,
            x: x - 500 + 5 * Math.sin(yaw),
            z: 500 - n + 5 * Math.cos(yaw),
            yaw,
            y: -0.28,
          })
        )
          throw Error('Cannot stage visitor at ' + x);
        qa.updatePlayUI();
        return home;
      },
      [id, x, n, yaw],
    );
    await press('b');
    const docked = await page.evaluate(() => qa.drive(85));
    assert.ok(
      Math.hypot(docked.mx - x, docked.my - n) < 0.1,
      'Visitor slip ' + x + ' ' + JSON.stringify(docked),
    );
    await press('f');
    const ashore = await page.evaluate(() => {
      qa.settle();
      const h = qa.player.getInfo();
      return (
        !qa.fleet.isDriving() &&
        h.grounded &&
        h.y > 0.45 &&
        qa.fleet.findNearestVehicle(qa.player.root.position)?.id
      );
    });
    assert.equal(ashore, id, 'Exit beside a second hull at ' + x);
    await press('f');
    await page.evaluate((home) => {
      qa.settle();
      if (qa.fleet.getDrivingInfo()?.id !== home.id || !qa.fleet.restore(home))
        throw Error('Could not board or return visitor ' + home.id);
    }, home);
    await press('r');
  }
  console.log('Visitor mooring, gangway and reboarding at three occupied piers passed');
  await page.evaluate(() => {
    const h = qa.player;
    document.querySelector('#play-notice').classList.add('hidden');
    if (!h.teleportToMap(179, 87, undefined, Math.PI / 2)) throw Error('Island pier unreachable');
    if (qa.fleet.findNearestVehicle(h.root.position)?.id !== 'drive_isle_boat')
      throw Error('Island boat too far from pier');
  });
  await shot('island');
  await press('r');
  await page.evaluate(() => {
    const { fleet: f, player: h } = qa;
    f.enterVehicle(f.vehicles.find((v) => v.spec.kind === 'water'));
    if (!f.teleportActiveToMap(480, 46) || f.exitVehicle() || !f.isDriving()) throw Error('Unsafe boat exit');
    f.exitVehicle(true);
    if (!h.teleportToMap(448, 159)) throw Error('Cannot reach pier');
    if (f.findNearestVehicle(h.root.position)) throw Error('Empty berth still occupied');
    if (!h.teleportToMap(498, 159)) throw Error('Cannot reach second pier');
  });
  await press('f');
  await page.evaluate(() => qa.settle());
  assert.equal(await page.evaluate(() => qa.fleet.getDrivingInfo()?.kind), 'water');
  await press('f');
  await page.evaluate(() => qa.settle());
  assert.equal(await page.evaluate(() => qa.fleet.isDriving()), false);
  console.log('Pier and open water passed');

  await press('r');
  await press('f');
  await page.evaluate(() => qa.settle());
  const saved = await page.evaluate(() => {
    qa.drive(12, 'w');
    window.dispatchEvent(new Event('blur'));
    return qa.fleet.getDrivingInfo();
  });
  assert.equal(saved.speed, 0);
  let prompted = false;
  page.once('dialog', async (d) => {
    assert.equal(d.type(), 'beforeunload');
    prompted = true;
    await d.accept();
  });
  await page.reload({ timeout: 60000 });
  await ready();
  assert.ok(prompted, 'Active session must prompt before leaving');
  await page.click('#resume-play');
  await page.waitForFunction(() => qa.fleet.isDriving(), null, { timeout: 5000 });
  const restored = await page.evaluate(() => qa.fleet.getDrivingInfo());
  assert.equal(restored.id, saved.id);
  assert.ok(Math.hypot(restored.x - saved.x, restored.z - saved.z) < 0.01);
  console.log('Vehicle checkpoint and reload passed');
  await press('f');
  await page.evaluate(() => qa.settle());
  assert.ok(await page.evaluate(() => !qa.fleet.isDriving() && qa.player.root.visible));
  await page.evaluate(() => {
    const { camera, controls, player: h } = qa;
    h.setWorldPose(35, 9.5, 143.77, Math.PI);
    controls.target.set(35, 10.25, 143.77);
    camera.position.set(41, 10.25, 143.77);
    qa.constrainFollowCamera();
    if (camera.position.x <= 35 || (camera.position.x > 38.3 && camera.position.y < 12.1))
      throw Error('Camera crossed or reversed through stall');
  });
  await press('r');
  await press(']');
  await page.waitForFunction(() => qa.player.getInfo().id === 'C08');
  await press('p');
  assert.ok(await page.evaluate(() => !qa.player.root.visible));
  await page.click('#resume-play');
  assert.equal(await page.evaluate(() => qa.player.getInfo().id), 'C08');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => qa.renderer.domElement.width === 390);
  await shot('phone');
  assert.ok(
    await page.evaluate(() =>
      [...document.querySelectorAll('.play-hero-row button')].every(
        (b) => b.getBoundingClientRect().right <= innerWidth,
      ),
    ),
  );
  await press('p');
  assert.ok(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))));
  console.log('Camera, rescue, hero checkpoint, small screen and inactive leave passed');
  await press('p');
  const streetLife = await page.evaluate(() => {
    const { updateStreetLife, pathWalkers } = qa;
    const stopped = new Set(),
      resumed = new Set();
    const people = pathWalkers.filter((w) => w.isCharacter);
    const traffic = pathWalkers.filter((w) => w.road);
    for (let i = 0; i < 600; i++) {
      updateStreetLife(0.05);
      for (const w of people) {
        if (w.rest > 0 && w.pace === 0) stopped.add(w.person);
        if (stopped.has(w.person) && w.pace > 0.65) resumed.add(w.person);
        if (!Number.isFinite(w.obj.getObjectByName('Head').rotation.y)) throw Error('Bad head pose');
      }
    }
    return [people.length, stopped.size, resumed.size, traffic.map((w) => Math.round(w.dist))];
  });
  console.log('Pedestrians, stops, restarts, traffic distance over 30s', streetLife);
  assert.deepEqual(streetLife.slice(0, 3), [25, 25, 25]);
  assert.ok(streetLife[3].every((v) => v > 8));
  await page.keyboard.down('w');
  await page.evaluate(() => {
    window.loss = qa.renderer.getContext().getExtension('WEBGL_lose_context');
    loss.loseContext();
  });
  await page.waitForFunction(() =>
    document.querySelector('#play-notice').textContent.includes('interrupted'),
  );
  assert.ok(await page.evaluate(() => !qa.keys.size));
  await page.keyboard.up('w');
  await page.evaluate(() => loss.restoreContext());
  await page.waitForFunction(() => document.querySelector('#play-notice').textContent.includes('restored'));
  await page.evaluate(() => qa.animate());
  assert.ok(
    await page.evaluate(
      () => !qa.renderer.getContext().isContextLost() && qa.renderer.info.render.triangles > 0,
    ),
  );
  console.log('WebGL loss and renderer recovery passed');
  assert.deepEqual(errors, []);
  console.log('No browser exceptions');
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
