#!/usr/bin/env python3
"""The faces a 한글 file is drawn in where the device has not its own: fonts/hwp/ (all SIL Open Font License 1.1).

Lab Myeongjo A   나눔명조, for 신명조, 휴먼명조 and 바탕
Lab Myeongjo B   KoPub바탕 Light, for KoPub바탕체
Lab Marks        the signs of 특수문자 that fonts/noto-serif-kr does not hold (from Noto Serif KR)

Cut on the slices of fonts/noto-serif-kr, so a page loads only what it shows. The licences keep the names Nanum and KoPub for
the whole fonts, so the pieces have names of their own; each font's licence lies beside them.

  python3 hwp_fonts.py DIR    DIR holds NanumMyeongjo-Regular.ttf, KoPubBatang-Light.ttf, NotoSerifKR-Regular.ttf (24 MB, not
                              kept here; build.json tells which they were) and their licences as *.OFL.txt
"""
import hashlib
import io
import json
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[4]


def ranges(cps):
    """A CSS unicode-range list (U+A, U+A-B, …) for the code points given."""
    cps = sorted(set(cps))
    out, i = [], 0
    while i < len(cps):
        j = i
        while j + 1 < len(cps) and cps[j + 1] == cps[j] + 1:
            j += 1
        out.append(f'U+{cps[i]:X}' if i == j else f'U+{cps[i]:X}-{cps[j]:X}')
        i = j + 1
    return ','.join(out)


OUT = ROOT / 'fonts' / 'hwp'
span = lambda a, b: map(chr, range(ord(a), ord(b) + 1))  # noqa: E731
SIGNS = {ord(c) for c in [*span('①', '⑳'), *span('㉑', '㉟'), *span('㊱', '㊿'), *span('Ⅰ', 'Ⅻ'), *span('ⅰ', 'ⅹ'), *span('㉠', '㉻'), *span('⑴', '⒇'), *span('㈎', '㈛'), *span('ㄱ', 'ㅣ'), *span('¡', 'ÿ'),
                          *'「」『』〈〉《》【】〔〕“”‘’§※†‡¶·ㆍ…∼～–—―→←↔⇒×÷±≠≤≥°℃‰㎡№○●△▲□■◇◆☆★œŒ']} - {0xAD}
FACES = [('a', 'Lab Myeongjo A', 'NanumMyeongjo-Regular', 'nanummyeongjo'), ('b', 'Lab Myeongjo B', 'KoPubBatang-Light', 'kopubbatang')]


def slices():
    out = []
    for r in re.findall(r'font-weight:400.*?unicode-range:([^}]+)', (ROOT / 'fonts/noto-serif-kr/noto-serif-kr.css').read_text()):
        pairs = [p.replace('U+', '').split('-') for p in r.split(',')]
        out.append({c for a, *b in pairs for c in range(int(a, 16), int((b or [a])[0], 16) + 1)})
    return out


def cut(src, family, chars):
    font = TTFont(src, recalcTimestamp=False)
    for t in font['cmap'].tables:  # ∼ is in none of the three: drawn as ～
        if t.isUnicode() and 0xFF5E in t.cmap:
            t.cmap.setdefault(0x223C, t.cmap[0xFF5E])
    have = sorted(set(chars) & set(font.getBestCmap()))
    o = subset.Options()
    o.flavor, o.hinting, o.notdef_outline, o.name_languages = 'woff2', False, True, [0x409]
    o.name_IDs, o.layout_features = [0, 1, 2, 3, 4, 5, 6], ['kern', 'liga', 'ccmp', 'locl', 'mark', 'mkmk']
    o.drop_tables += ['FFTM']
    s = subset.Subsetter(o)
    s.populate(unicodes=have)
    s.subset(font)
    ps = family.replace(' ', '')
    for i, text in {1: family, 3: ps, 4: family, 6: ps, 13: 'This Font Software is licensed under the SIL Open Font License, Version 1.1.', 14: 'https://openfontlicense.org'}.items():
        font['name'].setName(text, i, 3, 1, 0x409)
    if 'CFF ' in font:
        cff = font['CFF '].cff
        cff.fontNames, top = [ps], cff.topDictIndex[0]
        top.FullName = top.FamilyName = family
    font.flavor, buf = 'woff2', io.BytesIO()
    font.save(buf)
    return have, buf.getvalue()


def main(src):
    base, made, css = slices(), {}, []
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.woff2'):
        old.unlink()
    jobs = [(f'{k}-{n}', family, file, piece | (SIGNS if not n else set())) for k, family, file, _ in FACES for n, piece in enumerate(base)]
    jobs.append(('marks', 'Lab Marks', 'NotoSerifKR-Regular', SIGNS - set().union(*base)))
    for key, family, file, chars in jobs:
        have, data = cut(src / f'{file}.ttf', family, chars)
        name = f'{key}.{hashlib.sha256(data).hexdigest()[:8]}.woff2'
        (OUT / name).write_bytes(data)
        made[name] = len(have)
        css.append(f'@font-face{{font-family:"{family}";font-weight:400;font-display:swap;src:url({name}) format("woff2");unicode-range:{ranges(have)}}}')
    (OUT / 'hwp.css').write_text('/* cut by _src/site/shelf/_tools/hwp_fonts.py from 나눔명조 (c) NHN, KoPub바탕 (c) Korea Publishers Society and Noto Serif KR (c) Adobe, each under\n'
                                 '   the SIL Open Font License 1.1: *.OFL.txt next to this file */\n' + '\n'.join(css) + '\n')
    for name in ('nanummyeongjo', 'kopubbatang', 'notoserifkr'):
        (OUT / f'{name}.OFL.txt').write_text('\n'.join(x.rstrip() for x in (src / f'{name}.OFL.txt').read_text().splitlines()) + '\n')
    (OUT / 'build.json').write_text(json.dumps({'from': {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(src.glob('*.ttf'))}, 'chars': made}, ensure_ascii=False, indent=1) + '\n')
    lost = sorted(chars - set(have))  # (of the last job, the signs)
    print(sum(p.stat().st_size for p in OUT.glob('*.woff2')) // 1024, 'KB; in none:', ''.join(map(chr, lost)) or 'nothing')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
