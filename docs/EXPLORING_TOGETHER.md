# Exploring together

Up to four players can be in the same Eden, training sim and streets of Earth. It uses the crew of the extraction missions
([EXTRACTION_MISSIONS.md](EXTRACTION_MISSIONS.md)): one crew for both, so friends who are out together can start a mission from where they are.

## Playing

1. Press **Friends** in Eden, or in the street's menu, then **Invite friends**.
2. Make an invite and send the link. It opens the game with the invite filled in.
3. Your friend presses the button there and sends you the reply. Paste it and press **Connect**. One invite for each friend.

Where there is a room server (`VITE_SIGNAL_URL`, see the missions' document) a five-letter room code does all of this, and there is no reply to send back. The published game has none at present.

The Friends screen shows where everybody is. **Go there** takes you to a friend; **Call everybody to you** asks the others to come.

## What is shared, and what is not

- Shared: where each of you is, your character, class, weapon in hand, movements, and the car you drive.
- Not shared: ship, story, money, foes, traffic, animals and weather. Each of you has your own, and friends are guests in it. You cannot hurt each other.
- Friends are drawn in Eden, in the training sim and in the streets. Flying, in space, on other worlds, in an arcade or on a train, only the name of the place is shown.
- To follow a friend to a street, your own Eden must be over the Earth.
- When the host leaves, the crew ends.
- Connections are direct, without a relay. Two strict routers may not find each other, and the players can see each other's internet address.

## In the code

| File | What it does |
| --- | --- |
| `src/sim/together.js` | What is told, cleaned on arrival; moving between two messages; invite links |
| `src/net/session.js` | `where()` and `call()`: a guest tells the host, who hands it on |
| `src/render/together.js` | `app.together`: tells where you are ten times a second, draws the others, takes you to them |
| `src/ui/friends.js`, `src/ui/mission/crewUi.js` | The screen, and the invite forms it shares with the mission board |

`PROTOCOL` in `src/data/missions.js` goes up when the messages change: two versions of the game do not join each other.
