"""is each instrument in tune, clean and as loud as it should be? (nobody can hear a test run, so it is measured)"""
import numpy as np, sys
from synth import *


def pitch(y, f0):
    s = y[int(0.08 * SR):int(0.08 * SR) + 32768]; s = np.r_[s, np.zeros(max(0, 32768 - len(s)))] * np.hanning(32768); S = np.abs(np.fft.rfft(s, 1 << 19)); f = np.fft.rfftfreq(1 << 19, 1 / SR)
    w = (f > f0 * 0.94) & (f < f0 * 1.06); return 1200 * np.log2(f[w][np.argmax(S[w])] / f0)


bad = 0
for name, fn, notes in (('piano', piano, (36, 60, 84)), ('musicbox', musicbox, (72, 91)), ('epiano', epiano, (48, 72)), ('strings', strings, (43, 60, 79)), ('choir', choir, (55, 72)), ('sax', sax, (53, 70)), ('whistle', whistle, (79, 88)), ('pad', pad, (48, 67)), ('pluck', pluck, (40, 52, 64, 76)), ('bass', bass, (28, 40)), ('upright', upright, (31, 43))):
    for m in notes:
        y = fn(m, 1.2, 0.7); c = pitch(y, hz(m)); S = np.abs(np.fft.rfft(y)) ** 2; f = np.fft.rfftfreq(len(y), 1 / SR)
        ok = abs(c) < 12 and np.isfinite(y).all() and abs(y).max() < 1; bad += not ok
        print(f"{name:9}{m:4} off {c:6.1f} cents  peak {abs(y).max():.2f}  rms {np.sqrt(np.mean(y[:SR] ** 2)):.3f}  bright {np.sum(f * S) / S.sum():6.0f} Hz {'' if ok else '  <<<'}")
for name, y in (('kick', kick()), ('snare', snare()), ('hat', hat()), ('open', hat(1, 0, 1)), ('crash', crash()), ('ride', crash(1, 0, True)), ('tom', tom()), ('clap', clap()), ('punk', amp(sum(pluck(m, 1.5, 0.9, 2) for m in (40, 47, 52))))):
    print(f"{name:9} peak {abs(y).max():.2f} rms {np.sqrt(np.mean(y ** 2)):.3f}"); bad += not (np.isfinite(y).all() and abs(y).max() < 1.05)
sys.exit(bad)
