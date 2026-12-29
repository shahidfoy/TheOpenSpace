// THE DOOR to the character creator (creator.js), which is only fetched when somebody goes in. While it is open the game stands
// still behind it and hears no keys (main.js calls frame instead)
export const creator = {
  active: false, at: null,
  // id: one of the player's own, to change. saved(id): kept, and to be played as. dropped(id): thrown away
  async open(app, { id = null, saved, dropped } = {}) {
    if (this.active) return; this.active = true; document.exitPointerLock?.();
    try { const { Creator } = await import('./creator.js'); this.at = new Creator(app, { id, saved, dropped, done: () => { this.at = null; this.active = false; } }); }
    catch (e) { console.error('the character creator did not open', e); this.active = false; this.at = null; app.hud?.toast('The character creator could not be opened. Check your connection and try again', 'bad'); }
  },
  frame(dt) { this.at?.frame(dt); },
};
