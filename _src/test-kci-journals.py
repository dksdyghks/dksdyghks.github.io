import datetime, json, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).parent / 'site/shelf/_tools'))
import kci_journals as k

def rec(n, sere, title='법학연구', en='Inha Law Review', pub='법학연구소', site='https://ils.inha.ac.kr/'):
    return f'''<OAI-PMH><GetRecord><record><header><identifier>oai:kci.go.kr:JOUR/{n}</identifier></header><metadata><oai_dc:dc>
    <dc:title lang="original">{title}</dc:title><dc:title lang="english">{en}</dc:title><dc:subject>법학</dc:subject>
    <dc:publisher>{pub}</dc:publisher><dc:source>{site}</dc:source>
    <dc:url>https://www.kci.go.kr/kciportal/po/search/poCitaView.kci?sereId={sere}&amp;from=sereDetail</dc:url>
    </oai_dc:dc></metadata></record></GetRecord></OAI-PMH>'''
MISSING = '<OAI-PMH><error code="idDoesNotExist">no</error></OAI-PMH>'

class Journals(unittest.TestCase):
    def test_record(self):
        self.assertEqual(k.record(rec(7, '001866'), 7), {'001866': {'j': '법학연구', 'en': 'Inha Law Review', 'p': '법학연구소',
            'f': '법학', 'site': 'https://ils.inha.ac.kr/', 'oai': 7}})
        self.assertEqual(k.record(rec(8, 'SER000013737', en='법학연구', site='javascript:x'), 8)['SER000013737'],
                         {'j': '법학연구', 'p': '법학연구소', 'f': '법학', 'oai': 8})
        self.assertEqual(list(k.record(rec(169, 'B00167'), 169)), ['B00167'])   # (a journal of before 2000)
        self.assertIsNone(k.record(MISSING, 9))
        for bad in ['<OAI-PMH><error code="badArgument"/></OAI-PMH>', rec(1, 'x12'), rec(1, '001866', title='')]:
            with self.assertRaises(ValueError):
                k.record(bad, 1)

    def test_resume_and_end(self):
        pages = {1: rec(1, '000001'), 2: rec(2, '000002'), 4: rec(4, '000004')}
        with tempfile.TemporaryDirectory() as d, patch.object(k, 'GAP', 3), patch.object(k.time, 'sleep'), \
             patch.object(k, 'ask', side_effect=lambda n: pages.get(n, MISSING)):
            day = datetime.date(2026, 12, 20)
            k.main(d, day)
            data = json.loads((Path(d) / 'journals.json').read_text())
            self.assertEqual(sorted(data['sere']), ['000001', '000002', '000004'])
            self.assertEqual((data['done'], data['n']), ('2026-12-20', 5))
            with patch.object(k, 'ask', side_effect=AssertionError):
                k.main(d, day + datetime.timedelta(days=30))
        with tempfile.TemporaryDirectory() as d, patch.object(k.time, 'sleep'), \
             patch.object(k, 'ask', side_effect=lambda n: pages[1] if n == 1 else (_ for _ in ()).throw(OSError('busy'))):
            k.main(d, datetime.date(2026, 12, 20))
            data = json.loads((Path(d) / 'journals.json').read_text())
            self.assertEqual((data['n'], 'done' in data), (2, False))

if __name__ == '__main__':
    unittest.main()
