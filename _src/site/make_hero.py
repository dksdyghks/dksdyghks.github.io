"""Makes the hero's background photos (the originals kept with the sources): winter forests by a river.
hero-src-wide.jpg (dark spruces and black water) on wide screens, where the name sits left of its busiest part;
(hero-src.jpg, bare larches under a pale sky, was the phones' photo until 12.11; the owner: the sharp one everywhere.)

hero-src-wide.jpg is the camera's original (7728 px, 12.11, the owner) cut to 4000 px; the earlier 2000 px copy had to be
sharpened hard and looked gritty on a sharp screen.

Three cuts, named by content hash so no cache ever holds a stale one, in the site's img/ folder:
- hero-<hash>-w.jpg  2000 px wide, for wide screens
- hero-<hash>-x.jpg  3200 px wide, for wide screens of two device pixels or more to a CSS pixel (only they fetch it)
- hero-<hash>-s.jpg  1800 px wide, for phones (a phone's hero is tall: the photo is fitted to its height, at about three
  device pixels to a CSS pixel); the same photo on every screen since 12.11 (the owner), the larches no longer used
all at a high quality: the owner found the lighter cuts (1600/900 px, q58/60) looked low-resolution, 12.11.
The wide photo is lifted in its middle tones (the owner: "too dark", 12.11); its blacks stay black.
Each cut is also written as AVIF (q70: as faithful as the JPEG, by PSNR, at about three quarters of its weight, 12.11), which
the browsers that read AVIF take instead; hero.json records the names ('wa', 'xa', 'sa'); build.py reads it. Run once after changing hero-src-wide.jpg, then run build.py.
"""
import hashlib, io, json
from pathlib import Path
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = Path('/home/user/dksdyghks.github.io/img')
OUT.mkdir(exist_ok=True)
for old in [*OUT.glob('hero-*.jpg'), *OUT.glob('hero-*.avif'), *OUT.glob('formal-*.jpg')]:
    old.unlink()
names = {}
LIFT = [round(255 * (i / 255) ** 0.75) for i in range(256)] * 3   # the wide photo's middle tones a step lighter
for key, width, q, name in (('w', 2000, 86, 'hero-src-wide.jpg'), ('x', 3200, 84, 'hero-src-wide.jpg'), ('s', 1800, 84, 'hero-src-wide.jpg')):
    src = Image.open(HERE / name).convert('RGB')
    im = src if src.size[0] == width else src.resize((width, round(width * src.size[1] / src.size[0])), Image.LANCZOS)
    if name == 'hero-src-wide.jpg':
        # cut down from the original, it needs only a light pass (a hard one, as the 2000 px copy needed, haloes the needles)
        im = im.filter(ImageFilter.UnsharpMask(radius=0.8, percent=70, threshold=2)).point(LIFT)
    else:
        # sharpened as far as it stays clean (12.11, the owner: "as sharp as it goes"; a stronger pass turned the needles gritty)
        im = im.filter(ImageFilter.UnsharpMask(radius=1.3, percent=150, threshold=3))
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
    data = buf.getvalue()
    names[key] = f'hero-{hashlib.sha256(data).hexdigest()[:8]}-{key}.jpg'
    (OUT / names[key]).write_bytes(data)
    print(names[key], len(data), 'bytes')
    buf = io.BytesIO(); im.save(buf, 'AVIF', quality=70, speed=4)
    data = buf.getvalue()
    names[key + 'a'] = f'hero-{hashlib.sha256(data).hexdigest()[:8]}-{key}.avif'
    (OUT / names[key + 'a']).write_bytes(data)
    print(names[key + 'a'], len(data), 'bytes')
(HERE / 'hero.json').write_text(json.dumps(names) + '\n')
