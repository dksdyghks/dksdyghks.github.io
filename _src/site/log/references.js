// Presentation only. Pair bracketed citations with numbered source paragraphs
// in a rendered public article. The post, editor and link targets stay intact.
const app = document.getElementById('app');

function formatSources() {
  const article = app.querySelector(':scope > article.article');
  if (!article || article.querySelector('.a-meta .lock')) return;
  const body = article.querySelector(':scope > .a-body[data-format="standard"]');
  if (!body) return;

  const notes = new Set();
  const paragraphs = body.querySelectorAll(':scope > p');
  for (const p of paragraphs) {
    const marker = /^\s*\[(\d{1,4})\]\s+/.exec(p.textContent);
    if (!marker || !p.querySelector('a[href]')) continue;
    notes.add(marker[1]);
    p.classList.add('reference');
    for (const a of p.querySelectorAll('a[href]')) {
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
  if (!notes.size) return;
  for (const p of paragraphs) {
    if (p.classList.contains('reference')) continue;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (t.data.includes('[') && !t.parentElement.closest('a, sup, code')) nodes.push(t);
    }
    for (const t of nodes) {
      const parts = document.createDocumentFragment();
      let pos = 0;
      for (const match of t.data.matchAll(/\[(\d{1,4})\]/g)) {
        if (!notes.has(match[1])) continue;
        const sup = document.createElement('sup');
        sup.textContent = match[0];
        parts.append(t.data.slice(pos, match.index), sup);
        pos = match.index + match[0].length;
      }
      if (pos) {
        parts.append(t.data.slice(pos));
        t.replaceWith(parts);
      }
    }
  }
}

if (app) {
  // The router replaces the direct child of main. Do not observe typing,
  // scrolling or modifications inside the article.
  new MutationObserver(formatSources).observe(app, {childList: true});
  formatSources();
}
