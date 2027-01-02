'use strict';
const BLOCK=512*1024;
class ReadPool{
 constructor(max=12){this.max=max;this.active=0;this.activeBackground=0;this.backgroundLimit=Infinity;this.waiting=[];}
 async run(fn,signal,{background=false,prefetch=false}={}){signal?.throwIfAborted();await new Promise((resolve,reject)=>{
 const item={background,prefetch,start:()=>{signal?.removeEventListener('abort',abort);this.active++;if(background)this.activeBackground++;resolve();}};
 const abort=()=>{const i=this.waiting.indexOf(item);if(i>=0){this.waiting.splice(i,1);reject(signal.reason);}};
 this.waiting.push(item);signal?.addEventListener('abort',abort,{once:true});this.pump();
 });try{signal?.throwIfAborted();return await fn();}finally{this.active--;if(background)this.activeBackground--;this.pump();}}
 pump(){
  while(this.active<this.max&&this.waiting.length){
   // Reserve two of twelve slots for first blocks and seeks. Even a reduced
   // pool must always admit at least one continuing reader.
   let i=this.waiting.findIndex(x=>!x.background&&!x.prefetch);
   const reserve=this.max>=6?2:this.max>=2?1:0;
   if(i<0){
    i=this.waiting.findIndex(x=>!x.background);
    if(i>=0 && this.active>=this.max-reserve)break;
    if(i<0){
     if(this.activeBackground>=this.backgroundLimit ||
       (Number.isFinite(this.backgroundLimit)&&this.backgroundLimit<this.max&&this.active>=this.max-reserve))break;
     i=0;
    }
   }
   this.waiting.splice(i,1)[0].start();
  }
 }
}
async function* orderedRange({lo,hi,size,load,signal,width=4,continuous=false,drain=true}){
 if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<0||hi<lo||hi>=size)throw Error('Rango inválido');
 const first=Math.floor(lo/BLOCK)*BLOCK;
 if(continuous){yield* continuousRange({lo,hi,size,load,signal,width,first,drain});return;}
 // First block immediately, then bounded parallel read-ahead in order.
 let pos=first,n=1;
 while(pos<=hi){signal?.throwIfAborted();const offsets=Array.from({length:Math.min(n,Math.floor((hi-pos)/BLOCK)+1)},(_,i)=>pos+i*BLOCK);
 const results=offsets.map(async at=>{try{signal?.throwIfAborted();const b=await load(at);if(!Buffer.isBuffer(b)||b.length!==Math.min(BLOCK,size-at))throw Error('Bloque incompleto');return {status:'fulfilled',value:b};}catch(reason){return {status:'rejected',reason};}});
 signal?.throwIfAborted();for(let i=0;i<results.length;i++){signal?.throwIfAborted();const r=await results[i];signal?.throwIfAborted();if(r.status==='rejected')throw r.reason;const at=offsets[i];yield r.value.subarray(Math.max(0,lo-at),Math.min(r.value.length,hi-at+1));}
 pos+=offsets.length*BLOCK;n=Math.max(1,Math.min(12,typeof width==='function'?width():width));
 }
}
// Verification may refill a bounded read-ahead window as each ordered block
// is consumed. The SHA-256 caller still receives exactly the original order.
async function* continuousRange({lo,hi,size,load,signal,width,first,drain}){
 const pending=new Map();let next=first,pos=first,initial=true;
 function schedule(at){pending.set(at,(async()=>{try{signal?.throwIfAborted();const b=await load(at);if(!Buffer.isBuffer(b)||b.length!==Math.min(BLOCK,size-at))throw Error('Bloque incompleto');return {value:b};}catch(error){return {error};}})());}
 try{while(pos<=hi){signal?.throwIfAborted();const n=initial?1:Math.max(1,Math.min(12,typeof width==='function'?width():width));while(next<=hi&&pending.size<n){schedule(next);next+=BLOCK;}const r=await pending.get(pos);signal?.throwIfAborted();if(r.error)throw r.error;pending.delete(pos);const at=pos;pos+=BLOCK;initial=false;yield r.value.subarray(Math.max(0,lo-at),Math.min(r.value.length,hi-at+1));}}
 finally{
  // Verification owns its requests. Playback can stop immediately when
  // seeking; shared cache reads keep their slots and handle their errors.
  if(drain)await Promise.allSettled([...pending.values()]);
 }
}
module.exports={ReadPool,orderedRange,BLOCK};
