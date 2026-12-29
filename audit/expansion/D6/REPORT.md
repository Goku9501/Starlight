# Aurelia Expansion Benchmark — Stage D6

- **Timestamp:** 2026-12-29T11:39:40.814Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D5 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.66 s | +0.03 s |
| Full world ready (`fade-out`) | 2.47 s | +0.05 s |
| Initial JS Heap | 467.9 MB | +89.49 MB |
| Peak JS Heap | 467.9 MB | +56.46 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 19.1 | 0 | 282 / 299 | 1.86M | 4.34 / 12.04 | 392.6 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 18.8 | 0 | 281 / 296 | 1.90M | 4.47 / 12.11 | 400.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.8 | 0 | 287 / 302 | 1.88M | 4.40 / 12.08 | 389.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 199 / 203 | 1.52M | 3.90 / 11.83 | 398.5 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 18.1 / 19.9 | 0 | 172 / 188 | 1.14M | 3.41 / 10.48 | 407.8 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.1 | 0 | 93 / 96 | 0.77M | 3.60 / 10.91 | 388.1 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.34 | 0.20 | 2.38 | 0.15 | 1.17 | 0.28 | 0.03 | 0.07 |
| Town · Sunset | 4.47 | 0.20 | 2.44 | 0.15 | 1.24 | 0.28 | 0.03 | 0.06 |
| Town · Night | 4.40 | 0.20 | 2.50 | 0.13 | 1.14 | 0.29 | 0.03 | 0.06 |
| Pine Road · Morning | 3.90 | 0.20 | 1.80 | 0.09 | 1.36 | 0.33 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.41 | 0.20 | 2.08 | 0.12 | 0.51 | 0.36 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.60 | 0.25 | 1.81 | 0.15 | 0.71 | 0.48 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 19.0 | 112 | 1.13M | 2.89 / 11.53 | 362.7 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.7 | 247 | 1.44M | 3.30 / 8.15 | 378.4 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.9 | 217 | 1.50M | 3.94 / 12.05 | 368.0 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.9 | 217 | 1.50M | 3.98 / 11.12 | 374.5 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.7 | 221 | 1.50M | 3.99 / 9.01 | 384.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.7 | 224 | 1.61M | 3.74 / 10.85 | 380.4 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.9 | 149 | 1.08M | 3.91 / 12.38 | 386.1 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.2 | 16.6 / 18.0 | 73 | 0.62M | 4.32 / 8.19 | 388.2 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.8 | 47 | 0.47M | 4.53 / 5.28 | 393.4 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.3 | 84 | 0.87M | 4.09 / 11.04 | 382.9 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 18.4 | 102 | 0.95M | 3.45 / 10.23 | 382.6 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.7 / 18.9 | 61 | 0.51M | 4.57 / 6.72 | 379.3 | PASS | `shots/view-lighthouse.jpg` | 0 |
