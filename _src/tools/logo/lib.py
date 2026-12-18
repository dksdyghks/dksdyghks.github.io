"""r2 geometry: arch constructions, sill, reveal, the seated cat (back view).  All shapes are plain path data."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *          # palette, svg helpers, outlines from the site's fonts   (round-1 kit, unchanged)

NIGHT = '#1B2A63'          # between --navy and sea-3: the sky at 01:28 (one tonal step above NAVY)
LAMP = '#F7E3AE'           # paper warmed by the desk lamp: GOLD at 35 % on PAPER
LAMP2 = '#F1D27F'          # the pool of lamp light (GOLD at 62 % on PAPER) — the one tonal step in the lit window
SILL = '#E9E1CF'           # the sill's front face in shade (CARD darkened 5 %)
INKW = '#26231E'           # the wall beside a window at night, one step above INK


# ------------------------------------------------------------------------------------------------------------------
# arches.  Every arch is built on the opening's width w and its height h (springline = where the head begins).
def arch(x0, x1, y0, y1, kind='semi', rb=0.0, rise=None):
    """closed path of an arched opening: x0..x1 wide, crown at y0, foot at y1.
    kind: semi (Roman: head = half circle), pointed (two arcs, radius = rise factor * w), segment (flat arc, rise given),
          ogee is not offered.  rb = radius of the two foot corners."""
    w = x1 - x0; cx = (x0 + x1) / 2
    foot = (f'V{f(y1-rb)}' + (f'A{f(rb)} {f(rb)} 0 0 1 {f(x1-rb)} {f(y1)}' if rb else '') + f'H{f(x0+rb)}' +
            (f'A{f(rb)} {f(rb)} 0 0 1 {f(x0)} {f(y1-rb)}' if rb else '') + 'Z')
    if kind == 'semi':
        r = w / 2; sy = y0 + r
        return f'M{f(x0)} {f(sy)}A{f(r)} {f(r)} 0 0 1 {f(x1)} {f(sy)}' + foot
    if kind == 'pointed':                       # equilateral-ish: radius = k * w, centres on the springline
        k = rise or 0.82; R = k * w
        # the two arcs meet at the crown on the axis; springline sy below the crown by sqrt(R^2 - (R - w/2)^2)
        hgt = math.sqrt(R * R - (R - w / 2) ** 2); sy = y0 + hgt
        return f'M{f(x0)} {f(sy)}A{f(R)} {f(R)} 0 0 1 {f(cx)} {f(y0)}A{f(R)} {f(R)} 0 0 1 {f(x1)} {f(sy)}' + foot
    if kind == 'segment':                       # a shallow arc of rise s
        s = rise or w * 0.22; R = (w * w / 4 + s * s) / (2 * s); sy = y0 + s
        return f'M{f(x0)} {f(sy)}A{f(R)} {f(R)} 0 0 1 {f(x1)} {f(sy)}' + foot
    if kind == 'rect':
        return f'M{f(x0)} {f(y0)}H{f(x1)}' + foot
    raise ValueError(kind)


def ring(outer, inner):
    """a frame: outer path with the inner cut out (even-odd)"""
    return f'<path fill-rule="evenodd" d="{outer}{inner}"'


# ------------------------------------------------------------------------------------------------------------------
# the cat, seated, seen from behind, looking out of the window.
# Drawn on a 100-unit haunch width (base from x -50 to 50 at y 0, up is negative), 158 to the ear tips.
#   haunch widest  54 at y -20        (wider than the base: the haunches spill over the paws, then tuck in)
#   shoulder       37 at y -66
#   neck           24 at y -95        (the narrowest point: where the scarf sits)
#   cheek          31 at y -114       (head 62 wide: 0.62 of the haunch, measured from real back-view photographs)
#   ear            base 27..10, tip at (30, -158): the outer edge stands almost upright, continuing the cheek,
#                  the inner edge falls toward the crown; tips are rounded by 2.4 so they do not spike at 16 px
_R = [  # right half, from the base corner up to the crown.  (cubic segments: c1, c2, end)  or ('L', end)
    ('M', (0, 0)), ('L', (44, 0)),
    ('C', (50, 0), (54.5, -7), (54.5, -20)),
    ('C', (54.5, -38), (45, -55), (37, -66)),
    ('C', (31, -74.5), (25.5, -84), (24.5, -95)),
    ('C', (29.5, -98), (33.6, -104), (33.6, -113)),         # cheek: the jowls make the head wider than tall
    ('C', (33.6, -120), (32.6, -125.5), (31, -129.5)),
    ('L', (33.2, -152.8)),                                    # ear, outer edge: leans out 2.2 over 23
    ('C', (33.5, -156.4), (30.6, -158), (28.6, -156)),        # the rounded tip (r ~2.4)
    ('L', (8.6, -140.6)),                                     # ear, inner edge falls to the crown
    ('C', (5.8, -142.6), (2.8, -143.2), (0, -143.2)),
]


def _mirror(seg):
    k, *pts = seg
    return (k, *[(-x, y) for x, y in pts])


def cat_path(tilt=0.0, ox=0, oy=0, k=1.0, neck_y=-95, flip=False):
    """full outline. tilt (degrees) turns the head about the neck (positive = toward the viewer's right).
    returns path data, placed with the base centre at (ox, oy) and scaled by k."""
    right = _R
    left = [_mirror(s) for s in reversed(right)]
    # build an ordered list of points: right side upward, then left side downward
    segs = []
    for s in right[1:]:
        segs.append(s)
    # left side downward: reverse each segment's direction
    lpts = []
    rr = [(s[0], s[1:]) for s in right]
    ends = [p[-1] for _, p in rr]
    for i in range(len(rr) - 1, 0, -1):
        kind, pts = rr[i]
        start = ends[i - 1]
        if kind == 'C':
            c1, c2, e = pts
            lpts.append(('C', (-c2[0], c2[1]), (-c1[0], c1[1]), (-start[0], start[1])))
        else:
            lpts.append(('L', (-start[0], start[1])))
    allsegs = segs + lpts

    def T(p):
        x, y = p
        if flip: x = -x
        if tilt:
            # rotate about the neck, weighted by height above it (smooth): body stays put, the head turns
            t = max(0.0, min(1.0, (neck_y + 6 - y) / 22.0))
            t = t * t * (3 - 2 * t)
            a = math.radians(tilt * t)
            px, py = 0, neck_y
            dx, dy = x - px, y - py
            x, y = px + dx * math.cos(a) - dy * math.sin(a), py + dx * math.sin(a) + dy * math.cos(a)
        return ox + x * k, oy + y * k
    d = f'M{f(T((0, 0))[0])} {f(T((0, 0))[1])}'
    for s in allsegs:
        if s[0] == 'C':
            a, b, c = (T(p) for p in s[1:])
            d += f'C{f(a[0])} {f(a[1])} {f(b[0])} {f(b[1])} {f(c[0])} {f(c[1])}'
        else:
            a = T(s[1]); d += f'L{f(a[0])} {f(a[1])}'
    return d + 'Z'


def cat_tail(ox=0, oy=0, k=1.0, drop=34, flip=False, w=11):
    """the tail: leaves the right haunch at the base, slides over the sill's edge and hangs, its tip turned out.
    drawn as a filled tapered band (so it survives one-colour and knock-out use), width w at the root, w*0.8 at the tip."""
    s = -1 if flip else 1
    # centreline: root (40,-6) -> out over the edge (60, 2) -> down (63, drop) -> tip turned out (70, drop+6)
    P = lambda x, y: (ox + s * x * k, oy + y * k)
    w0, w1 = w * k / 2, w * 0.8 * k / 2
    # build as a stroke path with round cap; callers draw it with stroke (+ a knock-out mask when needed)
    a, b, c, d_, e = P(36, -6), P(58, -6), P(62, 6), P(62, drop * 0.6), P(62, drop)
    tip = P(66 + 4, drop + 9)
    dd = (f'M{f(a[0])} {f(a[1])}C{f(b[0])} {f(b[1])} {f(c[0])} {f(c[1] - 6 * k)} {f(c[0])} {f(c[1] + 4*k)}'
          f'L{f(e[0])} {f(e[1])}Q{f(e[0])} {f(e[1] + 8 * k)} {f(tip[0])} {f(tip[1])}')
    return dd, w * k


def scarf(ox=0, oy=0, k=1.0, tilt=0.0):
    """the gold scarf of the site's own cat: a band round the neck (only drawn at 64 px and up)"""
    # a band following the neck: from (-26,-92) to (26,-92), 9 high, slightly bowed down at the middle
    P = lambda x, y: (ox + x * k, oy + y * k)
    a, b, c, d_ = P(-27.5, -95.5), P(27.5, -95.5), P(25.5, -86.5), P(-25.5, -86.5)
    m1, m2 = P(0, -91.5), P(0, -82.5)
    return (f'M{f(a[0])} {f(a[1])}Q{f(m1[0])} {f(m1[1])} {f(b[0])} {f(b[1])}L{f(c[0])} {f(c[1])}'
            f'Q{f(m2[0])} {f(m2[1])} {f(d_[0])} {f(d_[1])}Z')


def moon(cx, cy, r, phase=0.62, ang=-35):
    """crescent as one closed path (no overpainting, so it works on any ground and in one colour):
    outer circle arc and an inner arc of a circle offset by phase*r toward ang."""
    a = math.radians(ang); ox, oy = cx + phase * r * math.cos(a), cy + phase * r * math.sin(a)
    # intersections of the two circles (same radius r)
    dx, dy = ox - cx, oy - cy; dd = math.hypot(dx, dy)
    hh = math.sqrt(max(r * r - (dd / 2) ** 2, 0))
    mx, my = cx + dx / 2, cy + dy / 2
    p1 = (mx - hh * dy / dd, my + hh * dx / dd); p2 = (mx + hh * dy / dd, my - hh * dx / dd)
    return (f'M{f(p1[0])} {f(p1[1])}A{f(r)} {f(r)} 0 1 1 {f(p2[0])} {f(p2[1])}'
            f'A{f(r)} {f(r)} 0 0 0 {f(p1[0])} {f(p1[1])}Z')


def pix2(rows, ox, oy, fill, half=0.45):
    """pixel art with two levels: '#' full, '+' a half-covered pixel (drawn at `half` opacity: hand anti-aliasing)"""
    full, part = [], []
    for j, row in enumerate(rows):
        i = 0
        while i < len(row):
            ch = row[i]
            if ch in '#+':
                k = i
                while k < len(row) and row[k] == ch: k += 1
                (full if ch == '#' else part).append(f'<rect x="{ox+i}" y="{oy+j}" width="{k-i}" height="1"/>')
                i = k
            else:
                i += 1
    o = f'<g fill="{fill}" shape-rendering="crispEdges">{"".join(full)}</g>'
    if part: o += f'<g fill="{fill}" fill-opacity="{half}" shape-rendering="crispEdges">{"".join(part)}</g>'
    return o


# 16 px cat: 8 wide x 9 (ears 2 rows as true triangles, head 6, neck 4, haunch 8). Drawn for an opening 10 wide.
CAT16 = ['.#....#.', '.##..##.', '.######.', '.######.', '..####..', '.######.', '########', '########']
CAT16C = ['.#....#.', '.##..##.', '.######.', '.######.', '..####..', '.######.', '########', '########']   # one row shorter
# 32 px cat: 12 wide x 14, hand-hinted (ears 3-row triangles, head 8, neck 6, haunch 12; '+' = half pixel on the curves)
CAT32 = ['..#......#..', '..##....##..', '..###..###..', '..########..', '..########..', '..########..', '..+######+..',
         '...######...', '..+######+..', '.+########+.', '.##########.', '+##########+', '############', '############']
MOON32 = ['##.', '#..', '##.']
