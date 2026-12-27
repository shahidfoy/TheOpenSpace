# The soundtrack and the sounds

Everything you hear is written here and rendered to `public/audio/`. You need Python 3 with numpy (the one inside
Blender will do) and ffmpeg.

| File | What |
|---|---|
| `synth.py` | The instruments: piano, strings, choir, saxophone, guitars and their amps, basses, drums, the room |
| `songs.py` | The songs, as notes and chords. `python songs.py tide loud` renders those two; no names, all of them |
| `sfx.py` | The sound effects and the loops (engines, rain, the sea) |
| `check.py` | Is every instrument in tune and clean? |
| `listen.py` | A finished song in numbers: its balance, its shape, its width |

One tune runs through the game, the Tidemark (`TIDE` and `SWELL` in `songs.py`): alone on a piano on the title screen,
with a full band in *Someday Shoreline*, on a music box in *Above the Blue*, and in the minor in the fight's *Break Formation*.

In the game: `src/audio/audio.js` plays the sounds, `score.js` picks the soundtrack, `radio.js` is the car radio, and
`songs.js` lists the songs. After changing a song's length, change it there too.
