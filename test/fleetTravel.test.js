// A CONVOY UNDER WAY: it goes with you or without you, it heads for the world it is going to, and it gets away from the one it leaves
import assert from 'node:assert/strict';
import { BODY, distAU, helioAU, PARK, transitAU } from '../src/sim/orbits.js';
import { AU_KM } from '../src/data/bodies.js';
import * as S from '../src/sim/state.js';
import { whereabouts } from '../src/sim/fleetOrders.js';

const fleet = () => { const s = S.newGame(); s.ships.push({ id: 71, type: 'seed', status: 'docked', at: 'earth' }); return s; };

{ // sent off without you: you stay where you were, and the outpost is founded all the same
  const s = fleet(), seen = []; const off = S.onEvent((t, d) => seen.push([t, d]));
  S.startVoyage(s, 'moon', [71], false);
  assert.ok(s.voyage); assert.equal(s.aboard, false); assert.equal(s.presence, 'earth'); assert.equal(s.ships[0].status, 'fleet');
  S.tick(s, 1, s.voyage.arrive + 1); off();
  assert.ok(s.bases.moon); assert.equal(s.presence, 'earth'); assert.equal(s.voyage, null);
  assert.equal(seen.find(([t]) => t === 'voyageArrived')[1].aboard, false);
}
{ // with you aboard: you arrive with it
  const s = fleet(); S.startVoyage(s, 'moon', [71]); assert.equal(s.aboard, true);
  S.tick(s, 1, s.voyage.arrive + 1); assert.equal(s.presence, 'moon'); assert.equal(s.aboard, false);
}
for (const to of ['moon', 'mars', 'sun']) { // parking orbit to parking orbit, and moving from the first minute
  const s = fleet(), t0 = Date.UTC(2027, 0, 1, 3), t1 = t0 + S.travelMs(s, 'earth', to, t0, 9), from = (id, t) => distAU(transitAU('earth', to, t0, t1, t), helioAU(BODY[id], t)) * AU_KM;
  assert.ok(Math.abs(from('earth', t0) - BODY.earth.radiusKm * PARK) < 5, to); assert.ok(Math.abs(from(to, t1) - BODY[to].radiusKm * PARK) < 50, to);
  const min = from('earth', t0 + 6e4) - from('earth', t0); assert.ok(min > 100, `${to}: ${min} km in the first minute`);
}
{ // out to a ship sent off by itself, back again, and along with it to where it lands
  const s = fleet(); S.launch(s, 71, 'moon'); const T = s.trips[0]; assert.equal(S.rideOf(s), null); assert.equal(s.aboard, false);
  assert.equal(S.board(s), false); assert.equal(S.board(s, 999), false); assert.equal(s.aboard, false);
  assert.ok(S.board(s, T.id)); const r = S.rideOf(s); assert.equal(r.to, 'moon'); assert.deepEqual(r.escorts, [71]); r.cargo.ore = 5;
  S.stepOff(s); assert.equal(S.rideOf(s), null); assert.ok(s.trips.includes(T)); S.board(s, T.id);
  const back = S.hydrate(JSON.parse(S.serialize(s))); assert.equal(S.rideOf(back).to, 'moon'); // (kept in the save)
  S.tick(s, 0, T.arrive + 1); assert.equal(s.presence, 'moon'); assert.equal(s.aboard, false); assert.equal(S.rideOf(s), null); assert.equal(s.bases.moon.store.ore, 5);
}
{ // beside one ship while your convoy lands: you stay with the ship
  const s = fleet(); s.ships.push({ id: 72, type: 'seed', status: 'docked', at: 'earth' }); S.launch(s, 71, 'mars'); S.board(s, s.trips[0].id);
  S.startVoyage(s, 'moon', [72], false); assert.equal(S.rideOf(s).to, 'mars'); S.tick(s, 1, s.voyage.arrive + 1); assert.equal(S.rideOf(s).to, 'mars'); assert.equal(s.presence, 'earth');
}
{ // the map's list: what is under way, where you are, outposts with ships, and Eden while you are away
  const s = fleet(); assert.deepEqual(whereabouts(s), []); S.launch(s, 71, 'moon'); let L = whereabouts(s); assert.equal(L.length, 1); assert.equal(L[0].id, s.trips[0].id); assert.equal(L[0].here, false);
  S.board(s, s.trips[0].id); L = whereabouts(s); assert.deepEqual(L.map((x) => [x.kind, x.here]), [['trip', true], ['dock', undefined]]); assert.equal(L[1].id, 'earth');
  S.stepOff(s); S.tick(s, 1, s.trips[0].arrive + 1); s.ships.push({ id: 73, type: 'hauler', status: 'docked', at: 'moon' }); assert.deepEqual(whereabouts(s).map((x) => x.id), ['moon']);
}
