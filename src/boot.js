// THE FIRST THING THAT RUNS: the start menu (ui/titleScreen.js), which is small and works at once, and then the game,
// which is neither. index.html has already put the menu's picture up.
import { title } from './ui/titleScreen.js';

title.show();
// (inside Telegram its own script comes first, as the game reads the player's save through it; everywhere else nobody waits)
const inside = /tgWebApp/.test(location.hash) || !!window.TelegramWebviewProxy;
const tg = inside && !window.Telegram ? new Promise((ok) => { document.getElementById('tg')?.addEventListener('load', ok); setTimeout(ok, 4000); }) : null;
Promise.resolve(tg).then(() => import('./main.js')).catch((e) => { console.error(e); title.fail(e); });
