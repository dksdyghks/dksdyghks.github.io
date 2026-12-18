// Run with node --test. Only generated credentials and in-memory responses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import worker from './worker.js';

const search = '/scienceon/search?q=헌법&rows=1';
const issued = { access_token: 'first-access', refresh_token: 'refresh+/=', refresh_token_expire: '20990101120000' };
const xml = '<MetaData><resultSummary><TotalCount>3</TotalCount><statusCode>200</statusCode></resultSummary>' +
  '<parameterData><item metaCode="token">first-access</item></parameterData><recordList><record>' +
  '<item metaCode="CN">JAKO202600000001</item><item metaCode="DOI"/><item lang="ko" metaCode="Title"><![CDATA[헌법 연구]]></item>' +
  '</record></recordList></MetaData>';
function setup(t, ...answers) {
  const calls = [], data = new Map();
  const env = {
    SCIENCEON_CLIENT_ID: randomBytes(32).toString('hex') + ' ', SCIENCEON_KEY: randomBytes(16).toString('hex') + '\n',
    SCIENCEON_MAC: '02:00:00:00:ab:01 ',
    BUCKET: {
      async get(k) {
        if (k.startsWith('auth/devices/')) return {json: async () => ({seen:Date.now()})};
        return data.has(k) ? {json: async () => JSON.parse(data.get(k))} : null;
      },
      async put(k,v) { data.set(k,v); }
    }
  };
  t.mock.method(globalThis, 'fetch', async u => {
    const url = new URL(u);
    if (url.origin !== 'https://apigateway.kisti.re.kr') return new Response('offline', {status:503});
    calls.push(url);
    const result = answers.shift();
    if (result instanceof Error) throw result;
    if (result instanceof Response) return result;
    return typeof result === 'string' ? new Response(result) : Response.json(result);
  });
  const request = async (path=search, signed=true) => {
    const r = await worker.fetch(new Request('https://shelf.invalid/api'+path, {
      headers:signed ? {authorization:'Bearer '+'x'.repeat(40)} : {}
    }),env,{});
    return {status:r.status, body:await r.json()};
  };
  return {calls, data, env, request};
}

test('auth, KST credentials, ARTI search, cached browse and account rotation',async t=>{
  const {request,calls,env} = setup(t, issued,xml,xml,issued,xml);
  assert.equal((await request(search,false)).status,401);
  assert.equal(calls.length,0);
  const start = Date.now();
  const {body} = await request();
  assert.equal(body.total,3);
  assert.equal(body.rows[0].Title,'헌법 연구');
  assert.ok(!JSON.stringify(body).includes(issued.access_token));
  const [a,q]=calls.map(x=>x.searchParams);
  assert.equal(a.get('client_id'),env.SCIENCEON_CLIENT_ID.trim());
  assert.match(a.get('accounts'),/^[A-Za-z0-9_-]+=*$/);
  const dec=createDecipheriv('aes-256-cbc',env.SCIENCEON_KEY.trim(),'jvHJ1EFA0IXBrxxz');
  const raw=Buffer.concat([dec.update(Buffer.from(a.get('accounts'),'base64url')),dec.final()]).toString();
  const kst=n=>new Date(n+9*3600e3).toISOString().replace(/\D/g,'').slice(0,14);
  const {datetime}=JSON.parse(raw);
  assert.ok(datetime>=kst(start) && datetime<=kst(Date.now()));
  assert.equal(raw,JSON.stringify({datetime,mac_address:'02-00-00-00-AB-01'}));
  assert.equal(q.get('target'),'ARTI');
  assert.equal(q.get('searchQuery'),'{"BI":"헌법"}');
  assert.equal(q.get('token'),issued.access_token);
  await request('/scienceon/view?cn=JAKO202600000001');
  assert.equal(calls[2].searchParams.get('action'),'browse');
  env.SCIENCEON_KEY=randomBytes(16).toString('hex');
  await request();
  assert.ok(calls[3].searchParams.has('accounts'));
});

test('E4103 and HTTP 401 cause one refresh and one retry, with correct parameter casing',async t=>{
  const {request,calls}=setup(t,issued,'<errorCode>E4103</errorCode>',{access_token:'second'},new Response('',{status:401}));
  const r=await request();
  assert.equal(r.status,502);
  assert.equal(r.body.code,'HTTP_401');
  assert.equal(calls.length,4);
  assert.equal(calls[2].searchParams.get('refreshToken'),issued.refresh_token);
  assert.equal(calls[3].searchParams.get('token'),'second');
});
test('expired refresh falls back to a new encrypted grant',async t=>{
  const {request,calls}=setup(t,issued,new Response('',{status:401}),{errorCode:'E4106'},issued,xml);
  assert.equal((await request()).status,200);
  assert.ok(calls[3].searchParams.has('accounts'));
});
test('an empty result differs from HTML, malformed XML, quota and unapproved access',async t=>{
  const {request,calls}=setup(t,issued,'<MetaData><resultSummary><TotalCount>0</TotalCount></resultSummary></MetaData>',
    '<html>maintenance</html>','<TotalCount>42</TotalCount>',new Response('',{status:429}),{errorCode:'E4104'});
  assert.deepEqual((await request()).body,{total:0,rows:[]});
  for (const code of ['FORMAT','FORMAT','HTTP_429','E4104']) assert.equal((await request()).body.code,code);
  assert.equal(calls.length,6);
});
test('sanitized failures, missing key and malformed settings',async t=>{
  const {request,env,calls}=setup(t,new Error('contains privileged URL'),{errorCode:'E4107',message:'secret'});
  assert.deepEqual((await request()).body,{error:'scienceon_token',stage:'token',code:'NETWORK'});
  assert.deepEqual((await request()).body,{error:'scienceon_token',stage:'token',code:'E4107'});
  env.SCIENCEON_KEY='short';
  assert.equal((await request()).body.code,'CONFIG');
  delete env.SCIENCEON_KEY;
  assert.equal((await request()).body.error,'no_key');
  assert.equal(calls.length,2);
});
test('diagnostics perform one real search without persisting an echoed secret',async t=>{
  const {request,calls,data}=setup(t,issued,xml);
  const d=await request('/diag');
  assert.equal(d.body.results.scienceon.total,3);
  assert.equal(calls.length,2);
  for (const value of [JSON.stringify(d.body),data.get('diag/last.json')]) {
    for (const secret of [issued.access_token,issued.refresh_token,calls[0].searchParams.get('client_id')]) assert.ok(!value.includes(secret));
  }
});
for (const dir of ['../shelf','../../../1502','../../../0608']) {
  test(dir+' manual check bypasses a hold and restores ScienceON alone',async()=>{
    const read=f=>readFileSync(new URL(dir+'/'+f+'.js',import.meta.url),'utf8');
    const code=read('api').replace(/^import .*$/gm,'').replace(/^export /gm,'');
    const holds={scienceon:Date.now()+3600e3,kci:Date.now()+3600e3};
    const session={getItem:()=>JSON.stringify(holds),setItem(){}};
    const api=Function('store','sessionStorage','fetch', code+';return {loadToken,scienceon,sourceDown,markSource}')(
      {get:async()=>'device'},session,async()=>Response.json({rows:[{Title:'헌법 연구'}]}));
    globalThis.SHELF_CONFIG={api:'https://shelf.invalid'};
    // base() also supports a per-device override.
    globalThis.localStorage={getItem:()=>globalThis.SHELF_CONFIG.api};
    try {
      await api.loadToken();
      assert.equal(api.sourceDown('scienceon'),false);
      api.markSource('scienceon',{code:'scienceon_token'});
      await assert.rejects(api.scienceon('search',{}),e=>e.quiet);
      const app=read('app-settings');   // (설정's part of app.js: the check of ScienceON's token)
      const check=Function('api',app.slice(app.indexOf('async function checkScienceOn('),app.indexOf('async function diagSection('))+';return checkScienceOn')(api);
      const button={}, note={};
      await check(button,note);
      assert.match(note.textContent,/검색 성공 · 헌법 연구/);
      assert.equal(button.disabled,false);
      assert.equal(api.sourceDown('scienceon'),false);
      assert.equal(api.sourceDown('kci'),true);
    } finally { delete globalThis.localStorage; delete globalThis.SHELF_CONFIG; }
  });
}
