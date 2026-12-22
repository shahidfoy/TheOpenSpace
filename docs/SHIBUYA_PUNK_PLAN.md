# Shibuya punk and dynamic comic art: the plan

A review of the game as it plays in Shibuya (midday and 21:00, on foot, Dec 2026), the visual bugs found, and the
plan for a **Shibuya punk, dynamic comic** layer on top of the anime street look in `EARTH_ART_DIRECTION.md`.

## What the game looks like now

- **Structure is strong.** Real PLATEAU buildings, kerbs and rails, real traffic and a VRoid crowd, an ink outline
  pass, a vibrance grade, comic panels for story beats (`src/ui/comic.js`).
- **The street reads clean, not punk.** Walls are pale and bare above the ground floor, and the art on signs and
  screens is tidy flat colour with system-font lettering. Nothing is torn, layered, sprayed or stuck on.
- **Action has no comic language.** A blow lands with a white star and sparks. There are no sound-effect words,
  no impact frames, no speed lines.

## Critical visual bugs

| # | Bug | Where | Fix |
|---|---|---|---|
| B1 | **The player is a black silhouette at night.** Dark outfits get no readable light after dark. | player VRM materials, `earthView.updateWorld` | A night fill and a coloured neon rim on the player and squad, following the street's light level. |
| B2 | **A pedestrian glows solid white.** A light tint on a dark outfit is multiplied by the brightness gain (up to 25x) with no ceiling, then bloom spreads it. | `npcRecolor`, `liteMaterial` in `npcVrm.js` | Cap the recoloured brightness, and cap how bright a tint may be. |
| B3 | **Big screens cut their graphics in half** ("OPEN S", "'HE OP"). A screen narrower than the feed shows only its middle. | `plateau.js` `extras`, `wideScreens.js` | Feeds drawn in three shapes (wide, square-ish, tall); each screen takes the nearest shape and letterboxes the rest. |
| B4 | **Screens look like missing textures.** The brown and orange striped "NEWS" card reads as a placeholder. | `wideScreens.js` | New feed artwork (A4). |
| B5 | **Stand-in lamps and glows floated off cars.** | `carGlow.js`, `vehicleModels.js` | Fixed in this same pull request. |
| B6 | **Rooftop billboards and blade signs are flat colour cards** with system fonts: they read as placeholders next to the inked world. | `signs.js` | New sign artwork (A3). |

## The art direction: Shibuya punk, dynamic comic

Keep the warm anime city. Add a loud, hand-made layer on top of it:

- **Palette:** ink black, paper white, and four spot colours: hot pink `#ff2e88`, acid yellow `#f7f21a`,
  cyan `#19d3ff`, blood orange `#ff5a1f`. Used at full strength, in flat fills.
- **Line:** heavy black outlines with a white keyline, as on a sticker. Slanted, never level: everything leans 4-12°.
- **Tone:** halftone dots and speed lines for shading, never gradients.
- **Lettering:** katakana sound effects (ドン, バン, ザッ, ガッ, ゴゴゴ), chunky italic capitals, hand tags.
- **Wear:** torn paper edges, tape corners, overpasted layers, drips.
- **No real brands, bands or artworks.** Everything is drawn by the game's own code, on canvases, at load. No
  generated 3D models and no downloaded textures.

## The assets

| # | Asset | What it is | Files |
|---|---|---|---|
| A1 | **Punk art atlas** | One canvas atlas of ~48 pieces: die-cut stickers, slap tags, throw-up lettering, paste-up posters (gig bills, "wanted" sheets, manga panels), halftone bursts. Drawn with shared helpers (`halftone`, `burst`, `speedLines`, `tornRect`, `stickerText`). | `src/render/art/punkArt.js` (new) |
| A2 | **Street paste-ups** | The atlas pasted on Shibuya's real walls at eye level: clusters of posters and stickers under every blade sign and along the survey's street fronts. One instanced mesh, lit as a printed surface, lifted off the wall by a polygon offset. | `src/render/osm/pasteUps.js` (new), `plateau.js` |
| A3 | **Comic signs** | The rooftop billboard and blade sign atlases redrawn in the style: ink borders, halftone, bursts, slanted lettering, the spot palette. Same copy, same placement. | `signs.js` |
| A4 | **Comic screens** | Screen feeds as animated comic pages: speed-line wipes, a sound-effect card, a halftone clock, a "wanted" card, a headline strip. Drawn per shape (B3). | `wideScreens.js`, `plateau.js` |
| A5 | **Comic combat FX** | World-space sound-effect words and impact bursts where blows land, a slash of speed lines on heavy hits, a burst on a knockout. Pooled sprites from their own small atlas. | `src/render/art/comicFx.js` (new), `streetFight.js` (the sword's cuts land through its `damage`) |
| A6 | **Comic screen layer** | Speed lines round the screen edge at a sprint or high road speed. (The halftone filter over the whole view already exists: photo mode's MANGA filter, `post.js` uFilter 1, so none is added.) | `src/ui/speedLines.js` (new), `earthView.js` |

## Beyond the Scramble: the rest of Shibuya

A tour of the zone on foot (Dogenzaka, Spain-zaka, Miyashita Park, the east side by Hikarie, the streets south
along the Shibuya river, Udagawa) found the art reaching only the lanes behind the Scramble:

| # | Where | What's wrong | The fix |
|---|---|---|---|
| S1 | Dogenzaka, Miyashita, the east side, the streets south | Shopfronts stop at the edge of the Udagawa box: every other street front is bare glass and blank concrete, with no signs, stands, flags or lanterns at street level. | `shopfronts.mjs` also dresses the walls of the buildings the survey records with a shop ground floor (`flags & 2`), outside the lanes a little sparser; the paste-ups follow them (A2 places by the shop pieces). |
| S2 | Same | No posters or stickers anywhere but the lanes. | Follows from S1: paste-ups cluster on the new fronts too. |
| S3 | Everywhere | Clean, empty walls read as a business district, not Shibuya. | The paste-ups' density with distance from the core stays modest so the office blocks keep some calm. |

## Order of work

1. B2, B1: the two character bugs (small, isolated).
2. A1: the art helpers and the atlas. Everything else draws with them.
3. A3, A4 with B3, B4, B6: signs and screens.
4. A2: paste-ups on the walls.
5. A5, A6: comic effects in play.
6. S1-S3: shopfronts and paste-ups beyond the lanes (rebuild the zone: `node scripts/plateau/build-shibuya.mjs`).
7. Check by day and at night in Shibuya, build, changelog, pull request.

## Rules for new pieces

- Draw with the helpers in `punkArt.js`; never a gradient, never a level baseline.
- Text is the game's own invented names or generic shop words.
- One draw call per kind of thing (atlas + instancing). Nothing here may add more than ~2 MB of texture memory on
  phones: atlases are halved on the mobile quality setting.
- Night: printed things (paste-ups) take the street's light; lit things (signs, screens) glow.
