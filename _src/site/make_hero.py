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
from PIL import Image

HERE = Path(__file__).parent
OUT = Path('/home/user/dksdyghks.github.io/img')
OUT.mkdir(exist_ok=True)
for old in [*OUT.glob('hero-*.jpg'), *OUT.glob('formal-*.jpg')]:
    old.unlink()
names = {}
for key, width, q, name in (('w', 2000, 86, 'hero-src-wide.jpg'), ('s', 1400, 84, 'hero-src.jpg')):
    src = Image.open(HERE / name).convert('RGB')
    im = src if src.size[0] == width else src.resize((width, round(width * src.size[1] / src.size[0])), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
    data = buf.getvalue()
    names[key] = f'hero-{hashlib.sha256(data).hexdigest()[:8]}-{key}.jpg'
    (OUT / names[key]).write_bytes(data)
    print(names[key], len(data), 'bytes')
# the welcome's portrait (the formal one, beside the letter: 12.11, the owner): 360 x 480, shown at 150 x 200 at most
src = Image.open(HERE / 'formal-src.jpg').convert('RGB').resize((360, 480), Image.LANCZOS)
buf = io.BytesIO(); src.save(buf, 'JPEG', quality=86, optimize=True, progressive=True); data = buf.getvalue()
names['f'] = f'formal-{hashlib.sha256(data).hexdigest()[:8]}.jpg'; (OUT / names['f']).write_bytes(data); print(names['f'], len(data), 'bytes')
(HERE / 'hero.json').write_text(json.dumps(names) + '\n')
