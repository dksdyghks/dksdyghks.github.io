// Load a shipped browser module in Node with its imports replaced by test doubles.
// The module's own code runs unchanged; only `import … from './x.js'` lines are rewritten to read from the given stubs.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
let seq = 0;
const IMPORT = /^import\s+(?:\*\s+as\s+(\w+)|\{([^}]+)\})\s+from\s+'\.\/([\w.-]+)\.js(?:\?v=\w+)?';?/gm;
// (store.js's load as the plain fetch the test plays, unless the test gives the shipped one)
const loads = (env) => { if (env.store && !('load' in env.store) && Object.isExtensible(env.store)) env.store.load = (...x) => (env.fetch || globalThis.fetch)(...x); };
export const shippedLoad = async (env) => (await loadPart(new URL('site/shelf', import.meta.url), 'store.js', { setInterval, clearInterval, ...env })).load;
const asFile = (file) => (file instanceof URL ? file : String(file).startsWith('file:') ? new URL(file) : pathToFileURL(String(file)));
export async function loadModule(file, stubs = {}) {
  let src = readFileSync(file, 'utf8');
  const key = '__stubs' + (++seq);
  loads(stubs);
  globalThis[key] = stubs;
  src = src.replace(IMPORT, (all, star, names, mod) => {
    if (!(mod in stubs)) throw new Error(file + ': no test double for ./' + mod + '.js');
    return star ? `const ${star} = globalThis.${key}[${JSON.stringify(mod)}];`
      : `const {${names.replace(/\s+as\s+/g, ': ')}} = globalThis.${key}[${JSON.stringify(mod)}];`;
  });
  if (/^import\s/m.test(src)) throw new Error(file + ': an import this harness does not rewrite');
  return import('data:text/javascript;base64,' + Buffer.from(src + '\n//# ' + key).toString('base64'));
}

// The browser names a part of app.js touches when it is loaded (its listeners, its media queries, its timers): quiet
// stand-ins, so the module can be taken in by Node. A test that needs one of them to act gives its own in `env`.
const noop = () => {};
const memStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
export function browserDefaults() {
  const listen = { addEventListener: noop, removeEventListener: noop, dispatchEvent: noop };
  const node = () => ({ ...listen, dataset: {}, style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, setAttribute: noop, removeAttribute: noop, getAttribute: () => null });
  const document = { ...listen, hidden: false, visibilityState: 'visible', documentElement: node(), body: { ...node(), children: [], insertAdjacentHTML: noop }, head: node(), activeElement: null,
    querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
  return {
    window: { ...listen }, document, addEventListener: noop, removeEventListener: noop,
    setInterval: () => 0, clearInterval: noop,
    matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
    localStorage: memStorage(), sessionStorage: memStorage(),
    location: { href: 'https://example.invalid/', origin: 'https://example.invalid', hash: '', search: '', pathname: '/' },
    innerWidth: 1280, innerHeight: 800,
  };
}

// Load one or more of the shelf's modules (app.js, its parts app-*.js, or any other) as shipped, from `dir` (a file: URL
// or path of the folder: _src/site/shelf or a room). The modules named in `files` are linked to each other as in the
// browser (live bindings, cycles and all); every other name a module imports is taken from `env` (one flat object: `api`,
// `store`, `toast`, `papers`…), else it is undefined — and a name given in `env` is taken from there even when it comes
// from one of `files`. Names in `env` that the module neither imports nor declares stand for the browser's globals inside
// it (localStorage, fetch, document…), as do the quiet defaults above. `expose` names functions and constants a module
// keeps to itself, which are then exported for the test as well; the module's code is not otherwise touched, and a name
// none of them declares fails the load. `import('./x.js')` inside a module takes env['./x.js'] when given, else the
// shipped file beside it. Returns the exports of all the files, live (one object; the first file to export a name wins).
// A collaborator a module declares itself can be played too: `replace` {name: value} renames the module's own declaration
// (to __was_name) and gives the test's value under the name; with `swapDeclared`, every name in `env` that a module declares
// (once, by itself) is replaced so. `wrap` {name: (shipped) => fn} keeps a declared function but puts the test's wrapper
// in its place (to count or await its calls). `importsFor` {file: {...}} gives one file its own imports, ahead of `env`.
// live(v): an import the test changes while the module runs (a `let` another module exports): call .set(x) on it.
class Live { constructor(value) { this.value = value; this.setters = []; } set(x) { this.value = x; this.setters.forEach((f) => f(x)); } }
export const live = (value) => new Live(value);
let liveSeq = 0;
// (app-beside.js as on a screen with no room for a sheet beside its list, and no judgment's own file on the shelf, unless the test plays or loads it)
const QUIET = { lawView: () => true, fileOfCase: () => null, isOfCase: () => false, hereLine: () => '', openHere: () => false, beside: () => null, canBeside: () => false, canPage: () => false, roomy: () => false, steady: (fn) => fn(), besideIn: noop, leaveBeside: noop, lineAt: () => null, toLine: noop, toList: noop, letGo: noop, askedHere: () => null, textSize: () => 'm' };
// (app-law-favs.js: rows and cards without their 즐겨찾기 button, likewise)
// (unbroken: app.js's own, so that a test sees what a row holds)
Object.assign(QUIET, { lineName: (f) => f.name, unbroken: Function(`${/const unbroken = .*/.exec(readFileSync(new URL('site/shelf/app.js', import.meta.url), 'utf8'))[0]}; return unbroken`)(), caseRowFav: (row) => row, artRowFav: (row) => row, caseCardFav: (card) => card, artCardFav: () => '', caseSheetFav: noop, favSec: noop, dropRow: (x) => x.remove() });
const texts = new Map();   // (each shipped file is read once)
const DECL = /^(?:export\s+)?(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)(\s*[=(])?/, LIST = /^(?:let|const|var)\s/;
const tmpRoot = mkdtempSync(path.join(tmpdir(), 'shelf-parts-'));
writeFileSync(path.join(tmpRoot, 'package.json'), '{"type":"module"}\n');
process.on('exit', () => { try { rmSync(tmpRoot, { recursive: true, force: true }); } catch (e) { /* left for the system */ } });
export async function loadPart(dir, files, env = {}, { expose = [], replace = {}, swapDeclared = false, importsFor = {}, wrap = {} } = {}) {
  const base = asFile(dir);
  const folder = new URL(base.href.endsWith('/') ? base.href : base.href + '/');
  const list = [].concat(files);
  const names = new Set(list.map((f) => f.replace(/\.js$/, '')));
  env = { ...(names.has('app-outline') ? {} : { floatOn: noop }), ...(names.has('app-draw') ? {} : { strut: noop }), ...(names.has('app-ui') ? {} : { pullDown: noop }), ...env };   // (the floating button, the page held as tall as it was, a panel pulled down: a screen's trimmings)
  const key = '__part' + (++seq);
  loads(env);
  const here = path.join(tmpRoot, String(seq));
  mkdirSync(here);
  const shippedTerms = await import(new URL('terms.js', folder).href).catch(() => undefined);   // (plain lists that laws.js reads as it is loaded)
  const judgment = await import(new URL('judgment.js', folder).href).catch(() => ({}));   // (reads a text and no more: the shipped one, unless the test gives its own)
  const bindings = {};
  const globals = { ...browserDefaults(), ...env };
  // (modules listen on the window and the document when they are loaded: one played by the test that does not listen is
  // given quiet ears)
  for (const t of [env.window, env.document]) if (t && typeof t === 'object') for (const k of ['addEventListener', 'removeEventListener']) if (typeof t[k] !== 'function') t[k] = noop;
  globalThis[key] = { b: bindings, g: globals, r: replace, w: wrap };
  const exposed = new Set(), replaced = new Set(), wrapped = new Set();
  for (const f of list) {
    const url = new URL(f, folder);
    let src = texts.get(url.href) ?? texts.set(url.href, readFileSync(url, 'utf8')).get(url.href);
    const imported = new Set();
    // (importsFor[f]: what this one file imports, ahead of env)
    const own = { terms: shippedTerms, ...env, ...(importsFor[f] || {}) };
    const bind = (n, mod) => {
      const k = f + ':' + n; bindings[k] = n in own ? own[n] : mod === 'judgment' ? judgment[n] : QUIET[n];
      // (a live(…) value is imported as a live binding: the test changes it with .set(v), as the exporting module would)
      if (own[n] instanceof Live) {
        const mod = `__live${++liveSeq}.js`;
        writeFileSync(path.join(here, mod), `export let v = globalThis.${key}.b[${JSON.stringify(k)}].value;\nglobalThis.${key}.b[${JSON.stringify(k)}].setters.push((x) => { v = x; });\n`);
        return `import { v as ${n} } from './${mod}';`;
      }
      return `const ${n} = globalThis.${key}.b[${JSON.stringify(k)}];`;
    };
    src = src.replace(IMPORT, (all, star, list_, mod) => {
      if (star) {
        imported.add(star);
        if (names.has(mod) && !(star in own)) return `import * as ${star} from './${mod}.js';`;
        return bind(star);
      }
      const parts = list_.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+as\s+/));
      const linked = [], given = [];
      for (const [name, alias] of parts) {
        const local = alias || name;
        imported.add(local);
        if (names.has(mod) && !(local in own)) linked.push(alias ? `${name} as ${alias}` : name);
        else given.push(local);
      }
      return (linked.length ? `import { ${linked.join(', ')} } from './${mod}.js'; ` : '') + given.map((n) => bind(n, mod)).join(' ');
    });
    if (/^import\s+(?!.*from '\.\/[\w.-]+\.js';)/m.test(src)) throw new Error(url + ': an import this harness does not rewrite');
    const word = (n) => `(?<![\\w$])${n.replace(/\$/g, '\\$')}(?![\\w$])`;
    // The names the module declares at the start of a line: one declaration (`single` when it is given its value there),
    // or each name of a `let a, b, c` before any `=`. Read line by line once; a renamed declaration is read again.
    const lines = src.split('\n'), count = new Map(), singles = new Set(), info = [];
    const add = (n, d) => count.set(n, (count.get(n) || 0) + d);
    const read = (i, d) => {
      const line = lines[i], m = DECL.exec(line), names = [];
      if (m) { names.push(m[1]); if (d > 0 && m[2]) singles.add(m[1]); }
      if (LIST.test(line)) {
        let text = '';
        for (let j = i; j < lines.length; j++) { const cut = lines[j].search(/[=;]/); text += (cut < 0 ? lines[j] : lines[j].slice(0, cut)) + '\n'; if (cut >= 0) break; }
        for (const w of text.matchAll(/[\w$]+/g)) names.push(w[0]);
      }
      names.forEach((n) => add(n, d));
      return m && m[1];
    };
    lines.forEach((line, i) => { info[i] = read(i, 1); });
    const declared = (n) => (count.get(n) || 0) > 0;
    const exported = (n) => new RegExp(`^export\\s*\\{[^}]*${word(n)}[^}]*\\}|^export\\s+(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+${word(n)}`, 'm').test(src);
    // (renames the first declaration of n; fn: only a function's)
    const rename = (n, fn) => {
      const i = info.findIndex((d, j) => d === n && (!fn || /^(?:export\s+)?(?:async\s+)?function/.test(lines[j])));
      if (i < 0) return false;
      read(i, -1);
      lines[i] = lines[i].replace(new RegExp(`^((?:export\\s+)?(?:async\\s+)?(?:function\\*?|const|let|var|class)\\s+)${word(n)}`), `$1__was_${n}`);
      info[i] = read(i, 1);
      return true;
    };
    // a collaborator the module declares, played by the test: its declaration is renamed (__was_name), and the name is the test's
    // (swapDeclared: a name in env that the module declares itself is such a collaborator too)
    if (swapDeclared) for (const n of Object.keys(env)) if (!imported.has(n) && singles.has(n) && !(n in replace)) { replace = { ...replace, [n]: env[n] }; globalThis[key].r = replace; }
    const swap = Object.keys(replace).filter((n) => !imported.has(n) && declared(n));
    for (const n of swap) {
      rename(n);
      if (declared(n)) throw new Error(url + ': ' + n + ' is declared in a way the harness cannot replace');
      replaced.add(n);
    }
    const wraps = Object.keys(wrap).filter((n) => !imported.has(n) && rename(n, true));
    wraps.forEach((n) => wrapped.add(n));
    src = lines.join('\n');
    const shadow = Object.keys(globals).filter((n) => /^[A-Za-z_$][\w$]*$/.test(n) && !imported.has(n) && !declared(n) && !swap.includes(n) && !wraps.includes(n));
    src = src.replace(/\bimport\.meta\.url\b/g, JSON.stringify(url.href))
      .replace(/\bimport\((['"])(\.\/[\w.-]+\.js)\1\)/g, (all, q, p) => `globalThis.${key}.dyn(${JSON.stringify(p)}, ${JSON.stringify(url.href)})`);
    const mine = [].concat(expose).filter((n) => !imported.has(n) && declared(n) && !exported(n));
    mine.forEach((n) => exposed.add(n));
    const head = (shadow.length ? `const {${shadow.join(',')}} = globalThis.${key}.g;\n` : '')
      + (swap.length ? `const {${swap.join(',')}} = globalThis.${key}.r;\n` : '')
      + wraps.map((n) => `const ${n} = globalThis.${key}.w.${n}(__was_${n});\n`).join('');
    const tail = mine.length ? `\nexport { ${mine.join(', ')} };` : '';
    writeFileSync(path.join(here, f), head + src + tail + `\n//# from ${url.pathname}\n`);
  }
  globalThis[key].dyn = (p, from) => (p in env ? Promise.resolve(env[p]) : import(new URL(p, from).href));
  const mods = [];
  for (const f of list) mods.push(await import(pathToFileURL(path.join(here, f)).href));
  const out = new Proxy({}, {
    get: (t, n) => { for (const m of mods) if (n in m) return m[n]; return undefined; },
    has: (t, n) => mods.some((m) => n in m),
    ownKeys: () => [...new Set(mods.flatMap((m) => Object.keys(m)))],
    getOwnPropertyDescriptor: (t, n) => (mods.some((m) => n in m) ? { enumerable: true, configurable: true, value: out[n] } : undefined),
  });
  const unknown = [...Object.keys(replace).filter((n) => !replaced.has(n)), ...Object.keys(wrap).filter((n) => !wrapped.has(n))];
  if (unknown.length) throw new Error('not declared in ' + list.join(', ') + ': ' + unknown.join(', '));
  const missing = [].concat(expose).filter((n) => !(n in out));
  if (missing.length) throw new Error('not declared in ' + list.join(', ') + ': ' + missing.join(', '));
  return out;
}

// The same, with the shelf's own app.js first among the files, so that its small helpers ($, esc, unbidi, safeHref, el…)
// are the shipped ones; a name in `env` still stands in for any of them. app.js starts the shelf when it is loaded (boot):
// here its first word with the server (api.loadToken) never answers, so it starts nothing.
export function loadShelf(dir, parts, env = {}, opts = {}) {
  // (app.js's own api and store: the test's, with what boot asks first made quiet; or, with opts.appEnv, as the test gives)
  const quiet = { setSignedOutHandler: noop, setReachHandler: noop, loadToken: () => new Promise(noop) };
  const api = { ...(env.api || {}), ...quiet };
  const store = { get: async () => null, put: async () => {}, del: async () => {} };
  // (app.js reads its version from the page's root when it is loaded: a document played by the test is given one)
  if (env.document && !env.document.documentElement) env.document.documentElement = browserDefaults().document.documentElement;
  const importsFor = { ...(opts.importsFor || {}), 'app.js': { api, store, ...(opts.appEnv || {}) } };
  const files = [].concat(parts);
  if (!files.includes('app-steps.js')) env = { paintSteps: noop, onStep: noop, stepsHtml: () => '', ...env };   // (the head’s three buttons: every step tells them)
  if (!('early' in env)) env = { early: { earlyPaper: noop, load: noop, told: noop }, ...env };   // (the old papers' list: none, unless the test has one)
  return loadPart(dir, ['app.js', ...files], env, { ...opts, importsFor });
}

// A stand-in element for code that fills a sheet (sheet(html) → box) and wires its controls ($('.x', box).onclick = …):
// every selector gives the same element each time, which keeps what is set on it.
export function fakeBox() {
  const els = new Map();
  const make = (sel) => ({ sel, dataset: {}, style: {}, innerHTML: '', textContent: '', hidden: false, value: '', checked: false,
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, contains: () => false, addEventListener(t, f) { (this.on ||= {})[t] = f; }, removeEventListener: noop,
    setAttribute: noop, removeAttribute: noop, querySelector: (s) => get(s), querySelectorAll: () => [], closest: () => null, append: noop, remove: noop, focus: noop, click: noop });
  const get = (sel) => { if (!els.has(sel)) els.set(sel, make(sel)); return els.get(sel); };
  const box = make('box');
  box.querySelector = get;
  return { box, $: (sel, root) => get(sel), els, get };
}

// The parts of the Reader kept in files of their own (reader-*.js: each a class whose methods reader.js puts on the Reader).
export const READER_PARTS = ['reader-marks.js', 'reader-select.js', 'reader-refs.js', 'reader-cite.js', 'reader-panel.js', 'reader-find.js', 'reader-slip.js'];
// The shipped Reader class (reader.js, loaded whole with its parts). `env` plays its collaborators: a name reader.js declares
// itself (clamp, GAP, el, a tuning constant…) stands in for its own, any other for an import or a browser global.
export async function readerWith(dir, env = {}) {
  return (await loadPart(dir, ['reader.js', ...READER_PARTS], env, { swapDeclared: true })).Reader;
}
