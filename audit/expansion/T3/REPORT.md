# Aurelia Expansion Benchmark — Stage T3

- **Timestamp:** 2026-12-28T19:26:12.546Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs T2 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.64 s | -0.02 s ✓ |
| Full world ready (`fade-out`) | 2.44 s | -0.01 s ✓ |
| Initial JS Heap | 468.3 MB | +12.07 MB |
| Peak JS Heap | 468.3 MB | +12.07 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs T2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.9 | 0 | 282 / 300 | 1.86M | 4.22 / 12.06 | 381.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.8 | 0 | 281 / 297 | 1.90M | 4.43 / 11.64 | 404.3 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.5 / 18.1 | 0 | 287 / 302 | 1.88M | 4.40 / 12.03 | 395.9 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.6 / 19.3 | 0 | 199 / 203 | 1.52M | 3.94 / 11.93 | 386.1 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 172 / 188 | 1.14M | 3.50 / 10.82 | 403.7 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.8 / 18.7 | 0 | 93 / 96 | 0.77M | 3.78 / 11.55 | 394.6 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.22 | 0.20 | 2.40 | 0.16 | 1.05 | 0.24 | 0.03 | 0.06 |
| Town · Sunset | 4.43 | 0.20 | 2.44 | 0.16 | 1.18 | 0.27 | 0.03 | 0.06 |
| Town · Night | 4.40 | 0.21 | 2.62 | 0.14 | 1.03 | 0.27 | 0.02 | 0.06 |
| Pine Road · Morning | 3.94 | 0.20 | 1.90 | 0.11 | 1.29 | 0.31 | 0.02 | 0.06 |
| Mountain Ridge · Sunset | 3.50 | 0.20 | 2.22 | 0.11 | 0.52 | 0.31 | 0.02 | 0.07 |
| Coastal Highway · Morning | 3.78 | 0.29 | 1.96 | 0.14 | 0.74 | 0.45 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs T2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 59.9 | 16.7 / 17.9 | 112 | 1.13M | 3.07 / 11.92 | 354.3 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.4 | 247 | 1.44M | 3.69 / 11.94 | 362.4 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.7 | 217 | 1.50M | 4.12 / 12.32 | 372.9 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.6 | 217 | 1.50M | 4.26 / 9.19 | 371.5 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 18.0 | 221 | 1.50M | 4.20 / 9.55 | 373.6 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.6 | 224 | 1.61M | 4.15 / 11.96 | 384.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.8 | 16.7 / 17.8 | 149 | 1.08M | 4.01 / 10.30 | 383.0 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 17.7 | 73 | 0.62M | 4.64 / 7.50 | 376.3 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 18.2 | 47 | 0.47M | 5.26 / 5.62 | 375.7 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.3 | 84 | 0.87M | 4.16 / 11.86 | 385.4 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.8 | 102 | 0.95M | 4.05 / 9.25 | 378.7 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 17.8 | 61 | 0.51M | 5.84 / 6.82 | 391.5 | PASS | `shots/view-lighthouse.jpg` | 0 |
