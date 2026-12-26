# Aurelia | Vehicles and street life

This report covers the previous build. The [latest gameplay review](LIVE.md) includes the updated hand poses, fabric, street interactions and Firefox recording results.

[Boarding and steering, 8.8 seconds](upgrade/boarding.webm) · [Wheel close-up](upgrade/frame-123.jpg) · [Promenade](upgrade/promenade.jpg) · [Plaza](upgrade/plaza.jpg) · [Market](upgrade/market.jpg)

## Try it

Press **P** at Harbor Boulevard. Approach the teal compact beside the promenade at 464 E, 182 N. Press **F** once and watch the driver reach, open the door, tuck a leg and settle into the seat. Use the arrows to drive. Press **F** again at low speed to see the car brake before the driver steps out. The red buggy at 486 E, 182 N gives a clear view of steering. At a boat, stay close to the pier so the gangway has a safe landing.

Watch the crossing near 472 E, 186 N for pedestrians and vehicles sharing the road. Walk down to the piers, then follow the steps up toward the terraces. The map opens with **M**. If the browser closes during play, reopen the same local address and select **Resume**. The game skips incomplete transfers when saving.

## What changed

- Each of the six vehicle models has a fitted seat and control position. Closed cabs have hinged panels cut from the vehicle mesh. The boarding controller checks the approach, door clearance and landing. It reserves the exit while the driver moves and releases it on completion or cancellation.
- The driver bends at the hips, knees and ankles. Two-bone arm positioning follows the moving steering wheel, boat helm or trike grips. A curled hand replaces the open pose as each wrist reaches the rim. Held props are stowed for driving. The camera eases between walking and driving views.
- The 25 pedestrians choose destinations along a footpath network, slow at bends, negotiate occupied space, react to approaching traffic, look around and sometimes stop to talk. Seven locals have individual head and clothing variations. Four traffic vehicles have visible drivers and travel in lanes.
- New details include the ferry and fishing kiosks, café tables, festoon lights, terrace laundry, [coastal overlook](upgrade/lookout.jpg) and animated fountain jets. A road-height mismatch at Wind Mesa and a terrace wall intruding into the travel lane were corrected.
- Rendering prepares shaders before play and limits local lighting to the four nearest lights. Distant drivers use reduced meshes. The game retains the browser leave warning, recovery checkpoint and WebGL interruption notice.

## Verification

| Test | Evidence |
| --- | --- |
| [Asset, movement and pose checks](upgrade/checks.txt) | 84 models, world placement, route and bridge tests, all 18 walking and running rigs. The steering sweep covers 18 rigs × 6 vehicle models × 5 steering angles × 2 hands. All 1,080 palm markers finished within 1 mm of their grip. The boarding sweep checks 6,696 poses on level ground or deck, including both sides. |
| [District tests](upgrade/district.log) | All 16 vehicles completed entry and exit. Additional probes cover braking, repeat input, focus loss, exit reservation cleanup, the opposite door and camera handoff. |
| [Pedestrian trips](upgrade/trips.json) | All 25 finished at least one trip in 120 simulated seconds. Together they completed 116 trips. The closest sampled pair was 0.668 m apart. A pedestrian also evaded an approaching car in a separate test. |
| [Play mode](upgrade/gameplay.log) | Nine driving destinations, 56 wheel assemblies, obstacles, reversing, pier access, refusal in open water, rescue, checkpoint reload and recovery after forced WebGL loss. |
| [Viewer](upgrade/browser.log) | Eleven camera presets, 18 follow controls, pause, inspection, minimap travel, small-screen layout and a deliberately missing asset. [Render counters](upgrade/viewer/render.json) |
| [Preview](upgrade/preview.log) | The [capture script](../tools/district-preview.cjs) steps the simulation at 60 Hz, renders 132 frames from a review camera at 15 fps, encodes a silent WebM and checks decoding and duration in Chromium. |

## Recording checks

A separate local test sent the game canvas to an isolated OBS encoder. The test cycled driving, walking, character switching, the map and travel. It captured only the game surface at 960 × 540, sampling at up to 15 frames per second for a 24 fps output. A healthy encoder alone can repeat a stale image. The later tests also counted incoming canvas frames and tracked the longest gap between them.

- [Windowed Firefox](upgrade/firefox.log) stopped reporting gameplay after the 25-second sample. Its crash reporter logged a permission error. The parent process was still running at test shutdown. The encoder continued, so this run is inconclusive.
- [Headless Firefox](upgrade/firefox-headless.log) completed 88 seconds with 1,201 incoming frames and a longest gap of 1.596 seconds. The last gameplay sample reported an active game with no WebGL loss. This run preceded the final camera adjustment.
- [Headless Chromium](upgrade/recording.log) completed 142 seconds with 2,131 incoming frames. The longest gap was 1.148 seconds. This run preceded the final hand and foot refinements.
- [Final Chromium check](upgrade/chromium-headless.log) completed 88 seconds with 1,284 incoming frames and a longest gap of 1.760 seconds. OBS wrote 2,119 frames. The last gameplay sample showed the driver back on foot.

Headless runs do not reproduce window focus, macOS shortcuts or the user's desktop capture setup. The cause of the [original tab closures](GAMEPLAY.md) remains unconfirmed. A browser can suppress its leave warning. Recovery depends on local storage and the same browser profile.

## Scope

The character animation is procedural. The rigs end at the wrist and use a fixed curled grip. The contact tests measure palm targets and sampled shoe vertices. Clothing, carried props and bodywork may still overlap in some poses, particularly on slopes. Pedestrians use surveyed paths, some neighborhoods have local circuits and traffic follows authored roads. The kiosks and café are scenery. The checks sample gameplay and cannot cover every possible encounter.
