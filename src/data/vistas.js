// ARRIVALS: eight places in Shibuya worth stopping for. The first time you walk into one, the camera drops to the pavement
// behind you and looks up at what the place is known for (src/render/vistas.js). Plain data.
//   x, z   the middle of the place, in the surveyed zone's metres (east and south of 35.6595 N, 139.7005 E)
//   r      how near you have to come
//   look   [x, z] the thing looked at
//   tilt   how far up the camera looks, degrees; fov its lens, degrees; low the camera's height, metres
//   phone  shown on phones too (four of the eight)
export const VISTAS = [
  { id: 'scramble', name: 'Scramble', x: 4, z: 6, r: 16, look: [-14, -40], tilt: 17, fov: 78, low: 0.7, phone: true },
  { id: '109', name: '109', x: -88, z: -8, r: 14, look: [-129, -4], tilt: 20, fov: 78, low: 0.6, phone: true },
  { id: 'hachiko', name: 'Hachiko', x: 36, z: 50, r: 12, look: [62, 51], tilt: 13, fov: 74, low: 0.8, phone: true },
  { id: 'centergai', name: 'Center-gai', x: -45, z: -45, r: 13, look: [-100, -92], tilt: 13, fov: 76, low: 0.7, phone: true },
  { id: 'udagawa', name: 'Udagawa back street', x: -203, z: -250, r: 14, look: [-215, -309], tilt: 14, fov: 74, low: 0.7 },
  { id: 'miyashita', name: 'Miyashita', x: 165, z: -150, r: 22, look: [132, -235], tilt: 13, fov: 76, low: 0.7 },
  { id: 'ginza', name: 'Ginza Line gate', x: 177, z: 8, r: 15, look: [178, 60], tilt: 15, fov: 76, low: 0.7 },
  { id: 'dogenzaka', name: 'Dogenzaka', x: -176, z: 27, r: 18, look: [-292, 74], tilt: 14, fov: 74, low: 0.7 },
];

// what else in the zone is worth having in the picture when the camera looks for one by itself: [x, z, how much]
export const SIGHTS = [[-129, -4, 1], [-14, -40, 0.9], [148, 125, 0.7], [140, -270, 0.5], [178, 55, 0.6]];
