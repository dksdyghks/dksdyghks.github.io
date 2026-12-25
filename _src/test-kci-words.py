"""x/ of the word index (kci_words.py) and one row a paper (kci_index.one_each)."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'site/shelf/_tools'))
import kci_index
import kci_words


class ReadingTests(unittest.TestCase):
    def test_the_tool_reads_words_as_the_app_does(self):
        texts = []
        for block in sorted((HERE.parent / '1502/kciq/m').glob('*[05].tsv')):
            texts += [t for t in (line.split('\t')[12] for line in block.read_text(encoding='utf-8').splitlines()) if kci_words.HAN.search(t)]
        texts = texts[:3000] + ['整理解雇制', '水利權', '水利用', '自由言論理論', '討論議題', '監理事', '重量刑', '不當利得', '\uf967當利得', '不法行爲', '\uf9a8狀', '訴狀', '令狀主義', '行政立法不作爲', '比率', '法律', '論文', '刑事訴訟法論']
        words = ['선거관리위원회의', '탄핵심판에서의', '감사원에', '자유', '주의의', '법원으로부터의', '헌법재판소에게는', '제한', '회의', '강의']
        script = '''
            const [n, k] = await Promise.all([import(process.argv[1] + 'naming.js'), import(process.argv[1] + 'kciq.js')]);
            let s = ''; for await (const x of process.stdin) s += x;
            const { texts, words } = JSON.parse(s);
            console.log(JSON.stringify([texts.map(n.hangulize), texts.map((t) => n.soft(n.hangulize(t))), words.map(k.bare)]));'''
        r = subprocess.run(['node', '--input-type=module', '-e', script, (HERE / 'site/shelf').as_uri() + '/'], input=json.dumps(dict(texts=texts, words=words)),
                           capture_output=True, text=True, check=True)
        read, soft, bare = json.loads(r.stdout)
        self.assertGreater(len(texts), 500)
        self.assertEqual([kci_words.hangulize(t) for t in texts], read)
        self.assertEqual([kci_words.hangulize(t) for t in ('\uf967當利得', '不動産', '\uf967動産', '\uf967法')], ['부당이득', '부동산', '부동산', '불법'])   # (不 in either of its codes)
        for han, said in (('整理解雇制', '정리해고제'), ('水利權', '수리권'), ('水利用', '수이용'), ('自由言論理論', '자유언론이론'), ('從物理論', '종물이론'), ('判例外', '판례외'), ('現代理想', '현대이상'),
                          ('交流通商', '교류통상'), ('成立法理', '성립법리'), ('設立案內', '설립안내'), ('水上利用', '수상이용'), ('不當解雇', '부당해고')):
            self.assertEqual(kci_words.hangulize(han), said)
        self.assertEqual([kci_words.soft(t) for t in read], soft)
        self.assertEqual([kci_words.bare(w) for w in words], bare)

    def test_what_a_row_is_found_by_besides_its_words(self):
        row = '\t'.join(['ART000000001', '', '0', '202501', '1', '1', '1', '9', '0', '0', '10.1000/AB', '갑', '憲法 裁判의 기능: 1987년 이후, 2024헌나8 결정', '형법 제20조의2와 ESG', '집회 자유'])
        files = kci_words.more_files([row], [['학술지', '학회', 1]], kci_index.words, kci_index.pieces, kci_index.varint)
        self.assertEqual(json.loads(files['x/art.json']), {'20': [0]})
        self.assertEqual(json.loads(files['x/year.json']), {'1987': [0]})
        self.assertEqual(files['x/d%d.bin' % (kci_words.hash32('10.1000/ab') % 32)][4:], bytes(4))
        held = lambda letter, p: kci_words.hash32(p) % kci_words.SHARDS[letter]
        for letter, p in (('h', '헌법'), ('h', '재판'), ('j', '법재'), ('j', '판기'), ('j', '회자'), ('l', ' es'), ('l', 'esg')):
            self.assertGreater(len(files['x/%s%d.bin' % (letter, held(letter, p))]), 2, (letter, p))


class RowTests(unittest.TestCase):
    def test_a_name_printed_with_its_letters_apart_is_one_word(self):
        row = kci_index.row_of(dict(id='ART000000001', t='제목', y='2025', a=['홍 길 동', '洪 吉 童', '홍 길', '남궁 길동', '마리 홍', 'Hong Gildong']), 0)
        self.assertEqual(row.split('\t')[11], '홍길동·洪吉童·홍길·남궁 길동·마리 홍·Hong Gildong')


class OneRowTests(unittest.TestCase):
    paper = dict(j='학술지', p='학회', y='2025', v='3', i='1', fp='10', a=['갑'])

    def test_a_paper_registered_twice_stands_once(self):
        a, b = dict(self.paper, id='ART000000001', t='논문의 제목'), dict(self.paper, id='ART000000002', t='논문의 제목', ab='초록')
        self.assertEqual(kci_index.one_each([a, b]), ([b], {'ART000000001': 'ART000000002'}))
        for other in (dict(b, a=['을']), dict(b, t='논문의 제목 (2)'), dict(b, i='2')):
            self.assertEqual(kci_index.one_each([a, other]), ([a, other], {}))

    def test_a_paper_registered_under_an_issue_that_has_it_not_stands_once_with_its_authors_whole(self):
        (gone, kept), *_ = kci_index.TWICE.items()
        false = dict(self.paper, id=gone, t='논문의 제목 - 부제', a=['홍길동', '김가상'], c=3)
        true = dict(self.paper, id=kept, t='논문의 제목:부제', a=['홍길동가상대학교)'], i='2', c=5)
        self.assertEqual(kci_index.one_each([dict(false), dict(true)]), ([dict(true, a=['홍길동', '김가상'])], {gone: kept}))
        for alone in ([dict(true)], [dict(false)], [dict(false, t='다른 글'), dict(true)]):   # (a number KCI has given to something else since)
            self.assertEqual(kci_index.one_each([dict(r) for r in alone]), (alone, {}))

    def test_a_paper_registered_anew_stands_as_it_was_mended(self):
        # its pages, its title or its publisher's name: one issue has no two papers of one title and author, nor two on the same pages
        a = dict(self.paper, id='ART000000001', t='가상 판결의 검토 - 대법원 2008다1 판결', fp='1', lp='48', doi='10.1000/a')
        for b in (dict(a, fp='277', lp='322'), dict(a, t='가상 판결의 검토 - 대법원 2018다1 판결'), dict(a, t='가상 판결의 검토'), dict(a, p='사단법인 학회')):
            b['id'] = 'ART000000002'
            self.assertEqual(kci_index.one_each([dict(a), b]), ([b], {'ART000000001': 'ART000000002'}), b)
        half = dict(a, id='ART000000002', fp='48', lp='')
        self.assertEqual(kci_index.one_each([a, half]), ([a], {'ART000000002': 'ART000000001'}))
        for other in (dict(a, t='정오표: ' + a['t']), dict(a, t='전혀 다른 글'), dict(a, t='가상 판결의 검토', a=['갑', '을'])):
            other['id'] = 'ART000000002'
            self.assertEqual(kci_index.one_each([a, other]), ([a, other], {}), other)

    def test_the_number_whose_text_opens_is_kept_with_what_the_other_says(self):
        a = dict(self.paper, id='ART000000001', t='논문의 제목', open=1, c=3)
        b = dict(self.paper, id='ART000000002', t='논문의 제목', open=0, c=9, ab='초록', doi='10.1000/a')
        self.assertEqual(kci_index.one_each([a, b]), ([dict(a, c=9, ab='초록', doi='10.1000/a')], {'ART000000002': 'ART000000001'}))

    def test_a_yearly_copy_leaves_its_keywords(self):
        a, copy = dict(self.paper, id='ART000000001', t='中國 網絡 法律의 硏究'), dict(self.paper, id='', t='中 法律의 究', ab='주제어: 통신망, 규제')
        self.assertEqual(kci_index.one_each([dict(a), copy]), ([dict(a, annual_kw='통신망, 규제')], {}))
        for other in (dict(copy, t='전혀 다른 글'), dict(copy, fp='11')):
            self.assertEqual(kci_index.one_each([a, other]), ([a, other], {}))

    def test_a_yearly_copy_with_other_pages_authors_or_the_journal_s_old_name(self):
        a = dict(self.paper, id='ART000000001', t='가상 조약의 해석', a=['갑', '을'], lp='30', p='가대학교 법학연구소')
        copy = {**a, 'id': '', 'p': '법학연구소'}
        for r in (copy, dict(copy, fp='12', lp='32'), dict(copy, a=['을', '갑'])):
            self.assertEqual(kci_index.one_each([a, r]), ([a], {}), r)
        for r in (dict(copy, a=['을', '갑'], fp='12'), dict(copy, i='2'), dict(copy, t='가상 조약의 해석 (2)', fp='12')):
            self.assertEqual(kci_index.one_each([a, r]), ([a, r], {}), r)
        for old, new in kci_index.RENAMED.items():
            self.assertEqual(kci_index.annual_record(dict(copy, j=old[0], p=old[1])), dict(copy, j=new[0], p=new[1]))
        self.assertEqual(kci_index.annual_record(dict(copy, j='통상법률', p='다른 곳')), dict(copy, j='통상법률', p='다른 곳'))


if __name__ == '__main__':
    unittest.main()
