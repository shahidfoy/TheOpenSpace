"""THE SOUNDTRACK, written out by hand and played by recorded.py. `python songs.py [name ...]` renders to public/audio/music.

One tune runs through it, the Tidemark (TIDE below): a piano alone by the sea on the title, a full band at the shoreline,
a music box above the Earth, and in a fight in the minor with the guitars up.

Writing: notes are 'B4/1.5' (pitch / beats), 'r/1' a rest, bars split with | only for the eye. Chords are 'Em9' or 'G/B'.
Drums are sixteen steps a bar: X loud, x plain, o soft."""
import json, os, re, subprocess, sys
import numpy as np
import recorded as S
from synth import SR, midi, amp, edge, chain, hp, lp, peak, fft_eq

KIND = {'': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7, 12), '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), 'maj9': (0, 4, 7, 11, 14), 'm9': (0, 3, 7, 10, 14),
        'add9': (0, 4, 7, 14), 'sus': (0, 5, 7), 'sus2': (0, 2, 7), '9': (0, 4, 7, 10, 14), '13': (0, 4, 10, 14, 21), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 'dim': (0, 3, 6)}


def chord(name):
    """-> pitch class of the bass, and the chord's notes as semitones above C"""
    top, _, low = name.partition('/'); m = re.match(r'([A-G][#b]?)(.*)$', top); root = midi(m[1] + '4') % 12
    return (midi(low + '4') % 12 if low else root), root, [root + i for i in KIND[m[2]]]


def near(pc, centre):
    """the pitch of that name nearest to a height"""
    return centre + (pc - centre + 6) % 12 - 6


def voice(name, centre, n=None):
    _, _, tones = chord(name); return sorted({near(t % 12, centre + 2 * i - len(tones)) for i, t in enumerate(tones)})[:n]


class Song:
    def __init__(self, title, bpm, reverb=(2.2, 3800, 0.9), swing=0.0, seed=1, human=0.006):
        self.title, self.bpm, self.b = title, bpm, 60 / bpm; self.buses = {}; self.reverb = reverb; self.swing = swing; self.r = np.random.RandomState(seed); self.human = human; self.end = 0; self.memo = {}

    def bus(self, name, gain=1.0, pan=0.0, send=0.2, fx=None, wide=0.0): self.buses[name] = dict(gain=gain, pan=pan, send=send, fx=fx, wide=wide, ev=[]); return self

    def t(self, beat):
        """beats to seconds, the off sixteenths (or eighths) pushed late by the swing"""
        if self.swing: q = beat % 1; beat += self.swing * (1 / 3 - 0) * max(0, 1 - abs(q - 0.5) / 0.25) * 0.5
        return beat * self.b

    def hit(self, bus, beat, y, gain=1.0, tight=False):
        at = self.t(beat) + (0 if tight else self.r.randn() * self.human); self.buses[bus]['ev'].append((max(0, int(at * SR)), y, gain)); self.end = max(self.end, beat)

    def note(self, bus, fn, beat, m, beats, vel=0.7, **k):
        v = round(float(np.clip(vel + self.r.randn() * 0.035, 0.05, 1)) * 20) / 20; seed = self.r.randint(3); key = (fn.__name__, m, round(beats * self.b, 3), v, seed, tuple(sorted(k.items())))
        if key not in self.memo: self.memo[key] = fn(m, beats * self.b, v, seed=seed, **k).astype(np.float32)
        self.hit(bus, beat, self.memo[key]); self.end = max(self.end, beat + beats)

    def mel(self, bus, fn, bar, text, vel=0.7, up=0, legato=1.0, slur=False, **k):
        beat = bar * 4.0; last = None
        for tok in text.replace('|', ' ').split():
            p, d = tok.split('/'); d = float(d)
            if p != 'r':
                m = midi(p) + up; acc = 0.05 if beat % 2 == 0 else 0
                kk = dict(k, frm=last) if slur and last and abs(last - m) < 6 else k
                self.note(bus, fn, beat, m, d * legato, vel + acc, **kk); last = m
            else: last = None
            beat += d
        return beat

    def drums(self, bus, bar, bars, fills=None, vel=1.0, **parts):
        """parts: kick='X...x...' and so on, one bar or several, repeated"""
        fn = dict(kick=S.kick, snare=S.snare, hat=S.hat, open=lambda v, seed: S.hat(v, seed, 0.8), crash=S.crash, ride=lambda v, seed: S.crash(v, seed, True), clap=S.clap, shaker=S.shaker, tamb=S.tamb, brush=lambda v, seed: S.snare(v, seed, True), rim=lambda v, seed: S.fft_eq(S.snare(v, seed), hp(900)) * 0.5,
                  hitom=lambda v, seed: S.tom(v, seed, 150), lotom=lambda v, seed: S.tom(v, seed, 88))
        for name, pat in parts.items():
            pat = pat.replace(' ', '')
            for i in range(bars * 16):
                c = pat[i % len(pat)]
                if c in 'Xxo': self.hit(bus, bar * 4 + i / 4, fn[name](vel * {'X': 1.0, 'x': 0.72, 'o': 0.36}[c] * (1 + self.r.randn() * 0.05), int(self.r.randint(4))))

    def render(self, loud=-15.0, loop=None):
        n = int((self.end * self.b + 5) * SR); dry, wet = np.zeros((2, n)), np.zeros((2, n))
        for name, B in self.buses.items():
            if not B['ev']: continue
            x = np.zeros(n)
            for at, y, g in B['ev']: e = min(n, at + len(y)); x[at:e] += y[:e - at] * g
            if B['fx']: x = B['fx'](x)
            a = (B['pan'] + 1) * np.pi / 4; L, R = np.cos(a), np.sin(a); st = np.array([x * L, x * R]) * B['gain'] * 1.2
            if B['wide']: d = int(0.013 * SR); lag = np.r_[np.zeros(d), x[:-d]] * B['wide'] * B['gain'] * 0.4; st += np.array([-lag, lag])          # (a wider image, and the same in mono)
            dry += st; wet += st * B['send']
        sec, dark, amt = self.reverb; w = S.convolve(wet, S.hall(sec, dark))[:, :n]; x = dry + w * amt * 1.5
        x = np.array([fft_eq(c, chain(hp(28), peak(280, 0.88, 0.7), peak(11000, 1.18, 0.8))) for c in x])
        x /= max(1e-6, np.percentile(np.abs(x), 99.7)) / 0.5; x = S.glue(x)
        self.loop = loop * 4 * self.b if loop else None
        return finish(x, loud, self.end * self.b + 4.8)


def loudness(x):
    """near enough to LUFS: K-weighted, in 0.4 s blocks, the quiet ones left out"""
    k = np.array([fft_eq(c, chain(hp(60), lambda f: 1 + 0.585 / (1 + (1500 / np.maximum(f, 1)) ** 4))) for c in x]); b = int(0.4 * SR); m = k.shape[1] // b
    p = (k[:, :m * b].reshape(2, m, b) ** 2).mean(2).sum(0); p = p[p > 1e-7]; p = p[p > p.mean() * 0.1]; return -0.691 + 10 * np.log10(p.mean())


def finish(x, loud, length):
    for _ in range(3): x = S.limit(x * 10 ** ((loud - loudness(x)) / 20))
    n = min(x.shape[1], int(length * SR)); x = x[:, :n]; f = int(1.5 * SR); x[:, -f:] *= np.linspace(1, 0, f) ** 2
    return x


# ------------------------------------------------------------------ the tune, and ways to play a chord
TIDE = ['B4/1 D5/1 F#5/1.5 E5/.5', 'D5/2 B4/1 G4/1', 'A4/1 B4/1 D5/1.5 B4/.5', 'A4/3 r/1', 'B4/1 D5/1 F#5/1.5 G5/.5', 'B5/1.5 A5/.5 G5/1 D5/1', 'E5/1 G5/1 F#5/1 D5/1', 'E5/2 D5/2']
TIDE_CH = ['Em9', 'Cmaj9', 'G/B', 'Dsus', 'Em9', 'Cmaj9', 'Am7', 'D']
SWELL = ['G5/1.5 F#5/.5 G5/1 B5/1', 'A5/2 F#5/1 D5/1', 'F#5/1.5 E5/.5 F#5/1 A5/1', 'G5/3 E5/1', 'C5/1 E5/1 G5/1 B5/1', 'A5/1.5 G5/.5 D5/2', 'E5/1 F#5/1 G5/1 B5/1', 'A5/4']
SWELL_CH = ['C', 'D', 'Bm7', 'Em7', 'Am7', 'G/B', 'Cmaj7', 'Dsus']


def rolling(s, bus, bar, chords, vel=0.42, up=0, soft=0.3, step=0.5):
    """the left hand: the chord opened out over two octaves, up and back, like water"""
    for i, c in enumerate(chords):
        b, root, tones = chord(c); low = near((b + up) % 12, 43); f = [low, low + 7 if (b == root and 'dim' not in c) else near((tones[2] + up) % 12, low + 7)]; hi = [near((t + up) % 12, 60 + 2 * k) for k, t in enumerate(tones[1:])]
        run = [low, f[1], low + 12] + sorted(set(hi)); path = run + run[-2:0:-1]
        for k in range(int(4 / step)): s.note(bus, S.piano, (bar + i) * 4 + k * step, path[k % len(path)], 4 - k * step + 0.2, vel + (0.09 if k == 0 else 0) - (0.03 if k % 2 else 0), soft=soft)


def held(s, bus, fn, bar, chords, vel=0.4, centre=60, up=0, bars=1, low=False, **k):
    for i, c in enumerate(chords):
        for m in voice(c, centre): s.note(bus, fn, (bar + i * bars) * 4, m + up, 4 * bars, vel, **k)
        if low: s.note(bus, fn, (bar + i * bars) * 4, near((chord(c)[0] + up) % 12, 40), 4 * bars, vel + 0.08, **k)


def bassline(s, bus, fn, bar, chords, pat, vel=0.8, centre=33, up=0):
    """pat: 'beat:beats:step' with step 0 root, 5 fifth, 8 octave"""
    for i, c in enumerate(chords):
        m = near((chord(c)[0] + up) % 12, centre)
        for p in pat.split(): at, d, st = p.split(':'); s.note(bus, fn, (bar + i) * 4 + float(at), m + {'0': 0, '5': 7, '8': 12, '-5': -5}[st], float(d), vel)


def under(s, bus, bar, chords, vel=0.4, up=0, centre=64):
    """second violins under a tune: two notes a bar, each the nearest of the chord to the last, never the whole chord held"""
    m = centre
    for i, c in enumerate(chords):
        T = [(t + up) % 12 for t in chord(c)[2]]
        for k in (0, 1):
            m = min((near(t, m) for t in T if near(t, m) != m and near(t, m) >= 57), key=lambda x: (abs(x - m), abs(x - centre))) if abs(m - centre) < 5 else near(T[1], centre)
            s.note(bus, S.violins, (bar + i) * 4 + k * 2, m, 2.05, vel)


def power(s, bar, chords, pat, vel=0.9, up=0, centre=43, mute=0.0, buses=('gl', 'gr')):
    """two guitarists on the same chords: pat 'beat:beats' (a trailing m: palm on the strings)"""
    for i, c in enumerate(chords):
        root = near((chord(c)[1] + up) % 12, centre)
        for p in pat.split():
            mu = p.endswith('m'); at, d = p.rstrip('m').split(':')
            for b in buses:
                off = abs(s.r.randn()) * 0.004
                for k, iv in enumerate((0, 7, 12)): s.note(b, S.pluck, (bar + i) * 4 + float(at) + off * k, root + iv, float(d) * (0.8 if mu else 0.97), vel, mute=0.75 if mu else mute, bright=0.75, pick=0.1 if b == 'gl' else 0.16)


def jangle(s, bus, bar, chords, vel=0.6, up=0, order=(0, 2, 1, 3, 2, 4, 1, 3), step=0.5, centre=62):
    for i, c in enumerate(chords):
        v = voice(c, centre); v = sorted(v + [v[0] + 12, v[1] + 12])
        for k in range(int(4 / step)): s.note(bus, S.pluck, (bar + i) * 4 + k * step, v[order[k % len(order)] % len(v)] + up, step * 2.4, vel - 0.08 * (k % 2), bright=0.8, pick=0.08)


def band(s, room=0.10):
    """the punk band's place on the stage"""
    return (s.bus('gl', 0.5, -0.8, 0.05, lambda x: amp(x, 9)).bus('gr', 0.5, 0.8, 0.05, lambda x: amp(x, 7.5, 1.08)).bus('lead', 0.4, 0.12, 0.22, lambda x: amp(x, 8, 1.15))
            .bus('bass', 0.95, 0, 0.01).bus('dr', 0.95, 0, room).bus('cym', 0.8, 0.2, room))


def beat_punk(s, bar, bars, kind='fast', fill=True):
    if kind == 'fast': s.drums('dr', bar, bars, kick='X.....x.X.x...x.', snare='....X.......X...'); s.drums('cym', bar, bars, hat='X.x.X.x.X.x.X.x.')
    elif kind == 'race': s.drums('dr', bar, bars, kick='X...X...X...X...', snare='..X...X...X...X.'); s.drums('cym', bar, bars, ride='X.x.X.x.X.x.X.x.')
    elif kind == 'half': s.drums('dr', bar, bars, kick='X.....x...x.....', snare='........X.......'); s.drums('cym', bar, bars, open='X...x...X...x...')
    elif kind == 'big': s.drums('dr', bar, bars, kick='X..x..x.X..x....', snare='....X.......X..o'); s.drums('cym', bar, bars, open='X...X...X...X...')
    s.drums('cym', bar, 1, crash='X...............')
    if fill: s.drums('dr', bar + bars - 1, 1, snare='........x.xxX.X.', hitom='........x...x...', lotom='..............X.')


# ------------------------------------------------------------------ the songs
def tide():
    """title: a piano by the sea"""
    s = Song('Where the Tide Remembers', 74, reverb=(3.4, 4200, 1.0), human=0.011)
    s.bus('lh', 0.8, -0.15, 0.32).bus('rh', 1.0, 0.12, 0.4).bus('st', 0.62, 0, 0.5, wide=0.5).bus('box', 0.42, 0.35, 0.7).bus('ch', 0.5, 0, 0.7, wide=0.4).bus('vc', 0.6, -0.3, 0.45)
    for i, (a, b) in enumerate((('Em9', 'Cmaj9'), ('Em9', 'Cmaj9'))): rolling(s, 'lh', i * 2, [a, b], 0.34, soft=0.6)
    s.mel('rh', S.piano, 2, 'r/2 B5/1 D6/1 | r/1 B5/3', 0.3, soft=0.7)
    rolling(s, 'lh', 4, TIDE_CH, 0.4, soft=0.45); s.mel('rh', S.piano, 4, ' '.join(TIDE), 0.6, soft=0.3)
    rolling(s, 'lh', 12, SWELL_CH, 0.46, soft=0.3); s.mel('rh', S.piano, 12, ' '.join(SWELL), 0.68, soft=0.15)
    held(s, 'st', S.strings, 12, SWELL_CH, 0.36, 60, low=True)
    # the whole of it: strings take the tune an octave up, the piano answers, voices behind
    rolling(s, 'lh', 20, TIDE_CH, 0.52, soft=0.1); s.mel('rh', S.piano, 20, ' '.join(TIDE), 0.7); s.mel('rh', S.piano, 20, ' '.join(TIDE), 0.5, up=12)
    s.mel('st', S.strings, 20, ' '.join(TIDE), 0.62); held(s, 'st', S.strings, 20, TIDE_CH, 0.4, 57, low=True); held(s, 'ch', S.choir, 20, TIDE_CH, 0.42, 67, vowel='oo')
    s.mel('vc', S.strings, 20, 'E3/2 G3/2 | E3/2 G3/2 | D3/2 B3/2 | A3/4 | G3/2 F#3/2 | E3/2 G3/2 | C4/2 A3/2 | F#3/4', 0.5)
    rolling(s, 'lh', 28, SWELL_CH, 0.6, soft=0); s.mel('rh', S.piano, 28, ' '.join(SWELL), 0.8); s.mel('st', S.strings, 28, ' '.join(SWELL), 0.72); held(s, 'st', S.strings, 28, SWELL_CH, 0.46, 57, low=True); held(s, 'ch', S.choir, 28, SWELL_CH, 0.5, 67)
    # and alone again, a music box remembering it
    rolling(s, 'lh', 36, ['Em9', 'Cmaj9', 'G/B', 'Dsus'], 0.36, soft=0.6); s.mel('box', S.musicbox, 36, ' '.join(TIDE[:4]), 0.5, up=12); held(s, 'st', S.strings, 36, ['Em9', 'Cmaj9', 'G/B', 'Dsus'], 0.2, 60)
    s.mel('rh', S.piano, 40, 'E5/1 G5/1 F#5/1 D5/1 | G4/4', 0.42, soft=0.6); rolling(s, 'lh', 40, ['Am7'], 0.3, soft=0.7); s.mel('lh', S.piano, 41, 'G2/4', 0.34, soft=0.7); s.mel('lh', S.piano, 41, 'r/.1 D3/3.9', 0.3, soft=0.7); s.mel('lh', S.piano, 41, 'r/.2 B3/3.8', 0.3, soft=0.7)
    return s.render(-17)


# where a hand holds these chords on six strings, low to high
SHAPES = {'C': (48, 52, 55, 60, 64), 'D': (50, 57, 62, 66), 'Bm7': (47, 54, 57, 62, 66), 'Em7': (40, 47, 52, 55, 62, 64), 'Am7': (45, 52, 55, 60, 64), 'G/B': (47, 50, 55, 62, 67), 'Cmaj7': (48, 52, 55, 59, 64), 'Dsus': (50, 57, 62, 67), 'Em9': (40, 47, 52, 55, 62, 66)}


def acoustic(s, bus, fn, bar, chords, pat, vel=0.7, up=0, spread=0.011):
    """an acoustic guitar strummed: pat 'beat:beats' (a trailing u: back up, the top strings only; a trailing b: the bass string first, by itself). Every stroke is its own"""
    for i, c in enumerate(chords):
        v = [m + up for m in SHAPES[c]]
        for p in pat[i % len(pat)].split():
            way = p[-1] if p[-1] in 'ub' else 'd'; at, d = map(float, p.rstrip('ub').split(':')); gap = spread * (1 + 0.25 * s.r.randn()); hard = vel * (1 + 0.07 * s.r.randn())
            for k, m in enumerate([v[0]] if way == 'b' else v[::-1][:3 + s.r.randint(2)] if way == 'u' else v): s.note(bus, fn, (bar + i) * 4 + at + k * abs(gap) / s.b, m, d, min(0.98, hard * (0.78 if way == 'u' else 1.0) * (1 - 0.03 * k) + (0.08 if at == 0 else 0)))


def shore():
    """the band's version: piano, strings and a deep bass over a rolling beat"""
    s = band(Song('Someday Shoreline', 138, reverb=(2.0, 4600, 0.8)))
    s.bus('pn', 0.95, -0.1, 0.18).bus('st', 0.75, 0, 0.35, wide=0.5).bus('ch', 0.5, 0, 0.5, wide=0.4).bus('ac', 0.55, 0.4, 0.15, lambda x: fft_eq(x, chain(hp(180), peak(3500, 1.4)))).bus('box', 0.35, 0.4, 0.5)
    s.bus('vn', 0.62, -0.2, 0.2, wide=0.35)
    double = lambda T: ' '.join(re.sub(r'/([\d.]+)', lambda m: '/%g' % (float(m[1]) * 2), x) for x in T)
    two = lambda C: [c for c in C for _ in (0, 1)]
    A, B = two(TIDE_CH), two(SWELL_CH); low = '0:1.5:0 1.5:1:0 2.5:1:8 3.5:.5:5'
    rolling(s, 'pn', 0, two(TIDE_CH[:4]), 0.5, soft=0.2); s.mel('box', S.musicbox, 0, double(TIDE[:4]), 0.5, up=12)
    # the chorus: the tune at walking pace over a busy beat. It comes back, the very same, for the end
    def chorus(at):
        s.drums('dr', at, 16, kick='X..x..x...x.....', snare='....x..o.o..X...'); s.drums('cym', at, 16, hat='x.o.x.oox.o.x.o.'); s.drums('cym', at, 1, crash='x...............')
        rolling(s, 'pn', at, A, 0.52, soft=0.1); s.mel('pn', S.piano, at, double(TIDE), 0.75); bassline(s, 'bass', S.bass, at, A, low, 0.7); jangle(s, 'ac', at, A, 0.5); held(s, 'st', S.strings, at + 8, A[8:], 0.34, 62)
    chorus(8)
    # the second tune, as quietly as it began: the piano rolling, and the tune over it like a music box
    rolling(s, 'pn', 24, B, 0.5, soft=0.2); s.mel('box', S.musicbox, 24, double(SWELL), 0.5)
    # a breath: piano and voices
    rolling(s, 'pn', 40, two(['Cmaj9', 'Dsus', 'Em9', 'G/B']), 0.42, soft=0.4); s.mel('pn', S.piano, 40, 'E5/3 D5/1 B4/4 | A4/3 B4/1 D5/4 | G5/3 F#5/1 D5/4 | B4/4 D5/2 F#5/2', 0.6, soft=0.2); under(s, 'vn', 40, two(['Cmaj9', 'Dsus', 'Em9', 'G/B']), 0.4); s.drums('dr', 46, 2, lotom='o.o.o.o.o.o.x.x.x.x.x.x.X.X.XXXX')
    # the chorus again; an acoustic guitar strums under the second tune, and a second one joins above it halfway; then piano and one chord a bar
    chorus(48); s.bus('a1', 1.75, -0.4, 0.14, lambda x: fft_eq(x, chain(hp(95), peak(200, 0.75, 0.8), peak(4500, 1.9, 1.0))), wide=0.2).bus('a2', 0.85, 0.5, 0.2)
    s.drums('dr', 64, 16, kick='X..x..x...x.....', snare='....x..o.o..X...'); s.drums('cym', 64, 16, hat='x.o.x.oox.o.x.o.'); s.drums('cym', 64, 1, crash='x...............'); s.drums('cym', 72, 1, crash='x...............')
    rolling(s, 'pn', 64, B, 0.46, soft=0.2); bassline(s, 'bass', S.bass, 64, B, low, 0.7); acoustic(s, 'a1', S.steel, 64, B, ['0:1 1:.5 1.5:1u 2.5:.5u 3:.5 3.5:.5u', '0:1b 1:.5 1.5:1u 2.5:.5u 3:.5 3.5:.5u'], 0.72); acoustic(s, 'a2', S.archtop, 72, B[8:], ['0:1.5 1.5:1 2.5:1.5'], 0.66, up=12, spread=0.02); s.mel('pn', S.piano, 64, double(SWELL), 0.72)
    Z = ['Am7', 'G/B', 'Cmaj7', 'Dsus']
    s.drums('dr', 80, 4, vel=0.6, kick='X.......x.......', snare='........x.......'); s.drums('cym', 80, 4, vel=0.5, hat='x...x...x...x...'); bassline(s, 'bass', S.bass, 80, Z, '0:3.5:0', 0.45); rolling(s, 'pn', 80, Z, 0.42, soft=0.35)
    acoustic(s, 'a2', S.archtop, 80, Z, ['0:4'], 0.45, spread=0.03); acoustic(s, 'a2', S.archtop, 84, ['Em9'], ['0:8'], 0.36, spread=0.05); s.mel('pn', S.piano, 80, 'E5/2 G5/2 | D5/4 | E5/2 D5/2 | A4/4', 0.45, soft=0.4); s.mel('pn', S.piano, 84, 'B4/2 D5/2 F#5/3 E5/1 | G4/8', 0.36, soft=0.6); s.note('pn', S.piano, 84 * 4, 40, 8, 0.36, soft=0.6)
    return s.render(-15)


def loud():
    s = band(Song('Loud Little Hearts', 184, reverb=(0.9, 5000, 0.5), human=0.004)); V = ['E', 'B', 'C#m', 'A']; C = ['A', 'E', 'B', 'C#m', 'A', 'E', 'B', 'B']; eight = ' '.join(f'{i / 2}:.5:0' for i in range(8)); chug = ' '.join(f'{i / 2}:.5' + ('m' if i % 4 else '') for i in range(8)); ring = '0:1.5 1.5:1.5 3:1'
    hook = 'B5/1 G#5/.5 E5/1 F#5/.5 G#5/1 | F#5/1.5 D#5/.5 B4/2 | E5/1 F#5/.5 G#5/1 B5/.5 G#5/1 | A5/1.5 G#5/.5 E5/2'
    song = 'C#5/1 E5/1 A5/1.5 G#5/.5 | G#5/2 E5/2 | D#5/1 F#5/1 B5/1.5 A5/.5 | G#5/2 E5/1 F#5/1 | A5/1.5 G#5/.5 E5/1 C#5/1 | E5/1.5 F#5/.5 G#5/2 | F#5/1 D#5/1 F#5/1 A5/1 | B5/4'
    power(s, 0, V, ring, buses=('gl',)); s.drums('dr', 3, 1, snare='....x.x.x.xxXXXX')
    for at in (4,): power(s, at, V * 2, ring); bassline(s, 'bass', S.bass, at, V * 2, eight); beat_punk(s, at, 8, 'fast'); s.mel('lead', S.pluck, at, hook + ' ' + hook, 0.85, bright=0.8)
    for at, ch in ((12, 28), (44, 60)):
        power(s, at, V * 4, chug, 0.85); bassline(s, 'bass', S.bass, at, V * 4, eight); beat_punk(s, at, 8, 'fast'); beat_punk(s, at + 8, 8, 'race'); s.mel('lead', S.pluck, at + 8, 'E5/.5 E5/.5 G#5/1 F#5/1 E5/1 | D#5/2 B4/2 | E5/.5 E5/.5 G#5/1 B5/1 G#5/1 | A5/2 G#5/1 F#5/1 | E5/.5 E5/.5 G#5/1 F#5/1 E5/1 | F#5/2 D#5/2 | G#5/1 F#5/1 E5/1 C#5/1 | E5/4', 0.8, bright=0.75)
        n = 2; power(s, ch, C * n, ring, 0.95); bassline(s, 'bass', S.bass, ch, C * n, eight, 0.95); beat_punk(s, ch, 8, 'big'); beat_punk(s, ch + 8, 8, 'fast'); s.mel('lead', S.pluck, ch, (song + ' ') * n, 0.9, bright=0.8)
    # everyone stops: one guitar, handclaps, then the lot
    power(s, 76, ['A', 'B', 'C#m', 'C#m', 'A', 'B', 'E', 'B'], '0:4', 0.7, buses=('gl',)); s.drums('dr', 76, 8, clap='....X.......X...', kick='X...X...X...X...'); s.drums('dr', 83, 1, snare='x.x.x.x.xxxxXXXX'); s.mel('lead', S.pluck, 76, song, 0.6, bright=0.6)
    power(s, 84, C * 2, ring, 1.0); bassline(s, 'bass', S.bass, 84, C * 2, eight, 1.0); beat_punk(s, 84, 8, 'race'); beat_punk(s, 92, 8, 'big'); s.mel('lead', S.pluck, 84, song + ' ' + song, 0.95, bright=0.85); s.mel('gr', S.pluck, 84, song + ' ' + song, 0.5, up=-12, bright=0.7)
    power(s, 100, ['E'], '0:6', 1.0); bassline(s, 'bass', S.bass, 100, ['E'], '0:6:0'); s.drums('dr', 100, 1, kick='X...............', snare='X...............'); s.drums('cym', 100, 1, crash='X...............')
    return s.render(-13)


def nomap():
    s = band(Song('No Map, No Money', 200, reverb=(0.8, 5000, 0.45), seed=4, human=0.004)); R = ['A5', 'A5', 'F#5', 'D5', 'A5', 'A5', 'E5', 'E5']; C = ['D', 'A', 'E', 'F#m', 'D', 'A', 'E', 'E']; e8 = ' '.join(f'{i / 2}:.5:0' for i in range(8)); riff = '0:.5 .5:.5m 1:.5m 1.5:1 2.5:.5m 3:.5 3.5:.5'
    tune = 'F#5/1.5 E5/.5 D5/1 F#5/1 | E5/2 C#5/2 | B4/1 E5/1 G#5/1 B5/1 | A5/3 G#5/1 | F#5/1.5 G#5/.5 A5/1 F#5/1 | E5/1.5 F#5/.5 A5/2 | B5/1 A5/1 G#5/1 E5/1 | E5/4'; walk = '0:1:0 1:1:5 2:1:8 3:1:5'
    bassline(s, 'bass', S.bass, 0, R, walk, 0.95); s.drums('cym', 0, 4, hat='x.......x.......'); s.drums('dr', 4, 4, kick='X...X...X...X...'); s.drums('dr', 7, 1, snare='xxxxxxxxxxxxXXXX')
    for a in (8, 40): power(s, a, R * 2, riff); bassline(s, 'bass', S.bass, a, R * 2, walk, 0.9); beat_punk(s, a, 16, 'race'); s.mel('lead', S.pluck, a + 8, 'A5/.5 A5/.5 C#6/1 B5/1 A5/1 | E5/4 | F#5/.5 F#5/.5 A5/1 G#5/1 F#5/1 | D5/4 | A5/.5 A5/.5 C#6/1 B5/1 A5/1 | E5/2 A5/2 | G#5/1 B5/1 E6/1 D6/1 | B5/4', 0.8, bright=0.8)
    for a in (24, 56, 88): power(s, a, C * 2, '0:2 2:1 3:1', 0.95); bassline(s, 'bass', S.bass, a, C * 2, e8, 0.95); beat_punk(s, a, 16, 'fast' if a < 80 else 'race'); s.mel('lead', S.pluck, a, tune + ' ' + tune, 0.92, bright=0.85)
    power(s, 72, ['F#m', 'D', 'A', 'E'] * 4, '0:4', 0.85); beat_punk(s, 72, 16, 'half'); bassline(s, 'bass', S.bass, 72, ['F#m', 'D', 'A', 'E'] * 4, '0:2:0 2:1.5:0 3.5:.5:5'); s.mel('lead', S.pluck, 80, 'C#6/3 A5/1 | F#5/2 A5/2 | E6/3 C#6/1 | B5/2 G#5/2 | A5/3 C#6/1 | D6/2 C#6/1 A5/1 | E6/2 C#6/2 | B5/1 G#5/1 E5/1 B5/1', 0.8, bright=0.7)
    power(s, 104, ['A'], '0:.5 1:.5 2:4', 1.0); bassline(s, 'bass', S.bass, 104, ['A'], '0:.5:0 1:.5:0 2:4:0'); s.drums('dr', 104, 1, kick='X...X...X.......', snare='X...X...X.......'); s.drums('cym', 104, 1, crash='X.......X.......')
    return s.render(-13)


def lanterns():
    """indie: clean guitars chiming over a steady kick"""
    s = Song('Paper Lanterns', 124, reverb=(1.8, 5000, 0.8), seed=6); s.bus('g1', 0.9, -0.55, 0.25, edge).bus('g2', 0.8, 0.55, 0.3, lambda x: edge(echo(x, 0.363, 0.38), 1.6)).bus('ld', 0.8, 0.1, 0.35, lambda x: edge(echo(x, 0.363, 0.3), 2.8)).bus('bass', 0.95, 0, 0.02).bus('dr', 0.85, 0, 0.12).bus('cym', 0.8, 0.25, 0.12).bus('gl', 0.35, 0.3, 0.45).bus('pd', 0.7, 0, 0.4, wide=0.5).bus('oo', 0.55, -0.1, 0.5, wide=0.4)
    V = ['Dmaj7', 'Dmaj7', 'G', 'G', 'Bm7', 'Bm7', 'A', 'Asus']; C = ['G', 'A', 'Bm', 'F#m7', 'G', 'A', 'D', 'D/F#']; hop = '0:.5:0 .5:.5:0 1:.5:8 1.5:.5:0 2:.5:0 2.5:.5:0 3:.5:8 3.5:.5:5'
    v1 = 'F#5/1.5 E5/.5 D5/2 | r/1 A4/1 D5/1 E5/1 | F#5/1.5 G5/.5 D5/2 | r/4 | F#5/1.5 E5/.5 D5/1 B4/1 | r/1 D5/1 F#5/1 A5/1 | G5/1 F#5/1 E5/2 | r/2 D5/1 E5/1'; hook = 'B5/1 A5/.5 G5/.5 D5/2 | C#5/1 E5/1 A5/2 | F#5/1 B5/1 D6/1.5 C#6/.5 | A5/4 | B5/1 A5/.5 G5/.5 B5/2 | C#6/1.5 A5/.5 E5/2 | F#5/1.5 E5/.5 D5/2 | r/2 A5/1 A5/1'
    four = dict(kick='X...X...X...X...', snare='....x.......x...')
    jangle(s, 'g1', 0, V, 0.6); jangle(s, 'g1', 8, V * 2, 0.62); bassline(s, 'bass', S.bass, 8, V * 2, '0:1.5:0 1.5:1:0 3:1:5', 0.7); s.drums('dr', 8, 8, kick='X.......X.......', rim='....x.......x...'); s.drums('cym', 4, 20, shaker='x.o.x.o.x.o.x.o.'); s.drums('dr', 16, 8, **four); s.mel('ld', S.pluck, 8, v1 + ' ' + v1, 0.75, bright=0.7)
    for a in (24, 56): jangle(s, 'g1', a, C * 2, 0.7, order=(0, 3, 2, 4, 1, 3, 2, 4)); bassline(s, 'bass', S.bass, a, C * 2, hop, 0.85); s.drums('dr', a, 16, **four); s.drums('cym', a, 16, open='..x...x...x...x.', tamb='....x.......x...'); s.drums('cym', a, 1, crash='X...............'); s.mel('ld', S.pluck, a, hook + ' ' + hook, 0.85, bright=0.8); s.mel('gl', S.musicbox, a + 8, hook, 0.6, up=12); held(s, 'pd', S.pad, a, C * 2, 0.5, 62); held(s, 'oo', S.choir, a + 8, C, 0.5, 67, vowel='oo'); strum(s, 'g2', a, C * 2, 0.55)
    jangle(s, 'g1', 40, V, 0.62); jangle(s, 'g2', 40, V, 0.5, order=(4, 2, 3, 1), step=1.0); bassline(s, 'bass', S.bass, 40, V, hop, 0.75); s.drums('dr', 40, 8, **four); s.drums('cym', 40, 8, hat='x.o.x.o.x.o.x.o.'); s.mel('ld', S.pluck, 40, v1, 0.75, bright=0.7)
    held(s, 'pd', S.pad, 48, ['G', 'Bm7', 'Em9', 'A'], 0.6, 62, bars=2); held(s, 'oo', S.choir, 48, ['G', 'Bm7', 'Em9', 'A'], 0.5, 66, bars=2, vowel='oo'); jangle(s, 'g2', 48, ['G', 'G', 'Bm7', 'Bm7', 'Em9', 'Em9', 'A', 'A'], 0.5); s.drums('dr', 52, 4, kick='X...X...X...X...'); s.drums('dr', 55, 1, snare='o.o.x.x.x.x.XXXX')
    jangle(s, 'g1', 72, V[:4], 0.5); s.mel('ld', S.pluck, 72, 'F#5/1.5 E5/.5 D5/2 | r/4 | D5/1 E5/1 F#5/2 | r/4 | D5/4', 0.55, bright=0.6); held(s, 'pd', S.pad, 72, ['Dmaj7', 'G'], 0.4, 62, bars=2); s.note('g1', S.pluck, 76 * 4, 50, 4, 0.5)
    return s.render(-15)


def echo(x, sec, fb):
    d = int(sec * SR); y = x.copy()
    for k in range(1, 5): y[d * k:] += x[:len(x) - d * k] * fb ** k
    return y


def strum(s, bus, bar, chords, vel=0.6, up=0, pat='0:1:d 1:.5:d 1.5:.5:u 2.5:.5:u 3:.5:d 3.5:.5:u', centre=60):
    for i, c in enumerate(chords):
        v = voice(c, centre); v = [near((chord(c)[1]) % 12, 48)] + v + [v[0] + 12]
        for p in pat.split():
            at, d, way = p.split(':')
            for k, m in enumerate(v if way == 'd' else v[::-1][:4]): s.note(bus, S.pluck, (bar + i) * 4 + float(at) + k * 0.018, m + up, float(d), vel - (0.1 if way == 'u' else 0), bright=0.7, pick=0.2)


def bicycle():
    """indie, unhurried: strummed guitar, a whistle, and a saxophone that wanders in"""
    s = Song('Bicycle Weather', 98, reverb=(1.5, 4600, 0.7), swing=0.35, seed=8, human=0.009); s.bus('ac', 0.8, -0.35, 0.15, lambda x: fft_eq(x, chain(hp(120), peak(200, 1.3), peak(3800, 1.35)))).bus('el', 0.6, 0.5, 0.3, edge).bus('wh', 0.75, 0.1, 0.4).bus('sx', 0.95, 0.08, 0.3).bus('bass', 1.0, 0, 0.03).bus('dr', 0.75, 0, 0.14).bus('ep', 0.6, 0.3, 0.2).bus('cym', 0.8, 0.2, 0.1)
    A = ['F', 'Am7', 'Bb', 'C', 'F', 'Dm7', 'Gm7', 'C']; B = ['Bb', 'C', 'Am7', 'Dm7', 'Gm7', 'C', 'F', 'F7']; walk = '0:1.5:0 2:1:5 3:1:8'
    t1 = 'A5/1.5 G5/.5 F5/1 C5/1 | E5/3 r/1 | D5/1 F5/1 A5/1.5 G5/.5 | G5/3 r/1 | A5/1.5 C6/.5 A5/1 F5/1 | A5/1.5 G5/.5 D5/2 | Bb5/1 A5/1 G5/1 D5/1 | E5/2 G5/2'; sx = 'D5/1.5 C5/.5 Bb4/1 F4/1 | E4/1 G4/1 C5/2 | C5/.5 D5/.5 E5/1.5 C5/.5 A4/1 | A4/2.5 r/.5 D4/.5 F4/.5 | Bb4/1 A4/.5 G4/.5 D5/2 | E5/1.5 D5/.5 C5/1 G4/1 | A4/1.5 G4/.5 F4/2 | r/1 A4/.5 C5/.5 Eb5/1 C5/1'
    gr = dict(kick='X.....x.x.......', brush='....x..o.o..x...'); strum(s, 'ac', 0, A[:4], 0.55)
    for a, two in ((4, 1), (28, 1)): strum(s, 'ac', a, A * 2, 0.6); bassline(s, 'bass', S.upright, a, A * 2, walk, 0.8); s.drums('dr', a, 16, **gr); s.drums('cym', a, 16, shaker='o.x.o.x.o.x.o.x.'); s.mel('wh', S.whistle, a, t1, 0.6, legato=0.92); s.mel('wh', S.whistle, a + 8, t1, 0.62, legato=0.92); held(s, 'ep', S.epiano, a + 8, A, 0.35, 62)
    for a in (20, 44, 52): strum(s, 'ac', a, B, 0.65); bassline(s, 'bass', S.upright, a, B, walk, 0.85); s.drums('dr', a, 8, kick='X.....x.x.......', snare='....x..o.o..x...'); s.drums('cym', a, 8, hat='x.o.x.o.x.o.x.o.', tamb='....x.......x...'); s.mel('sx', S.sax, a, sx if a != 52 else 'F5/1.5 D5/.5 Bb4/1 D5/1 | E5/1 G5/1 E5/2 | C5/1 E5/1 G5/1.5 E5/.5 | D5/3 C5/1 | D5/.5 F5/.5 A5/1.5 G5/.5 D5/1 | E5/1.5 D5/.5 C5/2 | F5/1.5 E5/.5 C5/1 A4/1 | F4/3 r/1', 0.75, legato=0.97, slur=True); held(s, 'ep', S.epiano, a, B, 0.4, 62); jangle(s, 'el', a, B, 0.4, step=1.0)
    strum(s, 'ac', 60, ['Bb', 'C', 'F'], 0.5); s.mel('wh', S.whistle, 60, 'D5/1 F5/1 A5/1.5 G5/.5 | G5/2 E5/2 | F5/4', 0.5); bassline(s, 'bass', S.upright, 60, ['Bb', 'C', 'F'], '0:3:0', 0.7)
    return s.render(-16)


def above():
    """Eden: the Tidemark as a music box over pads and voices, very slow"""
    s = Song('Above the Blue', 60, reverb=(4.5, 3600, 1.2), seed=11, human=0.02); s.bus('pd', 0.9, 0, 0.5, wide=0.6).bus('ch', 0.45, 0, 0.8, wide=0.5).bus('box', 0.5, 0.3, 0.8, lambda x: echo(x, 0.75, 0.4)).bus('pn', 0.85, -0.1, 0.5).bus('st', 0.5, 0, 0.7, wide=0.5)
    A = ['Cmaj9', 'G/B', 'Am9', 'Em7', 'Fmaj9', 'C/E', 'Dm9', 'Gsus']; f = 'G5/1 B5/1 D6/1.5 C6/.5 | B5/4 | r/4 | G5/1 A5/1 B5/2 | A5/1 C6/1 E6/1.5 D6/.5 | C6/2 G5/2 | r/4 | D6/2 C6/2'
    held(s, 'pd', S.pad, 0, A, 0.55, 58, low=True); held(s, 'pd', S.pad, 8, A, 0.6, 58, low=True); held(s, 'pd', S.pad, 16, A, 0.6, 58, low=True)
    s.mel('box', S.musicbox, 2, 'G5/2 D6/2 | r/4 | E6/1 D6/1 C6/2 | r/4 | G5/4 | D6/4', 0.4); s.mel('pn', S.piano, 8, f, 0.45, up=-12, soft=0.6); held(s, 'ch', S.choir, 8, A, 0.35, 65, vowel='oo')
    s.mel('box', S.musicbox, 16, f, 0.5); s.mel('st', S.strings, 16, 'E4/4 D4/4 C4/4 B3/4 A3/4 G3/4 F3/4 G3/4', 0.4, up=12); held(s, 'ch', S.choir, 16, A, 0.45, 67); s.mel('pn', S.piano, 16, 'C3/4 B2/4 A2/4 E2/4 F2/4 E2/4 D2/4 G2/4', 0.4, soft=0.6); held(s, 'pd', S.pad, 24, ['Cmaj9'], 0.4, 58, bars=2); s.mel('pn', S.piano, 24, 'G4/1 D5/1 E5/6', 0.35, soft=0.7)
    return s.render(-19)


def errands():
    """a street by day: light, on foot"""
    s = Song('Morning Errands', 104, reverb=(1.6, 4600, 0.7), swing=0.3, seed=13, human=0.009); s.bus('pn', 1.0, -0.15, 0.18).bus('g', 0.65, 0.45, 0.25, edge).bus('bass', 1.0, 0, 0.03).bus('dr', 0.7, 0, 0.14).bus('cym', 0.8, 0.2, 0.1).bus('box', 0.32, 0.35, 0.4).bus('st', 0.55, 0, 0.35, wide=0.5)
    A = ['Gmaj7', 'Em9', 'Cmaj9', 'D']; B = ['Cmaj7', 'Bm7', 'Am7', 'D', 'Cmaj7', 'Bm7', 'Am7', 'Dsus']
    a1 = 'r/.5 B4/.5 D5/.5 F#5/1 E5/.5 D5/1 | B4/2 r/.5 G4/.5 B4/1 | r/.5 E5/.5 D5/.5 B4/1 G4/.5 B4/1 | A4/3 r/1 | r/.5 B4/.5 D5/.5 F#5/1 G5/.5 B5/1 | A5/1 G5/.5 D5/1.5 E5/1 | r/.5 G5/.5 E5/.5 D5/1 B4/.5 D5/1 | A4/3 r/1'
    b1 = 'E5/1 G5/1 B5/1.5 A5/.5 | F#5/1.5 D5/.5 B4/2 | C5/1 E5/1 G5/1.5 F#5/.5 | A5/3 F#5/1 | G5/1 B5/1 D6/1.5 B5/.5 | A5/1.5 F#5/.5 D5/2 | C5/1 E5/1 G5/1 E5/1 | D5/4'; comp = '0:1 1.5:.5 2.5:.5'
    def keys(bar, chs, v=0.42):
        for i, c in enumerate(chs):
            for p in comp.split():
                at, d = map(float, p.split(':'))
                for m in voice(c, 58): s.note('pn', S.piano, (bar + i) * 4 + at, m, d * 0.8, v, soft=0.2)
    keys(0, A, 0.4); br = dict(kick='X.....o.x.......', brush='....x..o.o..x..o')
    for a in (4, 28): keys(a, A * 2); keys(a + 8, A * 2); bassline(s, 'bass', S.upright, a, A * 4, '0:1.4:0 1.5:.5:0 2:1:5 3:1:8', 0.8); s.drums('dr', a, 16, **br); s.drums('cym', a + 4, 12, shaker='x.o.x.o.x.o.x.o.'); s.mel('pn', S.piano, a, a1, 0.68); s.mel('pn', S.piano, a + 8, a1, 0.7); s.mel('g', S.pluck, a + 8, a1, 0.45, bright=0.6); s.mel('box', S.musicbox, a + 8, a1, 0.35, up=12)
    for a in (20, 44): keys(a, B, 0.46); bassline(s, 'bass', S.upright, a, B, '0:1:0 1:1:5 2:1:8 3:1:5', 0.85); s.drums('dr', a, 8, kick='X.....x.x.......', snare='....o..o.o..x...'); s.drums('cym', a, 8, hat='x.o.x.o.x.o.x.o.'); s.mel('g', S.pluck, a, b1, 0.7, bright=0.65); s.mel('st', S.strings, a, b1, 0.42); held(s, 'st', S.strings, a, B, 0.28, 60)
    keys(52, ['Gmaj7', 'Em9', 'Cmaj9'], 0.38); s.mel('pn', S.piano, 52, 'r/.5 B4/.5 D5/.5 F#5/1 E5/.5 D5/1 | B4/4 | D5/2 E5/2 | D5/4', 0.5, soft=0.3); s.mel('pn', S.piano, 55, 'G2/4', 0.4)
    return s.render(-17)


def lasttrain():
    """a street by night: electric piano, a saxophone"""
    s = Song('Last Train Home', 76, reverb=(2.8, 3600, 0.9), swing=0.4, seed=15, human=0.012); s.bus('ep', 0.95, -0.25, 0.25, wide=0.3).bus('sx', 0.95, 0.1, 0.45, lambda x: echo(x, 0.395, 0.22)).bus('bass', 1.05, 0, 0.03).bus('dr', 0.7, 0, 0.18).bus('cym', 0.75, 0.25, 0.15).bus('pn', 0.75, 0.25, 0.35).bus('pd', 0.6, 0, 0.4, wide=0.5)
    A = ['Am9', 'D9', 'Gmaj9', 'Em9', 'Fmaj9', 'Em7', 'Dm9', 'E7']; m1 = 'r/1 E4/.5 G4/.5 B4/1.5 A4/.5 | F#4/2.5 r/1.5 | r/1 D4/.5 F#4/.5 A4/1 B4/1 | G4/3 r/1 | r/1 C5/.5 E5/.5 G5/1.5 E5/.5 | D5/1.5 B4/.5 G4/2 | F4/.5 A4/.5 C5/1 E5/1.5 D5/.5 | B4/2 G#4/2'; m2 = 'E5/1.5 D5/.5 C5/1 B4/1 | A4/1 C5/.5 E5/.5 F#5/2 | D5/1.5 B4/.5 G4/1 A4/1 | B4/3.5 r/.5 | C5/.5 E5/.5 A5/2 G5/1 | E5/1.5 D5/.5 B4/2 | D5/.5 F5/.5 E5/1 C5/1 A4/1 | A4/4'
    for a in (0, 4, 12, 20, 28, 36): held(s, 'ep', S.epiano, a, A[:4] if a == 0 else A, 0.4, 60)
    for a in (4, 12, 20, 28, 36): bassline(s, 'bass', S.upright, a, A, '0:1.8:0 2:.9:5 3:.5:8 3.5:.5:5', 0.75); s.drums('dr', a, 8, kick='X.....o.x.......', brush='o...x...o.o.x..o'); s.drums('cym', a, 8, ride='x...x.o.x...x.o.')
    s.mel('sx', S.sax, 4, m1, 0.62, slur=True, legato=0.98); s.mel('sx', S.sax, 12, m2, 0.72, slur=True, legato=0.98); s.mel('pn', S.piano, 20, m1, 0.5, up=12, soft=0.3); held(s, 'pd', S.pad, 20, A, 0.4, 62); s.mel('sx', S.sax, 28, m2, 0.75, slur=True, legato=0.98); held(s, 'pd', S.pad, 28, A, 0.45, 62); s.mel('sx', S.sax, 36, m1, 0.6, slur=True, legato=0.98); held(s, 'ep', S.epiano, 44, ['Am9'], 0.35, 60); s.note('bass', S.upright, 176, 33, 4, 0.6); s.mel('sx', S.sax, 44, 'E4/1 G4/1 B4/2', 0.45)
    return s.render(-17)


def fight():
    """a fight: the Tidemark in the minor, strings sawing, the band flat out. It goes round: bar 48 is bar 0"""
    s = band(Song('Break Formation', 168, reverb=(1.6, 4600, 0.7), seed=17, human=0.004)); s.bus('os', 0.9, -0.25, 0.22, wide=0.4).bus('st', 0.85, 0.1, 0.35, wide=0.4).bus('ch', 0.6, 0, 0.45, wide=0.4).bus('pn', 0.8, 0.3, 0.2)
    A = ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'Am', 'B']; B = ['C', 'D', 'Em', 'G/B', 'Am', 'Em', 'C', 'B']; e8 = ' '.join(f'{i / 2}:.5:0' for i in range(8)); chug = '0:.5 .5:.5m 1:.5m 1.5:.5 2:.5m 2.5:.5m 3:.5 3.5:.5m'
    war = 'E5/1 G5/1 B5/1.5 A5/.5 | G5/2 E5/1 B4/1 | C5/1 E5/1 G5/1.5 E5/.5 | F#5/3 D5/1 | E5/1 G5/1 B5/1.5 C6/.5 | E6/1.5 D6/.5 B5/1 G5/1 | A5/1 C6/1 B5/1 A5/1 | B5/2 D#5/2'; high = 'G5/1.5 F#5/.5 G5/1 E5/1 | A5/2 F#5/1 D5/1 | B5/1.5 A5/.5 B5/1 E6/1 | D6/3 B5/1 | C6/1 B5/1 A5/1 E5/1 | G5/1.5 F#5/.5 E5/2 | G5/1 A5/1 B5/1 C6/1 | B5/4'
    def ost(bar, chs, v=0.7):
        for i, c in enumerate(chs):
            v4 = voice(c, 64); r = near(chord(c)[0], 52)
            for k, m in enumerate((r, v4[0], v4[1], v4[0], r, v4[2 % len(v4)], v4[1], v4[0])): s.note('os', S.strings, (bar + i) * 4 + k / 2, m, 0.22, v + (0.12 if k in (0, 3, 6) else 0), short=True)
            s.note('pn', S.piano, (bar + i) * 4, near(chord(c)[0], 33), 3, 0.7); s.note('pn', S.piano, (bar + i) * 4, near(chord(c)[0], 45), 3, 0.6)
    for a in range(0, 48, 8): ost(a, B if a in (24, 40) else A)
    power(s, 0, A, '0:1 1.5:1 3:1', 0.9); beat_punk(s, 0, 8, 'big'); bassline(s, 'bass', S.bass, 0, A, e8)
    power(s, 8, A, chug); beat_punk(s, 8, 8, 'fast'); bassline(s, 'bass', S.bass, 8, A, e8); s.mel('st', S.strings, 8, war, 0.75)
    power(s, 16, A, chug, 0.95); beat_punk(s, 16, 8, 'race'); bassline(s, 'bass', S.bass, 16, A, e8); s.mel('st', S.strings, 16, war, 0.8); s.mel('lead', S.pluck, 16, war, 0.85, bright=0.8)
    power(s, 24, B, '0:2 2:1.5 3.5:.5', 0.95); beat_punk(s, 24, 8, 'big'); bassline(s, 'bass', S.bass, 24, B, e8); s.mel('st', S.strings, 24, high, 0.85); held(s, 'ch', S.choir, 24, B, 0.65, 67); s.mel('lead', S.pluck, 24, high, 0.8, bright=0.8)
    s.drums('dr', 32, 8, kick='X.....X.........', lotom='X..x..x.X..x..x.', hitom='..............x.'); bassline(s, 'bass', S.bass, 32, A, '0:3.5:0'); held(s, 'ch', S.choir, 32, A, 0.55, 64); s.mel('pn', S.piano, 32, war, 0.75); s.drums('dr', 39, 1, snare='x.x.x.x.xxxxXXXX')
    power(s, 40, B, '0:1 1:1 2:1 3:1', 1.0); beat_punk(s, 40, 8, 'race'); bassline(s, 'bass', S.bass, 40, B, e8); s.mel('st', S.strings, 40, high, 0.9); s.mel('lead', S.pluck, 40, high, 0.9, bright=0.85); held(s, 'ch', S.choir, 40, B, 0.7, 67)
    return s.render(-14, loop=48), s.loop


def won():
    s = Song('Won', 112, reverb=(2.6, 4600, 0.9), human=0.004); s.bus('pn', 1, -0.1, 0.3).bus('st', 0.8, 0, 0.4, wide=0.4).bus('dr', 0.8, 0, 0.3).bus('box', 0.4, 0.3, 0.5)
    s.mel('pn', S.piano, 0, 'D5/.5 E5/.5 G5/.5 B5/.5 A5/1 D6/3', 0.8); s.mel('st', S.strings, 0, 'D5/.5 E5/.5 G5/.5 B5/.5 A5/1 D6/3', 0.7); held(s, 'st', S.strings, 0, ['C'], 0.5, 60)
    for m in (43, 50, 59, 62, 69): s.note('st', S.strings, 3, m, 3, 0.55); s.note('pn', S.piano, 3, m, 3, 0.6)
    s.drums('dr', 0, 1, crash='............X...', kick='............X...'); s.mel('box', S.musicbox, 1, 'B5/.25 D6/.25 G6/2', 0.5); return s.render(-16)


SONGS = {'tide': tide, 'shore': shore, 'loud': loud, 'nomap': nomap, 'lanterns': lanterns, 'bicycle': bicycle, 'above': above, 'errands': errands, 'lasttrain': lasttrain, 'fight': fight, 'won': won}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'music')


def save(path, x, args):
    p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', *args, path], input=x.T.astype('<f4').tobytes()); assert p.returncode == 0


def make(name):
    x = SONGS[name](); loop = None
    if isinstance(x, tuple): x, loop = x
    os.makedirs(OUT, exist_ok=True); save(os.path.join(OUT, name + '.mp3'), x, ['-codec:a', 'libmp3lame', '-b:a', '144k', '-map_metadata', '-1'])
    return name, round(x.shape[1] / SR, 2), loop and round(loop, 4), round(float(loudness(x)), 1), round(float(np.abs(x).max()), 2)


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(11) as ex:
        for r in ex.map(make, sys.argv[1:] or SONGS): print('%-10s %6.1f s  loop %s  %5.1f LUFS  peak %.2f' % r, flush=True)
