"""The coverage check on a generated index, and on damaged ones."""
import gzip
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
standing_rows = checks['standing_rows']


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
        sources = {k: {} for k in ('kci', 'kciPreview', 'official', 'pdf', 'kpla', 'jams')}
        count, _, warnings, _ = checks['audit'](rows_from(self.root), sources)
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
        out = self.root / 'index'
        paper = dict(id='ART000000001', t='논문 제목', y='2025', m='09', j='학술지', p='발행처', doi='10.1000/a', ab='형법 제20조에 관한 글')
        for title in ('논문 제목', '고친 제목'):   # (the first row stays in the files, but no longer stands)
            (law / '2025-09.json').write_text(json.dumps([dict(paper, t=title)]))
            kci_index.main(str(self.root), str(out))
        rows, size = standing_rows(out)
        self.assertEqual([r[12] for r in rows], ['고친 제목'])
        self.assertGreater(size, 7)
        manifest = json.loads((out / 'index.json').read_text())
        for name, bad, error in (
                ('m/0.tsv', b'', 'Not the published file m/0.tsv'),
                ('ids.bin', bytes(4), 'ids.bin disagrees'),
                ('f.bin', bytes(7), 'f.bin disagrees'),
                ('fz.bin', gzip.compress(bytes(7)), 'fz.bin disagrees'),
                ('order.bin', bytes([1, 2]), 'Wrong order'),
                ('x/art.json', b'{}', 'article numbers'),
                ('x/year.json', b'{"1987":[0]}', 'years in the titles'),
                ('x/d0.bin', bytes(8), 'the DOIs')):
            original = (out / name).read_bytes()
            (out / name).write_bytes(bad)
            if error.startswith('Not'):
                files = manifest['files']
            else:   # (even when the manifest was made of the wrong bytes)
                files = dict(manifest['files'], **{name: kci_index.digest(bad)})
            (out / 'index.json').write_text(json.dumps(dict(manifest, files=files)))
            with self.assertRaisesRegex(ValueError, error):
                standing_rows(out)
            (out / name).write_bytes(original)
        (out / 'index.json').write_text(json.dumps(dict(manifest, moved={'ART000000009': 'ART000000008'})))
        with self.assertRaisesRegex(ValueError, 'a number that is not there'):
            standing_rows(out)
        missing = {k: v for k, v in manifest['files'].items() if k != 'x/h3.bin'}
        (out / 'index.json').write_text(json.dumps(dict(manifest, files=missing)))
        with self.assertRaisesRegex(ValueError, 'x/ is not whole'):
            standing_rows(out)


if __name__ == '__main__':
    unittest.main()
