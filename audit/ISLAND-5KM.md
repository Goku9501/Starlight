# Aurelia 5 km gameplay review

The [follow-up measurements](FRAME-PACING.md) cover the first-input stall, the solar sign, and full-distance Firefox recording.

This review covers the default 5 km game. The continuous road test measures one highway journey. Other checks use independent starting points so they can exercise all districts, vehicles, missions and characters.

## Results

- The [asset and fleet check](island-5km/coverage.json) recorded 84 successful model downloads. It observed all 60 scenery types in Three.js rendering callbacks, selected all 18 characters and checked all six vehicle models. The placement check counted 5,325 scenery instances. The test started beside each of 16 vehicles and used F to board and exit every one.
- The highway test finished with full health and continuous camera framing. The 59.97 FPS average met the target to rounding. Two frame intervals exceeded the 30 FPS budget.
- The second [Firefox and OBS test](island-5km/recording-final.txt) ran for 36 seconds with the game averaging 57 FPS. OBS reported 551 output frames. A separate decode returned 550 frames, all with visible contrast. The longest gap between supplied images was 431 ms. Firefox stayed open through the scripted stop. The recording test covers a short game-only session.
- These frames show the same night crossing from the two recording runs. The camera positions differ slightly.

| Before the bridge fix | After the bridge fix |
|---|---|
| ![Concrete strips crossing the driving lane](island-5km/bridge-before.jpg) | ![Unobstructed asphalt at night](island-5km/bridge-after.jpg) |

## What changed

| Phase | Work and evidence |
|---|---|
| 1. Startup and recovery | Closing the pause menu or switching to the map releases the pause state. The game also saves on page exit, releases driving inputs on modifier shortcuts and waits for a usable graphics context before rendering again. |
| 2. Camera | After the camera clears a wall, it aims back at the player. The camera follows transfers and resets after vehicle recovery. The browser test tracks the projected player center. |
| 3. Road contact | Pavement and ground queries share the intersection outline at 30 junctions. Nearest-segment sampling removes uphill steps. Bridge approaches limit the underlying terrain fill. |
| 4. Supplied models | The 5 km scene streams the manifest scenery in distance order. The [coverage record](island-5km/coverage.json) lists the downloads and scenery IDs observed by the renderer. |
| 5. Vehicles | Nearby and summoned vehicles use the boarding sequence from the current player position. The driver steps toward the sill and reaches for the door. The fleet updates wheel rotation and reports impacts. |
| 6. Traffic | Nearby traffic uses pooled compact, utility and truck models with wheels and steering. Distant traffic keeps its inexpensive silhouettes. |
| 7. Harbor | The market has produce stalls, traders, pennants and planters. Service paving, crossings, docks and a freight area separate activities. Steps, the trail and the small pier use the supplied mesh surfaces for contact. |
| 8. Architecture | Selected Old Town buildings reuse the cellars and footprints. The quay warehouses have side windows and shutters. District landmarks use plots checked for obstructions, road clearance and slope. |
| 9. Vegetation | Trees and roadside planting follow terrain and climate. A second band of meadow cover extends beyond the close grass. Nearby plants respond to movement and impacts. |
| 10. Character movement | Heel and toe samples adjust planted ankles. Elbows and wrists follow shoulder motion in the running cycle. [Walking results](island-5km/walking.json) cover all playable characters. |
| 11. Residents | Local traders and walkers share rigs with the main cast and keep separate jobs and routes. They anticipate nearby traffic and leave mission interactions to named residents. |
| 12. Lighting | The new scenery uses existing sun and haze settings. Quay lamps, market lighting, windows and model shadows share the day and night cycle. |
| 13. HUD | Navigation distinguishes a custom pin from a mission. Vehicle damage, repair and recovery prompts reflect the current state. The browser checks the vehicle HUD at three viewport sizes. |
| 14. Performance | Reuse instanced meshes and nearby vehicle models. Limit parallel fetches and construct one scenery batch per frame. Reduce distant foliage detail and update distant residents less frequently. |
| 15. Gameplay | [Road telemetry](island-5km/trip.json) records position-based distance and frame times. The [browser log](island-5km/gameplay.log) covers targeted scenarios including the 11 objective triggers. |

## Verification scope

The road test uses a single spawn on the Ochre Coastal Highway and dispatches W, A and D keyboard events from live position feedback. It samples the XZ distance and projected player position each animation frame. The car follows the centerline for repeatability. The camera check measures framing and cannot detect every possible obstruction. District coverage uses fast travel. The mission tests exercise objective triggers individually.

## What the checks caught

- The early test car stopped at 223 m. Adjacent uphill road segments were contributing a higher end cap than the one under the wheels. A second pass revealed 22.7 cm of terrain sticking through a bridge approach. The corrected route has zero measured protrusion at the sampled centerline points, with 32 samples between consecutive road nodes.
- The junction test checks 42,273 points. Maximum vertical disagreement between the junction pavement and contact is 1.21 cm. The test also loads four supplied walkway models and probes both levels of each.
- The first Firefox recording exposed horizontal concrete strips cutting through the road. These came from level underside slabs beneath sloped pavement. The new regression measures the grade of all 274 spans and checks that the slab stays about 10 cm below the pavement.
- The recording test used an isolated Firefox profile and the installed OBS engine. It captured only the game canvas at 640 × 360 and 15 fps with silent audio. It cannot establish why an earlier browser window closed or reproduce a specific desktop capture setup. The leave warning depends on browser support and user interaction. It cannot protect against a process crash.
- A separate [run including a departure screenshot](island-5km/trip-with-shot.json) averaged 59.97 FPS. One 100 ms interval occurred at 0 m. The road test now saves its default screenshot after timing. Use `DEPARTURE_SHOT=1` to repeat the screenshot condition.

## Gameplay images

[Harbor market](island-5km/02_harbor_walk_gameplay.jpg) · [Running](island-5km/08_run.jpg) · [Boarding](island-5km/10_board.jpg) · [Off-road](island-5km/03_golden_offroad_forest.jpg) · [Headlights](island-5km/04_night_headlights.jpg) · [Evening quay](island-5km/09_quay_night.jpg) · [Launch](island-5km/05_harbor_boat.jpg)

## Road test and first input

In Chromium at 1280 × 720, High with automatic resolution, the buggy covered 5,000.21 m in 183.77 seconds. Across 11,020 intervals the average was 59.97 FPS and the 95th percentile was 16.8 ms. It finished with full health, no airborne frames and no camera losses. Maximum deviation from the local road centerline was 0.162 m.

Two intervals exceeded 33.33 ms. The first lasted 100 ms at 0 m and the second lasted 33.4 ms at 146.93 m. The 100 ms delay persisted without the screenshot. The direct-spawn harness bypasses the usual menu click, so the first keydown also initializes browser audio. In a separate [first-input comparison](island-5km/input.jsonl), audio construction took 94.4 ms of a 96.8 ms first keydown. With New Game clicked before driving, the first driving key took 0.3 ms and the next frame took 16.6 ms. Device warm-up can also affect this comparison. A strict minimum of 30 FPS in all conditions remains unverified.

The highway run followed the bridge correction. The subsequent fleet checks uncovered a submerged lighthouse buggy. The parking and save corrections were verified separately. They move the buggy to the headland and check the launches for bow, stern and side clearance. An [automated regression](junction-contact.mjs) also restores the old submerged save and checks vehicle condition and fuel.

[Automated test output](island-5km/tests.log) · [First recording test](island-5km/recording.txt) · [Departure](island-5km/departure.jpg) · [Arrival](island-5km/arrival.jpg)
