"""Round 3 — the hybrid, pushed.
System = route A (one framed window, two-face sill, three hours).  연구실 takes B's single lit pane.  The Log app icon takes C's
cat scale (the window grows so the cat stands 0.70 of the opening wide).
Two levels:
  deep  (app icons, >= 48 px): glass panes with refraction at the edges, an inner rim of light (upper left), a soft sheen,
        a bevelled paper frame, two-layer shadow, lamp glow and spill, the cat lit from the upper left with a warm rim.
        One light source, upper left, as the cover card.  No gloss streak, no rainbow.
  flat  (16 / 32 / in-UI marks / lockups): no effects, every edge on the pixel where it can be.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from win import G
import parts as r2

SKY = '#F2E2C4'      # 17:00 sky, flat: one step deeper than the paper frame (fixes frame/sky melting)
SKY_T = '#F7EEDD'    # top of the deep sky
SKY_B = '#F1D3A4'    # near the horizon: the low sun warms it
DARKPANE = '#1C2766' # an unlit pane at night (navy, a step above the frame's shadow)
NIGHT2 = r2.NIGHT2
RIM = '#F6CF7E'      # warm rim on the cat (lamp)


def U(p): return uid(p)


# ------------------------------------------------------------------------------------------------------------- geometry
def geo(p, n):
    if n == 64:
        if p == 'log':   # C's scale: the window grows so the cat is big
            return G(64, 34, 41, 3.2, 4.4, 1.7, 3.0, 6.9)
        return G(64, 30, 39, 3.4, 4.6, 1.8, 3.4, 8.6)
    if n == 32:
        if p == 'log':
            return G(32, 16, 19, 2, 2, 1, 2, 4, level='M')
        return G(32, 14, 18, 2, 2, 1, 2, 5, level='M')
    return G(16, 10, 11, 0, 1, 0, 1, 2, level='S')


# ------------------------------------------------------------------------------------------------------------- material
def blur(sd):
    i = U('b'); return i, f'<filter id="{i}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{f(sd)}"/></filter>'


def two_shadows(d, n=64, k=1.0):
    """contact shadow (tight, dark) + ambient (wide, soft), both falling down-right"""
    a, fa = blur(0.7 * k); b, fb = blur(3.2 * k)
    return (fa + fb + f'<path d="{d}" transform="translate({f(0.5*k)} {f(1.1*k)})" fill="#000" fill-opacity=".34" filter="url(#{a})"/>'
            f'<path d="{d}" transform="translate({f(1.6*k)} {f(4.2*k)})" fill="#000" fill-opacity=".30" filter="url(#{b})"/>')


def bevel_frame(g, base=PAPER, lo='#E2D7C0'):
    """the paper frame as a moulding: lit on its upper-left faces, a step darker lower right; a hairline highlight on the
    outer upper-left edge and a hairline shade on the inner upper-left edge (the frame steps down into the glass)"""
    gi = U('g'); ci = U('c')
    d = g.frame_d()
    o = (f'<linearGradient id="{gi}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="{base}"/>'
         f'<stop offset="1" stop-color="{lo}"/></linearGradient>'
         f'<path fill-rule="evenodd" d="{d}" fill="url(#{gi})"/>')
    # inner reveal: a thin band inside the frame, shaded on the upper left (the frame stands proud of the glass)
    o += f'<clipPath id="{ci}"><path d="{g.opening()}"/></clipPath>'
    return o


def glass(g, scene, n=64, dark=False, strength=1.0):
    """liquid-glass pane over `scene` (already clipped to the opening):
       - refraction: near the edge the view is magnified 7 % (a lens band 2.6 wide, feathered)
       - inner rim: a bright line along the upper-left inside edge, fading by the springline; a fainter one lower right
       - sheen: a broad soft light falling from the upper left, never a hard streak
       - inner shadow where the frame meets the glass"""
    op = g.opening()
    ci, mi = U('c'), U('m')
    bi, bf = blur(0.45)
    cx, cy = g.cx, (g.y0 + g.y1) / 2
    k = 1.045
    o = f'<clipPath id="{ci}"><path d="{op}"/></clipPath>'
    # lens band
    inset = arch(g.x0 + 1.9, g.x1 - 1.9, g.y0 + 1.9, g.y1 - 0.6, 'semi')
    o += (f'{bf}<mask id="{mi}" maskUnits="userSpaceOnUse" x="0" y="0" width="{n}" height="{n}"><path d="{op}" fill="#fff"/>'
          f'<path d="{inset}" fill="#000" filter="url(#{bi})"/></mask>'
          f'<g clip-path="url(#{ci})"><g mask="url(#{mi})" opacity=".9"><g transform="translate({f(cx)} {f(cy)}) scale({k}) translate({f(-cx)} {f(-cy)})">{scene}</g></g></g>')
    # sheen
    si = U('s')
    o += (f'<linearGradient id="{si}" gradientUnits="userSpaceOnUse" x1="{f(g.x0)}" y1="{f(g.y0)}" x2="{f(g.x1)}" y2="{f(g.y1)}">'
          f'<stop offset="0" stop-color="#fff" stop-opacity="{f((.30 if dark else .34) * strength)}"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/>'
          f'<stop offset=".8" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="{f(.10 * strength)}"/></linearGradient>'
          f'<g clip-path="url(#{ci})"><rect width="{n}" height="{n}" fill="url(#{si})"/></g>')
    # inner shadow under the frame (upper left)
    o += r2.inner_shadow(op, n, 0.9, 1.4, 1.0, .34 if not dark else .5)
    # rims
    ri, rf = U('r'), U('f')
    o += (f'<linearGradient id="{ri}" gradientUnits="userSpaceOnUse" x1="{f(g.x0)}" y1="{f(g.y0)}" x2="{f(g.x1)}" y2="{f(g.y1)}">'
          f'<stop offset="0" stop-color="#fff" stop-opacity="{f(.95 * strength)}"/><stop offset=".38" stop-color="#fff" stop-opacity="0"/>'
          f'<stop offset=".78" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="{f(.45 * strength)}"/></linearGradient>'
          f'<filter id="{rf}" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".22"/></filter>'
          f'<g clip-path="url(#{ci})"><path d="{arch(g.x0 + 1.25, g.x1 - 1.25, g.y0 + 1.25, g.y1 + 3, "semi")}" fill="none" stroke="url(#{ri})" stroke-width=".7" filter="url(#{rf})"/></g>')
    return o


def wall(n, base, warm=None):
    o = r2.wall(n, base, 0.07, 0.10)
    if warm:   # a pool of light on the wall around a lit window
        i, fl = blur(7)
        o += fl + f'<ellipse cx="{f(warm[0])}" cy="{f(warm[1])}" rx="{f(warm[2])}" ry="{f(warm[2]*1.15)}" fill="{GOLD}" fill-opacity=".30" filter="url(#{i})"/>'
    return o


def sill_deep(g, top=PAPER, front='#E3D9C4', light=None):
    """the sill: lit top face (with a highlight on its front edge), shaded front, a pool of light on the top if given"""
    o = g.sill(top, front)
    o += f'<rect x="{f(g.sx0 + 0.4)}" y="{f(g.y1 + g.sht - 0.35)}" width="{f(g.sx1 - g.sx0 - 0.8)}" height=".35" fill="#fff" fill-opacity=".9"/>'
    if light:
        i, fl = blur(1.3)
        o += fl + f'<rect x="{f(light[0])}" y="{f(g.y1 + 0.2)}" width="{f(light[1])}" height="{f(g.sht * 0.8)}" fill="{light[2]}" fill-opacity=".85" filter="url(#{i})"/>'
    return o


# ------------------------------------------------------------------------------------------------------------- the cat (deep)
def cat_deep(g, k, cx, base, tilt=5, tail=True):
    d = cat_path(tilt=tilt, ox=cx, oy=base, k=k)
    gi, mi, ci = U('g'), U('m'), U('c')
    bi, bf = blur(0.45)
    o = (f'<linearGradient id="{gi}" gradientUnits="userSpaceOnUse" x1="{f(cx - 40*k)}" y1="{f(base - 150*k)}" x2="{f(cx + 50*k)}" y2="{f(base)}">'
         f'<stop offset="0" stop-color="#FFFFFF"/><stop offset=".5" stop-color="{PAPER}"/><stop offset="1" stop-color="#E4DCCB"/></linearGradient>')
    # soft shadow of the cat on the glass/sill (down-right)
    sb, sf = blur(1.4)
    o += sf + f'<path d="{d}" transform="translate(1 1.4)" fill="#000" fill-opacity=".35" filter="url(#{sb})"/>'
    if tail:
        td, tw = cat_tail(cx, base, k, drop=(g.sh - 0.3) / k, w=10.5)
        o += f'<path d="{td}" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="{f(tw)}" stroke-linecap="round" transform="translate(.6 .9)"/>'
        o += f'<path d="{td}" fill="none" stroke="url(#{gi})" stroke-width="{f(tw)}" stroke-linecap="round"/>'
    o += f'<path d="{d}" fill="url(#{gi})"/>'
    # warm rim on the upper-left edges: the cat minus itself moved down-right, softened
    o += (f'{bf}<clipPath id="{ci}"><path d="{d}"/></clipPath><mask id="{mi}" maskUnits="userSpaceOnUse" x="0" y="0" width="64" height="64">'
          f'<path d="{d}" fill="#fff"/><path d="{d}" transform="translate({f(1.1)} {f(0.9)})" fill="#000" filter="url(#{bf.split(chr(34))[1]})"/></mask>'
          f'<g clip-path="url(#{ci})"><rect width="64" height="64" fill="{RIM}" mask="url(#{mi})" opacity=".95"/></g>')
    o += f'<path d="{scarf(cx, base, k)}" fill="{GOLD}"/>'
    o += f'<path d="{scarf(cx, base, k)}" fill="none" stroke="#B9851B" stroke-opacity=".5" stroke-width=".3"/>'
    return o


# ------------------------------------------------------------------------------------------------------------- products, deep
def deep(p, full=False):
    n = 64
    g = geo(p, 64)
    unit = g.opening(g.t) + g.sill_d()
    if p == 'site':
        si = U('sk')
        sky = (f'<linearGradient id="{si}" gradientUnits="userSpaceOnUse" x1="0" y1="{f(g.y0)}" x2="0" y2="{f(g.y0 + g.H*0.64)}">'
               f'<stop offset="0" stop-color="{SKY_T}"/><stop offset="1" stop-color="{SKY_B}"/></linearGradient>')
        scene = g.day(sky=f'url(#{si})')
        # the sun's glow on the sky
        gi, gf = blur(2.6)
        hz = g.y0 + g.H * 0.64
        ci = U('c')
        ck = U('c')
        glow = (f'{gf}<clipPath id="{ck}"><rect x="0" y="0" width="64" height="{f(hz)}"/></clipPath><clipPath id="{ci}"><path d="{g.opening()}"/></clipPath><g clip-path="url(#{ck})"><g clip-path="url(#{ci})"><circle cx="{f(g.x0 + g.W*0.34)}" cy="{f(hz)}" r="{f(g.W*0.34)}" fill="{GOLD}" fill-opacity=".38" filter="url(#{gi})"/></g></g>')
        body = (sky + two_shadows(unit) + bevel_frame(g) + scene + glow + glass(g, sky + scene, n) +
                sill_deep(g, light=(g.x0 + 2, g.W * 0.6, '#FFF4DA')))
        bg = INK
        wl = wall(n, bg)
    elif p == 'lab':
        body, bg = lab_deep(g), LAB
        wl = wall(n, bg, warm=(g.x0 + g.W * 0.25, g.y1 - 6, 15))
    else:
        bg = CARD
        wl = wall(n, bg)
        ni = U('n')
        sky = (f'<radialGradient id="{ni}" gradientUnits="userSpaceOnUse" cx="{f(g.cx + g.W*0.19)}" cy="{f(g.y0 + g.W*0.17)}" r="{f(g.H)}">'
               f'<stop offset="0" stop-color="#34479A"/><stop offset=".55" stop-color="{NIGHT2}"/><stop offset="1" stop-color="#182258"/></radialGradient>')
        i, cp = g.clip()
        mx, my, mr = g.cx + g.W * 0.19, g.y0 + g.W * 0.17, g.W * 0.08
        gb, gf = blur(2.2)
        scene = (f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="url(#{ni})"/>{gf}'
                 f'<circle cx="{f(mx)}" cy="{f(my)}" r="{f(mr*2.1)}" fill="#F7E3AE" fill-opacity=".28" filter="url(#{gb})"/>'
                 f'<path d="{moon(mx, my, mr, 0.6, -40)}" fill="{GOLD}"/></g>')
        k = g.W * 0.62 / 109
        frame_navy = bevel_frame(g, NAVY, '#0E1636').replace('stop-color="#FFFFFF"', 'stop-color="#2A3A7E"')
        body = (sky + two_shadows(unit) + frame_navy + scene + glass(g, sky + scene, n, dark=True) +
                g.sill('#22306F', '#111A42') + f'<rect x="{f(g.sx0 + .4)}" y="{f(g.y1 + g.sht - .3)}" width="{f(g.sx1 - g.sx0 - .8)}" height=".3" fill="#5E6FB8" fill-opacity=".8"/>' +
                cat_deep(g, k, g.cx, g.y1 + 0.02))
    if full == 'body':
        return body
    inner = wl + body
    if full:
        return svg(inner, '0 0 64 64')
    return svg(r2.tileclip(64, inner), '0 0 64 64')


def lab_deep(g):
    """21:00 from outside: three panes dark glass reflecting the night, the lower-left pane lit by the desk lamp"""
    i, cp = g.clip()
    bw = 2.4
    sy = g.spring
    lit_x0, lit_x1, lit_y0, lit_y1 = g.x0, g.cx - bw / 2, sy + bw / 2, g.y1
    li = U('l')
    lit = (f'<radialGradient id="{li}" gradientUnits="userSpaceOnUse" cx="{f(lit_x0 + 3)}" cy="{f(lit_y1 - 2)}" r="{f(g.H*0.7)}">'
           f'<stop offset="0" stop-color="#FFF6DC"/><stop offset=".35" stop-color="{LAMP2}"/><stop offset="1" stop-color="#E9AE3C"/></radialGradient>')
    di = U('d')
    dark = (f'<linearGradient id="{di}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26347E"/><stop offset="1" stop-color="{DARKPANE}"/></linearGradient>')
    scene = (f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="url(#{di})"/>'
             f'<rect x="{f(lit_x0 - 1)}" y="{f(lit_y0)}" width="{f(lit_x1 - lit_x0 + 1)}" height="{f(lit_y1 - lit_y0 + 1)}" fill="url(#{li})"/></g>')
    # the lit pane throws light: a glow over the bars and onto the sill
    gb, gf = blur(2.4)
    glow = (f'{gf}<g clip-path="url(#{i})"><rect x="{f(lit_x0)}" y="{f(lit_y0)}" width="{f(lit_x1 - lit_x0)}" height="{f(lit_y1 - lit_y0)}" fill="{LAMP}" fill-opacity=".55" filter="url(#{gb})"/></g>')
    bars = (f'<g clip-path="url(#{i})"><rect x="{f(g.cx - bw/2)}" y="0" width="{f(bw)}" height="64" fill="{PAPER}"/>'
            f'<rect x="0" y="{f(sy - bw/2)}" width="64" height="{f(bw)}" fill="{PAPER}"/>'
            # bars are lit from the lamp side: their faces toward the lit pane warm, the rest in shade
            f'<rect x="{f(g.cx - bw/2)}" y="{f(sy + bw/2)}" width=".6" height="64" fill="{LAMP2}" fill-opacity=".9"/>'
            f'<rect x="0" y="{f(sy + bw/2 - .6)}" width="{f(g.cx - bw/2)}" height=".6" fill="{LAMP2}" fill-opacity=".9"/>'
            f'<rect x="{f(g.cx + bw/2 - .5)}" y="0" width=".5" height="64" fill="#C9BEA6"/></g>')
    unit = g.opening(g.t) + g.sill_d()
    return (lit + dark + two_shadows(unit) + bevel_frame(g) + scene + glow + glass(g, scene, 64, dark=True, strength=.9) + bars +
            sill_deep(g, light=(g.x0 - 1, g.W * 0.55, LAMP2)))


# ------------------------------------------------------------------------------------------------------------- flat
def flat_body(p, n, ground='tile'):
    g = geo(p, n)
    dark = ground in ('tile', 'dark')
    if p == 'site':
        fr = PAPER if dark else INK2
        o = (g.frame(fr) if n != 16 else '') + g.day(sky=SKY)
        if n == 64 and dark:
            o += f'<path d="{g.opening()}" fill="none" stroke="{INK}" stroke-opacity=".22" stroke-width=".7"/>'
        o += g.sill(fr, SILL if (dark and n != 16) else None)
        return o
    if p == 'lab':
        return lab_flat(g, n, ground)
    # log
    fr = NAVY if ground != 'dark' else PAPER
    i, cp = g.clip()
    o = (g.frame(fr) if n != 16 else '') + f'{cp}<g clip-path="url(#{i})"><rect width="{n}" height="{n}" fill="{NIGHT2}"/></g>'
    if n == 64:
        mx, my, mr = g.cx + g.W * 0.19, g.y0 + g.W * 0.17, g.W * 0.08
        o += f'<path d="{moon(mx, my, mr, 0.6, -40)}" fill="{GOLD}"/>'
        o += g.sill(fr, None)
        k = g.W * 0.62 / 109
        td, tw = cat_tail(g.cx, g.y1, k, drop=(g.sh - 0.3) / k, w=10.5)
        o += (f'<path d="{td}" fill="none" stroke="{PAPER}" stroke-width="{f(tw)}" stroke-linecap="round"/>'
              f'<path d="{cat_path(5, g.cx, g.y1 + 0.02, k)}" fill="{PAPER}"/><path d="{scarf(g.cx, g.y1, k)}" fill="{GOLD}"/>')
    elif n == 32:
        o += g.sill(fr, None) + pix2(CAT32, int(g.cx) - 6, int(g.y1) - 14, PAPER, 0.5)
    else:
        o += g.sill(fr, None) + pix2(CAT16, int(g.cx) - 4, int(g.y1) - 8, PAPER, 0.5)
    return o


def lab_flat(g, n, ground):
    dark = ground in ('tile', 'dark')
    fr = PAPER if dark else LAB
    pane = DARKPANE if ground == 'tile' else (LABINK if ground == 'dark' else '#C9D0F5')
    lit = GOLD if n != 64 else LAMP2
    if n == 16:
        # 16: a 1 px paper frame is kept here (without it the dark panes melt into the indigo tile)
        o = f'<path d="{arch(2, 14, 2, 13, "semi")}" fill="{fr}"/>'
        o += f'<g shape-rendering="crispEdges"><rect x="1" y="13" width="14" height="1" fill="{fr}"/></g>'
        i = U('c')
        o += f'<clipPath id="{i}"><path d="{arch(3, 13, 3, 13, "semi")}"/></clipPath><g clip-path="url(#{i})" shape-rendering="crispEdges">'
        o += f'<rect x="3" y="3" width="4" height="5" fill="{pane}"/><rect x="9" y="3" width="4" height="5" fill="{pane}"/>'
        o += f'<rect x="3" y="9" width="4" height="4" fill="{lit}"/><rect x="9" y="9" width="4" height="4" fill="{pane}"/></g>'
        return o
    bw = 2.2 if n == 64 else 2
    sy = g.spring if n == 64 else round(g.spring)
    i, cp = g.clip()
    hb = bw / 2 if n == 64 else 1
    o = g.frame(fr) + f'{cp}<g clip-path="url(#{i})"><rect width="{n}" height="{n}" fill="{pane}"/>'
    o += f'<rect x="{f(g.x0)}" y="{f(sy + hb)}" width="{f(g.cx - g.x0)}" height="{n}" fill="{lit}"/>'
    o += f'<rect x="{f(g.cx - bw/2)}" y="0" width="{f(bw)}" height="{n}" fill="{fr}"/><rect x="0" y="{f(sy - (bw/2 if n == 64 else 1))}" width="{n}" height="{f(bw)}" fill="{fr}"/></g>'
    o += g.sill(fr, SILL if (dark and n == 64) else None)
    return o


TILE = {'site': INK, 'lab': LAB, 'log': CARD}


def flat_icon(p, n):
    r = 3.5 if n == 16 else n * 0.225
    return svg(tile(n, TILE[p], r) + flat_body(p, n), f'0 0 {n} {n}')


def glyph(p, ground):
    g = geo(p, 64)
    if ground == 'mono':
        return svg(mono_body(p, g), f'{f(g.sx0)} {f(g.top)} {f(g.sx1 - g.sx0)} {f(g.bot - g.top)}'), (g.sx0, g.top, g.sx1, g.bot, g.y1)
    b = flat_body(p, 64, ground)
    return svg(b, f'{f(g.sx0)} {f(g.top)} {f(g.sx1 - g.sx0)} {f(g.bot - g.top)}'), (g.sx0, g.top, g.sx1, g.bot, g.y1)


def mask(p):
    """maskable: full-bleed wall, the art scaled 0.8 about the centre (inside the 80 % safe circle)"""
    return svg(r2.wall(64, TILE[p], 0.07, 0.10) + f'<g transform="translate(6.4 6.2) scale(.8)">{deep(p, "body")}</g>', '0 0 64 64')


# 16 / 32 cats for the bigger Log window
CAT16B = ['.#......#.', '.##....##.', '.###..###.', '.########.', '.########.', '..######..', '.########.', '##########', '##########']
CAT32B = ['..#........#..', '..##......##..', '..###....###..', '..##########..', '..##########..', '..##########..', '..+########+..',
          '...########...', '...########...', '..+########+..', '.+##########+.', '.############.', '+############+', '##############',
          '##############', '##############']


# Log 16 geometry: opening 12 wide (no frame), so the cat can be 10 wide
def _geo16_log():
    return G(16, 12, 11, 0, 1, 0, 1, 2, level='S')


_geo = geo
def geo(p, n):  # noqa: F811
    if n == 16 and p == 'log':
        return _geo16_log()
    return _geo(p, n)


def mono_body(p, g, c='currentColor'):
    """one colour: frame + sill always; inside, only the one thing that names the hour is solid"""
    i, cp = g.clip()
    o = g.frame(c) + g.sill(c, None) + cp + f'<g clip-path="url(#{i})">'
    if p == 'site':
        hz = g.y0 + g.H * 0.64
        sr, sx = g.W * 0.2, g.x0 + g.W * 0.36
        gap = 1.5
        o += f'<rect x="0" y="{f(hz + gap)}" width="64" height="64" fill="{c}"/>'
        o += f'<path d="M{f(sx - sr)} {f(hz)}A{f(sr)} {f(sr)} 0 0 1 {f(sx + sr)} {f(hz)}Z" fill="{c}"/>'
    elif p == 'lab':
        bw = 2.2
        o += f'<rect x="{f(g.cx - bw/2)}" y="0" width="{f(bw)}" height="64" fill="{c}"/><rect x="0" y="{f(g.spring - bw/2)}" width="64" height="{f(bw)}" fill="{c}"/>'
        o += f'<rect x="0" y="{f(g.spring)}" width="{f(g.cx)}" height="64" fill="{c}"/>'
    else:
        k = g.W * 0.62 / 109
        mx, my, mr = g.cx + g.W * 0.19, g.y0 + g.W * 0.17, g.W * 0.08
        o += f'<path d="{moon(mx, my, mr, 0.6, -40)}" fill="{c}"/><path d="{cat_path(5, g.cx, g.y1 + 0.02, k)}" fill="{c}"/>'
    o += '</g>'
    if p == 'log':
        k = g.W * 0.62 / 109
        td, tw = cat_tail(g.cx, g.y1, k, drop=(g.sh - 0.3) / k, w=10.5)
        o += f'<path d="{td}" fill="none" stroke="{c}" stroke-width="{f(tw)}" stroke-linecap="round"/>'
    return o
