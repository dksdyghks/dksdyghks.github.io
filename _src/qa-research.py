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


def exercise_interruptions(page):
    # Model a browser which exposes the pen only as a PointerEvent. Real
    # synthetic events cannot own capture, so stub just the capture API.
    page.evaluate("""() => {
      const s=reader.scroller;
      const held=window.held=new Set();
      s.setPointerCapture=id=>held.add(id);
      s.hasPointerCapture=id=>held.has(id);
      s.releasePointerCapture=id=>held.delete(id);
      window.palm=type=>document.dispatchEvent(Object.assign(new Event(type),{
        touches:[],changedTouches:[{identifier:18,touchType:'direct'}]
      }));
      sample('pointerdown','pen',2);
      sample('pointermove','pen',8);
      sample('pointerdown','touch',3);
      palm('touchcancel');
      palm('touchend');
    }""")
    page.wait_for_timeout(350)  # Include both the lift fallback and the watchdog.
    assert page.evaluate("reader.drag?.pointerType==='pen' && !reader.drag.lifted && changes.length===1")
    page.evaluate("""() => {
      sample('pointercancel','pen',8);
      sample('pointerdown','pen',16);
      sample('pointermove','pen',21);
      sample('pointermove','pen',27);
      held.delete(11);  // no pointerup, no lostpointercapture
      sample('pointerdown','touch',4);
    }""")
    assert page.evaluate("reader.press?.pointerType==='touch' && !reader.drag && changes.length===2")
    page.wait_for_function("reader.drag?.mode==='touchsel' && reader.lp?.shown")
    page.evaluate("""() => {
      const r=reader.scroller.getBoundingClientRect();
      reader.scroller.dispatchEvent(new PointerEvent('pointermove',{
        pointerId:7,pointerType:'touch',buttons:1,clientX:r.left+r.width/2,clientY:r.bottom-3
      }));
      window.startY=reader.scroller.scrollTop;
    }""")
    page.wait_for_function("reader.scroller.scrollTop>startY && reader.asRaf!=null",timeout=2200)
    page.evaluate("""() => {
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
      window.stopY=reader.scroller.scrollTop;
    }""")
    page.wait_for_timeout(90)
    assert page.evaluate("reader.scroller.scrollTop===stopY && !reader.drag && !reader.lp.on && reader.asRaf==null")
    page.evaluate("""() => {
      sample('pointerdown','touch',4);
    }""")
    page.wait_for_function("reader.drag?.mode==='touchsel' && reader.lp?.shown")
    page.evaluate("held.clear()")
    size = page.viewport_size
    width = size["height"] if size["height"] != size["width"] else size["width"] + 40
    page.set_viewport_size({"width": width, "height": size["width"]})
    page.wait_for_function("!reader.drag && !reader.fitPending && reader.lastW===reader.scroller.clientWidth")
    assert page.evaluate("!reader.lp.on && reader.asRaf==null && changes.length===2")
    # Rotating a wide screen after edge-scrolling may put the sample line
    # outside the viewport. A real pen cannot target an off-screen glyph.
    line = page.locator(".pg .textLayer span").first
    expect(line).to_contain_text("Constitutional")
    line.scroll_into_view_if_needed()
    page.wait_for_function("!reader.fitPending && !reader.pumping")
    page.evaluate("""() => {
      sample('pointerdown','pen',28);
      sample('pointermove','pen',32);
      sample('pointerup','pen',37);
    }""")
    assert page.evaluate("!reader.drag && !reader.lp.on && reader.asRaf==null && changes.length===3")
    assert "revie" in page.evaluate("changes.at(-1).at(-1).text")
    print("Pen/palm, silent capture loss, edge scroll, background and rotation passed")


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
      const {Reader} = await import('./reader.js');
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
    exercise_interruptions(page)
    page.evaluate("""async () => {
      reader.destroy();
      await reader.doc.destroy();
    }""")
    assert page.evaluate("reader.lp.cv.width===0 && reader.lp.cv.height===0")
    expect(page.locator(".rd-loupe")).to_have_count(0)


def exercise_evidence(page, editor, room):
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
    page.locator('[data-evidence]:visible').click()
    expect(dialog.locator("article")).to_have_count(1)
    assert not dialog.locator("script").count()
    page.evaluate("""() => {
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
    }""")
    action("copy").click()
    expect(dialog.locator(".ev-status")).to_contain_text("복사했습니다")
    assert page.evaluate("window.copied") == dialog.locator('article > p').inner_text()
    assert "비공개" not in page.evaluate("window.copied")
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
    page.locator('[data-evidence]:visible').click()
    field("issue").select_option("행정 조사")
    field("query").fill("행정조사 비공개")
    expect(dialog.locator("article")).to_have_count(1)
    field("stage").select_option("2")
    expect(dialog.locator("article")).to_have_count(0)
    field("stage").select_option("1")
    expect(dialog.locator("article")).to_have_count(1)
    assert fits(dialog)
    expect(dialog.locator('[data-ev=create],[data-ev=insert]')).to_have_count(0)
    action("close").click()
    expect(page.locator('.mn-results')).to_contain_text("검증 메모")
    print(f"{room} evidence capture, deduplication, concurrent review, undo, encrypted restore, isolation and filters passed")


def exercise_log(page):
    page.goto(ORIGIN + "/log/?q=행정조사")
    link=page.locator(".feed a[data-id=aaaaabbbbb]")
    expect(link).to_have_count(1)
    expect(page.locator(".feed a[data-id=bbbbbccccc]")).to_have_count(0)
    link.click()
    expect(page.locator(".a-body p")).to_have_count(100)
    page.evaluate("scrollTo(0,document.body.scrollHeight * .4)")
    page.wait_for_function("sessionStorage.getItem('log:spot:aaaaabbbbb')")
    position=page.evaluate("scrollY")
    page.go_back()
    expect(link).to_be_visible()
    link.click()
    page.locator(".read-spot").click()
    page.wait_for_function("y=>Math.abs(scrollY-y)<4",arg=position)
    assert "검증 문단" not in page.evaluate("sessionStorage.getItem('log:spot:aaaaabbbbb')")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Log search, back navigation and resume passed")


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
        if url.path == "/1502/config.js" and room != "1502":
            return r.fulfill(body="",content_type="text/javascript")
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
            post=dict(id="aaaaabbbbb",title="행정 조사 절차",date="2026-01-01",cat="연구노트",excerpt="검증용")
            if url.path == "/api/log/p/aaaaabbbbb":
                body="\n\n".join(f"검증 문단 {i}. 법령과 판례의 적용 범위." for i in range(100))
                return r.fulfill(json={"post":dict(post,body=body)})
            return r.fulfill(json={"posts":[post,dict(post,id="bbbbbccccc",title="선거관리")]})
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
            shelf = url.path == "/api/sync" and "lib=1" not in url.query
            return r.fulfill(json=dict(lib=library, libTag="1", state={"files": {}}) if shelf else {})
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
          // Exercise an opted-out device. New installations now sync by default.
          await store.put('kv',store.notebookKey(room),{enabled:false,epoch:'off',tag:'',base:[]});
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
        page.goto(base + "#manuscript")
        page.wait_for_function("location.hash==='' && history.state?.nav?.kind==='home'")
        page.goto(base + "#memos")
        page.reload()
        expect(page.locator(".mn-results")).to_contain_text("검증 메모 <script>")
        assert page.locator(".mn-results script").count() == 0
        expect(page.locator('[data-view=manuscript],[data-mn-cite],.ms-view')).to_have_count(0)
        assert page.evaluate("""performance.getEntriesByType('resource').filter(
          r=>new URL(r.name).pathname.endsWith('/store.js')).length""")==1
        exercise_evidence(page, editor, room)
        sync = page.locator('[data-mn="sync"]')
        expect(sync).to_be_visible()
        assert not transfers, "a notebook transfer happened before consent"
        sync.click()
        page.locator(".sheet .cancel").click()
        assert not transfers and editor.evaluate("control()")["enabled"] is False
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
        expect(page.locator(".mn-status")).to_contain_text("동기화 미완료")
        page.reload()
        expect(page.locator(".mn-status")).to_have_text("동기화 완료", timeout=10000)
        assert editor.evaluate("read()") is None
        assert not remote["documents"] and transfers.count("PUT") == 2
        sync.click()
        page.locator(".sheet .ok").click()
        expect(sync).to_have_text("동기화 켜기")
        assert editor.evaluate("control()")["enabled"] is False
        # Loading more notes must not collapse an open quote, or copy a stale search.
        editor.evaluate("""async file => {
          const store=await import('./store.js'), room=SHELF_CONFIG.room;
          const sample=Array.from({length:45},(_,i)=>({id:String(i),rev:'v',p:i,end:i,y:.5,
            quote:'선택 원문',category:'생각',topics:[],body:'행정조사 '+i,created:1,updated:i+1}));
          await store.put('kv',store.readingMemoKey(room,file),sample);
        }""", FILE)
        page.locator('[data-mn=refresh]').click()
        expect(page.locator(".mn-card")).to_have_count(40)
        page.locator('.mn-quote summary').first.click()
        page.locator('[data-mn=more]').click()
        expect(page.locator(".mn-card")).to_have_count(45)
        expect(page.locator(".mn-quote[open]")).to_have_count(1)
        page.evaluate("""() => {
          Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}});
          const input=document.querySelector('.mn-search input');
          input.value='행정 조사 44';
          input.dispatchEvent(new Event('input'));
          document.querySelector('[data-mn=export]').click();
        }""")
        assert "행정조사 44" in page.evaluate("window.copied") and "행정조사 43" not in page.evaluate("window.copied")
        page.close()
        exercise_reader(editor, base)
        editor.set_viewport_size({"width": width, "height": 820})
        editor.goto(base + "reader-fixture")
        stress = (ROOT / "_src/qa-long-reader.js").read_text()
        stats = editor.evaluate(stress, {"rounds": 2, "jumps": 8})
        assert len(stats) == 2 and all(s["afterClose"] == 0 for s in stats)
        print(f"{room} ({width}px) 360-page PDF runs {stats}")
        exercise_log(editor)
        assert not errors, errors
        print(f"{room} ({width}px) rollback, corrupt data, consent, concurrent deletion, lost response, reload, opt-out and PDF gestures passed")
    finally:
        ctx.close()


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("QA requires Python assertions")
    subprocess.run(["python3", "_src/sync-research.py"], cwd=ROOT, check=True)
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
