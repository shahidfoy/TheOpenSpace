// The game's logo, drawn as shapes (no font needed): three emblems and the wordmark that goes with each.
export const INK = '#121016', PAPER = '#f7f2e6', ORANGE = '#ff5a1f', PINK = '#ff9fc4', NIGHT = '#241a4d';
const L = { // letters on a 100-high grid
  T: [72, 'M0 0H72L68 27H50V100H22V27H0Z'], H: [74, 'M0 0H28V36H46V0H74V100H46V63H28V100H0Z'],
  E: [66, 'M0 0H66L61 26H28V38H57V61H28V74H66V100H0Z'], O: [76, 'M15 0H61L76 15V85L61 100H15L0 85V15ZM28 27V73H48V27Z'],
  P: [74, 'M0 0H60L74 14V54L60 68H28V100H0ZM28 25V44H46V25Z'], N: [77, 'M0 0H27L49 45V0H77V100H50L28 55V100H0Z'],
  S: [74, 'M14 0H73L67 26H28V37H60L74 51V86L60 100H0L6 74H46V63H14L0 49V14Z'],
  A: [76, 'M14 0H62L76 14V100H48V76H28V100H0V14ZM28 26V52H48V26Z'], C: [70, 'M14 0H70L64 28H28V72H70V100H14L0 86V14Z'],
};
const word = (w, gap = 7) => { let x = 0, s = ''; for (const c of w) { if (L[c]) { s += `<path transform="translate(${x} 0)" d="${L[c][1]}"/>`; x += L[c][0] + gap; } else x += 88 + gap; } return [s, x - gap]; };
const sticker = (g, { off = 9, edge = 13, fill = PAPER, shade = ORANGE } = {}) => `<g fill-rule="evenodd" stroke-linejoin="miter" stroke-miterlimit="3">
  <g transform="translate(${off} ${off * 0.9})" fill="${INK}" stroke="${INK}" stroke-width="${edge * 2}">${g}</g><g fill="${INK}" stroke="${INK}" stroke-width="${edge * 2}">${g}</g>
  <g transform="translate(${off} ${off * 0.9})" fill="${shade}">${g}</g><g fill="${fill}">${g}</g></g>`;

// ---- emblems, each about the middle of a circle of 100
const petal = 'M0 -8C-40 -34 -42 -78 -17 -96L0 -80L17 -96C42 -78 40 -34 0 -8Z';
const arc = (rx, ry, sweep, e = 0.05) => { const c = Math.cos(e) * rx, s = Math.sin(e) * ry * (sweep ? 1 : -1); return `M${-c} ${s}A${rx} ${ry} 0 1 ${sweep} ${c} ${s}`; }; // (a little over half, so that the two halves meet without a seam)
const ringed = (body, { rx = 142, ry = 38, tilt = -22, col = ORANGE, w = 15, moon = PAPER } = {}) => {
  const half = (sw) => `<g fill="none" transform="rotate(${tilt})"><path d="${arc(rx, ry, sw)}" stroke="${INK}" stroke-width="${w + 15}"/><path d="${arc(rx, ry, sw, 0.12)}" stroke="${col}" stroke-width="${w}"/></g>`;
  return `${half(1)}${body}${half(0)}<g transform="rotate(${tilt}) translate(${rx * 0.86} ${ry * 0.51})"><circle r="17" fill="${INK}"/><circle r="10.5" fill="${moon}"/></g>`;
};
const blossomBody = () => { const five = (f) => [0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a})">${f}</g>`).join('');
  return `<g fill="${INK}" stroke="${INK}" stroke-width="17" stroke-linejoin="round">${five(`<path d="${petal}"/>`)}</g>${five(`<path d="${petal}" fill="url(#petal)"/><path d="M0 -14C16 -36 26 -62 17 -96C42 -78 40 -34 0 -8Z" fill="#ff7fb0" opacity=".55"/>`)}
   ${five(`<path d="M0 -10V-42" stroke="#c2275f" stroke-width="5" stroke-linecap="round"/><circle cy="-46" r="6" fill="${ORANGE}"/>`)}<path d="M0 -21L5.5 -6.5L20 -6.5L8.5 3L13 18L0 9L-13 18L-8.5 3L-20 -6.5L-5.5 -6.5Z" fill="${PAPER}" stroke="${INK}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>`; };
export const blossom = () => ringed(blossomBody(), {});
const bigO = `<g transform="translate(-60 -86) scale(1.62 1.72)"><path d="${L.O[1]}"/></g>`;
export const orbitO = (ring = '#35d6ff') => ringed(`<g transform="skewX(-10)">${sticker(bigO, { off: 14, edge: 9 })}</g>`, { rx: 146, ry: 36, tilt: -24, col: ring, w: 16, moon: PAPER });
const sides = (f) => `${f}<g transform="scale(-1 1)">${f}</g>`;
export const fox = () => { // Ember's face, head on
  const head = 'M0 -44C14 -48 26 -52 36 -62L62 -122C76 -98 84 -64 82 -34C96 -14 104 8 108 30L84 28L88 48L62 46C46 66 24 88 0 100Z';
  return `<g fill="${INK}" stroke="${INK}" stroke-width="20" stroke-linejoin="round">${sides(`<path d="${head}"/>`)}</g><path d="M-2 -42H2V97H-2Z" fill="${PAPER}"/>${sides(`<path d="${head}" fill="${PAPER}"/>`)}
   ${sides(`<path d="M46 -54L62 -98C70 -76 73 -56 70 -36C62 -46 55 -51 46 -54Z" fill="#d81e34"/><path d="M62 -122C70 -108 75 -94 78 -78L57 -88L48 -88Z" fill="#d81e34"/>
    <path d="M108 30L84 28L88 48L62 46C46 66 24 88 0 100V84C26 72 44 52 52 30C70 26 84 14 90 -4C98 8 104 18 108 30Z" fill="#cfc4dd"/>
    <path d="M16 14C26 -8 48 -18 72 -20C68 0 50 18 30 20C24 20 20 18 16 14Z" fill="${INK}"/><path d="M30 9C36 -4 48 -10 61 -11C57 1 46 11 34 13Z" fill="#ff2f45"/><path d="M45 -9C48 -4 47 5 43 9C40 4 41 -4 45 -9Z" fill="${INK}"/><circle cx="51" cy="-5" r="3.4" fill="${PAPER}"/>
    <path d="M12 -30C20 -34 32 -36 44 -34C34 -28 22 -25 12 -24Z" fill="#d81e34"/><path d="M56 32L78 26L58 40ZM52 45L70 43L52 52Z" fill="#d81e34"/>`)}
   <circle cy="-24" r="9" fill="none" stroke="#d81e34" stroke-width="5"/><path d="M0 -11L5 -3L0 9L-5 -3Z" fill="#d81e34"/><path d="M-13 66C-8 60 8 60 13 66C10 76 4 80 0 82C-4 80 -10 76 -13 66Z" fill="${INK}"/>`; };
export const MARKS = { blossom, orbitO, fox };
export const DEFS = `<defs><linearGradient id="petal" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff8dba"/><stop offset=".55" stop-color="#ffd3e4"/><stop offset="1" stop-color="#fff6f8"/></linearGradient>
 <radialGradient id="night" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#4b3aa8"/><stop offset=".55" stop-color="#261b5c"/><stop offset="1" stop-color="#120d2b"/></radialGradient>
 <radialGradient id="hot" cx=".5" cy=".4" r=".8"><stop offset="0" stop-color="#ff7a36"/><stop offset="1" stop-color="#f0440c"/></radialGradient><pattern id="dots" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="6" cy="6" r="4.2" fill="#fff"/></pattern>
 <linearGradient id="fade" x1="0" y1="1" x2="1" y2="0"><stop offset=".1" stop-color="#fff"/><stop offset=".55" stop-color="#000"/></linearGradient><mask id="m"><rect width="512" height="512" fill="url(#fade)"/></mask></defs>`;
const star = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0 -10L2 -2L10 0L2 2L0 10L-2 2L-10 0L-2 -2Z" fill="${PAPER}"/>`;
const sky = `<rect width="512" height="512" fill="url(#night)"/><rect width="512" height="512" fill="url(#dots)" opacity=".1" mask="url(#m)"/>${star(78, 92, 1.7)}${star(438, 118, 1)}${star(424, 428, 1.8)}${star(98, 420, 0.9)}`;
export const icon = (k, size = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${DEFS}${
  k === 'orbitO' ? `<rect width="512" height="512" fill="url(#hot)"/><rect width="512" height="512" fill="url(#dots)" opacity=".16" mask="url(#m)"/><g transform="translate(254 256) scale(1.48)">${orbitO(PAPER).replaceAll(`<g transform="translate(14 12.6)" fill="${ORANGE}"`, `<g transform="translate(14 12.6)" fill="#35d6ff"`)}</g>`
  : k === 'fox' ? `${sky}<circle cx="256" cy="246" r="192" fill="${ORANGE}"/><circle cx="256" cy="246" r="192" fill="url(#dots)" opacity=".18" mask="url(#m)"/><g transform="translate(256 278) scale(1.88)">${fox()}</g>`
  : `${sky}<g transform="translate(256 262) scale(1.55)">${blossom()}</g>`}</svg>`;
// the wordmark: THE, small; OPEN with the emblem for its O; SPACE. Returned as a group with its size, to be set anywhere
export function wordmark(k = 'blossom') {
  const plain = k === 'orbitO', [the, tw] = word('THE', 8), [open, ow] = word(plain ? 'OPEN' : '_PEN'), [space, sw] = word('SPACE');
  const X = 40, g = `<g transform="translate(${X + (k === 'fox' ? 122 : 74)} 0) scale(.42)">${the}</g><g transform="translate(${X + 26} 58)">${open}</g><g transform="translate(${X} 170)">${space}</g>`;
  // (the O's own ring: half of it behind the letters, half before them, as in the emblem)
  const cut = (sw, e) => (sw ? arc(84, 21, 1, e) : `M${-84 * Math.cos(e)} ${-21 * Math.sin(e)}A84 21 0 0 0 72 10.8`); // (the near half ends at the moon)
  const at = `translate(${X + 64} 108) skewX(12) rotate(-24)`, ring = (sw) => `<g transform="${at}" fill="none"><path d="${cut(sw, 0.05)}" stroke="${INK}" stroke-width="19"/><path d="${cut(sw, 0.12)}" stroke="#35d6ff" stroke-width="10"/></g>`;
  const moon = `<g transform="${at} translate(72 11)"><circle r="11.5" fill="${INK}"/><circle r="7" fill="${PAPER}"/></g>`;
  const mark = { blossom: `<g transform="translate(${X + 56} 106) skewX(12) scale(.66)">${blossom()}</g>`, fox: `<g transform="translate(${X + 60} 108) skewX(12) scale(.63)">${fox()}</g>`, orbitO: ring(0) + moon }[k];
  return { w: X + sw + 46, h: 316, svg: `<g transform="translate(66 16) skewX(-12)">${plain ? ring(1) : ''}${sticker(g)}${mark}</g>` };
}
export const logoSvg = (k, width = 1600) => { const m = wordmark(k); return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${Math.round(width * m.h / (m.w + 40))}" viewBox="0 0 ${m.w + 40} ${m.h}">${DEFS}${m.svg}</svg>`; };
