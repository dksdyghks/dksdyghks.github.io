"""헌법재판소 판례정보 (공공데이터포털 15141085) asked for the index shelf/hjq/ (hj_index.py).

  python3 hj_fetch.py <answers>            every list and the whole digest, an answer a file: some 1,280 calls, more than one day
                                           may give (a thousand). An answer already there is not asked again: run it once more
                                           the next day, then hj_index.py <answers> <shelf/hjq>
  python3 hj_fetch.py --late <shelf/hjq>   every night, two calls: what was decided since the index was made, and what the court
                                           has put right or given a common name in it → late.json { base (the index it stands
                                           beside: its v), rows: [lines as in rows.tsv] }, and first.json (hj_index.py). Left as they
                                           were when either call fails

The key: DATA_GO_KR_KEY in the environment, never printed.
"""
import collections, json, os, sys, time, urllib.parse, urllib.request
from hj_index import cells, decided, first, items, line, load, nick_of, numbers, one, row

API = 'https://apis.data.go.kr/9750000/PrecedentInfomationService/'
FULL = ('getKorPrcdntList', {'numOfRows': '1000', 'jgdmtCort': '전원재판부'})
LEAD = ('getRealmMainPrcdntList', {'pageNo': '1', 'numOfRows': '1000', 'code': '0'})


def ask(op, params):
    key = urllib.parse.unquote(os.environ.get('DATA_GO_KR_KEY') or sys.exit('DATA_GO_KR_KEY is not set'))
    url = API + op + '?' + urllib.parse.urlencode({'serviceKey': key, 'type': 'json', **params})
    said = ''
    for wait in (2, 8, 0):
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                answer = json.loads(r.read())
            if str(answer['header']['resultCode']) == '0' and items(answer):
                return answer
            said = 'result ' + str(answer['header']['resultCode'])
        except Exception as e:   # (its kind alone: what it says may hold the address, and the key with it)
            said = type(e).__name__ + ' ' + str(getattr(e, 'code', ''))
        time.sleep(wait)
    sys.exit('%s: no answer (%s)' % (op, said.strip()))


def whole(dst):
    os.makedirs(dst, exist_ok=True)

    def keep(name, op, params):
        path = os.path.join(dst, name + '.json')
        if not os.path.exists(path):
            answer = ask(op, params)
            with open(path + '.part', 'w', encoding='utf-8') as f:
                json.dump(answer, f, ensure_ascii=False)
            os.replace(path + '.part', path)
        return json.load(open(path, encoding='utf-8'))

    def pages(name, op, params):
        n = -(-int(keep(name + '-01', op, {'pageNo': '1', **params})['body']['totalCount']) // 1000)
        for p in range(2, n + 1):
            keep('%s-%02d' % (name, p), op, {'pageNo': str(p), **params})

    pages('full', *FULL)
    pages('heads', 'getOcprOutlineList', {'numOfRows': '1000'})
    keep('lead', *LEAD)
    for seq, n in collections.Counter(r['seqNo'] for r in load(dst, 'heads-')).items():
        for p in range(1, -(-n // 100) + 1):
            keep('dig-%s-%d' % (seq, p), 'getOcprOutlineDetail', {'pageNo': str(p), 'numOfRows': '100', 'seqNo': seq})


def late(dst):
    meta = json.load(open(os.path.join(dst, 'v.json'), encoding='utf-8'))
    rows = [cells(l) for l in open(os.path.join(dst, 'rows.tsv'), encoding='utf-8')]
    have = {c[0]: c for c in rows}
    for c in rows:
        for no in filter(None, c[11].split(',')):
            have.setdefault(no, c)
    try:   # (what the nights before brought to this index stays: an answer may be a part of the list)
        was = json.load(open(os.path.join(dst, 'late.json'), encoding='utf-8'))
    except (OSError, ValueError):
        was = {}
    out = {c[0]: c for c in map(cells, was['rows'] if was.get('base') == meta['v'] else [])}
    for r in items(ask(FULL[0], {'pageNo': '1', **FULL[1]})):   # (the newest thousand: near two years)
        d, _ = decided(r) or (None, 0)
        if not d:
            continue
        c = have.get(d['no'])
        if not c:
            new, old = cells(row(d)), out.get(d['no'])
            out[d['no']] = new[:8] + [old[8], new[9], old[10], new[11]] if old else new
        elif d['res'] and (c[2] or not c[6]):   # (blank beside a passage: the index has it so on purpose, HELD)
            c = out.get(c[0], c)
            if d['res'] != c[2]:
                out[c[0]] = c[:2] + [d['res']] + c[3:]
    for r in items(ask(*LEAD)):
        c = next((x for n in numbers(one(r['eventNo'])) for x in [have.get(n) or out.get(n)] if x), None)
        c = c and out.get(c[0], c)
        if c and not c[10]:
            out[c[0]] = c[:8] + [nick_of(r, c[7])] + [c[9], one(r['seq']), c[11]]
    rows = [line(*c) for c in sorted(out.values(), key=lambda c: (c[1], c[0]), reverse=True)]
    with open(os.path.join(dst, 'late.json'), 'w', encoding='utf-8') as f:
        json.dump({'base': meta['v'], 'rows': rows}, f, ensure_ascii=False, separators=(',', ':'), indent=0)
    first(dst, {**{c[0]: c for c in have.values()}, **out}.values())
    new = sum(c[0] not in have for c in out.values())
    print(new, 'decisions the index has not, and', len(rows) - new, 'put right')


if __name__ == '__main__':
    late(sys.argv[2]) if sys.argv[1] == '--late' else whole(sys.argv[1])
