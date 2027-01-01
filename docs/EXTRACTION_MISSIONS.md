# Extraction missions

One to four players go down into a stopped city, do what has to be done there and get out with what they can carry. The
first mission is **Shibuya: Temporal Breach**, played on the real Shibuya of the open world.

## Playing

- **Start menu** → Extraction missions, or **Eden** → the mission table (the turning Earth on the bridge, `E`), or the street menu
  (`M`) → Extraction missions. All three open the same board: missions, difficulty, class, locker, record.
- **Alone:** Deploy alone.
- **Together:** one of you chooses Host a crew. With a room server (below) the others type its five letters under Join a crew.
  Without one: the host makes an invite and sends it in any chat; the friend pastes it, sends the reply back, and the host
  pastes that. One invite is good for one friend.
- `Z` `X` `V` are the temporal arts, `G` is held to take, start and revive. On a phone they are buttons.

| Step | What happens |
|---|---|
| Echoes | Three keys, in Center-gai, at Miyashita and in the station's west exit, each guarded |
| Ravager | The mini-boss on the Scramble |
| Anchors | Three devices, 36 s each. They charge only while somebody is near and no Ryft is |
| Choice | Call the skiff, or wake the Riftborn (three phases, the best loot) |
| Falling | A friend gets you up, or one of two lifts from the skiff. With nobody in the crew left standing the mission is lost; alone you still have the lifts |
| Extraction | Hold for 50 s, then be aboard. What you carried is yours; lost, it stays there |

Skins, auras and wraps are kept the moment they are found. Materials and relics have to be carried out.

## How it is built

| Path | What |
|---|---|
| `src/data/missions.js` | The list. A new mission is an entry here and a map |
| `src/data/missions/` | Shibuya's places, and its walk grid (`scripts/mission-grid-console.js`, then `scripts/build-mission-grid.mjs`) |
| `src/render/mission/relic.js` | What the mission's things are made of: painted metal with an ink line, glass, light and signs on the ground |
| `src/render/osm/bankWalls.js` | The walls of raised railways and roads, solid on foot |
| `src/data/{ryfts,loot,temporalArts}.js` | Foes, rewards, abilities: the numbers |
| `src/sim/mission/` | The rules, with no picture. `sim.js` decides, `replica.js` is what a guest has of it |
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
- In co-op nobody swaps squad members, and slow motion slows the foes, not the others.
- Osaka and New York are on the board as announced missions. They cannot be played yet.

## Checklist

Tried in the real game unless it says otherwise. Missions were played by a script working the game's own controls.

- [x] Start menu, Eden's table and the street menu open the board; launch, results, and back to Eden or the street
- [x] Echoes, Ravager, anchors, Riftborn, extraction, results
- [x] Two separate browsers through a whole mission: shared foes, bosses, objectives and result, own finds
- [x] Joining by room code and by pasted invite; reviving; reloading the page and coming back into the mission; the host quitting
- [x] Wraps on a car, auras and the table's colour on Eden
- [x] The open world after a mission: walking, a car, the menu
- [x] Rules, walk grid, network texts and crew places: `npm test`
- [ ] Three and four players at once (the rules are tested for four, the network has been tried with two)
- [ ] Two players on different networks
- [ ] A real phone (checked at phone size on a computer)
- [ ] Difficulty tuned with people
