#!/usr/bin/env bash
# Run in a clean collection checkout. Never stage an app repair with data.
set -euo pipefail
: "${GITHUB_OUTPUT:?}"
(( $# > 0 ))
git add -A -- "$@"
git diff --exit-code --stat
if git diff --cached --quiet; then
  echo 'changed=false' >>"$GITHUB_OUTPUT"
  echo 'No collection changes'
  exit 0
fi
git diff --cached --check -- . ':!1502/kciq' ':!1502/kci' ':!1502/lead'
# (추천's index not made tonight: the one before is not tried on tonight's papers — test-lead-index.mjs — and holds nothing back)
[[ -n $(git diff --cached --name-only -- 1502/lead) ]] || export LEAD_KEPT=1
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
# The tools that made it, and the made index read whole. Not the old app's own tests (ci.yml runs them on every push): none of
# them says anything of the night's papers, and one broken there would hold the papers back.
for t in _src/test-{kci-*,society-matching,source31}.py; do python3 -B "$t"; done
node --test --test-skip-pattern='preloaded modules' _src/test-{kci,kciq-more,kciq-refresh,kciq-reopen,early-papers,court-identity,joined-identity,lead-index}.mjs
echo "tree=$(git write-tree)" >>"$GITHUB_OUTPUT"
echo 'changed=true' >>"$GITHUB_OUTPUT"
