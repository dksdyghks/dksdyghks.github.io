#!/usr/bin/env bash
# What the papers call the judgments, and 추천 판례·법령's index (1502/lead), made again from the indexes as they are tonight, and
# tried on real papers. One source (source.sh): not come out whole, the ones before stay in their place.
set -euo pipefail
python3 -B _src/site/shelf/_tools/prec_papers.py 1502
node _src/site/shelf/_tools/make-lead.mjs .
node --test _src/test-lead-index.mjs
