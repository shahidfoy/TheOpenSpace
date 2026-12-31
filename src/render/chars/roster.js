// WHO THERE IS TO PLAY. It pulls in nothing heavy, so the start menu can ask before the game is there.
import { defs, mine } from '../../creator/mine.js';

export const BASE = '/characters/';
// Each character has one or more outfits: separate VRM models of the same character published by its creator
// (every outfit's file and licence is listed in public/characters/CREDITS.txt). The first outfit is the default,
// and the first character is who you are until you pick someone (Kuro): in the start menu, the first time (ui/firstPick.js), or in Eden's wardrobe.
export const CHARACTERS = [
  { id: 'emo', name: 'Kuro', thumb: 'emo.png', blurb: 'Hoodie runner · steady', by: 'Em0 MFXXX',
    outfits: [{ id: 'hoodie', name: 'Hoodie', file: 'emo.vrm', thumb: 'emo.png' }] },
  { id: 'rachael', name: 'Rachael', thumb: 'rachael.png', blurb: 'Goth vampire · agile', by: 'Banjo Boi',
    outfits: [
      { id: 'goth', name: 'Goth', file: 'rachael.vrm', thumb: 'rachael.png' },
      { id: 'vampire', name: 'Vampire Dress', file: 'outfits/rachael_vampire.vrm', thumb: 'outfits/rachael_vampire.jpg' },
      { id: 'dream', name: 'Dream', file: 'outfits/rachael_dream.vrm', thumb: 'outfits/rachael_dream.jpg' },
      { id: 'xmas', name: 'Christmas', file: 'outfits/rachael_xmas.vrm', thumb: 'outfits/rachael_xmas.jpg' },
    ] },
  { id: 'remi', name: 'Ayame Remi', thumb: 'outfits/remi_hoodie.jpg', blurb: 'Light on her feet', by: 'ゔぁんそこ',
    outfits: [
      { id: 'hoodie', name: 'Hoodie', file: 'outfits/remi_hoodie.vrm', thumb: 'outfits/remi_hoodie.jpg' },
      { id: 'rider', name: 'Rider Suit', file: 'outfits/remi_rider.vrm', thumb: 'outfits/remi_rider.jpg' },
      { id: 'ninja', name: 'Ninja', file: 'outfits/remi_ninja.vrm', thumb: 'outfits/remi_ninja.jpg' },
      { id: 'coat', name: 'Long Coat', file: 'outfits/remi_coat.vrm', thumb: 'outfits/remi_coat.jpg' },
      { id: 'cat', name: 'Black Cat', file: 'outfits/remi_cat.vrm', thumb: 'outfits/remi_cat.jpg' },
      { id: 'dress', name: 'Black Dress', file: 'outfits/remi_dress.vrm', thumb: 'outfits/remi_dress.jpg' },
      { id: 'yukata', name: 'Yukata', file: 'outfits/remi_yukata.vrm', thumb: 'outfits/remi_yukata.jpg' },
      { id: 'swim', name: 'Summer Swimsuit', file: 'remi.vrm', thumb: 'remi.jpg' },
    ] },
  // the game's own two leads (made for it in VRoid Studio and Blender: blender/leads)
  { id: 'toma', name: 'Toma', thumb: 'toma.jpg', blurb: 'Stray Wolf · machine arm', by: 'The Open Space',
    outfits: [{ id: 'wolf', name: 'Stray Wolf', file: 'toma.vrm', thumb: 'toma.jpg' }] },
  { id: 'sena', name: 'Sena', thumb: 'sena.jpg', blurb: 'Shrine Fox · machine leg', by: 'The Open Space',
    outfits: [{ id: 'fox', name: 'Shrine Fox', file: 'sena.vrm', thumb: 'sena.jpg' }] },
  // joined from VRoid Hub in v0.8 (licences in public/characters/CREDITS.txt; portraits rendered in game)
  { id: 'ao', name: 'Ao', thumb: 'ao.jpg', blurb: 'Street style · quick', by: '白い白米',
    outfits: [
      { id: 'stylish', name: 'Stylish', file: 'ao.vrm', thumb: 'ao.jpg' },
      { id: 'gal', name: 'Gal', file: 'outfits/ao_gal.vrm', thumb: 'outfits/ao_gal.jpg' },
    ] },
  { id: 'clara', name: 'Clara Eterna', thumb: 'clara.jpg', blurb: 'Masked streetwear', by: 'Xeno',
    outfits: [{ id: 'street', name: 'Streetwear', file: 'clara.vrm', thumb: 'clara.jpg' }] },
  { id: 'm9', name: 'M9-200', thumb: 'm9.jpg', blurb: 'Android · techwear', by: 'MercuriusAgency',
    outfits: [{ id: 'tech', name: 'Techwear', file: 'm9.vrm', thumb: 'm9.jpg' }] },
  { id: 'akane', name: 'Akane', thumb: 'akane.jpg', blurb: 'Dog ears · hoodie', by: '赤山みんと',
    outfits: [{ id: 'hoodie', name: 'Hoodie', file: 'akane.vrm', thumb: 'akane.jpg' }] },
  { id: 'himari', name: 'Himari', thumb: 'himari.jpg', blurb: 'Sunny · everyday', by: 'ゔぁんそこ',
    outfits: [{ id: 'everyday', name: 'Everyday', file: 'himari.vrm', thumb: 'himari.jpg' }] },
  { id: 'nemesia', name: 'Nemesia', thumb: 'nemesia.jpg', blurb: 'Gothic · night owl', by: 'あわ',
    outfits: [{ id: 'pajamas', name: 'Pajamas', file: 'nemesia.vrm', thumb: 'nemesia.jpg' }] },
  { id: 'tsunoko', name: 'Tsunoko', thumb: 'tsunoko.jpg', blurb: 'Horned · quiet', by: 'ryosios',
    outfits: [{ id: 'coat', name: 'Coat', file: 'tsunoko.vrm', thumb: 'tsunoko.jpg' }] },
  { id: 'jiangshi', name: 'Jiangshi Maid', thumb: 'jiangshi.jpg', blurb: 'Undead · on duty', by: 'ryosios',
    outfits: [{ id: 'maid', name: 'Maid', file: 'jiangshi.vrm', thumb: 'jiangshi.jpg' }] },
  { id: 'tbb', name: 'TBB', thumb: 'tbb.jpg', blurb: 'Student · steady', by: 'GratiaXJuan',
    outfits: [{ id: 'uniform', name: 'Uniform', file: 'tbb.vrm', thumb: 'tbb.jpg' }] },
  { id: 'actor5', name: 'Actor5', thumb: 'actor5.jpg', blurb: 'Vampire coat', by: 'つあ',
    outfits: [{ id: 'coat', name: 'Coat', file: 'actor5.vrm', thumb: 'actor5.jpg' }] },
  { id: 'actor3', name: 'Actor3', thumb: 'actor3.jpg', blurb: 'Butler · composed', by: 'つあ',
    outfits: [{ id: 'butler', name: 'Butler', file: 'actor3.vrm', thumb: 'actor3.jpg' }] },
];
// and those the player made (creator/mine.js), after everybody else
const own = () => { const k = CHARACTERS.findIndex((c) => c.made); if (k >= 0) CHARACTERS.length = k; CHARACTERS.push(...defs()); };
own(); mine.on.add(own);
export const picOf = (thumb) => (thumb.startsWith('data:') ? thumb : BASE + thumb);

// Is this a new player, still to say who they are (ui/firstPick.js)?
const CHAR_KEY = 'openspace_char2', SAVE_KEY = 'openspace_save_v1';
let told = false; // (a browser that keeps nothing: asked once, all the same)
export const decided = () => { told = true; };
// (a game from before this was asked, once begun, goes on with who they were)
export function undecided(store = globalThis.localStorage) {
  if (told) return false;
  try { return !store.getItem(CHAR_KEY) && !JSON.parse(store.getItem(SAVE_KEY) || '{}')?.seenIntro; } catch { return false; }
}
