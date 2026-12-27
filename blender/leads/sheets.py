"""Hair as the big anime games build it: a few broad sheets that all leave one whorl on the crown, lie on one smooth dome
and end in curved points. A Blade is one point of a sheet; blades side by side at nearly one height read as one sheet."""
from lib import *

class Dome:
    """directions round the head -> points: az 0 front, + his left, 180 back; t 0 the whorl, 90 the widest, then straight down"""
    def __init__(self, c, r, back=.24, drop=.165): self.c, self.r, self.back, self.drop = c, r, back, drop
    def at(self, az, t, lift):
        a, u = math.radians(az), math.radians(min(t, 90)); n = V((-math.sin(a) * math.sin(u), math.cos(a) * math.sin(u), math.cos(u)))
        n = (n + V((0, -self.back * (1 - min(t, 90) / 90) ** 1.2, 0))).normalized(); r = self.r; lift += .009 * (1 - min(t, 90) / 90) ** .7; p = V((n.x * r.x, n.y * r.y, n.z * r.z)) + n * lift
        if t > 90: # below the widest part: down, and in towards the neck at the back
            q = (t - 90) / 90; sd = abs(((az + 180) % 360) - 180); k = 1 - .34 * smooth(.05, .75, q) * smooth(75, 150, sd) - .05 * smooth(0, .6, q)
            p.x *= k; p.y = p.y * k if p.y < 0 else p.y; p.z -= self.drop * q
        return self.c + p

class Blade:
    def __init__(self, dome, a0, a1, t1, half, lift=.018, t0=3, flick=0.0, hook=0.0, taper=.62, bulge=.0045, pic=0, n=11, twist=0.0, up=0.0):
        """a0, a1: where it leaves the whorl and where its point lands; half: half its width in degrees; flick: how far the point
        stands off the head; hook: degrees the point curls sideways; taper: where along it the point begins"""
        self.t1, self.pic, self.k, self.order = t1, pic, pic, 2000; X = (-1, -.55, 0, .55, 1); pts = []; self.uv = []; self.c = []
        S = [i / (n - 1) for i in range(n)]; S = [s ** .92 for s in S]
        def mid(s):
            k = max(0, (s - .5) / .5); return lerp(a0, a1, smooth(0, 1, s)) + twist * math.sin(math.pi * s) + hook * k ** 2, lerp(t0, t1, s), lift * smooth(-.05, .22, s) + flick * max(0, (s - .55) / .45) ** 1.8
        for s in S:
            az, t, L = mid(s); e = .002; p, q = [dome.at(*mid(min(1, max(0, s + d)))) for d in (-e, e)]; T = (q - p).normalized()
            c = dome.at(az, t, L) + V((0, 0, up * max(0, s - .5) ** 2 * 4)); o = (dome.at(az, t, L + .01) - dome.at(az, t, L)).normalized(); o = (o - T * o.dot(T)).normalized(); b = T.cross(o)
            w = math.radians(half) * .105 * math.sin(math.radians(min(max(t, 9), 90))); z = 1 if s < taper else (max(0, 1 - s) / (1 - taper)) ** .66; w *= z; R = .112
            g = lerp(1, .35, smooth(taper, 1, s)) # the point is a flatter leaf
            row = [c + b * (x * w) - o * ((x * w) ** 2 / (2 * R)) + o * (bulge * g * z * (1 - x * x)) for x in X] + [c - o * (.0022 * z + .0002) - o * 0]
            self.c.append(c); pts.append(row); y = .5 * min(1, t / 75) + (.5 * max(0, t - 75) / max(t1 - 75, 1) if t1 > 80 else 0)
            if t1 <= 80: y = lerp(.5 * t0 / 75, 1, s)
            self.uv += [(y, x) for x in X] + [(y, 0)]
        m = len(X) + 1; self.vs = [p for r in pts for p in r]; self.fs = []
        for i in range(n - 1):
            for j in range(m): a, b_ = i * m + j, i * m + (j + 1) % m; self.fs.append((a, a + m, b_ + m, b_))
        self.rings = pts
    def data(self, hc): return self.vs, self.fs, self.uv, self.k
