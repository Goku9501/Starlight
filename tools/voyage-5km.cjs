// A continuous, real-time coastal out-and-back. The pilot only emits game
// inputs after spawning. Exclude loading, count every frame of the voyage.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
module.exports = async function voyage(page, port, dir) {
  await page.goto('http://127.0.0.1:' + port + '/');
  await page.waitForFunction(() => window.__world5km);
  await page.evaluate(() => {
    window.__world5km.enterPlay(600, 150, 'boat', Math.PI / 2);
    window.__world5km.setSunHour(17.6);
  });
  await page.waitForFunction(() => window.__world5km.fleet.getActiveVehicle()?.loaded);
  await page.waitForTimeout(1200);
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  page.on('console', (msg) => {
    if (msg.text().startsWith('Voyage')) console.log(msg.text());
  });
  const run = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const world = window.__world5km,
          dt = [],
          samples = [];
        let previous = world.playerState(),
          distance = 0,
          last = 0,
          steer = 0,
          milestone = 0;
        const start = performance.now();
        function key(code, on) {
          window.dispatchEvent(
            new KeyboardEvent(on ? 'keydown' : 'keyup', { key: code, code: 'Key' + code.toUpperCase() }),
          );
        }
        function frame(now) {
          const p = world.playerState();
          const dx = Math.hypot(p.x - previous.x, p.z - previous.z);
          if (!Number.isFinite(dx) || dx > 3 || p.mode !== 'boat' || now - start > 420000)
            return reject(Error('Route interrupted ' + JSON.stringify({ distance, p })));
          distance += dx;
          if (last) dt.push(now - last);
          if (distance >= milestone) {
            const s = world.stats();
            samples.push({
              distance,
              E: p.x + 2500,
              N: 2500 - p.z,
              speed: p.speed,
              calls: s.calls,
              triangles: s.triangles,
            });
            console.log('Voyage ' + JSON.stringify(samples.at(-1)));
            milestone += 500;
          }
          if (distance >= 5000) {
            dt.sort((a, b) => a - b);
            resolve({
              distance,
              seconds: (now - start) / 1000,
              frames: dt.length,
              fps: (dt.length * 1000) / (now - start),
              p95: dt[Math.floor(dt.length * 0.95)],
              worst: dt.at(-1),
              over33: dt.filter((t) => t > 1000 / 30).length,
              samples,
            });
            return;
          }
          if (distance > 2650 && last) {
            const yawRate = ((p.yaw - previous.yaw) * 1000) / (now - last);
            const error = -Math.PI / 2 - p.yaw - 0.46 * yawRate;
            const next = Math.abs(error) < 0.009 ? 0 : Math.sign(error);
            if (steer !== next) {
              if (steer) key(steer > 0 ? 'a' : 'd', false);
              if (next) key(next > 0 ? 'a' : 'd', true);
              steer = next;
            }
          }
          last = now;
          previous = p;
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }),
  );
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  assert.ok(run.distance >= 5000);
  fs.writeFileSync(path.join(dir, 'voyage.json'), JSON.stringify(run, null, 2) + '\n');
  console.log(run);
};
