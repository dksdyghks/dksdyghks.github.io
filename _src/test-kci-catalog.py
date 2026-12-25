"""Checks for the reviewed KCI law export. No XLS reader or network on CI."""
from pathlib import Path
import json
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
from kci_index import annual_fingerprint, apply_catalog, apply_catalog_keywords, early_papers, row_of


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

    def test_papers_older_than_the_numbers_stand_once(self):
        kept = [dict(j='법학연구', p='(사)한빛법학연구소', y='2001', v='7', fp='9', a=['金吉東'], t='民事 論點 整理의 理論 - 判例를 중심으로'),
                dict(j='법학연구', p='은하법학연구소', y='1990', v='1', fp='1', a=['홍길동'], t='부당이득의 반환')]
        early = [dict(j='법학연구', p='사단법인 한빛법학연구소', y=y, v=v, fp=fp, a=a, t=t) for y, v, fp, a, t in [
            ('2001', '7', '20', ['김길동'], '민사 논점 정리의 이론'),       # (the same, without its subtitle)
            ('2001', '7', '20', ['이몽룡'], '민사 논점 정리의 이론'),       # (another's of that name)
            ('2001', '7', '9', ['김길동'], '론점의 정리'),             # (on the same page of the same volume)
            ('1990', '1', '1', ['홍길동'], '不當利得의 返還')]]        # (the other school's journal of that name)
        path = self.folder / 'early.jsonl'
        path.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in early), encoding='utf-8')
        self.assertEqual([(r['p'], r['t'], r['a'][0]) for r in early_papers(path, kept)],
                         [('(사)한빛법학연구소', '민사 논점 정리의 이론', '이몽룡'), ('(사)한빛법학연구소', '不當利得의 返還', '홍길동')])

    def test_an_older_paper_is_another_s_twin_by_its_pages_or_none_by_its_issue(self):
        of = lambda **o: dict(dict(j='가상법연구', p='가상법학회', y='2003', v='22', i='1', fp='179', lp='201', a=['홍길동'], t='가상 총회의 도입'), **o)
        kept = [of(id='ART000000001', a=['이몽룡'], t='가상 합병의 효력'), of(id='ART000000002', y='1992', v='', i='', t='가상국의 학교 양성법제')]
        early = [of(i='3'),                                                    # (the same page of another issue)
                 of(y='1992', v='3', i='', t='가상국의 학교 양생범제'),                    # (misread, its volume unknown to KCI: the author and both pages)
                 of(y='1992', v='3', i='', a=['성춘향'], t='가상국의 약관'),               # (another's)
                 of(y='1994', v='4ㆍ5', i='', fp='1', lp='9', t='두 권을 한 책으로', open=1), of(y='1990', v='23', i='1S', fp='1', lp='9', t='특별호의 글')]
        path = self.folder / 'early.jsonl'
        path.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in early), encoding='utf-8')
        rows = [row_of(r, 0).split('\t') for r in early_papers(path, kept)]
        self.assertEqual([(c[12], c[4], c[5], c[8]) for c in rows], [('가상 총회의 도입', '22', '3', '0'), ('가상국의 약관', '3', '', '0'),
            ('두 권을 한 책으로', '4·5', '', '1'), ('특별호의 글', '23', '', '0')])   # (neither volume 45 nor number 1)

    def test_a_paper_of_the_yearly_list_is_marked_open_where_another_site_gives_its_text(self):
        of = lambda **o: dict(dict(j='가상매체법', p='가상위원회', y='2025', v='11', i='1', fp='3', lp='20', a=['홍길동'], t='초상권의 범위'), **o)
        numbered = of(id='ART000000001', fp='21', lp='40', t='성명권의 범위', open=False)
        kept = [of(), of(fp='41', lp='60', t='음성권의 범위'), numbered]
        early = [of(open=1), of(fp='41', lp='60', t='음성권의 범위'), of(fp='21', lp='40', t='성명권의 범위', open=1)]
        path = self.folder / 'early.jsonl'
        path.write_text('\n'.join(json.dumps(r, ensure_ascii=False) for r in early), encoding='utf-8')
        self.assertEqual(early_papers(path, kept), [])   # (each is there already)
        self.assertEqual([r.get('open') for r in kept], [1, None, False])   # (the numbered one answers by its number)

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

    def test_keywords_require_id_and_unchanged_bibliography(self):
        f = self.folder / 'words.tsv'
        line = f"{self.aid}\t{annual_fingerprint(self.row)}\t헌법, 행정법\n"
        f.write_text(line)
        good = dict(self.row, id=self.aid, annual_kw='헌법', open=False)
        rows = [dict(good, **{key: 'changed'}) for key in (*self.row, 'id')]
        rows.append(dict(good, annual_kw='가' * 320))
        before = [dict(r) for r in rows]
        for _ in range(2):
            apply_catalog_keywords([good, *rows], f)
        self.assertEqual(rows, before)
        self.assertEqual(good, dict(self.row, id=self.aid, annual_kw='헌법, 행정법', open=False))
        for bad in (line + line, line.replace('헌법', 'x' * 321), line.replace(self.aid, 'broken')):
            f.write_text(bad)
            with self.assertRaises(ValueError):
                apply_catalog_keywords([good], f)

    def test_keywords_stay_when_the_kci_record_comes_in(self):
        # (the export left the author out, KCI's record names one; the reviewed row's own keywords are not KCI's to give)
        f = self.folder / 'words.tsv'
        f.write_text(f"{self.aid}\t{annual_fingerprint(dict(self.row, a=''))}\t헌법\n")
        row = dict(self.row, id=self.aid, open=True)
        apply_catalog_keywords([row], f)
        self.assertEqual(row['annual_kw'], '헌법')
        self.new.write_text(json.dumps(dict(self.row, id='ART000000002', annual_kw='행정법')))
        for change, want in (({}, '행정법'), ({'annual_kw': '민법'}, '민법'), ({'t': '다른 논문'}, None), ({'fp': '2'}, None)):
            docs = [{**self.row, 'id': 'ART000000002', 'open': True, **change}]
            apply_catalog(docs, self.folder)
            self.assertEqual((len(docs), docs[0].get('annual_kw')), (1, want))


if __name__ == '__main__':
    unittest.main()
