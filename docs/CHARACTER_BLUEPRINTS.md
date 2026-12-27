# Character blueprints: Toma and Sena

The first build plan for the two leads: final look, moves, and how each becomes a VRoid model. Status: **blueprint**.
Nothing here is in the game yet. Class rules and the wider cast are in `CHARACTERS_AND_CLASSES.md`.

Pictures are outside the repo, in `<assets>/concepts/characters/`, drawn by `scripts/character-concepts.mjs` (`pair`,
`poses`, `masks`, `moves`, `vroid`). They were drawn by an image model, so **where a picture and this page disagree, this page wins**.

| Picture | Toma | Sena |
|---|---|---|
| Main picture | `toma-wolf-hero` | `sena-fox-hero` |
| Model sheet, four views | `toma-wolf-turnaround` | `sena-fox-turnaround` |
| **A-pose, to model from** | `toma-wolf-apose` | `sena-fox-apose` |
| **T-pose, to model from** | `toma-wolf-tpose` | `sena-fox-tpose` |
| **Mask off and on** | `toma-wolf-mask`, `-mask-close` | `sena-fox-mask`, `-mask-close` |
| Faces and items | `toma-wolf-details` | `sena-fox-details` |
| Stances | `toma-wolf-stances` | `sena-fox-stances` |
| Close attacks | `toma-wolf-sword-1`, `-2` | `sena-fox-spear-1`, `-2` |
| Skills | `toma-wolf-skills-1`, `-2` | `sena-fox-skills-1`, `-2` |
| As a VRoid model | `toma-wolf-vroid` | `sena-fox-vroid` |
| **VRoid model, mask on** | `toma-wolf-vroid-mask` | `sena-fox-vroid-mask` |
| VRoid model, dressed in four steps | `toma-wolf-vroid-layers` | `sena-fox-vroid-layers` |
| VRoid model, parts | `toma-wolf-parts` | `sena-fox-parts` |

Together: `leads-pair` (key art), `leads-vroid-game` (a mock-up of the game, not a screenshot).

---

## 1. Toma, the Stray Wolf

Cutter. 24, 178 cm, athletic. Sword in the right hand, pistol in the left.

| Part | Final design |
|---|---|
| Hair, mask on | **All grey, pulled back** off the face, no fringe, held by the mask strap |
| Hair, mask off | **Medium**, spiky and layered, black with pale grey tips. Covers the top half of the ears, stops halfway down the neck, fringe to the eyebrows |
| Face | Bright blue eyes, a small port with an orange light behind the left ear |
| Coat | Sleeveless, black, to the knee, orange lining and orange cross-stitch. Wolf hood **always down**. Plain back. |
| Top | Charcoal, right sleeve only, black scarf wound close |
| **Left arm** | **Mechanical, shoulder to fingertips.** Black and gunmetal, orange joints, one white plate. No glove. |
| Belts | Two crossed at the hips over the coat, one across the chest, a collar strap, right arm and forearm, left thigh, boots |
| Legs | Charcoal cargo trousers, patch on the right knee, black boots with orange laces |
| **Fanny pack** | Black canvas, orange cross-stitch, worn as a sling bag on the **upper back**, under the lowered hood, on the strap from left shoulder to right ribs. **Key chains:** a ring of three old keys, a brass bolt, a flat orange wolf charm |
| Mask | White wolf with orange markings, hooked to the belt at the **right hip** |

| Colour | Hex | Where |
|---|---|---|
| Coat black | `#26262b` | coat, boots, belts |
| Charcoal | `#3d3d44` | top, trousers |
| Orange | `#e8641b` | lining, stitching, joints, mask markings |
| Gunmetal | `#5b5d63` | arm plates, buckles |
| Bone white | `#efebe4` | mask, one arm plate |
| Cyan light | `#39d8ff` | sword edge only |

**The sword edge stays cyan and his orange stays off the attacks.** In a fight yellow means "block" and red means "dodge", and
orange light on a blade sits between them.

## 2. Sena, the Shrine Fox

Spotter. 25, 172 cm, slim and upright. Rifle that unfolds into a spear.

| Part | Final design |
|---|---|
| Hair | Black with a fringe, **two matching thick braids with pink ends**, one forward over each shoulder, down to the waist belt |
| Face | **Right eye mechanical, glowing pink with rings; left eye green.** Beauty mark under the left eye, a fine seam at the right temple |
| Hoodie | Black, fox hood **up**, two tall ears, one pink lens and one stitched cross, very wide sleeves lined in pink. Plain back. |
| Top | Plum, high neck, covers the waist |
| **Right leg** | **Mechanical, mid-thigh to toes.** Black and gunmetal, pink ring at the knee, pink seams. No boot on it. |
| Belts | Three-buckle waist belt, one loose at the hips, a strap of rifle rounds, neck, both sleeves, thigh, boot |
| Legs | Charcoal plaid shorts, black legging and tall boot on the left leg |
| **Fanny pack** | Plum canvas, pink trim, in the middle of the **lower back**, above the tails. **Key chains:** a small silver bell, a flat pink fox charm, one key |
| Extras | White and pink fox mask on the left of the hood, **three** clip-on tails side by side, half a pass card on a cord |

| Colour | Hex | Where |
|---|---|---|
| Hood black | `#25262e` | hoodie, belts, boot |
| Plum | `#4a1f4f` | top |
| Pink | `#d42f86` | lining, stitching, hair and tail ends |
| Pink light | `#ff6fd0` | eye, knee, rifle rail |
| Gunmetal | `#55565e` | leg plates, buckles |
| Bone white | `#efebe4` | mask |

---

## 3. Moves

Keys are today's. "Ready" means that a clip in the game already does the job; "new" means a clip has to be made or bought. The
pictures show the key pose to aim for, not the exact frame of an existing clip.

### Toma

| Move | Key | Key pose | Clip |
|---|---|---|---|
| Stand, run, jump, land | move | Sword low and behind, body forward | ready (`idle`, `run`, `sprint`, `jump`, `land`) |
| Five-cut chain | `J` | Level cut, backhand, spin, lunge, overhead cut to the ground | ready (`combo1`-`combo5`, `thrust`) |
| Rising cut, plunge | `L` | Sword straight up; then point down | ready (`jump_attack`, `combo_down`) |
| Air chain | `J` in the air | Turning cuts | ready (`aerial`) |
| Pistol | `J` after `R` | Mechanical arm straight out, sword held back | **new** left-arm aim |
| *Break-Up* dash | `E`, sword | Very low sprint into a wide cleave | ready (`dash`, `rush`) |
| *Hot Rivets* dash | `E`, pistol | Sliding back, a fan of bolts | ready for the legs, **new** left-arm aim |
| *Heat Tile* guard | `F` | **Mechanical forearm across the face**, sword back | **new**; today he blocks with the sword (`block`) |
| *Overburn* stance | `K` | Braced, arm joints blazing | ready (`charge`), plus the glow |
| *Re-Entry* ultimate | `Q` | Falls sword first, wrapped in flame | **new** fall; the ground dash is ready |
| *Afterimage* swap | `1` `2` `3` | Walks off; a cyan outline finishes the cut | ready, plus the effect |
| Hit, knocked down | - | Boots skidding, arm thrown out | ready (`hit`, `big_hit`, `knockdown`, `getup`) |
| Rest | idle | Crouched, holding the wolf mask | **new** |

**His arm is his meter.** The joints brighten as Overburn builds, so the player can read it on the body from behind.

### Sena

| Move | Key | Key pose | Clip |
|---|---|---|---|
| Stand, run, jump, land | move | Rifle on the shoulder, then low in both hands | legs ready, **new** two-handed carry |
| Three thrusts and a sweep | `J`, spear | Chest, low lunge, wide level sweep | **new**, spear set (`thrust` can stand in for a test) |
| Rail shot | `J`, rifle | Eye to the scope, pink eye lit | **new** standing aim |
| Charged shot | hold `J` | Left knee down, **elbow resting on the raised mechanical knee**, rail blazing | **new** kneel |
| *Vault* dash | `E`, spear | Upside down over the planted spear | **new** |
| *Drop Line* dash | `E`, rifle | Leaping back, firing down and forward | ready for the body (`dodge`), **new** arms |
| Spinning guard | `F` | Shaft turning into a pink disc | **new** |
| Vault kick | `L` | Mechanical leg straight up | **new** |
| *Hold Breath* stance | `K` | Lying flat, or kneeling if there is no room | **new** |
| *Clear The Line* ultimate | `Q` | Two fingers to the sky, beams falling behind | **new** |
| *Overwatch* swap | `1` `2` `3` | Crouched on a ledge, waving the next one in | **new** |
| Rest | idle | One knee up on a low wall, lifting the fox mask | **new** |

**Her eye and leg are her tells.** The eye lights when she aims and the knee lights when a shot is fully charged.

**What this means for the order of work:** Toma needs about four new clips. Sena needs about twelve, mostly one spear set and one
rifle set. Build Toma first.

---

## 4. The VRoid versions

### What changes from the drawings

| In the art | In the VRoid model |
|---|---|
| Raised plates and cables on the arm and leg | Painted on, with a few solid plates at the joints |
| Belts with thickness | Painted straps; only the hip and waist belts and their buckles are solid |
| Stitches, patches, folds | Painted |
| Torn, streaming coat ends | A clean straight hem that swings |
| Hundreds of hair strands | A few dozen broad locks |
| Fur on the tails and hood ears | Smooth shapes with a zigzag edge |
| Glow | Emission in the texture, with the game's bloom doing the rest |

### Limits for each model

At most 35,000 triangles on screen, 18 materials and 4 MB for each. The budget piece by piece is in `VROID_BUILD_PLAN.md`.

### Layers, from the skin out

| | Toma | Sena | How |
|---|---|---|---|
| 1 | Body, left arm painted mechanical | Body, right leg painted mechanical | VRoid body texture, then its own material (see below) |
| 2 | Hair | Fringe and two braids | VRoid hair; the braids swing |
| 3 | Top, left sleeve cut away | Plum top | VRoid top; the sleeve is deleted in Blender |
| 4 | Trousers | Shorts, left legging | VRoid bottoms |
| 5 | Boots | Left boot; the right one cut away | VRoid shoes |
| 6 | Long coat, hood down | Hoodie, hood up, wide sleeves | VRoid coat; hood in Blender |
| 7 | Scarf | - | Blender, one closed ring |
| 8 | Belts, mask, arm plates | Belts, mask, ears, tails, knee ring | Blender, each on one bone |

### Solid pieces and the bone each hangs on

| Toma | Bone | Sena | Bone |
|---|---|---|---|
| Hip belts | `hips` | Waist belt | `spine` |
| Wolf mask | `hips` | Fox mask, hood ears | `head` |
| Shoulder plate | `leftUpperArm` | Tails (swinging) | `hips` |
| Elbow ring | `leftLowerArm` | Knee ring | `rightLowerLeg` |
| Hand plates | `leftHand` | Pass card (swinging) | `upperChest` |
| Fanny pack, key chains (swinging) | `upperChest` | Fanny pack, key chains (swinging) | `hips` |

### Five things to solve first

1. **Keep the left hip free for the sword sheath.** The game hangs it there (`HumanSword.sheathPose` in `katana.js`), so the wolf
   mask goes on the **right hip**.
2. **The pistol is in the wrong hand.** The game holds and holsters it on the right (`hold()` and `aimGun()`). The design needs the
   mechanical left hand, so both need a left-handed version, with the holster on the left thigh. If he is to aim while still
   holding the sword, the kit must also allow both weapons out at once.
3. **Skin tone would recolour the mechanical limbs.** `applyColours` tints every material with `_SKIN` in its name. Give the arm and
   the leg their own material before the wardrobe can change skin.
4. **Sena's hood counts as hair.** The wardrobe sorts pieces by bone, and a raised hood follows the head, so changing her hair would
   take the hood too. Mark it as clothing.
5. **Wide sleeves and rifle aiming.** Her sleeves are the most likely thing to clip. Test them first, in the kneeling shot. The fallback is
   to narrow them by a third.

### The T-pose and A-pose sheets

Flat views with no perspective, to load behind the model while building.

| Pose | Use it for |
|---|---|
| **A-pose**, arms 45 degrees down | Shaping clothes and painting. Shoulders and sleeves sit as they do in play. |
| **T-pose**, arms level | Skeleton, arm length and export. A VRM's rest pose is a T-pose. |

- Scale each picture so the top of the head, without hair or ears, is at the character's height: 178 cm for Toma, 172 cm for Sena.
- Measure lengths on the A-pose front view and check them on the T-pose. The pictures are drawn, not projected, so expect small
  differences between views; where they differ, the A-pose front view wins.
- Sena's three tails hang from three points 6 cm apart at the back of the belt. Each needs its own swinging chain, and colliders on both
  thighs so that they do not pass through the legs.

### Masks off and on

| | Mask off | Mask on |
|---|---|---|
| **Toma** | On the belt, right hip. Hangs from the `hips` bone. | On the face. Hood stays down. Empty hook on the belt. **Hair all grey and swept back.** |
| **Sena** | Left side of the hood. Follows the `head` bone. | On the face, inside the raised hood. Empty clip on the hood. |

- Each mask is one solid piece with two places to sit. Switching moves the same piece, so there are never two.
- Worn, it follows the `head` bone. Leave room for the nose, and hide the part of Sena's fringe that would poke through. Toma changes to a second, swept-back grey hair.
- The mouth is covered, so lip movement does not show; Sena's glowing eye must still be seen through the eye hole.
- When the masks are worn is still to be decided. Nothing in the game switches them yet.

### How to build them

**Both are new models made in VRoid Studio and finished in Blender.** The steps, tools, budget and checklist are in `VROID_BUILD_PLAN.md`.
Kuro and Rachael are references for proportions, not files to edit.

**Night is the main risk.** Both are mostly black. The orange lining, the joint lights, the pink tail tips and the white masks have to carry them, so check
the block-out in the darkest street before painting details.
