// Public output only. Run locally with node --test _src/test-public-share.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read = path => readFileSync(new URL('../'+path, import.meta.url));
const origin = 'https://0128.kr';
const viewTitle = {en:'Yohan Ahn · Public Law — 0128', ko:'안요환 (Yohan Ahn) · 공법학 — 0128'};
const pages = [
  {path:'/', lang:'en', title:viewTitle.en, card:'Yohan Ahn · 0128'},
  {path:'/ko/', lang:'ko', title:viewTitle.ko, card:'안요환 · 0128'},
  {path:'/log/', lang:'ko', title:'안요환의 LOG', card:'안요환의 LOG'},
];
function imageSize(bytes) {
  assert.equal(bytes.readUInt16BE(0),0xffd8);
  for (let i=2;i+9<bytes.length;) {
    assert.equal(bytes[i],0xff);
    const marker=bytes[i+1], size=bytes.readUInt16BE(i+2);
    assert.ok(size>=2 && i+2+size<=bytes.length);
    if ([0xc0,0xc1,0xc2].includes(marker)) return [bytes.readUInt16BE(i+7),bytes.readUInt16BE(i+5)];
    i+=size+2;
  }
  assert.fail('missing JPEG dimensions');
}
function tags(html) {
  const head=html.split('</head>')[0].replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g,'');
  const fields=new Map();
  for (const [tag] of head.matchAll(/<(?:meta|link)\s[^>]+>/g)) {
    const attrs=Object.fromEntries([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
    const key=attrs.property || attrs.name || (attrs.rel==='alternate' ? 'alternate:'+attrs.hreflang : attrs.rel);
    if (!/^(?:description$|canonical$|alternate:|og:|twitter:)/.test(key)) continue;
    assert.ok(!fields.has(key),'duplicate '+key);
    fields.set(key,attrs.content ?? attrs.href);
  }
  return Object.fromEntries(fields);
}
for (const {path,lang,title,card} of pages) {
  test(path+' direct public URL, browser title, locale and actual preview file',()=>{
    const html=read(path.slice(1)+'index.html').toString();
    const data=tags(html);
    assert.equal(html.match(/<html\b[^>]*\blang="([^"]+)"/)?.[1],lang);
    assert.equal(html.match(/<title>(.*?)<\/title>/)?.[1],title);
    assert.equal(data.canonical,origin+path);
    assert.equal(data['og:url'],data.canonical);
    assert.equal(data['og:title'],card);
    assert.equal(data['og:type'],path==='/log/'?'website':'profile');
    assert.equal(data['twitter:card'],'summary_large_image');
    for(const k of ['title','description','image']){
      assert.ok(data['og:'+k]?.trim(),k);
      assert.equal(data['twitter:'+k],data['og:'+k]);
    }
    assert.ok(data['og:image:alt']?.includes(lang==='ko'?'안요환':'Yohan Ahn'));
    const file='img/share-card-'+lang+'.jpg', bytes=read(file);
    const digest=createHash('sha256').update(bytes).digest('hex').slice(0,8);
    assert.equal(data['og:image'],origin+'/'+file+'?v='+digest);
    assert.deepEqual(imageSize(bytes),[1200,630]);
    assert.deepEqual([+data['og:image:width'],+data['og:image:height']],[1200,630]);
    if(path==='/log/'){
      assert.match(html,/<a\b[^>]*id="home"[^>]*href="\/ko\/"/);
      return;
    }
    assert.equal(data['og:locale'],lang==='ko'?'ko_KR':'en_US');
    assert.equal(data['og:locale:alternate'],lang==='ko'?'en_US':'ko_KR');
    for(const key of ['en','ko','x-default'])assert.equal(data['alternate:'+key],origin+(key==='ko'?'/ko/':'/'));
    const views=[...html.matchAll(/<div class="view" id="view-(ko|en)" lang="(ko|en)" data-title="([^"]+)"( hidden)?>/g)];
    assert.equal(views.length,2);
    for(const [,id,declared,label,hidden] of views){
      assert.equal(id,declared);assert.equal(label,viewTitle[id]);assert.equal(Boolean(hidden),id!==lang);
    }
  });
}

test('log preview resets its URL, image size, title and excerpt after reading a public article',()=>{
  const js=read('log/log.js').toString();
  const i=js.indexOf('function publishMeta('), j=js.indexOf('function setBar(',i);
  assert.ok(i>=0 && j>i);
  const nodes=new Map();
  const document={querySelector(selector){
    const key=selector.match(/="([^"]+)"/)?.[1];
    assert.ok(key,selector);
    if(!nodes.has(key))nodes.set(key,{removeAttribute(name){delete this[name]}});
    return nodes.get(key);
  }};
  const app={querySelector:()=>({textContent:'첫 문단  예시'})};
  const imgUrl=key=>origin+'/picture/'+key;
  const publish=Function('document','app','imgUrl',js.slice(i,j)+';return publishMeta')(document,app,imgUrl);
  const get=key=>nodes.get(key)?.content;
  const example={id:'abc1234567',title:'수업 안내',cover:'a'.repeat(24)+'.jpg'};
  publish(example);
  assert.equal(get('og:type'),'article');
  assert.equal(get('og:url'),origin+'/log/?p=abc1234567');
  assert.equal(nodes.get('canonical').href,get('og:url'));
  assert.equal(get('og:title'),'수업 안내 · 안요환의 LOG');
  assert.equal(get('og:description'),'첫 문단 예시');
  assert.equal(get('og:image'),imgUrl(example.cover));
  assert.equal(get('og:image:width'),undefined);
  for(const entry of [{...example,private:true},null]){
    publish(entry);
    assert.equal(get('og:type'),'website');
    assert.equal(get('og:title'),'안요환의 LOG');
    assert.equal(get('og:url'),origin+'/log/');
    assert.equal(nodes.get('canonical').href,get('og:url'));
    assert.equal(get('og:description'),'안요환의 LOG');
    assert.equal(new URL(get('og:image')).pathname,'/img/share-card-ko.jpg');
    assert.deepEqual([get('og:image:width'),get('og:image:height')],['1200','630']);
    for(const name of ['title','description','image','image:alt'])assert.equal(get('twitter:'+name),get('og:'+name));
  }
});
