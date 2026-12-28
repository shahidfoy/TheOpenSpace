// The arcade cabinets' line to Tamamo (DigitalOcean Function, served at /api/arcade/play). Every game in them is listed there,
// and a play here is to count there: how often it is played, and for how long. Tamamo's API takes such reports from its own
// pages only (no CORS for others), so they go through here, in the order its own player sends them:
//   { op: 'start', slug, visitor, device }  the game's address, as Tamamo has it now; opens a play session, counts the launch
//       -> { url, id, every }               (id: the session; every: seconds between beats. Either is null if Tamamo can't say)
//   { op: 'beat', id, seconds }             seconds really played since the last one -> { open }
//   { op: 'end', id, seconds }              the same, and that was all
// visitor: a random id the browser keeps, so Tamamo can tell one player from another; nothing else about them is passed on.
// ARCADE_DRY (the dev server): the address only, and nothing is counted.
const BASE = process.env.TAMAMO_URL || 'https://tamamogram.com', UA = 'TheOpenSpace-arcade/1.0', TTL = 10 * 60 * 1000;
const games = new Map(); // slug -> { at, url }

async function call(path, body, visitor) {
  const headers = { 'User-Agent': UA, Accept: 'application/json' }; if (body) headers['Content-Type'] = 'application/json'; if (visitor) headers['X-Tamamo-Visitor'] = visitor;
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`tamamo ${r.status}`); return r.status === 204 ? null : r.json();
}
async function address(slug) {
  const had = games.get(slug); if (had && Date.now() - had.at < TTL) return had.url;
  const g = await call(`/api/discovery/games/${slug}`), url = g.launchMode === 'IFRAME' && /^https:\/\//.test(g.launchUrl || '') ? g.launchUrl : null;
  games.set(slug, { at: Date.now(), url }); return url;
}
async function start({ slug, visitor, device }) {
  const who = /^[\w-]{16,64}$/.test(visitor || '') ? visitor : null, context = { source: 'DIRECT', slot: null, score: null, device: ['MOBILE', 'TABLET', 'DESKTOP'].includes(device) ? device : null, inTelegram: false };
  const open = async () => {
    if (process.env.ARCADE_DRY) return null; const s = await call('/api/discovery/sessions', { slug, context }, who);
    await call('/api/discovery/events', { type: 'game_launch', slug, sessionId: s.id, context }, who).catch(() => {}); return s;
  };
  const [url, s] = await Promise.all([address(slug).catch(() => null), open().catch(() => null)]);
  return { url, id: s?.id || null, every: s ? Math.min(60, Math.max(5, s.heartbeatSeconds || 20)) : null };
}
const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body });

async function main(q = {}) {
  if (q.op === 'start') return /^[a-z0-9-]{1,64}$/.test(q.slug || '') ? reply(200, await start(q)) : reply(400, { error: 'slug' });
  if (q.op !== 'beat' && q.op !== 'end') return reply(400, { error: 'op' });
  const activeSeconds = Math.round(Number(q.seconds)); if (!/^\w{8,40}$/.test(q.id || '') || !(activeSeconds >= 0 && activeSeconds <= 86400)) return reply(400, { error: 'session' });
  if (process.env.ARCADE_DRY) return reply(200, { open: false });
  try { const r = await call(`/api/discovery/sessions/${q.id}/${q.op === 'end' ? 'end' : 'heartbeat'}`, { activeSeconds, completed: false }); return reply(200, { open: !!r?.open }); }
  catch { return reply(502, { error: 'tamamo' }); }
}
module.exports = { main };
