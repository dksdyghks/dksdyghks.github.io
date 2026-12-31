"""1502/night.json: for each source of the night, the last day it came out well (ran) and the last day its data hold (to, where
they say). Days in Korea and nothing else: the file is public. The night decides by it what is due (weekly-index.sh) and what has
been silent for too long; watch.py and the app's server read it from outside.

  python3 night.py due <name>    exit 0 when its day has come
  python3 night.py write         the file, by the names $RUNNER_TEMP/done holds (source.sh)
  python3 night.py report        what the run says of itself; exit 1 only for what somebody should look at
"""
import datetime, json, os, sys
from pathlib import Path

DATA = Path('1502')
SOURCES = {   # name: (every so many days, what it is called)
    'kci': (1, 'KCI 논문'), 'court': (1, '새 판결'), 'hjq': (1, '헌재 결정'), 'lead': (1, '추천 판례·법령'),
    'law': (7, '법령'), 'rules': (7, '행정규칙·자치법규'), 'lawhist': (7, '조문 연혁'), 'words': (27, '판결 낱말 색인')}
HOLDS = {   # the days the data of a source name
    'kci': lambda at: [at('kci/state.json')['through']],
    'court': lambda at: [d[3] for d in at('precq/late.json')['docs']]
                        + [r.split('\t')[2] for f in DATA.glob('precq/m/*.tsv') for r in f.read_text(encoding='utf-8').split('\n')[:-1]],
    'hjq': lambda at: [at('hjq/v.json')['upto']] + [r.split('\t')[1] for r in at('hjq/late.json')['rows']],
    'lawhist': lambda at: [e[3] for e in at('lawhist/index.json')['laws'].values()]}
RED = 3   # (two nights without an answer are the other side's; the third is somebody's to look at)


def today():
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def read():   # (none, cut short or of another shape: that is due, and tonight writes it whole)
    try:
        return {name: e for name, e in load(DATA / 'night.json').items() if name in SOURCES and isinstance(e, dict)}
    except (OSError, ValueError, AttributeError):
        return {}


def late(night, name):
    """how many nights a source has missed: 1 when it is due"""
    try:
        days = (today() - datetime.date.fromisoformat(night[name]['ran'])).days
    except (KeyError, TypeError, ValueError):
        days = -1
    return (days if days >= 0 else 9999) - SOURCES[name][0] + 1   # (no day, or one that has not come: never)


def upto(name):
    try:
        days = [d.replace('-', '') for d in HOLDS[name](lambda f: load(DATA / f))]
        day = max(d for d in days if d <= today().strftime('%Y%m%d'))
        return f'{day[:4]}-{day[4:6]}-{day[6:]}'
    except Exception:   # (data of a shape not known here hold back nobody's day)
        return None


def done():
    try:
        return set(Path(os.environ['RUNNER_TEMP'], 'done').read_text().split())
    except OSError:
        return set()


def write():
    night = read()
    for name in SOURCES:
        entry = night.setdefault(name, {})
        entry['to'] = upto(name) or entry.get('to')
        # (KCI not answering is no failure of the step: it came out well when it was read up to yesterday)
        behind = name == 'kci' and (entry['to'] or '') < (today() - datetime.timedelta(days=1)).isoformat()
        if name in done() and not behind:
            entry['ran'] = today().isoformat()
        night[name] = {k: entry[k] for k in ('ran', 'to') if entry.get(k)}
    (DATA / 'night.json').write_text(json.dumps(night, indent=1) + '\n', encoding='utf-8')


def report():
    night, wrong, lines = read(), [], []
    if os.environ.get('PUBLISHED') != 'success':
        wrong.append('올리지 못했거나 사이트에 나왔는지 확인하지 못했습니다')
    if os.environ.get('KEPT'):
        wrong.append('검사에 걸려 어제 것으로 되돌렸습니다: ' + ', '.join(SOURCES[n][1] for n in os.environ['KEPT'].split()))
    for name, (_, called) in SOURCES.items():
        entry, nights = night.get(name, {}), late(night, name)
        lines.append(f"{called}: {entry.get('ran', '기록 없음')}" + (f" ({entry['to']}까지)" if 'to' in entry else '')
                     + (f', 오늘 못 함 ({nights}일째)' if 0 < nights < 1000 else ''))
        if nights >= RED:
            wrong.append(f"{called}: {entry.get('ran', '처음')}부터 새로 만들지 못했습니다")
    with open(os.environ.get('GITHUB_STEP_SUMMARY') or os.devnull, 'a', encoding='utf-8') as fh:
        print('## 밤 수집\n', *(f'- **{w}**' for w in wrong), *(f'- {l}' for l in lines), sep='\n', file=fh)
    print(*lines, *(f'::error::{w}' for w in wrong), sep='\n')
    sys.exit(bool(wrong))


if __name__ == '__main__':
    if sys.argv[1] == 'due':
        sys.exit(late(read(), sys.argv[2]) < 1)
    {'write': write, 'report': report}[sys.argv[1]]()
