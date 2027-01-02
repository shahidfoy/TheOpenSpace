import * as THREE from 'three';
import { ownModel, vehicleModel } from '../render/drive/vehicleModels.js';

// THE STREET INTERFACE'S ICONS: solid shapes on a 24 px grid, holes punched out, boxy ones with one corner cut. They
// replace the emoji, which every phone and computer draws its own way. A string of path data is a filled shape (the
// minimap draws the same data on its canvas); one that starts with < is svg of its own (wheels, crossed blades).
const wheels = (body, r = 3.6) => `<g fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="5.4" cy="16.4" r="${r}"/><circle cx="18.6" cy="16.4" r="${r}"/></g>${body}`;
const I = {
  menu: 'M6.500 4H21l-1 4H5.500zM5 10h14.500l-1 4H4zM3.500 16H13l-1 4H2.500z',
  chev: 'M3 4h6.500l3 5.500 3-5.500H21l-9 16z',
  x: 'M5 3l7 6.500L19 3l2.500 2.500L14.700 12l6.800 6.500L19 21l-7-6.500L5 21l-2.500-2.500L9.300 12 2.500 5.500z',
  back: 'M13 3.500 4.500 12l8.500 8.500 2.500-2.600L11.400 14H21v-4h-9.600l4.100-3.900z',
  phone: 'M5 2h10.500L19 5.500V22H5zM7.600 4.800v12h8.800V6.700l-2-1.900zM10.300 18.600v1.500h3.400v-1.500z',
  jobs: 'M8.500 3h7v3.500H21V11l-9 3-9-3V6.500h5.500zM11 5.300v1.200h2V5.300zM3 13.300l9 3 9-3V18l-3 3H3z',
  gps: 'M12 2c4.500 0 7.600 3.100 7.600 7.300C19.600 14.200 12 22 12 22S4.400 14.200 4.400 9.300C4.400 5.100 7.500 2 12 2zM12 6.200a3.100 3.100 0 1 0 0 6.200 3.100 3.100 0 0 0 0-6.200z',
  car: 'M6 4.500h12l2.700 6H22v8h-3V21h-3.500v-2.500h-7V21H5v-2.500H2v-8h1.300zM7.800 7l-1.500 3.500h11.400L16.200 7zM5 13v2.500h3.600V13zM15.400 13v2.500H19V13z',
  taxi: 'M9.500 1.500h5V4H18l2.700 6.500H22v8h-3V21h-3.500v-2.500h-7V21H5v-2.500H2v-8h1.300L6 4h3.500zM7.800 6.600l-1.500 3.900h11.400l-1.500-3.900zM5 13v2.500h3.600V13zM15.400 13v2.500H19V13z',
  van: 'M2 5h13.500L22 12v7h-2.600a2.600 2.600 0 0 1-5.200 0H9.800a2.600 2.600 0 0 1-5.200 0H2zM4.800 7.800V12H9V7.800zM11.500 7.800V12h6.300l-3.700-4.200z',
  truck: 'M2 4h11.500v4H18l4 5v6h-2.600a2.600 2.600 0 0 1-5.200 0H9.800a2.600 2.600 0 0 1-5.200 0H2zM15.500 10.300V13h3.900l-2.200-2.700z',
  board: '<path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M2.500 8.500c1.500 3 3 3.500 5 3.500h9c2 0 3.500-.5 5-3.500"/><circle cx="7.500" cy="16" r="2"/><circle cx="16.500" cy="16" r="2"/>',
  bike: wheels('<path fill="none" stroke="currentColor" stroke-width="2.200" d="M5.400 16.400 9 8.600h7l2.600 7.800M9 8.600l3 7.800H5.400M12 16.400l4.200-7.800L15 5h3.600M6.800 6.200H11"/>', 3.9),
  moto: wheels('<path d="M2.500 9.500H9l2.500-2.700h4L14.300 4h4.200l3 7.600h-4L15 15.500H9L6.500 12z"/>'),
  boat: 'M2 13h20l-3.500 7.500H5zM12.500 2.500 20 11h-7.500zM10.500 5.500V11H5.300z',
  glider: 'M12 4l11.500 9L12 10.300.5 13zM10.900 11.500h2.200l-.3 5.200h3.700v2.500H7.500v-2.500h3.700z',
  plane: 'M10.700 2h2.600l.9 7L23 13.200V16l-9-1.800-.5 4.600 3 2V22.500h-9v-1.700l3-2-.5-4.600L1 16v-2.800L9.800 9z',
  train: 'M5.500 2H15l3.500 3.500V17l2.200 5h-2.900l-1-2.200H7.200l-1 2.200H3.300l2.200-5zM8 4.800v5.700h8V6.600l-1.800-1.800zM8 13v2.400h2.500V13zM13.500 13v2.400H16V13z',
  wheel: '<path fill="none" stroke="currentColor" stroke-width="2" d="M12 2.800a7.700 7.700 0 1 0 0 15.400 7.700 7.700 0 0 0 0-15.400zM12 3v15M4.500 10.500h15M6.700 5.200l10.600 10.600M17.300 5.200 6.700 15.800"/><path d="M10.900 10.500h2.200L17.500 22h-2.600L12 14.300 9.100 22H6.500z"/>',
  home: 'M12 2l10.500 9.500H19V21h-5v-6h-4v6H5v-9.500H1.500z',
  radio: 'M16.500 1.500l1.200 2.300-7.500 3H21V18l-3 3H3V6.800h1.700zM8.300 10.300a3.600 3.600 0 1 0 0 7.200 3.600 3.600 0 0 0 0-7.200zM14 10.500v2.300h4.700v-2.300zM14 15v2.300h4.700V15z',
  camera: 'M8.500 4h7l1.800 3H22v11l-3 3H2V7h4.700zM12 9.200a4.400 4.400 0 1 0 0 8.800 4.400 4.400 0 0 0 0-8.800zM12 11.500a2.100 2.100 0 1 1 0 4.200 2.100 2.100 0 0 1 0-4.200z',
  eye: 'M12 5c5 0 8.700 3.300 10.700 7-2 3.700-5.700 7-10.700 7S3.300 15.700 1.300 12C3.300 8.300 7 5 12 5zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 10.300a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400z',
  map: 'M2 5.200 8 3l8 3 6-2.200V18.800L16 21l-8-3-6 2.200zM8.800 5.900v9.800l6.400 2.400V8.300z',
  pilot: 'M12 2l8 19-8-4.200L4 21z',
  base: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 4.800a7.200 7.200 0 0 1 6.900 5.200H5.100A7.200 7.200 0 0 1 12 4.800zM5.100 14h13.800a7.200 7.200 0 0 1-13.800 0z',
  tech: 'M7.500 2h9v3h-1.300v4L21.500 19l-2 3h-15l-2-3L8.800 9V5H7.500zM11.300 5v4.700L8.300 14.500h7.400l-3-4.800V5z',
  fleet: 'M2 8h9.500L16 3.500h3V9l3 3-3 3v5.500h-3L11.500 16H2l3-4z',
  market: 'M3 13h4.500v8H3zM9.800 8.500h4.500V21H9.800zM16.500 3h2L21 5.500V21h-4.500z',
  goal: 'M4 3h13l3 3v15H4zM7 7.300v2.200h2.200V7.300zM11 7.300v2.200h6V7.300zM7 11.300v2.200h2.200v-2.200zM11 11.300v2.200h6v-2.200zM7 15.300v2.200h2.200v-2.200zM11 15.300v2.200h6v-2.200z',
  flag: 'M3.500 2H6v1.200h15.500l-3 5 3 5H6V22H3.500zM8.500 5.400v2.800h3V5.400zM11.500 8.200V11h3V8.200zM14.500 5.400v2.800h2.300l1.700-2.800z',
  gear: 'M10 2h4l.6 3 2 1.100 2.900-1 2 3.400-2.300 2v3l2.300 2-2 3.400-2.900-1-2 1.100-.6 3h-4l-.6-3-2-1.100-2.900 1-2-3.400 2.300-2v-3l-2.300-2 2-3.400 2.900 1 2-1.100zM12 8.400a3.600 3.600 0 1 0 0 7.200 3.600 3.600 0 0 0 0-7.200z',
  help: 'M3 3h15l3 3v15H3zM8 9.700h2.800c0-1 .5-1.600 1.300-1.600s1.300.5 1.300 1.200c0 1.500-2.700 1.600-2.700 4.500h2.700c0-1.900 2.800-2 2.800-4.700 0-2-1.600-3.400-4-3.400C9.600 5.700 8 7.200 8 9.700zM10.600 15.200V18h2.900v-2.800z',
  info: 'M3 3h15l3 3v15H3zM10.500 6.200V9h3V6.200zM10.500 10.800V18h3v-7.200z',
  pad: 'M6 5.500h12l4 5.500v8.500h-3.200L14.500 15h-5l-4.300 4.500H2V11zM6 8.700v1.800H4.200v2H6v1.800h2v-1.800h1.800v-2H8V8.700zM15 10v2.600h3V10z',
  up: 'M12 2l9.500 10H16v5H8v-5H2.500zM8 18.800h8V22H8z',
  seat: 'M5 3h2.600v9H18.500v3.200H17V21h-2.600v-5.800H7.600V21H5z',
  exit: 'M3 3h11.500v4.500h-3V6H6v12h5.500v-1.500h3V21H3zM15 7.300 22 12l-7 4.700v-3H9v-3.400h6z',
  eden: 'M12 2.500c6 0 10.500 3 10.500 6.200S18 15 12 15 1.500 12 1.500 8.700 6 2.500 12 2.500zM12 5.500c-4 0-7 1.600-7 3.200S8 12 12 12s7-1.600 7-3.300-3-3.200-7-3.200zM10.300 16h3.400v4L12 22.500 10.300 20z',
  fix: 'M15.500 2A6.200 6.200 0 0 0 9.700 10.300L2.500 17.500v4h4l7.200-7.200A6.200 6.200 0 0 0 22 8.500L21.500 6.500l-3.700 3.400-2.900-.8-.8-2.900L17.500 2.500z',
  fist: 'M5 9.500h2.500V5h2.700v3.500h.7V3.800h2.700v4.700h.7V4.800H17v4.500h.6V6.500H20V15l-3 3.300V22H8.300v-3.700L4 14.500z',
  parcel: 'M12 1.800 21 6.500v11L12 22.200 3 17.500v-11zM5.600 9.300v6.600l5 2.600v-6.600zM12 4.700 7.300 7.200 12 9.700l4.700-2.500z',
  horn: 'M2.500 9H8l10-6.500v19L8 15v6H5v-6H2.500zM20 9h2.300v6H20z',
  shoe: 'M3 7l4.500 2.200L10.300 6l3.700 5 7.500 3.300V19H3zM3 20.300h18.500v1.500H3z',
  mask: 'M2.500 5h19v7l-5 8h-9l-5-8zM5.700 9v3.200h5L9.500 9zM18.300 9v3.200h-5L14.500 9z',
  seat: 'M5.500 2h4.300v9.500H18.500V16H16v6h-3v-6H5.500z',
  stand: 'M9.800 1.800h4.400v4.400H9.800zM7 7.700h10v7.500h-2V22h-2.200v-6h-1.600v6H9v-6.800H7z',
  mute: 'M3 8.800h4L13 4v16l-6-4.800H3zM15 9.700l1.800-1.800 2.300 2.300 2.300-2.300L23 9.700 20.800 12l2.200 2.300-1.600 1.800-2.300-2.300-2.300 2.300-1.800-1.800 2.300-2.300z',
  paint: 'M12 1.800l6 8.700a7.200 7.200 0 1 1-12 0zM9 13.200A3.800 3.800 0 0 0 12.500 19v-2.200a1.900 1.900 0 0 1-1.600-2.600z',
  storm: 'M3 3h18l-2.500 4.200H6zM7 9h10.500L15 13.200H9.500zM11 15h4.500l-5 7z',
  tower: 'M9 2h4.500L16 4.500V20h3v2H5v-2h4zM11 5.500V8h2.700V5.500zM11 10v2.500h2.700V10zM11 14.500V17h2.700v-2.500z',
  can: 'M7.500 2h9l1.500 3v14l-1.500 3h-9L6 19V5zM8.500 8v8h7V8z',
  snack: 'M5 2l1.800 1.400L8.600 2l1.700 1.400L12 2l1.700 1.400L15.400 2l1.800 1.400L19 2l-1.200 10L19 22l-1.800-1.400-1.800 1.400-1.700-1.400L12 22l-1.700-1.400L8.600 22l-1.800-1.400L5 22l1.200-10zM12 8.500c-2.500 0-4 1.500-4 3.500s1.500 3.500 4 3.500 4-1.500 4-3.500-1.500-3.500-4-3.500z',
  cards: 'M8 2h12v16h-3v-2h1V4h-8v1H8zM4 6h11v16H4zM9.500 10l-2.500 4 2.500 4 2.500-4z',
  gem: 'M12 2l7 10-7 10-7-10zM12 6.500 8.200 12l3.800 5.500z',
  crew: '<path fill="none" stroke="currentColor" stroke-width="2.800" d="M4 3.500 17 17M20 3.500 7 17M13.500 20.500l7-7M3.500 13.500l7 7"/>',
};
export const icon = (name, cls = '') => { const p = I[name] || I.chev; return `<svg class="gi ${cls}" viewBox="0 0 24 24" aria-hidden="true">${p[0] === '<' ? p : `<path fill-rule="evenodd" d="${p}"/>`}</svg>`; };
// the same shape for a canvas (fill it with the 'evenodd' rule)
const paths = {};
export const glyph = (name) => (paths[name] ||= new Path2D(I[name]));

// which shape stands for a vehicle until its picture is taken, and for each contact on the phone
const KIND = { taxi: 'taxi', tokyotaxi: 'taxi', londoncab: 'taxi', van: 'van', minivan: 'van', ambulance: 'van', truck: 'truck', firetruck: 'truck', motorbike: 'moto', moped: 'moto', policebike: 'moto', bicycle: 'bike', skateboard: 'board', jetski: 'boat', speedboat: 'boat', fishingboat: 'boat', glider: 'glider', plane: 'plane' };
export const vehicleIcon = (type) => KIND[type] || 'car';
export const CONTACT_ICON = { rosa: 'taxi', pip: 'parcel', kiko: 'moto', vee: 'fist', mika: 'horn', jun: 'shoe', fixer: 'mask' };

// ---------------- PICTURES OF THE REAL VEHICLES
// One small photo of the 3D model the street would bring you, taken once a session between two frames and kept as an
// image. Only vehicles you own are asked for (each is a model to load: the whole price list would cost a phone dearly).
const W = 240, H = 150, shots = new Map();
let queue = Promise.resolve();
export function vehicleShot(app, type, ready) {
  if (shots.has(type)) return shots.get(type);
  shots.set(type, null);
  queue = queue.then(() => vehicleModel(type, ownModel(type))).then((m) => shoot(app.renderer, m, app.earthView?.osm?.U)).then((url) => { shots.set(type, url); ready?.(); })
    .catch((e) => console.warn(`picture of ${type}: ${e?.message || e}`)); // (its icon stays)
  return null;
}
let studio = null;
async function shoot(R, model, U) {
  if (!studio) {
    const scene = new THREE.Scene(), key = new THREE.DirectionalLight(0xfff2dd, 3.4), fill = new THREE.HemisphereLight(0xffffff, 0x6d6a80, 2.2);
    key.position.set(-3, 6, -4);
    scene.add(key, fill);
    studio = { scene, cam: new THREE.PerspectiveCamera(22, W / H, 0.1, 200), rt: new THREE.WebGLRenderTarget(W * 2, H * 2, { samples: 4 }) };
  }
  const { scene, cam, rt } = studio, box = new THREE.Box3(), c = new THREE.Vector3(), s = new THREE.Vector3();
  scene.add(model); model.position.set(0, 0, 0); model.updateMatrixWorld(true);
  box.setFromObject(model).getCenter(c); box.getSize(s);
  const r = Math.max(s.z * 0.42 + s.x * 0.3, s.y * 0.9) + 0.15;
  cam.position.set(c.x - r * 4.2, c.y + r * 1.5, c.z - r * 3.6); cam.lookAt(c); cam.updateMatrixWorld(true);
  // (its shaders first, in the background: asked for as it was drawn, the menu stood still for a second or two)
  const was = R.getRenderTarget(); let made = null;
  try { R.setRenderTarget(rt); made = R.compileAsync(scene, cam); } finally { R.setRenderTarget(was); }
  try { await made; } catch { /* (made as it is drawn, then) */ }
  // the street's own state is put back exactly as it was: this runs between two of its frames
  const old = { rt: R.getRenderTarget(), col: R.getClearColor(new THREE.Color()), a: R.getClearAlpha(), auto: R.autoClear, sh: R.shadowMap.autoUpdate, night: U?.uNight?.value };
  const px = new Uint8Array(W * H * 16); let read = null;
  try {
    if (U?.uNight) U.uNight.value = 0; // (always a daylight picture, whatever the hour outside)
    R.setRenderTarget(rt); R.setClearColor(0, 0); R.autoClear = true; R.shadowMap.autoUpdate = false;
    R.render(scene, cam);
    read = R.readRenderTargetPixelsAsync(rt, 0, 0, W * 2, H * 2, px);
  } finally {
    if (U?.uNight) U.uNight.value = old.night;
    R.setRenderTarget(old.rt); R.setClearColor(old.col, old.a); R.autoClear = old.auto; R.shadowMap.autoUpdate = old.sh;
    scene.remove(model);
  }
  await read;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'), im = (cv.width = W * 2, cv.height = H * 2, g.createImageData(W * 2, H * 2)), D = im.data, row = W * 8; let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
  // (the target holds linear light, bottom row first)
  for (let y = 0; y < H * 2; y++) for (let i = 0; i < row; i += 4) {
    const a = (H * 2 - 1 - y) * row + i, b = y * row + i;
    for (let k = 0; k < 3; k++) D[b + k] = 255 * Math.pow(px[a + k] / 255, 1 / 2.5); // (a touch lifted: the tile is small)
    D[b + 3] = px[a + 3];
    if (px[a + 3] > 20) { const x = i / 4; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  g.putImageData(im, 0, 0);
  if (x1 <= x0) throw new Error('nothing drawn'); // (its icon stays)
  // cut to what was drawn, so a moped fills its tile as a bus does
  const out = document.createElement('canvas'), w = x1 - x0 + 1, h = y1 - y0 + 1;
  out.width = W; out.height = Math.round(W * h / w); out.getContext('2d').drawImage(cv, x0, y0, w, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/webp', 0.85);
}
