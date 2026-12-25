#!/usr/bin/env bash
# The judgments the public mirror of 법제처's texts has taken in since yesterday: 1502/prec (by number) from the list of its
# files and the heads of those with joined numbers, 1502/precq/late.json (by words and articles) from the new ones alone, some hundred, and what those say of earlier
# ones (1502/precq/changed.json, l/). The index itself (1502/precq) is made again once a month: shelf-indexes.yml. Nothing
# here is touched unless both came out whole.
set -euo pipefail
mirror=${PREC_MIRROR:-https://github.com/legalize-kr/precedent-kr} tools=_src/site/shelf/_tools
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
head=$(git ls-remote "$mirror" HEAD | cut -f1)
if python3 - "$head" <<'PY'
import json, sys
late, v = (json.load(open('1502/precq/' + f, encoding='utf-8')) for f in ('late.json', 'v.json'))
sys.exit(not (late['src'] == sys.argv[1] and late['base'] == v['v']))
PY
then echo 'The mirror has nothing new'; exit 0; fi
git clone -q --filter=blob:none --no-checkout --depth 1 "$mirror" "$work/src"
head=$(git -C "$work/src" rev-parse HEAD)
git -C "$work/src" -c core.quotePath=false ls-tree -r HEAD >"$work/tree"
cut -f2- "$work/tree" >"$work/files"
python3 "$tools/prec_index.py" --joined "$work/files" >"$work/joined"
python3 "$tools/prec_late.py" --new "$work/files" 1502/precq >"$work/new"
# (asked for in one go: a checkout would ask for each file by itself, some six thousand times)
awk -F'\t' 'NR == FNR { want[$0]; next } $2 in want { split($1, of, " "); print of[3] }' <(sort -u "$work/joined" "$work/new") "$work/tree" |
  git -C "$work/src" -c fetch.negotiationAlgorithm=noop fetch -q origin --no-tags --no-write-fetch-head --filter=blob:none --stdin
mkdir "$work/heads"
for part in heads:joined src:new; do
  if [[ -s $work/${part#*:} ]]; then
    git -C "$work/src" --work-tree="$work/${part%:*}" --literal-pathspecs checkout -q HEAD --pathspec-from-file="$work/${part#*:}"
  fi
done
python3 "$tools/prec_index.py" "$work/files" "$work/prec" "$work/heads"
python3 - "$work/prec" <<'PY'
import glob, json, sys
count = lambda d: sum(len(json.load(open(f, encoding='utf-8'))) for f in glob.glob(d + '/*.json'))
before, after = count('1502/prec'), count(sys.argv[1])
print('judgments', before, '->', after)
if after < before * 0.9:
    sys.exit('much smaller than before: left as it was')
PY
if [[ -s $work/new ]]; then python3 "$tools/prec_later.py" "$work/src" 1502/precq "$work/new"; fi
python3 "$tools/prec_late.py" "$work/src" 1502/precq "$head"
rm -rf 1502/prec && mv "$work/prec" 1502/prec
