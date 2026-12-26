'use strict';
const fs=require('node:fs/promises');
const {floodSeconds}=require('./read-cooldown.cjs');
const {retryBlock}=require('./transfer-policy.cjs');
const {annotate}=require('./diagnostic-log.cjs');
const BLOCK=512*1024,MAX_WORKERS=12;
function concurrency(readers,recent){return readers>0||recent?1:MAX_WORKERS;}
function abort(signal){signal?.throwIfAborted();}
async function wait(ms,signal){abort(signal);await new Promise((resolve,reject)=>{const stop=()=>{clearTimeout(timer);signal?.removeEventListener('abort',stop);reject(signal.reason);};const timer=setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},ms);signal?.addEventListener('abort',stop,{once:true});});}
async function sendParts({size,read,send,signal,workers,onProgress=()=>{},onWait=()=>{}}){
 if(!Number.isSafeInteger(size)||size<=0)throw Error('Tamaño inválido');
 const count=Math.ceil(size/BLOCK);let next=0,bytes=0,cooldown=0;
 while(next<count){
 abort(signal);
 const n=Math.min(count-next,Math.max(1,Math.min(MAX_WORKERS,workers()||1)));
 const batch=Array.from({length:n},(_,i)=>next+i);
 const results=await Promise.allSettled(batch.map(async index=>{
 abort(signal);const expected=Math.min(BLOCK,size-index*BLOCK);let data;try{data=await read(index*BLOCK,expected);if(data.length!==expected)throw Error('Bloque incompleto');}catch(e){throw annotate(e,{stage:'preparación local',block:index+1,blocks:count,offset:index*BLOCK});}
 for(let attempt=0;;attempt++){
 abort(signal);
 while(Date.now()<cooldown){await wait(Math.min(1000,cooldown-Date.now()),signal);}
 try{const ok=await retryBlock(()=>send(index,count,data),signal);if(ok!==true)throw Error('Telegram no confirmó bloque');break;}catch(e){
 abort(signal);const seconds=floodSeconds(e);
 if(seconds===null||attempt>=2)throw annotate(e,{stage:'subida de bloques',method:size>10*1024*1024?'upload.saveBigFilePart':'upload.saveFilePart',block:index+1,blocks:count,offset:index*BLOCK});
 cooldown=Math.max(cooldown,Date.now()+Math.max(1000,seconds*1000));onWait(cooldown);
 }
 }
 bytes+=expected;onProgress(bytes,size);
 }));
 abort(signal);const failed=results.find(x=>x.status==='rejected');if(failed)throw failed.reason;
 next+=n;
 }
 return count;
}
async function readAt(handle,offset,size){const b=Buffer.alloc(size);let done=0;while(done<size){const r=await handle.read(b,done,size-done,offset+done);if(!r.bytesRead)throw Error('Archivo incompleto');done+=r.bytesRead;}return b;}
module.exports={sendParts,readAt,concurrency,BLOCK,MAX_WORKERS};
