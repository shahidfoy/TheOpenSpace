import { PAL, SPOT, SFX, halftone, speedLines, dashLines, burst, inkText, inkTextV } from '../art/punkArt.js';

// WHAT IS ON THE BIG SCREENS (wideScreens.js), drawn on whatever canvas it is given: on a thread of its own
// (screenWorker.js), or on the page's where that can't be had. Nothing here may lean on the page or on three.js
export const SCENES = 5, SCENE_S = 6;
const HEADLINES = ['EDEN COLONY HITS 1 MILLION', 'SALVAGE CREWS RETURN FROM LEO', 'MARS FERRY ON TIME TODAY', 'NEW MECH LEAGUE SEASON OPENS', 'SHIBUYA NIGHT MARKET THIS WEEKEND'];
const BG = [PAL.ink, '#2a0b2e', '#06222a', '#2b1405', '#0b1630'];

// which picture a feed shows at the moment t, and its two spot colours
export const sceneAt = (t, phase) => { const n = Math.floor(t / SCENE_S); return { k: (n + phase) % SCENES, acc: SPOT[(n + phase) % SPOT.length], acc2: SPOT[(n + phase + 2) % SPOT.length] }; };

export function paintScreen(x, W, H, t, phase, hour) {
  const { k, acc, acc2 } = sceneAt(t, phase), f = (t % SCENE_S) / SCENE_S;
  const m = Math.min(W, H), tall = H > W * 1.1, cx = W / 2, cy = H / 2;
  // in: a slam (overshoot then settle) over the first quarter second
  const e = Math.min(1, f * SCENE_S / 0.35), slam = e < 1 ? 1 + Math.sin(e * Math.PI) * 0.25 * (1 - e) + (1 - e) * 1.2 : 1;
  x.save();
  x.fillStyle = BG[k]; x.fillRect(0, 0, W, H);
  if (k === 0) { // title smash
    speedLines(x, cx, cy, m * 0.2, Math.hypot(W, H), 70, { col: acc, seed: 3 + Math.floor(t * 8), width: 0.02 });
    burst(x, cx, cy, m * 0.3, m * 0.48, 16, { fill: acc2, seed: 5, line: m * 0.025, squash: tall ? 1.3 : 0.65 });
    x.save(); x.translate(cx, cy); x.scale(slam, slam);
    if (tall) { inkText(x, 'THE OPEN', 0, -m * 0.22, { size: m * 0.2, fill: PAL.paper, maxW: W * 0.9 }); inkText(x, 'SPACE', 0, m * 0.06, { size: m * 0.28, fill: PAL.paper, maxW: W * 0.9 }); }
    else inkText(x, 'THE OPEN SPACE', 0, 0, { size: m * 0.3, fill: PAL.paper, maxW: W * 0.88, rot: -0.05 });
    x.restore();
  } else if (k === 1) { // the clock on halftone
    halftone(x, 0, 0, W, H, { col: acc, cell: m * 0.06, from: 0.05, to: 0.45, dir: t * 0.5 });
    const hh = Math.floor(hour), mm = Math.floor((hour % 1) * 60), str = `${String(hh).padStart(2, '0')}${Math.floor(t * 2) % 2 ? ':' : ' '}${String(mm).padStart(2, '0')}`;
    inkText(x, str, cx, tall ? cy - m * 0.15 : cy - m * 0.05, { size: m * (tall ? 0.36 : 0.48), fill: PAL.paper, maxW: W * 0.86, skew: -0.1, font: 'ui-monospace, monospace' });
    inkText(x, 'SHIBUYA LIVE', cx, tall ? cy + m * 0.35 : H - m * 0.14, { size: m * 0.13, fill: acc2, maxW: W * 0.8 });
  } else if (k === 2) { // a sound effect
    const flash = Math.floor(t * 6) % 2;
    x.fillStyle = flash ? acc : BG[k]; x.fillRect(0, 0, W, H);
    speedLines(x, cx, cy, m * 0.15, Math.hypot(W, H), 90, { col: PAL.ink, seed: 11 + Math.floor(t * 10), width: 0.018 });
    burst(x, cx, cy, m * 0.28, m * 0.46, 13, { fill: flash ? PAL.paper : acc, seed: 9 + Math.floor(t * 3), line: m * 0.03, keyline: m * 0.012 });
    const w = SFX[Math.floor(t / SCENE_S) % SFX.length];
    x.save(); x.translate(cx, cy); x.scale(slam, slam);
    if (tall) inkTextV(x, w, 0, 0, { size: Math.min(W * 0.55, H * 0.7 / [...w].length), fill: PAL.yellow });
    else inkText(x, w, 0, 0, { size: m * 0.46, fill: PAL.yellow, maxW: W * 0.6, rot: -0.08 });
    x.restore();
  } else if (k === 3) { // breaking news: a 速報 burst and a headline strip
    dashLines(x, 0, 0, W, H, 40, { col: '#ffffff22', seed: Math.floor(t * 12) });
    const line = HEADLINES[Math.floor(t / SCENE_S / SCENES) % HEADLINES.length];
    if (tall) {
      burst(x, cx, H * 0.2, m * 0.25, m * 0.4, 12, { fill: PAL.red, seed: 4, line: m * 0.03 });
      inkText(x, '速報', cx, H * 0.2, { size: m * 0.24, fill: PAL.paper, skew: 0 });
      const words = line.split(' ');
      words.forEach((wd, i) => inkText(x, wd, cx, H * 0.42 + i * m * 0.16, { size: m * 0.13, fill: i % 2 ? acc : PAL.paper, maxW: W * 0.9 }));
    } else {
      x.fillStyle = acc; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.3, 0); x.lineTo(W * 0.24, H); x.lineTo(0, H); x.fill();
      burst(x, W * 0.14, cy, m * 0.22, m * 0.36, 12, { fill: PAL.red, seed: 4, line: m * 0.03 });
      inkText(x, '速報', W * 0.14, cy, { size: m * 0.24, fill: PAL.paper, skew: 0 });
      x.save(); x.beginPath(); x.rect(W * 0.3, 0, W * 0.7, H); x.clip();
      x.font = `italic 900 ${m * 0.22}px 'Arial Black', system-ui, sans-serif`;
      const lw = x.measureText(line).width;
      inkText(x, line, W * 0.3 + W * 0.7 - f * (W * 0.7 + lw + 40) + lw / 2 + 20, cy, { size: m * 0.22, fill: PAL.paper });
      x.restore();
    }
  } else { // the planet in halftone
    const r = m * 0.3, px = tall ? cx : W * 0.3, py = tall ? H * 0.32 : cy;
    x.fillStyle = '#1d6fd0'; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
    x.save(); x.beginPath(); x.arc(px, py, r, 0, 6.283); x.clip();
    halftone(x, px - r, py - r, r * 2, r * 2, { col: '#3fc46a', cell: r * 0.12, from: 0.0, to: 0.5, dir: t * 0.6 });
    halftone(x, px - r, py - r, r * 2, r * 2, { col: PAL.ink, cell: r * 0.1, from: 0.0, to: 0.48, dir: 0.4 });
    x.restore();
    x.strokeStyle = PAL.ink; x.lineWidth = m * 0.03; x.beginPath(); x.arc(px, py, r, 0, 6.283); x.stroke();
    x.strokeStyle = acc; x.lineWidth = m * 0.022; x.beginPath(); x.ellipse(px, py, r * 1.5, r * 0.35, -0.3, 0, 6.283); x.stroke();
    if (tall) inkText(x, 'EDEN ORBIT', cx, H * 0.72, { size: m * 0.18, fill: acc, maxW: W * 0.9 });
    else inkText(x, 'EDEN ORBIT', W * 0.7, cy, { size: m * 0.26, fill: acc, maxW: W * 0.5 });
  }
  x.restore();
  // an ink frame and the screen's own line pattern
  x.lineWidth = m * 0.03; x.strokeStyle = PAL.ink; x.strokeRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
}
