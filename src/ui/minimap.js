// THE STREET RADAR: a round, heading-up minimap in the corner when you're on the street, like a GTA radar in the
// game's comic style. It draws the real buildings and roads around you (the same OpenStreetMap data the city is
// built from), traffic as dots, the next race gate, and you as an arrow in the middle.

const R = 120; // metres from the centre to the rim
const PAD = 50; // how far you go before the streets are drawn afresh (m)

export class Minimap {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.cols = [];
    this.t = 0;
  }

  // the roads and buildings round you, north up, on a canvas of their own. (They are most of the radar's work, and stand
  // still: drawn again only once you have gone a way, the streets round you have changed, or every few seconds)
  ground(ev, me, k, dpr) {
    const now = performance.now(), M = (this.map ||= { cv: document.createElement('canvas'), at: -1e9 });
    const same = M.k === k && M.origin === ev.origin && M.ver === ev.osm.roadVer && Math.hypot(me.x - M.x, me.z - M.z) < PAD;
    if (same && now - M.at < 4000) return M;
    const r = R + PAD + 4, W = Math.ceil(r * k) * 2;
    if (M.cv.width !== W) M.cv.width = M.cv.height = W;
    Object.assign(M, { k, x: me.x, z: me.z, at: now, origin: ev.origin, ver: ev.osm.roadVer });
    const g = M.cv.getContext('2d'), X = (x) => W / 2 + (x - M.x) * k, Y = (z) => W / 2 + (z - M.z) * k;
    const trace = (P) => { g.beginPath(); for (let i = 0; i < P.length; i += 2) i ? g.lineTo(X(P[i]), Y(P[i + 1])) : g.moveTo(X(P[i]), Y(P[i + 1])); };
    g.clearRect(0, 0, W, W);
    // roads: pale ribbons at their real widths
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(132,138,156,0.95)';
    for (const q of ev.osm.roads(1.5)) {
      const P = q.pts;
      let near = false;
      for (let i = 0; i < P.length; i += 8) if (Math.abs(P[i] - me.x) < r * 1.5 && Math.abs(P[i + 1] - me.z) < r * 1.5) { near = true; break; }
      if (!near) continue;
      g.lineWidth = Math.max(1.5 * dpr, q.hw * 2 * k);
      trace(P); g.stroke();
    }
    // buildings: flat blocks
    g.fillStyle = 'rgba(70,74,98,0.95)';
    for (const b of ev.osm.collidersNear(me.x, me.z, r * 1.5, this.cols)) { if (b.green) continue; trace(b.poly); g.closePath(); g.fill(); }
    return M;
  }

  draw(dt, ev) {
    this.t += dt;
    if (this.t < 1 / 15) return; // 15 fps is plenty for a radar
    this.t = 0;
    const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), css = cv.clientWidth || 140;
    if (cv.width !== Math.round(css * dpr)) { cv.width = cv.height = Math.round(css * dpr); }
    const g = this.ctx, W = cv.width, k = W / 2 / R;
    // where you are and which way you face (the camera's heading, so up on the radar is ahead on screen)
    const me = ev.drive.active ? ev.drive.car.pos : ev.walk.active ? ev.walk.pos : ev.air.active ? ev.air.pos : ev.pos;
    const d = ev.camera.getWorldDirection(this._d || (this._d = ev.camera.position.clone()));
    const head = Math.atan2(d.x, -d.z);
    const cs = Math.cos(-head), sn = Math.sin(-head);
    const tx = (x, z) => { const a = (x - me.x) * k, b = (z - me.z) * k; return [W / 2 + a * cs - b * sn, W / 2 + a * sn + b * cs]; };

    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(20,22,32,0.82)'; g.fillRect(0, 0, W, W);
    // the streets and blocks: a picture of the ground round you, turned and slid under the arrow
    const M = this.ground(ev, me, k, dpr);
    g.save();
    g.translate(W / 2, W / 2); g.rotate(-head); g.translate((M.x - me.x) * k, (M.z - me.z) * k);
    g.drawImage(M.cv, -M.cv.width / 2, -M.cv.height / 2);
    g.restore();
    // traffic
    g.fillStyle = 'rgba(255,209,102,0.9)';
    for (const c of ev.life?.cars || []) {
      if (!c.live) continue;
      const [x, y] = tx(c.pos.x, c.pos.z);
      g.fillRect(x - 1.6 * dpr, y - 1.6 * dpr, 3.2 * dpr, 3.2 * dpr);
    }
    // the GPS route: a bright line along the streets, the destination pinned to the rim when it's off the radar
    const pin = (px, pz, col, glyph) => {
      let [x, y] = tx(px, pz);
      const dx = x - W / 2, dy = y - W / 2, L = Math.hypot(dx, dy), lim = W / 2 - 9 * dpr;
      if (L > lim) { x = W / 2 + (dx / L) * lim; y = W / 2 + (dy / L) * lim; }
      g.fillStyle = col; g.strokeStyle = '#141420'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(x, y, 6 * dpr, 0, Math.PI * 2); g.fill(); g.stroke();
      if (glyph) { g.fillStyle = '#141420'; g.font = `800 ${8 * dpr}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, x, y + 0.5 * dpr); }
    };
    const gps = ev.gps;
    if (gps?.path) {
      const P = gps.path;
      g.strokeStyle = '#ffd23f'; g.lineWidth = 4 * dpr; g.shadowColor = 'rgba(255,210,63,0.8)'; g.shadowBlur = 6 * dpr;
      g.beginPath();
      for (let i = 0; i < P.length; i += 2) { const [x, y] = tx(P[i], P[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.shadowBlur = 0;
    }
    for (const h of ev.career?.homes() || []) if (h.d < 4000) pin(h.x, h.z, '#7fe0a0', 'H');
    for (const c of ev.fight?.markers() || []) if (!c.job) pin(c.x, c.z, c.fight ? '#ff3a4a' : '#e8343f', '☠'); // street crews
    if (gps?.target) pin(gps.target.x, gps.target.z, '#ffd23f', '!');
    // the next race gate, pinned to the rim when it's off the radar
    const race = ev.drive.race;
    if (race && race.gates[race.next]) {
      const gt = race.gates[race.next];
      let [x, y] = tx(gt.x, gt.z);
      const dx = x - W / 2, dy = y - W / 2, L = Math.hypot(dx, dy), lim = W / 2 - 8 * dpr;
      if (L > lim) { x = W / 2 + (dx / L) * lim; y = W / 2 + (dy / L) * lim; }
      g.fillStyle = '#ff4fa3'; g.beginPath(); g.arc(x, y, 5 * dpr, 0, Math.PI * 2); g.fill();
    }
    // you: an arrow pointing the way you move (or face)
    const yaw = ev.drive.active ? ev.drive.car.yaw : ev.walk.active ? Math.PI - (ev.walk.ctrl?.yaw ?? 0) : head;
    g.translate(W / 2, W / 2);
    g.rotate(ev.walk.active ? 0 : yaw - head);
    g.fillStyle = '#ffd166'; g.strokeStyle = '#141420'; g.lineWidth = 2 * dpr;
    g.beginPath(); g.moveTo(0, -8 * dpr); g.lineTo(6 * dpr, 7 * dpr); g.lineTo(0, 3 * dpr); g.lineTo(-6 * dpr, 7 * dpr); g.closePath();
    g.fill(); g.stroke();
    g.restore();
    // north tick on the rim
    const nx = W / 2 + Math.sin(-head) * (W / 2 - 9 * dpr), ny = W / 2 - Math.cos(-head) * (W / 2 - 9 * dpr);
    g.fillStyle = '#e9edf1'; g.font = `700 ${9 * dpr}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', nx, ny);
  }
}
