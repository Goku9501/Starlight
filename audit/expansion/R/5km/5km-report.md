# Aurelia 5 km × 5 km Benchmark — Stage R

- **GPU:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)`
- **5 km Boot:** 3.04 s
- **Budgets:** ≥ 60 fps target / ≥ 30 fps floor / ≤ 450 draws / ≤ 2.2M tris

| View | FPS | Mean / p95 / Worst ms | >33.3ms | Draws | Tris | Live Chunks | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| overview-5km | 60.0 | 16.7 / 17.3 / 17.5 | 0 | 168 | 0.62M | 130 | 58.1 | PASS | `shots/overview-5km.jpg` |
| topdown-5km | 60.0 | 16.7 / 16.8 / 17.6 | 0 | 163 | 0.61M | 124 | 52 | PASS | `shots/topdown-5km.jpg` |
| D01_harbor | 60.0 | 16.7 / 17.2 / 17.6 | 0 | 126 | 0.58M | 110 | 96.6 | PASS | `shots/D01_harbor.jpg` |
| D01_harbor_quay | 60.0 | 16.7 / 17.4 / 17.7 | 0 | 117 | 0.54M | 114 | 99.6 | PASS | `shots/D01_harbor_quay.jpg` |
| D02_old_town | 60.0 | 16.7 / 17.4 / 17.7 | 0 | 127 | 0.64M | 121 | 69 | PASS | `shots/D02_old_town.jpg` |
| D02_old_town_piazza | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 101 | 0.51M | 124 | 62.4 | PASS | `shots/D02_old_town_piazza.jpg` |
| D03_oasis_market | 60.0 | 16.7 / 17.2 / 17.7 | 0 | 100 | 0.57M | 131 | 87 | PASS | `shots/D03_oasis_market.jpg` |
| D03_oasis_bazaar | 60.0 | 16.7 / 16.8 / 17.3 | 0 | 85 | 0.47M | 131 | 87.8 | PASS | `shots/D03_oasis_bazaar.jpg` |
| D04_downtown | 60.0 | 16.7 / 17.0 / 17.6 | 0 | 97 | 0.54M | 130 | 57.5 | PASS | `shots/D04_downtown.jpg` |
| D04_downtown_plaza | 60.0 | 16.7 / 17.4 / 17.7 | 0 | 82 | 0.42M | 134 | 74.7 | PASS | `shots/D04_downtown_plaza.jpg` |
| D05_canyon_gorge | 60.0 | 16.7 / 17.1 / 17.5 | 0 | 105 | 0.52M | 131 | 51.1 | PASS | `shots/D05_canyon_gorge.jpg` |
| D05_canyon_floor | 60.0 | 16.7 / 16.8 / 17.1 | 0 | 91 | 0.46M | 133 | 71.5 | PASS | `shots/D05_canyon_floor.jpg` |
| D06_quarry | 60.0 | 16.7 / 16.9 / 17.5 | 0 | 81 | 0.50M | 107 | 80.3 | PASS | `shots/D06_quarry.jpg` |
| D06_quarry_pit | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 91 | 0.48M | 111 | 84.1 | PASS | `shots/D06_quarry_pit.jpg` |
| D07_lighthouse_islands | 60.0 | 16.7 / 17.3 / 17.7 | 0 | 62 | 0.44M | 67 | 82.6 | PASS | `shots/D07_lighthouse_islands.jpg` |
| D07_lighthouse_headland | 60.0 | 16.7 / 17.2 / 17.5 | 0 | 44 | 0.38M | 64 | 56.4 | PASS | `shots/D07_lighthouse_headland.jpg` |
| D08_wind_mesa | 60.0 | 16.7 / 16.7 / 17.4 | 0 | 117 | 0.58M | 122 | 47.4 | PASS | `shots/D08_wind_mesa.jpg` |
| D08_wind_mesa_ridge | 60.0 | 16.7 / 16.9 / 17.6 | 0 | 76 | 0.45M | 122 | 53.4 | PASS | `shots/D08_wind_mesa_ridge.jpg` |
| D09_salt_flats | 60.0 | 16.7 / 17.3 / 17.5 | 0 | 102 | 0.54M | 109 | 85.4 | PASS | `shots/D09_salt_flats.jpg` |
| D09_salt_pans_coast | 60.1 | 16.6 / 17.5 / 17.6 | 0 | 63 | 0.45M | 109 | 75.6 | PASS | `shots/D09_salt_pans_coast.jpg` |
| D10_olive_valleys | 60.0 | 16.7 / 17.1 / 17.6 | 0 | 64 | 0.48M | 109 | 67.6 | PASS | `shots/D10_olive_valleys.jpg` |
| D10_olive_river_mill | 60.0 | 16.7 / 17.5 / 17.6 | 0 | 62 | 0.44M | 112 | 67 | PASS | `shots/D10_olive_river_mill.jpg` |
| D11_solar_basin | 60.1 | 16.6 / 17.6 / 17.7 | 0 | 86 | 0.51M | 118 | 73 | PASS | `shots/D11_solar_basin.jpg` |
| D11_solar_heliostats | 60.0 | 16.7 / 17.3 / 17.4 | 0 | 78 | 0.47M | 119 | 60.3 | PASS | `shots/D11_solar_heliostats.jpg` |
| D12_observatory_peak | 60.0 | 16.7 / 17.6 / 17.7 | 0 | 39 | 0.41M | 66 | 50.4 | PASS | `shots/D12_observatory_peak.jpg` |
| D12_observatory_summit | 60.0 | 16.7 / 17.6 / 17.6 | 0 | 31 | 0.35M | 65 | 56.4 | PASS | `shots/D12_observatory_summit.jpg` |
| R_play_downtown_roadster | 60.0 | 16.7 / 17.2 / 17.6 | 0 | 99 | 0.39M | 134 | 64.7 | PASS | `shots/R_play_downtown_roadster.jpg` |
| R_play_coastal_boat | 60.0 | 16.7 / 16.8 / 17.5 | 0 | 60 | 0.30M | 98 | 73.4 | PASS | `shots/R_play_coastal_boat.jpg` |
