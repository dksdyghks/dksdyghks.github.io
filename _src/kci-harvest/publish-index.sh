#!/usr/bin/env bash
# The caller owns the shared shelf-indexes queue until this build finishes.
set -euo pipefail
[[ $(git write-tree) == "${CHECKED_TREE:?}" ]]
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
# The night's own record: no part of what is tried, and not missed when it cannot be written (its days then grow old).
if [[ -f ${RUNNER_TEMP:-}/done ]]; then
  if python3 _src/kci-harvest/night.py write; then git add 1502/night.json; else echo '::warning::night.json을 쓰지 못함'; fi
fi
if git diff --cached --quiet; then echo 'Nothing to publish'; exit 0; fi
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
name 'lawhist/' '조문 연혁'
name 'lead/' '추천'
if [[ ${2:-} == --metadata-only ]]; then
  named='' counts="학술지 목록만 갱신. 검색 색인은 다음 정기 수집에서 갱신."
fi
git commit -q -m "$1${named:+ · $named}" -m "$counts"
# What came to main while this was tried: the batch goes on top of it, tried again first if that is anything the indexes are made of,
# made by or read by. Nothing is forced; the same file changed on both sides leaves main as it is, and the next night makes it again.
tried=$(git rev-parse HEAD^)
for attempt in 1 2 3 no-more; do
  [[ $attempt != no-more ]] || exit 1
  git fetch -q origin main || { sleep 60; continue; }   # (GitHub not answering for a moment is not the loss of a night)
  main=$(git rev-parse FETCH_HEAD)
  if ! git rebase -q --onto "$main" HEAD^; then   # (this one commit, whatever main has become)
    git rebase --abort
    echo '::error::main changed the same files'
    exit 1
  fi
  git diff --quiet "$tried" "$main" -- 1502 _src/site/shelf _src/kci-harvest '_src/lib-*' '_src/test-*' _src/check-public-coverage.py ||
    bash _src/kci-harvest/check-index.sh --try "$main"
  tried=$main
  if git push -q origin HEAD:main; then break; fi
done
[[ ${2:-} != --metadata-only ]] || exit 0
# Some Pages configurations start a build on push. Reuse a matching build.
endpoint="repos/${GITHUB_REPOSITORY:?}/pages/builds"
commit=$(git rev-parse HEAD)
status() {
  gh api "$endpoint" --jq ".[] | select(.commit == \"$commit\") | .status" | sed -n '1p'
}
for attempt in {1..60}; do
  result=$(status || true)   # (GitHub not answering once is no failure of the build)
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
