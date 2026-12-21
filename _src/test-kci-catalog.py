"""Checks for the reviewed KCI law export. No XLS reader or network on CI."""
from pathlib import Path
import json
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
from kci_index import annual_fingerprint, apply_catalog


class ExportTests(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.folder = Path(root.name)
        self.row = dict(j='법학논총', p='법학연구소', y='2025', v='42', i='1',
                        t='자료 대조', a=['김연구'], fp='1', lp='12')
        self.aid = 'ART000000001'
        self.entry = [annual_fingerprint(self.row), self.aid, {'sere':'001798'}]
        (self.folder / 'annual.jsonl').write_text(json.dumps(self.entry))
        for name in ('1974-2012','2013-2017','2018-2024','2025-2026'):
            (self.folder / (name + '.jsonl')).write_text('')
        self.new = self.folder / '2025-2026.jsonl'

    def test_exact_annual_record_only(self):
        for field in self.row:
            row = dict(self.row)
            row[field] = ['김다른'] if field == 'a' else row[field] + 'x'
            apply_catalog([row], self.folder)
            self.assertNotIn('id', row)
        docs = [dict(self.row), dict(self.row)]
        apply_catalog(docs, self.folder)
        self.assertTrue(all('id' not in row for row in docs))
        docs = [dict(self.row, ab='주제어: 자료')]
        apply_catalog(docs, self.folder)
        self.assertEqual(docs[0], dict(self.row, ab='주제어: 자료', id=self.aid,
                                       p='한양대학교 법학연구소', sere='001798'))

    def test_prior_records_win_and_no_access_assumption(self):
        self.new.write_text(json.dumps(dict(self.row, id='ART000000002', t='새로운 자료')))
        docs = [dict(self.row, id=self.aid, open=True)]
        apply_catalog(docs, self.folder)
        apply_catalog(docs, self.folder)
        self.assertEqual(len(docs), 2)
        self.assertTrue(docs[0]['open'])
        self.assertNotIn('open', docs[1])
        self.assertNotIn('m', docs[1])

    def test_duplicate_ids_and_unreviewed_fields_fail(self):
        for row in [dict(self.row, id=self.aid), dict(self.row, id='ART000000002', open=False)]:
            self.new.write_text(json.dumps(row))
            with self.assertRaises(ValueError):
                apply_catalog([], self.folder)


if __name__ == '__main__':
    unittest.main()
