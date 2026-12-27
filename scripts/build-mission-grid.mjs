// The walk grid of a mission's area: which 3 m cells of the real streets can be stood on. The mission's rules
// (src/sim/mission) run without the city, so enemies find their way on this instead of on the drawn buildings.
//
// 1. In the game (npm run dev), stand in the area on foot and run in the console, with the area's middle as the drop:
//      const v = __app.earthView, N = 110, C = 3, at = (k) => (k - N / 2 + 0.5) * C;
//      copy([...Array(N)].map((_, j) => [...Array(N)].map((_, i) => (v.openAt(at(i), at(j), 0.5) ? '.' : '#')).join('')).join('\n'))
// 2. Save it to a text file, then: node scripts/build-mission-grid.mjs <file.txt> <name>
//
// Cells that cannot be reached from the middle are closed. Written: src/data/missions/<name>Grid.js
import fs from 'node:fs';

const [, , file, name] = process.argv;
if (!file || !name) { console.error('usage: node scripts/build-mission-grid.mjs <file.txt> <name>'); process.exit(1); }
const rows = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/), N = rows.length, C = 3;
const open = (i, j) => rows[j]?.[i] && rows[j][i] !== '#';
const seen = new Uint8Array(N * N), q = [];
for (let d = 0; d < 8 && !q.length; d++) for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) { const x = (N >> 1) + i, y = (N >> 1) + j; if (!q.length && open(x, y)) { seen[y * N + x] = 1; q.push([x, y]); } }
while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (open(x, y) && !seen[y * N + x]) { seen[y * N + x] = 1; q.push([x, y]); } } }
const bits = Buffer.alloc(Math.ceil(N * N / 8));
let n = 0;
seen.forEach((v, k) => { if (v) { bits[k >> 3] |= 1 << (k & 7); n++; } });
const out = `// ${name}: made by scripts/build-mission-grid.mjs, not by hand. ${n} open cells of ${C} m, row by row from the north-west\nexport const GRID = { n: ${N}, cell: ${C}, bits: '${bits.toString('base64')}' };\n`;
fs.mkdirSync('src/data/missions', { recursive: true });
fs.writeFileSync(`src/data/missions/${name}Grid.js`, out);
console.log(n, 'open cells');
