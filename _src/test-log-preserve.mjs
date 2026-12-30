// What is written in the Log is not lost: an edit put back as it was while its save is on the way, and the brackets of a caption. (A pretend server; nothing outside is asked.)
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const chromium=[import.meta.url,path.join(process.execPath,'../../lib/node_modules/')].map(from=>{try{return createRequire(from)('playwright').chromium}catch{return null}}).find(c=>c&&fs.existsSync(c.executablePath()));
const home='http://localhost:17765', source=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const doc={id:'abcdefghij',title:'A',date:'2024-02-01',cat:'글',private:false,body:'원문',rev:'one'};
const drafts=p=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('log:draft:')).map(k=>JSON.parse(localStorage[k]).title).sort());
test('the writing window',{skip:chromium?false:'no Playwright here'},async t=>{
  const browser=await chromium.launch();
  t.after(()=>browser.close());
  async function setup(){
    const c=await browser.newContext({serviceWorkers:'block'});
    const put=Promise.withResolvers();
    await c.route('**/*',r=>{
      const u=new URL(r.request().url());
      if(u.origin!==home)return r.abort();
      if(u.pathname.startsWith('/api/')){
        if(r.request().method()==='PUT'){put.resolve(r);return}
        return r.fulfill({json:{posts:[]}});
      }
      const file=u.pathname.replace(/\/$/,'/index.html');
      if(file==='/log/log.js')return r.fulfill({contentType:'text/javascript',body:source('_src/site'+file)+'\nwindow.edit=editor;window.readBody=render;'});
      if(!['/log/index.html','/log/log.css'].includes(file))return r.abort();
      return r.fulfill({body:source('_src/site'+file),contentType:file.endsWith('.css')?'text/css':'text/html; charset=utf-8'});
    });
    await c.addInitScript(()=>localStorage.setItem('shelf:api',location.origin));
    const page=async()=>{const p=await c.newPage();await p.goto(home+'/log/');return p};
    return {page,put:put.promise,close:()=>c.close()};
  }
  for(const mode of ['late','lost','broken','refused','closed'])await t.test('A → B → A / '+mode,async t=>{
    const {page,put,close}=await setup();t.after(close);
    const p=await page(),q=await page();
    await p.evaluate(x=>edit(x),doc); await q.evaluate(x=>edit(x),doc);
    await q.fill('#f-title','C'); await q.evaluate(()=>dispatchEvent(new Event('pagehide')));
    await p.fill('#f-title','B'); await p.click('#f-save');
    const r=await put, sent=r.request().postDataJSON();
    assert.equal(sent.title,'B');
    await p.fill('#f-title','A');
    const warned=await p.evaluate(()=>{
      const e=new Event('beforeunload',{cancelable:true});dispatchEvent(e);
      dispatchEvent(new Event('pagehide'));return e.defaultPrevented;
    });
    const waiting=await drafts(q);
    if(mode==='closed'){
      await p.close();
      const other=await page();await other.evaluate(x=>edit(x),doc);
      assert.equal(await other.locator('.draft').count(),2);
    }else{
      if(mode==='lost')await r.abort();else if(mode==='broken'||mode==='refused')await r.fulfill({status:mode==='broken'?503:413,json:{error:mode}});else await r.fulfill({json:{post:{...sent,rev:'two'}}});
      await p.waitForFunction(()=>!document.querySelector('#f-save').disabled);
    }
    // (what the server refused is not there: the first words, back again, are nothing to keep)
    assert.deepEqual(await drafts(q),mode==='refused'?['C']:['A','C']);
    assert.deepEqual([warned,waiting],[true,['A','C']]);
  });
  await t.test('photo caption survives reading and editing',async t=>{
    const {page,put,close}=await setup();t.after(close);
    const p=await page(),tail='](img:aaaaaaaaaaaaaaaaaaaaaaaa.jpg){small}';
    const old='문자 &#93; ］ %5D',caption='[별표 1] <글> ]] ［가］ {{red|나}}';
    await p.evaluate(x=>edit(x),{...doc,body:'!['+old+tail});
    assert.equal(await p.inputValue('.ed-cap'),old);
    await p.fill('.ed-cap',caption);await p.click('#f-save');
    const body=(await put).request().postDataJSON().body;
    assert.ok(body.endsWith(tail));
    const q=await page(); await q.evaluate(x=>edit(x),{...doc,body});
    assert.equal(await q.inputValue('.ed-cap'),caption);
    const alt=await q.evaluate(b=>new DOMParser().parseFromString(readBody(b),'text/html').querySelector('img').alt,body);
    assert.equal(alt,caption);
  });
});
