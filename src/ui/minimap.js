import { plateauAt } from '../data/plateau.js';
import { ARCADES } from '../data/arcades.js';
import { glyph } from './icons.js';
import { INK, INK2, PAPER, ORANGE, TAN } from './motion.js';

// THE STREET MAP in the corner when you're on the street: heading-up, printed in the interface's three colours. Paper
// streets on ink blocks (the same OpenStreetMap data the city is built from), stations and landmarks as pictograms,
// the way you're sent in orange, and you as the falling chevron with the cone you're looking down. Its frame leans on
// the interface's one line (style.css cuts the canvas to it); pins are held inside that slanted edge.

const R = 135; // metres from the centre to the left and right edges
const TAG = 10; // the name tag covers this much of the lower edge (px): nothing that must be read goes under it
const PAD = 50; // how far you go before the streets are drawn afresh (m)
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;

// the stations of the loaded tiles, one per name, in scene metres, nearest first: [{ name, en, x, z, d }]
export function stationsRound(ev, me) {
  const seen = new Map();
  for (const t of ev.osm.tiles.values()) {
    if (!t.mesh || !t.rail) continue;
    const m = t.mesh, c = Math.cos(m.rotation.y), sn = Math.sin(m.rotation.y);
    for (const st of t.rail.stations) {
      if (!st.name) continue;
      const x = m.position.x + st.x * c + st.z * sn, z = m.position.z - st.x * sn + st.z * c, d = Math.hypot(x - me.x, z - me.z);
      const o = seen.get(st.name);
      if (!o || d < o.d) seen.set(st.name, { name: st.name, en: st.en, x, z, d });
    }
  }
  return [...seen.values()].sort((a, b) => a.d - b.d);
}

// what else there is to know a part of town by, within `far` m: [{ x, z, g: its pictogram, name }]
// (the 109's group stands at the zone's origin: its middle is given)
export function landmarksRound(ev, me, far) {
  const v = ev.camera.position.clone(), out = [];
  const add = (o, g, name, x = 0, z = 0) => { if (!o) return; v.set(x, 0, z).applyMatrix4(o.matrixWorld); if (Math.hypot(v.x - me.x, v.z - me.z) < far) out.push({ x: v.x, z: v.z, g, name }); };
  for (const z of ev.osm.plateau?.zones || []) if (z.state === 'ready') { add(z.dog ||= z.group.getObjectByName('statue-hachiko'), 'gps', 'Hachiko'); add(z.t109 ||= z.group.getObjectByName('tower-109'), 'tower', 'Shibuya 109', -134.9, -7.3); const G = z.arcades ||= z.group.getObjectByName('arcades')?.children || []; G.forEach((a, i) => add(a, 'pad', ARCADES[i]?.name || 'Arcade')); }
  for (const it of ev.osm.landmarks?.items || []) if (it.g) add(it.g, 'tower', it.L?.name || it.L?.id || 'Landmark');
  return out;
}
// a leaning tag with a pictogram, its middle at (x, y); h: half its height
export function leanPin(g, x, y, name, bg, fg, h, px) {
  const t = h * TAN, e = (h * 1.5) / 24;
  g.beginPath(); g.moveTo(x - h + t, y - h); g.lineTo(x + h + t, y - h); g.lineTo(x + h - t, y + h); g.lineTo(x - h - t, y + h); g.closePath();
  g.strokeStyle = fg; g.lineWidth = 2.4 * px; g.stroke(); g.fillStyle = bg; g.fill();
  g.save(); g.translate(x - 12 * e, y - 12 * e); g.scale(e, e); g.fillStyle = fg; g.fill(glyph(name), 'evenodd'); g.restore();
}
// you: the falling chevron, at the canvas's own middle and pointing up it
export function youMark(g, px) {
  g.beginPath(); g.moveTo(0, -10 * px); g.lineTo(8 * px, 8 * px); g.lineTo(0, 3.5 * px); g.lineTo(-8 * px, 8 * px); g.closePath();
  g.strokeStyle = PAPER; g.lineWidth = 5 * px; g.lineJoin = 'miter'; g.stroke();
  g.strokeStyle = INK; g.lineWidth = 2 * px; g.stroke();
  g.fillStyle = ORANGE; g.fill();
}

export class Minimap {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.cols = [];
    this.t = 0;
    this.sts = []; this.marks = []; this.at = -1e9;
  }

  // the roads and buildings round you, north up, on a canvas of their own. (They are most of the map's work, and stand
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
    // buildings first: flat ink blocks. The streets go over them, or a station built across a road swallows it
    g.fillStyle = INK;
    for (const b of ev.osm.collidersNear(me.x, me.z, r * 1.5, this.cols)) { if (b.green) continue; trace(b.poly); g.closePath(); g.fill(); }
    // streets: paper ribbons at their real widths, back lanes a step greyer so the main ones lead the eye
    g.lineCap = 'round'; g.lineJoin = 'round';
    const near = ev.osm.roads(1.5).filter((q) => { const P = q.pts; for (let i = 0; i < P.length; i += 8) if (Math.abs(P[i] - me.x) < r * 1.5 && Math.abs(P[i + 1] - me.z) < r * 1.5) return true; return false; });
    for (const big of [false, true]) {
      g.strokeStyle = big ? PAPER : '#a39d93';
      for (const q of near) if (q.hw >= 2.5 === big) { g.lineWidth = Math.max(1.3 * dpr, q.hw * (big ? 1.7 : 1.5) * k); trace(q.pts); g.stroke(); }
    }
    return M;
  }

  // the stations and landmarks round you, every two seconds (they stand still; the scene's origin moves)
  look(ev, me) {
    const now = performance.now();
    if (now - this.at < 2000 && this.org === ev.origin) return;
    this.at = now; this.org = ev.origin;
    this.sts = stationsRound(ev, me);
    this.marks = landmarksRound(ev, me, 400);
  }

  // what this part of town is called: the surveyed zone, or the nearest station: { name, jp }, or null
  district(ev) {
    const z = plateauAt(ev.info.lat, ev.info.lon), s = this.sts.find((o) => (z ? (o.en || '').toLowerCase().startsWith(z.id) : o.d < 600));
    if (!s && !z) return null;
    const latin = s && (s.en || (CJK.test(s.name) ? '' : s.name));
    return { name: (z?.id || latin || s.name).toUpperCase(), jp: s && CJK.test(s.name) ? s.name : '' };
  }

  draw(dt, ev) {
    this.t += dt;
    if (this.t < 1 / 15) return; // 15 fps is plenty for a map
    this.t = 0;
    const cv = this.cv, dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth || 200, ch = cv.clientHeight || 140;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const g = this.ctx, W = cv.width, H = cv.height, k = W / 2 / R, cx = W / 2, cy = H * 0.58; // (you sit a little low: more of what's ahead)
    // where you are and which way you face (the camera's heading, so up on the map is ahead on screen)
    const me = ev.drive.active ? ev.drive.car.pos : ev.walk.active ? ev.walk.pos : ev.air.active ? ev.air.pos : ev.pos;
    const d = ev.camera.getWorldDirection(this._d || (this._d = ev.camera.position.clone()));
    const head = Math.atan2(d.x, -d.z);
    const cs = Math.cos(-head), sn = Math.sin(-head);
    const tx = (x, z) => { const a = (x - me.x) * k, b = (z - me.z) * k; return [cx + a * cs - b * sn, cy + a * sn + b * cs]; };
    this.look(ev, me);

    g.fillStyle = INK2; g.fillRect(0, 0, W, H);
    // the streets and blocks: a picture of the ground round you, turned and slid under the chevron
    const M = this.ground(ev, me, k, dpr);
    g.save();
    g.translate(cx, cy); g.rotate(-head); g.translate((M.x - me.x) * k, (M.z - me.z) * k);
    g.drawImage(M.cv, -M.cv.width / 2, -M.cv.height / 2);
    g.restore();
    // the cone you're looking down
    g.fillStyle = 'rgba(255,90,31,0.3)';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - H * 0.3, cy - H * 0.7); g.lineTo(cx + H * 0.3, cy - H * 0.7); g.closePath(); g.fill();
    // traffic: small ink ticks on the paper
    g.fillStyle = INK;
    for (const c of ev.life?.cars || []) {
      if (!c.live) continue;
      const [x, y] = tx(c.pos.x, c.pos.z);
      g.fillRect(x - 1.5 * dpr, y - 1.5 * dpr, 3 * dpr, 3 * dpr);
    }
    // the GPS route: an orange line along the streets, cased in ink so it holds on the paper
    if (ev.gps?.path) {
      const P = ev.gps.path;
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < P.length; i += 2) { const [x, y] = tx(P[i], P[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.strokeStyle = INK; g.lineWidth = 7 * dpr; g.stroke();
      g.strokeStyle = ORANGE; g.lineWidth = 4 * dpr; g.stroke();
    }
    // a pin: a leaning tag with a pictogram. hold: kept on the edge when it's off the map (else simply not drawn)
    const pin = (px, pz, name, hold, bg = PAPER, fg = INK, s = 8) => {
      let [x, y] = tx(px, pz), dx = x - cx, dy = y - cy;
      const m = (s + 4) * dpr, top = cy - m, bot = H - TAG * dpr - cy - m, side = W / 2 - (H / 2) * TAN - m;
      // (along the slanted side the edge moves with the height: measured from the leaning middle line)
      const lean = -(y - H / 2) * TAN, q = Math.max(Math.abs(dx - lean) / side, dy < 0 ? -dy / top : dy / bot);
      if (q > 1) { if (!hold) return; dx /= q; dy /= q; x = cx + dx; y = cy + dy; }
      leanPin(g, x, y, name, bg, fg, s * dpr, dpr);
    };
    for (const o of this.marks) pin(o.x, o.z, o.g, false);
    for (const o of this.sts.slice(0, 3)) pin(o.x, o.z, 'train', false);
    for (const h of ev.career?.homes() || []) if (h.d < 4000) pin(h.x, h.z, 'home', h.d < 900);
    for (const c of ev.fight?.markers() || []) if (!c.job) pin(c.x, c.z, 'fist', c.fight, c.fight ? ORANGE : INK, c.fight ? INK : PAPER); // street crews
    if (ev.gps?.target) pin(ev.gps.target.x, ev.gps.target.z, 'chev', true, ORANGE, INK, 9);
    const race = ev.drive.race, gt = race?.gates[race.next];
    if (gt) pin(gt.x, gt.z, 'flag', true, ORANGE, INK, 9);
    // you: the falling chevron turned to point the way you go
    const yaw = ev.drive.active ? ev.drive.car.yaw : head;
    g.save();
    g.translate(cx, cy); g.rotate(ev.walk.active ? 0 : yaw - head);
    youMark(g, dpr);
    g.restore();
    // north: a letter that runs round the edge
    const ux = Math.sin(-head), uy = -Math.cos(-head), f = Math.min((W / 2 - (H / 2) * TAN - 10 * dpr) / Math.max(1e-3, Math.abs(ux)), (uy < 0 ? cy : H - TAG * dpr - cy) - 10 * dpr > 0 ? ((uy < 0 ? cy : H - TAG * dpr - cy) - 10 * dpr) / Math.max(1e-3, Math.abs(uy)) : 1e9);
    g.font = `700 ${11 * dpr}px 'Chakra Petch', sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.strokeStyle = INK; g.lineWidth = 4 * dpr; g.strokeText('N', cx + ux * f, cy + uy * f);
    g.fillStyle = PAPER; g.fillText('N', cx + ux * f, cy + uy * f);
  }
}
