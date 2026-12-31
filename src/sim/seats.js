// HOW MANY A VEHICLE TAKES, whoever drives among them (friends riding along: render/drive/aboard.js). A saloon's four, if not said
export const SEATS = { sports: 2, supercar: 2, truck: 2, van: 3, ambulance: 3, motorbike: 2, policebike: 2, moped: 2, jetski: 2, bicycle: 1, skateboard: 1 };
export const seatsOf = (type) => (Object.hasOwn(SEATS, type) ? SEATS[type] : 4);
// the lowest seat nobody has (1: next to or behind the driver), or 0
export function freeSeat(type, taken) { for (let i = 1; i < seatsOf(type); i++) if (!taken.includes(i)) return i; return 0; }
