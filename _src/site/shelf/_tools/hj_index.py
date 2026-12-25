"""헌법재판소's decisions found by their words, their result and their year: shelf/hjq/, an index of the court's own public data
(공공데이터포털 15141085, 헌법재판소 판례정보, 공공누리 제1유형: 출처표시), so 판례 answers at once, without the court's service — which
gives a day's thousand answers and is silent now and then — and in one list, by what was asked: the whole bench's decisions
(전원재판부) with their results, the court's own selection of leading ones (주요 결정) with the names they go by, and its digest of
holdings (판례요지집), each passage with the decisions it is quoted from.

  shelf/hjq/v.json        { v, fmt, n, holds, shards, block, upto, built, areas, src }   (upto: the day of the newest decision)
  shelf/hjq/rows.tsv      a decision a line, newest first: number \t yyyymmdd \t result \t where it is printed (1 판례집, 2 공보, '' 결정문)
                          \t the service's own number for it (eventNum) \t 1 when it joins others (등) \t passages quoted from it
                          \t name \t the name it goes by \t its fields (numbers of areas) \t its card among the leading ones (seq)
                          \t its other numbers, ',' (of joined cases, as the court's lists give them: 2009헌바191 of 2008헌바58)
                          (fields empty at the end are left out)
  shelf/hjq/holds.tsv     a passage of the digest a line: the decisions it is quoted from (their lines, in base 36, ','; the first
                          is the one it was said in), then \t the opinion it is of, when not the court's ('반대의견'; '재판관 의견' when
                          the digest gives it no other name)
  shelf/hjq/t/<b>.json    the passages b*block …: [ title, topic, text, [[number, yyyymmdd, 등, book]…] ]
                          (topic: where the digest files it, from its article on: '제21조(언론·출판의 자유) > 【집회의 자유】')
  shelf/hjq/p/<k>.bin     the two-letter pieces whose hash is k, as shelf/precq/p/ has them (prec_search.py): for each its three
                          lists — the decisions whose name holds it, the passages whose title or topic (its 【】 and [], not
                          the articles' own headings) does, the passages whose text does
  shelf/hjq/a.json        { 'law|article': [passages filed under it] } ('헌법|21', '공직선거법|59', '형법|30의2'), and of a 항 of it
                          that they name ('헌법|37|2')
  shelf/hjq/first.json    the newest twenty, for 0128.kr/search's first screens (hj_fetch.py --late: with those of the night)
                          [ [number, day, result, name, the name it goes by, 1 when it joins others] … ]

  python3 hj_index.py <answers> <shelf/hjq>      (answers: the service's answers as hj_fetch.py keeps them)
"""
import collections, datetime, hashlib, html, json, os, re, struct, sys, unicodedata

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from prec_search import pieces, hash_of   # noqa: E402

FMT, SHARDS, BLOCK = 1, 1024, 16
PRINTED = {'판례집': '1', '공보': '2'}
B36 = '0123456789abcdefghijklmnopqrstuvwxyz'


def b36(n):
    s = ''
    while True:
        n, r = divmod(n, 36)
        s = B36[r] + s
        if not n:
            return s


def items(answer):
    it = (answer.get('body') or {}).get('items') or []
    it = it.get('item', it) if isinstance(it, dict) else it
    return it if isinstance(it, list) else [it]


def load(src, head):
    return [r for f in sorted(os.listdir(src)) if f.startswith(head) and f.endswith('.json')
            for r in items(json.load(open(os.path.join(src, f), encoding='utf-8')))]


def plain(s):   # the digest's HTML → text: its line breaks kept, spaces run together, soft hyphens gone
    s = re.sub(r'<br\s*/?>', '\n', s or '')
    s = html.unescape(re.sub(r'</?[a-zA-Z][^>\n]{0,40}>', '', s))
    s = unicodedata.normalize('NFC', s).replace('\xad', '').replace('\r', '')
    return '\n'.join(re.sub(r'[ \t\u00a0\u3000]+', ' ', l).strip() for l in s.split('\n')).strip()


one = lambda s: re.sub(r'\s+', ' ', plain(s)).strip()
# a name: '？' between two Hangul letters is a '·' lost on its way into the court's data; '제241조 의' is '제241조의' (as cases.js nameOf)
name_of = lambda s: re.sub(r'(\d조(?:의\d+)?|\d항|\d호)\s+(의|에)(?=\s)', r'\1\2', re.sub(r'([가-힣])[ \t]*[？?][ \t]*(?=[가-힣])', r'\1·', one(s)))

# a decision as the digest names it: (헌재) 2004. 10. 21. 2004헌마554등, 판례집 16-2하, 1, 39-41
SOURCE = re.compile(
    r'(?:(?:헌재\s*결?|헌법재판소)\s*)?(?:((?:19|20)\d{2})\s*[.,]\s*(\d{1,2})\s*[.,]?\s*(\d{1,2})\s*[.,]?\s*(?:선고|자|결정)?\s*,?\s*)?'
    r'(\d{2,4})\s*헌\s*([가-힣])\s*(\d+)((?:\s*[,·ㆍ]\s*(?:\d{2,4}\s*헌\s*[가-힣]\s*)?\d+(?![\d-]|\s*,\s*\d))*)\s*(등|\(병합\)|병합)?(?:\s*(?:전원재판부|결정))*'
    r'((?:\s*,?\s*(?:헌재|헌법재판소)?\s*(?:판례집|공보|헌재공보|헌법재판소공보)?\s*,?\s*(?:제\s*)?\d+\s*(?:호)?(?:\s*[-–]\s*\d)?\s*(?:[상하]|\([상하]\))?(?=\s*,))?'
    r'(?:\s*[,.]?\s*\d+(?:\s*[-–~]\s*\d+)?(?!\s*헌))*)')
# the line that opens an opinion of some of the judges: '- 반대의견(재판관 …)', '2. 재판관 …의 합헌의견', '- 과태료조항에 대한 반대의견(재판관 …)'
OPINION = re.compile(r'^[-–·•*※\s]*(?:\d+\s*[.)]\s*)?(?:(?:(?:(?!다[.,])[^\n]){0,300}?의견)?\s*[(（]\s*재판관(?! 전원)[^)）\n]*[)）]'
                     r'|재판관[^\n]{0,120}?의\s?[^\n.,]{0,60}?의견(?=\s*(?:$|[(（:⇒]))|재판관\s[가-힣\s,ㆍ·]{2,60}$|(?:일부\s*)?[가-힣]{2,7}\s?의견(?=\s*(?:$|[(（:⇒])))')
KIND = re.compile(r'(반대|별개|보충|소수|별도|단순위헌|한정위헌|한정합헌|헌법불합치|위헌|합헌|위법|적법|각하|기각|인용)\s*의견')
BOOK = re.compile(r'(판례집|공보)\s*,?\s*(?:제\s*)?(\d+)(?:\s*[-–]\s*(\d))?\s*([상하])?(?:\s*[,.]?\s*(\d+)(?!\d|\s*[-–~]\s*\d))?')
ENDS = re.compile(r'[\s,;.)\]」”"]*(?:등|각주[^ ]*)?[\s,;.)\]]*')
# where else to look, an article's heading alone, a citation alone: no text of its own ('⇒ 제21조, #67', '☞ 관련 기존 선례는 …', '？ 제15조 …')
POINTER = re.compile(r'[☞⇒→※\s]|(?:？[^\n]*|\d{4}\. ?\d+\. ?\d+\. ?\d+헌[^\n]{0,60})\Z')


def sources(line):
    out = []
    for m in SOURCE.finditer(line):
        if not m[1] and '판례집' not in (m[9] or ''):
            continue
        out.append((m.start(), m.end(), {
            'no': '%s헌%s%s' % (m[4], m[5], m[6]), 'day': '%s%02d%02d' % (m[1], int(m[2]), int(m[3])) if m[1] else '',
            'joined': bool(m[7] or m[8]), 'book': re.sub(r'\s+', ' ', m[9] or '').strip(' ,.')}))
    return out


def books(text):   # where a text says it is printed: '판례집 16-2하, 1, 39-41' → [('판례집16-2하', '1')] ('' when only a page within it is given)
    return [('%s%s%s%s' % (m[1], m[2], '-' + m[3] if m[3] else '', m[4] or ''), m[5] or '') for m in BOOK.finditer(text)]


def passages(content):
    """one entry of the digest → [{ text, op, src }]: each passage with the decisions named right after it (one named within the
    text, '(… 참조)', is no source of it). An opinion of some of the judges is a passage of its own, from its heading to its page in
    the reporter or to a blank line; with no decision named after it, src holds those it may be of, near: True, nearest first."""
    out, buf, src, op, group, run = [], [], [], '', '', 0

    def said():   # (more than its heading, or than where else to look)
        return bool(re.search('[가-힣]{2}', re.sub(r'[(（][^()（）]*(?:판례집|공보)[^()（）]*[)）]|- \S*의견\([^()]*\)|[⇒→☞].*', '', OPINION.sub('', buf[0]) + ' '.join(buf[1:]))))

    def close():
        nonlocal buf, src, op
        if buf or src:
            out.append({'text': '\n'.join(buf).strip() if not op or said() else '', 'src': src, 'op': op, 'run': run})
        buf, src, op = [], [], ''

    for l in plain(content).split('\n'):
        end, take = len(l), []
        for s, e, c in reversed(sources(l)):
            if not ENDS.fullmatch(l[e:end]):
                break
            take.insert(0, c)
            end = s
        head = l[:end].rstrip()
        if take and head.count('(') <= head.count(')'):
            head = re.sub(r'^[\s\-–·:,;※]+$', '', head)
        else:
            head, take = l, []
        if not l:
            if op and (said() or re.search('[⇒→☞]', buf[0]) or books(buf[-1])):
                close()
            if not buf:
                run += 1
            elif not src:
                buf.append('')
            continue
        if take and not head and op and books(buf[-1][-60:]):   # (it named its page: this one held what the court's words before it say)
            close()
            held = next((p for p in reversed(out) if not p['op'] and p['src'] and p['run'] == run), None)
            if held:
                held['src'] += take
                continue
        m = head and OPINION.match(head)
        if head and (src or m or (op and books(buf[-1][-60:]) and (said() or not books(head[-60:])))):
            close()
        if m:
            what = re.split(r'의견(?:에\s*(?:대한|관한)|의)\s', m[0])[-1]
            k = KIND.search(what)
            op = k[1] + '의견' if k else '' if re.search('(?:법정|다수)의견', what) else group if group and re.search(r'^\W*\d', head) else '재판관 의견'
            group = op
        elif head and not op:
            group = ''
        if head:
            buf.append(head)
        src += take
    close()
    last = None
    for i, p in enumerate(out):
        if p['src']:
            last = p
            p['src'] = p['src'][:1] if p['op'] else p['src']   # (the later ones repeat it as the court's own)
            continue
        after = next((q['src'] for q in out[i + 1:] if q['src'] and q['run'] == p['run']), [])
        before = last['src'] if last else []
        if p['op']:
            p['near'], p['src'] = True, before + after if before and (last['run'] == p['run'] or not after) else after + before
        else:
            p['src'] = after or (before if re.match('[-–]', p['text']) else [])
    return [p for p in out if p['src'] and re.sub(r'[\s\-–]', '', p['text']) and not POINTER.match(p['text'])]


# the court's own conclusion that a provision is unconstitutional: a result filed as 합헌, 기각 or 각하 alone does not say it
HELD = re.compile(r'(?:침해|위배|위반|일탈|반)(?:하|되|한|된)[^.\n]{0,24}(?:므로|여|어|로서|로써|는바),? 헌법에 (?:위반|위배)된다(?=[.\s]|$)|(?:권|자유|권리|원칙) ?(?:등)?을? ?(?:중대하게 )?침해(?:한다|하였다)(?=\.|$)|(?:권|자유|권리)를 침해(?:한다|하였다)(?=\.|$)|헌법에 합치되지 아니한다(?=[.\s]|$)')
NUMBER = re.compile(r'(\d{2,4})\s*헌\s*([가-힣])\s*(\d+)')
JOINED = re.compile(r'\s*[,·ㆍ․‧\s]\s*(?:(\d{2,4})\s*헌\s*([가-힣])\s*)?(\d+)(?![\d-])')
ARTICLE = re.compile(r'^제\s*(\d+)\s*조(?:\s*의\s*(\d+))?')


def numbers(s):   # every number a joined case is given: '2010헌바70·132, 2011헌바1(병합)' → ['2010헌바70', '2010헌바132', '2011헌바1']
    out, m = [], NUMBER.search(s or '')
    while m:
        year, kind = m[1] or year, m[2] or kind
        out.append('%s헌%s%s' % (year, kind, m[3]))
        m = JOINED.match(s, m.end())
    return out


def decided(r):   # one of the court's list of decisions → its row and its other numbers, or None
    nos = numbers(one(r['eventNo']))
    return nos and ({'no': nos[0], 'day': re.sub(r'\D', '', r['rstaDate'] or '')[:8], 'res': one(r['rstaRsta']), 'in': PRINTED.get(one(r['panreType']), ''),
                     'num': one(r['eventNum']), 'joined': len(nos) > 1 or bool(re.search(r'등|병합', r['eventNo'])), 'name': name_of(r['eventNm']),
                     'nick': [], 'area': [], 'seq': '', 'cited': 0, 'also': nos[1:]}, nos[1:]) or None


def nick_of(r, name):   # the name a leading decision goes by, when the list gives one that is not its name again
    nick, same = name_of(r['nick']), lambda a, b: re.sub(r'\W', '', a) == re.sub(r'\W', '', b)
    return '' if same(nick, name_of(r['title'])) or same(nick, name) else nick


line = lambda *c: re.sub(r'\t+$', '', '\t'.join(str(x).replace('\t', ' ') for x in c))
row = lambda d: line(d['no'], d['day'], d['res'], d['in'], d['num'], 1 if d['joined'] else '', d['cited'] or '', d['name'],
                     ' · '.join(d['nick']), ','.join(map(str, d['area'])), d['seq'], ','.join(d['also']))
cells = lambda l: (l.rstrip('\n').split('\t') + [''] * 12)[:12]


def first(dst, rows):   # (rows: cells of rows.tsv. Of one day: what strikes a law down first, a prosecutor's disposition last)
    rank = lambda c: 2 if re.search('위헌|불합치', c[2]) else 0 if re.match('(기소유예|불기소)처분', c[7]) else 1
    new = sorted(rows, key=lambda c: (c[1], rank(c), c[0]), reverse=True)[:20]
    with open(os.path.join(dst, 'first.json'), 'w', encoding='utf-8') as f:
        json.dump([[c[0], '%s. %d. %d.' % (c[1][:4], int(c[1][4:6]), int(c[1][6:])), ', '.join(c[2].split(',')), c[7], c[8], c[5]] for c in new],
                  f, ensure_ascii=False, separators=(',', ':'), indent=0)


def paras(s):   # the 항 named right after an article, before the day of its law: '제2항 [별표1] …(2012. 2. 29. 법률 …)' → 2
    return sorted(set(re.findall(r'제\s*(\d+)\s*항', re.split(r'\(\s*\d{4}\s*\.', s)[0])), key=int)


def articles(title, law):
    """the articles of `law` an entry's title names, each with its 항: '제269조(낙태) 제1항, 제270조(의사낙태) 제1항 중 …' → [('269', ['1']), ('270', ['1'])]
    (as far as another law is named: '제3조 제1항 중 형법 제342조 …')"""
    out, s = [], re.sub(r'\(\s*(?:제정\s*)?\d{4}\s*\.[^()]*\)|\[[^\]]*\]|(?:부칙|⇒).*', ' ', title)
    at = list(re.finditer(r'(\S*(?:법률|법|령|규칙|규정|조례)[^\s\w]*\s*)?제\s*(\d+)\s*조(?:\s*의\s*(\d+))?', s))
    for m, after in zip(at, at[1:] + [None]):
        its = re.sub(r'\W', '', m[1] or '')
        if its and its not in ('법', '동법') and not re.sub(r'\W', '', law).endswith(its):
            break
        out.append((m[2] + ('의' + m[3] if m[3] else ''), paras(s[m.end():after.start() if after else None])))
    return out


def filed(path, title):
    """the articles an entry of the digest is filed under, each with its 항: [('헌법', '21', ['4'])], [('형법', '269', ['1']), ('형법', '270', ['1'])]"""
    p = [x.strip() for x in path.split('>')]
    if p[0] in ('헌법편', '헌법재판소법편'):
        for i, x in enumerate(p[1:], 2):
            m = ARTICLE.match(x)
            if m:
                return [('헌법' if p[0] == '헌법편' else '헌법재판소법', m[1] + ('의' + m[2] if m[2] else ''), paras(p[i]) if i < len(p) and re.match(r'제\s*\d+\s*항', p[i]) else [])]
        return []
    if p[0] == '기타 법령편' and ARTICLE.match(title) and len(p) > 1:
        law = re.sub(r'\s*\(.*?\)\s*$', '', re.sub(r'^구\s+', '', p[-1]))
        if re.search(r'(?:법|법률|령|규칙|규정|조례|협정|조약)$', law):
            return [(re.sub(r'[ㆍᆞ]', '·', re.sub(r'\s+', '', law)), *a) for a in articles(title, law)]
    return []


def topic(path):   # from the article on (the book and the chapter say little): '제21조(언론·출판의 자유) > 【집회의 자유】'
    p = [re.sub(r'^-\s*', '', x.strip()) for x in path.replace('\xad', '').split('>')]
    k = next((i for i, x in enumerate(p) if ARTICLE.match(x)), None)
    p = p[k:] if k is not None else p[1:] if len(p) > 1 else p
    return ' > '.join(x for x in p if x and not re.fullmatch(r'<.*>|법령편|조례편', x))


def leb(ids):
    out, last = bytearray(), 0
    for i in ids:
        d = i - last
        last = i
        while True:
            b = d & 127
            d >>= 7
            out.append(b | (128 if d else 0))
            if not d:
                break
    return bytes(out)


def build(src, dst):
    full, heads, leads = load(src, 'full-'), load(src, 'dig-'), load(src, 'lead')
    if not full or not heads:
        sys.exit('no answers to index in ' + src)
    rows, by, twin = [], {}, {}
    for r in full:
        d, more = decided(r) or (None, [])
        if not d or d['no'] in by:
            continue
        by[d['no']] = d
        rows.append(d)
        for n in more:
            twin.setdefault(n, d)
    areas = []
    on = collections.defaultdict(list)
    for d in rows:
        on[d['day']].append(d)
    bare = lambda s: re.sub(r'\W|위헌(?:확인|소원|제청)$', '', s)
    for r in leads:
        nos = numbers(one(r['eventNo']))
        no, name, area = nos and nos[0], name_of(r['title']), one(r['classNm'])
        d = no and by.get(no)
        if no and not d:   # (the list files some joined cases under another of their numbers: the one of its name and day)
            same = [x for x in on[re.sub(r'\D', '', r['adjudgeDt'] or '')] if bare(x['name']) == bare(name)]
            if len(same) == 1:
                d = by[no] = same[0]
                d['no'], d['also'], d['joined'] = no, [d['no']], True
        if not d:
            continue
        d['also'] += [n for n in nos[1:] if n not in by and n not in d['also']]
        d['seq'] = d['seq'] or one(r['seq'])
        nick = nick_of(r, d['name'])
        if nick and nick not in d['nick']:
            d['nick'].append(nick)
        if area:
            if area not in areas:
                areas.append(area)
            if areas.index(area) not in d['area']:
                d['area'].append(areas.index(area))
    for d in rows:
        for n in d['also']:
            twin.setdefault(n, d)
    quoted = [passages(r['content']) for r in heads]
    page = lambda c: next((b for b in books(c['book']) if b[1]), None)

    def opened():   # which decisions the reporter opens a page with, as most sources of each say: { ('판례집16-2하', '1'): [2004헌마554] }
        printed, first = collections.defaultdict(collections.Counter), {}
        for c in (c for ps in quoted for p in ps if not p.get('near') for c in p['src']):
            d = by.get(c['no']) or twin.get(c['no'])
            if d and page(c) and c['day'] == d['day']:
                printed[page(c)][d['no']] += 1
        for b, n in printed.items():
            for no, k in n.items():
                if k > first.get(no, (0,))[0]:
                    first[no] = (k, b)
        out = collections.defaultdict(list)
        for no, (k, b) in first.items():
            if k == max(printed[b].values()):
                out[b].append(by[no])
        return out

    # A decision the digest quotes and the list lacks is most often one of the list's by a slip or by another number of a joined case (which
    # of the two is not told, so it is not found by that number): the decision of that day at the same page of the reporter, or the one in
    # the reporter that is quoted nowhere by its own number and is on the same law (or, naming no law, of the same kind). Else its number
    # and day are all that is known of it
    law_of = lambda d: re.sub(r'\W|^구\s', '', (re.match(r'.+?(?:법률|법|령|규칙|규정|조례)(?=\s|$)', d['name']) or [''])[0])
    on_law, own = collections.defaultdict(str), set()
    for r, ps in zip(heads, quoted):
        for c in (c for p in ps for c in p['src']):
            d = by.get(c['no']) or twin.get(c['no'])
            if d and d['day'] == c['day']:
                own.add(d['no'])
            if not d:
                on_law[c['no'], c['day']] += re.sub(r'\W', '', plain(r['cntntpth']) + one(r['title']))
    at_page = opened()
    known = {k for d in rows for m in [NUMBER.match(d['no'])] for k in ((d['day'], m[1], m[3]), (d['day'], m[2], m[3]))}
    for c in (c for ps in quoted for p in ps for c in p['src']):
        m = c['day'] and re.fullmatch(r'((?:19|20)?\d{2})헌([가-힣])(\d{1,4})', c['no'])
        if m and c['no'] not in by and c['no'] not in twin and not known & {(c['day'], m[1], m[3]), (c['day'], m[2], m[3])}:
            left = [d for d in on[c['day']] if d['in'] == '1' and d['no'] not in own]
            same = [d for d in at_page.get(page(c), []) if d['day'] == c['day']] or [d for d in left if law_of(d) and law_of(d) in on_law[c['no'], c['day']]] \
                or [d for d in left if c['joined'] and not law_of(d) and NUMBER.match(d['no'])[2] == m[2]]
            if len(same) == 1:
                twin[c['no']] = same[0]
                continue
            by[c['no']] = d = {'no': c['no'], 'day': c['day'], 'res': '', 'in': '1' if '판례집' in c['book'] else '', 'num': '', 'joined': c['joined'], 'name': '',
                               'nick': [], 'area': [], 'seq': '', 'cited': 0, 'also': []}
            rows.append(d)
    rows.sort(key=lambda d: (d['day'], [int(x) if x.isdigit() else x for x in re.split(r'(\D+)', d['no'])]), reverse=True)
    for i, d in enumerate(rows):
        d['id'] = i
    # A source the list of decisions does not have as written, or whose page in the reporter is another decision's, is a slip in its
    # number (99헌가71 for 99헌바71), its day or its page. The decision it means is the one that most of what is said fits: the number,
    # the day, the page, the law the entry is on (this weighing two) — two of them at the least, and no other as well; else it is left out
    slip, at_page = collections.defaultdict(list), opened()
    for d in rows:
        m = NUMBER.match(d['no'])
        slip[(d['day'], m[1], m[3])].append(d)
        slip[(d['day'], m[2], m[3])].append(d)

    def decision(c, about):
        d, on = by.get(c['no']) or twin.get(c['no']), at_page.get(page(c), [])
        if d and c['day'] in ('', d['day']) and on in ([], [d]):
            return d
        m, fits = NUMBER.match(c['no']), collections.Counter()
        for x in {x['id']: x for x in [d or None, *on, *(slip.get((c['day'], m[1], m[3])) or slip.get((c['day'], m[2], m[3])) or [])] if x}.values():
            fits[x['id']] = (x is d) + (c['day'] == x['day']) + (x in on) + (NUMBER.match(x['no'])[3] == m[3] and x is not d) * 0.9 + 2 * bool(law_of(x) and law_of(x) in about)
        best = fits.most_common(2)
        return rows[best[0][0]] if best and best[0][1] >= 1.9 and (len(best) < 2 or best[0][1] > best[1][1]) else None

    def whose(p, near):
        """the decision an opinion is of, among those named beside it (near, nearest first): the one its own page is of; with no page, the only one"""
        said, beside = books(p['text']), {x['id'] for x, _ in near}
        its = [x['id'] for b in said for x in at_page.get(b, [])]
        its = [i for i in its if i in beside][:1] or its[-1:] or [x['id'] for x, c in near if {b[0] for b in said} & {b[0] for b in books(c['book'])}] if said else beside
        return rows[min(its)] if len(set(its)) == 1 else None

    holds, seen, stat, arts = [], {}, collections.Counter(), collections.defaultdict(list)
    for r, ps in zip(heads, quoted):
        path, title = plain(r['cntntpth']).replace('\n', ' '), one(r['title'])
        stat['entries'] += 1
        at = filed(path, title)
        for p in ps:
            op = p['op'] or (re.search(r'(?:본|재판관의) (\S*의견)(?:\(재판관[^)]*\))?$', title) or ['', ''])[1]   # ('… 위배된다고 본 보충의견')
            op = '재판관 의견' if op == '의견' else op
            about = re.sub(r'\W', '', path + title + p['text'])
            ds, src_ = [], []
            named = [(decision(c, about), c) for c in p['src']]
            if p.get('near'):
                d = whose(p, [(d, c) for d, c in named if d])
                named = [next(((x, c) for x, c in named if x is d), (d, {'joined': d['joined'], 'book': ''}))] if d else []
                stat['opinions of no known decision'] += not d
            for d, c in named:
                if not d:
                    stat['sources not known'] += 1
                elif d['id'] not in ds:
                    ds.append(d['id'])
                    src_.append([d['no'], d['day'], 1 if c['joined'] or d['joined'] else 0, c['book']])
            if not ds:
                stat['passages of no known decision'] += 1
                continue
            key = (title, p['text'])
            if key in seen:   # (filed twice: kept once, under both articles)
                h = seen[key]
                stat['twice'] += 1
            else:
                h = seen[key] = len(holds)
                if not op and HELD.search(p['text']) and not re.search('위헌|불합치|인용|한정', rows[ds[0]]['res']):
                    stat['results left blank'] += bool(rows[ds[0]]['res'])
                    rows[ds[0]]['res'] = ''
                holds.append({'ds': ds, 'op': op, 'title': title, 'topic': topic(path), 'text': p['text'], 'src': src_})
                for i in ds:
                    rows[i]['cited'] += 1
            for k in ['|'.join(k) for a in at for k in [a[:2], *((*a[:2], n) for n in a[2])]]:
                if h not in arts[k]:
                    arts[k].append(h)
    os.makedirs(dst, exist_ok=True)
    for sub in ('p', 't'):
        os.makedirs(os.path.join(dst, sub), exist_ok=True)

    def put(name, data):
        with open(os.path.join(dst, name), 'wb') as f:
            f.write(data if isinstance(data, bytes) else data.encode())
        digest.update(data if isinstance(data, bytes) else data.encode())

    digest = hashlib.sha256()
    put('rows.tsv', '\n'.join(map(row, rows)))
    put('holds.tsv', '\n'.join(line(','.join(map(b36, h['ds'])), h['op']) for h in holds))
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    for b in range(0, len(holds), BLOCK):
        put('t/%d.json' % (b // BLOCK), dump([[h['title'], h['topic'], h['text'], h['src']] for h in holds[b:b + BLOCK]]))
    put('a.json', dump({k: arts[k] for k in sorted(arts)}))
    at = collections.defaultdict(lambda: ([], [], []))
    for d in rows:
        for p in pieces(d['name'] + ' ' + ' '.join(d['nick'])):
            at[p][0].append(d['id'])
    for i, h in enumerate(holds):
        # (its topic without the headings of the articles: '탄핵의 결정, 정당해산의 결정' of 제113조 is not what each passage under it says)
        head = pieces(h['title'] + ' ' + ' '.join(re.findall(r'【[^】]*】|\[[^\]]*\]', h['topic'])))
        for p in head:
            at[p][1].append(i)
        for p in pieces(h['text']) - head:
            at[p][2].append(i)
    shards = collections.defaultdict(list)
    for p in at:
        shards[hash_of(p, SHARDS)].append(p)
    for k in range(SHARDS):
        ps, heads_, lists = sorted(shards.get(k, [])), bytearray(), bytearray()
        for p in ps:
            heads_ += struct.pack('<HH', ord(p[0]), ord(p[1]))
            for ids in at[p]:
                x = leb(ids)
                heads_ += struct.pack('<II', len(x), len(ids))
                lists += x
        put('p/%d.bin' % k, struct.pack('<H', len(ps)) + bytes(heads_) + bytes(lists))
    for sub, n in (('t', (len(holds) + BLOCK - 1) // BLOCK), ('p', SHARDS)):   # (parts of a longer index before this one)
        for f in os.listdir(os.path.join(dst, sub)):
            if int(f.split('.')[0]) >= n:
                os.remove(os.path.join(dst, sub, f))
    first(dst, [cells(row(d)) for d in rows])
    upto = max(d['day'] for d in rows)
    put('v.json', dump({'v': '%s.%s' % (upto, digest.hexdigest()[:8]), 'fmt': FMT, 'n': len(rows), 'holds': len(holds), 'shards': SHARDS, 'block': BLOCK,
                        'upto': upto, 'built': datetime.date.today().isoformat(), 'areas': areas, 'src': '헌법재판소 판례정보 (공공누리 제1유형)'}))
    print(len(rows), 'decisions,', sum(1 for d in rows if d['seq']), 'leading,', len(holds), 'passages of', sum(1 for d in rows if d['cited']), 'decisions,',
          len(arts), 'articles;', dict(stat))


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2])
