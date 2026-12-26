# Aurelia gameplay review

The source is the supplied 75.58-second Firefox recording from December 26. Times below refer to the original video. The earlier [world verification report](VERIFICATION.md) describes the build before the playable fleet and current cast.

## Why the game disappeared

At 01:08.14 the game is visible. At 01:08.19 the previous tab appears. Around 01:08.29 that tab closes too. At 01:08.34 Firefox shows New Tab. The desktop transition starts around 01:08.66. The pointer is away from the tab controls.

The local macOS log still lists the Firefox main process running with no visible window. Several content processes exited. I found no matching Firefox crash report. OBS continued recording through the transition. The sequence is consistent with repeated close-tab input, possibly Command held while moving with W. The recording does not establish the keypress, any mouse binding or a recording shortcut as the cause.

During play the game now requests a native leave confirmation. The browser decides whether to show it. The game also saves the selected character, pose and vehicle every three seconds and on focus loss, page hide and play exit. **Resume** loads the latest checkpoint for this local site. Velocity resets. If a saved spot is obstructed, the game tries nearby ground or Harbor Boulevard. Other vehicles, traffic progress and lighting are not saved. Force-quit, storage restrictions and OS-level shortcuts remain outside the game's control.

## Findings and fixes

| Recording | Problem | Change |
|---|---|---|
| 00:14–00:19 | The buggy crosses market objects and disappears under elevated water. | Static collision uses the original transforms, including objects outside the view. Movement checks the bumper at multiple heights and takes steps up to 32 cm. Water checks use the river, canal and pool surfaces. Decks above water remain usable. |
| 00:20–00:31 | Steering is abrupt on uneven ground and the body lags behind changes in road height. | Reduced steering sensitivity at speed, removed the position lag and blocked unsafe drops and climbs. Releasing boost slows the car progressively. |
| 00:34–00:35 | The buggy overlaps the yellow delivery trike. | The player checks nearby traffic, pedestrians, boats and parked vehicles. Route followers yield to the active player. The harbor cars start clear of the moving traffic lanes. |
| Around 00:40 and 01:07 | Walls and awnings cut across the avatar. The view can swing or become too steep. | The camera checks both shoulders, shortens or lifts the boom and restores the previous orbit. Play mode limits overhead angles and disables panning and automatic reversals. |
| Throughout play | A large editing panel obscures the scene. The hero can appear simplified or disappear after a switch. | The panel collapses during play. The playable copy comes from the original rig before NPC distance simplification. Changes to the resident no longer change the hero. |

Additional checks caught repeated key toggles, unsafe disembarkation, two distant moorings, input persisting after focus loss and an empty open buggy. The driver uses the selected skeleton. The new C07–C18 models stow large accessories in the buggy. The seat pose approximates hand contact across different body proportions. Other vehicle types retain their existing cabin presentation.

## Evidence

- [On foot](gameplay/on-foot.jpg), [buggy chase view](gameplay/buggy.jpg), [driver from the front](gameplay/driver-front.jpg), [driver from the side](gameplay/driver-side.jpg), [narrow viewport](gameplay/phone.jpg)
- [C01–C06](cast/1-front.png), [C07–C12](cast/7-front.png), [C13–C18](cast/13-front.png), [world render counters](cast/world/render.json)
- `npm test` checks 84 models, world placement, route clearances and 80 contact samples per resident. [Test output](gameplay/world-checks.txt)
- `npm run test:gameplay` loads the actual level and steps the controllers in Chromium. It checks all 18 hero rigs, seated joints, walk and jump, held keys, camera obstruction, all 12 vehicle exits and reboarding, vacant berths, open-water refusal, map input, checkpoint reload and the phone layout. A forced WebGL context loss cleared held keys and the restored renderer drew geometry again without a page exception.
- In the boosted market test the buggy stops at 504.93 m E on the canal approach and passes 514 m E on the bridge at 348 m N. The market stall test stops at 536.78 m E. A vehicle placed across the road stops the buggy at 192.98 m N and reverse returns it to 190.57 m N.
- `npm run test:browser -- audit/cast/world` checks the viewer, map, 11 presets, 18 follow controls, inspection, pause, small-screen layout and a deliberately missing model.
- A separate run in local Firefox 162.0.2 used a new temporary profile. Five cycles exercised walking, driving, switching heroes, opening the map and returning to the harbor. Cancelling the native warning kept the buggy active. A fresh visit restored the buggy through Resume.

The checks use sampled routes and collision probes. They cannot guarantee every possible angle of contact. The Firefox run did not reproduce the original OBS session or measure sustained recording performance.
