"""What the night asks of the societies' and publishers' sites, and what it keeps. No live connections."""
import datetime
import json
from pathlib import Path
import sys
import tempfile
import unittest
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).parent/'site'/'shelf'/'_tools'))
from kci_sources import BOARDS, refresh

DAY = datetime.date(2026, 12, 15)


class SocietyTests(unittest.TestCase):
    def test_kci_and_its_societies_pages_are_not_read_and_what_was_found_there_stays(self):
        paper = lambda n, j, p, **o: dict(dict(id=f'ART{n:09d}', j=j, p=p, t=f'가상 논문 {n}', a=['홍길동'], y='2026', m='06', v='32', i='2', fp='9', lp='48', open=False), **o)
        docs = [paper(1, '헌법학연구', '한국헌법학회'), paper(2, '공법연구', '한국공법학회'), paper(3, '토지공법연구', '한국토지공법학회'),
                paper(4, '법제', '법제처', v='', i='7'), paper(5, '형사법연구', '한국형사법학회')]
        found = dict(jams={docs[0]['id']: ['k-cla', 'INS000000900', 'SJ0000000001', 'SER000000003', '2', '']}, pdf={},
                     kci={docs[1]['id']: '2026-10-01'}, kciPreview={docs[4]['id']: '2026-10-01'}, kpla={'ART000000009': '12345678'})
        with tempfile.TemporaryDirectory() as folder:
            index = Path(folder, 'sources.json')
            index.write_text(json.dumps(found))
            Path(folder, 'issues.json').write_text(json.dumps([dict(j=d['j'], sere='SER000000011', vol='VOL000000022', ids=[d['id']]) for d in docs]))
            asked = []
            def get(url, size, data=None):
                asked.append(urlsplit(url).hostname)
                return b''
            for days in (0, 0, 30):   # (asked once a day)
                refresh(folder, docs, get, DAY+datetime.timedelta(days=days))
            self.assertEqual(sorted(asked), sorted(['www.kpla.or.kr', 'www.moleg.go.kr', *(urlsplit(x).hostname for x in BOARDS.values())]*2))
            state = json.loads(index.read_text())
            self.assertEqual({k: state[k] for k in found}, found)


if __name__ == '__main__':
    unittest.main()
