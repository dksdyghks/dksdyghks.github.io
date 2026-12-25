"""A new issue's papers joined to the pages their societies give them, read from the societies' own public lists.
Links and paper numbers only. Weekly for a journal, and only while a paper of its last issues has neither a file at KCI nor a page yet.
"""
import datetime
from html import unescape
import json
from pathlib import Path
import re
from urllib import parse

from kci_sources import exact_title, normal, plain, unique

# journal: (publisher, source in sources.json, client and journal numbers at 한국학술정보)
KSTUDY = {'민사법학': ('한국민사법학회', 'kacl', '3710', '31426'), '환경법연구': ('한국환경법학회', 'kela', '3331', '26993'),
          '상사법연구': ('한국상사법학회', 'korcla', '3040', '3095'), '연세법학': ('연세법학회', 'ysl', '3100', '30285'),
          '교육법학연구': ('대한교육법학회', 'ksel', '3023', '2124'), '한국의료법학회지': ('한국의료법학회', 'kaml', '1130', '30811')}
# journal: (publisher, source, the society's list, newest first)
BOARDS = {'의정논총': ('한국의정연구회', 'kpri', 'http://kpri.co.kr/html/sub2_04.html?journal=1'),
          '사회법연구': ('한국사회법학회', 'kassl', 'http://www.kassl.or.kr/html/sub3_01.html?journal=1'),
          '보호관찰': ('한국보호관찰학회', 'kapps', 'http://www.kapps.kr/sub_html/sub_paper_search1.html?journal=1'),
          '산업재산권': ('한국지식재산학회', 'kipla', 'http://kipla.or.kr/sub/sub0301.html?journal=1'),
          '입법학연구': ('한국입법학회', 'kolex', 'http://www.kolex.or.kr/html/sub0301.html?journal=2')}
# (a post for each paper, '저자ㅣ제목(4권 1호)', newest first; the volume counts the years from 2023)
FORUM = {'디지털금융법연구': ('사)디지털금융법포럼', 'dflf', 'https://www.dflf.or.kr/default/06/07.php?com_board_id=9')}
# (a list for each issue, with every paper's number, pages and PDF; the journal's own page links the issues, newest first)
ACCESSON = {'한국심리학회지:법': ('한국법심리학회', 'accesson', 'https://accesson.kr/kjfp')}
JOURNALS = {**KSTUDY, **BOARDS, **FORUM, **ACCESSON}
API = 'https://journal.kstudy.com/API/'
A_NIGHT = 2   # journals


def kstudy_papers(journal, years, get):
    """(number, title, authors, first page, last page) of each paper in those years' issues."""
    client, journal_number = KSTUDY[journal][2:]
    keys = {'clientKey': client, 'pubKey': journal_number}

    def ask(name, **more):
        return json.loads(get(API + name, 900000, parse.urlencode({**keys, **more}).encode()))['data']

    issues = [(year['groupYear'], issue) for year in ask('getSearchBox.asp')['journalVolm'] if year['groupYear'] in years
              for issue in year['groupVolm']]
    papers = []
    for year, issue in issues[:9]:
        found = ask('getJournalList.asp', curPage=1, pageScale=100, searchType=1, pubYear=year, pubVN=issue)
        papers += [(p['AKEYN'], p['TLTO'], p['AUTH'], p['SPAG'], p['EPAG']) for p in found['resultList']]
    return papers


def board_papers(journal, years, get):
    """The same from a society's own list: a year at a time, five papers a page."""
    papers = []
    for year in years:
        for page in range(1, 9):
            html = get(f'{BOARDS[journal][2]}&year={year}&Page={page}', 400000).decode('utf-8', 'replace')
            found = [paper for item in re.findall(r'<li>(.*?)</li>', re.sub(r'<!--.*?-->', '', html, flags=re.S), re.S)
                     if (paper := board_paper(item, year))]
            if not found or found[0] in papers:
                break
            papers += found
    return papers


def board_paper(item, year):
    link = re.search(r'[?&]code=(\d{4,6})&[^>]*>(.*?)</a>', unescape(item), re.S)
    pages = re.search(r'\(' + year + r'\D.*?pp\.\s*(\d+)\s*-\s*(\d+)', plain(item))
    author = re.search(r'class="author">(.*?)</p>', item, re.S)
    if link and pages and plain(link[2]):
        return link[1], plain(link[2]), plain(author[1]) if author else '', *pages.groups()
    return None


def forum_papers(journal, years, get):
    """The same from the forum's two newest list pages, which give no pages of print."""
    papers = []
    for page in (1, 2):
        html = get(f'{FORUM[journal][2]}&com_board_page={page}', 200000).decode('cp949', 'replace')
        for number, text in re.findall(r'<a\b[^>]*[?&]com_board_idx=([1-9]\d{0,3})&[^>]*>(.*?)</a>', html, re.S):
            post = re.fullmatch(r'([^ㅣ]+)ㅣ\s*(?:\(영어논문\)\s*)?(.+?)\s*\(제?\s*(\d+)권\s*제?\s*\d+호\)', plain(text))
            if post and str(2022 + int(post[3])) in years:
                papers.append((number, post[2], post[1], None, None))
    return papers


def accesson_papers(journal, years, get):
    """The same from its own page, which has the newest issue, and the lists of those years' issues. The number goes with volume,
    issue and first page: the PDF's address needs them all."""
    home, papers = ACCESSON[journal][2], []
    path, read = re.escape(parse.urlsplit(home).path), lambda url: get(url, 400000).decode('utf-8', 'replace')
    first = read(home)
    links = [link for link, year in re.findall(rf'href="{path}(/v\.\d+/\d+/(\d{{4}}))"', first) if year in years]
    for html in [first, *(read(home + link) for link in list(dict.fromkeys(links))[:4])]:
        for item in re.split(r'(?=<a href="[^"]*" class="(?:ml|ia)_title")', html)[1:]:
            link = re.match(rf'<a href="{path}/v\.(\d+)/(\d+)/(\d+)/(\d+)"[^>]*>(.*?)</a>(.*?)pp\.\s*(\d+)\s*-\s*(\d+)', item, re.S)
            if link and f'/assets/pdf/{link[4]}/journal-{link[1]}-{link[2]}-{link[3]}.pdf"' in item and link[3] == link[7]:
                papers.append((f'{link[4]} {link[1]}-{link[2]}-{link[3]}', plain(link[5]), plain(link[6]), link[7], link[8]))
    return papers


def same_paper(row, paper):
    _, title, authors, first, last = paper
    who = any(normal(a) and normal(a) in normal(authors) for a in row['a'])
    begins, ends = str(row.get('fp') or '') == first, str(row.get('lp') or '') == last
    return (exact_title(title, row['t']) or exact_title(row['t'], title)) and (begins or who) or (begins and ends and who)


def refresh_new_issues(docs, data, day, get):
    official, asked = data.setdefault('official', {}), data.setdefault('newIssues', {})
    since = (day - datetime.timedelta(days=400)).strftime('%Y%m')
    week = str(day - datetime.timedelta(days=7))
    waiting = {}
    for row in docs:
        j = row.get('j')
        if (j in JOURNALS and row.get('p') == JOURNALS[j][0] and row.get('t') and (row.get('a') or j in ACCESSON) and row['id'] not in official
                and not (row.get('open') or row['id'] in data.get('kci', {}))
                and str(row.get('y')) + str(row.get('m') or '12').zfill(2) >= since):
            waiting.setdefault(j, []).append(row)
    due = sorted((asked.get(j, ''), j) for j in waiting if asked.get(j, '') <= week)
    for _, j in due[:A_NIGHT]:
        asked[j] = str(day)
        source = JOURNALS[j][1]
        years = sorted({str(row['y']) for row in waiting[j]}, reverse=True)
        papers = (kstudy_papers if j in KSTUDY else forum_papers if j in FORUM else accesson_papers if j in ACCESSON else board_papers)(j, years, get)
        taken = {rec[1] for rec in official.values() if rec[0] == source}
        for row in waiting[j]:
            number = unique(p[0] for p in papers if p[0].split()[0] not in taken and same_paper(row, p))
            if number:
                official[row['id']] = [source, *(number + ' 1').split()[:2]]
                taken.add(number.split()[0])


def numbered_since(src, docs, data):
    """A paper that KCI's yearly list alone knew stands in early.json, told by its title (early-papers.js), with the record of
    its file. Once KCI has given it a number, the record goes under that number, or its file would be lost to the reader."""
    path = Path(src) / 'early.json'
    known = json.loads(path.read_text(encoding='utf-8')) if path.is_file() else {'journals': [], 'papers': []}
    place = {n: (name, where) for n, (name, _, where) in enumerate(known['journals']) if where in ('pac', 'ks', 'accesson')}
    records = {}
    for n, title, _, year, node, *_ in known['papers']:
        if n in place:
            name, where = place[n]
            records.setdefault((name, str(year)), []).append((title, (where, *(node + ' 1').split()[:2])))
    official = data.setdefault('official', {})
    for row in docs:
        if row.get('id') and row['id'] not in official and row.get('t'):
            titles = normal(row['t']), normal(re.sub(r'<[^<>]*>', '', row['t']))   # (a name in <> is left out of the app's key)
            record = unique(rec for key, rec in records.get((row.get('j'), str(row.get('y'))), ())
                            if key in titles or len(key) > 7 and any(t.startswith(key) for t in titles))
            if record and list(record) not in official.values():
                official[row['id']] = list(record)
