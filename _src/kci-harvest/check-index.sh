#!/usr/bin/env bash
# Run in a clean collection checkout. Never stage an app repair with data.
set -euo pipefail
: "${GITHUB_OUTPUT:?}"
(( $# > 0 ))
python3 -B _src/sync-research.py --write
python3 -B _src/sync-research.py
git add -A -- "$@"
git diff --exit-code --stat
if git diff --cached --quiet; then
  echo 'changed=false' >>"$GITHUB_OUTPUT"
  echo 'No collection changes'
  exit 0
fi
git diff --cached --check -- . ':!1502/kciq' ':!1502/kci'
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Only inspect added lines. Never log a matching line.
git diff --cached --no-ext-diff -U0 | sed -n '/^+++ /d; s/^+//p' >"$tmp/added"
pattern='(SHELF_PIN|LOG_PASS|password|api[_-]?key|secret|access[_-]?token)[" ]*[:=]|Bearer [a-z0-9._-]{12,}|github_pat_[a-z0-9_]+|gh[pousr]_[a-z0-9]{20,}|BEGIN [A-Z ]*PRIVATE KEY'
if LC_ALL=C grep -aiE "$pattern" "$tmp/added" >/dev/null; then
  echo 'Credential scan failed'
  exit 1
else
  [[ $? == 1 ]] || exit 1
fi
echo 'Credential matches: 0'
python3 -B _src/check-public-coverage.py >/dev/null   # (the index whole: every file the manifest's, all in agreement)
for t in _src/test-kci-*.py; do python3 -B "$t"; done
rc=0
NODE_OPTIONS=--test-reporter=tap sh _src/predeploy.sh HEAD >"$tmp/log" 2>&1 || rc=$?
cat "$tmp/log"
# predeploy returns 1 for the known home-page cases too. Check all other
# stages, including errors where no TAP names or only a partial list survived.
[[ $rc == 1 && $(grep -c '^  통과  ' "$tmp/log") == 6 ]]
[[ $(grep -c '^  실패  ' "$tmp/log") == 1 ]]
grep -q '^  실패  앱 테스트 ' "$tmp/log"
expected=$(grep -c . _src/predeploy-known.txt)
grep -qx "# fail $expected" "$tmp/log"
grep '^not ok ' "$tmp/log" | sed -E 's/^not ok [0-9]+ - //' | sort | diff - <(sort _src/predeploy-known.txt)
echo "tree=$(git write-tree)" >>"$GITHUB_OUTPUT"
echo 'changed=true' >>"$GITHUB_OUTPUT"
