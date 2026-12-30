# Aurelia 5 km × 5 km Benchmark — Stage Atmosphere

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 2.81 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

Each sample covers 180 frames after 15 warm-up frames. Moving samples must exceed 4 m. FPS is compared at the displayed precision. Frame budget violations use raw timings.

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 203 | 1.21M | 130 | 221.2 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 192 | 0.93M | 124 | 257.3 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 310 | 1.10M | 110 | 306 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 437 | 1.38M | 114 | 335.9 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 213 | 1.10M | 121 | 380.4 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 175 | 0.91M | 124 | 391.8 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 196 | 0.95M | 131 | 366.7 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 154 | 0.82M | 131 | 380.7 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 153 | 0.91M | 130 | 392.8 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 133 | 0.75M | 134 | 392.2 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 184 | 0.86M | 131 | 419.4 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 178 | 0.81M | 133 | 408.3 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 141 | 0.81M | 107 | 394 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 153 | 0.77M | 111 | 384.7 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 162 | 0.72M | 67 | 407.8 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 130 | 0.63M | 64 | 425.2 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 227 | 0.86M | 122 | 384.4 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 167 | 0.75M | 122 | 400.3 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 162 | 0.84M | 109 | 408.6 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 119 | 0.76M | 109 | 414.8 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 164 | 0.88M | 109 | 397.7 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 145 | 0.81M | 112 | 418.3 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 182 | 0.87M | 118 | 438.1 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 147 | 0.87M | 119 | 414.3 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 82 | 0.74M | 66 | 426.6 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 74 | 0.62M | 65 | 441.2 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster (V05, 30.9 m) | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 230 | 0.97M | 131 | 430.6 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat (V06, 19.5 m) | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 167 | 0.87M | 98 | 450 | PASS | `shots/R_play_coastal_boat.jpg` |
| R_play_night_downtown (V05, 30.9 m) | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 243 | 0.99M | 131 | 420.1 | PASS | `shots/R_play_night_downtown.jpg` |
| R_play_harbor_walk (C07, 5.2 m) | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 432 | 2.15M | 112 | 454.7 | PASS | `shots/R_play_harbor_walk.jpg` |
