// The Log as it is used, in a browser: lines put into a subheading, a photograph seen large over its pile, 미리보기, the captions, a search with nothing in the category chosen. (Made-up posts, a pretend server; nothing outside is asked.)
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
const chromium=[import.meta.url,path.join(process.execPath,'../../lib/node_modules/')].map(from=>{try{return createRequire(from)('playwright').chromium}catch{return null}}).find(c=>c&&existsSync(c.executablePath()));
const only={skip:chromium?false:'no Playwright here'},phone={viewport:{width:384,height:832},hasTouch:true,isMobile:true},tablet={viewport:{width:820,height:1180},hasTouch:true},pc={viewport:{width:1536,height:960}};
const shot=x=>`![${x}](img:${x==='하나'?'a':x==='둘'?'b':'c'}`+'0'.repeat(23)+'.jpg)',words='가나다라 마바사 아자차카 타파하. '.repeat(9);
const posts=[{id:'photos',title:'사진 세 장',cat:'일상',body:[shot('하나'),shot('둘'),shot('셋'),words].join('\n\n')},{id:'one',title:'사진 한 장',cat:'강의',body:shot('하나')+'\n\n'+words},{id:'words',title:'두 줄을 넘도록 일부러 길게 지어 낸 제목이고 쓰는 칸과 읽는 칸을 견주어 보려는 것',cat:'강의',body:'## 첫째\n\n'+(words+'\n\n').repeat(6)+'> 인용한 말.\n\n## 둘째\n\n'+(words+'\n\n').repeat(6)},...['넷째','다섯째','여섯째','일곱째'].map((title,i)=>({id:'more'+i,title,cat:'에세이',body:'짧다.'}))]
  .map(p=>({rev:'r1',date:'2026-12-05',cover:'',private:false,excerpt:'가나다라',...p}));
let browser;after(()=>browser?.close());
async function visit(device){
  browser||=await chromium.launch();
  const types={js:'text/javascript',html:'text/html',woff2:'font/woff2'},json=(r,body)=>r.fulfill({contentType:'application/json',body:JSON.stringify(body)});
  const ctx=await browser.newContext({...device,serviceWorkers:'block'}),page=await ctx.newPage(),wrong=[];page.on('pageerror',e=>wrong.push(String(e)));
  await ctx.route('**/*',r=>{
    const u=new URL(r.request().url()),api=u.pathname.split('/api/log')[1];
    if(api==='/session')return json(r,{token:'t',ttl:9e5});
    if(api?.startsWith('/img/'))return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#7a94b4"/></svg>'});
    if(api?.startsWith('/p/')&&r.request().method()==='PUT'){const {body,...p}={...r.request().postDataJSON(),id:api.slice(3),rev:'r2'};return json(r,{post:{...p,body},entry:{...p,excerpt:body}})}
    if(api?.startsWith('/p/'))return json(r,{post:posts.find(p=>p.id===api.slice(3))});
    if(api==='/search')return json(r,{hits:posts.flatMap(p=>p.body.split('\n').filter(l=>l.includes(u.searchParams.get('q'))).slice(0,1).map(line=>({id:p.id,line})))});
    if(api!==undefined)return json(r,{owner:false,posts:posts.map(({body,...p})=>p)});
    const f=new URL('..'+u.pathname.replace(/\/$/,'/index.html'),import.meta.url);
    return u.hostname==='log.invalid'&&existsSync(f)?r.fulfill({contentType:types[f.pathname.split('.').pop()]||'application/octet-stream',body:readFileSync(f)}):r.abort();
  });
  await page.addInitScript(()=>sessionStorage.setItem('log:tools','1'));
  const go=async(q='')=>{await page.goto('https://log.invalid/log/'+q);await page.waitForSelector('#app :is(.idx,.a-title,.etile):not(.sk):not(.sk *)')};
  const still=()=>page.evaluate(()=>new Promise(ok=>setTimeout(()=>{document.getAnimations().forEach(a=>{try{a.finish()}catch{/* endless */}});ok()},450)));
  const signIn=async()=>{await page.fill('#pw','made up here');await page.keyboard.press('Enter');await page.waitForSelector('#f-body');await still()};
  return {page,go,still,signIn,close:async()=>{assert.deepEqual(wrong,[]);await ctx.close()}};
}
for(const [what,device] of [['phone',phone],['PC',pc]]){
  test(what+': of several lines put into a subheading the first alone is one, however they come, and one Ctrl+Z takes them back; in a quotation all are quoted',only,async()=>{
    const v=await visit(device),{page}=v;await v.go();await page.click('#new');await v.signIn();
    const lines=()=>page.evaluate(()=>[...document.querySelector('#f-body').children].map(e=>(e.dataset.k||'')+':'+e.textContent));
    const start=async(kind,text,at)=>{await page.click('#f-body');await page.keyboard.press('Control+A');await page.keyboard.press('Delete');
      for(const k of ['h','q'])if(await page.evaluate(k=>document.querySelector('#f-body > div').dataset.k===k,k)!==(k===kind)&&(k===kind||!kind))await page.click(`[data-f="${k}"]`);await page.keyboard.type(text);for(let i=text.length;i>at;i--)await page.keyboard.press('ArrowLeft');return lines()};
    const paste=(plain,html)=>page.evaluate(([plain,html])=>{const d=new DataTransfer();d.setData('text/plain',plain);if(html)d.setData('text/html',html);document.querySelector('#f-body').dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:d}))},[plain,html]);
    const three='하나\n둘\n셋',marked='<p>하나</p><p>둘 <b>굵게</b></p><p>셋</p>';
    for(const [kind,at,html,want] of [
      ['h',4,'',['h:앞말뒷말하나',':둘',':셋']],['h',2,'',['h:앞말하나',':둘',':셋뒷말']],['h',0,'',[':하나',':둘','h:셋앞말뒷말']],
      ['h',4,marked,['h:앞말뒷말하나',':둘 굵게',':셋']],['q',4,'',['q:앞말뒷말하나','q:둘','q:셋']],['q',2,marked,['q:앞말하나','q:둘 굵게','q:셋뒷말']],['',2,'',[':앞말하나',':둘',':셋뒷말']],
    ]){
      const was=await start(kind,'앞말뒷말',at);await paste(three,html);assert.deepEqual(await lines(),want,kind+at+html);
      if(html)assert.equal(await page.evaluate(()=>document.querySelector('#f-body b')?.textContent),'굵게');
      await page.keyboard.press('Control+z');assert.deepEqual(await lines(),was,'back '+kind+at+html);
    }
    // (a phone keyboard's own clipboard types them in; there is no paste)
    const was=await start('h','앞말뒷말',4);await page.keyboard.insertText(three);assert.deepEqual(await lines(),['h:앞말뒷말하나',':둘',':셋']);
    await page.keyboard.press('Control+z');assert.deepEqual(await lines(),was);
    // (emptied, and Backspace once more: there is still a line, that "## " makes a subheading)
    await start('','앞말',2);await page.keyboard.press('Control+A');for(const key of ['Delete','Backspace'])await page.keyboard.press(key);await page.keyboard.type('## 앞말');assert.deepEqual(await lines(),['h:앞말']);
    // (a subheading's words brought into the line over it — by Backspace, or several lines put over a part of both — are plain words there, never saved as bold)
    const kept=async()=>{await page.keyboard.press('Control+s');return page.evaluate(()=>Object.entries(localStorage).filter(([k])=>/draft/.test(k)).map(([,d])=>JSON.parse(d).body).join())};
    await start('','위',1);await page.keyboard.press('Enter');await page.keyboard.type('## 앞말');const two=await lines();assert.deepEqual(two,[':위','h:앞말']);
    await page.keyboard.press('Home');await page.keyboard.press('Backspace');assert.equal(await kept(),'위앞말');await page.keyboard.press('Control+z');assert.deepEqual(await lines(),two);
    await page.keyboard.press('ArrowRight');for(let i=0;i<2;i++)await page.keyboard.press('Shift+ArrowLeft');await paste(three);assert.equal(await kept(),'위하나\n둘\n셋말');await v.close();
  });
  test(what+': over a pile of photographs lie the picture seen large, the bar and a window, whole',only,async()=>{
    const v=await visit(device),{page}=v;await v.go('?p=photos');await page.waitForSelector('.tr-hit');await v.still();
    // (the points of one thing where another thing answers)
    const lost=q=>page.evaluate(q=>[...document.querySelectorAll(q)].filter(e=>e.getClientRects().length).flatMap(e=>{const r=e.getBoundingClientRect(),out=[];
      for(let i=1;i<8;i++)for(let j=1;j<8;j++){const x=r.left+r.width*i/8,y=r.top+r.height*j/8,h=document.elementFromPoint(x,y);if(x>0&&y>0&&x<innerWidth&&y<innerHeight&&h?.closest('.tray'))out.push(q+' '+Math.round(x)+','+Math.round(y))}return out}),q);
    // the pile under the bar
    await page.evaluate(()=>{const h=document.querySelector('.tr-hit').getBoundingClientRect(),b=document.querySelector('.top').getBoundingClientRect();scrollBy({top:h.top+h.height/2-(b.top+b.height/2),behavior:'instant'})});await v.still();
    assert.deepEqual(await lost('.top'),[]);
    // the password window over it
    await page.evaluate(()=>{const h=document.querySelector('.tr-hit').getBoundingClientRect();scrollBy({top:h.top+h.height/2-innerHeight/2,behavior:'instant'});document.querySelector('#edit').click()});await page.waitForSelector('#pw');await v.still();
    assert.deepEqual(await lost('.sheet'),[]);await page.keyboard.press('Escape');await page.waitForSelector('.sheet',{state:'detached'});
    // the picture seen large: twice pressed where the pile is behind it, it grows
    await page.click('.tr-hit');await v.still();assert.deepEqual(await lost('.viewer'),[]);
    const at=await page.evaluate(()=>{const a=document.querySelector('.vw-img').getBoundingClientRect(),b=document.querySelector('.tr-hit').getBoundingClientRect(),top=Math.max(a.top,b.top),end=Math.min(a.bottom,b.bottom);return end>top?[a.left+a.width/2,(top+end)/2]:null});
    assert.ok(at);if(device.hasTouch){await page.touchscreen.tap(...at);await page.waitForTimeout(80);await page.touchscreen.tap(...at)}else await page.mouse.dblclick(...at);
    await page.waitForSelector('.viewer.zoomed',{timeout:3000});await page.keyboard.press('Escape');await page.waitForSelector('.viewer',{state:'detached'});
    assert.equal(await page.evaluate(()=>document.activeElement.className),'tr-hit');await v.close();
  });
  test(what+': a caption is 15px at 4.5:1 or more, on a pile, under one picture and where it is typed',only,async()=>{
    const v=await visit(device),{page}=v;
    const seen=q=>page.evaluate(q=>[...document.querySelectorAll(q)].map(e=>{const lum=c=>{const [r,g,b]=c.match(/[\d.]+/g).map(x=>(x/=255)<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};
      let g=e;while(/, 0\)$/.test(getComputedStyle(g).backgroundColor))g=g.parentElement;const s=getComputedStyle(e),a=lum(s.color),b=lum(getComputedStyle(g).backgroundColor);return [parseFloat(s.fontSize),(Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5]}),q);
    await v.go('?p=photos');await page.waitForSelector('.tr-caps span');assert.deepEqual(await seen('.tr-caps span'),[[15,true],[15,true],[15,true]]);
    await v.go('?p=one');await page.waitForSelector('.a-body figcaption');assert.deepEqual(await seen('.a-body figcaption'),[[15,true]]);
    await page.click('#edit');await v.signIn();await page.waitForSelector('.ed-cap');assert.deepEqual(await seen('.ed-cap'),[[device.hasTouch?16:15,true]]);await v.close();   // (16 to type in on a phone: less, and iOS magnifies the page)
  });
  test(what+': nothing found in the category chosen, but some elsewhere: it is said, and one press shows them',only,async()=>{
    const v=await visit(device),{page}=v,said=()=>page.evaluate(()=>document.querySelector('.etile')?.innerText.replace(/\s*\n\s*/g,' / '));
    await v.go('?q='+encodeURIComponent('인용한')+'&c='+encodeURIComponent('일상'));await page.waitForSelector('.etile');await v.still();assert.equal(await said(),'“일상”에는 없어요 / 전체 1편 보기');
    await page.click('.etile button');await page.waitForSelector('.etile',{state:'detached'});
    assert.deepEqual(await page.evaluate(()=>[document.querySelectorAll('[data-id="words"], a[href*="p=words"]').length>0,document.activeElement.matches('.tab[aria-pressed="true"]')]),[true,true]);
    await v.go('?q='+encodeURIComponent('없는말')+'&c='+encodeURIComponent('일상'));await page.waitForSelector('.etile');await v.still();assert.equal(await said(),'검색 결과가 없어요');await v.close();
  });
}
for(const [what,device] of [['phone',phone],['tablet',tablet],['PC',pc]])test(what+': 미리보기 is the post as it will stand, said once, and 쓰기 is exactly where 미리보기 was',only,async()=>{
  const v=await visit(device),{page}=v;await v.go('?p=words');await v.still();
  // (the heading, the words and the quotation: how wide, how large, on how many lines; the whole body beside the contents of a wide page is as tall as they ask)
  const form=box=>page.evaluate(box=>['.a-title','.a-by b','.a-body','.a-body p','.a-body h2','.a-body blockquote'].map(q=>{const e=document.querySelector(box+' '+q),r=e.getBoundingClientRect(),s=getComputedStyle(e);return [q,Math.round(r.width),q==='.a-body'?'':Math.round(r.height),s.fontSize,s.lineHeight,s.letterSpacing,s.color,s.borderLeftColor]}),box);
  const post=await form('#app');await page.click('#edit');await v.signIn();
  const at=()=>page.evaluate(()=>{const r=document.querySelector('#f-prev').getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)}),press=async()=>{const [x,y,w,h]=await at();await page.mouse.click(x+w/2,y+h/2);await v.still()};
  const seen=()=>page.evaluate(()=>['#f-title','#f-date','.wm-chip','#f-photo','.write .a-title','.write .a-by'].filter(q=>document.querySelector(q)?.getClientRects().length));
  const typing=['#f-title','#f-date','.wm-chip','#f-photo'],under=()=>page.evaluate(()=>{const edge=document.querySelector('#f-bar').getBoundingClientRect().bottom,w=document.createTreeWalker(document.querySelector(document.querySelector('#f-view').hidden?'#f-body':'#f-view'),4),r=document.createRange(),out=[];
    while(w.nextNode()){r.selectNodeContents(w.currentNode);const y=r.getBoundingClientRect().top;if(y>edge&&w.currentNode.data.trim())out.push([w.currentNode.data.slice(0,9),y])}return out});
  for(const [y,open] of [[0],[40],[1200],[40,true],[1200,true]]){   // (from the top, a little down, and deep in the words, where the row of tools stays at the top; 글자 shut, and open)
    if(open)await page.click('[data-f="t"]');await page.evaluate(y=>{document.querySelector('.write .sh-body').scrollTop=y},y);await v.still();
    const was=await at(),[word]=await under();assert.deepEqual(await seen(),typing);await press();if(y>99)assert.ok((await under()).some(([t,y])=>t===word[0]&&Math.abs(y-word[1])<9),what+': the words in sight stay');
    assert.deepEqual([await at(),await page.textContent('#f-prev'),await seen()],[was,'쓰기',['.write .a-title','.write .a-by']],what+' '+y);
    if(!y){assert.deepEqual(await form('.write'),post);assert.deepEqual(...await page.evaluate(()=>{const ed=document.querySelector('#f-body');ed.parentElement.hidden=false;const tall=q=>[...document.querySelectorAll(q)].filter(e=>e.textContent.length>99).map(e=>Math.round(e.getBoundingClientRect().height)),both=[tall('#f-body > div'),tall('#f-view p')];ed.parentElement.hidden=true;return both}))}   // (and the words were typed on the same lines)
    await press();assert.deepEqual([await at(),await page.textContent('#f-prev'),await seen()],[was,'미리보기',typing],what+' '+y);
  }
  // a new post, with a draft waiting over it: 쓰기 where 미리보기 was; turned on its side meanwhile, the title is there to go on with; what 올리기 finds missing is asked for where it is written
  await page.keyboard.press('Escape');await page.waitForSelector('.sheet',{state:'detached'});await v.go();
  for(const body of ['쓰던 글','새 글']){await page.click('#new');await page.waitForSelector('#pw, #f-body');if(await page.$('#pw'))await v.signIn();await v.still();await page.click('#f-body');await page.keyboard.type(body);
    if(body==='쓰던 글'){await page.keyboard.press('Control+s');await page.click('[data-x]');await page.waitForSelector('.ask');await page.waitForTimeout(700);await page.click('.ask [data-y]');await page.waitForSelector('.sheet',{state:'detached'})}}
  await page.evaluate(()=>{document.querySelector('.write .sh-body').scrollTop=0});assert.ok(await page.isVisible('.draft'));const was=await at();await press();assert.deepEqual(await at(),was,what+' under a draft');
  const {width,height}=device.viewport;await page.setViewportSize({width:height,height:width});await v.still();
  const asked=()=>page.evaluate(()=>[document.querySelector('#f-err').textContent,document.activeElement.id,document.activeElement.getBoundingClientRect().height>30,document.querySelector('#f-prev').textContent]);
  await page.click('#f-save');assert.deepEqual(await asked(),['제목을 써 주세요','f-title',true,'미리보기']);
  await page.fill('#f-title','제목');await page.fill('#f-date','');await press();assert.equal(await page.evaluate(()=>document.querySelector('.write .a-by').children.length),1);   // (no line drawn before a day that is not there)
  await page.click('#f-save');assert.deepEqual(await asked(),['날짜를 골라 주세요','f-date',true,'미리보기']);
  await v.close();
});
test('phone: the tools say their names, all in one row from under 닫기 to under 올리기, from 344px; the ways of looking are 카드 and 목록',only,async()=>{
  const v=await visit(phone),{page}=v;await v.go();assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.seg button')].map(b=>b.getAttribute('aria-label'))),['카드','목록']);
  await page.click('#new');await v.signIn();
  for(const width of [344,360,384,430]){await page.setViewportSize({width,height:832});await v.still();
    assert.deepEqual(await page.evaluate(()=>{const t=document.querySelector('.write .tools');return [t.scrollWidth<=t.clientWidth,...[...t.querySelectorAll('.btn')].filter(b=>{const r=b.getBoundingClientRect(),w=document.createRange();w.selectNodeContents(b);return r.left>=0&&r.right<=innerWidth&&w.getBoundingClientRect().width>20}).map(b=>b.innerText)]}),[true,'사진','소제목','인용','구분선','굵게','글자','미리보기'],width);
    // (no strip between two of them that is neither's, and from one name to the next there is room)
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.write .tools .btn')].every((b,i,all)=>{const n=all[i+1],end=e=>{const w=document.createRange();w.selectNodeContents(e);return w.getBoundingClientRect()};return !n||Math.abs(n.getBoundingClientRect().left-b.getBoundingClientRect().right)<.6&&end(n).left-end(b).right>=12})),width);
    assert.deepEqual(await page.evaluate(()=>{const [x,photo,prev,save]=['.wr-x','#f-photo','#f-prev','#f-save'].map(q=>document.querySelector(q).getBoundingClientRect());return [photo.left-x.left,save.right-prev.right].map(Math.round)}),[0,0],width);}
  await v.close();
});
for(const [what,device] of [['phone',phone],['PC',pc]])test(what+': a post put up or saved by the keyboard: the reading goes on at its title, as when it is opened from the list',only,async()=>{
  const v=await visit(device),{page}=v,at=()=>page.evaluate(()=>document.activeElement.className);
  await v.go();await page.click('#new');await v.signIn();await page.fill('#f-title','새 글');await page.click('#f-body');await page.keyboard.type('본문');
  await page.focus('#f-save');await page.keyboard.press('Enter');await page.waitForSelector('.article .a-title');await page.waitForSelector('.sheet',{state:'detached'});assert.equal(await at(),'a-title');
  await v.go('?p=words');await page.focus('#edit');await page.keyboard.press('Enter');await v.signIn();await page.click('#f-body');await page.keyboard.type('더');
  await page.keyboard.press('Control+Enter');await page.waitForSelector('.sheet',{state:'detached'});assert.equal(await at(),'a-title');await v.close();
});
