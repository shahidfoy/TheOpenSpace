import * as THREE from 'three';
import { audio } from './audio/audio.js';
import { radio } from './audio/radio.js';
import { score } from './audio/score.js';
import { photo } from './ui/photoMode.js';
import { title } from './ui/titleScreen.js';
import { firstPick } from './ui/firstPick.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import './style.css';
import * as S from './sim/state.js';
import { BODY } from './sim/orbits.js';
import { initTelegram, cloudLoad, cloudSave, cloudWipe, haptic, tg } from './telegram.js';
import { LocalView } from './render/localView.js';
import { MapView } from './render/mapView.js';
import { SurfaceView, SURFACES } from './render/surfaceView.js';
import { EarthView } from './render/earthView.js';
import { ShipView } from './render/shipView.js';
import { Missions } from './render/mission/missions.js';
import { Together } from './render/together.js';
import { linked } from './sim/together.js';
import { loadAssets } from './render/assets.js';
import { setAnisotropy, materialsReady } from './render/materials.js';
import { breath } from './render/bootJobs.js';
import { LensShader, ScenePass, ContactPass, MirrorPass, InkPass, GradePass, gradeKey } from './render/post.js';
import { loadSky } from './render/sky.js';
import { startWeather } from './render/weather.js';
import { CrashGuard } from './render/crashGuard.js';
import { preloadPlanets, setPlanetAnisotropy } from './render/planets.js';
import { BODIES } from './data/bodies.js';
import { createInput } from './ui/input.js';
import { arcadePlay } from './ui/arcadePlay.js';
import { creator } from './ui/creator/open.js';
import { asked, followed } from './creator/link.js';
import { Hud, fmtDur } from './ui/hud.js';
import * as cardWallet from './ui/cardWallet.js';
import { dropLoader } from './ui/dropLoader.js';
import { eden } from './sim/eden.js';
import { paintShip } from './render/eden/livery.js';
import { paintSuit } from './render/eden/suitPaint.js';
import { lean, park, setLean } from './render/lean.js';
import { PixelBudget, Ease } from './render/pixelBudget.js';
import { battery, choose, facts, measure, Tuner } from './render/hardware.js';
import { patient } from './render/patient.js';
import { uploads } from './render/uploads.js';
import { guests } from './render/guestLights.js';
import { loadSkins } from './render/eden/skins.js';
import { splitWalls } from './render/osm/osmShaders.js';

// Quality tiers. ULTRA pushes the device: MSAA, full-res bloom, high DPR, adaptive resolution.
const QUALITY = {
  ultra: { post: true, msaa: 4, maxPR: 2, bloomScale: 0.75, lens: true, ao: true },
  high: { post: true, msaa: 0, maxPR: 1.5, bloomScale: 0.5, lens: true, ao: true },
  // MOBILE (a phone's default): the same look at a phone's means: a lower resolution held at 30 fps, a lighter bloom,
  // a smaller city ring, fewer cars and people, far cars as one mesh each (see the 'mobile' cases across the views)
  mobile: { post: true, msaa: 0, maxPR: 1.25, minPR: 0.6, bloomScale: 0.35, lens: false, ao: false, fps: 30 },
  low: { post: false, msaa: 0, maxPR: 1, bloomScale: 0.5, lens: false },
};

// hands-off controls for flight that keeps running behind the map
const IDLE = { move: { x: 0, y: 0 }, lift: 0, lookX: 0, lookY: 0, mine: false, boost: false, zoom: 1 };
const IDLE_INPUT = { sample: () => IDLE };

async function boot() {
  initTelegram();
  const params = new URLSearchParams(location.search);
  const progress = (k, text) => title.progress(k, text); // (the start menu is up already: boot.js)

  const local = S.loadLocal();
  const cloud = await cloudLoad();
  const raw = cloud && (!local || (cloud.savedAt || 0) > (local.savedAt || 0)) ? cloud : local;
  const state = raw ? S.hydrate(raw) : S.newGame();
  const away = raw ? S.catchUp(state) : 0;
  progress(0.1, 'Working out where the planets are');

  try { dropLoader.firstPaint(); } catch (e) { console.warn('first paint', e); } // (only to save time later: the game starts without it)
  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const labels = new CSS2DRenderer({ element: document.getElementById('labels') });

  // the quality: what you chose in the settings, or else what suits this computer (hardware.js), remembered under its
  // graphics chip's name in this browser and nowhere else
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const savedQ = read('openspace_quality'), seen = facts(renderer.getContext());
  let known = null;
  try { known = JSON.parse(read('openspace_auto')); } catch { /* (begun afresh) */ }
  if (known?.chip !== seen.renderer) known = null;
  let choice = choose(seen, known?.measured ?? null), tuner = new Tuner(known), changed = false; // (changed: something to be set when next a loading picture covers everything)
  const remember = () => { try { localStorage.setItem('openspace_auto', JSON.stringify({ chip: seen.renderer, measured: known?.measured ?? null, ...tuner.saved })); } catch { /* (private window) */ } };
  const app = {
    state, renderer, mode: 'local', dev: params.has('dev'),
    quality: 'high', auto: !QUALITY[savedQ], hardware: choice.name, set: null, // (set: the quality's single settings)
  };
  // (did the last visit end in the middle of a city, the page closed under it? Then this one is lighter: crashGuard.js)
  const guard = new CrashGuard({ getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) }), phone = choice.kind === 'phone', lighter = phone ? guard.level : 0;
  // (Apple says nothing of its phones' memory, and closes a page sooner than most)
  const tight = phone && (lighter > 0 || (seen.memory || 8) <= 4 || /apple/i.test(seen.renderer || ''));
  const ease1 = (c) => { if (lighter > 1) c.tier = 'low'; return c; };
  ease1(choice);
  const pick = () => { const t = app.auto ? tuner.apply(choice) : { tier: app.quality, set: {} }; app.quality = t.tier; app.set = { ...QUALITY[t.tier], ...t.set }; };
  if (!app.auto) app.quality = savedQ;
  pick();
  setLean(app.quality, tight);
  app.input = createInput(app);

  progress(0.2, 'Loading Eden');
  await Promise.all([materialsReady, loadAssets(15000, (k) => progress(0.2 + k * 0.6)), loadSky(), loadSkins(lean()), preloadPlanets(BODIES.map((b) => b.id))]);
  progress(0.85, 'Starting up');
  setAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  setPlanetAnisotropy(Math.min(16, renderer.capabilities.getMaxAnisotropy()));

  const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  app.env = env; // (for metals that show more of it than their scene does)
  // (asking a shader how it fared waits for it: only when working on them)
  renderer.debug.checkShaderErrors = import.meta.env.DEV && params.has('shaders');
  { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); splitWalls(/direct3d|d3d11/i.test(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : '')); }
  app.sending = renderer.sending = uploads(renderer);
  app.shaders = patient(renderer, app.sending);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // (what three draws for the soft one too, since it dropped that)
  // (one after another with the page alive between them: together they are a second and more)
  await breath();
  app.localView = new LocalView(app); await breath();
  app.mapView = new MapView(app); await breath();
  app.surfaceView = new SurfaceView(app); await breath();
  app.earthView = new EarthView(app); await breath();
  const ship = new ShipView(app);
  await ship.build();
  app.shipView = ship;
  for (const sc of [app.localView.scene, app.mapView.scene, app.surfaceView.scene, app.earthView.scene, ...app.shipView.scenes]) {
    sc.environment = env; app.shaders.live.add(sc); sc.add(app.shaders.last());
    sc.environmentIntensity = 0.35;
  }
  if (S.rideOf(state)) app.localView.setVoyage();
  else { S.stepOff(state); app.localView.setBase(state.presence); }

  let composer, renderPass, contact, mirror, bloom, lens, ink, grade;
  let edenEx = 0.9; // (Eden's exposure, eased between rooms)
  function makeComposer() {
    for (const p of composer?.passes || []) p.dispose?.();
    composer?.dispose();
    const q = app.set;
    // (the passes work in two plain buffers; the scene has a target of its own, with the depth and the multisampling)
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    renderPass = new ScenePass(q.msaa);
    contact = q.ao ? new ContactPass(renderPass.rt) : null;
    mirror = q.ao ? new MirrorPass(renderPass.rt) : null;
    ink = new InkPass(renderPass.rt, contact, mirror);
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.55, 0.88);
    grade = new GradePass();
    lens = new ShaderPass(LensShader);
    composer.addPass(renderPass);
    if (contact) { composer.addPass(contact); composer.addPass(mirror); }
    composer.addPass(ink);
    composer.addPass(bloom);
    composer.addPass(grade);
    // the last of the stair steps, on the finished picture: it sees the ink lines and signs as the eye does. (Its two
    // small working pictures hold nothing finer than 8 bits)
    const aa = q.lens ? new SMAAPass() : new FXAAPass();
    for (const rt of [aa._edgesRT, aa._weightsRT]) if (rt) rt.texture.type = THREE.UnsignedByteType;
    composer.addPass(aa);
    if (q.lens) composer.addPass(lens);
  }

  // the post passes, for dev tools and the QA harness (read-only use: main sets their uniforms every frame)
  app.post = { get composer() { return composer; }, get ink() { return ink; }, get grade() { return grade; }, get bloom() { return bloom; }, get target() { return app.set.post ? renderPass.rt : null; } }; // (target: what a shader is made ready for, null for the screen itself. It has to be the very picture the scene is drawn into: first used on a plain buffer, a shader was finished all over again by the driver for the multisampled one)

  // Adaptive resolution: hold ~55+ fps by trading pixel density, where that helps (pixelBudget.js)
  const budget = new PixelBudget(), ease = new Ease();
  app.ease = 0; // (a phone that cannot keep up even so: how much of the city it leaves out, 0 to 2)
  let pr = 1;
  const perf = { acc: 0, frames: 0, cool: 0, busy: 0 };
  function applySize() {
    const w = innerWidth, h = innerHeight, q = app.set;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    if (q.post) {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      bloom.setSize(w * pr * q.bloomScale, h * pr * q.bloomScale);
      lens.uniforms.uAspect.value = w / h;
      grade.uniforms.uAspect.value = w / h;
    }
    labels.setSize(w, h);
    for (const cam of [app.localView.camera, app.mapView.camera, app.surfaceView.camera, app.earthView.camera, app.shipView.camera]) { cam.aspect = w / h; cam.updateProjectionMatrix(); }
  }
  function resize() {
    pr = Math.min(devicePixelRatio, app.set.maxPR);
    budget.reset();
    applySize();
  }
  function adapt(dt) {
    const q = app.set;
    // (behind a loading picture a city is being built: how fast that goes says nothing about the pixels. Judged by it, the picture was made
    // coarser there and sharp again after you landed, and each change held the page up for a third of a second)
    if (dropLoader.active) { perf.acc = perf.frames = perf.busy = 0; budget.trial = budget.raised = null; perf.cool = performance.now() + 1500; return; }
    perf.acc += dt; perf.frames++;
    if (perf.acc < 2 || document.hidden || photo.active) return;
    const fps = perf.frames / perf.acc, busy = perf.busy / perf.frames;
    perf.acc = perf.frames = perf.busy = 0;
    if (performance.now() < perf.cool) return;
    const now = performance.now(), b = budget.next({ fps, busy, now, pr, min: q.minPR || 0.7, max: Math.min(devicePixelRatio, q.maxPR), goal: q.fps || 60, phone: !!q.fps });
    if (b.pr !== pr) { pr = b.pr; applySize(); }
    if (q.fps) app.ease = ease.next({ fps, busy, now, goal: q.fps, atLeast: pr <= (q.minPR || 0.7) + 0.01, atMost: pr >= Math.min(devicePixelRatio, q.maxPR) - 0.01 });
    perf.cool = now + b.wait;
    app.fps = fps;
    const most = Math.min(devicePixelRatio, q.maxPR), calm = !dropLoader.active && !title.active && app.mode === 'earth';
    if (app.auto && !q.fps && calm && tuner.next({ fps, busy, now, goal: 60, atLeast: pr <= (q.minPR || 0.7) + 0.01, atMost: pr >= most - 0.01 })) { pick(); settle(); remember(); }
  }
  addEventListener('resize', resize);
  tg?.onEvent?.('viewportChanged', resize);

  // the small things that change without anyone seeing it: how many people and cars, how finely the contact shadows are read
  const settle = () => { app.earthView.life?.setQuality(app.quality, app.set); };
  const setAll = () => {
    changed = false; setLean(app.quality, tight); ease.reset(); app.ease = 0;
    app.surfaceView.applyQuality();
    app.earthView.applyQuality?.();
    makeComposer();
    resize();
  };
  // q: a quality, held to from now on; or 'auto'
  app.setQuality = (q) => {
    app.auto = q === 'auto';
    try { if (app.auto) localStorage.removeItem('openspace_quality'); else localStorage.setItem('openspace_quality', q); } catch {}
    if (!app.auto) app.quality = q;
    pick(); setAll();
  };
  // once the first picture is up: how fast this chip really is (a few milliseconds of it, once), and the battery
  const study = async () => {
    const was = JSON.stringify(tuner.apply(choice));
    seen.battery = await battery();
    if (!choice.sure) { // (a chip we have no name for: timed while nothing is being loaded)
      const calm = () => !dropLoader.active && !document.hidden && app.sending.left === 0 && !app.shaders.missing && !app.earthView.osm?.building;
      for (let i = 0; i < 40 && known?.measured == null; i++) {
        if (calm()) known = { ...known, measured: await measure(THREE, renderer, calm) };
        await new Promise((ok) => setTimeout(ok, 5000));
      }
      if (known?.measured != null) remember();
    }
    choice = ease1(choose(seen, known?.measured ?? null));
    if (app.auto && JSON.stringify(tuner.apply(choice)) !== was) changed = true;
  };
  setTimeout(() => study().catch(() => {}), 6000);

  // Board your ship or step out in the exosuit; only possible at the station's berth.
  app.setCraft = (type) => {
    state.craft = type;
    app.localView.switchCraft(type);
    app.earthView.setCraft(type);
    app.save();
  };

  app.canLand = () => !state.aboard && app.localView.mode === 'base' && !!SURFACES[state.presence];
  // Eden: drop into Earth's atmosphere below the station's real ground track
  app.canDescend = () => !state.aboard && app.localView.mode === 'base' && state.presence === 'earth';
  // Opening the MAP only pauses the view, not the flight: Earth flight (and its autopilot) keeps
  // running underneath, and PILOT brings you back to wherever you were flying.
  app.flight = 'local'; // 'local' (orbit / voyage), 'surface' or 'earth'
  app.resumePilot = () => app.setMode(app.flight);
  // the mothership: dock the exosuit or ship close to the station and walk inside it
  app.canEnterShip = () => app.mode === 'local' && app.localView.mode === 'base' && !!app.localView.craft
    && app.localView.craft.position.length() < 45;
  // drop: { lat, lon, alt (m above ground), heading } from the ship's EARTH DROP console
  app.setMode = (m, drop) => {
    if (m === 'surface' && app.flight !== 'surface' && !app.canLand()) return;
    if (m === 'ship' && app.mode !== 'ship') {
      if (app.mode !== 'map' && !app.canEnterShip() && app.flight !== 'ship' && !drop?.home) return;
      if (app.flight !== 'ship') { app.hud.flash(); app.shipView.enter(BODY[state.presence].base.toUpperCase()); }
    }
    if (app.flight === 'ship' && m !== 'ship' && m !== 'map') app.shipView.leave();
    if (m === 'earth' && drop) {
      if (state.presence !== 'earth' || state.aboard) return;
      if (app.localView.cargoTotal()) app.localView.unload();
      app.hud.flash();
      // (on a phone the city you leave goes before the next one comes: the two at once were more than some have)
      if (lean() && app.flight === 'earth' && !(Math.hypot(drop.lat - (app.earthView.info?.lat ?? 99), drop.lon - (app.earthView.info?.lon ?? 999)) < 0.05)) app.earthView.osm.release();
      const walk = drop.mode === 'walk', car = ['drive', 'race', 'bike'].includes(drop.mode) ? drop.car || 'sedan' : null;
      const air = drop.mode === 'glide' ? 'glider' : drop.mode === 'plane' ? 'plane' : null;
      app.earthView.enter(drop.lat, drop.lon, walk || car ? 2 : drop.alt ?? 1500, drop.heading ?? 60, { walk, car, air, race: drop.mode === 'race' });
      app.hud.toast(`Earth drop · ${drop.name}`, 'good');
    } else if (m === 'earth' && app.flight !== 'earth') {
      if (!app.canDescend()) return;
      if (app.localView.cargoTotal()) app.localView.unload();
      // straight down from where you are: the ground under your craft, facing the way you face
      const sp = app.localView.groundBelow() || { ...EarthView.subPoint(app.localView.orbit.r, S.simNow(state)), heading: 60 };
      app.hud.flash();
      app.earthView.enter(sp.lat, sp.lon, 100000, sp.heading);
      app.hud.toast(`Atmospheric entry at ${Math.abs(sp.lat).toFixed(1)}°${sp.lat >= 0 ? 'N' : 'S'} ${Math.abs(sp.lon).toFixed(1)}°${sp.lon >= 0 ? 'E' : 'W'} · pick a destination`, 'good');
    }
    // leaving Earth flight: re-entry salvage goes straight to Eden's stores
    if (app.flight === 'earth' && m !== 'earth' && m !== 'map' && app.earthView.debris.total()) {
      const got = S.deposit(state, 'earth', app.earthView.debris.take());
      setTimeout(() => app.hud.toast(`Delivered ${Math.round(got)} t of re-entry salvage to Eden`, 'good'), 900);
    }
    if (app.flight === 'earth' && m !== 'earth' && m !== 'map' && lean()) { app.earthView.osm.release(); park([app.earthView.scene], m === 'ship' ? app.shipView.scenes[0] : app.localView.scene); }
    if (app.flight === 'surface' && m !== 'surface' && m !== 'map') {
      if (app.surfaceView.cargoTotal()) app.surfaceView.unload();
      app.surfaceView.leave();
    }
    if (m === 'surface' && app.flight !== 'surface') {
      app.hud.flash();
      app.surfaceView.setBase(state.presence);
    }
    if (m !== 'map') app.flight = m;
    const was = app.mode;
    app.mode = m;
    if (m === 'earth' && was !== m && lean()) park([app.localView.scene, app.mapView.scene, app.surfaceView.scene, ...app.shipView.scenes], app.earthView.scene);
    // home aboard Eden after an expedition launched from the bridge: what you found comes back with you
    if (m === 'ship' && was !== 'map') app.finishExpedition(['act', 'place', 'spot', 'base']);
    document.getElementById('labels').style.display = m === 'map' ? '' : 'none';
    if (m === 'map') app.mapView.focus(S.rideOf(state) ? 'fleet' : state.presence, 42);
    app.hud.syncNav();
  };

  // an expedition from the bridge's navigation table ends when you're back aboard: seeds, samples, research data
  app.finishExpedition = (kinds) => {
    const x = app.expedition;
    if (!x || !kinds.includes(x.kind)) return;
    app.expedition = null;
    const out = eden.expedition(x.dest, (Date.now() - x.at) / 1000, x.place);
    setTimeout(() => app.shipView.ui.report(out), 700);
  };
  // ⌂ EDEN from anywhere: straight back aboard, on foot in the Garden
  app.returnToEden = () => {
    if (app.mode === 'ship') return;
    app.hud.flash();
    if (state.aboard) { // out among the ships: they fly on, and you are back aboard Eden
      setTimeout(() => {
        S.stepOff(state); state.presence = 'earth'; app.localView.setBase('earth');
        app.setMode('local'); app.setMode('ship', { home: true });
        app.hud.toast('Back aboard Eden · your ships fly on', 'good'); app.save();
      }, 350);
      return;
    }
    if (app.flight === 'earth') app.setMode('local');
    if (app.flight === 'surface') app.setMode('local');
    app.setMode('ship', { home: true });
  };
  // the livery from the hangar on the ships out in space too
  app.repaintShips = () => {
    for (const o of [app.localView.craft, app.localView.parked, app.earthView.craft]) if (o) (o.userData?.parts ? paintSuit : paintShip)(o);
  };

  app.selectBody = (id) => {
    app.mapView.select(id);
    app.hud.open(`body:${id}`);
  };

  app.selectShip = (id) => { app.mapView.locate(id); app.hud.open(`flight:${id}`); };

  const jump = (fn, text) => {
    app.hud.flash();
    haptic('heavy');
    setTimeout(() => {
      fn();
      app.setMode('local');
      if (text) app.hud.toast(text, 'good');
      app.save();
    }, 350);
  };
  // Neural uplink: your mind jumps to a base. If the fleet is in transit it keeps flying on autopilot.
  app.teleport = (id) => {
    if (!state.bases[id]) return;
    if (app.localView.mode === 'base' && app.localView.cargoTotal()) app.localView.unload();
    if (app.surfaceView.cargoTotal()) app.surfaceView.unload();
    const out = state.aboard || state.voyage;
    jump(() => {
      state.presence = id; (state.been ||= {})[id] = 1;
      S.stepOff(state);
      app.localView.setBase(id);
    }, `Neural uplink established · ${BODY[id].base}${out ? ' · fleet continues on autopilot' : ''}`);
  };
  // out to your ships, wherever they are by now: a trip's id, or nothing for your convoy
  app.rejoinFleet = (trip = null) => {
    const T = trip ? state.trips.find((x) => x.id === trip) : state.voyage;
    if (!T) return;
    if (app.localView.mode === 'base' && app.localView.cargoTotal()) app.localView.unload();
    if (app.surfaceView.cargoTotal()) app.surfaceView.unload();
    jump(() => {
      if (S.board(state, trip)) app.localView.setVoyage(); // (it may have landed in that moment)
    }, `Uplinked to your ${state.craft === 'skiff' ? 'skiff' : 'exosuit'} · en route to ${BODY[T.to].name}`);
  };
  // step off a fleet under way, back to the base you left from; it flies on by itself
  app.leaveFleet = () => { if (!state.aboard) return; if (state.presence === 'earth') app.returnToEden(); else app.teleport(state.presence); };
  // ride: fly along with it. Otherwise you carry on where you are
  app.startVoyage = (to, escorts, ride = true) => {
    if (ride && app.localView.mode === 'base' && app.localView.cargoTotal()) app.localView.unload();
    S.startVoyage(state, to, escorts, ride);
    if (!ride) app.save();
  };

  let lastCloud = 0;
  app.save = () => {
    const json = S.saveLocal(state);
    if (Date.now() - lastCloud > 30000) { lastCloud = Date.now(); cloudSave(json); }
  };
  app.resetGame = () => {
    S.wipeLocal();
    cloudWipe();
    app.save = () => {};
    location.reload();
  };

  S.onEvent((type, d) => {
    if (type === 'stationChanged' && d === state.presence && app.localView.mode === 'base') app.localView.rebuildStation();
    if (type === 'voyageStart' && d.ride) jump(() => app.localView.setVoyage());
    if (type === 'voyageArrived' && d.aboard) jump(() => app.localView.setBase(state.presence));
    if (type === 'voyageArrived' && !d.aboard && app.mode === 'map') app.mapView.follow = d.to;
  });

  makeComposer();
  startWeather(); // real clouds download in the background
  app.hud = new Hud(app);
  cardWallet.start(app); // (the cards in your wallet, if you have any there)
  app.missions = new Missions(app);
  app.together = new Together(app);
  app.setMode('local');
  // start aboard the station (Eden at Earth), on foot and free to explore; the Earth Drop console and the hangar are inside
  if (app.canEnterShip()) app.setMode('ship');
  // dev only: ?drop=<activity id> (e.g. tokyo-walk) jumps straight to that Earth drop
  const devDrop = import.meta.env.DEV && new URLSearchParams(location.search).get('drop');
  // (and ?at=<lat>,<lon> moves that drop anywhere, to look at a particular place)
  const devAt = import.meta.env.DEV && new URLSearchParams(location.search).get('at');
  if (devDrop && devAt) import('./data/activities.js').then(({ ACTIVITIES }) => {
    const a = ACTIVITIES.find((x) => x.id === devDrop), [lat, lon] = devAt.split(',').map(Number);
    if (a && Number.isFinite(lat) && Number.isFinite(lon)) Object.assign(a, { lat, lon });
  });
  // (or any place at all, on foot: ?drop=lat,lon, as a player's report gives it)
  const spot = devDrop && devDrop.match(/^(-?[\d.]+),(-?[\d.]+)$/);
  if (devDrop && app.mode === 'ship') setTimeout(() => (spot ? app.shipView.earthDrop('spot', { name: 'Reported place', sub: 'on foot', lat: +spot[1], lon: +spot[2], mode: 'walk', heading: 0 }) : app.shipView.earthDrop('act', devDrop)), 800);
  resize();
  progress(1, 'Ready');
  const greet = () => {
    if (!state.seenIntro) app.hud.showIntro();
    else if (phone && guard.fell) app.hud.toast('The game was closed by your phone last time, so it runs lighter now', '');
    else if (away > 60000) app.hud.toast(`Welcome back. ${fmtDur(away)} passed · your drones kept working.`, 'good');
  };
  // a link to the character creator, or to a character (creator/link.js), when the page opens with one and when one is put in the address later
  const follow = () => { const q = asked(location.href); if (!q) return; followed(); if (q.bad) app.hud.toast('There is no character in that link. Was all of it copied?', 'bad'); if (creator.active) { if (q.recipe) creator.at?.take(q.recipe); } else app.shipView.openCreator(null, q.recipe); };
  // (and a friend's invite; taken out of the address, so that it is not used twice)
  const invited = () => { const j = linked(location.hash); if (!j) return; history.replaceState(null, '', location.pathname + location.search); app.together.open(j); };
  addEventListener('hashchange', () => { if (!linked(location.hash)) return; if (title.active) title.run('friends'); else invited(); });
  addEventListener('hashchange', () => { if (!asked(location.href)) return; if (title.active) title.run('creator', 'link'); else follow(); });
  // the start menu, up since the page opened, takes the game over (skipped by the dev drops and by ?notitle)
  const aboard = app.mode === 'ship';
  title.open(app, {
    menu: !title.plain, aboard,
    where: aboard ? 'Aboard Eden, where you left it' : S.rideOf(state) ? `On the way to ${BODY[S.rideOf(state).to].name}` : `At ${BODY[state.presence].base}`,
    start: greet,
    drop: (kind, id) => app.shipView.earthDrop(kind, id),
    nav: () => app.shipView.ui.openNav(),
    missions: () => app.missions.open(),
    friends: () => invited(),
    creator: (from, then) => (from === 'link' ? follow() : app.shipView.openCreator(null, null, then || null)),
    play: (id) => app.shipView.playAs(id),
    help: () => app.hud.act('help'),
    // (the street's own panels, from the part that matters here on)
    settings: () => { const h = app.hud.pSettings().html, i = h.indexOf('<h3>Graphics'); return i > 0 ? h.slice(i) : h; },
    credits: () => app.hud.pMenu('credits').html,
    // the live scene only where there is power to spare; everywhere else the still is the menu's picture
    live: () => aboard && (app.quality === 'ultra' || app.quality === 'high') && (navigator.hardwareConcurrency || 8) > 4,
    // the shaders of where you are about to be, made in the background: a few at a time, and no more of them once you pick a
    // city instead, or go in (more at once is slower, behind the loading screen too: twenty-four took half as long again, and the page stood still all the while. All eighty asked for at once, the city's own stood in line behind a room you were not going to)
    // (tell: how far it is, 0 to 1, and with what)
    ready: (tell = () => {}) => {
      const v = app.mode === 'ship' ? app.shipView : app.mode === 'surface' ? app.surfaceView : app.localView;
      const ship = app.mode === 'ship', room = ship ? 'Eden' : 'the view';
      tell(0, room);
      return app.shaders.ready(v.scene, v.camera, app.post.target || null, 90000, { few: 6, until: () => dropLoader.active || !title.active, scene: v.scene, tell: (k) => tell(k * (ship && !phone ? 0.55 : 1), room) })
        // then what stands in the hangar (eden/garage.js), and all of it drawn once behind the still: the driver puts the last
        // hand to a shader only when it is first drawn with, and that was nine seconds' standstill as you pressed START
        .then(async () => {
          if (app.mode !== 'ship' || phone) return;
          const till = performance.now() + 60000, on = () => title.active && !dropLoader.active && performance.now() < till, rest = (ms) => new Promise((k) => setTimeout(k, ms));
          let made = false; if (on()) Promise.resolve(v.garage?.warm()).finally(() => { made = true; });
          for (let calm = 0; on() && calm < 8; await rest(100)) {
            calm = made && !app.shaders.unused ? calm + 1 : 0;
            const all = v.garage?.bays.filter((b) => b.type) || [], in_ = all.filter((b) => b.sign).length;
            if (!made) tell(0.55 + 0.35 * (in_ / Math.max(1, all.length)), all.length ? `your vehicles, ${Math.min(in_ + 1, all.length)} of ${all.length}` : 'your flight suit'); else tell(0.94, 'the last of the hangar');
          }
        });
    },
  });
  if (navigator.userActivation?.hasBeenActive) audio.start(); // (a key or a tap while this was still loading counts)

  addEventListener('visibilitychange', () => { if (document.hidden) { guard.wipe(); lastCloud = 0; app.save(); } });
  addEventListener('pagehide', () => { if (!lost) guard.wipe(); app.save(); });
  // the graphics chip taken from the page (a phone does it to one left in the background): everything drawn is gone, and
  // most of it is no longer in memory to send again. Saved, and started afresh when the chip is back
  let lost = false;
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = !document.hidden && guard.on; app.save(); }); // (taken from under you while you play: too much was asked of it)
  canvas.addEventListener('webglcontextrestored', () => location.reload());

  let last = performance.now(), tickAcc = 0, saveAcc = 0, guestsOn = false, skip = 0, covered = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const began = performance.now();
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;

    tickAcc += dt;
    if (tickAcc >= 0.25) {
      tickAcc = 0;
      const t = S.simNow(state);
      let lt = state.lastTick;
      while (t - lt > 1) {
        const step = Math.min(60000, t - lt);
        lt += step;
        S.tick(state, step / 1000, lt);
      }
      state.lastTick = t;
    }
    saveAcc += dt;
    if (saveAcc > 10) { saveAcc = 0; app.save(); }
    guard.playing(phone && app.mode === 'earth' && !document.hidden);

    if (app.hud.pause.frame(dt)) return; // (the street menu is open: it draws the screen, the city stands still)
    if (creator.active || (firstPick.active && !title.active)) { app.input.sample(0); creator.frame(dt); return; } // (a character is being made: that screen draws for itself)
    if (arcadePlay.active) { app.input.sample(0); return; } // (a cabinet's game is on: it has the screen and the machine)
    app.earthView.loading = dropLoader.active || title.quiet; // (the city is built faster behind them: osmLayer)
    const view = app.mode === 'local' ? app.localView : app.mode === 'surface' ? app.surfaceView : app.mode === 'earth' ? app.earthView : app.mode === 'ship' ? app.shipView : app.mapView;
    if (app.mode === 'map') {
      view.update(dt, S.simNow(state));
      // the atmospheric flight carries on while you look at the map (hands off the controls)
      if (app.flight === 'earth') app.earthView.update(dt, IDLE_INPUT);
    } else if (title.active) {
      if (!title.rest) view.update(dt, IDLE_INPUT);
      title.update(dt);
    } else if (dropLoader.active && app.mode === 'earth') {
      // an Earth drop streaming in under its loading screen: the world loads, you stay put
      view.update(dt, IDLE_INPUT);
    } else if (photo.active && app.mode === 'earth') {
      // photo mode: the world holds still (a tiny step keeps the sky, lights and streaming alive), the photo camera on top
      view.update(1e-5, IDLE_INPUT);
      photo.camera(view);
    } else if (app.mode === 'earth' && view.arcade.dark) { app.input.sample(0); view.update(dt, IDLE_INPUT); } // (on your way in at an arcade's door: a key still held would walk you away from it)
    else view.update(dt, app.input);

    app.missions.frame(dt); app.together.frame(dt);
    dropLoader.update(dt, app);
    const cov = dropLoader.covers;
    if (cov && !covered && app.auto) { if (tuner.load()) { changed = true; remember(); } if (changed) { pick(); setAll(); } }
    covered = cov;
    const q = app.set, unseen = (title.active && title.hold) || (app.mode === 'earth' && app.earthView.arcade.dark) || (dropLoader.covers && (skip = (skip + 1) % 4) !== 0); // (the start menu's still covers everything; so does the dark at an arcade's door, and the graphics chip has the room to get ready; and under a loading picture one frame in four is enough to send things to the GPU)
    // the photo is drawn at 2x (at least) whatever the adaptive resolution is doing: the world is frozen, one slow frame is fine
    const shotPr = photo.active && photo.shoot ? pr : 0;
    if (shotPr) { pr = Math.min(3, Math.max(2, devicePixelRatio), 4096 / innerWidth); applySize(); }
    if (app.mode !== 'earth' && guestsOn) guests(null);
    guestsOn = app.mode === 'earth';
    const drawn = (app.mode === 'earth' && view.drawn) || view.scene, indoors = drawn !== view.scene; // (an arcade's room, in place of the city)
    app.shaders.begin(drawn, { hero: app.mode === 'earth' ? view.walk.ch?.root : null, loading: dropLoader.active || title.active });
    if (unseen) { /* nothing to draw */ } else if (q.post) {
      renderPass.scene = drawn;
      renderPass.camera = view.camera;
      lens.uniforms.uTime.value = now * 0.001 % 100;
      const sun = app.mode === 'local' ? app.localView.info.sun : null;
      lens.uniforms.uSun.value.set(sun ? sun.x / innerWidth : 0.5, sun ? 1 - sun.y / innerHeight : 0.5, sun ? sun.vis : 0);
      // down in Earth's streets the image is drawn clean, like an anime frame: no colour fringing, light grain,
      // and bloom only for real lights
      const street = app.mode === 'earth' && app.earthView.streetLevel;
      // (so nothing is left for the lens pass to do there: the grade adds the grain, and has its own, lighter vignette)
      lens.enabled = !street;
      // (and indoors aboard Eden only a trace of it: on a wall's straight edge the fringing looks like a fault)
      lens.uniforms.uCA.value = app.mode === 'ship' ? 0.0025 : 0.012; lens.uniforms.uGrain.value = app.mode === 'ship' ? 0.014 : 0.035;
      grade.uniforms.uGrain.value = street && q.lens ? 0.012 : 0;
      grade.uniforms.uTime.value = now * 0.001 % 100;
      // the street's light (bright day, overcast, golden hour, night) sets exposure, bloom and the grade's warmth
      const lk = street ? (indoors ? app.earthView.arcade.look : app.earthView.look) : null;
      // aboard Eden: a gentler bloom (only the lights glow, not its white walls), and each room's own exposure,
      // eased as you walk from one to the next
      const shipEx = app.mode === 'ship' ? app.shipView.exposure : null;
      if (shipEx != null) edenEx += (shipEx - edenEx) * Math.min(1, dt * 2.5);
      bloom.threshold = street ? lk.bloomT : shipEx != null ? 0.94 : 0.88;
      bloom.strength = street ? lk.bloomS : shipEx != null ? 0.5 : 0.75;
      grade.uniforms.uWarm.value = street ? lk.warm : 1;
      ink.uniforms.uPeak.value = street ? lk.peak ?? 64 : 64;
      if (lk?.key) gradeKey(grade.uniforms, lk); // the city's own colours
      renderer.toneMappingExposure = street ? lk.exposure : shipEx != null ? edenEx : 1.05;
      // street level tone maps with Khronos PBR Neutral: albedo colours stay true and saturated (ACES greys and darkens
      // the mids), highlights still roll off. Only the output pass changes: the scene renders to a float target.
      const tm = street ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
      if (renderer.toneMapping !== tm) renderer.toneMapping = tm;
      const wet = street && !indoors && q.ao ? app.earthView.osm.U.uWet.value : 0; // wet ground mirrors the street where there is power to spare (phones keep the darkened asphalt and lamp pools)
      ink.uniforms.uAO.value = q.ao ? (street ? 1 : app.mode === 'ship' ? 0.85 : 0) : 0;
      ink.uniforms.uWet.value = wet;
      ink.uniforms.uHaze.value.copy(app.earthView.osm.U.uSkyH.value);
      view.camera.updateMatrixWorld(); // (this frame's, or the puddles trail behind a fast car)
      ink.uniforms.uV2W.value.copy(view.camera.matrixWorld);
      ink.uniforms.uProj.value.set(view.camera.projectionMatrix.elements[0], view.camera.projectionMatrix.elements[5]);
      if (contact) {
        contact.enabled = !!street || app.mode === 'ship'; mirror.enabled = wet > 0.25; // (no pass at all where it would show nothing)
        for (const p of [contact, mirror]) p.camera(view.camera);
        contact.uniforms.uOn.value = 1; contact.uniforms.uTaps.value = Math.min(app.quality === 'ultra' ? 12 : 8, app.set.taps ?? 99);
        mirror.uniforms.uV2W.value.copy(view.camera.matrixWorld); mirror.uniforms.uSteps.value = Math.min(app.quality === 'ultra' ? 24 : 16, app.set.steps ?? 99);
      }
      // the street look: ink outlines and the punchy grade, eased in as you come down to the streets
      const sk = street ? 1 : 0;
      ink.uniforms.uAmt.value += (sk - ink.uniforms.uAmt.value) * Math.min(1, dt * 3);
      grade.uniforms.uAmt.value = ink.uniforms.uAmt.value;
      ink.uniforms.uNear.value = view.camera.near; ink.uniforms.uFar.value = view.camera.far;
      photo.post(grade, ink);
      composer.render();
    } else {
      if (renderer.toneMapping !== THREE.ACESFilmicToneMapping) { renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; }
      renderer.render(drawn, view.camera);
    }
    if (!unseen) app.shaders.ahead(view.camera, app.post.target || null);
    if (dropLoader.active || (title.active && (title.hold || title.covering) && app.mode === 'ship')) app.shaders.firstUse(view.camera, app.post.target || null, !dropLoader.active);
    photo.capture(renderer.domElement);
    if (shotPr) { pr = shotPr; applySize(); }
    if (app.mode === 'map') labels.render(view.scene, view.camera);
    app.hud.frame(dt);
    // (no engine once you leave the streets)
    if (!(app.mode === 'earth' && (app.earthView.drive.active || app.earthView.walk.aboard)) && !(app.mode === 'ship' && app.shipView.onTrack)) { audio.engine.set({ on: false }); audio.tyres.set(0); }
    // music: the radio, in any vehicle with an engine, and the title screen's own. None on foot
    const ev = app.earthView, inside = !title.active && app.mode === 'earth' && ev.drive.active, driving = inside && !ev.drive.car?.spec?.pedal;
    audio.wind.set(inside ? Math.min(1, (ev.info.speed || 0) / 60) : 0);
    // the traffic round you. A car's body, an arcade's walls or a train's keep most of it out
    const out = !title.active && app.mode === 'earth' && ev.streetLevel && !!ev.life?.on;
    audio.city.set({ on: out, cars: out ? ev.life.cars : null, cam: view.camera, most: ev.life?.few ? 4 : 8, inside: ev.arcade.active || ev.ride.active ? 0.95 : driving && !ev.drive.car?.spec?.bike ? 0.6 : 0 });
    audio.space.set(app.mode === 'earth' && ev.osm?.roadTunnels?.inside ? 1 : 0);
    audio.garden.set(!title.active && app.mode === 'ship' ? app.shipView.hears : null);
    radio.update(dt, { on: driving, context: radioContext });
    score.update({ place: title.active ? 'title' : null });
    { const ms = performance.now() - began; perf.busy += ms; app.work = (app.work ?? ms) * 0.9 + Math.max(0, ms - (app.mode === 'earth' ? app.earthView.osm.buildMs || 0 : 0)) * 0.1; } // (the frame's own work, without what was built for the city)
    if (!unseen) adapt(dt);
  }
  requestAnimationFrame(frame);
  photo.cv = renderer.domElement;
  app.photo = photo; app.title = title; app.loader = dropLoader; app.renderer = renderer; app.sound = { audio, score, radio }; // (for tests and profiling)
  window.__app = app;
  // for the DJ: the city, the live weather and the local time where you're driving
  function radioContext() {
    const ev = app.earthView, w = ev.info.wx;
    const city = { tokyo: 'Tokyo', nyc: 'New York', london: 'London', paris: 'Paris' }[ev.life?.wardrobe?.region] || null;
    const h = ev.info.local ? +ev.info.local.slice(0, 2) : null;
    const hour = h == null ? null : `${h % 12 || 12} ${h < 12 ? 'A M' : 'P M'}`;
    return { city, temp: w?.temp, sky: w?.text, hour };
  }
}

boot().catch((e) => {
  console.error(e);
  title.fail(e);
});
