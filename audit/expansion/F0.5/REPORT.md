# Aurelia Expansion Benchmark — Stage F0.5

- **Timestamp:** 2026-12-28T17:04:58.065Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F0 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.32 s | +0.12 s |
| Full world ready (`fade-out`) | 2.68 s | +0.19 s |
| Initial JS Heap | 442.9 MB | +10.19 MB |
| Peak JS Heap | 442.9 MB | +10.19 MB |
| GPU Geometries / Textures | 124 / 6 | -308 ✓ / -50 ✓ |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 18.6 / 23.6 | 0 | 288 / 304 | 1.93M | 3.86 / 11.37 | 372.6 | 1920×1080→1920×1080 | PASS | +2.64 fps ✓ / -448 ✓ |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.4 / 18.7 | 0 | 286 / 301 | 1.94M | 4.47 / 11.85 | 367.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / -438 ✓ |
| Town · Night | 60.0 | 60 | 16.7 / 19.0 / 22.4 | 0 | 293 / 307 | 1.92M | 4.13 / 11.60 | 381.2 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -422 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 18.3 / 20.6 | 0 | 204 / 207 | 1.57M | 4.44 / 12.02 | 378.3 | 1920×1080→1920×1080 | PASS | +0.03 fps ✓ / -355 ✓ |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 18.2 / 20.6 | 0 | 178 / 193 | 1.25M | 4.27 / 11.24 | 372.8 | 1920×1080→1920×1080 | PASS | -0.01 fps / -407 ✓ |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.4 / 20.3 | 0 | 95 / 98 | 0.76M | 4.58 / 11.01 | 367.7 | 1920×1080→1920×1080 | PASS | 0 fps / -134 ✓ |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 3.86 | 0.13 | 1.91 | 0.14 | 1.28 | 0.28 | 0.02 | 0.04 |
| Town · Sunset | 4.47 | 0.15 | 2.39 | 0.15 | 1.35 | 0.28 | 0.02 | 0.05 |
| Town · Night | 4.13 | 0.13 | 2.04 | 0.12 | 1.40 | 0.32 | 0.02 | 0.04 |
| Pine Road · Morning | 4.44 | 0.19 | 1.80 | 0.10 | 1.78 | 0.43 | 0.01 | 0.06 |
| Mountain Ridge · Sunset | 4.27 | 0.17 | 2.40 | 0.15 | 0.79 | 0.57 | 0.02 | 0.07 |
| Coastal Highway · Morning | 4.58 | 0.21 | 2.14 | 0.17 | 1.04 | 0.82 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F0 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 18.5 | 119 | 1.24M | 2.82 / 11.27 | 339.2 | PASS | `shots/view-overview.jpg` | -467 ✓ |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.4 | 253 | 1.55M | 3.43 / 13.43 | 354.4 | PASS | `shots/view-harbor.jpg` | -610 ✓ |
| Old Town (Morning) | 59.9 | 16.7 / 17.7 | 222 | 1.60M | 4.38 / 12.06 | 365.1 | PASS | `shots/view-oldtown-day.jpg` | -430 ✓ |
| Old Town (Sunset) | 60.0 | 16.6 / 17.5 | 222 | 1.60M | 4.31 / 10.04 | 373.7 | PASS | `shots/view-oldtown-sunset.jpg` | -428 ✓ |
| Old Town (Night) | 60.1 | 16.6 / 18.2 | 226 | 1.60M | 4.28 / 10.12 | 354.3 | PASS | `shots/view-oldtown-night.jpg` | -422 ✓ |
| Oasis Market (Morning) | 60.0 | 16.7 / 18.3 | 228 | 1.66M | 3.76 / 11.89 | 370.9 | PASS | `shots/view-oasis.jpg` | -306 ✓ |
| Downtown Core (Morning) | 60.0 | 16.7 / 17.8 | 154 | 1.13M | 4.56 / 10.70 | 376.1 | PASS | `shots/view-downtown.jpg` | -235 ✓ |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.7 | 75 | 0.62M | 4.85 / 7.24 | 354.2 | PASS | `shots/view-quarry.jpg` | -145 ✓ |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 18.0 | 47 | 0.43M | 4.99 / 5.59 | 360.8 | PASS | `shots/view-observatory.jpg` | -47 ✓ |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.9 | 84 | 0.81M | 4.92 / 6.99 | 376.0 | PASS | `shots/view-valleys.jpg` | -81 ✓ |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.8 | 106 | 0.97M | 3.16 / 10.77 | 374.3 | PASS | `shots/view-saltwind.jpg` | -190 ✓ |
| Lighthouse Isle (Morning) | 59.7 | 16.7 / 17.6 | 62 | 0.51M | 3.35 / 6.15 | 369.1 | PASS | `shots/view-lighthouse.jpg` | -56 ✓ |
