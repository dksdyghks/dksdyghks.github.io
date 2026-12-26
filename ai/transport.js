// v4 sends one paid request. From then on, only ask the local PC for its
// receipt, including when the browser lost the acknowledgement itself.
const temporary=err=>err instanceof TypeError||err instanceof SyntaxError||err.name==='TimeoutError';
function delay(ms,signal){
 return new Promise((resolve,reject)=>{
  if(signal.aborted)return reject(signal.reason);
  function finish(){signal.removeEventListener('abort',stop);resolve();}
  function stop(){clearTimeout(timer);reject(signal.reason);}
  const timer=setTimeout(finish,ms);
  signal.addEventListener('abort',stop,{once:true});
 });
}

export async function collect(job,payload,send,signal,progress,wait=delay){
 const fresh=!job.pending;
 const id=job.pending??crypto.randomUUID().replaceAll('-','');
 job.pending=id;
 const ask=(path,body,ms)=>send(path,body,AbortSignal.any([signal,AbortSignal.timeout(ms)]));
 const cancel=()=>{send('/cancel',{id},AbortSignal.timeout(4000)).catch(()=>{});};
 signal.throwIfAborted();
 signal.addEventListener('abort',cancel,{once:true});
 try{
  if(fresh){
   try{await ask('/start',{id,turn:payload},12000);}
   catch(err){
    if(!temporary(err))throw err;
    progress(-1,true);
   }
  }
  let failures=0,missing=0;
  while(true){
   signal.throwIfAborted();
   let response;
   try{response=await ask('/result',{id},5000);}
   catch(err){
    signal.throwIfAborted();
    if(err.status===404&&missing++<2){await wait(900,signal);continue;}
    if(!temporary(err))throw err;
    progress(-1,true);
    if(++failures>=6)throw err;
    await wait(Math.min(4000,600*failures),signal);continue;
   }
   signal.throwIfAborted();
   if(!response.pending){
    if(!response.text||!response.who)throw new TypeError('Invalid receipt');
    delete job.pending;
    return response;
   }
   failures=0;
   progress(response.received,false);
   await wait(1400,signal);
  }
 }catch(err){
  if(signal.aborted||!temporary(err))delete job.pending;
  else throw new Error('PC 응답을 확인할 수 없습니다. 프로그램이 켜져 있다면 ‘결과 다시 확인’을 누르세요. 같은 발언은 다시 결제하지 않습니다. PC를 다시 열어야 한다면 먼저 기록을 저장하세요.');
  throw err;
 }finally{signal.removeEventListener('abort',cancel);}
}
