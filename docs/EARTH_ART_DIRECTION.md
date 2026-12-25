# Earth street art direction

Earth uses **real places**: OpenStreetMap buildings, roads, shops, parks and terrain heights. They are drawn in a
**bright anime cel-shaded street style**, the look of modern anime city games. Every change to Earth's
streets should be checked against the reference images and this list.

> **Reference images.** They are screenshots of commercial game art, so they are **not** kept in this
> (public) repository. The maintainer keeps them locally in `game-assets/reference/`, outside the repo:
>
> - `earth-style-anime-street.webp`: a sunny Japanese street from road level, with a zebra crossing, utility
>   poles and shop signs.
> - `earth-style-anime-street-2.webp`: two characters walking away down a shopping street toward a
>   crossing, with hanging wires, billboards, café seating and pedestrians in the distance.
> - `earth-style-toon-plaza.webp`: a brighter toon plaza with shutters, lush trees and brick paving.

## Zenless Zone Zero as the target

The street look now aims at the urban anime style of Zenless Zone Zero (studied from published art-direction
coverage, no game assets used):

- **A warm city with loud accents.** Walls are warm: cream, beige, peach, salmon, terracotta, small tile and painted
  render, with coloured trims and dark stone plinths; asphalt and glass stay calm. Accent colour comes from signs,
  posters, awnings, noren, shutters and clothing (hot pink, cyan, acid yellow, orange, violet). The post grade raises
  *vibrance*, not saturation.
- **Ink lines.** A depth-based outline pass (`InkShader` in `src/render/post/ink.js`) inks every silhouette and
  crease, heaviest close up and fading into the haze. It runs only at street level and only with post-processing on.
- **Street culture at eye level.** Ground floors carry roller shutters, layered posters, chunky outlined graffiti,
  hazard stripes and stickers, drawn in the facade shader and kept off shop glass.
- **Painted glass.** Windows get diagonal highlight streaks instead of photographic reflections.
- **Night.** Navy and violet, with mixed warm, cool-white and neon-tinted windows.
- **People.** Y2K street wear: loud jackets and sneakers, some dyed hair.
- **Plants.** Lush and painted, never photographic. Trees are clouds of hand-painted leaf cards (`src/render/veg/`)
  whose normals point out from the crown, so a crown shades as one soft mass: a lit top, a darker inside and
  underside, a thin tinted outline on every leaf. Greens stay a little muted so signs keep the accent colour; blossom
  and flowers are the exceptions. Ivy climbs walls in ragged fingers and vines trail from roof edges, as in the
  overgrown back streets of the references.

### What the research says (Dec 2026)

A pass over press coverage, interviews and the PC graphics settings (no official rendering talk exists) refined the
target:

- **"Luxury gray" plus neon.** The hub's brightness and saturation are deliberately lowered; colour comes from
  signage, graffiti and posters in complementary accents. The producer describes the city as built from signs and
  advertisements.
- **Haze is cool by day**, a clear pale blue, a little warmer only toward the sun. It turns peach at golden hour and takes
  each city's own night colour after dark. The sky is a real blue overhead and pale only near the horizon.
- **Mild, tinted outlines.** ZZZ's outlines are lighter than in similar games, so characters sit in the scene. Our ink
  is a thin navy-violet line at about three quarters strength, fading with distance; never heavy black.
- **Softly shaded environment.** Gentle shading steps with blue-violet shadows and some ambient darkening in creases;
  hard two-tone cel is for people.
- **Set dressing that matters most:** layered shop signs, AC units, cable bundles, shutters with stickers, vending
  machines, bikes and scooters, planters, A-boards, traffic cones and barriers, chain-link fences in alleys.
- **Ground:** medium warm-grey asphalt with crisp markings, tiled pavements, manholes and stains; wet reflections at
  night.
- Halftone, comic panels and scanlines belong to the UI and transitions, not the open-world camera: as a filter over
  the view. Drawn into the world as print (posters, signs, screens, combat sound effects) they follow
  `docs/SHIBUYA_PUNK_PLAN.md`.

## Real architecture by region

The facade style follows where you are (see `region` in `osmWorker.js`):

| Region | Look |
|---|---|
| **France** (Paris) | Haussmann blocks: cream limestone, a grooved (rusticated) base, a cornice over every storey, tall French windows with net curtains, continuous wrought-iron balconies on the 2nd and top floors, zinc mansard roofs with a dormer per bay and chimney stacks. Plane trees in double rows along the boulevards. |
| **Rest of continental Europe** | The same city-block form in ochres (south) or pastels (north and centre). Boulevard tree alignments. |
| **UK** (London) | Brick terraces (London stock and red brick) with white sash frames. |
| **New York** | Brick walk-ups and brownstones with black iron fire escapes. No overhead wires. |
| **East Asia** (Tokyo) | Concrete mid-rises, utility poles, dense overhead wires, potted planters on wired streets. |

## The look, element by element

| Element | Target |
|---|---|
| **Sky** | Saturated clear blue, deeper at the top. A few big clusters of painted cloud in three clean tones with firm edges, open sky between. Never grey or washed out at midday. |
| **Haze** | Cool, light blue aerial perspective in layers: none for 40 m, then about 10 % at 150 m, a third at 500 m, two thirds at 1.2 km, never quite all. It thins with height, so towers stand out of it. |
| **Light** | Strong warm sun with **hard-edged cast shadows** (poles, wires, people, buildings). Shadows are cool blue-grey, never black. Two or three shading bands (toon ramp), no soft gradients. |
| **Asphalt** | Pale, warm grey, lighter than real asphalt. Subtle wear. Crisp **white** zebra crossings and lane lines with slightly worn paint. |
| **Pavements** | Light concrete or paving with a visible kerb. |
| **Buildings** | Warm cream, peach and tile facades with coloured trims (glass towers stay cool). Clean window frames, crisp edges. Ground floors are busy shopfronts with dark glass, shutters, awnings and seating. |
| **Signs** | Lots of them, colourful and graphic: fascia boards, vertical hanging signs, billboards, round "24h" style roundels, pictorial signs (e.g. a fish over a restaurant). Real shop names from OSM. |
| **Street furniture** | Utility poles and **many** sagging overhead wires crossing the street, plus lamps and small signage. |
| **People** | Stylised anime proportions, clean flat colours (jackets, skirts, sneakers, bags). Plenty in the background: walking, standing, sitting at café tables. |
| **Colour accents** | Mostly neutral, pale city, with punchy accents from signs and clothing: orange, red, teal, yellow. |
| **Camera** | Low, near eye level, looking down the street to a vanishing point. Mild wide-angle. |

## Where we are (Dec 2026)

What's done:

- Real buildings with toon-shaded facades by building type.
- Road markings and zebra crossings at real junctions; kerbs and pavements.
- Utility poles, wires, lamps and trees.
- Real shop signs and awnings.
- Sun shadows and street-level haze.
- Traffic on real roads, driving on the correct side for the country.
- Pedestrians on pavements.

Gaps to iterate on, roughly by impact:

1. **Pedestrians** are now anime-style instanced figures (hair styles, eyes, outfits, outlines, café diners). Next: facial detail, more outfits and poses, crowds at crossings.
2. **Sky**: deep blue with raymarched cumulus at street level (done). Next: check sunset and night colours against references; cloud coverage could follow the satellite map locally, not just the live report.
3. **Signs**: billboards, round pictogram signs and denser vertical signs are in. Next: rooftop billboards, neon at night, signs for upper-floor businesses.
4. **Wires**: cross-street spans and building drops are in. Next: wires across junctions, transformers on more poles.
5. **Shopfronts and street furniture**: the street kit (`blender/build_street.py`, modelled in Blender and loaded
   from `public/models/street.glb`) has vending machines, city bikes, scooters, café A-boards, planters, cones and
   roadworks barriers, hydrants, bin bags, street lamps, utility poles, traffic signals, trees and shrubs, corner
   bollards, and rooftop water tanks. Rules for new pieces: chunky bevelled shapes, flat colour blocks, a few readable details; parts are
   tinted (`T_`), lit (`G_`) or keep their colour. Next: shutters as models, chain-link fences, rooftop antennas.
6. **Outlines**: the ink pass is in (slightly heavier since Dec 2026). Next: a lighter inner line on creases only.
7. **Ground**: roads and pavements are lit as flat ground (no toon banding across the draped triangles), junctions
   get asphalt and pavement fill discs, and the terrain between features is drawn as paving slabs. City pavements
   are raised 13 cm behind a kerb face and drop to road level at junctions, with tactile paving at the dropped kerb
   and steel bollards on the corners. Next: kerbs that turn the corner (raised corner pavements), painted kerbs in
   Tokyo.
8. **Distance**: fade mid-distance buildings more strongly toward pale blue.

## Built structures (Dec 2026)

Bridges, decks, walls and the expressway are never a flat grey. They share one material, `structMaterial` in
`osmShaders.js`: each vertex says what its surface is (`aSt.x`: cast concrete, enamelled panel, painted steel, barrier,
sound wall, pier, lamp, hoarding…) and where on it it is, and the shader draws it. New pieces are made with
`structMesh.js` (`poly`, `box`, `tube`) and take a kind and a paint colour.

- **The expressway** (`expressway.js`) is swept along `public/plateau/shibuya/expressway.json`, the survey's own line cut
  into sections every 4 m (`node scripts/plateau/expressway.mjs`, a few seconds; the zone's full build runs it too).
- **The west exit** (`westExit.js`) and **the roofs** (`roofKit.js`) are made up to be plausible: the survey has nothing there.
- Structure stays pale and calm (concrete, teal-grey steel); colour comes in stripes, panels, hoardings and lamps.
- **Large meshes go through `cellMeshes`** (`meshCells.js`), so the renderer can skip what is off screen.

## How to check

Run `npm run dev`, then open `http://localhost:5173/?drop=tokyo-walk`. In dev builds the `?drop=<activity>`
parameter jumps straight into a drop, and `&hour=13` sets the local solar time (sun, sky, lights), so you can
review the look at midday whatever the real time is. Compare the view side by side with the reference images. Also try
`paris-walk`, `london-walk`, `nyc-walk`, `nyc-drive`, and a night visit (`&hour=21`).

## Light and air: one key per place (Dec 2026, round 6)

A city should be known from a thumbnail by its light alone. `KEYS` in `src/render/streetSky.js` holds a colour key for
each: what the shade and the haze lean to by day, the fill, the haze and the glow of the streets at night, the tint of
the grade's shadows and highlights, and the **two hues that city lets sing** while the others step back.

| Place | Day | Night | Hues that sing |
|---|---|---|---|
| **Shibuya** (half as strong in the rest of East Asia) | clear blue shade | **blue with a little violet in it** (a hue near 235 degrees); the violet itself only on the clouds and in the lit air, or the whole street goes purple; a pink-orange street glow | orange, hot pink |
| **Paris** (half in the rest of Europe) | warm stone, dove-grey haze | slate, with amber streets | amber, pale blue |
| **New York** (half in the rest of North America) | steel shade with a breath of green | steel blue-green, brick-warm streets | signal red, taxi yellow |
| **London** | pewter | pewter, lamplight | post-box red, blue |
| **Underground stations** | cool, bright and even | the same | as anywhere |

Keys ease into one another over a couple of seconds (`easeKey`), and the view hands them to the fill, the haze, the sky
and the grade (`gradeKey` in `post.js`).

**The fill has six sides** (`fillLight` in `src/render/osm/shading/common.js`): sky from above, a paler and warmer light
on walls that look toward the sun, a cool one on those that look away, little from below, and what the street throws back
on the lowest 8 m. Walls also lighten as they rise, and darken in the last 80 cm above the pavement. `uAmb` is still the
plain middle of it, for rooms and people. The view sets the sides in `setAir` (`earthView.js`).

**The haze** is `haze()` in the same file, shared by every street material, the terrain and the sky's lowest band, so far
roofs and sky are one air. A material that calls `vertexPatch` has it; add `HAZE` at the end of its fragment shader.

What to aim for on screen (0 to 255): by day a middle of 100 to 118 and shaded asphalt at 0.62 to 0.70 of the sunlit
brightness, its hue 200 to 215 degrees. At night a middle of 48 to 62 in quiet streets and up to 95 round the big screens, unlit walls 45 to 70, no more than a quarter of
the picture under 40, and **no white glare**: only lamps and signs themselves bloom, with a small halo. If the night is
too dark, raise its fill (`fillN`), never the exposure, which lifts the lights with it.

## Street light (Dec 2026, round 4)

Down in the streets the light is one of four looks, blended by the real sun's height and the cloud cover
(`updateWorld` in `src/render/earthView.js`): **bright day** (warm-white sun, blue-teal shade, cool haze),
**golden hour** (sun under ~17°: orange sun, mauve shade, a peach wash up the sky, a warmer grade), **overcast**
(cloud cover over ~60%: the sun all but gone, a bright grey fill, no cast shadows, grey sky) and **night** (a
violet-blue fill, the nearest street lamps as real warm lights, bloom on the lights only). The view publishes exposure, bloom and
grade warmth in `earthView.look` for the post passes. Street level tone maps with Khronos PBR Neutral, so albedo
colours stay true. The toon ramp has one soft terminator: form shadow and cast shadow are the same fill colour.
People, props and cars get a rim light; glass and car paint a tight sun highlight (`TOON_LIGHT` in osmShaders.js;
a material sets `gSpec` to opt in). The ink pass adds a cheap contact shade on HIGH and ULTRA.

**Blue hour, city glow and wet streets** (Dec 2026, round 5). Between sunset and night the sky passes through a deep
blue of its own, and over a big city (`cityK`) the haze and the clouds take a violet and amber glow, so far rooftops
stand in layers against it. Rain makes the hard ground a mirror: roads, pavements and paved squares write 2 to 3 into
the frame's alpha, and the ink pass (`InkShader` in `post/ink.js`) reflects the street in those pixels only. Lawns, sand
and roofs write 1 and stay matt; a new kind of paving has to opt in. Lamp pools dim as the street gets wet, since the
reflections carry their light.

**Landmarks** live in `src/data/landmarksWest.js` and `landmarksEast.js`, one Blender script and one model file per
region. Position and heading come from the building's OpenStreetMap outline, checked from above in the game. `plain`
keeps posters and graffiti off the buildings beside them.

The real sun means real seasons: in a December New York the sun never climbs above ~26°, golden hour is around
16:00 and it is dark by 17:00 local solar time. In dev builds `&wx=clear|overcast|rain` forces the weather
(or `earthView.wxOverride = 'overcast'` from the console), alongside `&hour=`.

## Finished stretches (Dec 2026)

Where you land, some fifty metres of street are finished by hand; everything beyond is made by rule from the map.

| Place | Data | Kit (built in Blender) | Loader |
|---|---|---|---|
| Shibuya, Hachiko to the 109 | `src/data/heroStretch.js` | `blender/build_shibuya_kit.py` | `src/render/osm/heroStretch.js` |
| Center-gai, Dogenzaka, Miyashita, Spain-zaka | `src/data/stretchStreets.js` | the same | the same |
| New York, Christopher Street | `src/data/stretch/newyork.js` | `blender/build_newyork_kit.py` | `src/render/osm/cityStretch.js` |
| Paris, the Marais | `src/data/stretch/paris.js` | `blender/build_paris_kit.py` | the same |
| London, Covent Garden | `src/data/stretch/london.js` | `blender/build_london_kit.py` | the same |

A new city needs a data file and a kit; the format is described at the top of `cityStretch.js`. The rules that hold
everywhere: at least 1.8 m of pavement stays free, no piece stands in a doorway, on a road or in a wall, nothing stands
between the landing camera and the player, every name and poster is made up, and a kit stays under about 1.6 MB.
