# Aurelia performance · Phase 1

## Driving with traffic and effects

**High averaged 60 FPS in town and country.** The slowest frame was 20.9 ms. The previous 19 frames above 33.33 ms on default settings fell to zero. Across all 12 passes including GPU profiles, 96 meter readings matched 5,814 sampled frames over 96.9 seconds. All passes began and ended at their intended resolution with automatic resolution enabled.

| Drive | Average FPS | Lowest meter FPS | Mean frame, ms | Worst frame, ms | Frames >33.33 ms | Draws/frame | Triangles/frame |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town, High | 58.38 → 60.00 | 48 → 60 | 17.13 → 16.67 | 234.9 → 20.9 | 6 → 0 | 658 → 623 | 2,951,222 → 1,754,529 |
| Country, High | 53.57 → 60.00 | 6 → 60 | 18.67 → 16.67 | 1,265.7 → 19.1 | 13 → 0 | 166 → 165 | 1,121,673 → 708,330 |
| Town, Recording | 58.99 → 60.00 | 52 → 60 | 16.95 → 16.67 | 99.9 → 19.3 | 6 → 0 | 638 → 600 | 2,965,006 → 1,753,580 |
| Country, Recording | 58.35 → 59.99 | 33 → 60 | 17.14 → 16.67 | 271.5 → 20.0 | 4 → 0 | 193 → 194 | 1,108,324 → 703,267 |

Each cell shows [Phase 0](PHASE0.md) → [Phase 1](phase1/final/summary.json). The first and second passes are pooled by frame, with recording mode order reversed. The browser ran on an Apple M5 MacBook Air with 16 GB RAM, headless Chromium 151.0.7922.34 using ANGLE Metal. The 1280 × 832 viewport at DPR 2 produced 1839 × 1195 on High and 1190 × 773 in Recording mode. Both runs used the game's existing effects. Recording mode limits pixels. OBS and Firefox were outside this benchmark.

The Playwright driver placed the Solar Compact on the [old town road](phase1/final/town-normal-first.jpg) or [coastal highway](phase1/final/country-normal-first.jpg), accelerated with W and engaged cruise around 25 km/h at 10:30 game time. The probe recorded elapsed frame intervals at the built-in meter, independent of the game's capped simulation delta. Each pass covered eight complete meter windows after loading. Draws and triangles are averages of the main render counters. Three.js resets those counters after shadow rendering. These short, straight drives cannot establish a minimum across the whole game, loading, other hardware or sustained recording.

## Where time went

On the two High drives, the peak pedestrian update dropped from **221.7 to 2.7 ms** in town and **1,251.7 to 2.4 ms** in the country. Median CPU time through render submission fell from 10.3 to 5.0 ms and from 7.0 to 3.7 ms respectively.

| Separate profile | CPU median, ms | GPU median, ms | GPU P95, ms |
| --- | ---: | ---: | ---: |
| Town, High | 10.5 → 5.2 | 12.09 → 10.57 | 13.29 → 12.67 |
| Country, High | 7.1 → 3.8 | 6.77 → 6.44 | 11.09 → 9.52 |
| Town, Recording | 10.1 → 5.1 | 10.67 → 7.60 | 12.98 → 11.05 |
| Country, Recording | 7.2 → 3.8 | 5.12 → 6.17 | 7.68 → 6.61 |

WebGL elapsed-time queries sampled the whole render every fifth frame, with 390 valid results and zero disjoint events. CPU and GPU times overlap. Town rendering now uses the largest share of the frame budget. In country Recording mode, median GPU time rose by 1.05 ms and draws increased by one, even though P95 GPU time improved. Country GPU timings varied between sessions. An [earlier build](phase1/driving/summary.json) measured 11.30 ms for the High country median. A single session cannot establish a sustained GPU improvement.

The pedestrian scheduler rotates through unfinished searches with a shared 1.65 ms target and a 256-step ceiling per update. It yields between walkability probes. This is a soft budget because individual probes and immediate collision avoidance still run to completion. Static dense colliders use indirect BVH raycasts on original geometry. Vehicle and player status, input, camera and pose calculations reuse temporary storage. Lamp selection keeps the four nearest candidates without sorting the full list every frame. Navigation jobs, Three.js intersections, DOM updates and streaming still allocate memory.

## Loading and render detail

| Local browser check | [Before](phase1/before/views.json) | [After](phase1/after/views.json) |
| --- | ---: | ---: |
| Play available | 2,854 ms | 1,115 ms |
| Full world ready | 2,854 ms | 2,808 ms |
| GLB payload | 122,611,920 bytes | 66,427,740 bytes |
| Town, main camera triangles | 3,080,186 | 1,779,724 |
| Trees | 1,080,739 | 282,212 |
| Buildings | 337,783 | 250,092 |
| Skinned characters | 27,293 | 15,686 |
| Country, main camera triangles | 1,004,920 | 591,103 |
| Country, main camera draw calls | 156 | 163 |

The loading comparison used one navigation per version with the same source models and scripts from revision `08491e7` for the baseline. It measures local startup, so small differences in full load time may be noise. Play opened about 61% earlier. In the new run the player moved while 58 of 84 models were loaded. Five vehicles were available in the harbor and all 16 after streaming. The rest of the assets load in batches of three, with residents installed over multiple frames. Traffic, switching heroes, fast travel in Play and checkpoint resume wait for the full world.

The local server caches lossless Meshopt representations on demand. All 3,962 buffer views decoded byte for byte, preserving original order, garment ranges, skinning, damage data and source files. The payload fell 45.8%. Static servers can still serve original GLBs.

The fixed [town view before](phase1/before/town-high.jpg) and [after](phase1/after/town-high.jpg) separates geometry counts from the moving benchmark. Buildings, trees and residents use separate distance meshes. Distant meshes trade fine detail for fewer triangles. Trunk bases, garment positions and near geometry have regression coverage. Terrain tiles share the original attributes and preserve every oriented triangle. More visible tiles can increase calls, as seen in the fixed country view.

High is the default under **Graphics, sound & recording**. The fixed town view used 1,779,724 triangles on High, 1,422,914 on [Medium](phase1/after/town-medium.jpg) and 1,223,086 on [Low](phase1/after/town-low.jpg). Shadow sizes were 2048, 1024 and 512. A separate simulated slowdown reduced Low from 1095 to 985 pixels wide. Disabling automatic resolution restored 1095 pixels and both preferences survived reload. Automated tests also cover gradual recovery and the 60% scale floor.

## Verification

[The npm test log](phase1/tests.log) includes the original suites plus lossless model round trips, quality budgets, terrain coverage, tree bases, instance reuse and incremental path checks.

- [Live keyboard gameplay](phase1/live.log) covered walking, sprinting, jumping, driving, braking, exit and the ferry.
- [Driving](phase1/road.log) and [impact](phase1/impact.log) covered asphalt and earth braking, airborne landings, deformation, rollover, recovery and repair. Handling constants are unchanged.
- [Gameplay](phase1/gameplay.log) and [browser checks](phase1/browser.log) covered all 18 playable rigs, 16 vehicles, traffic, travel, checkpoints, context recovery, phone layout and a missing model.
- The [district test](phase1/clearance.log) checks the population through 120 seconds of simulation. With variable path scheduling, the original test could put its car off a pier, 1.65 m below the pedestrian. The staged approach now uses the level promenade and additionally checks height and actual lateral movement. The original assertions remain in place.
- Two benchmark attempts stopped before the second timed interval. A [diagnostic replay](phase1/final/town-capture-first-interrupted.jpg) caught a pedestrian blocking the side of a stopped car. The old avoidance speed threshold left the walker in the car's path. The new proximity check lets the walker step away even when the car is stationary. The regression test measured side clearance growing from 0.36 to 0.77 m in 0.30 s. The table uses a complete rerun after this fix.

Recompute the results from saved frame data or run fresh local checks with Playwright Chromium installed.

```sh
node tools/perf-check.cjs --report audit/performance/phase0
node tools/perf-check.cjs --report audit/performance/phase1/final
npm test
npm run test:quality
npm run test:perf
```
