// WHAT IS PLAYED IN THE ARCADES COUNTS ON TAMAMO, where the games are listed: each play, and the time really spent on it (the game
// loaded, this page in front, and you in it; not a tab left open). By way of our own function, /api/arcade/play
// (functions/packages/arcade/play), as Tamamo's API answers its own pages only. Should it not answer, the game plays all the same.
//   P = new Play(slug); await P.url: the game's address as Tamamo has it, or null (never later than PATIENCE); P.shown(); P.end()
const API = '/api/arcade/play', KEY = 'openspace_arcade_player', PATIENCE = 2500; // ms

// a random id this browser keeps, so that one player is counted as one (null where nothing can be kept)
function visitor() {
  try { let v = localStorage.getItem(KEY); if (!v) { v = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem(KEY, v); } return v; } catch { return null; }
}
const device = () => { const w = innerWidth; return w < 600 ? 'MOBILE' : w < 1024 ? 'TABLET' : 'DESKTOP'; };
const post = (body) => fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// the seconds that count: tick(now, on) as often as you like; take(): the whole ones since the last take
export class Clock {
  constructor() { this.was = null; this.ms = 0; }
  tick(now, on) { if (on && this.was !== null) this.ms += Math.min(now - this.was, 3000); this.was = on ? now : null; } // (a machine that slept has not been played)
  take() { const s = Math.floor(this.ms / 1000); this.ms -= s * 1000; return s; }
}

export class Play {
  constructor(slug) {
    this.clock = new Clock(); this.id = null; this.on = false; this.over = false; this.next = Infinity;
    const got = post({ op: 'start', slug, visitor: visitor(), device: device() }).then((r) => {
      if (r?.id) { this.id = r.id; this.every = r.every * 1000; this.next = performance.now() + this.every; if (this.over) this.close(); } return r?.url || null; });
    this.url = Promise.race([got, new Promise((ok) => setTimeout(ok, PATIENCE, null))]);
    this.timer = setInterval(() => this.tick(), 1000); this.bye = () => this.end(); addEventListener('pagehide', this.bye);
  }
  shown() { this.on = true; this.tick(); }
  tick() {
    const now = performance.now(); this.clock.tick(now, this.on && document.visibilityState === 'visible' && document.hasFocus());
    if (!this.id || now < this.next) return; this.next = now + this.every;
    post({ op: 'beat', id: this.id, seconds: this.clock.take() }).then((r) => { if (r?.open === false) this.id = null; }); // (closed over there: nothing more to say)
  }
  end() {
    if (this.over) return; this.tick(); this.over = true; clearInterval(this.timer); removeEventListener('pagehide', this.bye); if (this.id) this.close();
  }
  // (a beacon: it still arrives when the page is on its way out)
  close() { const body = { op: 'end', id: this.id, seconds: this.clock.take() }; this.id = null; if (!navigator.sendBeacon?.(API, new Blob([JSON.stringify(body)], { type: 'application/json' }))) post(body); }
}
