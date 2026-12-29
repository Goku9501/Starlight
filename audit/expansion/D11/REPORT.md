# Aurelia Expansion Benchmark — Stage D11

- **Timestamp:** 2026-12-29T12:56:00.631Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D10 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.64 s | +0.02 s |
| Full world ready (`fade-out`) | 2.44 s | +0.03 s |
| Initial JS Heap | 458.1 MB | -11.89 MB ✓ |
| Peak JS Heap | 458.1 MB | -11.89 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 282 / 299 | 1.86M | 4.41 / 12.07 | 382.1 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.9 / 18.7 | 0 | 281 / 297 | 1.90M | 4.36 / 12.07 | 400.8 | 1920×1080→1920×1080 | PASS | -0.01 fps / +1 |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 287 / 302 | 1.88M | 4.26 / 11.61 | 385.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / +1 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.7 / 20.7 | 0 | 199 / 203 | 1.52M | 3.80 / 11.92 | 395.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.8 / 19.3 | 0 | 172 / 188 | 1.14M | 3.37 / 10.65 | 407.0 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.7 | 0 | 93 / 96 | 0.77M | 3.46 / 10.97 | 392.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.41 | 0.22 | 2.50 | 0.16 | 1.10 | 0.26 | 0.03 | 0.06 |
| Town · Sunset | 4.36 | 0.20 | 2.43 | 0.15 | 1.16 | 0.26 | 0.02 | 0.06 |
| Town · Night | 4.26 | 0.19 | 2.45 | 0.14 | 1.06 | 0.26 | 0.03 | 0.06 |
| Pine Road · Morning | 3.80 | 0.20 | 1.80 | 0.10 | 1.26 | 0.29 | 0.02 | 0.06 |
| Mountain Ridge · Sunset | 3.37 | 0.20 | 2.12 | 0.12 | 0.48 | 0.31 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.46 | 0.24 | 1.92 | 0.12 | 0.60 | 0.41 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.9 | 16.7 / 17.9 | 112 | 1.13M | 2.83 / 11.94 | 356.2 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.1 | 16.6 / 17.7 | 247 | 1.44M | 3.56 / 10.96 | 363.9 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.7 | 217 | 1.50M | 3.98 / 9.66 | 376.9 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.8 | 217 | 1.50M | 4.19 / 11.52 | 375.3 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.8 | 221 | 1.50M | 4.12 / 9.99 | 377.6 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.8 | 224 | 1.61M | 4.09 / 11.90 | 388.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 18.2 | 149 | 1.08M | 4.16 / 11.06 | 386.9 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 18.2 | 73 | 0.62M | 4.36 / 10.13 | 380.1 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.8 | 16.7 / 18.4 | 47 | 0.47M | 5.41 / 5.31 | 378.8 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.0 | 84 | 0.87M | 4.27 / 10.79 | 388.4 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 59.9 | 16.7 / 17.9 | 102 | 0.95M | 3.81 / 9.22 | 381.6 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.6 / 18.0 | 61 | 0.51M | 5.83 / 9.62 | 394.4 | PASS | `shots/view-lighthouse.jpg` | 0 |
