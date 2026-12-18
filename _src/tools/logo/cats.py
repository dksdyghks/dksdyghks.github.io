"""Round 4 — the cat in every window.
One window (Log's r3 proportions, 34 x 41 at 64) for all three products; one cat (the site's own seated cat with the gold
scarf, seen from behind).  Each product keeps its hour:
  0128   17:00  the cat on the sill against a large setting sun over the sea        (seen from inside)
  연구실  21:00  the room is lit by the lamp; the cat is a silhouette on the sill     (seen from OUTSIDE: so it is dark, and
                behind the glass, and its tail stays inside)
  Log    01:28  the cat under the moon                                             (seen from inside)
Variants of how the cat sits across the set:
  v1  같은 고양이·같은 자리   white cat, same place, same scale everywhere (연구실 seen from inside: one lit pane + dark panes)
  v2  빛이 시간을 말한다      same place, same scale; the light decides its colour (연구실 = backlit silhouette)  <- recommended
  v3  자리가 다르다          the cat moves per product (small at the sill end for 0128, in the lit pane for 연구실, large for Log)
16 / 32 px are rasterised on a pixel field (4x4 supersampled shapes, hand-drawn pixel cats stamped on top).
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import hyb
from hyb import (two_shadows, bevel_frame, glass, wall, sill_deep, cat_deep, blur, U, SKY, SKY_T, SKY_B, DARKPANE, RIM)
from lib import *
from win import G
import parts as r2

PRODUCTS = ('site', 'lab', 'log')
VARIANTS = ('v1', 'v2', 'v3')
VNAME = {'v1': 'v1 같은 고양이·같은 자리', 'v2': 'v2 빛이 시간을 말한다', 'v3': 'v3 자리가 다르다'}
TILE = {'site': INK, 'lab': LAB, 'log': CARD}
NIGHT2 = r2.NIGHT2
SIL = '#1A2152'          # the cat as a silhouette against the lit room
CATK = 0.58              # cat width as a share of the opening (all products, v1/v2)


def geo(n):
    if n == 64: return G(64, 34, 41, 3.2, 4.4, 1.7, 3.0, 6.9)
    if n == 32: return G(32, 16, 19, 2, 2, 1, 2, 4, level='M')
    return G(16, 12, 11, 0, 1, 0, 1, 2, level='S')


def plan(v, p, g):
    """-> dict(mode white|sil, k, cx, sun (cx, r) for site, lab 'all'|'one')"""
    k = g.W * CATK / 109
    d = dict(mode='white', k=k, cx=g.cx, tail=True)
    if p == 'site':
        d['sun'] = (g.cx, g.W * 0.45)
        if v == 'v3':
            d.update(k=g.W * 0.30 / 109, cx=g.x1 - g.W * 0.24, sun=(g.x0 + g.W * 0.34, g.W * 0.2))
    elif p == 'lab':
        if v == 'v1':
            d.update(lab='one')
        elif v == 'v2':
            d.update(lab='all', mode='sil', tail=False, k=g.W * 0.48 / 109)   # inside the room: a step further away
        else:
            bw = 2.4
            pw = g.W / 2 - bw / 2
            d.update(lab='one', mode='sil', tail=False, k=pw * 0.78 / 109, cx=g.x0 + pw / 2)
    elif v == 'v3':
        d['k'] = g.W * 0.62 / 109
    return d


# ================================================================================================================ 64, vector
def site_scene(g, d, deep):
    hz = g.y0 + g.H * 0.64
    sx, sr = d['sun']
    i, cp = g.clip()
    o = ''
    if deep:
        si, su = U('sk'), U('su')
        o += (f'<linearGradient id="{si}" gradientUnits="userSpaceOnUse" x1="0" y1="{f(g.y0)}" x2="0" y2="{f(hz)}"><stop offset="0" stop-color="{SKY_T}"/>'
              f'<stop offset="1" stop-color="{SKY_B}"/></linearGradient>'
              f'<radialGradient id="{su}" gradientUnits="userSpaceOnUse" cx="{f(sx - sr*0.3)}" cy="{f(hz - sr*0.55)}" r="{f(sr*1.1)}"><stop offset="0" stop-color="#F6D27A"/>'
              f'<stop offset="1" stop-color="#E2A93C"/></radialGradient>')
        sky, sun = f'url(#{si})', f'url(#{su})'
    else:
        sky, sun = SKY, GOLD
    o += f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="{sky}"/>'
    if deep:
        gb, gf = blur(3)
        ck = U('c')
        o += f'{gf}<clipPath id="{ck}"><rect width="64" height="{f(hz)}"/></clipPath><g clip-path="url(#{ck})"><circle cx="{f(sx)}" cy="{f(hz)}" r="{f(sr*1.35)}" fill="{GOLD}" fill-opacity=".35" filter="url(#{gb})"/></g>'
    o += f'<path d="M{f(sx - sr)} {f(hz)}A{f(sr)} {f(sr)} 0 0 1 {f(sx + sr)} {f(hz)}Z" fill="{sun}"/>'
    h = g.y1 - hz
    o += (f'<rect x="0" y="{f(hz)}" width="64" height="{f(h*0.22 + .05)}" fill="{SEA1}"/><rect x="0" y="{f(hz + h*0.22)}" width="64" height="{f(h*0.26 + .05)}" fill="{SEA2}"/>'
          f'<rect x="0" y="{f(hz + h*0.48)}" width="64" height="{f(h*0.52 + 1)}" fill="{SEA3}"/>')
    if deep:   # the sun's path on the water
        o += f'<rect x="{f(sx - sr*0.35)}" y="{f(hz + h*0.08)}" width="{f(sr*0.7)}" height=".7" rx=".35" fill="#F6D27A" fill-opacity=".7"/>'
        o += f'<rect x="{f(sx - sr*0.22)}" y="{f(hz + h*0.3)}" width="{f(sr*0.44)}" height=".6" rx=".3" fill="#F6D27A" fill-opacity=".45"/>'
    return o + '</g>'


def lab_scene(g, d, deep, fr=PAPER, ground='tile'):
    i, cp = g.clip()
    bw = 2.4
    sy = g.spring
    o = ''
    if d['lab'] == 'all':
        if deep:
            li = U('l')
            o += (f'<radialGradient id="{li}" gradientUnits="userSpaceOnUse" cx="{f(g.x0 + 4.7)}" cy="{f(g.y1 - 8.5)}" r="{f(g.H*0.95)}">'
                  f'<stop offset="0" stop-color="#FFF6DC"/><stop offset=".4" stop-color="{LAMP2}"/><stop offset="1" stop-color="#D99A2E"/></radialGradient>')
            fill = f'url(#{li})'
        else:
            fill = LAMP2 if ground != 'light' else LAMP2
        o += f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="{fill}"/>'
    else:
        pane = DARKPANE if ground != 'dark' else LABINK
        if ground == 'light': pane = '#C9D0F5'
        lit = LAMP2
        if deep:
            li, di = U('l'), U('d')
            o += (f'<radialGradient id="{li}" gradientUnits="userSpaceOnUse" cx="{f(g.x0 + 3)}" cy="{f(g.y1 - 2)}" r="{f(g.H*0.7)}">'
                  f'<stop offset="0" stop-color="#FFF6DC"/><stop offset=".35" stop-color="{LAMP2}"/><stop offset="1" stop-color="#E9AE3C"/></radialGradient>'
                  f'<linearGradient id="{di}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26347E"/><stop offset="1" stop-color="{DARKPANE}"/></linearGradient>')
            pane, lit = f'url(#{di})', f'url(#{li})'
        o += (f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="{pane}"/>'
              f'<rect x="{f(g.x0 - 1)}" y="{f(sy + bw/2)}" width="{f(g.cx - g.x0 + 1)}" height="64" fill="{lit}"/>')
    if d['lab'] == 'all':
        o += lamp(g, deep)
    # the cat sits INSIDE the room: behind the glass (silhouette) — drawn into the scene so the glass lies over it
    if d['mode'] == 'sil':
        o += cat_sil(g, d, deep)
    o += '</g>'
    return o


def lamp(g, deep):
    """the reading lamp on the desk inside, lower left: a silhouette with its bulb the brightest point of the picture"""
    lx, y1 = g.x0 + 4.2, g.y1
    o = ''
    if deep:
        gb, gf = blur(1.6)
        o += gf + f'<ellipse cx="{f(lx + .5)}" cy="{f(y1 - 8.4)}" rx="4.2" ry="2.6" fill="#FFFBEF" fill-opacity=".9" filter="url(#{gb})"/>'
    o += (f'<path d="M{f(lx - 2.3)} {f(y1)}V{f(y1 - .8)}Q{f(lx)} {f(y1 - 1.5)} {f(lx + 2.3)} {f(y1 - .8)}V{f(y1)}Z" fill="{SIL}"/>'
          f'<path d="M{f(lx - .2)} {f(y1 - 1)}L{f(lx + 1.3)} {f(y1 - 5.6)}L{f(lx + .2)} {f(y1 - 9.4)}" fill="none" stroke="{SIL}" stroke-width=".75" stroke-linejoin="round"/>'
          f'<path d="M{f(lx - 1)} {f(y1 - 12.6)}H{f(lx + 1.6)}L{f(lx + 3.4)} {f(y1 - 9.1)}H{f(lx - 2.8)}Z" fill="{SIL}"/>')
    if deep:
        o += f'<path d="M{f(lx - 2.6)} {f(y1 - 9.1)}H{f(lx + 3.2)}" stroke="{LAMP}" stroke-width=".35" stroke-opacity=".9"/>'
    return o


def bars(g, fr, deep, fan=False):
    """fan=True: a fanlight — the mullion only in the arch head, one undivided pane below (the cat is not cut by a bar)"""
    i, cp = g.clip()
    bw = 2.4
    vh = g.spring if fan else 64
    o = (f'{cp}<g clip-path="url(#{i})"><rect x="{f(g.cx - bw/2)}" y="0" width="{f(bw)}" height="{f(vh)}" fill="{fr}"/>'
         f'<rect x="0" y="{f(g.spring - bw/2)}" width="64" height="{f(bw)}" fill="{fr}"/>')
    if deep:
        o += ((f'<rect x="{f(g.cx - bw/2)}" y="{f(g.spring + bw/2)}" width=".6" height="64" fill="{LAMP2}" fill-opacity=".9"/>' if not fan else '') +
              f'<rect x="0" y="{f(g.spring + bw/2 - .6)}" width="{f(g.cx - bw/2 if not fan else 64)}" height=".6" fill="{LAMP2}" fill-opacity=".9"/>'
              f'<rect x="{f(g.cx + bw/2 - .5)}" y="0" width=".5" height="{f(vh)}" fill="#C9BEA6"/>')
    return o + '</g>'


def cat_sil(g, d, deep):
    k, cx, base = d['k'], d['cx'], g.y1 + 0.02
    c = cat_path(5, cx, base, k)
    o = ''
    if deep:
        ci, bi = U('c'), U('b')
        o += (f'<filter id="{bi}" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="{f(0.9*k/0.18)}"/></filter>'
              f'<path d="{c}" fill="{SIL}"/>'
              # backlight: the lamp behind the cat lights a rim all round its outline (strongest on the lamp side, lower left)
              f'<clipPath id="{ci}"><path d="{c}"/></clipPath><g clip-path="url(#{ci})"><path d="{c}" fill="none" stroke="{LAMP}" stroke-width="{f(1.6*k/0.18)}" filter="url(#{bi})" opacity=".75"/></g>')
    else:
        o += f'<path d="{c}" fill="{SIL}"/>'
    o += f'<path d="{scarf(cx, base, k)}" fill="{GOLD}"/>'
    return o


def cat_white_flat(g, d, col=PAPER):
    k, cx = d['k'], d['cx']
    o = ''
    if d['tail']:
        td, tw = cat_tail(cx, g.y1, k, drop=(g.sh - 0.3) / k, w=10.5)
        o += f'<path d="{td}" fill="none" stroke="{col}" stroke-width="{f(tw)}" stroke-linecap="round"/>'
    return o + f'<path d="{cat_path(5, cx, g.y1 + 0.02, k)}" fill="{col}"/><path d="{scarf(cx, g.y1, k)}" fill="{GOLD}"/>'


def log_scene(g, d, deep, ground='tile'):
    i, cp = g.clip()
    mx, my, mr = g.cx + g.W * 0.19, g.y0 + g.W * 0.17, g.W * 0.08
    if deep:
        ni = U('n'); gb, gf = blur(2.2)
        return (f'<radialGradient id="{ni}" gradientUnits="userSpaceOnUse" cx="{f(mx)}" cy="{f(my)}" r="{f(g.H)}">'
                f'<stop offset="0" stop-color="#34479A"/><stop offset=".55" stop-color="{NIGHT2}"/><stop offset="1" stop-color="#182258"/></radialGradient>'
                f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="url(#{ni})"/>{gf}'
                f'<circle cx="{f(mx)}" cy="{f(my)}" r="{f(mr*2.1)}" fill="#F7E3AE" fill-opacity=".28" filter="url(#{gb})"/>'
                f'<path d="{moon(mx, my, mr, 0.6, -40)}" fill="{GOLD}"/></g>')
    return f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="{NIGHT2}"/></g><path d="{moon(mx, my, mr, 0.6, -40)}" fill="{GOLD}"/>'


def body64(v, p, deep, ground='tile'):
    g = geo(64)
    d = plan(v, p, g)
    unit = g.opening(g.t) + g.sill_d()
    dark = ground in ('tile', 'dark')
    if p == 'site':
        fr = PAPER if dark else INK2
        sc = site_scene(g, d, deep)
        if deep:
            o = two_shadows(unit) + bevel_frame(g) + sc + glass(g, sc, 64) + sill_deep(g, light=(d['sun'][0] - d['sun'][1], d['sun'][1] * 2, '#FFF4DA'))
            sb, sf = blur(0.6)
            o += sf + f'<ellipse cx="{f(d["cx"] + 1)}" cy="{f(g.y1 + g.sht*0.6)}" rx="{f(d["k"]*62)}" ry="{f(g.sht*0.45)}" fill="#6B5A3A" fill-opacity=".45" filter="url(#{sb})"/>'
            o += cat_deep(g, d['k'], d['cx'], g.y1 + 0.02)
        else:
            o = g.frame(fr) + sc + g.sill(fr, SILL if dark else None) + cat_white_flat(g, d)
        return o
    if p == 'lab':
        fr = PAPER if dark else LAB
        sc = lab_scene(g, d, deep, fr, ground)
        if deep:
            o = two_shadows(unit) + bevel_frame(g) + sc + glass(g, sc, 64, dark=d['lab'] == 'one', strength=.9) + bars(g, PAPER, True, d['lab'] == 'all')
            o += sill_deep(g, light=(g.x0 - 1, g.W * (0.9 if d['lab'] == 'all' else 0.55), LAMP2))
            if d['mode'] == 'white':
                o += cat_deep(g, d['k'], d['cx'], g.y1 + 0.02)
        else:
            o = g.frame(fr) + sc + bars(g, fr, False, d['lab'] == 'all') + g.sill(fr, SILL if dark else None)
            if d['mode'] == 'white':
                o += cat_white_flat(g, d)
        return o
    fr = NAVY if ground != 'dark' else PAPER
    sc = log_scene(g, d, deep, ground)
    if deep:
        frame_navy = bevel_frame(g, NAVY, '#0E1636').replace('stop-color="#FFFFFF"', 'stop-color="#2A3A7E"')
        o = (two_shadows(unit) + frame_navy + sc + glass(g, sc, 64, dark=True) + g.sill('#22306F', '#111A42') +
             f'<rect x="{f(g.sx0 + .4)}" y="{f(g.y1 + g.sht - .3)}" width="{f(g.sx1 - g.sx0 - .8)}" height=".3" fill="#5E6FB8" fill-opacity=".8"/>' +
             cat_deep(g, d['k'], d['cx'], g.y1 + 0.02))
    else:
        o = g.frame(fr) + sc + g.sill(fr, None) + cat_white_flat(g, d)
    return o


def deep(v, p, full=False):
    g = geo(64)
    if p == 'lab':
        d = plan(v, p, g)
        wl = wall(64, LAB, warm=(g.x0 + g.W * (0.4 if d['lab'] == 'all' else 0.25), g.y1 - 6, 17 if d['lab'] == 'all' else 15))
    else:
        wl = wall(64, TILE[p])
    b = body64(v, p, True)
    if full == 'body': return b
    if full: return svg(wl + b, '0 0 64 64')
    return svg(r2.tileclip(64, wl + b), '0 0 64 64')


def mask(v, p):
    return svg(r2.wall(64, TILE[p], 0.07, 0.10) + f'<g transform="translate(6.4 6.2) scale(.8)">{deep(v, p, "body")}</g>', '0 0 64 64')


def flat64(v, p):
    return svg(tile(64, TILE[p]) + body64(v, p, False), '0 0 64 64')


# ================================================================================================================ 16 / 32, pixel field
def hx(c): c = c.lstrip('#'); return tuple(int(c[i:i+2], 16) for i in (0, 2, 4))


def field(n, layers, cats=(), tile_r=None):
    """layers: [(inside(x, y) -> bool, colour)], painted in order, 4x4 samples per pixel. cats: [(rows, ox, oy, colour)]"""
    S = 4
    tr = (3.5 if n == 16 else n * 0.225) if tile_r is None else tile_r
    def in_tile(x, y):
        cx = min(max(x, tr), n - tr); cy = min(max(y, tr), n - tr)
        return (x - cx) ** 2 + (y - cy) ** 2 <= tr * tr
    px = {}
    for j in range(n):
        for i in range(n):
            acc = [0, 0, 0]; a = 0
            for sj in range(S):
                for si in range(S):
                    x, y = i + (si + .5) / S, j + (sj + .5) / S
                    if not in_tile(x, y): continue
                    col = None
                    for fn, c in layers:
                        if fn(x, y): col = c
                    if col is None: continue
                    rgb = hx(col); a += 1
                    for q in range(3): acc[q] += rgb[q]
            if a: px[(i, j)] = ([v / a for v in acc], a / (S * S))
    for rows, ox, oy, c in cats:
        rgb = hx(c)
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                key = (ox + i, oy + j)
                if ch == '#':
                    px[key] = (list(rgb), px.get(key, (0, 1))[1] or 1)
                elif ch == '+' and key in px:
                    b, al = px[key]; px[key] = ([(b[q] + rgb[q]) / 2 for q in range(3)], al)
    o = '<g shape-rendering="crispEdges">'
    for (i, j), (rgb, al) in sorted(px.items(), key=lambda t: (t[0][1], t[0][0])):
        o += f'<rect x="{i}" y="{j}" width="1" height="1" fill="#{"".join(f"{int(round(v)):02x}" for v in rgb)}"' + (f' fill-opacity="{al:.2f}"' if al < .99 else '') + '/>'
    return svg(o + '</g>', f'0 0 {n} {n}')


def in_arch(g, grow=0):
    x0, x1, y0, y1, r = g.x0 - grow, g.x1 + grow, g.y0 - grow, g.y1, g.r + grow
    def fn(x, y):
        if y > y1 or x < x0 or x > x1 or y < y0: return False
        if y >= g.spring: return True
        return (x - g.cx) ** 2 + (y - g.spring) ** 2 <= r * r
    return fn


def AND(*fs): return lambda x, y: all(fn(x, y) for fn in fs)
def rect(x0, y0, x1, y1): return lambda x, y: x0 <= x < x1 and y0 <= y < y1
def disc(cx, cy, r): return lambda x, y: (x - cx) ** 2 + (y - cy) ** 2 <= r * r


CAT16 = ['.#....#.', '.##..##.', '.######.', '.######.', '..####..', '.######.', '########', '########']
from lib import CAT32 as _C32
CAT32 = _C32
TINY16 = ['#..#', '####', '.##.', '####']             # v3: what is left of a cat at 4 px — honest failure case
TINY32 = ['.#...#.', '.##.##.', '.#####.', '..###..', '.#####.', '#######', '#######']


def small(v, p, n):
    g = geo(n)
    d = plan(v, p, g)
    op = in_arch(g)
    fr_col = PAPER if p != 'log' else NAVY
    L = [(lambda x, y: True, TILE[p])]
    if g.t: L.append((AND(in_arch(g, g.t), lambda x, y: not op(x, y)), fr_col))
    L.append((rect(g.sx0, g.y1, g.sx1, g.bot), fr_col if p != 'log' else NAVY))
    big = n == 16 and CAT16 or CAT32
    cw, ch = (8, 8) if n == 16 else (12, 14)
    cats = []
    catpos = (int(round(g.cx - cw / 2)), int(round(g.y1)) - ch)
    if p == 'site':
        hz = round(g.y0 + g.H * 0.64)
        sx, sr = d['sun']
        if v == 'v3': sr = max(sr, 2.2 if n == 16 else 3.4)
        h = g.y1 - hz
        L += [(op, SKY), (AND(op, disc(sx, hz, sr), lambda x, y: y < hz), GOLD),
              (AND(op, rect(0, hz, n, n)), SEA1), (AND(op, rect(0, hz + max(1, round(h * .22)), n, n)), SEA2),
              (AND(op, rect(0, hz + max(2, round(h * .48)), n, n)), SEA3)]
        if v == 'v3':
            t = TINY16 if n == 16 else TINY32
            cats.append((t, int(round(d['cx'] - len(t[0]) / 2)), int(g.y1) - len(t), PAPER))
        else:
            cats.append((big, *catpos, PAPER))
    elif p == 'lab':
        bwp = 2 if n == 16 else 2
        sy = round(g.spring)
        if d['lab'] == 'all':
            L.append((op, GOLD))
        else:
            L += [(op, DARKPANE), (AND(op, rect(0, sy + 1, g.cx, n)), GOLD)]
        L += [(AND(op, rect(g.cx - bwp / 2, 0, g.cx + bwp / 2, sy if d['lab'] == 'all' else n)), PAPER), (AND(op, rect(0, sy - (1 if n == 32 else 0), n, sy + 1)), PAPER)]
        if v == 'v1':
            cats.append((big, *catpos, PAPER))
        elif v == 'v2':
            cats.append((big, *catpos, SIL))
        else:
            t = TINY16 if n == 16 else TINY32
            pw = g.cx - 1 - g.x0
            cats.append((t, int(round(g.x0 + pw / 2 - len(t[0]) / 2)), int(g.y1) - len(t), SIL))
    else:
        L.append((op, NIGHT2))
        if n == 32: pass
        cats.append((big, *catpos, PAPER))
    return field(n, L, cats)


# ================================================================================================================ in-UI glyphs
def glyph(p, ground, v='v2'):
    g = geo(64)
    vb = f'{f(g.sx0)} {f(g.top)} {f(g.sx1 - g.sx0)} {f(g.bot - g.top)}'
    bb = (g.sx0, g.top, g.sx1, g.bot, g.y1)
    if ground == 'mono':
        return svg(mono(v, p), vb), bb
    return svg(body64(v, p, False, ground), vb), bb


def mono(v, p, c='currentColor'):
    """one colour: frame + sill; inside, the hour's field is solid and the cat is cut out of it (the same in all three)"""
    g = geo(64)
    d = plan(v, p, g)
    i, cp = g.clip()
    m = U('m')
    k, cx = d['k'], d['cx']
    cut = f'<path d="{cat_path(5, cx, g.y1 + 0.02, k)}" fill="#000" stroke="#000" stroke-width="1.6" stroke-linejoin="round"/>'
    hz = g.y0 + g.H * 0.64
    if p == 'site':
        sx, sr = d['sun']
        fld = (f'<path d="M{f(sx - sr)} {f(hz - .9)}A{f(sr)} {f(sr)} 0 0 1 {f(sx + sr)} {f(hz - .9)}Z" fill="{c}"/>'
               f'<rect x="0" y="{f(hz + .6)}" width="64" height="64" fill="{c}"/>')
    elif p == 'lab':
        bw = 2.4
        fld = ''.join(f'<rect x="{f(x0)}" y="{f(y0)}" width="{f(w)}" height="{f(h)}" fill="{c}"/>' for x0, y0, w, h in
                      ((0, 0, g.cx - bw / 2, g.spring - bw / 2), (g.cx + bw / 2, 0, 64, g.spring - bw / 2),
                       (0, g.spring + bw / 2, 64, 64)))
    else:
        mx, my, mr = g.cx + g.W * 0.19, g.y0 + g.W * 0.17, g.W * 0.08
        fld = f'<rect width="64" height="64" fill="{c}"/>'
        cut += f'<path d="{moon(mx, my, mr, 0.6, -40)}" fill="#000"/>'
    inner = arch(g.x0 + 1.4, g.x1 - 1.4, g.y0 + 1.4, g.y1, 'semi')
    o = (f'<mask id="{m}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64"><rect width="64" height="64" fill="#fff"/>{cut}</mask>'
         f'<clipPath id="{i}x"><path d="{inner}"/></clipPath><g clip-path="url(#{i}x)" mask="url(#{m})">{fld}</g>')
    o += g.frame(c) + g.sill(c, None)
    return o
