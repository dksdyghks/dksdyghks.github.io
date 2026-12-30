"""Every paper of each law journal, as KCI's 논문정보 service (공공데이터포털, artiInfo openApiM310List) lists it by journal:
shelf/kci/jlist/<sereId>.json — { "sere", "n": the papers KCI counts, "rows": [[id, vol, title, fp, lp, keywords, open, yyyymm]] }
  (KCI's article number, its issue number VOL…, the Korean title (else the other), first and last page, the Korean
  keywords, ORTE_YN (1/0/unknown, may refer to a preview), and the issue's year and month where KCI's theme number carries it (older
  issues), else '').

shelf/kci/society.json — { ART…: { a: [authors](, fp, t) } }: what a journal's society tells of listed papers where KCI's
  own lists are silent (authors) or plainly wrong (교육법학연구; how: git show 7e306177:_src/kci-harvest/COVERAGE-20261224.md).

The list has no authors, no volume and issue, and for newer issues no date. kci_index.py takes a listed paper only where it
can date it: the paper itself in the OAI gathering, another paper of the same issue there, the same title in KCI's yearly
list (shelf/kci/bulk), or the theme number; it is left out otherwise until one of them comes. Authors come from the same
places, then from society.json; a paper in none of them shows none until the OAI gathering brings it.

  python3 kci_jlist.py pack <harvest dir> <kci dir>   (the pages read through the 1502 server: <sere>.json =
  {total, at: {first record's offset: [items]}}, or {total, pages: {page of a hundred: [items]}})
"""
import json, os, re, sys

COLS = ('id', 'vol', 't', 'fp', 'lp', 'kw', 'open', 'ym')


def row(x):
    """one artiInfo item (its fields as read) → a packed row, or None when it is not a paper of KCI's numbering"""
    aid, vol = x.get('ARTI_ID', ''), x.get('VOL_ISSE_ID', '')
    title = re.sub(r'\s+', ' ', x.get('ARTI_KOR_TITL') or x.get('ARTI_FOLA_TITL') or x.get('ARTI_ENG_TITL') or '').strip()
    if not re.fullmatch(r'ART\d{6,12}', aid) or not title:
        return None
    theme = x.get('KCI_THEMEID_TMPL', '')
    sere = x.get('SERE_ID', '')
    ym = ''
    if sere and theme.startswith(sere):
        m = re.match(r'((?:19|20)\d\d)(0[1-9]|1[0-2]|00)', theme[len(sere):])
        if m:
            ym = m.group(1) + m.group(2)
    pg = lambda k: x.get(k, '') if re.fullmatch(r'\d{1,5}', x.get(k, '')) else ''
    kw = ', '.join(k.strip() for k in re.split(r'[,;]', x.get('KOR_KEYW', '')) if k.strip())
    return [aid, vol if re.fullmatch(r'VOL\d{6,12}', vol) else '', title, pg('FIRS_PG'), pg('FINI_PG'), kw[:200],
            {'Y': 1, 'N': 0}.get(x.get('ORTE_YN')), ym]


def pack(src, dst):
    out = os.path.join(dst, 'jlist')
    os.makedirs(out, exist_ok=True)
    done = 0
    for name in sorted(os.listdir(src)):
        m = re.fullmatch(r'((?:SER|[A-Z])?\d{5,12})\.json', name)
        if not m:
            continue
        d = json.load(open(os.path.join(src, name), encoding='utf-8'))
        rows, seen = [], set()
        got = d.get('at') or {str((int(k) - 1) * 100): v for k, v in d.get('pages', {}).items()}   # (offset → items)
        for k in sorted(got, key=int):
            for x in got[k]:
                if x.get('SERE_ID') not in ('', m.group(1)):
                    continue   # (an answer for another journal is not this one's)
                r = row(x)
                if r and r[0] not in seen:
                    seen.add(r[0])
                    rows.append(r)
        if not rows:
            continue
        rows.sort(key=lambda r: r[0])
        with open(os.path.join(out, name), 'w', encoding='utf-8') as fh:
            json.dump({'sere': m.group(1), 'n': d.get('total') or len(rows), 'rows': rows}, fh, ensure_ascii=False, separators=(',', ':'))
            fh.write('\n')
        done += 1
        print(m.group(1), len(rows), 'of', d.get('total'))
    print(done, 'journals')


def load(src):
    """{sere: {n, rows: [dict]}} from shelf/kci/jlist"""
    d = os.path.join(src, 'jlist')
    out = {}
    for name in sorted(os.listdir(d)) if os.path.isdir(d) else []:
        if name.endswith('.json'):
            j = json.load(open(os.path.join(d, name), encoding='utf-8'))
            out[j['sere']] = {'n': j.get('n', 0), 'rows': [dict(zip(COLS, r)) for r in j.get('rows', [])]}
    return out


if __name__ == '__main__':
    if len(sys.argv) == 4 and sys.argv[1] == 'pack':
        pack(sys.argv[2], sys.argv[3])
    else:
        sys.exit(__doc__)
