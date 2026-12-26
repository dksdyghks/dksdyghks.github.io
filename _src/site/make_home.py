"""The homepage's own copies of style.css, script.js and doors.js, shrunk, put into index.html and ko/index.html. Nothing else
of the two pages is touched: their words are edited in the pages themselves.

    python3 -B _src/site/make_home.py [--check]      --check: writes nothing, rc 1 when a page is not what these files make"""
import re, sys
from pathlib import Path
from make_log import _JS_KW, mini_css

HERE = Path(__file__).resolve().parent
read = lambda name: (HERE / name).read_text()
build, tools = read('build.py'), {'re': re, '_JS_KW': _JS_KW}
exec(build[build.index('def mini_js('):build.index('def _js_ok(')], tools)   # (build.py cannot be imported: it makes whole pages)
css, js = mini_css(read('style.css')), tools['mini_js'](read('script.js') + '\n' + read('doors.js'))
rc = 0
for page in (HERE.parents[1] / 'index.html', HERE.parents[1] / 'ko/index.html'):
    was = page.read_text()
    rules = was.index('\n:root {', was.index('<style>\n')) + 1   # (the @font-face rules above are home_fonts.py's)
    new = re.sub(r'[ \t]+\n', '\n', was[:rules] + css + '\n' + was[was.index('</style>\n</head>'):])
    new = new[:new.rindex('<script>\n') + 9] + js + new[new.rindex('</script>\n</body>'):]
    if new == was: continue
    print(page.relative_to(HERE.parents[1]), 'differs' if '--check' in sys.argv else 'written')
    if '--check' in sys.argv: rc = 1
    else: page.write_text(new)
sys.exit(rc)
