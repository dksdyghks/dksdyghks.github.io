#!/usr/bin/env python3
"""The homepage's faces, served from this site and cut to the exact letters the page sets in them.

  display     the name, headings, menu, dates   Outfit (variable, 400-800), Latin only
  serif (ko)  the works' titles                 Noto Serif KR 400 / 600
  serif (en)  the works' titles                 Source Serif 4 400 / 600 (static instances, optical size fixed)
  text (ko)   the Korean page's Hangul          Pretendard Variable, one file cut to the letters the page sets
  text        everything else                   Pretendard (fonts/pretendard, its own dynamic subset)

The rules are inlined in the page and the files sit next to it, each a few to a few dozen KB, so nothing waits on
another site. All are under the SIL Open Font License 1.1. A cut-down copy is a modified version, so the files carry
their own family names where the original reserves its name (Yohan Display, Yohan Serif EN) while keeping the
original copyright and license records; LICENSE.txt in fonts/home/ has the notices. Files are named by content hash.

The uncut sources are not in this repository (two of them are 14 MB each): they are read from fonts-src/ beside this
file if it exists, else from $HOME_FONTS_SRC, else from /home/user/yohan-ahn/fonts-src; one that is missing and has an
address below is fetched once and kept there.
"""
import hashlib
import io
import json
import re
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

import os
HERE = Path(__file__).resolve().parent
SRC = HERE / 'fonts-src' if (HERE / 'fonts-src').exists() else Path(os.environ.get('HOME_FONTS_SRC', '/home/user/yohan-ahn/fonts-src'))
OUT = HERE.parents[1] / 'fonts' / 'home'   # (build() is told where the site is being written)
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
SOURCES = {  # what Google Fonts serves for these requests (fetched once, kept in the sources' folder)
    'outfit-latin.woff2': ('css', 'https://fonts.googleapis.com/css2?family=Outfit:wght@100..900&display=swap'),
    'ss4-latin.woff2': ('url', 'https://fonts.gstatic.com/s/sourceserif4/v15/vEFI2_tTDB4M7-auWDN0ahZJW1gb8tc.woff2'),
    # the same release as fonts/pretendard (1.3.9), from its npm package
    'PretendardVariable.woff2': ('npm', 'https://registry.npmjs.org/pretendard/-/pretendard-1.3.9.tgz',
                                 'package/dist/web/variable/woff2/PretendardVariable.woff2'),
}
# Hangul (syllables, jamo, compatibility jamo) and CJK punctuation: the Korean text face is asked for by these; a letter
# in them that the cut does not hold is drawn by Pretendard's own files, letter by letter
HANGUL_RANGE = 'U+1100-11FF,U+2015,U+3000-303F,U+3130-318F,U+AC00-D7A3'
HANGUL = lambda c: 0x1100 <= ord(c) <= 0x11FF or ord(c) == 0x2015 or 0x3000 <= ord(c) <= 0x303F or 0x3130 <= ord(c) <= 0x318F or 0xAC00 <= ord(c) <= 0xD7A3
ASCII = ''.join(map(chr, range(0x20, 0x7F)))
PUNCT = ' ‘’“”–—…·'
HAND = 'Welcome'  # the letters set in the hand


class _Text(HTMLParser):
    """Text of each view, split by the face it is set in (.stmt and .h use the serif, .name the signature)."""
    VOID = {'br', 'img', 'meta', 'link', 'input', 'hr', 'source', 'path', 'circle', 'rect', 'use', 'wbr'}

    def __init__(self):
        super().__init__()
        self.stack, self.view, self.out = [], None, {}

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get('class') or '').split()
        if a.get('id') in ('view-ko', 'view-en'):
            self.view = a['id'][5:]
        if tag in self.VOID:
            return
        serif = {'ttl', 'edu-ttl', 'course-list', 'edu-school'}  # the works' titles, the courses and (12.19) the schools' names
        # the name (and the name in the other language beneath it) has faces of its own, cut to its letters; the English
        # welcome letter is set in the reading face
        # (12.19) the name and the sheets' headings: a display cut of the serif (its largest optical size)
        disp = {'name', 'h'}
        self.stack.append('disp' if disp & set(cls) else 'serif' if serif & set(cls) else None)

    def handle_endtag(self, tag):
        if tag not in self.VOID and self.stack:
            self.stack.pop()

    def handle_data(self, data):
        roles = [r for r in self.stack if r]
        if roles and self.view:
            self.out[(self.view, roles[-1])] = self.out.get((self.view, roles[-1]), '') + data


def _fetch(name):
    f = SRC / name
    if f.exists():
        return f.read_bytes()
    kind, url, *member = SOURCES[name]
    if kind == 'npm':
        import tarfile
        tgz = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120).read()
        data = tarfile.open(fileobj=io.BytesIO(tgz)).extractfile(member[0]).read()
        SRC.mkdir(exist_ok=True)
        f.write_bytes(data)
        return data
    if kind == 'css':
        css = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read().decode()
        url = css.rsplit('url(', 1)[1].split(')', 1)[0]   # (the last block is the Latin one)
    data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=120).read()
    SRC.mkdir(exist_ok=True)
    f.write_bytes(data)
    return data


def _gf(family, text):
    """A Google Fonts face cut by Google to the given letters (fetched once per letter set, kept in fonts-src/)."""
    url = f'https://fonts.googleapis.com/css2?family={family}&text={urllib.parse.quote(text)}&display=swap'
    f = SRC / f'gf-{hashlib.sha256(url.encode()).hexdigest()[:12]}.woff2'
    if not f.exists():
        css = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read().decode()
        SRC.mkdir(exist_ok=True)
        f.write_bytes(urllib.request.urlopen(urllib.request.Request(css.split('url(', 1)[1].split(')', 1)[0], headers={'User-Agent': UA}), timeout=120).read())
    return f.read_bytes()


def _rename(font, family, style):
    """A modified OFL font may not use a reserved name: give the cut its own family name, keep copyright/licence."""
    name = font['name']
    keep = {0, 7, 8, 9, 11, 12, 13, 14}
    name.names = [r for r in name.names if r.nameID in keep]
    ps = family.replace(' ', '') + '-' + style.replace(' ', '')
    for nid, val in ((1, family), (2, 'Regular'), (3, ps + ';0128.kr'), (4, f'{family} {style}'.strip()), (6, ps),
                     (10, 'A cut of the original font for 0128.kr (SIL Open Font License 1.1).')):
        name.setName(val, nid, 3, 1, 0x409)
    if 'CFF ' in font:
        font['CFF '].cff.fontNames = [ps]


def _cut(data, chars, family, style, instance=None, rename=True, keep_axis=False):
    from fontTools.ttLib import TTFont
    from fontTools import subset
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)  # same input, same bytes, same file name
    if instance and keep_axis:
        # an axis kept as a range (the reading face's optical size): cut the letters first, then pin the rest (pinning
        # first trips on a variable font's .notdef)
        sub = _cut(data, chars, family, style, rename=False)
        from fontTools.varLib.instancer import instantiateVariableFont
        font = instantiateVariableFont(TTFont(io.BytesIO(sub), recalcTimestamp=False), instance)
        if rename:
            _rename(font, family, style)
        font.flavor = 'woff2'
        buf = io.BytesIO()
        font.save(buf)
        return buf.getvalue()
    if instance:
        from fontTools.varLib.instancer import instantiateVariableFont
        font = instantiateVariableFont(font, instance)
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.hinting = False
    opts.name_IDs = ['*']
    opts.name_languages = [0x409]
    opts.notdef_outline = True
    opts.layout_features = ['*']
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted({ord(c) for c in chars}))
    sub.subset(font)
    if rename:
        _rename(font, family, style)
    font.flavor = 'woff2'
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()


def _views(html):
    """The two views' markup only (not the script after them, whose strings are not set in this face)."""
    i = html.index('id="view-ko"')
    j = html.find('<script', i)
    return html[i:j if j > 0 else len(html)]


def build(body_html, site=None):
    """Cut the faces for this page body into <site>/fonts/home. Returns (inline @font-face rules, preload links)."""
    global OUT
    if site: OUT = Path(site) / 'fonts' / 'home'
    p = _Text()
    p.feed(body_html)
    txt = lambda view, role: p.out.get((view, role), '')
    sets = {
        'display': ASCII + PUNCT + '§~',
        'serif-ko': ''.join(sorted(set(txt('ko', 'serif') + txt('ko', 'disp') + ASCII + PUNCT) - set('\n\t'))),
        'serif-disp': ''.join(sorted(set(txt('en', 'disp') + txt('ko', 'disp') + ASCII) - set('\n\t'))),
        'serif-en': ''.join(sorted(set(txt('en', 'serif') + ASCII + PUNCT) - set('\n\t'))),
        # every Hangul letter either page shows (the English page has only its 한국어 button)
        'text-ko': ''.join(sorted(c for c in set(re.sub(r'<[^>]+>', '', _views(body_html))) if HANGUL(c))) + 'GLO',  # (+ the Korean menu's LOG, in this face as its neighbours)
    }
    jobs = {
        'display': lambda: _cut(_fetch('outfit-latin.woff2'), sets['display'], 'Yohan Display', 'Variable'),
        # Noto Serif KR keeps its name: its only reserved name is 'Source', which it does not use
        'serif-ko-400': lambda: _cut((SRC / 'NotoSerifKR-400.ttf').read_bytes(), sets['serif-ko'], '', '', rename=False),
        'serif-ko-600': lambda: _cut((SRC / 'NotoSerifKR-600.ttf').read_bytes(), sets['serif-ko'], '', '', rename=False),
        'serif-en-400': lambda: _cut(_fetch('ss4-latin.woff2'), sets['serif-en'], 'Yohan Serif EN', 'Regular', {'wght': 400, 'opsz': 16}),
        'serif-en-600': lambda: _cut(_fetch('ss4-latin.woff2'), sets['serif-en'], 'Yohan Serif EN', 'SemiBold', {'wght': 600, 'opsz': 20}),
        'serif-disp': lambda: _cut(_fetch('ss4-latin.woff2'), sets['serif-disp'], 'Yohan Serif Display', 'Regular', {'wght': 400, 'opsz': 60}),
        # the mark in the menu, "0128.": the same serif at a size between the two, a touch firmer (12.19, logo direction 1)
        'serif-mark': lambda: _cut(_fetch('ss4-latin.woff2'), '0128.', 'Yohan Serif Mark', 'Medium', {'wght': 500, 'opsz': 30}),
        'text-ko': lambda: _cut(_fetch('PretendardVariable.woff2'), sets['text-ko'], 'Yohan Text KO', 'Variable'),
    }
    key = hashlib.sha256((Path(__file__).read_text() + json.dumps(sets, ensure_ascii=False)).encode()).hexdigest()[:16]
    meta = OUT / 'build.json'
    if meta.exists() and json.loads(meta.read_text()).get('key') == key and all((OUT / f).exists() for f in json.loads(meta.read_text())['files'].values()):
        files = json.loads(meta.read_text())['files']
    else:
        OUT.mkdir(parents=True, exist_ok=True)
        files = {}
        for k, job in jobs.items():
            data = job()
            files[k] = f'{k}.{hashlib.sha256(data).hexdigest()[:8]}.woff2'
            (OUT / files[k]).write_bytes(data)
        meta.write_text(json.dumps({'key': key, 'files': files, 'chars': {k: len(v) for k, v in sets.items()}}, ensure_ascii=False) + '\n')
        _license(files)
    u = lambda k: f'/fonts/home/{files[k]}'
    # (12.20) block, not swap: GitHub Pages lets a file be reused for 10 minutes only, so a later visit asks again,
    # and with swap the system faces (Batang, Georgia, Malgun Gothic) showed for that moment. With block the
    # text waits for its own face instead; every face seen on first opening is preloaded so the wait stays short.
    face = lambda fam, k, w, disp: f'@font-face{{font-family:"{fam}";font-style:normal;font-weight:{w};font-display:{disp};src:url({u(k)}) format("woff2")}}'
    css = '\n'.join([
        '/* faces served from this site (SIL OFL 1.1; notices in /fonts/home/LICENSE.txt) */',
        face('Yohan Display', 'display', '100 900', 'block'),
        face('Noto Serif KR', 'serif-ko-400', 400, 'block'),
        face('Noto Serif KR', 'serif-ko-600', 600, 'block'),
        face('Yohan Serif EN', 'serif-en-400', 400, 'block'),
        face('Yohan Serif EN', 'serif-en-600', 600, 'block'),
        face('Yohan Serif Display', 'serif-disp', 400, 'block'),
        face('Yohan Serif Mark', 'serif-mark', 500, 'block'),
        face('Yohan Text KO', 'text-ko', '45 920', 'block')[:-1] + f';unicode-range:{HANGUL_RANGE},U+47,U+4C,U+4F}}',
    ]) + '\n'
    # every face set on the first screen (both pages, phone to wide desktop) is fetched with the page;
    # the Korean serif cuts, seen first only on /ko/, are added there by build.py
    preload = ''.join(f'<link rel="preload" href="{u(k)}" as="font" type="font/woff2" crossorigin>\n'
                      for k in ('display', 'serif-mark', 'serif-disp', 'serif-en-400', 'text-ko'))
    return css, preload, files


def _license(files):
    ofl = (HERE.parents[1] / 'fonts' / 'pretendard' / 'LICENSE.txt').read_text()
    body = ofl[ofl.index('This Font Software is licensed'):]
    from fontTools.ttLib import TTFont
    rec = lambda src: TTFont(io.BytesIO(src))['name'].getDebugName(0)  # each font's own copyright record, verbatim
    notes = [
        ('display.*.woff2  (family "Yohan Display")', 'a cut of Outfit', rec(_fetch('outfit-latin.woff2'))),
        ('serif-ko-*.woff2  (family "Noto Serif KR")', 'a cut of Noto Serif KR', rec((SRC / 'NotoSerifKR-400.ttf').read_bytes())),
        ('serif-en-*.woff2  (family "Yohan Serif EN")', 'a cut of Source Serif 4', rec(_fetch('ss4-latin.woff2'))),
        ('serif-disp.*.woff2  (family "Yohan Serif Display")', 'a cut of Source Serif 4 (optical size 60)', rec(_fetch('ss4-latin.woff2'))),
        ('serif-mark.*.woff2  (family "Yohan Serif Mark")', 'a cut of Source Serif 4 (weight 500, optical size 30; the letters 0128.)', rec(_fetch('ss4-latin.woff2'))),
        ('text-ko.*.woff2  (family "Yohan Text KO")', 'a cut of Pretendard Variable', rec(_fetch('PretendardVariable.woff2'))),
    ]
    head = ('The files in this folder are cut-down copies (only the letters the page uses) of the fonts below.\n'
            'Each is a Modified Version under the SIL Open Font License 1.1 and carries its own family name.\n\n')
    head += '\n'.join(f'{f}: {what}\n  {c}\n' for f, what, c in notes)
    (OUT / 'LICENSE.txt').write_text(head + '\n' + body)
