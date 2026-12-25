"""연구실 (0128.kr/lab/): one line for each room of _src/rooms.json, made from lab/ beside this file. Its styles and faces stand in
the page itself and it has no script, so it is drawn at once.

Run by itself (python3 -B _src/site/make_lab.py: the repository's lab/) or from build.py."""
import json
from pathlib import Path
from make_log import page

HERE = Path(__file__).resolve().parent

def build(site):
    rooms = json.loads((HERE.parent / 'rooms.json').read_text())['rooms']
    lines = '\n'.join(f'<li><a href="/{r["dir"]}/"><b>{int(r["room"])}</b>호</a></li>' for r in rooms)
    out = site / 'lab'
    out.mkdir(exist_ok=True)
    (out / 'index.html').write_text(page(site, HERE / 'lab').replace('__ROOMS__', lines))
    print('lab', len(rooms))

if __name__ == '__main__': build(HERE.parents[1])
