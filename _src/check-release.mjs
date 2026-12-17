// 배포 전 점검: 두 연구실의 주소 표기(?v=…)가 실제 파일과 맞는지 확인합니다.
//   node _src/check-release.mjs [기준 커밋]      (기준 커밋: 지금 배포된 것. 기본값 origin/main, 없으면 HEAD)
// 브라우저와 오프라인 저장소(서비스 워커)는 주소가 같으면 예전 파일을 그대로 씁니다. 그래서
//   1. import map 이 가리키는 주소의 해시는 그 파일 내용의 SHA-256 앞 10자리여야 하고,
//   2. 페이지가 미리 받는 주소(modulepreload)와 읽기 창 판 번호(data-reader-v)도 실제 내용과 같아야 하며,
//   3. 모듈이 불러오는 './이름.js?v=…' 는 모두 실제로 있는 파일이어야 하고,
//   4. 서비스 워커가 설치 때 받는 목록(MODULES, EXTRA, VENDOR_CORE)의 파일도 모두 있어야 하며,
//   5. 내용 해시가 아닌 공용 표기로 불리는 모듈(naming.js 등)은, 기준 커밋과 내용이 달라졌는데 주소가 그대로면
//      이미 설치된 기기가 새 파일을 받지 못하므로 실패로 봅니다(판 번호를 올려야 함).
// 실패가 하나라도 있으면 rc 1.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (...a) => { try { return execFileSync('git', ['-C', ROOT, ...a], { stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }); } catch { return null; } };
const BASE = process.argv[2] || (git('rev-parse', '--verify', '-q', 'origin/main') ? 'origin/main' : 'HEAD');
const digest = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const problems = [], notes = [];
let checked = 0;
const ok = (cond, msg) => { checked++; if (!cond) problems.push(msg); };

for (const room of ['1502', '0608']) {
  const at = (n) => path.join(ROOT, room, n);
  const read = (n) => readFileSync(at(n));
  const html = read('index.html').toString();
  const attr = (k) => (new RegExp(`data-${k}="([a-f0-9]{10})"`).exec(html) || [])[1];
  const v = attr('v'), shared = attr('shared-v'), readerV = attr('reader-v'), entry = attr('entry-v') || v;
  ok(v && shared && readerV, `${room}: index.html 에 판 번호(data-v, data-shared-v, data-reader-v)가 없음`);
  ok(html.includes(`src="app.js?v=${v}"`), `${room}: app.js 의 주소가 data-v(${v})와 다름`);
  ok(entry === v, `${room}: data-entry-v(${entry})가 data-v(${v})와 다름`);
  ok(readerV === digest(read('reader.js')), `${room}: data-reader-v(${readerV})가 reader.js 내용(${digest(read('reader.js'))})과 다름`);
  const raw = (/<script type="importmap">(.*?)<\/script>/s.exec(html) || [])[1];
  ok(!!raw, `${room}: import map 이 없음`);
  const map = raw ? JSON.parse(raw).imports : {};
  ok((/&modules=([a-f0-9]{10})/.exec(html) || [])[1] === digest(v + raw), `${room}: 서비스 워커 주소의 modules 값이 판 번호와 import map 에서 계산한 값과 다름`);
  for (const [spec, target] of Object.entries(map)) {
    const m = /^\.\/([\w.-]+)\?v=([a-f0-9]{10})$/.exec(target);
    if (!m || !existsSync(at(m[1]))) { ok(false, `${room}: import map ${spec} → ${target}: 파일 없음`); continue; }
    ok(m[2] === digest(read(m[1])), `${room}: import map ${spec} → ${target}: 실제 내용은 ${digest(read(m[1]))}`);
  }
  for (const [, name, hash] of html.matchAll(/<link rel="modulepreload" href="([\w.-]+)\?v=([a-f0-9]{10})">/g)) {
    if (name === 'app.js') { ok(hash === v, `${room}: 미리 받는 app.js 주소(${hash})가 data-v 와 다름`); continue; }
    ok(existsSync(at(name)) && hash === digest(read(name)), `${room}: 미리 받는 ${name}?v=${hash} 가 실제 내용과 다름 (페이지가 같은 파일을 두 번 받음)`);
  }
  // every module address used anywhere in the room
  const loose = new Map();   // name → stamp, for modules addressed by a shared stamp (not by content)
  for (const file of readdirSync(at('.')).filter((n) => n.endsWith('.js'))) {
    const js = read(file).toString();
    for (const [, spec, name, stamp] of js.matchAll(/['"`](\.\/([\w.-]+\.js)\?v=([a-f0-9]{10}))['"`]/g)) {
      const target = map[spec];
      const real = target ? /^\.\/([\w.-]+)\?/.exec(target)[1] : name;
      ok(existsSync(at(real)), `${room}/${file}: ${spec} 가 가리키는 ${real} 파일이 없음`);
      if (!target && existsSync(at(real)) && stamp !== digest(read(real))) loose.set(real, stamp);
    }
    const bare = /(?:\bfrom\s*|\bimport\s*\(\s*)['"]\.\/[\w.-]+\.js['"]/.exec(js);
    ok(!bare || file === 'sw.js', `${room}/${file}: 판 번호 없는 모듈 주소 ${bare && bare[0]}`);
  }
  // the service worker's install list
  const sw = read('sw.js').toString();
  const list = (k) => JSON.parse(('[' + (new RegExp(`const ${k} = \\[(.*?)\\];`, 's').exec(sw) || [, ''])[1] + ']').replace(/'/g, '"').replace(/,\s*\]/, ']'));
  for (const k of ['MODULES', 'EXTRA', 'VENDOR_CORE']) for (const n of list(k)) ok(existsSync(at(n)), `${room}: sw.js ${k} 의 ${n} 파일이 없음`);
  // shared-stamp modules whose content changed since the deployed commit while their address did not
  const baseHtml = git('show', `${BASE}:${room}/index.html`);
  const baseAttr = (k) => baseHtml && (new RegExp(`data-${k}="([a-f0-9]{10})"`).exec(baseHtml.toString()) || [])[1];
  for (const [name, stamp] of loose) {
    const was = git('show', `${BASE}:${room}/${name}`);
    if (!was) continue;   // a new file: a new address
    const sameAddress = stamp === baseAttr('shared-v') || stamp === baseAttr('v');
    ok(!(sameAddress && !was.equals(read(name))), `${room}/${name}: ${BASE} 와 내용이 다른데 주소(?v=${stamp})가 그대로임. 설치된 기기는 예전 파일을 계속 씁니다`);
  }
  notes.push(`${room}: 판 ${v} · 읽기 창 ${readerV} · import map ${Object.keys(map).length}개 · 공용 표기 모듈 ${loose.size}개(${BASE} 와 비교)`);
}
for (const n of notes) console.log(n);
if (problems.length) { for (const p of problems) console.error('실패: ' + p); console.error(`주소 표기 점검 실패 ${problems.length}건 / ${checked}건`); process.exit(1); }
console.log(`주소 표기 점검 통과 (${checked}건)`);
