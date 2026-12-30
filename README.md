# Aurelia | Mediterranean coastal world

The default game is a 5 km × 5 km island with 12 districts, 18 named characters, 13 land vehicles, three boats and 11 linked objectives. A separate 1 km viewer is still available.

## Run locally

Use Node.js 20 or newer and npm. From the project root, run

```sh
npm ci
npm start
```

Open [Aurelia](http://127.0.0.1:5173) and choose New Game or Continue. Use WASD to walk, Shift to run, Alt for careful steps, Q to strafe and Space to jump. Use the brackets to switch heroes. Talk to Matteo with E and follow the compass to the Harbor Expedition 4×4.

Press F at the door to board. Press F while moving to brake and exit once stopped. Use L to switch between low range for climbing and high range for road speed, 4 for four-wheel drive, K for differential lock, T for the winch, N for lights and R to recover and restore 100% HP. Recovery keeps the existing fuel level. Press G while driving to repair and refuel for 50 CR. M opens the map and Escape pauses.

The 5 km island uses [a locally bundled photographic sky](EnvironmentAssets/Sky/README.md) blended with the time of day. High and Ultra add coastal reflections, depth-aware skin diffusion, contact shading, moving volumetric fog with sunlight and headlight beams, bloom, grading and peripheral camera blur at speed. Reduced motion in the operating system disables that blur. Medium keeps the sky lighting. Low renders directly without the HDR environment. The full effects require WebGL 2 floating-point render targets.

For OBS, enable **Settings → Recording mode** or open [Aurelia in recording mode](http://127.0.0.1:5173/?record=1). It limits the game buffer to the pixel count of 720p and shadows to 1024 pixels. It raises the driving HUD and skips the planar and full-screen passes to reserve GPU time for capture. The checkbox is saved, and the URL overrides it for that launch. OBS controls the final video resolution and frame rate.

With automatic resolution on, recording mode reserves at least 10% on each axis for encoding headroom. The HUD stays at the browser’s resolution. Use the arrow keys or cruise when switching apps. Release W before pressing Command or Ctrl. The game saves every five seconds of play, on focus loss and before leaving. Choose **Continue Journey** to recover the latest checkpoint. A browser can reserve shortcuts or exit without delivering an event.

### 5 km verification

See the [frame times and Firefox recording checks](audit/FRAME-PACING.md). Run `STRICT=1 npm run test:road-trip` to fail on any interval over 1000/30 ms or an average below 59.5 FPS.

[Gameplay and asset verification](audit/ISLAND-5KM.md) covers the default game at `/`. Run these checks separately on a hardware-accelerated browser. Set `CAPTURE_DIR` to keep each run in a different directory.

- `npm test` runs the automated suite including 5 km terrain, collisions, handling, missions and traffic.
- `npm run test:5km` runs the default game in Chromium. It uses checkpoint placement between objectives and a staged collision and rollover. Set `CAPTURE_DIR` to keep an independent set of screenshots.
- `npm run test:coverage5km` visits all districts and observes the supplied 3D models in the renderer.
- `npm run test:road-trip` drives the buggy 5 km using keyboard events. It measures position on every animation frame and takes about three minutes.
- `npm run test:voyage` measures a continuous 5,000 m coastal out-and-back under keyboard input. Allow about five minutes.
- `STAGE=Local STRICT=1 npm run bench:5km` checks two overviews, 24 district views and four moving routes. Reports include mean, p95, longest frame and frames over the 30 FPS budget.

## Legacy 1 km viewer

The remaining controls and island notes apply to [the 1 km viewer](http://127.0.0.1:5173/?world=1km). Drag to orbit, scroll to zoom, use WASD to fly and Q/E to change altitude. Hold Shift to move faster. Click an asset to inspect it. Click either map to travel, or choose a resident to follow.

## Island lighting, Harbor Hill and vegetation

[Compare the playable views](audit/harbor-hill/compare.html) or read the [ground cover and driving results](audit/ground/REPORT.md). Drive west on Harbor Boulevard in the buggy and take the right fork near 362 m E, 189 m N. Choose **Golden** for low sunlight or move the clock to **20:30** for night driving anywhere on the island. Land vehicles switch their lamps on automatically. [Compare island lighting and drive times](audit/lighting/REPORT.md). Terrain-based vegetation, sand and moving ground cover apply across the island.

## Graphics and loading

Harbor Boulevard becomes playable while the remaining models stream in. Press **P** to walk or drive. The remaining districts, residents, traffic, fast travel in Play and saved-game resume become available when loading finishes. The local server encodes the original GLBs losslessly with Meshopt on first request and caches them until the source file changes. A static server can still serve the uncompressed originals.

Under **Graphics, sound & recording**, High is the default. Medium and Low shorten detail and draw distances and reduce effects including gulls, verge cover and wheel dust.

| Preset | Pixel ratio cap | Pixel budget | Sun shadow map |
| --- | ---: | ---: | ---: |
| High | 1.5 | 2.20 MP | 2048² |
| Medium | 1.2 | 1.45 MP | 1024² |
| Low | 0.9 | 0.78 MP | 512² |

Automatic resolution is enabled by default. It reduces the rendering scale after two seconds below 54 FPS or one below 30 FPS, down to 60% per axis. It restores detail gradually after six seconds at 58 FPS or better. Disable it to lock the preset's native budget. The browser remembers quality and automatic resolution when local storage is available.

Run `npm run test:quality` for loading, LOD and settings checks, or `npm run test:perf` for timed driving in Playwright Chromium. See the [performance report](audit/performance/PHASE1.md) for measurement conditions.

## Play and recover

Press **P** for Play. Drag to orbit. Use **WASD** or the **arrow keys** to move, **Shift** to sprint, **Space** to jump and **[ / ]** to switch heroes.

- Press **F** near a vehicle to walk to a clear door and board. In clear space away from vehicles, **F** summons the buggy. Press **F** once to brake and get out. If both sides are blocked, drive to a clear spot and try again. Boats require a nearby dry landing for the gangway.
- **W** accelerates and **A / D** steer. Hold **Shift** with the throttle for full power. Release the throttle to coast. **Space** brakes and holds the vehicle. **S** brakes before selecting reverse. The arrows work too. Use **X** for the rear handbrake on land. Ease off X and countersteer to recover a slide.
- Airborne cars carry their momentum until the tires or body make contact. Release the throttle before touching down. After a rollover, wait for the car to stop, then press **V** to set it upright on clear ground. This keeps the damage. Press **K** while stopped upright to repair the vehicle. Damage lasts for the session.
- **B** boards the Teal Line at the center doors of a stopped tram. Use the west (306 E, 586 N) or east (596 E, 586 N) platform. You step off automatically at the other end. Use **E** at a station bench to sit or stand.
- At the helm, approach within 12 m of a pier, slow below 7 km/h and press **B** to moor. Steer or brake to cancel. **F** puts out the gangway when a dry landing is available. When swimming, face a ladder and use **E** for each climb.
- Hold **Q** while moving to face forward and strafe or back up. **J** sounds the horn. **H** hides or restores the interface. Shift-click the map during play to mark a destination. Expand **Graphics, sound & recording** to choose quality, mix levels, show the performance meter or limit the render buffer to a 720p pixel budget.
- **C** toggles cruise on foot or at the wheel. Driving cruise holds the current forward speed up to the normal speed limit, or targets 45 km/h from rest. Tap **C** again to brake to a stop. An impact can disengage cruise. The map, a shortcut modifier or focus loss also releases cruise.
- **G** greets a nearby pedestrian in view. **T** at West Pier (448 E, 170 N) or Lighthouse Isle (174 E, 87 N) takes the passenger ferry. This transfers you immediately.
- Press **M** to pause for the map. Select a destination or press **Esc** to close it. **R** returns you on foot to Harbor Boulevard.
- The last hero, position, heading and active vehicle are saved locally during play. Reopen the same URL in the same browser profile and choose **Resume** at the top of the panel. A new play session can replace the checkpoint. The game needs browser storage to retain it across visits.
- Press **P** or **Esc** to return to the viewer before closing the tab. When recording on macOS, pin the game tab, keep Firefox visible and use the arrow keys or cruise. Release W before pressing Command. [Firefox assigns ⌘W to Close Tab](https://support.mozilla.org/en-US/kb/keyboard-shortcuts-perform-firefox-tasks-quickly).

See the [steering and chase camera comparison](audit/performance/PHASE2.md), [rollover and crash tests](audit/IMPACT.md), [recorded physics course](audit/impact/fleet/impacts.webm), [driving measurements](audit/HANDLING.md) and [driving test replay](audit/handling/road/driving.webm).

Read the [17-phase review and recording notes](audit/ROUTE.md) or watch the latest [harbor and lighthouse](audit/route/live/play.webm) and [tram, water and district](audit/route/journey/route.webm) gameplay tests.

Earlier tests include the [keyboard playthrough](audit/live/play.webm) and the [gameplay, world and recording checks](audit/LIVE.md).

Watch the [boarding and steering preview](audit/upgrade/boarding.webm) or read the [vehicle, pedestrian and district review](audit/UPGRADE.md). Earlier work includes the [movement preview](audit/motion/movement.webm), [movement and driving review](audit/MOTION.md), [street design audit](audit/STREETS.md) and [original recording review](audit/GAMEPLAY.md).

## Verify a change

```sh
npm test
npx playwright install chromium --only-shell
npm run test:browser
npm run test:gameplay
npm run test:districts
npm run test:live
npm run test:journey
npm run test:driving
npm run test:steering
npm run test:hill
npm run test:lighting
npm run test:render5km
npm run test:ground
npm run test:impact
```

The first command checks script syntax, geometry, placement, navigation, bridge approaches, walk clips, grip and garment motion. The browser installation is needed once per Playwright version. The browser test starts its own server on 127.0.0.1 port 19736 and writes views and render counters to `audit/verified/`. Supply a different directory with `npm run test:browser -- /path/to/captures` to preserve the reference captures. See the [verification report](audit/VERIFICATION.md) and [original audit](audit/README.md).

The live test uses Playwright keyboard and pointer input with the normal render loop on port 19748. Set `RECORD=1` to save the silent gameplay recording to `audit/live/play.webm`. Allow about one minute on a machine with hardware graphics acceleration.

The journey test runs on port 19753. It stages each starting point, then uses gameplay controls at normal speed to test the tram, emergency braking, boarding, mooring, ladders and service road. Use `RECORD=1` to save a silent WebM. Set `CAPTURE_DIR` to preserve the existing journey evidence.

The steering test measures response at 20, 50 and 80 km/h where reachable. It also drives the five land vehicles through lane changes in Chromium on port 19768. Use `CAPTURE_DIR` to save individual frame traces and screenshots elsewhere.

The hill, lighting and ground tests share Chromium port 19774. Run them separately. The lighting test measures six drives with the live meter. Use `TWILIGHT=1 CAPTURE_DIR=audit/lighting/dusk-check npm run test:lighting` to measure the first evening transition in town. Use `LIGHT_IMPACT=1 CAPTURE_DIR=audit/lighting/crash-check npm run test:lighting` to time the first collision on a fresh page. Set `CAPTURE_DIR` to choose where to save the captures. `ENTRY=1 npm run test:hill` checks the first night approach. `TRAIL=1 CRUISE=1 npm run test:hill` steers a buggy over the switchbacks with cruise control.

The impact test uses port 19776. It drives over an existing hillside, then adds temporary ramps and a barrier for repeatable measurements. Set `RECORD=1` to capture a silent replay and `CAPTURE_DIR` to select the output directory.

The district suite checks all 16 vehicles, interrupted transfers, alternate doors, braking and two simulated minutes of pedestrian behavior. Use `SHOTS=1 npm run test:districts` to refresh the district images in `audit/live/` or set `CAPTURE_DIR` to change that directory. To regenerate the silent preview, run `node tools/district-preview.cjs` with FFmpeg on PATH or set `FFMPEG` to an executable with MJPEG input and libvpx encoding.

## Project layout

- [Asset manifest](ASSET_MANIFEST.json) lists 84 active GLBs with dimensions, mesh counts, materials, connectors and animation data.
- `Characters/` contains C01–C18. All 18 have skinned meshes and a walk clip. C07–C18 share reference anatomy with C01–C06 and have individual costumes and gear. Rebuild the twelve variants with `node tools/cast/build.mjs`, regenerate sole offsets, then render the lineup with `node tools/cast/review.cjs`.
- `EnvironmentAssets/3DAssets/` contains 66 environment and vehicle models. The original pack skipped F07 and K09. The staging sheet in `EnvironmentAssets/Source/` stays outside the scene.
- `src/routes.js` defines road elevations, the river and path sampling. `src/earthworks.js` grades the terrain. `src/worldDesigner.js` places assets and defines travel destinations. `src/architecture.js` builds roads, public spaces and structures. `src/streetscape.js` adds planting, shade and signs.
- `src/fabric.js` moves the skirt, aprons and embroidery on C11, C14 and C17. The garment ranges come from `tools/cast/wardrobe.mjs`.
- `src/locomotion.js` solves stride, stance, jump and idle poses on the existing rigs. `src/wheels.js` separates wheel and steering parts from the original vehicle meshes. `src/verges.js` adds ground cover.
- `src/dynamics.js` handles road and water forces. `src/rigid.js` handles wheel lift, flight, body contact and landing. `src/damage.js` deforms the struck vehicle and tracks mechanical damage.
- `src/boarding.js` coordinates the approach, braking, door, gangway and camera. `src/cabin.js`, `src/driver.js` and `src/grasp.js` fit each driver and pose both arms and hands.
- `src/citizens.js` plans foot trips and handles local interactions. `src/footpaths.js` computes local detours. `src/littoral.js` builds the landings, market counters, canopies and seabirds. `src/locals.js` varies the seven additional walkers. `src/quayside.js` adds waterfront furnishings, lighting, signs and the plaza fountain.
- `src/player.js` and `src/vehicles.js` handle play. `src/collision.js` indexes level geometry separately from render visibility. `src/checkpoint.js` handles local recovery. The gameplay suite runs on port 19737 and saves images to `audit/gameplay/`.
- `src/main.js` runs the viewer. `src/lod.js` selects detail levels and visible instances. `src/cartography.js` draws the 1 km map. The supplied concept illustrations, including the 5 km sector image, remain visual references.
- `node tools/support.mjs` regenerates the walk contact curves after animation edits. `tools/finish-assets.mjs` is a one-time conversion from a separate original pack. It overwrites the output GLBs and manifest. The included assets are already converted.
