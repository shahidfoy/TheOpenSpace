import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { guestLight, guests, standIns } from '../src/render/guestLights.js';

test('a mech that comes and goes never changes how many lamps light the sim', () => {
  const S = new THREE.Scene(), lamp = new THREE.PointLight(0xffffff, 0); S.add(lamp);
  const cam = new THREE.PerspectiveCamera(), lit = () => { let n = 0; S.traverseVisible((o) => { if (o.isLight && o.layers.test(cam.layers)) n++; }); return n; };
  const mech = new THREE.Group(), saber = guestLight(0xff0000, 9, 26, 2); saber.position.set(3, 1, 0); mech.add(saber); S.add(mech);
  standIns(S, [lamp]); assert.equal(lit(), 1); assert.equal(lamp.intensity, 9); assert.equal(lamp.position.x, 3);
  guests(null, null); assert.equal(lit(), 1); // (the streets' own round leaves it hidden)
  mech.visible = false; standIns(S, [lamp]); assert.equal(lit(), 1); assert.equal(lamp.intensity, 0);
});
