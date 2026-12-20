import * as THREE from 'three';

// THE SCRAMBLE'S WIDE SCREENS: the game's own animated graphics for the landscape video screens round the crossing
// (no real adverts, brands or broadcasts): bold title cards, a live clock, the home planet, a scrolling headline
// ticker and colour sweeps. A feed is one canvas redrawn 12 times a second; each screen shows a feed, and two feeds
// running out of step keep neighbouring screens from showing the same thing.
const W = 768, H = 288, SCENES = 5, SCENE_S = 6;
const PALETTES = [['#0b1630', '#c6ff3d'], ['#2a0b2e', '#ff4f9a'], ['#06222a', '#3de1ff'], ['#2b1405', '#ffb33d'], ['#101010', '#ffffff']];
const HEADLINES = ['EDEN COLONY HITS 1 MILLION', 'SALVAGE CREWS RETURN FROM LEO', 'MARS FERRY ON TIME TODAY', 'NEW MECH LEAGUE SEASON OPENS', 'SHIBUYA NIGHT MARKET THIS WEEKEND'];
export const WIDE_ASPECT = W / H;

export class WideFeed {
  constructor(phase = 0) {
    this.c = document.createElement('canvas');
    this.c.width = W; this.c.height = H;
    this.x = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: true, side: THREE.DoubleSide });
    this.mat.name = 'plateau-screen';
    this.t = phase * SCENE_S * 2.5; this.acc = 1;
  }
  update(dt, hour = 12) {
    this.t += dt; this.acc += dt;
    if (this.acc < 1 / 12) return;
    this.acc = 0;
    const { x } = this, t = this.t, k = Math.floor(t / SCENE_S) % SCENES, f = (t % SCENE_S) / SCENE_S;
    const [bg, ac] = PALETTES[k];
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.save();
    x.globalAlpha = 0.16; x.fillStyle = ac;
    for (let i = -4; i < 16; i++) { const o = ((t * 70) % 90) + i * 90; x.beginPath(); x.moveTo(o, 0); x.lineTo(o + 40, 0); x.lineTo(o + 40 - H * 0.6, H); x.lineTo(o - H * 0.6, H); x.fill(); }
    x.globalAlpha = 1;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    const ease = Math.min(1, f * 4), slide = (1 - ease) * W;
    if (k === 0) { // title card
      x.fillStyle = ac; x.font = 'italic 900 104px system-ui, sans-serif';
      x.fillText('THE OPEN SPACE', W / 2 - slide, H / 2 - 10);
      x.fillRect(80, H - 52, (W - 160) * f, 10);
    } else if (k === 1) { // the clock
      const hh = Math.floor(hour), mm = Math.floor((hour % 1) * 60);
      x.fillStyle = ac; x.font = '900 140px ui-monospace, monospace';
      x.fillText(`${String(hh).padStart(2, '0')}${Math.floor(t * 2) % 2 ? ':' : ' '}${String(mm).padStart(2, '0')}`, W * 0.38, H / 2);
      x.fillStyle = '#ffffff'; x.font = 'italic 800 46px system-ui, sans-serif';
      x.fillText('SHIBUYA', W * 0.8 + slide, H / 2 - 30); x.fillText('LIVE', W * 0.8 + slide, H / 2 + 30);
    } else if (k === 2) { // the planet
      const r = 96, cx = W * 0.3;
      x.fillStyle = '#1d6fd0'; x.beginPath(); x.arc(cx, H / 2, r, 0, 6.283); x.fill();
      x.fillStyle = '#3fc46a';
      for (let i = 0; i < 5; i++) { const a = t * 0.6 + i * 1.3, px = cx + Math.sin(a) * r * 0.7; if (Math.cos(a) > 0) { x.beginPath(); x.ellipse(px, H / 2 - 50 + i * 24, 26 * Math.cos(a), 15, 0, 0, 6.283); x.fill(); } }
      x.strokeStyle = ac; x.lineWidth = 5; x.beginPath(); x.ellipse(cx, H / 2, 150, 34, -0.3, 0, 6.283); x.stroke();
      x.fillStyle = ac; x.font = 'italic 900 70px system-ui, sans-serif'; x.fillText('EDEN ORBIT', W * 0.7 + slide * 0.5, H / 2);
    } else if (k === 3) { // headlines
      x.fillStyle = ac; x.fillRect(0, 0, 170, H);
      x.fillStyle = bg; x.font = '900 64px system-ui, sans-serif'; x.fillText('NEWS', 85, H / 2);
      x.fillStyle = '#ffffff'; x.font = '800 54px system-ui, sans-serif'; x.textAlign = 'left';
      const line = HEADLINES[Math.floor(t / SCENE_S / SCENES) % HEADLINES.length];
      x.save(); x.beginPath(); x.rect(180, 0, W - 180, H); x.clip();
      x.fillText(line, 200 + W - (f * (W + x.measureText(line).width + 40)), H / 2);
      x.restore();
    } else { // colour sweep
      const g = x.createLinearGradient(0, 0, W, 0);
      for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(t * 40 + i * 60) % 360}, 90%, 55%)`);
      x.fillStyle = g; x.globalAlpha = 0.9; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
      x.fillStyle = '#ffffff'; x.font = 'italic 900 120px system-ui, sans-serif'; x.fillText('シブヤ', W / 2 + slide, H / 2);
    }
    x.restore();
    x.fillStyle = 'rgba(0,0,0,0.14)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
    this.tex.needsUpdate = true;
  }
}
