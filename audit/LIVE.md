# Aurelia playtest and recording review

[Play the game locally](http://127.0.0.1:5173) · [Watch the keyboard playthrough](live/play.webm) · [Read the test log](live/keyboard.log)

The silent WebM runs for 53.24 seconds. [Playback checks](live/video-check.json) confirmed that the local file seeks to five points, including the last two seconds. Open the file directly to scrub through it. The development server serves the entire file and seeking over HTTP returned to the start in the test browser.

## What changed in play

- Walking and sprinting use measured travel, head and shoulder turns, planted reversals, wrist movement, braking and a landing dip. A jump pressed up to 135 ms before landing can carry through. The hands curl progressively as they take the wheel or bars.
- C11 and C14 have flexible aprons. C17's long skirt, overlaid front panel, edging and embroidery move with the legs and fold over a seated lap. Geometry belongs to each instance so posing a resident leaves the player's outfit alone. The lower detail version of the garment now follows the same motion. Tests caught a hem going about 6 cm below the floor during a sprint. Limiting the tilt of loose fabric and lifting low folds removed that failure in the sampled poses.
- Pedestrians can find short detours around obstacles, temporarily avoid blocked routes, yield to vehicles and move out of a player's path. A face-to-face stop at the harbor crossing used to block both characters. A resident can now take a step that increases separation even when both are already too close. Press **G** to greet someone nearby in clear view.
- **C** toggles automatic forward movement. Steer with the arrow keys and press **C** again to stop. Opening the map, switching focus or using a shortcut modifier clears held input and cruise. An active game requests a browser warning on leaving. **Resume** recovers the latest saved player or vehicle when local storage is available.
- Walk to West Pier and press **T** for Lighthouse Isle. The ferry provides instant travel between landings. Both the island and harbor still support manual boating.

## The route

![Arrival at Lighthouse Isle](live/island.jpg)

The [landing](live/landing.jpg) has a timber approach, lamps, planted retaining walls and a marked stair. The cottage footprint had pushed earth over the upper treads. The terrain now clears all 22 treads, and the [summit path](live/summit.jpg) joins a square landing. A rock and juniper cluster moved to level ground. The map and return prompt identify the correct destination.

[Market stalls](live/court.jpg) have striped awnings, signs and produce, with clearance from the existing stalls. [Old Town](live/oldtown.jpg) has shaded lanes. The [plaza](live/plaza.jpg) has patterned tile and citrus planting. The [harbor](live/harbor.jpg) and [promenade](live/promenade.jpg) have new waterfront details and birds.

## Verification

| Run | Result |
|---|---|
| [Keyboard playthrough](live/keyboard.log) | Chromium rendered 2,556 gameplay frames with no reported WebGL loss or page exceptions. Playwright sent real key and pointer events on the normal animation loop. Its in-page callback read state only. The route covered walking, sprinting, jumping, a modifier during movement, cruise, map, boarding, steering, braking, exiting, C17's run, the west pier, both ferry directions and a climb and descent of the lighthouse stairs. |
| [District simulation](live/district.log) | All 16 vehicles passed boarding and disembarking, including the three boats. Additional cases covered braking, interruptions, alternate doors and a blocked crossing. The crossing test measured a change from 0.72 m to 1.54 m of separation. |
| [Pedestrian trips](live/trips.json) | During two simulated minutes, all 25 walkers completed trips. They made 116 trips in total and rerouted 30 times. The smallest sampled center separation was 0.67 m. Tests also exercised greeting, conversation, yielding and evasion. |
| [Assets and poses](live/checks.txt) | All 84 models, 18 character rigs, 1,080 palm contacts, 6,696 boarding poses, partial finger closure, three garment ranges and local route checks passed. The garment tests cover running, jumping, landing, seated posture, floor clearance, instance isolation and detail changes. |
| [Gameplay regression](live/gameplay.log) | The game controllers ran inside Chromium with controlled stepping. Checks covered vehicles, walls, water, bridge access, camera obstruction, input, small screens, checkpoint restoration, deliberate WebGL loss and recovery. |
| [Viewer regression](live/browser.log) | The viewer loaded 84 models, passed 11 map destinations, 18 follow selections, the inspector, pause, phone layout and a deliberately unavailable asset. [Render counts](live/viewer/render.json) are scene samples. |

## Why Firefox disappeared

In the [original recording review](GAMEPLAY.md) the game was visible at 01:08.14. The preceding tab appeared around 01:08.19 and also closed. A new tab appeared around 01:08.34. The macOS log still showed the Firefox process running without a visible window.

The [OBS log excerpt](live/obs-source.log) puts recording start at 13:15:08.867 on December 26. OBS recorded 4,533 frames at 1080p60 with hardware H.264 encoding and stopped normally at 13:16:24.533, about 7.5 seconds after the game disappeared. OBS reported that it lacked permission to install global hotkeys.

The [macOS input timing](live/focus.log) shows a repeating key delivered to Firefox roughly every 83 ms. Modifier flags changed at 13:16:17.002, about 55 ms before the previous tab appeared, then again at 13:16:17.369. The key was released at 13:16:17.585. This makes a repeated close-tab shortcut the leading explanation. Holding W and pressing Command could produce this sequence. [Mozilla lists ⌘W as Close Tab, with an exception for pinned tabs](https://support.mozilla.org/en-US/kb/keyboard-shortcuts-perform-firefox-tasks-quickly). The logs do not identify the key or modifier. Access to the Firefox crash-report directory was restricted, so a content-process failure remains possible.

**When recording on Mac**, right-click the game tab and select **Pin Tab**. Keep the game visible, move with the arrows or **C**, and release W before using Command. If a tab closes, try **⌘⇧T** and select **Resume** on the original local address. The game cannot override reserved browser shortcuts or guarantee a prompt.

## Firefox with OBS

These isolated tests used temporary Firefox profiles and the installed OBS recording engine. They sent only the game canvas at 960 × 540, sampled up to 15 times per second, into a 24 fps output. They excluded the desktop and microphone and left the regular OBS and Firefox settings untouched. The controller checked fresh incoming images as well as the encoded frame count. The leave check cancelled a scripted reload after real user activation.

- An [earlier windowed run](live/firefox-obs.log) passed 106 seconds with 1,503 incoming images and 2,553 output frames.
- A [later attempt](live/firefox-stall.log) stopped receiving images around the 40-second mark. The test stopped its own browser after a nine-second timeout. That attempt lacked visibility telemetry.
- In the [125-second windowed diagnostic](live/firefox-window.log), OBS wrote 3,010 frames. The game paused twice while Firefox reported the document hidden. The longest gap was 19.527 seconds, which failed the six-second continuity limit. The game resumed and C17 was driving at the final sample. The browser stayed open until test teardown. The Firefox crash reporter logged a storage permission error while gameplay continued. That message alone cannot identify which process triggered the reporter.
- A [100-second headless run](live/firefox-headless.log) passed the continuity check with 683 incoming images and 2,409 encoded frames while other tests were running. It also logged the reporter permission error.
- The [dedicated 90-second headless run](live/firefox-solo.log) used the final build without the other browser tests. Firefox stayed active, the game averaged 39.3 rendered frames per second and OBS wrote 2,168 output frames from 1,134 incoming images. The longest input gap was 1.699 seconds. The reload warning appeared once and dismissing it kept the player in the world. The crash reporter still logged the permission error.

The hidden-window pauses explain how a recording can freeze while the browser remains alive. The original recording showed successive tabs closing. The isolated tests did not reproduce those closures or the original 1080p60 desktop capture.

## Limits

The full game uses original procedural poses and wrist-based hand shapes. The cloth follows leg motion and uses a local floor constraint. Contact tests measure sampled points, leaving possible intersections with props, other cloth or steep surfaces. Paths use a surveyed network and short local searches. Traffic follows designed roads. The market counters are scenery. See the [run instructions](../README.md) to repeat the project tests.
