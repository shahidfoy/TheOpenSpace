"""THE SOUNDS, made with synth.py's tools. `python sfx.py` writes public/audio/shots.flac (everything that happens once),
loops.flac (everything that goes on: engines, rain, the sea) and sounds.json, which says where each one lies in them.
Several takes of a sound are name1, name2 ...; the game picks one at random (src/audio/audio.js)."""
import json, os
import numpy as np
import synth as S
from synth import SR, noise, fft_eq, chain, hp, lp, peak, env, hz, midi
from songs import save

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'audio')
T = lambda sec: np.arange(int(sec * SR)) / SR


def air(sec, curve, width=0.5, seed=0):
    """noise through a band that moves: curve(k 0..1) is its middle in Hz"""
    n = int(sec * SR); W, H = 1024, 256; x = noise(n + 2 * W, seed); y = np.zeros(n + 2 * W); w = np.hanning(W); f = np.fft.rfftfreq(W, 1 / SR)
    for i in range(0, n + W, H):
        c = curve(min(1, i / n)); y[i:i + W] += np.fft.irfft(np.fft.rfft(x[i:i + W] * w) * np.exp(-(np.log2(np.maximum(f, 20) / c) / width) ** 2) / np.sqrt(c * width / 1000)) * w
    return y[W // 2:W // 2 + n]


def bump(sec, at, sharp=2.0): t = np.linspace(0, 1, int(sec * SR)); return np.where(t < at, (t / at) ** sharp, ((1 - t) / (1 - at)) ** (sharp * 0.8))


def ring(sec, f0, ratios, tau, seed=0):
    """struck metal"""
    t = T(sec); r = np.random.RandomState(seed); return sum((0.4 + 0.6 * r.rand()) / (1 + 0.25 * i) * np.exp(-t * (1 + 0.35 * i) / tau) * np.sin(2 * np.pi * f0 * k * (1 + 0.004 * r.randn()) * t + r.rand() * 6) for i, k in enumerate(ratios) if f0 * k < 17000) / len(ratios) ** 0.5


BLADE = (1, 1.51, 2.27, 2.93, 3.67, 4.81, 6.13)


def thump(sec, f1, f0, tau, drive=1.5): t = T(sec); return np.tanh(np.sin(2 * np.pi * np.cumsum(f0 + (f1 - f0) * np.exp(-t / (tau * 0.25))) / SR) * np.exp(-t / tau) * drive)
def crack(sec, lo, hi, tau, seed=0): return fft_eq(noise(int(sec * SR), seed), chain(hp(lo), lp(hi))) * np.exp(-T(sec) / tau)


def mix(*parts):
    """(sound, level, start s) laid over each other"""
    n = max(int(p[2] * SR if len(p) > 2 else 0) + len(p[0]) for p in parts); y = np.zeros(n)
    for p in parts: a = int(p[2] * SR) if len(p) > 2 else 0; y[a:a + len(p[0])] += p[0] * p[1]
    return y


def room(x, sec=0.6, amt=0.25, dark=4500, seed=5):
    w = S.convolve(np.r_[x, np.zeros(int(sec * SR))], S.hall(sec, dark, seed, 0.004)[0]); return np.r_[x, np.zeros(len(w) - len(x))] + w * amt


def notes(text, step, fn=S.musicbox, vel=0.6, up=0, sec=0.6): return mix(*[(fn(midi(n) + up, sec, vel), 1, i * step) for i, n in enumerate(text.split())])


def slash(seed, sec=0.24, lo=900, hi=4600, shine=0.16):
    a = air(sec, lambda k: lo + (hi - lo) * np.sin(np.pi * min(1, k * 1.25)) ** 1.5, 0.55, seed) * bump(sec, 0.42)
    return mix((a, 0.6), (air(sec, lambda k: 320 + 500 * k, 0.6, seed + 50) * bump(sec, 0.5), 0.4), (ring(0.4, 2350 + 180 * seed, BLADE, 0.09, seed) * np.clip(T(0.4) / 0.03, 0, 1), shine, sec * 0.3))


def blow(seed, k):
    return room(mix((thump(0.3, 210 - 30 * k, 62 - 14 * k, 0.05 + 0.05 * k), 0.75), (crack(0.2, 900, 5200, 0.014 + 0.014 * k, seed), 0.75), (crack(0.3, 250, 1400, 0.03 + 0.04 * k, seed + 9), 0.55), (ring(0.35, 1500 + 210 * seed, BLADE, 0.05, seed), 0.12 + 0.1 * k, 0.004)), 0.4, 0.2)


def gun(seed, low, tail, body=1.0):
    y = mix((crack(0.12, 1200, 12000, 0.006, seed), 1.4), (crack(0.4, 180, 3200, 0.035 * body, seed + 3), 1.0), (thump(0.4, 240, low, 0.07 * body, 2.2), 0.8), (ring(0.2, 3100, (1, 1.7, 2.4), 0.03, seed), 0.12, 0.02)); return room(np.tanh(y * 1.5), tail, 0.55, 3200, seed)


def step(seed): r = np.random.RandomState(seed); return mix((thump(0.09, 150, 75 + 10 * r.randn(), 0.018, 1), 0.5), (crack(0.08, 1300 + 300 * r.randn(), 6000, 0.012, seed), 0.35, 0.004), (crack(0.1, 500, 2600, 0.02, seed + 8), 0.25, 0.02 + 0.01 * r.rand()))


def yelp(seed):
    """a startled "ah!": a voice, not a siren"""
    r = np.random.RandomState(seed); f0 = (235, 310, 160, 280)[seed % 4]; sec = 0.36; t = T(sec); f = f0 * (1 + 0.45 * np.sin(np.pi * np.clip(t / sec * 1.15, 0, 1)) ** 0.8) * (1 + 0.012 * np.sin(2 * np.pi * 21 * t))
    v = S.saw(np.cumsum(f) / SR, f / SR) + 0.16 * noise(len(t), seed); m = 1 + 0.12 * r.randn(); y = fft_eq(v, chain(lambda q: 0.03 + sum(a * np.exp(-(np.log2(np.maximum(q, 1) / F) / 0.2) ** 2) for F, a in ((820 * m, 1), (1350 * m, 0.7), (2900 * m, 0.35))), lp(5500)))
    return room(y * env(len(t), 0.02, 0.2), 0.4, 0.2)


def orbit():
    t = T(2.6); fall = air(0.42, lambda k: 5200 * (0.09 ** k), 0.35, 2) * np.linspace(0.05, 1, int(0.42 * SR)) ** 2; hum = np.sin(2 * np.pi * np.cumsum(1400 * 0.12 ** np.clip(T(0.42) / 0.42, 0, 1)) / SR) * np.linspace(0, 1, int(0.42 * SR)) ** 2
    boom = mix((thump(1.4, 150, 33, 0.34, 2.4), 1.1), (crack(1.1, 90, 2200, 0.16, 4), 1.0), (crack(0.2, 2000, 12000, 0.02, 5), 0.8), (air(1.2, lambda k: 3400 * (0.15 ** k), 0.8, 6) * np.exp(-T(1.2) / 0.3), 0.5)); return room(mix((fall, 0.5), (hum, 0.22), (boom, 0.9, 0.42)), 1.6, 0.45, 2600)


def swell(sec, f, seed=0): return air(sec, f, 0.5, seed) * np.linspace(0, 1, int(sec * SR)) ** 2.5


SHOTS = {
    # blades
    **{f'slash{i + 1}': lambda i=i: slash(i, 0.2 + 0.02 * i) for i in range(4)},
    **{f'slashBig{i + 1}': lambda i=i: room(mix((slash(i + 5, 0.36, 500, 3800, 0.24), 1.15), (thump(0.3, 130, 55, 0.08, 1), 0.3, 0.12)), 0.6, 0.25) for i in range(2)},
    **{f'scythe{i + 1}': lambda i=i: room(slash(i + 8, 0.36 + 0.04 * i, 380, 2700, 0.3), 0.7, 0.25) for i in range(3)},
    'draw': lambda: room(mix((air(0.22, lambda k: 2600 + 4200 * k, 0.4, 3) * bump(0.22, 0.8), 0.4), (ring(0.9, 2093, BLADE, 0.26, 3) * np.clip(T(0.9) / 0.05, 0, 1), 0.35, 0.08)), 0.8, 0.3),
    'gunUp': lambda: mix((crack(0.05, 1500, 8000, 0.006, 1), 0.7), (ring(0.12, 1750, (1, 1.6, 2.7), 0.02, 1), 0.4), (crack(0.06, 1000, 6000, 0.008, 2), 0.9, 0.09), (thump(0.08, 200, 110, 0.02), 0.3, 0.09)),
    'guard': lambda: mix((air(0.16, lambda k: 1500 + 900 * k, 0.5, 4) * bump(0.16, 0.5), 0.3), (ring(0.3, 1320, BLADE, 0.06, 4), 0.2, 0.05)),
    **{f'block{i + 1}': lambda i=i: room(mix((ring(0.6, 1180 + 130 * i, BLADE, 0.11, i), 0.8), (crack(0.1, 1500, 9000, 0.01, i), 0.7), (thump(0.2, 180, 80, 0.04), 0.6)), 0.5, 0.25) for i in range(2)},
    'parry': lambda: room(mix((ring(1.5, 1568, BLADE, 0.42, 7), 0.9), (ring(1.2, 2349, (1, 2.01, 3.02), 0.4, 8), 0.35), (crack(0.1, 2500, 14000, 0.012, 3), 1.0), (thump(0.3, 220, 60, 0.07), 0.7)), 1.2, 0.4),
    'perfect': lambda: room(mix((swell(0.18, lambda k: 900 + 5000 * k, 3), 0.3), (notes('D6 G6 B6', 0.035, vel=0.5), 0.8, 0.12), (thump(0.7, 90, 42, 0.2, 1), 0.7, 0.14)), 1.4, 0.5),
    **{f'hit{i + 1}': lambda i=i: blow(i, 0.1) for i in range(4)}, **{f'hitBig{i + 1}': lambda i=i: blow(i + 5, 1.0) for i in range(3)},
    'ko': lambda: room(mix((blow(9, 1.3), 1.1), (thump(0.9, 110, 38, 0.24, 2), 0.8, 0.02), (crack(0.5, 300, 2500, 0.1, 6), 0.5, 0.03)), 1.0, 0.35, 3000),
    'daze': lambda: room(mix((ring(1.6, 392, (1, 2.4, 3.9, 5.4, 7.1), 0.5, 3), 0.9), (crack(0.2, 1500, 9000, 0.02, 7), 0.8), (thump(0.5, 160, 50, 0.12, 2), 0.8)), 1.2, 0.35),
    'hurt': lambda: room(mix((blow(3, 0.8), 0.9), (thump(0.5, 95, 45, 0.16, 2), 0.7)), 0.3, 0.15, 1600),
    # guns
    **{f'pistol{i + 1}': lambda i=i: gun(i, 78, 0.55, 0.8) for i in range(3)}, 'fan': lambda: mix((gun(4, 70, 0.6), 0.9), (gun(5, 74, 0.6), 0.8, 0.045), (gun(6, 66, 0.7), 0.8, 0.09)),
    **{f'rifle{i + 1}': lambda i=i: mix((gun(i + 11, 44, 1.9, 1.9), 1.0), (air(0.7, lambda k: 2600 * 0.2 ** k, 0.6, i) * np.exp(-T(0.7) / 0.2), 0.3, 0.02)) for i in range(2)},
    'reload': lambda: mix((crack(0.05, 1200, 7000, 0.007, 1), 0.8), (air(0.1, lambda k: 2200 + 1500 * k, 0.4, 1), 0.12, 0.05), (ring(0.15, 1480, (1, 1.8, 2.9), 0.025, 2), 0.5, 0.17), (crack(0.06, 900, 6000, 0.01, 3), 1.0, 0.18), (thump(0.08, 190, 100, 0.02), 0.5, 0.18)),
    'scope': lambda: mix((crack(0.03, 2500, 9000, 0.004, 4), 0.5), (air(0.2, lambda k: 800 + 2600 * k, 0.35, 5) * bump(0.2, 0.3), 0.25), (ring(0.2, 2637, (1, 2.0), 0.05, 5), 0.18, 0.06)),
    'marked': lambda: mix((S.musicbox(midi('B6'), 0.3, 0.6), 0.7), (crack(0.02, 3000, 12000, 0.003, 4), 0.4)), 'weak': lambda: room(mix((ring(1.0, 1976, (1, 1.5, 2.0, 3.0), 0.25, 6), 0.8), (crack(0.1, 2000, 12000, 0.012, 5), 0.8), (thump(0.3, 200, 60, 0.07, 2), 0.7)), 0.9, 0.35),
    # moving
    'dash1': lambda: mix((air(0.32, lambda k: 700 + 3300 * np.sin(np.pi * k) ** 2, 0.7, 11) * bump(0.32, 0.3), 0.75), (thump(0.2, 120, 60, 0.05, 1), 0.35)), 'dash2': lambda: mix((air(0.3, lambda k: 900 + 2700 * np.sin(np.pi * k) ** 2, 0.7, 12) * bump(0.3, 0.3), 0.75), (thump(0.2, 130, 62, 0.05, 1), 0.35)),
    'jump': lambda: mix((air(0.2, lambda k: 500 + 900 * k, 0.6, 13) * bump(0.2, 0.3), 0.35), (step(4), 0.6)), 'land': lambda: mix((step(1), 1.0), (thump(0.16, 120, 58, 0.04, 1), 0.6), (step(2), 0.7, 0.03)), **{f'step{i + 1}': lambda i=i: step(i + 20) for i in range(6)},
    # the big moments
    'awaken': lambda: room(mix((swell(0.45, lambda k: 200 + 2600 * k, 21), 0.6), (thump(1.2, 120, 36, 0.32, 2.2), 1.0, 0.42), (S.amp(sum(S.pluck(m, 1.0, 0.9, 2) for m in (40, 47, 52)), 9), 0.4, 0.42), (ring(1.2, 1175, BLADE, 0.4, 4), 0.35, 0.42)), 1.4, 0.35),
    'breathIn': lambda: room(mix((air(0.75, lambda k: 900 + 1500 * k, 0.45, 31) * bump(0.75, 0.75), 0.35), (thump(0.3, 70, 48, 0.09, 1), 0.7, 0.62), (S.choir(67, 0.7, 0.4), 0.5, 0.2)), 1.6, 0.5, 2600), 'breathOut': lambda: room(air(0.6, lambda k: 1900 - 1100 * k, 0.45, 32) * bump(0.6, 0.2) * 0.3, 0.8, 0.3), 'heart': lambda: mix((thump(0.2, 72, 46, 0.06, 1.2), 0.9), (thump(0.2, 62, 42, 0.05, 1), 0.6, 0.17)),
    'call': lambda: room(mix((notes('E6 B6 F#7', 0.07, vel=0.5), 0.8), (np.sin(2 * np.pi * 988 * T(0.5)) * env(int(0.5 * SR), 0.01, 0.3) * (np.sin(2 * np.pi * 14 * T(0.5)) > 0), 0.1), (swell(0.4, lambda k: 600 + 1200 * k, 7), 0.25)), 1.2, 0.4), 'orbit': orbit,
    'ult': lambda: room(mix((swell(0.3, lambda k: 400 + 5200 * k, 8), 0.8), (slash(12, 0.4, 700, 6000, 0.4), 1.1, 0.24), (thump(0.9, 160, 38, 0.24, 2.4), 0.9, 0.3), (ring(1.4, 1760, BLADE, 0.4, 2), 0.4, 0.3)), 1.3, 0.4), 'ultEnd': lambda: room(mix((blow(11, 1.4), 1.0), (orbit()[int(0.42 * SR):], 0.8), (ring(1.6, 1318, BLADE, 0.5, 9), 0.5)), 1.2, 0.3),
    'crew': lambda: room(mix((S.amp(sum(S.pluck(m, 0.9, 0.95, 2) for m in (40, 47, 52)), 10), 0.7), (S.snare(1, 1), 0.6), (S.kick(1), 0.8), (S.crash(0.8), 0.6), (S.amp(sum(S.pluck(m, 0.9, 0.95, 3) for m in (43, 50, 55)), 10), 0.7, 0.18), (S.kick(1), 0.8, 0.18)), 0.8, 0.25),
    # cars and people
    **{f'crash{i + 1}': lambda i=i: room(mix((thump(0.5, 130, 42, 0.12, 2.2), 0.9), (crack(0.6, 300, 3500, 0.09, i + 41), 0.9), (ring(0.8, 340 + 90 * i, (1, 1.37, 2.11, 2.76, 3.9, 5.2, 7.3), 0.14, i), 0.55), (sum(np.r_[np.zeros(int(d * SR)), ring(0.4, f, (1, 1.6, 2.3), 0.05, 1), np.zeros(int((0.35 - d) * SR))] for d, f in ((0.08, 4100), (0.16, 5300), (0.27, 3700), (0.33, 6100))), 0.16)), 0.8, 0.3) for i in range(3)}, **{f'yelp{i + 1}': lambda i=i: yelp(i) for i in range(4)},
    # menus: small notes of the title's key
    'uiMove': lambda: mix((S.musicbox(midi('D6'), 0.2, 0.4) * np.exp(-T(2.6) / 0.09), 0.6), (crack(0.02, 2500, 9000, 0.003, 2), 0.25)), 'uiOk': lambda: room(mix((notes('G5 D6', 0.055, vel=0.55), 0.8), (crack(0.02, 2000, 9000, 0.003, 3), 0.25)) * np.exp(-T(2.6 + 0.055)[:int(2.6 * SR) + int(0.055 * SR)] / 0.35), 0.8, 0.3), 'uiBack': lambda: room(notes('D6 G5', 0.055, vel=0.45) * np.exp(-T(2.6 + 0.055)[:int(2.6 * SR) + int(0.055 * SR)] / 0.25), 0.6, 0.25), 'uiOpen': lambda: room(mix((notes('G5 B5 D6 F#6', 0.04, vel=0.45), 0.7), (air(0.25, lambda k: 1500 + 2500 * k, 0.5, 2) * bump(0.25, 0.4), 0.15)), 1.0, 0.35),
    'coin': lambda: room(notes('B6 E7', 0.07, vel=0.6) * np.exp(-np.arange(int(2.6 * SR) + int(0.07 * SR)) / SR / 0.3), 0.7, 0.3), 'goal': lambda: room(mix((notes('G5 B5 D6 G6', 0.09, vel=0.65), 0.9), (sum(S.strings(m, 0.9, 0.5) for m in (55, 62, 71)), 0.6, 0.27), (sum(S.piano(m, 1.0, 0.7) for m in (43, 55, 62, 67, 71)), 0.5, 0.27)), 1.6, 0.4), 'bad': lambda: room(notes('F5 E5', 0.09, S.epiano, 0.6, -12, 0.25), 0.4, 0.2),
    'door': lambda: room(notes('B5 G5', 0.34, S.musicbox, 0.7), 1.0, 0.3), 'doorClose': lambda: room(notes('A5 F5 A5 F5 A5 F5', 0.19, S.epiano, 0.6, 0, 0.15), 0.6, 0.25), 'next': lambda: room(notes('G5 B5 D6 G6', 0.17, S.musicbox, 0.7), 1.4, 0.4), 'clack': lambda: mix((thump(0.12, 170, 82, 0.025), 0.7), (crack(0.08, 300, 2200, 0.012, 2), 0.7), (thump(0.12, 160, 78, 0.022), 0.6, 0.085), (crack(0.08, 300, 2200, 0.012, 3), 0.6, 0.085)), 'bellHi': lambda: ring(0.6, 1480, (1, 2.0, 2.76, 5.4), 0.16, 2), 'bellLo': lambda: ring(0.6, 1318, (1, 2.0, 2.76, 5.4), 0.16, 3),
}
LEVEL = {'step': 0.16, 'ui': 0.3, 'marked': 0.4, 'scope': 0.35, 'guard': 0.4, 'slash': 0.5, 'scythe': 0.55, 'draw': 0.4, 'gunUp': 0.45, 'reload': 0.45, 'jump': 0.35, 'land': 0.4, 'coin': 0.4, 'bad': 0.35, 'breathOut': 0.35, 'yelp': 0.45, 'clack': 0.5, 'bell': 0.4, 'door': 0.4, 'next': 0.4, 'dash': 0.55, 'heart': 0.6}


# ------------------------------------------------------------------ what goes on: each comes round without a seam
def around(sec, curve, seed=0):
    """noise that is its own beginning again: made as a spectrum"""
    n = int(sec * SR); f = np.fft.rfftfreq(n, 1 / SR); r = np.random.RandomState(seed); return np.fft.irfft(np.sqrt(n) * curve(f) * (r.randn(len(f)) + 1j * r.randn(len(f))) / 1.41, n)


def circ(x, curve): n = len(x); return np.fft.irfft(np.fft.rfft(x) * curve(np.fft.rfftfreq(n, 1 / SR)), n)
def wrap(n, at, y, x): idx = (at + np.arange(len(y))) % n; np.add.at(x, idx, y)


def motor(rpm, cyl=4, seed=1, rough=0.12, pipe=(95, 210, 430), bright=2600):
    """a four-stroke engine at one speed: each cylinder's bang down the exhaust, no two quite the same, and the mechanism"""
    cyc = 120 / rpm; k = max(6, int(round(1.6 / cyc))); n = int(round(k * cyc * SR)); r = np.random.RandomState(seed); x, z = np.zeros(n), np.zeros(n); each = 1 + 0.16 * r.randn(cyl); w = int(min(0.5 * cyc / cyl, 0.006) * SR) + 8; p = np.sin(np.linspace(0, np.pi, w)) ** 2; p = p - 0.55 * np.r_[np.zeros(w // 2), p[:w - w // 2]]
    for c in range(k):
        for j in range(cyl): at = int(((c + j / cyl) / k + 0.0006 * r.randn() * rough) * n) % n; a = each[j] * (1 + rough * r.randn()); wrap(n, at, p * a, x); wrap(n, at, r.randn(w * 2) * np.exp(-np.arange(w * 2) / (w * 0.5)) * a, z)
    y = circ(x * 3 + z * 0.22, chain(lambda f: 0.35 + sum(g / (1 + ((f - q) / (q * 0.22)) ** 2) for q, g in zip(pipe, (1.5, 1.3, 0.9))), lp(bright), hp(38))); y = np.tanh(y / np.std(y) * 0.8)
    mech = circ(around(n / SR + 1e-9, chain(hp(1800), lp(7000)), seed)[:n], lambda f: np.ones_like(f)) * (0.6 + 0.4 * np.sin(2 * np.pi * np.arange(n) / n * k * cyl)); return y + mech / np.std(mech) * 0.05


def drops(sec, count, seed, lo, hi):
    n = int(sec * SR); x = np.zeros(n); r = np.random.RandomState(seed)
    for _ in range(count): f = lo * (hi / lo) ** r.rand(); t = np.arange(int(0.03 * SR)) / SR; wrap(n, r.randint(n), np.sin(2 * np.pi * f * t * (1 + 4 * t)) * np.exp(-t / (0.003 + 0.004 * r.rand())) * r.rand() ** 2, x)
    return x


def murmur(sec=6.0):
    """people talking, none of it words"""
    n = int(sec * SR); x = np.zeros(n); r = np.random.RandomState(3)
    for v in range(26):
        f0 = r.choice([105, 125, 190, 220]) * (1 + 0.1 * r.randn()); at = r.randint(n)
        for _ in range(r.randint(3, 8)):
            d = 0.09 + 0.13 * r.rand(); t = T(d); f = f0 * (1 + 0.12 * r.randn()) * (1 - 0.6 * t); F1, F2 = r.choice([350, 500, 700, 600]), r.choice([900, 1300, 1800, 2200]); s = S.saw(np.cumsum(f) / SR, f / SR)
            s = fft_eq(s, chain(lambda q: 0.02 + np.exp(-(np.log2(np.maximum(q, 1) / F1) / 0.25) ** 2) + 0.5 * np.exp(-(np.log2(np.maximum(q, 1) / F2) / 0.2) ** 2), lp(2600))); wrap(n, at, s * env(len(s), 0.025, 0.05) * (0.3 + 0.7 * r.rand()) ** 2, x); at = (at + int((d + 0.03 * r.rand()) * SR)) % n
    ir = np.r_[S.hall(1.2, 1800)[0], np.zeros(n)][:n]; w = np.fft.irfft(np.fft.rfft(x) * np.fft.rfft(ir), n); return x * 0.45 + w


def lfo(n, turns, depth, ph=0): return 1 + depth * np.sin(2 * np.pi * turns * np.arange(n) / n + ph)


def siren():
    n = int(4.0 * SR); t = np.arange(n) / n; k = 0.5 - 0.5 * np.cos(2 * np.pi * t); f = 620 * 2.1 ** (k ** 0.8); ph = np.cumsum(f) / SR; ph *= round(ph[-1]) / ph[-1]; y = np.tanh(2.2 * np.sin(2 * np.pi * ph)) + 0.35 * np.sin(4 * np.pi * ph); return circ(y, chain(hp(500), lp(3200), peak(1500, 1.8, 0.4)))


def rotor():
    n = int(2.0 * SR); x = np.zeros(n)
    for i in range(22): b = crack(0.09, 40, 700, 0.02, i % 3) * 1.0 + thump(0.09, 95, 60, 0.022); wrap(n, int(i * n / 22), b * (1 if i % 2 else 0.8), x)
    return x + around(2.0, chain(hp(200), lp(1500)), 4) * 0.06 + np.sin(2 * np.pi * 212 * 2 * np.arange(n) / SR) * 0.03


LOOPS = {'car0': lambda: motor(900, 4, 1, 0.2), 'car1': lambda: motor(2200, 4, 2, 0.12), 'car2': lambda: motor(4200, 4, 3, 0.09, bright=3600), 'car3': lambda: motor(6400, 4, 4, 0.07, bright=4800),
         'bike0': lambda: motor(1200, 2, 5, 0.22, (120, 300, 640)), 'bike1': lambda: motor(3800, 2, 6, 0.12, (120, 300, 640), 3800), 'bike2': lambda: motor(8200, 2, 7, 0.08, (120, 300, 640), 5600),
         'tyres': lambda: (lambda n: circ(sum(np.sin(2 * np.pi * round(f * 2) / 2 * np.arange(n) / SR + 2.2 * np.sin(2 * np.pi * m * np.arange(n) / n)) * a for f, m, a in ((980, 7, 1), (1235, 9, 0.7), (1660, 5, 0.4))) + around(2.0, chain(hp(700), lp(4200)), 5) * 1.4, chain(hp(500), lp(4200))))(int(2.0 * SR)),
         'rain': lambda: around(5.0, chain(hp(1500, 1), lp(9000, 1)), 1) * 0.5 + drops(5.0, 2600, 2, 1400, 7000) * 1.3 + drops(5.0, 260, 4, 500, 1500) * 1.6, 'city': lambda: around(8.0, lambda f: 1 / (1 + (f / 130) ** 1.5) * (f > 30), 3) * lfo(int(8 * SR), 2, 0.3) + around(8.0, chain(hp(300), lp(1200)), 5) * 0.03 * lfo(int(8 * SR), 3, 0.5, 1),
         'crowd': murmur, 'wind': lambda: around(6.0, lambda f: np.exp(-(np.log2(np.maximum(f, 1) / 380) / 0.9) ** 2), 8) * lfo(int(6 * SR), 2, 0.35) + around(6.0, lambda f: np.exp(-(np.log2(np.maximum(f, 1) / 950) / 0.25) ** 2), 9) * 0.4 * lfo(int(6 * SR), 3, 0.7, 2), 'sea': lambda: around(6.0, lambda f: 1 / (1 + (f / 300) ** 1.1) * (f > 40), 10), 'foam': lambda: around(5.0, chain(hp(900, 1), lp(6500, 1)), 11) + drops(5.0, 1800, 12, 1500, 6000) * 0.8,
         'train': lambda: around(4.0, chain(hp(35), lp(170)), 13) * lfo(int(4 * SR), 5, 0.2) + around(4.0, chain(hp(400), lp(1600)), 14) * 0.05, 'whine': lambda: (lambda t: sum(a * np.sin(2 * np.pi * f * t + 0.3 * np.sin(2 * np.pi * 6 * t)) for f, a in ((400, 1), (800, 0.5), (1200, 0.35), (2000, 0.15), (2400, 0.1))))(T(1.0)), 'siren': siren, 'rotor': rotor}


def lay(made, path, gap, wrap_=0.0):
    where, parts, at = {}, [], 0.0
    for name, y in made:
        L = len(y) / SR
        if wrap_: w = int(wrap_ * SR); y = np.r_[y[-w:], y, y[:w]]                       # (a little of the other end each side: the loop's joint falls inside the sound)
        where[name] = [round(at + wrap_, 5), round(L, 5)]; y = np.r_[y, np.zeros(int(gap * SR))]; parts.append(y); at += len(y) / SR
    save(path, np.concatenate(parts)[None], ['-c:a', 'flac', '-sample_fmt', 's16', '-compression_level', '12', '-map_metadata', '-1']); return where


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); shots = []
    for name, fn in SHOTS.items():
        y = fn(); y = y - np.mean(y); e = np.abs(y); last = np.nonzero(e > e.max() * 0.004)[0][-1]; y = y[:last + 1]; f = min(len(y), int(0.05 * SR)); y[-f:] *= np.linspace(1, 0, f); g = next((v for k, v in LEVEL.items() if name.startswith(k)), 0.8); shots.append((name, y / np.abs(y).max() * g))
    loops = [(n, (lambda y: y / np.std(y) * 0.16)(fn())) for n, fn in LOOPS.items()]; loops = [(n, np.clip(y, -0.95, 0.95)) for n, y in loops]
    J = {'shots': lay(shots, os.path.join(OUT, 'shots.flac'), 0.03), 'loops': lay(loops, os.path.join(OUT, 'loops.flac'), 0.03, 0.05)}
    json.dump(J, open(os.path.join(OUT, 'sounds.json'), 'w', newline='\n'), separators=(',', ':'))
    for n, y in shots: P = np.abs(np.fft.rfft(y)) ** 2; f = np.fft.rfftfreq(len(y), 1 / SR); print('%-10s %5.2f s  peak at %4.0f ms  middle %5.0f Hz' % (n, len(y) / SR, np.argmax(np.abs(y)) / SR * 1000, (P * f).sum() / P.sum()))
    for n, y in loops: d = np.abs(np.diff(y)); print('%-7s %5.2f s  seam %.2f of its usual step, peak %.2f' % (n, len(y) / SR, abs(y[0] - y[-1]) / np.percentile(d, 99.5), np.abs(y).max()))
    print(sum(os.path.getsize(os.path.join(OUT, f)) for f in ('shots.flac', 'loops.flac')) / 1e6, 'MB')
