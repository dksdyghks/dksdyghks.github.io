"""Cut the homepage's two portraits (the suit: shown first; the winter one: shown on a tap) for every screen.

    python3 _src/site/make_photo.py [OUT]      OUT: the site's folder (default: this repository)

Each portrait is 3:4. It is drawn in an arch about 160-250 CSS px wide, so the cuts run from 320 to 960 px: a phone at 3x
and a desktop at 2x each get a file as wide as the pixels they paint, and none is ever enlarged. WebP for every current
browser, one JPEG for the rest. Files are named by their content, so a new cut never meets a stale cache.
Requires Pillow. Writes img/portrait-*.{webp,jpg} and _src/site/photo.json (read by build.py).
"""
import hashlib, io, json, sys
from pathlib import Path
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
SITE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE.parents[1]
SOURCES = {'suit': HERE / 'photo-src.jpg', 'winter': HERE / 'photo-winter-src.jpg'}
# (the suit is a dark studio picture: a high setting keeps its soft shadows free of bands and costs little; the snow is all
# fine detail and takes a lower one)
QUALITY = {'suit': (92, 90), 'winter': (80, 80)}
WIDTHS = [320, 480, 640, 800, 960]


def cut(src, width, fmt, quality):
    # (a slight sharpening after the reduction: a reduced photograph is a little softer than its source)
    im = Image.open(src).convert('RGB')
    if width != im.width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=0.6, percent=45, threshold=2))
    buf = io.BytesIO()
    if fmt == 'webp': im.save(buf, 'WEBP', quality=quality, method=6)
    else: im.save(buf, 'JPEG', quality=quality, optimize=True, progressive=True)
    return buf.getvalue()


def main():
    (SITE / 'img').mkdir(parents=True, exist_ok=True)
    out = {}
    for key, src in SOURCES.items():
        w, h = Image.open(src).size
        if abs(w * 4 - h * 3) > 4:
            raise ValueError(f'{src.name}: use a 3:4 portrait')
        files = []
        for width in [x for x in WIDTHS if x <= w]:
            data = cut(src, width, 'webp', QUALITY[key][0])
            name = f'portrait-{key}-{width}.{hashlib.sha256(data).hexdigest()[:8]}.webp'
            (SITE / 'img' / name).write_bytes(data)
            files.append([name, width])
        data = cut(src, 640, 'jpg', QUALITY[key][1])
        jpg = f'portrait-{key}-640.{hashlib.sha256(data).hexdigest()[:8]}.jpg'
        (SITE / 'img' / jpg).write_bytes(data)
        out[key] = {'webp': files, 'jpg': jpg, 'ratio': [3, 4]}
    (HERE / 'photo.json').write_text(json.dumps(out, indent=1) + '\n')
    return out


if __name__ == '__main__':
    for k, v in main().items():
        print(k, v)
