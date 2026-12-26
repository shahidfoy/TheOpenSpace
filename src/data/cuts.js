// HIGHWAYS IN A CUT: where a real highway runs in a trench under the streets, which the terrain data (a point every 60 m)
// doesn't know. Without this the map's roads came out the other way round: the highway up on columns through the houses.
//   lat, lon, turn   the place's own frame: s runs along the cut, c across it to the left of the way s goes, in metres;
//                    s points to 90 + turn degrees on the compass
//   floor            the carriageway's height over the sea along it [s, y]
//   lo, hi           the faces of its two walls [s, c]
//   cover            the stretches with a roof at street level (the avenues' bridges, the houses' platforms, tunnels)
//   bore             the covered stretch that lies under the ground itself, streets and houses on it
//   cross            the stretches of the roof that are streets (the rest are platforms: nothing of the map grows there)
//   decks            streets on bridges of their own over it, at any angle: { p: [from, to], w: half their width, road: half their lanes' } or, for what
//                    is no street, its four corners { q }
//   bank             where a side is a planted slope instead of a wall: { lo, hi: [s, how far out it reaches] }
//   green            what is planted of its floor: [s, s, c, c]
//   main             where the motorway's own lanes come down to the floor and are on it, where they leave it and are off it
//   links, past      [from, to] in s where a slip road without a way of its own is on the floor; [from, to] in c for the lanes
//                    past the cut's end
//   mains            the middle lines of the motorway's own carriageways: where a slip road parts from one lies a gore
//   half             half a carriageway's width in it, its slip roads in proportion
//   ways             the slip roads, and the lanes past the cut's ends: { p: [s, c, y] ..., fade: [from, to] in s, or ease:
//                    [m, m] over which either end comes to the street's own height, low: other ramps pass high over it }
//   bars             the barriers between carriageways, columns on them under the roofs: { p: [s, c] ..., bare: no columns, up: at
//                    the height of the lanes either side, masts: a lamp every so many metres }
//   walls            faces from floor to roof inside it: [s, c] ...
//   look             'concrete', or the stone of New York's
//   towers           what stands on the platforms (render/osm/roadCut.js)
export const CUTS = [
  // The Trans-Manhattan Expressway (I-95), New York, and the four Bridge Apartments of 1964 on their platforms over it,
  // between 178th and 179th Streets; from its tunnel under the bus station to Amsterdam Avenue and the river
  {
    id: 'transmanhattan', lat: 40.8474, lon: -73.9345, turn: 30, far: 5200,
    floor: [[-555, 55.9], [-500, 52.4], [-450, 50], [-300, 49.8], [-165, 49.4], [-93, 49], [-46, 48.6], [12, 47.2], [45, 45.2], [87, 42.6], [130, 40.2], [180, 38.4], [226, 37.6], [290, 37.2], [330, 37.4], [400, 38.2], [430, 38.4]],
    lo: [[-555, -103], [-533, -96], [-500, -85.5], [-450, -72], [-290, -30.5], [-247, -21.5], [-204, -18.5], [-123, -17.5], [99, -17.5], [118, -19.8], [145, -21.4], [287, -19], [340, -14]],
    hi: [[-555, -43], [-530, -40], [-502, -34], [-478, -27.5], [-450, -21], [-303, 21.5], [-253, 31.5], [-225, 33.5], [-124, 36], [45, 39.5], [62, 39.5], [98, 42], [130, 44.2], [176, 45.9], [242, 47.2], [340, 52]],
    cover: [[-450, -123], [-93, 12], [45, 98], [217.5, 236.5]],
    bore: [-450, -176],
    cross: [[-176, -156], [-56, -36], [77, 98], [217.5, 236.5]],
    mains: [[[-615.7, -97.1], [-453.6, -53.9], [-293.7, -10.7], [-271.5, -5.4], [-259.8, -3.2], [-247.2, -1.4], [-234.2, -0.1], [-205.7, 1.4], [11.8, 5.3], [113.7, 8.4], [270.8, 11.2], [289.7, 12.8], [310.1, 15.6], [383.8, 30.1]],
      [[-605.3, -105.5], [-552.3, -91], [-445.1, -64], [-290.4, -23.3], [-275.9, -19.8], [-261.7, -16.9], [-248.1, -14.8], [-220, -12.1], [-204.2, -11.2], [55.8, -7.2], [76.4, -7.6], [91.1, -8.9], [105.1, -11.1], [118.2, -12.4], [137.9, -13.6], [153.4, -14], [170.2, -14.1], [302.2, -11.9], [314.1, -10.9], [326.3, -8.5], [343, -3.5], [360.3, 4], [386.5, 18.6]],
      [[241.9, 41.6], [159.3, 39.7], [73.4, 33.7], [44.6, 32.3], [-225.9, 27.1], [-240, 26.3], [-266.4, 22.8], [-278.8, 20.5], [-290.1, 17.7], [-453.7, -28.7]],
      [[326.1, 29.3], [308.5, 25.8], [295.4, 23.7], [281.8, 22.3], [267.3, 21.5], [98.2, 19.6], [44.8, 19.4], [-220.4, 13.6], [-247.7, 12], [-273.7, 8.1], [-298.8, 2], [-456.8, -41.9]]],
    // where it meets the bridge and the parkway: the ground between the ramps, planted; the two loops' paved yards ([s, c,
    // radius], each with its beds); driveways that led nowhere; and the lamps on the raised ramps [s, c, deck, turned to it]
    land: { p: [[-790, 25], [-710, 32], [-650, 40], [-612, 30], [-598, -25], [-582, -42], [-505, -25], [-435, -6], [-560, -58], [-560, -108], [-430, -84], [-572, -121], [-552, -209], [-605, -228], [-580, -295], [-552, -365], [-548, -415], [-650, -415], [-680, -352], [-692, -300], [-695, -235], [-715, -190], [-752, -115], [-790, -20]],
      yards: [{ at: [-665, -43, 30], beds: [[-676, -36, 4], [-655, -52, 5]] }, { at: [-618, -169, 24], beds: [[-618, -169, 6]] }],
      // (the wooded slope from Riverside Drive down to the river)
      wood: [[-790, 25], [-900, -150], [-898, -200], [-880, -272], [-810, -400], [-655, -395], [-680, -352], [-693, -300], [-695, -235], [-715, -190], [-752, -115]],
      drop: [[-700, -650, -75, -10]],
      lamps: [[-584.4, -47.4, 59.5, -107], [-612.8, -32.8, 58.1, 24], [-627.4, -366.2, 40.8, 0], [-630.3, -335.2, 43.7, -162], [-699.2, -23.3, 53.0, 140], [-677.9, 1.4, 55.2, -77], [-647.9, -8.6, 57.2, 66], [-615.8, -58.0, 58.4, 164], [-704.3, -418.8, 29.5, 9], [-701.3, -385.7, 30.6, -168], [-715.1, -355.7, 31.7, 8], [-712.2, -322.8, 32.6, -169], [-727.0, -293.1, 33.4, 11], [-724.1, -260.2, 34.2, -172], [-738.4, -230.1, 34.8, 11], [-745.6, -199.1, 35.2, 11], [-717.2, -22.4, 52.3, -16], [-699.5, 6.1, 54.2, -49], [-658.3, -143.4, 53.6, -41], [-639.9, -141.0, 54.5, 111], [-601.3, -131.7, 55.9, 108], [-690.1, 28.5, 54.0, -60], [-621.7, -122.2, 55.3, -68], [-588.8, -119.2, 58.7, 108], [-598.7, -407.3, 41.1, 31], [-613.6, -378.0, 41.8, 18], [-616.4, -345.8, 44.5, -164], [-718.9, 10.2, 53.3, -14], [-593.5, -97.1, 58.4, 105], [-851.9, 167.9, 23.1, -9], [-843.4, 134.5, 24.8, 173], [-860.0, 104.4, 26.1, -7], [-853.8, 70.7, 27.4, 166], [-872.3, 42.2, 28.3, -13], [-597.2, -75.3, 56.6, 106], [-614.7, -81.0, 59.4, -74], [-874.3, -14.5, 27.0, 167], [-893.7, -42.9, 25.1, -13], [-889.0, -76.4, 22.9, 171], [-905.6, -106.0, 20.6, -9], [-896.1, -138.7, 18.2, -180], [-665.1, -339.8, 44.9, -162], [-656.7, -371.3, 42.1, 37], [-629.3, -400.3, 40.8, 30], [-611.2, -427.3, 41.0, 37], [-637.6, -309.1, 45.9, 18], [-661.2, -241.1, 45.7, 18], [-662.5, -208.2, 49.0, -166], [-674.2, -176.8, 52.0, -10], [-652.2, -299.2, 43.0, 18], [-675.7, -231.2, 44.9, 20], [-678.0, -198.2, 47.4, -162], [-655.3, -319.1, 42.3, 20], [-644.2, -349.1, 42.2, 20], [-694.1, -182.0, 44.7, -162], [-692.1, -215.2, 45.3, 20], [-636.7, -74.6, 57.1, -73], [-674.6, -85.9, 57.3, -75], [-705.5, -94.4, 55.8, -75], [-736.4, -103.0, 53.7, -74], [-766.9, -115.2, 52.1, -65], [-795.1, -128.9, 52.0, -69], [-904.7, -171.9, 44.1, 102], [-935.3, -179.7, 38.4, 106], [-734.2, -147.0, 53.1, 106], [-703.5, -138.6, 55.1, 105], [-672.5, -130.3, 57.0, 105], [-867.6, 10.3, 28.2, 167], [-605.3, -152.9, 64.4, 24], [-830.0, -166.3, 58.2, 90], [-797.2, -163.5, 60.4, 104], [-768.4, -147.3, 61.3, -74], [-573.4, -104.8, 67.2, -85], [-540.3, -107.4, 66.6, 108], [-511.9, -90.7, 64.4, -76], [-816.8, -127.1, 59.8, -73], [-846.2, -141.7, 57.6, -62], [-466.2, -22.7, 59.4, 114], [-499.6, -23.9, 61.7, -75], [-528.2, -40.7, 64.1, 106], [-561.7, -41.6, 66.0, -68], [-650.1, 14.7, 61.1, -121], [-624.7, -8.0, 64.0, -156], [-628.3, -40.3, 65.5, -5], [-654.0, -74.8, 65.6, -56], [-635.8, -239.6, 51.2, -48], [-659.3, -262.1, 49.9, -39], [-595.0, -184.0, 61.6, 163], [-618.8, -206.9, 56.7, -42], [-678.0, -273.3, 48.8, -18], [-673.6, -306.1, 47.5, -180], [-662.8, -285.3, 47.8, 157], [-644.4, -90.0, 64.3, 108], [-655.9, -114.1, 64.8, -75], [-616.4, -105.9, 66.5, -84], [-721.6, -133.9, 62.8, -74], [-483.0, -82.1, 62.0, -72], [-881.9, -164.2, 53.9, 106], [-923.5, -163.9, 46.9, -75], [-954.7, -172.4, 41.9, -72], [-686.7, -101.0, 63.5, -77], [-717.6, -109.2, 63.2, -75], [-748.3, -118.4, 62.1, -75], [-853.7, -157.5, 57.1, 102], [-752.3, -141.9, 61.9, 105], [-951.9, -198.5, 41.4, 104], [-921.1, -189.4, 46.1, 105], [-890.1, -181.4, 51.8, 105], [-583.1, -447.0, 42.0, 41], [-606.0, -449.4, 39.4, 30], [-589.6, -476.5, 39.8, 27], [-568.2, -501.7, 39.5, -156],
        // (and at its other end, by the river)
        [286.6, 248.7, 46.8, 90], [259.9, 180.5, 47.6, 37], [286.1, 159.9, 47.6, -145], [297.6, 129.0, 45.9, 35], [300.6, 106.4, 43.7, 38], [341.9, 225.5, 39.4, 72], [309.4, 159.8, 46.4, 180], [308.8, 193.2, 45.5, -39], [317.6, -48.8, 44.6, 45], [331.0, -73.6, 44.0, 6], [327.6, -104.1, 44.8, 148], [302.7, -126.8, 46.8, -27], [301.1, -159.7, 48.4, 171], [290.0, -190.5, 49.3, -5], [316.4, 98.8, 43.2, -180], [315.3, 70.3, 43.5, -9], [332.7, -37.7, 45.6, -97], [330.4, 85.6, 42.9, -180], [387.4, 2.5, 41.1, -140], [369.3, -2.5, 43.0, 45], [358.0, -19.0, 41.8, 59], [310.5, -26.8, 44.1, -140], [351.6, 17.7, 37.7, 98], [380.3, 34.9, 37.9, -72], [367.1, 51.9, 37.8, -90], [335.2, 49.9, 37.5, -90], [295.6, -6.3, 43.1, 90], [327.9, 0.3, 43.5, -97], [335.3, 26.0, 44.1, 63], [305.6, 37.4, 43.7, -90], [395.8, -65.1, 36.3, 5], [396.1, -96.4, 33.4, -4], [395.6, -128.7, 30.8, 0], [395.6, -160.7, 30.4, 0], [407.8, -191.3, 30.7, -170], [408.8, -224.3, 28.1, 23], [426.4, -226.0, 25.5, -159], [412.7, -173.5, 29.3, -171], [411.4, -142.3, 28.4, 180], [412.4, -110.4, 31.2, 180], [413.2, -78.8, 34.1, 176], [409.4, -45.8, 37.0, -166], [266.5, 9.7, 44.7, 90], [305.7, 7.6, 44.7, 80], [350.1, -3.9, 43.3, 63], [294.6, 23.4, 44.8, -90], [386.8, -44.0, 38.5, 37], [626.5, 71.7, 23.6, 90], [633.9, 112.1, 23.0, -61], [633.9, 92.9, 23.1, 99], [405.2, 39.0, 38.1, -86], [595.6, 86.4, 25.0, 103], [562.0, 90.3, 26.7, -78], [533.1, 72.4, 28.5, 102], [499.4, 77.1, 30.2, -78], [470.5, 59.0, 31.7, 102], [437.0, 63.0, 33.6, -78], [405.7, 56.3, 37.9, -78], [441.3, 44.2, 34.6, -78], [475.2, 40.0, 32.5, 105], [503.4, 58.3, 30.3, -75], [537.5, 54.1, 28.5, 104], [565.8, 72.7, 26.7, -76], [599.9, 68.5, 25.0, 105], [409.9, 21.4, 37.8, 113], [368.0, -38.5, 45.5, 126], [391.9, -15.7, 46.0, 143], [384.5, 52.4, 43.5, 32], [363.9, 75.2, 42.1, 47], [346.6, 103.7, 42.1, -133]] },
    main: [-452, -452, 400, 440], links: [-1e9, 200], past: [-14, 62], half: 5.6,
    ways: [
      // west, up to the bridge: the two inner carriageways to its upper deck, the outer two to the lower
      { p: [[-450, -52, 50], [-499, -65, 52.6], [-543, -76, 55.1], [-602, -92, 58.8], [-617, -96, 59.7], [-647, -104, 61.5], [-662, -109, 62.2], [-709, -122, 61.4]], fade: [-662, -705] },
      { p: [[-450, -39.5, 50], [-501, -53, 52.6], [-548, -67, 55.4], [-619, -87, 59.8], [-664, -99, 62.2], [-693, -107, 62], [-710, -112, 61.8]], fade: [-664, -705] },
      { p: [[-450, -27, 50], [-478, -34, 51.2], [-502, -41, 52.4], [-559, -57, 55.4], [-615, -73, 57], [-658, -85, 57.2], [-673, -90, 57], [-716, -102, 53.8]], fade: [-650, -700] },
      { p: [[-440, -63, 50], [-485, -73, 51.7], [-507, -79, 52.7], [-538, -86, 54.4], [-593, -101, 56.8], [-636, -112, 57.4], [-681, -124, 54.6]], fade: [-630, -678] },
      { link: true, p: [[-502, -41, 52.4], [-527, -44, 54], [-549, -47, 55.8], [-574, -52, 57.8], [-582, -51, 58.4], [-592, -49, 59]], fade: [-574, -592], low: true },
      { link: true, p: [[-445, -64, 50.2], [-460, -69, 50.8], [-474, -73, 51.3], [-488, -77, 51.9], [-503, -82, 52.9], [-532, -91, 55], [-560, -101, 57], [-588, -113, 57.6]], fade: [-562, -588], low: true },
      // east: the slip roads climb out of the cut, over the lanes, to the ramps round the bridge's end
      { link: true, p: [[184, -4, 38.4], [218, -3, 37.9], [236, -3, 38.9], [251, -2, 40.1], [274, -2.5, 41.9], [290, -3, 42.9], [304, -2, 43.4], [327, -4, 43.6], [348, -8, 43.3], [357, -13, 42.9]], fade: [340, 357] },
      { link: true, p: [[274, -2.5, 41.9], [283, -6, 42.5], [291, -11, 43], [298, -18, 43.5], [312, -34, 44.3], [325, -50, 44.8], [333, -61, 45.1], [336, -79, 45.2]], fade: [325, 336] },
      { link: true, p: [[312, -34, 44.3], [320, -39, 44.8], [329, -42, 45.4], [341, -43, 46.1], [353, -41, 46.7], [365, -36, 47]], fade: [345, 365] },
      { link: true, p: [[194, 30, 38.1], [226, 30, 38], [236, 30, 38.7], [251, 30, 39.9], [275, 30.5, 41.8], [287, 31, 42.7], [308, 32, 43.8], [319, 32.5, 44.1], [327, 31, 44.2], [335, 29, 44.1], [346, 26, 43.9], [358, 21, 43.5], [369, 14, 43.1], [378, 7, 42.8]] },
      { link: true, p: [[287, 31, 42.7], [297, 38, 43.1], [306, 43.5, 43.4], [312, 49.5, 43.9], [318, 56, 44.3], [320, 66, 43.7], [321, 74, 43.2], [320, 84, 42.7], [317, 92, 42.9], [308, 104, 43.5], [301, 114, 43.9], [293, 125, 44], [285, 136, 43.9], [280.5, 142, 44.1]] },
      { link: true, p: [[318, 56, 44.3], [323, 64, 43.8], [326, 74, 43.2], [326, 86, 42.8], [324, 96, 43.1], [320, 104, 43.5], [315, 112, 43.9]] },
      { link: true, p: [[226, 15, 44.45], [253, 15, 44.6], [265, 13.5, 44.7], [285, 13, 44.8], [303, 11, 44.7], [317, 9.5, 44.6], [328, 7, 44.4], [339, 4, 44], [350, 0.5, 43.5], [359, -3, 43]], fade: [342, 359] },
      { link: true, p: [[253, 15, 44.6], [264, 18, 44.7], [286, 18, 44.8], [306, 18, 44.7], [318, 18.5, 44.6], [330, 17.5, 44.4], [338, 16, 44.1], [349, 12, 43.7], [359, 8, 43.4], [370, 2, 43]] },
      // the exit to 178th Street: down to the ground in time to pass under the bridge's lower lanes, not through their side
      { link: true, near: 4.5, p: [[-683, -115, 56.8], [-669, -111, 56], [-655, -107, 54.9], [-645, -105.5, 54], [-637, -105, 53.3], [-629, -106, 52.9], [-623, -107, 52.8], [-614, -110, 52.9], [-605, -114, 52.7]] },
      // south, where a map tile ends on the viaduct down to the parkway: each side of that line had its ramps up to 0.8 m off
      { link: true, near: 2.5, ease: [18, 18], p: [[-571, -455, 41.7], [-580, -444, 41.3], [-589, -433, 40.5], [-597, -419, 39.4], [-604, -406, 38.9], [-612, -393, 39.1], [-617, -381, 39.7], [-622, -370, 40.6], [-627, -356, 41.8], [-633, -341, 43.3]] },
      { link: true, near: 2.5, ease: [6, 18], p: [[-586, -420, 41.7], [-593, -407, 41.3], [-600, -394, 41.1], [-607, -381, 41.5], [-611, -372, 42.2], [-615, -362, 43.1], [-620, -349, 44.3]] },
      { link: true, near: 2.5, ease: [18, 0], p: [[-635, -362, 41.9], [-628, -377, 41.5], [-621, -393, 41.1], [-615, -405, 41], [-608, -418, 41], [-602, -430, 41]] },
      { link: true, near: 2.5, ease: [18, 0], p: [[-647, -364, 39.3], [-640, -376, 39.4], [-632, -388, 39.8], [-625, -399, 40.5], [-618, -410, 40.9], [-611, -420, 41], [-602, -430, 41]] },
    ],
    bars: [
      { p: [[-450, -58], [-290, -17], [-247, -7.5], [-206, -5], [-122, -4], [-92, -3], [16, -1]] },
      { p: [[-452, -46], [-295, -5], [-247, 5], [-215, 7], [-122, 8.5], [-92, 9], [11, 11.5], [45, 12.5], [98, 13.5], [250, 15.6], [290, 17.6]], masts: 36 },
      { p: [[-452, -33], [-300, 7.5], [-250, 17.5], [-222, 19.5], [-124, 21.5], [-92, 22], [8, 25]] },
      { p: [[-612, -80], [-574, -69], [-500, -48], [-452, -33.5]], bare: true, up: true, masts: 40 },
      { p: [[-612, -91], [-574, -81], [-500, -60], [-452, -46.5]], bare: true, up: true },
      { p: [[-600, -98.5], [-574, -91.5], [-500, -72], [-452, -58.5]], bare: true, up: true, masts: 40 },
      { p: [[199, 26.2], [285, 27.2]], bare: true },
      { p: [[199, 34.3], [262, 34.9]], bare: true },
    ],
    towers: [
      { s: [45, 74.5], c: [-19.2, 41], h: 97.8, at: [59.5, 10] },
      { s: [-31.5, 12], c: [-19.6, 40], h: 97.2, at: [-9.5, 10] },
      { s: [-92.6, -61.5], c: [-20, 39.5], h: 96.3, at: [-77, 9.5] },
      { s: [-153, -122.6], c: [-21, 38.5], h: 95.8, at: [-138, 8.5] },
    ],
    signs: [{ s: 176, c: [14.4, 45], way: -1, text: [['95', 'G W Bridge', 'UPPER LEVEL'], ['95', 'G W Bridge', 'LOWER LEVEL']] }, { s: 26, c: [12, 38.6], way: -1, text: [['95', 'New Jersey', 'UPPER LEVEL'], ['178 St', 'LAST EXIT', 'IN N.Y.']] }],
  },
  // The Hollywood Freeway (US-101) through downtown Los Angeles: down in its cut from Grand Avenue to Alameda Street, eight
  // bridges level over it, planted banks as far as Broadway and concrete walls from there on; at both ends the floor comes
  // up to the ground (west where the lanes part for the four-level interchange, east by the railway of Union Station)
  {
    id: 'hollywood', lat: 34.057083, lon: -118.24249, turn: 36, far: 4200, look: 'concrete', half: 7,
    floor: [[-500, 105.4], [-485, 105.1], [-440, 103], [-356, 99.9], [-250, 97], [-119, 93.4], [-60, 91.4], [12.9, 89.6], [136.9, 86], [261.9, 79.8], [299.9, 79.4], [365.9, 79.2], [544.9, 79], [559.9, 79.4], [639.9, 84.6], [659.9, 85.5]],
    lo: [[-500, -17.1], [-482, -29.1], [-440, -13.2], [-356, -15.3], [-250, -19.5], [-120, -43.8], [-20.1, -48], [7.9, -44], [11.9, -26.6], [125.9, -28.4], [133.9, -30.3], [159.9, -30.7], [200.9, -37.6], [231.9, -44.4], [256.9, -56.2], [288.9, -70.6], [305.9, -74.1], [344.9, -80.7], [357.9, -81.7], [360.9, -51.7], [455.9, -49.4], [494.9, -42.9], [537.9, -37], [574.9, -29.1], [639.9, -3.1], [659.9, 4.8]],
    hi: [[-500, 71], [-482, 93], [-404, 88.9], [-392, 58.8], [-356, 56.7], [-250, 35.5], [-20.1, 33.1], [24.9, 45], [47.9, 70], [55.9, 92], [117.9, 91.9], [123.9, 11.8], [305.9, 11.5], [344.9, 24.4], [385.9, 35.4], [414.9, 45.3], [424.9, 70.3], [433.9, 78.3], [441.1, 78.3], [442.3, 119.4], [455.9, 119.3], [461.9, 12.6], [479.9, 7.8], [494.9, 6.1], [574.9, 16], [639.9, 39.9], [659.9, 46.9]],
    bank: { lo: [[-440, 0], [-420, 8], [-250, 9], [3.9, 9], [7.9, 0]], hi: [[-400, 0], [-385, 9], [-40.1, 10], [47.9, 10], [59.9, 9], [109.9, 9], [117.9, 0], [399.9, 0], [424.9, 8], [449.9, 8], [457.9, 0]] },
    main: [-500, -410, 629.9, 659.9],
    ways: [
      // the slip road up to Grand Avenue
      { link: true, p: [[-364.1, 40.7, 100.2], [-385.1, 47.8, 101.4], [-404.1, 56.8, 102.7], [-417.2, 66.9, 103.8], [-423.2, 78.9, 104.7], [-420.2, 92.9, 105], [-415.2, 101.9, 104.9]], ease: [0, 14] },
      // from Temple Street down
      { link: true, p: [[-481, -24.1, 106.1], [-476, -16.1, 105.9], [-469, -9.1, 105.3], [-449, -0.1, 104], [-426, 2.8, 102.8], [-386, 6.7, 101]], ease: [10, 0] },
      // up to Broadway
      { link: true, p: [[-119, -27.8, 93.4], [-82, -29.9, 92.4], [-62, -30.9, 92.9], [-41, -31.9, 94], [-17, -33, 95.4], [0, -33, 96.4], [11, -33, 96.8]], ease: [0, 8] },
      // from Hill Street, round and under Broadway
      { link: true, p: [[38.7, 117.1, 97.1], [47.7, 113.1, 96.8], [63.8, 105, 96.1], [71.8, 96, 95.9], [76.8, 82, 95.1], [75.8, 61, 93.8], [69.9, 51, 93.1], [51.9, 38, 92], [28.9, 31, 91], [12.9, 27, 90.4], [-14.1, 21.1, 90.4], [-27.1, 19.1, 90.7], [-67.1, 18.2, 91.6]], ease: [10, 0] },
      // up to Spring Street, under Arcadia Street
      { link: true, p: [[121.9, -0.2, 86.5], [103.9, 9.9, 87.5], [92.9, 20.9, 88.7], [86.9, 36.9, 90.4], [86.9, 43.9, 91.1], [93.8, 71.9, 93.8], [97.8, 88, 95.1], [99.8, 99, 95.1], [106.7, 109, 94.7], [111.7, 111, 94.4]], ease: [0, 10] },
      // up to Los Angeles Street, under Main Street
      { link: true, p: [[169, -19.3, 84.4], [203, -29.4, 82.4], [234, -36.4, 80.9], [260, -48.5, 80.4], [275, -55.5, 80.8], [291, -62.6, 81.6], [306.1, -64.6, 82.5], [333.1, -70.7, 84.2], [353.1, -75.7, 85.3], [359.1, -77.7, 85.6]], ease: [0, 8] },
      // from Los Angeles Street, under Alameda Street
      { link: true, p: [[363, -45.7, 85.5], [379, -42.7, 85.5], [411, -41.8, 83.2], [450, -42.8, 80.8], [495, -34.9, 79.2], [538, -29, 79], [574, -22, 80.3]], ease: [8, 0] },
      // from Alameda Street, round and under Arcadia Street
      { link: true, p: [[461.7, 126.3, 85.8], [450.7, 120.3, 85.8], [443.7, 114.3, 85.8], [441.7, 106.3, 85.8], [441.7, 99.3, 85.8], [445.8, 89.3, 85.3], [448.8, 79.3, 84.5], [447.8, 68.3, 83.6], [441.8, 52.3, 82.5], [427.9, 40.3, 81.7], [407.9, 33.3, 80.7], [381.9, 26.4, 79.8], [358.9, 20.4, 79.2], [330.9, 11.4, 79.3]], ease: [10, 0] },
      { link: true, p: [[436.8, 73.3, 85.6], [437.8, 67.3, 85.3], [436.8, 62.3, 85], [430.8, 50.3, 83.8], [420.9, 41.3, 82.2], [407.9, 33.3, 80.7]], ease: [6, 0] },
    ],
    // (the sunken gardens inside its loops: [s, s, c, c])
    green: [[26.9, 115.9, 25, 90], [395.9, 456.9, 28, 108]],
    decks: [
      { p: [[-360.1, -21.3], [-354.1, 58.7]], w: 11, road: 5.5 }, // Grand Avenue
      { p: [[-79.1, -57.9], [-41.6, 41.2]], w: 10.5, road: 4.8 }, // Hill Street
      { p: [[12.4, -34], [13.9, 40.1]], w: 11.5, road: 4.8 }, // Broadway
      { p: [[136.3, -34.3], [137, 13.8]], w: 13, road: 5.5 }, // Spring Street
      { p: [[260, -66.5], [262.4, 13.6]], w: 9, road: 5.5 }, // Main Street
      { p: [[365.2, -56.7], [366.5, 43.4]], w: 10, road: 4.8 }, // Los Angeles Street
      { p: [[550.4, -45], [515, 18.1]], w: 14, road: 5.5 }, // Alameda Street
      { p: [[7.9, 18], [131.9, 17.8]], w: 6.4, road: 4.8 }, // Arcadia Street
      { p: [[295.9, 17.5], [391.9, 16.3]], w: 6.4, road: 4.8 },
      { p: [[391.9, 16.3], [465.9, 19.7]], w: 6.4, road: 4.8 },
      { p: [[160, -35.9], [196, -36.8]], w: 6.6, road: 5.5 }, // Aliso Street
      { p: [[196, -36.8], [276, -40.5]], w: 6.6, road: 5.5 },
      { p: [[276, -40.5], [368, -41.7]], w: 6.6, road: 5.5 },
      { q: [[286, -54.1], [286, -46.9], [358, -47.7], [358.1, -71.2]] }, // (the ground between Aliso Street and the slip road)
    ],
    mains: [[[-562.7, 55.2], [-528.8, 45.7], [-494.8, 37.2], [-459.5, 29.4], [-425.5, 23], [-356.5, 12.1], [-319.1, 7], [-253.6, -1.1], [-179.2, -8], [169.4, -18.7], [247.1, -19.9], [276.7, -19.7], [329.8, -21.4], [444.9, -23.4], [496, -23], [540.4, -19.1], [575.3, -13.7], [593.8, -9.5], [617.1, -2.2], [640.6, 7], [660.7, 16.5]],
      [[660.7, 16.5], [682.1, 28.4], [706.6, 45.2], [780, 98.2], [839.3, 136.1], [1004, 236.3], [870.4, 183.3], [785.7, 137.9], [764.9, 123.4], [739.7, 101.8], [699.3, 66.3], [677.8, 50.3], [653.3, 35.1], [621.7, 19.6], [597.7, 11.3], [568.6, 4.2], [517.6, -3.3], [471.9, -5.2], [412.5, -4.9], [336.5, -3.2], [122.3, 0.3], [39, 0.3], [-97.3, 1], [-211.3, 10.2], [-234.5, 11.7], [-252.9, 13.5], [-315.6, 21.3], [-354, 26.5], [-390.5, 32], [-424, 38.2], [-455.4, 45.3], [-488.4, 53.6], [-513.7, 61.1], [-566.6, 78.4]]],
    bars: [
      { p: [[-484.1, 49], [-454.1, 36.4], [-423.1, 30.3], [-356.1, 18.7], [-300.1, 11.6], [-253, 5.5], [-211, 2.4], [-97, -8.8], [39, -10.1], [122, -10.2], [169, -9.8], [246, -11.1], [276, -11.5], [336, -12.6], [445, -14.8], [495, -14.6], [540.9, -10.5], [574.9, -4.5], [616.9, 8.4], [651.9, 23.4]], masts: 38 },
    ],
    // (what is solid ground between the lanes, under a street that runs along them)
    walls: [[[353, -33.7], [276, -33.5], [236, -30.8]], [[286, -54.1], [353.1, -70.2]], [[397.9, 10.8], [461.9, 12.2]]],
    signs: [{ s: -150, c: [-5.7, 17.3], way: -1, text: [['110', 'Pasadena', 'San Pedro'], ['101', 'Hollywood', 'Ventura']] },
      { s: -215, c: [-16.6, 1.4], way: 1, text: [['Broadway', 'EXIT ONLY', '1/4 MILE'], ['101', 'Santa Ana', 'KEEP LEFT']] },
      { s: 110, c: [-27.7, -10.7], way: 1, text: [['EXIT 2C', 'Los Angeles St', 'RIGHT LANE'], ['101', 'Santa Ana', 'San Bernardino']] },
      { s: 425, c: [-14.3, 2.3], way: -1, text: [['101', 'Hollywood', 'Civic Center'], ['EXIT 2C', 'Spring St', '1/4 MILE']] }],
  },
];

const D2R = Math.PI / 180, K = 111195;
export const table = (T, s, v = 1) => { if (s <= T[0][0]) return T[0][v]; for (let i = 1; i < T.length; i++) if (s <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[v] + ((b[v] - a[v]) * (s - a[0])) / (b[0] - a[0]); } return T[T.length - 1][v]; };
for (const C of CUTS) {
  C.cos = Math.cos(C.turn * D2R); C.sin = Math.sin(C.turn * D2R); C.kx = K * Math.cos(C.lat * D2R);
  C.s0 = C.lo[0][0]; C.s1 = C.lo[C.lo.length - 1][0]; C.cover ||= []; C.cross ||= [];
  for (const D of C.decks || []) if (D.p) D.l = Math.hypot(D.p[1][0] - D.p[0][0], D.p[1][1] - D.p[0][1]); else D.turn = Math.sign((D.q[1][0] - D.q[0][0]) * (D.q[2][1] - D.q[1][1]) - (D.q[1][1] - D.q[0][1]) * (D.q[2][0] - D.q[1][0]));
  for (const W of C.ways) { W.at = [0]; for (let i = 1; i < W.p.length; i++) W.at.push(W.at[i - 1] + Math.hypot(W.p[i][0] - W.p[i - 1][0], W.p[i][1] - W.p[i - 1][1])); }
}
// (lat, lon) → [s, c] in a cut's frame, and back
export const toCut = (C, lat, lon) => { const e = (lon - C.lon) * C.kx, n = (lat - C.lat) * K; return [e * C.cos - n * C.sin, e * C.sin + n * C.cos]; };
export const fromCut = (C, s, c) => { const e = s * C.cos + c * C.sin, n = -s * C.sin + c * C.cos; return [C.lat + n / K, C.lon + e / C.kx]; };
// the cut a map tile (z 14) reaches, and its frame from the tile's own metres, or null
export function cutOfTile(x, y, S) {
  const N = 2 ** 14, la = (v) => Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / N))) / D2R, lo = (v) => (v / N) * 360 - 180;
  for (const C of CUTS) {
    const [s, c] = toCut(C, la(y + 0.5), lo(x + 0.5)), R = S * 0.75;
    if (s < C.s0 - 200 - R || s > C.s1 + 120 + R || Math.abs(c) > R + 160) continue;
    const o = toCut(C, la(y), lo(x)), a = toCut(C, la(y), lo(x + 1)), b = toCut(C, la(y + 1), lo(x));
    const sx = (a[0] - o[0]) / S, sz = (b[0] - o[0]) / S, cx = (a[1] - o[1]) / S, cz = (b[1] - o[1]) / S;
    return { C, at: (X, Z) => [o[0] + X * sx + Z * sz, o[1] + X * cx + Z * cz], back: (s, c) => [(s - o[0]) * sx + (c - o[1]) * cx, (s - o[0]) * sz + (c - o[1]) * cz] };
  }
  return null;
}
// the line a side's wall is drawn on [s, c] every metre: the cut's own edge with its corners rounded, never outside it
// (only where it steps in or out for a loop does it turn square)
export function wallLine(C, side) {
  const key = side < 0 ? 'wLo' : 'wHi';
  if (C[key]) return C[key];
  const T = side < 0 ? C.lo : C.hi, out = [], R = 9, F = 14;
  let i = 0;
  const steep = (k) => Math.abs((T[k + 1][1] - T[k][1]) / (T[k + 1][0] - T[k][0])) > 2.5;
  while (i < T.length - 1) {
    if (steep(i)) { out.push([...T[i]], [...T[i + 1]]); i++; continue; }
    let j = i + 1;
    while (j < T.length - 1 && !steep(j)) j++;
    const a = T[i][0], b = T[j][0], n = Math.max(2, Math.round(b - a)), S = Array.from({ length: n + 1 }, (_, k) => a + ((b - a) * k) / n);
    const M = S.map((s) => { const r = Math.min(R, s - a, b - s); let t = 0, w = 0; for (let q = -8; q <= 8; q++) { const g = 9 - Math.abs(q); t += table(T, s + (r * q) / 8) * g; w += g; } return t / w; });
    const over = S.map((s, k) => Math.max(0, (table(T, s) - M[k]) * -side));
    S.forEach((s, k) => { let m = 0; for (let q = Math.max(0, k - F); q <= Math.min(n, k + F); q++) if (over[q]) m = Math.max(m, over[q] * Math.cos((Math.PI / 2) * ((q - k) / (F + 1))) ** 2); out.push([s, M[k] - side * m]); });
    i = j;
  }
  return (C[key] = out);
}
export const inCut = (C, s, c, out = 0) => s > C.s0 && s < C.s1 && c > table(C.lo, s) - out && c < table(C.hi, s) + out;
// is (s, c) on one of its decks (out: that much past its sides, on: past its ends)? The deck, or null
export function deckAt(C, s, c, out = 0, on = out) {
  for (const D of C.decks || []) {
    if (D.p) {
      const [a, b] = D.p, l = D.l, u = ((s - a[0]) * (b[0] - a[0]) + (c - a[1]) * (b[1] - a[1])) / l, v = ((s - a[0]) * (b[1] - a[1]) - (c - a[1]) * (b[0] - a[0])) / l;
      if (Math.abs(v) <= D.w + out && u >= -on && u <= l + on) return D;
    } else if (D.q.every((a, i) => { const b = D.q[(i + 1) % 4]; return ((b[0] - a[0]) * (c - a[1]) - (b[1] - a[1]) * (s - a[0])) * D.turn >= -out * Math.hypot(b[0] - a[0], b[1] - a[1]); })) return D;
  }
  return null;
}
export const covered = (C, s, c) => C.cover.some(([a, b]) => s >= a && s <= b) || !!C.decks && !!deckAt(C, s, c);
export const inBore = (C, s) => !!C.bore && s >= C.bore[0] && s <= C.bore[1];
// on a street that crosses it, over the cut or just past its walls?
export const onCross = (C, s, c) => C.cross.some(([a, b]) => s >= a && s <= b) || !!C.decks && !!deckAt(C, s, c, 2.5, 34)?.p;
// how far the floor's height gives way to the street's at (s, c): 0 on the floor, 1 at the top of a planted bank
export function banked(C, s, c) {
  if (!C.bank) return 0;
  const a = table(C.bank.lo, s), b = table(C.bank.hi, s), p = c - table(C.lo, s), q = table(C.hi, s) - c;
  return Math.max(a > 0.5 ? Math.min(1, 1 - p / a) : 0, b > 0.5 ? Math.min(1, 1 - q / b) : 0, 0);
}
// is a slip road without a way of its own on the floor there?
export const linked = (C, s) => !C.links || (s > C.links[0] && s < C.links[1]);
// the height the plan gives a highway's lane at (s, c): [y, how much of it counts 0..1, the way it is of, if any], or null where it has none
// (own: the height the map would have it at)
export function planned(C, s, c, link, own) {
  let best = null, bd = 4.5;
  for (const W of C.ways) {
    if (!!W.link !== !!link) continue;
    for (let i = 1; i < W.p.length; i++) {
      const a = W.p[i - 1], b = W.p[i], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((s - a[0]) * ex + (c - a[1]) * ez) / (ex * ex + ez * ez))), d = Math.hypot(a[0] + ex * u - s, a[1] + ez * u - c);
      if (d >= bd || W.low && own > a[2] + (b[2] - a[2]) * u + 7.5) continue;
      if (W.near && Math.abs(own - a[2] - (b[2] - a[2]) * u) > W.near) continue; // (a road over or under it)
      const at = W.at[i - 1] + (W.at[i] - W.at[i - 1]) * u, end = W.at[W.at.length - 1], [e0, e1] = W.ease || [0, 0];
      const k = Math.max(0, Math.min(1, W.fade ? (W.fade[1] - s) / (W.fade[1] - W.fade[0]) : 1, e0 ? at / e0 : 1, e1 ? (end - at) / e1 : 1));
      let y = a[2] + (b[2] - a[2]) * u;
      const f = link && !W.low && s > C.s0 && s < C.s1 ? table(C.floor, s) : -1e9;
      if (y < f && y > f - 1.2) y = f; // (beside the lanes it lies level with them, never under the floor)
      bd = d; best = [y, k * k * (3 - 2 * k), W];
    }
  }
  if (best) return best;
  const [m0, m1, m2, m3] = C.main;
  if (s < m0 || s > m3 || link && !linked(C, s)) return null;
  if (s < C.s1 ? !inCut(C, s, c, 3) : !C.past || c < C.past[0] || c > C.past[1]) return null;
  const k = s < m1 ? (s - m0) / (m1 - m0) : s < m2 ? 1 : (m3 - s) / (m3 - m2);
  // (its root: the map's worker eases the road down by it, and the layer again: roadCut.js. US 101 comes 5 m up to its cut)
  return [table(C.floor, s), 1 - Math.sqrt(1 - Math.min(1, k * k * (3 - 2 * k)))];
}
// the planted ground round a junction, as polygons of the map's (tile units, U a metre): the slopes with their yards left
// open, and the yards' beds. per: a plant every so many m²
export function landOf({ C, back }, U) {
  const L = C.land, F = []; if (!L) return null;
  const at = (s, c) => { const [x, z] = back(s, c); return { x: x * U, y: z * U }; }, ring = ([s, c, r], way) => Array.from({ length: 25 }, (_, i) => { const a = (way * i * Math.PI) / 12; return at(s + r * Math.cos(a), c + r * Math.sin(a)); });
  const P = [...L.p, L.p[0]].map((q) => at(...q)), turn = (r) => r.reduce((a, p, i) => { const q = r[(i || r.length) - 1]; return a + (p.x - q.x) * (p.y + q.y); }, 0) > 0, add = (rings, per) => F.push({ type: 3, properties: { class: 'grass', subclass: 'park', per }, loadGeometry: () => rings });
  const w = turn(P) === turn(ring([0, 0, 9], 1)) ? -1 : 1;
  add([P, ...L.yards.map((Y) => ring(Y.at, w))], 24);
  add([[...L.wood, L.wood[0]].map((q) => at(...q))], 38);
  for (const Y of L.yards) for (const b of Y.beds) add([ring(b, 1)], 14);
  return { length: F.length, feature: (i) => F[i] };
}
export const dropped = (C, s, c) => !!C.land && C.land.drop.some(([a, b, e, f]) => s > a && s < b && c > e && c < f);
// is (s, c) planted ground: on a bank, or in the gardens of a loop?
export const planted = (C, s, c) => { const k = banked(C, s, c); return (k > 0.02 && k < 1) || !!C.green && inCut(C, s, c) && C.green.some(([a, b, e, f]) => s > a && s < b && c > e && c < f); };
// the trees and shrubs that grow there, for the map's own planting: [type, x, z, turn, size, seed] in a tile's metres
export function plantsOf({ C, back }, S) {
  const out = [], rnd = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, G = 2.6;
  if (!C.bank && !C.green) return out;
  for (let i = Math.floor(C.s0 / G); i * G < C.s1; i++) for (let j = Math.floor(-120 / G); j * G < 120; j++) {
    const s = (i + rnd(i, j)) * G, c = (j + rnd(j, i + 9)) * G;
    if (!planted(C, s, c) || deckAt(C, s, c, 3)) continue;
    let near = 99;
    for (const W of C.ways) for (let k = 1; k < W.p.length; k++) { const a = W.p[k - 1], b = W.p[k], ex = b[0] - a[0], ez = b[1] - a[1], u = Math.max(0, Math.min(1, ((s - a[0]) * ex + (c - a[1]) * ez) / (ex * ex + ez * ez))); near = Math.min(near, Math.hypot(a[0] + ex * u - s, a[1] + ez * u - c)); }
    const k = banked(C, s, c), q = rnd(i + 5, j * 3);
    if (near < 6 || (k > 0 && k < 0.18)) continue;
    const [x, z] = back(s, c);
    if (x < 0 || z < 0 || x >= S || z >= S) continue;
    const tree = near > 8.5 && (k ? k > 0.35 && q < 0.022 : q < 0.085);
    if (tree) out.push(0, x, z, q * 70, 0.7 + 0.35 * rnd(i, j + 2), rnd(j, i + 3));
    else if (q < 0.55) out.push(4, x, z, q * 11, 0.7 + 0.8 * rnd(i, j + 4), rnd(j + 1, i));
  }
  return out;
}
