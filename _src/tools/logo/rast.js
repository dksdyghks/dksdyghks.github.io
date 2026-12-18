// rasterize: node rast.js jobs.json   jobs = [[svgPath, size, outPng, bg?], ...]  (svg drawn at size x size CSS px, DSF 1 unless 5th arg)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const b = await chromium.launch();
  const ctxs = {};
  for (const [src, size, out, bg, dsf] of jobs) {
    const k = dsf || 1;
    if (!ctxs[k]) ctxs[k] = await (await b.newContext({ deviceScaleFactor: k })).newPage();
    const p = ctxs[k];
    await p.setViewportSize({ width: size, height: size });
    const svg = fs.readFileSync(src, 'utf8').replace('<svg ', `<svg width="${size}" height="${size}" `);
    await p.setContent(`<html><body style="margin:0;background:${bg || 'transparent'}">${svg}</body></html>`);
    await p.screenshot({ path: out, omitBackground: !bg, clip: { x: 0, y: 0, width: size, height: size } });
  }
  await b.close();
})();
