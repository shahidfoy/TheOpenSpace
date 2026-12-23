// The JR railway through Shibuya, for carve.mjs to open the station's buildings over: a row every 8 m or so, [x, z, y] of
// the way's west edge, then of its east one (src/data/shibuyaRail.js: the game's own tracks and how high they run)
import { JR_WAY, jrLevel } from '../../src/data/shibuyaRail.js';

export const RAILWAY = JR_WAY.map(([ax, az, bx, bz]) => { const y = jrLevel((az + bz) / 2); return [ax, az, y, bx, bz, y]; });
// the room over the rails: the platforms' canopies stand 4.5 m over them, the wires 6.7
export const RAIL_CLEAR = 7.5;
