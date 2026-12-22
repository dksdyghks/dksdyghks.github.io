"""Law papers from 공공데이터포털's yearly list of every KCI paper (한국연구재단_KCI논문정보, dataset 15083283: one file a
year, the papers of the year before, as CSV or through its API): shelf/kci/bulk/<year>.json, so that 논문 찾기 finds the
law papers of those years before the OAI gathering (kci_oai.py, newest changes first) reaches them.

The list has no KCI article number, no month and no abstract, so these papers are kept apart from shelf/kci/law/ (whose
every paper has its ART number) and only added to the word index (kci_index.py), and only where the OAI gathering has not
already brought the same paper (the same title in the same year). Its keywords stand in for the abstract.

  shelf/kci/bulk/<year>.json   [{ t, a: [authors], j, p, sn, y, v, i, fp, lp, kw }], by journal, volume, issue, page
  shelf/kci/bulk/index.json    { years: { "<year>": count }, files: { "<year>": "<the list's 데이터기준일>" } }

A paper is taken as law by KCI's subject (…> 법학 …, 과학기술과법), by the journal (선거연구, 입법과정책, 의정연구,
의정논총, as kci_oai.py), or because the OAI gathering already holds law papers of that journal.

  python3 kci_bulk.py <file.csv | pages.json> <shelf/kci>
"""
import csv, json, os, re, sys

ALSO = {'선거연구', '입법과정책', '의정연구', '의정논총', '스포츠엔터테인먼트와법'}   # (as kci_oai.py)
COLS = ('논문명(국문)', '논문명(영어)', '저자', '공동저자', '학술지명(국문)', '발행기관명(국문)', '발행년', '권', '호',
        '시작페이지', '끝페이지', '키워드(국문)', '주제분야', '국제표준연속간행물', '데이터기준일')


def clean(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip()


def norm(s):
    return re.sub(r'[^0-9a-z가-힣]', '', str(s or '').lower())


def number(s):
    s = clean(s)
    return s if re.fullmatch(r'[1-9]\d{0,5}', s) else ''


def law_journals(kci):
    """(journal, publisher) of the law papers already gathered from OAI"""
    out, law = set(), os.path.join(kci, 'law')
    for name in sorted(os.listdir(law)) if os.path.isdir(law) else []:
        if re.fullmatch(r'\d{4}-\d{2}\.json', name):
            with open(os.path.join(law, name), encoding='utf-8') as fh:
                for r in json.load(fh):
                    out.add((r.get('j', ''), r.get('p', '')))
    return out


def listed(path):
    """the list's rows: its CSV file, or the pages of it read through the API (/api/kci/yearly: a JSON list of rows)"""
    if path.endswith('.json'):
        with open(path, encoding='utf-8') as fh:
            data = json.load(fh)
        names = set(data[0]) if isinstance(data, list) and data and isinstance(data[0], dict) else set()
        yield [c for c in COLS if c not in names]
        yield from (x for x in data if isinstance(x, dict))
        return
    with open(path, encoding='utf-8-sig', newline='') as fh:
        reader = csv.DictReader(fh)
        yield [c for c in COLS if c not in (reader.fieldnames or [])]
        yield from reader


def rows(path, known):
    it = listed(path)
    missing = next(it)
    if missing:
        raise SystemExit('not the KCI 논문정보 list: no ' + ', '.join(missing))
    for x in it:
        j, p, subject = clean(x['학술지명(국문)']), clean(x['발행기관명(국문)']), clean(x['주제분야'])
        if not ('법' in subject or re.sub(r'\s+', '', j) in ALSO or (j, p) in known):
            continue
        t = clean(x['논문명(국문)']) or clean(x['논문명(영어)'])
        y = clean(x['발행년'])
        if not t or not j or not re.fullmatch(r'(19|20)\d{2}', y):
            continue
        names = [clean(n) for n in re.split(r'[,;]', clean(x['저자']) + ',' + clean(x['공동저자']))]
        sn = re.sub(r'[^0-9X]', '', clean(x['국제표준연속간행물']).upper())
        rec = dict(t=t, a=[n for n in dict.fromkeys(names) if n][:6], j=j, p=p,
                   sn=sn[:4] + '-' + sn[4:] if re.fullmatch(r'\d{7}[\dX]', sn) else '',
                   y=y, v=number(x['권']), i=number(x['호']), fp=number(x['시작페이지']), lp=number(x['끝페이지']),
                   kw=', '.join(k for k in (clean(k) for k in clean(x['키워드(국문)']).split(',')) if k)[:200])
        yield {k: v for k, v in rec.items() if v not in ('', [])}, clean(x['데이터기준일'])


def main(path, kci):
    known = law_journals(kci)
    by_year, seen, based = {}, set(), set()
    for rec, day in rows(path, known):
        key = (norm(rec['t']), rec['y'], norm(rec['j']), rec.get('fp', ''))
        if key in seen:
            continue
        seen.add(key)
        based.add(day)
        by_year.setdefault(rec['y'], []).append(rec)
    if not by_year:
        raise SystemExit('no law papers in ' + path)
    dst = os.path.join(kci, 'bulk')
    os.makedirs(dst, exist_ok=True)
    idx_f = os.path.join(dst, 'index.json')
    idx = json.load(open(idx_f, encoding='utf-8')) if os.path.exists(idx_f) else {'years': {}, 'files': {}}
    num = lambda s: int(s) if str(s).isdigit() else 0
    for y, rs in by_year.items():
        rs.sort(key=lambda r: (r['j'], -num(r.get('v')), -num(r.get('i')), num(r.get('fp')), r['t']))
        with open(os.path.join(dst, y + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(rs, fh, ensure_ascii=False, separators=(',', ':'))
        idx['years'][y] = len(rs)
        idx['files'][y] = max(based) if based else ''
    idx['years'] = dict(sorted(idx['years'].items(), reverse=True))
    idx['files'] = dict(sorted(idx['files'].items(), reverse=True))
    with open(idx_f, 'w', encoding='utf-8') as fh:
        json.dump(idx, fh, ensure_ascii=False, separators=(',', ':'))
    print(', '.join('%s: %d' % (y, len(rs)) for y, rs in sorted(by_year.items())))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
