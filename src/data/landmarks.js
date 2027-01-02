import { LANDMARKS_WEST } from './landmarksWest.js';
import { LANDMARKS_EAST } from './landmarksEast.js';
import { LANDMARKS_SINGAPORE } from './landmarksSingapore.js';

// LANDMARKS: real structures the map's 3D buildings can't draw (they stack them as boxes), replaced by models
// built in Blender (blender/build_landmarks.py → public/models/landmarks.glb) at their real coordinates.
//   clear    the map's building parts whose centre is within this many metres are left out (the tower's own parts)
//   heading  the structure's turn from north, degrees clockwise (read off its footprint in OpenStreetMap)
//   foot     the height it stands at (m above the sea), for a bridge whose middle is over water: the sea bed there
//            changes as finer terrain comes in, and its road and its model would come to stand at different heights
//   far      drawn up to this far away (m): the skyline marks you see across a city
//   flood    its floodlights at night, times its own colours (the Eiffel Tower's bronze comes out gold)
//   lit      how strong: dark iron takes more than pale stone
//   skin     a dressing over the map's own building (clear 0: the building stays, with its shops, roof and
//            collisions; the model is built on its real footprint, blender/build_landmarks.py SHIBUYA)
//   also     more circles to clear, for a spread-out site: [metres east, metres north, radius] of its point
//   solid    what you can't walk through and can stand on: [x, y, width, depth, height] boxes in metres, x to its right
//            and y to its back before the heading turns it (depth 0: a round one, width its radius); a sixth number is
//            the height its underside hangs at, a seventh its own turn (degrees clockwise)
//   rails    railings, in the same form as solid: they stop you, and you can jump them but not climb onto them
//   within   an outline to clear as well: [[metres east, north], ...] of its point, every building whose middle is in it
//   grounds  a terrace of its own this far round its point (metres): paved, with no trees on it
//   drawn    no model: drawn by the game itself, round the road that runs through it (render/osm/overRoad.js)
//   paved    a square or a quay of its own the map has as lawn: its outline, [[metres east, north], ...] of its point
//   bare     what it clears leaves open ground (sand), not the paving of a built-up place
//   drape    laid over the ground: every part rises and falls with the terrain under it (rows of tombs)
//   path     [[east, north], ...]: a draped wall's line. It rises and falls with the ground along the line, stays level
//            across, and level through its towers (level: [[east, north, radius], ...]); wall: its { width, height },
//            solid, with the walkway on top
//   open     no trees within this many metres: open ground round it (Stonehenge's plain)
//   plain    the buildings within this many metres carry no posters, graffiti or stickers
//   deck     a bridge that carries the map's own road: { half, h(y) }, the road's height above the landmark's foot y
//            metres along it (its y runs along the road), out to half either way. wide: only the roads that keep
//            within that many metres of its middle; climb: past its ends the roads of class cls come down at this grade until
  //            they meet their own height (else within 80 m); walk(y): a walkway down the middle, this much above the road
//            under(sub, layer): on a bridge of two decks, how far below its road the tracks (sub) and the lower road
//            (by the map's layer) run; span: [from, to] along it, where the model carries the road and the map's own
//            columns are left out (else half either way)
//   blocks   a building's many small solid parts (each strip of its floor, each step): { ring [east, south, …], lo, h }
//   wheel    its big wheel, which turns and can be ridden (render/osm/flyer.js)
//   kit      the model file it is in (public/models), when not landmarks.glb: one per region, loaded on arrival
export const LANDMARKS = [
  ...LANDMARKS_WEST, ...LANDMARKS_EAST, ...LANDMARKS_SINGAPORE,
  { id: 'eiffel', name: 'Eiffel Tower', lat: 48.85826, lon: 2.29451, clear: 20, heading: 44.2, far: 30000, flood: 0xfff2c8, lit: 1.5 },
  { id: 'tokyotower', name: 'Tokyo Tower', lat: 35.65858, lon: 139.74543, clear: 10, heading: 34.0, far: 30000, flood: 0xffe6c8, lit: 0.8 },
  // Shibuya, around the Scramble: the station tower, the glass corner block with the giant screen over the crossing,
  // and the silver drum where Dogenzaka and Bunkamura-dori fork
  { id: 'scramble_tower', name: 'Shibuya station tower', lat: 35.6583776, lon: 139.7021448, clear: 0, heading: 0, far: 8000, flood: 0xe8f0ff, lit: 0.25, skin: true },
  { id: 'qfront', name: 'Scramble corner block', lat: 35.659839, lon: 139.7003838, clear: 0, heading: 0, far: 2500, flood: 0xdfe8ff, lit: 0.2, skin: true },
  { id: 'shibuya_drum', name: 'Dogenzaka drum', lat: 35.6595387, lon: 139.6990666, clear: 0, heading: 0, far: 2500, flood: 0xfff2e0, lit: 0.45, skin: true },
  { id: 'bigben', name: 'Elizabeth Tower (Big Ben)', lat: 51.50072, lon: -0.12462, clear: 7.5, heading: 6.2, far: 12000, flood: 0xfff0d0, lit: 0.5 },
];
