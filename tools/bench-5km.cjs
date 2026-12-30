// Aurelia 5 km x 5 km GPU Benchmark & Visual Silhouette Capture (?world=5km)
// Single-command usage:
//   STAGE=T1 npm run bench:5km
//   STAGE=T2 COMPARE=T1 STRICT=1 npm run bench:5km

const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const stage = process.env.STAGE || 'T1';
const strict = process.env.STRICT === '1';
const allowSoftware = process.env.ALLOW_SOFTWARE === '1';
const headed = process.env.HEADED === '1';
const port = Number(process.env.BENCH_5KM_PORT || 19797);

const BUDGET = { targetFps: 60, floorFps: 30, maxDraws: 450, maxTriangles: 2_200_000 };

const SHOTS = [
  'overview-5km',
  'topdown-5km',
  'D01_harbor',
  'D01_harbor_quay',
  'D02_old_town',
  'D02_old_town_piazza',
  'D03_oasis_market',
  'D03_oasis_bazaar',
  'D04_downtown',
  'D04_downtown_plaza',
  'D05_canyon_gorge',
  'D05_canyon_floor',
  'D06_quarry',
  'D06_quarry_pit',
  'D07_lighthouse_islands',
  'D07_lighthouse_headland',
  'D08_wind_mesa',
  'D08_wind_mesa_ridge',
  'D09_salt_flats',
  'D09_salt_pans_coast',
  'D10_olive_valleys',
  'D10_olive_river_mill',
  'D11_solar_basin',
  'D11_solar_heliostats',
  'D12_observatory_peak',
  'D12_observatory_summit',
  'R_play_downtown_roadster',
  'R_play_coastal_boat',
  'R_play_night_downtown',
  'R_play_harbor_walk',
];

(async () => {
  const outDir = path.join('audit', 'expansion', stage, '5km');
  const shotsDir = path.join(outDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });

  console.log(`\n=== Aurelia 5 km GPU Benchmark · Stage ${stage} ===`);
  const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
  let browser;
  const errors = [];
  try {
    await new Promise((ok, bad) => {
      server.stdout.once('data', ok);
      server.once('exit', (c) => bad(Error('Server exited ' + c)));
    });
    const args = ['--enable-precise-memory-info'];
    if (process.platform === 'darwin') args.push('--use-gl=angle', '--use-angle=metal');
    browser = await chromium.launch({ headless: !headed, args });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    page.on('pageerror', (e) => { errors.push(e.message); console.error('[pageerror]', e.message); });
    page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error('[console.error]', m.text()); } });

    const t0 = performance.now();
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => !!window.__world5km, null, { timeout: 60000 });
    const bootMs = Math.round(performance.now() - t0);

    const gpu = await page.evaluate(() => {
      const c = document.querySelector('#canvas-container canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      const dbg = gl?.getExtension('WEBGL_debug_renderer_info');
      return dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER);
    });
    console.log(`GPU: ${gpu} | 5 km boot: ${(bootMs / 1000).toFixed(2)} s`);
    if (!allowSoftware) {
      assert.doesNotMatch(gpu || '', /swiftshader|llvmpipe|software/i, 'Software renderer detected: ' + gpu);
    }

    await page.evaluate(() => window.__world5km.setPhotoMode(true));

    const results = [];
    for (const id of SHOTS) {
      await page.evaluate((presetId) => {
        if (presetId.startsWith('R_play_')) {
          const w=window.__world5km;
          w.setOverlayVisible(false);
          const harbor = presetId === 'R_play_harbor_walk';
          const boat = presetId === 'R_play_coastal_boat';
          w.setSunHour(presetId === 'R_play_night_downtown' ? 21.3 : 16.8);
          if(harbor) w.enterPlay(2285,920,'foot',Math.PI*.5);
          else if(boat) w.enterPlay(1450,700,'boat',-Math.PI*.5);
          else w.enterPlay(2700,2190,'car',Math.PI);
          window.dispatchEvent(new KeyboardEvent('keydown', { key:'c', code: 'KeyC' }));
          return;
        }
        if (window.__world5km.playerState?.().active) window.__world5km.exitPlay();
        const p = window.__world5km.presets.find((x) => x.id === presetId);
        if (!p) throw Error('Unknown preset ' + presetId);
        window.__world5km.setOverlayVisible(presetId === 'overview-5km' || presetId === 'topdown-5km');
        window.__world5km.jumpToPreset(p);
      }, id);

      const moving = id.startsWith('R_play_');
      if (moving) await page.waitForFunction(()=>Math.abs(window.__world5km.playerState().speed)>1);
      const start = await page.evaluate(()=>window.__world5km.playerState());
      const sample = await page.evaluate(
        () =>
          new Promise((resolve) => {
            let warm = 0;
            const dts = [];
            let last = 0;
            let maxCalls = 0,
              maxTris = 0,
              sumCalls = 0,
              sumTris = 0;
            function step(now) {
              if (warm < 15) {
                warm++;
                requestAnimationFrame(step);
                return;
              }
              if (last) {
                dts.push(now - last);
                const st = window.__world5km.stats();
                sumCalls += st.calls;
                sumTris += st.triangles;
                if (st.calls > maxCalls) maxCalls = st.calls;
                if (st.triangles > maxTris) maxTris = st.triangles;
              }
              last = now;
              if (dts.length >= 180) {
                dts.sort((a, b) => a - b);
                const meanMs = dts.reduce((a, b) => a + b, 0) / dts.length;
                const st = window.__world5km.stats();
                const pm = performance.memory;
                resolve({
                  fps: +(1000 / meanMs).toFixed(2),
                  meanMs: +meanMs.toFixed(2),
                  p95Ms: +dts[Math.floor(dts.length * 0.95)].toFixed(2),
                  worstMs: +dts[dts.length - 1].toFixed(2),
                  over33: dts.filter((t) => t > 1000 / 30).length,
                  meanDraws: Math.round(sumCalls / dts.length),
                  maxDraws: maxCalls,
                  meanTris: Math.round(sumTris / dts.length),
                  maxTris,
                  liveChunks: st.liveChunks,
                  jsHeapMB: pm ? +(pm.usedJSHeapSize / 1048576).toFixed(1) : null,
                });
                return;
              }
              requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
          }),
      );

      if (moving) {
        const end=await page.evaluate(()=>window.__world5km.playerState());
        sample.actor=end.vehicleType||end.charId;
        sample.travel=Math.hypot(end.x-start.x,end.z-start.z);
        assert.ok(sample.travel>4, id+' did not drive');
      }
      const shotFile = `${id}.jpg`;
      await page.screenshot({ path: path.join(shotsDir, shotFile), quality: 90, scale: 'css' });
      const flags = [];
      if (Number(sample.fps.toFixed(1)) < BUDGET.targetFps) flags.push('fps<60');
      if (sample.over33 > 0) flags.push('floor<30');
      if (sample.meanDraws > BUDGET.maxDraws) flags.push('draws>450');
      if (sample.meanTris > BUDGET.maxTriangles) flags.push('tris>2.2M');
      const pass = flags.length === 0;
      console.log(
        `  ${id.padEnd(23)} ${sample.fps.toFixed(1).padStart(5)} fps | p95 ${sample.p95Ms.toFixed(1)}ms | ${String(sample.meanDraws).padStart(3)} draws | ${(sample.meanTris / 1e6).toFixed(2)}M tris | ${String(sample.liveChunks).padStart(3)} chunks | ${pass ? 'PASS' : 'OVER (' + flags.join(',') + ')'}`,
      );
      results.push({ id, shot: shotFile, ...sample, flags, pass });
    }

    assert.deepEqual(errors, [], '5km runtime errors: ' + errors.join('; '));

    const payload = {
      meta: { stage, timestamp: new Date().toISOString(), gpu, bootMs },
      results,
      errors,
    };
    fs.writeFileSync(path.join(outDir, '5km-baseline.json'), JSON.stringify(payload, null, 2));

    const md = [
      `# Aurelia 5 km × 5 km Benchmark — Stage ${stage}`,
      '',
      `- **GPU:** \`${gpu}\``,
      `- **5 km Boot:** ${(bootMs / 1000).toFixed(2)} s`,
      `- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris`,
      '',
      'Each sample covers 180 frames after 15 warm-up frames. Moving samples must exceed 4 m. FPS is compared at the displayed precision. Frame budget violations use raw timings.',
      '',
      '| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |',
      '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |',
      ...results.map(
        (r) =>
          `| ${r.id}${r.travel?' ('+r.actor+', '+r.travel.toFixed(1)+' m)':''} | ${r.fps.toFixed(1)} | ${r.meanMs.toFixed(1)} / ${r.p95Ms.toFixed(1)} / ${r.worstMs.toFixed(1)} | ${r.over33} | ${r.meanDraws} | ${(r.meanTris / 1e6).toFixed(2)}M | ${r.liveChunks} | ${r.jsHeapMB ?? '—'} | ${r.pass ? 'PASS' : 'OVER'} | \`shots/${r.shot}\` |`,
      ),
      '',
    ].join('\n');
    fs.writeFileSync(path.join(outDir, '5km-report.md'), md);

    const passed = results.filter((r) => r.pass).length;
    console.log(`\nSaved 5 km report: ${path.join(outDir, '5km-report.md')} (${passed}/${results.length} PASS)`);
    if (strict && passed < results.length) process.exitCode = 1;
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
