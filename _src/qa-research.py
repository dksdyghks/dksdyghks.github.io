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
        assert not errors, errors
        print(f"{room} ({width}px) rollback, corrupt data, consent, concurrent deletion, lost response, reload and opt-out passed")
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
