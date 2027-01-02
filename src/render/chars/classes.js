// THE CLASSES: what somebody fights with. Each has a close weapon and a far one, on the same keys (chars/katana.js).
// Anyone can be any class; the pick is kept per character. It is made in two places and nowhere else: the wardrobe on
// Eden and the street's menu. It pulls in nothing, so the start menu's picture can use it before the game is there.
//
//   blade: { name, reach: metres added to every cut, dmg, speed: against the sword's own }
//   gun:   { name, scope: aimed through a scope, and shots go through a crosshair on the street too }
//   twin: the sword in the right hand and the pistol in the left, both at once while the sword is the weapon (chars/gunblade.js)
//   breath: its awakening is Hold Breath and its ultimate Clear The Line (chars/sniperArts.js), not the sword's
//   fan: its blade is the fan and its gun the throwing stars (chars/mediumKit.js), its ultimate the Paper Shrine (chars/mediumArts.js);
//          rage: the colour of its awakening, in which every cut heals whoever is near
//   kit:   what differs from the pistol's numbers (chars/bladeKit.js KIT)
const KEY = 'openspace_class', CHAR_KEY = 'openspace_char2';

export const CLASSES = [
  {
    id: 'duelist', name: 'Duelist', arms: 'Sword and pistol', text: 'Cuts with the sword in one hand and the pistol in the other, or puts the sword away to shoot. At home in the middle of a fight.',
    role: null, glow: 0x39d8ff,
    twin: true,
    blade: { name: 'SWORD', reach: 0, dmg: 1, speed: 1 }, gun: { name: 'PISTOL', scope: false }, kit: {},
  },
  {
    id: 'sniper', name: 'Sniper', arms: 'Rifle and scythe', text: 'One shot at a time, from far away. Up close, slow wide cuts that keep a crowd off.',
    role: 'SNIPER', glow: 0xff4fa8,
    blade: { name: 'SCYTHE', reach: 0.6, dmg: 1.3, speed: 0.86 }, gun: { name: 'RIFLE', scope: true },
    breath: true,
    kit: { mag: 5, fireT: 0.95, reloadT: 1.9, aimT: 1.5 },
  },
  {
    id: 'medium', name: 'Medium', arms: 'Blade fan and throwing stars', text: 'Heals the team, slows whatever comes near, and leaves paper doubles for them to chase.',
    role: 'MEDIUM', glow: 0x4dffb0,
    blade: { name: 'FAN', reach: 0.15, dmg: 0.88, speed: 1.14 }, gun: { name: 'STARS', scope: false },
    fan: true, rage: 0xa6ff5a,
    kit: { mag: 8, fireT: 0.38, reloadT: 0.9, aimT: 0.8 },
  },
];
// who is a sniper unless told otherwise; everyone else is a duelist
const BORN = { sena: 'sniper' };

const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const picks = () => { try { return JSON.parse(read(KEY) || '{}') || {}; } catch { return {}; } };
export const whoNow = () => read(CHAR_KEY) || 'emo';
export const bornClass = (char) => BORN[char] || 'duelist';
export const classOf = (char) => CLASSES.find((c) => c.id === picks()[char]) || CLASSES.find((c) => c.id === bornClass(char));
export function setClass(char, id) {
  if (!CLASSES.some((c) => c.id === id)) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ...picks(), [char]: id })); } catch { /* private mode: not kept */ }
}
