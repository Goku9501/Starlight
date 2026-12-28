# Aurelia Expansion Benchmark — Stage F0

- **Timestamp:** 2026-12-28T16:40:41.741Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value |
| --- | ---: |
| Harbor playable (`spawn-ready`) | 1.20 s |
| Full world ready (`fade-out`) | 2.50 s |
| Initial JS Heap | 445.8 MB |
| Peak JS Heap | 445.8 MB |
| GPU Geometries / Textures | 432 / 56 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 22.2 | 0 | 739 / 812 | 1.98M | 4.83 / 12.57 | 356.3 | 1920×1080→1920×1080 | OVER (draws>450) |
| Town · Sunset | 59.8 | 59 | 16.7 / 17.9 / 19.6 | 0 | 724 / 777 | 1.98M | 5.12 / 12.54 | 371.4 | 1920×1080→1920×1080 | OVER (draws>450) |
| Town · Night | 60.0 | 60 | 16.7 / 17.8 / 20.4 | 0 | 716 / 783 | 1.95M | 5.37 / 12.21 | 359.0 | 1920×1080→1920×1080 | OVER (draws>450) |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.4 | 0 | 559 / 569 | 1.59M | 4.88 / 12.06 | 373.8 | 1920×1080→1920×1080 | OVER (draws>450) |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.5 / 18.2 | 0 | 584 / 643 | 1.29M | 4.31 / 11.63 | 370.2 | 1920×1080→1920×1080 | OVER (draws>450) |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 229 / 242 | 0.77M | 3.63 / 11.28 | 363.1 | 1920×1080→1920×1080 | PASS |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.83 | 0.09 | 3.37 | 0.11 | 0.93 | 0.22 | 0.02 | 0.04 |
| Town · Sunset | 5.12 | 0.09 | 3.52 | 0.11 | 1.04 | 0.23 | 0.02 | 0.04 |
| Town · Night | 5.37 | 0.10 | 3.83 | 0.11 | 0.98 | 0.24 | 0.02 | 0.04 |
| Pine Road · Morning | 4.88 | 0.14 | 3.07 | 0.09 | 1.20 | 0.25 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 4.31 | 0.13 | 2.93 | 0.15 | 0.64 | 0.27 | 0.02 | 0.07 |
| Coastal Highway · Morning | 3.63 | 0.15 | 2.11 | 0.15 | 0.73 | 0.29 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1km Overview (Morning) | 60.0 | 16.7 / 17.5 | 586 | 1.31M | 3.32 / 10.28 | 341.8 | OVER (draws>450) | `shots/view-overview.jpg` |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.6 | 863 | 1.65M | 4.48 / 10.41 | 343.1 | OVER (draws>450) | `shots/view-harbor.jpg` |
| Old Town (Morning) | 59.9 | 16.7 / 17.7 | 652 | 1.69M | 4.94 / 12.67 | 362.1 | OVER (draws>450) | `shots/view-oldtown-day.jpg` |
| Old Town (Sunset) | 60.0 | 16.7 / 17.7 | 650 | 1.69M | 4.87 / 10.16 | 350.8 | OVER (draws>450) | `shots/view-oldtown-sunset.jpg` |
| Old Town (Night) | 60.0 | 16.7 / 17.7 | 647 | 1.69M | 4.77 / 9.95 | 362.5 | OVER (draws>450) | `shots/view-oldtown-night.jpg` |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.4 | 534 | 1.68M | 4.68 / 12.13 | 359.6 | OVER (draws>450) | `shots/view-oasis.jpg` |
| Downtown Core (Morning) | 60.0 | 16.7 / 17.7 | 389 | 1.14M | 4.42 / 10.96 | 361.3 | PASS | `shots/view-downtown.jpg` |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.7 | 220 | 0.64M | 3.59 / 7.64 | 359.1 | PASS | `shots/view-quarry.jpg` |
| Observatory Peak (Sunset) | 60.2 | 16.6 / 17.4 | 94 | 0.44M | 2.83 / 6.48 | 354.4 | PASS | `shots/view-observatory.jpg` |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.9 | 165 | 0.84M | 3.42 / 7.46 | 364.2 | PASS | `shots/view-valleys.jpg` |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 18.0 | 296 | 1.02M | 2.96 / 9.06 | 362.4 | PASS | `shots/view-saltwind.jpg` |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 18.3 | 118 | 0.51M | 4.04 / 8.84 | 350.2 | PASS | `shots/view-lighthouse.jpg` |
