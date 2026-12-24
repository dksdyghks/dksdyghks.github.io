// Lists the KCI index's pieces that are not papers (paperonly.js aside) in paperonly.js, by row number:
//   node _src/site/shelf/_tools/kci_aside.mjs        prints how many, and writes the list
import { readFileSync, writeFileSync } from 'node:fs';
import { aside } from '../paperonly.js';
import { published } from '../../../lib-kciq.mjs';

const manifest = JSON.parse(published('index.json')), found = [];
for (let b = 0; b * manifest.block < manifest.slots; b++) published(`m/${b}.tsv`).toString().split('\n').slice(0, -1).forEach((line, k) => {
  const r = line.split('\t');
  if (aside({ t: r[12], journal: manifest.journals[Number(r[2])][0], fp: r[6], lp: r[7], ab: r[13], kw: r[14] ? [r[14]] : [], c: Number(r[9]) })) found.push(b * manifest.block + k);
});
const file = new URL('../paperonly.js', import.meta.url), list = found.map((n, i) => (n - (i ? found[i - 1] : 0)).toString(36)).join(' ');
writeFileSync(file, readFileSync(file, 'utf8').replace(/^const FIRST = .*$/m, `const FIRST = '${manifest.files['m/0.tsv']}', UPTO = ${manifest.slots}, LIST = '${list}';`));
console.log(found.length, 'of', manifest.slots);
