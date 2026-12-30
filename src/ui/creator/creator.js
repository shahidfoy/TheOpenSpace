// THE CHARACTER CREATOR: the figure on one side (stage.js), everything there is to choose on the other (creator/catalog.js), and
// each choice shown on them as soon as it is built. What cannot be worn with the newest choice is swapped or taken off, and said
// (creator/recipe.js settle). Saved ones are in the wardrobe and are who you play as (creator/mine.js).
import { TOPS, BOTTOMS, COATS, SHOES, HAIRS, MENS, HUES, IRIS, SKINS, GEAR, PLACES, DYE_NAMES, inOrder } from '../../creator/catalog.js';
import { clean, draw, settle, keyOf, tucks, stockinged, CUPS } from '../../creator/recipe.js';
import { LOOKS } from '../../creator/looks.js';
import { linkTo, linkToCreator, fromPaste } from '../../creator/link.js';
import { mine, MOST } from '../../creator/mine.js';
import { forge, rest, roomy } from '../../creator/forge.js';
import { Stage } from './stage.js';
import './creator.css';

const DIR = '/characters/creator/tiles/', DRAFT = 'openspace_draft', BACK = 'openspace_creator_back', slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const NAMES = ['Riku', 'Mei', 'Kai', 'Noa', 'Ren', 'Yuki', 'Sora', 'Aki', 'Jun', 'Nao', 'Haru', 'Rei', 'Zed', 'Ivy', 'Dex', 'Nova'];
const INKS = ['#17171f', '#4a4a5c', '#9aa0b0', '#f0f0f4', '#c8301e', '#e2872a', '#e2b552', '#c8ff3a', '#0f6a58', '#2ab0a8', '#3a8ae0', '#26356a', '#5a3cc8', '#e0307a', '#ff9cbc', '#6a4630'];
const TABS = [['looks', 'Looks'], ['body', 'Body'], ['eyes', 'Eyes'], ['hair', 'Hair'], ['top', 'Top'], ['bottom', 'Bottom'], ['coat', 'Coat'], ['shoes', 'Shoes'], ['gear', 'Accessories'], ['drone', 'Drones']];
const WORN = PLACES.filter((p) => p !== 'drone'); // (a drone is not worn: it has a tab to itself)
const VIEW = { drone: 'near', eyes: 'head', hair: 'head', shoes: 'feet' }, GEAR_VIEW = { head: 'head', face: 'head', eyewear: 'head', neck: 'head' };
const copy = (r) => JSON.parse(JSON.stringify(r)), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* (not kept, then) */ } return null; };
const any = (a) => a[Math.floor(Math.random() * a.length)];

// (what was being made when the page had to be loaded again)
const carried = () => { try { const x = JSON.parse(sessionStorage.getItem(BACK)); sessionStorage.removeItem(BACK); return x?.r ? { id: mine.find(x.id) ? x.id : null, r: clean(x.r) } : null; } catch { return null; } };

export class Creator {
  constructor(app, { id, given, saved, dropped, done }) {
    const left = carried(); if (left && !given) id = left.id;
    this.app = app; this.saved = saved; this.dropped = dropped; this.done = done; this.id = mine.find(id) ? id : null; let first = this.id ? copy(mine.find(id).recipe) : null;
    if (!first) { try { first = clean(JSON.parse(store(DRAFT))); if (!store(DRAFT)) first = null; } catch { first = null; } } if (!first) { first = clean(any(LOOKS).r); first.name = any(NAMES); }
    const mineFirst = first; if (left && !given) first = left.r; else if (given) first = copy(given);
    this.r = first; this.back = given ? [mineFirst] : []; this.forth = []; this.tab = 'looks'; this.place = 'head'; this.clean = JSON.stringify(left && !given ? mineFirst : first);
    const el = (this.el = document.createElement('div')); el.className = 'chc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Create a character');
    el.innerHTML = `<div class="chc-stage"><div class="chc-slab"></div><div class="chc-busy" hidden><i></i><span>Making it</span></div><div class="chc-say" role="status" hidden></div>
        <div class="chc-views"><button data-a="run" aria-pressed="false">Run</button><button data-a="view" data-v="full">Whole</button><button data-a="view" data-v="head">Head</button></div></div>
      <section class="chc-side"><header><label>Name<input class="chc-name" maxlength="16" autocomplete="off" spellcheck="false"></label><button class="chc-x" data-a="share">Share</button><button class="chc-x" data-a="close">Leave</button></header>
        <nav class="chc-tabs">${TABS.map(([k, n]) => `<button data-a="tab" data-t="${k}">${n}</button>`).join('')}</nav><div class="chc-body"></div>
        <footer><button data-a="random">Random</button><button data-a="undo">Undo</button><button data-a="redo">Redo</button><button class="chc-go" data-a="save">Save and play</button></footer></section>`;
    document.body.appendChild(el); this.body = el.querySelector('.chc-body'); this.nameBox = el.querySelector('.chc-name'); this.nameBox.value = this.r.name;
    this.stage = new Stage(el.querySelector('.chc-stage'), { busy: (on) => this.busy(on), failed: (e) => (e?.gone && navigator.onLine !== false ? this.say('The game has been updated since you opened it. Reload it to carry on. This character is kept', true, 'reload') : this.say('That could not be made. Check your connection and try again', true)) });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a, b); });
    el.addEventListener('input', (e) => { const i = e.target; if (i === this.nameBox) { this.r.name = i.value; this.keep(); } else if (i.dataset.range) this.change((r) => { r[i.dataset.range] = +i.value; }, '', 'slide-' + i.dataset.range); else if (i.dataset.any) this.change((r) => this.paint(r, i.dataset.any, i.value), '', 'ink-' + i.dataset.any); });
    // (the game reads the same keys: it hears none of them)
    this.keys = (e) => { e.stopImmediatePropagation(); if (e.type !== 'keydown') return; const typing = e.target === this.nameBox || e.target.classList?.contains('chc-code'); if (e.code === 'Escape') { e.preventDefault(); this.close(); } else if ((e.ctrlKey || e.metaKey) && !typing && e.code === 'KeyZ') { e.preventDefault(); this.act(e.shiftKey ? 'redo' : 'undo'); } };
    for (const t of ['keydown', 'keyup', 'keypress']) addEventListener(t, this.keys, true);
    this.draw(); this.build(0);
    if (given) this.say(`${given.name ? `This is ${given.name}` : 'This character was'} ${given.name ? ', ' : ''}shared with you. Save to play as them, or change anything you like`.replace(' ,', ','));
  }
  frame(dt) { this.stage.frame(dt); }

  // ---------------- changing something
  // fn changes the recipe; slot: what was chosen (it wins over what does not go with it); run: changes of one name in a row are one step back
  change(fn, slot = '', run = '') {
    const was = copy(this.r), r = copy(this.r); fn(r); const wanted = r.gear[slot], said = settle(r, slot);
    if (wanted && !r.gear[slot]) { this.say(said[said.length - 1] || 'That does not go with the rest', true); return; }
    const next = clean({ ...r, name: this.r.name }); if (JSON.stringify(next) === JSON.stringify(clean(was))) { if (said.length) this.say(said.join('. '), true); return; }
    if (!run || run !== this.run) { this.back.push(was); if (this.back.length > 60) this.back.shift(); } this.run = run; this.forth = []; this.r = next; this.r.name = this.nameBox.value; if (said.length) this.say(said.join('. ')); this.keep(); this.draw(!!run); this.build(run ? 260 : 60);
  }
  paint(r, where, c) {
    const [k, n] = where.split('.'); if (k === 'skin' || k === 'eyes') r[k] = c || null; else if (k === 'eyeR') r.eyeR = c || null;
    else if (k === 'hue') { const h = typeof r.hue === 'string' ? HUES[r.hue] : r.hue; r.hue = { mid: h.mid, tip: h.tip, [n]: c }; } else { const d = { ...r.dye[k] }; if (c) d[n] = c; else delete d[n]; r.dye[k] = d; }
  }
  build(wait) { const s = this.el.querySelector('.chc-say'); if (s.querySelector('button')) s.hidden = true; clearTimeout(this.later); this.later = setTimeout(() => this.stage.show(copy(this.r)), wait); }
  keep() { if (!this.id) store(DRAFT, JSON.stringify(this.r)); }
  step(from, to) { const r = from.pop(); if (!r) return; to.push(copy(this.r)); this.run = ''; this.r = { ...r, name: this.nameBox.value }; this.keep(); this.draw(); this.build(0); }
  whole(r) { this.change((q) => { const name = q.name; for (const k of Object.keys(q)) delete q[k]; Object.assign(q, copy(r), { name }); }); this.stage.look('full'); this.views(); }

  act(a, b) {
    const d = b?.dataset || {}, r = this.r;
    if (a === 'close') return this.close(); if (a === 'undo') return this.step(this.back, this.forth); if (a === 'redo') return this.step(this.forth, this.back);
    if (a === 'tab') { this.tab = d.t; this.look(); this.draw(); this.body.scrollTop = 0; return; } if (a === 'place') { this.place = d.p; this.look(); this.draw(); this.body.scrollTop = 0; return; }
    if (a === 'run') { this.stage.move(!this.stage.moving); b.setAttribute('aria-pressed', this.stage.moving); if (this.stage.moving) this.stage.look('full'); this.views(); return; }
    if (a === 'view') { this.stage.look(d.v); this.views(); return; }
    if (a === 'random') { const x = this.next?.male === r.male ? this.next : this.lot(r.male); this.next = null; this.whole(x); this.ahead(r.male); return; }
    if (a === 'look') return this.whole(clean(LOOKS.find((x) => x.id === d.n).r)); if (a === 'mine') return this.swap(d.id); if (a === 'drop') return this.drop(d.id, b); if (a === 'fresh') return this.swap(null);
    if (a === 'set') return this.change((q) => { q[d.k] = d.k === 'male' ? d.v === '1' : d.k === 'out' || d.k === 'bare' ? d.v === '1' : /^\d+$/.test(d.v) ? +d.v : d.v || null; if (d.k === 'hips') q.butt = q.hips; /* (one choice sizes both) */ }, d.k);
    if (a === 'wear') return this.change((q) => { if (q[d.k] !== d.v) delete q.dye[d.k]; q[d.k] = d.v || null; if (d.k === 'top') q.out = null; }, d.k);
    if (a === 'gear') { const n = +d.n; return this.change((q) => { delete q.dye[d.p]; if (n && q.gear[d.p] !== n) q.gear[d.p] = n; else delete q.gear[d.p]; }, d.p); }
    if (a === 'ink') return this.change((q) => { if (d.k === 'hue') q.hue = d.c; else this.paint(q, d.k, d.c); });
    if (a === 'reload') { try { sessionStorage.setItem(BACK, JSON.stringify({ id: this.id, r: this.r })); } catch { /* (the draft is kept in any case) */ } this.keep(); location.href = linkToCreator(); location.reload(); return; }
    if (a === 'share') return this.share(linkTo({ ...r, name: this.nameBox.value }), `${this.nameBox.value.trim() || 'My character'} in The Open Space`, 'The link is copied. Whoever opens it gets this character'); if (a === 'invite') return this.share(linkToCreator(), 'Make your own character in The Open Space', 'The link is copied. It opens the character creator');
    if (a === 'file') return this.file(b);
    if (a === 'paste') { const q = fromPaste(this.el.querySelector('.chc-code').value); if (!q) return this.say('There is no character in that. Paste the whole link', true); if (q.name) this.nameBox.value = q.name; this.whole(q); return this.say('Here is the character from that link'); }
    if (a === 'save' || a === 'asnew') return this.save(a === 'asnew');
  }
  // the character as a file, for other apps (creator/export.js)
  async file(b) {
    if (this.filing) return; this.filing = true; if (b) b.disabled = true; const r = { ...copy(this.r), name: this.nameBox.value }; this.say('Making the file');
    try { const { toVrm, fileName } = await import('../../creator/export.js'), same = this.stage.now === 'r' + keyOf(clean(r)), u = await toVrm(r, same ? this.stage.picture(512) : ''); if (!this.el) return; const l = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([u], { type: 'application/octet-stream' })), download: fileName(r.name) }); document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); this.say(`${l.download} is downloading`); }
    catch (e) { console.warn('no file:', e); if (this.el) this.say('The file could not be made. Please try again', true); } finally { this.filing = false; const q = this.el?.querySelector('[data-a=file]'); if (q) q.disabled = false; }
  }
  // a link goes out by the phone's own way of sharing, where there is one; everywhere else it is copied
  async share(url, title, said) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title, text: title, url }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); if (this.el) this.say(said); } catch { if (!this.el) return; this.tab = 'looks'; this.draw(); const i = this.el.querySelector('.chc-code'); i.value = url; i.scrollIntoView({ block: 'center' }); i.select(); this.say('Copy the link from the box'); }
  }
  // (a link opened while this is already open: it can be undone)
  take(q) { if (q.name) this.nameBox.value = q.name; this.whole(q); this.say(`${q.name || 'This character'} was shared with you. Undo brings yours back`); }
  // somebody at random, of the body there is now. The next one is made while this one is being looked at
  lot(male) { let n; do n = 1 + Math.floor(Math.random() * 1e6); while ((n % 5 === 1 || n % 5 === 3) !== male); return draw(n); }
  ahead(male) { if (!roomy()) return; const x = (this.next = this.lot(male)); forge(x, { spare: true }).catch(() => {}); }
  look() { this.stage.look(this.stage.moving ? 'full' : this.tab === 'gear' ? GEAR_VIEW[this.place] || 'full' : VIEW[this.tab] || 'full'); this.views(); }
  // another of the player's own, or a new one
  swap(id) {
    if (this.dirty() && this.sure !== 'swap' + id) { this.sure = 'swap' + id; return this.say('What you changed is not saved. Press again to leave it', true); } this.sure = '';
    const x = id && mine.find(id); this.id = x ? id : null; this.r = x ? copy(x.recipe) : { ...clean(any(LOOKS).r), name: any(NAMES) }; this.nameBox.value = this.r.name; this.back = []; this.forth = []; this.clean = JSON.stringify(this.r); this.keep(); this.draw(); this.build(0);
  }
  dirty() { return this.id ? JSON.stringify(this.r) !== this.clean : this.back.length > 0; }
  drop(id, b) { if (this.sure !== id) { this.sure = id; b.textContent = 'Press again'; return; } this.sure = ''; const now = this.id === id; mine.drop(id); if (now) { this.id = null; this.keep(); } this.dropped?.(id); this.draw(); }
  async save(anew) {
    if (this.saving) return; const id = anew ? null : this.id; if (!id && mine.list.length >= MOST) return this.say(`You have ${MOST} characters, which is all there is room for. Delete one under Looks first`, true);
    this.saving = true; this.el.classList.add('saving'); clearTimeout(this.later);
    try {
      this.r.name = this.nameBox.value.trim() || any(NAMES); const r = clean(this.r); await this.stage.show(r); if (!this.el) return; if (this.stage.now !== 'r' + keyOf(r)) return; // (it could not be made, and that has been said)
      const was = mine.save(r, this.stage.picture(), id); if (!was) return this.say('This browser would not keep it. Free some space for this site and try again', true);
      store(DRAFT, ''); this.back = []; this.saved?.(was); this.leave();
    } finally { this.saving = false; this.el?.classList.remove('saving'); }
  }
  close() { if (this.id && this.dirty() && this.sure !== 'close') { this.sure = 'close'; return this.say('What you changed is not saved. Press Leave again to go without it', true); } this.leave(); }
  leave() { clearTimeout(this.later); clearTimeout(this.hush); for (const t of ['keydown', 'keyup', 'keypress']) removeEventListener(t, this.keys, true); this.stage.dispose(); this.el.remove(); this.el = null; setTimeout(rest, 20000); this.done(); }

  // ---------------- what is on the screen
  busy(on) { const b = this.el?.querySelector('.chc-busy'); clearTimeout(this.soon); if (b) { if (on) this.soon = setTimeout(() => { b.hidden = false; }, 180); else b.hidden = true; } }
  say(t, bad, act = '') { const s = this.el.querySelector('.chc-say'); s.textContent = t; if (act) s.insertAdjacentHTML('beforeend', ` <button data-a="${act}">Reload</button>`); s.classList.toggle('bad', !!bad); s.hidden = false; clearTimeout(this.hush); this.hush = setTimeout(() => { s.hidden = true; this.sure = ''; }, act ? 60000 : 5200); }
  views() { this.el.querySelectorAll('[data-a=view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === this.stage.view)); }
  // (a row that runs off a small screen is moved along until this one shows)
  into(b) { const p = b.parentElement, l = b.offsetLeft - p.offsetLeft; if (l < p.scrollLeft + 20 || l + b.offsetWidth > p.scrollLeft + p.clientWidth - 20) p.scrollLeft = l - (p.clientWidth - b.offsetWidth) / 2; }
  // sliding: only the numbers beside what is being slid are written anew, or it would be taken from under the finger
  draw(sliding) {
    const r = this.r, E = this.el; E.querySelectorAll('.chc-tabs button').forEach((b) => { const on = b.dataset.t === this.tab; if (on && b.getAttribute('aria-current') !== 'true') this.into(b); b.setAttribute('aria-current', on); }); E.querySelector('[data-a=undo]').disabled = !this.back.length; E.querySelector('[data-a=redo]').disabled = !this.forth.length; this.views();
    if (sliding) { this.body.querySelectorAll('[data-range]').forEach((i) => { i.nextElementSibling.textContent = `${Math.round(r[i.dataset.range] * 100)}%`; }); return; }
    const top = this.body.scrollTop, bar = this.body.querySelector('.chc-places')?.scrollLeft; this.body.innerHTML = this['p_' + this.tab](r); this.body.scrollTop = top; const p = this.body.querySelector('.chc-places'); if (p) { p.scrollLeft = bar || 0; this.into(p.querySelector('[aria-pressed=true]')); }
  }
  tile(pic, name, on, data, dim = '') { return `<button class="chc-tile${dim ? ' dim' : ''}" ${data} aria-pressed="${on}"${dim ? ` title="${esc(dim)}"` : ''}>${pic ? `<img src="${pic}" alt="" loading="lazy" decoding="async">` : '<span class="chc-none"></span>'}<b>${esc(name)}</b></button>`; }
  pics(k, list, now) { const s = this.r.male ? 'm' : 'f'; return `<div class="chc-tiles">${list.map(([v, n]) => this.tile(v ? `${DIR}${s}-${k}-${slug(v)}.webp` : '', n, (now || '') === v, `data-a="${k === 'hair' ? 'set' : 'wear'}" data-k="${k}" data-v="${v}"`)).join('')}</div>`; }
  picks(k, list, now) { return `<div class="chc-row">${list.map(([v, n]) => `<button data-a="set" data-k="${k}" data-v="${v}" aria-pressed="${String(now) === String(v)}">${n}</button>`).join('')}</div>`; }
  inks(k, name, list, now, blank = 'As made') { const own = now && !list.includes(now); return `<div class="chc-dye"><h3>${name}</h3><div class="chc-inks">${blank ? `<button class="chc-asis" data-a="ink" data-k="${k}" data-c="" aria-pressed="${!now}">${blank}</button>` : ''}${list.map((c) => `<button data-a="ink" data-k="${k}" data-c="${c}" style="--c:${c}" aria-label="${c}" aria-pressed="${now === c}"></button>`).join('')}<label class="chc-any${own ? ' on' : ''}" style="--c:${own ? now : 'transparent'}" title="Any colour"><input type="color" data-any="${k}" value="${now || '#888888'}" aria-label="Any colour"></label></div></div>`; }
  dyes(k, names) { const d = this.r.dye[k] || {}; return names.map((n) => this.inks(`${k}.${n}`, DYE_NAMES[n], INKS, d[n])).join(''); }

  p_looks() {
    return `${mine.list.length ? `<h3>Yours</h3><div class="chc-tiles">${mine.list.map((x) => `<div class="chc-own">${this.tile(x.pic, x.recipe.name || 'Unnamed', x.id === this.id, `data-a="mine" data-id="${x.id}"`)}<button class="chc-drop" data-a="drop" data-id="${x.id}">Delete</button></div>`).join('')}</div>
      <div class="chc-row"><button data-a="fresh">Start a new one</button>${this.id ? '<button data-a="asnew">Save as another</button>' : ''}</div>` : ''}<h3>Start from one of these</h3><div class="chc-tiles chc-looks">${LOOKS.map((x) => this.tile(`${DIR}look-${x.id}.webp`, x.name, false, `data-a="look" data-n="${x.id}"`)).join('')}</div>
      <h3>Share</h3><div class="chc-row"><button data-a="share">Share this character</button><button data-a="invite">Share a link to the creator</button></div><h3>Use it elsewhere</h3><div class="chc-row"><button data-a="file">Download as a VRM file</button></div><p class="chc-note">VRM is a common format for 3D characters. Many VTuber and avatar apps open it. Blender and Unity need a free VRM add-on.</p><div class="chc-row"><input class="chc-code" placeholder="Paste a character's link here" autocomplete="off" spellcheck="false" aria-label="A character's link or code"><button data-a="paste">Use it</button></div>`;
  }
  p_body(r) {
    const five = [1, 2, 3, 4, 5].map((n) => [n, n]), slide = (k, n, a, b) => `<label class="chc-slide"><span>${n}</span><input type="range" data-range="${k}" min="${a}" max="${b}" step=".01" value="${r[k]}"><output>${Math.round(r[k] * 100)}%</output></label>`;
    return `<h3>Body</h3>${this.picks('male', [['0', 'Female'], ['1', 'Male']], r.male ? '1' : '0')}${slide('height', 'Height', .9, 1.1)}${slide('build', 'Shoulders', .88, 1.14)}${r.male ? '' : `<h3>Cup size</h3>${this.picks('cup', CUPS.map((c) => [c, c]), r.cup)}`}<h3>Hips</h3>${this.picks('hips', five, r.hips)}${this.inks('skin', 'Skin', SKINS.filter(Boolean), r.skin, 'Fair')}`;
  }
  p_eyes(r) { const l = IRIS.map((x) => x[1]); return this.inks('eyes', 'Eyes', l, r.eyes, '') + this.inks('eyeR', 'The other eye', l, r.eyeR, 'The same'); }
  p_hair(r) {
    const h = typeof r.hue === 'string' ? HUES[r.hue] : r.hue, all = inOrder('hair', Object.keys(HAIRS)), men = inOrder('hair', MENS), l = r.male ? [...men, ...all.filter((x) => !MENS.includes(x))] : [...all.filter((x) => !MENS.includes(x)), ...men];
    return `<h3>Colour</h3><div class="chc-inks">${Object.entries(HUES).map(([k, c]) => `<button data-a="ink" data-k="hue" data-c="${k}" style="--c:linear-gradient(160deg,${c.root},${c.mid} 45%,${c.tip})" aria-label="${k}" aria-pressed="${r.hue === k}"></button>`).join('')}<label class="chc-any on" style="--c:${h.mid}" title="Any colour">Hair<input type="color" data-any="hue.mid" value="${h.mid}"></label><label class="chc-any on" style="--c:${h.tip}" title="Any colour">Tips<input type="color" data-any="hue.tip" value="${h.tip}"></label></div><h3>Style</h3>${this.pics('hair', l.map((k) => [k, HAIRS[k]]), r.hair)}`;
  }
  clothes(k, all, none) { const w = this.r.male ? 'M' : 'F', l = inOrder(k, Object.keys(all)).filter((n) => all[n].who.includes(w)).map((n) => [n, n]); return this.pics(k, none ? [['', 'None'], ...l] : l, this.r[k]); }
  p_top(r) { const T = TOPS[r.top], B = BOTTOMS[r.bottom], inn = tucks(T, B, r.out ?? undefined); return `${T.none ? '' : this.dyes('top', ['col', 'alt'])}${T.cut === 'shirt' ? `<h3>Worn</h3>${this.picks('out', [['0', 'Tucked in'], ['1', 'Out']], inn ? '0' : '1')}` : ''}<h3>Tops</h3>${this.clothes('top', TOPS)}`; }
  p_bottom(r) { return `${this.dyes('bottom', ['col', 'alt'])}${stockinged(BOTTOMS[r.bottom]) ? `<h3>Legs</h3>${this.picks('bare', [['0', 'Tights'], ['1', 'Bare legs']], r.bare ? '1' : '0')}` : ''}<h3>Trousers, shorts and skirts</h3>${this.clothes('bottom', BOTTOMS)}`; }
  p_coat(r) { return `${r.coat ? this.dyes('coat', ['col', 'alt']) : ''}<h3>Coats and jackets</h3>${this.clothes('coat', COATS, true)}`; }
  p_shoes(r) { return `${r.shoes === 'Barefoot' ? '' : this.dyes('shoes', ['col', 'alt'])}<h3>Shoes</h3>${this.pics('shoes', SHOES.map((n) => [n, n]), r.shoes)}`; }
  p_drone(r) {
    const [, list] = GEAR.drone, on = list.find((x) => x.n === r.gear.drone);
    return `<p class="chc-note">A drone flies beside you, so it goes with any clothes.</p><h3>Drones</h3><div class="chc-tiles">${this.tile('', 'None', !on, 'data-a="gear" data-p="drone" data-n="0"')}${inOrder('drone', list, (x) => x.n).map((x) => this.tile(`${DIR}gear-${x.n}.webp`, x.name, x === on, `data-a="gear" data-p="drone" data-n="${x.n}"`)).join('')}</div>${on ? this.dyes('drone', on.dye) : ''}`;
  }
  p_gear(r) {
    const p = this.place, [name, list] = GEAR[p], on = list.find((x) => x.n === r.gear[p]);
    const no = (n) => { const q = copy(r); q.gear[p] = n; const said = settle(q, p); return q.gear[p] ? '' : said[said.length - 1] || 'Does not go with the rest'; };
    return `<div class="chc-places">${WORN.map((k) => `<button data-a="place" data-p="${k}" aria-pressed="${k === p}">${GEAR[k][0]}${r.gear[k] ? '<i></i>' : ''}</button>`).join('')}</div>${on ? this.dyes(p, on.dye) : ''}<h3>${name}</h3><div class="chc-tiles">${this.tile('', 'None', !on, `data-a="gear" data-p="${p}" data-n="0"`)}${list.map((x) => this.tile(`${DIR}gear-${x.n}.webp`, x.name, x === on, `data-a="gear" data-p="${p}" data-n="${x.n}"`, no(x.n))).join('')}</div>`;
  }
}
