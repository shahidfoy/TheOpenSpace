# WHAT IS PAINTED: skies, cloud, hills, flame, as pictures with light of their own (linear, rows from the bottom up)
from kit import *; from kit import _h
import hashlib, tempfile
def kept(f):  # what takes long to paint is kept between runs, until this file changes
    def g(*a, **k):
        h = hashlib.md5((f.__name__ + repr(a) + repr(sorted(k.items())) + str(os.path.getsize(__file__))).encode()).hexdigest(); d = os.path.join(tempfile.gettempdir(), 'mythics-sky'); os.makedirs(d, exist_ok=True); q = os.path.join(d, h + '.npy')
        if os.path.exists(q): return np.load(q).astype(float)
        o = f(*a, **k); t = f'{q}.{os.getpid()}.npy'; np.save(t, o.astype(np.float32)); os.replace(t, q); return o
    return g
def grid(n): v, u = np.mgrid[0:n, 0:n] / (n - 1); return u, v
def _h3(i): return (np.abs(np.sin(i[..., 0] * 127.1 + i[..., 1] * 311.7) * 43758.5453) % 1)
def vor2(u, v, seed):  # how far to the nearest seed, in the plane
    i, j = np.floor(u), np.floor(v); d = np.full(u.shape, 9.)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1): c = np.stack([i + x, j + y, 0 * i + seed], -1); d = np.minimum(d, np.hypot(u - i - x - .5 - .42 * _h(c), v - j - y - .5 - .42 * _h(c + 37)))
    return d
# heaped cloud, lit from lx, above: top: how high it heaps (0..1), den how much holds together, a its light, b its shade, e the edge nearest the sun
@kept
def clouds(n, seed, den, a, b, kx=6, ky=2.6, lx=.06, soft=.10, top=.62, k=1., edge=None, wisp=.5):
    u, v = grid(n); U, W_ = u * kx + seed * 7.3, v * ky; w1, w2 = [.35 * fbm(np.stack([U * .9 + o, W_ * .9, 0 * u + seed], -1), 4) for o in (0, 9.1)]
    def bil(du=0, dv=0): x, y = U + w1 + du, W_ + w2 + dv; s_ = 0; t = 0; return sum((1 - vor2(x * 2.1 ** i, y * 2.1 ** i, seed + i) * 1.15) * .56 ** i for i in range(5)) / 2.1
    h = bil(); e = bil(-lx * 1.6, .11); low = fbm(np.stack([u * kx * .42 + seed * 3, 0 * u, 0 * u + seed], -1), 3); hh = top * (.72 + .55 * low); d = h * .62 + .30 + den - sm(hh - .42, hh + .30, v) * .95 + wisp * .10 * fbm(np.stack([U * 2.6, W_ * 7, 0 * u], -1), 4)
    al = sm(.34, .34 + soft, d) * sm(0, .05, u) * sm(1, .95, u); li = np.clip(.44 + (h - e) * 2.1 + .9 * (h - .42) + .30 * (v / np.maximum(hh, .1) - .5), 0, 1); q = .45 * sm(.12, .95, li) + .30 * sm(.30, .44, li) + .25 * sm(.60, .70, li); c = rgb(b) + (rgb(a) - rgb(b)) * q[..., None]; c = c + (rgb(edge or a, 1.35) - c) * (sm(.34 + soft * 1.6, .34 + soft * .4, d) * sm(.35, .7, li))[..., None]; return np.concatenate([c * k, al[..., None]], -1)
def gradient(n, *S):  # S: (height, colour), from the bottom
    u, v = grid(n); y = [s[0] for s in S]; c = np.stack([rgb(s[1], *(s[2:3])) for s in S]); return np.stack([np.interp(v, y, c[:, i]) for i in range(3)], -1)
def ridge(x, seed, k, o=6): s = 0; a = .5; x = x * k + seed * 17.3; z = 0 * x; r = 0; return sum((1 - np.abs(noise(np.stack([x * 2.07 ** i, z + seed, z], -1)) * 1.5)) * .5 ** (i + 1) for i in range(o))
# a range of hills, cut by their own ridges: lit from s (-1 left, 1 right), snow above sn of its height
@kept
def hills(n, seed, k, y0, m, lit_, shade, haze, s=1, snow=None):
    u, v = grid(n); y = y0 + m * (ridge(u, seed, k) - .5); d = y - v; w = .05 * noise(np.stack([u * 7, v * 7, 0 * u + seed], -1))
    def H(x, z): z = z * .62; return sum(np.abs(noise(np.stack([x * k * 1.7 * 2.1 ** i + seed * 3, z * k * 1.1 * 2.1 ** i, 0 * x + seed + i], -1))) * .5 ** i for i in range(6))
    x, z = u + w, d + .5; g = H(x + .0035 * s, z - .002) - H(x - .0035 * s, z + .002); l = sm(-.022, .022, g)[..., None]; c = rgb(shade) + (rgb(lit_) - rgb(shade)) * l
    if snow is not None: f = sm(-.05, .05, snow * m - d + .22 * m * (.55 - H(x, z * .5))); c = c + (rgb('#fff6f0') * l + rgb('#a8a0e0', .8) * (1 - l) - c) * f[..., None]
    c = c + (rgb(haze) - c) * sm(.05 * m, m * .85, d)[..., None] * .9; return np.concatenate([c, sm(-.0012, .0012, d)[..., None]], -1)
def flame(seed, n=420):
    u, v = grid(n); x = (u - .5) * 2; y = v; p = np.stack([x * 1.6, y * 2.2 - seed * 3, 0 * u + seed], -1); w = (.55 * fbm(p * 1.3, 4) + .25 * fbm(p * 3.1 + 5, 3)) * sm(.12, .9, y); xx = x + w + .18 * np.sin(y * 5 + seed) * y; wd = .50 * np.sqrt(np.clip(y / .2, 0, 1)) * np.clip(1 - y, 0, 1) ** .75 * (1 + .3 * fbm(p * 2 + 9, 3)); d = np.abs(xx) / np.maximum(wd, 1e-3); k = d + y * .55
    c = rgb('#f4fdff', 2.6) + (rgb('#58d8ff', 2.2) - rgb('#f4fdff', 2.6)) * sm(.12, .42, k)[..., None]; c = c + (rgb('#2a62ff', 2.0) - c) * sm(.42, .80, k)[..., None]; c = c + (rgb('#7a3cff', 1.5) - c) * sm(.8, 1.2, k)[..., None]; return np.concatenate([c, (sm(1.0, .72, d) * sm(.0, .05, y) * .96)[..., None]], -1)
