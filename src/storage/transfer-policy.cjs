'use strict';
const {setTimeout:wait}=require('node:timers/promises');
const {floodSeconds}=require('./read-cooldown.cjs');
const UPLOADS=3,VERIFICATIONS=2,MAX_JOBS=UPLOADS+VERIFICATIONS,MAX_WRITES=MAX_JOBS+3,MAX_RETRIES=4;
class StagePool{
 constructor(max){this.max=max;this.active=0;this.waiting=[];}
 async run(fn,signal){
  signal?.throwIfAborted();
  await new Promise((resolve,reject)=>{
   const item={start:()=>{signal?.removeEventListener('abort',abort);this.active++;resolve();}};
   const abort=()=>{const i=this.waiting.indexOf(item);if(i!==-1){this.waiting.splice(i,1);reject(signal.reason);}};
   this.waiting.push(item);signal?.addEventListener('abort',abort,{once:true});this.pump();
  });
  try{signal?.throwIfAborted();return await fn();}finally{this.active--;this.pump();}
 }
 pump(){while(this.active<this.max&&this.waiting.length)this.waiting.shift().start();}
}
function transientCode(e){
 const s=[e?.errorMessage,e?.code,e?.message,e?.segment?.reason,e?.name].filter(Boolean).join(' ');
 if(floodSeconds(e)!==null)return 'FLOOD_WAIT';
 if(/FLOOD_WAIT|FLOOD_PREMIUM_WAIT|FloodWaitError/i.test(s))return null;
 if(/\b(?:ETIMEDOUT|ECONNRESET|ECONNABORTED|EPIPE|EAI_AGAIN|ENETUNREACH|RPC_CALL_FAIL|RPC_MCGET_FAIL|INTERNAL_SERVER_ERROR|TIMEOUT|SHORT_BLOCK|READ_FAILED|FILE_REFERENCE_EXPIRED|UPLOAD_UNCERTAIN)\b|Tiempo de espera remoto agotado|connection (?:closed|lost|reset)|socket hang up/i.test(s))return (s.match(/\b(?:ETIMEDOUT|ECONNRESET|ECONNABORTED|EPIPE|EAI_AGAIN|ENETUNREACH|RPC_CALL_FAIL|RPC_MCGET_FAIL|INTERNAL_SERVER_ERROR|TIMEOUT|SHORT_BLOCK|READ_FAILED|FILE_REFERENCE_EXPIRED|UPLOAD_UNCERTAIN)\b/)||['NETWORK'])[0];
 return null;
}
function retryDelay(e,attempt){
 if(!transientCode(e)||attempt>=MAX_RETRIES)return null;
 const seconds=floodSeconds(e);
 return Math.max(5000*2**attempt,seconds===null?0:seconds*1000);
}
async function retryBlock(fn,signal,{sleep=ms=>wait(ms,undefined,{signal})}={}){
 for(let attempt=0;;attempt++){
  signal?.throwIfAborted();
  try{return await fn();}catch(e){signal?.throwIfAborted();if(attempt>=2||!transientCode(e)||floodSeconds(e)!==null||transientCode(e)==='UPLOAD_UNCERTAIN')throw e;await sleep(500*2**attempt);}
 }
}
module.exports={StagePool,UPLOADS,VERIFICATIONS,MAX_JOBS,MAX_WRITES,MAX_RETRIES,transientCode,retryDelay,retryBlock};
