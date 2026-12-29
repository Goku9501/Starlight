# Aurelia Expansion Benchmark — Stage D8

- **Timestamp:** 2026-12-29T12:20:43.161Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D7 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.67 s | -0.02 s ✓ |
| Full world ready (`fade-out`) | 2.46 s | -0.03 s ✓ |
| Initial JS Heap | 468.4 MB | -13.36 MB ✓ |
| Peak JS Heap | 468.4 MB | -13.36 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.9 | 0 | 282 / 300 | 1.86M | 4.33 / 12.09 | 392.4 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 281 / 296 | 1.90M | 4.37 / 12.03 | 390.1 | 1920×1080→1920×1080 | PASS | +0.03 fps ✓ / -1 ✓ |
| Town · Night | 60.0 | 60 | 16.7 / 17.8 / 19.5 | 0 | 287 / 302 | 1.88M | 4.40 / 12.06 | 404.9 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.4 | 0 | 199 / 203 | 1.52M | 3.85 / 11.82 | 409.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.8 / 18.9 | 0 | 172 / 188 | 1.14M | 3.28 / 10.85 | 405.9 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.0 / 19.5 | 0 | 93 / 96 | 0.77M | 3.74 / 11.18 | 407.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.33 | 0.21 | 2.44 | 0.16 | 1.07 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.37 | 0.20 | 2.44 | 0.14 | 1.13 | 0.28 | 0.03 | 0.06 |
| Town · Night | 4.40 | 0.21 | 2.53 | 0.15 | 1.07 | 0.29 | 0.02 | 0.06 |
| Pine Road · Morning | 3.85 | 0.21 | 1.83 | 0.10 | 1.25 | 0.33 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.28 | 0.20 | 2.06 | 0.11 | 0.45 | 0.33 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.74 | 0.28 | 1.94 | 0.14 | 0.69 | 0.49 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D7 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 18.5 | 112 | 1.13M | 3.25 / 11.81 | 354.4 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.1 | 16.6 / 17.8 | 247 | 1.44M | 3.58 / 9.42 | 370.1 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.8 | 217 | 1.50M | 3.84 / 9.16 | 383.3 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.6 | 217 | 1.50M | 4.06 / 9.72 | 391.4 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.9 | 221 | 1.50M | 4.32 / 12.12 | 370.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.9 | 224 | 1.61M | 3.79 / 11.71 | 389.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 18.1 | 149 | 1.08M | 4.10 / 9.82 | 395.1 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.8 | 73 | 0.62M | 4.55 / 7.57 | 371.3 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 18.5 | 47 | 0.47M | 4.70 / 5.24 | 377.3 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.1 | 84 | 0.87M | 4.56 / 7.83 | 394.2 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 17.8 | 102 | 0.95M | 3.67 / 9.97 | 395.0 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 17.9 | 61 | 0.51M | 4.83 / 8.15 | 389.2 | PASS | `shots/view-lighthouse.jpg` | 0 |
