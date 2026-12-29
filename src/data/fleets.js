// WHICH TRAINS RUN WHERE. Japan's come with their lines (public/rail/jp-lines.json); the rest of the world's here: for each
// city its metro, for each country its commuter trains and its high-speed trains, after the real ones: size, how many cars,
// colours, how the seats stand. Boxes are [south, west, north, east]; the first that holds a place and has what is asked for
// answers, so cities come before their countries.
//   cars, len, w, h: of one car (m) · shape: 'tube' (London's round bore), 'box' (default) · doors: a side
//   body, lower (the skirt band), band (the stripe), door (its leaves), front (the cab's face), top (over the windows)
//   lines: the colours a line's stripe can have · double: two decks · nose: how long the pointed end is (m)
//   seats: 'bench' along the sides, 'bay' facing in pairs, 'mixed' both, 'rows' all one way
//   seat, seat2, prio: fabric colours · cloth: its pattern ('plain', 'blocks', 'dots', 'shell' hard plastic, 'steel')
//   wall, floor, pole: inside · open: you can see through from car to car
const S = '#c3c7cb', W = '#eef0f1', K = '#15181c';
const LINES = ['#e4002b', '#0a7cc4', '#00965e', '#f39800', '#8e4fa8', '#c9a400', '#00a0b0', '#e05a9a'];
const metro = (o) => ({ kind: 'emu', cars: 6, len: 19, w: 2.8, h: 3.6, doors: 4, body: S, seats: 'bench', seat: '#2f6fb0', cloth: 'shell', wall: '#eceef0', floor: '#565c66', pole: S, open: true, v: 19, ...o });
const local = (o) => ({ kind: 'emu', cars: 8, len: 20, w: 2.9, h: 3.8, doors: 2, body: W, seats: 'bay', seat: '#2a4f8f', cloth: 'plain', wall: '#ecebe6', floor: '#5b616b', pole: '#e8c21a', open: false, v: 27, ...o });
const fast = (o) => ({ kind: 'hsr', cars: 8, len: 25, w: 2.95, h: 3.75, doors: 2, nose: 6, body: W, seats: 'rows', seat: '#39537f', cloth: 'plain', wall: '#efece6', floor: '#4a4f5c', pole: S, v: 48, ...o });

const TGV = fast({ name: 'TGV', cars: 10, len: 19, nose: 5, body: '#dfe2e6', lower: '#8d96a3', top: '#c4cad3', band: '#8a1538', front: '#3b414b', seat: '#6a2a4a', seat2: '#3c4a66' });
const ICE = fast({ name: 'ICE', nose: 5, band: '#e2001a', front: '#f4f5f6', seat: '#3a4659', seat2: '#4c5a70' });
const EUROSTAR = fast({ name: 'Eurostar', cars: 12, nose: 6, body: '#1d2f5f', lower: '#9aa3b4', band: '#f7c600', front: '#1d2f5f', seat: '#5b6270', seat2: '#1d2f5f' });
const CRH = fast({ name: 'Fuxing', cars: 8, w: 3.36, h: 4.0, nose: 8, body: '#e9ebee', lower: '#b8bdc5', band: '#c8102e', front: '#c8102e', seat: '#4a5f86', seat2: '#7a3440', v: 58 });

export const FLEETS = [
  // ---- cities
  { box: [40.45, -74.3, 41, -73.65], metro: metro({ name: 'New York City Subway', cars: 8, len: 18.4, w: 3.05, h: 3.65, body: '#bcc1c6', front: K, lines: ['#0039a6', '#ff6319', '#ee352e', '#00933c', '#fccc0a', '#996633', '#b933ad', '#6cbe45'], bandAt: 'front', seat: '#6f97bd', seat2: '#86a9c9', prio: '#c9a23a', wall: '#e6e5df', floor: '#43474d', cloth: 'shell', open: false }),
    rail: local({ name: 'Long Island Rail Road', cars: 8, len: 25.9, w: 3.2, h: 3.95, body: '#c0c5ca', band: '#0039a6', front: '#f2c200', seats: 'bay', seat: '#2f5d9e', seat2: '#24497d' }) },
  { box: [51.25, -0.6, 51.72, 0.35], metro: metro({ name: 'London Underground', cars: 7, len: 17.8, w: 2.63, h: 3.3, shape: 'tube', body: W, lower: '#0019a8', door: '#dc241f', front: '#dc241f', lines: ['#dc241f', '#0098d4', '#00782a', '#6950a1', '#003688', '#9b0056', '#a0a5a9', '#b36305'], bandAt: 'pole', cloth: 'blocks', seat: '#26407f', seat2: '#c8342f', prio: '#5b6ea8', wall: '#f0f0ec', floor: '#3e4654', open: false }),
    rail: local({ name: 'South Western Railway', cars: 8, len: 20, w: 2.82, h: 3.75, doors: 3, body: '#35445c', lower: '#1e2a3e', door: '#d9dde2', front: '#f2c200', seat: '#31507e', seat2: '#a63446', cloth: 'blocks', open: true }) },
  { box: [48.6, 1.9, 49.15, 2.9], metro: metro({ name: 'Métro de Paris', cars: 5, len: 15, w: 2.4, h: 3.35, doors: 3, body: '#eef1ee', lower: '#5cc3b1', door: '#f7f8f6', front: '#e8ecea', band: '#1f4e8c', seats: 'mixed', cloth: 'dots', seat: '#4b3f8f', seat2: '#d8465c', wall: '#e8ebe6', floor: '#4c5160', pole: '#d9dce0' }),
    rail: local({ name: 'RER / Transilien', cars: 5, len: 22.4, w: 2.9, h: 4.32, double: true, body: '#eef0f2', lower: '#1f3f8f', band: '#c8102e', door: '#c8102e', front: '#1f3f8f', cloth: 'dots', seat: '#33558f', seat2: '#c23a55' }) },
  { box: [52.3, 13, 52.75, 13.8], metro: metro({ name: 'U-Bahn Berlin', cars: 6, len: 16, w: 2.65, h: 3.4, doors: 3, body: '#f2c500', front: '#f2c500', cloth: 'dots', seat: '#3f5f8f', seat2: '#a03c4c', pole: '#f2c500' }), rail: local({ name: 'S-Bahn Berlin', cars: 8, len: 18.4, w: 3.0, h: 3.6, doors: 3, body: '#c8202f', lower: '#d9a441', front: K, seat: '#30508c', cloth: 'blocks' }) },
  { box: [53.35, 9.6, 53.75, 10.35], metro: metro({ name: 'Hochbahn Hamburg', cars: 8, len: 13, w: 2.6, h: 3.35, doors: 2, body: '#d3d6da', door: '#d5001c', front: '#d5001c', seat: '#8c1f2e', cloth: 'plain', seats: 'mixed' }) },
  { box: [48, 11.3, 48.35, 11.8], metro: metro({ name: 'U-Bahn München', cars: 6, len: 19, w: 2.9, h: 3.55, doors: 3, body: '#eef1f4', lower: '#1c4f9c', front: '#1c4f9c', seat: '#244f96', cloth: 'dots', seats: 'mixed' }) },
  { box: [48.05, 16.1, 48.4, 16.65], metro: metro({ name: 'U-Bahn Wien', cars: 6, len: 18.5, body: '#dfe2e5', door: '#d5001c', front: '#d5001c', seat: '#b03040', cloth: 'plain', seats: 'mixed' }) },
  { box: [40.2, -4.05, 40.65, -3.45], metro: metro({ name: 'Metro de Madrid', cars: 6, len: 18, w: 2.8, h: 3.5, body: '#eef1f4', lower: '#1c5fae', door: '#1c5fae', front: '#eef1f4', seat: '#2467ad' }) },
  { box: [41.25, 1.9, 41.55, 2.3], metro: metro({ name: 'Metro de Barcelona', cars: 5, len: 17.5, w: 2.7, body: '#eef0f1', lower: '#c8102e', front: '#c8102e', seat: '#8f9aa6' }) },
  { box: [41.7, 12.2, 42.1, 12.8], metro: metro({ name: 'Metropolitana di Roma', cars: 6, len: 17.8, w: 2.85, body: '#e8eaec', band: '#a01c2c', front: '#a01c2c', seat: '#36527e' }) },
  { box: [45.35, 9, 45.6, 9.4], metro: metro({ name: 'Metropolitana di Milano', cars: 6, len: 17.5, w: 2.85, body: '#eef0f1', lines: ['#d5001c', '#00843d', '#f5c400', '#5a4b9c'], seat: '#4b5563' }) },
  { box: [59.2, 17.7, 59.5, 18.3], metro: metro({ name: 'Stockholms tunnelbana', cars: 6, len: 15.5, w: 2.9, body: '#cfd4d9', lower: '#1c5fae', door: '#1c5fae', front: '#1c5fae', seat: '#2f5fa0', cloth: 'blocks', seats: 'bay' }) },
  { box: [55.5, 37.2, 56, 38], metro: metro({ name: 'Moscow Metro', cars: 8, len: 19.2, w: 2.7, body: '#dfe4ea', lower: '#2b5fa8', front: K, band: '#c8102e', seat: '#2d4b86', cloth: 'plain' }) },
  { box: [40.8, 28.5, 41.3, 29.5], metro: metro({ name: 'Istanbul Metrosu', cars: 6, len: 22, w: 3, body: '#e9ecee', band: '#c8102e', seat: '#31588f' }) },
  { box: [52.25, 4.7, 52.45, 5.1], metro: metro({ name: 'Metro Amsterdam', cars: 6, len: 19.4, w: 3, body: '#eef0f1', lower: '#c8102e', front: K, seat: '#4a5568', seats: 'mixed' }) },
  { box: [38.6, -9.4, 38.85, -9], metro: metro({ name: 'Metro de Lisboa', cars: 6, len: 16.4, w: 2.8, body: S, band: '#c8102e', front: '#c8102e', seat: '#4a6fa0', seats: 'mixed' }) },
  { box: [37.3, 126.6, 37.75, 127.3], metro: metro({ name: 'Seoul Metro', cars: 10, len: 19.5, w: 3.12, h: 3.75, lines: ['#0052a4', '#00a84d', '#ef7c1c', '#00a5de', '#996cac', '#cd7c2f', '#747f00', '#e6186c'], seat: '#5f7fae', prio: '#c94f7c', cloth: 'shell' }) },
  { box: [22.15, 113.8, 22.57, 114.45], metro: metro({ name: 'MTR', cars: 8, len: 22.5, w: 3.1, h: 3.7, doors: 5, body: '#c8ccd0', band: '#a4123f', front: '#eef0f2', cloth: 'steel', seat: '#b9bec4', pole: '#c8102e' }) },
  { box: [1.15, 103.55, 1.5, 104.1], metro: metro({ name: 'SMRT', cars: 6, len: 23, w: 3.2, h: 3.7, body: '#eef0f1', lower: K, band: '#d5001c', front: K, seat: '#3d8a5f', prio: '#c8433f' }) },
  { box: [24.9, 121.35, 25.25, 121.7], metro: metro({ name: 'Taipei Metro', cars: 6, len: 23.5, w: 3.2, h: 3.7, band: '#0a59ae', front: K, seats: 'mixed', seat: '#2f6eb0', prio: '#123f7a' }) },
  { box: [13.5, 100.3, 14, 100.8], metro: metro({ name: 'BTS / MRT Bangkok', cars: 4, len: 21.8, w: 3.1, body: '#eef0f1', lower: '#1b3f8f', band: '#d5001c', front: K, seat: '#e0a13a' }) },
  { box: [28.3, 76.8, 28.9, 77.6], metro: metro({ name: 'Delhi Metro', cars: 8, len: 22, w: 3.2, h: 3.9, lines: ['#d9272e', '#f6c600', '#1c5fae', '#00843d', '#7b3f98', '#e35a9b'], cloth: 'steel', seat: '#b8bdc3', wall: '#e2e5e8' }) },
  { box: [24.9, 54.9, 25.4, 55.6], metro: metro({ name: 'Dubai Metro', cars: 5, len: 17.5, w: 2.7, body: '#eef4f8', lower: '#2a8fc4', front: '#2a8fc4', seat: '#3a6fa0' }) },
  { box: [41.6, -88, 42.1, -87.5], metro: metro({ name: 'Chicago ‘L’', cars: 8, len: 14.6, w: 2.85, h: 3.66, doors: 2, body: '#c4c9cd', front: '#c4c9cd', lines: ['#c60c30', '#00a1de', '#62361b', '#009b3a', '#f9461c', '#522398'], seat: '#3f5f8c', cloth: 'plain', open: false }), rail: local({ name: 'Metra', cars: 7, len: 25.9, w: 3.05, h: 4.8, double: true, body: '#c3c7cb', band: '#1c3f8f', front: '#d5531c' }) },
  { box: [42.2, -71.3, 42.5, -70.9], metro: metro({ name: 'MBTA Subway', cars: 6, len: 21, w: 3.05, body: '#dfe2e4', lines: ['#da291c', '#ed8b00', '#003da5'], lower: '#da291c', seat: '#a03038', open: false }) },
  { box: [38.75, -77.3, 39.1, -76.8], metro: metro({ name: 'Washington Metro', cars: 8, len: 22.9, w: 3.09, body: '#c6cbd0', band: '#2b2f36', front: '#2b2f36', seats: 'bay', seat: '#2f5796', cloth: 'plain', floor: '#38465e', open: false }) },
  { box: [37.2, -122.6, 38.1, -121.7], metro: metro({ name: 'BART', cars: 8, len: 21.3, w: 3.2, h: 3.4, doors: 3, body: '#e6e9ec', lower: '#1c5fae', front: K, seats: 'mixed', seat: '#2f7fb5', seat2: '#7ab441', open: false }), rail: local({ name: 'Caltrain', cars: 7, len: 25, w: 3, h: 4.6, double: true, body: '#eef0f1', lower: '#c8102e', front: '#c8102e' }) },
  { box: [33.6, -118.7, 34.35, -117.9], metro: metro({ name: 'Los Angeles Metro', cars: 6, len: 22.9, w: 3.2, body: S, front: '#f2c200', seat: '#3a4a7a', cloth: 'dots', open: false }) },
  { box: [43.5, -79.7, 43.95, -79.1], metro: metro({ name: 'Toronto Subway', cars: 6, len: 23, w: 3.14, body: S, front: '#c8202f', seat: '#a8202c', cloth: 'plain' }), rail: local({ name: 'GO Transit', cars: 10, len: 25.9, w: 3, h: 4.85, double: true, body: '#eef0f1', lower: '#2e7d3a', front: '#2e7d3a' }) },
  { box: [45.35, -73.8, 45.7, -73.4], metro: metro({ name: 'Métro de Montréal', cars: 9, len: 16.9, w: 2.5, h: 3.4, doors: 3, body: '#eef2f5', lower: '#1c7fc0', front: K, seat: '#2b7fb8', seats: 'mixed' }) },
  { box: [19.2, -99.35, 19.65, -98.9], metro: metro({ name: 'Metro CDMX', cars: 9, len: 17, w: 2.5, h: 3.45, body: '#f07c1a', front: '#f07c1a', seat: '#4f9a5a', seats: 'mixed' }) },
  { box: [-23.8, -46.9, -23.3, -46.3], metro: metro({ name: 'Metrô de São Paulo', cars: 6, len: 21.7, w: 3.1, lines: ['#0455a1', '#007e5e', '#ee372f', '#fff000'], seat: '#5b7fa8' }) },
  { box: [-34.75, -58.6, -34.5, -58.3], metro: metro({ name: 'Subte de Buenos Aires', cars: 6, len: 17, w: 2.6, body: '#f3c700', front: '#f3c700', seat: '#3f4a5a' }) },
  { box: [-34.2, 150.5, -33.4, 151.4], rail: local({ name: 'Sydney Trains', cars: 8, len: 20.4, w: 3.03, h: 4.4, double: true, doors: 2, body: '#d5d9dd', lower: '#f39800', front: '#f39800', seats: 'rows', seat: '#5a3f8a', cloth: 'dots' }), metro: metro({ name: 'Sydney Metro', cars: 6, len: 22, w: 3, body: '#e4e8ea', lower: '#168388', front: '#168388', seat: '#1b8f96' }) },
  { box: [-38.2, 144.5, -37.5, 145.4], rail: local({ name: 'Metro Trains Melbourne', cars: 6, len: 23.5, w: 3.05, doors: 3, body: '#dfe3e6', lower: '#0a6fb8', front: '#f2c200', seat: '#2f5f8f', cloth: 'dots' }) },
  { box: [18.85, 72.75, 19.3, 73.1], rail: local({ name: 'Mumbai Suburban', cars: 12, len: 20.7, w: 3.6, h: 3.9, doors: 4, body: '#e9e4ef', lower: '#6b3f8f', front: '#6b3f8f', seats: 'bay', seat: '#3f6f8f', cloth: 'shell' }), metro: metro({ name: 'Mumbai Metro', cars: 6, len: 22, w: 3.2, body: S, band: '#1c5fae', cloth: 'steel', seat: '#b8bdc3' }) },
  // ---- countries
  { box: [49.9, -8.2, 58.7, 1.9], rail: local({ name: 'National Rail', cars: 6, len: 20, w: 2.82, h: 3.75, body: '#39455a', door: '#dfe3e8', front: '#f2c200', seat: '#31507e', cloth: 'blocks' }), fast: fast({ name: 'Javelin', cars: 6, len: 20, w: 2.81, nose: 5, body: '#1b2f66', band: '#f2c200', front: '#1b2f66', v: 44 }) },
  { box: [45.8, 5.95, 47.8, 10.5], rail: local({ name: 'SBB', cars: 8, len: 25, w: 2.8, h: 4.5, double: true, body: '#eef0f1', lower: '#c8102e', front: '#c8102e', seat: '#3f4f6a' }), fast: ICE },
  { box: [42.3, -5, 51.1, 8.2], rail: local({ name: 'TER', cars: 6, len: 22, body: '#dde1e6', lower: '#4a5a75', band: '#0088ce', front: '#4a5a75', seat: '#3a5a8a' }), fast: TGV },
  { box: [50.7, 3.3, 53.6, 7.2], rail: local({ name: 'NS', cars: 6, len: 26, w: 2.8, h: 4.6, double: true, body: '#f5c400', lower: '#f5c400', band: '#1b3f94', front: '#f5c400', door: '#1b3f94', seat: '#1b3f94' }), fast: EUROSTAR },
  { box: [49.5, 2.5, 51.5, 6.4], rail: local({ name: 'SNCB', body: '#d9dde1', lower: '#1c4fa0', band: '#f2c200', front: '#f2c200' }), fast: EUROSTAR },
  { box: [47.2, 5.8, 55.1, 15.1], metro: metro({ name: 'U-Bahn', body: '#e6e8ea', door: '#c8102e', seat: '#3f5f8f' }), rail: local({ name: 'DB Regio', cars: 5, len: 26.8, w: 2.8, h: 4.6, double: true, body: '#d5001c', lower: '#d5001c', front: '#d5001c', door: '#f2f3f4', seat: '#2f4f8f' }), fast: ICE },
  { box: [46.3, 9.5, 49.1, 17.2], rail: local({ name: 'ÖBB', body: '#d5001c', front: '#3a3f47', lower: '#a80018' }), fast: ICE },
  { box: [36, -9.6, 43.9, 3.4], rail: local({ name: 'Cercanías', cars: 6, len: 20, doors: 3, body: '#eef0f1', lower: '#d5001c', front: '#d5001c', seat: '#8a2f3c' }), fast: fast({ name: 'AVE', nose: 6, band: '#7a2a68', front: '#eef0f1', seat: '#4b3f63', seat2: '#6a3a60' }) },
  { box: [36.5, 6.5, 47.1, 18.6], rail: local({ name: 'Trenitalia', cars: 6, len: 26, w: 2.8, h: 4.3, double: true, body: '#e3e6e9', lower: '#3f8f4a', band: '#1c4f9c', front: '#1c4f9c' }), fast: fast({ name: 'Frecciarossa', nose: 7, body: '#c4121f', lower: '#8f949c', band: '#d9dce0', front: '#c4121f', seat: '#7d2a2f', seat2: '#474b55' }) },
  { box: [54, 20, 70, 60], fast: fast({ name: 'Sapsan', cars: 10, w: 3.27, body: '#e6e9ee', band: '#1c4f9c', lower: '#9aa2ad', front: '#e6e9ee' }), rail: local({ name: 'Elektrichka', w: 3.4, h: 4.2, body: '#c8323c', lower: '#8d939b', front: '#c8323c' }) },
  { box: [36, 26, 42, 45], fast: fast({ name: 'YHT', nose: 5, band: '#00a3b4', lower: '#00a3b4', front: '#eef0f1' }) },
  { box: [20, 38, 26, 47], fast: fast({ name: 'Haramain High Speed', cars: 12, len: 14, nose: 7, body: '#eeeae0', band: '#b08d3c', front: '#eeeae0', seat: '#7a6a4a' }) },
  { box: [33, -8, 36, -5], fast: { ...TGV, name: 'Al Boraq', band: '#00843d', body: '#eceef0', lower: '#c8102e' } },
  { box: [34, 126, 38.7, 129.7], metro: metro({ name: 'Korea Metro', cars: 8, len: 19, w: 2.9, lines: LINES, seat: '#5f7fae' }), rail: local({ name: 'Korail', cars: 10, len: 20, w: 3.12, doors: 4, body: S, band: '#0052a4', seats: 'bench', seat: '#5f7fae', cloth: 'shell', open: true }), fast: fast({ name: 'KTX', cars: 10, nose: 6, body: '#e4e7eb', lower: '#1c3f7c', band: '#5aa7d8', front: '#1c3f7c' }) },
  { box: [21.8, 119.9, 25.4, 122.1], rail: local({ name: 'Taiwan Railway', cars: 8, w: 2.9, body: '#dfe3e6', band: '#1c4f9c', front: '#f2c200' }), fast: fast({ name: 'Taiwan High Speed Rail', cars: 12, w: 3.38, h: 3.65, nose: 9, band: '#e8541e', lower: '#5a5f66', front: '#f4f5f6', seat: '#3f5f8f' }) },
  { box: [18, 97, 22, 109], fast: { ...CRH, name: 'High-speed train' } },
  { box: [-7.7, 106, -6, 108.2], fast: { ...CRH, name: 'Whoosh', body: '#d9dce0', band: '#d5001c', front: '#d5001c' }, metro: metro({ name: 'MRT Jakarta', cars: 6, len: 20, w: 2.95, band: '#1c5fae' }) },
  { box: [18, 73.5, 54, 135], metro: metro({ name: 'Metro', cars: 6, len: 22, w: 3, h: 3.8, doors: 5, lines: LINES, front: K, seat: '#5f8fb5', prio: '#c9a23a', cloth: 'steel' }), rail: local({ name: 'China Railway', cars: 8, len: 25, w: 3.3, h: 4.1, body: '#2f6b4a', band: '#f2c200', front: '#2f6b4a', seat: '#2f5f8f' }), fast: CRH },
  { box: [24, -83.5, 49.5, -66], metro: metro({ name: 'Subway', cars: 6, len: 22, w: 3.1, lines: LINES, open: false }), rail: local({ name: 'Amtrak', cars: 7, len: 26, w: 3.2, h: 3.9, body: '#c3c8cd', band: '#1c4f86', front: '#1c4f86', seats: 'rows', seat: '#3a4f73' }), fast: fast({ name: 'Acela', cars: 9, len: 20, w: 3.15, h: 4, nose: 6, body: '#dfe4e9', lower: '#1c4f86', band: '#c8323c', front: '#1c3f6e', seat: '#3a4f73' }) },
  { box: [15, -170, 72, -50], metro: metro({ name: 'Metro', len: 22, w: 3.1, lines: LINES, open: false }), rail: local({ name: 'Commuter rail', cars: 6, len: 26, w: 3.1, h: 4.7, double: true, body: '#dfe3e7', lower: '#1c4f86', front: '#1c4f86' }) },
  { box: [35, -11, 71, 40], metro: metro({ name: 'Metro', len: 18, lines: LINES, seats: 'mixed' }), rail: local({ name: 'Regional train', cars: 6, len: 24, lower: '#1c4f9c', front: '#1c4f9c' }) },
];
const ANY = { metro: metro({ name: 'Metro', lines: LINES }), rail: local({ name: 'Local train', cars: 6, lower: '#3d7a54', front: '#3d7a54' }) };

// where the fast trains leave the high-speed line for a terminus on ordinary track: [lat, lon, whose fleet stops there]
export const TERMINI = [
  [40.7506, -73.9935, 'fast'], [42.3519, -71.0552, 'fast'], [38.8977, -77.0063, 'fast'], [39.9557, -75.182, 'fast'],
  [48.8809, 2.3553, 'fast'], [48.8443, 2.3744, 'fast'], [48.8412, 2.3205, 'fast'], [48.8768, 2.3592, 'fast'], [51.5308, -0.1261, EUROSTAR], [50.8358, 4.3365, EUROSTAR], [52.3791, 4.9003, EUROSTAR],
  [52.5251, 13.3694, 'fast'], [50.1071, 8.6638, 'fast'], [48.1402, 11.56, 'fast'], [50.9432, 6.9586, 'fast'], [53.5528, 10.0067, 'fast'], [48.7841, 9.1817, 'fast'], [47.3782, 8.5402, 'fast'], [48.1852, 16.3761, 'fast'],
  [40.4065, -3.6895, 'fast'], [41.3792, 2.14, 'fast'], [37.3919, -5.9756, 'fast'], [41.901, 12.5018, 'fast'], [45.4864, 9.2046, 'fast'], [43.7765, 11.248, 'fast'], [40.8529, 14.2723, 'fast'],
  [55.7763, 37.6551, 'fast'], [37.5547, 126.9707, 'fast'], [35.1151, 129.0414, 'fast'], [25.0478, 121.517, 'fast'], [22.3041, 114.1655, 'fast'], [39.8651, 116.3785, 'fast'], [31.1943, 121.3205, 'fast'],
];

const has = (b, lat, lon) => lat > b[0] && lon > b[1] && lat < b[2] && lon < b[3];
export const inJapan = (lat, lon) => lat > 24 && lat < 46 && lon > 122.9 && lon < 146 && !has([33, 122, 38.8, 129.3], lat, lon) && !(lon < 131 && lat > 38);
// the fleet of a kind ('metro', 'rail', 'fast') at a place: its spec, or null (no fast trains there, or it is Japan)
export function fleetAt(lat, lon, kind) {
  if (inJapan(lat, lon)) return null;
  for (const F of FLEETS) if (F[kind] && has(F.box, lat, lon)) return F[kind];
  return ANY[kind] || null;
}
// the fast trains a station at (lat, lon) is a terminus of (within r m), or null
export function terminusAt(lat, lon, r = 700) {
  const cl = Math.cos((lat * Math.PI) / 180);
  for (const [a, b, f] of TERMINI) if (Math.hypot(lat - a, (lon - b) * cl) * 111195 < r) return f === 'fast' ? fleetAt(a, b, 'fast') : f;
  return null;
}
// Japan's own, by the look of its line's cars: a commuter train's insides, and a Shinkansen's
export const JP = {
  emu: { seats: 'bench', seat: '#3b7d5a', prio: '#7a3f6f', cloth: 'dots', wall: '#f1f0ec', floor: '#8a9099', pole: S, open: false, front: K, straps: true, rack: true },
  hsr: { seats: 'rows', seat: '#31508c', seat2: '#3c5f9e', cloth: 'plain', wall: '#f1eee7', floor: '#5a5f6b', pole: S, open: false },
};
