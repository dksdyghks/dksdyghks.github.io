"""Use a generated fixture so both index formats must still agree."""
import json
from pathlib import Path
import runpy
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'site/shelf/_tools'))
import kci_index

checks = runpy.run_path(str(HERE / 'check-public-coverage.py'))
rows_from = checks['rows_from']
verify = checks['verify_bundles']


class CatalogueChecks(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.root = Path(work.name)
        self.block = self.root / '0.tsv'
        self.row = ['ART000000001', '50', '1', '202509', '1', '2', '1', '25',
                    '0', '', '', '저자', '논문 제목', '']

    def test_annual_and_keyword_rows(self):
        annual = ['', '', '1', '202500'] + self.row[4:]
        lines = [self.row, annual, annual, ['ART000000002', '51'] + self.row[2:] + ['선거']]
        self.block.write_text(''.join('\t'.join(row) + '\n' for row in lines))
        stats = checks['Counter']()
        sources = {k: {} for k in ('kci', 'kciPreview', 'official', 'pdf', 'kpla', 'jams')}
        count, _, warnings, _ = checks['audit'](rows_from(self.root, stats), sources)
        self.assertEqual(stats, dict(rows=4, unidentified=2, keyword_column=1))
        self.assertEqual((count, warnings), (2, []))

    def test_shared_doi_is_not_a_license_to_merge(self):
        sources = {k: {} for k in ('kci', 'kciPreview', 'official', 'pdf', 'kpla', 'jams')}
        self.row[10] = '10.1000/example'
        other = ['ART000000002', '51'] + self.row[2:]
        for title, same in [('논문 제목', True), ('별도 논문', False)]:
            other[12] = title
            count, _, warnings, _ = checks['audit']([self.row, other], sources)
            self.assertEqual((count, len(warnings)), (2, 1))
            self.assertEqual('matching citation fields' in warnings[0], same)

    def test_annual_issue_suppresses_false_gap(self):
        sources = {k: {} for k in ('kci', 'kciPreview', 'official', 'pdf', 'kpla', 'jams')}
        rows = [[f'ART{i:09d}', '', '1', '20250' + issue, '1', issue] + self.row[6:]
                for i, issue in enumerate('1133')]
        self.assertEqual(len(checks['audit'](rows, sources)[2]), 1)
        rows.append(['', '', '1', '202500'] + self.row[4:])
        self.assertEqual(checks['audit'](rows, sources)[2], [])

    def test_corrupt_rows(self):
        for bad in [self.row[:-1], self.row + ['a', 'b'], [''] + self.row[1:],
                    ['Bad'] + self.row[1:], self.row[:12] + ['', '']]:
            with self.subTest(row=bad):
                self.block.write_text('\t'.join(bad) + '\n')
                with self.assertRaisesRegex(ValueError, '0.tsv:1'):
                    list(rows_from(self.root))

    def test_release_files(self):
        law = self.root / 'law'
        law.mkdir()
        paper = dict(id='ART000000001', t='논문 제목', y='2025', m='09', j='학술지', p='발행처')
        (law / '2025-09.json').write_text(json.dumps([paper]))
        out = self.root / 'index'
        kci_index.main(str(self.root), str(out))
        self.assertGreater(verify(out), 7)
        for filename, key, bad, error in (
                ('m0', 'v', 'other', 'Wrong version'),
                ('articles', 'data', {'ART000000001': 1}, 'offsets'),
                ('fields', 'data', 'AA==', 'f.bin'),
                ('p0', 'data', {'0': 'AA=='}, 'p/0.bin')):
            path = out / 'fast' / (filename + '.json')
            original = path.read_text()
            path.write_text(json.dumps({**json.loads(original), key: bad}))
            with self.assertRaisesRegex(ValueError, error):
                verify(out)
            path.write_text(original)


if __name__ == '__main__':
    unittest.main()
