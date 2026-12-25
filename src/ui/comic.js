import './fight.css';
import { studio, MOODS } from '../render/art/portrait.js';
import { reduced } from './motion.js';

// DIALOGUE PAGES: the intros and outros of jobs and story missions. The street stops where it was, drained and broken
// into print dots; torn strips of poster drop over it, all leaning on the one falling line, and in each stands whoever
// is talking: the game's own characters, posed and drawn from their models (render/art/portrait.js), never an emoji.
// It sits over the game (which keeps running) and is dismissed by a tap or a key.
//
//   comic([{ who, line, face, tone, sfx, mood }...], { title, kicker }).then(...)
//   mood: calm, grin, sharp or shock (guessed from the line if there is none); sfx: a big word

let open = null;
const TINT = ['orange', 'ink', 'paper', 'orange'];

export function comic(panels, { title = '', kicker = '' } = {}) {
  if (open) open.close();
  return new Promise((resolve) => {
    const el = document.createElement('div'), n = Math.min(4, panels.length), moods = moodsOf(panels);
    el.className = `rx n${n}`;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title || kicker || 'Dialogue');
    el.innerHTML = `<canvas class="rx-bg"></canvas>
      <div class="rx-row">${panels.map((p, i) => `<section class="rx-p ${TINT[i % 4]}${i % 2 ? ' odd' : ''}" style="--i:${i}">
          <i class="rx-shade" style="clip-path:${torn(i + 9)}"></i><i class="rx-tint" style="clip-path:${torn(i + 1)}"></i>
          <div class="rx-who"></div>
          ${p.sfx ? `<span class="rx-sfx" aria-hidden="true">${esc(p.sfx)}</span>` : ''}
          <div class="rx-say">${p.who ? `<b>${esc(p.who)}</b>` : ''}<p>${esc(p.line)}</p></div>
        </section>`).join('')}</div>
      ${title ? `<header class="rx-t"><small>${esc(kicker)}</small><b>${esc(title)}</b></header>` : ''}
      <footer class="rx-go">${matchMedia('(pointer: coarse)').matches ? 'TAP' : 'SPACE'}<i></i></footer>`;
    document.body.appendChild(el);
    freeze(el.querySelector('.rx-bg'));
    // the pictures: at hand for the cast, a few frames later for you the first time
    el.querySelectorAll('.rx-who').forEach((box, i) => studio.speaker(panels[i].who, moods[i]).then((u) => {
      if (!u) { box.remove(); return; }
      const im = new Image(); im.alt = ''; im.decoding = 'async';
      im.onload = () => box.classList.add('in'); im.onerror = () => box.remove(); im.src = u;
      box.appendChild(im);
    }));
    const t0 = performance.now(), need = reduced() ? 100 : panels.length * 70 + 400;
    const close = () => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 160);
      removeEventListener('keydown', key, true);
      open = null;
      resolve();
    };
    // the first tap while the strips are still dropping in shows them all; the next one closes
    const next = () => { if (performance.now() - t0 < need && !el.classList.contains('all')) el.classList.add('all'); else close(); };
    const key = (e) => { if (['Space', 'Enter', 'Escape', 'KeyE'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) next(); } };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); next(); });
    addEventListener('keydown', key, true);
    open = { close };
  });
}

export const comicOpen = () => !!open;

// how each line is said. The same person twice running never wears the same face twice
function moodsOf(panels) {
  const out = [];
  panels.forEach((p, i) => {
    const s = p.line || '';
    let m = p.mood || (/😏|😎/u.test(p.face || '') ? 'grin' : /still haven't|mental|every crash|\?!/i.test(s) ? 'shock'
      : /sword|bats|knives|police|trouble|shaking|glint|snatch|asked nicely|toll|charging|leaning on/i.test(s) ? 'sharp' : /!|famous|clean|on the house|scary part|croissant/i.test(s) ? 'grin' : 'calm');
    if (i && panels[i - 1].who === p.who && out[i - 1] === m) m = MOODS[(MOODS.indexOf(m) + (m === 'calm' ? 2 : 1)) % 4];
    out.push(m);
  });
  return out;
}

// a strip torn off a poster: straight along the top, ragged down both sides (the lean comes from the CSS)
function torn(seed) {
  let s = seed * 7919;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647), pts = [];
  for (let i = 0; i <= 22; i++) pts.push(`${(100 - R() * R() * 5).toFixed(2)}% ${((i / 22) * 100).toFixed(2)}%`);
  for (let i = 22; i >= 0; i--) pts.push(`${(R() * R() * 5).toFixed(2)}% ${((i / 22) * 100).toFixed(2)}%`);
  return `polygon(${pts.join(',')})`;
}

// the street as it was a moment ago, as print: taken off the game's canvas straight after it has drawn a frame
function freeze(c) {
  setTimeout(() => requestAnimationFrame(() => {
    const src = studio.app?.renderer?.domElement;
    if (!src?.width || !c.isConnected) return;
    const w = Math.min(960, Math.round(innerWidth * 0.75)), h = Math.round((w * src.height) / src.width), cell = 6, nx = Math.ceil(w / cell), ny = Math.ceil(h / cell);
    c.width = w; c.height = h;
    const g = c.getContext('2d'), t = document.createElement('canvas'); t.width = nx; t.height = ny;
    const q = t.getContext('2d', { willReadFrequently: true });
    q.drawImage(src, 0, 0, nx, ny); g.drawImage(src, 0, 0, w, h);
    const d = q.getImageData(0, 0, nx, ny).data;
    g.fillStyle = '#121016'; g.beginPath();
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = (y * nx + x) * 4, L = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255, r = cell * 0.72 * Math.sqrt(Math.max(0, 0.95 - L * 1.15));
      if (r < 0.5) continue;
      const px = (x + (y % 2) * 0.5) * cell, py = y * cell; g.moveTo(px + r, py); g.arc(px, py, r, 0, 6.3);
    }
    g.fill();
    c.classList.add('in');
  }), 0);
}

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
