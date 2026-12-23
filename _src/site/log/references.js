// Add keyboard-accessible round trips without changing the post, URL or history.
const app = document.getElementById('app');
const seen = new WeakSet();

function jump(element) {
  element.focus({preventScroll:true});
  element.scrollIntoView({block:'center'});
}

function button(text,label,activate) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'ref-jump';
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.onclick = activate;
  return b;
}

function breakLawLinks(note) {
  for (const a of note.querySelectorAll('a[href]')) {
    if (a.hostname !== 'www.law.go.kr' && a.hostname !== 'law.go.kr') continue;
    const t = a.firstChild;
    if (t?.nodeType !== Node.TEXT_NODE) continue;
    const prefix = t.data.match(/^https?:\/\/(?:www\.)?law\.go\.kr\/법령\//);
    if (prefix && t.length > prefix[0].length) {
      t.splitText(prefix[0].length);
      t.after(document.createElement('wbr'));
    }
  }
}

// One return button remembers the exact occurrence, even for repeated citations.
function citation(note,label,id) {
  const sup = document.createElement('sup');
  const link = button(label,'각주 '+id+' 보기',()=>{
    note.origin = link;
    jump(note.p);
  });
  if (!note.origin) {
    note.origin = link;
    note.p.tabIndex = -1;
    note.p.append('\u2060',button('↩','각주 '+id+' 본문으로 돌아가기',()=>jump(note.origin)));
  }
  sup.append(link);
  return sup;
}

function annotate(p,notes) {
  const walker = document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) {
    const t = walker.currentNode;
    if (t.data.includes('[') && !t.parentElement.closest('a, sup, code, button')) nodes.push(t);
  }
  for (const t of nodes) {
    const parts = document.createDocumentFragment();
    let pos = 0;
    for (const match of t.data.matchAll(/\[(\d{1,5})\]/g)) {
      const note = notes.get(match[1]);
      if (!note) continue;
      // (the joiner keeps the mark on the line of the word it follows)
      parts.append(t.data.slice(pos,match.index)+'\u2060',citation(note,match[0],match[1]));
      pos = match.index + match[0].length;
    }
    if (pos) {
      parts.append(t.data.slice(pos));
      t.replaceWith(parts);
    }
  }
}

const MARK = /^\s*\[(\d{1,5})\]\s+/;
const lines = p => [...p.childNodes].map(n => n.nodeName === 'BR' ? '\n' : n.textContent).join('').split('\n');

// Notes written one to a line come as one paragraph; the lines from the next number on become a paragraph of their own.
function split(p) {
  const text = lines(p);
  const br = [...p.childNodes].filter(n => n.nodeName === 'BR').find((_,i) => MARK.test(text[i+1]));
  if (!br) return;
  const rest = document.createElement('p');
  rest.className = 'reference';
  while (br.nextSibling) rest.append(br.nextSibling);
  br.remove();
  p.after(rest);
}

// Notes pasted from Word have no heading: a divider, then nothing but numbered paragraphs, each number used above it.
function closingRule(body) {
  const all = [...body.children], at = all.indexOf(body.querySelector(':scope > hr.b-hr:last-of-type')), notes = all.slice(at+1);
  if (at < 1 || !notes.length || !notes.every(e => e.matches('p') && MARK.test(e.textContent))) return null;
  const above = all.slice(0,at).map(e => e.textContent).join('\n');
  return notes.flatMap(lines).map(l => MARK.exec(l)).every(m => !m || above.includes('['+m[1]+']')) ? all[at] : null;
}

function formatSources(body) {
  const first = body?.firstElementChild;
  if (!first || seen.has(first)) return;
  seen.add(first);
  const notes = new Map(), passages = [];
  const closing = closingRule(body);
  let inNotes = false;
  for (const p of body.children) {
    if (p === closing) inNotes = true;
    if (p.matches('h2.b-h')) {
      inNotes = /^(각주|미주|주)$/.test(p.textContent.trim());
      if (!inNotes) passages.push(p);
      continue;
    }
    if (p.matches('blockquote')) {
      passages.push(p);
      continue;
    }
    if (!p.matches('p')) continue;
    const marker = MARK.exec(p.textContent);
    const linked = body.dataset.format === 'standard' && p.querySelector('a[href]');
    if (!marker || !(inNotes || linked || p.matches('.reference'))) {
      passages.push(p);
      continue;
    }
    split(p);
    const id = marker[1];
    // Ambiguous numbering must not jump to an arbitrary source.
    notes.set(id,notes.has(id) ? null : {p});
    p.classList.add('reference');
    breakLawLinks(p);
  }
  if (notes.size) for (const p of passages) annotate(p,notes);
}

if (app) {
  const render = () => formatSources(app.querySelector(':scope > article.article > .a-body'));
  new MutationObserver(render).observe(app,{childList:true});
  window.addEventListener('log-preview',event=>formatSources(event.detail));
  render();
}
