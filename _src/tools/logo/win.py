"""The window, constructed once and drawn at three grids.

    G64  master        opening W 26 x H 34 (1 : 1.31 — the cover portrait's 1 : 1.3), head = half circle r 13,
                       frame t 3 (W/8.7), sill 4 high (lit top 1.6 + front 2.4), projecting 3 past the frame each side;
                       the whole stands 11.5 .. 52.5 on the 64 tile (41 high, centred), axis x 32.
    G32  hinted        W 14 x H 18, t 2, sill 2, projection 2: every straight edge on a whole pixel
    G16  hinted        W 8 x H 10, t 1, sill 1, projection 1
Light: from the upper left, as on the cover (the card's shadow falls 6 right, 28 down).  So the sill's top face is lit and
its front is in shade, and the frame's head throws a thin shadow on the glass along its upper-left inside edge.
"""
from lib import *


class G:
    def __init__(s, n, W, H, t, sh, sht, ov, top, cx=None, level='L'):
        s.n, s.W, s.H, s.t, s.sh, s.sht, s.ov, s.level = n, W, H, t, sh, sht, ov, level
        s.cx = n / 2 if cx is None else cx
        s.x0, s.x1 = s.cx - W / 2, s.cx + W / 2
        s.y0 = top + t                      # crown of the opening
        s.y1 = s.y0 + H                     # foot of the opening = top of the sill
        s.r = W / 2
        s.spring = s.y0 + s.r               # springline (where the head begins)
        s.top = top                         # crown of the frame
        s.bot = s.y1 + sh                   # underside of the sill
        s.sx0, s.sx1 = s.x0 - t - ov, s.x1 + t + ov

    def scaled(s, k, dx=0, dy=0):
        """the same construction scaled about the tile centre (for maskable art)"""
        c = s.n / 2
        g = G(s.n, s.W * k, s.H * k, s.t * k, s.sh * k, s.sht * k, s.ov * k, c + (s.top - c) * k + dy, s.cx + dx, s.level)
        return g

    def opening(s, grow=0.0):
        return arch(s.x0 - grow, s.x1 + grow, s.y0 - grow, s.y1, 'semi')

    def frame_d(s):
        return s.opening(s.t) + s.opening()

    def clip(s):
        i = uid('w'); return i, f'<clipPath id="{i}"><path d="{s.opening()}"/></clipPath>'

    def sill_d(s):
        r = min(0.8, s.sh / 4) if s.level != 'S' else 0
        x0, x1, y0, y1 = s.sx0, s.sx1, s.y1, s.bot
        if not r:
            return f'M{f(x0)} {f(y0)}H{f(x1)}V{f(y1)}H{f(x0)}Z'
        return (f'M{f(x0)} {f(y0)}H{f(x1)}V{f(y1-r)}A{f(r)} {f(r)} 0 0 1 {f(x1-r)} {f(y1)}H{f(x0+r)}'
                f'A{f(r)} {f(r)} 0 0 1 {f(x0)} {f(y1-r)}Z')

    def sill(s, top, front=None):
        o = f'<path d="{s.sill_d()}" fill="{top}"/>'
        if front and s.sht:
            i = uid('s')
            o += (f'<clipPath id="{i}"><path d="{s.sill_d()}"/></clipPath>'
                  f'<rect clip-path="url(#{i})" x="{f(s.sx0)}" y="{f(s.y1 + s.sht)}" width="{f(s.sx1 - s.sx0)}" height="{f(s.sh)}" fill="{front}"/>')
        return o

    def frame(s, col):
        return f'<path fill-rule="evenodd" d="{s.frame_d()}" fill="{col}"/>' if s.t else ''

    def head_shadow(s, col, k=None):
        """the frame's shadow on the glass: the opening minus itself moved down-right (light from the upper left)"""
        k = k if k is not None else s.t * 0.5
        i = uid('h')
        return (f'<mask id="{i}"><path d="{s.opening()}" fill="#fff"/><path transform="translate({f(k*0.55)} {f(k)})" d="{s.opening()}" fill="#000"/></mask>'
                f'<rect width="{s.n}" height="{s.n}" fill="{col}" mask="url(#{i})"/>')

    # --- scenes (each clipped to the opening) -------------------------------------------------------------------
    def day(s, sky=CARD, sun=GOLD, bands=(SEA1, SEA2, SEA3)):
        i, cp = s.clip()
        hz = s.y0 + s.H * 0.64
        if s.level == 'S': hz = round(hz)
        if s.level == 'M': hz = round(hz)
        h = s.y1 - hz
        sr = s.W * 0.21
        sx = s.x0 + s.W * 0.34
        if s.level == 'L':
            b = (f'<rect x="0" y="{f(hz)}" width="{s.n}" height="{f(h*0.22)}" fill="{bands[0]}"/>'
                 f'<rect x="0" y="{f(hz+h*0.22)}" width="{s.n}" height="{f(h*0.26)}" fill="{bands[1]}"/>'
                 f'<rect x="0" y="{f(hz+h*0.48)}" width="{s.n}" height="{f(h)}" fill="{bands[2]}"/>')
        elif s.level == 'M':
            b = (f'<rect x="0" y="{f(hz)}" width="{s.n}" height="1" fill="{bands[0]}"/>'
                 f'<rect x="0" y="{f(hz+1)}" width="{s.n}" height="2" fill="{bands[1]}"/>'
                 f'<rect x="0" y="{f(hz+3)}" width="{s.n}" height="{s.n}" fill="{bands[2]}"/>')
        else:
            sr = 2.3; sx = s.x0 + 3
            b = (f'<rect x="0" y="{f(hz)}" width="{s.n}" height="1" fill="{bands[0]}"/>'
                 f'<rect x="0" y="{f(hz+1)}" width="{s.n}" height="{s.n}" fill="{bands[2]}"/>')
        return (f'{cp}<g clip-path="url(#{i})"><rect width="{s.n}" height="{s.n}" fill="{sky}"/>'
                f'<circle cx="{f(sx)}" cy="{f(hz)}" r="{f(sr)}" fill="{sun}"/><g shape-rendering="{"crispEdges" if s.level != "L" else "auto"}">{b}</g></g>')

    def lit(s, glass=LAMP, pool=LAMP2, bar=LABD, bw=None):
        """21:00 from outside: the lamp is on.  One tonal step: the lower panes (nearer the lamp) a little warmer."""
        i, cp = s.clip()
        bw = bw or {'L': 2.2, 'M': 2, 'S': 1}[s.level]
        sy = s.spring
        if s.level != 'L': sy = round(sy)
        pool_ = f'<rect x="0" y="{f(sy)}" width="{s.n}" height="{s.n}" fill="{pool}"/>' if pool else ''
        bars = (f'<rect x="{f(s.cx - bw/2)}" y="0" width="{f(bw)}" height="{s.n}" fill="{bar}"/>'
                f'<rect x="0" y="{f(sy - (bw/2 if s.level == "L" else 0))}" width="{s.n}" height="{f(bw)}" fill="{bar}"/>')
        return f'{cp}<g clip-path="url(#{i})"><rect width="{s.n}" height="{s.n}" fill="{glass}"/>{pool_}{bars}</g>'

    def night(s, sky=NIGHT, moon_col=GOLD, show_moon=True):
        i, cp = s.clip()
        m = ''
        if show_moon:
            if s.level == 'L':
                m = f'<path d="{moon(s.x1 - s.W * 0.27, s.y0 + s.W * 0.33, s.W * 0.12, 0.6, -40)}" fill="{moon_col}"/>'
            elif s.level == 'M':
                m = pix2(MOON32, int(s.x1) - 5, int(s.y0) + 3, moon_col)
        return f'{cp}<g clip-path="url(#{i})"><rect width="{s.n}" height="{s.n}" fill="{sky}"/>{m}</g>'

    # --- the cat ------------------------------------------------------------------------------------------------
    def cat(s, col, tail=True, scarf_col=GOLD, tilt=5, wk=0.58, tail_col=None, dx=0):
        """seated on the sill (base on the sill's top), 0.58 of the opening wide, head turned 5 deg toward the moon"""
        if s.level == 'S':
            return self_cat16(s, col)
        k = s.W * wk / 109
        if s.level == 'M':
            return pix2(CAT32, int(s.cx - 6 + dx), int(s.y1) - 14, col, 0.5)
        cx = s.cx + dx
        o = f'<path d="{cat_path(tilt=tilt, ox=cx, oy=s.y1 + 0.02, k=k)}" fill="{col}"/>'
        if tail and s.level == 'L':
            # the tail leaves the right haunch, slides over the edge and hangs down the sill's front, tip turned out
            d, sw = cat_tail(cx, s.y1, k, drop=(s.sh - 0.2) / k, w=10.5)
            o += f'<path d="{d}" fill="none" stroke="{tail_col or col}" stroke-width="{f(sw)}" stroke-linecap="round" stroke-linejoin="round"/>'
        if scarf_col and s.level == 'L':
            o += f'<path d="{scarf(cx, s.y1, k)}" fill="{scarf_col}"/>'
        return o


def self_cat16(s, col):
    """16 px: drawn pixel by pixel. 6 wide on the 8-wide opening, base on the sill.  Ears are single pixels set one
    row above the head, so they read as two points and not as a flat top."""
    rows = ['#....#',
            '##..##',
            '######',
            '######',
            '.####.',
            '.####.',
            '######',
            '######']
    ox = int(s.cx - 3); oy = int(s.y1 - len(rows))
    return f'<g shape-rendering="crispEdges">{pix(rows, ox, oy, col)}</g>'


G64 = lambda: G(64, 26, 34, 3, 4, 1.6, 3, 11.5)
G32 = lambda: G(32, 14, 18, 2, 2, 1, 2, 5, level='M')
G16 = lambda: G(16, 8, 10, 1, 1, 0, 1, 2, level='S')
