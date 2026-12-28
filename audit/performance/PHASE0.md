# Aurelia driving performance · Phase 0

**CPU work in pedestrian navigation is the main cause of stutter.** Across the eight baseline drives, the pedestrian update took more than half of every frame that exceeded 33.33 ms. The largest pause took 1,265.7 ms on the coastal highway. Of that, 1,251.7 ms fell inside the pedestrian update. The [built-in meter](phase0/country-normal-second.json) dropped to 6 FPS for that window.

## Driving baseline

The comparison uses the existing Recording mode switch to reduce the pixel budget by 58%. Game code, settings defaults, models and tests are unchanged. These are observations of two existing settings. Live traffic and the timing of route searches vary between passes, so the difference in FPS cannot be attributed entirely to resolution.

| Drive and mode | Frames | FPS | Lowest meter FPS | Mean frame | P95 | Worst | Frames over 33.33 ms | Draws/frame | Triangles/frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Old town · default](phase0/town-normal-first.jpg) | 943 | 58.38 | 48 | 17.13 ms | 20.0 ms | 234.9 ms | 6 | 658 | 2,951,222 |
| [Old town · recording](phase0/town-capture-first.jpg) | 952 | 58.99 | 52 | 16.95 ms | 17.8 ms | 99.9 ms | 6 | 638 | 2,965,006 |
| [Open country · default](phase0/country-normal-first.jpg) | 883 | 53.57 | 6 | 18.67 ms | 17.9 ms | 1,265.7 ms | 13 | 166 | 1,121,673 |
| [Open country · recording](phase0/country-capture-first.jpg) | 943 | 58.35 | 33 | 17.14 ms | 17.9 ms | 271.5 ms | 4 | 193 | 1,108,324 |

All four median frame times were 16.7 ms. At default resolution 19 of 1,826 intervals exceeded the 30 FPS budget. Another 10 of 1,895 exceeded it in recording mode. The one-second meter can hide a short freeze. The slowest frame in the first town run lasted 234.9 ms even though the lowest meter reading there was 48 FPS.

## CPU and GPU

Separate profile passes timed the full WebGL render with asynchronous WebGL 2 elapsed-time queries every fifth frame. All 382 queries returned results, with zero disjoint events. CPU time spans the animation callback through render submission. The browser can overlap GPU and CPU work, so the two columns should be read independently.

| Profile | CPU median | CPU P95 | GPU median | GPU P95 | GPU samples |
| --- | ---: | ---: | ---: | ---: | ---: |
| Town · default | 10.5 ms | 11.7 ms | 12.09 ms | 13.29 ms | 97 |
| Town · recording | 10.1 ms | 12.5 ms | 10.67 ms | 12.98 ms | 97 |
| Country · default | 7.1 ms | 7.9 ms | 6.77 ms | 11.09 ms | 91 |
| Country · recording | 7.2 ms | 8.6 ms | 5.12 ms | 7.68 ms | 97 |

At the default town setting, typical GPU work leaves about 4.6 ms of a 16.67 ms budget. Town has the least graphics headroom. In the country, both processors typically finish well within budget. Reducing resolution saved 1.42 ms of median GPU time in town and 1.65 ms in the country. Neither setting maintained the requested frame-time floor.

## What stalled

In a [fresh session](phase0/paths/summary.json) the benchmark measured individual pedestrian searches over another 3,774 frames. Of 28 intervals over 33.33 ms, two operations accounted for the majority of time in every case.

| Operation | Slow frames dominated | Peak time in one frame |
| --- | ---: | ---: |
| [Finding a detour around an obstacle](../../src/footpaths.js) | 24 | 240.1 ms |
| [Checking walkable links while choosing a route](../../src/citizens.js) | 4 | 87.0 ms |

The [worst detour](phase0/paths/town-capture-second.json) took 240.1 ms of a 253.5 ms frame. The [largest link check](phase0/paths/town-normal-first.json) made 125 calls to the collision world's safety check in one frame. Both searches run synchronously. The pedestrian update continues across the world even when the player is on an open road. The second session did not reproduce the 1.27-second pause, so its exact search type remains unknown.

**Phase 1 priority** is to bound navigation work per frame while preserving collision checks, then measure the same drives again. In the default town profile, vehicle updates took 3.7 ms at the median and render submission took 2.9 ms. These are additional costs to profile alongside the graphics work.

## Verification

[All ten commands in `npm test` passed](phase0/tests.log). All 160 on-screen meter readings matched the frame data across 20 sampled drives and 9,399 frames. No page errors were recorded. The car was undamaged throughout the baseline and GPU passes. In the separate pedestrian diagnostic it picked up 0.0657 damage between drives and retained it through the last three samples. Damage stayed constant within every measured drive. The diagnostic is excluded from the FPS comparison.

## How to reproduce

- The [benchmark](../../tools/perf-check.cjs) starts a loopback server and runs the real animation loop in headless Playwright Chromium 151.0.7922.34 on Apple M5 through ANGLE Metal. The viewport is 1280 × 832 CSS pixels at device scale 2. The canvas measures 1839 × 1195 by default and 1190 × 773 in the 720p budget mode. The aspect ratio determines the exact size.
- The game clock reads 10:30. Pedestrians, moving traffic, lighting and shadows stay active. The harness stages the Solar Compact EV facing north at 472 E, 190 N in town and 868 E, 604 N on the Ochre Coastal Highway. It presses W, then C for cruise at about 25 km/h. It uses no scripted frame clock. Screenshots are taken after sampling. There is no OBS or video capture load.
- Each route and setting has two passes of eight complete meter windows, with the setting order reversed on the second pass. The GPU passes are separate. The [summary](phase0/summary.json) includes each meter reading and the per-run timing statistics. The adjacent JSON files preserve individual frames. The baseline excludes the GPU and navigation profile runs.
- The test page aligns the first meter window and records successive wall-clock intervals at the meter, independent of the game's capped simulation step. FPS equals total frames divided by elapsed seconds. Draws and triangles are per-frame averages of the meter's counters. Three.js r170 resets these counters after rendering the shadow map. GPU time includes the shadow work.
- These are short daytime drives on two roads. They establish a comparison point for later phases. They do not establish a minimum FPS across all routes, browsers or recording setups.

From the project root with Playwright Chromium installed, use a fresh directory for each rerun.

```sh
node tools/perf-check.cjs --report audit/performance/phase0
node tools/perf-check.cjs --report audit/performance/phase0/paths
PERF_DIR=audit/performance/recheck node tools/perf-check.cjs
PERF_PATHS=1 PERF_DIR=audit/performance/recheck/paths node tools/perf-check.cjs
```
