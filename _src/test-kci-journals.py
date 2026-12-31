import datetime, io, json, sys, tempfile, unittest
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

    def test_an_answer_cut_short_or_broken_never_replaces_what_was_known(self):
        head, title, *_, url, _ = rec(1, '000001').splitlines()
        whole, cut = rec(1, '000001').encode(), (head + url + title).encode()   # (its publisher and site had not come yet)
        broken = whole.replace('법학'.encode(), '법학'.encode()[:-1])
        for bad in (cut, broken):
            with tempfile.TemporaryDirectory() as d, patch.object(k, 'GAP', 1), patch.object(k.time, 'sleep'), \
                 patch.object(k.kci_oai.urllib.request, 'urlopen', side_effect=map(io.BytesIO, (bad, whole, MISSING.encode()))):
                k.main(d, datetime.date(2026, 12, 20))
                data = json.loads((Path(d) / 'journals.json').read_text())
                self.assertEqual((data['sere'], data['done']), (k.record(rec(1, '000001'), 1), '2026-12-20'))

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
             patch.object(k, 'ask', side_effect=lambda n: pages[1] if n == 1 else ''):   # (no answer: kci_oai.ask)
            k.main(d, datetime.date(2026, 12, 20))
            data = json.loads((Path(d) / 'journals.json').read_text())
            self.assertEqual((data['n'], 'done' in data), (2, False))

    def test_one_journal_not_given_does_not_hold_the_others_back(self):
        # (numbers written in a way not known here, B00167 and A00167, one after the other, kept every journal after them out until
        # somebody looked)
        pages = {1: rec(1, '000001'), 2: rec(2, 'new-way'), 3: rec(3, 'new-way'), 4: '', 5: rec(5, '000005'), 6: '', 7: '', 8: rec(8, '000008')}
        with tempfile.TemporaryDirectory() as d, patch.object(k, 'GAP', 3), patch.object(k.time, 'sleep'), \
             patch.object(k, 'ask', side_effect=lambda n: pages.get(n, MISSING)) as ask:
            def night():
                ask.reset_mock()
                k.main(d, datetime.date(2026, 12, 20))
                data = json.loads((Path(d) / 'journals.json').read_text())
                return [c.args[0] for c in ask.call_args_list], sorted(data['sere']), data['n'], 'done' in data
            self.assertEqual(night(), ([1, 2, 3, 4, 5, 6, 7], ['000001', '000005'], 6, False))   # (two running: KCI does not answer)
            pages.update({6: rec(6, '000006'), 7: rec(7, '000007')})
            self.assertEqual(night(), ([6, 7, 8, 9, 10, 11], ['000001', '000005', '000006', '000007', '000008'], 9, True))

if __name__ == '__main__':
    unittest.main()
