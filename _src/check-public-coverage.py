"""Offline advisory checks for the public catalogue. No crawling or writes.
Run python3 _src/check-public-coverage.py. Journal numbers are snapshot-local.
"""
import argparse
import gzip
import hashlib
import json
import re
import struct
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path


def rows_from(folder):
    blocks = sorted(folder.glob("[0-9]*.tsv"), key=lambda path: int(path.stem))
    if not blocks:
        raise ValueError("No public catalogue blocks")
    for block in blocks:
        for line_number, line in enumerate(block.read_text(encoding="utf-8").split("\n")[:-1], 1):
            row = line.split("\t")
            if (len(row) not in (14, 15) or not row[12].strip()
                    or (row[0] and not re.fullmatch(r"ART[0-9]{9}", row[0]))
                    or (not row[0] and (row[1] or not re.fullmatch(r"[0-9]{4}(?:0[0-9]|1[0-2])", row[3])))):
                raise ValueError(f"Unexpected public catalogue row {block.name}:{line_number}")
            yield row


def varints(data):
    out, x, shift = [], 0, 0
    for byte in data:
        x |= (byte & 127) << shift
        shift += 7
        if byte < 128:
            out.append(x)
            x = shift = 0
    return out


def extra_files(files, base):
    """x/ (what the word index cannot answer) against the rows it was made of."""
    names = defaultdict(set)
    for name in files:
        m = re.fullmatch(r"x/([a-z])([0-9]+)\.bin", name)
        if m:
            names[m[1]].add(int(m[2]))
    if not names:
        return
    if set(names) != set("hjld") or any(ks != set(range(len(ks))) for ks in names.values()):
        raise ValueError("x/ is not whole")
    dois, articles, years = set(), defaultdict(list), defaultdict(list)
    for n, row in enumerate(base):
        h = 0
        for ch in row[10].strip().lower():
            h = (h * 31 + ord(ch)) & 0xFFFFFFFF
        if h:
            dois.add((h, n))
        for no in set(re.findall(r"([0-9]{1,4})\s*조", unicodedata.normalize("NFKC", " ".join(row[12:])))):
            articles[no].append(n)
        for y in set(re.findall(r"(?<![0-9])((?:19|20)[0-9]{2})(?![0-9]|\s*(?!년)[가-힣]{1,3}\s*[0-9])", unicodedata.normalize("NFKC", row[12]))):
            years[y].append(n)
    count = len(names["d"])
    held = {pair: k for k in names["d"] for pair in struct.iter_unpack("<II", files["x/d%d.bin" % k])}
    if set(held) != dois or any(h % count != k for (h, _), k in held.items()):
        raise ValueError("x/ disagrees with the DOIs")
    if json.loads(files["x/art.json"]) != articles:
        raise ValueError("x/ disagrees with the article numbers")
    if json.loads(files["x/year.json"]) != years:
        raise ValueError("x/ disagrees with the years in the titles")
    for letter in "hjl":
        for k in names[letter]:
            data = files["x/%s%d.bin" % (letter, k)]
            (found,) = struct.unpack_from("<H", data)
            at = 2 + found * 20
            for i in range(found):
                for size, held in struct.iter_unpack("<II", data[6 + i * 20:22 + i * 20]):
                    steps = varints(data[at:at + size])
                    at += size
                    if len(steps) != held or sum(steps) >= max(len(base), 1) or 0 in steps[1:]:
                        raise ValueError("x/ names rows that are not there")
            if at != len(data):
                raise ValueError("x/ is cut short")


def standing_rows(root):
    """The papers' rows, newest first, and the bytes read: every file as the manifest has it, all in agreement."""
    meta = json.loads((root / "index.json").read_text(encoding="utf-8"))
    files = {}
    for name, want in meta["files"].items():
        files[name] = (root / name).read_bytes()
        if hashlib.sha256(files[name]).hexdigest()[:10] != want:
            raise ValueError("Not the published file " + name)
    rows = list(rows_from(root / "m"))
    if len(rows) != meta["slots"]:
        raise ValueError("Wrong row count")
    runs = varints(files["order.bin"])
    order = [n for first, count in zip(runs[::2], runs[1::2]) for n in range(first, first + count)]
    if len(order) != meta["n"] or len(set(order)) != len(order) or max(order) >= len(rows):
        raise ValueError("Wrong order")
    if sum(j[2] for j in meta["journals"]) != meta["n"]:
        raise ValueError("Wrong journal counts")
    base = rows[:meta["base"]]
    if files["f.bin"] != b"".join(struct.pack("<HHHB", int(r[2]), int(r[3][:4] or 0) * 13 + int(r[3][4:] or 0),
                                              min(int(r[9] or 0), 65535), int(r[8])) for r in base):
        raise ValueError("f.bin disagrees with the rows")
    if "fz.bin" in files and gzip.decompress(files["fz.bin"]) != b"".join(bytes(b for at in range(o, len(files["f.bin"]), 7) for b in files["f.bin"][at:at + size]) for o, size in ((0, 2), (2, 2), (4, 2), (6, 1))):
        raise ValueError("fz.bin disagrees with f.bin")
    if files["ids.bin"] != struct.pack("<%dI" % len(base), *(int(r[0][3:] or 0) for r in base)):
        raise ValueError("ids.bin disagrees with the rows")
    extra_files(files, base)
    standing = [rows[n] for n in order]
    listed = [r[0] for r in standing if r[0]]
    ids = set(listed)
    if len(listed) != len(ids):
        raise ValueError("Repeated article")
    if any(old in ids or new not in ids for old, new in meta.get("moved", {}).items()):
        raise ValueError("A paper kept under a number that is not there")
    return standing, sum(map(len, files.values()))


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
            if channel == "official" and item[0] in ("moleg", "kicj", "knu", "inha", "kyobo", "gnu", "ks", "sila", "cudla", "ysl", "kolex", "kba", "skkuf", "skku", "konkuk", "jeju", "kalp", "kacl", "kela", "dbps", "mojlaw", "sglaw", "cbnu", "kpri", "kassl", "kapps", "kipla", "yiil", "caulaw", "wkulaw", "kcopy", "ksel", "kfl", "dflf", "jnu", "pac", "kbaf", "accesson", "unilaw", "ewha", "kaml") and tuple(item[::2]) not in (("mojlaw", "0"), ("mojlaw", "2"), ("pac", "2"), ("kba", "2")):   # (a post or a file of the whole issue is shared)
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
    rows, size = standing_rows(root)
    count, keys, warnings, missing = audit(rows, sources)
    print(f"rows={len(rows)} unidentified={sum(not r[0] for r in rows)} "
          f"keyword_column={sum(bool(r[14:] and r[14].strip()) for r in rows)} verified_raw_bytes={size}")
    if not count:
        raise ValueError("Empty public catalogue")
    print(f"#12 articles={count} distinct DOI={keys['DOI']} OAI={keys['OAI']}")
    print("#13 bracketed gaps are review candidates, not confirmed missing issues")
    print(f"#14 previews without a recorded alternate route={len(missing)} "
          f"(availability unverified) sample={' '.join(missing[-3:])}")
    print(f"Advisories={len(warnings)}")
    for item in warnings:
        print(item)
