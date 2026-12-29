# Aurelia Expansion Benchmark — Stage D4

- **Timestamp:** 2026-12-29T10:52:23.464Z
- **Hardware / OS:** darwin (arm64), 10 CPUs
- **GPU Renderer:** `ANGLE (Apple, ANGLE Metal Renderer: Apple M5, Unspecified Version)` (timer query: yes)
- **Viewport / Quality:** 1280×720 @ DPR 2 · Quality `high` · Auto-res `on` · Buffer `1920×1080`
- **Budgets:** Target **≥ 60 fps**, Floor **≥ 30 fps** (0 frames > 33.33 ms), **≤ 450 draws**, **≤ 2.2M triangles**

## Boot & Memory

| Metric | Value | vs D3 |
| --- | ---: | ---: |
| Harbor playable (`spawn-ready`) | 1.67 s | +0.05 s |
| Full world ready (`fade-out`) | 2.49 s | +0.07 s |
| Initial JS Heap | 456.3 MB | -13.03 MB ✓ |
| Peak JS Heap | 456.3 MB | -13.03 MB ✓ |
| GPU Geometries / Textures | 117 / 6 | 0 / 0 |

## Live Driving Performance (6 meter windows each)

| Route | FPS | Min Meter | Mean / p95 / Worst ms | >33.3ms | Draws (mean/max) | Tris (M) | CPU / GPU ms | Heap MB | Buffer | Status | Δ FPS / Δ Draws vs D3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Town · Morning | 60.0 | 60 | 16.7 / 17.3 / 20.7 | 0 | 282 / 299 | 1.86M | 4.24 / 11.83 | 386.3 | 1920×1080→1920×1080 | PASS | 0 fps / 0 |
| Town · Sunset | 60.0 | 60 | 16.7 / 17.2 / 17.9 | 0 | 281 / 296 | 1.90M | 4.27 / 12.08 | 396.0 | 1920×1080→1920×1080 | PASS | +0.04 fps ✓ / 0 |
| Town · Night | 60.0 | 60 | 16.7 / 17.3 / 18.4 | 0 | 287 / 302 | 1.88M | 4.34 / 12.17 | 384.9 | 1920×1080→1920×1080 | PASS | -0.01 fps / +1 |
| Pine Road · Morning | 60.0 | 60 | 16.7 / 17.3 / 18.5 | 0 | 199 / 203 | 1.52M | 3.91 / 11.99 | 406.0 | 1920×1080→1920×1080 | PASS | -0.01 fps / 0 |
| Mountain Ridge · Sunset | 60.0 | 60 | 16.7 / 17.5 / 18.6 | 0 | 172 / 188 | 1.14M | 3.13 / 10.28 | 387.2 | 1920×1080→1920×1080 | PASS | +0.01 fps ✓ / 0 |
| Coastal Highway · Morning | 60.0 | 60 | 16.7 / 17.5 / 18.4 | 0 | 93 / 96 | 0.77M | 2.96 / 11.26 | 394.0 | 1920×1080→1920×1080 | PASS | -0.02 fps / 0 |

### Driving CPU Stage Breakdown (mean ms/frame)

| Route | Total CPU | Visibility | Submit | Vehicles | Citizens | Traffic | Camera/Lights | HUD/Audio |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Town · Morning | 4.24 | 0.20 | 2.34 | 0.15 | 1.10 | 0.27 | 0.03 | 0.06 |
| Town · Sunset | 4.27 | 0.20 | 2.37 | 0.14 | 1.14 | 0.26 | 0.03 | 0.06 |
| Town · Night | 4.34 | 0.21 | 2.52 | 0.14 | 1.06 | 0.27 | 0.02 | 0.06 |
| Pine Road · Morning | 3.91 | 0.20 | 1.82 | 0.10 | 1.32 | 0.33 | 0.02 | 0.05 |
| Mountain Ridge · Sunset | 3.13 | 0.19 | 1.94 | 0.11 | 0.44 | 0.31 | 0.01 | 0.05 |
| Coastal Highway · Morning | 2.96 | 0.18 | 1.70 | 0.10 | 0.47 | 0.35 | 0.02 | 0.06 |

## Fixed Camera Views (12 Sectors / Times of Day)

| View | FPS | Mean / p95 ms | Draws | Tris (M) | CPU / GPU ms | Heap MB | Status | Shot | Δ Draws vs D3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- | ---: |
| 1km Overview (Morning) | 60.0 | 16.7 / 17.4 | 112 | 1.13M | 2.31 / 12.57 | 354.2 | PASS | `shots/view-overview.jpg` | 0 |
| Turquoise Harbor (Morning) | 60.0 | 16.7 / 17.3 | 247 | 1.44M | 3.09 / 8.84 | 369.4 | PASS | `shots/view-harbor.jpg` | 0 |
| Old Town (Morning) | 59.9 | 16.7 / 17.3 | 217 | 1.50M | 4.01 / 10.04 | 383.1 | PASS | `shots/view-oldtown-day.jpg` | 0 |
| Old Town (Sunset) | 60.0 | 16.7 / 17.2 | 217 | 1.50M | 3.58 / 7.50 | 389.4 | PASS | `shots/view-oldtown-sunset.jpg` | 0 |
| Old Town (Night) | 60.0 | 16.7 / 18.1 | 221 | 1.50M | 4.31 / 9.23 | 372.3 | PASS | `shots/view-oldtown-night.jpg` | 0 |
| Oasis Market (Morning) | 60.0 | 16.7 / 17.9 | 224 | 1.61M | 3.84 / 9.12 | 389.7 | PASS | `shots/view-oasis.jpg` | 0 |
| Downtown Core (Morning) | 59.7 | 16.7 / 17.6 | 149 | 1.08M | 4.17 / 11.85 | 395.1 | PASS | `shots/view-downtown.jpg` | 0 |
| Red-Rock Quarry (Morning) | 60.0 | 16.7 / 17.8 | 73 | 0.62M | 4.78 / 8.63 | 371.2 | PASS | `shots/view-quarry.jpg` | 0 |
| Observatory Peak (Sunset) | 59.9 | 16.7 / 17.7 | 47 | 0.47M | 5.10 / 3.78 | 377.0 | PASS | `shots/view-observatory.jpg` | 0 |
| Olive Valleys (Morning) | 59.9 | 16.7 / 18.1 | 84 | 0.87M | 5.08 / 11.51 | 393.5 | PASS | `shots/view-valleys.jpg` | 0 |
| Salt & Wind Coast (Morning) | 60.0 | 16.7 / 17.9 | 102 | 0.95M | 4.81 / 12.37 | 393.3 | PASS | `shots/view-saltwind.jpg` | 0 |
| Lighthouse Isle (Morning) | 59.8 | 16.7 / 18.5 | 61 | 0.51M | 5.60 / 10.24 | 389.1 | PASS | `shots/view-lighthouse.jpg` | 0 |
