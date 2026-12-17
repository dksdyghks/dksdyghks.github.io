"""Check the shared notebook, offline shell and room-only features. --write updates only those outputs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '_src/site/shelf'
sys.path.insert(0, str(SOURCE.parent))
from make_rooms import room_app, room_worker, ROOMS, stamp_imports, shared_reads


# labnext (그때 조문 · 인용 관계 지도 · 내 원고 창 · 참고문헌 내보내기 · 시작하기): whole modules, each published under
# its own content address through the room's import map, and one stylesheet. papers.js goes with them (its citation forms).
LABNEXT = ('labnext.js','lawtime.js','citemap.js','refs.js','refexport.js','docmodel.js','docxkit.js','hwpxkit.js',
           'draftmodel.js','sidedraft.js','startlist.js')
HOOK = 'LABNEXT-HOOK'


def carry_hooks(app, source):
    """The few marked lines app.js carries outside the copied ranges: each replaces the room's line with the same mark
    (LABNEXT-HOOK n/m), or else is put after the line it follows in the source."""
    lines = source.split('\n')
    for i, line in enumerate(lines):
        if HOOK not in line or line in app:
            continue
        tag = re.search(HOOK+r' \d+/\d+', line)
        if tag:
            had = [old for old in app.split('\n') if tag[0] in old]
            if len(had) > 1:
                raise ValueError('Two labnext hooks marked '+tag[0])
            if had:
                app = app.replace(had[0]+'\n', line+'\n')
                continue
        before = lines[i-1]
        if app.count(before+'\n') != 1:
            raise ValueError('No single place for a labnext hook: '+line.strip()[:60])
        app = app.replace(before+'\n', before+'\n'+line+'\n')
    return app


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()[:10]


def section(text):
    start = text.index('// Source capture is lazy.')
    return text[start:text.index('function renderTabsBtn()', start)]


def outputs(room):
    folder = ROOT / room
    html = (folder / 'index.html').read_text()
    old = re.search(r'data-v="([a-f0-9]{10})"', html)[1]
    shared = re.search(r'data-shared-v="([a-f0-9]{10})"', html)[1]
    source = (SOURCE / 'app.js').read_text()
    app = (folder / 'app.js').read_text()
    if room == '0608':
        source = room_app(source)
        if room_app(app) != app:
            raise ValueError('Unexpected 1502 controls in 0608')
    # Preserve room-specific catalogues outside the notebook.
    app = app.replace(section(app), stamp_imports(section(source), shared))
    # Shared search code, excluding the room-specific catalogue paths.
    for start, end in [('function renderShell()', 'function closeRail()'),
                       ('function render() {', '/* ---------- 연구 메모: read only'),
                       ('let toastT = null;', 'function hideToast()'),
                       ('let notebookBus=', 'const memoUi='),
                       ('const markTimers =', 'async function syncMarksAll('),
                       ('async function restoreMarksTo(', '/* ---------- all marks in one file'),
                       ('function paperId(', 'let ppSeq'),
                       ('function favKeys(', 'const favKey ='),
                       ('function favMains(', 'const favOf ='),
                       ('function sourceButton(', 'function societyButton('),
                       ('function matchingFile(', 'function shelfTitles('),
                       ('async function pageHits(', '/* ---------- 헌재 결정')]:
        a, b = app.index(start), source.index(start)
        app = app[:a] + source[b:source.index(end,b)] + app[app.index(end,a):]
    app = carry_hooks(app, source).replace("import('./labnext.js')", "import('./labnext.js?v="+shared+"')")
    if app.count(HOOK) != source.count(HOOK):
        raise ValueError('labnext hooks differ in '+room)
    files = {name:(SOURCE / name).read_text() for name in ('app.css','store.js','sw.js','labnext.css')}
    for name in LABNEXT + ('papers.js',):
        js = (SOURCE / name).read_text()
        files[name] = stamp_imports(shared_reads(name,js)[0] if room == '0608' else js, shared)
    for name in ('evidence.js','evidence-backup.js'):
        files[name] = stamp_imports((SOURCE / name).read_text(), shared)
    if room == '0608':
        files['sw.js'] = room_worker(files['sw.js'], ROOMS[0], shared)
    else:
        files['kci-view.js'] = stamp_imports((SOURCE / 'kci-view.js').read_text(), old)
    files['app.js'] = app
    # Normalize the previous release ID before hashing so a second run is a no-op.
    version = digest(json.dumps({k:v.replace(old,'__ENTRY__') for k,v in files.items()}, sort_keys=True))
    for name in ('app.js','kci-view.js'):
        if name in files:
            files[name] = files[name].replace(old,version)
    # The reader has a separate release ID. Stamp all its dependencies
    # with the shared ID, including the mapped storage module.
    files['reader.js'] = stamp_imports((SOURCE / 'reader.js').read_text(), shared)
    for name in ('laws.js','cases.js'):
        js = (SOURCE / name).read_text()
        if room == '0608':
            js = shared_reads(name,js)[0]
        files[name] = stamp_imports(js,shared)
        html = re.sub(r'href="'+re.escape(name)+r'\?v=[a-f0-9]{10}"', 'href="'+name+'?v='+digest(files[name])+'"', html)
    reader_version = digest(files['reader.js'])
    files['api.js'] = stamp_imports((SOURCE / 'api.js').read_text(), shared)
    files['pfind.js'] = stamp_imports((SOURCE / 'pfind.js').read_text(), shared)
    html = html.replace(old, version)
    html = re.sub(r'href="papers.js\?v=[a-f0-9]{10}"', 'href="papers.js?v='+digest(files['papers.js'])+'"', html)
    if 'href="labnext.css?v=' not in html:
        css = '<link rel="stylesheet" href="app.css?v='+version+'">'
        if html.count(css) != 1:
            raise ValueError('No place for labnext.css in '+room)
        html = html.replace(css, css+'\n<link rel="stylesheet" href="labnext.css?v='+version+'">')
    html = re.sub(r'data-reader-v="[a-f0-9]{10}"', f'data-reader-v="{reader_version}"', html)
    html = re.sub(r'href="reader.js\?v=[a-f0-9]{10}"', f'href="reader.js?v={reader_version}"', html)
    raw = re.search(r'<script type="importmap">(.*?)</script>', html)[1]
    imports = json.loads(raw)['imports']
    imports['./api.js?v='+shared] = './api.js?v='+digest(files['api.js'])
    imports['./store.js?v='+shared] = ''
    imports['./reader.js?v='+version] = ''
    for name in LABNEXT:
        imports['./'+name+'?v='+shared] = ''
    for alias in imports:
        name = alias[2:].split('?')[0]
        if name in ('laws.js','cases.js','reader.js','pfind.js','store.js','evidence.js','evidence-backup.js','papers.js') + LABNEXT:
            imports[alias] = './'+name+'?v='+digest(files[name])
    mapping = json.dumps({'imports':imports}, separators=(',',':'))
    html = html.replace(raw,mapping)
    html = re.sub(r'href="store.js\?v=[a-f0-9]{10}"', 'href="store.js?v='+digest(files['store.js'])+'"', html)
    html = re.sub(r'href="pfind.js\?v=[a-f0-9]{10}"', 'href="pfind.js?v='+digest(files['pfind.js'])+'"', html)
    files['index.html'] = re.sub(r'&modules=[a-f0-9]{10}', '&modules='+digest(version+mapping), html)
    for name, content in files.items():
        if 'manuscript' in content.lower():
            raise ValueError(f'Obsolete feature in {room}/{name}')
        yield folder/name, content


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    changes = [(p,text) for room in ('1502','0608') for p,text in outputs(room) if not p.exists() or p.read_text()!=text]
    for path,text in changes:
        print(path.relative_to(ROOT))
        if args.write:
            path.write_text(text)
    if changes and not args.write:
        sys.exit('Shared sources and published files differ. Review the changes before using --write.')
