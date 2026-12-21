"""Check individual public PDFs against a local article and its issue.

Run from the repository with python3 -IB _src/kci-harvest/check_jams.py
--sid 001309 --limit 10. Requires PyMuPDF and curl. Output is JSON lines,
never PDF bytes. Skip existing connections. Review results before publishing.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import time
import unicodedata

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / '1502/kci'
SITES = {
    '001309': ('헌법학연구', '한국헌법학회', 'k-cla'),
    '001436': ('세계헌법연구', '세계헌법학회한국학회', 'kaiacl'),
    '001290': ('미국헌법연구', '미국헌법학회', 'acla'),
    '001418': ('공법학연구', '한국비교공법학회', 'kcpla'),
}


def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKC', value.replace('ㆍ', '·')) if c.isalnum()).casefold()


def candidates():
    def load(name):
        return json.loads((DATA / name).read_text(encoding='utf8'))
    current = (ROOT / '_src/site/shelf/app-paper-sheet.js').read_text(encoding='utf8')
    articles = {}
    for f in sorted((DATA / 'law').glob('????-??.json')):
        for x in load(f):
            aid = x['id']
            if aid in articles and articles[aid] != x:
                raise ValueError('conflicting metadata ' + aid)
            articles[aid] = x
    links = load('sources.json')
    toc, years = load('contents.json'), load('issue-years.json')
    result = {}
    for sid, (journal, publisher, host) in SITES.items():
        rows = []
        for issue, entries in sorted(toc[sid].items(), reverse=True):
            for aid, record in sorted(entries.items()):
                x = articles.get(aid)
                if not x or not re.fullmatch('ART[0-9]{9}', aid) or aid in current:
                    continue
                if x.get('open') is not False or aid in links['kci'] or not x.get('a'):
                    continue
                if (x['j'], x['p']) != (journal, publisher):
                    continue
                # Some OAI records give only a serial number, or omit page fields.
                # An incomplete citation cannot establish an exact match.
                if not all(x.get(k) for k in ('y', 'v', 'i', 'fp', 'lp', 't')):
                    continue
                if years.get(sid, {}).get(issue) != [x['y'], x['v'], x['i']]:
                    continue
                if record[1:] != [x['fp'], x['lp']] or not (x['fp'].isdigit() and x['lp'].isdigit()):
                    continue
                if norm(x['t']) != norm(record[0]) or not norm(x['t']):
                    continue
                url = 'https://' + host + '.jams.or.kr/co/download/popup/poDownload.kci?orteFileId=KCI_FI' + aid[3:]
                rows.append((issue, x, url))
        result[sid] = rows
    return result


def compare(x, first, second, pages):
    v, i, y = x['v'], x['i'], x['y']
    p = int(x['fp']) + 1
    # Keep a boundary after the printed page even if the paragraph starts with a year.
    heads = {
        '세계헌법연구': rf'世界憲法硏究\(第{v}卷{i}號\)',
        '미국헌법연구': rf'｢미국헌법연구｣제{v}권제{i}호\({y}\.[0-9]+\)',
        '헌법학연구': rf'헌법학연구제{v}권제{i}호\({y}\.[0-9]+\)',
        '공법학연구': rf'{p}公法學硏究第{v}卷第{i}號',
    }
    header = heads[x['j']]
    if x['j'] == '공법학연구':
        issue_ok = re.match(header, ''.join(second.split()))
    else:
        start, sep, tail = second.partition(')')
        issue_ok = sep and re.fullmatch(header, ''.join(start.split()) + sep) and re.match(rf'{p}(?![0-9])', tail.lstrip())
    text = norm(first)
    return dict(title=norm(x['t']) in text, author=all(norm(a) and norm(a) in text for a in x['a']),
                issue=bool(issue_ok),
                pages=pages == int(x['lp']) - int(x['fp']) + 1)


def check(sid, items):
    import fitz
    for issue, x, url in items:
        report = dict(sid=sid, issue=issue, id=x['id'], url=url)
        req = subprocess.run(['curl', '-q', '-fsS', '--proto', '=https', '--max-time', '40',
                              '--max-filesize', '16500000', '-A', '0128-bookshelf/1.0 (+https://0128.kr/1502/)',
                              '-w', '%{response_code}', url], capture_output=True)
        raw = req.stdout[:-3]
        if req.returncode or req.stdout[-3:] != b'200' or not raw.startswith(b'%PDF-'):
            print(json.dumps(dict(report, stop=True, curl=req.returncode, size=len(raw))), flush=True)
            break
        try:
            with fitz.open(stream=raw, filetype='pdf') as doc:
                checks = compare(x, doc[0].get_text(), doc[1].get_text(), len(doc))
                report.update(checks=checks, match=all(checks.values()), pages=len(doc),
                              sha256=hashlib.sha256(raw).hexdigest())
        except (RuntimeError, ValueError, IndexError):
            print(json.dumps(dict(report, stop=True, error='unreadable PDF')), flush=True)
            break
        print(json.dumps(report), flush=True)
        time.sleep(2)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sid', required=True, nargs='+', choices=SITES)
    parser.add_argument('--limit', type=int, default=10, help='maximum per journal')
    parser.add_argument('--list', action='store_true', help='list candidates without downloading')
    parser.add_argument('--skip', nargs='*', default=[], help='previously checked article IDs')
    args = parser.parse_args()
    if args.limit < 1:
        parser.error('limit must be positive')
    work = candidates()
    with ThreadPoolExecutor(max_workers=len(SITES)) as pool:
        jobs = []
        for sid in dict.fromkeys(args.sid):
            rows = [r for r in work[sid] if r[1]['id'] not in args.skip][:args.limit]
            if args.list:
                print(sid, *(x['id'] for _, x, _ in rows))
            else:
                jobs.append(pool.submit(check, sid, rows))
        for job in jobs:
            job.result()
