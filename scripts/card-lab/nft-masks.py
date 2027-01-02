# Where the foil of a holographic card shines, for every frame of its loop: <id>-h.webp knows the first one only, and where a tail has
# moved on it would leave a hole of its shape. Ember's is reckoned from the brightness of each frame, as ember.js mask() does it. The
# others' goes along with what moves (optical flow from each frame back to the first), and that movement is evened out over the
# picture and over time, round the loop: a guess that is off for a single frame would be seen as a flicker.
# sheet.png: forty of them, eight in a row, for the game to lay over a card that is moving (ui/mythics.js)
#   python3 nft-masks.py mask.webp loop.mp4 outdir [light]        (pip install opencv-python-headless)
import sys, cv2, numpy as np
mask, loop, out = sys.argv[1:4]; N = 400; v = cv2.VideoCapture(loop); F = []
while True:
    ok, f = v.read()
    if not ok: break
    F.append(f)
def even(A, s):  # a little of the frames before and after, and the last is before the first
    r = int(3 * s); k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); return sum(w * np.roll(A, j, 0) for w, j in zip(k / k.sum(), range(-r, r + 1)))
if 'light' in sys.argv[4:]:
    L = np.array([cv2.GaussianBlur(cv2.resize(f, (480, 480), interpolation=cv2.INTER_AREA), (0, 0), 3).astype(np.float32).mean(2) / 255 for f in F])
    M = even(255 * (0.9 - 0.7 * np.clip((L - 0.28) / 0.2, 0, 1)), 1)
else:
    m = cv2.imread(mask, cv2.IMREAD_UNCHANGED); m = m[..., 3] if m.ndim == 3 and m.shape[2] == 4 else cv2.cvtColor(m, cv2.COLOR_BGR2GRAY); m = cv2.resize(m, (N, N), interpolation=cv2.INTER_AREA).astype(np.float32)
    G = [cv2.cvtColor(cv2.resize(f, (N, N), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY) for f in F]; flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    D = even(np.array([cv2.GaussianBlur(flow.calc(g, G[0], None), (0, 0), 2.5) for g in G]), 2); X, Y = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32))
    M = even(np.array([cv2.GaussianBlur(cv2.remap(m, X + d[..., 0].astype(np.float32), Y + d[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), (0, 0), 1.2) for d in D]), 1)
for i, w in enumerate(M): cv2.imwrite(f'{out}/{i + 1:03d}.png', np.dstack([np.full((*w.shape, 3), 255, np.uint8), np.clip(w, 0, 255).astype(np.uint8)]))
T = [cv2.resize(M[i], (200, 200), interpolation=cv2.INTER_AREA) for i in range(1, len(M), 3)]; w = np.vstack([np.hstack(T[k:k + 8]) for k in range(0, 40, 8)])
cv2.imwrite(f'{out}/sheet.png', np.dstack([np.zeros((*w.shape, 3), np.uint8), np.clip(w, 0, 255).astype(np.uint8)]))
