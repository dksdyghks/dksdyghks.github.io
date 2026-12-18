import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appText } from './lib-app-source.mjs';
import { loadPart } from './lib-module-harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.env.ROOT || path.join(here, '..');
const oldPdf = 'https://www.law.go.kr/old.pdf';
const currentPdf = 'https://www.law.go.kr/current.pdf';

for (const file of ['1502/laws.js', '0608/laws.js', '_src/site/shelf/laws.js']) {
  // byl as shipped (laws.js, loaded whole); the law's lookups it leans on — the law's name, its versions, the mirror — are
  // played here, each module with a cache of its own
  const make = async ({ hit = { dir:'시행규칙', file:'총리령', name:'표본 시행규칙' }, version = null, historic = null, current = null } = {}) => {
    let currentReads = 0, mirrorReads = 0;
    const { byl } = await loadPart(path.join(root, path.dirname(file)), 'laws.js', { api: {}, store: {} }, { replace: {
      resolveLaw: async()=>hit,
      versionOn: async()=>version,
      readVersion: async()=>historic,
      lawText: async()=>{ currentReads++; return current; },
      mirrorFile: async()=>{ mirrorReads++; return null; },
    } });
    return { byl, reads:()=>({currentReads,mirrorReads}) };
  };

  {
    const x = await make({ current:{ byls:[{k:'별표',n:15,s:0,t:'현행 표',p:currentPdf}], promulgated:'20261201' } });
    const r = await x.byl('표본 시행규칙','15',{date:'2020-01-01'});
    assert.equal(r.basis,'unverified',file+' historical failure basis');
    assert.equal(r.unavailable,true);
    assert.deepEqual(r.links,[]);
    assert.deepEqual(x.reads(),{currentReads:0,mirrorReads:0},file+' no current fallback');
  }
  {
    const x = await make({ hit:null, current:{byls:[{k:'별표',n:15,s:0,t:'현행 표',p:currentPdf}]} });
    const r = await x.byl('표본 시행규칙','15',{date:'2020-01-01'});
    assert.equal(r.basis,'unverified'); assert.equal(r.unavailable,true);
    assert.deepEqual(r.links,[]);
  }
  {
    const x = await make({ version:{sha:'old',d:'2019-12-31'}, historic:{byls:[{k:'별표',n:15,s:0,t:'과거 표',p:oldPdf}],promulgated:'20191231'} });
    const r = await x.byl('표본 시행규칙','15',{date:'2020-01-01'});
    assert.equal(r.basis,'promulgated'); assert.equal(r.requested,'2020-01-01');
    assert.equal(r.at,'2019-12-31'); assert.equal(r.links[0].url,oldPdf);
    assert.equal(x.reads().currentReads,0);
  }
  {
    const x = await make({ version:{sha:'old',d:'2019-12-31'}, historic:{byls:[],promulgated:'20191231'}, current:{byls:[{k:'별표',n:15,s:0,t:'현행 표',p:currentPdf}]} });
    const r = await x.byl('표본 시행규칙','15',{date:'2020-01-01'});
    assert.equal(r.basis,'promulgated'); assert.equal(r.missing,true);
    assert.deepEqual(r.links,[]); assert.equal(x.reads().currentReads,0);
  }
  {
    const x = await make({ current:{byls:[{k:'별표',n:15,s:0,t:'현행 표',p:currentPdf}],promulgated:'20261201'} });
    const r = await x.byl('표본 시행규칙','15');
    assert.equal(r.basis,undefined); assert.equal(r.links[0].url,currentPdf);
    assert.equal(x.reads().currentReads,1);
  }
  {
    const x = await make();
    const r = await x.byl('표본 시행규칙','15',{date:'not-a-date'});
    assert.equal(r.basis,'unverified'); assert.equal(r.unavailable,true);
  }

  const app = appText(path.join(root, file.replace('laws.js','app.js')));
  assert.match(app,/b\.basis === 'promulgated'/);
  assert.match(app,/현행 별표로 대체하지 않았습니다/);
  assert.match(app,/과거 원문 확인 필요/);
  assert.match(app,/해당 판본에 없음/);
  assert.match(app,/기준일 \$\{day\} · 판본 미확인/);
  assert.match(app,/적용 여부는 시행일·부칙과 판결문을 확인하세요/);
  console.log(file+': dated attachment fail-closed fixture passed');
}
