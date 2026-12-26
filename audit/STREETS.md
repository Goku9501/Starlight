# Aurelia street design audit

The first walkthrough used the game's movement controller on 11 routes in both directions. **11 of 22 trips failed.** The failures included three piers where a player could walk down to the water but could not get back up. These findings come from testing the level. The [recording review](GAMEPLAY.md) covers the incidents visible in the video.

## What changed

| Place | Player experience before | Repair |
|---|---|---|
| Old Town | Two houses blocked the stepped lanes at 424 and 520 m east. The repeated terraces made the climb difficult to read. | Removed both obstructions, connected the stair flights and six side approaches, and marked the climb with planting, lamps and pennants. |
| Waterfront | A lip at the boardwalk blocked passage. Both harbor piers and Lighthouse Pier trapped returning pedestrians. | Connected the deck with a ramp, added steps and widened the usable pier landings. Restored the crossing at the boulevard. |
| Downtown | The cliff stairs stopped the player halfway up. A lamp obscured the plaza from the arrival point. | Regraded the slope, built a direct staircase with a landing, retained the side lookout and opened the view toward a tiered fountain. |
| Market and gardens | Exposed stalls and a bare approach gave little indication of the onward route. The map made the canal look impassable. | Shaded four stalls, extended the path to Botanical Walk and added signs. The map shows the two bridges, stepped lanes, piers and salt ponds. |
| Foundations | Downhill walls had visible gaps of up to 88 cm. | Added masonry supports. A regression test checks the bottom of eight house and shop types for gaps over 15 cm. |
| Fast travel | Camera targets could place players in a fountain, pond or structure. | Gave the ten named districts separate walking arrivals and nine road destinations parking spots. Leave the vehicle before selecting Lighthouse Isle. |

## Visual review

| District | Earlier build | Updated build | Street view |
|---|---|---|---|
| Old Town | [Before](cast/world/oldtown.jpg) | [After](streets/oldtown.jpg) | [Stair street](streets/stair-street.jpg) |
| Harbor | [Before](cast/world/harbor.jpg) | [After](streets/harbor.jpg) | [Pier steps](streets/waterfront.jpg) |
| Oasis Market | [Before](cast/world/oasis.jpg) | [After](streets/oasis.jpg) | [Market lane](streets/market-lane.jpg) |
| Downtown | [Before](cast/world/downtown.jpg) | [After](streets/downtown.jpg) | [Plaza](streets/plaza.jpg) |

The vegetation pass exposed a detail selection bug. Tree IDs beginning with TR matched a rule for road tiles and kept dense geometry at distance. Correcting this reduced the updated overview from 2,961,290 to 2,166,280 triangles at 363 draw calls. The [earlier, more sparsely planted build](cast/world/render.json) used 2,045,116 triangles. [Current counters](streets/render.json) measure rendering work only. Sustained frame rate during screen recording remains unmeasured.

## Reproduce the checks

- `npm test` runs [the route checks](streets.mjs) with the mesh, world and animation suites. All **76 trips** reached the endpoint within 16 cm with no single downward step over 38 cm. The suite covers 19 routes in both directions at 20 and 60 simulation updates per second, plus the ten walking arrivals. [Test output](streets/checks.txt)
- `npm run test:browser -- audit/streets` checks the viewer, [map](streets/map.jpg), presets, follow controls, inspector, phone layout and missing asset recovery. It regenerates the views above.
- `npm run test:gameplay` exercises the live level in Chromium, including the nine buggy destinations, 12 vehicles, 18 heroes, collision, camera and checkpoint recovery. [On foot](gameplay/on-foot.jpg) · [Driving](gameplay/buggy.jpg)

The walking checks isolate static geometry with a lightweight avatar. The browser suite covers selected encounters with moving actors. Neither suite explores every possible route or vehicle approach.
