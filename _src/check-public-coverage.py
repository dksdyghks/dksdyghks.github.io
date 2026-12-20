"""Offline advisory checks for the public catalogue. No crawling or writes.
Run python3 _src/check-public-coverage.py. Journal numbers are snapshot-local.
"""
import json
import re
from collections import Counter, defaultdict
from pathlib import Path


def rows_from(folder):
    blocks = sorted(folder.glob("[0-9]*.tsv"))
    if not blocks:
        raise ValueError("No public catalogue blocks")
    for block in blocks:
        for line in block.read_text(encoding="utf-8").splitlines():
            if not line:
                continue
            row = line.split("\t")
            if len(row) != 14 or not re.fullmatch(r"ART[0-9]{9}", row[0]):
                raise ValueError("Unexpected public catalogue row")
            yield row


def audit(rows, sources):
    ids = set()
    keys = defaultdict(set)
    issues = defaultdict(lambda: defaultdict(list))
    warnings = set()
    for row in rows:
        article, oai, journal, date, volume, number = row[:6]
        if article in ids:
            warnings.add("#12 repeated article " + article)
        ids.add(article)
        if oai.isdigit():
            keys["OAI", oai].add(article)
        # A terminal dot may be part of a registered DOI. Do not strip it.
        doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", row[10].strip().lower())
        if re.fullmatch(r"10\.[0-9]{4,9}/\S+", doi):
            keys["DOI", doi].add(article)
        if journal.isdigit() and volume.isdigit() and re.fullmatch(r"[0-9]{4}(?:0[1-9]|1[0-2])", date):
            issues[journal, date[:4], volume][number].append((date, article))

    for (kind, _), papers in keys.items():
        if len(papers) > 1:
            warnings.add("#12 shared " + kind + " " + " ".join(sorted(papers)))

    # Only bracketed single gaps, not speculative leading/trailing issues.
    # Supplements, combined issues and isolated article imports are ambiguous.
    for (journal, year, volume), group in issues.items():
        if not all(re.fullmatch(r"[1-9][0-9]{0,2}", n) for n in group):
            continue
        nums = sorted(map(int, group))
        for lo, hi in zip(nums, nums[1:]):
            if hi != lo + 2:
                continue
            left, right = group[str(lo)], group[str(hi)]
            if any(len({a for _, a in side}) < 2 or len({d for d, _ in side}) != 1
                   for side in (left, right)) or left[0][0] >= right[0][0]:
                continue
            warnings.add(f"#13 inspect journal={journal} year={year} volume={volume} "
                         f"issue={lo+1} between {left[0][1]} and {right[0][1]}")

    routes = defaultdict(set)
    for channel in ("official", "kpla", "jams", "pdf", "kci", "kciPreview"):
        for article, item in sources[channel].items():
            if article not in ids:
                warnings.add(f"#14 {channel} outside snapshot {article}")
            if channel == "official" and item[0] in ("moleg", "kicj", "knu", "inha", "kyobo", "gnu"):
                routes[channel, tuple(item)].add(article)
            elif channel == "jams":
                routes[channel, tuple(item[:5])].add(article)
            elif channel == "kpla":
                routes[channel, item].add(article)
            # Whole issues can be shared. Journal PDF links embed the article ID.
    for (kind, _), papers in routes.items():
        if len(papers) > 1:
            warnings.add("#14 shared article route " + kind + " " + " ".join(sorted(papers)))
    missing = {a for a, day in sources["kciPreview"].items()
               if a in ids and day >= sources["kci"].get(a, "")
               and not any(a in sources[k] for k in ("official", "kpla", "jams", "pdf"))}
    return len(ids), Counter(kind for kind, _ in keys), sorted(warnings), sorted(missing)


if __name__ == "__main__":
    public = Path(__file__).resolve().parents[1] / "1502"
    sources = json.loads((public / "kci/sources.json").read_text(encoding="utf-8"))
    count, keys, warnings, missing = audit(rows_from(public / "kciq/m"), sources)
    if not count:
        raise ValueError("Empty public catalogue")
    print(f"#12 articles={count} distinct DOI={keys['DOI']} OAI={keys['OAI']}")
    print("#13 bracketed gaps are review candidates, not confirmed missing issues")
    print(f"#14 previews without a recorded alternate route={len(missing)} "
          f"(availability unverified) sample={' '.join(missing[-3:])}")
    print(f"Advisories={len(warnings)}")
    for item in warnings:
        print(item)
