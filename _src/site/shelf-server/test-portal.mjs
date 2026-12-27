import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import './mock.mjs';

const src = readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const {lawApi,kciSearch} = Function(src.replace('export default {','const worker = {')+';return {lawApi,kciSearch}')();
const ctx = {waitUntil(){}};
const env = {DATA_GO_KR_KEY:'portal-test',MOLEG_KEY:'ministry-test',LAW_OC:'oc-test'};
const query = s => new URL('https://example.org/?'+s);
const kci = s => kciSearch(env, ctx,query(s));
const id = 'ART002873432';
const parse = dir => {
  const js = readFileSync(new URL('../../..'+'/'+dir+'/pfind.js',import.meta.url),'utf8');
  return Function('papers',js.slice(js.indexOf('const reEsc ='),js.indexOf('const fromKci =')).split('// the sources')[0].replace(/^export /gm,'')+';return kciParse')({catalogueName:x=>x});
};
let calls=0, partialAgain=false, lawEcho=false;
globalThis.fetch = async u => {
  const {hostname,searchParams:q,pathname} = new URL(u);
  if(hostname==='www.law.go.kr') {
    if (lawEcho) return new Response(JSON.stringify({ LawSearch: { totalCnt: '1', page: '1', law: [{ 법령일련번호: '123', 법령명한글: '공직선거법', 법령상세링크: 'https://www.law.go.kr/lsInfoP.do?OC=' + env.LAW_OC + '&lsiSeq=123' }] } }), { headers: { 'content-type': 'application/json' } });
    return Response.json({result:'사용자 정보 검증에 실패하였습니다'});
  }
  assert.equal(hostname,'apis.data.go.kr');
  if(pathname.includes('lawSearchList')) {
    assert.equal(q.get('serviceKey'),env.MOLEG_KEY);
    return new Response('<LawSearch><resultCode>00</resultCode><totalCnt>1</totalCnt><law id="1"><법령일련번호>123</법령일련번호><법령명한글><![CDATA[공직선거법]]></법령명한글><법령상세링크>ministry-test</법령상세링크></law></LawSearch>');
  }
  assert.equal(q.get('serviceKey'),env.DATA_GO_KR_KEY);
  calls++;
  if(q.get('artiNm')==='timeout') throw new Error('network');
  if(q.get('artiNm')==='partial') return new Response('<resultCode>00</resultCode><totalCount>10</totalCount>');
  if(q.get('artiNm')==='partial-two' && !partialAgain) return new Response('<resultCode>00</resultCode><totalCount>10</totalCount>');
  if(['선거운동','제한','기간','제한제한'].includes(q.get('artiNm'))) {
    // 선거운동: 150 papers over two pages; 제한 and 기간: many more, so 선거운동 is the one read
    const word=q.get('artiNm'), n=word==='선거운동'?150:9000, page=+q.get('pageNo'), size=+q.get('recordCnt');
    if(word==='기간') return new Response('<resultCode>99</resultCode>');
    const items=[];
    for(let k=(page-1)*size;k<Math.min(n,page*size);k++){
      const t=word!=='선거운동'?'무관한 '+word+' 논문 '+k:k%50===0?'선거운동 기간의 제한 '+k:k%50===1?'선거운동 기간 '+k:'선거운동 '+k;
      items.push('<item><ARTI_ID>ART'+String(100000000+k)+'</ARTI_ID><ARTI_KOR_TITL>'+t+'</ARTI_KOR_TITL></item>');
    }
    return new Response('<response><resultCode>00</resultCode>'+items.join('')+'<totalCount>'+n+'</totalCount></response>');
  }
  return new Response('<response><resultCode>00</resultCode><item><ARTI_ID>'+id+'</ARTI_ID><ARTI_KOR_TITL>관습헌법 &amp; 헌법</ARTI_KOR_TITL><KOR_ABST><![CDATA[<record>portal-test]]></KOR_ABST><KOR_KEYW>국가,헌법</KOR_KEYW></item><totalCount>1</totalCount></response>');
};
test('KCI fallback: both rooms can parse the same record, no duplicate or key echo',async()=>{
  const xml = await (await kci('title=관습헌법')).text();
  assert(!xml.includes(env.DATA_GO_KR_KEY));
  for(const room of ['0608','1502']) {
    const r = parse(room)(xml);
    assert.equal(r.rows.length,1); assert.equal(r.rows[0].id,id);
    assert.equal(r.rows[0].t,'관습헌법 & 헌법');
    assert.deepEqual(r.rows[0].kw,['국가','헌법']);
  }
  await kci('title=관습헌법'); assert.equal(calls,1);
});
test('never drop unsupported filters or substitute a different paper',async()=>{
  for(const q of ['title=a&author=b','title=a&dateFrom=202602','title=a&journal=b','title=a&sortNm=pubiYr','keyword=b','id=ART999999999','title=timeout','title=partial']) assert.equal((await kci(q)).status,502,q);
  assert.equal((await kci('id='+id)).status,200);
});
test('only current-law names can use the list-only service',async()=>{
  const r = await lawApi(env,ctx,'search',query('query=공직선거법'));
  const d = await r.json();assert.equal(d.LawSearch.law[0].법령명한글,'공직선거법');
  assert(!JSON.stringify(d).includes(env.MOLEG_KEY));
  for (const [type,queryText] of [['search','target=prec&nb=123'],['item','MST=123'],['search','query=헌법&sort=asc']]) {
    const refusal=await (await lawApi(env,ctx,type,query(queryText))).json();
    assert(refusal.result && !refusal.LawSearch);
  }
});

test('a title of several words: asked word by word, the rarest read whole, only titles holding every word kept',async()=>{
  const before=calls;
  const xml=await (await kci('title='+encodeURIComponent('선거운동 기간 제한')+'&page=1&displayCount=10')).text();
  assert.match(xml,/<total>3<\/total>/);
  const ids=[...xml.matchAll(/article-id="(ART\d+)"/g)].map(m=>m[1]);
  assert.deepEqual(ids,['ART100000000','ART100000050','ART100000100']);
  assert(!xml.includes(env.DATA_GO_KR_KEY));
  for(const room of ['0608','1502']) assert.equal(parse(room)(xml).rows.length,3);
  assert.equal(calls-before,2);   // 선거운동 (the longest word) page 1 and page 2: the shorter words are not asked
  const p2=await (await kci('title='+encodeURIComponent('선거운동 기간 제한')+'&page=2&displayCount=2')).text();
  assert.deepEqual([...p2.matchAll(/article-id="(ART\d+)"/g)].map(m=>m[1]),['ART100000100']);
});

test('a longest word on too many titles: the next word is asked instead',async()=>{
  const xml=await (await kci('title='+encodeURIComponent('제한제한 선거운동')+'&page=1&displayCount=10')).text();
  assert.match(xml,/<total>0<\/total>/);
});

test('an incomplete KCI answer is not kept: the same search, asked again once the portal answers whole, comes back 200', async () => {
  partialAgain = false;
  let r = await kci('title=' + encodeURIComponent('partial-two'));
  assert.equal(r.status, 502, 'a success code with no records: not an answer');
  partialAgain = true;
  const before = calls;
  r = await kci('title=' + encodeURIComponent('partial-two'));
  assert.equal(r.status, 200, 'after the short answer the same search recovers (502 -> 200), not served from a poisoned cache');
  const xml = await r.text();
  assert.match(xml, /<total>1<\/total>/);
  assert.match(xml, /article-id="ART002873432"/);
  assert.equal(calls - before, 1, 'the portal was asked again: the incomplete answer was not kept');
});

test('a key an answer echoed is kept out of the edge cache too', async () => {
  const bodies = [], put0 = caches.default.put.bind(caches.default);
  caches.default.put = async (k, v) => { bodies.push(await v.clone().text()); return put0(k, v); };
  lawEcho = true;
  try {
    const r = await lawApi(env, ctx, 'search', query('query=' + encodeURIComponent('공직선거법') + '&display=1'));
    lawEcho = false;
    const text = await r.text();
    assert.equal(r.status, 200);
    assert.equal(JSON.parse(text).LawSearch.law[0].법령명한글, '공직선거법');
    assert(!text.includes(env.LAW_OC), 'the answer handed on has the key taken out');
    for (let i = 0; i < 100 && !bodies.length; i++) await new Promise((r2) => setTimeout(r2, 5));   // (kept in the background)
    assert(bodies.length > 0, 'the answer is kept at the edge');
    assert(bodies.every((t) => !t.includes(env.LAW_OC)), 'what is kept at the edge has the key taken out too');
  } finally { caches.default.put = put0; lawEcho = false; }
});
