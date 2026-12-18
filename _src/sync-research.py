"""Make each room's published app from the shared sources (_src/site/shelf) and its settings (_src/rooms.json): app.js whole
(608호: the 1502-only blocks taken out, the shared indexes read from 1502/), config.js, and the shared modules with their
addresses. Without --write it only checks that the published files are what it would write (rc 1 when not)."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / '_src/site/shelf'
sys.path.insert(0, str(SOURCE.parent))
from make_rooms import room_app, room_worker, ROOMS, MAIN, ROOM_LIST, room_config, stamp_imports, shared_reads


# labnext (그때 조문 · 인용 관계 지도 · 내 원고 창 · 참고문헌 내보내기 · 시작하기): whole modules, each published under
# its own content address through the room's import map, and one stylesheet. papers.js goes with them (its citation forms).
LABNEXT = ('labnext.js','lawtime.js','citemap.js','refs.js','refexport.js','docmodel.js','docxkit.js','hwpxkit.js',
           'draftmodel.js','sidedraft.js','startlist.js')
HOOK = 'LABNEXT-HOOK'


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()[:10]


# what the page preloads for the lock screen: the entry and its static imports
BOOT_PRELOAD = ('notebook-sync.js', 'app.js', 'store.js')
# the modules app.js imports under the app's own release (the rest: under the shared one)
ENTRY_STAMPED = ('reader.js', 'pfind.js', 'kciq.js', 'store.js', 'kci-view.js')


def room_entry(room, source, old, shared):
    """the room's app.js, all of it, from the source: its imports stamped as the published one's are"""
    if room != MAIN:
        source = room_app(shared_reads('app.js', source)[0])
    js = stamp_imports(source, shared)
    for name in ENTRY_STAMPED:
        js = js.replace('./'+name+'?v='+shared, './'+name+'?v='+old)
    return js


def outputs(room):
    folder = ROOT / room
    html = (folder / 'index.html').read_text()
    old = re.search(r'data-v="([a-f0-9]{10})"', html)[1]
    shared = re.search(r'data-shared-v="([a-f0-9]{10})"', html)[1]
    source = (SOURCE / 'app.js').read_text()
    app = room_entry(room, source, old, shared)
    if app.count(HOOK) != source.count(HOOK):
        raise ValueError('labnext hooks differ in '+room)
    files = {name:(SOURCE / name).read_text() for name in ('app.css','store.js','sw.js','labnext.css')}
    for name in LABNEXT + ('papers.js',):
        js = (SOURCE / name).read_text()
        files[name] = stamp_imports(shared_reads(name,js)[0] if room != MAIN else js, shared)
    for name in ('evidence.js','evidence-backup.js'):
        files[name] = stamp_imports((SOURCE / name).read_text(), shared)
    if room != MAIN:
        files['sw.js'] = room_worker(files['sw.js'], next(r for r in ROOMS if r['dir'] == room), shared)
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
        if room != MAIN:
            js = shared_reads(name,js)[0]
        files[name] = stamp_imports(js,shared)
        html = re.sub(r'href="'+re.escape(name)+r'\?v=[a-f0-9]{10}"', 'href="'+name+'?v='+digest(files[name])+'"', html)
    reader_version = digest(files['reader.js'])
    files['api.js'] = stamp_imports((SOURCE / 'api.js').read_text(), shared)
    files['pfind.js'] = stamp_imports((SOURCE / 'pfind.js').read_text(), shared)
    html = html.replace(old, version)
    # the lock screen fetches only what it needs before the PIN: the page preloads the entry and its static imports, the
    # rest (reader, laws, …) is imported by app.js once the PIN is typed (loadRest) and installed by sw.js from the import map
    html = re.sub(r'<link rel="modulepreload" href="(?!(?:%s)\?)[\w.-]+\?v=[a-f0-9]{10}">\n' % '|'.join(re.escape(n) for n in BOOT_PRELOAD), '', html)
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
    # config.js: from _src/rooms.json, under an address of its own content (a changed setting is fetched afresh)
    files['config.js'] = room_config(next(r for r in ROOM_LIST['rooms'] if r['dir'] == room))
    html = re.sub(r'src="config\.js\?v=[a-f0-9]{10}"', 'src="config.js?v='+digest(files['config.js'])+'"', html)
    files['index.html'] = re.sub(r'&modules=[a-f0-9]{10}', '&modules='+digest(version+mapping), html)
    for name, content in files.items():
        if 'manuscript' in content.lower():
            raise ValueError(f'Obsolete feature in {room}/{name}')
        yield folder/name, content
    if room == MAIN:
        yield SOURCE/'config.js', files['config.js']   # (the source's own copy: the main room's)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    changes = [(p,text) for room in [r['dir'] for r in ROOM_LIST['rooms']] for p,text in outputs(room) if not p.exists() or p.read_text()!=text]
    for path,text in changes:
        print(path.relative_to(ROOT))
        if args.write:
            path.write_text(text)
    if changes and not args.write:
        sys.exit('Shared sources and published files differ. Review the changes before using --write.')
