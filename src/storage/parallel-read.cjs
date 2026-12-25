'use strict';
const BLOCK=512*1024;
class ReadPool{
 constructor(max=12){this.max=max;this.active=0;this.waiting=[];}
 async run(fn,signal){signal?.throwIfAborted();await new Promise(resolve=>{this.waiting.push(resolve);this.pump();});try{signal?.throwIfAborted();return await fn();}finally{this.active--;this.pump();}}
 pump(){while(this.active<this.max&&this.waiting.length){this.active++;this.waiting.shift()();}}
}
async function* orderedRange({lo,hi,size,load,signal,width=4}){
 if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<0||hi<lo||hi>=size)throw Error('Rango inválido');
 const first=Math.floor(lo/BLOCK)*BLOCK;
 // First block immediately, then bounded parallel read-ahead in order.
 let pos=first,n=1;
 while(pos<=hi){signal?.throwIfAborted();const offsets=Array.from({length:Math.min(n,Math.floor((hi-pos)/BLOCK)+1)},(_,i)=>pos+i*BLOCK);
 const results=await Promise.allSettled(offsets.map(async at=>{signal?.throwIfAborted();const b=await load(at);if(!Buffer.isBuffer(b)||b.length!==Math.min(BLOCK,size-at))throw Error('Bloque incompleto');return b;}));
 signal?.throwIfAborted();for(let i=0;i<results.length;i++){signal?.throwIfAborted();const r=results[i];if(r.status==='rejected')throw r.reason;const at=offsets[i];yield r.value.subarray(Math.max(0,lo-at),Math.min(r.value.length,hi-at+1));}
 pos+=offsets.length*BLOCK;n=Math.max(1,Math.min(12,width));
 }
}
module.exports={ReadPool,orderedRange,BLOCK};
