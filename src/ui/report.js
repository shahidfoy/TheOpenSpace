import { KINDS, formUrl, gather, pin } from '../sim/report.js';
import { esc, Overlay, setHtml } from './mission/parts.js';
import { isTouch } from './tutorial.js';
import './mission/mission.css';
import './report.css';

// REPORT A PROBLEM: from the settings, the street's menu and the start menu. Where you are is taken down as it opens, you say
// what is wrong, and it becomes an issue on the game's GitHub by way of our own function (functions/packages/reports/send).
const API = '/api/reports/send', MOST = 2000;
const WHY = { many: 'A lot of reports have come in this hour. Try again later, or send it on GitHub yourself.', report: 'Say a little more about it first.' };

export class Report extends Overlay {
  constructor(app) {
    super(app, 'xm-report'); this.kind = 'broken'; this.text = '';
    this.el.innerHTML = '<div class="xm-back"></div><div class="xm-frame"><header><h1>Report a problem</h1><button class="xm-x" data-x="close">Close</button></header><main></main><p class="xm-note" role="status"></p></div>';
    this.main = this.el.querySelector('main');
    this.el.addEventListener('input', (e) => { if (e.target.dataset.in === 'what') { this.text = e.target.value; this.ready(); } });
  }
  open() {
    this.from = document.activeElement; this.done = null; this.sending = false; this.stuck = false; this.say('');
    this.at = gather(this.app, { ua: navigator.userAgent, width: innerWidth, height: innerHeight, touch: isTouch(), version: __VERSION__ });
    this.show(true); this.draw();
    if (!isTouch()) this.el.querySelector('textarea')?.focus({ preventScroll: true });
  }
  close() { this.show(false); this.from?.isConnected && this.from.focus?.({ preventScroll: true }); }
  say(t) { this.el.querySelector('.xm-note').textContent = t; }
  ready() { const b = this.el.querySelector('[data-x="send"]'); if (b) b.disabled = this.sending || this.text.trim().length < 5; }
  draw() {
    const A = this.at, D = this.done;
    if (D) {
      setHtml(this.main, `<h2>${D.dry ? 'Test only: nothing was sent' : 'Thank you, it is sent'}</h2><p class="xm-text">${D.dry ? 'This is a development copy of the game. The published one would have made an issue of it.' : `It is issue ${esc(D.number)} on the game's GitHub, where you can follow what becomes of it.`}</p>
        <div class="xm-go">${D.url ? `<a class="rp-link" href="${esc(D.url)}" target="_blank" rel="noopener">See it on GitHub</a>` : ''}<button class="xm-big" data-x="close" data-first>Back to the game</button></div>`);
      this.el.querySelector('[data-first]').focus({ preventScroll: true }); return;
    }
    setHtml(this.main, `<div class="rp-kinds" role="group" aria-label="What kind of report">${KINDS.map(([id, name]) => `<button data-x="kind" data-v="${id}" aria-pressed="${id === this.kind}" class="${id === this.kind ? 'on' : ''}">${name}</button>`).join('')}</div>
      <label class="rp-what"><b>What did you see, and what did you expect?</b><textarea data-in="what" data-lines maxlength="${MOST}" rows="5"></textarea></label>
      <h3>Sent with it</h3><dl class="rp-facts"><dt>Place</dt><dd>${esc(A.place)}</dd>${pin(A) ? `<dt>Pinned at</dt><dd>${pin(A)}</dd>` : ''}${A.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      <p class="xm-small">Reports are public: anybody can read them on GitHub. Leave out names, addresses and anything else private.</p>
      <div class="xm-go"><button class="xm-big" data-x="send">${this.sending ? 'Sending' : 'Send report'}</button>${this.stuck ? `<a class="rp-link" href="${esc(formUrl({ ...A, kind: this.kind, what: this.text.trim() }))}" target="_blank" rel="noopener">Send it on GitHub instead</a>` : ''}</div>`);
    const t = this.el.querySelector('textarea'); if (t.value !== this.text) t.value = this.text;
    t.disabled = this.sending; this.ready();
  }
  async act(x, v) {
    if (x === 'close') return this.close();
    if (this.sending) return;
    if (x === 'kind') { this.kind = v; this.draw(); this.el.querySelector(`[data-v="${v}"]`).focus({ preventScroll: true }); return; }
    if (x !== 'send' || this.text.trim().length < 5) return;
    this.sending = true; this.stuck = false; this.say(''); this.draw();
    let out = null, why = '';
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: this.kind, what: this.text.trim(), ...this.at }), signal: AbortSignal.timeout(20000) });
      const j = await r.json(); if (r.ok && j.ok) out = j; else why = j.error;
    } catch { /* (no way through: said below) */ }
    this.sending = false;
    if (out) { this.done = out; this.text = ''; } else { this.stuck = why !== 'report'; this.say(WHY[why] || 'It could not be sent from here. What you wrote is kept: try again, or send it on GitHub yourself.'); }
    this.draw();
  }
}
let one = null;
export const report = (app) => (one ||= new Report(app)).open();
