# Aurelia Expansion Benchmark — Stage F4

- **Timestamp:** 2026-12-28T18:04:00.204Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F3 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 2.27 s | +0.40 s |
| Full world ready (`fade-out`) | 3.58 s | +0.41 s |
| Initial JS Heap | 356.0 MB | -118.91 MB ✓ |
| Peak JS Heap | 408.7 MB | -66.17 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 18.5 | 0 | 282 / 299 | 1.86M | 4.08 / 12.06 | 400.6 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.5 / 18.6 | 0 | 281 / 295 | 1.90M | 4.24 / 11.80 | 400.0 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.3 / 18.9 | 0 | 286 / 301 | 1.88M | 3.95 / 11.65 | 385.0 | 1920×1080→1920×1080 | PASS | 0 fps / -1 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.4 / 19.0 | 0 | 199 / 202 | 1.52M | 3.77 / 11.83 | 394.3 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.3 | 0 | 172 / 188 | 1.14M | 3.09 / 10.50 | 400.3 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.9 | 0 | 93 / 96 | 0.77M | 2.88 / 11.20 | 408.7 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.08 | 0.19 | 2.26 | 0.14 | 1.05 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.24 | 0.20 | 2.31 | 0.15 | 1.15 | 0.28 | 0.03 | 0.05 |
| Town · Night | 3.95 | 0.18 | 2.24 | 0.14 | 0.98 | 0.27 | 0.02 | 0.06 |
| Pine Road · Morning | 3.77 | 0.20 | 1.76 | 0.10 | 1.26 | 0.32 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.09 | 0.20 | 1.87 | 0.11 | 0.46 | 0.31 | 0.01 | 0.06 |
| Coastal Highway · Morning | 2.88 | 0.18 | 1.63 | 0.10 | 0.47 | 0.35 | 0.01 | 0.06 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.1 | 16.6 / 18.2 | 112 | 1.13M | 3.48 / 12.01 | 376.1 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.2 | 246 | 1.44M | 3.01 / 12.47 | 360.6 | PASS | `shots/view-harbor.jpg` | -1 ✓ |
| Old Town (Morning) | 59.9 | 16.7 / 17.2 | 217 | 1.50M | 4.01 / 7.81 | 378.2 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.1 | 217 | 1.50M | 4.09 / 10.54 | 383.6 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.6 / 17.4 | 221 | 1.50M | 3.55 / 10.27 | 392.0 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.5 | 224 | 1.61M | 3.73 / 6.86 | 383.9 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.8 | 149 | 1.08M | 4.07 / 11.63 | 386.0 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.5 | 73 | 0.62M | 4.49 / 10.38 | 388.0 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 18.0 | 47 | 0.47M | 4.88 / 5.38 | 393.6 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.2 | 16.6 / 17.8 | 84 | 0.87M | 4.67 / 8.03 | 382.8 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 18.4 | 102 | 0.95M | 3.35 / 10.38 | 382.7 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 18.1 | 61 | 0.51M | 4.40 / 8.59 | 379.4 | PASS | `shots/view-lighthouse.jpg` | 0 |
