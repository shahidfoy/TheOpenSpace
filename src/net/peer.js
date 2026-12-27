// ONE CONNECTION between two players: WebRTC, straight from one browser to the other. Two channels: `ev`, where every
// message arrives and in order (what happened), and `st`, where only the newest counts and a lost one is not sent again
// (where everybody is). To find each other the two swap one text each way, an offer and an answer: by a room code when
// there is a server for it (signal.js), or by hand, as an invite and a reply.
//
// To know its own address behind a router a browser asks a STUN server. That is all it is told: nothing of the game goes
// there. VITE_STUN names another one, or none ('off': then only players on the same network find each other).
const STUN = import.meta.env?.VITE_STUN || 'stun:stun.l.google.com:19302';
const ICE = STUN === 'off' ? [] : [{ urls: STUN.split(',') }];
const GATHER_MS = 3500, BIG = 256 * 1024;

// a session description as one line that survives being sent in a chat
const PACKED = typeof CompressionStream !== 'undefined';
const b64 = (u8) => { let s = ''; for (const c of u8) s += String.fromCharCode(c); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const un64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pipe = async (u8, S) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(S)).arrayBuffer());
export async function encode(kind, desc) {
  const u = new TextEncoder().encode(desc.sdp);
  return PACKED ? `OS${kind}1.${b64(await pipe(u, new CompressionStream('deflate-raw')))}` : `OS${kind}0.${b64(u)}`;
}
export async function decode(kind, code) {
  const m = /OS([IR])([01])\.([\w-]+)/.exec(String(code).replace(/\s+/g, ''));
  if (!m) throw new Error('That is not a code from The Open Space');
  if (m[1] !== kind) throw new Error(kind === 'I' ? 'That is a reply. An invite is needed here' : 'That is an invite. A reply is needed here');
  if (m[3].length > 20000) throw new Error('That code is too long');
  try {
    let u = un64(m[3]); if (m[2] === '1') u = await pipe(u, new DecompressionStream('deflate-raw'));
    return { type: kind === 'I' ? 'offer' : 'answer', sdp: new TextDecoder().decode(u) };
  } catch { throw new Error('Part of the code is missing. Copy all of it'); }
}

export class Peer {
  constructor() {
    this.pc = new RTCPeerConnection({ iceServers: ICE });
    this.open = false; this.closed = false; this.onOpen = this.onClose = this.onMessage = null; this.lastAt = performance.now();
    this.pc.onconnectionstatechange = () => { if (this.pc.connectionState === 'failed') this.close('lost'); };
    this.pc.ondatachannel = (e) => this.use(e.channel);
  }
  use(ch) {
    if (ch.label === 'ev') this.ev = ch; else if (ch.label === 'st') this.st = ch; else return;
    ch.onmessage = (e) => { this.lastAt = performance.now(); if (typeof e.data !== 'string' || e.data.length > BIG) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') this.onMessage?.(m); };
    ch.onopen = () => { if (!this.open && this.ev?.readyState === 'open' && this.st?.readyState === 'open') { this.open = true; this.lastAt = performance.now(); this.onOpen?.(); } };
    ch.onclose = () => this.close('lost');
  }
  gathered() {
    const pc = this.pc; if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((ok) => { const t = setTimeout(ok, GATHER_MS); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
  }
  // the one who begins: an invite; then the reply to it
  async offer() {
    this.use(this.pc.createDataChannel('ev')); this.use(this.pc.createDataChannel('st', { ordered: false, maxRetransmits: 0 }));
    await this.pc.setLocalDescription(await this.pc.createOffer()); await this.gathered();
    return encode('I', this.pc.localDescription);
  }
  async finish(reply) { await this.pc.setRemoteDescription(await decode('R', reply)); }
  // the other one: a reply to that invite
  async answer(invite) {
    await this.pc.setRemoteDescription(await decode('I', invite));
    await this.pc.setLocalDescription(await this.pc.createAnswer()); await this.gathered();
    return encode('R', this.pc.localDescription);
  }
  // fast: it may be lost, and is left out while the line is busy
  send(m, fast = false) {
    const ch = fast ? this.st : this.ev;
    if (ch?.readyState !== 'open' || (fast && ch.bufferedAmount > 60000)) return false;
    try { ch.send(JSON.stringify(m)); return true; } catch { return false; }
  }
  close(why = 'closed') {
    if (this.closed) return;
    this.closed = true; this.open = false;
    try { this.pc.close(); } catch { /* it is gone already */ }
    this.onClose?.(why);
  }
}
