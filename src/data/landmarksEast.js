// Landmarks of Asia, Africa, the Middle East and Oceania (the fields are explained in landmarks.js).
// Models: blender/build_landmarks_east.py → public/models/landmarks_east.glb
// Points and headings: measured on the buildings' own footprints in OpenStreetMap.
const kit = 'landmarks_east.glb';
// a pyramid's solid steps: the climb up it, ledge by ledge
const steps = (base, h, n, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const w = base * (1 - i / n); return [x, y, w, w, (h * (i + 1)) / n]; });

export const LANDMARKS_EAST = [
  // Giza: the three great pyramids with their queens', the rows of tombs round them, and the Sphinx
  { id: 'khufu', name: 'Great Pyramid of Giza', lat: 29.979173, lon: 31.134215, clear: 130, bare: true, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(230, 138, 23), ...steps(47, 24, 6, 192.3, -34), ...steps(47, 21, 6, 192.3, -92.5), ...steps(47, 21, 6, 192.3, -144)] },
  { id: 'khafre', name: 'Pyramid of Khafre', lat: 29.975989, lon: 31.130735, clear: 120, bare: true, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit, solid: steps(215, 143, 23) },
  { id: 'menkaure', name: 'Pyramid of Menkaure', lat: 29.972509, lon: 31.128262, clear: 60, bare: true, also: [[4, -98, 70]], heading: 0, far: 20000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(105, 62, 12), ...steps(38, 27, 6, 50, -98.4), ...steps(33, 16, 4, 4.1, -98.4), ...steps(33, 16, 4, -43.7, -97.7)] },
  { id: 'giza_tombs', name: 'Giza tombs', lat: 29.976, lon: 31.133, clear: 0, also: [[-150, 330, 480], [290, -60, 300], [400, 260, 210], [-310, -460, 100], [324, -388, 40], [-442, -305, 30]], drape: true, bare: true, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.25, kit },
  { id: 'sphinx', name: 'Great Sphinx', lat: 29.975283, lon: 31.13758, clear: 45, bare: true, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.6, kit,
    solid: [[-8, 0, 56, 15, 11], [-24, 0, 16, 23, 6], [29.5, 5.4, 19, 4.8, 4], [29.5, -5.4, 19, 4.8, 4], [12.5, 0, 6.5, 9, 20]] },
  { id: 'taj', name: 'Taj Mahal', lat: 27.175013, lon: 78.04209, clear: 75, also: [[-138, -1, 32], [140, -1, 32]], heading: 0, far: 12000, flood: 0xfff0d8, lit: 0.6, kit,
    solid: [[0, 0, 95, 95, 6.9], [0, 0, 57, 38, 31], [0, 0, 38, 57, 31], [0, 0, 15, 0, 48], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 47.3, y * 47.5, 3, 0, 40]), [-138.1, -1.2, 22, 55.7, 13.5], [140.2, -1.2, 22, 55.7, 13.5]] },
  { id: 'opera', name: 'Sydney Opera House', lat: -33.85698, lon: 151.215235, clear: 110, heading: 0, far: 15000, flood: 0xfff4e4, lit: 0.6, kit,
    solid: [...Array.from({ length: 12 }, (_, i) => [-23.4, -74.5 + i * 0.93, 88, 23 - i * 1.85, (11 * (i + 1)) / 12, -6, -13.4]), [-12, -20, 88, 84, 11, -6, -13.4], [-26, 42, 52, 56, 11, -6, -3], [38, 30, 42, 46, 11, -6, -24]] },
  { id: 'harbour', name: 'Sydney Harbour Bridge', lat: -33.852282, lon: 151.210675, clear: 0, also: [[-130.8, -251.4, 40], [130.8, 251.4, 40]], heading: 27.5, far: 20000, flood: 0xffe2b8, lit: 0.7, kit,
    solid: [-283, 283].flatMap((y) => [-1, 1].flatMap((s) => [[s * 17.5, y, 1.4, 25.7, 82], [s * 23.8, y, 4.4, 25.7, 82], [s * 21.4, y, 9.2, 25.7, 82, 19]])) },
  // (its foot is an outline of straight walls; the origin is the middle of the V between its point and its sail)
  { id: 'burjalarab', name: 'Burj Al Arab', lat: 25.141416, lon: 55.185188, clear: 14, also: [[35.1, -26.8, 14]], heading: 128, far: 30000, flood: 0xeaf4ff, lit: 0.55, kit,
    solid: [[0, 34, 72, 24, 200], [0, 10, 52, 24, 200], [0, -14, 30, 24, 200], [0, -37, 12, 24, 200], [0, 55, 60, 18, 5]] },
  // (the hotel's three towers and the ship across them; its mall and podium stay the map's)
  { id: 'mbs', name: 'Marina Bay Sands', lat: 1.2835, lon: 103.8607, clear: 0, also: [[-1, 10, 14], [-57.5, -92, 14], [32, 116, 14], [8.3, 61, 14]], heading: 0, far: 30000, flood: 0xfff0dc, lit: 0.45, kit,
    solid: [[-57.5, -92.2, 30, 58, 193, -6, 34.6], [-1.1, 9.9, 30, 61, 193, -6, 24.8], [33, 106.5, 28, 58, 193, -6, 15.7]] },
  { id: 'skytree', name: 'Tokyo Skytree', lat: 35.710045, lon: 139.810715, clear: 14, heading: -6.7, far: 40000, flood: 0xbfe0ff, lit: 0.6, kit, solid: [[0, 0, 22, 0, 350]] },
  { id: 'taipei101', name: 'Taipei 101', lat: 25.033666, lon: 121.56481, clear: 30, heading: 1.2, far: 40000, flood: 0xd8fff0, lit: 0.45, kit, solid: [[0, 0, 54, 54, 112]] },
  { id: 'pearl', name: 'Oriental Pearl Tower', lat: 31.241893, lon: 121.495261, clear: 60, heading: -40, far: 30000, flood: 0xffc0dc, lit: 0.6, kit, solid: [[0, 0, 33, 0, 8], [0, 0, 13, 0, 120]] },
  { id: 'bluemosque', name: 'Blue Mosque', lat: 41.0052525, lon: 28.9768845, clear: 52, also: [[-19.5, 17.2, 62]], heading: 132.6, far: 12000, flood: 0xffe6c4, lit: 0.6, kit,
    solid: [[0, 1, 66, 58, 8], [0, 0, 53.5, 53.5, 21], [0, 0, 32, 32, 32], [-28, -56, 8, 54, 10], [28, -56, 8, 54, 10], [-19, -79, 28, 8, 10], [19, -79, 28, 8, 10]] },
];
