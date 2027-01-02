import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite, at } from './kit.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { Batch, armour, decorMats, escutcheon, extrude, hoop, inlay, line, onWall, readout, ribs, rosette, screenMat, seg, shieldShape, turned, workstation } from './decor.js';
import { roundRectShape } from './curves.js';
import { lean } from '../lean.js';
import { pearl } from './sanctuary.js';
import { NavMap } from './navMap.js';
import { eden } from '../../sim/eden.js';
import { MODE } from '../../data/gameModes.js';
import { COLLECTIBLES } from '../../data/collectibles.js';
import { DEST } from '../../data/destinations.js';
import { buildMissionTable } from './missionTable.js';

// THE COMMAND BRIDGE: glass on three sides and overhead between great dark ribs edged in gold. The mission table
// stands in the middle under its crown (missionTable.js), the navigation table with the galaxy over it to starboard as you
// come in, the helm at the front window, crew stations in two arcs,
// and two plated wall screens (Eden's status, the expedition log) show the live state of the ship.

export function buildBridge(A, view, ctx) {
  const K = mats(), D = decorMats(), S = A.scene, r = ROOM.bridge, H = r.h, B = new Batch();
  const SH = shell(A, view, r, {
    open: { s: [[-3, 3, 5]] },
    glass: { n: [[-14, 14, 0.9, 10.2]], w: [[-44, -28, 1, 9.5, !lean()]], e: [[-44, -28, 1, 9.5]] },
    roof: { x0: -10, z0: -42, x1: 10, z1: -26 },
    floor: D.slate, wall: pearl().shell, ceil: pearl().ceil, accent: K.amber,
  });
  doorFrame(A, 0, r.z1 + 0.25, 6, 5, 'x');
  const bl = label('COMMAND BRIDGE', '', '#7fe6ff'); bl.position.set(0, 6.4, r.z1 - 0.6); bl.scale.set(4, 1, 1); S.add(bl);

  // ---- the great ribs, over the glass and between the walls' plates
  const N = { foot: 0.95, waist: 0.34, shoulder: 0.8, reach: 3.4, thick: 0.6 };
  ribs(A, B, r, SH, 'n', [-12.75, -8.5, -4.27, 4.27, 8.5, 12.75], N, D.ivory, D.gold);
  for (const s of ['w', 'e']) ribs(A, B, r, SH, s, [-42.6, -35.4, -28], N, D.ivory, D.gold);
  ribs(A, B, r, SH, 's', [-12.9, 12.9], N, D.ivory, D.gold);
  for (const x of [-8, 8]) escutcheon(onWall(B, r, 's', x, 4.7), 5.4, 8.2, D.dark, D.gun, D.gold, D.cyan);
  for (const x of [-4.55, 4.55]) escutcheon(onWall(B, r, 's', x, 4.4), 1.7, 6.6, D.dark, D.ivory, D.gold, D.amber);
  // (a plinth of plates along the foot of the walls)
  for (const s of ['w', 'e']) for (const z of [-39, -31.7]) B.add(D.gun, extrude(shieldShape(6.4, 0.62), 0.3, 0.05), s === 'w' ? r.x0 + 0.2 : r.x1 - 0.2, 0.42, z, { ry: Math.PI / 2 });

  // ---- a raised front deck along the window, two steps up, railed at its sides
  A.box(-14, 0, -46, 28, 0.3, 6, D.slate, { tile: 4 });
  A.box(-14, 0.3, -46, 28, 0.25, 5.1, D.slate, { tile: 4 });
  B.add(D.gold, new THREE.BoxGeometry(28, 0.04, 0.05), 0, 0.29, -40).add(D.amber, new THREE.BoxGeometry(27.6, 0.03, 0.03), 0, 0.12, -39.985).add(D.gold, new THREE.BoxGeometry(28, 0.04, 0.05), 0, 0.54, -40.9);
  for (const s of [-1, 1]) {
    const a = s * 4.4, b = s * 11.6, post = turned([[0.09, 0], [0.05, 0.12], [0.032, 0.5], [0.05, 0.9], [0.0, 0.98]], 10);
    B.add(D.gold, line([new THREE.Vector3(a - s * 0.5, 1.2, -40.5), new THREE.Vector3(a, 1.5, -40.95), new THREE.Vector3((a + b) / 2, 1.5, -41), new THREE.Vector3(b, 1.5, -41)], 0.045, false, 8));
    B.add(D.clear, new THREE.BoxGeometry(6.9, 0.7, 0.03), (a + b) / 2, 1.05, -41);
    for (let i = 0; i < 5; i++) B.add(D.gun, post, a + ((b - a) * i) / 4, 0.55, -41);
    A.collider(Math.min(a, b), 0.55, -41.05, Math.abs(b - a), 1, 0.1);
  }

  // ---- the mission table in the middle, and the crown hanging over it
  const M = new THREE.Vector3(0, 0, -31);
  buildMissionTable(A, ctx, B, M.x, M.z);

  // ---- the navigation table, to starboard of the door: armoured petals round a lit well, three quarters the size of the other
  const T = new THREE.Vector3(8.4, 0, -23.7), NS = 0.76, nt = B.at(T.x, 0, T.z, 0, NS);
  T.from = -Math.PI / 2; // (where the camera stands while it is open: over the free floor, as the wall is close behind. shipView.js navCam)
  nt.add(D.dark, turned([[2.9, 0], [2.75, 0.5], [3.1, 1.0], [0, 1.0]], 56));
  nt.add(D.gun, armour([[2.6, 0.03], [3.75, 0.03], [3.62, 0.16], [3.12, 0.44], [3.16, 0.78], [3.52, 1.03], [3.3, 1.07], [2.9, 0.95]], 12, { gap: 0.07, taper: (k) => 0.74 + 0.26 * Math.abs(k * 2 - 1) }));
  nt.add(D.ivory, armour([[3.4, 0.2], [3.76, 0.05], [3.86, 0.05], [3.34, 0.5], [3.24, 0.62]], 12, { gap: 0.24, taper: (k) => 1 - k * 0.72, turn: Math.PI / 12 }));
  nt.add(D.gold, hoop(3.5, 0.035, 96), 0, 1.06, 0).add(D.gold, hoop(2.62, 0.03, 96), 0, 1.075, 0).add(D.cyan, hoop(3.1, 0.03, 96), 0, 1.06, 0).add(D.violet, hoop(1.2, 0.022, 64), 0, 1.075, 0);
  rosette(nt, D.gold, 0, 0, 1.3, 2.55, 16, 1.075);
  put(S, new THREE.CylinderGeometry(3.4 * NS, 3.4 * NS, 0.05, 64), new THREE.MeshStandardMaterial({ color: 0x061620, emissive: 0x0b3c52, emissiveIntensity: 1, metalness: 0.4, roughness: 0.1 }), T.x, 1.035 * NS, T.z, { shadow: false });
  B.add(D.cyan, new THREE.RingGeometry(3.2, 3.24, seg(96)), T.x, 0.013, T.z, { rx: -Math.PI / 2 }).add(D.gold, new THREE.RingGeometry(3.34, 3.39, seg(96)), T.x, 0.013, T.z, { rx: -Math.PI / 2 });
  inlay(B, D.gold, [[-1.5, -18.4], [-1.5, -24.75]]); inlay(B, D.gold, [[1.5, -18.4], [1.5, -24.75]]);
  for (const s of [-1, 1]) { inlay(B, D.gold, [[s * 3, -18.4], [s * 3, -22], [s * 12.6, -28], [s * 12.6, -39.4]]); inlay(B, D.cyan, [[s * 3.3, -18.4], [s * 3.3, -21.8], [s * 12.9, -27.8], [s * 12.9, -39.4]], 0.025); }
  const cr = B.at(M.x, 9.5, M.z);
  cr.add(D.gun, armour([[4.1, 0.5], [4.6, 0.36], [4.75, 0], [4.45, -0.5], [4.2, -0.1]], 16, { gap: 0.05, taper: (k) => 0.35 + 0.65 * k }));
  cr.add(D.gold, hoop(4.62, 0.05, 96), 0, 0.3, 0).add(D.amber, hoop(4.2, 0.04, 96), 0, 0.1, 0).add(D.cyan, hoop(4.0, 0.025, 96), 0, 0.28, 0);
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; cr.add(D.gun, line([new THREE.Vector3(Math.cos(a) * 4.4, 0.3, Math.sin(a) * 4.4), new THREE.Vector3(Math.cos(a) * 6.4, 1.1, Math.sin(a) * 6.4), new THREE.Vector3(Math.cos(a) * 9.4, 1.5, Math.sin(a) * 7.6)], 0.09, false, 8)); }
  A.round(T.x, 0, T.z, 3.55 * NS, 1.05 * NS);
  const galaxy = new NavMap(2.9, { small: lean() });
  galaxy.group.position.set(T.x, 2.0, T.z); galaxy.group.scale.setScalar(NS);
  S.add(galaxy.group);
  // light from the table up the hologram
  S.add(at(glowSprite(0x58e4ff, 4.6, 0.1), T.x, 1.1, T.z));
  for (const [x, z, txt] of [[T.x - 3.3, T.z, 'Navigation table · choose a destination'], [T.x, T.z - 3.3, 'Navigation table · destinations'], [T.x + 3.3, T.z, 'Navigation table · destinations']]) {
    A.interact.push({ pos: new THREE.Vector3(x, 0, z), r: 1.7, text: txt, act: 'nav' });
  }
  const nl = label('NAVIGATION', 'walk up to the table · E', '#7fe6ff'); nl.position.set(T.x, 5.6, T.z); nl.scale.set(3.2, 0.8, 1); S.add(nl); ctx.ticks.push(() => { nl.visible = !view.navOpen; });

  // ---- the helm at the front window: a shell of a seat, controls at both hands, a wide desk
  const W = { body: D.gun, top: D.dark, trim: D.gold, glow: D.cyan }, helm = B.at(0, 0.55, -41.5);
  const side = new THREE.Shape(); side.moveTo(-0.5, 0.46); side.quadraticCurveTo(-0.1, 0.36, 0.3, 0.46); side.quadraticCurveTo(0.46, 0.6, 0.5, 1.0); side.quadraticCurveTo(0.58, 1.6, 0.42, 2.0); side.lineTo(0.56, 2.04); side.quadraticCurveTo(0.84, 1.5, 0.7, 0.9); side.quadraticCurveTo(0.6, 0.4, 0.3, 0.26); side.quadraticCurveTo(-0.1, 0.16, -0.54, 0.34); side.lineTo(-0.5, 0.46);
  const pad = extrude(side, 0.74, 0.05, 12), shellG = extrude(side, 1.0, 0.05, 12);
  helm.add(D.ivory, shellG, 0, -0.06, 0.07, { ry: -Math.PI / 2 }).add(K.fabricDark, pad, 0, 0.02, -0.02, { ry: -Math.PI / 2 });
  helm.add(D.gun, turned([[0.62, 0], [0.5, 0.06], [0.16, 0.14], [0.12, 0.3], [0.3, 0.38]], 20)).add(D.gold, hoop(0.56, 0.018, 40), 0, 0.05, 0);
  for (const s of [-1, 1]) { helm.add(D.gun, extrude(shieldShape(0.24, 0.95), 0.09, 0.03), s * 0.62, 0.82, -0.12, { rx: Math.PI / 2 }); helm.add(D.cyan, new THREE.BoxGeometry(0.1, 0.012, 0.3), s * 0.62, 0.875, -0.3); helm.add(D.gold, new THREE.BoxGeometry(0.05, 1.5, 0.05), s * 0.5, 1.3, 0.52, { rx: 0.12 }); }
  A.collider(-0.65, 0.55, -42, 1.3, 0.7, 1.1);
  view.helmSeat = new THREE.Vector3(0, 2.0, -41.5);
  A.interact.push({ pos: new THREE.Vector3(0, 0.55, -40.2), r: 1.5, text: 'Take the helm · look out', act: 'helm' });
  const views = [['#6fe4ff', 'HELM'], ['#ffc27a', 'REACTOR'], ['#6fe4ff', 'LONG RANGE'], ['#c9a8ff', 'COMMS']].map(([c, t], i) => screenMat(readout(i + 3, c, t)));
  workstation(B.at(0, 0.55, -43.0), views[0], { ...W, w: 1.25 });
  A.collider(-1.4, 0.55, -44.5, 2.8, 0.9, 1);

  // ---- crew stations in two arcs either side of the table, their backs to it, eyes on the glass
  let n = 0;
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = s * (0.78 + i * 0.36), rad = 8.4, x = M.x + Math.sin(a) * rad, z = M.z - Math.cos(a) * rad * 0.82;
    workstation(B.at(x, 0, z, -a), views[(n++ % 3) + 1], { ...W, glow: i % 2 ? D.amber : D.cyan });
    const dx = x + Math.sin(a) * 0.25, dz = z - Math.cos(a) * 0.25;
    A.collider(dx - 0.65, 0, dz - 0.65, 1.3, 0.95, 1.3);
    A.round(x - Math.sin(a) * 1.15, 0, z + Math.cos(a) * 1.15, 0.26, 0.6);
    (ctx.seats ||= []).push({ x: x - Math.sin(a) * 1.15, y: 0, z: z + Math.cos(a) * 1.15, ry: Math.atan2(Math.sin(a), -Math.cos(a)), h: 0.6, text: 'Take a seat' });
    const st = B.at(x - Math.sin(a) * 1.15, 0, z + Math.cos(a) * 1.15, -a); // a stool
    st.add(D.gun, turned([[0.3, 0], [0.26, 0.04], [0.05, 0.1], [0.05, 0.48], [0.24, 0.52]], 14)).add(K.fabricDark, turned([[0, 0.62], [0.2, 0.61], [0.27, 0.56], [0.24, 0.51]], 16)).add(D.gold, hoop(0.265, 0.012, 24), 0, 0.53, 0);
  }

  // ---- the game mode console (west) and the status wall (east)
  workstation(B.at(-11, 0, -22.5, Math.PI * 0.75), views[3], { ...W, glow: D.violet, w: 1.1 });
  A.collider(-12.1, 0, -23.6, 1.9, 0.95, 1.9);
  A.interact.push({ pos: new THREE.Vector3(-9.8, 0, -21.5), r: 1.8, text: () => `Game modes · now: ${MODE[eden.s.mode].name}`, act: 'modes' });
  const ml = label('GAME MODES', '', '#c9a8ff'); ml.position.set(-11, 2.6, -22.5); ml.scale.set(2.4, 0.6, 1); S.add(ml);

  // Eden's live state on the east wall, the expedition log on the west, each in a plated frame
  const status = liveScreen(1024, 512, (g, w, h) => drawStatus(g, w, h, view)), logS = liveScreen(1024, 512, (g, w, h) => drawLog(g, w, h));
  for (const [s, scr] of [['e', status], ['w', logS]]) {
    const f = onWall(B, r, s, -24.35, 4.4, 0.06), fr = roundRectShape(-3.45, -1.85, 3.45, 1.85, 0.5); fr.holes.push(roundRectShape(-3.06, -1.53, 3.06, 1.53, 0.12, true));
    f.add(D.dark, extrude(shieldShape(7.4, 6.6), 0.1, 0.04), 0, 0, 0.02).add(D.gun, extrude(fr, 0.3, 0.06), 0, 0, 0.16).add(D.gold, line(fr.getSpacedPoints(64).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0.32)), 0.022, true));
    const m = put(S, new THREE.PlaneGeometry(6.12, 3.06), K.screen(scr.tex), s === 'e' ? r.x1 - 0.2 : r.x0 + 0.2, 4.4, -24.35, { ry: s === 'e' ? -Math.PI / 2 : Math.PI / 2, shadow: false }); m.receiveShadow = false; if (s === 'e') ctx.ticks.push(() => { m.visible = !view.navOpen; }); // (right behind the map when that is open)
  }
  A.interact.push({ pos: new THREE.Vector3(13.5, 0, -24.3), r: 2.2, text: 'Ship status · Eden overview', act: 'status' });
  A.interact.push({ pos: new THREE.Vector3(-13.5, 0, -26), r: 2.2, text: 'Expedition log', act: 'log' });
  B.flush(S);

  // lights: warm on the metal from behind, cool from the table and the glass
  for (const [x, y, z, c, i] of [[-9, 7.5, -24, 0xffcf98, 26], [9, 7.5, -24, 0xffcf98, 26], [0, 7.6, -37.5, 0x9fd4ff, 30]]) { const l = new THREE.PointLight(c, i, 26, 1.5); l.position.set(x, y, z); l.userData.room = 'bridge'; S.add(l); }
  let acc = 9;
  ctx.ticks.push((dt) => {
    galaxy.update(dt, view.navOpen, view.camera);
    // (at rest it is the size of its table; whoever opens it gets all of it. In the Garden the observatory sees to that)
    if (view.navTable === T) { const g = galaxy.group; g.scale.setScalar(g.scale.x + ((view.navOpen ? 1 : NS) - g.scale.x) * Math.min(1, dt * 3)); }
    acc += dt;
    if (acc > 2) { acc = 0; if (view.ctrl && view.ctrl.pos.z < -12) { status.redraw(); logS.redraw(); } } // (nobody is there to read them otherwise)
  });
  view.galaxy = galaxy;
  view.navTable = T;
}

function head(g, w, title, sub) {
  g.fillStyle = '#030b12'; g.fillRect(0, 0, w, 512);
  g.strokeStyle = 'rgba(88,228,255,0.5)'; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, 496);
  g.fillStyle = '#7fe6ff'; g.font = '700 46px "Chakra Petch", sans-serif'; g.fillText(title, 40, 70);
  g.fillStyle = 'rgba(200,240,255,0.6)'; g.font = '500 24px "Share Tech Mono", monospace'; g.fillText(sub, 40, 106);
  g.fillStyle = 'rgba(88,228,255,0.35)'; g.fillRect(40, 122, w - 80, 2);
}
function drawStatus(g, w, h, view) {
  const s = eden.s;
  head(g, w, 'EDEN · SHIP STATUS', `${view.app?.state?.presence ? 'HOLDING OVER ' + (view.app.state.presence || 'earth').toUpperCase() : 'IN ORBIT'} · MODE ${MODE[s.mode].name.toUpperCase()}`);
  const growing = s.plots.filter((p) => p.sp).length, ready = s.plots.filter((p, i) => p.sp && eden.growth(i) >= 1).length;
  const rows = [
    ['DISCOVERIES', `${eden.count()} / ${COLLECTIBLES.length}`, eden.count() / COLLECTIBLES.length, '#ffc46a'],
    ['GARDEN', `${growing} growing · ${ready} ready`, growing / eden.plotsOpen(), '#7dff9a'],
    ['RESEARCH DATA', `${s.rd} RD`, Math.min(1, s.rd / 120), '#b98bff'],
    ['LAB', s.analysis ? `analysing · ${Math.round(eden.analysisK() * 100)}%` : 'idle', s.analysis ? eden.analysisK() : 0, '#58e4ff'],
  ];
  rows.forEach(([k, v, f, c], i) => {
    const y = 175 + i * 82;
    g.fillStyle = 'rgba(200,240,255,0.7)'; g.font = '600 26px "Share Tech Mono", monospace'; g.fillText(k, 40, y);
    g.fillStyle = '#e8f7ff'; g.font = '700 30px "Chakra Petch", sans-serif'; g.fillText(v, 380, y);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(40, y + 16, w - 80, 10);
    g.fillStyle = c; g.fillRect(40, y + 16, (w - 80) * Math.max(0.01, f), 10);
  });
}
function drawLog(g, w) {
  const s = eden.s;
  head(g, w, 'EXPEDITION LOG', `${s.log.length ? s.log.length + ' recent expeditions' : 'no expeditions yet · launch from the navigation table'}`);
  g.font = '500 26px "Share Tech Mono", monospace';
  s.log.slice(0, 7).forEach((e, i) => {
    const y = 170 + i * 46, d = DEST[e.dest];
    g.fillStyle = '#e8f7ff'; g.fillText(`${new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}  ${(e.place || d?.name || e.dest).toUpperCase().slice(0, 30)}`, 40, y);
    g.fillStyle = '#7fe6ff'; g.fillText(`${Math.round(e.secs / 60)} min · ${e.found} found`, 680, y);
  });
}
