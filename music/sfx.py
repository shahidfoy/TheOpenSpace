"""THE SOUND EFFECTS, cut from real recordings (all CC0, from freesound.org; the list is in public/audio/CREDITS.txt).
Set RECORDINGS to the folder with the downloads, each named by its number (669622.mp3). Needs numpy and ffmpeg.

    python sfx.py            writes public/audio/sfx/engine.mp3 and sfx.mp3, and src/audio/bank.json: where each is in them

ENGINES. A recording of an engine being revved is straightened out: the pitch of its firing is followed all the way up (ridge),
then a stretch around each rev count is replayed so that the engine turns at exactly one speed (steady), and made into a loop a
whole number of engine cycles long. Every loop is turned so that its cylinders fire at the same moment as its neighbour's. The
game plays them all in step and fades from one to the next, so what you hear is that engine at any speed, not a loop bent out of tune.

THE FILES are one long strip each, with a click at the start: an mp3 decoder adds a little silence of its own in front, and
the game finds the click to know how much. A loop has some of itself repeated on both sides, so its ends are never touched by the mp3.
"""
import json, os, subprocess, sys
import numpy as np

SR = 44100
SRC = os.environ.get('RECORDINGS', 'recordings')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio', 'sfx')
PAD, GAP = 0.06, 0.03                                    # s: repeated on each side of a loop; silence between two sounds
_kept = {}


def load(i):
    if i not in _kept:
        p = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', os.path.join(SRC, f'{i}.mp3'), '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True)
        _kept[i] = np.frombuffer(p.stdout, '<f4').astype(float)
    return _kept[i]


def swell(x, n):
    """how loud x is around each moment (over n samples)"""
    h = n // 2; c = np.concatenate([[0], np.cumsum(np.pad(x ** 2, h, mode='reflect'))]); return np.sqrt(np.maximum(c[2 * h:] - c[:-2 * h], 0) / (2 * h))[:len(x)]


def rms(x): return float(np.sqrt((x ** 2).mean()) + 1e-12)
def cut(i, a, n): x = load(i); return x[int(a * SR):int((a + n) * SR)].copy()


def eq(x, curve, loop=False):
    """filter by a curve of gains. loop: x goes round, so the filter does too"""
    m = len(x) if loop else len(x) + 8192
    return np.fft.irfft(np.fft.rfft(x, m) * curve(np.fft.rfftfreq(m, 1 / SR)), m)[:len(x)]


def hp(f0, o=2): return lambda f: 1 / np.sqrt(1 + (f0 / np.maximum(f, 1e-3)) ** (2 * o))
def lp(f0, o=2): return lambda f: 1 / np.sqrt(1 + (f / f0) ** (2 * o))
def bell(f0, db, w=0.6): return lambda f: 10 ** (db / 20 * np.exp(-(np.log2(np.maximum(f, 1) / f0) / w) ** 2))
def mul(*c): return lambda f: np.prod([k(f) for k in c], axis=0)


# ------------------------------------------------------------------ engines
def ridge(x, poly, n=4096, hop=441, wid=0.13, slew=0.012):
    """the pitch of an engine: the strongest smooth line near a hand-drawn one [(s, Hz), ...]; its Hz every 10 ms"""
    T = np.arange(poly[0][0], poly[-1][0], hop / SR)
    c = np.exp(np.interp(T, [p[0] for p in poly], np.log([p[1] for p in poly])))
    K = 121; u = np.linspace(-wid, wid, K); w = np.hanning(n); Z = n * 4; S = np.zeros((len(T), K)); xp = np.pad(x, (n, n))
    for j, t in enumerate(T):
        i = int(t * SR) + n // 2; P = np.abs(np.fft.rfft(xp[i:i + n] * w, Z))
        v = np.interp(c[j] * np.exp(u) * Z / SR, np.arange(len(P)), P); S[j] = np.log(v / v.max() + 1e-3)
    lc = np.log(c); B = np.zeros((len(T), K), int); A = S[0].copy()
    for j in range(1, len(T)):
        d = (u[None, :] + lc[j] - lc[j - 1]) - u[:, None]
        M = A[:, None] - (d / slew) ** 2 * 0.5; B[j] = M.argmax(0); A = M.max(0) + S[j]
    k = [int(A.argmax())]
    for j in range(len(T) - 1, 0, -1): k.append(B[j][k[-1]])
    f = c * np.exp(u[k[::-1]]); h = np.hanning(13); h /= h.sum()
    return T, np.convolve(np.pad(f, 6, mode='edge'), h, 'valid')


def steady(x, tr, order, rpm, sec, quiet=0.45, across=4, hold=None):
    """a loop of this engine at exactly rpm. tr: its track (ridge), order: how many times per turn that line beats.
    hold: the beat whose phase is held still (0: none; the engine's strongest at that speed). quiet: what is left of the sound between the engine's own harmonics (the room, the fans)"""
    T, f = tr; cyc = np.concatenate([[0], np.cumsum(f[:-1] * np.diff(T))]) / order / 2       # engine cycles (two turns) so far
    sec = round(sec * 100) / 100; M = int(round(sec * rpm / 120)); rpm = M * 120 / sec      # (whole cycles in whole hundredths of a second)
    c0 = np.interp(np.log(rpm), np.log(np.maximum.accumulate(f) if f[-1] > f[0] else np.maximum.accumulate(f[::-1])) + np.log(60 / order) + np.arange(len(f)) * 1e-9, cyc if f[-1] > f[0] else cyc[::-1])
    a = min(max(c0 - (M + across) / 2, cyc[0]), cyc[-1] - M - across)
    if a < cyc[0]: raise ValueError(f'{rpm:.0f} rpm: only {cyc[-1] - cyc[0]:.0f} cycles, {M + across} wanted')
    n = int(round(sec * SR)); nx = int(round(across / M * n)); g = a + np.arange(n + nx) * M / n
    t = np.interp(g, cyc, T) * SR
    i0, i1 = int(t[0]) - 64, int(t[-1]) + 64; s = x[i0:i1]; Z = len(s); up = np.fft.irfft(np.pad(np.fft.rfft(s), (0, Z * 4 // 2 + 1 - (Z // 2 + 1))), Z * 4) * 4
    grid = np.arange(len(up)); y = np.interp((t - i0) * 4, grid, up)
    hold = order if hold is None else hold
    for _ in range(3 if hold else 0):                                                                      # what is left of the wander: hold the beat's phase still
        z = y * np.exp(-2j * np.pi * hold * 2 * M / n * np.arange(n + nx)); w = np.hanning(int(2.2 * n / M) | 1); w /= w.sum(); h = len(w) // 2
        z = np.fft.ifft(np.fft.fft(np.pad(z, h, mode='reflect'), len(z) + 4 * h) * np.fft.fft(w, len(z) + 4 * h))[2 * h:2 * h + n + nx]
        ph = np.unwrap(np.angle(z)); ph -= ph.mean(); t = t - np.clip(ph / (2 * np.pi * hold * 2), -0.2, 0.2) * np.gradient(t) * n / M
        y = np.interp((t - i0) * 4, grid, up)
    e = swell(y, 4000); y = y / np.maximum(e, e.max() * 0.1)  # (an even loudness)
    k = np.linspace(0, 1, nx); y[:nx] = y[:nx] * np.sqrt(k) + y[n:] * np.sqrt(1 - k); y = y[:n]
    F = np.fft.rfft(y); q = np.arange(len(F)); d = np.abs((q + M / 2) % M - M / 2)           # (its harmonics are every M-th line)
    y = np.fft.irfft(F * (quiet + (1 - quiet) * np.exp(-(d / max(1.5, M * 0.09)) ** 2)), n)
    return {'x': y, 'rpm': rpm, 'cycles': M}


def in_step(loops, order=(2, 4, 6)):
    """turn each loop so that it fires together with the one before"""
    def lines(l): F = np.fft.rfft(l['x']); return np.array([F[int(o * 2 * l['cycles'])] for o in np.arange(0.5, 12.5, 0.5) / 1.0 / 1.0 if o * 2 * l['cycles'] < len(F)]), np.arange(0.5, 12.5, 0.5)
    for a, b in zip(loops, loops[1:]):
        A, o = lines(a); B, _ = lines(b); s = np.linspace(0, 1, 721)[:-1]                       # share of a cycle
        c = [(A / np.abs(A).max() * np.conj(B / np.abs(B).max()) * np.exp(-2j * np.pi * o * 2 * v)).real.sum() for v in s]
        b['x'] = np.roll(b['x'], -int(round(s[int(np.argmax(np.real(c)))] * len(b['x']) / b['cycles'])))
    return loops


# how strong each beat per turn is by the tailpipe of a four: the firing (2) leads, its multiples follow, the uneven ones growl
#   underneath. dB; half orders between are read off the line
PIPE = [(0.5, -24), (1, -17), (1.5, -12), (2, 0), (2.5, -11), (3, -9), (3.5, -14), (4, -11), (5, -14), (6, -10), (7, -15), (8, -11), (10, -13), (12, -16), (16, -21), (24, -30)]


# a V8 whose banks do not take turns (two turns, eight bangs, unevenly shared out): the firing (4) and the lope under it
VEE = [(0.5, -7), (1, -7), (1.5, -1), (2, -5), (2.5, -1), (3, -8), (3.5, -5), (4, 0), (4.5, -10), (5, -12), (5.5, -9), (6, -11), (6.5, -11), (8, -6), (12, -12), (16, -18), (24, -28)]


def voice(l, bright=0.0, share=0.7, pipe=PIPE, floor=4.5, top=0, air=0.05):
    """one microphone hears one spot of the engine: a single beat can drown the rest and hum. Lean the beats towards what the
    tailpipe gives (each keeps its own unsteadiness), and the hiss above towards a smooth fall"""
    M, n = l['cycles'], len(l['x']); F = np.fft.rfft(l['x']); f = np.fft.rfftfreq(n, 1 / SR); q = np.arange(len(F)); h = np.arange(1, 49)
    P = np.array([np.sqrt((np.abs(F[max(0, k * M - 1):k * M + 2]) ** 2).sum()) for k in h]); have = 20 * np.log10(P + 1e-9)
    want = np.interp(h / 2, [p[0] for p in pipe], [p[1] for p in pipe]); want += (have[:16].max() - want.max())
    g = np.clip((want - have) * np.where(h <= 16, min(1, share * 1.35), share), -20, 18); near = np.clip(np.round(q / M).astype(int), 1, 48) - 1
    on = np.exp(-(np.abs((q + M / 2) % M - M / 2) / max(1.2, M * 0.05)) ** 2); rest = np.minimum(np.interp(q / M, h, np.convolve(np.pad(g, 4, mode='edge'), np.ones(9) / 9, 'valid')), 2) - 3
    F *= 10 ** ((np.where(q < 48.5 * M, g[near], g[-1]) * on + rest * (1 - on)) / 20)
    # (a beat that swells and sinks in a loop does so again every time round, and gives the loop away: hold it steadier)
    d = np.abs((q + M / 2) % M - M / 2); F *= np.where((d >= 1) & (d <= max(2, M * 0.16)) & (q > M * 0.7), 0.3, 1.0)
    c = np.geomspace(40, 15000, 26); D = np.abs(F) ** 2; T = np.array([10 * np.log10(D[(f > a / 1.25) & (f < a * 1.25)].mean() + 1e-9) for a in c])
    fall = np.where(c < 180, floor * np.log2(180 / np.clip(c, 55, 180)), -6.5 * np.log2(np.maximum(c, 180) / 180)) + bright * np.clip(np.log2(c / 500), 0, 4); d = fall - T; d -= np.median(d[4:14])
    F *= 10 ** (np.interp(np.log(np.maximum(f, 30)), np.log(c), np.clip(d, -20, 12) * 0.55) / 20)
    # top: above it the recording is thrown away (the dyno car's turbo whistles there, and not every car has one); air: what is
    # breathed instead, a hiss that comes in puffs with the firing
    if top: F *= lp(top, 4)(f)
    y = np.fft.irfft(F, n); N = np.fft.rfft(np.random.RandomState(M).randn(n)) * mul(hp(1800), lp(7500))(f); puff = (0.5 + 0.5 * np.cos(2 * np.pi * (2 if pipe is PIPE else 4) * 2 * M / n * np.arange(n))) ** 2
    w = np.fft.irfft(N, n) * (0.35 + puff); l['x'] = y + w * rms(y) * air / rms(w); return l


def car():
    x = load(496171)
    pull = [ridge(x, p) for p in ([(2.65, 107), (3.3, 150), (4.1, 217)], [(5.13, 140), (6.2, 179), (7.2, 226)], [(8.04, 163), (8.85, 171), (10.62, 214)],
                                   [(11.5, 164), (15.2, 179), (18.6, 186), (20.2, 207), (22, 250), (23, 300), (24.3, 371), (25.54, 421)])]
    lift = ridge(x, [(25.98, 402), (26.55, 307), (27.56, 207), (28.95, 104)])
    # the pull: 4 beats of this line per turn; 1650 to 6250 rpm
    on = [steady(x, pull[0], 4, 1900, 0.72), steady(x, pull[1], 4, 2300, 0.9), steady(x, pull[3], 4, 2650, 1.4), steady(x, pull[3], 4, 3150, 1.1), steady(x, pull[3], 4, 3800, 1.0),
          steady(x, pull[3], 4, 4600, 0.9), steady(x, pull[3], 4, 5400, 0.9), steady(x, pull[3], 4, 6100, 0.7)]
    off = [steady(x, lift, 4, r, s, 0.35) for r, s in ((1850, 0.6), (2400, 0.6), (3100, 0.6), (4000, 0.55), (5100, 0.45))]
    y = load(874840); P = np.abs(np.fft.rfft(y[:SR * 20])); base = 20 + np.argmax([sum(P[int(round((20 + k * 0.05) * h * 20))] for h in (0.5, 1, 1.5, 2, 3, 4)) for k in range(400)]) * 0.05
    T = np.arange(0, 20, 0.01); tr = ridge(y, [(1, base * 4), (13, base * 4)], n=16384, wid=0.05)   # (an idling four: `base` beats a second, two per turn)
    idle = steady(y, tr, 8, tr[1].mean() * 60 / 8, 9.6, 0.8)
    in_step([on[0], idle]); in_step(on); in_step([on[0], *off]); same = lambda L: [dict(l) for l in L]
    # the Mini, a microphone on the engine itself: rougher, all its beats there. Below 3200 it is the other car's
    m = load(669623); p = ridge(m, [(5.0, 107), (6.6, 146), (8.0, 188), (9.27, 217)])
    mini = [*same(on[:3]), *[steady(m, p, 2, r, t, 0.55, hold=4) for r, t in ((3500, 0.9), (4100, 0.9), (4800, 0.9), (5600, 0.8), (6250, 0.55))]]; in_step(mini)
    thin = lambda l: voice(l, 2.2, 0.12, floor=-1.0)                                    # (an idle is ticking and breathing, not a drone)
    return {'car': (thin(dict(idle)), [voice(l, 0.8, 0.8, floor=5, top=4700, air=0.07) for l in same(on)], [voice(l, 0.4, 0.55, top=5200, air=0.05) for l in same(off)]),
            'sport': (voice(dict(idle), 2.4, 0.3, floor=0), [voice(l, 2.4, 0.6 if i < 3 else 0.2, floor=2, top=4600 if i < 3 else 0, air=0.14 if i < 3 else 0.08) for i, l in enumerate(mini)], [voice(l, 1.8, 0.5, floor=2, top=5200, air=0.08) for l in same(off)]),
            'vee': (voice(dict(idle), 1.6, 0.6, VEE, 1.5), [voice(l, 0.6, 0.85, VEE, top=4200, air=0.1) for l in same(on)], [voice(l, 0.8, 0.72, VEE, top=4600, air=0.06) for l in same(off)])}


def bike():
    x = load(181161)
    p1 = ridge(x, [(13.2, 88), (14.0, 150), (14.98, 230)]); p2 = ridge(x, [(15.6, 163), (16.8, 198), (17.95, 236)]); p3 = ridge(x, [(80.03, 140), (81.3, 171), (82.85, 220)])
    d = ridge(x, [(83.0, 217), (85.36, 145)]); d2 = ridge(x, [(18.7, 170), (22.8, 128)]); i = ridge(x, [(4.0, 57), (5.4, 57)], n=8192)
    on = [steady(x, p1, 2, 3300, 0.5, hold=4), steady(x, p3, 2, 4400, 0.8, hold=4), steady(x, p2, 2, 5500, 0.8), steady(x, p2, 2, 6700, 0.6)]
    off = [steady(x, d2, 2, 4200, 0.9, 0.35, hold=4), steady(x, d, 2, 5200, 0.7, 0.35), steady(x, d, 2, 6200, 0.5, 0.35)]
    idle = steady(x, i, 2, float(i[1].mean()) * 30, 0.9, 0.5, hold=0)
    in_step([on[0], idle]); in_step(on); in_step([on[0], *off]); return {'bike': (voice(idle, 2.0, 0.3, floor=0), [voice(l, 1.6, 0.5) for l in on], [voice(l, 1.0, 0.45) for l in off])}


# ------------------------------------------------------------------ sounds that go on, and single ones
def bed(i, a, n, curve, over=0.35):
    """a loop of something without a beat (a skid, a train)"""
    x = eq(cut(i, a - 0.1, n + over + 0.2), curve)[int(0.1 * SR):]; N, k = int(round(n * SR)), int(over * SR)
    e = swell(x, 12000); x = x / np.maximum(e, e.max() * 0.2)
    r = np.linspace(0, np.pi / 2, k); x[:k] = x[:k] * np.sin(r) + x[N:N + k] * np.cos(r); return x[:N]


def shot(i, a, n, curve=None, rise=0.001, fall=0.06, rate=1.0, drive=0.0):
    """one sound out of a recording. A sudden one (rise as it is) is cut 1 ms before it strikes, so layers strike together"""
    x = cut(i, max(0, a - 0.05), n + 0.15)
    if curve: x = eq(x, curve)
    k = int(min(a, 0.05) * SR)
    if rise == 0.001: w = np.abs(x[max(0, k - 900):k + int(0.09 * SR)]); k = max(0, max(0, k - 900) + int(np.argmax(w > 0.4 * w.max())) - 44)
    x = x[k:][:int(n * SR)]
    if rate != 1: x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    x = x / np.abs(x).max()
    if drive: x = np.tanh(x * (1 + drive)) / np.tanh(1 + drive)
    r, f = max(2, int(rise * SR)), min(len(x), max(2, int(fall * SR))); x[:r] *= np.linspace(0, 1, r); x[-f:] *= np.linspace(1, 0, f) ** 2
    return x


def lay(*parts):
    """sounds on top of each other: (sound, seconds later, loudness)"""
    n = max(int(d * SR) + len(x) for x, d, g in parts); y = np.zeros(n)
    for x, d, g in parts: y[int(d * SR):int(d * SR) + len(x)] += x * g
    return y / np.abs(y).max()


def dying(x, tau, crack=0.0):
    """a shot that falls steadily away (the range it was recorded in answers like a box), with its crack stood up in front"""
    t = np.arange(len(x)) / SR; y = x * (0.93 * np.exp(-np.maximum(0, t - 0.012) / tau) + 0.07 * np.exp(-t / (tau * 5)))
    c = eq(x, hp(1800)) * np.exp(-(t / 0.004) ** 2); return y / np.abs(y).max() + c / np.abs(c).max() * crack


def whoosh(x, f0, f1, air=0.8):
    """a swing with the hum taken out of it: the recording's own rise and fall, breathed through a wide band that sweeps f0..f1"""
    n = len(x); e = swell(x, 900)
    e = e / e.max(); F = np.fft.rfft(x); f = np.fft.rfftfreq(n, 1 / SR); dry = np.fft.irfft(F * hp(900, 2)(f), n); w = np.random.RandomState(n).randn(n); N = np.fft.rfft(w)
    # three wide bands, faded one into the next as the edge comes past
    k = np.clip(np.cumsum(e) / e.sum(), 0, 1); y = np.zeros(n); B = np.geomspace(f0, f1, 3)
    for j, b in enumerate(B): y += np.fft.irfft(N * mul(hp(b * 0.55, 1), lp(b * 1.9, 1))(f), n) * np.maximum(0, 1 - np.abs(np.sin(np.pi * k) * 2 - j)) / np.sqrt(b)
    y *= e ** 1.5; return lay((dry / (np.abs(dry).max() + 1e-9), 0, 1), (y / np.abs(y).max(), 0, air))


def droop(x, a, b):
    """a voice whose pitch falls from a to b as the breath goes, and shakes a little"""
    t = np.linspace(0, 1, len(x)); r = a + (b - a) * t ** 1.4 + 0.012 * np.sin(2 * np.pi * 6.5 * t * len(x) / SR); p = np.cumsum(r); return np.interp(p[p < len(x) - 1], np.arange(len(x)), x)


def thump(f0, f1, sec): t = np.maximum(0, np.arange(int((sec + 0.0015) * SR)) / SR - 0.0015); f = f1 + (f0 - f1) * np.exp(-t * 22); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 5 / sec) * np.minimum(1, t / 0.002)


def singles():
    S = {}
    ss = [0.27, 3.53, 6.92, 10.09]; big = [31.21, 42.89, 45.88]
    S['pistol'] = [lay((dying(shot(377786, a, 1.5, hp(70), fall=1.3), 0.09, 0.8), 0, 1), (thump(150, 55, 0.12), 0, 0.35), (shot(396331, 0.265, 0.12, hp(1500)), 0.055, 0.16)) for a in (12.63, 14.78, 16.68, 22.21)]
    S['fan'] = [lay((dying(shot(377786, a, 1.8, mul(hp(55), bell(500, 6, 1), lp(5200)), fall=1.5, rate=0.8), 0.13, 0.4), 0, 1), (shot(377786, b, 0.25, hp(700), fall=0.2, rate=1.2), 0.013, 0.5), (shot(377786, a, 0.25, hp(900), fall=0.2, rate=1.35), 0.027, 0.42), (shot(377786, b, 0.3, hp(500), fall=0.2), 0.044, 0.35), (thump(105, 40, 0.24), 0, 0.9)) for a, b in zip(big, (12.63, 14.78, 16.68))]
    S['rifle'] = [lay((dying(shot(238916, 2.14, 2.6, None, fall=2.0), 0.22, 1), 0, 1), (shot(163460, 0.03, 0.55, None, fall=0.3), 0, 0.6), (thump(120, 38, 0.3), 0, 0.7)), lay((dying(shot(238916, 2.14, 2.6, None, fall=2.0, rate=0.94), 0.24, 1), 0, 1), (shot(377786, 45.88, 1.7, None, fall=1.4), 0, 0.5), (thump(110, 36, 0.3), 0, 0.7))]
    S['slash'] = [whoosh(shot(257015, a - 0.04, 0.26, None, 0.03, 0.1, 1.2), 1800, 5200) for a in (12.13, 13.99, 18.42, 20.45)]
    S['slashBig'] = [whoosh(shot(257015, a - 0.05, 0.36, None, 0.04, 0.14, 0.86), 900, 3400, 1) for a in (13.99, 18.42, 27.43, 12.13)]
    S['clash'] = [lay((shot(397169, a, 0.75, mul(hp(300), lp(11000)), fall=0.4), 0, 1), (shot(471095, 0.985, 0.7, hp(200), fall=0.4), 0.004, 0.5)) for a in (14.25, 19.27, 30.79)]
    S['parry'] = [lay((shot(471095, 0.985, 0.85, hp(180), fall=0.7), 0, 1), (shot(397169, 23.27, 0.5, lp(9000), fall=0.35), 0, 0.5), (thump(140, 60, 0.12), 0, 0.4)), lay((shot(334169, 0.015, 0.42, hp(150), fall=0.2), 0, 1), (shot(397169, 28.8, 0.55, lp(9500), fall=0.4), 0, 0.6), (shot(471095, 0.985, 0.8, hp(500), fall=0.7, rate=1.12), 0.003, 0.5))]
    smack = mul(hp(90), bell(1900, 7, 0.9), bell(4200, 3, 0.6)); body = mul(hp(45), bell(1500, 5, 0.9))
    S['punch'] = [lay((shot(244513, 0.015, 0.3, smack), 0, 1), (thump(130, 70, 0.07), 0, 0.3)), lay((shot(94778, 0.205, 0.3, smack), 0, 1), (shot(244513, 0.015, 0.3, smack, rate=1.2), 0, 0.5)), lay((shot(244513, 0.015, 0.3, smack, rate=0.88), 0, 1), (shot(94778, 0.205, 0.3, smack, rate=1.1), 0.002, 0.7))]
    S['heavy'] = [lay((shot(94778, 0.205, 0.32, body, rate=0.85), 0, 1), (shot(504626, 0.36, 0.8, None, fall=0.4), 0.01, 0.8), (thump(100, 36, 0.28), 0, 0.9)), lay((shot(244513, 0.015, 0.33, body, rate=0.74), 0, 1), (shot(276600, 0.21, 0.55, None, fall=0.3), 0.005, 0.9), (thump(95, 34, 0.3), 0, 0.9)), lay((shot(94778, 0.205, 0.32, body, rate=0.92), 0, 1), (shot(250033, 13.62, 0.6, hp(50), fall=0.4), 0.004, 0.8), (thump(105, 38, 0.26), 0, 0.8)),
        lay((shot(244513, 0.015, 0.33, body, rate=0.66), 0, 1), (shot(276600, 0.41, 0.4, None, fall=0.25), 0.003, 0.8), (shot(94778, 0.205, 0.3, body, rate=1.15), 0.006, 0.5), (thump(90, 36, 0.28), 0, 0.8))]
    # the last blow of a fight: a crack, the breath out of them, and all their weight on the ground
    S['ko'] = [lay((shot(94778, 0.205, 0.3, mul(hp(350), bell(2600, 9, 0.8)), rate=1.25), 0, 1), (shot(244513, 0.015, 0.3, mul(hp(200), bell(800, 6)), rate=0.6), 0.004, 0.8), (shot(b, c, 0.95, bell(500, 5, 1), fall=0.4), 0.2, 0.85)) for b, c in ((250033, 17.82), (504626, 0.36), (250033, 13.62))]
    S['fall'] = [shot(504626, 0.36, 1.0, None, fall=0.4), shot(250033, 13.62, 0.9, None, fall=0.4), shot(250033, 5.9, 0.9, None, fall=0.4)]
    S['land'] = [lay((shot(276600, a, 0.3, mul(hp(90), bell(320, 5)), fall=0.2, rate=r), 0, 1), (shot(504626, b, 0.2, hp(1200), fall=0.14), 0.006, 0.55)) for a, r, b in ((0.21, 1.1, 0.36), (0.41, 1.2, 1.09), (0.21, 1.25, 0.88))]
    S['reload'] = [lay((shot(396331, 0.015, 0.23, mul(hp(160), bell(420, 9, 0.9), lp(4200))), 0, 0.9), (shot(396331, 0.265, 0.26, mul(hp(160), bell(420, 9, 0.9), lp(4200))), 0.24, 1)), lay((shot(177863, 1.505, 0.12, mul(hp(160), bell(420, 9, 0.9), lp(4200))), 0, 0.6), (shot(177863, 2.88, 0.42, mul(hp(160), bell(420, 9, 0.9), lp(4200)), fall=0.2), 0.2, 1))]
    S['click'] = [shot(177863, 1.505, 0.1, hp(300)), shot(177863, 0.755, 0.18, hp(300))]
    # cars: a knock, a crash, a wreck
    S['bump'] = [lay((shot(340539, 0.09, 0.3, None), 0, 1), (shot(151624, 0.0, 0.45, hp(700), fall=0.3, rate=1.2), 0, 0.6)), lay((shot(340539, 0.09, 0.3, None, rate=0.85), 0, 1), (shot(487143, 0.965, 0.25, hp(500)), 0, 0.6), (shot(151624, 0.0, 0.45, hp(900), fall=0.3, rate=1.05), 0.004, 0.45))]
    S['crash'] = [lay((shot(151624, 0.0, 0.52, None, fall=0.25), 0, 1), (shot(340539, 0.09, 0.3, None, rate=0.8), 0, 0.8), (shot(487143, 12.65, 1.05, None, fall=0.6), 0.02, 0.8), (thump(95, 36, 0.3), 0, 0.6)),
                  lay((shot(151624, 0.0, 0.52, None, fall=0.25, rate=0.84), 0, 1), (shot(487143, 20.8, 1.3, None, fall=0.6), 0, 0.9), (thump(90, 34, 0.3), 0, 0.6)),
                  lay((shot(592388, 0.015, 1.2, None, fall=0.6), 0, 1), (shot(340539, 0.09, 0.3, None, rate=0.75), 0, 0.7), (thump(90, 34, 0.3), 0, 0.5))]
    S['wreck'] = [lay((shot(592388, 0.015, 2.4, None, fall=0.8), 0, 1), (shot(151624, 0.0, 0.52, None, fall=0.25, rate=0.7), 0, 0.9), (shot(487143, 7.38, 2.4, None, fall=1.2), 0.05, 0.6), (shot(587928, 0.065, 1.1, None, fall=0.4), 0.06, 0.45), (thump(85, 30, 0.45), 0, 0.9)),
                  lay((shot(151624, 0.0, 0.52, None, fall=0.25, rate=0.62), 0, 1), (shot(487143, 20.8, 2.2, None, fall=1.1), 0, 0.9), (shot(592388, 0.015, 2.0, None, fall=0.8, rate=0.9), 0.03, 0.7), (shot(587928, 0.065, 1.1, None, fall=0.4), 0.12, 0.4), (thump(80, 30, 0.45), 0, 0.9))]
    S['glass'] = [shot(587928, 0.065, 1.1, hp(300), fall=0.4)]
    S['chirp'] = [shot(71741, 6.0, 0.5, hp(450), 0.02, 0.25), shot(71736, 6.08, 0.36, hp(450), 0.02, 0.2), shot(71737, 5.88, 0.34, hp(450), 0.02, 0.2)]
    # a crowd's worth of frightened people: every one another take
    S['cry'] = [droop(shot(i, a, n, hp(170), 0.01, f, r), p, q) for i, a, n, f, r, p, q in ((241573, 0.15, 0.62, 0.2, 1, 1.04, 0.82), (482801, 6.2, 0.45, 0.15, 1, 1.05, 0.85), (482801, 17.52, 0.42, 0.16, 1.22, 1.08, 0.82), (482801, 1.32, 0.6, 0.25, 1.1, 1.08, 0.74), (482801, 12.55, 0.6, 0.25, 1.2, 1.1, 0.74),
        (632075, 14.82, 0.6, 0.2, 1.1, 1.05, 0.8), (632075, 4.02, 0.36, 0.12, 1.1, 1.06, 0.88), (632075, 5.65, 0.6, 0.2, 1, 1.05, 0.82))]
    m = max(rms(x) for x in S['cry']); S['cry'] = [x * min(1, 0.22 / rms(x)) for x in S['cry']]
    S['pop'] = [lay((shot(377786, a, 0.16, mul(hp(90), lp(2600)), fall=0.1, rate=r), 0, 1), (thump(170, 80, 0.06), 0, 0.5)) for a, r in ((31.21, 0.7), (42.89, 0.62), (12.63, 0.8), (45.88, 0.75), (14.78, 0.66), (22.21, 0.9), (16.68, 0.58), (27.2, 0.85))]
    return S


def beds():
    return {'skid': bed(71739, 8.6, 4.2, mul(hp(480, 3), lp(6500))), 'slide': bed(76804, 7.95, 1.4, mul(hp(420, 3), lp(6000))),
            'siren': bed(157867, 1.486, 10.124, mul(hp(450, 3), lp(5000)), 0.12), 'train': bed(438798, 6, 8, mul(hp(35), lp(4500)), 1.0)}


# ------------------------------------------------------------------ the strips
class Strip:
    def __init__(self): self.y = [np.zeros(int(0.05 * SR)), np.array([0.9, -0.9, 0.9, -0.9]), np.zeros(int(0.2 * SR) - 4)]; self.n = sum(map(len, self.y)); self.b = {}
    def add(self, x, loop=False):
        if loop: p = int(PAD * SR); x = np.concatenate([np.tile(x, 1 + p // len(x))[-p:], x, np.tile(x, 1 + p // len(x))[:p]])
        else: p = 0
        at = (self.n + p) / SR; self.y += [x, np.zeros(int(GAP * SR))]; self.n += len(x) + int(GAP * SR); return round(at, 6)
    def write(self, name, kbps):
        x = np.concatenate(self.y); print(name, 'peak %.2f, %.1f s' % (np.abs(x).max(), len(x) / SR)); x = np.clip(x, -1, 1)
        os.makedirs(OUT, exist_ok=True); p = os.path.join(OUT, name)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', p], input=x.astype('<f4').tobytes(), check=True)
        print('  %.2f MB' % (os.path.getsize(p) / 1e6))


def level(x, to=0.16, top=0.9): x = x * (to / rms(x)); m = np.abs(x).max(); return np.tanh(x / top) * top if m > top else x


def even(L):
    """the takes of one sound, equally loud (by their loudest tenth of a second, to an ear), the peaks rounded off if need be"""
    def loud(x): y = eq(x, mul(hp(90, 1), bell(3000, 4, 1.4))); return swell(np.pad(y, 4410), 4410).max()
    g = [loud(x) for x in L]; to = np.median(g); return [np.tanh(x * (to / k) * 0.85 / 0.9) * 0.9 if to / k > 1.02 else x * (to / k) * 0.85 for x, k in zip(L, g)]


def main():
    bank = {'engines': {}, 'loops': {}, 'shots': {}}; E = Strip()
    for name, (idle, on, off) in {**car(), **bike()}.items():
        warm = mul(hp(36), lp(9500, 1)); e = {}
        for k, L in (('idle', [idle]), ('on', on), ('off', off)):
            e[k] = [{'rpm': round(l['rpm'], 3), 'len': round(len(l['x']) / SR, 6), 'at': E.add(level(eq(l['x'], warm, True)), True)} for l in L]
        bank['engines'][name] = e; print(name, {k: [round(l['rpm']) for l in v] for k, v in e.items()})
    E.write('engine.mp3', 160); F = Strip()
    for k, x in beds().items(): bank['loops'][k] = {'len': round(len(x) / SR, 6), 'at': F.add(level(x), True)}
    for k, v in singles().items(): bank['shots'][k] = [{'len': round(len(x) / SR, 4), 'at': F.add(x)} for x in even(v)]
    F.write('sfx.mp3', 128)
    json.dump(bank, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'audio', 'bank.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__': main()
