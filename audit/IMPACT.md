# Vehicle impacts, jumps and recovery

[Watch the recorded drive](impact/fleet/impacts.webm) · [Open the test log](impact/fleet.log) · [Verified playback of 1,723 frames in 68.92 s](impact/replay.log)

## Driving after a crash

The van, compact, three-wheeler, hauler and buggy can lift off the road, roll onto a side or roof, and land back on their tires. The driver keeps the same steering, throttle, reverse, braking and handbrake controls. In the air the wheels can slow down but they cannot steer or stop the vehicle. The camera keeps the horizon level.

- A hard landing can damage the suspension. A barrier hit can bend the bumper, crease bodywork and reduce acceleration. The percentage on the HUD is an overall game damage score.
- Wait until an overturned vehicle settles. **V** returns it upright on nearby clear ground and preserves the damage. If there is no room, **R** remains available for harbor rescue.
- Stop upright and press **K** to restore the bodywork and running gear. Exiting and reboarding preserve damage in the session. The existing checkpoint stores the last usable pose. Reloading the game starts with fresh vehicle meshes.

## What was driven

The recording uses Chromium, the normal animation loop, the shipped models and keyboard controls. The harness places each vehicle at the beginning of a run. It uses Pause Life to keep the course clear. The first run uses the existing hillside. Only the test page adds the later ramps and barrier. The independent [harbor drive](impact/live-verified.log) starts in Play with traffic active.

| Vehicle and route | Peak speed | Longest observed time off ground | Maximum clearance |
| --- | ---: | ---: | ---: |
| [Buggy, hillside east of 440 E, 705 N](impact/fleet/crest.jpg) | 76 km/h | 1.06 s | 1.29 m |
| [Buggy, full-width ramp](impact/fleet/flight.jpg) | 66 km/h | 0.80 s | 2.00 m |
| [Six-wheel hauler, same ramp](impact/fleet/hauler-air.jpg) | 34 km/h | 0.46 s | 1.09 m |
| [Three-wheeler, same ramp](impact/fleet/trike-air.jpg) | 43 km/h | 0.61 s | 1.74 m |

The times and clearances are maxima sampled during each run, including any rebounds. Clearance is the smallest gap between the simulated contact points and the surface below them. The buggy rejected an exit request in flight and kept its heading during a steering and braking input. Each vehicle landed upright and braked to a stop.

- The compact [hit a barrier](impact/fleet/impact.jpg) at about 71 km/h. Six mesh sections deformed. It reversed clear before the driver performed a stationary repair. Compare [the folded nose](impact/fleet/crushed.jpg) with [the repaired car](impact/fleet/repaired.jpg).
- The van [tipped](impact/fleet/rolling.jpg) and [settled on its side](impact/fleet/overturned.jpg). Throttle and exit inputs left it stationary. [Righting it](impact/fleet/righted.jpg) preserved damage. After repair the driver [pulled away and stopped](impact/fleet/drive-away.jpg).
- The compact [rotated past vertical](impact/fleet/roof-contact.jpg) on the narrow ramp. It went fully upside down and [landed back on its wheels](impact/fleet/after-roll.jpg).

## How it works

The road model samples the wheels at 120 Hz. Wheel unloading, a steep one-sided rise, a sideways tire strike or a surface falling away beyond suspension travel can release the body. The free-motion solver tracks the center of mass, three-dimensional velocity, angular momentum and orientation. Gravity, drag, wheel and body contacts, friction and rebound determine the trajectory. Low-speed recovery checks for dry ground, obstacles and other vehicles.

The damage model uses normal impact speed, hit location and the vehicle masses for aligned two-car collisions. Only the struck vehicle's affected mesh buffers are copied. Changes have bounded depth, and the door cuts are regenerated when a panel changes. Damage affects available drive force, rolling resistance and front grip.

This is a tuned rigid-body driving model with local mesh deformation. The collision hull approximates the body, and individual parts stay attached. There is no structural soft-body simulation or mechanical teardown. Ambient traffic still follows routes, parked cars have limited impact transfer, and the boat keeps its separate water model. Water and pedestrian boundaries retain assisted stops.

## Repeat the checks

Run `npm test` for [simulation and world checks](impact/core-verified.log). The [impact tests](impact.mjs) include front and rear support, full rotation, an inverted drop, a wall strike in flight, stopping on the roof, stationary repair, isolation between vehicles, and a curb crossing under cruise. The same jump and landing trajectory was compared at 20, 24, 60, 120 and 144 Hz. A controlled barrier run measured 0.278 m maximum inward displacement and zero displacement on the opposite end.

With Playwright Chromium installed, run `RECORD=1 CAPTURE_DIR=audit/recheck/impact npm run test:impact` for a new recording. Each run saves frame samples in JSON alongside the stills.

Other checks cover [normal road handling](impact/driving-verified.log), [vehicle entry, exits, traffic, checkpoints and graphics recovery](impact/gameplay.log), [districts](impact/districts-verified.log), [boat and service road travel](impact/journey-verified.log) and [viewer startup and fallback](impact/browser-verified.log).
