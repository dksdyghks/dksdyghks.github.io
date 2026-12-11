"""Makes the hero's background photos (the originals kept with the sources): winter forests by a river.
hero-src-wide.jpg (dark spruces and black water) on wide screens, where the name sits left of its busiest part;
hero-src.jpg (bare larches under a pale sky, even in texture) on phones, where the name runs across the whole width.

Two cuts, named by content hash so no cache ever holds a stale one, in the site's img/ folder:
- hero-<hash>-w.jpg  2000 px wide (the original's full width), for wide screens
- hero-<hash>-s.jpg  1400 px wide, for phones (about three device pixels to a CSS pixel there)
both at a high quality: the owner found the lighter cuts (1600/900 px, q58/60) looked low-resolution, 12.11
hero.json records the names; build.py reads it. Run once after changing hero-src.jpg, then run build.py.
"""
import hashlib, io, json
from pathlib import Path
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = Path('/home/user/dksdyghks.github.io/img')
OUT.mkdir(exist_ok=True)
for old in [*OUT.glob('hero-*.jpg'), *OUT.glob('formal-*.jpg')]:
    old.unlink()
names = {}
for key, width, q, name in (('w', 2000, 86, 'hero-src-wide.jpg'), ('s', 1400, 84, 'hero-src.jpg')):
    src = Image.open(HERE / name).convert('RGB')
    im = src if src.size[0] == width else src.resize((width, round(width * src.size[1] / src.size[0])), Image.LANCZOS)
    # sharpened as far as it stays clean (12.11, the owner: "as sharp as it goes"; a stronger pass turned the needles gritty)
    im = im.filter(ImageFilter.UnsharpMask(radius=1.6 if width >= 2000 else 1.3, percent=160 if width >= 2000 else 150, threshold=3))
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
    data = buf.getvalue()
    names[key] = f'hero-{hashlib.sha256(data).hexdigest()[:8]}-{key}.jpg'
    (OUT / names[key]).write_bytes(data)
    print(names[key], len(data), 'bytes')
(HERE / 'hero.json').write_text(json.dumps(names) + '\n')
