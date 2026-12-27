"""what a finished song sounds like, in numbers: its balance from bass to air, its shape over time, its width.
python listen.py [name ...]"""
import sys, subprocess, glob, os
import numpy as np
from songs import OUT, loudness
from synth import SR
print('%-10s %-38s %5s  %s' % ('', 'share dB: <120 -400 -1.5k -5k  >5k', 'mono', 'loudness every tenth of the song (LUFS)'))
for p in sorted(glob.glob(os.path.join(OUT, '*.mp3'))):
    n = os.path.basename(p)[:-4]
    if sys.argv[1:] and n not in sys.argv[1:]: continue
    x = np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', p, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True).stdout, '<f4').reshape(-1, 2).T
    P = np.abs(np.fft.rfft(x.mean(0))) ** 2; f = np.fft.rfftfreq(x.shape[1], 1 / SR); E = [P[(f >= a) & (f < b)].sum() for a, b in ((20, 120), (120, 400), (400, 1500), (1500, 5000), (5000, 16000))]
    k = x.shape[1] // 10; cor = np.corrcoef(x)[0, 1]
    print('%-10s %-38s %5.2f  %s  %.1fMB' % (n, ' '.join('%6.1f' % (10 * np.log10(e / sum(E))) for e in E), cor, ' '.join('%.0f' % loudness(x[:, i * k:(i + 1) * k]) for i in range(10)), os.path.getsize(p) / 1e6))
