# Building Toma and Sena as VRoid models

A step-by-step plan, to be picked up at any time. Status: **both are built and playable** (`blender/leads`). Their look moved on from this plan in places: Toma has a short jacket and no mask, Sena no braids.
The designs, colours and moves are in `CHARACTER_BLUEPRINTS.md`; this page is only about making the two models.

**The short version:** make body, face, hair and clothes in VRoid Studio, add belts, bags and other solid pieces in Blender, put the file in the game, test, polish.
Toma comes first, because nearly all his animations already exist. The masks are small separate models that the game hangs on the body.

![Toma as a VRoid model](characters/toma-vroid.jpg)
![Sena as a VRoid model](characters/sena-vroid.jpg)

*Concept pictures of the finished models, not screenshots. Where a picture and the blueprint disagree, the blueprint wins.*

---

## 1. What the models in the game teach us

Measured from the files in `public/characters/`, and looked at from all sides.

| Model | Triangles | Hair | Body | Clothes and shoes | Materials | File | What to learn from it |
|---|---|---|---|---|---|---|---|
| Kuro (`emo`) | 24,858 | 9,196 | 7,340 | 5,154 | 14 | 1.7 MB | Short black hair that reads well for 9,000 triangles |
| Actor5 | 45,210 | 20,754 | 8,720 | 8,606 | 18 | 2.7 MB | **The nearest thing to Toma:** open long coat, coloured lining, buckled boots |
| Remi, hoodie | 32,340 | 16,098 | 8,644 | 4,440 | 15 | 2.0 MB | **The nearest thing to Sena:** loose hoodie, big sleeves, bare or covered legs |
| Remi, long coat | 40,721 | 17,112 | 10,022 | 6,296 | 17 | 2.7 MB | A knee-length coat over shorts |

- **Hair costs more than all the clothes together.** It is the first place to save.
- **Buckles, seams and folds are painted.** Actor5's boots look detailed, and are 1,556 triangles for the pair.
- **Large pictures are not needed.** Nearly every texture is 1024 x 1024 or smaller.
- **Shapes are smooth and hems are clean.** Anything rougher will look out of place next to the others.

### Budget for each lead

| Piece | Toma | Sena |
|---|---|---|
| Face, eyes, mouth | 4,000 | 4,000 |
| Body, with the hidden parts deleted | 7,000 | 7,000 |
| Hair | 9,000 | 9,000, both braids included |
| Masked hair | 6,000 | - |
| Clothes and shoes | 8,000 | 9,000 |
| Belts, plates, bag, key chains, ears, tails | 3,800 | 5,800 |
| **On screen at once, at most** | **31,800** | **34,800** |
| **In the file** | **37,800** | **34,800** |

Masks are separate files of up to 1,500 triangles each. At most **18 materials** and **4 MB** for each model, and textures no larger than 1024 x 1024 in the game.

---

## 2. Tools

| Tool | For | State on 26 December 2026 |
|---|---|---|
| VRoid Studio | body, face, hair, clothes, painting | Not found on the main PC. Free, from vroid.com. |
| Blender | solid pieces, second hair, joining, clean-up | 5.1 is installed |
| VRM Add-on for Blender | opening and saving VRM files | Not checked. Version 4.10.8 supports Blender 4.2 and later. |
| `scripts/slim-vrm.mjs` | making the file small | Looks for Blender 5.3. Set `BLENDER` to the path of the installed one. |

Three facts that decide how the work is done:

- **Keep the `.vroid` files.** A finished VRM cannot be opened for editing in VRoid Studio. Its dress-up mode can load one, but only to put clothes on it. Keep
  `toma.vroid`, `toma-masked-hair.vroid`, `sena.vroid` and the `.blend` files in `<assets>/characters/leads/`.
- **VRoid Studio exports VRM 0.0 or 1.0. Use 1.0.** Its licence fields are clearer. The game loads both, but today's playable characters are all 0.0 and only
  the crowd uses 1.0, so test it as a *player* in step 1 before going further.
- **Work of our own only.** Start from VRoid Studio's own presets, reshape and repaint them. Do not copy pieces from the other artists' models.

---

## 3. How each part is made

![Toma, dressed in four steps](characters/toma-vroid-layers.jpg)
![Toma in parts](characters/toma-vroid-parts.jpg)

### Toma

| # | Part | Where | How |
|---|---|---|---|
| 1 | Body | VRoid | Male base, 178 cm, athletic, shoulders a little wide. Check against the A-pose sheet. |
| 2 | Face | VRoid | Sharp bright blue eyes, straight dark brows, no make-up. The light port behind the left ear is painted. |
| 3 | **Hair, mask off** | VRoid | Black, medium, spiky, pale grey tips by a gradient in the hair texture. Broad locks, about 40 of them. |
| 4 | **Hair, mask on** | VRoid, second file | **Grey from root to tip, swept straight back from the forehead, no fringe.** See section 4. |
| 5 | Mechanical arm | VRoid paint, then Blender | Panels, seams and joints painted on the left arm of the body texture. In Blender, give that arm its own material. |
| 6 | Top | VRoid | Long-sleeved, charcoal. The left sleeve is deleted in Blender. |
| 7 | Trousers, boots, glove | VRoid | Trousers a little loose, knee patch painted. Tall boots; laces and buckles painted. The fingerless glove on the right hand is painted. |
| 8 | Coat | VRoid, then Blender | Long coat, sleeves deleted, open in front, hem at the knee. The lining is its own surface (section 5). |
| 9 | Hood, lowered | Blender | A closed, simple shape resting on the shoulders. Follows `upperChest`, and does not swing. |
| 10 | Scarf | Blender | One closed ring round the neck. Follows `neck`. |
| 11 | **Fanny pack** | Blender | See below. Worn as a sling bag on the **upper back**, just under the lowered hood, on the strap from the left shoulder to the right ribs. |
| 12 | Hip belts, arm plates | Blender | Two belts with solid buckles; plates at shoulder, elbow and hand. Every other strap is painted. |

![Sena, dressed in four steps](characters/sena-vroid-layers.jpg)
![Sena in parts](characters/sena-vroid-parts.jpg)

### Sena

| # | Part | Where | How |
|---|---|---|---|
| 1 | Body | VRoid | Female base, 172 cm, slim and upright |
| 2 | Face | VRoid | Left eye green; right eye pink with rings, painted as a glowing texture. Beauty mark and temple seam painted. |
| 3 | Hair | VRoid | Fringe and side locks. **Two matching braids,** one forward over each shoulder, pink ends: make one, then mirror it. About 1,500 triangles and five bones each. **No hair at the back of the head: the hood covers it.** |
| 4 | Mechanical leg | VRoid paint, then Blender | Painted on the right leg from mid-thigh to toes, then its own material. Add the knee ring and a simple foot shell. |
| 5 | Top, shorts | VRoid | High-necked plum top that covers the waist; plaid shorts |
| 6 | Legging, boot | VRoid, then Blender | Made as a pair; the right one of each is deleted |
| 7 | Hoodie | VRoid, then Blender | From a long open coat. Widen the sleeves, pink lining as its own surface. |
| 8 | **Hood, raised** | Blender | Modelled round the head with room for hair and mask. Follows `head`, and blends into `neck` at the bottom edge. |
| 9 | Hood ears | Blender | Two simple cones with a pink inner face, fixed to `head` |
| 10 | Belts, rifle rounds | Blender | Three-buckle waist belt and hip belt solid; the strap of rounds is one strip with a few raised shapes |
| 11 | **Three tails** | Blender | Smooth shapes, 6 cm apart, five bones each. The black and pink meet in a painted zigzag. |
| 12 | **Fanny pack** | Blender | See below. Middle of the **lower back**, over the hoodie, above the three tails. |

### Fanny packs and key chains

- **The bag:** one closed, rounded shape of about 400 triangles. Toma's follows `upperChest`, Sena's follows `hips`. Zip, stitches and trim are painted. Stand it
  about 1 cm off the cloth, so that the back does not push through when the character bends.
- **The straps:** Toma's is the chest strap carried on round the back, one flat strip that follows `upperChest` with `spine` blended in at the ribs. Sena's is a
  plain strip round the waist.
- **The key chains:** three small charms, about 400 triangles in all, sharing one material with the belts and buckles. Keys are flat cut shapes, not modelled teeth.
- **Swing:** one chain of two bones for the whole bunch, not one for each charm. Toma's bunch needs a collider on the lower back, Sena's one on the hips.
- **Watch:** Toma's bag against the lowered hood when he looks up, and against the coat in the overhead cut. Sena's keys against the tops of the tails, and her
  bag when she lies on her back or sits against a wall.
- **The camera sees these most.** The game is played from behind, so the two bags are on screen nearly all the time. Give them the cleaner texture space.

---

## 4. Mask off and mask on

![Toma with the mask on](characters/toma-vroid-mask.jpg)
![Sena with the mask on](characters/sena-vroid-mask.jpg)

| | Mask off | Mask on |
|---|---|---|
| **Toma's hair** | **Black** with grey tips, fringe down | **All grey, pulled back** off the face, held by the strap |
| Toma's mask | right hip, on `hips` | face, on `head` |
| Sena's hair | the same in both | the same in both; hide the part of the fringe that pokes through |
| Sena's mask | left side of the hood, on `head` | face, on `head` |

The round pink light on Sena's hood stays there when the mask is on; the picture above does not show it.

**The hair needs two shapes, not only two colours.** Recolouring black hair would leave the fringe hanging over the mask.

1. Save `toma.vroid` as `toma-masked-hair.vroid`. Delete the hair and make the swept-back style on the **same head**, so that it fits exactly.
2. Export both. In Blender, bring only the hair of the second into the first model, on the same skeleton.
3. Name its material `Toma_HairMasked_HAIR`, so the game can find it. It can be stiff: short swept-back hair hardly moves.
4. The model ships with both. The game shows one and hides the other.

**The masks are two small files,** `toma-mask.glb` and `sena-mask.glb`, hung by the game as the sword is. Moving the one mask from hip to face means there can never
be two. Eye holes are real openings; nose and mouth need about 2 cm of room inside. Toma's strap is part of his mask file and is hidden while it hangs on the belt.

**The change itself:** the hand passes over the face, a short burst of light covers one frame, and mask and hair change in that frame. When it happens in play is not decided.

---

## 5. Rules that come from the game's code

Break one of these and the model loads, but looks or behaves wrong.

| Rule | Why |
|---|---|
| **No half-see-through materials on clothes or hair.** Solid, or cut out with a hard edge. | The ink line round a playable character skips see-through materials (`inkOutline`, `vrmChar.js`). In the crowd it also skips cut-out and double-sided ones. |
| **The coloured lining is a second surface** just inside the coat, facing inward, with its own part of the texture. | Orange inside and black outside cannot come from one double-sided surface. |
| **Clothes end in `_CLOTH`, hair in `_HAIR`, skin in `_SKIN`.** | The wardrobe finds what to recolour by these names (`KINDS`). |
| **The mechanical arm and leg must not have `_SKIN` in their name.** Use `Toma_Arm_MECH` and `Sena_Leg_MECH`. | A new skin tone would tint the metal. |
| **Keep standard VRoid names for eyes, brows, lashes and mouth.** | They are kept free of the ink line by name (`NO_INK`). |
| **Left hip clear.** | The sword sheath hangs there. |
| **Few materials.** | Pieces that share a material are merged into one draw. Twenty belts with one material cost the same as one. |
| **Glow is painted into an emission texture,** and kept small. | Bloom does the rest. A large glowing area turns white at night. |

### Changes the game needs

None of these exist yet.

1. **A raised hood is clothing.** `tagParts()` sorts every piece on the head bone as hair or face, so a change of hair would remove Sena's hood. Let a name such as `Sena_Hood_CLOTH`
   be sorted as body.
2. **A mask switch,** `setMask(on)`: moves the mask, shows one hair and hides the other. It must run after `hideParts()` and `addGraft()`, which show or hide *all* hair pieces.
3. **Masked hair stays grey.** Leave it out when the wardrobe recolours hair, unless the player chooses otherwise.
4. **Borrowed hair:** when Toma wears another character's hair, or somebody else wears his, show the ordinary one only.
5. **Left-handed pistol** for Toma, and the class setup, as listed in `CHARACTER_BLUEPRINTS.md` and `CHARACTERS_AND_CLASSES.md`.

---

## 6. Order of work

Each step ends in something to look at, and a reason to stop if it is wrong.

| Step | Do | Done when |
|---|---|---|
| **0. Set up** | Install VRoid Studio and the Blender add-on. Open an exported sample in Blender and save it again. | The saved file still loads in the game |
| **1. Plain Toma** | Body, face, hair and plain dark clothes in VRoid Studio. Export VRM 1.0 and add him to `CHARACTERS` on a branch. | He runs, jumps and fights **as the player**; height and outline look right from behind |
| **2. Night test** | Flat colours only: orange lining, white mask as a simple block. Darkest street, 10 m away. | He can be picked out of a crowd. If not, change the colours *now*. |
| **3. Real clothes** | Coat, hood, scarf, boots; sleeve removed | No clipping in the four test poses |
| **4. Painting** | Arm, straps, stitches, patch, hair gradient | Matches the A-pose sheet at arm's length |
| **5. Solid pieces** | Belts, plates, fanny pack and key chains in Blender | Inside the budget in section 1 |
| **6. Mask and grey hair** | Second hair, mask file, `setMask()` | Switching works standing, running and after a change of outfit |
| **7. Finish** | Slim, portrait, credits, `ROLES` | The checklist below |
| **8. Sena** | The same steps. In step 3, start with the **hood and sleeves**: they are her main risk. | As for Toma, plus rifle and spear poses |

**Test poses:** kneel, full sprint, overhead cut, climb. For Sena add aiming on one knee, and watch the **right braid**: it hangs where the rifle stock meets the shoulder.

**Making the file small.** The script overwrites the file, so work on a copy:

```powershell
$env:BLENDER = 'C:\Program Files\Blender Foundation\Blender 5.1\blender.exe'
node scripts/slim-vrm.mjs --webp --max=1024 public/characters/toma.vrm
```

### Final checklist

- [ ] Known from behind at 10 m, at night, in a crowd
- [ ] No clipping in the test poses, mask off and mask on
- [ ] Triangles, materials and file size inside the budget
- [ ] Blinks, talks and looks around; Sena's pink eye shows through the mask
- [ ] Coat, braids, tails and key chains swing without passing through the legs
- [ ] Skin, hair and clothes can be recoloured, and the metal limbs do not change
- [ ] Another character can wear their hair and outfit, and the other way round
- [ ] Runs on a phone
- [ ] Licence fields filled in inside the file, a line in `public/characters/CREDITS.txt` and in `ASSETS.md`

### If VRoid Studio cannot make a shape

| Problem | Way out |
|---|---|
| The coat will not lie open | Model it in Blender from the VRoid coat and copy the bone weights from the body |
| Wide sleeves clip when aiming | Narrow them by a third |
| The right braid gets in the way of the rifle stock | Let it fall behind the shoulder while she aims; if that looks wrong, shorten both braids |
| The hood cuts into hair or mask | Remove hair under it, then enlarge the hood by up to 5% |
| Too many triangles | Fewer hair locks first, then the body hidden under clothes |
| Swinging parts are slow on phones | Give the coat fewer chains, and the tails three bones instead of five |

---

## Sources

- VRoid Help, [VRM export](https://vroid.pixiv.help/hc/en-us/articles/15760756822297): export versions, reduction settings, and that VRM files cannot be edited
- VRoid, [dress-up feature](https://vroid.com/en/news/4hjpwDhhIj8nqPwDf9IM4): loading a VRM as a base for clothes
- [VRoid Studio guidelines](https://vroid.com/en/studio/guidelines): read these before publishing the models
- [VRM Add-on for Blender](https://github.com/saturday06/VRM-Addon-for-Blender)
