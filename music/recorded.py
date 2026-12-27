"""THE SAME INSTRUMENTS AS synth.py, but played by people: recordings of a real piano, strings, guitars, bass, saxophone and drums, all CC0
(README.md says where to get them). A note is the nearest recorded one, a semitone or two away at most, at the force it was played with."""
import glob, os, re, subprocess
from functools import lru_cache
import numpy as np
from synth import *                                  # (the room, the filters, the amps, and the shaker and handclaps)
from synth import SR, NAMES, env, fft_eq, chain, hp, lp, peak, glide, hz

HOME = os.environ.get('INSTRUMENTS') or 'D:/TAMAMO/game-assets/instruments'
P = lambda *a: os.path.join(HOME, *a)


def pitch(n, shift):
    m = re.match(r'([a-g])([#b]?)(-?\d)$', n.lower()); return NAMES[m[1].upper()] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12 * (int(m[3]) + 1) + shift


def bank(folder, pat, shift, layers):
    """-> {layer: {pitch: [files]}}. Each set counts its octaves its own way: shift puts them right"""
    out = {}
    for f in sorted(os.listdir(P(folder))):
        m = re.match(pat, f)
        if m: out.setdefault(layers.index(m['v']), {}).setdefault(shift(m['n']) if callable(shift) else pitch(m['n'], shift), []).append(P(folder, f))
    assert out, folder; return out


@lru_cache(None)
def banks(name):
    return {
        'piano': lambda: bank('orchestra/Keys/Upright Piano', r'Player_dyn(?P<v>\d)_rr\d_(?P<n>\d+)\.wav', lambda n: 21 + 2 * int(n), ['1', '2', '3']),
        'violins': lambda: bank('orchestra/Strings/Violin Section/susVib', r'VlnEns_susVib_(?P<n>[A-G]#?\d)_v(?P<v>\d)', 12, ['1', '2']),
        'vshort': lambda: bank('orchestra/Strings/Violin Section/Spic', r'VlnEns_Spic_(?P<n>[A-G]#?\d)_v(?P<v>\d)', 12, ['1', '2']),
        'cellos': lambda: bank('orchestra/Strings/Cello Section/susvib', r'susvib_(?P<n>[A-G]#?\d)_v(?P<v>\d)', 12, ['1', '2', '3']),
        'cshort': lambda: bank('orchestra/Strings/Cello Section/spic', r'spic_(?P<n>[A-G]#?\d)_v(?P<v>\d)', 12, ['1', '2']),
        'green': lambda: bank('guitars/Samples/green/ord', r'twang_(?P<n>[a-g]b?\d)_(?P<v>p|mf|f)_', -12, ['p', 'mf', 'f']),
        'black': lambda: bank('guitars/Samples/black/ord', r'twang_(?P<n>[a-g]b?\d)_(?P<v>p|mf|f)_', -12, ['p', 'mf', 'f']),
        'martin': lambda: bank('martin/Discord GM/Melodic/026-Acoustic Guitar (steel)', r'MartinGM2_(?P<n>\d+)_.*_(?P<v>1)\.wav', int, ['1']),
        'shiny': lambda: bank('shiny/Samples/acoustic', r'(?P<n>[a-g]b?\d)_vl(?P<v>\d)_rr\d', 0, ['1', '2', '3', '4']),
        'bass': lambda: bank('bass/sustain', r'(?P<n>[a-g]b?\d)_(?P<v>pp|p|f|ff)_', -12, ['pp', 'p', 'f', 'ff']),
        'sax': lambda: bank('sax/Samples/alto', r'(?P<n>[a-g]b?\d)_(?P<v>p|f)_rr\d_cnd', 12, ['p', 'f']),
    }[name]()


@lru_cache(400)
def load(path):
    y = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, '<f4').astype(float)
    assert len(y) > 1000, path; return y


def start(y, at=0.02):
    """where the sound begins"""
    b = 64; e = np.abs(y[:len(y) // b * b]).reshape(-1, b).max(1); return max(0, int(np.argmax(e > e.max() * at)) * b - 64)


def at(y, pos):
    """read between the samples (cubic)"""
    i = pos.astype(int); f = pos - i; i = np.clip(i, 1, len(y) - 3); a, b, c, d = y[i - 1], y[i], y[i + 1], y[i + 2]
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


@lru_cache(None)
def body(path, long):
    """how loud a recording is: its first half second, or for a bowed or blown note its middle"""
    y = load(path); s = start(y); s += int((1.0 if long else 0) * SR); return float(np.sqrt(np.mean(y[s:s + int((1.5 if long else 0.5) * SR)] ** 2))) + 1e-6


@lru_cache(None)
def off(path, m):
    """how far a recording is from its note, in semitones: strings are not always in tune"""
    y = load(path); s = y[start(y) + int(0.25 * SR):][:32768]; F = np.fft.rfftfreq(1 << 19, 1 / SR); A = np.abs(np.fft.rfft(s * np.hanning(len(s)), 1 << 19)); c = t = 0.0
    for k in (1, 2, 3): w = (F > k * hz(m - 0.7)) & (F < k * hz(m + 0.7)); i = np.argmax(A[w]); a = A[w][i]; c += a * 12 * np.log2(F[w][i] / k / hz(m)); t += a
    return float(c / t)


def play(name, m, dur, vel, seed, level, att=0.0, rel=0.15, long=False, skip=0.0, bend=None, alt=False):
    B = banks(name); v = max(B) if vel >= 1 else int(vel * (max(B) + 1)); v = min(B, key=lambda k: abs(k - v)); near = min(B[v], key=lambda p: (abs(p - m), p)); takes = B[v][near]
    if alt and seed % 2: takes = B[v][min((p for p in B[v] if p != near and abs(p - m) <= 3), key=lambda p: abs(p - m), default=near)]; near = next(p for p in B[v] if B[v][p] is takes)   # (one take of each note: every other time, its neighbour)
    path = takes[seed % len(takes)]; y = load(path); s = start(y, 0.12 if long else 0.02) + int(skip * SR); n = int((dur + rel) * SR); k = 2 ** ((m - near - (0 if name == 'piano' else off(path, near))) / 12)
    step = k * (bend(n) if bend else np.ones(n)); pos = s + np.r_[0, np.cumsum(step)[:-1]]; pos = pos[pos < len(y) - 4]; n = len(pos)
    if n < 64: return np.zeros(64)
    return at(y, pos) / body(path, long) * level * env(n, max(att, 0.0008), min(rel, n / SR))


# ------------------------------------------------------------------ keys and bows
def piano(m, dur, vel=0.7, seed=0, soft=0.0):
    y = play('piano', m, dur, vel * (1 - 0.35 * soft), seed, 0.24 * vel ** 1.2 * min(1.45, 2 ** ((55 - m) / 20)), rel=0.35)
    return fft_eq(y, chain(hp(35), lp(3200 + 12000 * vel * (1 - 0.6 * soft), 1)))


def strings(m, dur, vel=0.6, seed=0, short=False, n_voices=9):
    """violins on top, cellos below, and both where they meet"""
    if short: return play('vshort' if m >= 57 else 'cshort', m, max(dur, 0.35), vel, seed, 0.17 * vel, rel=0.2)
    hi = np.clip((m - 52) / 10, 0, 1) if m >= 55 else 0.0; out = np.zeros(int((dur + 0.45) * SR))
    for name, w in (('violins', hi), ('cellos', 1 - hi)):
        if w > 0.02: y = play(name, m, dur, vel, seed, 0.13 * vel * w ** 0.5, att=0.05 + 0.18 * (1 - vel) * min(1, dur), rel=0.45, long=True, skip=0.12); out[:len(y)] += y
    return out


def violins(m, dur, vel=0.6, seed=0):
    """the violins by themselves, for a line: the bow is heard to start each note"""
    return play('violins', m, dur, vel, seed, 0.15 * vel ** 0.8, att=0.02 + 0.07 * (1 - vel), rel=0.28, long=True, skip=0.03)


# ------------------------------------------------------------------ necks and reeds
def pluck(m, dur, vel=0.7, seed=0, mute=0.0, bright=0.6, pick=0.13, release=0.09):
    """an electric guitar, straight from its lead; the palm on the bridge takes the top off and stops it ringing"""
    y = play('green' if pick < 0.12 or pick == 0.13 else 'black', m, dur, vel, seed, 0.085 * vel, rel=release)
    if mute: t = np.arange(len(y)) / SR; y = fft_eq(y, lp(5200 - 4200 * mute, 1)) * np.exp(-t / (0.9 - 0.95 * mute if mute < 0.85 else 0.09)) * (1 + 0.5 * mute)
    return y


def steel(m, dur, vel=0.7, seed=0):
    """a steel-string acoustic, a Martin dreadnought; struck harder it is brighter"""
    return fft_eq(play('martin', m, dur, vel, seed, 0.1 * vel, rel=0.16, alt=True), chain(hp(70), lp(3000 + 11000 * vel, 1)))


def archtop(m, dur, vel=0.7, seed=0):
    """a hollow jazz guitar, by a microphone in front of it"""
    return fft_eq(play('shiny', m, dur, vel, seed, 0.1 * vel, rel=0.18), chain(hp(80), lp(12000)))


def bass(m, dur, vel=0.8, seed=0): return fft_eq(np.tanh(play('bass', m, dur, vel, seed, 0.17 * vel, rel=0.06) * 1.6), chain(hp(32), lp(4500), peak(90, 1.25, 0.6))) * 0.72
def upright(m, dur, vel=0.7, seed=0): return fft_eq(play('bass', m, dur, vel * 0.5, seed, 0.13 * vel, att=0.008, rel=0.09), chain(hp(35), lp(900, 1)))


def sax(m, dur, vel=0.7, seed=0, frm=None):
    def bend(n): t = np.arange(n) / SR; v = glide(1.0, n, vib=0.006, rate=5.0, onset=0.4, seed=seed + m); return v * (2 ** ((frm - m) / 12 * np.exp(-t / 0.025)) if frm else 1)
    return play('sax', m, dur, vel, seed, 0.145 * vel, att=0.02 if frm is None else 0.03, rel=0.1, long=True, skip=0 if frm is None else 0.08, bend=bend)


# ------------------------------------------------------------------ drums: the close microphone and the pair overhead
@lru_cache(None)
def drum(path, stem, mics, cut):
    """-> a force 0.. n: takes of each, mixed from its microphones"""
    out = {}
    for f in sorted(glob.glob(P('drums/Samples', path, mics[0][0], '*.flac'))):
        m = re.search(r'_vl(\d+)_rr\d', f); y = np.zeros(int(cut * SR))
        for mic, g in mics: z = load(P('drums/Samples', path, mic, os.path.basename(f)))[:len(y)]; y[:len(z)] += z * g
        y *= env(len(y), 0.0003, cut * 0.35); out.setdefault(int(m[1]), []).append(y[max(0, start(y, 0.03)):])
    assert out, path; return [out[k] for k in sorted(out)]


@lru_cache(None)
def top(path, stem, mics, cut): return float(np.mean([np.abs(y).max() for y in drum(path, stem, mics, cut)[-1]]))


def strike(path, mics, cut, v, seed, level, stem='', drive=2.2):
    D = drum(path, stem, mics, cut); i = int(np.clip(round(v * (len(D) - 1)), 0, len(D) - 1)); y = D[i][seed % len(D[i])]
    return np.tanh(y / (np.abs(y).max() + 1e-6) * drive) / np.tanh(drive) * level * v ** 1.1                       # (pressed a little, as a drum bus is)


def kick(v=1.0, seed=0, deep=0.0): return fft_eq(strike('kick_24/kick', (('kick', 1.0), ('oh', 0.5)), 0.6, v, seed, 1.12), chain(hp(35), peak(62, 1.5, 0.5), peak(330, 0.6, 0.6), peak(3600, 1.6, 0.6)))
def snare(v=1.0, seed=0, brush=False):
    if brush: return strike('snare_14/brush', (('top', 1.0), ('oh', 0.6)), 0.5, v, seed, 0.2)
    return fft_eq(strike('snare_14/rimshot' if v > 0.9 else 'snare_14/center', (('top', 1.0), ('btm', 0.5), ('oh', 0.8)), 0.6, v, seed, 1.0), chain(hp(110), peak(200, 1.3, 0.4), peak(5000, 1.3, 0.7)))
def hat(v=1.0, seed=0, open_=0.0): return fft_eq(strike('hihat_14/ho' if open_ > 0.3 else 'hihat_14/cl', (('cl', 1.0), ('oh', 0.5)), 0.9 if open_ > 0.3 else 0.3, v, seed, 0.18), chain(hp(350), peak(9000, 1.4, 0.7)))
def crash(v=1.0, seed=0, ride=False): return fft_eq(strike('ride_22/rd' if ride else 'crash_17/cr', (('cl', 0.7), ('oh', 1.0)), 1.6 if ride else 3.2, v, seed, 0.17 if ride else 0.28), chain(hp(250), peak(9000, 1.4, 0.7)))
def tom(v=1.0, seed=0, f=110): return strike('tom_14/center' if f > 110 else 'tom_18/center', (('cl', 1.0), ('oh', 0.6)), 1.0, v, seed, 0.9)


# ------------------------------------------------------------------ parts once given to a choir, a music box, an electric piano, a whistle and a synthesizer
def choir(m, dur, vel=0.5, seed=0, vowel='ah'): return strings(m, dur, vel * 0.8, seed + 1)
def pad(m, dur, vel=0.5, seed=0): return strings(m, dur, vel * 0.7, seed + 2)
def musicbox(m, dur, vel=0.6, seed=0): return piano(min(m, 98), max(dur, 1.5), vel * 0.8, seed, soft=0.3) * 3.2
def epiano(m, dur, vel=0.6, seed=0): return piano(m, dur, vel, seed, soft=0.6)
def whistle(m, dur, vel=0.6, seed=0): return pluck(m, dur, vel, seed, pick=0.08) * 2.2
