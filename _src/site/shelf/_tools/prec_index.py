"""The index of the courts' judgments kept in the public mirror precedent-kr (법제처's texts): shelf/prec/{year}.json,
case number → "category|file stem", one file a year (the year in the number: 2000두7735 → 2000.json, 95누1234 → 95.json,
4281민상298 → 4281.json). 대법원 first; another judgment under the same number, another court's or the same court's of
another day, follows after ';'. Each of joined numbers (2006다1, 9) leads to the one file.

  git clone --filter=blob:none --no-checkout --depth 1 https://github.com/legalize-kr/precedent-kr prec
  git -C prec -c core.quotePath=false ls-tree -r --name-only HEAD > prec-files.txt
  python3 prec_index.py --joined prec-files.txt        the files whose name holds more than one number, a line each
  python3 prec_index.py prec-files.txt ../prec [checkout with those files]

A file's name cuts a long row of numbers short, and some end with a serial that looks like one more number: the joined
numbers are read from the 사건번호 at the file's head (without the checkout only the first number of each is known).
"""
import json, os, re, sys, collections
import prec_search as ps


def judgments(listing):
    """(folders and name, the file's stem, its first number, what follows it) for each judgment in the mirror's list of files"""
    for line in open(listing, encoding='utf-8'):
        parts = line.strip().split('/')
        stem = parts[-1][:-3]
        rest = '_'.join(stem.split('_')[2:])
        m = ps.NO.match(rest) or ps.NUM.search(rest)
        if len(parts) == 3 and parts[1] in ('대법원', '하급심') and parts[2].endswith('.md') and m and ps.key_of(stem):
            yield parts, stem, m.groups(), rest[m.end():]


def main(listing, dst, heads=None):
    found = collections.defaultdict(list)
    for parts, stem, first, more in judgments(listing):
        entry = parts[0] + '|' + stem
        # a judgment kept under the other level's folder (a 고등법원 judgment under 대법원/): its folder said, as the app
        # otherwise reads the folder from the court's name
        if (parts[1] == '대법원') != (stem.split('_')[0] == '대법원'):
            entry += '|' + parts[1]
        own, day = {''.join(first), ps.plain(*first)}, ps.file_day(stem)
        nos = set()
        if more and heads:
            with open(os.path.join(heads, *parts), encoding='utf-8') as fh:
                nos = set(ps.numbers(ps.parse(fh.read())[0].get('사건번호')))
        for no in own | nos:   # 대법원 first; the file with its day, then the one named by the number, taken before its double
            found[no].append(((parts[1] != '대법원', not day, no not in own), ps.court_name(stem.split('_')[0]), day, entry))
    out, total = collections.defaultdict(dict), 0
    for no, files in found.items():
        seen, kept = ps.Seen(), []
        for _, court, day, entry in sorted(files, key=lambda f: f[0]):
            if not seen.has((court, no), day):
                seen.add((court, no), day)
                kept.append(entry)
        out[re.match(r'\d+', no).group()][no] = ';'.join(kept)
    os.makedirs(dst, exist_ok=True)
    for f in os.listdir(dst):
        if f.endswith('.json'):
            os.remove(os.path.join(dst, f))
    for year, d in out.items():
        with open(os.path.join(dst, year + '.json'), 'w', encoding='utf-8') as fh:
            json.dump(d, fh, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
        total += len(d)
    print(len(out), 'years,', total, 'case numbers')


if __name__ == '__main__':
    if sys.argv[1] == '--joined':
        sys.stdout.writelines('/'.join(parts) + '\n' for parts, _, _, more in judgments(sys.argv[2]) if more)
    else:
        main(*sys.argv[1:4])
