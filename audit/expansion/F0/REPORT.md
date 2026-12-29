# Aurelia Expansion Benchmark — Stage F0

- **Timestamp:** 2026-12-28T16:47:07.271Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value |
| --- | ---: |
| Harbor playable (`spawn-ready`) | 1.20 s |
| Full world ready (`fade-out`) | 2.49 s |
| Initial JS Heap | 432.8 MB |
| Peak JS Heap | 432.8 MB |
| GPU Geometries / Textures | 432 / 56 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Town · Morning | 57.3 | 52 | 17.4 / 19.5 / 20.8 | 0 | 736 / 812 | 1.97M | 5.70 / 12.65 | 369.7 | 1920×1080→1920×1080 | OVER (fps<60, draws>450) |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.2 | 0 | 724 / 777 | 1.98M | 5.51 / 12.61 | 353.4 | 1920×1080→1920×1080 | OVER (draws>450) |
| Town · Night | 60.0 | 60 | 16.7 / 17.5 / 18.5 | 0 | 715 / 783 | 1.95M | 5.46 / 12.54 | 379.7 | 1920×1080→1920×1080 | OVER (draws>450) |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.4 | 0 | 559 / 569 | 1.59M | 4.98 / 12.63 | 375.3 | 1920×1080→1920×1080 | OVER (draws>450) |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.3 / 18.0 | 0 | 585 / 643 | 1.29M | 4.34 / 12.16 | 367.1 | 1920×1080→1920×1080 | OVER (draws>450) |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.4 / 18.2 | 0 | 229 / 242 | 0.77M | 3.77 / 11.49 | 378.5 | 1920×1080→1920×1080 | PASS |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 5.70 | 0.11 | 4.02 | 0.13 | 1.06 | 0.25 | 0.02 | 0.05 |
| Town · Sunset | 5.51 | 0.09 | 3.87 | 0.12 | 1.08 | 0.24 | 0.02 | 0.04 |
| Town · Night | 5.46 | 0.10 | 3.97 | 0.11 | 0.95 | 0.23 | 0.02 | 0.04 |
| Pine Road · Morning | 4.98 | 0.14 | 3.24 | 0.09 | 1.17 | 0.23 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 4.34 | 0.13 | 3.08 | 0.11 | 0.59 | 0.26 | 0.02 | 0.07 |
| Coastal Highway · Morning | 3.77 | 0.19 | 2.29 | 0.12 | 0.67 | 0.29 | 0.03 | 0.09 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |
| 1km Overview (Morning) | 59.9 | 16.7 / 18.2 | 586 | 1.31M | 4.15 / 11.15 | 341.0 | OVER (draws>450) | `shots/view-overview.jpg` |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.1 | 863 | 1.65M | 4.75 / 9.55 | 342.0 | OVER (draws>450) | `shots/view-harbor.jpg` |
| Old Town (Morning) | 59.9 | 16.7 / 17.2 | 652 | 1.69M | 5.25 / 12.88 | 364.2 | OVER (draws>450) | `shots/view-oldtown-day.jpg` |
| Old Town (Sunset) | 60.0 | 16.7 / 17.4 | 650 | 1.69M | 5.12 / 9.93 | 354.9 | OVER (draws>450) | `shots/view-oldtown-sunset.jpg` |
| Old Town (Night) | 60.0 | 16.7 / 17.0 | 648 | 1.69M | 5.23 / 12.97 | 340.6 | OVER (draws>450) | `shots/view-oldtown-night.jpg` |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.2 | 534 | 1.68M | 4.74 / 9.32 | 357.5 | OVER (draws>450) | `shots/view-oasis.jpg` |
| Downtown Core (Morning) | 60.0 | 16.7 / 17.6 | 389 | 1.14M | 4.51 / 13.25 | 360.0 | PASS | `shots/view-downtown.jpg` |
| Red-Rock Quarry (Morning) | 60.1 | 16.6 / 17.4 | 220 | 0.64M | 4.18 / 10.78 | 359.2 | PASS | `shots/view-quarry.jpg` |
| Observatory Peak (Sunset) | 59.8 | 16.7 / 18.0 | 94 | 0.44M | 4.63 / 6.27 | 354.0 | PASS | `shots/view-observatory.jpg` |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.6 | 165 | 0.84M | 4.42 / 10.72 | 364.1 | PASS | `shots/view-valleys.jpg` |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.8 | 296 | 1.02M | 4.00 / 9.37 | 362.6 | PASS | `shots/view-saltwind.jpg` |
| Lighthouse Isle (Morning) | 60.0 | 16.7 / 18.0 | 118 | 0.51M | 4.80 / 7.54 | 350.7 | PASS | `shots/view-lighthouse.jpg` |
