// The room codes' server for co-op missions (src/net/signal.js): it holds the two connection texts of a room for a few
// minutes and nothing else. No accounts, nothing kept on disk, nothing of the game passes through it.
//
//   npm run dev            has it at /signal already (vite.config.js)
//   npm run signal         on its own, port 8787 (PORT). Then build the game with VITE_SIGNAL_URL=https://where.it.is
import http from 'node:http';
import { randomBytes, randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const LIFE = 15 * 60e3, MAX_ROOMS = 2000, MAX_OFFERS = 12, MAX_BODY = 40000, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const text = (v) => typeof v === 'string' && v.length > 0 && v.length < 20000;

export function signalServer() {
  const rooms = new Map();
  const sweep = () => { const now = Date.now(); for (const [k, r] of rooms) if (now - r.at > LIFE) rooms.delete(k); };
  const fail = (code, error) => Object.assign(new Error(error), { code });
  const roomOf = (b) => { const r = rooms.get(String(b.room || '').toUpperCase()); if (!r) throw fail(404, 'No such room. Check the code'); return r; };
  const mine = (b) => { const r = roomOf(b); if (r.key !== b.key) throw fail(403, 'Not your room'); r.at = Date.now(); return r; };
  const DO = {
    '/ping': () => ({ ok: true }),
    '/room': () => {
      sweep(); if (rooms.size >= MAX_ROOMS) throw fail(503, 'Too many rooms just now');
      let room; do room = Array.from({ length: 5 }, () => ABC[randomInt(ABC.length)]).join(''); while (rooms.has(room));
      const key = randomBytes(16).toString('hex'); rooms.set(room, { key, at: Date.now(), list: new Map() }); return { room, key };
    },
    '/offers': (b) => ({ list: [...mine(b).list].filter(([, o]) => !o.answer).map(([ticket, o]) => ({ ticket, offer: o.offer })) }),
    '/reply': (b) => { const o = mine(b).list.get(b.ticket); if (!o || !text(b.answer)) throw fail(400, 'Bad reply'); o.answer = b.answer; return {}; },
    '/shut': (b) => { mine(b); rooms.delete(String(b.room).toUpperCase()); return {}; },
    '/join': (b) => { const r = roomOf(b); if (!text(b.offer)) throw fail(400, 'Bad offer'); if (r.list.size >= MAX_OFFERS) r.list.delete(r.list.keys().next().value); const ticket = randomBytes(12).toString('hex'); r.list.set(ticket, { offer: b.offer, answer: null }); return { ticket }; },
    '/answer': (b) => { const o = roomOf(b).list.get(b.ticket); if (!o) throw fail(404, 'The room has forgotten you. Join again'); return o.answer ? { answer: o.answer } : {}; },
  };
  return async (req, res) => {
    const send = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' }); res.end(JSON.stringify(o)); };
    if (req.method === 'OPTIONS') return send(200, {});
    try {
      const f = DO[req.url.split('?')[0].replace(/\/$/, '')]; if (!f) return send(404, { error: 'Nothing here' });
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > MAX_BODY) return send(413, { error: 'Too long' }); }
      let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: 'Not JSON' }); }
      send(200, f(body || {}));
    } catch (e) { send(e.code >= 400 ? e.code : 500, { error: e.code >= 400 ? e.message : 'Something went wrong' }); }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = +process.env.PORT || 8787;
  http.createServer(signalServer()).listen(port, () => console.log(`room codes on http://localhost:${port}`));
}
