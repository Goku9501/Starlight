# Aurelia Expansion Benchmark — Stage D4

- **Timestamp:** 2026-12-29T11:01:22.274Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D3 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.63 s | +0.01 s |
| Full world ready (`fade-out`) | 2.44 s | +0.02 s |
| Initial JS Heap | 457.4 MB | -12.02 MB ✓ |
| Peak JS Heap | 457.4 MB | -12.02 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 19.3 | 0 | 282 / 300 | 1.86M | 4.26 / 12.03 | 385.7 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 18.8 | 0 | 281 / 297 | 1.90M | 4.20 / 12.10 | 401.8 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.7 / 18.3 | 0 | 288 / 302 | 1.88M | 4.35 / 12.05 | 386.5 | 1920×1080→1920×1080 | PASS | -0.02 fps / +2 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.9 / 20.8 | 0 | 199 / 203 | 1.52M | 3.80 / 11.71 | 384.3 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.9 / 19.2 | 0 | 172 / 188 | 1.14M | 3.45 / 11.27 | 397.4 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 18.1 / 19.2 | 0 | 93 / 96 | 0.77M | 3.64 / 11.35 | 412.8 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.26 | 0.22 | 2.34 | 0.16 | 1.12 | 0.26 | 0.03 | 0.06 |
| Town · Sunset | 4.20 | 0.19 | 2.32 | 0.15 | 1.12 | 0.26 | 0.02 | 0.06 |
| Town · Night | 4.35 | 0.20 | 2.50 | 0.14 | 1.10 | 0.27 | 0.02 | 0.05 |
| Pine Road · Morning | 3.80 | 0.20 | 1.82 | 0.11 | 1.24 | 0.29 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.45 | 0.20 | 2.16 | 0.12 | 0.52 | 0.31 | 0.02 | 0.05 |
| Coastal Highway · Morning | 3.64 | 0.27 | 1.97 | 0.14 | 0.67 | 0.41 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.1 | 16.6 / 17.9 | 112 | 1.13M | 2.54 / 12.05 | 353.7 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.8 | 247 | 1.44M | 3.28 / 9.36 | 361.6 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 18.0 | 217 | 1.50M | 3.96 / 9.01 | 374.6 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.8 | 217 | 1.50M | 4.29 / 9.43 | 374.8 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 18.1 | 221 | 1.50M | 4.18 / 10.51 | 377.2 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 224 | 1.61M | 3.88 / 9.28 | 388.4 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 60.0 | 16.7 / 17.8 | 149 | 1.08M | 4.61 / 11.05 | 386.5 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 18.0 | 73 | 0.62M | 4.46 / 10.45 | 381.5 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.6 / 17.7 | 47 | 0.47M | 5.43 / 5.30 | 379.3 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 17.8 | 84 | 0.87M | 3.00 / 8.74 | 388.9 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 59.8 | 16.7 / 18.2 | 102 | 0.95M | 4.98 / 9.46 | 382.7 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.7 / 18.1 | 61 | 0.51M | 5.84 / 9.60 | 396.0 | PASS | `shots/view-lighthouse.jpg` | 0 |
