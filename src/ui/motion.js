// THE STREET INTERFACE'S TOKENS: one table of colours, sizes and times for everything drawn over the street, so the
// HUD, the menu, the minimap and later screens cannot drift apart. The look is RE-ENTRY: burnt orange, ink and paper,
// opaque slabs with a paper edge, all cut by one falling line that leans 12 degrees. (Health and energy are the only
// other colours; pink, yellow and cyan belong to the signs in the world.)
// Code reads these; the CSS gets the same values as variables from applyTokens().

export const INK = '#121016', INK2 = '#2b2731', PAPER = '#f4efe2', ORANGE = '#ff5a1f', HEALTH = '#6dffb0', ENERGY = '#7fd4ff';
export const LEAN = 12, TAN = Math.tan((LEAN * Math.PI) / 180);
// ms: a panel lands in 8 frames with a small overshoot, leaves faster than it came, its rows two frames apart
export const T_IN = 133, T_OUT = 90, STAGGER = 30, CARD = 1600;
export const EASE_IN = 'cubic-bezier(.2,1.4,.3,1)'; // (about 6% over, then home)

export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function applyTokens(el = document.documentElement) {
  const s = el.style, set = (k, v) => s.setProperty(k, v);
  set('--ink', INK); set('--ink2', INK2); set('--paper', PAPER); set('--orange', ORANGE); set('--health', HEALTH); set('--energy', ENERGY);
  set('--tan', TAN.toFixed(4)); set('--lean', `-${LEAN}deg`);
  // (someone who asked for less motion gets short cuts instead of slides)
  const r = reduced();
  set('--t-in', `${r ? 100 : T_IN}ms`); set('--t-out', `${r ? 100 : T_OUT}ms`); set('--stagger', `${r ? 0 : STAGGER}ms`); set('--ease', r ? 'linear' : EASE_IN);
}
