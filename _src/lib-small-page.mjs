// A page small enough for Node: elements, letters, the places between them and the selection, as the 한글 editor
// (app-hwp.js) asks for them. It has no layout and does no editing of its own: a test puts letters where a browser would.
export function smallPage() {
  const live = [];   // every range and the selection: their ends go with the nodes, as in a browser
  const path = (n) => { const out = []; for (; n.parentNode; n = n.parentNode) out.unshift(n.parentNode.childNodes.indexOf(n)); return out; };
  const order = (a, z) => { const x = [...path(a[0]), a[1]], y = [...path(z[0]), z[1]]; for (let i = 0; i < x.length && i < y.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return Math.sign(x.length - y.length); };
  class Node {
    constructor(type) { this.nodeType = type; this.parentNode = null; this.childNodes = []; }
    get isConnected() { return body.contains(this); }
    get nextSibling() { const k = this.parentNode ? this.parentNode.childNodes : []; return k[k.indexOf(this) + 1] || null; }
    contains(n) { for (; n; n = n.parentNode) if (n === this) return true; return false; }
    remove() {
      const p = this.parentNode; if (!p) return; const i = p.childNodes.indexOf(this);
      for (const r of live) r.ends = r.ends.map(([n, o]) => (this.contains(n) ? [p, i] : n === p && o > i ? [n, o - 1] : [n, o]));
      p.childNodes.splice(i, 1); this.parentNode = null;
    }
    compareDocumentPosition(n) { return n === this ? 0 : this.contains(n) ? 20 : n.contains(this) ? 10 : order([this, 0], [n, 0]) < 0 ? 4 : 2; }
  }
  class Text extends Node {
    constructor(data) { super(3); this.data = String(data); }
    get length() { return this.data.length; } get textContent() { return this.data; } cloneNode() { return new Text(this.data); }
  }
  const one = (e, s, scope) => s === '*' || s.match(/:scope|:not\([^)]*\)|\[[^\]]*\]|\.?[\w-]+/g).every((k) => {
    if (k === ':scope') return e === scope; if (k[0] === ':') return !one(e, k.slice(5, -1), scope); if (k[0] === '.') return e.classList.contains(k.slice(1));
    if (k[0] === '[') { const [, a, v] = k.match(/([\w-]+)(?:=["']?([^"'\]]*))?/); return a in e.attrs && (v === undefined || e.attrs[a] === v); }
    return e.tagName === k.toUpperCase();
  });
  const chain = (e, steps, scope) => {
    const child = steps.at(-1)[0] === '>', rest = steps.slice(0, -1); if (!e || !one(e, steps.at(-1).replace('>', ''), scope)) return false; if (!rest.length) return true;
    for (let p = e.parentNode; p; p = child ? null : p.parentNode) if (chain(p, rest, scope)) return true; return false;
  };
  const fits = (e, sel, scope) => sel.split(',').some((s) => chain(e, s.trim().replace(/\s*>\s*/g, ' >').split(/\s+/), scope));
  class Elem extends Node {
    constructor(tag) {
      super(1); this.tagName = tag.toUpperCase(); this.attrs = {}; this.style = { setProperty() {} }; this.ears = {}; const names = new Set();
      this.classList = { [Symbol.iterator]: () => names.values(), replace: (a, b) => names.delete(a) && !!names.add(b), add: (...k) => k.forEach((x) => names.add(x)), remove: (...k) => k.forEach((x) => names.delete(x)), contains: (k) => names.has(k), toggle: (k, on = !names.has(k)) => { if (on) names.add(k); else names.delete(k); return on; } };
      Object.defineProperty(this, 'className', { get: () => [...names].join(' '), set: (v) => { names.clear(); String(v).split(/\s+/).filter(Boolean).forEach((k) => names.add(k)); } });
      const key = (k) => 'data-' + k; this.dataset = new Proxy(this.attrs, { get: (a, k) => a[key(k)], set: (a, k, v) => { a[key(k)] = String(v); return true; }, has: (a, k) => key(k) in a });
    }
    get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
    get firstChild() { return this.childNodes[0] || null; } get lastChild() { return this.childNodes.at(-1) || null; }
    get firstElementChild() { return this.children[0] || null; } get lastElementChild() { return this.children.at(-1) || null; }
    beside(d) { const k = this.parentNode ? this.parentNode.children : [], i = k.indexOf(this) + d; return i < 0 ? null : k[i] || null; }
    get nextElementSibling() { return this.beside(1); } get previousElementSibling() { return this.beside(-1); }
    insertBefore(n, at) {
      if (n === at) return n; n.remove(); const i = at ? this.childNodes.indexOf(at) : this.childNodes.length;
      for (const r of live) r.ends = r.ends.map(([x, o]) => (x === this && o > i ? [x, o + 1] : [x, o])); this.childNodes.splice(i, 0, n); n.parentNode = this; return n;
    }
    append(...all) { for (const n of all) this.insertBefore(n instanceof Node ? n : new Text(n), null); }
    after(...all) { const at = this.nextSibling; for (const n of all) this.parentNode.insertBefore(n, at); }
    prepend(...all) { const at = this.firstChild; for (const n of all) this.insertBefore(n instanceof Node ? n : new Text(n), at); }
    replaceChildren(...all) { for (const n of [...this.childNodes]) n.remove(); this.append(...all); }
    get textContent() { return this.childNodes.map((n) => n.textContent).join(''); } set textContent(t) { this.replaceChildren(...(t ? [t] : [])); }
    set innerHTML(html) {
      this.replaceChildren(); let at = this; const plain = (t) => t.replace(/&(amp|lt|gt|quot|#39);/g, (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[k]);
      for (const [, end, tag, more, text] of String(html).matchAll(/<(\/?)([a-z]+)([^>]*)>|([^<]+)/g)) {
        if (text) at.append(plain(text)); else if (end) at = at.parentNode; else {
          const e = new Elem(tag); for (const [, k, v = ''] of more.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) if (k === 'class') e.className = v; else e.attrs[k] = plain(v);
          at.append(e); if (!/^(br|col|img|input)$/.test(tag) && !more.endsWith('/')) at = e;
        }
      }
    }
    cloneNode(deep) { const e = new Elem(this.tagName); e.className = this.className; Object.assign(e.attrs, this.attrs); if (deep) e.append(...this.childNodes.map((n) => n.cloneNode(true))); return e; }
    matches(s) { return fits(this, s); } closest(s) { for (let e = this; e; e = e.parentNode) if (fits(e, s)) return e; return null; }
    querySelectorAll(s) { const out = [], go = (n) => { for (const c of n.children) { if (fits(c, s, this)) out.push(c); go(c); } }; go(this); return out; } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
    setAttribute(k, v) { this.attrs[k] = String(v); } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return this.attrs[k] ?? null; }
    get contentEditable() { return this.attrs.contenteditable || 'inherit'; } set contentEditable(v) { this.attrs.contenteditable = v; }
    get isContentEditable() { for (let e = this; e; e = e.parentNode) if (e.contentEditable !== 'inherit') return e.contentEditable !== 'false'; return false; }
    getBoundingClientRect() { return this.rect || { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
    addEventListener(k, f) { (this.ears[k] = this.ears[k] || []).push(f); } removeEventListener() {} fire(k, e = {}) { for (const f of this.ears[k] || []) f(e); return e; }
    focus() { document.activeElement = this; } blur() { document.activeElement = null; }
  }
  const part = (n, a, z) => {   // n with only what is between two places
    if (n.nodeType === 3) return new Text(n.data.slice(a[0] === n ? a[1] : 0, z[0] === n ? z[1] : undefined));
    const c = n.cloneNode(); n.childNodes.forEach((x, i) => { if (order([n, i + 1], a) > 0 && order([n, i], z) < 0) c.append(part(x, a, z)); }); return c;
  };
  class Range {
    constructor(a = [body, 0], z = a) { this.ends = [a, z]; live.push(this); }
    get startContainer() { return this.ends[0][0]; } get startOffset() { return this.ends[0][1]; } get endContainer() { return this.ends[1][0]; } get endOffset() { return this.ends[1][1]; }
    get collapsed() { return !order(...this.ends); } cloneRange() { return new Range(...this.ends); }
    setStart(n, o) { const a = [n, o]; this.ends = [a, order(a, this.ends[1]) > 0 ? a : this.ends[1]]; } setEnd(n, o) { const z = [n, o]; this.ends = [order(this.ends[0], z) > 0 ? z : this.ends[0], z]; }
    comparePoint(n, o) { return order([n, o], this.ends[0]) < 0 ? -1 : order([n, o], this.ends[1]) > 0 ? 1 : 0; }
    compareBoundaryPoints(how, r) { return order(this.ends[how === 2 || how === 1 ? 1 : 0], r.ends[how === 2 || how === 3 ? 1 : 0]); }
    insertNode(n) { let [at, o] = this.ends[0]; if (at.nodeType === 3) { const x = at, rest = new Text(x.data.slice(o)); at = x.parentNode; o = at.childNodes.indexOf(x) + 1; at.insertBefore(rest, at.childNodes[o] || null); x.data = x.data.slice(0, -rest.data.length || undefined); } at.insertBefore(n, at.childNodes[o] || null); }
    cloneContents() { let n = this.startContainer; while (n.nodeType === 3 || !n.contains(this.endContainer)) n = n.parentNode; return part(n, ...this.ends); }
    getClientRects() { return []; } getBoundingClientRect() { return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }; }
  }
  const body = new Elem('body'), sel = { ends: [] }; live.push(sel);
  const end = (i) => (sel.ends[i] ? sel.ends[i] : [null, 0]), selection = {   // (its ends: where it was begun, and where the caret is)
    get rangeCount() { return sel.ends.length ? 1 : 0; }, get anchorNode() { return end(0)[0]; }, get anchorOffset() { return end(0)[1]; }, get focusNode() { return end(1)[0]; }, get focusOffset() { return end(1)[1]; },
    get isCollapsed() { return !sel.ends.length || !order(...sel.ends); }, getRangeAt: () => new Range(...[...sel.ends].sort(order)),
    collapse: (n, o = 0) => { sel.ends = n ? [[n, o], [n, o]] : []; }, setBaseAndExtent: (a, i, z, j) => { sel.ends = [[a, i], [z, j]]; }, removeAllRanges: () => { sel.ends = []; }, addRange: (r) => { sel.ends = [...r.ends]; },
  };
  const document = {
    body, documentElement: body, activeElement: null, addEventListener() {}, removeEventListener() {}, querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s),
    createElement: (t) => (t === 'canvas' ? { getContext: () => ({ measureText: () => ({ width: 0 }) }) } : new Elem(t)), createTextNode: (t) => new Text(t), createRange: () => new Range(),
    createTreeWalker(root, what, take = () => 1) { const out = [], go = (n) => { for (const c of n.childNodes) { const v = what >> (c.nodeType - 1) & 1 ? take(c) : 3; if (v === 1) out.push(c); if (v !== 2) go(c); } }; go(root); return { currentNode: root, nextNode() { const n = out.shift() || null; if (n) this.currentNode = n; return n; } }; },
  };
  const el = (tag, cls, html) => { const e = new Elem(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  return { document, getSelection: () => selection, el, $: (s, r = document) => r.querySelector(s) };
}
