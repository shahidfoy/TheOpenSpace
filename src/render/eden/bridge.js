import * as THREE from 'three';
import { mats, shell, put, doorFrame, liveScreen, glowSprite, at } from './kit.js';
import { ROOM } from './layout.js';
import { label } from '../worlds/area.js';
import { consoleDesk } from './props.js';
import { GalaxyHolo } from './galaxy.js';
import { eden } from '../../sim/eden.js';
import { MODE } from '../../data/gameModes.js';
import { COLLECTIBLES } from '../../data/collectibles.js';
import { DEST } from '../../data/destinations.js';
import { buildMissionTable } from './missionTable.js';

// THE COMMAND BRIDGE: glass on three sides and overhead, the navigation table in the middle with the galaxy over it,
// the helm at the front window, crew consoles in two arcs, and two big wall screens (Eden's status, the
// expedition log) that show the live state of the ship.

// a crew console's readout, drawn once
function readout(seed, tint) {
  return liveScreen(256, 128, (g) => {
    let r = seed; const rand = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    g.fillStyle = '#04121a'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = tint; g.fillStyle = tint; g.lineWidth = 2;
    g.beginPath(); for (let x = 0; x < 120; x += 4) g.lineTo(8 + x, 70 - Math.sin(x * 0.08 + seed) * 18 - rand() * 8); g.stroke();
    for (let i = 0; i < 6; i++) g.fillRect(140, 14 + i * 17, 20 + rand() * 90, 8);
    g.globalAlpha = 0.5; g.strokeRect(4, 4, 248, 120);
  }).tex;
}

export function buildBridge(A, view, ctx) {
  const K = mats(), S = A.scene, r = ROOM.bridge, H = r.h;
  shell(A, view, r, {
    open: { s: [[-3, 3, 5]] },
    glass: { n: [[-14, 14, 0.9, 10.2]], w: [[-44, -24, 1, 9.5]], e: [[-44, -24, 1, 9.5]] },
    roof: { x0: -10, z0: -42, x1: 10, z1: -26 },
  });
  doorFrame(A, 0, r.z1 + 0.25, 6, 5, 'x');
  const bl = label('COMMAND BRIDGE', '', '#7fe6ff'); bl.position.set(0, 6.4, r.z1 - 0.6); bl.scale.set(4, 1, 1); S.add(bl);
  // a raised front deck along the window, two steps up
  A.box(-14, 0, -46, 28, 0.3, 6, K.deck, { tile: 4 });
  A.box(-14, 0.3, -46, 28, 0.25, 5.1, K.deck, { tile: 4 });
  A.box(-14, 0.29, -40.02, 28, 0.03, 0.04, K.cyan, { collide: false, shadow: false });
  // window frame struts
  for (let x = -14; x <= 14; x += 7) A.box(x - 0.2, 0, -46.2, 0.4, H, 0.4, K.trim, { collide: false });

  // ---- the navigation table
  const T = new THREE.Vector3(0, 0, -31);
  put(S, new THREE.CylinderGeometry(3.3, 3.6, 1.0, 64), K.trim, T.x, 0.5, T.z);
  put(S, new THREE.CylinderGeometry(3.25, 3.25, 0.06, 64), new THREE.MeshStandardMaterial({ color: 0x061620, emissive: 0x0a3a50, emissiveIntensity: 1, metalness: 0.4, roughness: 0.1 }), T.x, 1.02, T.z, { shadow: false });
  for (const [rad, m] of [[3.3, K.cyan], [2.2, K.cyan], [1.0, K.violet]]) put(S, new THREE.TorusGeometry(rad, 0.025, 6, 96), m, T.x, 1.06, T.z, { rx: Math.PI / 2, shadow: false });
  A.collider(T.x - 2.6, 0, T.z - 2.6, 5.2, 1.05, 5.2);
  A.collider(T.x - 3.3, 0, T.z - 1.5, 6.6, 1.05, 3); A.collider(T.x - 1.5, 0, T.z - 3.3, 3, 1.05, 6.6);
  const galaxy = new GalaxyHolo(2.9);
  galaxy.group.position.set(T.x, 2.3, T.z);
  S.add(galaxy.group);
  // light from the table up the hologram
  S.add(at(glowSprite(0x58e4ff, 6, 0.1), T.x, 1.3, T.z));
  for (const [x, z, txt] of [[0, -27.0, 'Navigation table · choose a destination'], [-4.1, -31, 'Navigation table · destinations'], [4.1, -31, 'Navigation table · destinations'], [0, -35, 'Navigation table · destinations']]) {
    A.interact.push({ pos: new THREE.Vector3(x, 0, z), r: 1.7, text: txt, act: 'nav' });
  }
  const nl = label('NAVIGATION', 'walk up to the table · E', '#7fe6ff'); nl.position.set(0, 7.3, -31); nl.scale.set(3.6, 0.9, 1); S.add(nl);

  // ---- the helm at the front window
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.9), K.trim); seat.position.y = 0.6;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.16), K.fabricDark); back.position.set(0, 1.25, 0.42);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.25, 0.6, 12), K.chrome); stem.position.y = 0.3;
  chair.add(seat, back, stem); chair.position.set(0, 0.55, -41.5); S.add(chair);
  for (const c of chair.children) c.castShadow = true;
  A.collider(-0.45, 0.55, -42, 0.9, 0.7, 1);
  view.helmSeat = new THREE.Vector3(0, 2.0, -41.5);
  A.interact.push({ pos: new THREE.Vector3(0, 0.55, -40.2), r: 1.5, text: 'Take the helm · look out', act: 'helm' });
  const helmDesk = consoleDesk(K.screen(readout(77, '#58e4ff')), 2.6);
  helmDesk.position.set(0, 0.55, -43.2); S.add(helmDesk);
  A.collider(-1.3, 0.55, -43.6, 2.6, 0.8, 0.8);

  // ---- crew consoles in two arcs either side of the table
  let seed = 3;
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const a = side * (0.75 + i * 0.32), rad = 8.6;
    const x = T.x + Math.sin(a) * rad, z = T.z - Math.cos(a) * rad * 0.8;
    const d = consoleDesk(K.screen(readout(seed++, i % 2 ? '#ffb040' : '#58e4ff')));
    d.position.set(x, 0, z); d.rotation.y = -a + Math.PI; S.add(d);
    A.collider(x - 0.75, 0, z - 0.75, 1.5, 0.8, 1.5);
  }

  // ---- the game mode console (west) and the status wall (east)
  const modeDesk = consoleDesk(K.screen(readout(41, '#a070ff')), 2.2);
  modeDesk.position.set(-11, 0, -22.5); modeDesk.rotation.y = Math.PI * 0.75; S.add(modeDesk);
  A.collider(-12.1, 0, -23.6, 2.2, 0.8, 2.2);
  A.interact.push({ pos: new THREE.Vector3(-9.8, 0, -21.5), r: 1.8, text: () => `Game modes · now: ${MODE[eden.s.mode].name}`, act: 'modes' });
  const ml = label('GAME MODES', '', '#c9a8ff'); ml.position.set(-11, 2.4, -22.5); ml.scale.set(2.4, 0.6, 1); S.add(ml);

  buildMissionTable(A, ctx, 7.6, -22.6); // (extraction missions)

  // the status wall: Eden's live state
  const status = liveScreen(1024, 512, (g, w, h) => drawStatus(g, w, h, view));
  put(S, new THREE.PlaneGeometry(9, 4.5), K.screen(status.tex), r.x1 - 0.05, 4.6, -21.5 - 0.5, { ry: -Math.PI / 2, shadow: false });
  A.box(r.x1 - 0.2, 2.2, -27.2, 0.2, 4.8, 9.4, K.trim, { collide: false });
  // the expedition log on the west wall
  const logS = liveScreen(1024, 512, (g, w, h) => drawLog(g, w, h));
  put(S, new THREE.PlaneGeometry(9, 4.5), K.screen(logS.tex), r.x0 + 0.05, 4.6, -22, { ry: Math.PI / 2, shadow: false });
  A.box(r.x0, 2.2, -26.7, 0.2, 4.8, 9.4, K.trim, { collide: false });
  A.interact.push({ pos: new THREE.Vector3(13.5, 0, -22), r: 2.2, text: 'Ship status · Eden overview', act: 'status' });
  A.interact.push({ pos: new THREE.Vector3(-13.5, 0, -25.5), r: 2.2, text: 'Expedition log', act: 'log' });

  // lights
  for (const x of [-7, 7]) { const l = new THREE.PointLight(0x9fd4ff, 18, 24, 1.6); l.position.set(x, 8, -32); S.add(l); }
  let acc = 9;
  ctx.ticks.push((dt) => {
    galaxy.update(dt, view.navOpen);
    acc += dt;
    if (acc > 2) { acc = 0; status.redraw(); logS.redraw(); }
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
    g.fillStyle = '#e8f7ff'; g.fillText(`${new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}  ${(d?.name || e.dest).toUpperCase()}`, 40, y);
    g.fillStyle = '#7fe6ff'; g.fillText(`${Math.round(e.secs / 60)} min · ${e.found} found`, 680, y);
  });
}
