import { BODIES } from '../data/bodies.js';
import { BODY } from './orbits.js';
import * as S from './state.js';

// WHERE A SHIP MAY BE SENT, and why not (the navigation table's Fleet tab: ui/navFleet.js). ship: one of state.ships, or null for you.
export const the = (id) => (id === 'moon' || id === 'sun' ? `the ${BODY[id].name}` : BODY[id].name);
// a trip's part done, and the line on it
export const tripOf = (s, sh) => s.trips.find((t) => t.shipId === sh.id) || null;
export const partOf = (t, now) => Math.min(1, Math.max(0, (now - t.depart) / Math.max(1, t.arrive - t.depart)));
// WHERE YOUR SHIPS ARE, for the map: { id, kind, name, from, to, depart, arrive, here } for each one under way ('fleet', or a
// trip's id), then { id: world, kind: 'dock', name, n } for each outpost with ships docked, and Eden when you are away from it
export function whereabouts(s) {
  const L = [], ride = S.rideOf(s), away = !!ride || s.presence !== 'earth';
  if (s.voyage) L.push({ id: 'fleet', kind: 'fleet', name: 'Your convoy', from: s.voyage.from, to: s.voyage.to, depart: s.voyage.depart, arrive: s.voyage.arrive, here: !!ride && !ride.trip });
  for (const T of s.trips) L.push({ id: T.id, kind: 'trip', name: `${T.type === 'found' ? 'Seed Ship' : 'Hauler'} #${T.shipId}`, from: T.from, to: T.to, depart: T.depart, arrive: T.arrive, here: ride?.trip === T.id });
  for (const id in s.bases) { const n = S.dockedAt(s, id).length, here = !ride && s.presence === id; if (!here && (n || (id === 'earth' && away))) L.push({ id, kind: 'dock', name: BODY[id].base, n }); }
  return L;
}
// the worlds a ship may be sent to; for you: every one, as far as the ships you take allow
export function targets(s, ship, escorts = []) {
  if (!ship) return BODIES.filter((b) => b.id !== s.presence && S.canVoyage(s, b.id, escorts).ok).map((b) => b.id);
  const from = ship.at || 'earth'; return BODIES.filter((b) => b.id !== from && (ship.type === 'seed' ? !s.bases[b.id] : !!s.bases[b.id] && b.id !== 'earth')).map((b) => b.id);
}
// may it go there? '' or why not
export function whyNot(s, ship, to, escorts = []) {
  if (!to) return 'Pick a world on the map';
  if (!ship) { const c = S.canVoyage(s, to, escorts); return c.ok ? '' : c.why === 'Needs an outpost there or a Seed Ship in the fleet' ? `No outpost on ${the(to)} yet: take a Seed Ship with you` : c.why; }
  if (ship.status !== 'docked') return 'Already under way';
  if (to === (ship.at || 'earth')) return 'It is docked there now';
  if (ship.type === 'seed') return s.bases[to] ? `You have an outpost on ${the(to)} already` : '';
  return to === 'earth' ? 'Haulers bring cargo to Eden: pick an outpost to fetch it from' : s.bases[to] ? '' : `No outpost on ${the(to)} to fetch cargo from`;
}
