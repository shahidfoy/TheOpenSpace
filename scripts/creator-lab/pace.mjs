// How long does it take to build characters? node scripts/creator-lab/pace.mjs [address] [port]   (ms for the first, and for the ones after it; the builder alone, in its worker)
import { chrome } from './chrome.mjs';
const [, , at = 'http://localhost:5173', port = 9471] = process.argv, c = await chrome({ port: +port });
try { const p = await c.page(`${at}/scripts/creator-lab/tiles.html`, { w: 300, h: 300 }); await p.until('document.title.startsWith("ready")', 60000);
  console.log(at, await p.run(`(async () => { const { forge } = await import('/src/creator/forge.js'), { clean } = await import('/src/creator/recipe.js'), out = []; for (const q of [{ top: 'Vest' }, { top: 'Hoodie' }, { top: 'Hoodie', bottom: 'Leggings' }, { top: 'Sleeveless shirt', bottom: 'Shorts' }, { top: 'Vest', coat: 'Puffer jacket' }, { male: true, top: 'Hoodie' }, { male: true, top: 'Vest', gear: { arms: 70 } }]) { const t = performance.now(); await forge(clean(q)); out.push(Math.round(performance.now() - t)); } return out.join(' '); })()`), p.log.slice(0, 2));
} catch (e) { console.log('FAILED', String(e).slice(0, 300)); } finally { await c.close(); }
