// 책장: where the folders of one level stand. Arithmetic only: app-folders.js draws it and drags in it.
//   line   [[id, column], …] — the columns rise, gaps allowed; a level is lines, top to bottom, none of them empty
//   C      how many columns the grid has now: a line longer than that wraps, one that reaches past it is drawn closer
//   row    what one row of the grid shows: [[id, cell], …]
// The shelf keeps { ids, cells? }: ids in reading order (what an older app, the rows and the tree go by), cells = { id: [line, column] }.
// One line with no gap is a plain order and has no cells.

const good = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= 999);
const cellOf = (cells, id) => (cells && Object.hasOwn(cells, id) && good(cells[id]) ? cells[id] : null);
const rising = (line) => { let c = -1; return line.map(([id, k]) => [id, (c = Math.max(k, c + 1))]); };   // (a column not past the one before: the next)
const packed = (ids) => ids.map((id, i) => [id, i]);
const rowsOf = (line, C) => (line.length > C ? Array.from({ length: Math.ceil(line.length / C) }, (_, r) => packed(line.slice(r * C, r * C + C).map(([id]) => id)))
  : [line.map(([id, k], i) => [id, Math.min(k, C - line.length + i)])]);
const seen = (lines, C) => lines.flatMap((l) => rowsOf(l, C));
const same = (a, b, C) => JSON.stringify(a.map((l) => rowsOf(l, C))) === JSON.stringify(b.map((l) => rowsOf(l, C)));   // (the same lines, and the same to look at)
const alike = (line, want, C) => (same([line], [want], C) ? line : want);   // the columns kept, when they show just what is wanted; else the ones seen

/* the arrangement of a level: ids, its folders in reading order; cells as kept (none: one line of all). A folder without a
   cell (new, restored, moved in) follows the last one on the screen, and wraps at the edge */
function arranged(ids, cells, C) {
  const by = new Map(), loose = [];
  for (const id of ids) { const v = cellOf(cells, id); if (!v) loose.push(id); else if (by.has(v[0])) by.get(v[0]).push([id, v[1]]); else by.set(v[0], [[id, v[1]]]); }
  if (!by.size) return ids.length ? [packed(ids)] : [];
  const lines = [...by].sort((a, b) => a[0] - b[0]).map(([, l]) => rising(l.sort((a, b) => a[1] - b[1])));
  if (!loose.length) return lines;
  const last = lines.pop(), tail = rowsOf(last, C).at(-1), next = tail.at(-1)[1] + 1, flows = next === tail.length;   // flows: no gap in that row, so the line simply goes on into the next
  const on = flows ? loose : loose.slice(0, C - next), long = rising([...last, ...on.map((id) => [id, 0])]);
  lines.push(long.length > C ? long : alike(long, [...tail, ...on.map((id, i) => [id, next + i])], C));
  if (on.length < loose.length) lines.push(packed(loose.slice(on.length)));
  return lines;
}
// what the shelf keeps of it
function record(lines) {
  const ids = lines.flat().map(([id]) => id);
  if (!lines.length || (lines.length === 1 && lines[0].every(([, k], i) => k === i))) return { ids };
  return { ids, cells: Object.fromEntries(lines.flatMap((l, n) => l.map(([id, k]) => [id, [n, k]])).filter(([, v]) => good(v))) };
}
// a new sequence (given in 순서 바꾸기 or in the rows) poured into the same cells; was: the ids as they were read
function pour(was, cells, ids) {
  const at = was.map((id) => cellOf(cells, id)).filter(Boolean);
  return at.length ? Object.fromEntries(ids.slice(0, at.length).map((id, i) => [id, at[i]])) : undefined;
}

/* ---------- one folder held ----------
   The arrangement without it: the unbroken run after it closes up by one. Where the pointer is, is always measured on these
   rows, so none of them goes while it is held: one it stood in alone, or that its wrapped line no longer fills, stays, empty. */
function hold(lines, id, C) {
  const without = lines.map((l) => {
    const i = l.findIndex(([d]) => d === id); if (i < 0) return l;
    let c = l[i][1];
    return l.flatMap(([d, k], j) => (j === i ? [] : [[d, j > i && k === c + 1 ? c++ : k]]));
  });
  const rows = without.flatMap((l, line) => rowsOf(lines[line], C).map((_, r) => ({ line, from: r * C, row: rowsOf(l, C)[r] || [] })));
  return { id, C, was: lines, lines: without, rows };
}
// where the middle of the held tile is (x in columns, y in rows: a row's middle is a whole number) → { row, col }, or
// { gap, col }: a new line above that row (gap = the number of rows: below the last)
function aim({ rows, C }, x, y) {
  const col = Math.max(0, Math.min(C - 1, Math.floor(x))), near = Math.round(y) || 0;
  if (rows[near] && Math.abs(y - near) <= .33) return { row: near, col };
  const gap = Math.max(0, Math.min(rows.length, Math.ceil(y))), empty = [gap - 1, gap].find((r) => rows[r] && !rows[r].row.length);
  return empty === undefined ? { gap, col } : { row: empty, col };   // (beside the empty row it left: that row)
}
// put down there → { lines: the arrangement then, rows: what is seen (the empty row still there), at: [row, cell] of the one held }
function put({ id, C, lines, rows }, to) {
  const { col } = to, me = [[id, col]], r = to.gap ?? to.row, here = rows[r], n = here ? here.line : lines.length;
  let parts, pics;   // the lines in the place of line n, and the rows they are seen in
  if (to.gap !== undefined) {
    const cut = here && here.from ? here.from : 0, own = rows.filter((x) => x.line === n).map((x) => x.row);
    parts = cut ? [lines[n].slice(0, cut), me, start(lines[n].slice(cut), C)] : here ? [me, lines[n]] : [me];
    pics = [...own.slice(0, cut / C), me, ...own.slice(cut / C)];
  } else {
    const line = lines[n], { from, row } = here, last = rows[r + 1]?.line !== n;
    if ((from || !last) && last && col > row.length) parts = [line.slice(0, from), into(start(line.slice(from), C), id, col, C)];   // past the end of a wrapped line: its last row comes away, a line of its own
    else if (from || !last || line.length === C) { const i = Math.min(from + col, line.length); parts = [rising([...line.slice(0, i), [id, 0], ...line.slice(i)])]; }   // (its place in the sequence; a full row wraps)
    else parts = [into(line, id, col, C)];
    pics = seen(parts, C);
  }
  const shown = [...rows.filter((x) => x.line < n).map((x) => x.row), ...pics, ...rows.filter((x) => x.line > n).map((x) => x.row)];
  const at = shown.findIndex((x) => x.some(([d]) => d === id));
  return { lines: [...lines.slice(0, n), ...parts, ...lines.slice(n + 1)].filter((l) => l.length), rows: shown, at: [at, shown[at].find(([d]) => d === id)[1]] };
}
// a line cut off from the front of another begins at the first column
const start = (line, C) => (line.length ? alike(line.map(([id, k]) => [id, k - line[0][1]]), packed(line.map(([id]) => id)), C) : []);
// into a line with room on its row: the very cell. Taken: the ones from there on go right until a gap takes it up, or, with none before the edge, left
function into(line, id, col, C) {
  const row = line.length ? rowsOf(line, C)[0] : [], taken = new Set(row.map(([, k]) => k));
  let lo = col, hi = col, by = 0;
  if (taken.has(col)) { while (taken.has(hi)) hi++; if (hi < C) by = 1; else { while (taken.has(lo)) lo--; by = -1; } }
  const want = [...row.map(([d, k]) => [d, (by > 0 ? k >= col && k < hi : by < 0 && k > lo && k <= col) ? k + by : k]), [id, col]].sort((a, b) => a[1] - b[1]);
  const i = want.findIndex(([d]) => d === id), long = rising([...line.slice(0, i), [id, col], ...line.slice(i)]);
  // (the others keep the columns they have on a wider screen: as they are, or, where the line is drawn closer here, giving way there too)
  const still = line.every(([, k], j) => long[j < i ? j : j + 1][1] === k), closer = row.some(([, k], j) => k !== line[j][1]);
  return still || closer ? alike(long, want, C) : want;
}

export { cellOf, arranged, seen, same, record, pour, hold, aim, put };
