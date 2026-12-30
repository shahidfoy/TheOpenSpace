// WHERE THE GROUND GOES ON OVER THE TRACKS: decks that stand over a railway beside a street, as they are in truth. By map
// tile (level 14), in its own metres (x east, z south).
//   ring: the deck's outline, the first side the one over the street (the tracks go in under it)
//   high: its top over the rails at the street; land: from z = land[1] north it comes down to the ground there, at land[0]
//   lawn, hut: rings on it; trees: [x, z, height, width, kind (0 zelkova 1 ginkgo 2 cherry), ]; hedges: [x, z, x, z]
//   road, walk: the paint of the crossing in front of it, on the road and on its pavements; portals: how far along the
//   tracks from the street the lattice portals stand that carry the wires (m); rails: the yellow and black fences by its gates
// Shinjuku: the first crossing out of Odakyu's station. Over the four tracks the south end of the Southern Terrace, by the
// Southern Tower (outlines: OpenStreetMap contributors; how it looks: photographs on Wikimedia Commons)
export const DECKS = [{
  tile: [14549, 6451], at: [1862, 816],
  ring: [[1850, 790.5], [1875, 817], [1883, 803], [1885, 792], [1882, 781], [1881, 759], [1876, 742], [1872, 743], [1866, 727], [1860, 708], [1854, 692], [1852, 683], [1834, 683], [1841, 704], [1857, 765], [1857, 774], [1848, 782]],
  high: 7, land: [684, 712],
  lawn: [[1857.6, 795.6], [1867.6, 791.4], [1873.4, 784], [1872.2, 810.8]], hut: [[1857, 783], [1865, 781], [1867, 789], [1859, 791]],
  trees: [[1853.4, 788.6, 6.4, 0.8, 0], [1855.4, 793, 5.2, 0.8, 2], [1862.4, 799.6, 5.6, 0.75, 0], [1868.4, 805.8, 6.6, 0.8, 0], [1875.6, 811.6, 7, 0.8, 0], [1880.4, 802, 5.6, 0.8, 2], [1878.6, 788, 5.4, 0.8, 2], [1862, 771, 5.4, 0.7, 1], [1877, 768, 5.6, 0.7, 1], [1859, 752, 5.4, 0.7, 1], [1872, 750, 5.4, 0.7, 1], [1854, 734, 5.2, 0.7, 1], [1863.4, 730, 5.2, 0.7, 1]],
  hedges: [[1851.6, 790.2, 1874.6, 814.6], [1874.7, 785, 1873.8, 810.5], [1876.4, 813.4, 1882, 803.4], [1860, 778, 1857.8, 764], [1878.6, 779, 1878, 761]],
  road: [0.235, 0.098, 0.072], walk: [0.13, 0.205, 0.135], portals: [20, 45, 68],
  rails: [[1849.4, 791.6, 1853.6, 796], [1871.6, 813.4, 1875, 817], [1844.4, 815, 1848.2, 819.2], [1865.4, 838, 1868.6, 841.6]],
}];
export const deckOf = (x, y) => DECKS.find((D) => D.tile[0] === x && D.tile[1] === y) || null;
export const inDeck = (R, x, z, m = 0) => {
  let c = false, d = Infinity;
  for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
    const [ax, az] = R[i], [bx, bz] = R[j];
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c;
    if (m) { const ex = bx - ax, ez = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(ax + ex * u - x, az + ez * u - z)); }
  }
  return c || (m > 0 && d < m);
};
