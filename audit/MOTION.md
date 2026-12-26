# Aurelia movement and street review

> This review describes the earlier build. The [vehicle and district update](UPGRADE.md) covers subsequent changes to boarding, hand placement, pedestrian routing and recording tests.

[In-engine motion preview](motion/movement.webm) · [Walking](gameplay/walk.jpg) · [Sprinting](gameplay/sprint.jpg) · [Jumping](gameplay/jump.jpg) · [Driving](gameplay/coast.jpg)

The source recording is the 3 minute 16 second gameplay clip from December 26 at 20:01:29. The recording shows the effects of input. The implementation and reproduction tests establish the causes below. The control reference was the responsiveness of a third-person open-world game. All character motion uses the project's own rigs.

## What the recording revealed

| Time | Observation | Change |
|---|---|---|
| 00:06–00:14 | The hero stands rigidly inside a bright ring and takes short, repeated steps toward the car. | Replaced the ring with a soft contact shadow. The pose now follows distance travelled, with independent leg motion, torso rotation, breathing, arm swing and foot probes. Direction changes ease through the character's current velocity. |
| 00:16–00:25 | The compact looks empty. The chase view leaves little room below the car. | The compact and buggy use the selected driver's skeleton. All five land vehicle models have rolling wheels and steering pivots. The camera looks ahead at speed and allows a manual orbit before following again. |
| 00:27–00:51 | The compact stalls against first one rail, then the other. | An angled bumper could miss the horizontal rail, catch a post and lose steering when the collision cancelled movement. The controller now checks the whole vehicle width and length against the bridge alignment before the first post. A glancing approach sheds speed and slides along the rail. A direct impact still stops the car. |
| 00:54–02:04 | Broad stretches of bare soil, repeated trees and plain concrete arches provide few landmarks. | Added [coastal shade and a coffee stop](motion/lookout.jpg), verge planting, rock clusters, bridge reflectors, distinct road surfaces and [aqueduct masonry](motion/arches.jpg). The coffee stop is scenery. |
| 02:05–02:13 | The player approaches the quarry buggy. The model was static, so the vehicle key could summon a different buggy. | Registered four parked vehicles with the fleet. The quarry buggy, two haul trucks and observatory van can be driven where they are found. |
| 02:23–02:37 | The buggy tips at the quarry junction. A truck blocks much of the road by the garage. | Matched elevations where the roads meet. Sampled wheel positions for pitch and roll and limited the effect of an unsupported wheel. Moved the truck to a [marked loading bay](motion/truck-bay.jpg). |
| 02:53–03:13 | The hero reaches the island pier and looks toward a boat across the water. | The original boat was beyond boarding range from the pier tip. Moved its berth, extended the deck, added a handrail and reduced the rectangular white foam patch. [Boarding prompt at the new berth](gameplay/island.jpg) |

The old sprint reused the walk clip at a higher playback speed. Jumping retained part of that same clip. The replacement uses a shorter ground-contact phase and a flight phase when running, knee tuck during a jump and a brief compression on landing. The playable character samples surface height under both feet. NPCs use authored routes and the same gait solver, slow at turns, take staggered breaks, glance at the player and settle when yielding.

The north-up play map shows 126 m on foot and 240 m when driving. The arrow indicates the current heading. Orange dots are drivable vehicles, white dots are pedestrians and dark teal dots are road traffic. M opens the full map. The desktop control strip sits above the action so it stays visible when the lower screen edge is cropped.

## Verification and limits

- [Geometry, routes and motion checks](motion/checks.txt) cover 84 models, 76 walking trips at 20 and 60 simulation updates per second, 12 opposing bridge approaches and one coastal entry starting before the rail. The last test originally stopped around 658 m east. The corrected car reached 702 m east.
- [Runtime pose checks](motion.mjs) exercise all 18 rigs at idle, walk and sprint speeds, then jump and land. The walking test measures the low points of skinned soles on a level surface. Grounding and flight checks are independent of the legacy embedded walk clips.
- [Chromium gameplay log](motion/gameplay.log) covers the 16 vehicles, nine buggy arrivals, 56 land wheel assemblies, checkpoint recovery, controls, collision and WebGL restoration. A 30-second simulation checks that all 25 pedestrians pause and restart and that all four road vehicles advance.
- [Viewer checks](motion/browser.log) exercise the map, all camera presets, 18 follow buttons, inspection, mobile layout and a deliberately unavailable character. [Render counters](motion/render.json) measure geometry and draw calls.
- The [preview script](../tools/motion-preview.cjs) steps the game at 60 updates per second, samples 15 frames per second, and encodes a silent 6.8-second WebM. It uses a side camera for legibility and cuts to the coastal driving test. It does not measure real-time performance.

Seven additional walkers reuse the existing cast with clothing variations. Pedestrians follow authored paths. There is no citywide destination planning. Vehicle entry and exit still switch poses directly and hand placement is approximate. The tests cover selected encounters and do not establish sustained frame rate in Firefox during OBS capture.
