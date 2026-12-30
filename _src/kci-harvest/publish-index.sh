#!/usr/bin/env bash
# The caller owns the shared shelf-indexes queue until this build finishes.
set -euo pipefail
[[ $(git write-tree) == "${CHECKED_TREE:?}" ]]
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
counts=$(python3 - <<'PY'
import json, subprocess
p = '1502/kciq/index.json'
before = json.loads(subprocess.check_output(['git','show','HEAD:'+p]))
after = json.loads(subprocess.check_output(['git','show',':'+p]))
print(f"KCI {before['n']:,} → {after['n']:,}건. 수집 자료 변경에 따라 색인과 논문별 중복 검사를 함께 검증.")
PY
)
# A run goes on without what did not answer that night, so the title names what this batch changes, not what the run is for.
changed=$(git diff --cached --name-only) named=''
name() { if grep -qE "^1502/($1)" <<<"$changed"; then named+="${named:+, }$2"; fi; }
name 'kciq/' 'KCI 논문'
[[ -n $named ]] || name 'kci/' 'KCI 수집 기록'
name 'precq?/' '판례'
name 'hjq/' '헌재 결정'
name 'lawidx' '법령'
name 'rulesidx' '행정규칙·자치법규'
name 'lead/' '추천'
if [[ ${2:-} == --metadata-only ]]; then
  named='' counts="학술지 목록만 갱신. 검색 색인은 다음 정기 수집에서 갱신."
fi
git commit -q -m "$1${named:+ · $named}" -m "$counts"
# If a person changed main, do not publish an untested combination.
git fetch -q origin main
git rebase FETCH_HEAD
[[ $(git rev-parse 'HEAD^{tree}') == "$CHECKED_TREE" ]] || {
  echo 'main changed during validation. Recheck the batch on current main.'
  exit 1
}
git push -q origin HEAD:main
[[ ${2:-} != --metadata-only ]] || exit 0
# Some Pages configurations start a build on push. Reuse a matching build.
endpoint="repos/${GITHUB_REPOSITORY:?}/pages/builds"
commit=$(git rev-parse HEAD)
status() {
  gh api "$endpoint" --jq ".[] | select(.commit == \"$commit\") | .status" | sed -n '1p'
}
for attempt in {1..60}; do
  result=$(status)
  case "$result" in
    built) echo "Pages built $commit"; exit 0 ;;
    errored|cancelled) echo "Pages $result"; exit 1 ;;
    '') if [[ $attempt == 3 ]]; then
          gh api --method POST "$endpoint" --silent
        fi ;;
  esac
  sleep 10
done
echo "Pages build for $commit not confirmed"
exit 1
