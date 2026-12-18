// COMIC PANELS: the intros and outros of jobs and story missions, told the way ZZZ tells its side stories:
// a page of slanted panels that drop in one after another, halftone shading, heavy ink borders, a big speaker
// name and a speech bubble. It sits over the game (which keeps running) and is dismissed by a tap or a key.
//
//   comic([{ who, line, face, tone, sfx }...], { title, kicker }).then(...)
//   face: an emoji or short glyph standing in for the speaker's portrait; tone: accent colour; sfx: a big word

let open = null;

export function comic(panels, { title = '', kicker = '' } = {}) {
  if (open) open.close();
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'comic';
    el.innerHTML = `<div class="comic-page">
      ${title ? `<header><small>${esc(kicker)}</small><b>${esc(title)}</b></header>` : ''}
      <div class="comic-grid n${Math.min(4, panels.length)}">
        ${panels.map((p, i) => `<section class="cp" style="--tone:${p.tone || '#ffd23f'};--d:${i * 0.45}s">
          <div class="cp-art"><span class="cp-face">${p.face || '◆'}</span>${p.sfx ? `<span class="cp-sfx">${esc(p.sfx)}</span>` : ''}</div>
          ${p.who ? `<div class="cp-who">${esc(p.who)}</div>` : ''}
          <div class="cp-say">${esc(p.line)}</div>
        </section>`).join('')}
      </div>
      <footer>TAP TO CONTINUE ▸</footer>
    </div>`;
    document.body.appendChild(el);
    const t0 = performance.now(), need = panels.length * 450 + 250;
    const close = () => {
      if (!el.isConnected) return;
      el.classList.add('out');
      setTimeout(() => el.remove(), 260);
      removeEventListener('keydown', key, true);
      open = null;
      resolve();
    };
    // the first tap while panels are still dropping in shows them all; the next one closes
    const next = () => { if (performance.now() - t0 < need && !el.classList.contains('all')) el.classList.add('all'); else close(); };
    const key = (e) => { if (['Space', 'Enter', 'Escape', 'KeyE'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); next(); } };
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); next(); });
    addEventListener('keydown', key, true);
    open = { close };
  });
}

export const comicOpen = () => !!open;

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
