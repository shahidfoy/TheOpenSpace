// LANDMARKS: real structures the map's 3D buildings can't draw (they stack them as boxes), replaced by models
// built in Blender (blender/build_landmarks.py → public/models/landmarks.glb) at their real coordinates.
//   clear    the map's building parts whose centre is within this many metres are left out (the tower's own parts)
//   heading  the structure's turn from north, degrees clockwise (read off its footprint in OpenStreetMap)
//   far      drawn up to this far away (m): the skyline marks you see across a city
//   flood    its floodlights at night, times its own colours (the Eiffel Tower's bronze comes out gold)
//   lit      how strong: dark iron takes more than pale stone
export const LANDMARKS = [
  { id: 'eiffel', name: 'Eiffel Tower', lat: 48.85826, lon: 2.29451, clear: 20, heading: 44.2, far: 30000, flood: 0xfff2c8, lit: 1.5 },
  { id: 'tokyotower', name: 'Tokyo Tower', lat: 35.65858, lon: 139.74543, clear: 10, heading: 34.0, far: 30000, flood: 0xffe6c8, lit: 0.8 },
  { id: 'bigben', name: 'Elizabeth Tower (Big Ben)', lat: 51.50072, lon: -0.12462, clear: 7.5, heading: 6.2, far: 12000, flood: 0xfff0d0, lit: 0.5 },
];
