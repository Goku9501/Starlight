# Aurelia Expansion Benchmark — Stage F3

- **Timestamp:** 2026-12-28T17:55:33.577Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F2 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.86 s | +0.49 s |
| Full world ready (`fade-out`) | 3.17 s | +0.44 s |
| Initial JS Heap | 474.9 MB | +29 MB |
| Peak JS Heap | 474.9 MB | +29 MB |
| GPU Geometries / Textures | 117 / 6 | -7 ✓ / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 22.0 | 0 | 282 / 299 | 1.86M | 4.12 / 11.82 | 383.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / -6 ✓ |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 281 / 296 | 1.90M | 4.35 / 11.99 | 395.8 | 1920×1080→1920×1080 | PASS | 0 fps / -5 ✓ |
| Town · Night | 60.0 | 60 | 16.7 / 17.7 / 18.8 | 0 | 287 / 302 | 1.88M | 4.09 / 11.63 | 386.9 | 1920×1080→1920×1080 | PASS | 0 fps / -5 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.7 / 18.7 | 0 | 199 / 203 | 1.52M | 3.83 / 11.76 | 392.2 | 1920×1080→1920×1080 | PASS | 0 fps / -5 ✓ |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 18.0 / 18.9 | 0 | 172 / 188 | 1.14M | 3.52 / 11.02 | 396.7 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -6 ✓ |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 18.6 | 0 | 93 / 96 | 0.77M | 3.68 / 11.26 | 401.2 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -2 ✓ |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.12 | 0.19 | 2.29 | 0.15 | 1.06 | 0.27 | 0.03 | 0.06 |
| Town · Sunset | 4.35 | 0.21 | 2.44 | 0.15 | 1.12 | 0.27 | 0.03 | 0.06 |
| Town · Night | 4.09 | 0.19 | 2.36 | 0.12 | 1.01 | 0.27 | 0.03 | 0.05 |
| Pine Road · Morning | 3.83 | 0.22 | 1.84 | 0.10 | 1.22 | 0.32 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.52 | 0.22 | 2.18 | 0.12 | 0.50 | 0.35 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.68 | 0.28 | 1.92 | 0.14 | 0.69 | 0.48 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.9 | 16.7 / 18.2 | 112 | 1.13M | 2.90 / 11.83 | 356.4 | PASS | `shots/view-overview.jpg` | -7 ✓ |
| Turquoise Harbor (Morning) | 59.9 | 16.7 / 17.9 | 247 | 1.44M | 3.44 / 8.55 | 371.6 | PASS | `shots/view-harbor.jpg` | -6 ✓ |
| Old Town (Morning) | 60.0 | 16.7 / 18.0 | 217 | 1.50M | 4.03 / 10.38 | 385.2 | PASS | `shots/view-oldtown-day.jpg` | -5 ✓ |
| Old Town (Sunset) | 60.0 | 16.7 / 18.0 | 217 | 1.50M | 4.08 / 11.41 | 367.8 | PASS | `shots/view-oldtown-sunset.jpg` | -5 ✓ |
| Old Town (Night) | 60.0 | 16.7 / 17.8 | 221 | 1.50M | 4.25 / 11.53 | 376.1 | PASS | `shots/view-oldtown-night.jpg` | -5 ✓ |
| Oasis Market (Morning) | 60.0 | 16.7 / 18.1 | 224 | 1.61M | 4.22 / 11.20 | 391.8 | PASS | `shots/view-oasis.jpg` | -4 ✓ |
| Downtown Core (Morning) | 59.9 | 16.7 / 18.0 | 149 | 1.08M | 3.91 / 10.60 | 395.0 | PASS | `shots/view-downtown.jpg` | -5 ✓ |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.7 | 73 | 0.62M | 4.52 / 6.27 | 373.0 | PASS | `shots/view-quarry.jpg` | -2 ✓ |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 18.0 | 47 | 0.47M | 5.51 / 6.38 | 379.0 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.9 | 84 | 0.87M | 4.10 / 10.68 | 395.8 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.8 | 102 | 0.95M | 3.15 / 9.72 | 396.1 | PASS | `shots/view-saltwind.jpg` | -4 ✓ |
| Lighthouse Isle (Morning) | 60.2 | 16.6 / 18.0 | 61 | 0.51M | 3.48 / 8.81 | 391.4 | PASS | `shots/view-lighthouse.jpg` | -1 ✓ |
