# Where the foil of a holographic card shines, for every frame of its loop: <id>-h.webp knows the first one only, and where a tail has
# moved on it would leave a hole of its shape. So the mask goes along with what moves (optical flow from each frame back to the first).
#   python3 nft-masks.py mask.webp loop.mp4 outdir        (pip install opencv-python-headless)
import sys, cv2, numpy as np
mask, loop, out = sys.argv[1:]; N = 400
m = cv2.imread(mask, cv2.IMREAD_UNCHANGED); m = m[..., 3] if m.ndim == 3 and m.shape[2] == 4 else cv2.cvtColor(m, cv2.COLOR_BGR2GRAY); m = cv2.resize(m, (N, N), interpolation=cv2.INTER_AREA)
X, Y = np.meshgrid(np.arange(N, dtype=np.float32), np.arange(N, dtype=np.float32)); flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); v = cv2.VideoCapture(loop); first, i = None, 0
while True:
    ok, f = v.read()
    if not ok: break
    g = cv2.cvtColor(cv2.resize(f, (N, N), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY); i += 1
    if first is None: first = g
    d = flow.calc(g, first, None); w = cv2.GaussianBlur(cv2.remap(m, X + d[..., 0], Y + d[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), (0, 0), 0.8)
    cv2.imwrite(f'{out}/{i:03d}.png', np.dstack([np.full((N, N, 3), 255, np.uint8), w]))
