"""What shelf/kciq/x/ adds to the index of kci_index.py: the ways a paper is asked for that the two-letter pieces of its own
letters (p/) cannot answer. Each file is one more; p/ and m/ are as they were, an app that does not know x/ goes on without
it, and one that cannot fetch it answers from p/ alone. Made, as p/ is, from the first `base` rows: a day's refresh leaves
them as they are.

  x/h<k>.bin   the pieces of the hanja in a title, a name or a keyword, read in Hangul (憲法 → 헌법), and as a compound says it (行政立法 → 행정입법)
  x/j<k>.bin   the pieces across a space, in the title and the keywords ('기본권의 충돌' → 권의, 의충, 권충): the last letter of
               a word, with and without its particle, and the first of the next
  x/l<k>.bin   Latin words by three letters, the first with the word's beginning ('ai' → ' ai', 'esg' → ' es' 'esg')
               These three have the shape of p/ (a piece of three Latin letters in the two numbers of a piece: the first
               two letters in one, the third in the other), two lists each: the title's (with authors and journal), the rest's.
  x/d<k>.bin   the DOIs whose hash is k: u32 hash, u32 row, by the hash
  x/art.json   { article number: [row, …] }: the rows that say '제250조'
  x/year.json  { year: [row, …] }: the rows whose title names it ('1987년 헌법의 …')
  x/abbr.json  { short name: [[row, 0 title | 1 rest], …] } of terms.js SHORT
  x/spell.txt  the Hangul words of three letters or more that SPELL_FLOOR papers or more use as a keyword or in the title,
               most used first: what a question that finds nothing may have meant

The readings (hanja.js), the particles and years (kciq.js PARTICLE, YEARS) and the short names (terms.js) are the app's own, read from its files.
"""
import ast, collections, json, re, struct, unicodedata
from pathlib import Path

APP = Path(__file__).resolve().parents[1]
SHARDS = {'h': 64, 'j': 128, 'l': 128, 'd': 32}
SPELL_FLOOR = {3: 30}   # (fewer letters, more words one letter off: only those many papers say; longer ones 5)
HAN = re.compile('[\u3400-\u9fff\uf900-\ufaff]')


def table(name, what):
    return re.search(r"export const %s = '([^']*)'" % what, (APP / name).read_text(encoding='utf-8')).group(1)


PAIRS, VARIANTS, READ_AS = (table('hanja.js', x) for x in ('PAIRS', 'VARIANTS', 'READ_AS'))
READING = dict(zip(PAIRS[::2], PAIRS[1::2]))
READING.update((a, READING[b]) for a, b in zip(VARIANTS[::2], VARIANTS[1::2]))
AS_TEXT = dict(zip(READ_AS[::2], READ_AS[1::2]))
WHOLE = [(w[:len(w) // 2], w[len(w) // 2:]) for w in table('hanja.js', 'READ_WHOLE').split()]
SHORT = ast.literal_eval(re.search(r'export const SHORT = (\[.*?\n\]);', (APP / 'terms.js').read_text(encoding='utf-8'), re.S).group(1))
_source = re.search(r'^const PARTICLE = /(.*)/;$', (APP / 'kciq.js').read_text(encoding='utf-8'), re.M).group(1)
PARTICLE = re.compile(_source)
YEARS = re.compile(re.search(r'^const YEARS = /(.*)/g;$', (APP / 'kciq.js').read_text(encoding='utf-8'), re.M).group(1))


def bare(w):   # as kciq.js
    if len(w) < 3 or not '가' <= w[-1] <= '힣':
        return w
    b = PARTICLE.sub('', w)
    return b if len(b) >= 2 else re.sub('의$', '', w)


def first_sound(syl):   # 두음법칙, as naming.js: 리→이, 로→노, 녀→여
    c = ord(syl) - 0xAC00
    if not 0 <= c <= 11171:
        return syl
    lead, vowel, tail = c // 588, c % 588 // 28, c % 28
    iotized = vowel in (2, 3, 6, 7, 12, 17, 20)
    lead = (11 if iotized else 2) if lead == 5 else 11 if lead == 2 and iotized else lead
    return chr(0xAC00 + lead * 588 + vowel * 28 + tail)


def soft(s):
    return ''.join(map(first_sound, s))


def hangulize(s):   # as naming.js: one letter for each letter
    if not HAN.search(s):
        return s
    fixed = {}
    plain = ''.join(unicodedata.normalize('NFC', ch) if HAN.match(ch) else ch for ch in s)   # (不 is written with either of two codes)
    for w, r in WHOLE:
        at = plain.find(w)
        while at >= 0:
            fixed.update((at + k, y) for k, y in enumerate(r))
            at = plain.find(w, at + 1)
    read = lambda ch: AS_TEXT.get(ch) or READING.get(ch) or READING.get(unicodedata.normalize('NFC', ch))
    jamo = lambda syl, f: f(ord(syl[0]) - 0xAC00) if syl and 0 <= ord(syl[0]) - 0xAC00 <= 11171 else -1
    lead, tail = (lambda x: jamo(x, lambda c: c // 588)), (lambda x: jamo(x, lambda c: c % 28))
    out, prev = [], ''
    for i, ch in enumerate(s):
        r = (fixed.get(i) or read(ch)) if HAN.match(ch) else None
        following = s[i + 1] if i + 1 < len(s) else ''
        if r and i not in fixed and plain[i] == '不':
            r = '부' if following and HAN.match(following) and lead(read(following) or '') in (3, 12) else '불'
        begins = not prev or unicodedata.category(prev)[0] not in 'LN' or (plain[i] == '論' and following and plain[i + 1] in '叢集文壇考攷')
        if r:
            y = first_sound(r) if begins and i not in fixed else r
            if not begins and i not in fixed and y in '렬률' and out and tail(out[-1]) in (0, 4):
                y = '열' if y == '렬' else '율'
            out.append(y)
        else:
            out.append(ch)
        prev = ch
    return ''.join(out)


def latin(words):   # a Latin word's three-letter pieces, its beginning marked with a space
    out = set()
    for w in words:
        for run in re.findall('[a-z]{2,}', w):
            run = ' ' + run
            out.update(run[i:i + 3] for i in range(len(run) - 2))
    return out


def joints(words):   # the pieces across the spaces between words, each with Hangul on one side at least
    out = set()
    for a, b in zip(words, words[1:]):
        for last in {a[-1], bare(a)[-1]}:
            p = last + b[0]
            if re.fullmatch('[가-힣][가-힣a-z]|[a-z][가-힣]', p):
                out.add(p)
    return out


def hash32(s):   # hash_of of kci_index.py before the shard is taken
    h = 0
    for ch in s:
        h = (h * 31 + ord(ch)) & 0xFFFFFFFF
    return h


def packed(letter, lists, varint):
    """pieces → (rows of the title, rows of the rest), as shard files shaped like p/."""
    n = SHARDS[letter]
    shards = [[] for _ in range(n)]
    for p in sorted(lists):
        shards[hash32(p) % n].append(p)
    for k, found in enumerate(shards):
        head, data = bytearray(struct.pack('<H', len(found))), bytearray()
        for p in found:
            key = (ord(p[0]) | ord(p[1]) << 8, ord(p[2])) if len(p) == 3 else (ord(p[0]), ord(p[1]))
            head += struct.pack('<HH', *key)
            for held in lists[p]:
                start, last = len(data), 0
                for i in held:
                    varint(i - last, data)
                    last = i
                head += struct.pack('<II', len(data) - start, len(held))
        yield 'x/%s%d.bin' % (letter, k), bytes(head + data)


def more_files(rows, journals, words, pieces, varint):
    """name → bytes, of the same rows (columns as in m/) kci_index.base_files is given."""
    lists = {k: collections.defaultdict(lambda: ([], [])) for k in 'hjl'}
    articles, dois, years = (collections.defaultdict(list) for _ in range(3))
    short = collections.defaultdict(lambda: ([], []))
    used = collections.Counter()

    def put(letter, row, title, rest):
        for p in title:
            lists[letter][p][0].append(row)
        for p in rest - title:
            lists[letter][p][1].append(row)

    for i, row in enumerate(rows):
        c = row.split('\t')
        journal, whole = journals[int(c[2])][0], ' '.join(c[12:])
        head = [c[12], *c[11].split('·'), journal]
        # (the keywords: where the abstract would be after '주제어: ', or in their own column)
        kws = [w for w in re.split(r',\s*', c[13][5:] if c[13].startswith('주제어: ') else c[14] if len(c) > 14 else '') if w]
        in_title, in_rest = pieces(' '.join(head)), pieces(' '.join(c[13:]))
        read_title, read_kws = [words(hangulize(x)) for x in head], [words(hangulize(x)) for x in kws]
        if HAN.search(' '.join(head + kws)):
            def readings(texts):
                out = set()
                for x in texts:
                    for w, plain in zip(words(hangulize(x)), words(x)):
                        if w != plain:
                            out |= pieces(w) | pieces(soft(w))
                return out
            put('h', i, readings(head) - in_title, readings(kws) - in_title - in_rest)
        across = set().union(*map(joints, read_title)) - in_title
        put('j', i, across, set().union(*map(joints, read_kws)) - in_title - in_rest)
        put('l', i, latin(words(' '.join(head))), latin(words(' '.join(c[13:]))))
        text = unicodedata.normalize('NFKC', whole)
        for no in sorted(set(re.findall(r'([0-9]{1,4})\s*조', text)), key=int):
            articles[no].append(i)
        for y in sorted(set(YEARS.findall(unicodedata.normalize('NFKC', c[12])))):
            years[y].append(i)
        # (a short name within a word; the whole one however it is spaced)
        texts = [[w for y in x for w in words(hangulize(y))] for x in (head, c[13:])]
        tight = [''.join(x) for x in texts]
        for pair in SHORT:
            for name, held in ((pair[0], lambda k: any(pair[0] in w for w in texts[k])), (pair[1], lambda k: ''.join(words(pair[1])) in tight[k])):
                level = next((k for k in (0, 1) if held(k)), None)
                if level is not None and i not in short[name][0][-1:] + short[name][1][-1:]:   # (a name of two pairs, 중대재해처벌법: once)
                    short[name][level].append(i)
        doi = c[10].strip().lower()
        if doi:
            h = hash32(doi)
            dois[h % SHARDS['d']].append((h, i))
        used.update({''.join(x) for x in read_kws} | set(map(bare, read_title[0])))
    files = {}
    for letter in 'hjl':
        files.update(packed(letter, lists[letter], varint))
    for k in range(SHARDS['d']):
        files['x/d%d.bin' % k] = b''.join(struct.pack('<II', *x) for x in sorted(dois[k]))
    dumped = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    files['x/art.json'] = dumped(dict(sorted(articles.items(), key=lambda x: (int(x[0]), x[0]))))
    files['x/year.json'] = dumped(dict(sorted(years.items())))
    files['x/abbr.json'] = dumped(dict(sorted(short.items())))
    spell = sorted((-n, w) for w, n in used.items() if re.fullmatch('[가-힣]{3,12}', w) and n >= SPELL_FLOOR.get(len(w), 5))
    files['x/spell.txt'] = '\n'.join(w for _, w in spell).encode('utf-8')
    return files
