import * as THREE from 'three';
import { PAL } from '../art/punkArt.js';
import { SCENE_S, sceneAt, paintScreen } from './screenArt.js';
import { nightSign } from './signLight.js';

// THE SCRAMBLE'S BIG SCREENS: the game's own animated comic pages (no real adverts, brands or broadcasts), in the
// street's punk comic style (docs/SHIBUYA_PUNK_PLAN.md, A4): a title smash on speed lines, a halftone clock, a sound
// effect burst, a breaking-news strip, the home planet. Each screen has its own feed, drawn at its own shape (wide,
// squarish or tall), so the picture is never cropped (it used to be cut to the middle of a wide card: "OPEN S").
// A feed redraws about ten times a second; feeds start out of step so neighbours differ.
const FPS = 10;

// THEY ARE PAINTED BESIDE THE GAME. Painted on the page, every picture had to be fetched back from the browser's own
// painter on its way to the graphics chip, and the game stood still for it: 2 to 15 ms, forty times a second, whenever the
// crossing was ahead, even with a building in front of the screens. A thread of their own hands over the bare pixels
let painter = null, feedNo = 0, rest = 0; // (painter: null not begun, false not to be had)
const asked = new Map(); // a feed's number -> the feed waiting for its picture
function thread() {
  if (painter !== null) return painter;
  painter = false;
  if (typeof OffscreenCanvas === 'undefined') return painter;
  try {
    painter = new Worker(new URL('./screenWorker.js', import.meta.url), { type: 'module' });
    painter.onmessage = ({ data: { id, px } }) => { const f = asked.get(id); asked.delete(id); f?.show(px); };
    painter.onerror = (e) => { e.preventDefault?.(); onPage(e.message); };
  } catch { painter = false; }
  return painter;
}

function onPage(why) { console.warn('screens: painted on the page', why); painter?.terminate?.(); painter = false; asked.clear(); clearTimeout(rest); }
// (none asked for in a quarter of a minute, you have left or look elsewhere: the thread ends, and is begun again when wanted)
function ask(f, message) {
  asked.set(f.id, f);
  painter.postMessage(message, message.back ? [message.back.buffer] : []);
  if (performance.now() - (ask.at || -9e9) < 2000) return;
  ask.at = performance.now(); clearTimeout(rest);
  rest = setTimeout(() => { if (painter) painter.terminate(); if (painter) painter = null; asked.clear(); ask.at = 0; }, 15000);
}

// THE LIGHT THEY THROW: the colour of the picture now showing, roughly mixed from its big areas as it is drawn (reading
// the canvas back would stall the frame). Each feed keeps its own (nightLights.js); SCREEN_GLOW is all of them together,
// for the wash over the crossing (lightPools.js)
export const SCREEN_GLOW = new THREE.Color(0.85, 0.9, 1);
const _a = new THREE.Color(), _b = new THREE.Color();
function mixOf(out, parts) { out.setRGB(0, 0, 0); for (const [hex, w] of parts) { _b.set(hex); out.r += _b.r * w; out.g += _b.g * w; out.b += _b.b * w; } return out; }

export class WideFeed {
  static onPage = false; // (for comparing: painted on the page, as before)
  // aspect: the screen's width over its height
  constructor(phase = 0, aspect = 768 / 288) {
    const a = THREE.MathUtils.clamp(aspect, 0.3, 4);
    // ~220k pixels whatever the shape
    const H = Math.round(Math.sqrt(220000 / a)), W = Math.round(H * a);
    this.W = W; this.H = H;
    this.id = ++feedNo; this.x = null;
    this.tex = new THREE.DataTexture(new Uint8Array(W * H * 4).fill(18), W, H); // (dark until its first picture is there)
    this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.generateMipmaps = true;
    this.tex.needsUpdate = true;
    this.tex.colorSpace = THREE.SRGBColorSpace;
    // after dark a real screen turns itself down; at full white the bloom would smear the lettering away
    this.mat = nightSign(new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, side: THREE.DoubleSide }), 0.46);
    this.glow = new THREE.Color(0.4, 0.4, 0.5); this.goal = new THREE.Color(0.4, 0.4, 0.5);
    this.mat.name = 'plateau-screen';
    this.t = phase * SCENE_S * 1.7; this.acc = 1; this.phase = phase;
  }
  // redraw: may it be drawn again now? → whether it was
  update(dt, hour = 12, redraw = true) {
    this.glow.lerp(this.goal, Math.min(1, dt * 2.5)); // (eased: the street doesn't strobe when a picture flashes)
    SCREEN_GLOW.lerp(this.glow, Math.min(1, dt * 0.4));
    this.t += dt; this.acc += dt;
    if (this.acc < 1 / FPS || !redraw) return false;
    this.acc = 0;
    const { W, H } = this, t = this.t, { k, acc, acc2 } = sceneAt(t, this.phase);
    if (!WideFeed.onPage && thread()) {
      if (!asked.has(this.id)) { const back = this.spare; this.spare = null; ask(this, { id: this.id, W, H, t, phase: this.phase, hour, back }); return true; }
      // (no answer, though the page has had its frames all along: counted in those, not by the clock, for a page left alone gets none)
      if ((this.late = (this.late || 0) + 1) < 25) return true;
      onPage('no answer');
    }
    if (!this.x) { // (the page's own canvas, where there is no such thread)
      this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.x = this.c.getContext('2d');
      this.own = new THREE.CanvasTexture(this.c); this.own.colorSpace = THREE.SRGBColorSpace;
    }
    this.mat.map = this.own;
    paintScreen(this.x, W, H, t, this.phase, hour);
    this.own.needsUpdate = true;
    return true;
  }

  show(px) {
    this.late = 0;
    this.spare = this.tex.image.data; // (the two take turns: nothing new is made for a picture)
    this.tex.image = { data: px, width: this.W, height: this.H }; this.tex.needsUpdate = true; this.mat.map = this.tex;
  }
}
