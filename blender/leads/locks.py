"""The locks of a VRoid head of hair, taken apart so that each can be bent, stretched or laid along a new line.
Used with Kuro's hair (emo.vrm; its licence allows alterations and redistribution)."""
from lib import *

class Lock:
    """rings of points from root to tip; s: how far along each ring is; across: -1..1 over the width of each point"""
    def __init__(self, rings, faces, order): self.rings, self.faces, self.order = rings, faces, order; self.k = 0; self.measure()
    def measure(self):
        self.c = [sum(r, V()) / len(r) for r in self.rings]; d = [0.0]
        for a, b in zip(self.c, self.c[1:]): d.append(d[-1] + (b - a).length)
        self.len = d[-1]; self.s = [x / (d[-1] or 1) for x in d]
    def copy(self): l = Lock([[p.copy() for p in r] for r in self.rings], self.faces, self.order); l.k = self.k; return l
    def move(self, fn):
        """fn(s, centre) -> (new centre, size): every ring moves as one, so the section keeps its shape"""
        for i, r in enumerate(self.rings):
            q, z = fn(self.s[i], self.c[i]); self.rings[i] = [q + (p - self.c[i]) * z for p in r]
        self.measure(); return self
    def point(self):
        """close a blunt end: from the middle on no wider than a clean taper, and what is narrow already stays"""
        w = [max((p - c).length for p in r) for r, c in zip(self.rings, self.c)]; m = max(w)
        for i, r in enumerate(self.rings):
            k = min(1, m * (max(0, 1 - self.s[i]) / .5) ** .8 / max(w[i], 1e-6)); self.rings[i] = [self.c[i] + (p - self.c[i]) * k for p in r]
        return self
    def frame(self, i, hc):
        n = len(self.c); t = (self.c[min(i + 1, n - 1)] - self.c[max(i - 1, 0)]).normalized(); o = self.c[i] - hc; o = (o - t * o.dot(t)).normalized(); return t, o, t.cross(o)
    def lay(self, line, hc, width=1.0, thick=1.0):
        """the same lock along a new line (a function of s): its sections are turned to face out from the head"""
        old = [self.frame(i, hc) for i in range(len(self.c))]; c0 = self.c; self.c = [line(s) for s in self.s]
        for i, r in enumerate(self.rings):
            t, o, b = self.frame(i, hc); T, O, B = old[i]
            self.rings[i] = [self.c[i] + b * (p - c0[i]).dot(B) * width + o * (p - c0[i]).dot(O) * thick for p in r]
        self.measure(); return self
    def data(self, hc):
        vs, uv = [], []; m = max(abs((p - self.c[i]).dot(self.frame(i, hc)[2])) for i, r in enumerate(self.rings) for p in r) or 1 # one width for the whole lock: strand lines then run straight and leave at its edge
        for i, r in enumerate(self.rings):
            t, o, b = self.frame(i, hc); w = [(p - self.c[i]).dot(b) for p in r]; vs += r; uv += [(self.s[i], x / m) for x in w]
        return vs, self.faces, uv, self.k

def take_apart(o):
    """hair mesh -> [Lock]: weld the seams, find the loose pieces, and sort each piece into rings by its texture height"""
    me = o.data; uv = me.uv_layers[0].data; ids, pos, vv = {}, [], {}; of = []
    for v in me.vertices:
        k = tuple(round(x, 5) for x in v.co)
        if k not in ids: ids[k] = len(pos); pos.append(v.co.copy())
        of.append(ids[k])
    # locks that share a point at the crown must stay apart: join only through faces that share a run of texture
    par = list(range(len(me.vertices)))
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    for e in me.edges: a, b = map(find, e.vertices); par[a] = b
    comp = {}
    for i in range(len(me.vertices)): comp.setdefault(find(i), []).append(i)
    sets = [[c, {of[i] for i in c}] for c in comp.values()]; sets.sort(key=lambda s: -len(s[1])); groups = []
    for c, w in sets: # halves share both long edges, end caps share all their points
        hit = max(groups, key=lambda g: len(g[1] & w), default=None)
        if hit and len(hit[1] & w) >= max(2, min(len(w) * .3, 6)): hit[0].extend(c); hit[1] |= w
        else: groups.append([list(c), set(w)])
    for l in me.loops: vv.setdefault(l.vertex_index, uv[l.index].uv[1])
    out = []; owner = {i: g for g, (c, _) in enumerate(groups) for i in c}; F = [[] for _ in groups]
    for p in me.polygons: F[owner[p.vertices[0]]].append([of[i] for i in p.vertices])
    for (c, _), fs in zip(groups, F):
        h = {}
        for i in c: h.setdefault(of[i], vv.get(i, 0))
        lv = []
        for i, x in sorted(h.items(), key=lambda q: -q[1]):
            if lv and abs(lv[-1][0] - x) < .004: lv[-1][1].append(i)
            else: lv.append([x, [i]])
        if len(lv) < 4: continue
        new = {i: n for n, i in enumerate(i for _, r in lv for i in r)}; seen = set(); ff = []
        for f in fs:
            q = [new[i] for i in f]; q = [a for n, a in enumerate(q) if a not in q[:n]]
            if len(q) > 2 and frozenset(q) not in seen: seen.add(frozenset(q)); ff.append(tuple(q))
        out.append(Lock([[pos[i] for i in r] for _, r in lv], ff, len(out)))
    return out
