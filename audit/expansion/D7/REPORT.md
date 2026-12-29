# Aurelia Expansion Benchmark — Stage D7

- **Timestamp:** 2026-12-29T11:54:35.285Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D6 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.69 s | +0.03 s |
| Full world ready (`fade-out`) | 2.50 s | +0.02 s |
| Initial JS Heap | 481.7 MB | +13.83 MB |
| Peak JS Heap | 481.7 MB | +13.83 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.2 / 19.7 | 0 | 282 / 300 | 1.86M | 4.17 / 12.00 | 398.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.4 / 18.3 | 0 | 282 / 296 | 1.90M | 4.34 / 11.76 | 401.1 | 1920×1080→1920×1080 | PASS | -0.03 fps / +1 |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.7 | 0 | 287 / 302 | 1.88M | 4.30 / 11.85 | 387.0 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.2 / 18.5 | 0 | 199 / 203 | 1.52M | 3.93 / 12.05 | 398.0 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 172 / 188 | 1.14M | 3.45 / 10.85 | 408.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.2 | 0 | 93 / 96 | 0.77M | 3.67 / 11.40 | 391.1 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.17 | 0.19 | 2.25 | 0.16 | 1.14 | 0.28 | 0.03 | 0.05 |
| Town · Sunset | 4.34 | 0.19 | 2.33 | 0.15 | 1.22 | 0.29 | 0.02 | 0.06 |
| Town · Night | 4.30 | 0.19 | 2.42 | 0.13 | 1.12 | 0.30 | 0.03 | 0.05 |
| Pine Road · Morning | 3.93 | 0.22 | 1.83 | 0.09 | 1.32 | 0.34 | 0.02 | 0.06 |
| Mountain Ridge · Sunset | 3.45 | 0.21 | 2.08 | 0.12 | 0.52 | 0.36 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.67 | 0.27 | 1.78 | 0.15 | 0.79 | 0.49 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 17.4 | 112 | 1.13M | 1.57 / 9.80 | 478.6 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.1 | 247 | 1.44M | 2.29 / 10.98 | 361.5 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.1 | 16.6 / 17.1 | 217 | 1.50M | 3.95 / 11.23 | 375.3 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.4 | 217 | 1.50M | 4.08 / 9.72 | 385.7 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 17.1 | 221 | 1.50M | 4.04 / 9.59 | 368.2 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.2 | 224 | 1.61M | 4.02 / 11.27 | 389.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.8 | 149 | 1.08M | 4.34 / 10.36 | 395.0 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.8 | 73 | 0.62M | 4.38 / 8.47 | 371.1 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.8 | 16.7 / 17.7 | 47 | 0.47M | 4.78 / 7.27 | 377.1 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.0 | 84 | 0.87M | 4.02 / 8.01 | 394.1 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 59.8 | 16.7 / 18.0 | 102 | 0.95M | 4.53 / 9.52 | 394.3 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.7 / 18.0 | 61 | 0.51M | 4.32 / 9.21 | 389.0 | PASS | `shots/view-lighthouse.jpg` | 0 |
