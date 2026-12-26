#!/bin/sh
# 연구실 배포 전 점검 (한 번에). 저장소 최상위에서:  sh _src/predeploy.sh [기준 커밋]
#   1. sync-research.py   원본(_src/site/shelf)과 두 연구실의 공통 파일·주소 표기가 맞는지 (고치지 않고 확인만)
#   2. room-drift.py      그 밖의 파일과 구간이 원본에서 벗어나지 않았는지 (room-drift.json 에 적힌 차이는 통과)
#   3. check-release.mjs  출시 목록(release.json)의 해시와 ?v= 주소가 실제 파일 내용과 맞는지, 앱 파일이 모두 목록에 있는지
#   4. git diff --check   공백 오류와 병합 흔적 (작업 폴더와, 기준에서 갈라진 뒤의 커밋; 자료 파일 *.tsv 는 빈 칸이 탭으로 끝나므로 제외)
#   5. node --test        _src/test-*.mjs 전부(그 안의 브라우저 시험은 Playwright가 없으면 건너뜀), 그리고 서버(_src/site/shelf-server/test*.mjs, 가짜 저장소와 임시 PIN)
#   6. python3            _src/test-*.py 전부 (색인을 만드는 도구, 인용 파일)와 서버를 올리는 도구의 시험
# 기준 커밋은 지금 배포되어 있는 커밋입니다(기본 origin/main). 하나라도 실패하면 rc 1 이고 배포하지 않습니다.
# 이 스크립트는 아무것도 고치거나 올리지 않습니다.
cd "$(dirname "$0")/.." || exit 1
BASE="${1:-origin/main}"
fail=0
summary=""
step() {
  name="$1"; shift
  log="$(mktemp)"
  if "$@" >"$log" 2>&1; then summary="$summary\n  통과  $name"; else summary="$summary\n  실패  $name"; fail=1; echo "──── 실패: $name"; tail -n 40 "$log"; fi
  rm -f "$log"
}
tests() {
  out="$(node --test --test-reporter=tap _src/test-*.mjs 2>&1)"; rc=$?
  echo "$out" | grep -E '^# (tests|pass|fail)'
  [ $rc -eq 0 ] || { echo "$out" | grep -m 30 '^not ok' || echo "$out" | tail -n 30; return 1; }
}
step "원본과 배포본 일치 (sync-research.py)"      python3 -B _src/sync-research.py
step "방별 차이 (room-drift.py)"                  python3 -B _src/room-drift.py
step "출시 목록 (check-release.mjs)"             node _src/check-release.mjs
step "공백·병합 흔적: 작업 폴더"                  git diff --check HEAD -- . ':!*.tsv'
since() { git rev-parse --verify -q "$BASE" >/dev/null || { echo "기준 커밋 '$BASE'이(가) 없어 아무것도 비교하지 못했습니다. git fetch 뒤에 다시 돌리거나, 배포되어 있는 커밋을 적어 주세요."; return 1; }; git diff --check "$BASE...HEAD" -- . ':!*.tsv'; }
step "공백·병합 흔적: $BASE 이후 커밋"            since
step "앱 테스트 (node --test _src/test-*.mjs)"    tests
servers() {
  out="$(mktemp)"
  for t in _src/site/shelf-server/test*.mjs; do   # (what the failing run itself said: a second run may pass)
    node "$t" >"$out" 2>&1 || { echo "실패: $t"; { grep -E '^(FAIL|not ok)' "$out" || tail -n 15 "$out"; } | head -n 30; rm -f "$out"; return 1; }
  done
  rm -f "$out"
}
step "서버 테스트 (shelf-server/test*.mjs)"        servers
tools() { for t in _src/test-*.py _src/site/shelf-server/test-*.py; do python3 -B "$t" || { echo "실패: $t"; return 1; }; done; }
step "도구 테스트 (test-*.py)"                   tools
printf "배포 전 점검 결과 (기준 %s)%b\n" "$BASE" "$summary"
if [ $fail -ne 0 ]; then echo "→ 실패가 있습니다. 배포하지 마세요."; exit 1; fi
echo "→ 모두 통과."
