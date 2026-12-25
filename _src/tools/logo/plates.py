"""Cut the plates rendered by plates.cjs into the icon files of the homepage, the Log and both 연구실 rooms.
python3 plates.py RENDERED_DIR REPO_ROOT  (then run _src/sync-research.py --write for the rooms' release lists)"""
import json
import sys
from PIL import Image

d, repo = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'
INK = (18, 17, 16)


def im(k):
    return Image.open(d + k + '.png').convert('RGBA')


def save(img, paths, size=None, opaque=False):
    if size:
        img = img.resize((size, size), Image.LANCZOS)
    if opaque:  # apple-touch and maskable icons must have no transparency
        bg = Image.new('RGB', img.size, INK); bg.paste(img, (0, 0), img); img = bg
    for p in paths:
        img.save(repo + p, optimize=True)


save(im('0128-S'), ['favicon-16.png', '_src/site/log/favicon-16.png'], 16)
save(im('0128-M'), ['favicon-32.png', '_src/site/log/favicon-32.png'], 32)
save(im('0128-L'), ['icon-192.png'], 192)
save(im('0128-Q'), ['apple-touch-icon.png', '_src/site/log/apple-touch-icon.png'], 180, opaque=True)
im('0128-M').save(repo + 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
ROOMS = json.load(open(repo + '_src/rooms.json'))
for r in [*ROOMS['rooms'], ROOMS['any']]:  # each room its own plate; the shared source holds the main room's, rooms/ the one without a number (r/)
    key, dirs = 'room-' + r['dir'], ['_src/site/rooms/' if r is ROOMS['any'] else r['dir'] + '/'] + (['_src/site/shelf/'] if r['dir'] == ROOMS['main'] else [])
    save(im(key + '-M'), [x + 'favicon-32.png' for x in dirs], 32)
    save(im(key + '-L'), [x + 'icon-192.png' for x in dirs], 192)
    save(im(key + '-L'), [x + 'icon-512.png' for x in dirs])
    save(im(key + '-K'), [x + 'icon-maskable-512.png' for x in dirs], opaque=True)
    save(im(key + '-Q'), [x + 'apple-touch-icon.png' for x in dirs], 180, opaque=True)
