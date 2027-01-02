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
// Each shared load belongs to all its consumers, not to the first HTTP request.
// An abandoned read cannot launch queued RPCs or retries. In-flight RPCs keep
// their real pool slots until they settle.
const consumers=new WeakMap();
function playbackBlock(cache,key,load,signal){
 signal?.throwIfAborted();
 const consumer=AbortSignal.timeout(CONSUMER_TIMEOUT);
 const combined=signal?AbortSignal.any([signal,consumer]):consumer;
 if(!consumers.has(cache))consumers.set(cache,new Map());
 const group=consumers.get(cache);
 let entry=group.get(key);
 if(!entry){
  entry={count:0,controller:new AbortController()};
  group.set(key,entry);
 }
 entry.count++;
 const result=cache.get(key,()=>{
  const deadline=AbortSignal.any([entry.controller.signal,AbortSignal.timeout(BLOCK_TIMEOUT)]);
  deadline.throwIfAborted();
  return abortable(load(deadline),deadline);
 });
 const pending=cache.pending.get(key);
 return abortable(result,combined).finally(()=>{
  if(--entry.count===0){
   group.delete(key);
   if(pending && cache.pending.get(key)===pending){
    cache.pending.delete(key);
    entry.controller.abort();
   }
  }
 });
}
module.exports={WAIT_BUDGET,BLOCK_TIMEOUT,CONSUMER_TIMEOUT,DAV_IDLE,RAM_CACHE,width,recoverRead,playbackBlock,abortable};
