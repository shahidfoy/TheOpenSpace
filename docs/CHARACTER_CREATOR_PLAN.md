# Character creator: the plan

An anime character creator inside the game, as deep as VRoid Studio where players need it, quicker to get a cool result from, and usable on a phone.
Status: **released** (0.53.0). Hair, faces, bodies, clothes and accessories are approved, and the creator screen works on computers and phone-sized screens. Not in it: the pause menu's way in, drawing on clothes and own text (phase 6), and a try on a real phone.

**How it is built** (`src/creator`, screen in `src/ui/creator`): a character is a small recipe (`recipe.js`), never a model file. `forge.js` builds it in a background worker and keeps the last ones on the device. `catalog.js` lists everything there is to choose, `mine.js` keeps the saved ones, `recall.js` remembers slow sums so that a change only builds what changed. Pictures on the tiles are made by `scripts/creator-lab/tiles.js`, then `tiles.mjs`. If the builder is changed so that the same recipe comes out differently, raise `BUILD` in `forge.js`. `link.js` makes and reads links: `<the game>#create` opens the creator, `<the game>#character=OS1…` opens it with that character. Everything after the `#` stays in the browser. Robot limbs go on before the clothes, which go over them as over any arm or leg (`limbWay` in `recipe.js`); only tights end where a robot leg begins (`roll` in `fit.js`). The drone flies by itself (`render/chars/dronePet.js`). Checks: `same.mjs` and `upset.mjs` (does the creator keep loading), `see.mjs` and `pet.mjs` (pictures), `shoot.mjs` (tiles).

## 1. What a player can do

1. Pick **male or female**, then one of 12 finished looks, or press **Surprise me**.
2. Change anything: face, eyes, hair, body, clothes, colours, accessories. Every tap shows on the character at once.
3. See them run, fight and sit, in the street's own light, before saving.
4. Save up to 10 characters, wear them in every mode with any class, share one as a short code, and be seen as them by friends in co-op.

Opened from the wardrobe on Eden, the start menu and the pause menu, the same places as the class picker.

## 2. Which VRoid parts may be used

Read on pixiv's own pages, 28 December 2026. This is a reading of the terms, not legal advice.

| VRoid models | In a character creator? |
|---|---|
| **Old beta samples:** the male and female base models, HairSample_Male, HairSample_Female, and beta AvatarSample_1 to 4 | **Yes.** pixiv has waived all copyright (CC0): "no particular limit when using them" ([list](https://vroid.pixiv.help/hc/en-us/articles/4402614652569)) |
| AvatarSample_A, B, C (the look we are aiming for) | **No.** Free for almost everything else, but "development of a character creation service using data contained in the sample model" is prohibited ([terms](https://vroid.pixiv.help/hc/en-us/articles/4402394424089)) |
| Anything else made in VRoid Studio, including Kuro, Toma, Sena and the crowd | **No** without a separate licence from pixiv (VRoid Studio terms, Articles 7(8) and 13(3)). They may still be played as finished characters |

- **The route, if the files are approved for download:** build the creator's heads and bodies from the CC0 models, and raise them to the look of A, B and C with our own face shapes, eyes, hair, textures, clothes and shading.
- Each downloaded file's own licence field is checked too, and the source is recorded in `ASSETS.md`. Sendagaya Shino and Sakurada Fumiriya are left out: pixiv's CC0 list does not name them.
- **Check the wardrobe we already have.** It lets a player put one VRoid character's hair or head on another, which may fall under the clause above. Ask pixiv, or replace it with the creator's own hair (phase 3).

## 3. What has been tried

**Hair look: being worked on until it is approved.** Two versions drawn entirely in code were rejected. The current one is built on pixiv's free (CC0) VRoid models from section 2:

![Fourteen characters](characters/creator-lineup.jpg)
![Their faces and hair](characters/creator-faces.jpg)
![Chest sizes A to E, same body and dress](characters/creator-sizes.jpg)
![Running in the game](characters/creator-in-game.jpg)

`scripts/creator-lab` takes the free models apart lock by lock, mixes and bends locks from several of them into a style, and paints them with our own strands, colours and shine. It softens the face, enlarges the eyes and paints new irises. It then writes an ordinary VRM file.

| Shown to work | Still to do |
|---|---|
| Six characters, 7,000 to 15,000 hair triangles each | A lighter version for phones; files are 18 to 25 MB and must be shrunk |
| Loaded by the game's own code: idle, running and a sword attack | Rifle, sitting, climbing and phones not tested |
| All hair, hoods, hood strings, hoodie hems, skirts and sleeves swing | Trousers do not |
| Women have five hip sizes and five butt sizes, set apart from chest size, with soft movement that settles; clothes follow and hands swing clear ([picture](characters/body-sizes.jpg)) | Standing, walking, running, sprinting, jumping; clothes at the largest size: leggings, pleated skirt, cargo trousers, shorts, cropped hoodie. Not in the city, sitting, climbing or with a rifle |
| Women have chest sizes A to E, with a slight, damped movement. Every body is an adult | Only E and smaller; not tried under armour or jackets |
| Skin under a top is cut away, so none shows through on a run | Not done for arms and legs |
| Hair, eye and clothing colours can all be changed | Clothes are the samples' own, recoloured. They are plainer than AvatarSample A, B and C |
| | More styles: braids, buns, curls, very short |

### The wardrobe, second version

![Eight outfits, front and back](characters/wardrobe-outfits.jpg)
![Women's outfits and swimwear](characters/wardrobe-women.jpg)
![Masks and glasses](characters/wardrobe-faces.jpg)
![Hairstyles, page 1: front, side and back](characters/hair-all-1.jpg)
![Hairstyles, page 2: front, side and back](characters/hair-all-2.jpg)
![Hairstyles, page 3: front, side and back](characters/hair-all-3.jpg)
![Hairstyles, page 4: front, side and back](characters/hair-all-4.jpg)
![Hats, ears and masks](characters/wardrobe-headwear.jpg)
![Fanny packs, belts, straps, chains and a tail](characters/wardrobe-bags.jpg)
![Running and sprinting, moved by the game's code](characters/wardrobe-moving.jpg)

| Slot | Made so far |
|---|---|
| Hats and ears | cat, fox, wolf, bunny and bear ears; curved, short, ram, dragon and neon horns, antlers, halo, ribbon; cap (also backwards), beanie, bucket hat, goggles, headset with or without cat ears |
| Masks and eyewear | respirator, oni half mask, zip-tooth cloth mask, light-up mask, cat-mouth mask with whiskers; light visor; aviator, cat-eye, round, slim, square and shield glasses; six pairs of clear glasses. Mask mouths sit on the wearer's own mouth, and all but the respirator are cut to the measured jaw |
| Steam and neon pieces | brass goggles, cog top hat, eyepiece, gas mask, shoulder plate, pocket watch, clockwork wings; ear fins, one-eye scanner, face lights, lit collar, lit shoulder plate, drone, light wings |
| Robot parts | arms with the shoulder or to the elbow; legs whole, to the thigh or to the knee; left, right or both; white, black or brass. Faces: full, screen (three moods), half, quarter, jaw |
| Clothes | crop top, tee, bodysuit, puffer, racing jacket, hoodie (also cropped), long coat, cargo trousers, shorts, pleated skirt, leggings, gloves, trainers, tall boots; long gown, short skirts, off-shoulder knit, corset, one-piece swimsuit, rash suit, sarong |
| Hair | 21 styles, 10 of them shown on the male model: messy, wolf cut, bobs, long, side ponytail, twin tails, braids, buns, box braids, locs, swept, tousled waves, topknot, ponytail, mohawk, long mane. Raider braids, cornrows, the undercut, spiky and slicked back were taken out at the user's request |
| Bags and extras | fanny pack at the waist or across either shoulder; belt with pouches or chain, harness, thigh strap, choker, neck chain, wrist screen, tail |

Each piece is fitted to the body, hair and clothes already on, so it can be put on either body. Colours can be changed on all of them.

Cap, beanie and bucket hat were checked on every hairstyle: hair is pressed under the hat, tails and buns drop below the brim, and spikes are hidden.

**Known faults:** the cross-body strap sinks slightly into the puffer at the armpit. Not tested: rifle, sitting, climbing, phones, or random mixes of pieces. Dressed files are 17 to 19 MB and 46,000 to 82,000 triangles before outlines, over the limit in section 4, so they must be slimmed before they can ship.

## 4. How it is built

A character is a **recipe**: a small piece of data (sex, sliders, part names, colours, stickers), never a model file. Each player's machine builds the character from it.
It is about 2 KB, so it fits in a save, a share code and a co-op message. It has a version number, so old characters keep opening as parts are added.

| Piece | How |
|---|---|
| **Body** | Two bodies of ours (male, female) with one shared layout and skeleton, so all clothes fit both. Sliders are blended shapes plus bone lengths |
| **Head** | One of ours for both, with sliders, eyelids, a mouth that opens, and the blink, talk and emotion shapes the game already plays |
| **Eyes, brows, make-up** | Drawn to a picture in layers: sharp at any size, any colour, different left and right |
| **Hair** | The generator, in five slots: fringe, sides, back, tied, extra. Saved as rules, so styles mix freely |
| **Clothes** | Modelled in Blender by script, as Toma's and Sena's were. Each garment follows the body sliders and names the skin it hides, so nothing pokes through |
| **Colour and prints** | Each garment has up to four colour zones, a pattern slot and sticker spots |
| **Accessories** | Fixed to a bone with move, turn and size. They tell the hair to make room: a cap flattens the crown, a hood hides the back |
| **Movement** | Swinging bones for hair, skirts, coats, straps and tails, using the system the game has |

The result has the same named skeleton as today's characters. Walking, sword and gun moves, sitting, falling, portraits and photo mode should therefore work unchanged. Phase 1 proves this before anything else is built on it.

**Limits per character:** 35,000 triangles, 8 materials, 1 second to build on a PC and 3 on a phone. On a phone, 18,000 triangles. A finished character is joined into few pieces after editing.

## 5. Against VRoid Studio

| | VRoid Studio | Ours |
|---|---|---|
| Start | Sample models | 12 finished looks, Surprise me with a lock on each part |
| Face shape, eyes, nose, mouth, ears | Sliders | About 40 sliders, plus **drag the face itself** |
| Eyes | Iris, highlight, white, lashes, lid lines | The same, plus two-colour eyes, 16 pupil shapes and glow |
| Brows, make-up, blush, freckles, scars | Paint and presets | Presets as movable layers |
| Hair presets | Fringe, back, sides, extra | The same slots plus tied hair, 60 pieces at launch |
| Drawing your own hair | Yes, strokes on a guide | Yes, in phase 6: draw a lock, then lift, curl, thin or mirror it |
| Hair swing | Set by hand | Automatic, with one "stiff to floppy" slider |
| Body | Sliders | About 20 sliders |
| Clothes | Layered presets, adjustable shape | Layered, adjustable fit, four colour zones |
| Painting textures | Full layers and brushes | Colours, patterns, stickers and text first; a brush in phase 6 |
| Accessories | Ears, tails, glasses, imported items | More kinds, but no imported items at first |
| Expressions | Editable | 12 ready ones, with a strength slider |
| Pictures | Photo booth | The game's photo mode |
| VRM export | Yes | Phase 7, possible because every part is ours |
| **Phone browser, nothing to install** | Separate app | **Yes** |
| **See it fight and run at once** | No | **Yes** |
| **Undo, compare, share code** | Undo | **All three** |

**Where VRoid stays ahead at launch:** free painting, hand-drawn hair, and the sheer number of clothes its community has made. Phase 6 closes the first two.

## 6. What is in the first full catalogue

Style: anime cel shading; Shibuya street, techwear, drifter and Y2K; clear silhouettes; one bold idea in each piece. Every garment comes in both fits, and anything may be worn by anybody.

| Slot | Count | Such as |
|---|---|---|
| Fringe | 14 | straight, swept, curtain, spiky, one eye covered, choppy, parted, none |
| Sides | 8 | long locks, face-framing, tucked, shaved, side braids |
| Back | 18 | wolf cut, spiky, bob, long straight, wavy, curls, afro, locs, undercut, mullet, buzz cut |
| Tied and extra | 20 | ponytails, twin tails, buns, space buns, braids, loose strand on top, streaks |
| Hats | 10 | cap, backwards cap, beanie, bucket hat, beret, hood up, headphones, headband, goggles, straw hat |
| Masks and face | 12 | cloth mask, respirator, half oni, fox, skull, LED visor, eyepatch, round and sharp glasses, plasters |
| Tops | 14 | tee, long tee, tank, crop, shirt, turtleneck, hoodie, jersey, sailor top |
| Outerwear | 10 | bomber, open hoodie, leather, puffer, haori, long coat, vest, varsity |
| Pants and skirts | 14 | cargo, joggers, wide trousers, ripped jeans, shorts, pleated skirt, hakama, leggings |
| Shoes and socks | 14 | high-tops, chunky trainers, combat boots, platforms, sandals, loafers, long socks |
| Bags and belts | 10 | **fanny pack at the waist, hip or across the chest**, sling bag, backpack, belts, chains, key charms |
| Hands, neck, body | 14 | gloves, wraps, chokers, scarf, ties, earrings, piercings, tattoos |
| Ears, horns, tails, tech | 12 | cat, fox, wolf, horns, halo, three tails, machine arm, machine leg |

170 pieces. Hair: any root and tip colour, streaks and inner colour. Skin: natural tones first, then fantasy ones.

## 7. The screen

- **Character in the middle, always.** Camera goes to what is being changed: face, feet, back.
- **Tabs:** Looks, Face, Eyes, Hair, Body, Clothes, Extras, Colours. Picture tiles first; sliders behind "Fine-tune".
- **Phone, upright:** character on the top half, tiles under the thumb, one slider at a time. PC: tiles at the left, sliders at the right.
- **Always there:** undo and redo, reset this part, compare with before, turn, light (day, night, neon), pose (stand, run, fight, sit).
- Look and wording follow the rest of the game's menus. Everything works by keys, mouse and touch.

## 8. Order of work

Each phase is its own pull request and can be played. **A phase is not done until it passes its gate.**

| # | Phase | Gate |
|---|---|---|
| 1 | **One face and two bodies.** Head, both bodies, skeleton, eyelids, expressions, painted eyes, shading. Plain T-shirt, shorts and three hairstyles | Judge scores the face 8 or more, front, side and three-quarter. Every move in the game plays without breaking. **You approve the look** |
| 2 | **Hair.** All five slots, 20 pieces first, colours, swing, phone version | No bald gaps from 12 directions in any mix. Within triangle limits. Judge 8 or more on 20 random mixes |
| 3 | **The creator itself.** Screens, sliders, undo, saving, start menu and wardrobe. 10 garments. Replaces the wardrobe's hair swap | A new player makes a character they like in under 3 minutes on a phone. Old saves still load |
| 4 | **Clothes and accessories.** The rest of the catalogue, colour zones, patterns, hats against hair | 200 random outfits at the slider extremes in 6 poses: a script counts skin showing through; none visible at play distance |
| 5 | **Everywhere.** Co-op, portraits, photo mode, share codes, classes and their weapons | Two machines show the same character. Broken or hostile codes are refused safely |
| 6 | **Beyond presets.** Draw your own locks, brush painting, stickers with text | The six test styles can be redrawn by hand on a phone |
| 7 | **VRM export** (built: `src/creator/export.js`; opened in Blender, not yet in a VRM app) | Opens in two other VRM apps with the right licence text in the file |

### How it is judged

The same way as the sound work: a separate judge that has not seen the making of it, given pictures from the game itself in day and night light.

1. Set beside pictures of current anime games and of VRoid Studio's own sample characters, used only to compare.
2. Scored out of 10 on face appeal, hair, clothes, silhouette, colour, and "would you play as them".
3. Below 8: the judge's worst three points are fixed and it is judged again. After **three rounds with no gain** we stop and use the fallback instead of polishing.
4. The judge does not replace you: phases 1, 2 and 4 also need your yes.

## 9. Risks

| Risk | What we do |
|---|---|
| **The face is not appealing enough.** Hardest thing here to make by script | It is phase 1, before money or time goes elsewhere. Fallback: commission a 3D artist for one head and two bodies, with written rights to alter, combine and redistribute |
| Clothes poke through at slider extremes | Hidden skin under each garment, slider limits, the 200-outfit test |
| Too heavy for phones, or in co-op | Limits in section 4 checked by a test. Far-off players get a simpler copy |
| Hats and hoods against big hair | Every hat says how much hair it flattens or hides |
| 170 pieces of uneven quality | Fewer and better: a piece the judge scores under 7 is left out |
| Players make offensive text or drawings | Text and drawings (phase 6) stay on their own machine until there is a way to report them |

## 10. What is needed from you

| When | What |
|---|---|
| Now | Your opinion of the hair and faces in section 3 |
| End of phase 1 | Your opinion of the face. It decides the rest |
| Only if phase 1 fails | A budget for an artist |
| Whenever you like | A message to pixiv asking about the present wardrobe's hair swap, and whether they would license parts. It can be drafted for you to send |
| Phases 2 to 5 | A try on your own phone |

Not needed: VRoid Studio, paid tools or new accounts.
