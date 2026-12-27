# Driving and physics

[Driving test replay](handling/road/driving.webm) · [Keyboard drive in live traffic](handling/live/play.webm) · [Boat and salt works route](handling/journey/route.webm)

## What to try

From Harbor Boulevard, press **P**, then **F** in a clear space to summon the buggy. **W** accelerates, **Shift** requests full power, and **A / D** steer. Release W to coast. Press **Space** for a controlled stop. Holding **S** brakes first, pauses briefly at zero and then selects reverse. **X** locks the rear wheels on land. Release X and countersteer to recover from a slide.

**C** starts cruise at your current forward speed, up to the normal drive limit. At rest or below 3 m/s it targets 45 km/h. Tap C again to brake. Manual pedal inputs and significant impacts disengage cruise. The driver still has to steer. Boats use thrust, hull resistance and a rudder. Reduce speed ahead of the pier. **B** starts the existing mooring assist.

## Measured changes

The same straight, level test strip was used [before](handling/baseline.log) and [after](handling/driving.log). Times are from rest at normal throttle. Stopping distances exclude driver reaction time. Coasting starts at 50 km/h.

| Vehicle | 0–50 km/h before → after | Brake from 50 km/h before → after | Speed after 1 s coasting before → after |
| --- | --- | --- | --- |
| Expedition van | 1.08 → 5.38 s | 3.10 → 11.40 m | 23 → 47.4 km/h |
| Compact EV | 0.88 → 3.08 s | 2.64 → 10.36 m | 23 → 46.1 km/h |
| Cargo three-wheeler | 1.00 → 6.53 s | 3.10 → 12.59 m | 23 → 47.1 km/h |
| Six-wheel hauler | 1.33 → 10.45 s | 3.74 → 13.24 m | 23 → 47.5 km/h |
| Dune buggy | 0.73 → 2.92 s | 2.46 → 10.65 m | 23 → 47.1 km/h |

The separate **in-game** test placed a stopped vehicle at each starting point, then used keyboard input in Chromium with the normal render loop. Pause Life kept passing traffic clear for repeatable braking measurements. The EV stopped in **10.39 m on the highway** and **17.06 m on the unpaved service lane** from a displayed 50 km/h. The hauler slowed from 7.01 to 6.47 m/s while coasting. The buggy transferred momentum to the parked hauler, moving it 9.4 cm, disengaged cruise and reversed clear. The independent handbrake trial registered 1.17 m/s of sideways speed before recovery. Actual distances vary slightly with keyboard timing.

[Highway braking](handling/road/highway-brake.jpg) · [Dirt braking](handling/road/service-brake.jpg) · [Reverse](handling/road/service-reverse.jpg) · [Bumper contact](handling/road/contact.jpg) · [Handbrake turn](handling/road/slide.jpg)

## Model and limits

- The vehicle solver runs at 120 Hz within the game's frame-time limit. It measures axle geometry from the wheel rig. Each tire samples the ground. Front and rear grip budgets combine steering, acceleration and braking, with load transfer, rolling resistance, air drag and grade forces.
- The compact uses direct drive and stronger lift-off deceleration. Combustion vehicles have automatic shift points and brief torque reductions. The body springs and dampers respond to terrain, braking and lateral acceleration. Inside and outside wheels steer and roll by different amounts.
- An oriented footprint checks moving obstacles. Wall probes, bridge constraints and a final search for the contact point limit penetration. Glancing impacts can slide. Aligned impacts between drivable road vehicles exchange linear momentum, with parking resistance slowing the unoccupied vehicle.
- These are tuned values for fictional vehicles. The model keeps tires near the ground and retains hill hold, ledge protection and pedestrian restrictions. It does not simulate rollovers, crash deformation, airborne stunts, engine internals or full multi-body pileups. Ambient drivers retain their existing route controllers. The long-distance view, world layout and character models are unchanged in this pass.

## Verification

- [Physics and world checks](handling/core.log) covered matched steering and braking at 20, 24, 60, 120 and 144 Hz, hill starts, mixed driving inputs, suspension settling, brake-to-reverse delay, grip differences, coasting, water drag, 12 bridge runs and the coastal approach.
- [Driving tests](handling/driving.log) checked actual keyboard braking, reversing, cruise cancellation on impact, collision separation and skid recovery. [Live controls](handling/live.log) used active traffic. [Boat and service road](handling/journey.log) covered propulsion, braking, mooring, acceleration and a dry exit.
- [Gameplay](handling/gameplay.log) checked all 16 vehicles, a canal edge, the market stall, traffic, reverse clearance, transfers and checkpoint restoration. [District](handling/districts.log) checks included braking before getting out. [Viewer](handling/viewer.log) checked loading and fallback behavior.
- Old tests assumed near-instant acceleration. The bridge tests allow more travel time, retain the distance targets and reject stalls. The fleet launch check allows 1.6 seconds to clear one metre. The live test steers from the curb into the lane and unwinds the steering before braking.

Run `npm test` for the simulation checks. With Playwright Chromium installed, use `RECORD=1 CAPTURE_DIR=audit/recheck/road npm run test:driving` for another silent driving replay.
