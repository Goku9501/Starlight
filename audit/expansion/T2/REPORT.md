# Aurelia Expansion Benchmark — Stage T2

- **Timestamp:** 2026-12-28T19:06:01.655Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs T1 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.66 s | +0.41 s |
| Full world ready (`fade-out`) | 2.44 s | -0.10 s ✓ |
| Initial JS Heap | 456.2 MB | -7.98 MB ✓ |
| Peak JS Heap | 456.2 MB | -7.98 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs T1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.8 | 0 | 282 / 300 | 1.86M | 4.34 / 12.30 | 382.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.5 / 18.9 | 0 | 281 / 297 | 1.90M | 4.41 / 12.30 | 388.0 | 1920×1080→1920×1080 | PASS | -0.02 fps / +1 |
| Town · Night | 60.0 | 60 | 16.7 / 17.3 / 18.6 | 0 | 287 / 302 | 1.88M | 4.37 / 12.32 | 406.9 | 1920×1080→1920×1080 | PASS | 0 fps / +1 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.4 / 18.3 | 0 | 199 / 202 | 1.52M | 3.90 / 12.12 | 388.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.3 / 19.4 | 0 | 172 / 188 | 1.14M | 3.56 / 10.97 | 390.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 18.8 | 0 | 93 / 96 | 0.77M | 3.97 / 11.63 | 396.1 | 1920×1080→1920×1080 | PASS | +0.03 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.34 | 0.20 | 2.43 | 0.16 | 1.09 | 0.30 | 0.03 | 0.06 |
| Town · Sunset | 4.41 | 0.19 | 2.45 | 0.15 | 1.16 | 0.30 | 0.03 | 0.06 |
| Town · Night | 4.37 | 0.20 | 2.54 | 0.13 | 1.06 | 0.30 | 0.02 | 0.05 |
| Pine Road · Morning | 3.90 | 0.21 | 1.86 | 0.10 | 1.26 | 0.35 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.56 | 0.20 | 2.20 | 0.12 | 0.51 | 0.39 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.97 | 0.29 | 2.07 | 0.14 | 0.75 | 0.52 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs T1 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.1 | 16.6 / 18.1 | 112 | 1.13M | 3.44 / 11.82 | 353.6 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.5 | 247 | 1.44M | 3.58 / 11.31 | 368.9 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.4 | 217 | 1.50M | 4.10 / 10.15 | 383.2 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.5 | 217 | 1.50M | 4.15 / 11.74 | 391.1 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 17.2 | 221 | 1.50M | 3.68 / 10.77 | 372.2 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.4 | 224 | 1.61M | 4.22 / 10.04 | 389.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.8 | 16.7 / 17.7 | 149 | 1.08M | 4.63 / 12.35 | 395.1 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.7 | 73 | 0.62M | 4.82 / 8.79 | 371.2 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.9 | 47 | 0.47M | 5.09 / 6.87 | 377.0 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.8 | 16.7 / 18.2 | 84 | 0.87M | 4.74 / 8.07 | 393.5 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 18.0 | 102 | 0.95M | 4.69 / 9.52 | 394.5 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.6 / 18.6 | 61 | 0.51M | 5.61 / 6.67 | 389.1 | PASS | `shots/view-lighthouse.jpg` | 0 |
