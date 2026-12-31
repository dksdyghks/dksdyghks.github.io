// The Log as it is used, in a browser: lines put into a subheading, a photograph seen large over its pile. (Made-up posts, a pretend server; nothing outside is asked.)
import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
const chromium=[import.meta.url,path.join(process.execPath,'../../lib/node_modules/')].map(from=>{try{return createRequire(from)('playwright').chromium}catch{return null}}).find(c=>c&&existsSync(c.executablePath()));
const only={skip:chromium?false:'no Playwright here'},phone={viewport:{width:384,height:832},hasTouch:true,isMobile:true},pc={viewport:{width:1536,height:960}};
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
    await start('','앞말',2);await page.keyboard.press('Control+A');for(const key of ['Delete','Backspace'])await page.keyboard.press(key);await page.keyboard.type('## 앞말');assert.deepEqual(await lines(),['h:앞말']);await v.close();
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
}
