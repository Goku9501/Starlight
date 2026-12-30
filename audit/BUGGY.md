# Aurelia · Buggy handling, recovery and rendering

The recording shows recovery around 1 min 41 s. The previous recovery path repositioned the vehicle and kept its damage, which also reduced power. The capture cuts off part of the vehicle HUD, so the HP percentage at that instant cannot be read reliably. The code and tests establish the previous behavior.

## Controls and recovery

- Press **R** to return to a safe position and restore full HP, including bent body panels, suspension and power. This keeps the existing fuel level and gear range. A failed search for a safe position leaves the vehicle unchanged.
- **G → Service** repairs a grounded vehicle where it stands and refills the tank for 50 CR. An overturned vehicle needs room to recover first. Both actions update the save. The numeric HUD rounds to the nearest percent.
- **L** switches between low range and road speed. Low range caps unboosted speed at 42% of the road setting. W takes over from cruise. Hold Shift with W for full power.

## Measurements

The V05 tests use the 5 km fleet and 120 Hz solver on level asphalt without collisions, traffic or boost unless marked. Steering time is measured from full steering input to 90% of the peak yaw rate in the first half second under throttle. This measures the simulation response, excluding keyboard, display and browser latency.

| Test | Previous | Updated |
| --- | ---: | ---: |
| 0–80 km/h | 5.08 s | 3.87 s |
| 0–80 km/h with boost | 4.03 s | 3.15 s |
| Speed after 25 s | 99.5 km/h | 120.4 km/h |
| Speed after 25 s with boost | 130.3 km/h | 144.6 km/h |
| Steering at 20 km/h | 183 ms | 150 ms |
| Steering at 50 km/h | 92 ms | 67 ms |
| Steering at 80 km/h | 108 ms | 75 ms |
| Heading change after 500 ms at 80 km/h | 10.8° | 13.2° |

## Rendering

The pictures compare the same browser scenarios before and after the rendering changes. Timing can shift moving subjects slightly.

| Scene | Before | After |
| --- | --- | --- |
| Harbor water | [Original sea](buggy/sea-before.jpg) | [Reflected boat and coast](buggy/sea.jpg) |
| Downtown | [Original night](buggy/night-before.jpg) | [Lamp glow and rear lighting](buggy/night.jpg) |

High and Ultra capture the game sky in a floating-point cube and use it for image-based lighting. The sea reflects a clipped mirror view at 384 × 216, up to 24 times a second near water. A six-sample sun-shadow integration adds atmospheric light. Contact shading uses neighboring depth samples. A quarter-resolution brightness pass feeds bloom. Moving cameras blur toward the edges at high speed. The HUD stays sharp. Trees and plants use a thin-leaf light transmission approximation. There is no skin scattering simulation.

Road and terrain roughness, pore occlusion and normal maps come from matching procedural height fields. The harbor container fittings remain batched. The buggy stop lamps use the existing panel deformation and repair system. Recording mode disables the mirror and post effects. Medium retains sky lighting, and Low uses the direct rendering path.

## Reproduce

Run `npm test`, `npm run test:5km`, `npm run test:coverage5km` and `STRICT=1 npm run test:road-trip`. Run the timed drive on its own. It uses keyboard input after a single spawn and integrates the vehicle's horizontal travel between frames. The benchmark counts animation callback intervals above 33.33 ms. A passing run cannot guarantee a frame floor across hardware, browser profiles or recording workloads.

## Browser checks

The [first run with the new effects](buggy/first-drive.json) averaged 59.92 FPS and missed the limit three times. The worst frame was 184.2 ms at 3,718 m, where the first coastal mirror pass appeared. The mirror buffer now initializes during loading and matches the HDR target's sample count. Streamed objects compile for the active render target.

| Chromium, High, 1280 × 720 viewport | [Previous build](frame-pacing/chromium.json) | [Updated drive](buggy/drive.json) |
| --- | ---: | ---: |
| Distance | 5,000.22 m | 5,000.28 m |
| Duration | 183.76 s | 152.53 s |
| Average FPS | 60.00 | 60.00 |
| 95th percentile frame interval | 17.6 ms | 17.5 ms |
| Slowest frame | 17.8 ms | 17.8 ms |
| Frames above 33.33 ms | 0 | 0 |
| Maximum distance from route center | 0.17 m | 0.71 m |

The previous column uses the project's saved route report. The updated drive ran with automatic resolution and covered 9,151 measured intervals. At the 21 distance samples the internal buffer ranged from 1024 × 576 to 1280 × 720. Draw calls ranged from 99 to 231, with 0.88–1.52 million triangles including extra passes. The buggy remained in frame throughout, with 100% HP at each checkpoint. [Arrival screenshot](buggy/arrival.jpg)

The browser regression stages a rear impact and low fuel, applies [garage service](buggy/service.jpg) through the UI and tries the button again. The second click incurred no charge. It also verifies the saved condition after R, a van crash and reload, inversion and recovery, context loss and restoration, 11 objectives and 18 playable characters.

The [coverage run](buggy/coverage.json) visited all 12 districts, loaded 84 GLBs, confirmed 60 scenery groups in the main camera and boarded and exited all 16 vehicles. The test excludes the reflected view when counting visible scenery. A separate 120-frame turn had zero off-screen samples. The HUD fit at 800 × 600, 1280 × 720 and 1920 × 1080.

## Geometry and frame budgets

The [initial 30-scene benchmark](buggy/before-culling.json) met the timing target in every scene, but the harbor walk averaged 2,261,410 triangles. Profiling found all 450 boulders were being submitted in both the main and shadow passes, even from the quay. The renderer now filters instance transforms by the fog range, with a margin for camera movement and the edges of the view. All original rock geometry and collision objects remain. The regression test checks fast travel and restoration of the full island view.

The [final benchmark](expansion/Buggy/5km/5km-report.md) passed all 30 scenes on the Apple M5 in Chromium. The harbor walk averaged 2,158,756 triangles, 430 draws and 60.0 FPS. The triangle budget uses the mean over the sample. The single largest harbor walk frame reached 2,211,587 triangles. The longest frame interval across the 30 samples was 17.7 ms. The benchmark measures 180 intervals per scene after 15 warmup frames. It excludes startup and transitions between presets. The full route test measures continuously after spawning.

Run `STAGE=Buggy STRICT=1 npm run bench:5km` for the benchmark and screenshots. The new draw and triangle totals include shadows, reflections and post-processing passes. Older captures with Three's default statistics reset excluded shadow submissions.

## First traffic encounter

After the boulder change, a [repeat drive](buggy/traffic-stall.json) missed the strict frame-time limit once at 414.6 m. The 33.4 ms interval occurred at the same spot as a delay on the initial run. A short instrumented drive logged WebGL linking and first material draws. Time elapsed from the animation timestamp to the sample callback fell from [38.5 ms](buggy/traffic-before.log) to [12.8 ms](buggy/traffic-after.log) on the frame that first showed the detailed V02 solar compact. The additional shader link disappeared from that encounter after the traffic pool began compiling shared materials when its models load. These diagnostic timings are separate from the full uninstrumented route.

The [run before boulder culling](buggy/pre-culling-drive.json) passed with a worst interval of 33.30 ms. The [final strict drive](buggy/drive.json) after both optimizations averaged 59.996 FPS and recorded a worst interval of 17.8 ms. No intervals exceeded 33.33 ms.
