# Aurelia Expansion Benchmark — Stage F1

- **Timestamp:** 2026-12-28T17:26:59.627Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F0.5 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.33 s | +0.01 s |
| Full world ready (`fade-out`) | 2.66 s | -0.02 s ✓ |
| Initial JS Heap | 440.8 MB | -2.19 MB ✓ |
| Peak JS Heap | 440.8 MB | -2.19 MB ✓ |
| GPU Geometries / Textures | 124 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F0.5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 18.4 | 0 | 288 / 304 | 1.94M | 4.00 / 11.93 | 377.8 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 286 / 301 | 1.93M | 4.30 / 11.21 | 381.6 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.9 / 21.9 | 0 | 293 / 307 | 1.92M | 3.98 / 11.37 | 382.5 | 1920×1080→1920×1080 | PASS | -0.03 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.6 / 21.4 | 0 | 204 / 208 | 1.57M | 3.82 / 12.10 | 383.2 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.9 / 19.8 | 0 | 178 / 193 | 1.25M | 3.52 / 11.13 | 372.5 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.3 / 19.5 | 0 | 95 / 98 | 0.76M | 3.93 / 10.99 | 384.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.00 | 0.14 | 2.29 | 0.16 | 1.01 | 0.25 | 0.03 | 0.06 |
| Town · Sunset | 4.30 | 0.13 | 2.44 | 0.15 | 1.15 | 0.28 | 0.02 | 0.06 |
| Town · Night | 3.98 | 0.13 | 2.26 | 0.13 | 1.04 | 0.28 | 0.02 | 0.05 |
| Pine Road · Morning | 3.82 | 0.16 | 1.87 | 0.11 | 1.22 | 0.33 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.52 | 0.15 | 2.12 | 0.12 | 0.62 | 0.37 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.93 | 0.26 | 2.01 | 0.14 | 0.81 | 0.51 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F0.5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.9 | 16.7 / 17.6 | 119 | 1.24M | 1.85 / 12.35 | 340.1 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.1 | 16.6 / 17.6 | 253 | 1.55M | 3.14 / 9.89 | 355.3 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.8 | 16.7 / 18.3 | 222 | 1.60M | 3.37 / 9.91 | 372.4 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.7 | 222 | 1.60M | 3.90 / 9.93 | 360.5 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.5 | 226 | 1.60M | 3.99 / 12.42 | 375.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.8 | 228 | 1.66M | 3.01 / 10.40 | 376.2 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.8 | 16.7 / 18.1 | 154 | 1.13M | 3.87 / 11.08 | 363.9 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.7 | 75 | 0.62M | 3.99 / 8.63 | 376.0 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.9 | 47 | 0.43M | 4.04 / 5.26 | 357.5 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.5 | 84 | 0.81M | 4.08 / 7.13 | 373.8 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.3 | 16.6 / 17.8 | 106 | 0.97M | 3.38 / 11.62 | 373.9 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.1 | 16.6 / 17.3 | 62 | 0.51M | 2.60 / 9.06 | 368.7 | PASS | `shots/view-lighthouse.jpg` | 0 |
