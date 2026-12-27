// ROOM CODES: a few letters instead of two long texts. That takes a small server which holds the offers and answers of a
// room for some minutes (scripts/signal-server.mjs; `npm run dev` runs it at /signal). The published game is static files
// and has none unless VITE_SIGNAL_URL names one, so it is asked for first, and without it the board offers only invites.
const URL_ = String(import.meta.env?.VITE_SIGNAL_URL || (import.meta.env?.DEV ? '/signal' : '')).replace(/\/$/, '');
let known = null;
async function ask(path, body) {
  const r = await fetch(URL_ + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'The room server did not answer');
  return j;
}
export const signal = {
  // is there one?
  probe() { return (known ||= !URL_ ? Promise.resolve(false) : ask('/ping').then((j) => j.ok === true, () => { known = null; return false; })); },
  open: () => ask('/room', {}),                                          // { room, key }
  offers: (room, key) => ask('/offers', { room, key }),                  // { list: [{ ticket, offer }] }
  reply: (room, key, ticket, answer) => ask('/reply', { room, key, ticket, answer }),
  shut: (room, key) => ask('/shut', { room, key }).catch(() => {}),
  join: (room, offer) => ask('/join', { room, offer }),                  // { ticket }
  answer: (room, ticket) => ask('/answer', { room, ticket }),            // { answer } or {}
};
