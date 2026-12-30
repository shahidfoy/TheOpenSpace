# The soundtrack

The songs are written here and rendered to `public/audio/music/`. You need Python 3 with numpy (the one inside
Blender will do) and ffmpeg.

| File | What |
|---|---|
| `recorded.py` | The instruments: recordings of a real piano, violins, cellos, guitars, bass, saxophone and drums |
| `synth.py` | The guitar amps, the room, the shaker, tambourine and handclaps; and older instruments modelled in code, no longer used in the songs |
| `songs.py` | The songs, as notes and chords. `python songs.py tide loud` renders those two; no names, all of them |
| `check.py` | Is every modelled instrument in tune and clean? |
| `sfx.py` | The sound effects, cut from recordings: `RECORDINGS=<folder> python sfx.py` (needs only numpy and ffmpeg) |
| `listen.py` | A finished song in numbers: its balance, its shape, its width |

## The recordings

They are not in this repository (about 2 GB). All are CC0 1.0. Clone them into one folder under these names, and set
`INSTRUMENTS` to that folder:

| Folder | From | What is used |
|---|---|---|
| `orchestra` | https://github.com/sgossner/VSCO-2-CE | Upright Piano, Violin Section, Cello Section |
| `guitars` | https://github.com/sfzinstruments/karoryfer.black-and-green-guitars | The electric guitars |
| `martin` | https://github.com/sfzinstruments/Discord-SFZ-GM-Bank | `Discord GM/Melodic/026-Acoustic Guitar (steel)`: the acoustic guitar |
| `shiny` | https://github.com/sfzinstruments/karoryfer.shinyguitar | `Samples/acoustic`: the hollow guitar, by its microphone |
| `bass` | https://github.com/sfzinstruments/karoryfer.growlybass | The bass |
| `sax` | https://github.com/sfzinstruments/karoryfer.weresax | The alto saxophone |
| `drums` | https://github.com/sfzinstruments/karoryfer.big-rusty-drums | The drum kit |

On Windows clone with `-c core.autocrlf=false` and put `* -text` in `.git/info/attributes`, then check the files out again:
otherwise Git rewrites bytes inside the recordings and some will not open.

One tune runs through the game, the Tidemark (`TIDE` and `SWELL` in `songs.py`): alone on a piano on the title screen,
with a full band in *Someday Shoreline*, very slowly in *Above the Blue*, and in the minor in the fight's *Break Formation*.

## The sound effects

`sfx.py` reads recordings named by their number on freesound.org (`669623.mp3`; the list is in `public/audio/CREDITS.txt`) and
writes two strips, `public/audio/sfx/engine.mp3` and `sfx.mp3`, with `src/audio/bank.json` saying where each sound is.
`node more.mjs <folder>` does the same for the crossing bells, train chimes and helicopter (`more.mp3`, `src/audio/more.json`); it needs only Node and ffmpeg.

In the game: `src/audio/audio.js` plays the sound effects, `gearbox.js` works out an engine's revs, `engine.js` plays them, `score.js` picks the soundtrack, `radio.js` is the car radio, and
`songs.js` lists the songs. After changing a song's length, change it there too.
