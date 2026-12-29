# Aurelia Expansion Benchmark — Stage D9

- **Timestamp:** 2026-12-29T12:28:29.590Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D8 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.65 s | -0.01 s ✓ |
| Full world ready (`fade-out`) | 2.45 s | -0.02 s ✓ |
| Initial JS Heap | 468.2 MB | -0.13 MB ✓ |
| Peak JS Heap | 468.2 MB | -0.13 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 20.4 | 0 | 282 / 300 | 1.86M | 4.42 / 11.75 | 384.1 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.3 | 0 | 281 / 297 | 1.90M | 4.41 / 11.71 | 390.0 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.5 | 0 | 287 / 302 | 1.88M | 4.42 / 12.21 | 402.8 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.1 | 0 | 199 / 203 | 1.52M | 4.00 / 12.35 | 405.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.4 | 0 | 172 / 188 | 1.14M | 3.54 / 10.77 | 409.3 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.7 / 18.5 | 0 | 93 / 96 | 0.77M | 4.00 / 11.37 | 412.7 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.42 | 0.20 | 2.42 | 0.16 | 1.18 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.41 | 0.20 | 2.40 | 0.15 | 1.21 | 0.30 | 0.03 | 0.05 |
| Town · Night | 4.42 | 0.20 | 2.53 | 0.14 | 1.11 | 0.29 | 0.02 | 0.06 |
| Pine Road · Morning | 4.00 | 0.21 | 1.87 | 0.10 | 1.33 | 0.34 | 0.02 | 0.06 |
| Mountain Ridge · Sunset | 3.54 | 0.20 | 2.19 | 0.12 | 0.51 | 0.37 | 0.01 | 0.07 |
| Coastal Highway · Morning | 4.00 | 0.31 | 2.08 | 0.15 | 0.76 | 0.51 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 19.2 | 112 | 1.13M | 3.11 / 11.69 | 354.1 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.8 | 247 | 1.44M | 3.62 / 12.39 | 369.0 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.4 | 217 | 1.50M | 4.16 / 11.72 | 383.3 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.9 | 217 | 1.50M | 4.00 / 10.01 | 391.0 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 17.9 | 221 | 1.50M | 4.24 / 12.21 | 372.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 18.0 | 224 | 1.61M | 4.08 / 9.77 | 389.9 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.7 | 16.8 / 17.8 | 149 | 1.08M | 4.21 / 10.27 | 395.2 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.1 | 16.6 / 18.5 | 73 | 0.62M | 4.47 / 11.15 | 371.2 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.1 | 16.6 / 17.8 | 47 | 0.47M | 4.07 / 5.30 | 377.8 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.1 | 84 | 0.87M | 3.90 / 9.69 | 394.5 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 18.4 | 102 | 0.95M | 3.71 / 8.90 | 394.9 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.7 | 16.8 / 18.3 | 61 | 0.51M | 5.33 / 9.07 | 389.0 | PASS | `shots/view-lighthouse.jpg` | 0 |
