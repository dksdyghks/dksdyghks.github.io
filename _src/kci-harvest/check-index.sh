#!/usr/bin/env bash
# The night's batch on its way to main.
#   check-index.sh <paths…>        staged and tried. When it fails, a part of it is put back as it was on main and the rest tried
#                                  again: the papers, the judgments, both (추천 is made of both and goes with either). A key in it,
#                                  or a file that is no JSON, stops it all
#   check-index.sh --try <commit>  what git holds now tried against that commit (publish-index.sh: main has moved)
# Run in a clean collection checkout. Never stage an app repair with data.
set -euo pipefail
(( $# > 0 ))

# every JSON that is not that commit's, read to its end (one cut short is a failure of the search until the next night)
whole() {
  git diff --cached --name-only -z --diff-filter=d "$1" -- '1502/*.json' | xargs -0r python3 -c '
import json, sys
for f in sys.argv[1:]:
    try: json.load(open(f, encoding="utf-8"))
    except ValueError as e: sys.exit(f"{f}: {e}")'
}

if [[ $1 == --try ]]; then
  base=$2
  if git diff --cached --quiet "$base" -- 1502 ':!1502/night.json'; then exit 0; fi
  whole "$base"
  git diff --cached --check "$base" -- . ':!1502/kciq' ':!1502/kci' ':!1502/lead'
  # (추천's index not made tonight: the one before is not tried on tonight's papers — test-lead-index.mjs — and holds nothing back)
  [[ -n $(git diff --cached --name-only "$base" -- 1502/lead) ]] || export LEAD_KEPT=1
  python3 - "$base" <<'PY'
import json, subprocess, sys
was, now = (json.loads(subprocess.check_output(['git', 'show', at + ':1502/kciq/index.json']))['n'] for at in (sys.argv[1], ''))
if now < was * 0.99:   # (in December the largest fall of one night was one in a thousand)
    sys.exit(f'KCI papers {was:,} -> {now:,}')
PY
  python3 -B _src/check-public-coverage.py >/dev/null   # (KCI's index whole: every file the manifest's, all in agreement)
  # The tools that made it and those that read it. Not the old app's own tests (ci.yml runs them on every push): none of
  # them says anything of the night's papers, and one broken there would hold the papers back.
  for t in _src/test-{kci-*,society-matching,source31}.py; do python3 -B "$t"; done
  node --test --test-skip-pattern='preloaded modules' _src/test-{kci,kciq-more,kciq-refresh,kciq-reopen,early-papers,court-identity,joined-identity,lead-index}.mjs
  exit 0
fi

: "${GITHUB_OUTPUT:?}"
git reset -q
git add -A -- "$@"
git diff --exit-code --stat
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
whole HEAD

# (by the names of night.json: one put back was not done tonight, and is made again the next night)
declare -A of=([kci]='1502/kci 1502/kciq' [court]=1502/prec [words]=1502/precq [hjq]=1502/hjq [lead]=1502/lead)
tonight=$(git write-tree)
for kept in '' 'kci lead' 'court words hjq lead' 'kci court words hjq lead' nothing-stands; do
  [[ $kept != nothing-stands ]] || exit 1
  git restore --source="$tonight" --staged --worktree -- 1502
  for name in $kept; do git restore --source=HEAD --staged --worktree -- ${of[$name]}; done
  if bash "$0" --try HEAD; then break; fi
done
for name in $kept; do
  echo "::warning::검사에 걸려 어제 것으로 되돌림: $name"
  sed -i "/^$name\$/d" "${RUNNER_TEMP:-/nowhere}/done" 2>/dev/null || true
done
{
  echo "kept=$kept"
  echo "tree=$(git write-tree)"
  if git diff --cached --quiet; then echo 'changed=false'; else echo 'changed=true'; fi
} >>"$GITHUB_OUTPUT"
