"""KCI's yearly list (kci_bulk.py), each law journal's list (kci_jlist.py), their papers in the word index (kci_index.py),
and the side-by-side OAI reading (kci_sweep.py) — all offline, with made-up papers."""
import contextlib, csv, gzip, io, json, os, struct, sys, tempfile, unittest
from pathlib import Path
from unittest import mock
sys.path.insert(0, str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
import kci_bulk, kci_index, kci_jlist, kci_sweep

COLS = list(kci_bulk.COLS) + ['논문명(외국어)', '학술지명(외국어)', '발행기관명(영문)', '등재구분', '해외 등재 구분', '키워드(외국어)', '키워드(영문)']


def row(**kw):
    base = {c: '' for c in COLS}
    base.update({'발행년': '2025', '데이터기준일': '2026-09-15', '권': '10', '호': '2', '시작페이지': '1', '끝페이지': '30'})
    base.update(kw)
    return base


class BulkTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.kci = os.path.join(self.tmp.name, 'kci')
        os.makedirs(os.path.join(self.kci, 'law'))
        gathered = [dict(id='ART000000001', t='이미 모은 논문', a=['갑'], j='헌법학연구', p='한국헌법학회', y='2025', m='06')]
        with open(os.path.join(self.kci, 'law', '2025-06.json'), 'w', encoding='utf-8') as fh:
            json.dump(gathered, fh, ensure_ascii=False)
        with open(os.path.join(self.kci, 'law', 'index.json'), 'w', encoding='utf-8') as fh:
            json.dump({'months': {'2025-06': 1}}, fh)
        self.csv = os.path.join(self.tmp.name, 'list.csv')
        rows = [
            row(**{'논문명(국문)': '선거운동 기간의 제한', '저자': '을', '공동저자': '병, 을', '학술지명(국문)': '공법연구',
                   '발행기관명(국문)': '한국공법학회', '주제분야': '사회과학 > 법학 > 공법 > 헌법', '키워드(국문)': '선거운동, 기간 ',
                   '국제표준연속간행물': '12250775'}),
            row(**{'논문명(국문)': '선거운동 기간의 제한', '저자': '을', '학술지명(국문)': '공법연구', '발행기관명(국문)': '한국공법학회',
                   '주제분야': '사회과학 > 법학'}),                                                         # the same paper again
            row(**{'논문명(국문)': '학교 교육과정', '저자': '정', '학술지명(국문)': '교육방법연구', '주제분야': '사회과학 > 교육학'}),  # not law
            row(**{'논문명(국문)': '정당 지지의 변화', '저자': '무', '학술지명(국문)': '선거연구', '주제분야': '사회과학 > 정치외교학'}),  # 선거연구
            row(**{'논문명(국문)': '헌법재판의 기능', '저자': '기', '키워드(국문)': '권력분립', '학술지명(국문)': '헌법학연구', '발행기관명(국문)': '한국헌법학회',
                   '주제분야': '복합학 > 학제간연구'}),                                                   # a journal already gathered
            row(**{'논문명(국문)': '이미 모은 논문', '저자': '갑', '학술지명(국문)': '헌법학연구', '발행기관명(국문)': '한국헌법학회',
                   '주제분야': '사회과학 > 법학'}),                                                     # brought by OAI already
        ]
        with open(self.csv, 'w', encoding='utf-8-sig', newline='') as fh:
            w = csv.DictWriter(fh, fieldnames=COLS)
            w.writeheader()
            w.writerows(rows)

    def tearDown(self):
        self.tmp.cleanup()

    def test_law_papers_of_the_list(self):
        kci_bulk.main(self.csv, self.kci)
        got = json.load(open(os.path.join(self.kci, 'bulk', '2025.json'), encoding='utf-8'))
        self.assertEqual(sorted(r['t'] for r in got), ['선거운동 기간의 제한', '이미 모은 논문', '정당 지지의 변화', '헌법재판의 기능'])
        first = next(r for r in got if r['t'] == '선거운동 기간의 제한')
        self.assertEqual(first['a'], ['을', '병'])
        self.assertEqual(first['sn'], '1225-0775')
        self.assertEqual(first['kw'], '선거운동, 기간')
        self.assertNotIn('id', first)
        self.assertEqual(json.load(open(os.path.join(self.kci, 'bulk', 'index.json')))['years'], {'2025': 4})

    def test_index_takes_only_what_oai_has_not_brought(self):
        kci_bulk.main(self.csv, self.kci)
        extra = kci_index.bulk_papers(self.kci, [dict(t='이미 모은 논문', y='2025')])
        self.assertEqual(len(extra), 3)
        self.assertTrue(all('id' not in r and 'm' not in r for r in extra))
        self.assertEqual(next(r for r in extra if r['t'] == '선거운동 기간의 제한')['ab'], '주제어: 선거운동, 기간')
        out = os.path.join(self.tmp.name, 'kciq')
        kci_index.main(self.kci, out)
        v = json.load(open(os.path.join(out, 'index.json'), encoding='utf-8'))
        self.assertEqual(v['n'], 4)
        # Re-running tomorrow must not create a date-only Git commit.
        path = Path(out, 'index.json')
        path.write_text(path.read_text().replace(v['built'], '2001-01-01'))
        snapshot = lambda: {p: p.read_bytes() for p in Path(out).rglob('*') if p.is_file()}
        Path(out, 'm', 'notes.txt').write_text('keep')
        before = snapshot()
        for path in before:
            os.utime(path, (1000000000, 1000000000))
        times = {p: p.stat().st_mtime_ns for p in before}
        kci_index.main(self.kci, out)
        self.assertEqual(snapshot(), before)
        self.assertEqual(times, {p: p.stat().st_mtime_ns for p in before})
        damaged = Path(out, 'p', '7.bin')
        damaged.write_text('broken')
        Path(out, 'm', '1.tsv').write_text('stale')
        kci_index.main(self.kci, out)
        self.assertEqual(snapshot(), before)
        self.assertEqual([p for p in before if p.stat().st_mtime_ns != times[p]], [damaged])
        lines = open(os.path.join(out, 'm', '0.tsv'), encoding='utf-8').read().splitlines()
        self.assertEqual(sum(1 for x in lines if x.startswith('ART')), 1)
        self.assertEqual(sorted(struct.unpack('<4I', Path(out, 'ids.bin').read_bytes())), [0, 0, 0, 1])

    def test_pages_read_through_the_api(self):
        with open(self.csv, encoding='utf-8-sig', newline='') as fh:
            data = list(csv.DictReader(fh))
        pages = os.path.join(self.tmp.name, 'pages.json')
        with open(pages, 'w', encoding='utf-8') as fh:
            json.dump([{k: x[k] for k in kci_bulk.COLS} for x in data], fh, ensure_ascii=False)
        kci_bulk.main(pages, self.kci)
        with open(os.path.join(self.kci, 'bulk', '2025.json'), encoding='utf-8') as fh:
            self.assertEqual(len(json.load(fh)), 4)
        with open(pages, 'w', encoding='utf-8') as fh:
            json.dump([{'제목': 'x'}], fh, ensure_ascii=False)
        with self.assertRaises(SystemExit):
            kci_bulk.main(pages, self.kci)

    def test_not_the_list(self):
        bad = os.path.join(self.tmp.name, 'bad.csv')
        with open(bad, 'w', encoding='utf-8') as fh:
            fh.write('a,b\n1,2\n')
        with self.assertRaises(SystemExit):
            kci_bulk.main(bad, self.kci)


def item(aid, vol, title, sere='001309', theme='', kw='', open_='N'):
    return {'ARTI_ID': aid, 'VOL_ISSE_ID': vol, 'SERE_ID': sere, 'ARTI_KOR_TITL': title, 'FIRS_PG': '1', 'FINI_PG': '20',
            'KOR_KEYW': kw, 'ORTE_YN': open_, 'KCI_THEMEID_TMPL': theme}


class JournalListTests(BulkTests):
    def test_annual_citation_needs_an_unambiguous_print_match(self):
        annual = dict(t='지방자치제와 조례의 효력', j='법학연구', p='법학연구소', a=['갑'],
                      y='2022', v='68', i='', fp='33', lp='63')
        numbered = dict(annual, id='ART000000081', fp='033', lp='063', p='전남대학교 법학연구소')
        self.assertTrue(kci_index.same_printed_work(annual, numbered))
        spaced = dict(annual, t='실무적 시각에서 본 정관상 초다수결의제의 효력과 적법성에 관한 고찰',
                      a=['최 용'], y='2021', v='31', i='1', fp='621', lp='666', p='법학연구원')
        closed = dict(spaced, id='ART002697662', a=['최용'], p='연세대학교 법학연구원')
        self.assertTrue(kci_index.same_printed_work(spaced, closed))
        self.assertFalse(kci_index.same_printed_work(spaced, dict(closed, a=['최우'])) )
        for diff in ({'v': '69'}, {'lp': '70'}, {'lp': ''}, {'a': ['을']}, {'t': '법률의 효력과 한계'}):
            self.assertFalse(kci_index.same_printed_work(annual, dict(numbered, **diff)))
        self.assertFalse(kci_index.same_printed_work(dict(annual, p='인하대학교 법학연구소'), numbered))
        dest = Path(self.kci, 'bulk')
        dest.mkdir()
        annual['kw'] = '키워드, 강의자료'
        (dest / '2022.json').write_text(json.dumps([annual]))
        numbered['ab'] = '논문의 실제 초록'
        self.assertEqual(kci_index.bulk_papers(self.kci, [numbered]), [])
        self.assertEqual(numbered['ab'], '논문의 실제 초록')
        self.assertEqual(numbered['annual_kw'], '키워드, 강의자료')
        self.assertNotIn('open', numbered)
        other = dict(numbered, id='ART000000082', p='인하대학교 법학연구소')
        self.assertEqual(len(kci_index.bulk_papers(self.kci, [numbered, other])), 1)


    def test_catalog_uses_both_keys_and_never_infers_access(self):
        vid = 'VOL000000111'
        dates = {'001309': {vid: ['2010', '13', '1']}, '000436': {vid: ['2023', '', '6']}}
        records = {'001309': {vid: {'ART000000001': ['이미 수집', '1', '10'],
                                    'ART000000002': ['공개 미상', '11', '20']},
                              'VOL000000222': {'ART000000003': ['호 불명', '21', '30']}},
                   '000436': {vid: {'ART000000004': ['같은 번호 다른 학술지', '21', '30']}}}
        for name, obj in [('issue-years', dates), ('contents', records)]:
            Path(self.kci, name + '.json').write_text(json.dumps(obj), encoding='utf-8')
        Path(self.tmp.name, 'kci-journals.json').write_text(json.dumps([
            {'s': '001309', 'k': '헌법학연구'}, {'s': '000436', 'k': '공법연구'}]), encoding='utf-8')
        rows = kci_index.jlist_papers(self.kci, {'ART000000001': {'j': '헌법학연구'}})
        got = {x['id']: x for x in rows}
        self.assertEqual(sorted(got), ['ART000000002', 'ART000000004'])
        self.assertEqual((got['ART000000002']['y'], got['ART000000004']['y']), ('2010', '2023'))
        self.assertTrue(all('open' not in x and 'm' not in x for x in rows))

    def test_a_journal_renamed_in_2026_goes_by_its_new_name_from_then_on(self):
        issues = {'VOL00000000%d' % n: [str(2024 + n), str(n), '1'] for n in (1, 2, 3)}
        papers = {vol: {'ART00000000%s' % vol[-1]: ['%s년의 글' % y, '1', '20']} for vol, (y, *_) in issues.items()}
        for path, obj in ((Path(self.kci, 'issue-years.json'), {'000776': issues}), (Path(self.kci, 'contents.json'), {'000776': papers}),
                          (Path(self.kci, 'journals.json'), {'sere': {'000776': {'j': '옛 이름', 'p': '학회'}}}),
                          (Path(self.tmp.name, 'kci-journals.json'), [{'s': '000776', 'k': '새 이름', 'p': '학회'}])):
            path.write_text(json.dumps(obj), encoding='utf-8')
        self.assertEqual({r['y']: r['j'] for r in kci_index.jlist_papers(self.kci, {})},
                         {'2025': '옛 이름', '2026': '새 이름', '2027': '새 이름'})

    def test_contents_rejects_wrong_issue(self):
        sys.path.insert(0, str(Path(__file__).parent / 'kci-harvest'))
        import kci_contents
        page = """<input name="sereId" value="000436"><input name="volIsseId" value="VOL000000001"><input name="yr" value="2024">
        <a onclick="fncList('2024','VOL000000001')">12권 1호</a>
        <table><caption>논문 목록</caption><tr><td>1</td><td>
        <a href="ciSereArtiView.kci?sereArticleSearchBean.artiId=ART000000001">헌법 &amp; 행정</a>
        </td><td>갑</td><td>1 ~ 20</td><td></td></tr></table>"""
        catalog = kci_contents.volumes(page, '000436')
        self.assertEqual(catalog, {'VOL000000001': ['2024', '12', '1']})
        self.assertEqual(kci_contents.contents(page, '000436', 'VOL000000001', catalog),
                         {'ART000000001': ['헌법 & 행정', '1', '20']})
        with self.assertRaises(ValueError):
            kci_contents.contents(page, '000436', 'VOL000000002', catalog)
        with self.assertRaises(ValueError):
            kci_contents.volumes(page, '001309')


    def test_replaced_plastics_paper_needs_exact_print_metadata(self):
        old = dict(id='ART003182108', t='국제플라스틱협약 논의상 플라스틱 대안재에 관한 연구 -환경부 고시(EL724) 개선 필요성을 중심으로-',
                   a=['최영진'], y='2025', m='02', v='33', i='1', fp='51', lp='71',
                   j='환경법과 정책', p='비교법학연구소', sn='1976-3743', o='old', open=True)
        current = {k: v for k, v in old.items() if k not in ('m', 'a', 'o', 'open')}
        current['id'] = 'ART003183287'
        fix = kci_index.reconcile_environmental_law
        self.assertEqual(fix([old]), [old])
        merged = fix([old, current])
        self.assertEqual(len(merged), 1)
        self.assertEqual(merged[0], dict(current, a=['최영진', '이석원'], m='02', doi='10.18215/elvlp.33.1..202502.51'))
        self.assertEqual(fix(merged), merged)
        self.assertEqual(fix([dict(merged[0], ab='주제어'), old])[0]['ab'], '주제어')
        for change in (dict(v='32'), dict(i='2'), dict(fp='52'), dict(lp='72'), dict(y='2026'),
                       dict(p='다른 기관'), dict(j='다른 논문집'), dict(sere='000120'), dict(t=old['t'] + ' 수정'),
                       dict(a=['다른 저자']), dict(sn='1111-1111'), dict(doi='10.18215/other')):
            pair = [old, dict(current, **change)]
            self.assertEqual(fix(pair), pair)
            pair = [dict(old, **change), current]
            self.assertEqual(fix(pair), pair)
        # the monthly lists still name both: the index says which of them stands
        with open(os.path.join(self.kci, 'law', '2025-06.json'), 'w', encoding='utf-8') as fh:
            json.dump([old, current], fh)
        out = Path(self.tmp.name, 'kciq')
        kci_index.main(self.kci, str(out))
        self.assertEqual(json.loads((out / 'index.json').read_text(encoding='utf-8'))['moved'], {old['id']: current['id']})

    def test_arti_info_unreported_access(self):
        for flag, expected in [('Y', 1), ('N', 0), ('', None), ('?', None), (None, None)]:
            data = item('ART000000003', 'VOL000000002', '공개 여부', open_=flag)
            if flag is None:
                del data['ORTE_YN']
            self.assertEqual(kci_jlist.row(data)[6], expected)

    def test_identity_across_lists_and_scripts(self):
        self.assertEqual(kci_index.tkey('기본권의 ʻ제한ʼ'), kci_index.tkey('기본권의 ？제한？'))
        self.assertNotEqual(kci_index.tkey('ʻ제한ʼ의 범위'), kci_index.tkey('ʻ보장ʼ의 범위'))
        self.assertNotEqual(kci_index.tkey('Hawaiʻi'), kci_index.tkey('Hawaii'))
        self.assertNotEqual(kci_index.tkey('民法'), kci_index.tkey('刑法'))
        self.assertEqual(kci_index.canonical_publisher('행정법연구', '행정법이론실무학회(行政法理論實務學會)'), '행정법이론실무학회')
        self.assertEqual(kci_index.canonical_publisher('법학연구', '부산대학교 법학연구소'), '부산대학교 법학연구소')
        self.assertEqual(kci_index.tkey('헌법 – 재판'), kci_index.tkey('헌법재판'))
        self.assertFalse(kci_index.compatible(dict(j='공법연구'), dict(j='공법학연구')))
        self.assertFalse(kci_index.compatible(dict(fp='3'), dict(fp='33')))
        article = {'j': '법학연구', 'p': '법학연구소', 'sn': '1225-2689'}
        self.assertEqual(kci_index.identify(article)['p'], '부산대학교 법학연구소')
        self.assertEqual(kci_index.identify(article, 'SER000012159'), article)
        self.assertEqual(kci_index.identify({'j': '법학연구', 'p': '법학연구소'})['p'], '법학연구소')
        path = Path(self.kci) / 'jlist'
        path.mkdir()
        for sid in ['SER000005605', 'SER000005295']:
            body = dict(sere=sid, n=1, rows=[['ART900000001', '', '같은 논문', '1', '22', '', 0, '202403']])
            (path / (sid + '.json')).write_text(json.dumps(body))
        self.assertEqual(len(kci_index.jlist_papers(self.kci, {})), 1)

    def test_annual_page_errata_only_match_the_exact_export(self):
        x = dict(j='중앙법학', sn='1598-558X', y='2023', v='25', i='1', fp='141',
                 lp='164', a=['방철'], t='심리생리검사 결과의 증거능력에 관한 소고')
        corrected = dict(x, fp='147', lp='170')
        self.assertEqual(kci_index.annual_record(x), corrected)
        self.assertEqual(x['fp'], '141')
        for k in ('j', 'sn', 'y', 'v', 'i', 'fp', 'lp', 'a', 't', 'id'):
            other = dict(x, **{k: ['다른 저자'] if k == 'a' else '9'})
            self.assertEqual(kci_index.annual_record(other), other, k)
        d = Path(self.kci) / 'bulk'
        d.mkdir(exist_ok=True)
        (d / '2023.json').write_text(json.dumps([x]), encoding='utf-8')
        self.assertEqual(kci_index.bulk_papers(self.kci, [dict(corrected, id='ART002946073')]), [])
        self.assertEqual(len(kci_index.bulk_papers(self.kci, [dict(corrected, fp='148')])), 1)

    def test_annual_variants_need_unique_pages_and_authors(self):
        base = dict(j='법학논총', p='법학연구소', y='2021', v='34', i='1', fp='221', lp='260',
                    t='사실적시 명예훼손죄를 통한 명예보호의 문제점 - 헌법재판소 2017헌마1113 등 결정을 중심으로 -',
                    a=['이원상'], kw='표현의 자유')
        full = dict(base, id='ART002729282', sere='SER000013588', p='국민대학교 법학연구소', sn='1225-9969')
        d = Path(self.kci) / 'bulk'
        d.mkdir(exist_ok=True)
        (d / '2021.json').write_text(json.dumps([base]), encoding='utf-8')
        self.assertEqual(kci_index.bulk_papers(self.kci, [full]), [])
        self.assertIn('표현', full['annual_kw'])
        other = dict(full, id='ART000000100', sere='001798', p='한양대학교 법학연구소', sn='1225-228X')
        for candidates in [[full, other], [dict(full, fp='222')], [dict(full, i='2')],
                           [dict(full, a=['동명이인'])], [dict(full, a=['이원상','하나더'])], [dict(full, t=full['t'] + ' 제2부')]]:
            self.assertEqual(len(kci_index.bulk_papers(self.kci, candidates)), 1)
        def variant(record, annual):
            return kci_index.same_printed_work(annual, record)
        self.assertFalse(variant(full, dict(base, sn='1225-228X')))
        self.assertTrue(variant(full, dict(base, t=base['t'].split(' -')[0])))
        self.assertTrue(variant(dict(full, t='프랑스의 과 을 중심으로 한 사법적 판단'),
                        dict(base, t='프랑스의 <칼라스 사건>과 <드레퓌스 사건>을 중심으로 한 사법적 판단')))
        chinese = dict(full, t='校园贷法律风险防范教育探究', a=['刘慧慧', '李资丰'])
        legacy = dict(base, t='校？？法律？？防范？育探究', a=['？慧慧', '李？？'])
        self.assertTrue(variant(chinese, legacy))
        self.assertFalse(variant(chinese, dict(legacy, t='校？？法律？？防范？育研究')))

    def test_rows(self):
        self.assertEqual(kci_jlist.row(item('ART000000003', 'VOL000000002', ' 옛  논문 ', theme='001309200406010', kw='가, 나,', open_='Y')),
                         ['ART000000003', 'VOL000000002', '옛 논문', '1', '20', '가, 나', 1, '200406'])
        self.assertEqual(kci_jlist.row(item('ART000000004', 'VOL000000003', '새 논문', theme='001309'))[7], '')
        self.assertEqual(kci_jlist.row(item('ART000000005', 'x', '연월 없는', theme='002000200406010'))[1:8:6], ['', ''])
        self.assertIsNone(kci_jlist.row(item('12', 'VOL000000001', '번호 없는')))
        self.assertIsNone(kci_jlist.row(item('ART000000006', 'VOL000000001', '')))

    def test_list_keywords_survive_an_oai_abstract_only_for_matching_papers(self):
        path = Path(self.kci, 'law', '2025-06.json')
        full = dict(json.loads(path.read_text())[0], fp='1', lp='20', ab='원 논문의 초록')
        harvest = Path(self.tmp.name, 'harvest')
        harvest.mkdir()
        record = item(full['id'], 'VOL000000001', full['t'], kw='절차, 권리, 절차')
        (harvest / '001309.json').write_text(json.dumps({'total': 1, 'pages': {'1': [record]}}))
        kci_jlist.pack(str(harvest), self.kci)
        out = Path(self.tmp.name, 'kciq')
        for changes in ({}, {'lp': '22'}, {'t': '별개의 논문'}):
            path.write_text(json.dumps([dict(full, **changes)]))
            kci_index.main(self.kci, str(out))
            fields = kci_index.published(out)[1][-1].split('\t')   # (a changed record is a new row, at the end)
            self.assertEqual(fields[13], full['ab'])
            self.assertEqual(fields[14:], [] if changes else ['절차, 권리'])

    def test_listed_papers_dated_and_in_the_index(self):
        kci_bulk.main(self.csv, self.kci)
        harvest = os.path.join(self.tmp.name, 'harvest')
        os.makedirs(harvest)
        pages = {'1': [item('ART000000001', 'VOL000000001', '이미 모은 논문'),
                       item('ART000000002', 'VOL000000001', '헌법재판의 기능', kw='헌법재판'),   # its issue gathered; authors from the yearly list
                       item('ART000000003', 'VOL000000002', '옛 논문', theme='001309200406010', open_='Y'),   # dated by the theme number
                       item('ART000000004', 'VOL000000003', '날짜 모를 논문'),                              # nothing dates it
                       item('ART000000009', 'VOL000000009', '다른 학술지', sere='000436'),
                       item('ART000000002', 'VOL000000001', '헌법재판의 기능')]}
        with open(os.path.join(harvest, '001309.json'), 'w', encoding='utf-8') as fh:
            json.dump({'total': 6, 'pages': pages}, fh, ensure_ascii=False)
        kci_jlist.pack(harvest, self.kci)
        self.assertEqual([r['id'] for r in kci_jlist.load(self.kci)['001309']['rows']],
                         ['ART000000001', 'ART000000002', 'ART000000003', 'ART000000004'])
        papers = {'ART000000001': json.load(open(os.path.join(self.kci, 'law', '2025-06.json'), encoding='utf-8'))[0]}
        got = {r['id']: r for r in kci_index.jlist_papers(self.kci, papers)}
        self.assertEqual(sorted(got), ['ART000000002', 'ART000000003'])
        self.assertEqual({k: got['ART000000002'].get(k) for k in ('j', 'p', 'y', 'm', 'v', 'i', 'a', 'ab')},
                         {'j': '헌법학연구', 'p': '한국헌법학회', 'y': '2025', 'm': '06', 'v': '10', 'i': '2', 'a': ['기'], 'ab': '주제어: 권력분립, 헌법재판'})
        self.assertEqual((got['ART000000003']['y'], got['ART000000003']['m']), ('2004', '06'))
        self.assertNotIn('open', got['ART000000003'])  # ORTE_YN=Y also covers previews
        self.assertEqual(kci_jlist.load(self.kci)['001309']['rows'][2]['open'], 1)
        out = os.path.join(self.tmp.name, 'kciq')
        kci_index.main(self.kci, out)
        lines = open(os.path.join(out, 'm', '0.tsv'), encoding='utf-8').read().splitlines()
        titles = [x.split('\t')[12] for x in lines]
        self.assertEqual(titles.count('헌법재판의 기능'), 1)   # (the yearly list's row of it is not added again)
        self.assertEqual(len(lines), 5)
        self.assertEqual(next(x.split('\t')[8] for x in lines if x.startswith('ART000000003\t')), '0')
        self.assertEqual(sorted(struct.unpack('<5I', Path(out, 'ids.bin').read_bytes())), [0, 0, 1, 2, 3])

    def test_a_listed_paper_takes_its_issue_from_the_menu_and_its_authors_from_the_society(self):
        harvest = Path(self.tmp.name, 'harvest')
        harvest.mkdir()
        items = [item('ART000000011', 'VOL000000001', '학교規則의 性質', theme='001288200212010', sere='001288', kw='학교'),
                 item('ART000000012', 'VOL000000002', '교사의 권리', sere='001288'),
                 item('ART000000013', 'VOL000000002', '부모의 권리', sere='001288'),
                 item('ART000000014', 'VOL000000003', '다른 해의 권호', theme='001288200306010', sere='001288')]
        (harvest / '001288.json').write_text(json.dumps({'total': 4, 'at': {'0': items}}))
        kci_jlist.pack(str(harvest), self.kci)
        menu = {'VOL000000001': ['2002', '14', '2'], 'VOL000000002': ['1997', '9', ''], 'VOL000000003': ['2004', '16', '1']}
        Path(self.kci, 'issue-years.json').write_text(json.dumps({'001288': menu}))
        Path(self.kci, 'journals.json').write_text(json.dumps({'sere': {'001288': {'j': '교육법학연구', 'p': '대한교육법학회'}}}))
        def built():
            return {r['id'][-2:]: tuple(r.get(k, '') for k in ('y', 'm', 'v', 'i', 'fp', 'a')) for r in kci_index.jlist_papers(self.kci, {})}
        bare = {'11': ('2002', '12', '14', '2', '1', ''), '12': ('1997', '', '9', '', '1', ''),
                '13': ('1997', '', '9', '', '1', ''), '14': ('2003', '06', '', '', '1', '')}   # (list and menu disagree: no volume is claimed)
        self.assertEqual(built(), bare)
        Path(self.kci, 'society.json').write_text(json.dumps({'ART000000011': {'a': ['홍길동', '성춘향'], 'fp': '7'}, 'ART000000012': {'a': ['이몽룡']}}))
        self.assertEqual(built(), {**bare, '11': ('2002', '12', '14', '2', '7', ['홍길동', '성춘향']), '12': ('1997', '', '9', '', '1', ['이몽룡'])})
        # KCI's own record, once gathered, stands instead
        self.assertNotIn('ART000000011', [r['id'] for r in kci_index.jlist_papers(self.kci, {'ART000000011': {'j': '교육법학연구', 'y': '2002'}})])


class StateTests(unittest.TestCase):
    """The published files carry the papers' numbers from one build to the next."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = Path(self.tmp.name, 'kciq')
        for name in ('TAIL', 'BLOCK'):
            small = mock.patch.object(kci_index, name, 4)
            small.start()
            self.addCleanup(small.stop)

    def build(self, *papers):
        kci_index.publish([dict(id='ART%09d' % n, t=t, a=['갑'], j='헌법학연구', p='학회', y='2025', m='06') for n, t in papers],
                          str(self.out), lambda journals: {})
        return json.loads((self.out / 'index.json').read_text())

    def files(self):
        return {str(p.relative_to(self.out)): p.read_bytes() for p in self.out.rglob('*') if p.is_file()}

    def order(self):
        runs = (self.out / 'order.bin').read_bytes()   # (one byte each: a small index)
        return [n for first, count in zip(runs[::2], runs[1::2]) for n in range(first, first + count)]

    def test_the_fields_of_every_row_are_packed_by_column(self):
        self.build(*[(n, '논문 %d' % n) for n in range(1, 9)])
        rows, columns = (self.out / 'f.bin').read_bytes(), gzip.decompress((self.out / 'fz.bin').read_bytes())
        self.assertEqual([struct.unpack_from('<HHHB', rows, 7 * i) for i in range(8)], list(zip(*(struct.unpack_from('<8' + k, columns, o) for k, o in (('H', 0), ('H', 16), ('H', 32), ('B', 48))))))

    def test_a_refresh_adds_rows_and_keeps_the_rest(self):
        day = [(n, '논문 %s편' % chr(0xAC00 + n)) for n in range(1, 9)]
        self.build(*day)
        before = self.files()
        v = self.build((9, '맨 앞 논문'), *day[:3], (4, '고친 제목'), *day[5:])   # one more, one corrected, one withdrawn
        after = self.files()
        self.assertEqual({k for k in after if after[k] != before.get(k)}, {'index.json', 'order.bin', 'm/2.tsv'})
        self.assertEqual((v['n'], v['slots'], v['base'], self.order()), (8, 10, 8, [8, 0, 1, 2, 9, 5, 6, 7]))
        self.build(*day)   # a record that comes back finds its number
        self.assertEqual((self.order(), self.files()['m/2.tsv']), (list(range(8)), after['m/2.tsv']))

    def test_the_log_counts_what_cannot_well_be_among_the_new_papers_alone(self):
        paper = lambda n, **more: dict(dict(id='ART%09d' % n, t='논문 %d' % n, a=['갑'], j='헌법학연구', p='학회', y='2025', m='06', fp='1', lp='30'), **more)
        old = [paper(1, fp='30', lp='1'), paper(2)]
        def said(*papers):
            with contextlib.redirect_stdout(io.StringIO()) as out:
                kci_index.publish([*papers, *old], str(self.out), lambda journals: {})
            return out.getvalue().splitlines()[-1]
        self.assertEqual(said(), '새 논문 2편: 쪽 뒤집힘 1, 300쪽 초과 0, 저자 없음 0, 깨진 글자 0')
        old[1]['c'] = '3'   # (cited since: a row anew, not a new paper)
        self.assertEqual(said(), '새 논문 0편: 쪽 뒤집힘 0, 300쪽 초과 0, 저자 없음 0, 깨진 글자 0')
        self.assertEqual(said(paper(3, fp='20', lp='466'), paper(4, a=[], fp=''), paper(5, t='？여성차별철폐협약？의 이행'), paper(6, t='왜 지금인가？', lp='')),
                         '새 논문 4편: 쪽 뒤집힘 0, 300쪽 초과 1, 저자 없음 1, 깨진 글자 1')

    def test_more_than_a_tail_goes_into_the_shards_under_the_same_numbers(self):
        day = [(n, '논문 %s편' % chr(0xAC00 + n)) for n in range(1, 14)]
        self.build(*day[5:])
        v = self.build(*day)
        self.assertEqual((v['slots'], v['base'], self.order()), (13, 13, [8, 9, 10, 11, 12, 0, 1, 2, 3, 4, 5, 6, 7]))
        same = self.files()
        self.build(*day)
        self.assertEqual(self.files(), same)

    def test_numbered_anew_once_too_many_rows_are_replaced(self):
        for k in '가나다':
            v = self.build(*((n, '%s번째 제목 %s' % (k, n)) for n in range(1, 4)))
        self.assertEqual((v['n'], v['slots'], v['base'], self.order()), (3, 3, 3, [0, 1, 2]))

    def test_a_failed_build_leaves_the_numbers_whole(self):
        two = (1, '하나'), (2, '둘')
        self.build(*two)
        before = self.files()
        with self.assertRaises(ZeroDivisionError):
            kci_index.publish([dict(id='ART%09d' % n, t='새 논문', y='2025') for n in range(3, 6)], str(self.out), lambda journals: 1 / 0)
        with self.assertRaisesRegex(SystemExit, 'only 1 papers of 2'):
            self.build((1, '하나'))
        self.assertEqual(self.files(), before)
        (self.out / 'm' / '0.tsv').write_text('cut')
        with self.assertRaisesRegex(SystemExit, 'restore'):   # never numbered anew in silence
            self.build(*two)
        (self.out / 'm' / '0.tsv').write_bytes(before['m/0.tsv'])
        self.build(*two)
        self.assertEqual(self.files(), before)

class SweepTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.kci = os.path.join(self.tmp.name, 'kci')
        os.makedirs(os.path.join(self.kci, 'law'))
        with open(os.path.join(self.kci, 'law', 'index.json'), 'w') as fh:
            json.dump({'months': {}}, fh)
        with open(os.path.join(self.kci, 'state.json'), 'w') as fh:
            json.dump({'back': '2013-03-25', 'through': '2026-12-19'}, fh)

    def tearDown(self):
        self.tmp.cleanup()

    def test_sweep_reconciles_only_a_fully_covered_hourly_checkpoint(self):
        base = Path(self.kci)
        out = Path(self.tmp.name, 'out')
        out.mkdir()
        full = dict(id='ART000000009', t='샘플', j='법학', y='2013', m='03')
        pending = dict(day='2013-03-24', got=[full], n=1)
        state = dict(back='2013-03-25', part=pending)
        (base / 'state.json').write_text(json.dumps(state))
        (out / '2013-03-23.json').write_text('[]')
        target = out / '2013-03-24.json'
        target.write_text('[{}]')
        with self.assertRaises(ValueError):
            kci_sweep.merge(base, out)
        self.assertFalse((base / 'sweep.json').exists())
        target.write_text(json.dumps([dict(full,id='ART000000008')]))
        kci_sweep.merge(base, out)
        self.assertEqual(json.loads((base / 'state.json').read_text()), state)
        target.write_text(json.dumps([full]))
        kci_sweep.merge(base, out)
        self.assertEqual(json.loads((base / 'state.json').read_text()), dict(back='2013-03-23'))
        self.assertEqual(json.loads((base / 'law/index.json').read_text())['back'],'2013-03-23')
        self.assertEqual(kci_sweep.todo(base)[0],['2013-03-22','2013-03-21'])
        self.assertEqual(len(json.loads((base / 'law/2013-03.json').read_text())),2)

    def test_days_left_and_the_gathering_moved_past_them(self):
        days, _ = kci_sweep.todo(self.kci)
        self.assertEqual(days, ['2013-03-24', '2013-03-23', '2013-03-22', '2013-03-21'])
        out = os.path.join(self.tmp.name, 'out', 'sweep-0')
        os.makedirs(out)
        paper = dict(id='ART000000009', t='가상', a=['갑'], j='헌법학연구', p='한국헌법학회', y='2013', m='03')
        for d, recs in (('2013-03-24', [paper]), ('2013-03-23', []), ('2013-03-21', [])):
            with open(os.path.join(out, d + '.json'), 'w', encoding='utf-8') as fh:
                json.dump(recs, fh, ensure_ascii=False)
        with open(os.path.join(out, 'part-2013-03-22.json'), 'w') as fh:
            json.dump({'day': '2013-03-22', 'token': 't', 'n': 100, 'got': []}, fh)
        left, read = kci_sweep.merge(self.kci, os.path.join(self.tmp.name, 'out'))
        self.assertEqual((left, read), (1, 4))
        state = json.load(open(os.path.join(self.kci, 'state.json')))
        self.assertEqual(state['back'], '2013-03-23')   # (as far as the days read run on without a gap)
        sweep = json.load(open(os.path.join(self.kci, 'sweep.json')))
        self.assertEqual(sweep['done'], ['2013-03-21'])
        self.assertEqual(list(sweep['parts']), ['2013-03-22'])
        self.assertEqual(json.load(open(os.path.join(self.kci, 'law', '2013-03.json'), encoding='utf-8'))[0]['id'], 'ART000000009')
        self.assertEqual(kci_sweep.todo(self.kci)[0], ['2013-03-22'])


if __name__ == '__main__':
    unittest.main()
