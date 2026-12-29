# Aurelia Expansion Benchmark — Stage D12

- **Timestamp:** 2026-12-29T13:05:49.695Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D11 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.63 s | -0.02 s ✓ |
| Full world ready (`fade-out`) | 2.41 s | -0.03 s ✓ |
| Initial JS Heap | 484.8 MB | +26.68 MB |
| Peak JS Heap | 484.8 MB | +26.68 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D11 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.9 | 0 | 282 / 300 | 1.86M | 4.26 / 11.32 | 392.4 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 281 / 297 | 1.90M | 4.40 / 11.46 | 392.1 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.6 / 18.3 | 0 | 287 / 302 | 1.88M | 4.38 / 12.15 | 407.1 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.9 | 0 | 199 / 203 | 1.52M | 3.92 / 11.81 | 386.6 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.6 / 19.8 | 0 | 172 / 195 | 1.14M | 3.46 / 11.07 | 391.8 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.3 | 0 | 93 / 96 | 0.77M | 3.88 / 11.07 | 399.0 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.26 | 0.19 | 2.36 | 0.16 | 1.12 | 0.28 | 0.03 | 0.06 |
| Town · Sunset | 4.40 | 0.20 | 2.42 | 0.15 | 1.19 | 0.31 | 0.03 | 0.05 |
| Town · Night | 4.38 | 0.20 | 2.52 | 0.13 | 1.09 | 0.31 | 0.02 | 0.05 |
| Pine Road · Morning | 3.92 | 0.21 | 1.84 | 0.10 | 1.31 | 0.34 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.46 | 0.19 | 2.13 | 0.12 | 0.51 | 0.37 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.88 | 0.31 | 1.94 | 0.14 | 0.77 | 0.51 | 0.03 | 0.08 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D11 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.2 | 16.6 / 17.8 | 112 | 1.13M | 3.56 / 11.23 | 354.0 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.6 | 247 | 1.44M | 3.59 / 8.74 | 369.4 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.6 / 17.2 | 217 | 1.50M | 4.16 / 10.70 | 383.3 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.7 | 217 | 1.50M | 4.11 / 10.65 | 366.0 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.4 | 221 | 1.50M | 4.08 / 9.59 | 374.2 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.3 | 224 | 1.61M | 4.20 / 13.08 | 393.8 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.7 | 149 | 1.08M | 4.52 / 8.94 | 372.8 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 18.8 | 73 | 0.62M | 4.48 / 11.93 | 375.0 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 18.1 | 47 | 0.47M | 4.77 / 7.07 | 381.0 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.7 / 18.3 | 84 | 0.87M | 4.40 / 7.85 | 372.1 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 18.2 | 102 | 0.95M | 4.17 / 7.76 | 372.0 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.9 | 16.7 / 18.1 | 61 | 0.51M | 5.14 / 9.52 | 392.6 | PASS | `shots/view-lighthouse.jpg` | 0 |
