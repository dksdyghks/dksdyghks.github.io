import {test} from 'node:test';
import assert from 'node:assert/strict';
import { loadPart, loadShelf } from './lib-module-harness.mjs';

// kciq.js as shipped, each open() a fresh module: the device's store, the connection and the KCI index files are played here
for (const dir of ['site/shelf','../1502','../0608']) {
  const at=new URL(dir,import.meta.url);
  function fixture() {
    const saved=new Map(), calls=[], network={onLine:true};
    const store={get:async(_,k)=>structuredClone(saved.get(k)),put:async(_,k,v)=>saved.set(k,structuredClone(v)),keys:async()=>[]};
    const ids=['A','A.','b(1)','Shared','shared','last.'];
    const fetch=async u=>{
      const name=u.pathname.split('/').pop();
      calls.push(name);
      if (!network.onLine) throw Error('offline');
      if (name==='v.json') return {ok:true,json:async()=>({n:6,block:3,group:1,v:'a',journals:[]})};
      assert.match(name,/^m[01]\.json$/);
      if (name===network.failed) return {ok:false};
      const offset=name==='m0.json'?0:3;
      const data=ids.slice(offset,offset+3).map((s,i)=>['ART'+(offset+i),'',0,202601,1,1,1,2,0,0,'10.1234/'+s,'','Title'].join('\t')).join('\n');
      return {ok:true,json:async()=>({v:network.changed?'b':'a',data})};
    };
    const open=()=>loadPart(at,'kciq.js',{store,navigator:network,fetch});
    return {open,network,calls};
  }
  test(dir+' DOI lookup preserves registered punctuation, rejects ambiguous hits and reopens offline',async()=>{
    const {open,network,calls}=fixture(), {doiArticle:find,doiInput:clean}=await open();
    for (const q of ['10.1234/../a','https://doi.org.test/10.1234/a','https://doi.org/10.1234/%ZZ','10.1234/a 10.1234/b','10.1234/a,10.1234/b','10.1234/a\nb']) assert.equal(clean(q),'');
    assert.equal(clean('(https://doi.org/10.1234/unlisted).'),'10.1234/unlisted');
    assert.equal(clean('【DOI： <https://doi.org/10.1234%2FA.?x=2#test>】'),'10.1234/A.');
    assert.equal((await find('DOI https://dx.doi.org/10.1234/a')).id,'ART0');
    assert.equal((await find('(10.1234/A.).')).id,'ART1');
    assert.equal((await find('10.1234/b(1)).')).id,'ART2');
    assert.equal(await find('10.1234/last'),null);
    await assert.rejects(find('doi:10.1234/shared.'),{code:'ambiguous'});
    assert.deepEqual(calls,['v.json','m0.json','m1.json']);
    network.onLine=false;
    assert.equal((await (await open()).doiArticle('10.1234/last.')).id,'ART5');
    assert.deepEqual(calls.slice(3),['v.json']);
  });
  test(dir+' an unread block cannot prove DOI uniqueness and only that block is retried',async()=>{
    const {open,network,calls}=fixture(), {doiArticle:find}=await open();
    network.failed='m1.json';
    await assert.rejects(find('10.1234/a'),{code:'unavailable'});
    network.failed=null;
    assert.equal((await find('10.1234/a')).id,'ART0');
    assert.deepEqual(calls.slice(3),['m1.json']);
    const fresh=fixture();
    fresh.network.changed=true;
    await assert.rejects((await fresh.open()).doiArticle('10.1234/a'),{changed:true});
  });
  test(dir+' a stale DOI answer cannot replace a newer query or expose a resolver tracking parameter',async()=>{
    const box={isConnected:true,innerHTML:''}, c={dataset:{}}, {doiInput}=await fixture().open();
    // exactDoi as shipped (app-papers-find.js)
    const {exactDoi:fn}=await loadShelf(at,'app-papers-find.js',{$:q=>q==='.pp-res'?box:null,kciq:{doiArticle:async()=>null},esc:String},{expose:['exactDoi']});
    const doi=doiInput('(https://doi.org/10.1234/z?key=test).');
    await fn(c,doi,()=>false);
    assert.equal(box.innerHTML,'');
    await fn(c,doi,()=>true);
    assert.match(box.innerHTML,/href="https:\/\/doi.org\/10.1234\/z"/);
    assert.doesNotMatch(box.innerHTML,/key=test/);
  });
}

for(const dir of ['site/shelf','../1502','../0608']) {
  test(dir+' DOI resolver parameters cannot hide the next citation',async()=>{
    const {elsewhere}=await import(new URL(dir+'/papers.js',import.meta.url));
    const resolver=doi=>elsewhere({title:'행정법 연구',doi}).find(([label])=>label==='DOI')?.[1];
    const {doiInput,doiArticle}=await loadPart(new URL(dir,import.meta.url),'kciq.js',{store:{},fetch:()=>assert.fail('unnecessary fetch')});
    const doi='10.29305/tj.2026.11.215.38', u='https://doi.org/'+doi, other='10.29305/tj.2026.11.215.200';
    for (const tail of ['?ref=catalogue; https://doi.org/'+other,'#p1,'+other,'?copy=1;https://doi.org/'+other,
      '#page=2 ART003403105','?ref=1\n12) '+other,'#p3、doi:'+other,'?r=1;'+other.replace('/','%2F')]) {
      assert.equal(doiInput(u+tail),'',tail);
      assert.equal(await doiArticle(u+tail),null,tail);
      assert.equal(resolver(u+tail),undefined,tail);
    }
    for (const sep of [';DOI:',',doi.org/','；','、dx.doi.org/']) {
      const q=doi+sep+other;
      assert.equal(doiInput(q),'',q);
      assert.equal(await doiArticle(q),null,q);
      assert.equal(resolver(q),undefined,q);
    }
    for(const q of ['(doi: '+u+'?ref=law%20review#page=4).',u+'?src=test;a=b#footnote',u+'#:~:text=public%20law']) {
      assert.equal(doiInput(q),doi);
      assert.equal(resolver(q),u);
    }
  });
}
