// Shared boot and measuring hooks are in hill-check.cjs. Only the initial
// position is staged. The normal traffic, keyboard controls and camera run.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const drives = [
  ['town-gold', 472, 191, Math.PI, 17.8],
  ['town-night', 472, 191, Math.PI, 20.5],
  ['coast-night', 868, 604, Math.PI, 20.5],
  ['ridge', 124, 848, 1.58, 17.8],
  ['pines', 324, 259, 2.89, 10.5],
  ['coast-gold', 868, 604, Math.PI, 17.8],
];
module.exports = async ({ page, stage, shot, dir }) => {
  const log = {};
  // Use a fresh page so the first dusk shader and lamp activation are timed.
  const twilight = !!process.env.TWILIGHT;
  const collision = !!process.env.LIGHT_IMPACT;

  const routes = collision ? [drives[2]] : twilight ? [['twilight', ...drives[0].slice(1)]] : drives;
  for (const [name, x, n, yaw, hour] of routes) {
    // Wait for a gap in live traffic before staging the vehicle in its lane.
    if (x === 868) await page.waitForFunction(() => clearDeparture('coast'), null, { timeout: 20000 });
    if (collision) await page.evaluate(() => coastBarrier());
    await stage(x, n, yaw, hour);
    await shot(name);
    const lighting = await page.evaluate(() => skyStats());
    if (!process.env.HILL_SOURCE) {
      assert.equal(lighting.beams, hour >= 20 ? 2 : 0, name);
      assert.equal(lighting.traffic, hour >= 20, name);
      assert.equal(lighting.lanterns, hour >= 20 ? 2.1 : 0, name);
      assert.ok(lighting.fog < 620 && lighting.focus < 0.5, name);
    }
    if (process.env.SHOTS) continue;
    // A resident can be crossing just ahead of the staging point. Wait
    // before releasing the buggy so emergency braking does not cancel cruise.
    if (x === 472 && n === 191)
      await page.waitForFunction(() => clearDeparture('town'), null, { timeout: 15000 });
    await stage(x, n, yaw, hour, 7);
    await page.keyboard.press('c');
    await page.waitForTimeout(300);
    const start = await page.evaluate(() => read());
    const { frames, readings, end } = await page.evaluate((twilight) => {
      if (twilight) {
        const slider = document.querySelector('#tod-slider');
        let tick = 178;
        const timer = setInterval(() => {
          slider.value = String(++tick / 10);
          slider.dispatchEvent(new Event('input'));
          if (tick === 205) clearInterval(timer);
        }, 160);
      }
      return Promise.race([
        measure(),
        new Promise((_, reject) => setTimeout(() => reject(Error('Meter timeout')), 14000)),
      ]);
    }, twilight);
    const finish = await page.evaluate(() => skyStats());
    if (twilight) await shot('night-arrival');
    if (collision) await shot('impact');
    const ms = frames.map((f) => f[0]).sort((a, b) => a - b);
    const mean = (k) => frames.reduce((a, f) => a + f[k], 0) / frames.length;
    const summary = {
      fps: +(1000 / mean(0)).toFixed(2),
      worst: ms.at(-1),
      p95: ms[Math.floor(ms.length * 0.95)],
      slow: ms.filter((t) => t > 1000 / 30).length,
      draws: Math.round(mean(1)),
      triangles: Math.round(mean(2)),
      distance: Math.round(Math.hypot(start.mx - end.mx, start.my - end.my)),
      pixels: [start.px, end.px],
    };
    console.log(name, JSON.stringify(summary), JSON.stringify(lighting));
    log[name] = { summary, lighting, finish, start, readings, end, frames };
    fs.writeFileSync(dir + '/runs.json', JSON.stringify(log, null, 1));
    if (!process.env.HILL_SOURCE) {
      assert.equal(finish.beams, twilight || hour >= 20 ? 2 : 0);
      assert.ok(finish.focus < 0.5);
      assert.equal(finish.traffic, twilight || hour >= 20);
      assert.equal(finish.lanterns, twilight || hour >= 20 ? 2.1 : 0);
    }
    if (collision)
      assert.ok(!end.contextLost && end.damage > 0.1 && end.speed === 0 && summary.distance > 24);
    else assert.ok(!end.contextLost && end.damage === 0 && summary.distance > 26, name + ' drive incomplete');
  }
  if (!process.env.HILL_SOURCE)
    for (const [name, { summary }] of Object.entries(log)) {
      assert.equal(summary.slow, 0, name + ' exceeded the 30 fps frame budget');
      assert.ok(Math.round(summary.fps) >= 60, name + ' averaged below 60 fps');
    }
};
