// WHERE YOU LAND ON THE OTHER WORLDS: each base stands at a real place on its world. (Those of the giants float in their
// clouds, or fly in their rings.) [the place, lat, lon east]
export const SITES = {
  sun: null, mercury: ['Caloris Basin', 30.5, 170.2], venus: ['Over Aphrodite Terra', -5.8, 104.8], moon: ['Tycho crater', -43.3, -11.2], mars: ['Tharsis, below Olympus Mons', 12, -125],
  ceres: ['Occator crater', 19.8, 239.3], jupiter: ['The Great Red Spot\'s edge', -20, -60], europa: ['Conamara Chaos', 9.7, 87.3], saturn: ['Under the rings', 6, 20], titan: ['Shangri-La, by the Huygens site', -10.3, 167.7],
  uranus: ['The bright polar cap', 58, 10], neptune: ['The southern storms', -30, 60], pluto: ['Sputnik Planitia', 20, 180],
};
// worlds a click on the map can pick, from the Sun out, and how far out each is drawn (the true distances would leave all of the
// inner ones on top of the Sun; where on its ring each world is, is where it is today)
export const RINGS = { mercury: 0.42, venus: 0.62, earth: 0.86, mars: 1.1, ceres: 1.33, jupiter: 1.62, saturn: 1.98, uranus: 2.3, neptune: 2.58, pluto: 2.82 };
export const MOONS = { moon: ['earth', 0.17], europa: ['jupiter', 0.22], titan: ['saturn', 0.29] };
export const SIZE = { sun: 0.21, mercury: 0.052, venus: 0.082, earth: 0.092, moon: 0.034, mars: 0.068, ceres: 0.034, jupiter: 0.17, europa: 0.034, saturn: 0.135, titan: 0.042, uranus: 0.11, neptune: 0.108, pluto: 0.042 };
