# Aurelia | Repair and verification report

The [original review](README.md) covers the earlier build. The current scene uses **84 active GLBs, 1,310 static placements, 18 residents, four road vehicles and four boats**. The HUD counts those 1,336 placements separately from procedural scenery and the tram.

[World measurements](verified/world-results.txt) · [Mesh checks](verified/mesh-results.txt) · [Walk cycles](verified/walk-results.txt) · [Render counters](verified/render.json) · [Map](verified/map.jpg)

## Crossings, movement and terrain

![Continuous causeway with piers between both landings](verified/causeway.jpg)

| Audit item | Repair | Evidence |
|---|---|---|
| 01 · Causeway | Ten rotated spans meet at supported joints. A path and steps connect the island landing. | All nine socket gaps are below 1 mm. The island deck meets grade. The mainland deck meets the road surface, 14 cm above the terrain beneath it. [Lighthouse](verified/lighthouse.jpg) |
| 02 · Tram | A straight, supported line uses 27 matched rail modules and a new glazed car. The towers and pedestrian bridges sit clear of the tracks. | Zero socket gaps or centerline hits. Five parallel probes across the car width also cleared static obstacles over the line and both end overhangs. [Station](verified/station.jpg) |
| 03 · Roads | Nine roads share their profiles with the graded terrain. Four vehicles return through widened turning bays, slow for the bends and tilt with the road beneath the chassis. | All 10,874 centerline probes hit pavement. The separate left, center and right probes hit the assigned road through both directions and turns. No road center samples were buried or underwater. The switchback peak grade fell from 97.01% to 16.28%. [Valleys](verified/valleys.jpg) |
| 04 · Ferries | Moving boats use the entrance between the two beacon ends. Both moorings sit over a dredged pocket. | No sampled breakwater intersections. All 5,234 vertices per moored boat clear the seabed by at least 4.18 m at rest. [Harbor](verified/harbor.jpg) |
| 05 · Foundations | Footprint grading, level shelves and connecting approaches replace single-point placement on slopes. Camera aims now clear the ground. | The original 13 flagged building placements fell to zero under the same 1 m base-vertex threshold. [Observatory](verified/observatory.jpg) |
| 06 · Quay | Eight boardwalk tiles share one walking height. The captain patrols an extended apron clear of cargo bays. | Zero boardwalk joint gaps. The deck stands 60 cm above the apron. The captain can be picked in the close-up. [Promenade](verified/promenade.jpg) · [Captain](verified/C09.jpg) |
| 07 · Water | The river and carved bed share a spline. Stone walls contain the market canal. All seven salt basins have level floors. | All 454 river centers clear terrain. All 873 inland edge samples meet banks. The seven pan surfaces are 14 cm over their floors at each corner. [River](verified/river.jpg) · [Salt pans](verified/salt.jpg) |

The world test interpolates actual terrain triangles on a 400 × 400 grid. Inland river samples use water height above 0.20 m. At the mouth the river blends into the sea, where edge-to-seabed distances reach 6.75 m. The canal's unlined ground offsets range from −22 to +50 cm at its edges. Separate stone walls cover that transition. Road-plane error measures the left and right samples against the plane under the vehicle center. The largest observed difference was 4.6 cm on the quarry truck.

## Residents, mesh integrity and world art

![Harbor captain on the extended quay](verified/C09.jpg)

- **08 and 11 · Geometry.** Removed collapsed faces and corrected triangle ordering where face direction strongly opposed the supplied vertex normals. Retained single-sided rendering, skinning and UVs. The scan of 1,639,868 triangles found zero tiny or strongly opposed faces, missing UV0 attributes, invalid indices, non-unit normals outside 1% tolerance or weight sums outside 0.001. The original scan counted 17,537 tiny faces. Added character detail increased the total source triangle count.
- **09 · Character consistency.** C07–C18 gained facial details, garment seams and fasteners, shoulder and knee forms, cuffs, hands and shaped shoes. All residents switch to a lighter mesh at distance. The second group retains simpler stylized proportions than C01–C06. Compare the [grocer](verified/C05.jpg), [workshop resident](verified/C08.jpg) and [captain](verified/C09.jpg).
- **10 · Route contact.** The original torso test flagged 13 of 18 resident routes. It now flags zero. The separate clearance check samples the centers and sides of all 26 routes against terrain, asset meshes and built structures at intervals of at most 35 cm. No obstacle or unsupported resident sample was flagged. The support tolerance is 12.5 cm. Testing 80 poses per walk against a flat local floor gave a peak sole-height error of 2.544 mm across 1,440 poses.
- **12 · Planting.** Previously empty layers now contain 12 Old Town trees, 81 forest ground plants and 101 riverbank plants. No two static placements share an identical three-dimensional origin.
- **13 · Districts.** [Old Town](verified/oldtown.jpg) gains stepped street fronts, shade, stairs and courts. Two bridges connect [Oasis Market](verified/oasis.jpg). [Downtown](verified/downtown.jpg) has a raised basin, connected skybridges and a station approach. The [quarry](verified/quarry.jpg) gains a haul road, arched aqueduct and cable runs. [Solar Basin](verified/solar.jpg) gains a service lane and equipment. Stone plot edges frame the olive terraces. Rocky edges, gallery railings and a directional lamp distinguish the lighthouse. Distant terrain extends the horizon. Shore depth drives the shallow water and foam.

## Rendering and controls

### 14 · Render work

| View | Draw calls before → after | Triangles before → after | Triangle reduction |
|---|---:|---:|---:|
| [Overview](verified/overview.jpg) | 1,053 → 350 | 6,891,593 → 2,033,663 | 70.5% |
| [Harbor](verified/harbor.jpg) | 1,014 → 408 | 6,881,586 → 2,621,410 | 61.9% |
| [Oasis](verified/oasis.jpg) | 675 → 424 | 6,361,908 → 2,707,385 | 57.4% |
| [Market close-up](verified/market-close.jpg) | 618 → 333 | 6,008,538 → 2,566,337 | 57.3% |
| [Lighthouse](verified/lighthouse.jpg) | 137 → 77 | 1,744,514 → 533,512 | 69.4% |

These are Three.js main-render counters for representative 1280 × 800 views. Camera framing and scenery changed during the repair. The viewer now selects individual visible instances, uses lower-detail meshes at distance and limits shadow casting. The uncropped static placement total rose from 5.74 million to 9.37 million triangles as structures and vegetation were added. Frame rate, memory and shadow cost still need measurement on target hardware.

### 15–17 · Navigation, lighting and viewer behavior

- Both maps use the 1 km scene footprint. The full map passed a lighthouse click within 2 m. The minimap passed a downtown click within 6 m. All 11 preset buttons selected their intended coordinates.
- The sky and sea use the renderer's output conversion. Lighting, street lamps and lighthouse visibility respond to time of day. Compare the same harbor camera at [dawn](verified/dawn.jpg), [golden hour](verified/golden.jpg) and [dusk](verified/dusk.jpg).
- The [desktop HUD](verified/hud.jpg) and minimap have separate space. Browser checks also measured the layout at 390 × 844. The camera floor, pause and resume, all 18 follow controls, and inspector picks for C05 and C09 passed. The inspector now considers occluding geometry and instance scale.
- The normal load reported all 84 models without browser errors. A separate run deliberately blocked C01. The HUD reported one failure and 17 residents, and the missing follow button was disabled. The [project README](../README.md) now covers setup, inventory and tests.

## Reproduction and limits

Run `npm test` for the asset, world and animation checks. Run `npm run test:browser` after installing the Playwright Chromium headless shell. The browser test serves the app locally, lets it render, then steps frames and positions cameras through test-only hooks. It saves the presets, close-ups and counters under [verified](verified/).

Geometry probes check sampled static clearance. They do not simulate every moving-body interaction, wheel suspension or limb position. The face test checks alignment with supplied normals, and UV checks cover attribute presence. The browser run used headless Chromium with software WebGL. The narrow viewport test covers layout only. No physical phone, target GPU or other browser was tested.
