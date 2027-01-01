// Test the published pages: their inline script without a browser, then the one scale of sizes in a browser (skipped where there is none). No network.
import assert from 'node:assert/strict';
import {after,test} from 'node:test';
import {existsSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const pages={en:readFileSync(new URL('../index.html',import.meta.url),'utf8'),ko:readFileSync(new URL('../ko/index.html',import.meta.url),'utf8')};
test('the two pages hold style.css, script.js and doors.js as they stand (else: python3 -B _src/site/make_home.py)',()=>{
  execFileSync('python3',['-B',fileURLToPath(new URL('./site/make_home.py',import.meta.url)),'--check']);
});
for(const [lang,html] of Object.entries(pages)){
  const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>0&&j>i,a);return html.slice(i,j)};
  test(lang+' keeps its share card and printable layout, and every inline script parses',()=>{
    assert.ok(html.includes('img/share-card-'+lang+'.jpg'));
    assert.doesNotMatch(html,/window\.print\(/i);
    assert.ok(html.includes('@media print'));
    for(const [,attrs,code] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
      if(!/json|module/.test(attrs))new Function(code);
    }
  });
  test(lang+' title measurement keeps real wraps and skips text read aloud only, with one layout read a word',()=>{
    const parent=hidden=>({closest:s=>s==='.vh'&&hidden?{}:null});
    const nodes=[['선거관리위원회의 독립성과 정치적 중립성에 관한 연구',false],['제외',true],[' A comparative\u00a0study of electoral systems',false]]
      .map(([data,hidden],i,all)=>({data,parentNode:parent(hidden),at:i===2?all[0][0].length:0}));
    for(const width of [8,13,20,35,80]){
      let reads=0;
      const rng={setStart(n,i){this.a=n.at+i},setEnd(n,i){this.b=n.at+i},
        getClientRects(){reads++;const l=Math.floor((this.b-1)/width);return [{top:l*24,bottom:l*24+18,height:18,width:9,right:(this.b-1)%width}]}};
      const document={createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]}}};
      const measure=Function('document','NodeFilter','rng','getComputedStyle',part('function measure(el)','function lone(')+';return measure')(document,{SHOW_TEXT:4},rng,()=>({}));
      const words=[nodes[0],nodes[2]].flatMap(n=>[...n.data.matchAll(/\S+/g)].map(m=>Math.floor((n.at+m.index+m[0].length-1)/width)));
      const want=[];for(const l of words){if(want.at(-1)?.l===l)want.at(-1).n++;else want.push({l,n:1})}
      assert.deepEqual(measure({}).map(x=>x.n),want.map(x=>x.n));
      assert.equal(reads,words.length);
    }
  });
  test(lang+' menu bar turns solid past the hero edge without measuring the page while it scrolls',()=>{
    const flips=[],on=new Set(),window={pageYOffset:0,innerHeight:800};
    const nav={classList:{contains:c=>on.has(c),toggle(c,v){flips.push([c,v]);v?on.add(c):on.delete(c)}},getBoundingClientRect(){throw Error('measured')}};
    const v={querySelector:s=>s==='.nav'?nav:null};
    const sync=Function('window','view','drift','depth','all',part('var marks = [], spied','function mark(v)')+'function mark(){} var ticking;'+part('function sync(all_)',"window.addEventListener('scroll'")+';return sync')(window,()=>v,()=>{},()=>{},()=>[]);
    for(const y of [0,56,57,400,20])window.pageYOffset=y,sync();
    assert.deepEqual(flips,[['sm',true],['sm',false]]);
  });
  test(lang+' cover stays still when less motion is asked for',()=>{
    const el={style:{},getAttribute:k=>k==='data-p'?'.1':''},state={calm:true};
    const drift=Function('calm','all','window',part('var drifting =','var sticky =')+';return drift')(()=>state.calm,()=>[el],{pageYOffset:100});
    drift();assert.equal(el.style.transform,undefined);
    state.calm=false;drift();assert.equal(el.style.transform,'translate3d(0,10.0px,0)');
  });
  test(lang+' data saver leaves the other language’s type unfetched',()=>{
    for(const saveData of [true,false]){
      const loads=[],nodes=[{nodeValue:'글',parentElement:{}}];
      const document={fonts:{forEach(){},load(k,s){loads.push(s);return Promise.resolve()}},createTreeWalker(){let i=0;return {nextNode:()=>nodes[i++]}}};
      const warm=Function('document','navigator','views','root','NodeFilter','getComputedStyle',part('function warm()','function later()')+';return warm')
        (document,{connection:{saveData}},{ko:{},en:{}},{lang},{SHOW_TEXT:4},()=>({fontStyle:'normal',fontWeight:'400',fontFamily:'x'}));
      warm();assert.deepEqual(loads,saveData?[]:['글']);
    }
  });
}
const fields=page=>Array.from(page.matchAll(/<(meta|link) (?:property|name|rel)="([^"]+)" (content|href)="([^"]*)" data-other-lang="([^"]*)">/g),
  ([,tag,key,field,current,alternate])=>({tagName:tag.toUpperCase(),key,field,[field]:current,'data-other-lang':alternate,
    getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v}}));
test('each language switch matches its direct URL, title, share images and descriptions',()=>{
  const values=tags=>Object.fromEntries(tags.map(t=>[t.key,t[t.field]]));
  const titleOf=(page,l)=>new RegExp('id="view-'+l+'"[^>]*data-title="([^"]*)"').exec(page)[1];
  for(const [lang,html] of Object.entries(pages)){
    const tags=fields(html),root={lang},document={};
    assert.ok(tags.length>=13);
    assert.equal(tags.length,(html.slice(0,html.indexOf('</head>')).match(/<(?:meta|link)[^>]*data-other-lang="/g)||[]).length);
    const views=Object.fromEntries(['en','ko'].map(l=>[l,{getAttribute:()=>titleOf(html,l)}]));
    const i=html.indexOf('function setLang('),j=html.indexOf('// Switching language keeps',i),k=j>0?j:html.indexOf('var BLOCKS',i);
    const change=Function('root','views','document','all','onSite',html.slice(i,k)+';return setLang;')(root,views,document,()=>tags,true);
    for(const target of [lang,'ko','ko','en','ko','en']){
      change(target,false);assert.equal(root.lang,target);assert.equal(views[target].hidden,false);
      const data=values(tags);
      assert.deepEqual(data,values(fields(pages[target])));
      assert.equal(document.title,/<title[^>]*>([^<]*)/.exec(pages[target])[1]);
      assert.equal(data.canonical,'https://0128.kr/'+(target==='ko'?'ko/':''));
      assert.equal(data['og:url'],data.canonical);
      assert.ok(data['og:image'].includes('share-card-'+target+'.jpg'));
      assert.equal(data['twitter:image'],data['og:image']);
    }
  }
});
test('D15 the language switch is a link to the other language’s own page, its visible word inside the name (it works with no script too)',()=>{
  for(const [lang,html] of Object.entries(pages)){
    for(const [target,label,aria,href] of [['en','English','View this page in English','/'],['ko','한국어','한국어로 보기','/ko/']]){
      const m=new RegExp('<a class="lang-btn" href="'+href.replace(/\//g,'\\/')+'" data-lang="'+target+'" lang="'+target+'" aria-label="'+aria+'">([\\s\\S]*?)</a>').exec(html);
      assert.ok(m,lang+' '+target);assert.ok(m[1].includes('<span>'+label+'</span>'),label);assert.ok(aria.includes(label),aria);
    }
    assert.doesNotMatch(html,/<button[^>]*class="lang-btn"/);
    assert.match(html,/all\('\.lang-btn'\)\.forEach\(function \(b\) \{ b\.addEventListener\('click', function \(ev\) \{\s*if \(ev\.metaKey[^\n]*\n\s*ev\.preventDefault\(\);/);
  }
});

/* ---------- the one scale: what a reader gets on a phone, a tablet and a computer ---------- */
const chromium=[import.meta.url,path.join(process.execPath,'../../lib/node_modules/')].map(from=>{try{return createRequire(from)('playwright').chromium}catch{return null}}).find(c=>c&&existsSync(c.executablePath()));
const TYPES={html:'text/html',woff2:'font/woff2',webp:'image/webp',svg:'image/svg+xml',png:'image/png'};
let browser;
const skip=!chromium&&'no Playwright here';
after(()=>browser?.close());
async function open(lang,width,height=820,reducedMotion='reduce'){
  browser||=await chromium.launch();
  const finger=width<1000,page=await browser.newPage({viewport:{width,height},hasTouch:finger,isMobile:finger,reducedMotion}),wrong=[];
  page.on('pageerror',e=>wrong.push(String(e)));
  await page.route('**/*',r=>{const u=new URL(r.request().url()),f=new URL('..'+u.pathname.replace(/\/$/,'/index.html'),import.meta.url);
    return /^(home\.invalid|0128\.kr)$/.test(u.hostname)&&existsSync(f)?r.fulfill({body:readFileSync(f),contentType:TYPES[f.pathname.split('.').pop()]}):r.abort()});
  await page.goto('https://home.invalid/'+(lang==='ko'?'ko/':''));
  await page.evaluate(()=>document.fonts.ready.then(()=>new Promise(ok=>setTimeout(ok,300))));
  return {page,wrong};
}
test('en 375: the master’s thesis breaks before "by the National Election Commission"',{skip},async()=>{
  const {page}=await open('en',375),lines=await page.evaluate(()=>{const e=[...document.querySelectorAll('.edu-ttl .last-words')].find(x=>x.offsetHeight),r=document.createRange(),t=e.previousSibling;
    r.setStart(t,t.length-3);r.setEnd(t,t.length-1);const a=r.getBoundingClientRect(),b=e.getBoundingClientRect();return [t.data.trim().split(/\s/).pop(),e.getClientRects().length,b.top>a.top+8,b.left<a.left,getComputedStyle(e).fontFamily===getComputedStyle(e.parentElement).fontFamily]});
  assert.deepEqual(lines,['Conducted',1,true,true,true]);await page.close();
});
// (the owner, 1.1: no years nor dotted line beside 학력; each thesis on one line where the page's own sizes let it. The machine of the
//  repository's own check draws letters wider: here the same with --font-render-hinting=full)
for(const [lang,width,lines] of [['ko',360,1],['ko',384,1],['ko',412,1],['ko',600,1],['ko',820,1],['ko',1200,1],['ko',1536,1],['en',360,2],['en',384,2],['en',412,2],['en',820,1],['en',1536,1]])test(`${lang} ${width}: 학력 has no years at its right, and its theses take ${lines} line${lines>1?'s':''}`,{skip},async()=>{
  const {page}=await open(lang,width),got=await page.evaluate(()=>{const e=[...document.querySelectorAll('.edu')].find(x=>x.offsetHeight);return {years:e.querySelectorAll('.tl-mark').length,dots:getComputedStyle(e.querySelector('li'),'::before').content,emblems:getComputedStyle(e.querySelector('.inst'),'::before').content,career:document.querySelectorAll('.car .tl-mark').length>0,
    lines:[...e.querySelectorAll('.edu-ttl')].map(t=>Math.round(t.getBoundingClientRect().height/parseFloat(getComputedStyle(t).lineHeight))),sizes:[...e.querySelectorAll('.edu-ttl')].map(t=>getComputedStyle(t).fontSize).filter(x=>!['13px','15px','17px'].includes(x)),past:[...e.querySelectorAll('.edu-ttl')].filter(t=>t.scrollWidth>t.clientWidth+1).length,whole:[...e.querySelectorAll('.edu-ttl')].every(t=>!t.querySelector('.wd')||t.textContent.endsWith('에 관한 연구'))};});
  assert.deepEqual(got,{years:0,dots:'none',emblems:'""',career:true,lines:[lines,lines],sizes:[],past:0,whole:true});await page.close();
});
for(const lang of ['ko','en'])for(const width of [384,820,1536])test(`${lang} ${width}: five sizes, dates on their titles’ line, room for a finger, a line as long as its word`,{skip},async()=>{
  const {page,wrong}=await open(lang,width);
  const got=await page.evaluate(async()=>{
    const v=[...document.querySelectorAll('.view')].find(x=>x.offsetHeight),all=s=>[...v.querySelectorAll(s)].filter(e=>e.getClientRects().length&&e.offsetWidth>1);
    const size=e=>getComputedStyle(e).fontSize,sizes=s=>[...new Set(all(s).map(size))];
    // (the first screen, the parts' names and the foot's great number are lettering, not text; the KR and EN after a course are marks, a step under it)
    const odd=all('*').filter(e=>!e.closest('.hero, .h, .ft-wm, .c-lg')&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&!['13px','15px','17px','20px','24px'].includes(size(e))).map(e=>e.className+' '+size(e));
    const round=all('*').filter(e=>!e.closest('.hero')).flatMap(e=>{const c=getComputedStyle(e),r=c.borderTopLeftRadius,q=parseFloat(r);return q>3&&q!==6&&q!==16&&!r.endsWith('%')&&q<Math.min(e.offsetWidth,e.offsetHeight)/2-1?[e.className+' '+r]:[]});
    const foot=e=>{const s=document.createElement('span');s.style.cssText='display:inline-block;width:0;height:0;margin:0;padding:0;border:0';e.prepend(s);const y=s.getBoundingClientRect().bottom;s.remove();return y};
    const off=innerWidth<721?[]:all('.rows:not(.car) > li').map(li=>[li.querySelector('.when'),li.querySelector('.ttl .tm, .ttl')]).filter(([a,b])=>a&&b&&Math.abs(foot(a)-foot(b))>.6).map(([a])=>a.textContent);
    const small=innerWidth<1000?all('.links a, .lang-btn, .mail-foot, .top-foot, .inst-logo').filter(e=>e.offsetHeight<44||e.offsetWidth<44).map(e=>e.className||e.textContent):[];
    const latest=v.querySelector('.lt-t'),lt=latest.getBoundingClientRect(),mid=(lt.top+lt.bottom)/2;
    if(innerWidth<1000&&![-21,21].every(d=>document.elementFromPoint(lt.left+20,mid+d)===latest))small.push('latest paper');
    all('.pubs')[0].scrollIntoView();await new Promise(ok=>setTimeout(ok,400));
    const line=v.querySelector('.ind').getBoundingClientRect(),word=[...v.querySelectorAll('.links a')].map(a=>{const r=document.createRange();r.selectNodeContents(a);return r.getBoundingClientRect()}).sort((a,b)=>Math.abs(a.left-line.left)-Math.abs(b.left-line.left))[0];
    return {odd,round,off,small,titles:sizes('.rows:not(.car) .ttl'),subs:sizes('.ttl .sub'),shrunk:all('[style*="font-size"]').length,wide:document.documentElement.scrollWidth-innerWidth,line:Math.max(Math.abs(line.left-word.left),Math.abs(line.right-word.right)),high:line.height};
  });
  assert.deepEqual(got.odd,[],'text outside the scale');assert.deepEqual(got.round,[],'corners outside the scale');
  assert.equal(got.titles.length,1);assert.equal(got.subs.length,1);assert.equal(got.shrunk,0,'no letters are shrunk to fit');
  assert.deepEqual(got.off,[],'dates off their line');assert.deepEqual(got.small,[],'too small for a finger');
  assert.ok(got.wide<=0);assert.ok(got.line<2&&got.high<=1,`the menu’s line is ${got.line}px off its word`);
  assert.deepEqual(wrong,[]);await page.close();
});
for(const lang of ['ko','en'])test(lang+' menu: the other language is a small word with no box of its own, and leaves a phone room for the parts',{skip},async()=>{
  for(const [width,most,globe] of [[360,70,false],[820,92,true]]){
    const {page}=await open(lang,width);await page.evaluate(()=>scrollTo(0,600));await page.waitForTimeout(400);
    const got=await page.evaluate(()=>{const b=[...document.querySelectorAll('.lang-btn')].find(x=>x.offsetHeight),c=getComputedStyle(b),r=b.getBoundingClientRect();return {wide:r.width,size:c.fontSize,box:c.boxShadow+c.backgroundImage,globe:b.querySelector('svg').getClientRects().length>0,tall:r.height}});
    assert.ok(got.wide>=44&&got.wide<=most,String(got.wide));assert.ok(got.tall>=40);assert.deepEqual([got.size,got.box,got.globe],['13px','nonenone',globe]);await page.close();
  }
});
test('en: the courses stand inside their card, in two columns on a computer, KR and EN smaller than the names; ko: a line joins the last two posts',{skip},async()=>{
  for(const [width,cols] of [[320,1],[384,1],[820,2],[1440,2]]){
    const {page}=await open('en',width),got=await page.evaluate(()=>{const v=document.querySelector('#view-en'),card=v.querySelector('.courses').getBoundingClientRect(),li=[...v.querySelectorAll('.course-list li')];return {cols:new Set(li.map(x=>Math.round(x.getBoundingClientRect().left))).size,out:li.filter(x=>x.lastElementChild.getBoundingClientRect().right>card.right-8).length,mark:getComputedStyle(v.querySelector('.c-kr')).fontSize}});
    assert.deepEqual(got,{cols,out:0,mark:'11px'},String(width));await page.close();
  }
  const {page}=await open('ko',1440);
  assert.ok(await page.evaluate(()=>parseFloat(getComputedStyle(document.querySelector('#view-ko .inst-one'),'::before').height))>=14);await page.close();
});
for(const lang of ['ko','en'])test(lang+' menu: every word whole in the narrowest bar, the last part marked when it is tapped, the line first seen under its word',{skip},async()=>{
  const narrow=(await open(lang,721)).page;
  assert.deepEqual(await narrow.evaluate(()=>{
    const v=[...document.querySelectorAll('.view')].find(x=>x.offsetHeight),row=v.querySelector('.links'),r=document.createRange();r.selectNodeContents([...row.querySelectorAll('a')].pop());
    return {over:row.scrollWidth-row.clientWidth,air:v.querySelector('.lang-btn').getBoundingClientRect().left-r.getBoundingClientRect().right>=16};
  }),{over:0,air:true});
  await narrow.close();
  const tall=(await open(lang,402,874)).page,last=lang==='ko'?'수상':'Awards';
  await tall.evaluate(()=>scrollTo(0,600));await tall.getByRole('link',{name:last,exact:true}).tap();await tall.waitForTimeout(300);
  assert.equal(await tall.locator('.view:visible .links [aria-current]').textContent(),last);
  await tall.close();
  const moving=(await open(lang,1536,820,'no-preference')).page;
  const off=await moving.evaluate(async()=>{
    const v=[...document.querySelectorAll('.view')].find(x=>x.offsetHeight),line=v.querySelector('.ind');let far=0,shown=0;
    scrollTo({top:v.querySelector('.pubs').getBoundingClientRect().top+scrollY-200,behavior:'instant'});
    for(const t0=performance.now();performance.now()-t0<500;){
      await new Promise(requestAnimationFrame);const a=v.querySelector('.links a.on');if(!a||getComputedStyle(line).opacity<.02)continue;
      const r=document.createRange();r.selectNodeContents(a);shown++;far=Math.max(far,Math.abs(r.getBoundingClientRect().left-line.getBoundingClientRect().left));
    }
    return shown?far:'never seen';
  });
  assert.ok(off<2,`first seen ${off}px off its word`);await moving.close();
});
test('a keyboard sees where it is on a title with a subtitle, and nothing moves for it',{skip},async()=>{
  const {page}=await open('ko',1536),row=page.locator('.view:visible .pubs > li:has(.ttl a .sub)').first(),title=row.locator('.ttl a');
  await page.keyboard.press('Tab');await title.scrollIntoViewIfNeeded();await page.mouse.move(0,0);
  const place=()=>row.evaluate(li=>[...li.querySelectorAll('.tm, .sub, .by')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top]})),before=await place(),plain=await row.screenshot();
  await title.focus();
  assert.deepEqual(await place(),before);assert.ok(!plain.equals(await row.screenshot()),'no ring is drawn');
  const [ring,under]=await row.evaluate(li=>{const a=li.querySelector('.ttl a'),c=getComputedStyle(a);return [a.getBoundingClientRect().bottom+parseFloat(c.outlineOffset),li.querySelector('.by').getBoundingClientRect().top]});
  assert.ok(ring<=under,'the ring runs through the journal’s line');await page.close();
});
test('the courses in Korean stand beside each other where the card has room',{skip},async()=>{
  for(const [width,most] of [[440,3],[820,2],[1180,2],[1536,2]]){
    const {page}=await open('ko',width,900);
    const rows=await page.evaluate(()=>new Set([...document.querySelectorAll('[lang=ko] .course-list li')].filter(x=>x.offsetParent).map(x=>Math.round(x.getBoundingClientRect().top))).size);
    assert.ok(rows>0&&rows<=most,`${rows} rows at ${width}`);await page.close();
  }
});
test('an address shows the same language and part opened afresh, followed within the page, reloaded, and gone back to',{skip},async()=>{
  const {page,wrong}=await open('en',1180),HOME='https://0128.kr';
  const titles={en:/<title>([^<]*)/.exec(pages.en)[1],ko:/<title>([^<]*)/.exec(pages.ko)[1]};
  const here=()=>page.evaluate(()=>new Promise(ok=>setTimeout(()=>{
    const v=[...document.querySelectorAll('.view')].filter(x=>x.offsetHeight),t=location.hash&&document.getElementById(location.hash.slice(1)),y=t?t.getBoundingClientRect().top:0;
    ok({shown:v.map(x=>x.id.slice(5)).join(),lang:document.documentElement.lang,title:document.title,canonical:document.querySelector('[rel=canonical]').href,seen:y>-innerHeight/2&&y<innerHeight});
  },250)));
  const is=lang=>({shown:lang,lang,title:titles[lang],canonical:HOME+(lang==='ko'?'/ko/':'/'),seen:true});
  const path=u=>u.split(/[?#]/)[0]==='/ko/'?'ko':'en';
  for(const [address,lang] of [['/','en'],['/ko/','ko'],['/#papers','ko'],['/ko/#papers','ko'],['/#en-papers','en'],['/ko/#en-papers','en'],['/#paper-near-space','ko'],['/ko/#en-paper-near-space','en'],
    ['/?lang=ko','ko'],['/ko/?lang=en','en'],['/?lang=ko#en-papers','en'],['/ko/?lang=en#papers','ko'],['/ko/#no-such-part','ko'],['/#en-no-such-part','en']]){
    await page.goto('about:blank');await page.goto(HOME+address);assert.deepEqual(await here(),is(lang),address);
    const [plain,part]=address.split('#');if(!part)continue;
    await page.goto('about:blank');await page.goto(HOME+plain);const first=await here();
    await page.evaluate(h=>{location.hash=h},part);assert.deepEqual(await here(),is(lang),address+' within the page');
    await page.goBack();assert.deepEqual(await here(),first,plain+' gone back to');assert.equal(first.shown,(/lang=(..)/.exec(plain)||[])[1]||path(plain));
    await page.goForward();assert.deepEqual(await here(),is(lang),address+' gone forward to');
    await page.reload();assert.deepEqual(await here(),is(lang),address+' reloaded');
  }
  // the switch, and the button that leads to the top: the address keeps to the language shown
  await page.goto('about:blank');await page.goto(HOME+'/');await page.evaluate(()=>{location.hash='en-papers'});await here();
  await page.locator('.view:visible .lang-btn').click();assert.equal((await here()).shown,'ko');await page.reload();assert.equal((await here()).shown,'ko');
  await page.goBack();assert.deepEqual([(await here()).shown,new URL(page.url()).pathname],['en','/']);
  await page.goto('about:blank');await page.goto(HOME+'/ko/#en-papers');await here();await page.locator('.view:visible .top-foot').click();await page.waitForFunction(()=>scrollY===0);
  assert.deepEqual([page.url(),(await here()).shown],[HOME+'/','en']);await page.reload();assert.equal((await here()).shown,'en');
  assert.deepEqual(wrong,[]);await page.close();
});
test('a font that comes late sets the page at the part of its address, unless the reader has read on, also after a step back or forward',{skip},async()=>{
  const {page}=await open('en',820),HOME='https://0128.kr',y=()=>page.evaluate(()=>new Promise(ok=>setTimeout(()=>ok(Math.round(scrollY)),250)));
  const font=()=>page.evaluate(()=>{document.fonts.dispatchEvent(new Event('loadingdone'))}),on=async()=>{await page.mouse.wheel(0,900);return y()};
  await page.goto(HOME+'/');await page.mouse.move(400,400);await on();
  await page.evaluate(()=>{location.hash='papers'});const part=await y();await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await font();assert.equal(await y(),part);
  for(const step of ['read on','goBack','goForward']){if(step!=='read on')await page[step]();const read=await on();await font();assert.equal(await y(),read,step)}
  await page.close();
});
test('D15 with script off the language switch opens the other language at its own address',{skip},async()=>{
  browser||=await chromium.launch();
  const ctx=await browser.newContext({javaScriptEnabled:false}),page=await ctx.newPage();
  await page.route('**/*',r=>{const u=new URL(r.request().url()),f=new URL('..'+u.pathname.replace(/\/$/,'/index.html'),import.meta.url);
    return /^(home\.invalid|0128\.kr)$/.test(u.hostname)&&existsSync(f)?r.fulfill({body:readFileSync(f),contentType:TYPES[f.pathname.split('.').pop()]}):r.abort()});
  await page.goto('https://home.invalid/');
  assert.equal(await page.locator('#view-en').isVisible(),true);assert.equal(await page.locator('#view-ko').isVisible(),false);
  await page.locator('#view-en .lang-btn').click();
  await page.waitForURL('**/ko/');
  assert.equal(await page.locator('#view-ko').isVisible(),true);assert.equal(await page.locator('#view-en').isVisible(),false);
  await page.locator('#view-ko .lang-btn').click();
  await page.waitForURL('https://home.invalid/');
  assert.equal(await page.locator('#view-en').isVisible(),true);assert.equal(await page.locator('#view-ko').isVisible(),false);
  await ctx.close();
});
test('D15 with script on the language switch keeps the same paper and the keyboard’s place, without loading another page',{skip},async()=>{
  const {page,wrong}=await open('en',1180),HOME='https://0128.kr';
  await page.goto('about:blank');await page.goto(HOME+'/#en-paper-near-space');
  await page.evaluate(()=>new Promise(ok=>setTimeout(ok,300)));
  await page.evaluate(()=>{window.__kept=1});
  await page.locator('.view:visible .lang-btn').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  const got=await page.evaluate(()=>({kept:window.__kept,shown:[...document.querySelectorAll('.view')].filter(x=>x.offsetHeight).map(x=>x.id.slice(5)).join(),lang:document.documentElement.lang,path:location.pathname,hash:location.hash,focus:document.activeElement&&document.activeElement.classList.contains('lang-btn')}));
  assert.deepEqual(got,{kept:1,shown:'ko',lang:'ko',path:'/ko/',hash:'#paper-near-space',focus:true});
  assert.deepEqual([await page.locator('#view-en .lang-btn').getAttribute('href'),await page.locator('#view-ko .lang-btn').getAttribute('href')],['/ko/','/']);
  assert.deepEqual(wrong,[]);await page.close();
});
