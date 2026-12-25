"""The judgments the mirror has taken in since shelf/precq/ was made, whole in one small file, so that a new one is found the
same day and the big index is made again only once a month:

  shelf/precq/late.json   { base (the index it stands beside: its v), src (the mirror's commit), have (the numbers of the
                          대법원 judgments of the last months the index or this file holds: court.js leaves those out of what
                          it brings itself), top (the first of 대법원's that is no leading one), docs }, a judgment a line:
                          [at, number, court, yyyymmdd, 사건명, category, the number as written, 1 for 전원합의체, 판시사항,
                          판결요지, [the articles its 참조조문 names]] — at: the line of the index it stands before

  python3 prec_late.py --new <list of the mirror's files> <shelf/precq>            the files the index has not, a line each
  python3 prec_late.py <checkout with those files> <shelf/precq> <commit>          late.json made
"""
import bisect, datetime, glob, json, os, sys
import prec_search as ps

DAYS = 200   # (`have` goes back so far from the newest judgment)


def base(dst):
    """the index's judgments: (court, number), its place in the order, its day — a line each"""
    meta = json.load(open(os.path.join(dst, 'v.json'), encoding='utf-8'))
    rows = []
    for b in range(len(glob.glob(os.path.join(dst, 'm', '*.tsv')))):
        for line in open(os.path.join(dst, 'm', '%d.tsv' % b), encoding='utf-8'):
            c = line.rstrip('\n').split('\t') + [''] * 4
            lead = 0 if c[6] == '1' or int(c[7] or 0) >= meta['lead'] else 1
            rows.append((meta['courts'][int(c[1])], c[0], c[2], order(meta['courts'][int(c[1])], lead, c[2], c[0])))
    if len(rows) != meta['n']:
        sys.exit('the index is not whole: %d of %d' % (len(rows), meta['n']))
    return meta, rows


def order(court, lead, day, no):   # as prec_search.py sorts them
    return ps.rank(court), lead, -(int(day) if day else ps.year_of(no) * 10000), no


def new_files(listing, dst):
    have = ps.Seen()
    for court, no, day, _ in base(dst)[1]:
        have.add((court, no), day)
    for line in open(listing, encoding='utf-8'):
        seg = line.strip().split('/')
        if len(seg) != 3 or seg[1] not in ('대법원', '하급심') or not seg[2].endswith('.md'):
            continue
        key = ps.key_of(seg[2][:-3])
        if key and not have.has(key, ps.file_day(seg[2])):
            print(line.strip())


def main(src, dst, commit):
    meta, rows = base(dst)
    keys, docs = [r[3] for r in rows], []
    for x in ps.read(src):
        lead = 0 if x['self_eb'] is True else 1
        key = order(x['court'], lead, x['day'], x['no'])
        docs.append((key, [bisect.bisect_left(keys, key), x['no'], x['court'], x['day'], x['title'], x['cat'], x['written'], 1 - lead,
                           ps.NOTE.sub('', x['texts'][1]), ps.NOTE.sub('', x['texts'][2]), sorted(x['refs'])]))
    docs = [d for _, d in sorted(docs, key=lambda d: d[0])]
    top = [(day, no) for court, no, day, _ in rows if court == '대법원' and day] + [(d[3], d[1]) for d in docs if d[2] == '대법원' and d[3]]
    newest = datetime.datetime.strptime(max(top)[0], '%Y%m%d')
    since = (newest - datetime.timedelta(DAYS)).strftime('%Y%m%d')
    head = dict(base=meta['v'], src=commit, have=sorted(no for day, no in top if day >= since), top=bisect.bisect_left(keys, (0, 1)))
    text = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(dst, 'late.json'), 'w', encoding='utf-8') as fh:
        fh.write(text(head)[:-1] + ',"docs":[' + ','.join('\n' + text(d) for d in docs) + ']}\n')
    print(len(docs), 'judgments beside', meta['n'])


if __name__ == '__main__':
    new_files(*sys.argv[2:4]) if sys.argv[1] == '--new' else main(*sys.argv[1:4])
