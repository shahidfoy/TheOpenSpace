# Third-party assets and data

The game's **source code** is MIT licensed (see [LICENSE](LICENSE)). The assets below are **not** covered by
the MIT License: each keeps the licence of its creator. If you reuse or redistribute one, follow its licence
(most need attribution, and one data set is non-commercial).

Full per-file credits live next to the files:

| Folder | What | Licence | Credits |
|---|---|---|---|
| `public/models/` | Player mechs, enemy mech, ships, drone, satellite | CC BY 4.0 (Sketchfab creators); others procedural (MIT, built by `blender/`) | [CREDITS.txt](public/models/CREDITS.txt) |
| `public/characters/*.vrm` | Playable VRoid characters and outfits | VRoid Hub terms set by each author: modification, redistribution and commercial use allowed | [CREDITS.txt](public/characters/CREDITS.txt) |
| `public/characters/toma.vrm`, `sena.vrm` | The two lead characters, Toma and Sena | Made for this project (VRoid Studio and `blender/leads`); terms in each file: no redistribution apart from this game | [CREDITS.txt](public/characters/CREDITS.txt) |
| `public/characters/creator/*.vrm` | What the character creator starts from: a male and a female body, four heads of hair and a skirt | pixiv's beta VRoid sample models, released under CC0; cut down by `scripts/creator-lab/slim.mjs`. The faces, hairstyles, clothes and accessories are made in code (`src/creator`) | [CREDITS.txt](public/characters/CREDITS.txt) |
| `public/characters/crowd/people/*.vrm` | 38 everyday people for the streets | Made with this game's character creator from the same CC0 sample models (`scripts/crowd-lab`) | [CREDITS.txt](public/characters/CREDITS.txt) |
| `public/characters/creator/tiles/` | The pictures on the creator's tiles | Taken of the game's own creator by `scripts/creator-lab/tiles.js` | this row |
| `public/cards/mythics/`, `public/vend/pack-*.webp`, `packs.webp`, `foils.webp` | The pictures on the Mythics cards and their packs | The dragon, the relics and their painted skies are sculpted in code for the cards (`scripts/card-lab`); the phoenix, the serpents, the tortoise, the sheep and everything round the people are sculpted in code in Blender (`scripts/card-lab/blender`), with lightning shaped after photographs of it (none of them used), and so is the city behind the four Ryfts, which are this game's own models (`src/render/mission/ryftModels.js`); Ember is this game's own fox in its galaxy form (`src/render/eden`), drawn by the game; the gods and spirits with a human shape are made with this game's character creator from the same CC0 sample models. All but Ember are then worked up by code as art prints in the manner of the 109's posters and of old prints (`scripts/card-lab/prints.js`). The masks that keep the holographic foil behind the figure (`*-h.webp`) come from the same code; those for while it moves (`*-hs.webp`) follow the loops (`scripts/card-lab/nft-masks.py`). The loops (`*.mp4`) are the same prints set moving by the same code; Ember's is the game's own movement. Some poses start from the animation clips below | this row |
| `nft/mythics/` | The same cards as NFTs: a video and a still of each, plain and holographic | Made from the cards above by `scripts/card-lab/nft.mjs` | this row |
| `docs/characters/` | Concept pictures of the two lead characters, Toma and Sena (not used by the game) | Made for this project with OpenAI's image model by `scripts/character-concepts.mjs`; not covered by the MIT licence | this row |
| `public/characters/anims/` | Character animation clips, baked into game-only `.bin` packs | Mixamo (Adobe) and the katana pack's terms (see note below) | [CREDITS.txt](public/characters/CREDITS.txt) |
| `public/vehicles/` | Cars and other vehicles | Generated with the Tripo3D API on the owner's paid account (outputs owned by the account holder) | [CREDITS.txt](public/vehicles/CREDITS.txt) |
| `public/audio/music/` | The soundtrack and the car radio's songs | Made for this project: written in [`music/songs.py`](music/songs.py), played with CC0 recordings of real instruments (listed in the credits); MIT, like the code | [CREDITS.txt](public/audio/CREDITS.txt) |
| `public/audio/sfx/` | The sound effects: engines, tyres, crashes, blows, blades, guns, voices, sirens, trains | Cut by [`music/sfx.py`](music/sfx.py) from CC0 recordings on freesound.org (listed in the credits) | [CREDITS.txt](public/audio/CREDITS.txt) |
| `public/textures/veg/` | Leaf, flower and bark atlas for the plants | Procedural (MIT): modelled and baked by `blender/build_foliage.py`, no outside sources | this row |
| `public/textures/rooms/` | The twelve shop interiors behind the streets' glass (colour, and depth with what glows) | MIT, like the code: modelled from plain shapes, lit and rendered by [`blender/build_rooms.py`](blender/build_rooms.py). Every shop, label and record sleeve is made up. Lettering is set in the fonts Blender ships (Noto Sans CJK and Inter, SIL OFL 1.1) | this row |
| `public/models/shibuya_kit.glb` | What stands along the street from Hachiko to the 109: lamps, bus stop, ramen cart, bikes, machines, shutters, stands; and in the streets off it (Center-gai, Dogenzaka, Miyashita, Spain-zaka) an arch, capsule machines, clothes rails, lantern stands, bill columns, seats, flower pots, wall lamps and painted tiles, and cases and trim for the bare boxes and stair heads of the survey; with their print sheet | MIT, like the code: built and painted by [`blender/build_shibuya_kit.py`](blender/build_shibuya_kit.py). Every shop, drink and company is made up. Lettering is set in the fonts Blender ships (Noto Sans CJK and Inter, SIL OFL 1.1) | [CREDITS.txt](public/models/CREDITS.txt) |
| `public/models/paris_kit.glb` | What stands at the Paris landing in the Marais: café tables, awnings, kiosk, advertising column, fountain, lamps, flower stall, with their print sheet | MIT, like the code: built and painted by [`blender/build_paris_kit.py`](blender/build_paris_kit.py). Every café, show, paper and shop is made up. Lettering is set in a font Blender ships (Inter, SIL OFL 1.1) | [CREDITS.txt](public/models/CREDITS.txt) |
| `public/models/newyork_kit.glb` | What stands along the finished stretch of Christopher Street, New York: crook lamps, newsstand, hot dog cart, scaffold shed, bookshop front, stoop, bulbs, with their print sheet | MIT, like the code: built and painted by [`blender/build_newyork_kit.py`](blender/build_newyork_kit.py). Every shop, paper and company is made up. Lettering is set in Inter, which Blender ships (SIL OFL 1.1) | [CREDITS.txt](public/models/CREDITS.txt) |
| `public/models/london_kit.glb` | What stands at Covent Garden, where you land in London: lanterns, telephone and pillar boxes, market barrows, tea kiosk, pub benches and board, flowers, strings of bulbs, with their print sheet | MIT, like the code: built and painted by [`blender/build_london_kit.py`](blender/build_london_kit.py). Every pub, stall and company is made up; no crown or cypher. Lettering is set in the font Blender ships (Inter, SIL OFL 1.1) | [CREDITS.txt](public/models/CREDITS.txt) |
| `public/planets/` | Planet and moon surface maps | CC BY 4.0 (Solar System Scope) and NASA / USGS public domain | [CREDITS.txt](public/planets/CREDITS.txt) |
| `public/sky/` | Star catalogue, constellation lines and names | BSD-3-Clause (d3-celestial, Olaf Frohn) | [LICENSE-d3-celestial.txt](public/sky/LICENSE-d3-celestial.txt) |
| `public/data/cables.json` | Submarine cable routes | **CC BY-NC-SA 3.0** (TeleGeography): non-commercial, share-alike | [planets/CREDITS.txt](public/planets/CREDITS.txt) |
| `public/textures/detail/` | Ground detail: material grain (asphalt, concrete, tile, brick, metal, paving) and street wear (cracks, tar, cuts, oil, worn paint, a manhole cover) | MIT, like the source: painted from code by [`scripts/build-detail.mjs`](scripts/build-detail.mjs), no photo, scan or font in them | the script |
| `src/data/lanes.js` | Lane counts of a few highways, and where their lines run | **ODbL 1.0**: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | this row |
| `public/rail/fast.json` | The world's high-speed railway lines, thinned (built by `scripts/fetch-hsr.mjs` and `scripts/build-hsr.mjs`) | **ODbL 1.0**: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), a derived database under the same licence | this row |
| `public/draco/` | Draco mesh decoder | Apache-2.0 (Google) | three.js distribution |
| `public/vend/` | Pictures of what the vending machines sell | MIT: made for this game, photographed from its own shapes (`scripts/vend-lab/`) | this row |

Data fetched at runtime (not stored in this repo): map tiles by OpenFreeMap (OpenMapTiles schema; data © OpenStreetMap
contributors, ODbL), AWS Terrain Tiles, Sentinel-2 cloudless by EOX (CC BY 4.0),
NASA GIBS imagery, GDACS / NOAA NHC storm feeds, and the cyber-threat feeds listed in the README. Each is
subject to its provider's terms.

## Notes for forks

- **Commercial forks** must drop or replace `public/data/cables.json` (non-commercial licence).
- **Animations** are shipped only as baked game data (`vrm.bin`, `loco.bin`, `katana.bin`), never as raw FBX:
  Mixamo's terms allow animations inside a game but not redistributing the source files. To rebuild or change
  them, download your own copies and run the matching script in `scripts/`. Don't commit `.fbx` files.
- Keep the CC BY 4.0 credits when you ship the models or planet maps.

Adding a new asset? Add its source, author, licence and any modifications to the `CREDITS.txt` in its folder in
the same pull request. Assets with no clear licence that allows redistribution can't be merged.
