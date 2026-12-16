"""Run from a checkout with Node 24, Python Playwright and Chromium.
    python _src/qa-research.py
Optional CHROMIUM_PATH selects an existing Chromium binary. No live accounts
or network services are used. A missing browser is a failure, never a skip.
"""
import mimetypes
import os
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "http://localhost"
FILE = "a" * 24


def check_rollback(editor):
    # An unrelated document has changed since the GET. Neither the first
    # document nor the cursor may be updated by the aborted transaction.
    result = editor.evaluate("""async () => {
      const db=await import('./store.js'), room=SHELF_CONFIG.room;
      const key=db.notebookKey(room), a='a'.repeat(24), b='b'.repeat(24);
      const record=id=>db.readingMemoKey(room,id);
      const meta={enabled:true,epoch:'check',tag:'old',generation:3,base:[]};
      const next={...meta,tag:'new',generation:4};
      await db.put('kv',key,meta);
      await db.put('kv',record(a),[{rev:'1'}]);
      await db.put('kv',record(b),[{rev:'2'}]);
      const before=[a,b].map(fileId=>({fileId,notes:[{rev:'1'}]}));
      const wrote=await db.commitNotebook(room,meta,next,{before,after:[]});
      const stale=await db.commitNotebook(room,{...meta,generation:2},next);
      const state=await db.get('kv',key);
      const docs=await db.readingMemoRecords(room,{strict:true});
      await db.put('kv',record(b),{broken:true});
      let rejected=false;
      try { await db.readingMemoRecords(room,{strict:true}); }
      catch { rejected=true; }
      for(const id of [key,record(a),record(b)]) await db.del('kv',id);
      return [wrote,stale,state.tag,docs.map(d=>d.notes[0].rev),rejected];
    }""")
    assert result == [False, False, "old", ["1", "2"], True], result


def exercise_reader(page, base):
    # The room's own import map, PDF.js worker and text layer run on a
    # generated two-page PDF. Pointer events are synthetic, not an iPad.
    page.goto(base + "reader-fixture")
    page.evaluate("""async () => {
      const {PDFDocument} = await import('./vendor/pdf-lib-1.17.1/pdf-lib.esm.min.js');
      const pdf = await PDFDocument.create();
      for (let i=0; i<2; i++) {
        const pg = pdf.addPage([600,800]);
        pg.drawText('Constitutional law and judicial review', {x:70,y:610,size:22});
        pg.drawText('A second line for comparison', {x:70,y:550,size:22});
      }
      const {openBytes} = await import('./pdfkit.js');
      const doc = await openBytes(await pdf.save());
      const {Reader} = await import('./reader.js?v=' + document.documentElement.dataset.entryV);
      window.changes=[];
      window.reader = new Reader(document.body, {
        doc, title:'QA', id:'fixture', prefs:{fitText:false},
        onMarks:list=>changes.push(list)
      });
      await reader.start();
      window.sample = (type, device, offset) => {
        const span = reader.pages[0].el.querySelector('.textLayer span');
        const range = document.createRange();
        range.setStart(span.firstChild,offset);
        range.setEnd(span.firstChild,offset+1);
        const r = range.getBoundingClientRect();
        const down = type==='pointerdown' || type==='pointermove';
        span.dispatchEvent(new PointerEvent(type, {
          bubbles:true, cancelable:true, pointerType:device, pointerId:device==='pen'?11:7,
          isPrimary:true, buttons:down?1:0, pressure:down ? .5 : 0,
          clientX:r.left+r.width/2, clientY:r.top+r.height/2
        }));
      };
    }""")
    text = page.locator(".pg .textLayer span").first
    expect(text).to_contain_text("Constitutional")
    lens = page.locator(".rd-loupe.on")
    page.evaluate("sample('pointerdown','touch',5)")
    page.wait_for_function("reader.drag?.mode==='touchsel' && reader.lp?.shown")
    expect(lens).to_be_visible()
    # Simulate losing the canvas without another move event.
    page.evaluate("reader.lp.cv.dispatchEvent(new Event('contextlost'))")
    expect(lens).to_have_count(0)
    assert page.evaluate("reader.drag.mode==='touchsel' && !!reader.sel")
    page.evaluate("sample('pointermove','touch',17)")
    expect(lens).to_be_visible()
    size = page.viewport_size
    page.set_viewport_size({"width": size["height"], "height": size["width"]})
    if size["width"] != size["height"]:
        page.wait_for_function("reader.fitPending")
    page.evaluate("sample('pointercancel','touch',17)")
    expect(lens).to_have_count(0)
    page.wait_for_function("!reader.drag && !reader.fitPending && reader.lastW===reader.scroller.clientWidth")
    expect(text).to_contain_text("Constitutional")
    assert page.evaluate("changes.length===0 && reader.asRaf==null")
    page.evaluate("""() => {
      sample('pointerdown','pen',0);
      sample('pointermove','pen',9);
      sample('pointermove','pen',13);
      sample('pointerup','pen',18);
    }""")
    marks = page.evaluate("changes")
    assert len(marks) == 1 and len(marks[0]) == 1, marks
    mark = marks[0][0]
    assert mark["kind"] == "hl" and mark["p"] == 0 and "law" in mark["text"], mark
    assert page.evaluate("!reader.drag && !reader.lp.on && reader.asRaf==null")
    expect(page.locator(".mk.hl").first).to_be_visible()
    page.evaluate("""async () => {
      reader.destroy();
      await reader.doc.destroy();
    }""")
    assert page.evaluate("reader.lp.cv.width===0 && reader.lp.cv.height===0")
    expect(page.locator(".rd-loupe")).to_have_count(0)


def exercise_manuscript(page, editor, room):
    from zipfile import ZipFile
    from xml.etree import ElementTree as ET

    page.locator('[data-mn-cite]').first.click()
    desk = page.locator('.ms-view')
    body = desk.locator('[data-ms=body]')
    expect(body).to_have_value("〔주1〕")
    assert desk.locator('[data-do=log]').count() == int(room == '1502')
    assert desk.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    assert not page.evaluate("performance.getEntriesByType('resource').some(x=>x.name.includes('manuscript-hwpx'))")
    first = desk.locator('[data-id="1"] textarea').input_value()
    assert 'PDF 1쪽' in first and '검증 메모' not in first, first
    title = desk.locator('[data-ms=title]')
    title.fill("각주와 출처 <검증>")
    body.fill("## 검토\n본문 & 비교〔주1〕")
    body.press("Control+End")
    desk.locator('[data-do=note]').click()
    desk.locator('[data-id="2"] textarea').fill("두 번째 주석 & 의견")
    desk.locator('[data-ms=format]').select_option("court")
    desk.locator('[data-do=save]').click()
    expect(desk.locator('[data-ms=status]')).to_contain_text("저장됨")
    page.reload()
    expect(body).to_have_value("## 검토\n본문 & 비교〔주1〕〔주2〕")
    expect(title).to_have_value("각주와 출처 <검증>")
    expect(desk.locator('[data-ms=format]')).to_have_value("court")
    desk.locator('[data-do=preview]').click()
    expect(desk.locator('.ms-preview sup')).to_have_count(2)
    expect(desk.locator('.ms-preview')).to_contain_text("두 번째 주석 & 의견")
    page.context.grant_permissions(["clipboard-read","clipboard-write"], origin=ORIGIN)
    desk.locator('[data-do=copy]').click()
    page.wait_for_function("""async () => {
      const [item]=await navigator.clipboard.read();
      return item?.types.includes('text/html') && (await navigator.clipboard.readText()).includes('[2]');
    }""")
    clip = page.evaluate("""async () => {
      const [item]=await navigator.clipboard.read();
      const read=async type=>(await item.getType(type)).text();
      return {html:await read('text/html'),plain:await read('text/plain')};
    }""")
    assert "두 번째 주석 & 의견" in clip['plain'] and '[2]' in clip['plain']
    assert '신명조' in clip['html'] and '11pt' in clip['html'] and '8pt' in clip['html']
    assert '<sup>' in clip['html'] and '〔주' not in clip['html']
    with page.expect_download() as event:
        desk.locator('[data-do=download]').click()
    with ZipFile(event.value.path()) as z:
        assert z.testzip() is None and z.namelist()[0] == "mimetype"
        for name in z.namelist():
            if name.endswith((".xml", ".hpf")):
                ET.fromstring(z.read(name))
        root = ET.fromstring(z.read('Contents/section0.xml'))
        notes = root.findall('.//{*}footNote')
        assert len(notes) == 2 and first in ''.join(notes[0].itertext())
        assert "두 번째 주석 & 의견" in ''.join(notes[1].itertext())
        assert len(root.findall('.//{*}autoNum')) == 2
    desk.locator('[data-do=preview]').click()
    if room == "1502":
        with page.context.expect_page() as opened:
            desk.locator('[data-do=log]').click()
        log = opened.value
        log.set_default_timeout(6000)
        log.locator("#pw").fill("fixture")
        log.locator("#pw").press("Enter")
        expect(log.locator("#f-title")).to_have_value("각주와 출처 <검증>")
        expect(log.locator("#f-priv")).to_be_checked()
        assert "#" not in log.url
        log.locator("#f-prev").click()
        expect(log.locator("#f-view sup .ref-jump")).to_have_count(2)
        origin = log.locator("#f-view sup .ref-jump").last
        origin.click()
        expect(log.locator("#f-view .reference").last).to_be_focused()
        log.locator("#f-view .reference .ref-jump").last.click()
        expect(origin).to_be_focused()
        log.close()
    # Check validated custom formatting, then return to the same named preset.
    desk.locator('[data-do=settings]').click()
    desk.locator('[data-font=body]').fill("10.5")
    desk.locator('[data-font=body]').press("Tab")
    expect(desk.locator('[data-ms=format]')).to_have_value("custom")
    page.once("dialog", lambda dialog: dialog.accept("시험용 원고"))
    desk.locator('[data-do=saveStyle]').click()
    expect(desk.locator('[data-ms=format] option:checked')).to_have_text("시험용 원고")
    desk.locator('[data-ms=format]').select_option('court')
    desk.locator('[data-do=save]').click()
    expect(desk.locator('[data-ms=status]')).to_contain_text("저장됨")
    # Simulate a stale tab and ensure it cannot replace the latest draft.
    draft_count = editor.evaluate("""async () => {
      const store=await import('./store.js'), room=SHELF_CONFIG.room;
      const [row]=await store.manuscriptList(room);
      const draft=await store.readManuscript(room,row.id);
      await store.saveManuscript(room,{...draft,title:'다른 탭'});
      return (await store.manuscriptList(room)).length;
    }""")
    assert draft_count == 1
    title.fill("수정")
    desk.locator('[data-do=save]').click()
    expect(title).to_have_value("수정 (사본)")
    expect(desk.locator('[data-ms=list] option')).to_have_count(2)
    page.evaluate("document.querySelector('.views [data-view=memos]').click()")
    expect(page.locator(".mn-results")).to_contain_text("검증 메모")
    print(f"{room} local drafting, copy on conflict, citation order and native HWPX notes passed")


def exercise_evidence(page, editor, room):
    def navigate(view):
        page.evaluate("(name)=>document.querySelector('.views [data-view='+name+']').click()",view)

    def fits(dialog):
        return dialog.evaluate("d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().right<=innerWidth")

    dialog=page.locator("dialog.ev-dialog")
    action=lambda name:dialog.locator(f'[data-ev="{name}"]')
    field=lambda name:dialog.locator(f'[name="{name}"]')
    capture=page.locator("[data-mn-save]").first
    assert not page.evaluate("performance.getEntriesByType('resource').some(x=>x.name.includes('evidence.js'))")
    capture.click()
    expect(field("stage")).to_have_value("0")
    assert fits(dialog)
    field("issue").fill("  행정   조사  ")
    field("memo").fill("비공개 검토 <script>")
    dialog.locator("button[type=submit]").click()
    expect(dialog).to_have_count(0)
    capture.click()
    expect(field("issue")).to_have_value("행정 조사")
    dialog.locator("button[type=submit]").click()
    expect(dialog.locator(".ev-status")).to_contain_text("이미")
    action("close").click()
    page.locator('[data-mn=evidence]').click()
    expect(dialog.locator("article")).to_have_count(1)
    assert not dialog.locator("script").count()
    action("edit").click()
    expect(field("memo")).to_have_value("비공개 검토 <script>")
    field("stage").select_option("1")
    dialog.locator("button[type=submit]").click()
    expect(dialog.locator(".ev-meta em")).to_have_text("확인 완료")
    action("remove").click()
    expect(dialog.locator("article")).to_have_count(0)
    action("undo").click()
    expect(dialog.locator("article")).to_have_count(1)
    assert not page.evaluate("performance.getEntriesByType('resource').some(x=>x.name.includes('evidence-backup.js'))")
    action("backup").click()
    field("secret").fill("test-only-secret")
    field("again").fill("test-only-secret")
    with page.expect_download() as event:
        dialog.locator("button[type=submit]").click()
    data=event.value.path().read_bytes()
    assert data.startswith(b'0128-EV1') and "비공개 검토".encode() not in data
    action("remove").click()
    expect(dialog.locator("article")).to_have_count(0)
    for password, expected in [("wrong","암호가 다르"),("test-only-secret","1건 추가"),("test-only-secret","0건 추가")]:
        action("backup").click()
        action("restore").click()
        field("backup").set_input_files({"name":"backup.evault","mimeType":"application/octet-stream","buffer":data})
        field("secret").fill(password)
        dialog.locator("button[type=submit]").click()
        expect(dialog.locator(".ev-status")).to_contain_text(expected)
        if password=="wrong":
            action("back").click()
            expect(dialog.locator("article")).to_have_count(0)
    expect(dialog.locator("article")).to_have_count(1)
    page.keyboard.press("Escape")
    expect(dialog).to_have_count(0)
    # An old tab cannot overwrite a newer review or erase it after recreation.
    checks=editor.evaluate("""async () => {
      const store=await import('./store.js'), room=SHELF_CONFIG.room;
      const [original]=await store.evidenceRows(room);
      const saved=await store.changeEvidence(room,{...original,stage:2});
      let conflicts=0;
      for(const remove of [true,false]) {
        try {await store.changeEvidence(room,original,remove);} catch {conflicts++;}
      }
      await store.changeEvidence(room,{...saved,stage:1});
      const peer=room==='1502'?'0608':'1502';
      return [conflicts,(await store.evidenceRows(peer)).length];
    }""")
    assert checks==[2,0], checks
    navigate("manuscript")
    tool=page.locator('[data-do="evidence"]')
    tool.click()
    field("issue").select_option("행정 조사")
    field("query").fill("행정조사 비공개")
    expect(dialog.locator("article")).to_have_count(1)
    field("stage").select_option("2")
    expect(dialog.locator("article")).to_have_count(0)
    field("stage").select_option("1")
    expect(dialog.locator("article")).to_have_count(1)
    assert fits(dialog)
    field("type").select_option("법률 검토서")
    action("create").click()
    expect(dialog).to_have_count(0)
    expect(page.locator('[data-ms="title"]')).to_have_value("행정 조사 · 법률 검토서")
    expect(page.locator('[data-ms="list"] option')).to_have_count(3)
    expect(page.locator('.ms-note textarea')).to_contain_text("PDF 1쪽")
    body=page.locator('[data-ms="body"]').input_value()
    assert "사실관계" in body and "〔주1〕" in body and "비공개 검토" not in body
    tool.click()
    action("insert").click()
    expect(page.locator(".ms-note")).to_have_count(2)
    page.locator('[data-do="save"]').click()
    expect(page.locator('[data-ms="status"]')).to_contain_text("저장됨")
    page.reload()
    expect(page.locator(".ms-note")).to_have_count(2)
    navigate("memos")
    expect(page.locator('.mn-results')).to_contain_text("검증 메모")
    print(f"{room} evidence capture, deduplication, concurrent review, undo, encrypted restore, isolation and private draft passed")


def exercise(browser, room, width):
    ctx = browser.new_context(viewport={"width": width, "height": 820},
                              has_touch=width < 500, service_workers="block")
    folder = ROOT / room
    errors, pending, transfers = [], [], []
    remote = dict(format="0128-reading-memos", version=1, room=room, tag="", documents=[])
    library = dict(folders=[], files=[])
    base = f"{ORIGIN}/{room}/"

    def route(r):
        req = r.request
        url = urlsplit(req.url)
        if url.netloc != "localhost":
            return r.abort()
        if url.path in {"/log/", "/log/log.js", "/log/log.css", "/log/references.js"}:
            file = ROOT / url.path[1:]
            if file.is_dir():
                file = file / "index.html"
            return r.fulfill(path=str(file), content_type=mimetypes.guess_type(file.name)[0])
        if url.path == "/api/log/session":
            assert req.method == "POST"
            return r.fulfill(json={"token":"fixture","ttl":600000})
        if url.path.startswith("/api/log"):
            assert req.method == "GET", "draft unexpectedly sent to Log"
            return r.fulfill(json={"posts":[]})
        if url.path == "/api/memos":
            if url.query == "check=1":
                return r.fulfill(json={**remote, "ready": True, "documents": []})
            transfers.append(req.method)
            if req.method == "PUT":
                data = req.post_data_json
                assert data["room"] == room and data["tag"] == remote["tag"]
                assert set(data) == set(remote)
                remote.update(documents=data["documents"], tag=str(len(transfers)))
                if transfers.count("PUT") == 1:
                    pending.append(r)
                    return
                return r.fulfill(json=remote)
            return r.fulfill(json=remote)
        if url.path.startswith("/api/"):
            return r.fulfill(json={"/api/lib": library, "/api/state": {"files": {}}}.get(url.path, {}))
        if url.path == f"/{room}/reader-fixture":
            html = (folder / "index.html").read_text()
            # Reuse the published document attributes, CSS and import map,
            # omitting app startup and the real server configuration.
            head = html.split('</script>', 1)[0] + '</script>'
            return r.fulfill(body=head + '<link rel="stylesheet" href="app.css"></head><body></body>',
                             content_type="text/html")
        if url.path == f"/{room}/fixture":
            return r.fulfill(body='<script src="config.js"></script>', content_type="text/html")
        if not url.path.startswith(f"/{room}/"):
            return r.abort()
        path = (ROOT / url.path.lstrip("/")).resolve()
        if path == folder:
            path = folder / "index.html"
        if folder not in path.parents or not path.is_file():
            return r.abort()
        data = path.read_bytes()
        if path.name == "config.js":
            data += b"\nwindow.SHELF_CONFIG.api=location.origin;"
        return r.fulfill(body=data, content_type=mimetypes.guess_type(path.name)[0] or "application/octet-stream")

    ctx.add_init_script("if(location.pathname==='/log/') localStorage.setItem('shelf:api',location.origin)")
    ctx.route("**/*", route)
    editor = ctx.new_page()
    page = ctx.new_page()
    for tab in (page, editor):
        tab.set_default_timeout(8000)
        tab.on("pageerror", lambda e: errors.append(str(e)))
    try:
        editor.goto(base + "fixture")
        check_rollback(editor)
        editor.evaluate("""async file => {
          const store=await import('./store.js'), room=SHELF_CONFIG.room;
          const key=store.readingMemoKey(room,file);
          await store.put('kv','token','fixture');
          await store.put('kv','prefs',{lockAfter:'off'});
          await store.put('kv','index',{folders:[],files:[]});
          const item={id:'n',rev:'v1',p:0,end:0,y:.5,quote:'',category:'생각',
            topics:[],body:'검증 메모 <script>',created:1,updated:1};
          await store.changeReadingMemo(key,'n',item,null);
          window.read=()=>store.get('kv',key);
          window.remove=()=>store.changeReadingMemo(key,'n',null,'v1');
          window.control=()=>store.get('kv',store.notebookKey(room));
        }""", FILE)
        page.goto(base + "#memos")
        expect(page.locator(".mn-results")).to_contain_text("검증 메모 <script>")
        assert page.locator(".mn-results script").count() == 0
        exercise_manuscript(page, editor, room)
        exercise_evidence(page, editor, room)
        sync = page.locator('[data-mn="sync"]')
        expect(sync).to_be_visible()
        assert not transfers, "a notebook transfer happened before consent"
        sync.click()
        page.locator(".sheet .cancel").click()
        assert not transfers and not editor.evaluate("control()")
        sync.click()
        with page.expect_request(lambda r: r.method == "PUT" and r.url.endswith("/api/memos")):
            page.locator(".sheet .ok").click()
        # The server has accepted this write. Edit the same IndexedDB record
        # in a second tab, drop the reply and reload the entire application.
        expect(sync).to_have_text("동기화 끄기")
        assert pending and len(remote["documents"]) == 1
        assert editor.evaluate("control()")["pending"] == [[FILE, "n", "v1"]]
        editor.evaluate("remove()")
        pending.pop().abort()
        expect(page.locator(".mn-status")).to_contain_text("이 기기에 저장")
        page.reload()
        expect(page.locator(".mn-status")).to_have_text("동기화 완료", timeout=10000)
        assert editor.evaluate("read()") is None
        assert not remote["documents"] and transfers.count("PUT") == 2
        sync.click()
        page.locator(".sheet .ok").click()
        expect(sync).to_have_text("동기화 켜기")
        assert editor.evaluate("control()")["enabled"] is False
        page.close()
        exercise_reader(editor, base)
        editor.set_viewport_size({"width": width, "height": 820})
        editor.goto(base + "reader-fixture")
        stress = (ROOT / "_src/qa-long-reader.js").read_text()
        stats = editor.evaluate(stress, {"rounds": 2, "jumps": 8})
        assert len(stats) == 2 and all(s["afterClose"] == 0 for s in stats)
        print(f"{room} ({width}px) 360-page PDF runs {stats}")
        assert not errors, errors
        print(f"{room} ({width}px) rollback, corrupt data, consent, concurrent deletion, lost response, reload, opt-out and PDF gestures passed")
    finally:
        ctx.close()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("QA requires Python assertions")
    tests = sorted((ROOT / "_src").glob("test-*.mjs"))
    tests.append(ROOT / "_src/site/shelf-server/test-notebook.mjs")
    subprocess.run(["node", "--test", *tests], cwd=ROOT, check=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            exercise(browser, "1502", 390)
            exercise(browser, "0608", 1080)
        finally:
            browser.close()
