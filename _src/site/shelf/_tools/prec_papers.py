"""What the law papers tell of the judgments: what each is called, and how much it weighs. Two small files beside the index of the
judgments (prec_search.py), made again every night after the papers' own (kci_index.py) from the titles that name a judgment:

  shelf/precq/called.json   { base, rows: [[which, titles], …] }: one is found by the words it is known by too, '부부강간' for
                            2012도14788, whose own text has 강간죄의 객체
                              which   a judgment's line in precq/, or a decision's number in hjq/
                              titles  'a|b|…', each in Hangul, its words alone, parted where what it is cited by stood ('… 사정 [number] 판결' is no 사정판결)
  shelf/precq/weight.json   { base, w }: a letter for each judgment, in the index's order, its code less 32 the weight in tenths:
                              1, twice for 대법원, 1.4 times for 전원합의체, half for one a later judgment gave up or changed whole
                              (changed.json), times 1 + log10(1 + the judgments that cite it + PAPER for each paper on it)

base is the v of the index whose lines these are. A title alone counts: an abstract names whatever it leans on. The courts below
number their cases alike, so one of theirs is taken only where the title names its court, or its day.

  python3 prec_papers.py <shelf>
"""
import collections, json, math, re, sys, unicodedata
from pathlib import Path
import kci_words, prec_search as ps

PAPER = 4
COURT = re.compile(r'[가-힣]+(?:고등|지방|행정|가정|회생) ?법원(?: ?[가-힣]+지원)?|[가-힣]+(?:지법|고법|행법|가법)|특허법원')
DAY = re.compile(r'(?<!\d)((?:19|20)\d{2}) ?[.\-년,] ?(\d{1,2}) ?[.\-월,] ?(\d{1,2})(?!\d) ?[.일]?')
NO = re.compile(r'(?<!\d)((?:19|20)?\d{2}) ?(헌 ?[가-힣]|[가-힣](?: ?[가-힣]){0,2}) ?(\d{1,7})(?!\d)')
# what a title cites a judgment by, all but '판결' and '결정': '전원합의체' would make each of them one on a 합의, '대법원' on a 법원
CITED = re.compile(rf'{DAY.pattern}(?: ?(?:선고|자|고지)(?![가-힣]))?|{NO.pattern}|{COURT.pattern}|(?<![가-힣])(?:대법원|헌법재판소(?!법)|헌재|대판)|전원 ?합의체|병합')
BEFORE = 60   # (a court and a day stand this near before the number)


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def rows_of(folder, meta, n):
    """the lines of an index's m/, each its columns"""
    return [line.split('\t') for k in range(-(-meta[n] // meta['block'])) for line in (folder / f'm/{k}.tsv').read_text(encoding='utf-8').split('\n')[:-1]]


def titles(kciq):
    """of the papers that stand (order.bin: runs of rows, varints first and how many)"""
    ends, n, shift = [], 0, 0
    for b in (kciq / 'order.bin').read_bytes():
        n |= (b & 127) << shift
        shift += 7
        if not b & 128:
            ends.append(n)
            n = shift = 0
    rows = rows_of(kciq, read(kciq / 'index.json'), 'slots')
    for first, many in zip(ends[::2], ends[1::2]):
        for row in rows[first:first + many]:
            yield re.sub(r'\s+', ' ', kci_words.hangulize(unicodedata.normalize('NFKC', row[12])))


def called(rows, courts, hjq, papers):
    """which → the titles of the papers on it, and how many have each"""
    at, by = collections.defaultdict(set), collections.defaultdict(collections.Counter)
    for i, (no, court, day, _, _, written, *_) in enumerate(rows):
        for n in {*ps.numbers(no), *ps.numbers(written)}:
            at[n].add((i, courts[int(court)], day))
    decided = [line.split('\t') for line in (hjq / 'rows.tsv').read_text(encoding='utf-8').split('\n')]
    own = {**{n: r[0] for r in decided for n in ''.join(r[11:12]).split(',')}, **{r[0]: r[0] for r in decided}}   # (of joined numbers the first)
    for title in papers:
        said, on = '|'.join(filter(None, (ps.LETTERS.sub(' ', x).strip().lower() for x in CITED.sub('|', title).split('|')))), set()
        for m in NO.finditer(title):
            no, before = ps.plain(m[1], m[2].replace(' ', ''), m[3]), title[max(0, m.start() - BEFORE):m.start()]
            where, when = {ps.court_name(c) for c in COURT.findall(before)}, {f'{y}{int(mm):02}{int(dd):02}' for y, mm, dd in DAY.findall(before)}
            on.update([own[no]] if no in own else [i for i, court, day in at.get(no, ()) if court == '대법원' or court in where or day in when])
        for which in on:
            by[which][said] += 1
    return by


def weight(row, courts, changed, papers):
    no, court, _, _, _, _, enbanc, cited = row
    top = courts[int(court)] == '대법원'
    gone = top and any(not any(how[3:]) for how in changed.get(ps.numbers(no)[0], ()))
    return (2 if top else 1) * (1.4 if enbanc == '1' else 1) * (0.5 if gone else 1) * (1 + math.log10(1 + int(cited or 0) + PAPER * papers))


def main(shelf):
    precq = shelf / 'precq'
    meta = read(precq / 'v.json')
    rows = [(row + [''] * 3)[:8] for row in rows_of(precq, meta, 'n')]
    if len(rows) != meta['n']:
        sys.exit(f"the index is not whole: {len(rows)} of {meta['n']}")
    by, changed = called(rows, meta['courts'], shelf / 'hjq', titles(shelf / 'kciq')), read(precq / 'changed.json')
    dump = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    names = [dump([which, '|'.join(by[which])]) for which in sorted(by, key=lambda k: (isinstance(k, str), k))]
    w = ''.join(chr(32 + round(10 * weight(row, meta['courts'], changed, sum(by[i].values()) if i in by else 0))) for i, row in enumerate(rows))
    (precq / 'called.json').write_text(f'{{"base":{dump(meta["v"])},"rows":[\n' + ',\n'.join(names) + '\n]}\n', encoding='utf-8')
    (precq / 'weight.json').write_text(dump({'base': meta['v'], 'w': w}) + '\n', encoding='utf-8')
    print(len(by), 'judgments and decisions named by the papers')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
