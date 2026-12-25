"""A new issue's papers find their own pages on the societies' lists, without calling a society."""
import datetime, json, sys, tempfile, unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
sys.path.insert(0, str(Path(__file__).parent / 'site' / 'shelf' / '_tools'))
import kci_newissues as new

DAY = datetime.date(2026, 12, 24)
BOARD = dict(j='산업재산권', p='한국지식재산학회', y='2026', m='08', v='', i='84')
FIRST = dict(BOARD, id='ART000000001', t='가상 특허의 요건 - 비교법적 검토', a=['홍길동'], fp='1', lp='30')
SECOND = dict(BOARD, id='ART000000002', t='가상 상표의 범위', a=['김가상', '이가상'], fp='31', lp='58')
OLD = dict(BOARD, id='ART000000003', t='오래된 가상 논문', a=['홍길동'], fp='1', lp='20', y='2020')


def item(code, title, author, pages, when='2026년08월'):
    link = f'<a href="sub0301.html?pageNm=article&journal=1&code={code}&issue=3&Page=1">'
    return f'''<li><p class="title"><span>{link}{title}</a></span><span>{link}<!--TitleOtherLanguage1--></a></span></p>
      <p class="author">- {author}</p><p class="info">산업재산권, vol.84 <!--IssuesNo--> ({when})<span class="page">pp.{pages}</span></p></li>'''


class Site:
    """Answers by the address, and keeps what it was asked."""
    def __init__(self, *pages):
        self.pages, self.asked = pages, []

    def __call__(self, url, size, data=None):
        self.asked.append(url)
        page = int(parse_qs(urlsplit(url).query)['Page'][0])
        return ('<ul>' + (self.pages[page - 1] if page <= len(self.pages) else '') + '</ul>').encode()


class NewIssueTests(unittest.TestCase):
    def find(self, docs, site, data=None):
        data = data if data is not None else {}
        new.refresh_new_issues(docs, data, DAY, site)
        return data

    def test_each_paper_gets_its_own_number_and_old_ones_are_not_asked_for(self):
        site = Site(item(1001, '가상 특허의 요건', '홍길동', '1-30'), item(1002, '가상 상표의 범위', '이가상, 김가상', '31-58'))
        data = self.find([FIRST, SECOND, OLD], site)
        self.assertEqual(data['official'], {FIRST['id']: ['kipla', '1001', '1'], SECOND['id']: ['kipla', '1002', '1']})
        self.assertTrue(all('year=2026' in url for url in site.asked))
        self.assertEqual(len(site.asked), 3)   # (the page after the last tells that the list is over)

    def test_a_journal_is_asked_once_a_week_and_only_while_a_paper_waits(self):
        site = Site(item(1009, '다른 가상 논문', '박가상', '1-30'))
        data = self.find([FIRST], site)
        self.assertEqual(data['official'], {})
        self.find([FIRST], site, data)
        self.assertEqual(len(site.asked), 2)
        data['newIssues']['산업재산권'] = str(DAY - datetime.timedelta(days=7))
        self.find([FIRST], site, data)
        self.assertEqual(len(site.asked), 4)
        self.find([dict(FIRST, open=True)], quiet := Site())
        self.find([FIRST], quiet, {'kci': {FIRST['id']: '2026-12-01'}})
        self.find([dict(FIRST, p='다른 학회')], quiet)
        self.assertEqual(quiet.asked, [])

    def test_two_that_fit_or_a_number_already_given_join_nothing(self):
        twice = Site(item(1001, '가상 특허의 요건', '홍길동', '1-30') + item(1002, '가상 특허의 요건', '홍길동', '1-30'))
        self.assertEqual(self.find([FIRST], twice)['official'], {})
        given = {'official': {'ART000000009': ['kipla', '1001', '1']}}
        self.find([FIRST], Site(item(1001, '가상 특허의 요건', '홍길동', '1-30')), given)
        self.assertNotIn(FIRST['id'], given['official'])

    def test_same_title_by_another_author_on_other_pages_is_another_paper(self):
        self.assertFalse(new.same_paper(SECOND, ('1', '가상 상표의 범위', '박가상', '99', '120')))
        self.assertTrue(new.same_paper(SECOND, ('1', '표기가 달라진 제목', '김가상', '31', '58')))

    def test_the_publisher_of_civil_law_journals_answers_by_issue(self):
        asked = []

        def site(url, size, data):
            asked.append(parse_qs(data.decode()))
            if url.endswith('getSearchBox.asp'):
                volumes = [{'groupYear': '2026', 'groupVolm': ['116@0@20260930']}, {'groupYear': '2025', 'groupVolm': ['113@0@20251231']}]
                return json.dumps({'data': {'journalVolm': volumes}}).encode()
            papers = [dict(AKEYN='4000001', TLTO='가상 채권의 양도', AUTH='홍길동 ( Hong Gil-dong )', SPAG='3', EPAG='47')]
            return json.dumps({'data': {'resultList': papers}}).encode()
        row = dict(id='ART000000005', j='민사법학', p='한국민사법학회', t='가상 채권의 양도', a=['홍길동'], y='2026', m='09', fp='3', lp='47')
        self.assertEqual(self.find([row], site)['official'], {row['id']: ['kacl', '4000001', '1']})
        self.assertEqual([a.get('pubVN') for a in asked], [None, ['116@0@20260930']])
        school = dict(row, j='교육법학연구', p='대한교육법학회')
        self.assertEqual(self.find([school], site)['official'], {row['id']: ['ksel', '4000001', '1']})
        self.assertEqual(asked[-1]['clientKey'], ['3023'])

    def test_the_forum_of_digital_finance_writes_author_title_and_issue_in_one_line(self):
        asked = []

        def site(url, size, data=None):
            asked.append(url)
            posts = [(39, '디지털금융법연구 제4권 제1호 ㅣ 발간사, 목차, 부록 , 판권'), (36, '김가상 이가상ㅣ(영어논문) Imaginary Payment Rules(4권1호)'),
                     (35, '박가상ㅣ가상 자산의 신탁과 수탁자의 의무(4권 1호)'), (9, '박가상ㅣ가상 자산의 신탁과 수탁자의 의무(제1권 제2호)')] if 'com_board_page=1' in url else []
            link = "<a href='/default/06/07.php?com_board_basic=read_form&com_board_idx={}&&com_board_id=9'>{} </a>"
            return ''.join(link.format(*post) for post in posts).encode('cp949')
        row = dict(id='ART000000006', j='디지털금융법연구', p='사)디지털금융법포럼', t='Imaginary Payment Rules', a=['김가상', '이가상'], y='2026', m='06', fp='3')
        trust = dict(row, id='ART000000007', t='가상 자산의 신탁과 수탁자의 의무- 비교법적 검토', a=['박가상'])
        other = dict(row, id='ART000000008', t='가상 자산의 신탁과 수탁자의 의무', a=['최가상'])
        self.assertEqual(self.find([row, trust, other], site)['official'], {row['id']: ['dflf', '36', '1'], trust['id']: ['dflf', '35', '1']})
        self.assertEqual(len(asked), 2)

    def test_a_journal_at_accesson_is_read_issue_by_issue(self):
        asked = []

        def entry(kind, number, place, title, author, pages):
            v, i, fp = place.split('-')
            return f'''<a href="/kjfp/v.{v}/{i}/{fp}/{number}" class="{kind}_title" > {title} </a><span> {author}  pp.{pages}</span>
                <a href="/kjfp/assets/pdf/{number}/journal-{place}.pdf" target="pdf">PDF</a>'''

        def site(url, size, data=None):
            asked.append(url)
            older = '<a href="/kjfp/v.16/3/2025" data-no="1">'
            pages = {'/kjfp': entry('ml', 60001, '17-3-221', '가상 진술의 평가', '홍길동(가상대학교)', '221-251') + older * 2 + '<a href="/kjfp/v.17/3/2026">' + '<a href="/kjfp/v.9/1/2018">',
                     '/kjfp/v.17/3/2026': entry('ia', 60001, '17-3-221', '가상 진술의 평가', '홍길동', '221-251'),
                     '/kjfp/v.16/3/2025': entry('ia', 50001, '16-3-187', '가상 목격의 정확도', '김가상 ; 이가상', '187-218') + entry('ia', 50002, '16-3-219', '첫 쪽이 다른 글', '김가상', '221-240')}
            return pages[urlsplit(url).path].encode()
        row = dict(id='ART000000011', j='한국심리학회지:법', p='한국법심리학회', t='가상 진술의 평가', a=[], y='2026', v='17', i='3', fp='221', lp='251')   # (KCI's list of an issue names no authors)
        older = dict(row, id='ART000000012', t='가상 목격의 정확도', a=['김가상', '이가상'], y='2025', m='12', v='16', fp='187', lp='218')
        other = dict(row, id='ART000000013', t='첫 쪽이 다른 글', a=['김가상'], y='2025', m='12', v='16', fp='219', lp='240')
        namesake = dict(row, id='ART000000014', fp='301', lp='320')
        self.assertEqual(self.find([row, older, other, namesake], site)['official'], {row['id']: ['accesson', '60001', '17-3-221'], older['id']: ['accesson', '50001', '16-3-187']})
        self.assertEqual([urlsplit(u).path for u in asked], ['/kjfp', '/kjfp/v.16/3/2025', '/kjfp/v.17/3/2026'])
        # a number that is another paper's already is given to nobody
        self.assertNotIn(row['id'], self.find([row], site, {'official': {'ART000000099': ['accesson', '60001', '17-3-221']}})['official'])

    def test_a_paper_kci_numbers_later_keeps_the_file_its_title_led_to(self):
        with tempfile.TemporaryDirectory() as folder:
            Path(folder, 'early.json').write_text(json.dumps({'journals': [['가상매체법', '가상위원회', 'pac'], ['가상법학', '가상학회', 10055]], 'papers': [
                [0, '초상권과성명권의범위', '홍길동', 2025, '8001'], [0, '성명권의범위', '홍길동', 2025, '1100 2'],
                [0, '판례평석', '홍길동', 2025, '8003'], [0, '판례평석', '성춘향', 2025, '8004'], [1, '초상권의한계', '홍길동', 2025, '00000001']]}))
            row = lambda n, t, **o: dict(dict(id='ART%09d' % n, j='가상매체법', y='2025', t=t), **o)
            data = {'official': {'ART000000005': ['pac', '1', '1']}}
            new.numbered_since(folder, [row(1, '초상권과 성명권의 범위 - 비교법적 검토'), row(2, '성명권의 범위', y='2024'), row(3, '판례평석'), row(4, '초상권의 한계', j='가상법학'),
                                        row(5, '성명권의 범위'), dict(j='가상매체법', y='2025', t='성명권의 범위')], data)
            self.assertEqual(data['official'], {'ART000000005': ['pac', '1', '1'], 'ART000000001': ['pac', '8001', '1']})
            new.numbered_since(folder, [row(6, '성명권의 범위')], data)
            self.assertEqual(data['official']['ART000000006'], ['pac', '1100', '2'])   # (the whole issue)
            Path(folder, 'early.json').write_text(json.dumps({'journals': [['가상심리법', '가상학회', 'accesson']], 'papers': [[0, '진술의평가기준', '홍길동', 2025, '13406 12-1-75-202100000000001']]}))
            new.numbered_since(folder, [row(7, '진술의 평가 기준', j='가상심리법')], data)
            self.assertEqual(data['official']['ART000000007'], ['accesson', '13406', '12-1-75-202100000000001'])
        empty = {}
        new.numbered_since('/nowhere', [dict(id='ART000000001', j='가상매체법', y='2025', t='초상권의 범위')], empty)
        self.assertEqual(empty, {'official': {}})


if __name__ == '__main__':
    unittest.main()
