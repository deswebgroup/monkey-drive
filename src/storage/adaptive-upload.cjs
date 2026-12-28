'use strict';
const {floodSeconds,ReadCooldown}=require('./read-cooldown.cjs');
const {retryBlock}=require('./transfer-policy.cjs');
const {annotate}=require('./diagnostic-log.cjs');
const BLOCK=512*1024,MAX_WORKERS=24;
function concurrency(readers,recent){return readers>0||recent?1:12;}
function abort(signal){signal?.throwIfAborted();}
async function wait(ms,signal){abort(signal);await new Promise((resolve,reject)=>{const stop=()=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);reject(signal.reason);};const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);signal?.addEventListener('abort',stop,{once:true});});}
async function sendParts({size,read,send,signal,workers,onProgress=()=>{},onWait=()=>{},onFlood=()=>{},cooldown=new ReadCooldown(),sleep,now=Date.now}){
 if(!Number.isSafeInteger(size)||size<=0)throw Error('Tamaño inválido');
 const count=Math.ceil(size/BLOCK);let next=0,bytes=0,failed=null,lastProgress=now();const method=size>10*1024*1024?'upload.saveBigFilePart':'upload.saveFilePart';
 const active=new Set();
 async function sendOne(index){
  abort(signal);const expected=Math.min(BLOCK,size-index*BLOCK);let data;try{data=await read(index*BLOCK,expected);if(data.length!==expected)throw Error('Bloque incompleto');}catch(e){throw annotate(e,{stage:'preparación local',block:index+1,blocks:count,offset:index*BLOCK});}
  let floods=0;for(;;){
   abort(signal);if(failed)throw failed;
   await cooldown.wait(signal,onWait,sleep);if(failed)throw failed;
   try{const ok=await retryBlock(()=>{if(failed)throw failed;return send(index,count,data);},signal);if(ok!==true)throw Error('Telegram no confirmó bloque');break;}catch(e){
    abort(signal);const seconds=floodSeconds(e);
    if(seconds===null)throw annotate(e,{stage:'subida de bloques',method,block:index+1,blocks:count,offset:index*BLOCK});
    const real=!e.localCooldown;cooldown.observe(e,method);if(real){onFlood(e,{stage:'subida de bloques',method,block:index+1,blocks:count,offset:index*BLOCK});floods++;}
    onWait(cooldown.until);
    // Preserve acknowledged blocks and fileId during ordinary throttling. A long no-progress episode is surfaced rather than silently spinning forever.
    if(real&&(floods>=12||now()-lastProgress>=15*60*1000))throw annotate(e,{stage:'subida de bloques',method,block:index+1,blocks:count,offset:index*BLOCK});
   }
  }
  bytes+=expected;lastProgress=now();onProgress(bytes,size);
 }
 function launch(index){let task;task=sendOne(index).catch(e=>{failed??=e;}).then(()=>active.delete(task));active.add(task);}
 // Sliding window: refill each available slot; never close the input handle
 // until all in-flight reads and RPCs have settled, including on cancellation.
 try{while(next<count||active.size){
  abort(signal);if(failed)throw failed;
  const width=Math.max(1,Math.min(MAX_WORKERS,workers()||1));
  while(next<count&&active.size<width&&!failed&&!signal?.aborted)launch(next++);
  if(active.size)await Promise.race(active);
 }}finally{await Promise.allSettled([...active]);}
 abort(signal);if(failed)throw failed;
 return count;
}
// Same native MTProto sender used by GramJS uploads. The caller owns the full FLOOD_WAIT policy.
async function nativeUploadPart(client,request,{signal,beforeSend=async()=>{}}={}){signal?.throwIfAborted();const sender=await client.getSender(client.session.dcId);await beforeSend();signal?.throwIfAborted();return sender.send(request);}
async function readAt(handle,offset,size){const b=Buffer.alloc(size);let done=0;while(done<size){const r=await handle.read(b,done,size-done,offset+done);if(!r.bytesRead)throw Error('Archivo incompleto');done+=r.bytesRead;}return b;}
module.exports={sendParts,nativeUploadPart,readAt,concurrency,BLOCK,MAX_WORKERS};
