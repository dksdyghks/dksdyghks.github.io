"""Print KCI access counts for PUBLIC-PDF.md by exact journal, without inferring from the search index."""
import csv
import json
from pathlib import Path
import re
import sys

SRC = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SRC / 'site/shelf/_tools'))
import kci_index


def inventory(kci, report):
    table = report.read_text(encoding='utf-8').split('## 실제로 연결한')[0]
    entries = {}
    for line in table.splitlines():
        if not line.startswith('| '):
            continue
        title, numbers = (v.strip() for v in line.split('|')[1:3])
        if not re.fullmatch(r'(?:\d{6}|SER\d{9}|B\d{5})(?:,(?:\d{6}|SER\d{9}|B\d{5}))*', numbers):
            continue
        entries[title] = numbers.split(',')
    sid_map = {sid: title for title, ids in entries.items() for sid in ids}
    if not entries or len(sid_map) != sum(map(len, entries.values())):
        raise ValueError('missing or ambiguous journal list')
    # A shared title alone cannot identify a university.
    names = {kci_index.tkey(t): t for t in entries if '(' not in t}
    sources = json.loads((kci/'sources.json').read_text(encoding='utf-8'))
    issues = json.loads((kci/'issues.json').read_text(encoding='utf-8'))
    known = {art: row['sere'] for row in issues for art in row['ids']}
    for sid, data in kci_index.kci_jlist.load(kci).items():
        for r in data['rows']:
            known.setdefault(r['id'], sid)
    seen = set()
    grouped = {t: [] for t in entries}
    for path in sorted((kci/'law').glob('????-??.json')):
        for row in json.loads(path.read_text(encoding='utf-8')):
            art = row['id']
            if art in seen:
                raise ValueError('duplicate ' + art)
            seen.add(art)
            rr = kci_index.identify(row, known.get(art, ''))
            sid = rr.get('sere') or known.get(art) or kci_index.BY_VENUE.get((rr.get('j'), rr.get('p')))
            title = sid_map.get(sid) if sid else names.get(kci_index.tkey(rr.get('j')))
            if not title:
                continue
            val = row.get('open')
            if val is not None and type(val) is not bool:
                raise ValueError('unexpected open type ' + art)
            direct = sources.get('kci', {}).get(art, '')
            preview = sources.get('kciPreview', {}).get(art, '')
            grouped[title].append((val, direct > preview, bool(preview and preview >= direct)))
    for title, rows in grouped.items():
        yield (title, *[sum(r[0] is flag for r in rows) for flag in (True, False, None)],
               sum(r[1] for r in rows), sum(r[2] for r in rows))


if __name__ == '__main__':
    out = csv.writer(sys.stdout, delimiter='\t', lineterminator='\n')
    out.writerow(['학술지', '공개', '비공개', '모름', '별도 내려받기 표시', '별도 미리보기 표시'])
    out.writerows(inventory(SRC.parent/'1502/kci', Path(__file__).with_name('PUBLIC-PDF.md')))
