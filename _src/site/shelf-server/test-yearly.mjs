import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import './mock.mjs';

const src = readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const {kciYearly} = Function(src.replace('export default {','const worker = {')+';return {kciYearly}')();
const env = {DATA_GO_KR_KEY:'yearly-test',MOLEG_KEY:'other%2Bkey'};
const snap = '9cdf9a0d-6563-4dfe-9957-ecbe798c53e6';
const q = s => new URL('https://example.org/api/kci/yearly?'+s);
let answer;
globalThis.fetch = async u => {
  const url = new URL(u);
  assert.equal(url.hostname,'api.odcloud.kr');
  assert.equal(url.pathname,'/api/15083283/v1/uddi:'+snap);
  assert.equal(url.searchParams.get('perPage'),'1000');
  return answer(url);
};
test('a page of KCI\'s yearly list, only the columns read, the key never echoed',async()=>{
  answer = () => Response.json({page:3,perPage:1000,totalCount:118000,data:[{'논문명(국문)':'선거운동','저자':'을','발행년':2024,'권':12,'주제분야':'사회과학 > 법학','키워드(영문)':'x','데이터기준일':'2025-08-25'}]});
  const r = await kciYearly(env,q('snap='+snap+'&page=3'));
  assert.equal(r.status,200);
  const d = await r.json();
  assert.equal(d.total,118000); assert.equal(d.page,3);
  assert.equal(d.rows[0]['논문명(국문)'],'선거운동'); assert.equal(d.rows[0]['발행년'],'2024'); assert.equal(d.rows[0]['권'],'12');
  assert.equal(d.rows[0]['공동저자'],''); assert.ok(!('키워드(영문)' in d.rows[0]));
});
test('a refused key or a strange answer is an error that does not carry the key',async()=>{
  const asked=[];
  answer = (url,init) => { asked.push(url.searchParams.get('serviceKey')||'header'); return new Response('{"code":-4,"msg":"등록되지 않은 인증키 yearly-test other+key"}',{status:401}); };
  let r = await kciYearly(env,q('snap='+snap+'&page=1'));
  assert.equal(r.status,502); const body=await r.text();
  assert.ok(!body.includes('yearly-test') && !body.includes('other+key') && !body.includes('other%2Bkey'));
  assert.deepEqual(asked,['yearly-test','header','other%2Bkey','header','other+key','header']);
  answer = () => new Response('<html>점검 중</html>');
  r = await kciYearly(env,q('snap='+snap+'&page=1'));
  assert.equal(r.status,502);
  answer = () => { throw new Error('down'); };
  assert.equal((await kciYearly(env,q('snap='+snap+'&page=1'))).status,502);
});
test('only a dataset file and a page number are passed on',async()=>{
  for (const s of ['snap=x&page=1','snap='+snap+'&page=0','snap='+snap+'&page=a','page=1','snap='+snap]) assert.equal((await kciYearly(env,q(s))).status,400,s);
  assert.equal((await kciYearly({},q('snap='+snap+'&page=1'))).status,503);
});
