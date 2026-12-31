// 배포 전 점검: 연구실마다의 출시 목록(release.json)과 주소 표기(?v=…)가 실제 파일과 맞는지 확인합니다.
//   node _src/check-release.mjs [기준 커밋]      (기준 커밋은 받기만 합니다: 주소가 내용 해시라 기준과 견줄 것이 없습니다)
// 서비스 워커(sw.js)는 release.json 에 적힌 파일만, 적힌 해시와 내용이 같을 때만 저장합니다. 그래서
//   1. release.json 의 파일마다 해시가 그 파일 내용의 SHA-256 앞 10자리여야 하고, 모듈·스타일의 주소는
//      이름?v=<그 해시> (입구 app.js 만 이름?v=<출시 번호>), index.html 의 data-v 는 출시 번호여야 하며,
//   2. 페이지가 부르는 ?v= 주소와 import map 이 가리키는 주소는 모두 release.json 에 있어야 하고,
//   3. 모듈이 불러오는 './이름.js' 는 모두 import map 에 있어야 하며(모듈 안에는 ?v= 표기가 없어야 함),
//   4. 방 폴더의 앱 파일(.js .css .json .png …)은 밤 작업이 쓰는 것(lawidx.json, rulesidx.json, night.json)을 빼고 모두
//      release.json 에 있어야 합니다(새 모듈을 목록에 빠뜨릴 수 없음). sw.js 가 설치 때 받는 PDF 엔진 파일도 있어야 합니다.
// 실패가 하나라도 있으면 rc 1.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const digest = (buf) => createHash('sha256').update(buf).digest('hex').slice(0, 10);
const KINDS = ['.js', '.css', '.json', '.webmanifest', '.png', '.svg'];
const INDEXES = ['lawidx.json', 'rulesidx.json', 'night.json'];
const problems = [], notes = [];
let checked = 0;
const ok = (cond, msg) => { checked++; if (!cond) problems.push(msg); };

const list = JSON.parse(readFileSync(path.join(ROOT, '_src', 'rooms.json'), 'utf8'));
for (const room of [...list.rooms, list.any].map((r) => r.dir)) {
  const at = (n) => path.join(ROOT, room, n);
  const read = (n) => readFileSync(at(n));
  if (!existsSync(at('release.json'))) { ok(false, `${room}: release.json 이 없음`); continue; }
  const release = JSON.parse(read('release.json'));
  const html = read('index.html').toString();
  const v = release.v;
  ok(/^[a-f0-9]{10}$/.test(v || ''), `${room}: release.json 의 출시 번호(v)가 없음`);
  ok((/<html\b[^>]*\bdata-v="([\w-]+)"/.exec(html) || [])[1] === v, `${room}: index.html 의 data-v 가 출시 번호(${v})와 다름`);
  ok(!/data-(?:reader|shared|entry)-v=|&modules=/.test(html), `${room}: index.html 에 예전 판 번호 표기가 남아 있음`);
  ok(html.includes("register('sw.js?v=' + encodeURIComponent(v))") && html.includes("getAttribute('data-v') || 'dev'"), `${room}: 서비스 워커를 출시 번호로 등록하지 않음`);
  const files = release.files || {};
  for (const [address, hash] of Object.entries(files)) {
    const [name, query] = address.split('?');
    if (!existsSync(at(name))) { ok(false, `${room}: release.json 의 ${name} 파일이 없음`); continue; }
    ok(hash === digest(read(name)), `${room}: release.json ${address}: 적힌 해시 ${hash}, 실제 내용 ${digest(read(name))}`);
    const want = /\.(?:js|css)$/.test(name) ? 'v=' + (name === 'app.js' ? v : hash) : undefined;
    ok(query === want, `${room}: release.json ${address}: 주소는 ${name}${want ? '?' + want : ''} 이어야 함`);
  }
  // nothing of the app left out of the release
  const listed = new Set(Object.keys(files).map((a) => a.split('?')[0]));
  for (const n of readdirSync(at('.'))) {
    if (!statSync(at(n)).isFile() || !KINDS.includes(path.extname(n)) || ['sw.js', 'release.json', ...INDEXES].includes(n)) continue;
    ok(listed.has(n), `${room}: ${n} 이(가) release.json 에 없음 (설치된 기기가 오프라인에서 받지 못함)`);
  }
  // what the page asks for
  for (const [, address] of html.matchAll(/\b(?:src|href)="([\w.-]+\?v=[^"]+)"/g)) ok(address in files, `${room}: index.html 의 ${address} 가 release.json 에 없음`);
  const raw = (/<script type="importmap">(.*?)<\/script>/s.exec(html) || [])[1];
  ok(!!raw, `${room}: import map 이 없음`);
  const map = raw ? JSON.parse(raw).imports : {};
  for (const [spec, target] of Object.entries(map)) {
    ok(spec.startsWith('./') && target.startsWith(spec + '?v=') && target.slice(2) in files, `${room}: import map ${spec} → ${target}: release.json 에 없는 주소`);
  }
  for (const file of readdirSync(at('.')).filter((n) => n.endsWith('.js') && n !== 'sw.js')) {
    const js = read(file).toString();
    for (const [, spec, stamp] of js.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\.\/[\w.-]+\.js)(\?[^'"]*)?['"]/g)) {
      ok(!stamp, `${room}/${file}: 모듈 주소에 표기 ${spec}${stamp} (import map 이 주소를 정합니다)`);
      ok(spec in map, `${room}/${file}: ${spec} 가 import map 에 없음`);
    }
  }
  const sw = read('sw.js').toString();
  // (0128.kr no longer serves the app: the page sends one on to shelf-1502.pages.dev first thing, and the old service worker
  // only takes its windows and what is shared to it there. No release is kept by it, so no VENDOR_CORE to look for)
  const moved = sw.includes(`Response.redirect('https://shelf-1502.pages.dev/${room}/share'`);
  ok(html.includes(`location.replace('https://shelf-1502.pages.dev/${room}/' + location.search + (hash || location.hash))`), `${room}: index.html 이 shelf-1502.pages.dev 로 보내지 않음`);
  if (moved) { notes.push(`${room}: 출시 ${v} · 파일 ${Object.keys(files).length}개 (0128.kr 에서는 보내는 페이지만, sw.js 는 창과 공유한 파일을 넘김)`); continue; }
  ok(!/const MODULES\b/.test(sw), `${room}: sw.js 에 손으로 적은 모듈 목록이 남아 있음`);
  const core = JSON.parse(('[' + ((/const VENDOR_CORE = \[(.*?)\];/s.exec(sw) || [])[1] || '') + ']').replace(/'/g, '"'));
  ok(core.length > 0, `${room}: sw.js 의 VENDOR_CORE 를 읽지 못함`);
  for (const n of core) ok(existsSync(at(n)), `${room}: sw.js VENDOR_CORE 의 ${n} 파일이 없음`);
  notes.push(`${room}: 출시 ${v} · 파일 ${Object.keys(files).length}개 · import map ${Object.keys(map).length}개`);
}
for (const n of notes) console.log(n);
if (problems.length) { for (const p of problems) console.error('실패: ' + p); console.error(`출시 목록 점검 실패 ${problems.length}건 / ${checked}건`); process.exit(1); }
console.log(`출시 목록 점검 통과 (${checked}건)`);
