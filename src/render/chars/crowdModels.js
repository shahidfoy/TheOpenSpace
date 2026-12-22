// THE CROWD'S VRoid MODELS, and what each one looks like from a distance.
//
// Pedestrians and street crews within ~40 m are drawn with these VRoid characters (npcVrm.js); everyone further
// off is the light instanced kit (osm/streetPeople.js). So that nobody changes as they cross that line, a person's
// model is picked when their look is made (fitLook, called at the end of streetPeople's makeLook), and the model's
// cut decides the distant figure's: sex, hairstyle, top, bottom, socks and boots, height. Hats, bags, scarves,
// glasses, face masks, prints, trims and other extras the models don't wear are left off; a dress or bodysuit is
// one colour. Colours need no matching: up close the
// model's clothes, hair and skin are recoloured to the look's own (npcRecolor).
//
// Files and licences: public/characters/CREDITS.txt. arch: how likely the model is for each style of pedestrian
// (streetPeople's ARCH), 0 or missing = never. h: the model's own height in metres (measured), so the far figure
// can be sized to what the near one will be.

export const CROWD = [
  // the playable characters, in their street-plausible outfits
  { key: 'rachael:goth', file: 'rachael.vrm', h: 1.65, fem: true, arch: { street: 2, y2k: 4, casual: 1, smart: 1 },
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', thighHigh: true, boots: true } },
  { key: 'remi:hoodie', file: 'outfits/remi_hoodie.vrm', h: 1.78, fem: true, arch: { street: 4, casual: 4, y2k: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'remi:dress', file: 'outfits/remi_dress.vrm', h: 1.79, fem: true, arch: { smart: 4, office: 2, casual: 2 },
    shape: { hair: 'bob', top: 'shirt', bottom: 'longSkirt', boots: true, dress: true } },
  { key: 'remi:rider', file: 'outfits/remi_rider.vrm', h: 1.78, fem: true, arch: { y2k: 3, street: 2 },
    shape: { hair: 'bob', top: 'jacket', bottom: 'trousers', boots: true, suit: true, closed: true } },
  { key: 'emo:hoodie', file: 'emo.vrm', h: 1.81, fem: false, arch: { street: 3, casual: 3, y2k: 2 }, cleanFace: true, // (without his face paint: a passer-by, not Kuro)
    shape: { hair: 'messy', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'ao:stylish', file: 'ao.vrm', h: 1.55, fem: true, arch: { y2k: 3, street: 2, casual: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'skirt', thighHigh: true, boots: true, closed: true } },
  { key: 'ao:gal', file: 'outfits/ao_gal.vrm', h: 1.55, fem: true, arch: { y2k: 4, street: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'skirt', thighHigh: true, boots: true, closed: true } },
  { key: 'clara:street', file: 'clara.vrm', h: 1.61, fem: true, arch: { y2k: 3, street: 2 },
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', thighHigh: true, boots: true, dress: true } },
  { key: 'm9:tech', file: 'm9.vrm', h: 1.81, fem: true, arch: { street: 3, y2k: 3, casual: 1 },
    shape: { hair: 'short', top: 'crop', bottom: 'trousers' } },
  { key: 'akane:hoodie', file: 'akane.vrm', h: 1.66, fem: true, arch: { street: 3, y2k: 2, casual: 2 }, // (h without the ears)
    shape: { hair: 'twin', top: 'jacket', bottom: 'shorts', boots: true } },
  { key: 'himari:everyday', file: 'himari.vrm', h: 1.67, fem: true, arch: { casual: 4, street: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'shorts', thighHigh: true, closed: true } },
  { key: 'nemesia:pajamas', file: 'nemesia.vrm', h: 1.19, fem: true, arch: { casual: 2, street: 1 },
    shape: { hair: 'long', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'tsunoko:coat', file: 'tsunoko.vrm', h: 1.45, fem: true, arch: { school: 2, casual: 2, smart: 2 }, // (h without the horns)
    shape: { hair: 'long', top: 'coat', bottom: 'skirt' } },
  { key: 'jiangshi:maid', file: 'jiangshi.vrm', h: 1.37, fem: true, arch: { y2k: 2 }, // (a maid-café promoter)
    shape: { hair: 'long', top: 'shirt', bottom: 'skirt', boots: true, dress: true } },
  { key: 'tbb:uniform', file: 'tbb.vrm', h: 2.03, fem: false, arch: { school: 3, office: 3, smart: 2 },
    shape: { hair: 'short', top: 'shirt', bottom: 'trousers' } },
  { key: 'actor5:coat', file: 'actor5.vrm', h: 1.79, fem: false, arch: { y2k: 2, smart: 1 },
    shape: { hair: 'side', top: 'jacket', bottom: 'trousers', boots: true } },
  { key: 'actor3:butler', file: 'actor3.vrm', h: 1.91, fem: false, arch: { smart: 4, office: 3 },
    shape: { hair: 'short', top: 'blazer', bottom: 'trousers' } },
  // the crowd's own (public/characters/crowd/)
  { key: 'crowd:kalgang', file: 'crowd/kalgang.vrm', h: 1.77, fem: false, arch: { street: 4, casual: 3, y2k: 1 },
    shape: { hair: 'messy', top: 'hoodie', bottom: 'shorts', closed: true } },
  { key: 'crowd:blue', file: 'crowd/blue.vrm', h: 1.86, fem: false, arch: { street: 4, casual: 3, y2k: 2 },
    shape: { hair: 'side', top: 'hoodie', bottom: 'trousers', closed: true } },
  { key: 'crowd:yesterday', file: 'crowd/yesterday.vrm', h: 1.64, fem: false, arch: { office: 5, smart: 4, casual: 1 },
    shape: { hair: 'side', top: 'blazer', bottom: 'trousers' } },
  { key: 'crowd:distil', file: 'crowd/distil.vrm', h: 1.79, fem: false, arch: { street: 3, casual: 2, y2k: 2 },
    shape: { hair: 'short', top: 'track', bottom: 'trousers', closed: true } },
  { key: 'crowd:haku', file: 'crowd/haku.vrm', h: 1.77, fem: false, arch: { y2k: 4, street: 2 },
    shape: { hair: 'wolf', top: 'tee', bottom: 'shorts', thighHigh: true, boots: true } },
  { key: 'crowd:clara', file: 'crowd/clara.vrm', h: 1.68, fem: true, arch: { street: 3, casual: 3, y2k: 2 },
    shape: { hair: 'bob', top: 'hoodie', bottom: 'shorts', closed: true } },
  { key: 'crowd:sofia', file: 'crowd/sofia.vrm', h: 1.31, fem: true, arch: { y2k: 3, casual: 2, smart: 1 },
    shape: { hair: 'twin', top: 'shirt', bottom: 'skirt', dress: true } },
  { key: 'crowd:shamu', file: 'crowd/shamu.vrm', h: 1.75, fem: true, arch: { casual: 4, street: 3 },
    shape: { hair: 'bob', top: 'jacket', bottom: 'trousers', closed: true } },
  { key: 'crowd:yumewatari', file: 'crowd/yumewatari.vrm', h: 1.54, fem: true, arch: { school: 4, casual: 3, smart: 2 },
    shape: { hair: 'long', top: 'jacket', bottom: 'skirt', thighHigh: true } },
  { key: 'crowd:misa', file: 'crowd/misa.vrm', h: 1.57, fem: true, arch: { school: 4, office: 2, smart: 2 },
    shape: { hair: 'long', top: 'blazer', bottom: 'skirt', thighHigh: true } },
  { key: 'crowd:school', file: 'crowd/school.vrm', h: 2.27, fem: true, arch: { school: 4, casual: 2, office: 1 },
    shape: { hair: 'bob', top: 'shirt', bottom: 'skirt' } },
];

// the height a model is drawn at: its own, brought into a believable street range (a 2.27 m model is scaled down,
// a 1.31 m one up), then the look's small personal variation on top
const HEIGHT = [1.52, 1.84];
export const drawnHeight = (e) => Math.min(HEIGHT[1], Math.max(HEIGHT[0], e.h || 1.7));

// the model for a look: by its style (arch), a stable pick from its signature
export function pickModel(L, pool = CROWD) {
  const ws = pool.map((e) => e.arch?.[L.arch] || 0);
  let tot = ws.reduce((a, b) => a + b, 0);
  if (!tot) { ws.fill(1); tot = ws.length; }
  let h = 0; for (const ch of String(L.sig || L.arch + Math.random())) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  let r = (h % 1000) / 1000 * tot;
  for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}

// make the distant look match the model it will be up close
export function fitLook(L, e = pickModel(L)) {
  const S = e.shape;
  L._vrm = e;
  L.fem = e.fem;
  L.hair = S.hair; L.top = S.top; L.bottom = S.bottom;
  L.thighHigh = !!S.thighHigh; L.boots = !!S.boots;
  L.hat = null; L.headAcc = null; L.bag = null; L.scarf = false; L.glasses = false; L.faceMask = null;
  L.tie = false; L.belt = false; L.phones = false; L.neckPhones = false; L.chain = false; L.strap = false;
  L.old = false;
  // what the models can't show: prints, contrast trims; and what they show as one piece
  L.printC = null; L.trim = null;
  if (S.closed) L.shirt = L.jacket.clone();               // zipped up: no shirt showing at the front
  if (S.dress) L.skirt = (L.top === 'tee' || L.top === 'shirt' ? L.shirt : L.jacket).clone(); // a one-piece dress
  if (S.suit) L.legs = L.jacket.clone();                  // a one-piece bodysuit
  // the far figure stands as tall as the near one will (the instanced person is ~1.69 m at size 1)
  L.size = drawnHeight(e) / 1.69 * (0.97 + Math.random() * 0.06);
  L.build = (e.fem ? 0.9 : 0.98) + Math.random() * 0.12;
  return L;
}
