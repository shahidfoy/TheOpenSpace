// TEMPORAL ENERGY: three more things each class can do, on Z X V (or their buttons), out of one meter. It fills by itself,
// faster by landing hits. The numbers are here because both ends need them: the class uses them (render/chars/temporal.js)
// and the host of a mission checks them (sim/mission/sim.js).
//   cost: energy; cd: s before it can be used again; drain: energy a second while it is held on
export const ENERGY = { max: 100, regen: 5.5, hit: 2.2, gun: 1.6, scoped: 5 };
export const ARTS = {
  duelist: [
    { id: 'tdash', key: 'Z', name: 'TEMPORAL DASH', short: 'T-DASH', cost: 20, cd: 3.5, dist: 9, slow: 0.3, slowT: 2.8, dmg: 26, text: 'Step through the next nine metres. What you pass is left behind in slow time.' },
    { id: 'counter', key: 'X', name: 'CHRONO COUNTER', short: 'COUNTER', cost: 25, cd: 8, window: 0.95, freeze: 3, back: 30, text: 'For a second, any blow that lands stops the one who threw it dead in time.' },
    { id: 'slice', key: 'V', name: 'TIME SLICE', short: 'SLICE', cost: 55, cd: 16, range: 11, hits: 9, dmg: 17, end: 95, text: 'Stop one foe, cut it nine times between two seconds, and let time catch up.' },
  ],
  sniper: [
    { id: 'slowaim', key: 'Z', name: 'TIME-SLOW AIM', short: 'SLOW AIM', cost: 12, cd: 1.5, drain: 11, slow: 0.35, r: 55, text: 'Hold the street at a third of its speed while you line one up. Press again to let go.' },
    { id: 'mark', key: 'X', name: 'TEMPORAL MARK', short: 'MARK', cost: 22, cd: 7, dur: 9, mul: 1.45, range: 120, text: 'Pin a foe to this moment: everything hurts it more, whoever fires.' },
    { id: 'echo', key: 'V', name: 'AFTERIMAGE SHOT', short: 'ECHO', cost: 38, cd: 13, shots: 3, share: 0.7, wait: 0.55, dur: 9, text: 'Leave yourself behind for a moment. It repeats your last shot, and the next two.' },
  ],
};
export const artsOf = (cls) => ARTS[cls] || ARTS.duelist;
