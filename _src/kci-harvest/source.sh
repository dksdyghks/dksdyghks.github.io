#!/usr/bin/env bash
# One source of the night: source.sh <name> <minutes> <command…>. Come out well, its name is written down for night.json (night.py).
# Not come out, or not in its time, 1502/ is put back as it was just before, and the night goes on without it.
# (A command here has no `timeout` of its own that could outlast the one below: that one would not reach what it started, which
# would write on after the data are put back.)
set -euo pipefail
name=$1 minutes=$2
shift 2
git add -A 1502
if timeout -k 10 "${minutes}m" "$@"; then
  echo "$name" >>"${RUNNER_TEMP:?}/done"
  exit 0
fi
git restore 1502
git clean -fdq 1502
echo "::warning::$name: 새로 만들지 못해 전의 것을 그대로 둡니다"
exit 1
