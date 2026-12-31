// THE DOOR to the character creator (creator.js), which is only fetched when somebody goes in. While it is open the game stands
// still behind it and hears no keys (main.js calls frame instead)
import { busy } from '../busy.js';
export const creator = {
  active: false, at: null,
  // given: a character that came with a link (creator/link.js). id: one of the player's own, to change. saved(id): kept, and to be played as. closed(): out of it again, either way. dropped(id): thrown away
  async open(app, { id = null, given = null, saved, dropped, closed } = {}) {
    if (this.active) return; this.active = true; document.exitPointerLock?.();
    try { const { Creator } = await busy.during(import('./creator.js'), 'Character creator'); this.at = new Creator(app, { id, given, saved, dropped, done: () => { this.at = null; this.active = false; closed?.(); } }); }
    catch (e) { console.error('the character creator did not open', e); this.active = false; this.at = null; app.hud?.toast('The character creator could not be opened. Reload the page and try again', 'bad'); closed?.(); }
  },
  frame(dt) { this.at?.frame(dt); },
};
