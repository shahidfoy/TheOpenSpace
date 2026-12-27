// THE SONGS: what music/songs.py wrote and recorded, all of it original. Used by the soundtrack (score.js) and the car
// radio (radio.js). sec: how long; loop: where it comes round, for the one that does.
export const SONGS = {
  tide: { title: 'Where the Tide Remembers', artist: 'The Eden Players', sec: 141 },
  shore: { title: 'Someday Shoreline', artist: 'The Eden Players', sec: 158 },
  loud: { title: 'Loud Little Hearts', artist: 'Vending Machine Riot', sec: 137 },
  nomap: { title: 'No Map, No Money', artist: 'Vending Machine Riot', sec: 131 },
  lanterns: { title: 'Paper Lanterns', artist: 'Ferry Season', sec: 153 },
  bicycle: { title: 'Bicycle Weather', artist: 'Ferry Season', sec: 159 },
  above: { title: 'Above the Blue', artist: 'The Eden Players', sec: 108 },
  errands: { title: 'Morning Errands', artist: 'Juno Holloway Trio', sec: 134 },
  lasttrain: { title: 'Last Train Home', artist: 'Juno Holloway Trio', sec: 146 },
  fight: { title: 'Break Formation', artist: 'Vending Machine Riot', sec: 73, loop: 68.5714 },
  won: { title: 'Won', artist: '', sec: 8 },
};

// the real time since this was last asked, in s: a game that runs slowly must not make the music wait
export const clock = () => { let last = 0; return () => { const t = performance.now() / 1000, d = Math.min(1, t - last); last = t; return d; }; };

// a song's file, fetched once and kept (compressed) for the session
const kept = new Map();
export function songUrl(id) {
  if (!kept.has(id)) kept.set(id, fetch(`/audio/music/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.blob(); }).then((b) => URL.createObjectURL(b)).catch((e) => { kept.delete(id); throw e; }));
  return kept.get(id);
}

// one song playing into the music bus: fades in and out, can be left and come back to
export class Player {
  constructor(audio, id, { at = 0, vol = 1, fade = 1, into = null } = {}) {
    const c = audio.ctx;
    this.A = audio; this.id = id; this.vol = vol; this.ended = false; this.dead = false; this.paused = false;
    this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(into || audio.bus.music);
    this.el = new Audio(); this.el.preload = 'auto';
    this.el.addEventListener('ended', () => { this.ended = true; });
    songUrl(id).then((u) => {
      if (this.dead) return;
      this.el.src = u;
      if (at > 0.5) this.el.addEventListener('loadedmetadata', () => { this.el.currentTime = Math.min(at + (performance.now() - t0) / 1000, this.el.duration - 0.5); }, { once: true });
      c.createMediaElementSource(this.el).connect(this.g);
      if (!this.paused) this.begin(fade);
    }).catch((e) => { console.warn('song not loaded:', e); this.ended = true; });
    const t0 = performance.now();
  }
  begin(fade) { this.el.play().then(() => this.to(this.vol, fade)).catch(() => { this.ended = !this.dead && !this.paused; }); }
  to(v, sec) { const t = this.A.ctx.currentTime; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(v, t, Math.max(0.01, sec / 3)); }
  pause(fade = 1.2) { if (this.paused) return; this.paused = true; this.to(0, fade); this.pT = setTimeout(() => this.el.pause(), fade * 1300); }
  resume(fade = 2) { if (!this.paused) return; this.paused = false; clearTimeout(this.pT); if (this.el.src) this.begin(fade); }
  stop(fade = 1.2) { if (this.dead) return; this.dead = true; clearTimeout(this.pT); this.to(0, fade); setTimeout(() => { this.el.pause(); this.el.removeAttribute('src'); this.g.disconnect(); }, fade * 1300); }
}
