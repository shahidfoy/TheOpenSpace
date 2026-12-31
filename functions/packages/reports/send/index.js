// A player's report of something wrong in the game, made into an issue on GitHub (DigitalOcean Function, served at
// /api/reports/send). The key that may do that stays here and never reaches a browser.
//   { kind, what, place, lat, lon, facts: [[label, value]] }  -> { ok, number, url }   (src/ui/report.js sends it)
// Whoever sends this may be anybody, and the issues are public: every word of theirs is cut to a length and written so that
// GitHub shows it as plain text (no links, pictures, HTML, or names that would be notified).
//   GITHUB_ISSUES_TOKEN   a fine-grained token for this one repository, with Issues: read and write, and nothing else
//   REPORT_DRY            (the dev server) nothing is filed: { ok, dry, title, body }
// Without a token: 503 { error: 'off' }, and the game offers the form on GitHub instead.
const API = () => process.env.GITHUB_API_URL || 'https://api.github.com', REPO = 'shahidfoy/TheOpenSpace';
const HOUR = 3600e3, MARK = '<!-- sent from the game -->';
const EACH = 4, ALL = 20; // reports an hour: from one address (as far as this instance knows), and from everybody together
const KINDS = { broken: ['Broken', 'bug'], looks: ['Looks wrong', 'bug'], idea: ['Idea', 'enhancement'] };
const seen = new Map(); // address -> [when, …]

const token = () => { const v = process.env.GITHUB_ISSUES_TOKEN || ''; return v && !v.startsWith('${') ? v.trim() : ''; }; // (an unset App Platform template stays literal)
const cut = (s, n) => { const t = [...String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')]; return (t.length > n ? t.slice(0, n - 1).join('') + '…' : t.join('')).trim(); };
const line = (s, n) => cut(String(s ?? '').replace(/\s+/g, ' '), n);
// as plain text, whatever is in it
const plain = (s) => s.replace(/[\\`*_{}[\]()<>|~!&]/g, '\\$&').replace(/[@#]/g, '$&\u200b').replace(/:\/\//g, ':\u200b//').replace(/www\./gi, (w) => `${w.slice(0, 3)}\u200b.`);
const num = (v, most) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most ? v : null);

function issue(q) {
  const kind = Object.hasOwn(KINDS, q.kind) ? KINDS[q.kind] : null, what = cut(q.what, 2000), place = line(q.place, 80) || 'Unknown place';
  if (!kind || [...what].length < 5) return null;
  const lat = num(q.lat, 90), lon = num(q.lon, 180), at = lat != null && lon != null ? `${lat.toFixed(6)},${lon.toFixed(6)}` : null;
  const facts = (Array.isArray(q.facts) ? q.facts : []).slice(0, 20).filter((f) => Array.isArray(f) && f.length === 2).map(([k, v]) => [line(k, 30), line(v, 160)]).filter(([k, v]) => k && v);
  const rows = [['Place', plain(place)], ...(at ? [['Coordinates', `${at} ([map](https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=19/${lat.toFixed(6)}/${lon.toFixed(6)}))`], ['Go there', `\`npm run dev\`, then \`http://localhost:5173/?drop=${at}\``]] : []), ...facts.map(([k, v]) => [plain(k), plain(v)])];
  return {
    title: `${kind[0]}: ${line(what.split('\n')[0], 70)} (${place})`.replace(/@/g, '@\u200b'),
    body: `${what.split('\n').map((l) => `> ${plain(l.trim())}`).join('\n')}\n\n| | |\n|---|---|\n${rows.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n\n_Sent by a player from inside the game._\n${MARK}`,
    labels: [kind[1]],
  };
}

async function github(path, body) {
  const r = await fetch(`${API()}/repos/${REPO}${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(8000),
    headers: { 'User-Agent': 'TheOpenSpace-reports/1.0', Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token()}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!r.ok) throw new Error(`github ${r.status}`);
  return r.json();
}

const reply = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body });

async function main(q = {}) {
  const it = issue(q); if (!it) return reply(400, { error: 'report' });
  if (process.env.REPORT_DRY) return reply(200, { ok: true, dry: true, ...it });
  if (!token()) return reply(503, { error: 'off' });
  const h = q.__ow_headers || {}, who = String(h['do-connecting-ip'] || h['cf-connecting-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim(), now = Date.now();
  for (const [k, L] of seen) if (now - L[L.length - 1] > HOUR) seen.delete(k);
  const mine = (seen.get(who) || []).filter((t) => now - t < HOUR);
  if (who && mine.length >= EACH) return reply(429, { error: 'many' });
  if (who) seen.set(who, [...mine, now]); // (before anything is waited for: several sent at once count too)
  const forget = () => { const L = seen.get(who); if (!L) return; L.splice(L.indexOf(now), 1); if (!L.length) seen.delete(who); };
  try {
    // (counted on GitHub itself: every instance of this function sees the same number)
    const last = await github('/issues?state=all&sort=created&direction=desc&per_page=100');
    if (last.filter((i) => i.body?.includes(MARK) && now - Date.parse(i.created_at) < HOUR).length >= ALL) { forget(); return reply(429, { error: 'many' }); }
    const made = await github('/issues', it);
    return reply(200, { ok: true, number: made.number, url: made.html_url });
  } catch (e) { forget(); console.error('report', e.message); return reply(502, { error: 'github' }); }
}
module.exports = { main, issue };
