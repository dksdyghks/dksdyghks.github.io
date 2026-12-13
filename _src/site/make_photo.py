"""Package the approved 3:4 portrait for the home pages and existing share card.
Run before build.py. Requires ImageMagick.
"""
import hashlib, json, subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parents[1] if HERE.parent.name == '_src' else HERE.parent / 'dksdyghks.github.io'
src = HERE / 'photo-src.jpg'
w, h = map(int, subprocess.check_output(['identify', '-format', '%w %h', src]).split())
if w * 4 != h * 3 or w < 960:
    raise ValueError('Use a 3:4 portrait at least 960px wide')
names = {}
for key, width in [('s', 400), ('m', 672), ('l', 960)]:
    data = subprocess.check_output(['convert', src, '-resize', str(width), '-strip', '-quality', '86', 'webp:-'])
    names[key] = f'photo-{hashlib.sha256(data).hexdigest()[:8]}-{key}.webp'
    (SITE / 'img' / names[key]).write_bytes(data)
(HERE / 'photo.json').write_text(json.dumps(names) + '\n')

# Preserve the original card dimensions and rounded portrait slot.
og = SITE / 'og-image.png'
card = subprocess.check_output(['convert', og, '(', src, '-resize', '212x283!',
    '(', '-size', '848x1132', 'xc:black', '-fill', 'white', '-draw', 'roundrectangle 0,0 847,1131 96,96',
    '-resize', '212x283!', ')', '-compose', 'CopyOpacity', '-composite', ')',
    '-geometry', '+79+285', '-compose', 'Over', '-composite', '-strip', 'png24:-'])
og.write_bytes(card)
