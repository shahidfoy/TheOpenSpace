// WHAT THERE IS TO CHOOSE FROM in the character creator, as plain facts: names, who it is made for, what it can be worn with.
// The making of it is in wardrobe.js and pieces.js, which the screen does not need to load. A name here is also what a saved
// character says (recipe.js), so a piece may be added (at the end: the random looks count on the order), but not renamed.

// who: F, M or both. cut: 'short' ends above any waistband, 'shirt' is tucked in or worn out, 'loose' hangs over, 'tuck' always in, 'over' closes over the bottom.
// bulk: too thick to go under a coat. short: its sleeves end above the elbow, or it has none
const top = (who, cut, x) => ({ who, cut, ...x });
export const TOPS = {
  'Cropped top with print': top('F', 'short'), 'Sleeveless shirt': top('FM', 'shirt'), 'Vest': top('FM', 'shirt'), 'V-neck shirt': top('FM', 'shirt'), 'Hoodie': top('FM', 'loose', { bulk: 1 }),
  'Cropped hoodie': top('F', 'short', { bulk: 1 }), 'Sleeveless hoodie': top('FM', 'loose', { bulk: 1, short: 1 }), 'Big hoodie': top('FM', 'loose', { bulk: 1 }), 'Off-shoulder knit': top('F', 'short', { bulk: 1 }), 'Long off-shoulder knit': top('F', 'shirt', { bulk: 1 }),
  'Corset over a blouse': top('F', 'over', { hold: 1 }), 'Bodice over a blouse': top('F', 'tuck', { short: 1, hold: 1 }), 'Sailor top': top('F', 'shirt', { short: 1 }), 'Evening top': top('F', 'shirt', { hold: 1 }), 'V-neck evening top': top('F', 'shirt', { hold: 1 }),
  'Sweetheart top': top('F', 'shirt', { hold: 1 }), 'Rash top': top('FM', 'tuck'), 'Sporty swim top': top('F', 'short', { swim: 1 }), 'Halter swim top': top('F', 'short', { swim: 1 }), 'Bare chest': top('M', 'short', { none: 1 }),
  'T-shirt': top('FM', 'shirt', { short: 1 }), 'T-shirt with print': top('FM', 'shirt', { short: 1 }), 'Striped T-shirt': top('FM', 'shirt', { short: 1 }), 'Ringer T-shirt': top('FM', 'shirt', { short: 1 }), 'Big T-shirt': top('FM', 'loose', { bulk: 1, short: 1 }), 'Cropped T-shirt': top('F', 'short', { short: 1 }), 'Gothic corset top': top('F', 'shirt', { hold: 1.7 }), 'Plain sports top': top('F', 'short'), 'Cropped hoodie, no shirt': top('F', 'short', { bulk: 1 }), /* (this and the plain fitted shorts: the least there is to wear, to dress further in another program) */
};
// waist: where the top edge is. shape: 'legs' close, 'wide' trousers (they go over the shoes), 'shorts', 'skirt', 'long'. hem: how far down the leg shorts reach, on a woman and on a man (as in wardrobe.js)
const bottom = (who, waist, shape, x) => ({ who, waist, shape, ...x });
export const BOTTOMS = {
  'Cargo trousers': bottom('FM', .12, 'wide'), 'Camouflage cargo trousers': bottom('FM', .12, 'wide'), 'Loose cargo trousers': bottom('FM', .10, 'wide'), 'Shorts': bottom('FM', .11, 'shorts', { hem: [.21, .21] }), 'Long shorts': bottom('FM', .11, 'shorts', { hem: [.40, .40] }),
  'Beach shorts': bottom('FM', .14, 'shorts', { hem: [.24, .34] }), 'Leggings': bottom('FM', .12, 'legs'), 'Mesh leggings and shorts': bottom('F', .11, 'legs'), 'Pleated skirt': bottom('F', .10, 'skirt'), 'High pleated skirt': bottom('F', .215, 'skirt'),
  'Straight skirt': bottom('F', .12, 'skirt'), 'High straight skirt': bottom('F', .215, 'skirt'), 'Flared skirt': bottom('F', .215, 'skirt'), 'Layered skirt': bottom('F', .10, 'skirt'), 'Frilly skirt': bottom('F', .215, 'skirt'),
  'Evening skirt': bottom('F', .215, 'long'), 'Full evening skirt': bottom('F', .215, 'long'), 'Swim shorts': bottom('F', .17, 'legs', { swim: 1 }), 'Wrap skirt': bottom('F', .08, 'skirt', { swim: 1 }), 'Plain fitted shorts': bottom('FM', .11, 'shorts', { hem: [.21, .17] }),
};
export const COATS = { 'Puffer jacket': { who: 'FM', fat: 1 }, 'Cropped puffer jacket': { who: 'F', fat: 1 }, 'Racing jacket': { who: 'FM' }, 'Biker jacket': { who: 'FM' }, 'Long coat': { who: 'FM', long: 1 } };
export const SHOES = ['Trainers', 'Boots', 'Tall boots', 'Barefoot'];

export const MENS = ['messy', 'wolf', 'short', 'locs', 'tousled', 'swept', 'topknot', 'ronin', 'mohawk', 'mane']; // (suggested first for a man; anybody may wear any)
export const HAIRS = {
  messy: 'Messy', wolf: 'Wolf cut', round: 'Round bob', sharp: 'Sharp bob', short: 'Short', long: 'Long', side: 'Side ponytail', twin: 'Twin tails', braids: 'Two braids', sidebraid: 'Side braid', whip: 'High braid', crown: 'Braided crown', buns: 'Space buns', boxbraids: 'Box braids', locs: 'Locs', swept: 'Swept', tousled: 'Tousled waves', topknot: 'Topknot', ronin: 'Ponytail', mohawk: 'Mohawk', mane: 'Long mane',
};

// THE GEAR, by the number it was reviewed under. A place holds one thing. dye: the names of its colours, in the order they are offered
const g = (n, name, ...dye) => ({ n, name, dye });
export const GEAR = {
  head: ['Headwear', [g(17, 'Cat ears', 'col', 'inner'), g(18, 'Fox ears', 'col', 'tip'), g(19, 'Wolf ears', 'col', 'tip'), g(20, 'Bunny ears', 'col', 'inner'), g(21, 'Bear ears', 'col', 'inner'), g(62, 'Ear fins', 'col', 'glow'), g(24, 'Cat headset', 'col', 'glow'), g(25, 'Headset', 'col', 'glow'), g(26, 'Cap', 'col', 'logo'), g(27, 'Cap, backwards', 'col', 'brim'), g(28, 'Beanie', 'col', 'tag'), g(29, 'Bucket hat', 'col', 'band'), g(55, 'Cog top hat', 'col', 'band'), g(15, 'Goggles', 'col', 'lens'), g(54, 'Brass goggles', 'strap', 'lens'), g(23, 'Ribbon', 'col'), g(16, 'Halo', 'glow'), g(22, 'Horns', 'col', 'tip'), g(49, 'Short horns', 'col', 'tip'), g(50, 'Ram horns', 'col', 'tip'), g(52, 'Dragon horns', 'col', 'tip'), g(53, 'Neon horns', 'col', 'tip'), g(51, 'Antlers', 'col', 'tip')]],
  face: ['Masks and faces', [g(4, 'Zip-tooth mask', 'col', 'glow'), g(5, 'Light-up mask', 'col', 'glow'), g(6, 'Cat mask', 'col', 'alt'), g(2, 'Oni mask', 'col', 'trim'), g(1, 'Respirator', 'col', 'glow'), g(57, 'Brass gas mask', 'col', 'glow'), g(75, 'Robot face', 'glow'), g(77, 'Half robot face', 'glow'), g(79, 'Quarter robot face', 'glow'), g(80, 'Robot jaw', 'glow'), g(78, 'Half clockwork face', 'glow'), g(76, 'Screen face', 'glow'), g(87, 'Screen face, happy', 'glow'), g(88, 'Screen face, angry', 'glow')]],
  eyewear: ['Glasses and eyewear', [g(9, 'Aviators', 'col', 'lens'), g(10, 'Cat-eye', 'col', 'lens'), g(11, 'Round', 'col', 'lens'), g(12, 'Slim', 'col', 'lens'), g(13, 'Square', 'col', 'lens'), g(43, 'Round wire', 'col'), g(44, 'Big round', 'col'), g(45, 'Six-sided', 'col'), g(46, 'Half-rim', 'col'), g(47, 'Thick square', 'col'), g(48, 'Clear cat-eye', 'col'), g(14, 'Shield', 'col', 'lens'), g(8, 'Light visor', 'glow'), g(63, 'One-eye scanner', 'col', 'glow'), g(56, 'Brass eyepiece', 'lens'), g(64, 'Face lights', 'glow')]],
  neck: ['Neck', [g(30, 'Choker', 'col', 'glow'), g(31, 'Chain', 'col'), g(65, 'Lit collar', 'col', 'glow')]],
  back: ['Shoulders and back', [g(32, 'Harness', 'col', 'glow'), g(59, 'Brass shoulder plate'), g(67, 'Lit shoulder plate', 'glow'), g(61, 'Clockwork wings'), g(69, 'Light wings', 'glow')]],
  // (company, not clothing: it touches nothing, so nothing rules it out. In the creator it has a tab of its own)
  drone: ['Drones', [[68, 'Winged eye'], [89, 'Kitten'], [90, 'Quadcopter'], [91, 'Ghost'], [92, 'Flying saucer'], [93, 'Bat eye'], [94, 'Pumpkin rocket'], [95, 'Witch ghost'], [96, 'Egg'], [97, 'Orbiter'], [98, 'Hopper'], [99, 'Little copter']].map(([n, name]) => g(n, name, 'col', 'alt', 'glow'))],
  waist: ['Bags and belts', [g(33, 'Fanny pack', 'col', 'glow'), g(34, 'Fanny pack, across', 'col', 'glow'), g(35, 'Mini fanny pack', 'col', 'alt'), g(36, 'Belt with pouches', 'col', 'glow'), g(37, 'Belt with chain', 'col', 'chain'), g(38, 'Thigh strap', 'col', 'glow'), g(60, 'Pocket watch')]],
  hands: ['Hands', [g(40, 'Fingerless gloves', 'col', 'glow'), g(41, 'Full gloves', 'col', 'alt'), g(39, 'Wrist screen', 'col', 'glow')]],
  arms: ['Robot arms', [g(66, 'Robot arm', 'glow'), g(70, 'Both robot arms', 'glow'), g(81, 'Robot forearm', 'glow'), g(71, 'Clockwork arm', 'glow'), g(82, 'Clockwork forearm', 'glow')]],
  legs: ['Robot legs', [g(72, 'Robot leg', 'glow'), g(83, 'Whole robot leg', 'glow'), g(84, 'Both robot legs', 'glow'), g(85, 'Robot shin', 'glow'), g(74, 'Clockwork leg', 'glow'), g(86, 'Clockwork shin', 'glow')]],
  tail: ['Tails', [g(42, 'Fox tail', 'col', 'tip'), g(102, 'Wolf tail', 'col', 'tip'), g(101, 'Cat tail', 'col', 'tip'), g(100, 'Bunny tail', 'col', 'tip')]],
};
// THE ORDER ON THE SCREEN: like beside like, a line to a kind. (the lists above keep theirs: the random looks count on it.) A new piece goes in both
export const ORDER = {
  top: ['T-shirt', 'T-shirt with print', 'Striped T-shirt', 'Ringer T-shirt', 'Big T-shirt', 'Cropped T-shirt',
    'Cropped top with print', 'Plain sports top', 'Sleeveless shirt', 'Vest', 'V-neck shirt',
    'Hoodie', 'Big hoodie', 'Sleeveless hoodie', 'Cropped hoodie', 'Cropped hoodie, no shirt',
    'Off-shoulder knit', 'Long off-shoulder knit',
    'Sailor top', 'Bodice over a blouse', 'Corset over a blouse', 'Gothic corset top', 'Sweetheart top', 'Evening top', 'V-neck evening top',
    'Rash top', 'Sporty swim top', 'Halter swim top', 'Bare chest'],
  bottom: ['Cargo trousers', 'Camouflage cargo trousers', 'Loose cargo trousers',
    'Leggings', 'Mesh leggings and shorts',
    'Shorts', 'Long shorts', 'Plain fitted shorts',
    'Pleated skirt', 'High pleated skirt', 'Straight skirt', 'High straight skirt', 'Flared skirt', 'Layered skirt', 'Frilly skirt', 'Evening skirt', 'Full evening skirt',
    'Beach shorts', 'Swim shorts', 'Wrap skirt'],
  hair: ['round', 'sharp', 'long', 'side', 'twin', 'buns', 'braids', 'sidebraid', 'whip', 'crown', 'boxbraids',
    'short', 'messy', 'tousled', 'swept', 'wolf', 'mane', 'ronin', 'topknot', 'mohawk', 'locs'],
  drone: [68, 93, 89, 98, 91, 95, 94, 90, 99, 92, 96, 97],
};
export const inOrder = (k, list, of = (x) => x) => (ORDER[k] ? [...list].sort((a, b) => ORDER[k].indexOf(of(a)) - ORDER[k].indexOf(of(b))) : list);
export const PLACES = Object.keys(GEAR);
export const gearOf = (n) => { for (const p of PLACES) { const x = GEAR[p][1].find((q) => q.n === n); if (x) return { ...x, place: p }; } return null; };
export const DYE_NAMES = { col: 'Colour', alt: 'Second colour', inner: 'Inside', tip: 'Tips', glow: 'Light', logo: 'Badge', brim: 'Peak', tag: 'Label', band: 'Band', lens: 'Lens', strap: 'Strap', trim: 'Trim', chain: 'Chain' };

// colours of hair: root, middle, tips, shade, light, glow
const hue = (root, mid, tip, shade, light, glow, x = {}) => ({ root, mid, tip, shade, light, glow, line: shade, ...x });
export const HUES = {
  black: hue('#17161e', '#26262f', '#4a4a5c', '#08080c', '#8c8ca0', '#6c6c80'),
  pink: hue('#c8557e', '#f08cae', '#ffd0dc', '#6a2440', '#ffe4ee', '#8a4a60'),
  blond: hue('#b8843c', '#e8c070', '#fff0c0', '#6a4418', '#fff6d8', '#8a7040'),
  blue: hue('#1e3a78', '#3a6cc8', '#8cd0ff', '#0c1838', '#b0d8ff', '#4a5a88'),
  snow: hue('#a8acc0', '#dcdfea', '#ffffff', '#5a6080', '#ffffff', '#4a5060', { shadeMul: '#c4c8e4' }),
  crimson: hue('#6a1222', '#a02434', '#e8663c', '#3a0714', '#ffb08a', '#8a4a40'),
  mint: hue('#1c4a4c', '#2a7a78', '#7ae0c8', '#0a2426', '#c0fff0', '#4a8a84'),
  violet: hue('#352c66', '#5447a0', '#b08af0', '#1a1440', '#c8c0ff', '#7a74b8'),
  brown: hue('#2a1a14', '#4c3226', '#a8643c', '#120a08', '#c89878', '#6a5048'),
};
export const IRIS = [['#3a0808', '#d02a1a', '#ffb060'], ['#4a0c2a', '#e0307a', '#ffc0d8'], ['#0c3a20', '#2ab060', '#c0ffb0'], ['#0c2a4a', '#2a7ac0', '#a0e0ff'], ['#1c1450', '#6a58e0', '#c0d8ff'], ['#2a3a10', '#6a9a2a', '#d8f07a'], ['#3a2008', '#c07a18', '#ffe07a'], ['#0c3a40', '#1ab0c0', '#b0fff4'], ['#1c0c3a', '#6a3ac0', '#d0a8ff']];
export const SKINS = [null, '#f0cdb0', '#dcae88', '#c98d66', '#a8714e', '#8e5a3c'];
export const DYES = [['#17171f', '#c8ff3a'], ['#c8301e', '#17171f'], ['#26356a', '#f0f0f4'], ['#0f6a58', '#e2b552'], ['#e6e7ee', '#30323f'], ['#5a3cc8', '#d8dcf0'], ['#ff9cbc', '#5a2a48'], ['#e2872a', '#17171f'], ['#3a5a8a', '#e8e4da'], ['#4a3a2c', '#e0b056']];
