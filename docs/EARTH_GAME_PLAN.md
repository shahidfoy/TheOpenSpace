# Earth game review and plan: GTA-style open world, ZZZ-style look

A senior-engineer review of the Earth half of The Open Space (Dec 2026, after #57), what stands between it and
a GTA-like open world in the look of Zenless Zone Zero, and a phased plan to close that gap. It pairs with
[EARTH_ART_DIRECTION.md](EARTH_ART_DIRECTION.md), which holds the look in detail.

## Where the game stands

**What is already strong, and rare:**

- **The whole real planet as the map.** Every city has real buildings, roads, shops and terrain (OpenStreetMap,
  AWS Terrain, live weather, the real Sun). No GTA has this scale. It is the game's unique selling point; keep it
  at the centre.
- **Many ways to move:** parkour on any building, cars, bikes, planes, hang gliders, and orbit-to-street descent.
- **A real look:** a stylised render chain (ink outlines, cel ramps, a grade, bloom, haze) that already reads as
  an anime city, and a Blender street kit.
- **Built for phones first**, in a browser, with no install.

**What holds it back** (ranked by how much a player feels it):

| # | Gap | What the player sees | GTA / ZZZ reference |
|---|---|---|---|
| 1 | **No sound at all** | Cars, crowds, rain and UI are silent. This is the biggest gap to AAA. | Engines, tyres, city ambience, radio |
| 2 | **No game loop on Earth** | Earth is a sightseeing sandbox: nothing to earn, chase or escape except street races. | Missions, jobs, wanted level, money |
| 3 | **Vehicles** | 6 Tripo3D single meshes with blurry photo textures that clash with the cel look; wheels don't spin or steer; no lights, damage or doors; you can only "call" a car, not take one. | Hero vehicles with lights, damage, customisation, car-jacking |
| 4 | **Driving feel** | Physics are fine but have no feedback: no skid marks, tyre smoke, speed FOV, camera shake, crash response or near-miss reward. | GTA's weight and juice |
| 5 | **City life** | Traffic is sparse and ignores signals; pedestrians only dodge or fall; no police, no reactions, no ragdoll. | A living, reactive city |
| 6 | **HUD** | The space-game HUD (ore, metal, a LEO salvage objective) covers the street view. No minimap, GPS or health. | GTA radar plus mission text; ZZZ's clean comic HUD |
| 7 | **Distance and towers** | Glass towers show a noisy, pixel-mosaic facade; the far city is flat boxes. | Clean silhouettes, readable skylines |
| 8 | **Combat on Earth** | Katana and gun live in the arena; streets have none of ZZZ's combat flair. | ZZZ hit-stop, perfect dodge, finishers |
| 9 | **Budget** | Characters are 104 MB; no per-device performance budget or profiler overlay. | A steady 60 fps on desktop and 30 on phones |

**An honest note on "AAA":** AAA means hundreds of artists. A small team can reach a convincing **stylised AA**
that reads as AAA in screenshots and clips. The way to do it is to spend where players look most, in this order:
the car you drive, your character, sound, and the street 0–50 m around you. Let everything far away stay
simple and clean. This plan follows that rule.

## Recommendations for the assets

### Vehicles: replace the Tripo fleet with a rigged, toon-shaded fleet

Tripo meshes are one fused lump with baked photo lighting: they can't spin wheels, light up or dent, and they
never match the cel shading. Replace them with a standard **vehicle rig**:

- **Named parts:** `body`, `glass`, `wheel_FL/FR/RL/RR` with pivots on the axles, `steer_FL/FR`, `door_L/R`,
  `hood` and `trunk`.
- **Light anchors:** `light_head_*`, `light_brake_*`, `light_indicator_*`, `light_reverse`, `exhaust_*` and
  `underglow`.
- **Seat and camera:** `seat_driver` and `cam_*` anchors.
- **Materials by name, as in the street kit:**
  - paint (tinted per car, plus a livery decal atlas)
  - trim, glass, chrome and rubber
  - lights (glow, switched by the game)
  - interior (a simple dark cabin you can read through the glass)
- **Look:** big, clean shapes; slightly exaggerated wheels and arches; crisp panel-line grooves cut into the
  mesh (so the ink pass draws them); flat paint with one soft highlight band. This is the ZZZ/Persona car style.
  No photo textures.
- **LODs:** LOD0 at 15–30k triangles for the player's car; LOD1 at 3–5k for traffic; LOD2 a box for the far
  distance.
- **Source:** model in Blender, either from `blender/build_vehicles.py` (procedural, like the street kit) or as
  hand-modelled `.blend` files. Licensed CC BY or bought bases can go through the same converter (rig, toon
  materials, LODs). Real makes are allowed for vehicles (free CC0 / CC BY models, credited in public/models/CREDITS.txt); building signage still gets original names.

**The fleet (generic designs), 16 vehicles in three tiers:**

1. **Everyday:**
   - kei car
   - hatchback
   - saloon
   - taxi in three regional variants: NYC yellow, Tokyo black, London-style cab
   - delivery van
   - box truck
   - city bus
2. **Services:** police cruiser, police bike, ambulance, fire engine. These carry the wanted system.
3. **Cool:**
   - sports coupe
   - muscle car
   - supercar with pop-up aero
   - sport bike and moped
   - helicopter
   - the 2087 hover car for the cyberpunk Earth layer

**Making them cool:**
- **Night:** neon underglow, light-trail streaks at night, and exhaust flames on boost.
- **Personalisation:** livery decals in ZZZ's graphic-design style (stickers, numbers, brand marks of invented
  companies), a garage for paint, wheels, decals and underglow, and visible upgrades (spoilers, bonnet scoops,
  wider arches).
- **Damage:** dents by zone (three states per zone), broken lights, popped bonnet, smoke at low health.

### Characters and people
- Keep VRoid for player characters. Cut the 104 MB:
  - texture atlasing and KTX2/Basis compression
  - lazy-loading outfits
- Give pedestrians a proper low-poly anime set:
  - 6–8 bodies, with swappable hair, tops and colours
  - regional wardrobes: Tokyo office and street fashion, NYC, London
  - the same toon shading as the city
- Add animation states for crowds: phone, chat, flee, cower, point, cheer, knocked down (ragdoll-lite).

### City
- **Near the camera (under ~60 m):** modular facade kits per region, with real window frames, balconies, shop
  fronts and shutters as geometry. They take over from the shader-painted windows as you get close.
- **Glass towers:** replace the noisy mosaic with a clean curtain-wall shader (mullion grid, sky reflection
  gradient, a few lit floors).
- **Landmarks:** hand-modelled hero pieces where players gather: Shibuya crossing, Times Square, Tower Bridge,
  the Eiffel Tower.
- **Ground:** wet roads and puddle reflections at night, crosswalk wear, decals (graffiti, gum, leaves).
- **Kit additions:** shop shutters as models, chain-link fences, rooftop antennas and billboards, scaffolding,
  bus stops and kiosks.

### Sound: the biggest single upgrade
- A Web Audio engine with a mixer:
  - vehicle engine loops (granular, by RPM and load)
  - tyre squeal by slip
  - collisions
  - doors
  - indicators
- City ambience by place and time (traffic hum, crowd walla, rain, wind at height), and footsteps by surface.
- Radio: 3–4 stations of original or licensed music (city-pop, hip-hop, J-rock, synthwave, matching ZZZ's cassette-futurism theme), with DJ
  stingers.
- UI sounds in ZZZ's snappy, cassette-tape style.

## The plan

Each phase ships as its own PR, or a few PRs. Every PR keeps the phone build at 30 fps or better and is play-tested in
Tokyo, New York, Paris and London, by day and at night.

### Phase 0: foundations (about 1 week)
- A performance budget and an in-game profiler overlay (`?perf=1`) covering fps, draw calls, triangles,
  textures and memory. Budgets: phone 30 fps, ≤ 250 draw calls, ≤ 400 MB; desktop 60 fps.
- An audio engine skeleton (`src/audio/`): mixer, buses, spatial sources, a mute toggle and the Telegram
  audio-unlock.
- The vehicle rig spec (above) and a loader that reads it. Keep a fallback to the current models until the new ones land.
- An Earth HUD mode: hide the space HUD (ore, metal, LEO objective) on the street. Show a minimap/radar, the
  speed, the money and the current job.

### Phase 1: vehicles and driving feel (2–3 weeks): the headline upgrade
- `blender/build_vehicles.py` and the first 6 hero vehicles: hatchback, taxi, police cruiser, sports coupe,
  sport bike, moped.
- Moving parts: wheels spin and steer, suspension travel, head, brake and indicator lights, and reverse lights;
  headlights cast light at night (a cheap projected cone decal on the road).
- Juice:
  - skid marks and tyre smoke on slip
  - speed FOV and light camera shake
  - motion-blur streaks at high speed
  - sparks on scrape
  - crash hit-stop and slow-motion on big jumps
  - near-miss bonus
- Damage states and a "smoking" car at low health; repair at garages.
- Engine, tyre and crash sounds from Phase 0's engine.

### Phase 2: a living city (2–3 weeks)
- Traffic lights that work, tied to the new signal props: junction phases, and traffic and pedestrians obey them.
- Denser traffic, mixed from the new fleet (buses, vans, taxis by region), with LOD1 models and instancing.
- Enter any car: walk up, press E, pull the driver out (or open a parked car).
- Pedestrians react: flee from danger, scream, film you on their phones, cower; a ragdoll-lite fall when hit.
- Police and a wanted level:
  - stars rise for crashes into police, knocking people down, and fights
  - patrol cars chase and box you in
  - lose them by breaking line of sight, then wait out a timer
  - helicopter at 4 stars

### Phase 3: the game loop (3 weeks)
- Jobs that use the real city:
  - taxi fares to real addresses
  - deliveries to real shops (the OSM shop data)
  - courier runs on bike or moped
  - getaway drives
  - street races, which already exist
- Earth money feeds the space economy (credits) both ways. Buy cars, a garage and a safehouse in real cities.
- A phone menu (GPS route on the minimap, contacts who give jobs, a garage, the camera).
- Story missions per city, with ZZZ-style comic-panel intros and outros (the panel layouts the research found
  in ZZZ's cutscenes, kept out of the open-world camera).

### Phase 4: ZZZ combat on the street (2–3 weeks)
- Bring the arena's katana and gun kit to the street: gang encounters in alleys, and street fights started by
  missions.
- ZZZ feel:
  - hit-stop on heavy hits
  - perfect dodge with a slow-motion flash
  - chain attacks and a switch-in assist
  - finishers with a screen-wide colour flash and a halftone burst (UI layer only)
- Enemy archetypes with readable tells; a lock-on camera.

### Phase 5: world and asset quality (ongoing, 3+ weeks)
- Modular facade kits near the camera (Tokyo, New York, Paris, London first), and the clean curtain-wall
  shader for towers.
- Landmarks, wet night roads with reflections, and decals.
- The rest of the fleet (10 more vehicles), the pedestrian set, garage customisation and underglow.
- Asset diet: KTX2 textures, meshopt, lazy loads; characters under 30 MB.

### Phase 6: presentation (1–2 weeks)
- Radio stations, DJ stingers and the full ambience mix.
- Photo mode (free camera, filters, poses): ZZZ and GTA players share a lot of screenshots.
- A title screen and an attract mode that flies over real cities.

## Quick wins (each a day or less)
1. Hide the space HUD and LEO objective on Earth streets.
2. Spin and steer the wheels of the current cars, by splitting the wheel triangles at load (a stopgap until the
   new rig).
3. Skid marks and tyre smoke.
4. Brake-light glow and headlight cones at night.
5. Speed FOV and camera shake.
6. Tie the traffic AI to the new signal props.
7. A first engine sound (a simple oscillator engine is enough to change the feel).

## How we'll know it's working
- A 30-second clip of driving through Tokyo at night that a stranger would believe is a shipped console game.
- Players stay on Earth more than 10 minutes a session (telemetry, opt-in).
- Phone: a steady 30 fps on a mid-range Android in Shibuya at night with traffic.
