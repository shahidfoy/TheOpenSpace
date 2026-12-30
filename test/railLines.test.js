// Whose track it is where Japan's lines run side by side (public/rail/jp-tracks.json)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lineOfTrack, onTracks, useLines } from '../src/render/osm/railLines.js';
const read = (f) => JSON.parse(fs.readFileSync(new URL(`../public/rail/${f}.json`, import.meta.url), 'utf8'));
const J = read('jp-lines'), T = read('jp-tracks'); useLines(J, T);
const N = 2 ** 14, S = 1984.5, t = { x: 14549, y: 6451, S };
const track = (P) => P.map(([la, lo]) => { const s = Math.sin((la * Math.PI) / 180); return { x: (((lo + 180) / 360) * N - t.x) * S, z: ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N - t.y) * S }; });
const long = (P) => P.slice(1).flatMap((q, i) => Array.from({ length: 25 }, (_, k) => [P[i][0] + ((q[0] - P[i][0]) * k) / 25, P[i][1] + ((q[1] - P[i][1]) * k) / 25])).concat([P.at(-1)]);
// the Odakyu's own two tracks out of Shinjuku, over "No. 1" and "No. 2", with ten of JR's beside them
const odakyu = lineOfTrack(t, track(long([[35.68477, 139.70022], [35.6828, 139.69776]])), 'rail'); assert.match(odakyu.en, /Odakyu/i, JSON.stringify(odakyu));
// (and where the Narita Express and others run over a line's own track, it is that line's still)
{ let odd = 0, m = 0; for (const [own, ...d] of T.t) { const c = own.filter((l) => J.lines[l].c); if (!c.length || own.length < 3) continue; const P = [[d[0], d[1]]]; for (let k = 2; k < d.length; k += 2) P.push([P.at(-1)[0] + d[k], P.at(-1)[1] + d[k + 1]]); if (++m % 11) continue; const i = lineOfTrack(t, track(long(P.map(([a, b]) => [a / 1e5, b / 1e5]))), 'rail'); if (i && !i.colour) odd++; } assert.ok(m > 500 && odd < m / 11 * 0.05, `${odd} of ${m}`); }
// every track in the file, all over the country: its own line's, never the neighbour's
let n = 0, wrong = 0; const first = new Map(), canon = J.lines.map((L, i) => { const k = `${L.e || L.n}|${L.k}`; if (!first.has(k)) first.set(k, i); return first.get(k); });
for (let i = 0; i < T.t.length; i += 7) { const [own, ...d] = T.t[i], P = [[d[0], d[1]]]; for (let k = 2; k < d.length; k += 2) P.push([P.at(-1)[0] + d[k], P.at(-1)[1] + d[k + 1]]); const V = onTracks(long(P.map(([a, b]) => [a / 1e5, b / 1e5]))); n++; const top = V && [...V].sort((a, b) => b[1] - a[1])[0][0]; if (!V || !own.some((l) => canon[l] === top)) wrong++; }
assert.ok(n > 1500 && wrong / n < 0.03, `${wrong} of ${n}`);
assert.equal(onTracks([[35, 135.9], [35.001, 135.9]]), null); // (nothing known there: the stations decide)
console.log(`railLines: ok (${wrong} of ${n} unclear)`);
