# Aurelia 5 km gameplay review

The test page was the default game at `/`. Playwright ran Chromium on the Apple M5 through ANGLE Metal with a 1280 × 720 CSS viewport, device scale 2 and the game's own resolution limits.

## Ten areas covered

| Area | Change | Verification |
| --- | --- | --- |
| 1. Stability | Release controls and cruise on focus loss and pause. Stop rendering across graphics context loss and reinitialize shadow resources. | Held W through blur. Simulated WebGL context loss, restored the display and [resumed driving](13_restored.jpg). |
| 2. Collision | Use oriented hulls, water clearance probes and safe placement. Match all five piers, their arms and the pavilion. | Rotated wall and tree contacts, land and sea spawn rejection, [boarding and returning to the pier](14_pier.jpg). |
| 3. Vehicle dynamics | Share the rigid body and deformation systems with the 5 km land fleet. Apply fuel and condition to performance. | The 72 km/h lane change reached 2.64 m after an intermediate result of 2.31 m. The threshold remains 2.60 m. Tested [panel deformation](11_impact.jpg), [inversion](12_roll.jpg), landing and recovery. |
| 4. Walking and transfers | Match stance to displacement and heading, shorten careful steps and adjust foot clearance and balance. Buffer one jump per press. Brake for exit and reverse the door sequence. | [Walk](02_harbor_walk_gameplay.jpg), [run](08_run.jpg), strafe, held jump, switching heroes and [boarding](10_board.jpg). Replaced the old instant moving-exit assertion with braking, full stop and on-foot checks. |
| 5. Population | Traffic brakes for vehicles and pedestrians. Distant residents patrol at reduced frequency. Interaction checks visibility and height. | Traffic braking and long-frame continuity assertions, plus live conversations with Matteo, Nonna Rosa and Nadia. |
| 6. Progression | Enforce ordered contracts, correct vehicle and equipment requirements, live compass targets, district discovery radii and repair charges. | All 11 objective triggers checked in sequence. The browser moved between locations using checkpoints and used E for conversations. |
| 7. Persistence | Save fleet identity, positions, fuel, condition, recent impacts and drivetrain settings. Normalize earlier discovery IDs. | Reloaded the damaged Harbor Expedition 4×4. Verified its ID, low range, fuel, condition and damaged panel count before repair. |
| 8. World design | Add a quay market, planters, paving, road materials, biome-specific streamed ground cover, tree variation and curved sails. | [Quay before](before-market.jpg) and [after](02_harbor_walk_gameplay.jpg). [Hillside before](before-meadow.jpg) and [after](03_golden_offroad_forest.jpg). |
| 9. Lighting | Apply shadow presets to the active sun, extend visibility, tune headlights and use warm lanterns, window lights and traffic lamps. | Verified 4096, 512 and 2048 shadow maps, [night driving](04_night_headlights.jpg), manual lights and automatic reset. |
| 10. Frame pacing | Build terrain detail incrementally, retain the previous surface during changes, reuse buffers and check that benchmark actors travel. | [30-case benchmark](../expansion/Verified5/5km/5km-report.md), [initial timings](before-streaming.json) and [continuous voyage](voyage.json). |

## Character and gameplay checks

The [gameplay run](gameplay.log) passed without browser errors. [All 18 heroes](walking.json) covered 0.74–0.81 m apiece in 30 frames with forward input, ending grounded with the walking animation active. The separate [automated tests](test-highlights.log) included 80 poses per hero, 1,080 grip contacts and 2,520 handling cases. The largest measured sole height error in the pose checks was 0.306 mm. Those measurements cover the tested poses, with no claim of universal clearance on every terrain angle.

## Performance evidence

| Run | Distance | Mean FPS | p95 ms | Longest ms | Frames over 33.33 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Downtown before incremental terrain | 28.1 m | 59.3 | 16.8 | 50.1 | 1 |
| Downtown after | 27.8 m | 60.0 | 16.8 | 17.6 | 0 |
| Downtown night | 27.8 m | 60.0 | 16.8 | 17.7 | 0 |
| Harbor walk | 5.2 m | 60.0 | 16.8 | 17.7 | 0 |
| Coastal launch | 19.5 m | 60.0 | 16.9 | 17.6 | 0 |
| Continuous coastal out-and-back | 5,000.01 m | 60.0 | 17.1 | 17.8 | 0 |

The benchmark includes two overview cameras, two views per district and four moving routes. Each samples 180 frames after 15 warm-up frames. FPS is rounded to one decimal. The continuous run recorded 17,002 intervals over 283.38 seconds after the initial spawn. It used keyboard input and measured horizontal displacement every frame.

## Limits

The 5,000 m run was by boat. Driving, walking and objectives had separate checks. The crash used a temporary wall, and the rollover used a controlled launch impulse in the browser. The voyage preceded the final pier and art changes. The benchmark preceded the last sail, lighthouse and new-game visual fixes. Neither measured startup or checkpoint loading. These samples give no guarantee for other hardware, Firefox or OBS recording. Save replay retains the last 24 impacts per vehicle.
