# Aurelia Expansion Benchmark — Stage D3

- **Timestamp:** 2026-12-29T10:41:22.416Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D2 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.62 s | +0.39 s |
| Full world ready (`fade-out`) | 2.41 s | -0.11 s ✓ |
| Initial JS Heap | 469.4 MB | +5.60 MB |
| Peak JS Heap | 469.4 MB | +5.60 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.2 / 20.6 | 0 | 282 / 300 | 1.86M | 4.06 / 11.65 | 391.4 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.3 / 18.1 | 0 | 281 / 295 | 1.90M | 4.25 / 11.93 | 383.7 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.3 / 19.4 | 0 | 286 / 301 | 1.88M | 4.35 / 12.44 | 397.8 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / -1 ✓ |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.2 | 0 | 199 / 203 | 1.52M | 3.95 / 11.81 | 404.8 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.9 / 19.6 | 0 | 172 / 188 | 1.14M | 3.55 / 10.52 | 396.2 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.5 | 0 | 93 / 96 | 0.77M | 3.88 / 10.54 | 388.5 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.06 | 0.18 | 2.29 | 0.15 | 1.04 | 0.26 | 0.03 | 0.05 |
| Town · Sunset | 4.25 | 0.19 | 2.37 | 0.15 | 1.13 | 0.26 | 0.03 | 0.06 |
| Town · Night | 4.35 | 0.20 | 2.57 | 0.13 | 1.05 | 0.27 | 0.03 | 0.05 |
| Pine Road · Morning | 3.95 | 0.21 | 1.90 | 0.10 | 1.31 | 0.30 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.55 | 0.22 | 2.19 | 0.13 | 0.52 | 0.34 | 0.02 | 0.06 |
| Coastal Highway · Morning | 3.88 | 0.30 | 2.07 | 0.16 | 0.70 | 0.46 | 0.02 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 18.6 | 112 | 1.13M | 3.26 / 12.39 | 355.0 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.1 | 16.6 / 17.3 | 247 | 1.44M | 3.48 / 10.65 | 363.0 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.3 | 217 | 1.50M | 4.00 / 8.87 | 374.7 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.1 | 16.6 / 17.4 | 217 | 1.50M | 4.44 / 9.52 | 373.3 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.2 | 221 | 1.50M | 3.86 / 9.24 | 375.4 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.4 | 224 | 1.61M | 3.84 / 13.15 | 382.7 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.8 | 16.7 / 17.7 | 149 | 1.08M | 4.11 / 10.61 | 378.1 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 18.0 | 73 | 0.62M | 4.43 / 10.41 | 372.7 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.8 | 47 | 0.47M | 5.18 / 5.29 | 371.1 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.4 | 84 | 0.87M | 4.28 / 8.28 | 380.1 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.1 | 16.6 / 17.7 | 102 | 0.95M | 3.69 / 10.91 | 373.8 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 18.2 | 61 | 0.51M | 4.76 / 7.11 | 387.1 | PASS | `shots/view-lighthouse.jpg` | 0 |
