"""What later judgments say of an earlier one, beside the index of the judgments (prec_search.py), for the judgment's own sheet:

  shelf/precq/changed.json   { "2004도2965": [["2016도10912", "20181101", "변경", 1]], … }: the 대법원 judgments whose view a later
                             전원합의체 says it changes (변경) or gives up (폐기); 1: only so far as it conflicts with the later
                             one ('배치되는 범위 내에서'); newest first
  shelf/precq/l/<k>.json     by hash (precq.js) of "대법원|2007도3061": { by, up, rep }, what there is none of left out
                               by    the judgments that cite it, "number|yyyymmdd|court|1 for 전원합의체", newest first (대법원 and
                                     what is empty at the end left out)
                               up    [number, yyyymmdd, outcome]: the 대법원 judgments whose 【원심판결】 it is, and their 주문
                               day   for one the mirror has not: the day those that cite it name it with
                               first and the number it is joined to there, of a judgment the mirror has
                               rep   its page in the reporter as those that cite it write it ('공2018상, 1009'); 0: they disagree,
                                     or it cannot be; [page, who]: only one says so (one in fifty is a slip), not to be shown

Nothing is inferred. A judgment is known by its number and its day together, so a citation with a slip in either is of none. It
is changed only where the 전원합의체's own opinion says so ('… 판결 등은 이 판결의 견해에 배치되는 범위 내에서 이를 모두 변경하기로
한다') and names it there, in its headnote ('본판결로 … 폐기') or, marked '(변경)' or '(폐기)', in its 참조판례; a dissent that would change
it does not. (Here alone a day one slip off is read past: Known.meant.) It is cited where a later
judgment's 참조판례 or 이유 names it, the case's own history (환송, 확정, 재심대상 …) apart.

  python3 prec_later.py <precedent-kr clone> <shelf/precq> [list of files]
The clone is read by git, no checkout needed. With a list (the night's: prec_late.py --new) what those files say is added to
what is there, and added again it is the same; without one all is made anew (once a month, with the index).
"""
import collections, json, os, re, subprocess, sys, threading
import prec_search as ps

SHARDS = 512
NAMED = re.compile(r'(?<!\d)((?:19|20|42)?\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?:선고한?|고지|자|판결)?\s*,?\s*(?:\(([가-힣]+)\)\s*)?(\d{2,4}\s*[가-힣]{1,4}\s*\d+)(?!\d)')
COURT = re.compile(r'(대법원|당원|본원|[가-힣]{2,8}(?:법원|고법|지법|행법|가법)(?:\s*[가-힣]{2,4}지원|\s*\([가-힣]{2}\))?)\s*$')
ALONG = re.compile(r'(?:\s*\([가-힣]+\))?(?:\s*,\s*(?:\d{2,4}\s*[가-힣]{1,4}\s*)?\d{1,7}(?:\s*\([가-힣]+\))?)+(?=\s*(?:전원\s*합의체\s*)?(?:판결|결정))')   # ('… 선고 93므1, 18 판결': the numbers joined to the first)
OWN_CASE = re.compile(r'환송|파기|확정|상고\s*기각|심리불속행|재심대상|이송')
OWN_BEFORE = re.compile(r'(?:환송|재심대상|확정)\s*판결[^.]{0,12}$')   # ('당원의 환송판결(당원 1986.4.8. 선고 82누242 판결)')
WHY = re.compile(r'[【\[]\s*(?:범죄\s*사실|이\s*유)')
SEEN = re.compile(r'[^)]{0,240}?참[조고]')
CHANGES = re.compile(r'(변경|폐기|견해는\s*이를\s*파기)\s*(?:하기로|키로|한다|하는\s*(?:바|것)|함이\s*(?:상당|타당)|되어야\s*한다|되어야\s*할\s*것|된\s*것으로\s*보아야|하고\s*,?\s*원심)'
                     r'|판시는\s*더\s*이상\s*유지될\s*수\s*없다')
HEADNOTE = re.compile(r'본\s*(?:판결|결정)로([^\[\]]{0,300}?)(변경|폐기)')   # ('[전원합의체판결 : 본판결로 75.03.10. 74마487 판결 폐기]')
APART = re.compile(r'(?:반대|별개|보충|소수)\s*의견(?:이\s*있는\s*(?:것\s*)?외에는|을\s*제외한|은\s*다음과\s*같다|의\s*요지)'
                   r'|^\s*(?:\d+\s*\.\s*)?대\s*법(?:관|원장|원판사)\s+[가-힣]{2,3}\b'
                   r'|^[^\n]{0,90}대법(?:관|원장|원판사)[^\n]{0,90}(?:반대|별개|보충|소수)\s*의견[^\n]{0,20}$', re.M)
SENTENCE = re.compile(r'(?:[다음임함라]|[다음임함라]?\s*\))\s*\.(?!\s*\d)|\n(?=\s*(?:\(?\d{1,2}\s*[.)]\s*[가-힣(“"]|[가-하]\s*[.)]\s|[①-⑳【<]))|$')   # (the mirror breaks lines inside a citation)
CONTRARY = re.compile(r'(?:이와|이에|위와|와|과|에|는|이를|견해를|반대로)\s*(?:는\s*)?(?:달리|다른|다르|저촉|배치|상반|어긋|반대|상치|견해를\s*달리)')
PART = re.compile(r'범위|한도|부분(?:은|을|도|에\s*한(?:하여|해))?[\s,]*(?:이를|모두|각)?\s*$')
REPORTS = re.compile(r'\s*(?:전원합의체\s*)?(?:판결|결정)?\s*\(([^()]*(?:\([^()]*\)[^()]*)*)\)')
PAGE = re.compile(r'공\s*((?:19|20)\d{2}\s*[상하]?|\d{3})\s*,\s*(\d+)')
KINDS = '선 특허 민신 행재 민재심 민특항 재므 재스 준재다 고군형항 보군형공 카구'.split()   # the kinds of case it cites and has no judgment of


def texts(repo, listing=None):
    """(path, text) of the clone's judgments, or of those listed"""
    git = ['git', '-C', repo, '-c', 'core.quotePath=false']
    lines = subprocess.run(git + ['ls-tree', '-r', 'HEAD'], capture_output=True, text=True, check=True).stdout.splitlines()
    wanted = set(open(listing, encoding='utf-8').read().split('\n')) if listing else None
    files = [(path, about.split()[2]) for about, path in (line.split('\t') for line in lines)
             if path.endswith('.md') and path.count('/') == 2 and (wanted is None or path in wanted)]
    files.sort(key=lambda f: not ps.file_day(f[0].rsplit('/', 1)[1]))   # (as prec_search.py reads them)
    job = subprocess.Popen(git + ['cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)

    def ask():
        for _, blob in files:
            job.stdin.write((blob + '\n').encode())
        job.stdin.close()
    threading.Thread(target=ask, daemon=True).start()
    for path, _ in files:
        size = int(job.stdout.readline().split()[-1])
        text = job.stdout.read(size).decode('utf-8')
        job.stdout.read(1)
        yield path, text


def tight(s):
    return re.sub(r'\s+', '', s or '')


def named(text):
    """the judgments a text names: (number, yyyymmdd, court or '', the match)"""
    for m in NAMED.finditer(text or ''):
        y = int(m.group(1))
        c = COURT.search(text[max(0, m.start() - 24):m.start()])
        court = '대법원' if c and c.group(1) in ('당원', '본원') else ps.court_name(c.group(1)) if c else ''
        bench = ps.court_name(court + (m.group(4) or ''))   # ('광주고등법원 … 선고 (전주)2009나1')
        yield (tight(m.group(5)), '%04d%02d%02d' % (y - 2333 if y >= 4200 else y + 1900 if y < 100 else y, int(m.group(2)), int(m.group(3))),
               bench if ps.BENCH.search(bench) else court, m)


class Known:
    """the judgments of the mirror by number: each as (court, number, day)"""
    def __init__(self):
        self.by, self.courts, self.kinds = collections.defaultdict(set), set(), set(KINDS)

    def add(self, court, no, day, written=''):
        self.courts.add(court)
        for one in {no, *ps.numbers(written)}:   # ('2006다1, 9': known by either)
            self.by[one].add((court, no, day))
            self.kinds.add(re.sub(r'\d', '', one))

    def find(self, no, day, court):
        fit = lambda x: (x[2] == day, x[0] == court, x[1] == no)
        same = sorted((x for x in self.by.get(no, ()) if (x[2] == day or not x[2]) and (x[0].startswith(court) or court.startswith(x[0]))), key=fit)
        return same[-1] if same and (len(same) == 1 or fit(same[-2]) < fit(same[-1])) else None

    def lacks(self, no, court):
        """a court's judgment the mirror has not (of a kind of case there is: the 55시간10 and 21억6 after a day are amounts)"""
        m = ps.NO.fullmatch(no)
        return m and m.group(2) in self.kinds and court in self.courts and not any(x[0].startswith(court) or court.startswith(x[0]) for x in self.by.get(no, ()))

    def meant(self, no, day, court):
        """the 대법원 judgment of that number when the day it is named with is one slip off its own (1964. 11. 20. for 1964. 11. 24.;
        two parts off, 90모50, it was another decision), and no judgment of the day named has a number one slip off (69도699 for 69도669)"""
        same = [x for x in self.by.get(no, ()) if x[0] == '대법원']
        parts = lambda d: (d[:4], d[4:6], d[6:])
        near = lambda a: len(a) == len(no) and (sum(p != q for p, q in zip(a, no)) == 1 or sorted(a) == sorted(no))
        if court == '대법원' and len(same) == 1 and sum(p == q for p, q in zip(parts(same[0][2]), parts(day))) == 2 \
                and not any(x[2] == day and x[0] == '대법원' for n, xs in self.by.items() if near(n) for x in xs):
            return same[0]


def indexed(dst):
    """the judgments the index holds: (court, number, day, the number as written)"""
    courts = json.load(open(os.path.join(dst, 'v.json'), encoding='utf-8'))['courts']
    for b in range(len(os.listdir(os.path.join(dst, 'm')))):
        for line in open(os.path.join(dst, 'm', '%d.tsv' % b), encoding='utf-8'):
            no, court, day, _, _, written = (line.rstrip('\n').split('\t') + [''])[:6]
            yield courts[int(court)], no, day, written


def opinion(reason):
    """the court's own opinion: what stands before the first one apart from it"""
    m = APART.search(reason)
    return reason[:m.start()] if m else reason


def changed(refs, points, reason, enbanc):
    """the judgments a 대법원 judgment says it changes: [(number, day, court, 변경 or 폐기, partly)]; its opinion's own word before a mark's"""
    out, parts, verbs = {}, [], set()
    start = 0
    text = opinion(reason) if enbanc is not False and CHANGES.search(reason) else ''
    while start < len(text):
        end = max(SENTENCE.search(text, start).end(), start + 1)
        s, start = text[start:end], end
        verb = list(CHANGES.finditer(s))
        if not verb:
            continue
        said = s[:verb[-1].start()]
        if not re.search(r'판결|판례|견해|결정|의견', said):
            continue
        turn = CONTRARY.search(said)
        names = list(named(said))
        after = [x for x in names if turn and x[3].start() > turn.start()]
        partly = bool(PART.search(said[-40:]) or re.search(r'등에서\s*판시한\s*의견\s*중', said))   # ('이 판결의 견해에 배치되는 범위 내에서 이를 모두 변경 …', '이 판시 부분은 폐기 …')
        parts.append(partly)
        word = '폐기' if (verb[-1].group(1) or '').endswith('기') else '변경'
        verbs.add(word)
        for no, day, court, m in after or names:
            # (one it follows, not changes: '… 판결 참조). 이와 다른 … 판결은 변경하기로 한다')
            tail = said[m.end():]
            if re.match(r'[^()]*참[조고]\s*\)(?!\s*,?\s*(?:이러한|이를|이와\s*같은|는|은|등))', tail) or re.search(r'선례가\s*될\s*수\s*없고', tail):
                continue
            out[(no, day, court)] = (word, partly)
    for m in HEADNOTE.finditer(points) if enbanc is not False else ():
        for no, day, court, _ in named(m.group(1)):
            if not any((no, day, c) in out for c in ('', '대법원')):
                out[(no, day, '대법원')] = (m.group(2), False)
    if parts:   # (a mark alone may tell only what the dissent would change: 2018다296229)
        for no, day, court, m in named(refs):
            mark = re.match(r'(?:\s*,\s*[\d가-힣]+(?=\s*(?:,|판결|결정)))*\s*(?:전원합의체\s*)?(?:판결|결정)?\s*(?:\([^()]*(?:\([^()]*\)[^()]*)*?[,)]\s*)?'
                            r'[\[(]?\s*(?::\s*)?(?:본\s*(?:판결|결정)(?:로|으로|에\s*의하여)\s*)?(일부\s*)?(?:판례\s*)?(변경|폐기)', refs[m.end():])
            if mark:
                have = out.get((no, day, court)) or out.get((no, day, '대법원')) or out.get((no, day, ''))
                for c in ('', '대법원'):
                    out.pop((no, day, c), None)
                out[(no, day, '대법원')] = have or ([*verbs][0] if len(verbs) == 1 else mark.group(2), bool(mark.group(1)) or all(parts))
    return [(no, day, court or '대법원', *what) for (no, day, court), what in out.items()]


def cited(refs, reason):
    """the judgments a judgment cites, each with the numbers joined to it there: those its 참조판례 lists and those its 이유
    names, its own case's history apart"""
    def along(s, m):
        more = ALONG.match(s, m.end())
        return ps.numbers(m.group(5) + more.group())[1:] if more else []
    of = ''   # (one without its court is of the court named before it)
    for no, day, court, m in named(refs):
        of = court or of
        yield no, day, court, of, along(refs, m)
    why = WHY.search(reason)
    text = reason[why.end():] if why else ''
    for no, day, court, m in named(text):
        tail = text[m.end():m.end() + 260]
        if SEEN.match(tail):
            yield no, day, court, court, along(text, m)
        elif court in ('', '대법원') and not OWN_CASE.search(tail[:60]) and not OWN_BEFORE.search(text[max(0, m.start() - 24):m.start()]):
            yield no, day, '대법원', '대법원', along(text, m)   # (named without 참조, a lower court's is mostly this case's own)


def page(refs, m):
    """the reporter's page written after a judgment in 참조판례 ('공1996상, 572'), or ''"""
    note = REPORTS.match(refs, m.end())
    p = note and PAGE.search(note.group(1))
    return '공%s, %s' % (tight(p.group(1)), p.group(2)) if p else ''


def agreed(told, old=None):
    """the page those who write it (page, who) and what was known before agree on, as rep above"""
    told = told | ({tuple(old)} if isinstance(old, list) else set())
    pages = {at for at, _ in told} | ({old} if isinstance(old, str) else set())
    at = pages.pop() if len(pages) == 1 and old != 0 else ''
    return (at if isinstance(old, str) or len(told) > 1 else list(*told)) if at else 0


def outcome(reason):
    """what a 대법원 judgment's 주문 made of the judgment below, '' when it is not one of these"""
    m = re.search(r'[【\[]\s*주\s*문\s*[】\]]([\s\S]*?)(?:[【\[]\s*이\s*유|\Z)', reason)
    s = tight(m.group(1)) if m else ''
    dropped = re.findall(r'(재항고|상고)(?:들)?(?:[를을]|중[^.]{0,80}?부분을|[와과][^.]{0,40}?[를을])(?:모두|각|각각)*(기각|각하)', s)
    if '파기' in s:
        how = '파기' + (re.findall(r'(환송|이송)(?:한다|하고|하며|하기로)', s) or [''])[0]
        what = [x.split('다.')[-1] for x in s.split('파기')[:-1]]   # (not a later sentence's: '원심판결의 당사자 표시를 … 경정한다')
        return ('일부 ' if dropped or any(re.search(r'원심?(?:판결|결정)(?:의|중)|부분을?(?:모두|각)*$', x) for x in what) else '') + how
    ways = {how for _, how in dropped}
    return dropped[0][0] + ('기각(일부 각하)' if len(ways) > 1 else ways.pop()) if dropped else ''


def below(reason):
    """the judgments its 【원심판결】 names"""
    m = re.search(r'[【\[]\s*원\s*심\s*판\s*결\s*[】\]]([\s\S]*?)(?=[【\[]|\Z)', reason[:6000])
    return [x[:3] for x in named(m.group(1)[:600])] if m else []


def shard(key):
    return ps.hash_of(key, SHARDS)


def dump(path, data):
    with open(path, 'w', encoding='utf-8') as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)


def main(repo, dst, listing=None):
    known, docs = Known(), []
    if listing:
        for line in indexed(dst):
            known.add(*line)
    seen = ps.Seen()
    for path, text in texts(repo, listing):
        stem = path.rsplit('/', 1)[1][:-3]
        key = ps.key_of(stem)
        if not key or seen.has(key, ps.file_day(stem)):
            continue
        seen.add(key, ps.file_day(stem))
        head, secs = ps.parse(text)
        day = ps.day_of(stem, secs.get('판례내용', ''))
        court, no = key
        known.add(court, no, ps.file_day(stem), head.get('사건번호', ''))
        refs, reason = secs.get('참조판례', ''), ps.SPLIT.split(secs.get('판례내용', ''))[0]
        top = court == '대법원'
        points = secs.get('판시사항', '') + '\n' + secs.get('판결요지', '')
        eb = ps.enbanc(reason, points, int(day[:4]) if day else ps.year_of(no)) if top else False
        docs.append((court, no, day, eb, list(cited(refs, reason)), [(x[:3], page(refs, x[3])) for x in named(refs)],
                     changed(refs, points, reason, eb) if top else [], below(reason) if top else [], outcome(reason) if top else ''))
    if not listing and len(docs) < 1000:
        sys.exit('too few judgments read: %d' % len(docs))
    lacked, first = collections.defaultdict(lambda: collections.defaultdict(set)), {}   # (court, number) → the day it is named with → who; → the judgment it is joined to
    was = lambda f: json.load(open(os.path.join(dst, f), encoding='utf-8')) if listing and os.path.exists(os.path.join(dst, f)) else {}
    new, turned, order = collections.defaultdict(dict), was('changed.json'), lambda x: ((x + '|').split('|')[1] or str(ps.year_of(x)), x)
    entry = lambda x: new['|'.join(x[:2])]
    for court, no, day, eb, cites, pages, changes, under, end in docs:
        me = '|'.join((no, day, '' if court == '대법원' else court, '1' if eb else '')).rstrip('|')
        for *c, of, along in cites:
            for one in (c[0], *along):
                if known.lacks(one, of):
                    lacked[of, one][c[1]].add(me)
                    if one != c[0] and known.find(*c):
                        first[of, one] = known.find(*c)[1]
        for x in {known.find(*c[:3]) for c in cites}:
            if x and x[:2] != (court, no) and (not x[2] or not day or x[2] <= day):
                entry(x).setdefault('by', set()).add(me)
        for c, at in pages:
            x = at and known.find(*c)
            if x:   # (a volume holds nothing from its own last month on: '공1999상, 2060' is not of 1999. 9. 7.)
                entry(x).setdefault('rep', set()).add((at if x[2][:6] < at[1:5] + ('06' if at[5] == '상' else '12') else '', me))
        for c in changes:
            x = known.find(*c[:3]) or known.meant(*c[:3])
            if x and x[0] == '대법원' and x[1] != no and x[2] < day:
                rows = [r for r in turned.get(x[1], []) if r[0] != no] + [[no, day, c[3], *([1] if c[4] else [])]]
                turned[x[1]] = sorted(rows, key=lambda r: r[1], reverse=True)
        for c in under:
            x = known.find(*c)
            if x and x[0] != '대법원':
                entry(x).setdefault('up', set()).add((no, day, end))
    for x, days in lacked.items():   # (known by the day most name it with)
        day = max(sorted(days), key=lambda d: len(days[d]))
        entry(x).update(by=days[day], day=day, **({'first': first[x]} if x in first else {}))
    os.makedirs(os.path.join(dst, 'l'), exist_ok=True)
    parts = collections.defaultdict(dict)
    for key, e in new.items():
        parts[shard(key)][key] = e
    for k in parts if listing else range(SHARDS):
        data = was('l/%d.json' % k)
        for key, e in parts[k].items():
            old = data.get(key, {})
            if 'day' in e and old.get('day', e['day']) != e['day']:
                continue
            told = {k: e.get(k) or old[k] for k in ('day', 'first') if k in e or k in old}
            by, up = e.get('by', set()) | set(old.get('by', [])), e.get('up', set()) | {tuple(u) for u in old.get('up', [])}
            rep = {'rep': agreed(e['rep'], old.get('rep'))} if 'rep' in e else {k: old[k] for k in old if k == 'rep'}
            data[key] = {**({'by': sorted(by, key=order, reverse=True)} if by else {}), **({'up': sorted(up, key=lambda u: (u[1], u[0]))} if up else {}),
                         **rep, **told}
        dump(os.path.join(dst, 'l', '%d.json' % k), data)
    dump(os.path.join(dst, 'changed.json'), turned)
    print(len(docs), 'judgments read;', len(turned), 'changed or given up;', len(new), 'cited, appealed or paged')


if __name__ == '__main__':
    main(*sys.argv[1:4])
