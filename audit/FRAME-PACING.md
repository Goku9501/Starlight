# Aurelia frame times and Firefox recording

The test machine has an Apple M5 and 16 GB of memory. All drives use the live 5 km game, with High selected, automatic resolution, normal traffic and vehicle physics. Each drive begins with a single placement on the Ochre Coastal Highway at 17.55 game time. The test steers through keyboard events, measuring distance from successive world positions. The camera stays in the game. It checks the player’s projection each frame. The field `off` counts frames outside the camera view.

## How the measurements work

- Run `STRICT=1 npm run test:road-trip` in isolation for the 1280 × 720 Chromium test. The report measures every animation interval from departure to arrival. The strict check requires an average of at least 59.5 FPS and zero intervals longer than 1000/30 ms. Menu loading, initial placement, and the arrival screenshot are outside that interval.
- The Firefox test uses installed Firefox 162 in a temporary headless profile. A WebDriver click starts the game and activates sound. A separate local harness feeds only the WebGL canvas to the installed OBS engine at 640 × 360 and 15 FPS, with silent audio. Game FPS is measured separately. Reading pixels back adds work. This test excludes the desktop, microphone, game HUD, browser extensions and the user's OBS scene.
- A missed interval is counted even when the timestamp is only 33.34 ms. The frame times measure browser animation callbacks. They cannot guarantee physical display timing or the speed of other machines.

## Changes and evidence

| Measurement | Earlier | After |
|---|---:|---:|
| Direct-spawn key handler | [96.8 ms](frame-pacing/input-before.jsonl) | [0.4 ms](frame-pacing/input-after.jsonl) |
| First driving interval in the same input probe | 100 ms | 16.7 ms |
| Harbor walk CPU time, 95th percentile after warmup | [5.9 ms](frame-pacing/walk-before.log) | [5.3 ms](frame-pacing/walk-after.log) |
| Renderer CPU time at the first solar sign, profiled separately | [40.0 ms](frame-pacing/sign-before.log) | [14.0 ms](frame-pacing/sign-after.log) |

The audio graph now initializes silently during loading and resumes on interaction. The input probe includes a separate New Game path which already initialized sound on click. Its key handler measured 0.3 ms before and 0.2 ms after. Boot still includes world construction and shader work.

The [earlier drive](island-5km/trip.json) missed two intervals. After the audio change the [first repeat](frame-pacing/chromium-first.json) still missed one at 146.7 m. Instrumenting WebGL traced the delay to three material programs on P06, the solar direction post. Each streamed scenery group now starts compiling against the active lighting when it loads, before its closest detail level enters view.

Terrain contacts skip surface coloring and are compared with rendered terrain at 5,658 points. The game reuses traffic poses, immutable character geometry and texture color samples. Animated cloth and seated draw ranges stay separate. It spreads out terrain updates and distant pedestrian work, skips unchanged HUD labels and reduces resolution after a cluster of late frames. Recording mode caps the scene buffer at 921,600 pixels and the shadow map at 1024 × 1024.

## Firefox and recovery

The original OBS logs continued after the game disappeared. Earlier focus logs showed repeated keys and a modifier change, without enough information to identify the shortcut. One fresh Firefox recording stopped delivering frames after the 500 m checkpoint while the browser process remained alive. The macOS crash report available here identified the Firefox crash reporter, which failed accessing its telemetry store. The same reporter error occurred during a successful drive. The original Firefox crash reports were inaccessible. These observations do not establish a single cause.

The [first completed Firefox drive](frame-pacing/firefox-first.json) averaged 59.90 FPS at a 1280 × 635 viewport. Eight frames exceeded the budget and the slowest took 66.68 ms. This diagnostic rerun requested native crash handling in its temporary process. The [leave test](frame-pacing/firefox-first.log) logged a dismissed browser warning and an active saved buggy.

The game now releases held controls and checkpoints on focus loss, backgrounding, graphics interruption and page exit. It saves every five seconds of active simulation. A repeated W with Command or Ctrl is cancelled when the browser delivers the event. A deliberate close still uses the native warning after user interaction. No web page can intercept every system shortcut or save after a process is killed.

## Full route and gameplay checks

The [strict Chromium drive](frame-pacing/chromium.json) covered 5,000.22 m in 183.76 seconds at 59.997 FPS. Across 11,025 intervals the 95th percentile was 17.6 ms and the worst was 17.8 ms. No interval exceeded the 30 FPS budget. The buggy stayed in view with full health. The largest measured lateral error was 17.4 cm. Sampled resolution varied from 1024 × 576 to 1280 × 720. The original run had a slightly faster 95th percentile of 16.8 ms. The largest benefit was removing the two stalls.

![End of the continuous Chromium drive](frame-pacing/arrival.jpg)

The [strict graphics benchmark](expansion/FramePacing/5km/5km-report.md) passed all 30 samples. It covered two overviews, two views of each district, a daytime drive, a night drive, boating and a harbor walk. Across 5,400 measured intervals, the worst took 17.8 ms. Samples start after 15 warm-up frames and exclude travel between viewpoints.

The [automated suite](frame-pacing/tests.log) passed. The [browser suite](frame-pacing/gameplay.log) covered movement, [all 18 playable walkers](frame-pacing/walking.json), 11 objective triggers, settings, collision damage, deformation replay, rollover, repair, launch boarding, graphics loss and restoration. It exposed a bug where a focused checkbox prevented Escape from resuming the simulation. The corrected settings test and native leave-warning check passed.

The [coverage test](frame-pacing/coverage.json) found all 84 downloads and 60 scenery types submitted for rendering. It visited 12 districts and [boarded and exited all 16 vehicles](frame-pacing/coverage.log). Those tests use separate starting positions and staged events.

## Recording at a 1280 × 720 viewport

The [first 720p run](frame-pacing/firefox-720.json) reached 5,000.15 m with a 59.01 FPS average, 78 over-budget intervals and a 49.98 ms maximum. OBS produced 2,839 frames. The decoder returned 2,838 frames and detected no flat images. Dismissing the first warning retained play. The test timed out waiting for an in-place reload after accepting the second warning. Reopening that test profile in a separate Firefox process and pressing Continue [restored the same buggy at zero position error](frame-pacing/firefox-720.log).

The game averaged close to 60 FPS despite recurring missed refreshes, so the one-second resolution check did not act. Automatic resolution in recording mode now reserves 10% per axis. Two intervals of at least 29 ms within four seconds can lower the scale to 80% and delay recovery for 20 seconds. The normal High setting remains available with recording mode off.

One repeat with the revised governor stopped supplying images after 1.25 km. The [completed repeat](frame-pacing/firefox.json) averaged 59.98 FPS with two late intervals (33.34 and 36.58 ms). The [recorder log](frame-pacing/firefox.log) measured up to 35 ms in the synchronous canvas copy and found one flat image among 2,826 decoded frames.

A resize after drawing resets the canvas. Automatic resolution changes now wait for the beginning of the next game frame. The final recording test also switched the external recorder from a synchronous canvas copy to a WebGL pixel buffer. It polls for GPU completion without blocking the game, then scales completed frames for the same OBS output. This change applies to the test harness. Desktop OBS capture uses a separate path. Two later test starts were interrupted during macOS sleep. They are excluded from the continuous route figures.

The [final Firefox recording](frame-pacing/firefox-final.json) covered 5,000.22 m at 59.988 FPS. One of 11,023 intervals measured 33.34 ms at 1,662 m, missing the strict floor by about 0.007 ms. The 95th percentile was 17.12 ms. The game drew at up to 1152 × 648 in the 1280 × 720 viewport. The camera kept the buggy in frame and health stayed at 100 at every checkpoint.

The [final recording log](frame-pacing/firefox-final.log) shows a successful leave warning, active audio, no graphics loss at arrival and a clean OBS shutdown. OBS reported 2,828 output frames. The decoder returned 2,827 frames with no flat images. The Chromium regression sampled 11 resized frames and found no black centers. The Firefox test used a temporary profile and macOS idle sleep prevention for the test process. The earlier interruptions and the full desktop recording setup remain unresolved.

![Decoded Firefox and OBS frame](frame-pacing/firefox.jpg)
