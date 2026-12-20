const {chromium}=require('playwright');
exports.open=async(w,h,opts={})=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:w,height:h},...opts});const p=await c.newPage();
 p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errs.push('console: '+m.text().slice(0,160))});
 await p.goto('https://0128.kr/1502/');await p.waitForSelector('.pad',{timeout:30000});
 for(const d of process.env.SHELF_PIN)await p.keyboard.press(d);
 await p.waitForSelector('.content',{timeout:30000});await p.waitForTimeout(3000);return {b,c,p};};
exports.close=async({b,p})=>{try{
 await p.evaluate(()=>{import(JSON.parse(document.querySelector('script[type=importmap]').textContent).imports['./app.js']).then(m=>m.signOutHere());});
 await p.waitForTimeout(1500);
 const btns=p.locator('dialog button, .confirm button, [role=dialog] button, [role=alertdialog] button');
 const n=await btns.count();for(let i=0;i<n;i++){const t=(await btns.nth(i).innerText()).trim();if(t==='로그아웃'){await btns.nth(i).click();break;}}
 await p.waitForSelector('.pad',{timeout:60000});console.log('signed out');}catch(e){console.log('SIGNOUT FAILED',e.message)}await b.close();};
