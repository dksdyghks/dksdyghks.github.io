"""Offline checks for the KCI ingest jobs. Use python -B _src/test-kci-collector.py."""
import io,re,sys,json,time,tempfile,unittest
from unittest.mock import patch
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
import kci_oai as o
from kci_index import case_refs, row_of
def page(i=1,token='',total=1):
    return f'''<OAI-PMH xmlns="urn:test"><ListRecords><record><header><identifier>oai:kci.go.kr:ARTI/{i}</identifier>
    <datestamp>2026-12-01</datestamp></header><metadata><a:article xmlns:a="urn:law" article-id="ART12345678{i}">
    <a:journal-name>행정법연구</a:journal-name><a:article-categories>법학</a:article-categories>
    <a:article-title lang="english">Law</a:article-title><a:article-title lang="original"><![CDATA[행정법 연구]]></a:article-title>
    <a:pub-year>2026</a:pub-year><a:pub-mon>11</a:pub-mon><a:author-name><a:name>가나다</a:name></a:author-name>
    </a:article></metadata></record><resumptionToken completeListSize="{total}">{token}</resumptionToken></ListRecords></OAI-PMH>'''
class TestKCI(unittest.TestCase):
    def test_retired_number_needs_exact_replacement(self):
        old = dict(id='ART003337150', t='인공지능의 자동화된 의사결정에 대한 인간의 개입',
                   j='유럽헌법연구', y='2026', m='05', i='50', fp='161', lp='187', a=['정애령'])
        new = dict(old, id='ART003337578', m='04')
        for case in (None, dict(new, fp='1'), new):
            with tempfile.TemporaryDirectory() as d:
                if case:
                    o.archive(d, [case])
                o.archive(d, [old])
                ids = [r['id'] for f in Path(d, 'law').glob('????-??.json') for r in json.loads(f.read_text())]
                self.assertEqual(old['id'] in ids, case != new)
                self.assertEqual(new['id'] in ids, bool(case))


    def test_european_constitutional_law_issue_50(self):
        r = dict(j='유럽헌법연구', p='유럽헌법학회', sn='1976-4383', y='2026', i='50',
                 fp='161', lp='187', a=['정애령'], t='인공지능의 자동화된 의사결정에 대한 인간의 개입')
        listed = dict(r, id='ART003337578', m='04')
        older = dict(r, id='ART003337150', m='05')
        for order in [[older, listed], [listed, older]]:
            with tempfile.TemporaryDirectory() as d:
                def ids():
                    return [x['id'] for f in Path(d,'law').glob('2026-*.json') for x in json.loads(f.read_text())]
                o.archive(d,order[:1])
                self.assertEqual(ids(),[order[0]['id']])
                o.archive(d,order[1:])
                self.assertEqual(ids(),[listed['id']])
                o.archive(d,[dict(older,fp='162')])
                self.assertCountEqual(ids(),[older['id'],listed['id']])

    def test_book_title_and_existing_journal_number_survive_enrichment(self):
        title = '서평 <헌법의 이해> 연구'
        row = o.records(page().replace('행정법 연구','서평 <헌법의 이해> <i>연구</i>'))[0]
        self.assertEqual(row['t'], title)
        row.update(p='학회', fp='3', lp='19')
        for change in ({}, {'p':'다른 학회'}, {'i':'4'}, {'sn':'1234-5678'}, {'sere':'000002'}):
            with tempfile.TemporaryDirectory() as d:
                o.archive(d,[dict(row, sere='000001', sn='2222-2222')])
                o.archive(d,[dict(row, t='서평 연구', ab='새 초록', **change)])
                stored=json.loads(Path(d,'law','2026-11.json').read_text())[0]
                self.assertEqual(stored['ab'],'새 초록')
                self.assertEqual(stored['t'],'서평 연구' if change else title)
                self.assertEqual(stored.get('sere'),change.get('sere') if change else '000001')

    def test_only_explicit_oai_access_flags_count(self):
        self.assertNotIn('open', o.records(page())[0])
        for flag, want in [('Y', True), ('N', False), ('', None), ('?', None)]:
            xml = page().replace('</a:article>', f'<a:orte-open-yn>{flag}</a:orte-open-yn></a:article>')
            rec = o.records(xml)[0]
            self.assertIs(rec.get('open'), want)
            self.assertEqual('open' in rec, want is not None)

    def test_a_record_without_an_answer_is_published_as_not_known(self):
        # (the app takes open 0 for "not open" only beside an o)
        for flag, want in [('Y', ['1', '1']), ('N', ['1', '0']), ('', ['', '0'])]:
            xml = page().replace('</a:article>', f'<a:orte-open-yn>{flag}</a:orte-open-yn></a:article>')
            cells = row_of(o.records(xml)[0], 0).split('\t')
            self.assertEqual([cells[1], cells[8]], want)

    def test_an_issue_in_parts_keeps_them_apart(self):
        # (공법연구 34집 '4-2' had become 42, another issue)
        for label, want in [('4-2', '4-2'), ('2(2)', '2-2'), ('39-1', '39-1'), ('3', '3'), ('22호', '22'), ('03', '3'), ('3-하', '3'), ('', '')]:
            rec = dict(o.records(page())[0], i=label)
            self.assertEqual(row_of(rec, 0).split('\t')[5], want)

    def read_again(self, d, again, answers, **state):
        f = Path(d, 'state.json')
        if again:
            f.write_text(json.dumps(dict(state, back='2013-03-21', again=again)))
        with patch.object(o, 'day', side_effect=answers) as poll, patch.object(o, 'korea_today', return_value=o.datetime.date(2026,12,22)):
            o.read_again(d)
        return [c.args[0] for c in poll.call_args_list], json.loads(f.read_text())

    def test_days_kci_never_gives_do_not_keep_the_others_from_being_read(self):
        days = ['2026-12-0%d' % n for n in range(6, 0, -1)]
        bad = days[:2]
        with tempfile.TemporaryDirectory() as d:
            # two in a row end a run, and go behind the rest; a day leaves the list only when it has been read whole
            first, state = self.read_again(d, days, [None, None])
            self.assertEqual((first, state['again']), (bad, days[2:] + bad))
            second, state = self.read_again(d, None, [[]] * 4 + [None, None])
            self.assertEqual((second, state['again']), (days[2:] + bad, bad))
            self.read_again(d, None, [[], []])
            state = json.loads(Path(d, 'state.json').read_text())
            self.assertEqual({k: v for k, v in state.items() if k != 'counts'}, {'back': '2013-03-21'})
            self.assertEqual(self.read_again(d, None, [])[0], [])

    def test_a_day_the_time_ran_out_on_is_the_next_one_read(self):
        with tempfile.TemporaryDirectory() as d, patch.object(o, 'BUDGET', -1):
            asked, state = self.read_again(d, ['2026-12-02', '2026-12-01'], [None])
            self.assertEqual((asked, state['again']), (['2026-12-02'], ['2026-12-02', '2026-12-01']))

    def test_a_day_read_again_brings_corrections_but_never_undoes_a_later_change(self):
        row = o.records(page())[0]
        law = lambda d: {r['id']: r for f in Path(d, 'law').glob('????-??.json') for r in json.loads(f.read_text())}
        feed = lambda d: [(r['id'], r['d']) for r in json.loads(Path(d, 'new.json').read_text())]
        listed = {k: v for k, v in row.items() if k != 'o'}   # (held from a journal's list: neither number nor answer)
        for held in (row, listed):
            with tempfile.TemporaryDirectory() as d:
                o.archive(d, [held])                            # the archive does not say the day of what it holds
                self.read_again(d, ['2026-12-01'], [[dict(row, t='정정한 제목', open=False)]])
                self.assertEqual((law(d)[row['id']]['t'], law(d)[row['id']]['open'], law(d)[row['id']]['o']), ('정정한 제목', False, '1'))
                self.assertEqual(feed(d), [(row['id'], '2026-12-01')])
                self.read_again(d, ['2026-12-01'], [[row]])     # the answer withdrawn: not known, not the old one
                self.assertNotIn('open', law(d)[row['id']])
        with tempfile.TemporaryDirectory() as d:
            # changed again (and moved to October) while its older day was being read in parts
            o.keep(d, [dict(row, t='나중 제목', m='10', d='2026-12-20')], o.datetime.date(2026,12,22))
            other = dict(row, id='ART999999999', d='2026-07-01')
            self.read_again(d, ['2026-07-01'], [[dict(row, d='2026-07-01'), other]])
            self.assertEqual((law(d)[row['id']]['t'], law(d)[row['id']]['m']), ('나중 제목', '10'))
            self.assertIn(other['id'], law(d))
            self.assertEqual(feed(d), [(row['id'], '2026-12-20')])   # (an old day is no news)

    def test_a_long_day_read_again_goes_on_where_kci_stopped_answering(self):
        with tempfile.TemporaryDirectory() as d, patch.object(o.time, 'sleep'), patch.object(o, 'COUNTS', {}):
            f = Path(d, 'state.json'); f.write_text(json.dumps({'again': ['2026-12-01']}))
            token = '2026-12-01:2026-12-01:1:2'
            with patch.object(o, 'ask', side_effect=[page(1, token, 2), None]):
                o.read_again(d)
            state = json.loads(f.read_text())
            self.assertEqual((state['again'], state['part']['token'], state['part']['n']), (['2026-12-01'], token, 1))
            self.assertEqual(len(json.loads(Path(d, 'law/2026-11.json').read_text())), 1)   # (what was read is in already)
            with patch.object(o, 'ask', side_effect=[page(2, '', 2)]) as ask:
                o.read_again(d)
            self.assertEqual(ask.call_args.args[0]['resumptionToken'], token)
            self.assertEqual(json.loads(f.read_text()), {'counts': {'2026-12-01': 2}})
            self.assertEqual(len(json.loads(Path(d, 'law/2026-11.json').read_text())), 2)

    def test_a_page_shorter_than_its_token_says_is_not_a_whole_day(self):
        with patch.object(o, 'ask', side_effect=[page(1, '2026-12-01:2026-12-01:100:2')]):
            self.assertIsNone(o.day('2026-12-01', time.time()))

    def read(self,*pages):
        with patch.object(o,'ask',side_effect=pages) as ask, patch.object(o.time,'sleep'):
            ret=o.day('2026-12-01',time.time())
            if len(pages)>1:self.assertEqual(ask.call_args_list[1].args[0]['resumptionToken'],'a&b')
            return ret
    def test_references_touching_dates(self):
        self.assertEqual(list(case_refs('대법원 2026년 2월 20일자 2024모730 결정 및 2026년 2월 26일 선고 2025 도4422 판결')),['2024모730','2025도4422'])
        self.assertEqual(list(case_refs('2013년 12월 18일 2013다202120, 2013년 3월 28일2011두13729')),['2013다202120','2011두13729'])
        self.assertEqual(list(case_refs('2020년 12월 12일 １２３４５헌마５, １２헌마１２３４５６７８')),[])
    def test_complete(self):
        a=self.read(page(1,'a&amp;b',2),page(2,'',2))
        self.assertEqual([x['id'] for x in a],['ART123456781','ART123456782'])
        self.assertEqual(a[0]['t'],'행정법 연구');self.assertEqual(a[0]['a'],['가나다'])
    def test_journal_numbers(self):
        r=o.records(page().replace('<a:journal-name>','<a:pissn>1229-3555</a:pissn><a:journal-name>').replace(
            '<a:article-categories>','<a:uci>G704-002101.2026.36.4.001</a:uci><a:article-categories>'))[0]
        self.assertEqual((r['sn'],r['sere']),('1229-3555','002101'))
        r=o.records(page())[0]
        self.assertNotIn('sn',r);self.assertNotIn('sere',r)

    def test_journals_filed_under_politics(self):
        def one(j,cat):
            return o.records(page().replace('<a:journal-name>행정법연구</a:journal-name><a:article-categories>법학</a:article-categories>',
                '<a:journal-name>'+j+'</a:journal-name><a:article-categories>'+cat+'</a:article-categories>'))
        self.assertEqual(one('선거연구','정치외교학')[0]['j'],'선거연구')
        self.assertEqual(len(one('입법과 정책','정치외교학')),1)
        self.assertEqual(one('스포츠엔터테인먼트와 법','체육')[0]['j'],'스포츠엔터테인먼트와 법')
        self.assertEqual(one('교육법학연구','교육학')[0]['j'],'교육법학연구')
        self.assertEqual(one('한국정치학회보','정치외교학'),[])

    def test_no_records(self):
        self.assertEqual(self.read('<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>'),[])
    def test_kci_delete_marker_is_a_deleted_record(self):
        deleted='''<record><header status="{status}"><identifier>oai:kci.go.kr:ARTI/6277403</identifier>
        <datestamp>2026-12-01</datestamp></header></record>'''
        for status in ('delete','deleted'):
            xml=page(total=2).replace('<resumptionToken',deleted.format(status=status)+'<resumptionToken')
            rows=self.read(xml)
            self.assertEqual([x['id'] for x in rows],['ART123456781'])
    def test_invalid_or_incomplete(self):
        for xml in [page(total=8),page()[:-16],'<OAI-PMH><error code="badArgument"/></OAI-PMH>',None,'<html/>']:
            self.assertIsNone(self.read(xml))
    def test_breaks_in_pagination(self):
        for end in [None,page(1),page(2,'a&amp;b',4),'<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>']:
            self.assertIsNone(self.read(page(1,'a&amp;b',2),end))
    def test_a_day_too_long_for_one_run_is_taken_up_where_it_stopped(self):
        part={}
        clock=iter([0,10**6])   # (the first page is read; the budget runs out before the second)
        with patch.object(o,'ask',side_effect=[page(1,'t2',2)]), patch.object(o.time,'sleep'), patch.object(o.time,'time',side_effect=lambda:next(clock)):
            self.assertIsNone(o.day('2026-06-17',0,part))
        self.assertEqual(part['day'],'2026-06-17');self.assertEqual(part['token'],'t2');self.assertEqual(part['n'],1)
        self.assertEqual([x['id'] for x in part['got']],['ART123456781'])
        part=json.loads(json.dumps(part))   # (as kept in state.json between runs)
        with patch.object(o,'ask',side_effect=[page(2,'',2)]) as ask, patch.object(o.time,'sleep'):
            a=o.day('2026-06-17',time.time(),dict(part))
        self.assertEqual(ask.call_args_list[0].args[0]['resumptionToken'],'t2')
        self.assertEqual(sorted(x['id'] for x in a),['ART123456781','ART123456782'])
        # another day, or a continuation KCI no longer takes: read from the start
        with patch.object(o,'ask',side_effect=[page(3,'')]) as ask, patch.object(o.time,'sleep'):
            self.assertEqual(len(o.day('2026-06-16',time.time(),{'day':'2026-06-17','token':'t2','got':[],'n':1})),1)
        self.assertNotIn('resumptionToken',ask.call_args_list[0].args[0])
        with patch.object(o,'ask',side_effect=['<OAI-PMH><error code="badResumptionToken"/></OAI-PMH>',page(3,'')]) as ask, patch.object(o.time,'sleep'):
            a=o.day('2026-06-17',time.time(),dict(part))
        self.assertEqual([x['id'] for x in a],['ART123456783'])
    def test_backfill_keeps_and_clears_the_part_read_day(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json'; f.write_text('{"through":"2026-06-20","back":"2026-06-18"}')
            def stop(day,started,part):
                part.update(day=day,token='t9',n=5,got=[]);return None
            with patch.object(o,'day',side_effect=stop),patch.object(o.time,'sleep'):
                o.go_back(d)
            st=json.loads(f.read_text());self.assertEqual(st['back'],'2026-06-18');self.assertEqual(st['part']['token'],'t9')
            with patch.object(o,'day',side_effect=[[],None,None]) as poll,patch.object(o.time,'sleep'):
                o.go_back(d)
            self.assertEqual(poll.call_args_list[0].args[2]['token'],'t9')
            st=json.loads(f.read_text());self.assertEqual(st['back'],'2026-06-17');self.assertNotIn('part',st)
    def test_hourly_skips_completed_days_only_after_the_gap_is_filled(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d,'state.json')
            f.write_text(json.dumps({'back':'2026-06-20'}))
            Path(d,'sweep.json').write_text(json.dumps({'done':['2026-06-18','2026-06-17','2026-06-15']}))
            with patch.object(o,'day',side_effect=[[],None,None]) as poll, patch.object(o.time,'sleep'):
                o.go_back(d)
            self.assertEqual([c.args[0] for c in poll.call_args_list],['2026-06-19','2026-06-16','2026-06-16'])
            self.assertEqual(json.loads(f.read_text())['back'],'2026-06-17')
            self.assertEqual(json.loads(Path(d,'law','index.json').read_text())['back'],'2026-06-17')

    def test_month_correction(self):
        with tempfile.TemporaryDirectory() as d:
            r=o.records(page())[0];o.archive(d,[r]);o.archive(d,[{**r,'m':'10'}])
            m=json.loads((Path(d)/'law/index.json').read_text())['months']
            self.assertEqual(m['2026-11'],0);self.assertEqual(m['2026-10'],1)
    def test_same_count_metadata_correction_gets_a_different_month_signature(self):
        with tempfile.TemporaryDirectory() as d:
            row=o.records(page())[0];o.archive(d,[row])
            sig=lambda:json.loads((Path(d)/'law/index.json').read_text())['checks']['2026-11']
            before=sig();o.archive(d,[row]);self.assertEqual(before,sig())
            o.archive(d,[{**row,'t':'정정 논문 제목'}]);self.assertNotEqual(before,sig())
    def test_failure_keeps_date(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json';f.write_text('{"through":"2026-01-01"}')
            with patch.object(o,'day',side_effect=[[],None,None,None,None]):o.main(d)
            self.assertEqual(json.loads(f.read_text())['through'],'2026-01-02')
    def test_continuations_request_the_article_schema_on_every_page(self):
        # Reproduce a default Dublin Core response on page two when the
        # caller forgets the format, even though the server returns XML.
        calls=[]
        def server(args):
            calls.append(args)
            n=len(calls)
            if args.get('metadataPrefix')!='oai_kci':
                return page(n,'',3).replace('article-title','title').replace('article-id','id')
            return page(n,('a&amp;b','second','')[n-1],3)
        with patch.object(o,'ask',side_effect=server),patch.object(o.time,'sleep'):
            rows=o.day('2026-12-10',time.time())
        self.assertIsNotNone(rows)
        self.assertEqual(len(rows),3)
        self.assertEqual(calls[0],dict(verb='ListRecords',metadataPrefix='oai_kci',set='ARTI',
                                      **{'from':'2026-12-10','until':'2026-12-10'}))
        for token,call in zip(('a&b','second'),calls[1:]):
            self.assertEqual(call,dict(verb='ListRecords',metadataPrefix='oai_kci',set='ARTI',resumptionToken=token))
    def test_arti_set_and_compatibility(self):
        error='<OAI-PMH><error code="badArgument"/></OAI-PMH>'
        with patch.object(o,'ask',side_effect=[error,error,page()]) as ask,patch.object(o.time,'sleep'):
            self.assertEqual(o.list_page('2026-01-01','opaque'),page())
            token={'verb':'ListRecords','resumptionToken':'opaque'}
            self.assertEqual([q.args[0] for q in ask.call_args_list],
                [dict(token,set='ARTI',metadataPrefix='oai_kci'),dict(token,metadataPrefix='oai_kci'),token])
    def test_incomplete_second_page_never_counts_as_a_complete_day(self):
        bad=page(2,'',2).replace('article-title','title').replace('article-id','id')
        self.assertIsNone(self.read(page(1,'a&amp;b',2),bad))
        self.assertIsNone(self.read(page(1,'a&amp;b',2),page(2,'',2).replace('ART123456782','invalid')))
    def test_bad_token_is_not_retried_as_a_different_format(self):
        err='<OAI-PMH><error code="badResumptionToken"/></OAI-PMH>'
        self.assertIsNone(self.read(page(1,'a&amp;b',2),err))
    def test_changed_size_is_retried(self):
        self.assertIsNone(self.read(page(1,'a&amp;b',3),page(2,'',2)))
    def test_gap_is_repaired_without_polling_good_dates_twice(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json';f.write_text('{"through":"2026-01-01"}')
            row=o.records(page())[0]
            with patch.object(o,'day',side_effect=[None,[row],[],None,None,None,None]):o.main(d)
            state=json.loads(f.read_text())
            self.assertEqual(state['through'],'2026-01-01')
            self.assertEqual(state['covered'],['2026-01-03','2026-01-04'])
            self.assertEqual(json.loads((Path(d)/'law/2026-11.json').read_text())[0]['id'],row['id'])
            with patch.object(o,'day',side_effect=[[],None,None,None,None]) as poll:o.main(d)
            self.assertEqual([x.args[0] for x in poll.call_args_list[:3]],['2026-01-02','2026-01-05','2026-01-06'])
            self.assertEqual(poll.call_count,5)
            state=json.loads(f.read_text()); self.assertNotIn('covered',state)
            self.assertEqual(state['through'],'2026-01-04')
    def test_backfill_never_overwrites_a_later_correction(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'state.json'; f.write_text('{"through":"2026-03-02","first":"2026-03-01"}')
            row=o.records(page())[0];o.archive(d,[row])
            with patch.object(o,'day',side_effect=[[{**row,'m':'10'}],None,None]),patch.object(o.time,'sleep'):
                o.go_back(d)
            self.assertFalse((Path(d)/'law/2026-10.json').exists())
            self.assertEqual(len(json.loads((Path(d)/'law/2026-11.json').read_text())),1)
    def test_consecutive_gaps_do_not_starve_newer_days(self):
        import datetime
        class Clock(datetime.datetime):
            @classmethod
            def now(cls,tz=None):
                return cls(2026,12,14,5,tzinfo=tz)
        with tempfile.TemporaryDirectory() as d, patch.object(o.datetime,'datetime',Clock):
            state=Path(d)/'state.json'
            state.write_text('{"through":"2026-12-09"}')
            row=o.records(page())[0]
            newer={**row,'m':'11','d':'2026-12-13'}
            older={**row,'m':'10','d':'2026-12-12'}
            with patch.object(o,'day',side_effect=[None,None,[newer],[older]]) as poll:
                o.main(d)
            self.assertEqual([x.args[0] for x in poll.call_args_list],
                ['2026-12-10','2026-12-11','2026-12-13','2026-12-12'])
            receipt=json.loads(state.read_text())
            self.assertEqual(receipt['through'],'2026-12-09')
            self.assertEqual(receipt['covered'],['2026-12-12','2026-12-13'])
            self.assertEqual(json.loads((Path(d)/'new.json').read_text()),[newer])
            with patch.object(o,'day',side_effect=[[{**older,'d':'2026-12-10'}],[]]) as poll:
                o.main(d)
            self.assertEqual(poll.call_count,2)
            self.assertEqual(json.loads(state.read_text())['through'],'2026-12-13')
            self.assertFalse((Path(d)/'law/2026-10.json').exists())
            self.assertEqual(json.loads((Path(d)/'law/index.json').read_text())['months'],{'2026-11':1})
    def test_invalid_publication_month_does_not_break_month_validation(self):
        with tempfile.TemporaryDirectory() as d:
            o.archive(d,[{**o.records(page())[0],'m':'13'}])
            self.assertNotIn('m',json.loads((Path(d)/'law/2026-00.json').read_text())[0])
    def test_an_answer_cut_short_is_asked_for_again(self):
        whole=page().encode()
        with patch.object(o.urllib.request,'urlopen',side_effect=[io.BytesIO(whole[:-40]),io.BytesIO(whole)]) as sent, patch.object(o.time,'sleep'):
            self.assertEqual(o.ask({}),page())
        self.assertEqual(sent.call_count,2)
    def test_an_answer_with_broken_characters_is_asked_for_again_but_one_character_never_keeps_the_day_out(self):
        whole=page().encode();broken=whole.replace('연구'.encode(),'연구'.encode()[:-1])
        def asked(*answers):
            with patch.object(o.urllib.request,'urlopen',side_effect=map(io.BytesIO,answers)) as sent, patch.object(o.time,'sleep'):
                return o.ask({}),sent.call_count
        self.assertEqual(asked(broken,whole),(page(),2))
        kept,times=asked(broken,broken,broken)   # (as KCI holds it)
        self.assertEqual((o.records(kept)[0]['t'],times),('행정법 연\ufffd',3))
        self.assertEqual(asked(kept.encode()),(kept,1))   # (sent whole with the mark for a lost character in it: asking again brings the same)
        # (in another encoding no journal would be one of law, and the day would pass for one without law papers)
        self.assertEqual(asked(*[page().replace('행정법 연구','행정법 연구 '*20).encode('cp949')]*3),(None,3))
    def test_diagnostics_do_not_disclose_the_token(self):
        with patch('builtins.print') as out:
            self.assertIsNone(self.read(page(1,'a&amp;b',2),page(1,'',2)))
        self.assertIn('duplicate record',str(out.call_args))
        self.assertNotIn('a&b',str(out.call_args))
class TestBigDays(unittest.TestCase):
    """KCI at times stamps more records on one day than a night can read (7,061 on 2026-11-29, some 50,000 on 2026-06-17).
    A made-up KCI, ten to a page and a minute a page, on nights that have time for some 40 pages. As the real one, it gives a
    day's records by their numbers, and its continuation names the next one's."""
    def setUp(self):
        self.d,self.records,self.now,self.size=self.enterContext(tempfile.TemporaryDirectory()),{},time.time(),10
        self.fields='<article-categories>법학</article-categories><journal-name>공법연구</journal-name><pub-year>2026</pub-year><pub-mon>12</pub-mon>'
        Path(self.d,'state.json').write_text('{"through":"2026-11-30","back":"2013-03-21"}')
        for of,name,to in [(o,'ask',self.ask),(o.time,'time',lambda:self.now),(o.time,'sleep',lambda s:None)]:
            self.enterContext(patch.object(of,name,to))
    def fill(self,day,n):
        first=sum(map(len,self.records.values()))
        self.records['2026-12-%02d'%day]=list(range(first,first+n))
    def ask(self,params):
        self.now+=60
        day,at=params.get('from'),0
        if token:=params.get('resumptionToken'):
            day,_,_,at=token.split(':')
            if self.refusal and (not self.asked or self.asked[-1][0]!=day): return self.refusal
        self.asked.append((day,int(at)))
        rows=[n for n in self.records.get(day,()) if n>=int(at)]
        if not rows: return '<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>'
        return '<OAI-PMH><ListRecords>'+''.join(
            f'<record><header><identifier>{n}</identifier><datestamp>{day}</datestamp></header><metadata><article article-id="ART{n:09d}">'
            f'<article-title>글 {n}</article-title>{self.fields}</article></metadata></record>' for n in rows[:self.size])+(
            f'<resumptionToken>{day}:{day}:{self.size}:{rows[self.size]}</resumptionToken>' if len(rows)>self.size else '')+'</ListRecords></OAI-PMH>'
    def night(self,day,refusal=None,pages=40):
        """the night of that day, which reads up to the day before → through"""
        self.asked,self.refusal=[],refusal
        with patch.object(o,'COUNTS',{}),patch.object(o,'BUDGET',pages*60),patch.object(o,'korea_today',return_value=o.datetime.date(2026,12,day)): o.nightly(self.d)
        self.state=json.loads(Path(self.d,'state.json').read_text())
        return self.state['through'][5:]
    def held(self):
        return sorted(int(r['id'][3:]) for f in Path(self.d,'law').glob('????-??.json') for r in json.loads(f.read_text()))
    def assertNoneLost(self):
        self.assertEqual(self.held(),sorted(n for of in self.records.values() for n in of))
        self.assertNotIn('newparts',self.state)
    def test_it_goes_on_the_next_night_after_the_newer_days(self):
        self.fill(1,500);self.fill(2,30)
        self.assertEqual(self.night(2),'11-30')
        self.assertEqual(self.night(3),'12-02')
        self.assertEqual([day for day,_ in self.asked[:4]],['2026-12-02']*3+['2026-12-01'])
        self.assertLess(len(self.asked),20)
        self.assertNoneLost()
    def test_two_in_a_row_are_both_read_in_the_end(self):
        for day,n in enumerate((500,500,30,30,30),1): self.fill(day,n)
        self.assertEqual([self.night(day) for day in (2,3,4,5,6)][-1],'12-05')
        self.assertNoneLost()
    def test_a_continuation_kci_no_longer_takes_costs_the_reading_never_the_day(self):
        for refusal in ('<OAI-PMH><error code="badResumptionToken"/></OAI-PMH>','<OAI-PMH><error code="badArgument"/></OAI-PMH>',
                        '<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>','<OAI-PMH><ListRecords/></OAI-PMH>','<OAI-PMH>'):
            with self.subTest(refusal=refusal):
                self.doCleanups();self.setUp()
                for day,n in enumerate((300,3,3),1): self.fill(day,n)
                self.assertEqual(self.night(2,pages=20),'11-30')
                self.assertEqual([self.night(day,refusal) for day in (3,4)][-1],'12-03')
                self.assertNoneLost()
                self.doCleanups();self.setUp();self.fill(1,300)   # (nor a day read again)
                Path(self.d,'state.json').write_text('{"through":"2026-12-01","back":"2013-03-21","again":["2026-12-01"]}')
                self.night(2,pages=20);self.night(2,refusal);self.night(2,refusal)
                self.assertNotIn('again',self.state)
                self.assertNoneLost()
    def test_a_field_kci_no_longer_sends_is_not_a_day_without_law_papers(self):
        self.size=100;self.fill(1,300);whole=self.fields
        for name in ('article-categories','journal-name','pub-year'):
            self.fields=whole.replace(name,'renamed')
            self.assertEqual(self.night(2),'11-30')
            self.assertTrue(all(r.get('j') and r.get('y') for r in json.loads(Path(self.d,'new.json').read_text())))   # (nor put in with less)
        self.fields=whole
        self.assertEqual(self.night(2),'12-01')
        self.assertNoneLost()
    def test_a_page_of_one_journal_that_has_no_subject_does_not_hold_the_day_back(self):
        self.size=100;self.fill(1,300);ask,of=self.ask,'<article-categories>법학</article-categories>'
        with patch.object(o,'ask',lambda params:ask(params).replace('' if 'resumptionToken' in params else of,'')):
            self.assertEqual(self.night(2),'12-01')
        self.assertNoneLost()
    def test_titles_sent_empty_are_not_a_day_without_law_papers_but_one_paper_without_does_not_hold_the_day_back(self):
        self.size=100;self.fill(1,300);ask=self.ask
        def without(which):
            return patch.object(o,'ask',lambda params:re.sub(f'(<article-title>)글 ({which})<',r'\1<',ask(params)))
        with without(r'\d+'): self.assertEqual(self.night(2),'11-30')
        with without('7'): self.assertEqual(self.night(2),'12-01')
        self.records['2026-12-02']=[self.records['2026-12-01'].pop(7)]   # (KCI gives a record again on the day it is changed)
        self.assertEqual(self.night(3),'12-02')
        self.assertNoneLost()
    def test_a_day_kci_never_gives_whole_waits_with_those_to_be_read_again_after_a_week(self):
        # (as 2019-05-12: one record KCI cannot show, and it answers nothing for the page it is on)
        for day in range(1,11): self.fill(day,30)
        ask=self.ask
        with patch.object(o,'ask',lambda params:None if params.get('resumptionToken','').endswith(':10') else ask(params)):
            self.assertEqual([self.night(day) for day in range(2,11)],['11-30']*7+['12-08','12-09'])
        self.assertEqual(self.state['again'],['2026-12-01'])
        self.assertNotIn(('2026-12-01',0),self.asked)   # (it is not begun again for it)
        with patch.object(o,'ask',return_value='<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>'): self.night(11)
        self.assertEqual(self.state['again'],['2026-12-01'])   # (KCI in trouble has none for any day: that is no answer for this one)
        self.assertEqual(self.held(),[n for n in range(270) if not 10<=n<30])
        self.assertEqual(self.night(11),'12-10')
        self.assertNotIn('again',self.state)
        self.assertNoneLost()
    def test_a_day_given_short_without_a_word_is_whole_a_week_later(self):
        for day in range(1,9): self.fill(day,30)
        late=self.records['2026-12-01'][15:];del self.records['2026-12-01'][15:]
        self.assertEqual(self.night(2),'12-01')
        self.records['2026-12-01']+=late
        self.assertEqual([self.night(day) for day in range(3,9)][-1],'12-07')
        self.assertEqual([n for n in late if n in self.held()],[])
        self.assertEqual(self.night(9),'12-08')
        self.assertNotIn('again',self.state)
        self.assertNoneLost()
    def test_one_record_sent_amiss_keeps_no_other_paper_of_its_day_out(self):
        ask=self.ask
        for whole,amiss in ((r'<metadata>.*?</metadata>',''),(r'<article-title>.*?</article-title>',''),('ART000000015','none')):
            with self.subTest(whole=whole):
                self.doCleanups();self.setUp()
                for day in range(1,11): self.fill(day,30)
                sent=lambda params:re.sub('(<identifier>15<.*?)'+whole,r'\1'+amiss,ask(params),count=1)
                with patch.object(o,'ask',sent):
                    self.assertEqual(self.night(2),'11-30')
                    self.assertEqual(self.held(),[n for n in range(30) if n!=15])   # (that very night)
                    self.assertEqual([self.night(day) for day in range(3,11)][-1],'12-09')
                self.assertEqual(self.state['again'],['2026-12-01'])
                self.night(11)
                self.assertNotIn('again',self.state)
                self.assertNoneLost()
        self.doCleanups();self.setUp();self.fill(1,500)   # (nor those of a day longer than a night)
        for day in (2,3,4): self.fill(day,3)
        with patch.object(o,'ask',sent): self.assertEqual([self.night(day) for day in (2,3)],['11-30']*2)
        self.assertEqual(self.held(),[n for n in range(503) if n!=15])
        self.assertEqual([self.night(day) for day in (4,5)][-1],'12-04')
        self.assertNoneLost()
    def test_a_paper_changed_while_its_day_waits_is_not_put_back_as_it_was(self):
        for day in range(1,14): self.fill(day,30)
        ask=self.ask
        stuck=lambda params:None if params.get('resumptionToken','').endswith(':10') else ask(params)
        with patch.object(o,'KEEP_DAYS',3), patch.object(o,'ask',stuck):   # (its change is no longer in new.json when the day is whole)
            for day in range(2,10): self.night(day)
            self.records['2026-12-09'].insert(0,self.records['2026-12-01'].pop(5));self.fields+='<volume>9</volume>'
            for day in range(10,14): self.night(day)
        with patch.object(o,'KEEP_DAYS',3): self.night(14)
        self.assertNotIn('again',self.state)
        self.assertEqual([r.get('v') for r in json.loads(Path(self.d,'law/2026-12.json').read_text()) if r['id']=='ART000000005'],['9'])
        self.assertNoneLost()
    def test_kci_not_answering_for_longer_than_a_week_passes_over_no_day(self):
        for nothing in (None,'<OAI-PMH><error code="noRecordsMatch"/></OAI-PMH>'):
            with self.subTest(nothing=nothing):
                self.setUp();self.fill(1,30)
                with patch.object(o,'ask',return_value=nothing):
                    self.assertEqual({self.night(day) for day in range(2,14)},{'11-30'})
                for day in range(2,14): self.fill(day,30)
                self.assertEqual(self.night(14),'12-13')
                self.assertNoneLost()
    def test_no_records_at_all_is_asked_again_until_a_later_day_has_some(self):
        # (KCI in trouble, or a set by another name: the day passed for one without papers, for good)
        for day,n in ((1,3),(2,0),(3,0),(4,3)): self.fill(day,n)
        self.assertEqual([self.night(day) for day in (2,3,4)],['12-01']*3)
        self.fill(2,3)
        self.assertEqual(self.night(5),'12-04')
        self.assertEqual([day for day,_ in self.asked][:3],['2026-12-02','2026-12-03','2026-12-04'])
        self.assertNoneLost()
unittest.main(buffer=True)   # (a "::warning::" of a made-up night would stand on the page of the real one)
