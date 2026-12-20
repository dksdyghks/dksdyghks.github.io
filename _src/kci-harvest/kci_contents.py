"""Read saved KCI 권호별 검색 pages. Keep structured metadata only, never a PDF.

Download the journal list from /kciportal/po/search/poSereArtiList.kci?sereId=S
as S.html. Its issue pages (&volIsseId=V) go in toc/S-V.html. Run
python3 -B _src/kci-harvest/kci_contents.py <directory> 1502/kci
to merge completed responses. A list of issues never implies a complete archive.
"""
import html
import json
import re
import sys
from pathlib import Path

SID = r'(?:[A-Z]{1,3})?[0-9]{5,12}'
VID = r'VOL[0-9]{6,12}'
ISSUES = re.compile(r'''onclick="fncList\('(\d{4})','(''' + VID + r''')'\)">(.*?)</a>''', re.S)


def clean(text):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', text)).split())


def field(page, name):
    values = re.findall(r'<input\b[^>]*\bname="' + name + r'"[^>]*\bvalue="([^"]*)"', page)
    if len(values) != 1:
        raise ValueError('missing or ambiguous ' + name)
    return values[0]


def volumes(page, sid):
    if not re.fullmatch(SID, sid) or field(page, 'sereId') != sid:
        raise ValueError('journal mismatch ' + sid)
    rows = {}
    for year, vid, raw in ISSUES.findall(page):
        if not 1800 <= int(year) <= 2099:
            raise ValueError('bad year')
        # Never turn 4-2호 into 42호, or assign an issue number to a combined issue.
        m = re.fullmatch(r'(?:(\d{1,4})권)?(?:(\d{1,4})호)?', ''.join(clean(raw).split()))
        row = [year, *(m.groups('') if m else ('', ''))]
        if rows.setdefault(vid, row) != row:
            raise ValueError('ambiguous volume ' + sid + ' ' + vid)
    current = field(page, 'volIsseId')
    if current not in rows or rows[current][0] != field(page, 'yr'):
        raise ValueError('issue mismatch ' + sid)
    return rows


def contents(page, sid, vid, catalog):
    if field(page, 'volIsseId') != vid or vid not in catalog or volumes(page, sid).get(vid) != catalog[vid]:
        raise ValueError('wrong volume ' + sid + ' ' + vid)
    tables = re.findall(r'<table\b[^>]*>\s*<caption>논문 목록</caption>(.*?)</table>', page, re.S)
    if len(tables) != 1:
        raise ValueError('missing article list')
    rows = {}
    for row in re.findall(r'<tr\b[^>]*>(.*?)</tr>', tables[0], re.S):
        cols = re.findall(r'<td\b[^>]*>(.*?)</td>', row, re.S)
        if not cols:
            continue
        if len(cols) != 5:
            raise ValueError('unrecognized row')
        arts = re.findall(r'ciSereArtiView\.kci\?sereArticleSearchBean\.artiId=(ART\d{6,12})"', cols[1])
        title = clean(cols[1])
        if len(arts) != 1 or arts[0] in rows or not title or len(title) > 1000:
            raise ValueError('ambiguous article')
        # KCI lists only the first contributor here, even for joint papers.
        pages = re.fullmatch(r'(\d{1,5})\s*[~-]\s*(\d{1,5})', clean(cols[3]))
        fp, lp = pages.groups() if pages and int(pages[1]) <= int(pages[2]) else ('', '')
        rows[arts[0]] = [title, fp, lp]
    if not rows:
        raise ValueError('empty issue')
    return rows


def merge(src, dest, queue):
    def load(name):
        p = dest / name
        return json.loads(p.read_text(encoding='utf-8')) if p.exists() else {}
    years, articles = load('issue-years.json'), load('contents.json')
    sources = {}
    for p in sorted(src.glob('*.html')):
        sid = p.stem
        if sid not in queue:
            continue
        page = p.read_text(encoding='utf-8')
        records = volumes(page, sid)
        if 'sereArticleSearchBean.artiId=ART' in page:
            sources[sid, field(page, 'volIsseId')] = p
        years.setdefault(sid, {}).update(records)
    for p in sorted((src / 'toc').glob('*.html')):
        sid, vid = p.stem.split('-')
        if sid not in queue or not re.fullmatch(VID, vid):
            raise ValueError('unknown issue ' + p.stem)
        sources[sid, vid] = p
    for (sid, vid), p in sorted(sources.items()):
        data = contents(p.read_text(encoding='utf-8'), sid, vid, years[sid])
        current = articles.setdefault(sid, {})
        # An interrupted or shorter response must not erase a previous record.
        if not set(current.get(vid, {})).issubset(data):
            raise ValueError('incomplete ' + p.stem)
        current[vid] = data
    ids = [aid for issues in articles.values() for issue in issues.values() for aid in issue]
    if len(set(ids)) != len(ids):
        raise ValueError('article listed under multiple issues')
    for name, data in [('issue-years.json', years), ('contents.json', articles)]:
        if data:
            (dest / name).write_text(json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n', encoding='utf-8')
    print(len(years), 'journals,', sum(map(len, years.values())), 'issue dates,',
          sum(len(issue) for items in articles.values() for issue in items.values()), 'records')


if __name__ == '__main__':
    merge(Path(sys.argv[1]), Path(sys.argv[2]), set(json.loads(Path(__file__).with_name('queue.json').read_text())))
