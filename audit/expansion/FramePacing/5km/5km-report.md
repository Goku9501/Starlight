# Aurelia 5 km × 5 km Benchmark — Stage FramePacing

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 2.84 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

Each sample covers 180 frames after 15 warm-up frames. Moving samples must exceed 4 m. FPS is compared at the displayed precision. Frame budget violations use raw timings.

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 16.8 / 17.6 | 0 | 182 | 0.83M | 130 | 262.5 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 17.3 / 17.6 | 0 | 174 | 0.69M | 124 | 240.3 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 16.8 / 17.6 | 0 | 274 | 0.87M | 110 | 272.3 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 16.8 / 16.8 | 0 | 259 | 0.89M | 114 | 339.8 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 16.8 / 17.6 | 0 | 181 | 0.86M | 121 | 329.3 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.2 / 17.7 | 0 | 146 | 0.73M | 124 | 335 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 166 | 0.71M | 131 | 379.6 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 124 | 0.62M | 131 | 354.8 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 17.7 / 17.8 | 0 | 124 | 0.66M | 130 | 381.3 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 106 | 0.53M | 134 | 384.3 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 159 | 0.66M | 131 | 372.8 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 152 | 0.62M | 133 | 366.8 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 17.7 / 17.8 | 0 | 116 | 0.61M | 107 | 385 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 128 | 0.58M | 111 | 402.1 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 116 | 0.56M | 67 | 353.8 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 103 | 0.51M | 64 | 374.7 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 176 | 0.71M | 122 | 393.8 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 116 | 0.57M | 122 | 409.9 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 136 | 0.66M | 109 | 373 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 93 | 0.56M | 109 | 376.1 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 111 | 0.62M | 109 | 378.2 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 110 | 0.60M | 112 | 398.2 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 131 | 0.63M | 118 | 416.1 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 120 | 0.61M | 119 | 393 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 54 | 0.53M | 66 | 405.6 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 48 | 0.46M | 65 | 420.3 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster (V05, 27.7 m) | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 135 | 0.66M | 131 | 410.9 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat (V06, 19.4 m) | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 87 | 0.51M | 98 | 429.5 | PASS | `shots/R_play_coastal_boat.jpg` |
| R_play_night_downtown (V05, 27.8 m) | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 139 | 0.66M | 131 | 406.5 | PASS | `shots/R_play_night_downtown.jpg` |
| R_play_harbor_walk (C07, 5.2 m) | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 275 | 1.33M | 112 | 436 | PASS | `shots/R_play_harbor_walk.jpg` |
