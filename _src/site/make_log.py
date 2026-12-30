"""로그 (0128.kr/log/), made from its source (log/ beside this file). Its style sheets stand in the page itself, the Log's own four small
faces within them (8 KB), so that nothing is waited for before the first picture; each script is asked for by its content
(?v=), and the service worker (sw.js) carries the page's own number (<html data-v>).

Run by itself (python3 -B _src/site/make_log.py: the repository's log/) or from build.py."""
import base64, hashlib, re, shutil, subprocess, tempfile
from os.path import normpath
from pathlib import Path

SRC = Path(__file__).resolve().parent / 'log'
digest = lambda text: hashlib.sha256(text.encode()).hexdigest()[:10]

def mini_css(src):
    """The style sheet without its comments, its indentation and its empty lines (strings and every line break kept)."""
    out, i, n = [], 0, len(src)
    while i < n:
        c = src[i]
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\': j += 1
                j += 1
            out.append(src[i:j + 1]); i = j + 1; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2); assert j >= 0
            out.append(' '); i = j + 2; continue
        if c in ' \t\r\n':
            j = i
            while j < n and src[j] in ' \t\r\n': j += 1
            out.append('\n' if '\n' in src[i:j] else ' '); i = j; continue
        out.append(c); i += 1
    s = ''.join(out)
    s = re.sub(r' ?\n[ \n]*', '\n', s)   # (outside strings only: a string holds no line break)
    return s.strip() + '\n'
_JS_KW = {'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await'}
# ---- the Log's script, shrunk (12.12): like mini_js, but a template's ${…} is read as code again (log.js builds its page in
# templates); a template's text, every string and regular expression are copied exactly, and every line break between
# statements stays one. A space goes only where it touches a bracket, a brace, ';' or ',' (which never join another sign)
_JS_TIGHT = set('(){}[];,')
def mini_js_t(src):
    out, i, n, last, pend = [], 0, len(src), '', ''   # pend: the space or line break owed before the next token
    stack = []   # for each ${ open: how many { are open inside it
    def regex_ok():
        if not last: return True
        if re.match(r'[A-Za-z_$][\w$]*$', last): return last in _JS_KW
        if re.match(r'[\d.]', last) or last in (')', ']', '}', 'str', 're'): return False
        return True
    def emit(tok, kind=None):
        nonlocal pend, last
        if pend and out:
            if pend == '\n' or not (out[-1][-1] in _JS_TIGHT or tok[0] in _JS_TIGHT): out.append(pend)
        pend = ''; out.append(tok); last = kind or tok
    while i < n:
        c = src[i]
        if c == '`' or (c == '}' and stack and stack[-1] == 0):   # a template's text: to its end, or to the next ${
            if c == '}': stack.pop()
            j = i + 1
            while True:
                if j >= n: raise ValueError('unclosed template at %d' % i)
                if src[j] == '\\': j += 2; continue
                if src[j] == '`' or src.startswith('${', j): break
                j += 1
            if src[j] == '`': emit(src[i:j + 1], 'str'); i = j + 1
            else: emit(src[i:j + 2], '('); stack.append(0); i = j + 2
            continue
        if c in '\'"':
            j = i + 1
            while j < n and src[j] != c:
                if src[j] == '\\': j += 1
                elif src[j] == '\n': raise ValueError('unclosed string at %d' % i)
                j += 1
            emit(src[i:j + 1], 'str'); i = j + 1; continue
        if src.startswith('//', i):
            j = src.find('\n', i); i = n if j < 0 else j; continue
        if src.startswith('/*', i):
            j = src.find('*/', i + 2)
            if j < 0: raise ValueError('unclosed comment at %d' % i)
            ws = '\n' if '\n' in src[i:j] else ' '; pend = '\n' if '\n' in (pend, ws) else ws; i = j + 2; continue
        if c == '/' and regex_ok():
            j, cls = i + 1, False
            while True:
                if j >= n: raise ValueError('unclosed regular expression at %d' % i)
                d = src[j]
                if d == '\\': j += 2; continue
                if d == '\n': raise ValueError('regex runs over a line at %d' % i)
                if d == '[': cls = True
                elif d == ']': cls = False
                elif d == '/' and not cls: break
                j += 1
            j += 1
            while j < n and re.match(r'[a-z]', src[j]): j += 1
            emit(src[i:j], 're'); i = j; continue
        if c in ' \t\r\n':
            j = i
            while j < n and src[j] in ' \t\r\n': j += 1
            ws = '\n' if '\n' in src[i:j] else ' '; pend = '\n' if '\n' in (pend, ws) else ws; i = j; continue
        m = re.compile(r'[A-Za-z_$][\w$]*|\d[\w.]*|.').match(src, i)
        t = m.group(0)
        if stack and t == '{': stack[-1] += 1
        elif stack and t == '}': stack[-1] -= 1
        emit(t); i = m.end()
    if stack: raise ValueError('unclosed ${')
    return ''.join(out).strip() + '\n'
_JS_SAME = r'''
const fs = require('fs'), [a, b] = process.argv.slice(2).map((f) => fs.readFileSync(f, 'utf8'));
let acorn = null;
for (const p of [undefined, '/opt/node-tools/node_modules', '/usr/lib/node_modules', '/usr/local/lib/node_modules']) { try { acorn = require(require.resolve('acorn', p ? { paths: [p] } : undefined)); break; } catch (e) {} }
if (!acorn) { console.log('check'); process.exit(3); }
const strip = (n) => JSON.stringify(acorn.parse(n, { ecmaVersion: 'latest', sourceType: 'module' }), (k, v) => (k === 'start' || k === 'end' ? undefined : v));
process.exit(strip(a) === strip(b) ? 0 : 1);
'''
def _js_same(src, mini):
    """The shrunk script is taken only if it is the same program: the same syntax tree as the source (acorn, where node has
    it), or, where node has no acorn, if node parses it as a module. With no node at hand it is not taken."""
    if not shutil.which('node'): return False
    d = Path(tempfile.mkdtemp())
    try:
        (d / 'a.mjs').write_text(src); (d / 'b.mjs').write_text(mini); (d / 'same.cjs').write_text(_JS_SAME)
        r = subprocess.run(['node', str(d / 'same.cjs'), str(d / 'a.mjs'), str(d / 'b.mjs')], capture_output=True)
        if r.returncode == 3: return subprocess.run(['node', '--check', str(d / 'b.mjs')], capture_output=True).returncode == 0
        return r.returncode == 0
    finally: shutil.rmtree(d, ignore_errors=True)
def script(text):
    """A script, shrunk: taken only if it is the same program."""
    small = mini_js_t(text)
    if not _js_same(text, small): raise ValueError('the shrunk script is not the same program')
    return small

def sheet(site, src, href):
    """A style sheet the page links, shrunk, as it stands in the page: the site's faces by their full address, those kept beside the sources as they are."""
    file = site / href[1:] if href[0] == '/' else src / href
    def face(m):
        f = Path(normpath(file.parent / m.group(1)))
        return 'url(' + ('data:font/woff2;base64,' + base64.b64encode(f.read_bytes()).decode() if f.parent.parent == SRC.parent else '/' + f.relative_to(site).as_posix()) + ')'
    return re.sub(' +\n', '\n', re.sub(r'url\(([\w./-]+\.woff2)\)', face, mini_css(file.read_text())))

def page(site, src):
    """The index.html of a source folder without its comments, its style sheets in the page."""
    html = re.sub(r'<!--.*?-->\n', '', (src / 'index.html').read_text())
    return re.sub(r'(<link rel="stylesheet"[^>]*>\n)+', lambda m: '<style>' + ''.join(sheet(site, src, h) for h in re.findall(r'href="([^"]+)"', m.group(0))) + '</style>\n', html)

def build(site):
    files, html = {}, page(site, SRC)
    for name in ('log.js', 'references.js'):
        files[name] = script((SRC / name).read_text())
        html = html.replace(name + '?v=__V__', name + '?v=' + digest(files[name]))
    v = digest(html)
    files['index.html'] = html.replace('<html ', f'<html data-v="{v}" ', 1)
    files['sw.js'] = script((SRC / 'sw.js').read_text().replace('__V__', v))
    out = site / 'log'
    if out.exists(): shutil.rmtree(out)
    out.mkdir()
    for name, text in files.items(): (out / name).write_text(text)
    for f in SRC.iterdir():
        if f.name == 'app-float.js' or f.suffix in ('.png', '.txt'): shutil.copy(f, out)   # (the floating button, imported as it stands)
    print('log', v)

if __name__ == '__main__': build(SRC.parents[2])
