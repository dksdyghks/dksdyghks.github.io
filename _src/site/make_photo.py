"""Makes the profile photo from photo-src.jpg (the original, kept with the sources).

- img/photo-<hash>-s.jpg (400 px) and -l.jpg (the crop's full 946 px): the 3:4 card in the hero, the large one for an iPad's
  or a computer's sharp screen (330 x 440 there, 660 device pixels: the 400 px one was stretched, 12.11); photo.json names them
- both graded to the backdrop's light (12.11, the owner: "the colour"): the phone's warm, yellow-white snow made the cool blue
  of the forest's, a little less saturated, so the photo sits in the scene rather than on it
- og-image.png: the link preview; the photo box (x 79-290, y 285-567, corner radius 24) is replaced in place
Run once after changing photo-src.jpg, then run build.py.
"""
import hashlib, io, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

HERE = Path(__file__).parent
SITE = Path('/home/user/dksdyghks.github.io')
CROP = (55, 125, 1001, 1386)         # the snow portrait with room around it: the frosted trees frame him; 946 x 1261 = 3:4

src = Image.open(HERE / 'photo-src.jpg').convert('RGB')
card = src.crop(CROP)
assert abs(card.size[0] / card.size[1] - 0.75) < 0.002, card.size

# the backdrop's snow is (216, 220, 231), the photo's (217, 219, 209): each channel brought to it, then a little less colour
GRADE = (216.1 / 216.7, 219.9 / 219.4, 231.3 / 209.0)
def graded(im):
    im = Image.merge('RGB', [c.point(lambda v, k=k: min(255, round(v * k))) for c, k in zip(im.split(), GRADE)])
    return ImageEnhance.Contrast(ImageEnhance.Color(im).enhance(0.85)).enhance(1.03)
OUT = SITE / 'img'
for old in OUT.glob('photo-*.jpg'):
    old.unlink()
names = {}
for key, size, q in (('s', (400, 533), 86), ('l', card.size, 88)):
    out = graded(card if card.size == size else card.resize(size, Image.LANCZOS))
    buf = io.BytesIO(); out.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
    names[key] = f'photo-{hashlib.sha256(buf.getvalue()).hexdigest()[:8]}-{key}.jpg'
    (OUT / names[key]).write_bytes(buf.getvalue())
    print(names[key], out.size, len(buf.getvalue()), 'bytes')
(HERE / 'photo.json').write_text(json.dumps(names) + '\n')

og_path = SITE / 'og-image.png'
og = Image.open(og_path).convert('RGB')
x0, y0, x1, y1, r = 79, 285, 291, 568, 24
w, h = x1 - x0, y1 - y0
tile = card.resize((w, h), Image.LANCZOS)
S = 4                                  # draw the rounded mask large, then shrink, for smooth corners
mask = Image.new('L', (w * S, h * S), 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, w * S - 1, h * S - 1), radius=r * S, fill=255)
mask = mask.resize((w, h), Image.LANCZOS)
og.paste(tile, (x0, y0), mask)
og.save(og_path, optimize=True)
print('og-image.png updated')
