"""연구실마다의 배포 파일이 원본(_src/site/shelf)에서 벗어난 곳을 찾습니다.

sync-research.py 는 모듈과 스타일 전부, config.js, sw.js, index.html, release.json 을 만듭니다. 그 밖의 파일이 손으로 고쳐졌거나
한쪽 방에만 반영된 채 남아 있어도 알려 주지 않습니다. 이 도구는 원본 파일 전부를 각 방의 규칙
(주소 표기, 방의 1502 전용 구간 제거, 공용 색인 경로, 스타일의 글 크기 배율, manifest의 방 이름과 주소)에 따라 바꾼 결과와 배포 파일을 줄 단위로 견줍니다.

    python3 -B _src/room-drift.py                 차이 확인. _src/room-drift.json 에 없는 차이가 있으면 rc 1
    python3 -B _src/room-drift.py --list          남은 차이를 원본(-)/배포본(+) 줄과 함께 출력
    python3 -B _src/room-drift.py --take-source ID [ID …] | reconciled | new
                                                  해당 차이를 원본 쪽 내용으로 맞춤 (reconciled: json 의 reconciled 전부,
                                                  new: visible 로 적어 둔 것만 빼고 전부. 원본 app.js 를 고친 뒤 두 방에 옮길 때)

차이 하나의 ID 는 양쪽 줄 내용의 해시라서 줄 번호가 밀려도 같습니다. room-drift.json 의
  visible    화면이나 동작이 달라지는 차이: 소유자가 정할 때까지 그대로 둠 (설명 포함)
  reconciled 다른 방에서 결과가 같음을 확인하고 원본에 맞춘 차이: 병합 뒤 되살아나면 --take-source reconciled 로 다시 맞춤
방마다 원래 다른 파일(config.js, index.html, sw.js)과 자동 갱신되는 색인(lawidx.json, rulesidx.json)은 견주지 않습니다.
"""
import argparse, difflib, hashlib, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '_src/site/shelf'
LIST = ROOT / '_src/room-drift.json'
sys.path.insert(0, str(SOURCE.parent))
import make_rooms as M

PER_ROOM = {'config.js', 'index.html', 'sw.js', 'lawidx.json', 'rulesidx.json'}
# each room's own icons: its number on the plate (their tool: git 7e306177, _src/tools/logo)
PER_ROOM |= {'apple-touch-icon.png', 'favicon-32.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'}
ONLY_1502 = {'kci-insights.js', 'kci-view.js', 'kci-view.css'}
TEXT = {'.js', '.css', '.html', '.json', '.webmanifest', '.svg', '.txt'}
STAMP = re.compile(r'\?v=[a-f0-9]{10}')


def expected(room, name):
    text = (SOURCE / name).read_text()
    if name.endswith('.js'):
        text = M.room_module(name, text, room)
    if name == 'manifest.webmanifest':   # (its icons' addresses carry a digest, the source's none)
        text = M.room_manifest(text, (ROOT / room / name).read_text())
    return M.text_size(text) if name.endswith('.css') else text


def hunks(room, name):
    want, have = expected(room, name), (ROOT / room / name).read_text()
    v = '' if name == 'manifest.webmanifest' else '?v=V'
    a, b = STAMP.sub(v, want).splitlines(), STAMP.sub(v, have).splitlines()
    out = []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal':
            continue
        key = hashlib.sha256(('\n'.join(a[i1:i2]) + '\0' + '\n'.join(b[j1:j2])).encode()).hexdigest()[:10]
        out.append(dict(id=key, src=(i1, i2), room=(j1, j2), minus=a[i1:i2], plus=b[j1:j2]))
    return out, want.splitlines(), have


def survey():
    found = {}
    for room in (M.MAIN, *(r['dir'] for r in M.ROOMS)):
        for p in sorted(SOURCE.iterdir()):
            if not p.is_file() or p.name in PER_ROOM or (room != M.MAIN and p.name in ONLY_1502):
                continue
            if room == M.ANY['dir'] and p.name == 'manifest.webmanifest':   # (the server gives each of its rooms its own)
                continue
            target = ROOT / room / p.name
            if not target.exists():
                found[f'{room}/{p.name}'] = 'missing'
            elif p.suffix not in TEXT:
                if p.read_bytes() != target.read_bytes():
                    found[f'{room}/{p.name}'] = 'binary'
            else:
                hs = hunks(room, p.name)[0]
                if hs:
                    found[f'{room}/{p.name}'] = hs
    return found


def take_source(path, ids):
    room, name = path.split('/')
    hs, want, have = hunks(room, name)
    lines = have.splitlines()
    done = 0
    # Stamps differ between the two texts: copy the source lines with the room's own stamp.
    stamp = STAMP.search(have)
    for h in reversed(hs):
        if h['id'] not in ids:
            continue
        new = want[h['src'][0]:h['src'][1]]
        if any(STAMP.search(l) for l in new + lines[h['room'][0]:h['room'][1]]):
            raise SystemExit(f'{path} {h["id"]}: a line with a module address; reconcile it with sync-research.py')
        lines[h['room'][0]:h['room'][1]] = new
        done += 1
    if done:
        (ROOT / path).write_text('\n'.join(lines) + ('\n' if have.endswith('\n') else ''))
    return done


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--take-source', nargs='+', metavar='ID')
    args = ap.parse_args()
    known = json.loads(LIST.read_text()) if LIST.exists() else {}
    if args.take_source:
        for path, hs in survey().items():
            if isinstance(hs, str):
                continue
            if args.take_source == ['new']:   # every difference not listed as visible (after reading them with --list)
                ids = {h['id'] for h in hs} - {v['id'] for v in known.get(path, {}).get('visible', [])}
            elif args.take_source == ['reconciled']:
                ids = set(known.get(path, {}).get('reconciled', []))
            else:
                ids = set(args.take_source)
            n = take_source(path, ids)
            if n:
                print(f'{path}: {n}곳을 원본에 맞춤 (이어서 sync-research.py --write 로 주소 표기를 갱신하세요)')
    found = survey()
    bad = 0
    for path, hs in found.items():
        if isinstance(hs, str):
            print(f'{path}: {"파일 없음" if hs == "missing" else "내용 다름 (이진 파일)"}')
            bad += 1
            continue
        entry = known.get(path, {})
        visible = {v['id']: v for v in entry.get('visible', [])}
        again = set(entry.get('reconciled', []))
        for h in hs:
            kind = '소유자 결정 대기' if h['id'] in visible else '맞췄던 차이가 되살아남' if h['id'] in again else '새 차이'
            if h['id'] not in visible:
                bad += 1
            print(f'{path} {h["id"]} 원본 {h["src"][0]+1}–{h["src"][1]}줄 / 배포본 {h["room"][0]+1}–{h["room"][1]}줄: {kind}'
                  + (f' — {visible[h["id"]]["what"]}' if h['id'] in visible else ''))
            if args.list:
                for l in h['minus']:
                    print('   - ' + l[:300])
                for l in h['plus']:
                    print('   + ' + l[:300])
        gone = set(visible) - {h['id'] for h in hs}
        if gone:
            print(f'{path}: room-drift.json 의 visible 가운데 더는 없는 차이 {sorted(gone)} (목록에서 지우세요)')
    if not found:
        print('모든 연구실의 배포 파일이 원본과 같습니다.')
    if bad:
        sys.exit(f'확인되지 않은 차이 {bad}곳. --list 로 내용을 보고 원본에 맞추거나 room-drift.json 에 적으세요.')
