#!/usr/bin/env bash
# KCI: its journals, the days not read yet, and the index made of all of them. One source (source.sh): when no index comes out, the
# papers read tonight are left out too, and read again the next night.
set -euo pipefail
tools=_src/site/shelf/_tools
KCI_BUDGET=2400 timeout 45m python3 "$tools/kci_journals.py" 1502/kci || echo '::warning::KCI 학술지 목록은 다음에 이어 받습니다'
# (44 minutes: a last page KCI does not answer takes 5 more, and a step cut short loses the night's days)
KCI_BUDGET=2640 timeout 52m python3 "$tools/kci_oai.py" 1502/kci --back
python3 "$tools/kci_backfill_pub.py" 1502/kci
python3 "$tools/kci_index.py" 1502/kci 1502/kciq
