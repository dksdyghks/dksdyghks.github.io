#!/usr/bin/env bash
# What is made again whole from the public mirrors of 법제처's texts, each a source by itself (source.sh) and only when its day has
# come (night.py): what fails stays as it was, stays due, and is tried again the next night.
#   weekly-index.sh           all that are due
#   weekly-index.sh <name>    that one, now
set -euo pipefail
here=_src/kci-harvest tools=_src/site/shelf/_tools mirror=${MIRROR:-https://github.com/legalize-kr}

if (( $# == 0 )); then
  failed=0
  for one in 'words 45' 'law 10' 'rules 10' 'lawhist 30'; do
    read -r name minutes <<<"$one"
    python3 "$here/night.py" due "$name" || continue
    bash "$here/source.sh" "$name" "$minutes" bash "$here/weekly-index.sh" "$name" || failed=1
  done
  exit "$failed"
fi

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# the names of a mirror's files, without their texts
files() {
  git clone -q --filter=blob:none --no-checkout --depth 1 "$mirror/$1" "$work/$1"
  git -C "$work/$1" -c core.quotePath=false ls-tree -r --name-only HEAD
}

# no smaller than nine tenths of the one before, which git still holds (source.sh): whole <file> <what is counted in d>
whole() {
  python3 - "$@" <<'PY'
import json, subprocess, sys
name, count = sys.argv[1], eval('lambda d: [' + sys.argv[2] + ']')
was, now = count(json.loads(subprocess.check_output(['git', 'show', ':' + name]))), count(json.load(open(name, encoding='utf-8')))
print(name, was, '->', now)
if any(n < w * 0.9 for w, n in zip(was, now)):
    sys.exit('much smaller than before')
PY
}

# the judgments by their words, what later ones say of earlier ones, and what the papers call them (an index without the names
# would find less than the one before). It stands by itself: late.json, of none since, is what court-index.sh goes on from
words() {
  git clone -q --depth 1 "$mirror/precedent-kr" "$work/prec"
  local head
  head=$(git -C "$work/prec" rev-parse HEAD)
  rm -rf 1502/precq
  python3 "$tools/prec_search.py" "$work/prec" 1502/precq "$head"
  python3 "$tools/prec_later.py" "$work/prec" 1502/precq
  mkdir "$work/none"
  python3 "$tools/prec_late.py" "$work/none" 1502/precq "$head"
  python3 -B "$tools/prec_papers.py" 1502
  whole 1502/precq/v.json 'd["n"]'
}

law() {
  files legalize-kr | sed -n 's#^kr/##p' >"$work/kr"
  python3 "$tools/law_index.py" "$work/kr" 1502/lawidx.json
  whole 1502/lawidx.json 'len(d)'
}

rules() {
  files admrule-kr >"$work/adm"
  files ordinance-kr >"$work/ord"
  python3 "$tools/rule_index.py" "$work/adm" "$work/ord" 1502/rulesidx.json
  whole 1502/rulesidx.json 'd["adm"], d["ord"], len(d["orgs"])'
}

# (the mirror's whole history: some 190 MB, and as much again of the texts read. law_hist.py keeps the record there was when the
# new one has lost laws or articles)
lawhist() {
  git clone -q --filter=blob:none --no-checkout "$mirror/legalize-kr" "$work/hist"
  python3 "$tools/law_hist.py" "$work/hist" 1502 1502/lawhist
}

"$1"
