// 설정 › 글 크기: every text of the app follows --fs, a paper's own page does not; 화면 모드: light, dark, or as the device. Both are this device's
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { plainCss } from './plain-css.mjs';
const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
for (const room of ['1502', '0608', '0224']) test(room + ': every plain text size is multiplied once, and nothing else is changed', () => {
  for (const f of ['app.css', 'labnext.css']) {
    const css = read('../' + room + '/' + f);
    assert.equal(plainCss(css), read('site/shelf/' + f));
    assert.doesNotMatch(css, /font-size:\s*[\d.]+px/);
    assert.doesNotMatch(css, /calc\(calc|var\(--fs, 1\)\) \* var\(--fs/);
  }
  const css = read('../' + room + '/app.css');
  assert.match(css, /max\(16px, calc\(16px \* var\(--fs, 1\)\)\)/, 'a box typed into never falls under 16px (iOS zooms it)');
  for (const m of css.matchAll(/max\(([\d.]+)px, calc\(([\d.]+)px/g)) assert.ok(m[1] === m[2] && (+m[1] <= 12 || +m[1] === 16));
  assert.match(css, /calc\(var\(--z\) \* 13\.3px\)/, 'a 한글 page keeps its own scale');
});
test('the setting: four steps, 보통 leaves the page alone until another was chosen, an unknown word is 보통', () => {
  const app = read('site/shelf/app.js'), from = app.indexOf('const SIZE_OPTS'), to = app.indexOf('\n}\n', app.indexOf('function sizeText')) + 3;
  const set = [], S = { prefs: {} };
  const f = Function('S', 'document', app.slice(from, to) + 'return { SIZE_OPTS, textSize, sizeText };')(S, { documentElement: { style: { setProperty: (k, v) => set.push([k, v]) } } });
  assert.deepEqual(f.SIZE_OPTS.map((x) => x[1]), ['작게', '보통', '크게', '아주 크게']);
  f.sizeText(); S.prefs.textSize = 'huge'; assert.equal(f.textSize(), 'm'); f.sizeText(); assert.deepEqual(set, []);
  S.prefs.textSize = 'x'; f.sizeText(); S.prefs.textSize = 'm'; f.sizeText(); assert.deepEqual(set, [['--fs', 1.2], ['--fs', 1]]);
});

/* ---------- 화면 모드: index.html answers the stylesheets' own question of the device ---------- */
test('화면 모드: each question about light and dark is in a sheet the page opens with, in words it can answer', () => {
  for (const room of ['1502', '0608', '0224']) for (const f of fs.readdirSync(new URL(`../${room}/`, import.meta.url)).filter((x) => /\.(js|css|html)$/.test(x) && x !== 'index.html')) {
    const text = read(`../${room}/${f}`).replace(/\/\*[\s\S]*?\*\//g, ''), asked = text.match(/prefers-color-scheme/g) || [];
    if (!/^(app|labnext)\.css$/.test(f)) assert.deepEqual(asked, [], `${room}/${f} comes after the choice was put on`);
    else assert.equal(asked.length, (text.match(/@media [^{]*\(prefers-color-scheme: (?:light|dark)\)[^{]*\{/g) || []).length, `${room}/${f}`);
  }
});

const chromium = [import.meta.url, path.join(process.execPath, '../../lib/node_modules/')].map((from) => { try { return createRequire(from)('playwright').chromium; } catch { return null; } }).find((c) => c && fs.existsSync(c.executablePath()));
const skip = !chromium && 'no Playwright here', TYPES = { js: 'text/javascript', css: 'text/css', json: 'application/json', html: 'text/html', png: 'image/png', woff2: 'font/woff2' };
let browser;
after(() => browser?.close());
// a room's page on a device that is light or dark, or one more window of a device; look(): the colours and letters of all that is on it, and of the browser's bar
async function open(room, device) {
  browser ||= await chromium.launch();
  const ctx = device.ctx || await browser.newContext({ viewport: { width: 384, height: 800 }, colorScheme: device, serviceWorkers: 'block' });
  if (!device.ctx) await ctx.route('**/*', (r) => { const u = new URL(r.request().url()), f = new URL('..' + u.pathname.replace(/\/$/, '/index.html'), import.meta.url); return u.hostname === 'room.invalid' && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[f.pathname.split('.').pop()] }) : r.abort(); });
  const p = await ctx.newPage(), wrong = []; p.on('pageerror', (e) => wrong.push(String(e)));
  const go = async () => { await p.goto(`https://room.invalid/${room}/`); await p.waitForSelector('.pad button[data-d="1"]'); };
  const look = () => p.evaluate(() => document.getAnimations().forEach((a) => a.finish()) || JSON.stringify([[...document.querySelectorAll('html, body, body *')].map((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.backgroundImage, c.borderColor, c.boxShadow, c.fontFamily, c.colorScheme]; }),
    [...document.querySelectorAll('meta[name="theme-color"]')].find((m) => matchMedia(m.media).matches).content]));
  const asks = () => p.evaluate(() => { const all = []; const walk = (rs) => { for (const r of rs) { if (r.media) all.push(r.media.mediaText); if (r.cssRules) walk(r.cssRules); } }; for (const s of document.styleSheets) walk(s.cssRules); return [all.join(), document.querySelectorAll('meta[name="theme-color"]').length].join(); });
  const scheme = () => p.evaluate(() => getComputedStyle(document.documentElement).colorScheme), turns = (mode) => p.waitForFunction((m) => getComputedStyle(document.documentElement).colorScheme === m, mode, { timeout: 9000 });
  const settings = async () => { await p.evaluate(async (r) => { const { S } = await import(`/${r}/app.js`); S.index = { files: [], folders: [] }; await (await import(`/${r}/app-settings.js`)).settings(); }, room); await p.waitForSelector('.md'); };
  const chosen = () => p.evaluate(() => [...document.querySelectorAll('.tz input:checked')].map((r) => r.nextElementSibling.nextElementSibling.textContent));
  await go();
  return { ctx, p, go, look, asks, wrong, scheme, turns, settings, chosen };
}
for (const room of ['1502', '0608', '0224']) test(room + ': 화면 모드 — a chosen mode is, before anything is seen, what a device of that mode shows; 기기 설정대로 is the page as it was; paper prints light', { skip }, async () => {
  const day = await open(room, 'light'), night = await open(room, 'dark'), own = { light: await day.look(), dark: await night.look() }, words = await day.asks();
  assert.notEqual(own.light, own.dark); assert.match(words, /prefers-color-scheme: dark/);
  for (const [x, device, mode] of [[day, 'light', 'dark'], [night, 'dark', 'light']]) {
    await x.p.evaluate((m) => localStorage.setItem('shelf.mode', m), mode); await x.go();
    assert.equal(await x.look(), own[mode], `${mode} on a ${device} device`); assert.doesNotMatch(await x.asks(), /prefers-color-scheme/);
    await x.p.emulateMedia({ media: 'print' }); assert.equal(await x.p.evaluate(() => getComputedStyle(document.documentElement).colorScheme), 'light'); await x.p.emulateMedia({ media: 'screen' });
    await x.p.evaluate(() => window.__shelfMode('')); assert.deepEqual([await x.look(), await x.asks()], [own[device], words]);
    assert.deepEqual(x.wrong, []); await x.ctx.close();
  }
});
test('설정 › 화면 모드: acts at once, holds after 새로고침, and goes with 화면 설정 되돌리기, which shows what is now chosen', { skip }, async () => {
  const x = await open('1502', 'light'), { p, scheme, turns, settings, chosen } = x;
  await settings(); assert.deepEqual(await chosen(), ['보통', '기기 설정대로']);
  await p.click('.tz-l'); await p.click('.md-dark'); assert.equal(await scheme(), 'dark');
  await x.go(); assert.equal(await scheme(), 'dark');
  await settings(); assert.equal((await chosen())[1], '어둡게');
  await p.click('[data-reset="look"]'); await p.waitForTimeout(700);   // (the question hears nothing at first)
  await p.click('.ask .ok'); await turns('light');
  assert.deepEqual([await chosen(), await p.evaluate(() => localStorage.getItem('shelf.mode'))], [['보통', '기기 설정대로'], null]);
  await p.click('.md-dark'); await p.click('.md-auto'); assert.equal(await scheme(), 'light'); assert.deepEqual(x.wrong, []);
  await x.ctx.addInitScript(() => { for (const k of ['getItem', 'setItem', 'removeItem']) Storage.prototype[k] = () => { throw new DOMException('blocked', 'SecurityError'); }; });
  await x.go(); await settings(); await p.click('.md-dark'); await settings(); assert.equal((await chosen())[1], '어둡게', 'where nothing can be kept, the choice shown is the one on the screen');
  await x.ctx.close();
});
for (const [room, other] of [['1502', '0608'], ['0608', '1502']]) test(room + ': 화면 모드 chosen in one window is on, and shown as chosen, in the other; not in another room', { skip }, async () => {
  const a = await open(room, 'light'), b = await open(room, a), next = await open(other, a);
  await a.settings(); await b.settings();
  await a.p.click('.md-dark'); await b.turns('dark'); assert.equal((await b.chosen())[1], '어둡게');
  await b.settings(); assert.equal((await b.chosen())[1], '어둡게');
  await b.p.click('.md-light'); await a.turns('light'); assert.equal((await a.chosen())[1], '밝게');
  await a.p.click('.md-dark'); await b.turns('dark'); assert.equal(await next.scheme(), 'light');
  await b.p.click('.md-auto'); await a.turns('light'); assert.equal((await a.chosen())[1], '기기 설정대로');
  assert.deepEqual([a.wrong, b.wrong, next.wrong], [[], [], []]); await a.ctx.close();
});
