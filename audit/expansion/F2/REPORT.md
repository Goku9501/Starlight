# Aurelia Expansion Benchmark — Stage F2

- **Timestamp:** 2026-12-28T17:39:36.952Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F1 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.38 s | +0.05 s |
| Full world ready (`fade-out`) | 2.73 s | +0.07 s |
| Initial JS Heap | 445.9 MB | +5.14 MB |
| Peak JS Heap | 445.9 MB | +5.14 MB |
| GPU Geometries / Textures | 124 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.5 | 0 | 288 / 305 | 1.93M | 4.40 / 11.98 | 382.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.8 / 18.4 | 0 | 286 / 301 | 1.94M | 4.12 / 12.06 | 373.9 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.7 / 23.7 | 0 | 292 / 307 | 1.93M | 4.33 / 12.08 | 389.3 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -1 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.5 | 0 | 204 / 207 | 1.57M | 3.94 / 12.03 | 384.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.8 / 19.6 | 0 | 178 / 193 | 1.25M | 3.46 / 11.23 | 387.4 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.8 / 19.6 | 0 | 95 / 98 | 0.76M | 3.79 / 11.07 | 392.5 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.40 | 0.21 | 2.45 | 0.17 | 1.14 | 0.27 | 0.03 | 0.06 |
| Town · Sunset | 4.12 | 0.19 | 2.31 | 0.14 | 1.07 | 0.25 | 0.02 | 0.06 |
| Town · Night | 4.33 | 0.20 | 2.55 | 0.14 | 1.03 | 0.27 | 0.02 | 0.05 |
| Pine Road · Morning | 3.94 | 0.22 | 1.85 | 0.11 | 1.32 | 0.32 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.46 | 0.21 | 2.12 | 0.12 | 0.51 | 0.36 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.79 | 0.29 | 1.96 | 0.14 | 0.73 | 0.47 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.8 | 16.7 / 18.0 | 119 | 1.24M | 3.29 / 12.77 | 341.4 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 59.9 | 16.7 / 18.0 | 253 | 1.55M | 3.65 / 11.05 | 357.4 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.6 | 222 | 1.60M | 3.81 / 10.23 | 367.4 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.1 | 16.6 / 17.8 | 222 | 1.60M | 4.30 / 10.12 | 372.5 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.9 | 226 | 1.60M | 4.20 / 10.98 | 354.8 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 228 | 1.66M | 3.77 / 11.89 | 372.3 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.5 | 154 | 1.13M | 3.58 / 10.75 | 377.6 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.9 | 75 | 0.62M | 4.43 / 7.61 | 355.6 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.6 / 18.4 | 47 | 0.43M | 5.47 / 5.12 | 361.3 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.2 | 84 | 0.81M | 4.30 / 10.49 | 377.9 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.2 | 16.6 / 17.8 | 106 | 0.97M | 3.31 / 9.86 | 378.2 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 18.5 | 62 | 0.51M | 3.04 / 6.72 | 373.5 | PASS | `shots/view-lighthouse.jpg` | 0 |
