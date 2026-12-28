# Aurelia · Island ground cover and west harbor hill

Open the [14 matched views](../harbor-hill/compare.html). The first eight compare the harbor-only planting to the island rollout. The remaining six compare the original unmodified hill with the current game. These are direct browser captures. Traffic, wind, wheel spray and the precise orientation of a vehicle on graded ground can vary.

## What to try

From the harbor, drive west along Harbor Boulevard toward the red bridge. At **362 m E, 189 m N**, turn right onto the 129 m dirt track. It curves past the pines and crosses a shallow puddle near **346 m E, 221 m N** before joining asphalt at **321 m E, 230 m N**. Try Golden at 17:48, then the far end of the time slider at 20:30. Press H to hide the interface.

The meadow now continues across the road beyond the bend. Grass is generated from terrain samples throughout the playable kilometre. The game streams nearby blades in reusable 25 m patches and thins them with distance. Distant ground retains biome colour. The solar basin and dry ground use rippled sand with sparse plants. Roads, water, salt pans, developed areas and exposed cliffs have separate exclusions. Sand is a visual material and uses the existing earth tire model.

Grass bends under the player and individual tires. Wind moves plants, and the compressed area recovers over roughly 2.5 seconds. Trees have fixed trunk colliders and flexible crowns with damped motion near impacts. Loose stones bounce, rotate and settle against the height field. The game simulates up to 48 moving stones at a time. Large boulders remain solid. The simulation does not model tree felling, rock piles or permanent terrain edits.

Warm evening light, distant ridge silhouettes, local grading, blue night light, the player's headlamps, extra visible suspension travel, and the puddle crossing remain specific to the harbor hill. The distant ridge layers are part of the sky. The existing map, fleet, buildings, characters and game UI remain in place.

## Measured drives

Local Chromium with Metal, High quality, 1280 × 720 viewport and 1920 × 1080 drawing buffer. Dynamic resolution was enabled. Each road pass used six one-second meter intervals with the Coastal Dune Buggy, live traffic and the normal render loop. The start pose and approach speed were staged. The script recorded the game's FPS readings along with frame intervals, draw counts and triangles. All 2,713 sampled frames across the five final drives took less than 33.3 ms. The slowest took 20.0 ms. These samples cannot establish a minimum for every machine, scene, browser or OBS recording.

| Route | FPS before → after | Worst frame before → after | Mean draws | Mean triangles |
| --- | ---: | ---: | ---: | ---: |
| Pine road | 60.00 → 59.99 | 18.4 → 19.0 ms | 603 → 640 | 1.50M → 1.63M |
| Harbor at 17:48 | 60.00 → 60.00 | 18.3 → 18.5 ms | 187 → 226 | 0.72M → 0.99M |
| Harbor at 20:30 | 60.00 → 59.99 | 18.9 → 18.6 ms | 162 → 205 | 0.70M → 0.97M |

An early pine-road run had one 71.1 ms frame. I reduced tile uploads and thinned the patches more gradually. The spike did not recur in the subsequent samples. The initial night approach had a 38.3 ms frame when the number of lights changed. Retaining both lights with zero intensity outside the hill removed the shader switch. Two follow-up approaches peaked at 18.2 ms each. After the final shoulder trim the approach peaked at 18.8 ms.

- [Pine road before](before/pines.json) and [after](after/pines.json)
- [Harbor before](../harbor-hill/before/driving.json) and [after](after/driving.json)
- [First night approach](after/entry.json) and [repeat](repeat/entry.json)
- [Dirt drive](after/trail.json), [wheel spray](after/contacts.json), [stone and grass contacts](after/interaction.json) and [visible patch counts](after/views.json)

## Interaction checks

In the [original turn](../harbor-hill/before/turn.json) and [hill suspension test](../harbor-hill/after/turn.json), one 300 ms steering input at about 30 km/h produced 2.68° → 4.15° of peak body lean relative to the road and 7.31 → 11.33 cm of front wheel height difference. Yaw began on the first rendered frame in both tests and peaked at 0.933 rad/s. Input timing within a frame varies. The visual gain does not alter the steering solver.

The first dirt bend originally unloaded a wheel and cancelled cruise control. A shallow cut into the side slope fixed that issue. In the final 21-second drive the buggy reached the asphalt exit with cruise engaged, zero damage, continuous wheel support and a peak of 144 active splash droplets. The full trail averaged 60.00 FPS with a worst frame of 20.0 ms.

The contact drive hit two loose stones and displaced the tracked one by 0.60 m. After braking, the number of compressed texture cells dropped from 220 to 58 as the tracks recovered. The stopped wheels continued to press down the grass.

The terrain audit checked all 160,801 elevation samples. It found eligible meadow ground in 91 of the 100 map squares measuring 100 m per side and 3,873 strongly sandy samples. These counts describe distribution across the grid. They do not measure the percentage of land covered. Additional checks cover road and building clearances, pressure decay, wheel contact above a bridge, airborne vehicles, static trunk collision, canopy recoil, stone settling and consistent plant placement after travelling back to an area.


## Verification

The project suite, quality settings, browser regression checks, steering, ground cover and hill drives passed. All five land vehicles passed the browser lane changes. The 14 comparison pairs were also checked at 1440 px and 390 px widths. To repeat the driving checks, use the commands under [Verify a change](../../README.md#verify-a-change).
