# Aurelia 5 km × 5 km Benchmark — Stage Verified5

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 3.63 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

Each sample covers 180 frames after 15 warm-up frames. Moving samples must exceed 4 m. FPS is compared at the displayed precision. Frame budget violations use raw timings.

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 181 | 0.83M | 130 | 167.6 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 175 | 0.82M | 124 | 112.1 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 221 | 1.35M | 110 | 120.8 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 188 | 1.33M | 114 | 105.6 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 169 | 1.22M | 121 | 152.7 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 120 | 1.06M | 124 | 166.5 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 148 | 1.25M | 131 | 214.1 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 103 | 1.13M | 131 | 215.4 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 108 | 0.89M | 130 | 183.9 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 93 | 0.63M | 134 | 206.5 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 149 | 0.84M | 131 | 200.3 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 134 | 0.78M | 133 | 198.1 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 115 | 0.74M | 107 | 190.7 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 127 | 0.70M | 111 | 211.8 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 110 | 0.68M | 67 | 215.3 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 93 | 0.62M | 64 | 226.5 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 160 | 0.80M | 122 | 206.7 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 108 | 0.67M | 122 | 205.6 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 133 | 0.77M | 109 | 219.2 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 89 | 0.68M | 109 | 193.6 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 104 | 0.95M | 109 | 234.8 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.0 / 17.6 | 0 | 102 | 0.78M | 112 | 237.7 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 122 | 0.83M | 118 | 255.9 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 110 | 0.69M | 119 | 244.4 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 43 | 0.62M | 66 | 257.2 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 35 | 0.56M | 65 | 219.7 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster (V05, 27.8 m) | 60.0 | 16.7 / 16.8 / 17.6 | 0 | 128 | 0.85M | 131 | 260.2 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat (V06, 19.5 m) | 60.0 | 16.7 / 16.9 / 17.6 | 0 | 90 | 0.64M | 98 | 271.1 | PASS | `shots/R_play_coastal_boat.jpg` |
| R_play_night_downtown (V05, 27.8 m) | 60.0 | 16.7 / 16.8 / 17.7 | 0 | 131 | 0.85M | 131 | 261.9 | PASS | `shots/R_play_night_downtown.jpg` |
| R_play_harbor_walk (C07, 5.2 m) | 60.0 | 16.7 / 16.8 / 17.7 | 0 | 138 | 1.08M | 112 | 233.8 | PASS | `shots/R_play_harbor_walk.jpg` |
