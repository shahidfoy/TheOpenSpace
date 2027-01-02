# Extraction missions

One to four players go down into a stopped city, do what has to be done there and get out with what they can carry. All of
it is played on the real cities of the open world.

| Mission | Where | Behind the tear | Your own vehicle |
|---|---|---|---|
| Temporal Breach | Shibuya | The Riftborn | yes |
| Undertow | Dotonbori, Osaka | Tidemaw | no |
| Standstill | Times Square | Gridlock | yes |
| Last Express | Marunouchi | The Conductor | yes |
| Night Parade | Shibuya, after dark | The Gashadokuro | yes |
| A Thousand Folds | Asakusa | The Paper Empress | no |
| The First Hour | Westminster, before dawn | The First Hour | no |
| The Last Stroke | Westminster | Chronarch, a god | no |
| Eight Heads | Asakusa | Orochi, a god | no |
| The Unmade Sun | Champ de Mars, Paris | Seraph Zero, a god | yes |

## Playing

- **Start menu** → Extraction missions, or **Eden** → the mission table (the turning Earth on the bridge, `E`), or the street menu
  (`M`) → Extraction missions. All three open the same board: missions, difficulty, class, teammates, Mythics cards, locker, record.
- **Mythics cards:** the three in your slots work on missions too. They are yours alone, so they go with you when you change places with
  a teammate. New ones still come from the card machines in the arcades, not from missions.
- **Alone:** Deploy. Up to three AI teammates come along: on the board you pick who each of them is and which class they fight with,
  or Nobody. You can be any of them at any time (`1` to `4`, their picture, or the menu).
- **Together:** one of you chooses Host a crew. With a room server (below) the others type its five letters under Join a crew.
  Without one: the host makes an invite and sends it in any chat; the friend pastes it, sends the reply back, and the host
  pastes that. One invite is good for one friend. In a free place the host can put an AI teammate. A friend who joins a full crew takes the place of one.
- `Z` `X` `V` are the temporal arts, `G` is held to take, start and revive. On a phone they are buttons.

A mission is a few of these steps (`stages` in its map), then the boss or god, then the way out:

| Step | What happens |
|---|---|
| Echoes | Keys in the streets round about, each guarded |
| Hunt | A mini-boss: Ravager, Harrier, the Nameless, Nine Tails or the Glass Colossus |
| Rifts | Gates one after another, each open for so many seconds. Meant for a car |
| Siege | Hold a place against waves |
| Anchors | Three devices, 36 s each. They charge only while somebody is near and no Ryft is |
| Choice | Call the skiff, or wake the boss (the best loot) |
| God | No choice: it comes. At every change nothing touches it until its wards are broken |
| Falling | A friend gets you up, or one of two lifts from the skiff. With nobody in the crew left standing the mission is lost; alone you still have the lifts. AI teammates help up too, and when the one you play falls you go on as the next who stands |
| Extraction | Hold for 50 s, then be aboard. What you carried is yours; lost, it stays there |

Weapons, vehicle parts, skins, auras and wraps are rare, and kept the moment they are found; the best fall from one boss alone. They are put on in the board's Locker. Materials and relics have to be carried out.

## The Ryfts

| Rank | Who |
|---|---|
| Common | Shadling, Ticker, Courser, Kasa, Chochin, Glass Hound |
| Elite | Stalker, Choir Wisp, Bastion, Weaver, Lumen Moth, Tengu, Keepsake, Glass Reaper |
| Mini-boss | Ravager, Harrier, the Nameless, Nine Tails, Glass Colossus |
| Boss | The Riftborn, Tidemaw, Gridlock, the Conductor, the Paper Empress, the Gashadokuro, the First Hour |
| God | Chronarch, Orochi, Seraph Zero |

Kasa (an umbrella), Chochin (a lantern), Tengu, Nine Tails (a fox) and the Gashadokuro (a skeleton made of skeletons) come from
Japanese yokai. The four of glass are the first models the game had. The Keepsake sits still and looks like a chest until you
are close or somebody hits it.

## How it is built

| Path | What |
|---|---|
| `src/data/missions.js` | The list. A new mission is an entry here and a map |
| `src/data/missions/` | Each map's places, and its walk grid (`scripts/mission-grid-console.js`, then `scripts/build-mission-grid.mjs`) |
| `src/render/mission/relic.js` | What the mission's things are made of: painted metal with an ink line, glass, light and signs on the ground |
| `src/render/osm/bankWalls.js` | The walls of raised railways and roads, solid on foot |
| `src/data/{ryfts,loot,temporalArts}.js` | Foes, rewards, abilities: the numbers |
| `src/sim/mission/` | The rules, with no picture. `sim.js` decides, `replica.js` is what a guest has of it |
| `scripts/ryft-sculpt/` | The Ryfts' bodies as sculptures in code: `node scripts/ryft-sculpt/build.mjs [name …]` writes `public/ryfts/` |
| `src/render/mission/{ryftMesh,ryftPose,ryftModels}.js` | How they are drawn, how they move, and both put into the street |
| `src/render/mission/goddess.js`, `goddess/` | The four bosses made from our own VRoid people (the Paper Empress, the Riftborn, Chronarch, Seraph Zero): one file set each, one line to register. Their sculptures are kept as the fallback |
| `scripts/mission-lab/goddess-{base,check,sheet}.mjs` | Makes such a boss's body, checks it in every attack and phase, and takes its pictures |
| `src/render/mission/ryftGlass.js` | The black-glass Ryfts: made of splinters when they are needed, no file |
| `src/render/mission/wheels.js`, `src/render/drive/parts.js` | Driving on a mission, and what can be bolted on |
| `src/render/chars/arsenal.js` | The found weapons |
| `scripts/mission-lab/` | Pictures of Ryfts, chests and missions without playing: `heroes.mjs` and `cards.mjs` make the board's |
| `src/sim/locker.js` | What you own and wear (`openspace_locker`), apart from the game's other saves |
| `src/render/mission/` | The mission laid over the open world's street, and its controller (`missions.js`) |
| `src/render/chars/{temporal,aura}.js` | The arts and the auras, everywhere you play |
| `src/ui/mission/` | Board, HUD, results |
| `src/net/` | Crew, peer connections, room codes |

**Moving.** You run at 7 m/s and sprint at 10.6 (`SWIFT`, `src/render/chars/parkour.js`), on the street, in missions and in the
training sim; Eden's deck stays calm. A dash has three charges and runs on into a sprint. While awakened you are an eighth faster and
any tall wall is a floor (`src/render/chars/wallRun.js`): up it, along it, over the top; jump kicks off, a dash shoots you on.

**What you leave behind** is paper (`src/render/chars/paper.js`): a double in the pose you had, edged in your class's colour, that
tears into charms. Fast moves leave your outline instead.

**Who decides.** The host's machine runs the mission. A guest sends requests ("I hit this", "I am holding that"); range,
rate, damage, objectives, loot and the end are decided at the host's. The host's own machine is trusted: there is no neutral server.

**Room codes** need a small server that passes on the two connection texts and nothing else. `npm run dev` has it built in. For
the published game run `npm run signal` somewhere with https and build with `VITE_SIGNAL_URL=https://…`. Without it the board
offers invites only. `VITE_STUN` changes the STUN server (default: Google's public one, which sees the players' addresses);
`off` limits it to one network.

## On a touch screen

- The stick runs; pushed well past its ring it sprints.
- The three abilities sit by the attack pad. AWAKEN and ULT appear over it when they can be used.
- Hold what a prompt offers to do it. A small phone shows less while you fight.

## Limits

- The host's machine is the authority, and the host is trusted. When the host leaves, the mission ends for everybody; nobody takes over.
- Whether a blow landed on you is judged on your own machine, so that dodging feels right. Everything else is the host's to decide.
- Connections are direct. There is no relay (TURN), so two strict routers may not find each other.
- The same crew can also walk about Eden and the streets of Earth together between missions: [EXPLORING_TOGETHER.md](EXPLORING_TOGETHER.md).
- Friends see your character, class, weapon, skin, aura, health and moves. The trails of a blade only its owner sees.
- In co-op nobody changes places with a teammate, AI or not, and slow motion slows the foes, not the others.

## AI teammates

All of them are on the street at the same time and fight with the real moves of their class. They follow you, go for different
Ryfts, step out of red, block yellow, heal (the Medium), help up whoever is down and hold an anchor's ring with you. In a car they
ride along out of sight. What they do not do: take keys, start anchors, open chests or call the skiff. That is for you to decide.

- To the rules they are players with a mark, `bot` (`src/sim/mission/sim.js`). They find nothing,
  hit half as hard as you, never use a lift, and nobody waits for them at the skiff. One left lying gets up after 40 s.
- Each one makes the mission harder (`RULES.bot…` in `sim.js`): it counts as 0.7 of a player for how many Ryfts come and as 0.85 for the
  health of mini-bosses, bosses and gods, adds only a little to an anchor you are holding, and a Ryft goes for you before it goes for them.
- So does every friend (`RULES.crew`): more Ryfts at once, all of them with more health, mini-bosses, bosses and gods that strike oftener, and
  an anchor that charges hardly faster for a crew. A mission alone, with nobody along, is the measure and is not touched by this.
- What they would press is decided in `src/sim/mission/botMind.js` (plain, tested without a game). Their bodies, and changing places
  with one, are in `src/render/mission/squad.js`, on the machine that has the rules: yours alone, or the host's.

## Checklist

Tried in the real game unless it says otherwise. Missions were played by a script working the game's own controls.

- [x] Start menu, Eden's table and the street menu open the board; launch, results, and back to Eden or the street
- [x] Echoes, Ravager, anchors, Riftborn, extraction, results
- [x] Two separate browsers through a whole mission: shared foes, bosses, objectives and result, own finds
- [x] Joining by room code and by pasted invite; reviving; reloading the page and coming back into the mission; the host quitting
- [x] Wraps on a car, auras and the table's colour on Eden
- [x] The open world after a mission: walking, a car, the menu
- [x] Rules, walk grid, network texts and crew places: `npm test`
- [x] The six new missions from start to hoard, by a script that skips the fighting; driving, ramming, the roof gun, getting in and out
- [x] Night Parade, A Thousand Folds and The First Hour: the rules from start to hoard by the tests; most of their Ryfts looked at in the real streets
- [x] AI teammates alone: fighting, getting each other up, changing places, all down and the lift, back in the city as yourself
- [ ] The nine new missions fought through by a person, alone and together; vehicles in co-op
- [ ] Three and four players at once (the rules are tested for four, the network has been tried with two)
- [ ] Two players on different networks
- [ ] A real phone (checked at phone size on a computer)
- [ ] Difficulty tuned with people
