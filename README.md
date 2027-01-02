# The Open Space

A real-time space economy game that runs in the browser, built with Three.js. Mine, build and haul across the real solar system, then drop to Earth to walk, drive, fly and fight through its real cities, alone or with up to three friends. Planet and moon positions come from real ephemerides, so every distance and travel time matches the actual solar system right now. At light speed the Sun is 8.3 minutes away.

**▶ Play it now: [tamamogram.com/p/the-open-space](https://tamamogram.com/p/the-open-space)** (runs in any modern browser, on phone or desktop).

[![CI](https://github.com/shahidfoy/TheOpenSpace/actions/workflows/ci.yml/badge.svg)](https://github.com/shahidfoy/TheOpenSpace/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/shahidfoy/TheOpenSpace?sort=semver)](https://github.com/shahidfoy/TheOpenSpace/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

## Run

You need Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev          # http://localhost:5173  (add ?dev=1 for time-warp buttons in Settings)
npm test             # unit tests
npm run build        # static output in dist/
npm run preview      # serve the build locally
```

## 3D models (Blender)

Hero models (Kestrel skiff, Mule hauler, colony seed ship, utility drone, articulated loader mech, Eden ring core, and the LEO junk set) are built by a Blender Python script, so they can be tweaked and rebuilt. The seed ship, Eden station and most of the junk are procedural (lathed hulls, lattice trusses, ribbed modules, lit window bands). The Kestrel, the hauler, the drone and the dead satellite are CC BY models from Sketchfab (credits in `public/models/CREDITS.txt`) that the script imports from `../game-assets/ships/<name>/original.glb` (or `TOS_ASSETS`), rescales, fits with the game's anchors and re-exports with WebP textures; without those originals it falls back to the procedural versions. Exports are Draco-compressed (about 2 MB for the six ship/station files; decoder in `public/draco/`):

```bash
"C:\Program Files\Blender Foundation\Blender 5.1\blender.exe" --background --factory-startup --python blender/build_models.py -- public/models
```

Add a second path after `public/models` to also render preview PNGs, and model names after that to rebuild only those (e.g. `-- public/models previews mech`). Conventions: Blender forward is -Y, up is +Z; empties named `anchor_*` mark nose/exhaust points the game reads; the mech's parts (`pelvis`, `torso`, `head`, `arm_*`, `thigh_*`, `shin_*`, `foot_*`) have their origins on their joints, ready for animation. Every face gets box-projected UVs in metres, and materials are matched by name at runtime (`src/render/materials.js`) and swapped for a procedural PBR set: panel lines, rivets, vents, grime, worn paint chips, gold MLI foil, solar cells and lit windows, all generated at boot with no texture downloads. If a GLB fails to load, the game falls back to procedural meshes.

## Real sky data

The background sky is the real one: 25,723 stars to magnitude 7.5 (Hipparcos / Yale Bright Star catalogue) at their true positions and B-V colours, constellation figures and bright-star names, packed from [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3, licence in `public/sky/`). The Milky Way, Magellanic Clouds and Andromeda are drawn in true galactic coordinates. To regenerate:

```bash
npm pack d3-celestial && tar -xzf d3-celestial-*.tgz
node scripts/build-sky.mjs package/data
```

## Real planets

**Real-time ephemeris** (`src/sim/orbits.js`): planets and Pluto use JPL's Keplerian elements with secular rates (Standish, fit to DE405), plus Jupiter–Saturn perturbation terms fitted to VSOP87; Ceres uses current MPC osculating elements. The Moon comes from a truncated ELP-2000/82 lunar theory (Meeus ch. 47), Europa from the IMCCE L1.2 Galilean-satellite theory, and Titan from Meeus ch. 46 (Harper & Taylor). Checked against Astronomy Engine and PyEphem: planets within ~0.03° over 1990–2045 (Mercury, Venus and Earth within ~0.01°), the Moon within ~60 km, Europa within ~300 km, Titan within ~0.1 Saturn radii. Time is converted from UTC to Terrestrial Time (+69.2 s) for the theories.

Every world uses a real surface map (Solar System Scope CC BY 4.0 and NASA/USGS public-domain mosaics; credits in `public/planets/CREDITS.txt`). Earth has day, city lights, clouds and ocean glint. Each body is oriented with its IAU pole direction (including pole drift, the Moon's librations and Europa's and Neptune's periodic terms) and rotates to its true prime-meridian angle for the current moment (Earth via the Earth Rotation Angle, so the day/night line is within ~0.01° of reality), so the real hemisphere faces the Sun; Saturn's rings sit in its true equatorial plane (nearly edge-on in 2025-26). Station views fly a real-time orbit (Earth: ~105 min), and the Sun and parent worlds sit at their real directions and angular sizes. The map's TRUE SCALE switch shows real distances and real sizes together.

## Flying down to Earth

At Eden tap **DESCEND TO EARTH**: you enter the atmosphere 100 km above the station's real ground point and fly a spaceplane over the real planet. Terrain heights stream from AWS Terrain Tiles (Terrarium: SRTM/GMTED/ETOPO1) and imagery from Sentinel-2 cloudless 2016 by EOX (CC BY 4.0), as level-of-detail Web-Mercator tiles around a floating origin with the horizon curved in the shader. The Sun sits where it really is for that place and moment (night side shows city lights). Pick real **Destinations** (Singapore, Mount Fuji, Tokyo, Everest, Dubai, Paris, New York, Rio, Sydney…) and fly yourself or use **AUTOPILOT**: long legs climb into the hypersonic corridor (~7.6 km/s at 60–85 km) and glide down on approach, so Singapore → Mount Fuji takes ~25 minutes of real time. Climb above 80 km to return to orbit. Between 82 and 138 km the entry corridor is full of **re-entry debris** (dead satellites and spent stages sinking out of LEO, glowing hotter as they fall): fly within a few hundred metres and the tractor beam reels a piece in. The hold carries 30 t and is delivered to Eden when you return to orbit (`src/render/reentryDebris.js`). Code: `src/render/earthView.js`.

**Real buildings and roads** (`src/render/osm/`): below ~9 km the game streams OpenStreetMap vector tiles (OpenMapTiles schema, served free by [OpenFreeMap](https://openfreemap.org), no key) around you. A worker extrudes every building to its mapped height and lays roads, tracks and railways as ribbons; the main thread drapes them on the terrain and bends them with the planet. Windows light up after dark. Data © OpenStreetMap contributors (ODbL).

**Railways** (`src/render/osm/railways.js`, `trains.js`): every railway in the map tiles gets rails, sleepers and catenary; the subway runs in tunnels at its mapped depth; under the streets the mapped passages are joined into tiled concourses with stairs from the pavement and down to every platform (`src/render/osm/under/`), and under Shibuya's scramble they are the real station's own, floor by floor (`src/data/shibuyaUnder.js`), down to the Toyoko and Fukutoshin platforms, as are its JR station above them, the Ginza Line's gates and Keio's station in Mark City (`src/data/shibuyaJr.js`, `shibuyaGinza.js`, `shibuyaKeio.js`, `src/render/osm/jr/`); stations stand where they are mapped, with their real names on the boards; trains run on all of it, from one map tile to the next. Board one at a platform (E) and ride it in real time (`trainRide.js`): its own car to walk through, passengers, the next-station screens, the chimes, and off again at any station. In Japan each line's real colour and train formation come from `public/rail/jp-lines.json`, built from OpenStreetMap's route relations by `scripts/fetch-jp-rail.mjs` and `scripts/build-jp-rail.mjs` (© OpenStreetMap contributors, ODbL 1.0: the file is a derived database under the same licence). Which track belongs to which line (`public/rail/jp-tracks.json`, `scripts/fetch-jp-tracks.mjs`) and the low bridges at level crossings (`src/data/levelBridges.js`, `scripts/fetch-level-bridges.mjs`) come from the same source under the same licence. Elsewhere the trains of each region are in `src/data/fleets.js`, and the high-speed lines, from the same source and under the same licence, in `public/rail/fast.json` (`scripts/fetch-hsr.mjs`, `scripts/build-hsr.mjs`).

**On foot on Earth** (`src/render/earthWalk.js`, `src/render/osm/streetParkour.js`): below 400 m tap LAND · ON FOOT (or pick Walk Shibuya in Earth drop) and your wardrobe character steps out. It is the same parkour controller as the ship, but the floor is the real terrain and the walls are the real OpenStreetMap building outlines, so you can climb, wall-run and mantle onto any building on the planet. TAKE OFF calls the craft back.

**Driving and street races** (`src/render/drive/`): on foot, CALL A CAR puts one on the nearest real road (or pick Drive New York / Street race · Monaco in Earth drop). Arcade car physics sample the terrain under all four wheels (slopes, crests, jumps) and collide with the real building outlines; Space is the handbrake for drifts, Shift a boost. STREET RACE grows a ~2.6 km route along the real road network with a gate every ~180 m; beat your best for credits. Car models are generated with Tripo3D (`scripts/tripo-generate.mjs`, `scripts/build-vehicles.mjs`).

**Bikes, planes and hang gliders**: on foot, pick a car, motorbike, bicycle or skateboard (bikes lean into turns with your character on the saddle), or launch a hang glider or light aircraft. The glider has no engine: it stays up on ridge lift (the real live wind blowing up the real terrain under you) and daytime thermals; the plane has a throttle, stalls below flying speed and lands on any flat ground. EJECT drops you back into your exosuit. Rider and pilot poses are procedural (`src/render/chars/poses.js`), so they fit any character.

**Earth drop**: aboard your ship, the holo globe on the command deck (or the EARTH DROP button) lists destinations and activities; pick one to drop straight there instead of entering from 100 km. Activities still being built are listed as coming soon (`src/data/activities.js`).

**Earth, 2087** (`src/render/futureEarth.js`): the real planet and its real cities, with two pieces of an imagined future in the sky: a space elevator rising from the strait off Singapore (1.3° from the equator) to an equatorial orbital ring at 600 km that arcs across the sky. Day and night still follow the real Sun.

## Eden, the mothership

Eden is the hub you walk around between expeditions (press **E** to use things, **M** for the deck plan). It is one continuous deck with seven areas:

- **Command Bridge**: walk up to the navigation table. A spiral-galaxy hologram shows the selected world, and the table lists every destination with a preview, its activities and how to get there. Pick a game mode, then **LAUNCH**. Shibuya, New York, Singapore, the rest of Earth and the holo-sim are playable now. The Moon and Mars open once you've founded an outpost there with a Seed Ship. Alien worlds and deep space are listed as planned. The ship status and expedition log are on screens around the room.
- **The Garden**: plant the seeds you bring back from expeditions in hydroponic beds. They grow in real time, even while you're away, and you harvest them for more seeds, research data (RD) and pressed specimens. There's a great tree, pools and a waterfall.
- **The Collection**: a glass case for every collectible, each with its rarity, category and origin. Ones you haven't found yet show as dim holograms.
- **Research Lab**: analyse what you found to earn RD, then spend RD on upgrades (faster growth, more garden beds, better expedition finds, faster analysis). At the sorting bench you pour coloured liquids from flask to flask until each has one to itself: no clock, no score. The holo-sim gate is here too.
- **Hangar**: your Kestrel on a turntable. Pick a paint scheme for it here, and every Kestrel you fly takes the same livery.
- **Quarters**: a lounge with a sofa you can sit on, a bed that dims the lights, a wardrobe, lockers, a display shelf for three favourite finds and the room's accent colour.

**Expeditions**: leave from the bridge and come back with **⌂ EDEN**. You get a report of what you brought home: seeds after 45 s on the ground, discovery rolls after 90 s (the Expedition Scanner upgrade improves the odds) and RD. **Game modes**: Open World is fully playable. Story Missions, Survival, Creative and Multiplayer are partial, and the table lists what each one has now and what's still to come. Eden's state is saved locally (`openspace_eden`).

## Exploring together

Invite up to three friends to walk about Eden, train in the sim, and go through the streets of Earth with you, on foot or driving. How it works and what it does not do: [docs/EXPLORING_TOGETHER.md](docs/EXPLORING_TOGETHER.md).

## Extraction missions

Shibuya: Temporal Breach, alone or in a crew of up to four, from the start menu or the mission table on Eden's bridge. How to play, host and add missions: [docs/EXTRACTION_MISSIONS.md](docs/EXTRACTION_MISSIONS.md).

## Shibuya's arcades

Four real game centres stand at their real addresses (`src/data/arcades.js`): GiGO Shibuya, Taito Station Shibuya, GiGO Shibuya Miyamasuzaka and Adores Shibuya. Walk up to one (the gamepad pins on the map, or the top of the GPS list) and press **E** to go in, and **E** again at a cabinet to play. Tamamo, where the games are listed, says where each one runs, and every play and its play time are counted there (`src/ui/plays.js`, by way of the function `functions/packages/arcade/play` at `/api/arcade/play`; the dev server counts nothing). Each game runs full screen, in a frame that can't open other pages or tabs, with a small tab at the left edge to leave by; Random Play picks one from `PICKS`. The three featured games have cabinets modelled for them (`src/render/arcade/heroes.js`), in different places in each arcade (`SPOTS`). Through the glass doors you see the real street, drawn live (`src/render/arcade/outside.js`). The crane machines are a game of their own: WASD moves the claw, **E** lets it down, **Q** stops, and the plushies you win are kept in your save (`src/sim/clawGame.js`). The fronts and rooms follow photographs of the real shops, with signs drawn for this project (`src/render/arcade/`). To put another game in a cabinet, add it to `REGULARS`. The Open Space itself is left out: it can't run inside itself.

## Live weather

Earth's clouds are real: after boot the game downloads the latest global true-colour mosaics from NASA GIBS (VIIRS on Suomi-NPP and NOAA-20, no API key, CORS-enabled), lays today's passes over yesterday's full map with feathered seams, and extracts cloud cover by comparing against the cloud-free Earth map (so deserts and ice caps aren't read as cloud). Each region shows its latest satellite pass, typically under 24 hours old; it refreshes every 30 minutes and falls back to a static cloud map offline. The same map drives the globe in orbit/map views and, during Earth flight, a cloud deck at ~2.2 km where real cover is filled in with fractal detail. Code: `src/render/weather.js`.

Earth's sea is live too. Near a coast the game asks the [Open-Meteo Marine API](https://open-meteo.com/en/docs/marine-weather-api) (no API key) for the swell, wind waves and sea temperature there, and builds the waves from them. Swell stops at harbour walls, waves grow with the wind and the open water it crosses, and they break as surf near the shore. Boats and swimmers ride the same waves that are drawn. Offline, the waves follow the wind. Code: `src/render/water/`. On the dev server, `?sea=2.5,14,300` forces a sea (height in m, period in s, direction it comes from) and `?wx=storm` a storm.

## Live cyber threats (MAP → CYBER)

A real-time threat globe: ransomware incidents posted on leak sites in the last 72 h (ransomware.live; shown by victim country and sector only, no names), the IPs hitting the most SANS ISC/DShield sensors (by network country), abuse.ch Feodo botnet command servers, and CISA's newest known-exploited vulnerabilities. Tap a country for details; INCIDENT LOG shows top groups, targets and sectors. US incidents are split by state: ransomware posts by the state named in the post itself (state names, "City, ST", ZIP codes; otherwise "state unknown"), attack sources and botnet servers by IP location (ip-api.com). The globe also shows the real submarine cable network (TeleGeography Submarine Cable Map, CC BY-NC-SA 3.0; rebuilt with `node scripts/build-cables.mjs`). For ransomware groups with solid public attribution (sanctions, indictments, major research; table in `src/data/ransomwareGroups.js`), pulses travel from the origin country's main internet hub to each victim along the shortest path over those cables, with straight links standing in for land fibre between landing stations. It is a plausible physical path, not a traced one; other groups stay "origin unknown" and get no route. Nothing is simulated.

Browsers can't read most of these feeds (no CORS), so a serverless function aggregates them: `functions/packages/threats/feed/index.js` (cached 10 min, ~20 KB JSON) is served at `/api/threats/feed` on the game's own domain. In dev, `vite.config.js` serves the same function locally.

## Players' reports

**Report a problem** (settings, the street's menu, the start menu) takes down where you are and how the game is running, and `functions/packages/reports/send/index.js`, served at `/api/reports/send`, makes an issue of it here. It needs `GITHUB_ISSUES_TOKEN` (see [.env.example](.env.example)). In dev nothing is filed. An issue made on Earth has a `?drop=lat,lon` link that puts you at the very spot in a dev build.

## Hosting

`npm run build` writes a static site to `dist/`, which any HTTPS static host can serve. **Every merge to `main` deploys to production.**

Progress is saved in the browser (`localStorage`), so it stays on the device and browser you play in.

## Controls

- **Pilot (third person):** left stick to fly, drag anywhere to steer, hold MINE on salvage or rock (the amber bracket marks your target), ▲ to rise, BOOST. Desktop: WASD, drag/arrows, R/F, Space, Shift.
- **On foot in the cities:** WASD to move, drag to look, Shift to sprint, Alt to walk, Space to jump (twice for a double jump). Run at a wall to climb it. **E** takes a car or boards a train, **C** changes the camera, **O** is photo mode, **P** the phone, **M** the menu. On a phone: the stick (pushed past its ring to sprint) and the buttons on screen.
- **Fighting:** click or **J** attacks, **R** swaps weapon, **E** dashes, **F** or right-click blocks (just before a hit, it parries; with the pistol or a rifle out, right-click aims instead), **B** awakens, **Q** is the ultimate, **L** the launcher, **Tab** locks on, **Z X V** are the temporal arts.
- **Driving:** WASD or the arrows, Space for the handbrake, Shift to boost, **,** and **.** for the radio, **E** to get out once you have slowed. The full list is on the menu's CONTROLS page.
- **Mech (on foot):** at a base on a solid world (Moon, Mars, Mercury, Ceres, Europa, Titan, Pluto) tap DEPLOY MECH. Stick to walk, drag to orbit the camera, ▲ jetpack, SPRINT, hold DRILL at glowing deposits, walk back onto the landing pad to unload. Gravity is each world's real value. Earth has one too: at Eden, LAND drops you into a desert canyon with its own arena. The player suit is "NEXORION // The Neon Vanguard" by Atahan3D (Sketchfab, CC BY 4.0), rigged and skinned with a sword, animated with retargeted Mixamo and katana mocap; rebuild it with `blender --background --factory-startup --python blender/build_mech_player.py` (sources in `D:\TAMAMO\game-assets` or `MECH_ASSETS`; credits in `public/models/CREDITS.txt`). The HANGAR button on the surface sets its light and blade colours (saved per device). Arena enemies are "JSDF MECHA" by Kussa (Sketchfab, CC BY 4.0) in hostile liveries (`--lod` build, `mech_enemy.glb`). Without these files the game falls back to the procedural knight frame.
- **Map (top-down):** drag to pan, pinch/scroll to zoom, right-drag (or two-finger twist on touch) to rotate, two-finger drag up/down to tilt, tap a world to open it and teleport, launch or haul. SYSTEM shows real inclined orbits with drop lines to the ecliptic; DRIFT shows each planet's helix as the Sun moves 230 km/s around the galaxy (ecliptic tilted 60° to the galactic plane); GALAXY shows the Milky Way as mapped today (bar, Perseus / Scutum–Centaurus / Sagittarius–Carina / Norma arms, the Sun in the Orion Spur, Magellanic Clouds at real positions); COSMOS shows the observable universe on a log scale: Local Group, Virgo Cluster, Great Attractor, Shapley Supercluster, out to the cosmic microwave background.
- **Fleet autopilot:** in MAP, tap a world → AUTOPILOT FLEET, pick escorts (haulers add hold, a seed ship founds a base on arrival). The convoy flies a real intercept at the speed of its slowest hull. Send it and carry on where you are, or fly along in third person: fly around the convoy and salvage what you cross (LEO junk leaving Earth, asteroids in the Belt, ice in the Kuiper Belt, rare drifting contacts in open space). LEAVE FLEET any time and JOIN FLEET later; the fleet keeps flying offline.
- **Orbital fields:** each world has a realistic collectable field: dead satellites and spent stages in LEO, mass-driver canisters at the Moon, Phobos debris at Mars, belt asteroids at Ceres, water-ice ring particles at Saturn, Kuiper objects at Pluto.

## Code map

| Path | What |
|---|---|
| `src/data/bodies.js` | Real orbital elements (with secular rates), sizes, per-world resources and lore |
| `src/data/economy.js` | Resources, buildings, drives, techs, ships, objectives (balance lives here) |
| `src/sim/orbits.js` | Real-time ephemeris (planets, Ceres, Moon, Europa, Titan), real distances, map projection |
| `src/sim/state.js` | Sim tick, power/production, trips, offline catch-up, saves |
| `src/render/*` | Planet/sky shaders, PBR material generator, GLB loading, station/voyage/surface/map views, lens post pass |
| `src/ui/*` | HUD panels, touch joystick, keyboard; `edenUi.js` is the navigation table and Eden's station panels |
| `src/render/eden/*` | Eden's deck, one module per area (bridge, garden, museum, lab, hangar, quarters), plus the shared kit and the galaxy hologram |
| `src/render/veg/*` | The plants and green walls, built in code: the painted foliage atlas, every species (bark tubes and leaf cards) and the ivy and vines on walls, shared by Earth's streets and Eden |
| `src/data/destinations.js`, `gameModes.js`, `flora.js`, `collectibles.js` | What the navigation table offers, the game modes, garden species and collectibles: add entries here to extend them |
| `src/sim/eden.js` | Eden's persistent state: garden, collection, analysis, upgrades, livery, expedition rewards |
| `src/sim/mission/*`, `src/render/mission/*`, `src/ui/mission/*`, `src/net/*` | Extraction missions: rules, street, screens, co-op ([docs](docs/EXTRACTION_MISSIONS.md)) |
| `src/render/drive/*`, `src/render/osm/*` | Driving, races and police; the streamed city: buildings, roads, railways, stations |
| `src/render/chars/*`, `src/creator/*` | Characters, movement and fighting; the character creator |
| `src/audio/*` | Sound effects, music and the car radio |
| `functions/*` | Serverless functions served under `/api` |
| `test/*` | Unit tests (`npm test`) |

## Drive ladder (constant cruise)

| Tier | Drive | km/s | Earth→Moon | Earth→Mars (avg) | Earth→Sun |
|---|---|---|---|---|---|
| 1 | Chemical | 15 | ~7 h | months | months |
| 2 | Plasma Ion | 200 | ~32 min | ~13 days | ~8.7 days |
| 3 | Fusion Torch | 3,000 | ~2 min | ~20 h | ~14 h |
| 4 | Antimatter | 30,000 (0.1c) | 20 s | ~2 h | ~83 min |
| 5 | Relativistic | 150,000 (0.5c) | 20 s | ~25 min | ~17 min |
| 6 | Lumen | 299,792 (c) | 20 s | ~13 min | 8.3 min |

## Roadmap

**Playable now:** the real-time solar system, mining and fleets, Eden, open-world Earth on foot and in vehicles, city stories, the character creator, extraction missions, and exploring with friends.

**Planned:**

- **Destinations:** alien worlds and deep space.
- **Story:** an Eden-wide campaign across the Moon, Mars and alien worlds.
- **Survival:** oxygen, heat and supply management, and hostile alien biomes.
- **Creative:** building and placing structures, and sharing creations.
- **Multiplayer:** shared expeditions to any destination.
- **Economy:** automated trade routes, ship refits, contracts and bounties, a shared market and leaderboards.

## Contributing

Pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: `main` is protected, PR titles use
Conventional Commits, and releases are `vX.Y.Z` tags that publish a GitHub Release automatically. Please report
security problems privately (see [SECURITY.md](SECURITY.md)). Notable changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## License

The source code is released under the [MIT License](LICENSE). The 3D models, characters, animations, planet
maps and data files in `public/` keep their own licences (mostly CC BY 4.0, and one non-commercial data set):
see [ASSETS.md](ASSETS.md) before reusing them.
