# Aurelia 5 km × 5 km Benchmark — Stage Buggy

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 2.76 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

Each sample covers 180 frames after 15 warm-up frames. Moving samples must exceed 4 m. FPS is compared at the displayed precision. Frame budget violations use raw timings.

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 202 | 1.21M | 130 | 232.6 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 191 | 0.93M | 124 | 247.7 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 309 | 1.10M | 110 | 283.8 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 436 | 1.38M | 114 | 328.4 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 212 | 1.10M | 121 | 332.5 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 174 | 0.91M | 124 | 341.8 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 195 | 0.95M | 131 | 349.9 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 153 | 0.82M | 131 | 363.5 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 152 | 0.91M | 130 | 379 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 132 | 0.75M | 134 | 374.3 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 183 | 0.86M | 131 | 378.5 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 177 | 0.81M | 133 | 371.3 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 140 | 0.81M | 107 | 354.7 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 152 | 0.77M | 111 | 377.6 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 161 | 0.72M | 67 | 396.5 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 129 | 0.63M | 64 | 356.7 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 226 | 0.86M | 122 | 366.8 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 166 | 0.75M | 122 | 381.8 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 161 | 0.84M | 109 | 390.1 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 118 | 0.76M | 109 | 419.7 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 163 | 0.88M | 109 | 380.7 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 144 | 0.81M | 112 | 402.8 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 181 | 0.87M | 118 | 420.9 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 146 | 0.87M | 119 | 416.8 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 81 | 0.74M | 66 | 388.5 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.2 / 17.7 | 0 | 73 | 0.62M | 65 | 402.5 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster (V05, 30.8 m) | 60.0 | 16.7 / 16.8 / 16.8 | 0 | 229 | 0.97M | 131 | 434.1 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat (V06, 19.4 m) | 60.0 | 16.7 / 16.7 / 17.7 | 0 | 166 | 0.87M | 98 | 417.9 | PASS | `shots/R_play_coastal_boat.jpg` |
| R_play_night_downtown (V05, 30.8 m) | 60.0 | 16.7 / 16.8 / 16.8 | 0 | 242 | 0.99M | 131 | 435 | PASS | `shots/R_play_night_downtown.jpg` |
| R_play_harbor_walk (C07, 5.2 m) | 60.0 | 16.7 / 16.8 / 16.9 | 0 | 430 | 2.16M | 112 | 406.7 | PASS | `shots/R_play_harbor_walk.jpg` |
