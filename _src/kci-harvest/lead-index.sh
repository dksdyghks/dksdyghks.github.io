#!/usr/bin/env bash
# 추천 판례·법령's index (1502/lead) made again from the indexes as they are tonight, and tried on real papers. One that does
# not come out whole, or in its time, leaves the one before in its place: the rest of the night goes on without it.
set -euo pipefail
work=$(mktemp -d)
mkdir -p 1502/lead && cp -r 1502/lead "$work/was"
back() {
  rm -rf 1502/lead 1502/lead.new 1502/lead.old && cp -r "$work/was" 1502/lead && rm -rf "$work"
  echo '::warning::추천 판례·법령의 색인을 새로 만들지 못해 전의 것을 그대로 둡니다'
}
trap back EXIT
timeout -k 5 300 node _src/site/shelf/_tools/make-lead.mjs .
timeout -k 5 200 node --test _src/test-lead-index.mjs
trap - EXIT
rm -rf "$work"
