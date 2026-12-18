// 방별 설정은 _src/rooms.json 한 곳: 각 방의 config.js 는 거기서 만들어지고(sync-research.py), app.js 는 방 번호 대신 그 설정을 읽는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const rooms = JSON.parse(read('./rooms.json'));
const digest = (s) => createHash('sha256').update(s).digest('hex').slice(0, 10);

// a page's storage, as the browser has it (one origin: every room's keys side by side)
function page(configJs) {
  const data = new Map();
  class Storage {
    getItem(k) { return data.has(String(k)) ? data.get(String(k)) : null; }
    setItem(k, v) { data.set(String(k), String(v)); }
    removeItem(k) { data.delete(String(k)); }
    key(i) { return [...data.keys()][i] ?? null; }
    clear() { data.clear(); }
    get length() { return data.size; }
  }
  const opened = [];
  class IDBFactory { open(name) { opened.push(name); return {}; } deleteDatabase(name) { opened.push('-' + name); return {}; } }
  const ctx = { Storage, IDBFactory, Proxy, Reflect, Object };
  ctx.window = ctx;
  ctx.localStorage = new Storage();
  vm.createContext(ctx);
  vm.runInContext(configJs, ctx);
  return { ctx, data, opened, idb: new IDBFactory() };
}

for (const r of rooms.rooms) {
  test(r.dir + ': config.js is made from rooms.json and its address follows its content', () => {
    const js = read('../' + r.dir + '/config.js');
    const { ctx, data, opened, idb } = page(js);
    const c = ctx.window.SHELF_CONFIG;
    assert.equal(c.api, r.api);
    assert.equal(c.room, r.room);
    assert.equal(c.name, r.name);
    assert.equal(!!c.firstPin, !!r.firstPin);
    assert.equal(!!c.kci, !!r.kci);
    assert.match(read('../' + r.dir + '/index.html'), new RegExp('<script src="config\\.js\\?v=' + digest(js) + '"></script>'));
    // the keys this room's data was saved under before (r0608: in 608호, none in 1502호) are the ones it reads now
    ctx.window.localStorage.setItem('shelf.src', 'law');
    ctx.window.localStorage.setItem('shelf.lastN', '3');
    idb.open('shelf', 3);
    const pre = r.storage || '';
    assert.deepEqual([...data.keys()].sort(), [pre + 'shelf.lastN', pre + 'shelf.src']);
    assert.deepEqual(opened, [pre + 'shelf']);
    assert.equal(ctx.window.localStorage.getItem('shelf.src'), 'law');
  });
}

test('the main room is the source copy, and the app asks the settings, not the room number', () => {
  const main = rooms.rooms.find((r) => r.room === rooms.main);
  assert.equal(read('./site/shelf/config.js'), read('../' + main.dir + '/config.js'));
  for (const dir of ['./site/shelf', ...rooms.rooms.map((r) => '../' + r.dir)]) {
    const app = read(dir + '/app.js');
    assert.doesNotMatch(app, /ROOM\s*===?\s*['"]\d+['"]/, dir);
    assert.match(app, /const LOCAL_KCI = !!\(globalThis\.SHELF_CONFIG && globalThis\.SHELF_CONFIG\.kci\);/, dir);
  }
});
