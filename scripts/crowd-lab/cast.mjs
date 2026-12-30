// THE ORDINARY PEOPLE of the street, made in the character creator: recipes (src/creator/recipe.js). make.mjs builds them.
// The street dyes everything itself, so clothes are made light, with their trims dark: a light grey takes any colour.
const F = (o) => ({ male: false, cup: 'B', hips: 3, butt: 2, ...o }), M = (o) => ({ male: true, hips: 2, butt: 2, ...o });
const two = (col, alt) => ({ col, alt }), PALE = '#dfe0e6', MID = '#a6a8b4', DARK = '#3c3e4a', INK = '#22232b', WHITE = '#f4f4f6';
const cloth = two(PALE, MID), inner = (c = WHITE) => two(c, c), shoe = two(PALE, MID), boot = two(PALE, DARK);
export const PEOPLE = {
  // women
  f_tee: F({ hair: 'long', eyes: '#c07a18', top: 'T-shirt', bottom: 'Loose cargo trousers', shoes: 'Trainers', out: false, gear: { eyewear: 43 }, dye: { top: cloth, bottom: cloth, shoes: shoe, eyewear: { col: INK } } }),
  f_knit: F({ hair: 'round', hips: 4, butt: 3, eyes: '#c07a18', top: 'Long off-shoulder knit', bottom: 'Straight skirt', shoes: 'Boots', dye: { top: cloth, bottom: two(PALE, PALE), shoes: boot } }),
  f_coat: F({ hair: 'side', eyes: '#2a7ac0', top: 'V-neck shirt', bottom: 'Leggings', coat: 'Long coat', shoes: 'Boots', dye: { top: inner(), bottom: two(PALE, PALE), coat: cloth, shoes: boot } }),
  f_puffer: F({ hair: 'sharp', eyes: '#c07a18', top: 'V-neck shirt', bottom: 'Cargo trousers', coat: 'Puffer jacket', shoes: 'Trainers', gear: { head: 28 }, dye: { top: inner(), bottom: cloth, coat: cloth, shoes: shoe, head: { col: PALE, tag: DARK } } }),
  f_hoodie: F({ hair: 'ronin', hips: 4, eyes: '#6a9a2a', top: 'Big hoodie', bottom: 'Leggings', shoes: 'Trainers', dye: { top: cloth, bottom: two(PALE, PALE), shoes: shoe } }),
  f_biker: F({ hair: 'sidebraid', eyes: '#2a7ac0', top: 'Striped T-shirt', bottom: 'Leggings', coat: 'Biker jacket', shoes: 'Boots', dye: { top: two(WHITE, INK), bottom: two(PALE, PALE), coat: cloth, shoes: boot } }),
  f_run: F({ hair: 'whip', eyes: '#c07a18', top: 'T-shirt', bottom: 'Leggings', coat: 'Racing jacket', shoes: 'Trainers', gear: { head: 26 }, dye: { top: inner(), bottom: two(PALE, MID), coat: cloth, shoes: shoe, head: { col: PALE, logo: DARK } } }),
  f_summer: F({ hair: 'crown', cup: 'C', eyes: '#2ab060', top: 'Striped T-shirt', bottom: 'Flared skirt', shoes: 'Trainers', out: false, gear: { waist: 35 }, dye: { top: two(WHITE, DARK), bottom: cloth, shoes: shoe, waist: { col: PALE, alt: DARK } } }),
  f_bucket: F({ hair: 'braids', eyes: '#c07a18', top: 'Ringer T-shirt', bottom: 'Shorts', shoes: 'Trainers', out: true, gear: { head: 29 }, dye: { top: two(WHITE, DARK), bottom: cloth, shoes: shoe, head: { col: PALE, band: DARK } } }),
  f_box: F({ hair: 'boxbraids', hips: 4, butt: 4, cup: 'C', eyes: '#c07a18', top: 'Big T-shirt', bottom: 'Cargo trousers', shoes: 'Boots', gear: { eyewear: 44 }, dye: { top: cloth, bottom: cloth, shoes: boot, eyewear: { col: '#a8843c' } } }),
  f_buns: F({ hair: 'buns', eyes: '#6a9a2a', top: 'Hoodie', bottom: 'Pleated skirt', shoes: 'Trainers', gear: { waist: 34 }, dye: { top: cloth, bottom: two(PALE, MID), shoes: shoe, waist: { col: PALE } } }),
  // men
  m_print: M({ hair: 'short', eyes: '#c07a18', top: 'T-shirt with print', bottom: 'Cargo trousers', shoes: 'Trainers', out: true, dye: { top: cloth, bottom: cloth, shoes: shoe } }),
  m_stripe: M({ hair: 'messy', eyes: '#c07a18', top: 'Striped T-shirt', bottom: 'Long shorts', shoes: 'Trainers', out: true, gear: { head: 26 }, dye: { top: two(WHITE, DARK), bottom: cloth, shoes: shoe, head: { col: PALE, logo: DARK } } }),
  m_puffer: M({ hair: 'tousled', eyes: '#2a7ac0', top: 'T-shirt', bottom: 'Cargo trousers', coat: 'Puffer jacket', shoes: 'Boots', gear: { head: 28 }, dye: { top: inner(), bottom: cloth, coat: cloth, shoes: boot, head: { col: PALE, tag: DARK } } }),
  m_hoodie: M({ hair: 'swept', eyes: '#6a9a2a', top: 'Hoodie', bottom: 'Loose cargo trousers', shoes: 'Trainers', dye: { top: cloth, bottom: cloth, shoes: shoe } }),
  m_coat: M({ hair: 'short', eyes: '#c07a18', top: 'V-neck shirt', bottom: 'Cargo trousers', coat: 'Long coat', shoes: 'Boots', gear: { eyewear: 47 }, dye: { top: inner(), bottom: cloth, coat: cloth, shoes: boot, eyewear: { col: INK } } }),
  m_biker: M({ hair: 'mane', eyes: '#2a7ac0', top: 'T-shirt', bottom: 'Cargo trousers', coat: 'Biker jacket', shoes: 'Boots', dye: { top: inner('#2a2b33'), bottom: cloth, coat: cloth, shoes: boot } }),
  m_track: M({ hair: 'locs', eyes: '#c07a18', top: 'T-shirt', bottom: 'Loose cargo trousers', coat: 'Racing jacket', shoes: 'Trainers', dye: { top: inner(), bottom: cloth, coat: cloth, shoes: shoe } }),
  m_big: M({ hair: 'wolf', eyes: '#c07a18', top: 'Big T-shirt', bottom: 'Long shorts', shoes: 'Trainers', gear: { head: 29, waist: 34 }, dye: { top: cloth, bottom: cloth, shoes: shoe, head: { col: PALE, band: DARK }, waist: { col: PALE } } }),
  m_vneck: M({ hair: 'topknot', eyes: '#6a9a2a', top: 'Ringer T-shirt', bottom: 'Loose cargo trousers', shoes: 'Trainers', out: false, gear: { eyewear: 46 }, dye: { top: two(PALE, DARK), bottom: cloth, shoes: shoe, eyewear: { col: INK } } }),
  // more of them: for work, for a warm day, for the cold, and other hair
  f_office: F({ hair: 'short', hips: 3, eyes: '#c07a18', top: 'T-shirt', bottom: 'High straight skirt', shoes: 'Boots', out: false, gear: { eyewear: 47 }, dye: { top: cloth, bottom: two(PALE, PALE), shoes: boot, eyewear: { col: INK } } }),
  f_shirt: F({ hair: 'round', hips: 4, butt: 3, eyes: '#6a9a2a', top: 'T-shirt', bottom: 'Cargo trousers', shoes: 'Trainers', out: false, dye: { top: cloth, bottom: cloth, shoes: shoe } }),
  f_study: F({ hair: 'sharp', hips: 2, cup: 'A', eyes: '#c07a18', top: 'Hoodie', bottom: 'Loose cargo trousers', shoes: 'Trainers', gear: { eyewear: 44 }, dye: { top: cloth, bottom: cloth, shoes: shoe, eyewear: { col: INK } } }),
  f_pleat: F({ hair: 'long', eyes: '#2a7ac0', top: 'Long off-shoulder knit', bottom: 'Pleated skirt', shoes: 'Boots', dye: { top: cloth, bottom: two(PALE, MID), shoes: boot } }),
  f_walk: F({ hair: 'side', hips: 5, butt: 4, cup: 'D', eyes: '#c07a18', top: 'Big T-shirt', bottom: 'Leggings', shoes: 'Trainers', gear: { head: 26 }, dye: { top: cloth, bottom: two(PALE, PALE), shoes: shoe, head: { col: PALE, logo: DARK } } }),
  f_scarf: F({ hair: 'sidebraid', hips: 4, eyes: '#6a9a2a', top: 'T-shirt', bottom: 'Cargo trousers', coat: 'Long coat', shoes: 'Trainers', gear: { head: 28 }, dye: { top: inner('#2a2b33'), bottom: cloth, coat: cloth, shoes: shoe, head: { col: PALE, tag: DARK } } }),
  f_down: F({ hair: 'whip', eyes: '#c07a18', top: 'V-neck shirt', bottom: 'Leggings', coat: 'Puffer jacket', shoes: 'Boots', dye: { top: inner(), bottom: two(PALE, PALE), coat: cloth, shoes: boot } }),
  f_locs: F({ hair: 'locs', hips: 4, butt: 4, cup: 'C', eyes: '#c07a18', top: 'Ringer T-shirt', bottom: 'Loose cargo trousers', shoes: 'Trainers', out: false, dye: { top: two(PALE, DARK), bottom: cloth, shoes: shoe } }),
  f_moto: F({ hair: 'short', eyes: '#2a7ac0', top: 'V-neck shirt', bottom: 'Cargo trousers', coat: 'Biker jacket', shoes: 'Boots', dye: { top: inner(), bottom: cloth, coat: cloth, shoes: boot } }),
  m_office: M({ hair: 'short', eyes: '#c07a18', top: 'T-shirt', bottom: 'Cargo trousers', shoes: 'Boots', out: false, gear: { eyewear: 46 }, dye: { top: cloth, bottom: cloth, shoes: boot, eyewear: { col: INK } } }),
  m_shirt: M({ hair: 'swept', hips: 3, eyes: '#2a7ac0', top: 'Striped T-shirt', bottom: 'Loose cargo trousers', shoes: 'Trainers', out: false, dye: { top: two(WHITE, DARK), bottom: cloth, shoes: shoe } }),
  m_wide: M({ hair: 'tousled', hips: 4, butt: 3, eyes: '#6a9a2a', top: 'Big T-shirt', bottom: 'Loose cargo trousers', shoes: 'Trainers', gear: { eyewear: 43 }, dye: { top: cloth, bottom: cloth, shoes: shoe, eyewear: { col: INK } } }),
  m_bighood: M({ hair: 'wolf', hips: 3, eyes: '#c07a18', top: 'Big hoodie', bottom: 'Cargo trousers', shoes: 'Boots', dye: { top: cloth, bottom: cloth, shoes: boot } }),
  m_jog: M({ hair: 'short', eyes: '#6a9a2a', top: 'T-shirt', bottom: 'Long shorts', coat: 'Racing jacket', shoes: 'Trainers', gear: { head: 26 }, dye: { top: inner(), bottom: cloth, coat: cloth, shoes: shoe, head: { col: PALE, logo: DARK } } }),
  m_long: M({ hair: 'mane', eyes: '#c07a18', top: 'T-shirt', bottom: 'Loose cargo trousers', coat: 'Long coat', shoes: 'Trainers', dye: { top: inner('#2a2b33'), bottom: cloth, coat: cloth, shoes: shoe } }),
  m_down: M({ hair: 'messy', hips: 3, eyes: '#2a7ac0', top: 'V-neck shirt', bottom: 'Loose cargo trousers', coat: 'Puffer jacket', shoes: 'Trainers', gear: { eyewear: 47 }, dye: { top: inner(), bottom: cloth, coat: cloth, shoes: shoe, eyewear: { col: INK } } }),
  m_loose: M({ hair: 'tousled', eyes: '#c07a18', top: 'Hoodie', bottom: 'Long shorts', shoes: 'Trainers', dye: { top: cloth, bottom: cloth, shoes: shoe } }),
  m_bun: M({ hair: 'topknot', eyes: '#c07a18', top: 'V-neck shirt', bottom: 'Cargo trousers', coat: 'Biker jacket', shoes: 'Boots', dye: { top: inner(), bottom: cloth, coat: cloth, shoes: boot } }),
};
