"""Offline check of public home pages and RIS/BibTeX exports (Python 3 + lxml; without lxml it is skipped).

Optional --metadata DIR checks saved public landing pages named <RIS-ID>.html.
An absent page, missing metadata or differing title needs review, never a
"dead link" diagnosis. No network requests, data uploads or source changes.
"""
import argparse
import json
import re
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

try:
    from lxml import html
except ImportError:
    print("skipped: no lxml here")
    raise SystemExit

ROOT = Path(__file__).resolve().parents[1]


def check(condition, label):
    if not condition:
        raise ValueError(label)


def text(element):
    return " ".join(element.text_content().replace("\xad", "").replace("\u200b", "").split())


def records():
    # Both files are the site's own plain-text exports, not arbitrary RIS/BibTeX.
    ris = (ROOT / "publications.ris").read_text(encoding="utf-8").strip()
    bib = (ROOT / "publications.bib").read_text(encoding="utf-8")
    chunks = re.findall(r"@article\{([^,]+),\n(.*?)\n\}", bib, re.S)
    check(chunks and len(dict(chunks)) == len(chunks), "empty or duplicate BibTeX ID")
    data = {}
    for chunk in re.split(r"\n\s*\n", ris):
        fields = defaultdict(list)
        for line in chunk.splitlines():
            key, value = line.split("  -", 1)
            fields[key].append(value.strip())
        r = {k: v[0] for k, v in fields.items()}
        tag = r["ID"]
        check(re.fullmatch(r"[a-zA-Z0-9_-]+", tag) and tag not in data, "invalid or duplicate RIS ID")
        check(all(len(v) == 1 for k, v in fields.items() if k != "AU"), tag + " duplicate RIS field")
        check(r["TY"] == "JOUR" and "ER" in r, tag + " incomplete RIS")
        when = date.fromisoformat(r["DA"].replace("/", "-"))
        check(str(when.year) == r["PY"] and int(r["SP"]) <= int(r["EP"]), tag + " date or pages")
        expected = dict(author=" and ".join(fields["AU"]), title=r["TI"], journal=r["JO"],
                        year=r["PY"], month=str(when.month), date=when.isoformat(),
                        pages=r["SP"] + "--" + r["EP"], url=r["UR"])
        for key, field in (("doi", "DO"), ("volume", "VL"), ("number", "IS")):
            if field in r:
                expected[key] = r[field]
        actual = dict(re.findall(r"^  (\w+) = \{(.*)\},?$", dict(chunks).get(tag, ""), re.M))
        check(actual == expected, tag + " RIS / BibTeX " +
              ", ".join(k for k in expected.keys() | actual.keys() if actual.get(k) != expected.get(k)))
        r["AU"] = fields["AU"]
        data[tag] = r
    check(len(data) == len(chunks), "different export counts")
    return data


def destination(r):
    u = urlsplit(r["UR"])
    query = parse_qs(u.query)
    check(u.scheme == "https" and not u.fragment, r["ID"] + " invalid destination")
    if u.netloc == "doi.org":
        # Some registered suffixes end in a period. Never trim punctuation here.
        doi = r.get("DO", "")
        check(re.fullmatch(r"10\.\d{4,9}/\S+", doi) and u.path == "/" + doi and not u.query,
              r["ID"] + " DOI mismatch")
        return "doi", doi.lower()
    if u.netloc == "www.kci.go.kr" and u.path == "/kciportal/landing/article.kci":
        field, pattern = "arti_id", r"ART\d{9}"
    elif u.netloc == "www.riss.kr" and u.path == "/search/detail/DetailView.do":
        field, pattern = "control_no", r"[a-fA-F0-9]{32}"
    else:
        raise ValueError(r["ID"] + " destination requires review")
    check(len(query.get(field, [])) == 1 and re.fullmatch(pattern, query[field][0]),
          r["ID"] + " missing or invalid " + field)
    return field, query[field][0]


def shortened(shown, title):
    """The page may leave letters out of a title, never add or change any."""
    rest = iter(re.sub(r"\s", "", title))
    return all(c in rest for c in re.sub(r"\s", "", shown))


def check_page(path, data):
    doc = html.fromstring(path.read_text(encoding="utf-8"))
    views = [doc.get_element_by_id(k).xpath('.//li[@class="pub"]') for k in ("view-ko", "view-en")]
    check(all(len(rows) == len(data) for rows in views), str(path) + " article count")
    previous = date.max
    titles = []
    for (tag, r), ko, en in zip(data.items(), *views):
        label = f"{path.relative_to(ROOT)} {tag} "
        when = date.fromisoformat(r["DA"].replace("/", "-"))
        check(when <= previous, label + "out of order")
        previous = when
        check(shortened(text(ko.find(".//h3")), r["TI"]), label + "title")
        check(ko.xpath(".//h3/a/@href") == [r["UR"]], label + "destination")
        check(text(ko.find('.//span[@class="jr"]')) == r["JO"], label + "journal")
        check(en.get("id") == "en-" + ko.get("id"), label + "not the same paper in English")
        title = text(en.find(".//h3"))
        check(title and title not in titles, label + "English title")
        titles.append(title)
        for row in (ko, en):
            stamp = text(row.find('.//span[@class="when"]'))
            fmt = "%Y. %m. %d." if row is ko else "%b %d, %Y"
            check(datetime.strptime(stamp, fmt).date() == when, label + "date")
            check(re.findall(r"\d+", text(row.find('.//span[@class="vp"]'))) == [r[k] for k in ("VL", "IS", "SP", "EP") if k in r],
                  label + "volume, issue or pages")
            authors, _, part = text(row.find('.//span[@class="ab"]//span[@class="vh"]')).rstrip(",").partition("; ")
            check(part in ("", "안요환" if row is ko else "Yohan Ahn"), label + "whose part it is")
            if row is ko:
                check(authors.split("·") == r["AU"], label + "author order")
            else:
                names = re.split(r", | & ", authors)
                check(len(names) == len(r["AU"]) and names[r["AU"].index("안요환")] == "Yohan Ahn",
                      label + "English author count or position")
    return titles


def check_downloads(data, write=False):
    items = []
    for key, r in data.items():
        # Literal names retain the original Hangul order across citation styles.
        item = {"id": key, "type": "article-journal", "title": r["TI"],
                "author": [{"literal": name} for name in r["AU"]],
                "container-title": r["JO"],
                "issued": {"date-parts": [[int(n) for n in r["DA"].split("/")]]},
                "page": r["SP"] + "-" + r["EP"], "URL": r["UR"]}
        for field, tag in (("DOI","DO"),("volume","VL"),("issue","IS")):
            if r.get(tag):
                item[field] = r[tag]
        items.append(item)
    csl = ROOT / "publications.csl.json"
    if write:
        csl.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    check(json.loads(csl.read_bytes()) == items, "CSL-JSON export differs from RIS")

    # The live public Person metadata is the only source for the contact card.
    people = []
    for entry in ("index.html", "ko/index.html"):
        doc = html.fromstring((ROOT / entry).read_text(encoding="utf-8"))
        people.append(next(obj for obj in map(json.loads,doc.xpath('//script[@type="application/ld+json"]/text()'))
                           if obj.get("@type") == "Person"))
    name, alt, address, url = info = tuple(people[0][k] for k in ("name","alternateName","email","url"))
    check(tuple(people[1][k] for k in ("name","alternateName","email","url")) == info, "contact differs by locale")
    check(name == "안요환" and alt == "Yohan Ahn" and url == "https://0128.kr/" and
          re.fullmatch(r"mailto:[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+", address), "review public contact")
    lines = ["BEGIN:VCARD", "VERSION:3.0", "N:안;요환;;;", "FN:" + name, "NICKNAME:" + alt,
             "EMAIL;TYPE=INTERNET:" + address[7:], "URL:" + url, "END:VCARD", ""]
    body = "\r\n".join(lines).encode("utf-8")
    vcf = ROOT / "contact.vcf"
    if write:
        vcf.write_bytes(body)
    check(vcf.read_bytes() == body, "vCard differs from public person metadata")


def metadata(folder, data, titles):
    def normal(value):
        return re.sub(r"[\W_]", "", value).casefold()
    matched = 0
    for (tag, r), en in zip(data.items(), titles):
        page = folder / (tag + ".html")
        if not page.is_file():
            continue
        markup = page.read_bytes()
        if not markup.strip():
            print(tag, "empty capture, unverified")
            continue
        doc = html.fromstring(markup.decode("utf-8-sig", errors="replace"))
        values = {normal(t) for t in doc.xpath('//meta[@name="citation_title" or @property="og:title"]/@content')}
        identifiers = {v.lower().removeprefix("https://doi.org/") for v in
                       doc.xpath('//meta[@name="citation_doi"]/@content')}
        if not values.intersection({normal(r["TI"]), normal(en)}):
            print(tag, "review title or missing metadata")
        elif identifiers and r.get("DO") and identifiers != {r["DO"].lower()}:
            print(tag, "review landing DOI")
        else:
            matched += 1
    print(f"Captured landing title matched={matched}, unverified={len(data)-matched}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--metadata", type=Path)
    parser.add_argument("--write-downloads", action="store_true", help="rebuild only CSL-JSON and vCard")
    args = parser.parse_args()
    data = records()
    check(len({destination(r) for r in data.values()}) == len(data), "duplicate destination")
    titles = check_page(ROOT / "index.html", data)
    check(titles == check_page(ROOT / "ko/index.html", data), "English titles differ across entry points")
    check_downloads(data, args.write_downloads)
    print(f"Offline OK: {len(data)} publications, both languages, RIS, BibTeX, CSL-JSON, vCard and identifier routes")
    if args.metadata:
        metadata(args.metadata, data, titles)
    else:
        print("External landing pages not inspected.")
