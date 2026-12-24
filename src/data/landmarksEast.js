// Landmarks of Asia, Africa, the Middle East and Oceania (the fields are explained in landmarks.js).
// Models: blender/build_landmarks_east.py → public/models/landmarks_east.glb
// Points and headings: measured on the buildings' own footprints in OpenStreetMap.
const kit = 'landmarks_east.glb';
// a pyramid's solid steps: the climb up it, ledge by ledge
const steps = (base, h, n, x = 0, y = 0) => Array.from({ length: n }, (_, i) => { const w = base * (1 - i / n); return [x, y, w, w, (h * (i + 1)) / n]; });

export const LANDMARKS_EAST = [
  // Giza: the three great pyramids with their queens', the rows of tombs round them, and the Sphinx
  { id: 'khufu', name: 'Great Pyramid of Giza', lat: 29.979173, lon: 31.134215, clear: 130, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(230, 138, 23), ...steps(47, 24, 6, 192.3, -34), ...steps(47, 21, 6, 192.3, -92.5), ...steps(47, 21, 6, 192.3, -144)] },
  { id: 'khafre', name: 'Pyramid of Khafre', lat: 29.975989, lon: 31.130735, clear: 120, heading: 0, far: 30000, flood: 0xffd9a0, lit: 0.55, kit, solid: steps(215, 143, 23) },
  { id: 'menkaure', name: 'Pyramid of Menkaure', lat: 29.972509, lon: 31.128262, clear: 60, also: [[4, -98, 70]], heading: 0, far: 20000, flood: 0xffd9a0, lit: 0.55, kit,
    solid: [...steps(105, 62, 12), ...steps(38, 27, 6, 50, -98.4), ...steps(33, 16, 4, 4.1, -98.4), ...steps(33, 16, 4, -43.7, -97.7)] },
  { id: 'giza_tombs', name: 'Giza tombs', lat: 29.976, lon: 31.133, clear: 0, also: [[-150, 330, 480], [290, -60, 300], [400, 260, 210]], drape: true, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.25, kit },
  { id: 'sphinx', name: 'Great Sphinx', lat: 29.975283, lon: 31.13758, clear: 45, heading: 0, far: 6000, flood: 0xffd9a0, lit: 0.6, kit,
    solid: [[-8, 0, 56, 15, 11], [-24, 0, 16, 23, 6], [29.5, 5.4, 19, 4.8, 4], [29.5, -5.4, 19, 4.8, 4], [12.5, 0, 6.5, 9, 20]] },
  { id: 'taj', name: 'Taj Mahal', lat: 27.175013, lon: 78.04209, clear: 75, also: [[-138, -1, 32], [140, -1, 32]], heading: 0, far: 12000, flood: 0xfff0d8, lit: 0.6, kit,
    solid: [[0, 0, 95, 95, 6.9], [0, 0, 57, 38, 31], [0, 0, 38, 57, 31], [0, 0, 15, 0, 48], ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [x * 47.3, y * 47.5, 3, 0, 40]), [-138.1, -1.2, 22, 55.7, 13.5], [140.2, -1.2, 22, 55.7, 13.5]] },
  { id: 'opera', name: 'Sydney Opera House', lat: -33.85698, lon: 151.215235, clear: 110, heading: 0, far: 15000, flood: 0xfff4e4, lit: 0.6, kit },
  { id: 'harbour', name: 'Sydney Harbour Bridge', lat: -33.852282, lon: 151.210675, clear: 0, also: [[-130.8, -251.4, 40], [130.8, 251.4, 40]], heading: 27.5, far: 20000, flood: 0xffe2b8, lit: 0.7, kit,
    solid: [[-20.4, -283, 10.4, 25.7, 82], [20.4, -283, 10.4, 25.7, 82], [-20.4, 283, 10.4, 25.7, 82], [20.4, 283, 10.4, 25.7, 82]] },
];
