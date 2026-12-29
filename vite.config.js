import { defineConfig, loadEnv } from 'vite';
import { createRequire } from 'node:module';
import { signalServer } from './scripts/signal-server.mjs';

// Dev only: serve the DigitalOcean Functions locally at the same paths they have in production.
// Optional threat-feed keys (ABUSECH_KEY, OTX_KEY, ...) can go in an untracked .env.local.
const FEED_KEYS = ['ABUSECH_KEY', 'OTX_KEY', 'CLOUDFLARE_RADAR_TOKEN', 'ABUSEIPDB_KEY', 'NVD_API_KEY'];
function functionsDev() {
  return {
    name: 'do-functions-dev',
    configureServer(server) {
      const e = loadEnv(server.config.mode, process.cwd(), '');
      for (const k of FEED_KEYS) if (e[k] && !process.env[k]) process.env[k] = e[k];
      process.env.ARCADE_DRY ??= '1'; // (nothing played here is counted on Tamamo)
      const require = createRequire(import.meta.url);
      for (const fnPath of ['threats/feed', 'weather/storms', 'arcade/play']) {
        server.middlewares.use(`/api/${fnPath}`, async (req, res) => {
          try {
            const path = require.resolve(`./functions/packages/${fnPath}/index.js`);
            delete require.cache[path]; // pick up edits without restarting
            const fn = require(path);
            let said = ''; for await (const c of req) said += c;
            const out = await fn.main({ ...Object.fromEntries(new URL(req.url, 'http://dev').searchParams), ...(said ? JSON.parse(said) : {}) });
            res.writeHead(out.statusCode || 200, out.headers);
            res.end(JSON.stringify(out.body));
          } catch (e) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: String(e) }));
          }
        });
      }
    },
  };
}

// Dev only: the room codes of co-op missions (the published site has none unless VITE_SIGNAL_URL names a server).
const signalDev = () => ({ name: 'signal-dev', configureServer(server) { server.middlewares.use('/signal', signalServer()); } });

// base './' so the build can be hosted from any static path (Telegram Mini Apps just need an HTTPS URL).
export default defineConfig({
  base: './',
  plugins: [functionsDev(), signalDev()],
  server: { host: true, port: 5173 },
  worker: { format: 'es' }, // (the character builder: src/creator/worker.js)
  build: { target: 'es2020', chunkSizeWarningLimit: 1200 },
});
