"""Shared kit: palette (the live site's own tokens), svg helpers, constructed numerals/letters, font outlines."""
import math, re, functools, glob, itertools

# ---- palette: copied from the live CSS -------------------------------------------------
INK = '#131210'      # --bk (cover)            style.css
INK2 = '#161512'     # --ink (text)
PAPER = '#FFFDF8'    # --paper
PAGE = '#FBF8F0'     # --page
CARD = '#F6F1E4'     # .shape (the cream card)
SHEET = '#2B2823'    # .pl-a (dark sheet behind the card)
GOLD = '#E8B84A'     # --gold (sun)
GOLDT = '#C98F12'    # .wm i (wordmark dot on light)
GOLDD = '#9A6F12'    # --gold-d
SEA1, SEA2, SEA3 = '#8E9EE0', '#4E61B6', '#24337A'   # .sea bands, top to bottom
NAVY = '#16224A'     # --navy
PERI = '#D9E0FA'     # --peri
LAB = '#3B4FD8'      # --n-acc  (연구실)
LABD = '#2C3CAE'     # --n-acc-d
LABH = '#5265EC'     # --n-acc-hi
LABINK = '#1A1B20'   # --n-ink
LABBG = '#F4F4F6'    # --n-bg
WHITE = '#FFFFFF'


def f(x):
    s = f'{x:.2f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


_uid = itertools.count(1)
def uid(p='u'):
    return f'{p}{next(_uid)}'


def svg(body, vb, title=None):
    t = f'<title>{title}</title>' if title else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{t}{body}</svg>'


def inner(s):
    s = re.sub(r'<title>.*?</title>', '', s)
    return s[s.index('>') + 1:-6]


def vbox(s):
    return tuple(float(v) for v in re.search(r'viewBox="([^"]+)"', s).group(1).split())


def g(body, tx=0, ty=0, k=1, **attr):
    t = []
    if tx or ty: t.append(f'translate({f(tx)} {f(ty)})')
    if k != 1: t.append(f'scale({f(k)})')
    a = ''.join(f' {kk.replace("_", "-")}="{v}"' for kk, v in attr.items())
    return f'<g{" transform=" + chr(34) + " ".join(t) + chr(34) if t else ""}{a}>{body}</g>'


def place(svgstr, x, y, w=None, h=None):
    """nest one finished svg at x,y with width w (height from its aspect) inside another"""
    vx, vy, vw, vh = vbox(svgstr)
    if w is None: w = h * vw / vh
    if h is None: h = w * vh / vw
    return f'<svg x="{f(x)}" y="{f(y)}" width="{f(w)}" height="{f(h)}" viewBox="{f(vx)} {f(vy)} {f(vw)} {f(vh)}" overflow="visible">{inner(svgstr)}</svg>', w, h


# squircle-ish app tile radius (Apple's ~22.4 %)
def tile(n, fill, r=None):
    r = n * 0.225 if r is None else r
    return f'<rect width="{f(n)}" height="{f(n)}" rx="{f(r)}" fill="{fill}"/>'


# ---- pixel art (for hinted 16 px) ---------------------------------------------------------
def pix(rows, ox, oy, fill):
    """rows: list of strings, '#' = on. merges horizontal runs into rects"""
    out = []
    for j, row in enumerate(rows):
        i = 0
        while i < len(row):
            if row[i] == '#':
                k = i
                while k < len(row) and row[k] == '#': k += 1
                out.append(f'<rect x="{ox+i}" y="{oy+j}" width="{k-i}" height="1"/>')
                i = k
            else:
                i += 1
    return f'<g fill="{fill}">{"".join(out)}</g>'


# ---- font outlines (the site's own fonts; output is plain path data, no font at runtime) -----
FONTS = '/home/user/dksdyghks.github.io/fonts/'
@functools.lru_cache(None)
def _font(path, wght):
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    t = TTFont(path)
    if 'fvar' in t:
        t = instancer.instantiateVariableFont(t, {'wght': wght})
    return t
@functools.lru_cache(None)
def _cmap(kind):
    from fontTools.ttLib import TTFont
    files = {'ko': sorted(glob.glob(FONTS + 'pretendard/woff2-dynamic-subset/*.woff2')),
             'display': glob.glob(FONTS + 'home/display.*.woff2'),
             'serif': glob.glob(FONTS + 'home/serif-en-600.*.woff2'),
             'serif4': glob.glob(FONTS + 'home/serif-en-400.*.woff2'),
             'serifko': glob.glob(FONTS + 'home/serif-ko-600.*.woff2')}[kind]
    m = {}
    for p in files:
        for cp in TTFont(p).getBestCmap():
            m.setdefault(cp, p)
    return m
def text(s, size, wght=600, kind='ko', track=0, kern=None):
    """path data for s, baseline at y=0; returns (d, advance, (xmin, ymin, xmax, ymax))"""
    from fontTools.pens.svgPathPen import SVGPathPen
    from fontTools.pens.transformPen import TransformPen
    from fontTools.pens.boundsPen import BoundsPen
    cm = _cmap(kind); x = 0; ds = []; bb = [1e9, 1e9, -1e9, -1e9]
    for i, ch in enumerate(s):
        p = cm[ord(ch)]; t = _font(p, wght); gs = t.getGlyphSet(); gn = t.getBestCmap()[ord(ch)]
        k = size / t['head'].unitsPerEm
        pen = SVGPathPen(gs, ntos=lambda v: f(v))
        gs[gn].draw(TransformPen(pen, (k, 0, 0, -k, x, 0)))
        bp = BoundsPen(gs); gs[gn].draw(TransformPen(bp, (k, 0, 0, -k, x, 0)))
        if bp.bounds:
            bb = [min(bb[0], bp.bounds[0]), min(bb[1], bp.bounds[1]), max(bb[2], bp.bounds[2]), max(bb[3], bp.bounds[3])]
        ds.append(pen.getCommands())
        x += t['hmtx'][gn][0] * k + track + (kern[i] if kern and i < len(kern) else 0)
    return ''.join(ds), x - track, tuple(bb)
