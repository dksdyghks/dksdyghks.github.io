"""The KCI law papers found by their words: shelf/kciq/, an index of the law papers gathered into shelf/kci/law/ (by
kci_oai.py from KCI's OAI-PMH), built from each paper's title, authors, journal and the start of its abstract, so that
논문 찾기 finds a law paper by what it is about — on this device, offline, with no daily limit.
Also the papers of each law journal's list (shelf/kci/jlist/, kci_jlist.py) the gathering has not yet brought, where they
can be dated (their authors, volume and issue where KCI's yearly list or the same issue tells them), and the law papers of
KCI's yearly list (shelf/kci/bulk/, kci_bulk.py) neither has: these have no id (an empty first column), no month and, in the
abstract's place, their keywords ('주제어: …'); a journal list's paper has its keywords there too.

A paper's row, once published, keeps its number and its bytes: what is new, or changed in any way, is a new row at the end,
and order.bin says which rows stand and in what order. So a day's refresh adds a few rows and leaves the rest of the files
as they are: little for git to keep, little for a device to fetch. The published files are the only record of the numbers.

  shelf/kciq/index.json   { n, slots, base, shards, block, journals:[[name, publisher, count(, KCI number)], …], ymMin, ymMax,
                          stop, checked, moved, built, files:{ name: the first 10 hex digits of its SHA-256 } } — n papers in
                          slots rows; a journal keeps its place in the list too;
                          moved: { a KCI number: the number the same paper is kept under } (one_each)
  shelf/kciq/order.bin    the numbers of the papers, newest first, as runs of following numbers (varints: first, how many)
  shelf/kciq/m/<b>.tsv    the rows b*block …, one a line:
                          id \t o \t journalIdx \t yyyymm \t vol \t iss \t fp \t lp \t open \t cites \t doi \t authors \t title \t abLead [\t keywords]
The rest is made from the first `base` rows. The app reads the rows after them (TAIL at most) as they are; when there are
more, base moves to the end:
  shelf/kciq/f.bin        for each row: u16 journalIdx, u16 ym (year*13+month, month 0 when unknown), u16 cites (capped
                          65535), u8 flags (bit0 원문 공개) — so the whole set can be filtered (by journal, by year) and
                          sorted (by times cited) without the rows
  shelf/kciq/fz.bin       the same column by column, gzipped (the site sends a .bin as it is): a tenth of it, and what the app
                          reads; f.bin is for a page opened before 2026-12-26
  shelf/kciq/ids.bin      for each row: u32, the number in its KCI id (0: none)
  shelf/kciq/refs.json    { case number: [[row, 0 in the title | 1 in the abstract or keywords], …] }
  shelf/kciq/p/<k>.bin    the two-letter pieces whose hash is k, each with the rows that hold it — in their title (with
                          the authors and the journal), else only in the start of their abstract (two lists, so a search
                          can put first the papers whose title says what was asked)
  shelf/kciq/x/           what p/ cannot answer: hanja read in Hangul, words across a space, Latin words by three letters, DOIs,
                          article numbers, short names, spellings (kci_words.py). One more set of files: p/ does not know it

A piece is two letters next to each other within a word (letters: Hangul, Latin, digits, Hanja); a word of one letter has
none, nor does a piece with a digit in it. The pieces nearly every paper has are left out (STOP of them) and listed in
index.json. Shard file: the same shape as shelf/precq/p, but each piece has two lists (title, abstract) not three.

  python3 kci_index.py <shelf/kci> <shelf/kciq>
"""
import collections, datetime, gzip, hashlib, json, os, re, struct, sys, unicodedata
from pathlib import Path
import kci_jlist, kci_words

SHARDS, BLOCK, LEAD = 256, 32, 320   # (a page of 20 rows is found in a dozen blocks or more: 7 KB each as sent)
TAIL = 2048   # rows after `base` at most: what a device reads whole, and how seldom the shards are made again
STOP_FRAC, STOP_FLOOR = 0.5, 64   # a piece in half the papers or more (and at least STOP_FLOOR of them) is left out of a search
LETTERS = re.compile(r'[^0-9A-Za-zㄱ-ㆎ가-힣㐀-䶿一-鿿豈-﫿]+')


# Do not consume the next year while skipping an adjacent date, e.g.
# '20일자 2024모730 결정' or '26일 선고 2025 도4422 판결'.
CASE_REF = re.compile(r'(?<!\d)(?=((?:\d{4}|\d{2})\s*[가-힣](?:\s*[가-힣]){0,2}\s*\d{1,7})(?!\d))')


def case_refs(value):
    for match in CASE_REF.finditer(unicodedata.normalize('NFKC', value)):
        key = re.sub(r'\s+', '', match.group(1))
        if not re.match(r'\d+(?:[년월일조항호쪽제]|대와제)', key):
            yield key


def hash_of(s, n):   # the same as precq.js / kciq.js
    h = 0
    for ch in s:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h % n


def words(text):
    return LETTERS.sub(' ', unicodedata.normalize('NFKC', text or '')).lower().split()


def pieces(text):   # (a number is left to be found whole, not by its two-letter pieces)
    out = set()
    for w in words(text):
        for i in range(len(w) - 1):
            p = w[i:i + 2]
            if not (p[0].isdigit() or p[1].isdigit()):
                out.add(p)
    return out


def varint(n, out):
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return


def num(x):
    try:
        return int(re.sub(r'\D', '', str(x)) or 0)
    except ValueError:
        return 0


def issue_no(x):
    """4-2 and 2(2), an issue in parts, keep their parts: 42 is another issue."""
    parts = re.findall(r'\d+', str(x or ''))
    return '-'.join(str(int(p)) for p in parts) if len(parts) > 1 else num(x) or ''


# KCI journal pages, poCitaView.kci?sereId=<id>, checked 2026-12-20.
# A publisher reduced to "법학연구소" is not a journal identifier.
VENUES = {
    '001866': ('법학연구', '부산대학교 법학연구소', '1225-2689 2671-6216'),
    '001305': ('법학연구', '한국법학회', '1229-3113 2951-5165'),
    '002101': ('법학연구', '연세대학교 법학연구원', '1226-8879'),
    'SER000000706': ('법학연구', '경상국립대학교 법학연구소', '1975-2784'),
    'SER000002238': ('법학연구', '전북대학교 부설법학연구소', '1598-8937'),
    'SER000011700': ('법학연구', '충남대학교 법학연구소', '1229-2699 2671-8553'),
    'SER000011770': ('법학연구', '충북대학교 법학연구소', '1225-2832 2671-5988'),
    'SER000012159': ('법학연구', '인하대학교 법학연구소', '1229-6910 2765-5474'),
    '001798': ('법학논총', '한양대학교 법학연구소', '1225-228X 2713-6140'),
    '002100': ('법학논총', '전남대학교 법학연구소', '1738-6233'),
    'SER000000827': ('법학논총', '조선대학교 법학연구원', '1738-1363 2671-6690'),
    'SER000013588': ('법학논총', '국민대학교 법학연구소', '1225-9969'),
    'SER000013737': ('법학논총', '단국대학교 법학연구소', '1738-3242'),
    'SER000014369': ('법학논총', '숭실대학교 법학연구소', '1975-0005 2671-7557'),
    'SER000005295': ('Korea Legislation Research Institute Journal of Law and Legislation', '한국법제연구원', '2234-7526'),
    'SER000005605': ('인권법평론', '전남대학교 공익인권법센터', '1976-6238'),
    'SER000009107': ('연세법학', '연세법학회', '1226-8887'),
    'SER000004602': ('입법학연구', '한국입법학회', '1229-9251'),
}
BY_SN = {sn: k for k, (_, _, sns) in VENUES.items() for sn in sns.split()}
BY_VENUE = {(j, p): k for k, (j, p, _) in VENUES.items()}

# KCI's OAI archive has used both the short Korean publisher and the same
# name with its Hanja in parentheses. They are one society, not two journal
# filters. Keep this exact and conservative; same-title journals from
# different institutions must remain separate.
PUBLISHER_ALIASES = {
    ('행정법연구', '행정법이론실무학회(行政法理論實務學會)'): '행정법이론실무학회',
}


def canonical_publisher(journal, publisher):
    return PUBLISHER_ALIASES.get((journal or '', publisher or ''), publisher or '')



def identify(r, sere=''):
    sid, sn = r.get('sere') or sere, BY_SN.get(r.get('sn'))
    if sid and sn and sid != sn:
        return r
    key = sid or sn
    if key in VENUES:
        j, pub, _ = VENUES[key]
        if j == r.get('j') and r.get('p', '') in ('', pub, '법학연구소', '부설법학연구소', '법학연구원'):
            return dict(r, p=pub, sere=key)
    return r


def compatible(a, b):
    for k in ('j', 'y', 'fp', 'sere'):
        if a.get(k) and b.get(k) and str(a[k]) != str(b[k]):
            return False
    if a.get('j') in ('법학연구', '법학논총') and a.get('p') and b.get('p') and a['p'] != b['p']:
        return False
    return True


# Errata in the annual export, checked against the issue contents and
# individual bibliographic records on 2026-12-20. Only correct these exact
# source rows. Never relax page matching or infer access to a PDF.
# (ART002867943 has the wrong page in the numbered feed too, between papers of 237-259 and 279-297.)
ANNUAL_PAGES = {
    # ART002867943, ART003055488, ART003109025
    ('토지공법연구', '1226-251X', '2022', '99', '', '161', '278', ('임숙녀',),
     '가로주택정비사업 시행절차의 문제점 및 개선방안 - 조합설립 인가를 중심으로 -'): ('261', '278'),
    ('토지공법연구', '1226-251X', '2024', '105', '', '135', '187', ('신연수', '이재란', '조계표'),
     '주취자 보호조치에 관한 법적 고찰과 정책적 제언'): ('155', '187'),
    ('토지공법연구', '1226-251X', '2024', '107', '', '357', '428', ('이재란', '신연수', '조계표'),
     '수도권 인구집중과 지방소멸에 대한 정책적 고찰'): ('397', '428'),
    # ART002946073
    ('중앙법학', '1598-558X', '2023', '25', '1', '141', '164', ('방철',),
     '심리생리검사 결과의 증거능력에 관한 소고'): ('147', '170'),
}


# KCI registered these two papers of 가족법연구 17-2 under 17-1 as well, an issue whose contents have neither (2026-12-25): one number
# each is left. Under 17-2 an author's name is run together with his university's, and the other record has the names right.
TWICE = {'ART000861590': 'ART000860392', 'ART000860383': 'ART000860393'}


# The yearly lists keep a journal's old name, or its institute's bare one, where the numbered papers have the present name
# (compared paper by paper; 1598-8937, 전북대학교, is the only 법학연구 whose institute is written 부설법학연구소).
RENAMED = {
    ('통상법률', '법무부'): ('국제법무연구', '법무부'),
    ('國際去來와 法', '법학연구소'): ('국제거래와 법', '법학연구소'),
    ('법학연구', '부설법학연구소'): ('법학연구', '전북대학교 부설법학연구소'),
}


def right_pages(r):
    key = (r.get('j'), r.get('sn'), r.get('y'), r.get('v'), r.get('i', ''),
           r.get('fp'), r.get('lp'), tuple(r.get('a') or ()), r.get('t'))
    pages = ANNUAL_PAGES.get(key)
    return dict(r, fp=pages[0], lp=pages[1]) if pages else r


def annual_record(r):
    if not r.get('id'):
        r = right_pages(r)
    j, p = RENAMED.get((r.get('j'), r.get('p')), (None, None))
    return identify(dict(r, j=j, p=p) if j else r)


def citation_key(r):
    """Only complete page ranges in a numbered issue are usable as independent evidence."""
    fields = tuple(str(r.get(k) or '').strip() for k in ('j', 'y', 'v', 'i', 'fp', 'lp'))
    if fields[0] and fields[1] and any(fields[2:4]) and all(x.isdigit() for x in fields[4:]):
        return fields[:2] + tuple(str(int(k)) if k.isascii() and k.isdigit() else k for k in fields[2:])


def same_printed_work(a, b):
    """Compare an annual CSV row with a numbered paper at the exact same citation."""
    if not citation_key(a) or citation_key(a) != citation_key(b):
        return False
    if a.get('sere') and b.get('sere') and a['sere'] != b['sere']:
        return False
    if a.get('sn') and b.get('sn') and a['sn'] != b['sn']:
        return False
    pa, pb = (tkey(x.get('p')) for x in (a, b))
    if not pa or not pb:
        return False
    if pa != pb:
        short, long = sorted((pa, pb), key=len)
        if short not in ('법학연구소', '부설법학연구소', '법학연구원') or not long.endswith(short):
            return False
    # Some annual files lose non-Korean characters. Require the surviving
    # characters, in order, in both the author and the title of the numbered paper.
    def remains(x, y, least):
        stream = iter(y)
        return len(x) >= least and len(x) < len(y) and all(ch in stream for ch in x)
    ta, tb = (tkey(x.get('t')) for x in (a, b))
    aa, ab = (tkey((x.get('a') or [''])[0]) for x in (a, b))
    if not aa or not ab or not ta or not tb:
        return False
    # Check all contributors. Reproduce the CSV's exact character loss
    # instead of treating a missing character in a name as a wildcard.
    def legacy(s):
        return s.encode('cp949', 'replace').decode('cp949').replace('?', '？')
    if a['a'] != b['a']:
        encoded = [legacy(s) for s in b['a']]
        if b.get('id') == 'ART002739993' and b['a'] == ['周玲艳', '郭谊', '제혜금']:
            encoded[-1] = '？慧琴'
        if encoded != a['a']:
            # The yearly CSV occasionally inserts spaces inside a Korean name
            # (최 용) while the numbered record writes the same name closed (최용).
            # This is safe only at the exact citation already required above.
            compact = lambda names: [re.sub(r'\s+', '', name) for name in names]
            if compact(a['a']) != compact(b['a']):
                return False
    if aa == ab:
        # KCI annual lists sometimes strip a Latin accent or Simplified Chinese
        # characters in a parenthetical. Do not use this outside an exact citation.
        def plain(t):
            return ''.join(ch for ch in unicodedata.normalize('NFD', t) if not unicodedata.combining(ch))
        def omit_han(t):
            return re.sub(r'[一-龥]', '', t)
        if len(ta) >= 12 and (plain(ta) == plain(tb) or
                (len(omit_han(ta)) >= 12 and omit_han(ta) == omit_han(tb) and remains(ta, tb, 12))):
            return True
        if ta == tb:
            return True
        if (len(ta) >= 8 and len(tb) == len(ta) + 1 and
                ('？' in a['t'] or 'ー' in b['t']) and remains(ta, tb, 8)):
            return True
        # The portal may omit the subtitle or strip an angle-bracketed film title.
        def main(t):
            return tkey(re.split(r'\s+[-–—―:]\s*', re.sub(r'<[^<>]+>', '', t), maxsplit=1)[0])
        first, second = (main(x['t']) for x in (a, b))
        if first == second and len(first) >= 8 and (first in (ta, tb) or
                tkey(re.sub(r'<[^<>]+>', '', a['t'])) == tkey(re.sub(r'<[^<>]+>', '', b['t']))):
            return True
    if not re.search(r'[가-힣]', ta + tb) and re.search(r'[一-龥ぁ-ヿ]', ta):
        return len(ta) >= 4 and ta == tkey(legacy(b['t']))
    return False


def bulk_papers(src, gathered):
    """the papers of shelf/kci/bulk/ (kci_bulk.py: KCI's yearly list, no article number) that the OAI gathering has not
    brought (the same title in the same year): no id, no month, their keywords where the abstract would be"""
    d = os.path.join(src, 'bulk')
    key = lambda r: (tkey(r.get('t')), str(r.get('y', '')))
    have, out = collections.defaultdict(list), []
    printed = collections.defaultdict(list)
    for r in gathered:
        have[key(r)].append(r)
        if r.get('id') and citation_key(r):
            printed[citation_key(r)].append(r)
    for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if re.fullmatch(r'\d{4}\.json', name):
            for r in json.loads(Path(d, name).read_text(encoding='utf-8')):
                r = annual_record(r)
                if r.get('t') and r.get('j'):
                    exact = [x for x in have[key(r)] if compatible(x, r)]
                    matches = exact or [x for x in printed.get(citation_key(r), []) if same_printed_work(r, x)]
                    if exact or len(matches) == 1:
                        # Preserve annual keywords even when an OAI abstract supersedes
                        # the older metadata. Never overwrite the abstract or infer access.
                        if len(matches) == 1 and r.get('kw') and matches[0].get('id'):
                            hit = matches[0]
                            if not hit.get('ab', '').startswith('주제어: ') and citation_key(r) and citation_key(hit) == citation_key(r):
                                hit['annual_kw'] = ' '.join(r['kw'].split())[:LEAD]
                        continue
                    have[key(r)].append(r)
                    row = {k: r[k] for k in ('t', 'a', 'j', 'p', 'y', 'v', 'i', 'fp', 'lp') if r.get(k)}
                    if r.get('kw'):
                        row['ab'] = '주제어: ' + r['kw']
                    out.append(row)
    return out


def early_papers(path, docs):
    """The papers printed before KCI's numbers begin (early_papers.mjs), under the journal and publisher the index has for them,
    without those KCI has as well. No id: the app finds their page by journal, title, author and year (early-papers.js).
    A paper of KCI's yearly list that stands there too is marked as they are: another site gives its text."""
    plain = lambda t: tkey(kci_words.soft(kci_words.hangulize(t or '')))
    house = lambda p: re.sub(r'^사단법인|^\(사\)|^사(?=한국|대한)|부설|[^\w가-힣]', '', p)
    def told(r):
        t = plain(re.sub(r'^\s*(?:\[[^\]]*\]|【[^】]*】)', '', r['t']))
        return t, {plain(n)[:1].replace('금', '김') for n in r.get('a') or ()}, (num(r.get('v')), num(r.get('fp')), r['y']), issue_no(r.get('i')), num(r.get('lp'))
    def one(a, b):   # (on the same page; or an author's surname the same, and the title whole or as far as the shorter goes, or both pages)
        if a[2] == b[2] and a[2][0] and a[2][1] and (a[3] == b[3] or not (a[3] and b[3])):
            return True
        if a[1] & b[1] and a[2][1:] == b[2][1:] and a[2][1] and a[4] == b[4] > a[2][1]:
            return True
        s, t = sorted((a[0], b[0]), key=len)
        return (not (a[1] and b[1]) or a[1] & b[1] or len(s) > 24 and s == t) and (s == t or len(s) > 7 and t.startswith(s))
    early = [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()]
    printed, held = {tkey(r['j']) for r in early}, collections.defaultdict(lambda: collections.defaultdict(list))
    for r in docs:
        if tkey(r.get('j')) in printed:
            held[tkey(r['j'])][r['j'], r.get('p', '')].append(r)
    known, out = {}, []
    for r in early:
        of, h = held[tkey(r['j'])], house(r['p'])
        names = [n for n in of if h == house(n[1]) or n[0] not in ('법학연구', '법학논총') and h.endswith(house(n[1]))]
        if names:
            r = dict(r, j=names[0][0], p=names[0][1])
        for n in names:
            if n not in known:
                known[n] = collections.defaultdict(list)
                for x in of[n]:
                    known[n][num(x.get('y'))].append((told(x), x))
        mine = told(r)
        r = {**r, 'v': re.sub(r'\s*[ㆍ·]\s*', '·', r.get('v', '')), 'i': '' if r.get('i', '').endswith('S') else r.get('i', '')}   # (4ㆍ5: two volumes in one; 1S: a special issue, no 1)
        same = [(k, x) for n in names for y in (-1, 0, 1) for k, x in known[n].get(num(r['y']) + y, ()) if one(mine, k)]
        if not same:
            out.append(r)
        for k, x in same if r.get('open') else ():
            if not x.get('id') and k[0] == mine[0] and k[2] == mine[2]:   # (its title, volume, first page and year)
                x['open'] = 1
    return out


def tkey(t):
    text = unicodedata.normalize('NFKC', str(t or '')).casefold()
    # In 법조 the OAI feed uses the modifier letters ʻ…ʼ as quotation marks.
    # In the yearly CSV these same pairs can appear as ？…？. Keep standalone
    # modifier letters (e.g. in names) and the quoted text itself.
    text = re.sub(r'ʻ([^ʻʼ]*[가-힣][^ʻʼ]*)ʼ', r'\1', text)
    return ''.join(c for c in text if c.isalnum())


def issue_lists(src, lists):
    """Read KCI's issue menu and individual contents. VOL numbers repeat across journals."""
    def read(filename):
        path = os.path.join(src, filename)
        if not os.path.isfile(path):
            return {}
        with open(path, encoding='utf-8') as fh:
            return json.load(fh)
    catalog = {}
    for sid, issues in read('issue-years.json').items():
        for vid, (y, v, i) in issues.items():
            if re.fullmatch(r'VOL[0-9]{6,12}', vid) and re.fullmatch(r'(?:18|19|20)[0-9]{2}', y):
                catalog[sid, vid] = {'y': y, 'v': v, 'i': i}
    for sid, issues in read('contents.json').items():
        rows = lists.setdefault(sid, {'rows': []})['rows']
        known = {r['id']: r for r in rows}
        for vid, entries in issues.items():
            if (sid, vid) not in catalog:
                continue
            for aid, (title, fp, lp) in entries.items():
                if not re.fullmatch(r'ART[0-9]{6,12}', aid) or not title:
                    continue
                if aid not in known:
                    row = dict(id=aid, t=title, vol=vid, fp=fp, lp=lp, kw='', ym='', toc=True)
                    rows.append(row)
                    known[aid] = row
    return catalog


# KCI article detail provides these parallel titles. Require the exact issue and pages too.
# Do not merge arbitrary titles purely on the basis of shared pagination.
JCJ_TRANSLATIONS = {
    'ART002735363': ('The Right to Privacy and the Australian Constitution', '호주의 헌법과 프라이버시권', '155', '186'),
    'ART002735369': ('State examinations in the living room -The legal and ethical limits of AI supported online proctoring systems-',
                     '거실에서 실시하는 국가시험-인공지능 기반 온라인 시험 감독의 법적, 윤리적 한계-', '187', '220'),
}


def jlist_papers(src, papers):
    """Merge the journal list with dated contents. A full OAI record always wins."""
    lists = kci_jlist.load(src)
    catalog = issue_lists(src, lists)
    if not lists:
        return []
    names = {}   # sere → (journal, publisher) as the gathering names it, else KCI's registry, else the app's journal list
    reg = os.path.join(src, 'journals.json')
    if os.path.exists(reg):
        for k, v in json.loads(Path(reg).read_text(encoding='utf-8')).get('sere', {}).items():
            if v.get('j'):
                names[k] = (v['j'], v.get('p', ''))
    current_titles = {}
    app = os.path.join(os.path.dirname(os.path.abspath(src)), 'kci-journals.json')
    if os.path.exists(app):
        for v in json.loads(Path(app).read_text(encoding='utf-8')):
            names.setdefault(v['s'], (v['k'], v.get('p', '')))
            current_titles[v['s']] = (v['k'], v.get('p', ''))
    for sid, (j, pub, _) in VENUES.items():
        names.setdefault(sid, (j, pub))
    names.setdefault('SER000003515', ('명지법학', '법학연구소'))
    names.setdefault('SER000005834', ('행정법학', '한국행정법학회'))
    told = Path(src, 'society.json')
    told = json.loads(told.read_text(encoding='utf-8')) if told.exists() else {}
    issue, seen = {}, collections.defaultdict(collections.Counter)
    for sere, d in lists.items():
        for r in d['rows']:
            g = papers.get(r['id'])
            if g:
                # The full record replaces the list entry, but OAI need not
                # supply the journal's keywords. Keep them separate from the abstract.
                if (r.get('kw') and tkey(r['t']) and tkey(g.get('t')) == tkey(r['t'])
                        and r.get('fp') and g.get('fp') == r['fp']
                        and (g.get('lp') or '') == (r.get('lp') or '')
                        and (r.get('lp') or (len(r.get('ym', '')) == 6
                             and r['ym'] == str(g.get('y', '')) + str(g.get('m', '')).zfill(2)))):
                    g.setdefault('_listed_kw', []).append(r['kw'])
                seen[sere][(g.get('j', ''), g.get('p', ''))] += 1
                if r['vol'] and g.get('y'):
                    issue.setdefault((sere, r['vol']), {k: g.get(k, '') for k in ('y', 'm', 'v', 'i')})
    for sere, c in seen.items():
        names[sere] = c.most_common(1)[0][0]
    yearly = collections.defaultdict(list)
    d = os.path.join(src, 'bulk')
    for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if re.fullmatch(r'\d{4}\.json', name):
            for r in json.loads(Path(d, name).read_text(encoding='utf-8')):
                yearly[(tkey(r.get('t')), tkey(r.get('j')))].append(annual_record(r))
    out, accepted = [], set(papers)
    for sere, d in sorted(lists.items()):
        if sere not in names:
            continue
        for r in d['rows']:
            if r['id'] in accepted:
                continue
            # Journals change names. Only apply confirmed current names to these, from their issues of 2026 on.
            listed = catalog.get((sere, r['vol']))
            recent = r.get('toc') and listed and listed['y'] >= '2026' and sere in ('000776', '001781', '001293', 'SER000002272')
            j, p = current_titles.get(sere, names[sere]) if recent else names[sere]
            row = identify({'id': r['id'], 't': r['t'], 'j': j, 'p': p}, sere)
            when = issue.get((sere, r['vol']))
            # Year is reliable even when the issue has no publication month.
            if not when and listed and not r.get('ym'):
                when = listed
            known = dict(row, fp=r.get('fp'), lp=r.get('lp'), y=(when or {}).get('y') or r.get('ym', '')[:4])
            same = [x for x in yearly.get((tkey(r['t']), tkey(j)), []) if compatible(known, x)]
            parallel = JCJ_TRANSLATIONS.get(r['id'])
            if parallel and sere == 'SER000004149' and when and not same:
                en, ko, fp, lp = parallel
                if (r['t'], r['fp'], r['lp']) == (en, fp, lp) and tuple(when.get(k) for k in ('y', 'v', 'i')) == ('2021', '8', '1'):
                    pairs = [x for x in yearly.get((tkey(ko), tkey(j)), [])
                             if tuple(x.get(k) for k in ('y', 'v', 'i', 'fp', 'lp')) == ('2021', '8', '1', fp, lp)]
                    if len(pairs) == 1:
                        same = pairs
                        row['t'] = pairs[0]['t']
                        row['ab'] = '주제어: ' + en
            if j in ('법학연구', '법학논총') and not row.get('sere'):
                same = []
            if when:
                row.update({k: v for k, v in when.items() if v})
                same = [x for x in same if str(x.get('y')) == when['y']]
            elif len(same) == 1:
                row.update({k: same[0][k] for k in ('y', 'v', 'i') if same[0].get(k)})
            elif r['ym']:
                row['y'], row['m'] = r['ym'][:4], r['ym'][4:] if r['ym'][4:] != '00' else ''
                if listed and listed['y'] == row['y']:
                    row.update(v=listed['v'], i=listed['i'])
            else:
                continue
            if len(same) == 1:   # (the yearly list's authors, and its volume and issue where the issue left them out)
                row.update({k: same[0][k] for k in ('a', 'v', 'i') if same[0].get(k) and not row.get(k)})
            row.update({k: r[k] for k in ('fp', 'lp') if r[k]})
            row.update(told.get(r['id'], {}))
            # M310 ORTE_YN=Y includes previews (e.g. ART003336296). The reader
            # checks sources.json by article id for an actual download.
            # Adding an article ID must not drop words that made a yearly record searchable.
            keywords = [same[0].get('kw')] if len(same) == 1 else []
            words = list(dict.fromkeys(x.strip() for kw in keywords + [r['kw']] if kw for x in kw.split(',') if x.strip()))
            if words:
                row['ab'] = (row['ab'] + ', ' if row.get('ab') else '주제어: ') + ', '.join(words)
            accepted.add(row['id'])
            out.append({k: v for k, v in row.items() if v not in ('', None)})
    return out


REPLACED = 'ART003182108', 'ART003183287'


def reconcile_environmental_law(docs):
    """KCI VOL000181368 and the replacement record agree on both authors and the citation.
    The endpoint for the earlier single-author ID reports a nonexistent paper (2026-12-20).
    Leave the raw OAI archive intact. Never transfer access flags or an OAI ID to another record.
    """
    old_id, live_id = REPLACED
    pair = {r.get('id'): r for r in docs if r.get('id') in (old_id, live_id)}
    if live_id not in pair:
        return docs
    title = '국제플라스틱협약 논의상 플라스틱 대안재에 관한 연구 -환경부 고시(EL724) 개선 필요성을 중심으로-'
    doi = '10.18215/elvlp.33.1..202502.51'
    authors = ['최영진', '이석원']
    for aid, row in pair.items():
        if (row.get('t') != title or row.get('p') not in ('비교법학연구소', '강원대학교 비교법학연구소')
                or citation_key(row) != ('환경법과 정책', '2025', '33', '1', '51', '71')
                or row.get('sere', 'SER000001109') != 'SER000001109'
                or row.get('sn', '1976-3743') != '1976-3743'
                or row.get('m', '02') != '02' or row.get('doi', doi) != doi
                or row.get('a', []) not in ([authors[:1]] if aid == old_id else [[], authors])):
            return docs
    live = dict(pair[live_id], a=authors, m='02', doi=doi)
    return [live if r.get('id') == live_id else r for r in docs if r.get('id') != old_id]


def annual_fingerprint(row):
    """A change to any bibliographic field invalidates the reviewed ID binding."""
    values = [row.get(k, '') for k in ('j','p','y','v','i','fp','lp','t','a')]
    return hashlib.sha256(json.dumps(values, ensure_ascii=False, separators=(',', ':')).encode()).hexdigest()[:32]


def apply_catalog(docs, folder):
    """Supplement only. The current OAI and issue archives always own their IDs."""
    used = {r['id']: r for r in docs if r.get('id')}
    annual = collections.defaultdict(list)
    titles = set()
    for row in docs:
        if not row.get('id'):
            annual[annual_fingerprint(row)].append(row)
        titles.add((tkey(row.get('j')), row.get('y'), tkey(row.get('t'))))
    seen = set()

    def check(aid):
        if not re.fullmatch(r'ART[0-9]{9}', aid) or aid in seen:
            raise ValueError('Invalid or repeated catalogue ID: ' + aid)
        seen.add(aid)

    for line in (folder / 'annual.jsonl').read_text(encoding='utf-8').splitlines():
        signature, aid, *edits = json.loads(line)
        check(aid)
        matches = annual.get(signature, ())
        if aid in used or len(matches) != 1 or matches[0].get('id'):
            continue
        row = matches[0]
        if edits:
            patch, = edits
            if set(patch) - {'t','a','sere'}:
                raise ValueError('Invalid catalogue correction for ' + aid)
            if 'sere' in patch:
                sid = patch['sere']
                if sid not in VENUES or VENUES[sid][0] != row['j']:
                    raise ValueError('Invalid catalogue venue for ' + aid)
                row.update(identify(row, sid))
            for key in ('t', 'a'):
                if patch.get(key):
                    row[key] = patch[key]
        row['id'] = aid
        used[aid] = row

    for name in ('1974-2012', '2013-2017', '2018-2024', '2025-2026'):
        for line in (folder / (name + '.jsonl')).read_text(encoding='utf-8').splitlines():
            row = json.loads(line)
            aid = row['id']
            check(aid)
            if set(row) - {'id','t','a','j','p','y','v','i','fp','lp','annual_kw','doi'}:
                raise ValueError('Non-bibliographic catalogue field for ' + aid)
            if not citation_key(row) or not row.get('a') or not row.get('t') or not row.get('p'):
                raise ValueError('Incomplete catalogue row for ' + aid)
            key = (tkey(row['j']), row['y'], tkey(row['t']))
            held = used.get(aid)
            # A KCI record that has since come in for this paper brings no keywords: the reviewed ones stay with it.
            if held and row.get('annual_kw') and citation_key(held) == citation_key(row) and tkey(held['t']) == key[2]:
                held.setdefault('annual_kw', row['annual_kw'])
            if held or key in titles:
                continue
            docs.append(row)
            used[aid] = row
    return len(seen)


def apply_catalog_keywords(docs, path):
    """Bind each export's extra search terms to an ID and its reviewed bibliography."""
    terms = {}
    for line in path.read_text(encoding='utf-8').splitlines():
        aid, signature, kw = line.split('\t')
        if (not re.fullmatch(r'ART[0-9]{9}', aid) or aid in terms or
                not re.fullmatch(r'[0-9a-f]{32}', signature) or not kw.strip() or len(kw) > LEAD):
            raise ValueError('Invalid catalogue keywords for ' + aid)
        terms[aid] = signature, kw
    for row in docs:
        item = terms.get(row.get('id'))
        # (KCI's record, once it has come in, names the authors the export left out)
        if not item or item[0] not in (annual_fingerprint(row), annual_fingerprint(dict(row, a=''))):
            continue
        old = row.get('annual_kw', '')
        seen = {word.strip() for word in old.split(',')}
        extra = [word for word in item[1].split(', ') if word not in seen]
        combined = ', '.join(filter(None, [old, *extra]))
        if len(combined) <= LEAD:
            row['annual_kw'] = combined


def digest(data):
    return hashlib.sha256(data).hexdigest()[:10]


def write_changed(path, data):
    """Never half a file, and none written again with the same bytes."""
    if not path.is_file() or path.read_bytes() != data:
        part = path.with_name(path.name + '.part')
        part.write_bytes(data)
        os.replace(part, path)


def published(dst):
    """The manifest and the rows of the index in dst; none before the first. Rows that are not the manifest's stop the
    build: numbering them anew would make every device and git take the whole index again."""
    path = Path(dst, 'index.json')
    if not path.is_file():
        return {}, []
    old, rows = json.loads(path.read_text(encoding='utf-8')), []
    for b in range(0, old['slots'], old['block']):
        name = 'm/%d.tsv' % (b // old['block'])
        data = Path(dst, name).read_bytes()
        if digest(data) != old['files'][name]:
            sys.exit('%s/%s is not the published one: restore %s from git' % (dst, name, dst))
        rows += data.decode('utf-8').split('\n')[:-1]
    return old, rows


def year_month(r):
    y, m = num(r.get('y')), num(r.get('m'))
    return y, m if 1 <= m <= 12 else 0   # (0: unknown)


def author(a):
    return a.replace(' ', '') if re.fullmatch('[가-힣](?: [가-힣]){1,3}|[㐀-鿿豈-﫿](?: [㐀-鿿豈-﫿]){1,3}', a) else a   # '홍 길 동', '洪 吉 童', as a journal prints it: no search for the name finds it


def row_of(r, journal):
    y, m = year_month(r)
    # The app reads open 0 as "not open" where there is an o, and as "not known" where there is none: a KCI record that
    # does not answer Y or N goes without its o.
    cells = [r.get('id', ''), '' if r.get('open') is None else r.get('o', ''), journal, '%04d%02d' % (y, m) if y else '',
             r['v'] if '·' in str(r.get('v')) else num(r.get('v')) or '', issue_no(r.get('i')), num(r.get('fp')) or '', num(r.get('lp')) or '', 1 if r.get('open') else 0, num(r.get('c')) or '',
             r.get('doi', ''), '·'.join(map(author, r.get('a', []))), r.get('t', ''), re.sub(r'\s+', ' ', r.get('ab', ''))[:LEAD]]
    if r.get('annual_kw'):
        cells.append(r['annual_kw'])
    return '\t'.join(re.sub(r'\s+', ' ', str(x)) for x in cells)


def numbered(docs, old, rows):
    """docs (newest first) as rows after those published → journals, all rows, the number of each doc's row."""
    count = collections.Counter((r.get('j', ''), r.get('p', '')) for r in docs)
    journals = [tuple(j[:2]) for j in old.get('journals', [])]
    seen = set(journals)
    journals += [k for k, _ in count.most_common() if k not in seen]
    place = {k: i for i, k in enumerate(journals)}
    known = collections.defaultdict(collections.deque)
    for i, row in enumerate(rows):
        known[row].append(i)
    rows, order = rows[:], []
    for r in docs:
        row = row_of(r, place[r.get('j', ''), r.get('p', '')])
        if known.get(row):
            order.append(known[row].popleft())
        else:
            order.append(len(rows))
            rows.append(row)
    return [[*k, count[k]] + ([BY_VENUE[k]] if k in BY_VENUE else []) for k in journals], rows, order


def base_files(rows, journals):
    """What is made of the first rows, by name, and the pieces left out: the same rows, the same bytes."""
    fields, ids, refs = bytearray(), bytearray(), collections.defaultdict(list)
    lists = collections.defaultdict(lambda: ([], []))
    for i, row in enumerate(rows):
        c = row.split('\t')
        ym = int(c[3][:4]) * 13 + int(c[3][4:]) if c[3] else 0   # *13 so Dec-Y and unknown-month-(Y+1) never collide
        fields += struct.pack('<HHHB', int(c[2]), min(ym, 65535), min(int(c[9] or 0), 65535), int(c[8]))
        ids += struct.pack('<I', int(c[0][3:]) if re.fullmatch('ART[0-9]{9}', c[0]) else 0)
        # A case number cannot be represented by letter pieces: its rows are listed whole.
        for level, text in enumerate(c[12:]):
            for key in case_refs(text):
                if not refs[key] or refs[key][-1][0] != i:
                    refs[key].append([i, min(level, 1)])
        # a paper's title, authors and journal (list 0), and what only the start of its abstract or its keywords have (list 1)
        head = pieces(' '.join([c[12], c[11], journals[int(c[2])][0]]))
        for f, found in enumerate((head, pieces(' '.join(c[13:])) - head)):
            for p in found:
                lists[p][f].append(i)
    cut = max(STOP_FLOOR, int(STOP_FRAC * len(rows)))   # only near-universal pieces (으로, 하는 …), not topical ones (입법, 선거)
    stop = sorted(p for p, (a, b) in lists.items() if len(a) + len(b) >= cut)
    shards = [[] for _ in range(SHARDS)]
    for p in sorted(lists.keys() - set(stop)):
        shards[hash_of(p, SHARDS)].append(p)
    packed = gzip.compress(b''.join(bytes(b for at in range(o, len(fields), 7) for b in fields[at:at + size]) for o, size in ((0, 2), (2, 2), (4, 2), (6, 1))), 9, mtime=0)
    files = {'f.bin': bytes(fields), 'fz.bin': packed, 'ids.bin': bytes(ids), 'refs.json': dumped(refs)}
    for k, found in enumerate(shards):
        head, data = bytearray(struct.pack('<H', len(found))), bytearray()
        for p in found:
            head += struct.pack('<HH', ord(p[0]), ord(p[1]))
            for held in lists[p]:
                start, last = len(data), 0
                for i in held:
                    varint(i - last, data)
                    last = i
                head += struct.pack('<II', len(data) - start, len(held))
        files['p/%d.bin' % k] = bytes(head + data)
    files.update(kci_words.more_files(rows, journals, words, pieces, varint))
    return files, stop


def dumped(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def one_each(docs):
    """One row for a paper KCI registered twice, and none for a yearly list's copy of a paper that has its number.
    → the papers left, { the number dropped: the number kept }"""
    def issue(r):
        return tuple(str(r.get(k) or '') for k in ('j', 'y', 'v', 'i'))
    def place(r):
        return (*issue(r), str(r.get('p') or ''), str(r.get('fp') or ''))
    def pages(r):
        return r.get('fp') and r.get('lp') and (r['fp'], r['lp'])
    def titled(r):   # (no issue holds two papers of one author under one title)
        t, who = tkey(r['t']), tkey((r.get('a') or [''])[0])
        return t and who and (r.get('v') or r.get('i') or r.get('fp')) and (t, who, *issue(r), '' if r.get('v') or r.get('i') else r['fp'])
    def printed(r):   # (nor two on the same pages: KCI registered it anew with its title mended)
        return r.get('a') and pages(r) and (tkey(r['t'])[:4], tkey(''.join(r['a'])), *pages(r), *issue(r))
    numbered, moved = [r for r in docs if r.get('id') and r.get('y')], {}
    held = {r['id']: r for r in numbered}
    for gone, kept in TWICE.items():
        if gone in held and kept in held and tkey(held[gone]['t']) == tkey(held[kept]['t']):
            held[kept]['a'], moved[gone] = held[gone]['a'], kept
    for sign in (titled, printed):
        twice = collections.defaultdict(list)
        for r in numbered:
            if r['id'] not in moved and sign(r):
                twice[sign(r)].append(r)
        for same in twice.values():
            if len(same) > 1:
                # (the number whose text opens; then the one with all its pages; one of the two usually has neither abstract nor DOI, or
                # fewer citations; last the later one, which is the mended one)
                keep = max(same, key=lambda r: (bool(r.get('open')), bool(pages(r)), bool(r.get('ab')) + bool(r.get('doi')), num(r.get('c')), r['id']))
                most = max(same, key=lambda r: num(r.get('c')))
                if num(most.get('c')) > num(keep.get('c')):
                    keep['c'] = most['c']
                for k in ('ab', 'doi', 'annual_kw'):
                    keep.update({k: r[k] for r in same if r.get(k) and not keep.get(k)})
                moved.update((r['id'], keep['id']) for r in same if r is not keep)
    moved = {k: moved.get(v, v) for k, v in moved.items()}
    at, under = collections.defaultdict(list), collections.defaultdict(list)
    for r in numbered:
        if r['id'] not in moved:
            under[(tkey(r['t']), *issue(r))].append(r)
            if r.get('fp'):
                at[place(r)].append(r)
    def original(r):
        for x in under[(tkey(r['t']), *issue(r))]:
            if titled(r) and titled(r) == titled(x) or pages(r) and pages(r) == pages(x):
                return x
        # The list loses hanja and Latin letters ('中 手机 物 件用'): what is left stands in the paper's own title, in order.
        # (another title altogether, a translation or a wrong page: the row stays)
        held = at[place(r)]
        if len(held) == 1:
            mine, its = tkey(r['t']), tkey(held[0]['t'])
            a, b, rest = pieces(mine), pieces(its), iter(its)
            if a and b and len(a & b) * 3 >= min(len(a), len(b)) or len(mine) > 3 and all(ch in rest for ch in mine):
                return held[0]
    out = []
    for r in docs:
        if r.get('id') in moved:
            continue
        x = original(r) if r.get('y') and not r.get('id') else None
        if not x:
            out.append(r)
        elif r.get('ab', '').startswith('주제어: ') and not x.get('annual_kw') and not x.get('ab', '').startswith('주제어: '):
            x['annual_kw'] = r['ab'][5:][:LEAD]
    return out, moved


def doubtful(rows):
    """for the night's log: how many new papers, and how many of them KCI gave with what cannot well be (it holds nothing back)"""
    of = [r.split('\t') for r in rows]
    pages = [int(r[7]) - int(r[6]) for r in of if r[6] and r[7]]
    return '새 논문 %d편: 쪽 뒤집힘 %d, 300쪽 초과 %d, 저자 없음 %d, 깨진 글자 %d' % (
        len(of), sum(n < 0 for n in pages), sum(n > 300 for n in pages), sum(not r[11] for r in of),
        sum(bool(re.search('[?？]', r[11]) or re.search(r'\ufffd|\s？|？(?=\S)', r[12])) for r in of))


def publish(docs, dst, issue_links, moved=None):
    old, rows = published(dst)
    had = {row.split('\t', 1)[0] for row in rows}
    if len(docs) < 0.9 * old.get('n', 0):   # (a source not read whole: neither papers nor numbers are given up for it)
        sys.exit('only %d papers of %d: %s left as it was' % (len(docs), old['n'], dst))
    journals, rows, order = numbered(docs, old, rows)
    if len(rows) - len(order) > max(TAIL, len(order) // 4):   # (too many rows no longer stand: numbered anew)
        old = {}
        journals, rows, order = numbered(docs, old, [])
    base = old.get('base', 0)
    if not old or len(rows) - base > TAIL:
        base = len(rows)
    files, stop = base_files(rows[:base], journals)
    for b in range(0, len(rows), BLOCK):
        files['m/%d.tsv' % (b // BLOCK)] = ''.join(row + '\n' for row in rows[b:b + BLOCK]).encode('utf-8')
    runs, first = bytearray(), 0
    for i in range(1, len(order) + 1):
        if i == len(order) or order[i] != order[i - 1] + 1:
            varint(order[first], runs)
            varint(i - first, runs)
            first = i
    files['order.bin'] = bytes(runs)
    yms = [y * 13 + m for y, m in map(year_month, docs) if y]
    meta = dict(n=len(order), slots=len(rows), base=base, shards=SHARDS, block=BLOCK, journals=journals,
                ymMin=min(yms, default=0), ymMax=max(yms, default=0), stop=stop, checked=issue_links(journals), moved=dict(sorted((moved or {}).items())),
                files={name: digest(files[name]) for name in sorted(files)})
    # Keep the release date stable on a repeat build of the same index.
    built = old.get('built') if {k: v for k, v in old.items() if k != 'built'} == json.loads(dumped(meta)) else None
    meta['built'] = built or datetime.date.today().isoformat()
    # The manifest goes last and only then is anything dropped: a build cut short leaves the published rows whole.
    for sub in ('m', 'p', 'x'):
        os.makedirs(os.path.join(dst, sub), exist_ok=True)
    for name, data in files.items():
        write_changed(Path(dst, name), data)
    write_changed(Path(dst, 'index.json'), dumped(meta))
    for sub, shape in (('m', r'(?:0|[1-9][0-9]*)\.tsv'), ('x', r'[a-z]+[0-9]*\.(?:bin|json|txt)')):
        for path in Path(dst, sub).iterdir():
            if re.fullmatch(shape, path.name) and '%s/%s' % (sub, path.name) not in files:
                path.unlink()
    print(len(order), 'papers in', len(rows), 'rows,', len(rows) - base, 'after base,', len(journals), 'journals')
    print(doubtful([row for row in rows if row.split('\t', 1)[0] not in had]))


def main(src, dst):
    law = os.path.join(src, 'law')
    papers = {}
    for name in sorted(os.listdir(law)) if os.path.isdir(law) else []:
        if name.endswith('.json') and name != 'index.json':
            for r in json.loads(Path(law, name).read_text(encoding='utf-8')):
                if r.get('id'):
                    papers[r['id']] = r   # (a paper kept under two months: the later file wins, as the list is sorted)
    # Recover SERE_ID from an exact article match when an OAI row lacks it.
    for sid, data in kci_jlist.load(src).items():
        if sid in VENUES:
            for x in data['rows']:
                if x['id'] in papers:
                    papers[x['id']] = identify(papers[x['id']], sid)
    manifest = os.path.join(src, 'issues.json')
    if os.path.exists(manifest):
        with open(manifest, encoding='utf-8') as fd:
            for issue in json.load(fd):
                for art in issue['ids']:
                    if art in papers:
                        papers[art] = identify(papers[art], issue['sere'])
    papers = {k: identify(right_pages(r)) for k, r in papers.items()}
    # Match an abbreviated OAI publisher only when title, journal, year,
    # pagination and the yearly file's identifier point to one institution.
    ambiguous = collections.defaultdict(list)
    for r in papers.values():
        if r.get('j') in ('법학연구', '법학논총') and not r.get('sere') and r.get('fp') and r.get('lp'):
            ambiguous[(tkey(r['t']), r['j'], r['y'], r['fp'], r['lp'])].append(r)
    if ambiguous:
        candidates = collections.defaultdict(set)
        yearly_dir = os.path.join(src, 'bulk')
        for name in sorted(os.listdir(yearly_dir)) if os.path.isdir(yearly_dir) else []:
            if not re.fullmatch(r'\d{4}\.json', name):
                continue
            with open(os.path.join(yearly_dir, name), encoding='utf-8') as fd:
                for x in json.load(fd):
                    if x.get('sn') in BY_SN:
                        key = (tkey(x.get('t')), x.get('j'), x.get('y'), x.get('fp'), x.get('lp'))
                        if key in ambiguous:
                            candidates[key].add(BY_SN[x['sn']])
        for key, ids in candidates.items():
            if len(ids) == len(ambiguous[key]) == 1:
                r = ambiguous[key][0]
                papers[r['id']] = identify(r, next(iter(ids)))
    # Use the verified parallel titles also when full OAI records replace the contents-only rows.
    parallel = {}
    for aid, (english, korean, fp, lp) in JCJ_TRANSLATIONS.items():
        item = papers.get(aid)
        if item and item['t'] == english and citation_key(item) == ('헌법재판연구', '2021', '8', '1', fp, lp):
            papers[aid] = dict(item, t=korean)
            parallel[aid] = english
    docs = list(papers.values())
    docs += jlist_papers(src, papers)
    docs = reconcile_environmental_law(docs)
    docs += bulk_papers(src, docs)
    for r in docs:
        listed = r.pop('_listed_kw', [])
        if listed:
            # Keep the original annual text byte-for-byte, including punctuation.
            annual = r.get('annual_kw', '')
            seen = {w.strip() for w in annual.split(',')}
            words = dict.fromkeys(' '.join(w.split()) for value in listed for w in value.split(',') if w.strip())
            extra = [w for w in words if w not in seen]
            if extra:
                r['annual_kw'] = ', '.join(filter(None, [annual, *extra]))[:LEAD]
        r['p'] = canonical_publisher(r.get('j'), r.get('p'))
    for aid, english in parallel.items():
        papers[aid]['t'] += ' = ' + english
    # Keep the source outside the rooms. Fixture and standalone builds do not
    # implicitly import the production catalogue.
    catalog = Path(src).resolve().parents[1] / '_src' / 'kci-harvest' / 'catalog-20261221'
    if catalog.is_dir():
        apply_catalog(docs, catalog)
        apply_catalog_keywords(docs, catalog / "keywords-2026.tsv")
    early = catalog.parent / 'early-papers.jsonl'
    if early.is_file():
        docs += early_papers(early, docs)
    if not docs:
        sys.exit('no law papers to index')
    docs, moved = one_each(docs)
    stands = {r.get('id') for r in docs}
    if REPLACED[1] in stands and REPLACED[0] not in stands:
        moved[REPLACED[0]] = REPLACED[1]
    # newest first: year, then month, then journal, then volume and issue descending, then first page
    def when(r):
        y, m = year_month(r)
        return (-y, -m if y else 0)
    docs.sort(key=lambda r: (when(r), r.get('j', ''), -num(r.get('v')), -num(r.get('i')), num(r.get('fp')), r.get('id', ''), r.get('t', '')))

    # Issue links are published only while their complete recorded
    # membership agrees with the current, possibly corrected, archive.
    def issue_links(journals):
        checked = {}
        manifest = os.path.join(src, 'issues.json')
        if not os.path.exists(manifest):
            return checked
        jidx = {(name, pub): i for i, (name, pub, *_) in enumerate(journals)}
        groups = collections.defaultdict(set)
        for r in docs:
            if r.get('id'):
                groups[(jidx[r.get('j', ''), r.get('p', '')], r.get('v', ''), r.get('i', ''), r.get('y', ''))].add(r['id'])
        with open(manifest, encoding='utf-8') as fd:
            for issue in json.load(fd):
                ids = issue['ids']
                if not ids or len(ids) != len(set(ids)) or ids[0] not in papers:
                    continue
                first = papers[ids[0]]
                key = (jidx.get((issue['j'], first.get('p', ''))), issue['v'], issue['i'], issue['y'])
                stand = {moved.get(k, k) for k in ids}
                if groups.get(key) == stand and all(num(papers[k].get('m')) == num(issue['m']) for k in ids):
                    checked['|'.join(map(str, key))] = [issue['sere'], issue['vol'], len(stand)]
        return checked

    publish(docs, dst, issue_links, moved)

    # Optional, public link metadata. Neither offline builds nor unrelated workflows use the network.
    if (os.getenv('GITHUB_ACTIONS')=='true' and os.getenv('GITHUB_EVENT_NAME')=='schedule'
            and os.getenv('GITHUB_REF')=='refs/heads/main'
            and os.getenv('GITHUB_WORKFLOW_REF','').endswith(('/kci-back.yml@refs/heads/main','/shelf-indexes.yml@refs/heads/main'))):
        try:
            from kci_sources import refresh
            refresh(src, [d for d in docs if d.get('id')])
        except Exception as e:
            print('Publisher links deferred:',type(e).__name__)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
