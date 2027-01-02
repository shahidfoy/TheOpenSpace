# Characters and classes

The concept for the game's two original leads, the six classes, and how they fight together. Status: **concept**.
Nothing here is in the game yet, and every number is a starting value to tune in play.

## The idea in one line

**Every class weapon is an Eden work tool that somebody learned to fight with.** Eden is a working ship in 2087: people
cut hulls, guard the elevator, load docks, grow food, fix cables and run parcels. Each tool has two states, one for
close and one for far, and `R` switches between them. That gives each class a melee and a ranged attack, a reason to
look the way it does, and a place in the story.

| Class | Job on Eden | Close | Far | Squad role | Colour, icon |
|---|---|---|---|---|---|
| **Cutter** | salvage diver | sword | pistol | duelist, burst damage | cyan `#39d8ff`, slash |
| **Spotter** | elevator watch | spear | sniper rifle | long range, single target | pink `#ff6fd0`, crosshair |
| **Bulwark** | dock loader | door shield and ram | rivet cannon | tank | ivory `#f4efe2`, door |
| **Grafter** | gardener | twin sickles | seed launcher | healer | green `#5fe08a`, leaf |
| **Rigger** | cable engineer | heavy wrench | arc gun and drone | control, area damage | blue `#4a6bff`, bolt |
| **Courier** | parcel runner | mag-boot kicks | twin machine pistols | speed, daze, launches | lavender `#c9a2ff`, wing |

No class glows yellow or red. Those two colours already mean "block this" and "dodge this" in street fights.

---

## The leads

### Toma Reyes, the Cutter (default male)

- **24, 178 cm, lean.** Born on Eden. He had never stood on a planet until last year and is still delighted by rain.
- **Living rough:** he sold his cabin and everything in it to pay for the search. He sleeps in whatever wreck he is cutting up.
- **Work:** catches wrecks in the re-entry corridor before they burn up, and cuts them open.
- **Personality:** quick, warm, jokes when he is scared. Acts first. Keeps things that belonged to other people.
- **Wants:** to find somebody he lost.
- **Flaw:** treats every danger as his to run at, so he leaves people behind while trying to save them.

**Look: the Stray Wolf.** Long sleeveless black coat with orange lining and stitching, wolf hood always down, medium-length spiky black hair with grey
ends, crossed belts, a salvaged **mechanical left arm** with orange joints, a white wolf mask on his belt, and a black fanny pack slung across his upper back, hung with key chains.
**When he puts the mask on, his hair turns grey and is swept back.**
Full design, moves and build plan: `CHARACTER_BLUEPRINTS.md`.

**Weapons:** *Kerf*, a straight sword ground by hand from hull plate, with a squared chisel tip, an orange cord-wrapped handle and a
lit cyan edge. *Tack*, a stubby pistol rebuilt from a rivet gun. Kerf keeps the length of today's katana, so the current sword animations fit it.

### Sena Kadir, the Spotter (default female)

- **25, 172 cm, tall and upright.** From Singapore, raised at the foot of the space elevator.
- **Work, once:** elevator watch. She shot falling debris before it could hit the cable.
- **Living rough:** she walked out one day with her rifle and her coat, and has slept on rooftops ever since.
- **Personality:** dry, exact, patient. Notices everything and says about a third of it. Funny when nobody expects it.
- **Flaw:** keeps to herself what others should know.

**Look: the Shrine Fox.** Black fox hoodie with the hood up and wide pink-lined sleeves, two long braids with pink ends, plaid shorts, layered
belts, a salvaged **mechanical right leg**, a glowing pink **targeting eye**, a white fox mask, three clip-on tails, and a plum fanny pack on her lower back, hung with key chains.
Full design, moves and build plan: `CHARACTER_BLUEPRINTS.md`.

**Weapon:** *Plumbline*, a 1.5 m service rail rifle with a strip of pink cloth tied round it, its serial number scratched off. The barrel shroud slides forward and a blade folds out, making a 1.9 m spear.

### Why they work as a pair

- **Shape:** he is a long coat, broad at the shoulder; she is two tall ears, wide sleeves and tails. **Colour:** both are black, his with
  orange and hers with pink. **Masks:** a wolf and a fox, clearly a pair.
- **Play:** he goes in, and she decides when it is safe to.

---

## What is in the game now

Three classes, in `src/render/chars/classes.js`: the **Duelist** (sword and pistol, the plan's Cutter), the **Sniper** (scythe
and rifle, the plan's Spotter) and the **Medium** (a fan whose leaves are blades and throwing stars, new: the one that heals). Any character can be either; Sena starts as a Sniper. The class is picked in three places and
nowhere else: the wardrobe on Eden and the street's menu.

**The Duelist** fights with both hands at once (`gunblade.js`): the sword in the right, the pistol in the left, always. The sword
does the cutting. The pistol fires once, when a cut throws somebody back (the last of each chain, the launcher, the third in the air)
or when the Duelist dashes or jumps back from somebody. Stop for a moment after the second or third hit and go on, and a second line
follows, more like a dance. To guard, the pistol goes back in its holster and both hands take the sword.

Hold Breath and Clear The Line work as planned below (`src/render/chars/sniperArts.js`). Two things differ. The Sniper's close
weapon is a **scythe** of its own, not a spear that folds out of the rifle. And its dash shot slows and wounds; the pin, and the
way classes set each other up, are still to come.

**The Medium** (`mediumKit.js` is what they hold, `mediumArts.js` what they do). The fan has no handle:
it is held at its rivet, between the thumb and the fingers (`handIK.js` `pinch`), open before the chest at rest and to block. It is
quick and wide, and a little lighter than the sword. The third cut mends, the last one of the chain throws the fan out flat and back,
the last one in the air throws it upright, and the launcher sends a gust ahead that lifts whoever it meets. None of its moves is a sword's: they are worked out on each body from lists of poses
(`fanMoves.js`). The throwing stars go three at a time with one backhand flick, flat and a few degrees apart (down the sights: one
after another, straight), and slow; six in one foe go off together. `Z` heals everyone within
nine metres, `X` lays a seal that slows what stands on it, `V` leaves a paper double that foes go for until it goes off. The
awakening makes every cut heal. The ultimate, Paper Shrine, is a ring of charms that heals your team and gets the fallen up. In
a mission the host decides all of this (`src/sim/mission/sim.js`): who is healed, how much, and what is slowed.

## How a class is built

Every class fills the same slots as today's sword and pistol kit. Keys, touch buttons, the HUD and the tutorial keep
their layout, and learning a new class means learning new answers to the same questions.

| Slot | Key | The question it answers |
|---|---|---|
| Attack, close and far | `J` / click | What do I do most of the time? |
| Swap state | `R` | How do I change distance? |
| Dash | `E` | How do I get in or out? Three charges, 1.8 s each; it runs on into a sprint, and differs in each state. |
| Guard | `F` / right click | How do I survive a yellow tell? |
| Launcher | `L` | How do I start or finish an air combo? |
| Stance | `K` | What is my power moment? |
| Ultimate | `Q` | What do I save for the big fight? |
| **Leave-behind** (new) | on swapping out | What do I leave on the street for the next one in? |

### The leave-behind makes a tank and a healer possible

In the city only one squad member is on the street at a time (on an extraction mission all of them are:
[EXTRACTION_MISSIONS.md](EXTRACTION_MISSIONS.md#ai-teammates)). A tank who has left cannot draw attacks, and a healer who has left cannot
heal. So **each class leaves something working when it swaps out.** Bulwark's door stays standing. Grafter's garden keeps
healing. If co-op arrives, the same moves work with everyone on screen.

---

## The six classes

### 1. Cutter: Toma Reyes

Fast, close, always moving. Cuts to build heat, then spends it.

| Slot | Kerf (sword) | Tack (pistol) |
|---|---|---|
| Attack | Five-cut chain, the last one heavy | Single bolts, 12 to a cell |
| Dash | *Break-Up:* ends in a cleave that slows | *Hot Rivets:* ends in a fan of shots that **wounds** |
| Guard | *Heat Tile:* blocks on the armoured arm; each blow refunds dash time | same |
| Launcher | Rising cut; in the air, a plunge | same |

- **Stance, Overburn:** hits build heat and speed up the cuts. At full heat the next heavy cut vents it all as a blast.
- **Ultimate, Re-Entry:** draw a line, fall down it like a burning wreck, and leave a lane that keeps cutting.
- **Leave-behind, Afterimage:** a cyan outline repeats his last cut.
- **Weak at:** staying alive. He has no healing of his own.

### 2. Spotter: Sena Kadir

One shot at a time, each one worth waiting for. The spear buys her the space to take it.

| Slot | Plumbline (spear) | Plumbline (rifle) |
|---|---|---|
| Attack | Three long thrusts and a sweep that pushes foes away | Charged rail shot, 5 to a magazine; full charge pierces |
| Dash | *Vault:* over the target, landing behind it | *Drop Line:* backwards, firing a shot that **pins** a foe in place |
| Guard | Spinning shaft; a perfect parry loads one full-charge round | Same, but she drops out of the scope |
| Launcher | Pole-vault kick that throws *her* up onto a ledge | same |

- **Stance, Hold Breath:** time slows a little while scoped and weak points light up. Lasts until she moves or misses.
- **Ultimate, Clear The Line:** marks up to six foes, then an elevator watch gun fires once at each from orbit.
- **Leave-behind, Overwatch:** one shot cancels the next blow aimed at whoever swapped in.
- **Weak at:** crowds, and anyone who gets behind her.

### 3. Bulwark: Oksana "Ox" Bilyk

41, 188 cm, dockmaster. Broad and unhurried, treats everyone like crew who skipped lunch. Silver-blonde undercut, sleeves
torn off an ivory loader suit, a powered brace down the spine. Her shield is a real airlock door, window and all.

| Slot | Hatch (shield and ram) | Hatch (rivet cannon) |
|---|---|---|
| Attack | Bash, bash, two-handed door slam | Short, wide blast through the door's porthole |
| Dash | *Load In:* a charge that carries foes along with her | *Brace:* plants the door and slides back behind it, firing |
| Guard | Blocks **red** blows as well, at the cost of stamina | same |
| Launcher | Shovels the foe up over her head | same |

- **Sets Gathered:** her charge and slam pull foes into one tight group.
- **Stance, Red Light:** foes can only target her, and damage blocked is stored for the next slam.
- **Ultimate, Decompression:** opens the door on hard vacuum, dragging everyone in front of it into a heap.
- **Leave-behind, Standing Door:** the door stays up for 4 s as real cover, blocking shots and charges.
- **Weak at:** chasing anything.

### 4. Grafter: Emeka Lund

33, 183 cm, botanist from Eden's Garden. Soft-spoken, and very calm about blood. Long green greenhouse coat rolled to the
elbow, round glasses, locs tied back with garden twine, seed vials across his chest.

| Slot | Prune (twin sickles) | Prune (seed launcher) |
|---|---|---|
| Attack | Flowing six-cut chain that returns a little health | Lobbed pods that stick to foes and **seed** them |
| Dash | *Undergrowth:* slides low, slicing at the ankles | *Scatter:* leaves a line of healing sprouts |
| Guard | A quick wall of vines; a parry sprouts a heal | same |
| Launcher | Hooks both blades and flips the foe over his shoulder | same |

- **Stance, Full Bloom:** healing past full health becomes a shield, for him and the bench.
- **Ultimate, The Great Tree:** a tree grows in the street. It heals the squad and gets one downed member back up.
- **Leave-behind, Garden Bed:** a 3 m patch that heals whoever stands in it for 6 s.
- **Weak at:** armoured foes. He outlasts them; he does not break them.

### 5. Rigger: Ishaan Quill

22, 170 cm, elevator cable engineer. Talks to machines more politely than to people. Navy boiler suit tied at the waist,
insulated gloves, blue wire wound through curly hair, a head-sized drone called *Mote* that copies his expressions.

| Slot | Torque (wrench) | Torque (arc gun) |
|---|---|---|
| Attack | Slow, heavy swings that also mend his machines | Short-range lightning that jumps between close foes |
| Dash | *Trip Line:* leaves a live wire behind him | *Hot Swap:* trades places with Mote |
| Guard | Mote projects a small shield | same |
| Launcher | A magnet coil underfoot throws foes up | same |

- **Sets Charged:** arcs leave foes charged, and damage to one is partly shared by all.
- **Stance, Overclock:** Mote and his turret fire twice as fast while he stays near them.
- **Ultimate, Blackout:** the block's signs and lights go dark, then all that power comes down at once.
- **Leave-behind, Turret:** Mote unfolds and keeps shooting for 6 s.
- **Weak at:** being rushed before he has set up.

### 6. Courier: Juno Park

20, 163 cm, works for Kiko at Zip Couriers. Never stops moving or talking. Bleached bob under a visor cap, cropped lavender
windbreaker, bike shorts, oversized magnetic boots that do the talking.

| Slot | Express (mag-boots) | Express (twin machine pistols) |
|---|---|---|
| Attack | Rapid kicks; little damage, large daze | Fire while running, wall-running or sliding |
| Dash | *Same Day:* three short charges, not two | *Drive-By:* circles the target, shooting |
| Guard | None. She gets a wider perfect-dodge window | same |
| Launcher | Flash kick that **launches**, then follows it up | same |

- **Stance, Rush Hour:** never touching the ground for long keeps a damage bonus climbing.
- **Ultimate, Signed For:** kicks every nearby foe into the air, one after another, in two seconds.
- **Leave-behind, Slipstream:** the next one in gets 3 s of speed and a free dash.
- **Weak at:** anything that hits her. Lowest health in the squad.

### Starting values

Today everyone has 100 health; `dmg` and `daze` multipliers already exist per squad member (`ROLES`, `earthWalk.js`).

| Class | Health | Damage | Daze | Speed | Best range |
|---|---|---|---|---|---|
| Cutter | 100 | 1.0 | 1.0 | 1.0 | 0-3 m, 15 m |
| Spotter | 85 | 1.25 far, 0.8 close | 0.8 | 0.95 | 20-120 m |
| Bulwark | 160 | 0.85 | 1.2 | 0.85 | 0-4 m |
| Grafter | 105 | 0.8 | 0.9 | 1.0 | 0-12 m |
| Rigger | 90 | 0.95 | 1.0 | 0.95 | 4-14 m |
| Courier | 80 | 0.75 | 1.5 | 1.2 | 0-10 m |

---

## How they work together

Each class **sets** one state on a foe, and exactly one other class **cashes it in**. The links form a ring:

```
Cutter ──wounded──▶ Grafter ──seeded──▶ Courier ──launched──▶ Bulwark
   ▲                                                             │
   └──────pinned────── Spotter ◀──charged── Rigger ◀──gathered───┘
```

| Set by | State | Cashed in by | What happens |
|---|---|---|---|
| Cutter | Wounded | Grafter | **Transfusion:** healing drawn from a wounded foe is doubled and shared with the bench. |
| Grafter | Seeded | Courier | **Pollinate:** each kick pops a pod: a small blast that also heals. |
| Courier | Launched | Bulwark | **Return To Sender:** a slam catches the foe in the air and shakes the whole street. |
| Bulwark | Gathered | Rigger | **Short Circuit:** the arc hits every foe in the heap at full strength. |
| Rigger | Charged | Spotter | **Ground Fault:** one rail shot hits every charged foe. |
| Spotter | Pinned | Cutter | **Dead Centre:** cuts on a pinned foe build double heat, and it cannot leave his lane. |

- **Everyone benefits a little.** Wounded foes take more damage from the whole squad, and pinned foes are stuck for all.
- **Swapping triggers it.** Set the state, parry, swap: the current PERFECT ASSIST becomes the combo.
- **Almost any squad works.** 18 of the 20 possible squads of three contain at least one link. The two without are
  Cutter + Courier + Rigger, and Spotter + Bulwark + Grafter.

**Squads to try**

| Squad | Plays like |
|---|---|
| Toma, Sena, Emeka | **The story squad.** Sena pins, Toma cuts, Emeka heals from the wounds. Two links, easy to learn. |
| Oksana, Ishaan, Sena | **The trap.** Gather, charge, then one shot through all of them. |
| Emeka, Juno, Oksana | **The long fight.** Constant healing, constant launches, very hard to kill. |
| Toma, Juno, Ishaan | **No safety net.** No links, no healer, the most movement. For experts. |

---

## Art rules

1. **Readable from behind.** The player mostly sees backs, so silhouette, back marks and worn class props all live there.
2. **One accent colour each,** on about 10% of the outfit as old paint, thread or dye, and in the weapon's light.
3. **One big asymmetry each:** Toma's arm, Sena's leg, Oksana's door, Emeka's vials, Ishaan's drone, Juno's boots.
4. **Anime first, street drifter second.** Big expressive eyes, bold hair, clean colour, stylish thrifted streetwear that is
   patched and mended with care. A few clear story details, never dirt, rags or clutter.
5. **Every object earns its place.** Each character carries things that tell their story without a word of dialogue.
6. **Hot-blooded energy** in key art: the spirit of 2000s super-robot anime such as Gurren Lagann. Low angles, thick swelling
   outlines, solid black shadows, blazing colour, poses larger than life. Take the energy, never its characters or emblems.
   In the game itself, characters keep the flat shading and thin outline of `EARTH_ART_DIRECTION.md`.
7. **Different heights:** 163, 170, 172, 178, 183 and 188 cm. The line-up should read as six black shapes.
8. **Original only.** No other game's characters, marks or outfits in prompts or models.

Impact words from the comic layer suit each class: Cutter `ザン`, Spotter `パン`, Bulwark `ドン`, Grafter `ザワ`, Rigger `バチ`,
Courier `シュッ`.

---

## Any character, any class

Toma and Sena are the **default looks**, not the classes. Players may later bring their own VRoid model or design a character in
the game, so the two halves are kept apart from the start:

| The character: who you are | The class: how you fight |
|---|---|
| A VRM: face, hair, body, clothes | Weapons in both states, moves, stats, leave-behind |
| Personality marks (Toma's wolf mask, Sena's fox mask) | Class colour in effects, weapon light, portrait card and rim light |
| Can be swapped, recoloured, uploaded or designed | One or two worn props that fit anybody |

**Worn class props** are separate small models hung on the standard VRM bones and scaled to the body. They are what tells
players apart when two of them bring the same kind of model.

| Class | Prop, and the bone it hangs on |
|---|---|
| Cutter | scabbard on the hips, heat-tile cuff on the left forearm |
| Spotter | ranging lens on the head, rifle across the upper chest |
| Bulwark | door on the upper chest, heavy gauntlet on the right forearm |
| Grafter | seed bandolier on the chest, sickles on the hips |
| Rigger | tool belt on the hips, Mote floating at the shoulder |
| Courier | small pack on the chest, magnet soles on both feet |

**Rules that follow from this**

- A class never depends on a texture, a garment or a hairstyle: those belong to the character and may not be there.
- Class colour is never painted on the clothes. Toma wears orange although the Cutter's colour is cyan. Sena's pink is her own taste, and happens to match.
- In the story, Toma and Sena keep their classes. Everywhere else, any character can take any class.
- Each prop must be checked on a small, a tall and a wide body, and over a hoodie, a coat and a dress.

**What already works in the code:** animation is retargeted to any VRM's standard skeleton, each body is measured on loading, and
the wardrobe already swaps hair and outfits between characters and recolours them. **What has to change:** `ROLES` in
`earthWalk.js` is looked up by character id, and an unknown character silently becomes Rachael's role. The save should hold a
character *and* a class.

**If players design a character:** grow the wardrobe. Start from Toma or Sena, then choose hair, colours, outfit, and patches and
badges from a set. This is the safer first step, since every part is known to fit.

**If players upload a VRoid file:** VRM 0 and VRM 1 both load today, but an upload also needs:

- limits on file size, triangles, materials and texture size, with a clear message when a model is over them;
- a check that the standard bones are there, and sensible limits on height so that reach and hit boxes stay fair;
- the licence inside the file read and respected: who may use it, and whether violence is allowed;
- to stay on the player's own device at first. Showing uploads to other players needs moderation, so it comes with multiplayer.

## Designing for VRoid

Measured from the two models in the game now: Kuro is 24,858 triangles and Rachael 26,270, with 14 materials each. Each wears
one top, one bottom and one pair of shoes. Those three pieces together are only 4,000-5,200 triangles.

| Rule | Why |
|---|---|
| **Put the story in the texture.** Patches, stitches, stains, wraps, lettering. | It costs no triangles, and it is the only place VRoid gives real freedom. |
| **Smooth, closed garments.** No fringe, rope, loose strips or holes showing a layer underneath. | VRoid clothes are templates you reshape, not cloth you cut. A straight or diagonal hem can be cut with transparency. |
| **At most one coat over one top.** | Every extra layer pokes through the one above when the body moves. |
| **Two or three hard pieces each,** about 3,000 triangles in all, each fixed to one bone. | Added in Blender or by the game, as the sword is. Keep them off elbows, knees' backs and the waist crease. |
| **Leave the sword hip and the hands clear.** | The game hangs the scabbard on the left hip and closes the hands round weapons. |
| **Nothing important under long hair.** | It hides the upper back. |
| **Hair, hood, skirt and coat may swing;** nothing else. | Those are the parts that come with spring bones. |

**A finished VRM cannot be edited again in VRoid Studio** (its dress-up mode can only put clothes on one). That leaves two ways to build:

- **Edit a VRM directly** in Blender, when its shapes already fit and only the textures change.
- **Rebuild in VRoid Studio,** when the hair or clothes are new shapes. Both leads need this: see `VROID_BUILD_PLAN.md`.

## Making them

| Step | How | Notes |
|---|---|---|
| 1. Concept art | `node scripts/character-concepts.mjs` | Needs `OPENAI_API_KEY` in `.env.local`. Hero picture first; the model sheet is drawn from it once approved. |
| 2. Body | VRoid Studio, from the model sheet | Step by step in `VROID_BUILD_PLAN.md`. Today's characters are 1.7-4.3 MB each. |
| 3. Hard parts | Blender: masks, belts, ears, tails, joint plates; Oksana's brace, Juno's boots | Fixed to one bone each, like the current sword. |
| 4. Weapons | Built in code like `gun.js`, or in Blender | Both states are one model with moving parts. The light uses the class colour. |
| 5. Animation | New clip packs, retargeted as the katana pack is | See below. |
| 6. Finish | `scripts/slim-vrm.mjs`, then a line in `CHARACTERS` and `ROLES` | Portraits and cut-ins are taken from the model by the game. |

**Animation each class needs:** Cutter about four (the katana pack covers the rest). Spotter: spear, rifle, kneel. Bulwark: shield, carry,
slam. Grafter: dual blades, lob. Rigger: two-handed heavy. Courier: kicks, dual pistols.

### Changes in the code

- **Give every squad member a class of their own.** Replace the lookup by character id with a saved class, and default Toma to Cutter
  and Sena to Spotter. Do this first: customisation and uploads both depend on it.
- **Split the kit.** `bladeKit.js` and `katana.js` are written for one kit. The shared slots become a base class, and each
  class becomes its own file. This also comes before any second class.
- **Give the Spotter something to aim at.** `StreetFight.targets()` ignores foes beyond 30 m, and the shot test
  (`shotgun()` in `bladeKit.js`) defaults to 22 m.
- **Health per member.** `MAX_HP` in `streetFight.js` is one number for everyone.
- **States on foes.** Wounded and slowed exist. Pinned, seeded, launched, gathered and charged are new, and need a small icon.
- **Leave-behinds** hook into `swapTo()` and `onSwap()`.

### Two things to replace before the leads ship

- **The current kit's names and some of its mechanics.** Toma's kit renames all of it, and works differently: heat and venting replace the
  life-stealing whirlwind, which leaves healing to the Grafter.
- **Kuro and Rachael are other artists' models** (Em0 MFXXX and Banjo Boi). Their VRoid Hub licences allow changes, redistribution and
  commercial use without credit, so keeping them in the wardrobe is fine. The leads are now new models of their own, so
  nobody else will have the same faces.

### Order of work

1. ~~Approve the concept art for Toma and Sena.~~ Done: the Stray Wolf and the Shrine Fox.
2. Rename and rework today's kit into the Cutter, and build Toma. This is a complete, shippable step.
3. Split the kit, then build Sena.
4. Grafter and Bulwark, with leave-behinds.
5. Rigger and Courier, which completes the ring.
