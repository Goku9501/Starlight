# Aurelia Expansion Benchmark — Stage R

- **Timestamp:** 2026-12-29T13:28:36.318Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D12 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.67 s | +0.04 s |
| Full world ready (`fade-out`) | 2.46 s | +0.04 s |
| Initial JS Heap | 474.6 MB | -10.17 MB ✓ |
| Peak JS Heap | 474.6 MB | -10.17 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.2 / 18.6 | 0 | 282 / 300 | 1.86M | 4.40 / 12.18 | 391.1 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.4 / 18.3 | 0 | 281 / 297 | 1.90M | 4.44 / 12.09 | 394.3 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.3 / 18.0 | 0 | 287 / 302 | 1.88M | 4.33 / 12.44 | 407.6 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.5 | 0 | 199 / 203 | 1.52M | 3.97 / 12.29 | 389.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.4 / 18.5 | 0 | 172 / 188 | 1.14M | 3.45 / 11.13 | 391.7 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.8 / 19.2 | 0 | 93 / 96 | 0.77M | 3.99 / 10.75 | 398.1 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.40 | 0.22 | 2.42 | 0.16 | 1.16 | 0.29 | 0.03 | 0.06 |
| Town · Sunset | 4.44 | 0.21 | 2.41 | 0.15 | 1.21 | 0.29 | 0.03 | 0.06 |
| Town · Night | 4.33 | 0.21 | 2.48 | 0.13 | 1.08 | 0.29 | 0.03 | 0.05 |
| Pine Road · Morning | 3.97 | 0.21 | 1.80 | 0.10 | 1.39 | 0.34 | 0.01 | 0.06 |
| Mountain Ridge · Sunset | 3.45 | 0.21 | 2.07 | 0.12 | 0.53 | 0.37 | 0.01 | 0.06 |
| Coastal Highway · Morning | 3.99 | 0.34 | 2.00 | 0.15 | 0.78 | 0.52 | 0.03 | 0.07 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D12 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 18.4 | 112 | 1.13M | 3.67 / 10.17 | 354.2 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.1 | 16.6 / 17.2 | 247 | 1.44M | 3.50 / 12.82 | 369.7 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 60.0 | 16.7 / 17.2 | 217 | 1.50M | 4.19 / 12.11 | 384.1 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.0 | 217 | 1.50M | 4.34 / 9.62 | 391.8 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.1 | 16.6 / 17.1 | 221 | 1.50M | 4.14 / 9.84 | 373.0 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.1 | 16.6 / 17.2 | 224 | 1.61M | 4.01 / 13.57 | 392.5 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.9 | 16.7 / 17.6 | 149 | 1.08M | 4.13 / 11.47 | 395.9 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.1 | 16.6 / 18.3 | 73 | 0.62M | 4.70 / 7.32 | 372.0 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.8 | 16.7 / 17.8 | 47 | 0.47M | 5.13 / 5.62 | 378.1 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 60.0 | 16.6 / 17.5 | 84 | 0.87M | 4.35 / 10.02 | 394.7 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 17.8 | 102 | 0.95M | 4.12 / 9.39 | 395.2 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 17.9 | 61 | 0.51M | 2.78 / 6.51 | 389.9 | PASS | `shots/view-lighthouse.jpg` | 0 |
