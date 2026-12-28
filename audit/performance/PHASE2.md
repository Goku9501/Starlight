# Aurelia · Phase 2 driving

**At 50 km/h the five road vehicles reached 90% of peak yaw 22–27% sooner.** In Chromium the worst camera heading error in a highway lane change dropped from 3.73° to 0.66°.

## Steering response

The comparison starts at commit `847c666`, which already introduced separate steering rates, higher cornering stiffness, quicker boat response and steering tests. The original [handling suite](../handling.mjs) measures settled response at 14 m/s (50.4 km/h). The [new test](../steering.mjs) measures a different quantity. From the first physics tick with the key pressed, it records the time to 90% of the peak yaw rate in a one-second turn. Lower times mean quicker response.

| Vehicle | 20 km/h, ms | 50 km/h, ms | 80 km/h, ms | Peak yaw at 50 km/h, rad/s |
| --- | ---: | ---: | ---: | ---: |
| Expedition van | 500 → 475 | 417 → 325 | 317 → 250 | 0.668 → 0.679 |
| Solar Compact EV | 550 → 525 | 308 → 233 | 342 → 258 | 0.649 → 0.663 |
| Cargo three-wheeler | 350 → 325 | 317 → 233 | 350 → 242 | 0.382 → 0.385 |
| Six-wheel hauler | 517 → 492 | 483 → 367 | — | 0.447 → 0.450 |
| Dune buggy | 642 → 608 | 317 → 242 | 325 → 250 | 0.647 → 0.662 |
| Working boat | 767 → 767 | 758 → 758 | — | 0.671 → 0.671 |

[Baseline measurements](phase2/steering-before.log) and [final measurements](phase2/steering-after.log) use the same 120 Hz simulation, measured hub locations and level asphalt or open water. Each vehicle starts at the listed speed, using cruise or full throttle above its normal governor. A 90-second full-power test put the hauler at 78.51 km/h, the boat at 64.72 and the three-wheeler at 80.80. The baseline three-wheeler reached its wheel-lift threshold at 20 km/h. That row describes the isolated tire solver, which continues to sample yaw while recording loss of support.

All tested vehicles began yawing within one 8.33 ms simulation tick. End-to-end keyboard, browser and display latency is separate. Low-speed results include much tighter turns. For example the buggy reaches 1.578 rad/s at 20 km/h, almost twice the hauler's 0.805 rad/s. The new test checks minimum turning authority as well as response time, left/right symmetry, slip and support.

## Handling decisions

- The [uniform trial](phase2/14-3.5-trial.log) used 14 damping and 3.5 rad/s steering rate with the new angle limits. It gave the EV and buggy 258 and 267 ms respectively at 50 km/h. Separate rates cut 25 ms from both and kept the hauler slower to turn. The boat retains the user's helm tuning.
- Initial wheel angle grows while yaw builds, then tapers as the car approaches its grip limit. The EV reached 2.47° of wheel angle at 80 km/h, up from 2.21°. Yaw inertia fell by roughly 6–12% depending on class. The existing tire stiffness of 16.5 remains. Testing 18 brought the trike near wheel lift under high-speed deceleration.
- A first attempt to protect the trike by restricting steering exceeded its 4.7 m turning-radius limit at 18 km/h. The final setup keeps the test and lowers the simulated center of gravity from 0.55 to 0.49 m. It also intervenes earlier when the rear tires slip. The [existing checks before](phase2/handling-before.log) and [after](phase2/handling-after.log) show its rounded radius changed from 4.6 to 4.7 m.
- When rear slip builds, steering assistance countersteers and eases drive force or brake pressure to recover lateral grip. This can lengthen a stop while sliding. Straight-line braking, handbrake lock and reverse retain their prior controls. On the browser road course the EV stopped from 50 km/h in 10.39 m on asphalt and 17.06 m on earth.
- The 2,520 additional simulated cases cover four-second holds and alternating steering with cruise, throttle, full power, coasting and service braking on asphalt, paving, gravel and earth. All stayed within the slip limits and retained support on level ground. Impacts, ramps and other deliberate rollover scenarios remain possible.

## Camera and gameplay

The camera carries 84% of each measured heading change into its orbit, eases out the rest and caps rapid swings during impacts. Distance and look-ahead ease separately. Returning from a manual orbit follows an arc around the vehicle. At 60 Hz the simulated EV's maximum heading error dropped from 4.18° to 0.71°. It remained below 1° from 20 to 144 Hz. A separate test covers mouse control, the hold after release and the return from directly in front.

The [browser test](../../tools/steering-check.cjs) uses keyboard input on the coastal highway after staging each approach near 50 km/h. It pauses traffic for a clear lane. The [before](phase2/before.log) and [after](phase2/after.log) runs recorded the camera and vehicle heading every frame.

| Maximum camera heading error | Van | EV | Three-wheeler | Hauler | Buggy |
| --- | ---: | ---: | ---: | ---: | ---: |
| Before | 3.40° | 3.73° | 1.99° | 2.17° | 3.71° |
| After | 0.59° | 0.66° | 0.36° | 0.39° | 0.65° |

A [short High-mode recheck](phase2/meter.log) covered one pass of eight meter windows per [original route](PHASE1.md) with live traffic and existing effects enabled. Town averaged 60.00 FPS and country 59.99 FPS, compared with 60.00 FPS each in Phase 1. Across 970 frames the worst interval was 19.0 ms. Both runs began and ended at 1839 × 1195. These headless Chromium measurements on the Apple M5 cover two short daytime drives. They cannot establish a global minimum or predict OBS recording performance.

## Verification

- [npm test](phase2/tests.log) covers the original tests and the additional steering checks. No original tests were changed.
- [Driving](phase2/drive-check.log) and [impact testing](phase2/impact-check.log) cover braking, reverse, coasting, contact, handbrake, jumps, landings, crashes, rollovers, repair and recovery.
- [Live keyboard play](phase2/live-game.log) and [gameplay regression](phase2/gameplay-check.log) cover vehicle entry, steering, exit, traffic, travel, checkpoint reload and WebGL recovery.

Run `npm test` from the project root. Use `npm run test:steering` for the focused simulation and Chromium lane changes. Set `CAPTURE_DIR` to choose a new capture directory.
