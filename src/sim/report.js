// A PLAYER'S REPORT: where they are and how the game is running, gathered the moment they ask to report something.
//   gather(app, device)  -> { place, lat, lon, facts: [[label, value]] }   everything in it is shown to them before it goes
//   formUrl(report)      -> the bug form on GitHub, filled in (when the game's own way there is shut)
// Nothing about who they are, and nothing of their graphics chip (the settings promise that it stays on their machine).
import { BODY } from './orbits.js';
import { rideOf } from './state.js';

const REPO = 'https://github.com/shahidfoy/TheOpenSpace', MODES = { map: 'Map' };
export const KINDS = [['broken', 'Something is broken'], ['looks', 'Something looks wrong'], ['idea', 'I have an idea']];
const n1 = (v) => (Math.round(v * 10) / 10).toString(), xyz = (p) => p && [p.x, p.y, p.z].map(n1).join(', ');

// the browser and the system, by name and number and no more
export function browserOf(ua = '') {
  const m = [['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+).*Safari/]].map(([n, r]) => [n, ua.match(r)?.[1]]).find(([, v]) => v);
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : '';
  return [m ? m.join(' ') : 'Unknown browser', os].filter(Boolean).join(', ');
}

function onEarth(app) {
  const E = app.earthView, I = E.info, D = app.hud?.placeNow || app.hud?.cityOf?.(I), P = E.walk?.active ? E.walk.ctrl?.pos : E.drive?.active ? E.drive.car?.pos : E.pos;
  const how = I.arcade ? 'In an arcade' : I.ride ? 'On a train' : I.driving ? `Driving (${I.vehicle || 'car'})` : I.air ? 'Gliding or flying' : I.onFoot ? (I.swimming ? 'Swimming' : 'On foot') : 'Flying';
  const near = P && I.agl < 200 ? E.gps?.places?.(P.x, P.z, 150)?.[0] : null;
  return {
    place: D?.name || 'Earth', lat: I.lat, lon: I.lon,
    facts: [['Doing', how], ['On a mission', E.mission ? 'Yes' : ''], ['Near', near?.name], ['Height above ground', Number.isFinite(I.agl) ? `${n1(I.agl)} m` : ''], ['Local time', I.local], ['Weather', I.wx ? `${I.wx.text}, ${Math.round(I.wx.temp)}°C` : '']],
  };
}
function aboard(app) {
  const v = app.shipView, p = v.ctrl?.pos;
  return { place: `Eden, ${(p && v.area?.zoneTitle?.(p)) || v.area?.title || 'aboard'}`, facts: [['Position', xyz(p)]] };
}
function where(app) {
  const s = app.state, base = BODY[s.presence]?.base || s.presence;
  if (app.title?.active) return { place: 'Start menu', facts: [] };
  if (app.mode === 'earth') return onEarth(app);
  if (app.mode === 'ship') return aboard(app);
  if (app.mode === 'surface') return { place: `${BODY[s.presence]?.name || s.presence}, on the ground`, facts: [['Position', xyz(app.surfaceView.pilot?.pos)]] };
  if (app.mode === 'map') return { place: 'Map', facts: [['View', app.mapView.view]] };
  const r = rideOf(s); if (r) return { place: `On the way to ${BODY[r.to]?.name || r.to}`, facts: [] };
  return { place: `In space, ${base}`, facts: [['Position', xyz(app.localView.craft?.position)]] };
}

export function gather(app, { ua = '', width = 0, height = 0, touch = false, version = '', now = new Date() } = {}) {
  let at; try { at = where(app); } catch (e) { console.warn('report', e); at = { place: MODES[app.mode] || app.mode, facts: [] }; } // (a place in some half-made state must not stop the report of it)
  return {
    place: at.place, lat: Number.isFinite(at.lat) ? at.lat : null, lon: Number.isFinite(at.lon) ? at.lon : null,
    facts: [...at.facts, ['Game version', version], ['Graphics', `${app.quality}${app.auto ? ' (auto)' : ''}${app.fps ? `, ${Math.round(app.fps)} fps` : ''}`], ['Browser', browserOf(ua)], ['Screen', `${width} × ${height}${touch ? ', touch' : ''}`], ['Sent', `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`]].filter(([, v]) => v),
  };
}
export const pin = (r) => (r.lat != null && r.lon != null ? `${Math.abs(r.lat).toFixed(5)}°${r.lat >= 0 ? 'N' : 'S'} ${Math.abs(r.lon).toFixed(5)}°${r.lon >= 0 ? 'E' : 'W'}` : '');

export function formUrl(r) {
  const extra = [['Place', r.place], ...(r.lat != null ? [['Coordinates', `${r.lat.toFixed(6)},${r.lon.toFixed(6)}`]] : []), ...r.facts].map(([k, v]) => `${k}: ${v}`).join('\n'), what = r.what.slice(0, 1500);
  const q = r.kind === 'idea' ? { template: 'feature_request.yml', idea: `${what}\n\n${extra}` } : { template: 'bug_report.yml', what, extra };
  return `${REPO}/issues/new?${new URLSearchParams(q)}`;
}
