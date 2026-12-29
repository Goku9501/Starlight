# Aurelia Expansion Benchmark — Stage D10

- **Timestamp:** 2026-12-29T12:43:58.052Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D9 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.62 s | -0.03 s ✓ |
| Full world ready (`fade-out`) | 2.42 s | -0.03 s ✓ |
| Initial JS Heap | 470.0 MB | +1.80 MB |
| Peak JS Heap | 470.0 MB | +1.80 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.2 | 0 | 282 / 300 | 1.86M | 4.38 / 12.08 | 400.3 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.3 / 18.3 | 0 | 280 / 295 | 1.90M | 4.41 / 11.75 | 394.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / -1 ✓ |
| Town · Night | 60.0 | 60 | 16.7 / 17.2 / 18.0 | 0 | 286 / 301 | 1.88M | 4.38 / 12.25 | 386.9 | 1920×1080→1920×1080 | PASS | 0 fps / -1 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.2 | 0 | 199 / 203 | 1.52M | 3.94 / 12.16 | 392.3 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.5 / 18.5 | 0 | 172 / 188 | 1.14M | 3.48 / 10.65 | 395.3 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.7 | 0 | 93 / 96 | 0.77M | 3.88 / 11.44 | 400.4 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.38 | 0.23 | 2.46 | 0.16 | 1.07 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.41 | 0.22 | 2.41 | 0.16 | 1.17 | 0.29 | 0.03 | 0.06 |
| Town · Night | 4.38 | 0.22 | 2.56 | 0.14 | 1.02 | 0.29 | 0.03 | 0.06 |
| Pine Road · Morning | 3.94 | 0.23 | 1.87 | 0.10 | 1.26 | 0.34 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.48 | 0.21 | 2.14 | 0.12 | 0.50 | 0.36 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.88 | 0.31 | 1.97 | 0.14 | 0.75 | 0.51 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D9 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 17.4 | 112 | 1.13M | 2.55 / 12.19 | 354.8 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.1 | 247 | 1.44M | 3.17 / 8.06 | 370.5 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.2 | 217 | 1.50M | 3.83 / 11.09 | 381.1 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.1 | 217 | 1.50M | 3.66 / 8.85 | 387.8 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.0 | 221 | 1.50M | 4.22 / 10.60 | 366.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.6 / 17.1 | 224 | 1.61M | 4.11 / 11.79 | 385.5 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.4 | 149 | 1.08M | 3.89 / 11.74 | 390.3 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 18.1 | 73 | 0.62M | 4.46 / 10.10 | 393.5 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 17.8 | 47 | 0.47M | 5.44 / 4.24 | 373.5 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.8 | 84 | 0.87M | 4.43 / 8.59 | 390.4 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 18.0 | 102 | 0.95M | 4.06 / 12.57 | 391.4 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 18.0 | 61 | 0.51M | 5.99 / 9.61 | 387.9 | PASS | `shots/view-lighthouse.jpg` | 0 |
