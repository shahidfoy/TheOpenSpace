// Touch: left virtual joystick moves, drag anywhere else on the canvas to steer, hold buttons.
// Desktop: WASD move, mouse-drag / arrows steer, R/F up/down (jetpack on foot), Shift boost/sprint, Space mine,
// Alt held: walk (on foot in the cities).
// Driving: WASD or the arrows; on touch the stick points the car where to go (driveHelp.js), BRAKE brakes and reverses, DRIFT is the handbrake.
// Surface mech: Space jump (again in the air = double jump, hold = fly up; Shift in the air = rocket boost).
// Fighting (mech and characters, the Daywalker kit): click / J attack (hold to keep going), R / middle-click swap sword and
// shotgun, E dash, F / right-click hold block (press just before a hit to parry), B / C awakening, Q ultimate, L launcher.
// The mouse wheel swaps weapons too. With the shotgun out the mouse is captured: move to aim at the crosshair, left
// button fires, right button looks down the sights (Esc frees the mouse).
// Arena: Tab switch lock-on, Enter start a battle.
import { stickDrive } from '../render/drive/driveHelp.js';

export function createInput(app) {
  const keys = {};
  const joy = { x: 0, y: 0, id: null, run: false }; // (run: the thumb is well past the ring, which is a sprint)
  const held = { up: false, down: false, boost: false, mine: false };
  const down = {};     // buttons pressed since the last sample: a quick tap can begin and end between two frames of a phone
  const look = { x: 0, y: 0 };
  let zoom = 1; // camera distance factor gathered from the wheel / pinch since the last sample
  let wheel = 0, wheelAt = 0;   // wheel notches since the last sample (the fighting views swap weapons with it)
  let aim = false;              // gun mode: capture the mouse so moving it aims
  const mouse = { 0: false, 2: false };
  const out = { move: { x: 0, y: 0 }, lift: 0, lookX: 0, lookY: 0, mine: false, boost: false, zoom: 1, jump: false, slashHold: false, attack: 0, heavy: 0, spin: 0, guard: false, dodge: 0, launch: 0, lockSwitch: 0, arena: 0, swap: 0, rage: 0, squad: 0, attackHold: false, arts: [0, 0, 0], use: false };
  const taps = { attack: 0, heavy: 0, spin: 0, dodge: 0, launch: 0, lock: 0, arena: 0, swap: 0, rage: 0, squad: 0 }; // edge-triggered presses since the last sample
  const arts = [0, 0, 0];       // the three temporal arts (Z X V, or the kit's own chips): presses since the last sample
  let useBtn = false;           // held: do what can be done here (G, or the mission's button)
  let prevDown = false, prevArc = false, prevDodge = false, prevLaunch = false;

  // where the fighting controls apply: the sim and the arena, and on foot in the real cities
  const fightMode = () => app.mode === 'surface' || app.mode === 'ship' || (app.mode === 'earth' && !!app.earthView?.walk?.active);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea')) return;
    if (!e.repeat) {
      if (e.code === 'KeyJ') taps.attack++;
      else if (e.code === 'KeyB') taps.heavy++;
      else if (e.code === 'KeyQ') taps.spin++;
      else if (e.code === 'KeyE') taps.dodge++;
      else if (e.code === 'KeyL') taps.launch++;
      else if (e.code === 'KeyR') taps.swap++;
      else if (e.code === 'KeyC') taps.rage++;
      else if ((e.code === 'KeyZ' || e.code === 'KeyX' || e.code === 'KeyV') && !e.ctrlKey && !e.metaKey && fightMode()) arts['ZXV'.indexOf(e.code[3])]++;
      else if ((e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3' || e.code === 'Digit4') && fightMode()) taps.squad = +e.code.slice(5);
      else if (e.code === 'Tab' && fightMode()) taps.lock++;
      else if (e.code === 'Enter' && (app.mode === 'surface' || app.mode === 'ship')) taps.arena++;
    }
    if (e.code === 'Tab' && fightMode()) e.preventDefault();
    keys[e.code] = true;
    if (e.code === 'Space' && app.mode !== 'map') e.preventDefault();
    if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault(); // (walk: don't hand focus to the browser's menu)
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  const canvas = app.renderer.domElement;
  const drags = new Map();
  const locked = () => document.pointerLockElement === canvas;
  addEventListener('mousemove', (e) => { if (locked()) { look.x += e.movementX; look.y += e.movementY; } });
  addEventListener('mouseup', (e) => { if (e.button in mouse) mouse[e.button] = false; });
  // gun mode reads the buttons here: with one button held (aiming), pressing another raises no pointerdown at all
  canvas.addEventListener('mousedown', (e) => {
    if (!aim || app.mode === 'map') return;
    if (e.button in mouse) mouse[e.button] = true;
    if (e.button === 0) taps.attack++; else if (e.button === 1) taps.swap++;
  });
  document.addEventListener('pointerlockchange', () => { if (!locked()) mouse[0] = mouse[2] = false; });
  canvas.addEventListener('pointerdown', (e) => {
    if (app.mode === 'map') return;
    // gun mode: capture the mouse (where the browser allows it); until then a drag still steers
    if (aim && e.pointerType === 'mouse' && !locked()) { try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* drag to aim instead */ } }
    if (aim && e.pointerType === 'mouse' && locked()) return;
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), button: e.button, mouse: e.pointerType === 'mouse', still: true });
    canvas.setPointerCapture?.(e.pointerId);
  });
  const spread = () => { const [a, b] = [...drags.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  canvas.addEventListener('pointermove', (e) => {
    const p = drags.get(e.pointerId);
    if (!p) return;
    if (drags.size === 2 && e.pointerType !== 'mouse') {
      // two fingers: pinch to zoom the camera in and out
      const d0 = spread();
      p.x = e.clientX; p.y = e.clientY;
      const d1 = spread();
      if (d0 > 10 && d1 > 10) zoom *= d0 / d1;
      return;
    }
    look.x += e.clientX - p.x;
    look.y += e.clientY - p.y;
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 8) p.still = false;
    p.x = e.clientX; p.y = e.clientY;
  });
  canvas.addEventListener('wheel', (e) => {
    if (app.mode === 'map') return; // the map has its own zoom
    e.preventDefault();
    zoom *= Math.exp(e.deltaY * 0.0012);
    const now = performance.now();
    if (now - wheelAt > 220) { wheelAt = now; wheel++; }
  }, { passive: false });
  const end = (e) => drags.delete(e.pointerId);
  canvas.addEventListener('pointerup', (e) => {
    // a quick mouse click (not a drag) on the surface: left = attack, middle = swap weapons (right is held: block)
    const p = drags.get(e.pointerId);
    if (p && !aim && e.pointerType === 'mouse' && fightMode() && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 6 && performance.now() - p.t0 < 350) {
      if (p.button === 1) taps.swap++;
      else if (p.button === 0) taps.attack++;
    }
    end(e);
  });
  canvas.addEventListener('contextmenu', (e) => { if (fightMode()) e.preventDefault(); });
  canvas.addEventListener('auxclick', (e) => { if (app.mode === 'surface' && e.button === 1) e.preventDefault(); });
  canvas.addEventListener('mousedown', (e) => { if (app.mode === 'surface' && e.button === 1) e.preventDefault(); });   // no autoscroll
  canvas.addEventListener('pointercancel', end);

  function bindJoystick(base, knob) {
    // travel = 37% of the stick's on-screen size (it shrinks on small phones)
    let R = 46;
    const set = (e) => {
      const r = base.getBoundingClientRect();
      R = r.width * 0.37;
      let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const l = Math.hypot(dx, dy);
      joy.run = l > R * (joy.run ? 1.3 : 1.6); base.classList.toggle('run', joy.run);
      if (l > R) { dx *= R / l; dy *= R / l; }
      joy.x = dx / R; joy.y = -dy / R;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    base.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; base.setPointerCapture(e.pointerId); set(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) set(e); });
    const release = (e) => {
      if (e.pointerId !== joy.id) return;
      joy.id = null; joy.x = joy.y = 0; joy.run = false; base.classList.remove('run');
      knob.style.transform = '';
    };
    base.addEventListener('pointerup', release);
    base.addEventListener('pointercancel', release);
  }

  function bindHold(el, name) {
    const on = (e) => { e.preventDefault(); held[name] = down[name] = true; el.classList.add('on'); el.setPointerCapture?.(e.pointerId); };
    const off = () => { held[name] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
  }

  function sample(dt) {
    const k = (c) => (keys[c] ? 1 : 0);
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const now = { ...held }; for (const b in down) { now[b] ||= down[b]; down[b] = false; }
    out.move.x = clamp(joy.x + k('KeyD') - k('KeyA'));
    out.move.y = clamp(joy.y + k('KeyW') - k('KeyS'));
    // driving: the arrows drive too, and the stick is a wheel and an accelerator in one
    const car = (app.mode === 'earth' && !!app.earthView?.drive?.active) || (app.mode === 'ship' && !!app.shipView?.onTrack);
    if (car) {
      const s = stickDrive(joy.x, joy.y);
      out.move.x = clamp(s.steer + k('KeyD') - k('KeyA') + k('ArrowRight') - k('ArrowLeft'));
      out.move.y = now.mine ? -1 : clamp(s.throttle + k('KeyW') - k('KeyS') + k('ArrowUp') - k('ArrowDown'));
    }
    // on foot in the cities, hold Alt to walk (the keys alone always run, as a stick pushed all the way)
    if ((keys.AltLeft || keys.AltRight) && app.mode === 'earth' && app.earthView?.walk?.active) { out.move.x *= 0.25; out.move.y *= 0.25; }
    out.lift = clamp((now.up ? 1 : 0) - (now.down ? 1 : 0) + k('KeyR') + k('KeyE') - k('KeyF') - k('KeyQ'));
    out.lookX = look.x + (car ? 0 : k('ArrowRight') - k('ArrowLeft')) * 320 * dt;
    out.lookY = look.y + (car ? 0 : k('ArrowDown') - k('ArrowUp')) * 260 * dt;
    look.x = look.y = 0;
    out.zoom = zoom;
    zoom = 1;
    out.mine = now.mine || !!keys.Space;
    out.boost = now.boost || !!keys.ShiftLeft || !!keys.ShiftRight || (joy.run && (app.mode === 'ship' || (app.mode === 'earth' && !!app.earthView?.walk?.active)));
    out.jump = now.up || !!keys.Space;
    out.slashHold = now.mine;
    // primary held: J, the attack button, or the left mouse button held still (a drag steers the camera instead)
    let lmb = false;
    const nowT = performance.now();
    for (const d of drags.values()) if (d.mouse && d.button === 0 && d.still && nowT - d.t0 > 240) lmb = true;
    out.attackHold = !!keys.KeyJ || now.mine || lmb;
    out.attack = taps.attack;
    out.heavy = taps.heavy + (now.down && !prevDown ? 1 : 0);
    out.spin = taps.spin + (now.arc && !prevArc ? 1 : 0);
    // block: F, the BLOCK button, or the right mouse button held
    let rmb = false;
    for (const d of drags.values()) if (d.mouse && d.button === 2) rmb = true;
    if (mouse[2]) rmb = true;
    if (mouse[0]) out.attackHold = true;
    out.rmb = rmb;                                   // gun mode: look down the sights instead of blocking
    out.guardBtn = !!now.guard;                     // (the thumb's button alone: with a scoped rifle out it is the scope)
    out.guardKey = !!now.guard || !!keys.KeyF;
    out.guard = out.guardKey || rmb;
    out.wheel = wheel; wheel = 0;
    out.heavyHold = false;
    out.swap = taps.swap + (now.launch && !prevLaunch ? 1 : 0);
    out.rage = taps.rage;
    out.dodge = taps.dodge + (now.dodge && !prevDodge ? 1 : 0);
    out.launch = taps.launch;
    out.lockSwitch = taps.lock;
    out.arena = taps.arena;
    for (let i = 0; i < 3; i++) { out.arts[i] = arts[i]; arts[i] = 0; }
    out.use = !!keys.KeyG || useBtn;
    out.squad = taps.squad; // (1-4: switch squad member, the fourth only on a mission; the HUD's portraits call EarthWalk.swapTo themselves)
    prevDown = now.down;
    prevArc = now.arc;
    prevDodge = now.dodge;
    prevLaunch = now.launch;
    taps.attack = taps.heavy = taps.spin = taps.dodge = taps.launch = taps.lock = taps.arena = taps.swap = taps.rage = taps.squad = 0;
    return out;
  }

  // gun mode on / off: capturing the mouse starts with the next click, and ends with the mode
  function setAim(on) {
    if (aim === on) return;
    aim = on;
    mouse[0] = mouse[2] = false;
    if (!on && locked()) document.exitPointerLock?.();
  }
  return { bindJoystick, bindHold, sample, setAim, art: (i) => { arts[i]++; }, use: (on) => { useBtn = on; }, zoomBy: (f) => { zoom *= f; } };
}
