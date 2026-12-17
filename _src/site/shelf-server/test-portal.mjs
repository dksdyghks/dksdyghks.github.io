import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import './mock.mjs';

const src = readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const {lawApi,kciSearch} = Function(src.replace('export default {','const worker = {')+';return {lawApi,kciSearch}')();
const ctx = {waitUntil(){}};
const env = {DATA_GO_KR_KEY:'portal-test',KCI_KEY:'portal-test',MOLEG_KEY:'ministry-test',LAW_OC:'oc-test'};
const query = s => new URL('https://example.org/?'+s);
const kci = s => kciSearch(env, ctx,query(s));
const id = 'ART002873432';
const parse = dir => {
  const js = readFileSync(new URL('../../..'+'/'+dir+'/pfind.js',import.meta.url),'utf8');
  return Function('papers',js.slice(js.indexOf('const reEsc ='),js.indexOf('const fromKci =')).split('// the sources')[0].replace(/^export /gm,'')+';return kciParse')({catalogueName:x=>x});
};
let calls=0;
globalThis.fetch = async u => {
  const {hostname,searchParams:q,pathname} = new URL(u);
  if(hostname==='www.law.go.kr')return Response.json({result:'사용자 정보 검증에 실패하였습니다'});
  assert.equal(hostname,'apis.data.go.kr');
  if(pathname.includes('lawSearchList')) {
    assert.equal(q.get('serviceKey'),env.MOLEG_KEY);
    return new Response('<LawSearch><resultCode>00</resultCode><totalCnt>1</totalCnt><law id="1"><법령일련번호>123</법령일련번호><법령명한글><![CDATA[공직선거법]]></법령명한글><법령상세링크>ministry-test</법령상세링크></law></LawSearch>');
  }
  assert.equal(q.get('serviceKey'),env.DATA_GO_KR_KEY);
  calls++;
  if(q.get('artiNm')==='timeout') throw new Error('network');
  if(q.get('artiNm')==='partial') return new Response('<resultCode>00</resultCode><totalCount>10</totalCount>');
  return new Response('<response><resultCode>00</resultCode><item><ARTI_ID>'+id+'</ARTI_ID><ARTI_KOR_TITL>관습헌법 &amp; 헌법</ARTI_KOR_TITL><KOR_ABST><![CDATA[<record>portal-test]]></KOR_ABST><KOR_KEYW>국가,헌법</KOR_KEYW></item><totalCount>1</totalCount></response>');
};
test('KCI fallback: both rooms can parse the same record, no duplicate or key echo',async()=>{
  const xml = await (await kci('title=관습헌법')).text();
  assert(!xml.includes(env.KCI_KEY));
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
