# Aurelia Expansion Benchmark — Stage D1

- **Timestamp:** 2026-12-28T21:33:15.798Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs T3 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.64 s | 0 s |
| Full world ready (`fade-out`) | 2.46 s | +0.02 s |
| Initial JS Heap | 468.2 MB | -0.08 MB ✓ |
| Peak JS Heap | 468.2 MB | -0.08 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs T3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.1 | 0 | 282 / 299 | 1.86M | 4.26 / 10.99 | 388.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 18.1 | 0 | 281 / 296 | 1.90M | 4.43 / 11.87 | 393.8 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.7 / 18.3 | 0 | 287 / 302 | 1.88M | 4.37 / 9.88 | 406.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.7 / 18.6 | 0 | 199 / 203 | 1.52M | 3.91 / 10.00 | 392.2 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 18.0 / 19.2 | 0 | 172 / 188 | 1.14M | 3.63 / 8.58 | 396.2 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.1 / 19.2 | 0 | 93 / 96 | 0.77M | 3.94 / 8.57 | 402.6 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.26 | 0.19 | 2.35 | 0.16 | 1.14 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.43 | 0.18 | 2.42 | 0.14 | 1.24 | 0.30 | 0.02 | 0.06 |
| Town · Night | 4.37 | 0.18 | 2.46 | 0.14 | 1.15 | 0.31 | 0.03 | 0.06 |
| Pine Road · Morning | 3.91 | 0.20 | 1.86 | 0.11 | 1.28 | 0.34 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.63 | 0.22 | 2.23 | 0.13 | 0.53 | 0.37 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.94 | 0.31 | 2.06 | 0.14 | 0.73 | 0.49 | 0.03 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs T3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 18.1 | 112 | 1.13M | 2.69 / 7.15 | 354.6 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.6 / 17.4 | 247 | 1.44M | 3.76 / 7.93 | 369.7 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.8 | 16.7 / 18.0 | 217 | 1.50M | 4.22 / 8.55 | 385.2 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 59.9 | 16.7 / 17.7 | 217 | 1.50M | 3.74 / 11.54 | 366.3 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.6 / 17.4 | 221 | 1.50M | 4.00 / 11.31 | 374.2 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 224 | 1.61M | 4.25 / 11.68 | 389.7 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 60.0 | 16.7 / 18.0 | 149 | 1.08M | 4.05 / 10.19 | 393.2 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 18.2 | 73 | 0.62M | 4.84 / 9.94 | 395.4 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.2 | 16.6 / 17.7 | 47 | 0.47M | 5.29 / 6.70 | 375.2 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.6 | 84 | 0.87M | 5.00 / 10.32 | 391.8 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 59.9 | 16.7 / 18.6 | 102 | 0.95M | 4.68 / 8.93 | 391.9 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.1 | 16.6 / 18.5 | 61 | 0.51M | 5.51 / 6.57 | 387.7 | PASS | `shots/view-lighthouse.jpg` | 0 |
