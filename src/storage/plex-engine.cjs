'use strict';
const {setTimeout:delay}=require('node:timers/promises');
const {floodSeconds}=require('./read-cooldown.cjs');
const {transientCode}=require('./transfer-policy.cjs');
const WAIT_BUDGET=45000,BLOCK_TIMEOUT=65000,CONSUMER_TIMEOUT=70000,DAV_IDLE=85000,RAM_CACHE=64*1024*1024;
function width(readers,max=12){return Math.max(1,Math.min(8,Math.floor(max/Math.max(1,readers))));}
function abortable(p,signal){
 if(!signal)return Promise.resolve(p);
 return new Promise((resolve,reject)=>{
  const stop=()=>{cleanup();reject(signal.reason?.name==='TimeoutError'?Error('TIMEOUT'):signal.reason);};
  const cleanup=()=>signal.removeEventListener('abort',stop);
  Promise.resolve(p).then(v=>{cleanup();resolve(v);},e=>{cleanup();reject(e);});
  if(signal.aborted)stop();else signal.addEventListener('abort',stop,{once:true});
 });
}
async function recoverRead(fn,cooldown,signal,{now=Date.now,sleep=ms=>delay(ms,undefined,{signal}),onRetry=()=>{}}={}){
 const end=now()+WAIT_BUDGET;let retry=0;
 for(;;){
  signal?.throwIfAborted();
  try{return await cooldown.interactive(fn,signal,{budget:Math.max(0,end-now()),sleep});}
  catch(e){
   signal?.throwIfAborted();
   const code=transientCode(e);
   if(floodSeconds(e)!==null||!code||code==='UPLOAD_UNCERTAIN'||retry>=2||now()+500*2**retry>=end)throw e;
   onRetry();await sleep(500*2**retry++);
  }
 }
}
// Shared loads must not inherit the first HTTP reader's cancellation.
// Network calls already running retain their pool slot until they actually settle.
function playbackBlock(cache,key,load,signal){
 const consumer=AbortSignal.timeout(CONSUMER_TIMEOUT);
 const combined=signal?AbortSignal.any([signal,consumer]):consumer;
 return abortable(cache.get(key,()=>{const deadline=AbortSignal.timeout(BLOCK_TIMEOUT);return abortable(load(deadline),deadline);}),combined);
}
module.exports={WAIT_BUDGET,BLOCK_TIMEOUT,CONSUMER_TIMEOUT,DAV_IDLE,RAM_CACHE,width,recoverRead,playbackBlock,abortable};
