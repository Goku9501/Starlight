# Aurelia Expansion Benchmark — Stage T1

- **Timestamp:** 2026-12-28T18:52:38.562Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs F4 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.25 s | -1.02 s ✓ |
| Full world ready (`fade-out`) | 2.54 s | -1.04 s ✓ |
| Initial JS Heap | 464.2 MB | +108.19 MB |
| Peak JS Heap | 464.2 MB | +55.45 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs F4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.3 | 0 | 282 / 299 | 1.86M | 4.35 / 11.25 | 388.1 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.6 / 18.6 | 0 | 280 / 295 | 1.90M | 4.40 / 11.66 | 383.7 | 1920×1080→1920×1080 | PASS | -0.01 fps / -1 ✓ |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.6 | 0 | 286 / 301 | 1.88M | 4.40 / 11.70 | 396.7 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.6 | 0 | 199 / 202 | 1.52M | 3.97 / 11.84 | 404.0 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.1 | 0 | 172 / 188 | 1.14M | 3.45 / 10.91 | 407.2 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.1 / 19.2 | 0 | 93 / 96 | 0.77M | 3.72 / 10.30 | 412.6 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.35 | 0.19 | 2.30 | 0.16 | 1.26 | 0.29 | 0.03 | 0.06 |
| Town · Sunset | 4.40 | 0.18 | 2.31 | 0.15 | 1.33 | 0.29 | 0.03 | 0.05 |
| Town · Night | 4.40 | 0.19 | 2.41 | 0.13 | 1.22 | 0.31 | 0.03 | 0.06 |
| Pine Road · Morning | 3.97 | 0.20 | 1.79 | 0.09 | 1.41 | 0.34 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.45 | 0.31 | 1.95 | 0.13 | 0.53 | 0.36 | 0.02 | 0.08 |
| Coastal Highway · Morning | 3.72 | 0.31 | 1.83 | 0.17 | 0.70 | 0.48 | 0.03 | 0.10 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs F4 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.1 | 16.6 / 17.9 | 112 | 1.13M | 2.96 / 11.97 | 356.4 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.7 | 247 | 1.44M | 3.43 / 12.33 | 371.8 | PASS | `shots/view-harbor.jpg` | +1 |
| Old Town (Morning) | 59.9 | 16.7 / 17.7 | 217 | 1.50M | 3.86 / 10.70 | 390.8 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.9 | 217 | 1.50M | 4.10 / 10.83 | 371.7 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 17.9 | 221 | 1.50M | 3.72 / 9.96 | 376.1 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 224 | 1.61M | 3.74 / 11.81 | 393.3 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 60.0 | 16.7 / 18.1 | 149 | 1.08M | 3.75 / 12.05 | 370.7 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 18.2 | 73 | 0.62M | 3.47 / 10.24 | 374.8 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.1 | 16.6 / 18.0 | 47 | 0.47M | 2.86 / 5.24 | 380.9 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.1 | 16.6 / 17.7 | 84 | 0.87M | 2.82 / 7.23 | 372.9 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 18.3 | 102 | 0.95M | 2.48 / 10.53 | 373.2 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.1 | 16.6 / 17.8 | 61 | 0.51M | 2.57 / 7.56 | 394.4 | PASS | `shots/view-lighthouse.jpg` | 0 |
