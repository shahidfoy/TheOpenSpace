# THE PHOENIX, up out of the sea into the morning, every feather laid barb by barb and burning at its end
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from lightning import *; from skies import *
OUT, SIZE, N = args(); begin(); FACE = os.environ.get('FACE'); UP = A(0, 0, 1.62)
DK, BODY, RED, ORG, GLD, WHT = rgb('#2a0208'), rgb('#8a0408'), rgb('#e01404'), rgb('#ff5a04'), rgb('#ffae14'), rgb('#ffe890')
TURN = rotz(-.30) @ roty(-.06); W = lambda p: np.asarray(p, float) @ TURN.T + UP
H = Hair()
def tone(A_, hot=1.): r = ramp(*A_); return lambda t, e: r(np.clip(t + .10 * e - .03, 0, 1)) * (1 - .35 * sm(.12, .0, e) * (t < .8))[..., None]
LONG = tone([(0, DK), (.25, BODY), (.5, RED), (.72, ORG), (.88, GLD), (1, WHT * 1.6)]); MID = tone([(0, DK), (.30, BODY), (.55, RED), (.8, ORG), (1, GLD * 1.5)]); SHORT = tone([(0, BODY), (.3, RED), (.72, ORG), (1, GLD * 1.4)]); TEAL = tone([(0, DK), (.35, rgb('#7a0a3a')), (.6, rgb('#c01a5a')), (.85, ORG), (1, GLD)])
def EYE(t, e):  # a tail feather, with an eye of cold fire where it widens
    c = LONG(t * .8, e); d = np.hypot((t - .90) / .060, e * .95); return c + (ramp((0, rgb('#021024')), (.22, rgb('#04206a')), (.42, rgb('#10c8e0', 2.2)), (.62, rgb('#0a7a6a')), (.80, GLD * 2.2), (1.05, ORG))(d) - c) * sm(1.12, 1.0, d)[..., None]
# ---- its body: the form, then feathers in rows like tiles over it
form = join(.09, b3([0, 0, 0], [.18, .31, .19]), l3([0, .2, .04], [-.02, .46, .08], .115, .060), l3([-.02, .46, .08], [.0, .68, .12], .058, .050), b3([0, -.27, -.06], [.13, .2, .13])); P, F = skin(form, (-.3, -.36, -.55), (.32, .32, .85), 110); mesh(W(P), F, mat('flesh', rgb('#d8280a'), .7), name='flesh')
def coat():
    Q = []; z = -.44
    while z < .69: w = .030 + .030 * sm(.5, -.1, z); k = int(2.2 / w * (.35 if z > .25 else .55)); a = (np.arange(k) + .5 * (len(Q) % 2)) / k * 2 * np.pi; Q.append((z, a, w)); z += w * .50
    for z, a, w in reversed(Q):
        ax = curve([(0, .06, -.5), (0, 0, 0), (0, -.04, .2), (-.02, -.08, .46), (.0, -.12, .68), (.0, -.12, .8)], 60); c = ax[np.argmin(np.abs(ax[:, 2] - z))]; d = np.stack([np.sin(a), -np.cos(a), 0 * a], 1); o = np.full(len(a), .001)
        for _ in range(26): o = o + np.maximum(-form(c + A(0, 0, z - c[2]) + d * o[:, None]), 0) * .9 + .0  # (out to the skin)
        p = c + A(0, 0, z - c[2]) + d * o[:, None]; g = grad(form, p, .004)
        for p_, n_, q in zip(p, g, a):
            L = w * 2.9 * R.uniform(.9, 1.15); dn = unit(A(0, 0, -1) + n_ * .10 + R.normal(size=3) * .05); dn = unit(dn - n_ * (dn @ n_)); H.feather([W(p_ - dn * L * .25), W(p_ + dn * L * .35 + n_ * .016), W(p_ + dn * L * .85 + n_ * .020)], w * .78, SHORT, up=tuple(TURN @ n_), n=34, tip=.42, th=.0011)
    q = seeds(P, F, 2600, lambda p: 1 + 1.5 * (p[:, 2] > .15)); q = q[(q[:, 2] > -.42) & (q[:, 2] < .68)]; g = grad(form, q)
    for p_, n_ in zip(q, g): w = .030 + .030 * sm(.5, -.1, p_[2]); L = w * 2.1 * R.uniform(.85, 1.15); dn = A(0, 0, -1) - n_ * -n_[2]; dn = unit(dn + R.normal(size=3) * .06); H.feather([W(p_ + n_ * .006), W(p_ + dn * L * .5 + n_ * .020), W(p_ + dn * L + n_ * .021)], w * .62, SHORT, up=tuple(TURN @ n_), n=24, tip=.42, th=.0011)
    q = seeds(P, F, 1500, lambda p: (p[:, 1] < .02) * (p[:, 2] > -.06) * (p[:, 2] < .36) * 1.); g = grad(form, q)  # (a bib, over where the wings begin)
    for p_, n_ in zip(q, g): w = .038; L = .085 * R.uniform(.85, 1.15); dn = A(0, 0, -1) + n_ * n_[2]; dn = unit(dn + R.normal(size=3) * .05); o = .040 * sm(.36, .24, p_[2]) * sm(-.08, .16, p_[2]); H.feather([W(p_ + n_ * (o + .004)), W(p_ + dn * L * .5 + n_ * (o + .014)), W(p_ + dn * L + n_ * (o + .010))], w * .60, SHORT, up=tuple(TURN @ n_), n=26, tip=.42, th=.0011)
coat()
# ---- the head, an eagle's, seen from the side: its own axes, beak along +x, we stand at -y
def head():
    M = rotz(-.42) @ roty(-.04) * 1.55; at = A(.035, -.135, .735); X = lambda p: W(np.asarray(p, float) @ M.T + at)
    sk = join(.03, ball((0, 0, 0), (.080, .054, .060)), ball((.045, 0, -.006), (.052, .038, .042)), limb((-.02, 0, -.01), (-.055, 0, -.11), .050, .042), both(limb((.055, .030, .026), (-.02, .046, .030), .012, .014)) if False else ball((.02, 0, .022), (.055, .052, .034)))
    P, F = skin(sk, (-.16, -.1, -.17), (.13, .1, .1), 120); mesh(X(P), F, mat('face', RED, .6), name='face'); n = 1500; Q = seeds(P, F, n * 2); Q = Q[(Q[:, 0] < .086)][:n]; g = grad(sk, Q); eye = A(.036, -.047, .014)
    for p, nn in zip(Q, g):
        k = sm(.07, -.05, p[0]); L = .014 + .030 * k; d = unit(A(-1, 0, .15 - 1.3 * sm(.0, -.06, p[2]) - .5 * sm(-.02, -.08, p[0])) + R.normal(size=3) * .08); d = unit(d - nn * (d @ nn))
        if min(np.linalg.norm(p + d * L * x - eye * A(1, y, 1)) for x in (0, .5, 1) for y in (1, -1)) < .0195: continue
        c = (lambda t, e, k=k: ramp((0, BODY), (.35, RED + (ORG - RED) * (1 - k)), (1, (GLD + (ORG - GLD) * k) * 1.2))(t)); H.feather([X(p), X(p + d * L * .5 + nn * .004), X(p + d * L + nn * .003)], (.0045 + .008 * k) * 1.55, c, up=tuple(TURN @ (M / 1.55) @ nn), n=16, tip=.45, th=.0008)
    bc = ramp((0, rgb('#ffb420')), (.55, rgb('#e07a10')), (.85, rgb('#4a1a0a')), (1, rgb('#1a0808'))); bm = mat('beak', attr='glow', ek=.22, rough=.16, coat=1, bump=(70, .15, .002))
    tube([X(q) for q in ((.058, 0, .004), (.090, 0, .016), (.128, 0, .010), (.150, 0, -.014), (.148, 0, -.046))], lambda t: 1.55 * (.027 * (1 - t) ** .62 + .0006), bm, n=90, m=32, flat=1.15, col=bc, up=tuple(TURN @ M @ A(0, 0, 1)), name='beak'); tube([X(q) for q in ((.055, 0, -.022), (.090, 0, -.024), (.122, 0, -.036))], lambda t: 1.55 * (.017 * (1 - t) ** .6 + .0006), bm, n=50, m=24, col=bc, name='beak2')
    for s_ in (-1, 1):
        tube([X((.066, s_ * .0245, .016)), X((.078, s_ * .0205, .017))], lambda t: .0042, mat('nose', rgb('#2a0a04'), .6), n=6, m=10); e = A(.036, s_ * .043, .014); P, F = skin(ball(e, .0165), e - .02, e + .02, 50); o = unit(A(.30, s_, .03)); an = np.arccos(np.clip((P - e) / .0165 @ o, -1, 1)); C = (rgb('#ffc414') * 1.5 * (1 - .6 * sm(.3, .85, an))[:, None] + rgb('#ff5a00') * (sm(.55, .8, an))[:, None]) * (1 - .99 * sm(.42, .36, an))[:, None] * (1 - .985 * sm(.86, .96, an))[:, None] + .002; mesh(X(P), F, mat('eye', attr='glow', rough=.03, coat=1, ek=1.8), col=C, name='eye')
        tube([X((.068, s_ * .030, .016)), X((.050, s_ * .052, .0275)), X((.020, s_ * .0585, .033)), X((-.030, s_ * .060, .036)), X((-.085, s_ * .050, .052))], lambda t: .0125 * math.sin(min(1, t * 3.2 + .15) * 1.57) * (1 - t) ** .7 + .0006, mat('lid', rgb('#3a0410'), .35, coat=.6), n=50, flat=.6, name='brow')
        tube([X((.054, s_ * .045, .004)), X((.036, s_ * .055, -.004)), X((.012, s_ * .056, .004)), X((-.03, s_ * .054, .004))], lambda t: .0042 * (1 - t) ** .5 + .0004, mat('kohl', rgb('#3a0410'), .4), n=30)
    for i in range(13): a = 1.05 + i * .115; L = (.40 - .012 * i) * (1 + .22 * math.sin(i * 2.3)); b = A(-.005 - i * .0055, (i % 3 - 1) * .012, .055 - i * .0045); u = A(-math.sin(a), 0, math.cos(a)); q = A(-math.sin(a + .75), 0, math.cos(a + .75)); H.feather([X(b), X(b + u * L * .30), X(b + u * L * .55 + q * L * .18), X(b + u * L * .62 + q * L * .52 + A(0, 0, .03 * (i % 2)))], .030, EYE if i % 3 == 0 else LONG, n=300, tip=.28, th=.0009, spade=1.3 if i % 3 == 0 else 0)
head()
# ---- the wings: an arm of small feathers, and three ranks behind it, each feather turned a little out of the last
def wings():
    for s in (-1, 1):
        arm = curve([v3(s * .12, .2, -.02), v3(s * .44, .42, -.16), v3(s * .74, .74, -.10), v3(s * 1.02, 1.08, .16)], 200)
        for n, L0, L1, w, z, m, t0, a0, a1, k in ((24, .66, 1.42, .066, -.085, LONG, .05, 2.78, .46, 300), (24, .48, .86, .058, -.045, TEAL, .04, 2.72, .46, 200), (26, .32, .52, .048, -.010, MID, .03, 2.65, .44, 130), (30, .17, .28, .036, .018, SHORT, .02, 2.55, .40, 80), (34, .09, .15, .027, .036, SHORT, .0, 2.4, .30, 50)):
            for i in range(n):
                q = i / (n - 1); p = arm[int((t0 + (1 - t0) * q) * 199)].copy(); a = a0 + (a1 - a0) * q ** 1.15 + R.normal() * .02; L = (L0 + (L1 - L0) * math.sin(min(1, q * 1.15) * math.pi / 2)) * R.uniform(.94, 1.06); d = v3(s * math.sin(a), math.cos(a), 0); b = v3(s * math.cos(a), -math.sin(a), 0) * .13 * L; p += v3(0, 0, z - i * .0028); fw = v3(0, 0, .16 * L * q); H.feather([W(p), W(p + d * L * .35 - b * .35 + fw * .2), W(p + d * L * .7 + fw * .5), W(p + d * L + b + fw)], w * (1 + .15 * q), m, up=tuple(TURN @ v3(-s * .15, 0, 1)), n=k, tip=.36, th=.0012)
wings()
def edge():  # small feathers along the arm, over the roots of the others
    for s in (-1, 1):
        arm = curve([v3(s * .10, .17, .0), v3(s * .44, .42, -.14), v3(s * .74, .74, -.08), v3(s * 1.03, 1.10, .17)], 200); T = unit(np.gradient(arm, axis=0))
        for r in range(4):
            for i in range(78): q = (i + .5 * (r % 2)) / 78; k = int(q * 199); t = T[k]; dn = unit(np.cross(t, A(0, 1, 0)) * s); dn = dn * (-1 if dn[2] > 0 else 1); w = .020 - .006 * q; p = arm[k] + dn * (r - 1.6) * .020 + A(0, -.050 + .010 * abs(r - 1.2), 0); d = unit(t * .9 + dn * (.18 + .22 * r)); L = .075 - .02 * q; H.feather([W(p), W(p + d * L * .5 + A(0, -.010, 0)), W(p + d * L + A(0, -.006, 0))], w, SHORT, up=tuple(TURN @ A(0, -1, 0)), n=26, tip=.42, th=.0010)
        tube([W(p) for p in arm[::10]], lambda t: .036 * (1 - .5 * t), mat('arm', RED, .6), n=90)
edge()
# ---- the tail: streamers, each with an eye of blue fire at its end
def tail():
    for i in range(11):
        q = (i - 5) / 5; L = 1.75 - .45 * abs(q); sw = q * .95; c = [v3(q * .05, -.34, -.1), v3(q * .22, -.72, -.16), v3(sw * .75 - .12, -.36 - L * .58, -.04 - .014 * i), v3(sw * 1.25 + .16 * math.cos(i * 2), -.36 - L, .10 + .05 * (i % 2))]; H.feather([W(p) for p in c], .050, EYE, n=620, tip=.30, th=.0012, spade=1.9)
    gm = mat('foot', rgb('#e0a028'), .35, coat=.4)
    for s in (-1, 1):
        for i in (-1, 0, 1): horn([W(v3(s * .07, -.33, .1)), W(v3(s * .09, -.45, .15)), W(v3(s * .09 + i * .05, -.54, .22)), W(v3(s * .09 + i * .06, -.62, .20))], .024, gm, .04, n=40)
tail(); H.lay(furmat('feather', .42, .3), name='feathers');
# ---- the morning: the sun half up behind it, cloud on fire, the sea
def sky():
    n = 1100; at = (.50, .36); c = gradient(n, (0, '#ff8a3a', .9), (.12, '#d84a2a', .7), (.22, '#6a1c4a', .55), (.40, '#22124a', .45), (1, '#060720', .4)); c = c + sun(n, at, .135, rgb('#ffc44a', 1.7), rgb('#ff8420', .55), rgb('#a02a5a', .12)) + rays(n, at, 5, 3, rgb('#ff9a50', .16)); sheet('sky', c, (0, 30, 9.2), (34, 34))
    c1 = clouds(n, 11, -.05, '#a8486a', '#1a1040', 4, 3.0, lx=-.02, soft=.3, top=.80, edge='#ffa070'); c1[..., 3] *= .8 * sm(.0, .35, grid(n)[1]); sheet('c1', c1, (0, 29, 11), (36, 16)); sheet('c2', clouds(n, 14, -.02, '#f08a5a', '#4a1c50', 6, 2.4, top=.50, soft=.2, edge='#ffe0a0'), (0, 27, 2.6), (34, 7)); sheet('h', hills(n, 31, 3.6, .30, .36, '#5a2448', '#140a30', '#e0705a', 1), (0, 25, 1.0), (34, 4.4)); m = clouds(n, 17, -.03, '#ffc890', '#d0604a', 7, 1.3, soft=.35, top=.5); sheet('m', m, (0, 20, .3), (30, 2.6))
sky(); water(rgb('#0c0a24'), rough=.06, k=1.2, z=-.55)
def blaze():  # the fire it stands in: torn upward, hottest low and near
    n = 1000; u, v = grid(n); x, y = (u - .5) * 2, v; w = fbm(np.stack([x * 2.2, y * 1.4, 0 * x + 2], -1), 4); q = np.stack([x * 4.5 + w * 1.2, y * 1.9 + .6 * w - 3, 0 * x + .7], -1); r = (1 - np.abs(fbm(q, 6)) * 2.1).clip(0) ** 2.2; r2 = (1 - np.abs(fbm(q * 2.1 + 9, 5)) * 2.1).clip(0) ** 3; m = np.exp(-((np.abs(x) - .52 * sm(.1, .8, y)) / (.34 + .1 * y)) ** 2) * sm(.02, .25, y) * sm(1, .45, y + .12 * w); k = (r * .8 + r2 * .5) * m; c = ramp((0, rgb('#000000')), (.25, rgb('#5a0804')), (.55, rgb('#ff3a04', .9)), (.85, rgb('#ff9a1a', 1.5)), (1.2, rgb('#ffe070', 2.2)))(k); shine('blaze', c, (0, .95, 1.75), (4.6, 4.6), 1.5)
blaze()
motes(900, (-2.4, -2, -.4), (2.4, 2.5, 4), np.stack([ORG, GLD, RED]), (.0015, .0050), 12, (.006, 0, .012), 'ember')
world(rgb('#4a3a8a'), .26); light('AREA', (.3, 6, 2.4), (0, 0, 1.7), rgb('#ffa040'), 760, 3); light('AREA', (2.6, -4.2, 3.6), (0, 0, 1.7), rgb('#ffe2c0'), 210, 1.4); light('AREA', (-3.4, -2.6, 1.2), (0, 0, 1.6), rgb('#8a50ff'), 90, 2); light('POINT', (0, -.9, .6), (0, 0, 0), rgb('#ff7a20'), 40, .4)
h = W(A(.05, -.14, .74)); camera((.35, -9, 1.0), h if FACE else (.0, 0, 1.60), 6 if FACE else 24.5, .03); render(OUT, SIZE, N)
