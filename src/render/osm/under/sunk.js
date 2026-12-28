// DOWN A STAIR FROM THE STREET. The opening in the pavement is a lid with a depth and no colour (concourse.js): whoever is on
// the steps under it has to be drawn before it, or it cuts them off at the pavement. On: this figure's meshes go before the
// lid, whatever it has taken in hand since; off: back to the order they had.
const BEFORE = -6.5;
export function sink(root, on) {
  if (!root || (!on && !root.userData.sunk)) return;
  root.userData.sunk = on;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const u = o.userData;
    if (on) { if (u.order === undefined) u.order = o.renderOrder; o.renderOrder = BEFORE + u.order / 100; }
    else if (u.order !== undefined) { o.renderOrder = u.order; delete u.order; }
  });
}
