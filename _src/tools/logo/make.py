"""The window marks (창): every icon of the homepage, 연구실 and the Log, drawn from the vector and written into DIR at the
paths they have in the site, so DIR can be compared with the site and copied over it.

    python3 _src/tools/logo/make.py --out DIR        (needs node with playwright, as the other icon tools here)

One window, one cat (the site's own seated cat with the gold scarf, seen from behind), three hours:
  0128.kr  17:00  the cat on the sill before a large sun setting over the sea              (cats.py, set v2)
  연구실    21:00  seen from outside: one lit pane, the cat a dark silhouette in it         (cats.py, set v3)
  Log      01:28  the cat under the moon                                                    (cats.py, set v2)
Two levels: app icons (48 px and up) have glass, light from the upper left and soft shadows; 16 / 32 px are hinted
pixel by pixel and flat.

The homepage's tab icon has four states (script.js swaps them):
  day          17:00, the cat on the sill
  away         the visitor is on another tab: the cat has left the sill (the sun goes on setting)
  night        23:00 to 05:00: the same window at night, the cat under the dark sky (the Log's hour)
  night away   at night, while the visitor is away: the moon alone in the window
"""
import sys, os, json, struct, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from cats import *
import cats
import hyb

if '--out' not in sys.argv:
    sys.exit(__doc__)
OUT = os.path.abspath(sys.argv[sys.argv.index('--out') + 1])

LABCAT32 = ['#..#', '####', '####', '.##.', '####', '####']   # 4 x 6: ears, head, neck, body — inside the lit pane


# ------------------------------------------------------------------------------------------------ homepage tab states
def site_state(n, night=False, away=False):
    g = geo(n)
    op = in_arch(g)
    L = [(lambda x, y: True, INK)]
    if g.t:
        L.append((AND(in_arch(g, g.t), lambda x, y: not op(x, y)), PAPER))
    L.append((rect(g.sx0, g.y1, g.sx1, g.bot), PAPER))
    cats_ = []
    cw, ch, rows = (8, 8, CAT16) if n == 16 else (12, 14, CAT32)
    at = (int(round(g.cx - cw / 2)), int(round(g.y1)) - ch)
    if night:
        # (at 16 the window has no frame: the night glass is a step lighter, or it would sink into the black tile)
        L.append((op, NIGHT2 if n == 32 else SEA2))
        if away:   # the moon alone: a crescent, drawn as shapes (a pixel crescent reads as a bracket)
            r = 2.6 if n == 16 else 4.2
            mx, my = g.cx, g.spring - (0.5 if n == 16 else 1)
            L.append((AND(disc(mx, my, r), lambda x, y: not disc(mx + r * .55, my - r * .35, r * .82)(x, y)), GOLD))
    else:
        hz = round(g.y0 + g.H * 0.64)
        sx, sr = g.cx, g.W * 0.45
        h = g.y1 - hz
        L += [(op, SKY), (AND(op, disc(sx, hz, sr), lambda x, y: y < hz), GOLD),
              (AND(op, rect(0, hz, n, n)), SEA1), (AND(op, rect(0, hz + max(1, round(h * .22)), n, n)), SEA2),
              (AND(op, rect(0, hz + max(2, round(h * .48)), n, n)), SEA3)]
    if not away:
        cats_.append((rows, *at, PAPER))
    return field(n, L, cats_)


def site_night64(art=True):
    """the window at night (for favicon-art-night): paper frame, night glass, the cat"""
    g = geo(64)
    d = plan('v2', 'site', g)
    i, cp = g.clip()
    b = (g.frame(PAPER) + f'{cp}<g clip-path="url(#{i})"><rect width="64" height="64" fill="{NIGHT2}"/></g>' + g.sill(PAPER, SILL) + cats.cat_white_flat(g, d))
    return svg(b, '0 0 64 64')


# ------------------------------------------------------------------------------------------------ 연구실 (set v3)
def lab32():
    """hinted 32: the window with its cross bars, one lit pane, a 4 x 6 px cat in it"""
    g = hyb.geo('lab', 32)
    s = hyb.flat_icon('lab', 32)
    pw = int(g.cx - 1 - g.x0)
    ox = int(g.x0) + (pw - 4) // 2 + (pw % 2)
    return s.replace('</svg>', pix2(LABCAT32, ox, int(g.y1) - len(LABCAT32), SIL, .5) + '</svg>')


def lab16():
    """hinted 16: the window, its bars and the lit pane only (a cat would be a smudge here)"""
    return hyb.flat_icon('lab', 16)


# ------------------------------------------------------------------------------------------------ write
def ico(pngs, path):
    data = [open(p, 'rb').read() for p in pngs]
    sizes = [int(os.path.basename(p).split('-')[-1].split('.')[0]) for p in pngs]
    off = 6 + 16 * len(data)
    head = struct.pack('<HHH', 0, 1, len(data))
    ent = b''
    for d, s in zip(data, sizes):
        ent += struct.pack('<BBBBHHII', s % 256, s % 256, 0, 0, 1, 32, len(d), off)
        off += len(d)
    open(path, 'wb').write(head + ent + b''.join(data))


def main():
    tmp = tempfile.mkdtemp(prefix='marks-')
    jobs, svgs = [], {}
    def put(rel, s, size):
        src = os.path.join(tmp, rel.replace('/', '__') + '.svg')
        open(src, 'w').write(s)
        dst = os.path.join(OUT, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        jobs.append([src, size, dst])
    # homepage (root)
    for n in (16, 32):
        put(f'favicon-{n}.png', site_state(n), n)
        put(f'favicon-{n}-sleep.png', site_state(n, away=True), n)
        put(f'favicon-{n}-night.png', site_state(n, night=True), n)
        put(f'favicon-{n}-night-sleep.png', site_state(n, night=True, away=True), n)
    put('favicon-art.png', svg(cats.body64('v2', 'site', False, 'dark'), '0 0 64 64'), 64)
    put('favicon-art-night.png', site_night64(), 64)
    put('apple-touch-icon.png', deep('v2', 'site', full=True), 180)
    put('icon-192.png', deep('v2', 'site'), 192)
    put('.ico/favicon-48.png', deep('v2', 'site'), 48)
    # 연구실 (the rooms are made from these: 1502/ and 0608/ carry the same icons)
    sh = '_src/site/shelf/'
    put(sh + 'icon-512.png', deep('v3', 'lab'), 512)
    put(sh + 'icon-192.png', deep('v3', 'lab'), 192)
    put(sh + 'apple-touch-icon.png', deep('v3', 'lab', full=True), 180)
    put(sh + 'icon-maskable-512.png', mask('v3', 'lab'), 512)
    put(sh + 'favicon-32.png', lab32(), 32)
    svgs[sh + 'icon.svg'] = deep('v3', 'lab')
    # Log
    lg = '_src/site/log/'
    put(lg + 'favicon-16.png', small('v2', 'log', 16), 16)
    put(lg + 'favicon-32.png', small('v2', 'log', 32), 32)
    put(lg + 'apple-touch-icon.png', deep('v2', 'log', full=True), 180)
    jf = os.path.join(tmp, 'jobs.json'); json.dump(jobs, open(jf, 'w'))
    subprocess.run(['node', os.path.join(HERE, 'rast.js'), jf], check=True)
    from PIL import Image   # the browser writes PNGs uncompressed-ish: the same pixels, stored smaller (lossless)
    for _, _, dst in jobs:
        Image.open(dst).save(dst, optimize=True)
    for rel, s in svgs.items():
        open(os.path.join(OUT, rel), 'w').write(s + '\n')
    ico([os.path.join(OUT, 'favicon-16.png'), os.path.join(OUT, 'favicon-32.png'), os.path.join(OUT, '.ico/favicon-48.png')], os.path.join(OUT, 'favicon.ico'))
    os.remove(os.path.join(OUT, '.ico/favicon-48.png')); os.rmdir(os.path.join(OUT, '.ico'))
    print('wrote', len(jobs) - 1 + len(svgs) + 1, 'files into', OUT)


if __name__ == '__main__':
    main()
