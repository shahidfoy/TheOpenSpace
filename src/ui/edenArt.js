// Preview art for the navigation table: each destination painted on a canvas (no downloads), in the table's
// holographic style. drawArt(canvas, key) paints the destination's `art` key.

const rngOf = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

function sky(g, w, h, top, mid, bot) {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, top); gr.addColorStop(0.6, mid); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
}
function stars(g, w, h, n, r) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.7})`; g.fillRect(r() * w, r() * h * 0.8, r() < 0.9 ? 1 : 2, r() < 0.9 ? 1 : 2); }
}
function planet(g, x, y, rad, c0, c1, rim) {
  const gr = g.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.1, x, y, rad);
  gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
  if (rim) { g.strokeStyle = rim; g.lineWidth = 3; g.shadowColor = rim; g.shadowBlur = 20; g.beginPath(); g.arc(x, y, rad, 0, 7); g.stroke(); g.shadowBlur = 0; }
}

// a night street of towers lit with signs, a crossing in front (Shibuya, NYC, Singapore get their own touches)
function city(g, w, h, r, opt) {
  sky(g, w, h, opt.top, opt.mid, opt.bot);
  stars(g, w, h, 60, r);
  // far skyline
  for (let x = -20; x < w; x += 18 + r() * 24) {
    const bh = h * (0.25 + r() * 0.35);
    g.fillStyle = opt.far; g.fillRect(x, h * 0.72 - bh, 22 + r() * 20, bh);
  }
  // near towers with windows and signs
  const signs = opt.signs;
  for (const side of [0, 1]) for (let i = 0; i < 5; i++) {
    const bw = 60 + r() * 50, x = side ? w - (i + 1) * (bw * 0.75) - r() * 10 : i * bw * 0.75 + r() * 10 - 20;
    const top = h * (0.05 + r() * 0.3) + i * 18;
    g.fillStyle = opt.near; g.fillRect(x, top, bw, h - top);
    for (let y = top + 10; y < h * 0.8; y += 12) for (let xx = x + 6; xx < x + bw - 6; xx += 10) {
      if (r() < 0.45) { g.fillStyle = r() < 0.7 ? 'rgba(255,220,160,0.55)' : 'rgba(160,220,255,0.5)'; g.fillRect(xx, y, 5, 6); }
    }
    if (signs && r() < 0.85) {
      const c = signs[(r() * signs.length) | 0], sy = top + 20 + r() * 80, sw = 14 + r() * 16, sh2 = 50 + r() * 70;
      g.shadowColor = c; g.shadowBlur = 18; g.fillStyle = c;
      if (r() < 0.6) g.fillRect(side ? x + 4 : x + bw - sw - 4, sy, sw, sh2); else g.fillRect(x + 8, sy, bw - 16, 18);
      g.shadowBlur = 0;
    }
  }
  // the street and crossing
  const gy = h * 0.78;
  g.fillStyle = '#121620'; g.fillRect(0, gy, w, h - gy);
  if (opt.scramble) {
    g.fillStyle = 'rgba(240,240,235,0.85)';
    for (let i = 0; i < 18; i++) { const x = 40 + i * (w - 80) / 18; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 18, h); g.lineTo(w / 2 + (x - w / 2) * 0.35 + 6, gy + 6); g.lineTo(w / 2 + (x - w / 2) * 0.35, gy + 6); g.fill(); }
  }
  // reflections and people
  const rg = g.createLinearGradient(0, gy, 0, h); rg.addColorStop(0, 'rgba(255,90,180,0.18)'); rg.addColorStop(1, 'rgba(80,200,255,0.05)');
  g.fillStyle = rg; g.fillRect(0, gy, w, h - gy);
  for (let i = 0; i < 70; i++) {
    const x = r() * w, y = gy + 8 + r() * (h - gy - 10), s = 0.5 + (y - gy) / (h - gy) * 1.2;
    g.fillStyle = `rgba(10,12,18,${0.7 + r() * 0.3})`; g.fillRect(x, y - 14 * s, 4 * s, 14 * s); g.beginPath(); g.arc(x + 2 * s, y - 16 * s, 2.2 * s, 0, 7); g.fill();
  }
}

const ART = {
  shibuya: (g, w, h, r) => city(g, w, h, r, { top: '#120a2a', mid: '#3a1650', bot: '#ff5fa8', far: '#2a1a40', near: '#14101e', signs: ['#ff3d8b', '#3fe0ff', '#ffd23f', '#b46bff', '#ff8a3d'], scramble: true }),
  nyc: (g, w, h, r) => city(g, w, h, r, { top: '#0a1430', mid: '#28406a', bot: '#ffb070', far: '#1c2840', near: '#101520', signs: ['#ffd23f', '#ff4040', '#3fe0ff'] }),
  singapore: (g, w, h, r) => {
    city(g, w, h, r, { top: '#071a2a', mid: '#13485a', bot: '#ff8a5a', far: '#173040', near: '#0d1a24', signs: ['#3fe0ff', '#ff4fa3'] });
    // the three towers and the sky park
    g.fillStyle = '#1a2a38'; for (const x of [0.38, 0.5, 0.62]) g.fillRect(w * x - 16, h * 0.18, 32, h * 0.6);
    g.fillStyle = '#2a4050'; g.fillRect(w * 0.33, h * 0.15, w * 0.36, 14);
    g.fillStyle = 'rgba(30,90,120,0.8)'; g.fillRect(0, h * 0.78, w, h * 0.22);
  },
  earth: (g, w, h, r) => {
    sky(g, w, h, '#02040c', '#06102a', '#0a1a3a'); stars(g, w, h, 160, r);
    planet(g, w * 0.5, h * 1.35, h * 1.1, '#4aa0ff', '#0a2a60', '#9fe0ff');
    g.fillStyle = 'rgba(80,160,90,0.5)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w * (0.2 + r() * 0.6), h * (0.55 + r() * 0.3), 40 + r() * 60, 12 + r() * 20, r(), 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(w * r(), h * (0.45 + r() * 0.5), 30 + r() * 70, 5 + r() * 8, 0, 0, 7); g.fill(); }
  },
  holo: (g, w, h, r) => {
    sky(g, w, h, '#4a8ad8', '#bfe0ff', '#e8f4ff');
    g.strokeStyle = 'rgba(63,216,255,0.6)'; g.lineWidth = 1.5;
    for (let i = -20; i < 20; i++) { g.beginPath(); g.moveTo(w / 2 + i * 12, h * 0.62); g.lineTo(w / 2 + i * 70, h); g.stroke(); }
    for (let k = 0; k < 8; k++) { const y = h * 0.62 + Math.pow(k / 8, 1.8) * h * 0.38; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 9; i++) { const x = r() * w, bh = 40 + r() * 120; g.fillStyle = 'rgba(140,150,165,0.9)'; g.fillRect(x, h * 0.62 - bh, 30 + r() * 40, bh); }
  },
  moon: (g, w, h, r) => {
    sky(g, w, h, '#000', '#03050a', '#0a0c12'); stars(g, w, h, 200, r);
    planet(g, w * 0.78, h * 0.25, 34, '#6ab4ff', '#123a7a', '#a0d8ff');
    g.fillStyle = '#8a8c90'; g.beginPath(); g.moveTo(0, h * 0.7); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.68 + Math.sin(x * 0.02) * 10 + r() * 6); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(40,40,44,0.6)'; g.lineWidth = 2; g.beginPath(); g.ellipse(r() * w, h * (0.75 + r() * 0.22), 10 + r() * 40, 3 + r() * 8, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#c9ccd2'; g.fillRect(w * 0.25, h * 0.6, 70, 24); g.beginPath(); g.arc(w * 0.25 + 35, h * 0.6, 26, Math.PI, 0); g.fill();
  },
  mars: (g, w, h, r) => {
    sky(g, w, h, '#2a1208', '#8a4a2a', '#d9925a');
    g.fillStyle = '#7a3418'; g.beginPath(); g.moveTo(0, h * 0.55); for (let x = 0; x <= w; x += 30) g.lineTo(x, h * 0.5 + Math.sin(x * 0.01) * 30 + r() * 20); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#a24a22'; g.beginPath(); g.moveTo(0, h * 0.72); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.7 + Math.sin(x * 0.03) * 12); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    planet(g, w * 0.2, h * 0.2, 10, '#e0d8c8', '#807060');
  },
  alien: (g, w, h, r) => {
    sky(g, w, h, '#0a0420', '#2a0c50', '#6a2aa0'); stars(g, w, h, 120, r);
    planet(g, w * 0.7, h * 0.3, 70, '#e08aff', '#3a0a6a', '#ff9af0');
    g.strokeStyle = 'rgba(255,200,255,0.5)'; g.lineWidth = 4; g.beginPath(); g.ellipse(w * 0.7, h * 0.3, 120, 18, -0.3, 0, 7); g.stroke();
    g.fillStyle = '#1a0830'; g.beginPath(); g.moveTo(0, h * 0.8); for (let x = 0; x <= w; x += 25) g.lineTo(x, h * 0.76 + r() * 30); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    for (let i = 0; i < 14; i++) { const x = r() * w, y = h * (0.8 + r() * 0.15); g.shadowColor = '#7dffda'; g.shadowBlur = 12; g.fillStyle = '#7dffda'; g.beginPath(); g.arc(x, y - 20, 4, 0, 7); g.fill(); g.fillRect(x - 1, y - 20, 2, 20); g.shadowBlur = 0; }
  },
  deep: (g, w, h, r) => {
    sky(g, w, h, '#000', '#02030a', '#05040f');
    for (let i = 0; i < 6; i++) { const gr = g.createRadialGradient(w * r(), h * r(), 0, w * 0.5, h * 0.5, w * 0.5); gr.addColorStop(0, `hsla(${200 + r() * 120},80%,55%,0.35)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    stars(g, w, h, 260, r);
    g.strokeStyle = 'rgba(160,190,255,0.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(w * 0.15, h * 0.7); g.lineTo(w * 0.35, h * 0.5); g.stroke();
  },
};

export function drawArt(cv, key, seed = 7) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height, r = rngOf(seed * 31 + 7);
  (ART[key] || ART.earth)(g, w, h, r);
  // holo finish: scan lines and an edge glow
  g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,10,20,0.55)');
  g.fillStyle = v; g.fillRect(0, 0, w, h);
}
