"""Makes the hero's background photos (the originals kept with the sources): winter forests by a river.
hero-src-wide.jpg (dark spruces and black water) on wide screens, where the name sits left of its busiest part;
hero-src.jpg (bare larches under a pale sky, even in texture) on phones, where the name runs across the whole width.

Two cuts, named by content hash so no cache ever holds a stale one, in the site's img/ folder:
- hero-<hash>-w.jpg  1600 px wide, for wide screens (it sits under a dark veil, so a light cut is enough)
- hero-<hash>-s.jpg   900 px wide, for phones
hero.json records the names; build.py reads it. Run once after changing hero-src.jpg, then run build.py.
"""
import hashlib, io, json
from pathlib import Path
from PIL import Image

HERE = Path(__file__).parent
OUT = Path('/home/user/dksdyghks.github.io/img')
OUT.mkdir(exist_ok=True)
for old in OUT.glob('hero-*.jpg'):
    old.unlink()
names = {}
for key, width, q, name in (('w', 1600, 58, 'hero-src-wide.jpg'), ('s', 900, 60, 'hero-src.jpg')):
    src = Image.open(HERE / name).convert('RGB')
    im = src.resize((width, round(width * src.size[1] / src.size[0])), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
    data = buf.getvalue()
    names[key] = f'hero-{hashlib.sha256(data).hexdigest()[:8]}-{key}.jpg'
    (OUT / names[key]).write_bytes(data)
    print(names[key], len(data), 'bytes')
(HERE / 'hero.json').write_text(json.dumps(names) + '\n')
