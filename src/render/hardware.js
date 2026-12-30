// WHAT THIS COMPUTER CAN DO. Looks at the graphics chip's name and a few plain facts (cores, memory, screen, touch), times
// a small drawing once the first picture is up, and picks the quality and its single settings from that; then keeps an
// eye on the real frame rate. Everything here is plain numbers in and out: only facts() and measure(), at the foot, touch
// the browser. Nothing of it leaves the computer: what was learnt is kept in this browser, under the chip's name.
//
//   recognise(facts)           { name, power, kind }   power: about the chip's teraflops; null if we don't know it
//   choose(facts, measured)    { tier, set, name, sure }   tier: ultra | high | mobile | low; set: what differs from it
//   new Tuner(saved)           .next(frame) while playing, .load() when a loading picture covers everything

const TIERS = ['low', 'mobile', 'high', 'ultra'];

// [pattern, power]: about how many teraflops, from the makers' own numbers. The first that fits counts
const CHIPS = [
  [/swiftshader|llvmpipe|softpipe|basic render|software/i, 0.02],
  // NVIDIA
  [/rtx\s*(50|40)90/i, 80], [/rtx\s*(50[78]0|4080|3090)/i, 40], [/rtx\s*(4070|3080|5060)/i, 28], [/rtx\s*(4060|3070)/i, 16], [/rtx\s*(4050|3060|2080)/i, 11], [/rtx\s*(3050|20[67]0)/i, 7],
  [/rtx/i, 9], [/gtx\s*1080|titan/i, 9], [/gtx\s*(1070|16[68]0|980)/i, 5.5], [/gtx\s*(1060|1650|970)/i, 3.6], [/gtx\s*(1050|960|[67][78]0)/i, 2.1], [/gtx/i, 1.6], [/\bmx\s*\d{3}/i, 1.2], [/quadro|tesla/i, 2.5], [/geforce\s*(gt|[1-9]\d{2}m?)\b/i, 0.6],
  // AMD
  [/radeon.*rx\s*(9\d{3}|79\d\d|69\d\d)/i, 25], [/radeon.*rx\s*(7[78]\d\d|6[78]\d\d)/i, 14], [/radeon.*rx\s*(76\d\d|66\d\d|57\d\d|vega)/i, 9], [/radeon.*rx\s*(6[45]\d\d|5[5-9]\d\d|[45][5-9]0)/i, 4.5], [/radeon.*(8[89]0m|7[68]0m|6[68]0m)/i, 3], [/radeon.*rx/i, 4], [/radeon.*(vega|graphics)/i, 1.4], [/radeon/i, 1],
  // Intel
  [/arc.*b[57]\d0/i, 13], [/arc.*a7\d0/i, 13], [/arc.*a[35]\d0/i, 5], [/arc/i, 3.5], [/iris.*xe/i, 2], [/iris/i, 0.9], [/(uhd|hd) graphics/i, 0.4], [/intel/i, 0.5],
  // Apple: a phone or an iPad only ever says "Apple GPU"
  [/apple m\d+ (max|ultra)/i, 11], [/apple m\d+ pro/i, 6], [/apple m[3-9]/i, 4], [/apple m[12]/i, 2.8], [/apple a1[5-9]|apple a2/i, 1.8], [/apple a1[2-4]/i, 0.9],
  // phones
  [/adreno.*(8\d\d|7[3-9]\d)/i, 2.2], [/adreno.*(7[12]\d|6[5-9]\d)/i, 1.1], [/adreno.*6[1-4]\d/i, 0.5], [/adreno/i, 0.2], [/immortalis|mali-g(7[1-9]|6[1-9]\d|7[1-9]\d)/i, 1], [/mali-g/i, 0.3], [/mali|powervr|videocore/i, 0.1], [/xclipse/i, 1.5],
];

// the chip's own name out of what the browser says of it: "ANGLE (NVIDIA, NVIDIA GeForce RTX 4090 (0x00002684) Direct3D11 …"
export function chipName(s = '') {
  const m = /^ANGLE \((.*)\)\s*$/.exec(s);
  let n = m ? m[1].split(', ').slice(1).join(', ') || m[1] : s;
  n = n.replace(/^ANGLE Metal Renderer:\s*/i, '').replace(/\s*\(0x[0-9a-f]+\)/gi, '').replace(/\s*(Direct3D|D3D|vs_|OpenGL|Vulkan).*$/i, '').replace(/\((R|TM)\)/gi, '').replace(/,\s*(Unspecified Version|or similar).*$/i, '').replace(/^(NVIDIA|AMD) (?=GeForce|Radeon)/i, '');
  return n.replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '') || 'unknown graphics';
}

export function recognise(f) {
  const name = chipName(f.renderer), hit = CHIPS.find(([re]) => re.test(f.renderer || ''));
  const phone = !!f.phone, power = hit ? hit[1] : null, none = power === 0.02;
  return { name: none ? 'no graphics chip' : name, power, kind: none ? 'software' : phone ? 'phone' : 'computer' };
}

// measured: the power the timing came to (measure below), or null
export function choose(f, measured = null) {
  const r = recognise(f);
  // (a known chip counts by its name alone: one that idles, or has other work, is timed at a fraction of what it can do.
  // Where that name promises too much, the Tuner below finds out from the frame rate)
  const power = r.power ?? measured ?? (r.kind === 'phone' ? 0.8 : 2);
  const out = { name: r.name, kind: r.kind, power, sure: r.power != null || measured != null, set: {} };
  const cores = f.cores || 4, memory = f.memory || 8; // (browsers say 8 GB for anything over it, some say nothing)
  if (r.kind === 'phone') {
    out.tier = power < 0.35 || cores <= 4 || memory <= 2 || (f.maxTexture || 8192) < 8192 ? 'low' : 'mobile';
    // (Apple says neither its chip nor its memory)
    if (out.tier === 'low' && r.power == null && /apple/i.test(f.renderer || '') && (f.maxTexture || 0) >= 8192) out.tier = 'mobile';
  } else {
    // (the picture's own size counts: a 4K screen has four times the work of a common one. No tier draws more than its own
    // sharpness, and a slow chip can go down in that, so it counts by half)
    const px = ((f.width || 1920) * (f.height || 1080)) / (1920 * 1080) * Math.min(2, f.dpr || 1) ** 2, load = Math.max(0.8, Math.sqrt(px)), p = power / load;
    out.tier = p >= 8 ? 'ultra' : p >= 2.6 ? 'high' : p >= 0.7 ? 'mobile' : 'low';
    // the city itself is built and moved by the processor, and kept in memory
    if (out.tier === 'ultra' && (cores <= 6 || memory <= 4)) out.tier = 'high';
    if (out.tier === 'high' && (cores <= 2 || memory <= 2)) out.tier = 'mobile';
    // single settings between the tiers
    if (out.tier === 'ultra' && p < 14) { out.set.msaa = 2; out.set.maxPR = 1.5; }
    if (out.tier === 'high' && p < 4) { out.set.maxPR = 1.25; out.set.bloomScale = 0.35; }
    if (out.tier === 'high' && cores <= 4) { out.set.people = 0.7; out.set.cars = 0.7; }
    if (out.tier === 'mobile') { out.set.maxPR = 1; out.set.minPR = 0.5; }
    if (out.tier === 'low') out.set.minPR = power < 0.1 ? 0.35 : 0.5;
  }
  // (asked to go easy, or running down a battery: a lighter picture, the same place)
  if (f.saveData || (f.battery != null && f.battery < 0.2)) {
    if (out.tier === 'ultra') out.tier = 'high';
    out.set.maxPR = Math.min(out.set.maxPR ?? 9, 1);
  }
  return out;
}

// WHILE PLAYING. One thing at a time, the least missed first; what would show as it changes (the smoothing of edges, the
// size of the shadow maps, the tier) waits for the next loading picture. Down after a slow stretch, up only after a long
// quick one, and what turned out too much is tried again after twice as long, so it never goes back and forth.
const LIVE = [{}, { taps: 8, steps: 16 }, { taps: 8, steps: 16, people: 0.75, cars: 0.75 }, { taps: 6, steps: 12, people: 0.5, cars: 0.55 }];
const LOAD = [{}, { msaa: 2, shadow: 0.75 }, { msaa: 0, bloomScale: 0.5, shadow: 0.5 }];
const SLOW = 5, UP = 180000; // (looks two seconds apart; ms)
export class Tuner {
  constructor(saved = null) { this.live = saved?.live | 0; this.held = saved?.held | 0; this.down = saved?.down | 0; this.patience = saved?.patience || UP; this.slow = this.bad = 0; this.quickAt = 0; this.upAt = -1e9; this.till = 0; this.want = 0; }
  get saved() { return { live: this.live, held: this.held, down: this.down, patience: this.patience }; }
  // fps: over the last two seconds; goal: what to hold; atLeast / atMost: the picture is as coarse / as sharp as it may be;
  // busy: our own milliseconds a frame. True if something changed
  next({ fps, goal, busy = 0, atLeast = false, atMost = true, now }) {
    if (fps <= 8 && busy < 60) { this.slow = this.bad = this.quickAt = 0; return false; } // (a page in the background)
    if (now < this.till) return false;
    // (fewer pixels are tried first: pixelBudget.js. Unless it is our own work that takes the time)
    const settled = atLeast || atMost || busy * 1.25 > 1000 / fps;
    this.slow = fps < goal * 0.78 && settled ? this.slow + 1 : 0;
    this.bad = fps < goal * 0.5 && settled ? this.bad + 1 : 0;
    if (fps > goal * 0.95 && atMost) this.quickAt ||= now; else this.quickAt = 0;
    const back = () => { if (now - this.upAt < 120000) this.patience = Math.min(UP * 32, this.patience * 2); this.slow = 0; this.till = now + 12000; };
    if (this.slow >= SLOW && this.live < LIVE.length - 1) { this.live++; back(); return true; }
    if (this.bad >= SLOW * 3 && this.live === LIVE.length - 1) { this.want = 1; this.bad = 0; back(); return false; }
    if (this.quickAt && now - this.quickAt > this.patience) {
      this.quickAt = 0; this.upAt = now;
      if (this.live) { this.live--; this.till = now + 12000; return true; }
      if (this.held || this.down) this.want = -1;
    }
    return false;
  }
  // everything is covered: the big things now, one step. True if something changed
  load() {
    const w = this.want;
    this.want = 0;
    if (w > 0) { if (this.held < LOAD.length - 1) this.held++; else if (this.down < 3) { this.down++; this.held = 0; } else return false; this.live = Math.min(this.live, 1); return true; }
    if (w < 0) { if (this.held) this.held--; else if (this.down) { this.down--; this.held = LOAD.length - 1; } else return false; return true; }
    return false;
  }
  // the tier and settings, all told, from what was chosen
  apply(c) {
    const floor = c.tier === 'ultra' ? 2 : 0, tier = TIERS[Math.max(floor, TIERS.indexOf(c.tier) - this.down)], set = { ...(tier === c.tier ? c.set : c.set.minPR ? { minPR: c.set.minPR } : {}) }; // (a strong chip never goes under HIGH by itself)
    for (const [k, v] of Object.entries({ ...LOAD[this.held], ...LIVE[this.live] })) set[k] = Math.min(set[k] ?? Infinity, v);
    return { tier, set };
  }
}

// ---------------------------------------------------------------- the browser's side
// (an iPad calls itself a Mac, and was given a desktop computer's city; no Mac has a touch screen)
export function isPhone() { return /Android|iPhone|iPad/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || (matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600); }
export function facts(gl) {
  const x = gl.getExtension('WEBGL_debug_renderer_info'), n = navigator;
  return {
    renderer: String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''), maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    cores: n.hardwareConcurrency, memory: n.deviceMemory, width: innerWidth, height: innerHeight, dpr: devicePixelRatio, phone: isPhone(), saveData: !!n.connection?.saveData, battery: null,
  };
}
// (where a browser tells: not plugged in, and how full)
export async function battery() { try { const b = await navigator.getBattery?.(); return b && !b.charging ? b.level : null; } catch { return null; } }

const FULL = 7; // (what the timing below comes to per teraflop, on a chip that has not woken up all the way: an RTX 4090 gives 260 to 570)
// How fast is the chip really? A square drawn over and over with plain sums, longer until it takes a few milliseconds,
// each time waited for by looking in now and then, never by standing still. What a short one takes is taken off a long
// one's time: that much is only the wait in the queue. calm(): is nothing else going on? If something is, there is no
// telling. Resolves with the power, or null
export async function measure(THREE, renderer, calm = () => true) {
  const gl = renderer.getContext(), S = 512;
  const rt = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false }), cam = new THREE.Camera(), scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uN: { value: 32 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform int uN; void main() { vec4 a = gl_FragCoord.xyxy * 0.001, b = vec4(0.3, 0.7, 0.2, 0.9); for (int i = 0; i < uN; i++) { a = a * b.yzwx + b; b = b * a.wxyz + 0.1; a = fract(a); b = fract(b); } gl_FragColor = a + b; }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false; scene.add(quad);
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const time = async (n) => {
    mat.uniforms.uN.value = n;
    const was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto;
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now();
    gl.flush();
    for (;;) {
      await wait(0);
      const q = gl.clientWaitSync(s, 0, 0), d = performance.now() - t;
      if (q === gl.ALREADY_SIGNALED || q === gl.CONDITION_SATISFIED || d > 400) { gl.deleteSync(s); return d; }
      if (q === gl.WAIT_FAILED) { gl.deleteSync(s); return Infinity; }
    }
  };
  try {
    await renderer.compileAsync(scene, cam);
    const least = async (n) => { let m = Infinity; for (let i = 0; i < 5; i++) { if (!calm()) return NaN; m = Math.min(m, await time(n)); await wait(30); } return m; };
    const idle = await least(1);
    for (let n = 32; n <= 131072; n *= 4) {
      const t = await least(n) - idle;
      if (Number.isNaN(t)) return null;
      if (t > 8 || n === 131072) return (S * S * n) / Math.max(0.5, t) / 1e6 / FULL;
    }
    return null;
  } catch { return null; } finally { rt.dispose(); mat.dispose(); quad.geometry.dispose(); }
}
