"""연구실 (0128.kr/lab/): one line for each room of _src/rooms.json that has a folder of its own, made from lab/ beside this file.
Its styles and faces stand in the page itself, so it is drawn at once; its few lines of script put the server's list in their
place. own.js and own.css are the owner's side of the page, asked for only when it is opened as the owner's.

Run by itself (python3 -B _src/site/make_lab.py: the repository's lab/) or from build.py."""
import json
from pathlib import Path
from make_log import digest, page, script, sheet

HERE = Path(__file__).resolve().parent
LAB = HERE / 'lab'

def build(site):
    rooms = json.loads((HERE.parent / 'rooms.json').read_text())['rooms']
    lines = '\n'.join(f'<li><a href="/{r["dir"]}/"><b>{int(r["room"])}</b>호</a></li>' for r in rooms)
    css = sheet(site, LAB, 'own.css')
    own = script((LAB / 'own.js').read_text().replace('__CSS__', digest(css)))
    out = site / 'lab'
    out.mkdir(exist_ok=True)
    (out / 'own.css').write_text(css)
    (out / 'own.js').write_text(own)
    (out / 'index.html').write_text(page(site, LAB).replace('__ROOMS__', lines).replace('__API__', rooms[0]['api']).replace('__OWN__', digest(own)))
    print('lab', len(rooms))

if __name__ == '__main__': build(HERE.parents[1])
