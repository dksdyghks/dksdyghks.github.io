"""Where the public mirrors keep each 행정규칙 and 자치법규 (legalize-kr's admrule-kr and ordinance-kr, 법제처's texts, one
Markdown file a rule, the rules in force at HEAD): shelf/rulesidx.json, so a row of 법제처's list opens its text in the app.

A 행정규칙 is filed under the chain of bodies above the one that issued it — 대통령/중앙선거관리위원회/선거연수원/훈령/<name>/
본문.md — and the list names only that body (소관부처명: 선거연수원). The chain's last body (save '_본부', the body itself) is
the list's 소관부처명 for every file (150 of 150 read), so the index is that body's chain: { body: [chain, …] } — 327 bodies,
a few with two chains (a body moved under another: both are tried). A 자치법규 is filed under its own 지자체 (광역/기초 or
_본청, _교육청), which the list's 지자체기관명 says in full; only the 광역 are kept, to tell a known one.

  git clone --filter=blob:none --no-checkout --depth 1 https://github.com/legalize-kr/admrule-kr adm
  git clone --filter=blob:none --no-checkout --depth 1 https://github.com/legalize-kr/ordinance-kr ord
  git -C adm -c core.quotePath=false ls-tree -r --name-only HEAD > adm-files.txt
  git -C ord -c core.quotePath=false ls-tree -r --name-only HEAD > ord-files.txt
  python3 rule_index.py adm-files.txt ord-files.txt ../rulesidx.json
"""
import datetime, json, sys


def main(adm, ord_, dst):
    chains = {}
    n_adm = 0
    for l in open(adm, encoding='utf-8'):
        p = l.rstrip('\n').split('/')
        if len(p) < 5 or p[-1] != '본문.md':
            continue
        n_adm += 1
        chain = p[:-3]
        body = [x for x in chain if x != '_본부'][-1]
        chains.setdefault(body, set()).add('/'.join(chain))
    regions, n_ord = set(), 0
    for l in open(ord_, encoding='utf-8'):
        p = l.rstrip('\n').split('/')
        if len(p) != 5 or p[-1] != '본문.md' or p[0].startswith('_'):
            continue
        n_ord += 1
        regions.add(p[0])
    if n_adm < 10000 or n_ord < 100000:
        sys.exit(f'too few files read (행정규칙 {n_adm}, 자치법규 {n_ord}): not written')
    out = {'built': datetime.date.today().isoformat(), 'adm': n_adm, 'ord': n_ord,
           # (the chain under the body's own name first: a body that moved keeps its new place first)
           'orgs': {b: sorted(cs, key=lambda c: (c.split('/')[-1] != '_본부' and c.split('/')[0] != b, len(c), c)) for b, cs in sorted(chains.items())},
           'regions': sorted(regions)}
    with open(dst, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(chains)} bodies over {n_adm} 행정규칙, {len(regions)} 광역 over {n_ord} 자치법규')


if __name__ == '__main__':
    main(*sys.argv[1:4])
