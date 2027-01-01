// THE FOUR CORNERS OF THE SCRAMBLE, as they are in photos of the last years (Wikimedia Commons, looked at only: nothing of
// them is in the game). The survey has their shapes; its walls come in the map's own styles, which made the white fashion
// block by the railway brown brick, the sign-covered corner to the south-west teal glass and the mullions of the glass
// block red. What each is made of is put right here, as the walls are unpacked (plateauWorker.js); their fronts, signs
// and screens are built over them (render/osm/corners.js). Plain data: shared by the worker and the page.
// at: a point in the building (the square's metres, x east, z south), over: how tall it must be at least; look, for a wall
// face by its middle and its southernmost edge: style and wall colour (sRGB), flags on and off (build-shibuya.mjs: 1 no windows, 2 a shop, 8 small tiles,
// 16 a dark plinth, 32 coloured trims)
const WHITE = [233, 233, 229], SMOKE = [52, 58, 66];
export const CORNERS = [
  // north-east: white tile, hardly a window, and a dark glass stair tower on the crossing's side
  { id: 'white', at: [40, -40], over: 30, look: (x, z, south) => (south > -16.9 || (x > 31.2 && z > -28.5) ? { style: 0, wall: SMOKE, off: 32 } : { style: 1, wall: WHITE, on: 1, off: 32 }) },
  // north-west: the glass block, silver
  { id: 'glass', at: [-12, -43], over: 30, look: () => ({ style: 0, wall: [176, 184, 192], off: 32 }) },
  // south-west: a pale frame round dark red windows
  { id: 'signs', at: [-53, 30], over: 30, look: () => ({ style: 1, wall: [214, 210, 204], off: 32 }) },
  // west: a slim round tower of signs, a red front as narrow as a door, a white one with balconies
  { id: 'slim', at: [-50, -38], over: 30, look: (x, z) => ({ style: 1, wall: x > -44 && z > -36 ? [70, 72, 80] : [226, 226, 222], off: 32 }) },
];
