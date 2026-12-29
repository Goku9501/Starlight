// Run from the project root. The probe lives only in the Playwright page.
// PERF_DIR selects a fresh output directory. PERF_PATHS=1 profiles pedestrian planning separately.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const dir = process.env.PERF_DIR || 'audit/performance/run-' + Date.now();
const routes = { town: [472, 190, 1.73], country: [868, 604, 12] };
const viewport = { width: 1280, height: 832 };
const deviceScaleFactor = 2;
const port = 19786;

// Files store frame intervals to four decimal places. At exactly 1000 ms of
// rounded time either adjacent frame can have closed the original window.
function verifyReadings({ frames, readings, windows }) {
  function match(k, start) {
    if (k === windows) return start === frames.length;
    let elapsed = 0;
    for (let i = start; i < frames.length; i++) {
      const f = frames[i];
      elapsed += f.ms;
      if (elapsed < 999.995) continue;
      const fps = Math.round((1000 * (i - start + 1)) / elapsed);
      const meter = fps + ' fps · ' + f.calls + ' draws · ' + (f.triangles / 1e6).toFixed(2) + ' M triangles';
      if (meter === readings[k] && match(k + 1, i + 1)) return true;
      if (elapsed > 1000.005) break;
    }
    return false;
  }
  assert.equal(readings.length, windows);
  assert.ok(match(0, 0), 'Frame samples do not match the meter windows');
}

// Recompute the pooled figures from the saved samples without starting a browser.
function reportRuns(folder) {
  const load = (name) => JSON.parse(fs.readFileSync(folder + '/' + name + '.json', 'utf8'));
  const { runs, errors } = load('summary');
  assert.deepEqual(errors, []);
  let verified = 0,
    framesChecked = 0;
  for (const { name } of runs) {
    const run = load(name);
    verifyReadings(run);
    verified += run.readings.length;
    framesChecked += run.frames.length;
  }
  console.log('Verified', verified, 'meter windows across', framesChecked, 'frames');
  const rows = [];
  for (const place of Object.keys(routes)) {
    for (const mode of ['normal', 'capture']) {
      const name = place + '-' + mode;
      const pair = ['first', 'second'].map((pass) => load(name + '-' + pass));
      const frames = pair.flatMap((run) => run.frames);
      const s = stats(frames);
      const profile = runs.find((r) => r.name === name + '-profile');
      const slow = frames.filter((f) => f.ms > 1000 / 30);
      const row = {
        name,
        frames: frames.length,
        fps: +s.fps.toFixed(2),
        minMeter: Math.min(...pair.flatMap((r) => r.readings.map((v) => parseInt(v, 10)))),
        meanMs: +s.ms.mean.toFixed(2),
        p95: s.ms.p95,
        worst: s.ms.max,
        over33: slow.length,
        citizensOverHalf: slow.filter((f) => f.citizens > f.ms / 2).length,
        calls: Math.round(s.calls.mean),
        triangles: Math.round(s.triangles.mean),
      };
      if (profile) row.gpuMedian = profile.summary.gpu?.p50?.toFixed(2);
      if (s.planning) {
        row.planningStalls = slow.filter((f) => f.planning > f.ms / 2).length;
        row.detourStalls = slow.filter((f) => f.detours > f.ms / 2).length;
      }
      rows.push(row);
    }
  }
  console.table(rows);
}

// This function is serialized into the game's module scope in the test browser.
function installProbe() {
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const pending = [];
  let active, query, last, stamp, start;
  const stages = {};

  function poll() {
    if (!pending.length) return;
    const ready = gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE);
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      active.disjoint++;
      for (const { q } of pending) gl.deleteQuery(q);
      pending.length = 0;
    } else if (ready) {
      const { q, frame } = pending.shift();
      frame.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
  }

  window.bench = {
    gpu: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
    timer: !!ext,
    drive: vehicleSystem.getDrivingInfo,
    mark(stage) {
      if (!active) return;
      const now = performance.now();
      if (stage) stages[stage] = now - stamp;
      else {
        start = now;
        if ('planning' in stages) stages.planning = stages.detours = stages.links = stages.probes = 0;
      }
      stamp = now;
    },
    trackPaths() {
      stages.planning = stages.detours = stages.links = stages.probes = 0;
    },
    probe() {
      stages.probes++;
    },
    timed(stage, work) {
      const before = performance.now();
      const result = work();
      stages[stage] += performance.now() - before;
      return result;
    },
    stage({ point: [x, n, h], capture }) {
      setCruise(false);
      if (!meterToggle.checked) meterToggle.click();
      if (captureMode.checked !== capture) captureMode.click();
      if (!vehicleSystem.restore({ id: 'drive_harbor_ev', x: x - 500, y: h, z: 500 - n, yaw: Math.PI }))
        throw Error('No clear road at ' + [x, n]);
      restoreBoom = false;
      previousClearance = Infinity;
      updatePlayUI();
    },
    measure({ profile, windows }) {
      if (meter.hidden || lifePaused || mapOpen || !cruise || document.hidden || contextLost)
        throw Error('Invalid drive state');
      last = null;
      active = {
        profile,
        windows,
        frames: [],
        readings: [],
        disjoint: 0,
        pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        quality: document.querySelector('#quality')?.value,
        automatic: document.querySelector('#auto-resolution')?.checked,
        hour: document.querySelector('#tod-slider').value,
      };
      if (profile && ext) gl.getParameter(ext.GPU_DISJOINT_EXT);
      return new Promise((resolve) => {
        active.finish = resolve;
      });
    },
    begin() {
      if (!active?.profile || !ext) return;
      poll();
      if (
        last !== null &&
        active.readings.length < active.windows &&
        active.frames.length % 5 === 0 &&
        pending.length < 8
      ) {
        query = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      }
    },
    end() {
      if (query) gl.endQuery(ext.TIME_ELAPSED_EXT);
    },
    sample(now) {
      if (!active) return;
      if (last === null) {
        // Align the first complete meter window with the first complete frame interval.
        fpsFrames = 0;
        sampleStart = last = now;
        active.start = vehicleSystem.getDrivingInfo();
        return;
      }
      if (active.readings.length < active.windows) {
        const { calls, triangles } = renderer.info.render;
        const frame = {
          ms: now - last,
          calls,
          triangles,
          speed: vehicleSystem.getActiveVehicle().speed,
          ...stages,
          submit: now - stamp,
          cpu: now - start,
        };
        last = now;
        active.frames.push(frame);
        if (query) {
          pending.push({ q: query, frame });
          query = null;
        }
        if (sampleStart === now) active.readings.push(meter.value);
        if (active.readings.length === active.windows) {
          active.end = vehicleSystem.getDrivingInfo();
          active.finalPixels = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        }
      }
      if (active.readings.length === active.windows && !pending.length) {
        const { finish, ...result } = active;
        active = null;
        finish(result);
      }
    },
  };
}

function replaceOnce(source, anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, 'Expected one ' + anchor);
  return source.replace(anchor, () => replacement);
}

function instrument() {
  let source = fs.readFileSync('src/main.js', 'utf8');
  function inject(anchor, extra) {
    source = replaceOnce(source, anchor, anchor + extra);
  }
  inject('function animate() {', '\n  bench.mark();');
  for (const [anchor, stage] of [
    ['    gulls(lifeTime, graphics.effects);', 'ambient'],
    ['  citizens?.update(dt);', 'citizens'],
    ['    updateStreetLife(dt);', 'traffic'],
    ['    transit.step(dt);', 'transit'],
    ['      player.isActive() && !isDriving,\n    );', 'vehicles'],
    ['        player.updateDriver(vehicle, dt);', 'driver'],
    ['  checkpoint.save(false);', 'checkpoint'],
    ['  camera.lookAt(controls.target);\n  lighting.updateShadowFocus(controls.target);', 'cameraLights'],
    ['    pathWalkers,\n    mapOpen,\n  );', 'hudAudio'],
  ])
    inject(anchor, ' bench.mark("' + stage + '");');
  inject('  updateVisibility(camera, visibility);', '\n  bench.mark("visibility"); bench.begin();');
  inject('  renderer.render(scene, camera);', '\n  bench.end();');
  inject('    sampleStart = now;\n  }', '\n  bench.sample(now);');
  return source + '\n(' + installProbe.toString() + ')();\nconst bench=window.bench;';
}

function stats(frames) {
  const report = {};
  for (const key of new Set([...Object.keys(frames[0]), 'gpu'])) {
    const values = frames
      .map((f) => f[key])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!values.length) continue;
    const n = values.length;
    const mean = values.reduce((a, b) => a + b, 0) / n;
    report[key] = {
      n,
      mean,
      min: values[0],
      p50: values[Math.ceil(n * 0.5) - 1],
      p95: values[Math.ceil(n * 0.95) - 1],
      max: values[n - 1],
    };
  }
  report.fps = 1000 / report.ms.mean;
  report.over33 = frames.filter((f) => f.ms > 1000 / 30).length;
  return report;
}

async function run(browser) {
  const paths = process.env.PERF_PATHS === '1';
  const page = await browser.newPage({ viewport, deviceScaleFactor });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      console.error(m.text());
      errors.push(m.text());
    }
  });
  const source = instrument();
  await page.route('**/src/main.js', (route) =>
    route.fulfill({ contentType: 'application/javascript', body: source }),
  );
  // Isolate the additional path timers from the baseline and its GPU comparison.
  if (paths) {
    let body = fs.readFileSync('src/citizens.js', 'utf8');
    // Time each yielded portion, excluding time spent on unrelated frames.
    body = replaceOnce(
      body,
      'job.task.next().done',
      'window.bench.timed(job.w.route.length ? "detours" : "planning", () => job.task.next()).done',
    );
    const probe = 'const floor = physics.safe(sample.x, sample.z, y, null, 0.26, true);';
    body = replaceOnce(body, probe, 'window.bench.probe(); ' + probe);
    await page.route('**/src/citizens.js', (route) =>
      route.fulfill({ contentType: 'application/javascript', body }),
    );
  }
  await page.goto('http://127.0.0.1:' + port + '/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  if (paths) await page.evaluate(() => bench.trackPaths());
  await page.keyboard.press('p');
  const metadata = {
    viewport,
    deviceScaleFactor,
    browser: browser.version(),
    routes,
    ...(await page.evaluate(() => ({ gpu: bench.gpu, timer: bench.timer }))),
  };
  console.log(metadata);
  assert.doesNotMatch(metadata.gpu || '', /swiftshader|llvmpipe/i, 'Software rendering');
  const runs = [];
  // Reverse the order in the second pair. Keep GPU timer queries out of both baselines.
  for (const pass of paths ? ['first', 'second'] : ['first', 'second', 'profile']) {
    for (const [place, point] of Object.entries(routes)) {
      for (const capture of pass === 'second' ? [true, false] : [false, true]) {
        const name = [place, capture ? 'capture' : 'normal', pass].join('-');
        await page.evaluate((config) => bench.stage(config), { point, capture });
        await page.waitForTimeout(1600);
        await page.keyboard.down('w');
        try {
          await page.waitForFunction(() => bench.drive().speed >= 7.1, null, { timeout: 10000 });
        } catch (error) {
          console.error(name, 'acceleration interrupted', await page.evaluate(() => bench.drive()));
          await page.screenshot({ path: dir + '/' + name + '-interrupted.jpg', scale: 'css' });
          throw error;
        }
        await page.keyboard.up('w');
        await page.keyboard.press('c');
        await page.waitForTimeout(300);
        const result = await page.evaluate(
          (config) =>
            Promise.race([
              bench.measure(config),
              new Promise((_, reject) => setTimeout(() => reject(Error('Frame timeout')), 20000)),
            ]),
          { profile: pass === 'profile', windows: 8 },
        );
        if (pass === 'first' && !paths)
          await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 88, scale: 'css' });
        await page.keyboard.press('c');
        const summary = stats(result.frames);
        console.log(
          name,
          summary.fps.toFixed(2),
          'fps,',
          summary.over33,
          'slow frames, peak ms',
          summary.ms.max,
        );
        fs.writeFileSync(
          dir + '/' + name + '.json',
          JSON.stringify(result, (_, x) => (typeof x === 'number' ? +x.toFixed(4) : x)),
        );
        runs.push({
          name,
          summary,
          readings: result.readings,
          pixels: result.pixels,
          disjoint: result.disjoint,
        });
        fs.writeFileSync(dir + '/summary.json', JSON.stringify({ metadata, runs, errors }, null, 2));
        assert.ok(result.readings.every((s) => s.includes(' fps ') && s.includes(' triangles')));
        assert.ok(
          summary.speed.min > 4 && result.end.state === 'road' && result.end.my > result.start.my + 20,
          'Drive interrupted',
        );
        assert.deepEqual(errors, []);
      }
    }
  }
}

(async () => {
  if (process.argv[2] === '--report') return reportRuns(process.argv[3]);
  fs.mkdirSync(dir, { recursive: true });
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
  let browser;
  try {
    await new Promise((ok, bad) => {
      server.stdout.once('data', ok);
      server.once('exit', () => bad(Error('Server failed')));
    });
    browser = await chromium.launch({
      args: process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : [],
    });
    await run(browser);
    reportRuns(dir);
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
