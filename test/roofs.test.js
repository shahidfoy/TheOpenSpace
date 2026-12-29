import test from 'node:test';
import assert from 'node:assert/strict';
import { roofPlace, roofMix, pickRoof, slopeUV, packSlope, PITCH } from '../src/render/osm/roofs.js';

test('each place has its own roofs', () => {
  const at = { tokyo: [35.7, 139.7, 'japan'], osaka: [34.7, 135.5, 'japan'], seoul: [37.5, 127, 'eastAsia'], bangkok: [13.7, 100.5, 'tropics'], mumbai: [19, 72.8, 'southAsia'], dubai: [25.2, 55.3, 'desert'], cairo: [30, 31.2, 'desert'], marrakech: [31.6, -8, 'desert'],
    london: [51.5, -0.1, 'uk'], paris: [48.85, 2.35, 'france'], florence: [43.77, 11.25, 'mediterranean'], athens: [37.98, 23.7, 'mediterranean'], madrid: [40.4, -3.7, 'mediterranean'], venice: [45.44, 12.33, 'mediterranean'], berlin: [52.5, 13.4, 'europe'], prague: [50.1, 14.4, 'europe'],
    stockholm: [59.3, 18, 'north'], moscow: [55.7, 37.6, 'north'], newYork: [40.7, -74, 'america'], losAngeles: [34, -118.2, 'sunbelt'], miami: [25.8, -80.2, 'sunbelt'], mexico: [19.4, -99.1, 'latin'], rio: [-22.9, -43.2, 'latin'], lagos: [6.5, 3.4, 'africa'], nairobi: [-1.3, 36.8, 'africa'], capeTown: [-33.9, 18.4, 'africa'], sydney: [-33.9, 151.2, 'oceania'], singapore: [1.35, 103.8, 'tropics'] };
  for (const [k, [lat, lon, want]] of Object.entries(at)) assert.equal(roofPlace(lat, lon), want, k);
});
test('no roof is navy or fire red', () => {
  for (let lat = -50; lat < 70; lat += 7) for (let lon = -170; lon < 180; lon += 11) for (let h = 1; h < 40; h++) {
    const m = roofMix(lat, lon);
    for (const L of [m.pitched, m.flat]) { const [r, g, b] = pickRoof(L, h * 2654435761 >>> 0).colour; assert.ok(b <= r * 1.1, `blue at ${lat},${lon}`); assert.ok(r < b * 3.2, `red at ${lat},${lon}: ${r / b}`); }
  }
});
test('tiles are laid along the eave and up the slope, in metres', () => {
  const s = Math.SQRT1_2, [u, v] = slopeUV([3, 11, -1], [0, s, s], [0, 0], 10); // a slope facing +z, risen 1 m over 1 m
  assert.ok(Math.abs(u - 3) < 1e-9 && Math.abs(v - Math.SQRT2) < 1e-9);
  const p = packSlope(PITCH.barrel, 4.25); assert.equal(p % 16, PITCH.barrel); assert.equal(Math.floor(p / 16) / 20, 4.25);
});
