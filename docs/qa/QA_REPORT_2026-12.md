# QA, realism and polish pass: Earth streets (Dec 2026)

A play-test and fix pass on the Earth street game (driving, on foot, traffic, people), measured against real
cars and real streets. It follows the review in [EARTH_GAME_PLAN.md](../EARTH_GAME_PLAN.md).

## How it was tested, and what could not be

- **Browser:** headless Chromium with software WebGL (SwiftShader) on a 4-core cloud machine, no GPU. Drawing runs
  well under 1 fps there, so the game logic was run in real time with drawing switched off, and frames were drawn
  only for the screenshots. Frame rates and GPU cost could **not** be measured; the numbers below are draw calls,
  triangles and CPU time.
- **Street data:** the OpenStreetMap tile host (tiles.openfreemap.org), the satellite imagery host and Open-Meteo
  were blocked from this machine. The street tiles were replaced by a generated Manhattan-style grid in the real
  OpenMapTiles format (avenues, one-way streets, blocks of buildings 12–185 m tall, shops, a park), served to the
  game's own tile worker. Real terrain (AWS Terrarium) did load, so hills are real: San Francisco's Nob Hill was
  used for slopes. **Real city layouts, real building shapes, the satellite view and live weather were not tested.**
- **Not tested:** audio (headless), touch input on a phone, planes and gliders, combat, missions and the garage,
  the space game.
- **Method:** numeric tests run the game's own `Car` model on flat ground at 60 Hz; play-tests drive and walk with
  the keyboard (and a scaled stick for walking pace) and log state every step; a 40–60 s watch of the city counts
  traffic overlaps, cars or people inside buildings, and how far traffic cars are tilted off the road surface.

![Baseline drive](baseline-drive.jpg)

## Issues found (by how much a player feels them)

| # | Issue | Severity | Evidence | Status |
|---|---|---|---|---|
| 1 | Cars corner at 5–14 g at speed: a tap of the steering at 90 km/h turns the car on a pin. Real road cars hold about 0.9–1.0 g, supercars 1.2–1.3 g. | High | Full lock at 29/54/90/126 km/h: taxi 2.5 / 5.0 / 8.9 / 12.2 g | **Fixed** |
| 2 | Brakes stop at 1.6–2.5 g (100 km/h to rest in 16–24 m). Real cars stop at about 1 g, about 36–40 m. | High | Taxi 23.7 m, supercar 15.8 m | **Fixed** |
| 3 | Traffic cars stay level on hills: the front wheels sink into the road going uphill and the car floats going down. | Medium | Up to 14.5° of slope under a level car on Nob Hill; 749 tilted car-samples in 40 s | **Fixed** |
| 4 | On foot at walking pace (stick part-pushed, the normal case on phones) the run clip is slowed to its floor of 0.55x, whose stride still covers ~3.4 m/s: at 1.2 m/s the feet slide about 2 m/s. | Medium | Stick 0.2 → 1.24 m/s body speed, run stride 3.4 m/s | **Fixed** |
| 5 | Police cars drive flat out into every corner. With realistic grip they would slide wide, so they needed to brake for turns. | Medium (caused by fix 1) | | **Fixed** |
| 6 | Console noise: repeated `toNonIndexed(): already non-indexed` warnings from the tree and shrub models. | Low | Every street load | **Fixed** |
| 7 | The car only collides with buildings and traffic: kerbs, lamp posts, hydrants and trees can be driven through. | Medium | Seen in the play-test (onto the pavement and grass) | Open |
| 8 | The chase camera only avoids buildings: lamp posts and trees can sit between it and the player (they dither out only within 2.6 m). | Low | Walking play-test | Open |
| 9 | Draw calls: 192 at low quality and 286 at ultra in Midtown, above the plan's phone budget of 250. 3.9 M triangles in view, mostly building meshes. | Medium | `renderer.info` | Open (needs a real GPU to measure) |
| 10 | Keyboard has no walk: W always runs at 6.2 m/s (sprint 9.6 m/s, faster than a real sprinter). Walking is only reachable with the stick. | Low | | Open |
| 11 | Faint speckle on the asphalt beside the car in software rendering. It is not the shadow map (it stays with shadows off). Could be SwiftShader precision on the road shader's noise; needs a look on a real GPU. | Low | Screenshots | Not confirmed |

Checked and fine: traffic cars never overlapped each other, never entered a building, and no pedestrian was inside
a building in 60 s of watching; feet stand on the pavement (0.00 m off); the build passes; there were no script
errors in any run. The game logic costs 16–23 ms a frame on this slow software machine (a real CPU is several times
faster); the CPU profile has no hot spot (the largest is building collision lookups at 2.5%), so the cost is in
drawing.

## What changed

**Driving: grip-limited cornering** (`src/render/drive/earthDrive.js`). The bicycle model's yaw rate is now capped by
what the tyres can hold: about 1.05 g for a road car (from its `grip`), up to 1.22 g for the supercar, and a lower
rollover limit for tall vehicles (`lat`: van 0.8, ambulance 0.7, truck 0.55, bus and fire engine 0.5). Asking for
more than that at speed washes the front out instead: the car runs wide, and the tyres squeal, smoke and leave skid
marks (the existing slip feedback). The handbrake still lets the rear step out, so drifts rotate well past the
limit. Low-speed manoeuvring is unchanged (the cap only bites above walking pace).

![Understeer](understeer.jpg)

**Driving: real braking distances** (`earthDrive.js`, `CARS`). Each vehicle's brake deceleration was set from real
figures, with rolling and air drag on top: road cars about 1.05–1.1 g, sports and supercars 1.25–1.4 g, buses and
trucks about 0.75 g, a bicycle 0.65 g.

| Vehicle | 100–0 km/h before | after | Full-lock cornering at 90 km/h before | after |
|---|---|---|---|---|
| Taxi | 23.7 m (1.60 g) | 36.2 m (1.06 g) | 8.9 g | 1.04 g |
| Sedan | 22.3 m (1.72 g) | 35.2 m (1.09 g) | 9.9 g | 1.04 g |
| Sports | 18.1 m (2.15 g) | 30.4 m (1.27 g) | 10.9 g | 1.16 g |
| Supercar | 15.8 m (2.46 g) | 28.1 m (1.37 g) | 10.8 g | 1.24 g |
| Bus | 38.0 m (1.01 g) | 50.6 m (0.76 g) | 2.3 g | 0.49 g |
| Motorbike | 20.0 m (1.93 g) | 36.2 m (1.07 g) | 16.1 g | 1.12 g |

Acceleration, top speed, coasting (100 → 50 km/h in 12 s, about right for a car in gear) and low-speed turning
circles (taxi 4.7 m) were already believable and are unchanged.

**Police AI braking for corners** (`src/render/drive/police.js`). Pursuit cars now brake when the turn ahead is
sharper than they can take at their speed, instead of holding full throttle. A 48 s chase test still brought three
units and kept them within 25 m half of the time.

**Traffic on hills** (`src/render/osm/streetLife.js`). Each traffic car samples the ground under its nose, tail and
both sides, then pitches with the slope and leans with the camber (smoothed, snapped on spawn), the same convention
as the player's car.

![Traffic on hills](traffic-on-hills.jpg)

**A real walk at walking pace** (`src/render/chars/katana.js`, `vrmChar.js`, `parkour.js`). The Mixamo walk was
already retargeted onto every character for the sword guard; it is now also added as a plain `walk` clip, with its
stride speed on that body (1.66 m/s for the default character). Below 3.1 m/s on the ground, unarmed, the walk plays
with its speed matched to the body's (0.45x–1.75x); above that the run takes over as before. With the sword or gun
out, the existing armed clips are unchanged.

| Stick | Body speed | Clip before | Clip after | Stride speed after |
|---|---|---|---|---|
| 0.2 | 1.24 m/s | run at 0.55x (3.4 m/s stride) | walk 0.75x | 1.24 m/s |
| 0.35 | 2.17 m/s | run at 0.55x (3.4 m/s stride) | walk 1.31x | 2.17 m/s |
| 0.5 | 3.10 m/s | run at 0.55x (3.4 m/s stride) | walk 1.75x | 3.10 m/s |
| 0.75 | 4.65 m/s | run 0.75x | run 0.75x | 4.65 m/s |

![Walking pace](walking-pace.jpg)

**Console noise** (`src/render/osm/streetProps.js`). Icosahedron crowns are already non-indexed, so they are no
longer converted again.

## Recommendations for the next iteration

1. **Test on a real phone and a real GPU** with the real tiles: frame time, draw calls and the asphalt speckle (#11).
2. **Kerbs and street furniture as colliders (#7):** a kerb bump (a small vertical kick and a scrape) and solid lamp
   posts, hydrants and trees would make the streets feel physical. The prop instances already have positions.
3. **Draw calls (#9):** merge each tile's building meshes by material, and drop distant tiles to a simpler mesh.
4. **A walk key on keyboard (#10)**, e.g. hold Alt or toggle Caps Lock, now that a walk clip exists.
5. **Chase camera against props (#8):** include poles and trunks in the camera's pull-in test.
6. **Tyre load transfer:** with cornering now grip-limited, braking in a turn could cut grip a little more, which
   makes trail-braking and lift-off oversteer possible for the sportier cars.

---

# Round 2: kerbs, street furniture and a walk key (Dec 2026)

Compared against the maintainer's reference screenshots of an anime city game (kept outside the repo, see
EARTH_ART_DIRECTION.md), the biggest gaps at street level were the ground plane and the corners: real raised
kerbs, tactile paving and bollards. Only the general style was taken from them, not their signs, logos or
characters. Same test setup and limits as round 1.

## Found

| # | Issue | Evidence | Status |
|---|---|---|---|
| 12 | City pavements sat 6 cm **below** the road (the road ribbon was drawn over the pavement where they overlap at junctions), so there was no kerb at all: cars and walkers stepped *down* onto the pavement. | Height across a street: road +0.39 m, pavement +0.33 m over the terrain | **Fixed** |
| 7 | Cars drove through trees, lamp posts, poles, signals and hydrants. | Play-test | **Fixed** |
| 10 | No walk on keyboard. | | **Fixed** |
| 13 | The fallback street props (used only before the Blender kit loads) drew every kit-only item type as a utility pole and could write past the end of the pole mesh. | Code review of `StreetProps.build` | **Fixed** |
| 14 | The Blender build here has no Draco encoder, so `street.glb` exported uncompressed (1.03 MB). | | Worked round: compressed with glTF-Transform afterwards (578 KB, same quantization as Blender's) |
| 8 | Camera against props: on reflection, pulling the camera in for every thin pole would make it jump every few metres; the existing screen-door fade already dissolves props close to the lens. | | Left as is |

## Changed

- **Raised kerbs** (`osmWorker.js`, `osmShaders.js`): city pavements are 13 cm above the road behind a vertical kerb
  face, with a skirt down to the ground on the outer edge. Within 6.5 m of a junction node the pavement is at road
  level (the road still draws over it there, as before) and it ramps up to full height by 8.5 m: a dropped kerb at
  every crossing. The ribbons get extra vertices at those two points so the ramp is 2 m long. Shop clutter, signals,
  hydrants and barriers stand on the pavement's real height there.
- **Tactile paving** at the foot of each dropped kerb: blister tiles across the pavement, yellow in East Asia and the
  Americas, buff elsewhere.
- **Corner bollards**: a new `bollard` in the Blender street kit (`blender/build_street.py`: steel post, two white
  reflective bands, a dark cap, a bolted base plate, its paint tinted per region), placed in pairs at the top of the
  dropped kerbs.
- **Solid street furniture for vehicles** (`osmLayer.postsNear`, `earthDrive.js`, `police.js`): trunks, lamp posts,
  utility poles, signal posts, hydrants, bollards, planters and vending machines are small octagonal colliders for
  the player's car and the police. A test drive into a lamp post at 65 km/h stopped the taxi there with 21% damage.
  Walkers and pedestrians are not affected.
- **Kerb jolt**: when the ground under the front wheels jumps more than the slope explains (a kerb), the suspension
  kicks, the car loses up to 12% of its speed and, at speed, you feel and hear it. In a test at 32 km/h straight up a
  kerb the body kicked on the way up (0.25) and on the way down off the far edge (0.30).
- **Hold Alt to walk** (`input.js`): on foot in the cities the keys are scaled to a quarter, 1.55 m/s, and the walk
  clip plays (checked: walk clip at 0.93x).

![Raised kerbs](raised-kerbs.jpg)

![Corner bollards](corner-bollards.jpg)

Checked after the change: in a 40 s watch of the city, every pedestrian's feet stayed on the drawn surface (4,318
samples, worst 0.00 m); no traffic car overlapped another or entered a building; the walk clip still matches
the body's speed; the build passes; no script errors.

## Still open, for the next round

- **Corners at road level:** the corner pavement is still the old disc under the junction's road surface, so every
  corner is a dropped kerb. Raising the corners too needs the corner pavement cut to the shape between the roads.
- **Breakaway furniture:** lamp posts and signals are rigid; in a GTA-style game they bend or fall when hit hard.
- **Pavement outer edge:** the skirt hides the gap, but where no building stands the pavement now sits 0.48 m above
  the terrain paving; lowering ROAD_LIFT needs a finer terrain mesh.

---

# Round 3: unique pedestrians, warmer light, roads that meet cleanly (Dec 2026)

The maintainer asked for the streets and characters to come closer to his reference screenshots, for every
pedestrian to look different, and then for roads to stop overlapping where they meet, except bridges and highways
that really pass over. As before, only the general style was taken from the references, not their characters,
signs or logos. Same test setup and limits as rounds 1 and 2: synthetic map tiles, because the real tile host is
blocked here, so nothing was checked on real map data (including the Queensboro Bridge area the maintainer
reported).

## Found

| # | Issue | Evidence | Status |
|---|---|---|---|
| 15 | Pedestrians repeated: one height and build, faces too small to read, mostly black clothes. | Lineup of 14 people, top of the picture below | **Fixed** |
| 16 | Bridges lay flat on the streets they cross, so their ribbon overlapped the street below and traffic piled up there. | A motorway viaduct drawn across a street; 20 car overlaps in that area | **Fixed** |
| 17 | Where roads meet at a shallow angle (slip roads, forks, diagonal avenues), both ribbons were drawn at the same height, flickered against each other and painted their lines across each other, with a grass sliver between ramp and motorway. | Synthetic ramp, fork, dual carriageway and diagonal avenue | **Fixed** |
| 18 | Roads running through a junction (not ending there) got no junction box, crossing or dropped kerb. | Diagonal avenue | **Fixed** |
| 19 | Corner pavements stay at road level. | | Left as is: every corner is a dropped crossing by design |

## Changed

- **Pedestrians** (`streetPeople.js`): a street-fashion wardrobe with 17 new parts and 8 new haircuts; per person
  height (about ±7%), build (shoulder and hip width), eye colour, small colour shifts on every garment, and a
  check against the last 400 looks so no two in a crowd match. Bigger tinted eyes with a catch-light, lash lines
  and brows, heads 8% larger, bangs lifted off the eyes. Some people are older. Hot-day office workers go without
  jackets. Unused parts are not drawn, small parts have no outline and cast no shadow; even so a 60-person crowd
  costs about 90 more draw calls (318 to about 406 in the test street).
- **Light** (`earthView.js`, `post.js`): at street level in clear weather the sun is golden and goes orange when low,
  the sky fill is lavender and the bounce from the ground warm; the grade lifts shadows toward lavender, warms mids
  and highlights and uses a gentler S-curve. The change is deliberately modest.
- **Bridges and elevated roads** (`osmWorker.js` elevate pass, `osmLayer.js` bridgeLift, `osmShaders.js`): bridge ways
  are joined into structures, raised 5.5 m clear per layer plus the slab, ramp down at 6% (up to 14% where a crossed
  street is close) where they land, stay up where they continue into another bridge way or off the tile, and keep
  to the terrain over valleys and water. Decks get slab edges, a 1 m parapet, an underside, embankment walls where
  low and columns every 28 m that never land on a road below. Cars (player, police, traffic) and walkers use the
  level they are on: a test drive went up, over and down at about 7 m; driving and walking underneath stayed on
  the street with the deck 6.7 m overhead.
- **At-grade merges** (`osmWorker.js`, `osmShaders.js`, `osmLayer.js`): each carriageway gets its own small depth
  offset by importance, so the main road is drawn on top; a road's markings stop where it lies under another
  (new per-vertex attribute); junction boxes now form at every node a road passes through, sized by how far the
  crossing road really covers it; where a slip road joins the main road's edge line is dashed; slivers between
  roads parting at under 40 degrees are filled with plain asphalt; raised pavements drop to road level where another
  road crosses them, and lamps and trees no longer stand in another road.
- Pedestrians keep the level they are walking on (under a bridge or up a raised approach) instead of the nearest one.

![Pedestrians before (top) and after (bottom)](pedestrians-before-after.jpg)

![Faces close up](pedestrian-faces.jpg)

![Bridge before (top) and after (bottom)](bridge-before-after.jpg)

![Ramp merge before (top) and after (bottom)](ramp-merge-before-after.jpg)

![Diagonal avenue before (top) and after (bottom)](diagonal-junction-before-after.jpg)

Checked after the change: the build passes; every vertex attribute lines up in the tile worker for the bridge and
merge test tiles; a 40 s city watch had no car overlaps, no cars or pedestrians in buildings and every pedestrian's
feet on the surface (4,320 samples). In the bridge test area, car overlaps happen at ordinary junction queues
(1 to 14 per run, varying run to run; the old code gave 20 there), and 9 of 4,403 pedestrian samples were up to
0.57 m off the surface near the raised approaches.

## Still open, for the next round

- **Real map data:** none of this was checked on real tiles, including Queensboro Bridge and FDR Drive. Tile build
  time with merges and bridges was about 0.5 s on a busy machine for the synthetic tiles; real dense tiles are
  unmeasured.
- **Bridge railings** are visual only, so you can drive off the edge of a deck.
- **Tile seams:** a bridge ramp within about 100 m of a tile edge can differ slightly between the two tiles.
- **Traffic** does not merge at ramps and still queues into each other at some junctions.
- **Same-class roads** are less than a millimetre apart in depth and may still flicker in the far distance.
- **Building colours:** the references have warm cream and peach facades; ours stay cooler and greyer. Warming the
  facade palettes is the next biggest step toward them.

---

# Round 4: art direction pass toward the reference look (Dec 2026)

The maintainer sent a full art direction brief (environment, characters, lighting, materials, shaders, camera,
asset QC, playtesting, performance) with reference screenshots of an anime city action game. Only the general style
was taken from them: every building, prop, face, outfit and sign here is original (no logos, brand names or sign
text from that game). The work ran in three parallel streams that were merged into one branch: environment,
characters, and light/materials/camera. Same test setup and limits as earlier rounds: synthetic map tiles (the real
tile host is blocked here), a software GPU, so every timing is relative.

## Changed

**Environment** (`osmWorker.js` buildings, shopfronts and cables; `osmShaders.js` facades; `facadeKit.js`;
`streetProps.js`; `blender/build_street.py` and `public/models/street.glb`, 831 KB)
- Warm facade palettes for every style, a new Tokyo mid-rise palette, small tile cladding on about 45% of Asian
  mid-rises, dark stone plinths, coloured trim bands and window surrounds.
- About 70% of Asian mid-rise ground floors (45% in New York) are shops even without a mapped shop; shopfronts vary
  by bay (open glass, roller shutter, timber lattice), interiors glow softly by day, home windows read as lived-in.
- A real shopfront layer per shop: awning modules across its width, noren, lanterns, stools and display cases at food
  shops, standing signs, plants, crates, vending machines, bikes and scooters; street furniture along walls and
  kerbs with a set per region; cables strung wall to wall across Asian streets (now drawn as thin tubes).
- 21 new Blender kit pieces (144 to 830 triangles each). Each kit piece now draws in one call instead of two.
- Balconies on 85% of Asian apartment walls, some with washing; twice as many AC units; downpipes and meters; all of
  it kept clear of vertical signs, tenant boards and billboards.
- On sloping ground, ground floors and their signs follow the street (they used to sink up to 4 m into the hill).
- Check: of about 470,000 placed items in the loaded Tokyo tiles, none had its centre inside a building or a
  carriageway.

**Characters** (`blender/build_people.py` and `public/models/people.glb`, 257 KB; `chars/personLook.js`;
`streetPeople.js`; `chars/vrmChar.js`)
- A sculpted pedestrian kit (51 parts) replaces the primitive shapes, still instanced, with the same animation: male
  and female torsos, tapered limbs, mitten hands, anime heads with cheek, jaw and ears, 15 hair styles with fringe
  sheets and locks, jacket sleeves with coloured hems and cuffs, hoodie, hood, cropped jacket, puffer, long coat,
  harness vest, pleated and A-line skirts, shorts, wide trousers, sneakers, buckled boots, thigh-high socks, bags.
- A face atlas drawn at load time (four expressions; iris in the person's eye colour, pupil, two catch-lights,
  lashes, brows, mouth, blush), a person material with a soft two-tone ramp, a hair highlight band, rim light and
  crisp trim edges, and outlines tinted by each part's colour and dimmed at night. Primitive parts stay as the
  fallback until the kit loads.
- The player character had no outline (the models ship with width 0); it now has one, without touching eyes, lashes
  or hair cards.

**Light, materials, camera** (`earthView.js`, `post.js`, `osmShaders.js` shared lighting, `main.js`, `earthWalk.js`)
- Four street lights blended by sun height and cloud: bright day, overcast (flat light, no cast shadows), golden hour
  and night (navy sky, warm point lights at the four nearest lamps on HIGH and ULTRA). The sun now fades out with its
  shadows at the horizon. A dev URL parameter `&wx=clear|overcast|rain` forces the weather for testing.
- A softer toon ramp with one narrow terminator, rim light per material (people, props, cars; not walls or roads),
  tight highlights on car paint, vending machines, lamps and glass, a cheap depth-based contact shade in the ink pass
  (HIGH and ULTRA), Neutral tone mapping at street level, lighter vignettes, ink lines that only darken.
- Walk camera: 3.0 m (was 4.2), lower pitch, aimed above the head so the character stands just below centre, a 55
  degree lens; finer collision with a margin. In a fast swing past a wall the camera was inside it for 2 of 120
  frames before and 0 after.

![Shopfront before (top) and after (bottom)](r4-shopfront-before-after.jpg)

![Tokyo street before (top) and after (bottom)](r4-tokyo-street-before-after.jpg)

![Pedestrians before (top) and after (bottom)](r4-pedestrians-before-after.jpg)

![Faces before (top) and after (bottom)](r4-faces-before-after.jpg)

![Golden hour before (left) and after (right)](r4-golden-hour-before-after.jpg)

![Night before (left) and after (right)](r4-night-before-after.jpg)

![Overcast before (left) and after (right)](r4-overcast-before-after.jpg)

## Checked

- Build passes; no script errors in any run.
- City watch after the merge, New York drive and Tokyo walk: no car overlaps, no cars or pedestrians in buildings,
  7 of about 4,000 pedestrian samples with feet up to 0.6 m off the surface in each (the same order as before).
- Draw calls: the street kit merge offsets most of the new props (Tokyo low 508 to 516, high 531 to 546). A crowd of
  40 sculpted people costs 147 calls (138 before) and about 1.0M triangles (432k before) including outlines and
  shadows.
- The light stream measured no extra post pass; the scene render time stayed within noise.

## Still open, for the next round

- **Real map data:** nothing was checked on real tiles or a real GPU, including mobile.
- **People detail:** clothing folds are baked shading on fairly coarse meshes, hands are mittens, hats are the old
  shapes scaled up, faces are small at street distance, and there is no distance level of detail (2.4 times the
  triangles). Pedestrians walk through street furniture.
- **December sun:** the game uses the real sun, so in New York in December most streets sit in building shadow even
  at noon and the sunlit warmth of the references shows less.
- **Night spill:** shops glow, but the warm light spilling onto the pavement in the references isn't there yet.
- **Road speckle:** the road shader's crack lines alias into a dotted speckle at grazing angles.
- **Props near cell corners** can vanish at high quality (a distance rule that predates this round).
- **Car tilt on steep hills** reaches about 40 degrees on the Tokyo test hill; main shows the same (38 degrees).
- Rooftop fences and antennas, menu boards and cables outside Asia are not done.

---

# Round 5: pedestrians from the game's own character models (Dec 2026)

The maintainer found the pedestrians still too blocky and asked why the main character models couldn't be used for
them. They can, with two limits: each is a full rigged model, roughly 20 to 40 times the drawing work of an instanced
pedestrian, and the game ships 3 characters in 12 outfits, so a whole crowd of them would be slow and full of the same
faces. So the people nearest the camera use the real models and the crowd beyond uses a smoother instanced kit.

## Changed

**Near tier** (`chars/npcVrm.js`, new; `streetPeople.js` and `streetLife.js` hand-off; `vrmChar.js` exports only)
- The nearest people in view (8 on HIGH, 9 on ULTRA, 4 on LOW) are drawn as VRM figures: they join inside 26 m and
  leave past 31 m, a newcomer only replaces someone at least 4 m farther, and at most two join per frame. The
  instanced copy hides on the same frame the figure appears, and the figure takes over position, yaw, height, walk
  phase and pose.
- Each model loads once in the background and is slimmed for the street: meshes merged per material, one skeleton,
  face morphs dropped, outline twins merged, the shadow drawn as one mesh. Figures are pooled clones that share
  geometry, textures and clips; only their clothes, hair and skin materials are cloned to recolour them.
- No spring bones or VRM runtime per figure; clip poses are copied onto the bones directly. One stride phase, advanced
  by distance over stride length, drives walk and sprint, so planted feet don't slide (drift 0.07 to 0.13 m/s while
  walking, from heel-to-toe roll). Sit, phone, call, cheer, point and cower are posed over the clips.
- Variety: men use Kuro (his face paint and tattoos painted out), women use Remi in hoodie, dress or rider and Rachael
  goth; the outfit the player wears is never used; swimsuits, costumes and revealing outfits are left out. Hair, top,
  bottom, shoes and skin are recoloured from the pedestrian's own look, and height follows their size.

**Far kit** (`blender/build_people.py` and `public/models/people.glb`, 51 parts to 58; `chars/personLook.js`; 9 lines of
`streetPeople.js`)
- Tapered limbs with rounded ends at every joint (no gaps at bent knees and elbows), sloped shoulders on the torso and
  every jacket, flared hems, a filled crotch, hands with fingers, shoes with heel and toe shape, and new caps, beanies,
  bucket hats and berets built to fit over the hair, with the hair tucked under them in the shader.
- Faces drawn larger and sharper at 10 to 30 m, a hair highlight that widens with distance, and a soft top light per
  part so garments aren't flat blocks of colour.

![Nearby pedestrians before (top) and after (bottom)](r5-near-pedestrians-before-after.jpg)

![Street crowd before (top) and after (bottom)](r5-crowd-before-after.jpg)

![Pedestrians at 12 m before (top) and after (bottom)](r5-far-kit-before-after.jpg)

## Checked

- Build passes; no script errors.
- Cost on HIGH with a 40-person crowd: the 8 figures add 129 draw calls and about 458k triangles (4 figures on LOW:
  65 calls, 232k). The far kit is +5% triangles with the same draw calls. The near tier's CPU work is 0.3 to 0.6 ms
  per frame. Each model takes about 450 ms to prepare in the background on the first street visit.
- In a 25 s live walk, 12 people entered the near tier and none flickered back after leaving. No pedestrians in
  buildings or on the road.

## Still open

- **Same faces:** with only three base characters, nearby men all share Kuro's face and most women Remi's. More
  models whose licence allows redistribution would fix this. Candidates found but not downloadable from this test
  environment: the CC0 VRoid Studio sample models (AvatarSample D to G, Sendagaya Shino, Sakurada Fumiriya, base
  male and female, by VRoid Project) and the CC0 "Shikigami Collection" (4 characters by Karindou, on itch.io).
- Hair and skirts on the near figures don't sway (no spring bones), outlines are lighter than the kit's, and bags,
  hats and glasses don't carry over at the swap, so a person's silhouette changes at about 26 to 31 m.
- Fight poses stay on the instanced figure; hand-posed sitting can clip slightly.
- The far kit still has a long torso and short legs, and faces beyond about 20 m are two dots.
