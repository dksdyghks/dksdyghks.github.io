"""조문 연혁 made from the history of a small mirror on this disk, by the clone the nightly work makes of it (texts not fetched until read):
each article's changes, a week with one more promulgation, and a mirror gone half way, which leaves the record there was."""
import io, json, os, subprocess, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch

TOOL = Path(__file__).parent / 'site/shelf/_tools/law_hist.py'
sys.path.insert(0, str(TOOL.parent))
import law_index
GIT = ['git', '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'uploadpack.allowFilter=true']


def version(day, *articles):
    return f"---\n제목: 가상법\n법령구분: 법률\n공포일자: '{day}'\n공포번호: '00{day[:4]}'\n시행일자: '{day}'\n---\n# 가상법\n" + ''.join(
        f'\n##### 제{no}조 ({title})\n\n{text}\n' for no, title, text in articles) + '\n## 부칙\n\n이 법은 공포한 날부터 시행한다.\n'


class LawHistory(unittest.TestCase):
    def setUp(self):
        held = tempfile.TemporaryDirectory()
        self.addCleanup(held.cleanup)
        self.dir = Path(held.name)
        self.mirror, self.shelf = self.dir / 'mirror', self.dir / 'shelf'
        self.law = self.mirror / 'kr/가상법/법률.md'
        self.law.parent.mkdir(parents=True)
        self.shelf.mkdir()
        self.git(self.mirror, 'init', '-q', '-b', 'main')
        self.git(self.mirror, 'config', 'uploadpack.allowFilter', 'true')
        (self.shelf / 'laws.js').write_text("const ABBR = {};\nconst CORE_NAMES = ['가상법'];\n")
        (self.shelf / 'research.js').write_text("export const FIELDS = [\n  ['가상법'],\n];\n")
        (self.shelf / 'lawidx.json').write_text('{"가상법":["가상법",""]}')
        self.promulgate('2001-01-01', '제정', (1, '목적', '이 법은 옛 일을 정한다.'), (2, '정의', '"가상"이란 없는 것을 말한다.'))
        self.promulgate('2010-05-05', '일부개정', (1, '목적', '이 법은 새 일을 정한다.'), (2, '정의', '"가상"이란 없는 것을 말한다.'))

    def git(self, at, *args):
        subprocess.run([*GIT, '-C', at, *args], check=True, capture_output=True, env={**os.environ, 'GIT_AUTHOR_DATE': getattr(self, 'day', '2001-01-01') + 'T00:00:00Z'})

    def promulgate(self, day, kind, *articles):
        self.day = day
        self.law.write_text(version(day, *articles))
        self.git(self.mirror, 'add', '-A')
        self.git(self.mirror, 'commit', '-q', '-m', f'법률: 가상법 ({kind})')

    def clone(self, name):
        self.git(self.dir, 'clone', '-q', '--filter=blob:none', '--no-checkout', f'file://{self.mirror}', name)
        return self.dir / name

    def make(self, clone):
        return subprocess.run([sys.executable, '-B', TOOL, clone, self.shelf, self.shelf / 'lawhist'], capture_output=True, text=True)

    def record(self):
        return {str(p.relative_to(self.shelf)): p.read_text() for p in (self.shelf / 'lawhist').rglob('*.json')}

    def test_each_week(self):
        got = self.make(self.clone('one'))
        self.assertEqual(got.returncode, 0, got.stderr)
        arts = json.loads(self.record()['lawhist/가상법/법률/0.json'])['arts']
        self.assertEqual([(e['d'], e['text']) for e in arts['1']], [('2010-05-05', '이 법은 새 일을 정한다.'), ('2001-01-01', '이 법은 옛 일을 정한다.')])
        self.assertEqual(len(arts['2']), 1)
        self.assertEqual(json.loads(self.record()['lawhist/index.json'])['laws'], {'가상법': ['법률', 2, '2001-01-01', '2010-05-05', 2]})
        self.promulgate('2026-12-01', '일부개정', (1, '목적', '이 법은 더 새 일을 정한다.'), (2, '정의', '"가상"이란 없는 것을 말한다.'))
        self.assertEqual(self.make(self.clone('two')).returncode, 0)
        self.assertEqual(json.loads(self.record()['lawhist/index.json'])['laws']['가상법'][1:4], [3, '2001-01-01', '2026-12-01'])
        self.assertEqual(len(json.loads(self.record()['lawhist/가상법/법률/0.json'])['arts']['1']), 3)

    def test_a_mirror_gone_half_way(self):
        self.assertEqual(self.make(self.clone('one')).returncode, 0)
        before = self.record()
        self.promulgate('2026-12-01', '일부개정', (1, '목적', '이 법은 더 새 일을 정한다.'), (2, '정의', '"가상"이란 없는 것을 말한다.'))
        clone = self.clone('two')   # (its commits and trees are here, and of the texts the last alone)
        self.git(clone, 'show', 'HEAD:kr/가상법/법률.md')
        self.mirror.rename(self.dir / 'gone')
        self.assertNotEqual(self.make(clone).returncode, 0)
        self.assertEqual(self.record(), before)


class LawNames(unittest.TestCase):
    def test_a_name_with_a_broken_character_is_not_one_with_the_character_left_out(self):
        whole = version('2001-01-01').replace('가상법', '가상 헌법').encode()
        with tempfile.TemporaryDirectory() as d:
            listing, index = Path(d, 'files'), Path(d, 'lawidx.json')
            listing.write_text('가상헌법/법률.md\n')

            def name(head):
                with patch.object(law_index.urllib.request, 'urlopen', return_value=io.BytesIO(head)):
                    law_index.main(listing, index)
                return json.loads(index.read_text())['가상헌법'][0]
            broken = whole.replace('헌'.encode(), '헌'.encode()[:-1])
            self.assertEqual(name(broken), '가상헌법')   # (the folder's name, and asked for again the next week)
            self.assertEqual(name(whole[:-3]), '가상 헌법')   # (the head is cut anywhere: a character at its end is no matter)


if __name__ == '__main__':
    unittest.main()
