// A small stand-in for KCI's index on this device (kciq.js) for tests: the given records, found by words of their title, author
// or journal as the shipped one finds them. asked: every question, in order. off(): the index out of reach from then on.
const bare = (s) => String(s || '').normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
export function indexWith(rows, asked = []) {
  let out = false;
  const say = (q) => { asked.push(q); if (out) throw new Error('unavailable'); };
  return {
    asked, off() { out = true; },
    ready: async () => !out,
    article: async (id) => { say(id); return rows.find((r) => r.id === id) || null; },
    doiArticle: async (doi) => { say(doi); return rows.find((r) => r.doi && r.doi.toLowerCase() === String(doi).toLowerCase()) || null; },
    journals: async () => [...new Set(rows.map((r) => (r.journal || '') + '\u0001' + (r.publisher || '')))].filter((x) => x[0] !== '\u0001').map((x) => [...x.split('\u0001'), 1]),
    search: async (q, { journal, y0 = 0, y1 = 9999, size = 20 } = {}) => {
      say(q || journal);
      const ws = String(q).split(/\s+/).map(bare).filter(Boolean);
      const hits = rows.filter((r) => { const all = bare([r.t, ...(r.a || []), r.journal].join(' ')); return ws.every((w) => all.includes(w)) && (!journal || typeof journal === 'number' || journal === r.journal + '\u0001' + r.publisher) && +(r.y || 0) >= y0 && +(r.y || 0) <= y1; });
      return { rows: hits.slice(0, size), total: hits.length };
    },
  };
}
