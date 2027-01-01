// 1502호 메뉴·설정 마무리: 저장 공간 막대·마지막 백업·오류 기록 비우기·표지 이름 저장됨·설정 점·휴지통 시각·보관고 접기.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPart, fakeBox } from './lib-module-harness.mjs';

const DIRS = ['site/shelf', '../1502'];
const noop = () => {};
const memStore = (m = new Map()) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, _m: m });
const GIB = 1024 ** 3;

async function settingsWith(dir, { files = [], local = memStore(), confirm = true } = {}) {
  const { box, $, get } = fakeBox();
  const sheets = [], toasts = [], saved = [], copied = [], marks = [];
  const timers = [];
  let cleared = 0, exported = 0, closed = 0, asked = 0;
  const cls = new Set();
  get('.mk-saved').classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), toggle: (c, v) => (v ? cls.add(c) : cls.delete(c)), contains: (c) => cls.has(c) };
  const env = {
    $, esc: (s) => String(s), S: { index: { files }, cached: new Set(), prefs: {} }, liveFiles: () => [],
    store: { filesSize: async () => 0, get: async () => null }, api: { base: () => '', hasToken: () => false, devices: async () => [] },
    sheet: (html) => { sheets.push(html); return box; }, size: (b) => (b >= GIB ? (b / GIB).toFixed(1) + 'GB' : Math.round(b / 1024) + 'KB'), CAP: 5 * GIB,
    keepMode: () => 'opened', uiGet: () => ({}), uiSet: (k, v) => saved.push([k, v]), MARKS: [], ownName: () => '', errList: () => marks,
    LOCK_OPTS: [], lockAfter: () => '1', SIZE_OPTS: [], textSize: () => 'm', sizeText: noop, resetSection: noop,
    confirmBox: async () => { asked++; return confirm; }, toast: (m) => toasts.push(m), offline: () => false, unreached: () => '',
    clearErrs: () => { cleared++; local.removeItem('shelf:errs'); }, copyText: (t) => copied.push(t), exportAllMarks: () => { exported++; },
    closeSheet: () => { closed++; }, prefetch: noop, importMarks: noop, localStorage: local,
    setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimeout: noop, addEventListener: noop,
  };
  const m = await loadPart(new URL(dir, import.meta.url), 'app-settings.js', env, { expose: ['errHtml', 'bkLine', 'anyDown'] });
  await m.settings();
  return { m, box, get, sheets, toasts, saved, copied, marks, timers, cls, state: () => ({ cleared, exported, closed, asked }), local };
}

for (const dir of DIRS) {
  test(dir + ' 저장 공간 진행 막대 · 휴지통 포함 · 마지막 백업 기록', async () => {
    const s = await settingsWith(dir, { files: [{ id: 'a', size: 100 * 1024 }] });
    const html = s.sheets[0];
    assert.match(html, /<div class="cap-bar" role="progressbar" aria-label="저장 공간" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i style="width:0%"><\/i><\/div><p class="kv-note">휴지통 포함<\/p>/);
    assert.match(html, /<p class="kv-note bk-when">아직 백업 기록 없음<\/p>/);

    const near = await settingsWith(dir, { files: [{ id: 'a', size: Math.round(4.3 * GIB) }] });
    assert.match(near.sheets[0], /<div class="cap-bar warn"[^>]*aria-valuenow="86"><i style="width:86%">/);
    // the button keeps when the file was taken; the line under it says the day
    near.get('.export-marks').onclick();
    const at = Number(near.local.getItem('shelf.backupAt'));
    assert.ok(Math.abs(at - Date.now()) < 5000);
    assert.deepEqual([near.state().closed, near.state().exported], [1, 1]);
    near.local.setItem('shelf.backupAt', String(Date.now() - 3 * 864e5));
    const d = new Date(Date.now() - 3 * 864e5 + 9 * 3600e3);   // (bkLine writes the day in Korean time — read it the same way, whatever time zone the runner is in)
    assert.equal(near.m.bkLine(), `마지막 백업: ${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}.`);
    near.local.setItem('shelf.backupAt', String(Date.now() - 40 * 864e5));
    assert.match(near.m.bkLine(), /^마지막 백업: \d{4}\. \d{1,2}\. \d{1,2}\. · 한 달 넘게 지났습니다$/);
  });

  test(dir + ' 오류 기록 비우기 · 표지 이름 저장됨 · 기기 설정대로는 글자 없는 대비 칩', async () => {
    const s = await settingsWith(dir);
    const sheet = s.sheets[0];
    assert.match(sheet, /<label class="md-auto"><input type="radio" name="mode" value=""[^>]*><span aria-hidden="true"><\/span><b>기기 설정대로<\/b><\/label>/);
    assert.match(sheet, /<label class="md-light"><input type="radio" name="mode" value="light"[^>]*><span aria-hidden="true">가<\/span><b>밝게<\/b><\/label>/);
    assert.match(sheet, /<summary><h3>표지 이름<\/h3><span class="mk-saved" role="status"><\/span><\/summary>/);

    s.marks.push({ t: Date.now(), k: '오류', m: 'x', at: '', v: 'v' });
    const html = s.m.errHtml();
    assert.match(html, /<button class="btn ghost err-copy" type="button">복사<\/button><button class="btn ghost err-clear" type="button">비우기<\/button>/);
    s.marks.length = 0;

    // 표지 이름: typed, saved after the wait, and '저장됨' said then put away
    const input = { dataset: { mk: '1' }, value: '중요 ', placeholder: '★' };
    s.box.querySelectorAll = (q) => (q === '[data-mk]' ? [input] : []);
    s.get('.mk-names').on.input({ target: input, isComposing: true });
    assert.equal(s.timers.filter(([, ms]) => ms === 500).length, 0, 'while composing: not yet');
    s.get('.mk-names').on.input({ target: input, isComposing: false });
    const waits = s.timers.filter(([, ms]) => ms === 500);
    assert.equal(waits.length, 1, 'one save, a moment after the last letter');
    waits[0][0]();
    assert.deepEqual(s.saved, [['markNames', { 1: '중요' }]]);
    assert.equal(s.get('.mk-saved').textContent, '저장됨');
    assert.equal(s.cls.has('on'), true);
    s.timers.find(([, ms]) => ms === 1500)[0]();
    assert.equal(s.cls.has('on'), false);
  });

  test(dir + ' 오류 기록 비우기는 물어본 뒤 지운다', async () => {
    const no = await settingsWith(dir, { confirm: false });
    await no.get('.err-clear').onclick();
    assert.deepEqual([no.state().asked, no.state().cleared], [1, 0]);
    const yes = await settingsWith(dir);
    await yes.get('.err-clear').onclick();
    assert.deepEqual([yes.state().asked, yes.state().cleared], [1, 1]);
    assert.deepEqual(yes.toasts, ['오류 기록을 비웠습니다']);
  });

  test(dir + ' 설정 점: 이틀째 안 되는 외부 기관이거나 오류 기록이 있을 때만', async () => {
    const m = await loadPart(new URL(dir, import.meta.url), 'app-settings.js', { $: () => null, addEventListener: noop }, { expose: ['anyDown'] });
    const day = (i) => new Date(Date.now() + 9 * 3600e3 - i * 864e5).toISOString().slice(0, 10);
    const rec = (ok, failing, days = 0) => ({ at: Date.now(), days: [{ day: day(1 + days), ok: { kci: ok[0] } }, { day: day(days), ok: { kci: ok[1] } }], failing });
    assert.equal(m.anyDown(rec([false, false], ['kci'])), true);
    assert.equal(m.anyDown(rec([true, false], ['kci'])), false, '하루만 안 됨');
    assert.equal(m.anyDown(rec([false, false], [])), false, 'failing 에 없음');
    assert.equal(m.anyDown(rec([false, false], ['kci'], 2)), false, '오래된 기록');
    assert.equal(m.anyDown(null), false);
    const css = readFileSync(new URL(dir + '/app.css', import.meta.url), 'utf8');
    assert.match(css, /\.set-dot \{ flex: none; width: 6px; height: 6px; margin-left: auto; border-radius: 50%; background: var\(--n-gilt\); \}/);
    assert.match(css, /\.md-auto span::before \{ content: ""; width: 16px; height: 16px; border-radius: 50%; background: linear-gradient\(90deg, var\(--n-paper\) 50%, var\(--n-dark\) 50%\)/);
    assert.doesNotMatch(css, /\.md-auto span \{[^}]*background-clip/);
    assert.match(css, /\.row \.sub-keep, \.mk-f small, \.set-sheet \.kv b, \.set-sheet \.devs small \{ font-variant-numeric: tabular-nums; \}/);
    assert.match(css, /\.dg-wrap\.at-end::after \{ opacity: 0; \}/);
  });

  test(dir + ' 사이드바 폴더: 색 점과 전체 이름 title, 메모는 새 메모', async () => {
    const S = { view: { kind: 'home' }, indexKnown: true }, seen = {};
    const { renderTree } = await loadPart(new URL(dir, import.meta.url), 'app-shelf.js', { S, I: { up: '<^>', plus: '<+>', folder: '<F>' }, esc: (x) => x, $: (q) => q, childFolders: () => [{ id: 'f1', name: '유권해석을 위한 수권과 통제의 구조' }], dotColor: () => '#83BAD6', paint: (at, h) => { seen[at] = h; }, setAttr: (at, k, v) => { seen[k] = v; } });
    renderTree();
    assert.match(seen['.tree'], /<button data-folder="f1" class="" style="--d:0" title="유권해석을 위한 수권과 통제의 구조"><F><span>유권해석을 위한 수권과 통제의 구조<\/span><i class="fd-dot" style="--c:#83BAD6" aria-hidden="true"><\/i><\/button>/);
    assert.deepEqual([seen['.up-btn'], seen.title], ['<^><span>파일 올리기</span>', '파일 올리기']);
    S.view = { kind: 'memos' }; renderTree();
    assert.deepEqual([seen['.up-btn'], seen.title], ['<+><span>새 메모</span>', '새 메모']);
    S.view = { kind: 'docs' }; renderTree();
    assert.deepEqual([seen['.up-btn'], seen.title], ['<+><span>새 문서</span>', '새 문서']);
  });

  test(dir + ' 휴지통은 시:분까지, 보관고는 접어 두고 개수를 단다', async () => {
    const when = new Date(Date.now() - 2 * 864e5).setHours(14, 23, 0, 0), hm = '14:23';
    const d = new Date(when), dayWord = (d.getFullYear() === new Date().getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`) + ' ' + hm;
    let html = '';
    const content = { querySelector: () => null, appendChild: noop };
    const S = { view: { kind: 'trash' }, q: '', index: { folders: [], files: [{ id: 'x', name: '선거관리위원회 유권해석.pdf', trashed: when, size: 1024 }] } };
    const env = {
      S, esc: (s) => String(s), nameHtml: (f) => f.name, size: () => '1KB', keepLeft: () => '5일 뒤 삭제', isDoc: () => false, folderIcon: () => '', folderTrashed: () => false,
      paint: (node, h) => { html = h; }, el: () => ({ querySelector: () => null }), shared: { atticAt: 0 }, syncOn: true, noNet: () => false,
      api: { attic: async () => ({ items: [{ id: 'z', name: '옛 논문.pdf', expires: Date.now() + 5 * 864e5, purgedAt: when, size: 2048 }], next: null }) },
      $: (q) => (q === '.content' ? content : null), childFolders: () => [], dotColor: () => '', I: {}, setAttr: noop, liveFiles: () => [],
    };
    const m = await loadPart(new URL(dir, import.meta.url), 'app-shelf.js', env);
    m.renderTrash(content);
    assert.ok(html.includes(` · ${dayWord}에 버림 · 1KB`), html);
    await m.atticLoad(true);
    m.atticPaint(content);
    assert.match(html, /^<details class="attic-fold"><summary><h2 class="sec-h">보관고 · 60일 <small>휴지통에서 지운 파일<\/small><\/h2><b class="attic-n">1개<\/b><\/summary><div class="list">/);
    assert.ok(html.includes(`${dayWord}에 지움`), html);
    assert.ok(!/details[^>]*open/.test(html), 'closed at first');
  });

  test(dir + ' 한글 뷰어 뒤로 가기는 어디서 열든 문서로 (책장에는 한글 문서가 없다)', () => {
    const js = readFileSync(new URL(dir + '/app-hwp.js', import.meta.url), 'utf8');
    assert.ok(js.includes('class="ib hw-back" aria-label="문서로"'));
    assert.ok(!/hw-back[^>]*책장/.test(js));
  });
}
