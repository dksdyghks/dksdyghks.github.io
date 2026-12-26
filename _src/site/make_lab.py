"""연구실 (0128.kr/lab/): the page where the owner makes, changes and closes rooms, made from lab/ beside this file. index.html is
the bar and the question who comes; own.js and own.css are all the rest, asked for only when it is opened as the owner's.

Run by itself (python3 -B _src/site/make_lab.py: the repository's lab/) or from build.py."""
import json
from pathlib import Path
from make_log import digest, page, script, sheet

HERE = Path(__file__).resolve().parent
LAB = HERE / 'lab'

def build(site):
    api = json.loads((HERE.parent / 'rooms.json').read_text())['rooms'][0]['api']
    css = sheet(site, LAB, 'own.css')
    own = script((LAB / 'own.js').read_text().replace('__CSS__', digest(css)))
    out = site / 'lab'
    out.mkdir(exist_ok=True)
    (out / 'own.css').write_text(css)
    (out / 'own.js').write_text(own)
    (out / 'index.html').write_text(page(site, LAB).replace('__API__', api).replace('__OWN__', digest(own)))
    print('lab')

if __name__ == '__main__': build(HERE.parents[1])
