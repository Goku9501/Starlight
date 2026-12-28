# Aurelia island lighting

One sky and light clock now covers the island. Select **Golden** for the warm low sun, **Dusk** for the transition, or set the slider to **20:30** to drive at night. Zooming out extends visibility. Elevation no longer cancels the sky or night lighting.

The shadow map follows the camera target in whole shadow pixels. Nearby trees and buildings that can cast into the view stay in the shadow pass. Grading runs in existing ground, grass and road shaders. Night uses the existing two player spotlights and four nearest local lights. Other traffic has front and rear markers. Lantern glass and selected windows glow without requiring a light for each home.

## Gameplay captures

Each pair uses the same camera setup, vehicle, start and clock time. Live pedestrian and traffic positions can differ.

| Route | Before | After |
| --- | --- | --- |
| Town at night | ![Town before](before/town-night.jpg) | ![Town after](after/town-night.jpg) |
| Coastal highway at sunset | ![Coast before](before/coast-gold.jpg) | ![Coast after](after/coast-gold.jpg) |
| Town at sunset | ![Sunset before](before/town-gold.jpg) | ![Sunset after](after/town-gold.jpg) |
| Coastal highway at night | ![Night coast before](before/coast-night.jpg) | ![Night coast after](after/coast-night.jpg) |
| Mountain pass at sunset | ![Pass before](before/ridge.jpg) | ![Pass after](after/ridge.jpg) |
| Pine road in the morning | ![Pines before](before/pines.jpg) | ![Pines after](after/pines.jpg) |

## Before and after

Chromium on Metal, High quality, 1280 × 720 CSS viewport at device scale 2, 1920 × 1080 drawing buffer. The browser test stages the buggy and starting speed, presses C for cruise control, then samples six consecutive meter windows per route. The game runs its normal simulation, traffic, chase camera and renderer. Setup and screenshots are outside the timed sections. Frames are measured from successive calls to the game's post-render meter. These are browser frame intervals, which can differ from physical display presentation times.

| Drive | FPS before → after | Worst ms before → after | Draws before → after | Triangles in millions before → after |
| --- | ---: | ---: | ---: | ---: |
| Town, sunset | 59.99 → 60.00 | 18.5 → 19.1 | 743 → 764 | 1.912 → 1.974 |
| Town, night | 60.01 → 59.98 | 18.6 → 18.4 | 743 → 772 | 1.930 → 1.978 |
| Coast, night | 60.01 → 60.01 | 20.8 → 20.4 | 225 → 230 | 0.789 → 0.789 |
| Mountain, sunset | 60.00 → 60.01 | 21.0 → 19.6 | 621 → 632 | 1.287 → 1.296 |
| Pines, morning | 60.00 → 59.99 | 19.3 → 18.3 | 577 → 579 | 1.600 → 1.606 |
| Coast, sunset | 60.00 → 60.00 | 20.1 → 18.7 | 229 → 229 | 0.776 → 0.775 |

The [baseline](before/runs.json) and [island run](after/runs.json) each averaged 60.00 FPS and 16.67 ms per frame. The 95th percentile changed from 18.4 to 17.7 ms. No intervals exceeded 33.33 ms in 2,184 baseline frames or 2,179 updated frames. The added shadow casters and night details cost about 11 draws and 20,224 triangles per frame on average. Timing differences this small can vary between runs.

On a fresh page the [town transition](twilight/runs.json) advanced the actual clock slider from [17:48](twilight/twilight.jpg) to [20:30](twilight/night-arrival.jpg) while driving. The first activation of lanterns, traffic lights and both player beams was included. The 362 measured frames averaged 59.99 FPS with a 19.7 ms maximum. The two original Harbor Hill approaches averaged 60 FPS with 18.4 ms and 19.3 ms maxima.

## Verification

- `npm test` checks lighting consistency and shadow alignment at every sector target for all three shadow sizes. The old pilot required darkness outside Harbor Hill. The revised checks require working night lamps there, verify all five land vehicle types, and keep the lights off by day, on foot and on the boat.
- `npm run test:browser` and `npm run test:quality` checked 11 destinations, 18 resident follow controls, all three quality presets, adaptive resolution and asset loading.
- `npm run test:live` used keyboard and pointer controls for movement, boarding, driving, braking, exiting, the ferry and lighthouse stairs. It rendered 2,733 frames without losing the graphics context.
- `npm run test:hill`, `npm run test:ground` and `npm run test:steering` checked the hill, wheel effects, ground contact and five vehicle lane changes.
- Run `npm run test:lighting` for the six drives and `TWILIGHT=1 CAPTURE_DIR=audit/lighting/dusk-check npm run test:lighting` for the first evening transition. Run one benchmark at a time. The performance checks require the mean to round to at least 60 FPS and every interval to fit the 30 FPS budget.

The measurements cover these gameplay samples on the test machine. They do not guarantee a minimum frame rate across every route, browser, hardware configuration or recording workload.
