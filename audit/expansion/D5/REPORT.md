# Aurelia Expansion Benchmark — Stage D5

- **Timestamp:** 2026-12-29T11:12:56.599Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D4 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.63 s | 0 s |
| Full world ready (`fade-out`) | 2.43 s | -0.01 s ✓ |
| Initial JS Heap | 378.4 MB | -78.95 MB ✓ |
| Peak JS Heap | 411.4 MB | -45.92 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 282 / 300 | 1.86M | 3.93 / 12.16 | 402.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.8 / 19.3 | 0 | 281 / 296 | 1.90M | 4.15 / 11.63 | 386.0 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.8 / 20.6 | 0 | 287 / 302 | 1.88M | 4.00 / 11.64 | 397.4 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -1 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 199 / 203 | 1.52M | 3.75 / 11.91 | 398.7 | 1920×1080→1920×1080 | PASS | +0.03 fps ✓ / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.9 / 19.9 | 0 | 172 / 188 | 1.14M | 3.58 / 10.99 | 403.3 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.8 | 0 | 93 / 96 | 0.77M | 3.83 / 10.94 | 411.4 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 3.93 | 0.17 | 2.17 | 0.14 | 1.04 | 0.28 | 0.02 | 0.05 |
| Town · Sunset | 4.15 | 0.18 | 2.27 | 0.14 | 1.14 | 0.29 | 0.03 | 0.04 |
| Town · Night | 4.00 | 0.18 | 2.28 | 0.12 | 1.01 | 0.29 | 0.02 | 0.04 |
| Pine Road · Morning | 3.75 | 0.19 | 1.79 | 0.09 | 1.22 | 0.34 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.58 | 0.23 | 2.13 | 0.13 | 0.56 | 0.38 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.83 | 0.32 | 1.90 | 0.14 | 0.78 | 0.50 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.9 | 16.7 / 19.1 | 112 | 1.13M | 3.24 / 11.83 | 375.4 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.2 | 16.6 / 17.8 | 247 | 1.44M | 3.65 / 9.44 | 363.3 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.4 | 217 | 1.50M | 4.05 / 11.25 | 381.8 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.3 | 217 | 1.50M | 4.19 / 10.10 | 390.1 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.2 | 221 | 1.50M | 3.98 / 9.26 | 370.8 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.8 | 224 | 1.61M | 4.15 / 13.38 | 392.3 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.8 | 16.7 / 18.1 | 149 | 1.08M | 4.42 / 11.58 | 395.8 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 17.9 | 73 | 0.62M | 4.95 / 7.50 | 397.9 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.1 | 16.6 / 18.2 | 47 | 0.47M | 5.34 / 6.29 | 377.8 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.0 | 84 | 0.87M | 4.97 / 8.05 | 394.3 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.7 | 102 | 0.95M | 4.24 / 9.11 | 394.5 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 18.1 | 61 | 0.51M | 5.38 / 6.74 | 390.3 | PASS | `shots/view-lighthouse.jpg` | 0 |
