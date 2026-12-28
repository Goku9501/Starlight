# Aurelia Expansion Benchmark — Stage D2

- **Timestamp:** 2026-12-28T23:21:58.421Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D1 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.23 s | -0.41 s ✓ |
| Full world ready (`fade-out`) | 2.53 s | +0.06 s |
| Initial JS Heap | 463.8 MB | -4.41 MB ✓ |
| Peak JS Heap | 463.8 MB | -4.41 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.4 / 19.7 | 0 | 282 / 299 | 1.86M | 4.36 / 12.02 | 385.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.4 / 18.3 | 0 | 281 / 296 | 1.90M | 4.43 / 12.08 | 402.5 | 1920×1080→1920×1080 | PASS | -0.04 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.5 / 18.5 | 0 | 287 / 302 | 1.88M | 4.33 / 12.16 | 390.6 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.4 / 19.8 | 0 | 199 / 203 | 1.52M | 3.90 / 11.94 | 409.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.7 | 0 | 172 / 188 | 1.14M | 3.46 / 10.85 | 394.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.9 | 0 | 93 / 96 | 0.77M | 3.93 / 11.55 | 409.8 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.36 | 0.21 | 2.42 | 0.16 | 1.11 | 0.28 | 0.03 | 0.07 |
| Town · Sunset | 4.43 | 0.23 | 2.44 | 0.16 | 1.17 | 0.28 | 0.03 | 0.06 |
| Town · Night | 4.33 | 0.22 | 2.49 | 0.14 | 1.06 | 0.26 | 0.03 | 0.06 |
| Pine Road · Morning | 3.90 | 0.23 | 1.83 | 0.10 | 1.28 | 0.32 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.46 | 0.21 | 2.13 | 0.12 | 0.52 | 0.32 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.93 | 0.32 | 2.00 | 0.14 | 0.80 | 0.46 | 0.03 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.6 / 18.0 | 112 | 1.13M | 3.30 / 11.86 | 358.0 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.8 | 247 | 1.44M | 3.75 / 10.00 | 365.9 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.4 | 217 | 1.50M | 4.10 / 9.71 | 376.8 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.4 | 217 | 1.50M | 4.26 / 10.46 | 375.5 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.2 | 221 | 1.50M | 4.22 / 9.18 | 377.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.3 | 224 | 1.61M | 4.03 / 10.90 | 388.7 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.4 | 149 | 1.08M | 3.99 / 11.16 | 386.7 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 18.0 | 73 | 0.62M | 4.56 / 9.51 | 381.6 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.7 | 47 | 0.47M | 5.34 / 5.32 | 379.4 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.1 | 16.6 / 17.7 | 84 | 0.87M | 4.74 / 8.89 | 389.1 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 18.0 | 102 | 0.95M | 3.84 / 11.72 | 382.7 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 18.1 | 61 | 0.51M | 5.92 / 9.81 | 396.1 | PASS | `shots/view-lighthouse.jpg` | 0 |
