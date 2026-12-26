# Aurelia | World design and 3D art audit

> **Original audit, before repairs.** See the [verified repair report](VERIFICATION.md) for current screenshots, measurements and regression tests. File locations and line numbers below refer to the original build.

**The first production pass should reconnect the world.** The terracotta roofs, teal transit line, cypress silhouettes and white lighthouse give Aurelia a readable palette. At pedestrian height the illusion breaks. Streets vanish under terrain, transit cuts through buildings, and settlements lack visible ways in. Adding detail now would leave those problems in place and increase render cost.

I inspected the current **1 km × 1 km** Three.js world, using the included sector illustration as art direction. All 84 GLBs loaded in Chromium. The scene places 933 static instances, 18 residents, four land vehicles and four boats. All 18 characters have a skin and a walk clip. The findings below describe this build. No game code or source assets were changed.

[Overview with HUD](evidence/hud.jpg) · [World measurements](world-results.txt) · [Mesh measurements](mesh-results.txt) · [Reproduction notes](#how-to-verify)

## First repair pass

| Priority | Defect | Where to see it | What should pass |
|---|---|---|---|
| 1 | Broken crossings and vehicle paths | Lighthouse, Downtown, Harbor, Valleys | Every span reaches a landing. Each vehicle completes a full route on its intended surface. |
| 1 | Buildings, water and pedestrians intersect the ground | Observatory, salt pans, quay | Foundations have continuous support. Water has banks. Routes stay on visible walkable surfaces. |
| 1 | Reversed faces on residents | Follow C07, C09, C17 or C18 | Faces and clothing remain intact through a full turn and walk cycle with backface culling on. |
| 2 | Sparse streets, missing plant layers and disconnected landmarks | Old Town, Oasis, Quarry | A player can trace each entrance, crossing and destination from street height. |
| 2 | High geometry cost and inconsistent character detail | Overview and market close-up | Measure frame time on target devices. Reduce far geometry before adding more dressing. |
| 3 | Misleading map, lighting controls and presentation | Full Map, Dawn, Golden, Observatory | Markers, camera framing and lighting agree with the selected location and time. |

## 1. Transport and terrain

### 01 · Both Lighthouse Causeway spans float offshore

![Two isolated bridge spans above open water](evidence/causeway.jpg)

The two K07 bridges at (196,130) and (224,148) have no connection to either shore. The intended adjoining east and west deck sockets are **32.15 m apart**. The yaw also points across the intended alignment. Even with correct rotation, two 24 m socket spans cannot cover the entire crossing. The third K07 sits on dry ground near the canyon [in the Old Town view](evidence/oldtown.jpg).

Build from two surveyed landings, align each local X axis to the crossing, snap deck sockets, and support intermediate joints. Give the island pier stairs to the plateau. Verify the full walk from coast to lighthouse. See `src/worldDesigner.js:367–369,558–560`.

### 02 · The tram passes through two occupied buildings

![The teal guideway cuts through Garden Terraces, with detached skybridges to the left](evidence/tram.jpg)

The guideway centerline intersects B02 meshes near (539,557) and (570,543). The four T06 modules are 10.5 m each, one per roughly 65–80 m segment. Their sockets lie at Y 32.88 m while the tube center is at 33.2 m. The yaw sign sends the rails across the route. The tube is also embedded 0.5 m into the car body at its centerline. A tower's glass skybridge ends in air.

Reserve clearance for the full 11 m car around bends before placing buildings. Run a supported deck continuously into the station, align T06 using its two track sockets, and connect both ends of every glass walkway. Replace the tube and box car with a rail profile and a vehicle matching the station's bevels, glazing and trim. See `src/worldDesigner.js:197–216,605–615,834–867`.

### 03 · Land vehicles take shortcuts across the map

Roads follow smooth curves. Vehicles connect waypoints with straight lines and automatically close every route. The coastal car drives an **834 m** return shortcut and the valley van a **425 m** shortcut. Downward probes at approximately 0.5 m intervals missed every road ribbon at 1,695/3,628 coastal samples and 1,447/2,041 valley samples. These are sampled distances, not time percentages. The vehicles also stay level on steep grades.

Harbor Boulevard reaches **6.27 m below sea level**. The mountain switchback peaks at **97% grade** between sampled sections. The [valley lane](evidence/valleys.jpg) disappears under the river. These are separate defects from the path closure.

Make each route explicitly open, closed or out-and-back. Share the same graded centerline among road rendering, vehicle steering and placement exclusions. Model a turn-around at open ends and add decks at river crossings. Check wheel contact through one complete cycle. See `src/main.js:190–229,271–283,567–573` and `src/worldDesigner.js:36–100,569–574,639–673`.

### 04 · Ferries cross stone walls and one boat is entirely underground

Both moving routes pass through solid breakwater blocks near (442,98) and (495,99). At the second mooring (532,153), terrain is at **9.40 m**. All 5,234 boat vertices lie below it in the neutral pose. The first mooring also clips the bank. The [harbor view](evidence/harbor.jpg) shows a beacon on the outer right end because the first start angle, 0.18π, exceeds the 0.5 radian cutoff.

Place berth sockets in navigable water, route both ferries through the actual opening, and test a hull-sized corridor for shore and seabed clearance. Pick the two inner beacon ends explicitly. See `src/worldDesigner.js:576–581,716–745` and `src/main.js:289–305,575–587`.

### 05 · Large buildings use a single height sample on sloping ground

![The Observatory preset shows the garage and radar apron hanging over the slope](evidence/observatory.jpg)

At Observatory Peak, B06 base vertices range from **9.38 m buried to 5.32 m unsupported**. The repair garage at (172,868) reaches 5.78 m above the slope. Across the tested building families, 13 placements have a base vertex more than 1 m from terrain. Dock foundations and stilts can legitimately penetrate ground, so inspect those against their designed landings.

Grade the whole footprint with a feathered transition, add retaining walls on the low side and connect doors to paths. For the radar complex, cut a shelf and switchback approach before aligning stairs. The camera targets Y 88 m while the rendered ground at the target is 129.8 m. Aim at the radome and raise the camera to keep the entire tower inside frame. See `src/worldDesigner.js:26,126–131,165–170` and `src/terrain.js:163–170,331–365`.

### 06 · Harbor paving and residents are buried

![Rows of post tips in the sand where planks should be visible](evidence/promenade.jpg)

G07's boardwalk connector lands at Y 1.446 m under the 1.60 m apron. Eight 10.5 m tiles use 11 m spacing, leaving seven 0.5 m gaps. C03 follows at Y 1.45 m. C09's fixed route sinks as much as **4.13 m** into the quay terrain. The procedural road also covers portions of the modular paving.

Set the walking deck height once, snap tiles end to end and derive character paths from that surface. Cut the quay into the coast and remove the road ribbon underneath finished road tiles. See `src/worldDesigner.js:316–340,587,593` and `src/terrain.js:229–231`.

### 07 · Water is drawn independently of its banks

![Salt pans clip into the hillside and a frame hangs above the basin](evidence/saltwind.jpg)

Six of seven salt pans have at least one corner below terrain. The southern pan at (764,538) has one corner **8.57 m above** ground and another **3.02 m below**. [Close view](evidence/salt.jpg). The river is carved along straight segments and rendered along a spline through sparse heights. Its sampled center ranges from **4.92 m below** the terrain to **8.67 m above** it. Water above the bed is expected, but its exposed side edges also reach 8.88 m above ground. The Oasis canal ring cuts into the surrounding slope.

Use a shared river spline and longitudinal water level. Carve the channel from cross sections, tie both edges into banks and give the mouth a continuous transition to the sea. Grade the complete polygon of each salt pan before placing the dike. See `src/terrain.js:197–199,238–244,432–470,489–512`.

## 2. Characters and mesh quality

### 08 · C07–C18 have a systematic face orientation problem

The left two residents are C01 and C05. The remaining four are C07, C09, C17 and C18. Both images use identical lighting, poses and single-sided material settings.

**Original assets**

![Original lineup with broken facial silhouettes and hair](evidence/winding0.png)

**Diagnostic render with suspect triangles reversed in memory**

![Lineup showing restored faces and hair after the winding test](evidence/winding1.png)

Across C07–C18, **19,108 of 30,264 triangles** have face directions strongly opposed to their supplied normals. Another 3,164 are effectively zero-area. The comparison restores the hair, cheeks, shoulders and hands on the four sampled models. Some isolated flags on detailed meshes may come from smoothing, so review shells before changing indices.

Fix winding in the source generator or DCC tool, remove collapsed pole triangles and regenerate outward normals. Preserve skin weights and hard color boundaries. Check the silhouette through a full turn with the normal single-sided materials. A double-sided material still gives the wrong shading.

### 09 · The two character sets have incompatible detail levels

C01–C06 use **830,404 triangles** combined. The other twelve share 30,264. Even after the face correction, the second group has box feet, tube arms and little clothing detail beside the sculpted characters. [In-game market comparison](evidence/c01.jpg).

Pick a common silhouette and facial treatment at the follow camera distance. Refine hands, shoes, shoulder joins and garment shapes on the simpler group. Create lighter distance meshes for the first six with the same skeleton and color seams. Review both groups together under morning and dusk lighting.

### 10 · Resident routes cross physical objects

A vertical probe 0.35–1.05 m above each route origin hit static triangles on **13 of 18 routes**. This is a clearance screen, not a full animated-body collision test. Reproduce with Follow Resident.

| Resident | Example obstacle | Map position in metres east, north |
|---|---|---|
| C01 | Flower bench | 541.5, 342 |
| C05 | Café set | 556, 340 |
| C10 | Solar rack | 252, 736.5 |
| C11 | Water tank cottage | 524, 846.5 |
| C16 | Palm trunk | 457, 181 |
| C17 | Produce stall | 549, 356 |

Reserve paths before placing props. Project feet onto walkable surfaces, smooth turns, and sweep the resident and follow camera separately. The current terrain offset also lifts several walkers 22 cm above bare ground. See `src/main.js:190–229,309–329,612–622` and `src/worldDesigner.js:584–603`.

### 11 · Mesh cleanup has concentrated wins

Of 1,562,653 triangles in the 84 unique files, **17,537** have effectively zero area in mesh space. F04 contains 8,876 and P08 contains 2,772. Removing those two sets alone would avoid 113,708 redundant triangle submissions when all ten walls and nine benches are drawn. Preserve flower silhouettes and UV boundaries. The scan found no missing UV0 attributes, non-unit normals outside a 1% tolerance or weight sums outside 0.001. It does not assess UV distortion. See [per-file results](mesh-results.txt).

## 3. World composition and art direction

### 12 · Placement filters silently remove entire vegetation layers

Old Town requests trees 7.5 m from each house, inside the 8 m exclusion radius. Forest undergrowth is placed 4.06 m from a tree where 5.2 m is required. Riverbank planting at 8.5 m still lies inside the river exclusion mask. **All three passes produce zero instances** in their intended groups. Conversely, forced downtown placements put a lantern and kiosk at (544,518), and another lantern and a signpost at (558,532).

Separate ground cover, trunk, canopy and building clearances. Let planting grow beneath canopies and place riparian species relative to the finished banks. Log rejected counts by reason and reserve unique positions for street furniture. See `src/worldDesigner.js:133–159,225–231,308–312,456–466,516–532`.

### 13 · The districts need entrances, useful edges and varied silhouettes

These are art-direction judgments. Preserve the sparse uplands as contrast while concentrating detail on paths and destinations.

| Location | What reads poorly | Suggested art pass |
|---|---|---|
| [Old Town](evidence/oldtown.jpg) | Detached houses float visually in a sandy field. Little suggests a terraced port. | Step two continuous street fronts around a stair lane. Add retaining walls, shared courtyards, shop shade, stoops and drainage down to the quay. |
| [Oasis Market](evidence/oasis.jpg) | A perfect water ring encloses an isolated square. No modeled crossing connects the arterial to the stalls. | Build a primary bridge from the west and a smaller garden crossing. Concentrate awnings and vendors along the route. Break up the palm spacing. |
| [Downtown](evidence/downtown.jpg) | Repeated towers surround a flat blue disk with no basin. Glass walkways stop short. | Establish one taller transit landmark, a lower perimeter, a stone fountain rim, and a legible pedestrian axis to the station. |
| [Quarry](evidence/quarry.jpg) | The aqueduct ends abruptly, with a flat beam on boxes. A lone track tile sits outside the pit. | Connect the channel to an intake and outlet, add masonry arches, and run a haul road down stepped cuts to a loading area. Connect the ropeway towers with cables. |
| [Solar Basin](evidence/solar.jpg) | Two isolated arrays sit on bare ground with disconnected poles. | Add a service loop, inverter station, cable runs and wheel wear. Keep the view toward the radar dome open. |
| [Olive Valleys](evidence/valleys.jpg) | Orchard grids and forest blocks end abruptly. The valley lacks terrace walls and field access. | Retain row spacing in managed plots. Follow contours with stone edges and tracks, then transition to irregular scrub and taller windbreaks. |
| [Lighthouse](evidence/lighthouse.jpg) | The island is a smooth mound. The tower lacks a gallery and entry. Its beam narrows away from the lamp. | Add a rocky tide line, keeper's path, railings, lantern-room mullions and stairs. Reverse the cone so its tip starts at the light. Reduce beam visibility in daylight. |

The [opening view](evidence/hud.jpg) exposes the straight western terrain edge. The repeating ocean pattern, unbroken terrain noise and bare roads compete with the detailed houses. Extend low-detail terrain beyond the camera envelope, blend material types by slope and use shoreline depth for foam. A single ellipse currently controls shallow water. See `src/terrain.js:300–329,605–621` and `src/worldDesigner.js:675–710,780–787`.

## 4. Rendering, navigation and supporting bugs

### 14 · The main render submits millions of triangles even in close-ups

| Camera | Draw calls | Triangles |
|---|---:|---:|
| Overview | 1,053 | 6,891,593 |
| Harbor | 1,014 | 6,881,586 |
| Oasis Market | 675 | 6,361,908 |
| Market close-up | 618 | 6,008,538 |
| Lighthouse | 137 | 1,744,514 |

These are Three.js render counters in the captured frames, not an FPS benchmark or a total including all shadow work. Static placements alone represent 5,744,376 triangles before culling. Each primitive is instanced across the entire map, so a single visible part of a batch can keep distant instances in the draw. All static batches cast shadows.

Partition high-cost repeated assets spatially, compare calls against triangles, simplify distant residents and flowers, and limit small-object shadows by distance. Profile a fixed camera route on target hardware before setting budgets. See `src/main.js:144–179,232–239,264–269`.

### 15 · Map clicks do not match the world

The [map image](../Aurelia_5km_Sector_Map.jpg) labels 5 km while the UI and simulation use 1 km. Normalizing across the whole image includes the printed border. The illustrated lighthouse near pixel (285,1750) maps to about (143,125), **31 m** from the actual (138,94). The full map also uses the wrapper bounds when the contained image has side margins.

Generate the navigation map from the scene footprint with a 1 km scale bar, or calibrate the playable image rectangle and landmarks. Use that same rectangle for marker placement and clicks. See `index.html:92–100,117–121`, `src/main.js:429–441,654–660` and `styles.css` under Map Modal.

### 16 · Time presets and material output disagree

Dawn at 08:12 and Golden at 17:48 both return the same horizon color, sun color and intensity as 10:30 and 13:30. Sun direction still changes. The sky and sea shaders write raw colors without the output conversion used by standard materials. The lighthouse beam is visible throughout the day.

Drive labels, palette and lamps from the same solar elevation curve. Evaluate sky and sea with the renderer's tone mapping and output color conversion, especially where ocean fog meets the horizon. See `index.html:65–69` and `src/terrain.js:539–555,594–630,677–725`.

### 17 · Other reproducible or code-level issues

| Finding | Cause and action |
|---|---|
| HUD overlaps minimap | At 1280 × 800 the panel ends at Y 554 and the minimap starts at 533. The map covers the controls hint. Reserve the measured height plus a gap. See [capture](evidence/hud.jpg) and `styles.css:160–174`. |
| Tram jumps after pause | Its phase uses the continuously advancing clock. Pause Life for several seconds and resume. Use accumulated unpaused simulation time for tram and boat motion. See `src/main.js:557–565,584–601`. |
| Camera can pass through terrain | Q lowers both camera and target without a floor. Follow mode has no occlusion test. Add ground clearance and shorten the follow arm on obstruction. See `src/main.js:612–649`. |
| Inspector can pick occluded items and reports source dimensions | The pick list excludes terrain and procedural surfaces. Instance scale is ignored in the size label. Compare the nearest occluder and show placed dimensions. See `src/main.js:503–530`. |
| Failed loads count as success | The error callback increments progress, failures are skipped and the HUD always reports 18 residents. Show a failed-file count and only enable follow buttons for loaded residents. All assets loaded in this run. See `src/main.js:115–137,241–269,335–338,400–422`. |
| README inventory is stale | It lists 6 residents and 60 environment files. The active set has 18 and 66. Update the asset inventory and include the launch command. F07 and K09 are sequence gaps with no broken runtime references. See `README.md:8–9,15`. |

## How to verify

These commands produced the original baseline. The scripts now check the revised scene and enforce regression thresholds. The measurements linked above preserve the original results.

```sh
node audit/check-world.mjs
node audit/check-meshes.mjs
npm start
```

- **Visual review** used local headless Chromium at 1280 × 800. I captured the 11 preset viewpoints and additional close views by freezing animation and setting camera transforms in the browser. The lineup is a separate neutral-light test. No mobile or target GPU timings were measured.
- **World checks** use the game's generated geometry and interpolate the terrain triangles on its 280 × 280 grid. The script mirrors the current straight-segment closure and height rules from main.js. Update those probes if path semantics change. Positions are east and north in metres. Positive base offsets mean air below a vertex. Negative offsets mean burial.
- **Mesh checks** read the current indexed, embedded GLBs in local space. Tiny triangles have a cross-product length below 1e-12. Opposed triangles have a unit geometric normal dotted with the mean vertex normal below −0.5. Flags indicate where to inspect. They are not a universal instruction to flip faces.
- **Retest order** starts with the harbor and Observatory as reference districts. Establish ground, deck and water contact, then complete a transport loop and a resident walk. Apply those rules elsewhere before dressing streets, refining lighting and measuring performance again.
