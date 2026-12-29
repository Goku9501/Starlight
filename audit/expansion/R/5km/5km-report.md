# Aurelia 5 km × 5 km Benchmark — Stage R

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 3.60 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 16.8 / 17.3 | 0 | 181 | 0.80M | 130 | 146.5 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 17.3 / 17.7 | 0 | 175 | 0.80M | 124 | 104.9 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 16.7 / 17.5 | 0 | 221 | 1.32M | 110 | 140.3 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 16.8 / 17.3 | 0 | 188 | 1.30M | 114 | 145 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 17.2 / 17.6 | 0 | 169 | 1.19M | 121 | 154.8 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.4 / 17.5 | 0 | 120 | 1.03M | 124 | 152.9 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.3 / 17.4 | 0 | 148 | 1.22M | 131 | 184.3 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 16.8 / 17.2 | 0 | 103 | 1.10M | 131 | 175 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 16.9 / 17.1 | 0 | 108 | 0.87M | 130 | 184 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.0 / 17.7 | 0 | 93 | 0.60M | 134 | 177 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 16.7 / 16.7 | 0 | 149 | 0.82M | 131 | 224.2 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 16.8 / 17.4 | 0 | 134 | 0.76M | 133 | 218.9 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 17.2 / 17.6 | 0 | 116 | 0.71M | 107 | 184.3 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 127 | 0.68M | 111 | 196.6 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 110 | 0.66M | 67 | 221.8 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 16.8 / 17.2 | 0 | 93 | 0.59M | 64 | 225.5 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 16.8 / 17.7 | 0 | 160 | 0.77M | 122 | 184.8 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.1 | 16.6 / 17.5 / 17.6 | 0 | 109 | 0.65M | 122 | 192.9 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.7 / 17.8 | 0 | 132 | 0.75M | 109 | 183.3 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 89 | 0.66M | 109 | 189.3 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 104 | 0.92M | 109 | 240.8 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 102 | 0.76M | 112 | 246.8 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.0 | 16.7 / 17.2 / 17.6 | 0 | 123 | 0.80M | 118 | 226.8 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 110 | 0.67M | 119 | 241.3 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.7 / 17.7 | 0 | 43 | 0.59M | 66 | 219.5 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 35 | 0.54M | 65 | 227.3 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster | 60.0 | 16.7 / 17.1 / 17.6 | 0 | 159 | 0.76M | 134 | 257.1 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat | 60.0 | 16.7 / 17.5 / 17.7 | 0 | 89 | 0.63M | 98 | 273.5 | PASS | `shots/R_play_coastal_boat.jpg` |
