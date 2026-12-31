// YOUR VEHICLES BY KIND, for the hangar and the navigation table. What you own is in the economy save (state.earth.cars),
// what each is painted in state.earth.custom: the same garage your phone opens down in the streets.
export const BIKES = ['skateboard', 'bicycle', 'moped', 'motorbike', 'policebike'], BOATS = ['jetski', 'speedboat', 'fishingboat'];
export const kindOf = (t) => (BIKES.includes(t) ? 'bike' : BOATS.includes(t) ? 'boat' : 'car');
export const PAINTS = [['f2f2ee', 'Pearl'], ['16161c', 'Gloss black'], ['e8c21a', 'Cab yellow'], ['d8262e', 'Rosso'], ['ff6a1a', 'Burnt orange'], ['2a6ff0', 'Electric blue'], ['14b8a6', 'Teal'], ['8b5cf6', 'Violet'], ['f0459a', 'Hot pink'], ['3c8a3a', 'Racing green'], ['8f9aa6', 'Gunmetal'], ['c9a46a', 'Champagne']];
export const GLOWS = [['00e5ff', 'Cyan'], ['ff2bd6', 'Magenta'], ['ffb000', 'Amber'], ['7cff4f', 'Acid'], ['8a5cff', 'Ultraviolet'], ['ff3030', 'Red']];
export const VEH_NAME = { sedan: 'Hatchback', taxi: 'Taxi', sports: 'Sports coupe', van: 'Van', truck: 'Box truck', motorbike: 'Sport bike', moped: 'Moped', bicycle: 'Bicycle', skateboard: 'Skateboard', kei: 'Kei car', tokyotaxi: 'Tokyo taxi', londoncab: 'Black cab', muscle: 'Muscle car', supercar: 'Supercar', suv: 'SUV', pickup: 'Pickup truck', minivan: 'Minivan', ambulance: 'Ambulance', firetruck: 'Fire engine', bus: 'City bus', police: 'Police car', jpambulance: 'Ambulance', policebike: 'Police bike', jetski: 'Jet ski', speedboat: 'Speedboat', fishingboat: 'Fishing boat', glider: 'Hang glider', plane: 'Aircraft' };
// the flight suit's skins: its armour's tint, and the light in its seams (null: as it was made)
export const SUIT_SKINS = {
  factory: { name: 'Factory', tint: '#ffffff', glow: null }, midnight: { name: 'Midnight', tint: '#5a6484', glow: '#7f8cff' }, crimson: { name: 'Crimson', tint: '#e0626a', glow: '#ff9a5a' },
  gold: { name: 'Solar Gold', tint: '#ffc873', glow: '#fff0b0' }, jade: { name: 'Jade', tint: '#7fd8a4', glow: '#8affc8' }, nebula: { name: 'Nebula', tint: '#b08cff', glow: '#ff7ce0' }, frost: { name: 'Frost', tint: '#bfe6ff', glow: '#7fe6ff' },
};
// which of your bays shows what: the ones you've picked to take out come first, then the rest in the order you bought them;
// bikes to the bike stands while there is room. bays: ['bike' | 'car', ...] → a type or null for each
export function park(owned, picked, bays) {
  const L = [...new Set([...Object.values(picked || {}).filter((t) => owned.includes(t)), ...owned])], out = bays.map(() => null);
  const put = (t, want) => { const i = bays.findIndex((b, k) => !out[k] && b === want); if (i >= 0) out[i] = t; return i >= 0; };
  for (const t of L) if (kindOf(t) === 'bike') { if (!put(t, 'bike')) put(t, 'car'); } else put(t, 'car');
  return out;
}
