import * as THREE from 'three';
import { emit } from '../../sim/state.js';
import { audio } from '../../audio/audio.js';
import { haptic } from '../../telegram.js';
import { comic, comicOpen } from '../../ui/comic.js';
import { randomLook } from '../osm/streetPeople.js';
import { STORY, CONTACTS, cityAt } from '../../data/earthStory.js';

// THE GAME LOOP ON EARTH: jobs that use the real city, money that feeds the space economy, cars you own, and
// safehouses in the cities you like.
//
// JOBS come from contacts on your phone. Every pickup and drop-off is a real named place (the shops and venues
// whose signs are on the buildings) and the GPS routes you along the real streets:
//   taxi      pick up a fare who's waving at the kerb, drive them to a real address; quick and smooth tips best
//   delivery  collect a parcel at one shop, deliver to another; every knock the car takes comes off the pay
//   courier   three drops in a row against the clock, on two wheels
//   getaway   collect a crew outside a bank, the police come at once; lose them, then reach the drop
// STORY missions are scripted jobs per city with comic-panel intros and outros (src/data/earthStory.js).
//
// MONEY is the game's credits: what you earn on Earth buys ships and tech in space, and the other way round.
// GARAGE: the cars you own are the ones the phone can have delivered; anything else you take off the street.
// SAFEHOUSES: buy one where you stand; near it the police lose you, and your car is fixed for free.

export const CAR_PRICES = { bicycle: 150, moped: 700, kei: 900, sedan: 1200, taxi: 1500, tokyotaxi: 1600, londoncab: 1800, van: 2200, ambulance: 3000, motorbike: 3200, truck: 3800, policebike: 4500, muscle: 5200, firetruck: 5500, sports: 6500, supercar: 14000 };
export const START_CARS = ['bicycle', 'moped', 'sedan'];
const SAFEHOUSE = 5000;
const NEAR = 9; // arrived (m)
const PASSENGERS = { taxi: 1, getaway: 2 };
const BIKES = new Set(['moped', 'motorbike', 'bicycle']);

export function careerState(s) {
  s.earth = { cars: [...START_CARS], homes: [], story: {}, jobs: 0, earned: 0, ...(s.earth || {}) };
  return s.earth;
}

export class Career {
  constructor(view) {
    this.view = view;
    this.job = null;
    this.offersAt = null;
    this.offerList = [];
    this.people = []; // people this job puts on the street (fares waving, crews, a passenger walking off)
    this.info = null;
  }
  get S() { return this.view.app.state; }
  get E() { return careerState(this.S); }
  me() { const v = this.view; return v.drive.active ? v.drive.car.pos : v.walk.pos; }

  // ---------------- offers
  offers(force = false) {
    const P = this.me();
    if (!force && this.offersAt && Math.hypot(this.offersAt.x - P.x, this.offersAt.z - P.z) < 300 && performance.now() - this.offersAt.t < 90000) return this.offerList;
    const gps = this.view.gps;
    const all = gps.places(P.x, P.z, 2200);
    const pickNear = (list, a, b, from = P) => {
      const c = list.filter((p) => { const d = Math.hypot(p.x - from.x, p.z - from.z); return d > a && d < b; });
      return c.length ? c[(Math.random() * c.length) | 0] : null;
    };
    const out = [];
    const est = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z) * 1.3; return s; };
    // taxi
    { const a = pickNear(all, 60, 450), b = a && pickNear(all, 600, 1700, a);
      if (b) { const d = est([P, a, b]); out.push({ kind: 'taxi', title: `Fare to ${b.name}`, contact: 'rosa', steps: [{ type: 'pickup', place: a, n: 1 }, { type: 'drop', place: b }], pay: Math.round(35 + d * 0.09), time: Math.round(d / 9 + 25), d }); } }
    // delivery
    { const food = all.filter((p) => /bakery|restaurant|cafe|fast_food|grocery|shop|florist|butcher|pharmacy/.test(p.cls || ''));
      const a = pickNear(food.length ? food : all, 80, 600), b = a && pickNear(all, 500, 1500, a);
      if (b) { const d = est([P, a, b]); out.push({ kind: 'delivery', title: `${a.name} → ${b.name}`, contact: 'pip', steps: [{ type: 'collect', place: a }, { type: 'deliver', place: b }], pay: Math.round(45 + d * 0.08), fragile: true, d }); } }
    // courier: three drops
    { const a = pickNear(all, 200, 650); const b = a && pickNear(all, 250, 700, a); const c = b && pickNear(all, 250, 700, b);
      if (c && new Set([a.name, b.name, c.name]).size === 3) { const d = est([P, a, b, c]); out.push({ kind: 'courier', title: `3 drops · ${a.name} first`, contact: 'kiko', steps: [a, b, c].map((p) => ({ type: 'deliver', place: p })), pay: Math.round(60 + d * 0.11), time: Math.round(d / 8 + 30), bike: true, d }); } }
    // getaway
    { const banks = all.filter((p) => /bank|jewel|money/.test(p.cls || ''));
      const a = pickNear(banks.length ? banks : all, 150, 800), b = a && pickNear(all, 1200, 2200, a);
      if (b) { const d = est([P, a, b]); out.push({ kind: 'getaway', title: `Pickup at ${a.name}`, contact: 'fixer', steps: [{ type: 'pickup', place: a, n: 2, heat: 2 }, { type: 'drop', place: b, clean: true }], pay: Math.round(420 + d * 0.2), d }); } }
    // a crew to clear off a block (on foot, with the sword)
    { const a = pickNear(all, 120, 600);
      if (a) { const lv = this.E.fights || 0; out.push({ kind: 'brawl', title: `Clear the crew at ${a.name}`, contact: 'vee', steps: [{ type: 'fight', place: a, level: lv + 1 }], pay: Math.round(220 + lv * 25 + Math.random() * 80), d: Math.hypot(a.x - P.x, a.z - P.z) }); } }
    this.offersAt = { x: P.x, z: P.z, t: performance.now() };
    this.offerList = out;
    return out;
  }

  // the story mission for the city you're in, if there's one you haven't done
  story() {
    const c = cityAt(this.view.info.lat, this.view.info.lon);
    if (!c) return null;
    return STORY.filter((m) => m.city === c && !this.E.story[m.id]).slice(0, 1)[0] || null;
  }

  // a story mission becomes a job: its places are picked from the real city by the mission's rules
  storyJob(m) {
    const P = this.me(), all = this.view.gps.places(P.x, P.z, 2400);
    const used = new Set(), steps = [];
    let from = P;
    for (const st of m.steps) {
      const want = st.cls ? all.filter((p) => st.cls.test(p.cls || '')) : all;
      const c = (want.length ? want : all).filter((p) => !used.has(p.name) && Math.hypot(p.x - from.x, p.z - from.z) > st.min && Math.hypot(p.x - from.x, p.z - from.z) < st.max);
      const pl = c.length ? c[(Math.random() * c.length) | 0] : all.find((p) => !used.has(p.name));
      if (!pl) return null;
      used.add(pl.name); from = pl;
      steps.push({ ...st, place: pl });
    }
    return { ...m.job, kind: m.kind, title: m.title, contact: m.contact, steps, story: m.id, pay: m.pay, intro: m.intro, outro: m.outro };
  }

  // ---------------- running a job
  async start(job) {
    if (this.job) this.cancel(true);
    const C = CONTACTS[job.contact];
    const lines = job.intro || [{ who: C.name, face: C.face, tone: C.tone, line: C.brief(job) }];
    await comic(lines, { title: job.title, kicker: job.story ? `STORY · ${C.name}` : `${job.kind.toUpperCase()} · ${C.name}` });
    // two wheels for the couriers: a moped turns up if you're not on one
    if (job.bike && !(this.view.drive.active && BIKES.has(this.view.drive.car.type))) {
      emit('toast', { text: `${C.name}: take this moped, it's quicker`, kind: 'good' });
      this.view.swapVehicle('moped');
    }
    this.job = { ...job, steps: job.steps.map((st) => ({ ...st, place: { ...st.place } })), i: 0, aboard: 0, t: job.time || null, h0: null, hold: 0, start: performance.now() };
    this.enterStep();
    audio.blip(true);
  }

  enterStep() {
    const J = this.job, st = J.steps[J.i];
    // where to stop: the kerb lane of the street nearest the place (the place itself is on the pavement)
    const r = this.view.osm.nearestRoad(st.place.x, st.place.z, 80);
    if (r) {
      const dx = st.place.x - r.x, dz = st.place.z - r.z, l = Math.hypot(dx, dz) || 1, k = Math.min(l, Math.max(0, r.road.hw - 1.6));
      st.stop = { x: r.x + (dx / l) * k, z: r.z + (dz / l) * k };
    } else st.stop = { x: st.place.x, z: st.place.z };
    this.view.gps.set({ x: st.stop.x, z: st.stop.z, name: st.place.name });
    if (st.type === 'fight') { st.crew = this.view.fight.spawnCrew(st.place.x, st.place.z, { job: true, level: st.level ?? 1, comp: st.comp || null }); st.crew.place = st.place.name; }
    // fares and crews waiting at the kerb, waving
    if (st.type === 'pickup') {
      for (let k = 0; k < (st.n || 1); k++) {
        const a = Math.random() * 6.28;
        const x = st.place.x + Math.cos(a) * 1.2 * k, z = st.place.z + Math.sin(a) * 1.2 * k;
        this.people.push({ pos: new THREE.Vector3(x, this.view.standAtXZ(x, z), z), yaw: 0, scale: 1, look: randomLook(false), gait: 0, phase: Math.random() * 6, wave: true, job: true });
      }
    }
  }

  cancel(quiet = false) {
    for (const st of this.job?.steps || []) if (st.crew && st.crew.state !== 'done') { st.crew.state = 'leave'; st.crew.t = 0; }
    if (!this.job) return;
    this.job = null;
    this.people = this.people.filter((p) => !p.job);
    this.view.gps.set(null);
    if (!quiet) emit('toast', { text: 'Job cancelled', kind: 'bad' });
  }

  fail(why) {
    const J = this.job;
    this.cancel(true);
    emit('toast', { text: `JOB FAILED · ${why}`, kind: 'bad' });
    haptic('heavy');
    stamp('FAILED', why, '#e8343f');
    if (J?.story) emit('toast', { text: 'Try the story mission again from your phone', kind: 'bad' });
  }

  async finish() {
    const J = this.job, car = this.view.drive.car;
    let pay = J.pay, notes = [];
    if (J.t != null && J.t > 0 && J.kind !== 'courier') { const tip = Math.round(J.pay * 0.25 * Math.min(1, J.t / (J.time || 60))); pay += tip; if (tip) notes.push(`tip +${tip}`); }
    if (J.t != null && J.t > 0 && J.kind === 'courier') { const b = Math.round(J.t * 1.5); pay += b; notes.push(`time bonus +${b}`); }
    if (J.h0 != null && car) { const k = Math.max(0.3, 1 - (J.h0 - car.health) * (J.fragile ? 2.2 : 1)); if (k < 0.99) notes.push(`damage −${Math.round((1 - k) * 100)}%`); pay = Math.round(pay * k); }
    const S = this.S, E = this.E;
    S.wallet.credits += pay;
    E.jobs++; E.earned += pay;
    if (J.story) E.story[J.story] = true;
    this.job = null;
    this.view.gps.set(null);
    emit('changed');
    audio.blip(true);
    haptic('medium');
    stamp(`+${pay}`, notes.join(' · ') || 'job done', '#ffd23f');
    if (J.outro) await comic(J.outro, { title: J.title, kicker: 'STORY · COMPLETE' });
  }

  update(dt, time) {
    const v = this.view, J = this.job;
    // the people jobs put on the street: waving, getting in, walking off
    for (const p of this.people) {
      p.phase += dt;
      p.armsUp = p.wave ? 2.4 + Math.sin(p.phase * 9) * 0.4 : 0;
      if (p.walkT > 0) { p.walkT -= dt; p.gait = 1; p.pos.x += Math.sin(p.yaw) * 1.3 * dt; p.pos.z -= Math.cos(p.yaw) * 1.3 * dt; p.pos.y = v.standAtXZ(p.pos.x, p.pos.z); }
    }
    this.people = this.people.filter((p) => !(p.walkT <= 0 && p.leaving));
    const me = this.me();
    if (J) {
      for (const p of this.people) if (p.wave) p.yaw = Math.atan2(me.x - p.pos.x, -(me.z - p.pos.z));
    }
    v.gps.update(dt, me, time);
    if (!J) { this.info = null; return; }
    const st = J.steps[J.i], car = v.drive.active ? v.drive.car : null;
    const wantBike = J.bike, rightRide = car && (wantBike ? BIKES.has(car.type) : !BIKES.has(car.type) || !PASSENGERS[J.kind]);
    if (J.t != null && comicOpen() === false) { J.t -= dt; if (J.t <= 0) return this.fail('out of time'); }
    if (car?.wrecked && (J.aboard || J.kind === 'delivery')) return this.fail('the car is wrecked');
    // a fare won't ride with the police on your tail
    if (J.kind === 'taxi' && J.aboard && v.police.stars > 0) return this.fail('your passenger jumped out');
    const d = Math.min(Math.hypot(st.stop.x - me.x, st.stop.z - me.z), Math.hypot(st.place.x - me.x, st.place.z - me.z));
    if (st.type === 'fight') {
      // a fight: on foot, the crew comes for you; down them all
      if (v.fight.koAt > J.start) return this.fail('you were knocked out');
      if (st.crew.state === 'done') { audio.blip(true); J.i++; if (J.i >= J.steps.length) { this.finish(); return; } this.enterStep(); return; }
      const left = st.crew.thugs.filter((t) => t.alive).length;
      this.info = { kind: J.kind, title: J.title, story: !!J.story, step: st.crew.state === 'fight' ? `Take down the ${st.crew.style.name} · ${left} left` : `The ${st.crew.style.name} at ${st.place.name}`,
        dist: st.crew.state === 'fight' ? 0 : v.gps.left || d, t: J.t, pay: J.pay, hint: d < 40 && car ? 'get out and fight' : '', n: `${J.i + 1}/${J.steps.length}` };
      return;
    }
    const stopped = car ? Math.abs(car.speed) < 2.5 : !PASSENGERS[J.kind] && !J.fragile && !wantBike;
    let hint = '';
    if (d < NEAR + 4) {
      if (!car && (PASSENGERS[J.kind] || J.fragile || wantBike)) hint = wantBike ? 'get on a bike' : 'you need a car';
      else if (!rightRide) hint = wantBike ? 'this needs two wheels' : 'no room on a bike';
      else if (st.clean && v.police.stars > 0) hint = 'lose the police first';
      else if (!stopped) hint = 'stop here';
    }
    if (d < NEAR && stopped && rightRide !== false && !hint) {
      J.hold += dt;
      if (J.hold > (st.type === 'pickup' ? 1.4 : 0.8)) {
        J.hold = 0;
        if (st.type === 'pickup') {
          J.aboard = st.n || 1;
          this.people = this.people.filter((p) => !p.job || !p.wave);
          if (st.heat) v.police.setStars(st.heat);
          emit('toast', { text: J.kind === 'getaway' ? 'GO GO GO' : 'Passenger in · follow the GPS', kind: 'good' });
        } else if (st.type === 'collect') {
          emit('toast', { text: 'Parcel loaded · drive gently', kind: 'good' });
          J.h0 = car ? car.health : null;
        } else {
          if (J.aboard) { // they get out and walk off
            const x = me.x + Math.cos(car?.yaw || 0) * -2.2, z = me.z + Math.sin(car?.yaw || 0) * -2.2;
            this.people.push({ pos: new THREE.Vector3(x, v.standAtXZ(x, z), z), yaw: Math.atan2(st.place.x - x, -(st.place.z - z)), scale: 1, look: randomLook(false), gait: 1, phase: 0, walkT: 4, leaving: true });
            J.aboard = 0;
          }
          if (J.kind === 'courier') emit('toast', { text: `Drop ${J.i + 1}/${J.steps.length} ✓`, kind: 'good' });
        }
        audio.blip(true);
        if (J.h0 == null && J.aboard && car) J.h0 = car.health;
        J.i++;
        if (J.i >= J.steps.length) { this.finish(); return; }
        this.enterStep();
      }
    } else J.hold = 0;
    const left = v.gps.left || d;
    this.info = {
      kind: J.kind, title: J.title, story: !!J.story,
      step: `${{ pickup: J.kind === 'getaway' ? 'Collect the crew at' : 'Pick up at', drop: 'Drop off at', collect: 'Collect at', deliver: 'Deliver to' }[st.type]} ${st.place.name}`,
      dist: left, t: J.t, pay: J.pay, hint, n: `${J.i + 1}/${J.steps.length}`,
    };
  }

  // ---------------- garage and safehouses
  // paint and underglow for a car you own; applied at once if you're driving it
  customise(type, what, hex) {
    const price = what === 'glow' ? (hex == null ? 0 : 400) : 150;
    if (!this.owns(type)) return;
    if (this.S.wallet.credits < price) { emit('toast', { text: `Needs ${price} credits`, kind: 'bad' }); return; }
    this.S.wallet.credits -= price;
    const E = this.E; E.custom ||= {};
    const cu = (E.custom[type] ||= {});
    cu[what] = hex;
    emit('changed');
    audio.blip(true);
    const car = this.view.drive.active ? this.view.drive.car : null;
    if (car?.type === type) car.applyCustom(cu);
    emit('toast', { text: what === 'glow' ? (hex == null ? 'Underglow off' : 'Underglow fitted') : 'Fresh paint', kind: 'good' });
  }

  owns(type) { return this.E.cars.includes(type); }
  buyCar(type) {
    const price = CAR_PRICES[type];
    if (!price || this.owns(type)) return;
    if (this.S.wallet.credits < price) { emit('toast', { text: `Needs ${price} credits`, kind: 'bad' }); return; }
    this.S.wallet.credits -= price;
    this.E.cars.push(type);
    emit('changed');
    emit('toast', { text: `Bought · it's in your garage, call it from the phone`, kind: 'good' });
    audio.blip(true);
  }
  homes() {
    const v = this.view;
    return this.E.homes.map((h) => { const p = v.toScene(h.lat, h.lon); return { ...h, x: p.x, z: p.z, d: Math.hypot(p.x - this.me().x, p.z - this.me().z) }; });
  }
  buyHome() {
    const v = this.view, S = this.S, P = this.me();
    if (this.homes().some((h) => h.d < 2000)) { emit('toast', { text: 'You already have a safehouse near here', kind: 'bad' }); return; }
    if (S.wallet.credits < SAFEHOUSE) { emit('toast', { text: `A safehouse costs ${SAFEHOUSE} credits`, kind: 'bad' }); return; }
    const near = v.gps.places(P.x, P.z, 200)[0];
    S.wallet.credits -= SAFEHOUSE;
    this.E.homes.push({ lat: v.info.lat, lon: v.info.lon, name: near ? `near ${near.name}` : v.info.place || 'Safehouse', city: cityAt(v.info.lat, v.info.lon) || '' });
    emit('changed');
    emit('toast', { text: 'Safehouse bought · the police lose you here, and repairs are free', kind: 'good' });
    audio.blip(true);
  }
  // near a safehouse: hide from the police, fix the car
  safehouse(dt) {
    const P = this.me();
    const h = this.homes().find((q) => q.d < 22);
    this.atHome = !!h;
    if (!h) return;
    const v = this.view;
    if (v.police.stars && !v.police.info.seen) { v.police.clear(); emit('toast', { text: 'Laid low at the safehouse · wanted level cleared', kind: 'good' }); }
    const c = v.drive.active && v.drive.car;
    if (c && c.health < 1 && Math.abs(c.speed) < 1) { c.health = 1; emit('toast', { text: 'Fixed up at the safehouse', kind: 'good' }); }
  }

  shift(dx, dz) {
    for (const p of this.people) { p.pos.x -= dx; p.pos.z -= dz; }
    const J = this.job;
    if (J) for (const st of J.steps) { st.place.x -= dx; st.place.z -= dz; if (st.stop) { st.stop.x -= dx; st.stop.z -= dz; } }
    for (const o of this.offerList) for (const st of o.steps) { st.place.x -= dx; st.place.z -= dz; }
    if (this.offersAt) { this.offersAt.x -= dx; this.offersAt.z -= dz; }
  }
}

// a big rubber stamp across the screen: the pay, or FAILED
export function stamp(big, small, col) {
  const el = document.createElement('div');
  el.className = 'job-stamp';
  el.style.setProperty('--c', col);
  el.innerHTML = `<b>${big}</b><small>${small}</small>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
