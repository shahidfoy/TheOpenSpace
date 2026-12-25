// Where a PLATEAU zone's survey has neither streets nor buildings (it stops at the ward's edge, inside the square):
// a mask of 10 m cells, written to src/data/plateauGaps.js. The map's own buildings are kept there (osmWorker.js).
//   node scripts/plateau/gaps.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
const CELL = 10, NEAR = 14; // (m; a cell counts when nothing surveyed comes within NEAR of it)
const out = {};
for (const id of ['shibuya']) {
  const b = zlib.inflateRawSync(fs.readFileSync(new URL(`../../public/plateau/${id}/ground.bin`, import.meta.url)));
  const { n, cell, half } = JSON.parse(b.subarray(8, 8 + b.readUInt32LE(4)).toString()), M = b.subarray(b.length - n * n);
  const m = Math.round((2 * half) / CELL), bits = new Uint8Array(Math.ceil((m * m) / 8)), r = Math.ceil(NEAR / cell), w = CELL / cell;
  let c = 0;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    let any = false;
    for (let y = Math.max(0, j * w - r); y < Math.min(n, (j + 1) * w + r) && !any; y++) for (let x = Math.max(0, i * w - r); x < Math.min(n, (i + 1) * w + r); x++) if (M[y * n + x]) { any = true; break; }
    if (!any) { bits[(j * m + i) >> 3] |= 1 << ((j * m + i) & 7); c++; }
  }
  out[id] = { cell: CELL, n: m, bits: Buffer.from(bits).toString('base64') };
  console.log(id, `${((c / m / m) * 100).toFixed(1)}% of the square has nothing surveyed`);
}
fs.writeFileSync(new URL('../../src/data/plateauGaps.js', import.meta.url), `// made by scripts/plateau/gaps.mjs: the parts of each PLATEAU zone its survey has nothing of (a bit a cell, west to east,
// north to south)
export const PLATEAU_GAPS = ${JSON.stringify(out)};
`);
