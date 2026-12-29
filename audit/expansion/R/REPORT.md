# Aurelia Expansion Benchmark — Stage R

- **Timestamp:** 2026-12-29T13:20:34.006Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D12 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.67 s | +0.04 s |
| Full world ready (`fade-out`) | 2.47 s | +0.05 s |
| Initial JS Heap | 490.7 MB | +5.88 MB |
| Peak JS Heap | 490.7 MB | +5.88 MB |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.7 / 20.9 | 0 | 282 / 300 | 1.86M | 4.34 / 11.92 | 386.6 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.7 / 19.0 | 0 | 281 / 297 | 1.90M | 4.15 / 12.00 | 394.4 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.7 / 18.3 | 0 | 288 / 302 | 1.88M | 4.13 / 12.03 | 405.2 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / +1 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.6 / 18.9 | 0 | 199 / 203 | 1.52M | 3.86 / 12.09 | 400.5 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.8 / 19.7 | 0 | 172 / 188 | 1.14M | 3.57 / 10.78 | 407.0 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.9 / 19.4 | 0 | 93 / 96 | 0.77M | 3.34 / 10.88 | 408.9 | 1920×1080→1920×1080 | PASS | +0.02 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.34 | 0.21 | 2.41 | 0.16 | 1.09 | 0.29 | 0.03 | 0.07 |
| Town · Sunset | 4.15 | 0.20 | 2.29 | 0.15 | 1.07 | 0.27 | 0.03 | 0.05 |
| Town · Night | 4.13 | 0.19 | 2.41 | 0.14 | 0.97 | 0.27 | 0.02 | 0.05 |
| Pine Road · Morning | 3.86 | 0.21 | 1.84 | 0.10 | 1.27 | 0.31 | 0.01 | 0.05 |
| Mountain Ridge · Sunset | 3.57 | 0.21 | 2.12 | 0.13 | 0.56 | 0.37 | 0.02 | 0.07 |
| Coastal Highway · Morning | 3.34 | 0.22 | 1.83 | 0.13 | 0.57 | 0.41 | 0.02 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.1 | 16.6 / 18.5 | 112 | 1.13M | 3.15 / 9.72 | 353.9 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.6 | 247 | 1.44M | 3.60 / 12.07 | 369.3 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.7 | 217 | 1.50M | 4.06 / 11.73 | 383.6 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.1 | 16.6 / 17.7 | 217 | 1.50M | 4.10 / 9.06 | 391.3 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 17.7 | 221 | 1.50M | 4.17 / 11.88 | 372.6 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 224 | 1.61M | 4.08 / 10.88 | 390.1 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 60.0 | 16.7 / 17.6 | 149 | 1.08M | 3.64 / 12.07 | 395.4 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 59.9 | 16.7 / 18.2 | 73 | 0.62M | 4.40 / 10.44 | 371.7 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 60.0 | 16.7 / 18.3 | 47 | 0.47M | 5.34 / 5.70 | 378.4 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.2 | 16.6 / 17.8 | 84 | 0.87M | 2.66 / 5.31 | 394.3 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 17.8 | 102 | 0.95M | 3.34 / 10.85 | 393.8 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 60.0 | 16.7 / 18.3 | 61 | 0.51M | 2.01 / 8.59 | 389.3 | PASS | `shots/view-lighthouse.jpg` | 0 |
