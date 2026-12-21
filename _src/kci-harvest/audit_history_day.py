"""Verify the one failed 2019-05-12 batch against KCI's public Dublin Core list.

Only this independently checked, non-law issue series is supported. Never
convert a Dublin Core record into an article or guess access from identifiers.
Run without arguments for a read-only audit. With --out DIR the verified result
can be passed to kci_sweep.py merge using a fresh scratch directory.
"""
import argparse
import hashlib
from pathlib import Path
import re
import sys
import time
import xml.etree.ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'site/shelf/_tools'))
import kci_oai as o

DAY = '2019-05-12'
FIRST, LAST = 500956, 501159
COUNT = LAST - FIRST + 1


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def single(root, name):
    values = o.nodes(root, name)
    require(len(values) == 1, 'missing or ambiguous ' + name)
    return values[0]


def verify(fetch, pause):
    require('백제연구' not in o.ALSO and not o.LAWISH.search('백제연구'), 'scope changed')
    params = dict(verb='ListRecords', metadataPrefix='oai_dc', set='ARTI',
                  **{'from': DAY, 'until': DAY})
    ids, tokens = set(), set()
    digest = hashlib.sha256()
    for size in (100, 100, 4):
        xml = fetch(params)
        require(xml, 'empty OAI response')
        root = ET.fromstring(xml)
        require(o.local(root) == 'OAI-PMH' and not o.nodes(root, 'error'), 'OAI error')
        listing = single(root, 'ListRecords')
        rows = o.nodes(listing, 'record')
        require(len(rows) == size, 'page length changed')
        for row in rows:
            header = single(row, 'header')
            require(not header.get('status') and o.text(single(header, 'datestamp')) == DAY,
                    'inactive or wrong date')
            oid = o.text(single(header, 'identifier'))
            require(oid == f'oai:kci.go.kr:ARTI/{FIRST + len(ids)}', 'unexpected OAI identifier')
            dc = single(single(row, 'metadata'), 'dc')
            require(o.tag(dc, 'title') and o.text(single(dc, 'subject')) == '역사학',
                    'missing title or unexpected subject')
            values = [o.text(x) for x in o.nodes(dc, 'identifier')]
            require(values and values[0].startswith('백제연구,') and
                    o.text(single(dc, 'publisher')) == '백제연구소', 'unexpected journal or publisher')
            articles = [v for v in values if re.fullmatch(r'ART[0-9]+', v)]
            require(len(articles) == 1 and articles[0] not in ids, 'invalid or duplicate article ID')
            ids.add(articles[0])
            digest.update(f'{oid} {articles[0]}\n'.encode('ascii'))
        cont = o.nodes(listing, 'resumptionToken')
        require(len(cont) <= 1, 'ambiguous continuation')
        if cont:
            require(cont[0].get('completeListSize', str(COUNT)) == str(COUNT), 'size changed')
        token = o.text(cont[0]) if cont else ''
        if len(ids) == COUNT:
            require(not token, 'unexpected further results')
            return digest.hexdigest()
        require(token and token not in tokens, 'truncated or repeated page')
        tokens.add(token)
        pause(1.5)
        params = dict(verb='ListRecords', resumptionToken=token)
    raise ValueError('incomplete day')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path)
    out = parser.parse_args().out
    checksum = verify(o.ask, time.sleep)
    print(DAY, COUNT, '백제연구 · 역사학, law=0, sha256', checksum)
    if out:
        out.mkdir(exist_ok=False)
        (out / (DAY + '.json')).write_text('[]', encoding='utf-8')
