// Facade styles' bay widths and the building palettes, shared by the map worker (osmWorker.js) and the PLATEAU
// zones (plateau.js), so a building drawn from either source takes the same colours. Linear colour.
// facade styles (the shader draws each): 0 glass tower, 1 office bands, 2 apartment balconies, 3 small mixed-use,
// 4 house, 5 warehouse, 6 classic masonry (brick: London terraces, New York walk-ups with fire escapes),
// 7 Haussmann (Paris and continental European city blocks: dressed stone, tall French windows, iron balconies,
// under a zinc mansard roof with dormers and chimney stacks)
export const BAY = [1.5, 1.8, 3.0, 2.6, 3.0, 6.0, 2.8, 2.6, 4.5];
// pastel, slightly desaturated walls in the anime-street look; an OSM colour wins where mapped
export const WALLS = [
  [[0.8, 0.84, 0.86], [0.74, 0.79, 0.84], [0.86, 0.84, 0.8], [0.82, 0.8, 0.76]], // glass: mullion / spandrel tint
  [[0.9, 0.85, 0.74], [0.86, 0.79, 0.66], [0.84, 0.82, 0.78], [0.88, 0.74, 0.62], [0.8, 0.8, 0.78]], // limestone, sand, warm concrete
  [[0.95, 0.9, 0.8], [0.93, 0.8, 0.68], [0.9, 0.84, 0.72], [0.84, 0.86, 0.78], [0.94, 0.76, 0.7], [0.82, 0.8, 0.78]],
  [[0.95, 0.82, 0.68], [0.93, 0.88, 0.76], [0.8, 0.52, 0.4], [0.82, 0.86, 0.74], [0.95, 0.74, 0.68], [0.92, 0.78, 0.5], [0.78, 0.8, 0.82]],
  [[0.96, 0.94, 0.9], [0.92, 0.86, 0.76], [0.88, 0.9, 0.86], [0.95, 0.88, 0.8], [0.94, 0.8, 0.7]],
  [[0.78, 0.77, 0.74], [0.84, 0.8, 0.72], [0.66, 0.42, 0.36], [0.7, 0.76, 0.78]],
  [[0.86, 0.6, 0.5], [0.72, 0.46, 0.38], [0.9, 0.84, 0.72], [0.94, 0.88, 0.76], [0.82, 0.74, 0.62]],
  [[0.93, 0.88, 0.78], [0.9, 0.85, 0.74], [0.95, 0.91, 0.82], [0.88, 0.83, 0.72]], // Lutetian limestone
  [[0.8, 0.76, 0.68], [0.74, 0.7, 0.62], [0.84, 0.78, 0.66], [0.72, 0.71, 0.68]], // old stone: churches, bell towers
];
// regional wall palettes (display colour) that replace a style's default where the local architecture says so
export const REGION_WALLS = {
  uk6: [[0.66, 0.36, 0.28], [0.58, 0.32, 0.26], [0.74, 0.46, 0.34], [0.8, 0.66, 0.5], [0.62, 0.42, 0.34]], // London stock and red brick
  ny6: [[0.6, 0.38, 0.32], [0.5, 0.33, 0.29], [0.66, 0.46, 0.38], [0.46, 0.35, 0.31], [0.74, 0.58, 0.48]], // walk-up brick, brownstone
  south7: [[0.92, 0.78, 0.58], [0.88, 0.66, 0.48], [0.94, 0.86, 0.7], [0.84, 0.58, 0.44], [0.9, 0.82, 0.66]], // Mediterranean ochres
  north7: [[0.86, 0.84, 0.78], [0.78, 0.82, 0.8], [0.92, 0.86, 0.74], [0.84, 0.72, 0.64], [0.74, 0.78, 0.84]], // central / northern pastels
  // Tokyo mid-rises: cream and beige render, peach and salmon paint, terracotta and brown tile, the odd sage
  asia: [[0.95, 0.89, 0.77], [0.9, 0.8, 0.66], [0.95, 0.76, 0.62], [0.8, 0.5, 0.38], [0.93, 0.72, 0.68], [0.92, 0.8, 0.56],
    [0.8, 0.85, 0.74], [0.84, 0.8, 0.74], [0.66, 0.47, 0.37], [0.96, 0.93, 0.86], [0.88, 0.62, 0.46], [0.9, 0.84, 0.7]],
  // Singapore: white render above all, and the shophouses' painted plaster: mint, powder blue, butter, rose, apricot
  sg: [[0.96, 0.96, 0.93], [0.94, 0.93, 0.88], [0.9, 0.93, 0.94], [0.74, 0.88, 0.8], [0.72, 0.83, 0.92], [0.96, 0.88, 0.66],
    [0.94, 0.78, 0.76], [0.96, 0.82, 0.66], [0.97, 0.95, 0.9], [0.85, 0.88, 0.86]],
};
export const lin = (c) => c.map((v) => Math.pow(v, 2.2));
for (const p of WALLS) for (let i = 0; i < p.length; i++) p[i] = lin(p[i].map((v) => v * 0.82));
for (const k of Object.keys(REGION_WALLS)) REGION_WALLS[k] = REGION_WALLS[k].map((c) => lin(c.map((v) => v * 0.82)));
export const CHIMNEY = lin([0.6, 0.53, 0.46]); // (what roofs are made of: roofs.js)

// THE KERB KIT (sRGB hex): the kerb stones, the gutter strip on the road side of them, its drain grates and the
// white guard-pipe rail. Shibuya's survey streets (scripts/plateau/streetDetail.mjs, plateauWorker.js) and every other
// city's map streets (osmWorker.js, kerbKit.js) are built from the same pieces, in the same colours
export const KIT = { kerb: 0xc9c6bf, gutter: 0xb3b0a8, grate: 0x2e2d2b, rail: 0xefefeb };
