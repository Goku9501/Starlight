# Aurelia gameplay and world review

The December 27 recording exposed three places where movement broke down. A moving tram passed through the character, a boat roof obscured the character during boarding, and a swimmer had no reliable way up the pier. The first priority was to make those routes usable end to end.

[Watch the harbor and lighthouse run](route/live/play.webm) · [Watch the tram, pier and salt works run](route/journey/route.webm) · [Controls](../README.md#play-and-recover)

## Compare the recorded problems with gameplay

Times refer to the user's `2026-12-27 02-08-19.mkv`. The new frames show the corresponding scenario in Chromium. Camera position and time of day can differ.

| Source frame | What to inspect in the new game |
| --- | --- |
| [02:48.8 · Player inside the tram floor](route/before/168800.jpg) | [Train braking before contact](route/journey/emergency.jpg), [platform arrival](route/journey/arrival.jpg) and [riders in transit](route/journey/transit.jpg) |
| [04:08 · Unmarked salt pans](route/before/248000.jpg) | [Service lane between pans](route/journey/service-road.jpg) with road edges, pumps, bollards and graded banks |
| [06:14.5 · Canopy clipping](route/before/374500.jpg) | [Boarding walkway](route/journey/gangway.jpg), [clearance at the helm](route/journey/helm.jpg) and [stepping ashore](route/journey/disembark.jpg) |
| [07:14.7 · Stranded beside a ladder](route/before/434650.jpg) | [Swim to the ladder](route/journey/swim.jpg), [climb](route/journey/ladder.jpg), [land on the lower deck](route/journey/lower-deck.jpg), then [reach the quay](route/journey/dry.jpg) |

## The 17 phases

| Phase | What changed | How it was checked |
| --- | --- | --- |
| 1. Collision and safety | The tram checks its stopping distance and the height of obstacles. Moving hulls and vehicle bodies block unsafe transfers. A temporary reservation protects the tram arrival space. | The return tram stopped with its center about 6.2 m from the character and restarted after the lane cleared. The harbor test rejected open-water exits. |
| 2. District identity | Built up the salt works, terraced quarry, olive walls, island turnaround and harbor approaches. Kept the service lanes and stairs readable. | [Salt works](route/journey/salt.jpg), [quarry](route/journey/quarry.jpg), [causeway](route/journey/causeway.jpg) and [valleys](route/viewer/valleys.jpg) |
| 3. Roads and paths | Added junction and curb details, drains, marked crossings and a signed walk from the plaza toward transit. Kept through traffic away from pedestrian areas. | 76 directed walking trials at 20 and 60 Hz and 12 vehicle crossing trials on three river routes. [Core checks](route/core.log) |
| 4. Teal Line | Two accessible terminals, stairs, a waiting area, opening center doors, two seated riders, a walk into the car and an automatic platform exit. Press B at the open doors. | [Stairs](route/journey/stair.jpg), [bench](route/journey/bench.jpg), [west to east and emergency return](route/journey.log) |
| 5. Character movement | Added directional steps with Q, backward movement, slope response, landing compression, rest poses, swimming and climbing. | 1,440 sampled gait poses across all 18 characters. [Sprint](route/live/sprint.jpg) and [crossing](route/journey/crossing.jpg) |
| 6. Clothing and equipment | Fade stowed equipment during transfers. Keep the body opaque. Carry seated and movement poses into garment deformation. | C11, C14 and C17 fabric checks, [C17 running](route/live/dress.jpg) and vehicle pose checks |
| 7. Getting in and out | Keep hand targets through door and steering transitions, lean under braking, clear the boat canopy and check the gangway for a neighboring hull. | 1,080 grip checks, 6,696 sampled boarding poses and entry and exit for each of 16 vehicles. [Driver](route/gameplay/driver-side.jpg) |
| 8. Driving | Surface-dependent grip, steering response, advance braking at cuts, suspension movement, impact feedback and a fixed-size wheel dust effect. | [Drive and brake](route/live/drive.jpg), [salt works road](route/journey/service-road.jpg), [dry exit](route/journey/service-stop.jpg), boosted approaches, traffic stops and reversing |
| 9. Camera | Tested alternate camera angles near walls and under roofs, eased the field of view with speed and kept the transfer camera outside the player. | Obstruction checks, the ride across town and the canopy sequence |
| 10. Pedestrians | Destination weights depend on time, role and crowding. Added platform access, quay staging, work poses and crossing decisions. | The 25 pedestrians completed 130 trips in 120 simulated seconds. Each finished at least two. [Trip data](route/districts/trips.json) and [interaction checks](route/districts.log) |
| 11. Traffic | Drivers vary speed, slow on approaches and predict a pedestrian's crossing before entering their lane. | Four moving road vehicles, a sidestep and a stop and restart test. [Gameplay log](route/play.log) |
| 12. Water and mooring | Added a curved wake, visitor slips, assisted alignment, continuous pier support and two-stage ladder exits. Use B below 7 km/h within 12 m. Use F for the gangway and E per ladder. | [Wake](route/journey/wash.jpg), [mooring](route/journey/mooring.jpg) and passenger transfers at all three occupied piers |
| 13. Lighting | Added lamps at platform access, pier entrances and both sides of the downtown crossing. | [Dusk crossing](route/journey/dusk.jpg) and [time-of-day views](route/viewer.log) |
| 14. Sound | Web Audio generates movement, engine, braking, horn, door, surf, tram and social cues. Four sliders control the mix. | Verified audio activation during gameplay. The WebM captures are silent. |
| 15. Navigation and HUD | Added contextual actions, a destination marker with distance, H to hide the HUD, and a recording panel. Shift-click the map to mark a location. | Tested HUD switching, map input, destination marking and [small screen layout](route/gameplay/phone.jpg). |
| 16. Performance and recording | Optional 921,600-pixel render budget, frame rate and render counters, bounded dust and wake effects. Kept checkpoint and focus-loss recovery active. | [Render counters](route/viewer/render.json), deliberate WebGL loss and recovery, and the Firefox checks below |
| 17. Regression testing | Added a repeatable route test and coverage for docking alongside a second boat. Preserved separate results for older audits. | Six test commands below. The two keyboard runs include visual evidence and state assertions. |

## What was exercised

Both silent replays played to the end in Chromium at 960 × 540. The harbor run lasts 50 seconds and the staged journey lasts 80.88 seconds.

The [live run](route/live.log) rendered 2,541 game frames with no WebGL loss. It uses Playwright keyboard and pointer input in the normal game loop. It walks, sprints, jumps, drives, changes character, walks to the passenger ferry, climbs the lighthouse steps, returns and takes the ferry back. The passenger ferry still transfers the player instantly.

The [journey run](route/journey.log) places the character at the start of separate scenarios. It uses game controls and elapsed time within each one. The [gameplay](route/play.log) and [district](route/districts.log) suites also use controlled simulation steps to reproduce difficult arrangements. Those include ships parked alongside one another, deliberately blocked doors, player recovery, pedestrian trips and browser graphics restoration.

The [core run](route/core.log) checked 84 GLBs and 1,703 static placements. The maximum sole-height error during the sampled gait cycle was 0.306 mm. Pose and hand-target checks measure those specific points. They cannot rule out every clothing intersection, camera obstruction or surface combination. The cast uses procedural poses and targeted garment deformation. The two seated tram riders are separate from the 25 pedestrians. Pedestrians follow a route network and do not independently board the tram. Social cues are synthesized sounds without spoken dialogue.

## Firefox and OBS

The [original incident evidence](LIVE.md#why-firefox-disappeared) is consistent with a repeated close-tab shortcut. The tab behind the game also disappeared while Firefox was still running. The system log shows repeating input and a modifier change, but it does not identify the keys. OBS kept recording. The exact cause remains unconfirmed.

In the [isolated 110-second test](route/firefox.log), a temporary Firefox profile averaged 41.9 game frames per second. The OBS engine wrote 2,649 output frames at 24 fps from 1,447 fresh game images. A deliberate reload showed the page-leave prompt. Cancelling kept the game active. The harness terminated its own test browser at the end.

A [second 110-second run](route/firefox-final.log) on the final build overlapped the Chromium tests. Firefox averaged 33.6 fps under that load, and OBS wrote 2,648 frames from 1,254 fresh images. Both runs ended normally, with no unexpected browser exit or reported WebGL loss. Neither reached a sustained 60 fps.

These tests sampled only the 960 × 540 game canvas. They excluded the desktop, microphone, normal browser profile and original OBS scene. The rate of encoded frames includes repeated samples. A game cannot reliably override browser shortcuts. On macOS, pin the tab and release W before pressing Command. Arrow keys and C for cruise also work. Resume uses the last local checkpoint on the same address and profile.

## Reproduce

With the dependencies and Playwright Chromium installed, run these from the project root. These commands write new captures under a separate directory.

```sh
npm test
SHOTS=1 CAPTURE_DIR=audit/recheck/districts npm run test:districts
CAPTURE_DIR=audit/recheck/gameplay npm run test:gameplay
npm run test:browser -- audit/recheck/viewer
RECORD=1 CAPTURE_DIR=audit/recheck/live npm run test:live
RECORD=1 CAPTURE_DIR=audit/recheck/journey npm run test:journey
```

The Firefox and OBS diagnostics used a separate local macOS harness outside the npm tests.
