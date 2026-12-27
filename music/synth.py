"""THE INSTRUMENTS of the game's soundtrack and sounds, modelled with numpy: nothing is sampled, so nothing needs a licence.
Each takes a pitch (MIDI), a length (s) and a velocity 0..1 and gives a mono array at SR. songs.py plays them, sfx.py
borrows the same tools."""
import re
import numpy as np

SR = 44100
rs = np.random.RandomState


def hz(m): return 440.0 * 2 ** ((m - 69) / 12)


NAMES = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def midi(n):
    m = re.match(r'([A-G])([#b]?)(-?\d)$', n)
    return NAMES[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1)


# ------------------------------------------------------------------ tools
_L = sorted(2 ** a * 3 ** b * 5 ** c for a in range(4, 26) for b in range(5) for c in range(4))
def size(n): return _L[int(np.searchsorted(_L, n))]                   # (a length the transform is quick at)


def fft_eq(x, curve):
    """filter by a curve: gain for each frequency"""
    n = len(x); m = size(n + 2048)
    return np.fft.irfft(np.fft.rfft(x, m) * curve(np.fft.rfftfreq(m, 1 / SR)), m)[:n]


def lp(f0, order=2): return lambda f: 1 / np.sqrt(1 + (f / f0) ** (2 * order))
def hp(f0, order=2): return lambda f: 1 / np.sqrt(1 + (f0 / np.maximum(f, 1e-3)) ** (2 * order))
def peak(f0, gain, w=0.5): return lambda f: 1 + (gain - 1) * np.exp(-(np.log2(np.maximum(f, 1) / f0) / w) ** 2)


def chain(*cs):
    def go(f):
        g = np.ones_like(f)
        for c in cs: g = g * c(f)
        return g
    return go


def env(n, a, r, sus=None):
    """a rise of a s, a fall of r s at the end"""
    e = np.ones(n); A = min(n, max(1, int(a * SR))); R = min(n, max(1, int(r * SR)))
    e[:A] = np.sin(np.linspace(0, np.pi / 2, A)) ** 2
    e[n - R:] *= np.cos(np.linspace(0, np.pi / 2, R)) ** 2
    return e


def saw(phase, dt):
    """a saw without aliasing (polyBLEP): phase in turns, dt turns a sample"""
    p = phase % 1.0; y = 2 * p - 1
    a = p < dt; t = p[a] / dt[a]; y[a] -= 2 * t - t * t - 1
    b = p > 1 - dt; t = (p[b] - 1) / dt[b]; y[b] -= t * t + 2 * t + 1
    return y


def glide(freq, n, vib=0.0, rate=5.2, onset=0.35, seed=0, drift=0.0015):
    """a pitch that lives: vibrato that comes in late, and a slow drift"""
    r = rs(seed); t = np.arange(n) / SR
    v = vib * np.clip((t - onset * 0.4) / max(onset, 1e-3), 0, 1) * np.sin(2 * np.pi * (rate * (1 + 0.06 * r.randn())) * t + r.rand() * 6.28)
    k = max(2, n // 9000 + 2); d = np.interp(np.linspace(0, k - 1, n), np.arange(k), r.randn(k)) * drift
    return freq * (1 + v + d)


def noise(n, seed=0): return rs(seed).randn(n)


# ------------------------------------------------------------------ keys
def piano(m, dur, vel=0.7, seed=0, soft=0.0):
    """partials of a stiff string, three strings a note a hair apart (so it blooms, then rings on), a felt hammer"""
    f0 = hz(m); r = rs(seed + m * 7)
    ring = min(9.0, 7.5 * 2 ** (-(m - 48) / 22)); n = int((min(dur, ring) + 0.35) * SR); t = np.arange(n) / SR
    B = 0.00012 * 2 ** ((m - 48) / 9.5); y = np.zeros(n)
    bright = 0.55 + 0.9 * vel - 0.45 * soft; K = int(min(42, 9500 / f0))
    for k in range(1, K + 1):
        f = k * f0 * np.sqrt(1 + B * k * k)
        if f > 15000: break
        a = k ** (-1.05 / bright) * abs(np.sin(np.pi * k * 0.123)) ** 0.6 * np.exp(-f / (1500 + 5200 * vel * (1 - 0.6 * soft)))
        tau = ring / (1 + 0.32 * (k - 1) + (f / 4200) ** 2) / 2.2
        det = 0.00035 * (1 + r.rand()); ph = r.rand() * 0.4
        e = 0.72 * np.exp(-t / (tau * 0.38)) + 0.28 * np.exp(-t / (tau * 1.7))
        y += a * e * (np.sin(2 * np.pi * f * t + ph) + 0.62 * np.sin(2 * np.pi * f * (1 + det) * t) + 0.45 * np.sin(2 * np.pi * f * (1 - det * 0.8) * t))
    h = noise(int(0.05 * SR), seed + m) * np.exp(-np.arange(int(0.05 * SR)) / (0.007 * SR)); h = fft_eq(h, chain(lp(700 + 1700 * vel), hp(90)))
    y[:len(h)] += h * 0.35 * (0.3 + vel) * (1 - 0.3 * soft)
    y *= env(n, 0.0012 + 0.004 * soft, 0.3)
    return y * vel ** 1.3 * 0.23 * (1 + 0.25 * np.clip((60 - m) / 24, -0.6, 1))


def musicbox(m, dur, vel=0.6, seed=0):
    f0 = hz(m); n = int(2.6 * SR); t = np.arange(n) / SR
    y = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f0 * k * t) for k, a, d in ((1, 1, 0.8), (2.0, 0.18, 0.5), (5.4, 0.3, 0.13), (8.9, 0.1, 0.06)) if f0 * k < 16000)
    return y * env(n, 0.001, 0.3) * vel * 0.3


def epiano(m, dur, vel=0.6, seed=0):
    f0 = hz(m); n = int((min(dur, 4) + 0.3) * SR); t = np.arange(n) / SR
    y = np.sin(2 * np.pi * f0 * t + (0.5 + 1.5 * vel) * np.exp(-t / 0.5) * np.sin(2 * np.pi * f0 * t)) + 0.25 * vel * np.exp(-t / 0.09) * np.sin(2 * np.pi * f0 * 14 * t) * (f0 * 14 < 15000)
    return y * np.exp(-t / 1.6) * env(n, 0.002, 0.2) * vel * 0.3


# ------------------------------------------------------------------ bowed, sung and blown
def strings(m, dur, vel=0.6, seed=0, short=False, n_voices=9):
    """a section: nine players, each with their own pitch, vibrato and moment of starting"""
    f0 = hz(m); r = rs(seed + m * 13); rel = 0.16 if short else 0.55; att = 0.022 if short else 0.16 + 0.22 * (1 - vel)
    n = int((dur + rel) * SR); y = np.zeros(n)
    for i in range(n_voices):
        f = glide(f0 * 2 ** (r.randn() * 7 / 1200), n, vib=0.0 if short else 0.0045, rate=5.0 + r.rand(), seed=seed * 31 + i + m)
        lag = int(r.rand() * (0.008 if short else 0.05) * SR)
        v = saw(np.cumsum(f) / SR + r.rand(), f / SR); v[:lag] = 0
        y += v * (0.7 + 0.3 * r.rand())
    cut = 1700 + 3600 * vel
    y = fft_eq(y / n_voices ** 0.5, chain(lp(cut, 1), lp(8500), hp(f0 * 0.75), peak(300, 1.4, 0.35), peak(1150, 0.7, 0.4), peak(2700, 1.35, 0.45)))
    bow = fft_eq(noise(n, seed + m), chain(hp(2200), lp(7000))) * 0.018
    return (y + bow) * env(n, att, rel) * vel * 0.24


VOWELS = {'ah': ((750, 1.0, 0.22), (1180, 0.6, 0.18), (2700, 0.3, 0.16), (3400, 0.2, 0.15)), 'oo': ((340, 1.0, 0.3), (820, 0.32, 0.25), (2500, 0.06, 0.2))}


def choir(m, dur, vel=0.5, seed=0, vowel='ah'):
    f0 = hz(m); r = rs(seed + m * 17); n = int((dur + 0.7) * SR); y = np.zeros(n)
    for i in range(8):
        f = glide(f0 * 2 ** (r.randn() * 9 / 1200), n, vib=0.007, rate=4.8 + r.rand(), onset=0.6, seed=seed * 7 + i + m)
        y += saw(np.cumsum(f) / SR + r.rand(), f / SR)
    form = VOWELS[vowel]
    y = fft_eq(y / 2.8, chain(lambda f: 0.05 + sum(a * np.exp(-(np.log2(np.maximum(f, 1) / F) / w) ** 2) for F, a, w in form), lp(5200), hp(f0 * 0.7)))
    air = fft_eq(noise(n, seed + 5), chain(hp(3000), lp(9000))) * 0.012
    return (y + air) * env(n, 0.3, 0.65) * vel * 0.42


def sax(m, dur, vel=0.7, seed=0, frm=None):
    """a tenor: a reed that brightens as it is blown, breath in the note, a scoop up into it"""
    f0 = hz(m); n = int((dur + 0.09) * SR); t = np.arange(n) / SR
    f = glide(f0, n, vib=0.008, rate=5.0, onset=0.32, seed=seed + m)
    f *= 1 - 0.035 * np.exp(-t / 0.035) if frm is None else 2 ** ((frm - m) / 12 * np.exp(-t / 0.03))
    p = 2 * np.pi * np.cumsum(f) / SR; blow = np.clip(t / 0.07, 0, 1) * (0.8 + 0.2 * np.exp(-t / 0.35)) + 0.12 * np.clip(t - 0.3, 0, 0.6)
    y = np.zeros(n)
    for k in range(1, int(min(26, 7500 / f0)) + 1):
        a = k ** -0.75 * (1 + 1.2 * np.exp(-((k * f0 - 640) / 260) ** 2) + 0.9 * np.exp(-((k * f0 - 1450) / 420) ** 2) + 0.5 * np.exp(-((k * f0 - 3000) / 700) ** 2))
        y += a * np.sin(k * p + 0.3 * k) * blow ** (0.6 + 0.16 * k * (1.3 - vel))
    y = np.tanh(y * 0.45)
    br = fft_eq(noise(n, seed + m), chain(hp(900), lp(6500))) * 0.05 * (1 + 2.5 * np.exp(-t / 0.05))
    return fft_eq(y + br, chain(lp(5200), hp(130))) * env(n, 0.025, 0.08) * vel * 0.3


def whistle(m, dur, vel=0.6, seed=0):
    n = int((dur + 0.08) * SR); f = glide(hz(m), n, vib=0.009, rate=5.6, onset=0.2, seed=seed + m); t = np.arange(n) / SR
    f *= 1 - 0.04 * np.exp(-t / 0.03); p = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(p) + 0.05 * np.sin(2 * p) + fft_eq(noise(n, seed), peak(hz(m), 6, 0.12)) * 0.03
    return y * env(n, 0.04, 0.08) * vel * 0.26


def pad(m, dur, vel=0.5, seed=0):
    f0 = hz(m); r = rs(seed + m); n = int((dur + 1.4) * SR); y = np.zeros(n)
    for i in range(5):
        f = glide(f0 * 2 ** ((i - 2) * 5 / 1200), n, drift=0.002, seed=seed + i + m); y += saw(np.cumsum(f) / SR + r.rand(), f / SR)
    d, b = fft_eq(y, lp(650)), fft_eq(y, lp(2300)); t = np.linspace(0, np.pi, n); k = np.sin(t) ** 2 * vel
    return (d * (1 - k) + b * k) * env(n, 0.8, 1.3) * vel * 0.13


# ------------------------------------------------------------------ plucked
def pluck(m, dur, vel=0.7, seed=0, mute=0.0, bright=0.6, pick=0.13, release=0.09):
    """a string on a neck (Karplus-Strong), worked out a turn of the wave at a time. mute: the palm on the bridge"""
    f0 = hz(m); os = SR / f0; N = int(os - 0.5); frac = os - 0.5 - N          # (the averaging is half a sample of delay)
    r = rs(seed * 101 + m); n = int((dur + release) * SR); ex = r.uniform(-1, 1, N)
    ex = np.convolve(np.r_[ex, ex], np.ones(3) / 3, 'same')[N // 2:N // 2 + N] if bright < 0.8 else ex
    d = max(1, int(N * pick)); ex = ex - np.roll(ex, d)
    ex = fft_loop(ex, 700 + 9000 * bright * (0.35 + vel))
    y = np.zeros(n + 2 * N + 4); y[2:N + 2] = ex; i = N + 2
    t60 = (5.5 * 2 ** (-(m - 40) / 17)) * (1 - 0.93 * mute); g = 10 ** (-3 / (max(t60, 0.05) * f0)); s = 0.5 * (0.45 + 0.5 * (1 - bright) + 0.4 * mute)
    a = frac
    while i < n + 2:
        e = min(N, n + 2 - i); x0, x1, x2 = y[i - N:i - N + e], y[i - N - 1:i - N - 1 + e], y[i - N - 2:i - N - 2 + e]
        lin = (1 - a) * x0 + a * x1; lin1 = (1 - a) * x1 + a * x2
        y[i:i + e] = g * ((1 - s) * lin + s * lin1); i += e
    y = y[2:n + 2]
    return (y - np.mean(y)) * env(n, 0.0008, release) * vel * 0.5


def fft_loop(x, f0):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / np.sqrt(1 + (f / f0) ** 2), len(x))


def bass(m, dur, vel=0.8, seed=0):
    y = pluck(m, dur, vel, seed, bright=0.5, pick=0.2, release=0.05); t = np.arange(len(y)) / SR
    y = y * 1.2 + 0.35 * vel * np.sin(2 * np.pi * hz(m) * t) * env(len(y), 0.006, 0.05) * np.exp(-t / 1.4)
    return fft_eq(np.tanh(y * 1.9), chain(lp(2600), hp(32), peak(90, 1.3, 0.6))) * 0.42


def upright(m, dur, vel=0.7, seed=0):
    y = pluck(m, dur, vel, seed, mute=0.35, bright=0.2, pick=0.3); t = np.arange(len(y)) / SR
    return fft_eq(y + 0.4 * vel * np.sin(2 * np.pi * hz(m) * t) * np.exp(-t / 0.7) * env(len(y), 0.012, 0.08), chain(lp(1100), hp(35))) * 0.75


def amp(x, drive=9.0, tone=1.0):
    """a loud guitar amp and its speaker: a tight low end in, two stages of clipping at twice the rate, a 12-inch cone"""
    x = fft_eq(x, chain(hp(130), peak(750, 1.9, 0.9), lp(6500)))
    k = len(x); x = np.r_[x, np.zeros(size(k) - k)]; n = len(x); X = np.fft.rfft(x); up = np.fft.irfft(np.r_[X, np.zeros(n - len(X) + 1)], 2 * n) * 2
    y = np.tanh(up * drive + 0.12) - np.tanh(0.12); y = np.tanh(y * 2.2)
    y = np.fft.irfft(np.fft.rfft(y)[:len(X)], n) / 2
    return fft_eq(y[:k], chain(hp(85), lp(4300 * tone, 4), peak(115, 1.5, 0.4), peak(420, 0.72, 0.6), peak(2500, 1.7, 0.5))) * 0.5


def edge(x, drive=2.2):
    """a small valve amp just breaking up, for the indie guitars"""
    return fft_eq(np.tanh(fft_eq(x, chain(hp(110), peak(2200, 1.5, 0.8))) * drive), chain(lp(5200, 3), hp(100), peak(3000, 1.3, 0.5))) * 0.55


# ------------------------------------------------------------------ drums
def kick(v=1.0, seed=0, deep=0.0):
    n = int(0.42 * SR); t = np.arange(n) / SR; f = 47 - 6 * deep + 120 * np.exp(-t / 0.022) + 260 * np.exp(-t / 0.004)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.12 + 0.08 * deep))
    c = fft_eq(noise(n, seed), chain(hp(1800), lp(6500))) * np.exp(-t / 0.004) * 0.35 * (1 - 0.7 * deep)
    return np.tanh((y + c) * 1.7) * env(n, 0.0006, 0.05) * v * 0.75


def snare(v=1.0, seed=0, brush=False):
    n = int(0.34 * SR); t = np.arange(n) / SR; r = rs(seed)
    if brush: return fft_eq(noise(n, seed), chain(hp(1100), lp(8000))) * np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.075) * v * 0.14
    y = sum(a * np.sin(2 * np.pi * (f * (1 + 0.35 * np.exp(-t / 0.012))) * t) * np.exp(-t / d) for f, a, d in ((188, 0.8, 0.07), (287, 0.4, 0.05), (411, 0.25, 0.035)))
    w = fft_eq(r.randn(n), chain(hp(1500), lp(10500), peak(4200, 1.4, 0.6))) * (0.8 * np.exp(-t / 0.06) + 0.3 * np.exp(-t / 0.14))
    return np.tanh((y + w * 0.5) * 1.5) * env(n, 0.0004, 0.08) * v * 0.55


def metal(n, seed, lo, hi, count=70):
    r = rs(seed); t = np.arange(n) / SR; y = np.zeros(n)
    for _ in range(count): y += np.sin(2 * np.pi * (lo * (hi / lo) ** r.rand()) * t + r.rand() * 6.28) * (0.4 + 0.6 * r.rand())
    return y / count ** 0.5


_M = {}
def hat(v=1.0, seed=0, open_=0.0):
    n = int((0.09 + 0.5 * open_) * SR); s = seed % 4
    if (s, n) not in _M: _M[(s, n)] = fft_eq(metal(n, s, 3800, 13500) * 0.55 + noise(n, s) * 0.6, chain(hp(6000, 3), lp(14000)))
    t = np.arange(n) / SR
    return _M[(s, n)] * np.exp(-t / (0.02 + 0.17 * open_)) * env(n, 0.0004, 0.02) * v * 0.16


def crash(v=1.0, seed=0, ride=False):
    n = int((1.3 if ride else 2.8) * SR); t = np.arange(n) / SR; s = ('r' if ride else 'c', seed % 2)
    if s not in _M: _M[s] = fft_eq(metal(n, 40 + seed % 2 + 9 * ride, 900 if ride else 1400, 12500, 110) * 0.8 + noise(n, 77) * (0.1 if ride else 0.7), chain(hp(3200 if ride else 2200), lp(12500)))
    return _M[s] * (np.exp(-t / (0.3 if ride else 0.75)) + (0.8 * np.exp(-t / 0.02) if ride else 0)) * env(n, 0.001, 0.2) * v * (0.1 if ride else 0.16)


def tom(v=1.0, seed=0, f=110):
    n = int(0.5 * SR); t = np.arange(n) / SR
    y = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.6 * np.exp(-t / 0.03))) / SR) * np.exp(-t / 0.15) + fft_eq(noise(n, seed), chain(hp(500), lp(4500))) * np.exp(-t / 0.018) * 0.3
    return np.tanh(y * 1.4) * env(n, 0.0005, 0.08) * v * 0.5


def clap(v=1.0, seed=0):
    n = int(0.3 * SR); t = np.arange(n) / SR; e = sum(np.where(t >= d, np.exp(-(t - d) / 0.007), 0) for d in (0, 0.011, 0.021)) + np.where(t >= 0.028, np.exp(-(t - 0.028) / 0.06), 0)
    return fft_eq(noise(n, seed) * e, chain(hp(750), lp(7000), peak(1300, 1.8, 0.4))) * v * 0.2


def shaker(v=1.0, seed=0):
    n = int(0.09 * SR); t = np.arange(n) / SR; return fft_eq(noise(n, seed), chain(hp(5000), lp(12000))) * np.sin(np.pi * np.clip(t / 0.08, 0, 1)) ** 2 * v * 0.09


def tamb(v=1.0, seed=0): return hat(v * 0.9, seed + 1, 0.12) + np.r_[shaker(v, seed), np.zeros(len(hat(1, seed + 1, 0.12)) - int(0.09 * SR))]


# ------------------------------------------------------------------ the room, and the finish
def hall(sec=2.4, dark=3800, seed=3, pre=0.02):
    n = int(sec * 1.25 * SR); t = np.arange(n) / SR; out = []
    for ch in range(2):
        x = rs(seed + ch).randn(n); lo, hi = fft_eq(x, lp(dark * 0.35)), fft_eq(x, chain(lp(dark), hp(dark * 0.35)))
        y = lo * np.exp(-t * 6.9 / sec) + hi * np.exp(-t * 6.9 / (sec * 0.55)); y *= np.clip(t / 0.012, 0, 1)
        y = np.r_[np.zeros(int(pre * SR)), fft_eq(y, hp(180))]; out.append(y / np.sqrt(np.sum(y ** 2)))
    return np.array(out)


def convolve(x, ir):
    n = x.shape[-1] + ir.shape[-1]; m = size(n)
    return np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[..., :n]


def follow(x, att, rel):
    """the level of a sound, in blocks of 64: quick to rise, slow to fall"""
    b = 64; k = len(x) // b + 1; p = np.abs(np.r_[x, np.zeros(k * b - len(x))]).reshape(k, b).max(1)
    a, r = np.exp(-b / (att * SR)), np.exp(-b / (rel * SR)); e = 0.0; o = np.empty(k)
    for i, v in enumerate(p): e = v + (e - v) * (a if v > e else r); o[i] = e
    return np.interp(np.arange(len(x)), np.arange(k) * b, o)


def glue(x, thr=0.25, ratio=2.5, att=0.012, rel=0.16):
    e = follow(np.max(np.abs(x), 0), att, rel); return x * np.where(e > thr, (e / thr) ** (1 / ratio - 1), 1)


def limit(x, ceil=0.89):
    b = 64; p = np.max(np.abs(x), 0); k = len(p) // b + 1; q = np.r_[p, np.zeros(k * b - len(p))].reshape(k, b).max(1)
    g = np.minimum(1, ceil / np.maximum(q, 1e-6)); w = 12
    g = np.array([g[max(0, i - w):i + w + 1].min() for i in range(k)]); g = np.convolve(np.r_[[g[0]] * w, g, [g[-1]] * w], np.hanning(2 * w + 3)[1:-1] / np.hanning(2 * w + 3).sum(), 'valid')
    return np.clip(x * np.interp(np.arange(len(p)), np.arange(k) * b + b / 2, g), -ceil, ceil)
