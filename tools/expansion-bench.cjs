// Aurelia 1 km -> 5 km Expansion GPU Benchmark & Visual Baseline Harness
// Single-command usage:
//   npm run bench:gpu
// Optional flags / env vars:
//   STAGE=F0.5 COMPARE=F0 npm run bench:gpu
//   node tools/expansion-bench.cjs --stage F0 --quality high --auto-res on
//   node tools/expansion-bench.cjs --stage F0.5 --compare F0 --strict
//   HEADED=1 npm run bench:gpu   (watch live in a Chromium window)
//
// All instrumentation is injected via Playwright route interception on src/main.js;
// production source files stay untouched.

const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const os = require('node:os');

// Approved 5 km expansion budgets (applied across all stages)
const BUDGET = {
  targetFps: 60,
  targetFpsTolerance: 58, // allow minor 60 Hz v-sync jitter on real displays
  floorFps: 30,
  maxFrameMs: 1000 / 30,
  maxDraws: 450,
  maxTriangles: 2_200_000,
};

function parseArgs(argv) {
  const opts = {
    stage: process.env.STAGE || 'F0',
    compare: process.env.COMPARE || null,
    quality: process.env.QUALITY || 'high',
    autoRes: process.env.AUTO_RES ? process.env.AUTO_RES !== 'off' && process.env.AUTO_RES !== '0' : true,
    windows: Number(process.env.WINDOWS || 6),
    headed: process.env.HEADED === '1',
    allowSoftware: process.env.ALLOW_SOFTWARE === '1',
    strict: process.env.STRICT === '1',
    port: Number(process.env.BENCH_PORT || 19791),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--stage') opts.stage = next();
    else if (a.startsWith('--stage=')) opts.stage = a.slice(8);
    else if (a === '--compare') opts.compare = next();
    else if (a.startsWith('--compare=')) opts.compare = a.slice(10);
    else if (a === '--quality') opts.quality = next();
    else if (a.startsWith('--quality=')) opts.quality = a.slice(10);
    else if (a === '--auto-res') {
      const v = next();
      opts.autoRes = v !== 'off' && v !== '0' && v !== 'false';
    } else if (a.startsWith('--auto-res=')) {
      const v = a.slice(11);
      opts.autoRes = v !== 'off' && v !== '0' && v !== 'false';
    } else if (a === '--windows') opts.windows = Number(next());
    else if (a === '--headed') opts.headed = true;
    else if (a === '--allow-software') opts.allowSoftware = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--port') opts.port = Number(next());
  }
  return opts;
}

const FIXED_VIEWS = [
  { id: 'overview', preset: 'overview', hour: 10.5, label: '1km Overview (Morning)' },
  { id: 'harbor', preset: 'harbor', hour: 10.5, label: 'Turquoise Harbor (Morning)' },
  { id: 'oldtown-day', preset: 'oldtown', hour: 10.5, label: 'Old Town (Morning)' },
  { id: 'oldtown-sunset', preset: 'oldtown', hour: 17.8, label: 'Old Town (Sunset)' },
  { id: 'oldtown-night', preset: 'oldtown', hour: 20.5, label: 'Old Town (Night)' },
  { id: 'oasis', preset: 'oasis', hour: 10.5, label: 'Oasis Market (Morning)' },
  { id: 'downtown', preset: 'downtown', hour: 10.5, label: 'Downtown Core (Morning)' },
  { id: 'quarry', preset: 'quarry', hour: 10.5, label: 'Red-Rock Quarry (Morning)' },
  { id: 'observatory', preset: 'observatory', hour: 17.8, label: 'Observatory Peak (Sunset)' },
  { id: 'valleys', preset: 'valleys', hour: 10.5, label: 'Olive Valleys (Morning)' },
  { id: 'saltwind', preset: 'saltwind', hour: 10.5, label: 'Salt & Wind Coast (Morning)' },
  { id: 'lighthouse', preset: 'lighthouse', hour: 10.5, label: 'Lighthouse Isle (Morning)' },
];

const DRIVE_ROUTES = [
  { id: 'drive-town-morning', label: 'Town · Morning', x: 472, n: 191, yaw: Math.PI, hour: 10.5, clear: 'town' },
  { id: 'drive-town-sunset', label: 'Town · Sunset', x: 472, n: 191, yaw: Math.PI, hour: 17.8, clear: 'town' },
  { id: 'drive-town-night', label: 'Town · Night', x: 472, n: 191, yaw: Math.PI, hour: 20.5, clear: 'town' },
  { id: 'drive-pines-morning', label: 'Pine Road · Morning', x: 324, n: 259, yaw: 2.89, hour: 10.5, clear: null },
  { id: 'drive-ridge-sunset', label: 'Mountain Ridge · Sunset', x: 124, n: 848, yaw: 1.58, hour: 17.8, clear: null },
  { id: 'drive-coast-morning', label: 'Coastal Highway · Morning', x: 868, n: 604, yaw: Math.PI, hour: 10.5, clear: 'coast' },
];

// Serialized into src/main.js module scope inside Playwright.
function installExpansionProbe() {
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const pending = [];
  let active = null,
    query = null,
    last = null,
    stamp = 0,
    start = 0;
  const stages = {};

  function pollGpu() {
    if (!pending.length || !ext) return;
    const ready = gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE);
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      if (active) active.disjoint++;
      for (const { q } of pending) gl.deleteQuery(q);
      pending.length = 0;
    } else if (ready) {
      const { q, frame } = pending.shift();
      frame.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(q);
    }
  }

  function memSnapshot() {
    const pm = performance.memory;
    return {
      jsHeapMB: pm ? +(pm.usedJSHeapSize / 1048576).toFixed(2) : null,
      jsHeapLimitMB: pm ? +(pm.jsHeapSizeLimit / 1048576).toFixed(2) : null,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      pixels: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    };
  }

  window.expBench = {
    gpu: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    timer: !!ext,
    mem: memSnapshot,
    worldInfo() {
      return {
        worldSize: WORLD_SIZE,
        worldReady,
        quality: quality.value,
        autoRes: automatic.checked,
        captureMode: captureMode.checked,
        ...memSnapshot(),
      };
    },
    configure({ qualityVal, autoRes }) {
      if (quality.value !== qualityVal && Object.hasOwn(profiles, qualityVal)) {
        quality.value = qualityVal;
      }
      automatic.checked = !!autoRes;
      captureMode.checked = false;
      applyQuality();
      if (!meterToggle.checked) meterToggle.click();
    },
    setPhotoMode(on) {
      document.body.classList.toggle('photo', !!on);
    },
    async waitFrames(count) {
      for (let i = 0; i < count; i++) {
        await new Promise((r) => requestAnimationFrame(r));
      }
    },
    setFixedView({ presetId, hour }) {
      if (player.isActive()) setPlayMode(false);
      cameraTween = null;
      activeFollowId = null;
      updateFollowUI();
      applyTimeOfDay(hour);
      const p = SECTOR_PRESETS.find((s) => s.id === presetId);
      if (!p) throw Error('Unknown preset ' + presetId);
      const pw = mapToWorld(...p.mapPos);
      const tw = mapToWorld(...p.mapTarget);
      camera.position.set(pw.x, p.y, pw.z);
      controls.target.set(tw.x, p.ty, tw.z);
      controls.update();
      lighting.updateShadowFocus(controls.target);
    },
    sampleFixed(frameCount = 45) {
      last = null;
      active = {
        mode: 'fixed',
        targetFrames: frameCount,
        frames: [],
        disjoint: 0,
        startMem: memSnapshot(),
      };
      if (ext) gl.getParameter(ext.GPU_DISJOINT_EXT);
      return new Promise((resolve) => {
        active.finish = resolve;
      });
    },
    clearDeparture(route) {
      return !pathWalkers.some((w) => {
        const { x, z } = w.obj.position;
        if (route === 'town') {
          if (w.isCharacter && Math.abs(x + 28) < 3.6 && Math.abs(z - 305) < 6.0) return true;
          if (!w.isCharacter && Math.abs(x + 28) < 4.5 && z > 270 && z < 322) return true;
        }
        if (route === 'coast') return !w.isCharacter && Math.abs(x - 368) < 3.2 && z > -210 && z < -45;
        return false;
      });
    },
    tryStageDrive({ x, n, yaw, hour, speed = 7 }) {
      setCruise(false);
      if (!player.isActive()) setPlayMode(true);
      applyTimeOfDay(hour);
      const v = vehicleSystem.vehicles.find((c) => c.type === 'V05');
      if (!v) throw Error('V05 vehicle not found');
      const wx = x - WORLD_SIZE / 2;
      const wz = WORLD_SIZE / 2 - n;
      const wy = getTerrainHeight(wx, wz) + 0.25;
      if (!vehicleSystem.restore({ id: v.id, x: wx, y: wy, z: wz, yaw })) {
        return false;
      }
      restoreBoom = false;
      previousClearance = Infinity;
      v.speed = speed;
      updatePlayUI();
      return true;
    },
    driveState() {
      return {
        ...vehicleSystem.getDrivingInfo(),
        cruise,
        contextLost,
      };
    },
    measureDrive({ windows }) {
      if (meter.hidden || lifePaused || mapOpen || !cruise || document.hidden || contextLost) {
        throw Error('Invalid drive state (cruise=' + cruise + ', meterHidden=' + meter.hidden + ')');
      }
      last = null;
      active = {
        mode: 'drive',
        windows,
        frames: [],
        readings: [],
        disjoint: 0,
        startMem: memSnapshot(),
        quality: quality.value,
        autoRes: automatic.checked,
        hour: Number(todSlider.value),
      };
      if (ext) gl.getParameter(ext.GPU_DISJOINT_EXT);
      return new Promise((resolve) => {
        active.finish = resolve;
      });
    },
    mark(stage) {
      if (!active) return;
      const now = performance.now();
      if (stage) stages[stage] = now - stamp;
      else start = now;
      stamp = now;
    },
    beginGpu() {
      if (!active || !ext) return;
      pollGpu();
      const stillCollecting =
        active.mode === 'fixed'
          ? active.frames.length < active.targetFrames
          : active.readings.length < active.windows;
      if (last !== null && stillCollecting && active.frames.length % 4 === 0 && pending.length < 8) {
        query = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      }
    },
    endGpu() {
      if (query) gl.endQuery(ext.TIME_ELAPSED_EXT);
    },
    sample(now) {
      if (!active) return;
      if (last === null) {
        fpsFrames = 0;
        sampleStart = last = now;
        if (active.mode === 'drive') active.start = vehicleSystem.getDrivingInfo();
        return;
      }
      const { calls, triangles } = renderer.info.render;
      const stillCollecting =
        active.mode === 'fixed'
          ? active.frames.length < active.targetFrames
          : active.readings.length < active.windows;
      if (stillCollecting) {
        const frame = {
          ms: now - last,
          calls,
          triangles,
          ...stages,
          submit: now - stamp,
          cpu: now - start,
        };
        if (active.mode === 'drive') {
          const v = vehicleSystem.getActiveVehicle();
          frame.speed = v ? v.speed : 0;
        }
        last = now;
        active.frames.push(frame);
        if (query) {
          pending.push({ q: query, frame });
          query = null;
        }
        if (active.mode === 'drive' && sampleStart === now) {
          active.readings.push(meter.value);
          if (active.readings.length === active.windows) {
            active.end = vehicleSystem.getDrivingInfo();
            active.endMem = memSnapshot();
          }
        }
        if (active.mode === 'fixed' && active.frames.length === active.targetFrames) {
          active.endMem = memSnapshot();
        }
      }
      const doneCollecting =
        active.mode === 'fixed'
          ? active.frames.length >= active.targetFrames
          : active.readings.length >= active.windows;
      if (doneCollecting) {
        pollGpu();
        if (!pending.length || active.frames.length > (active.targetFrames || 1200) + 15) {
          for (const { q } of pending) gl.deleteQuery(q);
          pending.length = 0;
          const { finish, ...result } = active;
          active = null;
          finish(result);
        }
      }
    },
  };
}

function replaceOnce(source, anchor, replacement) {
  assert.equal(source.split(anchor).length, 2, 'Expected single anchor: ' + anchor);
  return source.replace(anchor, () => replacement);
}

function instrumentMainJs() {
  let source = fs.readFileSync('src/main.js', 'utf8');
  const inject = (anchor, extra) => {
    source = replaceOnce(source, anchor, anchor + extra);
  };
  inject('function animate() {', '\n  expBench.mark();');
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
  ]) {
    inject(anchor, ' expBench.mark("' + stage + '");');
  }
  inject('  updateVisibility(camera, visibility);', '\n  expBench.mark("visibility"); expBench.beginGpu();');
  inject('  renderer.render(scene, camera);', '\n  expBench.endGpu();');
  inject('    sampleStart = now;\n  }', '\n  expBench.sample(now);');
  return source + '\n(' + installExpansionProbe.toString() + ')();\nconst expBench = window.expBench;';
}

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
  assert.equal(readings.length, windows, 'Expected ' + windows + ' meter readings');
  assert.ok(match(0, 0), 'Frame samples do not match live meter readings');
}

function summarizeFrames(frames, readings = null) {
  const keys = [
    'ms',
    'calls',
    'triangles',
    'cpu',
    'gpu',
    'ambient',
    'citizens',
    'traffic',
    'transit',
    'vehicles',
    'driver',
    'checkpoint',
    'cameraLights',
    'hudAudio',
    'visibility',
    'submit',
    'speed',
  ];
  const dist = {};
  for (const k of keys) {
    const vals = frames
      .map((f) => f[k])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    if (!vals.length) continue;
    const n = vals.length;
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    dist[k] = {
      mean: +mean.toFixed(3),
      min: +vals[0].toFixed(3),
      p50: +vals[Math.ceil(n * 0.5) - 1].toFixed(3),
      p95: +vals[Math.ceil(n * 0.95) - 1].toFixed(3),
      max: +vals[n - 1].toFixed(3),
    };
  }
  const fps = +(1000 / dist.ms.mean).toFixed(2);
  const over33 = frames.filter((f) => f.ms > BUDGET.maxFrameMs).length;
  const minMeterFps = readings?.length
    ? Math.min(...readings.map((r) => parseInt(r, 10)).filter(Number.isFinite))
    : null;
  const maxDraws = Math.round(dist.calls.max);
  const meanDraws = Math.round(dist.calls.mean);
  const maxTris = Math.round(dist.triangles.max);
  const meanTris = Math.round(dist.triangles.mean);
  const flags = [];
  if (fps < BUDGET.targetFpsTolerance) flags.push('fps<60');
  if (over33 > 0 || (minMeterFps !== null && minMeterFps < BUDGET.floorFps)) flags.push('floor<30');
  if (meanDraws > BUDGET.maxDraws) flags.push('draws>450');
  if (meanTris > BUDGET.maxTriangles) flags.push('tris>2.2M');
  return {
    frames: frames.length,
    fps,
    minMeterFps,
    meanMs: +dist.ms.mean.toFixed(2),
    p95Ms: +dist.ms.p95.toFixed(2),
    worstMs: +dist.ms.max.toFixed(2),
    over33,
    meanDraws,
    maxDraws,
    meanTris,
    maxTris,
    meanCpuMs: dist.cpu?.mean ?? null,
    p50GpuMs: dist.gpu?.p50 ?? null,
    stages: {
      visibility: dist.visibility?.mean ?? 0,
      submit: dist.submit?.mean ?? 0,
      vehicles: dist.vehicles?.mean ?? 0,
      citizens: dist.citizens?.mean ?? 0,
      traffic: dist.traffic?.mean ?? 0,
      cameraLights: dist.cameraLights?.mean ?? 0,
      hudAudio: dist.hudAudio?.mean ?? 0,
      ambient: dist.ambient?.mean ?? 0,
    },
    flags,
    pass: flags.length === 0,
  };
}

function loadCompare(ref) {
  if (!ref) return null;
  const candidate = fs.existsSync(ref)
    ? ref
    : path.join('audit', 'expansion', ref, 'baseline.json');
  if (!fs.existsSync(candidate)) {
    throw Error('Compare baseline not found: ' + candidate);
  }
  return JSON.parse(fs.readFileSync(candidate, 'utf8'));
}

function fmtDelta(cur, prev, unit = '', lowerIsBetter = false) {
  if (cur == null || prev == null) return '—';
  const d = cur - prev;
  if (Math.abs(d) < 0.005) return '0' + unit;
  const sign = d > 0 ? '+' : '';
  const good = lowerIsBetter ? d < 0 : d > 0;
  return `${sign}${Number.isInteger(d) ? d : d.toFixed(2)}${unit}${good ? ' ✓' : ''}`;
}

function buildMarkdownReport(data, prev) {
  const lines = [];
  lines.push(`# Aurelia Expansion Benchmark — Stage ${data.meta.stage}`);
  lines.push('');
  lines.push(`- **Timestamp:** ${data.meta.timestamp}`);
  lines.push(`- **Hardware / OS:** ${data.meta.platform} (${data.meta.arch}), ${data.meta.cpuCount} CPUs`);
  lines.push(`- **GPU Renderer:** \`${data.meta.gpu || 'unknown'}\` (timer query: ${data.meta.timer ? 'yes' : 'no'})`);
  lines.push(`- **Viewport / Quality:** ${data.meta.viewport.width}×${data.meta.viewport.height} @ DPR ${data.meta.deviceScaleFactor} · Quality \`${data.meta.quality}\` · Auto-res \`${data.meta.autoRes ? 'on' : 'off'}\` · Buffer \`${data.boot.pixels.join('×')}\``);
  lines.push(`- **Budgets:** Target **≥ ${BUDGET.targetFps} fps**, Floor **≥ ${BUDGET.floorFps} fps** (0 frames > 33.33 ms), **≤ ${BUDGET.maxDraws} draws**, **≤ ${(BUDGET.maxTriangles / 1e6).toFixed(1)}M triangles**`);
  lines.push('');
  lines.push('## Boot & Memory');
  lines.push('');
  lines.push('| Metric | Value |' + (prev ? ` vs ${prev.meta.stage} |` : ''));
  lines.push('| --- | ---: |' + (prev ? ' ---: |' : ''));
  const bootRows = [
    ['Harbor playable (`spawn-ready`)', `${(data.boot.spawnReadyMs / 1000).toFixed(2)} s`, prev ? fmtDelta((data.boot.spawnReadyMs - 0) / 1000, prev.boot.spawnReadyMs / 1000, ' s', true) : null],
    ['Full world ready (`fade-out`)', `${(data.boot.worldReadyMs / 1000).toFixed(2)} s`, prev ? fmtDelta(data.boot.worldReadyMs / 1000, prev.boot.worldReadyMs / 1000, ' s', true) : null],
    ['Initial JS Heap', data.boot.jsHeapMB != null ? `${data.boot.jsHeapMB.toFixed(1)} MB` : 'n/a', prev ? fmtDelta(data.boot.jsHeapMB, prev.boot.jsHeapMB, ' MB', true) : null],
    ['Peak JS Heap', data.peakJsHeapMB != null ? `${data.peakJsHeapMB.toFixed(1)} MB` : 'n/a', prev ? fmtDelta(data.peakJsHeapMB, prev.peakJsHeapMB, ' MB', true) : null],
    ['GPU Geometries / Textures', `${data.boot.geometries} / ${data.boot.textures}`, prev ? `${fmtDelta(data.boot.geometries, prev.boot.geometries, '', true)} / ${fmtDelta(data.boot.textures, prev.boot.textures, '', true)}` : null],
  ];
  for (const [k, v, d] of bootRows) {
    lines.push(`| ${k} | ${v} |` + (prev ? ` ${d} |` : ''));
  }

  lines.push('');
  lines.push('## Live Driving Performance (6 meter windows each)');
  lines.push('');
  lines.push(
    '| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status |' +
      (prev ? ` Δ FPS / Δ Draws vs ${prev.meta.stage} |` : ''),
  );
  lines.push(
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |' +
      (prev ? ' ---: |' : ''),
  );
  for (const d of data.drives) {
    const s = d.summary;
    const p = prev?.drives?.find((x) => x.id === d.id)?.summary;
    const status = s.pass ? 'PASS' : `OVER (${s.flags.join(', ')})`;
    const gpuStr = s.p50GpuMs != null ? s.p50GpuMs.toFixed(2) : '—';
    const cpuStr = s.meanCpuMs != null ? s.meanCpuMs.toFixed(2) : '—';
    const buf = `${d.startMem.pixels.join('×')}→${d.endMem.pixels.join('×')}`;
    const delta = prev
      ? ` ${fmtDelta(s.fps, p?.fps, ' fps', false)} / ${fmtDelta(s.meanDraws, p?.meanDraws, '', true)} |`
      : '';
    lines.push(
      `| ${d.label} | ${s.fps.toFixed(1)} | ${s.minMeterFps ?? '—'} | ${s.meanMs.toFixed(1)} / ${s.p95Ms.toFixed(1)} / ${s.worstMs.toFixed(1)} | ${s.over33} | ${s.meanDraws} / ${s.maxDraws} | ${(s.meanTris / 1e6).toFixed(2)}M | ${cpuStr} / ${gpuStr} | ${d.endMem.jsHeapMB?.toFixed(1) ?? '—'} | ${buf} | ${status} |${delta}`,
    );
  }

  lines.push('');
  lines.push('### Driving CPU Stage Breakdown (mean ms/frame)');
  lines.push('');
  lines.push('| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |');
  lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const d of data.drives) {
    const st = d.summary.stages;
    lines.push(
      `| ${d.label} | ${d.summary.meanCpuMs?.toFixed(2) ?? '—'} | ${st.visibility.toFixed(2)} | ${st.submit.toFixed(2)} | ${st.vehicles.toFixed(2)} | ${st.citizens.toFixed(2)} | ${st.traffic.toFixed(2)} | ${st.cameraLights.toFixed(2)} | ${st.hudAudio.toFixed(2)} |`,
    );
  }

  lines.push('');
  lines.push('## Fixed Camera Views (12 Sectors / Times of Day)');
  lines.push('');
  lines.push(
    '| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot |' +
      (prev ? ` Δ Draws vs ${prev.meta.stage} |` : ''),
  );
  lines.push(
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |' +
      (prev ? ' ---: |' : ''),
  );
  for (const v of data.views) {
    const s = v.summary;
    const p = prev?.views?.find((x) => x.id === v.id)?.summary;
    const status = s.pass ? 'PASS' : `OVER (${s.flags.join(', ')})`;
    const gpuStr = s.p50GpuMs != null ? s.p50GpuMs.toFixed(2) : '—';
    const cpuStr = s.meanCpuMs != null ? s.meanCpuMs.toFixed(2) : '—';
    const delta = prev ? ` ${fmtDelta(s.meanDraws, p?.meanDraws, '', true)} |` : '';
    lines.push(
      `| ${v.label} | ${s.fps.toFixed(1)} | ${s.meanMs.toFixed(1)} / ${s.p95Ms.toFixed(1)} | ${s.meanDraws} | ${(s.meanTris / 1e6).toFixed(2)}M | ${cpuStr} / ${gpuStr} | ${v.endMem.jsHeapMB?.toFixed(1) ?? '—'} | ${status} | \`shots/${v.shot}\` |${delta}`,
    );
  }

  lines.push('');
  return lines.join('\n');
}

(async () => {
  const opts = parseArgs(process.argv.slice(2));
  const outDir = path.join('audit', 'expansion', opts.stage);
  const shotsDir = path.join(outDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  const prev = loadCompare(opts.compare);

  console.log(`\n=== Aurelia GPU Expansion Benchmark · Stage ${opts.stage} ===`);
  console.log(
    `Quality: ${opts.quality} | Auto-res: ${opts.autoRes ? 'on' : 'off'} | Windows: ${opts.windows} | Output: ${outDir}`,
  );

  const server = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(opts.port) },
  });
  let browser;
  const errors = [];
  try {
    await new Promise((ok, bad) => {
      server.stdout.once('data', ok);
      server.stderr.on('data', (d) => process.stderr.write(d));
      server.once('exit', (code) => bad(Error('Server exited early with code ' + code)));
    });

    const launchArgs = ['--enable-precise-memory-info'];
    if (process.platform === 'darwin') {
      launchArgs.push('--use-gl=angle', '--use-angle=metal');
    }
    browser = await chromium.launch({
      headless: !opts.headed,
      args: launchArgs,
    });

    const viewport = { width: 1280, height: 720 };
    const deviceScaleFactor = 2;
    const page = await browser.newPage({ viewport, deviceScaleFactor });
    page.on('pageerror', (e) => {
      errors.push('pageerror: ' + e.message);
      console.error('[pageerror]', e.message);
    });
    page.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push('console.error: ' + m.text());
        console.error('[console.error]', m.text());
      }
    });

    const instrumented = instrumentMainJs();
    await page.route('**/src/main.js', (route) =>
      route.fulfill({ contentType: 'application/javascript', body: instrumented }),
    );

    const t0 = performance.now();
    await page.goto(`http://127.0.0.1:${opts.port}/?world=1km`);
    await page.waitForSelector('#loader.spawn-ready', { state: 'attached', timeout: 90000 });
    const spawnReadyMs = Math.round(performance.now() - t0);
    await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 120000 });
    const worldReadyMs = Math.round(performance.now() - t0);

    await page.evaluate(
      (cfg) => expBench.configure(cfg),
      { qualityVal: opts.quality, autoRes: opts.autoRes },
    );
    await page.evaluate(() => expBench.waitFrames(15));

    const envInfo = await page.evaluate(() => ({
      gpu: expBench.gpu,
      vendor: expBench.vendor,
      timer: expBench.timer,
      ...expBench.worldInfo(),
    }));
    console.log(`GPU: ${envInfo.gpu} | Timer query: ${envInfo.timer}`);
    console.log(
      `Boot: Harbor playable in ${(spawnReadyMs / 1000).toFixed(2)}s · Full world in ${(worldReadyMs / 1000).toFixed(2)}s · Buffer ${envInfo.pixels.join('×')} · Heap ${envInfo.jsHeapMB ?? 'n/a'} MB`,
    );

    if (!opts.allowSoftware) {
      assert.doesNotMatch(
        envInfo.gpu || '',
        /swiftshader|llvmpipe|software/i,
        'Software WebGL renderer detected (' + envInfo.gpu + '). Hardware GPU required (or pass --allow-software).',
      );
    }

    // 1. Fixed camera views (12 representative shots)
    console.log('\n[1/2] Capturing 12 fixed camera views...');
    await page.evaluate(() => expBench.setPhotoMode(true));
    const views = [];
    for (const view of FIXED_VIEWS) {
      await page.evaluate(
        ({ preset, hour }) => expBench.setFixedView({ presetId: preset, hour }),
        view,
      );
      await page.evaluate(() => expBench.waitFrames(20));
      const res = await page.evaluate(() => expBench.sampleFixed(45));
      const shotFile = `view-${view.id}.jpg`;
      await page.screenshot({
        path: path.join(shotsDir, shotFile),
        quality: 88,
        scale: 'css',
      });
      const summary = summarizeFrames(res.frames);
      console.log(
        `  ${view.id.padEnd(15)} ${summary.fps.toFixed(1).padStart(5)} fps | ${String(summary.meanDraws).padStart(4)} draws | ${(summary.meanTris / 1e6).toFixed(2)}M tris | ${summary.pass ? 'PASS' : 'OVER (' + summary.flags.join(',') + ')'}`,
      );
      views.push({
        id: view.id,
        label: view.label,
        preset: view.preset,
        hour: view.hour,
        shot: shotFile,
        summary,
        startMem: res.startMem,
        endMem: res.endMem,
        disjoint: res.disjoint,
      });
    }

    // 2. Live driving runs (6 routes, meter-verified)
    console.log(`\n[2/2] Running ${DRIVE_ROUTES.length} live driving loops (${opts.windows} meter windows each)...`);
    await page.evaluate(() => expBench.setPhotoMode(false));
    const drives = [];
    for (const route of DRIVE_ROUTES) {
      let attempt = 0;
      let res = null;
      while (attempt < 2) {
        attempt++;
        if (route.clear) {
          await page.waitForFunction((r) => expBench.clearDeparture(r), route.clear, { timeout: 25000 });
        }
        await page.waitForFunction((r) => expBench.tryStageDrive(r), route, { timeout: 25000 });
        await page.waitForTimeout(350);
        await page.keyboard.press('c');
        await page.waitForTimeout(300);
        try {
          res = await page.evaluate(
            (windows) =>
              Promise.race([
                expBench.measureDrive({ windows }),
                new Promise((_, reject) => setTimeout(() => reject(Error('Drive meter timeout')), 22000)),
              ]),
            opts.windows,
          );
          const dist = Math.hypot(res.start.mx - res.end.mx, res.start.my - res.end.my);
          if (dist < 18 && attempt < 2) {
            console.log(`  ${route.id}: traffic slowed drive (${dist.toFixed(1)}m), retrying...`);
            await page.keyboard.press('c');
            continue;
          }
          break;
        } catch (err) {
          await page.keyboard.press('c');
          if (attempt >= 2) throw err;
          console.log(`  ${route.id}: retry (${err.message})`);
        }
      }
      const shotFile = `${route.id}.jpg`;
      await page.screenshot({
        path: path.join(shotsDir, shotFile),
        quality: 88,
        scale: 'css',
      });
      await page.keyboard.press('c');

      verifyReadings({ frames: res.frames, readings: res.readings, windows: opts.windows });
      const dist = Math.round(Math.hypot(res.start.mx - res.end.mx, res.start.my - res.end.my));
      assert.ok(dist >= 18, `${route.id} drive distance too short (${dist}m)`);
      const summary = summarizeFrames(res.frames, res.readings);
      console.log(
        `  ${route.id.padEnd(20)} ${summary.fps.toFixed(1).padStart(5)} fps (min ${summary.minMeterFps}) | p95 ${summary.p95Ms.toFixed(1)}ms | >33ms: ${summary.over33} | ${String(summary.meanDraws).padStart(4)} draws | ${(summary.meanTris / 1e6).toFixed(2)}M tris | ${dist}m | ${summary.pass ? 'PASS' : 'OVER (' + summary.flags.join(',') + ')'}`,
      );
      drives.push({
        id: route.id,
        label: route.label,
        hour: route.hour,
        shot: shotFile,
        distanceM: dist,
        readings: res.readings,
        summary,
        startMem: res.startMem,
        endMem: res.endMem,
        disjoint: res.disjoint,
      });
    }

    assert.deepEqual(errors, [], 'Runtime errors encountered: ' + errors.join('; '));

    const heaps = [
      envInfo.jsHeapMB,
      ...views.map((v) => v.endMem.jsHeapMB),
      ...drives.map((d) => d.endMem.jsHeapMB),
    ].filter(Number.isFinite);
    const peakJsHeapMB = heaps.length ? Math.max(...heaps) : null;

    const baseline = {
      meta: {
        stage: opts.stage,
        timestamp: new Date().toISOString(),
        platform: process.platform,
        arch: process.arch,
        cpuCount: os.cpus().length,
        browser: browser.version(),
        gpu: envInfo.gpu,
        vendor: envInfo.vendor,
        timer: envInfo.timer,
        viewport,
        deviceScaleFactor,
        quality: opts.quality,
        autoRes: opts.autoRes,
        worldSize: envInfo.worldSize,
        budgets: BUDGET,
      },
      boot: {
        spawnReadyMs,
        worldReadyMs,
        jsHeapMB: envInfo.jsHeapMB,
        geometries: envInfo.geometries,
        textures: envInfo.textures,
        pixels: envInfo.pixels,
      },
      peakJsHeapMB,
      drives,
      views,
      errors,
    };

    const jsonPath = path.join(outDir, 'baseline.json');
    const reportPath = path.join(outDir, 'REPORT.md');
    fs.writeFileSync(jsonPath, JSON.stringify(baseline, null, 2));
    fs.writeFileSync(reportPath, buildMarkdownReport(baseline, prev));

    const driveFailures = drives.filter((d) => !d.summary.pass);
    const viewFailures = views.filter((v) => !v.summary.pass);
    console.log('\n=== Summary ===');
    console.log(`Saved JSON:   ${jsonPath}`);
    console.log(`Saved Report: ${reportPath}`);
    console.log(`Saved Shots:  ${shotsDir}/ (${views.length + drives.length} images)`);
    console.log(
      `Budget check: ${drives.length - driveFailures.length}/${drives.length} drives & ${views.length - viewFailures.length}/${views.length} fixed views within budget (60 fps target / 30 floor / ≤450 draws / ≤2.2M tris).`,
    );
    if (opts.strict && (driveFailures.length || viewFailures.length)) {
      console.error('STRICT mode failed: one or more routes/views exceeded budget.');
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
