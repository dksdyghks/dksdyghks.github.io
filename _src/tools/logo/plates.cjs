// The site's icons (12.19): ivory Source Serif on an ink tile with the gold point of "0128.". The homepage and the Log
// carry 0128 as two lines ("01/28."); each 연구실 room its own number, one line, as on its door ("1502.", "608."), so a
// new room in _src/rooms.json gets its plate by running this again.
// Usage: serve a folder holding plate.html and ss4-latin.woff2 (the Source Serif 4 variable file home_fonts.py fetches)
// on PORT, then   node plates.cjs OUT REPO   and   python3 plates.py OUT REPO   and   python3 _src/sync-research.py --write
// Variants: L the framed tile (192, 512), Q the square framed one (apple-touch: iOS rounds it), K maskable (safe zone),
// M 32px (heavier, optical size 16), S 16px (heavier still, optical size 8).
const { chromium } = require('playwright');
const fs = require('fs');
const PORT = process.env.PORT || 8000, [out, repo] = process.argv.slice(2);
const list = JSON.parse(fs.readFileSync(repo + '/_src/rooms.json', 'utf8')), rooms = [...list.rooms, list.any];
const num = (r) => (r.room ? String(Number(r.room)) : '');  // "1502" is 1502호; /r/ has none (each of its rooms gets its own from /lab/)
const SPECS = [...['L', 'Q', 'M', 'S'].map((v) => ['01', '28', v, '0128']),
  ...rooms.flatMap((r) => ['L', 'Q', 'M', 'K'].map((v) => [num(r), '-', v, 'room-' + r.dir]))];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 600, height: 600 } });
  for (const [a, c, v, name] of SPECS) {
    await p.goto(`http://127.0.0.1:${PORT}/plate.html?a=${a}&b=${c}&v=${v}`); await p.waitForSelector('body[data-ok]');
    await p.locator('#T').screenshot({ path: `${out}/${name}-${v}.png`, omitBackground: true });
  }
  await b.close();
})();
