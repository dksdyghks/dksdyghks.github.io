"""Offline advisory checks for the public catalogue. No crawling or writes.
Run python3 _src/check-public-coverage.py. Journal numbers are snapshot-local.
"""
import argparse
import base64
import json
import re
from collections import Counter, defaultdict
from pathlib import Path


def rows_from(folder, stats=None):
    blocks = sorted(folder.glob("[0-9]*.tsv"), key=lambda path: int(path.stem))
    if not blocks:
        raise ValueError("No public catalogue blocks")
    for block in blocks:
        with block.open(encoding="utf-8") as stream:
            for line_number, line in enumerate(stream, 1):
                row = line.rstrip("\n").split("\t")
                if (len(row) not in (14, 15) or not row[12].strip()
                        or (row[0] and not re.fullmatch(r"ART[0-9]{9}", row[0]))
                        or (not row[0] and (row[1] or not re.fullmatch(r"[0-9]{4}00", row[3])))):
                    raise ValueError(f"Unexpected public catalogue row {block.name}:{line_number}")
                if stats is not None:
                    stats["rows"] += 1
                    stats["unidentified"] += not row[0]
                    stats["keyword_column"] += len(row) == 15 and bool(row[14].strip())
                yield row


def verify_bundles(root):
    """Validate both representations and row offsets without network access."""
    def read(path):
        return json.loads(path.read_text(encoding="utf-8"))

    fast = root / "fast"
    meta = read(root / "v.json")
    release = read(fast / "v.json")
    if not meta.get("v") or any(release.get(k) != v for k, v in meta.items()):
        raise ValueError("Manifest mismatch")

    def bundle(name):
        obj = read(fast / (name + ".json"))
        if obj["v"] != meta["v"]:
            raise ValueError("Wrong version in " + name)
        return obj["data"]

    def compare(path, data):
        if (root / path).read_bytes() != data:
            raise ValueError("Bundle mismatch " + path)
        return len(data)

    size = compare("f.bin", base64.b64decode(bundle("fields"), validate=True))
    if size != 7 * meta["n"]:
        raise ValueError("Wrong field count")
    articles = {}
    for start in range(0, meta["n"], meta["block"]):
        block = start // meta["block"]
        data = bundle(f"m{block}")
        size += compare(f"m/{block}.tsv", data.encode("utf-8"))
        lines = data.removesuffix("\n").split("\n")
        if len(lines) != min(meta["block"], meta["n"] - start):
            raise ValueError(f"Wrong row count in m{block}")
        for i, line in enumerate(lines, start):
            article = line.partition("\t")[0]
            if article:
                if article in articles:
                    raise ValueError("Repeated article " + article)
                articles[article] = i
    if articles != bundle("articles"):
        raise ValueError("Article offsets disagree")
    group = release["group"]
    if group not in (1, 2, 8):
        raise ValueError("Unexpected shard group")
    for start in range(0, meta["shards"], group):
        pack = bundle(f"p{start // group}")
        for i in range(start, min(start + group, meta["shards"])):
            size += compare(f"p/{i}.bin", base64.b64decode(pack[str(i)], validate=True))
    if release.get("refs"):
        bundle("refs")
    return size


def audit(rows, sources):
    ids = set()
    signatures = {}
    annual_issues = set()
    keys = defaultdict(set)
    issues = defaultdict(lambda: defaultdict(list))
    warnings = set()
    for row in rows:
        article, oai, journal, date, volume, number = row[:6]
        if not article:
            annual_issues.add((journal, date[:4], volume, number))
            continue  # annual-only rows have no stable ID for cross-source checks
        if article in ids:
            warnings.add("#12 repeated article " + article)
        ids.add(article)
        if oai.isdigit():
            keys["OAI", oai].add(article)
        # A terminal dot may be part of a registered DOI. Do not strip it.
        doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", row[10].strip().lower())
        if re.fullmatch(r"10\.[0-9]{4,9}/\S+", doi):
            keys["DOI", doi].add(article)
            # Even an exact collision is advisory. Never redirect an ID or its PDF.
            signatures[article] = (journal, date, volume, number, *row[6:8], row[11], row[12])
        if journal.isdigit() and volume.isdigit() and re.fullmatch(r"[0-9]{4}(?:0[1-9]|1[0-2])", date):
            issues[journal, date[:4], volume][number].append((date, article))

    for (kind, _), papers in keys.items():
        if len(papers) > 1:
            detail = ""
            if kind == "DOI":
                fields = {signatures[aid] for aid in papers}
                if len(fields) == 1 and all(next(iter(fields))[4:]):
                    detail = " (matching citation fields)"
            warnings.add("#12 shared " + kind + " " + " ".join(sorted(papers)) + detail)

    # Only bracketed single gaps, not speculative leading/trailing issues.
    # Supplements, combined issues and isolated article imports are ambiguous.
    for (journal, year, volume), group in issues.items():
        if not all(re.fullmatch(r"[1-9][0-9]{0,2}", n) for n in group):
            continue
        nums = sorted(map(int, group))
        for lo, hi in zip(nums, nums[1:]):
            if hi != lo + 2 or (journal, year, volume, str(lo + 1)) in annual_issues:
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
    parser = argparse.ArgumentParser()
    parser.add_argument("--index", type=Path, default=public / "kciq")
    root = parser.parse_args().index
    size = verify_bundles(root)
    stats = Counter()
    count, keys, warnings, missing = audit(rows_from(root / "m", stats), sources)
    if stats["rows"] != json.loads((root / "v.json").read_text())["n"]:
        raise ValueError("Unexpected total row count")
    print(f"rows={stats['rows']} unidentified={stats['unidentified']} "
          f"keyword_column={stats['keyword_column']} verified_raw_bytes={size}")
    if not count:
        raise ValueError("Empty public catalogue")
    print(f"#12 articles={count} distinct DOI={keys['DOI']} OAI={keys['OAI']}")
    print("#13 bracketed gaps are review candidates, not confirmed missing issues")
    print(f"#14 previews without a recorded alternate route={len(missing)} "
          f"(availability unverified) sample={' '.join(missing[-3:])}")
    print(f"Advisories={len(warnings)}")
    for item in warnings:
        print(item)
