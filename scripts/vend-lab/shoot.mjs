// The pictures of what the vending machines sell (public/vend/*.webp), taken of the very shapes that stand in them.
//   npm run dev, then: node scripts/vend-lab/shoot.mjs [http://localhost:5173]
import fs from 'node:fs'; import { chrome } from '../creator-lab/chrome.mjs';
const at = process.argv[2] || 'http://localhost:5173', c = await chrome({ port: 9671 });
try {
  const p = await c.page(`${at}/scripts/vend-lab/index.html`); await p.until('window.ready'); fs.mkdirSync('public/vend', { recursive: true });
  for (const id of [...await p.run('ids'), 'packs']) { const b = Buffer.from((await p.run(id === 'packs' ? 'packs()' : `good('${id}')`)).split(',')[1], 'base64'); fs.writeFileSync(`public/vend/${id}.webp`, b); console.log(id, (b.length / 1024).toFixed(1), 'KB'); }
} finally { await c.close(); }
