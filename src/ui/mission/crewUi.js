import { locker } from '../../sim/locker.js';
import { signal } from '../../net/signal.js';
import { linkOf } from '../../sim/together.js';
import { esc } from './parts.js';

// GETTING A CREW TOGETHER: the forms for it and what their buttons do, the same on the mission board and on the friends' screen
// (ui/friends.js). B: the screen: { app, crew, main, inv, join, busy, say(), draw(), dirty() }
export const nameBox = () => `<label class="xm-name">Your name <input data-in="name" maxlength="16" placeholder="Pilot" value="${esc(locker.s.pilot)}" autocomplete="off" spellcheck="false"></label>`;
// a new name typed into it → true
export function renamed(e, app) {
  if (e.target.dataset.in !== 'name') return false; const A = app.missions;
  locker.s.pilot = e.target.value.replace(/[^\p{L}\p{N} _.\-']/gu, '').trim().slice(0, 16); locker.save(); if (A.crew?.role) A.crew.card(A.me()); return true;
}
// the host's: the room code, or an invite for each
export const askHtml = (B, C) => (!C.host_ ? '' : `${C.room ? `<div class="xm-code"><small>Room code</small><b>${esc(C.room.room)}</b><button data-x="copy" data-v="${esc(C.room.room)}">Copy</button><button data-x="copyRoom">Copy a link</button></div>` : ''}
      <details class="xm-inv" ${!C.room || B.inv ? 'open' : ''}><summary>${C.room ? 'Or invite somebody by hand' : 'Invite somebody'}</summary>
      <p class="xm-small">One invite for each friend. Send them the link. They get a reply to send back to you: paste it here.</p>
      ${B.inv ? `<div class="xm-paste"><textarea readonly data-in="inv">${esc(linkOf(location.href, { invite: B.inv }))}</textarea><button data-x="copyInv">Copy link</button></div><div class="xm-paste" data-enter><textarea data-in="reply" placeholder="Paste their reply here"></textarea><button data-x="accept">Connect</button></div>` : `<button data-x="invite" ${C.roster.length >= 4 || B.busy ? 'disabled' : ''}>${B.busy ? 'Making it…' : 'Make an invite'}</button>`}</details>`);
export function joinHtml(B) {
  const J = B.join;
  return `<div class="xm-crew"><h3>${J.title || 'Join a crew'}</h3>${nameBox()}
      ${J.rooms ? `<div class="xm-paste" data-enter><input data-in="room" maxlength="5" value="${esc(J.room || '')}" placeholder="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button data-x="joinRoom" ${B.busy ? 'disabled' : ''}>${B.busy ? 'Knocking…' : 'Join'}</button></div>` : ''}
      <details class="xm-inv" ${J.rooms && !J.reply ? '' : 'open'}><summary>${J.rooms ? 'Or use an invite' : 'Use an invite'}</summary>
      ${J.reply ? `<p class="xm-small">Send this reply back to the host. You are in as soon as they have pasted it.</p><div class="xm-paste"><textarea readonly data-in="rep">${esc(J.reply)}</textarea><button data-x="copyRep">Copy reply</button></div>` : `<div class="xm-paste" data-enter><textarea data-in="invite" placeholder="Paste the host's link here"></textarea><button data-x="answer" ${B.busy ? 'disabled' : ''}>Make a reply</button></div>`}</details>
      <p class="xm-small">You connect straight to each other, so the players in a crew can see each other's internet address, as in any direct call.</p>
      <div class="xm-go"><button data-x="nojoin">Back</button></div></div>`;
}

// → true: the button was one of these
export async function crewAct(B, x, v) {
  const A = B.app.missions, C = B.crew, val = (k) => B.main.querySelector(`[data-in="${k}"]`)?.value.trim() || '';
  const doing = async (f) => { B.busy = true; B.draw(); try { await f(); } catch (e) { B.say(e.message); } B.busy = false; B.dirty(); };
  const copy = async (t) => { try { await navigator.clipboard.writeText(t); B.say('Copied'); } catch { B.main.querySelector('textarea[readonly]')?.select(); B.say('Select it and copy it by hand'); } };
  const reply = val('reply'), room = val('room'), invite = val('invite'); // (read now: the screen is drawn anew while it works)
  switch (x) {
    case 'join': B.join = { rooms: await signal.probe() }; B.draw(); return true;
    case 'nojoin': B.join = null; if (C && !C.me) A.leaveCrew(); B.draw(); return true;
    case 'invite': await doing(async () => { B.inv = await C.invite(); }); return true;
    case 'accept': if (reply) await doing(async () => { await C.accept(reply); B.inv = null; B.say('Connected'); }); return true;
    case 'joinRoom': if (room) await doing(async () => { const c = await A.gather(); await c.join(room, A.me()); B.join = null; }); return true;
    case 'answer': if (invite) await doing(async () => { const c = await A.gather(); B.join.reply = await c.answer(invite, A.me()); }); return true;
    case 'copy': await copy(v); return true;
    case 'copyRoom': await copy(linkOf(location.href, { room: C.room.room })); return true;
    case 'copyInv': await copy(linkOf(location.href, { invite: B.inv })); return true;
    case 'copyRep': await copy(B.join?.reply); return true;
    default: return false;
  }
}
